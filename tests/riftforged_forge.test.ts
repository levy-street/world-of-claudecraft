// The Riftforged Band Forge (src/sim/rift/riftforged_forge.ts) and the
// transmute pattern learn arm (items.ts useItem -> learnRiftTransmutePattern).
//
// Pins: every op's success and every refusal reason, the exact essence each
// op spends (full price), refusals never spend, a removed gem always returns
// to the bags (never destroyed), the band's gem rank cap and its rise on a
// rank-up, the D/C-to-secondary transmute refusal, bag-space safety on every
// grant, and the pattern learn gates (profession, already known, the exact
// copy spent).

import { describe, expect, it } from 'vitest';
import { bagCapacity } from '../src/sim/bags';
import { RIFT_ESSENCE_ITEM_ID } from '../src/sim/content/rift/items';
import { ITEMS } from '../src/sim/data';
import { BAND_QUEST_IDS, RIFT_CORE_IDS } from '../src/sim/rift/band_quest_data';
import {
  BEZEL_CLASP_ITEM_ID,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_CORE_ITEM_ID,
  RIFT_GEM_SOCKET_FEE,
  RIFT_SETTING_ITEM_IDS,
  RIFT_TRANSMUTE_PATTERN_PRICE,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  RIFTFORGED_BAND_ITEM_ID,
  riftTransmuteKnownKey,
  riftTransmutePatternItemId,
} from '../src/sim/rift/riftforged_band';
import type { RiftBandForgeRequest } from '../src/sim/rift/riftforged_forge_types';
import type { PlayerMeta } from '../src/sim/sim';
import { Sim } from '../src/sim/sim';
import type { InvSlot, SimEvent } from '../src/sim/types';
import { moveFarFromRiftForge, moveToRiftForge } from './helpers/rift_forge';

const AMBER_D = 'rift_gem_amber_d';
const AMBER_B = 'rift_gem_amber_b';
const AMBER_A = 'rift_gem_amber';
const ONYX_SSS = 'rift_gem_onyx_sss';
const CRIMSON_B = 'rift_gem_crimson_b';

function world(): { sim: Sim; meta: PlayerMeta } {
  const sim = new Sim({ seed: 4242, playerClass: 'warrior', autoEquip: false });
  sim.setPlayerLevel(20);
  moveToRiftForge(sim);
  const meta = sim.players.get(sim.playerId);
  if (!meta) throw new Error('no meta');
  meta.questsDone.add(BAND_QUEST_IDS.C);
  sim.drainEvents();
  return { sim, meta };
}

/** A world holding a fresh rank C band (forged through the real op). */
function bandWorld(): { sim: Sim; meta: PlayerMeta } {
  const w = world();
  w.sim.addItem(RIFT_CORE_ITEM_ID, 1);
  w.sim.addItem(RIFTFORGED_BAND_FRAME_ITEM_ID, 1);
  expect(w.sim.riftBandForge({ op: 'forge' })).toMatchObject({ ok: true, rank: 'C' });
  w.sim.drainEvents();
  return w;
}

