// Pure layout for the planted Dawn Battle Standard (dawn_standard.ts builds the
// meshes from it). No Three.js, no DOM: the numbers and the cloth ripple a
// Vitest pins directly.
//
// Scale: the standard used to borrow the 3.2 yd battleground flag, which read
// as a stick beside current player models. It now stands a full banner pole
// taller than any player (POLE_H), with the cloth sized per shape in the
// content table (src/sim/content/standard_heraldry.ts).

import type { StandardShapeDef } from '../sim/content/standard_heraldry';

export const DAWN_STANDARD_POLE_H = 5.0;
export const DAWN_STANDARD_POLE_R = 0.085;
export const DAWN_STANDARD_FOOT_R = 0.46;
export const DAWN_STANDARD_FOOT_H = 0.3;
/** Gap between the cloth's top edge and the pole top (the finial's collar). */
export const DAWN_STANDARD_CLOTH_DROP = 0.2;
/** How far a crossbar reaches past each side of a hanging cloth. */
export const DAWN_STANDARD_CROSSBAR_OVERHANG = 0.18;
/** Finial heights (yards above the pole top), by finial id. */
export const DAWN_STANDARD_FINIAL_H: Readonly<Record<string, number>> = {
  spear: 0.55,
  sunDisc: 0.7,
  crescent: 0.62,
  orb: 0.42,
};

/** Where the cloth's top-left (hoist, top) corner sits relative to the pole
 *  base, in yards: a side flag flies off the pole's edge, a crossbar banner
 *  hangs centered under the bar and a hair in front of the pole. */
export function clothAnchor(shape: Pick<StandardShapeDef, 'mount' | 'w'>): {
  x: number;
  y: number;
  z: number;
} {
  const top = DAWN_STANDARD_POLE_H - DAWN_STANDARD_CLOTH_DROP;
  if (shape.mount === 'crossbar') return { x: -shape.w / 2, y: top, z: DAWN_STANDARD_POLE_R * 1.6 };
  return { x: DAWN_STANDARD_POLE_R, y: top, z: 0 };
}

/**
 * The baked cloth ripple: the out-of-plane offset (yards) at normalized cloth
 * point (u along the hoist-to-fly axis, v top-to-bottom). A side flag is held
 * only at the hoist, so the wave grows toward the fly; a crossbar banner is
 * held along its top, so the billow grows toward the bottom hem. Zero at the
 * held edge in both cases, so the cloth never tears off its pole or bar.
 */
export function clothRipple(mount: StandardShapeDef['mount'], u: number, v: number): number {
  if (mount === 'side') return Math.sin(u * Math.PI * 2.4 + v * 0.8) * 0.11 * u;
  return Math.sin(u * Math.PI * 2 + 0.6) * 0.06 * v + 0.05 * v * v;
}

/** Total height of the standard (for the nameplate anchor): pole plus finial. */
export function dawnStandardHeight(finial: string): number {
  return DAWN_STANDARD_POLE_H + (DAWN_STANDARD_FINIAL_H[finial] ?? 0.5);
}
