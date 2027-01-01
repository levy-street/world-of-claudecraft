// The guild material vault, server half: the outcome diff through the real op
// coordinator, the counterparty split, the receipt witness, the unsettled gate,
// the offline audit replay, and the shared snapshot string. The vault grows with
// the guild level, so nothing buys it; the RETIRED buy_vault_rung row and delta
// an older process may have written still serialize, replay and audit.

import { describe, expect, it, vi } from 'vitest';
import { GUILD_VAULT_RUNG_PRICES as AUDIT_PRICES, auditBank } from '../../scripts/bank_audit.mjs';
import type { BankLedgerAdmissionHandle } from '../../server/bank_ledger_admission';
import { serializeBankLedgerGuildEffect } from '../../server/bank_ledger_outbox';
import { type GuildBankOpHostPort, runGuildBankOp } from '../../server/guild_bank_op_coordinator';
import {
  contributesTo,
  deficitDependency,
  holderContribution,
  SETTLED_BOOK,
} from '../../server/guild_bank_settle_gate';
import {
  dispatchGuildBankCommand,
  type GuildBankWireHost,
  isGuildBankCommand,
} from '../../server/guild_bank_wire';
import { guildVaultWireJson } from '../../server/guild_vault_wire';
import { decodeGuildVaultInfoWire } from '../../src/net/bank_snapshot_wire';
import { BUILTIN_WORLD } from '../../src/sim/data';
import {
  applyGuildBankDeltasTo,
  type GuildBankOpDelta,
  sanitizeGuildBankState,
  savedGuildBankState,
} from '../../src/sim/guild_bank';
import { GUILD_VAULT_RUNG_PRICES } from '../../src/sim/guild_vault_store';
import { Sim } from '../../src/sim/sim';
import type { Entity, InvSlot, WorldContent } from '../../src/sim/types';

const BANKER = 'bursar_fernando';
const WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: { [BANKER]: BUILTIN_WORLD.npcs[BANKER] },
  groundObjects: [],
};
const GUILD_ID = 7;
const ORE = 'copper_ore';
const ore = (count: number, id = 1): InvSlot => ({
  itemId: ORE,
  count,
  materialSources: [
    { source: { gatherer: { kind: 'character', id, name: `Gatherer${id}` } }, count },
  ],
});

/** The real Sim behind the real dispatch and coordinator. */
function rig(saved: object, inventory: InvSlot[] = []) {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false, world: WORLD });
  let banker: Entity | null = null;
  for (const e of sim.entities.values()) if (e.templateId === BANKER) banker = e;
  if (!banker) throw new Error('banker is not spawned');
  sim.player.pos = { ...(banker as Entity).pos };
  sim.player.prevPos = { ...sim.player.pos };
  sim.rebucket(sim.player);
  sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'officer' });
  // The bank opens at guild level 2 (70 slots); a `level` key in `saved`
  // stamps another level, the session-only stamp the server makes at load.
  const { level = 2, ...rest } = saved as { level?: number };
  const start = { treasury: 10_000_000, inventory: [], purchasedSlots: 24, ...rest };
  sim.loadGuildBank(GUILD_ID, start);
  sim.setGuildBankLevel(GUILD_ID, level);
  const meta = sim.meta(sim.playerId);
  if (!meta) throw new Error('missing meta');
  meta.inventory = inventory;
  const commit = vi.fn<BankLedgerAdmissionHandle['commit']>(() => true);
  const cancel = vi.fn(() => true);
  const failAfterMutation = vi.fn();
  const flush = vi.fn();
  const port = {
    sim,
    guildBankDeleteInFlight: () => false,
    sendPlayerNotice: vi.fn(),
    bankLedgerNeedsSave: () => false,
    scheduleBankLedgerHighWaterSave: vi.fn(),
    markGuildBankDirty: vi.fn(),
    unsettledGuildBook: vi.fn(() => SETTLED_BOOK),
    flushUnsettledGuildBook: flush,
    recordGuildBankIncident: vi.fn(),
    logError: vi.fn(),
    notifyGuildGoldMovement: vi.fn(),
  } satisfies GuildBankOpHostPort;
  const session = {
    characterId: 7,
    accountId: 19,
    bankLedgerJournal: {
      admission: { tryReserve: () => ({ commit, cancel, failAfterMutation }) },
    },
    unflushedGuildBankOps: new Map<number, GuildBankOpDelta[]>(),
  };
  const host: GuildBankWireHost = {
    sim,
    run: (op, mutate, request) =>
      runGuildBankOp(port, session, { pid: sim.playerId }, op, mutate, request),
  };
  const send = (cmd: Parameters<typeof dispatchGuildBankCommand>[1], msg: object = {}) =>
    dispatchGuildBankCommand(host, cmd, msg as Record<string, unknown>, sim.playerId);
  const live = () => {
    const b = sim.guildBanks.get(GUILD_ID);
    if (!b) throw new Error('missing book');
    return b;
  };
  const log = () => session.unflushedGuildBankOps.get(GUILD_ID) ?? [];
  const rows = () => commit.mock.calls.flatMap((c) => c[0]);
  return { sim, meta, port, send, live, log, rows, start, failAfterMutation, flush };
}

