// Per-copy Perfecting contributions are immutable for the new raid collections.
// Swaps remove the old piece's exact contribution and apply the other piece's
// own saved profile. Existing Masterwrought tuning remains source level 28.
//
// A Perfected Crucible collection piece reads as the WHOLE item at
// COLLECTION_PERFECTING_SOURCE_INCREASE item levels above its craft: the
// frozen per-copy primary record (`perfectingBonus`, baked into rolled.stats
// at the rank-4 stamp and moved exactly by swaps) carries the primary lines,
// and perfectedCollectionTopUp below derives everything else from the def
// (ratings, flat armor, Spell and Healing Power, plus the primary difference
// for a copy minted under an earlier, smaller increase). The top-up is never
// stored: it follows the `perfected` flag through the shared active-stats
// projection (item_instance_stats.ts), so combat, tooltips and comparison
// read one number, swaps carry it with the flag, and copies Perfected before
// this rule existed are lifted with no save migration.
import {
  CRUCIBLE_COLLECTION_RECIPE_LEVEL,
  crucibleCollectionForItem,
} from '../content/crucible_collections';
import {
  PRIMARY_STATS,
  primaryStatBudget,
  QUALITY_ILVL_BONUS,
  slotStatMultForItem,
  TWOHAND_STAT_MULT,
  tierDeltaStats,
} from '../item_budget';
import type { CoreStats, ItemDef, ItemInstancePayload } from '../types';
import type { ProfessionRecipeRecord } from './types';

export const PERFECTED_SOURCE_LEVEL = 28;
export const COLLECTION_PERFECTING_SOURCE_INCREASE = 6;
export const MAX_PERFECTING_BONUS_STAT = 10000;

function budgetAtSource(def: ItemDef, sourceLevel: number): number {
  const ilvl = Math.max(1, sourceLevel + (QUALITY_ILVL_BONUS[def.quality ?? 'common'] ?? 0));
  const base = primaryStatBudget(ilvl, def.quality, def.slot, slotStatMultForItem(def));
  return def.kind === 'weapon' && def.hand === 'twohand'
    ? Math.round(base * TWOHAND_STAT_MULT)
    : base;
}

export function perfectedBonusStats(
  def: ItemDef,
  recipe: Pick<ProfessionRecipeRecord, 'level'>,
): Partial<CoreStats> | null {
  if (!def.slot || !def.stats) return null;
  const profile: Partial<CoreStats> = {};
  for (const stat of PRIMARY_STATS) {
    const value = def.stats[stat] ?? 0;
    if (value > 0) profile[stat] = value;
  }
  if (Object.keys(profile).length === 0) return null;
  const target = crucibleCollectionForItem(def.id)
    ? recipe.level + COLLECTION_PERFECTING_SOURCE_INCREASE
    : PERFECTED_SOURCE_LEVEL;
  // Model-aware (item_budget.ts, the stamina baseline model): the line delta
  // over the profile's offense identity plus, for a caster piece, the growth of
  // its free stamina baseline between the two source levels.
  return tierDeltaStats(profile, budgetAtSource(def, recipe.level), budgetAtSource(def, target));
}

/** The line budget on each side of the Perfecting bump, for the stamina guard. */
export function perfectedLineBudgets(
  def: ItemDef,
  recipe: Pick<ProfessionRecipeRecord, 'level'>,
): { before: number; after: number } | null {
  if (!def.slot || !def.stats) return null;
  const target = crucibleCollectionForItem(def.id)
    ? recipe.level + COLLECTION_PERFECTING_SOURCE_INCREASE
    : PERFECTED_SOURCE_LEVEL;
  return { before: budgetAtSource(def, recipe.level), after: budgetAtSource(def, target) };
}

/** Atomic load bound. Unknown top-level payload fields stay untouched. */
export function isValidPerfectingBonus(value: unknown): value is Partial<CoreStats> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(
    ([key, amount]) =>
      (PRIMARY_STATS as readonly string[]).includes(key) &&
      typeof amount === 'number' &&
      Number.isSafeInteger(amount) &&
      amount >= 0 &&
      amount <= MAX_PERFECTING_BONUS_STAT,
  );
}

/** Mint only on collection copies, with no stat effect until they are Perfected. */
export function withPerfectingBonus(
  def: ItemDef | undefined,
  recipe: Pick<ProfessionRecipeRecord, 'level'>,
  payload: ItemInstancePayload,
): ItemInstancePayload {
  if (!def || !crucibleCollectionForItem(def.id) || payload.perfectingBonus !== undefined)
    return payload;
  return { ...payload, perfectingBonus: perfectedBonusStats(def, recipe) ?? {} };
}

// The non-primary item lines a Perfected collection piece scales, keyed by
// the rolled.stats key the recalc merge reads (entity.ts recalcPlayerStats):
// the def's flat `healPower` lands as rolled `healingPower`.
const COLLECTION_SCALED_LINES: readonly (readonly [string, (def: ItemDef) => number])[] = [
  ['armor', (def) => def.stats?.armor ?? 0],
  ['critRating', (def) => def.critRating ?? 0],
  ['hasteRating', (def) => def.hasteRating ?? 0],
  ['spellPower', (def) => def.spellPower ?? 0],
  ['healingPower', (def) => def.healPower ?? 0],
];

/** The full Perfected delta of a Crucible collection piece over its crafted
 *  self: the primary lines at the raised source level (perfectedBonusStats),
 *  and every other budgeted line grown by the same primary-budget ratio the
 *  item model applies between the two item levels. Null off-collection. */
export function perfectedCollectionProfile(def: ItemDef): Record<string, number> | null {
  if (!crucibleCollectionForItem(def.id) || !def.slot || !def.stats) return null;
  const level = CRUCIBLE_COLLECTION_RECIPE_LEVEL;
  const profile: Record<string, number> = {};
  // A zero primary share (the largest-remainder pass can leave one) is no line.
  for (const [stat, value] of Object.entries(perfectedBonusStats(def, { level }) ?? {})) {
    if (value) profile[stat] = value;
  }
  const before = budgetAtSource(def, level);
  const growth = budgetAtSource(def, level + COLLECTION_PERFECTING_SOURCE_INCREASE) / before - 1;
  for (const [key, read] of COLLECTION_SCALED_LINES) {
    const delta = Math.round(read(def) * growth);
    if (delta !== 0) profile[key] = (profile[key] ?? 0) + delta;
  }
  return profile;
}

/** What a Perfected collection copy adds ON TOP of its rolled.stats: the
 *  profile above minus the primary record already baked there. Undefined
 *  for an unperfected or off-collection copy. A Perfected copy with no
 *  record (unreachable for a collection copy: the first attempt mints one)
 *  is read as having baked the current primary formula. */
export function perfectedCollectionTopUp(
  def: ItemDef | undefined,
  instance: ItemInstancePayload | undefined,
): Record<string, number> | undefined {
  if (!def || instance?.perfected !== true) return undefined;
  const profile = perfectedCollectionProfile(def);
  if (!profile) return undefined;
  const baked: Partial<Record<string, number>> =
    instance.perfectingBonus ??
    perfectedBonusStats(def, { level: CRUCIBLE_COLLECTION_RECIPE_LEVEL }) ??
    {};
  const topUp: Record<string, number> = {};
  for (const key of new Set([...Object.keys(profile), ...Object.keys(baked)])) {
    const delta = (profile[key] ?? 0) - (baked[key] ?? 0);
    if (delta !== 0) topUp[key] = delta;
  }
  return topUp;
}
