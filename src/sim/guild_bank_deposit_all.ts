// "Deposit all materials" for the guild bank: one command that sweeps every
// carried material into the guild book, vault first and then the ordinary slots,
// under the same rules as a single guildBankDeposit (guild_bank.ts).
//
// It is ONE command and not a client loop, so it costs one rate token, one
// before/after diff and one line of feedback. The server reserves ledger room
// BEFORE anything moves (server/guild_bank_wire.ts), so a sweep takes at most
// GUILD_DEPOSIT_ALL_MAX_KINDS different materials; the rest wait for a second.
//
// `src/sim`-pure: no DOM/Three imports, no clock. Draws NO rng.

import { countFit } from './bags';
import { nearBanker } from './bank';
import {
  type GuildBankState,
  guildBankLevelOpen,
  guildBankPipeRefusal,
  guildBankPools,
  requireGuildBankRight,
  resolveActor,
} from './guild_bank';
import {
  depositIntoGuildBook,
  guildBookDepositBudget,
  guildDepositBytes,
  guildVaultRoom,
} from './guild_vault_store';
import { isItemLocked } from './item_lock';
import { isMaterialItemId } from './material_ids';
import type { SimContext } from './sim_context';
import type { InvSlot } from './types';
import { vaultRowMovesWhole } from './vault_slot_ops';

/** Different materials one sweep may move. Each can write two ledger rows (one
 *  per store) and two replay entries, and all of them must fit one session's
 *  ledger outbox (BANK_LEDGER_OUTBOX_DEFAULT_SESSION_LIMITS). */
export const GUILD_DEPOSIT_ALL_MAX_KINDS = 24;

/** Whether the sweep would consider this carried stack at all. Shared with the
 *  button's enabled state, so the two cannot disagree. */
export function isGuildDepositAllSlot(slot: InvSlot): boolean {
  return (
    isMaterialItemId(slot.itemId) &&
    guildBankPipeRefusal(slot) === null &&
    !isItemLocked(slot.instance)
  );
}

/** The ledger tells stock apart by exactly these three. */
function kindOf(slot: InvSlot): string {
  return JSON.stringify([slot.itemId, slot.instance ?? null, slot.craftedRecipeId ?? null]);
}

/** How many kinds a sweep of these bags can move: the server's reservation. */
export function guildDepositAllKinds(inventory: readonly InvSlot[]): number {
  const kinds = new Set<string>();
  for (const slot of inventory) if (isGuildDepositAllSlot(slot)) kinds.add(kindOf(slot));
  return Math.min(GUILD_DEPOSIT_ALL_MAX_KINDS, kinds.size);
}

/** Units of a carried stack the two stores can take right now. A single deposit
 *  is all or nothing; the sweep takes the part that fits. */
function unitsThatFit(book: GuildBankState, slot: InvSlot): number {
  const room = Math.min(slot.count, guildVaultRoom(book, slot.itemId));
  const rest = slot.count - room;
  const { itemId, instance, craftedRecipeId, materialSources } = slot;
  const pools = guildBankPools(book);
  const fit =
    rest === 0
      ? 0
      : countFit(
          book.inventory,
          pools,
          itemId,
          rest,
          instance,
          craftedRecipeId,
          rest === slot.count ? materialSources : undefined,
        );
  const units = room + fit;
  return units < slot.count && vaultRowMovesWhole(instance) ? 0 : units;
}

export function guildBankDepositMaterials(ctx: SimContext, pid: number): void {
  const r = resolveActor(ctx, pid);
  if (!r) return;
  const { meta, e: p } = r;
  if (p.dead) return;
  if (!nearBanker(ctx, p)) {
    ctx.error(meta.entityId, 'You are too far from the banker.');
    return;
  }
  const book = requireGuildBankRight(ctx, meta, 'bankDepositMaterials');
  if (!book) return;
  if (!guildBankLevelOpen(book)) {
    ctx.error(meta.entityId, 'The guild bank opens at guild level 2.');
    return;
  }
  const kinds = new Set<string>();
  // Priced once and then spent down: measuring the whole book per stack would
  // cost a full serialization for each.
  let budget = guildBookDepositBudget(book);
  let moved = 0;
  let left = false;
  let tooLarge = false;
  // From the end, so taking a stack never shifts one still to come.
  for (let i = meta.inventory.length - 1; i >= 0; i--) {
    const slot = meta.inventory[i];
    if (!isGuildDepositAllSlot(slot)) continue;
    const kind = kindOf(slot);
    if (!kinds.has(kind) && kinds.size >= GUILD_DEPOSIT_ALL_MAX_KINDS) {
      left = true;
      continue;
    }
    const bytes = guildDepositBytes(slot);
    if (bytes > budget) {
      left = true;
      tooLarge = true;
      continue;
    }
    const wanted = slot.count;
    const units = unitsThatFit(book, slot);
    const result =
      units > 0
        ? depositIntoGuildBook(meta.inventory, i, units, book, guildBankPools(book))
        : { moved: 0 };
    if (result.moved < wanted) left = true;
    if (result.moved === 0) continue;
    kinds.add(kind);
    budget -= bytes;
    moved += result.moved;
  }
  if (moved === 0) {
    if (tooLarge) {
      ctx.error(
        meta.entityId,
        'The guild bank has reached its storage limit. Withdraw something first.',
      );
    } else if (left) ctx.error(meta.entityId, 'The guild bank is full.');
    return;
  }
  ctx.onInventoryChangedForQuests(meta);
  if (left) {
    ctx.notice(
      meta.entityId,
      `Materials deposited into the guild bank: ${moved}. Some stayed in your bags.`,
    );
  } else ctx.notice(meta.entityId, `Materials deposited into the guild bank: ${moved}.`);
}
