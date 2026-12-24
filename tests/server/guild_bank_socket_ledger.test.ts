// Guild bank bag sockets: the server ledger half. Pins the socket arm of the
// before/after ledger diff (server/bank_ledger.ts diffGuildBankOp), the
// outbox's socketIndex contract (server/bank_ledger_outbox.ts), the op-log
// compaction keeping socket ops verbatim (server/guild_bank_op_log.ts), and the
// unsettled gate's socket rule (server/guild_bank_settle_gate.ts).

import { describe, expect, it } from 'vitest';
import { diffGuildBankOp } from '../../server/bank_ledger';
import { serializeBankLedgerGuildEffect } from '../../server/bank_ledger_outbox';
import { compactGuildBankOpLog } from '../../server/guild_bank_op_log';
import {
  type GuildBankOpRequest,
  guildBankUnsettledRefusal,
  unsettledGuildBook,
} from '../../server/guild_bank_settle_gate';
import { GUILD_BANK_MERGED_MAX_BYTES } from '../../server/guild_bank_state';
import { ITEMS } from '../../src/sim/data';
import {
  GUILD_BANK_BAG_SOCKETS,
  GUILD_BANK_LADDER_POSITIONS,
  GUILD_BANK_SOCKET_PRICES,
  type GuildBankOpDelta,
  type GuildBankState,
  savedGuildBankState,
} from '../../src/sim/guild_bank';
import type { GuildBankInfo } from '../../src/world_api';

const BAG = 'silkspun_satchel';

function info(overrides: Partial<GuildBankInfo> = {}): GuildBankInfo {
  return {
    treasury: 5_000_000,
    slots: [],
    capacity: 24,
    purchasedSlots: 24,
    nextExpansionPrice: 625,
    canEdit: true,
    generalCapacity: 24,
    materialsCapacity: 0,
    generalUsed: 0,
    materialsUsed: 0,
    socketsUnlocked: 0,
    socketBags: [null, null, null, null],
    nextSocketPrice: GUILD_BANK_SOCKET_PRICES[0],
    ...overrides,
  };
}

const delta = (
  op: GuildBankOpDelta['op'],
  extra: Partial<GuildBankOpDelta> = {},
): GuildBankOpDelta => ({
  op,
  itemId: null,
  count: null,
  instance: null,
  craftedRecipeId: null,
  copperDelta: 0,
  purchasedSlotsBefore: 24,
  purchasedSlotsAfter: 24,
  ...extra,
});
const socketBag = (socketIndex: number, itemId = BAG) =>
  delta('socket_bag', { itemId, count: 1, socketIndex });
const unsocketBag = (socketIndex: number, itemId = BAG) =>
  delta('unsocket_bag', { itemId, count: 1, socketIndex });

describe('diffGuildBankOp: the socket arm', () => {
  it('records an unlock as the treasury charge with the unlocked socket as its witness', () => {
    const before = info({ socketsUnlocked: 1, nextSocketPrice: GUILD_BANK_SOCKET_PRICES[1] });
    const after = info({
      socketsUnlocked: 2,
      treasury: 5_000_000 - GUILD_BANK_SOCKET_PRICES[1],
      nextSocketPrice: GUILD_BANK_SOCKET_PRICES[2],
    });
    expect(diffGuildBankOp('unlock_socket', before, after)).toEqual([
      {
        itemId: null,
        count: null,
        instance: null,
        copperDelta: -1_250_000,
        socketIndex: 1,
        purchasedSlotsBefore: 24,
        purchasedSlotsAfter: 24,
      },
    ]);
  });

  it('records a socket_bag and an unsocket_bag as one bare bag on the changed socket', () => {
    const empty = info({ socketsUnlocked: 2 });
    const filled = info({ socketsUnlocked: 2, socketBags: [null, BAG, null, null] });
    const row = {
      itemId: BAG,
      count: 1,
      instance: null,
      copperDelta: 0,
      socketIndex: 1,
      purchasedSlotsBefore: 24,
      purchasedSlotsAfter: 24,
    };
    expect(diffGuildBankOp('socket_bag', empty, filled)).toEqual([row]);
    expect(diffGuildBankOp('unsocket_bag', filled, empty)).toEqual([row]);
  });

  it('records nothing for a refusal or a shape no sim path produces', () => {
    const a = info({ socketsUnlocked: 2 });
    expect(diffGuildBankOp('unlock_socket', a, a)).toEqual([]);
    expect(diffGuildBankOp('socket_bag', a, a)).toEqual([]);
    // Two sockets changing under one command is not a socket op.
    const two = info({ socketsUnlocked: 2, socketBags: [BAG, BAG, null, null] });
    expect(diffGuildBankOp('socket_bag', a, two)).toEqual([]);
    // The direction must match the op: an emptied socket is not a socket_bag.
    const one = info({ socketsUnlocked: 2, socketBags: [BAG, null, null, null] });
    expect(diffGuildBankOp('socket_bag', one, a)).toEqual([]);
    expect(diffGuildBankOp('unsocket_bag', a, one)).toEqual([]);
  });
});

