// The Wanted tab's "not on the market" filter: which family each material
// belongs to (herbs, ore, metal and bars, ...) and the search + family filter
// over the strip. Pure and DOM-free (registered in tests/architecture.test.ts
// UI_PURE_CORES); the painter (market_orders_panel.ts) injects the localized
// item name and family label, so a Vitest drives every branch with plain data.
//
// A material's family is DERIVED from the content tables that make it a
// material wherever one says what it is (the gathering node it grows on, the
// fine grade of a node yield, a farm crop, a fishing catch, a corpse-harvest
// component), so new gathered content lands in the right family with no edit
// here. Bought, dropped, and crafted materials carry no such fact, so they sit
// in the explicit table below; anything in neither lands in 'other'.
//
// The search matches the starts of words in the localized item name and the
// localized family label, so "herb" finds every herb and "ore" finds the ores
// but not Core of the Last Flame, in the player's own language.

import { FARM_MATERIAL_ITEM_IDS } from '../sim/content/farm_crops';
import { FISHING_TABLES_BY_BAND } from '../sim/content/items';
import { HARVEST_COMPONENT_ITEMS, HARVEST_COMPONENT_SPECIMENS } from '../sim/content/professions';
import { NODE_MATERIAL_TABLE } from '../sim/professions/gathering_materials';
import { MATERIAL_GRADES } from '../sim/professions/material_grades';
import type { ItemDef } from '../sim/types';

/** The strip's families, in the order the filter chips show them. */
export const MATERIAL_FAMILIES = [
  'herb',
  'ore',
  'metal',
  'wood',
  'leather',
  'cloth',
  'beast',
  'fish',
  'cooking',
  'arcane',
  'parts',
  'other',
] as const;

export type MaterialFamily = (typeof MATERIAL_FAMILIES)[number];

/** Corpse-harvest component keys (content/professions.ts) to families. */
const HARVEST_FAMILY: Readonly<Record<string, MaterialFamily>> = {
  hide: 'leather',
  silk: 'cloth',
  cloth: 'cloth',
  meat: 'cooking',
  fang: 'beast',
  claw: 'beast',
  tusk: 'beast',
  horn: 'beast',
  gills: 'beast',
  venomSac: 'beast',
};

/** Materials no content table classifies: bought, dropped, or crafted parts.
 *  Data, not logic: one row per id. A smelted bar is metal, never ore. */
const EXPLICIT_FAMILY: Readonly<Record<string, MaterialFamily>> = {
  arcanite_bar: 'metal',
  duskforged_billet: 'metal',
  forgefold_plating: 'metal',
  resonant_links: 'metal',
  resonant_steel: 'metal',
  smithing_flux: 'metal',
  resonant_timber: 'wood',
  cracked_wyrm_scale: 'leather',
  emberwing_cinderscale: 'leather',
  old_cragmaws_pelt: 'leather',
  resonant_hide: 'leather',
  tanning_agent: 'leather',
  wyrmhide_cording: 'leather',
  bandit_bandana: 'cloth',
  linen_scrap: 'cloth',
  resonant_thread: 'cloth',
  spool_of_thread: 'cloth',
  sunspun_bolt: 'cloth',
  bone_fragments: 'beast',
  cracked_ogre_tusk: 'beast',
  spider_leg: 'beast',
  tallow_candle: 'beast',
  cooking_salt: 'cooking',
  seasoned_stock: 'cooking',
  arcane_dust: 'arcane',
  arcane_essence: 'arcane',
  arcane_shard: 'arcane',
  lucent_reagent: 'arcane',
  cogwheel_blank: 'parts',
  glass_vial: 'parts',
  precision_chassis: 'parts',
  prismglass_setting: 'parts',
  quickening_catalyst: 'parts',
  sablewax_vellum: 'parts',
};

/** A material that belongs on the strip but under no type chip (farm
 *  produce, seeds, and soil: rarely sold, so a chip of its own was noise).
 *  It shows under All and is found by name. */
const UNTYPED = null;

let derived: Map<string, MaterialFamily | null> | null = null;

/** The table-derived families, built once on first use. */
function derivedFamilies(): Map<string, MaterialFamily | null> {
  if (derived) return derived;
  const out = new Map<string, MaterialFamily | null>();
  const set = (id: string, family: MaterialFamily | null) => {
    if (!out.has(id)) out.set(id, family);
  };
  for (const [node, byZone] of Object.entries(NODE_MATERIAL_TABLE)) {
    const family: MaterialFamily = node === 'herb' ? 'herb' : node === 'ore' ? 'ore' : 'wood';
    for (const row of Object.values(byZone)) set(row.itemId, family);
  }
  // A fine grade belongs where its base yield does (Fine Iron Ore is ore).
  for (const [baseId, row] of Object.entries(MATERIAL_GRADES)) {
    const family = out.get(baseId);
    if (family) set(row.fineItemId, family);
  }
  for (const id of FARM_MATERIAL_ITEM_IDS) set(id, UNTYPED);
  for (const band of FISHING_TABLES_BY_BAND) {
    for (const rows of Object.values(band)) {
      for (const row of rows) if (row.itemId) set(row.itemId, 'fish');
    }
  }
  for (const table of [HARVEST_COMPONENT_ITEMS, HARVEST_COMPONENT_SPECIMENS]) {
    for (const [component, id] of Object.entries(table)) {
      const family = HARVEST_FAMILY[component];
      if (family) set(id, family);
    }
  }
  derived = out;
  return out;
}

