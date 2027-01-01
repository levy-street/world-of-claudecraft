// Which guild bank right an action needs, for the server's unsettled gate
// (server/guild_bank_op_coordinator.ts) and the client's controls. The sim's own
// op gates (guild_bank.ts, guild_bank_sockets.ts, guild_vault.ts) are the authority;
// tests/guild_bank_rights.test.ts holds every op's gate and this table together.
//
// THE RIGHT FOLLOWS THE THING, NEVER THE PLACE: a material needs the materials
// right wherever it sits, so the items right can never be used to take ore out
// of an ordinary slot; a socketed bag is an item. (Nothing is bought any more:
// the guild level sizes the bank, opens its bag sockets and grows its vault.
// The retired vault-rung op keeps its retrieve-gold mapping only so an old
// ledger row still classifies.)

import type { GuildBankRight } from './guild_bank_rights';
import { isMaterialItemId } from './material_ids';

/** The right needed to move this item in or out of the guild bank. */
export function guildBankItemRight(
  direction: 'deposit' | 'withdraw',
  itemId: string,
): GuildBankRight {
  if (isMaterialItemId(itemId)) {
    return direction === 'deposit' ? 'bankDepositMaterials' : 'bankWithdrawMaterials';
  }
  return direction === 'deposit' ? 'bankDepositItems' : 'bankWithdrawItems';
}

/** The right one op needs, or null when it cannot be told: an item op whose
 *  slot holds nothing, which the sim refuses on shape anyway. */
export function guildBankOpRight(
  op:
    | 'deposit'
    | 'withdraw'
    | 'deposit_gold'
    | 'withdraw_gold'
    | 'socket_bag'
    | 'unsocket_bag'
    | 'vault_withdraw',
  itemId?: string,
): GuildBankRight | null {
  switch (op) {
    case 'deposit_gold':
      return 'bankDepositGold';
    case 'withdraw_gold':
      return 'bankWithdrawGold';
    case 'socket_bag':
      return 'bankDepositItems';
    case 'unsocket_bag':
      return 'bankWithdrawItems';
    case 'vault_withdraw':
      return 'bankWithdrawMaterials';
    case 'deposit':
    case 'withdraw':
      return itemId === undefined ? null : guildBankItemRight(op, itemId);
  }
}
