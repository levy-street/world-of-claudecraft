import { describe, expect, it } from 'vitest';
import type { GfxTier } from '../src/render/gfx';
import {
  createRiftKitShardRowPool,
  isRiftVoidShard,
  RIFT_KIT_MIRROR_RUNE_MIN,
  RIFT_KIT_MIRROR_VEIL_CYCLE,
  RIFT_KIT_PALETTES,
  RIFT_VOID_SHARD_CAST_ID,
  riftKitBarFillCenterX,
  riftKitBoltPointsInto,
  riftKitChainHopAlpha,
  riftKitCinderWarningsInto,
  riftKitDomePlanInto,
  riftKitDuelRingPlanInto,
  riftKitEffectLayers,
  riftKitFuryStrength,
  riftKitLayerRequired,
  riftKitLayerVisible,
  riftKitMirrorCopyStatic,
  riftKitMirrorCopyVeil,
  riftKitMirrorTellInto,
  riftKitMirrorTellTargets,
  riftKitParticleScale,
  riftKitProgress,
  riftKitShardWarningsInto,
  riftKitStaminaFraction,
  riftKitTetherIntensity,
  riftKitTetherStretch,
  riftKitUndertowFlowFraction,
  riftKitUndertowWavePlanInto,
} from '../src/render/rift_boss_kit_fx_core';
import type { RiftBossKitView, RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';

const base = { id: 1, remaining: 1, total: 2 };

/** One effect per kind and phase (every case the painters draw). */
const ALL_EFFECTS: RiftKitEffectView[] = [
  ...(['gather', 'active', 'shatter', 'broken'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'mirror',
      phase,
      realId: 10,
      copyIds: [11, 12, 13],
    }),
  ),
  ...(['windup', 'active'] as const).map(
    (phase): RiftKitEffectView => ({ ...base, kind: 'reflect', phase, bossId: 10 }),
  ),
  { ...base, kind: 'reflectHit', bossId: 10, casterId: 2 },
  ...(['falling', 'impact'] as const).map(
    (phase): RiftKitEffectView => ({ ...base, kind: 'shard', phase, x: 1, z: 2, radius: 3.5 }),
  ),
  { ...base, kind: 'chainCast', bossId: 10, targetId: 2, jumpRadius: 6 },
  { ...base, kind: 'chainBolt', bossId: 10, hops: [2, 3] },
  ...(['linked', 'broken', 'overload'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'tether',
      phase,
      aId: 2,
      bId: 3,
      breakDistance: 13,
    }),
  ),
  ...(['cast', 'pull', 'wave'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'undertow',
      phase,
      x: 0,
      z: 0,
      waveRadius: 8,
      knockRadius: 18,
    }),
  ),
  ...[false, true].map(
    (purifying): RiftKitEffectView => ({
      ...base,
      kind: 'corruption',
      max: 100,
      entries: [
        { id: 2, value: 70, purifying },
        { id: 3, value: 20, purifying: false },
      ],
    }),
  ),
  { ...base, kind: 'rupture', targetId: 2 },
  { ...base, kind: 'pool', ownerId: 2, x: 1, z: 2, radius: 3 },
  ...(['warn', 'slam', 'stand', 'sink'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'tentacle',
      phase,
      x: 1,
      z: 2,
      radius: 2.6,
      entityId: phase === 'stand' ? 40 : null,
    }),
  ),
  ...(['warn', 'hit'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'tentacleLash',
      phase,
      tentacleId: 1,
      fromX: 1,
      fromZ: 2,
      x: 5,
      z: 2,
      radius: 2.4,
    }),
  ),
  { ...base, kind: 'duelRepel', targetId: 4, x: 3.6, z: 0 },
  ...(['falling', 'blast'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'emberRain',
      phase,
      bossId: 10,
      shelterX: 8,
      shelterZ: 0,
      shelterRadius: 4.5,
      meteors: [{ id: 0, x: -4, z: 2, radius: 3, at: 2.4, fall: 1.8, landed: false }],
    }),
  ),
  ...(['warn', 'bolt'] as const).map(
    (phase): RiftKitEffectView => ({ ...base, kind: 'skyStrike', phase, x: 1, z: 2, radius: 3 }),
  ),
  ...(['rise', 'stand', 'rubble'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'pillars',
      phase,
      pillars: [{ id: 1, x: 6, z: 0, radius: 1.4, broken: phase === 'rubble' }],
    }),
  ),
  ...(['mark', 'rush', 'dazed', 'recover'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'charge',
      phase,
      bossId: 10,
      targetId: 2,
      fromX: 0,
      fromZ: 0,
      toX: 8,
      toZ: 0,
      width: 1.6,
      pillarId: null,
    }),
  ),
  ...(['crack', 'erupt'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'fissure',
      phase,
      bossId: 10,
      lines: [{ ax: -8, az: 0, bx: 8, bz: 0 }],
      halfWidth: 1.4,
    }),
  ),
  ...(['countdown', 'fight', 'result'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'duel',
      phase,
      x: 0,
      z: 0,
      radius: 3.6,
      aId: 2,
      bId: 3,
      aStamina: 50,
      bStamina: 80,
      maxStamina: 100,
      winnerId: phase === 'result' ? 2 : null,
      verdict: null,
    }),
  ),
  ...(['held', 'shatter', 'thawed', 'lodged'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'heart',
      phase,
      carrierId: phase === 'lodged' ? 10 : 2,
      throwerId: phase === 'lodged' ? 2 : null,
      passes: 1,
      held: 3,
      holdLimit: 8,
      power: 1.5,
    }),
  ),
  ...(['ally', 'echo', 'boss'] as const).map(
    (target): RiftKitEffectView => ({ ...base, kind: 'heartPass', fromId: 2, toId: 3, target }),
  ),
  { ...base, kind: 'blink', bossId: 10, fromX: 0, fromZ: 0, toX: 9, toZ: 0 },
  ...(['cast', 'hit'] as const).flatMap((phase) =>
    (['cone', 'nova'] as const).map(
      (shape): RiftKitEffectView => ({
        ...base,
        kind: 'frostStrike',
        phase,
        shape,
        sourceId: 10,
        x: 0,
        z: 0,
        angle: 0,
        arc: 1.2,
        radius: 13,
        echo: false,
      }),
    ),
  ),
  ...(['frozen', 'repeat', 'shatter'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'echo',
      phase,
      echoId: 11,
      x: 0,
      z: 0,
      facing: 0,
    }),
  ),
  ...(['climb', 'stalk', 'lock', 'drop'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'ambush',
      phase,
      bossId: 10,
      preyId: 2,
      x: 0,
      z: 0,
      radius: 3.5,
      splashRadius: 8,
    }),
  ),
  ...(['weave', 'set'] as const).map(
    (phase): RiftKitEffectView => ({ ...base, kind: 'threads', phase, width: 0.6, threads: [] }),
  ),
  {
    ...base,
    kind: 'pounce',
    bossId: 10,
    targetId: 2,
    fromX: 0,
    fromZ: 0,
    toX: 3,
    toZ: 3,
  },
  ...(['risen', 'ended'] as const).flatMap((phase) =>
    (['curse', 'divide'] as const).map(
      (mode): RiftKitEffectView => ({ ...base, kind: 'skeleton', phase, mode, targetId: 2 }),
    ),
  ),
  ...(['split', 'swap'] as const).map(
    (phase): RiftKitEffectView => ({
      ...base,
      kind: 'divide',
      phase,
      window: 1,
      windows: 3,
      skeletonIds: [2],
      livingIds: [3],
      shadeIds: [20],
    }),
  ),
  ...(['claw', 'wall', 'burst'] as const).map(
    (action): RiftKitEffectView => ({ ...base, kind: 'boneAct', action, sourceId: 2, targetId: 3 }),
  ),
  { ...base, kind: 'heat', max: 100, entries: [{ id: 2, heat: 50 }] },
  { ...base, kind: 'discharge', sourceId: 2, targetId: 10, power: 0.7 },
];

