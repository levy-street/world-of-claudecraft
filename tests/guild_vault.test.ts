// The guild material vault, sim half: capacity by guild level, deposit routing,
// the withdraw command on the real Sim, the load/save shape, the size limit, and
// the escrow replay pair, including the RETIRED paid rung an older process may
// have journaled (src/sim/guild_vault_store.ts, src/sim/guild_vault.ts).

import { describe, expect, it } from 'vitest';
import { BUILTIN_WORLD } from '../src/sim/data';
import {
  applyGuildBankDeltasTo,
  type GuildBankOpDelta,
  type GuildBankState,
  guildBankHoldings,
  netGuildBankOpLogForReplay,
  revertGuildBankDeltasTo,
  sanitizeGuildBankState,
  savedGuildBankState,
} from '../src/sim/guild_bank';
import type { GuildBankRight } from '../src/sim/guild_bank_rights';
import * as guildVaultModule from '../src/sim/guild_vault';
import { guildVaultBookFor, guildVaultInfo, guildVaultWithdraw } from '../src/sim/guild_vault';
import {
  GUILD_BOOK_DEPOSIT_MAX_BYTES,
  GUILD_VAULT_RUNG_PRICES,
  guildVaultCapacity,
  guildVaultRoom,
} from '../src/sim/guild_vault_store';
import type { MaterialSourceCount } from '../src/sim/material_sources';
import { Sim } from '../src/sim/sim';
import type { Entity, InvSlot, WorldContent } from '../src/sim/types';
import { DISPATCH_ONLY_COMMANDS } from '../src/world_api';

const BANKER = 'bursar_fernando';
const WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: { [BANKER]: BUILTIN_WORLD.npcs[BANKER] },
  groundObjects: [],
};
const GUILD_ID = 7;
const ORE = 'copper_ore';
const HIDE = 'spider_leg';
const FILLER = 'simple_fishing_pole';

const src = (id: number, count: number): MaterialSourceCount => ({
  source: { gatherer: { kind: 'character', id, name: `Gatherer${id}` } },
  count,
});
const ore = (count: number, sources: MaterialSourceCount[] = [src(1, count)]): InvSlot => ({
  itemId: ORE,
  count,
  materialSources: sources,
});

function bankSim(saved: object = {}, rights?: GuildBankRight[], rank = 'officer'): Sim {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false, world: WORLD });
  let banker: Entity | null = null;
  for (const e of sim.entities.values()) if (e.templateId === BANKER) banker = e;
  if (!banker) throw new Error('banker is not spawned');
  const p = sim.player;
  p.pos = { ...(banker as Entity).pos };
  p.prevPos = { ...p.pos };
  sim.rebucket(p);
  sim.setPlayerGuildMembership(sim.playerId, {
    guildId: GUILD_ID,
    rank: rank as 'officer',
    ...(rights ? { bankRights: rights } : {}),
  } as Parameters<Sim['setPlayerGuildMembership']>[1]);
  // The bank opens at guild level 2 (70 slots); a `level` key in `saved`
  // stamps another level, the session-only stamp the server makes at load.
  const { level = 2, ...rest } = saved as { level?: number };
  sim.loadGuildBank(GUILD_ID, {
    treasury: 10_000_000,
    inventory: [],
    purchasedSlots: 24,
    ...rest,
  });
  sim.setGuildBankLevel(GUILD_ID, level);
  meta(sim).inventory = [];
  sim.drainEvents();
  return sim;
}
function meta(sim: Sim) {
  const m = sim.players.get(sim.playerId);
  if (!m) throw new Error('missing meta');
  return m;
}
function book(sim: Sim): GuildBankState {
  const b = sim.guildBanks.get(GUILD_ID);
  if (!b) throw new Error('missing book');
  return b;
}
const total = (rows: readonly InvSlot[], id = ORE): number =>
  rows.filter((r) => r.itemId === id).reduce((n, r) => n + r.count, 0);
const texts = (sim: Sim): string[] =>
  sim.drainEvents().map((e) => (e as { text?: string }).text ?? '');
const shot = (sim: Sim): string =>
  JSON.stringify([meta(sim).copper, meta(sim).inventory, book(sim)]);

