// The Riftforged Band rift rewards (docs/design/riftforged-band.md "Rift
// rewards"): the first-clear reward (src/sim/rift/riftforged_rewards.ts), its
// bags-or-mail delivery (src/sim/rift/rift_reward_delivery.ts) and the
// rank-scaled corpse essence (src/sim/rift/rift_essence_drop.ts). The live
// race path (winners only, dev portals none) is pinned end to end in
// tests/rift_race.test.ts and tests/rift_portals.test.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bagPools, canAddItem } from '../src/sim/bags';
import { HOARD_BOSS_LOOT_TABLES } from '../src/sim/content/hoard_loot';
import { RIFT_SPOILS_LETTER } from '../src/sim/content/letters';
import { RIFT_ESSENCE_ITEM_ID } from '../src/sim/content/rift/items';
import { RIFT_BOSS_IDS, RIFT_TRASH_IDS } from '../src/sim/content/rift/mobs';
import { ITEMS, MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import { RIFT_RANK_BASE_LEVEL } from '../src/sim/rift/ranks';
import { riftRankedEssenceChances } from '../src/sim/rift/rift_essence_drop';
import { isSetPieceSeed } from '../src/sim/rift/rift_gen';
import { RIFT_SPOILS_MAILED_TEXT } from '../src/sim/rift/rift_reward_delivery';
import {
  isRiftGemItem,
  RIFT_BOSS_ESSENCE,
  RIFT_CORE_ITEM_ID,
  RIFT_FIRST_CLEAR_ESSENCE,
  RIFT_TRANSMUTE_PATTERN_ITEM_IDS,
  RIFT_TRASH_ESSENCE_CHANCE,
  RIFTFORGED_BAND_ITEM_ID,
  riftGemDef,
} from '../src/sim/rift/riftforged_band';
import {
  awardRiftFirstClearRewards,
  rollRiftFirstClearGems,
} from '../src/sim/rift/riftforged_rewards';
import type { RiftInstance } from '../src/sim/rift/types';
import { type PlayerMeta, Sim } from '../src/sim/sim';
import type { Entity, RiftTier } from '../src/sim/types';
import { ensureLocaleLoaded, setLanguage, t } from '../src/ui/i18n';
import { localizeSimText } from '../src/ui/sim_i18n';
import { expectDefined } from './helpers/defined';
import { EMPTY_TEST_WORLD } from './sim_shared';

const TIERS: readonly RiftTier[] = ['C', 'B', 'A', 'S'];

afterEach(() => vi.restoreAllMocks());

function setup(classes: readonly ('warrior' | 'mage' | 'rogue')[] = ['warrior']) {
  const sim = new Sim({
    seed: 41,
    playerClass: 'warrior',
    noPlayer: true,
    world: EMPTY_TEST_WORLD,
  });
  const pids = classes.map((cls, i) => sim.addPlayer(cls, `Winner${i}`));
  const boss = createMob(sim.nextId++, MOBS.rift_boss_frost, 23, {
    ...expectDefined(sim.entities.get(pids[0])).pos,
  });
  boss.dead = true;
  boss.lootable = false;
  boss.loot = { copper: 1000, items: [] };
  sim.entities.set(boss.id, boss);
  sim.drainEvents();
  return { sim, pids, boss };
}

const metaOf = (sim: Sim, pid: number): PlayerMeta => expectDefined(sim.players.get(pid));

/** Every rng.chance answers `chance`, every rng.next answers `next`. */
function stubRng(sim: Sim, chance: boolean, next = 0.99) {
  vi.spyOn(sim.ctx.rng, 'chance').mockReturnValue(chance);
  vi.spyOn(sim.ctx.rng, 'next').mockReturnValue(next);
  vi.spyOn(sim.ctx.rng, 'int').mockImplementation((min) => min);
}

function fillBags(meta: PlayerMeta, itemId: string): void {
  const filler = expectDefined(
    Object.values(ITEMS).find((item) => item.id !== itemId && item.kind === 'armor' && !!item.slot),
  );
  while (canAddItem(meta.inventory, bagPools(meta.bags), itemId, 1))
    meta.inventory.push({ itemId: filler.id, count: 1 });
}

describe('first clear: essence and Rift Core per winner', () => {
  it.each(TIERS)('rank %s pays its essence straight into every winner bag', (tier) => {
    const { sim, pids, boss } = setup(['warrior', 'mage']);
    stubRng(sim, false);
    awardRiftFirstClearRewards(sim.ctx, boss, tier, pids);
    for (const pid of pids) {
      expect(sim.countItem(RIFT_ESSENCE_ITEM_ID, pid)).toBe(RIFT_FIRST_CLEAR_ESSENCE[tier]);
      expect(sim.countItem(RIFT_CORE_ITEM_ID, pid)).toBe(1);
    }
    // Pinned literals, not the table read back: C 2, B 3, A 4, S 5.
    expect(TIERS.map((t) => RIFT_FIRST_CLEAR_ESSENCE[t])).toEqual([2, 3, 4, 5]);
    // Nothing personal is left on the corpse.
    expect(expectDefined(boss.loot).items).toEqual([]);
  });

  it('mails the spoils when the bags are full, with one log line', () => {
    const { sim, pids, boss } = setup();
    const meta = metaOf(sim, pids[0]);
    fillBags(meta, RIFT_ESSENCE_ITEM_ID);
    fillBags(meta, RIFT_CORE_ITEM_ID);
    const before = meta.inventory.length;
    stubRng(sim, false);
    awardRiftFirstClearRewards(sim.ctx, boss, 'S', pids);
    expect(meta.inventory.length).toBe(before);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID, pids[0])).toBe(0);
    const letters = sim.postOffice.mail.filter((m) => m.letterId === RIFT_SPOILS_LETTER.letterId);
    expect(letters).toHaveLength(1);
    expect(letters[0].recipientKey).toBe(sim.postOffice.mailKeyFor(meta));
    expect(letters[0].items.map((s) => ({ itemId: s.itemId, count: s.count }))).toEqual([
      { itemId: RIFT_ESSENCE_ITEM_ID, count: 5 },
      { itemId: RIFT_CORE_ITEM_ID, count: 1 },
    ]);
    const logs = sim
      .drainEvents()
      .filter((e) => e.type === 'log' && e.text === RIFT_SPOILS_MAILED_TEXT);
    expect(logs).toHaveLength(1);
  });

  it('grants a Core only to a winner holding neither a band nor a Core', () => {
    const { sim, pids, boss } = setup(['warrior', 'mage', 'rogue']);
    const [fresh, hasCore, hasBand] = pids;
    sim.addItem(RIFT_CORE_ITEM_ID, 1, hasCore);
    // A banked band still counts as held (playerHoldsQuestItem reads the bank).
    metaOf(sim, hasBand).bank.inventory.push({ itemId: RIFTFORGED_BAND_ITEM_ID, count: 1 });
    stubRng(sim, false);
    awardRiftFirstClearRewards(sim.ctx, boss, 'B', pids);
    expect(sim.countItem(RIFT_CORE_ITEM_ID, fresh)).toBe(1);
    expect(sim.countItem(RIFT_CORE_ITEM_ID, hasCore)).toBe(1);
    expect(sim.countItem(RIFT_CORE_ITEM_ID, hasBand)).toBe(0);
  });

  it('withholds the Core on every held arm: band worn, band in bags, Core in bank', () => {
    const { sim, pids, boss } = setup(['warrior', 'mage', 'rogue']);
    const [worn, bagged, bankedCore] = pids;
    metaOf(sim, worn).equipment.ring1 = RIFTFORGED_BAND_ITEM_ID;
    sim.addItem(RIFTFORGED_BAND_ITEM_ID, 1, bagged);
    metaOf(sim, bankedCore).bank.inventory.push({ itemId: RIFT_CORE_ITEM_ID, count: 1 });
    stubRng(sim, false);
    awardRiftFirstClearRewards(sim.ctx, boss, 'C', pids);
    for (const pid of pids) {
      expect(sim.countItem(RIFT_CORE_ITEM_ID, pid)).toBe(0);
      // Every winner is still paid the essence: only the Core is withheld.
      expect(sim.countItem(RIFT_ESSENCE_ITEM_ID, pid)).toBe(RIFT_FIRST_CLEAR_ESSENCE.C);
    }
    expect(
      sim.postOffice.mail.some((m) => m.items.some((s) => s.itemId === RIFT_CORE_ITEM_ID)),
    ).toBe(false);
  });

  it('withholds the Core while one already waits in the mail', () => {
    const { sim, pids, boss } = setup();
    const meta = metaOf(sim, pids[0]);
    const pristine = meta.inventory.map((s) => ({ ...s }));
    fillBags(meta, RIFT_CORE_ITEM_ID);
    stubRng(sim, false);
    awardRiftFirstClearRewards(sim.ctx, boss, 'B', pids);
    const mailedCores = () =>
      sim.postOffice.mail
        .flatMap((m) => m.items)
        .filter((s) => s.itemId === RIFT_CORE_ITEM_ID)
        .reduce((n, s) => n + s.count, 0);
    expect(mailedCores()).toBe(1);
    // Room again: the second clear still grants none, the mailed Core counts as held.
    meta.inventory = pristine;
    awardRiftFirstClearRewards(sim.ctx, boss, 'B', pids);
    expect(sim.countItem(RIFT_CORE_ITEM_ID, pids[0])).toBe(0);
    expect(mailedCores()).toBe(1);
  });

  it('pays only a live winner; a disconnected winner neither gets paid nor splits the chance', () => {
    const { sim, pids, boss } = setup();
    const chances: number[] = [];
    vi.spyOn(sim.ctx.rng, 'chance').mockImplementation((p: number) => {
      chances.push(p);
      return false;
    });
    vi.spyOn(sim.ctx.rng, 'next').mockReturnValue(0.99);
    const mailBefore = sim.postOffice.mail.length;
    awardRiftFirstClearRewards(sim.ctx, boss, 'S', [pids[0], 999999]);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID, pids[0])).toBe(RIFT_FIRST_CLEAR_ESSENCE.S);
    expect(sim.countItem(RIFT_CORE_ITEM_ID, pids[0])).toBe(1);
    expect(sim.postOffice.mail.length).toBe(mailBefore);
    // ONE live winner: the gem rows roll once, the perKill rows divided by 1
    // (12.5% and 7.5% whole), then the 20% vault gear roll.
    expect(chances).toEqual([0.5, 0.15, 0.125, 0.075, 0.2]);
  });

  it('pays only the participants it is handed (losers get none of it)', () => {
    const { sim, pids, boss } = setup(['warrior', 'mage']);
    const [winner, loser] = pids;
    stubRng(sim, true, 0);
    awardRiftFirstClearRewards(sim.ctx, boss, 'S', [winner]);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID, loser)).toBe(0);
    expect(sim.countItem(RIFT_CORE_ITEM_ID, loser)).toBe(0);
    expect(metaOf(sim, loser).inventory.some((s) => isRiftGemItem(s.itemId))).toBe(false);
    expect(metaOf(sim, winner).inventory.some((s) => isRiftGemItem(s.itemId))).toBe(true);
  });

  it('scales the corpse coin by the Upgrader multiplier but never the essence', () => {
    const { sim, pids, boss } = setup();
    stubRng(sim, false);
    awardRiftFirstClearRewards(sim.ctx, boss, 'A', pids, 2);
    expect(expectDefined(boss.loot).copper).toBe(2000);
    expect(sim.countItem(RIFT_ESSENCE_ITEM_ID, pids[0])).toBe(RIFT_FIRST_CLEAR_ESSENCE.A);
  });
});

