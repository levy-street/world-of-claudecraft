// Treasure maps and vaults (src/sim/treasure_vault.ts) against a real Sim:
// reading a map marks a site and keeps the item, digging on the X spends it
// and opens a private vault portal, the vault scales to the head count, the
// boss pays every entrant the rarity's table, and a read map can be raised a
// rarity for faction currency.
import { describe, expect, it, vi } from 'vitest';
import { FACTION_VENDOR_GATES } from '../src/sim/content/faction_vendors';
import {
  CARTOGRAPHERS_INK_CURRENCY_COST,
  CARTOGRAPHERS_INK_ITEM_ID,
  TREASURE_MAP_ITEM_IDS,
  TREASURE_MAP_UPGRADE_INKS,
  TREASURE_SITES_BY_ID,
  VAULT_MATERIAL_POOL,
  VAULT_PAYOUTS,
  vaultDamageFactor,
  vaultHealthFactor,
} from '../src/sim/content/treasure_maps';
import { ITEMS, isRiftPos } from '../src/sim/data';
import { isEligibleLootQualityItem } from '../src/sim/loot_quality';
import {
  clearHoardRewardChest,
  confirmHoardRewardChest,
  openHoardRewardChest,
} from '../src/sim/rift/hoard_reward_chest';
import { RIFT_RANK_BASE_LEVEL, riftRankTuningFor } from '../src/sim/rift/ranks';
import { riftFloorCount } from '../src/sim/rift/rift_gen';
import { leaveRift } from '../src/sim/rift/runs';
import { vaultSeedOpen, vaultSeedTier, vaultSeedZone } from '../src/sim/rift/vault_seed';
import { Sim } from '../src/sim/sim';
import {
  confirmVaultAttemptDurable,
  finishVaultAttempt,
  vaultScaledTuning,
} from '../src/sim/treasure_vault';
import type { SimEvent } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';

function makeSim(seed = 4242): Sim {
  const sim = new Sim({ seed, playerClass: 'warrior', autoEquip: false, devCommands: true });
  sim.chat('/dev level 20', sim.player.id);
  sim.drainEvents();
  return sim;
}

const metaOf = (sim: Sim) => sim.players.get(sim.playerId)!;

function ofType<T extends SimEvent['type']>(evs: readonly SimEvent[], type: T) {
  return evs.filter((ev): ev is Extract<SimEvent, { type: T }> => ev.type === type);
}

function placeAt(sim: Sim, x: number, z: number): void {
  sim.player.pos = { x, y: terrainHeight(x, z, sim.cfg.seed), z };
}

function readAndDig(sim: Sim, rarity: 'common' | 'rare' | 'epic' | 'legendary') {
  const itemId = TREASURE_MAP_ITEM_IDS[rarity];
  sim.addItem(itemId, 1);
  sim.useItem(itemId);
  const map = metaOf(sim).treasureMap!;
  const site = TREASURE_SITES_BY_ID[map.siteId];
  placeAt(sim, site.x + 2, site.z - 2);
  sim.drainEvents();
  sim.useItem(itemId);
  return { map, site, evs: sim.drainEvents() };
}

describe('reading a treasure map', () => {
  it('marks a site, fixes a short vault seed, keeps the item and tells the client', () => {
    const sim = makeSim();
    const meta = metaOf(sim);
    sim.addItem(TREASURE_MAP_ITEM_IDS.rare, 1);
    sim.drainEvents();
    const rev = meta.wireRev;
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    const evs = sim.drainEvents();
    expect(meta.treasureMap?.rarity).toBe('rare');
    expect(TREASURE_SITES_BY_ID[meta.treasureMap!.siteId]).toBeDefined();
    // One room with the boss at the end, sized by the rarity (tier 1 = rare).
    expect(riftFloorCount(meta.treasureMap!.seed, RIFT_RANK_BASE_LEVEL.B)).toBe(1);
    expect(vaultSeedTier(meta.treasureMap!.seed)).toBe(1);
    expect(vaultSeedOpen(meta.treasureMap!.seed)).toBe(false);
    expect(vaultSeedZone(meta.treasureMap!.seed)).toBe(
      TREASURE_SITES_BY_ID[meta.treasureMap!.siteId].zoneId,
    );
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.rare)).toBe(1);
    expect(meta.wireRev).toBeGreaterThan(rev);
    expect(sim.treasureMap).toEqual(meta.treasureMap);
    expect(ofType(evs, 'treasureMapRead')[0]).toMatchObject({ rarity: 'rare', fresh: true });
  });

  it('off the X a second use re-shows the map; another rarity is followed instead', () => {
    const sim = makeSim();
    sim.addItem(TREASURE_MAP_ITEM_IDS.common, 1);
    sim.addItem(TREASURE_MAP_ITEM_IDS.epic, 1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.common);
    sim.drainEvents();
    sim.useItem(TREASURE_MAP_ITEM_IDS.common);
    let evs = sim.drainEvents();
    expect(ofType(evs, 'treasureMapRead')[0]).toMatchObject({ rarity: 'common', fresh: false });
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.epic);
    evs = sim.drainEvents();
    expect(ofType(evs, 'error')).toEqual([]);
    expect(ofType(evs, 'treasureMapRead')[0]).toMatchObject({
      rarity: 'epic',
      fresh: true,
      switched: true,
    });
    expect(metaOf(sim).treasureMap?.rarity).toBe('epic');
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(1);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.epic)).toBe(1);
  });
});

