// Saved builds you can edit and put on the action bar: the sim's in-place rename,
// the build slot's stored-layout parse and the server's shape sanitizer, slot
// placement and the rename that follows a build to its new name, the per-slot
// state a build paints, the switch-by-name handshake, and the hover card's gear
// availability.

import { describe, expect, it } from 'vitest';
import type { SavedLoadout, TalentAllocation } from '../src/sim/content/talents';
import { ITEMS } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { MAX_LEVEL, type SimEvent } from '../src/sim/types';
import { buildGearRows, buildPresetTooltipHtml } from '../src/ui/build_preset_tooltip';
import {
  type ActionBarSlotDescriptor,
  type ActionBarWorldInput,
  createActionBarView,
} from '../src/ui/hud/action_bar/action_bar_view';
import {
  BUILD_ICON_PREFIX,
  buildNameTaken,
  buildSlotState,
  isBuildSlotName,
  renameBuildSlots,
} from '../src/ui/hud/action_bar/build_slot_core';
import {
  applyLoadoutBar,
  type HotbarAction,
  hotbarBuildName,
  parseStoredHotbarAction,
  placeBuildOnSlot,
  readHotbarDragData,
  writeHotbarDragData,
} from '../src/ui/hud/action_bar/hotbar';
import { crossHotbarSeedActions } from '../src/ui/hud/cross_hotbar/cross_hotbar_controller';
import { LOADOUT_SWITCH_CONFIRM_MS, LoadoutSwitch } from '../src/ui/loadout_switch';
import { sanitizeActionBarLayout } from '../src/world_api/action_bar';
import { EMPTY_TEST_WORLD } from './sim_shared';

const no = () => false;

function allocation(spec: string | null = null): TalentAllocation {
  return { spec, rows: {} };
}

function warriorAtCap(): Sim {
  const sim = new Sim({ seed: 7, playerClass: 'warrior', world: EMPTY_TEST_WORLD });
  sim.setPlayerLevel(MAX_LEVEL);
  return sim;
}

function loadout(name: string, over: Partial<SavedLoadout> = {}): SavedLoadout {
  return { name, alloc: allocation('arms'), bar: [], ...over };
}

describe('renaming a saved build (sim)', () => {
  it('renames in place, keeping the talents, bar and active index', () => {
    const sim = warriorAtCap();
    expect(sim.saveLoadout('one', ['mortal_strike'], allocation('arms'))).toBe(0);
    expect(sim.saveLoadout('two', [], allocation('prot'))).toBe(1);
    const before = sim.loadouts[0];
    expect(sim.renameLoadout(0, '  PvP Arms  ')).toBe(true);
    expect(sim.loadouts.map((l) => l.name)).toEqual(['PvP Arms', 'two']);
    expect(sim.loadouts[0].alloc).toEqual(before.alloc);
    expect(sim.loadouts[0].bar).toEqual(['mortal_strike']);
    // Renaming applies nothing: the active build and live spec stay put.
    expect(sim.activeLoadout).toBe(1);
    expect(sim.talents.spec).toBe('prot');
  });

  it('caps the name at 24 characters like a save does', () => {
    const sim = warriorAtCap();
    sim.saveLoadout('one', [], allocation('arms'));
    expect(sim.renameLoadout(0, 'x'.repeat(40))).toBe(true);
    expect(sim.loadouts[0].name).toBe('x'.repeat(24));
  });

  it('refuses an empty name with the save error, and a name another build uses', () => {
    const sim = warriorAtCap();
    sim.saveLoadout('one', [], allocation('arms'));
    sim.saveLoadout('two', [], allocation('prot'));
    sim.drainEvents();
    expect(sim.renameLoadout(0, '   ')).toBe(false);
    const err = sim
      .drainEvents()
      .find((e): e is Extract<SimEvent, { type: 'error' }> => e.type === 'error');
    expect(err?.text).toBe('Loadout name cannot be empty.');
    expect(sim.renameLoadout(0, 'two')).toBe(false);
    expect(sim.loadouts.map((l) => l.name)).toEqual(['one', 'two']);
  });

  it('refuses an index with no build behind it', () => {
    const sim = warriorAtCap();
    sim.saveLoadout('one', [], allocation('arms'));
    expect(sim.renameLoadout(1, 'x')).toBe(false);
    expect(sim.renameLoadout(-1, 'x')).toBe(false);
    expect(sim.renameLoadout(0.5, 'x')).toBe(false);
  });
});

