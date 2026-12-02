import { ITEMS } from '../sim/data';
import type { InvSlot } from '../sim/types';
import type { IWorld } from '../world_api';
import type { BankInfo } from '../world_api/bank';
import {
  type AccountBankStage,
  accountBankStage,
  accountBankTransferAllowed,
} from './account_bank_view';
import { DEFAULT_BAG_FILTER } from './bag_filter';
import { filterBankSlots } from './bank_filter';
import { bankSlotDisplayName } from './bank_item_name_core';
import { buildBankView } from './bank_view';
import { formatCount } from './count_format';
import { findFocusKey } from './focus_restore';
import { type TranslationKey, t } from './i18n';
import { knownItemDef } from './known_item';
import {
  buildPersonalBankItemCell,
  type PersonalBankItemCellDeps,
} from './personal_bank_item_cell';
import { wireTabStrip } from './tab_strip_painter';
import { tabStripHtml, tabStripModel } from './tab_strip_view';

export function available(world: IWorld): boolean {
  return world.player?.membershipActive === true;
}

/** Only active members request other characters' bank data. */
export function request(world: IWorld, force = false, openFirst = false): void {
  if (world.player?.membershipActive && (force || !world.accountBankInfo))
    world.requestAccountBanks?.(openFirst);
}

/** Showing the tab opens a bank: the roster is fetched (or the in-flight fetch
 *  armed) so the remembered or first character loads without a click. */
export function openTab(world: IWorld): void {
  const info = world.accountBankInfo;
  request(world, !info || (info.selectedCharacterId === null && !info.error), true);
}

type AccountBankDeps = PersonalBankItemCellDeps & { world(): IWorld };

// The name search over the selected character's bank. It lives here, not on one
// character's data, so the query survives switching character tabs: type the item
// once, then click through the roster to see who holds it. Per visit, like the
// personal bank's search: BankWindow.close() clears it so a reopened bank never
// starts pre-narrowed to a stale query.
let search = '';

/** BankWindow.close() calls this (the personal bank's per-visit search rule). */
export function resetAccountBankSearch(): void {
  search = '';
}

/** The parent bank owns invalidation, focus restoration and the one open-time request. */
export function renderAccountBank(
  root: HTMLElement,
  deps: AccountBankDeps,
  repaint: () => void,
): void {
  const world = deps.world();
  const info = world.accountBankInfo;
  const stage = accountBankStage(info, world.player?.membershipActive);
  const pane = document.createElement('div');
  pane.id = 'account-bank-panel';
  pane.className = 'bank-scroll account-bank-panel';
  pane.setAttribute('role', 'tabpanel');
  pane.setAttribute('aria-labelledby', 'bank-tab-account');
  root.appendChild(pane);
  if (stage.kind === 'membership') {
    pane.appendChild(notice('hudChrome.bank.accountMembership'));
    return;
  }
  if (info && info.characters.length > 0) appendCharacterTabs(root, pane, deps, info, repaint);
  const name = (id: number | null): string =>
    info?.characters.find((c) => c.characterId === id)?.name ?? '';
  switch (stage.kind) {
    case 'loading':
      pane.appendChild(notice('hudChrome.bank.accountLoading', undefined, 'status'));
      pane.appendChild(retryButton(() => request(deps.world(), true, true)));
      break;
    case 'no_characters':
      pane.appendChild(notice('hudChrome.bank.accountEmpty'));
      break;
    case 'choose':
      pane.appendChild(notice('hudChrome.bank.accountSelect'));
      break;
    case 'opening':
      pane.appendChild(
        notice('hudChrome.bank.accountOpening', { name: name(stage.characterId) }, 'status'),
      );
      break;
    case 'failed':
      pane.appendChild(failure(stage, name(stage.characterId), deps));
      break;
    case 'ready':
      if (stage.errorKey)
        pane.appendChild(notice(stage.errorKey, { name: name(stage.characterId) }, 'alert'));
      if (info?.bank)
        appendGrids(pane, deps, stage.characterId, name(stage.characterId), info.bank, repaint);
      break;
  }
  pane.appendChild(footer(deps));
}