function band(meta: PlayerMeta) {
  const slot = meta.inventory.find((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID);
  if (!slot?.instance?.riftBand) throw new Error('no band in bags');
  return slot.instance;
}

const results = (evs: SimEvent[]) => evs.filter((e) => e.type === 'riftBandForgeResult');
const logs = (evs: SimEvent[]) =>
  evs.filter((e) => e.type === 'log').map((e) => (e as { text: string }).text);
const errors = (evs: SimEvent[]) =>
  evs.filter((e) => e.type === 'error').map((e) => (e as { text: string }).text);

/** A non-stackable filler that is no part of the forge. */
const FILLER = Object.values(ITEMS).find(
  (d) => d.kind === 'armor' && !d.stackSize && !d.id.startsWith('rift'),
)?.id as string;

/** Pack every free bag slot with one filler copy each. */
function fillBags(meta: PlayerMeta): void {
  const cap = bagCapacity(meta.bags);
  while (meta.inventory.length < cap) meta.inventory.push({ itemId: FILLER, count: 1 } as InvSlot);
}

/** Refused and nothing changed: one emitted result with the reason, no log. */
function expectRefused(sim: Sim, req: RiftBandForgeRequest, reason: string): void {
  const before = JSON.stringify(sim.players.get(sim.playerId)?.inventory);
  sim.drainEvents();
  expect(sim.riftBandForge(req)).toMatchObject({ ok: false, op: req.op, reason });
  const evs = sim.drainEvents();
  expect(results(evs)).toEqual([
    expect.objectContaining({ type: 'riftBandForgeResult', ok: false, reason }),
  ]);
  expect(logs(evs)).toEqual([]);
  expect(JSON.stringify(sim.players.get(sim.playerId)?.inventory)).toBe(before);
}

describe('riftBandForge: shared gates', () => {
  it('refuses away from the Riftwright with the shared line and no result event', () => {
    const { sim } = world();
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 50);
    moveFarFromRiftForge(sim);
    sim.drainEvents();
    expect(sim.riftBandForge({ op: 'buyPattern', colour: 'amber' })).toMatchObject({
      ok: false,
      reason: 'too_far',
    });
    const evs = sim.drainEvents();
    expect(errors(evs)).toEqual(['You are too far from the Rift Forge.']);
    expect(results(evs)).toEqual([]);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID)).toBe(50);
  });

  it('refuses while dead with no result event', () => {
    const { sim } = world();
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 50);
    sim.player.hp = 0;
    sim.player.dead = true;
    sim.drainEvents();
    expect(sim.riftBandForge({ op: 'buyPattern', colour: 'amber' })).toMatchObject({
      ok: false,
      reason: 'dead',
    });
    expect(results(sim.drainEvents())).toEqual([]);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID)).toBe(50);
  });

  it('answers not_found for an unknown player', () => {
    const { sim } = world();
    expect(sim.riftBandForge({ op: 'rankUp' }, 987654)).toMatchObject({
      ok: false,
      reason: 'not_found',
    });
  });
});

