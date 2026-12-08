import { describe, expect, it } from 'vitest';
import { hostTournamentHeatAt } from '../../server/fishing_tournament_calendar';
import type {
  FishingTournamentStore,
  SavedEntryRow,
  WinnerJson,
} from '../../server/fishing_tournament_db';
import {
  FishingTournamentService,
  PAYOUT_GRACE_MS,
  type TournamentSimView,
} from '../../server/fishing_tournament_service';
import {
  FishingTournamentState,
  rankWeekendPayout,
  type WeekendPayoutRow,
  type WeekendScore,
  weekendClosesAtMs,
} from '../../src/sim/fishing_tournament';

/** An in-memory store with the SQL's semantics. */
class FakeStore implements FishingTournamentStore {
  entries = new Map<string, SavedEntryRow & { heatId: string; weekendId: string; realm: string }>();
  weekends = new Map<string, { entrants: number; winners: WinnerJson[] }>();
  purses = new Map<
    number,
    {
      name: string;
      tokens: number;
      tokensEarned: number;
      wins: number;
      podiums: number;
      bestCg: number;
    }
  >();
  upserts = 0;

  async upsertEntries(
    heatId: string,
    weekendId: string,
    realm: string,
    rows: readonly SavedEntryRow[],
  ) {
    if (rows.length === 0) return;
    this.upserts++;
    for (const r of rows)
      this.entries.set(`${heatId}|${realm}|${r.accountId}`, { ...r, heatId, weekendId, realm });
  }
  async loadHeat(heatId: string, realm: string) {
    return [...this.entries.values()].filter((e) => e.heatId === heatId && e.realm === realm);
  }
  async weekendBest(weekendId: string): Promise<WeekendScore[]> {
    const best = new Map<number, WeekendScore>();
    for (const e of this.entries.values()) {
      if (e.weekendId !== weekendId || e.totalCg <= 0) continue;
      const have = best.get(e.accountId);
      if (!have || e.totalCg > have.totalCg) {
        best.set(e.accountId, {
          accountId: e.accountId,
          name: e.name,
          totalCg: e.totalCg,
          heatId: e.heatId,
          reachedSec: e.reachedSec,
        });
      }
    }
    return [...best.values()];
  }
  async unpaidWeekends() {
    return [...new Set([...this.entries.values()].map((e) => e.weekendId))].filter(
      (w) => !this.weekends.has(w),
    );
  }
  async payWeekend(
    weekendId: string,
    compute: (s: WeekendScore[]) => WeekendPayoutRow[],
    winnersCount: number,
  ) {
    if (this.weekends.has(weekendId)) return null;
    const paid = compute(await this.weekendBest(weekendId));
    for (const p of paid) {
      const have = this.purses.get(p.accountId) ?? {
        name: p.name,
        tokens: 0,
        tokensEarned: 0,
        wins: 0,
        podiums: 0,
        bestCg: 0,
      };
      this.purses.set(p.accountId, {
        name: p.name,
        tokens: have.tokens + p.tokens,
        tokensEarned: have.tokensEarned + p.tokens,
        wins: have.wins + (p.rank === 1 ? 1 : 0),
        podiums: have.podiums + (p.rank <= 3 ? 1 : 0),
        bestCg: Math.max(have.bestCg, p.totalCg),
      });
    }
    this.weekends.set(weekendId, {
      entrants: paid.length,
      winners: paid
        .slice(0, winnersCount)
        .map((p) => ({ rank: p.rank, name: p.name, totalCg: p.totalCg, tokens: p.tokens })),
    });
    for (const [k, e] of this.entries) if (e.weekendId === weekendId) this.entries.delete(k);
    return paid;
  }
  async latestWeekend() {
    const ids = [...this.weekends.keys()].sort();
    const id = ids[ids.length - 1];
    return id ? { weekendId: id, ...this.weekends.get(id)! } : null;
  }
  async overall(limit: number) {
    return [...this.purses.entries()]
      .sort((a, b) => b[1].tokensEarned - a[1].tokensEarned || b[1].wins - a[1].wins || a[0] - b[0])
      .slice(0, limit)
      .map(([, p]) => ({
        name: p.name,
        tokensEarned: p.tokensEarned,
        wins: p.wins,
        bestCg: p.bestCg,
      }));
  }
  async selfPurse(accountId: number) {
    const p = this.purses.get(accountId);
    return p ? { tokens: p.tokens, tokensEarned: p.tokensEarned, wins: p.wins } : null;
  }
}

