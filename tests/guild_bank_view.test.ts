import { describe, expect, it } from 'vitest';
import { ITEMS as REAL_ITEMS } from '../src/sim/data';
import {
  GUILD_BANK_EXPANSION_SLOTS,
  GUILD_BANK_RUNG_PRICES,
  GUILD_BANK_SOCKET_PRICES,
  GUILD_BANK_TREASURY_CAP,
  guildBankPipeRefusal,
} from '../src/sim/guild_bank';
import { GUILD_BANK_RIGHTS, type GuildBankRight } from '../src/sim/guild_bank_rights';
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
// enablement, the expansion ladder price + affordability, and the slot click
// decision. Money stays raw copper here (the painter formats through the i18n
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

// The default snapshot models an OPENED bank (rung 0 bought: purchasedSlots
// 24); the unopened-pane suite below overrides purchasedSlots to 0. The
// capacity field rides through verbatim (the core never recomputes it), so
// fixtures keep small capacities for compact empty-pad expectations.
function guildInfo(over: Partial<GuildBankInfo> = {}): GuildBankInfo {
  return {
    treasury: 25_000,
    slots: [],
    capacity: 12,
    purchasedSlots: 24,
    nextExpansionPrice: GUILD_BANK_RUNG_PRICES[1],
    generalCapacity: 12,
    materialsCapacity: 0,
    generalUsed: 0,
    materialsUsed: 0,
    socketsUnlocked: 0,
    socketBags: [null, null, null, null],
    nextSocketPrice: GUILD_BANK_SOCKET_PRICES[0],
    canEdit: true,
    ...over,
  };
}

describe('buildGuildBankView', () => {
  it('reports hidden from a null snapshot (member / offline / away / dead / unloaded book)', () => {
    expect(buildGuildBankView(null, lookup, 0)).toEqual({ kind: 'hidden' });
  });

  it('reports an empty guild bank with a full empty pad', () => {
    const view = buildGuildBankView(guildInfo({ capacity: 12 }), lookup, 0);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.empty).toBe(true);
    expect(view.slots).toEqual([]);
    expect(view.capacity).toEqual({ used: 0, total: 12, purchasedSlots: 24, pools: null });
    expect(view.emptyCells).toBe(12);
    expect(view.hasDormant).toBe(false);
  });

  it('projects the grid preserving order, wire indices, counts, and quality', () => {
    const slots: InvSlot[] = [
      { itemId: 'sword', count: 1 },
      { itemId: 'potion', count: 5 },
      { itemId: 'bread', count: 3 },
    ];
    const view = buildGuildBankView(guildInfo({ slots, capacity: 12 }), lookup, 0);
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
    const view = buildGuildBankView(guildInfo({ slots, capacity: 12 }), lookup, 0);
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
    const view = buildGuildBankView(guildInfo({ slots, capacity: 12 }), lookup, 0);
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
      0,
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
    const view = buildGuildBankView(guildInfo({ slots: [projected], capacity: 12 }), lookup, 0);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.slots[0].dormant).toBe(false);
  });

  it('clamps the empty pad to zero for an over-capacity (tampered) book', () => {
    const slots: InvSlot[] = Array.from({ length: 14 }, () => ({ itemId: 'potion', count: 1 }));
    const view = buildGuildBankView(guildInfo({ slots, capacity: 12 }), lookup, 0);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.capacity.used).toBe(14);
    expect(view.emptyCells).toBe(0);
  });

  it('keeps the treasury RAW COPPER and derives purse-free gold enablement', () => {
    const view = buildGuildBankView(guildInfo({ treasury: 123_456 }), lookup, 0);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.treasury.copper).toBe(123_456);
    expect(view.treasury.canDepositGold).toBe(true);
    expect(view.treasury.canWithdrawGold).toBe(true);
  });

  it('disables withdraw at exactly zero treasury and deposit at exactly the cap', () => {
    const empty = buildGuildBankView(guildInfo({ treasury: 0 }), lookup, 0);
    if (empty.kind !== 'guild') throw new Error('expected guild');
    expect(empty.treasury.canWithdrawGold).toBe(false);
    expect(empty.treasury.canDepositGold).toBe(true);
    const capped = buildGuildBankView(guildInfo({ treasury: GUILD_BANK_TREASURY_CAP }), lookup, 0);
    if (capped.kind !== 'guild') throw new Error('expected guild');
    expect(capped.treasury.canDepositGold).toBe(false);
    expect(capped.treasury.canWithdrawGold).toBe(true);
    // One under the cap still deposits (the decisive boundary negative).
    const nearCap = buildGuildBankView(
      guildInfo({ treasury: GUILD_BANK_TREASURY_CAP - 1 }),
      lookup,
      0,
    );
    if (nearCap.kind !== 'guild') throw new Error('expected guild');
    expect(nearCap.treasury.canDepositGold).toBe(true);
  });

  it('carries the table price + block size and derives affordability both ways', () => {
    const price = GUILD_BANK_RUNG_PRICES[1]; // rung 1: the first treasury expansion
    const afford = buildGuildBankView(guildInfo({ treasury: price }), lookup, 0);
    if (afford.kind !== 'guild') throw new Error('expected guild');
    expect(afford.buy).toEqual({
      purchasedSlots: 24,
      nextPrice: price,
      blockSlots: GUILD_BANK_EXPANSION_SLOTS,
      maxed: false,
      affordable: true, // exactly the price affords (the sim accepts equality)
    });
    const poor = buildGuildBankView(guildInfo({ treasury: price - 1 }), lookup, 0);
    if (poor.kind !== 'guild') throw new Error('expected guild');
    expect(poor.buy?.affordable).toBe(false);
  });

  it('reports maxed once the ladder is exhausted (null price)', () => {
    const view = buildGuildBankView(
      guildInfo({
        nextExpansionPrice: null,
        purchasedSlots: 60,
        capacity: 60,
      }),
      lookup,
      0,
    );
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.buy?.maxed).toBe(true);
    expect(view.buy?.nextPrice).toBeNull();
    expect(view.buy?.affordable).toBe(false);
    expect(view.capacity.purchasedSlots).toBe(60);
  });

  it('passes the per-copy instance payload through to the slot model (tooltip lines)', () => {
    const instance = { signer: 'Anna', rolled: { masterwork: true, stats: { str: 2 } } };
    const view = buildGuildBankView(
      guildInfo({ slots: [{ itemId: 'sword', count: 1, instance }] }),
      lookup,
      0,
    );
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.slots[0].instance).toBe(instance);
  });
});

