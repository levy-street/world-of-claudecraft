// The Wanted tab's "not on the market" filter (src/ui/market_unlisted_filter_core.ts):
// the material families (derived from the content tables where one says what
// a material is, explicit for bought/dropped/crafted ones) and the search +
// type filter the strip paints. Families run against the REAL registry; the
// filter runs against small fixture lists with injected names and labels.
import { describe, expect, it } from 'vitest';
import { FARM_MATERIAL_ITEM_IDS } from '../src/sim/content/farm_crops';
import { FISHING_TABLES_BY_BAND } from '../src/sim/content/items';
import { ITEMS } from '../src/sim/data';
import { MATERIAL_ITEM_IDS } from '../src/sim/material_ids';
import { NODE_MATERIAL_TABLE } from '../src/sim/professions/gathering_materials';
import { MATERIAL_GRADES } from '../src/sim/professions/material_grades';
import type { ItemDef } from '../src/sim/types';
import {
  explicitFamilyIds,
  filterUnlisted,
  MATERIAL_FAMILIES,
  type MaterialFamily,
  materialFamilyOf,
} from '../src/ui/market_unlisted_filter_core';

describe('materialFamilyOf', () => {
  it('files every gathering-node yield under its node type', () => {
    const want: Record<string, MaterialFamily> = { herb: 'herb', ore: 'ore', wood: 'wood' };
    for (const [node, byZone] of Object.entries(NODE_MATERIAL_TABLE)) {
      for (const row of Object.values(byZone)) {
        expect(materialFamilyOf(row.itemId), row.itemId).toBe(want[node]);
      }
    }
  });

  it('files a fine grade with its base yield', () => {
    for (const [baseId, row] of Object.entries(MATERIAL_GRADES)) {
      expect(materialFamilyOf(row.fineItemId), row.fineItemId).toBe(materialFamilyOf(baseId));
    }
    expect(materialFamilyOf('fine_iron_ore')).toBe('ore');
    expect(materialFamilyOf('fine_goldleaf_herb')).toBe('herb');
  });

  it('leaves farm goods untyped and files fishing catches as fish', () => {
    for (const id of FARM_MATERIAL_ITEM_IDS) expect(materialFamilyOf(id), id).toBeNull();
    for (const band of FISHING_TABLES_BY_BAND) {
      for (const rows of Object.values(band)) {
        for (const row of rows) {
          if (row.itemId && MATERIAL_ITEM_IDS.has(row.itemId)) {
            expect(materialFamilyOf(row.itemId), row.itemId).toBe('fish');
          }
        }
      }
    }
  });

  it('files corpse-harvest parts by component', () => {
    expect(materialFamilyOf('rough_hide')).toBe('leather');
    expect(materialFamilyOf('pristine_hide')).toBe('leather');
    expect(materialFamilyOf('spider_silk')).toBe('cloth');
    expect(materialFamilyOf('homespun_cloth')).toBe('cloth');
    expect(materialFamilyOf('game_meat')).toBe('cooking');
    expect(materialFamilyOf('wolf_fang')).toBe('beast');
    expect(materialFamilyOf('venom_gland')).toBe('beast');
  });

  it('files a smelted bar as metal, never ore', () => {
    expect(ITEMS.arcanite_bar?.name).toBe('Glyphsteel Bar');
    expect(materialFamilyOf('arcanite_bar')).toBe('metal');
  });

  it('puts an unknown id in other', () => {
    expect(materialFamilyOf('no_such_material_xyz')).toBe('other');
  });

  it('keeps no dead or duplicate rows in the explicit table', () => {
    for (const id of explicitFamilyIds()) {
      expect(MATERIAL_ITEM_IDS.has(id), `${id} is not a material`).toBe(true);
    }
  });

  it('a real "ore" search over every material returns only ore', () => {
    const items = [...MATERIAL_ITEM_IDS].map((id) => ITEMS[id] as ItemDef);
    const r = filterUnlisted({
      items,
      query: 'ore',
      family: 'all',
      nameOf: (i) => i.name,
      familyLabel: (f) => (f === 'ore' ? 'Ore' : f),
    });
    expect(r.shown.length).toBeGreaterThan(0);
    for (const item of r.shown) expect(materialFamilyOf(item.id), item.name).toBe('ore');
  });

  it('classifies all but a small rest of the real registry', () => {
    const other = [...MATERIAL_ITEM_IDS].filter((id) => materialFamilyOf(id) === 'other');
    // Bosses' unique cores and the PvP skull have no honest family; a new
    // material landing here is a nudge to file it, not a failure of the strip.
    expect(other.length).toBeLessThan(MATERIAL_ITEM_IDS.size / 10);
  });
});

function def(id: string, name: string): ItemDef {
  return { id, name, kind: 'junk', quality: 'common' } as ItemDef;
}

const FAMILY: Record<string, MaterialFamily> = {
  goldleaf: 'herb',
  sunpetal: 'herb',
  copper: 'ore',
  glyph: 'metal',
  core: 'other',
};
const LABEL: Record<string, string> = {
  all: 'All',
  herb: 'Herbs',
  ore: 'Ore',
  metal: 'Metal and bars',
  other: 'Other',
};
const ITEMS_FIX = [
  def('copper', 'Copper Ore'),
  def('core', 'Core of the Last Flame'),
  def('glyph', 'Glyphsteel Bar'),
  def('goldleaf', 'Goldleaf Herb'),
  def('sunpetal', 'Sunpetal Petals'),
];