describe('digging on the X', () => {
  it('keeps an online vault sealed until the consumed map is durably saved', () => {
    const sim = new Sim({
      seed: 4242,
      playerClass: 'warrior',
      autoEquip: false,
      devCommands: true,
    });
    sim.cfg.vaultOpenNeedsSave = true;
    sim.chat('/dev level 20', sim.player.id);
    sim.meta(sim.playerId)!.characterId = 8101;
    const { map } = readAndDig(sim, 'rare');
    const portal = [...sim.entities.values()].find((e) => e.vaultAttemptId === '8101:1');
    if (!portal) throw new Error('pending portal missing');
    expect(portal.vaultOpenPending).toBe(true);
    sim.enterRift(map.seed, portal.riftBaseLevel!, sim.playerId, undefined, portal);
    expect(sim.riftInstances.some((inst) => inst.partyKey !== null)).toBe(false);
    expect(confirmVaultAttemptDurable(sim.ctx, sim.playerId, '8101:1')).toBe(true);
    expect(portal.vaultOpenPending).toBe(false);
    sim.enterRift(map.seed, portal.riftBaseLevel!, sim.playerId, undefined, portal);
    expect(sim.riftInstances.some((inst) => inst.partyKey !== null)).toBe(true);
  });

  it('spends the map and opens a private vault portal at the rarity rank', () => {
    const sim = makeSim();
    const { map, evs } = readAndDig(sim, 'epic');
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.epic)).toBe(0);
    expect(metaOf(sim).treasureMap).toBeNull();
    expect(ofType(evs, 'treasureVaultOpened')[0]).toMatchObject({ rarity: 'epic' });
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerPid !== undefined)!;
    // Its own template: a dug-open way down, never a rift tear.
    expect(portal.templateId).toBe('hoard_entrance');
    expect(portal.vaultOwnerPid).toBe(sim.playerId);
    expect(portal.vaultRarity).toBe('epic');
    expect(portal.riftTier).toBe('A');
    expect(portal.riftSeed).toBe(map.seed);
    expect(portal.riftBaseLevel).toBe(RIFT_RANK_BASE_LEVEL.A);
    expect(portal.riftEventId).toBeUndefined();
    expect(ofType(evs, 'spellfxAt')).toContainEqual({
      type: 'spellfxAt',
      x: portal.pos.x,
      z: portal.pos.z,
      school: 'physical',
      fx: 'hoardDig',
      sfxKey: 'hoard_entrance_open',
    });
  });

  it('an unentered portal closes after its lifetime', () => {
    const sim = makeSim();
    readAndDig(sim, 'common');
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerPid !== undefined)!;
    portal.vaultExpiresAt = sim.ctx.lockoutNowMs() + 1000;
    // Step clear of the walk-in trigger so nobody enters.
    placeAt(sim, sim.player.pos.x + 60, sim.player.pos.z);
    for (let i = 0; i < 80; i++) sim.tick();
    expect(sim.entities.has(portal.id)).toBe(false);
  });

  it('opens the same paid-for attempt again at its site after the portal expires', () => {
    const sim = makeSim();
    const { map, site } = readAndDig(sim, 'common');
    const portal = [...sim.entities.values()].find((e) => e.vaultAttemptId === '0:1')!;
    portal.vaultExpiresAt = sim.ctx.lockoutNowMs() + 1000;
    placeAt(sim, site.x + 60, site.z);
    for (let i = 0; i < 80; i++) sim.tick();
    expect(sim.entities.has(portal.id)).toBe(false);
    placeAt(sim, site.x + 2, site.z - 2);
    for (let i = 0; i < 25; i++) sim.tick();
    const retry = [...sim.entities.values()].find((e) => e.vaultAttemptId === '0:1');
    expect(retry?.id).not.toBe(portal.id);
    expect(retry?.riftSeed).toBe(map.seed);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(0);
  });

  it('reopens an unloaded room without consuming another map or extending the deadline', () => {
    const sim = makeSim();
    metaOf(sim).characterId = 8102;
    const { map, site } = readAndDig(sim, 'common');
    const portal = [...sim.entities.values()].find((e) => e.vaultAttemptId === '8102:1');
    if (!portal) throw new Error('vault portal missing');
    sim.enterRift(map.seed, portal.riftBaseLevel!, sim.playerId, undefined, portal);
    const first = sim.riftInstances.find((run) => run.vault?.attemptId === '8102:1');
    if (!first) throw new Error('active vault missing');
    leaveRift(sim.ctx, sim.playerId);
    first.emptyFor = 179;
    placeAt(sim, site.x + 60, site.z);
    for (let i = 0; i < 80; i++) sim.tick();
    expect(first.partyKey).toBeNull();
    expect(sim.entities.has(portal.id)).toBe(true);
    expect(metaOf(sim).vaultAttempt?.id).toBe('8102:1');
    placeAt(sim, site.x + 2, site.z - 2);
    for (let i = 0; i < 25; i++) sim.tick();
    const retry = [...sim.entities.values()].find((e) => e.vaultAttemptId === '8102:1');
    expect(retry?.id).toBe(portal.id);
    expect(retry?.riftSeed).toBe(map.seed);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(0);
    sim.enterRift(map.seed, retry!.riftBaseLevel!, sim.playerId, undefined, retry);
    expect(
      sim.riftInstances.some((run) => run.partyKey !== null && run.vault?.attemptId === '8102:1'),
    ).toBe(true);
  });
});

