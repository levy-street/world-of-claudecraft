// Saved sets through the real Sim: gear swaps that do not depend on slot order,
// gear matched by guid across an enchant, the action-bar layout and pet stance
// riding the record, rename and case-insensitive names, and persistence.

import { describe, expect, it } from 'vitest';
import { sanitizeSetLayout } from '../src/sim/class_set_record';
import { ITEMS } from '../src/sim/data';
import { slotAcceptsItem } from '../src/sim/equipment_rules';
import { petOf, summonPet } from '../src/sim/pet/pet_commands';
import { findSetIndex } from '../src/sim/progression/class_sets';
import { Sim } from '../src/sim/sim';
import type { EquipSlot, ItemDef, SimEvent } from '../src/sim/types';
import { EMPTY_TEST_WORLD } from './sim_shared';

type GearResult = Extract<SimEvent, { type: 'loadoutGearResult' }>;

function warrior(level = 60): { sim: Sim; pid: number } {
  const sim = new Sim({
    seed: 7,
    playerClass: 'warrior',
    autoEquip: false,
    world: EMPTY_TEST_WORLD,
  });
  sim.setPlayerLevel(level, sim.playerId);
  return { sim, pid: sim.playerId };
}

function meta(sim: Sim) {
  const m = sim.players.get(sim.playerId);
  if (!m) throw new Error('no player meta');
  return m;
}

function gearResult(events: SimEvent[]): GearResult | undefined {
  return events.find((e): e is GearResult => e.type === 'loadoutGearResult');
}

/** Equip `itemId` into `slot` through the real IWorld equip path; true if it landed. */
function wear(sim: Sim, itemId: string, slot: EquipSlot): boolean {
  sim.addItem(itemId, 1);
  sim.equipItemToSlot(itemId, slot);
  return meta(sim).equipment[slot] === itemId;
}

/** A real item for `slot` matching `pick`, that this warrior can actually wear
 *  there. Probes on a scratch copy of the equipment and bags, then restores both,
 *  so the search never fills the bags or changes what is worn. */
function findWearable(
  sim: Sim,
  slot: EquipSlot,
  pick: (def: ItemDef) => boolean,
  skip: ReadonlySet<string> = new Set(),
): string {
  const m = meta(sim);
  const equipment = { ...m.equipment };
  const instances = structuredClone(m.equipmentInstance);
  const inventory = structuredClone(m.inventory);
  const restore = () => {
    m.equipment = { ...equipment };
    m.equipmentInstance = structuredClone(instances);
    m.inventory = structuredClone(inventory);
  };
  try {
    for (const def of Object.values(ITEMS)) {
      if (skip.has(def.id) || !slotAcceptsItem(def, slot) || !pick(def)) continue;
      const landed = wear(sim, def.id, slot);
      restore();
      if (landed) return def.id;
    }
  } finally {
    restore();
    sim.drainEvents();
  }
  throw new Error(`no wearable fixture for ${slot}`);
}

