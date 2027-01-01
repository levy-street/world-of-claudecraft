// The one-time refund of the retired guild bank ladder and paid bag sockets
// (server/guild_bank_level_refund.ts): the pricing, the pure planner, and the per-guild
// transaction's statement order against a scripted client. The real-Postgres
// proof of the same statements is tests/guild_bank_level_refund_pg_integration.test.ts.
import { describe, expect, it, vi } from 'vitest';
import {
  GUILD_BANK_LIVE_RUNG_PRICES,
  GUILD_BANK_REFUND_CANDIDATES_SQL,
  GUILD_BANK_REFUND_DEADLINES_SQL,
  GUILD_BANK_REFUND_LEADER_SQL,
  GUILD_BANK_REFUND_LEDGER_SQL,
  GUILD_BANK_REFUND_LOCK_SQL,
  GUILD_BANK_REFUND_UPDATE_SQL,
  type GuildBankRefundDeps,
  guildBankLadderRefund,
  planGuildBankRefund,
  refundGuildBankLadder,
  refundRetiredGuildBankLadders,
} from '../../server/guild_bank_level_refund';
import {
  GUILD_BANK_LADDER_POSITIONS,
  GUILD_BANK_RUNG_PRICES,
  GUILD_BANK_SOCKET_PRICES,
  GUILD_BANK_TREASURY_CAP,
} from '../../src/sim/guild_bank';

// The live realms' six-rung ladder: 9g opening plus 2.5g, 5g, 10g, 25g, 50g,
// 100g. Literal, so a retune of either table can never move what is owed.
const LIVE_FULL_LADDER = 90_000 + 25_000 + 50_000 + 100_000 + 250_000 + 500_000 + 1_000_000;
const ALL_SOCKETS = 937_500 + 1_250_000 + 1_562_500 + 1_875_000;

describe('guildBankLadderRefund (priced as the live realms sold it)', () => {
  it('freezes the live ladder and owes nothing for a book that never paid', () => {
    expect([...GUILD_BANK_LIVE_RUNG_PRICES]).toEqual([
      90_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000,
    ]);
    expect(guildBankLadderRefund(0)).toBe(0);
    expect(guildBankLadderRefund(0, 0)).toBe(0);
  });

  it('owes the 9g opening for rung 0, then each live rung in turn up to 60 slots', () => {
    expect(guildBankLadderRefund(24)).toBe(90_000);
    expect(guildBankLadderRefund(30)).toBe(90_000 + 25_000);
    expect(guildBankLadderRefund(60)).toBe(LIVE_FULL_LADDER);
    // Every live position is a position of the 12-rung ladder too, so a
    // rung's index means the same purchase in both.
    for (const old of [0, 24, 30, 36, 42, 48, 54, 60]) {
      expect(GUILD_BANK_LADDER_POSITIONS).toContain(old);
    }
  });

  it('prices any rung past the live ladder at the 12-rung table', () => {
    // Reachable only on a book the 12-rung ladder sold (a dev realm).
    expect(guildBankLadderRefund(66)).toBe(LIVE_FULL_LADDER + GUILD_BANK_RUNG_PRICES[7]);
    expect(guildBankLadderRefund(96)).toBe(
      LIVE_FULL_LADDER + GUILD_BANK_RUNG_PRICES.slice(7).reduce((a, b) => a + b, 0),
    );
  });

  it('adds every paid socket unlock, cheapest first, clamped to the four sockets', () => {
    expect(guildBankLadderRefund(24, 1)).toBe(90_000 + GUILD_BANK_SOCKET_PRICES[0]);
    expect(guildBankLadderRefund(24, 4)).toBe(90_000 + ALL_SOCKETS);
    expect(guildBankLadderRefund(24, 99)).toBe(90_000 + ALL_SOCKETS);
    expect(guildBankLadderRefund(0, 2)).toBe(937_500 + 1_250_000);
  });

  it('floors and clamps a tampered count so it never prices a purchase not made', () => {
    expect(guildBankLadderRefund(29)).toBe(90_000); // 29 slots is the opening rung only
    expect(guildBankLadderRefund(30.9)).toBe(90_000 + 25_000); // floors onto 30
    expect(guildBankLadderRefund(23)).toBe(0); // below the opening
    expect(guildBankLadderRefund(-5, -1)).toBe(0);
    expect(guildBankLadderRefund(Number.NaN, Number.NaN)).toBe(0);
    expect(guildBankLadderRefund(24, 1.9)).toBe(90_000 + 937_500);
  });
});