describe('riftBandForge: forge', () => {
  it('protects locked Frames from explicit selection and automatic spending', () => {
    const { sim, meta } = world();
    sim.addItem(RIFT_CORE_ITEM_ID, 1);
    sim.addItemInstance(RIFTFORGED_BAND_FRAME_ITEM_ID, { locked: true });
    const frameSlot = meta.inventory.findIndex((s) => s.itemId === RIFTFORGED_BAND_FRAME_ITEM_ID);
    expectRefused(sim, { op: 'forge', frameSlot }, 'no_frame');
    expectRefused(sim, { op: 'forge' }, 'no_frame');
    sim.addItem(RIFTFORGED_BAND_FRAME_ITEM_ID, 1);
    expect(sim.riftBandForge({ op: 'forge' }).ok).toBe(true);
    expect(
      meta.inventory.find((s) => s.itemId === RIFTFORGED_BAND_FRAME_ITEM_ID)?.instance?.locked,
    ).toBe(true);
  });

  it('consumes one Core and the chosen Frame copy and grants a rank C band carrying its mark', () => {
    const { sim, meta } = world();
    sim.addItem(RIFT_CORE_ITEM_ID, 1);
    sim.addItemInstance(RIFTFORGED_BAND_FRAME_ITEM_ID, {
      rolled: { quality: 'rare', stats: {}, masterwork: true },
    });
    sim.addItem(RIFTFORGED_BAND_FRAME_ITEM_ID, 1);
    const masterworkSlot = meta.inventory.findIndex(
      (s) => s.itemId === RIFTFORGED_BAND_FRAME_ITEM_ID && s.instance?.rolled?.masterwork,
    );
    expect(masterworkSlot).toBeGreaterThanOrEqual(0);
    sim.drainEvents();
    expect(sim.riftBandForge({ op: 'forge', frameSlot: masterworkSlot })).toMatchObject({
      ok: true,
      op: 'forge',
      rank: 'C',
    });
    const evs = sim.drainEvents();
    expect(logs(evs)).toContain('Rift band forged: Riftforged Band.');
    expect(sim.countItem(RIFT_CORE_ITEM_ID)).toBe(0);
    // The plain Frame stays; the masterwork copy was the one spent.
    expect(sim.countItem(RIFTFORGED_BAND_FRAME_ITEM_ID)).toBe(1);
    expect(
      meta.inventory.some(
        (s) => s.itemId === RIFTFORGED_BAND_FRAME_ITEM_ID && s.instance?.rolled?.masterwork,
      ),
    ).toBe(false);
    const inst = band(meta);
    expect(inst.boundTo).toBe(sim.playerId);
    expect(inst.riftBand).toEqual({ rank: 'C', gems: [null, null, null, null], masterwork: true });
    expect(inst.rolled?.stats?.sta).toBe(5);
  });

  it('refuses has_band (bags, bank or worn), no_core, no_frame', () => {
    const { sim, meta } = bandWorld();
    sim.addItem(RIFT_CORE_ITEM_ID, 1);
    sim.addItem(RIFTFORGED_BAND_FRAME_ITEM_ID, 1);
    expectRefused(sim, { op: 'forge' }, 'has_band');
    // Banked counts as held.
    const idx = meta.inventory.findIndex((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID);
    const [banked] = meta.inventory.splice(idx, 1);
    meta.bank.inventory.push(banked);
    expectRefused(sim, { op: 'forge' }, 'has_band');
    // Worn counts as held.
    meta.bank.inventory.length = 0;
    meta.equipment.ring1 = RIFTFORGED_BAND_ITEM_ID;
    expectRefused(sim, { op: 'forge' }, 'has_band');
    delete meta.equipment.ring1;

    const fresh = world();
    fresh.sim.addItem(RIFTFORGED_BAND_FRAME_ITEM_ID, 1);
    expectRefused(fresh.sim, { op: 'forge' }, 'no_core');
    const noFrame = world();
    noFrame.sim.addItem(RIFT_CORE_ITEM_ID, 1);
    expectRefused(noFrame.sim, { op: 'forge' }, 'no_frame');
    // A frameSlot naming a cell that is not a Frame refuses, never slides.
    noFrame.sim.addItem(RIFTFORGED_BAND_FRAME_ITEM_ID, 1);
    const coreSlot = noFrame.meta.inventory.findIndex((s) => s.itemId === RIFT_CORE_ITEM_ID);
    expectRefused(noFrame.sim, { op: 'forge', frameSlot: coreSlot }, 'no_frame');
  });

  it('forges with full bags: the spent Core and Frame free the band its slot', () => {
    const { sim, meta } = world();
    sim.addItem(RIFT_CORE_ITEM_ID, 1);
    sim.addItem(RIFTFORGED_BAND_FRAME_ITEM_ID, 1);
    fillBags(meta);
    expect(sim.riftBandForge({ op: 'forge' })).toMatchObject({ ok: true });
    expect(sim.countItem(RIFTFORGED_BAND_ITEM_ID)).toBe(1);
  });
});

describe('riftBandForge: insert and remove', () => {
  it('inserts a gem for one clasp and the exact fee, and rebuilds the stats', () => {
    const { sim, meta } = bandWorld();
    sim.addItem(AMBER_B, 1);
    sim.addItem(BEZEL_CLASP_ITEM_ID, 2);
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 10);
    expect(sim.riftBandForge({ op: 'insert', socket: 1, gemId: AMBER_B })).toMatchObject({
      ok: true,
      op: 'insert',
      gemId: AMBER_B,
      essenceSpent: 3, // RIFT_GEM_SOCKET_FEE.B
    });
    const evs = sim.drainEvents();
    expect(logs(evs)).toContain('Rift gem inserted into Riftforged Band: Uncut Amber Rift Gem.');
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID)).toBe(10 - 3);
    expect(sim.countItem(BEZEL_CLASP_ITEM_ID)).toBe(1);
    expect(sim.countItem(AMBER_B)).toBe(0);
    const inst = band(meta);
    expect(inst.riftBand?.gems).toEqual([null, AMBER_B, null, null]);
    expect(inst.rolled?.stats).toMatchObject({ sta: 4, str: 4 });
  });

  it('refuses every insert reason without spending', () => {
    const { sim } = bandWorld();
    sim.addItem(AMBER_D, 2);
    sim.addItem(AMBER_A, 1);
    sim.addItem(BEZEL_CLASP_ITEM_ID, 1);
    expectRefused(sim, { op: 'insert', socket: 4, gemId: AMBER_D }, 'invalid');
    expectRefused(sim, { op: 'insert', socket: 0, gemId: BEZEL_CLASP_ITEM_ID }, 'invalid');
    expectRefused(sim, { op: 'insert', socket: 2, gemId: AMBER_D }, 'wrong_socket');
    expectRefused(sim, { op: 'insert', socket: 0, gemId: CRIMSON_B }, 'wrong_socket');
    // A held C-rank gem is main only: either secondary socket refuses it, and a
    // C-rank secondary id does not exist at all.
    sim.addItem('rift_gem_amber_c', 1);
    expectRefused(sim, { op: 'insert', socket: 2, gemId: 'rift_gem_amber_c' }, 'wrong_socket');
    expectRefused(sim, { op: 'insert', socket: 3, gemId: 'rift_gem_amber_c' }, 'wrong_socket');
    expectRefused(sim, { op: 'insert', socket: 2, gemId: 'rift_gem_crimson_c' }, 'invalid');
    // A rank C band caps gems at B.
    expectRefused(sim, { op: 'insert', socket: 0, gemId: AMBER_A }, 'gem_rank_cap');
    expectRefused(sim, { op: 'insert', socket: 0, gemId: AMBER_B }, 'no_gem');
    expectRefused(sim, { op: 'insert', socket: 0, gemId: AMBER_D }, 'insufficient_essence');
    sim.addItem(RIFT_ESSENCE_ITEM_ID, RIFT_GEM_SOCKET_FEE.D);
    expect(sim.riftBandForge({ op: 'insert', socket: 0, gemId: AMBER_D })).toMatchObject({
      ok: true,
    });
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID)).toBe(0);
    expectRefused(sim, { op: 'insert', socket: 0, gemId: AMBER_D }, 'socket_full');
    expectRefused(sim, { op: 'insert', socket: 1, gemId: AMBER_D }, 'no_clasp');
  });

  it('refuses no_band when the band is not in the bags', () => {
    const { sim, meta } = bandWorld();
    sim.addItem(RIFT_SETTING_ITEM_IDS.B, 1);
    meta.questsDone.add(BAND_QUEST_IDS.B);
    expectRefused(sim, { op: 'rankUp' }, 'no_core');
    meta.questsDone.delete(BAND_QUEST_IDS.B);
    sim.addItem(RIFT_CORE_IDS.B, 1);
    meta.questsDone.add(BAND_QUEST_IDS.B);
    const idx = meta.inventory.findIndex((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID);
    meta.bank.inventory.push(...meta.inventory.splice(idx, 1));
    expectRefused(sim, { op: 'rankUp' }, 'no_band');
    expectRefused(sim, { op: 'remove', socket: 0 }, 'no_band');
  });

  it('removes a gem back into the bags for one sigil and the exact fee', () => {
    const { sim, meta } = bandWorld();
    sim.addItem(AMBER_B, 1);
    sim.addItem(BEZEL_CLASP_ITEM_ID, 1);
    sim.addItem(RELEASING_SIGIL_ITEM_ID, 1);
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 20);
    sim.riftBandForge({ op: 'insert', socket: 0, gemId: AMBER_B });
    sim.drainEvents();
    expect(sim.riftBandForge({ op: 'remove', socket: 0 })).toMatchObject({
      ok: true,
      op: 'remove',
      gemId: AMBER_B,
      essenceSpent: 2,
    });
    expect(logs(sim.drainEvents())).toContain(
      'Rift gem removed from Riftforged Band: Uncut Amber Rift Gem.',
    );
    expect(sim.countItem(AMBER_B)).toBe(1);
    expect(sim.countItem(RELEASING_SIGIL_ITEM_ID)).toBe(0);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID)).toBe(20 - 3 - 2);
    expect(band(meta).riftBand?.gems).toEqual([null, null, null, null]);
    expect(band(meta).rolled?.stats).toEqual({ sta: 4 });
  });

  it('refuses every remove reason, and never destroys the gem when the bags are full', () => {
    const { sim, meta } = bandWorld();
    sim.addItem(AMBER_B, 1);
    sim.addItem(BEZEL_CLASP_ITEM_ID, 1);
    sim.addItem(RIFT_ESSENCE_ITEM_ID, RIFT_GEM_SOCKET_FEE.B + 1);
    sim.riftBandForge({ op: 'insert', socket: 0, gemId: AMBER_B });
    expectRefused(sim, { op: 'remove', socket: -1 }, 'invalid');
    expectRefused(sim, { op: 'remove', socket: 1 }, 'socket_empty');
    expectRefused(sim, { op: 'remove', socket: 0 }, 'no_sigil');
    sim.addItem(RELEASING_SIGIL_ITEM_ID, 2);
    expectRefused(sim, { op: 'remove', socket: 0 }, 'insufficient_essence');
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 10);
    // Two sigils in one stack and essence left over: nothing the remove
    // spends frees a slot, so the gem has nowhere to land.
    fillBags(meta);
    expectRefused(sim, { op: 'remove', socket: 0 }, 'bags_full');
    expect(band(meta).riftBand?.gems[0]).toBe(AMBER_B);
  });
});

