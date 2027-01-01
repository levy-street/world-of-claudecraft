import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbMock = vi.hoisted(() => {
  process.env.DATABASE_URL ??= 'postgres://test/test';
  const clientQuery = vi.fn();
  return {
    query: vi.fn(),
    clientQuery,
    connect: vi.fn(async () => ({ query: clientQuery, release: vi.fn() })),
  };
});

vi.mock('pg', () => ({
  Pool: vi.fn(function Pool() {
    return { query: dbMock.query, connect: dbMock.connect };
  }),
}));

import {
  closeMarketWriteGateForTests,
  loadMarketState,
  marketStateKey,
  openMarketWriteGate,
  saveMarketState,
  saveWorldState,
} from '../server/db';
import { REALM } from '../server/realm';

beforeEach(() => {
  dbMock.query.mockReset();
  dbMock.clientQuery.mockReset();
  dbMock.connect.mockClear();
  // Every test starts from the boot default: the market write gate is CLOSED
  // until ensureSchema's backfill opens it. Tests that need to write open it
  // explicitly.
  closeMarketWriteGateForTests();
});

describe('market state realm scoping', () => {
  it('keys the market on the realm, never the bare shared "market" row', () => {
    // The bare 'market' key is shared across every realm process pointed at the
    // same DATABASE_URL, so two realms would clobber each other. Each realm must
    // get its own namespaced key.
    expect(marketStateKey(REALM)).toBe(`market:${REALM}`);
    expect(marketStateKey('Ironforge')).toBe('market:Ironforge');
    expect(marketStateKey('Stormhaven')).toBe('market:Stormhaven');
    expect(marketStateKey('Ironforge')).not.toBe(marketStateKey('Stormhaven'));
  });
});

describe('loadMarketState (pure read, backfill owns migration)', () => {
  const SPLIT_MARKER = `market_partition_done:${REALM}`;
  // Scripted by key: everything not named here is absent.
  const stored = (rows: Record<string, unknown>) => {
    dbMock.query.mockImplementation(async (_sql: string, params: unknown[]) => {
      if (params.length === 2) {
        const [lo, hi] = params as [string, string];
        return {
          rows: Object.keys(rows)
            .filter((key) => key >= lo && key < hi)
            .sort()
            .map((key) => ({ key, data: rows[key] })),
        };
      }
      const data = rows[params[0] as string];
      return { rows: data === undefined ? [] : [{ data }] };
    });
  };
  const keysRead = () => dbMock.query.mock.calls.flatMap((c) => c[1] as string[]);
  const expectReadOnly = () => {
    const sqls = dbMock.query.mock.calls.map((c) => String(c[0]));
    expect(sqls.every((sql) => sql.trimStart().startsWith('SELECT'))).toBe(true);
    expect(dbMock.connect).not.toHaveBeenCalled();
  };

  it('puts the realm seller rows back together with a single read, ignoring the old whole row', async () => {
    stored({
      [`market:${REALM}`]: { listings: [{ id: 1 }], collections: [], nextListingId: 2 },
      [`market:${REALM}:header`]: { clock: 50, nextListingId: 9, nextOrderId: 4 },
      [`market:${REALM}:s:12`]: { clock: 50, listings: [{ id: 8, secondsLeft: 20 }] },
      [`market:${REALM}:s:7`]: { clock: 30, listings: [{ id: 3, secondsLeft: 90 }] },
      'market:Otherrealm:s:7': { clock: 50, listings: [{ id: 99, secondsLeft: 1 }] },
    });

    expect(await loadMarketState()).toEqual({
      // Id order, and the quiet row aged by the 20 seconds since it was written.
      listings: [
        { id: 3, secondsLeft: 70 },
        { id: 8, secondsLeft: 20 },
      ],
      collections: [],
      orders: [],
      nextListingId: 9,
      nextOrderId: 4,
      clock: 50,
    });
    expect(dbMock.query).toHaveBeenCalledTimes(1);
    expect(dbMock.query.mock.calls[0][0]).toContain('COLLATE "C"');
    expectReadOnly();
  });

  it('returns null for a split realm with no rows, never the frozen whole-book row', async () => {
    stored({
      [SPLIT_MARKER]: {},
      [`market:${REALM}`]: { listings: [{ id: 1 }], collections: [], nextListingId: 2 },
    });
    expect(await loadMarketState()).toBeNull();
    expect(keysRead()).not.toContain(`market:${REALM}`);
    expectReadOnly();
  });

  it('falls back to the whole-book realm row on a database from before the split', async () => {
    const own = { listings: [{ id: 7 }], collections: [], nextListingId: 8 };
    stored({ [`market:${REALM}`]: own, market: { listings: [{ id: 3 }] } });
    expect(await loadMarketState()).toEqual(own);
    expect(keysRead()).not.toContain('market');
    expectReadOnly();
  });

  it('ignores the pre-scoping row once the realm backfill marker exists', async () => {
    stored({ market_backfill_done: { backfilledBy: REALM }, market: { listings: [{ id: 3 }] } });
    expect(await loadMarketState()).toBeNull();
    expect(keysRead()).not.toContain('market');
    expectReadOnly();
  });

  it('falls back to the pre-scoping row when no marker exists at all, reading only', async () => {
    const legacy = { listings: [{ id: 3 }], collections: [], nextListingId: 4 };
    stored({ market: legacy });
    expect(await loadMarketState()).toEqual(legacy);
    expectReadOnly();
  });
});

