// How large the scattered trees stand, and the dimensions the camera fade
// tests them by. Pure numbers (no Three, no DOM), split out of foliage.ts
// under the monolith ratchet; foliage.ts multiplies its species' base scales
// by WORLD_TREE_SCALE and builds each tree's fade record through treeFadeDims.

/**
 * How much larger than their GLBs' authored size the scattered trees stand.
 * 1: as authored. A quarter larger (1.25) was tried so a forest would stand
 * over the player instead of reading as a shrubbery, and it does look grander,
 * but side by side it read worse on every view of a tour of the zones: the
 * larger crowns cover the sea, the sky and the far country those views are
 * made of. Set back to 1 on the owner's call. The dial stays, display only: the sim's trunk collider
 * (sim/decoration_collider.ts, 0.55 yards per unit scale) is not scaled, so a
 * value much past 1.25 would let a player stand inside the drawn bark. The
 * sprite impostors and the shadow clones read the same base scale, so every
 * LOD moves together.
 */
export const WORLD_TREE_SCALE = 1;

/** A tree's nominal height in yards per unit decoration scale, before
 *  WORLD_TREE_SCALE (the figure the sim's trunk collider tops out at). */
export const TREE_NOMINAL_HEIGHT = 7.5;

/**
 * A species' crown as fractions of the tree's drawn height: its radius, and
 * how far up the trunk it starts. Feeds the camera fade's canopy test
 * (tree_hide_fade.ts); kept on the small side of each model's real crown, so a
 * tree fades when its foliage is squarely in the way, not when a twig clips
 * the boom. Unset on a bare tree.
 */
export interface TreeCanopy {
  radius: number;
  base: number;
}

/** The fade record's heights and crown for one scattered tree standing on
 *  `ground` at decoration scale `scale`. */
export function treeFadeDims(
  ground: number,
  scale: number,
  canopy: TreeCanopy | undefined,
): { topY: number; canopyR?: number; canopyBaseY?: number } {
  const height = TREE_NOMINAL_HEIGHT * scale * WORLD_TREE_SCALE;
  if (!canopy) return { topY: ground + height };
  return {
    topY: ground + height,
    canopyR: canopy.radius * height,
    canopyBaseY: ground + canopy.base * height,
  };
}
