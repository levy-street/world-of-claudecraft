import { describe, expect, it } from 'vitest';
import {
  RIFT_KIT_RANK_KEYS,
  RIFT_KIT_TUNING,
  riftKitBossFor,
} from '../src/sim/content/rift/rift_boss_kit_tuning';
import { RIFT_RANK_MECHANIC_BUDGET } from '../src/sim/rift/ranks';
import {
  chainLightningHops,
  clampIntoRing,
  corruptionRuptures,
  dischargeAmount,
  divideShadeCount,
  divideSkeletonCount,
  duelDecided,
  duelRingCenter,
  duelStaminaPool,
  duelWinner,
  heartHoldLimit,
  heartPower,
  heartRecipient,
  heatDamageMult,
  heatRate,
  heatShareEstimate,
  inFrostStrike,
  mirrorAnchors,
  mirrorFound,
  pickPair,
  purifyComplete,
  reflectedAmount,
  riftKitCadence,
  riftKitSlots,
  segmentDistance,
  softEnrageStacks,
  stalkStep,
  tetherBroken,
  undertowStep,
  voidShardCount,
} from '../src/sim/rift/rift_boss_kit/rules';

describe('rank gating', () => {
  it('C opens only (a), B adds (b), A adds tempo, S adds the soft enrage', () => {
    expect(riftKitSlots(RIFT_RANK_MECHANIC_BUDGET.C)).toEqual({
      a: true,
      b: false,
      tempo: false,
      enrage: false,
    });
    expect(riftKitSlots(RIFT_RANK_MECHANIC_BUDGET.B)).toEqual({
      a: true,
      b: true,
      tempo: false,
      enrage: false,
    });
    expect(riftKitSlots(RIFT_RANK_MECHANIC_BUDGET.A)).toEqual({
      a: true,
      b: true,
      tempo: true,
      enrage: false,
    });
    expect(riftKitSlots(RIFT_RANK_MECHANIC_BUDGET.S)).toEqual({
      a: true,
      b: true,
      tempo: true,
      enrage: true,
    });
    expect(riftKitSlots(0)).toEqual({ a: false, b: false, tempo: false, enrage: false });
  });

  it('only A and S run the faster cadence', () => {
    expect(riftKitCadence(40, RIFT_RANK_MECHANIC_BUDGET.C)).toBe(40);
    expect(riftKitCadence(40, RIFT_RANK_MECHANIC_BUDGET.B)).toBe(40);
    expect(riftKitCadence(40, RIFT_RANK_MECHANIC_BUDGET.A)).toBe(
      40 * RIFT_KIT_TUNING.tempoCadenceMult,
    );
    expect(riftKitCadence(40, RIFT_RANK_MECHANIC_BUDGET.S)).toBeLessThan(40);
  });

  it('the four kit keys are distinct and all eight rift bosses run the kit', () => {
    expect(new Set(RIFT_KIT_RANK_KEYS).size).toBe(4);
    expect(riftKitBossFor('rift_boss_arcane')).toBe('arcane');
    expect(riftKitBossFor('rift_boss_storm')).toBe('storm');
    expect(riftKitBossFor('rift_boss_tide')).toBe('tide');
    expect(riftKitBossFor('rift_boss_brute')).toBe('brute');
    expect(riftKitBossFor('rift_boss_frost')).toBe('frost');
    expect(riftKitBossFor('rift_boss_venom')).toBe('venom');
    expect(riftKitBossFor('rift_boss_necro')).toBe('necro');
    expect(riftKitBossFor('rift_boss_ember')).toBe('ember');
    // The Infernal Citadel set pieces keep their own kit.
    expect(riftKitBossFor('rift_boss_ritualist')).toBeNull();
    expect(riftKitBossFor('rift_boss_pitlord')).toBeNull();
    expect(riftKitBossFor('rift_bonewalker')).toBeNull();
  });

  it('soft enrage stacks start after the threshold and cap', () => {
    const cfg = RIFT_KIT_TUNING.softEnrage;
    expect(softEnrageStacks(cfg.afterSec - 0.05, cfg)).toBe(0);
    expect(softEnrageStacks(cfg.afterSec, cfg)).toBe(1);
    expect(softEnrageStacks(cfg.afterSec + cfg.stackEverySec, cfg)).toBe(2);
    expect(softEnrageStacks(99999, cfg)).toBe(cfg.maxStacks);
  });
});

