// The Masterless Strength's death cinematic through the camera, the pure
// half (the scene: final_death_core.ts; final_fx.ts feeds the points and
// publishes the shot through ../scripted_cinematic_core.ts, which the
// renderer lays over its chase camera). The owner's approved storyboard
// (2026-11-29, framings 1B 2A 3B 4A 5A-to-B 6A 7C), each shot built from the
// scene's own points this frame (the body's feet and facing, its Head and
// Chest sockets, the crystal, the breach), so it frames the body wherever it
// fell and at its drawn size:
//  1. the fall      a low hero angle off its left shoulder, looking up at it
//                   as it drops to its knee, a slow push in;
//  2. the veins     high over the Anvil on a diagonal, the whole platform
//                   and the body at its heart, a slow orbit and settle;
//  3. the face      a medium close-up: face, crown and the chest gem, from a
//                   breath under the eyes, a slow push;
//  4. the cooling   three-quarters on, the whole kneeling body, a slow arc;
//  5. the heart     the body whole with the crystal torn out over its head,
//                   then the camera swings low round it (never through it)
//                   to the breach's far side and tilts up at the cracking
//                   vault;
//  6. the call      from the far side of the breach, low: the husk whole at
//                   the foot of the frame, tilting after the crystal as it
//                   shoots through the gap;
//  7. the last ray  across the shaft of sky light now falling through the
//                   breach onto the grey husk;
//  8. the ember     close on the hollow chest where the heart was: one last
//                   ember flickers, flares and dies;
//  9. the rise      an eased pull-back and climb off its shoulder (from the
//                   exit's side; the room keeps the exit shut while the scene
//                   plays anyway), the husk alone under the light in the vast
//                   room, its crown's shard falling; it climbs on under a
//                   fade to black, cuts to the chase camera under the black
//                   (turned to look past the viewer at the husk, clear of the
//                   body) and fades back in on it.
// Hard cuts between shots, as a film cuts; every move is eased. The breach
// shots and the ray swing clear of the Heart's roots (`breachClear`,
// `rayHeading`). No camera ever leaves the chasm's open air
// (`DEATH_CAMERA_AIR`). Reduced motion holds every shot still (no push, no
// arc, no crane), the cuts and the framing unchanged.
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import {
  DEATH_EMBER_SHOT,
  DEATH_END,
  DEATH_FACE,
  DEATH_FADE,
  DEATH_LAUNCH,
  DEATH_RETURN,
  DEATH_RISE,
  DEATH_TEAR,
  DEATH_VEIN_FIRST,
  DEATH_VOICE,
} from './final_death_core';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export type DeathShot =
  | 'fall'
  | 'veins'
  | 'face'
  | 'cooling'
  | 'heart'
  | 'call'
  | 'ray'
  | 'ember'
  | 'rise';

/** The shots and where each starts (seconds after the fall). */
export const DEATH_SHOTS: readonly { shot: DeathShot; at: number }[] = [
  { shot: 'fall', at: 0 },
  { shot: 'veins', at: DEATH_VEIN_FIRST - 0.35 },
  { shot: 'face', at: DEATH_FACE },
  { shot: 'cooling', at: 11.4 },
  { shot: 'heart', at: DEATH_TEAR - 0.3 },
  { shot: 'call', at: DEATH_LAUNCH - 0.6 },
  { shot: 'ray', at: DEATH_RETURN },
  { shot: 'ember', at: DEATH_EMBER_SHOT },
  { shot: 'rise', at: DEATH_RISE },
];

/** The bars come in over this as the scene opens (they go under the black). */
export const DEATH_BARS_IN = 0.6;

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

/** No camera stands further than this from the room's centre (yards,
 *  across the floor): over the platform (its rim at 60 yd), never out among
 *  the boulders and cliffs round the chasm's edge, wherever the body fell. */
export const DEATH_CAMERA_AIR = 58;

/** The framings, in the body's drawn heights (`S`) where they scale with it
 *  and in yards where they are the room's (the veins, the breach's far
 *  side). Angles are off the body's facing toward its left (radians); a pair
 *  is the move's two ends. */
