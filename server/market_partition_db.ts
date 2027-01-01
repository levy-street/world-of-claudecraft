// The World Market's per-seller rows: their world_state keys, the one write
// statement, and the one-time backfill that splits a realm's old whole-book
// `market:<realm>` row. The row shapes live in src/sim/market_partitions.ts.
//
//   market:<realm>:header       id counters + market clock (written every save)
//   market:<realm>:s:<seller>   one seller's listings, collection, and orders
//   market_partition_done:<realm>   the backfill marker
//
// Growth: a seller's row is deleted once it holds nothing, and character
// deletion purges it, so rows are bounded by the realm's characters. A seller
// with only sale history keeps a row; that history is capped per seller
// (market_sale_log.ts).
//
// A *_db-style module: SQL runs against an INJECTED client and it never imports
// db.ts, so db.ts can import from here without a cycle (the
// mail_partition_backfill.ts discipline).
//
// Rollback is a ONE-WAY trapdoor, exactly as for mail: the old `market:<realm>`
// row is retained but frozen, and a binary from before this split reads and
// writes only that row. Once any market activity has landed in the seller rows,
// reverting the binary shows the book as it was at the migration. Recovery from
// there is a database restore, not a binary revert. For the same reason the old
// process for a realm must be stopped before the new one starts, and the marker
// row must never be deleted to force a second run: the frozen row would
// overwrite the live ones.
import {
  assembleMarketSave,
  type MarketHeaderRow,
  type MarketPartitionRow,
  type MarketPartitionSave,
  splitMarketSaveBySeller,
} from '../src/sim/market_partitions';
import type { MarketSave } from '../src/sim/sim';
import { computeMarketTotals, type MarketTotals, marketStateKey } from './market_backfill';

export const MARKET_SELLER_KEY_INFIX = ':s:';
export const MARKET_HEADER_KEY_SUFFIX = ':header';
export const MARKET_PARTITION_MARKER_PREFIX = 'market_partition_done:';

// The seller key is URI-encoded because a legacy one is a display name, which
// could carry this key format's own ':' delimiter.
export function marketSellerRowKey(realm: string, sellerKey: string): string {
  return `${marketStateKey(realm)}${MARKET_SELLER_KEY_INFIX}${encodeURIComponent(sellerKey)}`;
}

export function marketHeaderKey(realm: string): string {
  return `${marketStateKey(realm)}${MARKET_HEADER_KEY_SUFFIX}`;
}

export function marketPartitionMarkerKey(realm: string): string {
  return `${MARKET_PARTITION_MARKER_PREFIX}${realm}`;
}

/** The query surface both the pool and an in-transaction client satisfy. */
export interface MarketPartitionClient {
  query(text: string, values?: unknown[]): Promise<{ rows: any[] }>;
}

/** Write one drain: the header, every changed seller, and the removal of every
 *  emptied one. Deliberately ONE statement: a seller rekey moves escrow from one
 *  row to another, so the removal and the write must land or fail together even
 *  on the autosave path, which opens no transaction. The key sets are disjoint
 *  (a seller is either written or removed). */
