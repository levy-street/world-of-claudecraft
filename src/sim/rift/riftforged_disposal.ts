// Riftforged Band disposal (docs/design/riftforged-band.md "The band"):
// discarding, salvaging or disenchanting a band never destroys its gems.
// Every socketed gem returns to the owner: into the bags when the stack fits,
// otherwise onto a Ravenpost letter (RIFT_GEMS_RETURNED_LETTER), so nothing
// is ever lost. One module, called from each disposal path (items.ts
// discardItem, professions/salvage.ts, professions/enchanting.ts), so the
// three cannot disagree on what a band returns.
//
// The band is never vendor-sold (its def is noVendorSell, so sellItem refuses
// it before any disposal runs): no sale path, and no buyback row, ever holds
// a band here.
//
// Draws no rng (gems are plain stackable items, never quality-rolled).
// `src/sim`-pure: no DOM/Three or wall clock.

import { bagPools, fitsAll } from '../bags';
import { RIFT_GEMS_RETURNED_LETTER } from '../content/letters';
import { MAIL_MAX_ATTACHMENTS } from '../mail/post_office';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { InvSlot, ItemInstancePayload } from '../types';
import { isRiftGemItem, RIFTFORGED_BAND_ITEM_ID, riftforgedBandGemIds } from './riftforged_band';

/** Every gem socketed in one band copy, in socket order. Empty for any other
 *  item, a band copy with no record, or an unknown gem id (never minted). */
export function riftforgedSocketedGems(itemId: string, instance?: ItemInstancePayload): string[] {
  if (itemId !== RIFTFORGED_BAND_ITEM_ID || !instance?.riftBand) return [];
  return riftforgedBandGemIds(instance.riftBand).filter(isRiftGemItem);
}

/** The gem stacks disposing of these copies returns, one stack per gem id in
 *  first-seen order. The capacity models (salvage, disenchant) pre-fit these
 *  beside the yield so the gems land in the bags. */
export function riftforgedGemReturnStacks(
  itemId: string,
  instances: readonly (ItemInstancePayload | undefined)[],
): InvSlot[] {
  const counts = new Map<string, number>();
  for (const instance of instances) {
    for (const gem of riftforgedSocketedGems(itemId, instance)) {
      counts.set(gem, (counts.get(gem) ?? 0) + 1);
    }
  }
  return [...counts].map(([gem, count]) => ({ itemId: gem, count }));
}

export type RiftforgedDisposalCtx = Pick<SimContext, 'addItem' | 'mailAuthoredLetter'>;

/** Return every socketed gem of the disposed copies to `meta`: each stack into
 *  the bags when it fits, else onto a returned-gems letter. Call it AFTER the
 *  band left the bags and after any yield was granted. Returns the stacks it
 *  mailed (empty when everything fit or there was nothing to return). */
export function returnRiftforgedBandGems(
  ctx: RiftforgedDisposalCtx,
  meta: PlayerMeta,
  itemId: string,
  instances: readonly (ItemInstancePayload | undefined)[],
): InvSlot[] {
  if (itemId === RIFTFORGED_BAND_ITEM_ID && meta.highestBandRank && instances.length > 0) {
    meta.bandLost = true;
    meta.wireRev++;
  }
  const mailed: InvSlot[] = [];
  for (const stack of riftforgedGemReturnStacks(itemId, instances)) {
    if (fitsAll(meta.inventory, bagPools(meta.bags), [stack])) {
      ctx.addItem(stack.itemId, stack.count, meta.entityId);
    } else {
      mailed.push(stack);
    }
  }
  for (let i = 0; i < mailed.length; i += MAIL_MAX_ATTACHMENTS) {
    ctx.mailAuthoredLetter(meta, {
      ...RIFT_GEMS_RETURNED_LETTER,
      items: mailed.slice(i, i + MAIL_MAX_ATTACHMENTS),
    });
  }
  return mailed;
}
