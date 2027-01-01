// The World Market's per-seller save (src/sim/market_partitions.ts plus
// Market.takeDirtyPartitions). The claim that matters: writing only the sellers
// a drain names leaves the saved rows holding exactly the live book, whatever
// was done to it. A mutation that forgot to name a seller would lose that
// seller's gold or goods at the next restart, so the property test below plays
// random market traffic against a stand-in for the database and compares the
// two after every drain, restarting from the saved rows along the way.
import { describe, expect, it } from 'vitest';
import type { MarketSave } from '../src/sim/market';
import {
  assembleMarketSave,
  type MarketHeaderRow,
  type MarketPartitionRow,
  splitMarketSaveBySeller,
} from '../src/sim/market_partitions';
import { Rng } from '../src/sim/rng';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';

const GOODS = ['copper_ore', 'wolf_fang', 'bone_fragments'];

function makeWorld() {
  return new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
}

function addTrader(sim: Sim, name: string, characterId: number, copper = 1_000_000): number {
  const pid = sim.addPlayer('warrior', name, { characterId });
  const e = sim.entities.get(pid) as Entity;
  const m = [...sim.entities.values()].find((x) => x.templateId === 'the_merchant') as Entity;
  e.pos.x = m.pos.x;
  e.pos.z = m.pos.z;
  e.pos.y = groundHeight(e.pos.x, e.pos.z, sim.cfg.seed);
  e.prevPos = { ...e.pos };
  const meta = sim.players.get(pid);
  if (!meta) throw new Error('missing player');
  meta.copper = copper;
  return pid;
}

/** The world_state table, as far as the market's rows are concerned. */
class SavedRows {
  header: MarketHeaderRow | null = null;
  readonly rows = new Map<string, string>();

  write(sim: Sim): string[] {
    const save = sim.market.takeDirtyPartitions();
    this.header = JSON.parse(JSON.stringify(save.header));
    for (const { sellerKey, row } of save.partitions) {
      if (row === null) this.rows.delete(sellerKey);
      else this.rows.set(sellerKey, JSON.stringify(row));
    }
    return save.partitions.map((p) => p.sellerKey).sort();
  }

  read(): MarketSave {
    return assembleMarketSave(
      this.header,
      [...this.rows.values()].map((row) => JSON.parse(row) as MarketPartitionRow),
    );
  }
}

/** A book in comparable form: unordered where order means nothing, empty
 *  buckets gone (they get no row), and the clock-rounded time left apart. */
function canonical(save: MarketSave) {
  const json = JSON.parse(JSON.stringify(save)) as MarketSave;
  const byId = (a: { id: number }, b: { id: number }) => a.id - b.id;
  const listings = json.listings.sort(byId);
  const orders = (json.orders ?? []).sort(byId);
  return {
    secondsLeft: [...listings, ...orders].map((row) => row.secondsLeft ?? 0),
    book: {
      listings: listings.map(({ secondsLeft: _, ...rest }) => rest),
      orders: orders.map(({ secondsLeft: _, ...rest }) => rest),
      collections: json.collections
        .filter((c) => c.copper > 0 || c.items.length > 0 || c.sales)
        .sort((a, b) => a.key.localeCompare(b.key)),
      nextListingId: json.nextListingId,
      nextOrderId: json.nextOrderId ?? 1,
    },
  };
}

function expectSavedMatchesLive(saved: SavedRows, sim: Sim, context: string) {
  const live = canonical(sim.serializeMarket());
  const stored = canonical(saved.read());
  expect(stored.book, context).toEqual(live.book);
  stored.secondsLeft.forEach((left, i) => {
    // The row and the clock each round to a whole second.
    expect(Math.abs(left - live.secondsLeft[i]), context).toBeLessThanOrEqual(2);
  });
}

