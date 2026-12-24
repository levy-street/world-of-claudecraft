import { describe, expect, it, vi } from 'vitest';

// The socket commands call the sim's socket module directly over the Sim's
// ctx (server/guild_bank_wire.ts header), so the module is spied here.
vi.mock('../../src/sim/guild_bank_sockets', () => ({
  guildBankUnlockSocket: vi.fn(),
  guildBankSocketBag: vi.fn(),
  guildBankUnsocketBag: vi.fn(),
}));

import {
  dispatchGuildBankCommand,
  GUILD_BANK_COMMANDS,
  type GuildBankWireHost,
  isGuildBankCommand,
} from '../../server/guild_bank_wire';
import {
  guildBankSocketBag,
  guildBankUnlockSocket,
  guildBankUnsocketBag,
} from '../../src/sim/guild_bank_sockets';
import type { SimContext } from '../../src/sim/sim_context';

function makeHost() {
  const sim = {
    guildBankDepositGoldFor: vi.fn(),
    guildBankWithdrawGoldFor: vi.fn(),
    guildBankDepositFor: vi.fn(),
    guildBankWithdrawFor: vi.fn(),
    guildBankBuySlotsFor: vi.fn(),
    ctx: { tag: 'ctx' } as unknown as SimContext,
  };
  // The host runner is what the coordinator sits behind; here it just runs
  // the mutation so the sim call and the op label can both be asserted.
  const run = vi.fn((_op: string, mutate: () => void, _request?: unknown) => mutate());
  const host: GuildBankWireHost = { sim, run };
  return { host, sim, run };
}

const selection = (slotIndex: number, count = 2) => ({
  itemId: 'iron_ore',
  target: {
    slotIndex,
    pin: '0123456789abcdef0123456789abcdef',
    anchor: { ordinal: 0, count: 1 },
  },
  quantities: [{ sourceIndex: 0, count }],
});

