// The Riftforged Band copy: mint, rebuild and load-sanitize its per-copy
// payload. The ONLY writer of a band's rolled stats (the legacy
// rift/progression.ts rebuildRolledStats is the same contract for the old
// shells): rolled.stats is always re-derived from instance.riftBand, the
// copy's loot-quality tier and its ring enchant, never trusted from JSONB or
// the wire.
import { ENCHANTS, type EnchantDef } from '../content/enchants';
import { ITEMS } from '../data';
import { cloneItemProvenance, isItemGuid, isLoadableItemProvenance } from '../item_provenance';
import { lootQualityTier } from '../loot_quality/core';
import { cloneLootQuality } from '../loot_quality/types';
import type { ItemInstancePayload } from '../types';
import {
  RIFTFORGED_BAND_ITEM_ID,
  type RiftforgedBandState,
  riftforgedBandStats,
  sanitizeRiftforgedBandState,
} from './riftforged_band';

/** The ring enchant a band copy may carry (the legacy band rule): a known
 *  ring enchant that is not Perfected-only. */
function bandEnchant(instance: ItemInstancePayload): EnchantDef | undefined {
  if (instance.enchant === undefined) return undefined;
  const enchant = ENCHANTS[instance.enchant];
  if (!enchant || enchant.itemSlot !== ITEMS[RIFTFORGED_BAND_ITEM_ID]?.slot) return undefined;
  return enchant.requiresPerfected === true ? undefined : enchant;
}

/** Rebuild `instance.rolled` from its band record. No-op without a record. */
export function rebuildRiftforgedBandStats(instance: ItemInstancePayload): void {
  const band = instance.riftBand;
  if (!band) return;
  const stats = riftforgedBandStats(band, lootQualityTier(instance));
  const enchant = bandEnchant(instance);
  if (enchant) {
    for (const [stat, value] of Object.entries(enchant.statBonus)) {
      if (value === undefined) continue;
      stats[stat] = (stats[stat] ?? 0) + value;
    }
  }
  instance.rolled = { quality: 'epic', stats };
}

export function isRiftforgedBandInstance(itemId: string, instance?: ItemInstancePayload): boolean {
  return itemId === RIFTFORGED_BAND_ITEM_ID && !!instance?.riftBand;
}

/** Mint a fresh rank C band for `ownerId`, carrying the Frame's masterwork
 *  mark and loot-quality descriptor. */
export function createRiftforgedBandInstance(
  ownerId: number,
  frame?: ItemInstancePayload,
): ItemInstancePayload {
  const state: RiftforgedBandState = {
    rank: 'C',
    gems: [null, null, null, null],
    ...(frame?.rolled?.masterwork === true && { masterwork: true as const }),
  };
  const instance: ItemInstancePayload = { boundTo: ownerId, riftBand: state };
  const lootQuality = cloneLootQuality(frame?.lootQuality);
  if (lootQuality) instance.lootQuality = lootQuality;
  rebuildRiftforgedBandStats(instance);
  return instance;
}

/** Rebuild a persisted band copy from bounded inputs. A missing or corrupt
 *  band record rebuilds as an empty rank C band (never a statless shell: the
 *  bare id would still count as "holding a band" and block a fresh Core and
 *  forge while every Forge op refused it). Its gems are not recoverable. */
export function sanitizeRiftforgedBandInstance(
  input: ItemInstancePayload,
  ownerId: number,
): ItemInstancePayload {
  const state: RiftforgedBandState = sanitizeRiftforgedBandState(input.riftBand) ?? {
    rank: 'C',
    gems: [null, null, null, null],
  };
  const clean: ItemInstancePayload = {
    boundTo: ownerId,
    ...(input.locked === true && { locked: true }),
    ...(bandEnchant(input) && { enchant: input.enchant }),
    riftBand: state,
  };
  const lootQuality = cloneLootQuality(input.lootQuality);
  if (lootQuality) clean.lootQuality = lootQuality;
  if (isItemGuid(input.guid)) clean.guid = input.guid;
  if (isLoadableItemProvenance(input.provenance))
    clean.provenance = cloneItemProvenance(input.provenance);
  rebuildRiftforgedBandStats(clean);
  return clean;
}
