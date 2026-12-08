// The trophy fish: nine jeweled cousins of the game's own catches, so rare that
// landing one is an event. Declarative data only; the roll is
// FishingSchoolState.rollTrophy (professions/fishing_schools.ts).
//
// `oneIn` is the chance per fish landed out of ANY shoal or school of that water,
// whatever its prized catch. The vendor prices climb with the odds so that each
// water pays an angler about the same: under one silver a catch on average.

import type { FishingWaterKit } from './fishing_schools';

export interface TrophyFish {
  itemId: string;
  kit: FishingWaterKit;
  oneIn: number;
}

export const TROPHY_FISH: readonly TrophyFish[] = Object.freeze([
  { itemId: 'topaz_river_perch', kit: 'eastbrook_vale', oneIn: 500 },
  { itemId: 'opal_mirror_trout', kit: 'eastbrook_vale', oneIn: 1500 },
  { itemId: 'amethyst_deepbarb_catfish', kit: 'eastbrook_vale', oneIn: 6000 },
  { itemId: 'jade_marsh_pike', kit: 'mirefen_marsh', oneIn: 750 },
  { itemId: 'emerald_bog_eel', kit: 'mirefen_marsh', oneIn: 2500 },
  { itemId: 'ruby_hollowgill_sturgeon', kit: 'mirefen_marsh', oneIn: 10000 },
  { itemId: 'sapphire_frostgill_trout', kit: 'thornpeak_heights', oneIn: 1000 },
  { itemId: 'garnet_slatefin_carp', kit: 'thornpeak_heights', oneIn: 4000 },
  { itemId: 'diamond_stillmere_salmon', kit: 'thornpeak_heights', oneIn: 15000 },
] as const);

export const TROPHY_FISH_IDS: readonly string[] = TROPHY_FISH.map((f) => f.itemId);

export function isTrophyFish(itemId: string): boolean {
  return TROPHY_FISH_IDS.includes(itemId);
}
