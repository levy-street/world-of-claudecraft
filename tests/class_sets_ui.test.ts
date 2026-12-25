// The client half of saved sets (src/ui/hud/sets/): the bar-layout shapes, the
// /set command, the device prefs snapshot, the confirmed apply, and the set tag.

import { describe, expect, it, vi } from 'vitest';
import type { SavedLoadout, TalentAllocation } from '../src/sim/content/talents';
import { ITEMS } from '../src/sim/data';
import { itemCopyPin } from '../src/sim/item_copy_ref';
import { Sim } from '../src/sim/sim';
import type { InvSlot } from '../src/sim/types';
import { buildBagGearSetIndex, setNamesFor } from '../src/ui/bag_gear_sets_core';
import { Hud } from '../src/ui/hud';
import { setPrefSources } from '../src/ui/hud/sets';
import { gearResultLines, resolveSetCommand } from '../src/ui/hud/sets/set_command_core';
import { SetController, type SetControllerDeps } from '../src/ui/hud/sets/set_controller';
import { SetDevicePrefs } from '../src/ui/hud/sets/set_device_prefs';
import {
  filterSetLayout,
  layoutToWrite,
  setLayoutFromCapture,
} from '../src/ui/hud/sets/set_layout_core';
import { buildSetsPanelView } from '../src/ui/hud/sets/sets_panel_view';
import { SetsPanel } from '../src/ui/hud/sets/sets_tab';
import type { ActionBarLayout } from '../src/world_api/action_bar';

const ARMS: TalentAllocation = { spec: 'arms', rows: {} };

function set(name: string, extra: Partial<SavedLoadout> = {}): SavedLoadout {
  return { name, alloc: ARMS, bar: [], ...extra };
}

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, String(v)),
  };
}

describe('set_layout_core', () => {
  const ability = (id: string) => ({ type: 'ability' as const, id });
  const captured: ActionBarLayout = {
    v: 1,
    forms: {
      normal: { bar: [ability('legacy')] },
      bear: { bar: [ability('maul'), { type: 'item', id: 'potion' }] },
    },
    specs: { arms: { bar: [ability('mortal_strike')], attack: ability('overpower') } },
  };

  it('captures the active spec bar as the set normal bar, plus the form bars', () => {
    const layout = setLayoutFromCapture(captured, 'arms');
    expect(layout.forms.normal?.bar).toEqual([ability('mortal_strike')]);
    expect(layout.forms.normal?.attack).toEqual(ability('overpower'));
    expect(layout.forms.bear?.bar[0]).toEqual(ability('maul'));
    expect('specs' in layout).toBe(false);
    expect(setLayoutFromCapture(captured, null).forms.normal?.bar).toEqual([ability('legacy')]);
  });

  it('writes the normal bar under the TARGET spec key and leaves other specs alone', () => {
    const layout = setLayoutFromCapture(captured, 'arms');
    const write = layoutToWrite(layout, 'fury');
    expect(write.specs).toEqual({ fury: layout.forms.normal });
    expect(write.forms.normal, 'the unsuffixed bar is not touched').toBeUndefined();
    expect(write.forms.bear).toEqual(layout.forms.bear);
    expect(layoutToWrite(layout, null).forms.normal).toEqual(layout.forms.normal);
  });

  it('drops abilities the target build does not know and keeps items and pet commands', () => {
    const filtered = filterSetLayout(
      {
        v: 1,
        forms: {
          normal: {
            bar: [ability('mortal_strike'), ability('bloodthirst'), { type: 'pet', id: 'attack' }],
            attack: ability('bloodthirst'),
          },
          bear: { bar: [{ type: 'item', id: 'potion' }, null] },
        },
      },
      new Set(['mortal_strike']),
    );
    expect(filtered.forms.normal?.bar).toEqual([
      ability('mortal_strike'),
      null,
      { type: 'pet', id: 'attack' },
    ]);
    expect(filtered.forms.normal?.attack).toBeNull();
    expect(filtered.forms.bear?.bar).toEqual([{ type: 'item', id: 'potion' }, null]);
  });
});

