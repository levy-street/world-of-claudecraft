// The guild bank's six rights (src/sim/guild_bank_rights.ts,
// guild_bank_op_rights.ts) driven through the real Sim: every op needs exactly
// its own right, a material needs the materials right wherever it sits, and
// nothing widens a rank that holds only part of the bank.
import { describe, expect, it } from 'vitest';
import { BUILTIN_WORLD } from '../src/sim/data';
import { guildBankItemRight, guildBankOpRight } from '../src/sim/guild_bank_op_rights';
import {
  GUILD_BANK_RIGHTS,
  type GuildBankRight,
  guildBankViewerCan,
  sanitizeGuildBankRights,
} from '../src/sim/guild_bank_rights';
import {
  guildBankSocketBag,
  guildBankUnlockSocket,
  guildBankUnsocketBag,
} from '../src/sim/guild_bank_sockets';
import { guildVaultBuyRung, guildVaultWithdraw } from '../src/sim/guild_vault';
import { isMaterialItemId } from '../src/sim/material_ids';
import { Sim } from '../src/sim/sim';

const GUILD_ID = 7;
const REFUSED = 'Your guild rank does not allow that in the guild bank.';
const MATERIAL = 'wolf_fang';
const ITEM = 'baked_bread';
const BAG = 'linen_pouch';

function simWith(bankRights: GuildBankRight[], purchasedSlots = 24): Sim {
  const sim = new Sim({
    seed: 42,
    playerClass: 'warrior',
    autoEquip: false,
    world: { ...BUILTIN_WORLD, camps: [] },
  });
  const banker = sim.entities.get(sim.bankerIds[0]);
  const player = sim.entities.get(sim.playerId);
  if (!banker || !player) throw new Error('missing banker or player');
  player.pos = { ...banker.pos };
  player.prevPos = { ...player.pos };
  sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'officer', bankRights });
  sim.loadGuildBank(GUILD_ID, {
    treasury: 50_000_000,
    inventory: [
      { itemId: MATERIAL, count: 2 },
      { itemId: ITEM, count: 2 },
    ],
    purchasedSlots,
    unlockedSockets: 2,
    socketBags: [BAG, null, null, null],
    vaultRungs: 1,
    vault: [{ itemId: MATERIAL, count: 2 }],
  });
  const meta = sim.players.get(sim.playerId);
  if (!meta) throw new Error('missing meta');
  meta.copper = 50_000_000;
  meta.inventory.length = 0;
  sim.addItem(MATERIAL, 3);
  sim.addItem(ITEM, 3);
  sim.addItem(BAG, 1);
  sim.drainEvents();
  return sim;
}

const bagIndex = (sim: Sim, itemId: string): number => {
  const index = sim.players.get(sim.playerId)?.inventory.findIndex((s) => s.itemId === itemId);
  if (index === undefined || index < 0) throw new Error(`no ${itemId} in the bags`);
  return index;
};
const fingerprint = (sim: Sim): string => {
  const meta = sim.players.get(sim.playerId);
  return JSON.stringify([sim.guildBanks.get(GUILD_ID), meta?.copper, meta?.inventory]);
};

const OPS: {
  name: string;
  op: Parameters<typeof guildBankOpRight>[0];
  itemId?: string;
  right: GuildBankRight;
  run: (sim: Sim) => void;
}[] = [
  {
    name: 'deposit gold',
    op: 'deposit_gold',
    right: 'bankDepositGold',
    run: (s) => s.guildBankDepositGoldFor(s.playerId, 10),
  },
  {
    name: 'withdraw gold',
    op: 'withdraw_gold',
    right: 'bankWithdrawGold',
    run: (s) => s.guildBankWithdrawGoldFor(s.playerId, 10),
  },
  {
    name: 'buy slots',
    op: 'buy_slots',
    right: 'bankWithdrawGold',
    run: (s) => s.guildBankBuySlotsFor(s.playerId),
  },
  {
    name: 'unlock socket',
    op: 'unlock_socket',
    right: 'bankWithdrawGold',
    run: (s) => guildBankUnlockSocket(s.ctx, s.playerId),
  },
  {
    name: 'deposit an item',
    op: 'deposit',
    itemId: ITEM,
    right: 'bankDepositItems',
    run: (s) => s.guildBankDepositFor(s.playerId, bagIndex(s, ITEM), 1),
  },
  {
    name: 'socket a bag',
    op: 'socket_bag',
    right: 'bankDepositItems',
    run: (s) => guildBankSocketBag(s.ctx, BAG, 1, s.playerId, bagIndex(s, BAG)),
  },
  {
    name: 'withdraw an item',
    op: 'withdraw',
    itemId: ITEM,
    right: 'bankWithdrawItems',
    run: (s) => s.guildBankWithdrawFor(s.playerId, 1, 1),
  },
  {
    name: 'unsocket a bag',
    op: 'unsocket_bag',
    right: 'bankWithdrawItems',
    run: (s) => guildBankUnsocketBag(s.ctx, 0, s.playerId),
  },
  {
    name: 'deposit a material',
    op: 'deposit',
    itemId: MATERIAL,
    right: 'bankDepositMaterials',
    run: (s) => s.guildBankDepositFor(s.playerId, bagIndex(s, MATERIAL), 1),
  },
  {
    name: 'withdraw a material',
    op: 'withdraw',
    itemId: MATERIAL,
    right: 'bankWithdrawMaterials',
    run: (s) => s.guildBankWithdrawFor(s.playerId, 0, 1),
  },
  {
    name: 'withdraw from the material vault',
    op: 'vault_withdraw',
    itemId: MATERIAL,
    right: 'bankWithdrawMaterials',
    run: (s) => guildVaultWithdraw(s.ctx, 0, 1, s.playerId),
  },
  {
    name: 'buy a material vault rung',
    op: 'buy_vault_rung',
    right: 'bankWithdrawGold',
    run: (s) => guildVaultBuyRung(s.ctx, s.playerId),
  },
];

