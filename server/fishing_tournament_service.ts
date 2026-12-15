// The Master Baiter Invitational's server side: keeps the running heat's scores
// durable, pays a weekend out once its last heat has closed, and answers the
// Fishing Tournament board.
//
// CADENCE. main.ts calls tick() once a second off the world loop. A tick is a few
// compares unless something is due: a dirty-entry flush at most every
// FLUSH_INTERVAL_MS (one batched upsert of what changed), the final flush of a
// heat the sim closed, a one-time restore when a heat opens (a restart mid-heat
// keeps everyone's score), and a payout check every PAYOUT_CHECK_MS that only
// queries when a weekend could be due. Dev practice heats (weekend 'dev') are
// never saved.
//
// THE BOARD. Latest winners and the all-time board are one shared cached read
// (viewer-identical, busted on a payout). The weekend standings are cached per
// weekend and merged with the live heat in memory. The viewer's own token purse
// is a primary-key lookup per request.

import {
  type FishingTournamentBoard,
  type FishingTournamentRow,
  liveTournamentStandings,
  rankWeekendPayout,
  TOURNAMENT_BOARD_SIZE,
  type WeekendScore,
} from '../src/sim/fishing_tournament/board';
import {
  isWeekendId,
  nextTournamentHeat,
  weekendClosesAtMs,
} from '../src/sim/fishing_tournament/schedule';
import {
  type FishingTournamentState,
  restoreTournamentEntries,
  type TournamentEntry,
} from '../src/sim/fishing_tournament/state';
import { type CachedRead, createCachedRead } from './cached_read';
import type { FishingTournamentStore, SavedEntryRow } from './fishing_tournament_db';

export const FLUSH_INTERVAL_MS = 30_000;
export const PAYOUT_CHECK_MS = 60_000;
/** How long after a weekend's last heat ends before it is paid: every realm's
 *  final flush lands first. */
export const PAYOUT_GRACE_MS = 2 * 60_000;
export const BOARD_TTL_MS = 60_000;

export interface TournamentSimView {
  readonly fishingSchoolState: { readonly tournament: FishingTournamentState };
  readonly tickCount: number;
}

interface SharedBoard {
  latest: FishingTournamentBoard['latest'];
  overall: FishingTournamentBoard['overall'];
}

function savedRows(entries: Iterable<TournamentEntry>): SavedEntryRow[] {
  const out: SavedEntryRow[] = [];
  for (const e of entries) {
    if (e.accountId === null) continue;
    out.push({
      accountId: e.accountId,
      name: e.name,
      totalCg: e.totalCg,
      catches: e.catches,
      bestCg: e.bestCg,
      reachedSec: e.reachedSec,
    });
  }
  return out;
}

export class FishingTournamentService {
  private lastFlushMs = 0;
  private lastPayoutCheckMs = 0;
  private restoredHeatId: string | null = null;
  private busy = false;
  private readonly shared: CachedRead<SharedBoard>;
  private weekendCache: { weekendId: string; at: number; scores: WeekendScore[] } | null = null;

  constructor(
    private readonly store: FishingTournamentStore,
    private readonly realm: string,
    private readonly sim: () => TournamentSimView | null,
    private readonly now: () => number = Date.now,
    private readonly log: (msg: string, err?: unknown) => void = (msg, err) =>
      console.error(msg, err ?? ''),
    /** The viewer's token-shop line (fishing_tournament_shop.ts viewerShop). */
    private readonly shop?: (accountId: number) => Promise<FishingTournamentBoard['shop']>,
  ) {
    this.shared = createCachedRead(
      async () => {
        const [latest, overall] = await Promise.all([
          store.latestWeekend(),
          store.overall(TOURNAMENT_BOARD_SIZE),
        ]);
        return {
          latest: latest
            ? {
                weekendId: latest.weekendId,
                entrants: latest.entrants,
                winners: latest.winners.map((w) => ({ ...w })),
              }
            : null,
          overall: overall.map((o, i) => ({ rank: i + 1, ...o })),
        };
      },
      { ttlMs: BOARD_TTL_MS, now },
    );
  }

  /** Once a second. Never throws; one piece of work in flight at a time. */
  tick(): void {
    if (this.busy) return;
    this.busy = true;
    void this.step()
      .catch((err) => this.log('fishing tournament tick failed:', err))
      .finally(() => {
        this.busy = false;
      });
  }