describe('Market.takeDirtyPartitions', () => {
  it('keeps the saved rows equal to the live book through random traffic and restarts', () => {
    const rng = new Rng(20270101);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rng.next() * xs.length)];
    const names = new Map([
      [101, 'Aldwin'],
      [102, 'Brenna'],
      [103, 'Corwin'],
      [104, 'Dagny'],
    ]);
    const seen = {
      buy: 0,
      fill: 0,
      withdraw: 0,
      collect: 0,
      expiry: 0,
      rename: 0,
      purge: 0,
      emptied: 0,
    };
    const saved = new SavedRows();

    for (let life = 0; life < 4; life++) {
      const sim = makeWorld();
      if (life > 0) sim.loadMarket(saved.read());
      const pids = [...names].map(([id, name]) => addTrader(sim, name, id));
      for (let step = 0; step < 150; step++) {
        const pid = pick(pids);
        const open = sim.marketListings.filter((l) => !l.house);
        const roll = Math.floor(rng.next() * 12);
        if (roll <= 2) {
          const item = pick(GOODS);
          sim.addItem(item, 6, pid);
          sim.marketList(item, 1 + Math.floor(rng.next() * 5), 20 + roll * 5, pid);
        } else if (roll <= 4 && open.length > 0) {
          const before = sim.players.get(pid)?.copper;
          // Sometimes part of a stack: the row stays and only shrinks.
          sim.marketBuy(pick(open).id, rng.next() < 0.5 ? 1 : undefined, pid);
          if (sim.players.get(pid)?.copper !== before) seen.buy++;
        } else if (roll === 5 && open.length > 0 && rng.next() < 0.6) {
          sim.marketCancel(pick(open).id, pid);
        } else if (roll === 5 && sim.marketOrders.length > 0) {
          const before = sim.marketOrders.length;
          const order = pick(sim.marketOrders);
          for (const buyer of pids) sim.marketOrderCancel(order.id, buyer);
          if (sim.marketOrders.length < before) seen.withdraw++;
        } else if (roll === 6) {
          const before = sim.players.get(pid)?.copper;
          sim.marketCollect(pid);
          if (sim.players.get(pid)?.copper !== before) seen.collect++;
        } else if (roll === 7) {
          sim.marketOrderPlace(pick(GOODS), 1 + Math.floor(rng.next() * 8), 6, pid);
        } else if (roll === 8 && sim.marketOrders.length > 0) {
          const order = pick(sim.marketOrders);
          sim.addItem(order.itemId, 2, pid);
          if (sim.marketOrderFill(order.id, 2, pid).units > 0) seen.fill++;
        } else if (roll === 9) {
          // Expiry, as the once-a-second sweep does it.
          const rows: { expiresAt: number }[] = rng.next() < 0.5 ? open : sim.marketOrders;
          if (rows.length > 0) {
            pick(rows).expiresAt = sim.time - 1;
            while (sim.tickCount % 20 !== 0) sim.tick();
            sim.market.update();
            seen.expiry++;
          }
        } else if (roll === 10 && rng.next() < 0.3) {
          const [id, oldName] = pick([...names]);
          const newName = `${oldName.slice(0, 5)}${'abcdefgh'[Math.floor(rng.next() * 8)]}`;
          const meta = [...sim.players.values()].find((m) => m.characterId === id);
          if (meta) meta.name = newName;
          names.set(id, newName);
          sim.rekeyMarketSeller(id, oldName, newName);
          seen.rename++;
        } else if (roll === 11 && rng.next() < 0.15) {
          const [id, name] = pick([...names]);
          if (sim.purgeMarketSeller(id, name)) seen.purge++;
        }
        if (rng.next() < 0.4) {
          const before = saved.rows.size;
          saved.write(sim);
          if (saved.rows.size < before) seen.emptied++;
          expectSavedMatchesLive(saved, sim, `life ${life}, step ${step}`);
        }
      }
      saved.write(sim);
    }
    // The walk is only evidence for the verbs it actually reached.
    for (const [verb, count] of Object.entries(seen)) expect(count, verb).toBeGreaterThan(0);
  }, 60_000);

  it('names only the sellers that changed, and nobody on a quiet book', () => {
    const sim = makeWorld();
    const saved = new SavedRows();
    const a = addTrader(sim, 'Aldwin', 101);
    const b = addTrader(sim, 'Brenna', 102);
    addTrader(sim, 'Corwin', 103);
    expect(saved.write(sim)).toEqual([]);

    sim.addItem('wolf_fang', 4, a);
    sim.marketList('wolf_fang', 4, 40, a);
    expect(saved.write(sim)).toEqual(['101']);
    expect(saved.write(sim)).toEqual([]);

    // The buyer pays from their own bags: only the seller's row changes.
    const listing = sim.marketListings.find((l) => l.sellerKey === '101');
    sim.marketBuy(listing?.id ?? -1, undefined, b);
    expect(saved.write(sim)).toEqual(['101']);

    // House stock pays nobody and is never saved.
    const house = sim.marketListings.find((l) => l.house);
    sim.marketBuy(house?.id ?? -1, undefined, b);
    expect(saved.write(sim)).toEqual([]);

    // Filling an order changes both sides.
    sim.marketOrderPlace('copper_ore', 3, 5, b);
    expect(saved.write(sim)).toEqual(['102']);
    sim.addItem('copper_ore', 3, a);
    sim.marketOrderFill(sim.marketOrders[0].id, 3, a);
    expect(saved.write(sim)).toEqual(['101', '102']);
  });

  it('removes a legacy name-keyed row when its owner claims it', () => {
    const saved = new SavedRows();
    saved.header = { clock: 0, nextListingId: 1001, nextOrderId: 1 };
    saved.rows.set(
      'Aldwin',
      JSON.stringify({ clock: 0, collections: [{ key: 'Aldwin', copper: 70, items: [] }] }),
    );
    const sim = makeWorld();
    sim.loadMarket(saved.read());
    const a = addTrader(sim, 'Aldwin', 101, 0);
    sim.marketCollect(a);
    expect(sim.players.get(a)?.copper).toBe(70);
    saved.write(sim);
    // Left behind, the old row would pay out again after the next restart.
    expect([...saved.rows.keys()]).toEqual([]);
  });

  it('names the seller of a one-of-a-kind listing, listed and then withdrawn', () => {
    const sim = makeWorld();
    const saved = new SavedRows();
    const a = addTrader(sim, 'Aldwin', 101);
    sim.addItemInstance('worn_sword', { signer: 'Aldwin' }, a);
    saved.write(sim);
    sim.marketListInstance('worn_sword', 40, { signer: 'Aldwin' }, a);
    expect(saved.write(sim)).toEqual(['101']);
    const [mine] = saved.read().listings;
    expect(mine.instance).toMatchObject({ signer: 'Aldwin' });
    sim.marketCancel(mine.id, a);
    expect(saved.write(sim)).toEqual(['101']);
    expect(saved.rows.size).toBe(0);
  });

  it('hands a drain back after a failed write, with whatever the seller holds by then', () => {
    const sim = makeWorld();
    const saved = new SavedRows();
    const a = addTrader(sim, 'Aldwin', 101);
    sim.addItem('wolf_fang', 2, a);
    sim.marketList('wolf_fang', 1, 40, a);
    const lost = sim.market.takeDirtyPartitions();
    sim.market.markPartitionsDirty(lost.partitions.map((p) => p.sellerKey));
    sim.marketList('wolf_fang', 1, 50, a);
    saved.write(sim);
    expect(saved.read().listings.map((l) => l.price)).toEqual([40, 50]);
  });

  it('marks every seller of a whole-book save dirty, and none of a split one', () => {
    const sim = makeWorld();
    const a = addTrader(sim, 'Aldwin', 101);
    sim.addItem('wolf_fang', 2, a);
    sim.marketList('wolf_fang', 2, 40, a);
    sim.marketOrderPlace('copper_ore', 3, 5, addTrader(sim, 'Brenna', 102));
    const whole = JSON.parse(JSON.stringify(sim.serializeMarket())) as MarketSave;
    whole.collections.push({ key: '103', copper: 8, items: [] });

    const fromWhole = makeWorld();
    fromWhole.loadMarket(whole);
    const saved = new SavedRows();
    expect(saved.write(fromWhole)).toEqual(['101', '102', '103']);

    const fromRows = makeWorld();
    fromRows.loadMarket(saved.read());
    expect(saved.write(fromRows)).toEqual([]);
    expectSavedMatchesLive(saved, fromRows, 'after a split load');
  });

  it('resaves a seller whose listing the load itself had to change', () => {
    const row = (id: number, sellerKey: string, itemId = 'wolf_fang') => ({
      id,
      sellerKey,
      sellerName: sellerKey,
      itemId,
      count: 1,
      price: 9,
      secondsLeft: 500,
    });
    const soulbound = 'heroic_mark';
    const sim = makeWorld();
    sim.loadMarket({
      // Id 1 belongs to house stock, so the load reissues it.
      listings: [row(1, '101'), row(1500, '102'), row(1501, '103', soulbound)],
      collections: [],
      nextListingId: 1502,
      clock: 10,
    });
    const save = sim.market.takeDirtyPartitions();
    expect(save.partitions.map((p) => p.sellerKey).sort()).toEqual(['101', '103']);
    const reclaimed = save.partitions.find((p) => p.sellerKey === '103')?.row;
    expect(reclaimed?.listings).toBeUndefined();
    expect(reclaimed?.collections?.[0].items.map((i) => i.itemId)).toEqual([soulbound]);
  });
});

