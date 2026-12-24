// Guild tab pane painter for the Bank window (#bank-window): renders the
// guild pooled bank (treasury, slot grid, gold deposit/withdraw,
// expansion purchase; for an UNOPENED bank the treasury plus the purse-paid
// open-the-bank row) from the structured GuildBankViewModel
// (guild_bank_view.ts). Every guild member sees the pane; a plain member's
// view is READ-ONLY (the model's access 'none'): gold buttons disabled, the
// officer action rows absent, slot clicks inert (inspect-only), and an
// always-visible note saying who can act. The pure core decides slot flags
// (dormant, unknown), capacity, action enablement and the buy panel; this thin
// consumer renders that and wires every action back through the
// IWorldGuildBank facet commands.
// It is composed by BankWindow (bank_window.ts), which owns the tab strip, the
// open/close lifecycle, the refresh signature, and the prompt-dialog chrome
// (injected here as installPromptDialog so the guild prompts share the exact
// WCAG wiring, #prompt-stack mount, and force-close teardown the personal
// prompts have; the shared '.bank-quantity-prompt' / '.bank-buy-prompt'
// classes keep them inside BANK_PROMPT_SELECTOR's reach).
//
// Cold-pane contract (the bank_window cold-bucket rules): no forced-reflow
// layout read (BankWindow owns the .bank-scroll offset capture) and no
// repeating driver. No raw hex: quality comes from the shared QUALITY_COLOR
// map with the --color-quality-default token fallback, exactly like the
// personal grid.
//
// DORMANT slots (the carried-forward Phase 3 QA line): a pipe-refused slot is
// unwithdrawable in BOTH directions and blocks guild disband (the documented
// v1 limitation), so it renders visibly distinct (dimmed + lock mark + text
// legend + its own aria wording), NEVER hidden. Its click still sends the
// withdraw so the sim's own localized refusal line round-trips through the
// facet; that same path covers a projected-lock copy the client cannot flag.

import { audio } from '../game/audio';
import { ITEMS } from '../sim/data';
import { isItemLocked } from '../sim/item_lock';
import type { GuildBankLogKind, IWorld } from '../world_api';
import { bagCornerMark, bagRimClasses } from './bag_corner_mark_view';
import { bagFineMark } from './bag_fine_mark_view';
import { bagInstanceGlyphKind } from './bag_instance_glyph_view';
import { showBuyConfirmPrompt } from './bank_buy_prompt';
import { showQuantityPrompt } from './bank_quantity_prompt';
import { BankSocketPurchaseController } from './bank_socket_purchase_controller';
import { appendBankStatusLine, type BankStatusAnnouncementState } from './bank_status_line';
import { formatCount } from './count_format';
import { itemDisplayName } from './entity_i18n';
import { esc } from './esc';
import { buildGuildBankLogView, guildBankLogSignature } from './guild_bank_log_view';
import { GuildBankLogPane } from './guild_bank_log_window';
import { buildGuildBankSocketRow } from './guild_bank_socket_row';
import {
  buildGuildBankView,
  clampGoldAmount,
  coinFieldsToCopper,
  type GuildBankAccess,
  type GuildBankBuySlotsModel,
  type GuildBankOpenModel,
  type GuildBankSlotModel,
  type GuildBankTreasuryModel,
  type GuildBankViewModel,
  guildBankGoldDepositMax,
  guildBankGoldWithdrawMax,
  guildBankSlotAction,
} from './guild_bank_view';
import { GuildVaultPane } from './guild_vault_window';
import { formatMoney, t } from './i18n';
import { QUALITY_COLOR } from './icons';
import { itemHistoryProvenanceFor } from './item_history_access_view';
import {
  appendItemHistoryActionAfter,
  attachItemHistoryContextMenu,
  closeItemHistoryDialogForOwner,
} from './item_history_dialog';
import { cornerMarkHtml, INSTANCE_GLYPH_ARIA_KEYS, lockMarkHtml } from './item_instance_glyph_mark';
import { knownItemDef } from './known_item';
import { guildMaterialWithdrawSelection } from './material_source_storage_actions';
import {
  appendMaterialSourcesActionAfter,
  attachMaterialSourcesContextMenu,
  type MaterialSourcesSelectionFactory,
} from './material_sources_dialog';
import { materialSourcesForDisplay } from './material_sources_view';
import type { PainterHostPresentation } from './painter_host';
import { tSim } from './sim_i18n';
import { StorageRungEchoLatch } from './storage_rung_echo_core';
import { focusActiveTab, wireTabStrip } from './tab_strip_painter';
import { tabStripHtml, tabStripModel } from './tab_strip_view';
import { svgIcon } from './ui_icons';
import { wornItemCellParts } from './worn_item_cell_view';

// The unranked quality fallback as a CSS custom property (mirrors bank_window's
// QUALITY_DEFAULT_COLOR; kept local so the pane stays independently importable).
const QUALITY_DEFAULT_COLOR = 'var(--color-quality-default)';

// The always-visible line saying why controls are off for this viewer's rank.
const ACCESS_NOTE_KEY = {
  some: 'hudChrome.bank.guildLimitedNote',
  none: 'hudChrome.bank.guildViewOnlyNote',
} as const;

/**
 * BankWindow-supplied glue. The icon/money/tooltip painters are the shared
 * PainterHostPresentation bag; on top ride the world reads/commands, the
 * peek-suppression, the sibling repaint nudge, and the prompt-dialog installer
 * (BankWindow's own, so guild prompts share its aria wiring and teardown).
 */
export interface GuildBankTabDeps extends PainterHostPresentation {
  /** The #bank-window root (for prompt focus landing; never hardcoded). */
  root(): HTMLElement;
  /** The live world (offline Sim or online ClientWorld mirror). */
  world(): IWorld;
  hideTooltip(): void;
  /** True when this click is the release of a long-press tooltip peek (the
   *  bank grid semantics: the release inspects, never withdraws). */
  consumePeek(): boolean;
  /** A guild op moved inventory or coin: repaint the bags companion. */
  onInventoryChanged(): void;
  /** BankWindow's WCAG prompt-dialog wiring (Tab cycle, Escape, inert root). */
  installPromptDialog(
    prompt: HTMLElement,
    opener: HTMLElement | null,
    close: () => void,
  ): { dismiss: () => void; dismissAndReturn: () => void };
  /** BankWindow's sibling-prompt teardown (dismissBankPrompts): every guild
   *  prompt opener calls it first so two prompts can never stack. */
  dismissPrompts(): void;
  /** Ask the owning window for a full repaint (after an op, mirroring the
   *  personal pane's post-op render()). */
  requestRender(): void;
}

