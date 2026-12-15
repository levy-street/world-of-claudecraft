// The 2026-12 enchant catalog review (content/enchants.ts): the trainer-known
// offhand Intellect line, the four new Lucent rungs (chest Intellect and the
// three ring stats), the Forged Might rank swap (+3 retired, +6 supersedes it),
// and the two Automaton Champion Precision etchings. Each is driven through the
// real apply arm (resolveApplyEnchant) on a real Sim, so the knowledge gate,
// the reagent bill, the bake and the stat sum are all exercised. The table
// literals themselves are pinned in tests/enchants_magnitude_invariants.test.ts.

import { describe, expect, it } from 'vitest';
import { ENCHANTS } from '../src/sim/content/enchants';
import { ITEMS } from '../src/sim/data';
import { isEnchantKnown } from '../src/sim/professions/enchant_formula';
import { resolveApplyEnchant } from '../src/sim/professions/enchanting';
import { Sim } from '../src/sim/sim';
import { EMPTY_TEST_WORLD } from './sim_shared';

const OLD_MIGHT = 'enchant_gloves_forged_might';
const NEW_MIGHT = 'enchant_gloves_forged_might_ii';

function crafter(skill = 0, seed = 21) {
  const sim = new Sim({ seed, playerClass: 'warrior', autoEquip: false, world: EMPTY_TEST_WORLD });
  sim.setPlayerLevel(20);
  const pid = sim.playerId;
  const meta = sim.ctx.resolve(pid)?.meta;
  if (!meta) throw new Error('fixture player missing');
  meta.craftSkills.enchanting = skill;
  return { sim, pid, meta };
}

/** The formula's recipe arm, narrowed by kind (only recipe items teach). */
function formula(itemId: string) {
  const def = ITEMS[itemId];
  if (def?.kind !== 'recipe') throw new Error(`${itemId} is not a recipe item`);
  return def;
}

function bagCopy(meta: ReturnType<typeof crafter>['meta'], itemId: string) {
  return meta.inventory.find((slot) => slot.itemId === itemId);
}

describe('Offhand Etching: Intellect, the trainer-known caster offhand line', () => {
  it('is known by default and bakes +3 Intellect onto a held offhand for 5 dust', () => {
    const def = ENCHANTS.enchant_offhand_intellect;
    expect(def).toMatchObject({
      itemSlot: 'offhand',
      statBonus: { int: 3 },
      reagents: [{ itemId: 'arcane_dust', count: 5 }],
    });
    expect(def.acquisition).toBeUndefined();
    expect(def.skillReq).toBeUndefined();
    expect(isEnchantKnown(def, undefined)).toBe(true);

    const { sim, pid, meta } = crafter(0);
    expect(ITEMS.chorus_conch.slot).toBe('offhand');
    sim.addItem('chorus_conch', 1, pid);
    sim.addItem('arcane_dust', 5, pid);
    const result = resolveApplyEnchant(sim.ctx, pid, 'chorus_conch', def.id);
    expect(result.ok, JSON.stringify(result)).toBe(true);
    expect(bagCopy(meta, 'chorus_conch')?.instance?.rolled?.stats).toEqual({ int: 3 });
    expect(sim.countItem('arcane_dust', pid)).toBe(0);
  });
});

describe('the new Lucent rungs: chest Spirit, the three ring ratings, and the +5 boots', () => {
  it.each([
    ['enchant_chest_lucent_spirit', 'apprentice_robe', { spi: 15 }],
    ['enchant_ring_lucent_crit', 'warhewn_signet', { critRating: 12 }],
    ['enchant_ring_lucent_haste', 'warhewn_signet', { hasteRating: 12 }],
    ['enchant_ring_lucent_hit', 'warhewn_signet', { hitRating: 12 }],
    ['enchant_feet_lucent_agility_ii', 'oiled_boots', { agi: 5 }],
  ] as const)('%s is skill-gated at 100 and bakes %o', (enchantId, itemId, bake) => {
    const def = ENCHANTS[enchantId];
    expect(def.skillReq).toBe(100);
    expect(def.acquisition).toBeUndefined();

    // Below the gate the apply is refused and nothing is consumed.
    const low = crafter(99);
    low.sim.addItem(itemId, 1, low.pid);
    for (const r of def.reagents) low.sim.addItem(r.itemId, r.count, low.pid);
    expect(resolveApplyEnchant(low.sim.ctx, low.pid, itemId, enchantId).ok).toBe(false);
    for (const r of def.reagents) expect(low.sim.countItem(r.itemId, low.pid)).toBe(r.count);

    const { sim, pid, meta } = crafter(100);
    sim.addItem(itemId, 1, pid);
    for (const r of def.reagents) sim.addItem(r.itemId, r.count, pid);
    const result = resolveApplyEnchant(sim.ctx, pid, itemId, enchantId);
    expect(result.ok, JSON.stringify(result)).toBe(true);
    const stats = bagCopy(meta, itemId)?.instance?.rolled?.stats ?? {};
    for (const [axis, value] of Object.entries(bake)) expect(stats[axis], axis).toBe(value);
    for (const r of def.reagents) expect(sim.countItem(r.itemId, pid), r.itemId).toBe(0);
  });

  it('the bills follow the Lucent pattern; the double-sized Spirit step pays two lucent', () => {
    // Lucent Stamina's bill with the lucent_reagent doubled.
    expect(ENCHANTS.enchant_chest_lucent_spirit.reagents).toEqual(
      ENCHANTS.enchant_chest_lucent_stamina.reagents.map((r) =>
        r.itemId === 'lucent_reagent' ? { ...r, count: 2 } : r,
      ),
    );
    expect(ENCHANTS.enchant_feet_lucent_agility_ii.reagents).toEqual(
      ENCHANTS.enchant_feet_lucent_agility.reagents,
    );
    for (const id of [
      'enchant_ring_lucent_crit',
      'enchant_ring_lucent_haste',
      'enchant_ring_lucent_hit',
    ]) {
      expect(ENCHANTS[id].reagents, id).toEqual([
        { itemId: 'lucent_reagent', count: 1 },
        { itemId: 'arcane_dust', count: 4 },
      ]);
    }
  });
});