describe('the outbox socketIndex contract', () => {
  it('carries the index on a socket delta and adds no key to any other delta', () => {
    const effect = serializeBankLedgerGuildEffect({
      guildId: 9,
      deltas: [socketBag(2), delta('deposit_gold', { copperDelta: 100, purchasedSlotsBefore: 24 })],
    });
    expect(effect.deltas[0].socketIndex).toBe(2);
    expect(Object.keys(effect.deltas[1])).not.toContain('socketIndex');
  });

  it('refuses a socket delta without a valid index and a non-socket delta that carries one', () => {
    for (const socketIndex of [undefined, null, -1, 1.5]) {
      expect(() =>
        serializeBankLedgerGuildEffect({
          guildId: 9,
          deltas: [delta('socket_bag', { itemId: BAG, count: 1, socketIndex })],
        }),
      ).toThrow();
    }
    expect(() =>
      serializeBankLedgerGuildEffect({
        guildId: 9,
        deltas: [delta('deposit_gold', { copperDelta: 100, socketIndex: 0 })],
      }),
    ).toThrow(TypeError);
  });
});

describe('compactGuildBankOpLog: socket ops', () => {
  it('keeps every socket op verbatim and in order, as an ordered boundary', () => {
    const unlock = delta('unlock_socket', { copperDelta: -937_500, socketIndex: 0 });
    const log = [unlock, socketBag(0), unsocketBag(0), socketBag(0)];
    expect(compactGuildBankOpLog(log)).toEqual(log);
  });

  it('nets gold on either side of a socket op without moving the socket op', () => {
    const log = [
      delta('deposit_gold', { copperDelta: 100 }),
      delta('deposit_gold', { copperDelta: 50 }),
      socketBag(1),
      delta('withdraw_gold', { copperDelta: -30 }),
    ];
    expect(compactGuildBankOpLog(log).map((d) => [d.op, d.copperDelta])).toEqual([
      ['deposit_gold', 150],
      ['socket_bag', 0],
      ['withdraw_gold', -30],
    ]);
  });
});

