// Thin DOM painter for the lifetime-XP leaderboard window.
//
// The consumer half of the pure-core + thin-painter split: it paints
// #leaderboard-window from the structured LeaderboardView (leaderboard_view.ts) and
// owns the window's view-state (the current page index, the WCAG focus opener) plus
// the ASYNC side it carries: it consumes IWorld.leaderboard(page, size):
// Promise<LeaderboardPage> exactly as V16 already exposes it (the one
// consumed-new signature; consumed, never changed). The pure core decides WHICH
// state a resolved page (or an explicit loading / error discriminator) is in and
// WHAT each row shows; this module owns the Promise, the await, the page controls,
// and the failure handling, and renders the result. It holds no Sim reference and
// reaches into Hud only through its deps.
//
// It is NOT a canvas window (the colors live in the extracted stylesheet, so no
// getComputedStyle token-resolution applies); the page size is the shared
// LEADERBOARD_PAGE_SIZE named constant (no magic values). The
// leaderboard is purely cold: it paints on open and on a page change, never from
// hud.update()'s per-frame path.

import { DESCENT_RANKS } from '../sim/content/delves/escalation';
import { DELVE_LIST } from '../sim/data';
import { dailyDelveBoardId, weeklyDelveBoardId } from '../sim/descent_daily';
import { endlessDelveBoardId } from '../sim/endless_descent';
import { LEADERBOARD_PAGE_SIZE } from '../sim/leaderboard_page';
import type { DescentRank } from '../sim/types';
import type {
  DailyRewardLeaderboardPage,
  DailyRewardStatus,
  DeedsLeaderboardPage,
  DevLeaderboardPage,
  GuildLeaderboardPage,
  IWorld,
  LeaderboardPage,
  WorldQuestLeaderboardPage,
} from '../world_api';
import { deedTitleText } from './deed_i18n';
import {
  buildDeedsLeaderboardView,
  type DeedsLeaderboardRow,
  type DeedsLeaderboardSelfLine,
} from './deeds_leaderboard_view';
import { buildDevLeaderboardView, type DevLeaderboardRow } from './dev_leaderboard_view';
import { devTierBadgeDataUrl, devTierByIndex, devTierDisplayName } from './dev_tier';
import { markDialogRoot } from './dialog_root';
import { delveDisplayName } from './entity_display_core';
import { classDisplayName } from './entity_i18n';
import { esc } from './esc';
import { buildGuildLeaderboardView, type GuildLeaderboardRow } from './guild_leaderboard_view';
import { guildTagHtml } from './guild_tag';
import {
  DESCENT_LEADERBOARD_SHOWN,
  descentDailyBoardHtml,
  descentEndlessBoardHtml,
} from './hud/descent_daily_view';
import { formatNumber, t } from './i18n';
import {
  dailyPodiumSlot,
  deedsPodiumSlot,
  devPodiumSlot,
  guildPodiumSlot,
  playersPodiumSlot,
} from './leaderboard_board_html';
import { type PodiumSlotHtml, podiumHtml } from './leaderboard_podium_html';
import {
  guildStandingRow,
  playersStandingBar,
  podiumSplit,
  viewerRowOnPage,
} from './leaderboard_podium_view';
import {
  buildLeaderboardView,
  type LeaderboardPager,
  type LeaderboardRow,
  type LeaderboardStanding,
} from './leaderboard_view';
import { rovingTarget } from './roving_index';
import { svgIcon } from './ui_icons';
import {
  DEFAULT_WORLD_QUEST_BOARD,
  resolveWorldQuestBoard,
  type WorldQuestLeaderboardRowView,
  worldQuestBoardChips,
  worldQuestLeaderboardRow,
  worldQuestMetricHeader,
} from './world_quest_leaderboard_view';
import {
  WORLD_QUEST_RANKINGS_ROOT_ID,
  WorldQuestLeaderboardWindow,
} from './world_quest_leaderboard_window';
import { formatXp } from './xp_bar';

/** Which high-score board the window is showing. */
type LeaderboardBoard =
  | 'players'
  | 'guilds'
  | 'deeds'
  | 'devs'
  | 'daily'
  | 'descents'
  | 'worldQuests';

/**
 * Hud-supplied glue. The leaderboard window renders entirely from IWorld + these
 * callbacks; it never reaches into Hud directly. captureFocus/restoreFocus add the
 * WCAG focus-return that the inline site lacked.
 */
export interface LeaderboardWindowDeps {
  root(): HTMLElement;
  world(): IWorld;
  closeOthers(): void;
  captureFocus(): HTMLElement | null;
  restoreFocus(target: HTMLElement | null): void;
  onVisibilityChange?(): void;
  /** The viewer's developer-badge display preference; also hides the Developers tab. */
  showDevBadges(): boolean;
  /** Builds the focus bridge for a sibling window root. When wired (and the
   *  rankings root exists in the page), the World Quests tab launches the World
   *  Quest rankings window this one owns instead of rendering its chip board. */
  windowFocusFor?(
    rootSelector: string,
  ): Pick<LeaderboardWindowDeps, 'captureFocus' | 'restoreFocus'>;
}

/** Where focus should land after a (re)render: into the window on open, back onto
 *  the page control the keyboard user just activated, or onto the freshly active
 *  tab (a tab switch rebuilds the strip, so the roving focus must follow). */
type FocusTarget = 'open' | 'prev' | 'next' | 'tab' | 'action' | null;

export class LeaderboardWindow {
  // The current tab + a page index PER board. The server clamps the requested
  // page; render() mirrors its answer back here so the pager never drifts past the
  // real last page. Per-board pages keep each tab's scroll position independent.
  private board: LeaderboardBoard = 'players';
  private playerPage = 0;
  private guildPage = 0;
  private deedsPage = 0;
  private devPage = 0;
  private dailyPage = 0;
  private worldQuestPage = 0;
  // Which world-quest scoreboard the World Quests tab shows (a chip strip
  // inside the tab, not a top-level tab per board).
  private worldQuestBoard: string = DEFAULT_WORLD_QUEST_BOARD;
  // Which delve and rank the Descents tab shows (chip strips inside the tab).
  private descentDelve: string = DELVE_LIST[0]?.id ?? '';
  private descentRank: DescentRank = 'S';
  // Render epoch (the DailyRewardsWindow renderSeq pattern). The five boards
  // share one .lb-body, so every board arm re-checks this after its await: a
  // slow response for an older tab or page must neither repaint the shared
  // body nor mirror its server-clamped page into the now-current board's
  // pager state (this.page dispatches on the CURRENT this.board).
  private renderSeq = 0;
  private openerFocus: HTMLElement | null = null;
  // The World Quest rankings window the World Quests tab launches, built on
  // first use; null when the page has no rankings root or no focus bridge.
  private rankings: WorldQuestLeaderboardWindow | null = null;
  constructor(private readonly deps: LeaderboardWindowDeps) {}

