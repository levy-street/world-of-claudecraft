// The raid board (GET /api/leaderboard?board=raids | raidGuilds): characters,
// or guilds summed over their current members, ranked by weighted raid boss
// kills (the rule lives in src/sim/raid_board.ts, the SQL in raid_board_db.ts).
//
// Hot-path shape (server/CLAUDE.md "Hot paths"): the response is identical for
// every caller, so each (kind, scope) pair reads through its own
// createCachedRead (TTL, single-flight, stale-on-error, joiner-refusing bust),
// caching the full LEADERBOARD_MAX window that the handler pages in memory. No
// warm loop: the board refreshes on demand, so a realm nobody is looking at
// runs no query at all. Moderation changes who may appear, so
// bustRaidBoardCaches is wired into main.ts bustBoardCaches; peer realm
// processes converge within one TTL like every other board.
//
// Both dispatch arms (the RouteDef fork in leaderboard.ts and the retained
// legacy ladder arm in main.ts) serve the body through serveRaidBoard, so the
// two are byte-identical by construction.

import { LEADERBOARD_MAX, paginateRanked } from '../src/sim/leaderboard_page';
import type { RaidBoardKind } from '../src/sim/raid_board';
import type { RaidLeaderboardEntry } from '../src/world_api';
import { type CachedRead, createCachedRead, deepFreezeSnapshot } from './cached_read';
import {
  type RaidGuildRow,
  type RaidPlayerRow,
  topRaidGuilds,
  topRaidPlayers,
} from './raid_board_db';

/** Same 30s staleness ceiling as the other public boards (main.ts
 *  LEADERBOARD_TTL_MS); local because this module never imports main.ts. */
export const RAID_BOARD_TTL_MS = 30_000;

export type RaidBoardScope = 'realm' | 'global';

/** The SQL reads the caches refresh through; swapped by tests. */
export interface RaidBoardReads {
  players(limit: number, opts: { global?: boolean }): Promise<RaidPlayerRow[]>;
  guilds(limit: number, opts: { global?: boolean }): Promise<RaidGuildRow[]>;
}

const REAL_READS: RaidBoardReads = { players: topRaidPlayers, guilds: topRaidGuilds };
let reads: RaidBoardReads = REAL_READS;

/** Map SQL player rows to ranked board entries. `realm` rides only on the
 *  global board, and `guild` only when the character has one, so an absent
 *  field stays off the wire (the XP board's treatment). */
export function raidPlayerEntries(
  rows: readonly RaidPlayerRow[],
  scope: RaidBoardScope,
): RaidLeaderboardEntry[] {
  return rows.map((r, i) => ({
    rank: i + 1,
    name: r.name,
    score: r.score,
    normalClears: r.normalClears,
    heroicClears: r.heroicClears,
    cls: r.class,
    level: r.level,
    ...(r.guild ? { guild: r.guild } : {}),
    ...(scope === 'global' ? { realm: r.realm } : {}),
  }));
}

/** Map SQL guild rows to ranked board entries. */
export function raidGuildEntries(
  rows: readonly RaidGuildRow[],
  scope: RaidBoardScope,
): RaidLeaderboardEntry[] {
  return rows.map((r, i) => ({
    rank: i + 1,
    name: r.name,
    score: r.score,
    normalClears: r.normalClears,
    heroicClears: r.heroicClears,
    memberCount: r.memberCount,
    ...(scope === 'global' ? { realm: r.realm } : {}),
  }));
}

function makeCache(kind: RaidBoardKind, scope: RaidBoardScope): CachedRead<RaidLeaderboardEntry[]> {
  return createCachedRead(
    async () => {
      const opts = { global: scope === 'global' };
      const entries =
        kind === 'players'
          ? raidPlayerEntries(await reads.players(LEADERBOARD_MAX, opts), scope)
          : raidGuildEntries(await reads.guilds(LEADERBOARD_MAX, opts), scope);
      // Frozen whole: every caller shares this one snapshot.
      return deepFreezeSnapshot(entries);
    },
    { ttlMs: RAID_BOARD_TTL_MS },
  );
}

function makeCaches(): Record<
  RaidBoardKind,
  Record<RaidBoardScope, CachedRead<RaidLeaderboardEntry[]>>
> {
  return {
    players: { realm: makeCache('players', 'realm'), global: makeCache('players', 'global') },
    guilds: { realm: makeCache('guilds', 'realm'), global: makeCache('guilds', 'global') },
  };
}

let caches = makeCaches();

/** The cached ranked window for one board. A cold failure (no snapshot to
 *  stale-serve yet) degrades to an empty board, never a 500, the
 *  getLeaderboard contract. */
export async function getRaidBoard(
  kind: RaidBoardKind,
  scope: RaidBoardScope,
): Promise<readonly RaidLeaderboardEntry[]> {
  try {
    return await caches[kind][scope].read();
  } catch (err) {
    console.error(`raid board refresh failed (${kind}, ${scope}):`, err);
    return [];
  }
}

/** Drop every raid board snapshot (the moderation hook): a ban delists on the
 *  next read in this process, and an in-flight refresh declines to install. */
export function bustRaidBoardCaches(): void {
  for (const byScope of Object.values(caches)) {
    for (const cache of Object.values(byScope)) cache.bust();
  }
}

/** The served body for one page of a raid board. */
export function buildRaidBoard(
  realm: string,
  scope: RaidBoardScope,
  kind: RaidBoardKind,
  entries: readonly RaidLeaderboardEntry[],
  page: number,
  pageSize: number,
): unknown {
  return {
    realm,
    scope,
    board: 'raids',
    metric: 'raidScore',
    ...paginateRanked(entries, page, pageSize),
    kind,
  };
}

/** Read and build one page: the single entry both dispatch arms call. `page`
 *  and `pageSize` arrive already decoded (decodePage / decodePageSize). */
export async function serveRaidBoard(
  realm: string,
  scope: RaidBoardScope,
  kind: RaidBoardKind,
  page: number,
  pageSize: number,
): Promise<unknown> {
  return buildRaidBoard(realm, scope, kind, await getRaidBoard(kind, scope), page, pageSize);
}

/** Swap the SQL reads and start from cold caches (tests only). */
export function setRaidBoardReadsForTests(fake: RaidBoardReads): void {
  reads = fake;
  caches = makeCaches();
}

/** Restore the real reads and cold caches (tests only). */
export function resetRaidBoardForTests(): void {
  reads = REAL_READS;
  caches = makeCaches();
}
