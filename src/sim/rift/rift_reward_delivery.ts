// Rift first-clear spoils that go straight to a winner (docs/design/
// riftforged-band.md "Rift rewards"): the first-clear essence and gem rolls.
// Maelis grants the Core at turn-in. Each item lands in the bags through the inventory hub
// when the whole stack fits; a stack that does not fit is booked onto a
// Ravenpost letter (RIFT_SPOILS_LETTER) instead of being lost, and the winner
// is told with one log line. The race pays once per portal, so there is no
// second turn-in to defer to: the mailbox is the only place one can wait.
//
// The same shape as world_quest_reward_mail.ts, minus the quality roll: none
// of these items is equipment, so delivery draws no rng and bag space can
// never shift a draw.
//
// `src/sim`-pure: no DOM/Three or wall clock.

import { bagPools, fitsAll } from '../bags';
import { RIFT_SPOILS_LETTER } from '../content/letters';
import { MAIL_MAX_ATTACHMENTS } from '../mail/post_office';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { InvSlot } from '../types';

/** English log line for a mailed delivery, re-localized by the client matcher
 *  (src/ui/sim_i18n.ts, sim.rift.spoilsMailed). */
export const RIFT_SPOILS_MAILED_TEXT =
  'Your bags were full, so the ravens carried your rift spoils to your mailbox.';

export interface RiftRewardItem {
  itemId: string;
  count: number;
}

export type RiftRewardDeliveryCtx = Pick<SimContext, 'addItem' | 'mailAuthoredLetter' | 'emit'>;

/** Grants each reward in order: into the bags when the whole stack fits,
 *  otherwise onto a spoils letter. Mailed stacks share letters of at most
 *  MAIL_MAX_ATTACHMENTS stacks. Returns the item ids that were mailed. */
export function deliverRiftRewards(
  ctx: RiftRewardDeliveryCtx,
  meta: PlayerMeta,
  items: readonly RiftRewardItem[],
): string[] {
  const pid = meta.entityId;
  const mailed: InvSlot[] = [];
  for (const item of items) {
    if (item.count <= 0) continue;
    const stack: InvSlot = { itemId: item.itemId, count: item.count };
    if (fitsAll(meta.inventory, bagPools(meta.bags), [stack])) {
      ctx.addItem(item.itemId, item.count, pid);
    } else {
      mailed.push(stack);
    }
  }
  if (mailed.length === 0) return [];
  for (let i = 0; i < mailed.length; i += MAIL_MAX_ATTACHMENTS) {
    ctx.mailAuthoredLetter(meta, {
      ...RIFT_SPOILS_LETTER,
      items: mailed.slice(i, i + MAIL_MAX_ATTACHMENTS),
    });
  }
  ctx.emit({ type: 'log', text: RIFT_SPOILS_MAILED_TEXT, color: '#adf', pid });
  return mailed.map((s) => s.itemId);
}
