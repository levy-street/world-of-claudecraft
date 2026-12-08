// A human head's neck drawn in under a collar (woc_head_catalog.ts WOC_HEAD_NECK_TUCKED_MORPH):
// the shape every race face ships as WR_Neck_tucked, by the same rule
// (scripts/assets/woc_character/race_face_features.mjs raceNeckOf and raceNeckTuckMove; the
// numbers and both functions are pinned equal by tests/woc_head_neck_tuck.test.ts). The two
// human heads' shipped files carry no such shape, so woc_head_neck_tuck.ts makes it onto each
// one's base piece when its file is first prepared. A head rides its head bone rigidly while a
// collar hugs the body's neck, so the bottom of the head's own neck stood out through the back
// of a hood (the human woman's, in every hooded kit).
//
// Three-free: places in, moves out, both flat (x, y, z) in the head bone's space (y up, z
// forward, metres).

/** The tuck, in metres up the head bone and as fractions of the neck's half depth: the neck's
 *  middle and depth are read off the band `ringLow` to `ringHigh` above its lowest vertex; the
 *  back and sides draw `tuck` of the way in toward that middle, whole below `full` above the
 *  cut and none above `none`, whole behind `back` of the half depth ahead of the middle and
 *  none ahead of `front` (the throat and the chin stay). */
export const WOC_HEAD_NECK_TUCK = {
  ringLow: 0.01,
  ringHigh: 0.035,
  full: 0.03,
  none: 0.08,
  back: 0.1,
  front: 0.5,
  tuck: 0.3,
} as const;

/** Fewest vertices the band above the cut holds for the neck to be read off it. */
const MIN_RING = 8;

/** A head piece's neck: how low it is cut, and the middle and half depth (front to back) of the
 *  band just above the cut (where it is a whole ring; the cut itself slopes). */
export interface WocHeadNeck {
  readonly lowest: number;
  readonly z: number;
  readonly depth: number;
}

/** The neck of a head piece off its places, or null for a piece with no ring of neck above its
 *  lowest vertex (nothing to tuck). */
export function wocHeadNeckOf(places: ArrayLike<number>): WocHeadNeck | null {
  const n = Math.floor(places.length / 3);
  let lowest = Infinity;
  for (let i = 0; i < n; i++) lowest = Math.min(lowest, places[i * 3 + 1]);
  const { ringLow, ringHigh } = WOC_HEAD_NECK_TUCK;
  let ring = 0;
  let back = Infinity;
  let front = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = places[i * 3 + 1];
    if (!(y > lowest + ringLow && y < lowest + ringHigh)) continue;
    ring++;
    back = Math.min(back, places[i * 3 + 2]);
    front = Math.max(front, places[i * 3 + 2]);
  }
  if (ring < MIN_RING) return null;
  return { lowest, z: (back + front) / 2, depth: Math.max(0.01, (front - back) / 2) };
}

/** 0 below `a`, 1 above `b`, smooth between (`a` may be above `b`: then it falls). */
function ramp(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The tucked neck as a move per vertex (zero where it stays): the back and sides drawn in
 *  toward the neck's own middle (`mid` across: the face's middle), never up or down. */
export function wocHeadNeckTuckMoves(
  places: ArrayLike<number>,
  neck: WocHeadNeck,
  mid: number,
): Float32Array {
  const T = WOC_HEAD_NECK_TUCK;
  const n = Math.floor(places.length / 3);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = places[i * 3];
    const z = places[i * 3 + 2];
    const k =
      ramp(places[i * 3 + 1], neck.lowest + T.none, neck.lowest + T.full) *
      ramp(z - neck.z, T.front * neck.depth, T.back * neck.depth);
    if (!(k > 0)) continue;
    out[i * 3] = -(x - mid) * T.tuck * k;
    out[i * 3 + 2] = -(z - neck.z) * T.tuck * k;
  }
  return out;
}

/** The human head (its letter) whose base piece a node name is, or null for any other piece (a
 *  race face's base is its own sculpt, shipping the tuck already). */
export function wocHumanHeadBaseOf(name: string): 'a' | 'b' | null {
  const m = /^WocHead_([AB])_base$/.exec(name);
  return m ? (m[1].toLowerCase() as 'a' | 'b') : null;
}
