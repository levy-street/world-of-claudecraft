// World Market persistence, split per seller: each seller key (the stable
// character id string, or a legacy display name) owns one saved row holding
// that seller's listings, collection, and buy orders, so a save writes only the
// sellers that changed instead of the whole realm book. One small header row
// carries what belongs to no seller: the two id counters and the market clock.
//
// The clock is why a quiet row never needs rewriting. Listings and orders save
// as `secondsLeft` because sim time restarts at 0 on every boot, which is only
// right at the instant the row was written. Every row is therefore stamped with
// the market clock (total sim seconds this book has been live, carried across
// boots by the header), and loading ages the row by the difference. Time the
// realm spends offline still never counts against a listing.
//
// `src/sim`-pure: plain data in, plain data out. The dirty-key tracking lives on
// Market (market.ts); the SQL lives in server/market_partition_db.ts.

import type { MarketSave } from './market';

/** One seller's saved row. `collections` holds at most the seller's own bucket;
 *  it keeps the whole-book array shape so readers of either form share code. */
export interface MarketPartitionRow {
  /** The market clock when this row was written; `secondsLeft` counts from it. */
  clock: number;
  listings?: MarketSave['listings'];
  collections?: MarketSave['collections'];
  orders?: NonNullable<MarketSave['orders']>;
}

export interface MarketHeaderRow {
  clock: number;
  nextListingId: number;
  nextOrderId: number;
}

export interface MarketPartition {
  sellerKey: string;
  /** null: this seller holds nothing any more, so the saved row is deleted. */
  row: MarketPartitionRow | null;
}

/** One save's worth of changes. The header is always present: the clock moves
 *  even while the book is quiet. */
export interface MarketPartitionSave {
  header: MarketHeaderRow;
  partitions: MarketPartition[];
}

/** What one seller holds, before it becomes a row. */
export interface MarketSellerParts {
  listings: MarketSave['listings'];
  collections: MarketSave['collections'];
  orders: NonNullable<MarketSave['orders']>;
}

const finiteOr = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? n : fallback;

/** Build a seller's row, or null when nothing in it is worth a row. A bucket
 *  with no gold, goods, or sale history is the same as no bucket. */
export function marketPartitionRow(
  clock: number,
  parts: MarketSellerParts,
): MarketPartitionRow | null {
  const collections = parts.collections.filter(
    (c) => c.copper > 0 || (c.items?.length ?? 0) > 0 || c.sales !== undefined,
  );
  if (parts.listings.length + collections.length + parts.orders.length === 0) return null;
  return {
    clock,
    ...(parts.listings.length > 0 ? { listings: parts.listings } : {}),
    ...(collections.length > 0 ? { collections } : {}),
    ...(parts.orders.length > 0 ? { orders: parts.orders } : {}),
  };
}

/** Split a whole-book save into per-seller rows (the one-time backfill). Rows
 *  loadMarket could never attribute to a seller (not an object, a collection or
 *  order with no string key) are dropped and counted, the tolerance loadMarket
 *  itself applies. */
export function splitMarketSaveBySeller(save: MarketSave): {
  split: MarketPartitionSave;
  droppedCount: number;
} {
  const clock = finiteOr(save.clock, 0);
  const bySeller = new Map<string, MarketSellerParts>();
  let droppedCount = 0;
  const partsFor = (key: string): MarketSellerParts => {
    let parts = bySeller.get(key);
    if (!parts) {
      parts = { listings: [], collections: [], orders: [] };
      bySeller.set(key, parts);
    }
    return parts;
  };
  for (const l of save.listings ?? []) {
    if (!l || typeof l !== 'object') droppedCount++;
    else partsFor(String(l.sellerKey ?? '')).listings.push(l);
  }
  for (const c of save.collections ?? []) {
    if (!c || typeof c.key !== 'string') droppedCount++;
    else partsFor(c.key).collections.push(c);
  }
  for (const o of save.orders ?? []) {
    if (!o || typeof o.buyerKey !== 'string') droppedCount++;
    else partsFor(o.buyerKey).orders.push(o);
  }
  const partitions: MarketPartition[] = [];
  for (const [sellerKey, parts] of bySeller) {
    const row = marketPartitionRow(clock, parts);
    if (row) partitions.push({ sellerKey, row });
  }
  return {
    split: {
      header: {
        clock,
        nextListingId: finiteOr(save.nextListingId, 1),
        nextOrderId: finiteOr(save.nextOrderId, 1),
      },
      partitions,
    },
    droppedCount,
  };
}

/** Put the saved rows back together as the whole-book shape loadMarket reads,
 *  with every `secondsLeft` aged to the current market clock. Listings and
 *  orders come back in id order, which is the order they were issued in. */
export function assembleMarketSave(
  header: Partial<MarketHeaderRow> | null,
  rows: readonly MarketPartitionRow[],
): MarketSave {
  // The clock is the latest one anything recorded, so a missing or stale header
  // can never make a row look as if it was written in the future.
  let clock = finiteOr(header?.clock, 0);
  for (const row of rows) clock = Math.max(clock, finiteOr(row.clock, 0));

  const listings: MarketSave['listings'] = [];
  const collections: MarketSave['collections'] = [];
  const orders: NonNullable<MarketSave['orders']> = [];
  for (const row of rows) {
    const elapsed = clock - finiteOr(row.clock, clock);
    const age = <T extends { secondsLeft?: number }>(entry: T): T =>
      typeof entry?.secondsLeft === 'number' && Number.isFinite(entry.secondsLeft)
        ? { ...entry, secondsLeft: Math.max(0, entry.secondsLeft - elapsed) }
        : entry;
    if (Array.isArray(row.listings)) for (const l of row.listings) listings.push(age(l));
    if (Array.isArray(row.collections)) collections.push(...row.collections);
    if (Array.isArray(row.orders)) for (const o of row.orders) orders.push(age(o));
  }
  const byId = (a: { id: number }, b: { id: number }): number =>
    finiteOr(a?.id, Number.MAX_SAFE_INTEGER) - finiteOr(b?.id, Number.MAX_SAFE_INTEGER);
  listings.sort(byId);
  orders.sort(byId);
  return {
    listings,
    collections,
    orders,
    nextListingId: finiteOr(header?.nextListingId, 1),
    nextOrderId: finiteOr(header?.nextOrderId, 1),
    clock,
  };
}
