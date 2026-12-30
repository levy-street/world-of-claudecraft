// The guild material vault's two commands and its read. The store's rules
// (capacity, routing, replay) are guild_vault_store.ts; depositing has no
// command of its own, because guildBankDeposit routes into the vault.
//
// Same validation order as every guild bank op (guild_bank.ts header), and NO
// refusal path mutates anything. Taking a material out needs the
// retrieve-materials right; buying a rung spends guild gold, so it needs the
// retrieve-gold right.
//
// `src/sim`-pure: no DOM/Three imports, no clock. Draws NO rng.

import type { GuildVaultInfo } from '../world_api';
import { bagPools, bagsFullError } from './bags';
import { moveBetweenContainers, nearBanker } from './bank';
import { ITEMS } from './data';
import { formatMoney } from './format_money';
import {
  type GuildBankState,
  guildBankLevelOpen,
  guildBankMemberSlotView,
  guildBankPipeRefusal,
  requireGuildBankRight,
  resolveActor,
} from './guild_bank';
import { guildVaultCapacity, guildVaultNextRungPrice } from './guild_vault_store';
import { recordTrackedWithdrawal } from './item_tracking';
import {
  type MaterialSourceTransferSelection,
  resolveMaterialSourceTransferSelection,
} from './material_source_transfer_selection';
import type { MaterialComposition } from './material_sources';
import type { SimContext } from './sim_context';
import { cloneInvSlot, type InvSlot } from './types';

/** Take units of one vault row into the acting member's bags. Never gated on
 *  the vault being unlocked: stock that is there can always come out. */
export function guildVaultWithdraw(
  ctx: SimContext,
  rowIndex: number,
  count: number | undefined,
  pid: number,
  selection?: MaterialSourceTransferSelection,
): void {
  const r = resolveActor(ctx, pid);
  if (!r) return;
  const { meta, e: p } = r;
  if (p.dead) return;
  if (!nearBanker(ctx, p)) {
    ctx.error(meta.entityId, 'You are too far from the banker.');
    return;
  }
  if (!Number.isInteger(rowIndex) || rowIndex < 0) return;
  const book = requireGuildBankRight(ctx, meta, 'bankWithdrawMaterials');
  if (!book || rowIndex >= book.vault.length) return;
  const row = book.vault[rowIndex];
  const refusal = guildBankPipeRefusal(row, 'withdraw');
  if (refusal !== null) {
    ctx.error(meta.entityId, refusal);
    return;
  }
  let selectedSources: MaterialComposition | undefined;
  if (selection !== undefined) {
    if (selection.itemId !== row.itemId || selection.target.slotIndex !== rowIndex) return;
    const resolved = resolveMaterialSourceTransferSelection(book.vault, selection);
    if (!resolved.ok || (count ?? resolved.value.count) !== resolved.value.count) return;
    selectedSources = resolved.value.sources;
    count = resolved.value.count;
  }
  const rows = [...book.vault];
  const result = moveBetweenContainers(
    rows,
    rowIndex,
    count,
    meta.inventory,
    bagPools(meta.bags),
    selectedSources,
  );
  if (result.refusal === 'no_fit') {
    bagsFullError(ctx, meta.entityId);
    return;
  }
  if (result.refusal) return; // malformed input (cheat/desync), no player line
  book.vault = rows;
  ctx.onInventoryChangedForQuests(meta);
  const guid = row.instance?.guid;
  if (guid !== undefined) recordTrackedWithdrawal(ctx, meta, guid, 'guildBank');
  const itemName = ITEMS[row.itemId]?.name ?? row.itemId;
  ctx.notice(meta.entityId, `You withdraw ${itemName} from the guild bank.`);
}

/** Buy the next vault rung from the TREASURY at the table price. The first one
 *  unlocks the vault. The bank must be opened first, the socket rule. */
export function guildVaultBuyRung(ctx: SimContext, pid: number): void {
  const r = resolveActor(ctx, pid);
  if (!r) return;
  const { meta, e: p } = r;
  if (p.dead) return;
  if (!nearBanker(ctx, p)) {
    ctx.error(meta.entityId, 'You are too far from the banker.');
    return;
  }
  const book = requireGuildBankRight(ctx, meta, 'bankWithdrawGold');
  if (!book) return;
  // The vault rides the bank's opening: a level-1 bank takes no deposits, so
  // it gets no vault to buy either (a vault upgrade stays treasury-paid).
  if (!guildBankLevelOpen(book)) {
    ctx.error(meta.entityId, 'The guild bank opens at guild level 2.');
    return;
  }
  const price = guildVaultNextRungPrice(book);
  if (price === null) {
    ctx.error(meta.entityId, 'The guild material vault cannot be upgraded further.');
    return;
  }
  if (book.treasury < price) {
    ctx.error(meta.entityId, 'Your guild cannot afford that vault upgrade.');
    return;
  }
  const unlocking = book.vaultRungs === 0;
  book.treasury -= price;
  book.vaultRungs += 1;
  if (unlocking) {
    ctx.notice(
      meta.entityId,
      `You unlock the guild material vault for ${formatMoney(price)} from the guild treasury.`,
    );
  } else {
    ctx.notice(
      meta.entityId,
      `You upgrade the guild material vault for ${formatMoney(price)} from the guild treasury.`,
    );
  }
}

/** The LIVE book this player may look at, behind the same gate as
 *  guildBankInfoFor (alive, at a banker, stamped into a guild with a loaded
 *  book; any rank). Handed out live so the host can tell an unchanged vault by
 *  its array identity without copying it; read only, never kept. */
export function guildVaultBookFor(ctx: SimContext, pid: number): GuildBankState | null {
  const r = resolveActor(ctx, pid);
  if (!r || r.e.dead || !nearBanker(ctx, r.e) || !r.meta.guildMembership) return null;
  return ctx.guildBanks.get(r.meta.guildMembership.guildId) ?? null;
}

/** The member-facing vault view, identical for every member of the guild. */
export function guildVaultInfo(book: GuildBankState): GuildVaultInfo {
  return {
    rungs: book.vaultRungs,
    capacityPerMaterial: guildVaultCapacity(book.vaultRungs),
    nextRungPrice: guildVaultNextRungPrice(book),
    rows: book.vault.map((row) => guildBankMemberSlotView(cloneInvSlot(row))),
  };
}

/** What the server's op observer compares before and after a command: the rung
 *  count and a full-fidelity copy of the rows. */
export interface GuildVaultSnapshot {
  readonly rungs: number;
  readonly rows: readonly InvSlot[];
}

export function guildVaultSnapshot(
  ctx: Pick<SimContext, 'guildBanks'>,
  guildId: number,
): GuildVaultSnapshot | null {
  const book = ctx.guildBanks.get(guildId);
  // The row array is copy-on-write, so holding the reference is a true "before".
  return book ? { rungs: book.vaultRungs, rows: book.vault } : null;
}
