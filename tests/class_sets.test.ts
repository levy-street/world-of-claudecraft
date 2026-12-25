// Saved sets through the real Sim: gear swaps that do not depend on slot order,
// gear matched by guid across an enchant, the action-bar layout and pet stance
// riding the record, rename and case-insensitive names, and persistence.

import { describe, expect, it } from 'vitest';
import {
  cleanSetName,
  SET_NAME_MAX_LEN,
  SET_PET_SLOT_COMMANDS,
  sanitizeSetLayout,
  uniqueSetName,
} from '../src/sim/class_set_record';
import { ITEMS } from '../src/sim/data';
import { slotAcceptsItem } from '../src/sim/equipment_rules';
import { itemCopyPin } from '../src/sim/item_copy_ref';
import { wornAsBagSlot } from '../src/sim/loadout_gear';
import { petOf, summonPet } from '../src/sim/pet/pet_commands';
import { findSetIndex } from '../src/sim/progression/class_sets';
import { Sim } from '../src/sim/sim';
import { migrateCharacterTalentsV2 } from '../src/sim/talent_save_migration';
import type { EquipSlot, ItemDef, SimEvent } from '../src/sim/types';
import { PET_SLOT_COMMANDS } from '../src/ui/hud/action_bar/pet_slot_core';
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