describe('a vault op through the coordinator', () => {
  it('records a split deposit as one row per store, each balanced against the bags', () => {
    const r = rig({ vault: [ore(95)] }, [ore(12)]);
    r.send('guild_bank_deposit', { slot: 0 });
    expect(r.rows().map((x) => [x.op, x.itemId, x.count, x.counterpartyCount])).toEqual([
      ['vault_deposit', ORE, 5, -5],
      ['deposit', ORE, 7, -7],
    ]);
    expect(r.port.recordGuildBankIncident).not.toHaveBeenCalled();
    expect(r.failAfterMutation).not.toHaveBeenCalled();
  });

  it('replays every op onto the durable book and lands on the live book', () => {
    const r = rig({ vault: [], inventory: [] }, [ore(20, 1), ore(20, 2)]);
    r.send('guild_bank_deposit', { slot: 0 });
    r.send('guild_bank_deposit', { slot: 0, count: 5 });
    r.send('guild_vault_withdraw', { slot: 0, count: 8 });
    expect(r.rows().map((x) => x.op)).toEqual(['vault_deposit', 'vault_deposit', 'vault_withdraw']);
    // Through the receipt's own serialized shape, as a real save replays it.
    const effect = serializeBankLedgerGuildEffect({ guildId: GUILD_ID, deltas: r.log() });
    expect(effect.deltas.map((d) => d.vaultRung)).toEqual([undefined, undefined, undefined]);
    const durable = sanitizeGuildBankState(r.start);
    expect(applyGuildBankDeltasTo(durable, r.log())).toBeNull();
    expect(savedGuildBankState(durable)).toEqual(savedGuildBankState(r.live()));
    // And the offline audit reads the same history as clean.
    const findings = auditBank({
      ledgerRows: [
        {
          op: 'deposit_gold',
          copper_delta: 10_000_000,
          counterparty_copper_delta: -10_000_000,
          purchased_slots_after: 24,
        },
        ...r.rows().map((x) => ({
          op: x.op,
          item_id: x.itemId,
          count: x.count,
          instance: x.instance,
          copper_delta: x.copperDelta,
          purchased_slots_after: x.purchasedSlotsAfter,
          counterparty_copper_delta: x.counterpartyCopperDelta,
          counterparty_count: x.counterpartyCount,
        })),
      ].map((x, i) => ({
        item_id: null,
        count: null,
        instance: null,
        counterparty_count: 0,
        ...x,
        id: i + 1,
        realm: 'r',
        character_id: 7,
        container: 'guild',
        container_id: GUILD_ID,
      })),
      characters: [],
      guildBanks: [{ guild_id: GUILD_ID, realm: 'r', data: savedGuildBankState(r.live()) }],
    } as unknown as Parameters<typeof auditBank>[0]);
    expect(findings).toEqual([]);
  });

  it('records nothing for a refused or malformed command, and has no buy command', () => {
    expect(isGuildBankCommand('guild_vault_buy_rung')).toBe(false);
    const r = rig({ vault: [], treasury: 5 });
    r.send('guild_vault_withdraw', { slot: 0 });
    r.send('guild_vault_withdraw', { slot: 'x' });
    r.send('guild_vault_withdraw', {});
    expect(r.rows()).toEqual([]);
    expect(r.log()).toEqual([]);
  });
});

describe('the unsettled gate', () => {
  it("refuses another session's unsaved vault stock, but not slot stock or settled stock", () => {
    const r = rig({ vault: [ore(50)] });
    const other = (op: 'deposit' | 'vault_deposit') =>
      holderContribution([
        {
          op,
          itemId: ORE,
          count: 20,
          instance: null,
          copperDelta: 0,
          purchasedSlotsBefore: 24,
          purchasedSlotsAfter: 24,
          materialSources: ore(20).materialSources,
        },
      ]);
    r.port.unsettledGuildBook.mockReturnValue(other('vault_deposit'));
    r.send('guild_vault_withdraw', { slot: 0, count: 31 });
    expect(r.rows()).toEqual([]);
    expect(r.flush).toHaveBeenCalledTimes(1);
    const dependency = r.flush.mock.calls[0][1];
    expect(contributesTo(other('vault_deposit'), dependency)).toBe(true);
    expect(contributesTo(other('deposit'), dependency)).toBe(false);
    r.send('guild_vault_withdraw', { slot: 0, count: 30 });
    expect(r.rows()).toHaveLength(1);
    const s = rig({ vault: [ore(50)] });
    s.port.unsettledGuildBook.mockReturnValue(other('deposit'));
    s.send('guild_vault_withdraw', { slot: 0 });
    expect(s.rows()).toHaveLength(1);
  });

  it('still maps a retired rung conflict an older escrow raises to its dependency', () => {
    expect(
      deficitDependency({
        kind: 'vault_conflict',
        op: 'buy_vault_rung',
        itemId: null,
        shortfall: 1,
        copperDelta: 0,
      }),
    ).toEqual({ kind: 'vault_rung' });
  });
});