const base = {
  itemId: null,
  count: null,
  instance: null,
  craftedRecipeId: null,
  copperDelta: 0,
  purchasedSlotsBefore: 24,
  purchasedSlotsAfter: 24,
};
const move = (op: 'vault_deposit' | 'vault_withdraw', count: number, id = 1): GuildBankOpDelta => ({
  ...base,
  op,
  itemId: ORE,
  count,
  materialSources: [{ ...src(id, op === 'vault_deposit' ? count : -count) }],
});
const rung = (vaultRung: number): GuildBankOpDelta => ({
  ...base,
  op: 'buy_vault_rung',
  copperDelta: -GUILD_VAULT_RUNG_PRICES[vaultRung],
  vaultRung,
});

describe('vault size by guild level', () => {
  it('holds nothing at level 1, 100 of each material at level 2, and 1000 from level 11', () => {
    expect(guildVaultCapacity({ level: 1 })).toBe(0);
    expect(guildVaultCapacity({ level: 2 })).toBe(100);
    expect(guildVaultCapacity({ level: 11 })).toBe(1000);
    expect(guildVaultCapacity({ level: 12 })).toBe(1000);
    // An unstamped book reads as level 1: closed, withdraw-only.
    expect(guildVaultCapacity({})).toBe(0);
  });

  it('quotes the level size and the next level to members', () => {
    const at = (level: number) => guildVaultInfo({ ...sanitizeGuildBankState({}), level });
    expect(at(1)).toMatchObject({ capacityPerMaterial: 0, nextLevelCapacity: 100 });
    expect(at(2)).toMatchObject({ capacityPerMaterial: 100, nextLevelCapacity: 200 });
    expect(at(10)).toMatchObject({ capacityPerMaterial: 900, nextLevelCapacity: 1000 });
    expect(at(11)).toMatchObject({ capacityPerMaterial: 1000, nextLevelCapacity: null });
    expect(at(12)).toMatchObject({ capacityPerMaterial: 1000, nextLevelCapacity: null });
  });

  it('is never bought: the purchase token is only a dispatch-only tombstone', () => {
    expect(Object.keys(guildVaultModule)).not.toContain('guildVaultBuyRung');
    // The wire token stays (append-only), but no client sends it any more.
    expect(DISPATCH_ONLY_COMMANDS as readonly string[]).toContain('guild_vault_buy_rung');
    expect('guildVaultBuyRung' in new Sim({ seed: 1, playerClass: 'warrior' })).toBe(false);
  });

  it('ignores a retired rung count: only the level sizes the vault', () => {
    const sim = bankSim({ vaultRungs: 10 });
    expect(guildVaultRoom(book(sim), ORE)).toBe(100);
    meta(sim).inventory = [ore(150)];
    sim.guildBankDepositFor(sim.playerId, 0);
    expect(total(book(sim).vault)).toBe(100);
    expect(total(book(sim).inventory)).toBe(50);
  });
});

