import { describe, expect, it } from 'vitest';
import {
  CATCH_BASKET_ITEM_ID,
  TOURNAMENT_MASTER_NPC_ID,
  TOURNAMENT_MASTER_POSTS,
  TOURNAMENT_POOL_CATCH,
  TOURNAMENT_POOL_LIFETIME_SEC,
  TOURNAMENT_SPECIES,
} from '../src/sim/content/fishing_tournament';
import { NPCS } from '../src/sim/data';
import {
  nextTournamentHeat,
  rankTournamentEntries,
  rollTournamentCatch,
  type TournamentEntry,
  tournamentHeatAt,
  updateFishingTournament,
  weekendClosesAtMs,
  weekendsClosedBetween,
} from '../src/sim/fishing_tournament';
import { handleFishingTournamentDevChat } from '../src/sim/fishing_tournament/dev';
import { startFishing } from '../src/sim/professions/fishing';
import {
  decodeFishingSchoolRows,
  type FishingSchool,
} from '../src/sim/professions/fishing_schools';
import { Sim } from '../src/sim/sim';
import { DT, type SimEvent } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

const utc = (y: number, m: number, d: number, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min);

describe('tournament calendar', () => {
  it('holds three one-hour heats on the first and third Saturday, 10, 18 and 02 UTC', () => {
    // December 2026: Saturdays are the 5th, 12th, 19th and 26th.
    expect(tournamentHeatAt(utc(2026, 12, 5, 10, 0))?.heatId).toBe('2026-12-05#1');
    expect(tournamentHeatAt(utc(2026, 12, 5, 10, 59))?.heatId).toBe('2026-12-05#1');
    expect(tournamentHeatAt(utc(2026, 12, 5, 11, 0))).toBeNull();
    expect(tournamentHeatAt(utc(2026, 12, 5, 18, 30))?.heatId).toBe('2026-12-05#2');
    expect(tournamentHeatAt(utc(2026, 12, 6, 2, 30))?.heatId).toBe('2026-12-05#3');
    expect(tournamentHeatAt(utc(2026, 12, 6, 2, 30))?.weekendId).toBe('2026-12-05');
    expect(tournamentHeatAt(utc(2026, 12, 12, 10, 30))).toBeNull();
    expect(tournamentHeatAt(utc(2026, 12, 19, 10, 30))?.heatId).toBe('2026-12-19#1');
    expect(tournamentHeatAt(utc(2026, 12, 26, 10, 30))).toBeNull();
  });

  it('finds the next heat across a month and a year end', () => {
    expect(nextTournamentHeat(utc(2026, 12, 3)).heatId).toBe('2026-12-05#1');
    expect(nextTournamentHeat(utc(2026, 12, 5, 10, 30)).heatId).toBe('2026-12-05#2');
    // After the 19th's weekend the next is January 2027's first Saturday, the 2nd.
    expect(nextTournamentHeat(utc(2026, 12, 20, 3)).heatId).toBe('2027-01-02#1');
  });

  it('closes a weekend when its third heat ends', () => {
    expect(weekendClosesAtMs('2026-12-05')).toBe(utc(2026, 12, 6, 3));
    expect(weekendsClosedBetween(utc(2026, 12, 6, 2), utc(2026, 12, 6, 4))).toEqual(['2026-12-05']);
    expect(weekendsClosedBetween(utc(2026, 12, 6, 3), utc(2026, 12, 6, 4))).toEqual([]);
  });
});

describe('tournament catch roll', () => {
  it('lands the three fish at 60/30/10, each inside its own weight range', () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const { species, weightCg } = rollTournamentCatch((i + 0.5) / 1000);
      counts[species.id] = (counts[species.id] ?? 0) + 1;
      expect(weightCg).toBeGreaterThanOrEqual(species.minCg);
      expect(weightCg).toBeLessThanOrEqual(species.maxCg);
    }
    expect(counts).toEqual({ spritefin_darter: 600, ribbonback_bream: 300, crowned_kingjaw: 100 });
    expect(TOURNAMENT_SPECIES.map((s) => [s.minCg, s.maxCg])).toEqual([
      [50, 200],
      [200, 700],
      [700, 2500],
    ]);
  });

  it('makes the heaviest fish of a species the rare ones', () => {
    const kingjaws = Array.from({ length: 100 }, (_, i) => rollTournamentCatch(0.9 + i / 1000));
    const heavy = kingjaws.filter((c) => c.weightCg >= 2140).length;
    const light = kingjaws.filter((c) => c.weightCg < 1060).length;
    expect(light).toBeGreaterThan(heavy * 2);
    expect(rollTournamentCatch(0.99999).weightCg).toBeGreaterThan(2480);
  });
});

