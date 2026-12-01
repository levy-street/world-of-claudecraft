// World Market auto-relist (src/sim/market_auto_relist.ts + the Market wiring in
// src/sim/market.ts): the pure rules, the sim behavior end to end (preference,
// the 'all' switch, expiry relisting with no cap, persistence, purge), the wire
// guard, the Sell tab view core, and the client re-localization of the log line.

import { describe, expect, it } from 'vitest';
import { dispatchMarketCommand } from '../server/market_commands';
import { ITEMS } from '../src/sim/data';
import {
  AUTO_RELIST_INACTIVE_SECONDS,
  applyAutoRelist,
  canAutoRelist,
  isMarketAutoRelistScope,
  sanitizeAutoRelistSeen,
  sanitizeAutoRelistSellers,
  sellerAutoRelistLapsed,
} from '../src/sim/market_auto_relist';
import { Sim } from '../src/sim/sim';
import type { Entity, ItemDef } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';
import { buildMarketAutoRelist } from '../src/ui/market_view';
import { localizeSystemText } from '../src/ui/system_text_i18n';

type MarketListing = Sim['marketListings'][number];

const LISTING_SECONDS = 48 * 3600;

function makeWorld() {
  return new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
}

function merchant(sim: Sim): Entity {
  for (const e of sim.entities.values()) if (e.templateId === 'the_merchant') return e;
  throw new Error('the Merchant was not spawned');
}

function standAtMerchant(sim: Sim, pid: number) {
  const m = merchant(sim);
  const e = sim.entities.get(pid);
  if (!e) throw new Error(`missing entity ${pid}`);
  e.pos.x = m.pos.x;
  e.pos.z = m.pos.z;
  e.pos.y = groundHeight(e.pos.x, e.pos.z, sim.cfg.seed);
  e.prevPos = { ...e.pos };
}

function seller(sim: Sim, name = 'Seller'): number {
  const pid = sim.addPlayer('warrior', name);
  standAtMerchant(sim, pid);
  return pid;
}

function listingsOf(sim: Sim, pid: number): MarketListing[] {
  return sim.marketListings.filter((l) => l.sellerKey === String(pid));
}

function only(sim: Sim, pid: number): MarketListing {
  const rows = listingsOf(sim, pid);
  expect(rows).toHaveLength(1);
  return rows[0];
}

function info(sim: Sim, pid: number) {
  const i = sim.marketInfoFor(pid);
  if (!i) throw new Error(`missing market info for ${pid}`);
  return i;
}

// Force a listing past due and run one second of ticks (updateMarket runs at 1 Hz).
function expireNow(sim: Sim, listing: MarketListing): ReturnType<Sim['tick']> {
  listing.expiresAt = sim.time - 1;
  const events: ReturnType<Sim['tick']> = [];
  for (let i = 0; i < 20; i++) events.push(...sim.tick());
  return events;
}

function logTexts(events: ReturnType<Sim['tick']>, pid: number): string[] {
  return events
    .filter((e) => e.type === 'log' && (e as { pid?: number }).pid === pid)
    .map((e) => (e as { text: string }).text);
}

const plainDef = { kind: 'junk' } as unknown as ItemDef;

// The inactivity cutoff's once-a-minute sweep, run directly: a real minute is
// 1,200 full-world ticks, which one wiring test below pays once.
function sweepSeen(sim: Sim): void {
  (sim as unknown as { market: { refreshAutoRelistSeen(): void } }).market.refreshAutoRelistSeen();
}

// Tick only up to the next minute boundary, where updateMarket runs the sweep.
function tickToNextMinute(sim: Sim): void {
  const n = 20 * 60 - (sim.tickCount % (20 * 60));
  for (let i = 0; i <= n; i++) sim.tick();
}