/** The views inside the Guild pane: the bank itself, its material vault
 *  (guild_vault_window.ts), and its transaction history (the `log` id is the wire-era name and stays: it is a DOM/test hook,
 *  not player text). */
export type GuildBankPaneView = 'contents' | 'vault' | 'log';

/** The Guild pane's role=tabpanel element id. Exported so BankWindow can point
 *  the outer Guild tab's aria-controls at it: the pane holds a nested tab list,
 *  and without the tab/panel relationship that inner strip reads to assistive
 *  tech as a second, unrelated top-level tab list appearing for no reason. */
export const GUILD_PANEL_ID = 'bank-panel-guild';

/** The outer Guild TAB's element id: BankWindow stamps it through the shared
 *  strip's `buttonId` and the panel above names it in aria-labelledby.
 *  Exported and declared beside its partner so the pair cannot drift apart. */
export const GUILD_TAB_ID = 'bank-tab-guild';

export class GuildBankTab {
  // Which view of the Guild pane is showing. Owned here (not by BankWindow)
  // because the sub-strip, the log pane, and the on-demand fetch trigger are
  // all this pane's business; BankWindow reads it through the getters below for
  // its repaint gate and its scroll scoping.
  private view: GuildBankPaneView = 'contents';
  // The history's selected filter slice. Owned here beside the sub-view for
  // the same reason: the pane's read passes it to the world, and the world
  // drops its loaded pages the moment the kind it is read under changes.
  private logKind: GuildBankLogKind = 'all';
  // The history's search text, raw as typed (the core normalizes it). Owned
  // here so it survives the pane rebuild every keystroke causes and resets
  // with the sub-view on close.
  private logQuery = '';
  private readonly logPane = new GuildBankLogPane({
    itemDef: (id) => knownItemDef(ITEMS, id),
    selectFilter: (kind) => {
      if (this.logKind === kind) return;
      audio.click();
      this.logKind = kind;
      this.deps.requestRender();
    },
    loadOlder: () => {
      // The world decides whether there is a page to ask for; the repaint
      // flips the footer to its loading line when it sent one.
      this.deps.world().guildBankLogOlder();
      this.deps.requestRender();
    },
    setSearch: (query) => {
      if (this.logQuery === query) return;
      this.logQuery = query;
      this.deps.requestRender();
    },
  });
  private readonly purchaseEcho: StorageRungEchoLatch;
  // A stale confirmation result belongs to the purchase surface, not the
  // global HUD log: keep the localized key-shaped state beside that surface
  // so repaints/language switches preserve visible feedback without replaying
  // an already-heard announcement.
  private priceChangedStatus: BankStatusAnnouncementState | null = null;
  // The bag-socket unlock's consent/echo latch: the personal row's controller,
  // reused with the guild's own confirm wording and the guild mirror as its
  // snapshot. Its refusals arrive through onDefinitivePurchaseRefusal.
  private readonly socketPurchase: BankSocketPurchaseController;
  private readonly vaultPane: GuildVaultPane;

  constructor(private readonly deps: GuildBankTabDeps) {
    const timers = {
      schedule: (callback: () => void, delayMs: number) => window.setTimeout(callback, delayMs),
      cancel: (handle: number) => window.clearTimeout(handle),
    };
    this.vaultPane = new GuildVaultPane(deps);
    this.purchaseEcho = new StorageRungEchoLatch(timers, () => this.deps.requestRender());
    this.socketPurchase = new BankSocketPurchaseController({
      timers,
      current: () => {
        const info = this.deps.world().guildBankInfo;
        return info
          ? { socketsUnlocked: info.socketsUnlocked, nextSocketCost: info.nextSocketPrice }
          : null;
      },
      send: () => {
        this.deps.world().guildBankUnlockSocket();
        audio.coin();
      },
      repaint: () => this.deps.requestRender(),
      root: () => this.deps.root(),
      installPromptDialog: (prompt, opener, close) =>
        this.deps.installPromptDialog(prompt, opener, close),
      dismissSiblings: () => this.deps.dismissPrompts(),
      confirmText: (price) => t('hudChrome.bank.guildSocketUnlockConfirm', { price }),
    });
  }

  /** The active sub-view, for BankWindow's per-pane scroll scoping. */
  get activeView(): GuildBankPaneView {
    return this.view;
  }

  // The viewer's access at the LAST paint of this pane, or null before any
  // paint (and again after close). The one edge detector behind the read-only
  // note's announcement: a demotion mid-view must be VOICED (the surface
  // changed under the viewer), while a steady read-only pane repainting on
  // another member's op echo must not re-announce the same sentence, and every
  // repaint re-inserts the node, so a permanently-live region would.
  private prevAccess: GuildBankAccess | null = null;

  /** Reset to the bank contents. BankWindow calls this on close so a reopened
   *  bank never starts on the log (and never refetches it unasked); the
   *  read-only edge detector resets with it so a reopening never announces. */
  resetView(): void {
    // An Item history prompt opened from a guild cell is this pane's modal
    // child: it closes when the pane resets (the window closing, or the pane
    // vanishing under a kick), so it never floats over a pane that is gone.
    closeItemHistoryDialogForOwner(this.deps.root());
    this.view = 'contents';
    this.logKind = 'all';
    this.logQuery = '';
    this.prevAccess = null;
    this.priceChangedStatus = null;
    this.socketPurchase.clearStatus();
    this.vaultPane.reset();
  }

  /**
   * READ THE LOG AND, IF IT IS DUE, REQUEST IT, returning the repaint key; null
   * while the log view is CLOSED.
   *
   * The name says "request" because this is not a pure observation: reading
   * world.guildBankLog() is what SENDS the wire command, and a signature helper
   * that quietly sends is exactly the shape that hides a leak. The null arm is
   * therefore load-bearing, and so is the caller's own visibility gate
   * (BankWindow only calls this while the Guild tab is the ACTIVE tab and the
   * mirror is non-null): between them, an officer who is not looking at the log
   * never touches it, which is what keeps "fetch on demand" from becoming a
   * poll.
   */
  readAndRequestLog(): string | null {
    if (this.view !== 'log') return null;
    // The search text joins the key: it changes what the pane draws, and the
    // window's repaint gate compares this string rather than rendering it.
    return `${guildBankLogSignature(this.deps.world().guildBankLog(this.logKind))}|${this.logQuery}`;
  }

