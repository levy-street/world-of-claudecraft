// The raid board's scoring rule: which recorded clears count and how much each
// is worth. Host-agnostic on purpose (no DOM, no randomness), so the server's
// SQL builder (server/raid_board_db.ts), the client view, and the tests all
// read ONE definition and can never disagree on what a raid score means.
//
// The source data is the persisted Book of Deeds clear record
// (PlayerMeta.deedStats.dungeonClears, written by onDungeonFinalBossKilledForDeeds
// in src/sim/deeds.ts): one counter per room, keyed '<roomId>' for a normal
// kill and '<roomId>:heroic' for a heroic one. Every raid boss room is its own
// key (the Crucible's two rooms count separately), so a room's counter is that
// encounter's kill count.
//
// Rules (maintainer decisions for the raid board):
//  - every raid boss kill counts, not just a raid's final boss;
//  - a heroic kill is worth RAID_HEROIC_WEIGHT normal kills;
//  - daily-lockout and weekly-lockout rooms weigh the same.

import { DAILY_LOCKOUT_RAID_ROOMS, WEEKLY_LOCKOUT_RAID_ROOMS } from './raid_rooms';

/** How many normal kills one heroic kill is worth on the raid board. */
export const RAID_HEROIC_WEIGHT = 3;

/** Which raid board a request names: characters, or guilds (the sum of their
 *  current members' scores). */
export type RaidBoardKind = 'players' | 'guilds';

/** Every raid boss room the board counts, sorted so a derived SQL expression
 *  is byte-stable across boots. Derived from the lockout tables, which a guard
 *  test already forces every raid boss room into. */
export const RAID_BOARD_ROOM_IDS: readonly string[] = [
  ...new Set([...DAILY_LOCKOUT_RAID_ROOMS, ...WEEKLY_LOCKOUT_RAID_ROOMS]),
].sort();

/** The dungeonClears key a heroic kill of `roomId` is recorded under (the
 *  shape deeds.ts writes). */
export function heroicClearKey(roomId: string): string {
  return `${roomId}:heroic`;
}

/** The weighted raid score for a pair of clear counts. */
export function raidScore(normalClears: number, heroicClears: number): number {
  return normalClears + RAID_HEROIC_WEIGHT * heroicClears;
}

/** Normal and heroic raid clear totals out of one character's dungeonClears
 *  record. Non-raid dungeon keys are ignored; a malformed count reads as 0. */
export function raidClearsFromRecord(dungeonClears: Readonly<Record<string, unknown>>): {
  normalClears: number;
  heroicClears: number;
} {
  const count = (key: string): number => {
    const v = dungeonClears[key];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  };
  let normalClears = 0;
  let heroicClears = 0;
  for (const room of RAID_BOARD_ROOM_IDS) {
    normalClears += count(room);
    heroicClears += count(heroicClearKey(room));
  }
  return { normalClears, heroicClears };
}

/** One character's raid score straight from its dungeonClears record: the
 *  single reading both the raid board and the raidScore deed trigger use. */
export function raidScoreFromRecord(dungeonClears: Readonly<Record<string, unknown>>): number {
  const { normalClears, heroicClears } = raidClearsFromRecord(dungeonClears);
  return raidScore(normalClears, heroicClears);
}

/** The `?board=` value of GET /api/leaderboard for each raid board. Shared by
 *  the server's route fork and the client's read, so the two can never drift. */
export const RAID_BOARD_QUERY: Readonly<Record<RaidBoardKind, string>> = Object.freeze({
  players: 'raids',
  guilds: 'raidGuilds',
});

/** The raid board a `?board=` value names, or null for any other board. */
export function raidBoardKindForQuery(board: string | undefined | null): RaidBoardKind | null {
  if (board === RAID_BOARD_QUERY.players) return 'players';
  if (board === RAID_BOARD_QUERY.guilds) return 'guilds';
  return null;
}
