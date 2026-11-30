// The Masterless Strength's death cinematic (the owner's script of
// 2026-11-24): the counterpart of its arrival (final_arrival_core.ts), the
// pure half. final_death_fx.ts paints it; final_fx.ts runs its clock (the
// boss's death as IWorld shows it, or a dev replay cue) and lifts the heart
// crystal out of the chest by it; final_death_camera_core.ts frames it
// through the letterboxed camera (src/game/heart_death_cinematic.ts holds the
// player's input and takes the skip). The scene, in order:
//  1. the fall: the body drops to its knees on the Anvil (its Kneel clip is
//     its death clip, characters/smith_heart_boss_looks.ts), white-hot;
//  2. the veins: the four lights of the room go out one by one, fire, storm,
//     stone, frost (each altar flares a last time and dies);
//  3. the face: close on it as it speaks (the sim's two lines,
//     ../../sim/encounters/smith_heart/final_voice.ts DEATH_LINE_AT, timed to
//     their clips: DEATH_VOICE);
//  4. the cooling: its body cools like metal off the anvil, white-hot to red
//     to grey stone, cracking, shedding ash;
//  5. the heart: the white-gold crystal tears out of its chest, hangs over
//     the husk as if listening, then shoots up into the sky to the NORTH
//     (+z), as if something out there calls it;
//  6. the return: back to the raid, and the exit portal opens.
// The body stays, cooled and grey, for as long as the corpse stands.
// Presentation only: the sim decided the kill and wards the Heart through
// the scene (final_death_rite.ts DEATH_RITE_SECONDS). A raid that first sees
// the body already dead sees the cold husk and no scene.
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import type { SmithHeartVein } from '../../sim/content/smith_heart_layout';
import { HEART_ALTARS } from '../../sim/content/smith_heart_layout';
import type { FinalMoment } from '../../sim/encounters/smith_heart/final_voice';
import { ARRIVAL_VEINS } from './final_arrival_core';
import { FINAL_BODY_CLIP } from './final_body_core';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};
const easeOut = (v: number) => 1 - (1 - clamp01(v)) ** 3;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// ---- the beats (seconds after the body died) ---------------------------------------------

/** The knee strikes the floor (the Kneel clip's drop). */
export const DEATH_KNEE_STRIKE = 0.65;

/** The order the veins go out (the owner's: fire, storm, stone, frost). */
export const DEATH_OUT_ORDER: readonly SmithHeartVein[] = ['heat', 'breath', 'hammer', 'quench'];

/** When the first vein goes out, and the step to the next. */
export const DEATH_VEIN_FIRST = 2.5;
export const DEATH_VEIN_STEP = 0.7;
/** How long an altar's last flare takes to die. */
export const DEATH_VEIN_FADE = 0.55;

/** When vein `i` (DEATH_OUT_ORDER's index) goes out. */
export function deathVeinOutAt(i: number): number {
  return DEATH_VEIN_FIRST + i * DEATH_VEIN_STEP;
}

/** The last vein is dark. */
export const DEATH_DARK = deathVeinOutAt(DEATH_OUT_ORDER.length - 1) + DEATH_VEIN_FADE;

/** The lines over the scene: when each is said and how long its clip runs
 *  (public/audio/voice/heart_masterless_strength, measured off the published
 *  clips). The sim speaks them (final_voice.ts DEATH_LINE_AT, pinned equal by
 *  tests/smith_heart_death_cinematic.test.ts); the cinematic's subtitles ride
 *  the same beats. */
export const DEATH_VOICE: readonly { at: number; moment: FinalMoment; seconds: number }[] = [
  { at: 5.4, moment: 'death', seconds: 10.16 },
  { at: 16.1, moment: 'deathDoor', seconds: 5.69 },
];

/** The close-up of the face opens a breath before the first line. */
export const DEATH_FACE = 5.15;

/** The cooling: white-hot until `from`, cherry red by `red`, dead charcoal
 *  grey by `grey`. */
export const DEATH_COOL = { from: 9.2, red: 12.0, grey: 15.0 } as const;

/** The cracks splitting the cooling stone (a crack's light and a spall). */
export const DEATH_CRACKS: readonly number[] = [10.6, 11.9, 13.1, 14.2];

/** The last heat leaves it: a final puff of smoke off the cold husk. */
export const DEATH_LAST_SMOKE = DEATH_COOL.grey + 0.2;