describe('rows still keyed by a display name', () => {
  // Every kind of holding under the old name, the new name, and the id at once.
  const holding = (key: string, n: number): [string, string] => [
    key,
    JSON.stringify({
      clock: 0,
      listings: [
        {
          id: 1500 + n,
          sellerKey: key,
          sellerName: key,
          itemId: 'worn_sword',
          count: 1,
          price: 9,
          secondsLeft: 500,
        },
      ],
      collections: [{ key, copper: 10, items: [] }],
      orders: [
        {
          id: 1 + n,
          buyerKey: key,
          buyerName: key,
          itemId: 'copper_ore',
          count: 1,
          unitPrice: 5,
          secondsLeft: 500,
        },
      ],
    }),
  ];
  const restored = () => {
    const saved = new SavedRows();
    for (const [i, key] of ['Aldwin', 'Aldric', '101', 'Brenna'].entries())
      saved.rows.set(...holding(key, i));
    const sim = makeWorld();
    sim.loadMarket(saved.read());
    return { saved, sim };
  };

  it('a rename moves them all to the id row and leaves none behind', () => {
    const { saved, sim } = restored();
    sim.rekeyMarketSeller(101, 'Aldwin', 'Aldric');
    saved.write(sim);
    expect([...saved.rows.keys()].sort()).toEqual(['101', 'Brenna']);
    expectSavedMatchesLive(saved, sim, 'after the rename');
    expect(saved.read().collections.find((c) => c.key === '101')?.copper).toBe(30);
  });

  it('a rename moves listings and orders even where no collection merge names the rows', () => {
    const saved = new SavedRows();
    for (const [i, key] of ['Aldwin', 'Aldric'].entries()) {
      const [, json] = holding(key, i);
      saved.rows.set(key, JSON.stringify({ ...JSON.parse(json), collections: undefined }));
    }
    const sim = makeWorld();
    sim.loadMarket(saved.read());
    sim.rekeyMarketSeller(101, 'Aldwin', 'Aldric');
    saved.write(sim);
    // A row left under either name would load its goods and gold twice.
    expect([...saved.rows.keys()]).toEqual(['101']);
  });

  it('a deletion removes the id row and the name row, and nobody else', () => {
    const { saved, sim } = restored();
    sim.purgeMarketSeller(101, 'Aldwin');
    saved.write(sim);
    expect([...saved.rows.keys()].sort()).toEqual(['Aldric', 'Brenna']);
  });

  it('a mere look at pending gold that folds the name row in saves both sides', () => {
    const { saved, sim } = restored();
    sim.marketCollectPendingFor(addTrader(sim, 'Aldwin', 101));
    expect(saved.write(sim)).toEqual(['101', 'Aldwin']);
    expectSavedMatchesLive(saved, sim, 'after the merge');
    expect(saved.read().collections.find((c) => c.key === '101')?.copper).toBe(20);
  });
});