describe('build slot ids and storage', () => {
  it('accepts a saved-build name and rejects empty, padded or overlong ones', () => {
    expect(isBuildSlotName('PvP Ruination')).toBe(true);
    expect(isBuildSlotName('')).toBe(false);
    expect(isBuildSlotName(' padded')).toBe(false);
    expect(isBuildSlotName('x'.repeat(25))).toBe(false);
  });

  it('parses a stored build slot and drops a malformed one', () => {
    expect(parseStoredHotbarAction('{"type":"build","id":"Hex"}', no, no)).toEqual({
      type: 'build',
      id: 'Hex',
    });
    expect(parseStoredHotbarAction('{"type":"build","id":""}', no, no)).toBeNull();
  });

  it('round-trips through the drag payload', () => {
    const data = new Map<string, string>();
    const dt = {
      setData: (k: string, v: string) => data.set(k, v),
      getData: (k: string) => data.get(k) ?? '',
    };
    writeHotbarDragData(dt, { type: 'build', id: 'Necro' });
    expect(readHotbarDragData(dt, no, no)).toEqual({ type: 'build', id: 'Necro' });
  });

  it('survives the server layout sanitizer', () => {
    const clean = sanitizeActionBarLayout({
      forms: {
        normal: {
          bar: [
            { type: 'build', id: 'Hex' },
            { type: 'macro', id: 'x' },
          ],
        },
      },
    });
    expect(clean?.forms.normal?.bar).toEqual([{ type: 'build', id: 'Hex' }, null]);
  });

  it('never seeds a pad cross hotbar cell', () => {
    const seeded = crossHotbarSeedActions([{ type: 'build', id: 'Hex' }], []);
    expect(seeded.bar).toEqual([null]);
  });
});

describe('placing and renaming build slots', () => {
  it('copies a build onto a slot and reads it back', () => {
    const bar: HotbarAction[] = [null, null];
    const next = placeBuildOnSlot(bar, 'Hex', 1);
    expect(next).toEqual([null, { type: 'build', id: 'Hex' }]);
    expect(placeBuildOnSlot(bar, 'Hex', 5)).toEqual(bar);
    expect(hotbarBuildName(next[1])).toBe('Hex');
    expect(hotbarBuildName({ type: 'ability', id: 'Hex' })).toBeNull();
  });

  it('keeps build slots across a build switch, so the player can switch back', () => {
    const current: HotbarAction[] = [
      { type: 'build', id: 'Hex' },
      { type: 'ability', id: 'old' },
    ];
    expect(applyLoadoutBar(current, [null, 'new'], 2, (id) => id === 'new')).toEqual([
      { type: 'build', id: 'Hex' },
      { type: 'ability', id: 'new' },
    ]);
  });

  it('never lets a build saved before its slot existed overwrite that slot', () => {
    // The saved bar holds a spell where the build button now sits: the button
    // stays, and the spell moves to the first slot the switch leaves empty.
    const current: HotbarAction[] = [
      { type: 'ability', id: 'old' },
      { type: 'build', id: 'Hex' },
      null,
    ];
    const known = (id: string) => id === 'a' || id === 'b';
    expect(applyLoadoutBar(current, ['a', 'b', null], 3, known)).toEqual([
      { type: 'ability', id: 'a' },
      { type: 'build', id: 'Hex' },
      { type: 'ability', id: 'b' },
    ]);
    // With no empty slot left, the spell stays off the bar rather than replacing anything.
    expect(applyLoadoutBar(current, ['a', 'b'], 2, known)).toEqual([
      { type: 'ability', id: 'a' },
      { type: 'build', id: 'Hex' },
    ]);
  });

  it('repoints every slot of a renamed build and reports no change otherwise', () => {
    const bar: HotbarAction[] = [
      { type: 'build', id: 'Hex' },
      { type: 'ability', id: 'Hex' },
      { type: 'build', id: 'Hex' },
    ];
    expect(renameBuildSlots(bar, 'Hex', 'HexPvP')).toEqual([
      { type: 'build', id: 'HexPvP' },
      { type: 'ability', id: 'Hex' },
      { type: 'build', id: 'HexPvP' },
    ]);
    expect(renameBuildSlots(bar, 'Necro', 'X')).toBeNull();
    expect(renameBuildSlots(bar, 'Hex', 'Hex')).toBeNull();
  });

  it('flags a name another build already uses, but not the build itself', () => {
    const builds = [loadout('Hex'), loadout('Necro')];
    expect(buildNameTaken(builds, 0, 'Necro')).toBe(true);
    expect(buildNameTaken(builds, 0, 'Hex')).toBe(false);
    expect(buildNameTaken(builds, 0, 'New')).toBe(false);
  });
});

