// The guild bank COMMAND DISPATCH: the wire-shape checks for the rights-gated
// book mutations (`guild_bank_deposit_gold`, `_withdraw_gold`, `_deposit`,
// `_withdraw`, `_buy_slots`), the three bag-socket commands
// (`guild_bank_unlock_socket`, `_socket_bag`, `_unsocket_bag`) and the two
// material vault commands (`guild_vault_withdraw`, `_buy_rung`) and the material sweep
// (`guild_bank_deposit_materials`), extracted from
// GameServer's message switch the way server/vault_wire.ts took the Materials
// Vault cases. The socket commands call the sim's socket module directly over
// the Sim's ctx (src/sim/guild_bank_sockets.ts), the server/bank_wire.ts
// precedent, rather than through new Sim facade delegates.
//
// Shape-only checks here (the bank_* idiom): the Sim owns every gameplay rule
// (banker proximity, the rank's bank right via the session membership stamp,
// quest-bind, treasury cap, table price, capacity). `slot` is a container
// index, `count` optional (omit = whole stack), `amount` copper. Every op runs
// through the host's runGuildBankOp (server/guild_bank_op_coordinator.ts): the
// before/after guildBankInfoFor diff is the ONE success signal, pre-reserving
// the bank_ledger rows (container='guild') and marking the book dirty. The
// later fenced save commits those rows atomically with the character and book;
// a refusal diffs empty and stages neither row nor mark.
//
// The guard token (`consume`) is drawn by the HOST before the shape check, once
// per message, malformed or not: a flooder pays for every frame it sends.

import { guildBankDepositMaterials, guildDepositAllKinds } from '../src/sim/guild_bank_deposit_all';
import {
  guildBankSocketBag,
  guildBankUnlockSocket,
  guildBankUnsocketBag,
} from '../src/sim/guild_bank_sockets';
import { guildVaultBuyRung, guildVaultWithdraw } from '../src/sim/guild_vault';
import type { MaterialSourceTransferSelection } from '../src/sim/material_source_transfer_selection';
import type { SimContext } from '../src/sim/sim_context';
import type { GuildBankLedgerOp } from './bank_ledger';
import type { GuildBankOpRequest } from './guild_bank_settle_gate';
import { readMaterialSourceTransferWire } from './material_source_transfer_wire';

export type GuildBankCommandName =
  | 'guild_bank_deposit_gold'
  | 'guild_bank_withdraw_gold'
  | 'guild_bank_deposit'
  | 'guild_bank_withdraw'
  | 'guild_bank_buy_slots'
  | 'guild_bank_unlock_socket'
  | 'guild_bank_socket_bag'
  | 'guild_bank_unsocket_bag'
  | 'guild_vault_withdraw'
  | 'guild_vault_buy_rung'
  | 'guild_bank_deposit_materials';

export const GUILD_BANK_COMMANDS: readonly GuildBankCommandName[] = [
  'guild_bank_deposit_gold',
  'guild_bank_withdraw_gold',
  'guild_bank_deposit',
  'guild_bank_withdraw',
  'guild_bank_buy_slots',
  'guild_bank_unlock_socket',
  'guild_bank_socket_bag',
  'guild_bank_unsocket_bag',
  'guild_vault_withdraw',
  'guild_vault_buy_rung',
  'guild_bank_deposit_materials',
];

/** The Sim reads and mutations the dispatch needs, by pid. */
export interface GuildBankWireSim {
  /** The socket commands run over the live context (module header). */
  readonly ctx: SimContext;
  guildBankDepositGoldFor(pid: number, amount: number): void;
  guildBankWithdrawGoldFor(pid: number, amount: number): void;
  guildBankDepositFor(
    pid: number,
    slot: number,
    count?: number,
    selection?: MaterialSourceTransferSelection,
  ): void;
  guildBankWithdrawFor(
    pid: number,
    slot: number,
    count?: number,
    selection?: MaterialSourceTransferSelection,
  ): void;
  guildBankBuySlotsFor(pid: number): void;
}

export interface GuildBankWireHost {
  readonly sim: GuildBankWireSim;
  /** GameServer.runGuildBankOp bound to the acting session. */
  readonly run: (op: GuildBankLedgerOp, mutate: () => void, request?: GuildBankOpRequest) => void;
}