describe('deposit routing', () => {
  it('takes nothing at guild level 1, and the vault first from level 2', () => {
    const closed = bankSim({ level: 1 });
    meta(closed).inventory = [ore(10)];
    const before = shot(closed);
    closed.guildBankDepositFor(closed.playerId, 0);
    expect(shot(closed)).toBe(before);
    expect(texts(closed)).toEqual(['The guild bank opens at guild level 2.']);
    const open = bankSim();
    meta(open).inventory = [ore(10)];
    open.guildBankDepositFor(open.playerId, 0);
    expect(total(book(open).vault)).toBe(10);
    expect(book(open).inventory).toEqual([]);
  });

  it('refuses the part past the level size once the slots are full too', () => {
    const full = Array.from({ length: 70 }, () => ({ itemId: FILLER, count: 1 }));
    const sim = bankSim({ vault: [ore(100)], inventory: full });
    meta(sim).inventory = [ore(1)];
    const before = shot(sim);
    sim.guildBankDepositFor(sim.playerId, 0);
    expect(shot(sim)).toBe(before);
    // One guild level more and the same unit fits the vault.
    sim.setGuildBankLevel(GUILD_ID, 3);
    sim.guildBankDepositFor(sim.playerId, 0);
    expect(total(book(sim).vault)).toBe(101);
  });

  it('fills the vault first and sends only the excess to the ordinary slots', () => {
    const sim = bankSim({ vault: [ore(95)] });
    meta(sim).inventory = [ore(12, [src(1, 4), src(2, 8)])];
    sim.guildBankDepositFor(sim.playerId, 0);
    expect(meta(sim).inventory).toEqual([]);
    expect(total(book(sim).vault)).toBe(100);
    expect(total(book(sim).inventory)).toBe(7);
    // Every gatherer's units survive the split.
    const byGatherer = new Map<number, number>();
    for (const row of [...book(sim).vault, ...book(sim).inventory])
      for (const s of row.materialSources ?? []) {
        const id = Number(s.source.gatherer?.id);
        byGatherer.set(id, (byGatherer.get(id) ?? 0) + s.count);
      }
    expect([...byGatherer].sort()).toEqual([
      [1, 99],
      [2, 8],
    ]);
  });

  it('refuses the whole deposit when the excess does not fit the slots', () => {
    // Level 2 opens 70 ordinary slots; fill every one.
    const full = Array.from({ length: 70 }, () => ({ itemId: FILLER, count: 1 }));
    const sim = bankSim({ vault: [ore(95)], inventory: full });
    meta(sim).inventory = [ore(12)];
    const before = shot(sim);
    sim.guildBankDepositFor(sim.playerId, 0);
    expect(shot(sim)).toBe(before);
    // The part that fits the vault still goes in on its own.
    sim.guildBankDepositFor(sim.playerId, 0, 5);
    expect(total(book(sim).vault)).toBe(100);
    expect(total(meta(sim).inventory)).toBe(7);
  });

  it('limits each material separately and never takes anything else', () => {
    const sim = bankSim({ vault: [ore(100)] });
    meta(sim).inventory = [
      { itemId: HIDE, count: 5 },
      { itemId: FILLER, count: 1 },
    ];
    sim.guildBankDepositFor(sim.playerId, 0);
    sim.guildBankDepositFor(sim.playerId, 0);
    expect(total(book(sim).vault, HIDE)).toBe(5);
    expect(total(book(sim).vault, FILLER)).toBe(0);
    expect(total(book(sim).inventory, FILLER)).toBe(1);
    expect(guildVaultRoom(book(sim), FILLER)).toBe(0);
  });

  it('moves nothing out of the ordinary slots when the guild levels up', () => {
    const sim = bankSim({ level: 1, inventory: [ore(10)] });
    sim.setGuildBankLevel(GUILD_ID, 5);
    expect(total(book(sim).inventory)).toBe(10);
    expect(book(sim).vault).toEqual([]);
  });

  it('refuses a deposit past the book size limit, and still allows taking out', () => {
    const crowd = Array.from({ length: 15_000 }, (_, i) => src(i + 1, 1));
    const sim = bankSim({ level: 11, vault: [ore(crowd.length, crowd)] });
    expect(JSON.stringify(book(sim)).length).toBeGreaterThan(GUILD_BOOK_DEPOSIT_MAX_BYTES);
    meta(sim).inventory = [{ itemId: HIDE, count: 1 }];
    const before = shot(sim);
    sim.guildBankDepositFor(sim.playerId, 0);
    expect(shot(sim)).toBe(before);
    expect(texts(sim)).toEqual([
      'The guild bank has reached its storage limit. Withdraw something first.',
    ]);
    guildVaultWithdraw(sim.ctx, 0, 3, sim.playerId);
    expect(total(meta(sim).inventory)).toBe(3);
  });
});

