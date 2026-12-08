// The Evergarden's Great Maze on Low (src/render/scenery_bands/): 163 hedge
// pieces of 4,214 triangles drew whole from anywhere in the zone, because a
// piece is too low to have had a stand-in and nothing ended it by distance.
// Now a piece is the real model near the lens and the lighter level its own
// file carries past that, one piece at a time.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setGeometryLod } from '../src/render/assets/geometry_lod';
import { bandFadeWindow } from '../src/render/distance_fade_core';
import { collectSceneryPlacements, minStandInHeight } from '../src/render/scenery_bands/collect';
import {
  prepareSceneryBandGeometry,
  sceneryBandIndices,
} from '../src/render/scenery_bands/geometry';
import {
  lowSceneryBandMaterial,
  STAND_IN_SWITCHES_WHOLE,
} from '../src/render/scenery_bands/material';
import { SceneryNearSources } from '../src/render/scenery_bands/near';
import {
  GARDEN_SOURCE_REACH,
  LOW_BAND_BIT,
  LOW_BAND_FADE_BUDGET,
  LOW_SCENERY_BUDGET,
  lowSceneryBandMask,
  lowSourceReach,
  type PlacementDistance,
} from '../src/render/scenery_bands/policy_core';

/** Hedge pieces as the maze stands them: ten yards long, 2.75 high, at `xs`. */
function hedges(rootName: string, xs: readonly number[]): THREE.Group {
  const root = new THREE.Group();
  root.name = rootName;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(10, 2.75, 6),
    new THREE.MeshLambertMaterial(),
    xs.length,
  );
  xs.forEach((x, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 1.4, 0));
  });
  root.add(mesh);
  return root;
}
const meshOf = (root: THREE.Group): THREE.InstancedMesh => root.children[0] as THREE.InstancedMesh;