const TIERS: GfxTier[] = ['low', 'medium', 'high', 'ultra', 'insane'];

describe('rift boss kit fx: layers and presets', () => {
  it('every kind and phase draws at least one REQUIRED layer, on every preset including low', () => {
    for (const effect of ALL_EFFECTS) {
      const layers = riftKitEffectLayers(effect);
      const required = layers.filter(riftKitLayerRequired);
      expect(required.length, `${effect.kind}`).toBeGreaterThan(0);
      for (const tier of TIERS) {
        for (const layer of required) expect(riftKitLayerVisible(layer, tier)).toBe(true);
        expect(layers.some((l) => riftKitLayerVisible(l, tier))).toBe(true);
      }
    }
  });

  it('the actionable reads are required layers (never shed by a preset)', () => {
    for (const layer of [
      'reflect-dome',
      'tether-beam',
      'chain-target-mark',
      'undertow-danger',
      'undertow-flow',
      'corruption-mark',
      'duel-ring',
      'duel-bars',
      'duel-repel',
      'shard-impact',
      'shard-fall',
      'tether-shackle',
      'brute-accent',
      'heart-ring',
      'frost-telegraph',
      'echo-shell',
      'ambush-shadow',
      'ambush-lock',
      'thread-silk',
      'divide-marker',
      'divide-shade',
      'skeleton-aura',
      'heat-aura',
      'heat-burn',
    ] as const) {
      expect(riftKitLayerRequired(layer)).toBe(true);
      expect(riftKitLayerVisible(layer, 'low')).toBe(true);
    }
  });

  it('low sheds garnish only, and thins particles without zeroing them', () => {
    expect(riftKitLayerVisible('chain-sparks', 'low')).toBe(false);
    expect(riftKitLayerVisible('chain-sparks', 'medium')).toBe(true);
    expect(riftKitLayerVisible('undertow-spray', 'low')).toBe(false);
    expect(riftKitParticleScale('low')).toBeGreaterThan(0);
    expect(riftKitParticleScale('low')).toBeLessThan(riftKitParticleScale('high'));
  });

  it('maps the purify channel and the phases to their looks', () => {
    const marked = ALL_EFFECTS.find(
      (e) => e.kind === 'corruption' && !e.entries.some((x) => x.purifying),
    )!;
    const purifying = ALL_EFFECTS.find(
      (e) => e.kind === 'corruption' && e.entries.some((x) => x.purifying),
    )!;
    expect(riftKitEffectLayers(marked)).not.toContain('corruption-purify');
    expect(riftKitEffectLayers(purifying)).toContain('corruption-purify');
    const wave = ALL_EFFECTS.find((e) => e.kind === 'undertow' && e.phase === 'wave')!;
    expect(riftKitEffectLayers(wave)).toContain('undertow-wave');
    const cast = ALL_EFFECTS.find((e) => e.kind === 'undertow' && e.phase === 'cast')!;
    expect(riftKitEffectLayers(cast)).toContain('undertow-danger');
  });
});

