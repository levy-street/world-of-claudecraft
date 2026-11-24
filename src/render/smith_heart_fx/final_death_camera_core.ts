// The Masterless Strength's death cinematic through the camera, the pure
// half (the scene: final_death_core.ts; final_fx.ts feeds the points and
// publishes the shot through ../scripted_cinematic_core.ts, which the
// renderer lays over its chase camera). Each shot is a camera position and a
// look target built from the scene's own points this frame (the body's feet
// and facing, its head and chest, the crystal, the viewer, the exit portal),
// so it frames the body wherever the fight left it and whatever its size:
//  1. the fall      low and wide, in front of the body, a slow push in;
//  2. the veins     high over the Anvil, all four altars in frame, a slow
//                   turn as they go out one by one;
//  3. the face      on its eyes (the rig's head bone), from a little under
//                   them on a long lens, a slow push;
//  4. the cooling   three-quarters on, a slow arc round the cooling body;
//  5. the heart     low before the husk, looking up at the crystal, then
//                   tilting up as the vault over it splits open;
//  6. the call      from the south, craning up after the crystal on a
//                   tightening lens as it shoots through the gap;
//  7. the return    behind the viewer, the exit portal opening ahead, the
//                   husk whole or out of frame (final_death_return_core.ts),
//                   then the shot hands back to the chase camera.
// Hard cuts between shots, as a film cuts; the bars and the blend ease in
// and out at the ends. Reduced motion holds every shot still (no push, no
// arc), the cuts and the framing unchanged.
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import {
  DEATH_END,
  DEATH_FACE,
  DEATH_LAUNCH,
  DEATH_RETURN,
  DEATH_TEAR,
  DEATH_VEIN_FIRST,
  DEATH_VOICE,
} from './final_death_core';
import { DEATH_RENT } from './final_death_rent_core';
import { type DeathReturnShot, deathReturnShot } from './final_death_return_core';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export type DeathShot = 'fall' | 'veins' | 'face' | 'cooling' | 'heart' | 'call' | 'return';

/** The shots and where each starts (seconds after the fall). */
export const DEATH_SHOTS: readonly { shot: DeathShot; at: number }[] = [
  { shot: 'fall', at: 0 },
  { shot: 'veins', at: DEATH_VEIN_FIRST - 0.35 },
  { shot: 'face', at: DEATH_FACE },
  { shot: 'cooling', at: 11.4 },
  { shot: 'heart', at: DEATH_TEAR - 0.3 },
  { shot: 'call', at: DEATH_LAUNCH - 0.6 },
  { shot: 'return', at: DEATH_RETURN },
];

/** The scene's bars and blend: in over BARS_IN, out over the last HAND_BACK
 *  seconds (the shot glides back into the chase camera). */
export const DEATH_BARS_IN = 0.6;
export const DEATH_HAND_BACK = 1.6;

/** The shot playing at `t`, and seconds into it. */
export function deathShotAt(t: number): { shot: DeathShot; since: number; span: number } {
  let i = 0;
  for (let k = 0; k < DEATH_SHOTS.length; k++) if (t >= DEATH_SHOTS[k].at) i = k;
  const at = DEATH_SHOTS[i].at;
  const next = i + 1 < DEATH_SHOTS.length ? DEATH_SHOTS[i + 1].at : DEATH_END;
  _shot.shot = DEATH_SHOTS[i].shot;
  _shot.since = Math.max(0, t - at);
  _shot.span = next - at;
  return _shot;
}
const _shot: { shot: DeathShot; since: number; span: number } = {
  shot: 'fall',
  since: 0,
  span: 1,
};

interface P3 {
  x: number;
  y: number;
  z: number;
}

