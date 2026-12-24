// Guild bank bag sockets: the three rights-gated socket commands, the guild
// sibling of the personal bank's bank_sockets.ts. Four sockets sit as a tier
// ABOVE the slot ladder; each unlock is bought from the guild TREASURY, in
// order, cheapest first (GUILD_BANK_SOCKET_PRICES, the personal socket prices
// plus 25%), and each unlocked socket holds one bag whose slots join the
// book's two-pool budget (guild_bank.ts guildBankPools).
//
// Same validation order as every guild bank op (guild_bank.ts header):
// resolve, dead check, banker proximity, shape, policy (the bank right via
// the session stamp, then the anonymous-pipe item policy), price, affordability,
// then the atomic mutation, then the notice. NO refusal path mutates anything.
//
// Where the guild rules deliberately differ from the personal bank's:
// - The bank must be OPEN (ladder rung 0 bought) before a socket can be
//   unlocked: socket capacity on an unopened bank would sidestep the opening.
// - Socketing into an OCCUPIED socket is refused rather than swapped. A swap
//   is two moves (one bag out, one in) under one command, and the guild escrow
//   records every command as one op; keeping a socket command to exactly one
//   socket change keeps its replay a single compare-and-swap
//   (guild_bank_socket_replay.ts). Unsocket first, then socket.
// - The socketed bag rides the anonymous pipe (officer A sockets it, officer B
//   may unsocket it into their own bags), so the full pipe policy applies in
//   both directions (guild_bank.ts guildBankPipeRefusal): a bag a later
//   content update flags untradeable stays socketed (still giving its slots)
//   rather than completing a cross-character transfer.
//
// Item safety (the bank_sockets.ts covenant): nothing is destroyed by a
// capacity change. Unsocketing a bag whose removal leaves the book over budget
// is ALLOWED; every item is kept and new deposits stay blocked until space
// frees. The one refusal is carried-side: a bag that cannot fit in the acting
// officer's bags refuses cleanly. Container moves use raw addStacked, never the
// Sim addItem hub (a socket round trip is a movement, not an acquisition).
//
// `src/sim`-pure: no DOM/Three/render-ui-game-net imports, no Math.random/
// Date.now (enforced by tests/architecture.test.ts). This module draws NO rng.

import { addStacked, bagPools, bagsFullError, canAddItem } from './bags';
import { nearBanker } from './bank';
import { ITEMS } from './data';
import { formatMoney } from './format_money';
import {
  GUILD_BANK_BAG_SOCKETS,
  GUILD_BANK_SOCKET_PRICES,
  guildBankPipeRefusal,
  guildBankRungsBought,
  requireGuildBankRight,
  resolveActor,
} from './guild_bank';
import {
  consumeSelectedInventorySlot,
  newestMatchingSlot,
  selectedInventorySlot,
} from './item_copy_ref';
import type { SimContext } from './sim_context';

const inRange = (socket: number): boolean =>
  Number.isInteger(socket) && socket >= 0 && socket < GUILD_BANK_BAG_SOCKETS;

/** Buy the next guild bank bag socket from the TREASURY, at the table price
 *  for the current unlock count (never client-supplied). Refused while the
 *  bank is unopened, at the socket ceiling, and when the treasury cannot cover
 *  the price; no refusal mutates. */
export function guildBankUnlockSocket(ctx: SimContext, pid: number): void {
  const r = resolveActor(ctx, pid);
  if (!r) return;
  const { meta, e: p } = r;
  if (p.dead) return; // the market/mail town-service idiom: dead players bank nothing
  if (!nearBanker(ctx, p)) {
    ctx.error(meta.entityId, 'You are too far from the banker.');
    return;
  }
  const book = requireGuildBankRight(ctx, meta, 'bankWithdrawGold');
  if (!book) return;
  if (guildBankRungsBought(book.purchasedSlots) === 0) {
    ctx.error(meta.entityId, 'Open the guild bank before unlocking a bag socket.');
    return;
  }
  const price = GUILD_BANK_SOCKET_PRICES[book.unlockedSockets] ?? null;
  if (price === null) {
    ctx.error(meta.entityId, 'The guild bank has no more bag sockets to unlock.');
    return;
  }
  if (book.treasury < price) {
    ctx.error(meta.entityId, 'Your guild cannot afford that bag socket.');
    return;
  }
  book.treasury -= price;
  book.unlockedSockets += 1;
  ctx.notice(
    meta.entityId,
    `You unlock a guild bank bag socket for ${formatMoney(price)} from the guild treasury.`,
  );
}

/** Socket a carried bag into an unlocked, EMPTY guild bank socket (the first
 *  empty one when `socket` is omitted). `slotIndex` names the exact carried
 *  copy to consume (the equipBag named-slot idiom); an id-only call takes the
 *  newest matching copy. */