describe('Ixavor: chain lightning targeting', () => {
  const pts = [
    { id: 1, x: 0, z: 0 },
    { id: 2, x: 4, z: 0 },
    { id: 3, x: 8, z: 0 },
    { id: 4, x: 30, z: 0 },
  ];

  it('jumps nearest-first within the radius and never revisits', () => {
    expect(chainLightningHops(1, pts, 6, 5)).toEqual([1, 2, 3]);
  });

  it('a spread group stops the chain at the primary', () => {
    expect(chainLightningHops(4, pts, 6, 5)).toEqual([4]);
  });

  it('respects maxHits and ties break to the lower id', () => {
    const tie = [
      { id: 10, x: 0, z: 0 },
      { id: 12, x: 3, z: 0 },
      { id: 11, x: -3, z: 0 },
    ];
    expect(chainLightningHops(10, tie, 6, 2)).toEqual([10, 11]);
    expect(chainLightningHops(99, tie, 6, 5)).toEqual([]);
  });
});

describe('Ixavor: tether break distance', () => {
  const d = RIFT_KIT_TUNING.tether.breakDistance;
  it('holds just inside the break distance and snaps at it', () => {
    expect(tetherBroken({ x: 0, z: 0 }, { x: d - 0.01, z: 0 }, d)).toBe(false);
    expect(tetherBroken({ x: 0, z: 0 }, { x: d, z: 0 }, d)).toBe(true);
    expect(tetherBroken({ x: 0, z: 0 }, { x: d * 0.8, z: d * 0.8 }, d)).toBe(true);
  });
});

describe('Durgan: duel resolution', () => {
  it('both duelists get the same stamina pool (no class or role compensation)', () => {
    const pool = duelStaminaPool(3000, 1500, 0.5);
    expect(pool).toBe(1125);
  });

  it('first to empty loses; otherwise the leader at the timer wins; even is a draw', () => {
    expect(duelWinner(1, 2, 0, 50)).toBe(2);
    expect(duelWinner(1, 2, 50, 0)).toBe(1);
    expect(duelWinner(1, 2, 300, 200)).toBe(1);
    expect(duelWinner(1, 2, 100, 400)).toBe(2);
    expect(duelWinner(1, 2, 250, 250)).toBeNull();
    expect(duelDecided(0, 10)).toBe(true);
    expect(duelDecided(5, 10)).toBe(false);
  });

  it('pair picks are always two distinct players', () => {
    const ids = [3, 7, 9];
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        const pair = pickPair(ids, i, j);
        expect(pair).not.toBeNull();
        expect(pair?.[0]).not.toBe(pair?.[1]);
      }
    }
    expect(pickPair([5], 0, 0)).toBeNull();
  });

  it('the ring holds duelists inside and sits toward the group', () => {
    expect(clampIntoRing({ x: 1, z: 0 }, { x: 0, z: 0 }, 3.6)).toBeNull();
    const back = clampIntoRing({ x: 10, z: 0 }, { x: 0, z: 0 }, 3.6);
    expect(back?.x).toBeCloseTo(3.25, 5);
    expect(back?.z).toBeCloseTo(0, 5);
    const c = duelRingCenter({ x: 0, z: 0 }, { x: 0, z: 20 }, 0, 10);
    expect(c.x).toBeCloseTo(0, 5);
    expect(c.z).toBeCloseTo(10, 5);
    const f = duelRingCenter({ x: 0, z: 0 }, null, Math.PI / 2, 10);
    expect(f.x).toBeCloseTo(10, 5);
  });
});

describe('Krellun: purify timing and undertow', () => {
  it('the channel completes at purifySec, not before', () => {
    const s = RIFT_KIT_TUNING.corruption.purifySec;
    expect(purifyComplete(s - 0.06, s)).toBe(false);
    expect(purifyComplete(s, s)).toBe(true);
  });

  it('corruption ruptures only when unpurified and out of time', () => {
    expect(corruptionRuptures(0, false)).toBe(true);
    expect(corruptionRuptures(0, true)).toBe(false);
    expect(corruptionRuptures(2, false)).toBe(false);
  });

  it('undertow slides toward the centre and stops at the one-yard core', () => {
    const p = undertowStep({ x: 10, z: 0 }, { x: 0, z: 0 }, 4.5, 0.05);
    expect(p.x).toBeCloseTo(10 - 0.225, 5);
    const near = undertowStep({ x: 1.1, z: 0 }, { x: 0, z: 0 }, 4.5, 1);
    expect(near.x).toBeCloseTo(1, 5);
    expect(undertowStep({ x: 0.5, z: 0 }, { x: 0, z: 0 }, 4.5, 1)).toEqual({ x: 0.5, z: 0 });
  });
});

