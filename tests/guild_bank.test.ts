// Guild Bank Phase 1 (foundation): the state model in src/sim/guild_bank.ts
// (constants, capacity ladder, the sanitizeGuildBankState load path, the
// per-guild book map with its load/serialize seam) plus the session-only
// PlayerMeta.guildMembership stamp and its parity-trace exclusion.
// Phase 2 (ops and wire): the five op bodies behind the pid-first Sim entry
// points (guildBank*For), the full refusal matrix (a decisive negative test
// per dimension on every op; no refusal path mutates), the gated info read
// with its null transitions (walk-away, death, demotion, leave), the stale-
// rank scenario, determinism, and the five ClientWorld wire sends.
//
// Constants and capacities are pinned to LITERAL numbers (never compared to the
// exported constant, which would be a zero-protection self-comparison), so a
// table regression flips an assertion.

import { describe, expect, it } from 'vitest';
// Type-only import (erased at compile, never executed): pins the sim-side rank
// redeclaration to the server's source of truth so the two cannot drift silently.
import type { GuildRank as ServerGuildRank } from '../server/social';
import { ClientWorld } from '../src/net/online';
import { bagCapacity, stackSizeOf } from '../src/sim/bags';
import { BANK_EXPANSION_PRICES, BANK_EXPANSION_SLOTS, sanitizeBankState } from '../src/sim/bank';
import { RIFT_ESSENCE_ITEM_ID } from '../src/sim/content/rift/items';
import { BUILTIN_WORLD, ITEMS, QUESTS } from '../src/sim/data';
import {
  applyGuildBankDeltasTo,
  createEmptyGuildBankState,
  GUILD_BANK_EXPANSION_SLOTS,
  GUILD_BANK_LADDER_POSITIONS,
  GUILD_BANK_RUNG_PRICES,
  GUILD_BANK_RUNG_SLOTS,
  GUILD_BANK_TREASURY_CAP,
  GUILD_CREATION_FEE_COPPER,
  GUILD_RANKS,
  type GuildBankOpDelta,
  type GuildBankState,
  type GuildRank,
  guildBankCapacity,
  guildBankDeltaIdentityKey,
  guildBankMemberWireView,
  guildBankOpenSockets,
  guildBankPipeRefusal,
  guildBankRungsBought,
  netGuildBankOpLogForReplay,
  revertGuildBankDeltasTo,
  sanitizeGuildBankState,
} from '../src/sim/guild_bank';
import { GUILD_BANK_RIGHTS } from '../src/sim/guild_bank_rights';
import {
  GUILD_BANK_MAX_SLOTS,
  GUILD_BANK_SOCKET_LEVELS,
  GUILD_LEVEL_MAX,
  guildBankSlotsForLevel,
  guildBankSocketsForLevel,
  guildVaultCapacityForLevel,
} from '../src/sim/guild_level';
import { isMaterialItemId, materialItemIds } from '../src/sim/material_ids';
import { materialPayloadKey } from '../src/sim/material_payload_identity';
import { materialSourceKey } from '../src/sim/material_sources';
import { normalizeMaterialStack } from '../src/sim/material_stack';
import { Sim } from '../src/sim/sim';
import { isStackProvenanceItemId } from '../src/sim/stack_provenance_ids';
import type { Entity, InvSlot, WorldContent } from '../src/sim/types';
import { META_EXCLUDE, samplePlayerMeta } from './parity/trace';

// The 13-rung ladder, pinned as literals: rung 0 OPENS the bank (24 slots,
// PURSE-paid); rungs 1..12 are the treasury-paid 6-slot expansions, the
// personal bank's twelve steps at its prices plus 25%.
const PRICES = [
  90000, 625, 1250, 3125, 6250, 12500, 25000, 50000, 100000, 187500, 375000, 750000, 1500000,
];
const RUNGS = [24, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6];
// every valid purchasedSlots value
const POSITIONS = [0, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96];
const EXPANSION_TOTAL = 3011250; // 301g12s50c across the twelve treasury expansions
const MAX_RUNGS = PRICES.length;
const NO_SOCKETS = {
  unlockedSockets: 0,
  socketBags: [null, null, null, null],
  vault: [],
  vaultRungs: 0,
};

const EMPTY: GuildBankState = {
  treasury: 0,
  inventory: [],
  purchasedSlots: 0,
  unlockedSockets: 0,
  socketBags: [null, null, null, null],
  vault: [],
  vaultRungs: 0,
};

// Non-reagent junk keeps the indivisibility and fractional-flooring controls
// outside both material and crafted-consumable source accounting.
const NON_MATERIAL_SIM = 'tangled_weed';

function freshSim(): Sim {
  return new Sim({ seed: 7, playerClass: 'warrior', autoEquip: true });
}

// The sim redeclares the server's GuildRank (src/sim never imports server/);
// these two assignability pins fail to COMPILE if either side adds or renames a
// rank without the other, and the runtime pin below fixes the literal values.
type AssertExtends<_A extends B, B> = never;
type _SimRankCoversServer = AssertExtends<ServerGuildRank, GuildRank>;
type _ServerRankCoversSim = AssertExtends<GuildRank, ServerGuildRank>;

describe('guild bank constants (state.md contract)', () => {
  it('pins the creation fee, rung geometry, price ladder, and treasury cap', () => {
    expect(GUILD_CREATION_FEE_COPPER).toBe(10000); // founding costs 1 gold
    expect(GUILD_BANK_EXPANSION_SLOTS).toBe(6);
    expect([...GUILD_BANK_RUNG_SLOTS]).toEqual(RUNGS);
    expect([...GUILD_BANK_RUNG_PRICES]).toEqual(PRICES);
    expect([...GUILD_BANK_LADDER_POSITIONS]).toEqual(POSITIONS);
    // Reduce over the EXPORT (not the file-local literal) so the ladder-total claim is
    // load-bearing against the shipped table, not a tautology: the treasury
    // expansions (rungs 1..6) total 192g50s; the whole ladder adds rung 0's
    // 9g purse-paid opening on top.
    expect(GUILD_BANK_RUNG_PRICES.slice(1).reduce((a, b) => a + b, 0)).toBe(EXPANSION_TOTAL);
    expect(GUILD_BANK_RUNG_PRICES.reduce((a, b) => a + b, 0)).toBe(90000 + EXPANSION_TOTAL);
    expect(GUILD_BANK_TREASURY_CAP).toBe(1000000000);
  });

  it('prices every treasury rung at the personal expansion price plus 25%, step for step', () => {
    // The guild ladder MATCHES the personal one in steps (rung 1+ grant the
    // personal BANK_EXPANSION_SLOTS each, and there are as many of them) and
    // costs a quarter more, rung for rung. A personal retune reds this pin
    // instead of silently repricing (or not repricing) the guild ladder.
    expect(GUILD_BANK_EXPANSION_SLOTS).toBe(BANK_EXPANSION_SLOTS);
    expect(GUILD_BANK_RUNG_PRICES.length - 1).toBe(BANK_EXPANSION_PRICES.length);
    expect(GUILD_BANK_RUNG_PRICES.slice(1)).toEqual(
      BANK_EXPANSION_PRICES.map((price) => price * 1.25),
    );
    // Every price is an exact copper amount (no fractional copper).
    for (const price of GUILD_BANK_RUNG_PRICES) expect(Number.isSafeInteger(price)).toBe(true);
  });

  it('keeps every position of the retired six-rung ladder valid, so no bought slot is lost', () => {
    for (const old of [0, 24, 30, 36, 42, 48, 54, 60]) {
      expect(GUILD_BANK_LADDER_POSITIONS).toContain(old);
      expect(sanitizeGuildBankState({ purchasedSlots: old }).purchasedSlots).toBe(old);
    }
  });

  it('pins the rank ladder to the server contract values', () => {
    expect([...GUILD_RANKS]).toEqual(['leader', 'officer', 'member']);
  });
});

// The socket and vault fields every GuildBankState carries, empty.
const NO_EXTRAS = {
  unlockedSockets: 0,
  socketBags: [null, null, null, null],
  vault: [],
  vaultRungs: 0,
};

describe('guildBankCapacity (sized by the guild level, never by purchasedSlots)', () => {
  it('an unstamped book reads as level 1: no slots, whatever ladder position it saved', () => {
    for (const purchasedSlots of POSITIONS) {
      expect(guildBankCapacity({ ...NO_EXTRAS, treasury: 0, inventory: [], purchasedSlots })).toBe(
        0,
      );
    }
  });

  it('a stamped level sizes the bank from the level table (70 at 2, 300 at the top)', () => {
    const at = (level: number) =>
      guildBankCapacity({ ...NO_EXTRAS, treasury: 0, inventory: [], purchasedSlots: 60, level });
    expect(at(1)).toBe(0);
    expect(at(2)).toBe(70);
    expect(at(12)).toBe(220);
    expect(at(20)).toBe(300);
    expect(at(GUILD_LEVEL_MAX)).toBe(300);
    for (let level = 1; level <= GUILD_LEVEL_MAX; level++) {
      expect(at(level)).toBe(guildBankSlotsForLevel(level));
    }
  });
});

describe('guildBankOpenSockets (the bag sockets open with the guild level)', () => {
  it('opens a socket at each of levels 3, 6, 9 and 12, never from a saved unlock count', () => {
    expect([...GUILD_BANK_SOCKET_LEVELS]).toEqual([3, 6, 9, 12]);
    const at = (level: number | undefined, unlockedSockets = 0) =>
      guildBankOpenSockets({
        treasury: 0,
        inventory: [],
        purchasedSlots: 60,
        unlockedSockets,
        socketBags: [null, null, null, null],
        vault: [],
        vaultRungs: 0,
        level,
      });
    // Unstamped reads as level 1; a retired paid unlock count opens nothing.
    expect(at(undefined, 4)).toBe(0);
    expect([1, 2, 3, 5, 6, 8, 9, 11, 12, 20].map((level) => at(level))).toEqual([
      0, 0, 1, 1, 2, 2, 3, 3, 4, 4,
    ]);
    for (let level = 1; level <= GUILD_LEVEL_MAX; level++) {
      expect(at(level)).toBe(guildBankSocketsForLevel(level));
    }
  });
});

describe('createEmptyGuildBankState', () => {
  it('returns the empty book, a fresh object every call', () => {
    const a = createEmptyGuildBankState();
    const b = createEmptyGuildBankState();
    expect(a).toEqual(EMPTY);
    expect(a).not.toBe(b);
    expect(a.inventory).not.toBe(b.inventory);
  });
});

describe('sanitizeGuildBankState (the ONE load path)', () => {
  it('defaults a missing or non-object raw to an empty book', () => {
    expect(sanitizeGuildBankState(undefined)).toEqual(EMPTY);
    expect(sanitizeGuildBankState(null)).toEqual(EMPTY);
    expect(sanitizeGuildBankState('garbage')).toEqual(EMPTY);
    expect(sanitizeGuildBankState(42)).toEqual(EMPTY);
    // A valid object with every key ABSENT defaults per-field (not the
    // short-circuit path above): pins the whole-object default end to end.
    expect(sanitizeGuildBankState({})).toEqual(EMPTY);
  });

  it('clamps treasury into [0, cap], flooring fractions and zeroing garbage', () => {
    const t = (v: unknown) => sanitizeGuildBankState({ treasury: v }).treasury;
    expect(t(-5)).toBe(0);
    expect(t(0)).toBe(0);
    expect(t(3.9)).toBe(3);
    expect(t(1000000000)).toBe(1000000000); // AT the cap survives
    expect(t(1000000001)).toBe(1000000000); // one past clamps back
    expect(t(Number.POSITIVE_INFINITY)).toBe(1000000000);
    expect(t(Number.NaN)).toBe(0);
    expect(t('not a number')).toBe(0);
    expect(t(undefined)).toBe(0);
  });

  it('floors purchasedSlots to a VALID ladder position within [0, 96]', () => {
    const ps = (v: unknown) => sanitizeGuildBankState({ purchasedSlots: v }).purchasedSlots;
    // Every valid position round-trips unchanged.
    for (const pos of POSITIONS) expect(ps(pos), String(pos)).toBe(pos);
    // Hostile values floor DOWN to the nearest position, so price indexing
    // stays coherent (a tampered save can never sit between rungs): old-ladder
    // residue below the opened base (6, 12, 18) reads as UNOPENED.
    expect(ps(6)).toBe(0);
    expect(ps(7)).toBe(0);
    expect(ps(23)).toBe(0);
    expect(ps(25)).toBe(24);
    expect(ps(29)).toBe(24);
    expect(ps(35)).toBe(30);
    expect(ps(59)).toBe(54);
    expect(ps(61)).toBe(60);
    expect(ps(95)).toBe(90);
    expect(ps(97)).toBe(96);
    expect(ps(9999)).toBe(96);
    expect(ps(-6)).toBe(0);
    expect(ps(30.9)).toBe(30);
    expect(ps(Number.NaN)).toBe(0);
    expect(ps(Number.POSITIVE_INFINITY)).toBe(96);
    expect(ps('x')).toBe(0);
  });

  it('coerces a non-array inventory to empty and keeps unknown string ids dormant', () => {
    expect(sanitizeGuildBankState({ inventory: 'nope' }).inventory).toEqual([]);
    const out = sanitizeGuildBankState({
      inventory: [
        null,
        7,
        'x',
        { count: 3 }, // no itemId: dropped
        { itemId: '', count: 3 }, // empty itemId: dropped
        { itemId: 'wolf_fang', count: 3 },
        // Removed-content id: dormant recoverable data, never destroyed.
        { itemId: 'unknown_id_xyz', count: 3 },
      ],
    }).inventory;
    expect(out).toEqual([
      // A MATERIAL row is normalized on load: its units project into ONE
      // unrecorded bucket (the empty descriptor). Nobody recorded a gatherer
      // for legacy stock, so none is invented.
      { itemId: 'wolf_fang', count: 3, materialSources: [{ source: {}, count: 3 }] },
      // A removed-content id is NOT a material and is never given a
      // composition: it stays dormant recoverable data, byte for byte.
      { itemId: 'unknown_id_xyz', count: 3 },
    ]);
    expect(isMaterialItemId('wolf_fang')).toBe(true);
    expect(isMaterialItemId('unknown_id_xyz')).toBe(false);
  });

  it('clamps counts like the personal bank: floor, min 1, instanced stack caps', () => {
    const out = sanitizeGuildBankState({
      inventory: [
        { itemId: 'wolf_fang', count: -5 },
        { itemId: 'wolf_fang', count: 2.9 },
        // Unstacked weapon (stackSize 1) with an instance payload caps at 1.
        { itemId: 'worn_sword', count: 5, instance: { signer: 'Ana' } },
        // A MATERIAL keeps its stored count: a signer is provenance, not
        // per-copy identity, so the tamper ceiling does not apply and a LEGAL
        // legacy over-cap holding survives instead of losing the 21st unit its
        // buckets still account for (preservesMaterialCountOnLoad).
        { itemId: 'wolf_fang', count: 21, instance: { signer: 'Ana' } },
        // Charge-bearing payloads stay one-per-slot (the shared-payload dupe
        // guard): charges ARE per-copy identity, so the exemption does not
        // reach them and this still clamps to 1.
        { itemId: 'wolf_fang', count: 4, instance: { signer: 'Ana', charges: { zap: 2 } } },
        // Unknown def: the merge-legal ceiling does not apply.
        { itemId: 'unknown_id_xyz', count: 30, instance: { signer: 'Ana' } },
        // Truthy non-object instance: degrades to a PLAIN slot, no garbage payload.
        { itemId: 'wolf_fang', count: 2, instance: 'not-an-object' },
      ],
    }).inventory;
    expect(out.map((s) => s.count)).toEqual([1, 2, 1, 21, 1, 30, 2]);
    // The NON-material control is untouched by the material model: its payload
    // stays on the slot and its count still clamps.
    expect(out[2]).toEqual({ itemId: 'worn_sword', count: 1, instance: { signer: 'Ana' } });
    // The legacy signer MOVES into the descriptor; nothing is invented and
    // nothing is dropped, so the payload empties away with it.
    expect(out[3]).toEqual({
      itemId: 'wolf_fang',
      count: 21,
      materialSources: [{ source: { signer: 'Ana' }, count: 21 }],
    });
    expect('instance' in out[3]).toBe(false);
    // The charge-bearing row keeps its charges (per-copy identity) while its
    // signer relocates: one row, both channels, neither invented.
    expect(out[4]).toEqual({
      itemId: 'wolf_fang',
      count: 1,
      instance: { charges: { zap: 2 } },
      materialSources: [{ source: { signer: 'Ana' }, count: 1 }],
    });
    expect(out[6]).toEqual({
      itemId: 'wolf_fang',
      count: 2,
      materialSources: [{ source: {}, count: 2 }],
    });
    expect('instance' in out[6]).toBe(false);
  });

  it('preserves craftedRecipeId and drops a non-string or empty one (both arms pinned)', () => {
    // The crafted-provenance marker is part of "items are NEVER destroyed":
    // losing it on load is the same bug class bank.ts pins (tests/bank.test.ts).
    const out = sanitizeGuildBankState({
      inventory: [
        { itemId: 'wolf_fang', count: 2, craftedRecipeId: 'recipe_a' },
        { itemId: 'wolf_fang', count: 2, craftedRecipeId: '' },
        { itemId: 'wolf_fang', count: 2, craftedRecipeId: 7 },
      ],
    }).inventory;
    // The marker rides beside the composition: both provenance channels survive
    // the same load, and neither overwrites the other.
    expect(out).toEqual([
      {
        itemId: 'wolf_fang',
        count: 2,
        craftedRecipeId: 'recipe_a',
        materialSources: [{ source: {}, count: 2 }],
      },
      { itemId: 'wolf_fang', count: 2, materialSources: [{ source: {}, count: 2 }] },
      { itemId: 'wolf_fang', count: 2, materialSources: [{ source: {}, count: 2 }] },
    ]);
    // toEqual treats an undefined-valued key as absent, so pin absence directly.
    expect('craftedRecipeId' in out[1]).toBe(false);
    expect('craftedRecipeId' in out[2]).toBe(false);
  });

  it('takes the SHARED load bounds on the payload and the crafted marker', () => {
    // REGRESSION (the one-sanitizer doctrine, src/sim/item_instance_load.ts):
    // this arm used to take `instance` verbatim and accept any non-empty
    // craftedRecipeId string, so an oversized signer or an unbounded marker
    // rode every autosave of the book forever. Both now answer to the same
    // helpers the personal bank arm uses.
    const out = sanitizeGuildBankState({
      inventory: [
        {
          itemId: 'wolf_fang',
          count: 1,
          instance: { signer: 'x'.repeat(5000), junkKey: 'nope' },
          craftedRecipeId: 'r'.repeat(5000),
        },
        // A legal payload beside it is untouched: the bound drops keys, never rows.
        { itemId: 'wolf_fang', count: 1, instance: { signer: 'Ana' }, craftedRecipeId: 'jerky' },
      ],
    }).inventory;
    // The row survives (items are never destroyed) with the junk gone.
    expect(out).toHaveLength(2);
    expect(out[0].itemId).toBe('wolf_fang');
    expect(out[0].instance?.signer).toBeUndefined();
    expect('craftedRecipeId' in out[0]).toBe(false);
    expect(JSON.stringify(out)).not.toContain('xxxxx');
    expect(JSON.stringify(out)).not.toContain('rrrrr');
    // The oversized signer is dropped by the SHARED payload bound BEFORE the
    // material normalize runs, so the surviving unit is honestly UNRECORDED.
    // A descriptor is never fabricated out of a signer the bound refused.
    expect(out[0]).toEqual({
      itemId: 'wolf_fang',
      count: 1,
      instance: { junkKey: 'nope' },
      materialSources: [{ source: {}, count: 1 }],
    });
    // The legal signer beside it becomes its own exact bucket instead, with the
    // crafted marker untouched.
    expect(out[1]).toEqual({
      itemId: 'wolf_fang',
      count: 1,
      craftedRecipeId: 'jerky',
      materialSources: [{ source: { signer: 'Ana' }, count: 1 }],
    });
    expect('instance' in out[1]).toBe(false);
  });

  it('tolerates an overstacked PLAIN slot uncapped (the bank.ts pre-bag idiom, pinned)', () => {
    // Deliberate choice, shared with sanitizeBankState: a plain (non-instanced)
    // slot's count has no tamper ceiling (instancedCountCap returns Infinity
    // without a payload), so legacy overstacks survive a load as-is. If either
    // sanitizer ever clamps plain counts, change BOTH and update this pin.
    const out = sanitizeGuildBankState({
      inventory: [{ itemId: 'wolf_fang', count: 999 }],
    }).inventory;
    // Uncapped, and every one of the 999 units is accounted for in ONE
    // unrecorded bucket: the projection is lossless, never a clip.
    expect(out).toEqual([
      { itemId: 'wolf_fang', count: 999, materialSources: [{ source: {}, count: 999 }] },
    ]);
  });

  it('stays in lockstep with sanitizeBankState on the shared inventory arm', () => {
    // The inventory loop is a deliberate second copy of bank.ts (rule of three;
    // extract a shared leaf on the third copy). This pin feeds one hostile
    // fixture through BOTH sanitizers and asserts the inventory arms agree, so
    // a tamper-rule hardening applied to one silently skipping the other fails
    // here instead of shipping divergent load paths.
    const hostile = {
      inventory: [
        null,
        7,
        'x',
        { count: 3 },
        { itemId: '', count: 3 },
        { itemId: 'wolf_fang', count: -5 },
        { itemId: 'wolf_fang', count: 2.9 },
        { itemId: 'wolf_fang', count: 999 },
        { itemId: 'worn_sword', count: 5, instance: { signer: 'Ana' } },
        { itemId: 'wolf_fang', count: 21, instance: { signer: 'Ana' } },
        { itemId: 'wolf_fang', count: 4, instance: { signer: 'Ana', charges: { zap: 2 } } },
        { itemId: 'unknown_id_xyz', count: 30, instance: { signer: 'Ana' } },
        { itemId: 'wolf_fang', count: 2, craftedRecipeId: 'jerky' },
        { itemId: 'wolf_fang', count: 2, craftedRecipeId: '' },
        // The shared load bounds: an oversized signer, a junk key, and an
        // unbounded crafted marker must be dropped IDENTICALLY by both arms.
        {
          itemId: 'wolf_fang',
          count: 1,
          instance: { signer: 'x'.repeat(5000), junkKey: 'nope' },
          craftedRecipeId: 'r'.repeat(5000),
        },
      ],
    };
    expect(sanitizeGuildBankState(hostile).inventory).toEqual(sanitizeBankState(hostile).inventory);
  });

  it('tolerates an over-capacity inventory without truncating (items are never destroyed)', () => {
    const raw = {
      inventory: Array.from({ length: 60 }, (_, i) => ({ itemId: `mystery_${i}`, count: 1 })),
      purchasedSlots: 0,
    };
    const book = sanitizeGuildBankState(raw);
    expect(book.inventory.length).toBe(60); // an UNOPENED (0-slot) bank keeps them all
    expect(guildBankCapacity(book)).toBe(0);
  });

  it('round-trips its own output unchanged and never aliases the raw slots', () => {
    const raw = {
      treasury: 123456,
      purchasedSlots: 30,
      inventory: [
        { itemId: 'wolf_fang', count: 3, instance: { signer: 'Ana' }, craftedRecipeId: 'jerky' },
      ],
    };
    const once = sanitizeGuildBankState(raw);
    expect(sanitizeGuildBankState(once)).toEqual(once);
    expect(once.inventory[0]).not.toBe(raw.inventory[0]);
    expect(once.inventory[0].instance).not.toBe(raw.inventory[0].instance);
  });
});

