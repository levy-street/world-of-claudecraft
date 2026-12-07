// The signed distance helper the shipped-file tests lean on (tests/helpers/surface_distance.ts):
// held to shapes whose answers are known, so a file test that reads "inside" or "outside"
// off it is reading the truth.
import { describe, expect, it } from 'vitest';
import { signedDistanceTo } from './helpers/surface_distance';

/** A box from `lo` to `hi`, its twelve triangles wound facing out. */
function box(lo: number[], hi: number[]) {
  const [x0, y0, z0] = lo;
  const [x1, y1, z1] = hi;
  const positions = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ];
  const triangles = [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [3, 6, 2],
    [3, 7, 6],
    [0, 4, 7],
    [0, 7, 3],
    [1, 2, 6],
    [1, 6, 5],
  ];
  return { positions, triangles };
}

describe('how far a point stands outside a surface', () => {
  const unit = box([0, 0, 0], [1, 1, 1]);
  const signed = signedDistanceTo(unit.positions, unit.triangles, 0.1);

  it('is positive outside, by the distance to the nearest face, edge or corner', () => {
    expect(signed([0.5, 0.5, 1.2])).toBeCloseTo(0.2, 10);
    expect(signed([-0.05, 0.3, 0.6])).toBeCloseTo(0.05, 10);
    // past an edge: the distance to the edge, not to either face's plane
    expect(signed([1.3, 1.4, 0.5])).toBeCloseTo(0.5, 10);
    // past a corner
    expect(signed([1.1, 1.2, 1.2])).toBeCloseTo(0.3, 10);
  });

  it('is negative inside, by the depth under the nearest face', () => {
    expect(signed([0.5, 0.5, 0.9])).toBeCloseTo(-0.1, 10);
    expect(signed([0.2, 0.5, 0.5])).toBeCloseTo(-0.2, 10);
    expect(signed([0.5, 0.5, 0.5])).toBeCloseTo(-0.5, 10);
  });

  it('finds the surface from far off, ring by ring, and gives up past its reach', () => {
    // six cells out: found
    expect(signed([0.5, 0.5, 1.6])).toBeCloseTo(0.6, 10);
    // well past eight cells: reads as that far outside, never as inside
    expect(signed([0.5, 0.5, 9])).toBeCloseTo(0.8, 10);
  });

  it('does not depend on the grid it searches through', () => {
    const coarse = signedDistanceTo(unit.positions, unit.triangles, 0.5);
    const fine = signedDistanceTo(unit.positions, unit.triangles, 0.04);
    for (const p of [
      [0.5, 0.5, 1.2],
      [0.31, 0.77, 0.12],
      [1.05, -0.02, 0.4],
      [0.9, 0.9, 0.9],
    ]) {
      expect(fine(p), JSON.stringify(p)).toBeCloseTo(coarse(p), 10);
    }
  });

  it('skips a triangle with no area instead of reading a side off it', () => {
    const withSliver = {
      positions: [...unit.positions, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]],
      triangles: [...unit.triangles, [8, 9, 10]],
    };
    expect(
      signedDistanceTo(withSliver.positions, withSliver.triangles, 0.1)([0.5, 0.5, 0.5]),
    ).toBeCloseTo(-0.5, 10);
  });
});
