// The EXTRA ACTION button's hover card: the action's name and its rule.
//
// Static on purpose, like the Shardpike cards (src/ui/hud/shardpike/shardpike_tooltip.ts):
// `attachTooltip` resolves the thunk once when the pointer arrives, so a live clock in
// here would freeze while the one on the button kept running. The countdown and the
// channel fill live on the button; the card says what the press does and what happens if
// it is not made. The {seconds} it prints is the action def's own channelSec, the number
// the sim's channel uses (src/sim/extra_action_run.ts).

import { RIFT_KIT_TUNING } from '../../../sim/content/rift/rift_boss_kit_tuning';
import type { ExtraActionDef } from '../../../sim/extra_action';
import { esc } from '../../esc';
import { extraActionDisplayName, extraActionTooltipKey } from '../../extra_action_name';
import { formatNumber, t } from '../../i18n';

const N1 = { maximumFractionDigits: 1 } as const;
const pct = (share: number): string => formatNumber(share * 100, N1);

/**
 * The live numbers every card may print, all read from the kit tuning the sim uses
 * (content/rift/rift_boss_kit_tuning.ts), so a retune can never leave a card stale. A
 * card's English picks the ones it needs; unused params are ignored.
 */
export function extraActionTooltipParams(def: ExtraActionDef): Record<string, string> {
  const H = RIFT_KIT_TUNING.heart;
  const SK = RIFT_KIT_TUNING.skeleton;
  const HT = RIFT_KIT_TUNING.heat;
  const CO = RIFT_KIT_TUNING.corruption;
  return {
    seconds: formatNumber(def.channelSec, N1),
    cooldown: formatNumber(def.cooldownSec, N1),
    passRange: formatNumber(H.passRange, N1),
    passLock: formatNumber(H.passLockSec, N1),
    hurlStun: formatNumber(H.hurl.stunSec, N1),
    hurlPct: pct(H.hurl.bossMaxHpShare),
    lodgeSec: formatNumber(H.hurl.lodgeSec, N1),
    purifyMin: formatNumber(CO.minPurify, N1),
    poolSec: formatNumber(RIFT_KIT_TUNING.corruptionPool.durationSec, N1),
    clawRange: formatNumber(SK.claw.range, N1),
    clawPct: pct(SK.claw.addMaxHpShare),
    clawBossPct: pct(SK.claw.bossMaxHpShare),
    rupturePulse: formatNumber(CO.rupture.pulseSec, N1),
    wallRange: formatNumber(SK.wall.range, N1),
    wallPct: pct(SK.wall.maxHpShare),
    wallSec: formatNumber(SK.wall.durationSec, N1),
    burstHealPct: pct(RIFT_KIT_TUNING.divide.burstHealShare),
    burstStepPct: pct(RIFT_KIT_TUNING.divide.burstHealStep),
    heatMin: formatNumber(HT.minHeat, N1),
    heatMax: formatNumber(HT.max, N1),
    heatPct: pct(HT.damageBonus),
    heatSec: formatNumber(HT.dischargeSec, N1),
    burnPct: pct(HT.burnShare),
  };
}

/** The card as markup for the shared `#tooltip` box (`.tt-title` / `.tt-sub`). */
export function extraActionTooltipHtml(def: ExtraActionDef): string {
  return (
    `<div class="tt-title">${esc(extraActionDisplayName(def))}</div>` +
    `<div class="tt-sub">${esc(t(extraActionTooltipKey(def), extraActionTooltipParams(def)))}</div>`
  );
}
