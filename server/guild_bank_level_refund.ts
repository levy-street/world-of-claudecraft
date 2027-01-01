// The one-time refund of the retired guild bank slot ladder and bag sockets.
//
// The guild bank's size now comes from the guild's level (src/sim/guild_level.ts)
// and its bag sockets open free with the level, so nothing buys bank slots or
// sockets any more. Every guild that paid gets ALL of it back into its guild
// treasury: the 9g opening (paid from an officer's own purse, who may have
// left the guild since), every treasury-paid expansion, and every paid socket
// unlock, priced from the tables they were sold at (guildBankLadderRefund).
// Its saved `purchasedSlots` and `unlockedSockets` then go to 0, which is also
// the marker that the refund happened: a book at 0 and 0 is never refunded
// again, so the pass is idempotent across restarts and realm processes.
//
// WHY TABLES AND NOT bank_ledger: the ledger rows of a purchase are deleted
// with the buying character (the character-delete cascade) and the writer is
// non-blocking, so a ledger sum can under-refund. The saved counts are the
// book's own durable record of what was bought.
//
// WHEN: at boot, before the books load into the sim (server/main.ts calls it
// right before game.loadGuildBanks()). No guild bank op is in flight then:
// pending deltas live only in memory and never survive a restart, so no
// escrow replay can later meet a refunded book with a witness it no longer
// matches. Scoped to THIS realm's guilds (each realm process refunds its own),
// so a still-running process of another realm never has its book changed
// under it.
//
// HOW: one short transaction per guild. The row is locked, re-read, and the
// two keys rewritten in place (jsonb_set), so nothing else in the book
// changes: every item stays exactly as saved. The treasury never passes its
// cap: a treasury too close to it takes what fits and the ledger row records
// exactly what was credited. The bank_ledger row (op 'refund_slots', container
// 'guild', a positive copper delta, purchased_slots_after 0) is what the guild
// sees in its activity log and what scripts/bank_audit.mjs replays. It names
// the guild's Guild Master as the character, since a ledger row needs one and
// the refund has no acting player; a guild with no Guild Master is skipped
// and retried at the next boot.
//
// A failure on one guild is logged and skipped, never fatal: the realm still
// boots, that guild keeps its slots-paid marker, and the next boot retries.

import {
  GUILD_BANK_BAG_SOCKETS,
  GUILD_BANK_RUNG_PRICES,
  GUILD_BANK_SOCKET_PRICES,
  GUILD_BANK_TREASURY_CAP,
  guildBankRungsBought,
} from '../src/sim/guild_bank';

/** The rung prices the live realms sold the ladder at before the 12-rung
 *  ladder (src/sim/guild_bank.ts GUILD_BANK_RUNG_PRICES) replaced them:
 *  the 9g opening, then six treasury-paid expansions. FROZEN: this is what
 *  every pre-redesign guild actually paid. The two ladders share their slot
 *  positions up to 60, so a rung's index means the same purchase in both;
 *  rungs past this table could only have been sold at the 12-rung prices. */
export const GUILD_BANK_LIVE_RUNG_PRICES: readonly number[] = [
  90_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000,
];

/** Copper a guild gets back for the retired ladder rungs and paid socket
 *  unlocks its saved book records. Both counts floor and clamp the way the
 *  load path reads them, so a tampered save can never price a purchase it did
 *  not make. */
export function guildBankLadderRefund(purchasedSlots: number, unlockedSockets = 0): number {
  const rungs = guildBankRungsBought(Math.max(0, Math.floor(purchasedSlots) || 0));
  let copper = 0;
  for (let i = 0; i < rungs; i += 1) {
    copper += GUILD_BANK_LIVE_RUNG_PRICES[i] ?? GUILD_BANK_RUNG_PRICES[i];
  }
  const sockets = Math.max(0, Math.min(GUILD_BANK_BAG_SOCKETS, Math.floor(unlockedSockets) || 0));
  for (let i = 0; i < sockets; i += 1) copper += GUILD_BANK_SOCKET_PRICES[i];
  return copper;
}

/** One guild's refund, worked out from its saved book. */
export interface GuildBankRefundPlan {
  /** The copper the ladder slots and socket unlocks cost (what is owed). */
  owed: number;
  /** The copper actually credited (owed, unless the treasury cap cuts it). */
  credited: number;
  /** The treasury after the refund. */
  treasuryAfter: number;
}

