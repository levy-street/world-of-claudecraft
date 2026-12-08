// THE DRAW DISTANCE FADES IN. Pure numbers and shader text; the three glue is
// distance_fade.ts, the foliage side foliage_collapse.ts, the stand-in side
// scenery_bands/.
//
// On Low every tree, rock and bush is three things by distance: the real model
// out to 60 yards, then cheaper and cheaper merged stand-ins (the "scenery
// bands": middle, far, outer), then nothing past the detail line. Each of
// those lines was a switch. Walking forward, a blocky stand-in became the real
// tree in one frame, in clear air, sixty yards off; the maintainer on Low,
// 2026-11-24: "with the draw distance we should have a fade in instead of a
// pop into place. That will be better on the eye".
//
// So every line is a dissolve now, on the 4x4 screen door the camera ghosts
// use (occluder_dither_fade.ts). A screen door and not a blend on purpose:
// every material stays opaque, nothing sorts, and the cost is one distance and
// one compare a fragment. Nearest line first:
//
// 1. REAL MODEL OVER STAND-IN. The real model dissolves IN over the last
//    SOURCE_DISSOLVE_YARDS of its window, whole (the fade is the instance's,
//    measured at its foot, foliage_collapse.ts), while its stand-in still
//    stands under it. Only then does the stand-in dissolve OUT, over the next
//    BAND_UNDER_SOURCE_YARDS, mostly hidden inside the crown that replaced it.
//    One after the other and not a trade: the two are different shapes fading
//    on different measures (an instance, a fragment), and a trade would leave
//    holes where neither had a pixel.
// 2. STAND-IN TO STAND-IN. Two bands are the same kind of thing on the same
//    measure, so they DO trade: over BAND_CROSSFADE_YARDS the nearer one drops
//    the pixels the farther one keeps, exactly (the same screen door read from
//    both ends), and where the two shapes agree nothing is seen to change.
// 3. THE DETAIL LINE. The last stand-in dissolves out over DETAIL_FADE_SHARE
//    of the range before the line, where the haze is already most of the way
//    to solid (height_haze_core.ts, the knee).
//
// Membership (which band holds an item, scenery_bands/policy_core.ts) still
// goes by the item's own distance, so it runs BAND_FADE_MARGIN_YARDS wide of
// each fade: no fragment the fade still draws belongs to an item already
// dropped. Every fade sits INSIDE the line it replaces (a real model is whole
// ten yards sooner than it used to appear, not drawn ten yards farther), so
// no model is drawn anywhere it was not drawn before; the price is the cheap
// stand-ins drawn under the real models for a few yards.
//
// The distance is the horizontal one from the lens, the measure membership and
// the foliage collapse already use. It is NOT the fog depth: the height haze
// thins that for anything standing above the player (height_haze_core.ts).

/** The share of the detail range the far fade takes: the last sixth of it. */
export const DETAIL_FADE_SHARE = 0.16;
/** A real model dissolves in over this much of the end of its window. */
export const SOURCE_DISSOLVE_YARDS = 10;
/** Its stand-in dissolves out from under it over this much more. */
export const BAND_UNDER_SOURCE_YARDS = 6;
/** Two stand-in levels trade over this much. */
export const BAND_CROSSFADE_YARDS = 12;
/** Membership runs this far wide of a fade: the half width of a crown. */
export const BAND_FADE_MARGIN_YARDS = 8;

/** Past every scene: a fade parked here never drops a fragment. The parked
 *  window is (FADE_FAR_OFF, twice that): the two ends must stay apart as
 *  32-bit floats, since they are smoothstep edges in a shader and equal edges
 *  are undefined there (1e8 + 1 is 1e8 in a Float32Array). */
export const FADE_FAR_OFF = 1e8;
export const FADE_PARKED: readonly [number, number] = [FADE_FAR_OFF, FADE_FAR_OFF * 2];

export type FadeBand = 'middle' | 'far' | 'outer' | 'sprite';

/** The lines the stand-ins change at (scenery_bands/policy_core.ts LOW_SCENERY_BUDGET). */
export interface FadeBudget {
  full: number;
  middle: number;
  far: number;
}

