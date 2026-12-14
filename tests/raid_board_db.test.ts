// The raid board's SQL: the score expression derived from the sim's rule, the
// partial expression index it must match verbatim, and the two board reads
// (eligibility screen, realm scope, the decided tie order, row mapping).
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Recorded {
  timeoutMs: number;
  text: string;
  values: unknown[] | undefined;
}
const recorded: Recorded[] = [];
let nextRows: Record<string, unknown>[] = [];

vi.mock('../server/db', () => ({
  DB_HEAVY_STATEMENT_TIMEOUT_MS: 12_345,
  ELIGIBLE_ACCOUNT_SQL: 'ELIGIBLE_PREDICATE',
  runWithStatementTimeout: async (
    timeoutMs: number,
    fn: (q: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>) => unknown,
  ) =>
    fn(async (text, values) => {
      recorded.push({ timeoutMs, text, values });
      return { rows: nextRows };
    }),
}));

const { RAID_PLAYERS_TIMEOUT_MS, topRaidGuilds, topRaidPlayers } = await import(
  '../server/raid_board_db'
);
const sql = await import('../server/raid_board_sql');
const { REALM } = await import('../server/realm');

afterEach(() => {
  recorded.length = 0;
  nextRows = [];
});

const CLEAR = (col: string, key: string) =>
  `(CASE WHEN jsonb_typeof(${col}->'deedStats'->'dungeonClears'->'${key}') = 'number' ` +
  `THEN GREATEST(floor((${col}->'deedStats'->'dungeonClears'->>'${key}')::numeric), 0) ELSE 0 END)`;
const NORMAL = (col: string) =>
  `(${CLEAR(col, 'ignivar_inner_crucible')} + ${CLEAR(col, 'ignivar_raid_arena')} + ` +
  `${CLEAR(col, 'nythraxis_boss_arena')})`;
const HEROIC = (col: string) =>
  `(${CLEAR(col, 'ignivar_inner_crucible:heroic')} + ${CLEAR(col, 'ignivar_raid_arena:heroic')} + ` +
  `${CLEAR(col, 'nythraxis_boss_arena:heroic')})`;

describe('raid score SQL text', () => {
  it('reads a clear count cast-safely: only a JSON number, floored, never negative', () => {
    // An index expression runs on every characters write: no bare ::int cast.
    expect(sql.RAID_SCORE_EXPR).not.toContain('::int');
    expect(CLEAR('state', 'x')).toContain("jsonb_typeof(state->'deedStats'->'dungeonClears'->'x')");
  });

  it('spells the weighted sum over every raid room literally', () => {
    // Pinned as a literal: a new raid room changes this text, which must
    // bump the versioned index names below (the IF NOT EXISTS trap).
    expect(sql.raidNormalSql('state')).toBe(NORMAL('state'));
    expect(sql.raidHeroicSql('c.state')).toBe(HEROIC('c.state'));
    expect(sql.RAID_SCORE_EXPR).toBe(`(${NORMAL('state')} + 3 * ${HEROIC('state')})`);
  });

  it('builds ONE versioned partial index concurrently on the exact read expression', () => {
    expect(sql.RAID_SCORE_INDEX).toBe('characters_raid_score_v1');
    const e = sql.RAID_SCORE_EXPR;
    // Score-only (no realm column): one index serves both scopes, so each
    // deploy builds one detoasting scan and each raider save inserts once.
    expect(sql.RAID_SCORE_INDEX_SQL.trim()).toBe(
      `CREATE INDEX CONCURRENTLY IF NOT EXISTS characters_raid_score_v1\n` +
        `  ON characters (${e} DESC) WHERE ${e} > 0`,
    );
    expect(sql.RAID_SCORE_INVALID_INDEX_DROP_SQL).toBe(
      'DROP INDEX CONCURRENTLY IF EXISTS characters_raid_score_v1',
    );
    expect(sql.RAID_SCORE_INVALID_INDEX_CHECK_SQL).toContain(
      "to_regclass('characters_raid_score_v1') AND NOT indisvalid",
    );
    expect(Object.keys(sql).filter((k) => /GLOBAL/.test(k))).toEqual([]);
  });
});

