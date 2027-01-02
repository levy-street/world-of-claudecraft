// @vitest-environment happy-dom
// Ossenth's skeleton form REPLACES the action bar with the form's three buttons
// (src/ui/hud/vehicle/bone_form_action_bar_view.ts + its controller). Pins: the bar is up
// only while a skeleton aura locks the spellbook, its cells are the extra action slots in
// order, cooldowns read through, and the slot keys
// route to the extra action press instead of the saved bars.
import { describe, expect, it, vi } from 'vitest';
import { RIFT_KIT_AURA } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { extraActionById, extraActionCooldownKey } from '../src/sim/extra_action';
import {
  boneFormBarActive,
  boneFormRemaining,
  createBoneFormBarView,
} from '../src/ui/hud/vehicle/bone_form_action_bar_view';
import { VehicleActionBarController } from '../src/ui/hud/vehicle/vehicle_action_bar_controller';

vi.mock('../src/ui/icons', async (orig) => ({
  ...(await orig<typeof import('../src/ui/icons')>()),
  iconDataUrl: (kind: string, id: string) => `icon:${kind}:${id}`,
}));

const player = (auraId: string | null, over: { dead?: boolean; cd?: number } = {}) => ({
  dead: over.dead ?? false,
  auras: auraId ? [{ id: auraId, remaining: 9.2, duration: 12 }] : [],
  cooldowns: new Map<string, number>(
    over.cd ? [[extraActionCooldownKey(extraActionById('rift_bone_wall')!), over.cd]] : [],
  ),
});

describe('bone form action bar', () => {
  it('is up only while a skeleton aura locks the spellbook, and never while dead', () => {
    expect(boneFormBarActive(player(RIFT_KIT_AURA.skeleton))).toBe(true);
    expect(boneFormBarActive(player(RIFT_KIT_AURA.skeletonDivide))).toBe(true);
    expect(boneFormBarActive(player(null))).toBe(false);
    // Purify grants an extra action but never locks the spellbook.
    expect(boneFormBarActive(player(RIFT_KIT_AURA.corruption))).toBe(false);
    expect(boneFormBarActive(player(RIFT_KIT_AURA.skeleton, { dead: true }))).toBe(false);
    expect(boneFormRemaining(player(RIFT_KIT_AURA.skeleton))).toBeCloseTo(9.2, 5);
  });

  it('fills Claw and Bone Wall in order, with keys and cooldowns, and no Burst under the curse', () => {
    const view = createBoneFormBarView();
    const s = view.tick(player(RIFT_KIT_AURA.skeleton, { cd: 4.2 }), (i) => String(i + 1));
    expect(s.slots.map((x) => x.abilityId)).toEqual(['rift_bone_claw', 'rift_bone_wall', null]);
    expect(s.slots.map((x) => x.keybindLabel)).toEqual(['1', '2', '3']);
    expect(s.slots[0].usable).toBe(true);
    expect(s.slots[1].usable).toBe(false);
    expect(s.slots[2].usable).toBe(false);
    expect(s.slots[1].cdText).toBe('5');
    expect(s.slots[1].cooldownPercent).toBeGreaterThan(0);
  });

  it('a Grave Divide skeleton keeps the Burst return option', () => {
    const view = createBoneFormBarView();
    const s = view.tick(player(RIFT_KIT_AURA.skeletonDivide), () => '');
    expect(s.slots[2].abilityId).toBe('rift_bone_burst');
    expect(s.slots[2].usable).toBe(true);
  });

  it('blocks the saved bars while up so the slot keys route to the form', () => {
    expect(
      VehicleActionBarController.blocksPlayerActions({
        vehicleSession: null,
        player: player(RIFT_KIT_AURA.skeleton),
      } as never),
    ).toBe(true);
    expect(
      VehicleActionBarController.blocksPlayerActions({
        vehicleSession: null,
        player: player(null),
      } as never),
    ).toBe(false);
  });

  it('a slot key presses the matching extra action cast', async () => {
    const { BoneFormActionBarController } = await import(
      '../src/ui/hud/vehicle/bone_form_action_bar_controller'
    );
    const castAbility = vi.fn();
    const writers = {
      setText: (el: HTMLElement, v: string) => {
        el.textContent = v;
      },
      setAttr: (el: HTMLElement, k: string, v: string | null) => {
        if (v === null) el.removeAttribute(k);
        else el.setAttribute(k, v);
      },
      setDisplay: (el: HTMLElement, v: string) => {
        el.style.display = v;
      },
      toggleClass: (el: HTMLElement, c: string, on: boolean) => {
        el.classList.toggle(c, on);
      },
      setStyleProp: (el: HTMLElement, k: string, v: string) => {
        el.style.setProperty(k, v);
      },
    };
    const world = { player: player(RIFT_KIT_AURA.skeleton), castAbility };
    const bar = new BoneFormActionBarController(
      world as never,
      writers as never,
      (i) => String(i + 1),
      [],
      () => {},
      () => false,
    );
    bar.update();
    expect(document.body.classList.contains('wearing-bone-form')).toBe(true);
    bar.chooseSlot(1);
    expect(castAbility).toHaveBeenCalledWith('extra_action_2');
    world.player = player(null);
    bar.update();
    expect(document.body.classList.contains('wearing-bone-form')).toBe(false);
  });
});