describe('applying a set does not depend on the order its pieces go on', () => {
  it('swaps between two sets that each wear two Masterwrought pieces in different slots', () => {
    const { sim } = warrior();
    const m = meta(sim);
    m.inventory.length = 0;
    const mw = (def: ItemDef) => def.masterwrought === true && def.quality !== 'legendary';
    const plain = (def: ItemDef) => !def.masterwrought && def.quality !== 'legendary';

    // Set A: Masterwrought in two EARLY slots (offhand, neck), plain chest and waist.
    const aOff = findWearable(sim, 'offhand', mw);
    const aNeck = findWearable(sim, 'neck', mw);
    const aChest = findWearable(sim, 'chest', plain);
    const aWaist = findWearable(sim, 'waist', plain, new Set([aChest]));
    for (const [id, slot] of [
      [aOff, 'offhand'],
      [aNeck, 'neck'],
      [aChest, 'chest'],
      [aWaist, 'waist'],
    ] as const) {
      expect(wear(sim, id, slot), `wear ${id} in ${slot}`).toBe(true);
    }
    expect(sim.saveSet({ name: 'A', bar: [], captureGear: true })).toBe(0);

    // Set B: Masterwrought in two LATE slots (chest, waist), plain offhand and neck.
    const used = new Set([aOff, aNeck, aChest, aWaist]);
    const bOff = findWearable(sim, 'offhand', plain, used);
    const bNeck = findWearable(sim, 'neck', plain, used);
    sim.unequipItem('offhand');
    sim.unequipItem('neck');
    const bChest = findWearable(sim, 'chest', mw, used);
    const bWaist = findWearable(sim, 'waist', mw, new Set([...used, bChest]));
    for (const [id, slot] of [
      [bOff, 'offhand'],
      [bNeck, 'neck'],
      [bChest, 'chest'],
      [bWaist, 'waist'],
    ] as const) {
      expect(wear(sim, id, slot), `wear ${id} in ${slot}`).toBe(true);
    }
    sim.drainEvents();

    // Back to A. Slot order puts the offhand and neck on while B's two
    // Masterwrought chest and waist are still worn; the apply must not refuse them.
    expect(sim.switchLoadout(0)).toBe(true);
    const events = sim.drainEvents();
    expect(m.equipment.offhand).toBe(aOff);
    expect(m.equipment.neck).toBe(aNeck);
    expect(m.equipment.chest).toBe(aChest);
    expect(m.equipment.waist).toBe(aWaist);
    expect(
      events.filter((e) => e.type === 'error').map((e) => (e as { text: string }).text),
      'no equip refusals along the way',
    ).toEqual([]);
    const result = gearResult(events);
    expect(result?.equipped).toBe(4);
    expect(result?.blocked ?? 0).toBe(0);
    expect(result?.copyGone).toBe(0);
  });

  it('reports a piece the player cannot wear as blocked, not as a missing copy', () => {
    const { sim } = warrior();
    const m = meta(sim);
    const chest = findWearable(sim, 'chest', (def) => (def.requiredLevel ?? 0) >= 20);
    expect(wear(sim, chest, 'chest')).toBe(true);
    expect(sim.saveSet({ name: 'High', bar: [], captureGear: true })).toBe(0);
    sim.unequipItem('chest');
    // Drop below the piece's level requirement: it is held but cannot go on.
    sim.setPlayerLevel(10, sim.playerId);
    sim.drainEvents();
    sim.switchLoadout(0);
    const result = gearResult(sim.drainEvents());
    expect(m.equipment.chest).toBeUndefined();
    expect(result?.blocked).toBe(1);
    expect(result?.copyGone).toBe(0);
    expect(result?.notHeld).toBe(0);
  });
});

describe('a set keeps a tracked piece across an enchant', () => {
  it('matches a guid-carrying copy by its guid, not its changed pin', () => {
    const { sim } = warrior();
    const m = meta(sim);
    const chest = findWearable(sim, 'chest', () => true);
    m.inventory.length = 0;
    m.equipment.chest = chest;
    m.equipmentInstance = { chest: { guid: 'copy-1' } };
    expect(sim.saveSet({ name: 'Raid', bar: [], captureGear: true })).toBe(0);
    expect(m.loadouts[0].gear?.chest?.guid).toBe('copy-1');

    // Take it off and enchant it: the pin changes, the guid does not. A second,
    // plain copy of the same id sits beside it and must not be the one chosen.
    delete m.equipment.chest;
    m.equipmentInstance = {};
    m.inventory.push({ itemId: chest, count: 1 });
    m.inventory.push({ itemId: chest, count: 1, instance: { guid: 'copy-1', enchant: 'ench_x' } });
    sim.drainEvents();

    expect(sim.switchLoadout(0)).toBe(true);
    expect(m.equipmentInstance?.chest?.guid).toBe('copy-1');
    expect(m.equipmentInstance?.chest?.enchant).toBe('ench_x');
    expect(gearResult(sim.drainEvents())?.equipped).toBe(1);
  });
});