describe('planGuildBankRefund', () => {
  it('owes nothing for a book that never paid (or was already refunded)', () => {
    expect(planGuildBankRefund({ treasury: 500, purchasedSlots: 0 })).toBeNull();
    expect(planGuildBankRefund({ treasury: 500 })).toBeNull();
    expect(planGuildBankRefund(null)).toBeNull();
    expect(planGuildBankRefund('junk')).toBeNull();
    expect(planGuildBankRefund({ purchasedSlots: 'x' })).toBeNull();
    // Only a JSON number is paid for, like the SQL pre-filter: a tampered
    // numeric string or array never mints a refund.
    expect(planGuildBankRefund({ purchasedSlots: '24' })).toBeNull();
    expect(planGuildBankRefund({ purchasedSlots: [60], unlockedSockets: '3' })).toBeNull();
  });

  it('refunds the 9g opening for a book at rung 0', () => {
    expect(planGuildBankRefund({ treasury: 1000, purchasedSlots: 24 })).toEqual({
      owed: 90_000,
      credited: 90_000,
      treasuryAfter: 91_000,
    });
  });

  it('refunds every rung for a full live ladder', () => {
    expect(planGuildBankRefund({ treasury: 0, purchasedSlots: 60 })).toEqual({
      owed: LIVE_FULL_LADDER,
      credited: LIVE_FULL_LADDER,
      treasuryAfter: LIVE_FULL_LADDER,
    });
  });

  it('refunds paid socket unlocks too, even on a book with no ladder rung', () => {
    expect(planGuildBankRefund({ treasury: 5, purchasedSlots: 24, unlockedSockets: 2 })).toEqual({
      owed: 90_000 + 937_500 + 1_250_000,
      credited: 90_000 + 937_500 + 1_250_000,
      treasuryAfter: 5 + 90_000 + 937_500 + 1_250_000,
    });
    expect(planGuildBankRefund({ treasury: 0, purchasedSlots: 0, unlockedSockets: 1 })).toEqual({
      owed: 937_500,
      credited: 937_500,
      treasuryAfter: 937_500,
    });
    expect(planGuildBankRefund({ purchasedSlots: 0, unlockedSockets: 0 })).toBeNull();
  });

  it('never passes the treasury cap, and records only what fit', () => {
    const plan = planGuildBankRefund({
      treasury: GUILD_BANK_TREASURY_CAP - 10,
      purchasedSlots: 24,
    });
    expect(plan).toEqual({
      owed: 90_000,
      credited: 10,
      treasuryAfter: GUILD_BANK_TREASURY_CAP,
    });
  });
});

interface Scripted {
  sql: string;
  values?: unknown[];
}

function rig(opts: {
  data?: unknown;
  leader?: { character_id: number; account_id: number } | null;
  failOn?: string;
  candidates?: number[];
}) {
  const calls: Scripted[] = [];
  const release = vi.fn();
  const client = {
    query: vi.fn(async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      if (opts.failOn && sql === opts.failOn) throw new Error('boom');
      if (sql === GUILD_BANK_REFUND_LOCK_SQL) {
        return { rows: opts.data === undefined ? [] : [{ data: opts.data }] };
      }
      if (sql === GUILD_BANK_REFUND_LEADER_SQL) {
        return { rows: opts.leader ? [opts.leader] : [] };
      }
      return { rows: [] };
    }),
    release,
  };
  const log = { info: vi.fn(), error: vi.fn() };
  const deps: GuildBankRefundDeps = {
    realm: 'Claudemoon',
    query: vi.fn(async () => ({
      rows: (opts.candidates ?? []).map((guild_id) => ({ guild_id })),
    })),
    connect: vi.fn(async () => client),
    log,
  };
  return { deps, calls, release, log };
}

const sqls = (calls: Scripted[]) => calls.map((c) => c.sql);

describe('refundGuildBankLadder', () => {
  it('locks, credits the treasury, zeroes the slots, writes the ledger row, commits', async () => {
    const r = rig({
      data: { treasury: 1000, purchasedSlots: 30, inventory: [{ itemId: 'a', count: 1 }] },
      leader: { character_id: 7, account_id: 3 },
    });
    await expect(refundGuildBankLadder(r.deps, 913)).resolves.toBe('refunded');
    expect(sqls(r.calls)).toEqual([
      'BEGIN',
      GUILD_BANK_REFUND_DEADLINES_SQL,
      GUILD_BANK_REFUND_LOCK_SQL,
      GUILD_BANK_REFUND_LEADER_SQL,
      GUILD_BANK_REFUND_UPDATE_SQL,
      GUILD_BANK_REFUND_LEDGER_SQL,
      'COMMIT',
    ]);
    expect(r.calls[2].values).toEqual([913, 'Claudemoon']);
    expect(r.calls[4].values).toEqual([913, 1000 + 90_000 + 25_000]);
    expect(r.calls[5].values).toEqual(['Claudemoon', 7, 3, 115_000, 913]);
    expect(r.release).toHaveBeenCalledOnce();
  });

  it('rolls back and changes nothing when the locked book owes nothing', async () => {
    const r = rig({ data: { treasury: 5, purchasedSlots: 0 } });
    await expect(refundGuildBankLadder(r.deps, 913)).resolves.toBe('nothing_owed');
    expect(sqls(r.calls)).toEqual([
      'BEGIN',
      GUILD_BANK_REFUND_DEADLINES_SQL,
      GUILD_BANK_REFUND_LOCK_SQL,
      'ROLLBACK',
    ]);
  });

  it('skips (and retries next boot) a guild with no Guild Master', async () => {
    const r = rig({ data: { treasury: 0, purchasedSlots: 24 }, leader: null });
    await expect(refundGuildBankLadder(r.deps, 913)).resolves.toBe('no_leader');
    expect(sqls(r.calls)).not.toContain(GUILD_BANK_REFUND_UPDATE_SQL);
    expect(sqls(r.calls).at(-1)).toBe('ROLLBACK');
  });

  it('a failing statement rolls the whole guild back, logs, and never throws', async () => {
    const r = rig({
      data: { treasury: 0, purchasedSlots: 24 },
      leader: { character_id: 7, account_id: 3 },
      failOn: GUILD_BANK_REFUND_LEDGER_SQL,
    });
    await expect(refundGuildBankLadder(r.deps, 913)).resolves.toBe('failed');
    expect(sqls(r.calls).at(-1)).toBe('ROLLBACK');
    expect(sqls(r.calls)).not.toContain('COMMIT');
    expect(r.log.error).toHaveBeenCalledOnce();
    expect(r.release).toHaveBeenCalledOnce();
  });
});