describe('the /set chat command', () => {
  const sets = [set('Tank'), set('PvP Burst')];

  it('only claims /set itself', () => {
    expect(resolveSetCommand('/sets', sets).kind).toBe('notSet');
    expect(resolveSetCommand('/settings', sets).kind).toBe('notSet');
    expect(resolveSetCommand('hello /set Tank', sets).kind).toBe('notSet');
  });

  it('finds a set case-insensitively, names with spaces included', () => {
    expect(resolveSetCommand('/set tank', sets)).toEqual({ kind: 'apply', index: 0 });
    expect(resolveSetCommand('/SET   pvp burst ', sets)).toEqual({ kind: 'apply', index: 1 });
  });

  it('explains a missing name, an unknown name, and having no sets', () => {
    expect(resolveSetCommand('/set', sets).kind).toBe('usage');
    expect(resolveSetCommand('/set heals', sets)).toEqual({ kind: 'notFound', name: 'heals' });
    expect(resolveSetCommand('/set tank', []).kind).toBe('noSets');
  });
});

describe('gear result lines', () => {
  it('reports each non-zero reason once, blocked included', () => {
    const lines = gearResultLines({
      type: 'loadoutGearResult',
      pid: 1,
      equipped: 3,
      alreadyWorn: 2,
      notHeld: 0,
      copyGone: 0,
      takenByOtherSlot: 0,
      blocked: 1,
    });
    expect(lines.map((l) => [l.key, l.n, l.tone])).toEqual([
      ['hudChrome.talents.gearRestored', 3, 'notice'],
      ['hudChrome.talents.gearBlocked', 1, 'shortfall'],
    ]);
  });
});

describe('SetDevicePrefs', () => {
  it('snapshots the live sources per set and writes back only their keys', () => {
    const storage = memoryStorage();
    storage.setItem('woc_keybinds:x', 'A');
    storage.setItem('woc_cooldown_manager:x', 'B');
    const reloads: string[] = [];
    const sources = ['woc_keybinds:x', 'woc_cooldown_manager:x'].map((key) => ({
      storageKey: () => key,
      reload: () => reloads.push(key),
    }));
    const prefs = new SetDevicePrefs(
      storage,
      () => 'warrior:Bob',
      () => sources,
    );

    prefs.capture('Tank');
    storage.setItem('woc_keybinds:x', 'changed');
    storage.removeItem('woc_cooldown_manager:x');
    // A hand-edited snapshot naming any other key must not reach storage.
    const key = 'woc_set_prefs:warrior:Bob:tank';
    const blob = JSON.parse(storage.getItem(key) ?? '{}');
    storage.setItem(key, JSON.stringify({ ...blob, woc_session: 'stolen' }));

    expect(prefs.apply('TANK')).toBe(true);
    expect(storage.getItem('woc_keybinds:x')).toBe('A');
    expect(storage.getItem('woc_cooldown_manager:x')).toBe('B');
    expect(storage.getItem('woc_session')).toBeNull();
    expect(reloads).toEqual(['woc_keybinds:x', 'woc_cooldown_manager:x']);

    prefs.rename('Tank', 'Prot');
    expect(prefs.has('Tank')).toBe(false);
    expect(prefs.has('prot')).toBe(true);
    prefs.remove('Prot');
    expect(prefs.apply('Prot')).toBe(false);
  });
});

function controller(sets: SavedLoadout[]) {
  const world = {
    loadouts: sets,
    saveSet: vi.fn(),
    switchLoadout: vi.fn(),
    renameLoadout: vi.fn(),
    deleteLoadout: vi.fn(),
  };
  const bar = {
    captureSetLayout: vi.fn((): ActionBarLayout => ({ v: 1, forms: { normal: { bar: [] } } })),
    applySetLayout: vi.fn(),
    applyLoadout: vi.fn(),
  };
  const prefs = {
    capture: vi.fn(),
    snapshot: vi.fn(() => 'SNAP'),
    store: vi.fn(),
    apply: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
  };
  const errors: string[] = [];
  const log = vi.fn();
  let now = 0;
  let spectating = false;
  const deps: SetControllerDeps = {
    world: () => world as unknown as ReturnType<SetControllerDeps['world']>,
    actionBar: () => bar,
    currentBar: () => ['charge'],
    barChanged: vi.fn(),
    prefs: prefs as unknown as SetControllerDeps['prefs'],
    log,
    showError: (text) => errors.push(text),
    changed: vi.fn(),
    now: () => now,
    spectating: () => spectating,
  };
  return {
    sets: new SetController(deps),
    world,
    bar,
    prefs,
    log,
    errors,
    advance: (ms: number) => {
      now += ms;
    },
    setSpectating: (on: boolean) => {
      spectating = on;
    },
  };
}

