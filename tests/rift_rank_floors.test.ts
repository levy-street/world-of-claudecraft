import { describe, expect, it } from 'vitest';
import {
  RIFT_FLOOR_CLEAR_HOLD,
  RIFT_NORTHERN_ROW_ZONE_IDS,
  RIFT_RANK_FLOORS,
  type RiftRankFloor,
} from '../src/sim/content/rift/rank_floors';
import { loadRiftWorldState, serializeRiftWorldState } from '../src/sim/rift/persistence';
import {
  closeNaturalRiftPortal,
  eligibleRiftZones,
  type NaturalRiftPortal,
  newestRiftEventPerZone,
  RIFT_EVENT_HISTORY_LIMIT,
  RIFT_PORTAL_FIRST_AT,
  RIFT_PORTAL_RETRY_DELAY,
  RIFT_TIER_INFO,
  sealNaturalRiftPortalForRecovery,
  spawnNaturalRiftPortal,
  spawnRankFloorPortal,
  updateRiftPortals,
} from '../src/sim/rift/portals';
import {
  planRiftRankFloorSpawn,
  riftFloorsAfterRecentClears,
  riftZoneRollsTier,
} from '../src/sim/rift/rank_floors';
import { Rng } from '../src/sim/rng';
import { Sim } from '../src/sim/sim';
import type { RiftTier, ZoneDef } from '../src/sim/types';
import { EMPTY_TEST_WORLD } from './sim_shared';

const TIERS: readonly RiftTier[] = ['C', 'B', 'A', 'S'];

function makeSim(seed = 777) {
  return new Sim({
    seed,
    playerClass: 'warrior',
    noPlayer: true,
    riftPortals: true,
    world: EMPTY_TEST_WORLD,
  });
}

/** Run `passes` 1 Hz scheduler passes (one spawn per pass at most). */
function pump(sim: Sim, passes = eligibleRiftZones().length + 2): void {
  sim.tickCount += (10 - (sim.tickCount % 20) + 20) % 20;
  for (let i = 0; i < passes; i++) {
    updateRiftPortals(sim.ctx);
    sim.time += 1;
    sim.tickCount += 20;
  }
}

function fill(sim: Sim): void {
  sim.time = Math.max(sim.time, RIFT_PORTAL_FIRST_AT) + 0.1;
  pump(sim);
}

function admitting(sim: Sim): NaturalRiftPortal[] {
  return sim.naturalRiftPortals.filter((portal) => !portal.recoveryOnly);
}

function tierIn(sim: Sim, zoneId: string): RiftTier | undefined {
  return admitting(sim).find((portal) => portal.zoneId === zoneId)?.tier;
}

/** The floors as the scheduler judges them right now: each rift won inside
 *  RIFT_FLOOR_CLEAR_HOLD excuses one unit of its rank's floors. */
function heldFloors(sim: Sim): readonly RiftRankFloor[] {
  const clears = sim.riftEvents
    .filter((e) => e.firstClear && sim.time - e.firstClear.clearedAt < RIFT_FLOOR_CLEAR_HOLD)
    .map((e) => ({ zoneId: e.zoneId, tier: e.tier }));
  return riftFloorsAfterRecentClears(RIFT_RANK_FLOORS, clears);
}

function floorShortfalls(sim: Sim): string[] {
  const open = admitting(sim);
  const out: string[] = [];
  for (const floor of heldFloors(sim)) {
    const count = open.filter(
      (portal) =>
        portal.tier === floor.tier &&
        (floor.zoneIds === 'all' || floor.zoneIds.includes(portal.zoneId)),
    ).length;
    if (count < floor.min) {
      const scope = floor.zoneIds === 'all' ? 'all' : floor.zoneIds.join('+');
      out.push(`${scope} ${floor.tier} ${count}/${floor.min}`);
    }
  }
  return out;
}

