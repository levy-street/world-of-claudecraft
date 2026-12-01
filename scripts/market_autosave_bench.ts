// Benchmark for the World Market's whole-book autosave (server/game.ts
// saveMarket -> Sim.serializeMarket -> server/db.ts saveMarketState). It PRINTS
// numbers and asserts nothing about wall time (a loaded machine would make that
// a coin toss).
//
//   npx tsx scripts/market_autosave_bench.ts
//
// For a book of N player listings (5k, 20k, 60k by default; pass sizes as args
// to override) it loads a synthetic but realistically shaped save into a fresh
// Sim, then times the two CPU halves every autosave pays on the realm's main
// thread before a byte reaches Postgres:
//   serialize   Sim.serializeMarket(): the deep-cloned MarketSave object
//   stringify   JSON.stringify of that object (what pg does to a JSONB param)
// and prints the blob size, the per-write cost, and what that costs per hour at
// the 30 s autosave cadence (120 writes) against the quiet-book cadence the
// server/market_autosave_gate.ts forced-write floor leaves (6 writes).
//
// Shape of the synthetic book: sellers hold MARKET_MAX_LISTINGS rows each (the
// per-seller cap), so N listings means N / 12 sellers; every seller also owns a
// collection with some proceeds, one returned stack, and a sale ledger of 10
// rows (the History tab), a mid-life realm rather than a fresh one. One row in
// ten carries a crafted-recipe marker, the only optional per-row field a plain
// listing can grow. Instanced payloads are left out on purpose: they are rare
// and would only make the numbers bigger.
import { ITEMS } from '../src/sim/data';
import { MARKET_MAX_LISTINGS, type MarketSave } from '../src/sim/market';
import { Sim } from '../src/sim/sim';

const SIZES = process.argv
  .slice(2)
  .map(Number)
  .filter((n) => Number.isFinite(n) && n > 0);
const BOOK_SIZES = SIZES.length > 0 ? SIZES : [5_000, 20_000, 60_000];
const REPS = 5;
const AUTOSAVES_PER_HOUR = 3600 / 30;
const QUIET_WRITES_PER_HOUR = 3600 / 600;

// Tradable, non-soulbound ids, so loadMarket's soulbound reclaim does not
// move the book into collections before we measure it.
const ITEM_IDS = Object.values(ITEMS)
  .filter((d) => !d.soulbound)
  .map((d) => d.id)
  .slice(0, 400);

function syntheticSave(listings: number): MarketSave {
  const sellers = Math.ceil(listings / MARKET_MAX_LISTINGS);
  const rows: MarketSave['listings'] = [];
  const collections: MarketSave['collections'] = [];
  let id = 1_000_000;
  for (let s = 0; s < sellers; s++) {
    const key = String(10_000 + s);
    const name = `Seller${s}`;
    for (let k = 0; k < MARKET_MAX_LISTINGS && rows.length < listings; k++) {
      const itemId = ITEM_IDS[(s * 7 + k) % ITEM_IDS.length];
      rows.push({
        id: id++,
        sellerKey: key,
        sellerName: name,
        itemId,
        count: 1 + ((s + k) % 20),
        price: 100 + ((s * 131 + k * 17) % 50_000),
        secondsLeft: 3600 + ((s * 97 + k) % (47 * 3600)),
        ...((s + k) % 10 === 0 ? { craftedRecipeId: 'recipe_bench_marker' } : {}),
      });
    }
    collections.push({
      key,
      copper: 500 + s,
      items: [{ itemId: ITEM_IDS[s % ITEM_IDS.length], count: 3 }],
      sales: {
        entries: Array.from({ length: 10 }, (_, i) => ({
          itemId: ITEM_IDS[(s + i) % ITEM_IDS.length],
          count: 1 + (i % 5),
          price: 1_000 + i,
          proceeds: 950 + i,
          buyerName: `Buyer${(s + i) % 997}`,
        })),
        omitted: 0,
      },
    });
  }
  return { listings: rows, collections, nextListingId: id };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function fmt(ms: number): string {
  return `${ms.toFixed(1)} ms`;
}

console.log(`World Market autosave bench (${REPS} reps each, median)`);
console.log(
  'listings | sellers | blob MB | serialize | stringify | per write | per hour @30s | per hour quiet',
);
for (const n of BOOK_SIZES) {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
  sim.loadMarket(syntheticSave(n));
  const ser: number[] = [];
  const str: number[] = [];
  let bytes = 0;
  // One warm-up pass so the first rep does not pay JIT compilation.
  JSON.stringify(sim.serializeMarket());
  for (let r = 0; r < REPS; r++) {
    const t0 = performance.now();
    const save = sim.serializeMarket();
    const t1 = performance.now();
    const json = JSON.stringify(save);
    const t2 = performance.now();
    ser.push(t1 - t0);
    str.push(t2 - t1);
    bytes = Buffer.byteLength(json);
  }
  const perWrite = median(ser) + median(str);
  const sellers = Math.ceil(n / MARKET_MAX_LISTINGS);
  console.log(
    [
      String(n).padStart(8),
      String(sellers).padStart(7),
      (bytes / 1_048_576).toFixed(2).padStart(7),
      fmt(median(ser)).padStart(9),
      fmt(median(str)).padStart(9),
      fmt(perWrite).padStart(9),
      `${((perWrite * AUTOSAVES_PER_HOUR) / 1000).toFixed(1)} s CPU, ${((bytes * AUTOSAVES_PER_HOUR) / 1_048_576).toFixed(0)} MB`.padStart(
        13,
      ),
      `${((perWrite * QUIET_WRITES_PER_HOUR) / 1000).toFixed(2)} s CPU, ${((bytes * QUIET_WRITES_PER_HOUR) / 1_048_576).toFixed(0)} MB`,
    ].join(' | '),
  );
}
