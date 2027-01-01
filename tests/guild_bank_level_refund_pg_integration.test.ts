// The retired guild ladder's one-time refund against a REAL Postgres
// (server/guild_bank_level_refund.ts): the treasury credit, the slot reset,
// the ledger row, every item kept, idempotence across a second boot, and the
// realm scope. Set TEST_DATABASE_URL to run (CI does); skipped otherwise. The
// unit suite (tests/server/guild_bank_level_refund.test.ts) scripts the client.
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { materialSourceConnection } from '../server/material_source_connection';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
const VERIFY_DB = 'wocc_guild_bank_refund_verify';

function verifyUrl(admin: string): string {
  const u = new URL(admin);
  u.pathname = `/${VERIFY_DB}`;
  return u.toString();
}

// server/db.ts reads DATABASE_URL at module load; nothing above imports it.
if (ADMIN_URL) process.env.DATABASE_URL = verifyUrl(ADMIN_URL);

const describeDb = ADMIN_URL ? describe : describe.skip;

const REALM = 'refund-verify';
const OTHER_REALM = 'refund-other';

describeDb('guild bank ladder refund against real Postgres', () => {
  let admin: Pool;
  let pool: Pool;
  let db: typeof import('../server/db');
  let refund: typeof import('../server/guild_bank_level_refund');
  let seq = 0;

  beforeAll(async () => {
    admin = new Pool({ connectionString: ADMIN_URL, max: 2 });
    const own = new URL(ADMIN_URL as string).pathname.replace(/^\//, '');
    expect(own).not.toBe(VERIFY_DB);
    await admin.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [VERIFY_DB],
    );
    await admin.query(`DROP DATABASE IF EXISTS ${VERIFY_DB}`);
    await admin.query(`CREATE DATABASE ${VERIFY_DB}`);
    db = await import('../server/db');
    refund = await import('../server/guild_bank_level_refund');
    await db.ensureSchema();
    pool = new Pool({ ...materialSourceConnection(verifyUrl(ADMIN_URL as string)), max: 4 });
  }, 120_000);

  afterAll(async () => {
    await pool?.end().catch(() => {});
    await db?.pool?.end().catch(() => {});
    await admin?.end().catch(() => {});
  }, 30_000);

  async function seedGuild(
    realm: string,
    book: Record<string, unknown>,
    rank: 'leader' | 'officer' = 'leader',
  ) {
    seq += 1;
    const account = await pool.query(
      `INSERT INTO accounts (username, password_hash) VALUES ($1, 'x') RETURNING id`,
      [`refund-fixture-${seq}`],
    );
    const accountId = Number(account.rows[0].id);
    const character = await pool.query(
      `INSERT INTO characters (account_id, name, class, realm, level, state)
       VALUES ($1, $2, 'warrior', $3, 10, '{}'::jsonb) RETURNING id`,
      [accountId, `RefundChar${seq}`, realm],
    );
    const characterId = Number(character.rows[0].id);
    const guild = await pool.query(
      `INSERT INTO guilds (name, realm) VALUES ($1, $2) RETURNING id`,
      [`Refund Guild ${seq}`, realm],
    );
    const guildId = Number(guild.rows[0].id);
    await pool.query(
      `INSERT INTO guild_members (guild_id, character_id, rank) VALUES ($1, $2, $3)`,
      [guildId, characterId, rank],
    );
    await pool.query(`INSERT INTO guild_banks (guild_id, realm, data) VALUES ($1, $2, $3)`, [
      guildId,
      realm,
      JSON.stringify(book),
    ]);
    return { accountId, characterId, guildId };
  }

  const deps = (realm: string) => ({
    realm,
    query: (sql: string, values: unknown[]) => pool.query(sql, values),
    connect: () => pool.connect(),
    log: { info: vi.fn(), error: vi.fn() },
  });

  async function bookOf(guildId: number) {
    return (await pool.query('SELECT data FROM guild_banks WHERE guild_id = $1', [guildId])).rows[0]
      .data;
  }

  async function ledgerOf(guildId: number) {
    return (
      await pool.query(
        `SELECT realm, character_id, account_id, op, item_id, count, copper_delta,
                purchased_slots_after, container, container_id,
                counterparty_copper_delta, counterparty_count
           FROM bank_ledger WHERE container = 'guild' AND container_id = $1 ORDER BY id`,
        [guildId],
      )
    ).rows;
  }

  it('credits the treasury, resets the slots, keeps every item, and writes one ledger row', async () => {
    const inventory = [{ itemId: 'wolf_fang', count: 7 }, null, { itemId: 'iron_ore', count: 20 }];
    const g = await seedGuild(REALM, {
      treasury: 1000,
      purchasedSlots: 30,
      inventory,
      someOtherKey: 'kept',
    });
    const counts = await refund.refundRetiredGuildBankLadders(deps(REALM));
    expect(counts.refunded).toBeGreaterThanOrEqual(1);
    expect(await bookOf(g.guildId)).toEqual({
      treasury: 1000 + 90_000 + 25_000,
      purchasedSlots: 0,
      inventory,
      someOtherKey: 'kept',
    });
    const rows = await ledgerOf(g.guildId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      realm: REALM,
      character_id: g.characterId,
      account_id: g.accountId,
      op: 'refund_slots',
      item_id: null,
      count: null,
      purchased_slots_after: 0,
      container: 'guild',
      // container_id is BIGINT, which node-postgres returns as a string.
      container_id: String(g.guildId),
    });
    expect(Number(rows[0].copper_delta)).toBe(115_000);
    expect(Number(rows[0].counterparty_copper_delta)).toBe(0);

    // A second boot finds nothing owed and changes nothing.
    await refund.refundRetiredGuildBankLadders(deps(REALM));
    expect((await bookOf(g.guildId)).treasury).toBe(116_000);
    expect(await ledgerOf(g.guildId)).toHaveLength(1);
  });

  it('refunds paid socket unlocks with the ladder, resets the count, and keeps every socketed bag', async () => {
    const socketBags = ['silkspun_satchel', null, 'linen_pouch', null];
    const g = await seedGuild(REALM, {
      treasury: 0,
      purchasedSlots: 24,
      unlockedSockets: 2,
      socketBags,
      inventory: [],
      vaultRungs: 1,
      vault: [{ itemId: 'copper_ore', count: 9 }],
    });
    await refund.refundRetiredGuildBankLadders(deps(REALM));
    const owed = 90_000 + 937_500 + 1_250_000;
    expect(await bookOf(g.guildId)).toEqual({
      treasury: owed,
      purchasedSlots: 0,
      unlockedSockets: 0,
      socketBags,
      inventory: [],
      // Vault upgrades are not part of the refund: kept as bought.
      vaultRungs: 1,
      vault: [{ itemId: 'copper_ore', count: 9 }],
    });
    const rows = await ledgerOf(g.guildId);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].copper_delta)).toBe(owed);
    // A second boot owes nothing (both counts are 0).
    await refund.refundRetiredGuildBankLadders(deps(REALM));
    expect(await ledgerOf(g.guildId)).toHaveLength(1);
  });

  it('a book with only paid sockets (no ladder rung) is still a candidate', async () => {
    const g = await seedGuild(REALM, {
      treasury: 10,
      purchasedSlots: 0,
      unlockedSockets: 1,
      inventory: [],
    });
    await refund.refundRetiredGuildBankLadders(deps(REALM));
    expect(await bookOf(g.guildId)).toEqual({
      treasury: 10 + 937_500,
      purchasedSlots: 0,
      unlockedSockets: 0,
      inventory: [],
    });
  });

  it('leaves a malformed book alone and still refunds the normal one beside it', async () => {
    // A string count must not make the candidate scan's cast throw (which would
    // fail the listing, and so every refund, on every boot).
    const bad = await seedGuild(REALM, {
      treasury: 3,
      purchasedSlots: 'abc',
      unlockedSockets: [1],
      inventory: [],
    });
    const good = await seedGuild(REALM, { treasury: 0, purchasedSlots: 24, inventory: [] });
    const counts = await refund.refundRetiredGuildBankLadders(deps(REALM));
    expect(counts.failed).toBe(0);
    expect(await bookOf(bad.guildId)).toEqual({
      treasury: 3,
      purchasedSlots: 'abc',
      unlockedSockets: [1],
      inventory: [],
    });
    expect(await ledgerOf(bad.guildId)).toHaveLength(0);
    expect((await bookOf(good.guildId)).treasury).toBe(90_000);
  });

  it('never touches another realm, and skips a guild with no Guild Master', async () => {
    const other = await seedGuild(OTHER_REALM, { treasury: 5, purchasedSlots: 24, inventory: [] });
    const leaderless = await seedGuild(
      REALM,
      { treasury: 5, purchasedSlots: 24, inventory: [] },
      'officer',
    );
    const counts = await refund.refundRetiredGuildBankLadders(deps(REALM));
    expect(counts.no_leader).toBe(1);
    expect(await bookOf(other.guildId)).toEqual({ treasury: 5, purchasedSlots: 24, inventory: [] });
    expect(await bookOf(leaderless.guildId)).toEqual({
      treasury: 5,
      purchasedSlots: 24,
      inventory: [],
    });
    expect(await ledgerOf(other.guildId)).toHaveLength(0);
    expect(await ledgerOf(leaderless.guildId)).toHaveLength(0);
  });
});