describe('riftBandForge: rank up', () => {
  it('spends the next Setting, keeps the gems, raises the cap; refuses at S', () => {
    const { sim, meta } = bandWorld();
    sim.addItem(AMBER_B, 1);
    sim.addItem(BEZEL_CLASP_ITEM_ID, 3);
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 100);
    sim.addItem(AMBER_A, 1);
    sim.addItem(ONYX_SSS, 1);
    sim.riftBandForge({ op: 'insert', socket: 0, gemId: AMBER_B });
    expectRefused(sim, { op: 'rankUp' }, 'no_setting');
    sim.addItem(RIFT_SETTING_ITEM_IDS.A, 1);
    // The wrong rank's Setting does not count.
    expectRefused(sim, { op: 'rankUp' }, 'no_setting');
    sim.addItem(RIFT_SETTING_ITEM_IDS.B, 1);
    expectRefused(sim, { op: 'rankUp' }, 'no_core');
    sim.addItem(RIFT_CORE_IDS.B, 1);
    expectRefused(sim, { op: 'rankUp' }, 'no_core');
    meta.questsDone.add(BAND_QUEST_IDS.B);
    sim.drainEvents();
    expect(sim.riftBandForge({ op: 'rankUp' })).toMatchObject({ ok: true, rank: 'B' });
    expect(logs(sim.drainEvents())).toContain(
      'Rift band ranked up: Riftforged Band is now rank B.',
    );
    expect(sim.countItem(RIFT_SETTING_ITEM_IDS.B)).toBe(0);
    expect(band(meta).riftBand?.gems).toEqual([AMBER_B, null, null, null]);
    expect(band(meta).rolled?.stats).toMatchObject({ sta: 5, str: 4 });
    // B accepts A gems now, still not SSS.
    expect(sim.riftBandForge({ op: 'insert', socket: 1, gemId: AMBER_A })).toMatchObject({
      ok: true,
    });
    sim.addItem(RELEASING_SIGIL_ITEM_ID, 1);
    sim.riftBandForge({ op: 'remove', socket: 1 });
    expectRefused(sim, { op: 'insert', socket: 1, gemId: ONYX_SSS }, 'gem_rank_cap');
    for (const rank of ['A', 'S'] as const) {
      sim.addItem(RIFT_CORE_IDS[rank], 1);
      meta.questsDone.add(BAND_QUEST_IDS[rank]);
    }
    sim.riftBandForge({ op: 'rankUp' });
    const original = band(meta);
    original.enchant = 'enchant_ring_strength';
    original.riftBand!.masterwork = true;
    original.lootQuality = { version: 1, tier: 2, weights: [10, 20, 30, 40, 50] };
    sim.addItem(RIFT_SETTING_ITEM_IDS.S, 1);
    expect(sim.riftBandForge({ op: 'rankUp' })).toMatchObject({ ok: true, rank: 'S' });
    expect(band(meta)).toBe(original);
    expect(original).toMatchObject({
      rolled: { quality: 'legendary' },
      lootQuality: { tier: 2 },
      enchant: 'enchant_ring_strength',
      riftBand: { masterwork: true, gems: [AMBER_B, null, null, null] },
    });
    expect(sim.riftBandForge({ op: 'insert', socket: 1, gemId: ONYX_SSS })).toMatchObject({
      ok: true,
    });
    sim.addItem(RIFT_SETTING_ITEM_IDS.S, 1);
    expectRefused(sim, { op: 'rankUp' }, 'max_rank');
  });
});