describe('refundRetiredGuildBankLadders (the boot pass)', () => {
  it('lists only this realm and refunds each candidate', async () => {
    const r = rig({
      data: { treasury: 0, purchasedSlots: 24 },
      leader: { character_id: 7, account_id: 3 },
      candidates: [1, 2],
    });
    await expect(refundRetiredGuildBankLadders(r.deps)).resolves.toEqual({
      refunded: 2,
      nothing_owed: 0,
      no_leader: 0,
      failed: 0,
    });
    expect(r.deps.query).toHaveBeenCalledWith(GUILD_BANK_REFUND_CANDIDATES_SQL, ['Claudemoon']);
  });

  it('a pool checkout that fails for one guild is logged as failed and the next still runs', async () => {
    const r = rig({
      data: { treasury: 0, purchasedSlots: 24 },
      leader: { character_id: 7, account_id: 3 },
      candidates: [1, 2],
    });
    const real = r.deps.connect;
    vi.mocked(real).mockRejectedValueOnce(new Error('timeout exceeded when trying to connect'));
    await expect(refundRetiredGuildBankLadders(r.deps)).resolves.toEqual({
      refunded: 1,
      nothing_owed: 0,
      no_leader: 0,
      failed: 1,
    });
    expect(real).toHaveBeenCalledTimes(2);
    expect(r.log.error).toHaveBeenCalledWith(expect.stringContaining('guild 1 bank refund failed'));
    // Only the guild that got a client releases one.
    expect(r.release).toHaveBeenCalledOnce();
  });

  it('a failed listing is logged and boot carries on', async () => {
    const r = rig({});
    r.deps.query = vi.fn(async () => {
      throw new Error('down');
    });
    const counts = await refundRetiredGuildBankLadders(r.deps);
    expect(counts.failed).toBe(1);
    expect(r.log.error).toHaveBeenCalledOnce();
  });

  it('the SQL only touches the three keys and names this realm', () => {
    expect(GUILD_BANK_REFUND_CANDIDATES_SQL).toContain('gb.realm = $1');
    expect(GUILD_BANK_REFUND_CANDIDATES_SQL).not.toContain('JOIN guilds');
    expect(GUILD_BANK_REFUND_DEADLINES_SQL).toContain("SET LOCAL lock_timeout = '2s'");
    expect(GUILD_BANK_REFUND_DEADLINES_SQL).toContain("SET LOCAL statement_timeout = '5s'");
    expect(GUILD_BANK_REFUND_CANDIDATES_SQL).toContain("gb.data->>'purchasedSlots'");
    expect(GUILD_BANK_REFUND_CANDIDATES_SQL).toContain("gb.data->>'unlockedSockets'");
    expect(GUILD_BANK_REFUND_LOCK_SQL).toContain('FOR UPDATE OF gb');
    expect(GUILD_BANK_REFUND_UPDATE_SQL).toContain("'{treasury}'");
    expect(GUILD_BANK_REFUND_UPDATE_SQL).toContain("'{purchasedSlots}', '0'::jsonb");
    expect(GUILD_BANK_REFUND_UPDATE_SQL).toContain("'{unlockedSockets}', '0'::jsonb, false)");
    expect(GUILD_BANK_REFUND_UPDATE_SQL).not.toContain('socketBags');
    expect(GUILD_BANK_REFUND_LEDGER_SQL).toContain("'refund_slots'");
    expect(GUILD_BANK_REFUND_LEADER_SQL).toContain("rank = 'leader'");
  });
});
