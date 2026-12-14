// Pure, host-agnostic view model for the leaderboard window's Raids tab.
//
// The pure-core half of the pure-core + thin-painter split (siblings:
// leaderboard_view.ts, guild_leaderboard_view.ts). ASYNC-FREE and
// DOM/i18n-free: it maps an already-resolved RaidLeaderboardPage (or an
// explicit loading / error discriminator) to a render model the painter
// (raid_leaderboard_html.ts, driven by leaderboard_window.ts) localizes. The
// tab carries a two-way switch (players / guilds); which side is active is
// window state, and this core only says what each switch button shows.
//
// The offline Sim ranks no raids, so an offline window always lands on the
// empty state; the online ClientWorld page has already been re-validated by
// src/net/raid_board_wire.ts.

import { CLASSES } from '../sim/data';
import type { RaidBoardKind } from '../sim/raid_board';
import type { PlayerClass } from '../sim/types';
import type { RaidLeaderboardPage } from '../world_api';
import type { LeaderboardPager } from './leaderboard_view';

/** The order the switch shows its two boards in. */
export const RAID_BOARD_KINDS: readonly RaidBoardKind[] = ['players', 'guilds'];

/** The board the Raids tab opens on. */
export const DEFAULT_RAID_BOARD: RaidBoardKind = 'players';

/** Who the viewer is, to flag their own character or guild. */
export interface RaidBoardViewer {
  name: string;
  /** The viewer's guild name; '' or null when unguilded. */
  guild: string | null;
}

/** One ranked row. The players-only and guilds-only cells are null on the
 *  other board, so the painter never guesses which board a row is from. */
export interface RaidLeaderboardRow {
  rank: number;
  name: string;
  score: number;
  normalClears: number;
  heroicClears: number;
  /** Players board: the class id, null when absent or unknown. */
  cls: PlayerClass | null;
  /** Players board: the character's level, null when absent. */
  level: number | null;
  /** Players board: the guild tag, null when unguilded. */
  guild: string | null;
  /** Guilds board: the eligible member count, null on the players board. */
  memberCount: number | null;
  /** The viewer's own character (players) or own guild (guilds). */
  me: boolean;
}

export type RaidLeaderboardView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'empty'; board: RaidBoardKind }
  | {
      kind: 'ranked';
      board: RaidBoardKind;
      rows: RaidLeaderboardRow[];
      pager: LeaderboardPager | null;
      /** The server clamps the requested page; the painter mirrors it back. */
      page: number;
    };

export type RaidLeaderboardInput =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'page'; page: RaidLeaderboardPage; viewer: RaidBoardViewer };

/** One switch button: which board it selects and whether it is active. */
export interface RaidBoardSwitchButton {
  board: RaidBoardKind;
  active: boolean;
}

/** The switch's buttons, in display order, for the active board. */
export function raidBoardSwitch(active: RaidBoardKind): RaidBoardSwitchButton[] {
  return RAID_BOARD_KINDS.map((board) => ({ board, active: board === active }));
}

/** Build the Raids-tab view-model. The page's own `kind` decides which board
 *  the rows belong to (never the window's current switch, which may have
 *  moved while the read was in flight). */
export function buildRaidLeaderboardView(input: RaidLeaderboardInput): RaidLeaderboardView {
  if (input.kind === 'loading') return { kind: 'loading' };
  if (input.kind === 'error') return { kind: 'error' };
  const { page, viewer } = input;
  const board = page.kind;
  if (page.leaders.length === 0) return { kind: 'empty', board };
  const viewerGuild = viewer.guild ? viewer.guild : null;
  const rows: RaidLeaderboardRow[] = page.leaders.map((e) => ({
    rank: e.rank,
    name: e.name,
    score: e.score,
    normalClears: e.normalClears,
    heroicClears: e.heroicClears,
    cls: board === 'players' && e.cls && CLASSES[e.cls] ? e.cls : null,
    level: board === 'players' && typeof e.level === 'number' ? e.level : null,
    guild: board === 'players' && e.guild ? e.guild : null,
    memberCount: board === 'guilds' && typeof e.memberCount === 'number' ? e.memberCount : null,
    me:
      board === 'players' ? e.name === viewer.name : viewerGuild !== null && e.name === viewerGuild,
  }));
  const pager: LeaderboardPager | null =
    page.pageCount <= 1
      ? null
      : {
          page: page.page,
          pageCount: page.pageCount,
          prevDisabled: page.page <= 0,
          nextDisabled: page.page >= page.pageCount - 1,
        };
  return { kind: 'ranked', board, rows, pager, page: page.page };
}
