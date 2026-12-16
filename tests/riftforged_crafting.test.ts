// Riftforged Band crafting (docs/design/riftforged-band.md): the six recipes,
// the full-price Rift Essence rule, the Band Frame's masterwork and
// loot-quality rolls, and the rift gem disenchant arm.
import { describe, expect, it } from 'vitest';
import { STATIONS } from '../src/sim/content/professions';
import { ALL_RECIPES, recipeById } from '../src/sim/content/recipes';
import { RIFT_ESSENCE_ITEM_ID } from '../src/sim/content/rift/items';
import { ITEMS } from '../src/sim/data';
import { itemInstanceLevel } from '../src/sim/item_level';
import { lootQualityBonuses } from '../src/sim/loot_quality';
import { isEligibleLootQualityItem } from '../src/sim/loot_quality/core';
import {
  craftBonusStatsFor,
  requiredReagentCountFor,
  resolveCraftForRecipe,
} from '../src/sim/professions/crafting';
import {
  canDisenchantItem,
  evaluateDisenchantAdmission,
  isDisenchantable,
  resolveDisenchant,
} from '../src/sim/professions/enchanting';
import { type StationType, stationsOfType } from '../src/sim/professions/stations';
import {
  RIFT_GEM_DEFS,
  RIFT_GEM_DISENCHANT_YIELD,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
} from '../src/sim/rift/riftforged_band';
import type { Rng } from '../src/sim/rng';
import { Sim } from '../src/sim/sim';
import { disenchantYieldPreview } from '../src/ui/hud/professions/disenchant_yield_view';

const reagentsOf = (recipeId: string) =>
  recipeById(recipeId)?.reagents.map((r) => ({ ...r })) ?? [];

describe('Riftforged Band recipes', () => {
  it('authors the Band Frame (Jewelcrafting tier 2)', () => {
    const r = recipeById('recipe_riftforged_band_frame');
    expect(r).toMatchObject({
      professionId: 'jewelcrafting',
      resultItemId: 'riftforged_band_frame',
      resultCount: 1,
      skillReq: 50,
      acquisition: ['trainer'],
      stationType: 'forge',
    });
    expect(reagentsOf('recipe_riftforged_band_frame')).toEqual([
      { itemId: 'fine_thorium_ore', count: 6 },
      { itemId: 'rift_essence', count: 10, noDiscount: true },
    ]);
  });

  it('authors the three Rift Settings (Inscription 75 / 100 / 125) with 20 / 30 / 40 essence', () => {
    const rows = [
      ['recipe_rift_setting_b', 'rift_setting_b', 75, 20],
      ['recipe_rift_setting_a', 'rift_setting_a', 100, 30],
      ['recipe_rift_setting_s', 'rift_setting_s', 125, 40],
    ] as const;
    for (const [id, result, skill, essence] of rows) {
      const r = recipeById(id);
      expect(r, id).toMatchObject({
        professionId: 'inscription',
        resultItemId: result,
        skillReq: skill,
        acquisition: ['trainer'],
        stationType: 'apothecary',
      });
      const line = r?.reagents.find((g) => g.itemId === 'rift_essence');
      expect(line, id).toEqual({ itemId: 'rift_essence', count: essence, noDiscount: true });
      expect(r?.reagents.length, `${id} carries ordinary ink reagents too`).toBeGreaterThan(1);
    }
  });

  it('authors the Bezel Clasp (Jewelcrafting) and Releasing Sigil (Enchanting) with no essence', () => {
    expect(recipeById('recipe_bezel_clasp')).toMatchObject({
      professionId: 'jewelcrafting',
      resultItemId: 'bezel_clasp',
      skillReq: 50,
      acquisition: ['trainer'],
    });
    expect(recipeById('recipe_releasing_sigil')).toMatchObject({
      professionId: 'enchanting',
      resultItemId: 'releasing_sigil',
      skillReq: 50,
      acquisition: ['trainer'],
      stationType: 'toolworks',
    });
    for (const id of ['recipe_bezel_clasp', 'recipe_releasing_sigil']) {
      expect(
        reagentsOf(id).some((g) => g.itemId === RIFT_ESSENCE_ITEM_ID),
        id,
      ).toBe(false);
    }
  });

  it('every recipe reagent and result resolves to a real item', () => {
    for (const id of [
      'recipe_riftforged_band_frame',
      'recipe_bezel_clasp',
      'recipe_rift_setting_b',
      'recipe_rift_setting_a',
      'recipe_rift_setting_s',
      'recipe_releasing_sigil',
    ]) {
      const r = recipeById(id);
      expect(r, id).toBeDefined();
      expect(ITEMS[r?.resultItemId ?? ''], id).toBeDefined();
      for (const g of r?.reagents ?? []) expect(ITEMS[g.itemId], `${id} ${g.itemId}`).toBeDefined();
    }
  });

  it('every Rift Essence reagent in the whole table is charged at full price', () => {
    const lines = ALL_RECIPES.flatMap((r) =>
      r.reagents.filter((g) => g.itemId === RIFT_ESSENCE_ITEM_ID).map((g) => ({ r, g })),
    );
    expect(lines.length).toBeGreaterThanOrEqual(4);
    for (const { r, g } of lines) {
      expect(g.noDiscount, r.id).toBe(true);
      // Every discount at once: self-signed, a maxed specialization, Jack.
      const discounted = requiredReagentCountFor(
        true,
        g,
        { [r.professionId]: 125 },
        r.professionId,
        true,
      );
      expect(discounted.count, r.id).toBe(g.count);
    }
    // The control: an ordinary line on the same recipe IS discounted.
    const frame = recipeById('recipe_riftforged_band_frame')!;
    const ore = frame.reagents.find((g) => g.itemId === 'fine_thorium_ore')!;
    expect(
      requiredReagentCountFor(true, ore, { jewelcrafting: 125 }, 'jewelcrafting', true).count,
    ).toBeLessThan(ore.count);
  });
});

