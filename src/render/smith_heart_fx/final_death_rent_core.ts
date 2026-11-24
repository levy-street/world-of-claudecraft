// The sky over the Heart tearing open for its crystal (the Masterless
// Strength's death cinematic, beat 5), the pure half (painted by
// final_death_rent_fx.ts): while the torn crystal hangs over the husk, the
// dark vault high over it cracks, splits from the middle out with its torn
// rims lit gold, shedding dust and broken stone, and a shaft of sky light
// pours down through the gap onto the crystal; the crystal then shoots up
// THROUGH the gap to the north (the vault sits on its flight line), and once
// it is gone the gap closes and the vault fades back into the dark.
// Presentation only: nothing here touches the room's geometry or colliders.
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import { DEATH_FLIGHT, DEATH_GONE, DEATH_LAUNCH, DEATH_TEAR } from './final_death_core';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};

/** The beats (seconds after the death): the vault gathers in the dark, the
 *  first crack, the split, wide open for the launch, closing, gone. */
export const DEATH_RENT = {
  gather: DEATH_TEAR,
  crack: 17.3,
  split: 18.3,
  wide: 19.3,
  close: 22.0,
  gone: 24.2,
} as const;

/** How high over the crystal's hover point the vault hangs (yards); it sits
 *  on the flight line, so the crystal passes through the middle of the gap. */
export const DEATH_RENT_UP = 120;

/** The vault's radius (yards) and how wide its gap opens (a share of it). */
export const DEATH_RENT_R = 52;
export const DEATH_RENT_OPEN = 0.5;

/** The vault's middle (offset from the crystal's hover point). */
export function deathRentPoint(
  hover: { x: number; y: number; z: number },
  out: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  out.x = hover.x;
  out.y = hover.y + DEATH_RENT_UP;
  out.z = hover.z + (DEATH_RENT_UP * DEATH_FLIGHT.north) / DEATH_FLIGHT.up;
  return out;
}

export interface DeathRentLook {
  /** The vault's own presence (0 to 1). */
  deck: number;
  /** The gap (a share of the vault's radius). */
  open: number;
  /** Its torn rims lit gold (0 to 1). */
  rim: number;
  /** How far the cracks of light have raced out (a share of its radius). */
  crack: number;
  /** The shaft of sky light down through it (0 to 1). */
  shaft: number;
  /** Dust shed off its edges (a share of the painter's rate). */
  dust: number;
}

/** The vault at `t`. */
export function deathRent(t: number, out: DeathRentLook): DeathRentLook {
  const R = DEATH_RENT;
  if (t < R.gather || t >= R.gone) {
    out.deck = 0;
    out.open = 0;
    out.rim = 0;
    out.crack = 0;
    out.shaft = 0;
    out.dust = 0;
    return out;
  }
  out.deck =
    smooth((t - R.gather) / 1.1) * (1 - smooth((t - R.close - 0.6) / (R.gone - R.close - 0.6)));
  // A hairline first (a jagged crack of light), then the split tearing wide.
  const crack = smooth((t - R.crack) / (R.split - R.crack));
  const split = smooth((t - R.split) / (R.wide - R.split));
  const shut = smooth((t - R.close) / (R.gone - R.close - 0.4));
  out.open = (0.05 * crack + (DEATH_RENT_OPEN - 0.05) * split) * (1 - shut);
  out.rim = Math.max(crack * 0.7, split) * (1 - shut);
  out.crack = (0.55 * crack + 0.45 * split) * (1 - shut);
  out.shaft = smooth((t - R.split) / 0.9) * (1 - smooth((t - R.close) / 1.4));
  out.dust =
    t < R.crack ? 0 : (0.4 * crack + 0.6 * split) * (1 - smooth((t - (DEATH_GONE + 0.4)) / 1.2));
  return out;
}

/** Has the crystal gone through the gap by `t` (the flare at the rim)? */
export const DEATH_RENT_PIERCE = DEATH_LAUNCH + 0.55;

// ---- the broken stone off its rims ----------------------------------------------------------

export interface DeathRentPiece {
  /** Its heading round the gap (radians) and where on the rim it breaks. */
  angle: number;
  /** Born at this share of the open gap's radius (outside the gap). */
  from: number;
  /** Breaks off this long after the split. */
  delay: number;
  /** Thrown out from the gap (yards a second) and its size, its tumble. */
  out: number;
  size: number;
  spin: number;
}

export const DEATH_RENT_PIECES: readonly DeathRentPiece[] = (() => {
  let s = 0x51a7e;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
  const out: DeathRentPiece[] = [];
  const N = 18;
  for (let i = 0; i < N; i++) {
    out.push({
      angle: (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.3,
      from: 1.02 + rnd() * 0.25,
      delay: rnd() * 0.9,
      out: 2 + rnd() * 5,
      size: 1.4 + rnd() * 2.2,
      spin: 1 + rnd() * 3,
    });
  }
  return out;
})();

/** Gravity on a falling piece (yards a second squared), and how long one
 *  shows before it is lost in the dark under the vault. */
export const DEATH_RENT_GRAVITY = 24;
export const DEATH_RENT_PIECE_LIFE = 3.4;

/** A piece `age` seconds after the split, from the vault's middle: out along
 *  its heading, falling, tumbling, shrinking away at the end of its life (0
 *  before it breaks and after). */
export function deathRentPieceAt(
  p: DeathRentPiece,
  age: number,
  out: { x: number; y: number; z: number; scale: number; turn: number },
): { x: number; y: number; z: number; scale: number; turn: number } {
  const a = age - p.delay;
  if (a < 0 || a >= DEATH_RENT_PIECE_LIFE) {
    out.scale = 0;
    return out;
  }
  const r = DEATH_RENT_R * DEATH_RENT_OPEN * p.from + p.out * a;
  out.x = Math.sin(p.angle) * r;
  out.z = Math.cos(p.angle) * r;
  out.y = -0.5 * DEATH_RENT_GRAVITY * a * a;
  out.turn = p.spin * a;
  out.scale = p.size * (1 - smooth((a - (DEATH_RENT_PIECE_LIFE - 0.8)) / 0.8));
  return out;
}
