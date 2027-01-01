// "The guild material vault is never used to draw materials from while
// crafting. Materials have to be explicitly retrieved first."
//
// Every consumer is driven with a full guild vault and empty bags: it must
// refuse and leave the vault, the ordinary guild slots and the bags exactly as
// they were. The same action must then work once the materials are withdrawn,
// which proves the refusal was about WHERE the materials were. A source scan
// closes the door on a future consumer.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { recipeById } from '../src/sim/content/recipes';
import { ITEMS } from '../src/sim/data';
import { guildVaultWithdraw } from '../src/sim/guild_vault';
import { maxCraftCountForRecipe } from '../src/sim/professions/crafting';
import { PERFECTING_ATTEMPT_COST, PERFECTING_SKILL_REQ } from '../src/sim/professions/perfecting';
import { Sim } from '../src/sim/sim';
import type { InvSlot } from '../src/sim/types';
import {
  completeCraftCast,
  completeEnchantFamilyCast,
  runCraft,
  runRecharge,
} from './helpers/enchant_family_cast';
import { tsFilesUnder } from './helpers/ts_files_under';

const GUILD_ID = 7;
const JERKY = 'recipe_tough_jerky';
const SWORD = 'eastbrook_arming_sword';
const SWORD_RECIPE = 'recipe_eastbrook_arming_sword';
const APEX = 'wyrmfall_pendant';

interface Case {
  name: string;
  needs: readonly { itemId: string; count: number }[];
  prepare?: (sim: Sim) => void;
  act: (sim: Sim) => void;
  done: (sim: Sim) => boolean;
}

const meta = (sim: Sim) => {
  const m = sim.meta(sim.playerId);
  if (!m) throw new Error('missing meta');
  return m;
};
const reagents = (id: string) => {
  const recipe = recipeById(id);
  if (!recipe) throw new Error(`missing recipe ${id}`);
  return recipe.reagents;
};
const bagSlot = (sim: Sim, itemId: string) => meta(sim).inventory.find((s) => s.itemId === itemId);

const TRADABLE_PERFECTING = PERFECTING_ATTEMPT_COST.filter((c) => !ITEMS[c.itemId].soulbound);

const CASES: Case[] = [
  {
    name: 'crafting',
    needs: reagents(JERKY),
    act: (sim) => runCraft(sim, JERKY),
    done: (sim) => sim.countItem('tough_jerky') > 0,
  },
  {
    name: 'a commissioned craft',
    needs: reagents(SWORD_RECIPE),
    act: (sim) => {
      sim.craftItem(SWORD_RECIPE, true, sim.playerId, 1);
      completeCraftCast(sim);
    },
    done: (sim) => sim.countItem(SWORD) > 0,
  },
  {
    name: 'enchanting',
    needs: [{ itemId: 'arcane_dust', count: 5 }],
    prepare: (sim) => sim.addItem(SWORD, 1),
    act: (sim) => {
      sim.applyEnchant(SWORD, 'enchant_weapon_might');
      completeEnchantFamilyCast(sim);
    },
    done: (sim) => bagSlot(sim, SWORD)?.instance?.enchant !== undefined,
  },
  {
    name: 'perfecting',
    // The other two attempt materials are soulbound, so no guild bank can hold
    // them: they are carried, and only the tradable one is at stake.
    needs: TRADABLE_PERFECTING,
    prepare: (sim) => {
      meta(sim).craftSkills.jewelcrafting = PERFECTING_SKILL_REQ;
      sim.addItem(APEX, 1);
      for (const c of PERFECTING_ATTEMPT_COST)
        if (ITEMS[c.itemId].soulbound) sim.addItem(c.itemId, c.count);
    },
    act: (sim) => {
      const bag = meta(sim).inventory.findIndex((s) => s.itemId === APEX);
      sim.perfectItemAs(sim.playerId, { bag, itemId: APEX });
    },
    // Success or not, an admitted attempt binds the piece.
    done: (sim) => bagSlot(sim, APEX)?.instance?.boundTo !== undefined,
  },
  {
    name: 'recharging a tool charm',
    needs: [{ itemId: 'arcane_dust', count: 5 }],
    prepare: (sim) => {
      sim.addItem('copper_mining_pick', 1);
      sim.addItemInstance('gatherers_cache', { signer: meta(sim).name }, sim.playerId, 1);
      sim.slotToolEffect('mining', 'gatherers_cache');
      const slot = meta(sim).toolEffectSlots?.mining;
      if (!slot) throw new Error('no charm slotted');
      slot.durability = 0;
    },
    act: (sim) => runRecharge(sim, 'mining'),
    done: (sim) => (meta(sim).toolEffectSlots?.mining?.durability ?? 0) > 0,
  },
];

