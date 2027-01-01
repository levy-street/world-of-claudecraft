import { beforeEach, describe, expect, it, vi } from 'vitest';

// db.ts builds a pg Pool and requires DATABASE_URL at import time; stub both so the
// real module loads and every query goes through a spy (the save_character_and_market
// idiom). This pins the actual SQL insertBankLedgerRow issues, not a mock of it.
const dbMock = vi.hoisted(() => ({ query: vi.fn(), connect: vi.fn() }));
vi.hoisted(() => {
  process.env.DATABASE_URL = 'postgres://test/test';
});
vi.mock('pg', () => ({
  Pool: function Pool() {
    return { query: dbMock.query, connect: dbMock.connect };
  },
}));

import { DB_STATEMENT_TIMEOUT_MS, insertBankLedgerRow, insertBankLedgerRows } from '../server/db';
import {
  GUILD_BANK_LOG_TIMEOUT_MS,
  loadGuildBankLogPage,
  loadGuildBankLogRows,
} from '../server/guild_bank_log_db';
import { REALM } from '../server/realm';

beforeEach(() => {
  dbMock.query.mockReset();
  dbMock.query.mockResolvedValue({ rows: [], rowCount: 0 } as any);
});

describe('insertBankLedgerRow', () => {
  it('issues one parameterized INSERT into bank_ledger with all 13 columns', async () => {
    await insertBankLedgerRow({
      realm: REALM,
      characterId: 42,
      accountId: 7,
      op: 'deposit',
      itemId: 'wolf_fang',
      count: 2,
      instance: null,
      copperDelta: 0,
      purchasedSlotsAfter: 0,
      container: 'personal',
      containerId: null,
    });

    expect(dbMock.query).toHaveBeenCalledTimes(1);
    const [sql, params] = dbMock.query.mock.calls[0];
    expect(sql).toContain('INSERT INTO bank_ledger');
    expect(sql).toContain('realm, character_id, account_id, op, item_id, count, instance');
    expect(sql).toContain('copper_delta, purchased_slots_after, container, container_id');
    expect(sql).toContain('counterparty_copper_delta, counterparty_count');
    // Thirteen bind params, no interpolation: the last placeholder is $13.
    expect(sql).toContain('$13');
    expect(sql).not.toContain('$14');
    // A personal-container row records NO counterparty side, and the two
    // columns bind NULL rather than 0: the audit must skip an unrecorded side,
    // never read it as a balanced op.
    expect(params).toEqual([
      REALM,
      42,
      7,
      'deposit',
      'wolf_fang',
      2,
      null,
      0,
      0,
      'personal',
      null,
      null,
      null,
    ]);
  });

  it('binds a Materials Vault row as container vault with a null container_id', async () => {
    // The vault is a per-character container like 'personal', so it names no
    // container_id and stamps no counterparty side. The container column is a
    // plain TEXT with no CHECK constraint, so this is the whole DDL story for
    // the third value: nothing to migrate, the writer just binds a new literal.
    await insertBankLedgerRow({
      realm: REALM,
      characterId: 42,
      accountId: 7,
      op: 'deposit',
      itemId: 'copper_ore',
      count: 6,
      instance: null,
      copperDelta: 0,
      // The vault's monotonic ladder analogue: the upgrade RUNG, not a slot count.
      purchasedSlotsAfter: 2,
      container: 'vault',
      containerId: null,
    });
    const [, params] = dbMock.query.mock.calls[0];
    expect(params).toEqual([
      REALM,
      42,
      7,
      'deposit',
      'copper_ore',
      6,
      null,
      0,
      2,
      'vault',
      null,
      null,
      null,
    ]);
  });

  it('the batched sibling issues ONE UNNEST insert with thirteen parallel arrays', async () => {
    // insertBankLedgerRows is the vault observer's write path (Bank Storage
    // Phase 03): a deposit-all's N material rows must land as one statement,
    // atomically, in array order. The insertChatLogs UNNEST idiom.
    await insertBankLedgerRows([
      {
        realm: REALM,
        characterId: 42,
        accountId: 7,
        op: 'deposit',
        itemId: 'copper_ore',
        count: 6,
        instance: null,
        copperDelta: 0,
        purchasedSlotsAfter: 1,
        container: 'vault',
        containerId: null,
      },
      {
        realm: REALM,
        characterId: 42,
        accountId: 7,
        op: 'deposit',
        itemId: 'iron_ore',
        count: 2,
        instance: null,
        copperDelta: 0,
        purchasedSlotsAfter: 1,
        container: 'vault',
        containerId: null,
      },
    ]);
    expect(dbMock.query).toHaveBeenCalledTimes(1);
    const [sql, params] = dbMock.query.mock.calls[0];
    expect(sql).toContain('INSERT INTO bank_ledger');
    expect(sql).toContain('realm, character_id, account_id, op, item_id, count, instance');
    expect(sql).toContain('copper_delta, purchased_slots_after, container, container_id');
    expect(sql).toContain('counterparty_copper_delta, counterparty_count');
    expect(sql).toContain('SELECT * FROM unnest(');
    // Thirteen ARRAY bind params, one per column, rows preserved in order.
    expect(sql).toContain('$13');
    expect(sql).not.toContain('$14');
    // ALL thirteen arrays in one literal (the single-row sibling's discipline):
    // spot checks left character_id and account_id unasserted, and both are
    // int[] into overlapping id spaces, so a swapped map at the call site
    // would misattribute every batched audit row with no constraint to catch
    // it. The fixture keeps 42 and 7 distinct so the swap cannot hide.
    expect(params).toEqual([
      [REALM, REALM],
      [42, 42],
      [7, 7],
      ['deposit', 'deposit'],
      ['copper_ore', 'iron_ore'],
      [6, 2],
      [null, null],
      [0, 0],
      [1, 1],
      ['vault', 'vault'],
      [null, null],
      // The unsupplied counterparty side binds null per row, never zero.
      [null, null],
      [null, null],
    ]);
  });

  it('the batched sibling short-circuits an empty batch without touching the pool', async () => {
    await insertBankLedgerRows([]);
    expect(dbMock.query).not.toHaveBeenCalled();
  });

  it('the batched sibling serializes a non-null instance payload per row', async () => {
    // Every VAULT row binds instance null (count-only storage), so this arm
    // exists for the general-purpose contract: a future batched bank/guild
    // caller hands a real payload and it must land as a JSON string the
    // jsonb[] cast parses, riding beside a null in the same array.
    const instance = { signer: 'Ana "quoted" \\ name', rolled: { quality: 'rare' } };
    await insertBankLedgerRows([
      {
        realm: REALM,
        characterId: 42,
        accountId: 7,
        op: 'deposit',
        itemId: 'signed_blade',
        count: 1,
        instance,
        copperDelta: 0,
        purchasedSlotsAfter: 0,
        container: 'personal',
        containerId: null,
      },
      {
        realm: REALM,
        characterId: 42,
        accountId: 7,
        op: 'deposit',
        itemId: 'copper_ore',
        count: 2,
        instance: null,
        copperDelta: 0,
        purchasedSlotsAfter: 1,
        container: 'vault',
        containerId: null,
      },
    ]);
    const [, params] = dbMock.query.mock.calls[0];
    // A LITERAL expected string, not a recomputed JSON.stringify: the escaping
    // of the embedded quote and backslash is the thing under test.
    expect(params[6]).toEqual([
      '{"signer":"Ana \\"quoted\\" \\\\ name","rolled":{"quality":"rare"}}',
      null,
    ]);
  });

  it('binds the counterparty side when the guild observer supplies it', async () => {
    await insertBankLedgerRow({
      realm: REALM,
      characterId: 42,
      accountId: 7,
      op: 'withdraw_gold',
      itemId: null,
      count: null,
      instance: null,
      copperDelta: -1500,
      purchasedSlotsAfter: 24,
      container: 'guild',
      containerId: 913,
      counterpartyCopperDelta: 1500,
      counterpartyCount: 0,
    });
    const [, params] = dbMock.query.mock.calls[0];
    // The treasury lost 1500 and the acting purse gained exactly that: the two
    // columns are the two halves of one movement, bound as numbers (a 0 count
    // is a RECORDED zero, never a null).
    expect(params[11]).toBe(1500);
    expect(params[12]).toBe(0);
  });

  it('binds an explicit null counterparty side as null, not as zero', async () => {
    await insertBankLedgerRow({
      realm: REALM,
      characterId: 42,
      accountId: 7,
      op: 'escrow_deficit',
      itemId: null,
      count: null,
      instance: null,
      copperDelta: -250,
      purchasedSlotsAfter: 0,
      container: 'guild',
      containerId: 913,
      counterpartyCopperDelta: 250,
      counterpartyCount: null,
    });
    const [, params] = dbMock.query.mock.calls[0];
    expect(params[11]).toBe(250);
    expect(params[12]).toBeNull();
  });

  it('serializes the instance payload as JSON for the JSONB column', async () => {
    const instance = { signer: 'Vaulta', rolled: { quality: 'rare' } };
    await insertBankLedgerRow({
      realm: REALM,
      characterId: 42,
      accountId: 7,
      op: 'deposit',
      itemId: 'signed_blade',
      count: 1,
      instance,
      copperDelta: 0,
      purchasedSlotsAfter: 6,
      container: 'personal',
      containerId: null,
    });
    const [, params] = dbMock.query.mock.calls[0];
    // The characters.state idiom: JSONB params are JSON.stringify'd strings.
    expect(params[6]).toBe(JSON.stringify(instance));
  });

  it('writes a buy_slots row with null item fields and the negated cost', async () => {
    await insertBankLedgerRow({
      realm: REALM,
      characterId: 42,
      accountId: 7,
      op: 'buy_slots',
      itemId: null,
      count: null,
      instance: null,
      copperDelta: -500,
      purchasedSlotsAfter: 6,
      container: 'personal',
      containerId: null,
    });
    const [, params] = dbMock.query.mock.calls[0];
    expect(params).toEqual([
      REALM,
      42,
      7,
      'buy_slots',
      null,
      null,
      null,
      -500,
      6,
      'personal',
      null,
      null,
      null,
    ]);
  });
});