describe('tournament ranking', () => {
  const e = (key: string, totalCg: number, reachedSec: number): TournamentEntry => ({
    key,
    accountId: null,
    name: key,
    totalCg,
    catches: 1,
    bestCg: totalCg,
    reachedSec,
    dirty: false,
  });
  it('ranks by total weight, then by who reached it first, and drops empty entrants', () => {
    const ranked = rankTournamentEntries([
      e('a', 500, 900),
      e('b', 700, 1200),
      e('c', 500, 300),
      e('d', 0, 0),
    ]);
    expect(ranked.map((r) => r.key)).toEqual(['b', 'c', 'a']);
  });
});

/** A warrior on the Eastbrook lake bank with a pole, facing the water. */
function angler(opts: { basket?: boolean } = {}) {
  const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior', autoEquip: true });
  const stand = { x: -93.2, z: 68.7 };
  const water = { x: -98, z: 70 };
  const p = sim.player;
  p.pos = { x: stand.x, y: groundHeight(stand.x, stand.z, WORLD_SEED), z: stand.z };
  p.prevPos = { ...p.pos };
  p.facing = Math.atan2(water.x - stand.x, water.z - stand.z);
  const meta = sim.players.get(sim.playerId)!;
  meta.gatheringProficiency.fishing = 0;
  sim.addItem('simple_fishing_pole', 1);
  if (opts.basket !== false) sim.addItem(CATCH_BASKET_ITEM_ID, 1);
  return { sim, p, meta, water };
}

type Angler = ReturnType<typeof angler>;

/** Run the sim until the 1 Hz sweep has run once more. */
function sweepOnce(sim: Sim): void {
  for (let i = 0; i < Math.round(1 / DT) + 1; i++) sim.tick();
}

function openHeat(a: Angler, heatId = 'test-heat'): FishingSchool {
  a.sim.ctx.fishingSchools.tournament.devOverride = {
    heatId,
    weekendId: 'dev',
    index: 0,
    endsInSec: 3600,
  };
  updateFishingTournament(a.sim.ctx);
  const heat = a.sim.ctx.fishingSchools.tournament.heat;
  expect(heat?.heatId).toBe(heatId);
  return a.sim.ctx.fishingSchools.add(
    { zoneId: 'eastbrook_vale', x: a.water.x, z: a.water.z },
    TOURNAMENT_POOL_CATCH,
    heat!.endsAtTick,
    { rich: false, regular: 3, prized: 0 },
    heatId,
  );
}

function reel(a: Angler, u: number): SimEvent[] {
  const { sim, p, meta } = a;
  startFishing(sim.ctx, p, meta);
  expect(p.fishBiteAtTick).toBeGreaterThan(0);
  p.fishReelDeadlineTick = sim.tickCount + 1;
  const next = sim.ctx.rng.next;
  sim.ctx.rng.next = () => u;
  const from = sim.events.length;
  startFishing(sim.ctx, p, meta);
  sim.ctx.rng.next = next;
  return sim.events.slice(from);
}

const tourneyEvents = (events: SimEvent[]) =>
  events.filter((e) => e.type === 'fishingTournament') as Extract<
    SimEvent,
    { type: 'fishingTournament' }
  >[];

describe('tournament pools', () => {
  it('turns every school into a tournament pool while a heat runs, and back after', () => {
    const { sim } = angler();
    const schools = sim.ctx.fishingSchools;
    for (let i = 0; i < 3; i++) sweepOnce(sim);
    expect([...schools.schools.values()].every((s) => s.heatId === null)).toBe(true);
    const before = schools.schools.size;
    expect(before).toBeGreaterThan(20);
    schools.tournament.devOverride = { heatId: 'h1', weekendId: 'dev', index: 0, endsInSec: 3600 };
    sweepOnce(sim);
    const pools = [...schools.schools.values()];
    expect(pools.length).toBe(before);
    expect(pools.every((s) => s.heatId === 'h1' && s.prizedItemId === TOURNAMENT_POOL_CATCH)).toBe(
      true,
    );
    const lifeTicks = TOURNAMENT_POOL_LIFETIME_SEC / DT;
    expect(pools.every((s) => s.expiresAtTick - sim.tickCount <= lifeTicks + 1)).toBe(true);
    // Thornpeak still holds no water at all.
    expect(pools.some((s) => s.zoneId === 'thornpeak_heights')).toBe(false);
    const views = decodeFishingSchoolRows(JSON.parse(schools.wireJson()));
    expect(views.length).toBe(before);
    expect(views.every((v) => v.tournament && v.rodTier === 1 && v.skill === 0)).toBe(true);

    schools.tournament.devOverride = null;
    sweepOnce(sim);
    expect([...schools.schools.values()].every((s) => s.heatId === null)).toBe(true);
    expect(schools.schools.size).toBe(before);
  });

  it('caps a pool at the heat end', () => {
    const { sim } = angler();
    const schools = sim.ctx.fishingSchools;
    schools.tournament.devOverride = { heatId: 'h', weekendId: 'dev', index: 0, endsInSec: 120 };
    sweepOnce(sim);
    const end = schools.tournament.heat!.endsAtTick;
    expect([...schools.schools.values()].every((s) => s.expiresAtTick <= end)).toBe(true);
  });
});

