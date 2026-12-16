import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/sim/data';
import { effectiveQuality, isUniqueEquipped } from '../src/sim/equipment_rules';
import { itemInstanceLevel } from '../src/sim/item_level';
import {
  rebuildRiftforgedBandStats,
  sanitizeRiftforgedBandInstance,
} from '../src/sim/rift/riftforged_instance';
import type { InvSlot, ItemInstancePayload, RiftTier } from '../src/sim/types';
import { applyBagFilter, DEFAULT_BAG_FILTER } from '../src/ui/bag_filter';
import { bankSlotDisplayName } from '../src/ui/bank_item_name_core';
import { itemDisplayName } from '../src/ui/entity_i18n';
import { QUALITY_COLOR } from '../src/ui/icons';
import { itemCombatTooltipLines } from '../src/ui/item_combat_tooltip_view';
import {
  instanceBadgeLines,
  instanceTitleHtml,
  wornTooltipInstance,
} from '../src/ui/item_instance_tooltip';
import { wornItemCellParts } from '../src/ui/worn_item_cell_view';

const def = ITEMS.riftforged_band;
const name = 'Band of Transcendence';
function band(rank: RiftTier): ItemInstancePayload {
  return sanitizeRiftforgedBandInstance(
    {
      riftBand: { rank, gems: [null, null, null, null] },
      rolled: { quality: rank === 'S' ? 'epic' : 'legendary', stats: { sta: 999 } },
    },
    7,
  );
}

describe('the Legendary Riftforged Band', () => {
  it('derives Legendary quality and uniqueness from S rank on load and every rebuild, without bonus scaling', () => {
    const copy = band('S');
    expect(copy.rolled).toEqual({ quality: 'legendary', stats: { sta: 7 } });
    expect(effectiveQuality(def, copy)).toBe('legendary');
    expect(isUniqueEquipped(def, copy)).toBe(true);
    expect(itemInstanceLevel(def, copy)).toBe(38);
    if (!copy.riftBand) throw new Error('Expected a band');
    copy.riftBand.gems = [
      'rift_gem_amber_sss',
      'rift_gem_amber_sss',
      'rift_gem_azure_sss',
      'rift_gem_azure_sss',
    ];
    rebuildRiftforgedBandStats(copy);
    expect(copy.rolled).toEqual({
      quality: 'legendary',
      stats: { sta: 7, str: 16, hasteRating: 42 },
    });
    expect(itemInstanceLevel(def, copy)).toBe(54);
    expect(def.quality).toBe('epic');
    expect(def.name).toBe('Riftforged Band');
  });

  it('keeps the copy name, quality, sockets and spell on both sides of the worn tooltip projection', () => {
    const copy = band('S');
    const worn = wornTooltipInstance(copy);
    expect(worn?.riftBand).toEqual(copy.riftBand);
    expect(worn?.boundTo).toBeUndefined();
    for (const instance of [copy, worn]) {
      expect(wornItemCellParts(def, instance)).toMatchObject({
        name,
        ariaName: name,
        quality: 'legendary',
        color: QUALITY_COLOR.legendary,
      });
      expect(instanceTitleHtml(def, instance, itemDisplayName(def))).toBe(
        `<div class="tt-title" style="color:${QUALITY_COLOR.legendary}">${name}</div>`,
      );
      const html = itemCombatTooltipLines(def, instance);
      expect(html).toContain('Rank S');
      expect(html).not.toContain('Riftforged Band');
      expect(html).toContain('Watch Meadow');
      expect(html).toContain('10 sec');
      expect(html).toContain('15 min');
    }
  });

  it('shows the Masterwork seal from the current Frame separately from the Legendary quality', () => {
    const copy = band('S');
    if (!copy.riftBand) throw new Error('Expected a band');
    copy.riftBand.masterwork = true;
    rebuildRiftforgedBandStats(copy);
    expect(instanceBadgeLines(wornTooltipInstance(copy))).toContain('tt-masterwork-seal');
    expect(copy.rolled?.stats?.sta).toBe(8);
    delete copy.riftBand.masterwork;
    rebuildRiftforgedBandStats(copy);
    expect(instanceBadgeLines(wornTooltipInstance(copy))).not.toContain('tt-masterwork-seal');
    expect(copy.rolled?.stats?.sta).toBe(7);
    expect(copy.rolled?.quality).toBe('legendary');
  });

  it.each(['C', 'B', 'A'] as const)('keeps rank %s epic without the teleport', (rank) => {
    const copy = band(rank);
    expect(wornItemCellParts(def, copy)).toMatchObject({
      name: 'Riftforged Band',
      quality: 'epic',
    });
    expect(itemCombatTooltipLines(def, copy)).not.toContain('Watch Meadow');
  });

  it('finds a ranked copy by its displayed name and sorts by its actual quality', () => {
    const slot: InvSlot = { itemId: def.id, count: 1, instance: band('S') };
    const other: InvSlot = { itemId: 'wyrmfall_pendant', count: 1 };
    const lookup = (id: string) => ITEMS[id];
    expect(bankSlotDisplayName(def, slot)).toBe(name);
    expect(
      applyBagFilter([other, slot], lookup, { ...DEFAULT_BAG_FILTER, search: 'transcendence' }),
    ).toEqual([slot]);
    expect(
      applyBagFilter([other, slot], lookup, { ...DEFAULT_BAG_FILTER, sort: 'quality' }),
    ).toEqual([slot, other]);
  });
});