/** The crystal tears out of the chest (with the second line). */
export const DEATH_TEAR = 16.0;
/** It has climbed over the husk and hangs, listening. */
export const DEATH_HOVER_AT = DEATH_TEAR + 0.8;
/** It shoots up into the sky to the north... */
export const DEATH_LAUNCH = 19.6;
/** ...and is gone into the sky (the sky's flare; the room's heart goes dark). */
export const DEATH_GONE = DEATH_LAUNCH + 1.5;
/** The last ray: the sky light through the breach falls on the husk. */
export const DEATH_RETURN = 21.3;
/** The close on the hollow chest, where one last ember glows and dies. */
export const DEATH_EMBER_SHOT = 22.8;
/** The ember's life: kindled, flickering, its last flare, out. */
export const DEATH_EMBER = { on: 23.0, flare: 24.15, out: 24.6 } as const;
/** The pull-back and rise over the husk alone in the vast room. */
export const DEATH_RISE = 24.8;
/** A shard of its crown cracks off, falls and strikes the floor (the only
 *  sound in the ending). */
export const DEATH_CROWN_CRACK = 26.0;
/** The fade to black, the cut under it to the chase camera, and the fade
 *  back in on the player's own view. */
export const DEATH_FADE = { out: 28.4, black: 29.4, cut: 29.6, in: 29.7 } as const;
/** The scene is over (faded back in on the chase camera; a later sight:
 *  the husk). */
export const DEATH_END = 30.5;

/** Kept for the readers of the old beat (the room's dark, the loot coffer):
 *  the moment the heart leaves the mountain. */
export const DEATH_IMPACT = DEATH_GONE;

/** The camera's thuds (shake amounts at the source, felt to `reach` yards). */
export const DEATH_SHAKES = {
  knee: { amount: 0.36, reach: 110 },
  vein: { amount: 0.16, reach: 160 },
  crack: { amount: 0.12, reach: 60 },
  tear: { amount: 0.7, reach: 140 },
  launch: { amount: 0.45, reach: 160 },
} as const;

/** Has the beat at `at` been crossed between the last frame's clock `prev`
 *  and this one's `t` (a moment fires once, and only for a scene seen
 *  crossing it, never for a late sight long past it)? */
export function deathBeatCrossed(prev: number, t: number, at: number): boolean {
  return prev >= 0 && prev < at && t >= at && t - at < 0.5;
}

// ---- the body -----------------------------------------------------------------------------

/** The kneel the anchors read (the heart's and the eyes' height): the body
 *  sinks onto its knee over the Kneel clip's drop. 0 standing, 1 kneeling. */
export function deathKneel(t: number): number {
  if (t < 0) return 0;
  const { kneelDrop, kneelDown } = FINAL_BODY_CLIP;
  return smooth((t - kneelDrop) / (kneelDown - kneelDrop));
}

export interface DeathTemperLook {
  /** The emissive's share of the model's own (past 1 white-hot, 0 dark). */
  glow: number;
  /** How far the emissive colour is pushed to white-gold (white-hot). */
  white: number;
  /** How red the cooling glow is (0 none, 1 deep forge red). */
  red: number;
  /** How far the stone has gone cold grey (0 the model's own colour, 1 ash
   *  grey). */
  grey: number;
}

/** The body's metal at `t`: white-hot as it falls, settling to a hot
 *  gold glow for the close-up (never a clipped white), then cooling like iron
 *  off the anvil: orange, cherry red, the light shrinking into the cracks and
 *  going out, dead charcoal stone with no glow at all. A replay gives the
 *  model back over its last second. */
export function deathTemper(
  t: number,
  replay: boolean,
  out: DeathTemperLook = { glow: 1, white: 0, red: 0, grey: 0 },
): DeathTemperLook {
  if (t < 0 || (replay && t >= DEATH_END)) {
    out.glow = 1;
    out.white = 0;
    out.red = 0;
    out.grey = 0;
    return out;
  }
  const C = DEATH_COOL;
  const heat = smooth(t / 1.2);
  // The close-up wants the face, not a blaze: the heat settles as it speaks.
  const settle = 1 - 0.55 * smooth((t - (DEATH_FACE - 1)) / 1.2);
  const toRed = smooth((t - C.from) / (C.red - C.from));
  const toGrey = smooth((t - C.red) / (C.grey - C.red));
  out.white = heat * (1 - toRed) * settle * settle;
  out.red = toRed;
  // The glow: up to white-hot, down through the red; the last of it shrinks
  // into the deepest cracks (a falling square) and is gone, exactly 0.
  const fade = (1 - toGrey) * (1 - toGrey);
  out.glow = lerp(1, 1.9, heat) * settle * (1 - 0.4 * toRed) * fade;
  out.grey = toGrey;
  // A replay's last second fills the model's own look back in.
  if (replay && t > DEATH_END - 1) {
    const k = smooth(t - (DEATH_END - 1));
    out.glow = lerp(out.glow, 1, k);
    out.white *= 1 - k;
    out.red *= 1 - k;
    out.grey *= 1 - k;
  }
  return out;
}

