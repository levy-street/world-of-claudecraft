// Riftforged Band recipes (docs/design/riftforged-band.md): the Jewelcrafting
// Band Frame and Bezel Clasp, the three Inscription Rift Settings and the
// Enchanting Releasing Sigil. Appended at the END of ALL_RECIPES
// (content/recipes.ts) so no earlier recipe position moves.
//
// Every Rift Essence line carries noDiscount: the spec charges essence at
// full price on every recipe, so no reagent-saving perk may shave it
// (pinned by tests/riftforged_crafting.test.ts). The ordinary lines keep the
// usual discounts. Stations follow each craft's teaching home: jewelcrafting
// 'forge', inscription 'apothecary', enchanting 'toolworks'.
import type { ProfessionRecipeRecord } from '../../professions/types';
import {
  BEZEL_CLASP_ITEM_ID,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_SETTING_ITEM_IDS,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
} from '../../rift/riftforged_band';
import { RIFT_ESSENCE_ITEM_ID } from './items';

export const RIFTFORGED_BAND_RECIPES: ProfessionRecipeRecord[] = [
  // Jewelcrafting tier 2. Fine Osmium Ore (fine_thorium_ore) only: a recipe
  // never lists a base material beside its fine grade.
  {
    id: 'recipe_riftforged_band_frame',
    professionId: 'jewelcrafting',
    resultItemId: RIFTFORGED_BAND_FRAME_ITEM_ID,
    resultCount: 1,
    reagents: [
      { itemId: 'fine_thorium_ore', count: 6 },
      { itemId: RIFT_ESSENCE_ITEM_ID, count: 10, noDiscount: true },
    ],
    skillReq: 50,
    itemLevelBudget: 20,
    level: 15,
    acquisition: ['trainer'],
    stationType: 'forge',
  },
  {
    id: 'recipe_bezel_clasp',
    professionId: 'jewelcrafting',
    resultItemId: BEZEL_CLASP_ITEM_ID,
    resultCount: 1,
    reagents: [
      { itemId: 'thorium_ore', count: 2 },
      { itemId: 'smithing_flux', count: 1 },
      { itemId: 'arcane_dust', count: 2 },
    ],
    skillReq: 50,
    itemLevelBudget: 20,
    level: 15,
    acquisition: ['trainer'],
    stationType: 'forge',
  },
  // Inscription tiers 3 / 4 / 5: essence plus the sunpetal grimoire's ink
  // register (the craft's own high-tier reagents).
  {
    id: 'recipe_rift_setting_b',
    professionId: 'inscription',
    resultItemId: RIFT_SETTING_ITEM_IDS.B,
    resultCount: 1,
    reagents: [
      { itemId: RIFT_ESSENCE_ITEM_ID, count: 20, noDiscount: true },
      { itemId: 'sunpetal_herb', count: 1 },
      { itemId: 'arcane_essence', count: 2 },
      { itemId: 'glass_vial', count: 1 },
    ],
    skillReq: 75,
    itemLevelBudget: 20,
    level: 20,
    acquisition: ['trainer'],
    stationType: 'apothecary',
  },
  {
    id: 'recipe_rift_setting_a',
    professionId: 'inscription',
    resultItemId: RIFT_SETTING_ITEM_IDS.A,
    resultCount: 1,
    reagents: [
      { itemId: RIFT_ESSENCE_ITEM_ID, count: 30, noDiscount: true },
      { itemId: 'sunpetal_herb', count: 2 },
      { itemId: 'arcane_essence', count: 2 },
      { itemId: 'glass_vial', count: 1 },
    ],
    skillReq: 100,
    itemLevelBudget: 25,
    level: 25,
    acquisition: ['trainer'],
    stationType: 'apothecary',
  },
  {
    id: 'recipe_rift_setting_s',
    professionId: 'inscription',
    resultItemId: RIFT_SETTING_ITEM_IDS.S,
    resultCount: 1,
    reagents: [
      { itemId: RIFT_ESSENCE_ITEM_ID, count: 40, noDiscount: true },
      { itemId: 'sablewax_vellum', count: 1 },
      { itemId: 'sunpetal_herb', count: 2 },
      { itemId: 'arcane_essence', count: 2 },
      { itemId: 'glass_vial', count: 1 },
    ],
    skillReq: 125,
    itemLevelBudget: 25,
    level: 25,
    acquisition: ['trainer'],
    stationType: 'apothecary',
  },
  // Enchanting tier 2 at the toolworks (enchanting has no station of its own).
  {
    id: 'recipe_releasing_sigil',
    professionId: 'enchanting',
    resultItemId: RELEASING_SIGIL_ITEM_ID,
    resultCount: 1,
    reagents: [
      { itemId: 'arcane_essence', count: 3 },
      { itemId: 'arcane_dust', count: 4 },
    ],
    skillReq: 50,
    itemLevelBudget: 20,
    level: 15,
    acquisition: ['trainer'],
    stationType: 'toolworks',
  },
];