export async function writeMarketPartitions(
  query: (text: string, values: unknown[]) => Promise<unknown>,
  realm: string,
  save: MarketPartitionSave,
): Promise<void> {
  const keys = [marketHeaderKey(realm)];
  const datas = [JSON.stringify(save.header)];
  const removedKeys: string[] = [];
  for (const { sellerKey, row } of save.partitions) {
    const key = marketSellerRowKey(realm, sellerKey);
    if (row === null) removedKeys.push(key);
    else {
      keys.push(key);
      datas.push(JSON.stringify(row));
    }
  }
  await query(
    `WITH removed AS (DELETE FROM world_state WHERE key = ANY($3::text[]))
     INSERT INTO world_state (key, data, updated_at)
     SELECT k, d::jsonb, now() FROM UNNEST($1::text[], $2::text[]) AS t(k, d)
     ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [keys, datas, removedKeys],
  );
}

/** Read a realm's rows back as the whole-book shape the sim loads, or null when
 *  the realm has none. Boot-time only. COLLATE "C" on both bounds because text
 *  comparison follows the database's collation: ';' is the byte after ':', so
 *  this range is the exact key prefix only under byte order. */
export async function loadMarketPartitions(
  client: MarketPartitionClient,
  realm: string,
): Promise<MarketSave | null> {
  const res = await client.query(
    `SELECT key, data FROM world_state
      WHERE (key COLLATE "C") >= $1 AND (key COLLATE "C") < $2
      ORDER BY key COLLATE "C"`,
    [`${marketStateKey(realm)}:`, `${marketStateKey(realm)};`],
  );
  let header: MarketHeaderRow | null = null;
  const rows: MarketPartitionRow[] = [];
  const headerKey = marketHeaderKey(realm);
  const sellerPrefix = `${marketStateKey(realm)}${MARKET_SELLER_KEY_INFIX}`;
  for (const { key, data } of res.rows) {
    if (typeof data !== 'object' || data === null) continue;
    if (key === headerKey) header = data as MarketHeaderRow;
    else if (String(key).startsWith(sellerPrefix)) rows.push(data as MarketPartitionRow);
  }
  if (header === null && rows.length === 0) return null;
  return assembleMarketSave(header, rows);
}

/** What the backfill must not change: MarketTotals plus the order board. */
function bookTotals(save: MarketSave): MarketTotals & { orderCount: number; orderCopper: number } {
  const orders = save.orders ?? [];
  // An empty bucket gets no row, so only buckets that hold something count.
  const collections = (save.collections ?? []).filter(
    (c) => c && (c.copper > 0 || (c.items?.length ?? 0) > 0 || c.sales !== undefined),
  );
  return {
    ...computeMarketTotals({ ...save, listings: save.listings ?? [], collections }),
    orderCount: orders.length,
    orderCopper: orders.reduce((sum, o) => sum + (o.count * o.unitPrice || 0), 0),
  };
}

export interface MarketPartitionBackfillResult {
  /** false when the marker already existed and the call did nothing. */
  ran: boolean;
  legacyRowFound: boolean;
  sellerCount: number;
  droppedCount: number;
}

/** Once per realm, inside ensureSchema's advisory-lock transaction and AFTER
 *  runMarketBackfill (which can still write whole `market:<realm>` rows). */
export async function runMarketPartitionBackfill(opts: {
  client: MarketPartitionClient;
  realm: string;
  log?: (line: string) => void;
}): Promise<MarketPartitionBackfillResult> {
  const { client, realm } = opts;
  const log = opts.log ?? ((line: string) => console.log(line));
  const markerKey = marketPartitionMarkerKey(realm);
  const marker = await client.query('SELECT data FROM world_state WHERE key = $1', [markerKey]);
  if (marker.rows.length > 0) {
    return { ran: false, legacyRowFound: false, sellerCount: 0, droppedCount: 0 };
  }

  // An older process that is still autosaving this row would deadlock with this
  // boot: it waits on the row locked below while the trigger DDL later in this
  // transaction waits on its table lock. Taking that table lock first makes one
  // side simply wait. (Its later saves still go to the frozen row and are lost,
  // so the old process must be stopped first all the same.)
  await client.query('LOCK TABLE world_state IN SHARE ROW EXCLUSIVE MODE');
  const legacy = await client.query('SELECT data FROM world_state WHERE key = $1 FOR UPDATE', [
    marketStateKey(realm),
  ]);
  const book = legacy.rows[0]?.data as MarketSave | undefined;
  let sellerCount = 0;
  let droppedCount = 0;
  let totals: ReturnType<typeof bookTotals> | null = null;
  if (book) {
    const plan = splitMarketSaveBySeller(book);
    sellerCount = plan.split.partitions.length;
    droppedCount = plan.droppedCount;
    const after = bookTotals(
      assembleMarketSave(
        plan.split.header,
        plan.split.partitions.flatMap((p) => (p.row ? [p.row] : [])),
      ),
    );
    // Rows nobody could own are dropped on load too, so they are left out of
    // what must be conserved.
    totals = bookTotals({
      ...book,
      listings: (book.listings ?? []).filter((l) => l && typeof l === 'object'),
      collections: (book.collections ?? []).filter((c) => c && typeof c.key === 'string'),
      orders: (book.orders ?? []).filter((o) => o && typeof o.buyerKey === 'string'),
    });
    if (JSON.stringify(after) !== JSON.stringify(totals)) {
      throw new Error(
        `market partition backfill conservation check failed: expected ${JSON.stringify(totals)} got ${JSON.stringify(after)}`,
      );
    }
    await writeMarketPartitions((text, values) => client.query(text, values), realm, plan.split);
  }
  await client.query(
    `INSERT INTO world_state (key, data, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [
      markerKey,
      JSON.stringify({ legacyRowFound: book !== undefined, sellerCount, droppedCount, totals }),
    ],
  );
  if (book) {
    log(
      `market partition backfill: realm ${realm} split into ${sellerCount} seller row(s)${droppedCount > 0 ? `, dropped ${droppedCount} corrupt row(s)` : ''}`,
    );
  }
  return { ran: true, legacyRowFound: book !== undefined, sellerCount, droppedCount };
}