describe('load repairs that must be saved', () => {
  const order = (id: number, buyerKey: string, secondsLeft?: unknown) => ({
    id,
    buyerKey,
    buyerName: buyerKey,
    itemId: 'copper_ore',
    count: 2,
    unitPrice: 5,
    secondsLeft,
  });

  it('a full duration granted for an unreadable one is granted once, not every boot', () => {
    const sim = makeWorld();
    sim.loadMarket({
      listings: [
        {
          id: 1500,
          sellerKey: '101',
          sellerName: 'A',
          itemId: 'wolf_fang',
          count: 1,
          price: 9,
          secondsLeft: null,
        },
      ],
      collections: [],
      orders: [order(1, '102'), order(2, '103', 90)],
      nextListingId: 1501,
      clock: 10,
    } as unknown as MarketSave);
    const save = sim.market.takeDirtyPartitions();
    expect(save.partitions.map((p) => p.sellerKey).sort()).toEqual(['101', '102']);
    expect(save.partitions.find((p) => p.sellerKey === '101')?.row?.listings?.[0].secondsLeft).toBe(
      48 * 3600,
    );
  });

  it('keeps both orders behind a repeated id, and saves the one it renumbered', () => {
    const sim = makeWorld();
    sim.loadMarket({
      listings: [],
      collections: [],
      orders: [order(1, '101', 90), order(1, '102', 90), order(2, '103', 90)],
      nextListingId: 1001,
      nextOrderId: 2,
      clock: 10,
    } as unknown as MarketSave);
    expect(sim.marketOrders.map((o) => [o.id, o.buyerKey])).toEqual([
      [1, '101'],
      [3, '102'],
      [2, '103'],
    ]);
    const save = sim.market.takeDirtyPartitions();
    expect(save.partitions.map((p) => p.sellerKey)).toEqual(['102']);
    expect(save.header.nextOrderId).toBe(4);
  });

  it('drops the same order saved twice, so its gold cannot be refunded twice', () => {
    const load = (buyers: string[]) => {
      const sim = makeWorld();
      sim.loadMarket({
        listings: [],
        collections: [],
        orders: buyers.map((buyer) => order(1, buyer, 90)),
        nextListingId: 1001,
        nextOrderId: 2,
      } as unknown as MarketSave);
      return sim.marketOrders.map((o) => [o.id, o.buyerKey]);
    };
    expect(load(['101', '101'])).toEqual([[1, '101']]);
    // Also when another buyer got to the id first.
    expect(load(['101', '102', '102'])).toEqual([
      [1, '101'],
      [2, '102'],
    ]);
  });

  it('keeps every seller for the next save when building this one throws', () => {
    const sim = makeWorld();
    const a = addTrader(sim, 'Aldwin', 101);
    const b = addTrader(sim, 'Brenna', 102);
    for (const pid of [a, b]) {
      sim.addItem('wolf_fang', 1, pid);
      sim.marketList('wolf_fang', 1, 40, pid);
    }
    const listing = sim.marketListings.find((l) => l.sellerKey === '102');
    if (!listing) throw new Error('missing listing');
    let broken = true;
    Object.defineProperty(listing, 'price', {
      enumerable: true,
      get: () => {
        if (broken) throw new Error('unreadable');
        return 40;
      },
    });
    expect(() => sim.market.takeDirtyPartitions()).toThrow('unreadable');
    broken = false;
    const save = sim.market.takeDirtyPartitions();
    expect(save.partitions.map((p) => p.sellerKey).sort()).toEqual(['101', '102']);
  });
});

