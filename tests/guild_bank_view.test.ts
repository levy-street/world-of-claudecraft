import { describe, expect, it } from 'vitest';
import { ITEMS as REAL_ITEMS } from '../src/sim/data';
import { GUILD_BANK_TREASURY_CAP, guildBankPipeRefusal } from '../src/sim/guild_bank';
import { GUILD_BANK_RIGHTS, type GuildBankRight } from '../src/sim/guild_bank_rights';
import {
  GUILD_BANK_MAX_SLOTS,
  GUILD_BANK_OPEN_LEVEL,
  GUILD_BANK_SOCKET_LEVELS,
  GUILD_LEVEL_MAX,
  guildBankNextLevelSlots,
  guildBankNextSocketLevel,
  guildBankSlotsForLevel,
} from '../src/sim/guild_level';
import type { InvSlot } from '../src/sim/types';
import {
  buildGuildBankView,
  clampGoldAmount,
  coinFieldsToCopper,
  type GuildBankItemLookup,
  guildBankGoldDepositMax,
  guildBankGoldWithdrawMax,
  guildBankSlotAction,
  guildBankSlotDormant,
  guildBankSlotFocusKeys,
  hasOpenGuildBankSocket,
} from '../src/ui/guild_bank_view';
import type { GuildBankInfo } from '../src/world_api';

// The guild bank core maps the proximity + rank gated GuildBankInfo snapshot
// (null for members, offline, away, dead, or an unloaded book) to the Guild
// tab's render model: slot rows with the DORMANT flag (the pipe-refused slots
// that must render visibly distinct, never hidden: the carried-forward Phase 3
// QA line), capacity, the raw-copper treasury with its purse-free action
// enablement, the guild level line (the level sizes the bank; no gold buys
// slots), the overflow flag, and the slot click decision. Money stays raw copper here (the painter formats through the i18n
// formatMoney at the boundary); these tests pin that by asserting numbers.

// The def dimensions the client pipe predicate reads, plus quality for the tint.
const ITEMS: Record<
  string,
  {
    quality?: string;
    kind?: string;
    soulbound?: boolean;
    noMarketList?: boolean;
    bagSlots?: number;
    materialsOnly?: boolean;
  }
> = {
  sword: { quality: 'rare', kind: 'weapon' },
  potion: { quality: 'common', kind: 'potion' },
  relic: { quality: 'epic', kind: 'quest' },
  mark: { quality: 'rare', kind: 'tool', soulbound: true },
  riftplate: { quality: 'uncommon', kind: 'armor', noMarketList: true },
  bread: { kind: 'food' }, // quality-less -> 'common'
  pack: { quality: 'uncommon', kind: 'bag', bagSlots: 10 },
  satchel: { quality: 'common', kind: 'bag', bagSlots: 12, materialsOnly: true },
};
const lookup: GuildBankItemLookup = (id) => ITEMS[id];

// The default snapshot models an OPEN bank (guild level 2). The capacity field
// rides through verbatim (the core never recomputes it), so fixtures keep
// small capacities for compact empty-pad expectations.
function guildInfo(over: Partial<GuildBankInfo> = {}): GuildBankInfo {
  return {
    treasury: 25_000,
    slots: [],
    capacity: 12,
    purchasedSlots: 0,
    level: 2,
    nextLevelSlots: guildBankNextLevelSlots(2),
    generalCapacity: 12,
    materialsCapacity: 0,
    generalUsed: 0,
    materialsUsed: 0,
    socketsUnlocked: 0,
    socketBags: [null, null, null, null],
    nextSocketLevel: 3,
    canEdit: true,
    ...over,
  };
}

