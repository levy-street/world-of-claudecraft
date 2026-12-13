// School of fish content: what swims in which water, what the prized catch of a
// school can be, and how many schools each zone keeps up. Declarative data only;
// the mechanics live in src/sim/professions/fishing_schools.ts.

/** The catch-table column (content/items.ts FISHING_TABLES_BY_BAND) a water draws
 *  its regular fish, junk, empty hooks and koi from. */
export type FishingWaterKit = 'eastbrook_vale' | 'mirefen_marsh' | 'thornpeak_heights';

/** How much more fishing skill a catch from a shoal or school teaches than the
 *  shipped per-catch schedule (professions/fishing.ts FISHING_GAIN_SCHEDULE).
 *  Applied on top of the schedule, after its water ceiling and junk cutoff, so
 *  a catch that teaches nothing still teaches nothing. Sized so the climb from
 *  0 to 200 drops from about 10.9 to about 7.3 hours of casting. */
export const FISHING_SCHOOL_GAIN_MULT = 1.5;

/** The survey grid of content/fishing_school_water.ts, in yards. */
export const FISHING_WATER_CELL = 3;

/** A prized catch and how much of a zone's schools carry it. */
export interface PrizedCatchRow {
  itemId: string;
  weight: number;
}

/** The rod tier each prized catch demands. The fishing skill it demands is the
 *  shipped catch-band threshold of the same rung (band = tier - 1), so a school
 *  asks for exactly what the rod ladder already asks for. */
export const PRIZED_CATCH_ROD_TIER: Readonly<Record<string, number>> = Object.freeze({
  raw_mirror_trout: 1,
  raw_bog_eel: 2,
  raw_stonescale_carp: 3,
  raw_deepbarb_catfish: 4,
  raw_hollowgill_sturgeon: 5,
  raw_stillmere_salmon: 6,
});

/** The two regular fish of each kit, the plentiful one first. The second is the
 *  prized catch of that kit's plain schools. */
export const KIT_FISH: Readonly<Record<FishingWaterKit, readonly [string, string]>> = Object.freeze(
  {
    eastbrook_vale: ['raw_river_perch', 'raw_mirror_trout'],
    mirefen_marsh: ['raw_marsh_pike', 'raw_bog_eel'],
    thornpeak_heights: ['raw_frostgill_trout', 'raw_stonescale_carp'],
  } as const,
);

export interface FishingSchoolZone {
  kit: FishingWaterKit;
  /** Schools kept up at once. */
  live: number;
  /** Weighted prized catches. The kit's own fish must be a row: it is the plain
   *  school the first slot of every zone always holds. */
  prized: readonly PrizedCatchRow[];
}

const TUTORIAL: readonly PrizedCatchRow[] = [{ itemId: 'raw_mirror_trout', weight: 1 }];
const STARTER: readonly PrizedCatchRow[] = [
  { itemId: 'raw_mirror_trout', weight: 70 },
  { itemId: 'raw_bog_eel', weight: 22 },
  { itemId: 'raw_stonescale_carp', weight: 8 },
];
const MARSH: readonly PrizedCatchRow[] = [
  { itemId: 'raw_bog_eel', weight: 55 },
  { itemId: 'raw_stonescale_carp', weight: 18 },
  { itemId: 'raw_deepbarb_catfish', weight: 14 },
  { itemId: 'raw_hollowgill_sturgeon', weight: 8 },
  { itemId: 'raw_stillmere_salmon', weight: 5 },
];
const TEMPERATE: readonly PrizedCatchRow[] = [
  { itemId: 'raw_mirror_trout', weight: 45 },
  { itemId: 'raw_bog_eel', weight: 18 },
  { itemId: 'raw_stonescale_carp', weight: 12 },
  { itemId: 'raw_deepbarb_catfish', weight: 13 },
  { itemId: 'raw_hollowgill_sturgeon', weight: 8 },
  { itemId: 'raw_stillmere_salmon', weight: 4 },
];
// Frostveil and the Amberfall inherit the mountain fish Thornpeak used to hold.
const COLD: readonly PrizedCatchRow[] = [
  { itemId: 'raw_stonescale_carp', weight: 55 },
  { itemId: 'raw_deepbarb_catfish', weight: 20 },
  { itemId: 'raw_hollowgill_sturgeon', weight: 15 },
  { itemId: 'raw_stillmere_salmon', weight: 10 },
];

/** Every zone that holds schools. Thornpeak Heights is absent on purpose. */
export const FISHING_SCHOOL_ZONES: Readonly<Record<string, FishingSchoolZone>> = Object.freeze({
  proving_shore: { kit: 'eastbrook_vale', live: 2, prized: TUTORIAL },
  eastbrook_vale: { kit: 'eastbrook_vale', live: 6, prized: STARTER },
  farshore_isle: { kit: 'eastbrook_vale', live: 4, prized: STARTER },
  mirefen_marsh: { kit: 'mirefen_marsh', live: 3, prized: MARSH },
  veiled_hollow: { kit: 'eastbrook_vale', live: 6, prized: TEMPERATE },
  drakelands: { kit: 'eastbrook_vale', live: 6, prized: TEMPERATE },
  palmreach: { kit: 'eastbrook_vale', live: 6, prized: TEMPERATE },
  evergarden: { kit: 'eastbrook_vale', live: 5, prized: TEMPERATE },
  galecrest: { kit: 'eastbrook_vale', live: 5, prized: TEMPERATE },
  willowfen: { kit: 'mirefen_marsh', live: 6, prized: MARSH },
  wraithwood: { kit: 'mirefen_marsh', live: 5, prized: MARSH },
  nightbloom: { kit: 'mirefen_marsh', live: 6, prized: MARSH },
  frostveil: { kit: 'thornpeak_heights', live: 5, prized: COLD },
  amberfall: { kit: 'thornpeak_heights', live: 6, prized: COLD },
});

/** The table column a zone's water draws, the Vale's for an unlisted zone. */
export function fishingKitForZone(zoneId: string): FishingWaterKit {
  if (Object.hasOwn(FISHING_SCHOOL_ZONES, zoneId)) return FISHING_SCHOOL_ZONES[zoneId].kit;
  return zoneId === 'thornpeak_heights' ? 'thornpeak_heights' : 'eastbrook_vale';
}
