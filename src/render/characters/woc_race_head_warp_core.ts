// How a race's head wears the human head's pieces: the arithmetic (woc_race_head_warp.ts is
// the three.js half). Three-free and DOM-free, so a Vitest reads the same answers the
// renderer draws.
//
// An orc, a gnome or a goblin wears a sculpted face of its own (its race head type's own core
// file), and over it the HUMAN head's hairstyles and facial hair of its body fit (Type A on
// the male body, Type B on the female), each piece moved onto the race's head by one smooth
// map of the head bone's space: the race's measured face fit (woc_race_face_core.ts), so a
// hairstyle sits on the race's scalp and a beard follows its jaw. A helm or hood worn over a
// race's head goes through the same map (woc_race_armor_fit.ts). Morph targets (the beards'
// chin slider) are carried through the map, and normals by its Jacobian.
import { WOC_PIERCING_SITES, type WocPiercingSite } from './woc_head_catalog';
import { type WocRaceFaceMap, wocRaceFaceMapOf, wocRaceFacePoint } from './woc_race_face_core';

/** A place or a direction in the head bone's space (x across, y up, z forward). */
export type Vec3 = readonly [number, number, number];

/** The race head types: each a sculpted face of its own wearing a human head's pieces. */
export type WocDerivedHeadType = 'oa' | 'ob' | 'ga' | 'gb' | 'na' | 'nb';

export interface WocHeadWarp {
  /** The human head whose pieces it wears. */
  readonly source: 'a' | 'b';
  /** The x of that head's midline (Type B's face is a little off its bone). */
  readonly midline: number;
  /** The race's measured fit over that head. */
  readonly face: WocRaceFaceMap;
}

/** Where the features of a human head sit, in its head bone's space (measured off the
 *  shipped core files: tests/woc_race_head_warp.test.ts holds them to the files). */
export interface WocHeadLandmarks {
  readonly mid: number;
  /** The neck's rim, the chin, the mouth, the nose, the eyes, the brows and the crown. */
  readonly neckY: number;
  readonly chinY: number;
  readonly mouthY: number;
  readonly noseY: number;
  readonly eyeY: number;
  readonly browY: number;
  readonly crownY: number;
  /** The eyes' distance from the midline and the depth of their plane. */
  readonly eyeX: number;
  readonly eyeZ: number;
  /** The face's front, the back of the skull, the ears' height. */
  readonly front: number;
  readonly back: number;
  readonly earY: number;
  /** How far from the midline the mouth's corners are. */
  readonly cornerX: number;
}

export const WOC_HEAD_LANDMARKS: Readonly<Record<'a' | 'b', WocHeadLandmarks>> = {
  a: {
    mid: 0,
    neckY: -0.067,
    chinY: -0.006,
    mouthY: 0.018,
    noseY: 0.05,
    eyeY: 0.065,
    browY: 0.08,
    crownY: 0.153,
    eyeX: 0.024,
    eyeZ: 0.083,
    front: 0.116,
    back: -0.04,
    earY: 0.055,
    cornerX: 0.021,
  },
  b: {
    mid: 0.0115,
    neckY: -0.042,
    chinY: 0.012,
    mouthY: 0.037,
    noseY: 0.067,
    eyeY: 0.088,
    browY: 0.1,
    crownY: 0.18,
    eyeX: 0.0265,
    eyeZ: 0.071,
    front: 0.096,
    back: -0.05,
    earY: 0.08,
    cornerX: 0.028,
  },
};

/** Every race head type's map: its body fit's human head and its measured face fit. */
export const WOC_RACE_HEAD_WARPS: Readonly<Record<WocDerivedHeadType, WocHeadWarp>> = {
  oa: warpOf('oa', 'a'),
  ob: warpOf('ob', 'b'),
  ga: warpOf('ga', 'a'),
  gb: warpOf('gb', 'b'),
  na: warpOf('na', 'a'),
  nb: warpOf('nb', 'b'),
};

function warpOf(type: WocDerivedHeadType, source: 'a' | 'b'): WocHeadWarp {
  const face = wocRaceFaceMapOf(type);
  if (!face) throw new Error(`race head ${type} has no face fit (woc_race_face_fit.generated.ts)`);
  return { source, midline: WOC_HEAD_LANDMARKS[source].mid, face };
}

