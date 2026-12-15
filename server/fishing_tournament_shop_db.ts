// SQL boundary for the Master Baiter Invitational token shop: one purchase is ONE
// transaction that checks and debits the account's tokens, records the receipt,
// and inserts the reward as a durable mail custody parcel to the buying
// character (the membership-token delivery shape, membership_token_delivery_db.ts).
// The caller books the parcel into the live post office after COMMIT; a parcel
// that is not booked live replays from its custody row at the next boot, so a
// paid reward is never lost.
//
// Retention: fishing_tournament_purchases is a receipt book, one small row per
// purchase at human rate, kept forever (it is what makes a once-per-account
// reward once, and the audit trail for a token dispute). No sweep by decision.

import type { TournamentShopRow } from '../src/sim/content/fishing_tournament';
import { type CustodyParcelRow, insertCustodyParcelRowIn } from './mail_custody_overlay';
import { REALM } from './realm';

export const FISHING_TOURNAMENT_SHOP_SCHEMA = `
CREATE TABLE IF NOT EXISTS fishing_tournament_purchases (
  purchase_id TEXT PRIMARY KEY,
  account_id INT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  character_id INT NOT NULL,
  realm TEXT NOT NULL,
  reward_id TEXT NOT NULL,
  tokens INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fishing_tournament_purchases_account
  ON fishing_tournament_purchases (account_id, reward_id);
`;

export interface ShopClient {
  query(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
  release(): void;
}
export interface ShopPool {
  connect(): Promise<ShopClient>;
}

export interface ShopPurchase {
  purchaseId: string;
  accountId: number;
  characterId: number;
  characterName: string;
  row: TournamentShopRow;
}

export type ShopResult =
  /** `parcel` is null for a rod skin: its receipt is the unlock, nothing is mailed. */
  | { status: 'ok'; parcel: CustodyParcelRow | null; tokens: number }
  | { status: 'insufficient' | 'owned' };

/** The COMMIT failed after the parcel row was written: the purchase may or may
 *  not be durable. Never refund or retry; the custody row replays at boot. */
export class ShopCommitUncertain extends Error {
  constructor(cause: unknown) {
    super('Tournament shop commit acknowledgement lost', { cause });
  }
}

export async function persistTournamentPurchase(
  db: ShopPool,
  p: ShopPurchase,
): Promise<ShopResult> {
  const parcel: CustodyParcelRow | null =
    p.row.kind === 'item'
      ? {
          custodyRef: `tournament-shop:${p.purchaseId}`,
          recipient: { key: String(p.characterId), name: p.characterName },
          letter: 'tournament_reward',
          items: [{ itemId: p.row.itemId, count: 1 }],
        }
      : null;
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '2s'");
    await client.query("SET LOCAL statement_timeout = '5s'");
    await client.query("SET LOCAL idle_in_transaction_session_timeout = '10s'");
    const purse = await client.query(
      'SELECT tokens FROM fishing_tournament_accounts WHERE account_id = $1 FOR UPDATE',
      [p.accountId],
    );
    const tokens = Number(purse.rows[0]?.tokens ?? 0);
    if (tokens < p.row.tokens) {
      await client.query('ROLLBACK');
      return { status: 'insufficient' };
    }
    if (p.row.oncePerAccount) {
      const owned = await client.query(
        'SELECT 1 FROM fishing_tournament_purchases WHERE account_id = $1 AND reward_id = $2 LIMIT 1',
        [p.accountId, p.row.id],
      );
      if (owned.rows.length > 0) {
        await client.query('ROLLBACK');
        return { status: 'owned' };
      }
    }
    const character = await client.query(
      'SELECT id FROM characters WHERE id = $1 AND account_id = $2 AND realm = $3',
      [p.characterId, p.accountId, REALM],
    );
    if (character.rows.length !== 1) throw new Error('Tournament shop character missing');
    await client.query(
      'UPDATE fishing_tournament_accounts SET tokens = tokens - $2, updated_at = now() WHERE account_id = $1',
      [p.accountId, p.row.tokens],
    );
    await client.query(
      `INSERT INTO fishing_tournament_purchases
         (purchase_id, account_id, character_id, realm, reward_id, tokens)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [p.purchaseId, p.accountId, p.characterId, REALM, p.row.id, p.row.tokens],
    );
    if (parcel) await insertCustodyParcelRowIn((sql, values) => client.query(sql, values), parcel);
    try {
      await client.query('COMMIT');
    } catch (error) {
      throw new ShopCommitUncertain(error);
    }
    return { status: 'ok', parcel, tokens: tokens - p.row.tokens };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** The once-per-account rewards an account already bought. */
export async function ownedOnceRewards(
  query: (text: string, values: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>,
  accountId: number,
  rewardIds: readonly string[],
): Promise<string[]> {
  if (rewardIds.length === 0) return [];
  const { rows } = await query(
    `SELECT DISTINCT reward_id FROM fishing_tournament_purchases
      WHERE account_id = $1 AND reward_id = ANY($2::text[])`,
    [accountId, [...rewardIds]],
  );
  return rows.map((r) => String(r.reward_id));
}