/** Work out a saved book's refund, or null when it owes nothing (nothing
 *  paid, or already refunded). Only a JSON number counts for the two paid
 *  counters (anything else reads as 0, like the SQL pre-filter); values then
 *  floor and clamp, and the slot count floors onto a ladder position. */
export function planGuildBankRefund(data: unknown): GuildBankRefundPlan | null {
  if (!data || typeof data !== 'object') return null;
  const raw = data as { treasury?: unknown; purchasedSlots?: unknown; unlockedSockets?: unknown };
  // Only a JSON NUMBER counts, matching the SQL pre-filter
  // (GUILD_BANK_REFUND_CANDIDATES_SQL, jsonb_typeof = 'number'): a tampered
  // string or array must never be paid for.
  const count = (v: unknown): number => (typeof v === 'number' ? v : 0);
  const owed = guildBankLadderRefund(count(raw.purchasedSlots), count(raw.unlockedSockets));
  if (owed <= 0) return null;
  const treasury = Math.max(
    0,
    Math.min(GUILD_BANK_TREASURY_CAP, Math.floor(Number(raw.treasury)) || 0),
  );
  const treasuryAfter = Math.min(GUILD_BANK_TREASURY_CAP, treasury + owed);
  return { owed, credited: treasuryAfter - treasury, treasuryAfter };
}

/** This realm's guilds whose saved book still marks paid ladder slots or
 *  paid sockets. A cheap pre-filter only (the transaction below re-reads
 *  under a lock). The casts sit inside CASE because Postgres does not promise
 *  to evaluate an AND left to right: a bare `::numeric` on a malformed string
 *  value could throw and fail the whole listing on every boot. It filters on
 *  the book's own realm column (set on every write) so the planner can check
 *  the cheap realm test before the JSONB expressions, never another realm's. */
export const GUILD_BANK_REFUND_CANDIDATES_SQL = `SELECT gb.guild_id
  FROM guild_banks gb
 WHERE gb.realm = $1
   AND (CASE WHEN jsonb_typeof(gb.data->'purchasedSlots') = 'number'
             THEN (gb.data->>'purchasedSlots')::numeric > 0 ELSE false END
     OR CASE WHEN jsonb_typeof(gb.data->'unlockedSockets') = 'number'
             THEN (gb.data->>'unlockedSockets')::numeric > 0 ELSE false END)
 ORDER BY gb.guild_id`;

export const GUILD_BANK_REFUND_DEADLINES_SQL =
  "SET LOCAL statement_timeout = '5s'; SET LOCAL lock_timeout = '2s'; SET LOCAL idle_in_transaction_session_timeout = '5s'";

export const GUILD_BANK_REFUND_LOCK_SQL = `SELECT gb.data
  FROM guild_banks gb JOIN guilds g ON g.id = gb.guild_id
 WHERE gb.guild_id = $1 AND g.realm = $2
   FOR UPDATE OF gb`;

/** The Guild Master the ledger row names (lowest character id on a tie). */
export const GUILD_BANK_REFUND_LEADER_SQL = `SELECT c.id AS character_id, c.account_id
  FROM guild_members gm JOIN characters c ON c.id = gm.character_id
 WHERE gm.guild_id = $1 AND gm.rank = 'leader'
 ORDER BY c.id
 LIMIT 1`;

/** Rewrites ONLY the three keys; every other key of the book (the socketed
 *  bags included) is kept as stored. `unlockedSockets` is reset only where the
 *  book carries it (create_missing false): a book that never bought a socket
 *  keeps its bytes. */
export const GUILD_BANK_REFUND_UPDATE_SQL = `UPDATE guild_banks
   SET data = jsonb_set(
         jsonb_set(jsonb_set(data, '{treasury}', to_jsonb($2::bigint)), '{purchasedSlots}', '0'::jsonb),
         '{unlockedSockets}', '0'::jsonb, false),
       updated_at = now()
 WHERE guild_id = $1`;

/** The counterparty side is recorded as zero (no purse paid or received), so
 *  the audit's per-row balance holds: the treasury's credit is matched by the
 *  refund's negative sink (a deliberate mint), see scripts/bank_audit.mjs. */