  /** The tick's work, awaitable for tests. */
  async step(): Promise<void> {
    const sim = this.sim();
    if (!sim) return;
    const state = sim.fishingSchoolState.tournament;
    const now = this.now();
    // A closed heat: its final scores, whole.
    while (state.finished.length > 0) {
      const done = state.finished[0];
      if (isWeekendId(done.weekendId)) {
        await this.store.upsertEntries(
          done.heatId,
          done.weekendId,
          this.realm,
          savedRows(done.entries),
        );
      }
      state.finished.shift();
      this.weekendCache = null;
    }
    const heat = state.heat;
    if (heat && isWeekendId(heat.weekendId)) {
      if (this.restoredHeatId !== heat.heatId) {
        const rows = await this.store.loadHeat(heat.heatId, this.realm);
        restoreTournamentEntries(
          state,
          heat.heatId,
          rows.map((r) => ({
            key: `a:${r.accountId}`,
            accountId: r.accountId,
            name: r.name,
            totalCg: r.totalCg,
            catches: r.catches,
            bestCg: r.bestCg,
            reachedSec: r.reachedSec,
          })),
        );
        this.restoredHeatId = heat.heatId;
      }
      if (now - this.lastFlushMs >= FLUSH_INTERVAL_MS) {
        this.lastFlushMs = now;
        const dirty = [...state.entries.values()].filter((e) => e.dirty);
        for (const e of dirty) e.dirty = false;
        try {
          await this.store.upsertEntries(heat.heatId, heat.weekendId, this.realm, savedRows(dirty));
        } catch (err) {
          for (const e of dirty) e.dirty = true;
          throw err;
        }
      }
    }
    if (now - this.lastPayoutCheckMs >= PAYOUT_CHECK_MS) {
      this.lastPayoutCheckMs = now;
      await this.payDueWeekends(now);
    }
  }

  /** Pay every saved weekend whose last heat ended at least the grace ago. */
  async payDueWeekends(now: number): Promise<string[]> {
    const paid: string[] = [];
    for (const weekendId of await this.store.unpaidWeekends()) {
      if (!isWeekendId(weekendId)) continue;
      if (now < weekendClosesAtMs(weekendId) + PAYOUT_GRACE_MS) continue;
      const rows = await this.store.payWeekend(weekendId, rankWeekendPayout, TOURNAMENT_BOARD_SIZE);
      if (rows !== null) {
        paid.push(weekendId);
        console.log(`fishing tournament: paid weekend ${weekendId} to ${rows.length} accounts`);
      }
    }
    if (paid.length > 0) {
      this.shared.bust();
      this.weekendCache = null;
    }
    return paid;
  }

  /** The weekend whose standings are open: the running heat's, or the one
   *  between its heats. Null once its last heat has ended. */
  private openWeekendId(state: FishingTournamentState): string | null {
    if (state.heat) return isWeekendId(state.heat.weekendId) ? state.heat.weekendId : null;
    const next = nextTournamentHeat(this.now());
    return next.index > 0 ? next.weekendId : null;
  }

  private async weekendScores(weekendId: string): Promise<WeekendScore[]> {
    const c = this.weekendCache;
    if (c && c.weekendId === weekendId && this.now() - c.at < BOARD_TTL_MS) return c.scores;
    const scores = await this.store.weekendBest(weekendId);
    this.weekendCache = { weekendId, at: this.now(), scores };
    return scores;
  }

  /** The board for one viewer (null when anonymous). */
  async board(accountId: number | null): Promise<FishingTournamentBoard> {
    const sim = this.sim();
    const state = sim?.fishingSchoolState.tournament ?? null;
    const viewerKey = accountId === null ? null : `a:${accountId}`;
    const live = state && sim ? liveTournamentStandings(state, viewerKey, sim.tickCount) : null;
    const [shared, self] = await Promise.all([
      this.shared.read(),
      accountId === null ? Promise.resolve(null) : this.store.selfPurse(accountId),
    ]);
    let weekend: FishingTournamentBoard['weekend'] = null;
    const weekendId = state ? this.openWeekendId(state) : null;
    if (weekendId && state) {
      // Saved best heats, raised by the live heat where it already beats them.
      const best = new Map<number, WeekendScore>();
      for (const s of await this.weekendScores(weekendId)) best.set(s.accountId, s);
      if (state.heat && state.heat.weekendId === weekendId) {
        for (const e of state.entries.values()) {
          if (e.accountId === null || e.totalCg <= 0) continue;
          const have = best.get(e.accountId);
          if (!have || have.totalCg < e.totalCg) {
            best.set(e.accountId, {
              accountId: e.accountId,
              name: e.name,
              totalCg: e.totalCg,
              heatId: state.heat.heatId,
              reachedSec: e.reachedSec,
            });
          }
        }
      }
      const ranked = rankWeekendPayout([...best.values()]);
      const row = (r: (typeof ranked)[number]): FishingTournamentRow => ({
        rank: r.rank,
        name: r.name,
        totalCg: r.totalCg,
      });
      const mine = accountId === null ? undefined : ranked.find((r) => r.accountId === accountId);
      weekend = {
        weekendId,
        leaders: ranked.slice(0, TOURNAMENT_BOARD_SIZE).map(row),
        self: mine ? row(mine) : null,
      };
    }
    return {
      live,
      weekend,
      latest: shared.latest,
      overall: shared.overall,
      self,
      nextHeatStartMs: nextTournamentHeat(this.now()).startMs,
      shop: accountId === null || !this.shop ? null : await this.shop(accountId),
    };
  }
}