describe('guildBankSlotFocusKeys', () => {
  const keysFor = (slots: InvSlot[]): string[] => {
    const view = buildGuildBankView(guildInfo({ slots }), lookup, 0);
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
      capacity: 30,
      purchasedSlots: 30,
      nextExpansionPrice: GUILD_BANK_RUNG_PRICES[2],
    });
    const cliInfo = JSON.parse(JSON.stringify(simInfo)) as GuildBankInfo;
    const simView = buildGuildBankView(simInfo, lookup, 0);
    const cliView = buildGuildBankView(cliInfo, lookup, 0);
    expect(cliView).toEqual(simView);
    if (simView.kind !== 'guild') throw new Error('expected guild');
    expect(simView.hasDormant).toBe(true); // the mark slot
  });

  it('derives an identical UNOPENED model from both shapes (the purse rides outside the wire)', () => {
    const simInfo = guildInfo({
      treasury: 4_242,
      slots: [],
      capacity: 0,
      purchasedSlots: 0,
      nextExpansionPrice: GUILD_BANK_RUNG_PRICES[0],
    });
    const cliInfo = JSON.parse(JSON.stringify(simInfo)) as GuildBankInfo;
    const simView = buildGuildBankView(simInfo, lookup, 100_000);
    const cliView = buildGuildBankView(cliInfo, lookup, 100_000);
    expect(cliView).toEqual(simView);
    expect(simView.kind).toBe('unopened');
  });

  it('derives an identical READ-ONLY model from both shapes (canEdit false rides the wire)', () => {
    const simInfo = guildInfo({
      canEdit: false,
      treasury: 60_000,
      slots: [{ itemId: 'sword', count: 1 }],
    });
    const cliInfo = JSON.parse(JSON.stringify(simInfo)) as GuildBankInfo;
    const simView = buildGuildBankView(simInfo, lookup, 0);
    const cliView = buildGuildBankView(cliInfo, lookup, 0);
    expect(cliView).toEqual(simView);
    if (simView.kind !== 'guild') throw new Error('expected guild');
    expect(simView.access).toBe('none');
    expect(simView.buy).toBeNull();
  });

  it('FAILS CLOSED on a snapshot missing canEdit (older-server rolling-deploy skew)', () => {
    // An older server's snapshot has no canEdit field at all. The safe
    // degradation is READ-ONLY (an officer who cannot click is annoying; a
    // member offered ops the server refuses is wrong), so the derivation must
    // treat absence as false, never as true.
    const skewed = guildInfo();
    delete (skewed as Partial<GuildBankInfo>).canEdit;
    const view = buildGuildBankView(skewed, lookup, 0);
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.access).toBe('none');
    expect(view.treasury.canDepositGold).toBe(false);
    expect(view.buy).toBeNull();
  });
});