/** Where a fade (start, end) stands, `end` on the line less the margin. */
function before(line: number, width: number, margin: number): [number, number] {
  return [line - margin - width, line - margin];
}

/**
 * A band's two fades in yards from the lens: (in start, in end, out start,
 * out end). It is whole between `in end` and `out start`. A band's `in` is the
 * nearer band's `out`, pair for pair, which is what makes two bands trade.
 */
export function bandFadeWindow(
  band: FadeBand,
  budget: FadeBudget,
  /** false for a stand-in whose real model switches whole (a zone placement):
   *  nothing dissolves in over it, so it must be whole right up to the switch */
  underSourceFade = true,
): [number, number, number, number] {
  const none: [number, number] = [...FADE_PARKED];
  const underSource: [number, number] = [
    budget.full - SOURCE_DISSOLVE_YARDS - BAND_UNDER_SOURCE_YARDS,
    budget.full - SOURCE_DISSOLVE_YARDS,
  ];
  const middleFar = before(budget.middle, BAND_CROSSFADE_YARDS, BAND_FADE_MARGIN_YARDS);
  const farOuter = before(budget.far, BAND_CROSSFADE_YARDS, BAND_FADE_MARGIN_YARDS);
  // a giant's sprite stands behind a landmark that switches whole (no dissolve
  // of its own), so nothing may stand under that: the sprite has no near fade
  if (band === 'sprite') return [-2, -1, ...none];
  if (band === 'middle')
    return underSourceFade ? [...underSource, ...middleFar] : [-2, -1, ...middleFar];
  if (band === 'far') return [...middleFar, ...farOuter];
  return [...farOuter, ...none];
}

/** How near an item may be and still be held by a band, by the item's own
 *  distance: the band's `in start` less the margin. A dissolving kind only. */
export function bandHoldsFrom(band: Exclude<FadeBand, 'sprite'>, budget: FadeBudget): number {
  return bandFadeWindow(band, budget)[0] - BAND_FADE_MARGIN_YARDS;
}

/** Where the far fade stands for a detail line `detailLine` yards out. */
export function detailFadeBand(detailLine: number): [number, number] {
  if (!(detailLine > 0) || !Number.isFinite(detailLine)) return [...FADE_PARKED];
  return [detailLine * (1 - DETAIL_FADE_SHARE), detailLine];
}

const BAYER = `float[16](
      0.0, 8.0, 2.0, 10.0,
      12.0, 4.0, 14.0, 6.0,
      3.0, 11.0, 1.0, 9.0,
      15.0, 7.0, 13.0, 5.0
    )`;

/**
 * The screen door, as a block of fragment GLSL. `keep` is how much of the
 * surface is drawn (1 all of it); `yield` is how much of it gives way to
 * another surface that draws exactly the pixels this one drops (0 none of it).
 * A fragment goes when the door's threshold is at or over `keep`, or under
 * `yield`: two surfaces with keep = 1 - yield of each other share every pixel
 * and leave none.
 */
export function distanceDitherGlsl(keep: string, yieldTo = '0.0'): string {
  return `
  if ( ${keep} < 1.0 || ${yieldTo} > 0.0 ) {
    ivec2 wocFadeCell = ivec2( mod( gl_FragCoord.xy, 4.0 ) );
    float wocFadeDoor = ( ${BAYER}[ wocFadeCell.x + wocFadeCell.y * 4 ] + 0.5 ) / 16.0;
    if ( ${keep} <= wocFadeDoor || ${yieldTo} > wocFadeDoor ) discard;
  }`;
}

/** The door's rule in plain numbers, the comparison the shader text makes: a
 *  fragment behind a door of threshold `door` (0 to 1) goes when this is true. */
export function fadeDoorDrops(keep: number, yieldTo: number, door: number): boolean {
  return keep <= door || yieldTo > door;
}

/** Where every fade is spliced: ahead of any colour work in the fragment. */
export const DISTANCE_FADE_ANCHOR = '#include <clipping_planes_fragment>';