describe('the market clock', () => {
  it('ages a quiet row across restarts without rewriting it, and never for time offline', () => {
    const saved = new SavedRows();
    let sim = makeWorld();
    const a = addTrader(sim, 'Aldwin', 101);
    sim.addItem('wolf_fang', 1, a);
    sim.marketList('wolf_fang', 1, 40, a);
    saved.write(sim);
    const written = saved.rows.get('101');
    const full = JSON.parse(written ?? '{}').listings[0].secondsLeft as number;

    for (let life = 1; life <= 3; life++) {
      sim.time += 1000;
      expect(saved.write(sim)).toEqual([]);
      sim = makeWorld();
      sim.loadMarket(saved.read());
      const mine = sim.marketListings.find((l) => l.sellerKey === '101');
      expect(Math.abs((mine?.expiresAt ?? 0) - sim.time - (full - life * 1000))).toBeLessThan(4);
    }
    expect(saved.rows.get('101')).toBe(written);
  });

  it('takes the newest clock on record when the header is missing or behind', () => {
    const at = (clock: number, secondsLeft: number, id: number) => ({
      clock,
      orders: [
        { id, buyerKey: '1', buyerName: 'A', itemId: 'x', count: 1, unitPrice: 1, secondsLeft },
      ],
    });
    for (const header of [null, { clock: 10, nextListingId: 5, nextOrderId: 5 }]) {
      const save = assembleMarketSave(header, [at(100, 50, 2), at(40, 50, 1)]);
      expect(save.clock).toBe(100);
      expect(save.orders?.map((o) => [o.id, o.secondsLeft])).toEqual([
        [1, 0],
        [2, 50],
      ]);
    }
  });
});

describe('splitMarketSaveBySeller', () => {
  it('groups by owner, keeps a legacy name key, and counts what nobody could own', () => {
    const listing = (id: number, sellerKey: string) => ({
      id,
      sellerKey,
      sellerName: 'x',
      itemId: 'wolf_fang',
      count: 1,
      price: 2,
      secondsLeft: 9,
    });
    const { split, droppedCount } = splitMarketSaveBySeller({
      listings: [listing(1, '7'), null, listing(2, 'Old Name'), listing(3, '7')],
      collections: [
        { key: '7', copper: 5, items: [] },
        { key: '8', copper: 0, items: [] },
        { key: 9, copper: 5, items: [] },
      ],
      nextListingId: 4,
    } as unknown as MarketSave);
    expect(droppedCount).toBe(2);
    expect(split.header).toEqual({ clock: 0, nextListingId: 4, nextOrderId: 1 });
    // '8' holds nothing, so it gets no row.
    expect(split.partitions.map((p) => [p.sellerKey, p.row?.listings?.map((l) => l.id)])).toEqual([
      ['7', [1, 3]],
      ['Old Name', [2]],
    ]);
  });
});
