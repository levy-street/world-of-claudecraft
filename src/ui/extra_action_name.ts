// Localized names for the EXTRA ACTION button's actions (src/sim/extra_action.ts).
//
// An action is named by its def id, never by the def's English `name` (that is the sim's
// own label, localized here). One table so the button, its hover card and every cast bar
// showing the channel name an action the same way. A new EXTRA_ACTIONS row adds its name
// key here and its tooltip key under hudChrome.extraAction.tooltip; the completeness of
// both is pinned by tests/extra_action_view.test.ts.

import { EXTRA_ACTIONS, type ExtraActionDef } from '../sim/extra_action';
import { type TranslationKey, t } from './i18n';

/** Each action's name key. Purify is the rift kit's own name row (sim.rift.kit.name). */
export const EXTRA_ACTION_NAME_KEYS: Readonly<Record<string, TranslationKey>> = {
  rift_purify: 'sim.rift.kit.name.purify',
};

/** The localized name of one action. Falls back to the generic label, never to English. */
export function extraActionDisplayName(def: Pick<ExtraActionDef, 'id'>): string {
  const key = EXTRA_ACTION_NAME_KEYS[def.id];
  return key ? t(key) : t('hudChrome.extraAction.label');
}

/** The hover card's rule key for one action. */
export function extraActionTooltipKey(def: Pick<ExtraActionDef, 'id'>): TranslationKey {
  return `hudChrome.extraAction.tooltip.${def.id}` as TranslationKey;
}

/**
 * The cast bar's label for the extra action channel (EXTRA_ACTION_CAST_ID).
 *
 * The cast bars hand their resolver the cast id alone, and the channel sentinel is one id
 * for every action, so the bar cannot ask the caster which button it pressed. With one
 * action defined the answer is that action; once a second exists the bar reads the generic
 * "Extra Action" until the sim stamps a per-action id.
 */
export function extraActionChannelName(): string {
  return EXTRA_ACTIONS.length === 1
    ? extraActionDisplayName(EXTRA_ACTIONS[0])
    : t('hudChrome.extraAction.label');
}
