// Tree nodes: how many grow in each zone and which of the three woods they are.
// Declarative data only; the mechanics live in src/sim/professions/wood_trees.ts and
// the surveyed ground in wood_site_spots.ts.

/** A node's site is a circle 30 yards across; its tree grows somewhere inside. */
export const WOOD_SITE_RADIUS = 15;
export const WOOD_SITES_PER_ZONE = 8;
/** A tree node grows among natural trees, never under their branches (yards). */
export const NATURAL_TREE_CLEAR = 8;
export const NATURAL_TREE_REACH = 20;

export type WoodTier = 1 | 2 | 3;

/** The log each tier of tree gives, anywhere in the world. */
export const WOOD_BY_TIER: Readonly<Record<WoodTier, string>> = Object.freeze({
  1: 'ironbark_log',
  2: 'ashwood_log',
  3: 'elderwood_log',
});

export interface WoodZone {
  /** Chance of each tier, in percent, summing to 100. */
  mix: readonly [number, number, number];
  /** Trees never drop below this many at once; every site can be up. */
  min: number;
}

const WILDS: WoodZone = { mix: [10, 30, 60], min: 4 };

/** Every zone with tree nodes. The Proving Shore tutorial has none on purpose. */
export const WOOD_ZONES: Readonly<Record<string, WoodZone>> = Object.freeze({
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

/** The tier most of a zone's trees are: what its site rows carry at rest. */
export function homeWoodTier(zoneId: string): WoodTier {
  const mix = WOOD_ZONES[zoneId].mix;
  return (mix.indexOf(Math.max(...mix)) + 1) as WoodTier;
}

/** Every wood a zone can grow, lowest first. */
export function woodTiersOf(zoneId: string): readonly WoodTier[] {
  const mix = WOOD_ZONES[zoneId]?.mix ?? [0, 0, 0];
  return ([1, 2, 3] as const).filter((tier) => mix[tier - 1] > 0);
}
