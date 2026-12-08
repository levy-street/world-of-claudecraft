// Pure planning for the ranked-rift kit's forked lightning (Ixavor's Lightning
// Tether, rift_kit_storm_fx.ts): a midpoint-displacement arc between two
// points, thrown sideways in the plane across the link, and the branch plan
// that forks smaller arcs off it. Three/DOM-free and deterministic (a hash of
// the seed and the re-roll bucket, never Math.random), so
// tests/rift_kit_lightning_core.test.ts pins it.
//
// Why not the BoltBatch trunk (riftKitBoltPointsInto): that one wobbles a few
// fixed world-axis sines, which reads as a ribbon. A real discharge is
// self-similar: big kinks first, smaller kinks inside them, each half the size
// of the last, and the whole path re-routes every re-roll bucket.

/** Points per main arc (2^4 + 1: four subdivision levels). */
export const RIFT_KIT_ARC_POINTS = 17;
/** Points per forked branch (2^3 + 1). */
export const RIFT_KIT_BRANCH_POINTS = 9;

/** A stable hash in [-1, 1) for (n). */
export function riftKitArcHash(n: number): number {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** A forked lightning arc a to b written into `out` (`points` xyz triples,
 *  `points` = 2^k + 1). Endpoints are exact; every midpoint is displaced
 *  across the link by up to `throwYd` at the first level, halving each level.
 *  `seed` picks the strand, `bucket` the re-roll (a new bucket = a new path). */
export function riftKitArcInto(
  out: Float32Array,
  points: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  seed: number,
  bucket: number,
  throwYd: number,
): Float32Array {
  const last = points - 1;
  out[0] = ax;
  out[1] = ay;
  out[2] = az;
  out[last * 3] = bx;
  out[last * 3 + 1] = by;
  out[last * 3 + 2] = bz;
  // A basis across the link: u horizontal-ish, v the remaining axis.
  let dx = bx - ax;
  let dy = by - ay;
  let dz = bz - az;
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len;
  dy /= len;
  dz /= len;
  // u = d x up (fallback to x when the link is vertical)
  let ux = -dz;
  const uy = 0;
  let uz = dx;
  let ul = Math.hypot(ux, uz);
  if (ul < 1e-4) {
    ux = 1;
    uz = 0;
    ul = 1;
  }
  ux /= ul;
  uz /= ul;
  // v = u x d
  const vx = uy * dz - uz * dy;
  const vy = uz * dx - ux * dz;
  const vz = ux * dy - uy * dx;
  const base = seed * 7.13 + bucket * 31.7;
  let amp = throwYd;
  for (let step = last >> 1; step >= 1; step >>= 1) {
    for (let i = step; i < last; i += step * 2) {
      const lo = (i - step) * 3;
      const hi = (i + step) * 3;
      const o = i * 3;
      const ha = riftKitArcHash(base + i * 1.37 + step * 0.71) * amp;
      // the vertical throw is gentler: arcs sprawl sideways more than up
      const hb = riftKitArcHash(base + i * 2.11 - step * 1.93) * amp * 0.6;
      out[o] = (out[lo] + out[hi]) * 0.5 + ux * ha + vx * hb;
      out[o + 1] = (out[lo + 1] + out[hi + 1]) * 0.5 + uy * ha + vy * hb;
      out[o + 2] = (out[lo + 2] + out[hi + 2]) * 0.5 + uz * ha + vz * hb;
    }
    amp *= 0.5;
  }
  return out;
}

/** One forked branch: where on the parent arc it leaves, and where it ends. */
export interface RiftKitBranchPlan {
  /** Index into the parent arc's points the branch leaves from. */
  from: number;
  /** The branch tip (world). */
  tx: number;
  ty: number;
  tz: number;
}

/** A branch off a parent arc (`parent`, `points` long): it leaves from an
 *  interior point, runs `reach` yards out roughly along the parent and away
 *  from it, and droops a little (discharge falls toward the ground). */
export function riftKitBranchInto(
  out: RiftKitBranchPlan,
  parent: Float32Array,
  points: number,
  seed: number,
  bucket: number,
  reach: number,
): RiftKitBranchPlan {
  const last = points - 1;
  const r = (riftKitArcHash(seed * 3.3 + bucket * 5.9) + 1) * 0.5;
  const from = Math.max(1, Math.min(last - 2, 1 + Math.floor(r * (last - 2))));
  const o = from * 3;
  const n = (from + 1) * 3;
  let fx = parent[n] - parent[o];
  let fy = parent[n + 1] - parent[o + 1];
  let fz = parent[n + 2] - parent[o + 2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  const side = riftKitArcHash(seed * 9.1 - bucket * 2.7);
  const lift = riftKitArcHash(seed * 4.7 + bucket * 8.3);
  out.from = from;
  out.tx = parent[o] + (fx * 0.6 - fz * side) * reach;
  out.ty = parent[o + 1] + (fy * 0.6 + lift * 0.35 - 0.35) * reach;
  out.tz = parent[o + 2] + (fz * 0.6 + fx * side) * reach;
  return out;
}
