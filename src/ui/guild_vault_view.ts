// Pure view-core for the Materials view of the guild bank pane: the guild
// material vault (IWorld guildVaultInfo) mapped to a flat render model the
// painter (guild_vault_window.ts) draws. DOM/i18n-free; money stays raw copper.
// Registered in UI_PURE_CORES; tested in tests/guild_vault_view.test.ts.
//
// What the viewer may DO comes from GuildBankInfo.rights, never from the vault
// snapshot, which is identical for every member of the guild. A row is never
// hidden: one the pipe policy refuses blocks disbanding, so it renders locked,
// and an id this bundle does not know stays withdrawable.

import { isGuildDepositAllSlot } from '../sim/guild_bank_deposit_all';
import { guildBankViewerCan } from '../sim/guild_bank_rights';
import { GUILD_BANK_OPEN_LEVEL } from '../sim/guild_level';
import { guildVaultCapacity } from '../sim/guild_vault_store';
import type { MaterialComposition } from '../sim/material_sources';
import { baseMaterialFor } from '../sim/professions/material_grades';
import type { InvSlot, ItemInstancePayload } from '../sim/types';
import { vaultRowMovesWhole } from '../sim/vault_slot_ops';
import type { GuildBankInfo, GuildVaultInfo } from '../world_api';
import { bagFineMark } from './bag_fine_mark_view';
import { bagQualityKey } from './bags_view';
import { type GuildBankItemLookup, guildBankSlotDormant } from './guild_bank_view';

export interface GuildVaultRowModel {
  /** Index into GuildVaultInfo.rows: the exact guildVaultWithdraw argument. */
  rowIndex: number;
  /** Stable across other rows coming and going; the painter's focus identity. */
  key: string;
  itemId: string;
  known: boolean;
  count: number;
  /** Units of this material over every row, what the capacity limits. */
  storedTotal: number;
  cap: number;
  atCap: boolean;
  /** The row prints its own count only when the total beside it differs. */
  showCount: boolean;
  qualityKey: string;
  fine: boolean;
  /** Refused by the pipe policy: cannot leave, and blocks disbanding. */
  dormant: boolean;
  canWithdraw: boolean;
  /** The most a chosen-quantity withdraw may take, null when not offered. */
  partialMax: number | null;
  instance?: ItemInstancePayload;
  craftedRecipeId?: string;
  materialSources?: MaterialComposition;
}

/** The next rung on offer. `affordable` reads the TREASURY and only styles:
 *  the sim refuses with its own line. */
export interface GuildVaultOffer {
  rungs: number;
  price: number;
  /** Units of each material the vault holds once this rung is bought. */
  cap: number;
  affordable: boolean;
}

export type GuildVaultViewModel =
  | { kind: 'hidden' }
  | { kind: 'locked'; unlockCap: number; offer: GuildVaultOffer | null }
  | {
      kind: 'vault';
      cap: number;
      rows: GuildVaultRowModel[];
      hasDormant: boolean;
      maxed: boolean;
      /** Null at the last rung, and for a rank that may not spend guild gold. */
      offer: GuildVaultOffer | null;
    };

/** What makes two rows the same stock. Sources are left out on purpose: a
 *  deposit changes them without changing which row this is. */
export function guildVaultRowIdentity(
  row: Pick<InvSlot, 'itemId' | 'instance' | 'craftedRecipeId'>,
): string {
  return canonical([row.itemId, row.instance ?? null, row.craftedRecipeId ?? null]);
}

/** True below the guild level that opens the bank (src/sim/guild_level.ts):
 *  the bank takes no deposits and the vault cannot be bought. An older
 *  server's snapshot without a level reads as level 1. */
function guildBankClosed(guild: GuildBankInfo): boolean {
  const level = Number.isInteger(guild.level) ? guild.level : 1;
  return level < GUILD_BANK_OPEN_LEVEL;
}

/** Hidden while the vault is not on the wire (an older server), and while the
 *  bank is CLOSED (below the opening guild level) with no vault to show: the
 *  vault cannot be bought before the bank opens. A closed bank that still has
 *  a vault (rungs or stock) shows it, withdraw-only, so nothing is stranded. */
