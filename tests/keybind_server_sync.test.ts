// Key bindings follow the character to any computer: they ride the desktop
// profile of the per-character action-bar layout document. Pins the shared
// sanitizer, the server merge, the sparse blob Keybinds syncs, and the
// controller's upload / login-restore rules (server copy wins only when it holds
// bindings; a fresh device's defaults never upload).

import { beforeEach, describe, expect, it } from 'vitest';
import { mergeHotbarLayoutSave } from '../server/hotbar_layout';
import { Keybinds, makeCombo } from '../src/game/keybinds';
import { ActionBarController } from '../src/ui/hud/action_bar/action_bar_controller';
import { captureActionBarLayout } from '../src/ui/hud/action_bar/action_bar_layout_sync';
import {
  ACTION_BAR_KEYBINDS_MAX_KEYS,
  type ActionBarLayoutSave,
  sanitizeActionBarKeybinds,
  sanitizeActionBarLayout,
} from '../src/world_api/action_bar';

class MemoryStorage {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

let globalStore: MemoryStorage;
beforeEach(() => {
  globalStore = new MemoryStorage();
  (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = globalStore;
});

const CUSTOM = makeCombo('KeyK', { ctrl: true, alt: false, shift: true });

describe('keybind blob sanitizer', () => {
  it('keeps well-formed entries and markers, dropping malformed ones', () => {
    expect(
      sanitizeActionBarKeybinds({
        slot1: [CUSTOM, null],
        moveForward: ['KeyW'],
        __repaired: true,
        __layout: { id: 'azerty', keptMovement: false },
        bad_type: 7,
        too_many: ['A', 'B', 'C'],
        'not an id': ['KeyA', null],
        __proto__x: ['KeyB', null],
        long: ['x'.repeat(65), null],
      }),
    ).toEqual({
      slot1: [CUSTOM, null],
      moveForward: ['KeyW'],
      __repaired: true,
      __layout: { id: 'azerty', keptMovement: false },
      __proto__x: ['KeyB', null],
    });
  });

  it('never accepts a prototype key and reads an empty blob as none', () => {
    const blob = JSON.parse('{"__proto__": ["KeyA", null], "constructor": ["KeyB", null]}');
    expect(sanitizeActionBarKeybinds(blob)).toBeNull();
    expect(sanitizeActionBarKeybinds('nope')).toBeNull();
  });

  it('rejects the whole layout when the keybind key count is abusive', () => {
    const flood: Record<string, unknown> = {};
    for (let i = 0; i <= ACTION_BAR_KEYBINDS_MAX_KEYS; i++) flood[`a${i}`] = ['KeyA', null];
    expect(sanitizeActionBarKeybinds(flood)).toBeUndefined();
    expect(sanitizeActionBarLayout({ v: 1, forms: {}, keybinds: flood })).toBeNull();
  });

  it('keeps the keybinds on a layout and on the server merge of a desktop save', () => {
    const layout = { v: 1, forms: {}, keybinds: { slot1: [CUSTOM, null] } };
    expect(sanitizeActionBarLayout(layout)?.keybinds).toEqual({ slot1: [CUSTOM, null] });
    const merged = mergeHotbarLayoutSave(null, { profile: 'desktop', layout });
    expect(merged?.profiles.desktop?.keybinds).toEqual({ slot1: [CUSTOM, null] });
  });
});

describe('Keybinds sync blob', () => {
  it('syncs nothing until the character has saved bindings on this device', () => {
    const keys = new Keybinds('char:1');
    expect(keys.syncedProfile()).toBeNull();
    // The bare legacy profile never syncs either.
    expect(new Keybinds().syncedProfile()).toBeNull();
  });

  it('carries only what differs from the defaults, and restores the same setup', () => {
    const keys = new Keybinds('char:1');
    expect(keys.bind('slot1', 0, CUSTOM)).toBe(true);
    const blob = keys.syncedProfile();
    expect(blob?.slot1).toEqual([CUSTOM, keys.codeAt('slot1', 1)]);
    expect(blob?.__repaired).toBe(true);
    // Untouched actions are absent, which is what keeps the upload small.
    expect(Object.keys(blob ?? {}).length).toBeLessThan(5);

    const other = new Keybinds('char:2');
    other.applySyncedProfile(blob ?? {});
    expect(other.snapshot()).toEqual(keys.snapshot());
  });

  it('reports player edits but not the synced copy arriving', () => {
    const keys = new Keybinds('char:1');
    let changes = 0;
    keys.onChange(() => changes++);
    keys.bind('slot1', 0, CUSTOM);
    keys.clear('slot2', 0);
    keys.reset();
    expect(changes).toBe(3);
    keys.applySyncedProfile({ slot1: [CUSTOM, null] });
    expect(changes).toBe(3);
    expect(keys.codeAt('slot1', 0)).toBe(CUSTOM);
  });
});

function harness(profile: 'desktop' | 'touch', keybinds: Keybinds) {
  const storage = new MemoryStorage();
  const persisted: ActionBarLayoutSave[] = [];
  const controller = new ActionBarController({
    storage,
    playerClass: 'warrior',
    playerName: 'KeybindTester',
    playerLevel: () => 20,
    talentSpec: () => null,
    talentAllocation: () => ({ spec: null, rows: {} }),
    knownAbilityIds: () => ['heroic_strike', 'sunder_armor'],
    hasAura: () => false,
    showAttackButton: () => true,
    profile: () => profile,
    persistLayout: (p, layout) => persisted.push({ profile: p, layout }),
    keybinds,
  });
  controller.init();
  return { controller, storage, persisted };
}

const desktopDoc = (keybinds?: Record<string, (string | null)[]>) => ({
  source: 'server' as const,
  profiles: {
    v: 2,
    profiles: {
      desktop: {
        v: 1,
        forms: { normal: { bar: [{ type: 'ability' as const, id: 'sunder_armor' }] } },
        ...(keybinds ? { keybinds } : {}),
      },
    },
  },
});

describe('ActionBarController keybind sync', () => {
  it('uploads the desktop profile with the bindings when the player rebinds', () => {
    const keys = new Keybinds('char:1');
    const { persisted } = harness('desktop', keys);
    keys.bind('slot1', 0, CUSTOM);
    expect(persisted).toHaveLength(1);
    expect(persisted[0].profile).toBe('desktop');
    expect((persisted[0].layout.keybinds?.slot1 as (string | null)[] | undefined)?.[0]).toBe(
      CUSTOM,
    );
  });

  it('never uploads bindings from a touch session, nor puts them in a touch capture', () => {
    const keys = new Keybinds('char:1');
    const { persisted, storage } = harness('touch', keys);
    keys.bind('slot1', 0, CUSTOM);
    expect(persisted).toEqual([]);
    const touch = captureActionBarLayout(storage, 'warrior', 'KeybindTester', 'touch', {
      slot1: [CUSTOM, null],
    });
    expect(touch.keybinds).toBeUndefined();
  });

  it('installs the server bindings at login without uploading them back', () => {
    const keys = new Keybinds('char:1');
    const { controller, persisted } = harness('desktop', keys);
    controller.restoreLayout(desktopDoc({ slot1: [CUSTOM, null] }));
    expect(keys.codeAt('slot1', 0)).toBe(CUSTOM);
    expect(persisted).toEqual([]);
  });

  it('a server copy with no bindings keeps this device saved ones and uploads them once', () => {
    const keys = new Keybinds('char:1');
    keys.bind('slot1', 0, CUSTOM); // saved before the controller existed
    const { controller, persisted } = harness('desktop', keys);
    controller.restoreLayout(desktopDoc());
    expect(keys.codeAt('slot1', 0)).toBe(CUSTOM);
    expect(persisted).toHaveLength(1);
    expect((persisted[0].layout.keybinds?.slot1 as (string | null)[] | undefined)?.[0]).toBe(
      CUSTOM,
    );
  });

  it('a fresh device never uploads its defaults over the server', () => {
    const keys = new Keybinds('char:1');
    const { controller, persisted } = harness('desktop', keys);
    controller.restoreLayout(desktopDoc());
    expect(persisted).toEqual([]);
    expect(keys.syncedProfile()).toBeNull();
  });
});