describe('the vault run', () => {
  function enterVault(sim: Sim) {
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerPid !== undefined)!;
    sim.enterRift(
      portal.riftSeed!,
      portal.riftBaseLevel!,
      sim.playerId,
      undefined,
      portal as never,
    );
    return sim.riftInstances.find((i) => i.partyKey !== null)!;
  }

  it('lets the owner read the next map after the cleared vault loot deadline', () => {
    const sim = makeSim();
    let now = 1000;
    sim.ctx.lockoutNowMs = () => now;
    readAndDig(sim, 'common');
    const inst = enterVault(sim);
    sim.addItem(TREASURE_MAP_ITEM_IDS.rare, 1);
    sim.drainEvents();
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    expect(ofType(sim.drainEvents(), 'error').map((event) => event.text)).toEqual([
      'Your last buried hoard is still open. Clear it, or wait 6 hours for it to close, before following another map.',
    ]);

    for (const id of inst.mobIds) {
      const mob = sim.entities.get(id);
      if (mob) {
        mob.hp = 0;
        mob.dead = true;
      }
    }
    for (let i = 0; i < 45; i++) {
      sim.player.hp = sim.player.maxHp;
      sim.tick();
    }
    expect(inst.outcome).toBe('won');
    expect(metaOf(sim).vaultAttempt?.bossKilledAtMs).toBe(1000);
    expect(metaOf(sim).vaultAttempt?.expiresAtMs).toBe(901000);
    // The rest counts down, and its last second still reads as a whole minute.
    sim.drainEvents();
    for (const [at, wait] of [
      [180_000, '13 minutes'],
      [900_999, '1 minute'],
    ] as const) {
      now = at;
      sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
      expect(ofType(sim.drainEvents(), 'error').map((event) => event.text)).toEqual([
        `You need to rest for ${wait} before going on another treasure hunt.`,
      ]);
    }
    now = 901000;
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    expect(ofType(sim.drainEvents(), 'treasureMapRead')).toEqual([
      expect.objectContaining({ rarity: 'rare', fresh: true }),
    ]);
  });

  it('keeps an online owner locked through commit until the cleared vault deadline', () => {
    const sim = makeSim();
    let now = 1000;
    sim.ctx.lockoutNowMs = () => now;
    sim.cfg.vaultRewardNeedsSave = true;
    metaOf(sim).characterId = 8123;
    readAndDig(sim, 'common');
    const inst = enterVault(sim);
    sim.addItem(TREASURE_MAP_ITEM_IDS.rare, 1);
    for (const id of inst.mobIds) {
      const mob = sim.entities.get(id);
      if (mob) {
        mob.hp = 0;
        mob.dead = true;
      }
    }
    for (let i = 0; i < 45; i++) {
      sim.player.hp = sim.player.maxHp;
      sim.tick();
    }
    expect(inst.outcome).toBe('won');
    expect(metaOf(sim).vaultAttempt?.id).toBe('8123:1');
    sim.drainEvents();
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    expect(ofType(sim.drainEvents(), 'error').map((event) => event.text)).toEqual([
      'You need to rest for 15 minutes before going on another treasure hunt.',
    ]);

    expect(finishVaultAttempt(sim.ctx, 8123, '8123:1')).toBe(sim.playerId);
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    expect(ofType(sim.drainEvents(), 'error').map((event) => event.text)).toEqual([
      'You need to rest for 15 minutes before going on another treasure hunt.',
    ]);
    now = 901000;
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    expect(ofType(sim.drainEvents(), 'treasureMapRead')).toEqual([
      expect.objectContaining({ rarity: 'rare', fresh: true }),
    ]);
  });

  it('keeps the owner eligible when a guest defeats the boss after the owner exits', () => {
    const sim = makeSim();
    const owner = sim.playerId;
    readAndDig(sim, 'common');
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerPid === owner)!;
    const guest = sim.addPlayer('warrior', 'Guest');
    sim.setPlayerLevel(20, guest);
    const guestMeta = sim.meta(guest)!;
    guestMeta.vaultGuestCycle = guestMeta.worldQuestCycle;
    guestMeta.vaultGuestPayouts = 3;
    sim.partyInvite(guest, owner);
    sim.partyAccept(guest);
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, owner, undefined, portal);
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, guest, undefined, portal);
    const inst = sim.riftInstances.find((i) => i.partyKey !== null)!;
    const ownerMeta = sim.meta(owner)!;
    const copperBefore = ownerMeta.copper;
    const guestCopperBefore = guestMeta.copper;
    leaveRift(sim.ctx, owner);
    for (const id of inst.mobIds) {
      const mob = sim.entities.get(id);
      if (mob) {
        mob.hp = 0;
        mob.dead = true;
      }
    }
    for (let i = 0; i < 45; i++) sim.tick();
    expect(inst.outcome).toBe('won');
    expect(inst.vault?.chest?.eligible).toContain(owner);
    expect(inst.vault?.chest?.eligible).toContain(guest);
    clearHoardRewardChest(sim.ctx, inst);
    expect(ownerMeta.copper).toBeGreaterThan(copperBefore);
    expect(guestMeta.copper).toBeGreaterThan(guestCopperBefore);
    expect(guestMeta.vaultGuestPayouts).toBe(3);
  });

  it('freezes three rewards and seals the online chest when the owner disconnects', () => {
    const sim = makeSim();
    sim.cfg.vaultRewardNeedsSave = true;
    const owner = sim.playerId;
    sim.meta(owner)!.characterId = 701;
    readAndDig(sim, 'common');
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerCharacterId === 701)!;
    const guests = [
      sim.addPlayer('warrior', 'First', { characterId: 702 }),
      sim.addPlayer('mage', 'Second', { characterId: 703 }),
    ];
    for (const guest of guests) {
      sim.setPlayerLevel(20, guest);
      sim.partyInvite(guest, owner);
      sim.partyAccept(guest);
    }
    for (const [index, guest] of guests.entries()) {
      const meta = sim.meta(guest)!;
      meta.vaultGuestCycle = meta.worldQuestCycle;
      meta.vaultGuestPayouts = index + 3;
    }
    for (const pid of [owner, ...guests])
      sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, pid, undefined, portal);
    const inst = sim.riftInstances.find((i) => i.vault?.attemptId === '701:1')!;
    sim.removePlayer(owner);
    for (const id of inst.mobIds) {
      const mob = sim.entities.get(id);
      if (mob) {
        mob.hp = 0;
        mob.dead = true;
      }
    }
    const events: SimEvent[] = [];
    for (let i = 0; i < 45; i++) events.push(...sim.tick());
    const pending = ofType(events, 'treasureVaultOutcomePending');
    expect(pending).toHaveLength(1);
    expect(pending[0].claims.map((claim) => claim.characterId).sort()).toEqual([701, 702, 703]);
    expect(pending[0].claims.every((claim) => claim.items.length > 0)).toBe(true);
    expect(
      [...inst.vault!.entrantSnapshots!.values()].every((entrant) => !entrant.guestCapped),
    ).toBe(true);
    const chest = sim.entities.get(inst.vault!.chest!.entityId)!;
    expect(chest.lootable).toBe(false);
    expect(confirmHoardRewardChest(sim.ctx, '701:1')).toBe(true);
    expect(chest.lootable).toBe(true);
    const returningOwner = sim.addPlayer('warrior', 'OwnerReturned', { characterId: 701 });
    sim.setPlayerLevel(20, returningOwner);
    const before = sim.riftInstances.filter((run) => run.partyKey !== null).length;
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, returningOwner, undefined, portal);
    expect(sim.riftInstances.filter((run) => run.partyKey !== null)).toHaveLength(before);
    expect(inst.memberIds.has(returningOwner)).toBe(true);
    expect(inst.vault?.chest?.eligible).toContain(returningOwner);
    expect(inst.outcome).toBe('won');
    const afterClear = sim.addPlayer('warrior', 'AfterClear', { characterId: 704 });
    sim.setPlayerLevel(20, afterClear);
    sim.partyInvite(afterClear, returningOwner);
    sim.partyAccept(afterClear);
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, afterClear, undefined, portal);
    expect(inst.memberIds.has(afterClear)).toBe(false);
    expect(inst.vault?.chest?.eligible).not.toContain(afterClear);
  });

  it('pays the owner if they disconnect after a current party member enters', () => {
    const sim = makeSim();
    sim.cfg.vaultRewardNeedsSave = true;
    const owner = sim.playerId;
    sim.meta(owner)!.characterId = 711;
    const guest = sim.addPlayer('mage', 'Guest', { characterId: 712 });
    const late = sim.addPlayer('warrior', 'Late', { characterId: 713 });
    sim.setPlayerLevel(20, guest);
    sim.setPlayerLevel(20, late);
    sim.partyInvite(guest, owner);
    sim.partyAccept(guest);
    sim.partyInvite(late, owner);
    sim.partyAccept(late);
    readAndDig(sim, 'common');
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerCharacterId === 711)!;
    expect(portal.vaultInitialPartyCharacterIds).toEqual([711, 712, 713]);
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, guest, undefined, portal);
    sim.removePlayer(owner);
    const inst = sim.riftInstances.find((run) => run.vault?.attemptId === '711:1')!;
    expect(inst.memberIds.has(guest)).toBe(true);
    for (const id of inst.mobIds) {
      const mob = sim.entities.get(id);
      if (mob) {
        mob.hp = 0;
        mob.dead = true;
      }
    }
    const events: SimEvent[] = [];
    for (let i = 0; i < 45; i++) events.push(...sim.tick());
    const pending = ofType(events, 'treasureVaultOutcomePending');
    expect(pending).toHaveLength(1);
    expect(pending[0].claims.map((claim) => claim.characterId).sort()).toEqual([711, 712]);
    expect(confirmHoardRewardChest(sim.ctx, '711:1')).toBe(true);
    const before = sim.riftInstances.filter((run) => run.partyKey !== null).length;
    const returningOwner = sim.addPlayer('warrior', 'OwnerReturned', { characterId: 711 });
    sim.setPlayerLevel(20, returningOwner);
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, returningOwner, undefined, portal);
    expect(inst.memberIds.has(returningOwner)).toBe(true);
    expect(inst.vault?.chest?.eligible).toContain(returningOwner);
    expect(sim.entities.get(inst.vault!.chest!.entityId)?.lootable).toBe(true);
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, late, undefined, portal);
    expect(inst.memberIds.has(late)).toBe(false);
    expect(sim.riftInstances.filter((run) => run.partyKey !== null)).toHaveLength(before);
  });

  it('replaces a departed claimant when a five-person party rotates', () => {
    const sim = makeSim();
    sim.meta(sim.playerId)!.characterId = 801;
    const guests = [802, 803, 804, 805].map((characterId) => {
      const pid = sim.addPlayer('warrior', `Guest${characterId}`, { characterId });
      sim.setPlayerLevel(20, pid);
      sim.partyInvite(pid, sim.playerId);
      sim.partyAccept(pid);
      return pid;
    });
    readAndDig(sim, 'common');
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerCharacterId === 801)!;
    for (const pid of [sim.playerId, ...guests])
      sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, pid, undefined, portal);
    const inst = sim.riftInstances.find((run) => run.vault?.attemptId === '801:1')!;
    expect(inst.vault?.entrantSnapshots?.size).toBe(5);
    sim.partyKick(guests[0], sim.playerId);
    const replacement = sim.addPlayer('mage', 'Replacement', { characterId: 806 });
    sim.setPlayerLevel(20, replacement);
    sim.partyInvite(replacement, sim.playerId);
    sim.partyAccept(replacement);
    sim.drainEvents();
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, replacement, undefined, portal);
    expect(inst.memberIds.has(replacement)).toBe(true);
    expect(inst.memberIds.has(guests[0])).toBe(false);
    expect(inst.vault?.entrantSnapshots?.size).toBe(5);
    expect(
      ofType(sim.drainEvents(), 'error').some((event) => event.text.includes('five adventurers')),
    ).toBe(false);
  });

  it('flags the run, scales the mobs for a solo reader and pays the table on the boss kill', () => {
    const sim = makeSim();
    readAndDig(sim, 'common');
    const inst = enterVault(sim);
    expect(inst.vault).toEqual({
      rarity: 'common',
      attemptId: '0:1',
      expiresAtMs: 21_600_000,
      ownerPid: sim.playerId,
      headCount: 1,
      level: sim.player.level,
    });
    expect(inst.floorCount).toBe(1);
    // A straight fight: no puzzle pieces, gate or bonus cache on the floor.
    expect(inst.pylonIds).toEqual([]);
    expect(inst.boulderIds).toEqual([]);
    expect(inst.gateOpen).toBe(true);
    expect(inst.beaconId).not.toBeNull();
    if (inst.beaconId === null) throw new Error('missing Hoard return entrance id');
    const beaconId = inst.beaconId;
    expect(sim.entities.get(beaconId)?.templateId).toBe('hoard_entrance');
    expect(sim.entities.get(beaconId)?.vaultRarity).toBe('common');
    expect(inst.objectIds.some((id) => sim.entities.get(id)?.templateId === 'rift_beacon')).toBe(
      false,
    );
    expect(inst.objectIds.some((id) => sim.entities.get(id)?.templateId === 'rift_treasure')).toBe(
      false,
    );
    const base = riftRankTuningFor(inst.baseLevel);
    const scaled = vaultScaledTuning(base, inst.vault);
    expect(scaled.healthMultiplier).toBeCloseTo(
      base.healthMultiplier * vaultHealthFactor('common'),
    );
    expect(scaled.bossDamageMultiplier).toBeCloseTo(
      base.bossDamageMultiplier * vaultDamageFactor('common', 'boss'),
    );
    expect(vaultHealthFactor('rare')).toBeCloseTo(1);
    expect(vaultDamageFactor('rare', 'boss')).toBeCloseTo(0.7);
    expect(vaultScaledTuning(base, null)).toBe(base);

    // Walk the floors down to the boss, then drop it.
    for (let guard = 0; guard < 10 && inst.floorIndex < inst.floorCount - 1; guard++) {
      for (const id of inst.mobIds) {
        if (id === inst.bossId) continue;
        const e = sim.entities.get(id);
        if (e) {
          e.hp = 0;
          e.dead = true;
        }
      }
      // No puzzle is forced here: a vault floor opens on the kills alone.
      for (let i = 0; i < 21; i++) {
        sim.player.hp = sim.player.maxHp;
        sim.tick();
      }
      if (inst.descentId === null) break;
      sim.player.pos = { ...sim.entities.get(inst.descentId)!.pos };
      sim.player.hp = sim.player.maxHp;
      sim.tick();
    }
    const meta = metaOf(sim);
    const copperBefore = meta.copper;
    sim.drainEvents();
    for (const id of inst.mobIds) {
      const e = sim.entities.get(id);
      if (e) {
        e.hp = 0;
        e.dead = true;
      }
    }
    const evs: SimEvent[] = [];
    for (let i = 0; i < 45; i++) {
      sim.player.hp = sim.player.maxHp;
      evs.push(...sim.tick());
    }
    // The kill no longer pays by itself: it leaves a chest, and opening it pays.
    expect(ofType(evs, 'treasureVaultLooted')).toHaveLength(0);
    const chestId = inst.vault?.chest?.entityId;
    const chest = chestId === undefined ? undefined : sim.entities.get(chestId);
    if (!chest) throw new Error('missing hoard reward chest');
    sim.player.pos = { ...chest.pos, x: chest.pos.x + 1.5 };
    openHoardRewardChest(sim.ctx, chest.id, sim.player.id);
    evs.push(...sim.drainEvents());
    const looted = ofType(evs, 'treasureVaultLooted');
    expect(looted).toHaveLength(1);
    expect(looted[0].capped).toBe(false);
    expect(looted[0].rarity).toBe('common');
    expect(meta.copper).toBeGreaterThan(copperBefore);
    expect(VAULT_MATERIAL_POOL).toContain(looted[0].itemIds![0]);
    expect(sim.countItem(looted[0].itemIds![0])).toBeGreaterThanOrEqual(
      VAULT_PAYOUTS.common.materials,
    );
    expect(meta.clueCasketsOpened).toBe(1);
    expect(inst.rewarded).toBe(true);
    expect(inst.exitId).toBe(inst.beaconId);
    if (inst.exitId === null) throw new Error('missing completed Hoard exit id');
    expect(sim.entities.get(inst.exitId)?.templateId).toBe('hoard_entrance');
    expect([...sim.entities.values()].some((entity) => entity.templateId === 'rift_exit')).toBe(
      false,
    );
    expect(ofType(evs, 'log')).toContainEqual(
      expect.objectContaining({
        text: 'The hoard is yours. Return to the entrance to climb out.',
      }),
    );
    const entrance = sim.entities.get(beaconId);
    if (!entrance) throw new Error('missing Hoard return entrance');
    sim.player.pos = { ...entrance.pos };
    sim.player.prevPos = { ...entrance.pos };
    const exitEvents = sim.tick();
    expect(isRiftPos(sim.player.pos.x)).toBe(false);
    expect(ofType(exitEvents, 'log')).toContainEqual(
      expect.objectContaining({ text: 'You climb back out through the hoard entrance.' }),
    );
  });

  it('freezes the gear line permanent quality into the online pending claims', () => {
    // A legendary owner parcel always carries a gear piece (gearChance 1), so
    // under a forced enhanced roll (every rng.int(0, 9999) answers 9999) its
    // claim line must carry the tier 4 descriptor and the other lines none.
    const sim = makeSim();
    sim.cfg.vaultRewardNeedsSave = true;
    const owner = sim.playerId;
    sim.meta(owner)!.characterId = 731;
    readAndDig(sim, 'legendary');
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerCharacterId === 731)!;
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, owner, undefined, portal);
    const inst = sim.riftInstances.find((i) => i.vault?.attemptId === '731:1')!;
    expect(inst).toBeDefined();
    for (const id of inst.mobIds) {
      const mob = sim.entities.get(id);
      if (mob) {
        mob.hp = 0;
        mob.dead = true;
      }
    }
    const rng = sim.ctx.rng;
    const real = rng.int.bind(rng);
    vi.spyOn(rng, 'int').mockImplementation((min, max) =>
      min === 0 && max === 9999 ? 9999 : real(min, max),
    );
    const events: SimEvent[] = [];
    for (let i = 0; i < 45; i++) events.push(...sim.tick());
    vi.restoreAllMocks();
    const pending = ofType(events, 'treasureVaultOutcomePending');
    expect(pending).toHaveLength(1);
    const [claim] = pending[0].claims;
    expect(claim.characterId).toBe(731);
    const gear = claim.items.filter((item) => isEligibleLootQualityItem(ITEMS[item.itemId]));
    expect(gear).toHaveLength(1);
    expect(gear[0]).toMatchObject({ count: 1, lootQuality: { version: 1, tier: 4 } });
    const rest = claim.items.filter((item) => !isEligibleLootQualityItem(ITEMS[item.itemId]));
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.every((item) => !('lootQuality' in item))).toBe(true);
    // The frozen reward the chest pays matches the claim the host persists.
    expect(inst.vault!.rewardClaims!.get(731)!.items).toEqual(claim.items);
  });
});