/** The warp a head type is drawn through, or null for a human head. */
export function wocHeadWarpOf(type: string): WocHeadWarp | null {
  return Object.hasOwn(WOC_RACE_HEAD_WARPS, type)
    ? WOC_RACE_HEAD_WARPS[type as WocDerivedHeadType]
    : null;
}

/** Where a point of a human head piece (the head bone's space) lands on the race's head. */
export function wocHeadWarpPoint(
  warp: WocHeadWarp,
  x: number,
  y: number,
  z: number,
  out: Float64Array,
): void {
  wocRaceFacePoint(warp.face, x, y, z, out);
}

/** A 4x4 column-major matrix applied to a point, into `out`. */
function apply(m: ArrayLike<number>, x: number, y: number, z: number, out: Float64Array): void {
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
}

/** A 4x4 column-major matrix's linear part applied to a direction, into `out`. */
function applyLinear(
  m: ArrayLike<number>,
  x: number,
  y: number,
  z: number,
  out: Float64Array,
): void {
  out[0] = m[0] * x + m[4] * y + m[8] * z;
  out[1] = m[1] * x + m[5] * y + m[9] * z;
  out[2] = m[2] * x + m[6] * y + m[10] * z;
}

/** One surface of a piece, in its own space, and what comes out of the warp. */
export interface WocHeadWarpSurface {
  readonly positions: ArrayLike<number>;
  readonly normals: ArrayLike<number> | null;
  /** Its morph targets, each a RELATIVE move per vertex. */
  readonly morphs: readonly ArrayLike<number>[];
  /** Its own space into the head bone's, and back. */
  readonly toHead: ArrayLike<number>;
  readonly fromHead: ArrayLike<number>;
}

export interface WocHeadWarped {
  readonly positions: Float32Array;
  readonly normals: Float32Array | null;
  readonly morphs: Float32Array[];
}

const EPS = 1e-4;

/**
 * One surface warped: its places through the map, each morph target as the difference the
 * map makes of it (where the moved place lands less where the place lands), and its normals
 * through the inverse transpose of the map's Jacobian (found by small steps), all back in
 * the surface's own space.
 */
export function wocHeadWarpSurface(warp: WocHeadWarp, surface: WocHeadWarpSurface): WocHeadWarped {
  const { positions, normals, morphs, toHead, fromHead } = surface;
  const count = Math.floor(positions.length / 3);
  const outPos = new Float32Array(count * 3);
  const outNrm = normals ? new Float32Array(count * 3) : null;
  const outMorphs = morphs.map(() => new Float32Array(count * 3));
  const p = new Float64Array(3);
  const w = new Float64Array(3);
  const q = new Float64Array(3);
  const back = new Float64Array(3);
  const ax = new Float64Array(3);
  const ay = new Float64Array(3);
  const az = new Float64Array(3);
  const n = new Float64Array(3);
  for (let v = 0; v < count; v++) {
    const i = v * 3;
    apply(toHead, positions[i], positions[i + 1], positions[i + 2], p);
    wocHeadWarpPoint(warp, p[0], p[1], p[2], w);
    apply(fromHead, w[0], w[1], w[2], back);
    outPos[i] = back[0];
    outPos[i + 1] = back[1];
    outPos[i + 2] = back[2];
    for (let t = 0; t < morphs.length; t++) {
      const morph = morphs[t];
      const dx = morph[i];
      const dy = morph[i + 1];
      const dz = morph[i + 2];
      if (dx === 0 && dy === 0 && dz === 0) continue;
      apply(toHead, positions[i] + dx, positions[i + 1] + dy, positions[i + 2] + dz, q);
      wocHeadWarpPoint(warp, q[0], q[1], q[2], q);
      applyLinear(fromHead, q[0] - w[0], q[1] - w[1], q[2] - w[2], q);
      const out = outMorphs[t];
      out[i] = q[0];
      out[i + 1] = q[1];
      out[i + 2] = q[2];
    }
    if (normals && outNrm) {
      // the Jacobian's columns in the head's space, by small steps
      wocHeadWarpPoint(warp, p[0] + EPS, p[1], p[2], ax);
      wocHeadWarpPoint(warp, p[0], p[1] + EPS, p[2], ay);
      wocHeadWarpPoint(warp, p[0], p[1], p[2] + EPS, az);
      const a0 = (ax[0] - w[0]) / EPS;
      const a1 = (ax[1] - w[1]) / EPS;
      const a2 = (ax[2] - w[2]) / EPS;
      const b0 = (ay[0] - w[0]) / EPS;
      const b1 = (ay[1] - w[1]) / EPS;
      const b2 = (ay[2] - w[2]) / EPS;
      const c0 = (az[0] - w[0]) / EPS;
      const c1 = (az[1] - w[1]) / EPS;
      const c2 = (az[2] - w[2]) / EPS;
      // the normal into the head's space (a rigid piece's own space is a scale and a turn
      // of it: its normals go through the linear part), then through J^-T: the cofactors
      applyLinear(toHead, normals[i], normals[i + 1], normals[i + 2], n);
      const tx =
        (b1 * c2 - b2 * c1) * n[0] + (c1 * a2 - c2 * a1) * n[1] + (a1 * b2 - a2 * b1) * n[2];
      const ty =
        (b2 * c0 - b0 * c2) * n[0] + (c2 * a0 - c0 * a2) * n[1] + (a2 * b0 - a0 * b2) * n[2];
      const tz =
        (b0 * c1 - b1 * c0) * n[0] + (c0 * a1 - c1 * a0) * n[1] + (a0 * b1 - a1 * b0) * n[2];
      // ...and back into the surface's own space the same way (its linear part's inverse
      // transpose is the toHead linear part's transpose over its scale: normalized after)
      const bx = toHead[0] * tx + toHead[1] * ty + toHead[2] * tz;
      const by = toHead[4] * tx + toHead[5] * ty + toHead[6] * tz;
      const bz = toHead[8] * tx + toHead[9] * ty + toHead[10] * tz;
      const len = Math.hypot(bx, by, bz) || 1;
      outNrm[i] = bx / len;
      outNrm[i + 1] = by / len;
      outNrm[i + 2] = bz / len;
    }
  }
  return { positions: outPos, normals: outNrm, morphs: outMorphs };
}