describe('market_auto_relist pure rules', () => {
  it('accepts exactly the two named scopes on the wire', () => {
    expect(isMarketAutoRelistScope('new')).toBe(true);
    expect(isMarketAutoRelistScope('all')).toBe(true);
    for (const bad of ['NEW', '', 'mine', 1, true, null, undefined, {}]) {
      expect(isMarketAutoRelistScope(bad)).toBe(false);
    }
  });

  it('relists only a flagged player listing whose item can still be listed in band', () => {
    const row = { house: false, autoRelist: true as const, price: 100 };
    expect(canAutoRelist(row, plainDef, 1, 1000)).toBe(true);
    expect(canAutoRelist({ ...row, autoRelist: undefined }, plainDef, 1, 1000)).toBe(false);
    expect(canAutoRelist({ ...row, house: true }, plainDef, 1, 1000)).toBe(false);
    expect(canAutoRelist(row, undefined, 1, 1000)).toBe(false);
    expect(canAutoRelist(row, { kind: 'quest' } as unknown as ItemDef, 1, 1000)).toBe(false);
    expect(canAutoRelist(row, { ...plainDef, soulbound: true }, 1, 1000)).toBe(false);
    expect(canAutoRelist(row, { ...plainDef, noMarketList: true }, 1, 1000)).toBe(false);
    expect(canAutoRelist(row, plainDef, 101, 1000)).toBe(false);
    expect(canAutoRelist(row, plainDef, 1, 99)).toBe(false);
  });

  it('flips only owned player rows, counts real changes, and drops the key when off', () => {
    const rows: { house: boolean; autoRelist?: true; price: number; who: string }[] = [
      { house: false, price: 1, who: 'me' },
      { house: false, price: 1, who: 'me', autoRelist: true },
      { house: false, price: 1, who: 'them' },
      { house: true, price: 1, who: 'me' },
    ];
    const mine = (r: { who: string }) => r.who === 'me';
    expect(applyAutoRelist(rows, mine, true)).toBe(1);
    expect(rows.map((r) => r.autoRelist === true)).toEqual([true, true, false, false]);
    expect(applyAutoRelist(rows, mine, true)).toBe(0);
    expect(applyAutoRelist(rows, mine, false)).toBe(2);
    expect(rows.every((r) => !('autoRelist' in r))).toBe(true);
  });

  it('reads a seller as lapsed only past two weeks, and unknown as active', () => {
    expect(sellerAutoRelistLapsed(undefined, 1e9)).toBe(false);
    expect(sellerAutoRelistLapsed(0, AUTO_RELIST_INACTIVE_SECONDS)).toBe(false);
    expect(sellerAutoRelistLapsed(0, AUTO_RELIST_INACTIVE_SECONDS + 1)).toBe(true);
    expect(AUTO_RELIST_INACTIVE_SECONDS).toBe(14 * 24 * 3600);
  });

  it('sanitizes the persisted last-seen rows', () => {
    expect(sanitizeAutoRelistSeen(null)).toEqual([]);
    expect(
      sanitizeAutoRelistSeen([
        { key: '7', secondsAgo: 30 },
        { key: '7', secondsAgo: 99 },
        { key: '', secondsAgo: 1 },
        { key: '8', secondsAgo: -5 },
        { key: '9', secondsAgo: Number.NaN },
        { key: 9, secondsAgo: 1 },
        null,
      ]),
    ).toEqual([
      { key: '7', secondsAgo: 30 },
      { key: '8', secondsAgo: 0 },
    ]);
  });

  it('sanitizes the persisted seller list', () => {
    expect(sanitizeAutoRelistSellers(undefined)).toEqual([]);
    expect(sanitizeAutoRelistSellers('7')).toEqual([]);
    expect(sanitizeAutoRelistSellers(['7', '', 7, null, '7', '9'])).toEqual(['7', '9']);
  });
});