/** Stamp a first clear on a portal's event exactly as production does. */
function stampWin(sim: Sim, portal: NaturalRiftPortal): void {
  const event = sim.riftEvents.find((candidate) => candidate.eventId === portal.eventId)!;
  event.status = 'cleared';
  event.firstClear = {
    partyKey: 'solo:1',
    memberIds: [1],
    memberNames: ['Sealer'],
    duration: 60,
    clearedAt: sim.time,
  };
}

/** A first clear, then the plain seal. */
function sealCleared(sim: Sim, portal: NaturalRiftPortal): void {
  stampWin(sim, portal);
  closeNaturalRiftPortal(sim.ctx, portal.id, 'sealed');
}

/** Nobody won: the portal times out. */
function collapse(sim: Sim, portal: NaturalRiftPortal): void {
  closeNaturalRiftPortal(sim.ctx, portal.id, 'collapsed');
}

function zone(id: string, weights: ZoneDef['riftTierWeights']): ZoneDef {
  return { id, riftTierWeights: weights } as ZoneDef;
}

describe('rift rank floors: pure planner', () => {
  const zones = [
    zone('a', { C: 1 }),
    zone('b', { B: 0.5, A: 0.5 }),
    zone('c', { B: 0.1, S: 0.9 }),
    zone('d', { A: 1 }),
  ];

  it('returns null when every floor is met', () => {
    const floors: RiftRankFloor[] = [{ zoneIds: 'all', tier: 'C', min: 1 }];
    expect(planRiftRankFloorSpawn(floors, [{ zoneId: 'a', tier: 'C' }], zones, 0)).toBeNull();
  });

  it('fills a zone-scoped floor in its own zone', () => {
    const floors: RiftRankFloor[] = [{ zoneIds: ['a'], tier: 'C', min: 1 }];
    expect(planRiftRankFloorSpawn(floors, [], zones, 7)).toEqual({ zoneId: 'a', tier: 'C' });
  });

  it('only hosts a rank in a zone whose weights can roll it, and never an occupied zone', () => {
    const floors: RiftRankFloor[] = [{ zoneIds: 'all', tier: 'B', min: 1 }];
    // b is occupied (by an A), a and d cannot roll B: c is the only host.
    expect(planRiftRankFloorSpawn(floors, [{ zoneId: 'b', tier: 'A' }], zones, 0)).toEqual({
      zoneId: 'c',
      tier: 'B',
    });
  });

  it('rotates the host by spawn ordinal over the candidates, in zone order', () => {
    const floors: RiftRankFloor[] = [{ zoneIds: 'all', tier: 'B', min: 1 }];
    expect(planRiftRankFloorSpawn(floors, [], zones, 0)?.zoneId).toBe('b');
    expect(planRiftRankFloorSpawn(floors, [], zones, 1)?.zoneId).toBe('c');
    expect(planRiftRankFloorSpawn(floors, [], zones, 2)?.zoneId).toBe('b');
  });

  it('skips zones whose placement failed and passes over a floor with no room', () => {
    const floors: RiftRankFloor[] = [
      { zoneIds: ['a'], tier: 'C', min: 1 },
      { zoneIds: 'all', tier: 'S', min: 1 },
    ];
    // a failed this pass: the C floor has no room, the S floor is still served.
    expect(planRiftRankFloorSpawn(floors, [], zones, 0, new Set(['a']))).toEqual({
      zoneId: 'c',
      tier: 'S',
    });
    expect(planRiftRankFloorSpawn(floors, [], zones, 0, new Set(['a', 'c']))).toBeNull();
  });

  it('counts a floor only inside its scope and judges floors in table order', () => {
    const floors: RiftRankFloor[] = [
      { zoneIds: ['b', 'c'], tier: 'B', min: 2 },
      { zoneIds: 'all', tier: 'A', min: 1 },
    ];
    // One B inside the scope is short of two; the A floor waits its turn.
    expect(planRiftRankFloorSpawn(floors, [{ zoneId: 'b', tier: 'B' }], zones, 0)).toEqual({
      zoneId: 'c',
      tier: 'B',
    });
  });

  it('displaces only an untouched surplus portal, and only when no zone is empty', () => {
    const floors: RiftRankFloor[] = [
      { zoneIds: 'all', tier: 'B', min: 1 },
      { zoneIds: 'all', tier: 'A', min: 1 },
    ];
    // b and c (the only B hosts) hold A and S, d holds the other A: b's A is
    // surplus (d still carries an A) and untouched, so b is taken over.
    const open = [
      { zoneId: 'a', tier: 'C' as const },
      { zoneId: 'b', tier: 'A' as const, untouched: true },
      { zoneId: 'c', tier: 'S' as const },
      { zoneId: 'd', tier: 'A' as const },
    ];
    expect(planRiftRankFloorSpawn(floors, open, zones, 0)).toEqual({
      zoneId: 'b',
      tier: 'B',
      displace: true,
    });
    // An entered (touched) resident is never displaced.
    const entered = open.map((p) => (p.zoneId === 'b' ? { ...p, untouched: false } : p));
    expect(planRiftRankFloorSpawn(floors, entered, zones, 0)).toBeNull();
    // A resident another floor still needs is never displaced: without d's A,
    // b holds the world's only A (d sits empty but cannot roll B).
    const needed = open.filter((p) => p.zoneId !== 'd');
    expect(planRiftRankFloorSpawn(floors, needed, zones, 0)).toBeNull();
    expect(
      planRiftRankFloorSpawn([floors[0]], needed, zones, 0),
      'with no A floor, the same untouched A is surplus and is displaced',
    ).toEqual({ zoneId: 'b', tier: 'B', displace: true });
    expect(
      planRiftRankFloorSpawn(floors, [...needed, { zoneId: 'd', tier: 'S' as const }], zones, 0),
    ).toBeNull();
  });
});

