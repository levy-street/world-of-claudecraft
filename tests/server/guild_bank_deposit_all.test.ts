// "Deposit all materials" (src/sim/guild_bank_deposit_all.ts), driven through
// the real server dispatch and op coordinator over the real Sim: what it takes,
// what it leaves, and that its ledger rows and replay match what moved.

import { describe, expect, it, vi } from 'vitest';
import {
  type BankLedgerAdmissionHandle,
  bankLedgerSyncMinimumEncodedBytes,
} from '../../server/bank_ledger_admission';
import { BANK_LEDGER_OUTBOX_DEFAULT_SESSION_LIMITS } from '../../server/bank_ledger_outbox';
import { type GuildBankOpHostPort, runGuildBankOp } from '../../server/guild_bank_op_coordinator';
import { SETTLED_BOOK } from '../../server/guild_bank_settle_gate';
import { dispatchGuildBankCommand } from '../../server/guild_bank_wire';
import { BUILTIN_WORLD, ITEMS } from '../../src/sim/data';
import {
  applyGuildBankDeltasTo,
  type GuildBankOpDelta,
  sanitizeGuildBankState,
  savedGuildBankState,
} from '../../src/sim/guild_bank';
import {
  GUILD_DEPOSIT_ALL_MAX_KINDS,
  guildDepositAllKinds,
  isGuildDepositAllSlot,
} from '../../src/sim/guild_bank_deposit_all';
import type { GuildBankRight } from '../../src/sim/guild_bank_rights';
import { materialItemIds } from '../../src/sim/material_ids';
import { Sim } from '../../src/sim/sim';
import type { Entity, InvSlot, WorldContent } from '../../src/sim/types';
import { localizeSimText } from '../../src/ui/sim_i18n';

const BANKER = 'bursar_fernando';
const WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: { [BANKER]: BUILTIN_WORLD.npcs[BANKER] },
  groundObjects: [],
};
const GUILD_ID = 7;
const ORE = 'copper_ore';
const HERB = 'goldleaf_herb';
const POLE = 'simple_fishing_pole';
const ore = (count: number, id = 1): InvSlot => ({
  itemId: ORE,
  count,
  materialSources: [
    { source: { gatherer: { kind: 'character', id, name: `Gatherer${id}` } }, count },
  ],
});

function rig(saved: object, inventory: InvSlot[], bankRights?: GuildBankRight[]) {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false, world: WORLD });
  const banker = [...sim.entities.values()].find((e) => e.templateId === BANKER) as Entity;
  sim.player.pos = { ...banker.pos };
  sim.player.prevPos = { ...banker.pos };
  sim.rebucket(sim.player);
  sim.setPlayerGuildMembership(sim.playerId, {
    guildId: GUILD_ID,
    rank: 'officer',
    ...(bankRights ? { bankRights } : {}),
  });
  // The bank opens at guild level 2 (70 slots); a `level` key in `saved`
  // stamps another level, the session-only stamp the server makes at load.
  const { level = 2, ...rest } = saved as { level?: number };
  const start = { treasury: 0, inventory: [], purchasedSlots: 24, ...rest };
  sim.loadGuildBank(GUILD_ID, start);
  sim.setGuildBankLevel(GUILD_ID, level);
  const meta = sim.meta(sim.playerId);
  if (!meta) throw new Error('missing meta');
  meta.inventory = inventory;
  sim.drainEvents();
  const commit = vi.fn<BankLedgerAdmissionHandle['commit']>(() => true);
  const tryReserve = vi.fn(() => ({ commit, cancel: () => true, failAfterMutation: vi.fn() }));
  const incident = vi.fn();
  const port = {
    sim,
    guildBankDeleteInFlight: () => false,
    sendPlayerNotice: vi.fn(),
    bankLedgerNeedsSave: () => false,
    scheduleBankLedgerHighWaterSave: vi.fn(),
    markGuildBankDirty: vi.fn(),
    unsettledGuildBook: () => SETTLED_BOOK,
    flushUnsettledGuildBook: vi.fn(),
    recordGuildBankIncident: incident,
    logError: vi.fn(),
    notifyGuildGoldMovement: vi.fn(),
  } satisfies GuildBankOpHostPort;
  const session = {
    characterId: 7,
    accountId: 19,
    bankLedgerJournal: { admission: { tryReserve } },
    unflushedGuildBankOps: new Map<number, GuildBankOpDelta[]>(),
  };
  const send = () =>
    dispatchGuildBankCommand(
      {
        sim,
        run: (op, mutate, request) =>
          runGuildBankOp(port, session, { pid: sim.playerId }, op, mutate, request),
      },
      'guild_bank_deposit_materials',
      {},
      sim.playerId,
    );
  const book = () => {
    const live = sim.guildBanks.get(GUILD_ID);
    if (!live) throw new Error('missing book');
    return live;
  };
  const texts = () => sim.drainEvents().map((e) => (e as { text?: string }).text ?? '');
  const log = () => session.unflushedGuildBankOps.get(GUILD_ID) ?? [];
  const rows = () => commit.mock.calls.flatMap((c) => c[0]);
  return { sim, meta, send, book, texts, log, rows, start, tryReserve, incident };
}
const units = (rows: readonly InvSlot[], id: string) =>
  rows.filter((r) => r.itemId === id).reduce((n, r) => n + r.count, 0);

