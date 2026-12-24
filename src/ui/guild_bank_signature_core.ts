// The guild half of the bank window's repaint signature: every value the Guild
// pane draws, so a poll that finds them unchanged paints nothing. Null collapses
// it when the viewer has no guild bank here, which is itself a change worth a
// repaint. Pure; BankWindow.refreshIfChanged serializes the result.

import { guildBankRungsBought } from '../sim/guild_bank';
import { guildBankViewerCan } from '../sim/guild_bank_rights';
import type { IWorld } from '../world_api';
import { guildDepositAllState } from './guild_vault_view';

/** What the signature reads off the world. */
export type GuildSignatureWorld = Pick<
  IWorld,
  'guildBankInfo' | 'guildVaultInfo' | 'copper' | 'inventory'
>;

/** `showing` is whether the Guild tab is on screen: the terms only that pane
 *  draws, and that cost something to compare, join only then. */
export function guildBankSignature(world: GuildSignatureWorld, showing: boolean): unknown {
  const { guildBankInfo: guild, guildVaultInfo: vault, copper } = world;
  if (!guild) return null;
  // The one purse read: the UNOPENED bank's first rung is paid by the clicking
  // member, so its shortfall marker joins, as a boolean, so ordinary coin churn
  // never repaints. guildBankRungsBought and not a bare zero, because the pane's
  // own unopened rule (guild_bank_view.ts) counts any value under the first rung.
  const openAffordable =
    showing &&
    guildBankRungsBought(guild.purchasedSlots) === 0 &&
    guildBankViewerCan(guild, 'bankWithdrawGold') &&
    guild.nextExpansionPrice !== null
      ? copper >= guild.nextExpansionPrice
      : null;
  return [
    guild.treasury,
    guild.capacity,
    guild.purchasedSlots,
    guild.nextExpansionPrice,
    guild.slots,
    guild.rights ?? guild.canEdit,
    openAffordable,
    // The deposit-all button's state is the one thing here the BAGS decide.
    showing ? guildDepositAllState(guild, vault, world.inventory) : null,
    // The vault: an unlock moves only rungs, limit and price, and a material
    // that lands in it moves only the rows. Content and never identity, since
    // the offline world hands out a fresh clone on every read.
    vault && [
      vault.rungs,
      vault.capacityPerMaterial,
      vault.nextRungPrice,
      showing ? vault.rows : null,
    ],
  ];
}