describe('the per-guild book map (Sim.guildBanks + load/serialize seam)', () => {
  it('loadGuildBank installs a sanitized book on the live Sim-owned map', () => {
    const sim = freshSim();
    sim.loadGuildBank(3, { treasury: -50, purchasedSlots: 27, inventory: 'nope' });
    expect(sim.guildBanks.get(3)).toEqual({
      treasury: 0,
      inventory: [],
      purchasedSlots: 24,
      ...NO_SOCKETS,
    });
  });

  it('is load-once: a second load never clobbers a live book (unflushed deposits)', () => {
    const sim = freshSim();
    sim.loadGuildBank(3, {
      treasury: 500,
      purchasedSlots: 24,
      inventory: [{ itemId: 'wolf_fang', count: 3 }],
    });
    const live = sim.guildBanks.get(3);
    sim.loadGuildBank(3, { treasury: 0, purchasedSlots: 0, inventory: [] });
    expect(sim.guildBanks.get(3)).toBe(live); // same object: the reload was skipped
    expect(sim.guildBanks.get(3)).toEqual({
      treasury: 500,
      purchasedSlots: 24,
      inventory: [{ itemId: 'wolf_fang', count: 3, materialSources: [{ source: {}, count: 3 }] }],
      ...NO_SOCKETS,
    });
    // Evict-then-load is the sanctioned reload path (Phase 3 disband/maintenance).
    sim.guildBanks.delete(3);
    sim.loadGuildBank(3, { treasury: 9, purchasedSlots: 0, inventory: [] });
    expect(sim.guildBanks.get(3)).toEqual({
      treasury: 9,
      purchasedSlots: 0,
      inventory: [],
      ...NO_SOCKETS,
    });
  });

  it('ignores a non-positive or non-integer guild id (no garbage keys)', () => {
    const sim = freshSim();
    sim.loadGuildBank(0, {});
    sim.loadGuildBank(-1, {});
    sim.loadGuildBank(1.5, {});
    sim.loadGuildBank(Number.NaN, {});
    expect(sim.guildBanks.size).toBe(0);
  });

  it('serializeGuildBank returns null for an unknown guild', () => {
    expect(freshSim().serializeGuildBank(99)).toBeNull();
  });

  it('serializeGuildBank deep-clones so the save never aliases the live book', () => {
    const sim = freshSim();
    sim.loadGuildBank(5, {
      treasury: 777,
      purchasedSlots: 24,
      // A MATERIAL row (whose signer normalizes into a composition) and a
      // NON-material instanced row, so both mutable per-slot objects are
      // covered: the composition is where a material's provenance now lives,
      // and an aliased one would let a save mutate the live book's buckets.
      inventory: [
        { itemId: 'wolf_fang', count: 3, instance: { signer: 'Ana' } },
        { itemId: 'worn_sword', count: 1, instance: { signer: 'Ana' } },
      ],
    });
    const book = sim.guildBanks.get(5);
    expect(book).toBeDefined();
    const save = sim.serializeGuildBank(5);
    // The persisted shape omits the socket fields while they sit at their
    // defaults (the legacy-bytes rule), so it equals the book once they load back.
    expect(save).not.toHaveProperty('socketBags');
    expect(save).not.toHaveProperty('vault');
    expect({ ...NO_SOCKETS, ...save }).toEqual(book);
    expect(save).not.toBe(book);
    expect(save?.inventory).not.toBe(book?.inventory);
    expect(save?.inventory[0]).not.toBe(book?.inventory[0]);
    expect(save?.inventory[0].materialSources).toBeDefined();
    expect(save?.inventory[0].materialSources).not.toBe(book?.inventory[0].materialSources);
    expect(save?.inventory[0].materialSources?.[0]).not.toBe(
      book?.inventory[0].materialSources?.[0],
    );
    expect(save?.inventory[1].instance).toBeDefined();
    expect(save?.inventory[1].instance).not.toBe(book?.inventory[1].instance);
    // Mutating the snapshot never touches the live book.
    if (save) {
      save.treasury = 0;
      save.inventory.pop();
    }
    expect({ ...NO_SOCKETS, ...sim.serializeGuildBank(5) }).toEqual(book);
  });

  it('starts empty offline: the offline sim never creates a book', () => {
    expect(freshSim().guildBanks.size).toBe(0);
  });
});

describe('the session-only guild membership stamp (PlayerMeta.guildMembership)', () => {
  it('defaults to null on a fresh character (the offline arm)', () => {
    const sim = freshSim();
    expect(sim.players.get(sim.playerId)?.guildMembership).toBeNull();
  });

  it('stamps id + rank, cloned at the write boundary', () => {
    const sim = freshSim();
    const stamp = { guildId: 3, rank: 'officer' as const };
    sim.setPlayerGuildMembership(sim.playerId, stamp);
    const meta = sim.players.get(sim.playerId);
    expect(meta?.guildMembership).toEqual({
      guildId: 3,
      rank: 'officer',
      bankRights: [...GUILD_BANK_RIGHTS],
    });
    // Cloned: the sim must never alias the host's object.
    expect(meta?.guildMembership).not.toBe(stamp);
  });

  it('re-stamping changes the rank in place (promote/demote path)', () => {
    const sim = freshSim();
    sim.setPlayerGuildMembership(sim.playerId, { guildId: 3, rank: 'member' });
    sim.setPlayerGuildMembership(sim.playerId, { guildId: 3, rank: 'leader' });
    expect(sim.players.get(sim.playerId)?.guildMembership).toEqual({
      guildId: 3,
      rank: 'leader',
      bankRights: [...GUILD_BANK_RIGHTS],
    });
  });

  it('null clears the stamp (leave/kick/disband path)', () => {
    const sim = freshSim();
    sim.setPlayerGuildMembership(sim.playerId, { guildId: 3, rank: 'leader' });
    sim.setPlayerGuildMembership(sim.playerId, null);
    expect(sim.players.get(sim.playerId)?.guildMembership).toBeNull();
  });

  it('normalizes a malformed stamp to null instead of storing garbage', () => {
    const sim = freshSim();
    const pid = sim.playerId;
    const meta = () => sim.players.get(pid)?.guildMembership;
    for (const bad of [
      { guildId: 0, rank: 'officer' },
      { guildId: -2, rank: 'officer' },
      { guildId: 1.5, rank: 'officer' },
      { guildId: Number.NaN, rank: 'officer' },
      { guildId: 3, rank: 'boss' },
      // Truthy non-objects: the typeof guard arm, not the !m arm null takes.
      42,
      'guild 3 officer',
    ]) {
      sim.setPlayerGuildMembership(pid, { guildId: 3, rank: 'member' }); // arm with a valid stamp
      sim.setPlayerGuildMembership(pid, bad as never);
      expect(meta(), JSON.stringify(bad)).toBeNull();
    }
  });

  it('ignores an unknown pid without throwing', () => {
    expect(() =>
      freshSim().setPlayerGuildMembership(424242, { guildId: 3, rank: 'leader' }),
    ).not.toThrow();
  });

  it('never serializes into CharacterState (session-only)', () => {
    const sim = freshSim();
    sim.setPlayerGuildMembership(sim.playerId, { guildId: 3, rank: 'leader' });
    const state = sim.serializeCharacter(sim.playerId);
    expect(state).not.toBeNull();
    expect(JSON.stringify(state)).not.toContain('guildMembership');
  });

  it('the whole Phase 1 surface draws NO rng (the module-header claim)', () => {
    const sim = freshSim();
    let draws = 0;
    sim.rng.setObserver(() => {
      draws++;
    });
    // Positive control: prove the observer really counts before asserting zero.
    sim.rng.next();
    expect(draws).toBe(1);
    draws = 0;
    sim.loadGuildBank(3, {
      treasury: 500,
      purchasedSlots: 24,
      inventory: [{ itemId: 'wolf_fang', count: 3, instance: { signer: 'Ana' } }],
    });
    sim.serializeGuildBank(3);
    sim.serializeGuildBank(99); // the unknown-guild arm
    sim.setPlayerGuildMembership(sim.playerId, { guildId: 3, rank: 'officer' });
    sim.setPlayerGuildMembership(sim.playerId, null);
    sanitizeGuildBankState({ treasury: -1, purchasedSlots: 99, inventory: [null, 'x'] });
    createEmptyGuildBankState();
    const book = sim.guildBanks.get(3);
    expect(book).toBeDefined();
    if (book) {
      guildBankCapacity(book);
    }
    // The offline facet arm: the null read and all five inert commands.
    void sim.guildBankInfo;
    sim.guildBankDepositGold(1);
    sim.guildBankWithdrawGold(1);
    sim.guildBankDeposit(0, 1);
    sim.guildBankWithdraw(0, 1);
    sim.rng.setObserver(null);
    expect(draws).toBe(0);
  });

  it('is excluded from the parity meta sample (the bankBonusSources idiom)', () => {
    expect(META_EXCLUDE.has('guildMembership')).toBe(true);
    const sim = freshSim();
    const meta = sim.players.get(sim.playerId);
    expect(meta).toBeDefined();
    if (!meta) return;
    const before = JSON.stringify(samplePlayerMeta(meta));
    sim.setPlayerGuildMembership(sim.playerId, { guildId: 3, rank: 'officer' });
    expect(JSON.stringify(samplePlayerMeta(meta))).toBe(before);
  });
});

