// The Masterless Strength's cooling skin, the pure half (the live half:
// final_death_skin.ts, which writes these values on the boss view's
// materials each frame of its death cinematic; the shader hook that reads
// the body-wide values is final_death_ash_shader.ts). The metal cools the
// way iron does off the anvil: white-hot, orange, cherry red, then dead ash
// grey stone. The new titan-king wears painted, compressed maps (five
// paintings over one mesh), so no colour multiplier can grey them: the hook
// desaturates the painted albedo toward a tone (`mix`, `tone`) and lays a
// body-wide heat glow over it (`glow`, scaled by the paint's own brightness so
// its forms still read). Cold, the paint is a dull, unlit ash grey: the tone
// is neutral and a breath cool, the metal goes dull (metalness out,
// roughness up) and every glow dies to nothing. Scalars and colours only;
// the hook is installed when the view is built (never a program change
// mid-scene).
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import type { DeathTemperLook } from './final_death_core';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** The cold ash tone the desaturated paint lands on (linear, a breath cool
 *  so it reads dead grey under the room's warm light), and the albedo's
 *  level once cold (the stone a shade darker than the living paint). */
export const DEATH_ASH_TONE: Readonly<Rgb> = { r: 0.86, g: 0.9, b: 0.98 };
export const DEATH_ASH_LEVEL = 0.36;
/** The cold stone's faint fill (linear, times the paint's brightness in
 *  the hook): its shadowed side reads as grey stone, never a black hole,
 *  under the last ray's hard light. */
export const DEATH_ASH_FILL: Readonly<Rgb> = { r: 0.05, g: 0.053, b: 0.06 };

/** The body-wide heat's colours (linear, before its level): the forge's
 *  white-hot, orange, and the last cherry red. */
export const DEATH_BODY_HOT: Readonly<Rgb> = { r: 1, g: 0.8, b: 0.52 };
export const DEATH_BODY_ORANGE: Readonly<Rgb> = { r: 1, g: 0.36, b: 0.06 };
export const DEATH_BODY_CHERRY: Readonly<Rgb> = { r: 0.7, g: 0.05, b: 0.015 };

/** The cooling emissive's stops (linear). */
const WHITE_HOT: Rgb = { r: 1, g: 0.78, b: 0.5 };
const ORANGE: Rgb = { r: 1, g: 0.38, b: 0.07 };
const CHERRY: Rgb = { r: 0.85, g: 0.1, b: 0.025 };

/** A material's authored look (stamped the first time the skin meets it). */
export interface DeathSkinPristine {
  name: string;
  textured: boolean;
  intensity: number;
  er: number;
  eg: number;
  eb: number;
  r: number;
  g: number;
  b: number;
  metalness: number;
  roughness: number;
}

/** What the skin writes on a material this frame. */
export interface DeathSkinValues {
  /** How far the painted albedo is pulled to its luminance times `tone`. */
  mix: number;
  tr: number;
  tg: number;
  tb: number;
  /** The body-wide heat glow (linear colour times level). */
  gr: number;
  gg: number;
  gb: number;
  intensity: number;
  er: number;
  eg: number;
  eb: number;
  r: number;
  g: number;
  b: number;
  metalness: number;
  roughness: number;
}

const smooth = (v: number) => {
  const c = Math.max(0, Math.min(1, v));
  return c * c * (3 - 2 * c);
};

/** The skin of `p` at the temper `L`. */
export function deathSkinValues(
  p: DeathSkinPristine,
  L: DeathTemperLook,
  out: DeathSkinValues,
): DeathSkinValues {
  // The emissive's colour: its own, pushed white-gold, then through orange
  // to a deep cherry red as it cools.
  const w = L.white;
  const rd = L.red;
  let er = p.er + (WHITE_HOT.r - p.er) * w;
  let eg = p.eg + (WHITE_HOT.g - p.eg) * w;
  let eb = p.eb + (WHITE_HOT.b - p.eb) * w;
  const o = Math.min(1, rd * 2);
  er += (ORANGE.r - er) * o;
  eg += (ORANGE.g - eg) * o;
  eb += (ORANGE.b - eb) * o;
  const c = Math.max(0, rd * 2 - 1);
  er += (CHERRY.r - er) * c;
  eg += (CHERRY.g - eg) * c;
  eb += (CHERRY.b - eb) * c;
  out.er = er;
  out.eg = eg;
  out.eb = eb;
  out.intensity = p.intensity * L.glow;
  // The painted metal dims as the glow sinks into its cracks, then settles
  // on the ash's level (the hook greys it).
  const g = L.grey;
  const dim = (1 - 0.35 * rd) * (1 - g) + DEATH_ASH_LEVEL * g;
  out.r = p.r * dim;
  out.g = p.g * dim;
  out.b = p.b * dim;
  // The paint pulled toward the heat's colour as it burns, then to ash.
  const hot = Math.max(w, 0);
  let tr = DEATH_BODY_HOT.r;
  let tg = DEATH_BODY_HOT.g;
  let tb = DEATH_BODY_HOT.b;
  tr += (DEATH_BODY_ORANGE.r - tr) * o;
  tg += (DEATH_BODY_ORANGE.g - tg) * o;
  tb += (DEATH_BODY_ORANGE.b - tb) * o;
  tr += (DEATH_BODY_CHERRY.r - tr) * c;
  tg += (DEATH_BODY_CHERRY.g - tg) * c;
  tb += (DEATH_BODY_CHERRY.b - tb) * c;
  // The heat glow: blazing as it falls, settled for the close-up, a forge
  // glow through orange and red, dying as square as the cracks' light.
  const fade = (1 - g) * (1 - g);
  const level = Math.max(1.1 * hot, rd > 0 ? 0.8 * (1 - 0.5 * rd) * Math.min(1, rd * 6) : 0) * fade;
  out.gr = tr * level + DEATH_ASH_FILL.r * g;
  out.gg = tg * level + DEATH_ASH_FILL.g * g;
  out.gb = tb * level + DEATH_ASH_FILL.b * g;
  const heatMix = Math.max(0.45 * hot, 0.55 * Math.min(1, rd * 3)) * (1 - g);
  out.mix = heatMix + 0.96 * g;
  // The tone: the heat's colour, then the ash.
  out.tr = tr * (1 - g) + DEATH_ASH_TONE.r * g;
  out.tg = tg * (1 - g) + DEATH_ASH_TONE.g * g;
  out.tb = tb * (1 - g) + DEATH_ASH_TONE.b * g;
  // Dull: the metal stops mirroring the room as it cools (and the white-hot
  // close-up never reads as a clipped gold mirror).
  const dull = smooth(Math.max(0.75 * w, 0.6 * rd, g));
  out.metalness = p.metalness + (0.04 - p.metalness) * dull;
  out.roughness = p.roughness + (1 - p.roughness) * dull;
  return out;
}