  /** Build the guild pane model from the live world. Exposed so BankWindow can
   *  branch on 'hidden' (tab fallback) without duplicating the core call. The
   *  purse rides in for the unopened pane's rung-0 (purse-paid) affordability
   *  marker; the opened pane ignores it (snapshot-only enablement). */
  model(): GuildBankViewModel {
    const world = this.deps.world();
    this.purchaseEcho.observe(world.guildBankInfo?.purchasedSlots);
    this.socketPurchase.observeRevision(world.guildBankInfo?.socketsUnlocked);
    // knownItemDef, never a raw ITEMS index: a prototype key ('constructor',
    // '__proto__') indexes to a truthy Function, which would send an unknown
    // server item id down the KNOWN arm below. The release's stale-client sweep
    // made every other bags/bank read go through this; the guild pane follows.
    return buildGuildBankView(world.guildBankInfo, (id) => knownItemDef(ITEMS, id), world.copper);
  }

  /** Release an in-flight rung or socket unlock when the authoritative command
   *  path refuses it. One routing target covers every latch
   *  (storage_rung_echo_core.ts GUILD_REFUSALS): releasing the one that was
   *  not in flight is a no-op, and a released latch only re-enables a button
   *  whose next click re-checks the live mirror. */
  onDefinitivePurchaseRefusal(): boolean {
    const rung = this.purchaseEcho.refuse();
    const socket = this.socketPurchase.refuse();
    const vault = this.vaultPane.refuse();
    return rung || socket || vault;
  }

  /** Append the guild pane sections (capacity, treasury, grid, buy row; for
   *  an UNOPENED bank: treasury plus the open-the-bank row) to the window
   *  root. BankWindow has already painted the title + tab strip and
   *  captured the .bank-scroll offset it restores after this returns; it hands
   *  the model it already built for the tab-visibility branch (one core call
   *  per paint, never two). */
  renderInto(root: HTMLElement, model: GuildBankViewModel): void {
    if (model.kind === 'hidden') return; // raced null: BankWindow falls back next paint
    // The ACCESS edge (full, some or none changed since the last paint):
    // the only paint whose access note carries live-region semantics.
    const announceAccess =
      model.access !== 'full' && this.prevAccess !== null && this.prevAccess !== model.access;
    this.prevAccess = model.access;
    // A REAL role=tabpanel, unlike the personal pane, which mounts flat. This
    // pane holds a nested tab list, and an inner tablist with no owning panel
    // reads to a screen reader as a second unrelated top-level strip that came
    // from nowhere. The wrapper is a transparent flex passthrough (see
    // .gbank-pane) so the window's column sizing is unchanged.
    const el = document.createElement('div');
    el.id = GUILD_PANEL_ID;
    el.className = 'gbank-pane';
    el.setAttribute('role', 'tabpanel');
    el.setAttribute('aria-labelledby', GUILD_TAB_ID);
    root.appendChild(el);
    // The Contents / Log sub-strip, INSIDE the panel. It renders for the
    // UNOPENED bank too: the treasury works from day one, so a bank nobody has
    // opened can already have gold movements and a charter fee worth reading.
    if (this.view === 'vault' && !this.deps.world().guildVaultInfo) this.view = 'contents';
    if (this.view !== 'vault') this.vaultPane.pauseStatusTimer();
    this.renderViewStrip(el);
    if (this.view === 'log') {
      // Reading the log is what REQUESTS it (cold data, no snapshot key), so
      // this call is the whole fetch trigger and it only happens here, on a
      // paint of the open log view.
      this.logPane.renderInto(
        el,
        buildGuildBankLogView(this.deps.world().guildBankLog(this.logKind), this.logKind, {
          query: this.logQuery,
          textOf: (row) => this.logPane.searchText(row),
        }),
      );
      return;
    }
    if (this.view === 'vault') {
      if (model.access !== 'full') {
        el.appendChild(this.buildNote(ACCESS_NOTE_KEY[model.access], announceAccess));
      }
      const vault = this.vaultPane.model();
      // Hidden here means the bank itself is unopened: the vault comes after it.
      if (vault.kind === 'hidden') {
        el.appendChild(this.buildNote('hudChrome.bank.guildUnopenedNote'));
      } else {
        // Upgrades are paid from the treasury, so its balance shows here too;
        // moving gold stays on Contents, which leaves a phone room for the list.
        el.appendChild(this.buildTreasuryBalance(model.treasury));
        this.vaultPane.renderInto(el, vault);
      }
      return;
    }
    this.appendPriceChangedStatus(el);
    if (model.kind === 'unopened') {
      // No rung bought yet: the treasury works from day one, the item store
      // does not exist until an officer opens it from their own purse. A
      // read-only viewer gets no open row (model.open is null): the read-only
      // note lands BEFORE the treasury so its disabled buttons are explained
      // before they are met, and a second line names the unopened state the
      // missing open row would otherwise have carried (without it the member
      // pane reads as empty or broken rather than not-yet-opened).
      if (model.access !== 'full') {
        el.appendChild(this.buildNote(ACCESS_NOTE_KEY[model.access], announceAccess));
      }
      this.appendTreasury(el, model.treasury);
      // The unopened note rides EVERY pane without an open row, not only the
      // read-only one: since phase 09 the core also models open null for an
      // editing officer whose snapshot quotes no price (unreachable off a real
      // sim, but the pane must never read as empty rather than not-yet-opened).
      if (!model.open) {
        el.appendChild(this.buildNote('hudChrome.bank.guildUnopenedNote'));
      }
      if (model.open) el.appendChild(this.buildOpenRow(model.open));
      return;
    }
    const capacity = document.createElement('div');
    capacity.className = 'bank-capacity';
    const used = this.fmt(model.capacity.used);
    const total = this.fmt(model.capacity.total);
    capacity.textContent = t('hudChrome.bank.capacity', { used, total });
    capacity.setAttribute('aria-label', t('hudChrome.bank.guildCapacityAria', { used, total }));
    el.appendChild(capacity);
    const pools = model.capacity.pools;
    if (pools) {
      // A socketed materials bag splits the budget: say both pools in words
      // (the personal meter's tooltip lines, reused), so a refused deposit
      // with room left on the total line explains itself.
      const split = document.createElement('div');
      split.className = 'gbank-capacity-pools';
      const general = document.createElement('span');
      general.textContent = t('hudChrome.bank.meterPoolGeneral', {
        used: this.fmt(pools.generalUsed),
        total: this.fmt(pools.generalTotal),
      });
      const materials = document.createElement('span');
      materials.textContent = t('hudChrome.bank.meterPoolMaterials', {
        used: this.fmt(pools.materialsUsed),
        total: this.fmt(pools.materialsTotal),
      });
      split.append(general, materials);
      el.appendChild(split);
    }
    // The read-only note lands BEFORE the treasury row (assistive tech should
    // meet the explanation before the disabled controls it explains).
    if (model.access !== 'full') {
      el.appendChild(this.buildNote(ACCESS_NOTE_KEY[model.access], announceAccess));
    }
    this.appendTreasury(el, model.treasury);
    el.appendChild(
      buildGuildBankSocketRow(model.sockets, {
        world: () => this.deps.world(),
        hideTooltip: () => this.deps.hideTooltip(),
        consumePeek: () => this.deps.consumePeek(),
        onInventoryChanged: () => this.deps.onInventoryChanged(),
        itemIcon: (item, quality) => this.deps.itemIcon(item, quality),
        itemTooltip: (item, instance, sources) => this.deps.itemTooltip(item, instance, sources),
        attachTooltip: (target, html, isSpell) => this.deps.attachTooltip(target, html, isSpell),
        moneyHtml: (copper) => this.deps.moneyHtml(copper),
        purchase: this.socketPurchase,
      }),
    );
    this.socketPurchase.appendStatus(el);
    if (model.hasDormant) {
      // The dormant legend is always-visible TEXT (never tooltip-only, the
      // mobile rule): these slots cannot leave and block disbanding the guild.
      const note = document.createElement('div');
      note.className = 'gbank-dormant-note';
      note.textContent = t('hudChrome.bank.guildDormantNote');
      el.appendChild(note);
    }
    const scroll = document.createElement('div');
    scroll.className = 'bank-scroll';
    const grid = document.createElement('div');
    grid.className = 'bank-grid';
    this.fillGrid(grid, model);
    scroll.appendChild(grid);
    el.appendChild(scroll);
    // No expansion footer without the withdraw-gold right (model.buy is null):
    // the note above already says the rank is limited.
    if (model.buy) el.appendChild(this.buildBuyRow(model.buy));
  }