export const DEATH_FRAMES = {
  fall: { angle: 0.43, push: [1.5, 1.25], up: 0.05, aim: [0.64, 0.53], fov: 52 },
  veins: { angle: 0.4, swing: 0.12, dist: 52, up: [45, 40], aim: 2, fov: 52 },
  face: { side: 0.14, push: [1.3, 1.14], under: 0.05, lift: 0.17, fov: 35 },
  cooling: { arc: [0.62, 0.26], dist: 1.8, up: 0.28, aim: 0.47, fov: 44 },
  heart: {
    a: { angle: 0.175, push: [1.8, 1.62], up: 0.14, lift: 3, fov: 52 },
    b: { side: -18, along: -46, up: 2, aimSide: -7.4, aimAlong: 46, aimUp: 44, fov: 66 },
    /** The swing from A to B (scene seconds). */
    swing: [17.0, 18.7],
  },
  call: {
    side: -14,
    along: -55,
    up: 1,
    aimAlong: 38,
    aimUp: [37, 50],
    fov: [60, 55],
    /** Seconds the call glides on from the heart's last framing (one
     *  continuous move across the two beats, never a jump cut). */
    glide: 1.1,
  },
  /** The last ray: across the shaft, low, the light falling on the husk. */
  ray: { across: 1.45, push: [2.0, 1.8], up: 0.3, aim: 0.6, fov: 58 },
  /** The hollow chest, close, where the last ember dies. */
  ember: { push: [0.95, 0.82], turn: 0.3, lift: 0.04, fov: 34 },
  /** The pull-back and rise: from the husk's shoulder up over the room,
   *  turning a little as it climbs (shares of the drawn height). */
  rise: {
    dist: [1.15, 2.9],
    up: [0.42, 3.0],
    aim: [0.5, 0.12],
    fov: [46, 54],
    swing: [0.35, 0],
  },
} as const;

/** The headings the breach shots may swing to (radians off their plan):
 *  the first clear of the Heart's roots wins (fixed, so the same death
 *  always frames the same way). */
export const DEATH_ROOT_SWINGS: readonly number[] = [
  0, -0.2, 0.2, -0.4, 0.4, -0.6, 0.6, -0.8, 0.8, -1.0, 1.0, -1.2, 1.2, -1.4, 1.4,
];
/** A root's drawn radius (yards), the husk's half-width (a share of its
 *  height) and the margin kept between their silhouettes (radians). */