describe('the guild bank facet: inert offline, live online', () => {
  it('offline Sim: null read and five no-op commands mutate nothing (inert forever)', () => {
    const sim = freshSim();
    expect(sim.guildBankInfo).toBeNull();
    const copperBefore = sim.players.get(sim.playerId)?.copper;
    sim.guildBankDepositGold(5);
    sim.guildBankWithdrawGold(5);
    sim.guildBankDeposit(0, 1);
    sim.guildBankWithdraw(0, 1);
    expect(sim.guildBanks.size).toBe(0);
    expect(sim.guildBankInfo).toBeNull();
    expect(sim.players.get(sim.playerId)?.copper).toBe(copperBefore);
  });

  it('ClientWorld: the five facet members send their guild_bank_* wire commands (no empty body)', () => {
    // Bare-prototype probe (the action_bar_layout_client idiom): no WebSocket,
    // cmd spied. Phase 1 pinned these to send NOTHING (no token existed yet);
    // Phase 2 registered the guild_bank_* tokens, so the pin flips: every one
    // of the five bodies MUST send its exact payload (the Phase 1 QA carried-
    // forward acceptance line: no guildBank* method body in online.ts is empty).
    // biome-ignore lint/suspicious/noExplicitAny: bare prototype probe needs the private cmd seam
    const client: any = Object.create(ClientWorld.prototype);
    const sent: unknown[] = [];
    client.cmd = (payload: unknown) => sent.push(payload);
    client.guildBankDepositGold(1500);
    client.guildBankWithdrawGold(2500);
    client.guildBankDeposit(3, 2);
    client.guildBankDeposit(4);
    client.guildBankWithdraw(5, 1);
    client.guildBankWithdraw(6);
    expect(client.guildBankBuySlots).toBeUndefined(); // retired: bank slots come from the level
    expect(sent).toEqual([
      { cmd: 'guild_bank_deposit_gold', amount: 1500 },
      { cmd: 'guild_bank_withdraw_gold', amount: 2500 },
      { cmd: 'guild_bank_deposit', slot: 3, count: 2 },
      { cmd: 'guild_bank_deposit', slot: 4 },
      { cmd: 'guild_bank_withdraw', slot: 5, count: 1 },
      { cmd: 'guild_bank_withdraw', slot: 6 },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Phase 2: the op bodies + the gated info read, driven through the pid-first
// server entry points (guildBank*For) on the REAL Sim. The offline IWorld
// facet arm stays inert (pinned above); these entry points are how the
// authoritative server acts for a session's pid.
// ---------------------------------------------------------------------------

// The three Gilded Strongbox bursars (banker NPCs), one per town hub, and a
// slim world (the tests/bank.test.ts idiom): op tests need real bankers and
// terrain, not the full continent's ambient spawns.
const BANKERS = ['bursar_fernando', 'bursar_petra_vell', 'bursar_aldous_crane'] as const;
const GUILD_BANK_TEST_WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: Object.fromEntries(BANKERS.map((id) => [id, BUILTIN_WORLD.npcs[id]])),
  groundObjects: [],
};

const GUILD_ID = 7;

function moveToBanker(sim: Sim, pid = sim.playerId): Entity {
  let banker: Entity | null = null;
  for (const e of sim.entities.values()) {
    if (e.kind === 'npc' && e.templateId === BANKERS[0]) banker = e;
  }
  if (!banker) throw new Error('banker is not spawned in the world');
  const p = sim.entities.get(pid);
  if (!p) throw new Error(`missing player ${pid}`);
  p.pos = { ...banker.pos };
  p.prevPos = { ...p.pos };
  sim.rebucket(p);
  return banker;
}

function moveFarFromBankers(sim: Sim, pid = sim.playerId): void {
  const p = sim.entities.get(pid);
  if (!p) throw new Error(`missing player ${pid}`);
  p.pos = { x: 500, y: p.pos.y, z: 500 };
  p.prevPos = { ...p.pos };
  sim.rebucket(p);
}

// An officer standing at a banker with their guild's book loaded: the fully
// authorized baseline every dimension below degrades from one axis at a time.
// The default book is at guild level 2 (the bank open at 70 slots); pass level: 1
// for the closed-bank arms. purchasedSlots is only the escrow witness now.
function makeOfficerSim(
  opts: {
    rank?: GuildRank;
    treasury?: number;
    purchasedSlots?: number;
    level?: number;
    /** False: start with an EMPTY material vault (the book holds nothing). */
    fullVault?: boolean;
  } = {},
): Sim {
  const sim = new Sim({
    seed: 42,
    playerClass: 'warrior',
    autoEquip: false,
    world: GUILD_BANK_TEST_WORLD,
  });
  moveToBanker(sim);
  sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: opts.rank ?? 'officer' });
  // These suites drive the ORDINARY slots with materials (wolf_fang,
  // copper_ore). From guild level 2 a material fills the material vault first
  // (src/sim/guild_vault_store.ts), so the vault starts FULL for both at the
  // fixture's level and every unit deposited here reaches the slots.
  const full = opts.fullVault === false ? 0 : guildVaultCapacityForLevel(opts.level ?? 2);
  sim.loadGuildBank(GUILD_ID, {
    treasury: opts.treasury ?? 100_000,
    inventory: [],
    purchasedSlots: opts.purchasedSlots ?? 24,
    vault:
      full > 0
        ? [
            { itemId: 'copper_ore', count: full },
            { itemId: 'linen_scrap', count: full },
            { itemId: 'wolf_fang', count: full },
          ]
        : [],
  });
  sim.setGuildBankLevel(GUILD_ID, opts.level ?? 2);
  return sim;
}

const meta = (sim: Sim, pid = sim.playerId) => {
  const m = sim.players.get(pid);
  if (!m) throw new Error(`missing meta ${pid}`);
  return m;
};
const book = (sim: Sim) => {
  const b = sim.guildBanks.get(GUILD_ID);
  if (!b) throw new Error('missing guild book');
  return b;
};
const hasErr = (evs: { type: string; text?: string }[], text: string) =>
  evs.some((e) => e.type === 'error' && e.text === text);
const hasLog = (evs: { type: string; text?: string }[], text: string) =>
  evs.some((e) => e.type === 'log' && e.text === text);

// A full state fingerprint for no-mutation assertions: player purse+inventory
// plus the whole book. Any refusal path must leave it byte-identical.
function fingerprint(sim: Sim): string {
  return JSON.stringify({
    copper: meta(sim).copper,
    inventory: meta(sim).inventory,
    book: sim.guildBanks.get(GUILD_ID) ?? null,
  });
}

// Every op, invoked with well-formed arguments, so the shared refusal
// dimensions below run against ALL five ops rather than a sampled one.
const OPS: { name: string; run: (sim: Sim) => void }[] = [
  { name: 'guildBankDepositGoldFor', run: (sim) => sim.guildBankDepositGoldFor(sim.playerId, 10) },
  {
    name: 'guildBankWithdrawGoldFor',
    run: (sim) => sim.guildBankWithdrawGoldFor(sim.playerId, 10),
  },
  { name: 'guildBankDepositFor', run: (sim) => sim.guildBankDepositFor(sim.playerId, 0, 1) },
  { name: 'guildBankWithdrawFor', run: (sim) => sim.guildBankWithdrawFor(sim.playerId, 0, 1) },
];

describe('guild bank ops: the shared refusal dimensions (every op, one axis at a time)', () => {
  it('dead: every op is silently inert (the market/mail town-service idiom)', () => {
    for (const op of OPS) {
      const sim = makeOfficerSim();
      sim.addItem('wolf_fang', 3);
      book(sim).inventory.push({ itemId: 'wolf_fang', count: 2 });
      const p = sim.entities.get(sim.playerId);
      if (!p) throw new Error('missing player');
      p.dead = true;
      const before = fingerprint(sim);
      sim.drainEvents();
      op.run(sim);
      expect(fingerprint(sim), op.name).toBe(before);
      expect(sim.drainEvents(), op.name).toEqual([]);
    }
  });

  it('out of range: every op refuses with the banker-distance error and mutates nothing', () => {
    for (const op of OPS) {
      const sim = makeOfficerSim();
      sim.addItem('wolf_fang', 3);
      book(sim).inventory.push({ itemId: 'wolf_fang', count: 2 });
      moveFarFromBankers(sim);
      const before = fingerprint(sim);
      sim.drainEvents();
      op.run(sim);
      expect(fingerprint(sim), op.name).toBe(before);
      expect(hasErr(sim.drainEvents(), 'You are too far from the banker.'), op.name).toBe(true);
    }
  });

  it('no guild: every op refuses with the no-guild error and mutates nothing', () => {
    for (const op of OPS) {
      const sim = makeOfficerSim();
      sim.addItem('wolf_fang', 3);
      book(sim).inventory.push({ itemId: 'wolf_fang', count: 2 });
      sim.setPlayerGuildMembership(sim.playerId, null);
      const before = fingerprint(sim);
      sim.drainEvents();
      op.run(sim);
      expect(fingerprint(sim), op.name).toBe(before);
      expect(
        hasErr(sim.drainEvents(), 'You must be in a guild to use the guild bank.'),
        op.name,
      ).toBe(true);
    }
  });

  it('member rank: every op refuses with the officer-gate error and mutates nothing', () => {
    for (const op of OPS) {
      const sim = makeOfficerSim({ rank: 'member' });
      sim.addItem('wolf_fang', 3);
      book(sim).inventory.push({ itemId: 'wolf_fang', count: 2 });
      const before = fingerprint(sim);
      sim.drainEvents();
      op.run(sim);
      expect(fingerprint(sim), op.name).toBe(before);
      expect(
        hasErr(sim.drainEvents(), 'Your guild rank does not allow that in the guild bank.'),
        op.name,
      ).toBe(true);
    }
  });

  it('unloaded book: every op is silently inert (host wiring state, not a player error)', () => {
    for (const op of OPS) {
      const sim = new Sim({
        seed: 42,
        playerClass: 'warrior',
        autoEquip: false,
        world: GUILD_BANK_TEST_WORLD,
      });
      moveToBanker(sim);
      sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'officer' });
      sim.addItem('wolf_fang', 3);
      const copperBefore = meta(sim).copper;
      const invBefore = JSON.stringify(meta(sim).inventory);
      sim.drainEvents();
      op.run(sim);
      expect(sim.guildBanks.size, op.name).toBe(0);
      expect(meta(sim).copper, op.name).toBe(copperBefore);
      expect(JSON.stringify(meta(sim).inventory), op.name).toBe(invBefore);
      expect(sim.drainEvents(), op.name).toEqual([]);
    }
  });

  it('leader rank passes the officer-plus gate on every op (the positive arm)', () => {
    const sim = makeOfficerSim({ rank: 'leader', treasury: 100_000 });
    meta(sim).copper = 5_000;
    sim.drainEvents();
    sim.guildBankDepositGoldFor(sim.playerId, 2_000);
    expect(book(sim).treasury).toBe(102_000);
    sim.guildBankWithdrawGoldFor(sim.playerId, 500);
    expect(book(sim).treasury).toBe(101_500);
    sim.addItem('wolf_fang', 3);
    sim.guildBankDepositFor(
      sim.playerId,
      meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang'),
    );
    expect(book(sim).inventory).toEqual([
      { itemId: 'wolf_fang', count: 3, materialSources: [{ source: {}, count: 3 }] },
    ]);
    sim.guildBankWithdrawFor(sim.playerId, 0, 1);
    // Conservation is exact on a partial withdraw: the bucket follows the units.
    expect(book(sim).inventory).toEqual([
      { itemId: 'wolf_fang', count: 2, materialSources: [{ source: {}, count: 2 }] },
    ]);
  });
});

describe('guildBankDepositGoldFor / guildBankWithdrawGoldFor', () => {
  it('malformed amounts are silently inert on both gold ops (shape, the cheat/desync arm)', () => {
    const sim = makeOfficerSim();
    meta(sim).copper = 10_000;
    const before = fingerprint(sim);
    sim.drainEvents();
    for (const bad of [0, -5, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
      sim.guildBankDepositGoldFor(sim.playerId, bad);
      sim.guildBankWithdrawGoldFor(sim.playerId, bad);
    }
    expect(fingerprint(sim)).toBe(before);
    expect(sim.drainEvents()).toEqual([]);
  });

  it('deposit refuses when the player lacks the copper, mutating nothing', () => {
    const sim = makeOfficerSim();
    meta(sim).copper = 999;
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositGoldFor(sim.playerId, 1_000);
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), 'Not enough money.')).toBe(true);
  });

  it('deposit refuses past the treasury cap and accepts exactly to it (never truncates)', () => {
    const sim = makeOfficerSim({ treasury: 999_999_000 });
    meta(sim).copper = 5_000;
    sim.drainEvents();
    // 999_999_000 + 1_001 would end at 1_000_000_001 > 1e9: refused whole.
    sim.guildBankDepositGoldFor(sim.playerId, 1_001);
    expect(book(sim).treasury).toBe(999_999_000);
    expect(meta(sim).copper).toBe(5_000);
    expect(hasErr(sim.drainEvents(), 'The guild treasury cannot hold that much.')).toBe(true);
    // Exactly to the cap (1e9, the state.md literal) is allowed.
    sim.guildBankDepositGoldFor(sim.playerId, 1_000);
    expect(book(sim).treasury).toBe(1_000_000_000);
    expect(meta(sim).copper).toBe(4_000);
  });

  it('deposit moves the copper atomically and emits the formatted notice', () => {
    const sim = makeOfficerSim({ treasury: 0 });
    meta(sim).copper = 50_007;
    sim.drainEvents();
    sim.guildBankDepositGoldFor(sim.playerId, 30_507); // 3g 5s 7c
    expect(meta(sim).copper).toBe(19_500);
    expect(book(sim).treasury).toBe(30_507);
    expect(hasLog(sim.drainEvents(), 'You deposit 3g 5s 7c into the guild treasury.')).toBe(true);
  });

  it('withdraw refuses when the treasury does not hold the amount, mutating nothing', () => {
    const sim = makeOfficerSim({ treasury: 999 });
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankWithdrawGoldFor(sim.playerId, 1_000);
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), 'The guild treasury does not hold that much.')).toBe(true);
  });

  it('withdraw refuses when it would overflow the player purse past the safe-integer bound', () => {
    const sim = makeOfficerSim({ treasury: 1_000 });
    meta(sim).copper = Number.MAX_SAFE_INTEGER - 500;
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankWithdrawGoldFor(sim.playerId, 501);
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), 'You cannot carry that much money.')).toBe(true);
    // Exactly to the bound is allowed: the refusal is a bound, not a fudge.
    sim.guildBankWithdrawGoldFor(sim.playerId, 500);
    expect(meta(sim).copper).toBe(Number.MAX_SAFE_INTEGER);
    expect(book(sim).treasury).toBe(500);
  });

  it('withdraw moves the copper atomically and emits the formatted notice', () => {
    const sim = makeOfficerSim({ treasury: 100_000 });
    meta(sim).copper = 100;
    sim.drainEvents();
    sim.guildBankWithdrawGoldFor(sim.playerId, 12_034); // 1g 20s 34c
    expect(meta(sim).copper).toBe(12_134);
    expect(book(sim).treasury).toBe(87_966);
    expect(hasLog(sim.drainEvents(), 'You withdraw 1g 20s 34c from the guild treasury.')).toBe(
      true,
    );
  });

  it('gold round trips conserve total copper (deposit then withdraw)', () => {
    const sim = makeOfficerSim({ treasury: 40_000 });
    meta(sim).copper = 60_000;
    const total = () => meta(sim).copper + book(sim).treasury;
    expect(total()).toBe(100_000);
    sim.guildBankDepositGoldFor(sim.playerId, 25_000);
    expect(total()).toBe(100_000);
    sim.guildBankWithdrawGoldFor(sim.playerId, 55_000);
    expect(total()).toBe(100_000);
    expect(meta(sim).copper).toBe(90_000);
    expect(book(sim).treasury).toBe(10_000);
  });
});

