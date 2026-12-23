// The Daily boards (src/sim/descent_daily.ts): the Daily Descent per delve and rank.
// One row per character per board per reset day, holding
// that character's best run of the day: deepest floor first, then the faster time.
//
//   GET /api/descent-daily/leaderboard?board=<id>&viewer=<name>
//
// Write side mirrors server/world_quest_leaderboard.ts: the sim emits
// `descentDailyScore` when a Daily run ends for a player; the observer queues one
// best-row upsert on a per-process FIFO (one write in flight, a depth bound sheds
// past it). A lost row costs a board entry the next run re-earns, never gameplay.
//
// The Endless boards (src/sim/endless_descent.ts) share this module: all-time, one
// row per character per board, ranked only by the last floor completed (deepest
// first, the earlier holder on a tie), never pruned (one row per character).
//
//   GET /api/descent-endless/leaderboard?board=<id>&viewer=<name>
//
// Read side: one cached ranked read per board and day (single-flight, stale-serve),
// so a viewer-identical read never hits Postgres more than once per TTL. Only today
// is served; rows older than DESCENT_DAILY_RETENTION_DAYS are pruned nightly.

import { resetDayKey } from '../src/reset_calendar';
import {
  DESCENT_DAILY_BOARD_MAX,
  descentBoardPeriod,
  descentDailySortKey,
  parseDescentDailyBoard,
} from '../src/sim/descent_daily';
import { parseEndlessBoard } from '../src/sim/endless_descent';
import type {
  DescentDailyBoardPage,
  DescentDailyEntry,
  DescentEndlessBoardPage,
  DescentEndlessEntry,
} from '../src/world_api';
import { type CachedRead, createCachedRead } from './cached_read';
import { ELIGIBLE_ACCOUNT_SQL, pool, runWithStatementTimeout } from './db';
import type { Ctx, RouteDef } from './http/types';
import { json } from './http_util';
import { publicReadRateLimited } from './ratelimit';
import { REALM, REALM_RESET_TIME_ZONE } from './realm';

// Additive boot schema; rollback leaves the table unused. Bounded: one row per
// character per board per day, and the nightly prune keeps two weeks.
export const DESCENT_DAILY_SCHEMA = `
CREATE TABLE IF NOT EXISTS descent_daily_bests (
  realm TEXT NOT NULL,
  board TEXT NOT NULL,
  reset_day TEXT NOT NULL,
  character_id INT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  account_id INT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  depth INT NOT NULL,
  floors INT NOT NULL,
  seconds INT NOT NULL,
  cleared BOOLEAN NOT NULL,
  sort_key DOUBLE PRECISION NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (realm, board, reset_day, character_id)
);
CREATE INDEX IF NOT EXISTS descent_daily_bests_rank
  ON descent_daily_bests (realm, board, reset_day, sort_key DESC, updated_at ASC, character_id ASC);
CREATE INDEX IF NOT EXISTS descent_daily_bests_character ON descent_daily_bests (character_id);
CREATE INDEX IF NOT EXISTS descent_daily_bests_account ON descent_daily_bests (account_id);
CREATE INDEX IF NOT EXISTS descent_daily_bests_updated ON descent_daily_bests (updated_at);
CREATE TABLE IF NOT EXISTS descent_endless_bests (
  realm TEXT NOT NULL,
  board TEXT NOT NULL,
  character_id INT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  account_id INT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  depth INT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (realm, board, character_id)
);
CREATE INDEX IF NOT EXISTS descent_endless_bests_rank
  ON descent_endless_bests (realm, board, depth DESC, updated_at ASC, character_id ASC);
CREATE INDEX IF NOT EXISTS descent_endless_bests_character ON descent_endless_bests (character_id);
CREATE INDEX IF NOT EXISTS descent_endless_bests_account ON descent_endless_bests (account_id);
`;

/** Days of Daily rows kept (today's board plus a little history for support). */
export const DESCENT_DAILY_RETENTION_DAYS = 14;
export const DESCENT_DAILY_TTL_MS = 30_000;
export const DESCENT_DAILY_READ_TIMEOUT_MS = 2_000;
export const MAX_PENDING_DESCENT_DAILY_SCORES = 256;
export const DESCENT_DAILY_VIEWER_MAX_LENGTH = 64;
const SHED_LOG_INTERVAL_MS = 60_000;

interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

interface DailyRow {
  name: string;
  depth: number;
  floors: number;
  seconds: number;
  cleared: boolean;
}

export interface DescentDailyScoreWho {
  accountId: number;
  characterId: number;
}

interface DescentDailyObservation {
  type: 'descentDailyScore';
  pid: number;
  board: string;
  resetDay: string;
  depth: number;
  floors: number;
  seconds: number;
  cleared: boolean;
}

const caches = new Map<string, CachedRead<DailyRow[]>>();
let tail: Promise<void> = Promise.resolve();
let pending = 0;
let shedRows = 0;
let lastShedLogAt = 0;

/** The period a board is on now: today for a Daily, this week for a Weekly. Weekly rows
 *  keep their week key in reset_day; a week's row is at most 7 days old when it closes,
 *  inside the retention window. */
function currentPeriod(board: string): string {
  return descentBoardPeriod(board, resetDayKey(Date.now(), REALM_RESET_TIME_ZONE));
}

/** Keep the better of the stored row and this run (a worse run changes nothing). */
async function upsertDescentDaily(
  db: Queryable,
  who: DescentDailyScoreWho,
  ev: DescentDailyObservation,
): Promise<boolean> {
  const res = await db.query(
    `INSERT INTO descent_daily_bests
       (realm, board, reset_day, character_id, account_id, depth, floors, seconds, cleared, sort_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (realm, board, reset_day, character_id) DO UPDATE
       SET depth = EXCLUDED.depth, floors = EXCLUDED.floors, seconds = EXCLUDED.seconds,
           cleared = EXCLUDED.cleared, sort_key = EXCLUDED.sort_key, updated_at = now()
     WHERE descent_daily_bests.sort_key < EXCLUDED.sort_key
     RETURNING character_id`,
    [
      REALM,
      ev.board,
      ev.resetDay,
      who.characterId,
      who.accountId,
      ev.depth,
      ev.floors,
      ev.seconds,
      ev.cleared,
      descentDailySortKey(ev.depth, ev.seconds),
    ],
  );
  return res.rows.length > 0;
}

async function descentDailyRows(db: Queryable, board: string, day: string): Promise<DailyRow[]> {
  const res = await db.query(
    `SELECT c.name, s.depth, s.floors, s.seconds, s.cleared
       FROM descent_daily_bests s
       JOIN characters c ON c.id = s.character_id
       JOIN accounts a ON a.id = s.account_id
      WHERE s.realm = $1 AND s.board = $2 AND s.reset_day = $3 AND ${ELIGIBLE_ACCOUNT_SQL}
      ORDER BY s.sort_key DESC, s.updated_at ASC, s.character_id ASC
      LIMIT $4`,
    [REALM, board, day, DESCENT_DAILY_BOARD_MAX],
  );
  return res.rows.map((r) => ({
    name: String(r.name),
    depth: Number(r.depth),
    floors: Number(r.floors),
    seconds: Number(r.seconds),
    cleared: r.cleared === true,
  }));
}

/** Nightly retention: bounded batches, oldest first (the world-quest prune shape). */
export async function pruneDescentDailyBatch(db: Queryable, batchSize: number): Promise<number> {
  const res = await db.query(
    `WITH gone AS (
       DELETE FROM descent_daily_bests
        WHERE ctid IN (
          SELECT ctid FROM descent_daily_bests
           WHERE updated_at < now() - ($1::int * INTERVAL '1 day')
           ORDER BY updated_at ASC
           LIMIT $2)
        RETURNING 1)
     SELECT count(*)::int AS n FROM gone`,
    [DESCENT_DAILY_RETENTION_DAYS, Math.max(1, Math.floor(batchSize))],
  );
  return Number(res.rows[0]?.n ?? 0);
}

