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
  return { entities } as unknown as IWorld;
}

function view(effects: RiftKitEffectView[], furyStacks = 0): RiftBossKitView {
  return { instanceId: 1, bossId: 10, boss: 'arcane', rank: 'S', furyStacks, effects };
}

const SCRIPT: RiftKitEffectView[][] = [
  [
    {
      id: 1,
      kind: 'mirror',
      phase: 'gather',
      realId: 10,
      copyIds: [11, 12, 13],
      remaining: 1,
      total: 1.2,
    },
  ],
  [
    {
      id: 1,
      kind: 'mirror',
      phase: 'active',
      realId: 10,
      copyIds: [11, 12, 13],
      remaining: 8,
      total: 12,
    },
  ],
  [
    {
      id: 1,
      kind: 'mirror',
      phase: 'shatter',
      realId: 10,
      copyIds: [11, 12, 13],
      remaining: 0.5,
      total: 0.9,
    },
  ],
  [
    {
      id: 2,
      kind: 'mirror',
      phase: 'broken',
      realId: 10,
      copyIds: [11, 12, 13],
      remaining: 0.5,
      total: 0.9,
    },
  ],
  [{ id: 3, kind: 'reflect', phase: 'windup', bossId: 10, remaining: 1, total: 2 }],
  [
    { id: 3, kind: 'reflect', phase: 'active', bossId: 10, remaining: 2, total: 3 },
    { id: 4, kind: 'reflectHit', bossId: 10, casterId: 2, remaining: 0.3, total: 0.5 },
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
      phase: 'marked',
      targetId: 2,
      purifying: false,
      remaining: 5,
      total: 9,
    },
  ],
  [
    {
      id: 11,
      kind: 'corruption',
      phase: 'marked',
      targetId: 2,
      purifying: true,
      remaining: 4,
      total: 9,
    },
  ],
  [
    {
      id: 11,
      kind: 'corruption',
      phase: 'purified',
      targetId: 2,
      purifying: false,
      remaining: 0.5,
      total: 1,
    },
  ],
  [
    {
      id: 12,
      kind: 'corruption',
      phase: 'rupture',
      targetId: 3,
      purifying: false,
      remaining: 0.5,
      total: 1,
    },
  ],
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
      remaining: 1,
      total: 3,
    },
  ]),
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
      view([{ id: 3, kind: 'reflect', phase: 'active', bossId: 10, remaining: 2, total: 3 }]),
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
  names: string[];
}
const REQUIRED_LAYER_PROBES: Partial<Record<RiftKitLayer, LayerProbe>> = {
  'mirror-split': { effects: SCRIPT[0], names: ['rift-kit-bolt-core', 'rift-kit-column'] },
  'mirror-tell': {
    effects: SCRIPT[1],
    names: ['rift-kit-mirror-tell-glint', 'rift-kit-mirror-tell-stream'],
  },
  'mirror-nova': { effects: SCRIPT[2], names: ['rift-kit-shock-ring', 'rift-kit-flash'] },
  'mirror-glass': { effects: SCRIPT[3], names: ['rift-kit-shock-ring', 'rift-kit-flash'] },
  'reflect-dome': {
    effects: SCRIPT[4],
    names: ['rift-kit-reflect-frame', 'rift-kit-reflect-glass', 'rift-kit-reflect-ring'],
  },
  'reflect-bolt': { effects: SCRIPT[5], names: ['rift-kit-bolt-core'] },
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
    names: ['rift-kit-corruption-countdown', 'rift-kit-corruption-ink'],
  },
  'corruption-purify': { effects: SCRIPT[17], names: ['rift-kit-purify-column'] },
  'corruption-burst': { effects: SCRIPT[19], names: ['rift-kit-shock-ring', 'rift-kit-flash'] },
  'duel-ring': { effects: SCRIPT[21], names: ['rift-kit-duel-rim', 'rift-kit-duel-wall'] },
  'duel-bars': { effects: SCRIPT[21], names: ['rift-kit-duel-bar-back', 'rift-kit-duel-bar-fill'] },
  'duel-result': { effects: SCRIPT[22], names: ['rift-kit-column', 'rift-kit-flash'] },
  'fury-aura': { effects: [], fury: 12, names: ['rift-kit-fury-aura', 'rift-kit-fury-ring'] },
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
      fx.sync(view(probe.effects, probe.fury ?? 0));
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
