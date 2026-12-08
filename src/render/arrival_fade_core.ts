// A BUILDING ARRIVES; IT DOES NOT SWITCH ON. Pure state for
// arrival_fade.ts, the other half of THE DRAW DISTANCE FADES IN
// (distance_fade_core.ts).
//
// Scenery fades by DISTANCE: it is merged or instanced, each fragment knows how
// far it is, and two levels can trade pixel for pixel. A building is not like
// that. It is one object with its own materials, cut by its own painter at the
// structure range (120 yards on Low, in clear air), and when that cull let it
// through it was simply there, a whole inn in one frame. So a building fades by
// TIME: the frame its painter first draws it again it starts at nothing and
// comes up to whole over ARRIVAL_FADE_SECONDS, on the screen door its materials
// already carry for the camera ghost (occluder_dither_fade.ts). The editor's
// placements have faded this way since 2026-09 (placed_batch_core.ts
// PLACED_FADE_SECONDS); this is the same idea for the towns.
//
// Linear, not eased: an ease spends most of its time nearly whole, and the
// point is to be seen arriving.

/** How long a building takes to come in. A little longer than a placement's
 *  0.45 s: a building is far larger on screen than a crate. */
export const ARRIVAL_FADE_SECONDS = 0.6;

/** One structure's arrival: how much of it is drawn (1 whole), and whether its
 *  painter drew it last frame. */
export interface Arrival {
  level: number;
  drawn: boolean;
}

/** A structure standing in range when the world is built is whole: only one
 *  that was out of range, and comes back, arrives. */
export function newArrival(): Arrival {
  return { level: 1, drawn: true };
}

/** Its painter did not draw the structure this frame. */
export function arrivalGone(arrival: Arrival): void {
  arrival.drawn = false;
}

/**
 * One drawn frame. The first drawn frame after an undrawn one starts the
 * structure at nothing; every drawn frame after that brings it up. `instant`
 * (reduced motion) arrives whole at once. Returns the level to draw at.
 */
export function arrivalStep(
  arrival: Arrival,
  dt: number,
  instant = false,
  seconds = ARRIVAL_FADE_SECONDS,
): number {
  if (!arrival.drawn) {
    arrival.drawn = true;
    arrival.level = instant ? 1 : 0;
    return arrival.level;
  }
  if (arrival.level >= 1) return 1;
  if (instant || !(seconds > 0)) arrival.level = 1;
  else if (dt > 0) arrival.level = Math.min(1, arrival.level + dt / seconds);
  return arrival.level;
}