describe('first clear: gem rolls', () => {
  /** Records every chance probability; answers from `hits`, default miss. */
  function scripted(hits: boolean[] = []) {
    const chances: number[] = [];
    const ints: [number, number][] = [];
    let i = 0;
    const rng = {
      chance: (p: number) => {
        chances.push(p);
        return hits[i++] ?? false;
      },
      int: (min: number, max: number) => {
        ints.push([min, max]);
        return max;
      },
      next: () => 0.99,
    };
    return { rng, chances, ints };
  }

  it('rolls 50%, 15%, then 12.5% split across the winners on a non-S rift, no S-only roll', () => {
    const { rng, chances } = scripted();
    expect(rollRiftFirstClearGems(rng, 'A', 4)).toEqual([]);
    expect(chances).toEqual([0.5, 0.15, 0.125 / 4]);
  });

  it('adds the S-only two-ranks-above roll, also split across the winners', () => {
    const { rng, chances } = scripted();
    rollRiftFirstClearGems(rng, 'S', 5);
    expect(chances).toEqual([0.5, 0.15, 0.125 / 5, 0.075 / 5]);
  });

  it('picks main or secondary 50/50, then a uniform colour in table order', () => {
    // A rift: A-1 = B. Hit, then kind draw false = secondary, int max = last colour.
    const { rng, chances, ints } = scripted([true, false]);
    const gems = rollRiftFirstClearGems(rng, 'A', 1);
    expect(chances.slice(0, 2)).toEqual([0.5, 0.5]);
    expect(ints[0]).toEqual([0, 2]);
    expect(gems).toEqual(['rift_gem_verdant_b']);
    // Main arm: kind draw true, five main colours.
    const main = scripted([true, true]);
    expect(rollRiftFirstClearGems(main.rng, 'A', 1)).toEqual(['rift_gem_onyx_b']);
    expect(main.ints[0]).toEqual([0, 4]);
  });

  it('D and C gems are main only: no kind draw', () => {
    // C rift: rows are D (hit), C (hit), then B at the perKill share.
    const { rng, chances, ints } = scripted([true, true]);
    const gems = rollRiftFirstClearGems(rng, 'C', 1);
    // Two hits, each followed directly by the colour pick (no 0.5 kind draw).
    expect(chances).toEqual([0.5, 0.15, 0.125]);
    expect(ints).toEqual([
      [0, 4],
      [0, 4],
    ]);
    expect(gems.map((id) => expectDefined(riftGemDef(id)).rank)).toEqual(['D', 'C']);
    expect(gems.every((id) => riftGemDef(id)?.kind === 'main')).toBe(true);
  });

  it('S rift hits every row: A, S, SS and SSS gems', () => {
    const { rng } = scripted([true, true, true, true, true, true, true, true]);
    const gems = rollRiftFirstClearGems(rng, 'S', 2);
    expect(gems.map((id) => expectDefined(riftGemDef(id)).rank)).toEqual(['A', 'S', 'SS', 'SSS']);
  });

  it('every winner rolls independently in participant order, gems into the bags', () => {
    const { sim, pids, boss } = setup(['warrior', 'mage']);
    const chance = vi.spyOn(sim.ctx.rng, 'chance').mockReturnValue(false);
    vi.spyOn(sim.ctx.rng, 'next').mockReturnValue(0.99);
    awardRiftFirstClearRewards(sim.ctx, boss, 'B', pids);
    // Two winners x three rows (B has no S-only row), then the vault gear roll.
    expect(chance.mock.calls.map(([p]) => p)).toEqual([
      0.5,
      0.15,
      0.125 / 2,
      0.5,
      0.15,
      0.125 / 2,
      0.2,
    ]);
  });
});