export function guildBankSocketBag(
  ctx: SimContext,
  itemId: string,
  socket: number | undefined,
  pid: number,
  slotIndex?: number,
): void {
  const r = resolveActor(ctx, pid);
  if (!r) return;
  const { meta, e: p } = r;
  if (p.dead) return; // the market/mail town-service idiom: dead players bank nothing
  if (!nearBanker(ctx, p)) {
    ctx.error(meta.entityId, 'You are too far from the banker.');
    return;
  }
  // Shape: a non-bag id is malformed input (cheat/desync), no player line.
  const def = ITEMS[itemId];
  if (def?.kind !== 'bag') return;
  if (socket !== undefined && !inRange(socket)) return;
  if (slotIndex !== undefined && (!Number.isInteger(slotIndex) || slotIndex < 0)) return;
  const book = requireGuildBankRight(ctx, meta, 'bankDepositItems');
  if (!book) return;
  let target = socket;
  if (target === undefined) {
    // First empty UNLOCKED socket; the load path never keeps a bag in a
    // locked one, so the scan is bounded by the unlock count.
    target = book.socketBags.findIndex((id, i) => i < book.unlockedSockets && id === null);
    if (target === -1) {
      ctx.error(meta.entityId, 'The guild bank has no open bag socket.');
      return;
    }
  }
  // A locked target is malformed (the UI never offers one): silent, the
  // bank_sockets.ts inRange idiom.
  if (target >= book.unlockedSockets) return;
  if (book.socketBags[target] !== null) {
    ctx.error(meta.entityId, 'That guild bank bag socket is already in use.');
    return;
  }
  // Peek BEFORE consuming (the bank_sockets.ts tri-state contract): a socket
  // stores only a bare id, so a payload-bearing copy is refused outright rather
  // than having its payload destroyed, and a corrupt zero-count row can never
  // steer the consume onto a different copy.
  const peeked =
    slotIndex !== undefined
      ? selectedInventorySlot(meta.inventory, itemId, slotIndex)
      : newestMatchingSlot(meta.inventory, itemId);
  if (!peeked || !Number.isInteger(peeked.count) || peeked.count < 1) {
    ctx.error(meta.entityId, "You don't have that item.");
    return;
  }
  const refusal = guildBankPipeRefusal(peeked);
  if (refusal !== null) {
    ctx.error(meta.entityId, refusal);
    return;
  }
  if (peeked.instance || peeked.craftedRecipeId !== undefined) {
    ctx.error(meta.entityId, 'That bag cannot be socketed while it carries a special property.');
    return;
  }
  if (slotIndex !== undefined) {
    if (consumeSelectedInventorySlot(meta.inventory, itemId, slotIndex) === null) return;
  } else {
    ctx.removeItem(itemId, 1, meta.entityId);
  }
  book.socketBags[target] = itemId;
  ctx.onInventoryChangedForQuests(meta);
  ctx.notice(meta.entityId, `You socket ${def.name} into the guild bank.`);
}

/** Return the bag in `socket` to the acting officer's bags. Refused when the
 *  bag cannot fit in the bags, and when the pipe policy refuses the bag (a
 *  later content flag); the book side is deliberately guardless (module
 *  header): a removal that leaves the book over budget is allowed. */
export function guildBankUnsocketBag(ctx: SimContext, socket: number, pid: number): void {
  const r = resolveActor(ctx, pid);
  if (!r) return;
  const { meta, e: p } = r;
  if (p.dead) return; // the market/mail town-service idiom: dead players bank nothing
  if (!nearBanker(ctx, p)) {
    ctx.error(meta.entityId, 'You are too far from the banker.');
    return;
  }
  if (!inRange(socket)) return;
  const book = requireGuildBankRight(ctx, meta, 'bankWithdrawItems');
  if (!book) return;
  const itemId = book.socketBags[socket];
  if (!itemId) return;
  const refusal = guildBankPipeRefusal({ itemId, count: 1 }, 'withdraw');
  if (refusal !== null) {
    ctx.error(meta.entityId, refusal);
    return;
  }
  if (!canAddItem(meta.inventory, bagPools(meta.bags), itemId, 1)) {
    bagsFullError(ctx, meta.entityId);
    return;
  }
  book.socketBags[socket] = null;
  addStacked(meta.inventory, itemId, 1);
  ctx.onInventoryChangedForQuests(meta);
  // def is always defined (the load path admits only real bag ids into a
  // socket and guildBankSocketBag re-checks); the ?? arm is crash-proofing.
  ctx.notice(meta.entityId, `You take ${ITEMS[itemId]?.name ?? itemId} out of the guild bank.`);
}