describe('rift rank floors: the clear hold', () => {
  it('each recent win excuses one unit of every floor of its rank whose scope holds it', () => {
    const floors: RiftRankFloor[] = [
      { zoneIds: ['n1', 'n2', 'n3'], tier: 'S', min: 2 },
      { zoneIds: 'all', tier: 'S', min: 1 },
      { zoneIds: 'all', tier: 'B', min: 1 },
    ];
    expect(riftFloorsAfterRecentClears(floors, [])).toBe(floors);
    expect(riftFloorsAfterRecentClears(floors, [{ zoneId: 'n2', tier: 'S' }])).toEqual([
      { zoneIds: ['n1', 'n2', 'n3'], tier: 'S', min: 1 },
      { zoneIds: 'all', tier: 'S', min: 0 },
      { zoneIds: 'all', tier: 'B', min: 1 },
    ]);
    // Outside the scoped floor's zones, only the world-wide floor is excused.
    expect(riftFloorsAfterRecentClears(floors, [{ zoneId: 'x', tier: 'S' }])[0].min).toBe(2);
    // Never below zero.
    const many = Array.from({ length: 5 }, () => ({ zoneId: 'n1', tier: 'S' as const }));
    expect(riftFloorsAfterRecentClears(floors, many).map((f) => f.min)).toEqual([0, 0, 1]);
  });

  it('ships a 30-minute hold', () => {
    expect(RIFT_FLOOR_CLEAR_HOLD).toBe(1800);
  });
});