/** What the camera frames this frame (world yards). */
export interface DeathCameraInput {
  t: number;
  /** The body's feet and facing (radians; forward is (sin, cos)). */
  foot: P3;
  facing: number;
  /** Its eyes (the head bone's, kneel-aware) and its chest. */
  head: P3;
  chest: P3;
  /** Its drawn standing height (yards). */
  height: number;
  /** The vault that splits open over the crystal (final_death_rent_core.ts). */
  rent: P3;
  /** The crystal (its hover point before the tear). */
  crystal: P3;
  /** The room's centre on the floor. */
  center: P3;
  /** The viewer's own body, and the exit portal. */
  viewer: P3;
  portal: P3;
  /** The room's tall backdrop columns (the Heart's roots, world, on the
   *  floor): the last shot keeps them from standing behind the husk. */
  backdrop?: readonly P3[];
  /** Reduced motion: every shot held still. */
  calm: boolean;
}

export interface DeathCameraShot {
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
  fov: number;
  /** How far the shot replaces the chase camera (0 to 1). */
  weight: number;
  /** The letterbox (0 to 1). */
  bars: number;
}

function set(
  out: DeathCameraShot,
  px: number,
  py: number,
  pz: number,
  tx: number,
  ty: number,
  tz: number,
  fov: number,
): DeathCameraShot {
  out.px = px;
  out.py = py;
  out.pz = pz;
  out.tx = tx;
  out.ty = ty;
  out.tz = tz;
  out.fov = fov;
  return out;
}

/** The scene's camera at `t`: the shot, its lens, the blend and the bars. */
export function deathCamera(
  c: DeathCameraInput,
  out: DeathCameraShot = {
    px: 0,
    py: 0,
    pz: 0,
    tx: 0,
    ty: 0,
    tz: 0,
    fov: 50,
    weight: 0,
    bars: 0,
  },
): DeathCameraShot {
  const t = c.t;
  const { shot, since, span } = deathShotAt(t);
  // The shot's own move (held still under reduced motion).
  const m = c.calm ? 0.5 : smooth(since / span);
  const fx = Math.sin(c.facing);
  const fz = Math.cos(c.facing);
  // The body's left (cos f, -sin f).
  const lx = Math.cos(c.facing);
  const lz = -Math.sin(c.facing);
  const H = Math.max(3, c.head.y - c.foot.y);
  switch (shot) {
    case 'fall': {
      const d = lerp(H * 3.9, H * 3.1, m);
      set(
        out,
        c.foot.x + fx * d + lx * H * 1.6,
        c.foot.y + H * 0.35,
        c.foot.z + fz * d + lz * H * 1.6,
        c.foot.x,
        c.foot.y + H * 0.55,
        c.foot.z,
        48,
      );
      break;
    }
    case 'veins': {
      // High over the Anvil, from the side the body faces, turning slowly.
      const a0 = Math.atan2(fx, fz) + 0.35;
      const a = a0 + lerp(-0.18, 0.18, m);
      // Inside the chasm's open air (no rock within 88 yd of the centre),
      // high enough that the near altar and the far one are both in frame.
      const r = 80;
      set(
        out,
        c.center.x + Math.sin(a) * r,
        c.center.y + 80,
        c.center.z + Math.cos(a) * r,
        c.center.x - Math.sin(a) * 4,
        c.center.y,
        c.center.z - Math.cos(a) * 4,
        62,
      );
      break;
    }
    case 'face': {
      // On the eyes, from a little under them (the bowed head looks down at
      // the lens), on a long lens so the face fills the frame, not the crown.
      const S = Math.max(4, c.height);
      const d = lerp(S * 0.8, S * 0.66, m);
      set(
        out,
        c.head.x + fx * d + lx * S * 0.07,
        c.head.y - S * 0.11,
        c.head.z + fz * d + lz * S * 0.07,
        c.head.x,
        c.head.y + S * 0.025,
        c.head.z,
        26,
      );
      break;
    }
    case 'cooling': {
      // A little over it, looking down onto the cooling crust (the floor
      // behind it, never the far spires over its head), on a longer lens.
      const a = c.facing + lerp(0.95, 0.55, m);
      const d = H * 2.5;
      set(
        out,
        c.foot.x + Math.sin(a) * d,
        c.foot.y + H * 1.05,
        c.foot.z + Math.cos(a) * d,
        c.chest.x,
        lerp(c.chest.y, c.foot.y + H * 0.5, 0.5),
        c.chest.z,
        40,
      );
      break;
    }
    case 'heart': {
      const d = H * 2.3;
      // The vault splitting overhead draws the eye up (the crystal stays in
      // the lower frame, the gap and its shaft above it).
      const up = c.calm ? 0 : smooth((t - DEATH_RENT.crack) / 1.6);
      set(
        out,
        c.foot.x + fx * d - lx * H * 0.5,
        c.foot.y + H * 0.25,
        c.foot.z + fz * d - lz * H * 0.5,
        lerp(c.crystal.x, c.rent.x, 0.16 * up),
        lerp(c.crystal.y, c.rent.y, 0.16 * up),
        lerp(c.crystal.z, c.rent.z, 0.16 * up),
        lerp(46, 42, m) + 14 * up,
      );
      break;
    }
    case 'call': {
      // From the south of the body (north is +z) and low, looking up past
      // the crystal at the open gap; once it is called the camera cranes
      // after it on a tightening lens, so it stays big in the frame.
      const d = H * 2.6;
      const go = smooth((t - DEATH_LAUNCH) / 1.3);
      const crane = c.calm ? 0 : go;
      set(
        out,
        c.foot.x + lx * H * 0.5,
        c.foot.y + H * 0.3 + (c.crystal.y - c.foot.y) * 0.3 * crane,
        c.foot.z - d,
        lerp(c.crystal.x, c.rent.x, 0.35 * (1 - go)),
        lerp(c.crystal.y, c.rent.y, 0.35 * (1 - go)),
        lerp(c.crystal.z, c.rent.z, 0.35 * (1 - go)),
        lerp(58, 30, go),
      );
      break;
    }
    case 'return': {
      // Behind the viewer, the portal ahead, the husk whole or out of frame.
      // The kneeling mass sits a little ahead of its feet.
      _husk.x = c.foot.x + fx * c.height * 0.1;
      _husk.y = c.foot.y;
      _husk.z = c.foot.z + fz * c.height * 0.1;
      const r = deathReturnShot(
        c.viewer,
        c.portal,
        _husk,
        Math.max(4, c.height),
        m,
        _ret,
        c.backdrop,
      );
      set(out, r.px, r.py, r.pz, r.tx, r.ty, r.tz, r.fov);
      break;
    }
  }
  out.bars = deathBars(t);
  out.weight = deathBlend(t);
  return out;
}