describe('insertBankLedgerRow (guild container rows, Guild Bank Phase 3)', () => {
  it('writes a guild deposit_gold row with container=guild and the guild id', async () => {
    await insertBankLedgerRow({
      realm: REALM,
      characterId: 42,
      accountId: 7,
      op: 'deposit_gold',
      itemId: null,
      count: null,
      instance: null,
      copperDelta: 1500,
      purchasedSlotsAfter: 6,
      container: 'guild',
      containerId: 913,
    });
    const [, params] = dbMock.query.mock.calls[0];
    expect(params).toEqual([
      REALM,
      42,
      7,
      'deposit_gold',
      null,
      null,
      null,
      1500,
      6,
      'guild',
      913,
      null,
      null,
    ]);
  });

  it('writes the create_fee row shape (negated fee, zero slots)', async () => {
    await insertBankLedgerRow({
      realm: REALM,
      characterId: 42,
      accountId: 7,
      op: 'create_fee',
      itemId: null,
      count: null,
      instance: null,
      copperDelta: -100000,
      purchasedSlotsAfter: 0,
      container: 'guild',
      containerId: 913,
    });
    const [, params] = dbMock.query.mock.calls[0];
    expect(params).toEqual([
      REALM,
      42,
      7,
      'create_fee',
      null,
      null,
      null,
      -100000,
      0,
      'guild',
      913,
      null,
      null,
    ]);
  });
});

