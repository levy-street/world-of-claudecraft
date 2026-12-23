import {
  DESCENT_RANK_TUNING,
  DESCENT_RANKS,
  descentRankTierToken,
} from '../../../sim/content/delves/escalation';
import { COMPANION_UPGRADE_COSTS, DELVES, ITEMS } from '../../../sim/data';
import { delveEntryLevel, descentEased } from '../../../sim/delves/descent_levels';
import { dailyDelveBoardId, weeklyDelveBoardId } from '../../../sim/descent_daily';
import { endlessDelveBoardId } from '../../../sim/endless_descent';
import {
  DELVE_ENTRY_MODES,
  type DelveEntryMode,
  type DescentRank,
  type ItemDef,
  type SimEvent,
} from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { currencyIconHtml } from '../../currency_art';
import { markDialogRoot } from '../../dialog_root';
import { itemDisplayName } from '../../entity_i18n';
import { esc } from '../../esc';
import type { FocusTrapHandle } from '../../focus_manager';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import { QUALITY_COLOR } from '../../icons';
import { nemesisName } from '../../nemesis_mark';
import type { PainterHostPresentation } from '../../painter_host';
import { svgIcon } from '../../ui_icons';
import {
  dailyBoardLoader,
  descentDailyBoardHtml,
  descentEndlessBoardHtml,
  endlessBoardLoader,
} from '../descent_daily_view';
import { twistView } from './descent_extras_view';
import {
  descentDeepestLine,
  descentScheduleLine,
  descentUnlockViews,
  standardDelveSummaryLine,
} from './descent_view';
import { codexTooltip, pactCodexHtml } from './pact_codex_view';

type DelveTier = 'normal' | 'heroic';
type DelveBoardTab = 'delve' | 'shop' | 'unlocks' | 'codex';

export interface DelveBoardControllerDeps {
  element: HTMLElement;
  world(): IWorld;
  openFocusTrap(): FocusTrapHandle;
  closeOtherWindows(selector: string): void;
  hideTooltip(): void;
  attachTooltip(element: HTMLElement, html: () => string): void;
  /** The PainterHostPresentation.itemIcon signature, named from the seam
   *  rather than re-typed; the quality parameter is shape uniformity only
   *  here, since no copy payload reaches this surface, and is never passed. */
  itemIcon: PainterHostPresentation['itemIcon'];
  itemTooltip(item: ItemDef): string;
  delveName(delveId: string): string;
  preloadInterior(event: Extract<SimEvent, { type: 'delveEntered' }>): void;
  confirmDialog(
    title: string,
    body: string,
    okText: string,
    cancelText: string,
    onOk: () => void,
  ): void;
}

/** Owns the delve board window, its local tab/tier state, and authoritative commands. */
export class DelveBoardController {
  private openNpcId: number | null = null;
  private selectedTier: DelveTier = 'normal';
  // A Descent's (and the Daily's) rank, D to S; kept across openings.
  private selectedRank: DescentRank = 'C';
  // The run type the board enters as. Kept across openings, so a player who
  // prefers the classic run does not re-pick it every time.
  private selectedMode: DelveEntryMode = 'descent';
  // Today's Daily boards, read when the Daily is picked; an answer repaints the board.
  private readonly daily = dailyBoardLoader(
    () => this.deps.world(),
    () => {
      const raced = this.selectedMode === 'daily' || this.selectedMode === 'weekly';
      if (this.isOpen && this.tab === 'delve' && raced) this.render(true);
    },
  );
  // The all-time Endless board, shown under the Descent's summary.
  private readonly endless = endlessBoardLoader(
    () => this.deps.world(),
    () => {
      if (this.isOpen && this.tab === 'delve' && this.selectedMode === 'descent') this.render(true);
    },
  );
  private tab: DelveBoardTab = 'delve';
  private trap: FocusTrapHandle | null = null;

  constructor(private readonly deps: DelveBoardControllerDeps) {}

  get isOpen(): boolean {
    return this.openNpcId !== null;
  }