const ROOT_R = 13;
const HUSK_HALF = 0.3;
const ROOT_MARGIN = 0.08;
/** The ray keeps this far (radians) off the body's front. */
const RAY_FRONT = 1.2;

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
  const f = c.facing;
  const F = c.foot;
  const S = Math.max(8, c.height);
  // The breach's heading off the body (the call and the heart's far side).
  const br = Math.atan2(c.rent.x - F.x, c.rent.z - F.z);
  switch (shot) {
    case 'fall': {
      const k = DEATH_FRAMES.fall;
      polar(out, F, f + k.angle, lerp(k.push[0], k.push[1], m) * S, k.up * S);
      // Standing as it opens, the aim settles down with the body onto its knee
      // (its crown never leaves the frame).
      const sink = c.calm ? 1 : smooth(t / 0.9);
      aim(out, F.x, F.y + lerp(k.aim[0], k.aim[1], sink) * S, F.z, k.fov);
      break;
    }
    case 'veins': {
      const k = DEATH_FRAMES.veins;
      const a = f + k.angle + lerp(-k.swing, k.swing, m);
      polar(out, F, a, k.dist, lerp(k.up[0], k.up[1], m));
      // A little past the body, so the platform beyond fills the frame.
      aim(out, F.x - Math.sin(f) * 4, F.y + k.aim, F.z - Math.cos(f) * 4, k.fov);
      break;
    }
    case 'face': {
      const k = DEATH_FRAMES.face;
      const d = lerp(k.push[0], k.push[1], m) * S;
      const H = c.head;
      out.px = H.x + Math.sin(f) * d + Math.cos(f) * k.side * S;
      out.py = H.y - k.under * S;
      out.pz = H.z + Math.cos(f) * d - Math.sin(f) * k.side * S;
      aim(
        out,
        (H.x + c.chest.x) / 2,
        (H.y + c.chest.y) / 2 + k.lift * S,
        (H.z + c.chest.z) / 2,
        k.fov,
      );
      break;
    }
    case 'cooling': {
      const k = DEATH_FRAMES.cooling;
      polar(out, F, f + lerp(k.arc[0], k.arc[1], m), k.dist * S, k.up * S);
      aim(out, F.x, F.y + k.aim * S, F.z, k.fov);
      break;
    }
    case 'heart': {
      const k = DEATH_FRAMES.heart;
      const C = c.crystal;
      // A: the body whole, the crystal over its head (a slow push).
      const pa = c.calm
        ? 0.5
        : smooth((t - (DEATH_TEAR - 0.3)) / (k.swing[0] - (DEATH_TEAR - 0.3)));
      const aA = f + k.a.angle;
      const dA = lerp(k.a.push[0], k.a.push[1], pa) * S;
      const yA = k.a.up * S;
      const tAx = (F.x + C.x) / 2;
      const tAy = F.y + (C.y - F.y) / 2 + k.a.lift;
      const tAz = (F.z + C.z) / 2;
      // B: low on the breach's far side, the vault cracking overhead.
      const bc = breachClear(c, br);
      heartFar(_far, F, bc);
      const aB = Math.atan2(_far.px - F.x, _far.pz - F.z);
      const dB = Math.hypot(_far.px - F.x, _far.pz - F.z);
      // The swing round the body (the shorter way, never through it).
      const w = c.calm ? 0 : smooth((t - k.swing[0]) / (k.swing[1] - k.swing[0]));
      polar(out, F, aA + angleDelta(aA, aB) * w, lerp(dA, dB, w), lerp(yA, k.b.up, w));
      aim(
        out,
        lerp(tAx, _far.tx, w),
        lerp(tAy, _far.ty, w),
        lerp(tAz, _far.tz, w),
        lerp(k.a.fov, k.b.fov, w),
      );
      break;
    }
    case 'call': {
      const k = DEATH_FRAMES.call;
      const bc = breachClear(c, br);
      const go = c.calm ? 0 : smooth((t - DEATH_LAUNCH) / 1.4);
      polar(out, F, bc + Math.atan2(k.side, k.along), Math.hypot(k.side, k.along), k.up);
      aim(
        out,
        F.x + Math.cos(bc) * k.side + Math.sin(bc) * k.aimAlong,
        F.y + lerp(k.aimUp[0], k.aimUp[1], go),
        F.z - Math.sin(bc) * k.side + Math.cos(bc) * k.aimAlong,
        lerp(k.fov[0], k.fov[1], go),
      );
      // It opens where the heart's swing left the lens and glides on.
      const g = c.calm ? 1 : smooth(since / k.glide);
      if (g < 1) {
        heartFar(_far, F, bc);
        out.px = lerp(_far.px, out.px, g);
        out.py = lerp(_far.py, out.py, g);
        out.pz = lerp(_far.pz, out.pz, g);
        out.tx = lerp(_far.tx, out.tx, g);
        out.ty = lerp(_far.ty, out.ty, g);
        out.tz = lerp(_far.tz, out.tz, g);
        out.fov = lerp(_far.fov, out.fov, g);
      }
      break;
    }
    case 'ray': {
      // Across the shaft (it falls from the breach onto the husk in the
      // frame's plane), low, the light pouring down onto the grey stone.
      const k = DEATH_FRAMES.ray;
      const a = rayHeading(c, br, S);
      polar(out, F, a, lerp(k.push[0], k.push[1], m) * S, k.up * S);
      aim(out, c.chest.x, F.y + k.aim * S, c.chest.z, k.fov);
      break;
    }
    case 'ember': {
      // Close on the hollow chest (the rig's own Chest socket), from in front
      // and turned away from the breach (out of the shaft's haze), the last
      // ember in the middle of the frame.
      const k = DEATH_FRAMES.ember;
      const H = c.chest;
      const away = angleDelta(br, f) >= 0 ? 1 : -1;
      polar(out, H, f + away * k.turn, lerp(k.push[0], k.push[1], m) * S, k.lift * S);
      aim(out, H.x, H.y, H.z, k.fov);
      break;
    }
    case 'rise': {
      // Pulled back and up off its shoulder (from the exit's side, the way
      // out always behind the lens), turning as it climbs, until the husk
      // kneels alone under the light in the vast dark room. It keeps
      // climbing under the fade to black.
      const k = DEATH_FRAMES.rise;
      const r = c.calm ? 0.5 : smooth((t - DEATH_RISE) / (DEATH_FADE.cut - DEATH_RISE));
      const dx = c.portal.x - F.x;
      const dz = c.portal.z - F.z;
      const toward = dx * dx + dz * dz > 1 ? Math.atan2(dx, dz) : f + Math.PI;
      // Always on the exit's side (within `swing` of it), turning back toward
      // it as it climbs: the way out stays behind and under the lens.
      const a = toward + lerp(k.swing[0], k.swing[1], r);
      polar(out, F, a, lerp(k.dist[0], k.dist[1], r) * S, lerp(k.up[0], k.up[1], r) * S);
      aim(
        out,
        lerp(c.chest.x, F.x, r),
        F.y + lerp(k.aim[0], k.aim[1], r) * S,
        lerp(c.chest.z, F.z, r),
        lerp(k.fov[0], k.fov[1], r),
      );
      break;
    }
  }
  inAir(out, c.center);
  out.bars = deathBars(t);
  out.weight = deathBlend(t);
  return out;
}