describe('rift boss kit fx: palettes', () => {
  it('gives each boss its own colour family', () => {
    expect(RIFT_KIT_PALETTES.arcane.primary).toBe(0x9a4dff);
    expect(RIFT_KIT_PALETTES.storm.primary).toBe(0x3fb2ff);
    expect(RIFT_KIT_PALETTES.tide.primary).toBe(0x22d3c5);
    expect(RIFT_KIT_PALETTES.brute.primary).toBe(0xffa531);
    expect(RIFT_KIT_PALETTES.frost.primary).toBe(0x6fd8ff);
    expect(RIFT_KIT_PALETTES.venom.primary).toBe(0x8cff3a);
    expect(RIFT_KIT_PALETTES.necro.primary).toBe(0x4dff9a);
    expect(RIFT_KIT_PALETTES.ember.primary).toBe(0xff6a1a);
    const primaries = new Set(Object.values(RIFT_KIT_PALETTES).map((p) => p.primary));
    expect(primaries.size).toBe(8);
  });
});

describe('rift boss kit fx: Tholaris', () => {
  it('the mirror tell is a readable rune circle, and only on the real boss', () => {
    const tell = {
      rune: 0,
      runeScale: 0,
      runeSpin: 0,
      glint: 0,
      glintSize: 0,
      stream: 0,
      shaft: 0,
    };
    expect(riftKitMirrorTellInto(tell, 0).rune).toBe(0);
    // Once drawn in (0.6 s), the rune never drops below its readable floor.
    for (let t = 0.6; t < 12; t += 0.01) {
      riftKitMirrorTellInto(tell, t);
      expect(tell.rune).toBeGreaterThanOrEqual(RIFT_KIT_MIRROR_RUNE_MIN - 1e-9);
      expect(tell.rune).toBeLessThanOrEqual(1);
    }
    // The shaft tying the circle to his floating robe is always lit once in,
    // and reaches into the robe (his model hovers well above the floor).
    for (let t = 0.6; t < 12; t += 0.05) {
      expect(riftKitMirrorTellInto(tell, t).shaft).toBeGreaterThan(0.3);
    }
    expect(riftKitMirrorTellInto(tell, 0).shaft).toBe(0);
    // It turns (a living rune, not a static decal).
    expect(riftKitMirrorTellInto(tell, 4).runeSpin).not.toBe(
      riftKitMirrorTellInto(tell, 2).runeSpin,
    );
    const active: RiftKitEffectView = {
      ...base,
      kind: 'mirror',
      phase: 'active',
      realId: 10,
      copyIds: [11, 12, 13],
    };
    const target = riftKitMirrorTellTargets(
      active as Extract<RiftKitEffectView, { kind: 'mirror' }>,
    );
    expect(target).toBe(10);
    for (const copy of [11, 12, 13]) expect(target).not.toBe(copy);
    const gather = { ...active, phase: 'gather' } as Extract<RiftKitEffectView, { kind: 'mirror' }>;
    expect(riftKitMirrorTellTargets(gather)).toBeNull();
  });

  it('the copies glitch see-through in staggered bursts, solid most of the time', () => {
    // Nothing glitches while the split lands.
    for (let i = 0; i < 3; i++) expect(riftKitMirrorCopyVeil(i, 0.3)).toBe(0);
    const step = 0.01;
    const span = RIFT_KIT_MIRROR_VEIL_CYCLE * 5;
    for (let i = 0; i < 3; i++) {
      let veiled = 0;
      let edges = 0;
      let last = 0;
      for (let t = 3; t < 3 + span; t += step) {
        const v = riftKitMirrorCopyVeil(i, t);
        if (v !== last) edges++;
        last = v;
        veiled += v * step;
        if (v) expect(riftKitMirrorCopyStatic(i, t)).toBeGreaterThan(0);
        else expect(riftKitMirrorCopyStatic(i, t)).toBe(0);
      }
      // Each copy glitches every cycle (a stutter of several edges), and is
      // solid for well over half of the time: it takes a look, not a glance.
      expect(edges).toBeGreaterThanOrEqual(5 * 4);
      expect(veiled / span).toBeGreaterThan(0.25);
      expect(veiled / span).toBeLessThan(0.45);
    }
    // Staggered: the three copies never all glitch at the same moment.
    for (let t = 1; t < 20; t += step) {
      const sum = [0, 1, 2].reduce((n, i) => n + riftKitMirrorCopyVeil(i, t), 0);
      expect(sum).toBeLessThan(3);
    }
  });

  it('the reflect dome grows through the windup and holds bright when active', () => {
    const plan = { scale: 0, edges: 0, fill: 0, ring: 0, spin: 0 };
    riftKitDomePlanInto(plan, 'windup', 2, 2, 0);
    const start = { ...plan };
    riftKitDomePlanInto(plan, 'windup', 0, 2, 0);
    expect(plan.scale).toBeGreaterThan(start.scale);
    expect(plan.edges).toBeGreaterThan(start.edges);
    expect(plan.scale).toBeCloseTo(1);
    riftKitDomePlanInto(plan, 'active', 1.5, 3, 1);
    expect(plan.edges).toBeGreaterThan(0.75);
    expect(plan.fill).toBeGreaterThan(0.15);
  });

  it('turns live void shards into reused meteor rows, impact rows land at once', () => {
    const view: RiftBossKitView = {
      instanceId: 7,
      bossId: 10,
      boss: 'arcane',
      rank: 'A',
      furyStacks: 0,
      effects: [
        {
          id: 3,
          kind: 'shard',
          phase: 'falling',
          x: 4,
          z: 5,
          radius: 3.5,
          remaining: 1.2,
          total: 2.2,
        },
        {
          id: 4,
          kind: 'shard',
          phase: 'impact',
          x: 6,
          z: 7,
          radius: 3.5,
          remaining: 0.5,
          total: 0.7,
        },
        { id: 5, kind: 'reflect', phase: 'windup', bossId: 10, remaining: 1, total: 2 },
      ],
    };
    const pool = createRiftKitShardRowPool();
    const rows = riftKitShardWarningsInto(pool, view);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: 'rift-void-shard:7:3',
      x: 4,
      z: 5,
      radius: 3.5,
      duration: 2.2,
      remaining: 1.2,
    });
    expect(rows[0].warningLead).toBeGreaterThan(0);
    expect(rows[0].warningLead).toBeLessThan(rows[0].duration);
    expect(rows[1]).toMatchObject({ id: 'rift-void-shard:7:4', remaining: 0 });
    const first = rows[0];
    const firstId = rows[0].id;
    const again = riftKitShardWarningsInto(pool, view);
    expect(again).toBe(rows); // the live array is reused
    expect(again[0]).toBe(first); // and so are the row objects
    expect(again[0].id).toBe(firstId); // and keeps its id
    expect(riftKitShardWarningsInto(pool, null)).toHaveLength(0);
    expect(pool.pool).toHaveLength(2); // pooled rows survive an empty frame
    expect(riftKitShardWarningsInto(pool, view)[0]).toBe(first);
    expect(isRiftVoidShard(RIFT_VOID_SHARD_CAST_ID)).toBe(true);
    expect(isRiftVoidShard('Hoard Sweep')).toBe(false);
  });
});