describe('SetController', () => {
  it('saves gear, the whole bar layout and the device prefs together', () => {
    const { sets, world, prefs } = controller([]);
    expect(sets.save('  Tank ', ARMS)).toBe(true);
    expect(world.saveSet).toHaveBeenCalledWith({
      name: 'Tank',
      bar: ['charge'],
      alloc: ARMS,
      captureGear: true,
      layout: { v: 1, forms: { normal: { bar: [] } } },
      requestId: 1,
    });
    expect(prefs.store, 'the device snapshot waits for the server').not.toHaveBeenCalled();
    sets.onEvent({ type: 'setSaved', pid: 1, name: 'Tank', requestId: 1 });
    expect(prefs.store).toHaveBeenCalledWith('Tank', 'SNAP');
  });

  it('installs the bar and prefs only once the apply is confirmed for that index', () => {
    const layout: ActionBarLayout = { v: 1, forms: { normal: { bar: [] } } };
    const { sets, world, bar, prefs } = controller([set('Tank', { layout }), set('Old')]);
    sets.apply(0);
    expect(world.switchLoadout).toHaveBeenCalledWith(0);
    expect(bar.applySetLayout, 'nothing before the server confirms').not.toHaveBeenCalled();

    sets.onEvent({ type: 'setApplied', pid: 1, index: 0 });
    expect(bar.applySetLayout).toHaveBeenCalledWith(layout, ARMS);
    expect(prefs.apply).toHaveBeenCalledWith('Tank');

    // A set saved before layouts existed restores through the legacy bar path.
    sets.apply(1);
    sets.onEvent({ type: 'setApplied', pid: 1, index: 1 });
    expect(bar.applyLoadout).toHaveBeenCalledWith([], ARMS);
  });

  it('never touches the bar when the server refuses the apply', () => {
    const { sets, bar, advance } = controller([set('Tank')]);
    sets.apply(0);
    advance(6000);
    sets.tick();
    expect(bar.applySetLayout).not.toHaveBeenCalled();
    expect(bar.applyLoadout).not.toHaveBeenCalled();
  });

  it('refuses a rename onto a name another set uses', () => {
    const { sets, world, errors } = controller([set('Tank'), set('DPS')]);
    expect(sets.rename(0, 'dps')).toBe(false);
    expect(world.renameLoadout).not.toHaveBeenCalled();
    expect(errors).toHaveLength(1);
    expect(sets.rename(0, 'Prot')).toBe(true);
    expect(world.renameLoadout).toHaveBeenCalledWith(0, 'Prot');
  });

  it('applies a set from /set and keeps other chat lines for the chat path', () => {
    const { sets, world } = controller([set('Tank')]);
    expect(sets.handleChatCommand('/s hello')).toBe(false);
    expect(sets.handleChatCommand('/set tank')).toBe(true);
    expect(world.switchLoadout).toHaveBeenCalledWith(0);
  });

  it('tags a worn piece with every set it belongs to', () => {
    const piece = { itemId: 'iron_helm', pin: itemCopyPin({ itemId: 'iron_helm', count: 1 }) };
    const { sets } = controller([
      set('Tank', { gear: { helmet: piece } }),
      set('DPS'),
      set('PvP', { gear: { helmet: piece } }),
    ]);
    const html = sets.tagLineHtml('iron_helm', undefined);
    expect(html).toContain('Tank and PvP');
    expect(sets.tagLineHtml('other_helm', undefined)).toBe('');
  });
});