  // The read-only legends: always-visible TEXT (never tooltip-only, the
  // mobile rule; the dormant note's precedent), so a member is told up front
  // why every mutating affordance is missing instead of discovering dead
  // buttons. Its OWN class (not a second `gbank-dormant-note`), so the
  // dormant-legend selector stays unambiguous in tests and styling.
  // `live` is true ONLY on the access-edge paint (see prevAccess): that
  // one insert carries role=status + polite aria-live so the mid-view rank
  // change is voiced (the gold prompt errorLine precedent), while steady
  // read-only repaints stay silent divs and never re-announce.
  private buildNote(
    key:
      | (typeof ACCESS_NOTE_KEY)[keyof typeof ACCESS_NOTE_KEY]
      | 'hudChrome.bank.guildUnopenedNote',
    live = false,
  ) {
    const note = document.createElement('div');
    note.className = 'gbank-readonly-note';
    if (live) {
      note.setAttribute('role', 'status');
      note.setAttribute('aria-live', 'polite');
    }
    note.textContent = t(key);
    return note;
  }

  /** Paint stale-offer feedback immediately, then publish it into an empty
   * mounted live region. The status identity plus connectivity guard prevents
   * an intervening repaint from speaking through a detached node. */
  private appendPriceChangedStatus(parent: HTMLElement): void {
    const status = this.priceChangedStatus;
    if (!status) return;
    const text = t('hudChrome.bank.priceChanged');
    appendBankStatusLine(parent, status, {
      text,
      visibleClass: 'gbank-purchase-status',
      liveDataAttribute: 'data-gbank-purchase-live',
      isCurrent: () => this.priceChangedStatus === status,
    });
  }

  // The Contents / Log sub-strip: the shared WAI-ARIA tab strip core, the same
  // building block BankWindow's Personal/Guild strip uses. Its own aria-label,
  // because a nested tablist that borrowed the outer one's name would announce
  // two identically-named tab lists. No panelId (the sections mount directly on
  // the window root, the bank strip's precedent).
  private renderViewStrip(el: HTMLElement): void {
    el.insertAdjacentHTML(
      'beforeend',
      tabStripHtml(
        tabStripModel({
          ariaLabel: t('hudChrome.bank.guildViewsAria'),
          stripClass: 'bank-tabs ui-tabs gbank-view-tabs',
          tabClass: 'gbank-view-tab ui-tab',
          selectedClass: 'on is-on',
          tabs: [
            { id: 'contents', label: t('hudChrome.bank.guildContentsTab') },
            ...(this.deps.world().guildVaultInfo
              ? [{ id: 'vault', label: t('hudChrome.bank.guildVaultTab') }]
              : []),
            { id: 'log', label: t('hudChrome.bank.guildHistoryTab') },
          ],
          selected: this.view,
        }),
      ),
    );
    wireTabStrip(el, 'gbank-view-tab', (id, focusFollow) => {
      if (id !== 'contents' && id !== 'vault' && id !== 'log') return;
      if (this.view !== id) audio.click();
      this.view = id;
      this.deps.requestRender();
      if (focusFollow) focusActiveTab(this.deps.root(), 'gbank-view-tab', 'on');
    });
  }

  private fmt(n: number): string {
    return formatCount(n);
  }

  /** The treasury row, preceded by a line for each gold move the viewer's rank
   *  rules out (met before the disabled button it explains). */
  private appendTreasury(el: HTMLElement, treasury: GuildBankTreasuryModel): void {
    for (const move of treasury.rankBlocked) {
      const note = document.createElement('div');
      note.className = 'gbank-gold-note';
      note.textContent = t(
        move === 'deposit'
          ? 'hudChrome.bank.guildNoDepositGold'
          : 'hudChrome.bank.guildNoWithdrawGold',
      );
      el.appendChild(note);
    }
    el.appendChild(this.buildTreasuryRow(treasury));
  }

  // The label and coin readout every treasury row opens with.
  private buildTreasuryBalance(treasury: GuildBankTreasuryModel): HTMLElement {
    const row = document.createElement('div');
    row.className = 'gbank-treasury';
    const label = document.createElement('span');
    label.className = 'gbank-treasury-label';
    label.textContent = t('hudChrome.bank.guildTreasury');
    const amount = document.createElement('span');
    amount.className = 'gbank-treasury-amount';
    amount.innerHTML = this.deps.moneyHtml(treasury.copper);
    row.append(label, amount);
    return row;
  }