function notice(
  key: TranslationKey,
  values?: Record<string, string>,
  role?: 'status' | 'alert',
): HTMLElement {
  const p = document.createElement('p');
  p.className = 'bank-empty account-bank-notice';
  if (role) p.setAttribute('role', role);
  p.textContent = t(key, values);
  return p;
}

function failure(
  stage: Extract<AccountBankStage, { kind: 'failed' }>,
  name: string,
  deps: AccountBankDeps,
): HTMLElement {
  const box = document.createElement('div');
  box.className = 'account-bank-failure';
  box.appendChild(notice(stage.errorKey, { name }, 'alert'));
  if (stage.errorKey === 'hudChrome.bank.accountMembership') return box;
  box.appendChild(
    retryButton(() => {
      const world = deps.world();
      if (stage.characterId === null) request(world, true, true);
      else world.selectAccountBank(stage.characterId);
    }),
  );
  return box;
}

function retryButton(onClick: () => void): HTMLElement {
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn ui-btn account-bank-retry';
  retry.textContent = t('hudChrome.bank.accountRetry');
  retry.dataset.focusKey = 'account-retry';
  retry.addEventListener('click', onClick);
  return retry;
}

function appendCharacterTabs(
  root: HTMLElement,
  pane: HTMLElement,
  deps: AccountBankDeps,
  info: NonNullable<IWorld['accountBankInfo']>,
  repaint: () => void,
): void {
  pane.insertAdjacentHTML(
    'beforeend',
    tabStripHtml(
      tabStripModel({
        ariaLabel: t('hudChrome.bank.accountCharacters'),
        stripClass: 'bank-tabs ui-tabs account-bank-tabs',
        tabClass: 'account-bank-tab ui-tab',
        selectedClass: 'on is-on',
        selected: String(info.selectedCharacterId ?? info.characters[0].characterId),
        tabs: info.characters.map((character) => ({
          id: String(character.characterId),
          label: character.name,
        })),
      }),
    ),
  );
  wireTabStrip(pane, 'account-bank-tab', (id, focusFollow) => {
    deps.world().selectAccountBank(Number(id));
    repaint();
    if (focusFollow) findFocusKey(root, `account-character:${id}`)?.focus();
  });
  for (const tab of pane.querySelectorAll<HTMLElement>('.account-bank-tab'))
    tab.dataset.focusKey = `account-character:${tab.dataset.tab}`;
}