  openGliderRankings(): void {
    this.worldQuestRankings()?.open('glider_downs_v2_daily');
  }

  private worldQuestRankings(): WorldQuestLeaderboardWindow | null {
    if (this.rankings) return this.rankings;
    const focusFor = this.deps.windowFocusFor;
    const root = this.deps.root().ownerDocument.getElementById(WORLD_QUEST_RANKINGS_ROOT_ID);
    if (!focusFor || !root) return null;
    this.rankings = new WorldQuestLeaderboardWindow({
      root: () => root,
      world: () => this.deps.world(),
      // The deps method, not a call written here: toggle() owns the one
      // captureFocus-then-closeOthers order the source pin checks.
      closeOthers: this.deps.closeOthers.bind(this.deps),
      ...focusFor(`#${WORLD_QUEST_RANKINGS_ROOT_ID}`),
      onVisibilityChange: () => this.deps.onVisibilityChange?.(),
    });
    return this.rankings;
  }

  private get page(): number {
    if (this.board === 'guilds') return this.guildPage;
    if (this.board === 'deeds') return this.deedsPage;
    if (this.board === 'devs') return this.devPage;
    if (this.board === 'daily') return this.dailyPage;
    if (this.board === 'worldQuests') return this.worldQuestPage;
    return this.playerPage;
  }

  private set page(value: number) {
    if (this.board === 'guilds') this.guildPage = value;
    else if (this.board === 'deeds') this.deedsPage = value;
    else if (this.board === 'devs') this.devPage = value;
    else if (this.board === 'daily') this.dailyPage = value;
    else if (this.board === 'worldQuests') this.worldQuestPage = value;
    else this.playerPage = value;
  }

  // Open is an inline display:flex, not display:block: the window is a flex COLUMN
  // (see #leaderboard-window in src/styles/components.css) so that .lb-body, marked
  // .window-fill, can absorb the leftover height once the user drags the window to a
  // size. A stylesheet display can never override the inline one, so the open value
  // itself has to carry it, the way #mailbox-window does. Closed is still 'none', and
  // every render guard below compares against this same value.
  get isOpen(): boolean {
    return this.deps.root().style.display === 'flex';
  }

  /** Open if closed, close if open (the minimap / menu leaderboard button). */
  toggle(): void {
    // The rankings window stands in for this one: the same toggle closes it.
    if (this.rankings?.isOpen) {
      this.rankings.close();
      return;
    }
    if (this.isOpen) {
      this.close();
      return;
    }
    // Capture the opener BEFORE closing other windows, so a sibling window's own
    // focus-return on close cannot clobber the element we restore to (WCAG).
    this.openerFocus = this.deps.captureFocus();
    this.deps.closeOthers();
    this.board = 'players';
    this.playerPage = 0;
    this.guildPage = 0;
    this.deedsPage = 0;
    this.devPage = 0;
    this.dailyPage = 0;
    this.worldQuestPage = 0;
    this.deps.root().style.display = 'flex';
    this.deps.onVisibilityChange?.();
    void this.render('open');
  }

  close(): void {
    this.rankings?.close();
    const el = this.deps.root();
    if (el.style.display !== 'flex') {
      this.openerFocus = null;
      return;
    }
    el.style.display = 'none';
    this.deps.restoreFocus(this.openerFocus);
    this.openerFocus = null;
    this.deps.onVisibilityChange?.();
  }