describe('guildBankDepositFor / guildBankWithdrawFor (items)', () => {
  it('round-trips a permanent loot quality descriptor through deposit, save, reload, withdraw', () => {
    // The guild bank is the third persisted container (bags and the personal
    // bank are pinned in tests/loot_quality_transfers.test.ts): the same load
    // sanitizer keeps the exact descriptor, never re-rolls or merges it.
    const lootQuality = {
      version: 1 as const,
      tier: 3 as const,
      weights: [4, 900, 200, 6, 7] as [number, number, number, number, number],
    };
    const sim = makeOfficerSim();
    expect(ITEMS.greyjaw_hide_boots.soulbound).toBeFalsy(); // fixture guard
    sim.addItemInstance('greyjaw_hide_boots', { lootQuality: structuredClone(lootQuality) });
    sim.guildBankDepositFor(
      sim.playerId,
      meta(sim).inventory.findIndex((s) => s.itemId === 'greyjaw_hide_boots'),
    );
    expect(meta(sim).inventory.some((s) => s.itemId === 'greyjaw_hide_boots')).toBe(false);
    expect(book(sim).inventory[0]).toEqual({
      itemId: 'greyjaw_hide_boots',
      count: 1,
      instance: { lootQuality },
    });
    const save = JSON.parse(JSON.stringify(sim.serializeGuildBank(GUILD_ID)));
    // A fresh boot loads the saved book once (makeOfficerSim would already
    // have loaded an empty one for this guild).
    const restored = new Sim({
      seed: 42,
      playerClass: 'warrior',
      autoEquip: false,
      world: GUILD_BANK_TEST_WORLD,
    });
    moveToBanker(restored);
    restored.setPlayerGuildMembership(restored.playerId, { guildId: GUILD_ID, rank: 'officer' });
    restored.loadGuildBank(GUILD_ID, save);
    expect(book(restored).inventory[0].instance).toEqual({ lootQuality });
    restored.guildBankWithdrawFor(restored.playerId, 0, 1);
    expect(book(restored).inventory).toHaveLength(0);
    const withdrawn = meta(restored).inventory.find((s) => s.itemId === 'greyjaw_hide_boots');
    expect(withdrawn?.instance).toEqual({ lootQuality });
    // The withdrawn copy is its own object: editing it never reaches the save.
    withdrawn!.instance!.lootQuality!.weights[1] = 1;
    expect(save.inventory[0].instance).toEqual({ lootQuality });
  });

  it('refuses quest items with the GUILD-worded error, never the personal-bank line', () => {
    const sim = makeOfficerSim();
    meta(sim).inventory.push({ itemId: 'boar_hide', count: 2 }); // kind: 'quest'
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositFor(
      sim.playerId,
      meta(sim).inventory.findIndex((s) => s.itemId === 'boar_hide'),
    );
    expect(fingerprint(sim)).toBe(before);
    const evs = sim.drainEvents();
    expect(hasErr(evs, 'You cannot store quest items in the guild bank.')).toBe(true);
    // Decisive negative: the personal bank's line must NOT be what the guild
    // pane shows (it names the wrong bank, the defect this arm fixes).
    expect(hasErr(evs, 'You cannot store quest items in the bank.')).toBe(false);
  });

  // The guild bank is an ANONYMOUS EXCHANGE PIPE (officer A deposits, officer B
  // withdraws), so it carries the full market/mail pipe policy, not the
  // personal bank's self-storage quest-only rule: one decisive negative test
  // per dimension, on the deposit side AND the tampered-book withdraw side.
  it('refuses soulbound items on deposit (the anonymous-pipe policy), mutating nothing', () => {
    const sim = makeOfficerSim();
    expect(ITEMS.final_argument_greatblade.soulbound).toBe(true); // fixture guard
    meta(sim).inventory.push({ itemId: 'final_argument_greatblade', count: 1 });
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositFor(
      sim.playerId,
      meta(sim).inventory.findIndex((s) => s.itemId === 'final_argument_greatblade'),
    );
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), 'You cannot store soulbound items in the guild bank.')).toBe(
      true,
    );
  });

  it('refuses noMarketList items on deposit, mutating nothing', () => {
    const sim = makeOfficerSim();
    expect(ITEMS.riding_training.noMarketList).toBe(true); // fixture guard
    meta(sim).inventory.push({ itemId: 'riding_training', count: 1 });
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositFor(
      sim.playerId,
      meta(sim).inventory.findIndex((s) => s.itemId === 'riding_training'),
    );
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), 'That item cannot be stored in the guild bank.')).toBe(true);
  });

  // Rift Essence (rift forge currency) deliberately does NOT carry noMarketList
  // (content/rift/items.ts): unlike the personal riftbound rings, it is boss
  // loot bound by the ranked portal spawn cadence, not a re-grantable faucet,
  // so it rides every anonymous pipe, guild bank included.
  it('permits Rift Essence: forge currency, not the personal rift gear the pipe policy blocks', () => {
    const sim = makeOfficerSim();
    expect(ITEMS[RIFT_ESSENCE_ITEM_ID]?.noMarketList).toBeUndefined(); // fixture guard
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 5);
    sim.drainEvents();
    sim.guildBankDepositFor(
      sim.playerId,
      meta(sim).inventory.findIndex((s) => s.itemId === RIFT_ESSENCE_ITEM_ID),
    );
    expect(hasErr(sim.drainEvents(), 'That item cannot be stored in the guild bank.')).toBe(false);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID, sim.playerId)).toBe(0);
    expect(
      book(sim).inventory.some((s) => s.itemId === RIFT_ESSENCE_ITEM_ID && s.count === 5),
    ).toBe(true);

    sim.drainEvents();
    sim.guildBankWithdrawFor(
      sim.playerId,
      book(sim).inventory.findIndex((s) => s.itemId === RIFT_ESSENCE_ITEM_ID),
    );
    expect(hasErr(sim.drainEvents(), 'That item cannot be withdrawn from the guild bank.')).toBe(
      false,
    );
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID, sim.playerId)).toBe(5);
    expect(book(sim).inventory.some((s) => s.itemId === RIFT_ESSENCE_ITEM_ID)).toBe(false);
  });

  it('refuses transfer-locked copies on deposit: bound (boundTo) and armed (bindOnTrade)', () => {
    for (const instance of [{ boundTo: 424242 }, { bindOnTrade: true }]) {
      const sim = makeOfficerSim();
      meta(sim).inventory.push({ itemId: 'wolf_fang', count: 1, instance: { ...instance } });
      const before = fingerprint(sim);
      sim.drainEvents();
      sim.guildBankDepositFor(sim.playerId, meta(sim).inventory.length - 1);
      expect(fingerprint(sim), JSON.stringify(instance)).toBe(before);
      expect(
        hasErr(sim.drainEvents(), 'That item cannot be stored in the guild bank.'),
        JSON.stringify(instance),
      ).toBe(true);
    }
  });

  it('refuses the pipe policy on WITHDRAW too: a tampered book cannot complete a transfer', () => {
    // Deposits keep these out, so only a tampered/legacy Phase 3 row can hold
    // one; the copy must stay dormant in the book, never reach another player.
    const sim = makeOfficerSim();
    book(sim).inventory.push(
      { itemId: 'final_argument_greatblade', count: 1 }, // soulbound def
      { itemId: 'wolf_fang', count: 1, instance: { boundTo: 424242 } }, // bound copy
    );
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankWithdrawFor(sim.playerId, 0);
    sim.guildBankWithdrawFor(sim.playerId, 1);
    expect(fingerprint(sim)).toBe(before);
    const evs = sim.drainEvents();
    // The WITHDRAW direction speaks its own line: telling an officer they
    // "cannot store" a copy already sitting in the book is simply wrong.
    expect(hasErr(evs, 'That item cannot be withdrawn from the guild bank.')).toBe(true);
    expect(hasErr(evs, 'You cannot store soulbound items in the guild bank.')).toBe(false);
    expect(hasErr(evs, 'That item cannot be stored in the guild bank.')).toBe(false);
  });

  it('refuses every pipe dimension on WITHDRAW, not just the two sampled ones', () => {
    // guildBankPipeRefusal is shared, but the WITHDRAW call site is its own
    // line: sweep all four dimensions through it so a dropped call or a
    // reordered early return on this arm reddens here.
    const sim = makeOfficerSim();
    const questItemId = Object.keys(ITEMS).find((id) => ITEMS[id]?.kind === 'quest');
    const noListId = Object.keys(ITEMS).find(
      (id) => ITEMS[id]?.noMarketList && ITEMS[id]?.kind !== 'quest' && !ITEMS[id]?.soulbound,
    );
    if (!questItemId || !noListId) throw new Error('missing pipe-policy fixtures');
    // Every dimension refuses with the ONE withdraw-direction line (the wording
    // is direction-aware, the refusal set is not).
    const out = 'That item cannot be withdrawn from the guild bank.';
    const rows: { slot: Record<string, unknown>; err: string }[] = [
      { slot: { itemId: questItemId, count: 1 }, err: out },
      { slot: { itemId: 'final_argument_greatblade', count: 1 }, err: out },
      { slot: { itemId: noListId, count: 1 }, err: out },
      { slot: { itemId: 'wolf_fang', count: 1, instance: { boundTo: 424242 } }, err: out },
      { slot: { itemId: 'wolf_fang', count: 1, instance: { bindOnTrade: true } }, err: out },
    ];
    for (const [i, row] of rows.entries()) {
      book(sim).inventory.push(row.slot as never);
      const before = fingerprint(sim);
      sim.drainEvents();
      sim.guildBankWithdrawFor(sim.playerId, i);
      expect(fingerprint(sim), JSON.stringify(row.slot)).toBe(before);
      expect(hasErr(sim.drainEvents(), row.err), JSON.stringify(row.slot)).toBe(true);
    }
  });

  it('the pipe refusal set is direction-independent; only the wording moves', () => {
    // The dormant predicate every reader shares is `!== null`, so the two
    // directions must agree slot for slot even though they word it differently.
    const questItemId = Object.keys(ITEMS).find((id) => ITEMS[id]?.kind === 'quest');
    if (!questItemId) throw new Error('missing quest fixture');
    const refused = [
      { itemId: questItemId, count: 1 },
      { itemId: 'final_argument_greatblade', count: 1 },
      { itemId: 'riding_training', count: 1 },
      { itemId: 'wolf_fang', count: 1, instance: { boundTo: 424242 } },
      { itemId: 'wolf_fang', count: 1, instance: { bindOnTrade: true } },
    ];
    for (const slot of refused) {
      const dep = guildBankPipeRefusal(slot);
      const wit = guildBankPipeRefusal(slot, 'withdraw');
      expect(dep, JSON.stringify(slot)).not.toBeNull();
      expect(wit, JSON.stringify(slot)).not.toBeNull();
      expect(wit, JSON.stringify(slot)).toBe('That item cannot be withdrawn from the guild bank.');
      expect(dep, JSON.stringify(slot)).not.toBe(wit);
    }
    // A plain copy is allowed BOTH ways (the vacuity guard).
    expect(guildBankPipeRefusal({ itemId: 'wolf_fang', count: 1 })).toBeNull();
    expect(guildBankPipeRefusal({ itemId: 'wolf_fang', count: 1 }, 'withdraw')).toBeNull();
  });

  it('a malformed count is silently inert on both item ops (never grants free units)', () => {
    const sim = makeOfficerSim();
    sim.addItem('wolf_fang', 3);
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 3 });
    const depositIndex = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    // Over-count is the one that would mint units if the guard were lost.
    for (const badCount of [0, -1, 99, Number.NaN, Number.POSITIVE_INFINITY]) {
      const before = fingerprint(sim);
      sim.drainEvents();
      sim.guildBankDepositFor(sim.playerId, depositIndex, badCount);
      sim.guildBankWithdrawFor(sim.playerId, 0, badCount);
      expect(fingerprint(sim), String(badCount)).toBe(before);
      expect(sim.drainEvents(), String(badCount)).toEqual([]);
    }
    // A fractional count on a MATERIAL is REFUSED, inert, not floored: the
    // shared take validates the requested quantity as a positive safe integer
    // before it will split provenance, and a request the model cannot honour
    // exactly moves nothing rather than silently moving a different amount.
    // Still the shared moveBetweenContainers contract the personal bank rides,
    // so the two containers cannot drift; what changed is the contract, for
    // both, on materials only.
    const beforeFraction = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositFor(sim.playerId, depositIndex, 1.5);
    expect(fingerprint(sim)).toBe(beforeFraction);
    expect(sim.drainEvents()).toEqual([]);
    expect(book(sim).inventory.find((s) => s.itemId === 'wolf_fang')?.count).toBe(3);
    expect(meta(sim).inventory.find((s) => s.itemId === 'wolf_fang')?.count).toBe(3);
  });

  it('a fractional count still FLOORS on the legacy (non-material) arm', () => {
    // The other half of the contract above, kept live so the two arms cannot
    // silently converge: a non-material fungible has no per-unit provenance to
    // split, so it keeps the pre-material flooring moveBetweenContainers has
    // always applied.
    const sim = makeOfficerSim();
    expect(isMaterialItemId(NON_MATERIAL_SIM)).toBe(false);
    expect(isStackProvenanceItemId(NON_MATERIAL_SIM)).toBe(false);
    // Premise: the anonymous-pipe policy passes it, so the capacity/count arm
    // is what answers rather than a refusal upstream of it.
    expect(guildBankPipeRefusal({ itemId: NON_MATERIAL_SIM, count: 1 })).toBeNull();
    sim.addItem(NON_MATERIAL_SIM, 3);
    sim.drainEvents();
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === NON_MATERIAL_SIM);
    // Read the carried count rather than assuming it: the starting kit is not
    // this test's fixture, and the claim is the DELTA, not the total.
    const carried = meta(sim).inventory[idx]?.count ?? 0;
    expect(carried).toBeGreaterThan(1);
    sim.guildBankDepositFor(sim.playerId, idx, 1.5);
    expect(book(sim).inventory.find((s) => s.itemId === NON_MATERIAL_SIM)?.count).toBe(1);
    expect(meta(sim).inventory.find((s) => s.itemId === NON_MATERIAL_SIM)?.count).toBe(carried - 1);
  });

  it('un-credits a collect objective on deposit and re-credits it on withdraw', () => {
    // Every content collect item is quest-kind today (and the pipe policy
    // denies those), so the onInventoryChangedForQuests wiring is defensive
    // for future content; pin it with a synthetic collect quest over a plain
    // fungible (the tests/bank.test.ts idiom).
    const sim = makeOfficerSim();
    const m = meta(sim);
    QUESTS.__guild_bank_uncredit = {
      ...QUESTS.q_widows,
      id: '__guild_bank_uncredit',
      objectives: [{ type: 'collect', itemId: 'wolf_fang', count: 5, label: 'Wolf Fang' }],
    };
    try {
      m.questLog.set('__guild_bank_uncredit', {
        questId: '__guild_bank_uncredit',
        counts: [0],
        state: 'active',
      });
      sim.addItem('wolf_fang', 5); // the add-side recompute credits and readies it
      expect(m.questLog.get('__guild_bank_uncredit')).toMatchObject({
        counts: [5],
        state: 'ready',
      });
      sim.guildBankDepositFor(
        sim.playerId,
        m.inventory.findIndex((s) => s.itemId === 'wolf_fang'),
      );
      expect(m.questLog.get('__guild_bank_uncredit')).toMatchObject({
        counts: [0],
        state: 'active',
      });
      sim.guildBankWithdrawFor(sim.playerId, 0);
      expect(m.questLog.get('__guild_bank_uncredit')).toMatchObject({
        counts: [5],
        state: 'ready',
      });
    } finally {
      delete QUESTS.__guild_bank_uncredit;
    }
  });

  it('an out-of-bounds or non-integer slot index is silently inert on both item ops', () => {
    const sim = makeOfficerSim();
    sim.addItem('wolf_fang', 2);
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 2 });
    const before = fingerprint(sim);
    sim.drainEvents();
    for (const bad of [-1, 99, 0.5, Number.NaN]) {
      sim.guildBankDepositFor(sim.playerId, bad);
      sim.guildBankWithdrawFor(sim.playerId, bad);
    }
    expect(fingerprint(sim)).toBe(before);
    expect(sim.drainEvents()).toEqual([]);
  });

  it('deposit refuses when the guild bank is full, mutating nothing', () => {
    const sim = makeOfficerSim();
    // Fill all 70 level-2 slots with non-mergeable instanced singles.
    for (let i = 0; i < guildBankSlotsForLevel(2); i++) {
      book(sim).inventory.push({ itemId: 'wolf_fang', count: 1, instance: { signer: `S${i}` } });
    }
    sim.addItem('linen_scrap', 1);
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositFor(
      sim.playerId,
      meta(sim).inventory.findIndex((s) => s.itemId === 'linen_scrap'),
    );
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), 'The guild bank is full.')).toBe(true);
  });

  it('deposit against a level 1 (0-capacity) bank refuses cleanly, mutating nothing', () => {
    // The new-guild default: level 1, no item slots. The level gate refuses
    // with the closed-bank line; nothing is minted or lost.
    const sim = makeOfficerSim({ purchasedSlots: 0, level: 1 });
    sim.addItem('linen_scrap', 1);
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositFor(
      sim.playerId,
      meta(sim).inventory.findIndex((s) => s.itemId === 'linen_scrap'),
    );
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), 'The guild bank opens at guild level 2.')).toBe(true);
    // The mirror: a withdraw against the empty 0-capacity book is silently
    // inert (no slot exists to name), the out-of-bounds shape arm.
    sim.drainEvents();
    sim.guildBankWithdrawFor(sim.playerId, 0);
    expect(fingerprint(sim)).toBe(before);
    expect(sim.drainEvents()).toEqual([]);
  });

  it('withdraw refuses when the bags are full, mutating nothing', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'linen_scrap', count: 1 });
    const m = meta(sim);
    const cap = bagCapacity(m.bags);
    while (m.inventory.length < cap) {
      m.inventory.push({
        itemId: 'wolf_fang',
        count: 1,
        instance: { signer: `B${m.inventory.length}` },
      });
    }
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankWithdrawFor(sim.playerId, 0);
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), 'Your bags are full.')).toBe(true);
  });

  it('a granularity deposit refusal gets its own line, never "The guild bank is full."', () => {
    // The personal-bank deposit arm's discrimination, mirrored: a hand-shaped
    // multi-unit charges stack (every sim-built charges slot is count 1)
    // against a book with ONE free slot. One unit would land; three cannot,
    // and "full" would lie about the free slot on screen. Charges are not a
    // per-copy transfer lock, so the pipe policy passes and the capacity gate
    // is the arm that answers.
    //
    // The stack is a NON-material, matching the personal bank's twin arm
    // (tests/bank.test.ts) and for its reason: a charges payload is genuinely
    // indivisible there, which is what makes "cannot be split" the honest line.
    // A MATERIAL's units really are divisible, so this state answers as pool
    // exhaustion on that arm and running this one on a material would assert
    // the wrong contract.
    const sim = makeOfficerSim();
    expect(isMaterialItemId(NON_MATERIAL_SIM)).toBe(false);
    expect(isStackProvenanceItemId(NON_MATERIAL_SIM)).toBe(false);
    for (let i = 0; i < guildBankSlotsForLevel(2) - 1; i++) {
      book(sim).inventory.push({ itemId: 'wolf_fang', count: 1, instance: { signer: `S${i}` } });
    }
    meta(sim).inventory.push({
      itemId: NON_MATERIAL_SIM,
      count: 3,
      instance: { charges: { heal: 2 } },
    });
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositFor(sim.playerId, meta(sim).inventory.length - 1);
    expect(fingerprint(sim)).toBe(before);
    const evs = sim.drainEvents();
    expect(hasErr(evs, 'That stack cannot be split to fit the space left in the guild bank.')).toBe(
      true,
    );
    expect(hasErr(evs, 'The guild bank is full.')).toBe(false);
  });

  it('a MERGEABLE over-cap deposit short of slots gets the full line, never the split line', () => {
    // The emit boundary of the mergeable gate, personal-bank twin in
    // tests/bank.test.ts: a hand-shaped over-stackSize MERGEABLE instanced
    // stack (signer payloads merge; only the load clamp keeps sim-built
    // stacks at or under cap) against a book with free slots, but too few.
    // The gate reads the shortfall as pool exhaustion ('space'), so the
    // deposit names the full book and must NOT claim the stack cannot be
    // split: a later re-widening of the granularity cause cannot silently
    // restore the wrong literal here.
    // The filler is a DIFFERENT material id, deliberately. Differently signed
    // units of the SAME material now share a stack (a signer is provenance, not
    // identity), so 22 signed wolf_fang slots would absorb this stack instead of
    // refusing it and the arm would test nothing. A distinct material id cannot
    // merge with it, so the shortfall is still real slots.
    const sim = makeOfficerSim();
    for (let i = 0; i < guildBankSlotsForLevel(2) - 2; i++) {
      book(sim).inventory.push({ itemId: 'copper_ore', count: 1, instance: { signer: `S${i}` } });
    }
    meta(sim).inventory.push({ itemId: 'wolf_fang', count: 45, instance: { signer: 'Ana' } });
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositFor(sim.playerId, meta(sim).inventory.length - 1);
    expect(fingerprint(sim)).toBe(before);
    const evs = sim.drainEvents();
    expect(hasErr(evs, 'The guild bank is full.')).toBe(true);
    expect(hasErr(evs, 'That stack cannot be split to fit the space left in the guild bank.')).toBe(
      false,
    );
  });

  it('a granularity withdraw refusal gets the bags-direction line, never "bags are full"', () => {
    // The mirror into the officer's bags: the hand-shaped charges stack sits
    // in the book, the bags keep ONE free slot, and the refusal names the
    // stack's indivisibility rather than claiming the bags are full. A
    // NON-material for the same reason the deposit twin above uses one: only
    // there is "cannot be split" the honest line.
    const sim = makeOfficerSim();
    book(sim).inventory.push({
      itemId: NON_MATERIAL_SIM,
      count: 3,
      instance: { charges: { heal: 2 } },
    });
    const m = meta(sim);
    const cap = bagCapacity(m.bags);
    while (m.inventory.length < cap - 1) {
      m.inventory.push({
        itemId: 'wolf_fang',
        count: 1,
        instance: { signer: `B${m.inventory.length}` },
      });
    }
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankWithdrawFor(sim.playerId, 0);
    expect(fingerprint(sim)).toBe(before);
    const evs = sim.drainEvents();
    expect(hasErr(evs, 'That stack cannot be split to fit the space left in your bags.')).toBe(
      true,
    );
    expect(hasErr(evs, 'Your bags are full.')).toBe(false);
  });

  it('a MERGEABLE over-cap withdraw short of slots gets the bags-full line, never the split line', () => {
    // The deposit arm's mergeable negative (above), mirrored at the withdraw
    // emit boundary: a hand-shaped over-stackSize MERGEABLE instanced stack
    // (signer payloads merge; only the load clamp keeps sim-built stacks at
    // or under cap) in the book, against bags with free slots, but too few
    // (45 needs 20+20+5: three slots, two exist). The gate reads the
    // shortfall as pool exhaustion, so the withdraw must emit the pool-honest
    // full line and must NOT claim the stack cannot be split: a later
    // re-widening of the granularity cause cannot silently restore the wrong
    // literal on this arm. The bag filler carries DISTINCT signer payloads,
    // so nothing tops up and the three fresh slots stay the only landing.
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 45, instance: { signer: 'Ana' } });
    const m = meta(sim);
    const cap = bagCapacity(m.bags);
    // A DIFFERENT material id fills the bags (the deposit twin's reasoning):
    // differently signed units of the same material merge now, so wolf_fang
    // fillers would top up and the withdrawal would land. Each push adds one
    // slot unconditionally, so the loop still terminates; growing the bags with
    // a merging add would not.
    while (m.inventory.length < cap - 2) {
      m.inventory.push({
        itemId: 'copper_ore',
        count: 1,
        instance: { signer: `B${m.inventory.length}` },
      });
    }
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankWithdrawFor(sim.playerId, 0);
    expect(fingerprint(sim)).toBe(before);
    const evs = sim.drainEvents();
    expect(hasErr(evs, 'Your bags are full.')).toBe(true);
    expect(hasErr(evs, 'That stack cannot be split to fit the space left in your bags.')).toBe(
      false,
    );
  });

  it('deposits a partial count, decrements the source, and emits the item notice', () => {
    const sim = makeOfficerSim();
    sim.addItem('wolf_fang', 10);
    sim.drainEvents();
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    sim.guildBankDepositFor(sim.playerId, idx, 4);
    expect(meta(sim).inventory.find((s) => s.itemId === 'wolf_fang')?.count).toBe(6);
    // 4 of the 10 units move, and their bucket moves with them: 4 here, 6 left
    // behind, no unit and no descriptor invented or lost.
    expect(book(sim).inventory).toEqual([
      { itemId: 'wolf_fang', count: 4, materialSources: [{ source: {}, count: 4 }] },
    ]);
    expect(meta(sim).inventory.find((s) => s.itemId === 'wolf_fang')?.materialSources).toEqual([
      { source: {}, count: 6 },
    ]);
    expect(
      hasLog(sim.drainEvents(), `You deposit ${ITEMS.wolf_fang.name} into the guild bank.`),
    ).toBe(true);
  });

  it('withdraws a partial count back into the bags and emits the item notice', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 5 });
    sim.drainEvents();
    sim.guildBankWithdrawFor(sim.playerId, 0, 2);
    expect(book(sim).inventory).toEqual([
      { itemId: 'wolf_fang', count: 3, materialSources: [{ source: {}, count: 3 }] },
    ]);
    expect(meta(sim).inventory.find((s) => s.itemId === 'wolf_fang')?.count).toBe(2);
    expect(
      hasLog(sim.drainEvents(), `You withdraw ${ITEMS.wolf_fang.name} from the guild bank.`),
    ).toBe(true);
  });

  it('a NON-material instanced stack moves WHOLE regardless of the requested count', () => {
    // The indivisibility control, kept on an item the material model does not
    // own: a per-copy payload cannot be split from its units, so a partial
    // request still moves the whole slot.
    const sim = makeOfficerSim();
    const payload = { signer: 'Ana' };
    expect(isMaterialItemId(NON_MATERIAL_SIM)).toBe(false);
    expect(isStackProvenanceItemId(NON_MATERIAL_SIM)).toBe(false);
    meta(sim).inventory.push({ itemId: NON_MATERIAL_SIM, count: 3, instance: { ...payload } });
    const idx = meta(sim).inventory.findIndex((s) => s.instance?.signer === 'Ana');
    sim.guildBankDepositFor(sim.playerId, idx, 1); // partial request: still all 3
    expect(meta(sim).inventory.some((s) => s.instance?.signer === 'Ana')).toBe(false);
    expect(book(sim).inventory).toEqual([
      { itemId: NON_MATERIAL_SIM, count: 3, instance: payload },
    ]);
    sim.guildBankWithdrawFor(sim.playerId, 0, 1); // and back, whole again
    expect(book(sim).inventory).toEqual([]);
    expect(meta(sim).inventory.find((s) => s.instance?.signer === 'Ana')).toEqual({
      itemId: NON_MATERIAL_SIM,
      count: 3,
      instance: payload,
    });
  });

  it('a SIGNED material stack splits per unit, carrying its exact bucket both ways', () => {
    // The other side of the same rule, and why the control above had to move: a
    // signer on a MATERIAL is provenance, not per-copy identity, so the stack IS
    // divisible and each half keeps the exact units it owns. Conservation is
    // exact across the split (1 + 2 = 3) and no gatherer is invented for it.
    const sim = makeOfficerSim();
    meta(sim).inventory.push({ itemId: 'wolf_fang', count: 3, instance: { signer: 'Ana' } });
    const idx = meta(sim).inventory.findIndex((s) => s.instance?.signer === 'Ana');
    sim.guildBankDepositFor(sim.playerId, idx, 1);
    expect(book(sim).inventory).toEqual([
      { itemId: 'wolf_fang', count: 1, materialSources: [{ source: { signer: 'Ana' }, count: 1 }] },
    ]);
    const kept = meta(sim).inventory.find(
      (s) => s.itemId === 'wolf_fang' && s.materialSources !== undefined,
    );
    expect(kept).toEqual({
      itemId: 'wolf_fang',
      count: 2,
      materialSources: [{ source: { signer: 'Ana' }, count: 2 }],
    });
    // The signer left the payload for the descriptor, in both halves.
    expect(meta(sim).inventory.some((s) => s.instance?.signer === 'Ana')).toBe(false);
    // Withdrawing the unit back restores the whole holding as ONE bucket.
    sim.guildBankWithdrawFor(sim.playerId, 0, 1);
    expect(book(sim).inventory).toEqual([]);
    expect(meta(sim).inventory.find((s) => s.itemId === 'wolf_fang')?.materialSources).toEqual([
      { source: { signer: 'Ana' }, count: 3 },
    ]);
  });

  it('a plain crafted stack keeps its craftedRecipeId marker across the round trip', () => {
    const sim = makeOfficerSim();
    meta(sim).inventory.push({ itemId: 'wolf_fang', count: 2, craftedRecipeId: 'r_test' });
    const idx = meta(sim).inventory.findIndex((s) => s.craftedRecipeId === 'r_test');
    sim.guildBankDepositFor(sim.playerId, idx);
    // The crafted marker is identity (it keeps this stack apart from an
    // unmarked one) and rides beside the composition, never instead of it.
    expect(book(sim).inventory).toEqual([
      {
        itemId: 'wolf_fang',
        count: 2,
        craftedRecipeId: 'r_test',
        materialSources: [{ source: {}, count: 2 }],
      },
    ]);
    sim.guildBankWithdrawFor(sim.playerId, 0);
    expect(book(sim).inventory).toEqual([]);
    expect(meta(sim).inventory.find((s) => s.craftedRecipeId === 'r_test')?.count).toBe(2);
  });

  it('refuses to deposit a LOCKED stack, mutating neither bags nor book', () => {
    // The lock pins a copy to its bag cell (inventory_order.ts), the personal
    // bank's rule; checked beside guildBankPipeRefusal, not inside it, because
    // that predicate also gates withdraw.
    const sim = makeOfficerSim();
    sim.addItem('wolf_fang', 20);
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    sim.setItemLocked('wolf_fang', true, sim.playerId, idx);
    const before = fingerprint(sim);
    sim.drainEvents();

    sim.guildBankDepositFor(sim.playerId, idx);

    expect(
      hasErr(sim.drainEvents(), 'That item is locked and cannot be stored in the guild bank.'),
    ).toBe(true);
    expect(fingerprint(sim)).toBe(before);
  });

  it('withdraws a legacy LOCKED book row as ONE carried stack, never one per unit', () => {
    // A book written before the deposit refusal can still hold a locked row;
    // the fresh-slot-sizing fix must still land it whole.
    const sim = makeOfficerSim();
    meta(sim).inventory.length = 0;
    book(sim).inventory.push({
      itemId: 'wolf_fang',
      count: 20,
      instance: { locked: true },
      materialSources: [{ source: {}, count: 20 }],
    });

    sim.guildBankWithdrawFor(sim.playerId, 0);

    const carried = meta(sim).inventory.filter((s) => s.itemId === 'wolf_fang');
    expect(carried).toHaveLength(1);
    expect(carried[0].count).toBe(20);
    expect(carried[0].instance).toEqual({ locked: true });
  });
});