function cacheFor(board: string, day: string): CachedRead<DailyRow[]> {
  const key = `${board}|${day}`;
  let cache = caches.get(key);
  if (!cache) {
    // A board's old period goes when its new one is first read.
    for (const old of caches.keys()) if (old.startsWith(`${board}|`)) caches.delete(old);
    cache = createCachedRead(
      () =>
        runWithStatementTimeout(DESCENT_DAILY_READ_TIMEOUT_MS, (query) =>
          descentDailyRows({ query }, board, day),
        ),
      { ttlMs: DESCENT_DAILY_TTL_MS },
    );
    caches.set(key, cache);
  }
  return cache;
}

/** Drop every cached board (moderation: a delisted account leaves at once). */
export function bustDescentDailyCaches(): void {
  for (const cache of caches.values()) cache.bust();
  for (const cache of endlessCaches.values()) cache.bust();
}

/** Resolves once every queued write has settled (the shutdown drain). */
export function descentDailyScoresIdle(): Promise<void> {
  return tail;
}

/** The server event-loop hook: a descentDailyScore event records for its connected
 *  player; every other event, an unknown pid or a closed day is a no-op. */
export function recordDescentDailyScoreEvent(
  clients: { get(pid: number): DescentDailyScoreWho | undefined },
  ev: { type: string; pid?: number },
): void {
  if (ev.type === 'descentEndlessScore') {
    recordDescentEndlessScore(clients, ev);
    return;
  }
  if (ev.type !== 'descentDailyScore' || ev.pid === undefined) return;
  const who = clients.get(ev.pid);
  const score = ev as DescentDailyObservation;
  if (!who || !parseDescentDailyBoard(score.board)) return;
  if (score.resetDay !== currentPeriod(score.board)) return;
  if (![score.depth, score.floors, score.seconds].every(Number.isFinite)) return;
  if (pending >= MAX_PENDING_DESCENT_DAILY_SCORES) {
    shedRows += 1;
    const now = Date.now();
    if (now - lastShedLogAt >= SHED_LOG_INTERVAL_MS) {
      lastShedLogAt = now;
      console.error(`descent daily score FIFO full; shed ${shedRows} rows so far`);
    }
    return;
  }
  pending += 1;
  tail = tail
    .then(async () => {
      if (await upsertDescentDaily(pool, who, score))
        caches.get(`${score.board}|${score.resetDay}`)?.bust();
    })
    .catch((err) => {
      console.error('descent daily score write failed:', err);
    })
    .finally(() => {
      pending -= 1;
    });
}

/** Today's ranked board, with the viewer's own row (case-insensitive name match). */
export async function descentDailyBoardPage(
  board: string,
  viewer?: string,
): Promise<DescentDailyBoardPage> {
  const day = currentPeriod(board);
  const rows = await cacheFor(board, day).read();
  const leaders: DescentDailyEntry[] = rows.map((row, i) => ({ rank: i + 1, ...row }));
  const wanted = (viewer ?? '').trim().toLowerCase();
  const self =
    wanted && wanted.length <= DESCENT_DAILY_VIEWER_MAX_LENGTH
      ? (leaders.find((entry) => entry.name.toLowerCase() === wanted) ?? null)
      : null;
  return { board, day, leaders, total: leaders.length, self };
}

function queryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function descentDailyHandler(ctx: Ctx): Promise<void> {
  if (!publicReadRateLimited(ctx.req).allowed) {
    json(ctx.res, 429, { error: 'rate limited' });
    return;
  }
  const board = parseDescentDailyBoard(queryValue(ctx.query.board) ?? '');
  if (!board) {
    json(ctx.res, 400, { error: 'unknown board', code: 'descent_daily.unknown_board' });
    return;
  }
  json(ctx.res, 200, await descentDailyBoardPage(board.id, queryValue(ctx.query.viewer)));
}

export const routes: RouteDef[] = [
  {
    method: 'GET',
    path: '/api/descent-daily/leaderboard',
    surface: 'api',
    handler: descentDailyHandler,
  },
  {
    method: 'GET',
    path: '/api/descent-endless/leaderboard',
    surface: 'api',
    handler: descentEndlessHandler,
  },
];

// ----- Endless (all-time, last floor completed) ---------------------------------

interface EndlessRow {
  name: string;
  depth: number;
}

const endlessCaches = new Map<string, CachedRead<EndlessRow[]>>();

