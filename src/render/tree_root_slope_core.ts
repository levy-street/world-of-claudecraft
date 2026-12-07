// The trunk of a scattered tree follows the ground it stands on.
//
// A tree is one model placed upright at one height: the ground under the middle of its
// trunk. Its root flare is a flat-bottomed skirt a few yards across (a great oak's is
// three), so on a hillside the uphill half of it was inside the hill and the downhill half
// hung over nothing: the trunk looked half buried, or like it was standing on a shelf.
// Leaning the whole tree is no answer (a tree grows plumb), so only the bark SHEARS: each
// point of it slides up or down by the slope of the ground times how far it stands from the
// trunk's middle. The trunk's middle line stays exactly where it was and stays vertical,
// the root flare lies along the hill, and a limb's tip moves by under a yard inside the
// crown it ends in (the crown is a mesh of its own and stays plumb).
//
// It is a plain column-major affine on the instance matrix (the same two numbers, the tree's
// own slope, added to the y row of its x and z columns), so every system that copies or
// packs instance matrices carries it for nothing: the level-of-detail batches, the hidden
// instance's restore matrix, the bark's shadow. No program, no attribute, no uniform.
//
// Pure (no Three, no DOM): matrices arrive as element arrays. Driven by
// tests/tree_root_slope_core.test.ts.

/** The steepest ground a trunk follows, as rise over run: the scatter draws no tree on
 *  ground steeper than about this (woc_trees_core.ts TREE_MAX_GROUND_SLOPE). */
export const TRUNK_SLOPE_MAX = 0.75;

/** Radius the ground is measured over, yards: about the reach of the root flares. */
export const TRUNK_SAMPLE_RADIUS = 2.2;

export interface GroundSlope {
  /** Rise per yard along world +x and +z. */
  x: number;
  z: number;
}

/** The slope of the ground round a spot, over `radius` yards either side, kept under
 *  TRUNK_SLOPE_MAX. */
export function groundSlopeAt(
  x: number,
  z: number,
  radius: number,
  heightAt: (x: number, z: number) => number,
): GroundSlope {
  let gx = (heightAt(x + radius, z) - heightAt(x - radius, z)) / (2 * radius);
  let gz = (heightAt(x, z + radius) - heightAt(x, z - radius)) / (2 * radius);
  const steep = Math.hypot(gx, gz);
  if (steep > TRUNK_SLOPE_MAX) {
    gx *= TRUNK_SLOPE_MAX / steep;
    gz *= TRUNK_SLOPE_MAX / steep;
  }
  return { x: gx, z: gz };
}

/** The slope under any tree of one batch, measured once a spot however many of its parts
 *  ask (its bark, each level of detail). `scale` is how large the trees stand. */
export function trunkGround(
  heightAt: (x: number, z: number) => number,
  scale: number,
): (x: number, z: number) => GroundSlope {
  const seen = new Map<string, GroundSlope>();
  return (x, z) => {
    const key = `${x},${z}`;
    let slope = seen.get(key);
    if (!slope) {
      slope = groundSlopeAt(x, z, TRUNK_SAMPLE_RADIUS * scale, heightAt);
      seen.set(key, slope);
    }
    return slope;
  };
}

/**
 * Shear a trunk's instance matrix (column-major, in place) to the ground under it: a point
 * standing (dx, dz) yards out from the trunk's middle in the world rises by the slope times
 * that. The yaw and the scales are already in the matrix, so nothing has to be told twice.
 */
export function seatTrunk(e: number[] | Float32Array, slope: GroundSlope): void {
  e[1] += slope.x * e[0] + slope.z * e[2];
  e[9] += slope.x * e[8] + slope.z * e[10];
}

/**
 * How far a slim trunk standing in sand or soil is let down to keep its foot in the ground
 * on the downhill side: the slope times the trunk's own half width. (A palm is a pole a
 * foot or two across, and its crown is a mesh of its own that a shear would drag sideways.)
 */
export function trunkDip(slope: GroundSlope, halfWidth: number): number {
  return Math.hypot(slope.x, slope.z) * halfWidth;
}

/** The same shear for a trunk standing at yaw `yaw` under a uniform scale, as the two numbers
 *  its own matrix takes: rise of its y per unit of its x, and per unit of its z. */
export function trunkShear(slope: GroundSlope, yaw: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [slope.x * c - slope.z * s, slope.x * s + slope.z * c];
}

/** The direction a stone lying on a slope points up: between plumb and the ground's own
 *  normal, which it reaches as the bank steepens, so a boulder half way down a cliff lies in
 *  the face instead of standing on it. */
export function stoneUp(slope: GroundSlope): [number, number, number] {
  const share = Math.min(1, Math.hypot(slope.x, slope.z) / 0.5) * 0.85;
  const n = [-slope.x * share, 1, -slope.z * share];
  const l = Math.hypot(n[0], n[1], n[2]);
  return [n[0] / l, n[1] / l, n[2] / l];
}
