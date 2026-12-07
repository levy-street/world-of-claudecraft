// THE SIZE RULE. Small things end before big ones. A zone's detail range
// (zone_air_core.ts) is how far real geometry is drawn at all, and inside it
// each size class of scenery spends only a share of that range: a boulder
// stops being geometry before a tree does, and a bush before a boulder. It is
// the same idea as a size-based object cull, the classic MMO draw distance,
// where what a thing is allowed to cost follows how many pixels it can still
// cover. The handoffs used to be authored distances (foliage_lod.ts rockFar
// and dressFar) written for a 700 yard range; with the range now 130 to 270
// yards those caps never bind, so every class ran the whole range and the
// classes no longer differed. A share of the range keeps them apart at every
// range a zone can ask for.
//
// THE SHARES ONLY APPLY WHERE A SPRITE TAKES OVER. On the sprite arm a rock or
// a bush hands over to a baked picture of itself at its swap
// (foliage_impostor.ts binds the very uniform the real instance collapses at,
// see foliage_collapse.ts), so pulling the swap in changes which of the two
// draws the thing and never whether it is drawn. Where nothing stands behind
// the real model (the lean arm, a sprite-arm build whose bake failed, any
// dressing kind with no sprite) the class keeps the whole range: at the
// range's edge the layered haze is still thin, so an early cut there would be
// scenery popping out of clear air.
//
// Buildings and trees are the big things and keep the whole range. Trees have
// their own handoff law (foliage_impostor_core.ts spriteSwapDistance) and
// buildings die with the detail horizon (foliage_frame_windows_core.ts
// buildingSwap); neither reads this module.
//
// Pure core contract: no three import, no DOM, no clocks, no randomness.
// Registered in RENDER_PURE_CORES (tests/architecture.test.ts); tested by
// tests/size_range_core.test.ts.

/** Rocks spend three quarters of the range as real geometry. */
export const ROCK_RANGE_SHARE = 0.75;

/** Bushes are the smallest class with a sprite and spend the least. */
export const DRESSING_RANGE_SHARE = 0.55;

/** No class hands over nearer than its floor, however short the range. A
 *  sprite is a flat picture, and a share of the Wraithwood's 130 yards would
 *  put bushes on sprites 50 yards from the player, where a bush is still big
 *  enough on screen to read as one. Where the range itself is shorter than
 *  the floor (the entry ramp, ground still being built) the class keeps the
 *  whole range, exactly as it did before the shares existed. */
export const ROCK_RANGE_FLOOR = 110;
export const DRESSING_RANGE_FLOOR = 90;

/**
 * How far one size class may reach as real geometry this frame. `fogLimit` is
 * the live foliage cull (foliage_lod.ts foliageFogLimit), the far edge of
 * everything real. `spriteBacked` is whether a sprite is LIVE behind the swap
 * this frame, not whether the rows were built expecting one: a failed bake
 * leaves rows that expect a sprite with nothing behind them, and those must
 * keep the whole range.
 */
export function sizeClassReach(
  fogLimit: number,
  share: number,
  spriteBacked: boolean,
  floor = 0,
): number {
  if (!spriteBacked) return fogLimit;
  return Math.max(fogLimit * share, Math.min(fogLimit, floor));
}