/** The camera `d` yards from `o` across the floor at heading `a`, `up` over it. */
function polar(out: DeathCameraShot, o: P3, a: number, d: number, up: number): void {
  out.px = o.x + Math.sin(a) * d;
  out.py = o.y + up;
  out.pz = o.z + Math.cos(a) * d;
}

function aim(out: DeathCameraShot, x: number, y: number, z: number, fov: number): void {
  out.tx = x;
  out.ty = y;
  out.tz = z;
  out.fov = fov;
}

/** The heart's far framing (its B: low on the breach's far side, the vault
 *  overhead), the call's opening. */
function heartFar(out: DeathCameraShot, F: P3, br: number): DeathCameraShot {
  const k = DEATH_FRAMES.heart.b;
  polar(out, F, br + Math.atan2(k.side, k.along), Math.hypot(k.side, k.along), k.up);
  aim(
    out,
    F.x + Math.cos(br) * k.aimSide + Math.sin(br) * k.aimAlong,
    F.y + k.aimUp,
    F.z - Math.sin(br) * k.aimSide + Math.cos(br) * k.aimAlong,
    k.fov,
  );
  return out;
}

const _far: DeathCameraShot = {
  px: 0,
  py: 0,
  pz: 0,
  tx: 0,
  ty: 0,
  tz: 0,
  fov: 50,
  weight: 0,
  bars: 0,
};

/** The signed shortest turn from heading `a` to `b` (radians). */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Keep the camera inside the chasm's open air (pulled in toward the room's
 *  centre across the floor, its height kept). */
function inAir(out: DeathCameraShot, center: P3): void {
  const dx = out.px - center.x;
  const dz = out.pz - center.z;
  const r = Math.hypot(dx, dz);
  if (r <= DEATH_CAMERA_AIR) return;
  const k = DEATH_CAMERA_AIR / r;
  out.px = center.x + dx * k;
  out.pz = center.z + dz * k;
}

/** The letterbox at `t`: in as the scene opens, gone under the black (the
 *  fade back in is the player's own view). */
export function deathBars(t: number): number {
  if (t < 0 || t >= DEATH_FADE.cut) return 0;
  return smooth(t / DEATH_BARS_IN);
}

/** How far the shot replaces the chase camera at `t`: all of it at once
 *  (the scene opens on a cut), and none of it from the cut under the black
 *  (the scene fades back in on the chase camera, never a glide through the
 *  husk). */
export function deathBlend(t: number): number {
  if (t < 0 || t >= DEATH_FADE.cut) return 0;
  return 1;
}

/** The black over the screen at `t` (0 clear, 1 black): down over the
 *  rise's last second, held while the camera cuts, up on the chase camera. */
export function deathFade(t: number): number {
  const F = DEATH_FADE;
  if (t < F.out || t >= DEATH_END) return 0;
  if (t < F.black) return smooth((t - F.out) / (F.black - F.out));
  if (t < F.in) return 1;
  return 1 - smooth((t - F.in) / (DEATH_END - F.in));
}

