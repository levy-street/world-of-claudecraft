// Master Baiter Invitational rod skins, server side: which rod skin an account
// wears, and the stamp of that choice onto its character in world (the player
// entity's `rodSkinId`, which the identity wire carries as `rsk`). Ownership is
// the shop's receipt book (a rod skin's once-per-account reward,
// fishing_tournament_shop_db.ts); the worn choice is one column on the account's
// tournament row, so it follows the account across characters and relogs.
//
// Cost: one indexed read when a character joins, and one write per change, at
// human rate. Nothing here runs per tick. One change in flight per account.

import {
  isRodSkinId,
  type RodSkinId,
  rodSkinRewardId,
} from '../src/sim/content/fishing_tournament';
import type { Entity } from '../src/sim/types';
import { ownedOnceRewards } from './fishing_tournament_shop_db';

export type RodSkinFailure = 'unknown_skin' | 'not_owned' | 'busy' | 'failed';
export type RodSkinOutcome = { ok: true } | { ok: false; reason: RodSkinFailure };

type Query = (
  text: string,
  values: unknown[],
) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;

export interface RodSkinHost {
  query: Query;
  /** The account's character in world on this realm, or null. */
  session(accountId: number): { pid: number } | null;
  /** A live entity by id, or null. */
  entity(pid: number): Entity | null;
}

/** The worn skin an account row holds, if the account still owns it. */
export async function loadWornRodSkin(query: Query, accountId: number): Promise<RodSkinId | null> {
  const { rows } = await query(
    'SELECT rod_skin FROM fishing_tournament_accounts WHERE account_id = $1',
    [accountId],
  );
  const worn = rows[0]?.rod_skin;
  if (!isRodSkinId(worn)) return null;
  const owned = await ownedOnceRewards(query, accountId, [rodSkinRewardId(worn)]);
  return owned.length > 0 ? worn : null;
}

/** Stamp a worn skin onto a live player entity (absent field = the plain rod). */
export function stampRodSkin(entity: Entity, skin: RodSkinId | null): void {
  if (skin) entity.rodSkinId = skin;
  else delete entity.rodSkinId;
}

export class FishingRodSkins {
  private readonly busy = new Set<number>();
  /** Bumped per account on every change, so a slow join read never stamps a
   *  choice older than one the player made meanwhile. Bounded by the accounts
   *  that changed a skin since boot (one small integer each). */
  private readonly generation = new Map<number, number>();

  constructor(private readonly host: RodSkinHost) {}

  /** A character entered the world: stamp the account's worn skin onto it. */
  async onJoin(accountId: number, pid: number): Promise<void> {
    const gen = this.generation.get(accountId) ?? 0;
    try {
      const worn = await loadWornRodSkin(this.host.query, accountId);
      if ((this.generation.get(accountId) ?? 0) !== gen) return;
      const entity = this.host.entity(pid);
      if (entity?.kind === 'player' && this.host.session(accountId)?.pid === pid) {
        stampRodSkin(entity, worn);
      }
    } catch (err) {
      console.error('rod skin join read failed:', err);
    }
  }

  /** Wear (skin) or take off (null) a rod skin the account owns. */
  async change(accountId: number, raw: unknown): Promise<RodSkinOutcome> {
    if (raw !== null && !isRodSkinId(raw)) return { ok: false, reason: 'unknown_skin' };
    const skin: RodSkinId | null = raw;
    if (this.busy.has(accountId)) return { ok: false, reason: 'busy' };
    this.busy.add(accountId);
    try {
      if (skin !== null) {
        const owned = await ownedOnceRewards(this.host.query, accountId, [rodSkinRewardId(skin)]);
        if (owned.length === 0) return { ok: false, reason: 'not_owned' };
      }
      const res = await this.host.query(
        'UPDATE fishing_tournament_accounts SET rod_skin = $2, updated_at = now() WHERE account_id = $1',
        [accountId, skin],
      );
      // No tournament row: the account never earned a token, so it owns no skin.
      if ((res.rowCount ?? 0) === 0) {
        return skin === null ? { ok: true } : { ok: false, reason: 'not_owned' };
      }
      this.generation.set(accountId, (this.generation.get(accountId) ?? 0) + 1);
      const session = this.host.session(accountId);
      const entity = session ? this.host.entity(session.pid) : null;
      if (entity?.kind === 'player') stampRodSkin(entity, skin);
      return { ok: true };
    } catch (err) {
      console.error('rod skin change failed:', err);
      return { ok: false, reason: 'failed' };
    } finally {
      this.busy.delete(accountId);
    }
  }
}