describe('guild bank wire dispatch', () => {
  it('recognizes exactly the mutation commands, sockets included', () => {
    expect([...GUILD_BANK_COMMANDS]).toEqual([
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
    ]);
    for (const cmd of GUILD_BANK_COMMANDS) expect(isGuildBankCommand(cmd)).toBe(true);
    expect(isGuildBankCommand('guild_bank_log')).toBe(false);
    expect(isGuildBankCommand('vault_deposit')).toBe(false);
  });

  it('routes a gold deposit through the runner under the deposit_gold op', () => {
    const rig = makeHost();
    dispatchGuildBankCommand(rig.host, 'guild_bank_deposit_gold', { amount: 5000 }, 7);
    expect(rig.run).toHaveBeenCalledWith('deposit_gold', expect.any(Function), { amount: 5000 });
    expect(rig.sim.guildBankDepositGoldFor).toHaveBeenCalledWith(7, 5000);
  });

  it('routes a gold withdrawal through the runner under the withdraw_gold op', () => {
    const rig = makeHost();
    dispatchGuildBankCommand(rig.host, 'guild_bank_withdraw_gold', { amount: 250 }, 7);
    expect(rig.run).toHaveBeenCalledWith('withdraw_gold', expect.any(Function), { amount: 250 });
    expect(rig.sim.guildBankWithdrawGoldFor).toHaveBeenCalledWith(7, 250);
  });

  it('routes item deposit and withdraw with optional count and material source selection', () => {
    const rig = makeHost();
    const depositSelection = selection(3);
    const withdrawSelection = selection(4, 5);
    dispatchGuildBankCommand(
      rig.host,
      'guild_bank_deposit',
      { slot: 3, count: 2, selection: depositSelection },
      7,
    );
    dispatchGuildBankCommand(
      rig.host,
      'guild_bank_withdraw',
      { slot: 4, count: 5, selection: withdrawSelection },
      7,
    );
    expect(rig.sim.guildBankDepositFor).toHaveBeenCalledWith(7, 3, 2, depositSelection);
    expect(rig.sim.guildBankWithdrawFor).toHaveBeenCalledWith(7, 4, 5, withdrawSelection);
    expect(rig.run.mock.calls.map((c) => c[0])).toEqual(['deposit', 'withdraw']);
    expect(rig.run.mock.calls[1][2]).toEqual({
      slot: 4,
      count: 5,
      selection: withdrawSelection,
    });
  });

  it('routes buy_slots with no payload', () => {
    const rig = makeHost();
    dispatchGuildBankCommand(rig.host, 'guild_bank_buy_slots', {}, 7);
    expect(rig.run).toHaveBeenCalledWith('buy_slots', expect.any(Function), {});
    expect(rig.sim.guildBankBuySlotsFor).toHaveBeenCalledWith(7);
  });

  it('drops a malformed frame without touching the runner', () => {
    const rig = makeHost();
    dispatchGuildBankCommand(rig.host, 'guild_bank_deposit_gold', { amount: '5000' }, 7);
    dispatchGuildBankCommand(rig.host, 'guild_bank_withdraw_gold', {}, 7);
    dispatchGuildBankCommand(rig.host, 'guild_bank_deposit', { slot: 'a' }, 7);
    dispatchGuildBankCommand(rig.host, 'guild_bank_withdraw', { count: 1 }, 7);
    dispatchGuildBankCommand(
      rig.host,
      'guild_bank_deposit',
      { slot: 3, count: 2, selection: selection(4) },
      7,
    );
    expect(rig.run).not.toHaveBeenCalled();
  });

  it('dispatches the socket commands through the runner with their op labels', () => {
    const { host, sim, run } = makeHost();
    dispatchGuildBankCommand(host, 'guild_bank_unlock_socket', {}, 7);
    expect(run).toHaveBeenLastCalledWith('unlock_socket', expect.any(Function), {});
    expect(guildBankUnlockSocket).toHaveBeenLastCalledWith(sim.ctx, 7);

    dispatchGuildBankCommand(host, 'guild_bank_socket_bag', { item: 'linen_bag', slot: 3 }, 7);
    expect(run).toHaveBeenLastCalledWith('socket_bag', expect.any(Function), {
      socket: undefined,
    });
    expect(guildBankSocketBag).toHaveBeenLastCalledWith(sim.ctx, 'linen_bag', undefined, 7, 3);

    dispatchGuildBankCommand(host, 'guild_bank_socket_bag', { item: 'linen_bag', socket: 2 }, 7);
    expect(run).toHaveBeenLastCalledWith('socket_bag', expect.any(Function), { socket: 2 });
    expect(guildBankSocketBag).toHaveBeenLastCalledWith(sim.ctx, 'linen_bag', 2, 7, undefined);

    dispatchGuildBankCommand(host, 'guild_bank_unsocket_bag', { socket: 1 }, 7);
    expect(run).toHaveBeenLastCalledWith('unsocket_bag', expect.any(Function), { socket: 1 });
    expect(guildBankUnsocketBag).toHaveBeenLastCalledWith(sim.ctx, 1, 7);
  });

  it('drops malformed socket frames before the runner', () => {
    const { host, run } = makeHost();
    const bad: Record<string, unknown>[] = [
      {},
      { item: 7 },
      { item: 'linen_bag', socket: 1.5 },
      { item: 'linen_bag', socket: '1' },
      { item: 'linen_bag', slot: -0.5 },
    ];
    for (const msg of bad) dispatchGuildBankCommand(host, 'guild_bank_socket_bag', msg, 7);
    dispatchGuildBankCommand(host, 'guild_bank_unsocket_bag', {}, 7);
    dispatchGuildBankCommand(host, 'guild_bank_unsocket_bag', { socket: 'x' }, 7);
    dispatchGuildBankCommand(host, 'guild_bank_unsocket_bag', { socket: 0.5 }, 7);
    expect(run).not.toHaveBeenCalled();
  });
});