export function buildGuildVaultView(
  guild: GuildBankInfo | null | undefined,
  vault: GuildVaultInfo | null | undefined,
  lookup: GuildBankItemLookup,
): GuildVaultViewModel {
  if (!guild || !vault) return { kind: 'hidden' };
  const closed = guildBankClosed(guild);
  if (closed && vault.rungs === 0 && vault.rows.length === 0) return { kind: 'hidden' };
  const price = vault.nextRungPrice;
  const nextCap = guildVaultCapacity(vault.rungs + 1);
  const offer =
    closed || price === null || !guildBankViewerCan(guild, 'bankWithdrawGold')
      ? null
      : { rungs: vault.rungs, price, cap: nextCap, affordable: guild.treasury >= price };
  // Stock outlives a locked vault only on a damaged book; it must stay reachable.
  if (vault.rungs === 0 && vault.rows.length === 0)
    return { kind: 'locked', unlockCap: nextCap, offer };
  const cap = vault.capacityPerMaterial;
  const totals = new Map<string, number>();
  const copies = new Map<string, number>();
  for (const row of vault.rows) {
    totals.set(row.itemId, (totals.get(row.itemId) ?? 0) + row.count);
    copies.set(row.itemId, (copies.get(row.itemId) ?? 0) + 1);
  }
  const mayWithdraw = guildBankViewerCan(guild, 'bankWithdrawMaterials');
  const ordinals = new Map<string, number>();
  const rows = vault.rows.map((row, rowIndex): GuildVaultRowModel => {
    const item = lookup(row.itemId);
    const dormant = guildBankSlotDormant(row, item);
    const storedTotal = totals.get(row.itemId) ?? row.count;
    const identity = guildVaultRowIdentity(row);
    const ordinal = ordinals.get(identity) ?? 0;
    ordinals.set(identity, ordinal + 1);
    const splittable =
      mayWithdraw && !dormant && row.count > 1 && !vaultRowMovesWhole(row.instance);
    return {
      rowIndex,
      key: `${identity}:${ordinal}`,
      itemId: row.itemId,
      known: item !== undefined,
      count: row.count,
      storedTotal,
      cap,
      atCap: storedTotal >= cap,
      showCount: (copies.get(row.itemId) ?? 0) > 1,
      qualityKey: bagQualityKey(item ?? {}),
      fine: bagFineMark(row.itemId),
      dormant,
      canWithdraw: mayWithdraw,
      partialMax: splittable ? row.count : null,
      ...(row.instance ? { instance: row.instance } : {}),
      ...(row.craftedRecipeId === undefined ? {} : { craftedRecipeId: row.craftedRecipeId }),
      ...(row.materialSources ? { materialSources: row.materialSources } : {}),
    };
  });
  // The personal vault's order: a fine grade sits right under its base grade.
  const group = (row: GuildVaultRowModel) => baseMaterialFor(row.itemId) ?? row.itemId;
  rows.sort(
    (a, b) =>
      compare(group(a), group(b)) ||
      Number(a.fine) - Number(b.fine) ||
      compare(a.itemId, b.itemId) ||
      a.rowIndex - b.rowIndex,
  );
  return {
    kind: 'vault',
    cap,
    rows,
    hasDormant: rows.some((row) => row.dormant),
    maxed: price === null,
    offer,
  };
}

/** The deposit-all button: absent for a rank that may not deposit materials and
 *  while the vault is locked, disabled when the bags hold nothing it would take.
 *  A full vault keeps it enabled: the server's line explains what stayed. */
export function guildDepositAllState(
  guild: GuildBankInfo | null | undefined,
  vault: GuildVaultInfo | null | undefined,
  inventory: readonly InvSlot[],
): 'hidden' | 'disabled' | 'ready' {
  if (!guild || !vault || vault.rungs === 0) return 'hidden';
  if (!guildBankViewerCan(guild, 'bankDepositMaterials')) return 'hidden';
  // A closed bank refuses every item deposit, so it offers none.
  if (guildBankClosed(guild)) return 'hidden';
  return inventory.some(isGuildDepositAllSlot) ? 'ready' : 'disabled';
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
    .join(',')}}`;
}
