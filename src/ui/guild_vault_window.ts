// The Materials view of the guild bank pane: the painter for the guild material
// vault, composed by GuildBankTab (guild_bank_window.ts), which owns the view
// strip and the pane lifecycle. The pure core (guild_vault_view.ts) decides rows,
// rights and the level line; this draws them in the personal Materials Vault's
// row family (.vault-row, vault_window.ts) and sends the withdraw and deposit-all
// commands. Nothing is bought here: the vault grows with the guild level.
//
// Cold-pane contract: rebuilt on real data changes only, no layout read, no
// repeating driver (the status line's timer is one-shot). Prompts carry the bank
// family classes, so the window's own teardown reaches them.
//
// Crafting never draws from this store, and the pane says so in plain text.

import { audio } from '../game/audio';
import { stackSizeOf } from '../sim/bags';
import { ITEMS } from '../sim/data';
import { isItemLocked } from '../sim/item_lock';
import { bagCornerMark, bagRimClasses } from './bag_corner_mark_view';
import { bagInstanceGlyphKind } from './bag_instance_glyph_view';
import { showQuantityPrompt } from './bank_quantity_prompt';
import { appendBankStatusLine, type BankStatusAnnouncementState } from './bank_status_line';
import { formatCount } from './count_format';
import { itemDisplayName } from './entity_i18n';
import { esc } from './esc';
import { FOCUS_KEY_ATTR, findFocusKey, restoreFirstEnabled } from './focus_restore';
import type { GuildBankTabDeps } from './guild_bank_window';
import {
  buildGuildVaultView,
  type GuildVaultLevelModel,
  type GuildVaultRowModel,
  type GuildVaultViewModel,
  guildDepositAllState,
  guildVaultRowIdentity,
} from './guild_vault_view';
import { type TranslationKey, t } from './i18n';
import { QUALITY_COLOR } from './icons';
import {
  cornerMarkHtml,
  INSTANCE_GLYPH_ARIA_KEYS,
  lockMarkHtml,
  UNKNOWN_INSTANCE_GLYPH_ARIA_KEYS,
} from './item_instance_glyph_mark';
import { knownItemDef } from './known_item';
import { lootQualityBadgeHtml } from './loot_quality_view';
import { guildVaultMaterialWithdrawSelection } from './material_source_storage_actions';
import {
  appendMaterialSourcesActionAfter,
  attachMaterialSourcesContextMenu,
  materialSourcesButtonShown,
  openMaterialSourcesForRow,
} from './material_sources_dialog';
import { materialSourcesForDisplay } from './material_sources_view';
import { svgIcon } from './ui_icons';
import { unknownItemIconHtml } from './unknown_item_icon';
import { filterVaultRows, vaultSearchTerm } from './vault_search';
import { vaultWithdrawFit, vaultWithdrawNotice } from './vault_view';

const QUALITY_DEFAULT_COLOR = 'var(--color-quality-default)';
const STATUS_MS = 4_000;
const DEPOSIT_ALL_DESC_ID = 'gvault-deposit-all-desc';

const rowFocusKey = (row: GuildVaultRowModel, role: 'row' | 'partial') =>
  `gvault:${role}:${row.key}`;

interface VaultStatus extends BankStatusAnnouncementState {
  key: TranslationKey;
  params?: Record<string, string>;
  at: number;
}

export class GuildVaultPane {
  private search = '';
  private status: VaultStatus | null = null;
  private statusTimer: number | null = null;

  constructor(private readonly deps: GuildBankTabDeps) {}

  model(): GuildVaultViewModel {
    const world = this.deps.world();
    return buildGuildVaultView(world.guildBankInfo, world.guildVaultInfo, (id) =>
      knownItemDef(ITEMS, id),
    );
  }

  reset(): void {
    this.search = '';
    this.clearStatus();
  }

  /** The view left the screen: a hidden status line must not repaint the window. */
  pauseStatusTimer(): void {
    if (this.statusTimer !== null) window.clearTimeout(this.statusTimer);
    this.statusTimer = null;
  }

