// Riftforged Band disposal (docs/design/riftforged-band.md): discard, salvage
// and disenchant all return every socketed gem to the owner (bags, or a
// Ravenpost letter when the bags cannot fit them), and the band is never
// vendor-sold (noVendorSell: the sale is refused, no buyback row appears).
import { describe, expect, it } from 'vitest';
import { bagPools, fitsAll } from '../src/sim/bags';
import { ITEMS } from '../src/sim/data';
import { evaluateDisenchantAdmission, resolveDisenchant } from '../src/sim/professions/enchanting';
import { evaluateSalvageAdmission, resolveSalvage } from '../src/sim/professions/salvage';
import { RIFTFORGED_BAND_ITEM_ID } from '../src/sim/rift/riftforged_band';
import {
  returnRiftforgedBandGems,
  riftforgedGemReturnStacks,
} from '../src/sim/rift/riftforged_disposal';
import {
  createRiftforgedBandInstance,
  rebuildRiftforgedBandStats,
} from '../src/sim/rift/riftforged_instance';
import { Sim } from '../src/sim/sim';
import type { Entity, ItemInstancePayload } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';

const GEMS = ['rift_gem_amber_c', 'rift_gem_amber_c', 'rift_gem_crimson_b', null];
const FILLER = 'oiled_boots'; // armor, stack 1

function bandWithGems(pid: number): ItemInstancePayload {
  const instance = createRiftforgedBandInstance(pid);
  instance.riftBand = { rank: 'C', gems: [...GEMS] };
  rebuildRiftforgedBandStats(instance);
  return instance;
}

function setup(seed = 5) {
  const sim = new Sim({ seed, playerClass: 'warrior', autoEquip: false });
  const pid = sim.playerId;
  const meta = sim.players.get(pid)!;
  sim.addItemInstance(RIFTFORGED_BAND_ITEM_ID, bandWithGems(pid), pid);
  return { sim, pid, meta };
}