describe('build slot state', () => {
  const gear = { chest: { itemId: 'x', pin: '' } };
  const builds = [loadout('Hex', { alloc: allocation('fury') }), loadout('PvP', { gear })];

  it('resolves the build by name: index, active, gear and the class-keyed spec icon', () => {
    expect(buildSlotState('PvP', builds, 1, 'warrior')).toEqual({
      index: 1,
      active: true,
      hasGear: true,
      iconKey: `${BUILD_ICON_PREFIX}warrior:arms`,
    });
    expect(buildSlotState('Hex', builds, 1, 'warrior')).toMatchObject({
      index: 0,
      active: false,
      hasGear: false,
      iconKey: `${BUILD_ICON_PREFIX}warrior:fury`,
    });
  });

  it('reads a deleted build as index -1', () => {
    expect(buildSlotState('Gone', builds, 0, 'warrior')).toMatchObject({
      index: -1,
      active: false,
      hasGear: false,
    });
  });

  function world(loadouts: SavedLoadout[], activeLoadout: number): ActionBarWorldInput {
    return {
      player: {
        id: 1,
        autoAttack: false,
        dead: false,
        resource: 100,
        cooldowns: new Map(),
        gcdRemaining: 0,
        potionCdRemaining: 0,
        resourceType: 'rage',
        savedMana: 0,
        queuedOnSwing: null,
        pos: { x: 0, y: 0, z: 0 },
        auras: [],
      },
      target: null,
      inventory: [],
      stealthed: false,
      entities: [],
      activeAimSlot: null,
      playerClass: 'warrior',
      loadouts,
      activeLoadout,
    } as unknown as ActionBarWorldInput;
  }

  function buildSlot(name: string): ActionBarSlotDescriptor {
    return {
      slotIndex: 1,
      isAttack: () => false,
      hasAction: () => true,
      ability: () => null,
      item: () => null,
      buildName: () => name,
      keybindLabel: () => 'K1',
    };
  }

  const viewDeps = {
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}(${values.slot},${values.ability})` : key,
    abilityName: () => 'ability',
    itemName: () => 'item',
    slotLabel: (i: number) => `${i + 1}`,
    formatCount: (n: number) => String(n),
  };

  it('paints the build in use lit, with the gear rim flag and the name as its label', () => {
    const view = createActionBarView({ slots: [buildSlot('PvP')] }, viewDeps);
    const s = view.tick(world(builds, 1)).slots[0];
    expect(s.kind).toBe('build');
    expect(s.buildName).toBe('PvP');
    expect(s.buildGear).toBe(true);
    expect(s.usable).toBe(true);
    expect(s.queued).toBe(true);
    expect(s.ariaLabel).toBe('abilityUi.actionBar.slotAria(2,PvP)');
  });

  it('greys a slot out once its build is gone', () => {
    const view = createActionBarView({ slots: [buildSlot('Gone')] }, viewDeps);
    const s = view.tick(world(builds, 0)).slots[0];
    expect(s.kind).toBe('build');
    expect(s.usable).toBe(false);
    expect(s.queued).toBe(false);
    expect(s.buildGear).toBe(false);
  });
});

describe('switching builds by name', () => {
  function fakeWorld(confirm: boolean) {
    const builds = [loadout('Hex', { bar: ['a'] }), loadout('PvP', { bar: ['b'] })];
    const world = {
      loadouts: builds,
      activeLoadout: 0,
      switched: [] as number[],
      switchLoadout(index: number) {
        this.switched.push(index);
        if (confirm) this.activeLoadout = index;
      },
    };
    return world;
  }

  it('applies the bar at once when the world confirms synchronously (offline)', () => {
    const world = fakeWorld(true);
    const applied: (string | null)[][] = [];
    const sw = new LoadoutSwitch({
      world: () => world,
      applyBar: (bar) => applied.push(bar),
      now: () => 0,
    });
    expect(sw.requestNamed('PvP')).toBe(true);
    expect(world.switched).toEqual([1]);
    expect(applied).toEqual([['b']]);
  });

  it('parks the bar until the snapshot confirms (online)', () => {
    const world = fakeWorld(false);
    const applied: (string | null)[][] = [];
    const sw = new LoadoutSwitch({
      world: () => world,
      applyBar: (bar) => applied.push(bar),
      now: () => 0,
    });
    sw.requestNamed('PvP');
    sw.resolvePending();
    expect(applied).toEqual([]);
    world.activeLoadout = 1;
    sw.resolvePending();
    expect(applied).toEqual([['b']]);
    sw.resolvePending();
    expect(applied).toHaveLength(1);
  });

  it('drops a parked bar the world never confirms', () => {
    const world = fakeWorld(false);
    const applied: (string | null)[][] = [];
    let now = 0;
    const sw = new LoadoutSwitch({
      world: () => world,
      applyBar: (bar) => applied.push(bar),
      now: () => now,
    });
    sw.request(1, ['b'], allocation('arms'));
    now = LOADOUT_SWITCH_CONFIRM_MS + 1;
    sw.resolvePending();
    world.activeLoadout = 1;
    sw.resolvePending();
    expect(applied).toEqual([]);
  });

  it('refuses a name no build carries', () => {
    const world = fakeWorld(true);
    const sw = new LoadoutSwitch({ world: () => world, applyBar: () => {}, now: () => 0 });
    expect(sw.requestNamed('Gone')).toBe(false);
    expect(world.switched).toEqual([]);
  });
});

describe('build hover card', () => {
  const chestId = Object.keys(ITEMS).find((id) => ITEMS[id]?.slot === 'chest');
  const legsId = Object.keys(ITEMS).find((id) => ITEMS[id]?.slot === 'legs');
  if (!chestId || !legsId) throw new Error('fixture items missing');
  const geared = loadout('PvP', {
    gear: { chest: { itemId: chestId, pin: '' }, legs: { itemId: legsId, pin: '' } },
  });

  it('marks a piece the bags cannot supply and leaves a worn or carried one clear', () => {
    const { rows } = buildGearRows(geared, {
      inventory: [{ itemId: legsId, count: 1 }],
      equipment: {},
      equipmentInstances: {},
    });
    expect(rows.map((r) => [r.slot, r.missing])).toEqual([
      ['chest', 'notHeld'],
      ['legs', null],
    ]);
    const worn = buildGearRows(geared, {
      inventory: [],
      equipment: { chest: chestId, legs: legsId },
      equipmentInstances: {},
    });
    expect(worn.rows.every((r) => r.missing === null)).toBe(true);
  });

  it('frames a gear build green and a talents-only build plain', () => {
    const gearWorld = { inventory: [], equipment: {}, equipmentInstances: {} };
    expect(buildPresetTooltipHtml(geared, 'warrior', gearWorld, 'hint')).toContain(
      'build-tt--gear',
    );
    const plain = buildPresetTooltipHtml(loadout('Hex'), 'warrior', gearWorld, 'hint');
    expect(plain).not.toContain('build-tt--gear');
    expect(plain).toContain('Hex');
  });

  it('escapes the build name', () => {
    const gearWorld = { inventory: [], equipment: {}, equipmentInstances: {} };
    const html = buildPresetTooltipHtml(loadout('<b>x</b>'), 'warrior', gearWorld, 'hint');
    expect(html).not.toContain('<b>x</b>');
  });
});
