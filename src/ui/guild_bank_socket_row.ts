// Thin painter for the guild bank's bag-socket row (the Guild tab of the Bank
// window). The pure model is guild_bank_view.ts GuildBankSocketRowModel (its
// cells come from the SHARED bank_view.ts bankSocketCells rule); this module
// only turns it into DOM and wires the actions back through the
// IWorldGuildBank facet. Split out of guild_bank_window.ts (module-first: the
// row needs none of the pane's private state beyond the injected deps).
//
// Same grammar and classes as the personal bank's socket row (bank_window.ts
// buildSocketRow, the .bag-socket family), so the two rows look and behave
// alike: a FILLED socket's click returns the bag to the clicking officer's
// bags; an EMPTY unlocked socket is an informational focusable no-op whose
// tooltip names the bags-grid click that fills it; the FIRST locked socket
// offers the unlock at the WIRE price (nextSocketPrice), paid from the guild
// TREASURY, and later locked sockets are informational. The guild-only
// differences: a cell whose action the viewer's rank does not allow is inert
// (aria-disabled) and its tooltip says so, and the unlock tooltip says whose money pays and flags an
// unaffordable treasury in words, never colour alone.
//
// Cold-pane contract (guild_bank_window.ts header): no layout reads, no
// repeating driver, no raw hex.

import { audio } from '../game/audio';
import { ITEMS } from '../sim/data';
import type { IWorld } from '../world_api';
import type { BankSocketPurchaseController } from './bank_socket_purchase_controller';
import { formatCount } from './count_format';
import { itemDisplayName } from './entity_i18n';
import { esc } from './esc';
import type { GuildBankSocketRowModel } from './guild_bank_view';
import { formatMoney, t } from './i18n';
import { knownItemDef } from './known_item';
import type { PainterHostPresentation } from './painter_host';
import { svgIcon } from './ui_icons';
import { unknownItemIconHtml } from './unknown_item_icon';

export interface GuildBankSocketRowDeps
  extends Pick<
    PainterHostPresentation,
    'itemIcon' | 'itemTooltip' | 'attachTooltip' | 'moneyHtml'
  > {
  world(): IWorld;
  hideTooltip(): void;
  /** True when this click is the release of a long-press tooltip peek. */
  consumePeek(): boolean;
  /** A socket op moved a bag into the bags: repaint the companion. */
  onInventoryChanged(): void;
  /** The unlock consent/echo latch (the personal row's controller, reused). */
  purchase: BankSocketPurchaseController;
}

/** Build the row, one cell per socket in socket order. Focus keys are
 *  stamped afterwards by bank_focus_keys.ts annotateGuildFocusKeys (the one
 *  module of the guild pane that touches the focus-key namespace). */
export function buildGuildBankSocketRow(
  model: GuildBankSocketRowModel,
  deps: GuildBankSocketRowDeps,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'bank-sockets gbank-sockets';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', t('hudChrome.bank.guildSocketRowAria'));
  for (const cell of model.cells) {
    if (cell.kind === 'filled') {
      const item = knownItemDef(ITEMS, cell.itemId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bag-socket bank-socket ui-socket ui-socket--bank q-${cell.qualityKey}`;
      // Stale-client guard (the grid's R34 rule): an id this bundle predates
      // still holds a real socket; the unsocket resolves by index server-side.
      btn.innerHTML = item ? deps.itemIcon(item) : unknownItemIconHtml(cell.itemId);
      const slotsLine = item
        ? t(cell.slotsLineKey, { slots: formatCount(cell.slots) })
        : t('itemUi.bags.unknownItem');
      btn.setAttribute(
        'aria-label',
        t('hudChrome.bags.bagSocketAria', {
          name: item ? itemDisplayName(item) : cell.itemId,
          slots: slotsLine,
        }),
      );
      if (!model.canUnsocket) btn.setAttribute('aria-disabled', 'true');
      btn.addEventListener('click', () => {
        if (deps.consumePeek()) {
          deps.hideTooltip();
          return;
        }
        // A viewer without the right inspects, never acts (the grid cells' rule).
        if (!model.canUnsocket) return;
        deps.world().guildBankUnsocketBag(cell.socket);
        audio.click();
        deps.hideTooltip();
        deps.onInventoryChanged();
      });
      deps.attachTooltip(btn, () => {
        const body = item
          ? deps.itemTooltip(item)
          : `<div class="tt-title">${esc(cell.itemId)}</div><div class="tt-sub">${esc(t('itemUi.bags.unknownItem'))}</div>`;
        const hint = model.canUnsocket
          ? 'hudChrome.bank.unsocketHint'
          : 'hudChrome.bank.guildNoWithdrawHint';
        return `${body}<div class="tt-sub">${esc(t(hint))}</div>`;
      });
      row.appendChild(btn);
    } else if (cell.kind === 'empty') {
      const empty = document.createElement('button');
      empty.type = 'button';
      empty.className = 'bag-socket bank-socket ui-socket ui-socket--bank empty';
      empty.setAttribute('aria-disabled', 'true');
      empty.setAttribute('aria-label', t('hudChrome.bank.socketEmpty'));
      const hint = model.canSocket
        ? 'hudChrome.bank.guildSocketEmptyHint'
        : 'hudChrome.bank.guildNoDepositItems';
      deps.attachTooltip(empty, () => `<div class="tt-sub">${esc(t(hint))}</div>`);
      row.appendChild(empty);
    } else {
      const locked = document.createElement('button');
      locked.type = 'button';
      locked.className = 'bag-socket bank-socket ui-socket ui-socket--bank locked';
      locked.innerHTML = svgIcon('lock');
      if (cell.unlockCost !== null && model.canUnlock) {
        const cost = cell.unlockCost;
        deps.purchase.markBusy(locked);
        locked.setAttribute(
          'aria-label',
          t('hudChrome.bank.guildSocketUnlockAria', { price: formatMoney(cost) }),
        );
        locked.addEventListener('click', () => {
          if (deps.consumePeek()) {
            deps.hideTooltip();
            return;
          }
          deps.purchase.show({ socketsUnlocked: cell.socket, cost });
        });
        const affordable = model.unlockAffordable;
        deps.attachTooltip(
          locked,
          () =>
            `<div class="tt-title">${esc(t('hudChrome.bank.socketLocked'))}</div>` +
            `<div class="bank-socket-price">${deps.moneyHtml(cost)}</div>` +
            `<div class="tt-sub">${esc(t('hudChrome.bank.guildBuyNote'))}</div>` +
            (affordable
              ? ''
              : `<div class="tt-sub">${esc(t('hudChrome.bank.guildTreasuryShort'))}</div>`) +
            `<div class="tt-sub">${esc(t('hudChrome.bank.socketUnlockHint'))}</div>`,
        );
      } else {
        locked.setAttribute('aria-disabled', 'true');
        locked.setAttribute('aria-label', t('hudChrome.bank.socketLocked'));
        const lines = model.canUnlock
          ? (['hudChrome.bank.socketLockedLater'] as const)
          : (['hudChrome.bank.guildBuyNote', 'hudChrome.bank.guildNoWithdrawGold'] as const);
        deps.attachTooltip(locked, () =>
          lines.map((key) => `<div class="tt-sub">${esc(t(key))}</div>`).join(''),
        );
      }
      row.appendChild(locked);
    }
  }
  return row;
}
