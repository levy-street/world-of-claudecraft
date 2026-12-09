// Disposable database only; opt in with TEST_DATABASE_URL to prove the actual SQL.
//
// The name column is created COLLATE "C" on purpose: under a byte-order
// collation the historical `ORDER BY name` ranked every "BO..." name ahead of
// "Bo", so a short exact name fell off the capped typeahead and the Social
// window's add-friend flow reported "no player named Bo". The fixed query must
// keep the exact match first whatever the column collation.
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CHARACTER_SEARCH_SQL, characterSearchParams } from '../server/character_search_db';

const adminUrl = process.env.TEST_DATABASE_URL;
const database = `woc_character_search_${process.pid}_${process.env.VITEST_WORKER_ID ?? '0'}`;
const target = adminUrl ? new URL(adminUrl) : null;
if (target) target.pathname = `/${database}`;

const REALM = 'search-test';
const LIMIT = 8;

const NAMES = [
  'Bo',
  'Al',
  'Ann',
  // Many longer names sharing each short prefix, several of which sort
  // before the exact name under byte order (uppercase second letter).
  ...['BOAR', 'BOBBY', 'BOCK', 'BODE', 'BOFF', 'BOGG', 'BOHR', 'BOLT', 'BONK', 'BORK'],
  ...['Boa', 'Bob', 'Bobby', 'Bodkin', 'Borin', 'Bowen'],
  ...['ALA', 'ALB', 'ALC', 'ALD', 'ALE', 'ALF', 'ALG', 'ALH', 'ALI', 'Aldric'],
  ...['ANNA', 'ANNE', 'ANNIKA', 'ANNO', 'ANNU', 'ANNY', 'ANNZ', 'ANNX', 'ANNW', 'Anna Lee'],
  // Longer names for the no-regression case.
  'Thandor',
  'Thandoria',
  'Thanos',
  'Thane',
];

(adminUrl ? describe : describe.skip)('character typeahead ranking (real Postgres)', () => {
  let admin: Pool;
  let pool: Pool;
  let client: Client;
  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`CREATE DATABASE "${database}"`);
    pool = new Pool({ connectionString: target!.toString() });
    client = new Client({ connectionString: target!.toString() });
    await client.connect();
    await client.query(`
      CREATE TABLE characters (id SERIAL PRIMARY KEY, name TEXT COLLATE "C" NOT NULL,
        class TEXT NOT NULL DEFAULT 'mage', level INT NOT NULL DEFAULT 1, realm TEXT NOT NULL);
      CREATE INDEX characters_realm_lower_name_prefix
        ON characters (realm, lower(name) text_pattern_ops);
    `);
    await client.query('INSERT INTO characters (name, realm) SELECT unnest($1::text[]), $2', [
      NAMES,
      REALM,
    ]);
  }, 30_000);
  afterAll(async () => {
    await client?.end();
    await pool?.end();
    if (admin) {
      await admin.query(`DROP DATABASE IF EXISTS "${database}"`);
      await admin.end();
    }
  });

  const search = async (q: string): Promise<string[]> => {
    const params = characterSearchParams(REALM, q, LIMIT);
    if (!params) return [];
    const res = await pool.query(CHARACTER_SEARCH_SQL, params);
    return res.rows.map((r: { name: string }) => r.name);
  };

  it.each(['Bo', 'Al', 'Ann'])(
    'reproduces the cause: plain ORDER BY name evicts "%s" under byte order',
    async (q) => {
      const res = await pool.query(
        `SELECT name FROM characters WHERE realm = $1 AND lower(name) LIKE lower($2) ESCAPE '\\'
       ORDER BY name LIMIT $3`,
        [REALM, `${q}%`, LIMIT],
      );
      expect(res.rows.map((r: { name: string }) => r.name)).not.toContain(q);
    },
  );

  it.each([
    ['Bo', 'Bo'],
    ['Al', 'Al'],
    ['Ann', 'Ann'],
  ])('returns the exact short name %s first among many longer matches', async (q, exact) => {
    const names = await search(q);
    expect(names).toHaveLength(LIMIT);
    expect(names[0]).toBe(exact);
  });

  it('matches the exact name case-insensitively', async () => {
    expect((await search('bo'))[0]).toBe('Bo');
    expect((await search('ANN'))[0]).toBe('Ann');
    expect((await search('aL'))[0]).toBe('Al');
  });

  it('keeps name order for the rest, and for longer queries', async () => {
    const bo = await search('Bo');
    expect(bo.slice(1)).toEqual([...bo.slice(1)].sort());
    expect(await search('Than')).toEqual(['Thandor', 'Thandoria', 'Thane', 'Thanos']);
    expect(await search('Thandor')).toEqual(['Thandor', 'Thandoria']);
  });
});
