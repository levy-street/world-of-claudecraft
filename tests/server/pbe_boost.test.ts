// Unit coverage for the PBE account boost (PBE_BOOST_ACCOUNTS=1): the env
// gate, the random name generator, the true best-in-slot kit selection over
// the whole PvE ladder (heroic/raid/rift gear included, WARFARE PvP gear
// excluded), the boosted level-20 character state builder, the world-join
// top-up that re-kits existing characters, and the per-account orchestrator
// driven through injected fakes. The register-handler wire-in is a two-line
// gate on pbeBoostEnabled(); the gate itself is pinned here.

// server/db.ts constructs a pg Pool at module load and throws if DATABASE_URL
// is unset; pbe_boost.ts imports it for the real deps, so set a dummy URL.
// The pool never connects: every db-touching path in this file is faked.
process.env.DATABASE_URL ??= 'postgres://unused:unused@localhost:9/unused';

import { describe, expect, it } from 'vitest';
import { normalizeCharName, offensiveName } from '../../server/auth';
import {
  applyBoostKitToPlayer,
  BOOST_BAG_SOCKETS,
  BOOST_CLASSES,
  BOOST_COPPER,
  BOOST_KIT_VERSION,
  BOOST_LEVEL,
  type BoostCreateResult,
  type BoostDeps,
  type BoostRole,
  bestBoostBag,
  bisKit,
  bisKitForRole,
  boostAccountCharacters,
  buildBoostedCharacterState,
  CLASS_ROLES,
  classItemScore,
  enforceMasterwroughtCap,
  type HandLegalityReads,
  NYTHRAXIS_ATTUNEMENT_QUESTS,
  outscores,
  pbeBoostEnabled,
  randomBoostName,
  roleItemScore,
} from '../../server/pbe_boost';
import { bagCapacity, bagSlotsOf, stackSizeOf } from '../../src/sim/bags';
import { DEV_KIT_ROLES, type DevKitRole } from '../../src/sim/content/dev_kit_roles';
import { HEROIC_ITEMS } from '../../src/sim/content/heroic_loot';
import { IGNIVAR_DROP_PLACEHOLDER_IDS } from '../../src/sim/content/ignivar_drops';
import { ITEM_SETS } from '../../src/sim/content/item_sets';
import { WARFARE_ITEMS } from '../../src/sim/content/pvp_honor';
import { BUILTIN_WORLD, ITEMS, QUESTS } from '../../src/sim/data';
import { bestKitBag } from '../../src/sim/dev_kit';
import {
  canDualWield,
  canEquipItem,
  canEquipItemInSlot,
  displacedSlotForEquip,
  isShieldItem,
  MASTERWROUGHT_EQUIP_CAP,
  occupiesHand,
} from '../../src/sim/equipment_rules';
import { meetsLevelRequirement } from '../../src/sim/item_level_req';
import { materialItemIds } from '../../src/sim/material_ids';
import type { CharacterState } from '../../src/sim/sim';
import { Sim } from '../../src/sim/sim';
import {
  type EquipSlot,
  type ItemDef,
  type PlayerClass,
  type WorldContent,
  xpToReachLevel,
} from '../../src/sim/types';

// The Sim instances this file constructs directly (round-trip loads and the
// world-join top-up tests) only ever touch the player entity: equip/level/quest
// cheats and a fresh-load re-serialize. None of them walk up to an ambient mob,
// NPC, or ground object, so the full built-in world's camps/npcs/groundObjects
// are pure spawn-time cost here. Mirrors the EMPTY_TEST_WORLD pattern in
// tests/sim_shared.ts, defined locally per the gate-perf batch's isolation rule
// (every other file in this batch is edited in parallel; this file must not
// import from a shared fixture module another task may also be touching).
const PBE_BOOST_TEST_WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: {},
  groundObjects: [],
};

// Deterministic stand-in for crypto.randomInt so name/skin tests are stable.
// Uses the HIGH bits of the LCG state: the low bits have tiny periods and
// would collapse the name variety this suite asserts on.
function lcg(seed: number): (maxExclusive: number) => number {
  let s = seed >>> 0;
  return (maxExclusive: number) => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return Math.floor((s / 2 ** 32) * maxExclusive);
  };
}

/** Load a player's inventory to exactly `slots` occupied slots, using a single
 *  material stacked out into full stacks. Materials pack into a materials-only
 *  satchel's pool first (src/sim/bag_pools.ts), so a fill that stays inside the
 *  summed budget is a LEGAL carried state rather than a tolerated
 *  over-capacity hoard; the bag shrink guard reads the summed budget either
 *  way. Self-checking: it pins the resulting slot count. */
function fillInventorySlots(sim: Sim, pid: number, slots: number): void {
  const materialId = [...materialItemIds()].filter((id) => ITEMS[id]).sort()[0];
  const meta = sim.meta(pid)!;
  const need = slots - meta.inventory.length;
  expect(need, 'the fill target is above the starting inventory').toBeGreaterThan(0);
  sim.addItem(materialId, need * stackSizeOf(ITEMS[materialId]), pid);
  expect(meta.inventory.length, 'inventory filled to the target slot count').toBe(slots);
}

const ARMOR_SLOTS: EquipSlot[] = [
  'mainhand',
  'helmet',
  'shoulder',
  'chest',
  'waist',
  'legs',
  'gloves',
  'feet',
];

const isWarfareItem = (id: string): boolean => id in WARFARE_ITEMS;

describe('pbeBoostEnabled (env gate)', () => {
  it('is on only for the literal "1"', () => {
    expect(pbeBoostEnabled({ PBE_BOOST_ACCOUNTS: '1' } as NodeJS.ProcessEnv)).toBe(true);
    expect(pbeBoostEnabled({ PBE_BOOST_ACCOUNTS: '0' } as NodeJS.ProcessEnv)).toBe(false);
    expect(pbeBoostEnabled({ PBE_BOOST_ACCOUNTS: 'true' } as NodeJS.ProcessEnv)).toBe(false);
    expect(pbeBoostEnabled({} as NodeJS.ProcessEnv)).toBe(false);
  });
});

describe('randomBoostName', () => {
  it('always produces a valid, inoffensive character name', () => {
    const rand = lcg(7);
    for (let i = 0; i < 200; i++) {
      const name = randomBoostName(rand);
      expect(normalizeCharName(name)).toBe(name);
      expect(offensiveName(name)).toBe(false);
    }
  });

  it('draws different names across calls (retry after a collision works)', () => {
    const rand = lcg(11);
    const names = new Set(Array.from({ length: 50 }, () => randomBoostName(rand)));
    expect(names.size).toBeGreaterThan(30);
  });
});

