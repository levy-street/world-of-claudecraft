// Applying a saved build must put on EVERY saved piece the character holds and may
// wear (src/sim/progression/loadout_gear_apply.ts, src/sim/loadout_gear_match.ts).
//
// Each case below is one way the old single pass over the slots changed only part
// of the equipment. They run through the real Sim, saving and switching the way the
// game does, because the causes lived in how the equip command, the bags and the
// saved copies interact rather than in any one of them.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bagCapacity } from '../src/sim/bags';
import { emptyAllocation } from '../src/sim/content/talents';
import { ITEMS } from '../src/sim/data';
import { itemCopyPin } from '../src/sim/item_copy_ref';
import { buildGearSet } from '../src/sim/loadout_gear';
import { GEAR_MATCH, gearMatch } from '../src/sim/loadout_gear_match';
import { Sim } from '../src/sim/sim';
import type { EquipSlot, InvSlot, ItemDef, ItemInstancePayload, SimEvent } from '../src/sim/types';
import { EMPTY_TEST_WORLD } from './sim_shared';

type Worn = Partial<Record<EquipSlot, string | { id: string; instance: ItemInstancePayload }>>;

const armor = (id: string, slot: string, extra: Partial<ItemDef> = {}): ItemDef =>
  ({
    id,
    name: id,
    kind: 'armor',
    slot,
    quality: 'rare',
    stats: { sta: 1 },
    sellValue: 1,
    ...extra,
  }) as ItemDef;

const weapon = (id: string, hand: string, extra: Partial<ItemDef> = {}): ItemDef =>
  ({
    id,
    name: id,
    kind: 'weapon',
    slot: 'mainhand',
    hand,
    quality: 'rare',
    weapon: { min: 1, max: 2, speed: 2 },
    stats: { str: 1 },
    sellValue: 1,
    ...extra,
  }) as ItemDef;

const FIXTURES: ItemDef[] = [
  armor('t_ring_a', 'ring'),
  armor('t_ring_b', 'ring'),
  armor('t_ring_c', 'ring'),
  armor('t_ring_high', 'ring', { requiredLevel: 20 } as Partial<ItemDef>),
  armor('t_mw_ring_1', 'ring', { masterwrought: true } as Partial<ItemDef>),
  armor('t_mw_ring_2', 'ring', { masterwrought: true } as Partial<ItemDef>),
  armor('t_mw_neck', 'neck', { masterwrought: true } as Partial<ItemDef>),
  armor('t_mw_waist', 'waist', { masterwrought: true } as Partial<ItemDef>),
  armor('t_mw_neck_high', 'neck', { masterwrought: true, requiredLevel: 20 } as Partial<ItemDef>),
  armor('t_neck', 'neck'),
  armor('t_waist', 'waist'),
  armor('t_legend_ring', 'ring', { quality: 'legendary' }),
  armor('t_legend_ring_heroic', 'ring', {
    quality: 'legendary',
    heroicOf: 't_legend_ring',
  } as Partial<ItemDef>),
  armor('t_shield', 'offhand', { shield: true } as Partial<ItemDef>),
  weapon('t_sword', 'onehand'),
  weapon('t_sword_big', 'onehand', { weapon: { min: 50, max: 90, speed: 2 } } as Partial<ItemDef>),
  weapon('t_mw_sword', 'onehand', { masterwrought: true } as Partial<ItemDef>),
  weapon('t_mw_great', 'twohand', { masterwrought: true } as Partial<ItemDef>),
  weapon('t_great_1', 'twohand'),
  weapon('t_great_2', 'twohand'),
];

beforeAll(() => {
  for (const def of FIXTURES) ITEMS[def.id] = def;
});
afterAll(() => {
  for (const def of FIXTURES) delete ITEMS[def.id];
});