  renderInto(el: HTMLElement, model: Exclude<GuildVaultViewModel, { kind: 'hidden' }>): void {
    el.appendChild(this.buildLevelLine(model.cap, model.level));
    this.appendNote(el, 'hudChrome.bank.guildVaultCraftNote');
    if (model.hasDormant) {
      const note = document.createElement('div');
      note.className = 'gbank-dormant-note';
      note.textContent = t('hudChrome.bank.guildDormantNote');
      el.appendChild(note);
    }
    this.appendStatus(el);
    if (model.rows.length > 0) el.appendChild(this.buildSearch());
    el.appendChild(this.buildList(model.rows));
    this.appendDepositAll(el);
  }

  /** The size line as visible TEXT (the mobile rule): what the guild level
   *  gives now and what the next level adds, or when the vault opens. */
  private buildLevelLine(cap: number, level: GuildVaultLevelModel): HTMLElement {
    const line = document.createElement('div');
    line.className = 'bank-capacity vault-cap-note gvault-level';
    const values = {
      level: formatCount(level.level),
      cap: formatCount(cap),
      next: level.nextCap === null ? '' : formatCount(level.nextCap),
      open: formatCount(level.openLevel),
    };
    line.textContent = !level.open
      ? t('hudChrome.bank.guildLevelClosed', values)
      : level.nextCap === null
        ? t('hudChrome.bank.guildVaultLevelMax', values)
        : t('hudChrome.bank.guildVaultLevelNext', values);
    return line;
  }

  private appendNote(el: HTMLElement, key: TranslationKey): void {
    const note = document.createElement('div');
    note.className = 'gbank-vault-note';
    note.textContent = t(key);
    el.appendChild(note);
  }

  private buildList(all: GuildVaultRowModel[]): HTMLElement {
    const scroll = document.createElement('div');
    scroll.className = 'bank-scroll';
    const rows = filterVaultRows(all, this.search, rowName);
    if (rows.length === 0) {
      const none = document.createElement('div');
      none.className = 'bank-empty';
      if (all.length > 0) none.setAttribute('role', 'status');
      none.textContent = t(
        all.length > 0
          ? 'hudChrome.bank.guildVaultSearchNoMatch'
          : 'hudChrome.bank.guildVaultEmpty',
      );
      scroll.appendChild(none);
      return scroll;
    }
    const list = document.createElement('div');
    list.className = 'vault-list';
    for (const row of rows) this.appendRow(list, row);
    scroll.appendChild(list);
    return scroll;
  }

  // `.bag-search` is load-bearing: BankWindow carries focus and caret across the
  // rebuild each keystroke asks for by exactly that class.
  private buildSearch(): HTMLElement {
    const tools = document.createElement('div');
    tools.className = 'bag-tools vault-tools';
    const input = document.createElement('input');
    input.type = 'search';
    input.className = 'bag-search ui-input vault-search';
    input.placeholder = t('hudChrome.bags.searchPlaceholder');
    input.setAttribute('aria-label', t('hudChrome.bank.vaultSearchAria'));
    input.autocomplete = 'off';
    input.value = this.search;
    input.addEventListener('input', () => {
      const changed = vaultSearchTerm(input.value) !== vaultSearchTerm(this.search);
      this.search = input.value;
      if (changed) this.deps.requestRender();
    });
    tools.appendChild(input);
    return tools;
  }