  open(npcId: number): void {
    const world = this.deps.world();
    const npc = world.entities.get(npcId);
    if (npc?.kind !== 'npc') return;
    const delve = Object.values(DELVES).find(
      (candidate) => candidate.boardNpcId === npc.templateId,
    );
    if (!delve) return;
    // Read the Daily and Endless boards fresh for this opening.
    this.daily.refresh();
    this.endless.refresh();
    if (this.deps.element.style.display !== 'block') this.trap = this.deps.openFocusTrap();
    this.openNpcId = npcId;
    this.selectedTier = 'normal';
    // A character this new starts on the gentlest rank.
    if (descentEased(delve, world.player.level)) this.selectedRank = 'D';
    this.tab = 'delve';
    this.deps.closeOtherWindows('#delve-board');
    this.deps.element.style.display = 'block';
    this.render(true);
  }

  render(focus = false): void {
    const { element } = this.deps;
    const world = this.deps.world();
    if (this.openNpcId === null) {
      element.style.display = 'none';
      return;
    }
    const npc = world.entities.get(this.openNpcId);
    if (npc?.kind !== 'npc') {
      this.close();
      return;
    }
    const delve = Object.values(DELVES).find(
      (candidate) => candidate.boardNpcId === npc.templateId,
    );
    if (!delve) {
      this.close();
      return;
    }

    const delveName = this.deps.delveName(delve.id);
    const partySize = world.partyInfo?.members.length ?? 1;
    const partyTooLarge = partySize > delve.maxPlayers;
    // The run type and its tier decide the level: a descent opens far below the delve's own.
    const ranked = this.selectedMode !== 'standard';
    const minLevel = delveEntryLevel(
      delve,
      this.selectedMode,
      ranked ? DESCENT_RANK_TUNING[this.selectedRank].tierId : this.selectedTier,
    );
    const canEnter = world.player.level >= minLevel && !partyTooLarge;
    const normalLabel = t('delveUi.board.tier.normal');
    const heroicLabel = t('delveUi.board.tier.heroic');
    const marks = formatNumber(world.delveMarks, { maximumFractionDigits: 0 });
    const tabButton = (id: DelveBoardTab, label: string): string =>
      `<button type="button" class="delve-tab${this.tab === id ? ' active' : ''}" role="tab" aria-selected="${this.tab === id}" data-board-tab="${id}">${esc(label)}</button>`;
    const body =
      this.tab === 'codex'
        ? pactCodexHtml(world.descentJournal)
        : this.tab === 'unlocks'
          ? this.unlocksBodyHtml()
          : this.tab === 'shop'
            ? this.shopBodyHtml(delve.id)
            : this.delveBodyHtml(
                delve.id,
                delve.autoCompanionId ?? 'companion_tessa',
                delveName,
                normalLabel,
                heroicLabel,
                canEnter,
              );
    // A standalone focus-trapped window (open() arms a FocusTrapHandle):
    // announce it as a labeled dialog for the focus contract.
    markDialogRoot(element, { label: t('delveUi.board.title') });
    element.innerHTML =
      `<div class="panel-title"><span>${esc(t('delveUi.board.title'))}</span><button type="button" class="x-btn" data-close aria-label="${esc(t('questUi.dialog.close'))}">${svgIcon('close')}</button></div>` +
      `<div class="delve-board-name">${esc(delveName)}</div>` +
      `<div class="delve-board-meta">${currencyIconHtml('delve_mark')}${esc(t('delveUi.board.marks', { count: marks }))}</div>` +
      `<div class="delve-board-req${world.player.level >= minLevel ? '' : ' req-unmet'}">${esc(t('delveUi.board.minLevel', { level: formatNumber(minLevel, { maximumFractionDigits: 0 }) }))}</div>` +
      `<div class="delve-board-req${partyTooLarge ? ' req-unmet' : ''}">${esc(t('delveUi.board.partyTooLarge', { max: formatNumber(delve.maxPlayers, { maximumFractionDigits: 0 }) }))}</div>` +
      `<div class="delve-tabs" role="tablist" aria-label="${esc(t('delveUi.board.title'))}">${tabButton('delve', t('delveUi.board.tabDelve'))}${tabButton('shop', t('delveUi.board.tabShop'))}${tabButton('unlocks', t('delveUi.descent.board.unlocksTitle'))}${tabButton('codex', t('hudChrome.pactCodex.tab'))}</div>` +
      `<div class="delve-board-body" role="tabpanel">${body}</div>`;

    element.querySelectorAll<HTMLElement>('[data-board-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        const next = button.dataset.boardTab as DelveBoardTab;
        if (next === this.tab) return;
        this.tab = next;
        this.render(true);
      });
    });
    if (this.tab === 'shop') this.bindShopHandlers(delve.id);
    else this.bindDelveHandlers(delve.id);
    element.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    if (focus) {
      const first = { shop: '.delve-shop-buy', codex: '[data-board-tab="codex"]' };
      this.trap?.focusFirst(first[this.tab as keyof typeof first] ?? '.delve-enter-btn');
    }
  }

  close(restoreFocus = true): void {
    this.deps.element.style.display = 'none';
    this.openNpcId = null;
    this.deps.hideTooltip();
    this.trap?.release(restoreFocus);
    this.trap = null;
  }

  private delveBodyHtml(
    delveId: string,
    companionId: string,
    delveName: string,
    normalLabel: string,
    heroicLabel: string,
    canEnter: boolean,
  ): string {
    const world = this.deps.world();
    const companionRank = world.companionUpgrades[companionId] ?? 1;
    const rankLabel = t('delveUi.board.companion.rank', {
      rank: formatNumber(companionRank, { maximumFractionDigits: 0 }),
    });
    const maxRank = Math.max(...Object.keys(COMPANION_UPGRADE_COSTS).map(Number));
    const nextRank = companionRank + 1;
    const nextCost = COMPANION_UPGRADE_COSTS[nextRank];
    const companionNameKey = companionId === 'companion_edda' ? 'edda' : 'tessa';
    const companionName = t(`delveUi.board.companion.${companionNameKey}` as TranslationKey);
    let companionAction: string;
    if (companionRank >= maxRank || !nextCost) {
      companionAction = `<div class="delve-companion-max quest-muted">${esc(t('delveUi.board.companion.maxRank'))}</div>`;
    } else {
      const costMarks = formatNumber(nextCost.marks, { maximumFractionDigits: 0 });
      const nextRankLabel = formatNumber(nextRank, { maximumFractionDigits: 0 });
      const affordable = world.delveMarks >= nextCost.marks;
      companionAction =
        `<button type="button" class="btn delve-companion-upgrade" data-companion-upgrade="${esc(companionId)}"` +
        ` aria-label="${esc(t('delveUi.board.companion.upgradeAria', { name: companionName, rank: nextRankLabel, marks: costMarks }))}"` +
        `${affordable ? '' : ' disabled'}>${currencyIconHtml('delve_mark')}${esc(t('delveUi.board.companion.upgrade', { rank: nextRankLabel, marks: costMarks }))}</button>`;
    }
    // A Standard run picks Normal or Heroic; a Descent and the Daily pick a rank,
    // D to S (A and S run on Heroic: its floors, level gate and rewards).
    const ranked = this.selectedMode !== 'standard';
    const rankTier = DESCENT_RANK_TUNING[this.selectedRank].tierId;
    const tierRow = ranked
      ? DESCENT_RANKS.map((rank) => {
          const on = this.selectedRank === rank;
          const label = t('delveUi.board.rank', { rank });
          return `<button type="button" class="delve-tier-btn delve-rank-btn${on ? ' selected' : ''}" data-rank-pick="${rank}" aria-pressed="${on}" aria-label="${esc(label)}">${esc(rank)}</button>`;
        }).join('')
      : (['normal', 'heroic'] as const)
          .map((tier) => {
            const label = tier === 'heroic' ? heroicLabel : normalLabel;
            const selected = this.selectedTier === tier ? ' selected' : '';
            return `<button type="button" class="delve-tier-btn${selected}" data-tier-pick="${tier}" aria-pressed="${this.selectedTier === tier}">${esc(label)}</button>`;
          })
          .join('');
    const tierLabel = ranked
      ? t('delveUi.board.rank', { rank: this.selectedRank })
      : this.selectedTier === 'heroic'
        ? heroicLabel
        : normalLabel;
    const rankTune = DESCENT_RANK_TUNING[this.selectedRank];
    const rankLine = ranked
      ? `<div class="delve-rank-line quest-muted">${esc(
          t('delveUi.board.rankLine', {
            rank: this.selectedRank,
            stats: `${rankTune.statPct >= 0 ? '+' : ''}${formatNumber(rankTune.statPct * 100, { maximumFractionDigits: 0 })}%`,
            affixes: formatNumber(rankTune.startAffixes, { maximumFractionDigits: 0 }),
            copper: formatNumber(rankTune.copperMult, { maximumFractionDigits: 1 }),
            tier: rankTier === 'heroic' ? heroicLabel : normalLabel,
          }),
        )}</div>`
      : '';
    // The run type: the classic fixed run, or the roguelike descent. Reuses the
    // tier row's toggle styling; a labelled group so a screen reader hears the pair.
    const modeLabel = (mode: DelveEntryMode): string =>
      t(
        mode === 'standard'
          ? 'delveUi.board.mode.standard'
          : mode === 'daily'
            ? 'delveUi.board.mode.daily'
            : mode === 'weekly'
              ? 'delveUi.board.mode.weekly'
              : 'delveUi.board.mode.descent',
      );
    const modeRow = DELVE_ENTRY_MODES.map((mode) => {
      const on = this.selectedMode === mode;
      return `<button type="button" class="delve-tier-btn${on ? ' selected' : ''}" data-mode-pick="${mode}" aria-pressed="${on}">${esc(modeLabel(mode))}</button>`;
    }).join('');
    const delveDef = DELVES[delveId];
    let summaryHtml = '';
    if (delveDef && this.selectedMode === 'standard') {
      summaryHtml =
        `<div class="delve-descent-summary"><div class="delve-descent-title">${esc(modeLabel('standard'))}</div>` +
        `<div class="quest-muted">${esc(standardDelveSummaryLine(delveDef, this.selectedTier))}</div></div>`;
    } else if (delveDef) {
      if (this.selectedMode === 'daily') {
        // The Daily: the day's shared seed, solo, and today's board for this delve and tier.
        const board = dailyDelveBoardId(delveId, this.selectedRank);
        summaryHtml =
          `<div class="delve-descent-summary"><div class="delve-descent-title">${esc(t('hudChrome.descentDaily.delveTitle'))}</div>` +
          `<div class="quest-muted">${esc(t('hudChrome.descentDaily.summary'))}</div>` +
          `<div class="quest-muted">${esc(descentScheduleLine(delveDef, rankTier))}</div>` +
          `${descentDailyBoardHtml(this.daily.page(board, world.player.name), world.player.name)}</div>`;
      } else if (this.selectedMode === 'weekly') {
        // The Weekly: one seed and one rule twist for the week, solo, on its own board.
        const board = weeklyDelveBoardId(delveId, this.selectedRank);
        const twist = twistView(world.descentJournal.twist);
        summaryHtml =
          `<div class="delve-descent-summary"><div class="delve-descent-title">${esc(t('hudChrome.descentExtras.weeklyTitle'))}</div>` +
          (twist
            ? `<div class="delve-twist"><b>${esc(t('hudChrome.descentExtras.twistLine', { name: twist.name }))}</b><span>${esc(twist.desc)}</span></div>`
            : '') +
          `<div class="quest-muted">${esc(t('hudChrome.descentExtras.weeklySummary'))}</div>` +
          `${descentDailyBoardHtml(this.daily.page(board, world.player.name), world.player.name, undefined, true)}</div>`;
      } else {
        summaryHtml =
          `<div class="delve-descent-summary"><div class="delve-descent-title">${esc(t('delveUi.descent.title'))}</div>` +
          `<div class="quest-muted">${esc(descentScheduleLine(delveDef, rankTier))}</div>` +
          `<div class="quest-muted">${esc(descentDeepestLine(world.delveDeepest))}</div>` +
          (world.descentJournal.nemesis
            ? `<div class="delve-nemesis">${esc(t('hudChrome.descentPeaks.nemesisWaits', { name: nemesisName(world.descentJournal.nemesis.mobId) }))}</div>`
            : '') +
          `<div class="quest-muted">${esc(t('hudChrome.endless.summary'))}</div>` +
          `${descentEndlessBoardHtml(this.endless.page(endlessDelveBoardId(delveId, this.selectedRank), world.player.name), world.player.name)}</div>`;
      }
    }
    return (
      `<div class="delve-board-greeting">${esc(t(delveId === 'drowned_litany' ? 'delveUi.npc.halvenMarsh.greeting' : 'delveUi.npc.halven.greeting', { playerName: world.player.name }))}</div>` +
      this.savedDescentHtml(delveId) +
      `<div class="delve-tier-row delve-mode-row" role="group" aria-label="${esc(t('delveUi.board.mode.label'))}">${modeRow}</div>` +
      `<div class="delve-tier-row${ranked ? ' delve-rank-row' : ''}" role="group" aria-label="${esc(t(ranked ? 'delveUi.board.rankLabel' : 'delveUi.board.tierLabel'))}">${tierRow}</div>` +
      rankLine +
      summaryHtml +
      `<div class="delve-companion-row"><div class="delve-companion-label">${esc(t('delveUi.board.companion.pick'))}</div>` +
      `<div class="delve-companion-name">${esc(companionName)} <span class="quest-muted">(${esc(rankLabel)})</span></div>` +
      `<div class="delve-companion-boon quest-muted">${esc(t('delveUi.board.companion.boon'))}</div>` +
      `${companionAction}</div>` +
      `<button type="button" class="btn delve-enter-btn" data-delve-enter aria-label="${esc(t('delveUi.board.enterAria', { delve: delveName, tier: tierLabel }))}"${canEnter ? '' : ' disabled'}>${esc(t('delveUi.board.enter'))}</button>`
    );
  }

  /** The saved descent, above the run types: continue it here, or where it waits. */
  private savedDescentHtml(delveId: string): string {
    const saved = this.deps.world().descentJournal.saved;
    if (!saved) return '';
    if (saved.delveId !== delveId) {
      const line = t('hudChrome.descentExtras.savedElsewhere', {
        delve: this.deps.delveName(saved.delveId),
      });
      return `<div class="delve-saved quest-muted">${esc(line)}</div>`;
    }
    const n = (value: number): string => formatNumber(value, { maximumFractionDigits: 0 });
    const line = t('hudChrome.descentExtras.savedLine', {
      rank: saved.rank,
      depth: n(saved.depth),
      pacts: n(saved.pacts),
      candles: n(saved.candles),
    });
    return (
      `<div class="delve-saved"><div class="delve-descent-title">${esc(t('hudChrome.descentExtras.savedTitle'))}</div>` +
      `<div class="quest-muted">${esc(line)}</div>` +
      `<button type="button" class="btn delve-resume-btn" data-delve-resume>${esc(t('hudChrome.descentExtras.savedContinue'))}</button></div>`
    );
  }

  /** The descent unlock ladder: each rung, what it grants, and whether it is earned. */
  private unlocksBodyHtml(): string {
    const world = this.deps.world();
    const rows = descentUnlockViews(world.delveUnlocks)
      .map(
        (rung) =>
          `<div class="delve-unlock-row${rung.earned ? ' earned' : ''}">` +
          `<div class="delve-unlock-name">${esc(rung.name)} <span class="ui-chip">${esc(t(rung.earned ? 'delveUi.descent.board.unlockEarned' : 'delveUi.descent.board.unlockLocked'))}</span></div>` +
          `<div class="quest-muted">${esc(rung.description)}</div></div>`,
      )
      .join('');
    return `<div class="delve-board-greeting">${esc(descentDeepestLine(world.delveDeepest))}</div>${rows}`;
  }

  private shopBodyHtml(delveId: string): string {
    const world = this.deps.world();
    const rows = world
      .delveShopOffers(delveId)
      .map((offer) => {
        const item = ITEMS[offer.itemId];
        if (!item) return '';
        const qualityColor = QUALITY_COLOR[item.quality ?? 'common'] ?? '#fff';
        const name = itemDisplayName(item);
        const marksLabel = formatNumber(offer.marks, { maximumFractionDigits: 0 });
        const priceLabel = t('delveUi.shop.price', { marks: marksLabel });
        const affordable = world.delveMarks >= offer.marks;
        let action: string;
        if (!offer.unlocked) {
          const requirement = offer.requiresHeroicClear
            ? t('delveUi.shop.reqHeroic')
            : t('delveUi.shop.reqClears', {
                count: formatNumber(offer.requiresClears, { maximumFractionDigits: 0 }),
              });
          action = `<span class="delve-shop-req">${esc(requirement)}</span>`;
        } else {
          const buyLabel = t('delveUi.shop.buyAria', { item: name, marks: marksLabel });
          action = `<button type="button" class="delve-shop-buy" data-buy="${esc(offer.itemId)}" aria-label="${esc(buyLabel)}"${affordable ? '' : ' disabled'}>${esc(t('delveUi.shop.buy'))}</button>`;
        }
        const priceClass = offer.unlocked && !affordable ? ' unaffordable' : '';
        return (
          `<div class="delve-shop-row${offer.unlocked ? '' : ' locked'}" role="listitem" data-shop-item="${esc(offer.itemId)}">` +
          `${this.deps.itemIcon(item)}` +
          `<div class="delve-shop-info"><span class="delve-shop-name" style="color:${qualityColor}">${esc(name)}</span>` +
          `<span class="delve-shop-price${priceClass}">${currencyIconHtml('delve_mark')}${esc(priceLabel)}</span></div>${action}</div>`
        );
      })
      .join('');
    if (!rows) return `<div class="delve-shop-empty">${esc(t('delveUi.shop.empty'))}</div>`;
    return `<div class="delve-shop-list" role="list">${rows}</div>`;
  }

  private bindShopHandlers(delveId: string): void {
    this.deps.element.querySelectorAll<HTMLElement>('[data-shop-item]').forEach((row) => {
      const item = ITEMS[row.dataset.shopItem ?? ''];
      if (item) this.deps.attachTooltip(row, () => this.deps.itemTooltip(item));
    });
    this.deps.element.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.disabled) return;
        this.requestShopPurchase(delveId, button.dataset.buy ?? '');
      });
    });
  }

  // Delve Marks purchases are instant and have no buyback, so a mis-tap is
  // unrefundable: confirm before sending the exact pre-existing buy command.
  // OK sends it once; cancel/Escape sends nothing.
  private requestShopPurchase(delveId: string, itemId: string): void {
    const offer = this.deps
      .world()
      .delveShopOffers(delveId)
      .find((candidate) => candidate.itemId === itemId);
    const item = ITEMS[itemId];
    if (!offer || !item) return;
    this.deps.confirmDialog(
      t('delveUi.shop.buyConfirmTitle'),
      t('delveUi.shop.buyConfirmBody', {
        item: itemDisplayName(item),
        marks: formatNumber(offer.marks, { maximumFractionDigits: 0 }),
      }),
      t('delveUi.shop.buyConfirmAccept'),
      t('delveUi.shop.buyConfirmCancel'),
      () => this.deps.world().delveBuyShopItem(delveId, itemId),
    );
  }

  private bindDelveHandlers(delveId: string): void {
    this.deps.element.querySelectorAll<HTMLElement>('[data-mode-pick]').forEach((button) => {
      button.addEventListener('click', () => {
        const pick = button.dataset.modePick;
        this.selectedMode = DELVE_ENTRY_MODES.find((mode) => mode === pick) ?? 'descent';
        this.render(true);
      });
    });
    this.deps.element.querySelectorAll<HTMLElement>('[data-rank-pick]').forEach((button) => {
      button.addEventListener('click', () => {
        const rank = DESCENT_RANKS.find((r) => r === button.dataset.rankPick);
        if (rank) this.selectedRank = rank;
        this.render(true);
      });
    });
    this.deps.element.querySelectorAll<HTMLElement>('[data-tier-pick]').forEach((button) => {
      button.addEventListener('click', () => {
        this.selectedTier = button.dataset.tierPick as DelveTier;
        this.render(true);
      });
    });
    this.deps.element
      .querySelector<HTMLElement>('[data-companion-upgrade]')
      ?.addEventListener('click', (event) => {
        const companionId = (event.currentTarget as HTMLElement).dataset.companionUpgrade;
        if (!companionId) return;
        this.deps.world().companionUpgrade(companionId);
        this.render(true);
      });
    this.deps.element.querySelectorAll<HTMLElement>('[data-codex]').forEach((chip) => {
      const id = chip.dataset.codex ?? '';
      this.deps.attachTooltip(chip, () => codexTooltip(id, this.deps.world().descentJournal));
    });
    this.deps.element.querySelector('[data-delve-resume]')?.addEventListener('click', () => {
      const saved = this.deps.world().descentJournal.saved;
      if (!saved) return;
      const tierId = DESCENT_RANK_TUNING[saved.rank].tierId;
      this.deps.world().enterDelveWithMode(delveId, descentRankTierToken(saved.rank), 'resume');
      this.deps.preloadInterior({ type: 'delveEntered', delveId, tierId });
      this.close();
    });
    this.deps.element.querySelector('[data-delve-enter]')?.addEventListener('click', () => {
      // A ranked run sends its rank as the tier ("rank_S"); the sim runs it on the rank's tier.
      const ranked = this.selectedMode !== 'standard';
      const tierId = ranked ? DESCENT_RANK_TUNING[this.selectedRank].tierId : this.selectedTier;
      const pick = ranked ? descentRankTierToken(this.selectedRank) : tierId;
      this.deps.world().enterDelveWithMode(delveId, pick, this.selectedMode);
      this.deps.preloadInterior({ type: 'delveEntered', delveId, tierId });
      this.close();
    });
  }
}