describe('the guild level gate (level 1 is withdraw-only)', () => {
  const CLOSED = 'The guild bank opens at guild level 2.';

  it('level 1 refuses a deposit into a new slot, moving nothing', () => {
    const sim = makeOfficerSim({ level: 1 });
    sim.addItem('wolf_fang', 3);
    const before = fingerprint(sim);
    sim.drainEvents();
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    sim.guildBankDepositFor(sim.playerId, idx, 3);
    expect(fingerprint(sim)).toBe(before);
    expect(hasErr(sim.drainEvents(), CLOSED)).toBe(true);
  });

  it('level 1 refuses topping up an existing stack too (no slot needed, still closed)', () => {
    const sim = makeOfficerSim({ level: 1 });
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 2 });
    sim.addItem('wolf_fang', 3);
    const before = fingerprint(sim);
    sim.drainEvents();
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    sim.guildBankDepositFor(sim.playerId, idx, 1);
    expect(fingerprint(sim)).toBe(before);
    expect(book(sim).inventory).toEqual([{ itemId: 'wolf_fang', count: 2 }]);
    expect(hasErr(sim.drainEvents(), CLOSED)).toBe(true);
  });

  it('level 1 still lets an officer withdraw what the book holds', () => {
    const sim = makeOfficerSim({ level: 1 });
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 2 });
    sim.drainEvents();
    sim.guildBankWithdrawFor(sim.playerId, 0, 2);
    expect(book(sim).inventory).toEqual([]);
    expect(meta(sim).inventory.some((s) => s.itemId === 'wolf_fang' && s.count === 2)).toBe(true);
    expect(hasErr(sim.drainEvents(), CLOSED)).toBe(false);
  });

  it('level 1 leaves the gold ops open (the treasury is not the item store)', () => {
    const sim = makeOfficerSim({ level: 1, treasury: 1_000 });
    meta(sim).copper = 5_000;
    sim.guildBankDepositGoldFor(sim.playerId, 2_000);
    sim.guildBankWithdrawGoldFor(sim.playerId, 500);
    expect(book(sim).treasury).toBe(2_500);
  });

  it('level 2 opens deposits at 70 slots', () => {
    const sim = makeOfficerSim({ level: 2 });
    sim.addItem('wolf_fang', 3);
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    sim.guildBankDepositFor(sim.playerId, idx, 3);
    expect(book(sim).inventory.map((s) => [s.itemId, s.count])).toEqual([['wolf_fang', 3]]);
    expect(sim.guildBankInfoFor(sim.playerId)?.capacity).toBe(70);
  });

  it('an over-capacity book loads whole, never truncated, and every item can still leave', () => {
    const sim = makeOfficerSim({ level: 1 });
    sim.guildBanks.delete(GUILD_ID);
    const inventory = Array.from({ length: 80 }, () => ({ itemId: 'wolf_fang', count: 1 }));
    sim.loadGuildBank(GUILD_ID, { treasury: 0, inventory, purchasedSlots: 60 });
    sim.setGuildBankLevel(GUILD_ID, 2); // 70 slots, 80 held
    expect(book(sim).inventory.length).toBe(80);
    const info = sim.guildBankInfoFor(sim.playerId);
    expect(info?.capacity).toBe(70);
    expect(info?.slots.length).toBe(80);
    sim.guildBankWithdrawFor(sim.playerId, 79, 1);
    expect(book(sim).inventory.length).toBe(79);
  });

  it('setGuildBankLevel clamps into the level range, ignores non-integers, and skips a missing book', () => {
    const sim = makeOfficerSim();
    sim.setGuildBankLevel(GUILD_ID, 0);
    expect(book(sim).level).toBe(1);
    sim.setGuildBankLevel(GUILD_ID, 99);
    expect(book(sim).level).toBe(GUILD_LEVEL_MAX);
    expect(guildBankCapacity(book(sim))).toBe(GUILD_BANK_MAX_SLOTS);
    expect(GUILD_BANK_MAX_SLOTS).toBe(300);
    sim.setGuildBankLevel(GUILD_ID, 2.5);
    expect(book(sim).level).toBe(GUILD_LEVEL_MAX);
    sim.setGuildBankLevel(GUILD_ID + 50, 5);
    expect(sim.guildBanks.has(GUILD_ID + 50)).toBe(false);
  });

  it('the level is session-only: a save never carries it', () => {
    const sim = makeOfficerSim({ level: 9, fullVault: false });
    expect(Object.keys(sim.serializeGuildBank(GUILD_ID) ?? {}).sort()).toEqual([
      'inventory',
      'purchasedSlots',
      'treasury',
    ]);
  });
});

describe('guildBankInfoFor (the maybe(guildBank) stream read)', () => {
  it('returns the boundary-cloned view for an authorized officer at the banker', () => {
    const sim = makeOfficerSim({ treasury: 12_345, purchasedSlots: 30 });
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 2, instance: { signer: 'Ana' } });
    const info = sim.guildBankInfoFor(sim.playerId);
    expect(info).toEqual({
      treasury: 12_345,
      slots: [{ itemId: 'wolf_fang', count: 2, instance: { signer: 'Ana' } }],
      capacity: 70, // the level-2 literal, never the saved ladder position
      generalCapacity: 70,
      materialsCapacity: 0,
      generalUsed: 1,
      materialsUsed: 0,
      purchasedSlots: 30,
      level: 2,
      nextLevelSlots: 85,
      socketsUnlocked: 0,
      socketBags: [null, null, null, null],
      nextSocketLevel: 3,
      canEdit: true,
      rights: [...GUILD_BANK_RIGHTS], // officer-plus viewer
    });
    // Boundary clone: mutating the returned view never reaches the live book.
    if (!info) throw new Error('unreachable');
    info.slots[0].count = 99;
    if (info.slots[0].instance) info.slots[0].instance.signer = 'Tampered';
    expect(book(sim).inventory[0].count).toBe(2);
    expect(book(sim).inventory[0].instance?.signer).toBe('Ana');
  });

  it('keeps a tracked copy at full fidelity in the read the guild bank ledger diffs', () => {
    // server/guild_bank_op_coordinator.ts diffs guildBankInfoFor before and
    // after every op and replays the deltas onto the durable book by
    // whole-payload equality: a projected read here would refuse every
    // tracked withdraw and persist guid-less deposits.
    const sim = makeOfficerSim();
    const instance = {
      guid: '0f8fad5b-d9cb-469f-a165-70867728950e',
      provenance: { at: 1_000, by: 'Ana', byId: 11, source: 'mob:forest_wolf' },
    };
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 1, instance });
    expect(sim.guildBankInfoFor(sim.playerId)?.slots[0].instance).toEqual(instance);
  });

  it('ships a tracked copy over the member wire with its public history only', () => {
    const sim = makeOfficerSim();
    const guid = '0f8fad5b-d9cb-469f-a165-70867728950e';
    const parent = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    book(sim).inventory.push({
      itemId: 'wolf_fang',
      count: 1,
      instance: {
        guid,
        signer: 'Ana',
        provenance: {
          at: 1_000,
          by: 'Ana',
          byId: 11,
          source: 'mob:forest_wolf',
          zone: 'elwynn',
          derivedFrom: parent,
          owners: [{ at: 2_000, by: 'Bram', byId: 22 }],
          transfers: 1,
        },
      },
    });
    const slot = guildBankMemberWireView(sim.guildBankInfoFor(sim.playerId))?.slots[0];
    expect(slot?.instance).toEqual({
      signer: 'Ana',
      provenance: {
        at: 1_000,
        by: 'Ana',
        source: 'mob:forest_wolf',
        zone: 'elwynn',
        owners: [{ at: 2_000, by: 'Bram' }],
        transfers: 1,
      },
    });
    // The live book keeps the full record for the next withdrawer.
    expect(book(sim).inventory[0].instance?.guid).toBe(guid);
    expect(book(sim).inventory[0].instance?.provenance?.byId).toBe(11);
  });

  it('passes a snapshot with no tracked copy through the member wire untouched', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 2, instance: { signer: 'Ana' } });
    const info = sim.guildBankInfoFor(sim.playerId);
    expect(guildBankMemberWireView(info)).toBe(info);
    expect(guildBankMemberWireView(null)).toBeNull();
  });

  it('reports the top level with no further slots once the bank is maxed', () => {
    const sim = makeOfficerSim({ level: 20 });
    const info = sim.guildBankInfoFor(sim.playerId);
    expect(info?.capacity).toBe(300);
    expect(info?.level).toBe(20);
    expect(info?.nextLevelSlots).toBeNull();
  });

  it('reports a level 1 bank as 0 capacity with level 2 opening it at 70', () => {
    // The treasury still streams (gold ops work from day one).
    const sim = makeOfficerSim({ treasury: 4_242, purchasedSlots: 0, level: 1 });
    expect(sim.guildBankInfoFor(sim.playerId)).toEqual({
      treasury: 4_242,
      slots: [],
      capacity: 0,
      generalCapacity: 0,
      materialsCapacity: 0,
      generalUsed: 0,
      materialsUsed: 0,
      purchasedSlots: 0,
      level: 1,
      nextLevelSlots: 70,
      socketsUnlocked: 0,
      socketBags: [null, null, null, null],
      nextSocketLevel: 3,
      canEdit: true,
      rights: [...GUILD_BANK_RIGHTS], // officer-plus viewer
    });
  });

  it('every rank sees the bank; canEdit marks officer-plus (the two-gate split)', () => {
    expect(makeOfficerSim({ rank: 'leader' }).guildBankInfoFor(7_777_777)).toBeNull(); // unknown pid arm
    const leader = makeOfficerSim({ rank: 'leader' });
    expect(leader.guildBankInfoFor(leader.playerId)?.canEdit).toBe(true);
    const officer = makeOfficerSim({ rank: 'officer' });
    expect(officer.guildBankInfoFor(officer.playerId)?.canEdit).toBe(true);
    // A plain member reads the SAME snapshot (the guild-wide view), with the
    // edit verdict withheld: read-only, never null.
    const member = makeOfficerSim({ rank: 'member' });
    const info = member.guildBankInfoFor(member.playerId);
    expect(info).not.toBeNull();
    expect(info?.canEdit).toBe(false);
  });

  it('goes null on walk-away, death, and leave; a demotion keeps the stream and drops canEdit', () => {
    const sim = makeOfficerSim();
    expect(sim.guildBankInfoFor(sim.playerId)).not.toBeNull();
    // walk away, and back
    moveFarFromBankers(sim);
    expect(sim.guildBankInfoFor(sim.playerId)).toBeNull();
    moveToBanker(sim);
    expect(sim.guildBankInfoFor(sim.playerId)).not.toBeNull();
    // death, and revival
    const p = sim.entities.get(sim.playerId);
    if (!p) throw new Error('missing player');
    p.dead = true;
    expect(sim.guildBankInfoFor(sim.playerId)).toBeNull();
    p.dead = false;
    expect(sim.guildBankInfoFor(sim.playerId)).not.toBeNull();
    // demotion (the stale-rank re-stamp): still a member, so the stream stays
    // and only the edit verdict flips; re-promotion restores it
    sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'member' });
    expect(sim.guildBankInfoFor(sim.playerId)?.canEdit).toBe(false);
    sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'officer' });
    expect(sim.guildBankInfoFor(sim.playerId)?.canEdit).toBe(true);
    // leave (stamp cleared): no membership, no view at all
    sim.setPlayerGuildMembership(sim.playerId, null);
    expect(sim.guildBankInfoFor(sim.playerId)).toBeNull();
  });

  it('is null while the guild book is not loaded (never fabricates an empty book)', () => {
    const sim = new Sim({
      seed: 42,
      playerClass: 'warrior',
      autoEquip: false,
      world: GUILD_BANK_TEST_WORLD,
    });
    moveToBanker(sim);
    sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'officer' });
    expect(sim.guildBankInfoFor(sim.playerId)).toBeNull();
    expect(sim.guildBanks.size).toBe(0);
  });
});

describe('guild bank authorization: the rank allowlist and per-guild isolation', () => {
  it('exactly leader and officer pass the OP gate; every rank passes the read, canEdit agrees', () => {
    // Swept over GUILD_RANKS itself, so a rank added to the ladder without
    // revisiting the edit allowlist reddens here instead of silently gaining
    // deposit, withdraw, and treasury-funded expansion purchase. The op gate,
    // the info read, and the snapshot's canEdit flag are asserted TOGETHER:
    // the read is guild-wide (every stamped rank sees the bank), and canEdit
    // must equal the op verdict rank for rank, because the client renders its
    // read-only pane from that flag and a drift is a phantom window (canEdit
    // yes, ops no) or a lying lock (ops yes, canEdit no).
    const EDIT_ALLOWED: readonly GuildRank[] = ['leader', 'officer'];
    for (const rank of GUILD_RANKS) {
      const sim = makeOfficerSim({ rank, treasury: 100_000 });
      meta(sim).copper = 5_000;
      const before = fingerprint(sim);
      sim.drainEvents();
      sim.guildBankDepositGoldFor(sim.playerId, 1_000);
      const opAllowed = fingerprint(sim) !== before;
      const info = sim.guildBankInfoFor(sim.playerId);
      expect(opAllowed, `op gate for '${rank}'`).toBe(EDIT_ALLOWED.includes(rank));
      expect(info !== null, `info read for '${rank}'`).toBe(true);
      expect(info?.canEdit, `canEdit agrees with the op gate for '${rank}'`).toBe(opAllowed);
    }
  });

  it('a rank outside the built-in tiers fails CLOSED on ops (the future-rank arm)', () => {
    // Stands in for a rank added to the ladder later (an initiate tier). The
    // stamp normalizer only admits current GUILD_RANKS, so the future rank is
    // written straight onto the meta, exactly as a later normalizer would.
    // A denylist gate (`rank === 'member'`) would let this through: that is
    // the regression this pins. The VIEW is membership-gated, so the future
    // rank still reads the bank, and reads it READ-ONLY: canEdit must fail
    // closed too, never open.
    const sim = makeOfficerSim({ treasury: 100_000 });
    meta(sim).copper = 5_000;
    meta(sim).guildMembership = { guildId: GUILD_ID, rank: 'initiate' as GuildRank };
    const before = fingerprint(sim);
    sim.drainEvents();
    sim.guildBankDepositGoldFor(sim.playerId, 1_000);
    expect(fingerprint(sim)).toBe(before);
    expect(
      hasErr(sim.drainEvents(), 'Your guild rank does not allow that in the guild bank.'),
    ).toBe(true);
    expect(sim.guildBankInfoFor(sim.playerId)?.canEdit).toBe(false);
  });

  it('an officer of one guild can never read or mutate another guild book', () => {
    // The gate must key the book on the STAMPED guild id, not "the only book
    // loaded": with two live books a lookup that ignored m.guildId would let
    // an officer of 7 drain 8's treasury.
    // The OTHER guild's book is loaded FIRST, so a lookup that grabbed "the
    // first loaded book" instead of the stamped one would resolve to it.
    const sim = new Sim({
      seed: 42,
      playerClass: 'warrior',
      autoEquip: false,
      world: GUILD_BANK_TEST_WORLD,
    });
    moveToBanker(sim);
    const OTHER_GUILD = GUILD_ID + 1;
    sim.loadGuildBank(OTHER_GUILD, {
      treasury: 777_000,
      inventory: [{ itemId: 'wolf_fang', count: 9 }],
      purchasedSlots: 30,
    });
    sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'officer' });
    sim.loadGuildBank(GUILD_ID, { treasury: 100_000, inventory: [], purchasedSlots: 24 });
    const otherBefore = JSON.stringify(sim.guildBanks.get(OTHER_GUILD));
    meta(sim).copper = 5_000;
    sim.drainEvents();
    sim.guildBankDepositGoldFor(sim.playerId, 1_000);
    sim.guildBankWithdrawGoldFor(sim.playerId, 500);
    // Every mutation landed in the stamped guild's book; the other is untouched.
    expect(JSON.stringify(sim.guildBanks.get(OTHER_GUILD))).toBe(otherBefore);
    expect(book(sim).treasury).toBe(100_000 + 1_000 - 500);
    // And the read reports the stamped guild's book, never the other's.
    const info = sim.guildBankInfoFor(sim.playerId);
    expect(info?.treasury).toBe(100_500);
    expect(info?.slots).toEqual([]);
  });

  it('a locked copy in a tampered book is projected, never broadcast whole', () => {
    // Deposits keep locked copies out, so only a tampered/legacy Phase 3 row
    // holds one. It is unwithdrawable, so the read must not ship another
    // character's bind identity (boundTo / armed bindOnTrade) to every
    // officer; cosmetic fields survive, and an ALLOWED copy keeps its full
    // payload (a withdrawer needs charges).
    const sim = makeOfficerSim();
    book(sim).inventory.push(
      {
        itemId: 'wolf_fang',
        count: 1,
        instance: { boundTo: 424242, signer: 'Aleph', charges: { zap: 3 } },
      },
      { itemId: 'wolf_fang', count: 1, instance: { bindOnTrade: true, enchant: 'minor_haste' } },
      { itemId: 'wolf_fang', count: 1, instance: { charges: { zap: 5 }, signer: 'Bet' } },
    );
    const info = sim.guildBankInfoFor(sim.playerId);
    expect(info?.slots[0].instance).toEqual({ signer: 'Aleph' }); // boundTo + charges stripped
    expect(info?.slots[1].instance).toEqual({ enchant: 'minor_haste' }); // bindOnTrade stripped
    expect(info?.slots[2].instance).toEqual({ charges: { zap: 5 }, signer: 'Bet' }); // allowed: full payload
    // And the projection never mutated the book itself.
    expect(book(sim).inventory[0].instance).toEqual({
      boundTo: 424242,
      signer: 'Aleph',
      charges: { zap: 3 },
    });
  });
});