  private appendRow(list: HTMLElement, model: GuildVaultRowModel): void {
    const ordinal = list.childElementCount;
    const item = model.known ? knownItemDef(ITEMS, model.itemId) : undefined;
    const name = rowName(model);
    const count = formatCount(model.count);
    const used = formatCount(model.storedTotal);
    const total = formatCount(model.cap);
    const sources = materialSourcesForDisplay(model);
    const glyph = bagInstanceGlyphKind(model.instance, model.materialSources);
    const locked = isItemLocked(model.instance);
    const wrap = document.createElement('div');
    wrap.className = 'vault-row-wrap';
    const row = document.createElement('button');
    row.type = 'button';
    row.className =
      `vault-row ui-card${model.atCap ? ' at-cap' : ''}${model.dormant ? ' gbank-dormant' : ''}` +
      bagRimClasses(null, model.fine);
    row.dataset.itemId = model.itemId;
    row.setAttribute(FOCUS_KEY_ATTR, rowFocusKey(model, 'row'));
    row.style.setProperty(
      '--bank-slot-quality',
      QUALITY_COLOR[model.qualityKey] ?? QUALITY_DEFAULT_COLOR,
    );
    const stateId = `gvault-row-state-${ordinal}`;
    const glyphId = `gvault-row-glyph-${ordinal}`;
    row.setAttribute(
      'aria-label',
      model.dormant
        ? t('hudChrome.bank.guildDormantAria', { item: name, count })
        : model.canWithdraw
          ? t('hudChrome.bank.vaultRowWithdrawName', { item: name })
          : t('itemUi.bags.itemAria', { item: name, count }),
    );
    const glyphText = locked
      ? t('hudChrome.bags.itemAriaLocked', { item: name, count })
      : glyph
        ? t((model.known ? INSTANCE_GLYPH_ARIA_KEYS : UNKNOWN_INSTANCE_GLYPH_ARIA_KEYS)[glyph], {
            ...(model.known ? { item: name } : { id: model.itemId }),
            count,
          })
        : '';
    row.setAttribute('aria-describedby', glyphText ? `${stateId} ${glyphId}` : stateId);
    // Focusable, so its tooltip can be read, but announced as inert.
    if (!model.canWithdraw) row.setAttribute('aria-disabled', 'true');
    row.innerHTML =
      (item ? this.deps.itemIcon(item) : unknownItemIconHtml(model.itemId)) +
      lootQualityBadgeHtml(model.instance, { labelled: true }) +
      cornerMarkHtml(bagCornerMark(glyph, null, model.fine)) +
      lockMarkHtml(locked) +
      `<span class="vault-row-name">${esc(name)}</span>` +
      (model.dormant ? `<span class="gbank-vault-lock">${svgIcon('lock')}</span>` : '') +
      (model.showCount
        ? `<span class="vault-row-stack-count ui-chip">${esc(t('itemUi.bags.stackCount', { count }))}</span>`
        : '') +
      `<span class="vault-row-count">${esc(t('hudChrome.bank.capacity', { used, total }))}</span>` +
      `<span class="visually-hidden" id="${stateId}">${esc(t('hudChrome.bank.vaultRowAria', { item: name, count: used, cap: total }))}</span>` +
      (glyphText ? `<span class="visually-hidden" id="${glyphId}">${esc(glyphText)}</span>` : '');
    row.addEventListener('click', (ev) => {
      if (this.deps.consumePeek()) {
        this.deps.hideTooltip();
        return;
      }
      if (ev.shiftKey && model.partialMax !== null) this.showQuantity(model, model.partialMax);
      else this.withdraw(model);
    });
    this.deps.attachTooltip(row, () => {
      const body = item
        ? this.deps.itemTooltip(item, model.instance, sources)
        : `<div class="tt-title">${esc(model.itemId)}</div><div class="tt-sub">${esc(t('itemUi.bags.unknownItem'))}</div>`;
      const hints: TranslationKey[] = model.dormant
        ? ['hudChrome.bank.guildDormantHint']
        : !model.canWithdraw
          ? ['hudChrome.bank.guildNoWithdrawHint']
          : model.partialMax === null
            ? ['hudChrome.bank.withdrawHint']
            : ['hudChrome.bank.withdrawHint', 'hudChrome.bank.withdrawPartialHint'];
      return body + hints.map((key) => `<div class="tt-sub">${esc(t(key))}</div>`).join('');
    });
    const selection =
      model.canWithdraw && !model.dormant
        ? guildVaultMaterialWithdrawSelection(
            this.deps.world(),
            model.itemId,
            model.rowIndex,
            () => {
              this.deps.hideTooltip();
              this.deps.onInventoryChanged();
              this.deps.requestRender();
            },
          )
        : undefined;
    const openSources = this.deps.openMaterialSources;
    attachMaterialSourcesContextMenu(row, name, sources, openSources, selection);
    if (sources && materialSourcesButtonShown()) wrap.classList.add('material-source-item');
    wrap.appendChild(row);
    appendMaterialSourcesActionAfter(row, name, sources, openSources, selection);
    const partialMax = model.partialMax;
    if (partialMax !== null) {
      // Touch and keyboard get the Shift-click path as a visible sibling button.
      const partial = document.createElement('button');
      partial.type = 'button';
      partial.className = 'vault-row-partial ui-btn';
      partial.setAttribute(FOCUS_KEY_ATTR, rowFocusKey(model, 'partial'));
      partial.setAttribute(
        'aria-label',
        t('hudChrome.bank.withdrawQuantityAction', { item: name }),
      );
      partial.innerHTML = `<span class="vault-row-partial-label">${esc(t('hudChrome.bank.withdrawQuantityInput'))}</span>`;
      partial.addEventListener('click', () => {
        // Recorded gatherers: choosing a quantity means choosing whose units.
        if (sources && selection && openSources) {
          this.deps.hideTooltip();
          openMaterialSourcesForRow(openSources, name, sources, partial, selection);
        } else this.showQuantity(model, partialMax);
      });
      wrap.appendChild(partial);
    }
    list.appendChild(wrap);
  }