describe('World Market auto-relist in the sim', () => {
  it('starts with no preference and plain listings carry no flag', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    expect('autoRelist' in only(sim, pid)).toBe(false);
    expect(info(sim, pid)).toMatchObject({ autoRelistNew: false, myAutoRelistCount: 0 });
  });

  it("scope 'new' flags only listings made after it, not the ones already up", () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.addItem('wolf_fang', 2, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.marketList('wolf_fang', 1, 120, pid);
    const rows = listingsOf(sim, pid);
    expect(rows.map((l) => [l.price, l.autoRelist === true])).toEqual([
      [100, false],
      [120, true],
    ]);
    expect(info(sim, pid)).toMatchObject({
      autoRelistNew: true,
      myListingCount: 2,
      myAutoRelistCount: 1,
    });
    sim.marketSetAutoRelist(false, 'new', pid);
    expect(info(sim, pid).autoRelistNew).toBe(false);
    // Turning the preference off leaves listings already up untouched.
    expect(info(sim, pid).myAutoRelistCount).toBe(1);
  });

  it("scope 'all' flips every own listing and the preference, never another seller's", () => {
    const sim = makeWorld();
    const pid = seller(sim, 'Seller');
    const other = seller(sim, 'Other');
    sim.addItem('wolf_fang', 2, pid);
    sim.addItem('wolf_fang', 1, other);
    sim.marketList('wolf_fang', 1, 100, pid);
    sim.marketList('wolf_fang', 1, 110, pid);
    sim.marketList('wolf_fang', 1, 90, other);

    sim.marketSetAutoRelist(true, 'all', pid);
    expect(listingsOf(sim, pid).every((l) => l.autoRelist === true)).toBe(true);
    expect('autoRelist' in only(sim, other)).toBe(false);
    expect(info(sim, pid)).toMatchObject({ autoRelistNew: true, myAutoRelistCount: 2 });
    expect(sim.marketListings.filter((l) => l.house).every((l) => !('autoRelist' in l))).toBe(true);

    sim.marketSetAutoRelist(false, 'all', pid);
    expect(listingsOf(sim, pid).every((l) => !('autoRelist' in l))).toBe(true);
    expect(info(sim, pid)).toMatchObject({ autoRelistNew: false, myAutoRelistCount: 0 });
  });

  it('relists an expired flagged listing in place, with the same id and price, and tells the seller', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 3, pid);
    sim.marketList('wolf_fang', 3, 300, pid);
    const listing = only(sim, pid);
    const { id } = listing;

    const events = expireNow(sim, listing);
    const after = only(sim, pid);
    expect(after.id).toBe(id);
    expect(after.price).toBe(300);
    expect(after.count).toBe(3);
    expect(after.expiresAt).toBeGreaterThan(sim.time + LISTING_SECONDS - 2);
    expect(info(sim, pid).collectionItems).toEqual([]);
    expect(logTexts(events, pid)).toEqual([
      `Your market listing of ${ITEMS.wolf_fang.name} expired and was relisted for 3s.`,
    ]);
  });

  it('keeps relisting with no cap', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const id = only(sim, pid).id;
    for (let round = 0; round < 6; round++) expireNow(sim, only(sim, pid));
    expect(only(sim, pid).id).toBe(id);
    expect(info(sim, pid).collectionItems).toEqual([]);
  });

  it('an unflagged listing still returns to the collection as before', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const events = expireNow(sim, only(sim, pid));
    expect(listingsOf(sim, pid)).toEqual([]);
    expect(info(sim, pid).collectionItems.map((s) => [s.itemId, s.count])).toEqual([
      ['wolf_fang', 1],
    ]);
    expect(logTexts(events, pid)).toEqual([
      `Your market listing of ${ITEMS.wolf_fang.name} expired and waits at the Merchant.`,
    ]);
  });

  it('sends a flagged listing home if its item can no longer be listed', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const def = ITEMS.wolf_fang as ItemDef & { noMarketList?: boolean };
    const before = def.noMarketList;
    def.noMarketList = true;
    try {
      expireNow(sim, only(sim, pid));
    } finally {
      if (before === undefined) delete def.noMarketList;
      else def.noMarketList = before;
    }
    expect(listingsOf(sim, pid)).toEqual([]);
    expect(info(sim, pid).collectionItems.map((s) => s.itemId)).toEqual(['wolf_fang']);
  });

  it('a partial buy leaves the rest of a flagged stack flagged', () => {
    const sim = makeWorld();
    const pid = seller(sim, 'Seller');
    const buyer = seller(sim, 'Buyer');
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 4, pid);
    sim.marketList('wolf_fang', 4, 400, pid);
    const meta = sim.players.get(buyer);
    if (!meta) throw new Error('missing buyer');
    meta.copper = 10_000;
    sim.marketBuy(only(sim, pid).id, 1, buyer);
    expect(only(sim, pid)).toMatchObject({ count: 3, autoRelist: true });
  });

  it('ignores a toggle from anyone not standing at a Merchant', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    const rev = sim.marketBrowseRevFor(pid);
    const e = sim.entities.get(pid);
    if (!e) throw new Error('missing entity');
    e.pos.x += 500;
    e.prevPos = { ...e.pos };
    sim.marketSetAutoRelist(true, 'all', pid);
    standAtMerchant(sim, pid);
    expect(sim.marketBrowseRevFor(pid)).toBe(rev);
    expect(info(sim, pid).autoRelistNew).toBe(false);
  });

  it('relists an instanced listing with its exact escrowed payload', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    const payload = { enchant: 'ench_stat_str', rolled: { stats: { str: 2 } } };
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItemInstance('oiled_boots', payload, pid);
    sim.marketListInstance('oiled_boots', 500, payload, pid);
    const { id } = only(sim, pid);
    expireNow(sim, only(sim, pid));
    expect(only(sim, pid)).toMatchObject({ id, count: 1, price: 500, instance: payload });
    expect(info(sim, pid).collectionItems).toEqual([]);
  });

  it('relists while the seller is offline, without a log line for anyone', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const row = only(sim, pid);
    sim.removePlayer(pid);
    const events = expireNow(sim, row);
    expect(sim.marketListings.filter((l) => l.id === row.id)).toHaveLength(1);
    expect(row.expiresAt).toBeGreaterThan(sim.time);
    expect(
      events.some((e) => e.type === 'log' && /relisted/.test((e as { text: string }).text)),
    ).toBe(false);
  });

  it("re-captures an online seller's membership discount on each relist", () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const row = only(sim, pid);
    const meta = sim.players.get(pid);
    if (!meta) throw new Error('missing meta');
    // A lapsed member: the stamp from listing time does not ride a new period.
    row.membershipDiscount = true;
    meta.membershipExpiresAt = 0;
    expireNow(sim, row);
    expect('membershipDiscount' in only(sim, pid)).toBe(false);
    // An active member picks it up on the next relist.
    meta.membershipExpiresAt = sim.time + 10 * LISTING_SECONDS;
    expireNow(sim, only(sim, pid));
    expect(only(sim, pid).membershipDiscount).toBe(true);
  });

  it("an expiry relist leaves the browse revision alone, turning 'all' off advances it", () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const rev = () => sim.marketBrowseRevFor(pid) ?? -1;
    const r0 = rev();
    // Nothing a browse row shows moves on a relist, so the sorted book is not
    // invalidated (a re-sort per relist is the cost this avoids on a big book).
    expireNow(sim, only(sim, pid));
    expect(rev()).toBe(r0);
    sim.marketSetAutoRelist(false, 'all', pid);
    expect(rev()).toBeGreaterThan(r0);
  });

  // Builds a book whose only flagged seller is offline and was last seen
  // `daysAgo` days ago (through the persisted last-seen rows, since 14 days of
  // ticks is not something a unit test can run), then expires the listing.
  function offlineSellerExpiry(daysAgo: number) {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const save = sim.serializeMarket();
    save.autoRelistSeen = [{ key: String(pid), secondsAgo: daysAgo * 24 * 3600 }];
    const later = makeWorld();
    later.loadMarket(JSON.parse(JSON.stringify(save)));
    const row = later.marketListings.find((l) => !l.house);
    if (!row) throw new Error('missing loaded row');
    expireNow(later, row);
    return { later, key: String(pid), id: row.id };
  }

  it('keeps relisting while the seller was online within the last two weeks', () => {
    const { later, id } = offlineSellerExpiry(13);
    expect(later.marketListings.some((l) => l.id === id)).toBe(true);
  });

  it('sends a flagged listing home once its seller has been away for over two weeks', () => {
    const { later, key, id } = offlineSellerExpiry(15);
    expect(later.marketListings.some((l) => l.id === id)).toBe(false);
    const col = later.serializeMarket().collections.find((c) => c.key === key);
    expect(col?.items.map((s) => s.itemId)).toEqual(['wolf_fang']);
  });

  it('an online seller anywhere in the world is seen by the minute sweep', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const e = sim.entities.get(pid);
    if (!e) throw new Error('missing entity');
    e.pos.x += 500; // away from the Merchant, still online
    e.prevPos = { ...e.pos };
    tickToNextMinute(sim);
    const seen = sim.serializeMarket().autoRelistSeen ?? [];
    expect(seen.map((r) => r.key)).toEqual([String(pid)]);
    expect(seen[0].secondsAgo).toBeLessThanOrEqual(60);
  });

  it('round-trips the last-seen rows and drops them with the flag or the seller', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    sweepSeen(sim);
    expect(sim.serializeMarket().autoRelistSeen?.map((r) => r.key)).toEqual([String(pid)]);
    // Unflag every row: the next sweep prunes the record.
    sim.marketSetAutoRelist(false, 'all', pid);
    sweepSeen(sim);
    expect('autoRelistSeen' in sim.serializeMarket()).toBe(false);
    // Purge drops it too.
    sim.marketSetAutoRelist(true, 'all', pid);
    sweepSeen(sim);
    expect(sim.purgeMarketSeller(pid, 'Seller')).toBe(true);
    expect('autoRelistSeen' in sim.serializeMarket()).toBe(false);
  });

  it('persists the flag and the preference, and an older save loads unflagged', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const save = sim.serializeMarket();
    expect(save.listings[0].autoRelist).toBe(true);
    expect(save.autoRelistSellers).toEqual([String(pid)]);

    const sim2 = makeWorld();
    sim2.loadMarket(JSON.parse(JSON.stringify(save)));
    expect(sim2.marketListings.filter((l) => !l.house)[0].autoRelist).toBe(true);
    expect(sim2.serializeMarket().autoRelistSellers).toEqual([String(pid)]);

    const { autoRelistSellers: _drop, ...legacy } = save;
    const legacyRows = legacy.listings.map(({ autoRelist: _flag, ...row }) => row);
    const sim3 = makeWorld();
    sim3.loadMarket({ ...legacy, listings: legacyRows });
    expect(sim3.marketListings.filter((l) => !l.house).every((l) => !('autoRelist' in l))).toBe(
      true,
    );
    expect('autoRelistSellers' in sim3.serializeMarket()).toBe(false);
  });

  it('an untouched market writes no new save keys', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const save = sim.serializeMarket();
    expect('autoRelistSellers' in save).toBe(false);
    expect('autoRelist' in save.listings[0]).toBe(false);
  });

  it('purging a deleted character drops its preference', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.marketSetAutoRelist(true, 'new', pid);
    expect(sim.purgeMarketSeller(pid, 'Seller')).toBe(true);
    expect('autoRelistSellers' in sim.serializeMarket()).toBe(false);
  });

  it('every observable toggle advances the browse revision, a no-op does not', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    sim.addItem('wolf_fang', 1, pid);
    sim.marketList('wolf_fang', 1, 100, pid);
    const rev = () => sim.marketBrowseRevFor(pid);
    const r0 = rev();
    sim.marketSetAutoRelist(true, 'new', pid);
    const r1 = rev();
    expect(r1).not.toBe(r0);
    sim.marketSetAutoRelist(true, 'new', pid);
    expect(rev()).toBe(r1);
    sim.marketSetAutoRelist(true, 'all', pid);
    const r2 = rev();
    expect(r2).not.toBe(r1);
    sim.marketSetAutoRelist(true, 'all', pid);
    expect(rev()).toBe(r2);
  });
});