describe('set tags follow a tracked copy across an enchant', () => {
  it('matches by guid, so the enchanted copy keeps its tag and a plain twin gets none', () => {
    const saved = { itemId: 'blade', pin: 'old-pin', guid: 'g-1' };
    const index = buildBagGearSetIndex([set('Raid', { gear: { mainhand: saved } })]);
    const enchanted = { itemId: 'blade', count: 1, instance: { guid: 'g-1', enchant: 'e' } };
    expect(setNamesFor(index, index.setsFor(enchanted))).toEqual(['Raid']);
    expect(index.setsFor({ itemId: 'blade', count: 1 })).toEqual([]);
  });
});

describe('set tags name the saved copy whatever its bookkeeping', () => {
  const plain = { itemId: 'blade', count: 1 };
  const names = (saved: InvSlot, held: InvSlot) => {
    const piece = { itemId: 'blade', pin: itemCopyPin(saved) };
    const index = buildBagGearSetIndex([set('Raid', { gear: { mainhand: piece } })]);
    return setNamesFor(index, index.setsFor(held));
  };

  it('keeps the tag on a copy that was locked after the save', () => {
    expect(names(plain, { ...plain, instance: { locked: true } })).toEqual(['Raid']);
  });

  it('reads the guid out of the pin of a set saved before pieces stored it', () => {
    const saved = { ...plain, instance: { guid: 'g-1' } };
    const held = { ...plain, instance: { guid: 'g-1', enchant: 'e' } };
    expect(names(saved, held)).toEqual(['Raid']);
    expect(names(saved, { ...plain, instance: { guid: 'g-2' } })).toEqual([]);
  });

  it('keeps an enchanted copy and a plain one apart both ways', () => {
    const enchanted = { ...plain, instance: { enchant: 'e' } };
    expect(names(plain, enchanted)).toEqual([]);
    expect(names(enchanted, plain)).toEqual([]);
  });

  it('gives no tag for a pin that cannot be read', () => {
    const index = buildBagGearSetIndex([
      set('Raid', { gear: { mainhand: { itemId: 'blade', pin: '' } } }),
    ]);
    expect(index.setsFor(plain)).toEqual([]);
  });
});

describe('sets_panel_view', () => {
  it('marks the active set, counts its pieces and drops an unknown spec', () => {
    const view = buildSetsPanelView(
      'warrior',
      [
        set('Tank', {
          gear: { helmet: { itemId: 'a', pin: '' }, chest: { itemId: 'b', pin: '' } },
        }),
        set('Odd', { alloc: { spec: 'not_a_spec', rows: {} } }),
      ],
      0,
      10,
    );
    expect(view.rows.map((r) => [r.name, r.active, r.pieces, r.specId])).toEqual([
      ['Tank', true, 2, 'arms'],
      ['Odd', false, 0, null],
    ]);
    expect(view.canAdd).toBe(true);
    expect(buildSetsPanelView('warrior', [set('A')], -1, 1).canAdd).toBe(false);
  });
});