/** The chase camera's yaw as the scene cuts back (null before the cut): set
 *  behind the viewer, looking past them at the husk, so the camera opens
 *  clear of the body however close they stood. */
export function deathReturnYaw(t: number, viewer: P3, foot: P3): number | null {
  if (t < DEATH_FADE.cut || t >= DEATH_END) return null;
  const dx = foot.x - viewer.x;
  const dz = foot.z - viewer.z;
  if (dx * dx + dz * dz < 1e-6) return null;
  return Math.atan2(dx, dz) + Math.PI;
}

/** The breach shots' heading (the breach's own, `br`), swung to the first of
 *  `DEATH_ROOT_SWINGS` whose far-side cameras keep every Heart root clear of
 *  the husk's silhouette (the best margin when none is wholly clear). */
export function breachClear(c: DeathCameraInput, br: number): number {
  const roots = c.backdrop;
  if (!roots || roots.length === 0) return br;
  const S = Math.max(8, c.height);
  let best = br;
  let bestMargin = Number.NEGATIVE_INFINITY;
  for (const sw of DEATH_ROOT_SWINGS) {
    const h = br + sw;
    // Each far-side camera where it will really stand (pulled into the air).
    heartFar(_probe, c.foot, h);
    inAir(_probe, c.center);
    let margin = rootMargin(_probe.px, _probe.pz, c.foot, roots, S);
    const kc = DEATH_FRAMES.call;
    polar(_probe, c.foot, h + Math.atan2(kc.side, kc.along), Math.hypot(kc.side, kc.along), 0);
    inAir(_probe, c.center);
    margin = Math.min(margin, rootMargin(_probe.px, _probe.pz, c.foot, roots, S));
    if (margin >= 0) return h;
    if (margin > bestMargin) {
      bestMargin = margin;
      best = h;
    }
  }
  return best;
}

/** The ray's heading: across the shaft (a right angle off the breach),
 *  the side and swing whose camera keeps the roots off the husk. */
export function rayHeading(c: DeathCameraInput, br: number, S: number): number {
  const k = DEATH_FRAMES.ray;
  const roots = c.backdrop;
  let best = br + k.across;
  let bestMargin = Number.NEGATIVE_INFINITY;
  for (const side of [-1, 1]) {
    for (const sw of DEATH_ROOT_SWINGS) {
      const h = br + side * k.across + sw;
      // Never across the body's front (its own seal stands before it there).
      if (Math.abs(angleDelta(h, c.facing)) < RAY_FRONT) continue;
      if (!roots || roots.length === 0) return h;
      polar(_probe, c.foot, h, k.push[0] * S, 0);
      inAir(_probe, c.center);
      const margin = rootMargin(_probe.px, _probe.pz, c.foot, roots, S);
      if (margin >= 0) return h;
      if (margin > bestMargin) {
        bestMargin = margin;
        best = h;
      }
    }
  }
  return best;
}

/** The smallest gap (radians) across the floor between the husk's
 *  silhouette and any root's, seen from (`px`, `pz`); negative when a root
 *  stands beside or behind it (or in front of it). */
export function rootMargin(
  px: number,
  pz: number,
  foot: P3,
  roots: readonly P3[],
  S: number,
): number {
  const hx = foot.x - px;
  const hz = foot.z - pz;
  const hd = Math.hypot(hx, hz);
  const huskHalf = Math.atan((HUSK_HALF * S) / Math.max(1, hd));
  let worst = Number.POSITIVE_INFINITY;
  for (const r of roots) {
    const rx = r.x - px;
    const rz = r.z - pz;
    const rd = Math.hypot(rx, rz);
    const rootHalf = Math.atan(ROOT_R / Math.max(1, rd));
    const between = Math.abs(angleDelta(Math.atan2(hx, hz), Math.atan2(rx, rz)));
    worst = Math.min(worst, between - huskHalf - rootHalf - ROOT_MARGIN);
  }
  return worst;
}

const _probe: DeathCameraShot = {
  px: 0,
  py: 0,
  pz: 0,
  tx: 0,
  ty: 0,
  tz: 0,
  fov: 50,
  weight: 0,
  bars: 0,
};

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
