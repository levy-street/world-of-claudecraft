// Guild bank bag sockets: the sim half. Pins the socket price table against
// the personal bank (plus 25%), the three socket ops on the REAL Sim through
// the module entry points the server wire calls (src/sim/guild_bank_sockets.ts),
// the load/save shape of the socket fields, and the escrow replay pair
// (src/sim/guild_bank_socket_replay.ts) with its compare-and-swap witness.

import { describe, expect, it } from 'vitest';
import { bagCapacity } from '../src/sim/bags';
import { BANK_BAG_SOCKETS, BANK_SOCKET_PRICES } from '../src/sim/bank';
import { BUILTIN_WORLD, ITEMS } from '../src/sim/data';
import {
  applyGuildBankDeltasTo,
  GUILD_BANK_BAG_SOCKETS,
  GUILD_BANK_SOCKET_PRICES,
  type GuildBankOpDelta,
  type GuildBankState,
  guildBankCapacity,
  guildBankHoldings,
  guildBankNextSocketPrice,
  guildBankPools,
  netGuildBankOpLogForReplay,
  revertGuildBankDeltasTo,
  sanitizeGuildBankState,
  savedGuildBankState,
} from '../src/sim/guild_bank';
import {
  guildBankSocketBag,
  guildBankUnlockSocket,
  guildBankUnsocketBag,
} from '../src/sim/guild_bank_sockets';
import { Sim } from '../src/sim/sim';
import type { Entity, WorldContent } from '../src/sim/types';

const BANKERS = ['bursar_fernando', 'bursar_petra_vell', 'bursar_aldous_crane'] as const;
const WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: Object.fromEntries(BANKERS.map((id) => [id, BUILTIN_WORLD.npcs[id]])),
  groundObjects: [],
};
const GUILD_ID = 7;
// A plain tradeable bag and a soulbound one (the pipe refuses it).
const BAG = 'silkspun_satchel';
const SOULBOUND_BAG = 'rift_surveyors_satchel';

function moveToBanker(sim: Sim): void {
  let banker: Entity | null = null;
  for (const e of sim.entities.values()) {
    if (e.kind === 'npc' && e.templateId === BANKERS[0]) banker = e;
  }
  if (!banker) throw new Error('banker is not spawned');
  const p = sim.entities.get(sim.playerId);
  if (!p) throw new Error('missing player');
  p.pos = { ...banker.pos };
  p.prevPos = { ...p.pos };
  sim.rebucket(p);
}

function officerSim(
  opts: {
    rank?: 'leader' | 'officer' | 'member';
    treasury?: number;
    purchasedSlots?: number;
    unlockedSockets?: number;
    socketBags?: (string | null)[];
  } = {},
): Sim {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false, world: WORLD });
  moveToBanker(sim);
  sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: opts.rank ?? 'officer' });
  sim.loadGuildBank(GUILD_ID, {
    treasury: opts.treasury ?? 10_000_000,
    inventory: [],
    purchasedSlots: opts.purchasedSlots ?? 24,
    unlockedSockets: opts.unlockedSockets ?? 0,
    socketBags: opts.socketBags ?? [null, null, null, null],
  });
  sim.drainEvents();
  return sim;
}

const book = (sim: Sim): GuildBankState => {
  const b = sim.guildBanks.get(GUILD_ID);
  if (!b) throw new Error('missing book');
  return b;
};
const meta = (sim: Sim) => {
  const m = sim.players.get(sim.playerId);
  if (!m) throw new Error('missing meta');
  return m;
};
const errors = (sim: Sim): string[] =>
  sim
    .drainEvents()
    .filter((e) => e.type === 'error')
    .map((e) => (e as { text?: string }).text ?? '');
const carried = (sim: Sim, itemId: string): number =>
  meta(sim)
    .inventory.filter((s) => s.itemId === itemId)
    .reduce((n, s) => n + s.count, 0);
const fingerprint = (sim: Sim): string =>
  JSON.stringify({ copper: meta(sim).copper, inv: meta(sim).inventory, book: book(sim) });

describe('guild bank socket constants', () => {
  it('has as many sockets as the personal bank, each priced at the personal price plus 25%', () => {
    expect(GUILD_BANK_BAG_SOCKETS).toBe(BANK_BAG_SOCKETS);
    expect([...GUILD_BANK_SOCKET_PRICES]).toEqual([937_500, 1_250_000, 1_562_500, 1_875_000]);
    expect([...GUILD_BANK_SOCKET_PRICES]).toEqual(BANK_SOCKET_PRICES.map((p) => p * 1.25));
  });

  it('prices the next unlock by the unlock count and returns null once all are unlocked', () => {
    const b = sanitizeGuildBankState({ purchasedSlots: 24 });
    for (let n = 0; n < GUILD_BANK_BAG_SOCKETS; n++) {
      b.unlockedSockets = n;
      expect(guildBankNextSocketPrice(b)).toBe(GUILD_BANK_SOCKET_PRICES[n]);
    }
    b.unlockedSockets = GUILD_BANK_BAG_SOCKETS;
    expect(guildBankNextSocketPrice(b)).toBeNull();
  });
});

