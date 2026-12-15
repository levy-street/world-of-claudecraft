// The Master Baiter Invitational's world state: which heat runs now and every
// entrant's running score in it.
//
// THE SIM NEVER DECIDES THE DATE. The server writes `hostHeat` every tick from
// the calendar (schedule.ts via server/sim_calendar_feed.ts); offline and
// headless worlds feed nothing, so the tournament is closed there unless
// `/dev tournament on` sets `devOverride`. The 1 Hz update below turns the
// wanted heat into an open/close edge.
//
// SCORES. One entry per ENTRANT: an account online (every character of it adds
// to the one total), a character offline. The score is the total weight landed
// in this heat, in hundredths of a pound. Ties go to whoever reached the total
// first, measured in seconds into the heat so a restored entry keeps its place.
//
// The state hangs off FishingSchoolState (`ctx.fishingSchools.tournament`)
// because the pools ARE the schools' slots; nothing here is persisted by the
// sim. The server drains `finished` and flushes dirty entries to Postgres.

import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { DT } from '../types';

/** What the host says should be running. */
export interface HostHeat {
  heatId: string;
  weekendId: string;
  index: number;
  /** Whole seconds until the heat ends, >= 1. */
  endsInSec: number;
}

export interface OpenHeat {
  heatId: string;
  weekendId: string;
  index: number;
  openedAtTick: number;
  endsAtTick: number;
}

export interface TournamentEntry {
  readonly key: string;
  readonly accountId: number | null;
  /** The character that last landed a fish for this entrant. */
  name: string;
  totalCg: number;
  catches: number;
  bestCg: number;
  /** Seconds into the heat at which the current total was reached. */
  reachedSec: number;
  /** Changed since the host last flushed it. */
  dirty: boolean;
}

export interface FinishedHeat {
  heatId: string;
  weekendId: string;
  entries: TournamentEntry[];
}

export class FishingTournamentState {
  hostHeat: HostHeat | null = null;
  /** undefined: follow the host. null: forced closed. A heat: forced open. */
  devOverride: HostHeat | null | undefined = undefined;
  heat: OpenHeat | null = null;
  readonly entries = new Map<string, TournamentEntry>();
  /** Closed heats the host has not collected yet. */
  readonly finished: FinishedHeat[] = [];
  /** Bumped on every score or heat change: the board's cache key. */
  rev = 0;
}

export function wantedHeat(state: FishingTournamentState): HostHeat | null {
  return state.devOverride !== undefined ? state.devOverride : state.hostHeat;
}

/** The entrant key: the account when there is one, else the character. */
export function tournamentEntrantKey(
  meta: Pick<PlayerMeta, 'accountId' | 'characterId' | 'entityId'>,
): string {
  if (typeof meta.accountId === 'number') return `a:${meta.accountId}`;
  return `c:${meta.characterId ?? meta.entityId}`;
}

