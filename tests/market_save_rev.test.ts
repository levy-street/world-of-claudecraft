// The World Market persistence revision (Market.saveRev, src/sim/market.ts):
// the signal server/market_autosave_gate.ts reads to skip the 30 s whole-book
// write while nothing changed. A verb that mutates saved state WITHOUT advancing
// it would let a crash lose that change for up to the forced-write interval, so
// every mutating verb is pinned here (the tests/market_browse_cache.test.ts
// precedent), including the order board, the sale ledger, and in-place rekeys.
// Each pin also checks the decisive half: the saved shape really did change, so
// a verb that stops mutating cannot keep a pin green vacuously. The converse is
// pinned too: idle ticks, refused verbs, and reads leave the revision alone, so
// the gate actually skips on a quiet book.
import { describe, expect, it } from 'vitest';
import type { MarketSave } from '../src/sim/market';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';

const ORE = 'copper_ore';
const FANG = 'wolf_fang';

function makeWorld() {
  return new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
}

function merchant(sim: Sim): Entity {
  for (const e of sim.entities.values()) if (e.templateId === 'the_merchant') return e;
  throw new Error('the Merchant was not spawned');
}

function standAtMerchant(sim: Sim, pid: number) {
  const m = merchant(sim);
  const e = sim.entities.get(pid);
  if (!e) throw new Error(`missing entity ${pid}`);
  e.pos.x = m.pos.x;
  e.pos.z = m.pos.z;
  e.pos.y = groundHeight(e.pos.x, e.pos.z, sim.cfg.seed);
  e.prevPos = { ...e.pos };
}

function player(sim: Sim, name: string, copper = 0): number {
  const pid = sim.addPlayer('warrior', name);
  standAtMerchant(sim, pid);
  const meta = sim.players.get(pid);
  if (!meta) throw new Error(`missing meta ${pid}`);
  meta.copper = copper;
  return pid;
}

// The saved shape minus the clock-derived fields (listing secondsLeft, order
// expiry), which move every second by design and are what the gate's forced
// write covers.
function savedShape(sim: Sim): unknown {
  const s: MarketSave = sim.serializeMarket();
  return JSON.parse(
    JSON.stringify({
      ...s,
      listings: s.listings.map(({ secondsLeft: _s, ...l }) => l),
      orders: s.orders?.map((o) => {
        const { secondsLeft: _o, expiresIn: _e, ...rest } = o as Record<string, unknown>;
        return rest;
      }),
    }),
  );
}

/** Run `verb`, then assert the revision advanced AND the saved shape changed. */
function expectBumps(sim: Sim, label: string, verb: () => void) {
  const rev = sim.market.saveRev;
  const before = savedShape(sim);
  verb();
  expect(sim.market.saveRev, `${label}: saveRev`).toBeGreaterThan(rev);
  expect(savedShape(sim), `${label}: saved shape`).not.toEqual(before);
}

function myListing(sim: Sim, pid: number) {
  const l = sim.marketListings.find((x) => !x.house && x.sellerKey === String(pid));
  if (!l) throw new Error('missing listing');
  return l;
}

