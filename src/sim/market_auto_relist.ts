// World Market auto-relist: the pure rules behind a seller's "relist this when
// it expires unsold" choice. A pure leaf (no SimContext, no rng, no clock): the
// Market class in market.ts owns the state and the bump sites and calls these.
//
// The model, in one place:
// - A listing carries `autoRelist: true` when its seller wants it relisted.
//   Expiry then grants the SAME listing (same id, same price, same escrowed
//   goods) a fresh listing duration instead of returning it to the seller's
//   collection. There is no cap on how many times a listing relists while its
//   seller still plays: relisting stops once the seller has not been online
//   for AUTO_RELIST_INACTIVE_SECONDS, so a quit player's goods come home instead
//   of growing the book (and its whole-blob save) for the life of the realm.
// - A seller preference (keyed by the stable seller key, the character id)
//   decides whether a NEW listing starts flagged. Scope 'new' sets only that
//   preference; scope 'all' sets it AND flips every active listing the seller
//   owns, so the Sell tab's "all my listings" box means what it says.
//
// `src/sim`-pure: no DOM/Three/render-ui-game-net imports, no Math.random/Date.now.

import type { ItemDef } from './types';

/** Which of a seller's listings a marketSetAutoRelist call changes. */
export type MarketAutoRelistScope = 'new' | 'all';

/** Two weeks of sim time without the seller online: past this, an expiring
 *  flagged listing goes home instead of relisting. Sim time, so server downtime
 *  does not count against a seller. */
export const AUTO_RELIST_INACTIVE_SECONDS = 14 * 24 * 3600;

/** Whether a seller last seen at `lastSeenAt` has been away too long for their
 *  listings to keep relisting. An unknown last-seen reads as active (the caller
 *  starts the clock there), so a missing record never sends goods home early. */
export function sellerAutoRelistLapsed(lastSeenAt: number | undefined, now: number): boolean {
  return lastSeenAt !== undefined && now - lastSeenAt > AUTO_RELIST_INACTIVE_SECONDS;
}

/** One persisted last-seen row. `secondsAgo` (not an absolute time) because sim
 *  time restarts at 0 every boot, the MarketSave `secondsLeft` precedent. */
export interface AutoRelistSeenRow {
  key: string;
  secondsAgo: number;
}

/** The persisted last-seen rows, sanitized: a string key, a finite non-negative
 *  age; later duplicates of a key are dropped. */
export function sanitizeAutoRelistSeen(raw: unknown): AutoRelistSeenRow[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<string, number>();
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const { key, secondsAgo } = row as { key?: unknown; secondsAgo?: unknown };
    if (typeof key !== 'string' || key === '' || out.has(key)) continue;
    if (typeof secondsAgo !== 'number' || !Number.isFinite(secondsAgo)) continue;
    out.set(key, Math.max(0, secondsAgo));
  }
  return [...out].map(([key, secondsAgo]) => ({ key, secondsAgo }));
}

/** The wire guard: anything but the two named scopes is refused, never
 *  laundered into a default the sender did not ask for. */
export function isMarketAutoRelistScope(value: unknown): value is MarketAutoRelistScope {
  return value === 'new' || value === 'all';
}

/** The fields of a listing the relist decision reads. */
export interface AutoRelistCandidate {
  house: boolean;
  autoRelist?: true;
  price: number;
}

/** Whether an expired listing relists instead of returning to its seller. Only a
 *  flagged player listing whose item still exists and may still be listed, at a
 *  price the Merchant still brokers: a content change that made the item
 *  unlistable (or moved the price band) sends it home exactly like a plain
 *  expiry, so auto-relist can never keep an item on the market that a fresh
 *  listing could not put there. */
export function canAutoRelist(
  listing: AutoRelistCandidate,
  def: ItemDef | undefined,
  minPrice: number,
  maxPrice: number,
): boolean {
  if (listing.house || listing.autoRelist !== true) return false;
  if (!def || def.kind === 'quest' || def.noMarketList || def.soulbound) return false;
  return listing.price >= minPrice && listing.price <= maxPrice;
}

/** Set or clear the flag on every listing `owns` accepts, returning how many
 *  rows actually changed (zero means nothing a snapshot can observe moved).
 *  House stock is never touched. Conditional delete, not `autoRelist: false`:
 *  rows are persisted and diffed byte-for-byte, so an unflagged row carries no
 *  key at all. */
export function applyAutoRelist<L extends AutoRelistCandidate>(
  listings: readonly L[],
  owns: (listing: L) => boolean,
  on: boolean,
): number {
  let changed = 0;
  for (const listing of listings) {
    if (listing.house || !owns(listing)) continue;
    if (on && listing.autoRelist !== true) {
      listing.autoRelist = true;
      changed++;
    } else if (!on && listing.autoRelist === true) {
      delete listing.autoRelist;
      changed++;
    }
  }
  return changed;
}

/** The persisted seller-preference list, sanitized: strings only, deduplicated,
 *  empty keys dropped (an untrusted blob never widens the set). */
export function sanitizeAutoRelistSellers(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<string>();
  for (const key of raw) if (typeof key === 'string' && key !== '') out.add(key);
  return [...out];
}
