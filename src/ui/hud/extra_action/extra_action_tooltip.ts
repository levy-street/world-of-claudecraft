// The EXTRA ACTION button's hover card: the action's name and its rule.
//
// Static on purpose, like the Shardpike cards (src/ui/hud/shardpike/shardpike_tooltip.ts):
// `attachTooltip` resolves the thunk once when the pointer arrives, so a live clock in
// here would freeze while the one on the button kept running. The countdown and the
// channel fill live on the button; the card says what the press does and what happens if
// it is not made. The {seconds} it prints is the action def's own channelSec, the number
// the sim's channel uses (src/sim/extra_action_run.ts).

import type { ExtraActionDef } from '../../../sim/extra_action';
import { esc } from '../../esc';
import { extraActionDisplayName, extraActionTooltipKey } from '../../extra_action_name';
import { formatNumber, t } from '../../i18n';

/** The card as markup for the shared `#tooltip` box (`.tt-title` / `.tt-sub`). */
export function extraActionTooltipHtml(def: ExtraActionDef): string {
  const seconds = formatNumber(def.channelSec, { maximumFractionDigits: 1 });
  return (
    `<div class="tt-title">${esc(extraActionDisplayName(def))}</div>` +
    `<div class="tt-sub">${esc(t(extraActionTooltipKey(def), { seconds }))}</div>`
  );
}