describe('guildVaultWithdraw', () => {
  it('moves part or all of a row into the bags', () => {
    const sim = bankSim({ vault: [ore(50)] });
    guildVaultWithdraw(sim.ctx, 0, 15, sim.playerId);
    expect(total(book(sim).vault)).toBe(35);
    guildVaultWithdraw(sim.ctx, 0, undefined, sim.playerId);
    expect(book(sim).vault).toEqual([]);
    expect(total(meta(sim).inventory)).toBe(50);
  });

  it('keeps and releases stock above the level size, and withdraws at level 1', () => {
    // A book holding more than its level allows (a dev guild that bought rungs,
    // or any future retune) loses nothing: the rows load whole, room reads 0 so
    // a deposit goes to the ordinary slots, and withdrawing still works.
    const over = bankSim({ vault: [ore(250)] });
    expect(total(book(over).vault)).toBe(250);
    meta(over).inventory = [ore(5)];
    over.guildBankDepositFor(over.playerId, 0);
    expect(total(book(over).vault)).toBe(250);
    expect(total(book(over).inventory)).toBe(5);
    guildVaultWithdraw(over.ctx, 0, 200, over.playerId);
    expect(total(book(over).vault)).toBe(50);
    expect(total(meta(over).inventory)).toBe(200);
    // A closed (level 1) bank still lets its vault stock out.
    const closed = bankSim({ level: 1, vault: [ore(5)] });
    guildVaultWithdraw(closed.ctx, 0, undefined, closed.playerId);
    expect(book(closed).vault).toEqual([]);
    expect(total(meta(closed).inventory)).toBe(5);
  });

  it('refuses full bags and malformed requests without moving anything', () => {
    const sim = bankSim({ vault: [ore(50)] });
    meta(sim).inventory = Array.from({ length: 200 }, () => ({ itemId: FILLER, count: 1 }));
    const before = shot(sim);
    for (const [row, count] of [
      [0, 1],
      [0, 51],
      [0, 0],
      [0, -1],
      [0, 1.5],
      [1, 1],
      [-1, 1],
      [0.5, 1],
    ] as const)
      guildVaultWithdraw(sim.ctx, row, count, sim.playerId);
    expect(shot(sim)).toBe(before);
  });

  it('refuses a plain member, a dead one and one away from the banker', () => {
    const member = bankSim({ vault: [ore(50)] }, undefined, 'member');
    const dead = bankSim({ vault: [ore(50)] });
    dead.player.dead = true;
    const away = bankSim({ vault: [ore(50)] });
    away.player.pos.x += 200;
    for (const sim of [member, dead, away]) {
      guildVaultWithdraw(sim.ctx, 0, 1, sim.playerId);
      expect(total(book(sim).vault)).toBe(50);
      expect(meta(sim).inventory).toEqual([]);
    }
    expect(guildVaultBookFor(member.ctx, member.playerId)).not.toBeNull();
    expect(guildVaultBookFor(dead.ctx, dead.playerId)).toBeNull();
    expect(guildVaultBookFor(away.ctx, away.playerId)).toBeNull();
  });
});

describe('copy-on-write', () => {
  it('replaces the row array on every change and leaves the old one untouched', () => {
    const sim = bankSim({ vault: [ore(50)] });
    const steps: Array<() => void> = [
      () => {
        meta(sim).inventory = [ore(5)];
        sim.guildBankDepositFor(sim.playerId, 0);
      },
      () => guildVaultWithdraw(sim.ctx, 0, 5, sim.playerId),
      () => applyGuildBankDeltasTo(book(sim), [move('vault_deposit', 3)]),
      () => revertGuildBankDeltasTo(book(sim), [move('vault_deposit', 3)]),
    ];
    for (const step of steps) {
      const held = book(sim).vault;
      const text = JSON.stringify(held);
      step();
      expect(book(sim).vault).not.toBe(held);
      expect(JSON.stringify(held)).toBe(text);
    }
  });
});