describe('guild bank ops: the stale-rank scenario and determinism', () => {
  it('a demote landing mid-session gates the very next op and drops canEdit on the stream', () => {
    const sim = makeOfficerSim({ treasury: 10_000 });
    meta(sim).copper = 5_000;
    sim.drainEvents();
    sim.guildBankDepositGoldFor(sim.playerId, 1_000);
    expect(book(sim).treasury).toBe(11_000); // authorized while officer
    // The server re-stamps on demote (the onGuildMembershipChanged hook):
    sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'member' });
    sim.drainEvents();
    sim.guildBankDepositGoldFor(sim.playerId, 1_000);
    expect(book(sim).treasury).toBe(11_000); // the NEXT op is already refused
    expect(
      hasErr(sim.drainEvents(), 'Your guild rank does not allow that in the guild bank.'),
    ).toBe(true);
    // Still a member: the stream stays (read-only), the edit verdict is gone.
    expect(sim.guildBankInfoFor(sim.playerId)?.canEdit).toBe(false);
  });

  it('the whole Phase 2 op surface draws NO rng (determinism)', () => {
    const sim = makeOfficerSim({ treasury: 100_000 });
    meta(sim).copper = 50_000;
    sim.addItem('wolf_fang', 5);
    let draws = 0;
    sim.rng.setObserver(() => {
      draws++;
    });
    sim.rng.next();
    expect(draws).toBe(1); // positive control
    draws = 0;
    sim.guildBankDepositGoldFor(sim.playerId, 1_000);
    sim.guildBankWithdrawGoldFor(sim.playerId, 500);
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    sim.guildBankDepositFor(sim.playerId, idx, 2);
    sim.guildBankWithdrawFor(sim.playerId, 0, 1);
    sim.guildBankInfoFor(sim.playerId);
    // And a refusal from every dimension family:
    sim.guildBankDepositGoldFor(sim.playerId, 10 ** 12);
    sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'member' });
    sim.guildBankDepositGoldFor(sim.playerId, 1);
    sim.rng.setObserver(null);
    expect(draws).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Phase 3: the persistence-facing sim helpers the server wires up (the evict,
// the disband-guard holdings read, and the atomic-create fee charge/refund).
// The SQL side lives in server/db.ts and is pinned in the server suites.
// ---------------------------------------------------------------------------

describe('evictGuildBank (the sanctioned evict) + guildBankHoldings', () => {
  it('evict drops the book, releases load-once, and a reload sees fresh data', () => {
    const sim = makeOfficerSim({ treasury: 7_000 });
    expect(sim.guildBanks.has(GUILD_ID)).toBe(true);
    // Load-once: while live, a reload attempt is skipped (unflushed deposits).
    sim.loadGuildBank(GUILD_ID, { treasury: 1, inventory: [], purchasedSlots: 0 });
    expect(book(sim).treasury).toBe(7_000);
    sim.evictGuildBank(GUILD_ID);
    expect(sim.guildBanks.has(GUILD_ID)).toBe(false);
    // Evict-then-load is the reload path: the fresh row now seats.
    sim.loadGuildBank(GUILD_ID, { treasury: 1, inventory: [], purchasedSlots: 0 });
    expect(book(sim).treasury).toBe(1);
    // A re-created guild id never inherits a stale book: evicting again leaves
    // the map empty until the server loads or seeds a new (empty) book.
    sim.evictGuildBank(GUILD_ID);
    expect(sim.guildBanks.size).toBe(0);
    expect(() => sim.evictGuildBank(GUILD_ID)).not.toThrow(); // idempotent
  });

  it('holdings reports the live copper and item count, and null with no book', () => {
    const sim = makeOfficerSim({ treasury: 300, fullVault: false });
    sim.addItem('wolf_fang', 3);
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    sim.guildBankDepositFor(sim.playerId, idx, 3);
    expect(sim.guildBankHoldings(GUILD_ID)).toEqual({ copper: 300, items: 1 });
    // An empty book reports zeros (a disband may proceed). The no-row empty
    // book IS the UNOPENED bank (purchasedSlots 0): an unopened bank with no
    // treasury must never block a disband (the guard counts copper and items
    // only, never the bought rungs).
    sim.evictGuildBank(GUILD_ID);
    sim.loadGuildBank(GUILD_ID, null);
    expect(sim.guildBanks.get(GUILD_ID)?.purchasedSlots).toBe(0); // unopened
    expect(sim.guildBankHoldings(GUILD_ID)).toEqual({ copper: 0, items: 0 });
    // ...but NO book is null, which the server treats as fail-closed: an
    // unloaded book cannot prove the DB row is empty.
    sim.evictGuildBank(GUILD_ID);
    expect(sim.guildBankHoldings(GUILD_ID)).toBeNull();
    expect(sim.guildBankHoldings(999)).toBeNull();
  });

  it('holdings is a pure read: it never mutates the book or creates one', () => {
    const sim = makeOfficerSim({ treasury: 55 });
    const before = fingerprint(sim);
    sim.guildBankHoldings(GUILD_ID);
    sim.guildBankHoldings(12345); // absent guild: must not lazily create a book
    expect(fingerprint(sim)).toBe(before);
    expect(sim.guildBanks.has(12345)).toBe(false);
  });
});

describe('chargeGuildCreationFeeFor (atomic-create purse mutation)', () => {
  it('charges exactly the fee once when the purse covers it', () => {
    const sim = freshSim();
    meta(sim).copper = 150_000;
    expect(sim.chargeGuildCreationFeeFor(sim.playerId)).toBe(10_000); // 1g, pinned literal
    expect(meta(sim).copper).toBe(140_000);
  });

  it('clamps to the purse on a shortfall (never negative); the FIFO re-check refuses it', () => {
    // The authoritative funds check and this charge share one character-save
    // FIFO task, so the clamp is defensive against an invalid direct caller.
    const sim = freshSim();
    meta(sim).copper = 4_000;
    expect(sim.chargeGuildCreationFeeFor(sim.playerId)).toBe(4_000);
    expect(meta(sim).copper).toBe(0);
    // Nothing left charges nothing (and stays at zero, never negative).
    expect(sim.chargeGuildCreationFeeFor(sim.playerId)).toBe(0);
    expect(meta(sim).copper).toBe(0);
  });

  it('an unresolvable pid charges nothing and never throws', () => {
    const sim = freshSim();
    expect(sim.chargeGuildCreationFeeFor(999999)).toBe(0);
    expect(sim.chargeGuildCreationFeeFor(Number.NaN)).toBe(0);
  });

  it('charging draws no rng and emits no player line (silent by design)', () => {
    const sim = freshSim();
    meta(sim).copper = 200_000;
    sim.drainEvents();
    let draws = 0;
    sim.rng.setObserver(() => {
      draws++;
    });
    sim.chargeGuildCreationFeeFor(sim.playerId);
    sim.rng.setObserver(null);
    expect(draws).toBe(0);
    expect(sim.drainEvents().filter((e) => e.type === 'error' || e.type === 'log')).toEqual([]);
  });
});

describe('refundGuildCreationFeeFor (proved atomic rollback)', () => {
  it('returns exactly the reserved fee to the purse', () => {
    const sim = freshSim();
    meta(sim).copper = 150_000;
    const charged = sim.chargeGuildCreationFeeFor(sim.playerId);
    expect(charged).toBe(10_000);
    expect(meta(sim).copper).toBe(140_000);
    expect(sim.refundGuildCreationFeeFor(sim.playerId, charged)).toBe(10_000);
    expect(meta(sim).copper).toBe(150_000);
  });

  it('refuses malformed amounts and clamps at the integer-safe purse bound', () => {
    const sim = freshSim();
    meta(sim).copper = 500;
    expect(sim.refundGuildCreationFeeFor(sim.playerId, 0)).toBe(0);
    expect(sim.refundGuildCreationFeeFor(sim.playerId, -5)).toBe(0);
    expect(sim.refundGuildCreationFeeFor(sim.playerId, 1.5)).toBe(0);
    expect(sim.refundGuildCreationFeeFor(sim.playerId, Number.NaN)).toBe(0);
    expect(meta(sim).copper).toBe(500);
    meta(sim).copper = Number.MAX_SAFE_INTEGER - 10;
    expect(sim.refundGuildCreationFeeFor(sim.playerId, 100)).toBe(10);
    expect(meta(sim).copper).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('an unresolvable pid refunds nothing, and refunding draws no rng and emits nothing', () => {
    const sim = freshSim();
    expect(sim.refundGuildCreationFeeFor(999999, 100)).toBe(0);
    meta(sim).copper = 100;
    sim.drainEvents();
    let draws = 0;
    sim.rng.setObserver(() => {
      draws++;
    });
    sim.refundGuildCreationFeeFor(sim.playerId, 50);
    sim.rng.setObserver(null);
    expect(draws).toBe(0);
    expect(sim.drainEvents().filter((e) => e.type === 'error' || e.type === 'log')).toEqual([]);
  });
});

/** Ladder rung 0 as the dispatch observer records it: ABSOLUTE (0 -> 24), so
 *  the forward replay is "raise to at least 24" and the inverse is a
 *  compare-and-swap against 24. */
const OPEN_DELTA: GuildBankOpDelta = {
  op: 'open_bank',
  itemId: null,
  count: null,
  instance: null,
  copperDelta: -90_000,
  purchasedSlotsBefore: 0,
  purchasedSlotsAfter: 24,
};

describe('revertGuildBankDeltas (the unflushable-session surgical undo)', () => {
  const gold = (op: 'deposit_gold' | 'withdraw_gold', copperDelta: number) => ({
    op,
    itemId: null,
    count: null,
    instance: null,
    copperDelta,
    purchasedSlotsBefore: 0,
    purchasedSlotsAfter: 0,
  });

  it('undoes gold deltas in both directions, leaving other unflushed value intact', () => {
    const sim = makeOfficerSim({ treasury: 50_000 });
    // The live book carries the dead session's +20_000 deposit AND another
    // officer's +5_000 (which must survive the revert).
    book(sim).treasury = 75_000;
    sim.revertGuildBankDeltas(GUILD_ID, [gold('deposit_gold', 20_000)]);
    expect(book(sim).treasury).toBe(55_000);
    // A reverted withdrawal puts the copper back.
    sim.revertGuildBankDeltas(GUILD_ID, [gold('withdraw_gold', -5_000)]);
    expect(book(sim).treasury).toBe(60_000);
  });

  it('clamps rather than tearing when the value was already consumed (the residue)', () => {
    const sim = makeOfficerSim({ treasury: 1_000 });
    // The dead session deposited 20_000, but another officer already withdrew
    // it: the inverse clamps at zero instead of going negative.
    sim.revertGuildBankDeltas(GUILD_ID, [gold('deposit_gold', 20_000)]);
    expect(book(sim).treasury).toBe(0);
  });

  it('undoes an item deposit by removing the matching copies, and a withdraw by restoring them', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 5 });
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'deposit',
        itemId: 'wolf_fang',
        count: 3,
        instance: null,
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    // The undo removes 3 of the 5 units and the remainder keeps the exact
    // bucket for what is left: an inverse is a removal, never a rewrite.
    expect(book(sim).inventory).toEqual([
      { itemId: 'wolf_fang', count: 2, materialSources: [{ source: {}, count: 2 }] },
    ]);
    // Reverting a withdraw restores the copy WITH its craft provenance.
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'withdraw',
        itemId: 'iron_sword',
        count: 1,
        instance: null,
        craftedRecipeId: 'smith_iron_sword',
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    expect(book(sim).inventory).toContainEqual({
      itemId: 'iron_sword',
      count: 1,
      craftedRecipeId: 'smith_iron_sword',
    });
    // A missing copy no-ops (already withdrawn by another officer): nothing
    // else is disturbed and nothing goes negative.
    const before = JSON.stringify(book(sim));
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'deposit',
        itemId: 'never_deposited',
        count: 2,
        instance: null,
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    expect(JSON.stringify(book(sim))).toBe(before);
  });

  it('matches instanced copies by payload, never collapsing distinct instances', () => {
    const sim = makeOfficerSim();
    const armed = { charges: { arcane: 3 } };
    const other = { charges: { arcane: 1 } };
    book(sim).inventory.push(
      { itemId: 'mana_prism', count: 1, instance: structuredClone(armed) },
      { itemId: 'mana_prism', count: 1, instance: structuredClone(other) },
    );
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'deposit',
        itemId: 'mana_prism',
        count: 1,
        instance: structuredClone(armed),
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    // Only the matching payload was removed; the other copy survives.
    expect(book(sim).inventory).toEqual([{ itemId: 'mana_prism', count: 1, instance: other }]);
  });

  it('undoes buy_slots as ONE compare-and-swap: slots and price move together or not at all', () => {
    const sim = makeOfficerSim({ treasury: 10_000, purchasedSlots: 30 });
    const expansion = {
      op: 'buy_slots' as const,
      itemId: null,
      count: null,
      instance: null,
      copperDelta: -25_000,
      purchasedSlotsBefore: 24,
      purchasedSlotsAfter: 30,
    };
    sim.revertGuildBankDeltas(GUILD_ID, [expansion]);
    expect(book(sim).purchasedSlots).toBe(24);
    expect(book(sim).treasury).toBe(35_000);
    // Replaying the same undo against a ladder that no longer stands where
    // this op left it must move NOTHING. An unconditional refund here was the
    // audit finding: the guild kept the slots AND got the copper back, minting
    // the rung price out of nothing.
    sim.revertGuildBankDeltas(GUILD_ID, [expansion]);
    expect(book(sim).purchasedSlots).toBe(24);
    expect(book(sim).treasury).toBe(35_000);
  });

  it('undoes open_bank (rung 0): the slot grant reverts, the treasury NEVER moves', () => {
    // Rung 0 was purse-paid, and the dead session's character half (holding
    // the purse charge) rolled back on its own: crediting the treasury here
    // would mint guild copper out of thin air.
    const sim = makeOfficerSim({ treasury: 10_000, purchasedSlots: 24 });
    sim.revertGuildBankDeltas(GUILD_ID, [OPEN_DELTA]);
    expect(book(sim).purchasedSlots).toBe(0); // unopened again
    expect(book(sim).treasury).toBe(10_000); // untouched
    // Against an already-unopened book the compare-and-swap misses: nothing
    // moves, and the ladder never goes negative.
    sim.revertGuildBankDeltas(GUILD_ID, [OPEN_DELTA]);
    expect(book(sim).purchasedSlots).toBe(0);
    expect(book(sim).treasury).toBe(10_000);
  });

  it('an open_bank revert after ANOTHER session expanded never strands a non-ladder position', () => {
    // The cross-session race: the dead session opened (0 -> 24), a live
    // session bought an expansion (24 -> 30), then the dead session's
    // open_bank delta reverts. Subtracting the 24-slot base would leave 6 (a
    // non-position: capacity collapses to 0 and the paid expansion is
    // destroyed); the guard leaves the grant in place instead (the
    // clamped-residue contract) and the treasury never moves.
    // (The ladder is retired, so the book is placed at 30 directly: the
    // replay arm stays for any legacy delta and must stay this safe.)
    const sim = makeOfficerSim({ treasury: 15_000, purchasedSlots: 30 });
    sim.revertGuildBankDeltas(GUILD_ID, [OPEN_DELTA]);
    expect(GUILD_BANK_LADDER_POSITIONS).toContain(book(sim).purchasedSlots); // valid position
    expect(book(sim).purchasedSlots).toBe(30); // the grant stays: nothing destroyed
    expect(book(sim).treasury).toBe(15_000); // untouched either way
  });

  it('reverts newest-first over a mixed batch, draws no rng, and no-ops on an absent book', () => {
    const sim = makeOfficerSim({ treasury: 10_000 });
    sim.addItem('wolf_fang', 2);
    const idx = meta(sim).inventory.findIndex((s) => s.itemId === 'wolf_fang');
    sim.guildBankDepositFor(sim.playerId, idx, 2);
    let draws = 0;
    sim.rng.setObserver(() => {
      draws++;
    });
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'deposit',
        itemId: 'wolf_fang',
        count: 2,
        instance: null,
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    sim.rng.setObserver(null);
    expect(draws).toBe(0);
    expect(book(sim).inventory).toEqual([]);
    // Absent book: nothing to revert, nothing throws, nothing created.
    sim.evictGuildBank(GUILD_ID);
    expect(() => sim.revertGuildBankDeltas(GUILD_ID, [gold('deposit_gold', 1_000)])).not.toThrow();
    expect(sim.guildBanks.has(GUILD_ID)).toBe(false);
  });
});