describe('bisKit (true best-in-slot over the whole PvE ladder)', () => {
  it('covers every armor and weapon slot for every class, never in WARFARE gear', () => {
    for (const cls of BOOST_CLASSES) {
      const kit = bisKit(cls);
      for (const slot of ARMOR_SLOTS) {
        expect(kit[slot], `${cls} ${slot}`).toBeTruthy();
      }
      for (const [slot, itemId] of Object.entries(kit) as [EquipSlot, string][]) {
        const item = ITEMS[itemId];
        expect(item, `${cls} ${slot} ${itemId}`).toBeDefined();
        expect(isWarfareItem(itemId), `${cls} ${slot} ${itemId} is PvP gear`).toBe(false);
        expect(item.pvpOffenseRating, `${cls} ${slot} ${itemId} pvp rating`).toBeUndefined();
        expect(item.priceHonor, `${cls} ${slot} ${itemId} honor price`).toBeUndefined();
        expect(canEquipItem(cls, item), `${cls} ${slot} ${itemId} canEquip`).toBe(true);
        if (item.requiredClass) expect(item.requiredClass, `${cls} ${slot}`).toContain(cls);
        expect(meetsLevelRequirement(BOOST_LEVEL, item), `${cls} ${slot} level`).toBe(true);
      }
    }
  });

  it('the heroic pool is IN: at least one kit piece comes from the heroic ladder', () => {
    // The whole point of the v2 kit (the 2026-07-21 S-raid playtest ran in
    // PvP gear because heroic drops were excluded): heroic five-man, raid,
    // and rift gear now compete, so across the classes at least one primary
    // kit slot must resolve to a heroic-pool item. If this fails the
    // exclusions crept back and the kits are "BiS" in name only.
    let heroicPicks = 0;
    for (const cls of BOOST_CLASSES) {
      for (const itemId of Object.values(bisKit(cls))) {
        if (!itemId) continue;
        const item = ITEMS[itemId];
        if (item.heroic || item.heroicOf || itemId in HEROIC_ITEMS) heroicPicks++;
      }
    }
    expect(heroicPicks, 'no heroic-pool item in any kit').toBeGreaterThan(0);
  });

  it('the launched Varkhul legendaries join the kits; the placeholder set is empty', () => {
    // The launch wiring made both legendaries real drops, so the old
    // exclusion premise inverts: the emberward now legitimately argmaxes
    // into the tank offhand it was once excluded from, and the empty
    // placeholder set stays pinned so a future handover item must stage
    // through it deliberately (eligibleForBoost keeps reading it).
    expect(IGNIVAR_DROP_PLACEHOLDER_IDS.size).toBe(0);
    const prot = CLASS_ROLES.warrior.find((role) => role.tank);
    expect(prot).toBeDefined();
    const protKit = bisKitForRole('warrior', prot as BoostRole);
    expect(protKit.offhand).toBe('varkhul_emberward');
    // The forgebreaker stays out of the melee kits on score alone: the
    // ilvl-35 Crucible two-handers out-budget the ilvl-33 legendary
    // (the retired maul premise), proven live rather than assumed.
    const ret = CLASS_ROLES.paladin.find((role) => role.melee && !role.tank);
    expect(ret).toBeDefined();
    const retKit = bisKitForRole('paladin', ret as BoostRole);
    expect(retKit.mainhand).toBeTruthy();
    expect(roleItemScore(ret as BoostRole, ITEMS.varkhul_forgebreaker)).toBeGreaterThan(0);
    expect(roleItemScore(ret as BoostRole, ITEMS.varkhul_forgebreaker)).toBeLessThanOrEqual(
      roleItemScore(ret as BoostRole, ITEMS[retKit.mainhand as string]),
    );
  });

  it('no role kit of any class contains a WARFARE piece', () => {
    for (const cls of BOOST_CLASSES) {
      for (const role of CLASS_ROLES[cls]) {
        for (const itemId of Object.values(bisKitForRole(cls, role))) {
          if (itemId) expect(isWarfareItem(itemId), `${cls} ${role.id} ${itemId}`).toBe(false);
        }
      }
    }
  });

  it('picks the argmax of classItemScore per slot (chest, every class)', () => {
    for (const cls of BOOST_CLASSES) {
      const kit = bisKit(cls);
      const candidates = Object.values(ITEMS).filter(
        (i) =>
          i.slot === 'chest' &&
          i.kind === 'armor' &&
          i.pvpOffenseRating === undefined &&
          i.pvpDefenseRating === undefined &&
          i.priceHonor === undefined &&
          canEquipItem(cls, i) &&
          (!i.requiredClass || i.requiredClass.includes(cls)) &&
          // Mirrors eligibleForBoost's Phase A rule: a set piece whose set id
          // is unregistered in ITEM_SETS has no bonuses yet and never counts
          // as BiS (self-heals when the Crucible sets register).
          (i.set === undefined || ITEM_SETS[i.set] !== undefined) &&
          meetsLevelRequirement(BOOST_LEVEL, i),
      );
      const best = Math.max(...candidates.map((i) => classItemScore(cls, i)));
      expect(classItemScore(cls, ITEMS[kit.chest as string]), `${cls} chest`).toBe(best);
    }
  });

  it('equips a real weapon in the mainhand for every class', () => {
    for (const cls of BOOST_CLASSES) {
      const kit = bisKit(cls);
      const weapon = ITEMS[kit.mainhand as string];
      expect(weapon?.kind, `${cls} mainhand`).toBe('weapon');
      expect(weapon?.weapon, `${cls} mainhand dps`).toBeDefined();
    }
  });

  it('fills the offhand legally: sim displacement law beside a two-hander, always slot-equippable', () => {
    // The two-hand rule is the SIM's (src/sim/equipment_rules.ts
    // displacedSlotForEquip): a two-hander benches only an offhand that
    // OCCUPIES a hand, so a worn offhand (occupiesHand false, the quiver
    // class) may ride beside it and anything held may not. Pinned against
    // that law rather than a flat "never beside a two-hander", so the kit can
    // never carry a pair the equip path would displace (the Phase 18
    // fillhands-prequiver re-cut).
    for (const cls of BOOST_CLASSES) {
      const kit = bisKit(cls);
      if (!kit.offhand) continue;
      const main = ITEMS[kit.mainhand as string];
      const off = ITEMS[kit.offhand];
      if (main.kind === 'weapon' && main.hand === 'twohand') {
        expect(occupiesHand(off), `${cls} 2H beside a held offhand ${off.id}`).toBe(false);
      }
      expect(
        displacedSlotForEquip(off, 'offhand', { mainhand: kit.mainhand }, (id) => ITEMS[id], cls),
        `${cls} offhand ${off.id} would displace the mainhand`,
      ).toBeNull();
      expect(canEquipItemInSlot(cls, off, 'offhand', null), `${cls} offhand ${off.id}`).toBe(true);
      expect(kit.offhand).not.toBe(kit.mainhand);
    }
  });
});

