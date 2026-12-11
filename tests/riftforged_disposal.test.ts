// Riftforged Band disposal (docs/design/riftforged-band.md): discard, vendor
// sale, salvage and disenchant all return every socketed gem to the owner
// (bags, or a Ravenpost letter when the bags cannot fit them), and a sell
// plus buyback never duplicates a gem.
import { describe, expect, it } from 'vitest';
import { bagPools, fitsAll } from '../src/sim/bags';
import { ITEMS } from '../src/sim/data';
import { evaluateDisenchantAdmission, resolveDisenchant } from '../src/sim/professions/enchanting';
import { evaluateSalvageAdmission, resolveSalvage } from '../src/sim/professions/salvage';
import { RIFT_CORE_ITEM_ID, RIFTFORGED_BAND_ITEM_ID } from '../src/sim/rift/riftforged_band';
import {
  returnRiftforgedBandGems,
  riftforgedGemReturnStacks,
  withoutRiftforgedBandGems,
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

  it('strips the gems from a copy and rebuilds its stats, leaving the source intact', () => {
    const band = bandWithGems(1);
    const stripped = withoutRiftforgedBandGems(RIFTFORGED_BAND_ITEM_ID, band);
    expect(stripped?.riftBand?.gems).toEqual([null, null, null, null]);
    expect(stripped?.rolled?.stats).toEqual({ sta: 4 });
    expect(stripped?.boundTo).toBe(1);
    expect(band.riftBand?.gems).toEqual(GEMS);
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

  it('a vendor sale is allowed, returns the gems, and buyback brings the band back empty', () => {
    const { sim, pid, meta } = setup();
    standAtVendor(sim, pid);
    const copper = meta.copper;
    sim.sellItem(RIFTFORGED_BAND_ITEM_ID, 1, pid, bandSlot(meta));
    expectGemsInBags(sim, pid);
    expect(meta.copper).toBe(copper + ITEMS[RIFTFORGED_BAND_ITEM_ID].sellValue);
    const row = meta.vendorBuyback.find((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID);
    expect(row?.instance?.riftBand?.gems).toEqual([null, null, null, null]);
    expect(row?.instance?.boundTo, 'the buyback row keeps the bind').toBe(pid);
    meta.copper += 100000;
    sim.buyBackItem(RIFTFORGED_BAND_ITEM_ID, 0, row?.instance, pid);
    const back = meta.inventory.find((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID);
    expect(back?.instance?.riftBand?.gems).toEqual([null, null, null, null]);
    expect(back?.instance?.boundTo).toBe(pid);
    // No duplication: the gems are exactly the three the sale returned.
    expect(sim.ctx.countItem('rift_gem_amber_c', pid)).toBe(2);
    expect(sim.ctx.countItem('rift_gem_crimson_b', pid)).toBe(1);
  });

  it('a sold band cannot be bought back while another band is held', () => {
    const { sim, pid, meta } = setup();
    standAtVendor(sim, pid);
    sim.sellItem(RIFTFORGED_BAND_ITEM_ID, 1, pid, bandSlot(meta));
    const row = meta.vendorBuyback.find((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID);
    // A second band forged in the meantime.
    sim.addItemInstance(RIFTFORGED_BAND_ITEM_ID, createRiftforgedBandInstance(pid), pid);
    meta.copper += 100000;
    sim.buyBackItem(RIFTFORGED_BAND_ITEM_ID, 0, row?.instance, pid);
    expect(sim.ctx.countItem(RIFTFORGED_BAND_ITEM_ID, pid)).toBe(1);
    expect(meta.vendorBuyback.some((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID)).toBe(true);
  });

  it('a sold band cannot be bought back while an unspent Rift Core is held', () => {
    const { sim, pid, meta } = setup();
    standAtVendor(sim, pid);
    sim.sellItem(RIFTFORGED_BAND_ITEM_ID, 1, pid, bandSlot(meta));
    const row = meta.vendorBuyback.find((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID);
    // A race win granted a fresh Core while no band was held.
    sim.addItem(RIFT_CORE_ITEM_ID, 1, pid);
    meta.copper += 100000;
    sim.buyBackItem(RIFTFORGED_BAND_ITEM_ID, 0, row?.instance, pid);
    expect(sim.ctx.countItem(RIFTFORGED_BAND_ITEM_ID, pid)).toBe(0);
    expect(meta.vendorBuyback.some((s) => s.itemId === RIFTFORGED_BAND_ITEM_ID)).toBe(true);
  });

  it('a vendor sale by id returns the gems too, while other bound copies stay unsellable', () => {
    const { sim, pid, meta } = setup();
    standAtVendor(sim, pid);
    sim.sellItem(RIFTFORGED_BAND_ITEM_ID, 1, pid);
    expectGemsInBags(sim, pid);
    sim.addItemInstance(FILLER, { boundTo: pid }, pid);
    sim.sellItem(FILLER, 1, pid);
    expect(sim.ctx.countItem(FILLER, pid)).toBe(1);
  });

  it('a locked band is still refused at the vendor', () => {
    const { sim, pid, meta } = setup();
    standAtVendor(sim, pid);
    const slot = meta.inventory[bandSlot(meta)];
    if (slot.instance) slot.instance.locked = true;
    sim.sellItem(RIFTFORGED_BAND_ITEM_ID, 1, pid);
    expect(sim.ctx.countItem(RIFTFORGED_BAND_ITEM_ID, pid)).toBe(1);
    expect(sim.ctx.countItem('rift_gem_amber_c', pid)).toBe(0);
  });

  it('salvage pays the ordinary epic yield and returns every gem', () => {
    const { sim, pid } = setup();
    const result = resolveSalvage(sim.ctx, pid, RIFTFORGED_BAND_ITEM_ID);
    expect(result.ok).toBe(true);
    expect(result.materialItemId).not.toBe('rift_essence');
    expectGemsInBags(sim, pid);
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
