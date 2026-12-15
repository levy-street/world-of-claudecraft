// The K window's Fishing Tournament tab body (the Master Baiter Invitational): the
// three rows the tab shows, top to bottom: the current score (the live heat,
// else the open weekend's standings so far), the latest winners, and the
// all-time scoreboard, plus the viewer's token purse and where to spend it (the
// shop is its own window at the Tournament Master, src/ui/hud/fishing_tournament/).
// A pure string builder over
// the IWorld board (sim/fishing_tournament/board.ts); the leaderboard window owns
// the fetch and paints what this returns. Rows reuse the Renown board's
// four-column grid (place, name, number, number).

import type { FishingTournamentBoard, FishingTournamentRow } from '../sim/fishing_tournament/board';
import { esc } from './esc';
import { formatTournamentPounds } from './fishing_tournament_log';
import { formatDateTime, formatNumber, t } from './i18n';

const int = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
const pounds = (cg: number) =>
  t('hudChrome.fishingTournament.pounds', { weight: formatTournamentPounds(cg) });

/** "2026-12-05" as the viewer's own short date. */
function weekendDate(weekendId: string): string {
  const [y, m, d] = weekendId.split('-').map(Number);
  if (!y || !m || !d) return weekendId;
  return formatDateTime(Date.UTC(y, m - 1, d, 12), { dateStyle: 'medium', timeZone: 'UTC' });
}

/** The next heat's start in the viewer's own time zone. */
export function nextHeatLocalTime(startMs: number): string {
  return formatDateTime(startMs, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function head(last: string): string {
  return (
    `<div class="lb-row lb-row-deeds lb-head"><span class="lb-rank">${esc(t('hudChrome.fishingTournament.colPlace'))}</span>` +
    `<span class="lb-name">${esc(t('hudChrome.fishingTournament.colAngler'))}</span>` +
    `<span class="lb-renown">${esc(t('hudChrome.fishingTournament.colWeight'))}</span>` +
    `<span class="lb-deed-title">${esc(last)}</span></div>`
  );
}

function row(r: FishingTournamentRow, last: string, mine = false): string {
  return (
    `<div class="lb-row lb-row-deeds${mine ? ' lb-mine' : ''}"><span class="lb-rank">${int(r.rank)}</span>` +
    `<span class="lb-name">${esc(r.name)}</span>` +
    `<span class="lb-renown">${esc(pounds(r.totalCg))}</span>` +
    `<span class="lb-deed-title">${esc(last)}</span></div>`
  );
}

function standingsHtml(leaders: FishingTournamentRow[], self: FishingTournamentRow | null): string {
  if (leaders.length === 0) {
    return `<div class="lb-empty">${esc(t('hudChrome.fishingTournament.noScores'))}</div>`;
  }
  const listed = leaders.map((r) => row(r, '')).join('');
  const own =
    self && !leaders.some((r) => r.rank === self.rank)
      ? `<div class="lb-standing">${row(self, t('hudChrome.fishingTournament.yourPlace', { place: int(self.rank) }), true)}</div>`
      : '';
  return head('') + listed + own;
}

function section(title: string, note: string, body: string): string {
  return (
    `<section class="lb-ft-section"><h3 class="lb-ft-heading">${esc(title)}</h3>` +
    (note ? `<div class="lb-scope-note">${esc(note)}</div>` : '') +
    body +
    '</section>'
  );
}

export function fishingTournamentBoardHtml(board: FishingTournamentBoard): string {
  // The host clock decides the next heat; offline there is none to show.
  const next = board.nextHeatStartMs === null ? '' : nextHeatLocalTime(board.nextHeatStartMs);
  let current: string;
  if (board.live) {
    const minutes = Math.max(1, Math.ceil(board.live.endsInSec / 60));
    current = section(
      t('hudChrome.fishingTournament.rowCurrent'),
      t('hudChrome.fishingTournament.liveHeat', {
        heat: board.live.heatIndex + 1,
        time: formatNumber(minutes, { style: 'unit', unit: 'minute', unitDisplay: 'short' }),
      }),
      standingsHtml(board.live.leaders, board.live.self),
    );
  } else if (board.weekend) {
    current = section(
      t('hudChrome.fishingTournament.rowCurrent'),
      t('hudChrome.fishingTournament.weekendSoFar', {
        date: weekendDate(board.weekend.weekendId),
        time: next,
      }),
      standingsHtml(board.weekend.leaders, board.weekend.self),
    );
  } else {
    current = section(
      t('hudChrome.fishingTournament.rowCurrent'),
      next ? t('hudChrome.fishingTournament.nextHeat', { time: next }) : '',
      `<div class="lb-empty">${esc(t('hudChrome.fishingTournament.noScores'))}</div>`,
    );
  }
  const winners = board.latest
    ? section(
        t('hudChrome.fishingTournament.rowWinners'),
        t('hudChrome.fishingTournament.winnersOf', {
          date: weekendDate(board.latest.weekendId),
          count: int(board.latest.entrants),
        }),
        head(t('hudChrome.fishingTournament.colTokens')) +
          board.latest.winners.map((w) => row(w, int(w.tokens ?? 0))).join(''),
      )
    : section(
        t('hudChrome.fishingTournament.rowWinners'),
        '',
        `<div class="lb-empty">${esc(t('hudChrome.fishingTournament.noWinners'))}</div>`,
      );
  const overall =
    board.overall.length > 0
      ? head(t('hudChrome.fishingTournament.colTokens')) +
        board.overall
          .map((o) =>
            row(
              { rank: o.rank, name: o.name, totalCg: o.bestCg },
              `${int(o.tokensEarned)} (${t('hudChrome.fishingTournament.colWins')} ${int(o.wins)})`,
            ),
          )
          .join('')
      : `<div class="lb-empty">${esc(t('hudChrome.fishingTournament.noOverall'))}</div>`;
  const purse = board.self
    ? `<div class="lb-scope-note lb-ft-purse">${esc(t('hudChrome.fishingTournament.yourTokens', { count: int(board.self.tokens) }))} ${esc(t('hudChrome.fishingTournament.shopVisit'))}</div>`
    : '';
  return (
    `<div class="lb-scope-note">${esc(t('hudChrome.fishingTournament.schedule'))}</div>` +
    purse +
    current +
    winners +
    section(t('hudChrome.fishingTournament.rowOverall'), '', overall)
  );
}
