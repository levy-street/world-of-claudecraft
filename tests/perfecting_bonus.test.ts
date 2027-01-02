import { describe, expect, it, vi } from 'vitest';
import {
  CRUCIBLE_COLLECTION_ITEMS,
  CRUCIBLE_COLLECTION_RECIPES,
} from '../src/sim/content/crucible_collections';
import { STATIONS } from '../src/sim/content/professions';
import { ITEMS } from '../src/sim/data';
import { recalcPlayerStats } from '../src/sim/entity';
import {
  PRIMARY_STATS,
  primaryStatBudget,
  staminaBaseline,
  statIdentity,
} from '../src/sim/item_budget';
import { activeItemInstanceStats } from '../src/sim/item_instance_stats';
import { itemInstanceLevel } from '../src/sim/item_level';
import { qualityBonusesAtLevel } from '../src/sim/loot_quality/core';
import { isEnchantedInstance } from '../src/sim/professions/enchanting';
import {
  COLLECTION_PERFECTING_SOURCE_INCREASE,
  isValidPerfectingBonus,
  perfectedBonusStats,
  perfectedCollectionProfile,
  perfectedCollectionTopUp,
  withPerfectingBonus,
} from '../src/sim/professions/perfecting_bonus';
import { type PlayerMeta, Sim } from '../src/sim/sim';
import { type TranslationKey, t } from '../src/ui/i18n';
import { itemCombatTooltipLines } from '../src/ui/item_combat_tooltip_view';
import { itemNumber, itemStatName } from '../src/ui/item_instance_tooltip';
import { statNameKey } from '../src/ui/stat_tooltip_view';
import { runCraft } from './helpers/enchant_family_cast';
import { EMPTY_TEST_WORLD } from './sim_shared';

describe('immutable Perfecting collection contributions', () => {
  it('budgets every collection piece at primary-equivalent 41 without changing its base 35', () => {
    expect(COLLECTION_PERFECTING_SOURCE_INCREASE).toBe(6);
    expect(CRUCIBLE_COLLECTION_RECIPES).toHaveLength(33);
    for (const recipe of CRUCIBLE_COLLECTION_RECIPES) {
      const def = CRUCIBLE_COLLECTION_ITEMS[recipe.resultItemId];
      expect(recipe.level).toBe(29);
      const bonus = perfectedBonusStats(def, recipe)!;
      const lineBefore = primaryStatBudget(35, 'epic', def.slot);
      const lineAfter = primaryStatBudget(41, 'epic', def.slot);
      const delta = lineAfter - lineBefore;
      // Model-aware (item_budget.ts' tierDeltaStats, used by perfectedBonusStats):
      // a caster piece (int/spi, no str/agi) also gains the growth of its free
      // stamina baseline between the two source lines; a physical piece keeps the
      // historical line-only delta exactly.
      const staminaGrowth =
        statIdentity(def.stats) === 'caster'
          ? Math.max(0, staminaBaseline(lineAfter) - staminaBaseline(lineBefore))
          : 0;
      expect(Object.values(bonus).reduce((sum, n) => sum + n, 0)).toBe(delta + staminaGrowth);
      expect(delta).toBeGreaterThan(0);
      expect(bonus.armor).toBeUndefined();
    }
    // wyrmfall_pendant is caster identity and now carries real Spirit (the
    // stamina baseline model filled its old int-only line with Spirit), so the
    // bake's profile keys include it too, even at a zero share. Its stamina
    // baseline does not grow between source levels 25 and 28 (tierDeltaStats
    // only sets sta when that growth is positive), so no sta key at all.
    expect(perfectedBonusStats(ITEMS.wyrmfall_pendant, { level: 25 })).toEqual({
      int: 1,
      spi: 0,
    });
  });

  it('retains the originally minted profile across later balance changes and adds no active stats', () => {
    const recipe = CRUCIBLE_COLLECTION_RECIPES[0];
    const def = CRUCIBLE_COLLECTION_ITEMS[recipe.resultItemId];
    const original = withPerfectingBonus(def, recipe, { signer: 'Artisan' });
    const retuned = withPerfectingBonus({ ...def, stats: { int: 500 } }, { level: 90 }, original);
    expect(retuned).toBe(original);
    expect(original.rolled).toBeUndefined();
    expect(original.perfectingBound).toBeUndefined();
    expect(isEnchantedInstance({ ...original, rolled: { stats: {} } })).toBe(false);
    expect(withPerfectingBonus(ITEMS.wyrmfall_pendant, { level: 25 }, {})).toEqual({});
  });

  it.each([
    null,
    [],
    { armor: 1 },
    { str: -1 },
    { int: 0.5 },
    { sta: Number.POSITIVE_INFINITY },
    { str: 10001 },
    { str: { nested: 1 } },
  ])('refuses malformed saved contribution %j atomically', (value) =>
    expect(isValidPerfectingBonus(value)).toBe(false),
  );

  it.each([0, 0.999])(
    'a real craft stores the profile on both head-start and ordinary outputs (roll %s)',
    (roll) => {
      const sim = new Sim({
        seed: 85,
        playerClass: 'warrior',
        autoEquip: false,
        world: EMPTY_TEST_WORLD,
      });
      const meta = sim.players.get(sim.playerId) as PlayerMeta;
      const recipe = CRUCIBLE_COLLECTION_RECIPES[0];
      meta.craftSkills.armorcrafting = 125;
      meta.archetype.activeArchetype = 'armorcrafting';
      meta.knownRecipes.add(recipe.id);
      sim.player.pos = { ...STATIONS.find((s) => s.type === 'forge')!.pos, y: 0 };
      for (const reagent of recipe.reagents) sim.addItem(reagent.itemId, reagent.count);
      vi.spyOn(sim.rng, 'next').mockReturnValue(roll);
      runCraft(sim, recipe.id);
      expect(meta.lastCraftResult?.ok).toBe(true);
      const output = meta.inventory.find((slot) => slot.itemId === recipe.resultItemId)?.instance;
      expect(output?.perfectingBonus).toEqual(
        perfectedBonusStats(ITEMS[recipe.resultItemId], recipe),
      );
      expect(output?.perfecting).toBe(roll === 0 ? 1 : undefined);
      expect(output?.boundTo).toBeUndefined();
      expect(output?.perfectingBound).toBeUndefined();
    },
  );
});

