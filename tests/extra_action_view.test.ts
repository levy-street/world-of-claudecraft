// The EXTRA ACTION button's pure side: the view core (src/ui/hud/extra_action/
// extra_action_view.ts), the localized names (src/ui/extra_action_name.ts), the cast-bar
// label for the channel, the hover card, and the one press helper every trigger shares
// (src/game/extra_action_press.ts).

import { describe, expect, it, vi } from 'vitest';
import { pressExtraAction } from '../src/game/extra_action_press';
import { RIFT_KIT_AURA } from '../src/sim/content/rift/rift_boss_kit_tuning';
import {
  EXTRA_ACTION_ABILITY_ID,
  EXTRA_ACTION_CAST_ID,
  EXTRA_ACTIONS,
} from '../src/sim/extra_action';
import { castDisplayName, targetCastDisplayName } from '../src/ui/cast_display_name';
import {
  EXTRA_ACTION_NAME_KEYS,
  extraActionChannelName,
  extraActionDisplayName,
  extraActionTooltipKey,
} from '../src/ui/extra_action_name';
import { extraActionTooltipHtml } from '../src/ui/hud/extra_action/extra_action_tooltip';
import {
  createExtraActionState,
  EXTRA_ACTION_URGENT_SEC,
  type ExtraActionInput,
  extraActionState,
} from '../src/ui/hud/extra_action/extra_action_view';
import { t, tOptional } from '../src/ui/i18n';
import { abilityIconRecipe, hasAuraRecipe, isUnknownIconRecipe } from '../src/ui/icons';

const PURIFY = EXTRA_ACTIONS.find((d) => d.id === 'rift_purify');

function input(over: Partial<ExtraActionInput> = {}): ExtraActionInput {
  return {
    dead: false,
    auras: [{ id: RIFT_KIT_AURA.corruption, remaining: 7.2, duration: 9 }],
    castingAbility: null,
    castRemaining: 0,
    castTotal: 0,
    keyLabel: 'Y',
    ...over,
  };
}

describe('extra action view', () => {
  it('Purify is granted by Abyssal Corruption', () => {
    expect(PURIFY).toBeDefined();
    expect(PURIFY?.auraId).toBe(RIFT_KIT_AURA.corruption);
  });

  it('is hidden without a granting aura, and while dead', () => {
    expect(extraActionState(input({ auras: [] })).visible).toBe(false);
    expect(
      extraActionState(input({ auras: [{ id: 'some_buff', remaining: 5, duration: 9 }] })).visible,
    ).toBe(false);
    const dead = extraActionState(input({ dead: true }));
    expect(dead.visible).toBe(false);
    expect(dead.def).toBeNull();
  });

  it('shows the action, its icon and the aura clock rounded up while calm', () => {
    const s = extraActionState(input());
    expect(s.visible).toBe(true);
    expect(s.def?.id).toBe('rift_purify');
    expect(s.iconId).toBe('rift_purify');
    expect(s.urgent).toBe(false);
    expect(s.countdownDigits).toBe(0);
    expect(s.countdown).toBe(8);
    expect(s.remainingFrac).toBeCloseTo(7.2 / 9, 5);
    expect(s.keyLabel).toBe('Y');
  });

  it('turns urgent under the threshold, with tenths that never read zero early', () => {
    const s = extraActionState(
      input({ auras: [{ id: RIFT_KIT_AURA.corruption, remaining: 2.41, duration: 9 }] }),
    );
    expect(EXTRA_ACTION_URGENT_SEC).toBe(3);
    expect(s.urgent).toBe(true);
    expect(s.countdownDigits).toBe(1);
    expect(s.countdown).toBe(2.5);
    const edge = extraActionState(
      input({ auras: [{ id: RIFT_KIT_AURA.corruption, remaining: 0.01, duration: 9 }] }),
    );
    expect(edge.countdown).toBe(0.1);
    const calm = extraActionState(
      input({ auras: [{ id: RIFT_KIT_AURA.corruption, remaining: 3, duration: 9 }] }),
    );
    expect(calm.urgent).toBe(false);
  });

  it('fills while its own channel runs, and only its own', () => {
    const s = extraActionState(
      input({ castingAbility: EXTRA_ACTION_CAST_ID, castRemaining: 0.5, castTotal: 1.5 }),
    );
    expect(s.channeling).toBe(true);
    expect(s.channelFrac).toBeCloseTo(2 / 3, 5);
    const other = extraActionState(
      input({ castingAbility: 'fireball', castRemaining: 0.5, castTotal: 1.5 }),
    );
    expect(other.channeling).toBe(false);
    expect(other.channelFrac).toBe(0);
  });

  it('reuses one state object (no per-frame allocation of its own)', () => {
    const out = createExtraActionState();
    expect(extraActionState(input(), out)).toBe(out);
    expect(extraActionState(input({ auras: [] }), out)).toBe(out);
    expect(out.visible).toBe(false);
    expect(out.channelFrac).toBe(0);
  });
});

describe('extra action names, card and cast bars', () => {
  it('every action has a name key, a tooltip row and an icon recipe', () => {
    for (const def of EXTRA_ACTIONS) {
      expect(EXTRA_ACTION_NAME_KEYS[def.id], def.id).toBeDefined();
      expect(tOptional(extraActionTooltipKey(def)), def.id).toBeTruthy();
      expect(isUnknownIconRecipe(abilityIconRecipe(def.id)), def.id).toBe(false);
      // The granting aura draws its own icon on the debuff frame too.
      expect(hasAuraRecipe(def.auraId), def.auraId).toBe(true);
      // The English name the sim carries matches the catalog row it localizes through.
      expect(extraActionDisplayName(def)).toBe(def.name);
    }
  });

  it('the cast bars name the channel, on the own bar and on a target or party bar', () => {
    const want =
      EXTRA_ACTIONS.length === 1
        ? extraActionDisplayName(EXTRA_ACTIONS[0])
        : t('hudChrome.extraAction.label');
    expect(extraActionChannelName()).toBe(want);
    expect(castDisplayName(EXTRA_ACTION_CAST_ID)).toBe(want);
    expect(targetCastDisplayName(EXTRA_ACTION_CAST_ID)).toBe(want);
    expect(castDisplayName(EXTRA_ACTION_CAST_ID)).not.toBe(EXTRA_ACTION_CAST_ID);
  });

  it('the hover card states the live channel length from the def', () => {
    if (!PURIFY) throw new Error('missing Purify');
    const html = extraActionTooltipHtml(PURIFY);
    expect(html).toContain(extraActionDisplayName(PURIFY));
    expect(html).toContain(`${PURIFY.channelSec} sec`);
    expect(html).not.toContain('{seconds}');
  });
});

describe('pressExtraAction', () => {
  const world = (auras: { id: string }[], dead = false) => {
    const castAbility = vi.fn();
    return { w: { player: { dead, auras }, castAbility } as never, castAbility };
  };

  it('casts the extra action ability while granted', () => {
    const { w, castAbility } = world([{ id: RIFT_KIT_AURA.corruption }]);
    expect(pressExtraAction(w)).toBe(true);
    expect(castAbility).toHaveBeenCalledWith(EXTRA_ACTION_ABILITY_ID);
  });

  it('does nothing without the granting aura or while dead', () => {
    const none = world([]);
    expect(pressExtraAction(none.w)).toBe(false);
    expect(none.castAbility).not.toHaveBeenCalled();
    const dead = world([{ id: RIFT_KIT_AURA.corruption }], true);
    expect(pressExtraAction(dead.w)).toBe(false);
    expect(dead.castAbility).not.toHaveBeenCalled();
  });
});
