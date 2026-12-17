// Today's Daily board as the delve board and the rift portal menu show it: the
// top runs, deepest first then fastest, and the viewer's own best when it sits
// below them. One loader per menu fetches each board at most once per refresh
// window and repaints its menu when the answer lands.

import type { DescentDailyBoardPage, DescentDailyEntry, IWorld } from '../../world_api';
import { esc } from '../esc';
import { formatNumber, t } from '../i18n';

/** Rows the menus show before "your best". */
export const DESCENT_DAILY_SHOWN = 5;
const REFRESH_MS = 30_000;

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
export function descentDailyResult(entry: DescentDailyEntry): string {
  const time = descentDailyClock(entry.seconds);
  if (entry.cleared) return t('hudChrome.descentDaily.cleared', { time });
  return t('hudChrome.descentDaily.depth', {
    depth: formatNumber(entry.depth),
    floors: formatNumber(entry.floors),
    time,
  });
}

function rowHtml(entry: DescentDailyEntry, self: boolean): string {
  return (
    `<li class="descent-daily-row${self ? ' self' : ''}">` +
    `<span class="descent-daily-rank">${esc(formatNumber(entry.rank))}</span>` +
    `<span class="descent-daily-name">${esc(entry.name)}</span>` +
    `<span class="descent-daily-result">${esc(descentDailyResult(entry))}</span></li>`
  );
}

/** The board block; `page` null while the first read is in flight. */
export function descentDailyBoardHtml(page: DescentDailyBoardPage | null, viewer: string): string {
  const title = `<div class="descent-daily-title">${esc(t('hudChrome.descentDaily.boardTitle'))}</div>`;
  if (!page) {
    return `<div class="descent-daily-board">${title}<div class="quest-muted">${esc(t('hudChrome.descentDaily.loading'))}</div></div>`;
  }
  if (page.leaders.length === 0) {
    return `<div class="descent-daily-board">${title}<div class="quest-muted">${esc(t('hudChrome.descentDaily.empty'))}</div></div>`;
  }
  const me = viewer.toLowerCase();
  const shown = page.leaders.slice(0, DESCENT_DAILY_SHOWN);
  const rows = shown.map((entry) => rowHtml(entry, entry.name.toLowerCase() === me)).join('');
  const selfBelow =
    page.self && page.self.rank > DESCENT_DAILY_SHOWN
      ? `<div class="descent-daily-you">${esc(t('hudChrome.descentDaily.yourBest', { rank: formatNumber(page.self.rank), result: descentDailyResult(page.self) }))}</div>`
      : '';
  const note = page.personal
    ? `<div class="quest-muted">${esc(t('hudChrome.descentDaily.offline'))}</div>`
    : '';
  return `<div class="descent-daily-board">${title}<ol class="descent-daily-list">${rows}</ol>${selfBelow}${note}</div>`;
}

/** Fetches one menu's boards and repaints the menu when an answer lands. */
export class DescentDailyLoader {
  private readonly pages = new Map<string, { page: DescentDailyBoardPage; at: number }>();
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly world: () => Pick<IWorld, 'descentDailyLeaderboard'>,
    private readonly repaint: () => void,
  ) {}

  /** The cached board (null until the first answer); starts a read when stale. */
  page(board: string, viewer: string): DescentDailyBoardPage | null {
    const hit = this.pages.get(board);
    if ((!hit || Date.now() - hit.at > REFRESH_MS) && !this.inFlight.has(board)) {
      this.inFlight.add(board);
      void this.world()
        .descentDailyLeaderboard(board, viewer)
        .then((page) => {
          this.pages.set(board, { page, at: Date.now() });
        })
        .catch(() => {
          // Never retry in a loop: a failed read shows an empty board until the next window.
          const empty = { board, day: '', leaders: [], total: 0, self: null };
          this.pages.set(board, { page: empty, at: Date.now() });
        })
        .finally(() => {
          this.inFlight.delete(board);
          this.repaint();
        });
    }
    return hit?.page ?? null;
  }
}