describe('riftBandForge: transmute and patterns', () => {
  function transmuteWorld() {
    const w = world();
    w.meta.knownRecipes.add(riftTransmuteKnownKey('onyx'));
    w.meta.knownRecipes.add(riftTransmuteKnownKey('crimson'));
    return w;
  }

  it('turns a gem into the same rank in the learned colour for the exact fee', () => {
    const { sim, meta } = transmuteWorld();
    // A learned pattern works forever: no Jewelcrafting is held here.
    expect(meta.craftSkills.jewelcrafting ?? 0).toBe(0);
    sim.addItem(AMBER_B, 1);
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 10);
    expect(sim.riftBandForge({ op: 'transmute', gemId: AMBER_B, colour: 'crimson' })).toMatchObject(
      {
        ok: true,
        gemId: AMBER_B,
        resultItemId: CRIMSON_B,
        essenceSpent: 5, // RIFT_GEM_TRANSMUTE_FEE.B
      },
    );
    expect(logs(sim.drainEvents())).toContain(
      'Rift gem transmuted: Uncut Amber Rift Gem into Uncut Crimson Rift Gem.',
    );
    expect(sim.countItem(AMBER_B)).toBe(0);
    expect(sim.countItem(CRIMSON_B)).toBe(1);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID)).toBe(10 - 5);
  });

  it('refuses every transmute reason, D/C into a secondary colour included', () => {
    const { sim, meta } = transmuteWorld();
    sim.addItem(AMBER_D, 2);
    expectRefused(sim, { op: 'transmute', gemId: AMBER_D, colour: 'teal' as never }, 'invalid');
    expectRefused(sim, { op: 'transmute', gemId: AMBER_D, colour: 'crimson' }, 'bad_transmute');
    expectRefused(sim, { op: 'transmute', gemId: AMBER_D, colour: 'amber' }, 'bad_transmute');
    expectRefused(
      sim,
      { op: 'transmute', gemId: BEZEL_CLASP_ITEM_ID, colour: 'onyx' },
      'bad_transmute',
    );
    expectRefused(sim, { op: 'transmute', gemId: AMBER_D, colour: 'violet' }, 'pattern_unknown');
    expectRefused(sim, { op: 'transmute', gemId: AMBER_B, colour: 'onyx' }, 'no_gem');
    expectRefused(sim, { op: 'transmute', gemId: AMBER_D, colour: 'onyx' }, 'insufficient_essence');
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 50);
    // Two input gems in one stack: the spend frees no slot for the output.
    fillBags(meta);
    expectRefused(sim, { op: 'transmute', gemId: AMBER_D, colour: 'onyx' }, 'bags_full');
  });

  it('transmutes with full bags when spending the last input gem frees its slot', () => {
    const { sim, meta } = transmuteWorld();
    sim.addItem(AMBER_D, 1);
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 50);
    fillBags(meta);
    expect(sim.riftBandForge({ op: 'transmute', gemId: AMBER_D, colour: 'onyx' })).toMatchObject({
      ok: true,
      resultItemId: 'rift_gem_onyx_d',
    });
    expect(sim.countItem('rift_gem_onyx_d')).toBe(1);
  });

  it('buys a pattern for the full price; refuses short essence and full bags', () => {
    const { sim, meta } = world();
    const pattern = riftTransmutePatternItemId('verdant');
    sim.addItem(RIFT_ESSENCE_ITEM_ID, RIFT_TRANSMUTE_PATTERN_PRICE - 1);
    expectRefused(sim, { op: 'buyPattern', colour: 'verdant' }, 'insufficient_essence');
    expectRefused(sim, { op: 'buyPattern', colour: 'teal' as never }, 'invalid');
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 11);
    fillBags(meta);
    expectRefused(sim, { op: 'buyPattern', colour: 'verdant' }, 'bags_full');
    // Spend down to exactly the price: the essence stack empties and frees a slot.
    meta.inventory.splice(meta.inventory.length - 1, 1);
    sim.removeItem(RIFT_ESSENCE_ITEM_ID, 10);
    fillBags(meta);
    sim.drainEvents();
    expect(sim.riftBandForge({ op: 'buyPattern', colour: 'verdant' })).toMatchObject({
      ok: true,
      resultItemId: pattern,
      essenceSpent: 40, // RIFT_TRANSMUTE_PATTERN_PRICE
    });
    expect(logs(sim.drainEvents())).toContain(
      'Rift pattern purchased: Pattern: Transmute to Verdant.',
    );
    expect(sim.countItem(pattern)).toBe(1);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID)).toBe(0);
  });

  it('teaches a pattern from the bags: profession and already-known gates never consume', () => {
    const { sim, meta } = world();
    const pattern = riftTransmutePatternItemId('violet');
    sim.addItem(pattern, 1);
    sim.addItem(pattern, 1);
    meta.craftSkills.jewelcrafting = 0;
    sim.drainEvents();
    sim.useItem(pattern);
    expect(errors(sim.drainEvents())).toEqual(['You have not practiced that profession.']);
    expect(sim.countItem(pattern)).toBe(2);
    expect(meta.knownRecipes.has(riftTransmuteKnownKey('violet'))).toBe(false);

    meta.craftSkills.jewelcrafting = 1;
    const first = meta.inventory.findIndex((s) => s.itemId === pattern);
    sim.useItem(pattern, { slotIndex: first });
    const evs = sim.drainEvents();
    expect(logs(evs)).toContain('Rift transmute pattern learned: Pattern: Transmute to Violet.');
    expect(meta.knownRecipes.has(riftTransmuteKnownKey('violet'))).toBe(true);
    expect(sim.countItem(pattern)).toBe(1);

    sim.useItem(pattern);
    expect(errors(sim.drainEvents())).toEqual(['You already know that recipe.']);
    expect(sim.countItem(pattern)).toBe(1);
  });
});

