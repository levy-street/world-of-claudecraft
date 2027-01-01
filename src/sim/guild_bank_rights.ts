// The guild bank's six RIGHTS: who may deposit and who may retrieve, split by
// what moves (gold, items, materials). A pure leaf shared by the guild rank
// ladder (guild_ranks.ts, where each right is a grantable permission), the
// sim's membership stamp, and the client's buttons. Which right an action
// needs is guild_bank_op_rights.ts, kept apart because it reads the material
// list and this vocabulary must stay import-free.

/** Display order: deposit then retrieve, under gold, items, materials. The
 *  strings are persisted inside guild rank ladders: append only, never rename. */
export const GUILD_BANK_RIGHTS = [
  'bankDepositGold',
  'bankWithdrawGold',
  'bankDepositItems',
  'bankWithdrawItems',
  'bankDepositMaterials',
  'bankWithdrawMaterials',
] as const;

export type GuildBankRight = (typeof GUILD_BANK_RIGHTS)[number];

/** Known rights only, de-duplicated, in canonical order. Anything that is not
 *  a list reads as NO rights: a shared treasury fails closed. */
export function sanitizeGuildBankRights(raw: unknown): GuildBankRight[] {
  if (!Array.isArray(raw)) return [];
  const held = new Set<unknown>(raw);
  return GUILD_BANK_RIGHTS.filter((right) => held.has(right));
}

/** Whether a guild bank snapshot's viewer holds `right`. A snapshot from an
 *  older server carries only `canEdit`, which then meant every right. */
export function guildBankViewerCan(
  info: { readonly canEdit: boolean; readonly rights?: readonly GuildBankRight[] } | null,
  right: GuildBankRight,
): boolean {
  if (!info) return false;
  return info.rights ? info.rights.includes(right) : info.canEdit;
}