describe('buildBoostedCharacterState', () => {
  it('builds an internally consistent level-20 character wearing the kit', () => {
    const kit = bisKit('warrior');
    const state = buildBoostedCharacterState('warrior', 'Pbetestwar', 3);
    expect(state.level).toBe(BOOST_LEVEL);
    expect(state.lifetimeXp).toBeGreaterThanOrEqual(xpToReachLevel(BOOST_LEVEL));
    expect(state.skin).toBe(3);
    for (const [slot, itemId] of Object.entries(kit)) {
      expect(state.equipment[slot as EquipSlot], `equipped ${slot}`).toBe(itemId);
    }
    expect(state.pbeBoostKit, 'kit version stamped').toBe(BOOST_KIT_VERSION);
    expect(state.ridingTrained, 'riding trained').toBe(true);
  });

  it('round-trips through a fresh Sim load (the server login path shape)', () => {
    const state = buildBoostedCharacterState('mage', 'Pbetestmage', 1);
    const revived = JSON.parse(JSON.stringify(state)) as CharacterState;
    const sim = new Sim({
      seed: 99,
      playerClass: 'mage',
      playerName: 'unused',
      noPlayer: true,
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.addPlayer('mage', 'Pbetestmage', { state: revived });
    const reloaded = sim.serializeCharacter(pid);
    expect(reloaded?.level).toBe(BOOST_LEVEL);
    expect(reloaded?.equipment).toEqual(state.equipment);
    expect(reloaded?.pbeBoostKit, 'stamp survives the login round-trip').toBe(BOOST_KIT_VERSION);
  });
});

describe('applyBoostKitToPlayer (world-join top-up)', () => {
  it('re-kits an existing PvP-geared character: BiS worn, old gear kept, once only', () => {
    // The 2026-07-21 playtest shape: a pre-boost character at the cap wearing
    // honor gear with no boost stamp.
    const sim = new Sim({
      seed: 41,
      playerClass: 'warrior',
      playerName: 'Pvptester',
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.playerId;
    sim.setPlayerLevel(BOOST_LEVEL, pid);
    const pvpPiece = Object.values(WARFARE_ITEMS).find(
      (i) => i.slot === 'helmet' && canEquipItem('warrior', i),
    );
    expect(pvpPiece, 'a warrior-equippable WARFARE helmet exists').toBeDefined();
    sim.addItem(pvpPiece!.id, 1, pid);
    sim.equipItem(pvpPiece!.id, pid);
    const meta = sim.meta(pid)!;
    expect(meta.equipment.helmet).toBe(pvpPiece!.id);

    expect(applyBoostKitToPlayer(sim, pid), 'first application applies').toBe(true);
    const kit = bisKit('warrior');
    for (const [slot, itemId] of Object.entries(kit)) {
      expect(meta.equipment[slot as EquipSlot], `re-kitted ${slot}`).toBe(itemId);
    }
    // The displaced PvP piece is retained in the bags, never deleted.
    expect(sim.countItem(pvpPiece!.id, pid), 'old gear kept').toBeGreaterThan(0);
    // Bags: every socket carries the best bag in the game.
    const bagId = bestBoostBag();
    expect(meta.bags).toEqual(Array(BOOST_BAG_SOCKETS).fill(bagId));
    expect(meta.ridingTrained, 'riding trained').toBe(true);
    expect(meta.pbeBoostKit).toBe(BOOST_KIT_VERSION);
    for (const questId of NYTHRAXIS_ATTUNEMENT_QUESTS) {
      expect(meta.questsDone.has(questId), `attuned ${questId}`).toBe(true);
    }
    // Idempotent: the stamp blocks a second application.
    expect(applyBoostKitToPlayer(sim, pid), 'second application is a no-op').toBe(false);
  });

  it('swaps a smaller equipped bag for the boost bag and keeps it', () => {
    const sim = new Sim({
      seed: 43,
      playerClass: 'rogue',
      playerName: 'Bagtester',
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.playerId;
    sim.setPlayerLevel(BOOST_LEVEL, pid);
    const bagId = bestBoostBag();
    const smaller = Object.values(ITEMS).find(
      (i) =>
        i.kind === 'bag' &&
        (i.bagSlots ?? 0) > 0 &&
        (i.bagSlots ?? 0) < (ITEMS[bagId].bagSlots ?? 0),
    );
    expect(smaller, 'a smaller bag exists in content').toBeDefined();
    sim.addItem(smaller!.id, 1, pid);
    sim.equipBag(smaller!.id, 0, pid);
    const meta = sim.meta(pid)!;
    expect(meta.bags[0]).toBe(smaller!.id);
    expect(applyBoostKitToPlayer(sim, pid)).toBe(true);
    expect(meta.bags).toEqual(Array(BOOST_BAG_SOCKETS).fill(bagId));
    expect(sim.countItem(smaller!.id, pid), 'small bag kept in the pool').toBeGreaterThan(0);
  });

  it('skips a socket already carrying a BIGGER bag, and grants no loose bag for it', () => {
    // Phase 05 shipped materials-only satchels LARGER than the best general
    // bag, so the boost bag is no longer the biggest bag in the game. Swapping
    // a loaded satchel out for it shrinks the summed budget, which is exactly
    // what equipBag's shrink guard refuses (src/sim/bags.ts): before the skip,
    // the refused socket kept its old bag AND the granted boost bag was left
    // loose in the pool, with the kit stamp written so it never retried.
    const sim = new Sim({
      seed: 53,
      playerClass: 'warrior',
      playerName: 'Satcheltester',
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.playerId;
    sim.setPlayerLevel(BOOST_LEVEL, pid);
    const bagId = bestBoostBag();
    const boostSlots = bagSlotsOf(ITEMS[bagId]);
    const bigger = Object.values(ITEMS).find((i) => i.kind === 'bag' && bagSlotsOf(i) > boostSlots);
    expect(bigger, 'a bag bigger than the boost bag exists in content').toBeDefined();
    sim.addItem(bigger!.id, 1, pid);
    sim.equipBag(bigger!.id, 0, pid);
    const meta = sim.meta(pid)!;
    expect(meta.bags[0]).toBe(bigger!.id);

    // Load the inventory to exactly the shrink guard's refusal threshold. At
    // socket 0 the other sockets are still empty, so the post-swap budget is
    // the backpack plus the boost bag alone; equipBag refuses once the
    // inventory is that long (`after = length - 1 + 1 > bagCapacity`).
    const postSwapCapacity = bagCapacity([bagId, null, null, null]);
    fillInventorySlots(sim, pid, postSwapCapacity);
    // The starting state is LEGAL, not a tolerated over-capacity hoard: every
    // filler is a material, so the satchel's materials pool absorbs them first
    // and the total sits inside the summed budget of the bags actually worn.
    expect(meta.inventory.length).toBeLessThanOrEqual(bagCapacity(meta.bags));

    sim.drainEvents();
    expect(applyBoostKitToPlayer(sim, pid), 'the top-up still applies').toBe(true);
    // The satchel keeps its socket; the three empty sockets take the boost bag.
    expect(meta.bags).toEqual([bigger!.id, bagId, bagId, bagId]);
    // Decisive: the pre-fix bug left exactly one granted boost bag loose in the
    // pool for the refused socket. Nothing loose, and the satchel was never
    // displaced into the pool either.
    expect(sim.countItem(bagId, pid), 'no loose boost bag in the pool').toBe(0);
    expect(sim.countItem(bigger!.id, pid), 'the satchel stays socketed').toBe(0);
    // The socket is SKIPPED, not attempted-then-cleaned-up: a refused swap
    // would flash the shrink guard's error at a player who just logged in.
    const events = sim.drainEvents();
    const errors = events.filter((ev) => ev.type === 'error');
    expect(errors, 'no refusal error surfaced during the top-up').toEqual([]);
    // The SKIP is the thing under test, and the shrink guard's refusal is its
    // only discriminator, so name that refusal here as well as covering it
    // through the broad assertion above. If some unrelated boost error ever
    // starts firing on this path, the broad assertion is the one that will be
    // under pressure to weaken, and this line keeps the skip pinned when it is.
    expect(
      events.some(
        (ev) => ev.type === 'error' && ev.text === 'You have too many items to swap to that bag.',
      ),
      'the shrink guard never refused: the socket was skipped, not attempted',
    ).toBe(false);
    // The rest of the kit still landed.
    expect(meta.equipment.mainhand, 'kit equipped').toBe(bisKit('warrior').mainhand);
    expect(meta.pbeBoostKit).toBe(BOOST_KIT_VERSION);
  });

  it('still upgrades a socket carrying a SMALLER general bag', () => {
    const sim = new Sim({
      seed: 59,
      playerClass: 'priest',
      playerName: 'Pouchtester',
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.playerId;
    sim.setPlayerLevel(BOOST_LEVEL, pid);
    const bagId = bestBoostBag();
    const boostSlots = bagSlotsOf(ITEMS[bagId]);
    const smaller = Object.values(ITEMS).find(
      (i) =>
        i.kind === 'bag' &&
        i.materialsOnly !== true &&
        bagSlotsOf(i) > 0 &&
        bagSlotsOf(i) < boostSlots,
    );
    expect(smaller, 'a smaller general bag exists in content').toBeDefined();
    sim.addItem(smaller!.id, 1, pid);
    sim.equipBag(smaller!.id, 1, pid);
    const meta = sim.meta(pid)!;
    expect(meta.bags[1]).toBe(smaller!.id);

    expect(applyBoostKitToPlayer(sim, pid)).toBe(true);
    expect(meta.bags).toEqual(Array(BOOST_BAG_SOCKETS).fill(bagId));
    // The displaced pouch lands in the pool exactly once, and the four granted
    // boost bags all went into sockets rather than leaving a loose copy.
    expect(sim.countItem(smaller!.id, pid), 'the pouch is kept, never deleted').toBe(1);
    expect(sim.countItem(bagId, pid), 'no loose boost bag in the pool').toBe(0);
  });

  it('leaves no loose bag when even a GROWING swap is refused (over-capacity legacy save)', () => {
    // The skip above cannot cover everything: a socket holding a SMALLER bag is
    // still attempted, and its swap grows the budget, yet an inventory longer
    // than even the grown total (a pre-bag save that loaded overflowing) is
    // refused all the same. The granted bag must come back out, or the same
    // stray-bag defect returns through the other door.
    const sim = new Sim({
      seed: 61,
      playerClass: 'hunter',
      playerName: 'Legacytester',
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.playerId;
    sim.setPlayerLevel(BOOST_LEVEL, pid);
    const bagId = bestBoostBag();
    const boostSlots = bagSlotsOf(ITEMS[bagId]);
    const smaller = Object.values(ITEMS).find(
      (i) =>
        i.kind === 'bag' &&
        i.materialsOnly !== true &&
        bagSlotsOf(i) > 0 &&
        bagSlotsOf(i) < boostSlots,
    );
    expect(smaller, 'a smaller general bag exists in content').toBeDefined();
    sim.addItem(smaller!.id, 1, pid);
    sim.equipBag(smaller!.id, 0, pid);
    const meta = sim.meta(pid)!;
    fillInventorySlots(sim, pid, bagCapacity([bagId, null, null, null]));
    // Deliberately over budget for the bags actually worn: the legacy shape
    // this arm exists for.
    expect(meta.inventory.length).toBeGreaterThan(bagCapacity(meta.bags));

    expect(applyBoostKitToPlayer(sim, pid), 'the top-up still applies').toBe(true);
    // Socket 0's swap was refused (it would still end above the grown budget),
    // so the pouch stays; the empty sockets grow the budget and take the bag.
    expect(meta.bags).toEqual([smaller!.id, bagId, bagId, bagId]);
    expect(sim.countItem(bagId, pid), 'the refused grant was taken back out').toBe(0);
  });

  it('recovers the GRANTED copy, never a boost bag the player already carried', () => {
    // The recovery above is coupled to the sim's LIFO removal walk: bags never
    // stack, so addStacked pushes the granted copy as a fresh TAIL slot, and
    // Sim.removeItem scans from the tail, which makes the copy taken back
    // always the one just granted. A character who ALREADY carries a loose
    // boost bag is the only fixture where that coupling is observable, and the
    // one it breaks in: with the walk flipped, the recovery would eat the
    // player's own bag and leave the refused grant standing in its place. This
    // arm pins the coupling.
    const sim = new Sim({
      seed: 67,
      playerClass: 'warlock',
      playerName: 'Loosetester',
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.playerId;
    sim.setPlayerLevel(BOOST_LEVEL, pid);
    const bagId = bestBoostBag();
    const boostSlots = bagSlotsOf(ITEMS[bagId]);
    const smaller = Object.values(ITEMS).find(
      (i) =>
        i.kind === 'bag' &&
        i.materialsOnly !== true &&
        bagSlotsOf(i) > 0 &&
        bagSlotsOf(i) < boostSlots,
    );
    expect(smaller, 'a smaller general bag exists in content').toBeDefined();
    sim.addItem(smaller!.id, 1, pid);
    sim.equipBag(smaller!.id, 0, pid);
    const meta = sim.meta(pid)!;
    // The player's OWN loose boost bag, carried before the top-up runs.
    sim.addItem(bagId, 1, pid);
    // Hold the exact slot OBJECT it lives in: identity is what tells the two
    // copies apart afterwards, since both are plain single-count slots of the
    // same item and the count alone cannot say which one survived.
    const looseSlot = meta.inventory[meta.inventory.length - 1];
    expect(looseSlot.itemId, "the player's copy is the tail slot").toBe(bagId);
    // Same over-capacity legacy shape as the arm above, so socket 0's growing
    // swap is attempted and then refused.
    fillInventorySlots(sim, pid, bagCapacity([bagId, null, null, null]));
    expect(meta.inventory.length).toBeGreaterThan(bagCapacity(meta.bags));

    sim.drainEvents();
    expect(applyBoostKitToPlayer(sim, pid), 'the top-up still applies').toBe(true);
    // Non-vacuous: socket 0 really was attempted and really was refused, so a
    // granted copy really did land in the pool and need taking back. Without
    // this the arm would pass trivially if the fixture ever stopped refusing.
    expect(
      sim
        .drainEvents()
        .some(
          (ev) => ev.type === 'error' && ev.text === 'You have too many items to swap to that bag.',
        ),
      "socket 0's growing swap was attempted and refused",
    ).toBe(true);
    expect(meta.bags).toEqual([smaller!.id, bagId, bagId, bagId]);
    expect(sim.countItem(bagId, pid), 'exactly one loose boost bag is left').toBe(1);
    expect(
      meta.inventory.includes(looseSlot),
      "the survivor is the player's own slot, not the refused grant",
    ).toBe(true);
  });

  it('levels a low-level character to the boost level', () => {
    const sim = new Sim({
      seed: 47,
      playerClass: 'mage',
      playerName: 'Lowtester',
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.playerId;
    expect(sim.entities.get(pid)!.level).toBeLessThan(BOOST_LEVEL);
    expect(applyBoostKitToPlayer(sim, pid)).toBe(true);
    expect(sim.entities.get(pid)!.level).toBe(BOOST_LEVEL);
  });
});

describe('bags, gold, and alternate role kits', () => {
  it('equips the largest GENERAL bag in the game in every bag socket', () => {
    const bagId = bestBoostBag();
    const generalBags = Object.values(ITEMS).filter(
      (i) => i.kind === 'bag' && i.materialsOnly !== true && !i.unique && !i.noDiscard,
    );
    const maxSlots = Math.max(...generalBags.map((b) => b.bagSlots ?? 0));
    expect(ITEMS[bagId].bagSlots).toBe(maxSlots);
    expect(ITEMS.referral_satchel.noDiscard).toBe(true);
    expect(bagId).not.toBe('referral_satchel');
    // The qualifier is load-bearing, not cosmetic. This one bag fills EVERY socket, and
    // a materialsOnly bag feeds the materials pool instead of the general one
    // (src/sim/bag_pools.ts), so picking the biggest bag outright would leave a boosted
    // character with a bare backpack for their gear and four sockets of capacity that
    // only raw materials may use. Assert the exclusion directly: a materials-only bag
    // that is BIGGER than the winner must exist, or this arm proves nothing.
    expect(ITEMS[bagId].materialsOnly).toBeUndefined();
    const materialsOnly = Object.values(ITEMS).filter(
      (i) => i.kind === 'bag' && i.materialsOnly === true,
    );
    expect(materialsOnly.length).toBeGreaterThan(0);
    expect(Math.max(...materialsOnly.map((b) => b.bagSlots ?? 0))).toBeGreaterThan(maxSlots);
    const state = buildBoostedCharacterState('warrior', 'Pbetestbags', 0);
    expect(state.bags).toEqual(Array(BOOST_BAG_SOCKETS).fill(bagId));
    // The tie is REAL (multiple general bags at the max since phase 05) and the
    // winner is decided by the explicit ascending-id tie-break, never by
    // content-table insertion order: pin the tie's existence, the exact
    // winner, and that the dev kit's bestBy answers the SAME bag, so the two
    // pickers can never silently disagree again.
    expect(generalBags.filter((b) => (b.bagSlots ?? 0) === maxSlots).length).toBeGreaterThan(1);
    expect(bagId).toBe('resonant_weave_bag');
    expect(bestKitBag()?.id).toBe(bagId);
  });

  it('grants exactly 10 gold of pocket money on top of the attunement quest rewards', () => {
    expect(BOOST_COPPER).toBe(100000);
    const questCopper = NYTHRAXIS_ATTUNEMENT_QUESTS.reduce(
      (sum, id) => sum + (QUESTS[id].copperReward ?? 0),
      0,
    );
    const state = buildBoostedCharacterState('rogue', 'Pbetestgold', 0);
    expect(state.copper).toBe(BOOST_COPPER + questCopper);
  });

  it('exactly the multi-kit classes define alternate roles, and spawn roles are stable', () => {
    const hybrids = BOOST_CLASSES.filter((c) => CLASS_ROLES[c].length > 1);
    expect([...hybrids].sort()).toEqual(['druid', 'paladin', 'priest', 'shaman', 'warrior']);
    for (const cls of BOOST_CLASSES) {
      expect(CLASS_ROLES[cls].length, cls).toBeGreaterThanOrEqual(1);
      expect(CLASS_ROLES[cls].length, cls).toBeLessThanOrEqual(3);
    }
    // The spawn-equipped identity (roles[0]) never changes silently: charselect
    // leans on these.
    expect(CLASS_ROLES.warrior[0].id).toBe('arms');
    expect(CLASS_ROLES.paladin[0].id).toBe('retribution');
    expect(CLASS_ROLES.priest[0].id).toBe('holy');
    expect(CLASS_ROLES.shaman[0].id).toBe('elemental');
    expect(CLASS_ROLES.druid[0].id).toBe('balance');
  });

  it('hybrid classes carry their full alternate-role kit in the bags, without duplicates', () => {
    for (const cls of BOOST_CLASSES.filter((c) => CLASS_ROLES[c].length > 1)) {
      const state = buildBoostedCharacterState(cls, 'Pbetesthyb', 0);
      const equipped = new Set(Object.values(state.equipment));
      const carried = state.inventory.map((s) => s.itemId);
      const carriedSet = new Set(carried);
      let distinctAltPieces = 0;
      for (const role of CLASS_ROLES[cls].slice(1)) {
        const altKit = bisKitForRole(cls, role);
        for (const itemId of Object.values(altKit)) {
          if (!itemId) continue;
          expect(canEquipItem(cls, ITEMS[itemId]), `${cls} ${role.id} ${itemId} canEquip`).toBe(
            true,
          );
          if (equipped.has(itemId)) continue;
          distinctAltPieces++;
          expect(carriedSet.has(itemId), `${cls} ${role.id} ${itemId}`).toBe(true);
        }
      }
      // The alternate role must actually add SOMETHING (at minimum its weapon);
      // otherwise a regression that stops bagging alt kits passes silently.
      expect(distinctAltPieces, `${cls} distinct alt pieces`).toBeGreaterThanOrEqual(1);
      // Dedupe: nothing the character wears rides in the bags as a copy, and
      // no alt piece was added twice.
      for (const id of equipped) {
        if (id) expect(carriedSet.has(id), `${cls} equipped ${id} duplicated in bags`).toBe(false);
      }
      expect(carried.length, `${cls} inventory has stack-level duplicates`).toBe(carriedSet.size);
    }
  });

  it('the shaman spawns in caster gear and carries a distinct melee weapon', () => {
    const state = buildBoostedCharacterState('shaman', 'Pbetestsham', 0);
    const equippedMain = ITEMS[state.equipment.mainhand as string];
    const casterSignal = (equippedMain.stats?.int ?? 0) + (equippedMain.spellPower ?? 0);
    expect(casterSignal, 'equipped weapon is caster gear').toBeGreaterThan(0);
    const enhancement = CLASS_ROLES.shaman[1];
    expect(enhancement.id).toBe('enhancement');
    const altMain = bisKitForRole('shaman', enhancement).mainhand as string;
    expect(altMain).not.toBe(equippedMain.id);
    const altDef = ITEMS[altMain];
    expect((altDef.stats?.agi ?? 0) + (altDef.stats?.str ?? 0), 'melee stats').toBeGreaterThan(0);
    expect(state.inventory.some((s) => s.itemId === altMain)).toBe(true);
  });
});

function roleOf(cls: PlayerClass, id: string): BoostRole {
  const role = CLASS_ROLES[cls].find((r) => r.id === id);
  expect(role, `${cls} has a ${id} role`).toBeDefined();
  return role as BoostRole;
}

describe('tank, dual-wield, and shadow kits', () => {
  it('the warrior prot kit tanks with a one-hander and a shield', () => {
    const kit = bisKitForRole('warrior', roleOf('warrior', 'prot'));
    const main = ITEMS[kit.mainhand as string];
    expect(main.kind).toBe('weapon');
    // Shieldcrack (the prot signature) requiresShield, so the kit must leave
    // the offhand free of a two-hander and actually hold a shield.
    expect(main.kind === 'weapon' && main.hand === 'twohand', 'prot mainhand is 1H').toBe(false);
    expect(isShieldItem(ITEMS[kit.offhand as string]), 'prot offhand is a shield').toBe(true);
  });

  it('the paladin protection kit tanks with a one-hander and a shield', () => {
    const kit = bisKitForRole('paladin', roleOf('paladin', 'protection'));
    const main = ITEMS[kit.mainhand as string];
    expect(main.kind).toBe('weapon');
    expect(main.kind === 'weapon' && main.hand === 'twohand', 'protection MH is 1H').toBe(false);
    expect(isShieldItem(ITEMS[kit.offhand as string]), 'protection offhand is a shield').toBe(true);
  });

  it('the warrior fury kit fills both hands with distinct spec-legal weapons', () => {
    const kit = bisKitForRole('warrior', roleOf('warrior', 'fury'));
    expect(ITEMS[kit.mainhand as string].kind).toBe('weapon');
    expect(ITEMS[kit.offhand as string].kind).toBe('weapon');
    expect(kit.mainhand).not.toBe(kit.offhand);
    // The offhand pick must be legal under the fury spec specifically
    // (Titan's Grip admits two-handers a spec-less warrior cannot offhand).
    expect(canEquipItemInSlot('warrior', ITEMS[kit.offhand as string], 'offhand', 'fury')).toBe(
      true,
    );
  });

  it('the shaman enhancement kit fills both hands with distinct spec-legal weapons', () => {
    // Enhancement dual-wields (canDualWield grants it under the spec, and its
    // swing cadence advances from both hands), so a kit with an empty or
    // non-weapon offhand would never exercise its real rotation.
    const kit = bisKitForRole('shaman', roleOf('shaman', 'enhancement'));
    expect(ITEMS[kit.mainhand as string].kind).toBe('weapon');
    expect(ITEMS[kit.offhand as string]?.kind).toBe('weapon');
    expect(kit.mainhand).not.toBe(kit.offhand);
    expect(
      canEquipItemInSlot('shaman', ITEMS[kit.offhand as string], 'offhand', 'enhancement'),
    ).toBe(true);
    // The pair must be wearable together: only fury's Titan's Grip lets a
    // two-hander share the hands, so equipping the offhand beside the
    // mainhand must not bench it.
    expect(
      displacedSlotForEquip(
        ITEMS[kit.offhand as string],
        'offhand',
        { mainhand: kit.mainhand },
        (id) => ITEMS[id],
        'shaman',
        'enhancement',
      ),
      'enhancement offhand displaces nothing',
    ).toBeNull();
  });

  it('every spec the /dev kit dual-wields is a dual-wield boost role too', () => {
    // The two kit builders must agree on which specs fill both hands. A
    // class that dual-wields with no spec chosen (rogue) gets its second
    // weapon from the spec-less offhand path, so it needs no flag.
    let checked = 0;
    for (const [cls, roles] of Object.entries(DEV_KIT_ROLES) as [
      PlayerClass,
      readonly DevKitRole[],
    ][]) {
      for (const devRole of roles) {
        if (devRole.hands !== 'dualWield' || canDualWield(cls, null)) continue;
        const boostRole = CLASS_ROLES[cls].find((r) => r.id === devRole.spec);
        if (!boostRole) continue;
        expect(boostRole.hands, `${cls}/${devRole.spec} boost role dual-wields`).toBe('dualWield');
        checked += 1;
      }
    }
    // Fury and enhancement today; a renamed role must not thin this to zero.
    expect(checked, 'dual-wield role pairs checked').toBeGreaterThanOrEqual(2);
  });

  it('the shadow kit differs from holy: the heroic cloth pool differentiates (tripwire flip)', () => {
    // The old single-kit priest relied on an undifferentiated non-heroic
    // cloth pool. Opening the heroic/raid pool split healer (spi-heavy) from
    // shadow (sta/int) cloth, so priest now carries a real shadow role and
    // this pins that it stays genuinely distinct: if the two kits ever
    // converge again, drop the role back to a single kit.
    const holy = bisKitForRole('priest', roleOf('priest', 'holy'));
    const shadow = bisKitForRole('priest', roleOf('priest', 'shadow'));
    expect(shadow).not.toEqual(holy);
  });

  it('boosted warriors carry the tank shield in their bags', () => {
    const war = buildBoostedCharacterState('warrior', 'Pbetesttank', 0);
    const carried = war.inventory.map((s) => s.itemId);
    expect(
      carried.some((id) => isShieldItem(ITEMS[id])),
      'warrior carries a shield for prot',
    ).toBe(true);
  });
});

describe('Nythraxis attunement', () => {
  it('every boosted character has completed the whole attunement chain', () => {
    expect(NYTHRAXIS_ATTUNEMENT_QUESTS).toEqual([
      'q_nythraxis_restless_dead',
      'q_nythraxis_graves',
      'q_nythraxis_sealed_crypt',
      'q_nythraxis_bound_guardian',
    ]);
    for (const cls of BOOST_CLASSES) {
      const state = buildBoostedCharacterState(cls, 'Pbetestattn', 0);
      for (const questId of NYTHRAXIS_ATTUNEMENT_QUESTS) {
        expect(state.questsDone, `${cls} ${questId}`).toContain(questId);
      }
    }
  });

  it('attunement survives the server login round-trip (the raid door reads questsDone)', () => {
    const state = buildBoostedCharacterState('warlock', 'Pbetestdoor', 0);
    const revived = JSON.parse(JSON.stringify(state)) as CharacterState;
    const sim = new Sim({
      seed: 7,
      playerClass: 'warlock',
      playerName: 'unused',
      noPlayer: true,
      world: PBE_BOOST_TEST_WORLD,
    });
    const pid = sim.addPlayer('warlock', 'Pbetestdoor', { state: revived });
    // canEnterNythraxisRaid (src/sim/instances/dungeons.ts) gates on exactly
    // this quest id in the loaded meta.
    expect(sim.meta(pid)?.questsDone.has('q_nythraxis_bound_guardian')).toBe(true);
  });
});

describe('boostAccountCharacters', () => {
  function fakes() {
    const created: { name: string; cls: PlayerClass; state: CharacterState }[] = [];
    const saved: { id: number; level: number }[] = [];
    let nextId = 100;
    const deps: BoostDeps = {
      createCharacter: async (
        _accountId: number,
        name: string,
        cls: PlayerClass,
        state: CharacterState,
      ): Promise<BoostCreateResult> => {
        created.push({ name, cls, state });
        return { id: nextId++ };
      },
      saveState: async (id: number, level: number) => {
        saved.push({ id, level });
      },
      rand: lcg(23),
    };
    return { created, saved, deps };
  }

  it('creates one level-20 character per class with distinct valid names', async () => {
    const { created, saved, deps } = fakes();
    const count = await boostAccountCharacters(42, deps);
    expect(count).toBe(BOOST_CLASSES.length);
    expect(created.map((c) => c.cls).sort()).toEqual([...BOOST_CLASSES].sort());
    const names = new Set(created.map((c) => c.name));
    expect(names.size).toBe(BOOST_CLASSES.length);
    for (const c of created) {
      expect(normalizeCharName(c.name)).toBe(c.name);
      expect(c.state.level).toBe(BOOST_LEVEL);
    }
    expect(saved).toHaveLength(BOOST_CLASSES.length);
    for (const s of saved) expect(s.level).toBe(BOOST_LEVEL);
  });

  it('retries with a different name when the first is taken', async () => {
    const { created, deps } = fakes();
    const tried: string[] = [];
    const inner = deps.createCharacter;
    let rejectedOnce = false;
    deps.createCharacter = async (accountId, name, cls, state) => {
      tried.push(name);
      if (!rejectedOnce) {
        rejectedOnce = true;
        return 'name_taken';
      }
      return inner(accountId, name, cls, state);
    };
    const count = await boostAccountCharacters(42, deps);
    expect(count).toBe(BOOST_CLASSES.length);
    expect(tried.length).toBe(BOOST_CLASSES.length + 1);
    expect(tried[0]).not.toBe(tried[1]);
    expect(created).toHaveLength(BOOST_CLASSES.length);
  });

  it('a failure on one class never blocks the rest', async () => {
    const { created, deps } = fakes();
    const inner = deps.createCharacter;
    deps.createCharacter = async (accountId, name, cls, state) => {
      if (cls === 'priest') throw new Error('boom');
      return inner(accountId, name, cls, state);
    };
    const count = await boostAccountCharacters(42, deps);
    expect(count).toBe(BOOST_CLASSES.length - 1);
    expect(created.some((c) => c.cls === 'priest')).toBe(false);
    expect(created).toHaveLength(BOOST_CLASSES.length - 1);
  });

  it('stops burning names after the retry budget (account at cap)', async () => {
    const { deps } = fakes();
    deps.createCharacter = async () => 'name_taken';
    const count = await boostAccountCharacters(42, deps);
    expect(count).toBe(0);
  });

  it('skips the second write entirely when the create already carried the level', async () => {
    // The Phase 18 database review's B3. The create INSERTs the whole ~38 KB
    // blob and RETURNS it; the roster save then rewrote that entire blob a
    // second time only to move the level column, once per class, so a boosted
    // registration paid nine redundant full-blob writes. A create that
    // reports the level landed leaves the save nothing to do. The roster is
    // otherwise identical: the same characters, the same count.
    const { created, saved, deps } = fakes();
    const inner = deps.createCharacter;
    deps.createCharacter = async (accountId, name, cls, state) => {
      const result = await inner(accountId, name, cls, state);
      return typeof result === 'object' && result !== null
        ? { ...result, levelStored: true }
        : result;
    };

    const count = await boostAccountCharacters(42, deps);

    expect(count).toBe(BOOST_CLASSES.length);
    expect(created).toHaveLength(BOOST_CLASSES.length);
    for (const c of created) expect(c.state.level).toBe(BOOST_LEVEL);
    expect(saved).toEqual([]);
  });

  it('still writes when the create reports the level did NOT land', async () => {
    // The other arm, and the reason `levelStored` is read off the RETURNING
    // row rather than assumed: a binding that cannot carry the level (or a
    // row that came back at some other level) must still get its save, or
    // charselect would list a level-1 character.
    const { created, saved, deps } = fakes();
    const inner = deps.createCharacter;
    deps.createCharacter = async (accountId, name, cls, state) => {
      const result = await inner(accountId, name, cls, state);
      return typeof result === 'object' && result !== null
        ? { ...result, levelStored: false }
        : result;
    };

    const count = await boostAccountCharacters(42, deps);

    expect(count).toBe(BOOST_CLASSES.length);
    expect(saved).toHaveLength(created.length);
    for (const s of saved) expect(s.level).toBe(BOOST_LEVEL);
  });
});

describe('Masterwrought equip-cap awareness (phase 08)', () => {
  // The raid collections enter the role-weighted kits up to the existing cap.
  // Keep the invariant separate from the reviewed live-catalog maximum.
  it('every current role kit respects the cap, with collections reaching two', () => {
    let maxFlagged = 0;
    for (const cls of Object.keys(CLASS_ROLES) as PlayerClass[]) {
      for (const role of CLASS_ROLES[cls]) {
        const kit = bisKitForRole(cls, role);
        const flagged = Object.values(kit).filter((id) => id && ITEMS[id]?.masterwrought);
        expect(
          flagged.length,
          `${cls}/${role.id} kit exceeds the Masterwrought cap: ${flagged.join(', ')}`,
        ).toBeLessThanOrEqual(MASTERWROUGHT_EQUIP_CAP);
        maxFlagged = Math.max(maxFlagged, flagged.length);
      }
    }
    expect(maxFlagged, 'current live-catalog maximum').toBe(2);
  });

  it('synthetic ring, armor, and empty fallbacks enforce the cap deterministically', () => {
    // Synthetic defs isolate each demotion branch from whichever raid pieces
    // currently win the role scorer.
    const isFlagged = (id: string) => id.startsWith('mw_');
    const scoreOf = (id: string) => ({ mw_chest: 30, mw_waist: 10, mw_ring: 5 })[id] ?? 0;
    // Ring refill: three flagged picks; the ring is the lowest-scored, so it
    // demotes and refills from the scored ring list, skipping flagged rings
    // and rings already worn in the other ring slot.
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      ring1: 'mw_ring',
      ring2: 'plain_worn_ring',
    };
    enforceMasterwroughtCap(
      kit,
      new Map([['waist', { id: 'plain_waist', score: 5 }]]),
      [
        { id: 'mw_ring', score: 20 },
        { id: 'plain_worn_ring', score: 9 },
        { id: 'plain_spare_ring', score: 8 },
      ],
      scoreOf,
      isFlagged,
    );
    expect(kit.chest).toBe('mw_chest');
    expect(kit.ring1).toBe('plain_spare_ring');
    expect(kit.waist).toBe('mw_waist');

    // Armor refill: the lowest-scored flagged armor slot takes its best
    // unflagged slot candidate instead of disappearing.
    const armorRefill: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      legs: 'mw_legs',
    };
    enforceMasterwroughtCap(
      armorRefill,
      new Map([['waist', { id: 'plain_waist', score: 4 }]]),
      [],
      (id) => ({ mw_chest: 30, mw_waist: 10, mw_legs: 40 })[id] ?? 0,
      isFlagged,
    );
    expect(armorRefill.legs).toBe('mw_legs');
    expect(armorRefill.chest).toBe('mw_chest');
    expect(armorRefill.waist).toBe('plain_waist');

    // Empty fallbacks: with no unflagged candidate anywhere, the demoted
    // slot empties rather than keeping an over-cap pick (kept = the two
    // cap-highest: chest 30 and waist 10; the ring at 5 demotes with no
    // unflagged ring to refill from). The armor-slot delete arm is the
    // third block below.
    const bare: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      ring1: 'mw_ring',
    };
    enforceMasterwroughtCap(bare, new Map(), [{ id: 'mw_ring', score: 5 }], scoreOf, isFlagged);
    expect(bare.chest).toBe('mw_chest');
    expect(bare.waist).toBe('mw_waist');
    expect(bare.ring1).toBeUndefined();
    // The armor-slot delete arm: three flagged armor picks, no fallback map.
    const bareArmor: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      legs: 'mw_legs',
    };
    enforceMasterwroughtCap(
      bareArmor,
      new Map(),
      [],
      (id) => ({ mw_chest: 30, mw_waist: 10, mw_legs: 40 })[id] ?? 0,
      isFlagged,
    );
    expect(bareArmor.legs).toBe('mw_legs');
    expect(bareArmor.chest).toBe('mw_chest');
    expect(bareArmor.waist).toBeUndefined();
  });

  it('the previously-crashing class builds a boosted character without throwing', () => {
    const state = buildBoostedCharacterState('shaman', 'Pbetestsham', 2);
    expect(state.level).toBe(BOOST_LEVEL);
    const flaggedWorn = Object.values(state.equipment).filter(
      (id) => id && ITEMS[id]?.masterwrought,
    );
    expect(flaggedWorn.length).toBeLessThanOrEqual(MASTERWROUGHT_EQUIP_CAP);
  });
});

describe('tank kit identity: the caster-belt tripwire (Phase 18, re-derived on the merged catalog)', () => {
  // RE-DERIVATION RECORD (2026-08-31, the merged post-eighth/ninth-sync
  // catalog). The Phase 15 audit read that spiritweld_girdle (int 9, spi 6,
  // armor 224, a rating pair) won the tank waist for warrior/prot and
  // paladin/protection because a tank role counts ANY armour toward
  // identity and the rating term then out-scored the role stats; the
  // proposed tripwire was CUT because it would have shipped red. On the
  // merged catalog the offender does NOT reproduce: the Crucible plate belt
  // forgewall_girdle (armor 270, str 8, sta 9) wins both tank waists at
  // 43.80 (prot) and 43.00 (protection), spiritweld_girdle scores 30.67 and
  // 32.47 (fifth and fourth of the eligible waists), and every armour piece
  // both tank kits wear carries at least one role-weighted stat. The scorer
  // itself is unchanged (it did not need the fix on this catalog); these
  // arms are the tripwire that would have caught the recorded shape and will
  // catch its return: a catalog or scorer change that hands a tank a belt
  // with none of its role stats reds HERE with the ids.
  const TANK_ROLES: [PlayerClass, string][] = [
    ['warrior', 'prot'],
    ['paladin', 'protection'],
  ];
  // A PRIMARY role stat: one the role weights at half or more (sta and str
  // for both tank roles). paladin/protection also lists int at 0.2, which
  // is exactly the weight that let the recorded offender's 9 int read as
  // identity; the tripwire asks about the stats the kit exists for.
  const PRIMARY_WEIGHT = 0.5;
  const carriesRoleStat = (
    role: BoostRole,
    def: ItemDef,
    ignore: readonly string[] = [],
  ): boolean =>
    (Object.entries(role.weights) as [keyof NonNullable<ItemDef['stats']>, number][]).some(
      ([stat, weight]) =>
        weight >= PRIMARY_WEIGHT && !ignore.includes(stat) && (def.stats?.[stat] ?? 0) > 0,
    );

  it.each(TANK_ROLES)(
    '%s/%s wears a waist carrying its role stats, above spiritweld_girdle',
    (cls, roleId) => {
      const role = roleOf(cls, roleId);
      const kit = bisKitForRole(cls, role);
      const waist = ITEMS[kit.waist as string];
      expect(waist, `${cls}/${roleId} waist filled`).toBeTruthy();
      expect(
        carriesRoleStat(role, waist),
        `${waist.id} carries none of ${cls}/${roleId}'s stats`,
      ).toBe(true);
      // Premise, not assumption: the recorded offender is still an eligible
      // waist for this class, so the ordering below is a live comparison and
      // not a vacuous one over a retired id.
      const offender = ITEMS.spiritweld_girdle;
      expect(offender?.slot).toBe('waist');
      expect(canEquipItem(cls, offender)).toBe(true);
      expect(meetsLevelRequirement(BOOST_LEVEL, offender)).toBe(true);
      // Under the stamina baseline model (item_budget.ts) every item carries
      // stamina, the offender included, so the premise is stated on the tank
      // OFFENSE stat the role weights at half or more (Strength): the caster
      // belt still carries none of it, which is what made it an offender.
      expect(
        carriesRoleStat(role, offender, ['sta']),
        'the offender still carries no tank offense stat',
      ).toBe(false);
      expect(
        roleItemScore(role, waist),
        `${cls}/${roleId}: spiritweld_girdle out-scores the worn waist ${waist.id} again`,
      ).toBeGreaterThan(roleItemScore(role, offender));
    },
  );

  it.each(TANK_ROLES)(
    '%s/%s wears no armour piece carrying none of its role stats',
    (cls, roleId) => {
      const role = roleOf(cls, roleId);
      const kit = bisKitForRole(cls, role);
      let armourPieces = 0;
      for (const [slot, id] of Object.entries(kit)) {
        const def = ITEMS[id as string];
        if (def.kind !== 'armor') continue;
        armourPieces += 1;
        expect(
          carriesRoleStat(role, def),
          `${cls}/${roleId} ${slot}=${id} is a dead-stat pick`,
        ).toBe(true);
      }
      // Vacuity floor: the eight armour slots plus the shield and both rings.
      expect(armourPieces).toBeGreaterThanOrEqual(10);
    },
  );

  it('a tank role scores the role-stat belt above a dead-stat belt at equal armour and ratings', () => {
    // The synthetic shape of the recorded pick, with the armour and rating
    // terms held equal so only the identity stats decide: the role's own
    // stats must be worth more than nothing to a tank.
    const role = roleOf('warrior', 'prot');
    const belt = (id: string, stats: NonNullable<ItemDef['stats']>): ItemDef =>
      ({
        id,
        name: id,
        kind: 'armor',
        slot: 'waist',
        quality: 'epic',
        stats,
        critRating: 20,
        hasteRating: 20,
      }) as ItemDef;
    const roleBelt = belt('synthetic_role_belt', { armor: 224, str: 9, sta: 6 });
    const deadBelt = belt('synthetic_dead_belt', { armor: 224, int: 9, spi: 6 });
    expect(roleItemScore(role, roleBelt)).toBeGreaterThan(roleItemScore(role, deadBelt));
    // And the dead belt's armour is still worth SOMETHING to a tank (armour
    // is the tank identity stat): the discount factor never zeroes it.
    expect(roleItemScore(role, deadBelt)).toBeGreaterThan(0);
  });
});

describe('bestBySlot tie policy: first encountered wins (Phase 18 pin)', () => {
  // The per-slot argmax keeps the INCUMBENT on an equal score (strict
  // greater-than), so among equal-scored candidates the first one the ITEMS
  // walk reaches wins; the ring, weapon, and shield lists share the policy
  // through a stable sort. dev_kit's twin (src/sim/dev/bis_gear.ts,
  // bestKitBag) breaks ties by ascending id instead. JUDGED at this pin
  // (2026-08-31, the merged catalog): unifying is NOT behavior-neutral. The
  // live catalog holds 37 real equal-score ties across the 16 role kits and
  // 35 of them diverge between the two policies, every one a WORN tier-set
  // piece (warrior arms/fury slagbreaker vs emberfury, hunter packlord vs
  // coldsight, rogue cinderfang vs ashveil, priest holy emberscreed vs
  // benison_dawnweave, mage pyroclast vs frostquench, warlock hexthread vs
  // gravebrand), so an id sort would swap SEVEN role kits onto a different
  // set with different set bonuses the scorer never prices. First-wins is
  // therefore pinned as the contract; a deliberate unification re-derives
  // those kits and this pin together.
  it('outscores replaces the incumbent only on a strictly higher score', () => {
    const incumbent = { id: 'first_seen', score: 10 };
    expect(outscores({ id: 'later_equal', score: 10 }, incumbent)).toBe(false);
    expect(outscores({ id: 'later_lower', score: 9.999 }, incumbent)).toBe(false);
    expect(outscores({ id: 'later_higher', score: 10.001 }, incumbent)).toBe(true);
    // An empty slot takes any candidate, whatever its score.
    expect(outscores({ id: 'first', score: 0 }, undefined)).toBe(true);
    expect(outscores({ id: 'first', score: -1 }, undefined)).toBe(true);
  });

  it('a live tie is real and resolves to the first id the catalog walk reaches', () => {
    // The warrior arms chest: two tier-set chests score identically under the
    // arms weights. Premise checks (the tie exists, both are eligible) keep
    // this from going vacuous when the catalog moves; the winner is the one
    // ITEMS enumerates first, never the id sort's.
    const role = roleOf('warrior', 'arms');
    const [first, second] = ['slagbreaker_chest', 'emberfury_chest'];
    expect(roleItemScore(role, ITEMS[first])).toBeCloseTo(roleItemScore(role, ITEMS[second]), 9);
    const order = Object.keys(ITEMS);
    expect(order.indexOf(first)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(first)).toBeLessThan(order.indexOf(second));
    // The id sort would pick the other one: the divergence this pin records.
    expect([first, second].sort()[0]).toBe(second);
    expect(bisKitForRole('warrior', role).chest).toBe(first);
  });
});

describe('fillHands: a worn offhand rides beside a two-hander (Phase 18, sim displacement law)', () => {
  // src/sim/equipment_rules.ts displacedSlotForEquip lets an offhand with
  // occupiesHand false (the quiver class) coexist with a two-hand mainhand in
  // either equip order; before this arm fillHands hard-coded the pre-quiver
  // rule and left the offhand empty beside every two-hander. No live kit
  // reaches the pair today (the hunter's best weapon is a one-hander and no
  // other class has a worn offhand), so the arm is synthetic through the
  // HandLegalityReads seam, the phase 09 idiom below.
  const isFlagged = (id: string) => id.startsWith('mw_');
  const scoreOf = (scores: Record<string, number>) => (id: string) => scores[id] ?? 0;
  const ROLE: BoostRole = { id: 'test', weights: {}, melee: true };
  const wornQuiver: HandLegalityReads = {
    canEquipInSlot: () => true,
    canDualWieldSpecless: () => false,
    occupiesHand: (id) => id !== 'plain_quiver',
  };

  it('a demoted flagged two-hander refills as a two-hander AND keeps the worn quiver', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'mw_greatbow',
    };
    enforceMasterwroughtCap(
      kit,
      new Map([['offhand', { id: 'plain_quiver', score: 20 }]]),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_greatbow: 50 }),
      isFlagged,
      {
        cls: 'hunter',
        role: ROLE,
        weapons: [
          { id: 'mw_greatbow', score: 50, twoHand: true },
          { id: 'plain_longbow', score: 40, twoHand: true },
          { id: 'plain_kris', score: 30, twoHand: false },
        ],
        shields: [],
        held: { id: 'plain_quiver', score: 20 },
        reads: wornQuiver,
      },
    );
    // The pre-quiver rule emptied the offhand here; sim law says the quiver
    // hangs on the back and displaces nothing.
    expect(kit.mainhand).toBe('plain_longbow');
    expect(kit.offhand).toBe('plain_quiver');
  });

  it('a HELD offhand still never rides beside a two-hander (the rule that stays)', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'mw_greatbow',
    };
    enforceMasterwroughtCap(
      kit,
      new Map([['offhand', { id: 'plain_orb', score: 20 }]]),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_greatbow: 50 }),
      isFlagged,
      {
        cls: 'hunter',
        role: ROLE,
        weapons: [
          { id: 'mw_greatbow', score: 50, twoHand: true },
          { id: 'plain_longbow', score: 40, twoHand: true },
        ],
        shields: [],
        held: { id: 'plain_orb', score: 20 },
        reads: wornQuiver,
      },
    );
    expect(kit.mainhand).toBe('plain_longbow');
    expect(kit.offhand).toBeUndefined();
  });

  it('the real reads answer the sim rule: a quiver is worn, an orb and a shield are held', () => {
    // The seam's production binding is equipment_rules occupiesHand over ITEMS;
    // pin the two answers the arm above depends on against real defs.
    expect(occupiesHand(ITEMS.heroic_direfang_quiver)).toBe(false);
    expect(occupiesHand(ITEMS.heroic_wraithfire_orb)).toBe(true);
    expect(occupiesHand(ITEMS.varkhul_emberward)).toBe(true);
  });
});

describe('fillHands: a caster weighs a two-hander against a one-hander plus its offhand', () => {
  // The healer staff's Crit (the Crucible healer Crit amendment) lifted it
  // over the best one-hander on its own, and the greedy top-weapon pick then
  // stripped the holy kits' orb and shield. Casters now compare the two
  // loadouts; melee roles keep the top weapon (a shield's armor must never
  // talk a two-hand melee spec into sword and board). Synthetic through the
  // HandLegalityReads seam, the phase 09 idiom below.
  const isFlagged = (id: string) => id.startsWith('mw_');
  const scoreOf = (scores: Record<string, number>) => (id: string) => scores[id] ?? 0;
  const reads: HandLegalityReads = {
    canEquipInSlot: () => true,
    canDualWieldSpecless: () => false,
    occupiesHand: () => true,
  };
  const refill = (melee: boolean): Partial<Record<EquipSlot, string>> => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'mw_greatstaff',
    };
    enforceMasterwroughtCap(
      kit,
      new Map([['offhand', { id: 'plain_orb', score: 20 }]]),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_greatstaff: 60 }),
      isFlagged,
      {
        cls: 'priest',
        role: { id: 'test', weights: {}, melee },
        weapons: [
          { id: 'mw_greatstaff', score: 60, twoHand: true },
          { id: 'plain_staff', score: 50, twoHand: true },
          { id: 'plain_mace', score: 40, twoHand: false },
        ],
        shields: [],
        held: { id: 'plain_orb', score: 20 },
        reads,
      },
    );
    return kit;
  };

  it('a caster takes the one-hander and orb when the pair outscores the two-hander', () => {
    const kit = refill(false);
    expect(kit.mainhand).toBe('plain_mace');
    expect(kit.offhand).toBe('plain_orb');
  });

  it('a melee role keeps the top two-hander on the same numbers', () => {
    const kit = refill(true);
    expect(kit.mainhand).toBe('plain_staff');
    expect(kit.offhand).toBeUndefined();
  });

  it('the live holy kits keep their one-hander and offhand beside the healer staff', () => {
    const priest = bisKitForRole('priest', roleOf('priest', 'holy'));
    expect(priest.mainhand).toBe('heroic_deathless_heartwood');
    expect(priest.offhand).toBe('orb_of_the_last_spring');
    const paladin = bisKitForRole('paladin', roleOf('paladin', 'holy'));
    expect(paladin.mainhand).toBe('heroic_deathless_heartwood');
    expect(paladin.offhand).toBe('ember_wardens_barrier');
    // The staff now outscores the one-hander alone (its Crit is scored), which
    // is exactly the case the loadout comparison exists for.
    const role = roleOf('priest', 'holy');
    expect(roleItemScore(role, ITEMS.staff_of_the_last_spring)).toBeGreaterThan(
      roleItemScore(role, ITEMS.heroic_deathless_heartwood),
    );
  });
});