  /** Where this row sits NOW, or -1. Another member's withdrawal shifts every
   *  later index, and taking the wrong material is worse than doing nothing. */
  private liveIndex(model: GuildVaultRowModel): number {
    const rows = this.deps.world().guildVaultInfo?.rows ?? [];
    const identity = guildVaultRowIdentity(model);
    const same = rows[model.rowIndex];
    if (same && guildVaultRowIdentity(same) === identity) return model.rowIndex;
    const matches = rows.flatMap((row, i) => (guildVaultRowIdentity(row) === identity ? [i] : []));
    return matches.length === 1 ? matches[0] : -1;
  }

  private withdraw(model: GuildVaultRowModel): void {
    if (!model.canWithdraw) return;
    const index = this.liveIndex(model);
    if (index < 0) return;
    this.send(index, this.deps.world().guildVaultInfo?.rows[index]?.count ?? 0);
    this.deps.hideTooltip();
    this.deps.requestRender();
  }

  /** Ask for what the bags can hold. The sim refuses a withdrawal that does not
   *  fit WHOLE, and a full vault row is far more than a set of bags, so a plain
   *  click takes the part that fits and says so. Nothing fitting still sends:
   *  the sim answers with its own full-bags line. */
  private send(index: number, want: number): void {
    const world = this.deps.world();
    const row = world.guildVaultInfo?.rows[index];
    if (!row || want <= 0) return;
    const fit = vaultWithdrawFit(
      world.inventory,
      world.bags,
      row.itemId,
      want,
      row.instance,
      row.craftedRecipeId,
    );
    const notice = vaultWithdrawNotice(fit, want);
    if (notice.kind === 'short' && !world.player.dead) {
      this.setStatus('hudChrome.bank.vaultWithdrawShort', {
        fit: formatCount(fit),
        count: formatCount(want),
      });
      world.guildVaultWithdraw(index, fit);
    } else world.guildVaultWithdraw(index, want);
    audio.click();
    this.deps.onInventoryChanged();
  }