  // The treasury header row: label + coin readout + the two gold actions.
  // Shared by the opened AND unopened panes (gold ops work from day one).
  // Enablement comes from the pure model (snapshot state only, never the live
  // purse, so the window's purse-free refresh signature stays honest; the
  // unopened pane's OPEN row is the one purse-read exception, see buildOpenRow).
  private buildTreasuryRow(treasury: GuildBankTreasuryModel): HTMLElement {
    const row = this.buildTreasuryBalance(treasury);
    const actions = document.createElement('div');
    actions.className = 'gbank-treasury-actions';
    const deposit = document.createElement('button');
    deposit.type = 'button';
    deposit.className = 'gbank-gold-btn ui-btn';
    deposit.textContent = t('hudChrome.bank.guildDepositGold');
    deposit.disabled = !treasury.canDepositGold;
    deposit.addEventListener('click', () => this.showGoldPrompt('deposit', treasury.copper));
    const withdraw = document.createElement('button');
    withdraw.type = 'button';
    withdraw.className = 'gbank-gold-btn ui-btn';
    withdraw.textContent = t('hudChrome.bank.guildWithdrawGold');
    withdraw.disabled = !treasury.canWithdrawGold;
    withdraw.addEventListener('click', () => this.showGoldPrompt('withdraw', treasury.copper));
    actions.append(deposit, withdraw);
    row.append(actions);
    return row;
  }

  // The UNOPENED pane's one action row: "Open the guild bank" at rung 0's
  // table price, paid from the CLICKING OFFICER'S OWN PURSE (never the
  // treasury). Mirrors the expansion row's contract: never disabled on
  // affordability (the sim refuses with its own localized 'Not enough
  // money.'), an unaffordable price carries a visible text marker on top of
  // the styling class, and the always-visible note says whose money it is.
  private buildOpenRow(open: GuildBankOpenModel): HTMLElement {
    const row = document.createElement('div');
    // `.gbank-open-row` is a structural marker (no CSS rule of its own; the
    // shared bank-buy-row classes carry the styling): it distinguishes the
    // open row in tests and DOM tooling.
    row.className = 'bank-buy-row gbank-buy-row gbank-open-row';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `bank-buy-btn ui-btn ui-btn--gold${open.affordable ? '' : ' gbank-buy-short'}`;
    const short = open.affordable
      ? ''
      : `<span class="gbank-buy-short-label">${esc(t('hudChrome.bank.guildPurseShort'))}</span>`;
    btn.innerHTML =
      `<span class="bank-buy-label">${esc(t('hudChrome.bank.guildOpenBank'))}</span>` +
      this.deps.moneyHtml(open.price) +
      short;
    this.markPurchaseBusy(btn);
    btn.addEventListener('click', () => this.showOpenBankPrompt(open));
    row.appendChild(btn);
    const note = document.createElement('div');
    note.className = 'gbank-buy-note';
    note.textContent = t('hudChrome.bank.guildOpenNote');
    row.appendChild(note);
    return row;
  }

  // The open-the-bank confirm: same chrome as the expansion confirm; the wire
  // token is the same guildBankBuySlots (the sim decides the next rung and
  // charges the PURSE for rung 0; the price is never client-supplied).
  // `.gbank-open-prompt` is a structural marker (no CSS rule of its own; the
  // shared bank-buy-prompt classes carry the styling): it distinguishes the
  // open confirm in tests and DOM tooling.
  private showOpenBankPrompt(open: GuildBankOpenModel): void {
    this.showGuildBuyConfirm({
      className: 'gbank-open-prompt',
      text: t('hudChrome.bank.guildOpenConfirm', { price: formatMoney(open.price) }),
      confirmLabel: t('hudChrome.bank.guildOpenAccept'),
      offer: open,
    });
  }

  // The guild-flavoured wrapper over the FAMILY builder (bank_buy_prompt.ts,
  // where the fold-in the older version of this comment promised has landed:
  // the personal, guild, and vault confirms all mount through that one leaf
  // now). This wrapper owns only the guild marker class and the confirm side
  // effects. Both callers send the same guildBankBuySlots token; the sim
  // decides the rung and the payer.
  private showGuildBuyConfirm(opts: {
    className?: string;
    text: string;
    confirmLabel: string;
    offer: { purchasedSlots: number; blockSlots: number; price: number };
  }): void {
    if (this.purchaseEcho.pending) return;
    showBuyConfirmPrompt(
      {
        installPromptDialog: (prompt, opener, close) =>
          this.deps.installPromptDialog(prompt, opener, close),
        dismissSiblings: () => this.deps.dismissPrompts(),
      },
      {
        className: ['gbank-buy-prompt', opts.className].filter(Boolean).join(' '),
        text: opts.text,
        confirmLabel: opts.confirmLabel,
        cancelLabel: t('itemUi.vendor.sellQuantityCancel'),
        onConfirm: (dismiss) => {
          const world = this.deps.world();
          const info = world.guildBankInfo;
          if (
            !info ||
            info.purchasedSlots !== opts.offer.purchasedSlots ||
            info.nextExpansionPrice !== opts.offer.price ||
            !this.purchaseEcho.arm(
              opts.offer.purchasedSlots,
              opts.offer.purchasedSlots + opts.offer.blockSlots,
            )
          ) {
            this.priceChangedStatus = { announcedText: null };
            dismiss();
            this.deps.requestRender();
            this.focusPurchaseOffer();
            return;
          }
          this.priceChangedStatus = null;
          world.guildBankBuySlots();
          audio.coin();
          dismiss();
          this.deps.requestRender();
          this.focusClose();
        },
      },
    );
  }

  private fillGrid(grid: HTMLElement, model: GuildBankViewModel & { kind: 'guild' }): void {
    if (model.empty) {
      grid.innerHTML = `<div class="bank-empty">${esc(t('hudChrome.bank.guildEmpty'))}</div>`;
      return;
    }
    // NO filter/sort layer and NO unknown-id drop: every slot renders at its
    // wire index, dormant ones visibly distinct (the carried-forward line).
    for (const slot of model.slots) {
      // The exact-source withdraw session (absent when the rank may not take it
      // out and on a dormant slot, where no withdraw exists) rides both doors into the
      // dialog: desktop right-click and the touch-only Sources button.
      const withdrawSelection =
        !slot.canWithdraw || slot.dormant
          ? undefined
          : guildMaterialWithdrawSelection(this.deps.world(), slot.itemId, slot.slotIndex, () => {
              this.deps.hideTooltip();
              this.deps.onInventoryChanged();
              this.deps.requestRender();
            });
      const cell = this.buildCell(slot, withdrawSelection);
      const item = knownItemDef(ITEMS, slot.itemId);
      const itemName = item ? itemDisplayName(item) : slot.itemId;
      grid.appendChild(cell);
      // Any member, read-only or not, may open a tracked copy's history: the
      // guild's pooled copy is someone else's hand, so it reads the public
      // projection (item_history_access_view.ts). A dormant slot already
      // degraded to publicInstanceView carries no record and offers nothing.
      const history = itemHistoryProvenanceFor(slot.instance, 'other');
      attachItemHistoryContextMenu(cell, itemName, history);
      appendItemHistoryActionAfter(cell, itemName, history, 'gridCell');
      appendMaterialSourcesActionAfter(
        cell,
        itemName,
        materialSourcesForDisplay(slot),
        this.deps.openMaterialSources,
        withdrawSelection,
      );
    }
    for (let i = 0; i < model.emptyCells; i++) {
      const cell = document.createElement('div');
      cell.className = 'bank-item ui-socket ui-socket--bag empty';
      cell.setAttribute('aria-hidden', 'true');
      grid.appendChild(cell);
    }
  }

