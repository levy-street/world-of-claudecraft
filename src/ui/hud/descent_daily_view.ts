// Today's Daily board as the delve board shows it: the
// top runs, deepest first then fastest, and the viewer's own best when it sits
// below them. One loader per menu fetches each board once per opening of the
// menu and repaints it when the answer lands; the menu clears it on open, so the
// loader needs no clock.

import { ENDLESS_MILESTONES } from '../../sim/content/delves/escalation';
import type {
  DescentDailyBoardPage,
  DescentDailyEntry,
  DescentEndlessBoardPage,
  IWorld,
} from '../../world_api';
import { descentTierBadgeDataUrl, descentTierForBest, descentTierName } from '../descent_tier';
import { esc } from '../esc';
import { formatNumber, t } from '../i18n';

/** Rows the menus show before "your best". */
export const DESCENT_DAILY_SHOWN = 5;
/** Rows the Leaderboard window's Descents tab shows before "your best". */
export const DESCENT_LEADERBOARD_SHOWN = 10;

/** A run's clock: m:ss, or h:mm:ss past the hour (the rift tracker's templates). */
export function descentDailyClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const two = (n: number): string => formatNumber(n, { minimumIntegerDigits: 2 });
  if (s >= 3600) {
    return t('hudChrome.riftTracker.clockHms', {
      hours: formatNumber(Math.floor(s / 3600)),
      minutes: two(Math.floor((s % 3600) / 60)),
      seconds: two(s % 60),
    });
  }
  return t('hudChrome.riftTracker.clockMs', {
    minutes: formatNumber(Math.floor(s / 60)),
    seconds: two(s % 60),
  });
}

/** "Cleared in 12:40" or "3 of 6 floors in 4:12". */
export function descentDailyResult(entry: DescentDailyEntry, weekly = false): string {
  const time = descentDailyClock(entry.seconds);
  // A Weekly runs on into Endless, so its depth has no "of N".
  if (weekly) {
    return t('hudChrome.descentExtras.weeklyResult', { depth: formatNumber(entry.depth), time });
  }
  if (entry.cleared) return t('hudChrome.descentDaily.cleared', { time });
  return t('hudChrome.descentDaily.depth', {
    depth: formatNumber(entry.depth),
    floors: formatNumber(entry.floors),
    time,
  });
}

function rowHtml(entry: DescentDailyEntry, self: boolean, weekly: boolean): string {
  return (
    `<li class="descent-daily-row${self ? ' self' : ''}">` +
    `<span class="descent-daily-rank">${esc(formatNumber(entry.rank))}</span>` +
    `<span class="descent-daily-name">${esc(entry.name)}</span>` +
    `<span class="descent-daily-result">${esc(descentDailyResult(entry, weekly))}</span></li>`
  );
}

/** The board block; `page` null while the first read is in flight. */
export function descentDailyBoardHtml(
  page: DescentDailyBoardPage | null,
  viewer: string,
  shown = DESCENT_DAILY_SHOWN,
  weekly = false,
): string {
  const heading = weekly
    ? t('hudChrome.descentExtras.weeklyBoardTitle')
    : t('hudChrome.descentDaily.boardTitle');
  const title = `<div class="descent-daily-title">${esc(heading)}</div>`;
  if (!page) {
    return `<div class="descent-daily-board">${title}<div class="quest-muted">${esc(t('hudChrome.descentDaily.loading'))}</div></div>`;
  }
  if (page.leaders.length === 0) {
    return `<div class="descent-daily-board">${title}<div class="quest-muted">${esc(weekly ? t('hudChrome.descentExtras.weeklyEmpty') : t('hudChrome.descentDaily.empty'))}</div></div>`;
  }
  const me = viewer.toLowerCase();
  const rows = page.leaders
    .slice(0, shown)
    .map((entry) => rowHtml(entry, entry.name.toLowerCase() === me, weekly))
    .join('');
  const selfBelow =
    page.self && page.self.rank > shown
      ? `<div class="descent-daily-you">${esc(t('hudChrome.descentDaily.yourBest', { rank: formatNumber(page.self.rank), result: descentDailyResult(page.self, weekly) }))}</div>`
      : '';
  const note = page.personal
    ? `<div class="quest-muted">${esc(t('hudChrome.descentDaily.offline'))}</div>`
    : '';
  return `<div class="descent-daily-board">${title}<ol class="descent-daily-list">${rows}</ol>${selfBelow}${note}</div>`;
}

