// The tooltip sub-line naming how many of an item the player is carrying. Shared
// by every surface that inspects an item ON an action surface rather than in the
// bags: the desktop hotbar slot and the touch consumables row both answer "do I
// have another one of these?", and the answer is the same sentence in both. A
// worn trinket (used where it is worn, never from the bags) answers "Equipped"
// instead of a misleading "none in bags". Pure (esc + the locale table only);
// registered in tests/architecture.test.ts UI_PURE_CORES.

import { RIFTFORGED_BAND_ITEM_ID } from '../../../sim/rift/riftforged_band';
import { esc } from '../../esc';
import { formatNumber, t } from '../../i18n';

/** The in-bags line for a carried count, including the none-carried wording,
 *  or the equipped line when the item is the worn trinket. */
export function itemInBagsLine(count: number, worn = false): string {
  const text = worn
    ? t('hudChrome.trinkets.equippedLine')
    : count > 0
      ? t('abilityUi.actionBar.itemInBags', {
          count: formatNumber(count, { maximumFractionDigits: 0 }),
        })
      : t('abilityUi.actionBar.itemNoneInBags');
  return `<div class="tt-sub">${esc(text)}</div>`;
}

/** On an action button, the S band's shortcut names its travel power. */
export function riftwalkName(id: string): string | null {
  return id === RIFTFORGED_BAND_ITEM_ID ? t('riftwalk.name') : null;
}

export function riftwalkTip(id: string): string | null {
  const name = riftwalkName(id);
  return name
    ? `<div class="tt-title">${esc(name)}</div><div class="tt-desc">${esc(t('riftwalk.description'))}</div>`
    : null;
}
