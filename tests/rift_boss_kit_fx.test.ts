import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MageGroundFx } from '../src/render/mage_ground_fx';
import { materialProgramSignature } from '../src/render/prewarm_policy';
import { RiftBossKitFx } from '../src/render/rift_boss_kit_fx';
import {
  RIFT_KIT_REQUIRED_LAYERS,
  RIFT_VOID_SHARD_CAST_ID,
  type RiftKitLayer,
} from '../src/render/rift_boss_kit_fx_core';
import { KitResources } from '../src/render/rift_kit_fx_kit';
import { buildRiftVoidMeteorStandIn } from '../src/render/rift_void_meteor_stand_in';
import type { RiftBossKitView, RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { IWorld } from '../src/world_api';

function fakeWorld(): IWorld {
  const entities = new Map<number, unknown>();
  const put = (id: number, x: number, z: number, scale = 1): void => {
    entities.set(id, {
      id,
      kind: id === 10 ? 'mob' : 'player',
      pos: { x, y: 0, z },
      scale,
      dead: false,
    });
  };
  put(10, 0, 0, 2.2);
  put(11, 7, 0, 2.2);
  put(12, -7, 0, 2.2);
  put(13, 0, 7, 2.2);
  put(2, 5, 5);
  put(3, -4, 6);
  put(4, 3, -5);
  put(5, -6, -3);
  put(20, 9, 9, 1.4);
  put(21, -9, 9, 1.4);
  return { entities } as unknown as IWorld;
}

function view(
  effects: RiftKitEffectView[],
  furyStacks = 0,
  boss: RiftBossKitView['boss'] = 'arcane',
): RiftBossKitView {
  return { instanceId: 1, bossId: 10, boss, rank: 'S', furyStacks, effects };
}

/** Phase 2 (Kaelvyr, Zhyra, Ossenth, Mavrok): one frame per kind and phase,
 *  appended after the phase-1 frames so their SCRIPT indices stay put. */
const PHASE2: Record<string, RiftKitEffectView[]> = {
  heartHeld: [
    {
      id: 30,
      kind: 'heart',
      phase: 'held',
      carrierId: 2,
      throwerId: null,
      passes: 1,
      held: 6,
      holdLimit: 8,
      power: 2,
      remaining: 14,
      total: 20,
    },
  ],
  heartShatter: [
    {
      id: 30,
      kind: 'heart',
      phase: 'shatter',
      carrierId: 2,
      throwerId: null,
      passes: 1,
      held: 8,
      holdLimit: 8,
      power: 2,
      remaining: 0.5,
      total: 1,
    },
  ],
  heartThawed: [
    {
      id: 31,
      kind: 'heart',
      phase: 'thawed',
      carrierId: 3,
      throwerId: null,
      passes: 4,
      held: 1,
      holdLimit: 8,
      power: 1,
      remaining: 0.5,
      total: 1,
    },
  ],
  heartPass: [
    { id: 32, kind: 'heartPass', fromId: 2, toId: 3, target: 'ally', remaining: 0.2, total: 0.4 },
  ],
  heartPassEcho: [
    { id: 35, kind: 'heartPass', fromId: 2, toId: 20, target: 'echo', remaining: 0.02, total: 0.4 },
  ],
  heartPassBoss: [
    { id: 36, kind: 'heartPass', fromId: 2, toId: 10, target: 'boss', remaining: 0.02, total: 0.4 },
  ],
  heartLodged: [
    {
      id: 37,
      kind: 'heart',
      phase: 'lodged',
      carrierId: 10,
      throwerId: 2,
      passes: 2,
      held: 0.5,
      holdLimit: 6,
      power: 1.5,
      remaining: 10,
      total: 20,
    },
  ],
  blink: [
    {
      id: 38,
      kind: 'blink',
      bossId: 10,
      fromX: 0,
      fromZ: 0,
      toX: 9,
      toZ: 0,
      remaining: 0.4,
      total: 0.5,
    },
  ],
  coneCast: [
    {
      id: 33,
      kind: 'frostStrike',
      phase: 'cast',
      shape: 'cone',
      sourceId: 10,
      x: 0,
      z: 0,
      angle: 0.6,
      arc: (70 * Math.PI) / 180,
      radius: 13,
      echo: false,
      remaining: 1,
      total: 1.8,
    },
  ],
  coneHit: [
    {
      id: 33,
      kind: 'frostStrike',
      phase: 'hit',
      shape: 'cone',
      sourceId: 10,
      x: 0,
      z: 0,
      angle: 0.6,
      arc: (70 * Math.PI) / 180,
      radius: 13,
      echo: false,
      remaining: 0.3,
      total: 0.6,
    },
  ],
  novaCast: [
    {
      id: 34,
      kind: 'frostStrike',
      phase: 'cast',
      shape: 'nova',
      sourceId: 11,
      x: 7,
      z: 0,
      angle: 0,
      arc: 0,
      radius: 8,
      echo: true,
      remaining: 1,
      total: 1.8,
    },
  ],
  novaHit: [
    {
      id: 34,
      kind: 'frostStrike',
      phase: 'hit',
      shape: 'nova',
      sourceId: 11,
      x: 7,
      z: 0,
      angle: 0,
      arc: 0,
      radius: 8,
      echo: true,
      remaining: 0.3,
      total: 0.6,
    },
  ],
  ...Object.fromEntries(
    (['frozen', 'repeat', 'shatter'] as const).map((phase) => [
      `echo-${phase}`,
      [
        {
          id: 35,
          kind: 'echo',
          phase,
          echoId: 11,
          x: 7,
          z: 0,
          facing: 1,
          remaining: 0.5,
          total: 3,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['climb', 'stalk', 'lock', 'drop'] as const).map((phase) => [
      `ambush-${phase}`,
      [
        {
          id: 36,
          kind: 'ambush',
          phase,
          bossId: 10,
          preyId: 2,
          x: 4,
          z: 4,
          radius: 3.5,
          splashRadius: 8,
          remaining: 0.4,
          total: 1.2,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['weave', 'set'] as const).map((phase) => [
      `threads-${phase}`,
      [
        {
          id: 37,
          kind: 'threads',
          phase,
          width: 0.6,
          threads: [
            { ax: -8, az: -2, bx: 8, bz: -2, snapped: false },
            { ax: -4, az: 6, bx: 6, bz: -6, snapped: phase === 'set' },
          ],
          remaining: 0.6,
          total: 1.2,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  pounce: [
    {
      id: 38,
      kind: 'pounce',
      bossId: 10,
      targetId: 3,
      fromX: 0,
      fromZ: 0,
      toX: -4,
      toZ: 6,
      remaining: 0.3,
      total: 0.6,
    },
  ],
  skeletonRisen: [
    {
      id: 39,
      kind: 'skeleton',
      phase: 'risen',
      mode: 'curse',
      targetId: 2,
      remaining: 8,
      total: 12,
    },
  ],
  skeletonEnded: [
    {
      id: 39,
      kind: 'skeleton',
      phase: 'ended',
      mode: 'curse',
      targetId: 2,
      remaining: 0.5,
      total: 1,
    },
  ],
  ...Object.fromEntries(
    (['split', 'swap'] as const).map((phase) => [
      `divide-${phase}`,
      [
        {
          id: 40,
          kind: 'divide',
          phase,
          window: phase === 'swap' ? 2 : 1,
          windows: 3,
          skeletonIds: [2, 4],
          livingIds: [3, 5],
          shadeIds: [20, 21],
          remaining: 0.5,
          total: phase === 'swap' ? 1 : 20,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['claw', 'wall', 'burst'] as const).map((action, i) => [
      `bone-${action}`,
      [
        {
          id: 41 + i,
          kind: 'boneAct',
          action,
          sourceId: 2,
          targetId: action === 'wall' ? 3 : action === 'claw' ? 20 : 10,
          remaining: 0.3,
          total: 0.5,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  heat: [
    {
      id: 44,
      kind: 'heat',
      max: 100,
      entries: [
        { id: 2, heat: 100 },
        { id: 3, heat: 60 },
        { id: 4, heat: 0 },
      ],
      remaining: 1,
      total: 1,
    },
  ],
  discharge: [
    { id: 45, kind: 'discharge', sourceId: 2, targetId: 10, power: 1, remaining: 0.3, total: 0.5 },
  ],
};

/** The playtest round's second mechanics (Mavrok, Durgan, Ixavor, Krellun):
 *  one frame per kind and phase. */
const PILLAR_SET = (broken: boolean) => [
  { id: 1, x: 6, z: 0, radius: 1.4, broken },
  { id: 2, x: -6, z: 2, radius: 1.4, broken },
];
const ROUND2: Record<string, RiftKitEffectView[]> = {
  ...Object.fromEntries(
    (['crack', 'erupt'] as const).map((phase) => [
      `fissure-${phase}`,
      [
        {
          id: 50,
          kind: 'fissure',
          phase,
          bossId: 10,
          lines: [
            { ax: -10, az: -7, bx: 10, bz: -7 },
            { ax: -10, az: 0, bx: 10, bz: 0 },
            { ax: -10, az: 7, bx: 10, bz: 7 },
          ],
          halfWidth: 1.4,
          remaining: phase === 'crack' ? 1.5 : 0.6,
          total: phase === 'crack' ? 3 : 1,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['rise', 'stand', 'rubble'] as const).map((phase) => [
      `pillars-${phase}`,
      [
        {
          id: 51,
          kind: 'pillars',
          phase,
          pillars: PILLAR_SET(phase === 'rubble'),
          remaining: 0.6,
          total: 1.2,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['mark', 'rush', 'dazed', 'recover'] as const).map((phase) => [
      `charge-${phase}`,
      [
        {
          id: 52,
          kind: 'charge',
          phase,
          bossId: 10,
          targetId: 2,
          fromX: 0,
          fromZ: 0,
          toX: 6,
          toZ: 6,
          width: 1.6,
          pillarId: phase === 'recover' ? null : 1,
          remaining: 1,
          total: 2.5,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['warn', 'bolt'] as const).map((phase) => [
      `sky-${phase}`,
      [
        {
          id: 53,
          kind: 'skyStrike',
          phase,
          x: 4,
          z: -4,
          radius: 3,
          remaining: phase === 'warn' ? 1 : 0.6,
          total: phase === 'warn' ? 2 : 0.7,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['warn', 'slam', 'stand', 'sink'] as const).map((phase) => [
      `tentacle-${phase}`,
      [
        {
          id: 54,
          kind: 'tentacle',
          phase,
          x: -4,
          z: -4,
          radius: 2.6,
          entityId: phase === 'stand' ? 40 : null,
          remaining: phase === 'warn' ? 1 : phase === 'stand' ? 3600 : 0.6,
          total: phase === 'warn' ? 1.8 : phase === 'stand' ? 3600 : phase === 'sink' ? 0.8 : 1.4,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['warn', 'hit'] as const).map((phase) => [
      `lash-${phase}`,
      [
        {
          id: 55,
          kind: 'tentacleLash',
          phase,
          tentacleId: 54,
          fromX: -4,
          fromZ: -4,
          x: 2,
          z: -4,
          radius: 2.4,
          remaining: phase === 'warn' ? 0.7 : 0.3,
          total: phase === 'warn' ? 1.4 : 0.6,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  ...Object.fromEntries(
    (['falling', 'blast'] as const).map((phase) => [
      `cinder-${phase}`,
      [
        {
          id: 57,
          kind: 'emberRain',
          phase,
          bossId: 10,
          shelterX: 6,
          shelterZ: 2,
          shelterRadius: 4.5,
          meteors: [{ id: 0, x: -5, z: -3, radius: 3, at: 2.4, fall: 1.8, landed: false }],
          remaining: phase === 'falling' ? 4 : 0.8,
          total: phase === 'falling' ? 7 : 0.9,
        } satisfies RiftKitEffectView,
      ],
    ]),
  ),
  'duel-repel': [
    { id: 56, kind: 'duelRepel', targetId: 3, x: 3, z: 0, remaining: 0.4, total: 0.5 },
  ],
};

const SCRIPT: RiftKitEffectView[][] = [
  [
    {
      id: 1,
      kind: 'reflection',
      phase: 'summon',
      ownerId: 2,
      entityId: null,
      x: 3,
      z: 1,
      remaining: 1,
      total: 1.5,
    },
  ],
  [
    {
      id: 1,
      kind: 'reflection',
      phase: 'hunt',
      ownerId: 2,
      entityId: 11,
      x: 3,
      z: 1,
      remaining: 14,
      total: 20,
    },
  ],
  [
    {
      id: 1,
      kind: 'reflection',
      phase: 'hunt',
      ownerId: 2,
      entityId: 11,
      x: 3,
      z: 1,
      remaining: 2,
      total: 20,
    },
  ],
  [
    {
      id: 1,
      kind: 'reflection',
      phase: 'shatter',
      ownerId: 2,
      entityId: null,
      x: 3,
      z: 1,
      remaining: 0.5,
      total: 0.9,
    },
  ],
  [
    {
      id: 2,
      kind: 'reflection',
      phase: 'collapse',
      ownerId: 2,
      entityId: null,
      x: 3,
      z: 1,
      remaining: 0.5,
      total: 0.9,
    },
  ],
  [
    {
      id: 3,
      kind: 'reflection',
      phase: 'fade',
      ownerId: 2,
      entityId: null,
      x: 3,
      z: 1,
      remaining: 0.5,
      total: 0.9,
    },
  ],
  [{ id: 5, kind: 'shard', phase: 'falling', x: 3, z: 3, radius: 3.5, remaining: 1, total: 2.2 }],
  [{ id: 5, kind: 'shard', phase: 'impact', x: 3, z: 3, radius: 3.5, remaining: 0.5, total: 0.7 }],
  [{ id: 6, kind: 'chainCast', bossId: 10, targetId: 2, jumpRadius: 6, remaining: 1, total: 2 }],
  [{ id: 7, kind: 'chainBolt', bossId: 10, hops: [2, 3], remaining: 0.5, total: 0.8 }],
  [
    {
      id: 8,
      kind: 'tether',
      phase: 'linked',
      aId: 2,
      bId: 3,
      breakDistance: 13,
      remaining: 2,
      total: 6,
    },
  ],
  [
    {
      id: 8,
      kind: 'tether',
      phase: 'broken',
      aId: 2,
      bId: 3,
      breakDistance: 13,
      remaining: 0.3,
      total: 0.5,
    },
  ],
  [
    {
      id: 9,
      kind: 'tether',
      phase: 'overload',
      aId: 2,
      bId: 3,
      breakDistance: 13,
      remaining: 0.3,
      total: 0.5,
    },
  ],
  ...(['cast', 'pull', 'wave'] as const).map((phase): RiftKitEffectView[] => [
    {
      id: 10,
      kind: 'undertow',
      phase,
      x: 0,
      z: 0,
      waveRadius: 8,
      knockRadius: 18,
      remaining: 0.5,
      total: 1,
    },
  ]),
  [
    {
      id: 11,
      kind: 'corruption',
      max: 100,
      entries: [
        { id: 2, value: 82, purifying: false },
        { id: 3, value: 35, purifying: false },
        { id: 4, value: 0, purifying: false },
      ],
      remaining: 3600,
      total: 3600,
    },
  ],
  [
    {
      id: 11,
      kind: 'corruption',
      max: 100,
      entries: [
        { id: 2, value: 64, purifying: true },
        { id: 3, value: 35, purifying: false },
      ],
      remaining: 3600,
      total: 3600,
    },
  ],
  [{ id: 14, kind: 'pool', ownerId: 2, x: 5, z: 5, radius: 3, remaining: 20, total: 24 }],
  [{ id: 12, kind: 'rupture', targetId: 3, remaining: 0.5, total: 1 }],
  ...(['countdown', 'fight', 'result'] as const).map((phase): RiftKitEffectView[] => [
    {
      id: 13,
      kind: 'duel',
      phase,
      x: 0,
      z: 0,
      radius: 3.6,
      aId: 2,
      bId: 3,
      aStamina: 40,
      bStamina: 90,
      maxStamina: 100,
      winnerId: phase === 'result' ? 2 : null,
      verdict: null,
      remaining: 1,
      total: 3,
    },
  ]),
  ...Object.values(PHASE2),
  ...Object.values(ROUND2),
];

function census(scene: THREE.Scene): {
  materials: Set<THREE.Material>;
  geometries: Set<THREE.BufferGeometry>;
} {
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) for (const m of [mesh.material].flat()) materials.add(m);
  });
  return { materials, geometries };
}

function visibleDrawables(scene: THREE.Scene): number {
  let n = 0;
  scene.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine) n++;
  });
  return n;
}

describe('RiftBossKitFx', () => {
  for (const tier of ['low', 'high'] as const) {
    it(`draws every effect on the ${tier} preset without minting GPU resources per frame`, () => {
      const scene = new THREE.Scene();
      const fx = new RiftBossKitFx(
        scene,
        () => 0,
        fakeWorld(),
        undefined,
        () => false,
        () => {},
        tier,
      );
      const before = census(scene);
      for (const effects of SCRIPT) {
        fx.sync(view(effects));
        fx.update(1 / 60);
        fx.update(1 / 60);
        expect(visibleDrawables(scene), effects[0].kind).toBeGreaterThan(0);
      }
      fx.sync(view([], 12));
      fx.update(1 / 60);
      expect(visibleDrawables(scene)).toBeGreaterThan(0); // the Rift Fury aura
      const after = census(scene);
      for (const m of after.materials) expect(before.materials.has(m)).toBe(true);
      for (const g of after.geometries) expect(before.geometries.has(g)).toBe(true);
      fx.dispose();
      expect(scene.children).toHaveLength(0);
    });
  }

  it('clears everything once the fight ends', () => {
    const scene = new THREE.Scene();
    const fx = new RiftBossKitFx(
      scene,
      () => 0,
      fakeWorld(),
      undefined,
      () => false,
      () => {},
      'high',
    );
    fx.sync(
      view([
        {
          id: 3,
          kind: 'reflection',
          phase: 'hunt',
          ownerId: 2,
          entityId: 11,
          x: 3,
          z: 1,
          remaining: 2,
          total: 20,
        },
      ]),
    );
    fx.update(1 / 60);
    fx.sync(null);
    for (let i = 0; i < 180; i++) fx.update(1 / 60);
    expect(visibleDrawables(scene)).toBe(0);
    fx.dispose();
  });

  it('dispose is idempotent and sync/update after dispose are no-ops', () => {
    const scene = new THREE.Scene();
    const fx = new RiftBossKitFx(
      scene,
      () => 0,
      fakeWorld(),
      undefined,
      () => false,
      () => {},
      'high',
    );
    fx.dispose();
    expect(() => fx.dispose()).not.toThrow();
    expect(() => {
      fx.sync(view(SCRIPT[0]));
      fx.update(1 / 60);
    }).not.toThrow();
    expect(scene.children).toHaveLength(0);
  });
});

/** Which drawable names prove each REQUIRED layer drew, and the effect that
 *  drives it. A prefix match on Object3D.name, under traverseVisible. */
interface LayerProbe {
  effects: RiftKitEffectView[];
  fury?: number;
  boss?: RiftBossKitView['boss'];
  names: string[];
}
const REQUIRED_LAYER_PROBES: Partial<Record<RiftKitLayer, LayerProbe>> = {
  'reflection-rift': {
    effects: SCRIPT[0],
    names: ['rift-kit-reflection-pool', 'rift-kit-reflection-rim', 'rift-kit-reflection-crack'],
  },
  'reflection-tether': { effects: SCRIPT[1], names: ['rift-kit-bolt-core', 'rift-kit-bolt-halo'] },
  'reflection-clock': {
    effects: SCRIPT[2],
    names: ['rift-kit-reflection-clock', 'rift-kit-reflection-clock-floor'],
  },
  'reflection-shatter': { effects: SCRIPT[3], names: ['rift-kit-shock-ring', 'rift-kit-flash'] },
  'reflection-collapse': {
    effects: SCRIPT[4],
    names: ['rift-kit-bolt-core', 'rift-kit-shock-ring', 'rift-kit-flash'],
  },
  'shard-fall': { effects: SCRIPT[6], names: ['rift-kit-shard-fall', 'rift-kit-shard-beam'] },
  'shard-impact': { effects: SCRIPT[7], names: ['rift-kit-shock-ring', 'rift-kit-flash'] },
  'chain-charge': {
    effects: SCRIPT[8],
    names: ['rift-kit-chain-charge', 'rift-kit-chain-charge-ring'],
  },
  'chain-target-mark': {
    effects: SCRIPT[8],
    names: ['rift-kit-chain-mark', 'rift-kit-chain-jump-radius'],
  },
  'chain-bolt': { effects: SCRIPT[9], names: ['rift-kit-bolt-core'] },
  'tether-beam': { effects: SCRIPT[10], names: ['rift-kit-bolt-core', 'rift-kit-bolt-halo'] },
  'tether-ends': {
    effects: SCRIPT[10],
    names: ['rift-kit-tether-ring-a', 'rift-kit-tether-ring-b'],
  },
  'tether-shackle': {
    effects: SCRIPT[10],
    names: ['rift-kit-tether-shackle-a0', 'rift-kit-tether-shackle-b0', 'rift-kit-tether-tube'],
  },
  'undertow-danger': {
    effects: SCRIPT[13],
    names: [
      'rift-kit-undertow-danger-rim',
      'rift-kit-undertow-danger-fill',
      'rift-kit-undertow-knock-reach',
    ],
  },
  'undertow-vortex': {
    effects: SCRIPT[13],
    names: ['rift-kit-undertow-vortex', 'rift-kit-undertow-funnel'],
  },
  'undertow-flow': { effects: SCRIPT[14], names: ['rift-kit-undertow-flow'] },
  'undertow-wave': {
    effects: SCRIPT[15],
    names: ['rift-kit-undertow-wave', 'rift-kit-undertow-foam'],
  },
  'corruption-mark': {
    effects: SCRIPT[16],
    names: [
      'rift-kit-corruption-countdown',
      'rift-kit-corruption-ink',
      'rift-kit-corruption-shell',
    ],
  },
  'corruption-purify': { effects: SCRIPT[17], names: ['rift-kit-purify-column'] },
  'corruption-burst': { effects: SCRIPT[19], names: ['rift-kit-shock-ring', 'rift-kit-flash'] },
  'pool-surface': { effects: SCRIPT[18], names: ['rift-kit-pool-surface', 'rift-kit-pool-rim'] },
  'tentacle-telegraph': {
    effects: ROUND2['tentacle-warn'],
    names: ['rift-kit-tentacle-rim', 'rift-kit-tentacle-well', 'rift-kit-tentacle-front'],
  },
  'tentacle-body': {
    effects: ROUND2['tentacle-stand'],
    names: ['rift-kit-tentacle-body', 'rift-kit-tentacle-glow'],
  },
  'sky-telegraph': {
    effects: ROUND2['sky-warn'],
    names: ['rift-kit-sky-fill', 'rift-kit-sky-rim', 'rift-kit-sky-front'],
  },
  'sky-bolt': { effects: ROUND2['sky-bolt'], names: ['rift-kit-bolt-core', 'rift-kit-sky-rim'] },
  'pillar-stone': {
    effects: ROUND2['pillars-stand'],
    names: ['rift-kit-pillar-stone', 'rift-kit-pillar-runes'],
  },
  'pillar-rubble': {
    effects: ROUND2['pillars-rubble'],
    names: ['rift-kit-pillar-stone', 'rift-kit-pillar-rubble'],
  },
  'charge-lane': {
    effects: ROUND2['charge-mark'],
    names: ['rift-kit-charge-lane', 'rift-kit-charge-fill', 'rift-kit-charge-chevrons'],
  },
  'charge-mark': {
    effects: ROUND2['charge-mark'],
    names: ['rift-kit-charge-mark', 'rift-kit-charge-mark-arrow'],
  },
  'charge-daze': {
    effects: ROUND2['charge-dazed'],
    names: ['rift-kit-charge-daze-star', 'rift-kit-charge-daze-swirl'],
  },
  'fissure-crack': {
    effects: ROUND2['fissure-crack'],
    names: ['rift-kit-fissure-bed', 'rift-kit-fissure-rim', 'rift-kit-fissure-core'],
  },
  'cinder-shelter': {
    effects: ROUND2['cinder-falling'],
    names: ['rift-kit-cinder-shelter', 'ignivarForgeJudgmentShelterRim'],
  },
  'cinder-blast': { effects: ROUND2['cinder-blast'], names: ['rift-kit-shock-ring'] },
  'fissure-erupt': {
    effects: ROUND2['fissure-erupt'],
    names: ['rift-kit-fissure-curtain', 'rift-kit-fissure-curtain-core'],
  },
  'duel-ring': {
    effects: SCRIPT[21],
    names: [
      'rift-kit-duel-rim',
      'rift-kit-duel-wall',
      'rift-kit-duel-lattice',
      'rift-kit-duel-crown',
    ],
  },
  'duel-repel': {
    effects: [...SCRIPT[21], ...ROUND2['duel-repel']],
    names: ['rift-kit-duel-wall', 'rift-kit-column', 'rift-kit-flash', 'rift-kit-shock-ring'],
  },
  'duel-bars': { effects: SCRIPT[21], names: ['rift-kit-duel-bar-back', 'rift-kit-duel-bar-fill'] },
  'duel-result': { effects: SCRIPT[22], names: ['rift-kit-column', 'rift-kit-flash'] },
  'fury-aura': { effects: [], fury: 12, names: ['rift-kit-fury-aura', 'rift-kit-fury-ring'] },
  'brute-accent': {
    effects: [],
    boss: 'brute',
    names: ['rift-kit-brute-accent', 'rift-kit-brute-accent-ring'],
  },
  'heart-crystal': {
    effects: PHASE2.heartHeld,
    names: ['rift-kit-heart-crystal', 'rift-kit-heart-halo'],
  },
  'heart-ring': {
    effects: PHASE2.heartHeld,
    names: ['rift-kit-heart-ring', 'rift-kit-heart-countdown'],
  },
  'heart-pass': { effects: PHASE2.heartPass, names: ['rift-kit-heart-pass', 'rift-kit-bolt-core'] },
  'heart-burst': {
    effects: PHASE2.heartShatter,
    names: ['rift-kit-shock-ring', 'rift-kit-flash', 'rift-kit-column'],
  },
  'frost-telegraph': {
    effects: [...PHASE2.coneCast, ...PHASE2.novaCast],
    names: [
      'rift-kit-frost-cone-fill',
      'rift-kit-frost-cone-sweep',
      'rift-kit-frost-cone-rim',
      'rift-kit-frost-nova-fill',
      'rift-kit-frost-nova-sweep',
      'rift-kit-frost-nova-rim',
      'rift-kit-frost-floor',
    ],
  },
  'blink-burst': {
    effects: PHASE2.blink,
    names: ['rift-kit-bolt-core', 'rift-kit-flash', 'rift-kit-shock-ring'],
  },
  'frost-blast': {
    effects: [...PHASE2.coneHit, ...PHASE2.novaHit],
    names: [
      'rift-kit-frost-cone-fill',
      'rift-kit-frost-nova-fill',
      'rift-kit-flash',
      'rift-kit-frost-floor',
      'rift-kit-ice-spikes',
    ],
  },
  'echo-shell': {
    effects: PHASE2['echo-frozen'],
    names: ['rift-kit-echo-shell', 'rift-kit-echo-glaze'],
  },
  'echo-sigil': {
    effects: PHASE2['echo-repeat'],
    names: ['rift-kit-echo-sigil', 'rift-kit-echo-sigil-rune'],
  },
  'echo-shatter': {
    effects: PHASE2['echo-shatter'],
    names: ['rift-kit-shock-ring', 'rift-kit-flash'],
  },
  'ambush-shadow': {
    effects: PHASE2['ambush-stalk'],
    names: ['rift-kit-ambush-shadow', 'rift-kit-ambush-rim', 'rift-kit-ambush-splash-reach'],
  },
  'ambush-lock': { effects: PHASE2['ambush-lock'], names: ['rift-kit-ambush-lock'] },
  'ambush-impact': {
    effects: PHASE2['ambush-drop'],
    names: ['rift-kit-shock-ring', 'rift-kit-flash', 'rift-kit-ambush-shadow-umbra'],
  },
  'thread-silk': {
    effects: PHASE2['threads-set'],
    names: [
      'rift-kit-thread-core',
      'rift-kit-thread-glow',
      'rift-kit-thread-anchor',
      'rift-kit-thread-glint',
    ],
  },
  'pounce-strand': { effects: PHASE2.pounce, names: ['rift-kit-bolt-core', 'rift-kit-flash'] },
  'skeleton-aura': {
    effects: PHASE2.skeletonRisen,
    names: ['rift-kit-skeleton-aura', 'rift-kit-skeleton-eye', 'rift-kit-skeleton-sigil'],
  },
  'skeleton-end': {
    effects: PHASE2.skeletonEnded,
    names: ['rift-kit-flash', 'rift-kit-shock-ring'],
  },
  'divide-marker': {
    effects: PHASE2['divide-split'],
    names: ['rift-kit-divide-marker', 'rift-kit-divide-ring'],
  },
  'divide-shade': { effects: PHASE2['divide-split'], names: ['rift-kit-divide-shade'] },
  'divide-swap': {
    effects: PHASE2['divide-swap'],
    names: ['rift-kit-flash', 'rift-kit-shock-ring'],
  },
  'bone-act': { effects: PHASE2['bone-burst'], names: ['rift-kit-flash', 'rift-kit-shock-ring'] },
  'heat-aura': { effects: PHASE2.heat, names: ['rift-kit-heat-aura', 'rift-kit-heat-core'] },
  'heat-burn': { effects: PHASE2.heat, names: ['rift-kit-heat-burn'] },
  'discharge-lance': { effects: PHASE2.discharge, names: ['rift-kit-bolt-core', 'rift-kit-flash'] },
};

describe('RiftBossKitFx: every required layer draws on the LOW preset', () => {
  for (const layer of RIFT_KIT_REQUIRED_LAYERS) {
    it(layer, () => {
      const probe = REQUIRED_LAYER_PROBES[layer];
      expect(probe, `no painter probe for required layer ${layer}`).toBeDefined();
      if (!probe) return;
      const scene = new THREE.Scene();
      const fx = new RiftBossKitFx(
        scene,
        () => 0,
        fakeWorld(),
        undefined,
        () => false,
        () => {},
        'low',
      );
      fx.sync(view(probe.effects, probe.fury ?? 0, probe.boss));
      fx.update(1 / 60);
      const visible = new Set<string>();
      scene.traverseVisible((o) => visible.add(o.name));
      for (const name of probe.names) {
        expect(
          [...visible].some((v) => v === name || v.startsWith(`${name}-`)),
          `${layer}: ${name} hidden on low`,
        ).toBe(true);
      }
      fx.dispose();
    });
  }
});

describe('void shard meteor prewarm', () => {
  function drawableKind(o: THREE.Object3D): string | null {
    if ((o as THREE.InstancedMesh).isInstancedMesh) return 'instanced';
    if ((o as THREE.Points).isPoints) return 'points';
    if ((o as THREE.LineSegments).isLineSegments) return 'segments';
    if ((o as THREE.LineLoop).isLineLoop) return 'loop';
    if ((o as THREE.Mesh).isMesh) return 'mesh';
    return null;
  }
  function programs(root: THREE.Object3D): Set<string> {
    const out = new Set<string>();
    root.traverse((o) => {
      const kind = drawableKind(o);
      const material = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!kind || !material) return;
      // The rock's MeshStandard is held by the boot manifest (mage-meteor-rock).
      if (material.type === 'MeshStandardMaterial') return;
      out.add(`${kind}|${materialProgramSignature(material)}`);
    });
    return out;
  }

  it('the stand-in twins every program a live void shard draws', () => {
    const scene = new THREE.Scene();
    const meteor = new MageGroundFx(
      scene,
      () => 0,
      () => {},
    );
    meteor.spawnMeteor({
      x: 0,
      z: 0,
      radius: 3.5,
      duration: 2.2,
      ability: RIFT_VOID_SHARD_CAST_ID,
      school: 'shadow',
      persistentId: 'rift-void-shard:1:1',
    });
    const live = programs(scene);
    expect(live.size).toBeGreaterThan(4);
    const res = new KitResources();
    const twins = programs(buildRiftVoidMeteorStandIn(res));
    for (const program of live) expect(twins.has(program), program).toBe(true);
    res.dispose();
    meteor.dispose();
  });
});