describe("the Great Maze's hedges on Low", () => {
  it('gives a hedge-high garden piece a stand-in, and nothing that low anywhere else', () => {
    expect(minStandInHeight('garden-features')).toBe(2.5);
    expect(minStandInHeight('jungle-features')).toBe(4);
    expect(minStandInHeight('foliage')).toBe(4);
    const garden = collectSceneryPlacements([hedges('garden-features', [30, 80, 200])], 0, 0, 630);
    expect(garden.map((item) => item.kind)).toEqual([
      'zone-instance',
      'zone-instance',
      'zone-instance',
    ]);
    expect(collectSceneryPlacements([hedges('jungle-features', [30, 80, 200])], 0, 0, 630)).toEqual(
      [],
    );
  });

  it('ends the real pieces one at a time, at the garden own line', () => {
    // literal: full pieces to 46 yards and the placement margin; the tier's 60 elsewhere
    expect(GARDEN_SOURCE_REACH).toBe(46);
    expect(lowSourceReach('garden-features')).toBe(46);
    expect(lowSourceReach('jungle-features')).toBe(LOW_SCENERY_BUDGET.full);
    expect(lowSourceReach('foliage')).toBe(LOW_SCENERY_BUDGET.full);
    // footprints begin five yards nearer than the centres: 25, 49, 55 and 195 away
    const xs = [30, 54, 60, 200];
    const garden = hedges('garden-features', xs);
    const near = new SceneryNearSources();
    near.register(garden);
    near.update(0, 0, 60);
    expect(xs.map((_, i) => near.retains(meshOf(garden), i))).toEqual([true, true, false, false]);
    expect(meshOf(garden).count).toBe(2);
    // the jungle keeps the tier's line
    const jungle = hedges('jungle-features', xs);
    near.register(jungle);
    near.update(1, 0, 60);
    near.update(0, 0, 60);
    expect(xs.map((_, i) => near.retains(meshOf(jungle), i))).toEqual([true, true, true, false]);
    // with no bands up (cap 0) every piece is the real one again
    near.update(0, 0, 0);
    expect(meshOf(garden).count).toBe(4);
    expect(meshOf(jungle).count).toBe(4);
    near.dispose();
  });

  it('leaves a garden batch it cannot pack drawing whole, where the jungle declines', () => {
    const attach = (root: THREE.Group): void => {
      meshOf(root).geometry.setAttribute(
        'perInstance',
        new THREE.InstancedBufferAttribute(new Float32Array(2), 1),
      );
    };
    const garden = hedges('garden-features', [30, 200]);
    attach(garden);
    const near = new SceneryNearSources();
    expect(() => near.register(garden)).not.toThrow();
    near.update(0, 0, 60);
    // not packed: the band session reads null as "the source still draws it"
    expect(near.retains(meshOf(garden), 1)).toBeNull();
    expect(meshOf(garden).count).toBe(2);
    const jungle = hedges('jungle-features', [30, 200]);
    attach(jungle);
    expect(() => near.register(jungle)).toThrow('Unsupported packed scenery attributes');
    near.dispose();
  });

  it('holds the stand-in from where the garden lets go, with nothing undrawn between', () => {
    const piece = (distance: number): PlacementDistance => ({
      kind: 'zone-instance',
      bounds: [distance, distance + 10, -3, 3],
      x: distance + 5,
      z: 0,
    });
    const reach = lowSourceReach('garden-features');
    const edge = reach + LOW_SCENERY_BUDGET.placementMargin;
    const [MIDDLE, FAR] = LOW_BAND_BIT;
    expect(lowSceneryBandMask(piece(edge), 0, 0, 560, reach)).toBe(0);
    expect(lowSceneryBandMask(piece(edge + 0.5), 0, 0, 560, reach)).toBe(MIDDLE);
    expect(lowSceneryBandMask(piece(100), 0, 0, 560, reach)).toBe(MIDDLE | FAR);
    // any other placement still hands over at the tier's line
    expect(lowSceneryBandMask(piece(edge + 0.5), 0, 0, 560)).toBe(0);
    expect(lowSceneryBandMask(piece(64.5), 0, 0, 560)).toBe(MIDDLE);
  });

  it('keeps a stand-in whole right up to a model that switches whole', () => {
    // a tree's stand-in dissolves out under the real tree over 44..50 yards; a
    // hedge's real piece ends at 50 with no dissolve, so its stand-in must not
    expect(bandFadeWindow('middle', LOW_BAND_FADE_BUDGET)).toEqual([44, 50, 100, 112]);
    expect(bandFadeWindow('middle', LOW_BAND_FADE_BUDGET, false)).toEqual([-2, -1, 100, 112]);
    // the far lines are the same either way: the levels still trade
    for (const band of ['far', 'outer'] as const)
      expect(bandFadeWindow(band, LOW_BAND_FADE_BUDGET, false)).toEqual(
        bandFadeWindow(band, LOW_BAND_FADE_BUDGET),
      );
    const windowOf = (source: THREE.Material): number[] => {
      const shader = {
        uniforms: {} as Record<string, { value: Float32Array }>,
        vertexShader: 'void main() {\n#include <project_vertex>\n}',
        fragmentShader: 'void main() {\n#include <clipping_planes_fragment>\n}',
      };
      lowSceneryBandMaterial(source, 'middle').onBeforeCompile(shader as never, null as never);
      return Array.from(shader.uniforms.uWocBand.value);
    };
    const tree = new THREE.MeshLambertMaterial();
    const hedge = new THREE.MeshLambertMaterial();
    hedge.userData[STAND_IN_SWITCHES_WHOLE] = true;
    expect(windowOf(tree)).toEqual([44, 50, 100, 112]);
    expect(windowOf(hedge)).toEqual([-2, -1, 100, 112]);
  });

  it('draws a far piece at the lighter level its own file carries, when it carries one', async () => {
    // no groups, so the geometry can take another index (BoxGeometry has six)
    const geometry = new THREE.SphereGeometry(1, 16, 12);
    const full = (geometry.index as THREE.BufferAttribute).count;
    const lighter = new Uint32Array(Array.from(geometry.index!.array).slice(0, 90));
    setGeometryLod(geometry, { far: new THREE.BufferAttribute(lighter, 1) });
    // the stored level whatever the target says: it is the asset build's cut
    expect(Array.from(sceneryBandIndices(geometry, 8, 'stored'))).toEqual(Array.from(lighter));
    expect(lighter.length).toBeLessThan(full);
    // a model with no stored level takes the careful cut instead
    await prepareSceneryBandGeometry();
    const plain = new THREE.SphereGeometry(1, 16, 12);
    expect(Array.from(sceneryBandIndices(plain, 60, 'stored'))).toEqual(
      Array.from(sceneryBandIndices(plain, 60, 'quality')),
    );
  });
});