/** Craft the Frame at the forge with forced rng: `next` drives the masterwork
 *  proc, `ints` feeds the loot-quality draws in order. */
function craftFrame(opts: { next: number; ints: number[] }) {
  const sim = new Sim({ seed: 11, playerClass: 'warrior', autoEquip: false });
  const pid = sim.playerId;
  const meta = sim.players.get(pid)!;
  meta.archetype.activeArchetype = 'jewelcrafting';
  meta.craftSkills.jewelcrafting = 50;
  const recipe = recipeById('recipe_riftforged_band_frame')!;
  const station = stationsOfType(STATIONS, recipe.stationType as StationType)[0];
  const e = sim.entities.get(pid)!;
  e.pos.x = station.pos.x;
  e.pos.z = station.pos.z;
  e.prevPos = { ...e.pos };
  meta.knownRecipes?.add(recipe.id);
  for (const g of recipe.reagents) sim.addItem(g.itemId, g.count, pid);
  const rng: Rng = sim.ctx.rng;
  let nextDraws = 0;
  let intDraws = 0;
  (rng as unknown as { next: () => number }).next = () => {
    nextDraws += 1;
    return opts.next;
  };
  (rng as unknown as { int: (a: number, b: number) => number }).int = () => {
    const v = opts.ints[intDraws] ?? 1;
    intDraws += 1;
    return v;
  };
  const result = resolveCraftForRecipe(sim.ctx, pid, recipe);
  const frame = meta.inventory.find((s) => s.itemId === RIFTFORGED_BAND_FRAME_ITEM_ID);
  return { result, frame, nextDraws, intDraws, meta };
}