  private buildCell(
    slot: GuildBankSlotModel,
    withdrawSelection: MaterialSourcesSelectionFactory,
  ): HTMLElement {
    const item = knownItemDef(ITEMS, slot.itemId);
    const cell = document.createElement('button');
    cell.type = 'button';
    // Focus keys are BankWindow's business: annotateGuildFocusKeys stamps every
    // guild control after renderInto returns, keeping the shared focus-key
    // namespace inside the one module that imports focus_restore (the guard in
    // tests/focus_restore.test.ts pins that single-reader rule).
    const dormantClass = slot.dormant ? ' gbank-dormant' : '';
    // The cell authority (worn_item_cell_view.ts): no promoted copy reaches
    // this grid today (bound copies are refused at the anonymous pipe), but
    // the cell describes its copy the same way every other grid does.
    const parts = item ? wornItemCellParts(item, slot.instance) : null;
    const itemName = parts ? parts.name : t('hudChrome.bank.guildUnknownItem');
    const displayedSources = materialSourcesForDisplay(slot);
    const count = this.fmt(slot.count);
    // Corner marks share the bags/personal-bank helpers and priority core
    // (bag_corner_mark_view.ts) so a guild-banked masterwork or fine stack
    // keeps its seal. Dormant lock mark sits top-right; corner marks sit
    // top-left, so both can coexist without colliding. Quest items cannot
    // enter the guild bank, so the quest arm is always null. The unknown-id
    // arm below shares this mint: a stale or removed id is never in the local
    // grade table, so fineMark is false there and only the glyph can paint.
    const glyphKind = bagInstanceGlyphKind(slot.instance, slot.materialSources);
    const fineMark = bagFineMark(slot.itemId);
    const cornerMark = bagCornerMark(glyphKind, null, fineMark);
    const instanceMark = cornerMarkHtml(cornerMark);
    // Player item lock (issue 3042): its own bottom-left badge, distinct from
    // the guild bank's UNRELATED top-right dormant-slot lock mark below (a
    // guild-permission fact, not a per-copy owner choice). All-surfaces family
    // (item_instance_glyph_mark.ts): a locked copy keeps this mark visible
    // after deposit like every other bank/guild-bank instance mark.
    const locked = isItemLocked(slot.instance);
    const lockSeal = lockMarkHtml(locked);
    if (slot.known && item) {
      cell.className = `bank-item ui-socket ui-socket--bag q-${slot.qualityKey}${bagRimClasses(null, fineMark)}${dormantClass}`;
      const qColor = QUALITY_COLOR[slot.qualityKey] ?? QUALITY_DEFAULT_COLOR;
      cell.style.setProperty('--bank-slot-quality', qColor);
      const mark = slot.dormant ? `<span class="gbank-dormant-mark">${svgIcon('lock')}</span>` : '';
      cell.innerHTML = `${this.deps.itemIcon(item, parts?.quality)}${parts?.qualityBadge ?? ''}${instanceMark}${lockSeal}<span class="bank-count">${
        slot.showCount ? esc(t('itemUi.bags.stackCount', { count })) : ''
      }</span>${mark}`;
      this.deps.attachTooltip(cell, () => {
        // A viewer whose rank may not take this out is told so: the click is
        // inert for them, and a withdraw hint would lie.
        // The dormant hint stays (it explains the lock mark, an item fact).
        const hint = slot.dormant
          ? `<div class="tt-sub">${esc(t('hudChrome.bank.guildDormantHint'))}</div>`
          : !slot.canWithdraw
            ? `<div class="tt-sub">${esc(t('hudChrome.bank.guildNoWithdrawHint'))}</div>`
            : `<div class="tt-sub">${esc(t('hudChrome.bank.withdrawHint'))}</div>${
                slot.showCount && !slot.instance
                  ? `<div class="tt-sub">${esc(t('hudChrome.bank.withdrawPartialHint'))}</div>`
                  : ''
              }`;
        return `${this.deps.itemTooltip(item, slot.instance, displayedSources)}${hint}`;
      });
    } else {
      // Unknown id (a removed def): a recoverable dormant-shaped cell. The sim
      // ALLOWS withdrawing it (the recovery path), so it stays actionable; the
      // raw id is the only name that exists for it. The rim call mirrors the
      // known arm so the two halves of the fine mark can never split across
      // the branch: fineMark is false for any id outside the local grade
      // table, so this is a no-op today, but if the grade table ever carried
      // an id this branch sees, the seal minted above and the rim would still
      // arrive together.
      cell.className = `bank-item ui-socket ui-socket--bag gbank-unknown${bagRimClasses(null, fineMark)}${dormantClass}`;
      cell.innerHTML = `<span class="gbank-unknown-label">${esc(
        t('hudChrome.bank.guildUnknownItem'),
      )}</span>${instanceMark}${lockSeal}<span class="bank-count">${
        slot.showCount ? esc(t('itemUi.bags.stackCount', { count })) : ''
      }</span>`;
      this.deps.attachTooltip(cell, () => {
        const hint = slot.dormant
          ? t('hudChrome.bank.guildDormantHint')
          : t(
              slot.canWithdraw
                ? 'hudChrome.bank.withdrawHint'
                : 'hudChrome.bank.guildNoWithdrawHint',
            );
        return `<div class="tt-title">${esc(t('hudChrome.bank.guildUnknownItem'))}</div><div class="tt-sub">${esc(slot.itemId)}</div><div class="tt-sub">${esc(hint)}</div>`;
      });
    }
    attachMaterialSourcesContextMenu(
      cell,
      itemName,
      displayedSources,
      this.deps.openMaterialSources,
      withdrawSelection,
    );
    // Dormant wording outranks every other announcement (the guild-permission
    // lock is the action fact); the player item lock (issue 3042) outranks
    // the per-copy glyph next, since "this copy is protected" is the most
    // actionable owner fact; otherwise a masterwork / signed / enchanted copy
    // announces itself. The guild pane keeps the KNOWN key family even for an
    // unknown id: itemName is already the localized unknown-item label here
    // (the label carries the unknown fact, the raw id lives in the tooltip),
    // where the personal bank announces the raw id via the UNKNOWN_ siblings
    // instead. Deliberate; the guild marker suite pins the exact strings.
    cell.setAttribute(
      'aria-label',
      slot.dormant
        ? t('hudChrome.bank.guildDormantAria', { item: itemName, count })
        : t(
            locked
              ? 'hudChrome.bags.itemAriaLocked'
              : glyphKind
                ? INSTANCE_GLYPH_ARIA_KEYS[glyphKind]
                : 'itemUi.bags.itemAria',
            {
              item: parts?.ariaName ?? itemName,
              count,
            },
          ),
    );
    // A cell the viewer may not empty stays FOCUSABLE (the tooltip inspection is the point)
    // but must not announce as actionable: its click is inert by design, and
    // a control that promises action and does nothing is worse than one that
    // says it is disabled (the treasury buttons' disabled precedent).
    if (!slot.canWithdraw) cell.setAttribute('aria-disabled', 'true');
    cell.addEventListener('click', (ev) => {
      if (this.deps.consumePeek()) {
        this.deps.hideTooltip();
        return;
      }
      this.onSlotClick(slot, ev.shiftKey);
    });
    return cell;
  }