function rig() {
  const sim = new Sim({
    seed: 11,
    playerClass: 'warrior',
    autoEquip: false,
    world: EMPTY_TEST_WORLD,
  });
  sim.setPlayerLevel(20);
  const pid = sim.playerId;
  const meta = sim.players.get(pid);
  if (!meta) throw new Error('no meta');
  meta.inventory.length = 0;

  const wear = (set: Worn): void => {
    meta.equipment = {};
    meta.equipmentInstance = {};
    for (const [slot, piece] of Object.entries(set) as [EquipSlot, Worn[EquipSlot]][]) {
      if (!piece) continue;
      meta.equipment[slot] = typeof piece === 'string' ? piece : piece.id;
      if (typeof piece !== 'string') meta.equipmentInstance[slot] = structuredClone(piece.instance);
    }
  };
  const save = (name: string, set: Worn, spec: string | null = null): number => {
    wear(set);
    const index = sim.saveLoadout(name, [], pid, { ...emptyAllocation(), spec }, true);
    expect(index, `saved ${name}`).toBeGreaterThanOrEqual(0);
    return index;
  };
  const bag = (...slots: (string | InvSlot)[]): void => {
    meta.inventory.length = 0;
    for (const s of slots) meta.inventory.push(typeof s === 'string' ? { itemId: s, count: 1 } : s);
  };
  const fillBags = (free = 0): void => {
    while (meta.inventory.length < bagCapacity(meta.bags) - free) {
      // An instance keeps the filler from stacking into one slot.
      meta.inventory.push({
        itemId: 't_ring_c',
        count: 1,
        instance: { signer: `Filler${meta.inventory.length}` },
      });
    }
  };
  const swap = (index: number) => {
    sim.drainEvents();
    expect(sim.switchLoadout(index, pid)).toBe(true);
    const events: SimEvent[] = sim.drainEvents();
    const result = events.find(
      (e): e is Extract<SimEvent, { type: 'loadoutGearResult' }> => e.type === 'loadoutGearResult',
    );
    if (!result) throw new Error('no gear result');
    return { result, errors: events.filter((e) => e.type === 'error') };
  };
  return { sim, pid, meta, wear, save, bag, fillBags, swap };
}

/** Every item id held anywhere, sorted, to prove a swap neither loses nor copies. */
function holdings(meta: ReturnType<typeof rig>['meta']): string[] {
  return [
    ...Object.values(meta.equipment),
    ...meta.inventory.flatMap((s) => Array<string>(s.count).fill(s.itemId)),
  ].sort();
}

describe('worn-count limits do not depend on slot order', () => {
  it('swaps between two builds that each wear two Masterwrought pieces', () => {
    const r = rig();
    const a = r.save('A', {
      neck: 't_neck',
      waist: 't_waist',
      ring1: 't_mw_ring_1',
      ring2: 't_mw_ring_2',
    });
    const b = r.save('B', {
      neck: 't_mw_neck',
      waist: 't_mw_waist',
      ring1: 't_ring_a',
      ring2: 't_ring_b',
    });
    r.bag('t_neck', 't_waist', 't_mw_ring_1', 't_mw_ring_2');
    const before = holdings(r.meta);

    // Back and forth twice: each direction meets the limit from the other side.
    for (let i = 0; i < 2; i++) {
      const toA = r.swap(a);
      expect(r.meta.equipment).toEqual({
        neck: 't_neck',
        waist: 't_waist',
        ring1: 't_mw_ring_1',
        ring2: 't_mw_ring_2',
      });
      const toB = r.swap(b);
      expect(r.meta.equipment).toEqual({
        neck: 't_mw_neck',
        waist: 't_mw_waist',
        ring1: 't_ring_a',
        ring2: 't_ring_b',
      });
      // The gear is checked both ways before the report, so a failure names the swap.
      for (const { result, errors } of [toA, toB]) {
        expect(result).toMatchObject({ equipped: 4, blocked: 0, missed: [] });
        expect(errors, 'a swap that works shows no refusal').toEqual([]);
      }
    }
    expect(holdings(r.meta)).toEqual(before);
  });

  it('takes off a worn piece the build does not include when it blocks one it does', () => {
    const r = rig();
    const b = r.save('B', { neck: 't_mw_neck' });
    r.wear({ ring1: 't_mw_ring_1', ring2: 't_mw_ring_2' });
    r.bag('t_mw_neck');
    const { result, errors } = r.swap(b);
    expect(r.meta.equipment.neck).toBe('t_mw_neck');
    expect(result).toMatchObject({ equipped: 1, blocked: 0 });
    expect(errors).toEqual([]);
    expect(holdings(r.meta)).toEqual(['t_mw_neck', 't_mw_ring_1', 't_mw_ring_2']);
  });

  it('trades a unique-equipped family between ring slots', () => {
    const r = rig();
    const b = r.save('B', { ring1: 't_ring_a', ring2: 't_legend_ring_heroic' });
    r.wear({ ring1: 't_legend_ring', ring2: 't_ring_a' });
    r.bag('t_legend_ring_heroic');
    const { result } = r.swap(b);
    expect(r.meta.equipment).toEqual({ ring1: 't_ring_a', ring2: 't_legend_ring_heroic' });
    expect(result.missed).toEqual([]);
  });
});

