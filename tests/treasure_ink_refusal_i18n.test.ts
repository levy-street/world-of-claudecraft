// The Cartographer's Ink refusals (src/sim/treasure_vault.ts useCartographersInk)
// leave the sim in English. Each is provoked on a real Sim here and must come back
// from localizeSimText as its catalog key's text, so a reword on either side fails.
import { afterEach, describe, expect, it } from 'vitest';
import { CARTOGRAPHERS_INK_ITEM_ID, TREASURE_MAP_ITEM_IDS } from '../src/sim/content/treasure_maps';
import { Sim } from '../src/sim/sim';
import { tEntity } from '../src/ui/entity_i18n';
import { ensureLocaleLoaded, formatNumber, setLanguage, t } from '../src/ui/i18n';
import { localizeSimText } from '../src/ui/sim_i18n';

// The locales whose fills land with the keys; the rest are filled at release.
const FILLED = ['zh_CN', 'zh_TW', 'ja_JP', 'ko_KR', 'ru_RU'] as const;

function makeSim(): Sim {
  const sim = new Sim({ seed: 4242, playerClass: 'warrior', autoEquip: false, devCommands: true });
  sim.chat('/dev level 20', sim.player.id);
  return sim;
}

/** Use the ink and return the one refusal the sim answers with. */
function refusal(sim: Sim, inkMap?: { rarity: 'common' | 'epic'; read: boolean }): string {
  sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, 1);
  sim.drainEvents();
  sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, inkMap ? { inkMap } : undefined);
  const errors = sim.drainEvents().flatMap((ev) => (ev.type === 'error' ? [ev.text] : []));
  expect(errors).toHaveLength(1);
  return errors[0];
}

function withReadMap(rarity: 'epic' | 'legendary'): Sim {
  const sim = makeSim();
  sim.addItem(TREASURE_MAP_ITEM_IDS[rarity], 1);
  sim.useItem(TREASURE_MAP_ITEM_IDS[rarity]);
  return sim;
}

const CASES: { name: string; emit: () => string; expected: () => string }[] = [
  {
    name: 'the named read map is not the one being followed',
    emit: () => refusal(makeSim(), { rarity: 'epic', read: true }),
    expected: () => t('hudChrome.treasureMap.inkMapGone'),
  },
  {
    name: 'the named unread map is not in the bags',
    emit: () => refusal(makeSim(), { rarity: 'common', read: false }),
    expected: () => t('hudChrome.treasureMap.inkMapGone'),
  },
  {
    name: 'no map is read',
    emit: () => refusal(makeSim()),
    expected: () => t('hudChrome.treasureMap.inkNoMapRead'),
  },
  {
    name: 'the map is already at the top rarity',
    emit: () => refusal(withReadMap('legendary')),
    expected: () => t('hudChrome.treasureMap.inkMapMaxed'),
  },
  {
    name: 'too little ink is held',
    emit: () => refusal(withReadMap('epic')),
    expected: () =>
      t('hudChrome.treasureMap.inkShort', {
        inks: formatNumber(8, { maximumFractionDigits: 0 }),
        item: tEntity({ kind: 'item', id: CARTOGRAPHERS_INK_ITEM_ID, field: 'name' }),
      }),
  },
];

describe("Cartographer's Ink refusals are localized", () => {
  afterEach(() => setLanguage('en'));

  it.each(CASES)('$name', async ({ emit, expected }) => {
    const english = emit();
    setLanguage('en');
    expect(localizeSimText(english)).toBe(english);
    for (const lang of FILLED) {
      await ensureLocaleLoaded(lang);
      setLanguage(lang);
      const out = localizeSimText(english);
      expect(out, lang).toBe(expected());
      expect(out, lang).not.toBe(english);
      expect(out, lang).not.toMatch(/[{}]|Cartographer/);
    }
  });

  it('pins the rendered ink cost, count and item name included', async () => {
    const english = CASES[4].emit();
    expect(english).toBe("Redrawing this map takes 8 Cartographer's Ink.");
    await ensureLocaleLoaded('ja_JP');
    setLanguage('ja_JP');
    expect(localizeSimText(english)).toBe('この地図を描き直すには地図職人のインクが8個必要です。');
  });
});