const _ash = { ash: 0, embers: 0 };

/** How much the cooling stone sheds at `t` (shares of the painter's rates:
 *  embers off the red, grey ash flakes after). Allocation-free (a shared
 *  record, read at once). */
export function deathAsh(t: number): { ash: number; embers: number } {
  const C = DEATH_COOL;
  _ash.embers =
    t < C.from ? 0 : smooth((t - C.from) / 1.2) * (1 - smooth((t - C.grey + 0.6) / 1.2));
  // Flakes off the darkening crust from the red on, thinning once it is cold.
  _ash.ash =
    t < C.red - 1.2
      ? 0
      : smooth((t - (C.red - 1.2)) / 1.5) * (1 - 0.7 * smooth((t - C.grey - 1) / 3));
  return _ash;
}

// ---- the heart crystal --------------------------------------------------------------------

/** The torn crystal's drawn scale over the kit's own (the heart kit's gem is
 *  about 6 yards at 1): big enough to read against the husk and the sky. */
export const DEATH_CRYSTAL_SCALE = 1.6;

/** How high over its chest the crystal hangs (yards). */
export const DEATH_HOVER_LIFT = 9;

/** Where it flies (instance-local offset from its hover point, yards): up
 *  into the sky and away to the north (+z), as if called. */
export const DEATH_FLIGHT = { up: 300, north: 240 } as const;

export interface DeathCrystalLook {
  /** Drawn at all (from the tear until it is gone into the sky). */
  shown: boolean;
  /** Share of the climb from the chest to its hover point (0 to 1). */
  lift: number;
  /** Share of the flight to the sky (0 hanging, 1 gone). */
  flight: number;
  /** Its drawn scale over the kit's own size. */
  scale: number;
  /** How fast it spins (radians a second). */
  spin: number;
  /** Its light (1 burning) and the white flare over it. */
  level: number;
  flare: number;
  /** The halo's size (yards) round it, 0 hidden. */
  halo: number;
}

/** The flight's share at `t` (0 at the launch, 1 gone): a hard pull that
 *  only gathers pace. */
export function deathFlight(t: number): number {
  const k = clamp01((t - DEATH_LAUNCH) / (DEATH_GONE - DEATH_LAUNCH));
  return k ** 2.2;
}

/** The crystal at `t` (seconds after the death). Before the tear it is the
 *  model's own gem, throbbing in the chest; torn out it climbs over the
 *  husk, hangs turning slowly with a heartbeat, then is pulled away. */
export function deathCrystal(
  t: number,
  out: DeathCrystalLook = {
    shown: false,
    lift: 0,
    flight: 0,
    scale: 1,
    spin: 0,
    level: 1,
    flare: 0,
    halo: 0,
  },
): DeathCrystalLook {
  out.shown = t >= DEATH_TEAR && t < DEATH_GONE;
  out.flight = 0;
  if (t < 0 || t >= DEATH_GONE) {
    out.lift = 0;
    out.scale = 1;
    out.spin = 0;
    out.level = t < 0 ? 1 : 0;
    out.flare = 0;
    out.halo = 0;
    return out;
  }
  if (t < DEATH_TEAR) {
    // In the chest: a slow, failing heartbeat as the body cools round it.
    const beat = Math.exp(-(((t % 1.6) - 0.2) ** 2) * 40);
    out.lift = 0;
    out.scale = 1;
    out.spin = 0.4;
    out.level = 1;
    out.flare = 0.15 + 0.5 * beat;
    out.halo = 3.5 + 3.5 * beat;
    return out;
  }
  const k = (t - DEATH_TEAR) / (DEATH_HOVER_AT - DEATH_TEAR);
  out.lift = easeOut(k);
  out.scale = DEATH_CRYSTAL_SCALE * (0.6 + 0.2 * easeOut(k));
  out.level = 1;
  if (t < DEATH_LAUNCH) {
    // Hanging: a heartbeat, and a quickening as the call grows.
    const call = smooth((t - (DEATH_LAUNCH - 1.2)) / 1.2);
    const beat = Math.exp(-((((t - DEATH_HOVER_AT + 10) % 1.1) - 0.15) ** 2) * 50);
    out.spin = 1.2 + 6 * call;
    out.flare = 0.04 + 0.22 * beat + 0.2 * call;
    out.halo = 10 + 5 * beat + 6 * call;
    return out;
  }
  const f = deathFlight(t);
  out.flight = f;
  out.spin = 9;
  // A crisp cut gem with a bright core as it goes through the hole, never a
  // white blob: the flare and the halo stay low so its facets read.
  out.flare = 0.1 + 0.12 * f;
  // Held big as it climbs away (the lens tightens after it too).
  out.scale = DEATH_CRYSTAL_SCALE * (0.8 + 0.7 * f);
  out.halo = 7 + 6 * f;
  return out;
}