describe('a saved piece worn in another slot', () => {
  it('trades two rings worn the other way round, with their own payloads and full bags', () => {
    const r = rig();
    const instance = { enchant: 'ring_enchant' };
    const saved = r.save('A', { ring1: { id: 't_ring_a', instance }, ring2: 't_ring_b' });
    r.wear({ ring1: 't_ring_b', ring2: { id: 't_ring_a', instance } });
    r.bag();
    r.fillBags();
    const bags = structuredClone(r.meta.inventory);

    const { result } = r.swap(saved);
    expect(r.meta.equipment).toEqual({ ring1: 't_ring_a', ring2: 't_ring_b' });
    expect(r.meta.equipmentInstance).toEqual({ ring1: instance });
    expect(r.meta.inventory, 'the bags are untouched').toEqual(bags);
    expect(result).toMatchObject({ equipped: 2, notHeld: 0 });
  });

  it('settles a chain: one ring moves over and a third comes from the bags', () => {
    const r = rig();
    const saved = r.save('A', { ring1: 't_ring_a', ring2: 't_ring_c' });
    r.wear({ ring1: 't_ring_b', ring2: 't_ring_a' });
    r.bag('t_ring_c');
    r.swap(saved);
    expect(r.meta.equipment).toEqual({ ring1: 't_ring_a', ring2: 't_ring_c' });
    expect(r.meta.inventory.map((s) => s.itemId)).toEqual(['t_ring_b']);
  });
});

describe('weapons with full bags', () => {
  it('goes from sword and shield to two two-handers without needing a free slot', () => {
    // Mainhand first wants to bench the sword AND the shield for one incoming
    // weapon, which full bags refuse. Offhand first is one for one.
    const r = rig();
    const fury = r.save('Fury', { mainhand: 't_great_1', offhand: 't_great_2' }, 'fury');
    const prot = r.save('Prot', { mainhand: 't_sword', offhand: 't_shield' }, 'prot');
    r.bag('t_great_1', 't_great_2');
    r.fillBags();
    const before = holdings(r.meta);

    const toFury = r.swap(fury);
    expect(r.meta.equipment).toEqual({ mainhand: 't_great_1', offhand: 't_great_2' });
    expect(toFury.result).toMatchObject({ equipped: 2, blocked: 0 });
    expect(toFury.errors).toEqual([]);

    const toProt = r.swap(prot);
    expect(r.meta.equipment).toEqual({ mainhand: 't_sword', offhand: 't_shield' });
    expect(toProt.result.missed).toEqual([]);
    expect(holdings(r.meta), 'nothing lost or copied').toEqual(before);
  });
});