const bandSlot = (meta: { inventory: { itemId: string }[] }) =>
  meta.inventory.findIndex((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID);

function expectGemsInBags(sim: Sim, pid: number): void {
  expect(sim.ctx.countItem('rift_gem_amber_c', pid)).toBe(2);
  expect(sim.ctx.countItem('rift_gem_crimson_b', pid)).toBe(1);
  expect(sim.ctx.countItem(RIFTFORGED_BAND_ITEM_ID, pid)).toBe(0);
}

/** Fill the bags until a single new stack no longer fits. */
function fillBags(sim: Sim, pid: number): void {
  const meta = sim.players.get(pid)!;
  while (fitsAll(meta.inventory, bagPools(meta.bags), [{ itemId: FILLER, count: 1 }])) {
    meta.inventory.push({ itemId: FILLER, count: 1 });
  }
}

function standAtVendor(sim: Sim, pid: number): void {
  let vendor: Entity | undefined;
  for (const e of sim.entities.values()) {
    if (e.kind === 'npc' && e.vendorItems.length > 0) {
      vendor = e;
      break;
    }
  }
  if (!vendor) throw new Error('no vendor');
  const p = sim.entities.get(pid)!;
  p.pos = { ...vendor.pos };
  p.pos.y = groundHeight(p.pos.x, p.pos.z, sim.cfg.seed);
  p.prevPos = { ...p.pos };
  sim.rebucket(p);
}

describe('riftforged_disposal helpers', () => {
  it('groups the socketed gems into stacks; other items return nothing', () => {
    const band = bandWithGems(1);
    expect(riftforgedGemReturnStacks(RIFTFORGED_BAND_ITEM_ID, [band])).toEqual([
      { itemId: 'rift_gem_amber_c', count: 2 },
      { itemId: 'rift_gem_crimson_b', count: 1 },
    ]);
    expect(riftforgedGemReturnStacks(FILLER, [band])).toEqual([]);
    expect(riftforgedGemReturnStacks(RIFTFORGED_BAND_ITEM_ID, [undefined])).toEqual([]);
  });

  it('mails what the bags cannot fit', () => {
    const { sim, pid, meta } = setup();
    meta.inventory.splice(bandSlot(meta), 1);
    fillBags(sim, pid);
    const mailed = returnRiftforgedBandGems(sim.ctx, meta, RIFTFORGED_BAND_ITEM_ID, [
      bandWithGems(pid),
    ]);
    expect(mailed.map((s) => s.itemId)).toEqual(['rift_gem_amber_c', 'rift_gem_crimson_b']);
    expect(sim.ctx.mailboxHoldsItem(meta, 'rift_gem_amber_c')).toBe(true);
    expect(sim.ctx.mailboxHoldsItem(meta, 'rift_gem_crimson_b')).toBe(true);
  });
});

describe('band disposal returns socketed gems', () => {
  it('discard (named slot) returns every gem to the bags', () => {
    const { sim, pid, meta } = setup();
    sim.discardItem(RIFTFORGED_BAND_ITEM_ID, 1, pid, bandSlot(meta));
    expectGemsInBags(sim, pid);
  });

  it('discard (id only) returns every gem too', () => {
    const { sim, pid } = setup();
    sim.discardItem(RIFTFORGED_BAND_ITEM_ID, 1, pid);
    expectGemsInBags(sim, pid);
  });

  it('discard with full bags mails the gems instead of losing them', () => {
    const { sim, pid, meta } = setup();
    fillBags(sim, pid);
    sim.discardItem(RIFTFORGED_BAND_ITEM_ID, 1, pid, bandSlot(meta));
    expect(sim.ctx.countItem(RIFTFORGED_BAND_ITEM_ID, pid)).toBe(0);
    // The band's freed cell holds one gem stack; the other rides the mail.
    const inBags =
      sim.ctx.countItem('rift_gem_amber_c', pid) + sim.ctx.countItem('rift_gem_crimson_b', pid);
    const mailedAmber = sim.ctx.mailboxHoldsItem(meta, 'rift_gem_amber_c');
    const mailedCrimson = sim.ctx.mailboxHoldsItem(meta, 'rift_gem_crimson_b');
    expect(inBags + (mailedAmber ? 2 : 0) + (mailedCrimson ? 1 : 0)).toBe(3);
    expect(mailedAmber || mailedCrimson).toBe(true);
  });

  it('the band is never vendor-sold: the sale is refused and the gems stay socketed', () => {
    const { sim, pid, meta } = setup();
    standAtVendor(sim, pid);
    const copper = meta.copper;
    sim.sellItem(RIFTFORGED_BAND_ITEM_ID, 1, pid, bandSlot(meta));
    sim.sellItem(RIFTFORGED_BAND_ITEM_ID, 1, pid);
    expect(ITEMS[RIFTFORGED_BAND_ITEM_ID].noVendorSell).toBe(true);
    expect(sim.ctx.countItem(RIFTFORGED_BAND_ITEM_ID, pid)).toBe(1);
    expect(meta.inventory[bandSlot(meta)].instance?.riftBand?.gems).toEqual(GEMS);
    expect(sim.ctx.countItem('rift_gem_amber_c', pid)).toBe(0);
    expect(meta.copper).toBe(copper);
    expect(meta.vendorBuyback.some((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID)).toBe(false);
  });

  it('salvage pays the ordinary epic yield and returns every gem', () => {
    const { sim, pid } = setup();
    const result = resolveSalvage(sim.ctx, pid, RIFTFORGED_BAND_ITEM_ID);
    expect(result.ok).toBe(true);
    expect(result.materialItemId).not.toBe('rift_essence');
    expectGemsInBags(sim, pid);
  });

  it('salvage yield is the bounded epic-armor count, never more for a gemmed band', () => {
    // baseSalvageYield: epic quality index 4 + floor(required level 20 / 10)
    // + 1 = 7, plus the one 50/50 bonus unit: always 7 or 8, gems or not.
    expect(ITEMS[RIFTFORGED_BAND_ITEM_ID]?.quality).toBe('epic');
    expect(ITEMS[RIFTFORGED_BAND_ITEM_ID]?.requiredLevel).toBe(20);
    const seen = new Set<number>();
    const sim = new Sim({ seed: 9, playerClass: 'warrior', autoEquip: false });
    const pid = sim.playerId;
    for (let i = 0; i < 24; i++) {
      const gemmed = i % 2 === 0;
      const band = gemmed ? bandWithGems(pid) : createRiftforgedBandInstance(pid);
      sim.addItemInstance(RIFTFORGED_BAND_ITEM_ID, band, pid);
      const result = resolveSalvage(sim.ctx, pid, RIFTFORGED_BAND_ITEM_ID);
      expect(result.ok, `salvage ${i}`).toBe(true);
      expect(result.count, `salvage ${i}`).toBeGreaterThanOrEqual(7);
      expect(result.count, `salvage ${i}`).toBeLessThanOrEqual(8);
      expect(sim.ctx.countItem('rift_essence', pid)).toBe(0);
      seen.add(result.count ?? -1);
      // Clear the payout so the bags never fill across the loop.
      const meta = sim.players.get(pid)!;
      meta.inventory = meta.inventory.filter((s) => s.itemId !== result.materialItemId);
    }
    expect([...seen].sort()).toEqual([7, 8]);
  });

  it('salvage admission counts the returned gems', () => {
    const { sim, pid } = setup();
    fillBags(sim, pid);
    // The freed band cell fits the yield alone, not the yield plus two gem stacks.
    expect(evaluateSalvageAdmission(sim.ctx, pid, RIFTFORGED_BAND_ITEM_ID)).toMatchObject({
      reason: 'no_bag_space',
    });
    expect(resolveSalvage(sim.ctx, pid, RIFTFORGED_BAND_ITEM_ID)).toMatchObject({
      ok: false,
      reason: 'no_bag_space',
    });
    expect(sim.ctx.countItem(RIFTFORGED_BAND_ITEM_ID, pid)).toBe(1);
  });

  it('disenchant returns every gem', () => {
    const { sim, pid } = setup();
    const result = resolveDisenchant(sim.ctx, pid, RIFTFORGED_BAND_ITEM_ID);
    expect(result.ok).toBe(true);
    expectGemsInBags(sim, pid);
  });

  it('disenchant admission counts the returned gems', () => {
    const { sim, pid } = setup();
    fillBags(sim, pid);
    expect(evaluateDisenchantAdmission(sim.ctx, pid, RIFTFORGED_BAND_ITEM_ID)).toMatchObject({
      reason: 'no_bag_space',
    });
    expect(resolveDisenchant(sim.ctx, pid, RIFTFORGED_BAND_ITEM_ID)).toMatchObject({
      ok: false,
      reason: 'no_bag_space',
    });
    expect(sim.ctx.countItem(RIFTFORGED_BAND_ITEM_ID, pid)).toBe(1);
  });

  it('an empty band disposes with nothing extra', () => {
    const sim = new Sim({ seed: 5, playerClass: 'warrior', autoEquip: false });
    const pid = sim.playerId;
    sim.addItemInstance(RIFTFORGED_BAND_ITEM_ID, createRiftforgedBandInstance(pid), pid);
    const before = sim.players.get(pid)!.inventory.length;
    sim.discardItem(RIFTFORGED_BAND_ITEM_ID, 1, pid);
    expect(sim.players.get(pid)!.inventory.length).toBe(before - 1);
  });
});