describe('rift boss kit fx: Cinder Hail meteor rows', () => {
  it('a meteor has a row only from its telegraph to just after it lands', () => {
    const rain = (remaining: number): RiftBossKitView => ({
      instanceId: 7,
      bossId: 10,
      boss: 'ember',
      rank: 'B',
      furyStacks: 0,
      effects: [
        {
          id: 3,
          kind: 'emberRain',
          phase: 'falling',
          bossId: 10,
          shelterX: 8,
          shelterZ: 0,
          shelterRadius: 4.5,
          meteors: [
            { id: 0, x: -4, z: 2, radius: 3, at: 2.4, fall: 1.8, landed: false },
            { id: 1, x: 4, z: -6, radius: 3, at: 5, fall: 1.8, landed: false },
          ],
          remaining,
          total: 7,
        },
      ],
    });
    const pool = createRiftKitShardRowPool();
    // 1 s in: the first telegraph has begun (it lands at 2.4), the second not yet.
    const rows = riftKitCinderWarningsInto(pool, rain(6));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'rift-cinder-hail:7:3:0', x: -4, z: 2, radius: 3 });
    expect(rows[0].duration).toBeCloseTo(1.8);
    expect(rows[0].remaining).toBeCloseTo(1.4);
    // 4 s in: the first has landed and dropped, the second is falling.
    const later = riftKitCinderWarningsInto(pool, rain(3));
    expect(later.map((r) => r.id)).toEqual(['rift-cinder-hail:7:3:1']);
    expect(riftKitCinderWarningsInto(pool, null)).toHaveLength(0);
  });
});