/** The crystal's hover point: over the chest it tore from. */
export function deathHoverPoint(
  chest: { x: number; y: number; z: number },
  out: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  out.x = chest.x;
  out.y = chest.y + DEATH_HOVER_LIFT;
  out.z = chest.z;
  return out;
}

/** Where the crystal is at `t` (offset from its chest point, in whatever
 *  frame the chest is): the climb, a slow bob while it hangs, the flight
 *  north. */
export function deathCrystalPoint(
  t: number,
  chest: { x: number; y: number; z: number },
  look: DeathCrystalLook,
  out: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  out.x = chest.x;
  out.z = chest.z;
  out.y = chest.y + DEATH_HOVER_LIFT * look.lift;
  if (t >= DEATH_HOVER_AT && t < DEATH_LAUNCH) out.y += 0.35 * Math.sin((t - DEATH_HOVER_AT) * 2.2);
  if (look.flight > 0) {
    out.y += DEATH_FLIGHT.up * look.flight;
    out.z += DEATH_FLIGHT.north * look.flight;
  }
  return out;
}

// ---- the room ------------------------------------------------------------------------------

/** The index in DEATH_OUT_ORDER of `vein`. */
export function deathOutIndex(vein: SmithHeartVein): number {
  return DEATH_OUT_ORDER.indexOf(vein);
}

/** How bright altar `vein` burns at `t` (heart_room_kit.ts `setVein`,
 *  through ../smith_heart/heart_arrival_light_core.ts): burning, a last
 *  flare as it goes, out to a faint ember. */
export function deathAltarLevel(t: number, vein: SmithHeartVein): number {
  const at = deathVeinOutAt(deathOutIndex(vein));
  if (t < at) return 1;
  const k = (t - at) / DEATH_VEIN_FADE;
  const flare = 0.9 * Math.exp(-k * 4);
  return 0.06 + (0.94 + flare) * (1 - smooth(k));
}

/** The sky's flare (0 to 1): a breath of it at the tear, a blaze as the
 *  crystal pierces it. */
/** How long the sky's flare sprite burns after the crystal is gone
 *  (seconds): out before the last ray, so it never veils the low shots. */
export function deathSkyFlareLen(): number {
  return Math.min(2.2, DEATH_RETURN - 0.02 - (DEATH_GONE - 0.15));
}

export function deathSkyFlare(t: number): number {
  const tear = t >= DEATH_TEAR ? 0.3 * Math.exp(-(t - DEATH_TEAR) * 3) : 0;
  const gone = t >= DEATH_GONE - 0.15 ? 0.9 * Math.exp(-(t - DEATH_GONE + 0.15) * 1.4) : 0;
  return Math.min(1, tear + gone);
}

/** Where altar `vein` stands (instance-local). */
export function deathAltar(vein: SmithHeartVein): { x: number; z: number } {
  const a = HEART_ALTARS.find((p) => p.vein === vein);
  return a ? { x: a.x, z: a.z } : { x: 0, z: 0 };
}

// ---- the debris ---------------------------------------------------------------------------

/** The broken stone the tear throws off the chest: each piece's heading
 *  (radians off the facing), its speed out and up, size and tumble. Fixed
 *  (a seeded plan), so every client throws the same stone. */
export interface DeathDebrisPiece {
  angle: number;
  out: number;
  up: number;
  size: number;
  spin: number;
  /** Born at the chest's height share (0 the feet, 1 the chest). */
  from: number;
}

export const DEATH_DEBRIS_COUNT = 22;