describe('Forged Might: the +3 rank is retired and the +6 rank supersedes it', () => {
  it('the formula item keeps its id and now teaches the +6 rank', () => {
    const might = formula('formula_enchant_gloves_forged_might');
    expect(might.teachesRecipeId).toBe(NEW_MIGHT);
    expect(might.teachesEnchantId).toBe(NEW_MIGHT);
    expect(ENCHANTS[NEW_MIGHT].statBonus).toEqual({ str: 6 });
    // The old def is byte-frozen so worn copies peel exactly.
    expect(ENCHANTS[OLD_MIGHT].statBonus).toEqual({ str: 3 });
  });

  it('knowledge: the retired id is never known, and a learner of it knows the successor', () => {
    expect(isEnchantKnown(ENCHANTS[OLD_MIGHT], [OLD_MIGHT])).toBe(false);
    expect(isEnchantKnown(ENCHANTS[NEW_MIGHT], [OLD_MIGHT])).toBe(true);
    expect(isEnchantKnown(ENCHANTS[NEW_MIGHT], new Set([NEW_MIGHT]))).toBe(true);
    expect(isEnchantKnown(ENCHANTS[NEW_MIGHT], [])).toBe(false);
    expect(isEnchantKnown(ENCHANTS[NEW_MIGHT], undefined)).toBe(false);
  });

  it('the retired rank cannot be applied, even by a character who learned it', () => {
    const { sim, pid, meta } = crafter(100);
    meta.knownRecipes.add(OLD_MIGHT);
    sim.addItem('mistveil_grips', 1, pid);
    sim.addItem('arcane_dust', 3, pid);
    sim.addItem('arcane_essence', 1, pid);
    const result = resolveApplyEnchant(sim.ctx, pid, 'mistveil_grips', OLD_MIGHT);
    expect(result).toMatchObject({ ok: false, reason: 'recipe_not_learned' });
  });

  it('an old +3 learner applies the +6 rank, and re-etching a +3 copy peels it exactly', () => {
    const { sim, pid, meta } = crafter(100);
    meta.knownRecipes.add(OLD_MIGHT); // a pre-change save: only the old id
    sim.addItem('mistveil_grips', 1, pid);
    const slot = bagCopy(meta, 'mistveil_grips');
    if (!slot) throw new Error('gloves missing');
    // A copy etched before the change carries the old marker and its bake.
    slot.instance = { enchant: OLD_MIGHT, rolled: { stats: { str: 3 } } };
    sim.addItem('arcane_dust', 3, pid);
    sim.addItem('arcane_essence', 1, pid);
    const result = resolveApplyEnchant(sim.ctx, pid, 'mistveil_grips', NEW_MIGHT, undefined, true);
    expect(result.ok, JSON.stringify(result)).toBe(true);
    const after = bagCopy(meta, 'mistveil_grips')?.instance;
    expect(after?.enchant).toBe(NEW_MIGHT);
    expect(after?.rolled?.stats).toEqual({ str: 6 });
  });
});

describe('the Champion Precision etchings: +20 hit rating on belt and boots', () => {
  it.each([
    ['enchant_waist_precision', 'mistveil_cord', 'waist', 'formula_enchant_waist_precision'],
    ['enchant_feet_precision', 'oiled_boots', 'feet', 'formula_enchant_feet_precision'],
  ] as const)(
    '%s is learned from its formula and adds exactly 20 hit rating when worn',
    (enchantId, itemId, slot, formulaId) => {
      expect(formula(formulaId).teachesEnchantId).toBe(enchantId);

      const unlearned = crafter(100);
      unlearned.sim.addItem(itemId, 1, unlearned.pid);
      expect(
        resolveApplyEnchant(unlearned.sim.ctx, unlearned.pid, itemId, enchantId),
      ).toMatchObject({ ok: false, reason: 'recipe_not_learned' });

      const { sim, pid, meta } = crafter(100);
      meta.knownRecipes.add(enchantId);
      sim.addItem(itemId, 1, pid);
      sim.equipItem(itemId);
      const before = sim.player.hitRating;
      expect(sim.unequipItem(slot)).toBe(true);
      sim.addItem('arcane_shard', 2, pid);
      sim.addItem('arcane_essence', 4, pid);
      const result = resolveApplyEnchant(sim.ctx, pid, itemId, enchantId);
      expect(result.ok, JSON.stringify(result)).toBe(true);
      expect(bagCopy(meta, itemId)?.instance?.rolled?.stats).toEqual({ hitRating: 20 });
      sim.equipItem(itemId);
      expect(sim.countItem(itemId, pid)).toBe(0);
      expect(sim.player.hitRating).toBe(before + 20);
    },
  );
});