describe('rift boss kit fx: Ixavor', () => {
  it('chain hops light up in order and fade over the tail', () => {
    expect(riftKitChainHopAlpha(0, 0, 0.8)).toBe(0);
    expect(riftKitChainHopAlpha(0.06, 0, 0.8)).toBeGreaterThan(0.9);
    expect(riftKitChainHopAlpha(0.06, 1, 0.8)).toBe(0);
    expect(riftKitChainHopAlpha(0.2, 1, 0.8)).toBeGreaterThan(0.9);
    expect(riftKitChainHopAlpha(0.8, 0, 0.8)).toBe(0);
  });

  it('the tether escalates as its timer runs out and reads the break distance', () => {
    expect(riftKitTetherIntensity(6, 6)).toBe(0);
    expect(riftKitTetherIntensity(0, 6)).toBe(1);
    expect(riftKitTetherIntensity(2, 6)).toBeGreaterThan(riftKitTetherIntensity(4, 6));
    expect(riftKitTetherStretch(6.5, 13)).toBeCloseTo(0.5);
    expect(riftKitTetherStretch(20, 13)).toBe(1);
  });

  it('bolt points keep exact endpoints and wobble between them', () => {
    const out = new Float32Array(13 * 3);
    riftKitBoltPointsInto(0, 1, 0, 10, 1, 0, 3, 7, 0.6, out);
    expect(out[0]).toBeCloseTo(0);
    expect(out[1]).toBeCloseTo(1);
    expect(out[36]).toBeCloseTo(10);
    expect(out[37]).toBeCloseTo(1);
    let deviation = 0;
    for (let i = 1; i < 12; i++) deviation = Math.max(deviation, Math.abs(out[i * 3 + 2]));
    expect(deviation).toBeGreaterThan(0.05);
    expect(deviation).toBeLessThan(2);
  });
});