describe('first clear: pattern and vault gear on the corpse', () => {
  it('one exclusive pattern group at 2.5% per pattern', () => {
    for (const [roll, expected] of [
      [0, RIFT_TRANSMUTE_PATTERN_ITEM_IDS[0]],
      [0.0249, RIFT_TRANSMUTE_PATTERN_ITEM_IDS[0]],
      [0.025, RIFT_TRANSMUTE_PATTERN_ITEM_IDS[1]],
      [0.1999, RIFT_TRANSMUTE_PATTERN_ITEM_IDS[7]],
      [0.2, undefined],
    ] as const) {
      const { sim, pids, boss } = setup();
      vi.spyOn(sim.ctx.rng, 'chance').mockReturnValue(false);
      const next = vi.spyOn(sim.ctx.rng, 'next').mockReturnValue(roll);
      awardRiftFirstClearRewards(sim.ctx, boss, 'C', pids);
      expect(next).toHaveBeenCalledTimes(1);
      const items = expectDefined(boss.loot).items;
      expect(items.map((s) => s.itemId)).toEqual(expected ? [expected] : []);
      // Plain need/greed loot: not personal to anyone.
      expect(items.every((s) => s.personalFor === undefined)).toBe(true);
      vi.restoreAllMocks();
    }
    expect(RIFT_TRANSMUTE_PATTERN_ITEM_IDS).toHaveLength(8);
  });

  it.each([
    ['C', 'rare_'],
    ['B', ''],
    ['A', ''],
    ['S', 'legendary_'],
  ] as const)(
    'rank %s vault gear comes from the boss theme hoard table at its tier',
    (tier, prefix) => {
      const { sim, pids, boss } = setup();
      const chance = vi.spyOn(sim.ctx.rng, 'chance').mockImplementation((p) => p === 0.2);
      vi.spyOn(sim.ctx.rng, 'next').mockReturnValue(0.99);
      vi.spyOn(sim.ctx.rng, 'int').mockImplementation((min, max) => (max === 9999 ? 9999 : min));
      awardRiftFirstClearRewards(sim.ctx, boss, tier, pids);
      expect(chance.mock.calls.filter(([p]) => p === 0.2)).toHaveLength(1);
      const items = expectDefined(boss.loot).items;
      expect(items).toHaveLength(1);
      const base = expectDefined(HOARD_BOSS_LOOT_TABLES.rift_boss_frost)[0];
      expect(items[0].itemId).toBe(`${prefix}${base}`);
      expect(ITEMS[items[0].itemId]).toBeDefined();
      expect(items[0].personalFor).toBeUndefined();
      // Quality-rolled like the clear ladder (the top tier draw answered here).
      expect(items[0].instance?.lootQuality?.tier).toBe(4);
      expect(boss.lootable).toBe(true);
    },
  );
});

