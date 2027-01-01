// Pure view-core for the Materials view of the guild bank pane: the guild
// material vault (IWorld guildVaultInfo) mapped to a flat render model the
// painter (guild_vault_window.ts) draws. DOM/i18n-free.
// Registered in UI_PURE_CORES; tested in tests/guild_vault_view.test.ts.
//
// What the viewer may DO comes from GuildBankInfo.rights, never from the vault
// snapshot, which is identical for every member of the guild. A row is never
// hidden: one the pipe policy refuses blocks disbanding, so it renders locked,
// and an id this bundle does not know stays withdrawable.

import { isGuildDepositAllSlot } from '../sim/guild_bank_deposit_all';
import { guildBankViewerCan } from '../sim/guild_bank_rights';
import { GUILD_BANK_OPEN_LEVEL } from '../sim/guild_level';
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

/** The vault's level line: its size comes from the guild level alone
 *  (src/sim/guild_level.ts guildVaultCapacityForLevel), never from gold. */
export interface GuildVaultLevelModel {
  level: number;
  /** False below the opening level: nothing can be deposited. */
  open: boolean;
  openLevel: number;
  /** Units of each material the vault holds at the NEXT guild level, null
   *  once a level adds none. */
  nextCap: number | null;
}

export type GuildVaultViewModel =
  | { kind: 'hidden' }
  | {
      kind: 'vault';
      /** Units of EACH material the vault holds now (0 while closed). */
      cap: number;
      level: GuildVaultLevelModel;
      rows: GuildVaultRowModel[];
      hasDormant: boolean;
    };

/** What makes two rows the same stock. Sources are left out on purpose: a
 *  deposit changes them without changing which row this is. */
export function guildVaultRowIdentity(
  row: Pick<InvSlot, 'itemId' | 'instance' | 'craftedRecipeId'>,
): string {
  return canonical([row.itemId, row.instance ?? null, row.craftedRecipeId ?? null]);
}

/** The guild level, read defensively: an older server's snapshot without a
 *  level reads as level 1. */
function guildLevelOf(guild: GuildBankInfo): number {
  return Number.isInteger(guild.level) ? guild.level : 1;
}

/** True below the guild level that opens the bank (src/sim/guild_level.ts):
 *  the bank and its vault take no deposits. */
function guildBankClosed(guild: GuildBankInfo): boolean {
  return guildLevelOf(guild) < GUILD_BANK_OPEN_LEVEL;
}

/** Hidden while the vault is not on the wire (an older server), and while the
 *  bank is CLOSED (below the opening guild level) with nothing in the vault:
 *  the vault opens with the bank. A closed bank that still holds vault stock
 *  shows it, withdraw-only, so nothing is stranded. */
export function buildGuildVaultView(
  guild: GuildBankInfo | null | undefined,
  vault: GuildVaultInfo | null | undefined,
  lookup: GuildBankItemLookup,
): GuildVaultViewModel {
  if (!guild || !vault) return { kind: 'hidden' };
  const closed = guildBankClosed(guild);
  if (closed && vault.rows.length === 0) return { kind: 'hidden' };
  const level: GuildVaultLevelModel = {
    level: guildLevelOf(guild),
    open: !closed,
    openLevel: GUILD_BANK_OPEN_LEVEL,
    nextCap: vault.nextLevelCapacity ?? null,
  };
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
    level,
    rows,
    hasDormant: rows.some((row) => row.dormant),
  };
}

/** The deposit-all button: absent for a rank that may not deposit materials and
 *  while the bank is closed, disabled when the bags hold nothing it would take.
 *  A full vault keeps it enabled: the server's line explains what stayed. */
export function guildDepositAllState(
  guild: GuildBankInfo | null | undefined,
  vault: GuildVaultInfo | null | undefined,
  inventory: readonly InvSlot[],
): 'hidden' | 'disabled' | 'ready' {
  if (!guild || !vault) return 'hidden';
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