  // Plain click withdraws the whole stack (a dormant slot round-trips to the
  // sim's localized refusal); shift-click on a splittable non-dormant stack
  // opens the quantity prompt; a read-only viewer's click does nothing (the
  // pure core answers 'none'). The pure guildBankSlotAction decides which.
  private onSlotClick(slot: GuildBankSlotModel, shift: boolean): void {
    const live = this.deps.world().guildBankInfo?.slots[slot.slotIndex];
    // Identity guard, the prompt-submit rule applied to the PLAIN click too: in
    // a multi-officer book another officer's op can shift indices a tick before
    // this click sends, and withdrawing the WRONG item is worse than a no-op
    // (the next repaint shows the moved grid).
    if (live && live.itemId !== slot.itemId) return;
    const action = guildBankSlotAction(live, slot.slotIndex, shift, slot.dormant, slot.canWithdraw);
    if (action.kind === 'withdraw') {
      this.deps.world().guildBankWithdraw(action.slotIndex);
      audio.click();
      this.deps.hideTooltip();
      // The item may just have moved into the bags; repaint the companion (the
      // personal-pane idiom; a refused dormant withdraw repaints harmlessly).
      this.deps.onInventoryChanged();
      this.deps.requestRender();
    } else if (action.kind === 'withdrawPartial') {
      this.showWithdrawQuantityPrompt(action.slotIndex, action.max);
    }
  }

  // The split-stack withdraw prompt: the shared builder owns the chrome
  // (bank_quantity_prompt.ts); this owns the guild closures: the stale-index
  // identity guard and the guildBankWithdraw send.
  private showWithdrawQuantityPrompt(slotIndex: number, maxCount: number): void {
    const slot = this.deps.world().guildBankInfo?.slots[slotIndex];
    if (!slot) return;
    const item = knownItemDef(ITEMS, slot.itemId);
    const itemName = item ? itemDisplayName(item) : slot.itemId;
    showQuantityPrompt(
      {
        installPromptDialog: (prompt, opener, close) =>
          this.deps.installPromptDialog(prompt, opener, close),
        dismissSiblings: () => this.deps.dismissPrompts(),
      },
      {
        className: 'bank-quantity-prompt gbank-quantity-prompt',
        titleText: t('hudChrome.bank.withdrawQuantityTitle', { item: itemName }),
        inputAriaText: t('hudChrome.bank.withdrawQuantityInput'),
        confirmText: t('hudChrome.bank.withdrawQuantityConfirm'),
        cancelText: t('itemUi.vendor.sellQuantityCancel'),
        maxCount,
        resolveCount: (requested) => {
          // Re-resolve the live slot; refuse on a mismatch (withdrawing the
          // wrong item is worse than dismissing). Clamp to the live stack.
          const live = this.deps.world().guildBankInfo?.slots[slotIndex];
          if (!live || live.itemId !== slot.itemId) return null;
          return Math.max(1, Math.min(maxCount, live.count, requested));
        },
        send: (count) => {
          this.deps.world().guildBankWithdraw(slotIndex, count);
          audio.click();
          this.deps.onInventoryChanged();
        },
        afterClose: (sent) => {
          if (sent) this.deps.requestRender();
          this.focusClose();
        },
      },
    );
  }

