// World Market auto-relist: the pure rules behind a seller's "relist this when
// it expires unsold" choice. A pure leaf (no SimContext, no rng, no clock): the
// Market class in market.ts owns the state and the bump sites and calls these.
//
// The model, in one place:
// - A listing carries `autoRelist: true` when its seller wants it relisted.
//   Expiry then grants the SAME listing (same id, same price, same escrowed
//   goods) a fresh listing duration instead of returning it to the seller's
//   collection. There is no cap on how many times a listing relists.
// - A seller preference (keyed by the stable seller key, the character id)
//   decides whether a NEW listing starts flagged. Scope 'new' sets only that
//   preference; scope 'all' sets it AND flips every active listing the seller
//   owns, so the Sell tab's "all my listings" box means what it says.
//
// `src/sim`-pure: no DOM/Three/render-ui-game-net imports, no Math.random/Date.now.

import type { ItemDef } from './types';

/** Which of a seller's listings a marketSetAutoRelist call changes. */
export type MarketAutoRelistScope = 'new' | 'all';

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