describe('a set saved before pieces stored their guid', () => {
  it('still follows the tracked copy through an enchant, by the guid inside its pin', () => {
    const { sim } = warrior();
    const m = meta(sim);
    const chest = findWearable(sim, 'chest', () => true);
    m.inventory.length = 0;
    m.equipment.chest = chest;
    m.equipmentInstance = { chest: { guid: 'copy-1' } };
    expect(sim.saveSet({ name: 'Raid', bar: [], captureGear: true })).toBe(0);
    delete m.loadouts[0].gear?.chest?.guid;

    delete m.equipment.chest;
    m.equipmentInstance = {};
    m.inventory.push({ itemId: chest, count: 1, instance: { guid: 'copy-2' } });
    m.inventory.push({ itemId: chest, count: 1, instance: { guid: 'copy-1', enchant: 'ench_x' } });
    expect(sim.switchLoadout(0)).toBe(true);
    expect(m.equipmentInstance?.chest?.guid).toBe('copy-1');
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
          attack: { type: 'ability', id: 'charge' },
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
    expect(saved.layout?.forms.normal?.attack).toEqual({ type: 'ability', id: 'charge' });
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

describe('review follow-ups: the gear loop', () => {
  it('reports one genuine refusal once, when a set asks for more Masterwrought than the cap', () => {
    const { sim } = warrior();
    const m = meta(sim);
    m.inventory.length = 0;
    const mw = (def: ItemDef) => def.masterwrought === true && def.quality !== 'legendary';
    const chest = findWearable(sim, 'chest', mw);
    const waist = findWearable(sim, 'waist', mw);
    const feet = findWearable(sim, 'feet', mw);
    for (const id of [chest, waist, feet]) sim.addItem(id, 1);
    // Pin the copies actually in the bags (tracked copies carry a guid).
    const pin = (id: string) => itemCopyPin(m.inventory.find((slot) => slot.itemId === id));
    m.loadouts = [
      {
        name: 'Greedy',
        alloc: { ...m.talents },
        bar: [],
        gear: {
          chest: { itemId: chest, pin: pin(chest) },
          waist: { itemId: waist, pin: pin(waist) },
          feet: { itemId: feet, pin: pin(feet) },
        },
      },
    ];
    sim.drainEvents();
    expect(sim.switchLoadout(0)).toBe(true);
    const events = sim.drainEvents();
    const result = gearResult(events);
    expect(result?.equipped).toBe(2);
    expect(result?.blocked).toBe(1);
    expect(
      events.filter((e) => e.type === 'error'),
      'the refusal is reported once',
    ).toHaveLength(1);
  });

  it('retries a piece whose copy another slot of the set frees up', () => {
    const { sim } = warrior();
    const m = meta(sim);
    m.inventory.length = 0;
    const plain = (def: ItemDef) => !def.masterwrought && def.quality !== 'legendary';
    const ringX = findWearable(sim, 'ring1', plain);
    const ringY = findWearable(sim, 'ring2', plain, new Set([ringX]));
    // X is worn in ring2 and the set wants it in ring1; Y waits in the bags for ring2.
    expect(wear(sim, ringX, 'ring2')).toBe(true);
    sim.addItem(ringY, 1);
    const pin = (id: string) =>
      id === ringX
        ? itemCopyPin(wornAsBagSlot(ringX, m.equipmentInstance?.ring2))
        : itemCopyPin(m.inventory.find((slot) => slot.itemId === id));
    m.loadouts = [
      {
        name: 'Rings',
        alloc: { ...m.talents },
        bar: [],
        gear: {
          ring1: { itemId: ringX, pin: pin(ringX) },
          ring2: { itemId: ringY, pin: pin(ringY) },
        },
      },
    ];
    sim.drainEvents();
    sim.switchLoadout(0);
    expect(m.equipment.ring1).toBe(ringX);
    expect(m.equipment.ring2).toBe(ringY);
    expect(gearResult(sim.drainEvents())?.notHeld).toBe(0);
  });
});

describe('review follow-ups: the record', () => {
  it('keeps the saved pet stance when a set is re-saved with no pet out', () => {
    const { sim } = warrior();
    const m = meta(sim);
    sim.saveSet({ name: 'Calm', bar: [] });
    m.loadouts[0] = { ...m.loadouts[0], pet: { mode: 'passive' } };
    sim.saveSet({ name: 'Calm', bar: ['charge'] });
    expect(m.loadouts[0].pet).toEqual({ mode: 'passive' });
  });

  it('keeps gear and layout on a talent-only re-save, and drops a malformed layout', () => {
    const { sim } = warrior();
    const m = meta(sim);
    const chest = findWearable(sim, 'chest', () => true);
    wear(sim, chest, 'chest');
    const layout = { v: 1, forms: { normal: { bar: [{ type: 'ability', id: 'charge' }] } } };
    sim.saveSet({ name: 'Keep', bar: [], captureGear: true, layout });
    sim.saveSet({ name: 'Keep', bar: [] });
    expect(m.loadouts[0].gear?.chest?.itemId).toBe(chest);
    expect(m.loadouts[0].layout).toEqual(layout);
    sim.saveSet({ name: 'Keep', bar: [], layout: 'garbage' });
    expect(m.loadouts[0].layout).toBeUndefined();
  });

  it('caps legacy bar ids at the action-bar id length', () => {
    const { sim } = warrior();
    sim.saveSet({ name: 'Long', bar: ['x'.repeat(65), 'charge', 7] });
    expect(meta(sim).loadouts[0].bar).toEqual([null, 'charge', null]);
  });

  it('round-trips a guid and a pet stance through a reconnect, and repairs bad rows', () => {
    const { sim, pid } = warrior();
    const m = meta(sim);
    m.loadouts = [
      {
        name: 'Raid',
        alloc: { ...m.talents },
        bar: [],
        gear: {
          chest: {
            itemId: findWearable(sim, 'chest', () => true),
            pin: 'p',
            guid: '0f8e2a6c-1b3d-4a5e-9f70-112233445566',
          },
        },
        pet: { mode: 'defensive', autoTaunt: true },
      },
    ];
    const state = JSON.parse(JSON.stringify(sim.serializeCharacter(pid)));
    state.loadouts.push({ name: 'Bad', alloc: m.talents, bar: [], pet: { mode: 'berserk' } });
    state.loadouts[0].gear.chest.guid = 'g'.repeat(100);
    state.loadouts.push({
      name: 'Kept',
      alloc: m.talents,
      bar: [],
      gear: {
        chest: {
          itemId: state.loadouts[0].gear.chest.itemId,
          pin: 'p',
          guid: '0f8e2a6c-1b3d-4a5e-9f70-112233445566',
        },
      },
    });
    const again = new Sim({
      seed: 7,
      playerClass: 'warrior',
      autoEquip: false,
      world: EMPTY_TEST_WORLD,
    });
    const pid2 = again.addPlayer('warrior', 'Again', { state });
    const sets = again.players.get(pid2)?.loadouts ?? [];
    // A malformed guid is dropped, not cut, so the piece still matches by its pin.
    expect(sets[0].gear?.chest).toEqual({ itemId: sets[0].gear?.chest?.itemId, pin: 'p' });
    expect(sets[2].gear?.chest?.guid).toBe('0f8e2a6c-1b3d-4a5e-9f70-112233445566');
    expect(sets[0].pet).toEqual({ mode: 'defensive', autoTaunt: true });
    expect(sets[1].pet, 'an unknown pet mode is dropped').toBeUndefined();
  });

  it('makes case-duplicate names from an older save unique on load', () => {
    const { sim, pid } = warrior();
    const state = JSON.parse(JSON.stringify(sim.serializeCharacter(pid)));
    const m = meta(sim);
    state.loadouts = [
      { name: 'Tank', alloc: m.talents, bar: [] },
      { name: 'tank', alloc: m.talents, bar: [] },
    ];
    const again = new Sim({
      seed: 7,
      playerClass: 'warrior',
      autoEquip: false,
      world: EMPTY_TEST_WORLD,
    });
    const pid2 = again.addPlayer('warrior', 'Again', { state });
    expect(again.players.get(pid2)?.loadouts.map((s) => s.name)).toEqual(['Tank', 'tank (2)']);
  });

  it('scrubs abilities a talent migration took away out of a saved layout', () => {
    const state = {
      level: 20,
      talents: { spec: 'arms', rows: {} },
      loadouts: [
        {
          name: 'Old',
          alloc: { spec: 'arms', rows: {} },
          bar: [],
          layout: {
            v: 1,
            forms: {
              normal: {
                bar: [
                  { type: 'ability', id: 'not_a_real_ability' },
                  { type: 'item', id: 'minor_healing_potion' },
                ],
              },
            },
          },
        },
      ],
      activeLoadout: 0,
      contentRevision: 0,
    } as unknown as Parameters<typeof migrateCharacterTalentsV2>[1];
    const migrated = migrateCharacterTalentsV2('warrior', state);
    expect(migrated.loadouts?.[0].layout?.forms.normal?.bar).toEqual([
      null,
      { type: 'item', id: 'minor_healing_potion' },
    ]);
  });
});

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe('review follow-ups: persisted shape and bounds', () => {
  it('re-saves a record from before sets existed without adding layout, pet or guid keys', () => {
    const { sim, pid } = warrior();
    const state = JSON.parse(JSON.stringify(sim.serializeCharacter(pid)));
    const chest = findWearable(sim, 'chest', () => true);
    const old = {
      name: 'Old',
      alloc: meta(sim).talents,
      bar: ['heroic_strike', null],
      gear: { chest: { itemId: chest, pin: 'p' } },
    };
    state.loadouts = [old];
    const again = new Sim({
      seed: 7,
      playerClass: 'warrior',
      autoEquip: false,
      world: EMPTY_TEST_WORLD,
    });
    const pid2 = again.addPlayer('warrior', 'Again', { state });
    const resaved = JSON.parse(JSON.stringify(again.serializeCharacter(pid2))).loadouts[0];
    expect(Object.keys(resaved).sort()).toEqual(['alloc', 'bar', 'gear', 'name']);
    expect(resaved.gear).toEqual({ chest: { itemId: chest, pin: 'p' } });
    expect(resaved.bar).toEqual(['heroic_strike', null]);
  });

  it('keeps only slots that name a real ability, item or pet command, in place', () => {
    const layout = sanitizeSetLayout({
      v: 1,
      forms: {
        normal: {
          bar: [
            { type: 'ability', id: 'heroic_strike' },
            { type: 'ability', id: 'x'.repeat(60) },
            { type: 'item', id: 'minor_healing_potion' },
            { type: 'item', id: 'not_an_item' },
            { type: 'pet', id: 'taunt' },
            { type: 'pet', id: 'dance' },
          ],
          attack: { type: 'ability', id: 'made_up' },
        },
      },
    });
    expect(layout?.forms.normal?.bar).toEqual([
      { type: 'ability', id: 'heroic_strike' },
      null,
      { type: 'item', id: 'minor_healing_potion' },
      null,
      { type: 'pet', id: 'taunt' },
      null,
    ]);
    expect(layout?.forms.normal?.attack).toBeNull();
  });

  it('holds the same pet commands the client pet slot does', () => {
    expect([...SET_PET_SLOT_COMMANDS].sort()).toEqual([...PET_SLOT_COMMANDS].sort());
  });

  it('never cuts a name inside an emoji', () => {
    const emoji = '\u{1F6E1}';
    const name = `${'a'.repeat(SET_NAME_MAX_LEN - 1)}${emoji}`;
    const clean = cleanSetName(name);
    expect(clean).toBe('a'.repeat(SET_NAME_MAX_LEN - 1));
    expect(LONE_SURROGATE.test(clean)).toBe(false);
    const dup = `${'b'.repeat(18)}${emoji}x`;
    const unique = uniqueSetName(dup, [{ name: dup }]);
    expect(LONE_SURROGATE.test(unique)).toBe(false);
    expect(unique.length).toBeLessThanOrEqual(SET_NAME_MAX_LEN);
    expect(unique.endsWith(' (2)')).toBe(true);
  });
});

describe('setSaved confirms only an accepted write', () => {
  it('fires on a save and a rename, and not on a refused save', () => {
    const { sim } = warrior();
    sim.drainEvents();
    expect(sim.saveSet({ name: 'Tank', bar: [], requestId: 4 })).toBe(0);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'setSaved', name: 'Tank', requestId: 4 }),
    );
    expect(sim.renameLoadout(0, 'Prot')).toBe(true);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'setSaved', name: 'Prot', from: 'Tank' }),
    );
    sim.player.inCombat = true;
    sim.saveSet({ name: 'Prot', bar: [], alloc: { ...meta(sim).talents, spec: 'fury' } });
    expect(sim.drainEvents().some((e) => e.type === 'setSaved')).toBe(false);
  });
});