describe('rift rank floors: the shipped table', () => {
  it('pins the maintainer floors literally', () => {
    expect(RIFT_NORTHERN_ROW_ZONE_IDS).toEqual(['amberfall', 'frostveil', 'drakelands']);
    expect(RIFT_RANK_FLOORS).toEqual([
      { zoneIds: ['farshore_isle'], tier: 'C', min: 1 },
      { zoneIds: ['willowfen'], tier: 'C', min: 1 },
      { zoneIds: ['amberfall', 'frostveil', 'drakelands'], tier: 'S', min: 2 },
      { zoneIds: ['amberfall', 'frostveil', 'drakelands'], tier: 'A', min: 1 },
      { zoneIds: 'all', tier: 'C', min: 1 },
      { zoneIds: 'all', tier: 'B', min: 1 },
      { zoneIds: 'all', tier: 'A', min: 1 },
      { zoneIds: 'all', tier: 'S', min: 1 },
    ]);
  });

  it('every scoped floor names eligible zones that can roll its rank, and fits its zones', () => {
    const eligible = new Map(eligibleRiftZones().map((z) => [z.id, z]));
    const minsByScope = new Map<string, { size: number; total: number }>();
    for (const floor of RIFT_RANK_FLOORS) {
      if (floor.zoneIds === 'all') {
        // Some eligible zone must be able to host every world-wide floor.
        expect([...eligible.values()].some((z) => riftZoneRollsTier(z, floor.tier))).toBe(true);
        continue;
      }
      for (const id of floor.zoneIds) {
        const z = eligible.get(id);
        expect(z, `${id} is rift-eligible`).toBeDefined();
        expect(riftZoneRollsTier(z!, floor.tier), `${id} rolls ${floor.tier}`).toBe(true);
      }
      const key = floor.zoneIds.join('+');
      const entry = minsByScope.get(key) ?? { size: floor.zoneIds.length, total: 0 };
      entry.total += floor.min;
      minsByScope.set(key, entry);
    }
    // One portal per zone: a scope's floors can never ask for more than it holds.
    for (const [key, { size, total }] of minsByScope) {
      expect(total, key).toBeLessThanOrEqual(size);
    }
  });
});