describe('review follow-ups: the client half', () => {
  it('words each missing-piece reason with its own line', () => {
    const base = {
      type: 'loadoutGearResult' as const,
      pid: 1,
      equipped: 0,
      alreadyWorn: 0,
      notHeld: 0,
      copyGone: 0,
      takenByOtherSlot: 0,
    };
    expect(gearResultLines({ ...base, notHeld: 2 }).map((l) => l.key)).toEqual([
      'hudChrome.talents.gearNotHeld',
    ]);
    expect(gearResultLines({ ...base, copyGone: 1 }).map((l) => l.key)).toEqual([
      'hudChrome.talents.gearCopyGone',
    ]);
    expect(gearResultLines({ ...base, takenByOtherSlot: 1 }).map((l) => l.key)).toEqual([
      'hudChrome.talents.gearTakenByOtherSlot',
    ]);
  });

  it('names the pieces that did not go on, after the reasons', () => {
    const { sets, log } = controller([]);
    const base = { type: 'loadoutGearResult' as const, pid: 1, equipped: 2, alreadyWorn: 0 };
    const counts = { notHeld: 1, copyGone: 0, takenByOtherSlot: 0, blocked: 1 };
    sets.onEvent({ ...base, ...counts, missed: ['wyrmfall_pendant', 'no_such_item'] });
    expect(log.mock.calls).toEqual([
      ['Restored 2 gear pieces from this build.', 'notice'],
      ["You no longer have 1 of this build's saved pieces.", 'shortfall'],
      ['1 saved pieces could not be equipped right now.', 'shortfall'],
      ['Not equipped: [[i:wyrmfall_pendant]] and no_such_item', 'shortfall'],
    ]);
    // A realm that predates the name list, and a swap that missed nothing.
    log.mockClear();
    sets.onEvent({ ...base, ...counts, notHeld: 0, blocked: 0 });
    sets.onEvent({ ...base, ...counts, notHeld: 0, blocked: 0, missed: [] });
    expect(log).toHaveBeenCalledTimes(2);
  });

  it('installs the confirmed record for the index the server applied, and persists the bar', () => {
    const { sets, bar } = controller([set('Tank'), set('DPS')]);
    sets.apply(0);
    // The server applied set 1 (another tab of this character asked for it).
    sets.onEvent({ type: 'setApplied', pid: 1, index: 1 });
    expect(bar.applyLoadout).toHaveBeenCalledWith(set('DPS').bar, ARMS);
  });

  it('installs nothing while spectating another character', () => {
    const { sets, bar, prefs, setSpectating } = controller([set('Tank')]);
    setSpectating(true);
    sets.onEvent({ type: 'setApplied', pid: 2, index: 0 });
    expect(bar.applyLoadout).not.toHaveBeenCalled();
    expect(prefs.apply).not.toHaveBeenCalled();
  });

  it('names the taken set in the rename refusal', () => {
    const { sets, errors } = controller([set('Tank'), set('DPS')]);
    sets.rename(0, 'dps');
    expect(errors[0]).toContain('dps');
  });

  it('routes a device-pref owner to reloadFromStorage when it has one', () => {
    const owner = { storageKey: 'k', reload: vi.fn(), reloadFromStorage: vi.fn() };
    const plain = { storageKey: 'p', reload: vi.fn() };
    const [a, b] = setPrefSources(owner, null, plain);
    a.reload();
    b.reload();
    expect(owner.reloadFromStorage).toHaveBeenCalledOnce();
    expect(owner.reload).not.toHaveBeenCalled();
    expect(plain.reload).toHaveBeenCalledOnce();
    expect([a.storageKey(), b.storageKey()]).toEqual(['k', 'p']);
  });
});

describe('review follow-ups: the tag and the row summary', () => {
  it('shows the set tag on your own gear but never on an inspected player', () => {
    const hud = Object.create(Hud.prototype);
    hud.sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false });
    hud.optionsHooks = null;
    hud.sets = { tagLineHtml: () => '<div class="tt-set-tag">Sets: Tank</div>' };
    const helm = Object.values(ITEMS).find((def) => def.slot === 'helmet');
    if (!helm) throw new Error('no helmet fixture');
    expect(hud.itemTooltip(helm, false)).toContain('tt-set-tag');
    const wearer = { templateId: 'mage', level: 20, specId: 'arcane', membershipActive: false };
    expect(hud.itemTooltip(helm, false, undefined, undefined, wearer)).not.toContain('tt-set-tag');
  });

  it('counts pieces with a plural and leaves the count off a talents-only set', () => {
    const panel = new SetsPanel({} as never);
    const row = (pieces: number) =>
      (panel as unknown as { rowHtml(c: string, r: unknown): string }).rowHtml('warrior', {
        index: 0,
        name: 'A',
        active: false,
        pieces,
        specId: 'arms',
      });
    expect(row(1)).toContain('1 piece<');
    expect(row(3)).toContain('3 pieces');
    expect(row(0)).not.toMatch(/\d piece/);
  });
});