/** The low tier throws every k-th piece (a share, the burst's shape whole). */
export function deathDebrisKept(i: number, share: number): boolean {
  if (share >= 1) return true;
  const k = Math.max(1, Math.round(1 / Math.max(0.05, share)));
  return i % k === 0;
}

export const DEATH_DEBRIS: readonly DeathDebrisPiece[] = (() => {
  let s = 0x2c9e5;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
  const out: DeathDebrisPiece[] = [];
  for (let i = 0; i < DEATH_DEBRIS_COUNT; i++) {
    out.push({
      // Mostly forward and to the sides of the chest (the crystal rips out
      // the front), a few thrown back over the shoulders.
      angle: (rnd() * 2 - 1) * (i % 5 === 0 ? Math.PI : Math.PI * 0.65),
      out: 5 + rnd() * 8,
      up: 4 + rnd() * 8,
      size: 0.3 + rnd() * 0.65,
      spin: 2 + rnd() * 6,
      from: 0.55 + rnd() * 0.45,
    });
  }
  return out;
})();

/** Gravity on a thrown piece (yards a second squared). */
export const DEATH_DEBRIS_GRAVITY = 26;

/** A piece of the husk `age` seconds after the tear: its offset from where
 *  it broke off (forward along the body's facing for angle 0), how far it
 *  has fallen, its scale (it lands and stays, cold stone round the husk).
 *  `drop` is how far under its birth the floor lies (yards). */
export function deathDebrisAt(
  piece: DeathDebrisPiece,
  age: number,
  drop: number,
  out: { side: number; fwd: number; y: number; scale: number; turn: number } = {
    side: 0,
    fwd: 0,
    y: 0,
    scale: 0,
    turn: 0,
  },
): { side: number; fwd: number; y: number; scale: number; turn: number } {
  if (age < 0) {
    out.scale = 0;
    return out;
  }
  // When it reaches the floor (solving up*t - g/2 t^2 = -drop).
  const g = DEATH_DEBRIS_GRAVITY;
  const land = (piece.up + Math.sqrt(piece.up * piece.up + 2 * g * drop)) / g;
  const ft = Math.min(age, land);
  const slide = age > land ? Math.min(0.35, (age - land) * 0.9) : 0;
  const reach = piece.out * (ft + slide * 0.4);
  out.fwd = Math.cos(piece.angle) * reach;
  out.side = Math.sin(piece.angle) * reach;
  out.y = age < land ? piece.up * age - 0.5 * g * age * age : -drop;
  out.turn = piece.spin * ft;
  out.scale = piece.size;
  return out;
}

// ---- the last ray: the crown's shard and the last ember ----------------------------------------

/** The shard's crack (it trembles and splits off) and its fall (seconds): a
 *  fixed fall time, so its strike lands on one beat whatever the drop. */
export const DEATH_CROWN_SPLIT = 0.35;
export const DEATH_CROWN_FALL = 1.05;
/** The shard strikes the floor. */
export const DEATH_CROWN_LAND = DEATH_CROWN_CRACK + DEATH_CROWN_SPLIT + DEATH_CROWN_FALL;
/** Where the shard sits on the crown (yards off the head socket: up, and
 *  to the body's left) and its size (the debris pieces' scale). */
export const DEATH_CROWN_SHARD = { up: 4.6, side: 1.6, size: 1.15, out: 2.2 } as const;

/** The crown's shard at `t`, `drop` yards over the floor where it broke:
 *  its offset (the body's left, forward, down), tumble and scale (0 before
 *  it cracks off). It trembles in place, falls with gravity's curve, then
 *  lies where it struck. */
export function deathCrownShardAt(
  t: number,
  drop: number,
  out: { side: number; fwd: number; y: number; turn: number; scale: number } = {
    side: 0,
    fwd: 0,
    y: 0,
    turn: 0,
    scale: 0,
  },
): { side: number; fwd: number; y: number; turn: number; scale: number } {
  const age = t - DEATH_CROWN_CRACK;
  if (age < 0) {
    out.scale = 0;
    return out;
  }
  out.scale = DEATH_CROWN_SHARD.size;
  if (age < DEATH_CROWN_SPLIT) {
    // The tremble as it splits off (deterministic, a few hundredths).
    const k = age / DEATH_CROWN_SPLIT;
    out.side = 0.06 * Math.sin(age * 90) * k;
    out.fwd = 0;
    out.y = 0;
    out.turn = 0.05 * k;
    return out;
  }
  const k = Math.min(1, (age - DEATH_CROWN_SPLIT) / DEATH_CROWN_FALL);
  out.side = DEATH_CROWN_SHARD.out * k;
  out.fwd = 0.6 * k;
  out.y = -drop * k * k;
  out.turn = 0.05 + 2.4 * k;
  return out;
}

