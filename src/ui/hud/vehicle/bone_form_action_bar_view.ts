// The BONE FORM bar's pure core: Ossenth's skeletons (rift_boss_kit/necro.ts) lose their
// spellbook, and while they do the main action bar is REPLACED by the form's own three
// buttons (Claw, Bone Wall, Burst), the possess-bar pattern the vehicle family already
// uses (vehicle_action_bar_controller.ts hides the saved bars and routes slot keys here).
//
// The three cells are the EXTRA ACTION slots 0..2 (src/sim/extra_action.ts): the same
// defs, the same press (src/game/extra_action_press.ts) and the same server validation,
// so this bar can never offer a button the sim would refuse. A slot the form does not
// grant (a Grave Divide skeleton has no Burst) shows as an unusable cell.
//
// DOM-free and allocation-light: one ActionBarState mutated in place per tick.

import {
  EXTRA_ACTION_SLOTS,
  extraActionCooldownKey,
  extraActionForSlot,
  extraActionLocksSpellbook,
} from '../../../sim/extra_action';
import { extraActionDisplayName, extraActionTooltipKey } from '../../extra_action_name';
import { formatNumber, getLanguage, t } from '../../i18n';
import { type ActionBarState, makeSlotState } from '../action_bar/action_bar_view';
import { extraActionTooltipParams } from '../extra_action/extra_action_tooltip';

/** The slice of the local player the bar reads (both worlds carry it). */
export interface BoneFormPlayer {
  dead: boolean;
  auras: readonly { id: string; remaining: number; duration: number; stacks?: number }[];
  cooldowns: ReadonlyMap<string, number>;
}

/** Is the bone bar up? (A transformed body whose spellbook is locked.) */
export function boneFormBarActive(p: BoneFormPlayer): boolean {
  return !p.dead && extraActionLocksSpellbook(p);
}

/** Seconds left in the form (the granting aura's clock), or 0. */
export function boneFormRemaining(p: BoneFormPlayer): number {
  const def = extraActionForSlot(p, 0);
  if (!def) return 0;
  for (const a of p.auras) if (def.auraIds.includes(a.id)) return Math.max(0, a.remaining);
  return 0;
}

export function createBoneFormBarView() {
  const state: ActionBarState = {
    slots: Array.from({ length: EXTRA_ACTION_SLOTS }, makeSlotState),
    manySpells: false,
  };
  // The accessible name and rule text, re-resolved only when the action or language changes.
  const ariaKeys: string[] = state.slots.map(() => '');
  return {
    tick(p: BoneFormPlayer, keyLabel: (slot: number) => string): ActionBarState {
      for (let i = 0; i < state.slots.length; i++) {
        const slot = state.slots[i];
        const def = p.dead ? null : extraActionForSlot(p, i);
        slot.keybindLabel = keyLabel(i);
        if (!def) {
          slot.kind = 'empty';
          slot.abilityId = null;
          slot.iconKey = '';
          slot.cooldownRemaining = 0;
          slot.cooldownTotal = 0;
          slot.cooldownPercent = 0;
          slot.cdText = '';
          slot.usable = false;
          slot.ariaLabel = '';
          slot.ariaDescription = '';
          ariaKeys[i] = '';
          continue;
        }
        const cd = Math.max(0, p.cooldowns.get(extraActionCooldownKey(def)) ?? 0);
        slot.kind = 'ability';
        slot.abilityId = def.id;
        slot.iconKey = def.id;
        slot.cooldownRemaining = cd;
        slot.cooldownTotal = Math.max(def.cooldownSec, cd, 0.001);
        slot.cooldownPercent = cd > 0 ? Math.min(100, (cd / slot.cooldownTotal) * 100) : 0;
        slot.cdText = cd > 0 ? formatNumber(Math.ceil(cd)) : '';
        slot.usable = cd <= 0;
        const ariaKey = `${def.id}|${getLanguage()}`;
        if (ariaKeys[i] !== ariaKey) {
          ariaKeys[i] = ariaKey;
          slot.ariaLabel = extraActionDisplayName(def);
          slot.ariaDescription = t(extraActionTooltipKey(def), extraActionTooltipParams(def));
        }
      }
      return state;
    },
  };
}