/** How much higher the race's crown stands than the human head's (in the head bone's space):
 *  what the race's head adds to the drawn height. */
export function wocHeadWarpCrownRise(warp: WocHeadWarp): number {
  return warp.face.crownRise;
}

const PIERCING_MARK = '_piercing_';

/** The piercing site a head piece draws, off its node's name (`WocHead_A_piercing_lobe_l`), or
 *  null for any other piece. */
export function wocHeadPiercingSiteOf(name: string): WocPiercingSite | null {
  const at = name.lastIndexOf(PIERCING_MARK);
  if (at < 0) return null;
  const site = name.slice(at + PIERCING_MARK.length);
  return (WOC_PIERCING_SITES as readonly string[]).includes(site)
    ? (site as WocPiercingSite)
    : null;
}

/** How far a piece moved onto a race's head is carried so its middle settles on `target`, both
 *  in the head bone's space: the target less the mean of the piece's places (`places`, xyz). A
 *  piercing is small and whole, so it settles on the race's own part (its fit's `piercings`)
 *  rather than wherever the map carried the human's. */
export function wocSettleMove(places: ArrayLike<number>, target: Vec3): [number, number, number] {
  const n = Math.floor(places.length / 3);
  if (n === 0) return [0, 0, 0];
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < n; i++) {
    x += places[i * 3];
    y += places[i * 3 + 1];
    z += places[i * 3 + 2];
  }
  return [target[0] - x / n, target[1] - y / n, target[2] - z / n];
}

/** What a face's shapes move one of its places by at their weights: the sum of `weights[k]`
 *  times shape k's move there (`move(k, out)`), the shapes `skip` names left out. How far a
 *  piercing riding that place follows the face's parts. */
export function wocShapeMoveAt(
  weights: ArrayLike<number>,
  move: (k: number, out: Float64Array) => void,
  skip: (k: number) => boolean,
): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  const d = new Float64Array(3);
  for (let k = 0; k < weights.length; k++) {
    const w = weights[k];
    if (!w || skip(k)) continue;
    move(k, d);
    out[0] += w * d[0];
    out[1] += w * d[1];
    out[2] += w * d[2];
  }
  return out;
}
