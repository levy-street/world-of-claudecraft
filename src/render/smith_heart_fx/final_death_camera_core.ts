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
   *  floor): the breach shots and the ray keep them off the husk. */
  backdrop?: readonly P3[];
  /** What must never read in a frame though the room may draw it: the exit
   *  and the way back (shut while the scene plays anyway), the bridge's lit
   *  gate, the heat quarter's lava fall (a lit doorway at a glance). */
  avoid?: readonly P3[];
  /** What the breach shots, looking up from low across the room, keep
   *  furthest from their frame (heartBreachAvoid): the heat quarter's lava
   *  and red glare, the bridge's gate. */
  breachAvoid?: readonly P3[];
  /** The altars' places (heartAltarSpots): a low camera never stands in an
   *  altar's statue or its ice. */
  altars?: readonly P3[];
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
/** A camera this high (yards over the floor) clears the rim's boulders and
 *  cliffs, so it may stand out to `DEATH_CAMERA_AIR_HIGH` (the final wide
 *  over a body fallen toward the rim). */
export const DEATH_HIGH_Y = 30;
export const DEATH_CAMERA_AIR_HIGH = 86;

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
    b: { side: -17, along: -35, up: 6, aimSide: 0, aimAlong: 0, aimUp: 22, fov: 72 },
    /** The swing from A to B (scene seconds). */
    swing: [17.0, 18.7],
  },
  call: {
    side: -14,
    along: -29,
    up: 4,
    aimSide: 0,
    aimAlong: 0,
    aimUp: [20, 30],
    fov: [72, 68],
    /** Seconds the call glides on from the heart's last framing (one
     *  continuous move across the two beats, never a jump cut). */
    glide: 1.1,
  },
  /** The last ray: across the shaft, low, the light falling on the husk. */
  ray: { across: 1.45, push: [2.0, 1.9], up: 0.25, aim: 0.5, fov: 40 },
  /** The hollow chest and the lower face, a tight medium shot. */
  ember: { push: [1.3, 1.18], turn: 0.32, lift: 0.1, aimUp: 0.09, fov: 30 },
  /** The pull-back and rise into the final wide: from the husk's shoulder
   *  (shares of the drawn height), over `travel` seconds, to the wide (in
   *  the room's yards) that holds until the fade. */
  rise: {
    travel: 2.1,
    start: { dist: 1.15, up: 0.42, aim: 0.5, fov: 46, swing: 0.75 },
    end: { dist: 54, up: 44, aim: 8, fov: 62 },
  },
} as const;

/** The headings the breach shots may swing to (radians off their plan):
 *  the first clear of the Heart's roots wins (fixed, so the same death
 *  always frames the same way). */
export const DEATH_ROOT_SWINGS: readonly number[] = (() => {
  const out = [0];
  for (let k = 1; k <= 24; k++) out.push(-0.1 * k, 0.1 * k);
  return out;
})();
/** A root's drawn radius (yards), the husk's half-width (a share of its
 *  height) and the margin kept between their silhouettes (radians). */
const ROOT_R = 12;
const HUSK_HALF = 0.3;
const ROOT_MARGIN = 0.08;
/** A doorway look-alike's drawn half-width (yards) and the margin it keeps
 *  outside the frame's sides (radians). */
const AVOID_R = 7;
const AVOID_MARGIN = 0.04;
/** How far (yards) the low ray keeps off an altar's place (its statue and
 *  its ice stand tall over the floor). */
const ALTAR_R = 12;
/** The heart's black hollow at the room's centre (its drawn radius, yards). */
const HOLE_R = 12;
/** A body fallen off the centre: the wide stands nearly opposite the hollow
 *  (the share of the body's distance off the centre the hollow lies beyond
 *  it), on a longer lens so the husk, not the hollow, holds the frame. */
const WIDE_HOLE_BEHIND = 0.75;
const WIDE_OFF_FOV = 52;

/** The final wide's lens: its own over the centre, a longer one for a body
 *  fallen off it (the hollow beyond it kept small). */
function wideFov(c: DeathCameraInput): number {
  const off = Math.hypot(c.foot.x - c.center.x, c.foot.z - c.center.z);
  return off < HOLE_R ? DEATH_FRAMES.rise.end.fov : WIDE_OFF_FOV;
}
/** The ray keeps this far (radians) off the breach's own heading: never
 *  standing under the shaft, looking up through its haze. */