describe('a Lucent ring rating reaches the live stat sheet when worn', () => {
  it('Lucent Hit on a ring adds exactly 12 hit rating to the wearer', () => {
    const { sim, pid, meta } = crafter(100);
    sim.addItem('warhewn_signet', 1, pid);
    sim.addItem('lucent_reagent', 1, pid);
    sim.addItem('arcane_dust', 4, pid);
    const result = resolveApplyEnchant(sim.ctx, pid, 'warhewn_signet', 'enchant_ring_lucent_hit');
    expect(result.ok, JSON.stringify(result)).toBe(true);
    expect(bagCopy(meta, 'warhewn_signet')?.instance?.rolled?.stats).toEqual({ hitRating: 12 });
    const before = sim.player.hitRating;
    sim.equipItem('warhewn_signet');
    expect(sim.countItem('warhewn_signet', pid)).toBe(0);
    // The plain signet's own hit is in the delta too, so compare to an unenchanted copy.
    const plain = crafter(100);
    plain.sim.addItem('warhewn_signet', 1, plain.pid);
    const plainBefore = plain.sim.player.hitRating;
    plain.sim.equipItem('warhewn_signet');
    expect(sim.player.hitRating - before).toBe(plain.sim.player.hitRating - plainBefore + 12);
  });
});

describe('the retired re-ranks: Shadowstride and the Lucent boots', () => {
  it('Shadowstride is now 15 Haste Rating; the +2 Agility def is frozen and retired', () => {
    const f = formula('formula_enchant_feet_shadowstride');
    expect(f.teachesRecipeId).toBe('enchant_feet_shadowstride_ii');
    expect(f.teachesEnchantId).toBe('enchant_feet_shadowstride_ii');
    expect(ENCHANTS.enchant_feet_shadowstride.statBonus).toEqual({ agi: 2 });
    expect(ENCHANTS.enchant_feet_shadowstride.retired).toBe(true);
    // An old learner keeps the recipe through supersedes.
    expect(
      isEnchantKnown(ENCHANTS.enchant_feet_shadowstride_ii, ['enchant_feet_shadowstride']),
    ).toBe(true);
    expect(isEnchantKnown(ENCHANTS.enchant_feet_shadowstride, ['enchant_feet_shadowstride'])).toBe(
      false,
    );
  });

  it('a +2 Shadowstride boot re-etched with the successor peels to exactly 15 haste rating', () => {
    const { sim, pid, meta } = crafter(100);
    meta.knownRecipes.add('enchant_feet_shadowstride');
    sim.addItem('oiled_boots', 1, pid);
    const slot = bagCopy(meta, 'oiled_boots');
    if (!slot) throw new Error('boots missing');
    slot.instance = { enchant: 'enchant_feet_shadowstride', rolled: { stats: { agi: 2 } } };
    sim.addItem('arcane_dust', 2, pid);
    sim.addItem('arcane_essence', 1, pid);
    const result = resolveApplyEnchant(
      sim.ctx,
      pid,
      'oiled_boots',
      'enchant_feet_shadowstride_ii',
      undefined,
      true,
    );
    expect(result.ok, JSON.stringify(result)).toBe(true);
    const after = bagCopy(meta, 'oiled_boots')?.instance;
    expect(after?.enchant).toBe('enchant_feet_shadowstride_ii');
    expect(after?.rolled?.stats).toEqual({ hasteRating: 15 });
  });

  it('the +3 Lucent boots can no longer be applied, and a +3 copy re-etches to exactly +5', () => {
    const { sim, pid, meta } = crafter(100);
    sim.addItem('oiled_boots', 1, pid);
    sim.addItem('lucent_reagent', 1, pid);
    sim.addItem('arcane_dust', 4, pid);
    expect(resolveApplyEnchant(sim.ctx, pid, 'oiled_boots', 'enchant_feet_lucent_agility').ok).toBe(
      false,
    );
    const slot = bagCopy(meta, 'oiled_boots');
    if (!slot) throw new Error('boots missing');
    slot.instance = { enchant: 'enchant_feet_lucent_agility', rolled: { stats: { agi: 3 } } };
    const result = resolveApplyEnchant(
      sim.ctx,
      pid,
      'oiled_boots',
      'enchant_feet_lucent_agility_ii',
      undefined,
      true,
    );
    expect(result.ok, JSON.stringify(result)).toBe(true);
    expect(bagCopy(meta, 'oiled_boots')?.instance?.rolled?.stats).toEqual({ agi: 5 });
  });
});
