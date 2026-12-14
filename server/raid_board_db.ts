// SQL boundary for the raid board (characters and guilds ranked by weighted
// raid boss kills; the rule lives in src/sim/raid_board.ts). There is no new
// table and no new counter: the score is derived from the persisted Book of
// Deeds clear record (characters.state -> deedStats.dungeonClears), which the
// sim has written for every raid room since that room's deed shipped, so the
// board is backfilled by construction.
//
// Both reads are viewer-identical aggregates, so they are only ever reached
// through the TTL + single-flight cache in server/raid_board.ts, never per
// request. The player read matches the partial expression index in
// raid_board_sql.ts (only characters with a positive score are indexed, so the
// index stays as small as the raiding population) and carries its OWN short
// statement timeout rather than assuming the index exists (a fresh deploy
// before the concurrent build lands, or an INVALID index awaiting the next
// boot, would otherwise run a full detoasting scan for the heavy 60 s bound).
// The guild read is the topGuilds GROUP BY shape (server/guild_board_db.ts),
// but it reads raid state only for RAIDERS: the member join keeps characters
// for eligibility and the count, and the sums come from a raider subquery the
// partial index serves, so the cost scales with raiders, not guild size.

import { LEADERBOARD_MAX } from '../src/sim/leaderboard_page';
import type { PlayerClass } from '../src/sim/types';
import { DB_HEAVY_STATEMENT_TIMEOUT_MS, ELIGIBLE_ACCOUNT_SQL, runWithStatementTimeout } from './db';
import { raidHeroicSql, raidNormalSql, RAID_SCORE_EXPR as SCORE_EXPR } from './raid_board_sql';
import { REALM } from './realm';

export interface RaidPlayerRow {
  name: string;
  class: PlayerClass;
  level: number;
  realm: string;
  guild: string | null;
  normalClears: number;
  heroicClears: number;
  score: number;
}

export interface RaidGuildRow {
  name: string;
  realm: string;
  memberCount: number;
  normalClears: number;
  heroicClears: number;
  score: number;
}

// The guild display name per ranked character, a SELECT-list scalar subquery
// (guild_members is keyed on character_id), the topLifetimeXp shape.
const GUILD_NAME_SQL = `(SELECT g.name
                  FROM guild_members gm
                  JOIN guilds g ON g.id = gm.guild_id
                 WHERE gm.character_id = characters.id) AS guild_name`;

/** The player read's own bound (the GUILD_BANK_LOG_TIMEOUT_MS precedent):
 *  milliseconds on the index, so a degraded scan fails fast and the cache
 *  serves its stale or empty board instead of holding a pooled client. */
export const RAID_PLAYERS_TIMEOUT_MS = 5_000;

function cap(limit: number): number {
  return Math.max(1, Math.min(LEADERBOARD_MAX, Math.floor(limit) || 1));
}

/** Characters ranked by raid score (ties: more heroic kills, then name).
 *  Realm-scoped unless `global`; banned and suspended accounts are excluded
 *  by the shared eligibility predicate, like every public board. */
export async function topRaidPlayers(
  limit = LEADERBOARD_MAX,
  opts: { global?: boolean } = {},
): Promise<RaidPlayerRow[]> {
  const select = `SELECT name, class, level, realm,
                ${raidNormalSql('state')} AS normal_clears,
                ${raidHeroicSql('state')} AS heroic_clears,
                ${SCORE_EXPR} AS score,
                ${GUILD_NAME_SQL}
           FROM characters`;
  const filter = `state IS NOT NULL
            AND ${SCORE_EXPR} > 0
            AND EXISTS (SELECT 1 FROM accounts a
                         WHERE a.id = characters.account_id AND ${ELIGIBLE_ACCOUNT_SQL})`;
  const order = `ORDER BY ${SCORE_EXPR} DESC, ${raidHeroicSql('state')} DESC, name ASC`;
  const res = await runWithStatementTimeout(RAID_PLAYERS_TIMEOUT_MS, (query) =>
    opts.global
      ? query(`${select} WHERE ${filter} ${order} LIMIT $1`, [cap(limit)])
      : query(`${select} WHERE realm = $1 AND ${filter} ${order} LIMIT $2`, [REALM, cap(limit)]),
  );
  return res.rows.map((r) => ({
    name: r.name,
    class: r.class,
    level: Number(r.level),
    realm: r.realm,
    guild: typeof r.guild_name === 'string' && r.guild_name !== '' ? r.guild_name : null,
    normalClears: Number(r.normal_clears),
    heroicClears: Number(r.heroic_clears),
    score: Number(r.score),
  }));
}

/** Guilds ranked by the SUM of their CURRENT eligible members' raid scores
 *  (a member who leaves takes their kills with them; the topGuilds rule).
 *  memberCount counts every eligible member, raider or not. Guilds whose
 *  members have no raid kill are not ranked. */
export async function topRaidGuilds(
  limit = LEADERBOARD_MAX,
  opts: { global?: boolean } = {},
): Promise<RaidGuildRow[]> {
  const select = `SELECT g.name, g.realm,
                COUNT(gm.character_id) AS member_count,
                COALESCE(SUM(r.normal_clears), 0) AS normal_clears,
                COALESCE(SUM(r.heroic_clears), 0) AS heroic_clears,
                COALESCE(SUM(r.score), 0) AS score
           FROM guilds g
           JOIN guild_members gm ON gm.guild_id = g.id
           JOIN characters c ON c.id = gm.character_id
            AND EXISTS (SELECT 1 FROM accounts a
                         WHERE a.id = c.account_id AND ${ELIGIBLE_ACCOUNT_SQL})
      LEFT JOIN (SELECT id,
                        ${raidNormalSql('state')} AS normal_clears,
                        ${raidHeroicSql('state')} AS heroic_clears,
                        ${SCORE_EXPR} AS score
                   FROM characters
                  WHERE state IS NOT NULL AND ${SCORE_EXPR} > 0) r ON r.id = c.id`;
  const tail = `GROUP BY g.id, g.name, g.realm
         HAVING COALESCE(SUM(r.score), 0) > 0
          ORDER BY score DESC, heroic_clears DESC, g.name ASC`;
  const res = await runWithStatementTimeout(DB_HEAVY_STATEMENT_TIMEOUT_MS, (query) =>
    opts.global
      ? query(`${select} WHERE c.state IS NOT NULL ${tail} LIMIT $1`, [cap(limit)])
      : query(`${select} WHERE g.realm = $1 AND c.state IS NOT NULL ${tail} LIMIT $2`, [
          REALM,
          cap(limit),
        ]),
  );
  return res.rows.map((r) => ({
    name: r.name,
    realm: r.realm,
    memberCount: Number(r.member_count),
    normalClears: Number(r.normal_clears),
    heroicClears: Number(r.heroic_clears),
    score: Number(r.score),
  }));
}