function world(): TournamentSimView & {
  fishingSchoolState: { tournament: FishingTournamentState };
} {
  return { fishingSchoolState: { tournament: new FishingTournamentState() }, tickCount: 0 };
}

const HEAT1 = Date.UTC(2026, 11, 5, 10, 30);

function openHeat(sim: ReturnType<typeof world>, heatId: string, weekendId: string) {
  sim.fishingSchoolState.tournament.heat = {
    heatId,
    weekendId,
    index: Number(heatId.slice(-1)) - 1,
    openedAtTick: 0,
    endsAtTick: 72_000,
  };
}

function entry(accountId: number, totalCg: number, reachedSec = 100) {
  return {
    key: `a:${accountId}`,
    accountId,
    name: `Angler${accountId}`,
    totalCg,
    catches: 3,
    bestCg: totalCg,
    reachedSec,
    dirty: true,
  };
}

describe('the tournament host clock', () => {
  it('feeds the running heat with whole seconds left, and nothing between heats', () => {
    expect(hostTournamentHeatAt(HEAT1)).toEqual({
      heatId: '2026-12-05#1',
      weekendId: '2026-12-05',
      index: 0,
      endsInSec: 1800,
    });
    expect(hostTournamentHeatAt(Date.UTC(2026, 11, 5, 12))).toBeNull();
    expect(hostTournamentHeatAt(Date.UTC(2026, 11, 5, 18, 0, 1))?.index).toBe(1);
  });
});