describe('the receipt witness', () => {
  const rung = (extra: object) => ({
    op: 'buy_vault_rung' as const,
    itemId: null,
    count: null,
    instance: null,
    copperDelta: -1,
    purchasedSlotsBefore: 24,
    purchasedSlotsAfter: 24,
    ...extra,
  });
  it('is required on a rung and refused anywhere else', () => {
    for (const bad of [rung({}), rung({ vaultRung: -1 }), rung({ op: 'buy_slots', vaultRung: 0 })])
      expect(() =>
        serializeBankLedgerGuildEffect({ guildId: 1, deltas: [bad as GuildBankOpDelta] }),
      ).toThrow(/vaultRung/);
  });
});

describe('the audit', () => {
  it('mirrors the retired sim price ladder, which old rows still replay against', () => {
    expect([...AUDIT_PRICES]).toEqual([...GUILD_VAULT_RUNG_PRICES]);
  });

  it('flags vault stock and rungs no row explains, even when the slots balance it', () => {
    const findings = auditBank({
      ledgerRows: [
        {
          id: 1,
          realm: 'r',
          character_id: 7,
          container: 'guild',
          container_id: GUILD_ID,
          op: 'deposit',
          item_id: ORE,
          count: 5,
          instance: null,
          copper_delta: 0,
          purchased_slots_after: 0,
        },
      ],
      characters: [],
      guildBanks: [
        {
          guild_id: GUILD_ID,
          realm: 'r',
          data: { treasury: 0, purchasedSlots: 0, inventory: [], vault: [ore(5)], vaultRungs: 1 },
        },
      ],
    } as unknown as Parameters<typeof auditBank>[0]);
    expect(findings.map((f: { kind: string }) => f.kind).sort()).toEqual([
      'ledger_state_mismatch',
      'vault_ledger_state_mismatch',
      'vault_rung_mismatch',
    ]);
  });
});

describe('the shared snapshot string', () => {
  it('is built once per change, decodes on the client, and closes with the gate', () => {
    const r = rig({ vault: [ore(50)] });
    const stringify = vi.spyOn(JSON, 'stringify');
    const first = guildVaultWireJson(r.sim.ctx, r.sim.playerId);
    const builds = stringify.mock.calls.length;
    expect(guildVaultWireJson(r.sim.ctx, r.sim.playerId)).toBe(first);
    expect(stringify.mock.calls.length).toBe(builds);
    stringify.mockRestore();
    expect(decodeGuildVaultInfoWire(JSON.parse(first))).toEqual({
      capacityPerMaterial: 100,
      nextLevelCapacity: 200,
      rows: [expect.objectContaining({ itemId: ORE, count: 50 })],
    });
    expect(first).not.toContain('rungs');
    r.send('guild_vault_withdraw', { slot: 0, count: 1 });
    expect(guildVaultWireJson(r.sim.ctx, r.sim.playerId)).toContain('"count":49');
    // A guild level-up re-sizes the vault without touching its rows, so the
    // shared string must rebuild on the level too.
    r.sim.setGuildBankLevel(GUILD_ID, 3);
    const leveled = guildVaultWireJson(r.sim.ctx, r.sim.playerId);
    expect(leveled).toContain('"capacityPerMaterial":200');
    expect(leveled).toContain('"nextLevelCapacity":300');
    r.sim.player.pos.x += 200;
    expect(guildVaultWireJson(r.sim.ctx, r.sim.playerId)).toBe('null');
    expect(decodeGuildVaultInfoWire({ rungs: 1 })).toBeUndefined();
    expect(decodeGuildVaultInfoWire({ capacityPerMaterial: 100, rows: [] })).toEqual({
      capacityPerMaterial: 100,
      nextLevelCapacity: null,
      rows: [],
    });
    expect(
      decodeGuildVaultInfoWire({ capacityPerMaterial: 1, nextLevelCapacity: -1, rows: [] }),
    ).toBeUndefined();
  });
});