/** Entries best first: heavier total, then earlier to reach it, then key. */
export function rankTournamentEntries(entries: Iterable<TournamentEntry>): TournamentEntry[] {
  return [...entries]
    .filter((e) => e.totalCg > 0)
    .sort(
      (a, b) =>
        b.totalCg - a.totalCg ||
        a.reachedSec - b.reachedSec ||
        (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
    );
}

/** The 1-based place of an entrant in the running heat, or 0. */
export function tournamentPlaceOf(state: FishingTournamentState, key: string): number {
  const ranked = rankTournamentEntries(state.entries.values());
  const i = ranked.findIndex((e) => e.key === key);
  return i < 0 ? 0 : i + 1;
}

/** Open or close a heat to match what the host (or the dev override) wants.
 *  Returns what changed so the pools can follow in the same sweep. Zero rng. */
export function updateFishingTournament(
  ctx: SimContext,
  state: FishingTournamentState = ctx.fishingSchools.tournament,
): 'opened' | 'closed' | 'switched' | null {
  const want = wantedHeat(state);
  const tick = ctx.tickCount;
  if (state.heat && want && want.heatId === state.heat.heatId) {
    if (state.devOverride === undefined) {
      // Keep the end in step with the host clock (a stalled loop must not run long).
      state.heat.endsAtTick = tick + Math.ceil(want.endsInSec / DT);
      return null;
    }
    // A practice heat runs on the sim's own clock and hands back to the host.
    if (tick < state.heat.endsAtTick) return null;
    state.devOverride = undefined;
    return updateFishingTournament(ctx, state);
  }
  if (!state.heat && !want) return null;
  const hadHeat = state.heat !== null;
  if (state.heat) closeHeat(ctx, state);
  if (want) {
    state.heat = {
      heatId: want.heatId,
      weekendId: want.weekendId,
      index: want.index,
      openedAtTick: tick,
      endsAtTick: tick + Math.ceil(want.endsInSec / DT),
    };
    state.rev++;
    announce(ctx, 'heatStart', want.index);
    return hadHeat ? 'switched' : 'opened';
  }
  return 'closed';
}

function closeHeat(ctx: SimContext, state: FishingTournamentState): void {
  const heat = state.heat;
  if (!heat) return;
  const ranked = rankTournamentEntries(state.entries.values());
  state.finished.push({
    heatId: heat.heatId,
    weekendId: heat.weekendId,
    entries: [...state.entries.values()].map((e) => ({ ...e })),
  });
  // Each online entrant hears their own result; everyone else hears the close.
  for (const meta of ctx.players.values()) {
    const key = tournamentEntrantKey(meta);
    const place = ranked.findIndex((e) => e.key === key) + 1;
    const entry = state.entries.get(key);
    ctx.emit({
      type: 'fishingTournament',
      kind: 'heatEnd',
      pid: meta.entityId,
      heatIndex: heat.index,
      ...(entry && entry.totalCg > 0 ? { totalCg: entry.totalCg, place } : {}),
    });
  }
  state.heat = null;
  state.entries.clear();
  state.rev++;
}

function announce(ctx: SimContext, kind: 'heatStart', heatIndex: number): void {
  for (const meta of ctx.players.values()) {
    ctx.emit({ type: 'fishingTournament', kind, pid: meta.entityId, heatIndex });
  }
}

/** Add one landed fish to the entrant's running total. */
export function recordTournamentCatch(
  ctx: SimContext,
  meta: Pick<PlayerMeta, 'accountId' | 'characterId' | 'entityId' | 'name'>,
  weightCg: number,
): TournamentEntry | null {
  const state = ctx.fishingSchools.tournament;
  const heat = state.heat;
  if (!heat) return null;
  const key = tournamentEntrantKey(meta);
  let entry = state.entries.get(key);
  if (!entry) {
    entry = {
      key,
      accountId: typeof meta.accountId === 'number' ? meta.accountId : null,
      name: meta.name,
      totalCg: 0,
      catches: 0,
      bestCg: 0,
      reachedSec: 0,
      dirty: true,
    };
    state.entries.set(key, entry);
  }
  entry.name = meta.name;
  entry.totalCg += weightCg;
  entry.catches++;
  entry.bestCg = Math.max(entry.bestCg, weightCg);
  entry.reachedSec = Math.floor((ctx.tickCount - heat.openedAtTick) * DT);
  entry.dirty = true;
  state.rev++;
  return entry;
}

/** Seed the running heat with what the host saved before a restart. An entry the
 *  sim already holds keeps whichever total is larger. */
export function restoreTournamentEntries(
  state: FishingTournamentState,
  heatId: string,
  rows: readonly Omit<TournamentEntry, 'dirty'>[],
): void {
  if (!state.heat || state.heat.heatId !== heatId) return;
  for (const row of rows) {
    const have = state.entries.get(row.key);
    if (have && have.totalCg >= row.totalCg) continue;
    state.entries.set(row.key, { ...row, dirty: false });
  }
  state.rev++;
}
