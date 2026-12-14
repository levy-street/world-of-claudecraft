// Board integrity: every player-derived public board delists banned and
// currently-suspended accounts, and a moderation action busts the board
// caches so delisting is immediate.
//
// The exclusion lives in SQL (one shared fragment, db.ts ELIGIBLE_ACCOUNT_SQL,
// embedded VERBATIM by every ranked board query), so this file pins the
// MECHANISM: the fragment literal itself (banned ABSENT via banned_at IS
// NULL; clean PRESENT via the NULL arms; an EXPIRED suspension PRESENT via
// suspended_until <= now()), and then, per board and per arm, that the query
// text a read hands to pool.query embeds that exact literal with the right
// account join. Postgres enforces the row-level semantics; the recommended
// db-backed manual check (seed, ban via the admin route, curl the board)
// drives it live. The JS-observable arms are driven behaviorally below: the
// moderateAccount bust hook (success fires, failure does not) and the
// main.ts wiring that nulls every cached board scope. The deeds aggregation
// itself is behaviorally covered in tests/server/deeds_board.test.ts.
//
// The developer board (github_contributors.ts topContributors) is DELIBERATELY
// exempt: it ranks GitHub identities with no game-account linkage.
process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5433/wocc_board_moderation';

import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PoolClient, QueryResult } from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bustAllLifetimeXpRankCache,
  resetLifetimeXpRankCacheForTests,
} from '../../server/character_rank_cache';
import { PgDailyRewardDb } from '../../server/daily_rewards_db';
import {
  deedsBoardRanked,
  ELIGIBLE_ACCOUNT_SQL,
  lifetimeXpRankForCharacter,
  lifetimeXpRankForCharacterUncached,
  lifetimeXpStanding,
  pool,
  topArenaRatings,
  topLifetimeXp,
} from '../../server/db';
import {
  GUILD_BOARD_OFFICER_ROWS_MAX,
  topGuildOfficers,
  topGuilds,
} from '../../server/guild_board_db';
import { moderateAccount, setOnAccountModerated } from '../../server/moderation_db';
import { REALM } from '../../server/realm';

// The one eligibility predicate, pinned as a LITERAL (never the exported
// constant compared to itself): a banned account (banned_at set) fails the
// first arm; a currently-suspended one fails the second; a clean account and
// one whose suspension has EXPIRED (suspended_until <= now()) pass.
const ELIGIBLE_LITERAL =
  'a.banned_at IS NULL AND (a.suspended_until IS NULL OR a.suspended_until <= now())';

function emptyResult(): QueryResult {
  return { command: '', rowCount: 0, oid: 0, fields: [], rows: [] };
}

/** Spy pool.query, run the read, and return every captured SQL text. */
async function capturedSql(run: () => Promise<unknown>): Promise<string[]> {
  const spy = vi
    .spyOn(pool, 'query')
    .mockImplementation(() => Promise.resolve(emptyResult()) as never);
  // The heavy board reads (topArenaRatings / topLifetimeXp / topGuilds /
  // deedsBoardRanked) run inside runWithStatementTimeout (server/db.ts): a
  // dedicated pooled client issues BEGIN, SET LOCAL statement_timeout, the real
  // read(s), then COMMIT. Route the control statements past the spy and forward the
  // real reads through the spied pool.query, so the captured list is exactly the
  // real reads (in order). Non-transacted reads (lifetimeXpStanding, ...) still hit
  // pool.query directly and are unaffected.
  const connectSpy = vi.spyOn(pool, 'connect').mockImplementation(
    async () =>
      ({
        query: (text: string, values?: unknown[]) =>
          text === 'BEGIN' ||
          text === 'COMMIT' ||
          text === 'ROLLBACK' ||
          text.startsWith('SET LOCAL')
            ? Promise.resolve(emptyResult())
            : (pool.query as (t: string, v?: unknown[]) => Promise<unknown>)(text, values),
        release() {},
      }) as unknown as PoolClient,
  );
  try {
    await run();
    return spy.mock.calls.map((call) => String(call[0]));
  } finally {
    connectSpy.mockRestore();
    spy.mockRestore();
  }
}