describe('market_set_auto_relist wire guard', () => {
  it('routes a well-formed frame and refuses a malformed one', () => {
    const sim = makeWorld();
    const pid = seller(sim);
    expect(dispatchMarketCommand(sim, { cmd: 'market_set_auto_relist', on: 'yes' }, pid)).toBe(
      false,
    );
    expect(
      dispatchMarketCommand(sim, { cmd: 'market_set_auto_relist', on: true, scope: 'x' }, pid),
    ).toBe(false);
    expect(info(sim, pid).autoRelistNew).toBe(false);
    expect(
      dispatchMarketCommand(sim, { cmd: 'market_set_auto_relist', on: true, scope: 'new' }, pid),
    ).toBe(true);
    expect(info(sim, pid).autoRelistNew).toBe(true);
  });
});

describe('Sell tab auto-relist view', () => {
  it('reads the all box as checked only when every listing up now is flagged', () => {
    expect(
      buildMarketAutoRelist({ autoRelistNew: true, myListingCount: 0, myAutoRelistCount: 0 }),
    ).toEqual({ newChecked: true, allChecked: false, allEnabled: false, activeCount: 0 });
    expect(
      buildMarketAutoRelist({ autoRelistNew: false, myListingCount: 3, myAutoRelistCount: 2 }),
    ).toEqual({ newChecked: false, allChecked: false, allEnabled: true, activeCount: 3 });
    expect(
      buildMarketAutoRelist({ autoRelistNew: true, myListingCount: 3, myAutoRelistCount: 3 }),
    ).toEqual({ newChecked: true, allChecked: true, allEnabled: true, activeCount: 3 });
  });
});

describe('the relisted log line re-localizes on the client', () => {
  it('matches the sim English and keeps the item and money', () => {
    const out = localizeSystemText(
      'Your market listing of Wolf Fang expired and was relisted for 1g 5s.',
    );
    expect(out).toContain('Wolf Fang');
    expect(out).toMatch(/relisted/);
    expect(out).not.toBe('');
  });
});