describe('revertGuildBankDeltas: provenance, canonical payloads, and stack caps', () => {
  it('a plain-copy revert never removes a crafted copy of the same item (and vice versa)', () => {
    // The book legitimately holds crafted and plain copies of one item as
    // separate slots (addStacked keys its merge on craftedRecipeId). A revert
    // that ignored the third dimension would scan newest-first and destroy
    // another officer's durable crafted provenance.
    const sim = makeOfficerSim();
    book(sim).inventory.push(
      { itemId: 'iron_sword', count: 2 },
      { itemId: 'iron_sword', count: 1, craftedRecipeId: 'smith_iron_sword' },
    );
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'deposit',
        itemId: 'iron_sword',
        count: 1,
        instance: null,
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    // The plain stack shrank; the crafted copy is untouched.
    expect(book(sim).inventory).toEqual([
      { itemId: 'iron_sword', count: 1 },
      { itemId: 'iron_sword', count: 1, craftedRecipeId: 'smith_iron_sword' },
    ]);
    // The mirror: a crafted-copy revert leaves the plain stack alone.
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'deposit',
        itemId: 'iron_sword',
        count: 1,
        instance: null,
        craftedRecipeId: 'smith_iron_sword',
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    expect(book(sim).inventory).toEqual([{ itemId: 'iron_sword', count: 1 }]);
  });

  it('matches an instanced payload whose keys were reordered by a JSONB round trip', () => {
    // Postgres JSONB does not preserve object key order: after the
    // evict-and-reload arm, the live slot's payload may serialize with a
    // different key order than the delta's pre-reload clone. The canonical
    // (sorted-key) match must still find the copy; raw JSON.stringify
    // equality would silently no-op the revert and resurrect the dupe.
    const sim = makeOfficerSim();
    const reordered = JSON.parse('{"charges":{"arcane":2},"bindOnTrade":false}');
    book(sim).inventory.push({ itemId: 'mana_prism', count: 1, instance: reordered });
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'deposit',
        itemId: 'mana_prism',
        count: 1,
        instance: JSON.parse('{"bindOnTrade":false,"charges":{"arcane":2}}'),
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    expect(book(sim).inventory).toEqual([]);
  });

  it('treats an UNDEFINED-valued payload key as absent, like the durable side does', () => {
    // The other half of the JSONB round trip, and the divergence class the
    // review found: JSON.stringify OMITS an undefined-valued key, so the
    // durable clone of `{ signer: 'Ana', enchantId: undefined }` comes back as
    // `{ signer: 'Ana' }`. A predicate that distinguished them would make a
    // live payload compare unequal to its own durable clone, which reports a
    // spurious deficit and refuses that session's escrow save forever.
    const sim = makeOfficerSim();
    const live = { signer: 'Ana', enchantId: undefined } as unknown as InvSlot['instance'];
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 1, instance: live });
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'deposit',
        itemId: 'wolf_fang',
        count: 1,
        // What Postgres actually hands back for the payload above.
        instance: JSON.parse('{"signer":"Ana"}'),
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    expect(book(sim).inventory).toEqual([]);

    // The same equality feeds the netting identity key the log compactor uses,
    // so pin it there too rather than only through the revert.
    const delta = (instance: unknown): GuildBankOpDelta => ({
      op: 'deposit',
      itemId: 'wolf_fang',
      count: 1,
      instance: instance as InvSlot['instance'],
      craftedRecipeId: null,
      copperDelta: 0,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 0,
    });
    expect(guildBankDeltaIdentityKey(delta({ signer: 'Ana', enchantId: undefined }))).toBe(
      guildBankDeltaIdentityKey(delta(JSON.parse('{"signer":"Ana"}'))),
    );
    // Decisive negative: a DIFFERENT payload still keys differently.
    expect(guildBankDeltaIdentityKey(delta({ signer: 'Ana' }))).not.toBe(
      guildBankDeltaIdentityKey(delta({ signer: 'Bru' })),
    );
  });

  it('a withdraw-undo respects the per-item stack cap (grants through addStacked)', () => {
    // The revert must not mint an over-stacked slot no legitimate path can
    // produce: the book contract tolerates over-CAPACITY, never over-STACK.
    const sim = makeOfficerSim();
    const stack = stackSizeOf(ITEMS.wolf_fang);
    expect(stack).toBeGreaterThan(1);
    expect(Number.isFinite(stack)).toBe(true);
    book(sim).inventory.push({ itemId: 'wolf_fang', count: stack - 1 });
    sim.revertGuildBankDeltas(GUILD_ID, [
      {
        op: 'withdraw',
        itemId: 'wolf_fang',
        count: 3,
        instance: null,
        copperDelta: 0,
        purchasedSlotsBefore: 0,
        purchasedSlotsAfter: 0,
      },
    ]);
    const counts = book(sim).inventory.map((s) => s.count);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(stack + 2);
    for (const c of counts) expect(c).toBeLessThanOrEqual(stack);
  });

  it('evictGuildBank draws no rng (completing the module-wide zero-rng sweep)', () => {
    const sim = makeOfficerSim();
    let draws = 0;
    sim.rng.setObserver(() => {
      draws++;
    });
    sim.evictGuildBank(GUILD_ID);
    sim.rng.setObserver(null);
    expect(draws).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// The forward/inverse delta pair (the escrow root fix). applyGuildBankDeltasTo
// is the escrow save's payload builder ("durable truth plus this session's own
// deltas") and revertGuildBankDeltasTo is its exact inverse on the live book.
// They must never drift apart, so the identity is pinned as a PROPERTY over a
// generated corpus rather than a handful of cases.
// ---------------------------------------------------------------------------
describe('applyGuildBankDeltasTo / revertGuildBankDeltasTo (the forward + inverse pair)', () => {
  // Deterministic harness randomness (mulberry32): the sim itself draws no rng
  // here, and a failure replays exactly from its printed seed.
  const rngFor = (seed: number) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const ITEM_IDS = ['wolf_fang', 'copper_ore', 'iron_sword'];
  const RECIPES = [undefined, 'smith_iron_sword'];
  // A mergeable payload (identical-payload stacking) and a charge-bearing one
  // (one copy per slot, bags.ts instancedCountCap), so the corpus covers both
  // grant shapes addStacked can take.
  const PAYLOADS: (InvSlot['instance'] | null)[] = [
    null,
    { signer: 'Ana' },
    { charges: { arcane: 2 } },
  ];
  // A charge-bearing copy is one-per-slot by construction: generating a
  // stacked one would build a book no legitimate path can produce.
  const capFor = (payload: InvSlot['instance'] | null | undefined, want: number) =>
    payload && 'charges' in (payload as Record<string, unknown>) ? 1 : want;

  /** A book's CONSERVED content: treasury, ladder position, and the item
   *  multiset. Slot LAYOUT is deliberately excluded: addStacked appends, so a
   *  remove-then-restore cycle legitimately reorders slots and splits a
   *  charge-bearing grant one copy per slot. Conservation is what the pair owes.
   *
   *  A MATERIAL is summed per NORMALIZED payload identity and per DESCRIPTOR,
   *  with the exact per-source counts, for two reasons this corpus would
   *  otherwise miss entirely. The raw `JSON.stringify(instance)` key stopped
   *  being the book's identity once a legacy `signer` moved out of the payload
   *  and into its own bucket: a legitimate merge would then read as two
   *  different keys and the property would fail for the wrong reason. And a
   *  count-only value cannot see the regression that actually matters now, a
   *  pair that conserves the NUMBER of units while moving WHOSE units they are,
   *  which is exactly what a source-blind replay does.
   *
   *  A non-material keeps the original raw key and its unit total. */
  const fingerprint = (b: GuildBankState): string => {
    const held = new Map<string, Map<string, number>>();
    const add = (key: string, bucket: string, count: number) => {
      const buckets = held.get(key) ?? new Map<string, number>();
      buckets.set(bucket, (buckets.get(bucket) ?? 0) + count);
      held.set(key, buckets);
    };
    for (const s of b.inventory) {
      if (!isMaterialItemId(s.itemId)) {
        add(
          `${s.itemId}|${JSON.stringify(s.instance ?? null)}|${s.craftedRecipeId ?? ''}`,
          '',
          s.count,
        );
        continue;
      }
      const normalized = normalizeMaterialStack(s, materialItemIds());
      // A book this corpus cannot read is a defect in the corpus or the replay,
      // never something to fingerprint around.
      if (!normalized.ok) throw new Error(`unreadable material stack: ${normalized.error}`);
      for (const entry of normalized.value.materialSources ?? []) {
        add(materialPayloadKey(normalized.value), materialSourceKey(entry.source), entry.count);
      }
    }
    const rows = [...held.entries()]
      .map(([key, buckets]) => [key, [...buckets.entries()].sort()] as const)
      .sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
    return JSON.stringify([b.treasury, b.purchasedSlots, rows]);
  };

  function genBook(rnd: () => number): GuildBankState {
    const rung = Math.floor(rnd() * GUILD_BANK_LADDER_POSITIONS.length);
    const inventory: InvSlot[] = [];
    const n = Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const payload = PAYLOADS[Math.floor(rnd() * PAYLOADS.length)];
      const slot: InvSlot = {
        itemId: ITEM_IDS[Math.floor(rnd() * ITEM_IDS.length)],
        count: capFor(payload, 1 + Math.floor(rnd() * 5)),
      };
      if (payload) slot.instance = clone(payload);
      const recipe = RECIPES[Math.floor(rnd() * RECIPES.length)];
      if (recipe) slot.craftedRecipeId = recipe;
      inventory.push(slot);
    }
    return {
      treasury: Math.floor(rnd() * 200_000),
      inventory,
      purchasedSlots: GUILD_BANK_LADDER_POSITIONS[rung],
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    };
  }

  function genDelta(rnd: () => number, book: GuildBankState): GuildBankOpDelta {
    const roll = rnd();
    const base: GuildBankOpDelta = {
      op: 'deposit_gold',
      itemId: null,
      count: null,
      instance: null,
      craftedRecipeId: null,
      copperDelta: 0,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 0,
    };
    if (roll < 0.25) {
      return { ...base, op: 'deposit_gold', copperDelta: 1 + Math.floor(rnd() * 50_000) };
    }
    if (roll < 0.4) {
      return { ...base, op: 'withdraw_gold', copperDelta: -(1 + Math.floor(rnd() * 50_000)) };
    }
    if (roll < 0.65) {
      const payload = PAYLOADS[Math.floor(rnd() * PAYLOADS.length)];
      return {
        ...base,
        op: 'deposit',
        itemId: ITEM_IDS[Math.floor(rnd() * ITEM_IDS.length)],
        count: capFor(payload, 1 + Math.floor(rnd() * 4)),
        instance: payload ? clone(payload) : null,
        craftedRecipeId: RECIPES[Math.floor(rnd() * RECIPES.length)] ?? null,
      };
    }
    if (roll < 0.85) {
      // Withdraw an identity the book actually holds, so the forward replay
      // has something to remove (a missing copy is the DEFICIT arm, covered
      // separately below). A share of these are the OPERATOR removal
      // (admin_purge), which the machinery must treat exactly like a withdraw:
      // generating it here puts it under the whole forward/inverse identity
      // property rather than under one hand-written case.
      const slot = book.inventory[Math.floor(rnd() * book.inventory.length)];
      const removal = rnd() < 0.25 ? 'admin_purge' : 'withdraw';
      if (!slot) return { ...base, op: 'deposit_gold', copperDelta: 1 };
      return {
        ...base,
        op: removal,
        itemId: slot.itemId,
        count: 1 + Math.floor(rnd() * slot.count),
        instance: slot.instance ? clone(slot.instance) : null,
        craftedRecipeId: slot.craftedRecipeId ?? null,
      };
    }
    // A ladder step from wherever the book stands, recorded ABSOLUTELY.
    const rung = guildBankRungsBought(book.purchasedSlots);
    if (rung >= GUILD_BANK_RUNG_PRICES.length) {
      return { ...base, op: 'deposit_gold', copperDelta: 1 };
    }
    const before = GUILD_BANK_LADDER_POSITIONS[rung];
    const after = GUILD_BANK_LADDER_POSITIONS[rung + 1];
    return {
      ...base,
      op: rung === 0 ? 'open_bank' : 'buy_slots',
      copperDelta: rung === 0 ? -GUILD_BANK_RUNG_PRICES[0] : -GUILD_BANK_RUNG_PRICES[rung],
      purchasedSlotsBefore: before,
      purchasedSlotsAfter: after,
    };
  }

  it('apply then revert is the IDENTITY on an arbitrary book and delta list', () => {
    let checked = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const rnd = rngFor(seed);
      const book = genBook(rnd);
      const original = clone(book);
      const deltas: GuildBankOpDelta[] = [];
      const probe = clone(book);
      const n = 1 + Math.floor(rnd() * 5);
      for (let i = 0; i < n; i++) {
        const d = genDelta(rnd, probe);
        // Build the list against a running book so each delta's ladder
        // witness and item identities are the ones a real op would record.
        if (applyGuildBankDeltasTo(probe, [d]) !== null) break;
        deltas.push(d);
      }
      if (deltas.length === 0) continue;
      const forward = clone(book);
      // The deficit arm is all-or-nothing (the caller discards the partially
      // mutated copy), so the identity only claims anything about clean
      // replays; the deficit itself is pinned decisively below.
      if (applyGuildBankDeltasTo(forward, deltas) !== null) continue;
      revertGuildBankDeltasTo(forward, deltas);
      checked++;
      expect(`seed ${seed}: ${fingerprint(forward)}`).toBe(
        `seed ${seed}: ${fingerprint(original)}`,
      );
    }
    // The property is only worth what it covered.
    expect(checked).toBeGreaterThan(200);
  });

  it('the fingerprint instrument is SENSITIVE to attribution, not just to unit totals', () => {
    // Without this the property above could silently degrade to a count-only
    // comparison and stay green while a replay moved the wrong officer's units.
    const ana = { gatherer: { kind: 'character' as const, id: 11, name: 'Ana' } };
    const bru = { gatherer: { kind: 'character' as const, id: 22, name: 'Bru' } };
    const book = (a: number, b: number): GuildBankState => ({
      treasury: 0,
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
      inventory: [
        {
          itemId: 'copper_ore',
          count: a + b,
          materialSources: [
            { source: ana, count: a },
            { source: bru, count: b },
          ],
        },
      ],
    });

    // Six units either way: only WHOSE they are differs.
    expect(fingerprint(book(4, 2))).not.toBe(fingerprint(book(2, 4)));
    // And the literal attribution really is in the string, per descriptor.
    expect(fingerprint(book(4, 2))).toContain('4');
    expect(fingerprint(book(4, 2))).toContain('2');
    // Layout-independent, exactly like the totals arm: the same units split
    // across two stacks fingerprint identically to one merged stack.
    const split: GuildBankState = {
      treasury: 0,
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
      inventory: [
        { itemId: 'copper_ore', count: 4, materialSources: [{ source: ana, count: 4 }] },
        { itemId: 'copper_ore', count: 2, materialSources: [{ source: bru, count: 2 }] },
      ],
    };
    expect(fingerprint(split)).toBe(fingerprint(book(4, 2)));
  });

  it('a source-blind replay of a mixed stack is CAUGHT, with the exact surviving counts named', () => {
    const ana = { gatherer: { kind: 'character' as const, id: 11, name: 'Ana' } };
    const bru = { gatherer: { kind: 'character' as const, id: 22, name: 'Bru' } };
    const book: GuildBankState = {
      treasury: 0,
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
      inventory: [
        {
          itemId: 'copper_ore',
          count: 6,
          materialSources: [
            { source: ana, count: 4 },
            { source: bru, count: 2 },
          ],
        },
      ],
    };
    const withdrawBru: GuildBankOpDelta = {
      op: 'withdraw',
      itemId: 'copper_ore',
      count: 2,
      instance: null,
      craftedRecipeId: null,
      materialSources: [{ source: bru, count: -2 }],
      copperDelta: 0,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 0,
    };

    expect(applyGuildBankDeltasTo(book, [withdrawBru])).toBeNull();
    // LITERAL attribution, not a total: four of Ana's and none of Bru's. A
    // source-blind `slot.count -= 2` would leave the same six-minus-two total
    // while spending whichever units came last.
    const survivors = book.inventory[0].materialSources ?? [];
    expect(survivors).toHaveLength(1);
    expect(survivors[0].count).toBe(4);
    expect(survivors[0].source.gatherer?.name).toBe('Ana');
    expect(book.inventory[0].count).toBe(4);

    revertGuildBankDeltasTo(book, [withdrawBru]);
    const restored = book.inventory[0].materialSources ?? [];
    expect(restored.map((entry) => [entry.source.gatherer?.name, entry.count]).sort()).toEqual([
      ['Ana', 4],
      ['Bru', 2],
    ]);
  });

  it('a ladder step replays ONLY onto the base its witness names, in both directions', () => {
    // The forward and the inverse run the SAME compare-and-swap against the
    // delta's own before/after witness, which is what makes them exact
    // inverses on any base rather than only on the one the delta came from.
    // A base that is not where the op left it moves NOTHING either way: a
    // forward raise from a lower base would grant rungs durable truth cannot
    // justify, and a forward charge onto a higher base would take treasury
    // copper the inverse then declines to give back.
    const expansion: GuildBankOpDelta = {
      op: 'buy_slots',
      itemId: null,
      count: null,
      instance: null,
      craftedRecipeId: null,
      copperDelta: -GUILD_BANK_RUNG_PRICES[1],
      purchasedSlotsBefore: 24,
      purchasedSlotsAfter: 30,
    };
    for (const at of [0, 30, 36, 60]) {
      const book: GuildBankState = {
        treasury: 100_000,
        inventory: [],
        purchasedSlots: at,
        unlockedSockets: 0,
        socketBags: [null, null, null, null],
        vault: [],
        vaultRungs: 0,
      };
      expect(`at ${at}: ${applyGuildBankDeltasTo(book, [expansion])?.kind}`).toBe(
        `at ${at}: ladder_behind`,
      );
      expect(`at ${at}: ${book.purchasedSlots}/${book.treasury}`).toBe(`at ${at}: ${at}/100000`);
      // ...and the inverse declines on exactly the same bases.
      revertGuildBankDeltasTo(book, [expansion]);
      expect(`at ${at} undone: ${book.purchasedSlots}/${book.treasury}`).toBe(
        at === 30 ? 'at 30 undone: 24/100625' : `at ${at} undone: ${at}/100000`,
      );
    }
    // On the base the witness names, both directions move, and the round trip
    // is the identity.
    const exact: GuildBankState = {
      treasury: 100_000,
      inventory: [],
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    };
    expect(applyGuildBankDeltasTo(exact, [expansion])).toBeNull();
    expect(exact).toEqual({ ...NO_SOCKETS, treasury: 99_375, inventory: [], purchasedSlots: 30 });
    revertGuildBankDeltasTo(exact, [expansion]);
    expect(exact).toEqual({ ...NO_SOCKETS, treasury: 100_000, inventory: [], purchasedSlots: 24 });
  });

  it('a rung is NEVER granted without its charge (all-or-nothing, unlike gold)', () => {
    // Granting the ladder while the treasury cannot cover the price would put
    // a FREE rung in durable truth, and if the session then died the charge
    // would never arrive. The gold arm carries a residual instead; the slot
    // arm waits.
    const expansion: GuildBankOpDelta = {
      op: 'buy_slots',
      itemId: null,
      count: null,
      instance: null,
      craftedRecipeId: null,
      copperDelta: -GUILD_BANK_RUNG_PRICES[1],
      purchasedSlotsBefore: 24,
      purchasedSlotsAfter: 30,
    };
    for (const treasury of [0, 1, GUILD_BANK_RUNG_PRICES[1] - 1]) {
      const book: GuildBankState = {
        treasury,
        inventory: [],
        purchasedSlots: 24,
        unlockedSockets: 0,
        socketBags: [null, null, null, null],
        vault: [],
        vaultRungs: 0,
      };
      const r = applyGuildBankDeltasTo(book, [expansion]);
      expect(`treasury ${treasury}: ${r?.kind}`).toBe(`treasury ${treasury}: treasury_underflow`);
      expect(book.purchasedSlots).toBe(24); // no free rung
      expect(book.treasury).toBe(treasury); // and no partial charge
    }
  });

  it('the NETTED replay reaches the same book as the ordered one, open_bank included', () => {
    // netGuildBankOpLogForReplay is the escrow merge's fallback when the
    // ordered replay stalls on a cross-session ordering artifact, so it must
    // land on exactly the book the ordered replay would. The trap it exists to
    // avoid: rung 0 carries the officer's PURSE price as its copperDelta and
    // the applier never moves it, so netting that number in would destroy
    // 90_000 copper on every netted replay of a log containing an opening.
    const gold = (copperDelta: number): GuildBankOpDelta => ({
      op: copperDelta > 0 ? 'deposit_gold' : 'withdraw_gold',
      itemId: null,
      count: null,
      instance: null,
      craftedRecipeId: null,
      copperDelta,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 0,
    });
    const item = (op: 'deposit' | 'withdraw', count: number): GuildBankOpDelta => ({
      op,
      itemId: 'wolf_fang',
      count,
      instance: null,
      craftedRecipeId: null,
      copperDelta: 0,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 0,
    });
    const open: GuildBankOpDelta = {
      op: 'open_bank',
      itemId: null,
      count: null,
      instance: null,
      craftedRecipeId: null,
      copperDelta: -GUILD_BANK_RUNG_PRICES[0],
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 24,
    };
    const expand: GuildBankOpDelta = {
      op: 'buy_slots',
      itemId: null,
      count: null,
      instance: null,
      craftedRecipeId: null,
      copperDelta: -GUILD_BANK_RUNG_PRICES[1],
      purchasedSlotsBefore: 24,
      purchasedSlotsAfter: 30,
    };
    const logs: GuildBankOpDelta[][] = [
      [gold(-150_000), gold(300_000), open],
      [open, gold(300_000), expand, item('deposit', 4), item('withdraw', 1)],
      [gold(50_000), item('deposit', 3), gold(-20_000), item('withdraw', 2)],
      [open, expand],
    ];
    const base = (): GuildBankState => ({
      treasury: 200_000,
      inventory: [{ itemId: 'wolf_fang', count: 2 }],
      purchasedSlots: 0,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    });
    for (const log of logs) {
      const ordered = base();
      const netted = base();
      const a = applyGuildBankDeltasTo(ordered, log);
      const b = applyGuildBankDeltasTo(netted, netGuildBankOpLogForReplay(log));
      const tag = log.map((d) => d.op).join(',');
      expect(`${tag}: ${a?.kind ?? 'ok'}`).toBe(`${tag}: ok`);
      expect(`${tag}: ${b?.kind ?? 'ok'}`).toBe(`${tag}: ok`);
      expect(`${tag}: ${fingerprint(netted)}`).toBe(`${tag}: ${fingerprint(ordered)}`);
    }
    // Decisively, on the exact shape the trap needs: 200_000 - 150_000 +
    // 300_000 = 350_000, and rung 0's 90_000 purse price is NOT among the
    // numbers the book moves. Netting it in would write 260_000 here.
    const netted = base();
    expect(applyGuildBankDeltasTo(netted, netGuildBankOpLogForReplay(logs[0]))).toBeNull();
    expect(netted.treasury).toBe(350_000);
    expect(netted.purchasedSlots).toBe(24);
    // And the netted form ORDERS the single gold move last, which is the whole
    // point: the ordered replay of this same log stalls on the intermediate
    // dip below zero when the base is smaller.
    const small: GuildBankState = {
      treasury: 100_000,
      inventory: [],
      purchasedSlots: 0,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    };
    expect(applyGuildBankDeltasTo({ ...small, inventory: [] }, logs[0])?.kind).toBe(
      'treasury_underflow',
    );
    expect(applyGuildBankDeltasTo(small, netGuildBankOpLogForReplay(logs[0]))).toBeNull();
    expect(small.treasury).toBe(250_000);
  });

  it('an admin_purge is a REMOVAL in the netted replay, never a dropped delta', () => {
    // The netted form is the escrow merge's rescue path, so a delta it drops
    // is one the durable row silently keeps while the live book no longer has
    // it. The operator purge is exactly the delta most likely to be forgotten
    // here, because it is the only removal a player never dispatched.
    const purge = (count: number): GuildBankOpDelta => ({
      op: 'admin_purge',
      itemId: 'wolf_fang',
      count,
      instance: { boundTo: 7 },
      craftedRecipeId: null,
      copperDelta: 0,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 0,
    });
    const deposit = (count: number): GuildBankOpDelta => ({ ...purge(count), op: 'deposit' });
    const base = (): GuildBankState => ({
      treasury: 10_000,
      inventory: [{ itemId: 'wolf_fang', count: 3, instance: { boundTo: 7 } }],
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    });
    // A lone purge survives netting and removes exactly its copies.
    const netted = base();
    expect(applyGuildBankDeltasTo(netted, netGuildBankOpLogForReplay([purge(2)]))).toBeNull();
    expect(fingerprint(netted)).toBe(
      fingerprint(
        (() => {
          const ordered = base();
          applyGuildBankDeltasTo(ordered, [purge(2)]);
          return ordered;
        })(),
      ),
    );
    // The removal takes 2 of the 3 units and leaves the exact bucket for the
    // survivor. The non-signer payload (`boundTo`) is per-copy identity and
    // stays on the slot: only a legacy signer relocates into a descriptor.
    expect(netted.inventory).toEqual([
      {
        itemId: 'wolf_fang',
        count: 1,
        instance: { boundTo: 7 },
        materialSources: [{ source: {}, count: 1 }],
      },
    ]);
    // And it nets AGAINST a deposit of the same identity, the same way a
    // withdraw would: deposit 2 then purge 2 is a no-op on the book.
    expect(netGuildBankOpLogForReplay([deposit(2), purge(2)])).toEqual([]);
  });

  it('the forward replay of NON-slot deltas is order independent', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rnd = rngFor(seed + 10_000);
      const book = genBook(rnd);
      const probe = clone(book);
      const deltas: GuildBankOpDelta[] = [];
      for (let i = 0; i < 3; i++) {
        const d = genDelta(rnd, probe);
        if (d.op === 'open_bank' || d.op === 'buy_slots') continue;
        if (applyGuildBankDeltasTo(probe, [d]) !== null) break;
        deltas.push(d);
      }
      if (deltas.length < 2) continue;
      const a = clone(book);
      const b = clone(book);
      if (applyGuildBankDeltasTo(a, deltas) !== null) continue;
      if (applyGuildBankDeltasTo(b, [...deltas].reverse()) !== null) continue;
      // Inventory ORDER can differ (addStacked appends), so compare the
      // conserved quantities: the treasury, the ladder, and the item multiset.
      expect(`seed ${seed}: ${fingerprint(a)}`).toBe(`seed ${seed}: ${fingerprint(b)}`);
    }
  });

  it('a slot op is recorded ABSOLUTELY, so a replay can never double-grant it', () => {
    // The whole point of recording slot ops absolutely. A relative "+6" record
    // replayed onto a base that already advanced would grant the rung twice;
    // an absolute one refuses that base outright.
    const expansion: GuildBankOpDelta = {
      op: 'buy_slots',
      itemId: null,
      count: null,
      instance: null,
      copperDelta: -GUILD_BANK_RUNG_PRICES[1],
      purchasedSlotsBefore: 24,
      purchasedSlotsAfter: 30,
    };
    const book: GuildBankState = {
      treasury: 100_000,
      inventory: [],
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    };
    expect(applyGuildBankDeltasTo(book, [expansion])).toBeNull();
    expect(book.purchasedSlots).toBe(30);
    expect(book.treasury).toBe(99_375);
    // The second replay moves NOTHING: not the ladder (a relative record would
    // have granted the rung twice) and not the treasury either.
    expect(applyGuildBankDeltasTo(book, [expansion])?.kind).toBe('ladder_behind');
    expect(book.purchasedSlots).toBe(30);
    expect(book.treasury).toBe(99_375);
    // A base BELOW the op's own `before` REFUSES: the officer who bought the
    // lower rung has not committed, so raising here would grant rungs durable
    // truth cannot justify. Nothing moves, and the save is retried.
    const behind: GuildBankState = {
      treasury: 100_000,
      inventory: [],
      purchasedSlots: 0,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    };
    expect(applyGuildBankDeltasTo(behind, [expansion])).toEqual({
      kind: 'ladder_behind',
      op: 'buy_slots',
      itemId: null,
      shortfall: 24,
      copperDelta: -GUILD_BANK_RUNG_PRICES[1],
    });
    expect(behind.purchasedSlots).toBe(0);
    expect(behind.treasury).toBe(100_000);
  });

  it('reports the DEFICIT rather than clamping when durable truth cannot satisfy the replay', () => {
    // The one thing the forward replay must never do is paper over a
    // shortfall: this session's character half durably gains what the book
    // never durably lost, which mints it permanently. It reports the shortfall
    // instead, and a PARTLY covered delta rides on as a residual the next save
    // retries.
    const empty = (): GuildBankState => ({
      treasury: 0,
      inventory: [],
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    });
    const goldOut: GuildBankOpDelta = {
      op: 'withdraw_gold',
      itemId: null,
      count: null,
      instance: null,
      craftedRecipeId: null,
      copperDelta: -250,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 0,
    };
    const fangsOut: GuildBankOpDelta = {
      op: 'withdraw',
      itemId: 'wolf_fang',
      count: 4,
      instance: null,
      craftedRecipeId: null,
      copperDelta: 0,
      purchasedSlotsBefore: 0,
      purchasedSlotsAfter: 0,
    };
    expect(applyGuildBankDeltasTo(empty(), [goldOut])).toEqual({
      kind: 'treasury_underflow',
      op: 'withdraw_gold',
      itemId: null,
      shortfall: 250,
      // SIGNED, so an operator reading the anomaly row can tell a would-be
      // mint (copper leaving the book) from a would-be destruction.
      copperDelta: -250,
    });
    expect(applyGuildBankDeltasTo(empty(), [fangsOut])).toEqual({
      kind: 'missing_items',
      op: 'withdraw',
      itemId: 'wolf_fang',
      shortfall: 4,
      copperDelta: 0,
    });
    // A partial shortfall is still a shortfall (2 of the 4 copies are there).
    const partial: GuildBankState = {
      treasury: 0,
      inventory: [{ itemId: 'wolf_fang', count: 2 }],
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    };
    const half = applyGuildBankDeltasTo(partial, [fangsOut]);
    expect(half?.shortfall).toBe(2);
    // ...and NOTHING moved: a partial withdraw would commit a character half
    // that took more than the book gave up, which is the mint the refusal
    // exists to prevent. The whole save is rolled back and retried instead.
    expect(partial.inventory).toEqual([{ itemId: 'wolf_fang', count: 2 }]);
    // A deposit whose provenance does not match the book's stack is a fresh
    // slot, never a merge that launders the marker.
    const crafted: GuildBankState = {
      treasury: 0,
      inventory: [{ itemId: 'iron_sword', count: 1 }],
      purchasedSlots: 24,
      unlockedSockets: 0,
      socketBags: [null, null, null, null],
      vault: [],
      vaultRungs: 0,
    };
    expect(
      applyGuildBankDeltasTo(crafted, [
        {
          op: 'deposit',
          itemId: 'iron_sword',
          count: 1,
          instance: null,
          craftedRecipeId: 'smith_iron_sword',
          copperDelta: 0,
          purchasedSlotsBefore: 0,
          purchasedSlotsAfter: 0,
        },
      ]),
    ).toBeNull();
    expect(crafted.inventory).toEqual([
      { itemId: 'iron_sword', count: 1 },
      { itemId: 'iron_sword', count: 1, craftedRecipeId: 'smith_iron_sword' },
    ]);
  });
});

