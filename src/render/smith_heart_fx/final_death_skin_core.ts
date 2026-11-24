// The Masterless Strength's cooling skin, the pure half (the live half:
// final_death_skin.ts, which writes these values on the boss view's
// materials each frame of its death cinematic). The metal cools the way iron
// does off the anvil: white-gold, orange, cherry red, then dead charcoal
// stone. Cold, the skin is NOT the model's painted gold darkened: its base
// colour is tinted against the texture's own average so the painted albedo
// lands on a neutral ash grey, the metal goes dull (metalness out, roughness
// up, so the room's environment no longer paints it gold) and the emissive
// dies to nothing. Scalars and colours only (never a program change).
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import type { DeathTemperLook } from './final_death_core';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** The average linear albedo of each body texture (measured off the shipped
 *  GLB's base maps, smith_heart_masterless_strength.glb, by rendering each
 *  map to a 64x64 target and averaging). A textured material missing here
 *  cools to a plain dark multiplier. */
export const DEATH_SKIN_ALBEDO: Readonly<Record<string, Rgb>> = {
  Mat_Hammer: { r: 0.148, g: 0.072, b: 0.025 },
  Mat_Breath: { r: 0.072, g: 0.084, b: 0.103 },
  Mat_Heat: { r: 0.019, g: 0.007, b: 0.004 },
  Mat_Quench: { r: 0.219, g: 0.34, b: 0.483 },
};

/** The cold stone's linear colour (charcoal: dark, never black, a breath
 *  cool so it reads dead grey under the room's warm light) and how far a
 *  channel's tint may reach (a near-black map is never blown up to noise). */
export const DEATH_ASH_GREY: Readonly<Rgb> = { r: 0.062, g: 0.072, b: 0.092 };
export const DEATH_ASH_TINT_MAX = 5;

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

/** The base-colour multiplier that lands `p`'s painted albedo on the ash
 *  grey (against its texture's average; untextured, the grey itself). */
export function deathAshTint(p: DeathSkinPristine, out: Rgb): Rgb {
  // Untextured, the written colour IS what shows: the grey itself.
  if (!p.textured) {
    out.r = DEATH_ASH_GREY.r;
    out.g = DEATH_ASH_GREY.g;
    out.b = DEATH_ASH_GREY.b;
    return out;
  }
  const avg: Rgb | undefined = DEATH_SKIN_ALBEDO[p.name];
  if (!avg) {
    out.r = out.g = out.b = 0.45;
    return out;
  }
  const k = (to: number, v: number) => Math.min(DEATH_ASH_TINT_MAX, to / Math.max(1e-3, v));
  out.r = k(DEATH_ASH_GREY.r, avg.r);
  out.g = k(DEATH_ASH_GREY.g, avg.g);
  out.b = k(DEATH_ASH_GREY.b, avg.b);
  return out;
}

const _tint: Rgb = { r: 0, g: 0, b: 0 };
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
  // The painted metal dims as the glow sinks into its cracks, then goes to
  // ash grey (tinted against its own paint).
  const g = L.grey;
  const dim = 1 - 0.4 * rd;
  const t = deathAshTint(p, _tint);
  out.r = p.r * dim * (1 - g) + t.r * g;
  out.g = p.g * dim * (1 - g) + t.g * g;
  out.b = p.b * dim * (1 - g) + t.b * g;
  // Dull: the metal stops mirroring the room as it cools (and the white-hot
  // close-up never reads as a clipped gold mirror).
  const dull = smooth(Math.max(0.75 * w, 0.6 * rd, g));
  out.metalness = p.metalness + (0.04 - p.metalness) * dull;
  out.roughness = p.roughness + (1 - p.roughness) * dull;
  return out;
}