/** Fetches one menu's boards (Daily or Endless) and repaints the menu when an answer lands. */
export class DescentBoardLoader<T> {
  private readonly pages = new Map<string, T>();
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly fetchBoard: (board: string, viewer: string) => Promise<T>,
    private readonly empty: (board: string) => T,
    private readonly repaint: () => void,
  ) {}

  /** Forget every cached board, so the next read fetches it fresh (the menu calls this on open). */
  refresh(): void {
    this.pages.clear();
  }

  /** The cached board (null until the first answer); starts a read when none is cached. */
  page(board: string, viewer: string): T | null {
    const hit = this.pages.get(board);
    if (hit === undefined && !this.inFlight.has(board)) {
      this.inFlight.add(board);
      void this.fetchBoard(board, viewer)
        .then((page) => {
          this.pages.set(board, page);
        })
        .catch(() => {
          // Never retry in a loop: a failed read shows an empty board until the menu reopens.
          this.pages.set(board, this.empty(board));
        })
        .finally(() => {
          this.inFlight.delete(board);
          this.repaint();
        });
    }
    return hit ?? null;
  }
}

/** A menu's Daily boards. */
export function dailyBoardLoader(
  world: () => Pick<IWorld, 'descentDailyLeaderboard'>,
  repaint: () => void,
): DescentBoardLoader<DescentDailyBoardPage> {
  return new DescentBoardLoader(
    (board, viewer) => world().descentDailyLeaderboard(board, viewer),
    (board) => ({ board, day: '', leaders: [], total: 0, self: null }),
    repaint,
  );
}

/** A menu's Endless boards. */
export function endlessBoardLoader(
  world: () => Pick<IWorld, 'descentEndlessLeaderboard'>,
  repaint: () => void,
): DescentBoardLoader<DescentEndlessBoardPage> {
  return new DescentBoardLoader(
    (board, viewer) => world().descentEndlessLeaderboard(board, viewer),
    (board) => ({ board, leaders: [], total: 0, self: null }),
    repaint,
  );
}

/** The all-time Endless board block: top runs by last floor completed. */
/** The Endless milestone a depth has passed (25, 50, 75, 100, 250), for the board's
 *  badge; 0 below the first. */
export function endlessBadgeDepth(depth: number): number {
  let at = 0;
  for (const m of ENDLESS_MILESTONES) if (depth >= m.depth) at = m.depth;
  return at;
}

function endlessBadgeHtml(depth: number): string {
  const tier = descentTierForBest(depth);
  if (!tier) return '';
  const label = t('hudChrome.descentSigil.tooltip', {
    name: descentTierName(tier),
    depth: formatNumber(depth),
  });
  return `<img class="descent-sigil-img" src="${descentTierBadgeDataUrl(tier, 32)}" alt="${esc(label)}" title="${esc(label)}" draggable="false">`;
}

export function descentEndlessBoardHtml(
  page: DescentEndlessBoardPage | null,
  viewer: string,
  shown = DESCENT_DAILY_SHOWN,
): string {
  const title = `<div class="descent-daily-title">${esc(t('hudChrome.endless.boardTitle'))}</div>`;
  if (!page) {
    return `<div class="descent-daily-board">${title}<div class="quest-muted">${esc(t('hudChrome.descentDaily.loading'))}</div></div>`;
  }
  if (page.leaders.length === 0) {
    return `<div class="descent-daily-board">${title}<div class="quest-muted">${esc(t('hudChrome.endless.empty'))}</div></div>`;
  }
  const me = viewer.toLowerCase();
  const floor = (depth: number): string =>
    t('hudChrome.endless.floor', { depth: formatNumber(depth) });
  const rows = page.leaders
    .slice(0, shown)
    .map(
      (entry) =>
        `<li class="descent-daily-row${entry.name.toLowerCase() === me ? ' self' : ''}">` +
        `<span class="descent-daily-rank">${esc(formatNumber(entry.rank))}</span>` +
        `<span class="descent-daily-name">${endlessBadgeHtml(entry.depth)}${esc(entry.name)}</span>` +
        `<span class="descent-daily-result">${esc(floor(entry.depth))}</span></li>`,
    )
    .join('');
  const selfBelow =
    page.self && page.self.rank > shown
      ? `<div class="descent-daily-you">${esc(t('hudChrome.descentDaily.yourBest', { rank: formatNumber(page.self.rank), result: floor(page.self.depth) }))}</div>`
      : '';
  const note = page.personal
    ? `<div class="quest-muted">${esc(t('hudChrome.descentDaily.offline'))}</div>`
    : '';
  return `<div class="descent-daily-board">${title}<ol class="descent-daily-list">${rows}</ol>${selfBelow}${note}</div>`;
}