describe('Tholaris: copies, reflect and shards', () => {
  it('anchors are evenly spaced on the ring', () => {
    const a = mirrorAnchors({ x: 0, z: 0 }, 7, 4, 0);
    expect(a).toHaveLength(4);
    for (const p of a) expect(Math.hypot(p.x, p.z)).toBeCloseTo(7, 5);
    expect(a[0].z).toBeCloseTo(7, 5);
    expect(a[2].z).toBeCloseTo(-7, 5);
  });

  it('the copies break once the real one lost the break fraction', () => {
    expect(mirrorFound(10000, 9600, 10000, 0.05)).toBe(false);
    expect(mirrorFound(10000, 9500, 10000, 0.05)).toBe(true);
  });

  it('reflect is capped against the caster pool and never zero', () => {
    expect(reflectedAmount(500, 1, 4000, 0.6)).toBe(500);
    expect(reflectedAmount(5000, 1, 4000, 0.6)).toBe(2400);
    expect(reflectedAmount(0.2, 1, 4000, 0.6)).toBe(1);
  });

  it('shard count grows with the group and caps', () => {
    expect(voidShardCount(1, 3, 5)).toBe(3);
    expect(voidShardCount(3, 3, 5)).toBe(4);
    expect(voidShardCount(20, 3, 5)).toBe(5);
  });
});