const RAY_UNDER = 0.8;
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
      const bf = breachFrame(c, br);
      heartFar(_far, F, bf.h, bf.reach);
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
      const bf = breachFrame(c, br);
      const bc = bf.h;
      const reach = bf.reach;
      const go = c.calm ? 0 : smooth((t - DEATH_LAUNCH) / 1.4);
      callAt(out, F, bc, reach);
      aim(
        out,
        F.x + Math.cos(bc) * k.aimSide + Math.sin(bc) * k.aimAlong,
        F.y + lerp(k.aimUp[0], k.aimUp[1], go),
        F.z - Math.sin(bc) * k.aimSide + Math.cos(bc) * k.aimAlong,
        lerp(k.fov[0], k.fov[1], go),
      );
      // It opens where the heart's swing left the lens and glides on.
      const g = c.calm ? 1 : smooth(since / k.glide);
      if (g < 1) {
        heartFar(_far, F, bc, reach);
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
      const rf = rayFrame(c, br, S);
      polar(out, F, rf.h, lerp(k.push[0], k.push[1], m) * S * rf.reach, k.up * S);
      aim(out, c.chest.x, F.y + k.aim * S, c.chest.z, k.fov);
      break;
    }
    case 'ember': {
      // A tight medium shot of the hollow chest (the rig's own Chest socket)
      // and the lower face over it, turned out of the breach's light: the
      // last ember the brightest thing in the frame.
      const k = DEATH_FRAMES.ember;
      const H = c.chest;
      const turn = emberSide(c, br, S);
      polar(out, H, f + turn, lerp(k.push[0], k.push[1], m) * S, k.lift * S);
      aim(out, H.x, H.y + k.aimUp * S, H.z, k.fov);
      break;
    }
    case 'rise': {
      // Pulled back and up off its shoulder into the final wide: from across
      // the room from the breach, its light falling toward the lens onto the
      // husk alone at the heart of the dark platform, the dead altars round
      // it. It arrives, holds, and the fade comes down over the hold.
      const k = DEATH_FRAMES.rise;
      const r = c.calm ? 1 : smooth((t - DEATH_RISE) / k.travel);
      const hold = c.calm
        ? 0
        : clamp01((t - DEATH_RISE - k.travel) / (DEATH_FADE.cut - DEATH_RISE - k.travel));
      const hw = wideHeading(c, br, S);
      const a = hw + lerp(k.start.swing, 0, r);
      const dist = lerp(k.start.dist * S, k.end.dist, r) * (1 - 0.03 * hold);
      polar(out, F, a, dist, lerp(k.start.up * S, k.end.up, r));
      aim(
        out,
        lerp(c.chest.x, F.x, r),
        F.y + lerp(k.start.aim * S, k.end.aim, r),
        lerp(c.chest.z, F.z, r),
        lerp(k.start.fov, wideFov(c), r),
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
function heartFar(out: DeathCameraShot, F: P3, br: number, reach = 1): DeathCameraShot {
  const k = DEATH_FRAMES.heart.b;
  polar(out, F, br + Math.atan2(k.side, k.along), Math.hypot(k.side, k.along) * reach, k.up);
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
  // High over the chasm (the final wide) it clears the boulders and cliffs
  // round the rim: it may stand further out.
  const air = out.py >= DEATH_HIGH_Y ? DEATH_CAMERA_AIR_HIGH : DEATH_CAMERA_AIR;
  if (r <= air) return;
  const k = air / r;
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
export function deathReturnYaw(t: number, viewer: P3, foot: P3, center?: P3): number | null {
  if (t < DEATH_FADE.cut || t >= DEATH_END) return null;
  const dx = foot.x - viewer.x;
  const dz = foot.z - viewer.z;
  if (dx * dx + dz * dz < 1e-6) return null;
  // Behind the viewer and a little to one side, so the husk sits off the
  // frame's middle at mid distance, the room open beside it.
  // The chase camera sits at the viewer minus its yaw's heading (the yaw
  // is where it looks): looking toward the husk puts it behind the viewer.
  const to = Math.atan2(dx, dz);
  if (!center || Math.hypot(foot.x - center.x, foot.z - center.z) < HOLE_R)
    return to + DEATH_RETURN_SIDE;
  // A body fallen off the centre: the side that keeps the heart's hollow
  // furthest off the view (never looking across it at the husk).
  const hole = Math.atan2(center.x - viewer.x, center.z - viewer.z);
  let best = to + DEATH_RETURN_SIDE;
  let bestOff = -1;
  for (const side of DEATH_RETURN_SIDES) {
    const off = Math.abs(angleDelta(to + side, hole));
    if (off > bestOff + 1e-6) {
      bestOff = off;
      best = to + side;
    }
  }
  return best;
}

/** How far (radians) the chase camera swings off straight behind the viewer
 *  as the scene cuts back. */
export const DEATH_RETURN_SIDE = 0.5;
/** The sides the hand-back may take (radians off looking straight at the
 *  husk): the husk stays in the chase view, off its middle. */
export const DEATH_RETURN_SIDES: readonly number[] = [0.5, -0.5, 0.75, -0.75];

/** The breach shots' heading (the breach's own, `br`), swung to the first of
 *  `DEATH_ROOT_SWINGS` (and, failing all, pulled in to `DEATH_BREACH_REACH`)
 *  whose far-side cameras keep every Heart root and every look-alike of a
 *  doorway (`avoid`) clear of the frame round the husk (the best when none
 *  is wholly clear: roots first, then the rest). */
export function breachClear(c: DeathCameraInput, br: number): number {
  return breachFrame(c, br).h;
}

/** How far the breach shots may pull in toward the husk (shares of their
 *  planned distance) when no heading at full reach is clear. */
export const DEATH_BREACH_REACH: readonly number[] = [1, 0.9, 0.8, 0.7, 0.6, 0.5];

/** The breach shots' heading and reach (see `breachClear`). */
export function breachFrame(c: DeathCameraInput, br: number): { h: number; reach: number } {
  const S = Math.max(8, c.height);
  let best = { h: br, reach: 1 };
  let bestRoots = Number.NEGATIVE_INFINITY;
  // The fullest reach that keeps the roots clear wins (a nearer lens crops
  // the husk): at it, a heading clear of the look-alikes too, else the one
  // that keeps them furthest out.
  for (const reach of DEATH_BREACH_REACH) {
    let rootsOnly = Number.NaN;
    let rootsOnlyAvoid = Number.NEGATIVE_INFINITY;
    for (const sw of DEATH_ROOT_SWINGS) {
      const h = br + sw;
      const sc = breachScore(c, h, reach, S);
      if (sc.roots >= 0 && sc.avoid >= 0) return set(h, reach);
      if (sc.roots >= 0 && sc.avoid > rootsOnlyAvoid) {
        rootsOnlyAvoid = sc.avoid;
        rootsOnly = h;
      }
      if (sc.roots > bestRoots) {
        bestRoots = sc.roots;
        best = { h, reach };
      }
    }
    if (!Number.isNaN(rootsOnly)) return set(rootsOnly, reach);
  }
  return set(best.h, best.reach);
}

function set(h: number, reach: number): { h: number; reach: number } {
  _breach.h = h;
  _breach.reach = reach;
  return _breach;
}

const _breach = { h: 0, reach: 1 };

/** The breach shots' clearance at heading `h` and `reach`: the heart's far
 *  framing and the call's, each where it will really stand. */
export function breachScore(
  c: DeathCameraInput,
  h: number,
  reach: number,
  S: number,
): { roots: number; avoid: number } {
  const kb = DEATH_FRAMES.heart.b;
  const kc = DEATH_FRAMES.call;
  heartFar(_probe, c.foot, h, reach);
  inAir(_probe, c.center);
  const a = frameClear(_probe, c, S, kb.fov);
  const aRoots = a.roots;
  const aAvoid = a.avoid;
  callAt(_probe, c.foot, h, reach);
  inAir(_probe, c.center);
  _probe.tx = c.foot.x + Math.cos(h) * kc.aimSide + Math.sin(h) * kc.aimAlong;
  _probe.tz = c.foot.z - Math.sin(h) * kc.aimSide + Math.cos(h) * kc.aimAlong;
  const b = frameClear(_probe, c, S, kc.fov[0]);
  _clear.roots = Math.min(aRoots, b.roots);
  _clear.avoid = Math.min(aAvoid, b.avoid);
  if (c.breachAvoid) {
    // Looking up across the room, these frame a far wall the exit's own
    // spot (shut while the scene plays) never does: only what is drawn.
    const look = Math.atan2(_probe.tx - _probe.px, _probe.tz - _probe.pz);
    const half = Math.atan(Math.tan(((kc.fov[0] / 2) * Math.PI) / 180) * (16 / 9));
    let avoid = Number.POSITIVE_INFINITY;
    for (const p of c.breachAvoid) avoid = Math.min(avoid, lookalikeGap(p, _probe, look, half));
    _clear.avoid = avoid;
  }
  return _clear;
}

/** The call's camera place at heading `h` and `reach`. */
function callAt(out: DeathCameraShot, F: P3, h: number, reach: number): void {
  const k = DEATH_FRAMES.call;
  polar(out, F, h + Math.atan2(k.side, k.along), Math.hypot(k.side, k.along) * reach, k.up);
}

/** The ray's heading: across the shaft (a right angle off the breach, either
 *  side), never across the body's front, clear of the roots and the
 *  doorway look-alikes. */
export function rayHeading(c: DeathCameraInput, br: number, S: number): number {
  return rayFrame(c, br, S).h;
}

/** How far the ray may pull in toward the husk (shares of its planned
 *  distance) when no heading at full reach keeps the roots and altars off. */
export const DEATH_RAY_REACH: readonly number[] = [1, 0.85, 0.7, 0.55];

/** The ray's heading and reach (see `rayHeading`): the fullest reach with a
 *  heading clear of the roots and altars wins; at it, the one clear of the
 *  look-alikes too, else the one keeping them furthest out. */
export function rayFrame(c: DeathCameraInput, br: number, S: number): { h: number; reach: number } {
  const k = DEATH_FRAMES.ray;
  const half = Math.atan(Math.tan(((k.fov / 2) * Math.PI) / 180) * (16 / 9));
  // Every candidate scored once: its roots (and altars), its doorway
  // look-alikes, and what is drawn behind it of the heat quarter.
  const cands: { h: number; reach: number; roots: number; avoid: number; heat: number }[] = [];
  for (const reach of DEATH_RAY_REACH)
    for (const side of [-1, 1])
      for (const sw of DEATH_ROOT_SWINGS) {
        const rel = side * k.across + sw;
        if (Math.abs(angleDelta(br + rel, c.facing)) < RAY_FRONT) continue;
        if (Math.abs(angleDelta(rel, 0)) < RAY_UNDER) continue;
        const h = br + rel;
        polar(_probe, c.foot, h, k.push[0] * S * reach, k.up * S);
        inAir(_probe, c.center);
        aim(_probe, c.chest.x, c.foot.y + k.aim * S, c.chest.z, k.fov);
        const sc = frameClear(_probe, c, S, k.fov);
        const look = Math.atan2(_probe.tx - _probe.px, _probe.tz - _probe.pz);
        let heat = Number.POSITIVE_INFINITY;
        for (const p of c.breachAvoid ?? [])
          heat = Math.min(heat, lookalikeGap(p, _probe, look, half));
        cands.push({
          h,
          reach,
          roots: Math.min(sc.roots, altarGap(_probe, c)),
          avoid: Math.min(sc.avoid, heat),
          heat,
        });
      }
  // Clear of everything; else a root no nearer the husk's side than its
  // margin allows, clear of everything else; else clean ground behind it
  // (ice or plain rock, never the heat quarter's lava, its fall or its
  // carved landmark; the exit is shut while the scene plays) with the
  // look-alikes as far out as it can; else the best root clearance.
  const tiers: ((x: (typeof cands)[number]) => boolean)[] = [
    (x) => x.roots >= 0 && x.avoid >= 0,
    (x) => x.roots >= RAY_ROOT_SOFT && x.avoid >= 0,
  ];
  for (const ok of tiers) {
    const hit = cands.find(ok);
    if (hit) return setRay(hit.h, hit.reach);
  }
  let pick: (typeof cands)[number] | null = null;
  for (const x of cands)
    if (x.roots >= RAY_ROOT_SOFT && x.heat >= 0 && (!pick || x.avoid > pick.avoid)) pick = x;
  if (!pick) for (const x of cands) if (!pick || x.roots > pick.roots) pick = x;
  return pick ? setRay(pick.h, pick.reach) : setRay(br + k.across, 1);
}

/** How far into a root's margin (radians, ROOT_MARGIN) the ray may stand
 *  for a clean ground behind the husk: its silhouette still clear. */
const RAY_ROOT_SOFT = -0.07;

const _ray = { h: 0, reach: 1 };
function setRay(h: number, reach: number): { h: number; reach: number } {
  _ray.h = h;
  _ray.reach = reach;
  return _ray;
}

/** The ember's turn off the facing (radians): the nearest three-quarter that
 *  keeps every doorway look-alike out of the frame, away from the breach's
 *  light first. */
export function emberSide(c: DeathCameraInput, br: number, S: number): number {
  const k = DEATH_FRAMES.ember;
  const away = angleDelta(br, c.facing) >= 0 ? 1 : -1;
  let best = away * k.turn;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const turn of EMBER_TURNS) {
    for (const side of [away, -away]) {
      const a = side * turn;
      polar(_probe, c.chest, c.facing + a, k.push[0] * S, k.lift * S);
      aim(_probe, c.chest.x, c.chest.y + k.aimUp * S, c.chest.z, k.fov);
      const s = frameClear(_probe, c, S, k.fov).avoid;
      if (s >= 0) return a;
      if (s > bestScore) {
        bestScore = s;
        best = a;
      }
    }
  }
  return best;
}

/** The ember's turn off the body's facing (radians): a near-front view, the
 *  hollow chest never hidden behind a hanging arm (a wider turn puts the
 *  kneeling forearm across it). The look-alikes it might face stand behind
 *  the husk, hidden by its own body, and are never drawn in the scene. */
const EMBER_TURNS: readonly number[] = [0.32];

/** The final wide's heading: opposite the breach (its light falls toward the
 *  lens, the far altars round the husk), swung clear of the roots. */
export function wideHeading(c: DeathCameraInput, br: number, S: number): number {
  const k = DEATH_FRAMES.rise;
  const off = Math.hypot(c.foot.x - c.center.x, c.foot.z - c.center.z);
  // Over the centre: opposite the breach. Off it: take 1's framing turned
  // to stand out past the body, the heart's hollow behind it.
  const base =
    off < HOLE_R ? br + Math.PI : Math.atan2(c.foot.x - c.center.x, c.foot.z - c.center.z);
  return pickHeading(c, base, DEATH_ROOT_SWINGS, (h) => {
    polar(_probe, c.foot, h, k.end.dist, k.end.up);
    inAir(_probe, c.center);
    aim(_probe, c.foot.x, c.foot.y + k.end.aim, c.foot.z, wideFov(c));
    const r = frameClear(_probe, c, S, wideFov(c));
    // The wide shows the whole platform: no framing keeps a doorway spot on
    // it out (the room keeps its exit shut anyway). A body fallen off the
    // centre keeps the heart's black hollow (the room's centre) beyond it,
    // small behind the husk and its column of light, never in the
    // foreground filling the frame beside it.
    const hd = Math.hypot(c.center.x - _probe.px, c.center.z - _probe.pz);
    const fd = Math.hypot(c.foot.x - _probe.px, c.foot.z - _probe.pz);
    const off = Math.hypot(c.foot.x - c.center.x, c.foot.z - c.center.z);
    r.avoid = off < HOLE_R ? 0 : (hd - fd) / off - WIDE_HOLE_BEHIND;
    // From this high the roots are the room's own walls round the platform,
    // never a column standing at the husk's side: they do not steer it.
    r.roots = 0;
    return r;
  });
}

/** The first heading off `base` (by `swings`) whose framing is clear of the
 *  roots and the doorway look-alikes; else the first clear of the roots
 *  with the best look-alike margin; else the best root margin. */
function pickHeading(
  c: DeathCameraInput,
  base: number,
  swings: readonly number[],
  score: (h: number) => { roots: number; avoid: number },
): number {
  let rootsOnly = Number.NaN;
  let rootsOnlyAvoid = Number.NEGATIVE_INFINITY;
  let best = base + (swings[0] ?? 0);
  let bestRoots = Number.NEGATIVE_INFINITY;
  for (const sw of swings) {
    const h = base + sw;
    const s = score(h);
    if (s.roots >= 0 && s.avoid >= 0) return h;
    if (s.roots >= 0 && s.avoid > rootsOnlyAvoid) {
      rootsOnlyAvoid = s.avoid;
      rootsOnly = h;
    }
    if (s.roots > bestRoots) {
      bestRoots = s.roots;
      best = h;
    }
  }
  return Number.isNaN(rootsOnly) ? best : rootsOnly;
}

/** How clear a framing (`s`: its camera and aim; `fov` its vertical lens) is
 *  across the floor: `roots`, the smallest gap (radians) between the husk's
 *  silhouette and a Heart root's (a root nearer the lens than the husk must
 *  be out of the frame altogether); `avoid`, the smallest angle by which a
 *  doorway look-alike (the exit, the way back, the bridge gate, a lava fall)
 *  stays outside the frame's sides. Negative is a fault. */
export function frameClear(
  s: DeathCameraShot,
  c: DeathCameraInput,
  S: number,
  fov: number,
): { roots: number; avoid: number } {
  const ax = s.tx - s.px;
  const az = s.tz - s.pz;
  const look =
    Math.hypot(ax, az) > 1e-3 ? Math.atan2(ax, az) : Math.atan2(c.foot.x - s.px, c.foot.z - s.pz);
  const half = Math.atan(Math.tan(((fov / 2) * Math.PI) / 180) * (16 / 9));
  _clear.roots = c.backdrop ? rootMargin(s.px, s.pz, c.foot, c.backdrop, S, half, look) : 1;
  // The boss's own exit (where the kill opens it) and the room's look-alikes.
  let avoid = lookalikeGap(c.portal, s, look, half);
  for (const p of c.avoid ?? []) avoid = Math.min(avoid, lookalikeGap(p, s, look, half));
  _clear.avoid = avoid;
  return _clear;
}

/** The smallest gap (radians) across the floor between the husk's
 *  silhouette and any root's, seen from (`px`, `pz`); negative when a root
 *  stands beside or behind it, or (nearer the lens than the husk) anywhere
 *  inside the frame (`half`, its half-width, about the heading `look`).
 *  `roots` samples each root along its leaning run (heartBackdrop). */
export function rootMargin(
  px: number,
  pz: number,
  foot: P3,
  roots: readonly P3[],
  S: number,
  half = 0,
  look = Number.NaN,
): number {
  const hx = foot.x - px;
  const hz = foot.z - pz;
  const hd = Math.hypot(hx, hz);
  const huskHalf = Math.atan((HUSK_HALF * S) / Math.max(1, hd));
  const toHusk = Math.atan2(hx, hz);
  const view = Number.isNaN(look) ? toHusk : look;
  let worst = Number.POSITIVE_INFINITY;
  for (const r of roots) {
    const rx = r.x - px;
    const rz = r.z - pz;
    const rd = Math.hypot(rx, rz);
    const rootHalf = Math.atan(ROOT_R / Math.max(1, rd));
    const dir = Math.atan2(rx, rz);
    const between = Math.abs(angleDelta(toHusk, dir));
    let m = between - huskHalf - rootHalf - ROOT_MARGIN;
    // A root nearer the lens than the husk stands across the frame: it
    // must be out of the frame altogether (or behind the lens).
    if (half > 0 && rd < hd) {
      const off = Math.abs(angleDelta(view, dir));
      if (off < Math.PI / 2) m = Math.min(m, off - half - rootHalf);
    }
    worst = Math.min(worst, m);
  }
  return worst;
}

/** How far a low camera stands off the nearest altar (a share of
 *  `ALTAR_R`; negative inside an altar's statue or its ice). */
function altarGap(s: DeathCameraShot, c: DeathCameraInput): number {
  let g = Number.POSITIVE_INFINITY;
  for (const a of c.altars ?? [])
    g = Math.min(g, (Math.hypot(s.px - a.x, s.pz - a.z) - ALTAR_R) / ALTAR_R);
  return g;
}

/** How far (radians) a look-alike at `p` stays outside the frame's sides. */
function lookalikeGap(p: P3, s: DeathCameraShot, look: number, half: number): number {
  const off = Math.abs(angleDelta(look, Math.atan2(p.x - s.px, p.z - s.pz)));
  const r = Math.atan(AVOID_R / Math.max(1, Math.hypot(p.x - s.px, p.z - s.pz)));
  return off - half - r - AVOID_MARGIN;
}

const _clear = { roots: 0, avoid: 0 };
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