/** The family a material belongs to: null for an untyped one (farm goods),
 *  'other' when nothing classifies it. */
export function materialFamilyOf(itemId: string): MaterialFamily | null {
  const explicit = EXPLICIT_FAMILY[itemId];
  if (explicit) return explicit;
  const table = derivedFamilies();
  return table.has(itemId) ? (table.get(itemId) ?? null) : 'other';
}

/** The explicit table's ids, for the no-dead-rows pin. */
export function explicitFamilyIds(): string[] {
  return Object.keys(EXPLICIT_FAMILY);
}

export type UnlistedFamilyFilter = MaterialFamily | 'all';

export interface UnlistedFilterInput {
  items: readonly ItemDef[];
  query: string;
  family: UnlistedFamilyFilter;
  nameOf: (item: ItemDef) => string;
  familyLabel: (family: MaterialFamily) => string;
  familyOf?: (itemId: string) => MaterialFamily | null;
}

export interface UnlistedFamilyChip {
  family: UnlistedFamilyFilter;
  /** Items in this family that match the typed query. */
  count: number;
}

export interface UnlistedFilterResult {
  shown: ItemDef[];
  /** 'all' first, then each family with at least one material matching the
   *  typed query (a type with nothing to show would only add noise). The
   *  selected family always stays, so its chip never vanishes under the
   *  pointer while the player types or its last item gets listed. */
  chips: UnlistedFamilyChip[];
  total: number;
  /** True when a query or family narrows the strip. */
  filtering: boolean;
}

/** Scripts written without spaces between words: word starts mean nothing
 *  there, so a term in one of them matches anywhere in the name. */
const UNSPACED_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

/** Lowercased text split into words on spaces and punctuation. */
function wordsOf(text: string): string[] {
  return text.split(/[\s\p{P}\p{S}]+/u).filter((w) => w !== '');
}

/** Every typed term starts one of the words (name or type label), so "ore"
 *  finds Iron Ore but not Core of the Last Flame, and "fine herb" finds Fine
 *  Goldleaf Herb. An unspaced-script term matches anywhere in the name. */
function matchesTerms(terms: readonly string[], words: readonly string[], name: string): boolean {
  return terms.every((term) =>
    UNSPACED_SCRIPT.test(term)
      ? name.includes(term) || words.some((w) => w.includes(term))
      : words.some((w) => w.startsWith(term)),
  );
}

/** Filter the strip by the typed query and the picked family. */
export function filterUnlisted(input: UnlistedFilterInput): UnlistedFilterResult {
  const familyOf = input.familyOf ?? materialFamilyOf;
  const q = input.query.trim().toLocaleLowerCase();
  const terms = q === '' ? [] : wordsOf(q);
  const labelWords = new Map<MaterialFamily, string[]>();
  const queryHits = (item: ItemDef, family: MaterialFamily | null): boolean => {
    if (terms.length === 0) return true;
    let label: string[] = [];
    if (family !== null) {
      const cached = labelWords.get(family);
      label = cached ?? wordsOf(input.familyLabel(family).toLocaleLowerCase());
      if (!cached) labelWords.set(family, label);
    }
    const name = input.nameOf(item).toLocaleLowerCase();
    return matchesTerms(terms, [...wordsOf(name), ...label], name);
  };
  const counts = new Map<MaterialFamily, number>();
  let allCount = 0;
  const shown: ItemDef[] = [];
  for (const item of input.items) {
    const family = familyOf(item.id);
    if (!queryHits(item, family)) continue;
    allCount++;
    if (family !== null) counts.set(family, (counts.get(family) ?? 0) + 1);
    if (input.family === 'all' || input.family === family) shown.push(item);
  }
  const chips: UnlistedFamilyChip[] = [{ family: 'all', count: allCount }];
  for (const family of MATERIAL_FAMILIES) {
    const count = counts.get(family) ?? 0;
    if (count === 0 && input.family !== family) continue;
    chips.push({ family, count });
  }
  return {
    shown,
    chips,
    total: input.items.length,
    filtering: q !== '' || input.family !== 'all',
  };
}
