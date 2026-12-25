// The chat lines for a loadout switch that carried a gear set (the
// `loadoutGearResult` event). The sim sends counts and item ids only, so all the
// copy lives here. What came back and what is missing are separate lines: they are
// different news, and the missing ones are what a player has to act on. The reasons
// stay separate too, because "you no longer own it" is not "you only have one of
// these". A last line names the pieces, since a count alone does not say what to
// look for.

import type { SimEvent } from '../sim/types';
import { grantItemToken } from './grant_line_view';
import { HUD_LOG } from './hud_tones';
import { formatList, formatNumber, t } from './i18n';

export type LoadoutGearResult = Extract<SimEvent, { type: 'loadoutGearResult' }>;

export interface LoadoutGearLine {
  text: string;
  color: string;
}

export function loadoutGearNotice(ev: LoadoutGearResult): LoadoutGearLine[] {
  const lines: LoadoutGearLine[] = [];
  if (ev.equipped > 0) {
    lines.push({
      text: t('hudChrome.talents.gearRestored', { n: formatNumber(ev.equipped) }),
      color: HUD_LOG.NOTICE,
    });
  }
  const shortfalls = [
    ['hudChrome.talents.gearNotHeld', ev.notHeld],
    ['hudChrome.talents.gearCopyGone', ev.copyGone],
    ['hudChrome.talents.gearTakenByOtherSlot', ev.takenByOtherSlot],
    ['hudChrome.talents.gearBlocked', ev.blocked],
  ] as const;
  for (const [key, count] of shortfalls) {
    // A realm still running the previous build sends no `blocked`.
    if (count > 0)
      lines.push({ text: t(key, { n: formatNumber(count) }), color: HUD_LOG.SHORTFALL });
  }
  if (ev.missed?.length) {
    lines.push({
      text: t('hudChrome.talents.gearMissed', {
        items: formatList(ev.missed.map(grantItemToken)),
      }),
      color: HUD_LOG.SHORTFALL,
    });
  }
  return lines;
}