describe('Market.saveRev: every mutating verb advances it', () => {
  it('list, partial buy, full buy, collect, cancel, expiry', () => {
    const sim = makeWorld();
    const seller = player(sim, 'Seller');
    const buyer = player(sim, 'Buyer', 100_000);
    sim.addItem(FANG, 6, seller);

    expectBumps(sim, 'list', () => sim.marketList(FANG, 4, 400, seller));
    const row = myListing(sim, seller);
    expectBumps(sim, 'partial buy', () => sim.marketBuy(row.id, 1, buyer));
    expect(row.count).toBe(3);
    expectBumps(sim, 'full buy', () => sim.marketBuy(row.id, undefined, buyer));
    expectBumps(sim, 'collect', () => sim.marketCollect(seller));

    sim.marketList(FANG, 1, 100, seller);
    expectBumps(sim, 'cancel', () => sim.marketCancel(myListing(sim, seller).id, seller));

    sim.marketCollect(seller);
    sim.addItem(FANG, 1, seller);
    sim.marketList(FANG, 1, 100, seller);
    myListing(sim, seller).expiresAt = sim.time;
    expectBumps(sim, 'expiry', () => {
      for (let i = 0; i < 21; i++) sim.tick();
    });
  });

  it('list-instance', () => {
    const sim = makeWorld();
    const seller = player(sim, 'Seller');
    sim.addItemInstance('oiled_boots', { enchant: 'ench_stat_str' }, seller);
    expectBumps(sim, 'list-instance', () =>
      sim.marketListInstance('oiled_boots', 500, { enchant: 'ench_stat_str' }, seller),
    );
  });

  it('the order board: place, fill, cancel, expiry', () => {
    const sim = makeWorld();
    const buyer = player(sim, 'Buyer', 100_000);
    const seller = player(sim, 'Seller');
    sim.addItem(ORE, 5, seller);

    expectBumps(sim, 'order place', () => sim.marketOrderPlace(ORE, 4, 10, buyer));
    const id = sim.marketOrders[0].id;
    expectBumps(sim, 'order fill', () => sim.marketOrderFill(id, 2, seller));
    expectBumps(sim, 'order cancel', () => sim.marketOrderCancel(id, buyer));

    sim.marketOrderPlace(ORE, 2, 10, buyer);
    sim.marketOrders[0].expiresAt = sim.time - 1;
    expectBumps(sim, 'order expiry', () => {
      for (let i = 0; i < 21; i++) sim.tick();
    });
    expect(sim.marketOrders).toHaveLength(0);
  });

  it('rekey, purge, load, and the legacy name-keyed collection merge', () => {
    const sim = makeWorld();
    const seller = player(sim, 'Seller');
    const buyer = player(sim, 'Buyer', 100_000);
    sim.addItem(FANG, 1, seller);
    sim.marketList(FANG, 1, 100, seller);
    sim.marketOrderPlace(ORE, 1, 10, buyer);

    expectBumps(sim, 'rekey', () => sim.rekeyMarketSeller(seller, 'Seller', 'Renamed'));
    expectBumps(sim, 'purge', () => sim.purgeMarketSeller(seller, 'Renamed'));
    expectBumps(sim, 'load', () =>
      sim.loadMarket({
        listings: [],
        // A pre-character-id bucket keyed by NAME: the first read folds it into
        // the character-id bucket, which is a saved-state change.
        collections: [{ key: 'Buyer', copper: 77, items: [] }],
        nextListingId: 1_000_000,
      }),
    );
    expectBumps(sim, 'legacy merge on read', () => sim.marketCollectPendingFor(buyer));
  });
});

describe('Market.saveRev: holds still when nothing saved changed', () => {
  it('idle ticks, browse reads, and refused verbs leave it alone', () => {
    const sim = makeWorld();
    const seller = player(sim, 'Seller');
    const buyer = player(sim, 'Buyer', 0);
    sim.addItem(FANG, 1, seller);
    sim.marketList(FANG, 1, 100, seller);
    const rev = sim.market.saveRev;
    const shape = savedShape(sim);

    // Three seconds: three passes of the once-a-second expiry sweep.
    for (let i = 0; i < 20 * 3; i++) sim.tick();
    sim.marketInfoFor(buyer);
    sim.marketCollectPendingFor(seller);
    // Refusals: a broke buyer, an empty collection, someone else's cancel.
    sim.marketBuy(myListing(sim, seller).id, undefined, buyer);
    sim.marketCollect(buyer);
    sim.marketCancel(myListing(sim, seller).id, buyer);

    expect(sim.market.saveRev).toBe(rev);
    expect(savedShape(sim)).toEqual(shape);
  });
});