/** Spy pool.query, run the read, and return every captured bind-parameter list. */
async function capturedParams(run: () => Promise<unknown>): Promise<unknown[][]> {
  const spy = vi
    .spyOn(pool, 'query')
    .mockImplementation(() => Promise.resolve(emptyResult()) as never);
  const connectSpy = vi.spyOn(pool, 'connect').mockImplementation(
    async () =>
      ({
        query: (text: string, values?: unknown[]) =>
          text === 'BEGIN' ||
          text === 'COMMIT' ||
          text === 'ROLLBACK' ||
          text.startsWith('SET LOCAL')
            ? Promise.resolve(emptyResult())
            : (pool.query as (t: string, v?: unknown[]) => Promise<unknown>)(text, values),
        release() {},
      }) as unknown as PoolClient,
  );
  try {
    await run();
    return spy.mock.calls.map((call) => (call[1] ?? []) as unknown[]);
  } finally {
    connectSpy.mockRestore();
    spy.mockRestore();
  }
}

/** Assert exactly one query was captured and it embeds the fragment + join. */
async function expectExcludes(run: () => Promise<unknown>, joinText: string): Promise<void> {
  const sql = await capturedSql(run);
  expect(sql).toHaveLength(1);
  expect(sql[0]).toContain(ELIGIBLE_LITERAL);
  expect(sql[0]).toContain(joinText);
}

afterEach(() => {
  setOnAccountModerated(null);
  vi.restoreAllMocks();
});

describe('the shared eligibility fragment', () => {
  it('is exactly the pinned literal', () => {
    expect(ELIGIBLE_ACCOUNT_SQL).toBe(ELIGIBLE_LITERAL);
  });
});