describe("redrawing a map with Cartographer's Ink", () => {
  it('spends the inks, swaps the item and re-seeds the vault', () => {
    const sim = makeSim();
    const meta = metaOf(sim);
    sim.addItem(TREASURE_MAP_ITEM_IDS.rare, 1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    const siteId = meta.treasureMap!.siteId;
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, TREASURE_MAP_UPGRADE_INKS.rare + 1);
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID);
    const evs = sim.drainEvents();
    expect(meta.treasureMap).toMatchObject({ rarity: 'epic', siteId });
    expect(vaultSeedOpen(meta.treasureMap!.seed)).toBe(true);
    expect(vaultSeedZone(meta.treasureMap!.seed)).toBe(TREASURE_SITES_BY_ID[siteId].zoneId);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.rare)).toBe(0);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.epic)).toBe(1);
    expect(sim.countItem(CARTOGRAPHERS_INK_ITEM_ID)).toBe(1);
    expect(ofType(evs, 'treasureMapUpgraded')[0]).toMatchObject({
      rarity: 'epic',
      inks: TREASURE_MAP_UPGRADE_INKS.rare,
    });
  });

  it('redraws an epic map as a legendary one for exactly 8 inks', () => {
    const sim = makeSim();
    const meta = metaOf(sim);
    sim.addItem(TREASURE_MAP_ITEM_IDS.epic, 1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.epic);
    const siteId = meta.treasureMap!.siteId;
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, 7);
    const beforeRefusal = structuredClone({ inventory: meta.inventory, map: meta.treasureMap });
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID);
    expect(ofType(sim.drainEvents(), 'error').map((ev) => ev.text)).toEqual([
      "Redrawing this map takes 8 Cartographer's Ink.",
    ]);
    expect({ inventory: meta.inventory, map: meta.treasureMap }).toEqual(beforeRefusal);
    expect(meta.treasureMap?.rarity).toBe('epic');
    expect(sim.countItem(CARTOGRAPHERS_INK_ITEM_ID)).toBe(7);
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, 1);
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID);
    const evs = sim.drainEvents();
    expect(meta.treasureMap).toMatchObject({ rarity: 'legendary', siteId });
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.epic)).toBe(0);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.legendary)).toBe(1);
    expect(sim.countItem(CARTOGRAPHERS_INK_ITEM_ID)).toBe(0);
    expect(ofType(evs, 'treasureMapUpgraded')[0]).toMatchObject({ rarity: 'legendary', inks: 8 });
  });

  it('refuses without a read map, without enough ink, and at the top rarity', () => {
    const sim = makeSim();
    const meta = metaOf(sim);
    const errors = () => ofType(sim.drainEvents(), 'error').map((ev) => ev.text);
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, 2);
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID);
    expect(errors()).toEqual(['Read the treasure map you want to redraw first.']);
    sim.addItem(TREASURE_MAP_ITEM_IDS.legendary, 1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.legendary);
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID);
    expect(errors()).toEqual(['This map cannot be improved any further.']);
    meta.treasureMap = { ...meta.treasureMap!, rarity: 'rare' };
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID);
    expect(errors()).toEqual(["Redrawing this map takes 3 Cartographer's Ink."]);
    expect(meta.treasureMap?.rarity).toBe('rare');
    expect(sim.countItem(CARTOGRAPHERS_INK_ITEM_ID)).toBe(2);
  });

  it('redraws the UNREAD map the picker names, leaving the read map and its seed alone', () => {
    const sim = makeSim();
    const meta = metaOf(sim);
    sim.addItem(TREASURE_MAP_ITEM_IDS.rare, 1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    const readBefore = { ...meta.treasureMap! };
    sim.addItem(TREASURE_MAP_ITEM_IDS.common, 2);
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, TREASURE_MAP_UPGRADE_INKS.common);
    sim.drainEvents();
    // Plain swap: no rng draw, so the shared stream is exactly where it was.
    const rngBefore = (sim as unknown as { rng: { s: number } }).rng.s;
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'common', read: false } });
    expect((sim as unknown as { rng: { s: number } }).rng.s).toBe(rngBefore);
    const evs = sim.drainEvents();
    expect(ofType(evs, 'error')).toEqual([]);
    expect(meta.treasureMap).toEqual(readBefore);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(1);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.rare)).toBe(2);
    expect(sim.countItem(CARTOGRAPHERS_INK_ITEM_ID)).toBe(0);
    expect(ofType(evs, 'treasureMapUpgraded')[0]).toMatchObject({
      rarity: 'rare',
      inks: TREASURE_MAP_UPGRADE_INKS.common,
    });
  });

  it('redraws the read map when the picker names it, re-seeding at the same site', () => {
    const sim = makeSim();
    const meta = metaOf(sim);
    sim.addItem(TREASURE_MAP_ITEM_IDS.common, 1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.common);
    const siteId = meta.treasureMap!.siteId;
    sim.addItem(TREASURE_MAP_ITEM_IDS.epic, 1);
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, TREASURE_MAP_UPGRADE_INKS.common);
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'common', read: true } });
    expect(meta.treasureMap).toMatchObject({ rarity: 'rare', siteId });
    expect(vaultSeedTier(meta.treasureMap!.seed)).toBe(1);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(0);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.rare)).toBe(1);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.epic)).toBe(1);
  });

  it('an unread copy of the read rarity needs a copy beyond the read one', () => {
    const sim = makeSim();
    const meta = metaOf(sim);
    const errors = () => ofType(sim.drainEvents(), 'error').map((ev) => ev.text);
    sim.addItem(TREASURE_MAP_ITEM_IDS.common, 1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.common);
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, 2);
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'common', read: false } });
    expect(errors()).toEqual(['You no longer hold that treasure map.']);
    expect(sim.countItem(CARTOGRAPHERS_INK_ITEM_ID)).toBe(2);
    sim.addItem(TREASURE_MAP_ITEM_IDS.common, 1);
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'common', read: false } });
    expect(errors()).toEqual([]);
    expect(meta.treasureMap?.rarity).toBe('common');
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(1);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.rare)).toBe(1);
  });

  it('refuses a stale or malformed target without spending anything', () => {
    const sim = makeSim();
    const errors = () => ofType(sim.drainEvents(), 'error').map((ev) => ev.text);
    sim.addItem(TREASURE_MAP_ITEM_IDS.rare, 1);
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, 5);
    sim.drainEvents();
    // Named as read, but no map is read.
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'rare', read: true } });
    expect(errors()).toEqual(['You no longer hold that treasure map.']);
    // Named as the read map, but the map being followed is another rarity.
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    sim.addItem(TREASURE_MAP_ITEM_IDS.common, 1);
    sim.drainEvents();
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'common', read: true } });
    expect(errors()).toEqual(['You no longer hold that treasure map.']);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(1);
    sim.removeItem(TREASURE_MAP_ITEM_IDS.common, 1);
    // A rarity the bags do not hold.
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'common', read: false } });
    expect(errors()).toEqual(['You no longer hold that treasure map.']);
    // Junk off the wire (the server passes msg.inkMap through raw).
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, sim.playerId, undefined, undefined, {
      rarity: 'mythic',
    });
    expect(errors()).toEqual(['You no longer hold that treasure map.']);
    // The top rarity is never redrawn.
    sim.addItem(TREASURE_MAP_ITEM_IDS.legendary, 1);
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'legendary', read: false } });
    expect(errors()).toEqual(['This map cannot be improved any further.']);
    expect(sim.countItem(CARTOGRAPHERS_INK_ITEM_ID)).toBe(5);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.rare)).toBe(1);
  });

  it('every faction quartermaster stocks the ink for their own currency', () => {
    expect(FACTION_VENDOR_GATES.cartographers_ink).toMatchObject({
      standingTier: 'recognized',
      currencyCost: CARTOGRAPHERS_INK_CURRENCY_COST,
    });
    expect(FACTION_VENDOR_GATES.cartographers_ink.factionId).toBeUndefined();
  });
});

