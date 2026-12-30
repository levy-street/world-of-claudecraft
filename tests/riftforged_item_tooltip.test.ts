// The Riftforged Band item use lines (src/ui/riftforged_band_tooltip.ts
// riftforgedItemTooltipLines, docs/design/riftforged-band.md): every band
// item that is not the band or a gem states what it is spent on, with the
// live fee, Stamina and gem-cap values the Forge (rift/riftforged_forge.ts)
// applies. Rendered through the shared combat-tooltip composer the HUD calls,
// so a missing wire-up fails here too.
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/sim/data';
import {
  BEZEL_CLASP_ITEM_ID,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_CORE_ITEM_ID,
  RIFT_GEM_COLOURS,
  RIFT_SETTING_ITEM_IDS,
  RIFT_TRANSMUTE_PATTERN_ITEM_IDS,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  RIFTFORGED_BAND_ITEM_ID,
  riftTransmutePatternItemId,
} from '../src/sim/rift/riftforged_band';
import { createRiftforgedBandInstance } from '../src/sim/rift/riftforged_instance';
import { esc } from '../src/ui/esc';
import { t } from '../src/ui/i18n';
import { itemCombatTooltipLines } from '../src/ui/item_combat_tooltip_view';
import {
  riftforgedBandTooltipLines,
  riftforgedItemTooltipLines,
} from '../src/ui/riftforged_band_tooltip';

function lines(itemId: string): string {
  const item = ITEMS[itemId];
  expect(item, itemId).toBeDefined();
  return itemCombatTooltipLines(item);
}

describe('riftforged band items: tooltip use lines', () => {
  it('Rift Core: forges a rank C band with a Frame, and states how it is granted', () => {
    const html = lines(RIFT_CORE_ITEM_ID);
    expect(html).toContain(
      esc('Forge with a Band Frame at the Rift Forge to make a C-rank Riftforged Band'),
    );
    expect(html).toContain(
      esc('Complete the rank C Rift race quest for Maelis to earn this Core.'),
    );
  });

  it('Band Frame: forges with a Core and carries its masterwork mark and quality', () => {
    const html = lines(RIFTFORGED_BAND_FRAME_ITEM_ID);
    expect(html).toContain('10 Rift Essence');
    expect(html).toContain(
      esc('Forge with a Rift Core at the Rift Forge to make a C-rank Riftforged Band'),
    );
    expect(html).toContain(
      esc(
        'The band keeps the masterwork mark and quality of this Frame. A masterwork mark adds 1 Stamina.',
      ),
    );
  });

  it('Rift Settings: each raises the band exactly one rank with its live Stamina and gem cap', () => {
    const cases = [
      { id: RIFT_SETTING_ITEM_IDS.B, from: 'C', to: 'B', cap: 'A' },
      { id: RIFT_SETTING_ITEM_IDS.A, from: 'B', to: 'A', cap: 'S' },
      { id: RIFT_SETTING_ITEM_IDS.S, from: 'A', to: 'S', cap: 'SSS' },
    ];
    for (const c of cases) {
      const html = lines(c.id);
      expect(html).toContain('Rift Core');
      expect(html, c.id).toContain(
        esc(`Raises your Riftforged Band from ${c.from} rank to ${c.to} rank at the Rift Forge`),
      );
      expect(html, c.id).toContain(
        esc(
          `The band gains 1 Stamina, holds gems up to ${c.cap} rank, and keeps its socketed gems`,
        ),
      );
    }
  });

  it('Bezel Clasp and Releasing Sigil: state the operation and the live essence fee range', () => {
    const fee = esc('Each use also costs 1 to 20 Rift Essence, by the rank of the gem');
    const clasp = lines(BEZEL_CLASP_ITEM_ID);
    expect(clasp).toContain(
      esc('Spent to insert a gem into your Riftforged Band at the Rift Forge'),
    );
    expect(clasp).toContain(fee);
    const sigil = lines(RELEASING_SIGIL_ITEM_ID);
    expect(sigil).toContain(
      esc(
        'Spent to remove a gem from your Riftforged Band at the Rift Forge. The gem returns to your bags.',
      ),
    );
    expect(sigil).toContain('0 to 6 Rift Essence');
  });

  it('transmute patterns: name the colour, the Jewelcrafting gate, the fee and the low-rank bar', () => {
    expect(RIFT_TRANSMUTE_PATTERN_ITEM_IDS).toHaveLength(RIFT_GEM_COLOURS.length);
    const secondary = new Set(['crimson', 'azure', 'verdant', 'sapphire', 'pearl']);
    for (const colour of RIFT_GEM_COLOURS) {
      const id = riftTransmutePatternItemId(colour);
      const html = lines(id);
      const name = t(`hudChrome.riftForge.band.colour.${colour}`);
      expect(html, id).toContain(
        esc(
          `Use: Teaches you to transmute a Rift gem into a ${name} gem of the same rank at the Rift Forge`,
        ),
      );
      expect(html, id).toContain(
        esc('Requires Jewelcrafting to learn. Once learned, it works forever.'),
      );
      expect(html, id).toContain(
        esc('Each transmute costs 2 to 60 Rift Essence, by the rank of the gem'),
      );
      // Only a secondary colour bars D and C gems (riftTransmuteResult).
      expect(html.includes(esc(`D-rank and C-rank gems cannot become ${name}`)), id).toBe(
        secondary.has(colour),
      );
    }
  });

  it('Riftforged Band: states one per character under its Soulbound line', () => {
    const band = createRiftforgedBandInstance(1);
    const html = riftforgedBandTooltipLines(band);
    const bound = html.indexOf(esc(t('hudChrome.itemSoulbound')));
    const one = html.indexOf(esc('One per character'));
    expect(bound).toBeGreaterThanOrEqual(0);
    expect(one).toBeGreaterThan(bound);
    expect(itemCombatTooltipLines(ITEMS[RIFTFORGED_BAND_ITEM_ID], band)).toContain(
      esc('One per character'),
    );
  });

  it('renders nothing for an unrelated item, the band shell or a gem', () => {
    expect(riftforgedItemTooltipLines(ITEMS.copper_ore)).toBe('');
    expect(riftforgedItemTooltipLines(ITEMS[RIFTFORGED_BAND_ITEM_ID])).toBe('');
    expect(riftforgedItemTooltipLines(ITEMS.rift_gem_amber)).toBe('');
  });
});