/** Keep the deeper of the stored row and this floor (a shallower one changes nothing). */
async function upsertDescentEndless(
  db: Queryable,
  who: DescentDailyScoreWho,
  board: string,
  depth: number,
): Promise<boolean> {
  const res = await db.query(
    `INSERT INTO descent_endless_bests (realm, board, character_id, account_id, depth)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (realm, board, character_id) DO UPDATE
       SET depth = EXCLUDED.depth, updated_at = now()
     WHERE descent_endless_bests.depth < EXCLUDED.depth
     RETURNING character_id`,
    [REALM, board, who.characterId, who.accountId, depth],
  );
  return res.rows.length > 0;
}

async function descentEndlessRows(db: Queryable, board: string): Promise<EndlessRow[]> {
  const res = await db.query(
    `SELECT c.name, s.depth
       FROM descent_endless_bests s
       JOIN characters c ON c.id = s.character_id
       JOIN accounts a ON a.id = s.account_id
      WHERE s.realm = $1 AND s.board = $2 AND ${ELIGIBLE_ACCOUNT_SQL}
      ORDER BY s.depth DESC, s.updated_at ASC, s.character_id ASC
      LIMIT $3`,
    [REALM, board, DESCENT_DAILY_BOARD_MAX],
  );
  return res.rows.map((r) => ({ name: String(r.name), depth: Number(r.depth) }));
}

function endlessCacheFor(board: string): CachedRead<EndlessRow[]> {
  let cache = endlessCaches.get(board);
  if (!cache) {
    cache = createCachedRead(
      () =>
        runWithStatementTimeout(DESCENT_DAILY_READ_TIMEOUT_MS, (query) =>
          descentEndlessRows({ query }, board),
        ),
      { ttlMs: DESCENT_DAILY_TTL_MS },
    );
    endlessCaches.set(board, cache);
  }
  return cache;
}

function recordDescentEndlessScore(
  clients: { get(pid: number): DescentDailyScoreWho | undefined },
  ev: { type: string; pid?: number },
): void {
  if (ev.pid === undefined) return;
  const who = clients.get(ev.pid);
  const score = ev as { board?: unknown; depth?: unknown };
  const board = typeof score.board === 'string' ? parseEndlessBoard(score.board) : null;
  const depth = typeof score.depth === 'number' ? Math.floor(score.depth) : Number.NaN;
  if (!who || !board || !Number.isFinite(depth) || depth <= 0 || depth > 100_000) return;
  if (pending >= MAX_PENDING_DESCENT_DAILY_SCORES) {
    shedRows += 1;
    return;
  }
  pending += 1;
  tail = tail
    .then(async () => {
      if (await upsertDescentEndless(pool, who, board, depth)) endlessCaches.get(board)?.bust();
    })
    .catch((err) => {
      console.error('descent endless score write failed:', err);
    })
    .finally(() => {
      pending -= 1;
    });
}

/** An all-time Endless board, with the viewer's own row. */
export async function descentEndlessBoardPage(
  board: string,
  viewer?: string,
): Promise<DescentEndlessBoardPage> {
  const rows = await endlessCacheFor(board).read();
  const leaders: DescentEndlessEntry[] = rows.map((row, i) => ({ rank: i + 1, ...row }));
  const wanted = (viewer ?? '').trim().toLowerCase();
  const self =
    wanted && wanted.length <= DESCENT_DAILY_VIEWER_MAX_LENGTH
      ? (leaders.find((entry) => entry.name.toLowerCase() === wanted) ?? null)
      : null;
  return { board, leaders, total: leaders.length, self };
}

async function descentEndlessHandler(ctx: Ctx): Promise<void> {
  if (!publicReadRateLimited(ctx.req).allowed) {
    json(ctx.res, 429, { error: 'rate limited' });
    return;
  }
  const board = parseEndlessBoard(queryValue(ctx.query.board) ?? '');
  if (!board) {
    json(ctx.res, 400, { error: 'unknown board', code: 'descent_endless.unknown_board' });
    return;
  }
  json(ctx.res, 200, await descentEndlessBoardPage(board, queryValue(ctx.query.viewer)));
}
