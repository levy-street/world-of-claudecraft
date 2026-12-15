// The Catch Basket's item tooltip line (the Master Baiter Invitational's scoreboard
// token, the skull_bag_tooltip_view.ts shape): what carrying it does. Pure string
// builder: t() + esc, no DOM.

import { CATCH_BASKET_ITEM_ID } from '../sim/content/fishing_tournament';
import type { ItemDef } from '../sim/types';
import { esc } from './esc';
import { t } from './i18n';

/** The Catch Basket's use line, or '' for any other item. */
export function catchBasketTooltipLines(item: Pick<ItemDef, 'id'>): string {
  if (item.id !== CATCH_BASKET_ITEM_ID) return '';
  return `<div class="tt-desc">${esc(t('hudChrome.fishingTournament.basketTooltip'))}</div>`;
}