export const GUILD_BANK_REFUND_LEDGER_SQL = `INSERT INTO bank_ledger
  (realm, character_id, account_id, op, item_id, count, instance, copper_delta,
   purchased_slots_after, container, container_id,
   counterparty_copper_delta, counterparty_count)
  VALUES ($1, $2, $3, 'refund_slots', NULL, NULL, NULL, $4, 0, 'guild', $5, 0, 0)`;

export interface GuildBankRefundClient {
  query(sql: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  release(): void;
}

export interface GuildBankRefundDeps {
  readonly realm: string;
  query(sql: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  connect(): Promise<GuildBankRefundClient>;
  readonly log: { info(message: string): void; error(message: string): void };
}

export type GuildBankRefundOutcome = 'refunded' | 'nothing_owed' | 'no_leader' | 'failed';

/** Refund one guild inside its own transaction. */
export async function refundGuildBankLadder(
  deps: GuildBankRefundDeps,
  guildId: number,
): Promise<GuildBankRefundOutcome> {
  // The checkout is caught too: a pool timeout for one guild must fail that
  // guild (retried next boot), never reject the pass and stop the boot before
  // the banks load.
  let client: Awaited<ReturnType<GuildBankRefundDeps['connect']>>;
  try {
    client = await deps.connect();
  } catch (error) {
    deps.log.error(
      `guild ${guildId} bank refund failed and will retry next boot: ${String(error)}`,
    );
    return 'failed';
  }
  try {
    await client.query('BEGIN');
    // Short deadlines: this runs before listen, one guild after another, so a
    // row held by a still-running old process must fail this guild fast (it
    // retries next boot) rather than stall the boot for the pool default.
    await client.query(GUILD_BANK_REFUND_DEADLINES_SQL);
    const locked = await client.query(GUILD_BANK_REFUND_LOCK_SQL, [guildId, deps.realm]);
    const plan = planGuildBankRefund(locked.rows[0]?.data);
    if (!plan) {
      await client.query('ROLLBACK');
      return 'nothing_owed';
    }
    const leader = (await client.query(GUILD_BANK_REFUND_LEADER_SQL, [guildId])).rows[0];
    if (!leader) {
      await client.query('ROLLBACK');
      deps.log.error(`guild ${guildId} bank refund skipped: no Guild Master to name on the ledger`);
      return 'no_leader';
    }
    await client.query(GUILD_BANK_REFUND_UPDATE_SQL, [guildId, plan.treasuryAfter]);
    await client.query(GUILD_BANK_REFUND_LEDGER_SQL, [
      deps.realm,
      Number(leader.character_id),
      Number(leader.account_id),
      plan.credited,
      guildId,
    ]);
    await client.query('COMMIT');
    const line = `guild ${guildId} bank ladder refunded: ${plan.credited} of ${plan.owed} copper credited to the treasury`;
    // A treasury at its cap takes only what fits and the rest is not retried:
    // say so loudly so an operator can make the guild whole by hand.
    if (plan.credited < plan.owed) deps.log.error(`${line} (treasury cap reached)`);
    else deps.log.info(line);
    return 'refunded';
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    deps.log.error(
      `guild ${guildId} bank refund failed and will retry next boot: ${String(error)}`,
    );
    return 'failed';
  } finally {
    client.release();
  }
}

/** The boot pass: refund every guild on this realm that still owes one. */
export async function refundRetiredGuildBankLadders(
  deps: GuildBankRefundDeps,
): Promise<Record<GuildBankRefundOutcome, number>> {
  const counts: Record<GuildBankRefundOutcome, number> = {
    refunded: 0,
    nothing_owed: 0,
    no_leader: 0,
    failed: 0,
  };
  let ids: number[];
  try {
    ids = (await deps.query(GUILD_BANK_REFUND_CANDIDATES_SQL, [deps.realm])).rows.map((r) =>
      Number(r.guild_id),
    );
  } catch (error) {
    deps.log.error(`guild bank refund pass could not list guilds; retrying next boot: ${error}`);
    counts.failed += 1;
    return counts;
  }
  for (const guildId of ids) counts[await refundGuildBankLadder(deps, guildId)] += 1;
  if (ids.length > 0) {
    deps.log.info(
      `guild bank refund pass: ${counts.refunded} refunded, ${counts.failed} failed, ${counts.no_leader} without a Guild Master`,
    );
  }
  return counts;
}
