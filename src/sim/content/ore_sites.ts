// Ore vein nodes: how many stand in each zone and which of the three ores they hold.
// The same rules as the tree nodes (wood_sites.ts): eight sites a zone, a 30 yard
// circle each, and the same per-zone mix. Declarative data only; the mechanics live
// in src/sim/professions/wood_trees.ts (one engine runs trees and veins) and the
// surveyed ground in ore_site_spots.ts.

/** A node's site is a circle 30 yards across; its vein surfaces somewhere inside. */
export const ORE_SITE_RADIUS = 15;
export const ORE_SITES_PER_ZONE = 8;
/** A vein surfaces at the foot of high ground: within this reach (yards) the land
 *  climbs at least ORE_RELIEF_MIN above the spot, or turns too steep to walk. */
export const ORE_RELIEF_REACH = 18;
export const ORE_RELIEF_MIN = 4;

export type OreTier = 1 | 2 | 3;

/** The ore each tier of vein gives, anywhere in the world. thorium_ore is shown to
 *  players as Osmium Ore. */
export const ORE_BY_TIER: Readonly<Record<OreTier, string>> = Object.freeze({
  1: 'copper_ore',
  2: 'iron_ore',
  3: 'thorium_ore',
});

export interface OreZone {
  /** Chance of each tier, in percent, summing to 100. */
  mix: readonly [number, number, number];
  /** Veins never drop below this many at once; every site can be up. */
  min: number;
}

const WILDS: OreZone = { mix: [10, 30, 60], min: 4 };

/** Every zone with ore veins: the tree table's zones and mixes, ore for wood. The
 *  Proving Shore tutorial has none on purpose. */
export const ORE_ZONES: Readonly<Record<string, OreZone>> = Object.freeze({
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

/** Every ore a zone can surface, lowest first. */
export function oreTiersOf(zoneId: string): readonly OreTier[] {
  const mix = ORE_ZONES[zoneId]?.mix ?? [0, 0, 0];
  return ([1, 2, 3] as const).filter((tier) => mix[tier - 1] > 0);
}