  private showQuantity(model: GuildVaultRowModel, maxCount: number): void {
    const step = stackSizeOf(knownItemDef(ITEMS, model.itemId));
    let index = -1;
    showQuantityPrompt(this.promptWiring(), {
      className: 'bank-quantity-prompt vault-quantity-prompt',
      step: {
        size: step,
        downAriaText: t('hudChrome.bank.quantityStepDownAria', { count: formatCount(step) }),
        upAriaText: t('hudChrome.bank.quantityStepUpAria', { count: formatCount(step) }),
        unitDownAriaText: t('hudChrome.bank.quantityStepDownAria', { count: formatCount(1) }),
        unitUpAriaText: t('hudChrome.bank.quantityStepUpAria', { count: formatCount(1) }),
      },
      titleText: t('hudChrome.bank.withdrawQuantityTitle', { item: rowName(model) }),
      inputAriaText: t('hudChrome.bank.withdrawQuantityInput'),
      confirmText: t('hudChrome.bank.withdrawQuantityConfirm'),
      cancelText: t('itemUi.vendor.sellQuantityCancel'),
      maxCount,
      resolveCount: (requested) => {
        index = this.liveIndex(model);
        const live = this.deps.world().guildVaultInfo?.rows[index]?.count ?? 0;
        return live > 0 ? Math.max(1, Math.min(maxCount, live, requested)) : null;
      },
      send: (count) => this.send(index, count),
      afterClose: () => {
        this.deps.requestRender();
        const root = this.deps.root();
        restoreFirstEnabled([
          findFocusKey(root, rowFocusKey(model, 'partial')),
          findFocusKey(root, rowFocusKey(model, 'row')),
          root.querySelector<HTMLElement>('[data-close]'),
        ]);
      },
    });
  }

  // One command, and the sim's own line says what moved and what stayed.
  private appendDepositAll(el: HTMLElement): void {
    const world = this.deps.world();
    const state = guildDepositAllState(world.guildBankInfo, world.guildVaultInfo, world.inventory);
    if (state === 'hidden') return;
    const row = document.createElement('div');
    row.className = 'bank-buy-row vault-footer';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bank-deposit-all ui-btn vault-deposit-all';
    btn.textContent = t('hudChrome.bank.vaultDepositAll');
    const tooltip = t('hudChrome.bank.guildVaultDepositAllTooltip');
    btn.title = tooltip;
    btn.setAttribute('aria-describedby', DEPOSIT_ALL_DESC_ID);
    btn.setAttribute(FOCUS_KEY_ATTR, 'gvault:deposit-all');
    btn.disabled = state === 'disabled';
    btn.addEventListener('click', () => {
      this.deps.world().guildBankDepositMaterials();
      audio.click();
      this.deps.onInventoryChanged();
    });
    const desc = document.createElement('span');
    desc.id = DEPOSIT_ALL_DESC_ID;
    desc.className = 'visually-hidden';
    desc.textContent = tooltip;
    row.append(btn, desc);
    el.appendChild(row);
  }

  private promptWiring() {
    return {
      installPromptDialog: (prompt: HTMLElement, opener: HTMLElement | null, close: () => void) =>
        this.deps.installPromptDialog(prompt, opener, close),
      dismissSiblings: () => this.deps.dismissPrompts(),
    };
  }

  private setStatus(key: TranslationKey, params?: Record<string, string>): void {
    this.status = { key, params, at: performance.now(), announcedText: null };
  }

  private clearStatus(): void {
    this.pauseStatusTimer();
    this.status = null;
  }

  private appendStatus(el: HTMLElement): void {
    const status = this.status;
    if (!status) return;
    const left = STATUS_MS - (performance.now() - status.at);
    if (left <= 0) {
      this.clearStatus();
      return;
    }
    appendBankStatusLine(el, status, {
      text: t(status.key, status.params),
      visibleClass: 'vault-status',
      liveDataAttribute: 'data-gvault-status-live',
      isCurrent: () => this.status === status,
    });
    this.pauseStatusTimer();
    this.statusTimer = window.setTimeout(() => {
      this.clearStatus();
      this.deps.requestRender();
    }, left);
  }
}

/** The name the row shows, and what its search matches: the localized display
 *  name, or the raw id of an item this bundle does not know. */
function rowName(row: Pick<GuildVaultRowModel, 'itemId' | 'known'>): string {
  const item = row.known ? knownItemDef(ITEMS, row.itemId) : undefined;
  return item ? itemDisplayName(item) : row.itemId;
}