describe('Masterwrought cap: hand demotion routes through fillHands (phase 09)', () => {
  // Phase 09 ships flagged hands (Ridgebreaker, Duskforged Warblade and
  // Bulwark, the two held offhands), but none is an argmax pick for any role
  // (roleItemScore ignores hitRating), so real kits cannot exercise the
  // demotion arms; every arm here drives enforceMasterwroughtCap with
  // synthetic defs through the injectable isFlagged and legality-reads seams
  // (the phase 08 synthetic block above is the idiom). Winners are derived
  // from the layout rules, never read back from the function; each pin's
  // comment names the wrong pick a regression would produce.
  const isFlagged = (id: string) => id.startsWith('mw_');
  const scoreOf = (scores: Record<string, number>) => (id: string) => scores[id] ?? 0;
  // Every synthetic held offhand below is an orb: it OCCUPIES a hand, so the
  // two-hand exclusion binds it exactly as before the worn-offhand read landed
  // (the quiver arm further down is the one that answers false).
  const anyLegal: HandLegalityReads = {
    canEquipInSlot: () => true,
    canDualWieldSpecless: () => true,
    occupiesHand: () => true,
  };
  const noDualWield: HandLegalityReads = {
    canEquipInSlot: () => true,
    canDualWieldSpecless: () => false,
    occupiesHand: () => true,
  };
  const ROLE: BoostRole = { id: 'test', weights: {}, melee: true };

  it('a demoted flagged mainhand refills with the best unflagged weapon, never empty', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'mw_sword',
    };
    enforceMasterwroughtCap(
      kit,
      new Map(),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_sword: 10 }),
      isFlagged,
      {
        cls: 'warrior',
        role: ROLE,
        weapons: [
          { id: 'mw_sword', score: 10, twoHand: false },
          { id: 'plain_axe', score: 8, twoHand: false },
          { id: 'plain_club', score: 5, twoHand: false },
        ],
        shields: [],
        held: undefined,
        reads: noDualWield,
      },
    );
    // Kept: chest (100) and waist (90); the sword (10) demotes. The pre-fix
    // code deleted the slot outright (weapons have no slot-map fallback),
    // and a refill blind to the score order would hold plain_club.
    expect(kit.mainhand).toBe('plain_axe');
    expect(kit.offhand).toBeUndefined();
    expect(kit.chest).toBe('mw_chest');
    expect(kit.waist).toBe('mw_waist');
  });

  it('a demoted flagged two-hander refills as a two-hander with the offhand kept empty', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'mw_greatsword',
    };
    enforceMasterwroughtCap(
      kit,
      new Map([['offhand', { id: 'plain_orb', score: 20 }]]),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_greatsword: 50 }),
      isFlagged,
      {
        cls: 'warrior',
        role: ROLE,
        weapons: [
          { id: 'mw_greatsword', score: 50, twoHand: true },
          { id: 'plain_greataxe', score: 40, twoHand: true },
          { id: 'plain_sword', score: 30, twoHand: false },
        ],
        shields: [],
        held: { id: 'plain_orb', score: 20 },
        reads: anyLegal,
      },
    );
    // The refill lands on the next-best weapon, an unflagged two-hander;
    // because it occupies both hands, neither the held orb nor the one-hand
    // sword may ride into the offhand. A per-slot refill that ignored the
    // two-hand exclusion would put the orb there and the equip path would
    // displace one of the two picks.
    expect(kit.mainhand).toBe('plain_greataxe');
    expect(kit.offhand).toBeUndefined();
  });

  it('a demoted flagged dual-wield offhand refills with a distinct, spec-legal weapon', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'plain_fang',
      offhand: 'mw_shiv',
    };
    enforceMasterwroughtCap(
      kit,
      new Map([['offhand', { id: 'plain_orb', score: 1 }]]),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_shiv: 50 }),
      isFlagged,
      {
        cls: 'rogue',
        role: { ...ROLE, hands: 'dualWield' },
        weapons: [
          { id: 'plain_fang', score: 60, twoHand: false },
          { id: 'mw_shiv', score: 50, twoHand: false },
          { id: 'plain_polearm', score: 45, twoHand: false },
          { id: 'plain_kris', score: 40, twoHand: false },
        ],
        shields: [],
        held: undefined,
        reads: {
          canEquipInSlot: (_cls, id, slot) => !(slot === 'offhand' && id === 'plain_polearm'),
          canDualWieldSpecless: () => true,
          occupiesHand: () => true,
        },
      },
    );
    // The mainhand keeps its unflagged pick; the offhand refill must skip
    // the mainhand weapon (distinctness), the offhand-illegal polearm (spec
    // legality), and must not come from the slot map (the orb): plain_kris.
    expect(kit.mainhand).toBe('plain_fang');
    expect(kit.offhand).toBe('plain_kris');
  });

  it('a demoted flagged shield refills with a legal shield under the shield layout', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'plain_hammer',
      offhand: 'mw_bulwark',
    };
    enforceMasterwroughtCap(
      kit,
      new Map(),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_bulwark: 50 }),
      isFlagged,
      {
        cls: 'warrior',
        role: { ...ROLE, hands: 'shield' },
        weapons: [
          { id: 'plain_greatmaul', score: 70, twoHand: true },
          { id: 'plain_hammer', score: 60, twoHand: false },
        ],
        shields: [
          { id: 'mw_bulwark', score: 50 },
          { id: 'mw_aegis', score: 45 },
          { id: 'plain_kite', score: 40 },
        ],
        held: undefined,
        reads: anyLegal,
      },
    );
    // Shield layout holds through the refill: the mainhand stays the best
    // ONE-hander (a default-layout relapse grabs the higher-scored two-hand
    // maul and drops the shield), and the shield refill skips the never-worn
    // flagged mw_aegis for the best unflagged shield. The pre-fix slot-map
    // arm has no entry here and would have emptied the slot.
    expect(kit.mainhand).toBe('plain_hammer');
    expect(kit.offhand).toBe('plain_kite');
  });

  it('a demoted flagged held offhand refills legally through the layout', () => {
    const hands = {
      cls: 'priest' as PlayerClass,
      role: ROLE,
      weapons: [
        { id: 'plain_mace', score: 60, twoHand: false },
        { id: 'plain_kris', score: 40, twoHand: false },
      ],
      shields: [],
      held: { id: 'mw_orb', score: 50 },
    };
    const bySlot = new Map([['offhand', { id: 'plain_tome', score: 30 }]]);
    const scores = scoreOf({ mw_chest: 100, mw_waist: 90, mw_orb: 50 });
    // With dual wield available the refill re-enters the held-versus-second
    // comparison: the 40-point second weapon beats the 30-point unflagged
    // held substitute. The pre-fix slot-map arm could only ever hand back
    // the tome, without re-checking the layout at all.
    const kitDw: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'plain_mace',
      offhand: 'mw_orb',
    };
    enforceMasterwroughtCap(kitDw, bySlot, [], scores, isFlagged, { ...hands, reads: anyLegal });
    expect(kitDw.mainhand).toBe('plain_mace');
    expect(kitDw.offhand).toBe('plain_kris');
    // Without dual wield the refill is the best unflagged held item: never
    // the demoted orb, and never an emptied slot.
    const kitHeld: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'plain_mace',
      offhand: 'mw_orb',
    };
    enforceMasterwroughtCap(kitHeld, bySlot, [], scores, isFlagged, {
      ...hands,
      reads: noDualWield,
    });
    expect(kitHeld.mainhand).toBe('plain_mace');
    expect(kitHeld.offhand).toBe('plain_tome');
  });

  it('the refill never picks a different over-cap flagged item', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      mainhand: 'mw_sword',
    };
    enforceMasterwroughtCap(
      kit,
      new Map(),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_sword: 10 }),
      isFlagged,
      {
        cls: 'warrior',
        role: ROLE,
        weapons: [
          { id: 'mw_sword', score: 10, twoHand: false },
          { id: 'mw_saber', score: 9, twoHand: false },
          { id: 'plain_mace', score: 8, twoHand: false },
        ],
        shields: [],
        held: undefined,
        reads: noDualWield,
      },
    );
    // mw_saber outscores the mace but was never worn, so it is not among the
    // KEPT picks: refilling with it would rebuild a third flagged pick. An
    // exclusion covering only the demoted id would pick it.
    expect(kit.mainhand).toBe('plain_mace');
    const flagged = Object.values(kit).filter((id) => id && isFlagged(id));
    expect(flagged).toHaveLength(MASTERWROUGHT_EQUIP_CAP);
  });

  it('a KEPT flagged hand pick stays through the refill re-run', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      mainhand: 'mw_fang',
      offhand: 'mw_shiv',
    };
    enforceMasterwroughtCap(
      kit,
      new Map(),
      [],
      scoreOf({ mw_chest: 100, mw_fang: 80, mw_shiv: 50 }),
      isFlagged,
      {
        cls: 'rogue',
        role: { ...ROLE, hands: 'dualWield' },
        weapons: [
          { id: 'mw_fang', score: 80, twoHand: false },
          { id: 'mw_shiv', score: 50, twoHand: false },
          { id: 'plain_kris', score: 40, twoHand: false },
        ],
        shields: [],
        held: undefined,
        reads: anyLegal,
      },
    );
    // Kept: chest (100) and fang (80); the shiv (50) demotes. The re-run
    // must re-select the kept flagged mainhand (kept ids stay candidates)
    // and refill only the demoted offhand with the unflagged kris; an
    // exclusion that also stripped kept ids would demote the fang too and
    // leave the kit under the cap it earned.
    expect(kit.mainhand).toBe('mw_fang');
    expect(kit.offhand).toBe('plain_kris');
  });

  it('without hand sources a demoted hand slot empties rather than refilling unchecked', () => {
    const kit: Partial<Record<EquipSlot, string>> = {
      chest: 'mw_chest',
      waist: 'mw_waist',
      offhand: 'mw_orb',
    };
    enforceMasterwroughtCap(
      kit,
      new Map([['offhand', { id: 'plain_tome', score: 30 }]]),
      [],
      scoreOf({ mw_chest: 100, mw_waist: 90, mw_orb: 10 }),
      isFlagged,
    );
    // The pre-fix arm refilled a demoted offhand from the slot map with no
    // layout re-check; hand demotion now refills only through fillHands, so
    // with no sources the slot empties instead.
    expect(kit.offhand).toBeUndefined();
    expect(kit.chest).toBe('mw_chest');
    expect(kit.waist).toBe('mw_waist');
  });
});