  // Owns the Promise + await + page controls (the core is async-free). Paints the
  // title + loading shell, awaits the paged leaderboard(), then renders the
  // resolved page (or the empty / error state). A rejection or offline-unavailable
  // leaderboard() maps to the error state (a localized retry message), instead of
  // silently masquerading as an empty board.
  async render(focus: FocusTarget = null): Promise<void> {
    // Claim the epoch before the repaint: any board fetch still in flight is
    // now stale and bails at its post-await guard.
    const seq = ++this.renderSeq;
    // The setting may have been turned off after the devs tab was selected (a
    // prior session, or a live Options change while this window is open): fall
    // back to the players board rather than rendering an un-tabbed orphan board.
    if (this.board === 'devs' && !this.deps.showDevBadges()) this.board = 'players';
    const el = this.deps.root();
    const world = this.deps.world();
    markDialogRoot(el, { labelledBy: 'leaderboard-title' });
    el.innerHTML = this.titleHtml(world.realm) + this.tabsHtml() + this.loadingBodyHtml();
    el.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    this.wireTabs(el);
    if (focus === 'open') (el.querySelector('[data-close]') as HTMLElement | null)?.focus();
    // A tab switch rebuilt the strip and destroyed the focused button; put the
    // roving focus back on the now-active tab so keyboard focus is never dropped
    // to <body> (selection-follows-focus, mirroring social_window/talents_window).
    if (focus === 'tab') (el.querySelector('.lb-tab-active') as HTMLElement | null)?.focus();

    if (this.board === 'guilds') {
      await this.renderGuildBoard(el, world, focus, seq);
      return;
    }
    if (this.board === 'deeds') {
      await this.renderDeedsBoard(el, world, focus, seq);
      return;
    }
    if (this.board === 'devs') {
      await this.renderDevBoard(el, world, focus, seq);
      return;
    }
    if (this.board === 'daily') {
      await this.renderDailyBoard(el, world, focus, seq);
      return;
    }
    if (this.board === 'descents') {
      await this.renderDescentBoards(el, world, focus, seq);
      return;
    }
    if (this.board === 'worldQuests') {
      await this.renderWorldQuestBoard(el, world, focus, seq);
      return;
    }

    let result: LeaderboardPage | null = null;
    try {
      result = await world.leaderboard(this.page, LEADERBOARD_PAGE_SIZE);
    } catch {
      result = null;
    }
    // A newer render may own the body now, or the panel may have been closed,
    // while the fetch was in flight.
    if (seq !== this.renderSeq || el.style.display !== 'flex') return;
    const body = el.querySelector('.lb-body');
    if (!body) return;

    const view = buildLeaderboardView(
      result === null
        ? { kind: 'error' }
        : {
            kind: 'page',
            page: result,
            viewer: {
              name: world.player.name,
              level: world.player.level,
              lifetimeXp: world.lifetimeXp,
              title: world.activeTitle,
              // The viewer's own guild, off the same passive entity field the
              // nameplate reads, so the sticky standing row carries the tag too.
              guild: world.player.guild,
            },
          },
    );

    if (view.kind === 'error') {
      body.innerHTML = `<div class="lb-empty lb-error" role="alert">${esc(t('game.leaderboard.retry'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    if (view.kind === 'empty') {
      body.innerHTML = `<div class="lb-empty">${esc(t('game.leaderboard.empty'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    // 'loading' is painted before the await (loadingBodyHtml), never returned here.
    if (view.kind !== 'ranked') return;
    // Mirror the server's clamped page back into the pager state.
    this.page = view.page;
    const split = podiumSplit(view.page, view.rows, (row) => row.rank);
    body.innerHTML =
      this.podiumHtml(split.podium.map((slot) => playersPodiumSlot(slot, deedTitleText))) +
      this.headerHtml() +
      split.listed.map((r) => this.rowHtml(r)).join('') +
      this.stickyHtml(playersStandingBar(view.rows, view.standing)) +
      this.pagerHtml(view.pager);
    this.wirePager(body as HTMLElement, focus);
  }

  // The guild tab: same async + page-control shape as the player path above, but
  // it awaits the guild board and renders guild rows (the pure core decides the
  // state). Guilds are server-only, so offline this always resolves the empty
  // state. A rejection or offline-unavailable call maps to the error state.
  private async renderGuildBoard(
    el: HTMLElement,
    world: IWorld,
    focus: FocusTarget,
    seq: number,
  ): Promise<void> {
    let result: GuildLeaderboardPage | null = null;
    try {
      result = await world.guildLeaderboard(this.page, LEADERBOARD_PAGE_SIZE);
    } catch {
      result = null;
    }
    if (seq !== this.renderSeq || el.style.display !== 'flex') return;
    const body = el.querySelector('.lb-body');
    if (!body) return;

    // The plain ranking: the recruiting column and the pledge affordances
    // moved to the signpost guild board (src/ui/hud/guild_board/), so this
    // tab passes no viewer facts and renders the bare ranked rows.
    const view = buildGuildLeaderboardView(
      result === null ? { kind: 'error' } : { kind: 'page', page: result, viewer: null },
    );

    if (view.kind === 'error') {
      body.innerHTML = `<div class="lb-empty lb-error" role="alert">${esc(t('game.leaderboard.retry'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    if (view.kind === 'empty') {
      body.innerHTML = `<div class="lb-empty">${esc(t('hudChrome.leaderboard.guildEmpty'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    if (view.kind !== 'ranked') return;
    this.page = view.page;
    const split = podiumSplit(view.page, view.rows, (row) => row.rank);
    const ownGuild = guildStandingRow(view.rows, world.player.guild);
    body.innerHTML =
      this.podiumHtml(split.podium.map((slot) => guildPodiumSlot(slot, world.player.guild))) +
      this.guildHeaderHtml() +
      split.listed.map((r) => this.guildRowHtml(r)).join('') +
      this.standingHtml(ownGuild ? this.guildRowHtml(ownGuild) : '') +
      this.pagerHtml(view.pager);
    this.wirePager(body as HTMLElement, focus);
  }

  // The Renown tab: same async + page-control shape as the other boards, but
  // the board is account-scored and character-faced, so the viewer's standing
  // is the server-resolved `self` line (an account-level rank the client
  // cannot derive), rendered under the rows when present. That same rank
  // marks the viewer's own row inside the core, so no viewer identity is
  // passed here (the character name would miss alts and match same-named
  // cross-realm characters). Offline (or logged out) this resolves the empty
  // state; a rejection is the error state.
  private async renderDeedsBoard(
    el: HTMLElement,
    world: IWorld,
    focus: FocusTarget,
    seq: number,
  ): Promise<void> {
    let result: DeedsLeaderboardPage | null = null;
    try {
      result = await world.deedsLeaderboard(this.page, LEADERBOARD_PAGE_SIZE);
    } catch {
      result = null;
    }
    if (seq !== this.renderSeq || el.style.display !== 'flex') return;
    const body = el.querySelector('.lb-body');
    if (!body) return;

    const view = buildDeedsLeaderboardView(
      result === null ? { kind: 'error' } : { kind: 'page', page: result },
    );

    if (view.kind === 'error') {
      body.innerHTML =
        this.deedsScopeNoteHtml() +
        `<div class="lb-empty lb-error" role="alert">${esc(t('game.leaderboard.retry'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    if (view.kind === 'empty') {
      body.innerHTML =
        this.deedsScopeNoteHtml() +
        `<div class="lb-empty">${esc(t('hudChrome.deeds.lbEmpty'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    if (view.kind !== 'ranked') return;
    this.page = view.page;
    const split = podiumSplit(view.page, view.rows, (row) => row.rank);
    body.innerHTML =
      this.deedsScopeNoteHtml() +
      this.podiumHtml(split.podium.map((slot) => deedsPodiumSlot(slot, deedTitleText))) +
      this.deedsHeaderHtml() +
      split.listed.map((r) => this.deedsRowHtml(r)).join('') +
      this.deedsSelfHtml(view.self) +
      this.pagerHtml(view.pager);
    this.wirePager(body as HTMLElement, focus);
  }

  // The developers tab: same async + page-control shape as the player/guild paths,
  // but it awaits the contributor board (the same data for every realm, sourced
  // from GitHub's public stats) and renders contributor rows with their dev badge.
  // Offline / GitHub-unconfigured resolves the empty state; a rejection is the
  // error state.
  private async renderDevBoard(
    el: HTMLElement,
    world: IWorld,
    focus: FocusTarget,
    seq: number,
  ): Promise<void> {
    let result: DevLeaderboardPage | null = null;
    try {
      result = await world.devLeaderboard(this.page, LEADERBOARD_PAGE_SIZE);
    } catch {
      result = null;
    }
    if (seq !== this.renderSeq || el.style.display !== 'flex') return;
    const body = el.querySelector('.lb-body');
    if (!body) return;

    const view = buildDevLeaderboardView(
      result === null
        ? { kind: 'error' }
        : { kind: 'page', page: result, viewerLogin: world.player.githubLogin ?? null },
    );

    if (view.kind === 'error') {
      body.innerHTML = `<div class="lb-empty lb-error" role="alert">${esc(t('game.leaderboard.retry'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    if (view.kind === 'empty') {
      body.innerHTML = `<div class="lb-empty">${esc(t('hudChrome.leaderboard.devEmpty'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    if (view.kind !== 'ranked') return;
    this.page = view.page;
    const split = podiumSplit(view.page, view.rows, (row) => row.rank);
    const ownDev = viewerRowOnPage(view.rows);
    body.innerHTML =
      this.podiumHtml(split.podium.map(devPodiumSlot)) +
      this.devHeaderHtml() +
      split.listed.map((r) => this.devRowHtml(r)).join('') +
      this.standingHtml(ownDev ? this.devRowHtml(ownDev) : '') +
      this.pagerHtml(view.pager);
    this.wirePager(body as HTMLElement, focus);
  }

  private async renderDailyBoard(
    el: HTMLElement,
    world: IWorld,
    focus: FocusTarget,
    seq: number,
  ): Promise<void> {
    let result: DailyRewardLeaderboardPage | null = null;
    try {
      result = await world.dailyRewardLeaderboard(this.page, LEADERBOARD_PAGE_SIZE);
    } catch {
      result = null;
    }
    if (seq !== this.renderSeq || el.style.display !== 'flex') return;
    const body = el.querySelector('.lb-body');
    if (!body) return;
    if (result === null) {
      body.innerHTML = `<div class="lb-empty lb-error" role="alert">${esc(t('game.leaderboard.retry'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    if (result.leaders.length === 0) {
      body.innerHTML =
        this.dailyTotalHtml(result.total) +
        `<div class="lb-empty">${esc(t('hudChrome.dailyRewards.noLeaders'))}</div>`;
      this.focusCloseAfterPage(focus);
      return;
    }
    this.page = result.page;
    const split = podiumSplit(result.page, result.leaders, (row) => row.rank);
    const ownDaily = viewerRowOnPage(result.leaders);
    body.innerHTML =
      this.dailyTotalHtml(result.total) +
      this.podiumHtml(split.podium.map(dailyPodiumSlot)) +
      this.dailyHeaderHtml() +
      split.listed.map((r) => this.dailyRowHtml(r)).join('') +
      this.standingHtml(ownDaily ? this.dailyRowHtml(ownDaily) : '') +
      this.pagerHtml(
        result.pageCount > 1
          ? {
              page: result.page,
              pageCount: result.pageCount,
              prevDisabled: result.page <= 0,
              nextDisabled: result.page >= result.pageCount - 1,
            }
          : null,
      );
    this.wirePager(body as HTMLElement, focus);
  }

  // The World Quests tab: the medal world quests' public ladders. One chip
  // per scoreboard above the rows (selection is window state, like the page),
  // the same async + epoch + pager shape as the daily board.
  private async renderWorldQuestBoard(
    el: HTMLElement,
    world: IWorld,
    focus: FocusTarget,
    seq: number,
  ): Promise<void> {
    const board = resolveWorldQuestBoard(this.worldQuestBoard);
    let result: WorldQuestLeaderboardPage | null = null;
    try {
      result = await world.worldQuestLeaderboard(board.id, this.page, LEADERBOARD_PAGE_SIZE);
    } catch {
      result = null;
    }
    if (seq !== this.renderSeq || el.style.display !== 'flex') return;
    const body = el.querySelector('.lb-body');
    if (!body) return;
    const chips = this.worldQuestChipsHtml();
    if (result === null) {
      body.innerHTML =
        chips +
        `<div class="lb-empty lb-error" role="alert">${esc(t('game.leaderboard.retry'))}</div>`;
      this.wireWorldQuestChips(body as HTMLElement);
      this.focusCloseAfterPage(focus);
      return;
    }
    if (result.leaders.length === 0) {
      body.innerHTML =
        chips + `<div class="lb-empty">${esc(t('hudChrome.leaderboard.wqEmpty'))}</div>`;
      this.wireWorldQuestChips(body as HTMLElement);
      this.focusCloseAfterPage(focus);
      return;
    }
    this.page = result.page;
    const viewer = world.player.name;
    body.innerHTML =
      chips +
      this.worldQuestHeaderHtml(worldQuestMetricHeader(board)) +
      result.leaders
        .map((entry) => this.worldQuestRowHtml(worldQuestLeaderboardRow(board, entry, viewer)))
        .join('') +
      this.pagerHtml(
        result.pageCount > 1
          ? {
              page: result.page,
              pageCount: result.pageCount,
              prevDisabled: result.page <= 0,
              nextDisabled: result.page >= result.pageCount - 1,
            }
          : null,
      );
    this.wireWorldQuestChips(body as HTMLElement);
    this.wirePager(body as HTMLElement, focus);
  }

  // The Descents tab: today's Daily board and the all-time Endless board for one
  // delve and rank, picked from two chip strips. Both reads run together; an
  // offline world answers with only this character's own runs.
  private async renderDescentBoards(
    el: HTMLElement,
    world: IWorld,
    focus: FocusTarget,
    seq: number,
  ): Promise<void> {
    const viewer = world.player.name;
    const delve = this.descentDelve;
    const rank = this.descentRank;
    const [daily, weekly, endless] = await Promise.all([
      world.descentDailyLeaderboard(dailyDelveBoardId(delve, rank), viewer).catch(() => null),
      world.descentDailyLeaderboard(weeklyDelveBoardId(delve, rank), viewer).catch(() => null),
      world.descentEndlessLeaderboard(endlessDelveBoardId(delve, rank), viewer).catch(() => null),
    ]);
    if (seq !== this.renderSeq || el.style.display !== 'flex') return;
    const body = el.querySelector('.lb-body');
    if (!body) return;
    const chip = (attr: string, value: string, label: string, on: boolean): string =>
      `<button type="button" class="lb-wq-chip${on ? ' lb-wq-chip-active' : ''}" ` +
      `${attr}="${esc(value)}" aria-pressed="${on ? 'true' : 'false'}">${esc(label)}</button>`;
    const delves = DELVE_LIST.map((d) =>
      chip('data-leaderboard-descent-delve', d.id, delveDisplayName(d.id), d.id === delve),
    ).join('');
    const ranks = DESCENT_RANKS.map((r) =>
      chip('data-leaderboard-descent-rank', r, t('delveUi.board.rank', { rank: r }), r === rank),
    ).join('');
    body.innerHTML =
      `<div class="lb-wq-chips" role="group" aria-label="${esc(t('hudChrome.leaderboard.descentDelvesLabel'))}">${delves}</div>` +
      `<div class="lb-wq-chips" role="group" aria-label="${esc(t('hudChrome.leaderboard.descentRanksLabel'))}">${ranks}</div>` +
      descentDailyBoardHtml(
        daily ?? { board: '', day: '', leaders: [], total: 0, self: null },
        viewer,
        DESCENT_LEADERBOARD_SHOWN,
      ) +
      descentDailyBoardHtml(
        weekly ?? { board: '', day: '', leaders: [], total: 0, self: null },
        viewer,
        DESCENT_LEADERBOARD_SHOWN,
        true,
      ) +
      descentEndlessBoardHtml(
        endless ?? { board: '', leaders: [], total: 0, self: null },
        viewer,
        DESCENT_LEADERBOARD_SHOWN,
      );
    const pick = (attr: string, apply: (value: string) => boolean): void => {
      body.querySelectorAll<HTMLButtonElement>(`[${attr}]`).forEach((button) => {
        button.addEventListener('click', () => {
          if (apply(button.getAttribute(attr) ?? '')) void this.render('action');
        });
      });
    };
    pick('data-leaderboard-descent-delve', (value) => {
      if (value === this.descentDelve) return false;
      this.descentDelve = value;
      return true;
    });
    pick('data-leaderboard-descent-rank', (value) => {
      const next = DESCENT_RANKS.find((r) => r === value);
      if (!next || next === this.descentRank) return false;
      this.descentRank = next;
      return true;
    });
    this.focusCloseAfterPage(focus);
  }

  private worldQuestChipsHtml(): string {
    const chips = worldQuestBoardChips(resolveWorldQuestBoard(this.worldQuestBoard).id)
      .map(
        (chip) =>
          `<button type="button" class="lb-wq-chip${chip.active ? ' lb-wq-chip-active' : ''}" ` +
          `data-leaderboard-wq-board="${esc(chip.id)}" aria-pressed="${chip.active ? 'true' : 'false'}">${esc(chip.label)}</button>`,
      )
      .join('');
    return `<div class="lb-wq-chips" role="group" aria-label="${esc(t('hudChrome.leaderboard.wqBoardsLabel'))}">${chips}</div>`;
  }

  private wireWorldQuestChips(body: HTMLElement): void {
    body.querySelectorAll<HTMLButtonElement>('[data-leaderboard-wq-board]').forEach((button) => {
      button.addEventListener('click', () => {
        const next = button.dataset.leaderboardWqBoard ?? '';
        if (next === this.worldQuestBoard) return;
        this.worldQuestBoard = next;
        this.worldQuestPage = 0;
        void this.render('action');
      });
    });
  }

  private worldQuestHeaderHtml(metric: string): string {
    return (
      `<div class="lb-row lb-wq lb-head"><span class="lb-rank">${esc(t('game.leaderboard.rank'))}</span>` +
      `<span class="lb-name">${esc(t('game.leaderboard.name'))}</span>` +
      `<span class="lb-medal">${esc(t('hudChrome.leaderboard.wqMedal'))}</span>` +
      `<span class="lb-xp">${esc(metric)}</span></div>`
    );
  }

  private worldQuestRowHtml(r: WorldQuestLeaderboardRowView): string {
    const you = r.me ? ` <span class="lb-you">(${esc(t('game.leaderboard.you'))})</span>` : '';
    const medalClass = r.medal ? ` lb-medal-${r.medal}` : '';
    return (
      `<div class="lb-row lb-wq${r.me ? ' lb-mine' : ''}"><span class="lb-rank">${esc(r.rank)}</span>` +
      `<span class="lb-name">${esc(r.name)}${you}</span>` +
      `<span class="lb-medal${medalClass}">${esc(r.medalText)}</span>` +
      `<span class="lb-xp">${esc(r.metricText)}</span></div>`
    );
  }

  // ---- HTML builders (the localized DOM the pure view-model drives) ----------

  private titleHtml(realm: string): string {
    const realmTag = realm ? ` &middot; ${esc(realm)}` : '';
    return (
      `<div class="panel-title ui-win-head"><span id="leaderboard-title" class="ui-win-title">${esc(t('game.leaderboard.title'))} ` +
      `<span class="lb-subtitle ui-win-sub">${esc(t('game.leaderboard.subtitle'))}${realmTag}</span></span>` +
      `<button type="button" class="x-btn ui-x-btn" data-close aria-label="${esc(t('hudChrome.leaderboard.close'))}">${svgIcon('close')}</button></div>`
    );
  }

  // The in-flight state carries aria-busy + role=status (the lazy-load a11y
  // contract) so a screen reader announces the pending board.
  //
  // window-fill marks this as the child that absorbs the leftover height once the
  // user drags the window to a size (the resized-window fill contract in
  // src/styles/components.css). It is emitted here, not stamped once at open,
  // because every render() rebuilds the window's innerHTML from scratch.
  private loadingBodyHtml(): string {
    return `<div class="lb-body window-fill ui-card" id="lb-body-panel" role="tabpanel"><div class="lb-loading" role="status" aria-busy="true">${esc(t('game.leaderboard.loading'))}</div></div>`;
  }

  // The Players / Guilds / Daily tab bar. A WAI-ARIA role=tablist with roving
  // tabindex (0 on the active tab, -1 on the rest) and aria-selected, controlling the
  // shared #lb-body-panel tabpanel, mirroring social_window/talents_window. The
  // roving Arrow/Home/End + Enter/Space handler is wired in wireTabs.
  private tabsHtml(): string {
    const tab = (board: LeaderboardBoard, label: string): string => {
      const active = this.board === board;
      return (
        `<button type="button" role="tab" class="lb-tab ui-tab${active ? ' lb-tab-active' : ''}" ` +
        `data-leaderboard-tab="${board}" aria-selected="${active ? 'true' : 'false'}" ` +
        `tabindex="${active ? '0' : '-1'}" aria-controls="lb-body-panel">${esc(label)}</button>`
      );
    };
    return (
      `<div class="lb-tabs ui-tabs" role="tablist" aria-label="${esc(t('hudChrome.leaderboard.tabsLabel'))}">` +
      tab('players', t('hudChrome.leaderboard.tabPlayers')) +
      tab('guilds', t('hudChrome.leaderboard.tabGuilds')) +
      tab('deeds', t('hudChrome.deeds.lbTab')) +
      (this.deps.showDevBadges() ? tab('devs', t('hudChrome.leaderboard.tabDevs')) : '') +
      tab('daily', t('hudChrome.dailyRewards.leaderboard')) +
      tab('descents', t('hudChrome.leaderboard.tabDescents')) +
      tab('worldQuests', t('hudChrome.leaderboard.tabWorldQuests')) +
      `</div>`
    );
  }

  private wireTabs(el: HTMLElement): void {
    const tabs = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-leaderboard-tab]'));
    // Switch the board and re-render with focus:'tab' so the rebuilt strip puts
    // focus back on the now-active tab (selection-follows-focus) instead of letting
    // the innerHTML swap drop it to <body>. A no-op when the board is unchanged.
    // The World Quests tab launches its own rankings window when Hud wires it:
    // activation opens it, while arrowing onto it only moves focus (opening a
    // window from roving focus would yank the keyboard user out of the strip).
    const opensRankings = (next: LeaderboardBoard): boolean =>
      next === 'worldQuests' && this.worldQuestRankings() !== null;
    const switchBoard = (next: LeaderboardBoard): void => {
      if (opensRankings(next)) {
        this.close();
        this.worldQuestRankings()?.open();
        return;
      }
      if (next === this.board) return;
      this.board = next;
      void this.render('tab');
    };
    tabs.forEach((button, i) => {
      const board = button.dataset.leaderboardTab as LeaderboardBoard;
      button.addEventListener('click', () => switchBoard(board));
      button.addEventListener('keydown', (e) => {
        const ke = e as KeyboardEvent;
        const next = rovingTarget(ke.key, i, tabs.length, 'horizontal');
        if (next !== null) {
          ke.preventDefault();
          const target = tabs[next];
          if (!target) return;
          const nextBoard = target.dataset.leaderboardTab as LeaderboardBoard;
          if (opensRankings(nextBoard)) target.focus();
          else switchBoard(nextBoard);
          return;
        }
        // Enter / Space activate the focused tab. preventDefault suppresses the
        // synthesized click so the board switches (and refocuses) exactly once.
        if (ke.key === 'Enter' || ke.key === ' ') {
          ke.preventDefault();
          switchBoard(board);
        }
      });
    });
  }

  private headerHtml(): string {
    return (
      `<div class="lb-row lb-row-players lb-head"><span class="lb-rank">${esc(t('game.leaderboard.rank'))}</span>` +
      `<span class="lb-name">${esc(t('game.leaderboard.name'))}</span>` +
      `<span class="lb-lvl">${esc(t('game.leaderboard.level'))}</span>` +
      `<span class="lb-vlvl">${esc(t('game.leaderboard.vlevel'))}</span>` +
      `<span class="lb-xp">${esc(t('game.leaderboard.lifetimeXp'))}</span>` +
      `<span class="lb-deed-title">${esc(t('hudChrome.deeds.lbTitleCol'))}</span></div>`
    );
  }

  // Guild-board header: rank, guild name, member count, top member level, total
  // summed XP. Reuses the same row column classes as the player board so the two
  // tabs share one grid; the guild-specific columns get their own classes.
  private guildHeaderHtml(): string {
    return (
      `<div class="lb-row lb-row-guild lb-head"><span class="lb-rank">${esc(t('game.leaderboard.rank'))}</span>` +
      `<span class="lb-name">${esc(t('hudChrome.leaderboard.guildName'))}</span>` +
      `<span class="lb-members">${esc(t('hudChrome.leaderboard.members'))}</span>` +
      `<span class="lb-vlvl">${esc(t('hudChrome.leaderboard.topLevel'))}</span>` +
      `<span class="lb-xp">${esc(t('hudChrome.leaderboard.guildXp'))}</span></div>`
    );
  }

  // One guild entry: the bare ranked grid row. The recruiting sub-line and
  // the pledge affordance moved to the signpost guild board window; the name
  // keeps the guild's lifetime-XP colour tier (the nameplate ladder).
  private guildRowHtml(r: GuildLeaderboardRow): string {
    return (
      `<div class="lb-row lb-row-guild"><span class="lb-rank">${formatNumber(r.rank, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-name guild-tier-${r.tier}">${esc(r.name)}</span>` +
      `<span class="lb-members">${formatNumber(r.memberCount, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-vlvl">${formatNumber(r.topLevel, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-xp">${formatXp(r.totalLifetimeXp)}</span></div>`
    );
  }

  // Developer-board header: rank, contributor (GitHub login), earned tier,
  // merged PRs. Reuses the shared rank/name columns; the dev-specific columns
  // get their own classes so the grid stays aligned with the other tabs.
  private devHeaderHtml(): string {
    return (
      `<div class="lb-row lb-row-dev lb-head"><span class="lb-rank">${esc(t('game.leaderboard.rank'))}</span>` +
      `<span class="lb-name">${esc(t('hudChrome.leaderboard.devName'))}</span>` +
      `<span class="lb-dev-tier">${esc(t('hudChrome.leaderboard.devTierCol'))}</span>` +
      `<span class="lb-commits">${esc(t('hudChrome.leaderboard.mergedPrs'))}</span></div>`
    );
  }

  private devRowHtml(r: DevLeaderboardRow): string {
    const def = devTierByIndex(r.devTier);
    // The dev-tier badge glyph makes the board "visual": the rung's procedural
    // SVG sits left of the contributor's GitHub handle.
    const badge = def
      ? `<img class="lb-dev-badge" src="${devTierBadgeDataUrl(def, 32)}" alt="" draggable="false">`
      : '';
    const tierName = def ? devTierDisplayName(def) : '';
    const you = r.me ? ` <span class="lb-you">(${esc(t('game.leaderboard.you'))})</span>` : '';
    return (
      `<div class="lb-row lb-row-dev${r.me ? ' lb-mine' : ''}"><span class="lb-rank">${formatNumber(r.rank, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-name">${badge}@${esc(r.login)}${you}</span>` +
      `<span class="lb-dev-tier">${esc(tierName)}</span>` +
      `<span class="lb-commits">${formatNumber(r.mergedPrs, { maximumFractionDigits: 0 })}</span></div>`
    );
  }

  // Renown-board header: rank, chronicler (the account's highest-Renown
  // character), Renown, displayed title. Renown is the ONE ranked number on
  // the board (the completion count lives in the Book of Deeds header, never
  // on a ranked surface; issue #2044 removes the deprecated wire field).
  // Rank/name reuse the shared player-board headers; the deeds-specific
  // columns get their own classes so the grid stays aligned with the other tabs.
  private deedsHeaderHtml(): string {
    return (
      `<div class="lb-row lb-row-deeds lb-head"><span class="lb-rank">${esc(t('game.leaderboard.rank'))}</span>` +
      `<span class="lb-name">${esc(t('game.leaderboard.name'))}</span>` +
      `<span class="lb-renown">${esc(t('hudChrome.deeds.renownLabel'))}</span>` +
      `<span class="lb-deed-title">${esc(t('hudChrome.deeds.lbTitleCol'))}</span></div>`
    );
  }

  // The account-scope teaching line, VISIBLE text on every deeds-board state
  // this method owns (never a title-attr tooltip: those do not exist on
  // touch). Explains the one sanctioned scope difference from the Book: the
  // board unions each deed once across an account's characters.
  private deedsScopeNoteHtml(): string {
    return `<div class="lb-scope-note">${esc(t('hudChrome.deeds.lbScopeNote'))}</div>`;
  }

  private deedsRowHtml(r: DeedsLeaderboardRow): string {
    // The class rides as a tooltip on the name, the player-board pattern; the
    // realm tag is always shown (the board is global). The title is a deed id
    // in the view-model; deedTitleText localizes it and returns '' for an
    // unknown or title-less id, which renders as an empty cell.
    const clsTitle = r.knownClass ? ` title="${esc(classDisplayName(r.cls))}"` : '';
    const you = r.me ? ` <span class="lb-you">(${esc(t('game.leaderboard.you'))})</span>` : '';
    const titleText = r.title ? deedTitleText(r.title) : '';
    return (
      `<div class="lb-row lb-row-deeds${r.me ? ' lb-mine' : ''}"><span class="lb-rank">${formatNumber(r.rank, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-name"${clsTitle}>${esc(r.name)}${you} <span class="lb-realm">${esc(r.realm)}</span></span>` +
      `<span class="lb-renown">${formatNumber(r.renown, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-deed-title">${esc(titleText)}</span></div>`
    );
  }

  // The viewer's own account standing, server-resolved (present only for an
  // authenticated caller who is on the board). The pure core already decided
  // the arm ('account' carries the board-scored Renown a single-character
  // player can verify against their Book; 'rank' is the old-server
  // fallback); this only maps each kind to its t() key.
  private deedsSelfHtml(self: DeedsLeaderboardSelfLine | null): string {
    if (!self) return '';
    const rank = formatNumber(self.rank, { maximumFractionDigits: 0 });
    const percent = formatNumber(self.topPercent, { maximumFractionDigits: 0 });
    const line =
      self.kind === 'account'
        ? t('hudChrome.deeds.lbSelfAccount', {
            rank,
            percent,
            renown: formatNumber(self.renown, { maximumFractionDigits: 0 }),
          })
        : t('hudChrome.deeds.lbSelfRank', { rank, percent });
    return `<div class="lb-self lb-standing">${esc(line)}</div>`;
  }

  private dailyHeaderHtml(): string {
    return (
      `<div class="lb-row lb-daily lb-head"><span class="lb-rank">${esc(t('game.leaderboard.rank'))}</span>` +
      `<span class="lb-name">${esc(t('game.leaderboard.name'))}</span>` +
      `<span class="lb-xp">${esc(t('hudChrome.dailyRewards.score'))}</span></div>`
    );
  }

  private dailyTotalHtml(total: number): string {
    const key =
      total === 1 ? 'hudChrome.dailyRewards.totalPlayer' : 'hudChrome.dailyRewards.totalPlayers';
    return `<div class="lb-total">${esc(t(key, { count: formatNumber(total, { maximumFractionDigits: 0 }) }))}</div>`;
  }

  private dailyRowHtml(r: DailyRewardStatus['leaderboard'][number]): string {
    const you = r.me ? ` <span class="lb-you">(${esc(t('game.leaderboard.you'))})</span>` : '';
    return (
      `<div class="lb-row lb-daily${r.me ? ' lb-mine' : ''}"><span class="lb-rank">${formatNumber(r.rank, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-name">${esc(r.name)}${you}</span>` +
      `<span class="lb-xp">${formatNumber(r.points, { maximumFractionDigits: 0 })}</span></div>`
    );
  }

  private rowHtml(r: LeaderboardRow): string {
    // &starf; renders the prestige star without a literal symbol glyph in source.
    const star =
      r.prestigeRank > 0
        ? `<span class="lb-prestige" title="${esc(t('hudChrome.leaderboard.prestigeTitle', { rank: formatNumber(r.prestigeRank, { maximumFractionDigits: 0 }) }))}">&starf;${formatNumber(r.prestigeRank, { maximumFractionDigits: 0 })}</span> `
        : '';
    const title = r.knownClass ? ` title="${esc(classDisplayName(r.cls))}"` : '';
    const you = r.me ? ` <span class="lb-you">(${esc(t('game.leaderboard.you'))})</span>` : '';
    // The Renown-tab title-cell treatment: a deed id in the view-model,
    // localized here; '' (untitled/stale) renders an empty cell.
    const deedTitle = r.title ? deedTitleText(r.title) : '';
    return (
      `<div class="lb-row lb-row-players${r.me ? ' lb-mine' : ''}"><span class="lb-rank">${formatNumber(r.rank, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-name"${title}>${star}${esc(r.name)}${guildTagHtml(r.guild, 'lb-guild')}${you}</span>` +
      `<span class="lb-lvl">${formatNumber(r.level, { maximumFractionDigits: 0 })}</span><span class="lb-vlvl">${formatNumber(r.virtualLevel, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-xp">${formatXp(r.lifetimeXp)}</span>` +
      `<span class="lb-deed-title">${esc(deedTitle)}</span></div>`
    );
  }

  // The sticky "your standing" pill: the viewer's ranked row when it is on this
  // page, else their off-page standing with the placeholder rank. The compact
  // pill hides the level, virtual level and title cells; they stay in the
  // markup so the row keeps the players grid variant the source pins read.
  // &mdash; is the unranked-rank placeholder, kept as an entity so the source
  // carries no literal em dash (project style rule).
  private stickyHtml(standing: (LeaderboardStanding & { rank: number | null }) | null): string {
    if (!standing) return '';
    const rankCell =
      standing.rank === null
        ? '&mdash;'
        : formatNumber(standing.rank, { maximumFractionDigits: 0 });
    // The Renown-tab title-cell treatment, mirroring rowHtml: a deed id in the
    // view-model, localized here; '' (untitled/stale) renders an empty cell.
    const deedTitle = standing.title ? deedTitleText(standing.title) : '';
    return (
      `<div class="lb-sticky lb-standing">${this.standingLabelHtml()}<div class="lb-row lb-row-players lb-mine"><span class="lb-rank">${rankCell}</span>` +
      `<span class="lb-name">${esc(standing.name)}${guildTagHtml(standing.guild, 'lb-guild')} <span class="lb-you">(${esc(t('game.leaderboard.you'))})</span></span>` +
      `<span class="lb-lvl">${formatNumber(standing.level, { maximumFractionDigits: 0 })}</span><span class="lb-vlvl">${formatNumber(standing.virtualLevel, { maximumFractionDigits: 0 })}</span>` +
      `<span class="lb-xp">${formatXp(standing.lifetimeXp)}</span>` +
      `<span class="lb-deed-title">${esc(deedTitle)}</span></div></div>`
    );
  }

  // The shared top-three podium (leaderboard_podium_html.ts), first page only.
  private podiumHtml(slots: PodiumSlotHtml[]): string {
    return podiumHtml(slots, t('hudChrome.leaderboard.podiumLabel'));
  }

  // The viewer's own row pinned under the list, in the sticky standing bar the
  // players tab uses; '' when the viewer is not on this page.
  private standingHtml(rowHtml: string): string {
    return rowHtml
      ? `<div class="lb-sticky lb-standing">${this.standingLabelHtml()}${rowHtml}</div>`
      : '';
  }

  // The compact bar's lead-in ("Your Standing"), so the pinned row reads as the
  // viewer's own summary and not as a repeated ladder row.
  private standingLabelHtml(): string {
    return `<span class="lb-standing-label">${esc(t('game.leaderboard.yourRank'))}</span>`;
  }

  // Prev/Next pager, mirroring the World Market browse pager (it reuses the same
  // generic, fully-localized page strings). Empty when the board fits on one page.
  private pagerHtml(pager: LeaderboardPager | null): string {
    if (!pager) return '';
    const current = formatNumber(pager.page + 1, { maximumFractionDigits: 0 });
    const total = formatNumber(pager.pageCount, { maximumFractionDigits: 0 });
    const status = t('itemUi.market.pageStatus', { current, total });
    return (
      `<div class="lb-pager">` +
      `<button type="button" class="lb-page-btn ui-btn" data-leaderboard-page="prev"${pager.prevDisabled ? ' disabled' : ''}>${esc(t('itemUi.market.pagePrev'))}</button>` +
      `<span class="lb-page-status">${esc(status)}</span>` +
      `<button type="button" class="lb-page-btn ui-btn" data-leaderboard-page="next"${pager.nextDisabled ? ' disabled' : ''}>${esc(t('itemUi.market.pageNext'))}</button>` +
      `</div>`
    );
  }

  private wirePager(body: HTMLElement, focus: FocusTarget): void {
    body.querySelectorAll<HTMLButtonElement>('[data-leaderboard-page]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.disabled) return;
        const forward = button.dataset.leaderboardPage === 'next';
        this.page += forward ? 1 : -1;
        if (this.page < 0) this.page = 0;
        void this.render(forward ? 'next' : 'prev');
      });
    });
    // Keyboard focus-return after an async page change: land on the control just
    // activated when it survives (still enabled), else the close button, so the
    // keyboard user is never dumped back to <body>.
    if (focus === 'prev' || focus === 'next') {
      const wanted = body.querySelector<HTMLButtonElement>(`[data-leaderboard-page="${focus}"]`);
      if (wanted && !wanted.disabled) wanted.focus();
      else this.focusCloseAfterPage(focus);
    }
  }

  // After an async swap that destroyed the activated control (a page change
  // with no pager in the error / empty / single-page states), keep keyboard
  // focus inside the window by landing it on the close button rather than
  // letting it fall to <body> (WCAG 2.4.3).
  private focusCloseAfterPage(focus: FocusTarget): void {
    if (focus !== 'prev' && focus !== 'next' && focus !== 'action') return;
    (this.deps.root().querySelector('[data-close]') as HTMLElement | null)?.focus();
  }
}
