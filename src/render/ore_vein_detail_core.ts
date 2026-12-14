// How much cosmetic detail the ore veins carry on each graphics preset (the vein
// models come from ore_vein_kit.ts). Pure, no three.js and no DOM; registered in
// RENDER_PURE_CORES (tests/architecture.test.ts).
//
// FAIRNESS. Both models share one silhouette, size, set of ore bands and colors, so
// which ore a vein holds reads the same on every preset. The higher presets only add
// richness: the fuller model (finer facets, more cracks) and more glints; the shared
// rock surface detail (worn_stone.ts) adds its own on High and up. The level follows
// the STATIC preset the player chose (ui_effects_profile.ts), never the FPS governor.

/** The preset tiers (ui_effects_profile.ts UiEffectsTier; a pure core imports nothing
 *  from src/game, so the four names are spelled here). */
export type OreVeinDetailTier = 'low' | 'medium' | 'high' | 'ultra';

export interface OreVeinDetail {
  /** Which model of the kit: the light one or the full one. */
  readonly model: 'lo' | 'hi';
  /** Glints on each vein (ore_glints.ts). */
  readonly glints: number;
}

export const ORE_VEIN_DETAIL: Readonly<Record<OreVeinDetailTier, OreVeinDetail>> = Object.freeze({
  low: { model: 'lo', glints: 5 },
  medium: { model: 'lo', glints: 8 },
  high: { model: 'hi', glints: 10 },
  ultra: { model: 'hi', glints: 14 },
});

export function oreVeinDetailFor(tier: OreVeinDetailTier): OreVeinDetail {
  return ORE_VEIN_DETAIL[tier];
}
