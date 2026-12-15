// The fishing line's shape: a slack line from the rod tip to the float, sagging
// most in the middle and a little more the longer it runs. Pure and three-free,
// so a test reads it directly; fishing_bobber.ts writes it into its line geometry.

/** Points along the line, the tip and the float included. */
export const FISHING_LINE_POINTS = 10;
/** Sag at the middle per yard of line. */
const SAG_PER_YARD = 0.06;

/** Write the line from (ax, ay, az) to (bx, by, bz) into `out`, three floats per point. */
export function fishingLineInto(
  out: Float32Array,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): void {
  const span = Math.hypot(bx - ax, by - ay, bz - az);
  const sag = span * SAG_PER_YARD;
  const last = FISHING_LINE_POINTS - 1;
  for (let i = 0; i <= last; i++) {
    const t = i / last;
    out[i * 3] = ax + (bx - ax) * t;
    out[i * 3 + 1] = ay + (by - ay) * t - sag * 4 * t * (1 - t);
    out[i * 3 + 2] = az + (bz - az) * t;
  }
}
