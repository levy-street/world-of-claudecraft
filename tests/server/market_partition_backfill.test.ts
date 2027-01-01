// The one-time split of a realm's whole-book market row
// (server/market_partition_db.ts) against a recording fake client. The happy
// path runs against real Postgres in tests/market_partition_pg_integration.test.ts;
// these are the arms that must write nothing, or stop the boot.
import { describe, expect, it } from 'vitest';
import { runMarketPartitionBackfill } from '../../server/market_partition_db';
import type { MarketSave } from '../../src/sim/market';

function fakeClient(stored: Record<string, unknown>) {
  const calls: { text: string; values: unknown[] }[] = [];
  return {
    calls,
    writes: () => calls.filter((c) => !c.text.trimStart().startsWith('SELECT')),
    async query(text: string, values: unknown[] = []) {
      calls.push({ text, values });
      const data = text.startsWith('SELECT') ? stored[String(values[0])] : undefined;
      return { rows: data === undefined ? [] : [{ data }] };
    },
  };
}

const run = (client: ReturnType<typeof fakeClient>, lines: string[] = []) =>
  runMarketPartitionBackfill({ client, realm: 'Eastbrook', log: (line) => lines.push(line) });

const listing = {
  id: 1001,
  sellerKey: '7',
  sellerName: 'A',
  itemId: 'wolf_fang',
  count: 1,
  price: 5,
  secondsLeft: 60,
};

describe('runMarketPartitionBackfill', () => {
  it('does nothing at all once the marker exists', async () => {
    const client = fakeClient({
      'market_partition_done:Eastbrook': {},
      'market:Eastbrook': { listings: [listing], collections: [], nextListingId: 1002 },
    });
    expect((await run(client)).ran).toBe(false);
    expect(client.calls).toHaveLength(1);
  });

  it('writes only the marker for a realm with no market yet', async () => {
    const client = fakeClient({});
    expect(await run(client)).toMatchObject({ ran: true, legacyRowFound: false });
    expect(client.writes().map((c) => c.values[0])).toEqual(['market_partition_done:Eastbrook']);
  });

  it('locks the old row, never writes it, and reports rows nobody could own', async () => {
    const client = fakeClient({
      'market:Eastbrook': {
        listings: [listing, null],
        collections: [{ key: '8', copper: 4, items: [] }],
        nextListingId: 1002,
      },
    });
    const lines: string[] = [];
    expect(await run(client, lines)).toEqual({
      ran: true,
      legacyRowFound: true,
      sellerCount: 2,
      droppedCount: 1,
    });
    expect(client.calls[1].text).toContain('FOR UPDATE');
    const written = client.writes().flatMap((c) => c.values[0] as string | string[]);
    expect(written).toEqual([
      'market:Eastbrook:header',
      'market:Eastbrook:s:7',
      'market:Eastbrook:s:8',
      'market_partition_done:Eastbrook',
    ]);
    expect(lines.join()).toContain('dropped 1 corrupt row(s)');
  });

  it('refuses to write anything when the split does not add up', async () => {
    // A count that reads differently each time stands in for a split that lost
    // goods: the totals before and after no longer agree.
    let reads = 0;
    const shifty = { ...listing };
    Object.defineProperty(shifty, 'count', { enumerable: true, get: () => ++reads });
    const book: MarketSave = {
      listings: [],
      collections: [{ key: '7', copper: 0, items: [shifty] }],
      nextListingId: 1002,
    };
    const client = fakeClient({ 'market:Eastbrook': book });
    await expect(run(client)).rejects.toThrow('conservation check failed');
    expect(client.writes()).toEqual([]);
  });
});