describe('rank-scaled corpse essence', () => {
  function riftWith(sim: Sim, mob: Entity, patch: Partial<RiftInstance>): RiftInstance {
    const inst = sim.riftInstances[0];
    Object.assign(inst, { seed: 1, vault: null, ...patch, mobIds: [mob.id] });
    return inst;
  }
  const procSeed = (() => {
    for (let seed = 1; ; seed++) if (!isSetPieceSeed(seed)) return seed;
  })();
  const citadelSeed = (() => {
    for (let seed = 1; ; seed++) if (isSetPieceSeed(seed)) return seed;
  })();

  it.each(TIERS)('rank %s trash rolls its rank chance, a theme boss pays flat', (tier) => {
    const { sim } = setup();
    const trash = createMob(sim.nextId++, MOBS[RIFT_TRASH_IDS[2]], 22, { x: 0, y: 0, z: 0 });
    riftWith(sim, trash, { seed: procSeed, baseLevel: RIFT_RANK_BASE_LEVEL[tier] });
    expect(riftRankedEssenceChances(sim.ctx, trash)).toEqual([RIFT_TRASH_ESSENCE_CHANCE[tier]]);
    const boss = createMob(sim.nextId++, MOBS.rift_boss_frost, 22, { x: 0, y: 0, z: 0 });
    riftWith(sim, boss, { seed: procSeed, baseLevel: RIFT_RANK_BASE_LEVEL[tier] });
    const flat = RIFT_BOSS_ESSENCE[tier];
    expect(riftRankedEssenceChances(sim.ctx, boss)).toEqual([1, flat >= 2 ? 1 : 0]);
  });

  it('pins the table literals', () => {
    expect(TIERS.map((t) => RIFT_TRASH_ESSENCE_CHANCE[t])).toEqual([0.1, 0.15, 0.2, 0.25]);
    expect(TIERS.map((t) => RIFT_BOSS_ESSENCE[t])).toEqual([1, 1, 2, 2]);
  });

  it('every theme boss carries exactly two essence entries and trash one (the re-pricing slots)', () => {
    for (const id of RIFT_BOSS_IDS)
      expect(MOBS[id].loot.filter((l) => l.itemId === RIFT_ESSENCE_ITEM_ID)).toHaveLength(2);
    for (const id of RIFT_TRASH_IDS) {
      const n = MOBS[id].loot.filter((l) => l.itemId === RIFT_ESSENCE_ITEM_ID).length;
      expect(n === 0 || n === 1).toBe(true);
    }
  });

  it('leaves vault runs, the Citadel, hoard mobs and open-world mobs on their template chances', () => {
    const { sim } = setup();
    const boss = createMob(sim.nextId++, MOBS.rift_boss_frost, 22, { x: 0, y: 0, z: 0 });
    expect(riftRankedEssenceChances(sim.ctx, boss)).toBeNull();
    riftWith(sim, boss, {
      seed: procSeed,
      baseLevel: 28,
      vault: {} as NonNullable<RiftInstance['vault']>,
    });
    expect(riftRankedEssenceChances(sim.ctx, boss)).toBeNull();
    riftWith(sim, boss, { seed: citadelSeed, baseLevel: RIFT_RANK_BASE_LEVEL.C });
    expect(riftRankedEssenceChances(sim.ctx, boss)).toBeNull();
    const hoard = createMob(sim.nextId++, MOBS.hoard_boss_mole, 22, { x: 0, y: 0, z: 0 });
    riftWith(sim, hoard, { seed: procSeed, baseLevel: 28 });
    expect(riftRankedEssenceChances(sim.ctx, hoard)).toBeNull();
  });

  it('rollLoot draws the same number of chances, at the rank prices', () => {
    const { sim, pids } = setup();
    const boss = createMob(sim.nextId++, MOBS.rift_boss_frost, 23, { x: 0, y: 0, z: 0 });
    sim.entities.set(boss.id, boss);
    riftWith(sim, boss, { seed: procSeed, baseLevel: RIFT_RANK_BASE_LEVEL.S });
    const chance = vi.spyOn(sim.ctx.rng, 'chance');
    sim.ctx.rollLoot(boss, metaOf(sim, pids[0]));
    const probs = chance.mock.calls.map(([p]) => p);
    // Template: coin 1, rare 0.35, essence 1, essence 0.5 -> S: essence 1, 1.
    expect(probs.slice(0, 4)).toEqual([1, 0.35, 1, 1]);
    const essence = expectDefined(boss.loot).items.filter((s) => s.itemId === RIFT_ESSENCE_ITEM_ID);
    expect(essence.reduce((n, s) => n + s.count, 0)).toBe(RIFT_BOSS_ESSENCE.S);

    vi.restoreAllMocks();
    const cBoss = createMob(sim.nextId++, MOBS.rift_boss_frost, 22, { x: 0, y: 0, z: 0 });
    sim.entities.set(cBoss.id, cBoss);
    riftWith(sim, cBoss, { seed: procSeed, baseLevel: RIFT_RANK_BASE_LEVEL.C });
    const cChance = vi.spyOn(sim.ctx.rng, 'chance');
    sim.ctx.rollLoot(cBoss, metaOf(sim, pids[0]));
    expect(cChance.mock.calls.map(([p]) => p).slice(0, 4)).toEqual([1, 0.35, 1, 0]);
    const cEssence = expectDefined(cBoss.loot).items.filter(
      (s) => s.itemId === RIFT_ESSENCE_ITEM_ID,
    );
    expect(cEssence.reduce((n, s) => n + s.count, 0)).toBe(RIFT_BOSS_ESSENCE.C);
  });
});

describe('rift spoils mailed line', () => {
  afterEach(() => setLanguage('en'));

  it('re-localizes through the sim.rift.spoilsMailed matcher', async () => {
    setLanguage('en');
    expect(localizeSimText(RIFT_SPOILS_MAILED_TEXT)).toBe(RIFT_SPOILS_MAILED_TEXT);
    await ensureLocaleLoaded('ja_JP');
    setLanguage('ja_JP');
    const ja = localizeSimText(RIFT_SPOILS_MAILED_TEXT);
    expect(ja).toBe(t('sim.rift.spoilsMailed'));
    expect(ja).not.toContain('ravens');
  });
});