describe('fishing a tournament pool', () => {
  it('needs a Catch Basket, and nothing else: no skill, no rod tier', () => {
    const a = angler({ basket: false });
    openHeat(a);
    const from = a.sim.events.length;
    startFishing(a.sim.ctx, a.p, a.meta);
    const errs = a.sim.events.slice(from).flatMap((e) => (e.type === 'error' ? [e.text] : []));
    expect(errs).toEqual(['You need a Catch Basket to fish in the Master Baiter Invitational.']);
    expect(a.p.castingAbility).toBeNull();

    a.sim.addItem(CATCH_BASKET_ITEM_ID, 1);
    startFishing(a.sim.ctx, a.p, a.meta);
    expect(a.p.fishBiteAtTick).toBeGreaterThan(0);
  });

  it('releases the fish: scores its weight, adds no item and no skill', () => {
    const a = angler();
    openHeat(a);
    const bagsBefore = JSON.stringify(a.meta.inventory);
    const events = tourneyEvents(reel(a, 0.95));
    const landed = events.find((e) => e.kind === 'catch');
    expect(landed).toMatchObject({ kind: 'catch', speciesId: 'crowned_kingjaw' });
    if (landed?.kind !== 'catch') throw new Error('no catch');
    expect(landed.totalCg).toBe(landed.weightCg);
    expect(JSON.stringify(a.meta.inventory)).toBe(bagsBefore);
    expect(a.meta.gatheringProficiency.fishing ?? 0).toBe(0);
    expect(a.meta.pendingGatherGrants).toEqual([]);

    const second = tourneyEvents(reel(a, 0.1)).find((e) => e.kind === 'catch');
    if (second?.kind !== 'catch') throw new Error('no second catch');
    expect(second.speciesId).toBe('spritefin_darter');
    expect(second.totalCg).toBe(landed.weightCg + second.weightCg);
    const entry = [...a.sim.ctx.fishingSchools.tournament.entries.values()][0];
    expect(entry).toMatchObject({ catches: 2, totalCg: second.totalCg, name: a.meta.name });
  });

  it('runs the pool dry for that angler', () => {
    const a = angler();
    openHeat(a);
    for (let i = 0; i < 3; i++) reel(a, 0.5);
    const from = a.sim.events.length;
    startFishing(a.sim.ctx, a.p, a.meta);
    const errs = a.sim.events.slice(from).flatMap((e) => (e.type === 'error' ? [e.text] : []));
    expect(errs).toEqual(['You have caught all the fish here.']);
  });

  it('scores nothing for a line that lands after its heat closed', () => {
    const a = angler();
    openHeat(a, 'old');
    startFishing(a.sim.ctx, a.p, a.meta);
    a.sim.ctx.fishingSchools.tournament.heat = null;
    a.p.fishReelDeadlineTick = a.sim.tickCount + 1;
    const from = a.sim.events.length;
    startFishing(a.sim.ctx, a.p, a.meta);
    const events = tourneyEvents(a.sim.events.slice(from));
    expect(events.map((e) => e.kind)).toEqual(['heatOver']);
  });

  it('tells every player the heat result when it closes, and hands the host the scores', () => {
    const a = angler();
    openHeat(a);
    reel(a, 0.5);
    const state = a.sim.ctx.fishingSchools.tournament;
    state.devOverride = null;
    const from = a.sim.events.length;
    updateFishingTournament(a.sim.ctx);
    const end = tourneyEvents(a.sim.events.slice(from)).find((e) => e.kind === 'heatEnd');
    expect(end).toMatchObject({ kind: 'heatEnd', place: 1 });
    expect(state.finished).toHaveLength(1);
    expect(state.finished[0].entries).toHaveLength(1);
    expect(state.entries.size).toBe(0);
  });
});

describe('the Tournament Master', () => {
  it('stands at all four ferry docks under one template, selling the basket', () => {
    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior' });
    expect(NPCS[TOURNAMENT_MASTER_NPC_ID].vendorItems).toEqual([CATCH_BASKET_ITEM_ID]);
    for (const post of TOURNAMENT_MASTER_POSTS) {
      const npc = sim.ctx.entities.get(post.entityId);
      expect(npc?.templateId, post.id).toBe(TOURNAMENT_MASTER_NPC_ID);
    }
  });
});

describe('/dev tournament rodskin', () => {
  it('wears a rod skin for a look check, refuses an unknown id, and takes it off', () => {
    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior' });
    const pid = sim.player.id;
    expect(
      handleFishingTournamentDevChat(sim.ctx, '/dev tournament rodskin cogwound_rod', pid),
    ).toBe(true);
    expect(sim.player.rodSkinId).toBe('cogwound_rod');
    handleFishingTournamentDevChat(sim.ctx, '/dev tournament rodskin forged_skin', pid);
    expect(sim.player.rodSkinId).toBe('cogwound_rod');
    handleFishingTournamentDevChat(sim.ctx, '/dev tournament rodskin off', pid);
    expect(sim.player.rodSkinId).toBeUndefined();
  });
});