describe('device prefs follow only an accepted save or rename', () => {
  function realPrefs() {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    const source = { storageKey: () => 'woc_keybinds:x', reload: vi.fn() };
    const prefs = new SetDevicePrefs(
      storage,
      () => 'warrior:Bob',
      () => [source],
    );
    return { storage, prefs };
  }

  function withPrefs(sets: SavedLoadout[], prefs: SetDevicePrefs) {
    const world = {
      loadouts: sets,
      saveSet: vi.fn(),
      switchLoadout: vi.fn(),
      renameLoadout: vi.fn(),
      deleteLoadout: vi.fn(),
    };
    let now = 0;
    const deps: SetControllerDeps = {
      world: () => world as unknown as ReturnType<SetControllerDeps['world']>,
      actionBar: () => ({
        captureSetLayout: () => ({ v: 1, forms: {} }),
        applySetLayout: vi.fn(),
        applyLoadout: vi.fn(),
      }),
      currentBar: () => [],
      barChanged: vi.fn(),
      prefs,
      log: vi.fn(),
      showError: vi.fn(),
      changed: vi.fn(),
      now: () => now,
      spectating: () => false,
    };
    return {
      sets: new SetController(deps),
      advance: (ms: number) => {
        now += ms;
      },
    };
  }

  it('keeps the old snapshot when the server refuses or drops a save', () => {
    const { storage, prefs } = realPrefs();
    storage.setItem('woc_keybinds:x', 'OLD');
    prefs.capture('Tank');
    const { sets, advance } = withPrefs([set('Tank')], prefs);
    storage.setItem('woc_keybinds:x', 'NEW');
    sets.save('Tank');
    // Refused (in combat) or throttled: no setSaved ever arrives.
    advance(6000);
    sets.tick();
    // A confirmation for a save this device did not stage (another tab) commits nothing.
    sets.onEvent({ type: 'setSaved', pid: 1, name: 'Tank' });
    sets.onEvent({ type: 'setSaved', pid: 1, name: 'Tank', requestId: 1 });
    prefs.apply('Tank');
    expect(storage.getItem('woc_keybinds:x'), 'the old snapshot survives').toBe('OLD');
  });

  it('commits an accepted save its own snapshot when a later save to the same set is refused', () => {
    const { storage, prefs } = realPrefs();
    const { sets } = withPrefs([set('Tank')], prefs);
    storage.setItem('woc_keybinds:x', 'A');
    sets.save('Tank'); // request 1, accepted
    storage.setItem('woc_keybinds:x', 'B');
    sets.save('Tank'); // request 2, refused: never confirmed
    // A's confirmation arrives only after B was staged.
    sets.onEvent({ type: 'setSaved', pid: 1, name: 'Tank', requestId: 1 });
    storage.setItem('woc_keybinds:x', 'LIVE');
    prefs.apply('Tank');
    expect(storage.getItem('woc_keybinds:x'), "A's snapshot, not refused B's").toBe('A');
  });

  it('stores the snapshot taken at save time once the save is accepted', () => {
    const { storage, prefs } = realPrefs();
    const { sets } = withPrefs([], prefs);
    storage.setItem('woc_keybinds:x', 'AT_SAVE');
    sets.save('Tank');
    storage.setItem('woc_keybinds:x', 'LATER');
    sets.onEvent({ type: 'setSaved', pid: 1, name: 'tank', requestId: 1 });
    prefs.apply('Tank');
    expect(storage.getItem('woc_keybinds:x')).toBe('AT_SAVE');
  });

  it('leaves the snapshot under the current name when a rename is refused', () => {
    const { storage, prefs } = realPrefs();
    storage.setItem('woc_keybinds:x', 'A');
    prefs.capture('Tank');
    const { sets } = withPrefs([set('Tank')], prefs);
    expect(sets.rename(0, 'Prot')).toBe(true);
    expect(prefs.has('Tank'), 'nothing moves before the server accepts').toBe(true);
    expect(prefs.has('Prot')).toBe(false);
    sets.onEvent({ type: 'setSaved', pid: 1, name: 'Prot', from: 'Tank' });
    expect(prefs.has('Tank')).toBe(false);
    expect(prefs.has('Prot')).toBe(true);
  });
});
