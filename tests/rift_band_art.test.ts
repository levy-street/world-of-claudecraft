import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/sim/data';
import type { ItemInstancePayload, RiftTier } from '../src/sim/types';
import { iconDataUrl } from '../src/ui/icons';
import { itemWithBandIcon, RIFTWALK_ICON_ID, riftBandImageUrl } from '../src/ui/rift_band_art';
import { knownItemIconHtml } from '../src/ui/unknown_item_icon';

function copy(rank: RiftTier): ItemInstancePayload {
  return { riftBand: { rank, gems: [null, null, null, null] } };
}

describe('Riftforged Band artwork', () => {
  it.each([
    ['C', '/ui/items/riftforged_band.webp'],
    ['B', '/ui/rift/riftforged_band_b.webp'],
    ['A', '/ui/rift/riftforged_band_a.webp'],
    ['S', '/ui/rift/riftforged_band_s.webp'],
  ] as const)('shows the rank %s painting on the original item id', (rank, url) => {
    const base = ITEMS.riftforged_band;
    const item = itemWithBandIcon(base, copy(rank));
    expect(item.id).toBe('riftforged_band');
    expect(knownItemIconHtml(item)).toContain(`src="${url}"`);
    expect(knownItemIconHtml(base)).toContain('src="/ui/items/riftforged_band.webp"');
  });

  it('keeps ordinary, legacy and missing item definitions intact', () => {
    expect(itemWithBandIcon(ITEMS.riftforged_band)).toBe(ITEMS.riftforged_band);
    expect(itemWithBandIcon(ITEMS.riftbound_band_of_might, copy('S'))).toBe(
      ITEMS.riftbound_band_of_might,
    );
    expect(itemWithBandIcon(undefined, copy('A'))).toBeUndefined();
    expect(riftBandImageUrl('riftforged_band_ss')).toBeNull();
  });

  it('ships distinct opaque 128px WebPs for all UI variants and the Riftwalk action', async () => {
    expect(iconDataUrl('item', RIFTWALK_ICON_ID)).toBe('/ui/rift/riftwalk.webp');
    const ids = [
      'riftforged_band',
      'riftforged_band_b',
      'riftforged_band_a',
      'riftforged_band_s',
      'riftwalk',
    ];
    const art = ids.map((id) => readFileSync(`public${iconDataUrl('item', id)}`));
    expect(new Set(art.map((bytes) => bytes.toString('base64'))).size).toBe(5);
    for (const bytes of art) {
      expect(bytes.length).toBeLessThanOrEqual(15 * 1024);
      expect(await sharp(bytes).metadata()).toMatchObject({
        format: 'webp',
        width: 128,
        height: 128,
        hasAlpha: false,
      });
    }
  });
});