describe('the UNOPENED pane model (rung 0: purse-paid opening)', () => {
  const unopened = (over: Partial<GuildBankInfo> = {}) =>
    guildInfo({ capacity: 0, purchasedSlots: 0, nextExpansionPrice: 90_000, ...over });

  it('reports unopened (no grid) with rung 0 as the open price', () => {
    const view = buildGuildBankView(unopened(), lookup, 0);
    if (view.kind !== 'unopened') throw new Error('expected unopened');
    expect(view.open?.price).toBe(90_000); // 9g, the rung-0 literal
  });

  it('renders the WIRE price verbatim, never a table constant', () => {
    // 777777 is in no price table: a revert to any client-side constant
    // fallback (the removed GUILD_BANK_RUNG_PRICES[0] read) fails this arm.
    const view = buildGuildBankView(unopened({ nextExpansionPrice: 777_777 }), lookup, 777_777);
    if (view.kind !== 'unopened') throw new Error('expected unopened');
    expect(view.open?.price).toBe(777_777);
    expect(view.open?.affordable).toBe(true);
  });

  it('a priceless snapshot (nextExpansionPrice null) renders NO open row, even for an officer', () => {
    // Unreachable off a real sim (unopened always quotes rung 0), but the
    // client handles it honestly: no row (the read-only shape the painter
    // already renders), never a client-invented price.
    const view = buildGuildBankView(unopened({ nextExpansionPrice: null }), lookup, 10_000_000);
    if (view.kind !== 'unopened') throw new Error('expected unopened');
    expect(view.access).toBe('full');
    expect(view.open).toBeNull();
  });

  it('treasury gold enablement works from day one, exactly like the opened pane', () => {
    const rich = buildGuildBankView(unopened({ treasury: 5_000 }), lookup, 0);
    if (rich.kind !== 'unopened') throw new Error('expected unopened');
    expect(rich.treasury.copper).toBe(5_000);
    expect(rich.treasury.canDepositGold).toBe(true);
    expect(rich.treasury.canWithdrawGold).toBe(true);
    const empty = buildGuildBankView(unopened({ treasury: 0 }), lookup, 0);
    if (empty.kind !== 'unopened') throw new Error('expected unopened');
    expect(empty.treasury.canWithdrawGold).toBe(false);
  });

  it('affordability reads the OFFICER PURSE (never the treasury), with the exact boundary', () => {
    // A treasury-rich guild does not make the opening affordable: rung 0 is
    // purse-paid.
    const poor = buildGuildBankView(unopened({ treasury: 10_000_000 }), lookup, 89_999);
    if (poor.kind !== 'unopened') throw new Error('expected unopened');
    expect(poor.open?.affordable).toBe(false);
    // Exactly the price affords (the sim accepts equality).
    const exact = buildGuildBankView(unopened({ treasury: 0 }), lookup, 90_000);
    if (exact.kind !== 'unopened') throw new Error('expected unopened');
    expect(exact.open?.affordable).toBe(true);
    // A fractional (hostile) purse floors before comparing.
    const frac = buildGuildBankView(unopened(), lookup, 89_999.9);
    if (frac.kind !== 'unopened') throw new Error('expected unopened');
    expect(frac.open?.affordable).toBe(false);
  });

  it('an opened bank never yields the unopened kind (the 24-slot boundary)', () => {
    const opened = buildGuildBankView(
      guildInfo({ capacity: 24, purchasedSlots: 24, nextExpansionPrice: 25_000 }),
      lookup,
      0,
    );
    expect(opened.kind).toBe('guild');
  });
});