describe('a set carries its action-bar layout and pet stance', () => {
  it('stores a bounded layout without per-spec bars and survives a reconnect', () => {
    const { sim, pid } = warrior();
    const layout = {
      v: 1,
      forms: {
        normal: {
          bar: [
            { type: 'ability', id: 'heroic_strike' },
            null,
            { type: 'item', id: 'minor_healing_potion' },
          ],
          attack: { type: 'ability', id: 'attack' },
        },
      },
      specs: { arms: { bar: [{ type: 'ability', id: 'mortal_strike' }] } },
    };
    expect(sim.saveSet({ name: 'Bar', bar: ['heroic_strike'], layout })).toBe(0);
    const saved = meta(sim).loadouts[0];
    expect(saved.layout?.forms.normal?.bar[2]).toEqual({
      type: 'item',
      id: 'minor_healing_potion',
    });
    expect(saved.layout?.forms.normal?.attack).toEqual({ type: 'ability', id: 'attack' });
    expect(saved.layout && 'specs' in saved.layout, 'per-spec bars are never stored').toBe(false);

    const state = JSON.parse(JSON.stringify(sim.serializeCharacter(pid)));
    const again = new Sim({
      seed: 7,
      playerClass: 'warrior',
      autoEquip: false,
      world: EMPTY_TEST_WORLD,
    });
    const pid2 = again.addPlayer('warrior', 'Again', { state });
    expect(again.players.get(pid2)?.loadouts[0].layout).toEqual(saved.layout);
  });

  it('rejects an oversized or malformed layout without failing the save', () => {
    const { sim } = warrior();
    const huge = { v: 1, forms: { normal: { bar: Array.from({ length: 500 }, () => null) } } };
    expect(sim.saveSet({ name: 'Huge', bar: [], layout: huge })).toBe(0);
    expect(meta(sim).loadouts[0].layout).toBeUndefined();
    expect(sanitizeSetLayout('nope')).toBeUndefined();
  });

  it('captures the pet stance on save and re-applies it to the pet that is out', () => {
    const sim = new Sim({
      seed: 11,
      playerClass: 'warlock',
      noPlayer: true,
      world: EMPTY_TEST_WORLD,
    });
    const pid = sim.addPlayer('warlock', 'Demonist') as number;
    sim.setPlayerLevel(20, pid);
    const owner = sim.entities.get(pid);
    if (!owner) throw new Error('no owner');
    summonPet(sim.ctx, owner, 'gloomshade');
    const pet = petOf(sim.ctx, pid);
    if (!pet) throw new Error('no pet');
    pet.petMode = 'passive';
    expect(sim.saveSet({ name: 'Calm', bar: [] }, pid)).toBe(0);
    expect(sim.players.get(pid)?.loadouts[0].pet?.mode).toBe('passive');

    pet.petMode = 'aggressive';
    expect(sim.switchLoadout(0, pid)).toBe(true);
    expect(petOf(sim.ctx, pid)?.petMode).toBe('passive');
  });
});

describe('set names', () => {
  it('treats names case-insensitively: a re-save overwrites, a lookup finds it', () => {
    const { sim } = warrior();
    expect(sim.saveSet({ name: 'Tank', bar: [] })).toBe(0);
    expect(sim.saveSet({ name: '  tank ', bar: ['taunt'] })).toBe(0);
    const m = meta(sim);
    expect(m.loadouts).toHaveLength(1);
    expect(m.loadouts[0].name).toBe('tank');
    expect(findSetIndex(m.loadouts, 'TANK')).toBe(0);
    expect(findSetIndex(m.loadouts, 'dps')).toBe(-1);
  });

  it('renames a set and refuses a name another set already uses', () => {
    const { sim } = warrior();
    sim.saveSet({ name: 'Tank', bar: [] });
    sim.saveSet({ name: 'DPS', bar: [] });
    expect(sim.renameLoadout(0, 'Protection')).toBe(true);
    expect(meta(sim).loadouts.map((s) => s.name)).toEqual(['Protection', 'DPS']);
    expect(sim.renameLoadout(0, 'dps')).toBe(false);
    expect(sim.renameLoadout(0, '   ')).toBe(false);
    expect(meta(sim).loadouts[0].name).toBe('Protection');
  });

  it('does not count a set saved over an existing name against the cap', () => {
    const { sim } = warrior();
    for (let i = 0; i < 10; i++) expect(sim.saveSet({ name: `S${i}`, bar: [] })).toBe(i);
    expect(sim.saveSet({ name: 'Eleven', bar: [] })).toBe(-1);
    expect(sim.saveSet({ name: 's3', bar: [] })).toBe(3);
  });
});