describe('guild deposit-all', () => {
  it('sweeps every material, fills the vault first, and leaves everything else', () => {
    const r = rig({ vault: [ore(90)] }, [
      { itemId: POLE, count: 1 },
      ore(20, 1),
      { itemId: HERB, count: 7 },
      ore(5, 2),
    ]);
    r.send();
    expect(r.meta.inventory).toEqual([{ itemId: POLE, count: 1 }]);
    expect([units(r.book().vault, ORE), units(r.book().inventory, ORE)]).toEqual([100, 15]);
    expect(units(r.book().vault, HERB)).toBe(7);
    expect(r.texts()).toContain('Materials deposited into the guild bank: 32.');
  });

  it('refuses the whole sweep at guild level 1 with the closed-bank line', () => {
    const r = rig({ level: 1 }, [ore(20)]);
    r.send();
    expect(units(r.meta.inventory, ORE)).toBe(20);
    expect(r.book().vault).toEqual([]);
    expect(r.book().inventory).toEqual([]);
    expect(r.rows()).toEqual([]);
    expect(r.log()).toEqual([]);
    expect(r.texts()).toContain('The guild bank opens at guild level 2.');
  });

  it('fills the vault first at guild level 2, then the ordinary slots past its level size', () => {
    const r = rig({}, [ore(20)]);
    r.send();
    expect(units(r.book().vault, ORE)).toBe(20);
    expect(r.book().inventory).toEqual([]);
    // Level 2 holds 100 of each material: a full vault sends the rest to the slots.
    const full = rig({ vault: [ore(100)] }, [ore(20)]);
    full.send();
    expect(units(full.book().vault, ORE)).toBe(100);
    expect(units(full.book().inventory, ORE)).toBe(20);
  });

  it('writes balanced ledger rows and replays onto the durable book exactly', () => {
    const r = rig({ vault: [ore(90)] }, [ore(20, 1), { itemId: HERB, count: 7 }, ore(5, 2)]);
    r.send();
    expect(r.incident).not.toHaveBeenCalled();
    const net = (id: string) =>
      r
        .rows()
        .filter((x) => x.itemId === id)
        .reduce((n, x) => [n[0] + (x.count ?? 0), n[1] + (x.counterpartyCount ?? 0)], [0, 0]);
    expect(net(ORE)).toEqual([25, -25]);
    expect(net(HERB)).toEqual([7, -7]);
    const durable = sanitizeGuildBankState(r.start);
    expect(applyGuildBankDeltasTo(durable, r.log())).toBeNull();
    expect(savedGuildBankState(durable)).toEqual(savedGuildBankState(r.book()));
  });

  it('takes the part of a stack that fits and says some stayed', () => {
    // Level 2 opens 70 ordinary slots; fill every one.
    const filler = Array.from({ length: 70 }, () => ({ itemId: POLE, count: 1 }));
    const r = rig({ inventory: filler, vault: [ore(90)] }, [ore(20)]);
    r.send();
    expect(units(r.meta.inventory, ORE)).toBe(10);
    expect(units(r.book().vault, ORE)).toBe(100);
    expect(r.texts()).toContain(
      'Materials deposited into the guild bank: 10. Some stayed in your bags.',
    );
  });

  it('says the bank is full when nothing fits, and moves nothing', () => {
    const filler = Array.from({ length: 70 }, () => ({ itemId: POLE, count: 1 }));
    const r = rig({ inventory: filler, vault: [ore(100)] }, [ore(20)]);
    const before = JSON.stringify([r.meta.inventory, r.book()]);
    r.send();
    expect(JSON.stringify([r.meta.inventory, r.book()])).toBe(before);
    expect(r.texts()).toContain('The guild bank is full.');
    expect(r.rows()).toEqual([]);
  });

  it('refuses a rank that may only deposit ordinary items', () => {
    const r = rig({}, [ore(20)], ['bankDepositItems']);
    r.send();
    expect(units(r.meta.inventory, ORE)).toBe(20);
    expect(r.rows()).toEqual([]);
  });

  it('refuses away from the banker and while dead', () => {
    const far = rig({}, [ore(20)]);
    far.sim.player.pos.x += 500;
    far.sim.rebucket(far.sim.player);
    far.send();
    expect(units(far.meta.inventory, ORE)).toBe(20);
    const dead = rig({}, [ore(20)]);
    dead.sim.player.dead = true;
    dead.send();
    expect(units(dead.meta.inventory, ORE)).toBe(20);
  });

  it('leaves locked and bound copies in the bags', () => {
    const kept: InvSlot[] = [
      { itemId: ORE, count: 1, instance: { locked: true } },
      { itemId: ORE, count: 1, instance: { boundTo: 9 } },
    ];
    expect(kept.map(isGuildDepositAllSlot)).toEqual([false, false]);
    const r = rig({}, [...kept, ore(3)]);
    r.send();
    expect(r.meta.inventory).toEqual(kept);
  });

  it('reserves for every kind it can move, inside one session outbox', () => {
    const many = [...materialItemIds()]
      .map((itemId): InvSlot => ({ itemId, count: 1 }))
      .filter(isGuildDepositAllSlot)
      .slice(0, GUILD_DEPOSIT_ALL_MAX_KINDS + 6);
    expect(many.length).toBe(GUILD_DEPOSIT_ALL_MAX_KINDS + 6);
    expect(guildDepositAllKinds(many)).toBe(GUILD_DEPOSIT_ALL_MAX_KINDS);
    const r = rig({}, many);
    r.send();
    const [maxRows, maxDeltas] = r.tryReserve.mock.calls[0] as unknown as [number, number];
    expect(r.rows().length).toBeLessThanOrEqual(maxRows);
    expect(r.log().length).toBeLessThanOrEqual(maxDeltas);
    expect(r.meta.inventory).toHaveLength(6);
    expect(r.texts().join()).toContain('Some stayed in your bags.');
    expect(bankLedgerSyncMinimumEncodedBytes(maxRows, maxDeltas)).toBeLessThan(
      BANK_LEDGER_OUTBOX_DEFAULT_SESSION_LIMITS.maxEncodedBytes,
    );
    r.send();
    expect(r.meta.inventory).toEqual([]);
  });

  it('reaches the client through its own matchers, never as an item name', () => {
    expect(localizeSimText('Materials deposited into the guild bank: 32.')).toBe(
      'Materials deposited into the guild bank: 32.',
    );
    expect(
      localizeSimText('Materials deposited into the guild bank: 10. Some stayed in your bags.'),
    ).toBe('Materials deposited into the guild bank: 10. Some stayed in your bags.');
    expect(ITEMS[ORE]).toBeDefined();
  });
});
