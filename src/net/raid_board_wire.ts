// The raid board's wire helpers for ClientWorld (online.ts), in the
// wire-decode sibling idiom (src/net/CLAUDE.md): DOM-free, ClientWorld-free,
// and every served field re-validated at this trust boundary, so a
// version-skewed or malformed body never lands `undefined` in a painted row.
//  - raidBoardPath builds the REST read for one board page through the shared
//    RAID_BOARD_QUERY literal (src/sim/raid_board.ts);
//  - decodeRaidBoardPage normalizes the served page: a row missing its name or
//    a numeric field is DROPPED, never rendered half-filled.

import type { RaidLeaderboardPage } from '../sim/leaderboard_page';
import { RAID_BOARD_QUERY, type RaidBoardKind } from '../sim/raid_board';
import { ALL_CLASSES, type PlayerClass } from '../sim/types';
import type { RaidLeaderboardEntry } from '../world_api/progression_xp';

/** The path + query of GET /api/leaderboard for one raid board page. */
export function raidBoardPath(kind: RaidBoardKind, page: number, pageSize: number): string {
  return `/api/leaderboard?board=${RAID_BOARD_QUERY[kind]}&page=${page}&pageSize=${pageSize}`;
}

/** The empty page a failed read resolves to (the window's honest empty state,
 *  never a throw into render), still tagged with the kind it was asked for. */
export function emptyRaidBoardPage(kind: RaidBoardKind, pageSize: number): RaidLeaderboardPage {
  return { leaders: [], page: 0, pageCount: 1, total: 0, pageSize, kind };
}

function count(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;
}

const CLASS_SET: ReadonlySet<string> = new Set(ALL_CLASSES);

/** Re-validate one served row; null drops it. */
export function decodeRaidBoardEntry(raw: unknown): RaidLeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const rank = count(r.rank);
  const score = count(r.score);
  const normalClears = count(r.normalClears);
  const heroicClears = count(r.heroicClears);
  if (typeof r.name !== 'string' || r.name === '') return null;
  if (rank === null || rank < 1 || score === null) return null;
  if (normalClears === null || heroicClears === null) return null;
  const entry: RaidLeaderboardEntry = { rank, name: r.name, score, normalClears, heroicClears };
  if (typeof r.cls === 'string' && CLASS_SET.has(r.cls)) entry.cls = r.cls as PlayerClass;
  const level = count(r.level);
  if (level !== null) entry.level = level;
  if (typeof r.guild === 'string' && r.guild !== '') entry.guild = r.guild;
  const memberCount = count(r.memberCount);
  if (memberCount !== null) entry.memberCount = memberCount;
  if (typeof r.realm === 'string' && r.realm !== '') entry.realm = r.realm;
  return entry;
}

/** Decode one served raid board page. The kind is always the one REQUESTED:
 *  a server that answered with another board (an older server ignoring the
 *  unknown ?board and serving the XP board) yields no raid rows, since those
 *  rows carry no score and drop at the row check above. */
export function decodeRaidBoardPage(
  raw: unknown,
  kind: RaidBoardKind,
  requestedPage: number,
  pageSize: number,
): RaidLeaderboardPage {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const leaders = Array.isArray(data.leaders)
    ? data.leaders.map(decodeRaidBoardEntry).filter((e): e is RaidLeaderboardEntry => e !== null)
    : [];
  return {
    leaders,
    page: count(data.page) ?? requestedPage,
    pageCount: Math.max(1, count(data.pageCount) ?? 1),
    total: count(data.total) ?? leaders.length,
    pageSize: count(data.pageSize) ?? pageSize,
    kind,
  };
}