describe('bisKitForRole wires the hand sources into the cap enforcer (phase 09 wiring pin)', () => {
  it('a real kit with a demoted flagged top weapon still gets legal, filled hands', () => {
    // The synthetic describe above drives enforceMasterwroughtCap directly,
    // so nothing there would notice the CALL SITE dropping the hands bag:
    // without it a flagged hand demotion deletes the slot and never refills
    // (enforceMasterwroughtCap returns early on a missing hands argument),
    // leaving a boosted character weaponless. This arm goes through
    // bisKitForRole itself over the live ITEMS table: a synthetic flagged
    // weapon out-scores every real one for warrior prot, two synthetic
    // flagged armor pieces out-score IT to become the kept pair, and the
    // demoted weapon must refill through fillHands into a legal
    // one-hander-plus-shield layout rather than empty hands.
    const SYNTH: ItemDef[] = [
      {
        id: 'test_pbe_mw_axe',
        name: 'Test test_pbe_mw_axe',
        kind: 'weapon',
        slot: 'mainhand',
        quality: 'epic',
        masterwrought: true,
        requiredClass: ['warrior'],
        weapon: { min: 60, max: 80, speed: 2 },
        stats: { sta: 200 },
        sellValue: 1,
      } as ItemDef,
      {
        id: 'test_pbe_mw_chest',
        name: 'Test test_pbe_mw_chest',
        kind: 'armor',
        armorType: 'mail',
        slot: 'chest',
        quality: 'epic',
        masterwrought: true,
        stats: { sta: 900 },
        sellValue: 1,
      } as ItemDef,
      {
        id: 'test_pbe_mw_waist',
        name: 'Test test_pbe_mw_waist',
        kind: 'armor',
        armorType: 'mail',
        slot: 'waist',
        quality: 'epic',
        masterwrought: true,
        stats: { sta: 800 },
        sellValue: 1,
      } as ItemDef,
    ];
    for (const def of SYNTH) ITEMS[def.id] = def;
    try {
      const role = CLASS_ROLES.warrior.find((r) => r.id === 'prot') as BoostRole;
      expect(role, 'warrior prot role exists').toBeTruthy();
      // Premise check, not an assumption: the flagged weapon really is the
      // top prot pick, so its demotion is what the cap arm must repair.
      const axeScore = roleItemScore(role, ITEMS.test_pbe_mw_axe);
      for (const item of Object.values(ITEMS)) {
        if (item.kind !== 'weapon' || item.id === 'test_pbe_mw_axe') continue;
        if (!canEquipItem('warrior', item)) continue;
        expect(roleItemScore(role, item), `${item.id} outscores the synthetic axe`).toBeLessThan(
          axeScore,
        );
      }
      const kit = bisKitForRole('warrior', role);
      const flagged = Object.values(kit).filter((id) => id && ITEMS[id]?.masterwrought);
      expect(flagged.length).toBeLessThanOrEqual(MASTERWROUGHT_EQUIP_CAP);
      expect(kit.chest).toBe('test_pbe_mw_chest');
      expect(kit.waist).toBe('test_pbe_mw_waist');
      // The hands must be FILLED (the missing-hands early return leaves the
      // demoted mainhand deleted) and legal under the shield layout: an
      // unflagged one-hander plus an unflagged shield.
      const mainhand = ITEMS[kit.mainhand as string];
      expect(mainhand, 'mainhand filled').toBeTruthy();
      expect(mainhand.masterwrought).toBeFalsy();
      expect(mainhand.kind === 'weapon' && mainhand.hand !== 'twohand').toBe(true);
      expect(canEquipItemInSlot('warrior', mainhand, 'mainhand', role.id)).toBe(true);
      const offhand = ITEMS[kit.offhand as string];
      expect(offhand, 'offhand filled').toBeTruthy();
      expect(isShieldItem(offhand)).toBe(true);
      expect(offhand.masterwrought).toBeFalsy();
    } finally {
      for (const def of SYNTH) delete ITEMS[def.id];
    }
  });
});