describe('rift boss kit fx: Krellun', () => {
  it('flow rings travel inward', () => {
    const a = riftKitUndertowFlowFraction(0, 5, 0.1);
    const b = riftKitUndertowFlowFraction(0, 5, 0.3);
    expect(b).toBeLessThan(a);
    expect(a).toBeLessThanOrEqual(1);
    expect(b).toBeGreaterThanOrEqual(0);
  });

  it('the breaking wave travels from inside the danger zone past the knock radius', () => {
    const w = { radius: 0, height: 0, alpha: 0 };
    riftKitUndertowWavePlanInto(w, 0.9, 0.9, 8, 18);
    expect(w.radius).toBeLessThan(8);
    riftKitUndertowWavePlanInto(w, 0, 0.9, 8, 18);
    expect(w.radius).toBeCloseTo(18);
    expect(w.alpha).toBe(0);
    riftKitUndertowWavePlanInto(w, 0.45, 0.9, 8, 18);
    expect(w.height).toBeGreaterThan(0.5);
  });
});

describe('rift boss kit fx: Durgan', () => {
  it('stamina fractions clamp and the fill stays left-anchored', () => {
    expect(riftKitStaminaFraction(50, 100)).toBe(0.5);
    expect(riftKitStaminaFraction(-5, 100)).toBe(0);
    expect(riftKitStaminaFraction(5, 0)).toBe(1);
    // Fill width f*W with center.x c: its left edge sits at -c*f*W, which must
    // equal the backing's left edge -W/2 for every fraction.
    for (const f of [0.1, 0.5, 1]) expect(riftKitBarFillCenterX(f) * f).toBeCloseTo(0.5);
  });

  it('the ring wall rises through the countdown and heats through the fight', () => {
    const plan = { wall: 0, rim: 0, heat: 0 };
    riftKitDuelRingPlanInto(plan, 'countdown', 3, 3);
    expect(plan.wall).toBe(0);
    expect(plan.rim).toBeGreaterThan(0.5);
    riftKitDuelRingPlanInto(plan, 'countdown', 0, 3);
    expect(plan.wall).toBe(1);
    riftKitDuelRingPlanInto(plan, 'fight', 0, 10);
    expect(plan.heat).toBe(1);
    riftKitDuelRingPlanInto(plan, 'result', 0, 2);
    expect(plan.wall).toBe(0);
  });
});

describe('rift boss kit fx: shared', () => {
  it('progress and fury strength clamp', () => {
    expect(riftKitProgress(1, 2)).toBe(0.5);
    expect(riftKitProgress(5, 2)).toBe(0);
    expect(riftKitProgress(1, 0)).toBe(1);
    expect(riftKitFuryStrength(0)).toBe(0);
    expect(riftKitFuryStrength(1)).toBeGreaterThan(0);
    expect(riftKitFuryStrength(40)).toBe(1);
  });
});
