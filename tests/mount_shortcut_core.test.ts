// Reins dragged onto the action bar become the Summon Mount spell, wearing the look
// those reins summoned (src/ui/hud/action_bar/mount_shortcut_core.ts).
import { describe, expect, it } from 'vitest';
import { mergeHotbarLayoutSave } from '../server/hotbar_layout';
import { ActionBarController } from '../src/ui/hud/action_bar/action_bar_controller';
import type { HotbarAction } from '../src/ui/hud/action_bar/hotbar';
import { planMountShortcuts, wearMountLook } from '../src/ui/hud/action_bar/mount_shortcut_core';
import {
  type ActionBarLayout,
  type ActionBarLayoutProfile,
  type ActionBarLayoutProfiles,
  type ActionBarLayoutRestore,
  type ActionBarLayoutSave,
  type ActionBarSlotAction,
  sanitizeActionBarLayout,
} from '../src/world_api/action_bar';

const SPELL: NonNullable<HotbarAction> = { type: 'ability', id: 'summon_mount' };
const STRIKE: NonNullable<HotbarAction> = { type: 'ability', id: 'heroic_strike' };
const HORSE: NonNullable<HotbarAction> = { type: 'item', id: 'reins_valorsteed' };
const BEAR: NonNullable<HotbarAction> = { type: 'item', id: 'reins_grag_bear' };
const POTION: NonNullable<HotbarAction> = { type: 'item', id: 'minor_healing_potion' };

const normal = (
  bar: (ActionBarSlotAction | null)[],
  attack?: ActionBarSlotAction | null,
): ActionBarLayout => ({
  v: 1,
  forms: { normal: attack === undefined ? { bar } : { bar, attack } },
});

const done = (layout: ActionBarLayout): ActionBarLayout => ({ ...layout, mountSpell: true });

describe('planMountShortcuts', () => {
  const desktop = (layout: ActionBarLayout) => planMountShortcuts({ desktop: layout }, null);

  it('finds nothing on bars without reins', () => {
    expect(desktop(normal([STRIKE, POTION, SPELL, null]))).toEqual({ kind: 'none' });
    expect(planMountShortcuts({}, null)).toEqual({ kind: 'none' });
  });

  it('puts the spell in the reins slot and leaves the other slots alone', () => {
    expect(desktop(normal([STRIKE, null, HORSE, POTION]))).toEqual({
      kind: 'replace',
      look: 'valorsteed',
      layouts: { desktop: done(normal([STRIKE, null, SPELL, POTION])) },
    });
  });

  it('keeps the slot the player chose, dropping an auto-placed or repeated copy', () => {
    expect(desktop(normal([SPELL, STRIKE, HORSE, HORSE]))).toMatchObject({
      layouts: { desktop: normal([null, STRIKE, SPELL, null]) },
    });
  });

  it('converts the attack slot on its own, never at the cost of a bar button', () => {
    expect(desktop(normal([STRIKE, HORSE], HORSE))).toMatchObject({
      layouts: { desktop: normal([STRIKE, SPELL], SPELL) },
    });
    expect(desktop(normal([SPELL, STRIKE], HORSE))).toMatchObject({
      layouts: { desktop: normal([SPELL, STRIKE], SPELL) },
    });
  });

  it('converts every form and spec page, leaving a page without reins untouched', () => {
    const plan = desktop({
      v: 1,
      forms: { normal: { bar: [HORSE] }, stealth: { bar: [STRIKE] } },
      specs: { arms: { bar: [null, HORSE] }, fury: { bar: [SPELL] } },
    });
    expect(plan).toMatchObject({
      layouts: {
        desktop: {
          forms: { normal: { bar: [SPELL] }, stealth: { bar: [STRIKE] } },
          specs: { arms: { bar: [null, SPELL] }, fury: { bar: [SPELL] } },
        },
      },
    });
  });

  it('returns only the profiles that change', () => {
    const plan = planMountShortcuts({ desktop: normal([STRIKE]), touch: normal([HORSE]) }, null);
    expect(plan).toEqual({
      kind: 'replace',
      look: 'valorsteed',
      layouts: { touch: done(normal([SPELL])) },
    });
  });

  it('counts mounts across slots, specs and profiles: two are several', () => {
    expect(desktop(normal([HORSE, BEAR]))).toEqual({ kind: 'several' });
    expect(
      desktop({
        v: 1,
        forms: { normal: { bar: [HORSE] } },
        specs: { arms: { bar: [BEAR] } },
      }),
    ).toEqual({ kind: 'several' });
    expect(planMountShortcuts({ desktop: normal([HORSE]), touch: normal([BEAR]) }, null)).toEqual({
      kind: 'several',
    });
  });

  it('ignores the shared page once the active spec has its own, which hides it', () => {
    const hidden = (arms: ActionBarSlotAction[]): ActionBarLayout => ({
      v: 1,
      forms: { normal: { bar: [HORSE] } },
      specs: { arms: { bar: arms } },
    });
    expect(planMountShortcuts({ desktop: hidden([STRIKE]) }, 'arms')).toEqual({ kind: 'none' });
    expect(planMountShortcuts({ desktop: hidden([BEAR]) }, 'arms')).toMatchObject({
      kind: 'replace',
      look: 'grag_bear',
    });
    // Still in view without a spec, or while the spec has no page of its own.
    expect(planMountShortcuts({ desktop: hidden([BEAR]) }, null)).toEqual({ kind: 'several' });
    expect(planMountShortcuts({ desktop: hidden([STRIKE]) }, 'fury')).toMatchObject({
      look: 'valorsteed',
    });
  });

  it('ignores an item id the catalog does not own, including inherited names', () => {
    const odd: ActionBarSlotAction[] = [
      { type: 'item', id: 'constructor' },
      { type: 'item', id: 'no_such_item' },
    ];
    expect(desktop(normal(odd))).toEqual({ kind: 'none' });
  });
});