function appendGrids(
  pane: HTMLElement,
  deps: AccountBankDeps,
  characterId: number,
  name: string,
  bank: BankInfo,
  repaint: () => void,
): void {
  const section = (
    direction: 'deposit' | 'withdraw',
    slots: InvSlot[],
    title: string,
    showRoom: boolean,
  ) => {
    const box = document.createElement('section');
    box.className = `account-bank-section account-bank-${direction}`;
    const head = document.createElement('div');
    head.className = 'account-bank-section-head';
    const heading = document.createElement('h3');
    heading.textContent = title;
    head.appendChild(heading);
    const model = buildBankView({ ...bank, slots }, (id) => knownItemDef(ITEMS, id));
    if (model.kind === 'away') return;
    if (showRoom) {
      const meter = document.createElement('span');
      meter.className = 'account-bank-count';
      meter.textContent = t('hudChrome.bank.accountSlots', {
        used: formatCount(model.meter.used),
        total: formatCount(model.meter.total),
      });
      head.appendChild(meter);
    }
    box.appendChild(head);
    const hint = document.createElement('p');
    hint.className = 'account-bank-hint';
    hint.textContent = t(
      direction === 'withdraw'
        ? 'hudChrome.bank.accountWithdrawLead'
        : 'hudChrome.bank.accountDepositLead',
      { name },
    );
    box.appendChild(hint);
    // Only the other character's bank is searchable: the bags below are the
    // player's own, already searchable in the bags window.
    const searchable = direction === 'withdraw' && !model.empty;
    if (searchable) box.appendChild(searchBox(repaint));
    const query = searchable ? search.trim() : '';
    // slotIndex rides through the filter untouched: it is the exact
    // accountBankTransfer argument, so a filtered cell still moves its own stack.
    const visible = query
      ? filterBankSlots(
          model.slots,
          (id) => knownItemDef(ITEMS, id),
          { ...DEFAULT_BAG_FILTER, search: query },
          (slot) => bankSlotDisplayName(knownItemDef(ITEMS, slot.itemId), slot),
        )
      : model.slots;
    const grid = document.createElement('div');
    grid.className = 'bank-grid';
    if (query && visible.length === 0) grid.appendChild(notice('hudChrome.bags.noMatch'));
    if (model.empty) {
      grid.appendChild(
        notice(
          direction === 'withdraw'
            ? 'hudChrome.bank.accountBankEmpty'
            : 'hudChrome.bank.accountBagsEmpty',
        ),
      );
    }
    for (const slot of visible) {
      const source = slots[slot.slotIndex];
      const allowed = accountBankTransferAllowed(source, knownItemDef(ITEMS, source.itemId));
      const cell = buildPersonalBankItemCell(
        deps,
        slot,
        formatCount(slot.count),
        () => {
          if (!allowed) return;
          deps
            .world()
            .accountBankTransfer(
              characterId,
              direction,
              slot.slotIndex,
              source.count,
              structuredClone(source),
            );
          deps.onInventoryChanged();
        },
        repaint,
        {
          wholeStack: true,
          hintKey:
            direction === 'deposit'
              ? 'hudChrome.bank.accountDepositHint'
              : 'hudChrome.bank.accountWithdrawHint',
        },
      );
      (cell as HTMLButtonElement).disabled = !allowed;
      cell.dataset.focusKey = `account-${direction}:${slot.slotIndex}`;
      grid.appendChild(cell);
    }
    // Free squares make the selected bank's remaining room visible at a glance.
    // A narrowed view shows matches only (the personal bank's rule).
    for (let i = 0; showRoom && !model.empty && !query && i < model.emptyCells; i++) {
      const cell = document.createElement('div');
      cell.className = 'bank-item ui-socket ui-socket--bag empty';
      cell.setAttribute('aria-hidden', 'true');
      grid.appendChild(cell);
    }
    box.appendChild(grid);
    pane.appendChild(box);
  };
  section('withdraw', bank.slots, t('hudChrome.bank.accountBankTitle', { name }), true);
  section('deposit', deps.world().inventory, t('hudChrome.bank.accountBagsTitle'), false);
}

// One `.bag-search` input, the vault's shape: the class is load-bearing, since
// BankWindow.render captures and restores the caret for exactly that class across
// the full rebuild each keystroke asks for. The value is re-installed from the
// remembered query, never read back off the old node.
function searchBox(repaint: () => void): HTMLElement {
  const tools = document.createElement('div');
  tools.className = 'bag-tools account-bank-tools';
  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'bag-search ui-input account-bank-search';
  input.placeholder = t('hudChrome.bags.searchPlaceholder');
  input.setAttribute('aria-label', t('hudChrome.bank.searchAria'));
  input.autocomplete = 'off';
  input.value = search;
  input.addEventListener('input', () => {
    const changed = input.value.trim() !== search.trim();
    search = input.value;
    // Whitespace-only edits change nothing visible: skip the rebuild.
    if (changed) repaint();
  });
  tools.appendChild(input);
  return tools;
}

function footer(deps: AccountBankDeps): HTMLElement {
  const foot = document.createElement('div');
  foot.className = 'account-bank-footer';
  const note = document.createElement('p');
  note.className = 'account-bank-note';
  note.textContent = t('hudChrome.bank.accountBound');
  foot.appendChild(note);
  const claim = document.createElement('button');
  claim.type = 'button';
  claim.className = 'btn ui-btn account-bank-claim';
  claim.textContent = t('hudChrome.bank.accountArmour');
  claim.dataset.focusKey = 'account-armour';
  claim.addEventListener('click', () => deps.world().claimMembershipArmour());
  foot.appendChild(claim);
  return foot;
}
