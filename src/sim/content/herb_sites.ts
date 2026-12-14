// Herb nodes: how many grow in each zone and which of the three herbs they are.
// The same rules as the tree and vein nodes (wood_sites.ts, ore_sites.ts): eight
// sites a zone, a 30 yard circle each, and the same per-zone mix. Herbs grow on open
// grassy plains: the survey (scripts/herb/survey_herb_sites.ts) reads the ground the
// terrain itself paints, so a snowfield, a desert crust or a volcanic waste never
// holds one. Declarative data only; the mechanics live in
// src/sim/professions/wood_trees.ts (one engine runs all three) and the surveyed
// ground in herb_site_spots.ts.

/** A node's site is a circle 30 yards across; its herb grows somewhere inside. */
export const HERB_SITE_RADIUS = 15;
export const HERB_SITES_PER_ZONE = 8;

export type HerbTier = 1 | 2 | 3;

/** The herb each tier of patch gives, anywhere in the world. silverleaf_herb is
 *  shown to players as Sheenleaf Herb. */
export const HERB_BY_TIER: Readonly<Record<HerbTier, string>> = Object.freeze({
  1: 'silverleaf_herb',
  2: 'goldleaf_herb',
  3: 'sunpetal_herb',
});

export interface HerbZone {
  /** Chance of each tier, in percent, summing to 100. */
  mix: readonly [number, number, number];
  /** Herbs never drop below this many at once; every site can be up. */
  min: number;
}

const WILDS: HerbZone = { mix: [10, 30, 60], min: 4 };

/** Every zone with herb patches: the tree and vein tables' zones and mixes. The
 *  Proving Shore tutorial has none on purpose. */
export const HERB_ZONES: Readonly<Record<string, HerbZone>> = Object.freeze({
  eastbrook_vale: { mix: [90, 10, 0], min: 6 },
  farshore_isle: { mix: [90, 10, 0], min: 6 },
  mirefen_marsh: { mix: [25, 75, 0], min: 6 },
  thornpeak_heights: { mix: [0, 15, 85], min: 6 },
  veiled_hollow: WILDS,
  drakelands: WILDS,
  frostveil: WILDS,
  amberfall: WILDS,
  willowfen: WILDS,
  nightbloom: WILDS,
  wraithwood: WILDS,
  palmreach: WILDS,
  evergarden: WILDS,
  galecrest: WILDS,
});

/** Every herb a zone can grow, lowest first. */
export function herbTiersOf(zoneId: string): readonly HerbTier[] {
  const mix = HERB_ZONES[zoneId]?.mix ?? [0, 0, 0];
  return ([1, 2, 3] as const).filter((tier) => mix[tier - 1] > 0);
}
