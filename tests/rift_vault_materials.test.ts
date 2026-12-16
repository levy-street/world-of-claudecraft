// Rift Forge currency in the Materials Vault: Rift Essence and every rift gem
// (src/sim/rift/rift_vault_materials.ts) are kind 'tool' items the material
// registry admits by name, so they stack in the vault instead of only the
// personal bank tab. The item-safety covenant holds on every move: carried
// plus vaulted count of an id is identical before and after.
import { describe, expect, it } from 'vitest';
import { RIFT_ESSENCE_ITEM_ID, RIFT_GEM_IDS } from '../src/sim/content/rift/items';
import { BUILTIN_WORLD, ITEMS } from '../src/sim/data';
import { isMaterialItemId } from '../src/sim/material_ids';
import {
  isVaultDepositableSlot,
  vaultMaterialIds,
  vaultStoredCount,
} from '../src/sim/materials_vault';
import { RIFT_VAULT_MATERIAL_ITEM_IDS } from '../src/sim/rift/rift_vault_materials';
import { RIFT_GEM_DEFS } from '../src/sim/rift/riftforged_band';
import { Sim } from '../src/sim/sim';
import type { Entity, WorldContent } from '../src/sim/types';

const BANKER = 'bursar_fernando';
const WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: { [BANKER]: BUILTIN_WORLD.npcs[BANKER] },
  groundObjects: [],
};

function makeSim(): Sim {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false, world: WORLD });
  let banker: Entity | undefined;
  for (const e of sim.entities.values()) {
    if (e.kind === 'npc' && e.templateId === BANKER) banker = e;
  }
  if (!banker) throw new Error('banker not spawned');
  const p = sim.entities.get(sim.playerId)!;
  p.pos = { ...banker.pos };
  p.prevPos = { ...p.pos };
  sim.rebucket(p);
  return sim;
}

const carried = (sim: Sim, itemId: string) =>
  sim.meta(sim.playerId)!.inventory.reduce((n, s) => (s.itemId === itemId ? n + s.count : n), 0);
const held = (sim: Sim, itemId: string) =>
  carried(sim, itemId) + vaultStoredCount(sim.meta(sim.playerId)!.vault, itemId);
const errors = (sim: Sim) =>
  sim
    .drainEvents()
    .filter((e) => e.type === 'error')
    .map((e) => (e as { text?: string }).text);

// One legacy A-rank secondary and one ranked gem from the Riftforged ladder.
const LEGACY_GEM = 'rift_gem_crimson';
const RANKED_GEM = RIFT_GEM_DEFS.find((g) => g.rank === 'D')!.id;

describe('the rift vault material list', () => {
  it('is Rift Essence plus every rift gem, each a live kind-tool def', () => {
    expect(RIFT_VAULT_MATERIAL_ITEM_IDS[0]).toBe(RIFT_ESSENCE_ITEM_ID);
    expect(RIFT_VAULT_MATERIAL_ITEM_IDS.slice(1)).toEqual(RIFT_GEM_DEFS.map((g) => g.id));
    for (const id of RIFT_GEM_IDS) expect(RIFT_VAULT_MATERIAL_ITEM_IDS).toContain(id);
    expect(RIFT_VAULT_MATERIAL_ITEM_IDS).toContain(RANKED_GEM);
    expect(new Set(RIFT_VAULT_MATERIAL_ITEM_IDS).size).toBe(RIFT_VAULT_MATERIAL_ITEM_IDS.length);
    // Essence plus the 50 gems: the 51 behind the 118 -> 169 material-count pins
    // in bags / materials_vault_bootstrap / material_taxonomy_bootstrap tests.
    expect(RIFT_VAULT_MATERIAL_ITEM_IDS.length).toBe(51);
    for (const id of RIFT_VAULT_MATERIAL_ITEM_IDS) {
      expect(ITEMS[id]?.kind, id).toBe('tool');
      expect(isMaterialItemId(id), id).toBe(true);
    }
  });

  it('admits no other rift item: band, core, frame and patterns stay out', () => {
    const others = Object.keys(ITEMS).filter(
      (id) => /rift/.test(id) && !RIFT_VAULT_MATERIAL_ITEM_IDS.includes(id),
    );
    expect(others.length).toBeGreaterThan(0);
    for (const id of others) expect(isMaterialItemId(id), id).toBe(false);
  });
});

describe('Rift Essence and rift gems stack in the Materials Vault', () => {
  it('deposit moves each into the vault and withdraw returns it, conserving the count', () => {
    const sim = makeSim();
    const m = sim.meta(sim.playerId)!;
    m.vault = { stock: {}, special: [], upgrades: 1 };
    for (const [id, n] of [
      [RIFT_ESSENCE_ITEM_ID, 37],
      [LEGACY_GEM, 3],
      [RANKED_GEM, 2],
    ] as const) {
      sim.addItem(id, n);
      const slot = m.inventory.findIndex((s) => s.itemId === id);
      expect(isVaultDepositableSlot(m.inventory[slot], vaultMaterialIds()), id).toBe(true);
      const before = held(sim, id);
      sim.drainEvents();
      sim.vaultDeposit(slot);
      expect(errors(sim), id).toEqual([]);
      expect(carried(sim, id), id).toBe(0);
      expect(vaultStoredCount(m.vault, id), id).toBe(n);
      expect(held(sim, id), id).toBe(before);

      sim.vaultWithdraw(id);
      expect(errors(sim), id).toEqual([]);
      expect(carried(sim, id), id).toBe(n);
      expect(vaultStoredCount(m.vault, id), id).toBe(0);
    }
  });

  it('the regular bank tab still takes them, like any other material', () => {
    const sim = makeSim();
    const m = sim.meta(sim.playerId)!;
    for (const [id, n] of [
      [RIFT_ESSENCE_ITEM_ID, 25],
      [LEGACY_GEM, 2],
      [RANKED_GEM, 3],
      ['copper_ore', 5], // a gathered material, for the same-rule comparison
    ] as const) {
      sim.addItem(id, n);
      const slot = m.inventory.findIndex((s) => s.itemId === id);
      sim.drainEvents();
      sim.bankDeposit(slot);
      expect(errors(sim), id).toEqual([]);
      expect(carried(sim, id), id).toBe(0);
      const banked = m.bank.inventory.reduce((k, s) => (s.itemId === id ? k + s.count : k), 0);
      expect(banked, id).toBe(n);
    }
  });

  it('deposit-all sweeps essence and gems together into the vault', () => {
    const sim = makeSim();
    const m = sim.meta(sim.playerId)!;
    m.vault = { stock: {}, special: [], upgrades: 1 };
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 12);
    sim.addItem(LEGACY_GEM, 1);
    sim.addItem(RANKED_GEM, 4);
    sim.drainEvents();
    sim.vaultDepositAll();
    expect(errors(sim)).toEqual([]);
    expect(vaultStoredCount(m.vault, RIFT_ESSENCE_ITEM_ID)).toBe(12);
    expect(vaultStoredCount(m.vault, LEGACY_GEM)).toBe(1);
    expect(vaultStoredCount(m.vault, RANKED_GEM)).toBe(4);
    for (const id of [RIFT_ESSENCE_ITEM_ID, LEGACY_GEM, RANKED_GEM]) {
      expect(carried(sim, id), id).toBe(0);
    }
  });
});