// ---------------------------------------------------------------------------
// The operator escape hatch for a DORMANT slot (purgeDormantGuildBankSlot +
// guildBankInfoForGuild). A slot holding an item a later content change flagged
// soulbound / noMarketList / transfer-locked is refused in BOTH directions, so
// no player action can ever clear it and the disband guard refuses forever.
// This is the remedy, and its scope is the whole point: it must be unable to
// touch anything a guild could withdraw itself.
// ---------------------------------------------------------------------------

describe('purgeDormantGuildBankSlot (the admin escape hatch)', () => {
  const DORMANT = [
    { itemId: 'final_argument_greatblade', count: 1 }, // soulbound def
    { itemId: 'riding_training', count: 1 }, // noMarketList def
    { itemId: 'wolf_fang', count: 1, instance: { boundTo: 424242 } }, // bound copy
    { itemId: 'wolf_fang', count: 1, instance: { bindOnTrade: true } }, // armed copy
  ];

  it('removes each dormant dimension and returns the removed copy as evidence', () => {
    for (const slot of DORMANT) {
      const sim = makeOfficerSim();
      book(sim).inventory.push({ itemId: 'wolf_fang', count: 3 }, { ...slot } as never);
      const removed = sim.purgeDormantGuildBankSlot(GUILD_ID, 1, slot.itemId);
      expect(removed, JSON.stringify(slot)).toEqual(slot);
      // Only the dormant slot left; the ordinary stack beside it is untouched.
      expect(book(sim).inventory).toEqual([{ itemId: 'wolf_fang', count: 3 }]);
    }
  });

  it('the returned evidence is a CLONE, not a live reference into the book', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push(
      { itemId: 'wolf_fang', count: 1, instance: { boundTo: 7 } },
      { itemId: 'wolf_fang', count: 1, instance: { boundTo: 8 } },
    );
    const live = book(sim).inventory[0];
    const removed = sim.purgeDormantGuildBankSlot(GUILD_ID, 0, 'wolf_fang');
    if (!removed?.instance) throw new Error('expected an instance payload');
    // Decisive: a live reference would be the SAME object, and mutating the
    // evidence would reach the payload the surviving book slot still shares.
    expect(removed).not.toBe(live);
    expect(removed.instance).not.toBe(live.instance);
    removed.instance.boundTo = 999;
    expect(book(sim).inventory[0]).toEqual({
      itemId: 'wolf_fang',
      count: 1,
      instance: { boundTo: 8 },
    });
  });

  it('REFUSES when the named itemId does not match the slot (the index-shift guard)', () => {
    // A purge splices the slot out, so every higher index shifts down by one.
    // An operator working from a stale listing must not destroy a different
    // dormant copy than the one they read.
    const sim = makeOfficerSim();
    book(sim).inventory.push(
      { itemId: 'final_argument_greatblade', count: 1 },
      { itemId: 'riding_training', count: 1 },
    );
    const before = fingerprint(sim);
    expect(sim.purgeDormantGuildBankSlot(GUILD_ID, 1, 'final_argument_greatblade')).toBeNull();
    expect(sim.purgeDormantGuildBankSlot(GUILD_ID, 0, '')).toBeNull();
    expect(fingerprint(sim)).toBe(before);
    // The matching name still purges.
    expect(sim.purgeDormantGuildBankSlot(GUILD_ID, 1, 'riding_training')).not.toBeNull();
  });

  it('REFUSES an ordinary withdrawable slot: this is not a delete-any-item tool', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push(
      { itemId: 'wolf_fang', count: 5 },
      { itemId: 'iron_sword', count: 1, craftedRecipeId: 'smith_iron_sword' },
    );
    const before = fingerprint(sim);
    expect(sim.purgeDormantGuildBankSlot(GUILD_ID, 0, 'wolf_fang')).toBeNull();
    expect(sim.purgeDormantGuildBankSlot(GUILD_ID, 1, 'iron_sword')).toBeNull();
    expect(fingerprint(sim)).toBe(before);
  });

  it('refuses a missing book, and every out-of-range or malformed index, mutating nothing', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'final_argument_greatblade', count: 1 });
    const before = fingerprint(sim);
    for (const bad of [-1, 1, 99, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(
        sim.purgeDormantGuildBankSlot(GUILD_ID, bad, 'final_argument_greatblade'),
        String(bad),
      ).toBeNull();
    }
    expect(fingerprint(sim)).toBe(before);
    // No book for that guild at all: refuse, never mint one.
    expect(sim.purgeDormantGuildBankSlot(GUILD_ID + 1, 0, 'final_argument_greatblade')).toBeNull();
    expect(sim.guildBanks.has(GUILD_ID + 1)).toBe(false);
  });

  it('clears the disband guard once the last dormant slot is gone', () => {
    // The whole reason the hatch exists: guildBankHoldings is the disband
    // guard's read, and a dormant slot keeps it non-zero forever.
    const sim = makeOfficerSim({ treasury: 0, fullVault: false });
    book(sim).inventory.push({ itemId: 'final_argument_greatblade', count: 1 });
    expect(sim.guildBankHoldings(GUILD_ID)).toEqual({ copper: 0, items: 1 });
    expect(sim.purgeDormantGuildBankSlot(GUILD_ID, 0, 'final_argument_greatblade')).not.toBeNull();
    expect(sim.guildBankHoldings(GUILD_ID)).toEqual({ copper: 0, items: 0 });
  });

  it('draws no rng (the purge and the operator read are pure book work)', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'final_argument_greatblade', count: 1 });
    let draws = 0;
    sim.rng.setObserver(() => {
      draws++;
    });
    sim.rng.next();
    expect(draws).toBe(1); // positive control
    draws = 0;
    sim.guildBankInfoForGuild(GUILD_ID);
    sim.purgeDormantGuildBankSlot(GUILD_ID, 0, 'final_argument_greatblade'); // the success arm
    sim.purgeDormantGuildBankSlot(GUILD_ID, 0, 'final_argument_greatblade'); // and a refusal
    expect(draws).toBe(0);
    sim.rng.setObserver(null);
  });
});

describe('guildBankInfoForGuild (the ungated operator read)', () => {
  it('reads the book by guild id with no proximity, rank, or alive gate', () => {
    const sim = makeOfficerSim({ treasury: 4_242 });
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 2 });
    // Degrade the PLAYER read: DEAD is what nulls it (since the v0.35 member
    // read-only view a demotion alone keeps the stream and only drops canEdit;
    // the demotion here proves rank is irrelevant to the operator read too).
    // The player read goes null; the operator read does not.
    sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'member' });
    const p = sim.entities.get(sim.playerId);
    if (!p) throw new Error('missing player');
    p.dead = true;
    expect(sim.guildBankInfoFor(sim.playerId)).toBeNull();
    const info = sim.guildBankInfoForGuild(GUILD_ID);
    expect(info?.treasury).toBe(4_242);
    expect(info?.slots).toEqual([{ itemId: 'wolf_fang', count: 2 }]);
  });

  it('keeps the REAL instance payload on a dormant slot (the player read projects it)', () => {
    // The evidence contract: the ledger row for a purge is derived from this
    // read, so a publicInstanceView projection here would erase exactly the
    // bind identity an operator needs to reconstruct what was removed.
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 1, instance: { boundTo: 424242 } });
    expect(sim.guildBankInfoForGuild(GUILD_ID)?.slots[0].instance).toEqual({ boundTo: 424242 });
    // The player read still projects it away (unchanged behavior).
    expect(sim.guildBankInfoFor(sim.playerId)?.slots[0].instance).not.toEqual({
      boundTo: 424242,
    });
  });

  it('returns null for a guild with no loaded book (callers fail closed)', () => {
    const sim = makeOfficerSim();
    expect(sim.guildBankInfoForGuild(GUILD_ID + 1)).toBeNull();
  });

  it('never hands out a live reference into the book', () => {
    const sim = makeOfficerSim();
    book(sim).inventory.push({ itemId: 'wolf_fang', count: 1, instance: { boundTo: 7 } });
    const info = sim.guildBankInfoForGuild(GUILD_ID);
    const slot = info?.slots[0];
    if (!slot?.instance) throw new Error('expected an instance payload');
    slot.count = 9999;
    slot.instance.boundTo = 999;
    expect(book(sim).inventory[0]).toEqual({
      itemId: 'wolf_fang',
      count: 1,
      instance: { boundTo: 7 },
    });
  });
});
