// The last shot of the Masterless Strength's death cinematic (the camera
// core's 'return'), the pure half: back with the raid, the viewer in the
// foreground and the exit portal opening ahead, the cooled husk a whole,
// readable silhouette or out of frame, never a crop across the lens. The
// camera is chosen from a fixed fan of places behind the viewer (straight
// back first, then swung to either side, then pulled further back), each
// scored for what it shows:
//  - never inside or against the husk (a clearance round its body);
//  - the husk never covering the viewer or the portal;
//  - the husk never cut by the frame's edge (whole in frame, or wholly out);
//  - the husk never filling the frame;
//  - the viewer and the portal comfortably inside the frame;
//  - no tall backdrop column (the Heart's four roots, rising into the sky)
//    standing right behind the husk's silhouette, so the husk reads clean
//    against the room's air;
// and the least swing wins. The fan and the scores are fixed, so the same
// scene always picks the same place (no frame-to-frame jump).
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import { SMITH_HEART_VEINS } from '../../sim/content/smith_heart_layout';
import { heartRootFrame } from '../smith_heart/heart_room_kit_plan_core';

interface P3 {
  x: number;
  y: number;
  z: number;
}

export interface DeathReturnShot {
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
  fov: number;
  /** The fan's pick (its index), for tests and captures. */
  pick: number;
}

/** The lens (vertical degrees) and the frame's aspect the scoring assumes
 *  (the letterboxed frame is wider than 16:9, so this is the safe side). */
export const RETURN_FOV = 50;
const ASPECT = 16 / 9;

/** The fan: swings off straight back (radians) and distances back (yards). */
export const RETURN_SWINGS: readonly number[] = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2];
export const RETURN_BACKS: readonly number[] = [11, 15, 20, 26, 32];
/** How high over the viewer the camera rides (yards): higher the further
 *  back, so a far shot looks down over the raid. */
export function returnRise(back: number): number {
  return 3 + back * 0.2;
}

/** A backdrop column's drawn radius (yards): the Heart's roots are thick
 *  shafts of painted stone rising out of their landmarks into the sky. */
export const RETURN_BACKDROP_R = 6;

/** The kneeling husk's top (a share of its standing height). */
export const HUSK_TOP = 0.8;
/** The letterbox keeps this share of the frame's height. */
const BARS_KEEP = 0.76;

/** The husk's drawn radius for the scoring, from its height (it kneels: a
 *  squat mass about as wide as it is tall). */
export function huskRadius(height: number): number {
  return Math.max(3, height * 0.36);
}

const wrap = (a: number) => {
  let v = a;
  while (v > Math.PI) v -= Math.PI * 2;
  while (v < -Math.PI) v += Math.PI * 2;
  return v;
};

/** The score of a camera at (cx, cy, cz) looking at (lx, ly, lz), the
 *  husk's middle on the floor at `foot`: lower is better, Infinity never. */
export function returnShotScore(
  cx: number,
  cy: number,
  cz: number,
  lx: number,
  ly: number,
  lz: number,
  viewer: P3,
  portal: P3,
  foot: P3,
  height: number,
  backdrop: readonly P3[] = NO_BACKDROP,
): number {
  const br = huskRadius(height);
  const dB = Math.hypot(foot.x - cx, foot.z - cz);
  // Clearance: never in or against the husk.
  if (dB < br + 4) return Number.POSITIVE_INFINITY;
  const look = Math.atan2(lx - cx, lz - cz);
  const half = Math.atan(Math.tan((RETURN_FOV * Math.PI) / 360) * ASPECT);
  const thB = Math.abs(wrap(Math.atan2(foot.x - cx, foot.z - cz) - look));
  const aB = Math.atan(br / dB);
  let score = 0;
  // Cut by the frame's edge (its side, or its top over the letterbox).
  if (thB - aB < half && thB + aB > half) score += 6;
  else if (thB - aB < half) {
    const vHalf = Math.atan(Math.tan((RETURN_FOV * Math.PI) / 360) * BARS_KEEP);
    const pitch = Math.atan2(ly - cy, Math.hypot(lx - cx, lz - cz));
    const top = Math.atan2(foot.y + height * HUSK_TOP - cy, dB);
    if (top - pitch > vHalf * 0.95) score += 6;
  }
  // Filling the frame.
  if (thB < half && aB > half * 0.4) score += 4;
  // Covering the viewer or the portal (the husk nearer than them).
  const thF = wrap(Math.atan2(foot.x - cx, foot.z - cz) - look);
  score += seenPenalty(cx, cz, look, half, viewer, dB, thF, aB);
  score += seenPenalty(cx, cz, look, half, portal, dB, thF, aB);
  // A tall column standing right behind the husk in frame (it reads as part
  // of the body's silhouette, a shape growing out of its head).
  if (thB - aB < half) score += backdropPenalty(cx, cz, look, backdrop, dB, thF, aB);
  return score;
}

const NO_BACKDROP: readonly P3[] = [];

/** The backdrop columns behind the husk's silhouette (beyond it, their
 *  bearing within its drawn width): 5 each. */
function backdropPenalty(
  cx: number,
  cz: number,
  look: number,
  backdrop: readonly P3[],
  dB: number,
  thF: number,
  aB: number,
): number {
  let s = 0;
  for (const p of backdrop) {
    const d = Math.hypot(p.x - cx, p.z - cz);
    if (d <= dB) continue;
    const thP = wrap(Math.atan2(p.x - cx, p.z - cz) - look);
    if (Math.abs(wrap(thF - thP)) < aB + Math.atan(RETURN_BACKDROP_R / d)) s += 5;
  }
  return s;
}

/** A point the shot must show: out of the frame's comfort, or behind the
 *  husk (`dB` its distance, `thF` its bearing off the look, `aB` its size). */
