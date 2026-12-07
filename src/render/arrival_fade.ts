// A BUILDING ARRIVES; IT DOES NOT SWITCH ON: the three side. The law is in
// arrival_fade_core.ts.
//
// A painter that already ghosts its structures (occluder_fade.ts) adds two
// calls: arrivalGoneFor(owner) on a frame the structure is not drawn, and
// applyArrivalFor(owner, mats, alpha, dt, reducedMotion) after its own
// advanceOccluderFade on a frame it is. Nothing is compiled for this: the
// level is written to the screen-door uniform the structure's per-structure
// material clones already carry on the dithered ghost arm, which is why it is
// only on where that arm is (and on Low, where the structure cull sits in
// clear air: on the higher tiers a building ends at the detail line, in the
// haze).
import { type Arrival, arrivalGone, arrivalStep, newArrival } from './arrival_fade_core';
import { ditherFadeEnabled } from './occluder_dither_fade';
import { applyOccluderFade, type OccluderFadeMat } from './occluder_fade';
import { lowSceneryDissolves } from './scenery_detail';

/** Whether buildings arrive by a fade on this page (false under
 *  `?distfade=off`, the before arm, and on every tier but Low). */
export function arrivalFadeEnabled(): boolean {
  return lowSceneryDissolves() && ditherFadeEnabled();
}

// Keyed by whatever object the painter holds per structure (its target
// record or its group), so no painter's record type grows a field.
const arrivals = new WeakMap<object, Arrival>();

function arrivalOf(owner: object): Arrival {
  let arrival = arrivals.get(owner);
  if (!arrival) {
    arrival = newArrival();
    arrivals.set(owner, arrival);
  }
  return arrival;
}

/** The painter did not draw `owner` this frame. */
export function arrivalGoneFor(owner: object): void {
  if (!arrivalFadeEnabled()) return;
  arrivalGone(arrivalOf(owner));
}

/**
 * The painter drew `owner` this frame and its own fade stands at `alpha`
 * (advanceOccluderFade's return). While the structure is arriving this writes
 * the lower of the two to its materials; the frame it is whole it writes
 * `alpha` back once and then costs one map read a frame.
 */
export function applyArrivalFor(
  owner: object,
  mats: OccluderFadeMat[],
  alpha: number,
  dt: number,
  reducedMotion = false,
): void {
  if (!arrivalFadeEnabled()) return;
  const arrival = arrivalOf(owner);
  if (arrival.drawn && arrival.level >= 1) return;
  const level = arrivalStep(arrival, dt, reducedMotion);
  applyOccluderFade(mats, Math.min(alpha, level));
}