describe('buildGuildBankView', () => {
  it('reports hidden from a null snapshot (member / offline / away / dead / unloaded book)', () => {
    expect(buildGuildBankView(null, lookup)).toEqual({ kind: 'hidden' });
  });

  it('reports an empty guild bank with a full empty pad', () => {
    const view = buildGuildBankView(guildInfo({ capacity: 12 }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.empty).toBe(true);
    expect(view.slots).toEqual([]);
    expect(view.capacity).toEqual({ used: 0, total: 12, pools: null });
    expect(view.emptyCells).toBe(12);
    expect(view.hasDormant).toBe(false);
  });

  it('projects the grid preserving order, wire indices, counts, and quality', () => {
    const slots: InvSlot[] = [
      { itemId: 'sword', count: 1 },
      { itemId: 'potion', count: 5 },
      { itemId: 'bread', count: 3 },
    ];
    const view = buildGuildBankView(guildInfo({ slots, capacity: 12 }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.slots.map((s) => s.slotIndex)).toEqual([0, 1, 2]);
    expect(view.slots.map((s) => s.itemId)).toEqual(['sword', 'potion', 'bread']);
    expect(view.slots.map((s) => s.showCount)).toEqual([false, true, true]);
    expect(view.slots.map((s) => s.qualityKey)).toEqual(['rare', 'common', 'common']);
    expect(view.slots.every((s) => s.known)).toBe(true);
    expect(view.emptyCells).toBe(9);
    expect(view.empty).toBe(false);
  });

  it('keys the rim off instance-effective quality: a promoted copy reads legendary here too', () => {
    // The all-surfaces item-cell rule (phase 13): the shared-pool grid may not
    // strip the mark a copy wears in the bags; the plain sibling is the
    // def-only negative.
    const slots: InvSlot[] = [
      { itemId: 'sword', count: 1, instance: { rolled: { quality: 'legendary' } } },
      { itemId: 'sword', count: 1 },
    ];
    const view = buildGuildBankView(guildInfo({ slots, capacity: 12 }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.slots.map((s) => s.qualityKey)).toEqual(['legendary', 'rare']);
  });

  it('flags each pipe dimension dormant (quest / soulbound / noMarketList / transfer lock) and never drops a slot', () => {
    const slots: InvSlot[] = [
      { itemId: 'sword', count: 1 },
      { itemId: 'relic', count: 1 },
      { itemId: 'mark', count: 1 },
      { itemId: 'riftplate', count: 1 },
      { itemId: 'sword', count: 1, instance: { bindOnTrade: true } },
      { itemId: 'sword', count: 1, instance: { boundTo: 7 } },
    ];
    const view = buildGuildBankView(guildInfo({ slots, capacity: 12 }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    // Every slot stays visible at its wire index: dormant slots are flagged,
    // NEVER filtered out (the personal bank drops unknown ids; this must not).
    expect(view.slots).toHaveLength(6);
    expect(view.slots.map((s) => s.dormant)).toEqual([false, true, true, true, true, true]);
    expect(view.hasDormant).toBe(true);
  });

  it('marks an unknown id (removed def) unknown but NOT dormant: the sim allows the recovery withdraw', () => {
    const view = buildGuildBankView(
      guildInfo({ slots: [{ itemId: 'gone_item', count: 2 }], capacity: 12 }),
      lookup,
    );
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.slots[0].known).toBe(false);
    expect(view.slots[0].dormant).toBe(false);
    expect(view.slots[0].qualityKey).toBe('common');
    expect(view.hasDormant).toBe(false);
  });

  it('a dormant slot whose ONLY lock was projected away renders as an ordinary slot (the wire hides bind identity by design)', () => {
    // The sim ships a pipe-refused slot through publicInstanceView, which strips
    // boundTo/bindOnTrade; the client cannot flag that copy and its withdraw
    // round-trips to the sim's localized refusal instead. Pin the projection
    // shape so a future publicInstanceView change re-opens this decision.
    const projected: InvSlot = { itemId: 'sword', count: 1, instance: { signer: 'Ada' } };
    const view = buildGuildBankView(guildInfo({ slots: [projected], capacity: 12 }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.slots[0].dormant).toBe(false);
  });

  it('clamps the empty pad to zero for an over-capacity (tampered) book', () => {
    const slots: InvSlot[] = Array.from({ length: 14 }, () => ({ itemId: 'potion', count: 1 }));
    const view = buildGuildBankView(guildInfo({ slots, capacity: 12 }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.capacity.used).toBe(14);
    expect(view.emptyCells).toBe(0);
  });

  it('keeps the treasury RAW COPPER and derives purse-free gold enablement', () => {
    const view = buildGuildBankView(guildInfo({ treasury: 123_456 }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.treasury.copper).toBe(123_456);
    expect(view.treasury.canDepositGold).toBe(true);
    expect(view.treasury.canWithdrawGold).toBe(true);
  });

  it('disables withdraw at exactly zero treasury and deposit at exactly the cap', () => {
    const empty = buildGuildBankView(guildInfo({ treasury: 0 }), lookup);
    if (empty.kind !== 'guild') throw new Error('expected guild');
    expect(empty.treasury.canWithdrawGold).toBe(false);
    expect(empty.treasury.canDepositGold).toBe(true);
    const capped = buildGuildBankView(guildInfo({ treasury: GUILD_BANK_TREASURY_CAP }), lookup);
    if (capped.kind !== 'guild') throw new Error('expected guild');
    expect(capped.treasury.canDepositGold).toBe(false);
    expect(capped.treasury.canWithdrawGold).toBe(true);
    // One under the cap still deposits (the decisive boundary negative).
    const nearCap = buildGuildBankView(
      guildInfo({ treasury: GUILD_BANK_TREASURY_CAP - 1 }),
      lookup,
    );
    if (nearCap.kind !== 'guild') throw new Error('expected guild');
    expect(nearCap.treasury.canDepositGold).toBe(true);
  });

  it('passes the per-copy instance payload through to the slot model (tooltip lines)', () => {
    const instance = { signer: 'Anna', rolled: { masterwork: true, stats: { str: 2 } } };
    const view = buildGuildBankView(
      guildInfo({ slots: [{ itemId: 'sword', count: 1, instance }] }),
      lookup,
    );
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.slots[0].instance).toBe(instance);
  });
});

describe('guildBankSlotFocusKeys', () => {
  const keysFor = (slots: InvSlot[]): string[] => {
    const view = buildGuildBankView(guildInfo({ slots }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    return guildBankSlotFocusKeys(view.slots);
  };

  it('follows a semantic copy across preceding removal and unrelated reorder', () => {
    const ada = { itemId: 'sword', count: 1, instance: { signer: 'Ada' } };
    const bea = { itemId: 'sword', count: 1, instance: { signer: 'Bea' } };
    const potion = { itemId: 'potion', count: 5 };
    const original = keysFor([potion, ada, bea]);
    const reordered = keysFor([bea, ada]);
    expect(reordered[1]).toBe(original[1]);
    expect(reordered[0]).toBe(original[2]);
  });

  it('invalidates an indistinguishable duplicate group when one copy disappears', () => {
    const duplicateA = { itemId: 'potion', count: 2 };
    const duplicateB = { itemId: 'potion', count: 7 };
    const duplicateKeys = keysFor([duplicateA, duplicateB]);
    const [survivorKey] = keysFor([duplicateB]);
    expect(new Set(duplicateKeys).size).toBe(2);
    expect(duplicateKeys).not.toContain(survivorKey);
  });

  it('uses crafted provenance and canonical instance fields as copy identity', () => {
    const recipeA = keysFor([{ itemId: 'potion', count: 1, craftedRecipeId: 'recipe_a' }]);
    const recipeB = keysFor([{ itemId: 'potion', count: 1, craftedRecipeId: 'recipe_b' }]);
    expect(recipeA).not.toEqual(recipeB);
    const ordered = keysFor([
      { itemId: 'sword', count: 1, instance: { signer: 'Ada', rolled: { stats: { str: 2 } } } },
    ]);
    const reordered = keysFor([
      { itemId: 'sword', count: 1, instance: { rolled: { stats: { str: 2 } }, signer: 'Ada' } },
    ]);
    expect(reordered).toEqual(ordered);
  });
});

describe('guildBankSlotDormant', () => {
  it('mirrors the sim pipe per dimension, and a plain copy is never dormant', () => {
    expect(guildBankSlotDormant({ itemId: 'sword' }, ITEMS.sword)).toBe(false);
    expect(guildBankSlotDormant({ itemId: 'relic' }, ITEMS.relic)).toBe(true);
    expect(guildBankSlotDormant({ itemId: 'mark' }, ITEMS.mark)).toBe(true);
    expect(guildBankSlotDormant({ itemId: 'riftplate' }, ITEMS.riftplate)).toBe(true);
    expect(
      guildBankSlotDormant({ itemId: 'sword', instance: { bindOnTrade: true } }, ITEMS.sword),
    ).toBe(true);
    expect(guildBankSlotDormant({ itemId: 'sword', instance: { boundTo: 3 } }, ITEMS.sword)).toBe(
      true,
    );
    // An unlocked instanced copy is not dormant.
    expect(
      guildBankSlotDormant({ itemId: 'sword', instance: { signer: 'Ada' } }, ITEMS.sword),
    ).toBe(false);
    // Unknown def: not dormant (the recovery withdraw is allowed), even locked
    // payloads still flag through the per-copy dimension.
    expect(guildBankSlotDormant({ itemId: 'gone' }, undefined)).toBe(false);
    expect(guildBankSlotDormant({ itemId: 'gone', instance: { boundTo: 3 } }, undefined)).toBe(
      true,
    );
  });
});

describe('guildBankSlotAction', () => {
  const stack: InvSlot = { itemId: 'potion', count: 5 };
  const single: InvSlot = { itemId: 'sword', count: 1 };
  const instanced: InvSlot = { itemId: 'sword', count: 3, instance: { signer: 'Ada' } };

  it('withdraws whole on a plain click', () => {
    expect(guildBankSlotAction(stack, 2, false, false, true)).toEqual({
      kind: 'withdraw',
      slotIndex: 2,
    });
  });

  it('opens the split prompt on shift over a splittable fungible stack', () => {
    expect(guildBankSlotAction(stack, 1, true, false, true)).toEqual({
      kind: 'withdrawPartial',
      slotIndex: 1,
      max: 5,
    });
  });

  it('never splits a single count or an instanced stack (moves whole)', () => {
    expect(guildBankSlotAction(single, 0, true, false, true)).toEqual({
      kind: 'withdraw',
      slotIndex: 0,
    });
    expect(guildBankSlotAction(instanced, 3, true, false, true)).toEqual({
      kind: 'withdraw',
      slotIndex: 3,
    });
  });

  it('a DORMANT slot always sends the plain withdraw (round-tripping to the sim refusal), never the split prompt', () => {
    expect(guildBankSlotAction(stack, 1, true, true, true)).toEqual({
      kind: 'withdraw',
      slotIndex: 1,
    });
    expect(guildBankSlotAction(stack, 1, false, true, true)).toEqual({
      kind: 'withdraw',
      slotIndex: 1,
    });
  });

  it('an empty cell is a no-op', () => {
    expect(guildBankSlotAction(undefined, 9, false, false, true)).toEqual({ kind: 'none' });
  });
});

describe('gold prompt math', () => {
  it('composes coin fields with per-field floors and non-negative clamps', () => {
    expect(coinFieldsToCopper(2, 3, 45)).toBe(20_345);
    expect(coinFieldsToCopper(0, 0, 0)).toBe(0);
    expect(coinFieldsToCopper(1.9, -5, Number.NaN)).toBe(10_000); // floor, clamp, NaN->0
  });

  it('bounds a deposit by the purse and the treasury headroom', () => {
    expect(guildBankGoldDepositMax(50_000, 0)).toBe(50_000);
    expect(guildBankGoldDepositMax(50_000, GUILD_BANK_TREASURY_CAP - 10)).toBe(10);
    expect(guildBankGoldDepositMax(0, 0)).toBe(0);
    expect(guildBankGoldDepositMax(50_000, GUILD_BANK_TREASURY_CAP)).toBe(0);
  });

  it('bounds a withdraw by the treasury and the integer-safe purse headroom', () => {
    expect(guildBankGoldWithdrawMax(0, 70_000)).toBe(70_000);
    expect(guildBankGoldWithdrawMax(Number.MAX_SAFE_INTEGER - 5, 70_000)).toBe(5);
    expect(guildBankGoldWithdrawMax(Number.MAX_SAFE_INTEGER, 70_000)).toBe(0);
    expect(guildBankGoldWithdrawMax(0, 0)).toBe(0);
  });

  it('clamps a submit into (0, max] and refuses zero/negative/NaN with null', () => {
    expect(clampGoldAmount(500, 1_000)).toBe(500);
    expect(clampGoldAmount(2_000, 1_000)).toBe(1_000);
    expect(clampGoldAmount(0, 1_000)).toBeNull();
    expect(clampGoldAmount(-5, 1_000)).toBeNull();
    expect(clampGoldAmount(Number.NaN, 1_000)).toBeNull();
    expect(clampGoldAmount(500, 0)).toBeNull(); // no headroom at all refuses
  });
});

describe('dormant predicate parity with the sim pipe', () => {
  // The client predicate (guildBankSlotDormant) and the sim's withdraw gate
  // (guildBankPipeRefusal) must agree slot for slot, or the Guild tab renders
  // a withdrawable slot as locked (or a locked one as ordinary). Sweep the
  // WHOLE merged item table so a refusal dimension added to the sim on any
  // real def (the realistic content-update vector) fails here the day it
  // lands, plus the per-copy lock arms the def sweep cannot carry.
  it('agrees with guildBankPipeRefusal for every def in the merged item table', () => {
    let dormantDefs = 0;
    for (const id of Object.keys(REAL_ITEMS)) {
      const slot: InvSlot = { itemId: id, count: 1 };
      const refused = guildBankPipeRefusal(slot) !== null;
      // The client mirror is documented as the WITHDRAW-side predicate, and the
      // sim's refusal SET is claimed direction-independent, so sweep BOTH arms
      // over the whole table: a `dir`-conditional slipping into the refusal
      // decision (not just its wording) reddens here.
      expect(guildBankPipeRefusal(slot, 'withdraw') !== null, id).toBe(refused);
      if (refused) dormantDefs++;
      expect(guildBankSlotDormant(slot, REAL_ITEMS[id]), id).toBe(refused);
    }
    // Vacuity guard: the sweep must exercise REAL positives (the table carries
    // quest/soulbound/noMarketList defs); an all-false sweep proves nothing.
    expect(dormantDefs).toBeGreaterThan(0);
  });

  it('agrees on the per-copy transfer-lock arms and the unlocked instanced copy', () => {
    const plain = Object.keys(REAL_ITEMS).find(
      (id) => guildBankPipeRefusal({ itemId: id, count: 1 }) === null,
    ) as string;
    for (const instance of [{ boundTo: 3 }, { bindOnTrade: true as const }]) {
      const slot: InvSlot = { itemId: plain, count: 1, instance };
      expect(guildBankSlotDormant(slot, REAL_ITEMS[plain])).toBe(true);
      expect(guildBankPipeRefusal(slot)).not.toBeNull();
    }
    const signed: InvSlot = { itemId: plain, count: 1, instance: { signer: 'Ada' } };
    expect(guildBankSlotDormant(signed, REAL_ITEMS[plain])).toBe(false);
    expect(guildBankPipeRefusal(signed)).toBeNull();
  });
});

describe('ClientWorld-vs-Sim parity', () => {
  // The Sim would expose a cloned snapshot directly; a ClientWorld mirrors it
  // from a server snapshot (a JSON round-trip). Drive the model from both and
  // assert identical output (the bank_view parity idiom).
  it('derives an identical model from a Sim-shaped object and its JSON mirror', () => {
    const simInfo = guildInfo({
      treasury: 777_777,
      slots: [
        { itemId: 'sword', count: 1, instance: { signer: 'Ada' } },
        { itemId: 'potion', count: 9 },
        { itemId: 'mark', count: 1 },
      ],
      capacity: 85,
      level: 3,
      nextLevelSlots: guildBankNextLevelSlots(3),
    });
    const cliInfo = JSON.parse(JSON.stringify(simInfo)) as GuildBankInfo;
    const simView = buildGuildBankView(simInfo, lookup);
    const cliView = buildGuildBankView(cliInfo, lookup);
    expect(cliView).toEqual(simView);
    if (simView.kind !== 'guild') throw new Error('expected guild');
    expect(simView.hasDormant).toBe(true); // the mark slot
  });

  it('derives an identical READ-ONLY model from both shapes (canEdit false rides the wire)', () => {
    const simInfo = guildInfo({
      canEdit: false,
      treasury: 60_000,
      slots: [{ itemId: 'sword', count: 1 }],
    });
    const cliInfo = JSON.parse(JSON.stringify(simInfo)) as GuildBankInfo;
    const simView = buildGuildBankView(simInfo, lookup);
    const cliView = buildGuildBankView(cliInfo, lookup);
    expect(cliView).toEqual(simView);
    if (simView.kind !== 'guild') throw new Error('expected guild');
    expect(simView.access).toBe('none');
  });

  it('FAILS CLOSED on a snapshot missing canEdit (older-server rolling-deploy skew)', () => {
    // An older server's snapshot has no canEdit field at all. The safe
    // degradation is READ-ONLY (an officer who cannot click is annoying; a
    // member offered ops the server refuses is wrong), so the derivation must
    // treat absence as false, never as true.
    const skewed = guildInfo();
    delete (skewed as Partial<GuildBankInfo>).canEdit;
    const view = buildGuildBankView(skewed, lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.access).toBe('none');
    expect(view.treasury.canDepositGold).toBe(false);
  });
});

describe('the READ-ONLY member view (canEdit false)', () => {
  it('an officer-plus snapshot is not read-only; a member snapshot is', () => {
    const officer = buildGuildBankView(guildInfo(), lookup);
    if (officer.kind !== 'guild') throw new Error('expected guild');
    expect(officer.access).toBe('full');
    const member = buildGuildBankView(guildInfo({ canEdit: false }), lookup);
    if (member.kind !== 'guild') throw new Error('expected guild');
    expect(member.access).toBe('none');
  });

  it('withholds every mutating affordance: gold buttons off', () => {
    // A treasury both depositable and withdrawable for an officer must read
    // fully disabled for a member: the enablement carries the edit verdict,
    // not just the snapshot bounds (per-dimension negative vs. the officer
    // arm asserted above).
    const view = buildGuildBankView(
      guildInfo({ canEdit: false, treasury: 25_000, slots: [{ itemId: 'sword', count: 1 }] }),
      lookup,
    );
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.treasury.canDepositGold).toBe(false);
    expect(view.treasury.canWithdrawGold).toBe(false);
    // The CONTENTS still render in full: read-only means look, not blind.
    expect(view.slots.map((s) => s.itemId)).toEqual(['sword']);
    expect(view.capacity.total).toBe(12);
  });

  it('a read-only slot click does NOTHING: no withdraw, no split prompt', () => {
    const stack: InvSlot = { itemId: 'potion', count: 5 };
    expect(guildBankSlotAction(stack, 2, false, false, false)).toEqual({ kind: 'none' });
    expect(guildBankSlotAction(stack, 2, true, false, false)).toEqual({ kind: 'none' });
    // The dormant arm is inert too (no refusal round-trip for a viewer who
    // was told the pane is read-only).
    expect(guildBankSlotAction(stack, 2, false, true, false)).toEqual({ kind: 'none' });
  });
});

describe('a rank holding only some bank rights', () => {
  const rich = { treasury: 10_000_000, socketsUnlocked: 1 };
  const view = (rights: GuildBankRight[], over: Partial<GuildBankInfo> = {}) => {
    const v = buildGuildBankView(
      guildInfo({ ...rich, canEdit: rights.length > 0, rights, ...over }),
      lookup,
    );
    if (v.kind !== 'guild') throw new Error('expected guild');
    return v;
  };

  it('reads as limited, and each right turns on exactly its own control', () => {
    const controls = (rights: GuildBankRight[]) => {
      const v = view(rights, {
        slots: [
          { itemId: 'sword', count: 1 },
          { itemId: 'copper_ore', count: 5 },
        ],
      });
      return {
        depositGold: v.treasury.canDepositGold,
        withdrawGold: v.treasury.canWithdrawGold,
        socket: v.sockets.canSocket,
        unsocket: v.sockets.canUnsocket,
        takeItem: v.slots[0].canWithdraw,
        takeMaterial: v.slots[1].canWithdraw,
      };
    };
    const off = controls([]);
    expect(Object.values(off).some(Boolean)).toBe(false);
    const on: Record<GuildBankRight, Partial<typeof off>> = {
      bankDepositGold: { depositGold: true },
      bankWithdrawGold: { withdrawGold: true },
      bankDepositItems: { socket: true },
      bankWithdrawItems: { unsocket: true, takeItem: true },
      bankDepositMaterials: {},
      bankWithdrawMaterials: { takeMaterial: true },
    };
    for (const right of GUILD_BANK_RIGHTS) {
      expect(controls([right]), right).toEqual({ ...off, ...on[right] });
      expect(view([right]).access, right).toBe('some');
    }
  });

  it('names the gold moves the RANK rules out, never an empty or a full treasury', () => {
    const blocked = (rights: GuildBankRight[], over: Partial<GuildBankInfo> = {}) =>
      view(rights, over).treasury.rankBlocked;
    expect(blocked(['bankDepositItems'])).toEqual(['deposit', 'withdraw']);
    expect(blocked(['bankDepositGold'])).toEqual(['withdraw']);
    expect(blocked(['bankWithdrawGold'])).toEqual(['deposit']);
    expect(blocked([...GUILD_BANK_RIGHTS], { treasury: 0 })).toEqual([]);
    // No right at all: the pane's own note already says it.
    expect(blocked([])).toEqual([]);
  });

  it('an older server that sends no rights list still reads canEdit', () => {
    expect(view([], { canEdit: true, rights: undefined }).access).toBe('full');
    expect(view([], { canEdit: false, rights: undefined }).access).toBe('none');
    expect(view([...GUILD_BANK_RIGHTS]).access).toBe('full');
  });
});

// Bag sockets open FREE with the guild level (GUILD_BANK_SOCKET_LEVELS): the
// pane carries the personal bank's filled-cell facts (the shared
// bankSocketCells rule), a locked cell names the level that opens it, and a
// bag left in a socket the level has not opened stays filled but INACTIVE.
describe('buildGuildBankView: bag sockets', () => {
  const opened = (over: Partial<GuildBankInfo>) => {
    const view = buildGuildBankView(guildInfo(over), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    return view;
  };

  it('a level-2 bank shows four locked sockets, each naming the level that opens it', () => {
    const view = opened({});
    expect(view.sockets.cells).toEqual([
      { kind: 'locked', socket: 0, openLevel: 3 },
      { kind: 'locked', socket: 1, openLevel: 6 },
      { kind: 'locked', socket: 2, openLevel: 9 },
      { kind: 'locked', socket: 3, openLevel: 12 },
    ]);
    expect(view.sockets.cells.map((c) => (c.kind === 'locked' ? c.openLevel : null))).toEqual([
      ...GUILD_BANK_SOCKET_LEVELS,
    ]);
    expect(view.sockets).toEqual(expect.objectContaining({ canSocket: true, canUnsocket: true }));
    expect('canUnlock' in view.sockets).toBe(false);
  });

  it('maps open sockets to empty and filled cells with the bag slot line', () => {
    const view = opened({
      socketsUnlocked: 3,
      socketBags: ['pack', null, 'satchel', null],
    });
    expect(view.sockets.cells[0]).toMatchObject({
      kind: 'filled',
      itemId: 'pack',
      slots: 10,
      slotsLineKey: 'itemUi.tooltip.bagSlots',
      inactive: false,
    });
    expect(view.sockets.cells[1]).toEqual({ kind: 'empty', socket: 1 });
    // A materials-only satchel names the materials pool its slots buy.
    expect(view.sockets.cells[2]).toMatchObject({
      kind: 'filled',
      itemId: 'satchel',
      slotsLineKey: 'itemUi.tooltip.bagSlotsMaterials',
      inactive: false,
    });
    expect(view.sockets.cells[3]).toEqual({ kind: 'locked', socket: 3, openLevel: 12 });
  });

  it('a bag in a socket past the open count stays filled, flagged inactive', () => {
    // A book from the retired paid unlock at a level that opens one socket:
    // the second bag is kept and shown, never dropped.
    const view = opened({ socketsUnlocked: 1, socketBags: ['pack', 'pack', null, null] });
    expect(view.sockets.cells[0]).toMatchObject({ kind: 'filled', inactive: false });
    expect(view.sockets.cells[1]).toMatchObject({ kind: 'filled', itemId: 'pack', inactive: true });
    expect(view.sockets.cells[2]).toEqual({ kind: 'locked', socket: 2, openLevel: 9 });
  });

  it('all four open at the top socket level', () => {
    const view = opened({ socketsUnlocked: 4, socketBags: [null, null, null, null] });
    expect(view.sockets.cells.every((c) => c.kind === 'empty')).toBe(true);
  });

  it('a read-only viewer gets the same cells, flagged read-only', () => {
    const view = opened({
      canEdit: false,
      socketsUnlocked: 1,
      socketBags: ['pack', null, null, null],
    });
    expect(view.sockets).toMatchObject({ canSocket: false, canUnsocket: false });
    expect(view.sockets.cells[0]).toMatchObject({ kind: 'filled', itemId: 'pack' });
  });
});

describe('buildGuildBankView: the two capacity pools', () => {
  it('omits the pool split while no materials pool exists', () => {
    const view = buildGuildBankView(guildInfo({}), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.capacity.pools).toBeNull();
  });

  it('reports both pools verbatim once a materials satchel adds one', () => {
    const view = buildGuildBankView(
      guildInfo({
        capacity: 36,
        generalCapacity: 24,
        materialsCapacity: 12,
        generalUsed: 5,
        materialsUsed: 3,
      }),
      lookup,
    );
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.capacity.pools).toEqual({
      generalUsed: 5,
      generalTotal: 24,
      materialsUsed: 3,
      materialsTotal: 12,
    });
  });

  it('keeps the split visible when materials are stranded past a removed satchel', () => {
    const view = buildGuildBankView(
      guildInfo({ generalCapacity: 24, materialsCapacity: 0, materialsUsed: 2 }),
      lookup,
    );
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.capacity.pools?.materialsUsed).toBe(2);
  });
});

describe('hasOpenGuildBankSocket: the bags-side socket click gate', () => {
  it('is true only for an editor with an EMPTY unlocked socket', () => {
    const base = { canEdit: true, socketsUnlocked: 2, socketBags: ['pack', null, null, null] };
    expect(hasOpenGuildBankSocket(base)).toBe(true);
    expect(hasOpenGuildBankSocket({ ...base, socketBags: ['pack', 'satchel', null, null] })).toBe(
      false,
    );
    // The empty sockets past the unlocked count are locked, not open.
    expect(hasOpenGuildBankSocket({ ...base, socketsUnlocked: 0 })).toBe(false);
    expect(hasOpenGuildBankSocket({ ...base, canEdit: false })).toBe(false);
    // Some other right is not enough: a socketed bag is an item deposit.
    expect(hasOpenGuildBankSocket({ ...base, rights: ['bankWithdrawItems'] })).toBe(false);
    expect(hasOpenGuildBankSocket({ ...base, rights: ['bankDepositItems'] })).toBe(true);
  });

  it('is false for a missing snapshot or a thin fake without socket fields', () => {
    expect(hasOpenGuildBankSocket(null)).toBe(false);
    expect(hasOpenGuildBankSocket(undefined)).toBe(false);
    expect(
      hasOpenGuildBankSocket({ canEdit: true } as unknown as Parameters<
        typeof hasOpenGuildBankSocket
      >[0]),
    ).toBe(false);
  });
});

describe('the guild level line and overflow (the level sizes the bank)', () => {
  // A snapshot the way the sim builds it for a given level: capacity is the
  // level's slots, nextLevelSlots the next level's (null when it adds none).
  const atLevel = (level: number, over: Partial<GuildBankInfo> = {}) =>
    guildInfo({
      level,
      capacity: guildBankSlotsForLevel(level),
      nextLevelSlots: guildBankNextLevelSlots(level),
      nextSocketLevel: guildBankNextSocketLevel(level),
      ...over,
    });

  it('level 1 is CLOSED: no slots, the opening level next, the opening slot count quoted', () => {
    const view = buildGuildBankView(atLevel(1), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.level).toEqual({
      level: 1,
      slots: 0,
      nextSlots: 70,
      open: false,
      openLevel: 2,
      nextSocketLevel: 3,
    });
    expect(GUILD_BANK_OPEN_LEVEL).toBe(2);
    expect(view.capacity).toEqual({ used: 0, total: 0, pools: null });
    expect(view.emptyCells).toBe(0);
    expect(view.overflow).toBe(false);
    // The treasury still works while the item store is closed.
    expect(view.treasury.canDepositGold).toBe(true);
    expect(view.treasury.canWithdrawGold).toBe(true);
  });

  it('level 2 opens the bank at 70 slots and quotes 85 for level 3', () => {
    const view = buildGuildBankView(atLevel(2), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.level).toEqual({
      level: 2,
      slots: 70,
      nextSlots: 85,
      open: true,
      openLevel: 2,
      nextSocketLevel: 3,
    });
    expect(view.emptyCells).toBe(70);
  });

  it('level 20 is the top bank size (300): nothing more is quoted', () => {
    const view = buildGuildBankView(atLevel(20), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.level).toEqual({
      level: 20,
      slots: 300,
      nextSlots: null,
      open: true,
      openLevel: 2,
      nextSocketLevel: null,
    });
    expect(GUILD_BANK_MAX_SLOTS).toBe(300);
    // A guild past level 20 keeps the 300 slots and still quotes nothing.
    const top = buildGuildBankView(atLevel(GUILD_LEVEL_MAX), lookup);
    if (top.kind !== 'guild') throw new Error('expected guild');
    expect(top.level.slots).toBe(300);
    expect(top.level.nextSlots).toBeNull();
  });

  it('a level-1 bank still holding items is in OVERFLOW and every item still renders', () => {
    const slots: InvSlot[] = [
      { itemId: 'sword', count: 1 },
      { itemId: 'potion', count: 5 },
      { itemId: 'relic', count: 1 },
    ];
    const view = buildGuildBankView(atLevel(1, { slots }), lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.overflow).toBe(true);
    expect(view.level.open).toBe(false);
    // Nothing is dropped or truncated: same order, same wire indices.
    expect(view.slots.map((s) => s.itemId)).toEqual(['sword', 'potion', 'relic']);
    expect(view.slots.map((s) => s.slotIndex)).toEqual([0, 1, 2]);
    expect(view.capacity).toEqual({ used: 3, total: 0, pools: null });
    expect(view.emptyCells).toBe(0);
    // Withdraw stays possible from an overflowing bank.
    expect(guildBankSlotAction(slots[1], 1, false, false, view.slots[1].canWithdraw)).toEqual({
      kind: 'withdraw',
      slotIndex: 1,
    });
  });

  it('an open bank over its level size overflows; exactly full does not', () => {
    const full = Array.from({ length: 70 }, () => ({ itemId: 'potion', count: 1 }));
    const exact = buildGuildBankView(atLevel(2, { slots: full }), lookup);
    if (exact.kind !== 'guild') throw new Error('expected guild');
    expect(exact.overflow).toBe(false);
    const over = buildGuildBankView(
      atLevel(2, { slots: [...full, { itemId: 'sword', count: 1 }] }),
      lookup,
    );
    if (over.kind !== 'guild') throw new Error('expected guild');
    expect(over.overflow).toBe(true);
    expect(over.slots).toHaveLength(71);
  });

  it('reads a snapshot with no level (an older server) as the closed level 1', () => {
    const skewed = guildInfo({ capacity: 0 });
    delete (skewed as Partial<GuildBankInfo>).level;
    const view = buildGuildBankView(skewed, lookup);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.level.level).toBe(1);
    expect(view.level.open).toBe(false);
  });
});