describe('phase 2 rules', () => {
  const H = RIFT_KIT_TUNING.heart;

  it('the Frozen Heart grows while held and every pass makes it colder for good', () => {
    expect(heartPower(0, 0, H)).toBe(1);
    expect(heartPower(5, 0, H)).toBeCloseTo(1 + 5 * H.growPerSec, 10);
    expect(heartPower(0, 2, H)).toBeCloseTo(1 + 2 * H.perPass, 10);
    // A pass resets the hold growth but keeps the per-pass climb.
    expect(heartPower(0, 1, H)).toBeLessThan(heartPower(6, 0, H));
    expect(heartPower(3, 2, H)).toBeGreaterThan(heartPower(3, 1, H));
  });

  it('the hold limit needs an ally; solo the heart only chills', () => {
    expect(heartHoldLimit(1, H)).toBe(H.durationSec);
    expect(heartHoldLimit(2, H)).toBe(H.holdLimitSec);
    expect(heartHoldLimit(5, H)).toBe(H.holdLimitSec);
    // With an ally it must change hands at least twice before it thaws.
    expect(Math.ceil(H.durationSec / H.holdLimitSec) - 1).toBeGreaterThanOrEqual(2);
  });

  it('a pass goes to the chosen ally in range, else the nearest, never the carrier', () => {
    const me = { id: 1, x: 0, z: 0 };
    const allies = [me, { id: 2, x: 10, z: 0 }, { id: 3, x: 4, z: 0 }, { id: 4, x: 50, z: 0 }];
    expect(heartRecipient(me, 2, allies, 30)).toBe(2);
    expect(heartRecipient(me, null, allies, 30)).toBe(3);
    // A chosen ally out of range falls back to the nearest one in range.
    expect(heartRecipient(me, 4, allies, 30)).toBe(3);
    expect(heartRecipient(me, 1, allies, 30)).toBe(3);
    expect(heartRecipient(me, null, [me], 30)).toBeNull();
    expect(heartRecipient(me, null, [me, { id: 9, x: 40, z: 0 }], 30)).toBeNull();
  });

  it('frost strikes: the cone is a wedge along the angle, the nova a disc', () => {
    const cone = { shape: 'cone' as const, x: 0, z: 0, angle: 0, arc: Math.PI / 3, radius: 10 };
    expect(inFrostStrike({ x: 0, z: 5 }, cone)).toBe(true);
    expect(inFrostStrike({ x: 2, z: 5 }, cone)).toBe(true);
    expect(inFrostStrike({ x: 5, z: 1 }, cone)).toBe(false);
    expect(inFrostStrike({ x: 0, z: -5 }, cone)).toBe(false);
    expect(inFrostStrike({ x: 0, z: 11 }, cone)).toBe(false);
    const nova = { ...cone, shape: 'nova' as const, radius: 8 };
    expect(inFrostStrike({ x: 0, z: -7 }, nova)).toBe(true);
    expect(inFrostStrike({ x: 6, z: 6 }, nova)).toBe(false);
  });

  it("Zhyra's shadow steps toward its prey at its speed and never overshoots", () => {
    const a = stalkStep({ x: 0, z: 0 }, { x: 10, z: 0 }, 4, 0.5);
    expect(a.x).toBeCloseTo(2, 10);
    const b = stalkStep({ x: 0, z: 0 }, { x: 0.5, z: 0 }, 4, 0.5);
    expect(b.x).toBeCloseTo(0.5, 10);
    // Slower than a run: a running player gains distance.
    expect(RIFT_KIT_TUNING.ambush.stalkSpeed).toBeLessThan(7);
  });

  it('thread touch is the distance to the segment, endpoints clamped', () => {
    expect(segmentDistance({ x: 5, z: 1 }, 0, 0, 10, 0)).toBeCloseTo(1, 10);
    expect(segmentDistance({ x: -3, z: 4 }, 0, 0, 10, 0)).toBeCloseTo(5, 10);
    expect(segmentDistance({ x: 12, z: 0 }, 0, 0, 10, 0)).toBeCloseTo(2, 10);
  });

  it('Grave Divide: half the room to bones (never none), shades only with bones', () => {
    expect(divideSkeletonCount(0)).toBe(0);
    expect(divideSkeletonCount(1)).toBe(1);
    expect(divideSkeletonCount(2)).toBe(1);
    expect(divideSkeletonCount(5)).toBe(2);
    expect(divideShadeCount(0, 1, 1)).toBe(0);
    expect(divideShadeCount(2, 1, 1)).toBe(3);
  });

  it('heat: the tempo slot speeds it, heat lends damage, the discharge self-scales', () => {
    const HT = RIFT_KIT_TUNING.heat;
    expect(heatRate(HT.perSec, RIFT_RANK_MECHANIC_BUDGET.C)).toBe(HT.perSec);
    expect(heatRate(HT.perSec, RIFT_RANK_MECHANIC_BUDGET.B)).toBe(HT.perSec);
    expect(heatRate(HT.perSec, RIFT_RANK_MECHANIC_BUDGET.A)).toBeCloseTo(
      HT.perSec / RIFT_KIT_TUNING.tempoCadenceMult,
      10,
    );
    expect(heatDamageMult(0, HT.max, HT.damageBonus)).toBe(1);
    expect(heatDamageMult(HT.max, HT.max, HT.damageBonus)).toBeCloseTo(1 + HT.damageBonus, 10);
    expect(heatDamageMult(HT.max * 9, HT.max, HT.damageBonus)).toBeCloseTo(1 + HT.damageBonus, 10);
    // 1000 dps over 60 s, full heat: dischargeSec seconds of it.
    expect(dischargeAmount(HT.max, HT.max, 60000, 60, HT)).toBe(1000 * HT.dischargeSec);
    expect(dischargeAmount(HT.max / 2, HT.max, 60000, 60, HT)).toBe(500 * HT.dischargeSec);
    // The opening floor: 3 s of damage reads as dpsFloorSec seconds of it.
    expect(dischargeAmount(HT.max, HT.max, 3000, 3, HT)).toBe(
      Math.round((3000 / HT.dpsFloorSec) * HT.dischargeSec),
    );
    expect(dischargeAmount(HT.max, HT.max, 0, 60, HT)).toBe(0);
  });

  it('heat share estimate: discharge share is rate-bound, the tempo ranks add more', () => {
    const HT = RIFT_KIT_TUNING.heat;
    const c = heatShareEstimate(RIFT_RANK_MECHANIC_BUDGET.C, HT);
    const a = heatShareEstimate(RIFT_RANK_MECHANIC_BUDGET.A, HT);
    expect(c.discharge).toBeCloseTo((HT.dischargeSec * HT.perSec) / HT.max, 10);
    expect(c.passive).toBeCloseTo(HT.damageBonus / 2, 10);
    expect(a.total).toBeGreaterThan(c.total);
    // Discharging at half heat keeps the same discharge share, less passive.
    const half = heatShareEstimate(RIFT_RANK_MECHANIC_BUDGET.C, HT, HT.max / 2);
    expect(half.discharge).toBeCloseTo(c.discharge, 10);
    expect(half.passive).toBeLessThan(c.passive);
  });
});
