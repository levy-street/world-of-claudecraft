import { describe, expect, it } from 'vitest';
import { TREE_NOMINAL_HEIGHT, treeFadeDims, WORLD_TREE_SCALE } from '../src/render/tree_scale_core';

describe('WORLD_TREE_SCALE: the size dial of the scattered trees', () => {
  it('ships at the authored size, and can never outgrow the trunk collider', () => {
    // 1.25 was tried side by side and set back (the constant's comment says why); the
    // shipped value is the authored size. The sim blocks movement at 0.55
    // yards per unit scale (decoration_collider.ts) and is not scaled, so the
    // dial may only go so far before a player could stand inside the bark.
    expect(WORLD_TREE_SCALE).toBe(1);
    expect(WORLD_TREE_SCALE).toBeLessThanOrEqual(1.3);
  });
});

describe('treeFadeDims: the fade record of one scattered tree', () => {
  it('tops out at the drawn height, on the ground it stands on', () => {
    const dims = treeFadeDims(10, 1, undefined);
    expect(dims.topY).toBeCloseTo(10 + TREE_NOMINAL_HEIGHT * WORLD_TREE_SCALE, 9);
    expect(dims.canopyR).toBeUndefined();
    expect(dims.canopyBaseY).toBeUndefined();
  });

  it('scales the crown with the tree, and seats it between the ground and the top', () => {
    const small = treeFadeDims(0, 0.7, { radius: 0.3, base: 0.3 });
    const large = treeFadeDims(0, 1.6, { radius: 0.3, base: 0.3 });
    expect(large.canopyR as number).toBeCloseTo(((small.canopyR as number) * 1.6) / 0.7, 9);
    for (const dims of [small, large]) {
      expect(dims.canopyBaseY as number).toBeGreaterThan(0);
      expect(dims.canopyBaseY as number).toBeLessThan(dims.topY);
    }
  });

  it('keeps the crown off the ground: a boom along the grass passes under it', () => {
    // The smallest scattered tree (decoration scale 0.7) with the lowest
    // crown any species declares (0.2 of its height) still starts a yard up.
    const dims = treeFadeDims(0, 0.7, { radius: 0.2, base: 0.2 });
    expect(dims.canopyBaseY as number).toBeGreaterThanOrEqual(1);
  });
});