const _husk = { x: 0, y: 0, z: 0 };
const _ret: DeathReturnShot = { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, fov: 50, pick: 0 };

/** The letterbox at `t`: in at the start, out over the hand-back. */
export function deathBars(t: number): number {
  if (t < 0 || t >= DEATH_END) return 0;
  return (
    smooth(t / DEATH_BARS_IN) * (1 - smooth((t - (DEATH_END - DEATH_HAND_BACK)) / DEATH_HAND_BACK))
  );
}

/** How far the shot replaces the chase camera at `t`: all of it at once
 *  (the scene opens on a cut), handed back over the last seconds. */
export function deathBlend(t: number): number {
  if (t < 0 || t >= DEATH_END) return 0;
  return 1 - smooth((t - (DEATH_END - DEATH_HAND_BACK)) / DEATH_HAND_BACK);
}

/** The subtitle at `t` (the line's catalog key, null none) and its fade:
 *  each line from its beat for its clip's length and a breath after. */
export function deathSubtitle(t: number): { key: string | null; alpha: number } {
  _sub.key = null;
  _sub.alpha = 0;
  for (const v of DEATH_VOICE) {
    const end = v.at + v.seconds + 0.4;
    if (t < v.at - 0.1 || t >= end) continue;
    _sub.key = `hudChrome.finalBoss.say.${v.moment}`;
    _sub.alpha = smooth((t - v.at + 0.1) / 0.3) * (1 - smooth((t - (end - 0.4)) / 0.4));
  }
  return _sub;
}
const _sub: { key: string | null; alpha: number } = { key: null, alpha: 0 };