describe('guildBankUnlockSocket', () => {
  it('charges the treasury the table price, in order, and never the purse', () => {
    const sim = officerSim({ treasury: 10_000_000 });
    meta(sim).copper = 5;
    guildBankUnlockSocket(sim.ctx, sim.playerId);
    expect(book(sim).unlockedSockets).toBe(1);
    expect(book(sim).treasury).toBe(10_000_000 - 937_500);
    guildBankUnlockSocket(sim.ctx, sim.playerId);
    expect(book(sim).unlockedSockets).toBe(2);
    expect(book(sim).treasury).toBe(10_000_000 - 937_500 - 1_250_000);
    expect(meta(sim).copper).toBe(5);
  });

  it('refuses an unopened bank, a short treasury, and the ceiling without mutating', () => {
    const unopened = officerSim({ purchasedSlots: 0 });
    let before = fingerprint(unopened);
    guildBankUnlockSocket(unopened.ctx, unopened.playerId);
    expect(fingerprint(unopened)).toBe(before);
    expect(errors(unopened)).toContain('Open the guild bank before unlocking a bag socket.');

    const poor = officerSim({ treasury: 937_499 });
    before = fingerprint(poor);
    guildBankUnlockSocket(poor.ctx, poor.playerId);
    expect(fingerprint(poor)).toBe(before);
    expect(errors(poor)).toContain('Your guild cannot afford that bag socket.');

    const full = officerSim({ unlockedSockets: GUILD_BANK_BAG_SOCKETS });
    before = fingerprint(full);
    guildBankUnlockSocket(full.ctx, full.playerId);
    expect(fingerprint(full)).toBe(before);
    expect(errors(full)).toContain('The guild bank has no more bag sockets to unlock.');
  });

  it('refuses a plain member (officer-plus only)', () => {
    const sim = officerSim({ rank: 'member' });
    const before = fingerprint(sim);
    guildBankUnlockSocket(sim.ctx, sim.playerId);
    expect(fingerprint(sim)).toBe(before);
  });
});

describe('guildBankSocketBag / guildBankUnsocketBag', () => {
  it('moves a carried bag into the first open socket and grows the pools by its slots', () => {
    const sim = officerSim({ unlockedSockets: 2 });
    sim.addItem(BAG, 1);
    const general = guildBankPools(book(sim)).general;
    guildBankSocketBag(sim.ctx, BAG, undefined, sim.playerId);
    expect(book(sim).socketBags).toEqual([BAG, null, null, null]);
    expect(carried(sim, BAG)).toBe(0);
    expect(guildBankPools(book(sim)).general).toBe(general + (ITEMS[BAG].bagSlots ?? 0));
    // The ladder capacity is untouched: the bag adds a pool, not a rung.
    expect(guildBankCapacity(book(sim))).toBe(24);
  });

  it('round-trips the bag back into the bags, and a socketed bag blocks disband', () => {
    const sim = officerSim({ unlockedSockets: 1 });
    sim.addItem(BAG, 1);
    guildBankSocketBag(sim.ctx, BAG, 0, sim.playerId);
    expect(guildBankHoldings(sim.ctx, GUILD_ID)).toEqual({ copper: 10_000_000, items: 1 });
    guildBankUnsocketBag(sim.ctx, 0, sim.playerId);
    expect(book(sim).socketBags[0]).toBeNull();
    expect(carried(sim, BAG)).toBe(1);
    expect(guildBankHoldings(sim.ctx, GUILD_ID)).toEqual({ copper: 10_000_000, items: 0 });
  });

  it('refuses an occupied socket rather than swapping, and a locked socket silently', () => {
    const sim = officerSim({ unlockedSockets: 1, socketBags: [BAG, null, null, null] });
    sim.addItem(BAG, 1);
    let before = fingerprint(sim);
    guildBankSocketBag(sim.ctx, BAG, 0, sim.playerId);
    expect(fingerprint(sim)).toBe(before);
    expect(errors(sim)).toContain('That guild bank bag socket is already in use.');
    before = fingerprint(sim);
    guildBankSocketBag(sim.ctx, BAG, 1, sim.playerId); // socket 1 is locked
    expect(fingerprint(sim)).toBe(before);
    guildBankSocketBag(sim.ctx, BAG, undefined, sim.playerId); // no open socket left
    expect(fingerprint(sim)).toBe(before);
    expect(errors(sim)).toContain('The guild bank has no open bag socket.');
  });

  it('refuses a soulbound bag through the anonymous-pipe policy', () => {
    const sim = officerSim({ unlockedSockets: 1 });
    sim.addItem(SOULBOUND_BAG, 1);
    const before = fingerprint(sim);
    guildBankSocketBag(sim.ctx, SOULBOUND_BAG, 0, sim.playerId);
    expect(fingerprint(sim)).toBe(before);
    expect(errors(sim)).toContain('You cannot store soulbound items in the guild bank.');
  });

  it('refuses a non-bag id and an out-of-range socket as malformed input', () => {
    const sim = officerSim({ unlockedSockets: 4 });
    sim.addItem(BAG, 1);
    const before = fingerprint(sim);
    guildBankSocketBag(sim.ctx, 'wolf_fang', 0, sim.playerId);
    guildBankSocketBag(sim.ctx, BAG, 4, sim.playerId);
    guildBankSocketBag(sim.ctx, BAG, -1, sim.playerId);
    guildBankUnsocketBag(sim.ctx, 9, sim.playerId);
    expect(fingerprint(sim)).toBe(before);
    expect(errors(sim)).toEqual([]);
  });

  it('refuses a member, and an unsocket into full bags, without mutating', () => {
    const member = officerSim({ rank: 'member', unlockedSockets: 1 });
    member.addItem(BAG, 1);
    let before = fingerprint(member);
    guildBankSocketBag(member.ctx, BAG, 0, member.playerId);
    expect(fingerprint(member)).toBe(before);

    const full = officerSim({ unlockedSockets: 1, socketBags: [BAG, null, null, null] });
    const m = meta(full);
    // Fill every carried slot with unstackable copies so the bag cannot fit.
    for (let i = m.inventory.length; i < bagCapacity(m.bags); i++) {
      m.inventory.push({ itemId: 'worn_sword', count: 1 });
    }
    before = fingerprint(full);
    guildBankUnsocketBag(full.ctx, 0, full.playerId);
    expect(fingerprint(full)).toBe(before);
    expect(book(full).socketBags[0]).toBe(BAG);
  });
});