describe('guild bank rights in the sim', () => {
  it('the fixtures really are a material and an ordinary item', () => {
    expect(isMaterialItemId(MATERIAL)).toBe(true);
    expect(isMaterialItemId(ITEM)).toBe(false);
    expect(isMaterialItemId(BAG)).toBe(false);
  });

  // The server's settle gate and the client's buttons read this table; the two
  // cases below hold the sim's own gates to the same answer.
  it.each(OPS)('$name is listed as needing $right', ({ op, itemId, right }) => {
    expect(guildBankOpRight(op, itemId)).toBe(right);
  });

  it.each(OPS)('$name works with $right alone', ({ right, run }) => {
    const sim = simWith([right]);
    const before = fingerprint(sim);
    run(sim);
    expect(sim.drainEvents().filter((e) => e.type === 'error')).toEqual([]);
    expect(fingerprint(sim)).not.toBe(before);
  });

  it.each(OPS)('$name is refused with every right except $right', ({ right, run }) => {
    const sim = simWith(GUILD_BANK_RIGHTS.filter((r) => r !== right));
    const before = fingerprint(sim);
    run(sim);
    expect(fingerprint(sim)).toBe(before);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'error', text: REFUSED }),
    );
  });

  it('opening an unopened bank spends guild authority too, so it needs withdraw gold', () => {
    const refused = simWith(
      GUILD_BANK_RIGHTS.filter((r) => r !== 'bankWithdrawGold'),
      0,
    );
    refused.guildBankBuySlotsFor(refused.playerId);
    expect(refused.guildBanks.get(GUILD_ID)?.purchasedSlots).toBe(0);
  });

  it('the snapshot tells the viewer exactly the rights the gates use', () => {
    const sim = simWith(['bankDepositMaterials']);
    expect(sim.guildBankInfoFor(sim.playerId)).toMatchObject({
      canEdit: true,
      rights: ['bankDepositMaterials'],
    });
    const none = simWith([]);
    expect(none.guildBankInfoFor(none.playerId)).toMatchObject({ canEdit: false, rights: [] });
  });

  it('a malformed rights list on the stamp holds nothing, never everything', () => {
    const sim = simWith([]);
    sim.setPlayerGuildMembership(sim.playerId, {
      guildId: GUILD_ID,
      rank: 'leader',
      bankRights: 'all' as unknown as GuildBankRight[],
    });
    expect(sim.guildBankInfoFor(sim.playerId)?.rights).toEqual([]);
  });
});

describe('guild bank rights (pure)', () => {
  it('keeps known rights once, in order, and fails closed on anything else', () => {
    expect(sanitizeGuildBankRights(['bankWithdrawItems', 'x', 'bankDepositGold', 4])).toEqual([
      'bankDepositGold',
      'bankWithdrawItems',
    ]);
    for (const raw of [undefined, null, 'bankDepositGold', { 0: 'bankDepositGold' }]) {
      expect(sanitizeGuildBankRights(raw)).toEqual([]);
    }
  });

  it('a snapshot without a rights list (an older server) reads canEdit', () => {
    expect(guildBankViewerCan({ canEdit: true }, 'bankWithdrawGold')).toBe(true);
    expect(guildBankViewerCan({ canEdit: false }, 'bankWithdrawGold')).toBe(false);
    expect(guildBankViewerCan({ canEdit: true, rights: [] }, 'bankWithdrawGold')).toBe(false);
    expect(guildBankViewerCan(null, 'bankWithdrawGold')).toBe(false);
  });

  it('the right follows the item, and an empty slot has none', () => {
    expect(guildBankItemRight('withdraw', MATERIAL)).toBe('bankWithdrawMaterials');
    expect(guildBankItemRight('withdraw', ITEM)).toBe('bankWithdrawItems');
    expect(guildBankOpRight('withdraw')).toBeNull();
    expect(guildBankOpRight('deposit')).toBeNull();
  });
});