describe('a saved copy that changed on the way', () => {
  const swapWith = (saved: ItemInstancePayload | undefined, held: ItemInstancePayload[]) => {
    const r = rig();
    const index = r.save('A', { neck: saved ? { id: 't_neck', instance: saved } : 't_neck' });
    r.wear({});
    r.bag(...held.map((instance) => ({ itemId: 't_neck', count: 1, instance })));
    return { r, ...r.swap(index) };
  };

  it('still equips a piece that was locked after the save', () => {
    const { r, result } = swapWith({ enchant: 'x' }, [{ enchant: 'x', locked: true }]);
    expect(r.meta.equipment.neck).toBe('t_neck');
    expect(result).toMatchObject({ equipped: 1, copyGone: 0 });
  });

  it('still equips a bound piece whose session entity id moved', () => {
    const { result } = swapWith({ enchant: 'x', boundTo: 7 }, [{ enchant: 'x', boundTo: 912 }]);
    expect(result).toMatchObject({ equipped: 1, copyGone: 0 });
  });

  it('follows a tracked copy by its guid through a new enchant', () => {
    const guid = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
    const other = '3f2504e0-4f89-41d3-9a0c-0305e82c3302';
    const { r } = swapWith({ guid, enchant: 'old' }, [
      { guid, enchant: 'new' },
      { guid: other, enchant: 'newer' },
    ]);
    expect(r.meta.equipmentInstance.neck?.guid).toBe(guid);
  });

  it('equips the only copy held when it was enchanted after the save', () => {
    const { r, result } = swapWith(undefined, [{ enchant: 'x' }]);
    expect(r.meta.equipmentInstance.neck?.enchant).toBe('x');
    expect(result.copyGone).toBe(0);
  });

  it('does not guess between two changed copies, and names the piece', () => {
    const { r, result } = swapWith(undefined, [{ enchant: 'x' }, { enchant: 'y' }]);
    expect(r.meta.equipment.neck).toBeUndefined();
    expect(result).toMatchObject({ equipped: 0, copyGone: 1, missed: ['t_neck'] });
  });

  it('never settles an enchanted save for an unenchanted copy', () => {
    const r = rig();
    const index = r.save('A', { neck: { id: 't_neck', instance: { enchant: 'x' } } });
    r.wear({});
    r.bag('t_neck');
    expect(r.swap(index).result).toMatchObject({ equipped: 0, copyGone: 1 });
    expect(r.meta.equipment.neck).toBeUndefined();
  });

  it('leaves a changed copy to the slot that saved exactly it', () => {
    const r = rig();
    const enchanted = { enchant: 'x' };
    const index = r.save('A', {
      ring1: 't_ring_a',
      ring2: { id: 't_ring_a', instance: enchanted },
    });
    r.wear({});
    r.bag({ itemId: 't_ring_a', count: 1, instance: enchanted });
    const { result } = r.swap(index);
    expect(r.meta.equipment).toEqual({ ring2: 't_ring_a' });
    expect(result.equipped).toBe(1);
    expect(result.missed).toEqual(['t_ring_a']);
  });

  it('grades an unreadable saved pin as no match instead of throwing', () => {
    expect(gearMatch({ itemId: 't_neck', pin: 'not json' }, { itemId: 't_neck', count: 1 })).toBe(
      GEAR_MATCH.NONE,
    );
  });

  it('keeps a masterwork copy distinct from an ordinary one', () => {
    const pin = itemCopyPin({ itemId: 't_neck', count: 1 });
    const instance = { rolled: { masterwork: true, stats: { sta: 3 } } };
    expect(gearMatch({ itemId: 't_neck', pin }, { itemId: 't_neck', count: 1, instance })).toBe(
      GEAR_MATCH.NONE,
    );
  });
});

describe('a piece that really cannot go on is reported', () => {
  it('counts it as blocked, names it, gives the reason, and still equips the rest', () => {
    const r = rig();
    const index = r.save('A', { neck: 't_neck', ring1: 't_ring_high' });
    r.sim.setPlayerLevel(15);
    r.wear({});
    r.bag('t_neck', 't_ring_high');
    const { result, errors } = r.swap(index);
    expect(r.meta.equipment).toEqual({ neck: 't_neck' });
    expect(result).toMatchObject({
      equipped: 1,
      blocked: 1,
      copyGone: 0,
      missed: ['t_ring_high'],
    });
    expect(errors, 'the equip refusal is shown once').toHaveLength(1);
  });
});

/** A bag copy of `itemId` carrying `instance`. */
const copy = (itemId: string, instance: ItemInstancePayload): InvSlot => ({
  itemId,
  count: 1,
  instance: structuredClone(instance),
});
const at = (id: string, instance: ItemInstancePayload) => ({ id, instance });