describe('a Perfected collection piece reads as the whole item six levels higher', () => {
  const chest = CRUCIBLE_COLLECTION_ITEMS.crucible_str_mail_chest;
  const boots = CRUCIBLE_COLLECTION_ITEMS.crucible_str_mail_feet;
  const robe = CRUCIBLE_COLLECTION_ITEMS.crucible_caster_cloth_chest;
  const healerBoots = CRUCIBLE_COLLECTION_ITEMS.crucible_healer_leather_feet;

  it('pins the full Perfected delta: primaries, ratings, armor, and Spell or Healing Power', () => {
    expect(perfectedCollectionProfile(chest)).toEqual({
      str: 2,
      sta: 2,
      armor: 65,
      critRating: 10,
      hasteRating: 4,
    });
    // The retune's motivating case: boots used to gain a single Stamina point.
    expect(perfectedCollectionProfile(boots)).toEqual({
      str: 2,
      sta: 1,
      armor: 44,
      critRating: 10,
      hasteRating: 4,
    });
    expect(perfectedCollectionProfile(robe)).toEqual({
      int: 3,
      spi: 1,
      sta: 2,
      armor: 18,
      critRating: 4,
      hasteRating: 10,
      spellPower: 2,
    });
    // The same item-level rule loot quality uses: Spell and Healing Power
    // follow their own lanes, so a small Healing Power line can round to no
    // growth over six levels and is then omitted rather than pinned as 0.
    const healer = perfectedCollectionProfile(healerBoots)!;
    expect(healer.spellPower).toBe(1);
    expect(healer.healingPower).toBeUndefined();
  });

  it('raises the non-primary lines by the same rule loot quality uses for six item levels', () => {
    // Loot-quality tier 3 is +6 item levels; both systems share
    // itemLevelLineBonuses, so a piece raised six levels gains the same armor,
    // ratings, and Spell or Healing Power either way.
    const quality = { version: 1, tier: 3, weights: [1, 1, 1, 1, 1] } as const;
    const nonPrimary = (bonus: Record<string, number>) =>
      Object.fromEntries(
        Object.entries(bonus).filter(
          ([key, value]) => value !== 0 && !(PRIMARY_STATS as readonly string[]).includes(key),
        ),
      );
    expect(quality.tier * 2).toBe(COLLECTION_PERFECTING_SOURCE_INCREASE);
    for (const def of Object.values(CRUCIBLE_COLLECTION_ITEMS)) {
      expect(nonPrimary(perfectedCollectionProfile(def)!), def.id).toEqual(
        nonPrimary(qualityBonusesAtLevel(def, { ...quality, weights: [1, 1, 1, 1, 1] }, 35)),
      );
    }
  });

  it('grows every collection piece on every line it carries, never shrinking one', () => {
    for (const def of Object.values(CRUCIBLE_COLLECTION_ITEMS)) {
      const profile = perfectedCollectionProfile(def)!;
      expect(profile.armor, def.id).toBeGreaterThan(0);
      expect(profile.critRating, def.id).toBeGreaterThan(0);
      expect(profile.hasteRating, def.id).toBeGreaterThan(0);
      if (def.spellPower) expect(profile.spellPower, def.id).toBeGreaterThan(0);
      for (const value of Object.values(profile)) expect(value, def.id).toBeGreaterThan(0);
      // The primary half is exactly the frozen per-copy record a new craft mints.
      const primaries = perfectedBonusStats(def, { level: 29 })!;
      for (const [stat, value] of Object.entries(primaries)) {
        expect(profile[stat] ?? 0, `${def.id} ${stat}`).toBe(value ?? 0);
      }
    }
  });

  it('leaves non-collection Masterwrought items and unperfected copies alone', () => {
    expect(perfectedCollectionProfile(ITEMS.wyrmfall_pendant)).toBeNull();
    expect(
      perfectedCollectionTopUp(ITEMS.wyrmfall_pendant, {
        perfected: true,
        rolled: { stats: { int: 1 } },
      }),
    ).toBeUndefined();
    const fresh = withPerfectingBonus(chest, { level: 29 }, {});
    expect(perfectedCollectionTopUp(chest, fresh)).toBeUndefined();
    expect(perfectedCollectionTopUp(chest, { ...fresh, perfecting: 3 })).toBeUndefined();
    expect(activeItemInstanceStats({ ...fresh, perfecting: 3 }, chest)).toBeUndefined();
  });

  it('projects a newly Perfected copy at the full profile, enchant lines untouched', () => {
    const bonus = perfectedBonusStats(chest, { level: 29 })!;
    const enchant = { sta: 5 };
    const payload = {
      perfected: true as const,
      perfectingBonus: bonus,
      rolled: { stats: { str: bonus.str!, sta: bonus.sta! + enchant.sta } },
    };
    expect(activeItemInstanceStats(payload, chest)).toEqual({
      str: 2,
      sta: 2 + enchant.sta,
      armor: 65,
      critRating: 10,
      hasteRating: 4,
    });
  });

  it('lifts a copy Perfected under the old three-level rule to the same full profile', () => {
    // The pre-retune bake for this boot was a lone Stamina point; it is
    // already merged into rolled.stats and frozen on the copy.
    const legacy = { sta: 1 };
    const payload = {
      perfected: true as const,
      perfectingBonus: legacy,
      rolled: { stats: { ...legacy } },
    };
    expect(activeItemInstanceStats(payload, boots)).toEqual(perfectedCollectionProfile(boots));
    expect(itemInstanceLevel(boots, payload)).toBe(41);
    expect(itemInstanceLevel(boots, { perfecting: 3 })).toBe(35);
  });

  it('shows every Perfected line exactly once in the item tooltip', () => {
    const bonus = perfectedBonusStats(chest, { level: 29 })!;
    const perfected = {
      perfected: true as const,
      perfectingBonus: bonus,
      rolled: { stats: { ...bonus } as Record<string, number> },
    };
    const line = (value: number, stat: string) =>
      t('itemUi.tooltip.stat', { value: itemNumber(value), stat: itemStatName(stat) });
    const html = itemCombatTooltipLines(chest, perfected);
    // The derived armor folds into the base armor line, never a second line.
    expect(html).toContain(t('itemUi.tooltip.armorStat', { value: itemNumber(380 + 65) }));
    expect(html).not.toContain(t('itemUi.tooltip.armorStat', { value: itemNumber(380) }));
    // The frozen primary record renders once as the copy's own bonus lines.
    expect(html).toContain(line(2, 'str'));
    expect(html).toContain(line(17, 'str'));
    expect(html).not.toContain(line(19, 'str'));
    // Ratings read at the raised level (60 + 10 crit, 25 + 4 haste).
    const rating = (value: number, stat: 'critRating' | 'hasteRating') =>
      t('itemUi.tooltip.stat', {
        value: itemNumber(value),
        stat: t(statNameKey(stat) as TranslationKey),
      });
    expect(html).toContain(rating(70, 'critRating'));
    expect(html).toContain(rating(29, 'hasteRating'));
    expect(html).not.toContain(rating(60, 'critRating'));
    expect(itemCombatTooltipLines(chest, { ...perfected, perfected: undefined })).toContain(
      t('itemUi.tooltip.armorStat', { value: itemNumber(380) }),
    );
  });

  it('feeds the live recalc: wearing the Perfected chest raises armor and ratings', () => {
    const sim = new Sim({
      seed: 86,
      playerClass: 'warrior',
      autoEquip: false,
      world: EMPTY_TEST_WORLD,
    });
    const e = sim.player;
    e.level = 20;
    const equipment = { chest: chest.id };
    const bonus = perfectedBonusStats(chest, { level: 29 })!;
    recalcPlayerStats(e, 'warrior', equipment, undefined, {});
    const armorBefore = e.stats.armor;
    const critBefore = e.critRating;
    const hasteBefore = e.hasteRating;
    recalcPlayerStats(e, 'warrior', equipment, undefined, {
      chest: {
        perfected: true,
        perfectingBonus: bonus,
        rolled: { stats: { ...bonus } as Record<string, number> },
      },
    });
    // Exact: Strength derives no armor, so a double count would read 130.
    expect(e.stats.armor - armorBefore).toBe(65);
    expect(e.critRating - critBefore).toBe(10);
    expect(e.hasteRating - hasteBefore).toBe(4);
  });
});