function run(query: string, family: 'all' | MaterialFamily = 'all') {
  return filterUnlisted({
    items: ITEMS_FIX,
    query,
    family,
    nameOf: (item) => item.name,
    familyLabel: (f) => LABEL[f] ?? f,
    familyOf: (id) => FAMILY[id] ?? 'other',
  });
}

const ids = (r: ReturnType<typeof run>) => r.shown.map((i) => i.id);

describe('filterUnlisted', () => {
  it('shows an untyped item under All and by name, with no chip of its own', () => {
    const items = [...ITEMS_FIX, def('wheat', 'Vale Wheat')];
    const go = (query: string, family: 'all' | MaterialFamily = 'all') =>
      filterUnlisted({
        items,
        query,
        family,
        nameOf: (i) => i.name,
        familyLabel: (f) => LABEL[f] ?? f,
        familyOf: (id) => (id === 'wheat' ? null : (FAMILY[id] ?? 'other')),
      });
    const all = go('');
    expect(all.shown.map((i) => i.id)).toContain('wheat');
    expect(all.chips[0]).toEqual({ family: 'all', count: 6 });
    expect(all.chips.find((c) => c.family === 'other')?.count).toBe(1);
    expect(go('wheat').shown.map((i) => i.id)).toEqual(['wheat']);
    expect(go('', 'other').shown.map((i) => i.id)).toEqual(['core']);
  });

  it('shows everything, unfiltered, with no query and All', () => {
    const r = run('');
    expect(ids(r)).toEqual(['copper', 'core', 'glyph', 'goldleaf', 'sunpetal']);
    expect(r.filtering).toBe(false);
    expect(r.total).toBe(5);
  });

  it('matches the type label, so "herb" finds a herb whose name lacks the word', () => {
    expect(ids(run('herb'))).toEqual(['goldleaf', 'sunpetal']);
  });

  it('matches the item name case-insensitively', () => {
    expect(ids(run('GLYPH'))).toEqual(['glyph']);
    expect(run('glyph').filtering).toBe(true);
  });

  it('matches word starts only: "ore" finds the ore, not Core of the Last Flame', () => {
    expect(ids(run('ore'))).toEqual(['copper']);
    expect(ids(run('lyph'))).toEqual([]);
  });

  it('needs every typed word, in any order, across name and type', () => {
    expect(ids(run('gold herb'))).toEqual(['goldleaf']);
    expect(ids(run('herbs sun'))).toEqual(['sunpetal']);
    expect(ids(run('gold ore'))).toEqual([]);
  });

  it('matches anywhere for a script written without spaces', () => {
    const r = filterUnlisted({
      items: [def('a', '金叶草药'), def('b', '铜矿石')],
      query: '草药',
      family: 'all',
      nameOf: (i) => i.name,
      familyLabel: () => '',
      familyOf: () => 'other',
    });
    expect(r.shown.map((i) => i.id)).toEqual(['a']);
  });

  it('trims the query', () => {
    expect(ids(run('  copper  '))).toEqual(['copper']);
  });

  it('narrows to the picked family, and query and family combine', () => {
    expect(ids(run('', 'herb'))).toEqual(['goldleaf', 'sunpetal']);
    expect(ids(run('sun', 'herb'))).toEqual(['sunpetal']);
    expect(ids(run('copper', 'herb'))).toEqual([]);
    expect(run('', 'herb').filtering).toBe(true);
  });

  it('counts each chip under the query, in family order, dropping types with no match', () => {
    expect(run('').chips.map((c) => c.family)).toEqual(['all', 'herb', 'ore', 'metal', 'other']);
    const r = run('co');
    expect(r.chips.map((c) => c.family)).toEqual(['all', 'ore', 'other']);
    const count = Object.fromEntries(r.chips.map((c) => [c.family, c.count]));
    // "co" starts Copper and Core; no other word or label starts with it.
    expect(count).toEqual({ all: 2, ore: 1, other: 1 });
  });

  it("keeps the picked type's chip at zero while the query matches none of it", () => {
    const r = run('copper', 'metal');
    expect(r.chips).toContainEqual({ family: 'metal', count: 0 });
    expect(r.shown).toEqual([]);
  });

  it('keeps the picked family chip even when nothing of it is on the strip', () => {
    const r = run('', 'fish');
    expect(r.chips.some((c) => c.family === 'fish' && c.count === 0)).toBe(true);
    expect(r.shown).toEqual([]);
  });

  it('lists chip families in the declared order', () => {
    const r = filterUnlisted({
      items: ITEMS_FIX,
      query: '',
      family: 'all',
      nameOf: (i) => i.name,
      familyLabel: (f) => f,
      familyOf: (id) => FAMILY[id] ?? 'other',
    });
    const order = r.chips
      .slice(1)
      .map((c) => MATERIAL_FAMILIES.indexOf(c.family as MaterialFamily));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