describe('rift rank floors: the live scheduler', () => {
  it('a fresh world fills every floor at the first boundary', () => {
    const sim = makeSim();
    fill(sim);
    expect(sim.naturalRiftPortals).toHaveLength(eligibleRiftZones().length);
    expect(tierIn(sim, 'farshore_isle')).toBe('C');
    expect(tierIn(sim, 'willowfen')).toBe('C');
    expect(RIFT_NORTHERN_ROW_ZONE_IDS.map((id) => tierIn(sim, id)).sort()).toEqual(['A', 'S', 'S']);
    for (const tier of TIERS) {
      expect(
        admitting(sim).some((portal) => portal.tier === tier),
        tier,
      ).toBe(true);
    }
    // A forced rank still carries that rank's base level on the portal.
    for (const portal of sim.naturalRiftPortals) {
      expect(sim.entities.get(portal.id)!.riftBaseLevel).toBe(
        RIFT_TIER_INFO[portal.tier].baseLevel,
      );
    }
    expect(floorShortfalls(sim)).toEqual([]);
  });

  it('opens nothing before the first-spawn warmup on a fresh world', () => {
    const sim = makeSim();
    sim.time = RIFT_PORTAL_FIRST_AT - 5;
    pump(sim, 3);
    expect(sim.naturalRiftPortals).toHaveLength(0);
  });

  it('after a restart (restored history, sim time near zero) a missing floor rift opens at once', () => {
    const source = makeSim();
    fill(source);
    const farshore = admitting(source).find((portal) => portal.zoneId === 'farshore_isle')!;
    collapse(source, farshore);
    const nowMs = 1_800_000_000_000;
    const saved = serializeRiftWorldState(source.ctx, nowMs);

    const target = makeSim();
    loadRiftWorldState(target.ctx, saved, nowMs);
    expect(tierIn(target, 'farshore_isle')).toBeUndefined();
    target.riftPortalNextAt = 0; // the load's short backoff is its own concern
    target.time = 5; // far inside the fresh-world warmup
    // Cadence alone would hold every zone here: the first-boundary warmup has
    // not passed and no zone's hourly boundary is due, so only the floor
    // pass can open this portal.
    pump(target, 1);
    expect(tierIn(target, 'farshore_isle')).toBe('C');
  });

  it('a win holds its floor across a restart until the 30-minute hold lapses', () => {
    const source = makeSim();
    fill(source);
    const farshore = admitting(source).find((portal) => portal.zoneId === 'farshore_isle')!;
    sealCleared(source, farshore);
    const nowMs = 1_800_000_000_000;
    const saved = serializeRiftWorldState(source.ctx, nowMs);
    const target = makeSim();
    loadRiftWorldState(target.ctx, saved, nowMs + 60_000); // back up a minute later
    target.riftPortalNextAt = 0;
    target.time = 5;
    pump(target, 1);
    expect(tierIn(target, 'farshore_isle'), 'still held after the restart').toBeUndefined();
    target.time += RIFT_FLOOR_CLEAR_HOLD - 60;
    pump(target, 1);
    expect(tierIn(target, 'farshore_isle'), 'the hold lapsed').toBe('C');
  });

  it('a floor with no empty zone displaces an untouched surplus portal, never an entered one', () => {
    const sim = makeSim();
    fill(sim);
    // Recreate the first boot after the retune: every B-capable zone holds a
    // restored A or S portal and the world has no B at all.
    const bCapable = eligibleRiftZones().filter((z) => riftZoneRollsTier(z, 'B'));
    for (const z of bCapable) {
      const resident = admitting(sim).find((portal) => portal.zoneId === z.id);
      if (resident) closeNaturalRiftPortal(sim.ctx, resident.id, 'collapsed');
      expect(
        spawnNaturalRiftPortal(sim.ctx, sim.riftPortalSpawnCount++, { zoneId: z.id, tier: 'A' }),
      ).toBe(true);
    }
    // Mark all but the last one entered: only that one may be displaced.
    const residents = bCapable.map((z) => admitting(sim).find((portal) => portal.zoneId === z.id)!);
    for (const portal of residents.slice(0, -1)) {
      sim.riftEvents.find((event) => event.eventId === portal.eventId)!.status = 'active';
    }
    const spare = residents[residents.length - 1];
    expect(admitting(sim).some((portal) => portal.tier === 'B')).toBe(false);

    pump(sim, 1);
    const b = admitting(sim).find((portal) => portal.tier === 'B');
    expect(b?.zoneId).toBe(spare.zoneId);
    expect(sim.entities.has(spare.id), 'the untouched surplus portal was closed').toBe(false);
    for (const portal of residents.slice(0, -1)) {
      expect(sim.entities.has(portal.id), `entered ${portal.zoneId} kept`).toBe(true);
    }
    expect(floorShortfalls(sim)).toEqual([]);
  });

  it('a won Farshore C is held for 30 minutes, then a fresh C opens there', () => {
    const sim = makeSim();
    fill(sim);
    const old = admitting(sim).find((portal) => portal.zoneId === 'farshore_isle')!;
    sim.time += 600; // well short of any hourly boundary
    sealCleared(sim, old);
    pump(sim, 1);
    expect(tierIn(sim, 'farshore_isle'), 'no instant refill after a win').toBeUndefined();
    sim.time += RIFT_FLOOR_CLEAR_HOLD - 120; // still inside the hold
    pump(sim, 1);
    expect(tierIn(sim, 'farshore_isle')).toBeUndefined();
    sim.time += 120;
    pump(sim, 1);
    const fresh = admitting(sim).find((portal) => portal.zoneId === 'farshore_isle');
    expect(fresh?.tier).toBe('C');
    expect(fresh?.eventId).not.toBe(old.eventId);
  });

  it('a collapsed Farshore C (nobody won) is replaced on the very next pass', () => {
    const sim = makeSim();
    fill(sim);
    const old = admitting(sim).find((portal) => portal.zoneId === 'farshore_isle')!;
    sim.time += 600;
    collapse(sim, old);
    pump(sim, 1);
    const fresh = admitting(sim).find((portal) => portal.zoneId === 'farshore_isle');
    expect(fresh?.tier).toBe('C');
    expect(fresh?.eventId).not.toBe(old.eventId);
  });

  it('a won northern S is held: the row reads S, A for the hold, then S, S, A again', () => {
    const sim = makeSim();
    fill(sim);
    const northS = admitting(sim).find(
      (portal) => RIFT_NORTHERN_ROW_ZONE_IDS.includes(portal.zoneId) && portal.tier === 'S',
    )!;
    sealCleared(sim, northS);
    pump(sim, 1);
    expect(tierIn(sim, northS.zoneId), 'no S chain: the cleared zone stays empty').toBeUndefined();
    expect(floorShortfalls(sim)).toEqual([]);
    sim.time += RIFT_FLOOR_CLEAR_HOLD;
    pump(sim, 1);
    expect(tierIn(sim, northS.zoneId)).toBe('S');
  });

  it('a won (recovery-only) portal does not count: its floor refills while it still stands', () => {
    const sim = makeSim();
    fill(sim);
    const old = admitting(sim).find((portal) => portal.zoneId === 'willowfen')!;
    const event = sim.riftEvents.find((candidate) => candidate.eventId === old.eventId)!;
    event.status = 'cleared';
    expect(sealNaturalRiftPortalForRecovery(sim.ctx, old.id)).toBe(true);
    pump(sim, 1);
    expect(sim.entities.has(old.id)).toBe(true);
    expect(tierIn(sim, 'willowfen')).toBe('C');
    expect(floorShortfalls(sim)).toEqual([]);
  });

  it('the last B rift is replaced at once, and a northern rift keeps the row at S, S, A', () => {
    const sim = makeSim();
    fill(sim);
    const bees = admitting(sim).filter((portal) => portal.tier === 'B');
    for (const portal of bees) collapse(sim, portal);
    expect(admitting(sim).some((portal) => portal.tier === 'B')).toBe(false);
    pump(sim, 1);
    expect(admitting(sim).some((portal) => portal.tier === 'B')).toBe(true);

    const northA = admitting(sim).find(
      (portal) => RIFT_NORTHERN_ROW_ZONE_IDS.includes(portal.zoneId) && portal.tier === 'A',
    )!;
    collapse(sim, northA);
    pump(sim, 1);
    expect(tierIn(sim, northA.zoneId)).toBe('A');
    const northS = admitting(sim).find(
      (portal) => RIFT_NORTHERN_ROW_ZONE_IDS.includes(portal.zoneId) && portal.tier === 'S',
    )!;
    collapse(sim, northS);
    pump(sim, 1);
    expect(tierIn(sim, northS.zoneId)).toBe('S');
  });

  it('soak: no sequence of seals, wins, and collapses ever leaves an unheld floor unmet', () => {
    const sim = makeSim(20061);
    fill(sim);
    const rng = new Rng(4242);
    for (let round = 0; round < 120; round++) {
      const open = admitting(sim);
      const target = open[rng.int(0, open.length - 1)];
      // With every survivor won and held, the map can briefly run dry: let
      // the clock carry it to the next boundary.
      const roll = target ? rng.next() : 1;
      if (roll < 0.4) {
        sealCleared(sim, target);
      } else if (roll < 0.7) {
        stampWin(sim, target);
        sealNaturalRiftPortalForRecovery(sim.ctx, target.id);
      } else if (roll < 0.9) {
        target.expiresAt = sim.time; // collapses on the next pass
      } else {
        sim.time += 3600; // an hour passes: lifetimes, graces, and boundaries roll over
      }
      // One closed portal is refilled by the VERY NEXT pass (one spawn mends
      // every floor it broke); only the hour jump can close several at once,
      // and each needs its own pass.
      pump(sim, roll < 0.9 ? 1 : eligibleRiftZones().length);
      expect(floorShortfalls(sim), `round ${round}`).toEqual([]);
      const zoneIds = admitting(sim).map((portal) => portal.zoneId);
      expect(new Set(zoneIds).size, `round ${round}: one admitting portal per zone`).toBe(
        zoneIds.length,
      );
      for (const portal of admitting(sim)) {
        const z = eligibleRiftZones().find((candidate) => candidate.id === portal.zoneId)!;
        expect(riftZoneRollsTier(z, portal.tier), `${portal.zoneId} ${portal.tier}`).toBe(true);
      }
    }
  });
});