describe('save and load', () => {
  it('adds no key to a book that never used the vault', () => {
    const saved = savedGuildBankState(sanitizeGuildBankState({ purchasedSlots: 24 }));
    expect(Object.keys(saved)).toEqual(['treasury', 'inventory', 'purchasedSlots']);
  });

  it('round-trips a retired rung count and the rows, and counts the rows as holdings', () => {
    const sim = bankSim({ treasury: 0, vaultRungs: 3, vault: [ore(250)] });
    const saved = savedGuildBankState(book(sim));
    expect(saved).toMatchObject({ vaultRungs: 3, vault: [{ itemId: ORE, count: 250 }] });
    // The level is a session-only stamp, never saved, so it is the one field
    // the round trip drops.
    expect(sanitizeGuildBankState(JSON.parse(JSON.stringify(saved)))).toEqual({
      ...book(sim),
      level: undefined,
    });
    expect(guildBankHoldings(sim.ctx, GUILD_ID)).toEqual({ copper: 0, items: 1 });
  });

  it('clamps a retired rung count and moves a non-material row to the ordinary slots', () => {
    const loaded = sanitizeGuildBankState({
      vaultRungs: 99,
      vault: [ore(5), { itemId: FILLER, count: 1 }],
    });
    expect(loaded.vaultRungs).toBe(10);
    expect(total(loaded.vault)).toBe(5);
    expect(total(loaded.inventory, FILLER)).toBe(1);
    expect(sanitizeGuildBankState({ vaultRungs: 'x', vault: 'x' })).toMatchObject({
      vaultRungs: 0,
      vault: [],
    });
  });

  it('shows members the level size, never the retired rung count', () => {
    const b = { ...sanitizeGuildBankState({ vaultRungs: 2, vault: [ore(5)] }), level: 4 };
    const info = guildVaultInfo(b);
    expect(info).toEqual({
      capacityPerMaterial: 300,
      nextLevelCapacity: 400,
      rows: [expect.objectContaining({ itemId: ORE, count: 5 })],
    });
  });
});

describe('escrow replay (vault moves, and the retired paid rung)', () => {
  const start = () =>
    sanitizeGuildBankState({ treasury: 1_000_000, purchasedSlots: 24, inventory: [ore(4)] });

  it('applies forward and undoes exactly', () => {
    const b = start();
    const before = JSON.stringify(b);
    const log = [rung(0), move('vault_deposit', 60), move('vault_withdraw', 20), rung(1)];
    expect(applyGuildBankDeltasTo(b, log)).toBeNull();
    expect(b).toMatchObject({ vaultRungs: 2, treasury: 550_000 });
    expect(total(b.vault)).toBe(40);
    expect(total(b.inventory)).toBe(4);
    revertGuildBankDeltasTo(b, log);
    expect(JSON.stringify(b)).toBe(before);
  });

  it('never takes slot stock, or another gatherer, for a vault withdrawal', () => {
    expect(applyGuildBankDeltasTo(start(), [move('vault_withdraw', 1)])).toMatchObject({
      kind: 'missing_items',
      op: 'vault_withdraw',
    });
    const b = start();
    applyGuildBankDeltasTo(b, [move('vault_deposit', 5, 2)]);
    expect(applyGuildBankDeltasTo(b, [move('vault_withdraw', 1, 1)])).toMatchObject({
      kind: 'missing_items',
    });
  });

  it('refuses a rung out of order, on an unopened base, or past the treasury', () => {
    expect(applyGuildBankDeltasTo(start(), [rung(1)])).toMatchObject({ kind: 'vault_conflict' });
    const closed = sanitizeGuildBankState({ treasury: 1_000_000 });
    expect(applyGuildBankDeltasTo(closed, [rung(0)])).toMatchObject({ kind: 'ladder_behind' });
    const poor = sanitizeGuildBankState({ purchasedSlots: 24 });
    expect(applyGuildBankDeltasTo(poor, [rung(0)])).toMatchObject({ kind: 'treasury_underflow' });
    for (const b of [closed, poor]) expect(b.vaultRungs).toBe(0);
  });

  it('does not undo a rung another purchase already stands on', () => {
    const b = start();
    applyGuildBankDeltasTo(b, [rung(0), rung(1)]);
    revertGuildBankDeltasTo(b, [rung(0)]);
    expect(b).toMatchObject({ vaultRungs: 2, treasury: 550_000 });
  });

  it('nets a log to the same book, keeping the two stores apart', () => {
    const slotDeposit = { ...move('vault_deposit', 6), op: 'deposit' as const };
    const log = [
      slotDeposit,
      rung(0),
      move('vault_deposit', 30),
      move('vault_withdraw', 10),
      rung(1),
    ];
    const plain = start();
    const netted = start();
    expect(applyGuildBankDeltasTo(plain, log)).toBeNull();
    expect(applyGuildBankDeltasTo(netted, netGuildBankOpLogForReplay(log))).toBeNull();
    expect(savedGuildBankState(netted)).toEqual(savedGuildBankState(plain));
  });
});