describe('the READ-ONLY member view (canEdit false)', () => {
  it('an officer-plus snapshot is not read-only; a member snapshot is', () => {
    const officer = buildGuildBankView(guildInfo(), lookup, 0);
    if (officer.kind !== 'guild') throw new Error('expected guild');
    expect(officer.access).toBe('full');
    const member = buildGuildBankView(guildInfo({ canEdit: false }), lookup, 0);
    if (member.kind !== 'guild') throw new Error('expected guild');
    expect(member.access).toBe('none');
  });

  it('withholds every mutating affordance: gold buttons off, no buy panel', () => {
    // A treasury both depositable and withdrawable for an officer must read
    // fully disabled for a member: the enablement carries the edit verdict,
    // not just the snapshot bounds (per-dimension negative vs. the officer
    // arm asserted above).
    const view = buildGuildBankView(
      guildInfo({ canEdit: false, treasury: 25_000, slots: [{ itemId: 'sword', count: 1 }] }),
      lookup,
      0,
    );
    if (view.kind !== 'guild') throw new Error('expected guild');
    expect(view.treasury.canDepositGold).toBe(false);
    expect(view.treasury.canWithdrawGold).toBe(false);
    expect(view.buy).toBeNull();
    // The CONTENTS still render in full: read-only means look, not blind.
    expect(view.slots.map((s) => s.itemId)).toEqual(['sword']);
    expect(view.capacity.total).toBe(12);
  });

  it('the unopened pane withholds the open-the-bank row (and its purse read)', () => {
    const view = buildGuildBankView(
      guildInfo({ canEdit: false, capacity: 0, purchasedSlots: 0, nextExpansionPrice: 90_000 }),
      lookup,
      10_000_000, // a rich purse must not conjure the officer-only open row
    );
    if (view.kind !== 'unopened') throw new Error('expected unopened');
    expect(view.access).toBe('none');
    expect(view.open).toBeNull();
    expect(view.treasury.canDepositGold).toBe(false);
    expect(view.treasury.canWithdrawGold).toBe(false);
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
      0,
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
        buy: v.buy !== null,
        unlock: v.sockets.canUnlock,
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
      bankWithdrawGold: { withdrawGold: true, buy: true, unlock: true },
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

// Bag sockets: the opened pane carries the personal bank's socket cells (the
// shared bankSocketCells rule) plus the guild-only facts: the TREASURY (never
// the purse) affords the next unlock, and a read-only viewer gets an inert row.
describe('buildGuildBankView: bag sockets', () => {
  const opened = (over: Partial<GuildBankInfo>) => {
    const view = buildGuildBankView(guildInfo(over), lookup, 0);
    if (view.kind !== 'guild') throw new Error('expected guild');
    return view;
  };

  it('a fresh bank shows four locked sockets with only the next one priced', () => {
    const view = opened({});
    expect(view.sockets.cells).toEqual([
      { kind: 'locked', socket: 0, unlockCost: GUILD_BANK_SOCKET_PRICES[0] },
      { kind: 'locked', socket: 1, unlockCost: null },
      { kind: 'locked', socket: 2, unlockCost: null },
      { kind: 'locked', socket: 3, unlockCost: null },
    ]);
    expect(view.sockets).toMatchObject({
      canUnlock: true,
      canSocket: true,
      canUnsocket: true,
    });
  });

  it('maps unlocked sockets to empty and filled cells with the bag slot line', () => {
    const view = opened({
      socketsUnlocked: 3,
      socketBags: ['pack', null, 'satchel', null],
      nextSocketPrice: GUILD_BANK_SOCKET_PRICES[3],
    });
    expect(view.sockets.cells[0]).toMatchObject({
      kind: 'filled',
      itemId: 'pack',
      slots: 10,
      slotsLineKey: 'itemUi.tooltip.bagSlots',
    });
    expect(view.sockets.cells[1]).toEqual({ kind: 'empty', socket: 1 });
    // A materials-only satchel names the materials pool its slots buy.
    expect(view.sockets.cells[2]).toMatchObject({
      kind: 'filled',
      itemId: 'satchel',
      slotsLineKey: 'itemUi.tooltip.bagSlotsMaterials',
    });
    expect(view.sockets.cells[3]).toEqual({
      kind: 'locked',
      socket: 3,
      unlockCost: GUILD_BANK_SOCKET_PRICES[3],
    });
  });

  it('a maxed bank prices nothing', () => {
    const view = opened({
      socketsUnlocked: 4,
      socketBags: [null, null, null, null],
      nextSocketPrice: null,
    });
    expect(view.sockets.cells.every((c) => c.kind === 'empty')).toBe(true);
    expect(view.sockets.unlockAffordable).toBe(false);
  });

  it('affordability reads the treasury at the exact price edge, never the purse', () => {
    const price = GUILD_BANK_SOCKET_PRICES[0];
    expect(opened({ treasury: price }).sockets.unlockAffordable).toBe(true);
    expect(opened({ treasury: price - 1 }).sockets.unlockAffordable).toBe(false);
    // A rich purse does not buy a guild socket.
    const rich = buildGuildBankView(guildInfo({ treasury: 0 }), lookup, 10_000_000_000);
    if (rich.kind !== 'guild') throw new Error('expected guild');
    expect(rich.sockets.unlockAffordable).toBe(false);
  });

  it('a read-only viewer gets the same cells, flagged read-only', () => {
    const view = opened({
      canEdit: false,
      socketsUnlocked: 1,
      socketBags: ['pack', null, null, null],
    });
    expect(view.sockets).toMatchObject({
      canUnlock: false,
      canSocket: false,
      canUnsocket: false,
    });
    expect(view.sockets.cells[0]).toMatchObject({ kind: 'filled', itemId: 'pack' });
  });
});

describe('buildGuildBankView: the two capacity pools', () => {
  it('omits the pool split while no materials pool exists', () => {
    const view = buildGuildBankView(guildInfo({}), lookup, 0);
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
      0,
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
      0,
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