describe('Band Frame replacement', () => {
  it('uses both properties of one new Frame, preserving the Legendary copy, gems and enchantment', () => {
    const { meta, sim } = bandWorld();
    const copy = band(meta);
    copy.riftBand = { rank: 'S', gems: [ONYX_SSS, null, CRIMSON_B, null], masterwork: true };
    copy.enchant = 'enchant_ring_strength';
    sim.addItemInstance(RIFTFORGED_BAND_FRAME_ITEM_ID, {
      lootQuality: { version: 1, tier: 2, weights: [10, 20, 30, 40, 50] },
    });
    const frameSlot = meta.inventory.findIndex((x) => x.itemId === RIFTFORGED_BAND_FRAME_ITEM_ID);
    const req = { op: 'reframe', frameSlot, preview: '0:1:2:0' } as const;
    expectRefused(sim, req, 'insufficient_essence');
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 20);
    expectRefused(sim, { ...req, preview: '0:1:2:1' }, 'invalid');
    expectRefused(sim, { ...req, frameSlot: 999 }, 'no_frame');
    expect(sim.riftBandForge(req)).toMatchObject({ ok: true, rank: 'S', essenceSpent: 10 });
    expect(band(meta)).toBe(copy);
    expect(copy.enchant).toBe('enchant_ring_strength');
    expect(copy.riftBand).toEqual({ rank: 'S', gems: [ONYX_SSS, null, CRIMSON_B, null] });
    expect(copy.rolled).toMatchObject({
      quality: 'legendary',
      stats: { sta: 17, str: 2, critRating: 9 },
    });
    expect(copy.lootQuality?.tier).toBe(2);
    expect(sim.countItem(RIFTFORGED_BAND_FRAME_ITEM_ID)).toBe(0);
    sim.addItemInstance(RIFTFORGED_BAND_FRAME_ITEM_ID, { rolled: { stats: {}, masterwork: true } });
    expect(
      sim.riftBandForge({
        ...req,
        frameSlot: meta.inventory.findIndex((x) => x.itemId === RIFTFORGED_BAND_FRAME_ITEM_ID),
        preview: '2:0:0:1',
      }).ok,
    ).toBe(true);
    expect(copy.lootQuality).toBeUndefined();
    expect(copy.riftBand.masterwork).toBe(true);
    expect(copy.rolled?.stats?.sta).toBe(16);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID)).toBe(0);
  });
  it('removes a D gem for just the Sigil', () => {
    const { sim, meta } = bandWorld();
    band(meta).riftBand!.gems[0] = AMBER_D;
    expectRefused(sim, { op: 'remove', socket: 0 }, 'no_sigil');
    sim.addItem(RELEASING_SIGIL_ITEM_ID, 1);
    expect(sim.riftBandForge({ op: 'remove', socket: 0 })).toMatchObject({
      ok: true,
      essenceSpent: 0,
    });
    expect(sim.countItem(AMBER_D)).toBe(1);
    expect(sim.countItem(RELEASING_SIGIL_ITEM_ID)).toBe(0);
  });
});