describe('loadGuildBankLogRows: the activity log statement', () => {
  // The whole index-fit argument for bank_ledger_container_recent lives in this
  // statement's SHAPE, and every other test in the slice mocks at or above this
  // function, so nothing else would notice an edit that quietly turned a
  // bounded backward index scan into a sequential scan of a keep-forever table.
  async function runOnce() {
    // runWithStatementTimeout checks out a client and wraps the read in a
    // transaction, so the statements land on the client, not the pool.
    const client = { query: vi.fn(), release: vi.fn() };
    client.query.mockResolvedValue({ rows: [], rowCount: 0 } as never);
    dbMock.connect.mockResolvedValue(client as never);
    await loadGuildBankLogRows(913, 50, ['deposit', 'withdraw']);
    return client;
  }

  it('reads through a LOWERED statement timeout, not the 15s pool default', async () => {
    // A degraded read (no index, an unhealed INVALID carcass) would otherwise
    // pin a pooled client for 15s, and ~10 of those exhaust the pool and fail
    // every login and autosave on the realm.
    const client = await runOnce();
    const statements = client.query.mock.calls.map((c) => String(c[0]));
    expect(statements[0]).toBe('BEGIN');
    expect(statements[1]).toBe(`SET LOCAL statement_timeout = ${GUILD_BANK_LOG_TIMEOUT_MS}`);
    expect(GUILD_BANK_LOG_TIMEOUT_MS).toBeLessThan(DB_STATEMENT_TIMEOUT_MS);
  });

  it('issues exactly ONE select, fully parameterized, in the index-fitting shape', async () => {
    const client = await runOnce();
    const selects = client.query.mock.calls.filter((c) =>
      String(c[0]).includes('FROM bank_ledger'),
    );
    expect(selects.length).toBe(1);
    const [sql, params] = selects[0] as [string, unknown[]];
    // The three predicate clauses the partial index and its column order are
    // chosen for. `container` is a LITERAL, which is what makes the index's
    // `WHERE container = 'guild'` partial predicate provably matched.
    expect(sql).toContain("bl.container = 'guild'");
    expect(sql).toContain('bl.container_id = $1');
    expect(sql).toContain('bl.op = ANY($2::text[])');
    // The ORDER BY is the index's trailing column. `created_at` here would
    // silently sort the guild's whole history instead of walking the LIMIT.
    expect(sql).toContain('ORDER BY bl.id DESC');
    expect(sql).not.toContain('ORDER BY bl.created_at');
    // Bound in SQL, never sliced in JS.
    expect(sql).toContain('LIMIT $3');
    // Realm discipline, matching every sibling statement in db.ts. It is a
    // PREDICATE, not a selected column (the privacy pin below still holds), and
    // it cannot widen the LIMIT walk: a guild lives on one realm and guild ids
    // are globally unique, so it matches every row the container predicate does.
    expect(sql).toContain('bl.realm = $4');
    // LIMIT is the window PLUS ONE: the extra row is the `more` probe the
    // cursor needs, and it is dropped before the page leaves the reader.
    expect(params).toEqual([913, ['deposit', 'withdraw'], 51, 'Claudemoon']);
    // The newest window carries NO cursor predicate at all (a `$5 IS NULL OR`
    // form can demote the cursor to a filter under a generic plan).
    expect(sql).not.toContain('bl.id <');
    // No wrapper around the indexed columns: a COALESCE / lower() / cast on
    // container_id or id makes the index unusable.
    expect(sql).not.toMatch(/COALESCE\s*\(\s*bl\.(container_id|id)/i);
  });

  it('an older page adds the id cursor as a bound parameter on the same index column', async () => {
    const client = { query: vi.fn(), release: vi.fn() };
    client.query.mockResolvedValue({ rows: [], rowCount: 0 } as never);
    dbMock.connect.mockResolvedValue(client as never);
    await loadGuildBankLogPage(913, 50, ['deposit'], 400);
    const [sql, params] = client.query.mock.calls.find((c) =>
      String(c[0]).includes('FROM bank_ledger'),
    ) as [string, unknown[]];
    // Strictly older (`<`, never `<=`, so the cursor row is never repeated),
    // on `bl.id` itself (the index's trailing column, no wrapper), bound.
    expect(sql).toContain('bl.id < $5');
    expect(sql).toContain('ORDER BY bl.id DESC');
    expect(params).toEqual([913, ['deposit'], 51, 'Claudemoon', 400]);
  });

  it('the money slice binds no op list: its predicate is the partial index literal', async () => {
    const client = { query: vi.fn(), release: vi.fn() };
    client.query.mockResolvedValue({ rows: [], rowCount: 0 } as never);
    dbMock.connect.mockResolvedValue(client as never);
    await loadGuildBankLogPage(
      913,
      50,
      [
        'deposit_gold',
        'withdraw_gold',
        'buy_slots',
        'open_bank',
        'refund_slots',
        'create_fee',
        'unlock_socket',
        'buy_vault_rung',
      ],
      400,
    );
    const [sql, params] = client.query.mock.calls.find((c) =>
      String(c[0]).includes('FROM bank_ledger'),
    ) as [string, unknown[]];
    expect(sql).toContain(
      "bl.op IN ('buy_slots', 'buy_vault_rung', 'create_fee', 'deposit_gold', 'open_bank', 'refund_slots', 'unlock_socket', 'withdraw_gold')",
    );
    expect(sql).not.toContain('ANY(');
    expect(sql).toContain('bl.id < $4');
    expect(params).toEqual([913, 51, 'Claudemoon', 400]);
  });

  it('reports `more` from the probe row and never hands it to the caller', async () => {
    const client = { query: vi.fn(), release: vi.fn() };
    const row = (id: number) => ({
      id,
      created_at: new Date(0),
      op: 'deposit',
      item_id: 'x',
      count: 1,
      copper_delta: '0',
      character_name: 'Kara',
    });
    client.query.mockResolvedValue({ rows: [row(3), row(2), row(1)], rowCount: 3 } as never);
    dbMock.connect.mockResolvedValue(client as never);
    const full = await loadGuildBankLogPage(913, 2, ['deposit'], null);
    expect(full.rows.map((r) => r.id)).toEqual([3, 2]);
    expect(full.more).toBe(true);
    const short = await loadGuildBankLogPage(913, 3, ['deposit'], null);
    expect(short.rows.map((r) => r.id)).toEqual([3, 2, 1]);
    expect(short.more).toBe(false);
  });

  it('selects nothing account-scoped: privacy is the column list', async () => {
    const client = await runOnce();
    const [sql] = client.query.mock.calls.find((c) =>
      String(c[0]).includes('FROM bank_ledger'),
    ) as [string];
    const selectList = sql.slice(0, sql.indexOf('FROM'));
    expect(selectList).not.toContain('account_id');
    expect(selectList).not.toContain('realm');
    expect(selectList).not.toContain('instance');
    expect(selectList).not.toContain('counterparty');
    // The character id is RESOLVED to a display name in this same statement,
    // so no internal id ships either.
    expect(selectList).not.toMatch(/bl\.character_id/);
    expect(sql).toContain('LEFT JOIN characters c ON c.id = bl.character_id');
    expect(selectList).toContain('c.name AS character_name');
  });
});