describe('the settled marker on the wire', () => {
  it('survives the shared sanitizer the server saves through, and only as true', () => {
    expect(sanitizeActionBarLayout(done(normal([SPELL])))).toEqual(done(normal([SPELL])));
    expect(sanitizeActionBarLayout({ ...normal([SPELL]), mountSpell: 'yes' })).toEqual(
      normal([SPELL]),
    );
  });
});

describe('the settled marker in the server merge', () => {
  const save = (profile: string, layout: ActionBarLayout) => ({ profile, layout });

  it('survives a save from a client too old to send it, on any profile', () => {
    const held = mergeHotbarLayoutSave(null, save('desktop', done(normal([SPELL]))));
    const edited = mergeHotbarLayoutSave(held, save('desktop', normal([SPELL, BEAR])));
    expect(edited?.profiles.desktop).toEqual(done(normal([SPELL, BEAR])));
    const touch = mergeHotbarLayoutSave(held, save('touch', normal([BEAR])));
    expect(touch?.profiles.touch).toEqual(done(normal([BEAR])));
  });

  it('is never invented for a character that has not settled', () => {
    const held = mergeHotbarLayoutSave(null, save('desktop', normal([HORSE])));
    const edited = mergeHotbarLayoutSave(held, save('desktop', normal([STRIKE])));
    expect(edited?.profiles.desktop).toEqual(normal([STRIKE]));
  });
});

describe('wearMountLook', () => {
  it('reports whether the world took the look, and asks only when it is not worn', () => {
    const asked: string[] = [];
    const world = {
      player: { mountSkinId: null as string | null },
      changeMountSkin(look: string) {
        asked.push(look);
        if (look === 'valorsteed') world.player.mountSkinId = look;
      },
    };
    expect(wearMountLook(world, 'grag_bear', true)).toBe(false);
    expect(wearMountLook(world, 'valorsteed', true)).toBe(true);
    expect(wearMountLook(world, 'valorsteed', true)).toBe(true);
    expect(asked).toEqual(['grag_bear', 'valorsteed']);
  });
});

describe('wearMountLook for reins out of view', () => {
  const wearing = (mountSkinId: string | null) => {
    const world = {
      player: { mountSkinId },
      changeMountSkin(look: string) {
        world.player.mountSkinId = look;
      },
    };
    return world;
  };

  it('keeps a look the player already chose, and fills in when they have none', () => {
    const chosen = wearing('rickshaw_mount');
    expect(wearMountLook(chosen, 'valorsteed', false)).toBe(true);
    expect(chosen.player.mountSkinId).toBe('rickshaw_mount');
    const none = wearing(null);
    expect(wearMountLook(none, 'valorsteed', false)).toBe(true);
    expect(none.player.mountSkinId).toBe('valorsteed');
  });

  it('follows reins in view, whatever was worn', () => {
    const chosen = wearing('rickshaw_mount');
    expect(wearMountLook(chosen, 'valorsteed', true)).toBe(true);
    expect(chosen.player.mountSkinId).toBe('valorsteed');
  });
});