function seenPenalty(
  cx: number,
  cz: number,
  look: number,
  half: number,
  p: P3,
  dB: number,
  thF: number,
  aB: number,
): number {
  let s = 0;
  const thP = wrap(Math.atan2(p.x - cx, p.z - cz) - look);
  if (Math.abs(thP) > half * 0.82) s += 5;
  if (dB < Math.hypot(p.x - cx, p.z - cz) && Math.abs(wrap(thF - thP)) < aB + 0.06) s += 8;
  return s;
}

const _aim = { x: 0, z: 0 };
/** The look's height over the viewer's feet (yards). */
const LOOK_RISE = 2.4;

/** Where a camera at (cx, cz) looks: between its bearings to the viewer and
 *  to the portal (both held in frame), at the viewer's distance. */
export function aimBetween(
  cx: number,
  cz: number,
  viewer: P3,
  portal: P3,
  out: { x: number; z: number },
): { x: number; z: number } {
  const bv = Math.atan2(viewer.x - cx, viewer.z - cz);
  const bp = Math.atan2(portal.x - cx, portal.z - cz);
  // The portal a little favoured: it is what opens.
  const look = bv + wrap(bp - bv) * 0.58;
  const d = Math.max(8, Math.hypot(viewer.x - cx, viewer.z - cz));
  out.x = cx + Math.sin(look) * d;
  out.z = cz + Math.cos(look) * d;
  return out;
}

/** How high the camera at (cx, cy, cz) looks at the aim point: at the
 *  viewer's chest, tilted up just enough to hold a husk standing near them
 *  whole under the top bar, never so far the viewer's feet leave the frame. */
export function lookHeight(
  cx: number,
  cy: number,
  cz: number,
  aim: { x: number; z: number },
  viewer: P3,
  foot: P3,
  height: number,
): number {
  const dA = Math.max(1, Math.hypot(aim.x - cx, aim.z - cz));
  const vHalf = Math.atan(Math.tan((RETURN_FOV * Math.PI) / 360) * BARS_KEEP);
  let pitch = Math.atan2(viewer.y + LOOK_RISE - cy, dA);
  const dB = Math.max(1, Math.hypot(foot.x - cx, foot.z - cz));
  const top = Math.atan2(foot.y + height * HUSK_TOP - cy, dB);
  const feet = Math.atan2(viewer.y - cy, Math.max(1, Math.hypot(viewer.x - cx, viewer.z - cz)));
  pitch = Math.max(pitch, Math.min(top - vHalf * 0.85, feet + vHalf * 0.85));
  return cy + Math.tan(pitch) * dA;
}

/** The return shot: the viewer, the portal, the husk (`foot` the middle of
 *  its kneeling mass on the floor, `height` its drawn standing height), `m`
 *  the shot's slow move (0 to 1), and the tall backdrop columns (world, on
 *  the floor) the husk should never stand in front of. */
export function deathReturnShot(
  viewer: P3,
  portal: P3,
  foot: P3,
  height: number,
  m: number,
  out: DeathReturnShot,
  backdrop: readonly P3[] = NO_BACKDROP,
): DeathReturnShot {
  const dx = portal.x - viewer.x;
  const dz = portal.z - viewer.z;
  const l = Math.hypot(dx, dz) || 1;
  const base = Math.atan2(-dx / l, -dz / l);
  let best = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let k = 0;
  for (const back of RETURN_BACKS) {
    for (const swing of RETURN_SWINGS) {
      const a = base + swing;
      const cx = viewer.x + Math.sin(a) * back;
      const cz = viewer.z + Math.cos(a) * back;
      aimBetween(cx, cz, viewer, portal, _aim);
      const cy = viewer.y + returnRise(back);
      const s =
        returnShotScore(
          cx,
          cy,
          cz,
          _aim.x,
          lookHeight(cx, cy, cz, _aim, viewer, foot, height),
          _aim.z,
          viewer,
          portal,
          foot,
          height,
          backdrop,
        ) +
        Math.abs(swing) * 1.2 +
        (back - RETURN_BACKS[0]) * 0.12;
      if (s < bestScore) {
        bestScore = s;
        best = k;
      }
      k++;
    }
  }
  const back = RETURN_BACKS[Math.floor(best / RETURN_SWINGS.length)];
  const swing = RETURN_SWINGS[best % RETURN_SWINGS.length];
  const a = base + swing;
  // The slow move: a gentle push in and settle down.
  const d = back * (1.08 - 0.08 * m);
  out.px = viewer.x + Math.sin(a) * d;
  out.pz = viewer.z + Math.cos(a) * d;
  out.py = viewer.y + returnRise(back) * (1.04 - 0.04 * m);
  aimBetween(out.px, out.pz, viewer, portal, _aim);
  out.tx = _aim.x;
  out.ty = lookHeight(out.px, out.py, out.pz, _aim, viewer, foot, height);
  out.tz = _aim.z;
  out.fov = RETURN_FOV;
  out.pick = best;
  return out;
}

/** The Heart's four roots (instance-local, on the floor): the tall columns
 *  the last shot keeps out from behind the husk. */
const ROOTS = SMITH_HEART_VEINS.map((v) => heartRootFrame(v));

/** The room's backdrop columns in the world for the slot at (`ox`, `oz`),
 *  written into `out` (four points, reused). */
export function heartBackdrop(ox: number, oz: number, y: number, out: P3[]): P3[] {
  for (let i = 0; i < ROOTS.length; i++) {
    const p = out[i] ?? { x: 0, y: 0, z: 0 };
    p.x = ox + ROOTS[i].x;
    p.y = y;
    p.z = oz + ROOTS[i].z;
    out[i] = p;
  }
  out.length = ROOTS.length;
  return out;
}
