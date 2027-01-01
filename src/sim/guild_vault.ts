// The guild material vault's one command and its read. The store's rules
// (capacity, routing, replay) are guild_vault_store.ts; depositing has no
// command of its own, because guildBankDeposit routes into the vault. Nothing
// buys the vault: it grows with the guild level (guild_level.ts).
//
// Same validation order as every guild bank op (guild_bank.ts header), and NO
// refusal path mutates anything. Taking a material out needs the
// retrieve-materials right.
//
// `src/sim`-pure: no DOM/Three imports, no clock. Draws NO rng.

import type { GuildVaultInfo } from '../world_api';
import { bagPools, bagsFullError } from './bags';
import { moveBetweenContainers, nearBanker } from './bank';
import { ITEMS } from './data';
import {
  type GuildBankState,
  guildBankMemberSlotView,
  guildBankPipeRefusal,
  requireGuildBankRight,
  resolveActor,
} from './guild_bank';
import { GUILD_LEVEL_MIN, guildVaultNextLevelCapacity } from './guild_level';
import { guildVaultCapacity } from './guild_vault_store';
import { recordTrackedWithdrawal } from './item_tracking';
import {
  type MaterialSourceTransferSelection,
  resolveMaterialSourceTransferSelection,
} from './material_source_transfer_selection';
import type { MaterialComposition } from './material_sources';
import type { SimContext } from './sim_context';
import { cloneInvSlot, type InvSlot } from './types';

/** Take units of one vault row into the acting member's bags. Never gated on
 *  the guild level: stock that is there can always come out. */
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
    capacityPerMaterial: guildVaultCapacity(book),
    nextLevelCapacity: guildVaultNextLevelCapacity(book.level ?? GUILD_LEVEL_MIN),
    rows: book.vault.map((row) => guildBankMemberSlotView(cloneInvSlot(row))),
  };
}

/** What the server's op observer compares before and after a command: a
 *  full-fidelity copy of the rows. */
export interface GuildVaultSnapshot {
  readonly rows: readonly InvSlot[];
}

export function guildVaultSnapshot(
  ctx: Pick<SimContext, 'guildBanks'>,
  guildId: number,
): GuildVaultSnapshot | null {
  const book = ctx.guildBanks.get(guildId);
  // The row array is copy-on-write, so holding the reference is a true "before".
  return book ? { rows: book.vault } : null;
}
