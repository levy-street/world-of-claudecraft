// Localized names and lines for the descent's extras (sim/content/delves/
// descent_extras.ts): Pact combos, the Cursed Altar and the Weekly's twists. Pure:
// ids in, strings out.

import {
  PACT_COMBOS,
  type PactComboDef,
  WEEKLY_TWISTS,
} from '../../../sim/content/delves/descent_extras';
import { ALTAR_LEAVE, comboCompletedBy, parseBargain } from '../../../sim/delves/descent_extras';
import type { SimEvent } from '../../../sim/types';
import { type TranslationKey, t } from '../../i18n';
import type { DescentEventLine, DescentEventNames } from './descent_view';

const K = 'hudChrome.descentExtras';

export function comboName(id: string): string {
  return t(`${K}.combo.${id}.name` as TranslationKey);
}
export function comboDescription(id: string): string {
  return t(`${K}.combo.${id}.desc` as TranslationKey);
}
export function curseName(id: string): string {
  return t(`${K}.curse.${id}.name` as TranslationKey);
}
export function curseDescription(id: string): string {
  return t(`${K}.curse.${id}.desc` as TranslationKey);
}

/** This week's twist, or null when the world has not named one yet. */
export function twistView(id: string | null | undefined): { name: string; desc: string } | null {
  if (!WEEKLY_TWISTS.some((twist) => twist.id === id)) return null;
  return {
    name: t(`${K}.twist.${id}.name` as TranslationKey),
    desc: t(`${K}.twist.${id}.desc` as TranslationKey),
  };
}

/** What a combo card says when taking it would wake one: the effect once the player
 *  has found that combo, only a hint before. */
export function comboSynergyLine(
  id: string,
  held: readonly string[],
  found: readonly string[],
): string | null {
  const combo: PactComboDef | null = comboCompletedBy(id, held);
  if (!combo) return null;
  return found.includes(combo.id)
    ? t(`${K}.synergyCombo`, { name: comboName(combo.id), effect: comboDescription(combo.id) })
    : t(`${K}.synergyUnknown`);
}

/** Whether a shrine's choices are a Cursed Altar's. */
export function isAltarOffer(choices: readonly string[]): boolean {
  return choices.includes(ALTAR_LEAVE);
}

export const COMBO_COUNT = PACT_COMBOS.length;

/** The chat line and banner for a combo or an altar choice; null for anything else. */
export function descentExtraEventLine(
  ev: SimEvent,
  names: DescentEventNames,
): DescentEventLine | null {
  if (ev.type === 'descentCombo') {
    const name = comboName(ev.comboId);
    if (ev.playerId !== names.me) {
      const player = names.playerName(ev.playerId);
      return { text: t(`${K}.comboAlly`, { player, name }), tone: 'info' };
    }
    const vars = { name, effect: comboDescription(ev.comboId) };
    return {
      text: ev.first ? t(`${K}.comboFirst`, vars) : t(`${K}.comboSelf`, vars),
      tone: 'gain',
      banner: t(`${K}.comboBanner`, { name }),
    };
  }
  if (ev.type !== 'delveShrineChosen') return null;
  const self = ev.playerId === names.me;
  if (ev.choiceId === ALTAR_LEAVE) {
    return {
      text: self
        ? t(`${K}.leaveSelf`)
        : t(`${K}.leaveAlly`, { player: names.playerName(ev.playerId) }),
      tone: 'info',
    };
  }
  const bargain = parseBargain(ev.choiceId);
  if (!bargain) return null;
  if (!self) {
    return {
      text: t(`${K}.bargainAlly`, { player: names.playerName(ev.playerId) }),
      tone: 'info',
    };
  }
  return {
    text: t(`${K}.bargainSelf`, {
      curse: curseName(bargain.curseId),
      effect: curseDescription(bargain.curseId),
    }),
    tone: 'warn',
  };
}