describe('which copy is used, judged over everything held and worn', () => {
  it('never puts on a copy with a different enchant, and says so', () => {
    // The PvP girdle is in the bank and the PvE one is in the bags or already on.
    for (const wearIt of [false, true]) {
      const r = rig();
      const index = r.save('PvP', { waist: at('t_waist', { enchant: 'pvp' }) });
      r.wear(wearIt ? { waist: at('t_waist', { enchant: 'pve' }) } : {});
      r.bag(...(wearIt ? [] : [copy('t_waist', { enchant: 'pve' })]));
      const { result } = r.swap(index);
      expect(result).toMatchObject({ equipped: 0, alreadyWorn: 0, copyGone: 1 });
      expect(result.missed).toEqual(['t_waist']);
      expect(r.meta.equipment.waist).toBe(wearIt ? 't_waist' : undefined);
    }
  });

  it('puts on a pair of one item when both were enchanted after the save', () => {
    for (const second of ['x', 'y']) {
      const r = rig();
      const index = r.save('A', { ring1: 't_ring_a', ring2: 't_ring_a' });
      r.wear({});
      r.bag(copy('t_ring_a', { enchant: 'x' }), copy('t_ring_a', { enchant: second }));
      expect(r.swap(index).result).toMatchObject({ equipped: 2, copyGone: 0, missed: [] });
    }
  });

  it('reserves one matching copy for the slot that saved it, not every copy', () => {
    const r = rig();
    const x = { enchant: 'x' };
    const index = r.save('A', { ring1: 't_ring_a', ring2: at('t_ring_a', x) });
    r.wear({});
    r.bag(copy('t_ring_a', x), copy('t_ring_a', x));
    expect(r.swap(index).result).toMatchObject({ equipped: 2, missed: [] });
    expect(r.swap(index).result).toMatchObject({ equipped: 0, alreadyWorn: 2, missed: [] });
  });

  it('trades worn rings that were both enchanted after the save', () => {
    const r = rig();
    const index = r.save('A', { ring1: 't_ring_a', ring2: 't_ring_b' });
    r.wear({
      ring1: at('t_ring_b', { enchant: 'x' }),
      ring2: at('t_ring_a', { enchant: 'y' }),
    });
    r.bag();
    expect(r.swap(index).result).toMatchObject({ equipped: 2, notHeld: 0, missed: [] });
    expect(r.meta.equipment).toEqual({ ring1: 't_ring_a', ring2: 't_ring_b' });
  });

  it('moves the exact copy over from another slot before trying a changed one', () => {
    const r = rig();
    const index = r.save('A', { ring1: 't_ring_a' });
    r.wear({ ring2: 't_ring_a' });
    r.bag(copy('t_ring_a', { enchant: 'x' }));
    r.swap(index);
    expect(r.meta.equipment).toEqual({ ring1: 't_ring_a' });
    expect(r.meta.equipmentInstance).toEqual({});
  });

  it('keeps a piece that was enchanted while it stayed on', () => {
    const r = rig();
    const index = r.save('A', { neck: 't_neck' });
    r.wear({ neck: at('t_neck', { enchant: 'x' }) });
    r.bag();
    expect(r.swap(index).result).toMatchObject({ equipped: 0, alreadyWorn: 1, missed: [] });
  });

  it('keeps the enchanted piece it wears even with another changed copy in the bags', () => {
    const r = rig();
    const index = r.save('A', { neck: 't_neck' });
    r.wear({ neck: at('t_neck', { enchant: 'x' }) });
    r.bag(copy('t_neck', { enchant: 'y' }));
    expect(r.swap(index).result).toMatchObject({ alreadyWorn: 1, copyGone: 0, missed: [] });
    expect(r.meta.equipmentInstance.neck?.enchant).toBe('x');
  });

  it('does not call two copies ambiguous when only a lock tells them apart', () => {
    const r = rig();
    const index = r.save('A', { neck: 't_neck' });
    r.wear({});
    r.bag(copy('t_neck', { enchant: 'x' }), copy('t_neck', { enchant: 'x', locked: true }));
    expect(r.swap(index).result).toMatchObject({ equipped: 1, missed: [] });
  });

  it('puts on another copy with the very same stats when the tracked one is gone', () => {
    const r = rig();
    const index = r.save('A', { neck: { id: 't_neck', instance: { guid: 'g-1' } } });
    r.wear({});
    r.bag({ itemId: 't_neck', count: 1, instance: { guid: 'g-2' } });
    expect(r.swap(index).result).toMatchObject({ equipped: 1, copyGone: 0, missed: [] });
    expect(r.meta.equipmentInstance.neck?.guid).toBe('g-2');
  });

  it('does not ask for another copy while two that could be it are in the bags', () => {
    const r = rig();
    const index = r.save('A', { ring1: 't_ring_a', ring2: 't_ring_a' });
    r.wear({});
    r.bag(
      't_ring_a',
      { itemId: 't_ring_a', count: 1, instance: { enchant: 'x' } },
      { itemId: 't_ring_a', count: 1, instance: { enchant: 'y' } },
    );
    expect(r.swap(index).result).toMatchObject({ equipped: 1, copyGone: 1, takenByOtherSlot: 0 });
  });

  it('leaves a lone changed ring on the finger it is on', () => {
    const r = rig();
    const index = r.save('A', { ring1: 't_ring_a', ring2: 't_ring_a' });
    r.wear({ ring2: at('t_ring_a', { enchant: 'x' }) });
    r.bag();
    const { result } = r.swap(index);
    expect(r.meta.equipment).toEqual({ ring2: 't_ring_a' });
    expect(result).toMatchObject({ equipped: 0, alreadyWorn: 1, takenByOtherSlot: 1 });
  });

  it('prefers the copy that differs only by its lock over another enchant', () => {
    const r = rig();
    const index = r.save('A', { neck: at('t_neck', { enchant: 'x' }) });
    r.wear({});
    r.bag(copy('t_neck', { enchant: 'x', locked: true }), copy('t_neck', { enchant: 'y' }));
    r.swap(index);
    expect(r.meta.equipmentInstance.neck).toEqual({ enchant: 'x', locked: true });
  });

  it('splits newly equipped from already worn', () => {
    const r = rig();
    const index = r.save('A', { neck: 't_neck', waist: 't_waist' });
    r.wear({ neck: 't_neck' });
    r.bag('t_waist');
    expect(r.swap(index).result).toMatchObject({ equipped: 1, alreadyWorn: 1, missed: [] });
    expect(r.swap(index).result).toMatchObject({ equipped: 0, alreadyWorn: 2, missed: [] });
  });
});