describe('the socket fields on load and save', () => {
  it('omits the socket fields at their defaults, so an untouched book keeps its bytes', () => {
    const saved = savedGuildBankState(sanitizeGuildBankState({ treasury: 5, purchasedSlots: 24 }));
    expect(saved).toEqual({ treasury: 5, inventory: [], purchasedSlots: 24 });
  });

  it('round-trips unlocked sockets and socketed bags', () => {
    const b = sanitizeGuildBankState({
      purchasedSlots: 24,
      unlockedSockets: 2,
      socketBags: [null, BAG, null, null],
    });
    const saved = savedGuildBankState(b);
    expect(saved.unlockedSockets).toBe(2);
    expect(saved.socketBags).toEqual([null, BAG, null, null]);
    expect(sanitizeGuildBankState(saved)).toEqual(b);
  });

  it('clamps the unlock count and moves an illegal socket entry into the inventory, never destroying it', () => {
    const b = sanitizeGuildBankState({
      purchasedSlots: 24,
      unlockedSockets: 99,
      socketBags: [BAG, 'wolf_fang', null, null],
    });
    expect(b.unlockedSockets).toBe(GUILD_BANK_BAG_SOCKETS);
    expect(b.socketBags).toEqual([BAG, null, null, null]);
    expect(b.inventory.map((s) => s.itemId)).toContain('wolf_fang');

    const locked = sanitizeGuildBankState({
      purchasedSlots: 24,
      unlockedSockets: 1,
      socketBags: [null, BAG, null, null],
    });
    expect(locked.socketBags).toEqual([null, null, null, null]);
    expect(locked.inventory).toEqual([expect.objectContaining({ itemId: BAG, count: 1 })]);
  });
});

const socketDelta = (
  op: 'unlock_socket' | 'socket_bag' | 'unsocket_bag',
  socketIndex: number,
  extra: Partial<GuildBankOpDelta> = {},
): GuildBankOpDelta => ({
  op,
  itemId: op === 'unlock_socket' ? null : BAG,
  count: op === 'unlock_socket' ? null : 1,
  instance: null,
  craftedRecipeId: null,
  copperDelta: op === 'unlock_socket' ? -GUILD_BANK_SOCKET_PRICES[socketIndex] : 0,
  purchasedSlotsBefore: 24,
  purchasedSlotsAfter: 24,
  socketIndex,
  ...extra,
});

const base = (over: Partial<GuildBankState> = {}): GuildBankState => ({
  treasury: 5_000_000,
  inventory: [],
  vault: [],
  vaultRungs: 0,
  purchasedSlots: 24,
  unlockedSockets: 0,
  socketBags: [null, null, null, null],
  ...over,
});