describe('the unsettled gate: socket ops', () => {
  const refusal = (
    op: 'unlock_socket' | 'socket_bag' | 'unsocket_bag',
    request: GuildBankOpRequest,
    live: GuildBankInfo,
    logs: readonly (readonly GuildBankOpDelta[])[],
  ) => guildBankUnsettledRefusal(op, request, live, unsettledGuildBook(logs));
  const unlock0 = delta('unlock_socket', { copperDelta: -937_500, socketIndex: 0 });

  it('blocks any socket op while another holder has an outstanding socket op', () => {
    const live = info({ socketsUnlocked: 2, socketBags: [BAG, null, null, null] });
    const logs = [[socketBag(0)]];
    expect(refusal('socket_bag', { socket: 1 }, live, logs)).toEqual({ kind: 'sockets' });
    expect(refusal('socket_bag', {}, live, logs)).toEqual({ kind: 'sockets' });
    expect(refusal('unsocket_bag', { socket: 0 }, live, logs)).toEqual({ kind: 'sockets' });
    expect(
      refusal('unlock_socket', {}, info({ socketsUnlocked: 1, nextSocketPrice: 1_250_000 }), [
        [unlock0],
      ]),
    ).toEqual({ kind: 'sockets' });
  });

  it('holds an unlock behind another holder outstanding opening or expansion', () => {
    const opened = delta('open_bank', {
      copperDelta: -90_000,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 24,
    });
    expect(refusal('unlock_socket', {}, info(), [[opened]])).toEqual({ kind: 'ladder' });
  });

  it('passes every socket op on a settled book', () => {
    const live = info({ socketsUnlocked: 2, socketBags: [BAG, null, null, null] });
    expect(refusal('socket_bag', { socket: 1 }, live, [])).toBeNull();
    expect(refusal('unsocket_bag', { socket: 0 }, live, [])).toBeNull();
    expect(refusal('unlock_socket', {}, live, [])).toBeNull();
  });

  it('passes a request the sim refuses anyway, unjudged', () => {
    const live = info({ socketsUnlocked: 1, socketBags: [BAG, null, null, null] });
    const logs = [[socketBag(0)]];
    // No open socket, a locked target, an empty unsocket target, an unopened bank.
    expect(refusal('socket_bag', {}, live, logs)).toBeNull();
    expect(refusal('socket_bag', { socket: 2 }, live, logs)).toBeNull();
    expect(refusal('unsocket_bag', { socket: 3 }, live, logs)).toBeNull();
    expect(refusal('unlock_socket', {}, info({ purchasedSlots: 0 }), [[unlock0]])).toBeNull();
  });

  it('holds an unlock the settled treasury cannot cover while another holder deposited copper', () => {
    const live = info({ treasury: 1_000_000 });
    const deposited = [[delta('deposit_gold', { copperDelta: 500_000 })]];
    expect(refusal('unlock_socket', {}, live, deposited)).toEqual({ kind: 'copper' });
    expect(refusal('unlock_socket', {}, info({ treasury: 2_000_000 }), deposited)).toBeNull();
  });
});

describe('the merged-row size bound fits a full legitimate book', () => {
  it('a book at the ladder top with the four largest bags, every slot heavy, stays far below it', () => {
    const bags = Object.values(ITEMS)
      .filter((def) => def.kind === 'bag' && !def.soulbound && !def.noMarketList)
      .sort((a, b) => (b.bagSlots ?? 0) - (a.bagSlots ?? 0))
      .slice(0, GUILD_BANK_BAG_SOCKETS);
    const ladderTop = GUILD_BANK_LADDER_POSITIONS[GUILD_BANK_LADDER_POSITIONS.length - 1];
    const slots = ladderTop + bags.reduce((n, def) => n + (def.bagSlots ?? 0), 0);
    // Every slot carries an instance payload with a long signer and several
    // material sources: heavier than any real slot.
    const book: GuildBankState = {
      treasury: 999_999_999,
      purchasedSlots: ladderTop,
      unlockedSockets: GUILD_BANK_BAG_SOCKETS,
      socketBags: bags.map((def) => def.id),
      vault: [],
      vaultRungs: 0,
      inventory: Array.from({ length: slots }, (_, i) => ({
        itemId: `item_with_a_long_identifier_${i}`,
        count: 200,
        instance: { signer: 'A_Very_Long_Character_Name_X' },
        materialSources: Array.from({ length: 5 }, (_, k) => ({
          count: 40,
          source: { characterId: 1_000_000 + k, name: `Gatherer_Name_${k}` },
        })),
      })) as GuildBankState['inventory'],
    };
    const bytes = Buffer.byteLength(JSON.stringify(savedGuildBankState(book)), 'utf8');
    expect(slots).toBeGreaterThan(ladderTop);
    expect(bytes).toBeLessThan(GUILD_BANK_MERGED_MAX_BYTES / 2);
  });
});
