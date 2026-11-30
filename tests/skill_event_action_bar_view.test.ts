// The hourly skill event bar's pure view (src/ui/hud/vehicle/
// skill_event_action_bar_view.ts): verbs in bar order with their art, label
// and cooldown, then the kept ability, the Common Hand's dealt abilities in
// the verbs' place, unused slots cleared, and one reused state object.

import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../src/sim/content/classes';
import { abilityDisplayName } from '../src/ui/ability_display_name';
import {
  createSkillEventBarView,
  SKILL_EVENT_BAR_SLOTS,
  SKILL_EVENT_VERB_ICONS,
  SKILL_EVENT_VERB_LABELS,
  SKILL_EVENT_VERB_TIPS,
} from '../src/ui/hud/vehicle/skill_event_action_bar_view';
import { t } from '../src/ui/i18n';
import type { SkillEventInfo, SkillEventKitInfo } from '../src/world_api';

function info(kit: SkillEventKitInfo | null, hand: SkillEventInfo['hand'] = null): SkillEventInfo {
  return {
    kind: hand ? 'common_hand' : 'riposte',
    phase: 'running',
    zoneId: 'galecrest',
    x: 0,
    z: 0,
    radius: 25,
    fieldRadius: 25,
    minutesLeft: 8,
    joined: true,
    canJoin: false,
    participants: 4,
    yourKills: 0,
    score: null,
    hearts: 3,
    maxHearts: 3,
    kit,
    stones: null,
    hand,
  };
}

const keyLabel = (slot: number) => `K${slot + 1}`;
const KEEPSAKE = Object.keys(ABILITIES)[0];

describe('skill event bar view', () => {
  it('every verb has an icon, a label key and a tooltip key', () => {
    expect(Object.keys(SKILL_EVENT_VERB_LABELS).sort()).toEqual(
      Object.keys(SKILL_EVENT_VERB_ICONS).sort(),
    );
    expect(Object.keys(SKILL_EVENT_VERB_TIPS).sort()).toEqual(
      Object.keys(SKILL_EVENT_VERB_ICONS).sort(),
    );
    for (const icon of Object.values(SKILL_EVENT_VERB_ICONS)) expect(ABILITIES[icon]).toBeDefined();
  });

  it('lays out verbs then the keepsake, with cooldowns, and clears the rest', () => {
    const view = createSkillEventBarView();
    const state = view.tick(
      info({
        verbs: [
          { id: 'lunge', readyIn: 0 },
          { id: 'guard', readyIn: 2.2 },
        ],
        keepsake: KEEPSAKE,
        choices: [],
      }),
      1.5,
      keyLabel,
    );
    expect(state.slots).toHaveLength(SKILL_EVENT_BAR_SLOTS);
    const [lunge, guard, kept, empty] = state.slots;
    expect(lunge.abilityId).toBe('skill_event_lunge');
    expect(lunge.iconKey).toBe(SKILL_EVENT_VERB_ICONS.lunge);
    expect(lunge.ariaLabel).toBe(t('hud.skillEvent.verbs.lunge'));
    expect(lunge.keybindLabel).toBe('K1');
    expect(lunge.usable).toBe(true);
    expect(lunge.cdText).toBe('');
    expect(guard.usable).toBe(false);
    expect(guard.cdText).toBe('3');
    expect(guard.cooldownPercent).toBe(100);
    expect(kept.abilityId).toBe(KEEPSAKE);
    expect(kept.iconKey).toBe(KEEPSAKE);
    expect(kept.ariaLabel).toBe(t('hud.skillEvent.keepsake'));
    expect(kept.keybindLabel).toBe('K3');
    expect(kept.usable).toBe(false);
    expect(kept.cdText).toBe('2');
    expect(empty.abilityId).not.toBe('skill_event_lunge');
    expect(empty.ariaLabel).toBeFalsy();
  });

  it('wears the dealt ability on a Common Hand button', () => {
    const view = createSkillEventBarView();
    const state = view.tick(
      info(
        { verbs: [{ id: 'hand_0', readyIn: 0 }], keepsake: null, choices: [] },
        { current: [KEEPSAKE], next: null, bellIn: 12 },
      ),
      0,
      keyLabel,
    );
    expect(state.slots[0].abilityId).toBe(KEEPSAKE);
    expect(state.slots[0].iconKey).toBe(KEEPSAKE);
    expect(state.slots[0].ariaLabel).toBe(abilityDisplayName(ABILITIES[KEEPSAKE]));
  });

  it('reuses one state object and clears a slot a later kit no longer uses', () => {
    const view = createSkillEventBarView();
    const first = view.tick(
      info({ verbs: [{ id: 'sweep', readyIn: 0 }], keepsake: KEEPSAKE, choices: [] }),
      0,
      keyLabel,
    );
    const firstSlot = first.slots[1];
    const second = view.tick(
      info({ verbs: [{ id: 'sweep', readyIn: 0 }], keepsake: null, choices: [KEEPSAKE] }),
      0,
      keyLabel,
    );
    expect(second).toBe(first);
    expect(second.slots[1]).toBe(firstSlot);
    expect(second.slots[1].abilityId).not.toBe(KEEPSAKE);
  });
});