describe('every ranked board query embeds the fragment', () => {
  it('players, realm arm', async () => {
    await expectExcludes(() => topLifetimeXp(10), 'a.id = characters.account_id');
  });

  it('players, global arm', async () => {
    await expectExcludes(() => topLifetimeXp(10, { global: true }), 'a.id = characters.account_id');
  });

  it('arena', async () => {
    await expectExcludes(() => topArenaRatings(10), 'a.id = characters.account_id');
  });

  it('guilds, realm arm (member-level: a banned member stops inflating the sum)', async () => {
    await expectExcludes(() => topGuilds(10), 'a.id = c.account_id');
  });

  it('guilds, global arm', async () => {
    await expectExcludes(() => topGuilds(10, { global: true }), 'a.id = c.account_id');
  });

  it('the guild board officer roster (topGuildOfficers) screens members and is realm-scoped', async () => {
    // The presence layer's roster (guild board categories, "officers online"):
    // a banned officer's name must never light a dot even through a stale
    // roster, so the read embeds the same eligibility fragment as topGuilds.
    await expectExcludes(() => topGuildOfficers(), 'a.id = c.account_id');
    const [sql] = await capturedSql(() => topGuildOfficers());
    // Realm-scoped (presence intersects THIS process's sessions), officer-plus
    // only, the Guild Master first inside a guild, and an explicit row cap.
    expect(sql).toContain('WHERE g.realm = $1');
    expect(sql).toContain("gm.rank IN ('leader', 'officer')");
    expect(sql).toContain("CASE gm.rank WHEN 'leader' THEN 0 ELSE 1 END");
    expect(sql).toContain('LIMIT $2');
    // The bound values, not just the placeholders: the realm and the row cap
    // (LEADERBOARD_MAX * 4 = 4000, pinned as the literal) reach $1 / $2.
    const params = await capturedParams(() => topGuildOfficers());
    expect(params).toEqual([[REALM, 4000]]);
    expect(GUILD_BOARD_OFFICER_ROWS_MAX).toBe(4000);
  });

  it('deeds (the Renown roll-up aggregation embeds the fragment at BOTH eligibility sites)', async () => {
    // deedsBoardRanked issues two queries: the ranked aggregation and a cheap
    // unknown-deed side read. The aggregation carries the fragment at BOTH the
    // per-deed and per-character roll-up joins; the side read has no accounts join.
    const sql = await capturedSql(() => deedsBoardRanked(['d50'], [50], 50));
    const agg = sql.find((s) => s.includes(ELIGIBLE_LITERAL));
    if (!agg) throw new Error('deedsBoardRanked aggregation query was not captured');
    // Lands TWICE, once per eligibility site (per-deed earliest earn, per-character sum).
    expect(agg.split(ELIGIBLE_LITERAL).length).toBe(3);
    expect(agg).toContain('a.id = cd.account_id');
    // The roll-up reads only rows whose character still exists (belt over the
    // ON DELETE CASCADE braces).
    expect(agg).toContain('JOIN characters c ON c.id = cd.character_id');
    // The unknown-deed side read hunts removed content, never gates eligibility.
    const side = sql.find((s) => !s.includes(ELIGIBLE_LITERAL));
    expect(side).toContain('deed_id <> ALL($1::text[])');
  });

  it('realm-rank reads gate both count arms; the public read ALSO gates its own subquery', async () => {
    // Both count `ahead` and `total` over the ELIGIBLE realm, so the fragment
    // lands at least twice per query (once per count arm) or a delisted higher-XP
    // account still inflates rank and total though it appears on no board.
    // lifetimeXpStanding is the BEARER-authenticated self-view, so its `own`
    // subquery stays UNGATED (an owner sees their own rank even when delisted):
    // exactly two occurrences. lifetimeXpRankForCharacterUncached feeds
    // UNAUTHENTICATED public surfaces, so its `own` subquery is ALSO gated (a
    // banned account shows no public rank at all): three occurrences, plus the
    // eligibility flag it returns null on. Driven against the uncached read
    // directly (never the cached lifetimeXpRankForCharacter wrapper db.ts
    // callers use) so this pin exercises the SQL every time, not a cache hit.
    const occurrences = (haystack: string, needle: string): number =>
      haystack.split(needle).length - 1;
    const standingSql = await capturedSql(() => lifetimeXpStanding(1, 42));
    expect(standingSql).toHaveLength(1);
    expect(occurrences(standingSql[0], ELIGIBLE_LITERAL)).toBe(2);
    expect(occurrences(standingSql[0], 'a.id = characters.account_id')).toBe(2);
    expect(standingSql[0]).not.toContain('AS eligible');
    const publicSql = await capturedSql(() => lifetimeXpRankForCharacterUncached(42));
    expect(publicSql).toHaveLength(1);
    expect(occurrences(publicSql[0], ELIGIBLE_LITERAL)).toBe(3);
    expect(occurrences(publicSql[0], 'a.id = characters.account_id')).toBe(3);
    expect(publicSql[0]).toContain('AS eligible');
  });

  it('the public rank read resolves null for a delisted subject and the rank for an eligible one', async () => {
    // The SQL pins above prove the eligible flag is SELECTed; this drives the
    // JS gate on it, so deleting the `if (!eligible) return null` arm reds here.
    // Uncached, same reason as the pin above: two sequential calls for the same
    // characterId must each hit pool.query, never a cached first result.
    const rankRow = (eligible: boolean): QueryResult => ({
      ...emptyResult(),
      rowCount: 1,
      rows: [{ ahead: 5, total: 10, eligible }],
    });
    const spy = vi.spyOn(pool, 'query');
    spy.mockImplementation(() => Promise.resolve(rankRow(false)) as never);
    await expect(lifetimeXpRankForCharacterUncached(42)).resolves.toBeNull();
    spy.mockImplementation(() => Promise.resolve(rankRow(true)) as never);
    await expect(lifetimeXpRankForCharacterUncached(42)).resolves.toEqual({
      rank: 6,
      total: 10,
    });
  });

  it('lifetimeXpRankForCharacter (the 4 call sites) is cached in front of the uncached read', async () => {
    // The keyed cache's generic mechanism is pinned in
    // tests/server/character_rank_cache.test.ts; this proves the production
    // wiring: db.ts's exported lifetimeXpRankForCharacter (what
    // characters.ts/leaderboard.ts/main.ts/profile_page.ts all import) really
    // goes through it, so a repeat read for the same character costs no query,
    // while a different character and the raw uncached export still do.
    resetLifetimeXpRankCacheForTests();
    const rankRow: QueryResult = {
      ...emptyResult(),
      rowCount: 1,
      rows: [{ ahead: 0, total: 1, eligible: true }],
    };
    const spy = vi.spyOn(pool, 'query').mockImplementation(() => Promise.resolve(rankRow) as never);
    try {
      await lifetimeXpRankForCharacter(55);
      await lifetimeXpRankForCharacter(55);
      expect(spy).toHaveBeenCalledTimes(1);
      await lifetimeXpRankForCharacter(56);
      expect(spy).toHaveBeenCalledTimes(2);
      // The uncached export bypasses the cache entirely, even for a key the
      // cache already holds.
      await lifetimeXpRankForCharacterUncached(55);
      expect(spy).toHaveBeenCalledTimes(3);
    } finally {
      resetLifetimeXpRankCacheForTests();
    }
  });

  it('bustAllLifetimeXpRankCache forces the next read of every character to re-query', async () => {
    resetLifetimeXpRankCacheForTests();
    const rankRow: QueryResult = {
      ...emptyResult(),
      rowCount: 1,
      rows: [{ ahead: 0, total: 1, eligible: true }],
    };
    const spy = vi.spyOn(pool, 'query').mockImplementation(() => Promise.resolve(rankRow) as never);
    try {
      await lifetimeXpRankForCharacter(77);
      bustAllLifetimeXpRankCache();
      await lifetimeXpRankForCharacter(77);
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      resetLifetimeXpRankCacheForTests();
    }
  });

  it('daily rewards: every ranked read agrees on one population', async () => {
    const db = new PgDailyRewardDb();
    const day = '2026-07-08';
    for (const read of [
      () => db.leaderboardTotal(day),
      // The board-cache refresh read: every board read a player status
      // assembles derives from this one snapshot, so it must gate on the
      // same population as the live total and page reads.
      () => db.leaderboardSnapshot(day),
    ]) {
      const sql = await capturedSql(read);
      expect(sql).toHaveLength(1);
      expect(sql[0]).toContain(ELIGIBLE_LITERAL);
      expect(sql[0]).toContain('a.id = s.account_id');
    }
    // leaderboardPage issues the total read then the page read; both embed it.
    const pageSql = await capturedSql(() => db.leaderboardPage(day, 0, 10));
    expect(pageSql).toHaveLength(2);
    for (const text of pageSql) {
      expect(text).toContain(ELIGIBLE_LITERAL);
      expect(text).toContain('a.id = s.account_id');
    }
  });
});

