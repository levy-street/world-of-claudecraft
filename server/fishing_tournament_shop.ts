// The Master Baiter Invitational token shop, server side. A purchase needs the
// buyer's character in world on this realm and standing by a Tournament Master
// (content/fishing_tournament.ts TOURNAMENT_SHOP_RANGE); the debit, the receipt
// and the mailed reward are one transaction (fishing_tournament_shop_db.ts),
// run on the same mail-write FIFO and background database permit membership
// token deliveries use (membership_game_services.ts parcelHost). One purchase
// in flight per account, a handful per realm.

import { randomUUID } from 'node:crypto';
import {
  TOURNAMENT_MASTER_POSTS,
  TOURNAMENT_SHOP,
  TOURNAMENT_SHOP_RANGE,
  tournamentShopRow,
} from '../src/sim/content/fishing_tournament';
import {
  ownedOnceRewards,
  persistTournamentPurchase,
  type ShopPool,
  type ShopResult,
} from './fishing_tournament_shop_db';
import type { AccountParcelHost } from './membership_game_services';

export const SHOP_MAX_IN_FLIGHT = 4;

export type ShopFailure =
  | 'unknown_reward'
  | 'not_in_world'
  | 'not_at_master'
  | 'insufficient_tokens'
  | 'already_owned'
  | 'busy'
  | 'failed';

export type BuyOutcome = { ok: true; tokens: number } | { ok: false; reason: ShopFailure };

export interface TournamentShopHost {
  /** Null until the world is up. */
  parcels(): AccountParcelHost | null;
  /** Where an entity stands, or null when it is gone. */
  entityPos(pid: number): { x: number; z: number } | null;
  pool: ShopPool;
  query(text: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  /** Persist seam for tests. */
  persist?: typeof persistTournamentPurchase;
  newId?: () => string;
}

/** Whether a point stands by any of the Tournament Master's four posts. */
export function nearTournamentMaster(pos: { x: number; z: number }): boolean {
  return TOURNAMENT_MASTER_POSTS.some(
    (post) => (post.pos.x - pos.x) ** 2 + (post.pos.z - pos.z) ** 2 <= TOURNAMENT_SHOP_RANGE ** 2,
  );
}

const ONCE_IDS = TOURNAMENT_SHOP.filter((r) => r.oncePerAccount).map((r) => r.id);

export class FishingTournamentShop {
  private readonly busy = new Set<number>();

  constructor(private readonly host: TournamentShopHost) {}

  /** What the board shows the viewer about the shop: may they buy here and now,
   *  and which once-per-account rewards they already own. */
  async viewerShop(accountId: number): Promise<{ canShop: boolean; owned: string[] }> {
    const session = this.host.parcels()?.session(accountId) ?? null;
    const pos = session ? this.host.entityPos(session.pid) : null;
    const owned = await ownedOnceRewards(this.host.query, accountId, ONCE_IDS);
    return { canShop: pos !== null && nearTournamentMaster(pos), owned };
  }

  async buy(accountId: number, rewardId: string): Promise<BuyOutcome> {
    const row = tournamentShopRow(rewardId);
    if (!row) return { ok: false, reason: 'unknown_reward' };
    const parcels = this.host.parcels();
    const session = parcels?.session(accountId) ?? null;
    if (!parcels || !session) return { ok: false, reason: 'not_in_world' };
    const pos = this.host.entityPos(session.pid);
    if (!pos || !nearTournamentMaster(pos)) return { ok: false, reason: 'not_at_master' };
    if (this.busy.has(accountId) || this.busy.size >= SHOP_MAX_IN_FLIGHT) {
      return { ok: false, reason: 'busy' };
    }
    this.busy.add(accountId);
    try {
      const result: ShopResult = await parcels.mailWrite(() =>
        parcels.database(() =>
          (this.host.persist ?? persistTournamentPurchase)(this.host.pool, {
            purchaseId: (this.host.newId ?? randomUUID)(),
            accountId,
            characterId: session.characterId,
            characterName: session.name,
            row,
          }),
        ),
      );
      if (result.status !== 'ok') {
        return {
          ok: false,
          reason: result.status === 'owned' ? 'already_owned' : 'insufficient_tokens',
        };
      }
      // Paid and durable. Booking failure is not a refund: the custody row
      // replays into the recipient's mailbox at the next boot. A rod skin mails
      // nothing (its receipt is the unlock).
      if (result.parcel && !parcels.book(result.parcel)) {
        console.error(`tournament shop: parcel ${result.parcel.custodyRef} booked at next boot`);
      }
      return { ok: true, tokens: result.tokens };
    } catch (err) {
      console.error('tournament shop purchase failed:', err);
      return { ok: false, reason: 'failed' };
    } finally {
      this.busy.delete(accountId);
    }
  }
}
