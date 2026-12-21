// The breath plume over an idle stealther on the King of the Hill: its shape
// over its life, and the pure book that ages the ones the readout names
// (src/render/hill_plumes.ts owns the mesh). The look is the skill events'
// breath plume (PR 4756): a pale puff at head height that rises, swells and
// fades. No Three.js, no DOM.

import type { HillPlumeInfo } from '../world_api/world_pvp';

/** Seconds one plume plays; equals the sim's HILL_PLUME_LIFETIME_SECONDS. */
export const HILL_PLUME_LIFE = 3;
/** The plume starts at head height, rises this far and grows to this scale. */
const BASE_Y = 1.6;
const RISE = 1.4;
const GROW = 1.8;
const OPACITY = 0.425;
/** The last share of the life over which it fades out. */
const FADE_FROM = 0.4;

export interface HillPlumePose {
  alpha: number;
  lift: number;
  scale: number;
}

/** The pose at `age` seconds; alpha 0 once the plume is over. */
export function hillPlumePose(age: number): HillPlumePose {
  const t = Math.min(1, Math.max(0, age / HILL_PLUME_LIFE));
  const fade = t <= FADE_FROM ? 1 : 1 - (t - FADE_FROM) / (1 - FADE_FROM);
  return { alpha: fade * OPACITY, lift: BASE_Y + RISE * t, scale: 1 + (GROW - 1) * t };
}

export interface PlayingPlume {
  x: number;
  z: number;
  age: number;
}

/** Age the playing plumes by `dt` and admit the newly named ones. A plume is
 *  played once: it stays in the book until it has both finished and left the
 *  readout, so a readout that lists it a moment longer never replays it. */
export function stepHillPlumes(
  playing: Map<number, PlayingPlume>,
  listed: readonly HillPlumeInfo[],
  dt: number,
): void {
  for (const [seq, plume] of playing) {
    plume.age += dt;
    if (plume.age >= HILL_PLUME_LIFE && !listed.some((p) => p.seq === seq)) playing.delete(seq);
  }
  for (const p of listed) {
    if (!playing.has(p.seq)) playing.set(p.seq, { x: p.x, z: p.z, age: 0 });
  }
}