describe('FishingTournamentService', () => {
  it('flushes only what changed, and the final scores when a heat closes', async () => {
    const store = new FakeStore();
    const sim = world();
    let now = HEAT1;
    const svc = new FishingTournamentService(
      store,
      'realm-a',
      () => sim,
      () => now,
    );
    openHeat(sim, '2026-12-05#1', '2026-12-05');
    const state = sim.fishingSchoolState.tournament;
    state.entries.set('a:1', entry(1, 500));
    await svc.step();
    expect(store.entries.get('2026-12-05#1|realm-a|1')?.totalCg).toBe(500);
    expect(state.entries.get('a:1')?.dirty).toBe(false);
    // Nothing dirty: no write, even past the flush interval.
    now += 60_000;
    const writes = store.upserts;
    await svc.step();
    expect(store.upserts).toBe(writes);
    // The heat closes with a higher total: the final flush carries it.
    state.finished.push({
      heatId: '2026-12-05#1',
      weekendId: '2026-12-05',
      entries: [{ ...entry(1, 900), dirty: false }],
    });
    state.heat = null;
    await svc.step();
    expect(store.entries.get('2026-12-05#1|realm-a|1')?.totalCg).toBe(900);
    expect(state.finished).toHaveLength(0);
  });

  it('never saves a practice heat', async () => {
    const store = new FakeStore();
    const sim = world();
    const svc = new FishingTournamentService(
      store,
      'r',
      () => sim,
      () => HEAT1,
    );
    openHeat(sim, 'dev-1', 'dev');
    sim.fishingSchoolState.tournament.entries.set('a:1', entry(1, 500));
    await svc.step();
    expect(store.entries.size).toBe(0);
  });

  it('restores a heat after a restart', async () => {
    const store = new FakeStore();
    await store.upsertEntries('2026-12-05#1', '2026-12-05', 'r', [
      { accountId: 7, name: 'Bea', totalCg: 640, catches: 4, bestCg: 300, reachedSec: 900 },
    ]);
    const sim = world();
    const svc = new FishingTournamentService(
      store,
      'r',
      () => sim,
      () => HEAT1,
    );
    openHeat(sim, '2026-12-05#1', '2026-12-05');
    await svc.step();
    expect(sim.fishingSchoolState.tournament.entries.get('a:7')).toMatchObject({
      totalCg: 640,
      reachedSec: 900,
    });
  });

  it("pays each account's best heat once, after the weekend closes", async () => {
    const store = new FakeStore();
    const sim = world();
    const close = weekendClosesAtMs('2026-12-05');
    let now = close + 1000;
    const svc = new FishingTournamentService(
      store,
      'r',
      () => sim,
      () => now,
    );
    // Account 1: two heats, best 900. Account 2: 900 too, but reached in a later heat.
    await store.upsertEntries('2026-12-05#1', '2026-12-05', 'r', [
      { accountId: 1, name: 'Ash', totalCg: 400, catches: 2, bestCg: 300, reachedSec: 10 },
      { accountId: 3, name: 'Cy', totalCg: 50, catches: 1, bestCg: 50, reachedSec: 5 },
    ]);
    await store.upsertEntries('2026-12-05#2', '2026-12-05', 'r', [
      { accountId: 1, name: 'Ash', totalCg: 900, catches: 5, bestCg: 300, reachedSec: 3000 },
    ]);
    await store.upsertEntries('2026-12-05#3', '2026-12-05', 'other-realm', [
      { accountId: 2, name: 'Bo', totalCg: 900, catches: 5, bestCg: 300, reachedSec: 10 },
    ]);
    // Inside the grace: nothing yet.
    expect(await svc.payDueWeekends(now)).toEqual([]);
    now = close + PAYOUT_GRACE_MS;
    expect(await svc.payDueWeekends(now)).toEqual(['2026-12-05']);
    // 1st 15 + 1, 2nd 12 + 1, 3rd 10 + 1.
    expect(store.purses.get(1)).toMatchObject({ tokens: 16, wins: 1 });
    expect(store.purses.get(2)).toMatchObject({ tokens: 13, wins: 0 });
    expect(store.purses.get(3)).toMatchObject({ tokens: 11 });
    expect(store.entries.size).toBe(0);
    // A second payout of the same weekend pays nothing.
    expect(await svc.payDueWeekends(now)).toEqual([]);
    expect(store.purses.get(1)?.tokens).toBe(16);

    const board = await svc.board(2);
    expect(board.latest?.winners.map((w) => [w.rank, w.name, w.tokens])).toEqual([
      [1, 'Ash', 16],
      [2, 'Bo', 13],
      [3, 'Cy', 11],
    ]);
    expect(board.overall[0]).toMatchObject({ rank: 1, name: 'Ash', tokensEarned: 16, wins: 1 });
    expect(board.self).toEqual({ tokens: 13, tokensEarned: 13, wins: 0 });
  });

  it('shows the live heat and the weekend so far, raised by the live heat', async () => {
    const store = new FakeStore();
    const sim = world();
    const svc = new FishingTournamentService(
      store,
      'r',
      () => sim,
      () => Date.UTC(2026, 11, 5, 18, 30),
    );
    await store.upsertEntries('2026-12-05#1', '2026-12-05', 'r', [
      { accountId: 1, name: 'Ash', totalCg: 700, catches: 4, bestCg: 300, reachedSec: 10 },
      { accountId: 2, name: 'Bo', totalCg: 300, catches: 2, bestCg: 200, reachedSec: 10 },
    ]);
    openHeat(sim, '2026-12-05#2', '2026-12-05');
    sim.fishingSchoolState.tournament.entries.set('a:2', entry(2, 800, 40));
    const board = await svc.board(2);
    expect(board.live?.leaders).toEqual([{ rank: 1, name: 'Angler2', totalCg: 800 }]);
    expect(board.live?.self?.rank).toBe(1);
    expect(board.weekend?.leaders.map((r) => [r.name, r.totalCg])).toEqual([
      ['Angler2', 800],
      ['Ash', 700],
    ]);
    expect(board.weekend?.self).toEqual({ rank: 1, name: 'Angler2', totalCg: 800 });
    expect(board.self).toBeNull();
  });
});

describe('rankWeekendPayout', () => {
  it('pays the place table to the top ten and one token to everyone who landed a fish', () => {
    const scores = Array.from({ length: 12 }, (_, i) => ({
      accountId: i + 1,
      name: `A${i}`,
      totalCg: 1000 - i * 10,
      heatId: 'w#1',
      reachedSec: 0,
    }));
    expect(rankWeekendPayout(scores).map((r) => r.tokens)).toEqual([
      16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 1, 1,
    ]);
  });
});
