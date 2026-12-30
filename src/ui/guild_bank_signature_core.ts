// The guild half of the bank window's repaint signature: every value the Guild
// pane draws, so a poll that finds them unchanged paints nothing. Null collapses
// it when the viewer has no guild bank here, which is itself a change worth a
// repaint. Pure; BankWindow.refreshIfChanged serializes the result.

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
  const { guildBankInfo: guild, guildVaultInfo: vault } = world;
  if (!guild) return null;
  return [
    guild.treasury,
    guild.capacity,
    // The guild level sizes the bank and opens its sockets: a roster page
    // bought while the pane is open moves these and nothing else.
    guild.level,
    guild.nextLevelSlots,
    guild.socketsUnlocked,
    guild.socketBags,
    guild.slots,
    guild.rights ?? guild.canEdit,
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