/** A guild leader at the banker with the materials in the guild bank only. */
function stockedSim(c: Case): Sim {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false });
  for (const e of sim.entities.values()) {
    if (e.templateId !== 'bursar_fernando') continue;
    sim.player.pos = { ...e.pos };
    sim.player.prevPos = { ...e.pos };
  }
  sim.rebucket(sim.player);
  sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'leader' });
  meta(sim).inventory = [];
  c.prepare?.(sim);
  const stock = (count: number): InvSlot[] => c.needs.map((n) => ({ itemId: n.itemId, count }));
  // Both places guild materials can sit, each enough on its own.
  sim.loadGuildBank(GUILD_ID, {
    treasury: 0,
    purchasedSlots: 24,
    inventory: stock(20),
    vaultRungs: 10,
    vault: stock(50),
  });
  sim.drainEvents();
  return sim;
}
const stores = (sim: Sim) => JSON.stringify(sim.guildBanks.get(GUILD_ID));

describe('guild materials are never spent by a crafting action', () => {
  it.each(CASES)('$name refuses until the materials are withdrawn', (c) => {
    expect(c.needs.length).toBeGreaterThan(0);
    const sim = stockedSim(c);
    // Vacuity guard: the vault really holds every material at stake.
    expect(sim.guildBanks.get(GUILD_ID)?.vault).toHaveLength(c.needs.length);
    const guild = stores(sim);
    const bags = JSON.stringify(meta(sim).inventory);
    c.act(sim);
    expect(c.done(sim)).toBe(false);
    expect(stores(sim)).toBe(guild);
    expect(JSON.stringify(meta(sim).inventory)).toBe(bags);

    while ((sim.guildBanks.get(GUILD_ID)?.vault.length ?? 0) > 0) {
      const left = sim.guildBanks.get(GUILD_ID)?.vault.length;
      guildVaultWithdraw(sim.ctx, 0, undefined, sim.playerId);
      expect(sim.guildBanks.get(GUILD_ID)?.vault.length).toBeLessThan(left ?? 0);
    }
    const afterWithdraw = stores(sim);
    c.act(sim);
    expect(c.done(sim)).toBe(true);
    expect(stores(sim)).toBe(afterWithdraw);
  });

  it('counts none of it toward how many can be made', () => {
    const sim = stockedSim(CASES[0]);
    const recipe = recipeById(JERKY);
    if (!recipe) throw new Error('missing recipe');
    expect(maxCraftCountForRecipe(sim.ctx, recipe, sim.playerId)).toBe(0);
  });
});

describe('the crafting code cannot reach guild stock', () => {
  const SIM = fileURLToPath(new URL('../src/sim', import.meta.url));
  const files = [
    ...tsFilesUnder(join(SIM, 'professions')).map((f) => f.full),
    ...['materials_vault', 'vault_craft_gate', 'vault_material_sources', 'vault_slot_ops'].map(
      (f) => join(SIM, `${f}.ts`),
    ),
  ];
  it('names no guild bank module, book or vault', () => {
    expect(files.length).toBeGreaterThan(60);
    // Comments may name the module (materials_vault.ts points at its sibling).
    const code = (f: string) => readFileSync(f, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
    const guildStock = /guildBanks|guild_bank|guild_vault|guildVault|GuildBank|GuildVault/;
    expect(guildStock.test("import { x } from '../guild_vault_store'")).toBe(true);
    const offenders = files.filter((f) => guildStock.test(code(f)));
    expect(offenders).toEqual([]);
  });
});
