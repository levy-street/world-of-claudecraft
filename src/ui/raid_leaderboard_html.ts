// The Raids tab's markup: the players / guilds switch, the scoring note, the
// header and ladder rows, and the podium card. Emit-only string builders the
// leaderboard window (leaderboard_window.ts) composes; the row model comes
// from the pure core (raid_leaderboard_view.ts). Every player-authored value
// (character and guild names) passes through esc().
//
// One grid for both boards (.lb-row-raids): rank, name, a middle cell (level
// on the players board, members on the guilds board), normal kills, heroic
// kills, and the ranked Raid Score.
import type { RaidBoardKind } from '../sim/raid_board';
import { RAID_HEROIC_WEIGHT } from '../sim/raid_board';
import { classDisplayName } from './entity_i18n';
import { esc } from './esc';
import { guildTagHtml } from './guild_tag';
import { formatNumber, t } from './i18n';
import type { PodiumSlotHtml } from './leaderboard_podium_html';
import type { PodiumSlot } from './leaderboard_podium_view';
import type { RaidBoardSwitchButton, RaidLeaderboardRow } from './raid_leaderboard_view';

function whole(value: number): string {
  return formatNumber(value, { maximumFractionDigits: 0 });
}

function youHtml(me: boolean): string {
  return me ? ` <span class="lb-you">(${esc(t('game.leaderboard.you'))})</span>` : '';
}

function boardLabel(board: RaidBoardKind): string {
  return board === 'players'
    ? t('hudChrome.leaderboard.tabPlayers')
    : t('hudChrome.leaderboard.tabGuilds');
}

/** The two-button board switch (a pressed-state toggle group, the World
 *  Quests chip strip's shape and classes). */
export function raidBoardSwitchHtml(buttons: readonly RaidBoardSwitchButton[]): string {
  const chips = buttons
    .map(
      (b) =>
        `<button type="button" class="lb-wq-chip lb-raid-chip${b.active ? ' lb-wq-chip-active' : ''}" ` +
        `data-leaderboard-raid-board="${b.board}" aria-pressed="${b.active ? 'true' : 'false'}">${esc(boardLabel(b.board))}</button>`,
    )
    .join('');
  return `<div class="lb-wq-chips" role="group" aria-label="${esc(t('hudChrome.leaderboard.raidBoardsLabel'))}">${chips}</div>`;
}

/** The visible scoring rule (never a title tooltip: those do not exist on
 *  touch), plus the guild rule on the guilds board. */
export function raidScoringNoteHtml(board: RaidBoardKind): string {
  const rule = t('hudChrome.leaderboard.raidScoringNote', { weight: whole(RAID_HEROIC_WEIGHT) });
  // The guild rule is its own line, never joined with a literal space (wrong
  // for CJK typography between two full sentences).
  const guild =
    board === 'guilds'
      ? `<div class="lb-scope-note">${esc(t('hudChrome.leaderboard.raidGuildNote'))}</div>`
      : '';
  return `<div class="lb-scope-note">${esc(rule)}</div>${guild}`;
}

export function raidHeaderHtml(board: RaidBoardKind): string {
  const name =
    board === 'players' ? t('game.leaderboard.name') : t('hudChrome.leaderboard.guildName');
  const middle =
    board === 'players' ? t('game.leaderboard.level') : t('hudChrome.leaderboard.members');
  return (
    `<div class="lb-row lb-row-raids lb-head"><span class="lb-rank">${esc(t('game.leaderboard.rank'))}</span>` +
    `<span class="lb-name">${esc(name)}</span>` +
    `<span class="lb-raid-mid">${esc(middle)}</span>` +
    `<span class="lb-raid-normal">${esc(t('hudChrome.leaderboard.raidNormal'))}</span>` +
    `<span class="lb-raid-heroic">${esc(t('hudChrome.leaderboard.raidHeroic'))}</span>` +
    `<span class="lb-xp">${esc(t('hudChrome.leaderboard.raidScore'))}</span></div>`
  );
}

function middleText(r: RaidLeaderboardRow): string {
  if (r.memberCount !== null) return whole(r.memberCount);
  return r.level !== null ? whole(r.level) : '';
}

export function raidRowHtml(r: RaidLeaderboardRow): string {
  // The class rides as a tooltip on the name, the player-board pattern.
  const cls = r.cls ? ` title="${esc(classDisplayName(r.cls))}"` : '';
  return (
    `<div class="lb-row lb-row-raids${r.me ? ' lb-mine' : ''}"><span class="lb-rank">${whole(r.rank)}</span>` +
    `<span class="lb-name"${cls}>${esc(r.name)}${guildTagHtml(r.guild, 'lb-guild')}${youHtml(r.me)}</span>` +
    `<span class="lb-raid-mid">${esc(middleText(r))}</span>` +
    `<span class="lb-raid-normal">${whole(r.normalClears)}</span>` +
    `<span class="lb-raid-heroic">${whole(r.heroicClears)}</span>` +
    `<span class="lb-xp">${whole(r.score)}</span></div>`
  );
}

function statHtml(label: string, value: string): string {
  return `<span class="lbp-stat"><span class="lbp-stat-label">${esc(label)}</span> <span class="lbp-stat-value">${esc(value)}</span></span>`;
}

/** One podium card: the score is the big number, the kill split the detail. */
export function raidPodiumSlot(slot: PodiumSlot<RaidLeaderboardRow>): PodiumSlotHtml {
  const base = { place: slot.place, rankText: slot.rankText };
  const row = slot.entry;
  if (!row) {
    return {
      ...base,
      filled: false,
      me: false,
      nameHtml: esc(t('hudChrome.leaderboard.unclaimed')),
      metricHtml: '',
      detailHtml: '',
    };
  }
  const cls = row.cls ? ` title="${esc(classDisplayName(row.cls))}"` : '';
  return {
    ...base,
    filled: true,
    me: row.me,
    nameHtml: `<span${cls}>${esc(row.name)}${youHtml(row.me)}${guildTagHtml(row.guild, 'lb-guild')}</span>`,
    metricHtml: esc(whole(row.score)),
    detailHtml:
      statHtml(t('hudChrome.leaderboard.raidNormal'), whole(row.normalClears)) +
      statHtml(t('hudChrome.leaderboard.raidHeroic'), whole(row.heroicClears)),
  };
}
