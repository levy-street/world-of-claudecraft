// ActionBarController.captureSetLayout / applySetLayout: what a saved set takes
// from the bar and what it writes back, through a real controller over memory
// storage (the pure shapes are pinned in tests/class_sets_ui.test.ts).

import { describe, expect, it, vi } from 'vitest';
import { classSpecs, type TalentAllocation } from '../src/sim/content/talents';
import type { PlayerClass } from '../src/sim/types';
import {
  ACTION_BAR_ABILITY_SLOTS,
  ActionBarController,
} from '../src/ui/hud/action_bar/action_bar_controller';
import { actionBarSlotMapKey } from '../src/ui/hud/action_bar/action_bar_layout_sync';
import { type HotbarAction, loadoutKnownAbilityIds } from '../src/ui/hud/action_bar/hotbar';
import type { ActionBarLayout } from '../src/world_api/action_bar';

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

const NAME = 'SetTester';
const LEVEL = 20;

function harness(cls: PlayerClass, spec: string | null, auras: string[] = []) {
  const storage = new MemoryStorage();
  const state = { spec, auras, known: [] as string[] };
  const persistLayout = vi.fn();
  const controller = new ActionBarController({
    storage,
    playerClass: cls,
    playerName: NAME,
    playerLevel: () => LEVEL,
    talentSpec: () => state.spec,
    talentAllocation: () => ({ spec: state.spec, rows: {} }),
    knownAbilityIds: () => state.known,
    hasAura: (kind) => state.auras.includes(kind),
    showAttackButton: () => true,
    persistLayout,
  });
  return { controller, storage, state, persistLayout };
}

function padded(actions: HotbarAction[]): HotbarAction[] {
  return Array.from({ length: ACTION_BAR_ABILITY_SLOTS }, (_, i) => actions[i] ?? null);
}

function storedBar(storage: MemoryStorage, key: string): HotbarAction[] {
  return JSON.parse(storage.getItem(key) ?? '[]');
}

const [ARMS, FURY] = classSpecs('warrior');
const furyAlloc: TalentAllocation = { spec: FURY, rows: {} };
const armsKnown = [...loadoutKnownAbilityIds('warrior', { spec: ARMS, rows: {} }, LEVEL)];
const furyKnown = [...loadoutKnownAbilityIds('warrior', furyAlloc, LEVEL)];
const furyOnly = furyKnown.find((id) => !armsKnown.includes(id));
const armsOnly = armsKnown.find((id) => !furyKnown.includes(id));
const shared = armsKnown.find((id) => furyKnown.includes(id));

describe('captureSetLayout', () => {
  it('captures the bar in view, item shortcuts included, without per-spec bars', () => {
    const { controller, state } = harness('warrior', ARMS);
    state.known = armsKnown;
    controller.init();
    if (!shared) throw new Error('fixture needs an ability both specs know');
    const potion: HotbarAction = { type: 'item', id: 'minor_healing_potion' };
    controller.replaceActions(padded([{ type: 'ability', id: shared }, null, potion]));
    // Not saved yet: the capture must flush the in-memory bar first.
    const layout = controller.captureSetLayout();
    expect(layout.forms.normal?.bar[0]).toEqual({ type: 'ability', id: shared });
    expect(layout.forms.normal?.bar[2]).toEqual(potion);
    expect('specs' in layout).toBe(false);
  });
});

describe('applySetLayout', () => {
  it('writes the set bar under the TARGET spec, drops abilities it does not grant, and swaps in place', () => {
    if (!furyOnly || !armsOnly) throw new Error('fixture needs spec-only abilities');
    const { controller, storage, state, persistLayout } = harness('warrior', ARMS);
    state.known = armsKnown;
    controller.init();
    persistLayout.mockClear();
    const armsKeyBefore = storage.getItem(
      actionBarSlotMapKey('warrior', NAME, 'desktop', 'normal', ARMS),
    );
    const potion = { type: 'item' as const, id: 'minor_healing_potion' };
    const layout: ActionBarLayout = {
      v: 1,
      forms: {
        normal: {
          bar: [{ type: 'ability', id: furyOnly }, { type: 'ability', id: armsOnly }, potion],
        },
      },
    };
    // The server has confirmed the switch to Fury by the time the bar installs.
    state.spec = FURY;
    state.known = furyKnown;
    controller.applySetLayout(layout, furyAlloc);

    const expected = padded([{ type: 'ability', id: furyOnly }, null, potion]);
    expect(controller.actions, 'the bar in view swapped in place').toEqual(expected);
    expect(
      storedBar(storage, actionBarSlotMapKey('warrior', NAME, 'desktop', 'normal', FURY)),
      'stored under the target spec',
    ).toEqual(expected);
    expect(
      storage.getItem(actionBarSlotMapKey('warrior', NAME, 'desktop', 'normal', ARMS)),
      'the other spec bar is untouched',
    ).toBe(armsKeyBefore);
    expect(persistLayout, 'the result uploads like any edit').toHaveBeenCalledTimes(1);
  });

  it('reloads a form bar in view from the keys it just wrote instead of swapping the normal bar', () => {
    const druidKnown = [
      ...loadoutKnownAbilityIds('druid', { spec: classSpecs('druid')[0], rows: {} }, LEVEL),
    ];
    const { controller, storage, state } = harness('druid', classSpecs('druid')[0], ['form_bear']);
    state.known = druidKnown;
    controller.init();
    controller.syncActiveForm();
    expect(controller.activeForm).toBe('bear');
    const bearAbility = druidKnown[0];
    const normalAbility = druidKnown[1];
    controller.applySetLayout(
      {
        v: 1,
        forms: {
          normal: { bar: [{ type: 'ability', id: normalAbility }] },
          bear: { bar: [{ type: 'ability', id: bearAbility }] },
        },
      },
      { spec: classSpecs('druid')[0], rows: {} },
    );
    expect(controller.actions[0]).toEqual({ type: 'ability', id: bearAbility });
    expect(storedBar(storage, actionBarSlotMapKey('druid', NAME, 'desktop', 'bear'))[0]).toEqual({
      type: 'ability',
      id: bearAbility,
    });
    expect(
      storedBar(
        storage,
        actionBarSlotMapKey('druid', NAME, 'desktop', 'normal', classSpecs('druid')[0]),
      )[0],
    ).toEqual({ type: 'ability', id: normalAbility });
  });
});