describe('rift rank floors: placement failures, untouched, and history', () => {
  /** The displacement fixture: every B-capable zone holds an A, all entered
   * except the last, which is the one untouched surplus candidate. */
  function noBWorld(): { sim: Sim; spare: NaturalRiftPortal } {
    const sim = makeSim();
    fill(sim);
    const bCapable = eligibleRiftZones().filter((z) => riftZoneRollsTier(z, 'B'));
    for (const z of bCapable) {
      const resident = admitting(sim).find((portal) => portal.zoneId === z.id);
      if (resident) closeNaturalRiftPortal(sim.ctx, resident.id, 'collapsed');
      spawnNaturalRiftPortal(sim.ctx, sim.riftPortalSpawnCount++, { zoneId: z.id, tier: 'A' });
    }
    const residents = bCapable.map((z) => admitting(sim).find((portal) => portal.zoneId === z.id)!);
    for (const portal of residents.slice(0, -1)) {
      sim.riftEvents.find((event) => event.eventId === portal.eventId)!.status = 'active';
    }
    return { sim, spare: residents[residents.length - 1] };
  }

  it('an empty zone is filled before any untouched resident is displaced', () => {
    const zones = [zone('a', { C: 1 }), zone('b', { B: 1 }), zone('c', { B: 1 })];
    const floors: RiftRankFloor[] = [{ zoneIds: 'all', tier: 'B', min: 1 }];
    const open = [
      { zoneId: 'a', tier: 'C' as const },
      { zoneId: 'b', tier: 'C' as const, untouched: true },
    ];
    expect(planRiftRankFloorSpawn(floors, open, zones, 0)).toEqual({ zoneId: 'c', tier: 'B' });
  });

  it('a failed placement burns its ordinal, skips that zone, and keeps the backoff unarmed on a later success', () => {
    const sim = makeSim();
    fill(sim);
    for (const id of ['farshore_isle', 'willowfen']) {
      const portal = admitting(sim).find((p) => p.zoneId === id)!;
      closeNaturalRiftPortal(sim.ctx, portal.id, 'collapsed');
    }
    sim.riftPortalNextAt = -1;
    const ordinalBefore = sim.riftPortalSpawnCount;
    const tried: string[] = [];
    let calls = 0;
    const result = spawnRankFloorPortal(sim.ctx, RIFT_RANK_FLOORS, (ctx, ordinal, options) => {
      tried.push(options?.zoneId ?? '?');
      calls += 1;
      return calls === 1 ? false : spawnNaturalRiftPortal(ctx, ordinal, options);
    });
    expect(result).toBe('spawned');
    expect(tried).toEqual(['farshore_isle', 'willowfen']);
    expect(sim.riftPortalSpawnCount - ordinalBefore, 'one ordinal per attempt').toBe(2);
    expect(sim.riftPortalNextAt, 'the success restores the pre-pass backoff').toBe(-1);
    expect(tierIn(sim, 'willowfen')).toBe('C');
  });

  it('a pass where every attempt fails reports failed and arms the retry backoff', () => {
    const sim = makeSim();
    fill(sim);
    const farshore = admitting(sim).find((p) => p.zoneId === 'farshore_isle')!;
    closeNaturalRiftPortal(sim.ctx, farshore.id, 'collapsed');
    const ordinalBefore = sim.riftPortalSpawnCount;
    expect(spawnRankFloorPortal(sim.ctx, RIFT_RANK_FLOORS, () => false)).toBe('failed');
    expect(sim.riftPortalSpawnCount - ordinalBefore).toBe(1);
    expect(sim.riftPortalNextAt).toBe(sim.time + RIFT_PORTAL_RETRY_DELAY);
  });

  it('a displacement whose spawn fails leaves the resident standing', () => {
    const { sim, spare } = noBWorld();
    expect(spawnRankFloorPortal(sim.ctx, RIFT_RANK_FLOORS, () => false)).toBe('failed');
    expect(sim.entities.has(spare.id)).toBe(true);
    expect(admitting(sim).some((p) => p.id === spare.id)).toBe(true);
  });

  it('a content-locked or instance-bound resident is not untouched, so it is never displaced', () => {
    const locked = noBWorld();
    locked.sim.riftEvents.find((e) => e.eventId === locked.spare.eventId)!.contentLocked = true;
    expect(spawnRankFloorPortal(locked.sim.ctx, RIFT_RANK_FLOORS, () => true)).toBe('idle');

    const bound = noBWorld();
    bound.sim.riftInstances.push({ eventId: bound.spare.eventId } as never);
    expect(spawnRankFloorPortal(bound.sim.ctx, RIFT_RANK_FLOORS, () => true)).toBe('idle');
    bound.sim.riftInstances.pop();

    const free = noBWorld();
    expect(spawnRankFloorPortal(free.sim.ctx, RIFT_RANK_FLOORS)).toBe('spawned');
    expect(free.sim.entities.has(free.spare.id)).toBe(false);
  });

  it('the same seed fills the same floors with the same rifts', () => {
    const snapshot = () => {
      const sim = makeSim(4242);
      fill(sim);
      return admitting(sim).map((p) => `${p.zoneId}:${p.tier}:${p.eventId}`);
    };
    const first = snapshot();
    expect(first.length).toBeGreaterThan(0);
    expect(snapshot()).toEqual(first);
  });

  it('fast refills never trim a zone newest event, and the save keeps every open event', () => {
    const sim = makeSim();
    fill(sim);
    // Galecrest's sealed event becomes the OLDEST completion and its zone's
    // only event (no floor refills it, no hourly boundary comes due): a plain
    // oldest-first trim would drop it and lose Galecrest's cadence anchor.
    const galecrest = admitting(sim).find((p) => p.zoneId === 'galecrest')!;
    expect(galecrest).toBeDefined();
    sealCleared(sim, galecrest);
    pump(sim, 1);
    expect(tierIn(sim, 'galecrest')).toBeUndefined();
    for (let round = 0; round < RIFT_EVENT_HISTORY_LIMIT + 10; round++) {
      const farshore = admitting(sim).find((p) => p.zoneId === 'farshore_isle')!;
      sim.time += 5;
      collapse(sim, farshore);
      pump(sim, 1);
    }
    expect(sim.riftEvents.length).toBeGreaterThan(64);
    expect(tierIn(sim, 'galecrest'), 'galecrest was never refilled').toBeUndefined();
    expect(
      sim.riftEvents.some((e) => e.eventId === galecrest.eventId),
      'the zone newest event survives the trim',
    ).toBe(true);
    const newest = newestRiftEventPerZone(sim.riftEvents);
    const saved = serializeRiftWorldState(sim.ctx, 1_800_000_000_000);
    expect(saved.events.length).toBeLessThanOrEqual(64);
    const savedIds = new Set(saved.events.map((e) => e.eventId));
    for (const event of sim.riftEvents) {
      if (event.status === 'open' || event.status === 'active') {
        expect(savedIds.has(event.eventId), `open ${event.eventId} saved`).toBe(true);
      }
    }
    for (const event of newest) expect(savedIds.has(event.eventId)).toBe(true);
    expect(savedIds.has(galecrest.eventId)).toBe(true);
  });
});
