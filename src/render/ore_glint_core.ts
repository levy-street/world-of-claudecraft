// The shimmer of the ore vein glints (ore_glints.ts draws them): pure timing, no
// three.js, no DOM. Registered in RENDER_PURE_CORES (tests/architecture.test.ts).
//
// A vein is quiet most of the time. Every so often (SHIMMER_EVERY_SEC, give or take
// per vein) a shimmer runs across it: its glints flash one after another over
// SHIMMER_SEC, like light sliding over metal, then it goes quiet again. Enough to
// catch the eye now and then, never a constant sparkle.

/** Veins farther than this from the camera carry no glints: too small to see. */
export const GLINT_REACH_YD = 55;
/** Seconds between one vein's shimmers, on average. */
export const SHIMMER_EVERY_SEC = 9;
/** How long one shimmer takes to cross the vein. */
export const SHIMMER_SEC = 1.6;
/** How long one glint's flash lasts inside the shimmer. */
const FLASH_SEC = 0.42;

/** The size of a glint at time t, 0 to 1. `veinPhase` (0 to 1) sets when this vein
 *  shimmers and how long it waits between shimmers, so neighbours never shimmer as
 *  one; `order` (0 to 1) is where this glint flashes in the run across the vein.
 *  Under reduced motion every glint holds still at a soft middle size. */
export function glintScale(
  t: number,
  veinPhase: number,
  order: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 0.45;
  const every = SHIMMER_EVERY_SEC * (0.8 + 0.4 * veinPhase);
  const into = (((t / every + veinPhase) % 1) + 1) % 1;
  const at = into * every - order * (SHIMMER_SEC - FLASH_SEC);
  if (at < 0 || at > FLASH_SEC) return 0;
  return Math.sin((at / FLASH_SEC) * Math.PI) ** 2;
}