describe('market write gate', () => {
  it('saveMarketState writes the realm-scoped key when the gate is open', async () => {
    openMarketWriteGate();
    dbMock.query.mockResolvedValueOnce({ rowCount: 1, rows: [] });

    await saveMarketState({
      header: { clock: 4, nextListingId: 1001, nextOrderId: 1 },
      partitions: [
        { sellerKey: 'Old: Name', row: null },
        { sellerKey: '12', row: { clock: 4, collections: [{ key: '12', copper: 3, items: [] }] } },
      ],
    });

    // ONE statement: the autosave opens no transaction, so the emptied seller's
    // removal and the other seller's write must not be able to come apart.
    expect(dbMock.query).toHaveBeenCalledTimes(1);
    const [sql, params] = dbMock.query.mock.calls[0];
    expect(sql).toContain('INTO world_state');
    expect(sql).toContain('DELETE FROM world_state WHERE key = ANY($3::text[])');
    expect(params[0]).toEqual([`market:${REALM}:header`, `market:${REALM}:s:12`]);
    expect(params[1].map((d: string) => JSON.parse(d))).toEqual([
      { clock: 4, nextListingId: 1001, nextOrderId: 1 },
      { clock: 4, collections: [{ key: '12', copper: 3, items: [] }] },
    ]);
    expect(params[2]).toEqual([`market:${REALM}:s:Old%3A%20Name`]);
  });

  it('blocks a market write when the gate is closed, issuing no SQL', async () => {
    closeMarketWriteGateForTests();
    const save = {
      header: { clock: 0, nextListingId: 1, nextOrderId: 1 },
      partitions: [],
    };

    await expect(saveMarketState(save)).rejects.toThrow(/market write blocked/);
    // A direct saveWorldState to a realm-market key is gated identically.
    await expect(saveWorldState('market:Ironforge', save)).rejects.toThrow(/market write blocked/);

    expect(dbMock.query).not.toHaveBeenCalled();
    expect(dbMock.connect).not.toHaveBeenCalled();
  });

  it('rejects a write to the bare legacy "market" key even with the gate open', async () => {
    openMarketWriteGate();

    // The retained legacy row is a rollback artifact: it must never be written,
    // gate open or not.
    await expect(saveWorldState('market', { listings: [] })).rejects.toThrow(
      /legacy market key is read-only/,
    );
    expect(dbMock.query).not.toHaveBeenCalled();
  });
});
