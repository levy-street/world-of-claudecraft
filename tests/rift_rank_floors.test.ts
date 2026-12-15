import { describe, expect, it } from 'vitest';
import {
  RIFT_NORTHERN_ROW_ZONE_IDS,
  RIFT_RANK_FLOORS,
  type RiftRankFloor,
} from '../src/sim/content/rift/rank_floors';
import {
  closeNaturalRiftPortal,
  eligibleRiftZones,
  type NaturalRiftPortal,
  RIFT_PORTAL_FIRST_AT,
  RIFT_TIER_INFO,
  sealNaturalRiftPortalForRecovery,
  updateRiftPortals,
} from '../src/sim/rift/portals';
import { planRiftRankFloorSpawn, riftZoneRollsTier } from '../src/sim/rift/rank_floors';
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

function floorShortfalls(sim: Sim): string[] {
  const open = admitting(sim);
  const out: string[] = [];
  for (const floor of RIFT_RANK_FLOORS) {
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

/** A first clear exactly as production stamps it, then the plain seal. */
function sealCleared(sim: Sim, portal: NaturalRiftPortal): void {
  const event = sim.riftEvents.find((candidate) => candidate.eventId === portal.eventId)!;
  event.status = 'cleared';
  event.firstClear = {
    partyKey: 'solo:1',
    memberIds: [1],
    memberNames: ['Sealer'],
    duration: 60,
    clearedAt: sim.time,
  };
  closeNaturalRiftPortal(sim.ctx, portal.id, 'sealed');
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

  it('opens nothing before the first-spawn warmup', () => {
    const sim = makeSim();
    sim.time = RIFT_PORTAL_FIRST_AT - 5;
    pump(sim, 3);
    expect(sim.naturalRiftPortals).toHaveLength(0);
  });

  it('a sealed Farshore C is replaced by a fresh C there on the very next pass', () => {
    const sim = makeSim();
    fill(sim);
    const old = admitting(sim).find((portal) => portal.zoneId === 'farshore_isle')!;
    sim.time += 600; // well short of any hourly boundary
    sealCleared(sim, old);
    expect(tierIn(sim, 'farshore_isle')).toBeUndefined();
    pump(sim, 1);
    const fresh = admitting(sim).find((portal) => portal.zoneId === 'farshore_isle');
    expect(fresh?.tier).toBe('C');
    expect(fresh?.eventId).not.toBe(old.eventId);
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
    for (const portal of bees) sealCleared(sim, portal);
    expect(admitting(sim).some((portal) => portal.tier === 'B')).toBe(false);
    pump(sim, 1);
    expect(admitting(sim).some((portal) => portal.tier === 'B')).toBe(true);

    const northA = admitting(sim).find(
      (portal) => RIFT_NORTHERN_ROW_ZONE_IDS.includes(portal.zoneId) && portal.tier === 'A',
    )!;
    sealCleared(sim, northA);
    pump(sim, 1);
    expect(tierIn(sim, northA.zoneId)).toBe('A');
    const northS = admitting(sim).find(
      (portal) => RIFT_NORTHERN_ROW_ZONE_IDS.includes(portal.zoneId) && portal.tier === 'S',
    )!;
    sealCleared(sim, northS);
    pump(sim, 1);
    expect(tierIn(sim, northS.zoneId)).toBe('S');
  });

  it('soak: no sequence of seals, wins, and collapses ever leaves a floor unmet', () => {
    const sim = makeSim(20061);
    fill(sim);
    const rng = new Rng(4242);
    for (let round = 0; round < 120; round++) {
      const open = admitting(sim);
      const target = open[rng.int(0, open.length - 1)];
      const roll = rng.next();
      if (roll < 0.4) {
        sealCleared(sim, target);
      } else if (roll < 0.7) {
        const event = sim.riftEvents.find((candidate) => candidate.eventId === target.eventId)!;
        event.status = 'cleared';
        sealNaturalRiftPortalForRecovery(sim.ctx, target.id);
      } else if (roll < 0.9) {
        target.expiresAt = sim.time; // collapses on the next pass
      } else {
        sim.time += 3600; // an hour passes: lifetimes, graces, and boundaries roll over
      }
      pump(sim);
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
