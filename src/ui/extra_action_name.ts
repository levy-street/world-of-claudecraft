// Localized names for the EXTRA ACTION button's actions (src/sim/extra_action.ts).
//
// An action is named by its def id, never by the def's English `name` (that is the sim's
// own label, localized here). One table so the button, its hover card and every cast bar
// showing the channel name an action the same way. A new EXTRA_ACTIONS row adds its name
// key here and its tooltip key under hudChrome.extraAction.tooltip; the completeness of
// both is pinned by tests/extra_action_view.test.ts.

import { type ExtraActionDef, extraActionOfCast } from '../sim/extra_action';
import { type TranslationKey, t } from './i18n';

/** Each action's name key. Purify is the rift kit's own name row (sim.rift.kit.name). */
export const EXTRA_ACTION_NAME_KEYS: Readonly<Record<string, TranslationKey>> = {
  rift_purify: 'sim.rift.kit.name.purify',
  rift_heart_pass: 'sim.rift.kit.name.heartPass',
  rift_bone_claw: 'sim.rift.kit.name.boneClaw',
  rift_bone_wall: 'sim.rift.kit.name.boneWall',
  rift_bone_burst: 'sim.rift.kit.name.boneBurst',
  rift_heat_discharge: 'sim.rift.kit.name.discharge',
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
 * The cast bar's label for an extra action channel. The sim stamps a per-action cast id
 * (`extra_action_channel:<def id>`, src/sim/extra_action.ts extraActionCastId), so every
 * bar names the action that was pressed; the bare legacy prefix (or an unknown id) reads
 * the generic "Extra Action".
 */
export function extraActionChannelName(castId?: string | null): string {
  const def = extraActionOfCast(castId);
  return def ? extraActionDisplayName(def) : t('hudChrome.extraAction.label');
}
