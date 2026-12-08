import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  groundSlopeAt,
  seatTrunk,
  stoneUp,
  TRUNK_SAMPLE_RADIUS,
  TRUNK_SLOPE_MAX,
  trunkDip,
  trunkGround,
  trunkShear,
} from '../src/render/tree_root_slope_core';
import { TREE_MAX_GROUND_SLOPE } from '../src/render/woc_trees_core';

/** A tree's instance matrix: yaw, uniform scale, a taller-or-shorter y scale. */
function matrixFor(yaw: number, s: number, yScale: number): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(10, 4, -7),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
    new THREE.Vector3(s, s * yScale, s),
  );
}

describe('trunks follow the ground', () => {
  it('measures the slope of the ground under the tree, level ground included', () => {
    expect(groundSlopeAt(3, 4, TRUNK_SAMPLE_RADIUS, () => 12)).toEqual({ x: 0, z: 0 });
    const bank = groundSlopeAt(0, 0, 2, (x, z) => 0.3 * x - 0.2 * z);
    expect(bank.x).toBeCloseTo(0.3, 9);
    expect(bank.z).toBeCloseTo(-0.2, 9);
  });

  it('holds back on a cliff, and only past any slope a tree is drawn on', () => {
    const cliff = groundSlopeAt(0, 0, 2, (x) => 3 * x);
    expect(Math.hypot(cliff.x, cliff.z)).toBeCloseTo(TRUNK_SLOPE_MAX, 9);
    expect(TRUNK_SLOPE_MAX).toBeGreaterThanOrEqual(TREE_MAX_GROUND_SLOPE);
  });

  it('measures one spot once', () => {
    let reads = 0;
    const at = trunkGround(() => {
      reads++;
      return 0;
    }, 1);
    at(5, 6);
    at(5, 6);
    at(5, 6);
    expect(reads).toBe(4);
  });

  it('puts the root flare on the ground whatever the yaw and scale', () => {
    const slope = { x: 0.4, z: -0.25 };
    for (const yaw of [0, 0.7, 2.2, -1.9]) {
      for (const [s, hj] of [
        [1, 1],
        [0.7, 1.09],
        [1.5, 0.92],
      ] as const) {
        const m = matrixFor(yaw, s, hj);
        seatTrunk(m.elements, slope);
        for (const [x, z] of [
          [2, 0],
          [0, 2],
          [-1.5, 1.5],
          [1.2, -2],
        ] as const) {
          const world = new THREE.Vector3(x, 0, z).applyMatrix4(m);
          const wanted = 4 + slope.x * (world.x - 10) + slope.z * (world.z + 7);
          expect(world.y).toBeCloseTo(wanted, 9);
        }
      }
    }
  });

  it('leaves the trunk’s middle line where it was, and plumb', () => {
    const before = matrixFor(0.8, 1.3, 1.05);
    const after = before.clone();
    seatTrunk(after.elements, { x: 0.6, z: 0.3 });
    for (const y of [0, 2, 7, 12]) {
      const a = new THREE.Vector3(0, y, 0).applyMatrix4(before);
      const b = new THREE.Vector3(0, y, 0).applyMatrix4(after);
      expect(b.distanceTo(a)).toBeLessThan(1e-9);
    }
  });
});

describe('landmark trunks and palms', () => {
  it('a giant’s own matrix takes the same slope through its yaw', () => {
    const slope = { x: 0.4, z: -0.25 };
    for (const yaw of [0, 0.7, 2.2, -1.9]) {
      const [a, b] = trunkShear(slope, yaw);
      for (const [x, z] of [
        [2, 0],
        [0, 3],
        [-1.5, 1.5],
      ] as const) {
        const world = new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        expect(a * x + b * z).toBeCloseTo(slope.x * world.x + slope.z * world.z, 9);
      }
    }
  });

  it('a palm is let down by the slope times its own half width', () => {
    expect(trunkDip({ x: 0.3, z: 0.4 }, 0.6)).toBeCloseTo(0.3, 9);
    expect(trunkDip({ x: 0, z: 0 }, 0.6)).toBe(0);
  });
});

describe('stones lie along their bank', () => {
  it('stands plumb on the level and reaches the slope on a bank', () => {
    expect(stoneUp({ x: 0, z: 0 })).toEqual([-0, 1, -0]);
    const n = stoneUp({ x: 0.5, z: 0 });
    expect(Math.hypot(...n)).toBeCloseTo(1, 9);
    // leans away from the rise, most of the way to the ground's normal
    expect(n[0]).toBeLessThan(-0.35);
    expect(n[2]).toBeCloseTo(0, 9);
    const gentle = stoneUp({ x: 0.1, z: 0 });
    expect(Math.abs(gentle[0])).toBeLessThan(0.1);
  });
});