// ---------------------------------------------------------------------------
// The cache-bust hook: moderateAccount fires it after a successful commit of
// ANY action kind and never on failure, so a ban delists (and an unban
// relists) without waiting out a board TTL.
// ---------------------------------------------------------------------------

function clientStub(overrides?: { failOn?: RegExp; unsuspendRowCount?: number }): PoolClient {
  const query = vi.fn((text: string) => {
    if (overrides?.failOn?.test(text)) return Promise.reject(new Error('boom'));
    const rowCount = /suspended_until > now\(\)/.test(text)
      ? (overrides?.unsuspendRowCount ?? 1)
      : 1;
    return Promise.resolve({ command: '', rowCount, oid: 0, fields: [], rows: [] });
  });
  return { query, release: vi.fn() } as unknown as PoolClient;
}

const FUTURE = new Date(Date.now() + 60 * 60 * 1000).toISOString();

describe('the moderation bust hook', () => {
  it('fires exactly once per successful action, for every action kind', async () => {
    const hook = vi.fn();
    setOnAccountModerated(hook);
    vi.spyOn(pool, 'connect').mockImplementation(() => Promise.resolve(clientStub()) as never);
    const base = { accountId: 7, adminAccountId: 1, reason: 'test' };
    // Asserted after EACH action, so a kind that never fires and a kind that
    // double-fires both redden (a running 4-total could mask one with the other).
    await moderateAccount({ ...base, action: 'ban' });
    expect(hook).toHaveBeenCalledTimes(1);
    await moderateAccount({ ...base, action: 'unban' });
    expect(hook).toHaveBeenCalledTimes(2);
    await moderateAccount({ ...base, action: 'suspend', expiresAt: FUTURE });
    expect(hook).toHaveBeenCalledTimes(3);
    await moderateAccount({ ...base, action: 'unsuspend' });
    expect(hook).toHaveBeenCalledTimes(4);
  });

  it('does not fire when unsuspend finds no standing suspension', async () => {
    const hook = vi.fn();
    setOnAccountModerated(hook);
    vi.spyOn(pool, 'connect').mockImplementation(
      () => Promise.resolve(clientStub({ unsuspendRowCount: 0 })) as never,
    );
    await expect(
      moderateAccount({ accountId: 7, adminAccountId: 1, action: 'unsuspend', reason: 'test' }),
    ).rejects.toThrow(/not suspended/);
    expect(hook).not.toHaveBeenCalled();
  });

  it('does not fire when the transaction fails', async () => {
    const hook = vi.fn();
    setOnAccountModerated(hook);
    vi.spyOn(pool, 'connect').mockImplementation(
      () => Promise.resolve(clientStub({ failOn: /UPDATE accounts/ })) as never,
    );
    await expect(
      moderateAccount({ accountId: 7, adminAccountId: 1, action: 'ban', reason: 'test' }),
    ).rejects.toThrow('boom');
    expect(hook).not.toHaveBeenCalled();
  });

  it('does not fire when validation rejects before any write', async () => {
    const hook = vi.fn();
    setOnAccountModerated(hook);
    const connect = vi.spyOn(pool, 'connect');
    await expect(
      moderateAccount({ accountId: 7, adminAccountId: 1, action: 'ban', reason: '' }),
    ).rejects.toThrow(/reason/);
    expect(hook).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it('a throwing hook never turns a committed action into an error', async () => {
    setOnAccountModerated(() => {
      throw new Error('hook exploded');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(pool, 'connect').mockImplementation(() => Promise.resolve(clientStub()) as never);
    await expect(
      moderateAccount({ accountId: 7, adminAccountId: 1, action: 'ban', reason: 'test' }),
    ).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('main.ts wiring', () => {
  it('injects the bust hook and nulls every cached board scope', () => {
    const src = readFileSync(resolve(__dirname, '../../server/main.ts'), 'utf8');
    expect(src).toContain('setOnAccountModerated(bustBoardCaches)');
    const start = src.indexOf('function bustBoardCaches');
    expect(start).toBeGreaterThan(-1);
    // Strip `//` line comments before the substring checks (keeping `://` protocol
    // slashes), exactly like the sibling "bumps the board epoch" pin below: without
    // this, commenting out a null-out line leaves its substring alive in the comment
    // and the pin stays falsely green (the comment-gameable trap). The behavioral
    // backstop for the WARM-cache null is board_read_single_flight's
    // "a WARM arena cache is nulled by the bust" case.
    const stripComments = (s: string): string => s.replace(/(^|[^:])\/\/.*$/gm, '$1');
    const body = stripComments(src.slice(start, src.indexOf('}', start)));
    // Players realm + global, guilds realm + global, BOTH arena formats, the deeds
    // board, and the daily-rewards board (instance-scoped on its service singleton,
    // busted through the exported bust): every cached, moderation-visible scope. The
    // arena ladder is character-faced, so it is busted here now (it used to be served
    // uncached, with nothing to bust).
    expect(body).toContain('leaderboardCache.realm = null');
    expect(body).toContain('leaderboardCache.global = null');
    expect(body).toContain('guildLeaderboardCache.realm = null');
    expect(body).toContain('guildLeaderboardCache.global = null');
    expect(body).toContain("arenaLeaderboardCache['1v1'] = null");
    expect(body).toContain("arenaLeaderboardCache['2v2'] = null");
    expect(body).toContain('deedsBoardCache = null');
    expect(body).toContain('bustDailyRewardBoardCache()');
    // The raid boards (players and guilds, realm and global; server/raid_board.ts).
    expect(body).toContain('bustRaidBoardCaches()');
    // The guild board's officer roster (guild_board_presence.ts): a moderated
    // officer's name leaves the presence tooltip as fast as the boards.
    expect(body).toContain('guildBoardPresence.bust()');
    // And the roster is WARMED on the board caches' cadence (the
    // warmLeaderboards closure), so the first viewer after a refresh or a
    // bust never pays the roster read on the request path. Comment-stripped
    // like the bust body above.
    const warmStart = src.indexOf('const warmLeaderboards = () => {');
    expect(warmStart).toBeGreaterThan(-1);
    const warmEnd = src.indexOf('setInterval(warmLeaderboards', warmStart);
    expect(warmEnd).toBeGreaterThan(warmStart);
    expect(stripComments(src.slice(warmStart, warmEnd))).toContain('guildBoardPresence.warm()');
    // Not a board, but the same immediacy: the per-character lifetime-XP rank
    // cache (server/character_rank_cache.ts). A ban/unban changes every OTHER
    // eligible character's ahead/total counts, so the whole cache is dropped
    // rather than one key.
    expect(body).toContain('bustAllLifetimeXpRankCache()');
    // Not a board, but on the same hook and for the same reason: the
    // daily-reward ban and IP-ban writes fire this hook and feed the
    // daily_reward_excluded_accounts view that the Discord winner-announcement
    // read filters its payouts through, so an exclusion must evict that snapshot
    // too (a warm one would keep a just-banned winner announceable for a TTL).
    expect(body).toContain('bustDailyRewardWinnersCache()');
  });

  it('registers exactly one moderation hook (the composite bust covers every board)', () => {
    // A second setOnAccountModerated call would silently REPLACE the first
    // (last write wins), detaching whichever busts the earlier hook carried.
    // Scanned across the whole server tree, not just main.ts, so a stray
    // registration from any other production module reddens here too (the
    // declaring module is exempt: its hits are the declaration itself).
    const serverDir = resolve(__dirname, '../../server');
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        if (entry.isDirectory()) return walk(resolve(dir, entry.name));
        return entry.name.endsWith('.ts') ? [resolve(dir, entry.name)] : [];
      });
    const callers = walk(serverDir).flatMap((file) => {
      if (file.endsWith('moderation_db.ts')) return [];
      const count = readFileSync(file, 'utf8').split('setOnAccountModerated(').length - 1;
      return count > 0 ? [{ file: file.slice(serverDir.length + 1), count }] : [];
    });
    expect(callers).toEqual([{ file: 'main.ts', count: 1 }]);
  });

  it('bumps the board epoch so an in-flight refresh cannot reinstall a pre-ban snapshot', () => {
    // The lost-bust race: a ban landing WHILE a board refresh is in flight would
    // be overwritten by that refresh's pre-ban snapshot for up to one TTL cycle.
    // bustBoardCaches bumps a monotonic epoch, and each of the four player-derived
    // refreshes (player, guild, deeds board, and now the arena ladder) captures the
    // epoch before its first await and installs its result only if the epoch is
    // unchanged, so the stale snapshot is declined.
    const src = readFileSync(resolve(__dirname, '../../server/main.ts'), 'utf8');
    // Strip `//` line comments (keeping `://` protocol slashes) before every guard
    // substring check below. Without this, a mutation that neutralizes a guard by
    // commenting it out leaves the raw-source substring present in the comment and
    // these pins go falsely green; the sibling board_read_single_flight wiring pins
    // strip the same way.
    const stripComments = (s: string): string => s.replace(/(^|[^:])\/\/.*$/gm, '$1');
    const bustStart = src.indexOf('function bustBoardCaches');
    expect(bustStart).toBeGreaterThan(-1);
    const bustBody = stripComments(src.slice(bustStart, src.indexOf('}', bustStart)));
    expect(bustBody).toContain('boardEpoch++');
    for (const fn of [
      'refreshLeaderboard',
      'refreshGuildLeaderboard',
      'refreshDeedsBoard',
      'refreshArena',
    ]) {
      const start = src.indexOf(`async function ${fn}(`);
      expect(start, `${fn} not found`).toBeGreaterThan(-1);
      // The function body runs to its column-0 closing brace (every inner brace is
      // indented), so `\n}\n` after the signature bounds it.
      const fnBody = stripComments(src.slice(start, src.indexOf('\n}\n', start)));
      expect(fnBody, `${fn} must capture the epoch before its await`).toContain(
        'const epoch = boardEpoch;',
      );
      expect(fnBody, `${fn} must guard the install on the epoch`).toContain(
        'if (boardEpoch === epoch)',
      );
    }
  });

  it('the legacy arena and project-stats arms funnel into the shared getters and rate-limit', () => {
    // Acceptance-criterion 1's legacy-arm half: the legacy main.ts branches reach the
    // SAME cache getters the migrated RouteDef handlers use (so both arms share one
    // cache), no longer inline the raw db reads, and carry the public-read limiter.
    const src = readFileSync(resolve(__dirname, '../../server/main.ts'), 'utf8');
    const stripComments = (s: string): string => s.replace(/(^|[^:])\/\/.*$/gm, '$1');

    const arenaStart = src.indexOf("=== '/api/arena/leaderboard'");
    expect(arenaStart).toBeGreaterThan(-1);
    const arenaArm = stripComments(src.slice(arenaStart, src.indexOf('\n    }', arenaStart)));
    expect(arenaArm).toContain('getArenaLeaderboard(format)');
    expect(arenaArm).toContain('publicReadRateLimited(req)');
    expect(arenaArm).not.toContain('topArenaRatings(');

    const statsStart = src.indexOf("=== '/api/project-stats'");
    expect(statsStart).toBeGreaterThan(-1);
    const statsArm = stripComments(src.slice(statsStart, src.indexOf('\n    }', statsStart)));
    expect(statsArm).toContain('getAccountsCreatedCount()');
    expect(statsArm).toContain('getCharactersCreatedCount()');
    expect(statsArm).toContain('publicReadRateLimited(req)');
    expect(statsArm).not.toContain('getAccountsCount(');
  });
});