describe('worn pieces in the way', () => {
  it('waits for a legendary of the same family to be replaced in its own slot', () => {
    const r = rig();
    const index = r.save('A', { ring1: 't_legend_ring_heroic', ring2: 't_ring_a' });
    r.wear({ ring2: 't_legend_ring' });
    r.bag('t_legend_ring_heroic', 't_ring_a');
    const { errors } = r.swap(index);
    expect(r.meta.equipment).toEqual({ ring1: 't_legend_ring_heroic', ring2: 't_ring_a' });
    expect(errors).toEqual([]);
  });

  it('takes off a legendary of the same family the build does not include', () => {
    const r = rig();
    const index = r.save('A', { ring2: 't_legend_ring_heroic' });
    r.wear({ ring1: 't_legend_ring' });
    r.bag('t_legend_ring_heroic');
    const { errors } = r.swap(index);
    expect(r.meta.equipment).toEqual({ ring2: 't_legend_ring_heroic' });
    expect(r.meta.inventory.map((s) => s.itemId)).toEqual(['t_legend_ring']);
    expect(errors).toEqual([]);
  });

  it('honours the one-legendary Masterwrought limit in either order', () => {
    const legendary = { rolled: { quality: 'legendary' } };
    const r = rig();
    const index = r.save('A', { neck: at('t_mw_neck', legendary), waist: 't_waist' });
    r.wear({ waist: at('t_mw_waist', legendary) });
    r.bag(copy('t_mw_neck', legendary), 't_waist');
    const { errors } = r.swap(index);
    expect(r.meta.equipment).toEqual({ neck: 't_mw_neck', waist: 't_waist' });
    expect(errors).toEqual([]);
  });

  it('takes off one piece only, and prefers a slot the build leaves out', () => {
    const r = rig();
    const index = r.save('A', { neck: 't_mw_neck', mainhand: 't_great_1' });
    r.wear({ mainhand: 't_mw_sword', ring1: 't_mw_ring_1' });
    r.bag('t_mw_neck'); // The saved weapon was sold.
    r.swap(index);
    expect(r.meta.equipment).toEqual({ mainhand: 't_mw_sword', neck: 't_mw_neck' });
  });

  it('takes nothing off for a piece that cannot go on anyway', () => {
    const r = rig();
    const index = r.save('A', { neck: 't_mw_neck_high' });
    r.sim.setPlayerLevel(15);
    r.wear({ ring1: 't_mw_ring_1', ring2: 't_mw_ring_2' });
    r.bag('t_mw_neck_high');
    const { result, errors } = r.swap(index);
    expect(r.meta.equipment).toEqual({ ring1: 't_mw_ring_1', ring2: 't_mw_ring_2' });
    expect(result).toMatchObject({ blocked: 1, missed: ['t_mw_neck_high'] });
    expect(errors).toHaveLength(1);
  });

  it('takes nothing off when the bags cannot hold everything that must come off', () => {
    const r = rig();
    const index = r.save('Arms', { mainhand: 't_mw_great' }, 'arms');
    const worn = {
      mainhand: 't_sword',
      offhand: 't_shield',
      ring1: 't_mw_ring_1',
      ring2: 't_mw_ring_2',
    };
    r.wear(worn);
    r.bag('t_mw_great');
    r.fillBags(1);
    const { result, errors } = r.swap(index);
    expect(r.meta.equipment).toEqual(worn);
    expect(result).toMatchObject({ equipped: 0, blocked: 1 });
    expect(errors).toHaveLength(1);
  });

  it('never lets two saved hands that cannot coexist knock each other off', () => {
    // Reachable when a build is saved again under a spec that makes the weapon a
    // two-hander: the older gear set stays on it.
    const r = rig();
    const index = r.save('A', { mainhand: 't_great_1' }, 'arms');
    r.meta.loadouts[index].gear = buildGearSet(
      { mainhand: 't_great_1', offhand: 't_shield' },
      undefined,
    );
    r.wear({});
    r.bag('t_great_1', 't_shield');
    const before = holdings(r.meta);
    const { result, errors } = r.swap(index);
    expect(r.meta.equipment).toEqual({ mainhand: 't_great_1' });
    expect(result).toMatchObject({ equipped: 1, blocked: 1, missed: ['t_shield'] });
    expect(errors).toHaveLength(1);
    expect(holdings(r.meta)).toEqual(before);
  });

  it('moves a ring into an empty slot with full bags', () => {
    const r = rig();
    const instance = { enchant: 'x' };
    const index = r.save('A', { ring1: at('t_ring_a', instance) });
    r.wear({ ring2: at('t_ring_a', instance) });
    r.bag();
    r.fillBags();
    r.swap(index);
    expect(r.meta.equipment).toEqual({ ring1: 't_ring_a' });
    expect(r.meta.equipmentInstance).toEqual({ ring1: instance });
  });

  it('takes the other piece off when the two hands cannot trade', () => {
    const r = rig();
    const index = r.save('Fury', { offhand: 't_sword' }, 'fury');
    r.wear({ mainhand: 't_sword', offhand: 't_shield' });
    r.bag();
    expect(r.swap(index).result).toMatchObject({ equipped: 1, missed: [] });
    expect(r.meta.equipment).toEqual({ offhand: 't_sword' });
    expect(r.meta.inventory.map((s) => s.itemId)).toEqual(['t_shield']);
  });

  it('says why when a piece is stuck in another slot', () => {
    const r = rig();
    const index = r.save('Fury', { offhand: 't_sword' }, 'fury');
    r.wear({ mainhand: 't_sword', offhand: 't_shield' });
    r.bag();
    r.fillBags();
    const { result, errors } = r.swap(index);
    expect(result).toMatchObject({ blocked: 1, missed: ['t_sword'] });
    expect(errors).toHaveLength(1);
  });

  it('recomputes the weapon when two hands trade', () => {
    const r = rig();
    const index = r.save('Fury', { mainhand: 't_sword', offhand: 't_sword_big' }, 'fury');
    r.wear({ mainhand: 't_sword_big', offhand: 't_sword' });
    r.bag();
    r.swap(index);
    expect(r.meta.equipment).toEqual({ mainhand: 't_sword', offhand: 't_sword_big' });
    expect(r.sim.entities.get(r.pid)?.weapon).toMatchObject({ min: 1, max: 2 });
  });
});