describe('the socket replay (forward + inverse compare-and-swap)', () => {
  it('replays an unlock only onto the base its index names, and the round trip is the identity', () => {
    const exact = base();
    expect(applyGuildBankDeltasTo(exact, [socketDelta('unlock_socket', 0)])).toBeNull();
    expect(exact.unlockedSockets).toBe(1);
    expect(exact.treasury).toBe(5_000_000 - 937_500);
    revertGuildBankDeltasTo(exact, [socketDelta('unlock_socket', 0)]);
    expect(exact).toEqual(base());

    const ahead = base({ unlockedSockets: 1 });
    expect(applyGuildBankDeltasTo(ahead, [socketDelta('unlock_socket', 0)])?.kind).toBe(
      'socket_conflict',
    );
    expect(ahead).toEqual(base({ unlockedSockets: 1 }));
  });

  it('never replays an unlock onto an unopened bank (the opening rule in durable truth)', () => {
    const unopened = base({ purchasedSlots: 0 });
    expect(applyGuildBankDeltasTo(unopened, [socketDelta('unlock_socket', 0)])?.kind).toBe(
      'ladder_behind',
    );
    expect(unopened).toEqual(base({ purchasedSlots: 0 }));
  });

  it('never grants an unlock without its treasury charge', () => {
    const poor = base({ treasury: 100 });
    expect(applyGuildBankDeltasTo(poor, [socketDelta('unlock_socket', 0)])?.kind).toBe(
      'treasury_underflow',
    );
    expect(poor).toEqual(base({ treasury: 100 }));
  });

  it('replays socket and unsocket only against the matching socket state', () => {
    const open = base({ unlockedSockets: 1 });
    expect(applyGuildBankDeltasTo(open, [socketDelta('socket_bag', 0)])).toBeNull();
    expect(open.socketBags[0]).toBe(BAG);
    // Socketing into an occupied or locked socket conflicts.
    expect(applyGuildBankDeltasTo(open, [socketDelta('socket_bag', 0)])?.kind).toBe(
      'socket_conflict',
    );
    expect(applyGuildBankDeltasTo(open, [socketDelta('socket_bag', 1)])?.kind).toBe(
      'socket_conflict',
    );
    // Unsocket needs exactly that bag there.
    expect(
      applyGuildBankDeltasTo(open, [socketDelta('unsocket_bag', 0, { itemId: 'linen_pouch' })])
        ?.kind,
    ).toBe('socket_conflict');
    expect(applyGuildBankDeltasTo(open, [socketDelta('unsocket_bag', 0)])).toBeNull();
    expect(open.socketBags[0]).toBeNull();
  });

  it('refuses a socket delta with no readable index', () => {
    const b = base({ unlockedSockets: 1 });
    expect(
      applyGuildBankDeltasTo(b, [socketDelta('socket_bag', 0, { socketIndex: undefined })])?.kind,
    ).toBe('socket_conflict');
    expect(
      applyGuildBankDeltasTo(b, [socketDelta('socket_bag', 0, { socketIndex: 7 })])?.kind,
    ).toBe('socket_conflict');
  });

  it('declines to undo an unlock while a bag sits in that socket (no stranded bag)', () => {
    const b = base({ unlockedSockets: 1, socketBags: [BAG, null, null, null] });
    revertGuildBankDeltasTo(b, [socketDelta('unlock_socket', 0)]);
    expect(b.unlockedSockets).toBe(1);
    expect(b.socketBags[0]).toBe(BAG);
    expect(b.treasury).toBe(5_000_000);
  });

  it('a mixed log reports the FIRST conflict, naming the op that hit it', () => {
    // The caller discards the partially replayed book on any deficit (the
    // applier's all-or-nothing contract), so the deficit is what matters.
    const log = [socketDelta('unlock_socket', 0), socketDelta('socket_bag', 1)];
    const deficit = applyGuildBankDeltasTo(base(), log);
    expect(deficit?.kind).toBe('socket_conflict');
    expect(deficit?.op).toBe('socket_bag');
  });

  it('netting keeps socket ops in order and lifts the unlock charge into the copper total', () => {
    const log = [
      socketDelta('unlock_socket', 0),
      socketDelta('socket_bag', 0),
      socketDelta('unsocket_bag', 0),
    ];
    const netted = netGuildBankOpLogForReplay(log);
    const ops = netted.map((d) => d.op);
    expect(ops.filter((op) => op === 'unlock_socket')).toHaveLength(1);
    // The netted log reaches the same final book as the ordered one.
    const a = base();
    const n = base();
    expect(applyGuildBankDeltasTo(a, log)).toBeNull();
    expect(applyGuildBankDeltasTo(n, netted)).toBeNull();
    expect(n).toEqual(a);
  });
});
