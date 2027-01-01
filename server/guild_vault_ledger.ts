// The vault half of a guild bank op's outcome diff, beside diffGuildBankOp
// (server/bank_ledger.ts), which reads only the treasury, slots and sockets.
// Vault stock is a separate store, so its movement is recorded under its own op
// names and never netted against a slot movement of the same material. The
// vault grows with the guild level, so no op buys it: the RETIRED
// buy_vault_rung op records nothing here.
//
// Pure: it compares two snapshots (src/sim/guild_vault.ts guildVaultSnapshot).

import type { GuildVaultSnapshot } from '../src/sim/guild_vault';
import type { GuildBankInfo } from '../src/world_api';
import { type BankOpDelta, type GuildBankLedgerOp, guildMaterialDeltas } from './bank_ledger';
import { guildBookMaterialMovements } from './guild_bank_source_journal';

type BookSide = Pick<GuildBankInfo, 'treasury' | 'purchasedSlots'>;

/** What one op did to the vault. Empty when it did not touch it. */
export function diffGuildVault(
  op: GuildBankLedgerOp,
  before: BookSide | null,
  after: BookSide | null,
  vaultBefore: GuildVaultSnapshot | null,
  vaultAfter: GuildVaultSnapshot | null,
): BankOpDelta[] {
  if (!before || !after || !vaultBefore || !vaultAfter) return [];
  if (op !== 'deposit' && op !== 'vault_withdraw') return [];
  // Copy-on-write rows: the same array means the vault did not move.
  if (vaultBefore.rows === vaultAfter.rows) return [];
  const movements = guildBookMaterialMovements([...vaultBefore.rows], [...vaultAfter.rows]);
  const slotOp = op === 'deposit' ? 'deposit' : 'withdraw';
  const vaultOp = op === 'deposit' ? 'vault_deposit' : 'vault_withdraw';
  return guildMaterialDeltas(slotOp, movements, before, after).map((delta) => ({
    ...delta,
    op: vaultOp,
  }));
}