describe('topRaidPlayers', () => {
  it('reads the realm board on the indexed expression with the decided tie order', async () => {
    await topRaidPlayers(50);
    expect(recorded).toHaveLength(1);
    const { text, values, timeoutMs } = recorded[0];
    const e = sql.RAID_SCORE_EXPR;
    // Its own short bound, never the heavy 60 s one (mocked here as 12_345).
    expect(RAID_PLAYERS_TIMEOUT_MS).toBe(5_000);
    expect(timeoutMs).toBe(5_000);
    expect(values).toEqual([REALM, 50]);
    expect(text).toContain('WHERE realm = $1 AND state IS NOT NULL');
    expect(text).toContain(`AND ${e} > 0`);
    expect(text).toContain('WHERE a.id = characters.account_id AND ELIGIBLE_PREDICATE');
    expect(text).toContain(`ORDER BY ${e} DESC, ${HEROIC('state')} DESC, name ASC LIMIT $2`);
  });

  it('drops the realm filter on the global board and clamps the limit', async () => {
    await topRaidPlayers(50_000, { global: true });
    const { text, values } = recorded[0];
    expect(text).not.toContain('realm = $1');
    expect(text).toContain('LIMIT $1');
    expect(text).toContain(`AND ${sql.RAID_SCORE_EXPR} > 0`);
    expect(text).toContain('WHERE a.id = characters.account_id AND ELIGIBLE_PREDICATE');
    expect(values).toEqual([1000]);
  });

  it('clamps a zero, negative or NaN limit up to one row', async () => {
    for (const bad of [0, -5, Number.NaN]) {
      recorded.length = 0;
      await topRaidPlayers(bad, { global: true });
      expect(recorded[0].values, String(bad)).toEqual([1]);
    }
  });

  it('maps rows, numbers from pg strings and an empty guild to null', async () => {
    nextRows = [
      {
        name: 'Aela',
        class: 'mage',
        level: '60',
        realm: 'Claudemoon',
        guild_name: '',
        normal_clears: '4',
        heroic_clears: '2',
        score: '10',
      },
      {
        name: 'Borin',
        class: 'warrior',
        level: 58,
        realm: 'Claudemoon',
        guild_name: 'Iron Oath',
        normal_clears: 1,
        heroic_clears: 0,
        score: 1,
      },
    ];
    expect(await topRaidPlayers(5)).toEqual([
      {
        name: 'Aela',
        class: 'mage',
        level: 60,
        realm: 'Claudemoon',
        guild: null,
        normalClears: 4,
        heroicClears: 2,
        score: 10,
      },
      {
        name: 'Borin',
        class: 'warrior',
        level: 58,
        realm: 'Claudemoon',
        guild: 'Iron Oath',
        normalClears: 1,
        heroicClears: 0,
        score: 1,
      },
    ]);
  });
});

describe('topRaidGuilds', () => {
  it('sums current eligible members per guild, realm-scoped, with the decided tie order', async () => {
    await topRaidGuilds(25);
    const { text, values } = recorded[0];
    expect(values).toEqual([REALM, 25]);
    expect(text).toContain('JOIN guild_members gm ON gm.guild_id = g.id');
    expect(text).toContain('JOIN characters c ON c.id = gm.character_id');
    expect(text).toContain('WHERE a.id = c.account_id AND ELIGIBLE_PREDICATE');
    // Every eligible member counts toward memberCount, raider or not.
    expect(text).toContain('COUNT(gm.character_id) AS member_count');
    expect(text).toContain('WHERE g.realm = $1 AND c.state IS NOT NULL');
    // The sums come from a raider-only subquery on the indexed expression, so
    // raid state is decompressed only for characters with a raid kill.
    const e = sql.RAID_SCORE_EXPR;
    expect(text).toContain(`${e} AS score`);
    expect(text).toContain(`WHERE state IS NOT NULL AND ${e} > 0) r ON r.id = c.id`);
    expect(text).toContain('LEFT JOIN (SELECT id,');
    expect(text).toContain(`${HEROIC('state')} AS heroic_clears`);
    expect(text).toContain('COALESCE(SUM(r.normal_clears), 0) AS normal_clears');
    expect(text).toContain('COALESCE(SUM(r.heroic_clears), 0) AS heroic_clears');
    expect(text).toContain('COALESCE(SUM(r.score), 0) AS score');
    expect(text).toContain('HAVING COALESCE(SUM(r.score), 0) > 0');
    expect(text).not.toContain('c.state->');
    expect(text).toContain('ORDER BY score DESC, heroic_clears DESC, g.name ASC');
  });

  it('reads every realm on the global board and maps counts', async () => {
    nextRows = [
      {
        name: 'Iron Oath',
        realm: 'Other',
        member_count: '12',
        normal_clears: '30',
        heroic_clears: '5',
        score: '45',
      },
    ];
    const rows = await topRaidGuilds(5, { global: true });
    expect(recorded[0].text).not.toContain('g.realm = $1');
    expect(recorded[0].values).toEqual([5]);
    recorded.length = 0;
    await topRaidGuilds(50_000);
    expect(recorded[0].values).toEqual([REALM, 1000]);
    expect(rows).toEqual([
      {
        name: 'Iron Oath',
        realm: 'Other',
        memberCount: 12,
        normalClears: 30,
        heroicClears: 5,
        score: 45,
      },
    ]);
  });
});