describe('the character save', () => {
  it('restores a dug but uncleared vault after a restart without another map', () => {
    const sim = makeSim();
    metaOf(sim).characterId = 8001;
    const { map, site } = readAndDig(sim, 'rare');
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('Missing serialized character');
    expect(state.worldQuests?.vaultAttempt).toMatchObject({
      rarity: 'rare',
      siteId: map.siteId,
      seed: map.seed,
    });

    const restored = new Sim({ seed: 4242, playerClass: 'warrior', noPlayer: true });
    const pid = restored.addPlayer('warrior', 'Digger', { state, characterId: 8001 });
    const player = restored.entities.get(pid);
    if (!player) throw new Error('restored player missing');
    player.pos = {
      x: site.x + 2,
      y: terrainHeight(site.x + 2, site.z - 2, restored.cfg.seed),
      z: site.z - 2,
    };
    player.prevPos = { ...player.pos };
    restored.rebucket(player);
    for (let i = 0; i < 25; i++) restored.tick();
    const portal = [...restored.entities.values()].find((e) => e.vaultAttemptId === '8001:1');
    expect(portal?.riftSeed).toBe(map.seed);
    expect(portal?.vaultOwnerCharacterId).toBe(8001);
    expect(restored.countItem(TREASURE_MAP_ITEM_IDS.rare, pid)).toBe(0);
  });

  it('a logout inside the hoard resumes at the dig site, not the world start', () => {
    const sim = makeSim();
    sim.meta(sim.playerId)!.characterId = 8201;
    const { site } = readAndDig(sim, 'common');
    const portal = [...sim.entities.values()].find((e) => e.vaultAttemptId === '8201:1');
    if (!portal) throw new Error('vault portal missing');
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, sim.playerId, undefined, portal);
    expect(isRiftPos(sim.player.pos.x)).toBe(true);
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('Missing serialized character');
    expect(Math.hypot(state.pos.x - site.x, state.pos.z - site.z)).toBeLessThan(12);

    const restored = new Sim({ seed: 4242, playerClass: 'warrior', noPlayer: true });
    const pid = restored.addPlayer('warrior', 'Digger', { state, characterId: 8201 });
    const player = restored.entities.get(pid)!;
    expect(isRiftPos(player.pos.x)).toBe(false);
    expect(Math.hypot(player.pos.x - site.x, player.pos.z - site.z)).toBeLessThan(12);
  });

  it('round-trips a read map and drops junk', () => {
    const sim = makeSim();
    sim.addItem(TREASURE_MAP_ITEM_IDS.rare, 1);
    sim.useItem(TREASURE_MAP_ITEM_IDS.rare);
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('Missing serialized character');
    expect(state.worldQuests?.treasureMap).toEqual(metaOf(sim).treasureMap);

    const restored = new Sim({ seed: 9, playerClass: 'warrior', noPlayer: true });
    const pid = restored.addPlayer('warrior', 'Digger', { state });
    expect(restored.meta(pid)?.treasureMap).toEqual(metaOf(sim).treasureMap);

    const hostile = new Sim({ seed: 9, playerClass: 'warrior', noPlayer: true });
    const junk = {
      ...state,
      worldQuests: {
        ...state.worldQuests,
        treasureMap: { rarity: 'mythic', siteId: 'nowhere', seed: 1 },
      },
    };
    const hostilePid = hostile.addPlayer('warrior', 'Junk', { state: junk as never });
    expect(hostile.meta(hostilePid)?.treasureMap).toBeNull();
  });
});

describe('the level 16 bracket', () => {
  it('a level 16 owner enters, and the hoard mobs never outlevel them', () => {
    const sim = new Sim({
      seed: 4242,
      playerClass: 'warrior',
      autoEquip: false,
      devCommands: true,
    });
    sim.chat('/dev level 16', sim.player.id);
    sim.drainEvents();
    readAndDig(sim, 'legendary');
    const portal = [...sim.entities.values()].find((e) => e.vaultOwnerPid !== undefined)!;
    sim.player.pos = { ...portal.pos };
    for (let i = 0; i < 3; i++) sim.tick();
    const inst = sim.riftInstances.find((i) => i.partyKey !== null)!;
    expect(inst).toBeDefined();
    expect(inst.vault?.level).toBe(16);
    const mobs = inst.mobIds.map((id) => sim.entities.get(id)!).filter(Boolean);
    expect(mobs.length).toBeGreaterThan(10);
    for (const mob of mobs) expect(mob.level).toBeLessThanOrEqual(16);
  });
});