describe('Band Frame craft rolls', () => {
  it('bakes the flat +1 Stamina masterwork record (the Frame is slotless)', () => {
    const def = ITEMS[RIFTFORGED_BAND_FRAME_ITEM_ID];
    expect(def.slot).toBeUndefined();
    expect(craftBonusStatsFor(def, recipeById('recipe_riftforged_band_frame')!)).toEqual({
      sta: 1,
    });
  });

  it('a proc mints a tradeable masterwork Frame carrying +1 Stamina', () => {
    const { result, frame, nextDraws } = craftFrame({ next: 0, ints: [0] });
    expect(result.ok).toBe(true);
    expect(result.masterwork).toBe(true);
    expect(nextDraws, 'exactly the one proc draw').toBe(1);
    expect(frame?.instance?.rolled).toEqual({ masterwork: true, stats: { sta: 1 } });
    expect(frame?.instance?.boundTo).toBeUndefined();
    expect(frame?.instance?.bindOnTrade).toBeUndefined();
  });

  it('a miss mints a plain Frame with no masterwork record', () => {
    const { result, frame } = craftFrame({ next: 0.99, ints: [0] });
    expect(result.ok).toBe(true);
    expect(result.masterwork).toBeUndefined();
    expect(frame?.instance?.rolled).toBeUndefined();
  });

  it('rolls a loot-quality tier on the Frame, one draw plus weights', () => {
    expect(isEligibleLootQualityItem(ITEMS[RIFTFORGED_BAND_FRAME_ITEM_ID])).toBe(true);
    // 9995 is tier 3; five weight draws follow.
    const { frame, intDraws } = craftFrame({ next: 0.99, ints: [9995, 1, 2, 3, 4, 5] });
    expect(intDraws).toBe(6);
    expect(frame?.instance?.lootQuality).toEqual({
      version: 1,
      tier: 3,
      weights: [1, 2, 3, 4, 5],
    });
    // The stat and item-level bonus paths stay inert on the statless Frame.
    const def = ITEMS[RIFTFORGED_BAND_FRAME_ITEM_ID];
    expect(lootQualityBonuses(def, frame?.instance)).toEqual({});
    expect(itemInstanceLevel(def, frame?.instance)).toBeUndefined();
  });

  it('an Ordinary roll takes the single quality draw and leaves no descriptor', () => {
    const { frame, intDraws } = craftFrame({ next: 0, ints: [0] });
    expect(intDraws).toBe(1);
    expect(frame?.instance?.lootQuality).toBeUndefined();
  });

  it('the carrier flag is the only slotless loot-quality item', () => {
    const carriers = Object.values(ITEMS).filter((d) => !d.slot && isEligibleLootQualityItem(d));
    expect(carriers.map((d) => d.id)).toEqual([RIFTFORGED_BAND_FRAME_ITEM_ID]);
  });
});

describe('rift gem disenchant', () => {
  it('pins the yield table', () => {
    expect(RIFT_GEM_DISENCHANT_YIELD).toEqual({ D: 1, C: 1, B: 2, A: 3, S: 6, SS: 15, SSS: 25 });
  });

  it('every rift gem disenchants into its rank yield of essence with no rng draw', () => {
    for (const gem of RIFT_GEM_DEFS) {
      const sim = new Sim({ seed: 3, playerClass: 'warrior', autoEquip: false });
      const pid = sim.playerId;
      sim.addItem(gem.id, 2, pid);
      const rng: Rng = sim.ctx.rng;
      let draws = 0;
      rng.setObserver(() => {
        draws++;
      });
      expect(evaluateDisenchantAdmission(sim.ctx, pid, gem.id), gem.id).toBeNull();
      const result = resolveDisenchant(sim.ctx, pid, gem.id);
      rng.setObserver(null);
      expect(result, gem.id).toEqual({
        ok: true,
        itemId: gem.id,
        materialItemId: RIFT_ESSENCE_ITEM_ID,
        count: RIFT_GEM_DISENCHANT_YIELD[gem.rank],
      });
      expect(draws, gem.id).toBe(0);
      expect(sim.ctx.countItem(gem.id, pid), gem.id).toBe(1);
      expect(sim.ctx.countItem(RIFT_ESSENCE_ITEM_ID, pid), gem.id).toBe(
        RIFT_GEM_DISENCHANT_YIELD[gem.rank],
      );
    }
  });

  it('the legacy A-rank gems disenchant too, and craft stamping is untouched', () => {
    for (const id of ['rift_gem_crimson', 'rift_gem_azure', 'rift_gem_verdant']) {
      expect(canDisenchantItem(ITEMS[id]), id).toBe(true);
      expect(isDisenchantable(ITEMS[id]), id).toBe(false);
    }
  });

  it('the UI preview shows the exact essence count', () => {
    expect(disenchantYieldPreview(ITEMS.rift_gem_onyx_sss)).toEqual({
      primary: { itemId: RIFT_ESSENCE_ITEM_ID, min: 25, max: 25 },
    });
  });

  it('refuses an unheld gem', () => {
    const sim = new Sim({ seed: 3, playerClass: 'warrior', autoEquip: false });
    expect(resolveDisenchant(sim.ctx, sim.playerId, 'rift_gem_amber_d')).toMatchObject({
      ok: false,
      reason: 'not_held',
    });
  });
});