describe('ActionBarController.replaceMountShortcut', () => {
  const KEY = 'woc_hotbar_warrior_Rider';
  type Bar = NonNullable<HotbarAction>[] | HotbarAction[];

  // One device: its own storage, and the HUD's per-frame order (Hud.syncSlotMap).
  function device(restore: ActionBarLayoutRestore | null, local?: Bar, storage = new Map()) {
    const persisted: ActionBarLayoutSave[] = [];
    const worn: string[] = [];
    const views: boolean[] = [];
    const state = {
      known: ['heroic_strike', 'summon_mount'],
      wearable: true,
      spectating: false,
      profile: 'desktop' as ActionBarLayoutProfile,
      spec: null as string | null,
      failWrites: false,
    };
    if (local) storage.set(KEY, JSON.stringify(local));
    const controller = new ActionBarController({
      storage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => {
          if (state.failWrites) throw new Error('quota');
          storage.set(key, value);
        },
        removeItem: (key) => void storage.delete(key),
      },
      playerClass: 'warrior',
      playerName: 'Rider',
      playerLevel: () => 20,
      talentSpec: () => state.spec,
      talentAllocation: () => ({ spec: state.spec, rows: {} }),
      knownAbilityIds: () => state.known,
      hasAura: () => false,
      showAttackButton: () => true,
      spectating: () => state.spectating,
      profile: () => state.profile,
      persistLayout: (profile, layout) => persisted.push({ profile, layout }),
    });
    const frame = (): boolean => {
      controller.syncProfile();
      controller.syncSpec();
      controller.syncActiveForm();
      controller.syncKnownAbilities();
      return controller.replaceMountShortcut((look, inView) => {
        views.push(inView);
        if (state.wearable) worn.push(look);
        return state.wearable;
      });
    };
    const start = () => {
      controller.init();
      if (restore) controller.restoreLayout(restore);
    };
    const bar = (count: number) => controller.actions.slice(0, count);
    return { bar, controller, frame, persisted, start, state, storage, views, worn };
  }

  const server = (profiles: ActionBarLayoutProfiles['profiles']): ActionBarLayoutRestore => ({
    source: 'server',
    profiles: { v: 2, profiles },
  });

  function entered(local: Bar, storage?: Map<string, string>) {
    const d = device({ source: 'noop' }, local, storage);
    d.start();
    return d;
  }

  it('converts the slot, wears its mount and saves the bar once', () => {
    const d = device(server({ desktop: normal([STRIKE, HORSE]) }));
    d.start();
    expect(d.frame()).toBe(true);
    expect(d.bar(2)).toEqual([STRIKE, SPELL]);
    expect(d.worn).toEqual(['valorsteed']);
    expect(d.views).toEqual([true]);
    expect(d.persisted).toHaveLength(1);
    expect(d.persisted[0].layout.forms.normal?.bar.slice(0, 2)).toEqual([STRIKE, SPELL]);
    expect(d.persisted[0].layout.mountSpell).toBe(true);
    expect(JSON.parse(d.storage.get(KEY)).slice(0, 2)).toEqual([STRIKE, SPELL]);
    expect(d.frame()).toBe(false);
    expect(d.persisted).toHaveLength(1);
  });

  it('waits for the world-entry restore, so a server bar is what converts', () => {
    const d = device(null, [HORSE]);
    d.start();
    expect(d.frame()).toBe(false);
    d.controller.restoreLayout(server({ desktop: normal([STRIKE, BEAR]) }));
    expect(d.frame()).toBe(true);
    expect(d.worn).toEqual(['grag_bear']);
    expect(d.bar(2)).toEqual([STRIKE, SPELL]);
  });

  it('converts when Riding is learned, in the reins slot and without a second copy', () => {
    const d = entered([null, HORSE]);
    d.state.known = ['heroic_strike'];
    expect(d.frame()).toBe(false);
    expect(d.bar(2)).toEqual([null, HORSE]);
    d.state.known = ['heroic_strike', 'summon_mount'];
    expect(d.frame()).toBe(true);
    expect(d.controller.actions.filter((a) => a?.id === 'summon_mount')).toHaveLength(1);
    expect(d.bar(2)).toEqual([null, SPELL]);
  });

  it('still auto-places the spell on a bar in view when only another spec page had reins', () => {
    const storage = new Map([[`${KEY}_arms`, JSON.stringify([HORSE])]]);
    const d = entered([STRIKE], storage);
    d.state.known = ['heroic_strike'];
    d.frame();
    d.state.known = ['heroic_strike', 'summon_mount'];
    expect(d.frame()).toBe(true);
    expect(d.bar(2)).toEqual([STRIKE, SPELL]);
    expect(JSON.parse(storage.get(`${KEY}_arms`) ?? '[]')[0]).toEqual(SPELL);
    expect(d.views).toEqual([false]);
  });

  it("does not cost a spec bar seeded from the old shared bar the spec's own spells", () => {
    const d = device(server({ desktop: normal([STRIKE, HORSE]) }));
    d.state.spec = 'arms';
    d.state.known = ['heroic_strike', 'mortal_strike', 'summon_mount'];
    d.start();
    expect(d.frame()).toBe(true);
    d.frame();
    expect(d.bar(3)).toEqual([STRIKE, SPELL, { type: 'ability', id: 'mortal_strike' }]);
  });

  it('leaves the bar alone until the look is worn, keeping an edit made meanwhile', () => {
    const d = entered([HORSE, STRIKE]);
    d.state.wearable = false;
    expect(d.frame()).toBe(false);
    expect(d.bar(2)).toEqual([HORSE, STRIKE]);
    d.controller.replaceActions([STRIKE, null, HORSE]);
    d.controller.saveActions();
    d.state.wearable = true;
    expect(d.frame()).toBe(true);
    expect(d.bar(3)).toEqual([STRIKE, null, SPELL]);
  });

  it('never touches the bar while spectating', () => {
    const d = entered([HORSE]);
    d.state.wearable = false;
    d.frame();
    d.state.wearable = true;
    d.state.spectating = true;
    expect(d.frame()).toBe(false);
    expect(d.worn).toEqual([]);
    expect(d.bar(1)).toEqual([HORSE]);
  });

  it('keeps reins dragged on afterwards, on this device and on a new one', () => {
    const first = device(server({ desktop: normal([HORSE]) }));
    first.start();
    first.frame();
    first.controller.replaceActions([SPELL, BEAR]);
    first.controller.saveActions();
    expect(first.frame()).toBe(false);
    const saved = first.persisted[first.persisted.length - 1].layout;

    const second = device(server({ desktop: saved }));
    second.start();
    expect(second.frame()).toBe(false);
    expect(second.worn).toEqual([]);
    expect(second.bar(2)).toEqual([SPELL, BEAR]);
  });

  it('settles a character with no reins, so the first reins they add stay', () => {
    const d = device(server({ desktop: normal([STRIKE]) }));
    d.start();
    d.frame();
    d.controller.replaceActions([STRIKE, HORSE]);
    d.controller.saveActions();
    expect(d.frame()).toBe(false);
    expect(d.bar(2)).toEqual([STRIKE, HORSE]);
    expect(d.persisted[d.persisted.length - 1].layout.mountSpell).toBe(true);
  });

  it('remembers offline through its local marker', () => {
    const first = entered([HORSE]);
    expect(first.frame()).toBe(true);
    const second = entered([SPELL, BEAR], first.storage);
    expect(second.frame()).toBe(false);
    expect(second.bar(2)).toEqual([SPELL, BEAR]);
  });

  it('converts again when the server never received the converted bar', () => {
    const first = entered([HORSE]);
    first.frame();
    const second = device(server({ desktop: normal([HORSE]) }), undefined, first.storage);
    second.start();
    expect(second.frame()).toBe(true);
    expect(second.bar(1)).toEqual([SPELL]);
  });

  it('converts the desktop and touch bars together, once', () => {
    const d = device(server({ desktop: normal([STRIKE, HORSE]), touch: normal([HORSE, STRIKE]) }));
    d.start();
    expect(d.frame()).toBe(true);
    expect(d.persisted.map((save) => save.profile).sort()).toEqual(['desktop', 'touch']);
    d.state.profile = 'touch';
    expect(d.frame()).toBe(false);
    expect(d.bar(2)).toEqual([SPELL, STRIKE]);
    expect(d.worn).toEqual(['valorsteed']);
  });

  it('keeps a touch bar that follows the desktop one following it', () => {
    const d = device(server({ desktop: normal([STRIKE, HORSE]) }));
    d.state.profile = 'touch';
    d.controller.syncProfile();
    d.start();
    expect(d.frame()).toBe(true);
    expect(d.bar(2)).toEqual([STRIKE, SPELL]);
    expect(d.persisted.map((save) => save.profile)).toEqual(['desktop']);
  });

  it('converts at most once a session when storage refuses writes', () => {
    const d = entered([HORSE]);
    d.state.failWrites = true;
    expect(d.frame()).toBe(true);
    expect(d.frame()).toBe(false);
    expect(d.bar(1)).toEqual([SPELL]);
  });

  it('leaves several mounts alone, even after the player removes one', () => {
    const d = entered([HORSE, BEAR]);
    expect(d.frame()).toBe(false);
    d.controller.replaceActions([HORSE]);
    d.controller.saveActions();
    expect(d.frame()).toBe(false);
    expect(d.bar(1)).toEqual([HORSE]);
    expect(d.worn).toEqual([]);
    expect([...d.storage.keys()].filter((key) => key.includes('mount_spell'))).toEqual([]);
  });
});
