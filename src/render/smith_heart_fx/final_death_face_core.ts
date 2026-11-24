// The Masterless Strength's close-up in its death cinematic, the pure half
// (painted by final_death_face_fx.ts; the shot itself is
// final_death_camera_core.ts's 'face'): the eyes' dying inner light, the
// warm rim that lifts its silhouette off the dark room, and the embers that
// drift between it and the lens while it speaks its first line.
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import { DEATH_FACE, DEATH_VOICE } from './final_death_core';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};

/** Where its eyes sit in its head bone's own frame (the rig's `head`;
 *  measured on the rest pose against the drawn model: a little under the
 *  visor, ahead of the bone). Mirrored on x for the second eye. */
export const DEATH_EYE_LOCAL = { x: 0.21, y: 0.16, z: 0.36 } as const;

/** The gem in its chest in its chest bone's own frame (the rig's `chest`;
 *  measured on the rest pose at final_body_core.ts's `heart` anchor), so
 *  the heart, its halo and the torn crystal sit in the real chest however
 *  it leans as it kneels. */
export const DEATH_HEART_LOCAL = { x: 0, y: 0.286, z: 0.666 } as const;

/** Behind the head, in the same frame: where the rim's glow sits (the head
 *  itself occludes its middle, so it reads as light round the silhouette). */
export const DEATH_RIM_LOCAL = { x: 0, y: 0.18, z: -0.55 } as const;

/** The close-up's window (the shot cuts to the cooling at `end`). */
export const DEATH_FACE_END = 11.4;

/** The first line's end (its clip run out). */
const LINE_END = DEATH_VOICE[0].at + DEATH_VOICE[0].seconds;

/** The eyes' light at `t` (0 dark, 1 full): kindled as the close-up opens,
 *  flickering like a failing coal as it speaks, guttering through the last
 *  words (one last flare) and out as the line ends. */
export function deathEyes(t: number): number {
  if (t < DEATH_FACE - 0.4 || t >= LINE_END) return 0;
  const rise = smooth((t - (DEATH_FACE - 0.4)) / 0.7);
  const fade = 1 - smooth((t - (LINE_END - 4.2)) / 4.0);
  // The flicker: two beating sines and a few deep dips (deterministic).
  const shimmer = 0.84 + 0.16 * Math.sin(t * 23.1) * Math.sin(t * 7.3 + 1.1);
  const ph = (t * 0.71 + 0.3) % 1;
  const dip = 1 - 0.65 * Math.exp(-((ph - 0.5) ** 2) * 420);
  // The last flare before it goes out.
  const gasp = 1 + 1.4 * Math.exp(-((t - (LINE_END - 0.9)) ** 2) * 18);
  return clamp01(rise * fade * shimmer * dip * gasp * 0.8);
}

/** The rim's level at `t` (only through the close-up). */
export function deathFaceRim(t: number): number {
  return smooth((t - DEATH_FACE) / 0.5) * (1 - smooth((t - (DEATH_FACE_END - 0.3)) / 0.3));
}

/** The embers drifting before the lens at `t` (a share of the painter's
 *  rate; only through the close-up). */
export function deathFaceEmbers(t: number): number {
  if (t < DEATH_FACE - 0.6 || t >= DEATH_FACE_END) return 0;
  return smooth((t - (DEATH_FACE - 0.6)) / 0.6);
}
