// Opt-in REAL-Postgres proof for the World Market's per-seller rows: the boot
// backfill through the real ensureSchema, the one-statement write, and the
// range read that puts the book back together. A mocked pool can pin the SQL's
// text but not that Postgres accepts it, that the key range is right under the
// server's own collation, or that a failed statement leaves both halves undone.
//
// DISPOSABLE DATABASE, NEVER A SHARED ONE (the account_wealth_pg_integration
// discipline): DROP and CREATE a private database on the server
// TEST_DATABASE_URL points at. Skips green without it.
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { materialSourceConnection } from '../server/material_source_connection';
import type { MarketPartitionSave } from '../src/sim/market_partitions';
import type { MarketSave } from '../src/sim/sim';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
const VERIFY_DB = 'wocc_market_partition_verify';

function verifyUrl(admin: string): string {
  const u = new URL(admin);
  u.pathname = `/${VERIFY_DB}`;
  return u.toString();
}

// server/db.ts reads DATABASE_URL when it loads; nothing above imports it.
if (ADMIN_URL) process.env.DATABASE_URL = verifyUrl(ADMIN_URL);

const describeDb = ADMIN_URL ? describe : describe.skip;

describeDb('market seller rows (REAL Postgres)', () => {
  let admin: Pool;
  let pool: Pool;
  let db: typeof import('../server/db');
  let realm: string;

  const listing = (id: number, sellerKey: string, secondsLeft: number) => ({
    id,
    sellerKey,
    sellerName: sellerKey,
    itemId: 'wolf_fang',
    count: 2,
    price: 30,
    secondsLeft,
  });
  const BOOK: MarketSave = {
    listings: [listing(1001, '12', 400), listing(1002, 'Old: Name', 300), listing(1003, '12', 200)],
    collections: [
      { key: '12', copper: 75, items: [{ itemId: 'copper_ore', count: 3 }] },
      { key: '13', copper: 0, items: [] },
    ],
    orders: [
      { id: 4, buyerKey: '14', buyerName: 'B', itemId: 'copper_ore', count: 2, unitPrice: 5 },
    ],
    nextListingId: 1004,
    nextOrderId: 5,
  };

  async function put(key: string, data: unknown): Promise<void> {
    await pool.query(
      `INSERT INTO world_state (key, data) VALUES ($1, $2::jsonb)
       ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data`,
      [key, JSON.stringify(data)],
    );
  }
  async function marketKeys(): Promise<string[]> {
    const res = await pool.query(`SELECT key FROM world_state WHERE key LIKE 'market%'`);
    return res.rows.map((row) => String(row.key)).sort();
  }

  beforeAll(async () => {
    admin = new Pool({ connectionString: ADMIN_URL, max: 2 });
    expect(new URL(ADMIN_URL as string).pathname.replace(/^\//, '')).not.toBe(VERIFY_DB);
    await admin.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [VERIFY_DB],
    );
    await admin.query(`DROP DATABASE IF EXISTS ${VERIFY_DB}`);
    await admin.query(`CREATE DATABASE ${VERIFY_DB}`);
    db = await import('../server/db');
    realm = (await import('../server/realm')).REALM;
    await db.ensureSchema();
    pool = new Pool({ ...materialSourceConnection(verifyUrl(ADMIN_URL as string)), max: 4 });
  }, 120_000);

  afterAll(async () => {
    await pool?.end().catch(() => {});
    await db?.pool?.end().catch(() => {});
    await admin?.end().catch(() => {});
  }, 30_000);

  beforeEach(async () => {
    await pool.query(`DELETE FROM world_state WHERE key LIKE 'market%'`);
  });

  it('splits the old row at boot, once, keeping it and every other realm untouched', async () => {
    await put('market_backfill_done', {});
    await put(`market:${realm}`, BOOK);
    await put('market:Elsewhere', BOOK);
    await db.ensureSchema();

    expect(await marketKeys()).toEqual(
      [
        `market:${realm}`,
        `market:${realm}:header`,
        `market:${realm}:s:12`,
        `market:${realm}:s:14`,
        `market:${realm}:s:Old%3A%20Name`,
        'market:Elsewhere',
        'market_backfill_done',
        `market_partition_done:${realm}`,
      ].sort(),
    );
    const loaded = await db.loadMarketState();
    // The empty bucket for '13' is the one thing with no row.
    expect(loaded).toEqual({ ...BOOK, collections: [BOOK.collections[0]], clock: 0 });

    // A second boot must not put the frozen row back over live changes.
    const save: MarketPartitionSave = {
      header: { clock: 60, nextListingId: 1004, nextOrderId: 5 },
      partitions: [{ sellerKey: '12', row: null }],
    };
    await db.saveMarketState(save);
    await db.ensureSchema();
    const later = await db.loadMarketState();
    expect(later?.listings.map((l) => [l.id, l.secondsLeft])).toEqual([[1002, 240]]);
    expect(later?.collections).toEqual([]);
  }, 120_000);

  it('writes and removes sellers in one statement that fails as a whole', async () => {
    await put(`market_partition_done:${realm}`, {});
    const row = { clock: 1, collections: [{ key: 'Oldname', copper: 9, items: [] }] };
    await db.saveMarketState({
      header: { clock: 1, nextListingId: 1, nextOrderId: 1 },
      partitions: [{ sellerKey: 'Oldname', row }],
    });
    const rename: MarketPartitionSave = {
      header: { clock: 2, nextListingId: 1, nextOrderId: 1 },
      partitions: [
        { sellerKey: 'Oldname', row: null },
        { sellerKey: '12', row: { clock: 2, collections: [{ key: '12', copper: 9, items: [] }] } },
      ],
    };
    const gold = async () =>
      (await db.loadMarketState())?.collections.map((c) => [c.key, c.copper]) ?? [];

    await pool.query(`CREATE FUNCTION market_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.key LIKE '%:s:12' THEN RAISE EXCEPTION 'refused'; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER market_refuse BEFORE INSERT ON world_state
      FOR EACH ROW EXECUTE FUNCTION market_refuse()`);
    try {
      await expect(db.saveMarketState(rename)).rejects.toThrow('refused');
      expect(await gold()).toEqual([['Oldname', 9]]);
    } finally {
      await pool.query('DROP TRIGGER market_refuse ON world_state');
      await pool.query('DROP FUNCTION market_refuse()');
    }
    await db.saveMarketState(rename);
    expect(await gold()).toEqual([['12', 9]]);
  });

  it('does not deadlock with an older process still saving the whole-book row', async () => {
    await put('market_backfill_done', {});
    await put(`market:${realm}`, BOOK);
    let booting = true;
    const failures: unknown[] = [];
    let saves = 0;
    const olderProcess = async () => {
      while (booting) {
        await put(`market:${realm}`, BOOK).then(
          () => saves++,
          (err) => failures.push(err),
        );
      }
    };
    const older = olderProcess();
    try {
      await db.ensureSchema();
    } finally {
      booting = false;
      await older;
    }
    expect(saves).toBeGreaterThan(0);
    expect(failures).toEqual([]);
    expect(await marketKeys()).toContain(`market:${realm}:s:12`);
  }, 120_000);
});
