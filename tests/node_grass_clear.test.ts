// Grass kept clear around standing ore veins and herbs (render/node_grass_clear_core.ts).
import { describe, expect, it } from 'vitest';
import {
  HERB_GRASS_CLEAR_RADIUS,
  nearNodeGrassClear,
  nodeGrassClearIndex,
  VEIN_GRASS_CLEAR_RADIUS,
  veinGrassClears,
} from '../src/render/node_grass_clear_core';

describe('grass around a standing vein', () => {
  const nodes = [
    { type: 'ore', pos: { x: 10, z: 20 } },
    { type: 'herb', pos: { x: 50, z: 50 } },
    { type: 'wood', pos: { x: -30, z: 7 } },
    { type: 'ore', pos: { x: 9.5, z: -15.2 } },
  ];

  it('clears a disc around every vein and herb and nothing around trees', () => {
    const index = nodeGrassClearIndex(veinGrassClears(nodes));
    expect(index.discs).toHaveLength(3);
    expect(nearNodeGrassClear(index, 10, 20)).toBe(true);
    expect(nearNodeGrassClear(index, 10 + VEIN_GRASS_CLEAR_RADIUS * 0.95, 20)).toBe(true);
    expect(nearNodeGrassClear(index, 10 + VEIN_GRASS_CLEAR_RADIUS * 1.05, 20)).toBe(false);
    expect(nearNodeGrassClear(index, 9.5, -15.2)).toBe(true);
    expect(nearNodeGrassClear(index, 50, 50)).toBe(true);
    expect(nearNodeGrassClear(index, 50 + HERB_GRASS_CLEAR_RADIUS * 0.95, 50)).toBe(true);
    expect(nearNodeGrassClear(index, 50 + HERB_GRASS_CLEAR_RADIUS * 1.05, 50)).toBe(false);
    expect(nearNodeGrassClear(index, -30, 7)).toBe(false);
  });

  it('finds a disc across a bucket edge, and widens by the pad', () => {
    // 8 yd buckets: a disc centred just left of x = 8 still covers x = 9.
    const index = nodeGrassClearIndex([{ x: 7.9, z: 0, r: 1.5 }]);
    expect(nearNodeGrassClear(index, 9, 0)).toBe(true);
    expect(nearNodeGrassClear(index, 10, 0)).toBe(false);
    expect(nearNodeGrassClear(index, 10, 0, 1)).toBe(true);
  });

  it('clears nothing with no veins', () => {
    expect(nearNodeGrassClear(nodeGrassClearIndex([]), 0, 0, 5)).toBe(false);
  });
});
