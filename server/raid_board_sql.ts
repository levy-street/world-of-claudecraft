// The raid board's SQL TEXT: the weighted raid score as a SQL expression over
// characters.state (derived from src/sim/raid_board.ts, so the board and the
// sim can never disagree on what counts) and the partial expression indexes
// the player read matches. Pure and dependency-free (no pool, no db.ts import)
// so server/concurrent_indexes.ts can import it without a cycle and a Vitest
// can pin the exact text.

import { heroicClearKey, RAID_BOARD_ROOM_IDS, RAID_HEROIC_WEIGHT } from '../src/sim/raid_board';

// Room ids are interpolated into SQL text (a JSON key cannot be a bind
// parameter inside an index expression), so refuse anything but a plain id.
const SAFE_ROOM_ID = /^[a-z0-9_]+$/;
for (const room of RAID_BOARD_ROOM_IDS) {
  if (!SAFE_ROOM_ID.test(room)) throw new Error(`unsafe raid room id for SQL: ${room}`);
}

/** The JSONB clear counter for one dungeonClears key of `stateCol`, with the
 *  JS rule's tolerance (src/sim/raid_board.ts raidClearsFromRecord): only a
 *  JSON number counts, floored, never below 0; a string, null, negative or
 *  absent value reads 0. Cast-safe on purpose: this text is an INDEX
 *  expression, evaluated on every characters write, so a bare ::int would turn
 *  one malformed value into a failed character save (and an INVALID index
 *  build). numeric, not int, so no value can overflow either. */
function clearSql(stateCol: string, key: string): string {
  const node = `${stateCol}->'deedStats'->'dungeonClears'`;
  return (
    `(CASE WHEN jsonb_typeof(${node}->'${key}') = 'number' ` +
    `THEN GREATEST(floor((${node}->>'${key}')::numeric), 0) ELSE 0 END)`
  );
}

/** Summed normal clears over every raid room, as a SQL expression. */
export function raidNormalSql(stateCol: string): string {
  return `(${RAID_BOARD_ROOM_IDS.map((r) => clearSql(stateCol, r)).join(' + ')})`;
}

/** Summed heroic clears over every raid room, as a SQL expression. */
export function raidHeroicSql(stateCol: string): string {
  return `(${RAID_BOARD_ROOM_IDS.map((r) => clearSql(stateCol, heroicClearKey(r))).join(' + ')})`;
}

/** The weighted raid score (src/sim/raid_board.ts raidScore), as SQL. The
 *  player read predicates and orders on exactly this text for `state`, so the
 *  partial expression indexes below match it. */
export function raidScoreSql(stateCol: string): string {
  return `(${raidNormalSql(stateCol)} + ${RAID_HEROIC_WEIGHT} * ${raidHeroicSql(stateCol)})`;
}

/** The player read's score expression; the indexes below key on exactly this. */
export const RAID_SCORE_EXPR = raidScoreSql('state');

// The ONE partial expression index both player reads use, built post-boot by
// CREATE INDEX CONCURRENTLY (server/concurrent_indexes.ts: characters is a big
// live table, so a transactional boot build would block saves for the whole
// scan). Partial on a positive score, so only characters with a raid kill are
// indexed. The cross-realm read walks it in score order directly; the realm
// read walks the same index and filters on realm, which stays bounded by the
// (small) raiding population. One index, not a realm composite plus a global
// twin, on purpose: each build is a full detoasting scan of characters and
// each index is an extra insert on every raider save, so the second one would
// double both for a read that the partial index already keeps small. Until it
// finishes building the read still answers, by a scan bounded by the player
// read's own short statement timeout (server/raid_board_db.ts).
//
// The name carries a version because the indexed expression is DERIVED from the
// raid room list: a new raid room changes the expression, and IF NOT EXISTS
// would keep the stale index under the old name while the reader stops
// matching it. Bump the version (and retire the old name through retireSql)
// whenever RAID_BOARD_ROOM_IDS changes; tests/raid_board_db.test.ts pins the
// room list to force that decision.
export const RAID_SCORE_INDEX = 'characters_raid_score_v1';

export const RAID_SCORE_INDEX_SQL = `
CREATE INDEX CONCURRENTLY IF NOT EXISTS ${RAID_SCORE_INDEX}
  ON characters (${RAID_SCORE_EXPR} DESC) WHERE ${RAID_SCORE_EXPR} > 0
`;

function invalidCheckSql(name: string): string {
  return `SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('${name}') AND NOT indisvalid`;
}

export const RAID_SCORE_INVALID_INDEX_CHECK_SQL = invalidCheckSql(RAID_SCORE_INDEX);
export const RAID_SCORE_INVALID_INDEX_DROP_SQL = `DROP INDEX CONCURRENTLY IF EXISTS ${RAID_SCORE_INDEX}`;