  // The gold deposit/withdraw prompt: the mailbox coin-row idiom (three
  // gold/silver/copper fields) inside the bank prompt chrome. Bounds resolve
  // HERE from the live purse + treasury (never at render time, so the window's
  // refresh signature stays purse-free). DEPOSIT refuses rather than clamps
  // (the sim's refuse-and-keep semantics: an over-purse entry must never
  // silently drain the whole purse), voicing the exact matching sim line in an
  // inline status line; WITHDRAW clamps to the treasury BY DESIGN, documented:
  // the treasury readout is on screen in the same window, so the clamp target
  // is visible, and the carry-cap bound is integer-safe headroom no real purse
  // reaches. An all-zero submit cancels silently (nothing was asked).
  private showGoldPrompt(direction: 'deposit' | 'withdraw', treasuryCopper: number): void {
    this.deps.dismissPrompts();
    const opener = document.activeElement as HTMLElement | null;
    const stack = document.getElementById('prompt-stack');
    if (!stack) return;
    const purse = this.deps.world().copper;
    const max =
      direction === 'deposit'
        ? guildBankGoldDepositMax(purse, treasuryCopper)
        : guildBankGoldWithdrawMax(purse, treasuryCopper);
    const prompt = document.createElement('div');
    prompt.className = 'prompt panel ui-window bank-quantity-prompt gbank-gold-prompt';
    const title =
      direction === 'deposit'
        ? t('hudChrome.bank.guildDepositGoldTitle')
        : t('hudChrome.bank.guildWithdrawGoldTitle');
    const available =
      direction === 'deposit'
        ? t('hudChrome.bank.guildGoldAvailable', { amount: formatMoney(purse) })
        : t('hudChrome.bank.guildGoldAvailable', { amount: formatMoney(treasuryCopper) });
    prompt.innerHTML =
      `<div class="prompt-text">${esc(title)}</div>` +
      `<div class="gbank-gold-available">${esc(available)}</div>`;
    const coinRow = document.createElement('div');
    coinRow.className = 'gbank-coin-row';
    const mkCoin = (cls: 'g' | 's' | 'c', ariaText: string, capped: boolean): HTMLInputElement => {
      const input = document.createElement('input');
      input.className = 'coininput ui-input';
      input.type = 'number';
      input.min = '0';
      if (capped) input.max = '99';
      input.value = '0';
      input.setAttribute('aria-label', ariaText);
      // Select-on-focus so typing replaces the seeded 0 (the mailbox idiom).
      input.addEventListener('focus', () => {
        input.select();
        input.addEventListener('mouseup', (e) => e.preventDefault(), { once: true });
      });
      const coin = document.createElement('span');
      coin.className = `coin ${cls}`;
      coin.setAttribute('aria-hidden', 'true');
      coinRow.append(input, coin);
      return input;
    };
    const gold = mkCoin('g', t('itemUi.money.gold'), false);
    const silver = mkCoin('s', t('itemUi.money.silver'), true);
    const copper = mkCoin('c', t('itemUi.money.copper'), true);
    prompt.appendChild(coinRow);
    // The inline refusal line (polite live region): a refused submit keeps the
    // prompt open and says WHY, never a silent dismiss (the seam review line).
    // Announce via clear-then-append of a fresh child node so a REPEATED
    // identical refusal is a DOM change AT re-announces (a same-text
    // textContent write is not).
    const errorLine = document.createElement('div');
    errorLine.className = 'gbank-gold-error';
    errorLine.setAttribute('role', 'status');
    errorLine.setAttribute('aria-live', 'polite');
    prompt.appendChild(errorLine);
    const voiceRefusal = (text: string): void => {
      errorLine.textContent = '';
      const line = document.createElement('span');
      line.textContent = text;
      errorLine.appendChild(line);
    };
    const confirm = document.createElement('button');
    confirm.className = 'btn ui-btn ui-btn--red';
    confirm.textContent =
      direction === 'deposit'
        ? t('hudChrome.bank.depositQuantityConfirm')
        : t('hudChrome.bank.withdrawQuantityConfirm');
    const cancel = document.createElement('button');
    cancel.className = 'btn ui-btn';
    cancel.textContent = t('itemUi.vendor.sellQuantityCancel');
    prompt.append(confirm, cancel);
    const { dismiss, dismissAndReturn } = this.deps.installPromptDialog(prompt, opener, () =>
      prompt.remove(),
    );
    const submit = () => {
      const entered = coinFieldsToCopper(
        Number(gold.value),
        Number(silver.value),
        Number(copper.value),
      );
      if (entered <= 0) {
        // Nothing asked: cancel semantics, silent (mirrors an empty cancel).
        dismissAndReturn();
        return;
      }
      if (direction === 'deposit') {
        // Refuse-and-keep, the sim's own validation order voiced with its own
        // lines: over-purse first, then the treasury-cap headroom.
        if (entered > purse) {
          voiceRefusal(t('itemUi.errors.notEnoughMoney'));
          return;
        }
        if (entered > max) {
          voiceRefusal(tSim('error.guildBankTreasuryCap'));
          return;
        }
        this.deps.world().guildBankDepositGold(entered);
      } else {
        const amount = clampGoldAmount(entered, max);
        if (amount === null) {
          // The treasury cannot give anything right now (drained since the
          // paint): surface it, keep the prompt open.
          voiceRefusal(t('hudChrome.bank.guildGoldCannotMove'));
          return;
        }
        this.deps.world().guildBankWithdrawGold(amount);
      }
      audio.coin();
      this.deps.onInventoryChanged();
      dismiss();
      this.deps.requestRender();
      this.focusClose();
    };
    confirm.addEventListener('click', submit);
    for (const input of [gold, silver, copper]) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submit();
      });
    }
    cancel.addEventListener('click', dismissAndReturn);
    stack.appendChild(prompt);
    window.setTimeout(() => {
      gold.focus();
      gold.select();
    }, 0);
  }

  // The footer expansion row: the next block's TREASURY price on a buy button,
  // or a maxed label. Never disabled on affordability (family precedent: the
  // sim refuses with its own localized line); an unaffordable price carries a
  // visible text marker on top of the styling class, never color alone.
  private buildBuyRow(buy: GuildBankBuySlotsModel): HTMLElement {
    const row = document.createElement('div');
    row.className = 'bank-buy-row gbank-buy-row';
    if (buy.maxed || buy.nextPrice === null) {
      const maxed = document.createElement('span');
      maxed.className = 'bank-buy-maxed';
      maxed.textContent = t('hudChrome.bank.buySlotsMaxed');
      row.appendChild(maxed);
      return row;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `bank-buy-btn ui-btn ui-btn--gold${buy.affordable ? '' : ' gbank-buy-short'}`;
    const short = buy.affordable
      ? ''
      : `<span class="gbank-buy-short-label">${esc(t('hudChrome.bank.guildTreasuryShort'))}</span>`;
    btn.innerHTML =
      `<span class="bank-buy-label">${esc(t('hudChrome.bank.buySlots', { count: this.fmt(buy.blockSlots) }))}</span>` +
      this.deps.moneyHtml(buy.nextPrice) +
      short;
    this.markPurchaseBusy(btn);
    const price = buy.nextPrice;
    btn.addEventListener('click', () => this.showBuySlotsPrompt(buy, price));
    row.appendChild(btn);
    // The treasury-paid note: always-visible text (the price above is the
    // guild's money, not the officer's purse; saying so prevents mis-reads).
    const note = document.createElement('div');
    note.className = 'gbank-buy-note';
    note.textContent = t('hudChrome.bank.guildBuyNote');
    row.appendChild(note);
    return row;
  }

  private showBuySlotsPrompt(buy: GuildBankBuySlotsModel, price: number): void {
    this.showGuildBuyConfirm({
      text: t('hudChrome.bank.guildBuyConfirm', {
        count: this.fmt(buy.blockSlots),
        price: formatMoney(price),
      }),
      confirmLabel: t('hudChrome.bank.buyConfirmAccept'),
      offer: {
        purchasedSlots: buy.purchasedSlots,
        blockSlots: buy.blockSlots,
        price,
      },
    });
  }

  private markPurchaseBusy(button: HTMLButtonElement): void {
    if (!this.purchaseEcho.pending) return;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  }

  // Land focus on the window's always-present close button after an op-driven
  // rebuild detached the opener (the personal pane's idiom).
  private focusClose(): void {
    (this.deps.root().querySelector('[data-close]') as HTMLElement | null)?.focus();
  }

  private focusPurchaseOffer(): void {
    const root = this.deps.root();
    const offer = root.querySelector<HTMLElement>(
      '.gbank-open-row .bank-buy-btn:not(:disabled):not([aria-disabled="true"]), ' +
        '.gbank-buy-row .bank-buy-btn:not(:disabled):not([aria-disabled="true"])',
    );
    (offer ?? root.querySelector<HTMLElement>('[data-close]'))?.focus();
  }
}
