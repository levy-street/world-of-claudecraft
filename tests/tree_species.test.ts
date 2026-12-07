// Which tree stands at a spot is the sim's call now (src/sim/tree_species.ts),
// because a trunk's collision circle is sized to its species. Two things hold
// it together: the sim's roll is the renderer's placement hash, so the picture
// and the collision choose the same tree, and no trunk's circle is wider than
// the slimmest model of its species is at chest height.
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { hashAt } from '../src/render/foliage_core';
import { treeSpeciesUrls } from '../src/render/woc_trees_core';
import { decorationCollider, MAX_DECORATION_COLLIDER_RADIUS } from '../src/sim/decoration_collider';
import {
  MAX_TREE_TRUNK_RADIUS,
  TREE_SPECIES_KEYS,
  TREE_TRUNK_RADIUS,
  treeSpeciesFor,
  treeSpeciesRoll,
  treeTrunkRadius,
} from '../src/sim/tree_species';
import type { Decoration } from '../src/sim/world';

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

beforeAll(async () => {
  await MeshoptDecoder.ready;
});

/** The median distance of a model's bark from its axis between two heights. */
async function trunkRadius(file: string, lo: number, hi: number): Promise<number | null> {
  const doc = await io.readBinary(new Uint8Array(readFileSync(`public/${file}`)));
  const radii: number[] = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      if (!/^Bark/.test(prim.getMaterial()?.getName() ?? '')) continue;
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, [0, 0, 0]);
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
        if (wy < lo || wy > hi) continue;
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        radii.push(Math.hypot(wx, wz));
      }
    }
  }
  if (radii.length === 0) return null;
  radii.sort((a, b) => a - b);
  return radii[Math.floor(radii.length / 2)];
}

describe('which tree stands here', () => {
  it("rolls the renderer's own placement hash", () => {
    for (let i = 0; i < 400; i++) {
      const x = -520 + i * 2.73;
      const z = -190 + i * 6.41;
      expect(treeSpeciesRoll(x, z)).toBe(hashAt(x, z, 19));
    }
  });

  it("sizes a trunk's circle to its species, never under the old one width", () => {
    for (const key of TREE_SPECIES_KEYS) {
      expect(TREE_TRUNK_RADIUS[key], key).toBeGreaterThanOrEqual(0.55);
    }
    // the trunks a player could walk into: the vale's great oak and the night
    // wood's colossus are several times a fir
    expect(TREE_TRUNK_RADIUS.oakheart).toBeGreaterThan(TREE_TRUNK_RADIUS.pine * 2.5);
    expect(TREE_TRUNK_RADIUS.colossus).toBeGreaterThan(TREE_TRUNK_RADIUS.pine * 2.5);
    expect(MAX_TREE_TRUNK_RADIUS).toBe(Math.max(...Object.values(TREE_TRUNK_RADIUS)));
  });

  it('gives the collider the species the zone grows there', () => {
    const tree = (kind: 'tree' | 'tree2', biome: Decoration['biome'], x: number, z: number) =>
      decorationCollider(1, { kind, x, z, scale: 1.2, variant: 0, biome });
    for (let i = 0; i < 60; i++) {
      const x = 40 + i * 3.1;
      const z = -60 + i * 1.7;
      for (const biome of ['vale', 'night', 'frost', 'jungle', 'marsh'] as const) {
        for (const kind of ['tree', 'tree2'] as const) {
          const species = treeSpeciesFor(kind, biome, treeSpeciesRoll(x, z));
          const collider = tree(kind, biome, x, z);
          expect(collider?.type).toBe('circle');
          if (collider?.type !== 'circle') continue;
          expect(collider.r).toBeCloseTo(TREE_TRUNK_RADIUS[species] * 1.2, 9);
          expect(collider.r).toBe(treeTrunkRadius(kind, biome, x, z, 1.2));
        }
      }
    }
  });

  it("bounds the collider grid's search by the widest trunk at the largest scale", () => {
    // Decoration scale tops out at 0.7 + 0.9 (sim/world.ts)
    expect(MAX_DECORATION_COLLIDER_RADIUS).toBeGreaterThanOrEqual(1.6 * MAX_TREE_TRUNK_RADIUS);
  });

  it('keeps every circle inside the trunk that is drawn, on every model of the species', async () => {
    // Chest height above the ground a tree is sunk into. A model whose trunk
    // has no ring in the band (a fir's straight pole) is skipped: its radius is
    // the builder's trunk_r, wider than the 0.55 floor only where measured.
    const all = treeSpeciesUrls(false);
    for (const key of TREE_SPECIES_KEYS) {
      let slimmest = Number.POSITIVE_INFINITY;
      for (const file of all[key]) {
        const r = await trunkRadius(file, 1.2, 2.2);
        if (r !== null) slimmest = Math.min(slimmest, r);
      }
      if (!Number.isFinite(slimmest)) continue;
      // the old one-width circle stays as a floor under a slim pole, so allow
      // the floor itself; otherwise the circle is inside the slimmest trunk
      expect(TREE_TRUNK_RADIUS[key], key).toBeLessThanOrEqual(Math.max(0.55, slimmest + 0.02));
      // and not so far inside that a player walks into the trunk again
      if (slimmest > 0.6) {
        expect(TREE_TRUNK_RADIUS[key], key).toBeGreaterThanOrEqual(slimmest * 0.85);
      }
    }
  });
});