export function isGuildBankCommand(cmd: string): cmd is GuildBankCommandName {
  return (GUILD_BANK_COMMANDS as readonly string[]).includes(cmd);
}

/** Dispatch one guild bank mutation frame. A malformed frame (a missing or
 *  non-numeric `amount` / `slot`) is dropped silently, exactly as the inline
 *  cases did: the honest client never sends one. */
export function dispatchGuildBankCommand(
  host: GuildBankWireHost,
  cmd: GuildBankCommandName,
  msg: Record<string, unknown>,
  pid: number,
): void {
  const { sim } = host;
  switch (cmd) {
    case 'guild_bank_deposit_gold':
      if (typeof msg.amount === 'number') {
        const amount = msg.amount;
        host.run('deposit_gold', () => sim.guildBankDepositGoldFor(pid, amount), { amount });
      }
      break;
    case 'guild_bank_withdraw_gold':
      if (typeof msg.amount === 'number') {
        const amount = msg.amount;
        host.run('withdraw_gold', () => sim.guildBankWithdrawGoldFor(pid, amount), { amount });
      }
      break;
    case 'guild_bank_deposit':
      if (typeof msg.slot === 'number') {
        const slot = msg.slot;
        const transfer = readMaterialSourceTransferWire(msg, slot);
        if (transfer === null) break;
        const { count, selection } = transfer;
        host.run('deposit', () => sim.guildBankDepositFor(pid, slot, count, selection), {
          slot,
          count,
          selection,
        });
      }
      break;
    case 'guild_bank_withdraw':
      if (typeof msg.slot === 'number') {
        const slot = msg.slot;
        const transfer = readMaterialSourceTransferWire(msg, slot);
        if (transfer === null) break;
        const { count, selection } = transfer;
        host.run('withdraw', () => sim.guildBankWithdrawFor(pid, slot, count, selection), {
          slot,
          count,
          selection,
        });
      }
      break;
    case 'guild_vault_withdraw':
      if (typeof msg.slot === 'number') {
        // `slot` is the vault ROW index, in the ordinary withdraw's wire shape.
        const slot = msg.slot;
        const transfer = readMaterialSourceTransferWire(msg, slot);
        if (transfer === null) break;
        const { count, selection } = transfer;
        host.run('vault_withdraw', () => guildVaultWithdraw(sim.ctx, slot, count, pid, selection), {
          slot,
          count,
          selection,
        });
      }
      break;
    case 'guild_bank_deposit_materials':
      host.run('deposit', () => guildBankDepositMaterials(sim.ctx, pid), {
        kinds: guildDepositAllKinds(sim.ctx.players.get(pid)?.inventory ?? []),
      });
      break;
    case 'guild_vault_buy_rung':
      host.run('buy_vault_rung', () => guildVaultBuyRung(sim.ctx, pid), {});
      break;
    case 'guild_bank_buy_slots':
      host.run('buy_slots', () => sim.guildBankBuySlotsFor(pid), {});
      break;
    case 'guild_bank_unlock_socket':
      host.run('unlock_socket', () => guildBankUnlockSocket(sim.ctx, pid), {});
      break;
    case 'guild_bank_socket_bag': {
      // The bank_socket_bag wire shape: `item` + optional integer `socket` +
      // optional integer `slot` naming the exact carried copy.
      if (typeof msg.item !== 'string') break;
      const item = msg.item;
      if (msg.socket !== undefined && !Number.isInteger(msg.socket)) break;
      if (msg.slot !== undefined && !Number.isInteger(msg.slot)) break;
      const socket = msg.socket as number | undefined;
      const slot = msg.slot as number | undefined;
      host.run('socket_bag', () => guildBankSocketBag(sim.ctx, item, socket, pid, slot), {
        socket,
      });
      break;
    }
    case 'guild_bank_unsocket_bag':
      if (Number.isInteger(msg.socket)) {
        const socket = msg.socket as number;
        host.run('unsocket_bag', () => guildBankUnsocketBag(sim.ctx, socket, pid), { socket });
      }
      break;
  }
}
