// Regression pin: Krellun's undertow meshes (danger fill and rim, knock reach,
// vortex, eye, funnel, flow rings, current, breaking wave) must never draw
// while no undertow is live. A corruption-only view, or an empty one, once
// flooded the whole room floor with a teal wash.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RiftBossKitFx } from '../src/render/rift_boss_kit_fx';
import type { RiftBossKitView, RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { IWorld } from '../src/world_api';

function fakeWorld(): IWorld {
  const entities = new Map<number, unknown>();
  entities.set(10, { id: 10, kind: 'mob', pos: { x: 0, y: 0, z: 0 }, scale: 2.2, dead: false });
  entities.set(2, { id: 2, kind: 'player', pos: { x: 5, y: 0, z: 5 }, scale: 1, dead: false });
  return { entities } as unknown as IWorld;
}

function view(effects: RiftKitEffectView[]): RiftBossKitView {
  return { instanceId: 1, bossId: 10, boss: 'tide', rank: 'B', furyStacks: 0, effects };
}

const corruption = (purifying: boolean): RiftKitEffectView => ({
  id: 7,
  kind: 'corruption',
  max: 100,
  entries: [{ id: 2, value: 90, purifying }],
  remaining: 3600,
  total: 3600,
});

const undertowPull: RiftKitEffectView = {
  id: 5,
  kind: 'undertow',
  phase: 'pull',
  x: 0,
  z: 0,
  waveRadius: 8,
  knockRadius: 18,
  remaining: 1,
  total: 2,
};

/** Every visible drawable whose name marks it as part of the undertow. */
function visibleUndertow(scene: THREE.Scene): string[] {
  const names: string[] = [];
  scene.traverseVisible((o) => {
    const drawable = (o as THREE.Mesh).isMesh || (o as THREE.Line).isLine;
    if (drawable && o.name.startsWith('rift-kit-undertow')) names.push(o.name);
  });
  return names;
}

/** Visible floor-hugging meshes wider than `limit` yards (world bounds). */
function wideVisible(scene: THREE.Scene, limit: number): string[] {
  const out: string[] = [];
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    box.setFromObject(mesh);
    if (box.isEmpty()) return;
    box.getSize(size);
    if (Math.max(size.x, size.z) > limit) out.push(`${mesh.name} ${size.x.toFixed(1)}`);
  });
  return out;
}

describe('Krellun tide kit visuals stay scoped to live effects', () => {
  for (const tier of ['low', 'high'] as const) {
    it(`draws no undertow mesh with only a corruption effect or none (${tier})`, () => {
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
      const frames = (effects: RiftKitEffectView[], n = 3): void => {
        for (let i = 0; i < n; i++) {
          fx.sync(view(effects));
          fx.update(1 / 60);
        }
      };
      frames([]);
      expect(visibleUndertow(scene)).toEqual([]);
      for (const purifying of [false, true]) {
        frames([corruption(purifying)]);
        expect(visibleUndertow(scene), `purifying=${purifying}`).toEqual([]);
        expect(wideVisible(scene, 8), `purifying=${purifying}`).toEqual([]);
      }
      // After a real undertow ends, nothing of it lingers.
      frames([undertowPull]);
      expect(visibleUndertow(scene).length).toBeGreaterThan(0);
      frames([corruption(false)]);
      expect(visibleUndertow(scene)).toEqual([]);
      frames([]);
      expect(visibleUndertow(scene)).toEqual([]);
      fx.dispose();
    });
  }
});