/** The last ember in the hollow chest at `t` (0 dark, 1 full): it kindles,
 *  flickers like a coal in the wind, flares once and goes out for good. */
export function deathEmberLight(t: number): number {
  const E = DEATH_EMBER;
  if (t < E.on || t >= E.out) return 0;
  const rise = smooth((t - E.on) / 0.3);
  const fade = 1 - smooth((t - E.flare) / (E.out - E.flare));
  const flicker = 0.7 + 0.3 * Math.sin(t * 31) * Math.sin(t * 11.7 + 0.6);
  const flare = 1 + 0.9 * Math.exp(-((t - E.flare) ** 2) * 60);
  return Math.max(0, Math.min(1, rise * fade * flicker * flare * 0.85));
}

// ---- the sounds -----------------------------------------------------------------------------

/** Where a sound sits: on the husk, the crystal, an altar, the crown's shard. */
export type DeathSoundAt = 'body' | 'crystal' | 'altar' | 'crown';

/** The scene's sounds on their beats (the raid's own samples, the SFX
 *  manifest's `heart_*` keys; no new asset). The two lines are the sim's
 *  and play over it. */
export const DEATH_SOUNDS: readonly {
  at: number;
  key: string;
  gain: number;
  rate: number;
  where: DeathSoundAt;
  /** The altar's vein (for `altar`). */
  vein?: SmithHeartVein;
}[] = [
  { at: 0.05, key: 'heart_final_kneel', gain: 1, rate: 0.85, where: 'body' },
  { at: DEATH_KNEE_STRIKE, key: 'heart_final_tremor', gain: 0.8, rate: 0.8, where: 'body' },
  ...DEATH_OUT_ORDER.map((vein, i) => ({
    at: deathVeinOutAt(i),
    key: 'heart_final_vein_shock',
    gain: 0.75,
    rate: 0.95 - i * 0.08,
    where: 'altar' as const,
    vein,
  })),
  { at: DEATH_DARK - 0.2, key: 'heart_final_overload_pulse', gain: 0.6, rate: 0.5, where: 'body' },
  ...DEATH_CRACKS.map((at, i) => ({
    at,
    key: 'heart_final_shield_break',
    gain: 0.45,
    rate: 0.7 - i * 0.05,
    where: 'body' as const,
  })),
  { at: DEATH_TEAR - 0.06, key: 'heart_final_shield_break', gain: 1, rate: 0.85, where: 'crystal' },
  { at: DEATH_TEAR, key: 'heart_final_overload_burst', gain: 0.9, rate: 0.82, where: 'crystal' },
  {
    at: DEATH_LAUNCH - 1.0,
    key: 'heart_final_overload_rising',
    gain: 0.8,
    rate: 1,
    where: 'crystal',
  },
  { at: DEATH_LAUNCH, key: 'heart_final_quarter_shift', gain: 1, rate: 0.8, where: 'crystal' },
  // The ending's one sound: the crown's shard striking the floor.
  { at: DEATH_CROWN_LAND, key: 'heart_council_rock_impact', gain: 0.9, rate: 0.82, where: 'crown' },
];

// ---- the clock ----------------------------------------------------------------------------

/** A dev replay (`/dev heart cinematic`) of the scene on a living boss
 *  plays for this long, then the body stands. */
export const DEATH_REPLAY_SECONDS = DEATH_END + 0.5;

/** The scene's clock: seconds since the body died at `deadAt` (a body
 *  first seen dead is dated long past, so `deadAt` may be negative), or
 *  since a dev replay started at `replayAt` (-1 none); -1 when neither (the
 *  boss stands). A replay over the corpse restarts its clock (the host
 *  dates `deadAt` to the cue). */
export function deathSceneTime(
  clock: number,
  deadAt: number,
  replayAt: number,
  dead: boolean,
): number {
  if (dead) return clock - deadAt;
  if (replayAt >= 0 && clock - replayAt < DEATH_REPLAY_SECONDS) return clock - replayAt;
  return -1;
}

/** The veins in the room's order (ARRIVAL_VEINS). */
export const DEATH_VEINS: readonly SmithHeartVein[] = ARRIVAL_VEINS;