describe('grading a held copy against a saved pin', () => {
  const grade = (pin: string, instance?: ItemInstancePayload, craftedRecipeId?: string) =>
    gearMatch(
      { itemId: 't_neck', pin },
      {
        itemId: 't_neck',
        count: 1,
        ...(instance ? { instance } : {}),
        ...(craftedRecipeId ? { craftedRecipeId } : {}),
      },
    );
  const pinOf = (instance: ItemInstancePayload) =>
    itemCopyPin({ itemId: 't_neck', count: 1, instance });

  it('reads pins exactly as builds already on disk store them', () => {
    // Literals on purpose: a change to the pin format would orphan every saved set.
    const plain = '{"c":null,"i":"t_neck","p":null}';
    const enchanted = '{"c":null,"i":"t_neck","p":{"enchant":"x"}}';
    const guid = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
    expect(grade(plain)).toBe(GEAR_MATCH.EXACT);
    expect(grade(enchanted, { enchant: 'x', locked: true })).toBe(GEAR_MATCH.SAME);
    expect(grade(enchanted, { enchant: 'x', guid })).toBe(GEAR_MATCH.SAME);
  });

  it.each(['', 'null', '[]', '5', '{"p":[]}'])('does not throw on the pin %j', (pin) => {
    expect(() => grade(pin, { enchant: 'x' })).not.toThrow();
  });

  it.each([[{ bindOnTrade: true }], [{ boundTo: 4 }], [{ locked: true as const }]] as [
    ItemInstancePayload,
  ][])('ignores bookkeeping %j', (extra) => {
    expect(grade(pinOf({ enchant: 'x' }), { enchant: 'x', ...extra })).toBe(GEAR_MATCH.SAME);
  });

  it('refuses a copy that is a different thing', () => {
    expect(grade(pinOf({ signer: 'Ana' }), { signer: 'Bo' })).toBe(GEAR_MATCH.NONE);
    expect(grade(pinOf({ enchant: 'x' }), { enchant: 'y' })).toBe(GEAR_MATCH.NONE);
    expect(grade('{"c":null,"i":"t_neck","p":null}', undefined, 'r_neck')).toBe(GEAR_MATCH.NONE);
  });

  it('refuses a copy that is worse than the one saved', () => {
    const mw = (stats: Record<string, number>) => ({ rolled: { masterwork: true, stats } });
    expect(grade(pinOf(mw({ sta: 5 })), mw({ sta: 3 }))).toBe(GEAR_MATCH.NONE);
    expect(grade(pinOf({ perfecting: 3 }), { perfecting: 1 })).toBe(GEAR_MATCH.NONE);
    expect(grade(pinOf({ perfected: true }), {})).toBe(GEAR_MATCH.NONE);
    expect(grade(pinOf({ rolled: { quality: 'legendary' } }), {})).toBe(GEAR_MATCH.NONE);
    // An unenchanted Perfected copy also carries bare stats.
    expect(grade(pinOf({ enchant: 'x' }), { perfected: true, rolled: { stats: { sta: 9 } } })).toBe(
      GEAR_MATCH.NONE,
    );
    // A legacy enchant is bare stats with no marker.
    expect(grade(pinOf({ rolled: { stats: { sta: 3 } } }))).toBe(GEAR_MATCH.NONE);
  });

  it('accepts the same copy after it was improved', () => {
    const plain = '{"c":null,"i":"t_neck","p":null}';
    const enchant = { enchant: 'x', rolled: { stats: { sta: 3 } } };
    expect(grade(plain, enchant)).toBe(GEAR_MATCH.CHANGED);
    expect(grade(pinOf({ perfecting: 1 }), { perfecting: 3 })).toBe(GEAR_MATCH.CHANGED);
    expect(grade(pinOf({ perfecting: 3 }), { perfected: true })).toBe(GEAR_MATCH.CHANGED);
  });
});
