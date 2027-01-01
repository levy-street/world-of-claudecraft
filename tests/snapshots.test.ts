import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startGhostCaptainMove } from '../src/sim/encounters/sunken_bastion/ghost_captain';
import {
  GHOST_BROADSIDE_FIRE,
  GHOST_BROADSIDE_LANE,
  GHOST_BROADSIDE_SHIP,
  GHOST_CAPTAIN_BROADSIDE,
  GHOST_CAPTAIN_ID,
} from '../src/sim/encounters/sunken_bastion/ghost_captain_ids';
import {
  boss as bastionBoss,
  fight as bastionFight,
  engage as engageBastion,
  live as liveBastion,
  put as putBastion,
  run as runBastion,
  tick as tickBastion,
} from './helpers/bastion_fight';
import { completeCraftCast } from './helpers/enchant_family_cast';
import { expectScansOnlyThroughSharedWalkers } from './helpers/scan_guard_self_audit';
import { tsFilesUnder } from './helpers/ts_files_under';

// Mock the db layer so no Postgres is needed; snapshot logic is under test.
vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  runWithStatementTimeout: vi.fn(async () => ({ rows: [] })),
  saveCharacterState: vi.fn(async () => {}),
  saveCharacterAndGuildBankState: vi.fn(async () => true),
  saveCharacterAndMarketState: vi.fn(async () => {}),
  saveMarketState: vi.fn(async () => {}),
  saveMailState: vi.fn(async () => {}),
  saveMailPartitions: vi.fn(async () => {}),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  markAccountQuestComplete: vi.fn(async () => ({
    completedQuestIds: [],
    mechChromaIds: [],
  })),
  grantAccountMechChroma: vi.fn(async () => ({
    completedQuestIds: [],
    mechChromaIds: [],
  })),
  setAccountWeaponSkinLoadout: vi.fn(async () => ({
    completedQuestIds: [],
    mechChromaIds: [],
    weaponSkinIds: [],
    weaponSkinLoadout: {},
    mountSkinIds: [],
  })),
  loadAccountFlair: vi.fn(async () => ({
    ai: false,
    streamer: false,
    links: {},
  })),
}));

import { createBackgroundDbGate } from '../server/background_db_gate';
import { COSMETIC_OP_BURST, COSMETIC_OP_REFILL_PER_SECOND } from '../server/cosmetic_op_guard';
import {
  saveCharacterAndGuildBankState,
  saveCharacterAndMarketState,
  saveCharacterState,
  saveMailPartitions,
  saveMailState,
  saveMarketState,
} from '../server/db';
import { type ClientSession, GameServer, wireEntity } from '../server/game';
import { gameMetricsCounters } from '../server/http/game_signals';
import { MembershipGameServices } from '../server/membership_game_services';
import { consumeMovementFramesV2 } from '../server/movement_input_timeline_v2';
import { updateMovementOverrideEpochs } from '../server/movement_override_epoch';
import { ReferralGameAdapter } from '../server/referral_game_adapter';
import { KeyedSerialWriteAborted } from '../server/serial_writer';
import { corpseLootAvailability } from '../src/game/corpse_loot_availability';
import { EMPTY_MST_CRAFTS } from '../src/net/crafting_wire';
import { ClientWorld } from '../src/net/online';
import { mechHeldWeaponOverride, visualKeyFor } from '../src/render/characters/manifest';
import { legendaryRegaliaActive } from '../src/render/legendary_regalia_core';
import {
  emptyPriestMarkerState,
  priestMarkerStateForAuras,
} from '../src/sim/combat/priest/presentation';
import { CLUE_HUNTS } from '../src/sim/content/clue_hunts';
import { FARM_PATCHES } from '../src/sim/content/farm_patches';
import { GOURDLIGHT_PUMPKINS } from '../src/sim/content/gourdlight_pumpkins';
import { mountPresentationKey, RETIRED_MOUNT_SKIN_IDS } from '../src/sim/content/mount_skins';
import { MOUNT_SPELL_ID } from '../src/sim/content/mount_spell';
import { MOUNT_RACE_START_PLATFORM, type MountKey } from '../src/sim/content/mounts';
import { CRAFT_RING, STATION_RADIUS } from '../src/sim/content/professions';
import { COMBO_RECIPES } from '../src/sim/content/recipes';
import { TREASURE_SITES } from '../src/sim/content/treasure_maps';
import { NORTH_WATCH_CANNON } from '../src/sim/content/vehicle_stations';
import { BUILTIN_WORLD, DELVES, GATHER_NODES, ITEMS, MOBS, WORLD_QUESTS } from '../src/sim/data';
import { IGNIVAR_JUDGMENT_CAST_ID } from '../src/sim/encounters/ignivar';
import { createGroundObject, createMob } from '../src/sim/entity';
import { enterDungeon } from '../src/sim/instances/dungeons';
import { emptySaleLog } from '../src/sim/market_sale_log';
import { createCannonEncounter } from '../src/sim/minigames/cannon_encounter';
import { MOUNT_RACE_COUNTDOWN_TICKS } from '../src/sim/mount_race';
import { grantRidingSkill } from '../src/sim/mounts';
import { farmPatchesFor } from '../src/sim/moved_objects';
import { petOf, serializePet, summonPet } from '../src/sim/pet/pet_commands';
import { livePlaytimeSeconds } from '../src/sim/playtime';
import { spawnHillNow } from '../src/sim/pvp';
import { interactObjectCreditKey } from '../src/sim/quests/interact_object_credit';
import { noteRelicItemFind, noteRelicObtain } from '../src/sim/reliquary';
import { Sim } from '../src/sim/sim';
import {
  type Aura,
  DT,
  emptyMoveInput,
  type PlayerClass,
  type SimEvent,
  type WorldContent,
} from '../src/sim/types';
import {
  VARKHUL_SHARED_PYRE_AURA_ID,
  VARKHUL_SHARED_PYRE_NAME,
} from '../src/sim/varkhul_shared_pyre';
import { terrainHeight } from '../src/sim/world';
import { WORLD_BOSSES, worldBossLockoutId } from '../src/sim/world_boss';
import { spawnWorldBoss } from '../src/sim/world_boss_spawn';
import { onMobKilledForWorldQuests, worldQuestCycleForResetDay } from '../src/sim/world_quests';
import { absorbTotal } from '../src/ui/absorb_bar';
import { auraEffectDescriptor } from '../src/ui/aura_effect';
import { isAuraDebuff } from '../src/ui/auras_view';
import { deedBorderSlug } from '../src/ui/deed_border_view';
import { buildCraftingView } from '../src/ui/hud/professions/crafting_view';
import { playtimeParts } from '../src/ui/playtime_view';
import { STABLE_TIMER_WIRE_VERSION } from '../src/world_api';
import {
  bareClient,
  broadcast,
  type FakeClient,
  fakeWs,
  joinServer,
  lastSnap,
} from './helpers/bare_client';

// Wire round-trip fixtures only read the player entity they build, never ambient
// world content, so strip camps/npcs/ground objects to keep each direct Sim cheap
// (dot_final_tick pattern). The aura-decode suites near the end of this file grab
// a real camp mob and the GameServer harness ships its own full world; both keep
// the builtin content.
const WIRE_TEST_WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: {},
  groundObjects: [],
};

const DELTA_KEYS = [
  'inv',
  'buyback',
  'equip',
  'qlog',
  'qdone',
  'wkexp',
  'wkq',
  'wqday',
  'wqexp',
  'wqlog',
  'fac',
  'facCur',
  'wqrr',
  'wqrep',
  'cluh',
  'lockouts',
  'cds',
  'stats',
  'weapon',
  'offhandWeapon',
  'party',
  'trade',
  'duel',
  'honor',
  'lhonor',
  'corpse',
];

type SnapshotApplier = { applySnapshot(snapshot: unknown): void };

function eventTexts(sent: any[]): string[] {
  return sent
    .flatMap((msg) => (msg.t === 'events' ? msg.list : []))
    .filter((ev) => ev.type === 'log' || ev.type === 'error')
    .map((ev) => ev.text);
}

function feedEventFrame(client: ClientWorld, frame: unknown): void {
  (client as any).onMessage(JSON.stringify(frame));
}

describe('buried hoard rarity identity wire', () => {
  it.each(['common', 'rare', 'epic', 'legendary'] as const)('round-trips %s', (rarity) => {
    const entrance = createGroundObject(90_003, '', 'Buried Hoard', { x: 2, y: 0, z: 3 });
    entrance.templateId = 'hoard_entrance';
    entrance.vaultRarity = rarity;
    const client = bareClient(-1);
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(entrance)] });
    expect(client.entities.get(entrance.id)?.vaultRarity).toBe(rarity);
  });

  it('ignores an unknown quality from a newer server', () => {
    const entrance = createGroundObject(90_004, '', 'Buried Hoard', { x: 2, y: 0, z: 3 });
    const client = bareClient(-1);
    (client as any).applySnapshot({ t: 'snap', ents: [{ ...wireEntity(entrance), vr: 'future' }] });
    expect(client.entities.get(entrance.id)?.vaultRarity).toBeUndefined();
  });

  it('round-trips vr, preserves it across a lite record, and clears it on a later full record', () => {
    const entrance = createGroundObject(90_001, '', 'Buried Hoard', { x: 2, y: 0, z: 3 });
    entrance.templateId = 'hoard_entrance';
    entrance.vaultRarity = 'legendary';

    const full = wireEntity(entrance);
    expect(full.vr).toBe('legendary');

    const client = bareClient(-1);
    (client as any).applySnapshot({ t: 'snap', ents: [full] });
    expect(client.entities.get(entrance.id)?.vaultRarity).toBe('legendary');

    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ id: entrance.id, x: 2.5, y: 0, z: 3, f: 0, hp: 1, mhp: 1 }],
    });
    expect(client.entities.get(entrance.id)?.vaultRarity).toBe('legendary');

    entrance.vaultRarity = undefined;
    const cleared = wireEntity(entrance);
    expect(cleared.k).toBe('object');
    expect(cleared).not.toHaveProperty('vr');
    (client as any).applySnapshot({ t: 'snap', ents: [cleared] });
    expect(client.entities.get(entrance.id)?.vaultRarity).toBeUndefined();
  });
});

describe('self in-combat bit (cbt) wire round-trip', () => {
  it('ships the sim flag on the self record and ClientWorld mirrors it, then elides until it flips', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Swordsworn');
    const sim = server.sim;
    const player = sim.entities.get(session.pid)!;
    const client = bareClient(session.pid);

    // Fresh character: the first record carries the bit explicitly as 0.
    broadcast(server);
    let snap = lastSnap(fc.sent);
    expect(snap.self.cbt).toBe(0);
    (client as any).applySnapshot(snap);
    expect(client.player.inCombat).toBe(false);

    // A real pull: a wild hostile aggroes the player and the engaged pass flags
    // them on the next tick (the player never swings, so no personal damage
    // event ever reaches the client: exactly the boss-fight report).
    const mob = [...sim.entities.values()].find(
      (e) => e.kind === 'mob' && e.hostile && !e.dead && e.ownerId === null,
    )!;
    mob.pos = { ...player.pos };
    expect(sim.aggroMob(mob, player, false)).toBe(true);
    sim.tick();
    expect(player.inCombat).toBe(true);
    fc.sent.length = 0;
    broadcast(server);
    snap = lastSnap(fc.sent);
    expect(snap.self.cbt).toBe(1);
    (client as any).applySnapshot(snap);
    expect(client.player.inCombat).toBe(true);

    // Unchanged: the key is omitted and the mirror keeps the held state.
    fc.sent.length = 0;
    broadcast(server);
    snap = lastSnap(fc.sent);
    expect(snap.self).not.toHaveProperty('cbt');
    (client as any).applySnapshot(snap);
    expect(client.player.inCombat).toBe(true);

    // The fight ends: the bit flips back to 0 once and the mirror clears.
    mob.dead = true;
    mob.threat.clear();
    mob.aggroTargetId = null;
    mob.aiState = 'dead';
    for (let i = 0; i < 20 * 6; i++) sim.tick();
    expect(player.inCombat).toBe(false);
    fc.sent.length = 0;
    broadcast(server);
    snap = lastSnap(fc.sent);
    expect(snap.self.cbt).toBe(0);
    (client as any).applySnapshot(snap);
    expect(client.player.inCombat).toBe(false);
  });
});

describe('self stat wire round-trip', () => {
  it('mirrors Paladin Devotion and Ascension state from the authoritative server', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Oathkeeper', 'paladin');
    const player = (server as any).sim.entities.get(session.pid);
    player.paladinDevotion.value = 7;
    player.paladinDevotion.ascensionCharges = 3;
    player.paladinDevotion.ascensionRemaining = 18.25;

    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.pdev).toEqual({ value: 7, charges: 3, remaining: 18.25 });

    const client = bareClient(session.pid, { playerClass: 'paladin' });
    (client as any).applySnapshot(snap);
    expect(client.player.paladinDevotion).toMatchObject({
      value: 7,
      ascensionCharges: 3,
      ascensionRemaining: 18.25,
    });
  });

  it('mirrors compact Ascension charges for a remote Paladin visual', () => {
    const sim = new Sim({ seed: 27, playerClass: 'paladin', autoEquip: true });
    sim.player.paladinDevotion!.ascensionCharges = 4;
    sim.player.paladinDevotion!.ascensionRemaining = 20;

    const wire = wireEntity(sim.player);
    expect(wire.pasc).toBe(4);

    const client = bareClient(sim.playerId + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });
    expect(client.entities.get(sim.playerId)?.paladinDevotion).toMatchObject({
      ascensionCharges: 4,
      ascensionRemaining: 1,
    });

    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ ...wire, pasc: 0 }],
    });
    expect(client.entities.get(sim.playerId)?.paladinDevotion).toMatchObject({
      ascensionCharges: 0,
      ascensionRemaining: 0,
    });
  });

  it('omits idle Ascension charges from the wire and clears them on decode', () => {
    const sim = new Sim({ seed: 27, playerClass: 'paladin', autoEquip: true });
    sim.player.paladinDevotion!.ascensionCharges = 4;
    sim.player.paladinDevotion!.ascensionRemaining = 20;
    const active = wireEntity(sim.player);
    expect(active.pasc).toBe(4);

    const client = bareClient(sim.playerId + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [active] });
    expect(client.entities.get(sim.playerId)?.paladinDevotion?.ascensionCharges).toBe(4);

    // Idle charges are omitted entirely (omit-when-default, like the fields
    // around it), and decoding the ABSENT field must clear the mirrored
    // charges: a decode gated on presence would leave an expired Ascension's
    // orbiting seals on the remote paladin forever.
    sim.player.paladinDevotion!.ascensionCharges = 0;
    const idle = wireEntity(sim.player);
    expect('pasc' in idle).toBe(false);
    (client as any).applySnapshot({ t: 'snap', ents: [idle] });
    expect(client.entities.get(sim.playerId)?.paladinDevotion).toMatchObject({
      ascensionCharges: 0,
      ascensionRemaining: 0,
    });
  });

  it('preserves talent-expanded Ascension charge counts for remote Paladins', () => {
    const sim = new Sim({ seed: 28, playerClass: 'paladin', autoEquip: true });
    sim.player.paladinDevotion!.ascensionCharges = 7;
    sim.player.paladinDevotion!.ascensionRemaining = 20;
    const wire = wireEntity(sim.player);

    const client = bareClient(sim.playerId + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });

    expect(client.entities.get(sim.playerId)?.paladinDevotion?.ascensionCharges).toBe(7);
  });

  it('mirrors Warrior shield block stats from the live equip command path', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Cedric', 'warrior');
    server.sim.addItem('eastbrook_buckler', 1, session.pid);
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'equip',
        item: 'eastbrook_buckler',
        slot: 'offhand',
      }),
    );
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.equip.offhand).toBe('eastbrook_buckler');
    expect(snap.self.stats.armor).toBeGreaterThan(0);
    expect(snap.self.stats.sta).toBeGreaterThan(0);
    expect(snap.self.blk).toBeGreaterThan(0);
    expect(snap.self.bval).toBe(6);

    const client = bareClient(session.pid, { playerClass: 'warrior' });
    const internals = client as unknown as {
      applySnapshot(snapshot: unknown): void;
    };
    internals.applySnapshot(snap);
    expect(client.player.offhandItemId).toBe('eastbrook_buckler');
    expect(client.player.equippedItems.offhand).toBe('eastbrook_buckler');
    expect(client.player.stats.armor).toBe(snap.self.stats.armor);
    expect(client.player.stats.sta).toBe(snap.self.stats.sta);
    expect(client.player.blockChance).toBe(snap.self.blk);
    expect(client.player.blockValue).toBe(6);
  });

  it('mirrors crit/haste rating from the self snapshot onto the paper-doll entity', () => {
    const client = bareClient(1);
    const internals = client as unknown as {
      applySnapshot(snapshot: unknown): void;
    };
    internals.applySnapshot({
      t: 'snap',
      ents: [],
      self: {
        id: 1,
        k: 'player',
        tid: 'mage',
        nm: 'Caster',
        lv: 20,
        x: 0,
        y: 0,
        z: 0,
        f: 0,
        hp: 100,
        mhp: 100,
        res: 0,
        mres: 100,
        rtype: 'mana',
        crat: 20,
        hrat: 150,
        hirat: 30,
      },
    });
    // Without the wire fields these read the blankEntity default 0 (the bug this guards).
    expect(client.player.critRating).toBe(20);
    expect(client.player.hasteRating).toBe(150);
    expect(client.player.hitRating).toBe(30);
  });

  it('backfills WARFARE fractions when an older server sends the legacy six-field stats shape', () => {
    const client = bareClient(1);
    const internals = client as unknown as {
      applySnapshot(snapshot: unknown): void;
    };
    internals.applySnapshot({
      t: 'snap',
      ents: [],
      self: {
        id: 1,
        k: 'player',
        tid: 'warrior',
        nm: 'Veteran',
        lv: 20,
        x: 0,
        y: 0,
        z: 0,
        f: 0,
        hp: 100,
        mhp: 100,
        stats: { str: 40, agi: 25, sta: 38, int: 10, spi: 12, armor: 300 },
      },
    });
    expect(client.player.stats).toMatchObject({
      str: 40,
      pvpOffense: 0,
      pvpDefense: 0,
    });
  });
});

describe('self talent wire decode (IWorldTalents facet)', () => {
  // Ported coverage from the mage-line branch: the client decodes the heavy `tal`
  // field, repairs the allocation, and re-derives spec/role/known/talentPoints
  // locally from the mirrored rows (display-only; the server stays authoritative).
  it('decodes the talent snapshot field and recomputes known from spec plus rows', () => {
    const client = bareClient(1);
    const internals = client as unknown as {
      applySnapshot(snapshot: unknown): void;
    };
    const snapshotAlloc = {
      spec: 'prot',
      rows: { 8: 'war_row_die_by_the_sword', 17: 'war_row_recklessness' },
    };
    internals.applySnapshot({
      t: 'snap',
      ents: [],
      self: {
        id: 1,
        k: 'player',
        tid: 'warrior',
        nm: 'Tank',
        lv: 20,
        x: 0,
        y: 0,
        z: 0,
        f: 0,
        hp: 100,
        mhp: 100,
        res: 0,
        mres: 100,
        rtype: 'rage',
        tal: {
          alloc: snapshotAlloc,
          loadouts: [{ name: 'MT', alloc: { spec: null, rows: {} }, bar: [] }],
          activeLoadout: 0,
        },
      },
    });
    expect(client.talents).toEqual(snapshotAlloc);
    expect(client.talentSpec).toBe('prot');
    expect(client.talentRole).toBe('tank'); // derived from the prot mastery, not the wire
    expect(client.loadouts.length).toBe(1);
    expect(client.activeLoadout).toBe(0);
    // known is re-derived locally: the prot signature plus the two row grants.
    expect(client.known.some((k) => k.def.id === 'shield_slam')).toBe(true);
    expect(client.known.some((k) => k.def.id === 'die_by_sword')).toBe(true);
    expect(client.known.some((k) => k.def.id === 'recklessness')).toBe(true);
    expect(client.talentPoints()).toEqual({ total: 6, spent: 2 });
  });
});

describe('spectate client POV', () => {
  it('clears movement reconciliation state when the observed identity changes', () => {
    const client = bareClient(1, {
      movementWireVersion: 2,
      reconAuthoritativeX: 1,
      reconAuthoritativeY: 2,
      reconAuthoritativeZ: 3,
      reconPreviousAuthoritativeFacing: 0.25,
      reconAuthoritativeFacing: 0.5,
      reconAckClientTick: 17,
      reconOverrideEpoch: 4,
      reconOverrideActive: true,
      reconMoveSpeedMult: 1.5,
    });

    (client as any).onMessage(JSON.stringify({ t: 'spectate', name: 'Suspect' }));

    expect({
      x: client.reconAuthoritativeX,
      y: client.reconAuthoritativeY,
      z: client.reconAuthoritativeZ,
      previousFacing: client.reconPreviousAuthoritativeFacing,
      facing: client.reconAuthoritativeFacing,
      ackCt: client.reconAckClientTick,
      epoch: client.reconOverrideEpoch,
      active: client.reconOverrideActive,
      moveSpeedMult: client.reconMoveSpeedMult,
    }).toEqual({
      x: null,
      y: null,
      z: null,
      previousFacing: null,
      facing: null,
      ackCt: -1,
      epoch: 0,
      active: false,
      moveSpeedMult: 1,
    });
  });

  it('follows observed self, aligns on entry and respawn, then restores identity', () => {
    const client = bareClient(1);
    const internals = client as unknown as {
      applySnapshot(snapshot: unknown): void;
      onMessage(raw: string): void;
    };
    internals.applySnapshot({
      t: 'snap',
      ents: [],
      self: {
        id: 1,
        k: 'player',
        tid: 'warrior',
        nm: 'Moderator',
        lv: 10,
        x: 0,
        y: 0,
        z: 0,
        f: 0,
        hp: 100,
        mhp: 100,
        res: 0,
        mres: 100,
        rtype: 'rage',
      },
    });
    internals.onMessage(JSON.stringify({ t: 'spectate', name: 'Suspect' }));
    expect(client.spectating).toBe('Suspect');

    const snapshot = (facing: number, dead: boolean) => ({
      t: 'snap',
      ents: [],
      self: {
        id: 2,
        k: 'player',
        tid: 'rogue',
        nm: 'Suspect',
        lv: 10,
        x: 5,
        y: 0,
        z: 7,
        f: facing,
        hp: dead ? 0 : 100,
        mhp: 100,
        dead,
        res: dead ? 0 : 80,
        mres: 100,
        rtype: 'energy',
      },
    });

    internals.applySnapshot(snapshot(1.25, false));
    expect(client.playerId).toBe(2);
    expect(client.player.name).toBe('Suspect');
    expect(client.cfg.playerClass).toBe('rogue');
    expect(client.consumeSpectateFacing()).toBe(1.25);
    expect(client.consumeSpectateFacing()).toBeNull();

    internals.applySnapshot(snapshot(2.5, true));
    expect(client.consumeSpectateFacing()).toBeNull();
    internals.applySnapshot(snapshot(-0.75, false));
    expect(client.consumeSpectateFacing()).toBe(-0.75);
    expect(client.consumeSpectateFacing()).toBeNull();

    internals.onMessage(JSON.stringify({ t: 'spectate', name: null }));
    // Identity restores on the exit frame itself, but `spectating` (the HUD's
    // "this self view is mine" signal) is held until the next own self-decode
    // rebuilds the moderator's presentation (tests/spectate_exit_hold.test.ts).
    expect(client.spectating).toBe('Suspect');
    expect(client.playerId).toBe(1);
    expect(client.player.name).toBe('Moderator');
    expect(client.cfg.playerClass).toBe('warrior');
    expect(client.consumeSpectateFacing()).toBeNull();
    internals.applySnapshot({
      t: 'snap',
      ents: [],
      self: {
        id: 1,
        k: 'player',
        tid: 'warrior',
        nm: 'Moderator',
        lv: 10,
        x: 0,
        y: 0,
        z: 0,
        f: 0,
        hp: 100,
        mhp: 100,
      },
    });
    expect(client.spectating).toBeNull();
  });
});

describe('per-session isolation in the broadcast loop', () => {
  it('keeps broadcasting to healthy sessions when one session throws', () => {
    // Regression: the broadcast loop iterated every session unguarded, so a throw
    // while building one player's snapshot unwound the whole call and starved every
    // other session of its snapshot that tick (server/CLAUDE.md: one socket must
    // not crash the loop). forEachGuarded must isolate the bad session.
    const server = new GameServer();
    const before = fakeWs();
    const bad = fakeWs();
    const after = fakeWs();
    joinServer(server, before, 1, 'Before');
    const badSession = joinServer(server, bad, 2, 'Broken');
    // 'After' joins last, so it is iterated AFTER the throwing session: the real
    // regression is that this one used to be starved when 'Broken' threw.
    joinServer(server, after, 3, 'After');

    // Force a throw only while serializing the bad session's self payload.
    const original = (server as any).selfWireJson.bind(server);
    vi.spyOn(server as any, 'selfWireJson').mockImplementation((session: any, ...rest: any[]) => {
      if (session.pid === badSession.pid) throw new Error('corrupt self state');
      return original(session, ...rest);
    });

    expect(() => broadcast(server)).not.toThrow();
    // Both healthy sessions, on either side of the throw, still got a snapshot;
    // only the broken one was skipped.
    expect(lastSnap(before.sent)).not.toBeNull();
    expect(lastSnap(after.sent)).not.toBeNull();
    expect(lastSnap(bad.sent)).toBeNull();
  });
});

describe('raid lockouts over the wire', () => {
  it('ships a granted lockout in self.lockouts and ClientWorld mirrors it end to end', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Locked');
    const sim = (server as any).sim;
    const meta = sim.players.get(session.pid);
    const until = Date.now() + 5 * 60 * 60 * 1000;
    meta.raidLockouts.set('nythraxis_boss_arena', until);

    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.lockouts).toEqual({ nythraxis_boss_arena: until });

    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    const out = client.raidLockouts();
    expect(out.map((l) => l.id)).toEqual(['nythraxis_boss_arena']);
    expect(out[0].msRemaining).toBeGreaterThan(5 * 60 * 60 * 1000 - 5000);
  });

  it('clears the client lockout once the server-side entry has expired', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Expiring');
    const sim = (server as any).sim;
    const meta = sim.players.get(session.pid);
    meta.raidLockouts.set('nythraxis_boss_arena', Date.now() - 1000); // already past

    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.lockouts).toEqual({}); // server filters to future-only

    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.raidLockouts()).toEqual([]);
  });
});

// The held-items-on-the-mech fix is client render, but it depends on four wire
// fields the server must ship for a player: class (tid), cosmetic body (cat),
// equipped mainhand (mh), and equipped offhand (oh). This drives the real server
// emit into the real client mirror and checks the visual layer's inputs.
describe('Combat Mech held weapon over the wire', () => {
  it('mirrors a Rogue mech with independent mainhand and offhand weapons', () => {
    const sim = new Sim({
      seed: 7,
      playerClass: 'rogue',
      autoEquip: true,
      world: WIRE_TEST_WORLD,
    });
    const pid = sim.playerId;
    sim.setPlayerLevel(20, pid);
    sim.setPlayerSkin(pid, 0, 'mech');
    sim.addItem('keen_dirk', 1, pid);
    sim.equipItem('keen_dirk', pid);
    const e = sim.entities.get(pid)!;
    expect(e.mainhandItemId).toBe('rusty_dagger');
    expect(e.offhandItemId).toBe('keen_dirk');

    // server emit
    const w = wireEntity(e);
    expect(w.tid).toBe('rogue'); // class drives visualKeyFor and the hand-layout override
    expect(w.cat).toBe('mech'); // cosmetic body
    expect(w.mh).toBe('rusty_dagger');
    expect(w.oh).toBe('keen_dirk');

    // client mirror: a DIFFERENT local player seeing this rogue-mech in the world
    const client = bareClient(pid + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    const mirrored = client.entities.get(e.id)!;
    expect(mirrored.templateId).toBe('rogue');
    expect(mirrored.skinCatalog).toBe('mech');
    expect(mirrored.mainhandItemId).toBe('rusty_dagger');
    expect(mirrored.offhandItemId).toBe('keen_dirk');

    // what the renderer derives from the mirrored entity
    expect(visualKeyFor(mirrored)).toBe('player_mech');
    const override = mechHeldWeaponOverride(mirrored.templateId as PlayerClass);
    expect(override?.weaponSlots).toEqual([0]);
    expect(override?.offhandSlot).toBe(1);
  });

  it('mirrors a winning Warrior mech with its real shield offhand', () => {
    const sim = new Sim({
      seed: 7,
      playerClass: 'warrior',
      autoEquip: true,
      world: WIRE_TEST_WORLD,
    });
    const pid = sim.playerId;
    sim.setPlayerSkin(pid, 0, 'mech');
    sim.addItem('worn_sword', 1, pid);
    sim.equipItem('worn_sword', pid);
    const e = sim.entities.get(pid)!;

    const client = bareClient(pid + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(e)] });
    const mirrored = client.entities.get(e.id)!;
    expect(mirrored.skinCatalog).toBe('mech');
    expect(mirrored.mainhandItemId).toBe('worn_sword');
    expect(mirrored.offhandItemId).toBe('eastbrook_buckler');
    expect(visualKeyFor(mirrored)).toBe('player_mech');
    expect(mechHeldWeaponOverride(mirrored.templateId as PlayerClass)).toMatchObject({
      weaponSlots: [0],
      offhandSlot: 1,
    });
  });
});

describe('channel target over the wire', () => {
  it('lets a late observer reconstruct the Drain Life tether from snapshot state', () => {
    const sim = new Sim({ seed: 7, playerClass: 'warlock' });
    const caster = sim.player;
    caster.castingAbility = 'drain_life';
    caster.channeling = true;
    caster.castRemaining = 3.25;
    caster.castTotal = 5;
    caster.castTargetId = 91;

    const wire = wireEntity(caster);
    expect(wire.castTgt).toBe(91);

    const client = bareClient(caster.id + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });
    const mirrored = client.entities.get(caster.id)!;
    expect(mirrored.castingAbility).toBe('drain_life');
    expect(mirrored.channeling).toBe(true);
    expect(mirrored.castTargetId).toBe(91);
    expect(mirrored.castRemaining).toBe(3.25);
  });
});

describe('pet signature skill over the wire', () => {
  it('mirrors the visible cooldown and autocast state used by the pet bar', () => {
    const pet = createMob(9301, MOBS.gloomshade, 20, { x: 0, y: 0, z: 0 });
    pet.ownerId = 42;
    pet.petSkillTimer = 12.35;
    pet.petAutoSkill = true;

    const wire = wireEntity(pet);
    expect(wire.ps).toBe(12.35);
    expect(wire.px).toBe(1);

    const client = bareClient(42);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });
    const mirrored = client.entities.get(pet.id)!;
    expect(mirrored.petSkillTimer).toBe(12.35);
    expect(mirrored.petAutoSkill).toBe(true);
  });

  it('keeps a ready manual signature skill sparse and resets stale mirror state', () => {
    const pet = createMob(9302, MOBS.emberkin, 20, { x: 0, y: 0, z: 0 });
    pet.ownerId = 42;
    const readyWire = wireEntity(pet);
    expect(readyWire).not.toHaveProperty('ps');
    expect(readyWire).not.toHaveProperty('px');

    const client = bareClient(42);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ ...readyWire, ps: 4, px: 1 }],
    });
    (client as any).applySnapshot({ t: 'snap', ents: [readyWire] });
    const mirrored = client.entities.get(pet.id)!;
    expect(mirrored.petSkillTimer).toBe(0);
    expect(mirrored.petAutoSkill).toBe(false);
  });
});

describe('target swing timer over the wire', () => {
  it('mirrors a non-self mob auto-attacking, gated on autoAttack', () => {
    const mob = createMob(9310, MOBS.forest_wolf, 5, { x: 0, y: 0, z: 0 });
    mob.autoAttack = true;
    mob.swingTimer = 1.42;

    const wire = wireEntity(mob);
    expect(wire.swing).toBe(1.42);

    const client = bareClient(42);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });
    const mirrored = client.entities.get(mob.id)!;
    expect(mirrored.autoAttack).toBe(true);
    expect(mirrored.swingTimer).toBe(1.42);
  });

  it('omits swing and resets a stale mirror when the mob is not auto-attacking', () => {
    const mob = createMob(9311, MOBS.forest_wolf, 5, { x: 0, y: 0, z: 0 });
    mob.autoAttack = false;
    mob.swingTimer = 0.5; // stale/frozen value while disengaged; must not ride the wire

    const idleWire = wireEntity(mob);
    expect(idleWire).not.toHaveProperty('swing');

    const client = bareClient(42);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [
        {
          ...idleWire,
          id: mob.id,
          k: 'mob',
          tid: mob.templateId,
          nm: mob.name,
          lv: mob.level,
          swing: 1.1,
        },
      ],
    });
    (client as any).applySnapshot({ t: 'snap', ents: [idleWire] });
    const mirrored = client.entities.get(mob.id)!;
    expect(mirrored.autoAttack).toBe(false);
    expect(mirrored.swingTimer).toBe(0);
  });
});

// Operator-set account flair (the [AI] mark + an official streamer's links). The
// wire keys `ai` and `slk` ARE the protocol, so pin both halves together: the REAL
// server emit (wireEntity) into the REAL client mirror (applySnapshot). Pinning only
// the decode (a hand-built wire record) would let the server rename or drop the key
// with every test still green, which is exactly the hole this closes.
describe('account flair over the wire', () => {
  const LINKS = {
    twitch: 'https://twitch.tv/someone',
    youtube: 'https://youtu.be/abc',
  };

  it('mirrors the AI mark and the streamer links onto another player client', () => {
    const sim = new Sim({ seed: 7, playerClass: 'warrior' });
    const e = sim.player;
    // What the server stamps on the entity once an operator sets the flair
    // (GameServer.applyAccountFlairLive; the wireStreamerLinks gate runs there).
    e.aiAccount = true;
    e.streamerLinks = { ...LINKS };

    const wire = wireEntity(e);
    expect(wire.ai).toBe(1); // the wire key is `ai`, encoded as 1 (sparse)
    expect(wire.slk).toEqual(LINKS); // the wire key is `slk`

    // A DIFFERENT player's client seeing this streamer in the world.
    const client = bareClient(e.id + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });
    const mirrored = client.entities.get(e.id)!;
    expect(mirrored.aiAccount).toBe(true);
    expect(mirrored.streamerLinks).toEqual(LINKS);
  });

  it('leaves an ordinary player unmarked, with neither key on the wire', () => {
    const sim = new Sim({ seed: 7, playerClass: 'warrior' });
    const e = sim.player;

    const wire = wireEntity(e);
    // Absent, not `ai: 0` / `slk: {}`: an ordinary player's identity record must be
    // byte-unchanged by this feature, or every entity on screen pays for it.
    expect(wire).not.toHaveProperty('ai');
    expect(wire).not.toHaveProperty('slk');

    const client = bareClient(e.id + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });
    const mirrored = client.entities.get(e.id)!;
    expect(mirrored.aiAccount).toBe(false);
    expect(mirrored.streamerLinks).toBeUndefined();
  });

  it('drops a hostile link at the client boundary even if one reached the wire', () => {
    const sim = new Sim({ seed: 7, playerClass: 'warrior' });
    const e = sim.player;
    // The server gates this twice (admin write + wireStreamerLinks), so this record
    // cannot occur in production. The point is that the CLIENT re-sanitizes anyway:
    // a link that survives to a client must never reach window.open.
    const wire = { ...wireEntity(e), slk: { twitch: 'javascript:alert(1)' } };

    const client = bareClient(e.id + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });
    expect(client.entities.get(e.id)!.streamerLinks).toBeUndefined();
  });
});

// Corpse harvest claims over the wire. The corpse picker
// (src/game/corpse_loot_availability.ts) reads mob.harvestClaimedBy; offline the
// Sim entity carries it, so online the same field must ride the sparse terse key
// `hcb` or the online picker keeps offering already-claimed corpses. Same pin
// shape as the account-flair suite above: the REAL server emit (wireEntity) into
// the REAL client mirror (applySnapshot), never a hand-built wire record alone.
describe('corpse harvest claim over the wire', () => {
  function deadWolfCorpse(id: number): ReturnType<typeof createMob> {
    const template = MOBS.forest_wolf;
    const mob = createMob(id, template, template.maxLevel, {
      x: 0,
      y: 0,
      z: 0,
    });
    mob.dead = true;
    return mob;
  }

  it('mirrors the claimer pid onto another player client via hcb', () => {
    const claimer = 42;
    const mob = deadWolfCorpse(9001);
    mob.harvestClaimedBy = claimer;

    const w = wireEntity(mob);
    expect(w.hcb).toBe(claimer);

    const client = bareClient(claimer + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    expect(client.entities.get(mob.id)!.harvestClaimedBy).toBe(claimer);
  });

  it('keeps an unclaimed corpse sparse: no hcb key, mirrored as null', () => {
    const mob = deadWolfCorpse(9002);

    const w = wireEntity(mob);
    // Absent, not `hcb: null`: an unclaimed corpse's record must be byte-unchanged
    // by this feature, so the per-entity delta cache keeps eliding it.
    expect(w).not.toHaveProperty('hcb');

    const client = bareClient(1);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    expect(client.entities.get(mob.id)!.harvestClaimedBy).toBeNull();
  });

  it('clears a stale mirrored claim when a later record arrives without hcb', () => {
    const mob = deadWolfCorpse(9003);
    mob.harvestClaimedBy = 42;

    const client = bareClient(1);
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(mob)] });
    expect(client.entities.get(mob.id)!.harvestClaimedBy).toBe(42);

    // Respawn clears the claim server-side (src/sim/mob/lifecycle.ts); the next
    // record simply omits hcb, and the mirror must reset, not keep the stale pid.
    mob.harvestClaimedBy = null;
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(mob)] });
    expect(client.entities.get(mob.id)!.harvestClaimedBy).toBeNull();
  });
});

describe('ledge climb over the wire (cl progress)', () => {
  function climbingPlayer(): {
    e: ReturnType<Sim['entities']['get']> & object;
  } {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Scaler');
    const e = sim.entities.get(pid)!;
    return { e };
  }

  it('quantizes the pull progress out and mirrors it 0..1 on the client', () => {
    const { e } = climbingPlayer();
    expect(wireEntity(e)).not.toHaveProperty('cl');

    e.climb = {
      from: { x: e.pos.x, y: e.pos.y, z: e.pos.z },
      to: { x: e.pos.x, y: e.pos.y + 2, z: e.pos.z + 0.5 },
      elapsed: 0.25,
      duration: 0.5,
    };
    expect(wireEntity(e).cl).toBe(50);
    // Just armed: still non-zero, so any client reads it as climbing.
    e.climb.elapsed = 0;
    expect(wireEntity(e).cl).toBe(1);
    // Nearly done: capped inside 99, never rounding to a falsy 0 or a lying 100.
    e.climb.elapsed = 0.499;
    expect(wireEntity(e).cl).toBe(99);

    e.climb.elapsed = 0.25;
    const client = bareClient(9);
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(e)] });
    const remote = client.entities.get(e.id)!;
    expect(remote.climbing).toBe(true);
    expect(remote.climbProgress).toBeCloseTo(0.5, 6);
  });

  it('clears the mirror when a later record arrives without cl', () => {
    const { e } = climbingPlayer();
    e.climb = {
      from: { x: e.pos.x, y: e.pos.y, z: e.pos.z },
      to: { x: e.pos.x, y: e.pos.y + 2, z: e.pos.z + 0.5 },
      elapsed: 0.1,
      duration: 0.5,
    };
    const client = bareClient(9);
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(e)] });
    expect(client.entities.get(e.id)!.climbing).toBe(true);

    e.climb = null; // the pull completed server-side
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(e)] });
    expect(client.entities.get(e.id)!.climbing).toBe(false);
    expect(client.entities.get(e.id)!.climbProgress).toBeUndefined();
  });

  it('mirrors active Vaulting Charge flight and clears when the leap is absent', () => {
    const { e } = climbingPlayer();
    expect(wireEntity(e)).not.toHaveProperty('lp');

    e.leap = {
      from: { x: e.pos.x, y: e.pos.y, z: e.pos.z },
      to: { x: e.pos.x + 8, y: e.pos.y, z: e.pos.z + 12 },
      elapsed: 0.1,
      duration: 0.5,
      apex: 4,
      landingAoe: { min: 1, max: 2, radius: 3 },
      abilityName: 'Vaulting Charge',
      abilityId: 'heroic_leap',
      school: 'physical',
    };
    expect(wireEntity(e).lp).toBe(1);

    const client = bareClient(9);
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(e)] });
    expect(client.entities.get(e.id)!.leaping).toBe(true);

    e.leap = null;
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(e)] });
    expect(client.entities.get(e.id)!.leaping).toBe(false);
  });
});

// Loot owner-lock lapse (FFA) over the wire. The rights-aware corpse picker
// (src/game/corpse_loot_availability.ts) reads mob.lootFfaTimer; offline the
// Sim entity carries the real countdown, so online the LAPSE must ride the
// sparse terse key `ffa` or a stranger's aged-out corpse stays unofferable
// forever (the old hardcoded Infinity mirror). Same pin shape as the hcb suite
// above: the REAL server emit into the REAL client mirror.
describe('loot FFA lapse over the wire', () => {
  const TAPPER = 42;

  function strangerCorpse(id: number, lootFfaTimer: number): ReturnType<typeof createMob> {
    const template = MOBS.forest_wolf;
    const mob = createMob(id, template, template.maxLevel, {
      x: 0,
      y: 0,
      z: 0,
    });
    mob.dead = true;
    mob.lootable = true;
    mob.corpseTimer = 45;
    mob.tappedById = TAPPER;
    // claimed: keeps the harvest arm closed so canOpen isolates loot rights
    mob.harvestClaimedBy = TAPPER;
    mob.lootFfaTimer = lootFfaTimer;
    mob.loot = { copper: 10, items: [{ itemId: 'wolf_fang', count: 1 }] };
    return mob;
  }

  it('a fresh owner-locked corpse stays sparse (no ffa key) and unofferable to a stranger', () => {
    const w = wireEntity(strangerCorpse(9101, 60));
    // Absent, not `ffa: 0`: a still-locked corpse's record must be byte-unchanged
    // by this feature, so the per-entity delta cache keeps eliding it.
    expect(w).not.toHaveProperty('ffa');

    const client = bareClient(1);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    const mirrored = client.entities.get(9101)!;
    expect(mirrored.lootFfaTimer).toBe(Infinity);
    expect(corpseLootAvailability(mirrored, 1).canOpen).toBe(false);
  });

  it('the lapse rides ffa:1, mirrors as lapsed, and reopens the picker for a stranger', () => {
    const w = wireEntity(strangerCorpse(9102, 0));
    expect(w.ffa).toBe(1);

    const client = bareClient(1);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    const mirrored = client.entities.get(9102)!;
    expect(corpseLootAvailability(mirrored, 1).canOpen).toBe(true);
    expect(corpseLootAvailability(mirrored, 1).hasLoot).toBe(true);
  });

  it('a record without the flag resets a stale mirrored lapse (respawn reuses the id)', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [wireEntity(strangerCorpse(9103, 0))],
    });
    expect(corpseLootAvailability(client.entities.get(9103)!, 1).canOpen).toBe(true);

    (client as any).applySnapshot({
      t: 'snap',
      ents: [wireEntity(strangerCorpse(9103, 60))],
    });
    expect(client.entities.get(9103)!.lootFfaTimer).toBe(Infinity);
    expect(corpseLootAvailability(client.entities.get(9103)!, 1).canOpen).toBe(false);
  });

  it('never emits ffa for a non-lootable entity even with a lapsed timer', () => {
    const template = MOBS.forest_wolf;
    const alive = createMob(9104, template, template.maxLevel, {
      x: 0,
      y: 0,
      z: 0,
    });
    alive.lootFfaTimer = 0;
    expect(wireEntity(alive)).not.toHaveProperty('ffa');
  });
});

// Corpse decay over the wire, the same shape as the ffa suite above: offline
// the Sim entity carries the real corpseTimer countdown, so online the DECAY
// must ride the sparse terse key `cd` or a self-scheduled rare's aged-out
// corpse (Grix the Tunnelking: a 15 to 30 minute respawnWindow far outlasts
// his 60s corpseTimer, see tests/respawn_policy.test.ts) stays a rendered,
// unclickable "stuck corpse" for the rest of the respawn wait, the reported
// bug entity_view_policy_core.ts's admission check now fixes.
describe('corpse decay over the wire', () => {
  function deadMob(id: number, corpseTimer: number): ReturnType<typeof createMob> {
    const template = MOBS.grix_the_tunnelking;
    const mob = createMob(id, template, template.maxLevel, {
      x: 0,
      y: 0,
      z: 0,
    });
    mob.dead = true;
    mob.corpseTimer = corpseTimer;
    mob.respawnTimer = 1800; // far outside the corpse window, like Grix's real one
    return mob;
  }

  it('a fresh corpse stays sparse (no cd key) while inside its loot window', () => {
    const w = wireEntity(deadMob(9201, 45));
    // Absent, not `cd: 0`: an undecayed corpse's record must be byte-unchanged
    // by this feature, so the per-entity delta cache keeps eliding it.
    expect(w).not.toHaveProperty('cd');

    const client = bareClient(1);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    expect(client.entities.get(9201)!.corpseTimer).toBeGreaterThan(0);
  });

  it('the decay rides cd:1 once the corpse window elapses, and mirrors as decayed', () => {
    const w = wireEntity(deadMob(9202, 0));
    expect(w.cd).toBe(1);

    const client = bareClient(1);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    expect(client.entities.get(9202)!.corpseTimer).toBeLessThanOrEqual(0);
  });

  it('a record without the flag resets a stale mirrored decay (respawn reuses the id)', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [wireEntity(deadMob(9203, 0))],
    });
    expect(client.entities.get(9203)!.corpseTimer).toBeLessThanOrEqual(0);

    (client as any).applySnapshot({
      t: 'snap',
      ents: [wireEntity(deadMob(9203, 45))],
    });
    expect(client.entities.get(9203)!.corpseTimer).toBeGreaterThan(0);
  });

  it('never emits cd for a live mob, even with a stale zero corpseTimer field', () => {
    const template = MOBS.forest_wolf;
    const alive = createMob(9204, template, template.maxLevel, {
      x: 0,
      y: 0,
      z: 0,
    });
    alive.corpseTimer = 0;
    expect(wireEntity(alive)).not.toHaveProperty('cd');
  });
});

describe('combat ratings over the wire', () => {
  it('mirrors Ranged Attack Power so online hunter attack-spell tooltips can scale', () => {
    const sim = new Sim({
      seed: 7,
      playerClass: 'hunter',
      autoEquip: true,
      world: WIRE_TEST_WORLD,
    });
    sim.setPlayerLevel(20);
    sim.tick();
    const e = sim.player;
    expect(e.rangedPower).toBeGreaterThan(0);

    const wire = wireEntity(e);
    expect(wire.rp).toBe(e.rangedPower);

    const client = bareClient(e.id + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [wire] });
    const mirrored = client.entities.get(e.id)!;
    expect(mirrored.rangedPower).toBe(e.rangedPower);
  });
});

// The static combat-rating/progression scalars (ap/sp/sh/crit/dodge/blk/bval/
// crat/hrat/hirat/xp/lxp/rxp/prk/copper/ddiff/adiff) used to ride the unconditional
// base self object every tick for every player, unlike every other heavy field
// on the same record. They now go through the same `maybe(...)` delta gate
// (server/game.ts), so an unchanged value elides from the wire entirely; the
// decoder (src/net/online.ts) falls back to the prior mirrored value instead
// of a hardcoded default when the key is absent.
describe('static combat-rating/progression scalars ride the delta gate', () => {
  const SCALAR_KEYS = [
    'ap',
    'sp',
    'sh',
    'crit',
    'dodge',
    'blk',
    'bval',
    'crat',
    'hrat',
    'hirat',
    'xp',
    'lxp',
    'rxp',
    'prk',
    'copper',
    'ddiff',
    'adiff',
    'udiff',
  ] as const;

  it('rides the first snapshot, elides once quiet, and resends only the field that actually moved', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 91, 'Ratings');
    const meta = server.sim.meta(session.pid)!;
    const p = server.sim.entities.get(session.pid)!;

    // A fresh session has an empty lastSent, so every one of these rides the
    // very first snapshot, same as every other maybe() delta key.
    broadcast(server);
    const first = lastSnap(fc.sent);
    for (const key of SCALAR_KEYS) {
      expect(first.self, `self.${key} missing from first snapshot`).toHaveProperty(key);
    }
    const client = bareClient(session.pid);
    (client as any).applySnapshot(first);
    expect(client.player.attackPower).toBe(p.attackPower);
    expect(client.player.critChance).toBe(p.critChance);
    expect(client.player.dodgeChance).toBe(p.dodgeChance);
    expect(client.copper).toBe(meta.copper);
    expect(client.xp).toBe(meta.xp);

    // The mechanism this PR adds: a second, no-op broadcast with nothing about
    // combat ratings or progression changed must OMIT every one of these keys
    // (fewer bytes built and shipped per player per tick), and applying that
    // delta-less snapshot must NOT reset the mirrored values to a default.
    fc.sent.length = 0;
    broadcast(server);
    const quiet = lastSnap(fc.sent);
    for (const key of SCALAR_KEYS) {
      expect(quiet.self, `self.${key} resent although unchanged`).not.toHaveProperty(key);
    }
    (client as any).applySnapshot(quiet);
    expect(client.player.attackPower).toBe(p.attackPower);
    expect(client.player.critChance).toBe(p.critChance);
    expect(client.player.dodgeChance).toBe(p.dodgeChance);
    expect(client.copper).toBe(meta.copper);
    expect(client.xp).toBe(meta.xp);

    // A real gear change bumps attackPower: only `ap` rides on the next
    // snapshot, proving the gate detects a genuine change precisely (not just
    // that it stays quiet), while every other scalar in the cohort keeps eliding.
    p.attackPower += 25;
    fc.sent.length = 0;
    broadcast(server);
    const changed = lastSnap(fc.sent);
    expect(changed.self.ap).toBe(p.attackPower);
    for (const key of SCALAR_KEYS) {
      if (key === 'ap') continue;
      expect(changed.self, `self.${key} resent although unchanged`).not.toHaveProperty(key);
    }
    (client as any).applySnapshot(changed);
    expect(client.player.attackPower).toBe(p.attackPower);
  });
});

describe('delta snapshots', () => {
  let server: GameServer;
  let fc: FakeClient;
  let session: ClientSession;

  beforeEach(() => {
    server = new GameServer();
    fc = fakeWs();
    session = joinServer(server, fc, 1, 'Testa');
  });

  it('first snapshot carries the full self state', () => {
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap).not.toBeNull();
    // a fresh session has an empty lastSent, so EVERY maybe() delta key rides the
    // first snapshot (even the null-valued ones like party/trade/bank); every
    // key in ALL_DELTA_KEYS
    for (const key of DENSE_DELTA_KEYS) {
      expect(snap.self, `self.${key} missing from first snapshot`).toHaveProperty(key);
    }
    expect(snap.self.party).toBeNull();
    expect(snap.self.trade).toBeNull();
    expect(Array.isArray(snap.self.inv)).toBe(true);
    expect(Array.isArray(snap.ents)).toBe(true);
  });

  it('round-trips lifetime played time minute-quantized on ptime', () => {
    // The encoder floors to whole minutes (still in seconds on the wire) so
    // the serialized form only changes about once a minute and the delta gate
    // drops the key from every other tick; the decoder mirrors it verbatim.
    const meta = server.sim.players.get(session.pid)!;
    meta.totalPlayedSeconds = 3725; // 1h 2m 5s baseline, sim.time still ~0
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.ptime).toBe(3720);

    const client = bareClient(session.pid);
    (client as unknown as SnapshotApplier).applySnapshot(snap);
    expect(client.playtimeSeconds).toBe(3720);

    // Unchanged within the same minute: the next snapshot omits the key, and
    // the delta-guarded decode keeps the prior mirror instead of wiping it.
    broadcast(server);
    const snap2 = lastSnap(fc.sent);
    expect(snap2.self).not.toHaveProperty('ptime');
    (client as unknown as SnapshotApplier).applySnapshot(snap2);
    expect(client.playtimeSeconds).toBe(3720);

    // The elapsed-session arm: once the sim clock crosses the next whole
    // minute the quantized value re-ships and tracks the live total.
    (server.sim as { time: number }).time += 61;
    broadcast(server);
    const snap3 = lastSnap(fc.sent);
    expect(snap3.self.ptime).toBe(3780);
    (client as unknown as SnapshotApplier).applySnapshot(snap3);
    expect(client.playtimeSeconds).toBe(3780);

    // Cross-host display agreement, pinned ABSOLUTELY on both sides (3725s
    // baseline + 61s session = 1h 3m): the offline formula serves unfloored
    // seconds while the online mirror is minute-quantized, and the sheet's
    // minute-flooring parts split must render both identically. The offline
    // arm anchors on the session's own meta (not Sim.primary, which is only
    // coincidentally the same character in this harness), and the literal
    // expectation keeps the pin decisive inside this file even if
    // playtimeParts itself regresses.
    expect(playtimeParts(client.playtimeSeconds)).toEqual({
      days: 0,
      hours: 1,
      minutes: 3,
    });
    expect(playtimeParts(livePlaytimeSeconds(meta, server.sim.time))).toEqual({
      days: 0,
      hours: 1,
      minutes: 3,
    });
  });

  it('round-trips the Hunter reactive window as remaining seconds', () => {
    const player = server.sim.entities.get(session.pid)!;
    player.overpowerUntil = server.sim.time + 4.25;

    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.opUntil).toBe(1);
    expect(snap.self.opRem).toBe(4.25);

    const client = bareClient(session.pid, { playerClass: 'hunter' });
    const now = vi.spyOn(performance, 'now').mockReturnValue(10_000);
    (client as unknown as SnapshotApplier).applySnapshot(snap);
    expect(client.reactiveAbilityWindowRemaining('mongoose_bite')).toBe(4.25);
    expect(client.reactiveAbilityWindowRemaining('another_ability')).toBe(0);
    now.mockReturnValue(12_500);
    expect(client.reactiveAbilityWindowRemaining('mongoose_bite')).toBe(1.75);
    now.mockReturnValue(14_250);
    expect(client.reactiveAbilityWindowRemaining('mongoose_bite')).toBe(0);

    const releaseSnapshot = structuredClone(snap);
    delete releaseSnapshot.self.opRem;
    (client as unknown as SnapshotApplier).applySnapshot(releaseSnapshot);
    expect(client.reactiveAbilityWindowRemaining('mongoose_bite')).toBe(0);

    player.overpowerUntil = -1;
    broadcast(server);
    const expiredSnapshot = lastSnap(fc.sent);
    expect(expiredSnapshot.self.opUntil).toBe(0);
    expect(expiredSnapshot.self.opRem).toBe(0);
    (client as unknown as SnapshotApplier).applySnapshot(expiredSnapshot);
    expect(client.reactiveAbilityWindowRemaining('mongoose_bite')).toBe(0);
    now.mockRestore();
  });

  it('mirrors account-wide cosmetic unlocks from self snapshots', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const joined = server.join(fc.ws, 1, 1, 'Cosmetic', 'warrior', null, false, {
      accountCosmetics: {
        completedQuestIds: ['q_aldrics_fallen_star'],
        mechChromaIds: ['amber_crimson'],
        weaponSkinIds: [],
        weaponSkinLoadout: {},
        mountSkinIds: [],
        collectibleMountSkinIds: [],
      },
    });
    if ('error' in joined) throw new Error(joined.error);
    const session = joined;
    session.blockListLoaded = true;
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.cosmetics).toEqual({
      completedQuestIds: ['q_aldrics_fallen_star'],
      mechChromaIds: ['amber_crimson'],
      weaponSkinIds: [],
      weaponSkinLoadout: {},
      mountSkinIds: [],
      collectibleMountSkinIds: [],
    });

    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.accountCosmetics).toEqual({
      completedQuestIds: ['q_aldrics_fallen_star'],
      mechChromaIds: ['amber_crimson'],
      weaponSkinIds: [],
      weaponSkinLoadout: {},
      mountSkinIds: [],
      collectibleMountSkinIds: [],
    });
  });

  it('mirrors live cosmetic appearance catalog through snapshots', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const joined = server.join(fc.ws, 1, 1, 'Mechlive', 'shaman', null);
    if ('error' in joined) throw new Error(joined.error);
    const session = joined;
    session.blockListLoaded = true;
    server.sim.setPlayerSkin(session.pid, 0, 'mech');

    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.cat).toBe('mech');

    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.player.skinCatalog).toBe('mech');
  });

  it('omits unchanged heavy fields from subsequent snapshots', () => {
    broadcast(server);
    fc.sent.length = 0;
    server.sim.tick();
    broadcast(server);
    const snap = lastSnap(fc.sent);
    // This single-tick test stays on the decay-safe subset: cds and the timer-backed
    // keys (delve/arena timers, delveDaily) can re-emit after a real sim.tick(), so the
    // widened all-27 omission is proven by the no-op re-broadcast test instead.
    for (const key of DELTA_KEYS) {
      expect(snap.self, `self.${key} resent although unchanged`).not.toHaveProperty(key);
    }
    // the always-on fields are still present every snapshot. xp/copper moved
    // behind the delta gate alongside the rest of the static combat-rating/
    // progression cohort (server/game.ts), so they are no longer in this list.
    for (const key of ['x', 'z', 'hp', 'mhp', 'res', 'gcd', 'pcd', 'swing', 'swingOff', 'target']) {
      expect(snap.self).toHaveProperty(key);
    }
    // xp/copper are unchanged since the first broadcast, so they delta-elide here.
    for (const key of ['xp', 'copper']) {
      expect(snap.self, `self.${key} resent although unchanged`).not.toHaveProperty(key);
    }
  });

  it('mirrors the swing timer to the online client for the swing-timer HUD bar', () => {
    const player = server.sim.entities.get(session.pid)!;
    player.swingTimer = 1.7;
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.swing).toBeCloseTo(1.7, 1);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.player.swingTimer).toBeCloseTo(1.7, 1);
  });

  it('mirrors the off-hand swing timer and weapon for the melee-weaving HUD bar; dualWielding is derived client-side', () => {
    const player = server.sim.entities.get(session.pid)!;
    player.dualWielding = true;
    player.offhandWeapon = { min: 3, max: 6, speed: 1.8 };
    player.offhandSwingTimer = 0.9;
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.swingOff).toBeCloseTo(0.9, 1);
    expect(snap.self.offhandWeapon).toMatchObject({ speed: 1.8 });
    // dualWielding rides no wire key of its own: it is always exactly
    // offhandWeapon !== null (src/sim/entity.ts), so it is absent from the
    // wire and derived by applySelfCombatScalars instead.
    expect(snap.self).not.toHaveProperty('dualWielding');
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.player.offhandSwingTimer).toBeCloseTo(0.9, 1);
    expect(client.player.dualWielding).toBe(true);
    expect(client.player.offhandWeapon).toMatchObject({ speed: 1.8 });
  });

  it('clears a mirrored off-hand weapon back to null when it is unequipped, and re-derives dualWielding false', () => {
    const player = server.sim.entities.get(session.pid)!;
    player.dualWielding = true;
    player.offhandWeapon = { min: 3, max: 6, speed: 1.8 };
    broadcast(server);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.player.offhandWeapon).not.toBeNull();
    expect(client.player.dualWielding).toBe(true);

    player.dualWielding = false;
    player.offhandWeapon = null;
    broadcast(server);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.player.offhandWeapon).toBeNull();
    expect(client.player.dualWielding).toBe(false);
  });

  it('mirrors the shared potion cooldown to the online client for the action-bar swipe', () => {
    const player = server.sim.entities.get(session.pid)!;
    player.potionCdRemaining = 95.5;
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.pcd).toBeCloseTo(95.5, 1);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.player.potionCdRemaining).toBeCloseTo(95.5, 1);
  });

  it('includes live aura and movement diagnostics in admin online rows', () => {
    const druidServer = new GameServer();
    const fc = fakeWs();
    const druid = joinServer(druidServer, fc, 10, 'Newkali', 'druid');
    const player = druidServer.sim.entities.get(druid.pid)!;
    druidServer.sim.setPlayerLevel(20, druid.pid);
    player.resource = player.maxResource;

    druidServer.sim.castAbility('travel_form', druid.pid);
    druidServer.sim.tick();
    // Every shift now grants the baseline Loping Stride burst (60% for 3 sec,
    // combat/druid_engines.ts); this row reads the FORM's own speed, so shed it.
    player.auras = player.auras.filter((aura) => aura.id !== 'loping_stride');

    const row = druidServer.liveSessions().find((p) => p.characterId === 10)!;
    expect(row.moveSpeedMultiplier).toBeCloseTo(1.4);
    expect(row.runSpeed).toBeCloseTo(9.8);
    expect(row.swimming).toBe(false);
    expect(row.auras).toContainEqual(
      expect.objectContaining({
        id: 'travel_form',
        name: 'Fleet Form',
        kind: 'form_travel',
        value: 1.4,
      }),
    );
  });

  it('sell command forwards bounded stack quantities', () => {
    const player = server.sim.entities.get(session.pid)!;
    const vendor = [...server.sim.entities.values()].find((e) => e.templateId === 'trader_wilkes')!;
    player.pos = { ...vendor.pos, x: vendor.pos.x + 2 };
    player.prevPos = { ...player.pos };
    server.sim.addItem('wolf_fang', 5, session.pid);

    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'sell', item: 'wolf_fang', count: 3 }),
    );

    expect(server.sim.meta(session.pid)?.copper).toBe(12);
    expect(server.sim.countItem('wolf_fang', session.pid)).toBe(2);

    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'sell', item: 'wolf_fang', count: 99 }),
    );

    expect(server.sim.meta(session.pid)?.copper).toBe(20);
    expect(server.sim.countItem('wolf_fang', session.pid)).toBe(0);
  });

  it('discard command mirrors inventory and quest progress changes', () => {
    const meta = server.sim.meta(session.pid)!;
    meta.questLog.set('q_widows', {
      questId: 'q_widows',
      counts: [10, 0],
      state: 'active',
    });
    server.sim.addItem('widow_venom_sac', 6, session.pid);
    broadcast(server);
    fc.sent.length = 0;

    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'discard',
        item: 'widow_venom_sac',
        count: 2,
      }),
    );
    broadcast(server);

    expect(server.sim.countItem('widow_venom_sac', session.pid)).toBe(4);
    expect(meta.questLog.get('q_widows')).toMatchObject({
      counts: [10, 4],
      state: 'active',
    });
    const snap = lastSnap(fc.sent);
    // The wire mirrors the whole inventory (starter rations included); pin the
    // discarded stack's mirrored count.
    expect(snap.self.inv.filter((s: { itemId: string }) => s.itemId === 'widow_venom_sac')).toEqual(
      [{ itemId: 'widow_venom_sac', count: 4 }],
    );
    expect(snap.self.qlog).toEqual([{ questId: 'q_widows', counts: [10, 4], state: 'active' }]);
  });

  it('echoes the last processed input sequence in self snapshots', () => {
    server.handleMessage(session, JSON.stringify({ t: 'input', seq: 7, mi: { f: 1 } }));
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect({
      ack: snap.self.ack,
      ...('ackCt' in snap.self ? { ackCt: snap.self.ackCt } : {}),
    }).toEqual({ ack: 7 });
    expect(snap.self).not.toHaveProperty('rpx');
    expect(snap.self).not.toHaveProperty('rpy');
    expect(snap.self).not.toHaveProperty('rpz');
    expect(snap.self).not.toHaveProperty('rpf');
    expect(snap.self).not.toHaveProperty('ovE');
    expect(snap.self).not.toHaveProperty('ovA');
    expect(snap.self).not.toHaveProperty('msm');

    server.handleMessage(session, JSON.stringify({ t: 'input', seq: 6, mi: { f: 0 } }));
    fc.sent.length = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).self.ack).toBe(7);
  });

  it("folds a seq-bearing 'target' command into the same input ack, beside its target echo", () => {
    // The online mirror's pending-target echo (src/net/target_echo.ts) reads a
    // covering ack as "this snapshot was built after my command", so the
    // command's seq must ride the one high-water the movement frames use.
    const other = joinServer(server, fakeWs(), 2, 'Other', 'mage');
    server.handleMessage(session, JSON.stringify({ t: 'input', seq: 7, mi: { f: 1 } }));
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'target', id: other.pid, seq: 8 }),
    );
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.ack).toBe(8);
    expect(snap.self.target).toBe(other.pid);

    // A refused target (an unknown id) is still acked: the mirror then adopts
    // the server's unchanged value from that very snapshot.
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'target', id: 424242, seq: 9 }));
    fc.sent.length = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).self.ack).toBe(9);
    expect(lastSnap(fc.sent).self.target).toBe(other.pid);

    // A seq-less 'target' (an older client) leaves the high-water alone.
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'target', id: null }));
    fc.sent.length = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).self.ack).toBe(9);
    expect(lastSnap(fc.sent).self.target).toBeNull();
  });

  it("acks a lane-dropped 'target' command without running it, so the mirror yields to the server", () => {
    // The fold sits at receipt, ahead of the lane verdict: a command the flood
    // defense drops still advances the ack, and the client's hold then adopts
    // the server's unchanged target from that snapshot (a command that never
    // ran has no other correct outcome). Pinned by stubbing the lane verdict.
    const other = joinServer(server, fakeWs(), 2, 'Other', 'mage');
    // biome-ignore lint/suspicious/noExplicitAny: consumeLane is a private dispatcher method
    const priv = server as any;
    const realConsumeLane = priv.consumeLane;
    priv.consumeLane = (s: unknown, lane: string, nowSec: number) =>
      lane === 'command' ? false : realConsumeLane.call(server, s, lane, nowSec);
    try {
      server.handleMessage(
        session,
        JSON.stringify({ t: 'cmd', cmd: 'target', id: other.pid, seq: 12 }),
      );
    } finally {
      priv.consumeLane = realConsumeLane;
    }
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.ack).toBe(12);
    expect(snap.self.target).toBeNull();
  });

  it('adds the consumed client tick beside the legacy ack only for movement v2', () => {
    const v2Server = new GameServer();
    const v2Client = fakeWs();
    const v2Session = joinServer(v2Server, v2Client, 2, 'Ticked', 'warrior', {
      movementWireVersion: 2,
    });
    const meta = v2Server.sim.meta(v2Session.pid)!;
    const entity = v2Server.sim.entities.get(v2Session.pid)!;
    const facingBeforeArrival = entity.facing;
    const lastInputAtBeforeArrival = v2Session.lastInputAt;
    v2Server.handleMessage(
      v2Session,
      JSON.stringify({ t: 'input', seq: 4, ct: 0, mi: { f: 1 }, facing: 0.25 }),
    );

    expect(meta.moveInput.forward).toBe(false);
    expect(entity.facing).toBe(facingBeforeArrival);
    expect(v2Session.lastInputAt).toBe(lastInputAtBeforeArrival);
    consumeMovementFramesV2(v2Server.sim, [v2Session]);
    expect(meta.moveInput.forward).toBe(true);
    expect(entity.facing).toBe(0.25);
    expect(v2Session.lastConsumedCt).toBe(0);
    expect(v2Session.lastInputAt).toBe(v2Server.sim.time);
    v2Server.sim.tick();
    entity.pos.x = 1 / 3;
    entity.pos.y = 2 / 3;
    entity.pos.z = 4 / 3;
    entity.facing = Math.PI / 7;
    updateMovementOverrideEpochs(v2Server.sim, [v2Session]);
    broadcast(v2Server);
    const self = lastSnap(v2Client.sent).self;

    expect({
      ack: self.ack,
      ackCt: self.ackCt,
      rpx: self.rpx,
      rpy: self.rpy,
      rpz: self.rpz,
      rpf: self.rpf,
      ovE: self.ovE,
    }).toEqual({
      ack: 4,
      ackCt: 0,
      rpx: 1 / 3,
      rpy: 2 / 3,
      rpz: 4 / 3,
      rpf: Math.PI / 7,
      ovE: 0,
    });
    expect(self).not.toHaveProperty('msm');
    expect({ x: self.x, y: self.y, z: self.z, f: self.f }).toEqual({
      x: 0.33,
      y: 0.67,
      z: 1.33,
      f: 0.45,
    });

    const client = bareClient(v2Session.pid, { movementWireVersion: 2 });
    client.reconMoveSpeedMult = 2;
    (client as any).applySnapshot(lastSnap(v2Client.sent));
    expect({
      x: client.reconAuthoritativeX,
      y: client.reconAuthoritativeY,
      z: client.reconAuthoritativeZ,
      previousFacing: client.reconPreviousAuthoritativeFacing,
      facing: client.reconAuthoritativeFacing,
      ackCt: client.reconAckClientTick,
      epoch: client.reconOverrideEpoch,
      active: client.reconOverrideActive,
      moveSpeedMult: client.reconMoveSpeedMult,
    }).toEqual({
      x: 1 / 3,
      y: 2 / 3,
      z: 4 / 3,
      previousFacing: Math.PI / 7,
      facing: Math.PI / 7,
      ackCt: 0,
      epoch: 0,
      active: false,
      moveSpeedMult: 1,
    });
    expect(client.player.pos).toEqual({ x: 0.33, y: 0.67, z: 1.33 });
    expect(client.player.petAutoSkill).toBe(false);

    entity.auras.push({
      id: 'test_root',
      name: 'Root',
      kind: 'root',
      remaining: 1,
      duration: 1,
      value: 0,
      sourceId: entity.id,
      school: 'physical',
    });
    updateMovementOverrideEpochs(v2Server.sim, [v2Session]);
    v2Client.sent.length = 0;
    broadcast(v2Server);
    expect(lastSnap(v2Client.sent).self).toMatchObject({ ovE: 1, ovA: 1 });

    entity.auras.push({
      id: 'test_speed',
      name: 'Speed',
      kind: 'buff_speed',
      remaining: 1,
      duration: 1,
      value: 1.5,
      sourceId: entity.id,
      school: 'physical',
    });
    updateMovementOverrideEpochs(v2Server.sim, [v2Session]);
    v2Client.sent.length = 0;
    broadcast(v2Server);
    const spedSelf = lastSnap(v2Client.sent).self;
    expect(spedSelf.msm).toBe(1.5);
    (client as any).applySnapshot(lastSnap(v2Client.sent));
    expect(client.reconMoveSpeedMult).toBe(1.5);
  });

  it('omits movement reconciliation fields from a spectating v2 self record', () => {
    const spectateServer = new GameServer();
    const moderatorWs = fakeWs();
    const targetWs = fakeWs();
    const moderator = joinServer(spectateServer, moderatorWs, 4, 'Moderator', 'warrior', {
      movementWireVersion: 2,
    });
    const target = joinServer(spectateServer, targetWs, 5, 'Observed');
    (spectateServer as any).enterSpectate(moderator, target);
    moderatorWs.sent.length = 0;

    broadcast(spectateServer);

    const self = lastSnap(moderatorWs.sent).self;
    expect(self.id).toBe(target.pid);
    for (const key of ['rpx', 'rpy', 'rpz', 'rpf', 'ackCt', 'ovE', 'ovA', 'msm']) {
      expect(self).not.toHaveProperty(key);
    }
  });

  it.each([
    ['unreleased corpse', true, false, false, false],
    ['released ghost', true, true, false, true],
    ['stunned player', false, false, true, false],
  ] as const)(
    'applies v2 facing guards at consumption for a %s',
    (_name, dead, ghost, stunned, appliesFacing) => {
      const facingServer = new GameServer();
      const facingClient = fakeWs();
      const facingSession = joinServer(
        facingServer,
        facingClient,
        3,
        `Facing ${_name}`,
        'warrior',
        {
          movementWireVersion: 2,
        },
      );
      const entity = facingServer.sim.entities.get(facingSession.pid)!;
      entity.facing = 0.25;
      entity.dead = dead;
      entity.ghost = ghost;
      if (stunned) {
        entity.auras.push({
          id: 'test_stun',
          name: 'Test Stun',
          kind: 'stun',
          remaining: 5,
          duration: 5,
          value: 0,
          sourceId: entity.id,
          school: 'physical',
        } satisfies Aura);
      }

      facingServer.handleMessage(
        facingSession,
        JSON.stringify({ t: 'input', seq: 1, ct: 0, mi: {}, facing: 1.25 }),
      );
      consumeMovementFramesV2(facingServer.sim, [facingSession]);

      expect(entity.facing).toBe(appliesFacing ? 1.25 : 0.25);
    },
  );

  it('turns echoed input acks into client latency samples', () => {
    const client = bareClient(1);
    const first = {
      id: 1,
      k: 'player',
      tid: 'player',
      nm: 'Testa',
      lv: 1,
      x: 0,
      y: 0,
      z: 0,
      f: 0,
      hp: 100,
      mhp: 100,
    };
    (client as any).pendingInputSeqSentAt.set(1, 100);
    (client as any).pendingInputSeqSentAt.set(2, 140);

    const oldPerf = (globalThis as any).performance;
    (globalThis as any).performance = { now: () => 200 };
    try {
      (client as any).applySnapshot({
        t: 'snap',
        ents: [],
        self: { ...first, ack: 2 },
      });
    } finally {
      (globalThis as any).performance = oldPerf;
    }

    expect(client.consumeInputEchoSamples()).toEqual([100, 60]);
    expect(client.consumeInputEchoSamples()).toEqual([]);
  });

  it('snaps a dead mob to its respawn pose instead of interpolating from the corpse', () => {
    const client = bareClient(1);
    const corpse = {
      id: 99,
      k: 'mob',
      tid: 'forest_wolf',
      nm: 'Forest Wolf',
      lv: 1,
      x: 0,
      y: 0,
      z: 0,
      f: 0,
      hp: 0,
      mhp: 45,
      dead: true,
      h: true,
    };
    const respawned = {
      id: 99,
      tid: 'forest_wolf',
      nm: 'Forest Wolf',
      lv: 1,
      x: 10,
      y: 0,
      z: 0,
      f: 0,
      hp: 45,
      mhp: 45,
      dead: false,
      h: true,
    };

    const oldPerf = (globalThis as any).performance;
    (globalThis as any).performance = { now: () => 100 };
    try {
      (client as any).applySnapshot({ t: 'snap', ents: [corpse] });
      (globalThis as any).performance = { now: () => 125 };
      (client as any).applySnapshot({ t: 'snap', ents: [respawned] });
    } finally {
      (globalThis as any).performance = oldPerf;
    }

    const mob = client.entities.get(99)!;
    expect(mob.dead).toBe(false);
    expect(mob.pos.x).toBe(10);
    expect(mob.prevPos).toEqual(mob.pos);
  });

  it('resends a heavy field once it changes', () => {
    broadcast(server);
    fc.sent.length = 0;
    server.sim.addItem('baked_bread', 2, session.pid);
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self).toHaveProperty('inv');
    expect(snap.self.inv.some((s: any) => s.itemId === 'baked_bread')).toBe(true);
    expect(snap.self).not.toHaveProperty('qlog');
    expect(snap.self).not.toHaveProperty('stats');
  });

  it('flushes mage row picks in the next heavy self snapshot', () => {
    const mageServer = new GameServer();
    const mageFc = fakeWs();
    const mage = joinServer(mageServer, mageFc, 9, 'Rowwire', 'mage');
    mageServer.sim.setPlayerLevel(5, mage.pid);

    broadcast(mageServer);
    const client = bareClient(mage.pid, { playerClass: 'mage' });
    (client as any).applySnapshot(lastSnap(mageFc.sent));
    mageFc.sent.length = 0;
    broadcast(mageServer);
    expect(lastSnap(mageFc.sent).self).not.toHaveProperty('tal');

    mageFc.sent.length = 0;
    mageServer.handleMessage(
      mage,
      JSON.stringify({
        t: 'cmd',
        cmd: 'selectTalentRow',
        level: 5,
        optionId: 'mag_r5_ice_floes',
      }),
    );
    broadcast(mageServer);

    const snap = lastSnap(mageFc.sent);
    expect(snap.self.tal.alloc).toEqual({
      spec: null,
      rows: { 5: 'mag_r5_ice_floes' },
    });
    (client as any).applySnapshot(snap);
    expect(client.talents).toEqual({
      spec: null,
      rows: { 5: 'mag_r5_ice_floes' },
    });
  });

  it('resends equip + inv on the next snapshot after an online unequip', () => {
    // A fresh warrior starts with worn_sword equipped in mainhand (its class
    // startWeapon). unequipItem returns the piece to bags via the sim's
    // addItemSilent, which (unlike the addItem/removeItem hub) does NOT bump
    // PlayerMeta.wireRev and emits only a log event, so the gated equip/inv block
    // is resent promptly only because unequip_item is a HEAVY_SELF_CMD. Without
    // that the client would show the item still equipped (and missing from bags)
    // until the ~2 s staggered safety refresh.
    const client = bareClient(session.pid);
    expect(server.sim.meta(session.pid)!.equipment.mainhand).toBe('worn_sword');

    // Flush the first full snapshot to the client so it has the equipped state,
    // then confirm the heavy block is quiet: with the gate on, a no-op
    // re-broadcast omits equip/inv (the staggered refresh is not due this tick),
    // so any later resend is the command dirtying the session, not the refresh.
    broadcast(server);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.equipment.mainhand).toBe('worn_sword');
    fc.sent.length = 0;
    broadcast(server);
    const quiet = lastSnap(fc.sent);
    expect(quiet.self).not.toHaveProperty('equip');
    expect(quiet.self).not.toHaveProperty('inv');

    // Unequip the mainhand and broadcast once: the very next snapshot must carry
    // the updated equip + inv, not wait for the safety refresh.
    fc.sent.length = 0;
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'unequip_item', slot: 'mainhand' }),
    );
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self).toHaveProperty('equip');
    expect(snap.self).toHaveProperty('inv');
    expect(snap.self.equip.mainhand).toBeUndefined();
    expect(snap.self.inv.some((s: any) => s.itemId === 'worn_sword')).toBe(true);

    // and it round-trips: the client mirror clears the slot and shows it in bags.
    (client as any).applySnapshot(snap);
    expect(client.equipment.mainhand).toBeUndefined();
    expect(client.inventory.some((s) => s.itemId === 'worn_sword')).toBe(true);
  });

  it('instance payloads (masterwork and legacy quality) ride the inv snapshot verbatim', () => {
    // Back-compat over the wire: the server sends the live
    // meta.inventory wholesale, so a masterwork copy's full payload (signer,
    // enchant marker, rolled.masterwork plus baked stats) and a legacy copy's
    // rolled.quality must both arrive on the client mirror byte-identical.
    // A future snapshot serializer that field-picks the instance would red
    // here before it could strip either generation.
    const masterwork = {
      signer: 'Testa',
      enchant: 'enchant_chest_stamina',
      rolled: { masterwork: true, stats: { int: 2, spi: 1 } },
    };
    const legacy = { signer: 'Oldhand', rolled: { quality: 'rare' as const } };
    server.sim.addItemInstance('eastbrook_ritual_vestments', masterwork, session.pid);
    server.sim.addItemInstance('apprentice_staff', legacy, session.pid);

    broadcast(server);
    const snap = lastSnap(fc.sent);
    const wireMw = snap.self.inv.find((s: any) => s.itemId === 'eastbrook_ritual_vestments');
    const wireLegacy = snap.self.inv.find((s: any) => s.itemId === 'apprentice_staff');
    expect(wireMw?.instance).toEqual(masterwork);
    expect(wireLegacy?.instance).toEqual(legacy);

    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(
      client.inventory.find((s) => s.itemId === 'eastbrook_ritual_vestments')?.instance,
    ).toEqual(masterwork);
    expect(client.inventory.find((s) => s.itemId === 'apprentice_staff')?.instance).toEqual(legacy);
  });

  it('a counted identical-payload stack rides the inv snapshot as one slot', () => {
    // Three byte-equal signed grants merge server-side into a single count-3
    // slot; wolf_fang is a material, so the legacy premium signer moves off
    // the instance payload and into the exact per-unit composition
    // (material_stack.ts normalizeMaterialStack) as source.signer; no
    // gatherer is invented, signer and gatherer are distinct concepts
    // (material_sources.ts). The wire and the client mirror must both carry
    // the composition intact (a mirror that re-split or dropped either would
    // red here).
    const signed = { signer: 'Testa' };
    for (let i = 0; i < 3; i++) server.sim.addItemInstance('wolf_fang', signed, session.pid);

    broadcast(server);
    const snap = lastSnap(fc.sent);
    const wireSlots = snap.self.inv.filter((s: any) => s.itemId === 'wolf_fang');
    expect(wireSlots).toHaveLength(1);
    expect(wireSlots[0].count).toBe(3);
    expect(wireSlots[0].instance).toBeUndefined();
    expect(wireSlots[0].materialSources).toEqual([{ count: 3, source: signed }]);

    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    const mirrored = client.inventory.filter((s) => s.itemId === 'wolf_fang');
    expect(mirrored).toHaveLength(1);
    expect(mirrored[0].count).toBe(3);
    expect(mirrored[0].instance).toBeUndefined();
    expect(mirrored[0].materialSources).toEqual([{ count: 3, source: signed }]);
  });

  it('mirrors vendor buyback deltas to the client', () => {
    const wilkes = [...server.sim.entities.values()].find((e) => e.templateId === 'trader_wilkes')!;
    const player = server.sim.entities.get(session.pid)!;
    player.pos.x = wilkes.pos.x + 2;
    player.pos.z = wilkes.pos.z;
    player.prevPos = { ...player.pos };
    server.sim.addItem('apprentice_staff', 1, session.pid);
    broadcast(server);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.vendorBuyback).toEqual([]);
    expect(client.consumeInventoryChanged()).toBe(true);

    fc.sent.length = 0;
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'sell', item: 'apprentice_staff' }),
    );
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self).toHaveProperty('buyback');
    expect(snap.self.buyback).toEqual([{ itemId: 'apprentice_staff', count: 1 }]);

    const buybackOnly = { ...snap, self: { ...snap.self } };
    delete buybackOnly.self.inv;
    (client as any).applySnapshot(buybackOnly);
    expect(client.vendorBuyback).toEqual([{ itemId: 'apprentice_staff', count: 1 }]);
    expect(client.consumeInventoryChanged()).toBe(true);
  });

  it('quest commands force a quest-state resync even when rejected', () => {
    broadcast(server);
    fc.sent.length = 0;
    // unknown quest: the sim rejects it and quest state does not change, but
    // the next snapshot must still carry quest fields so stale client UI
    // converges back to the server's truth
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'accept', quest: 'no_such_quest' }),
    );
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self).toHaveProperty('qlog');
    expect(snap.self).toHaveProperty('qdone');
    expect(snap.self).not.toHaveProperty('inv');
  });

  it('rejected distant quest accepts resync the authoritative quest state', () => {
    broadcast(server);
    fc.sent.length = 0;
    const player = server.sim.entities.get(session.pid)!;
    player.pos.x = 0;
    player.pos.z = -40;

    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'accept', quest: 'q_wolves' }));
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.qlog).toEqual([]);
    expect(snap.self.qdone).toEqual([]);
  });

  it('dev quest completion resyncs qlog and qdone', () => {
    const previous = process.env.ALLOW_DEV_COMMANDS;
    process.env.ALLOW_DEV_COMMANDS = '1';
    try {
      broadcast(server);
      fc.sent.length = 0;

      server.handleMessage(
        session,
        JSON.stringify({
          t: 'cmd',
          cmd: 'dev_complete_quest',
          quest: 'q_wolves',
        }),
      );
      broadcast(server);

      const snap = lastSnap(fc.sent);
      expect(snap.self).toHaveProperty('qlog');
      expect(snap.self).toHaveProperty('qdone');
      expect(snap.self.qlog).toEqual([]);
      expect(snap.self.qdone).toContain('q_wolves');
    } finally {
      if (previous === undefined) delete process.env.ALLOW_DEV_COMMANDS;
      else process.env.ALLOW_DEV_COMMANDS = previous;
    }
  });

  it('a self-starting world quest dirties and round-trips its heavy self state', () => {
    const quest = WORLD_QUESTS.find((candidate) => candidate.objective.type === 'kill');
    if (!quest || quest.objective.type !== 'kill') {
      throw new Error('Expected kill world quest fixture');
    }
    const targetMobId = quest.objective.targetMobId;
    broadcast(server);
    fc.sent.length = 0;
    server.sim.setPlayerLevel(quest.minLevel, session.pid);
    server.sim.utcDay = '2026-08-31';
    server.sim.resetDay = '2026-08-31';
    server.sim.worldQuestExpiresAtMs = 1_900_000_000_000;
    const player = server.sim.entities.get(session.pid)!;
    player.pos.x = quest.area.x;
    player.pos.z = quest.area.z;
    player.prevPos = { ...player.pos };
    session.selfHeavyDirty = false;

    const events = server.sim.tick();
    (server as unknown as { routeEvents(routed: SimEvent[]): void }).routeEvents(events);

    expect(events).toContainEqual({
      type: 'worldQuestStarted',
      questId: quest.id,
      pid: session.pid,
    });
    expect(session.selfHeavyDirty).toBe(true);
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.wqday).toBe(worldQuestCycleForResetDay('2026-08-31'));
    expect(snap.self.wqexp).toBe(1_900_000_000_000);
    expect(snap.self.wqlog).toEqual([{ questId: quest.id, count: 0, state: 'active' }]);

    const client = bareClient(session.pid);
    (client as unknown as { applySnapshot(snapshot: unknown): void }).applySnapshot(snap);
    expect(client.worldQuestCycle).toBe(worldQuestCycleForResetDay('2026-08-31'));
    expect(client.worldQuestExpiresAtMs).toBe(1_900_000_000_000);
    expect(client.worldQuestLog.get(quest.id)).toEqual({
      questId: quest.id,
      count: 0,
      state: 'active',
    });

    const meta = server.sim.meta(session.pid)!;
    const target = [...server.sim.entities.values()].find(
      (entity) => entity.kind === 'mob' && entity.templateId === targetMobId,
    )!;
    target.pos.x = quest.area.x;
    target.pos.z = quest.area.z;

    fc.sent.length = 0;
    session.selfHeavyDirty = false;
    onMobKilledForWorldQuests(server.sim.ctx, target, meta);
    const progressEvents = server.sim.drainEvents();
    (server as unknown as { routeEvents(routed: SimEvent[]): void }).routeEvents(progressEvents);
    expect(progressEvents.some((event) => event.type === 'worldQuestProgress')).toBe(true);
    expect(session.selfHeavyDirty).toBe(true);
    broadcast(server);
    const progressSnap = lastSnap(fc.sent);
    expect(progressSnap.self.wqlog).toEqual([{ questId: quest.id, count: 1, state: 'active' }]);
    (client as unknown as { applySnapshot(snapshot: unknown): void }).applySnapshot(progressSnap);
    expect(client.worldQuestLog.get(quest.id)?.count).toBe(1);

    fc.sent.length = 0;
    session.selfHeavyDirty = false;
    for (let count = 1; count < quest.count; count++) {
      onMobKilledForWorldQuests(server.sim.ctx, target, meta);
    }
    const doneEvents = server.sim.drainEvents();
    (server as unknown as { routeEvents(routed: SimEvent[]): void }).routeEvents(doneEvents);
    expect(doneEvents.some((event) => event.type === 'worldQuestDone')).toBe(true);
    expect(session.selfHeavyDirty).toBe(true);
    broadcast(server);
    const doneSnap = lastSnap(fc.sent);
    expect(doneSnap.self.wqlog).toEqual([
      { questId: quest.id, count: quest.count, state: 'completed' },
    ]);
    (client as unknown as { applySnapshot(snapshot: unknown): void }).applySnapshot(doneSnap);
    expect(client.worldQuestLog.get(quest.id)?.state).toBe('completed');
  });

  it('round-trips advanced puzzle, match-three, and credited-object state to ClientWorld', () => {
    const meta = server.sim.meta(session.pid)!;
    const cycle = worldQuestCycleForResetDay('2026-08-31');
    const matchQuest = WORLD_QUESTS.find((quest) => quest.id === 'wq_palmreach_confections')!;
    const puzzleQuest = WORLD_QUESTS.find((quest) => quest.id === 'wq_galecrest_wisps')!;
    if (matchQuest.objective.type !== 'match3' || puzzleQuest.objective.type !== 'puzzle') {
      throw new Error('Expected advanced world quest fixtures');
    }
    const level = matchQuest.objective.levels[1];
    const puzzle = puzzleQuest.objective.puzzles[1];
    const matchProgress = {
      questId: matchQuest.id,
      count: 12,
      state: 'active' as const,
      puzzleVariant: 1,
      match3Board: [...level.board],
      match3Moves: 4,
      match3RefillIndex: 9,
    };
    const puzzleProgress = {
      questId: puzzleQuest.id,
      count: 0,
      state: 'active' as const,
      puzzleVariant: 1,
      puzzleRotations: puzzle.tiles.map((tile) => tile.initialRotation),
    };
    meta.worldQuestCycle = cycle;
    meta.worldQuestLog.clear();
    meta.worldQuestLog.set(matchQuest.id, matchProgress);
    meta.worldQuestLog.set(puzzleQuest.id, puzzleProgress);
    session.selfHeavyDirty = true;

    broadcast(server);
    const first = lastSnap(fc.sent);
    const client = bareClient(session.pid);
    (client as unknown as { applySnapshot(snapshot: unknown): void }).applySnapshot(first);

    expect(first.self.wqlog).toEqual([matchProgress, puzzleProgress]);
    expect(client.worldQuestLog.get(matchQuest.id)).toEqual(matchProgress);
    expect(client.worldQuestLog.get(puzzleQuest.id)).toEqual(puzzleProgress);

    const salvageQuest = WORLD_QUESTS.find((quest) => quest.id === 'wq_farshore_salvage')!;
    if (salvageQuest.objective.type !== 'salvage') throw new Error('Expected salvage fixture');
    const creditedObjects = [
      interactObjectCreditKey(0, { x: 277, z: 82 }),
      interactObjectCreditKey(0, { x: 285, z: 82 }),
    ];
    const salvageProgress = {
      questId: salvageQuest.id,
      count: 2,
      state: 'active' as const,
      creditedObjects,
      puzzleVariant: 0,
    };
    // A later cycle than the first half, and one that OFFERS the salvage quest:
    // Farshore's pool is four deep since the round-2 zone hunts, so the
    // shipwreck sits on cycles 0, 4, 8 (an inactive quest's progress is
    // filtered out of the self snapshot).
    meta.worldQuestCycle = 'wq3_4';
    meta.worldQuestLog.clear();
    meta.worldQuestLog.set(salvageQuest.id, salvageProgress);
    session.selfHeavyDirty = true;
    fc.sent.length = 0;

    broadcast(server);
    const second = lastSnap(fc.sent);
    (client as unknown as { applySnapshot(snapshot: unknown): void }).applySnapshot(second);

    expect(second.self.wqlog).toEqual([salvageProgress]);
    expect(client.worldQuestLog.get(salvageQuest.id)).toEqual(salvageProgress);
  });

  it('each client gets full state on its own first snapshot', () => {
    broadcast(server);
    const fc2 = fakeWs();
    joinServer(server, fc2, 2, 'Testb');
    broadcast(server);
    const snapNew = lastSnap(fc2.sent);
    // a fresh session always receives the full self state: every registered delta key
    for (const key of DENSE_DELTA_KEYS) {
      expect(snapNew.self, `self.${key} missing for fresh session`).toHaveProperty(key);
    }
    // the veteran session still gets deltas only
    const snapOld = lastSnap(fc.sent);
    expect(snapOld.self).not.toHaveProperty('inv');
    // both players spawn together, so each sees the other in ents
    expect(snapNew.ents.some((e: any) => e.id === session.pid)).toBe(true);
  });
});

describe('raid party wire', () => {
  let server: GameServer;
  let fcLeader: FakeClient;
  let leader: ClientSession;
  let fcMember: FakeClient;
  let member: ClientSession;

  beforeEach(() => {
    server = new GameServer();
    fcLeader = fakeWs();
    leader = joinServer(server, fcLeader, 1, 'Leada');
    fcMember = fakeWs();
    member = joinServer(server, fcMember, 2, 'Memba');
    // Form a party, then mark it a raid and split into two subgroups. The
    // convert-to-raid command gates on a full five-player party, so we set the
    // raid state directly: this test pins the WIRE serialization, not that gate.
    const sim = server.sim;
    sim.partyInvite(member.pid, leader.pid);
    sim.partyAccept(member.pid);
    const party = (sim as any).partyOf(leader.pid);
    party.raid = true;
    party.raidGroups.set(member.pid, 2);
  });

  it('self.party wire carries the raid flag and per-member subgroup', () => {
    broadcast(server);
    const snap = lastSnap(fcLeader.sent);
    expect(snap.self.party).not.toBeNull();
    // The raid flag must survive the wire so the HUD renders the raid roster.
    expect(snap.self.party.raid).toBe(true);
    // Every member must carry its subgroup so the social panel can bucket them.
    for (const m of snap.self.party.members) {
      expect(m, `member ${m.pid} missing group`).toHaveProperty('group');
    }
    const memberGroup = snap.self.party.members.find((m: any) => m.pid === member.pid)?.group;
    expect(memberGroup).toBe(2);
  });

  it('online ClientWorld mirrors raid roster from the wire', () => {
    broadcast(server);
    const snap = lastSnap(fcLeader.sent);
    const client = bareClient(leader.pid);
    (client as any).applySnapshot(snap);
    expect(client.partyInfo).not.toBeNull();
    expect(client.partyInfo?.raid).toBe(true);
    expect(client.partyInfo?.members.find((m) => m.pid === member.pid)?.group).toBe(2);
  });

  it('ships tactical frame fields and the authoritative connection state', () => {
    const entity = server.sim.entities.get(member.pid)!;
    const meta = server.sim.meta(member.pid)!;
    meta.talentMods.role = 'healer';
    entity.auras.push({
      id: 'power_word_shield',
      name: 'Psalm of Warding',
      kind: 'absorb',
      remaining: 6,
      duration: 12,
      value: 90,
      sourceId: member.pid,
      school: 'holy',
    });
    member.linkdead = true;

    broadcast(server);
    const snap = lastSnap(fcLeader.sent);
    const wired = snap.self.party.members.find((m: any) => m.pid === member.pid);
    expect(wired).toMatchObject({ absorb: 90, role: 'healer', connected: 0 });
    expect(wired.auras).toEqual([{ id: 'power_word_shield', kind: 'absorb', remaining: 6 }]);

    const client = bareClient(leader.pid);
    (client as any).applySnapshot(snap);
    expect(client.partyInfo?.members.find((m) => m.pid === member.pid)).toMatchObject({
      absorb: 90,
      role: 'healer',
      connected: 0,
    });
  });

  it('wires a Wildfang druid in Wolf Form as damage so role-sorted raid frames keep the tanks adjacent', () => {
    const entity = server.sim.entities.get(member.pid)!;
    const meta = server.sim.meta(member.pid)!;
    meta.cls = 'druid';
    meta.talentMods.role = 'tank';
    entity.auras.push({
      id: 'cat_form',
      name: 'Wolf Form',
      kind: 'form_cat',
      remaining: 999,
      duration: 999,
      value: 1,
      sourceId: member.pid,
      school: 'physical',
    });

    broadcast(server);
    const wolf = lastSnap(fcLeader.sent).self.party.members.find((m: any) => m.pid === member.pid);
    expect(wolf.role).toBe('dps');

    entity.auras.length = 0;
    broadcast(server);
    const caster = lastSnap(fcLeader.sent).self.party.members.find(
      (m: any) => m.pid === member.pid,
    );
    expect(caster.role).toBe('tank');
  });

  it('projects common party member history once per broadcast and refreshes same-tick broadcasts', () => {
    const server = new GameServer();
    const leaderClient = fakeWs();
    const leader = joinServer(server, leaderClient, 11, 'Leader');
    const memberClient = fakeWs();
    const member = joinServer(server, memberClient, 22, 'Member');
    const thirdClient = fakeWs();
    const third = joinServer(server, thirdClient, 33, 'Third');
    server.sim.partyInvite(member.pid, leader.pid);
    server.sim.partyAccept(member.pid);
    server.sim.partyInvite(third.pid, leader.pid);
    server.sim.partyAccept(third.pid);

    let historyReads = 0;
    for (const pid of [leader.pid, member.pid, third.pid]) {
      const entity = server.sim.entities.get(pid)!;
      let history = [{ tick: server.sim.tickCount, amount: 10 }];
      Object.defineProperty(entity, 'damageHistory', {
        configurable: true,
        get: () => {
          historyReads++;
          return history;
        },
        set: (next) => {
          history = next ?? [];
        },
      });
    }

    broadcast(server);
    expect(historyReads).toBe(3);

    const memberEntity = server.sim.entities.get(member.pid)!;
    memberEntity.hp = 777;
    broadcast(server);
    expect(historyReads).toBe(6);
    const memberRow = lastSnap(leaderClient.sent).self.party.members.find(
      (row: any) => row.pid === member.pid,
    );
    expect(memberRow.hp).toBe(777);
  });

  it('uses the observed player as the Echo viewer for a spectator party snapshot', () => {
    const moderatorClient = fakeWs();
    const moderator = joinServer(server, moderatorClient, 3, 'Modera');
    const target = server.sim.entities.get(member.pid)!;
    target.auras.push(
      {
        id: 'temporal_echo',
        name: 'Temporal Echo',
        kind: 'temporal_echo',
        remaining: 11.1,
        duration: 15,
        value: 0,
        sourceId: leader.pid,
        school: 'arcane',
      },
      {
        id: 'temporal_echo',
        name: 'Temporal Echo',
        kind: 'temporal_echo',
        remaining: 22.1,
        duration: 15,
        value: 0,
        sourceId: member.pid,
        school: 'arcane',
      },
    );
    (server as any).enterSpectate(moderator, leader);

    broadcast(server);

    const echoAurasFor = (client: FakeClient) => {
      const memberRow = lastSnap(client.sent).self.party.members.find(
        (row: any) => row.pid === member.pid,
      );
      return memberRow.auras.filter((row: any) => row.kind === 'temporal_echo');
    };
    expect(echoAurasFor(fcLeader)).toEqual([
      { id: 'temporal_echo', kind: 'temporal_echo', remaining: 12 },
    ]);
    expect(echoAurasFor(fcMember)).toEqual([
      { id: 'temporal_echo', kind: 'temporal_echo', remaining: 23 },
    ]);
    expect(echoAurasFor(moderatorClient)).toEqual([
      { id: 'temporal_echo', kind: 'temporal_echo', remaining: 12 },
    ]);
  });
});

describe('dungeon difficulty wire', () => {
  it('ships the selected dungeon difficulty and ClientWorld mirrors it', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Hero');
    server.sim.setDungeonDifficulty('heroic', session.pid);

    broadcast(server);

    const snap = lastSnap(fc.sent);
    expect(snap.self.ddiff).toBe('heroic');
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.dungeonDifficulty()).toBe('heroic');
  });

  it('ships active instance difficulty separately from the selected preference', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Hero');
    expect(enterDungeon(server.sim.ctx, 'hollow_crypt', session.pid)).toBe(true);
    server.sim.setDungeonDifficulty('heroic', session.pid);

    broadcast(server);

    const snap = lastSnap(fc.sent);
    expect(snap.self.ddiff).toBe('heroic');
    expect(snap.self.adiff).toBe('normal');
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.dungeonDifficulty()).toBe('heroic');
    expect(client.activeDungeonDifficulty()).toBe('normal');
  });

  it('ships the live tier a refused change has not reached, and clears it after', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Hero');
    expect(enterDungeon(server.sim.ctx, 'hollow_crypt', session.pid)).toBe(true);
    server.sim.leaveDungeon(session.pid);
    const inst = server.sim.instances.find(
      (i) => i.partyKey !== null && i.dungeonId === 'hollow_crypt',
    )!;
    const client = bareClient(session.pid);
    broadcast(server);
    expect(lastSnap(fc.sent).self.udiff).toBeNull();
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.unappliedDungeonDifficulty()).toBeNull();

    server.sim.entities.get(inst.mobIds[0])!.lootable = true;
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'set_dungeon_difficulty', difficulty: 'heroic' }),
    );
    expect(inst.difficulty).toBe('normal');
    server.sim.tickCount++;
    broadcast(server);
    const refused = lastSnap(fc.sent);
    expect(refused.self.ddiff).toBe('heroic');
    expect(refused.self.udiff).toBe('normal');
    (client as any).applySnapshot(refused);
    expect(client.dungeonDifficulty()).toBe('heroic');
    expect(client.unappliedDungeonDifficulty()).toBe('normal');

    server.sim.entities.get(inst.mobIds[0])!.lootable = false;
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'set_dungeon_difficulty', difficulty: 'heroic' }),
    );
    expect(inst.difficulty).toBe('heroic');
    server.sim.tickCount++;
    broadcast(server);
    const applied = lastSnap(fc.sent);
    expect(applied.self.udiff).toBeNull();
    (client as any).applySnapshot(applied);
    expect(client.unappliedDungeonDifficulty()).toBeNull();
  });

  it('dispatches set_dungeon_difficulty through the wire and rejects invalid values', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Hero');

    const send = (difficulty: unknown) =>
      server.handleMessage(
        session,
        JSON.stringify({ t: 'cmd', cmd: 'set_dungeon_difficulty', difficulty }),
      );

    send('heroic');
    expect(server.sim.dungeonDifficulty(session.pid)).toBe('heroic');

    // isDungeonDifficulty guards the dispatch arm: junk values change nothing.
    send('mythic');
    expect(server.sim.dungeonDifficulty(session.pid)).toBe('heroic');
    send(7);
    expect(server.sim.dungeonDifficulty(session.pid)).toBe('heroic');
    send(undefined);
    expect(server.sim.dungeonDifficulty(session.pid)).toBe('heroic');

    send('normal');
    expect(server.sim.dungeonDifficulty(session.pid)).toBe('normal');
  });

  it('dispatches heroic_buy through the wire and validates the itemId', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Hero');
    const send = (itemId: unknown) =>
      server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'heroic_buy', itemId }));

    // Junk payloads never reach the sim handler (typeof string guard).
    send(7);
    send(undefined);
    // A valid string flows through; far from the quartermaster the sim refuses
    // with an error event rather than granting anything.
    send('seal_of_the_nine_oaths');
    expect(server.sim.countItem('seal_of_the_nine_oaths', session.pid)).toBe(0);
  });
});

describe('restart countdown', () => {
  const restartMessages = [
    'Server restart in 10 minutes.',
    'Server restart in 5 minutes.',
    'Server restart in 2 minutes.',
    'Server restart in 1 minute.',
    'Server restart in 30 seconds.',
    'Server restart in 10 seconds.',
    'Server restarting now.',
  ];

  it('broadcasts the restart countdown to every connected player', () => {
    vi.useFakeTimers();
    try {
      const server = new GameServer();
      const alice = fakeWs();
      const bob = fakeWs();
      joinServer(server, alice, 1, 'Alice');
      joinServer(server, bob, 2, 'Bob', 'mage');
      alice.sent.length = 0;
      bob.sent.length = 0;

      const result = server.startRestartCountdown();

      expect(result.started).toBe(true);
      expect(eventTexts(alice.sent)).toEqual(['Server restart in 10 minutes.']);
      expect(eventTexts(bob.sent)).toEqual(['Server restart in 10 minutes.']);

      vi.advanceTimersByTime(5 * 60_000);
      expect(eventTexts(alice.sent)).toEqual(restartMessages.slice(0, 2));

      vi.advanceTimersByTime(3 * 60_000);
      expect(eventTexts(alice.sent)).toEqual(restartMessages.slice(0, 3));

      vi.advanceTimersByTime(60_000);
      expect(eventTexts(alice.sent)).toEqual(restartMessages.slice(0, 4));

      vi.advanceTimersByTime(30_000);
      expect(eventTexts(alice.sent)).toEqual(restartMessages.slice(0, 5));

      vi.advanceTimersByTime(20_000);
      expect(eventTexts(alice.sent)).toEqual(restartMessages.slice(0, 6));

      vi.advanceTimersByTime(10_000);
      expect(eventTexts(alice.sent)).toEqual(restartMessages);
      expect(eventTexts(bob.sent)).toEqual(restartMessages);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects a duplicate countdown until the active one completes', () => {
    vi.useFakeTimers();
    try {
      const server = new GameServer();
      const fc = fakeWs();
      joinServer(server, fc, 1, 'Alice');
      fc.sent.length = 0;

      expect(server.startRestartCountdown().started).toBe(true);
      const duplicate = server.startRestartCountdown();
      expect(duplicate.started).toBe(false);
      expect(duplicate.active).toBe(true);

      vi.advanceTimersByTime(10 * 60_000);
      expect(server.startRestartCountdown().started).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('online movement input lifetime', () => {
  it('clears stale held movement when the websocket input stream goes quiet', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Spinner');

    server.handleMessage(
      session,
      JSON.stringify({
        t: 'input',
        seq: 1,
        mi: { f: 0, b: 0, tl: 1, tr: 0, sl: 0, sr: 0, j: 0, dv: 0, sf: 0 },
      }),
    );
    const meta = server.sim.meta(session.pid)!;
    expect(meta.moveInput.turnLeft).toBe(true);

    for (let i = 0; i < Math.floor(0.5 / DT); i++) server.sim.tick();
    (server as any).clearStaleInputs();
    expect(meta.moveInput.turnLeft).toBe(true);

    for (let i = 0; i < Math.ceil(0.35 / DT); i++) server.sim.tick();
    (server as any).clearStaleInputs();
    expect(meta.moveInput.turnLeft).toBe(false);
  });
});

describe('chat moderation', () => {
  it('rate-limits chat bursts per connected client before cooldown', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Testa');
    fc.sent.length = 0;

    for (let i = 0; i < 6; i++) {
      server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'chat', text: `msg ${i}` }));
    }
    (server as any).routeEvents(server.sim.tick());

    const events = fc.sent.flatMap((msg) => (msg.t === 'events' ? msg.list : []));
    expect(events.filter((ev) => ev.type === 'chat')).toHaveLength(5);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'error',
        text: 'You are sending messages too quickly. Slow down.',
      }),
    );
  });

  it('locks chat for 20 seconds after repeated over-limit messages', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Testa');
    fc.sent.length = 0;

    for (let i = 0; i < 8; i++) {
      server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'chat', text: `msg ${i}` }));
    }
    (server as any).routeEvents(server.sim.tick());

    const events = fc.sent.flatMap((msg) => (msg.t === 'events' ? msg.list : []));
    expect(events.filter((ev) => ev.type === 'chat')).toHaveLength(5);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'error',
        text: 'Chat locked for 20s because you are sending messages too quickly.',
      }),
    );
  });

  it('blocks hard-word (slur) messages and escalates warning -> mute', () => {
    const server = new GameServer();
    server.chatFilter.load({
      soft: [],
      hard: ['slurword'],
      config: { warningsBeforeMute: 1, muteLadderSeconds: [600] },
    });
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Testa');

    // First offense: blocked entirely + warning; it never becomes a chat event.
    fc.sent.length = 0;
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'chat', text: 'you are a slurword' }),
    );
    (server as any).routeEvents(server.sim.tick());
    let events = fc.sent.flatMap((msg) => (msg.t === 'events' ? msg.list : []));
    expect(events.some((ev) => ev.type === 'chat')).toBe(false);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'error',
        text: expect.stringContaining('Warning'),
      }),
    );

    // Second offense: escalates to a timed mute.
    fc.sent.length = 0;
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'chat', text: 'slurword strikes again' }),
    );
    events = fc.sent.flatMap((msg) => (msg.t === 'events' ? msg.list : []));
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'error',
        text: expect.stringContaining('muted'),
      }),
    );

    // Now muted: even a clean message is dropped until the mute expires.
    fc.sent.length = 0;
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'chat', text: 'hello everyone' }),
    );
    (server as any).routeEvents(server.sim.tick());
    events = fc.sent.flatMap((msg) => (msg.t === 'events' ? msg.list : []));
    expect(events.some((ev) => ev.type === 'chat')).toBe(false);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'error',
        text: expect.stringContaining('muted'),
      }),
    );
  });

  it('leaves soft (cosmetic) words untouched server-side — clients mask them', () => {
    const server = new GameServer();
    server.chatFilter.load({
      soft: ['darn'],
      hard: [],
      config: { warningsBeforeMute: 1, muteLadderSeconds: [600] },
    });
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Testa');
    fc.sent.length = 0;
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'chat', text: 'oh darn it' }));
    (server as any).routeEvents(server.sim.tick());
    const events = fc.sent.flatMap((msg) => (msg.t === 'events' ? msg.list : []));
    expect(events).toContainEqual(expect.objectContaining({ type: 'chat', text: 'oh darn it' }));
  });

  it('ships the soft word list to clients in the hello payload', () => {
    const server = new GameServer();
    server.chatFilter.load({
      soft: ['darn', 'heck'],
      hard: ['slurword'],
      config: { warningsBeforeMute: 1, muteLadderSeconds: [600] },
    });
    const fc = fakeWs();
    joinServer(server, fc, 1, 'Testa');
    const hello = fc.sent.find((msg) => msg.t === 'hello');
    expect(hello.softWords).toEqual(['darn', 'heck']);
    // Hard words are enforcement-only and must never be shipped to the client.
    expect(JSON.stringify(hello)).not.toContain('slurword');
  });
});

describe('legendary celebration events reach the client (phase 13)', () => {
  // End-to-end pass-through pin: the two orange-promotion celebration events
  // ride the generic pid-scoped fan-out (routeEvents), so ONE arm proves both
  // reach the recipient session's events frame, and pid-scoping keeps another
  // session from receiving a copy addressed elsewhere.
  it('legendaryForged and legendaryForgedZone route to their pid, and only their pid', () => {
    const server = new GameServer();
    const fcOwner = fakeWs();
    const owner = joinServer(server, fcOwner, 1, 'Forger');
    const fcOnlooker = fakeWs();
    const onlooker = joinServer(server, fcOnlooker, 2, 'Onlooker');
    fcOwner.sent.length = 0;
    fcOnlooker.sent.length = 0;
    const zoneCopy = (pid: number) => ({
      type: 'legendaryForgedZone' as const,
      pid,
      ownerPid: owner.pid as number,
      ownerName: 'Forger',
      itemId: 'wyrmfall_pendant',
      itemName: 'Dawnbreaker',
      zoneId: 'eastbrook_vale',
    });
    (server as any).routeEvents([
      {
        type: 'legendaryForged',
        itemId: 'wyrmfall_pendant',
        name: 'Dawnbreaker',
        owner: owner.pid as number,
        pid: owner.pid as number,
      },
      zoneCopy(owner.pid as number),
      zoneCopy(onlooker.pid as number),
    ]);
    const typesFor = (sent: any[]) =>
      sent.flatMap((msg) => (msg.t === 'events' ? msg.list : [])).map((ev: any) => ev.type);
    // The owner's frame carries the personal event AND their own zone copy.
    expect(typesFor(fcOwner.sent)).toEqual(['legendaryForged', 'legendaryForgedZone']);
    const ownerEvents = fcOwner.sent.flatMap((msg) => (msg.t === 'events' ? msg.list : []));
    expect(ownerEvents[0]).toMatchObject({ name: 'Dawnbreaker', itemId: 'wyrmfall_pendant' });
    expect(ownerEvents[1]).toMatchObject({ itemName: 'Dawnbreaker', ownerName: 'Forger' });
    // The onlooker gets exactly their own zone copy: the personal event and
    // the owner-addressed zone copy never cross sessions.
    expect(typesFor(fcOnlooker.sent)).toEqual(['legendaryForgedZone']);
  });
});

describe('autosaves', () => {
  beforeEach(() => {
    // Join-time social, referral and membership reads share this gate too.
    // Their own suites cover admission; isolate them here so these exact
    // permit counts measure only the real save producers and FIFO ordering.
    vi.spyOn(
      GameServer.prototype as unknown as { initSocial(): Promise<void> },
      'initSocial',
    ).mockResolvedValue();
    vi.spyOn(ReferralGameAdapter.prototype, 'attach').mockImplementation(() => {});
    vi.spyOn(MembershipGameServices.prototype, 'onJoin').mockImplementation(() => {});
    vi.mocked(saveCharacterState).mockReset();
    vi.mocked(saveCharacterState).mockResolvedValue(true);
    vi.mocked(saveCharacterAndGuildBankState).mockReset();
    vi.mocked(saveCharacterAndGuildBankState).mockResolvedValue(true);
    vi.mocked(saveCharacterAndMarketState).mockReset();
    vi.mocked(saveCharacterAndMarketState).mockResolvedValue(true);
    vi.mocked(saveMarketState).mockReset();
    vi.mocked(saveMarketState).mockResolvedValue();
    vi.mocked(saveMailState).mockReset();
    vi.mocked(saveMailState).mockResolvedValue();
    vi.mocked(saveMailPartitions).mockReset();
    vi.mocked(saveMailPartitions).mockResolvedValue();
  });
  afterEach(() => vi.restoreAllMocks());

  it('skips overlapping saveAll runs while saving each current session once', async () => {
    const server = new GameServer();
    joinServer(server, fakeWs(), 1, 'Testa');
    joinServer(server, fakeWs(), 2, 'Testb');
    joinServer(server, fakeWs(), 3, 'Testc');

    let resolveFirstSave!: () => void;
    const firstSave = new Promise<void>((resolve) => {
      resolveFirstSave = resolve;
    });
    vi.mocked(saveCharacterState).mockImplementationOnce(() => firstSave.then(() => true));

    const firstRun = server.saveAll('test');
    await vi.waitFor(() => {
      expect(saveCharacterState).toHaveBeenCalledTimes(3);
    });

    await server.saveAll('test');
    expect(saveCharacterState).toHaveBeenCalledTimes(3);

    resolveFirstSave();
    await firstRun;

    const savedCharacterIds = vi.mocked(saveCharacterState).mock.calls.map((call) => call[0]);
    expect(savedCharacterIds.sort((a, b) => a - b)).toEqual([1, 2, 3]);
  });

  it('waits for an active autosave before running the shutdown save pass', async () => {
    const server = new GameServer();
    joinServer(server, fakeWs(), 1, 'Testa');
    joinServer(server, fakeWs(), 2, 'Testb');

    let resolveFirstSave!: () => void;
    const firstSave = new Promise<void>((resolve) => {
      resolveFirstSave = resolve;
    });
    vi.mocked(saveCharacterState).mockImplementationOnce(() => firstSave.then(() => true));

    const autosave = server.saveAll('autosave');
    await vi.waitFor(() => {
      expect(saveCharacterState).toHaveBeenCalledTimes(2);
    });

    const shutdown = server.saveAll('shutdown');
    await Promise.resolve();
    expect(saveCharacterState).toHaveBeenCalledTimes(2);

    resolveFirstSave();
    await autosave;
    await shutdown;

    const savedCharacterIds = vi.mocked(saveCharacterState).mock.calls.map((call) => call[0]);
    expect(savedCharacterIds.sort((a, b) => a - b)).toEqual([1, 1, 2, 2]);
  });

  it('holds each character save under the shared major-producer permit', async () => {
    const gate = createBackgroundDbGate(3, 2); // one admitted producer
    const server = new GameServer(undefined, gate);
    // A completed join projection isolates save admission from ownership refreshes.
    joinServer(server, fakeWs(), 1, 'Testa', 'warrior', { accountMountItems: [] });
    joinServer(server, fakeWs(), 2, 'Testb', 'warrior', { accountMountItems: [] });
    joinServer(server, fakeWs(), 3, 'Testc', 'warrior', { accountMountItems: [] });
    let releaseDb!: () => void;
    const dbHold = new Promise<void>((resolve) => {
      releaseDb = resolve;
    });
    vi.mocked(saveCharacterState).mockImplementation(async () => {
      await dbHold;
      return true;
    });

    const saving = server.saveAll('autosave');
    await vi.waitFor(() => {
      expect(saveCharacterState).toHaveBeenCalledTimes(1);
      expect(gate.stats()).toMatchObject({ inFlight: 1, waiting: 2, max: 1 });
    });
    releaseDb();
    await saving;

    expect(saveCharacterState).toHaveBeenCalledTimes(3);
    expect(gate.stats()).toMatchObject({
      inFlight: 0,
      waiting: 0,
      acquired: 3,
    });
  });

  it('joins the character FIFO before taking the shared DB permit', async () => {
    const gate = createBackgroundDbGate(1, 0); // the supported one-lane edge
    const server = new GameServer(undefined, gate);
    const session = joinServer(server, fakeWs(), 1, 'Testa', 'warrior', { accountMountItems: [] });
    const order: string[] = [];
    let markHeadStarted!: () => void;
    const headStarted = new Promise<void>((resolve) => {
      markHeadStarted = resolve;
    });
    let releaseHead!: () => void;
    const headHold = new Promise<void>((resolve) => {
      releaseHead = resolve;
    });
    const head = server.enqueueCharacterWrite(session.characterId, async () => {
      markHeadStarted();
      await headHold;
    });
    await headStarted;

    // Model the marketplace custody adapter: it already owns the character
    // FIFO before asking for a background permit.
    const custody = server.enqueueCharacterWrite(session.characterId, async () => {
      const permit = await gate.acquire();
      if (!permit) throw new Error('custody permit unexpectedly refused');
      try {
        order.push('custody');
      } finally {
        permit.release();
      }
    });
    vi.mocked(saveCharacterState).mockImplementationOnce(async () => {
      expect(gate.stats().inFlight).toBe(1);
      order.push('autosave');
      return true;
    });
    const autosave = server.saveAll('autosave');
    await Promise.resolve();
    await Promise.resolve();

    // The old permit->FIFO order held this one permit here. Custody was ahead
    // in the same FIFO and waited for it forever, while autosave waited behind
    // custody. No producer may consume the permit until its FIFO turn begins.
    expect(gate.stats()).toMatchObject({ inFlight: 0, waiting: 0, max: 1 });

    releaseHead();
    await Promise.all([head, custody, autosave]);
    expect(order).toEqual(['custody', 'autosave']);
    expect(gate.stats()).toMatchObject({
      inFlight: 0,
      waiting: 0,
      acquired: 2,
    });
  });

  it('a periodic market save joins the market FIFO before taking the shared DB permit', async () => {
    // Historical deadlock this guards against: the old permit->FIFO order let
    // a market write hold the sole DB permit while it was still waiting for
    // its OWN turn in the market FIFO behind another entry that also needed
    // that permit to proceed. Joining the FIFO first, then taking the permit
    // once it is actually this write's turn, makes that circular wait
    // impossible. `saveMarket`/`saveMail`/`saveRifts` all ride
    // `enqueueBackgroundMarketWrite`, which does exactly that.
    const gate = createBackgroundDbGate(1, 0); // the supported one-lane edge
    const server = new GameServer(undefined, gate);

    let releaseHead!: () => void;
    const headHold = new Promise<void>((resolve) => {
      releaseHead = resolve;
    });
    const head = (server as any).enqueueMarketWrite(async () => headHold) as Promise<void>;
    vi.mocked(saveMarketState).mockImplementationOnce(async () => {
      expect(gate.stats().inFlight).toBe(1);
    });

    const marketSave = server.saveMarket();
    await Promise.resolve();
    await Promise.resolve();
    // Queued behind `head` on the FIFO: it must not have taken the permit yet.
    expect(gate.stats()).toMatchObject({ inFlight: 0, waiting: 0, max: 1 });

    releaseHead();
    await Promise.all([head, marketSave]);
    expect(saveMarketState).toHaveBeenCalledTimes(1);
    expect(gate.stats()).toMatchObject({ inFlight: 0, waiting: 0, acquired: 1 });
  });

  it('a guild-book-only autosave no longer waits on the market FIFO', async () => {
    // Direction B (docs/guild-bank/escrow-fix-plan.md section 3.6): book
    // writes are a read-modify-write under a per-guild row lock, commutative
    // and order-independent, so a guild-book-only autosave (opts.withMarket
    // false) no longer needs the shared market writer's commit-order
    // guarantee. server/game.ts saveCharacter now runs that write directly
    // instead of queueing it behind whatever else the market writer is doing
    // (a market/mail autosave, or another guild's dirty-book autosave): the
    // exact compounding stall named as the escalation trigger in
    // server/game.ts's enqueueMarketWrite comment. Before this fix the save
    // below would have hung on the never-released `head` blocker.
    const gate = createBackgroundDbGate(1, 0);
    const server = new GameServer(undefined, gate);
    const session = joinServer(server, fakeWs(), 1, 'Testa');
    const guildId = 913;
    server.sim.loadGuildBank(guildId, {
      treasury: 0,
      inventory: [],
      purchasedSlots: 0,
    });
    session.dirtyGuildBanks.set(guildId, 1);

    let releaseHead!: () => void;
    const headHold = new Promise<void>((resolve) => {
      releaseHead = resolve;
    });
    const head = (server as any).enqueueMarketWrite(async () => headHold) as Promise<void>;
    vi.mocked(saveCharacterAndGuildBankState).mockImplementationOnce(async () => true);

    await server.saveAll('autosave');
    expect(saveCharacterAndGuildBankState).toHaveBeenCalledTimes(1);

    releaseHead();
    await head;
  });

  it('gates WOC dirty-book preflush and mail persistence at their innermost DB calls', async () => {
    const gate = createBackgroundDbGate(1, 0);
    const server = new GameServer(undefined, gate);
    const session = joinServer(server, fakeWs(), 1, 'Testa', 'warrior', { accountMountItems: [] });
    const guildId = 914;
    server.sim.loadGuildBank(guildId, {
      treasury: 0,
      inventory: [],
      purchasedSlots: 0,
    });
    session.dirtyGuildBanks.set(guildId, 1);
    vi.mocked(saveCharacterAndGuildBankState).mockImplementationOnce(async () => {
      expect(gate.stats().inFlight).toBe(1);
      return true;
    });
    // Mail persistence rides the partitioned writer (#3561); a freshly joined
    // character already has dirty welcome-letter partitions, so the innermost
    // DB call still fires and can assert the permit is held.
    vi.mocked(saveMailPartitions).mockImplementationOnce(async () => {
      expect(gate.stats().inFlight).toBe(1);
    });

    await server.flushDirtyGuildBooks(session.characterId);
    await server.persistMailBlob();

    expect(saveCharacterAndGuildBankState).toHaveBeenCalledTimes(1);
    expect(saveMailPartitions).toHaveBeenCalledTimes(1);
    expect(gate.stats()).toMatchObject({
      inFlight: 0,
      waiting: 0,
      acquired: 2,
    });
  });

  it('unlinks a cancelled recovery save before it starts in the character FIFO', async () => {
    const server = new GameServer();
    const session = joinServer(server, fakeWs(), 1, 'Testa');
    vi.mocked(saveCharacterState).mockClear();
    let releaseHead!: () => void;
    const headHold = new Promise<void>((resolve) => {
      releaseHead = resolve;
    });
    const head = server.enqueueCharacterWrite(session.characterId, async () => headHold);
    const controller = new AbortController();
    const cancelled = server.saveCharacter(session, {
      signal: controller.signal,
    });
    await Promise.resolve();
    controller.abort();

    await expect(cancelled).rejects.toBeInstanceOf(KeyedSerialWriteAborted);
    expect(saveCharacterState).not.toHaveBeenCalled();
    releaseHead();
    await head;
  });

  it('unlinks a cancelled recovery save before it starts in the market FIFO', async () => {
    const server = new GameServer();
    const session = joinServer(server, fakeWs(), 1, 'Testa');
    vi.mocked(saveCharacterAndMarketState).mockClear();
    let releaseMarket!: () => void;
    const marketHold = new Promise<void>((resolve) => {
      releaseMarket = resolve;
    });
    const head = (server as any).enqueueMarketWrite(async () => marketHold) as Promise<void>;
    const serialize = vi.spyOn(server.sim, 'serializeCharacter');
    const controller = new AbortController();
    const cancelled = server.saveCharacter(session, {
      withMarket: true,
      signal: controller.signal,
    });
    await vi.waitFor(() => {
      // The character FIFO is already running; its synchronous snapshot work
      // completed before it queued behind the held market writer.
      expect(serialize).toHaveBeenCalled();
    });
    controller.abort();

    await expect(cancelled).rejects.toBeInstanceOf(KeyedSerialWriteAborted);
    expect(saveCharacterAndMarketState).not.toHaveBeenCalled();
    releaseMarket();
    await head;
  });
});

describe('/who command', () => {
  it('lists online players with class, level, realm, and zone metadata', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const self = joinServer(server, fc, 1, 'Aleph', 'warrior');
    const fc2 = fakeWs();
    const other = joinServer(server, fc2, 2, 'Bet', 'mage');
    server.sim.setPlayerLevel(7, other.pid);
    fc.sent.length = 0;

    server.handleMessage(self, JSON.stringify({ t: 'cmd', cmd: 'chat', text: '/who' }));

    const text = eventTexts(fc.sent).join('\n');
    expect(text).toContain('Who: 2 players online on Claudemoon.');
    expect(text).toContain('Aleph - level 1 warrior - Eastbrook Vale');
    expect(text).toContain('Bet - level 7 mage - Eastbrook Vale');
  });

  it('hides ignored players and players who ignored the requester', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const self = joinServer(server, fc, 1, 'Aleph');
    const fcIgnored = fakeWs();
    const ignored = joinServer(server, fcIgnored, 2, 'Bet');
    const fcBlocking = fakeWs();
    const blocking = joinServer(server, fcBlocking, 3, 'Gimel');
    self.blockedIds = new Set([ignored.characterId]);
    blocking.blockedIds = new Set([self.characterId]);
    fc.sent.length = 0;

    server.handleMessage(self, JSON.stringify({ t: 'cmd', cmd: 'chat', text: '/who' }));

    const text = eventTexts(fc.sent).join('\n');
    expect(text).toContain('Who: 1 player online on Claudemoon.');
    expect(text).toContain('Aleph - level 1 warrior - Eastbrook Vale');
    expect(text).not.toContain('Bet');
    expect(text).not.toContain('Gimel');
  });

  it('waits for the requester block list before showing online players', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const self = joinServer(server, fc, 1, 'Aleph');
    joinServer(server, fakeWs(), 2, 'Bet');
    self.blockListLoaded = false;
    fc.sent.length = 0;

    server.handleMessage(self, JSON.stringify({ t: 'cmd', cmd: 'chat', text: '/who' }));

    expect(eventTexts(fc.sent)).toContain(
      'Your block list is still loading. Try /who again in a moment.',
    );
  });

  it('omits players whose own block list is still loading', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const self = joinServer(server, fc, 1, 'Aleph');
    const pending = joinServer(server, fakeWs(), 2, 'Bet');
    pending.blockListLoaded = false;
    fc.sent.length = 0;

    server.handleMessage(self, JSON.stringify({ t: 'cmd', cmd: 'chat', text: '/who' }));

    const text = eventTexts(fc.sent).join('\n');
    expect(text).toContain('Who: 1 player online on Claudemoon.');
    expect(text).toContain('Aleph - level 1 warrior - Eastbrook Vale');
    expect(text).not.toContain('Bet');
  });
});

describe('client-side delta merge', () => {
  it('does not apply optimistic quest accept or completion state', () => {
    const client = bareClient(1);
    const sent: any[] = [];
    (client as any).ws = {
      readyState: 1,
      send: (payload: string) => sent.push(JSON.parse(payload)),
    };
    const oldWebSocket = (globalThis as any).WebSocket;
    (globalThis as any).WebSocket = { OPEN: 1 };
    try {
      client.acceptQuest('q_wolves');
      expect(client.questLog.has('q_wolves')).toBe(false);
      expect(client.questState('q_wolves')).toBe('active');
      expect(sent).toContainEqual({
        t: 'cmd',
        cmd: 'accept',
        quest: 'q_wolves',
      });

      (client as any).pendingQuestCommands.clear();
      client.questLog.set('q_wolves', {
        questId: 'q_wolves',
        counts: [8],
        state: 'ready',
      });
      client.turnInQuest('q_wolves');
      expect(client.questLog.has('q_wolves')).toBe(true);
      expect(client.questsDone.has('q_wolves')).toBe(false);
      expect(client.questState('q_wolves')).toBe('active');
      expect(sent).toContainEqual({
        t: 'cmd',
        cmd: 'turnin',
        quest: 'q_wolves',
      });
    } finally {
      (globalThis as any).WebSocket = oldWebSocket;
    }
  });

  it('flushes changed movement immediately without resending unchanged frames', () => {
    const client = bareClient(1);
    const sent: any[] = [];
    (client as any).ws = {
      readyState: 1,
      send: (payload: string) => sent.push(JSON.parse(payload)),
    };
    const oldWebSocket = (globalThis as any).WebSocket;
    (globalThis as any).WebSocket = { OPEN: 1 };
    try {
      Object.assign(client.moveInput, {
        forward: true,
        back: false,
        turnLeft: false,
        turnRight: false,
        strafeLeft: false,
        strafeRight: false,
        jump: false,
        dive: false,
        surface: false,
      });
      expect(client.flushInput(100)).toBe(true);
      expect(sent).toEqual([
        {
          t: 'input',
          seq: 1,
          mv: 2,
          mt: 100,
          mi: { f: 1, b: 0, tl: 0, tr: 0, sl: 0, sr: 0, j: 0, dv: 0, sf: 0 },
        },
      ]);

      expect(client.flushInput(105)).toBe(false);
      expect(sent).toHaveLength(1);

      Object.assign(client.moveInput, { forward: false, strafeRight: true });
      expect(client.flushInput(115)).toBe(false);
      expect(sent).toHaveLength(1);

      expect(client.flushInput(120)).toBe(true);
      expect(sent.at(-1)).toEqual({
        t: 'input',
        seq: 2,
        mv: 2,
        mt: 120,
        mi: { f: 0, b: 0, tl: 0, tr: 0, sl: 0, sr: 1, j: 0, dv: 0, sf: 0 },
      });
    } finally {
      (globalThis as any).WebSocket = oldWebSocket;
    }
  });

  it('sends movement v2 frames with client ticks and nullable facing', () => {
    const client = bareClient(1, { movementWireVersion: 2 });
    const sent: any[] = [];
    (client as any).ws = {
      readyState: 1,
      bufferedAmount: 0,
      send: (payload: string) => sent.push(JSON.parse(payload)),
    };
    const oldWebSocket = (globalThis as any).WebSocket;
    (globalThis as any).WebSocket = { OPEN: 1 };
    try {
      expect(
        client.sendMovementFrame(
          { ct: 5, mi: { ...client.moveInput, forward: true }, facing: null },
          100,
        ),
      ).toBe(true);
      expect(
        client.sendMovementFrame(
          {
            ct: 6,
            mi: { ...client.moveInput, strafeLeft: true },
            facing: 0.25,
          },
          150,
        ),
      ).toBe(true);
      expect(sent).toEqual([
        {
          t: 'input',
          seq: 1,
          ct: 5,
          mi: { f: 1, b: 0, tl: 0, tr: 0, sl: 0, sr: 0, j: 0, dv: 0, sf: 0 },
        },
        {
          t: 'input',
          seq: 2,
          ct: 6,
          mi: { f: 0, b: 0, tl: 0, tr: 0, sl: 1, sr: 0, j: 0, dv: 0, sf: 0 },
          facing: 0.25,
        },
      ]);
    } finally {
      (globalThis as any).WebSocket = oldWebSocket;
    }
  });

  it('bounds movement v2 input echo telemetry to the legacy window', () => {
    const client = bareClient(1, { movementWireVersion: 2 });
    (client as any).ws = {
      readyState: 1,
      bufferedAmount: 0,
      send: () => {},
    };
    const oldWebSocket = (globalThis as any).WebSocket;
    (globalThis as any).WebSocket = { OPEN: 1 };
    try {
      for (let ct = 0; ct < 121; ct++) {
        expect(client.sendMovementFrame({ ct, mi: client.moveInput, facing: null }, ct)).toBe(true);
      }
      expect((client as any).pendingInputSeqSentAt.size).toBe(120);
      expect([...(client as any).pendingInputSeqSentAt.keys()].slice(0, 2)).toEqual([2, 3]);
    } finally {
      (globalThis as any).WebSocket = oldWebSocket;
    }
  });

  // The camera swim steer is the one graded movement field, and it rides along
  // only when it actually grades something: absent means full rate on the far
  // side (swimSteerRate), so a land frame — and a full-rate keyboard dive — must
  // stay byte-identical to what this client always sent.
  it('sends the swim steer only while it grades the dive', () => {
    const client = bareClient(1);
    const sent: any[] = [];
    (client as any).ws = {
      readyState: 1,
      send: (payload: string) => sent.push(JSON.parse(payload)),
    };
    const oldWebSocket = (globalThis as any).WebSocket;
    (globalThis as any).WebSocket = { OPEN: 1 };
    try {
      const last = () => sent[sent.length - 1].mi;
      Object.assign(client.moveInput, { forward: true });
      expect(client.flushInput(100)).toBe(true);
      expect(last().ss).toBeUndefined(); // walking: unchanged payload

      Object.assign(client.moveInput, { dive: true, swimSteer: 1 });
      expect(client.flushInput(200)).toBe(true);
      expect(last().dv).toBe(1);
      expect(last().ss).toBeUndefined(); // full rate is the default

      Object.assign(client.moveInput, { swimSteer: 0.5 });
      expect(client.flushInput(300)).toBe(true);
      expect(last().ss).toBe(0.5); // ...and a feathered one is carried

      // A steer CHANGE is a movement change: the signature has to notice, or
      // the rate would stick at whatever the last sent frame said.
      Object.assign(client.moveInput, { swimSteer: 0.5 });
      expect(client.flushInput(400)).toBe(false);
      Object.assign(client.moveInput, { swimSteer: 1 });
      expect(client.flushInput(500)).toBe(true);
      expect(last().ss).toBeUndefined();
    } finally {
      (globalThis as any).WebSocket = oldWebSocket;
    }
  });

  it('reconstructs stacking-debuff stack counts from the wire (Armor Shear)', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      ents: [
        {
          id: 2,
          k: 'mob',
          tid: 'wolf',
          nm: 'Wolf',
          lv: 3,
          x: 0,
          y: 0,
          z: 0,
          f: 0,
          hp: 40,
          mhp: 40,
          auras: [
            {
              id: 'sunder_armor',
              name: 'Armor Shear',
              kind: 'sunder',
              rem: 30,
              dur: 30,
              stacks: 3,
            },
          ],
        },
      ],
    });
    const aura = client.entities.get(2)?.auras.find((a) => a.kind === 'sunder');
    expect(aura?.stacks, 'client should mirror the wire stack count').toBe(3);
  });

  it('always wires Druid engine bank stages, including zero and one', () => {
    // The sparsity rule omits stacks below 2, but the engine banks teach their
    // live stage (auras_view badge + aura_effect tooltip) at 0 and 1 too, and
    // the decode side cannot tell "absent because 1" from "absent because 0".
    const sim = new Sim({ seed: 33, playerClass: 'druid', autoEquip: true });
    for (const stacks of [0, 1] as const) {
      sim.player.auras = [
        {
          id: 'moontide',
          name: 'Moontide',
          kind: 'moontide',
          remaining: 3600,
          duration: 3600,
          value: 0,
          stacks,
          sourceId: sim.playerId,
          school: 'nature',
        },
      ];
      const wire = wireEntity(sim.player) as {
        auras?: { id: string; stacks?: number }[];
      };
      const wired = wire.auras?.find((a) => a.id === 'moontide');
      expect(wired?.stacks, `the wire must carry the ${stacks}-stage bank`).toBe(stacks);

      const client = bareClient(sim.playerId + 1000);
      (client as any).applySnapshot({
        t: 'snap',
        ents: [wireEntity(sim.player)],
      });
      const mirrored = client.entities.get(sim.playerId)?.auras.find((a) => a.id === 'moontide');
      expect(mirrored?.stacks, `the mirror must read the ${stacks}-stage bank`).toBe(stacks);
    }
  });

  it('reconstructs charge-limited aura charges from the wire (Thunder Ward)', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      ents: [
        {
          id: 3,
          k: 'player',
          tid: '',
          nm: 'Shaman',
          lv: 12,
          x: 0,
          y: 0,
          z: 0,
          f: 0,
          hp: 200,
          mhp: 200,
          auras: [
            {
              id: 'lightning_shield',
              name: 'Thunder Ward',
              kind: 'thorns',
              rem: 600,
              dur: 600,
              charges: 2,
            },
          ],
        },
      ],
    });
    const aura = client.entities.get(3)?.auras.find((a) => a.id === 'lightning_shield');
    expect(aura?.charges, 'client should mirror the wire charge count').toBe(2);
  });

  it('round-trips the aura caster id (src) so own-aura prominence works online', () => {
    // Drives the REAL server emit (wireEntity) into the REAL client mirror: a
    // regression that drops either the `src` emission or the online.ts decode
    // would silently decode every online aura to sourceId 0, degrading the
    // target strip's ownFirst dot/hot prominence online while offline keeps it
    // (the stacks/charges sibling pins above follow the same pattern).
    const sim = new Sim({
      seed: 7,
      playerClass: 'warrior',
      autoEquip: true,
      world: WIRE_TEST_WORLD,
    });
    const e = sim.entities.get(sim.playerId)!;
    e.auras.push(
      {
        id: 'deep_wounds',
        name: 'Gaping Wounds',
        kind: 'dot',
        remaining: 9,
        duration: 9,
        value: 5,
        sourceId: 42,
        school: 'physical',
      },
      {
        id: 'battle_shout',
        name: 'Battle Shout',
        kind: 'buff_ap',
        remaining: 120,
        duration: 120,
        value: 20,
        sourceId: 0,
        school: 'physical',
      },
    );
    const w = wireEntity(e) as { auras: { id: string; src?: number }[] };
    expect(w.auras.find((a) => a.id === 'deep_wounds')?.src, 'server ships the caster id').toBe(42);
    expect(
      'src' in (w.auras.find((a) => a.id === 'battle_shout') ?? {}),
      'a sourceless aura omits src to stay lean',
    ).toBe(false);

    const client = bareClient(e.id + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    const mirrored = client.entities.get(e.id)?.auras;
    expect(
      mirrored?.find((a) => a.id === 'deep_wounds')?.sourceId,
      'client mirrors the caster id',
    ).toBe(42);
    expect(
      mirrored?.find((a) => a.id === 'battle_shout')?.sourceId,
      'an omitted src decodes to 0',
    ).toBe(0);
  });

  it('round-trips next-cast empowerment scope for online action-bar glows', () => {
    const sim = new Sim({ seed: 7, playerClass: 'priest', autoEquip: true });
    const e = sim.entities.get(sim.playerId)!;
    e.auras.push({
      id: 'pri_searing_light',
      name: 'Searing Light',
      kind: 'next_cast_free',
      remaining: 8,
      duration: 8,
      value: 0,
      sourceId: e.id,
      school: 'holy',
      empowerAbilities: ['smite'],
    });
    const w = wireEntity(e) as { auras: { id: string; emp?: string[] }[] };
    expect(w.auras.find((a) => a.id === 'pri_searing_light')?.emp).toEqual(['smite']);

    const client = bareClient(e.id + 1000);
    (client as any).applySnapshot({ t: 'snap', ents: [w] });
    const aura = client.entities.get(e.id)?.auras.find((a) => a.id === 'pri_searing_light');
    expect(aura?.empowerAbilities).toEqual(['smite']);
  });

  it('round-trips Priest relationship and Gloomtithe presentation state online', () => {
    const sim = new Sim({ seed: 29, playerClass: 'priest', autoEquip: true });
    const e = sim.player;
    e.auras.push(
      {
        id: 'priest_doctrine',
        name: 'Doctrine',
        kind: 'doctrine',
        remaining: 30,
        duration: 30,
        value: 0.3,
        sourceId: e.id,
        school: 'holy',
      },
      {
        id: 'seraphic_vigil',
        name: 'Seraphic Vigil',
        kind: 'heal_echo',
        remaining: 30,
        duration: 30,
        value: 180,
        sourceId: e.id,
        school: 'holy',
      },
      {
        id: 'priest_gloomtithe',
        name: 'Gloomtithe',
        kind: 'gloomtithe',
        remaining: 15,
        duration: 15,
        value: 0,
        stacks: 5,
        sourceId: e.id,
        school: 'shadow',
      },
      {
        id: 'priest_effigy',
        name: 'Effigy',
        kind: 'hex',
        remaining: 18,
        duration: 18,
        value: 0.3,
        sourceId: e.id,
        school: 'shadow',
      },
    );

    const client = bareClient(e.id + 1000, { playerClass: 'priest' });
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(e)] });
    const mirrored = client.entities.get(e.id);
    if (!mirrored) throw new Error('online priest missing');

    expect(priestMarkerStateForAuras(mirrored.auras, emptyPriestMarkerState())).toEqual({
      doctrine: true,
      vigil: true,
      dirge: false,
      effigy: true,
      gloomtitheStacks: 5,
      summonReady: true,
    });
  });

  it('round-trips the Lingering Dread marker and clears it in place when the wire omits it', () => {
    const sim = new Sim({ seed: 7, playerClass: 'warrior', autoEquip: true });
    const e = sim.entities.get(sim.playerId)!;
    const fearAura: Aura = {
      id: 'fear_incap',
      name: 'Fear',
      kind: 'incapacitate',
      remaining: 8,
      duration: 8,
      value: 0,
      sourceId: e.id,
      school: 'shadow',
      breakThreshold: 25,
    };
    e.auras.push(fearAura);
    const wired = wireEntity(e) as { auras: { id: string; bt?: 1 }[] };
    expect(wired.auras.find((a) => a.id === 'fear_incap')?.bt).toBe(1);

    const client = bareClient(e.id + 1000);
    const apply = (): void => {
      const snap = JSON.parse(JSON.stringify({ t: 'snap', ents: [wireEntity(e)] }));
      (client as any).applySnapshot(snap);
    };
    apply();
    const mirroredEntity = client.entities.get(e.id);
    if (!mirroredEntity) throw new Error('mirrored entity missing');
    const mirrored = mirroredEntity.auras.find((a) => a.id === 'fear_incap');
    if (!mirrored) throw new Error('mirrored fear aura missing');
    expect(mirrored.breakThreshold).toBe(1);

    fearAura.breakThreshold = undefined;
    apply();
    expect(client.entities.get(e.id)!.auras.find((a) => a.id === 'fear_incap')).toBe(mirrored);
    expect(mirrored.breakThreshold).toBeUndefined();
  });

  it('snaps the interpolation anchor on a teleport but tweens normal moves', () => {
    const client = bareClient(1);
    const ent = (x: number, z: number) => ({
      id: 2,
      k: 'mob',
      tid: 'wolf',
      nm: 'Wolf',
      lv: 3,
      x,
      y: 0,
      z,
      f: 0,
      hp: 40,
      mhp: 40,
    });
    const apply = (x: number, z: number) => (client as any).applySnapshot({ ents: [ent(x, z)] });

    // first sight: anchor initialised to the spawn pose
    apply(10, 20);
    let e = client.entities.get(2)!;
    expect(e.prevPos).toMatchObject({ x: 10, z: 20 });

    // a normal step keeps the anchor behind the new pose so the renderer can
    // interpolate across the gap (anchor stays at the previous server pose)
    apply(12, 21);
    e = client.entities.get(2)!;
    expect(e.pos).toMatchObject({ x: 12, z: 21 });
    expect(e.prevPos.x).not.toBe(12);
    expect(e.prevPos.z).not.toBe(21);

    // a teleport is a discontinuity: the anchor snaps to the destination so
    // the entity does not streak across the map over the next interval
    apply(220, 240);
    e = client.entities.get(2)!;
    expect(e.pos).toMatchObject({ x: 220, z: 240 });
    expect(e.prevPos).toMatchObject({ x: 220, z: 240 });
  });

  it('keeps previous structures when delta fields are omitted', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Testa');
    const client = bareClient(session.pid);

    server.sim.addItem('conjured_water', 1, session.pid);
    broadcast(server);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.inventory.length).toBeGreaterThan(0);
    const invRef = client.inventory;
    const qlogRef = client.questLog;
    const qdoneRef = client.questsDone;
    const cdsRef = client.player.cooldowns;

    fc.sent.length = 0;
    server.sim.tick();
    broadcast(server);
    (client as any).applySnapshot(lastSnap(fc.sent));
    // omitted fields neither reset nor get rebuilt
    expect(client.inventory).toBe(invRef);
    expect(client.questLog).toBe(qlogRef);
    expect(client.questsDone).toBe(qdoneRef);
    expect(client.player.cooldowns).toBe(cdsRef);

    fc.sent.length = 0;
    server.sim.addItem('baked_bread', 1, session.pid);
    broadcast(server);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.inventory).not.toBe(invRef);
    expect(client.inventory.some((s) => s.itemId === 'baked_bread')).toBe(true);
  });
});

describe('despawn grace (anti-flicker)', () => {
  // A full ("first sight") wire record carrying identity, so applyWire creates
  // the entity rather than skipping it as a half-initialized lite ghost.
  function fullWire(id: number, x: number, z: number, extra: Record<string, unknown> = {}) {
    return {
      id,
      k: 'player',
      tid: 'warrior',
      nm: `E${id}`,
      lv: 1,
      x,
      y: 0,
      z,
      f: 0,
      hp: 100,
      mhp: 100,
      ...extra,
    };
  }
  function snap(self: any, ents: any[], keep: number[] = []) {
    return { t: 'snap', tick: 1, time: 0, self, ents, keep };
  }

  let clock = 0;

  beforeEach(() => {
    clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retains a far entity briefly missing from a snapshot, then drops it after the grace window', () => {
    const c = bareClient(1);
    const self = () => fullWire(1, 0, 0);

    // Establish: self plus a far entity riding the interest boundary (~95yd).
    (c as any).applySnapshot(snap(self(), [fullWire(2, 95, 0)]));
    expect(c.entities.has(2)).toBe(true);

    // Boundary churn: it drops out of the next snapshot. Held, not deleted.
    clock += 50;
    (c as any).applySnapshot(snap(self(), []));
    expect(c.entities.has(2)).toBe(true);

    // Still gone, but within the grace window: still retained.
    clock += 200;
    (c as any).applySnapshot(snap(self(), []));
    expect(c.entities.has(2)).toBe(true);

    // Gone past the grace window: now really removed.
    clock += 600;
    (c as any).applySnapshot(snap(self(), []));
    expect(c.entities.has(2)).toBe(false);
  });

  it('clears the grace timer when the entity reappears (no flicker on re-entry)', () => {
    const c = bareClient(1);
    const self = () => fullWire(1, 0, 0);
    const ent2 = c.entities; // ref to the live map

    (c as any).applySnapshot(snap(self(), [fullWire(2, 95, 0)]));
    const created = ent2.get(2);

    clock += 50;
    (c as any).applySnapshot(snap(self(), [])); // briefly missing
    clock += 50;
    (c as any).applySnapshot(snap(self(), [fullWire(2, 96, 0)])); // back
    // Same entity object retained the whole time — the renderer never tore down
    // and rebuilt its view, so no visible flash.
    expect(ent2.get(2)).toBe(created);

    // Marker cleared, so a later miss starts a fresh grace window rather than
    // counting from the earlier one.
    clock += 5000;
    (c as any).applySnapshot(snap(self(), []));
    expect(c.entities.has(2)).toBe(true);
  });

  it('treats a `keep`-listed entity as present (tier-throttle is never "missing")', () => {
    const c = bareClient(1);
    const self = () => fullWire(1, 0, 0);

    (c as any).applySnapshot(snap(self(), [fullWire(2, 95, 0)]));
    expect(c.entities.has(2)).toBe(true);

    // First a genuine omission so the grace timer is actually armed — without
    // this the `missingSince.has(2)` assertion below would be trivially false
    // and never exercise the keep-clears-timer path.
    clock += 50;
    (c as any).applySnapshot(snap(self(), []));
    expect(c.entities.has(2)).toBe(true);
    expect((c as any).missingSince.has(2)).toBe(true);

    // Now a distance-tier-throttled snapshot omits it from `ents` but lists it
    // in `keep`, so it counts as seen — retained, and the armed grace timer is
    // cleared.
    clock += 50;
    (c as any).applySnapshot(snap(self(), [], [2]));
    expect(c.entities.has(2)).toBe(true);
    expect((c as any).missingSince.has(2)).toBe(false);

    // Because the timer was cleared, a genuine later miss starts a fresh grace
    // window (held now, not deleted as if it had been missing since the throttle).
    clock += 5000;
    (c as any).applySnapshot(snap(self(), []));
    expect(c.entities.has(2)).toBe(true);
  });

  it('drops a close-range disappearance immediately (preserves instant stealth-vanish)', () => {
    const c = bareClient(1);
    const self = () => fullWire(1, 0, 0);

    (c as any).applySnapshot(snap(self(), [fullWire(2, 10, 0)]));
    expect(c.entities.has(2)).toBe(true);

    // A nearby enemy going stealth stops being observable and is omitted. It
    // must vanish at once — no grace for close-range disappearances.
    clock += 50;
    (c as any).applySnapshot(snap(self(), []));
    expect(c.entities.has(2)).toBe(false);
  });
});

// Guild name rides the identity wire (terse key `gd`) so nearby players' plates
// can show "<Guild>" under the name. setPlayerGuild is the server's only writer;
// offline/headless never call it, so the field stays ''.
describe('guild nameplate wire', () => {
  it('carries the guild name through wireEntity only when set', () => {
    const sim = new Sim({
      seed: 1,
      playerClass: 'warrior',
      noPlayer: true,
      world: WIRE_TEST_WORLD,
    });
    const pid = sim.addPlayer('warrior', 'Thaldrin');

    expect(wireEntity(sim.entities.get(pid)!).gd).toBeUndefined();

    sim.setPlayerGuild(pid, 'Silver Hand');
    expect(wireEntity(sim.entities.get(pid)!).gd).toBe('Silver Hand');

    // leaving the guild clears the field, so the line disappears for viewers
    sim.setPlayerGuild(pid, '');
    expect(wireEntity(sim.entities.get(pid)!).gd).toBeUndefined();
  });

  it('restores entity.guild on the client from a full record', () => {
    const client = bareClient(99);
    const base = {
      id: 7,
      k: 'player',
      tid: 'warrior',
      nm: 'Brae',
      lv: 5,
      x: 0,
      y: 0,
      z: 0,
      f: 0,
      hp: 100,
      mhp: 100,
    };

    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ ...base, gd: 'Silver Hand' }],
    });
    expect(client.entities.get(7)?.guild).toBe('Silver Hand');

    // a later full record without `gd` means "no guild" → reset to ''
    (client as any).applySnapshot({ t: 'snap', ents: [base] });
    expect(client.entities.get(7)?.guild).toBe('');
  });

  it('patches only the matching social guild from a structured rename event', () => {
    const client = bareClient(99);
    client.socialInfo = {
      friends: [],
      blocks: [],
      ignores: [],
      guild: {
        id: 7,
        name: 'Silver Hand',
        rank: 'member',
        motd: '',
        motdSetBy: '',
        members: [],
        events: [],
        pledgeSettings: { enabled: true, minLevel: 1, note: '', newPlayerFriendly: false },
        pledges: [],
        tier: 0,
      },
      myPledge: null,
    };
    (client as any).socialDirty = false;
    const internals = client as unknown as { onMessage(raw: string): void };

    internals.onMessage(
      JSON.stringify({
        t: 'events',
        list: [{ type: 'guildRenamed', guildId: 7, newName: 'Dawn Guard' }],
      }),
    );

    expect(client.socialInfo?.guild?.name).toBe('Dawn Guard');
    expect(client.consumeSocialChanged()).toBe(true);

    internals.onMessage(
      JSON.stringify({
        t: 'events',
        list: [{ type: 'guildRenamed', guildId: 8, newName: 'Wrong Guild' }],
      }),
    );
    expect(client.socialInfo?.guild?.name).toBe('Dawn Guard');
    expect(client.consumeSocialChanged()).toBe(false);
  });

  it('stamps the live server entity and emits one event without a social snapshot', () => {
    const server = new GameServer();
    const socialSnapshot = vi.spyOn(server as any, 'sendSocialSnapshot');
    const socket = fakeWs();
    const session = joinServer(server, socket, 71, 'Brae');
    server.sim.setPlayerGuild(session.pid, 'Silver Hand');
    socialSnapshot.mockClear();
    socket.sent.length = 0;

    server.social.guildRenamed(7, 'Silver Hand', 'Dawn Guard', [session.characterId]);

    expect(server.sim.entities.get(session.pid)?.guild).toBe('Dawn Guard');
    expect(socket.sent).toContainEqual({
      t: 'events',
      list: [{ type: 'guildRenamed', guildId: 7, newName: 'Dawn Guard' }],
    });
    expect(socialSnapshot).not.toHaveBeenCalled();
  });

  it('reports only socket-connected character ids to cheap admin reads', () => {
    const server = new GameServer();
    const connected = joinServer(server, fakeWs(), 81, 'Connected');
    const linkdead = joinServer(server, fakeWs(), 82, 'Linkdead');
    linkdead.linkdead = true;

    expect(server.liveCharacterIds()).toEqual(new Set([connected.characterId]));
  });
});

// The Book of Deeds active title rides the identity wire (key `title`, a deed
// id, never display text) so other players' titles reach nameplates/inspect.
// Emitted only when non-null (mobs and untitled players pay zero bytes); the
// sim validator (src/sim/deeds.ts setActiveTitle) is the only writer.
describe('active title wire (Book of Deeds)', () => {
  it('carries the title deed id through wireEntity only when set', () => {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Thaldrin');
    const e = sim.entities.get(pid)!;
    const meta = sim.players.get(pid)!;
    expect(wireEntity(e).title).toBeUndefined();

    // earn a title-reward deed, then select it through the sim setter
    meta.deedsEarned.set('prog_veteran', '2026-07-08');
    sim.setActiveTitle('prog_veteran', pid);
    expect(wireEntity(e).title).toBe('prog_veteran');

    // clearing the title drops the key, so the line disappears for viewers
    sim.setActiveTitle(null, pid);
    expect(wireEntity(e).title).toBeUndefined();
  });

  it('restores entity.title on the client from a full record', () => {
    const client = bareClient(99);
    const base = {
      id: 7,
      k: 'player',
      tid: 'warrior',
      nm: 'Brae',
      lv: 5,
      x: 0,
      y: 0,
      z: 0,
      f: 0,
      hp: 100,
      mhp: 100,
    };

    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ ...base, title: 'prog_veteran' }],
    });
    expect(client.entities.get(7)?.title).toBe('prog_veteran');

    // a later full record without `title` means "untitled" -> reset to null
    (client as any).applySnapshot({ t: 'snap', ents: [base] });
    expect(client.entities.get(7)?.title).toBeNull();
  });

  it('server dispatch shape-checks the payload and routes through the sim validator', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Titled');
    const sim = server.sim;
    const meta = sim.players.get(session.pid)!;
    const e = sim.entities.get(session.pid)!;
    meta.deedsEarned.set('prog_veteran', '2026-07-08');

    // a non-string, non-null payload never reaches the sim (silent no-op)
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'deed_set_title', deedId: 42 }));
    expect(meta.activeTitle).toBeNull();
    expect(e.title).toBeNull();

    // a raw frame naming an UNEARNED deed is refused by the sim validator
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'deed_set_title',
        deedId: 'prog_champion',
      }),
    );
    expect(meta.activeTitle).toBeNull();
    expect(e.title).toBeNull();

    // the earned title-reward deed is accepted and echoes on the snapshot
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'deed_set_title',
        deedId: 'prog_veteran',
      }),
    );
    expect(meta.activeTitle).toBe('prog_veteran');
    expect(e.title).toBe('prog_veteran');
    broadcast(server);
    expect(lastSnap(fc.sent).self.atitle).toBe('prog_veteran');
  });

  it('the ClientWorld send frame round-trips through the server dispatch (key lockstep)', () => {
    // Drive the REAL ClientWorld send path (cmd -> rawCmd -> ws.send) and feed
    // the produced frame verbatim into server.handleMessage, so a key rename
    // on EITHER side (deedId vs anything else) reddens here instead of
    // silently no-oping in production.
    const outbox: string[] = [];
    const client = bareClient(1);
    (client as any).connected = true;
    (client as any).ws = { readyState: 1, send: (p: string) => outbox.push(p) };
    client.setActiveTitle('prog_veteran');
    // Asserted HERE, between the select and the clear: the send writes NO
    // optimistic local copy (the mirror only moves when the server echo
    // lands), so a refused pick can never leave a phantom worn title on the
    // client. After the trailing clear this would read null either way.
    expect(client.activeTitle).toBeNull();
    client.setActiveTitle(null);
    expect(outbox.map((p) => JSON.parse(p))).toEqual([
      { t: 'cmd', cmd: 'deed_set_title', deedId: 'prog_veteran' },
      { t: 'cmd', cmd: 'deed_set_title', deedId: null },
    ]);

    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Lockstep');
    const meta = server.sim.players.get(session.pid)!;
    const e = server.sim.entities.get(session.pid)!;
    meta.deedsEarned.set('prog_veteran', '2026-07-08');
    server.handleMessage(session, outbox[0]); // the client-built select frame
    expect(meta.activeTitle).toBe('prog_veteran');
    expect(e.title).toBe('prog_veteran');
    server.handleMessage(session, outbox[1]); // the client-built clear frame
    expect(meta.activeTitle).toBeNull();
    expect(e.title).toBeNull();
  });

  it('a null payload through the server dispatch clears the title and echoes null', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Cleared');
    const sim = server.sim;
    const meta = sim.players.get(session.pid)!;
    const e = sim.entities.get(session.pid)!;
    meta.deedsEarned.set('prog_veteran', '2026-07-08');
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'deed_set_title',
        deedId: 'prog_veteran',
      }),
    );
    expect(meta.activeTitle).toBe('prog_veteran');

    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'deed_set_title', deedId: null }),
    );
    expect(meta.activeTitle).toBeNull();
    expect(e.title).toBeNull();
    broadcast(server);
    expect(lastSnap(fc.sent).self.atitle).toBeNull();
  });

  it('a mid-session unlock re-emits deeds and dstats on the next snapshot', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Unlocks');
    const sim = server.sim;
    const meta = sim.players.get(session.pid)!;

    broadcast(server); // first snapshot: full self state
    sim.tick(); // a quiet tick: nothing deed-related changed
    fc.sent.length = 0;
    broadcast(server);
    const quiet = lastSnap(fc.sent);
    expect(quiet.self).not.toHaveProperty('deeds');
    expect(quiet.self).not.toHaveProperty('dstats');

    // a real evaluator grant mid-session (duelsWon 0 -> 1 crosses the
    // pvp_duel_first_win threshold) must reach the client on the NEXT
    // snapshot, not the ~2s staggered backstop
    sim.ctx.bumpDeedStat(meta, 'duelsWon', 1);
    sim.tick();
    expect(meta.deedsEarned.has('pvp_duel_first_win')).toBe(true);
    fc.sent.length = 0;
    broadcast(server);
    const after = lastSnap(fc.sent);
    expect(after.self.deeds).toHaveProperty('pvp_duel_first_win');
    expect(after.self.dstats.counters.duelsWon).toBe(1);
    expect(after.self.renown).toBe(5); // exactly pvp_duel_first_win's renown, from a base of 0
  });

  it('a second client sees the first client entity title after the re-wire', () => {
    const server = new GameServer();
    const fcA = fakeWs();
    const a = joinServer(server, fcA, 1, 'Wearer');
    const fcB = fakeWs();
    const b = joinServer(server, fcB, 2, 'Viewer');
    const sim = server.sim;
    sim.players.get(a.pid)!.deedsEarned.set('prog_veteran', '2026-07-08');

    // before the title: B's view of A carries no `title` key
    broadcast(server);
    const viewerB = bareClient(b.pid);
    (viewerB as any).applySnapshot(lastSnap(fcB.sent));
    expect(viewerB.entities.get(a.pid)?.title ?? null).toBeNull();

    // A selects the title; the identity change re-wires A as a full record on
    // the next tick (the per-entity wire cache re-serializes at most once per
    // sim tick, so the tick between command and broadcast mirrors production)
    server.handleMessage(
      a,
      JSON.stringify({
        t: 'cmd',
        cmd: 'deed_set_title',
        deedId: 'prog_veteran',
      }),
    );
    sim.tick();
    fcB.sent.length = 0;
    broadcast(server);
    (viewerB as any).applySnapshot(lastSnap(fcB.sent));
    expect(viewerB.entities.get(a.pid)?.title).toBe('prog_veteran');

    // A clears; the identity JSON loses the key, so A re-wires as a full
    // record WITHOUT `title` and B's mirror must return to null (the ?? null
    // default in the apply, not a stale carry-over)
    server.handleMessage(a, JSON.stringify({ t: 'cmd', cmd: 'deed_set_title', deedId: null }));
    sim.tick();
    fcB.sent.length = 0;
    broadcast(server);
    (viewerB as any).applySnapshot(lastSnap(fcB.sent));
    expect(viewerB.entities.get(a.pid)?.title).toBeNull();
  });

  it('a fresh player wires an empty earned map and null title that decode faithfully', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Fresh');
    broadcast(server);
    const snap = lastSnap(fc.sent);
    // empty-value fidelity on the wire (the 40-key presence test above only
    // proves the keys ride the first snapshot)
    expect(snap.self.deeds).toEqual({});
    expect(snap.self.atitle).toBeNull();
    expect(snap.self.renown).toBe(0);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.deedsEarned.size).toBe(0);
    expect(client.activeTitle).toBeNull();
    expect(client.renown).toBe(0);
  });
});

// The Book of Deeds nameplate border rides the identity wire (key `border`, a
// deed id, never the reward slug and never display text) so other players'
// borders reach nameplates/inspect. Emitted only when non-null (mobs and
// borderless players pay zero bytes); the sim validator (src/sim/deeds.ts
// setActiveBorder) is the only writer. Every arm is the exact sibling of the
// active-title suite above, plus the cross-kind rejection both ways: the two
// cosmetics share one earned set and one reward field, so a validator that
// checked "has a reward" instead of "has a reward of MY kind" would let a
// title ride the border wire.
describe('active border wire (Book of Deeds)', () => {
  // prog_prestige_10 rewards { kind: 'border', slug: 'prestige_laurels' };
  // prog_veteran rewards a title. The pair is what makes the kind checks
  // below decisive (tests/deeds_content.test.ts pins the four border deeds).
  const BORDER_DEED = 'prog_prestige_10';
  const TITLE_DEED = 'prog_veteran';

  it('carries the border deed id through wireEntity only when set', () => {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Thaldrin');
    const e = sim.entities.get(pid)!;
    const meta = sim.players.get(pid)!;
    expect(wireEntity(e).border).toBeUndefined();

    // earn a border-reward deed, then select it through the sim setter
    meta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    sim.setActiveBorder(BORDER_DEED, pid);
    expect(wireEntity(e).border).toBe(BORDER_DEED);

    // clearing the border drops the key, so the frame disappears for viewers
    sim.setActiveBorder(null, pid);
    expect(wireEntity(e).border).toBeUndefined();
  });

  it('rejects a cross-kind deed in BOTH directions and never crosses the two wire fields', () => {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Crosskind');
    const e = sim.entities.get(pid)!;
    const meta = sim.players.get(pid)!;
    meta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    meta.deedsEarned.set(TITLE_DEED, '2026-07-08');

    // an EARNED title deed is not a border: the border setter refuses it
    sim.setActiveBorder(TITLE_DEED, pid);
    expect(meta.activeBorder).toBeNull();
    expect(wireEntity(e).border).toBeUndefined();

    // and an EARNED border deed is not a title: the title setter refuses it
    sim.setActiveTitle(BORDER_DEED, pid);
    expect(meta.activeTitle).toBeNull();
    expect(wireEntity(e).title).toBeUndefined();

    // each accepts its own kind, and neither write lands on the other's field
    sim.setActiveBorder(BORDER_DEED, pid);
    sim.setActiveTitle(TITLE_DEED, pid);
    expect(wireEntity(e).border).toBe(BORDER_DEED);
    expect(wireEntity(e).title).toBe(TITLE_DEED);
  });

  it('restores entity.border on the client from a full record', () => {
    const client = bareClient(99);
    const base = {
      id: 7,
      k: 'player',
      tid: 'warrior',
      nm: 'Brae',
      lv: 5,
      x: 0,
      y: 0,
      z: 0,
      f: 0,
      hp: 100,
      mhp: 100,
    };

    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ ...base, border: BORDER_DEED }],
    });
    expect(client.entities.get(7)?.border).toBe(BORDER_DEED);

    // a later full record without `border` means "borderless" -> reset to null
    (client as any).applySnapshot({ t: 'snap', ents: [base] });
    expect(client.entities.get(7)?.border).toBeNull();
  });

  it('server dispatch shape-checks the payload and routes through the sim validator', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Bordered');
    const sim = server.sim;
    const meta = sim.players.get(session.pid)!;
    const e = sim.entities.get(session.pid)!;
    meta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    // The sim validator refuses a non-string too, so a state-only assertion
    // cannot tell the server's shape check apart from the sim's: it stays
    // green with the check deleted. Spy on the CALL, which is exactly what the
    // shape check exists to prevent.
    const setter = vi.spyOn(server.sim, 'setActiveBorder');

    // a non-string, non-null payload never reaches the sim (silent no-op)
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId: 42 }));
    expect(setter).not.toHaveBeenCalled();
    expect(meta.activeBorder).toBeNull();
    expect(e.border).toBeNull();

    // a raw frame naming an UNEARNED border deed DOES reach the sim (a string
    // clears the shape check) and is refused there by the validator
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'deed_set_border',
        deedId: 'dgn_deepward',
      }),
    );
    expect(setter).toHaveBeenCalledWith('dgn_deepward', session.pid);
    expect(meta.activeBorder).toBeNull();
    expect(e.border).toBeNull();
    setter.mockRestore();

    // the earned border-reward deed is accepted and echoes on the snapshot
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId: BORDER_DEED }),
    );
    expect(meta.activeBorder).toBe(BORDER_DEED);
    expect(e.border).toBe(BORDER_DEED);
    broadcast(server);
    expect(lastSnap(fc.sent).self.aborder).toBe(BORDER_DEED);
  });

  it('the ClientWorld send frame round-trips through the server dispatch (key lockstep)', () => {
    // Same reasoning as the title arm: drive the REAL ClientWorld send path and
    // feed the produced frame verbatim into server.handleMessage, so a key
    // rename on EITHER side reddens here instead of silently no-oping.
    const outbox: string[] = [];
    const client = bareClient(1);
    (client as any).connected = true;
    (client as any).ws = { readyState: 1, send: (p: string) => outbox.push(p) };
    client.setActiveBorder(BORDER_DEED);
    // Same as the title arm, and asserted at the same point: no optimistic
    // local copy, so the mirror stays null between the select and the echo.
    expect(client.activeBorder).toBeNull();
    client.setActiveBorder(null);
    expect(outbox.map((p) => JSON.parse(p))).toEqual([
      { t: 'cmd', cmd: 'deed_set_border', deedId: BORDER_DEED },
      { t: 'cmd', cmd: 'deed_set_border', deedId: null },
    ]);

    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Lockstep');
    const meta = server.sim.players.get(session.pid)!;
    const e = server.sim.entities.get(session.pid)!;
    meta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    server.handleMessage(session, outbox[0]); // the client-built select frame
    expect(meta.activeBorder).toBe(BORDER_DEED);
    expect(e.border).toBe(BORDER_DEED);
    server.handleMessage(session, outbox[1]); // the client-built clear frame
    expect(meta.activeBorder).toBeNull();
    expect(e.border).toBeNull();
  });

  it('a null payload through the server dispatch clears the border and echoes null', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Cleared');
    const sim = server.sim;
    const meta = sim.players.get(session.pid)!;
    const e = sim.entities.get(session.pid)!;
    meta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId: BORDER_DEED }),
    );
    expect(meta.activeBorder).toBe(BORDER_DEED);

    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId: null }),
    );
    expect(meta.activeBorder).toBeNull();
    expect(e.border).toBeNull();
    broadcast(server);
    expect(lastSnap(fc.sent).self.aborder).toBeNull();
  });

  it('a second client sees the first client entity border after the re-wire', () => {
    const server = new GameServer();
    const fcA = fakeWs();
    const a = joinServer(server, fcA, 1, 'Wearer');
    const fcB = fakeWs();
    const b = joinServer(server, fcB, 2, 'Viewer');
    const sim = server.sim;
    sim.players.get(a.pid)!.deedsEarned.set(BORDER_DEED, '2026-07-08');

    // before the border: B's view of A carries no `border` key
    broadcast(server);
    const viewerB = bareClient(b.pid);
    (viewerB as any).applySnapshot(lastSnap(fcB.sent));
    expect(viewerB.entities.get(a.pid)?.border ?? null).toBeNull();

    // A selects the border; the identity change re-wires A as a full record on
    // the next tick (the per-entity wire cache re-serializes at most once per
    // sim tick, so the tick between command and broadcast mirrors production)
    server.handleMessage(
      a,
      JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId: BORDER_DEED }),
    );
    sim.tick();
    fcB.sent.length = 0;
    broadcast(server);
    (viewerB as any).applySnapshot(lastSnap(fcB.sent));
    expect(viewerB.entities.get(a.pid)?.border).toBe(BORDER_DEED);

    // A clears; the identity JSON loses the key, so A re-wires as a full
    // record WITHOUT `border` and B's mirror must return to null (the ?? null
    // default in the apply, not a stale carry-over)
    server.handleMessage(a, JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId: null }));
    sim.tick();
    fcB.sent.length = 0;
    broadcast(server);
    (viewerB as any).applySnapshot(lastSnap(fcB.sent));
    expect(viewerB.entities.get(a.pid)?.border).toBeNull();
  });

  it('a fresh player wires a null border that decodes faithfully', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Fresh');
    broadcast(server);
    const snap = lastSnap(fc.sent);
    // empty-value fidelity on the wire (the delta-key presence test only
    // proves the key rides the first snapshot)
    expect(snap.self.aborder).toBeNull();
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.activeBorder).toBeNull();
  });

  it('cannot redirect the write to another player: pid comes from the session, not the payload', () => {
    // This is currently safe only because dispatch binds `const pid = session.pid`
    // once and never rebinds it in the switch. Nothing else in the suite would
    // notice if a future edit read a pid from the message, so pin it here. BOTH
    // players earn the deed, so the only thing deciding whose border is written
    // is the resolved pid, not the validator.
    const server = new GameServer();
    const attacker = joinServer(server, fakeWs(), 1, 'Attacker');
    const victim = joinServer(server, fakeWs(), 2, 'Victim');
    const sim = server.sim;
    const attackerMeta = sim.players.get(attacker.pid)!;
    const victimMeta = sim.players.get(victim.pid)!;
    attackerMeta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    victimMeta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    for (const field of [
      'pid',
      'playerId',
      'target',
      'targetPid',
      'id',
      'entityId',
      'characterId',
      'sessionId',
    ]) {
      server.handleMessage(
        attacker,
        JSON.stringify({
          t: 'cmd',
          cmd: 'deed_set_border',
          deedId: BORDER_DEED,
          [field]: victim.pid,
        }),
      );
    }
    expect(
      victimMeta.activeBorder,
      'no message field may redirect the write to the victim',
    ).toBeNull();
    expect(sim.entities.get(victim.pid)!.border).toBeNull();
    // every accepted write landed on the session owner instead
    expect(attackerMeta.activeBorder).toBe(BORDER_DEED);
  });

  it('admits only null or a string: object, array, boolean, and an absent key never reach the sim', () => {
    // The existing dispatch arm pins the number case (deedId: 42); this covers
    // the other non-string shapes plus an OMITTED key (undefined, not null),
    // which falls through to a no-op rather than clearing. A real border is
    // seated first so a shape that slipped through and cleared it would show.
    const server = new GameServer();
    const session = joinServer(server, fakeWs(), 1, 'Shapes');
    const meta = server.sim.players.get(session.pid)!;
    meta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId: BORDER_DEED }),
    );
    expect(meta.activeBorder).toBe(BORDER_DEED);

    const setter = vi.spyOn(server.sim, 'setActiveBorder');
    for (const deedId of [{}, { deedId: BORDER_DEED }, [BORDER_DEED], [], true, false]) {
      server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId }));
    }
    // an omitted key is undefined, which is neither null nor a string
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'deed_set_border' }));
    expect(setter, 'only null or a string may reach the sim validator').not.toHaveBeenCalled();
    expect(meta.activeBorder).toBe(BORDER_DEED); // the worn border survived every one
    setter.mockRestore();
  });

  it('earns col_reliquary_rank_5 and wears it end to end (the Eternal Spoils acceptance id)', () => {
    // The acceptance criterion names col_reliquary_rank_5, but the wire arms above
    // use prog_prestige_10 (its cross-kind sibling makes the kind rejection
    // decisive). This composes the real rank-5 id through the whole earn -> select
    // -> wire -> slug chain so the named criterion is demonstrated, not just derived.
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Curator');
    const e = sim.entities.get(pid)!;
    const meta = sim.players.get(pid)!;
    const RANK5 = 'col_reliquary_rank_5';
    expect(sim.ctx.grantDeed(meta, RANK5)).toBe(true); // the real grant path
    sim.setActiveBorder(RANK5, pid);
    expect(meta.activeBorder).toBe(RANK5);
    expect(wireEntity(e).border).toBe(RANK5);
    expect(deedBorderSlug(RANK5)).toBe('reliquary_gilt');
  });
});

// The two Book of Deeds cosmetic sets share ONE per-session token bucket
// (server/cosmetic_op_guard.ts). Both `title` and `border` are identityFields
// members, so an accepted set bumps idVer and re-wires the FULL identity
// record to every in-range viewer BEFORE the distance-tier thinning, and the
// command lane alone would allow that at 30/s. These arms drive the REAL
// dispatch, and drive the guard's clock through Date.now (which is where
// handleMessage stamps its receive time) rather than reaching into the bucket.
describe('cosmetic set rate guard (one bucket for title and border)', () => {
  const BORDER_DEED = 'prog_prestige_10';
  const TITLE_DEED = 'prog_veteran';
  const NOW_MS = 1_700_000_000_000;
  let clock: ReturnType<typeof vi.spyOn> | null = null;

  const freezeAt = (ms: number): void => {
    clock?.mockRestore();
    clock = vi.spyOn(Date, 'now').mockReturnValue(ms) as ReturnType<typeof vi.spyOn>;
  };

  afterEach(() => {
    clock?.mockRestore();
    clock = null;
  });

  /** A joined session holding both cosmetic deeds, with the clock frozen so
   *  every frame below lands in the same second (the command lane's own burst
   *  is 60, far above these counts, so a refusal here is the cosmetic guard). */
  const wearer = () => {
    freezeAt(NOW_MS);
    const server = new GameServer();
    const session = joinServer(server, fakeWs(), 1, 'Flooder');
    const meta = server.sim.players.get(session.pid)!;
    meta.deedsEarned.set(BORDER_DEED, '2026-07-08');
    meta.deedsEarned.set(TITLE_DEED, '2026-07-08');
    return { server, session, meta };
  };

  const setBorder = (server: GameServer, session: ClientSession, id: string | null): void => {
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'deed_set_border', deedId: id }));
  };
  const setTitle = (server: GameServer, session: ClientSession, id: string | null): void => {
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'deed_set_title', deedId: id }));
  };

  it('pins the budget against disagreeing literals', () => {
    // The arms below spend COSMETIC_OP_BURST tokens, so they would follow a
    // silent budget change; these literals are what makes them decisive.
    expect(COSMETIC_OP_BURST).toBe(10);
    expect(COSMETIC_OP_REFILL_PER_SECOND).toBe(1);
  });

  it('lets a whole burst of alternating sets through, every one landing', () => {
    const { server, session, meta } = wearer();
    // Checked after EVERY frame: a guard that dropped one mid-burst would be
    // invisible to an end-state assertion on an even count.
    for (let i = 0; i < COSMETIC_OP_BURST; i++) {
      const wanted = i % 2 === 0 ? BORDER_DEED : null;
      setBorder(server, session, wanted);
      expect(meta.activeBorder, `set ${i} of the burst was dropped`).toBe(wanted);
    }
  });

  it('stops changing state past the budget, and the sim setter stops being called', () => {
    const { server, session, meta } = wearer();
    for (let i = 0; i < COSMETIC_OP_BURST - 1; i++) setBorder(server, session, BORDER_DEED);
    // The last token buys the state we then hold frozen through the flood.
    setBorder(server, session, BORDER_DEED);
    expect(meta.activeBorder).toBe(BORDER_DEED);

    // A state-only assertion cannot tell a dropped frame from one the sim
    // validator refused, so spy on the CALL: past the budget the frame never
    // reaches the sim at all.
    const setter = vi.spyOn(server.sim, 'setActiveBorder');
    for (let i = 0; i < 12; i++) setBorder(server, session, null);
    expect(setter).not.toHaveBeenCalled();
    expect(meta.activeBorder).toBe(BORDER_DEED);
    setter.mockRestore();
  });

  it('draws BOTH commands from the same bucket (titles exhaust it for borders)', () => {
    const { server, session, meta } = wearer();
    // Spend the whole budget on titles only.
    for (let i = 0; i < COSMETIC_OP_BURST; i++) {
      setTitle(server, session, i % 2 === 0 ? TITLE_DEED : null);
    }
    expect(meta.activeTitle).toBeNull(); // the even-count burst ends cleared

    // A perfectly valid border set now finds the shared bucket empty: two
    // buckets would let an alternating flooder buy twice the re-wire budget.
    const setter = vi.spyOn(server.sim, 'setActiveBorder');
    setBorder(server, session, BORDER_DEED);
    expect(setter).not.toHaveBeenCalled();
    expect(meta.activeBorder).toBeNull();
    setter.mockRestore();
  });

  it('refills one op per second of received time, and no more', () => {
    const { server, session, meta } = wearer();
    for (let i = 0; i < COSMETIC_OP_BURST; i++) setBorder(server, session, BORDER_DEED);
    setBorder(server, session, null);
    expect(meta.activeBorder).toBe(BORDER_DEED); // drained: the clear was dropped

    freezeAt(NOW_MS + 1000); // exactly one refilled token
    setBorder(server, session, null);
    expect(meta.activeBorder).toBeNull();
    setBorder(server, session, BORDER_DEED);
    expect(meta.activeBorder).toBeNull(); // and nothing beyond that one
  });

  it('books a cosmetic drop-cause metric when the bucket refuses a set', () => {
    // The refusal path in consumeCosmeticOp books wsMessageDropped('cosmetic')
    // and tallies into the abuse window; both could be deleted with every other
    // arm in this describe still green. Spy on the shared counters singleton
    // (gameMetricsCounters returns activeCounters) AFTER the burst so it only
    // sees the post-drain refusal.
    const { server, session } = wearer();
    for (let i = 0; i < COSMETIC_OP_BURST; i++) setBorder(server, session, BORDER_DEED);
    const dropped = vi.spyOn(gameMetricsCounters(), 'wsMessageDropped');
    setBorder(server, session, null); // bucket empty: refused, so booked
    expect(dropped).toHaveBeenCalledWith('cosmetic');
    dropped.mockRestore();
  });
});

// Equipped hand item ids ride the identity wire (terse keys `mh`/`oh`) so the
// renderer can show each player's held weapon models. Recomputed in
// recalcPlayerStats; the renderer maps them to GLBs (ITEM_WEAPON_VARIANTS).
describe('held weapon wire (mainhandItemId/offhandItemId)', () => {
  it('carries both equipped hand item ids through wireEntity', () => {
    const sim = new Sim({
      seed: 1,
      playerClass: 'warrior',
      noPlayer: true,
      world: WIRE_TEST_WORLD,
    });
    const pid = sim.addPlayer('warrior', 'Thaldrin');
    const e = sim.entities.get(pid)!;
    // a fresh warrior starts holding its class startWeapon
    expect(e.mainhandItemId).toBe('worn_sword');
    e.offhandItemId = 'eastbrook_buckler';
    expect(wireEntity(e).mh).toBe('worn_sword');
    expect(wireEntity(e).oh).toBe('eastbrook_buckler');
  });

  it('restores both held item ids on the client from a full record', () => {
    const client = bareClient(99);
    const base = {
      id: 7,
      k: 'player',
      tid: 'warrior',
      nm: 'Brae',
      lv: 5,
      x: 0,
      y: 0,
      z: 0,
      f: 0,
      hp: 100,
      mhp: 100,
    };

    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ ...base, mh: 'zealotsbane_blade', oh: 'eastbrook_buckler' }],
    });
    expect(client.entities.get(7)?.mainhandItemId).toBe('zealotsbane_blade');
    expect(client.entities.get(7)?.offhandItemId).toBe('eastbrook_buckler');

    // A later full record without either hand means "nothing equipped" → reset both.
    (client as any).applySnapshot({ t: 'snap', ents: [base] });
    expect(client.entities.get(7)?.mainhandItemId).toBeNull();
    expect(client.entities.get(7)?.offhandItemId).toBeNull();
  });
});

// Season 1 Armory: the active weapon-skin cosmetic rides the identity wire
// (terse key `wsk`, render-only like `mh`). Identity resend is a JSON compare,
// so an apply AND a detach must each produce a fresh full record for viewers;
// lite records leave the decoded value untouched.
describe('weapon skin wire (weaponSkinId)', () => {
  it('keeps the online optimistic bow and crossbow loadout mutually exclusive', () => {
    const client = bareClient(99);
    const internals = client as any;
    internals.connected = false;
    internals.accountCosmetics = {
      completedQuestIds: [],
      mechChromaIds: [],
      weaponSkinIds: ['winterbite', 'meteorlatch_crossbow'],
      weaponSkinLoadout: {},
      mountSkinIds: [],
    };
    internals.applySnapshot({
      t: 'snap',
      ents: [],
      self: {
        id: 99,
        k: 'player',
        tid: 'hunter',
        nm: 'Ranger',
        lv: 5,
        x: 0,
        y: 0,
        z: 0,
        f: 0,
        hp: 100,
        mhp: 100,
        mh: 'rusty_hatchet',
        res: 0,
        mres: 100,
        rtype: 'focus',
      },
    });

    client.changeWeaponSkin('winterbite', 'bow');
    client.changeWeaponSkin('meteorlatch_crossbow', 'crossbow');
    expect(client.player.weaponSkinLoadout).toEqual({
      crossbow: 'meteorlatch_crossbow',
    });
    expect(client.accountCosmetics.weaponSkinLoadout).toEqual({
      crossbow: 'meteorlatch_crossbow',
    });

    client.changeWeaponSkin('winterbite', 'bow');
    expect(client.player.weaponSkinLoadout).toEqual({ bow: 'winterbite' });
    expect(client.accountCosmetics.weaponSkinLoadout).toEqual({
      bow: 'winterbite',
    });
  });

  it('carries the active skin through wireEntity only while one is applied', () => {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Thaldrin');
    const e = sim.entities.get(pid)!;
    expect(wireEntity(e).wsk).toBeUndefined();

    // a fresh warrior holds worn_sword (a sword), so the sword skin attaches
    expect(sim.setWeaponSkin(pid, 'ice_fang_sword')).toBe(true);
    expect(wireEntity(e).wsk).toBe('ice_fang_sword');

    // detaching drops the key from the wire entirely
    sim.setWeaponSkin(pid, null, 'sword');
    expect(wireEntity(e).wsk).toBeUndefined();
  });

  it('restores entity.weaponSkinId from a full record; a lite record preserves it', () => {
    const client = bareClient(99);
    const base = {
      id: 7,
      k: 'player',
      tid: 'warrior',
      nm: 'Brae',
      lv: 5,
      x: 0,
      y: 0,
      z: 0,
      f: 0,
      hp: 100,
      mhp: 100,
    };

    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ ...base, wsk: 'ice_fang_sword' }],
    });
    expect(client.entities.get(7)?.weaponSkinId).toBe('ice_fang_sword');

    // a lite record (no identity fields) leaves the applied skin in place
    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ id: 7, x: 1, y: 0, z: 1, f: 0, hp: 100, mhp: 100 }],
    });
    expect(client.entities.get(7)?.weaponSkinId).toBe('ice_fang_sword');

    // a later full record without `wsk` means "no skin applied" → reset to null
    (client as any).applySnapshot({ t: 'snap', ents: [base] });
    expect(client.entities.get(7)?.weaponSkinId).toBeNull();
  });

  it('broadcasts wsk to nearby sessions as a full record on apply and drops it on detach', () => {
    const server = new GameServer();
    const fcA = fakeWs();
    const joined = server.join(fcA.ws, 1, 1, 'Skinner', 'warrior', null, false, {
      accountCosmetics: {
        completedQuestIds: [],
        mechChromaIds: [],
        weaponSkinIds: ['ice_fang_sword'],
        weaponSkinLoadout: {},
        mountSkinIds: [],
      },
    });
    if ('error' in joined) throw new Error(joined.error);
    const a = joined;
    a.blockListLoaded = true;
    const fcB = fakeWs();
    joinServer(server, fcB, 2, 'Watcher');

    // Before the apply, B's first-sight full record of A carries no wsk.
    broadcast(server);
    const before = lastSnap(fcB.sent)?.ents.find((r: any) => r.id === a.pid);
    expect(before?.k).toBe('player');
    expect(before?.wsk).toBeUndefined();

    server.handleMessage(
      a,
      JSON.stringify({
        t: 'cmd',
        cmd: 'change_weapon_skin',
        skin: 'ice_fang_sword',
        wtype: 'sword',
      }),
    );
    fcB.sent.length = 0;
    server.sim.tick(); // the wire cache re-serializes identity once per sim tick
    broadcast(server);
    const applied = lastSnap(fcB.sent)?.ents.find((r: any) => r.id === a.pid);
    // identity changed, so B receives a FULL record (k present) with the skin
    expect(applied?.k).toBe('player');
    expect(applied?.wsk).toBe('ice_fang_sword');

    server.handleMessage(
      a,
      JSON.stringify({
        t: 'cmd',
        cmd: 'change_weapon_skin',
        skin: null,
        wtype: 'sword',
      }),
    );
    fcB.sent.length = 0;
    server.sim.tick();
    broadcast(server);
    const detached = lastSnap(fcB.sent)?.ents.find((r: any) => r.id === a.pid);
    // the detach re-sends identity too, now without the wsk key
    expect(detached?.k).toBe('player');
    expect(detached?.wsk).toBeUndefined();
  });
});

// Worn per-slot instance payloads ride the identity wire (terse key `eqi`,
// Professions 2.0) so the inspect window shows another player's
// masterwork/enchant rolls. Sparse exactly like `eq`: players only, present
// only while at least one worn piece carries a payload, absent otherwise (the
// no-bloat tooth: an instance-less player's identity record is byte-unchanged).
// `eqi` is an IDENTITY key, not a maybe() delta key, so it stays out of
// ALL_DELTA_KEYS; and like `eq` it is outside TERSE_TO_IWORLD scope (that map
// pins delta keys + self scalars only). End-to-end GameServer liveness plus
// clone-not-alias live in tests/inspect_instances.test.ts.
describe('equipped instance wire (eqi)', () => {
  const inst = {
    rolled: { masterwork: true, stats: { int: 3, spi: 1 } },
    signer: 'Aldric',
  };

  it('carries eqi through wireEntity only while an instanced piece is worn', () => {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Thaldrin');
    const e = sim.entities.get(pid)!;
    // The fresh auto-equipped worn set is all plain pieces: eq rides, eqi
    // stays off the wire entirely.
    expect(wireEntity(e).eq).toBeDefined();
    expect(wireEntity(e).eqi).toBeUndefined();

    sim.addItemInstance('eastbrook_ritual_vestments', structuredClone(inst), pid);
    sim.equipItem('eastbrook_ritual_vestments', pid);
    expect((wireEntity(e).eq as any).chest).toBe('eastbrook_ritual_vestments');
    expect(wireEntity(e).eqi).toEqual({ chest: inst });

    // Unequipping the one instanced piece drops the key again (sparse, like wsk).
    sim.unequipItem('chest', pid);
    expect(wireEntity(e).eqi).toBeUndefined();
  });

  it('strips non-cosmetic instance fields from the wire payload (data minimization)', () => {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Yrsa');
    const e = sim.entities.get(pid)!;
    sim.addItemInstance(
      'eastbrook_ritual_vestments',
      {
        signer: 'Aldric',
        rolled: { masterwork: true, stats: { int: 3 } },
        boundTo: pid,
        charges: { mend: 2 },
        bindOnTrade: true,
        perfected: true,
        // Contradictory rank beside Perfected, to prove the privacy trim drops
        // progression independently of the visible marker.
        perfecting: 2,
        perfectingBound: true,
        perfectingBonus: { int: 3 },
      },
      pid,
    );
    sim.equipItem('eastbrook_ritual_vestments', pid);
    const wired = wireEntity(e).eqi as Record<string, Record<string, unknown>>;
    // Only the cosmetic inspect fields (signer, enchant, rolled) leave the
    // server; boundTo, charges, and the bindOnTrade arm are gameplay
    // state no inspecting client needs and must never ride the identity wire.
    expect(wired.chest.signer).toBe('Aldric');
    expect(wired.chest.rolled).toEqual({ masterwork: true, stats: { int: 3 } });
    expect(wired.chest.boundTo).toBeUndefined();
    expect(wired.chest.charges).toBeUndefined();
    expect(wired.chest.bindOnTrade).toBeUndefined();
    // Inspect must know whether a Perfected-only enchant is currently active.
    // Binding proof, rank and immutable bonus provenance remain owner-only.
    expect(wired.chest.perfected).toBe(true);
    expect(wired.chest.perfecting).toBeUndefined();
    expect(wired.chest.perfectingBound).toBeUndefined();
    expect(wired.chest.perfectingBonus).toBeUndefined();
    expect(Object.keys(wired.chest).sort()).toEqual(['perfected', 'rolled', 'signer']);
  });

  it('welds the regalia predicate across hosts: one legendary roll through the real wire', () => {
    // The one assertion joining the eqi allowlist scrape and the mirror pin
    // (Phase 16 QA): a real legendary-rolled worn piece drives
    // legendaryRegaliaActive TRUE on the Sim entity's own mirror, then TRUE
    // again on the ClientWorld mirror decoded from the same wireEntity
    // record, so the both-hosts claim is measured, not argued.
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Sunwrought');
    const e = sim.entities.get(pid)!;
    sim.addItemInstance(
      'eastbrook_ritual_vestments',
      { signer: 'Aldric', rolled: { quality: 'legendary', stats: { int: 3 } } },
      pid,
    );
    sim.equipItem('eastbrook_ritual_vestments', pid);
    expect(legendaryRegaliaActive(e.equippedInstances)).toBe(true);
    const wired = wireEntity(e);
    const client = bareClient(99);
    (client as any).applySnapshot({ t: 'snap', ents: [wired] });
    const mirror = client.entities.get(pid)!;
    expect(legendaryRegaliaActive(mirror.equippedInstances)).toBe(true);
    // Negative control on a FRESH rig (aimed, not order-dependent: on the
    // shared rig the unequipped legendary copy would sit in bags beside the
    // masterwork one and the un-aimed equip's pick order would decide the
    // arm): a plain masterwork roll glows on NEITHER host (the predicate
    // keys on rolled.quality alone).
    const sim2 = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid2 = sim2.addPlayer('warrior', 'Plainwrought');
    const e2 = sim2.entities.get(pid2)!;
    sim2.addItemInstance('eastbrook_ritual_vestments', structuredClone(inst), pid2);
    sim2.equipItem('eastbrook_ritual_vestments', pid2);
    expect(legendaryRegaliaActive(e2.equippedInstances)).toBe(false);
    (client as any).applySnapshot({ t: 'snap', ents: [wireEntity(e2)] });
    expect(legendaryRegaliaActive(client.entities.get(pid2)!.equippedInstances)).toBe(false);
  });

  it('restores equippedInstances from a full record, deep-cloned; an eqi-less full record resets', () => {
    const client = bareClient(99);
    const base = {
      id: 7,
      k: 'player',
      tid: 'warrior',
      nm: 'Brae',
      lv: 5,
      x: 0,
      y: 0,
      z: 0,
      f: 0,
      hp: 100,
      mhp: 100,
    };
    const wireInst = structuredClone(inst);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [
        {
          ...base,
          eq: { chest: 'eastbrook_ritual_vestments' },
          eqi: { chest: wireInst },
        },
      ],
    });
    const e = client.entities.get(7)!;
    expect(e.equippedInstances).toEqual({ chest: inst });
    // Deep-cloned, never aliased: mutating the wire-parsed payload (a later
    // message could) must not reach the mirror, rolled.stats included.
    expect(e.equippedInstances.chest).not.toBe(wireInst);
    wireInst.rolled.stats.int = 99;
    expect(e.equippedInstances.chest?.rolled?.stats?.int).toBe(3);

    // A lite record (no identity fields) leaves the mirror in place.
    (client as any).applySnapshot({
      t: 'snap',
      ents: [{ id: 7, x: 1, y: 0, z: 1, f: 0, hp: 100, mhp: 100 }],
    });
    expect(client.entities.get(7)?.equippedInstances).toEqual({ chest: inst });

    // A later full record WITHOUT eqi means no worn piece carries a payload
    // anymore: the mirror resets to empty (the `eq` absent-key semantics).
    (client as any).applySnapshot({ t: 'snap', ents: [base] });
    expect(client.entities.get(7)?.equippedInstances).toEqual({});
  });
});

// The farming own-plot delta. A plot's survival outcome and yield are pre-rolled
// at plant time and stored in hidden PlotState slots; shipping either would let a
// client know a crop's fate before its timer runs out, so the projection
// (src/sim/professions/farm_projection.ts) picks its fields explicitly. This is
// the gate over the REAL wire: a GameServer broadcast, JSON-encoded and parsed
// back, so an accidental spread reddens here rather than in a unit test of the
// projection alone.
describe('farm plot wire (fplot)', () => {
  it('never carries the hidden pre-rolled outcome slots to a client', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Rowan');
    const meta = server.sim.meta(session.pid)!;
    meta.farmPlots.set('bed_eastbrook_1', {
      cropId: 'vale_wheat',
      plantedAtMs: 1_700_000_000_000,
      readyAtMs: FAR_FUTURE_MS,
      survivalRoll: 0.42,
      yieldSeed: 987654,
      compost: true,
      watch: false,
      tonic: true,
      notified: false,
    });
    broadcast(server);
    const snap = lastSnap(fc.sent);
    // The wire key is pinned as a literal: renaming it silently would strip the
    // plots from every online client while every projection test stayed green.
    const rows = snap.self.fplot as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    const row = rows[0];
    // Positive first: the public fields carry what was planted, so the absence
    // assertions below cannot pass on an empty or defaulted payload.
    expect(row.bedId).toBe('bed_eastbrook_1');
    expect(row.cropId).toBe('vale_wheat');
    expect(row.plantedAtMs).toBe(1_700_000_000_000);
    expect(row.readyAtMs).toBe(FAR_FUTURE_MS);
    expect(row.compost).toBe(true);
    expect(row.watch).toBe(false);
    expect(row.tonic).toBe(true);
    expect(row.notified).toBe(false);
    expect(row.status).toBe('growing');
    // The leak pin, both ways: named absence for a reader, then the exhaustive
    // key set so a NEW hidden PlotState field cannot ride along unnoticed.
    expect(row.survivalRoll).toBeUndefined();
    expect(row.yieldSeed).toBeUndefined();
    expect(Object.keys(row).sort()).toEqual([
      'bedId',
      'compost',
      'cropId',
      'notified',
      'plantedAtMs',
      'readyAtMs',
      'status',
      'tonic',
      'watch',
    ]);
  });

  it('rides the wire as [] for a player with no planted bed', () => {
    const server = new GameServer();
    const fc = fakeWs();
    joinServer(server, fc, 1, 'Bramble');
    broadcast(server);
    expect(lastSnap(fc.sent).self.fplot).toEqual([]);
  });

  it('a real ClientWorld serves the frozen patch table by reference from construction', () => {
    // The static-content arm of IWorldFarming: farmPatches never rides the
    // wire, so only a REAL construction (not the bareClient fixture, which
    // stamps its own copy of the default) can pin src/net/online.ts against
    // an accidental [] or defensive copy. DOM/network-free construction via
    // the withDomStubs idiom (target_echo_client.test.ts /
    // account_flair_client.test.ts).
    class StubWebSocket {
      static readonly OPEN = 1;
      onopen: (() => void) | null = null;
      readyState = StubWebSocket.OPEN;
      constructor(public readonly url: string) {}
      send(): void {}
      close(): void {}
    }
    const g = globalThis as Record<string, unknown>;
    const prevWebSocket = g.WebSocket;
    const prevWindow = g.window;
    g.WebSocket = StubWebSocket as unknown;
    g.window = { setInterval: () => 0, clearInterval: () => undefined };
    try {
      const w = new ClientWorld('farm-statics-probe', 1, 'warrior', 'http://localhost');
      expect(w.farmPatches).toBe(farmPatchesFor(BUILTIN_WORLD.objectMoves, FARM_PATCHES));
      expect(w.myFarmPlots).toEqual([]);
    } finally {
      g.WebSocket = prevWebSocket;
      g.window = prevWindow;
    }
  });
});

describe('delve self-state mirrors over the wire', () => {
  let server: GameServer;
  let fc: FakeClient;
  let session: ClientSession;

  beforeEach(() => {
    server = new GameServer();
    fc = fakeWs();
    session = joinServer(server, fc, 1, 'Delver');
  });

  function enterDelveOnServer(): void {
    const sim = server.sim;
    sim.setPlayerLevel(DELVES.collapsed_reliquary.minLevel);
    const door = DELVES.collapsed_reliquary.doorPos;
    const p = sim.entities.get(session.pid)!;
    p.pos.x = door.x;
    p.pos.z = door.z;
    p.pos.y = terrainHeight(door.x, door.z, sim.cfg.seed);
    p.prevPos = { ...p.pos };
    sim.enterDelve('collapsed_reliquary', 'normal', session.pid);
  }

  it('geo-gates companion_upgrade and enter_delve to the board NPC door', () => {
    const sim = server.sim;
    sim.setPlayerLevel(DELVES.collapsed_reliquary.minLevel);
    const meta = sim.meta(session.pid)!;
    meta.companionUpgrades.companion_tessa = 1;
    meta.delveMarks = 100;
    const p = sim.entities.get(session.pid)!;
    const door = DELVES.collapsed_reliquary.doorPos;
    const place = (x: number, z: number) => {
      p.pos.x = x;
      p.pos.z = z;
      p.pos.y = terrainHeight(x, z, sim.cfg.seed);
      p.prevPos = { ...p.pos };
    };
    // Far from Brother Halven: the upgrade command is rejected (rank unchanged)...
    place(door.x + 200, door.z);
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'companion_upgrade',
        companionId: 'companion_tessa',
      }),
    );
    expect(meta.companionUpgrades.companion_tessa).toBe(1);
    // ...and enter_delve does not claim a run from across the world.
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'enter_delve',
        delveId: 'collapsed_reliquary',
        tierId: 'normal',
      }),
    );
    expect(sim.delveRunForPlayer(session.pid)).toBeNull();
    // Standing on the board door: the upgrade goes through.
    place(door.x, door.z);
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'companion_upgrade',
        companionId: 'companion_tessa',
      }),
    );
    expect(meta.companionUpgrades.companion_tessa).toBe(2);
  });

  it('sends drun + dcompanion on entering a delve and the client mirrors them', () => {
    enterDelveOnServer();
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self).toHaveProperty('drun');
    expect(snap.self).toHaveProperty('dcompanion');
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.delveRun).not.toBeNull();
    expect(client.companionState?.companionId).toBe('companion_tessa');
  });

  it('mirrors the Heroic Marks balance to the client and delta-omits an unchanged one', () => {
    broadcast(server);
    fc.sent.length = 0;
    server.sim.addItem('heroic_mark', 6, session.pid);
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.hmarks).toBe(6);
    const client = bareClient(session.pid);
    // A marks move no longer echoes through the bags, so the mirror itself must
    // raise the inventory-changed repaint (quartermaster and Currencies tab).
    (client as any).invChanged = false;
    (client as any).applySnapshot(snap);
    expect(client.heroicMarks).toBe(6);
    expect((client as any).invChanged).toBe(true);
    fc.sent.length = 0;
    broadcast(server);
    const quiet = lastSnap(fc.sent);
    expect(quiet.self.hmarks).toBeUndefined();
    (client as any).invChanged = false;
    (client as any).applySnapshot(quiet);
    expect(client.heroicMarks).toBe(6);
    expect((client as any).invChanged).toBe(false);
  });

  it('mirrors delveMarks + delveClears + delveDaily to the client when they change', () => {
    enterDelveOnServer();
    broadcast(server);
    fc.sent.length = 0;
    server.sim.meta(session.pid)!.delveMarks = 5;
    const meta = server.sim.meta(session.pid)!;
    meta.delveClears['collapsed_reliquary:heroic'] = 1;
    meta.delveDaily.markClears = 2;
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.dmarks).toBe(5);
    expect(snap.self.dclears['collapsed_reliquary:heroic']).toBe(1);
    expect(snap.self.delveDaily.markClears).toBe(2);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.delveMarks).toBe(5);
    expect(client.delveClears['collapsed_reliquary:heroic']).toBe(1);
    // the shop view resolves the heroic-gated rare as unlocked off the mirror
    expect(
      client.delveShopOffers('collapsed_reliquary').find((o: any) => o.requiresHeroicClear)
        ?.unlocked,
    ).toBe(true);
    expect(client.delveDaily.markClears).toBe(2);
  });

  it('does NOT resend drun on an unchanged delve-less first/second tick', () => {
    // Outside a delve, drun is null and must be omitted after the first send.
    broadcast(server);
    fc.sent.length = 0;
    server.sim.tick();
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self).not.toHaveProperty('drun');
  });

  it('clears drun + dcompanion (value to null) on leaving a delve and the client mirror follows', () => {
    enterDelveOnServer();
    broadcast(server);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.delveRun).not.toBeNull();
    fc.sent.length = 0;
    server.sim.leaveDelve(session.pid);
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap.self.drun).toBeNull();
    expect(snap.self.dcompanion).toBeNull();
    (client as any).applySnapshot(snap);
    expect(client.delveRun).toBeNull();
    expect(client.companionState).toBeNull();
  });
});

describe('lockpick view rebuilds from events on the online client', () => {
  function sessionEvent(sid: string, col: number, visible: any[]) {
    return {
      type: 'lockpickSession',
      sessionId: sid,
      objectId: 77,
      w: 11,
      h: 6,
      col,
      row: 2,
      page: 1,
      pageCount: 1,
      tries: 1,
      triesTotal: 1,
      lootTier: 'premium',
      allowed: ['hardSet', 'set', 'steady', 'ease', 'drop'],
      visible,
      stepTimeoutMs: 20000,
    };
  }
  function feed(client: ClientWorld, ev: any) {
    (client as any).onMessage(JSON.stringify({ t: 'events', list: [ev] }));
  }

  it('builds on session, advances on step, ignores foreign sessions, clears on end', () => {
    const client = bareClient(1);
    (client as any).lockpickState = null;
    const v0 = [{ col: 0, row: 2, kind: 'channel' }];
    feed(client, sessionEvent('s1', 0, v0));
    expect(client.lockpickState).not.toBeNull();
    expect(client.lockpickState?.sessionId).toBe('s1');
    expect(client.lockpickState?.lootTier).toBe('premium');
    expect(client.lockpickState?.visible).toEqual(v0);

    // Step advances col + visible, leaves identity fields (w/h/lootTier) intact.
    const v1 = [{ col: 1, row: 3, kind: 'channel' }];
    feed(client, {
      type: 'lockpickStep',
      sessionId: 's1',
      col: 1,
      row: 3,
      page: 1,
      pageCount: 1,
      tries: 1,
      triesTotal: 1,
      result: 'advanced',
      visible: v1,
    });
    expect(client.lockpickState?.col).toBe(1);
    expect(client.lockpickState?.visible).toEqual(v1);
    expect(client.lockpickState?.w).toBe(11);
    expect(client.lockpickState?.lootTier).toBe('premium');

    // A step for a different session must not mutate the active view.
    feed(client, {
      type: 'lockpickStep',
      sessionId: 'OTHER',
      col: 9,
      row: 9,
      page: 1,
      pageCount: 1,
      tries: 1,
      triesTotal: 1,
      result: 'advanced',
      visible: [],
    });
    expect(client.lockpickState?.col).toBe(1);

    // End for the active session clears it; events still reach the HUD queue.
    feed(client, {
      type: 'lockpickEnd',
      sessionId: 's1',
      outcome: 'success',
      lootTier: 'premium',
    });
    expect(client.lockpickState).toBeNull();
    expect(client.drainEvents().length).toBeGreaterThan(0);
  });

  it('does not clear the view on a foreign lockpickEnd', () => {
    const client = bareClient(1);
    (client as any).lockpickState = null;
    feed(client, sessionEvent('s2', 0, []));
    feed(client, { type: 'lockpickEnd', sessionId: 'OTHER', outcome: 'fail' });
    expect(client.lockpickState).not.toBeNull();
    expect(client.lockpickState?.sessionId).toBe('s2');
  });
});

describe('online mount command and race-event transport', () => {
  it('round-trips client frames through actor-scoped server dispatch and mirrors the race lifecycle', () => {
    const server = new GameServer();
    const actorWire = fakeWs();
    const actor = joinServer(server, actorWire, 1, 'Rider');
    const otherWire = fakeWs();
    const other = joinServer(server, otherWire, 2, 'Bystander');
    const sim = server.sim;
    const actorMeta = sim.players.get(actor.pid)!;
    const otherMeta = sim.players.get(other.pid)!;
    const actorEntity = sim.entities.get(actor.pid)!;
    const otherEntity = sim.entities.get(other.pid)!;
    sim.setPlayerLevel(20, actor.pid);
    sim.setPlayerLevel(20, other.pid);
    sim.addItem('reins_grag_bear', 1, actor.pid);
    // Riding is a purchased skill now; the transport fixture buys past the gate.
    actorMeta.ridingTrained = true;
    otherMeta.ridingTrained = true;

    // Drive the real ClientWorld command adapter. Every remaining mount command
    // is payload-free now that mount_select is gone, so the fragile part is the
    // command TOKEN arriving unchanged at the server dispatch.
    const outbox: string[] = [];
    const commandClient = bareClient(actor.pid);
    (commandClient as any).connected = true;
    (commandClient as any).ws = {
      readyState: 1,
      send: (payload: string) => outbox.push(payload),
    };
    (commandClient as any).entities.set(actor.pid, { level: 20 });
    const owned: MountKey[] = ['grag_bear'];
    (commandClient as any).selfOwnedMounts = owned;
    commandClient.toggleMounted();
    commandClient.mountRaceStart();
    commandClient.mountRaceCancel();
    expect(outbox.map((payload) => JSON.parse(payload))).toEqual([
      { t: 'cmd', cmd: 'mount_toggle' },
      { t: 'cmd', cmd: 'mount_race_start' },
      { t: 'cmd', cmd: 'mount_race_cancel' },
    ]);

    // The toggle summons the trained ride only for the acting character.
    server.handleMessage(actor, outbox[0]);
    expect(actorEntity.mountCastKey).toBe('valorsteed');
    expect(otherEntity.mountCastKey).toBe('');

    // Put the actor at the course already mounted, then start through the
    // client-built frame. The bystander must never gain a session or receive
    // the actor's personal race events.
    actorEntity.mountCastRemaining = 0;
    actorEntity.mountCastKey = '';
    actorEntity.mountKey = 'grag_bear';
    actorEntity.inCombat = false;
    actorEntity.onGround = true;
    actorEntity.pos.x = MOUNT_RACE_START_PLATFORM.x;
    actorEntity.pos.z = MOUNT_RACE_START_PLATFORM.z;
    actorEntity.pos.y = terrainHeight(actorEntity.pos.x, actorEntity.pos.z, sim.cfg.seed);
    actorEntity.prevPos = { ...actorEntity.pos };
    // outbox[1] is mount_race_start (mount_select no longer occupies index 0).
    server.handleMessage(actor, outbox[1]);
    expect(actorMeta.mountRace?.phase).toBe('countdown');
    expect(otherMeta.mountRace ?? null).toBeNull();

    const mirror = bareClient(actor.pid);
    const routeTick = (): void => {
      const events = sim.tick();
      (server as any).routeEvents(events);
    };
    const feedNewActorFrames = (): void => {
      for (const frame of actorWire.sent.splice(0)) {
        if (
          frame.t === 'events' &&
          frame.list.some((event: { type?: string }) => event.type?.startsWith('mountRace'))
        ) {
          feedEventFrame(mirror, frame);
        }
      }
    };

    routeTick();
    feedNewActorFrames();
    expect(mirror.mountRaceView()).toMatchObject({
      phase: 'countdown',
      cleared: 0,
    });

    for (let i = 1; i < MOUNT_RACE_COUNTDOWN_TICKS; i++) routeTick();
    feedNewActorFrames();
    expect(actorMeta.mountRace?.phase).toBe('racing');
    expect(mirror.mountRaceView()).toMatchObject({
      phase: 'racing',
      cleared: 0,
    });

    server.handleMessage(actor, outbox[2]); // mount_race_cancel
    routeTick();
    feedNewActorFrames();
    expect(actorMeta.mountRace ?? null).toBeNull();
    expect(mirror.mountRaceView()).toBeNull();
    expect(otherMeta.mountRace ?? null).toBeNull();
    expect(
      otherWire.sent.some(
        (frame) =>
          frame.t === 'events' &&
          frame.list.some((event: { type?: string }) => event.type?.startsWith('mountRace')),
      ),
    ).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// W0a: full self-snapshot delta round-trip gate.
//
// `selfWireJson` (server/game.ts) emits its heavy "delta" fields through a
// `maybe(key, value)` closure that ships a key only when its serialized form
// changed since this session last received it; `applySnapshot` (src/net/
// online.ts) mirrors each with `if (s.X !== undefined)` (or the inline
// `s.X ?? e.X` form for `stats`/`weapon`). This is the single most fragile codec
// in the workstream, so we pin: (a) the exact registered key set against drift, (b) the
// terse-key -> IWorld-name rename map, (c) that every dirtied value round-trips
// onto the correct decode target, and (d) that a no-op re-broadcast omits all registered keys
// while the prior decoded value is preserved.
// ---------------------------------------------------------------------------

// The pinned set of delta keys, sorted. Cross-checked below against the
// live `maybe(...)` (and `maybeRaw(...)`) calls scraped from server/game.ts
// source, so any unregistered delta key reddens this gate. All but four ride
// via `maybe(...)`; `dfb` is written with `maybeRaw(...)` (a realm-wide
// fragment, serialized at most once per tick by a realm-readout memo and
// shared across viewers), `reliq` is `maybeRaw(...)` too but for a different
// memo: a PER-CHARACTER blob serialized once per state revision
// (reliquaryWireJson), never shared across viewers, and `app` is `maybeRaw(...)`
// over the memoized authored-look JSON (per-viewer, re-serialized only when the
// look changes), and `wba` reuses one realm-wide world-boss liveness fragment
// across every viewer in the broadcast pass. The count is the union of the
// release's realm-readout keys, the procedural-dungeon branch's rift delta keys,
// and the 17 static combat-rating/progression scalars (ap/sp/sh/crit/dodge/blk/bval/
// crat/hrat/hirat/xp/lxp/rxp/prk/copper/ddiff/adiff) moved off the always-present self
// record and behind this same delta gate, since they change far less often than
// the reconciliation-critical fields (resource, gcd, swing, combo, target...)
// that stay unconditional.
const ALL_DELTA_KEYS = [
  'aborder',
  'acct',
  'achg',
  'achr',
  'adiff',
  'ahs',
  'ap',
  'app',
  'arena',
  'atitle',
  'auras',
  'bags',
  'bank',
  'bg',
  'blk',
  'bpsl',
  'budOwn',
  'budPend',
  'buyback',
  'bval',
  'cardDuel',
  'cbt',
  'cds',
  'cluh',
  'copper',
  'corder',
  'corpse',
  'cosmetics',
  'courier',
  'courierData',
  'courierLegTicks',
  'courierStores',
  'courierTravelTicks',
  'cprof',
  'crat',
  'crit',
  'cvault',
  'dclears',
  'dcomp',
  'dcompanion',
  'ddiff',
  'de',
  'deeds',
  'delveDaily',
  'denc',
  'df',
  'dfb',
  'dgrun',
  'dmarks',
  'dodge',
  'drun',
  'dstats',
  'duel',
  'einst',
  'ench',
  'equip',
  'fac',
  'facCur',
  'fplot',
  'gcon',
  'ggoal',
  'gprof',
  'guildBank',
  'hbl',
  'hill',
  'hirat',
  'hmarks',
  'honor',
  'hpf',
  'hpref',
  'hpw',
  'hrat',
  'inv',
  'lance',
  'lguide',
  'lhonor',
  'lockouts',
  'lrest',
  'lroll',
  'lrollg',
  'lxp',
  'mail',
  'mailU',
  'market',
  'marks',
  'mbr',
  'milestones',
  'mktU',
  'mloot',
  'mntLesson',
  'mntOwn',
  'mntRace',
  'mntRtd',
  'mst',
  'ncd',
  'offhandWeapon',
  'party',
  'prk',
  'prof',
  'ptime',
  'pvr',
  'pvrw',
  'qdone',
  'qlog',
  'reliq',
  'renown',
  'rxp',
  'salv',
  'scb',
  'season',
  'sh',
  'skb',
  'sp',
  'stats',
  'tal',
  'tfocus',
  'tfpend',
  'tmap',
  'tot',
  'trade',
  'tslot',
  'udiff',
  'vault',
  'vehicle',
  'wba',
  'weapon',
  'weeklyRewards',
  'wkexp',
  'wkq',
  'wpvp',
  'wqday',
  'wqexp',
  'wqlog',
  'wqrep',
  'wqrr',
  'xp',
] as const;

/** The registered delta keys whose DELTA behavior is gated on a wire
 *  capability the session advertises in its auth frame; both are DIRECT
 *  maybeSerialized emits in server/game.ts bcastSelf, which is why the emitter
 *  scrape below needs its Serialized arm to see them at all.
 *  - `de` (dungeonEntryFacingWireVersion): the dungeon entry facing fence's
 *    token. Capability-ONLY: a legacy session never receives the key, so it
 *    stays out of DENSE_DELTA_KEYS. Lifecycle pins:
 *    tests/server/dungeon_entry_facing.test.ts.
 *  - `auras` (timerWireVersion, the stable timer wire): delta-ELIDED only for
 *    a stable-wire session; a legacy session still receives auras on EVERY
 *    snapshot as part of the always-present base self record (wireEntity's
 *    includeAuras arm), so the key IS dense but never elides for legacy.
 *    Lifecycle pins: the negotiated stable timer wire suite below. */
const CAPABILITY_DELTA_KEYS = ['auras', 'de'] as const;

/** The delta keys a FRESH session is guaranteed to receive on its first
 *  snapshot. Every registered key but two: `app` is the authored modular look,
 *  and a character created before the creator (or by a client that posts no
 *  appearance) has none, so it stays sparse on the wire the way `eq`/`eqi` do
 *  on the entity record (its own round trip is pinned in
 *  tests/appearance_broadcast.test.ts, including that it ships exactly once);
 *  `de` is capability-only (CAPABILITY_DELTA_KEYS above). `auras` stays dense:
 *  a legacy session gets it on the base self record and a stable-wire session
 *  gets the first-send delta. */
const DENSE_DELTA_KEYS = ALL_DELTA_KEYS.filter((key) => key !== 'app' && key !== 'de');

// The terse wire key -> IWorld member name rename map, in sorted order. The wire
// string IS the protocol (contract #4): a terse key renamed on one side passes tsc
// and most per-field tests but silently breaks the world, so this map is pinned and
// each target is validated as a survived value by the round-trip test below. It
// carries the always-present self scalars (res/mres/rtype/lxp/rxp/prk) plus every
// delta key whose IWorld name differs from its terse key (stats/weapon/delveDaily
// keep their name; tal fans out to several members and is asserted directly).
const TERSE_TO_IWORLD: Record<string, string> = {
  aborder: 'activeBorder',
  achg: 'abilityCharges',
  adiff: 'activeDungeonDifficulty',
  ahs: 'alliedHearthstoneAttunement',
  ap: 'attackPower',
  arena: 'arenaInfo',
  atitle: 'activeTitle',
  bags: 'bags',
  bank: 'bankInfo',
  blk: 'blockChance',
  budOwn: 'ownedBuddies',
  budPend: 'pendingBuddies',
  buyback: 'vendorBuyback',
  bval: 'blockValue',
  cbt: 'inCombat',
  cds: 'cooldowns',
  cluh: 'clueHunt',
  corder: 'commissionOrders',
  cosmetics: 'accountCosmetics',
  courier: 'courierInfo',
  courierData: 'courierInfo',
  courierLegTicks: 'courierInfo',
  courierStores: 'courierInfo',
  courierTravelTicks: 'courierInfo',
  cprof: 'craftingIdentity',
  crat: 'critRating',
  crit: 'critChance',
  cvault: 'craftVaultStock',
  dclears: 'delveClears',
  dcomp: 'companionUpgrades',
  dcompanion: 'companionState',
  ddiff: 'dungeonDifficulty',
  deeds: 'deedsEarned',
  denc: 'lastDisenchantResult',
  df: 'dungeonFinderInfo',
  dfb: 'dungeonFinderBoard',
  dgrun: 'dungeonRun',
  dmarks: 'delveMarks',
  dodge: 'dodgeChance',
  drun: 'delveRun',
  dstats: 'deedStats',
  duel: 'duelInfo',
  einst: 'equipmentInstances',
  ench: 'lastEnchantResult',
  equip: 'equipment',
  fac: 'factions',
  facCur: 'factionCurrencies',
  fplot: 'myFarmPlots',
  ggoal: 'gatheringGoal',
  gprof: 'gatheringProficiency',
  guildBank: 'guildBankInfo',
  hill: 'hillInfo',
  hirat: 'hitRating',
  hmarks: 'heroicMarks',
  hpf: 'hauntedPumpkinsFound',
  hpref: 'harvestPreference',
  hrat: 'hasteRating',
  inv: 'inventory',
  lance: 'lanceTrial',
  lhonor: 'lifetimeHonor',
  lockouts: 'selfLockouts',
  lrest: 'lanceRestRemaining',
  lroll: 'lootRollPrompts',
  lrollg: 'lootRollGroup',
  lxp: 'lifetimeXp',
  mail: 'mailInfo',
  mailU: 'mailUnread',
  market: 'marketInfo',
  marks: 'markers',
  milestones: 'unlockedMilestones',
  mktU: 'marketCollectPending',
  mloot: 'masterLootPrompts',
  mntLesson: 'mountLessonActive',
  mntOwn: 'ownedMounts',
  mntRace: 'mountRaceView',
  mntRtd: 'ridingTrained',
  mres: 'maxResource',
  mst: 'activeMobileStationCrafts',
  party: 'partyInfo',
  prk: 'prestigeRank',
  prof: 'professionsState',
  ptime: 'playtimeSeconds',
  pvr: 'pvpResurrect',
  pvrw: 'pvpResurrectWait',
  qdone: 'questsDone',
  qlog: 'questLog',
  res: 'resource',
  rtype: 'resourceType',
  rxp: 'restedXp',
  salv: 'lastSalvageResult',
  season: 'activeSeasonalEvent',
  sh: 'spellHaste',
  sp: 'spellPower',
  tfocus: 'townFocus',
  tfpend: 'townFocusPending',
  tmap: 'treasureMap',
  tot: 'trickOrTreatedToday',
  tslot: 'toolEffectSlots',
  udiff: 'unappliedDungeonDifficulty',
  vault: 'vaultInfo',
  vehicle: 'vehicleSession',
  weeklyRewards: 'weeklyRewardInfo',
  wkexp: 'weeklyQuestResetAtMs',
  wkq: 'weeklyQuest',
  wpvp: 'worldPvpInfo',
  wqday: 'worldQuestCycle',
  wqexp: 'worldQuestExpiresAtMs',
  wqlog: 'worldQuestLog',
  wqrep: 'worldQuestReplacements',
  wqrr: 'worldQuestRerollCycle',
};

// Year ~2223 in epoch ms. Beats selfWireJson's `until > Date.now()` lockout
// filter without a wall-clock read in test scaffolding.
const FAR_FUTURE_MS = 8_000_000_000_000;

// Dirty every one of the registered `maybe()` delta fields with a distinguishable,
// non-default value so the round-trip + no-op-omission assertions are meaningful
// (a fresh session carries all of them on snapshot #1 regardless, since lastSent is
// empty). Most fields are set on their real PlayerMeta/Entity/session source;
// for the few whose authentic setup is mutually exclusive in one player state we
// poke the exact source field the encoder reads, per the brief (the gate asserts
// the CODEC, not gameplay validity, which the parity/sim suites own):
//   - `dcompanion`: the delve companion auto-spawns only for a `solo:` run, which
//     a 2-player party precludes; we attach `run.companion` directly.
//   - `marks`: setMarker requires a hostile-mob target the delve instance does
//     not hand us deterministically; we seed the party's marker map directly.
//   - `market`: marketInfoFor is null unless near the Merchant, so we relocate
//     the Merchant entity onto the (in-delve) player.
function dirtyEveryDeltaField(): {
  server: GameServer;
  fc: FakeClient;
  leader: ClientSession;
  memberPid: number;
} {
  const server = new GameServer();
  const fc = fakeWs();
  const leader = joinServer(server, fc, 1, 'Alld');
  const fcMember = fakeWs();
  const member = joinServer(server, fcMember, 2, 'Memb', 'mage');
  const sim = server.sim;
  const lp = leader.pid;
  const mp = member.pid;
  const meta = sim.meta(lp)!;

  // Real 2-player party (party) and a real delve run (drun).
  sim.partyInvite(mp, lp);
  sim.partyAccept(mp);
  sim.setPlayerLevel(DELVES.collapsed_reliquary.minLevel, lp);
  const door = DELVES.collapsed_reliquary.doorPos;
  const pDoor = sim.entities.get(lp)!;
  pDoor.pos.x = door.x;
  pDoor.pos.z = door.z;
  pDoor.pos.y = terrainHeight(door.x, door.z, sim.cfg.seed);
  pDoor.prevPos = { ...pDoor.pos };
  sim.enterDelve('collapsed_reliquary', 'normal', lp);
  const p = sim.entities.get(lp)!;

  // An authored modular look (app). Sparse on the wire (a character created
  // before the creator has none), so the fixture stamps one, exactly as the
  // join path does from the character's own column.
  p.modularAppearance = { gender: 'female', hair: 'highbun' };
  // `cbt`: the authoritative in-combat bit; a fresh character is out of combat,
  // so the fixture flags it the way the sim's engaged pass would.
  p.inCombat = true;

  // The Shardpike trial (lance + lrest): pike in hand, brace live, rest stamp set.
  // Brace FIRST (the verb refuses while resting), then stamp the rest window.
  meta.equipment.mainhand = 'skerrits_shardpike';
  p.onGround = true;
  sim.lanceBrace(lp);
  meta.lanceRestUntil = sim.time + 3;

  // Poke the encoder's exact sources for the mutually-exclusive cases.
  const run = sim.delveRunForPlayer(lp) as any;
  run.companion = { companionId: 'companion_tessa', entityId: mp };
  const party = (sim as any).partyOf(lp);
  (sim as any).targeting.partyMarkers.set(party.id, new Map([[mp, 3]]));
  const merchant = sim.entities.get(sim.market.merchantIds[0]);
  if (merchant) merchant.pos = { ...p.pos };
  // `mktU`: credit a pending collection so the collect-indicator bit is 1 (the
  // name key merges into the canonical seller key on first read).
  (sim.market as any).marketCollections.set(meta.name, {
    copper: 95,
    items: [],
    sales: emptySaleLog(),
  });
  // `mail`: mailInfoFor is null unless near a mailbox, so relocate one onto the
  // player. `mailU` is already non-zero: every fresh character got the one-time
  // Ravenpost welcome letter (delay 0) at join.
  const mailbox = sim.entities.get(sim.postOffice.mailboxIds[0]);
  if (mailbox) mailbox.pos = { ...p.pos };
  // `bank`: bankInfoFor is null unless near a banker, so relocate a bursar onto the
  // player; a stocked bank slot makes the mirrored contents distinguishable.
  const banker = sim.entities.get(sim.bankerIds[0]);
  if (banker) banker.pos = { ...p.pos };
  meta.bank.inventory = [{ itemId: 'wolf_fang', count: 2 }];
  // Pose, optional elapsed ticks and revision-gated custody recombine into one owner mirror.
  meta.courier = {
    phase: 'returning',
    travelTicks: 77,
    // A long route caps the leg at fifteen seconds (300 ticks).
    legDistance: 10000,
    legStartX: 0,
    legStartZ: 0,
    travelDistance: 8,
    x: 17,
    z: 29,
    bankerId: null,
    cargo: [{ itemId: 'wolf_fang', count: 3 }],
    withdrawals: [],
    revision: 7,
    retryRemaining: 0,
  };
  // `vault`: vaultInfoFor shares the bank's proximity gate (the bursar relocated
  // above covers it), so only the contents need dirtying. Stocked AND upgraded,
  // because a locked empty vault still encodes as a non-null all-zero object:
  // without a rung the mirrored numbers would be indistinguishable from the
  // default and the decode-target assertion could not tell them apart.
  meta.vault.stock = { copper_ore: 7 };
  meta.vault.upgrades = 2;
  // The weekly emissary's charge (wkq): held mid-week so the key rides non-null.
  meta.weeklyQuest = { questId: 'wk_dungeons', week: '2030-W01', count: 1, state: 'active' };
  // Gourdlight Eve (season, tot): the event running and one knock on today's ledger.
  sim.seasonal.devOverride = 'gourdlight_eve';
  meta.seasonalDay = sim.resetDay;
  meta.seasonalKnocked.add('gourdlight_keeper');
  meta.hauntedPumpkins.add(GOURDLIGHT_PUMPKINS[0].id);
  // `cvault`: craftVaultStockFor is gated on the craft-draw context predicate,
  // not the banker. This harness player carries a live DELVE RUN (the drun
  // key's seeding below), which the gate refuses by design, so cvault's
  // dirtied value is the EXPLICIT NULL arrival: presence still pinned by the
  // all-keys sweep, and the non-null arrival is pinned in
  // tests/vault_wire.test.ts where no delve run competes for the player.
  // `guildBank`: guildBankInfoFor additionally needs a guild membership stamp
  // (any rank; officer-plus here also exercises canEdit true over the wire)
  // and a loaded guild book (the banker relocated above covers proximity);
  // a non-empty treasury + slot makes the mirror distinguishable.
  sim.setPlayerGuildMembership(lp, { guildId: 7, rank: 'officer' });
  sim.loadGuildBank(7, {
    treasury: 12345,
    inventory: [{ itemId: 'wolf_fang', count: 4 }],
    purchasedSlots: 30, // opened (24) + one expansion: a valid ladder position
  });

  // Direct PlayerMeta fields.
  // The reins item both dirties `inv` further and flips `mntOwn` (the owned
  // mount collection) to a non-default value, which is what lets the pick
  // below land on a non-horse mount.
  meta.inventory = [
    { itemId: 'baked_bread', count: 3 },
    { itemId: 'reins_grag_bear', count: 1 },
  ];
  // Direct fixture mutations must invalidate the account ownership cache.
  meta.wireRev++;
  meta.bankWireRev++;
  meta.vendorBuyback = [{ itemId: 'apprentice_staff', count: 1 }];
  meta.equipment = { ...meta.equipment, mainhand: 'zealotsbane_blade' };
  meta.equipmentInstance = {
    ring1: { rolled: { quality: 'epic', stats: { str: 2 } }, boundTo: lp },
  };
  meta.questLog.set('q_widows', {
    questId: 'q_widows',
    counts: [10, 0],
    state: 'active',
  });
  meta.questsDone.add('q_wolves');
  meta.worldQuestCycle = '2026-08-31';
  // `cluh`: an active clue hunt on a shipped hunt id (the client decoder
  // drops an id the pool does not know, so a made-up one would mirror null).
  meta.clueHunt = { huntId: CLUE_HUNTS[0].id, step: 1 };
  meta.factionCurrencies = { rift_watch: 17, church_order: 29, automatons: 41 };
  meta.treasureMap = { rarity: 'epic', siteId: TREASURE_SITES[0].id, seed: 78123 };
  meta.alliedHearthstoneAttunement = 'automatons';
  server.sim.worldQuestExpiresAtMs = FAR_FUTURE_MS;
  meta.worldQuestLog.set('wq_eastbrook_bandits', {
    questId: 'wq_eastbrook_bandits',
    count: 2,
    state: 'active',
  });
  meta.raidLockouts.set('nythraxis_boss_arena', FAR_FUTURE_MS);
  meta.unlockedMilestones.add('milestone_test');
  meta.lifetimeXp = 555;
  meta.honor = 321;
  meta.lifetimeHonor = 654;
  // World PvP: the wpvp self readout (meta) and the pvp entity bit (entity).
  meta.worldPvp = { flagged: true, disarmAt: null, kills: 2, deaths: 1 };
  sim.entities.get(lp)!.pvpFlag = true;
  // World PvP bounty: the bty entity bit (server/entity_status_wire.ts).
  sim.entities.get(lp)!.bounty = true;
  // The World PvP Skull Bag: stored skulls (the bag itself banked, so the
  // inventory mirror below stays as pinned), so the change-gated skb key rides
  // the first snapshot and merges into worldPvpInfo.
  meta.skullBag = [{ source: { gatherer: { kind: 'character', id: 77, name: 'Bet' } }, count: 3 }];
  // King of the Hill: a hill stands (in a free-for-all zone the leader is not
  // in), so the hill self readout rides the snapshot.
  spawnHillNow(sim.ctx);
  meta.restedXp = 222;
  meta.prestigeRank = 3;
  meta.delveMarks = 7;
  meta.heroicMarks = 9;
  meta.delveClears = { 'collapsed_reliquary:heroic': 1 };
  meta.companionUpgrades = { companion_tessa: 2 };
  meta.gatheringProficiency = { mining: 6, logging: 0, herbalism: 0, fishing: 0, farming: 0 };
  // hpref: a chosen material, not the default All (which would still pass
  // the "carries every key" presence loop, since All encodes as the
  // non-null explicit token, but would not prove a real choice decodes).
  meta.harvestPreference = { kind: 'material', itemId: 'rough_hide' };
  // tfpend: a REAL queued re-spec (null is the idle default and would fail
  // the presence loop). Far enough out that no tick in this fixture resolves it.
  meta.pendingTownFocus = {
    allocation: { silk: 2 },
    readyAtTime: sim.time + FAR_FUTURE_MS,
    coin: 0,
    materials: 0,
  };
  // tslot: a REAL slotted effect, not the empty default. Without this the key
  // rides the first snapshot as `[]`, which is not null, so it passes the
  // "dirtied to a non-default value" loop below vacuously and nothing anywhere
  // proves a slot reaches a client. Written straight onto meta (this fixture
  // predates the acquisition craft's charm-consuming command and stays a
  // direct write on purpose: the wire shape under test is the DELTA, not the
  // mint) at the charges a common tier-1 pick mints.
  meta.toolEffectSlots = {
    mining: {
      effectId: 'gatherers_cache',
      durability: 12,
      maxDurability: 20,
      confirmMode: 'always',
    },
  };
  // fplot: a REAL planted plot, not the empty default. Without this the key
  // rides the first snapshot as `[]`, which is not null, so it passes the
  // "dirtied to a non-default value" loop below vacuously and nothing anywhere
  // proves a plot row reaches a client. Written straight onto meta (the plant
  // command lands in the growth phase; the wire shape under test is the DELTA,
  // not the mint). The hidden pre-rolled outcome slots are FILLED here on
  // purpose: they are what the 'farm plot wire (fplot)' leak pin proves never
  // crosses the wire.
  // readyAtMs sits far past the fixture's clock (the sim-time lockoutNowMs
  // seam, single-digit seconds in), so `status` is deterministically 'growing'.
  meta.farmPlots.set('bed_eastbrook_1', {
    cropId: 'vale_wheat',
    plantedAtMs: 1_700_000_000_000,
    readyAtMs: FAR_FUTURE_MS,
    survivalRoll: 0.42,
    yieldSeed: 987654,
    compost: true,
    watch: true,
    tonic: false,
    notified: false,
  });
  meta.craftSkills.armorcrafting = 31;
  meta.craftSkills.weaponcrafting = 29;
  meta.archetype = {
    activeArchetype: 'armorcrafting',
    pairedMajor: 'weaponcrafting',
    hobbyCraft: 'leatherworking',
    attunedPairs: ['weaponcrafting+armorcrafting'],
    switchCount: 2,
    amendsProgress: 4,
    isJackOfAllTrades: false,
  };
  // `ggoal`: a real tracked recipe goal (Intentional Gathering PR4), seeded
  // through the actual command body (trackGatheringRecipe) rather than a
  // hand-mutation, so the wire shape under test matches what the command
  // really produces. Needs the recipe known and combo-eligible, which the
  // archetype/craftSkills dirtied just above already satisfy.
  meta.knownRecipes.add('recipe_ironbound_warplate_helm');
  sim.trackGatheringRecipe('recipe_ironbound_warplate_helm', 5, lp);
  // An ACTIVE own mobile crafting station (`mst`, the own-station arm of the
  // serving set): set directly on the meta slot (the placement command's
  // specialization gate is pinned in tests/professions_crafting_hub.test.ts;
  // this suite pins the WIRE mirror, and the party-shared arm has its own
  // GameServer rig below), far from expiry so the server-side liveness check
  // reads it active.
  meta.mobileStation = {
    playerId: 'Alld',
    craftId: 'armorcrafting',
    pos: { x: 1, z: 2 },
    placedAtTick: sim.tickCount,
    expiresAtTick: sim.tickCount + 12000,
  };
  // Per-player gather-node respawn cooldown (#1866): one node still cooling
  // down (readyAt 30s in the sim future), so `ncd` mirrors it as ~30 remaining
  // seconds and nodeHarvestableByMe reports it not ready.
  meta.nodeHarvestReadyAt[GATHER_NODES[0].id] = sim.time + 30;
  meta.delveDaily = {
    date: '2099-01-01',
    firstClearXp: new Set(['x']),
    markClears: 4,
  };
  meta.talents = { spec: 'arms', rows: {} };
  meta.ridingTrained = true; // dirties mntRtd (the purchased riding skill)
  meta.mountTraining = {
    sessionId: 'mt_wire_fixture',
    ownerId: lp,
    anchor: { x: p.pos.x, z: p.pos.z },
    state: 'IN_PROGRESS',
    phase: 'ride',
  };
  meta.mountRace = {
    raceId: 'race_wire_fixture',
    ownerId: lp,
    phase: 'racing',
    goTick: sim.tickCount,
    deadlineTick: sim.tickCount + 200,
    clearedMask: 3,
  };
  // Encoder fixture deliberately seeds mutually exclusive activities without ticking.
  meta.vehicle = {
    kind: 'cannon',
    stationId: NORTH_WATCH_CANNON.id,
    cycle: 'wq3_8',
    origin: { ...p.pos },
    encounter: createCannonEncounter(),
  };
  // Book of Deeds: two earned deeds with DISTINCT utcDay stamps (an empty map
  // would be a vacuous pin), a non-zero stat block covering the counter, both
  // sets, and a clear record, a renown total, an active title
  // (prog_veteran carries a title reward, so the sim setter would accept it)
  // and an active nameplate border (prog_prestige_10 carries a border reward,
  // the other reward kind, so a swapped kind check would redden).
  meta.deedsEarned.set('prog_first_steps', '2026-07-01');
  meta.deedsEarned.set('prog_veteran', '2026-07-08');
  meta.deedStats.counters.kills = 7;
  meta.deedStats.itemsDiscovered.add('wolf_fang');
  meta.deedStats.visited.add('npc:chronicler_saul');
  meta.deedStats.dungeonClears.hollow_crypt = 2;
  meta.renown = 15;
  meta.activeTitle = 'prog_veteran';
  meta.activeBorder = 'prog_prestige_10';
  // Reliquary sparse blob (`reliq`): one catalogued first-find with BOTH of the
  // entry's fields (clears provenance and the Phase 17 obtain tally, which
  // rides folded onto the entry rather than as a fourth top-level key) plus a
  // capped recent, so the codec pin is non-vacuous (empty {} would pass
  // first-snapshot only).
  //
  // Through the real WRITE SEAMS, never by hand-mutating the state: the wire
  // blob is memoized per state revision, and only these functions bump it. A
  // hand-mutated fixture is a lie that happens to work, because it sits before
  // this session's first memo build; move it after one and the fixture would
  // silently stop reaching the wire. tests/reliquary_wire.test.ts made the same
  // move for the same reason. (The clear meter feeding the stamp is the
  // dungeonClears assignment in the deed-stats block above.)
  noteRelicItemFind(meta, 'cryptbone_helm');
  noteRelicObtain(meta, 'cryptbone_helm', 3);
  meta.talentMods.spec = 'arms';
  meta.loadouts = [{ name: 'PvP', alloc: { spec: 'arms', rows: {} }, bar: [] }];
  meta.activeLoadout = 0;

  // Session-scoped account cosmetics.
  (server as any).cosmetics.updateLive(leader.accountId, {
    completedQuestIds: ['q_aldrics_fallen_star'],
    mechChromaIds: ['amber_crimson'],
    weaponSkinIds: [],
    weaponSkinLoadout: {},
    mountSkinIds: [],
  });
  // Session-scoped stored action-bar layout (`hbl`, self-only): set the frozen
  // join-time wire view (the per-profile document plus the desktop `forms`
  // mirror), pre-serialized as the session holds it, so the heavy self block
  // wires it once.
  const hotbarForms = {
    normal: { bar: [{ type: 'ability' as const, id: 'heroic_strike' }], attack: null },
  };
  leader.initialHotbarLayoutJson = JSON.stringify({
    v: 2,
    forms: hotbarForms,
    profiles: { desktop: { v: 1, forms: hotbarForms } },
  });

  // Player Entity fields.
  p.cooldowns.set('heroic_strike', 5);
  p.abilityCharges = {
    ice_block: { charges: 1, maxCharges: 2, recharge: 10, rechargeLength: 240 },
  };
  p.stats = { ...p.stats, str: 12345, pvpOffense: 0.17, pvpDefense: 0.13 };
  p.weapon = { ...p.weapon, min: 999 };
  // dualWielding is not a delta key (derived client-side from offhandWeapon,
  // src/net/combat_scalar_wire.ts); setting offhandWeapon alone dirties it.
  p.offhandWeapon = { min: 3, max: 6, speed: 1.8 };
  p.resource = 42;
  p.maxResource = 150;
  // corpse: the ghost-run body marker (self-only delta). Non-null = a ghost with a
  // body to run back to; the encoder reads p.corpsePos via maybe('corpse', ...).
  p.corpsePos = { x: p.pos.x, y: p.pos.y, z: p.pos.z };

  // Trade / duel / loot-roll: poke the exact collections the encoder reads.
  sim.trades.set(lp, {
    a: lp,
    b: mp,
    offerA: { items: [], copper: 10 },
    offerB: { items: [], copper: 0 },
    acceptedA: true,
    acceptedB: false,
  });
  sim.duels.set(lp, { a: lp, b: mp, state: 'countdown', timer: 3 });
  (sim as any).pendingLootRolls.set(1, {
    id: 1,
    itemId: 'baked_bread',
    itemName: 'Baked Bread',
    quality: 'common',
    expiresAt: 9999,
    candidates: [lp],
    partyMembers: [lp, mp],
    choices: new Map(),
  });
  // `mloot`: a SECOND roll, still in its master-loot curate phase with the leader
  // as the master looter. Deliberately distinct from the need/greed roll above so
  // the two surfaces cannot be confused: activeLootRolls/lootRollGroupStatus skip
  // this one (masterLooter set) and activeMasterLootRolls skips that one.
  (sim as any).pendingLootRolls.set(2, {
    id: 2,
    itemId: 'greyjaw_hide_boots',
    itemName: 'Greyjaw Hide Boots',
    quality: 'uncommon',
    expiresAt: 9999,
    candidates: [lp, mp],
    candidateNames: new Map([
      [lp, 'Alld'],
      [mp, 'Memb'],
    ]),
    partyMembers: [lp, mp],
    choices: new Map(),
    masterLooter: lp,
  });

  // Enchanting-action outcomes (Professions 2.0): poke the exact
  // PlayerMeta fields the denc/ench/salv encoders read
  // (lastDisenchantResultFor/lastEnchantResultFor/lastSalvageResultFor), each a
  // distinguishable non-null value so the round-trip and first-snapshot pins are
  // meaningful. The disenchant carries the typed bind-on-trade secondary; the
  // enchant is a deny arm (reason survives).
  meta.lastDisenchantResult = {
    ok: true,
    itemId: 'zealotsbane_blade',
    materialItemId: 'arcane_essence',
    count: 1,
    secondaryItemId: 'wolf_fang',
    secondaryCount: 1,
  };
  meta.lastEnchantResult = {
    ok: false,
    itemId: 'apprentice_staff',
    enchantId: 'ench_test_flat_stamina',
    reason: 'insufficient_materials',
  };
  meta.lastSalvageResult = {
    ok: true,
    itemId: 'zealotsbane_blade',
    materialItemId: 'spider_leg',
    count: 2,
  };

  // Realm-wide world-boss liveness (`wba`), intentionally separate from the
  // viewer's personal loot lockout. Spawn through the real Sim primitive while
  // leaving the scheduler clocks alone so the rest of this codec fixture stays still.
  // (the primitive lives in src/sim/world_boss_spawn.ts behind the SimContext seam).
  (sim as any).worldBossEntityIds[0] = spawnWorldBoss((sim as any).ctx, WORLD_BOSSES[0]);

  return { server, fc, leader, memberPid: mp };
}

describe('world-boss realm liveness snapshot', () => {
  it('mirrors spawn and death independently of personal loot eligibility', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 81, 'Bosswatch');
    const client = bareClient(session.pid);
    const bossId = WORLD_BOSSES[0].templateId;
    const meta = server.sim.meta(session.pid);
    if (!meta) throw new Error('missing world-boss viewer meta');
    meta.raidLockouts.set(worldBossLockoutId(bossId), Date.now() + 60_000);

    broadcast(server);
    let snap = lastSnap(fc.sent);
    expect(snap.self.wba).toEqual([]);
    (client as any).applySnapshot(snap);
    expect(client.worldBossActive(bossId)).toBe(false);

    (server.sim as any).worldBossNextAt[0] = server.sim.time;
    server.sim.tick();
    fc.sent.length = 0;
    broadcast(server);
    snap = lastSnap(fc.sent);
    // The Mirefen boss (Balgath) keeps his own dawn clock and may be up in the same
    // tick, so the pin is on THIS boss's membership, not the whole list.
    expect(snap.self.wba).toContain(bossId);
    (client as any).applySnapshot(snap);
    expect(client.worldBossActive(bossId)).toBe(true);
    expect(client.raidLockouts().map((lockout) => lockout.id)).toContain(
      worldBossLockoutId(bossId),
    );

    const boss = [...server.sim.entities.values()].find((entity) => entity.templateId === bossId);
    if (!boss) throw new Error('missing spawned world boss');
    boss.dead = true;
    fc.sent.length = 0;
    broadcast(server);
    snap = lastSnap(fc.sent);
    expect(snap.self.wba).not.toContain(bossId);
    (client as any).applySnapshot(snap);
    expect(client.worldBossActive(bossId)).toBe(false);
  });
});

describe('full self-state snapshot delta fixture', () => {
  it('mirrors an exact pair and completes the online combo craft command end to end', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 71, 'Combo');
    const meta = server.sim.meta(session.pid)!;
    meta.craftSkills.armorcrafting = 25;
    meta.craftSkills.weaponcrafting = 25;
    meta.archetype = {
      activeArchetype: 'armorcrafting',
      pairedMajor: 'weaponcrafting',
      hobbyCraft: 'leatherworking',
      attunedPairs: ['weaponcrafting+armorcrafting'],
      switchCount: 0,
      amendsProgress: 0,
      isJackOfAllTrades: false,
    };
    // Reagents for the warplate helm.
    meta.inventory = [
      { itemId: 'arcanite_bar', count: 1 },
      { itemId: 'thorium_ore', count: 5 },
      { itemId: 'wolf_fang', count: 4 },
      { itemId: 'smithing_flux', count: 2 },
    ];
    // Acquisition switch: combo recipes are trainer-taught now, so a
    // fresh test player must learn this one explicitly before crafting it.
    meta.knownRecipes.add('recipe_ironbound_warplate_helm');

    broadcast(server);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));
    const recipe = COMBO_RECIPES.find((entry) => entry.id === 'recipe_ironbound_warplate_helm')!;
    const view = buildCraftingView(
      [recipe],
      client.inventory,
      ITEMS,
      client.craftSkills,
      client.craftingIdentity,
    );
    expect(client.craftingIdentity.synced).toBe(true);
    expect(view.recipes[0].craftable).toBe(true);

    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'craft_item', recipe: recipe.id }),
    );
    completeCraftCast(server.sim as never, session.pid);
    expect(server.sim.countItem(recipe.resultItemId, session.pid)).toBe(1);
  });

  it('train_recipe online: fee hits the self copper and the SORTED knownRecipes rides the cprof delta', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 72, 'Trainee');
    const meta = server.sim.meta(session.pid)!;
    meta.craftSkills.armorcrafting = 25; // ironbound is armorcrafting
    meta.craftSkills.weaponcrafting = 25; // forgeguard is weaponcrafting
    meta.copper = 10000;
    // Stand at the Eastbrook forge: training is gated on the STATIC station.
    // Re-pinned 2026-08 for the harbor move (d19aa33f76,
    // docs/design/eastbrook-revamp/site-plan.md): station_eastbrook_forge moved
    // with the smithy to (-5.80, -123.90); stand ~0.2yd from its center.
    const player = server.sim.entities.get(session.pid)!;
    player.pos = { ...player.pos, x: -6, z: -124 };
    player.prevPos = { ...player.pos };

    broadcast(server);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.craftingIdentity.knownRecipes).toEqual([]);

    // Learn the two forge combos in REVERSE alphabetical order: the mirror
    // must come back SORTED (the stable-signature contract), never insertion
    // ordered, and each train charges its 2500 fee exactly once.
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'train_recipe',
        recipe: 'recipe_ironbound_warplate_helm',
      }),
    );
    server.handleMessage(
      session,
      JSON.stringify({
        t: 'cmd',
        cmd: 'train_recipe',
        recipe: 'recipe_forgeguard_bulwark_gauntlets',
      }),
    );
    expect(server.sim.meta(session.pid)?.copper).toBe(5000);

    fc.sent.length = 0;
    broadcast(server);
    (client as any).applySnapshot(lastSnap(fc.sent));
    // Liveness: the ClientWorld read surface reflects the grant with NO
    // explicit dirty-marking anywhere in the dispatch case (knownRecipes is
    // part of craftingIdentityFor's JSON, so the cprof maybe() diff fires).
    expect(client.craftingIdentity.knownRecipes).toEqual([
      'recipe_forgeguard_bulwark_gauntlets',
      'recipe_ironbound_warplate_helm',
    ]);
    expect(client.copper).toBe(5000);
  });

  it('carries every one of the dirtied delta keys on the first snapshot', () => {
    const { server, fc } = dirtyEveryDeltaField();
    broadcast(server);
    const snap = lastSnap(fc.sent);
    expect(snap).not.toBeNull();
    for (const key of ALL_DELTA_KEYS) {
      // `de` is capability-only and this fixture joins WITHOUT the
      // entry-facing capability on purpose (its mirror assertions pin the
      // legacy wire shapes), so its absence here IS the legacy-exclusion
      // contract; the capable first-send/elision lifecycle is pinned in
      // tests/server/dungeon_entry_facing.test.ts (see CAPABILITY_DELTA_KEYS).
      // `auras` needs no carve-out: the legacy base self record carries it.
      if (key === 'de') {
        expect(snap.self, 'self.de sent to a legacy session').not.toHaveProperty(key);
        continue;
      }
      expect(snap.self, `self.${key} missing from first snapshot`).toHaveProperty(key);
      // each was dirtied to a non-default value, so none rides the wire as null
      // EXCEPT cvault: this harness player carries a live delve run (the drun
      // key's own seeding), and the craft-draw gate refuses vault draw inside
      // a delve, so cvault's dirtied first-snapshot value IS the explicit
      // gated null: the two keys are mutually exclusive on one player by
      // design. Its non-null arrival (and the by-reference mirror) is pinned
      // in tests/vault_wire.test.ts instead.
      // dgrun is position-exclusive with drun the same way: the dungeon run is
      // read off the claim the player STANDS in, and this player stands in a
      // delve, so the fresh session's first value is the explicit null. Its
      // non-null arrival is pinned in tests/server/dungeon_run_wire.test.ts.
      // udiff is null while the group's claims match the selection, which a
      // delve-bound fixture always does; its non-null arrival is pinned in the
      // 'dungeon difficulty wire' block above.
      if (key === 'cvault' || key === 'dgrun' || key === 'udiff') {
        expect(snap.self[key], `self.${key} must arrive as the explicit gated null`).toBeNull();
        continue;
      }
      expect(snap.self[key], `self.${key} arrived null`).not.toBeNull();
    }
    // The preview is global; this fixture still cannot claim away from the Keeper.
    expect(snap.self.weeklyRewards).toMatchObject({ canClaim: false });
  });

  it('mirrors every dirtied self value onto the correct decode target', () => {
    const { server, fc, leader, memberPid } = dirtyEveryDeltaField();
    broadcast(server);
    const client = bareClient(leader.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));

    expect(client.factionCurrencies).toEqual({ rift_watch: 17, church_order: 29, automatons: 41 });
    expect(client.treasureMap).toEqual({ rarity: 'epic', siteId: TREASURE_SITES[0].id });
    expect(client.alliedHearthstoneAttunement).toBe('automatons');
    expect(lastSnap(fc.sent).self.tmap).not.toHaveProperty('seed');

    // --- fields that decode onto the player ENTITY (client.player), not the client ---
    expect(client.player.cooldowns.get('heroic_strike')).toBe(5); // cds -> e.cooldowns
    expect(client.player.abilityCharges?.ice_block?.charges).toBe(1); // achg -> e.abilityCharges
    // achr -> the same records' recharge timer (legacy wire: raw [remaining, length]);
    // it is hand-decoded inside the achg block, so it has no TERSE_TO_IWORLD
    // rename entry.
    expect(client.player.abilityCharges?.ice_block?.recharge).toBe(10);
    expect(client.player.abilityCharges?.ice_block?.rechargeLength).toBe(240);
    expect(client.player.stats).toMatchObject({
      str: 12345,
      pvpOffense: 0.17,
      pvpDefense: 0.13,
    }); // stats (inline s.X ?? e.X, legacy-safe object replacement)
    expect(client.player.weapon).toMatchObject({ min: 999 }); // weapon (inline s.X ?? e.X)
    expect(client.player.inCombat).toBe(true); // cbt -> e.inCombat (combat_scalar_wire.ts)
    expect(client.player.resource).toBe(42); // res -> resource
    expect(client.player.maxResource).toBe(150); // mres -> maxResource
    expect(client.player.resourceType).toBe('rage'); // rtype -> resourceType

    // --- always-present scalar renames ---
    expect(client.lifetimeXp).toBe(555); // lxp -> lifetimeXp
    expect(client.honor).toBe(321); // honor
    expect(client.lifetimeHonor).toBe(654); // lhonor -> lifetimeHonor
    // wpvp -> worldPvpInfo (social_self_wire.ts), and the entity-record pvp bit
    // -> e.pvpFlag on the self record (a full record) for the flagged leader.
    expect(client.worldPvpInfo).toMatchObject({
      flagged: true,
      kills: 2,
      deaths: 1,
      zone: 'contested', // the fixture leader stands on contested ground
      rewardPause: 'instance', // inside the delve the armed streak is paused
      enabled: true,
      // skb -> worldPvpInfo.skullBag (merged by social_self_wire.ts)
      skullBag: {
        owned: false,
        total: 3,
        sources: [{ source: { gatherer: { kind: 'character', id: 77, name: 'Bet' } }, count: 3 }],
      },
    });
    expect(client.player.pvpFlag).toBe(true);
    expect(client.player.bounty).toBe(true); // bty -> e.bounty (entity_status_wire.ts)
    // hill -> hillInfo (social_self_wire.ts): the standing hill from the
    // leader's seat (outside its zone, so the live fields are zero; the
    // fixture leader is below level 10, so cannot count on the hill).
    expect(client.player.level).toBeLessThan(10);
    expect(client.hillInfo).toMatchObject({
      radius: 50,
      phase: 'active',
      standing: 'level',
      holder: 'none',
      inZone: false,
      inside: false,
      minutesLeft: 30,
    });
    expect(['drakelands', 'frostveil', 'amberfall']).toContain(client.hillInfo?.zoneId);
    expect(client.restedXp).toBe(222); // rxp -> restedXp
    expect(client.prestigeRank).toBe(3); // prk -> prestigeRank

    // --- fields that decode onto the client ---
    expect(client.inventory).toEqual([
      { itemId: 'baked_bread', count: 3 },
      { itemId: 'reins_grag_bear', count: 1 },
    ]); // inv -> inventory
    expect(client.vendorBuyback).toEqual([{ itemId: 'apprentice_staff', count: 1 }]); // buyback -> vendorBuyback
    expect(client.equipment).toMatchObject({ mainhand: 'zealotsbane_blade' }); // equip -> equipment
    expect(client.equipmentInstances.ring1?.rolled?.stats).toEqual({ str: 2 });
    // cosmetics -> accountCosmetics, asserted against the normalized shape (the input
    // is already the normal {completedQuestIds, mechChromaIds} form, see :192-202)
    expect(client.accountCosmetics).toEqual({
      completedQuestIds: ['q_aldrics_fallen_star'],
      mechChromaIds: ['amber_crimson'],
      weaponSkinIds: [],
      weaponSkinLoadout: {},
      mountSkinIds: [],
      collectibleMountSkinIds: ['grag_bear'],
    });
    expect([...client.questLog.values()]).toEqual([
      { questId: 'q_widows', counts: [10, 0], state: 'active' },
    ]); // qlog -> questLog (Map)
    expect(client.questsDone.has('q_wolves')).toBe(true); // qdone -> questsDone (Set)
    expect(client.worldQuestCycle).toBe('wq1_0'); // wqday -> canonical worldQuestCycle
    expect(client.worldQuestExpiresAtMs).toBe(FAR_FUTURE_MS); // wqexp -> rotation deadline
    expect([...client.worldQuestLog.values()]).toEqual([
      { questId: 'wq_eastbrook_bandits', count: 2, state: 'active' },
    ]); // wqlog -> worldQuestLog (Map)
    expect(client.unlockedMilestones).toEqual(['milestone_test']); // milestones -> unlockedMilestones
    // lockouts -> selfLockouts (private), via the raidLockouts() accessor
    expect(client.raidLockouts().map((l) => l.id)).toEqual(['nythraxis_boss_arena']);
    expect(client.worldBossActive(WORLD_BOSSES[0].templateId)).toBe(true); // wba -> private id set
    // mnt is active identity only: a persisted pick must not make a dismounted
    // online player render or move as mounted.
    expect(client.player.mountKey).toBe('');
    // mntOwn -> selfOwnedMounts (private), via the ownedMounts() accessor. The
    // horse is no longer auto-owned, so the collection is exactly what the reins
    // item in the seeded inventory grants (server ownedMountsFor -> wire -> mirror).
    expect(client.ownedMounts()).toEqual(['grag_bear']);
    expect(client.mountLessonActive()).toBe(true);
    expect(client.mountRaceView()).toMatchObject({
      raceId: 'race_wire_fixture',
      phase: 'racing',
      clearedMask: 3,
      cleared: 2,
    });
    expect(client.ridingTrained()).toBe(true); // mntRtd -> ridingTrained
    expect(client.partyInfo).not.toBeNull(); // party -> partyInfo
    expect(client.partyInfo?.members.some((m) => m.pid === memberPid)).toBe(true);
    expect(client.markerFor(memberPid)).toBe(3); // marks -> markers, via markerFor()
    expect((client.tradeInfo as any)?.otherPid).toBe(memberPid); // trade -> tradeInfo
    expect((client.duelInfo as any)?.state).toBe('countdown'); // duel -> duelInfo
    expect(client.arenaInfo).not.toBeNull(); // arena -> arenaInfo
    expect(client.bgInfo).not.toBeNull(); // bg -> bgInfo (queue/standing readout)
    expect(client.marketInfo).not.toBeNull(); // market -> marketInfo
    expect(client.marketCollectPending).toBe(true); // mktU -> marketCollectPending (truthy bit)
    expect(client.bankInfo).not.toBeNull(); // bank -> bankInfo
    expect(client.bankInfo?.slots).toEqual([{ itemId: 'wolf_fang', count: 2 }]); // bank contents mirror
    expect(client.courierInfo).toMatchObject({
      phase: 'returning',
      x: 17,
      z: 29,
      bankerId: null,
      cargo: [{ itemId: 'wolf_fang', count: 3 }],
      withdrawals: [],
      revision: 8, // 7 plus the fixture's one bankWireRev bump
      bankSlots: [],
    });
    expect(client.courierInfo).not.toHaveProperty('retryRemaining');
    // vault -> vaultInfo: the owner-only Materials Vault clone survives whole,
    // both derived numbers included (rung 2 of the 100-per-rung ladder, priced
    // from the rung-2 literal in src/sim/materials_vault.ts).
    expect(client.vaultInfo).toEqual({
      stock: { copper_ore: 7 },
      special: [],
      upgrades: 2,
      perMaterialCap: 200,
      nextUpgradeCost: 70000,
    });
    // cvault -> craftVaultStock: this harness player is inside a delve run
    // (see the seeding comment), so the gated null is all that can arrive
    // here, and null is ALSO the mirror default: this line alone cannot prove
    // the decode. The decisive decode pins (stocked non-null arrival, the
    // by-reference adoption, the gate-flip explicit null) live in
    // tests/vault_wire.test.ts.
    expect(client.craftVaultStock).toBeNull();
    expect(client.guildBankInfo).not.toBeNull(); // guildBank -> guildBankInfo
    // guild bank mirror: the membership-gated boundary clone survives the wire
    // whole, canEdit included (the client renders read-only panes from it)
    expect(client.guildBankInfo).toEqual({
      treasury: 12345,
      // loadGuildBank sanitizes on load (normalizeLoadedMaterialSlot), so an
      // unsigned legacy wolf_fang stack picks up its exact provenance.
      slots: [{ itemId: 'wolf_fang', count: 4, materialSources: [{ count: 4, source: {} }] }],
      capacity: 30,
      purchasedSlots: 30,
      nextExpansionPrice: 50000, // rung-2 literal
      canEdit: true,
    });
    expect(client.activeLootRolls().map((r) => r.rollId)).toEqual([1]); // lroll -> lootRollPrompts
    // mloot -> masterLootPrompts, via the activeMasterLootRolls() accessor. Roll 2
    // only: the curate-phase master roll is master-looter-only, and roll 1 (a plain
    // need/greed roll) must never leak onto it.
    expect(client.activeMasterLootRolls()).toEqual([
      {
        rollId: 2,
        itemId: 'greyjaw_hide_boots',
        itemName: 'Greyjaw Hide Boots',
        quality: 'uncommon',
        expiresAt: 9999,
        candidates: [
          { pid: leader.pid, name: 'Alld' },
          { pid: memberPid, name: 'Memb' },
        ],
      },
    ]);
    // lrollg -> lootRollGroup, via the lootRollGroupStatus() accessor
    expect(client.lootRollGroupStatus()).toEqual([
      {
        rollId: 1,
        itemId: 'baked_bread',
        itemName: 'Baked Bread',
        quality: 'common',
        expiresAt: 9999,
        entries: [{ pid: leader.pid, name: 'Alld', choice: null }],
      },
    ]);
    expect(client.delveRun).not.toBeNull(); // drun -> delveRun
    expect(client.companionState?.companionId).toBe('companion_tessa'); // dcompanion -> companionState
    expect(client.delveMarks).toBe(7); // dmarks -> delveMarks
    expect(client.heroicMarks).toBe(9); // hmarks -> heroicMarks
    expect(client.companionUpgrades).toEqual({ companion_tessa: 2 }); // dcomp -> companionUpgrades
    expect(client.gatheringProficiency).toEqual({
      mining: 6,
      logging: 0,
      herbalism: 0,
      fishing: 0,
      farming: 0,
    }); // gprof -> gatheringProficiency
    // hpref -> harvestPreference: the wire carries a plain material item id
    // string (never the tag/specimen it resolves against on a body), decoded
    // through decodeHarvestPreferenceWire into the same shape the offline Sim
    // exposes via harvestPreferenceFor.
    expect(client.harvestPreference).toEqual({ kind: 'material', itemId: 'rough_hide' });
    // tslot -> toolEffectSlots: the projected row shape, so a decode onto the
    // wrong field or a renamed wire key reddens here rather than silently
    // leaving the HUD empty. craftedBy is deliberately not projected; what
    // crosses instead is the R48 selfCrafted boolean (false here: the
    // fixture's direct meta write recorded no crafter).
    expect(client.toolEffectSlots).toEqual([
      {
        professionId: 'mining',
        effectId: 'gatherers_cache',
        charges: 12,
        maxCharges: 20,
        confirmMode: 'always',
        selfCrafted: false,
      },
    ]);
    // fplot -> myFarmPlots: the projected row shape, written out fresh here
    // rather than compared against the fixture's PlotState, which carries the
    // hidden slots and no status. The knob flags are deliberately mixed so a
    // decode that dropped or transposed one reddens.
    expect(client.myFarmPlots).toEqual([
      {
        bedId: 'bed_eastbrook_1',
        cropId: 'vale_wheat',
        plantedAtMs: 1_700_000_000_000,
        readyAtMs: FAR_FUTURE_MS,
        compost: true,
        watch: true,
        tonic: false,
        notified: false,
        status: 'growing',
      },
    ]);
    // ncd -> nodeHarvestableByMe: the cooling-down node reads not-ready, an
    // untouched node (never in the map) still reads ready.
    expect(client.nodeHarvestableByMe(GATHER_NODES[0].id)).toBe(false);
    expect(client.nodeHarvestableByMe('not_a_real_node')).toBe(true);
    // Re-pin: the enforced per-profession caps
    // (mining/logging/herbalism/farming 100, fishing 200) replace the old
    // uniform 300, in the append-last order farming joined in.
    expect(client.professionsState).toEqual({
      skills: [
        { professionId: 'mining', skill: 6, maxSkill: 100 },
        { professionId: 'logging', skill: 0, maxSkill: 100 },
        { professionId: 'herbalism', skill: 0, maxSkill: 100 },
        { professionId: 'fishing', skill: 0, maxSkill: 200 },
        { professionId: 'farming', skill: 0, maxSkill: 100 },
      ],
    }); // prof -> professionsState
    expect(client.craftingIdentity).toMatchObject({
      version: 1,
      synced: true,
      activeArchetype: 'armorcrafting',
      pairedMajor: 'weaponcrafting',
      hobbyCraft: 'leatherworking',
      attunedPairs: ['weaponcrafting+armorcrafting'],
      switchCount: 2,
      amendsProgress: 4,
      amendsRequired: 11,
    }); // cprof -> craftingIdentity
    // The pair-named archetype title derives LIVE from the mirrored
    // craftingIdentity (Professions 2.0): the canonical pair id, not a
    // craft id, and it must reflect the cprof delta just applied.
    expect(client.archetypeTitle).toBe('weaponcrafting+armorcrafting');
    expect(client.craftSkills).toMatchObject({ armorcrafting: 31, weaponcrafting: 29 });
    // ggoal -> gatheringGoal: the tracked recipe goal survives the wire whole,
    // decoded through the strict leaf gathering_goal_wire.ts (its own key,
    // never folded into cprof). A crossed identity/kind, a wrong count, or a
    // status/reason mismatch reddens here.
    expect(client.gatheringGoal?.goal).toEqual({
      kind: 'recipe',
      recipeId: 'recipe_ironbound_warplate_helm',
      count: 5,
    });
    expect(client.gatheringGoal?.status).toBe('collecting');
    expect(client.gatheringGoal?.reason).toBeNull();
    // storageRestricted: this fixture's live delve run (drun) refuses the
    // vault draw for craft reagents the same way it does for cvault above.
    expect(client.gatheringGoal?.storageRestricted).toBe(true);
    // No fixture inventory or bank slot carries arcanite_bar, so nothing is
    // payable and that row arrives entirely missing.
    expect(client.gatheringGoal?.payableCrafts).toBe(0);
    expect(
      client.gatheringGoal?.materials.some(
        (m) => m.itemId === 'arcanite_bar' && m.carried === 0 && m.missing > 0,
      ),
    ).toBe(true);
    // mst -> activeMobileStationCrafts: the server-computed serving set as a
    // comma-joined scalar (expiry and party range resolved server-side
    // against the sim's own tickCount and positions), split on decode.
    expect(client.activeMobileStationCrafts).toEqual(['armorcrafting']);
    // denc/ench/salv -> lastDisenchantResult/lastEnchantResult/lastSalvageResult
    // (Professions 2.0): the delta arm mirrors the exact stash. JSON drops
    // undefined fields, so each decoded object carries no undefined keys; the
    // disenchant secondary and the enchant deny reason both survive.
    expect(client.lastDisenchantResult).toEqual({
      ok: true,
      itemId: 'zealotsbane_blade',
      materialItemId: 'arcane_essence',
      count: 1,
      secondaryItemId: 'wolf_fang',
      secondaryCount: 1,
    });
    expect(client.lastEnchantResult).toEqual({
      ok: false,
      itemId: 'apprentice_staff',
      enchantId: 'ench_test_flat_stamina',
      reason: 'insufficient_materials',
    });
    expect(client.lastSalvageResult).toEqual({
      ok: true,
      itemId: 'zealotsbane_blade',
      materialItemId: 'spider_leg',
      count: 2,
    });
    expect(client.delveClears).toEqual({ 'collapsed_reliquary:heroic': 1 }); // dclears -> delveClears
    expect(client.delveDaily).toMatchObject({ markClears: 4 }); // delveDaily
    // deeds -> deedsEarned: the Map rebuilds from the plain wire object with
    // both utcDay stamps intact (a Map does not survive JSON.stringify)
    expect([...client.deedsEarned.entries()]).toEqual([
      ['prog_first_steps', '2026-07-01'],
      ['prog_veteran', '2026-07-08'],
    ]);
    // dstats -> deedStats: counters survive and BOTH Sets rebuild from arrays
    expect(client.deedStats.counters.kills).toBe(7);
    expect(client.deedStats.itemsDiscovered.has('wolf_fang')).toBe(true);
    expect(client.deedStats.visited.has('npc:chronicler_saul')).toBe(true);
    expect(client.deedStats.dungeonClears).toEqual({ hollow_crypt: 2 });
    expect(client.renown).toBe(15); // renown (same name both sides, no rename)
    expect(client.activeTitle).toBe('prog_veteran'); // atitle -> activeTitle
    expect(client.activeBorder).toBe('prog_prestige_10'); // aborder -> activeBorder
    // reliq fans out to reliquaryFirstFind / Marks / Recent (asserted directly like
    // tal; no TERSE_TO_IWORLD rename). Sparse blob only; not a second discovery set.
    // Phase 17 wire shape change: pageId dropped from the entry, the obtain
    // tally folded onto it. The mirror splits `count` back out into
    // reliquaryObtainCounts, so the entry itself carries clears alone.
    expect(client.reliquaryFirstFind.cryptbone_helm).toEqual({ clears: 2 });
    expect(client.reliquaryObtainCounts).toEqual({ cryptbone_helm: 3 });
    expect(client.reliquaryRecent).toEqual(['cryptbone_helm']);
    // tal -> talents / talentSpec / loadouts / activeLoadout
    expect(client.talents).toEqual({ spec: 'arms', rows: {} });
    expect(client.talentSpec).toBe('arms');
    expect(client.loadouts).toEqual([{ name: 'PvP', alloc: { spec: 'arms', rows: {} }, bar: [] }]);
    expect(client.activeLoadout).toBe(0);
    // hbl -> the login action-bar restore (self-only, resolved once on the first
    // self payload). A stored server document arrives as a 'server' restore
    // carrying every profile (the `forms` mirror is for pre-profile bundles and
    // is not mirrored); like tal it is asserted directly (no TERSE_TO_IWORLD
    // rename entry).
    expect(client.takeActionBarLayoutRestore()).toEqual({
      source: 'server',
      profiles: {
        v: 2,
        profiles: {
          desktop: {
            v: 1,
            forms: { normal: { bar: [{ type: 'ability', id: 'heroic_strike' }], attack: null } },
          },
        },
      },
    });
  });

  it('mirrors canEdit FALSE for a member-rank viewer (the read-only arm over the real wire)', () => {
    // The fixture above rides canEdit true (officer). This is the negative the
    // feature exists for: a plain member's snapshot must arrive non-null with
    // canEdit false, and a demotion mid-session must flip the live mirror
    // without nulling it.
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 91, 'Grunt');
    const sim = server.sim;
    const p = sim.entities.get(session.pid)!;
    const banker = sim.entities.get(sim.bankerIds[0])!;
    banker.pos = { ...p.pos };
    sim.setPlayerGuildMembership(session.pid, { guildId: 9, rank: 'officer' });
    sim.loadGuildBank(9, {
      treasury: 777,
      inventory: [{ itemId: 'wolf_fang', count: 4 }],
      purchasedSlots: 24,
    });
    broadcast(server);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.guildBankInfo?.canEdit).toBe(true);
    // The demotion re-stamp: same guild, member rank. The stream must STAY
    // (read-only view), only the edit verdict flips.
    sim.setPlayerGuildMembership(session.pid, { guildId: 9, rank: 'member' });
    broadcast(server);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.guildBankInfo).not.toBeNull();
    expect(client.guildBankInfo?.canEdit).toBe(false);
    expect(client.guildBankInfo?.slots).toEqual([
      { itemId: 'wolf_fang', count: 4, materialSources: [{ count: 4, source: {} }] },
    ]);
  });

  it('shares banked reins across account sessions and revokes the worn skin after final removal', () => {
    const server = new GameServer();
    const ownerWire = fakeWs();
    const wearerWire = fakeWs();
    const owner = server.join(ownerWire.ws, 890, 891, 'ReinsOwner', 'warrior', null, false, {
      accountMountItems: [],
    });
    // GM session exemption permits two live characters in this account fixture.
    const wearer = server.join(wearerWire.ws, 890, 892, 'ReinsWearer', 'warrior', null, true, {
      accountMountItems: [],
    });
    if ('error' in owner || 'error' in wearer) throw new Error('join failed');
    const sim = server.sim;
    const client = bareClient(wearer.pid);
    const ownerMeta = sim.meta(owner.pid)!;
    sim.addItem('reins_grag_bear', 1, owner.pid);
    // Selection before a broadcast also exercises the command-side ownership sync.
    server.handleMessage(
      wearer,
      JSON.stringify({ t: 'cmd', cmd: 'change_mount_skin', skin: 'grag_bear' }),
    );
    expect(sim.entities.get(wearer.pid)!.mountSkinId).toBe('grag_bear');
    broadcast(server);
    (client as any).applySnapshot(lastSnap(wearerWire.sent));
    expect(client.ownedMounts()).toContain('grag_bear');
    expect(client.player.mountSkinId).toBe('grag_bear');

    const banker = sim.entities.get(sim.bankerIds[0])!;
    sim.entities.get(owner.pid)!.pos = { ...banker.pos };
    const slot = ownerMeta.inventory.findIndex((item) => item.itemId === 'reins_grag_bear');
    sim.bankDeposit(slot, 1, owner.pid);
    expect(sim.countItem('reins_grag_bear', owner.pid)).toBe(0);
    expect(ownerMeta.bank.inventory.some((item) => item.itemId === 'reins_grag_bear')).toBe(true);
    broadcast(server);
    (client as any).applySnapshot(lastSnap(wearerWire.sent));
    expect(client.ownedMounts()).toContain('grag_bear');

    const bankSlot = ownerMeta.bank.inventory.findIndex(
      (item) => item.itemId === 'reins_grag_bear',
    );
    sim.bankWithdraw(bankSlot, 1, owner.pid);
    sim.removeItem('reins_grag_bear', 1, owner.pid);
    broadcast(server);
    (client as any).applySnapshot(lastSnap(wearerWire.sent));
    expect(client.ownedMounts()).not.toContain('grag_bear');
    expect(client.accountCosmetics.collectibleMountSkinIds).not.toContain('grag_bear');
    expect(client.player.mountSkinId).toBeNull();
  });

  it.each(['buy', 'learn_riding'] as const)(
    'binds %s riding purchases to the quoted rank',
    (cmd) => {
      const server = new GameServer();
      const fc = fakeWs();
      const session = joinServer(server, fc, 901, 'QuotedRider');
      const sim = server.sim;
      sim.setPlayerLevel(20, session.pid);
      const player = sim.entities.get(session.pid)!;
      const meta = sim.meta(session.pid)!;
      const marla = [...sim.entities.values()].find((e) => e.templateId === 'stablemaster_marla')!;
      player.pos = { ...marla.pos };
      meta.copper = 10_800_000;
      const send = (ridingTier: number) =>
        server.handleMessage(
          session,
          JSON.stringify({
            t: 'cmd',
            cmd,
            npc: marla.id,
            item: 'riding_training',
            ridingTier,
          }),
        );
      send(0);
      send(0);
      expect(meta.copper).toBe(10_000_000);
      expect(player.ridingTier).toBe(1);
      send(1);
      send(1);
      expect(meta.copper).toBe(0);
      expect(player.ridingTier).toBe(2);
      broadcast(server);
      const client = bareClient(session.pid);
      (client as any).applySnapshot(lastSnap(fc.sent));
      expect(client.ridingTrainingTier()).toBe(2);
      expect(client.player.ridingTier).toBe(2);
    },
  );

  it('keeps the live ride distinct from the persisted mount pick on self snapshots', () => {
    const { server, fc, leader } = dirtyEveryDeltaField();
    server.sim.entities.get(leader.pid)!.mountKey = 'valorsteed';
    broadcast(server);
    const snapshot = lastSnap(fc.sent);
    expect(snapshot.self.mnt).toBe('valorsteed');
    // There is no persisted pick any more: mntSel left the wire when reins became
    // usable items, so the active mount is the only mount field on the snapshot.
    expect(snapshot.self).not.toHaveProperty('mntSel');

    const client = bareClient(leader.pid);
    (client as any).applySnapshot(snapshot);
    expect(client.player.mountKey).toBe('valorsteed');
  });

  it('round-trips the active buddy identity mirror (bud) like mnt', () => {
    // Entity.buddyKey (wire `bud`, identityFields in server/entity_identity_wire.ts) is the
    // "which buddy is out" mirror every client reads for HUD/UI identity; the
    // buddy's own body renders through its real owned mob entity, never off
    // this field, but the field itself must still round-trip like every
    // other identity mirror (skin, mountKey).
    const { server, fc, leader } = dirtyEveryDeltaField();
    server.sim.entities.get(leader.pid)!.buddyKey = 'horse';
    broadcast(server);
    const snapshot = lastSnap(fc.sent);
    expect(snapshot.self.bud).toBe('horse');

    const client = bareClient(leader.pid);
    (client as any).applySnapshot(snapshot);
    expect(client.player.buddyKey).toBe('horse');
  });

  it('flips mst to null when the mobile station expires (server-side tick-domain check)', () => {
    // The expiry arm of the mst self-delta: activeMobileStationCraftsFor
    // resolves active-vs-expired against the SERVER sim's own tickCount, so
    // the lapse must reach the client as an explicit mst: null delta (a
    // nullable joined scalar; omission would leave the stale set mirrored).
    const { server, fc, leader } = dirtyEveryDeltaField();
    broadcast(server);
    const client = bareClient(leader.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.activeMobileStationCrafts).toEqual(['armorcrafting']);

    const meta = server.sim.meta(leader.pid);
    if (!meta?.mobileStation) throw new Error('mobile station missing from the harness');
    meta.mobileStation.expiresAtTick = server.sim.tickCount; // isStationActive: now < expiry fails
    server.sim.tick();
    broadcast(server);
    const lapsedSnap = lastSnap(fc.sent);
    // The explicit null on the wire, never an omission: an empty serving set
    // must overwrite the mirror.
    expect(lapsedSnap.self.mst).toBeNull();
    (client as any).applySnapshot(lapsedSnap);
    expect(client.activeMobileStationCrafts).toEqual([]);
  });

  it('carries an in-range party-shared station craft on mst and clears it when the viewer walks out', () => {
    // The party arm of the mst self-delta over a real GameServer: B holds an
    // ACTIVE partyShared station (the Master's Field Forge item path; the
    // meta slot is stamped directly, the placement gates are pinned in
    // tests/mobile_station_party.test.ts), A stands within STATION_RADIUS of
    // it, so A's OWN snapshot must carry the craft. The key is
    // MOVEMENT-DRIVEN: walking A out of range must clear it with an explicit
    // mst: null delta on the next broadcast, no placement change involved.
    const server = new GameServer();
    const fcA = fakeWs();
    const fcB = fakeWs();
    const a = joinServer(server, fcA, 41, 'Walker');
    const b = joinServer(server, fcB, 42, 'Forger', 'mage');
    const sim = server.sim;
    sim.partyInvite(b.pid, a.pid);
    sim.partyAccept(b.pid);
    const ea = sim.entities.get(a.pid)!;
    const eb = sim.entities.get(b.pid)!;
    eb.pos.x = 0;
    eb.pos.z = 150;
    eb.prevPos = { ...eb.pos };
    ea.pos.x = STATION_RADIUS / 2; // inside the serving radius
    ea.pos.z = 150;
    ea.prevPos = { ...ea.pos };
    sim.meta(b.pid)!.mobileStation = {
      playerId: 'Forger',
      craftId: 'weaponcrafting',
      partyShared: true,
      pos: { x: eb.pos.x, z: eb.pos.z },
      placedAtTick: sim.tickCount,
      expiresAtTick: sim.tickCount + 12000,
    };

    broadcast(server);
    const inRangeSnap = lastSnap(fcA.sent);
    expect(inRangeSnap.self.mst).toBe('weaponcrafting');
    const client = bareClient(a.pid);
    (client as any).applySnapshot(inRangeSnap);
    expect(client.activeMobileStationCrafts).toEqual(['weaponcrafting']);

    // Same raw value again: the split is cached against the raw string, so
    // an identical delta must keep ARRAY IDENTITY (no per-snapshot
    // reallocation), and the cached array is frozen against consumer
    // mutation.
    const cached = client.activeMobileStationCrafts;
    (client as any).applySnapshot(inRangeSnap);
    expect(client.activeMobileStationCrafts).toBe(cached);
    expect(Object.isFrozen(client.activeMobileStationCrafts)).toBe(true);

    // A also holds an OWN active station of a different craft: the wire
    // value becomes the SORTED comma-join and the split round-trips BOTH
    // elements. This is the multi-element arm the whole set widening exists
    // for; a delimiter mutation on either side dies here.
    sim.meta(a.pid)!.mobileStation = {
      playerId: 'Walker',
      craftId: 'alchemy',
      partyShared: false,
      pos: { x: ea.pos.x, z: ea.pos.z },
      placedAtTick: sim.tickCount,
      expiresAtTick: sim.tickCount + 12000,
    };
    broadcast(server);
    const twoSnap = lastSnap(fcA.sent);
    expect(twoSnap.self.mst).toBe('alchemy,weaponcrafting');
    (client as any).applySnapshot(twoSnap);
    expect(client.activeMobileStationCrafts).toEqual(['alchemy', 'weaponcrafting']);

    // The join is only unambiguous while craft ids stay comma-free; pin the
    // whole catalog so a comma-bearing id is a deliberate wire decision.
    for (const craft of CRAFT_RING) expect(craft.id).not.toContain(',');

    // A walks past STATION_RADIUS of the station; the very next broadcast
    // must drop the shared craft even though no station was placed or
    // expired (the own station keeps serving at any distance).
    sim.meta(a.pid)!.mobileStation = null;
    ea.pos.x = STATION_RADIUS * 3;
    ea.prevPos = { ...ea.pos };
    broadcast(server);
    const outOfRangeSnap = lastSnap(fcA.sent);
    expect(outOfRangeSnap.self.mst).toBeNull();
    (client as any).applySnapshot(outOfRangeSnap);
    expect(client.activeMobileStationCrafts).toEqual([]);
    // The empty transition hands back the ONE shared frozen empty by
    // identity (EMPTY_MST_CRAFTS), the same contract the offline resolver
    // pins for its EMPTY_CRAFTS, so the empty case never reallocates and a
    // consumer mutation throws in both worlds. Decisive because the client
    // held a NON-empty split just above, so this value can only have come
    // out of the decode's empty arm.
    expect(client.activeMobileStationCrafts).toBe(EMPTY_MST_CRAFTS);
    expect(Object.isFrozen(client.activeMobileStationCrafts)).toBe(true);
    // FIXTURE-contract pin only (bareClient assigns the same import, so this
    // cannot exercise ClientWorld's field initializer): the shared test
    // double must keep mirroring the class default by identity.
    expect(bareClient(a.pid).activeMobileStationCrafts).toBe(EMPTY_MST_CRAFTS);

    // Drop-malformed wire idiom: the shipped encoder sends null for the
    // empty set (asserted above) and a non-empty join can never be '', so
    // an empty STRING mst only reaches the decoder from a buggy or
    // adversarial server, and it must decode as the empty set rather than
    // [''] leaking a phantom craft row.
    (client as any).applySnapshot({ ents: [], keep: [], self: { mst: '' } });
    expect(client.activeMobileStationCrafts).toEqual([]);
    expect(client.activeMobileStationCrafts).toBe(EMPTY_MST_CRAFTS);
  });

  it('round-trips courier pose updates without resending custody and clears both on removal', () => {
    const { server, fc, leader } = dirtyEveryDeltaField();
    const client = bareClient(leader.pid);
    broadcast(server);
    const initial = lastSnap(fc.sent);
    expect(initial.self.courier).toEqual({
      phase: 'returning',
      x: 17,
      z: 29,
      bankerId: null,
      travelDistance: 8,
      remainingDistance: 0,
      inventoryRevision: 1, // the fixture bumps wireRev once for the mount cache
    });
    expect(initial.self.courierData).toMatchObject({
      cargo: [{ itemId: 'wolf_fang', count: 3 }],
      revision: 8,
    });
    expect(initial.self.courierTravelTicks).toBe(77);
    expect(initial.self.courierLegTicks).toBe(300);
    expect(initial.self.courierData).not.toHaveProperty('x');
    expect(initial.self.courierData).not.toHaveProperty('travelDistance');
    expect(initial.self.courierData).not.toHaveProperty('remainingDistance');
    expect(
      initial.ents.every(
        (entry: Record<string, unknown>) =>
          !('courier' in entry) &&
          !('courierData' in entry) &&
          !('courierTravelTicks' in entry) &&
          !('courierLegTicks' in entry),
      ),
    ).toBe(true);
    (client as any).applySnapshot(initial);
    const cargo = client.courierInfo!.cargo;
    const meta = server.sim.meta(leader.pid)!;
    meta.courier!.x = 41;
    meta.courier!.travelTicks = 78;
    fc.sent.length = 0;
    broadcast(server);
    const moved = lastSnap(fc.sent);
    expect(moved.self.courier).toEqual({
      phase: 'returning',
      x: 41,
      z: 29,
      bankerId: null,
      travelDistance: 8,
      remainingDistance: 0,
      inventoryRevision: 1,
    });
    expect(moved.self.courierTravelTicks).toBe(78);
    expect(moved.self).not.toHaveProperty('courierData');
    (client as any).applySnapshot(moved);
    expect(client.courierInfo!.x).toBe(41);
    expect(client.courierInfo!.travelTicks).toBe(78);
    expect(client.courierInfo!.legTicks).toBe(300);
    expect(client.courierInfo!.cargo).toBe(cargo);
    meta.courier = undefined;
    fc.sent.length = 0;
    broadcast(server);
    const ended = lastSnap(fc.sent);
    expect(ended.self.courier).toBeNull();
    expect(ended.self.courierData).toBeNull();
    expect(ended.self.courierTravelTicks).toBeNull();
    expect(ended.self.courierLegTicks).toBeNull();
    (client as any).applySnapshot(ended);
    expect(client.courierInfo).toBeNull();
  });

  it('omits all delta keys on a no-op re-broadcast and preserves the prior mirror', ({
    onTestFinished,
  }) => {
    // The realm's weekly-reward wire includes wall time even without a sim tick.
    // Keep both broadcasts in the same second so this is truly a no-op.
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 9, 27));
    onTestFinished(() => clock.mockRestore());
    const { server, fc, leader, memberPid } = dirtyEveryDeltaField();
    broadcast(server);
    const client = bareClient(leader.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));

    // capture the structures decoded from snapshot #1, by reference
    const invRef = client.inventory;
    const cooldownsRef = client.player.cooldowns;
    const statsRef = client.player.stats;
    const weaponRef = client.player.weapon;
    const partyRef = client.partyInfo;
    const delveRunRef = client.delveRun;
    const vaultRef = client.vaultInfo;
    const courierRef = client.courierInfo;

    // a second broadcast with NO intervening sim.tick() and no state mutation: the
    // maybe() closure sees byte-identical JSON for every registered key and omits every one
    fc.sent.length = 0;
    broadcast(server);
    const snap2 = lastSnap(fc.sent);
    for (const key of ALL_DELTA_KEYS) {
      // `auras` only elides under the stable timer wire (pinned in the
      // negotiated stable timer wire suite); this legacy fixture receives it
      // on the always-present base self record, re-broadcast or not.
      if (key === 'auras') {
        expect(snap2.self, 'legacy self.auras left the base record').toHaveProperty(key);
        continue;
      }
      expect(snap2.self, `self.${key} resent although unchanged`).not.toHaveProperty(key);
    }

    // applying the delta-less snapshot keeps the prior mirror untouched, by reference
    // (covers both the `if (s.X !== undefined)` and the inline `s.X ?? e.X` forms)
    (client as any).applySnapshot(snap2);
    expect(client.inventory).toBe(invRef); // if !== undefined (client field)
    expect(client.player.cooldowns).toBe(cooldownsRef); // if !== undefined (player entity)
    expect(client.player.stats).toBe(statsRef); // s.stats ?? e.stats (inline, player entity)
    expect(client.player.weapon).toBe(weaponRef); // s.weapon ?? e.weapon (inline, player entity)
    expect(client.partyInfo).toBe(partyRef);
    expect(client.delveRun).toBe(delveRunRef);
    // an omitted `vault` must leave an open vault window's mirror alone, not
    // reset it to null (the omission-is-unchanged half of the delta contract)
    expect(client.vaultInfo).toBe(vaultRef);
    expect(client.courierInfo).toBe(courierRef);
    expect(client.markerFor(memberPid)).toBe(3);
    expect(client.delveMarks).toBe(7);
    expect(client.heroicMarks).toBe(9);
    expect(client.honor).toBe(321);
    expect(client.lifetimeHonor).toBe(654);
    expect(client.companionState?.companionId).toBe('companion_tessa');
  });

  it('authoritatively clears stale race and lesson mirrors after a missed end event', () => {
    const { server, fc, leader } = dirtyEveryDeltaField();
    broadcast(server);
    const client = bareClient(leader.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));
    expect(client.mountLessonActive()).toBe(true);
    expect(client.mountRaceView()).not.toBeNull();

    const meta = server.sim.meta(leader.pid)!;
    meta.mountTraining = null;
    meta.mountRace = null;
    fc.sent.length = 0;
    broadcast(server);
    const ended = lastSnap(fc.sent);
    expect(ended.self.mntLesson).toBe(false);
    expect(ended.self.mntRace).toBeNull();

    (client as any).applySnapshot(ended);
    expect(client.mountLessonActive()).toBe(false);
    expect(client.mountRaceView()).toBeNull();
  });
});

describe('gather node cooldown wire round trip (ncd)', () => {
  it('flips a node from not-ready back to ready once the server-side cooldown clears', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Gatherer');
    const sim = (server as any).sim;
    const meta = sim.players.get(session.pid);
    const nodeId = GATHER_NODES[0].id;
    meta.nodeHarvestReadyAt[nodeId] = sim.time + 30;

    broadcast(server);
    const notReadySnap = lastSnap(fc.sent);
    expect(notReadySnap.self.ncd).toMatchObject({
      [nodeId]: expect.any(Number),
    });

    const client = bareClient(session.pid);
    (client as any).applySnapshot(notReadySnap);
    expect(client.nodeHarvestableByMe(nodeId)).toBe(false);

    // Server-side cooldown clears (readyAt passes): the next broadcast omits the
    // node from `ncd` entirely (server/game.ts's until > sim.time filter), and
    // applying THAT snapshot, not a hand-reassigned map, must flip the client
    // back to ready -- the exact transition a permanent-lockout regression would
    // fail to make.
    meta.nodeHarvestReadyAt[nodeId] = sim.time - 1;
    broadcast(server);
    const readySnap = lastSnap(fc.sent);
    expect(readySnap.self.ncd).toEqual({});

    (client as any).applySnapshot(readySnap);
    expect(client.nodeHarvestableByMe(nodeId)).toBe(true);
  });
});

describe('delta-key contract pins (anti-drift)', () => {
  it('ALL_DELTA_KEYS contains exactly 136 unique keys in sorted order', () => {
    // 109 plus the release batch's pending Town Focus and Spell Crit core keys (113),
    // plus the courier's three keys and the Shardpike trial's lance, lrest and lguide (119).
    // +2: the courier's courierTravelTicks and courierLegTicks (PR 4281), for 124.
    // +1: guildBank (Guild Bank Phase 2), +1: the battleground bg key, +1: the
    // commission order board's corder key (issue #1298), +1: the character
    // sheet's lifetime played-time key ptime, for 67, then +16: the static
    // combat-rating/progression scalars (ap/sp/sh/crit/dodge/blk/bval/crat/
    // hrat/hirat/xp/lxp/rxp/prk/copper/ddiff/adiff) moved off the always-present
    // self record and behind this same delta gate, for 83, then +1 reliq
    // (Reliquary Phase 3 sparse blob), +1 aborder (the Book of Deeds nameplate
    // border echo, atitle's sibling), +2 lance/lrest (the Shardpike trial's
    // self view + rest cooldown), and +1 `app` (the release's authored
    // modular look, which cannot come from the entity list because the
    // broadcast loop skips the viewer's own entity, and which is heavy and
    // immutable so it rides this channel instead of re-serializing per tick),
    // for 86. Every v0.36.0 sync conflicts here because each side pins its own
    // additions alone; the merged tree carries all of them, and this number
    // came from a run on the merged tree. The New Eastbrook program's Vale Cup
    // retirement then removes sport/vcup/vcupb, for 83, and the healPower
    // seam adds the derived Healing Power scalar hpw for 84. Bank Storage
    // Phase 2 then adds the purchased-slots key bpsl, the Materials Vault
    // blob vault, and the craft-vault stock cvault, for 87. Widening the
    // scrape to the direct maybeSerialized form then registers the two
    // capability-gated keys it had been blind to, the stable timer wire's
    // self auras channel and the dungeon entry facing token de
    // (CAPABILITY_DELTA_KEYS above), for 89.
    // On the Masterwrought branch the same three bank-storage keys arrived
    // through the 2026-08-29 v0.41.0 sync (the Materials Vault's owner-only
    // vault key from bank-storage phase 02, the craft-from-vault cvault key
    // from phase 04, context-gated, and the always-available owner-only ladder
    // key bpsl from phase 15, the one bank-family key with NO proximity gate,
    // emitted for the VIEWING session rather than the spectate anchor), beside
    // farming's own-plot key fplot, for 87 on that branch (no hpw, no auras,
    // no de yet). Every release sync conflicts here because each side pins its
    // own additions alone; the 2026-08-30 v0.41.0 sync carries both arms
    // (fplot in beside hpw, auras and de), for 90, measured on the merged
    // tree. The v0.42.0 sync then brings the release's melee-weaving off-hand
    // bar key offhandWeapon (delta-guarded like weapon/stats: a gear swap, not
    // a per-tick change; dualWielding rides no key of its own, it is always
    // exactly offhandWeapon !== null, so the client derives it), for 91,
    // counted from the merged registry above rather than from either side.
    // Intentional Gathering PR3 then adds the corpse-harvest preference key
    // hpref (a gathering-adjacent self scalar, sibling of gprof/tfocus/tslot),
    // for 92. Intentional Gathering PR4 adds the owner-only tracked-goal
    // full-view key ggoal (its own leaf, gathering_goal_wire.ts, not folded
    // into the gprof/tfocus/tslot/hpref cluster), for 94. The account ledger
    // (src/sim/account_ledger.ts) adds the heavy self key acct, for 95.
    // The World Quests branch adds its rotation id, expiry and progress mirrors
    // (wqday, wqexp, wqlog), the vehicle session and the world-boss liveness
    // key wba, for 100.
    // The faction standing (fac) and daily reroll (wqrr, wqrep) owner keys, for 103.
    // The weekly emissary's wkq and wkexp self keys, for 105, and the Clue
    // Scrolls active-hunt key cluh, for 106.
    // The Weekly Vault's weeklyRewards self key (PR 4052), for 107.
    // The World PvP flag readout wpvp (src/sim/pvp/world_pvp.ts) and the King of
    // the Hill readout hill (src/sim/pvp/hill.ts), at the second release/v0.44.0
    // base merge, for 109.
    // The release batch's pending Town Focus and the Spell Crit sheet cell's
    // shared crit core scb (server/self_scalar_wire.ts), at the third
    // release/v0.44.0 base merge, for 111.
    // Courier adds its small pose and separately revision-gated custody data.
    // The Mirefen world-boss branch's Shardpike self keys (lance, lrest, lguide): 119.
    // The buddy collection adds budOwn and budPend to the integration keys.
    // +1: the dungeon objectives tracker's dgrun (server/dungeon_run_wire.ts), for 122.
    // +2: the courier's courierTravelTicks and courierLegTicks leg timing (PR 4281), for 124.
    // +1: Lantern Hall's weekly contract board gcon (server/quest_snapshot_wire.ts), for 125.
    // Courier vault and other-character stores add one owner delta key.
    // +1: the portrait menu's unapplied claim tier udiff (server/self_scalar_wire.ts).
    expect(ALL_DELTA_KEYS).toHaveLength(136);
    expect(new Set(ALL_DELTA_KEYS).size).toBe(136);
    expect([...ALL_DELTA_KEYS]).toEqual([...ALL_DELTA_KEYS].sort());
  });

  it('the parked-mana field sm is an omit-when-default BASE self field, never a delta key', () => {
    // The release's druid parked-mana wire field (Phase 18 release-hygiene pin):
    // it is written straight onto the always-sent self object in selfWireJson
    // (`self.sm = wireParkedMana(...)`, omitted at rest), and the client's
    // absent-means-zero decode (src/net/online.ts) is correct ONLY while it
    // stays off the maybe() delta gate: a delta-gated key is omitted when
    // UNCHANGED, which the decoder would read as "parked mana returned to
    // zero" every tick the value held. Pinned three ways: not in the registry,
    // written before the base stringify in the emitter, and never emitted
    // through any of the three delta writers anywhere under server/.
    expect(ALL_DELTA_KEYS as readonly string[]).not.toContain('sm');
    const gameSource = readFileSync(resolve(process.cwd(), 'server/game.ts'), 'utf8');
    const assignAt = gameSource.indexOf('self.sm = wireParkedMana(');
    const baseStringifyAt = gameSource.indexOf('const json = JSON.stringify(self);');
    expect(assignAt).toBeGreaterThan(-1);
    expect(baseStringifyAt).toBeGreaterThan(assignAt);
    const serverSources = tsFilesUnder(resolve(process.cwd(), 'server'));
    for (const { full } of serverSources) {
      const raw = readFileSync(full, 'utf8');
      expect(raw, `${full} delta-gates sm`).not.toMatch(
        /\b(?:maybe|maybeSerialized|maybeRaw)\(\s*'sm'/,
      );
    }
  });

  it('sm is OMITTED at rest and present only while mana is parked (the behavior, not the placement)', () => {
    // The pin above reads source text: it proves sm is written onto the base
    // self object rather than through a delta writer, but a regression that
    // emitted sm unconditionally (0 at rest) would pass it while spending a key
    // on every self snapshot for every player of every class. This arm drives
    // the real emitter instead.
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Barkskin', 'druid');
    const player = (server as any).sim.entities.get(session.pid);

    // At rest: a caster on mana with nothing parked. Both halves of the guard
    // are unmet, so the key must not be on the wire at all.
    player.resourceType = 'mana';
    player.savedMana = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).self).not.toHaveProperty('sm');

    // Shifted (the live bar runs on rage) but nothing parked yet: still absent,
    // so the second half of the guard is load-bearing on its own.
    player.resourceType = 'rage';
    player.savedMana = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).self).not.toHaveProperty('sm');

    // Shifted with a real parked pool: present, floored by wireParkedMana.
    player.savedMana = 240.7;
    broadcast(server);
    expect(lastSnap(fc.sent).self.sm).toBe(240);

    // Back on mana with the pool restored to the live bar: absent again, so a
    // session that once carried sm does not keep a stale copy of it.
    player.resourceType = 'mana';
    player.savedMana = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).self).not.toHaveProperty('sm');
  });

  it('ALL_DELTA_KEYS equals the maybe(...) keys scraped from every server emitter (multi-line lockouts incl.)', () => {
    // Scan the whole recursive server tree: game.ts is the original emitter,
    // while Bank Storage moved the bank family into bank_wire.ts and the
    // Materials Vault family into vault_wire.ts, and farming's fplot row moved
    // whole to server/farming_commands.ts at the v0.38.0 sync monolith heal
    // (appendFarmPlotsWire). New wire surface belongs in siblings too,
    // including nested ones, and must join this registry without relying on a
    // hand-maintained emitter-file inventory.
    const serverSources = tsFilesUnder(resolve(process.cwd(), 'server'));
    expect(
      serverSources.length,
      'the delta-emitter scrape reads the whole server tree, not one level',
    ).toBeGreaterThanOrEqual(300);
    expect(serverSources.map(({ file }) => file)).toContain('vault_wire.ts');
    expect(serverSources.map(({ file }) => file)).toContain('farming_commands.ts');
    const raw = serverSources.map(({ full }) => readFileSync(full, 'utf8')).join('\n');
    // Strip comments before scraping so a commented-out call cannot keep its key
    // in the scraped set (the `(^|[^:])` guard keeps protocol `://` intact).
    const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    // tolerate whitespace/newline between `(` and the quote so the multi-line
    // maybe('lockouts', ...) call (game.ts ~2166-2169) is captured, not undercounted;
    // the optional `(?:Raw|Serialized)?` also captures the maybeRaw realm-wide
    // calls ('vcupb' and the multi-line 'dfb') AND the direct
    // maybeSerialized(...) emits: `maybe` and `maybeRaw` are both thin wrappers
    // over maybeSerialized, so a key emitted ONLY through the direct form (the
    // capability-gated 'de' and 'auras') is exactly as real on the wire, and
    // before this arm the "exact" registry was structurally blind to it.
    // `emit(...)` is the same call under the name the extracted emitter gives
    // the delta-eliding closure its caller hands it; without this arm the two
    // relocated bank keys stay invisible even with the file in the list.
    // The lookbehind keeps `emit` to that BARE parameter form: `\b` would also
    // match a member call (`this.emit('spikeReport', ...)`, `bus.emit(...)`),
    // whose key is not a delta key at all, and the obvious repair for the red
    // that would cause is to add it to ALL_DELTA_KEYS, permanently weakening the
    // registry this pin exists to police.
    const DELTA_CALL = /(?<![.\w$])(?:maybe(?:Raw|Serialized)?|emit)\(\s*['"](\w+)['"]/g;
    const re = new RegExp(DELTA_CALL.source, 'g');
    const scraped = new Set<string>();
    for (let m = re.exec(src); m !== null; m = re.exec(src)) scraped.add(m[1]);
    expect(scraped.has('lockouts')).toBe(true); // the multi-line call IS captured
    expect(scraped.has('app')).toBe(true); // the maybeRaw calls ARE captured by the widened regex
    expect(scraped.has('dfb')).toBe(true); // incl. the multi-line maybeRaw('dfb', ...) form
    // The two direct-maybeSerialized-only keys, BY NAME: each is emitted through
    // no other form (de behind the dungeon entry facing capability, auras behind
    // the stable timer wire), so only the Serialized arm of the scrape sees them
    // and dropping that arm must redden here, not silently shrink the registry.
    expect(scraped.has('de')).toBe(true);
    expect(scraped.has('auras')).toBe(true);
    expect(scraped.has('reliq')).toBe(true); // Reliquary Phase 3 sparse self blob
    // Both relocated bank keys, BY NAME: the extraction that moved them out of
    // game.ts left this scrape one short and only the count said so.
    expect(scraped.has('bank')).toBe(true);
    expect(scraped.has('bpsl')).toBe(true);
    expect(scraped.has('vault')).toBe(true);
    expect(scraped.has('cvault')).toBe(true);
    expect(scraped.has('courier')).toBe(true);
    expect(scraped.has('courierData')).toBe(true);
    expect(scraped.has('courierTravelTicks')).toBe(true);
    expect(scraped.has('courierLegTicks')).toBe(true);
    // ...and the narrowing really narrows. A member `emit` is not a delta call,
    // and asserting it on a synthetic source keeps the claim honest even while
    // neither emitter file happens to contain one.
    // THROUGH the same pattern the scrape above uses, not a copy of it: a second
    // literal here would keep passing while the real one was widened back.
    const memberEmit = new Set<string>();
    const narrowed = new RegExp(DELTA_CALL.source, 'g');
    // The bare maybeSerialized call rides along in the same sample: the direct
    // form IS captured while a member spelling of it stays out, through the one
    // shared lookbehind.
    const sample =
      "this.emit('spikeReport', x); bus.emit('tick', y); emit('bpsl', z); " +
      "maybeSerialized('de', s); cache.maybeSerialized('memberKey', s);";
    for (let m = narrowed.exec(sample); m !== null; m = narrowed.exec(sample)) {
      memberEmit.add(m[1]);
    }
    expect([...memberEmit]).toEqual(['bpsl', 'de']);
    // The base-merge union: v0.31's 56 (incl. the market-collect key mktU) plus
    // the Rift + mounts and worn-instance keys (einst, mntRtd and the rift
    // snapshot fragments) for 61, then v0.32's master-loot key mloot for 62,
    // plus the packet's slotted-tool-effects key tslot for 63, the
    // battleground's bg self key for 64, guildBank (Guild Bank Phase 2)
    // for 65, this branch's commission order board key corder
    // (issue #1298) for 66, and the character sheet's lifetime played-time
    // key ptime for 67, then the 17 static combat-rating/progression scalars
    // (ap/sp/sh/crit/dodge/blk/bval/crat/hrat/hirat/xp/lxp/rxp/prk/copper/ddiff/adiff)
    // for 84, then reliq (Reliquary Phase 3 sparse blob) for 85, the nameplate
    // border echo aborder for 85, and the authored modular look `app` for 86.
    // The Vale Cup retirement then removes sport/vcup/vcupb, for 83, and the
    // healPower seam adds the derived Healing Power scalar hpw for 84. Bank
    // Storage Phase 2 then adds bpsl, vault, and cvault, for 87. The
    // maybeSerialized arm of the scrape then surfaces the two capability-gated
    // direct emits, auras and de, for 89. Farming's own-plot key fplot (the
    // Masterwrought branch) then makes 90, and the release's off-hand bar key
    // offhandWeapon makes 91 on the merged tree. Intentional Gathering PR3's
    // hpref (emitted from the new gathering_self_wire.ts sibling, still
    // inside the recursive server-tree scrape) makes 92. Intentional
    // Gathering PR4's ggoal (emitted from the new gathering_goal_wire.ts
    // sibling, likewise inside the recursive scrape) makes 93.
    // The candidate self in-combat key cbt brings the combined inventory to 94;
    // the account ledger's acct key (server/deeds_wire.ts) makes it 95.
    // The World Quests branch adds its five self keys, for 100.
    // Plus the faction standing and daily reroll owner keys, for 103. The
    // weekly emissary's wkq and wkexp self keys make 105, and the Clue Scrolls
    // active-hunt key cluh 106.
    // The Weekly Vault's weeklyRewards self key (PR 4052) makes 107.
    // The World PvP readout wpvp and the King of the Hill readout hill make 109.
    // The release batch's pending Town Focus and Spell Crit core keys make 111.
    // The courier's keys and the Shardpike trial's lance, lrest and lguide self emits make 119.
    // The buddy collection adds budOwn and budPend.
    // The dungeon run's dgrun (the game.ts maybeSerialized emit) makes 122.
    // The courier's courierTravelTicks and courierLegTicks make 124.
    // Lantern Hall's contract board gcon (quest_snapshot_wire.ts) makes 125.
    // Courier vault and other-character stores add one owner delta key.
    // The unapplied claim tier udiff (self_scalar_wire.ts) adds one more.
    expect(scraped.size).toBe(136);
    expect([...scraped].sort()).toEqual([...ALL_DELTA_KEYS].sort());
  });

  it('scans server emitters only through the shared recursive TypeScript walker', () => {
    expectScansOnlyThroughSharedWalkers(import.meta.url, ['ts_files_under']);
  });

  it('mntOwn is encoded INSIDE the heavy self gate (its inputs sit behind it)', () => {
    // The owned-mounts walk (full inventory AND bank scan with an ITEMS
    // lookup per slot, per viewer per pass) rode outside the gate at the
    // v0.32.0 merge; a straight revert to the ungated position stays green
    // on every wire-observing sweep (an unchanged value elides either way),
    // so the placement itself is pinned two ways: the source order here, and
    // the call-elision spy below, which observes the WORK the gate exists to
    // skip rather than the bytes it cannot change.
    const raw = readFileSync(resolve(process.cwd(), 'server/game.ts'), 'utf8');
    const gateAt = raw.indexOf('if (heavyDue) {');
    const mntOwnAt = raw.indexOf("maybe('mntOwn'");
    const siblingAt = raw.indexOf('emitQuestSelfKeys(maybe');
    expect(gateAt).toBeGreaterThan(-1);
    expect(mntOwnAt).toBeGreaterThan(gateAt);
    expect(mntOwnAt).toBeLessThan(siblingAt);
  });

  it('a non-heavy pass never runs the owned-mounts walk; a heavy-dirty one does', () => {
    // The behavioral half of the placement pin above: the gate's whole point
    // is skipping the walk, so spy on the CALL. A quiet pass (not dirty,
    // same wireRev, off the staggered refresh slot) must not invoke
    // ownedMountsFor; flipping selfHeavyDirty must.
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 61, 'Rider');
    broadcast(server); // the join's own heavy pass, so the gate state settles
    const meta = server.sim.meta(session.pid);
    if (!meta) throw new Error('missing meta');
    session.selfHeavyDirty = false;
    session.lastWireRev = meta.wireRev;
    // Step off the staggered refresh slot so heavyDue is false for certain.
    while ((server.sim.tickCount + session.pid) % 40 === 0) server.sim.tick();
    const walk = vi.spyOn(server.sim, 'ownedMountsFor');
    broadcast(server);
    expect(walk).not.toHaveBeenCalled();
    session.selfHeavyDirty = true;
    broadcast(server);
    expect(walk).toHaveBeenCalledWith(session.pid);
    walk.mockRestore();
  });

  it('TERSE_TO_IWORLD pins the terse-key to IWorld-name renames in sorted membership', () => {
    // the non-obvious renames the brief calls out as where drift hides
    const required: Record<string, string> = {
      res: 'resource',
      mres: 'maxResource',
      rtype: 'resourceType',
      lxp: 'lifetimeXp',
      lhonor: 'lifetimeHonor',
      rxp: 'restedXp',
      prk: 'prestigeRank',
      drun: 'delveRun',
      dcompanion: 'companionState',
      dmarks: 'delveMarks',
      dcomp: 'companionUpgrades',
      dclears: 'delveClears',
      atitle: 'activeTitle',
      aborder: 'activeBorder',
      deeds: 'deedsEarned',
      dstats: 'deedStats',
      mntLesson: 'mountLessonActive',
      mntRace: 'mountRaceView',
      mntRtd: 'ridingTrained',
      // Two loot-roll surfaces whose terse keys look interchangeable: mloot is the
      // master-looter curate prompt, lroll the need/greed one, and swapping either
      // right-hand side would pass every other check in this test.
      lroll: 'lootRollPrompts',
      mloot: 'masterLootPrompts',
      // The farming own-plot delta: the wire key and the IWorld name share no
      // stem, so a typo on either side would decode onto nothing at all.
      fplot: 'myFarmPlots',
      courier: 'courierInfo',
      courierData: 'courierInfo',
      courierLegTicks: 'courierInfo',
      courierStores: 'courierInfo',
      courierTravelTicks: 'courierInfo',
    };
    for (const [terse, iworld] of Object.entries(required)) {
      expect(TERSE_TO_IWORLD[terse], `rename ${terse} -> ${iworld} drifted`).toBe(iworld);
    }
    // renown keeps the same name on both sides, so it must NEVER grow a rename
    // entry (one would imply a wire key the decoder does not read)
    expect('renown' in TERSE_TO_IWORLD).toBe(false);
    // reliq fans out to three IWorld members (firstFind / marks / recent), so it
    // is asserted directly and must never grow a single-target rename entry.
    expect('reliq' in TERSE_TO_IWORLD).toBe(false);
    // sorted-membership pin: adding or renaming an entry must be a deliberate,
    // reviewable change landing in alphabetical order
    expect(Object.keys(TERSE_TO_IWORLD)).toEqual([...Object.keys(TERSE_TO_IWORLD)].sort());
    // every entry is either a delta key or one of the always-present self scalars.
    // blk/bval/lxp/rxp/prk moved into ALL_DELTA_KEYS alongside the rest of the
    // static combat-rating/progression cohort, so only res/mres/rtype are left
    // always-present here.
    const SELF_SCALARS = new Set(['res', 'mres', 'rtype']);
    for (const terse of Object.keys(TERSE_TO_IWORLD)) {
      expect(
        (ALL_DELTA_KEYS as readonly string[]).includes(terse) || SELF_SCALARS.has(terse),
        `${terse} is neither a delta key nor a known self scalar`,
      ).toBe(true);
    }
  });
});

// The realm-wide dungeon-finder board (`dfb`) is viewer-independent
// (dungeonFinderBoardView takes no pid), so selfWireJson ships it via `maybeRaw`
// plus a realm-readout memo: the board is built and JSON.stringify'd at most once
// per tick and reused by every session whose per-session lastDfWireTick gate opens
// on that tick. These pins prove the memo collapses the same-tick work WITHOUT
// changing a single wire byte or any session's cadence: the shipped string equals
// what plain `maybe()` produced before, an unchanged board still delta-elides,
// and a changed board still reaches every session within its own gate interval.
describe('dfb realm-readout memo (shared board bytes, per-session cadence)', () => {
  const DF_WIRE_INTERVAL_TICKS = 10; // DF_WIRE_HZ = 2 at DT = 1/20

  function boardServer(): {
    server: GameServer;
    fcA: FakeClient;
    fcB: FakeClient;
    sa: ClientSession;
    sb: ClientSession;
  } {
    const server = new GameServer();
    const fcA = fakeWs();
    const fcB = fakeWs();
    const sa = joinServer(server, fcA, 61, 'BoardOne');
    const sb = joinServer(server, fcB, 62, 'BoardTwo');
    // A real premade listing so the shared board is non-empty and its bytes are
    // meaningful (hollow_crypt_normal accepts a solo level-8 leader).
    server.sim.setPlayerLevel(8, sa.pid);
    server.sim.dungeonFinderListingCreate('hollow_crypt_normal', ['first_run'], sa.pid);
    return { server, fcA, fcB, sa, sb };
  }

  it('builds and stringifies the shared board once for two sessions gating on the same tick', () => {
    const { server, fcA, fcB } = boardServer();
    const memo = (server as any).dfBoardReadout;
    expect(memo.objectBuilds).toBe(0);
    expect(memo.stringifies).toBe(0);
    // Both sessions join with lastDfWireTick a full interval back, so the first
    // broadcast pass is due for both at the same sim tick: one build, one
    // stringify, shared. A per-session build/stringify would count 2 here.
    broadcast(server);
    expect(memo.objectBuilds).toBe(1);
    expect(memo.stringifies).toBe(1);
    const a = lastSnap(fcA.sent).self.dfb;
    const b = lastSnap(fcB.sent).self.dfb;
    expect(a).toHaveLength(1); // the listing is on the board both viewers received
    expect(JSON.stringify(a)).toBe(JSON.stringify(b)); // identical shared payload
    expect(JSON.stringify(a)).toBe(memo.json); // and it is exactly the memoized string
  });

  it('ships byte-for-byte what plain maybe() shipped: the memo string equals a direct stringify', () => {
    // A raw-capturing socket so the wire assertion reads the UNPARSED payload: a
    // JSON.parse/re-stringify round trip could mask a non-canonical formatting
    // difference in the raw bytes; the substring check below cannot.
    const raw: string[] = [];
    const server = new GameServer();
    const fcRaw = {
      sent: [] as any[],
      ws: { readyState: 1, send: (p: string) => raw.push(p) },
    };
    const sa = joinServer(server, fcRaw as any, 61, 'BoardOne');
    server.sim.setPlayerLevel(8, sa.pid);
    server.sim.dungeonFinderListingCreate('hollow_crypt_normal', ['first_run'], sa.pid);
    broadcast(server);
    const memo = (server as any).dfBoardReadout;
    // Same tick, so the finder's own boardRev/tickBucket cache is untouched: the
    // memoized string must equal the JSON.stringify(value ?? null) plain maybe()
    // would have produced. The view returns a bare array, never null/undefined
    // (buildBoard always returns a listing array), so `?? null` is inert and the
    // direct stringify IS the plain-maybe oracle.
    expect(memo.json).toBe(JSON.stringify(server.sim.dungeonFinderBoardView()));
    expect(JSON.parse(memo.json)).toHaveLength(1); // real payload, not an empty fixture
    // The raw snap frame embeds the memoized string verbatim (maybeRaw splices
    // `,"dfb":<serialized>` into the self JSON with no re-stringify).
    expect(raw.some((p) => p.includes('"t":"snap"') && p.includes(`"dfb":${memo.json}`))).toBe(
      true,
    );
  });

  it('keeps delta-elision on an unchanged board and still ships a changed board to every session', () => {
    const { server, fcA, fcB, sb } = boardServer();
    broadcast(server); // both sessions receive the initial one-listing board
    const idleA = fcA.sent.length;
    const idleB = fcB.sent.length;
    // Two full DF wire intervals with no board change: each session's gate opens
    // (due), the memo re-keys on the new ticks, but the serialized bytes are
    // unchanged, so maybeRaw elides the key for every session in the window.
    // The window deliberately crosses tick 20, where the finder's tickBucket
    // cache rebuilds the same content: same bytes, still elided.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < DF_WIRE_INTERVAL_TICKS; i++) server.sim.tick();
      broadcast(server);
    }
    const dfbSnaps = (sent: any[], from: number): any[] =>
      sent.slice(from).filter((m) => m.t === 'snap' && m.self && 'dfb' in m.self);
    expect(dfbSnaps(fcA.sent, idleA)).toHaveLength(0);
    expect(dfbSnaps(fcB.sent, idleB)).toHaveLength(0);
    // A real board change (a second listing) still reaches both sessions on
    // their next due pass: the memo re-keys on the pass tick and re-stringifies
    // the grown board. A memo that never invalidated (a constant tick key)
    // would keep serving the stale one-listing string and red the length pin.
    server.sim.setPlayerLevel(8, sb.pid);
    server.sim.dungeonFinderListingCreate('hollow_crypt_normal', [], sb.pid);
    const changedA = fcA.sent.length;
    const changedB = fcB.sent.length;
    for (let i = 0; i < DF_WIRE_INTERVAL_TICKS; i++) server.sim.tick();
    broadcast(server);
    const grownA = dfbSnaps(fcA.sent, changedA);
    const grownB = dfbSnaps(fcB.sent, changedB);
    expect(grownA).toHaveLength(1);
    expect(grownB).toHaveLength(1);
    expect(grownA[0].self.dfb).toHaveLength(2);
    expect(JSON.stringify(grownA[0].self.dfb)).toBe(JSON.stringify(grownB[0].self.dfb));
  });

  it('keeps the cadence gate per-session: staggered sessions receive a change at their OWN ticks', () => {
    // The dfb gate is per-session state (session.lastDfWireTick), NOT a
    // realm-global dueness tracker: two sessions with offset gates
    // receive a board change at DIFFERENT broadcast passes, each at its own
    // next due tick. A realm-global gate would deliver the change to both
    // sessions in the SAME pass and red the not-yet-delivered assertion below.
    const server = new GameServer();
    const fcA = fakeWs();
    const sa = joinServer(server, fcA, 63, 'StagOne');
    server.sim.setPlayerLevel(8, sa.pid);
    server.sim.dungeonFinderListingCreate('hollow_crypt_normal', ['first_run'], sa.pid);
    broadcast(server); // tick 0: A ships the one-listing board; A's gate anchors at 0
    // five ticks later a SECOND session joins: its fresh-join pass anchors its
    // gate at tick 5, so the two sessions stay offset by 5 ticks forever
    for (let i = 0; i < 5; i++) server.sim.tick();
    const fcB = fakeWs();
    const sb = joinServer(server, fcB, 64, 'StagTwo');
    broadcast(server); // tick 5: B (fresh) ships the board; A is mid-interval, elided
    expect(lastSnap(fcB.sent).self.dfb).toHaveLength(1);
    // the board changes while BOTH gates are closed
    server.sim.setPlayerLevel(8, sb.pid);
    server.sim.dungeonFinderListingCreate('hollow_crypt_normal', [], sb.pid);
    const dfbSnaps = (sent: any[], from: number): any[] =>
      sent.slice(from).filter((m) => m.t === 'snap' && m.self && 'dfb' in m.self);
    const aFrom = fcA.sent.length;
    const bFrom = fcB.sent.length;
    for (let i = 0; i < 5; i++) server.sim.tick();
    broadcast(server); // tick 10: A's gate opens (10 - 0), B's does not (10 - 5)
    expect(dfbSnaps(fcA.sent, aFrom)).toHaveLength(1);
    expect(dfbSnaps(fcA.sent, aFrom)[0].self.dfb).toHaveLength(2);
    expect(dfbSnaps(fcB.sent, bFrom)).toHaveLength(0); // B must NOT see it yet
    for (let i = 0; i < 5; i++) server.sim.tick();
    broadcast(server); // tick 15: B's own gate opens (15 - 5)
    const bGrown = dfbSnaps(fcB.sent, bFrom);
    expect(bGrown).toHaveLength(1);
    expect(bGrown[0].self.dfb).toHaveLength(2);
  });
});

// Buff/debuff hover tooltips read an aura's magnitude (src/ui/aura_effect.ts: flat stat amount,
// slow/haste multiplier, dot/hot per-tick, absorb remaining, imbue range, ...), so the wire must
// carry it or the tooltip reads 0 online (the reported "Increases attack power by 0" bug). The
// serializer now sends `value` whenever it is nonzero (raw, so a negative stat-sap's sign and its
// isAuraDebuff classification survive), plus value2/value3 (imbue), tickInterval (dot/hot), and a
// non-physical school. The client decode reads `a.value ?? 0` and `a.school ?? 'physical'`, so a
// value-0 aura or an old server still decodes to the defaults (backward compatible). This drives a
// real Sim aura through the real serializer (wireEntity) and the real client decode
// (ClientWorld.applySnapshot).
describe('aura magnitude over the wire (buff/debuff tooltip parity)', () => {
  function roundTrip(aura: Aura): {
    wire: Record<string, unknown>;
    mirror: Aura;
  } {
    const sim = new Sim({
      seed: 1,
      playerClass: 'warrior',
      noPlayer: true,
      world: WIRE_TEST_WORLD,
    });
    const pid = sim.addPlayer('warrior', 'Sapped');
    const e = sim.entities.get(pid)!;
    e.auras.push(aura);
    const wire = wireEntity(e);
    // A different pid than the wired entity, so the player is decoded as a regular entity.
    const client = bareClient(999);
    // Serialize through JSON exactly as production does (wireCacheFor -> JSON.stringify), so
    // the round trip also catches any JSON-normalization divergence (e.g. -0 -> 0), not just
    // the in-memory wire shape.
    const snap = JSON.parse(JSON.stringify({ t: 'snap', ents: [wire] }));
    (client as any).applySnapshot(snap);
    const mirrorEntity = client.entities.get(pid);
    if (!mirrorEntity) throw new Error('mirrored entity missing');
    const mirror = mirrorEntity.auras.find((a) => a.id === aura.id);
    if (!mirror) throw new Error(`mirrored ${aura.id} aura missing`);
    return { wire, mirror };
  }

  // Pull the wired aura record by id (the entity carries only the pushed aura here).
  function wireAura(wire: Record<string, unknown>, id: string): Record<string, unknown> {
    return (wire.auras as Array<Record<string, unknown>>).find((a) => a.id === id)!;
  }

  function sapInt(value: number): Aura {
    return {
      id: 'enfeeble',
      name: 'Enfeeble',
      kind: 'buff_int',
      remaining: 8,
      duration: 8,
      value,
      sourceId: 0,
      school: 'physical',
    };
  }

  it('sends a NEGATIVE buff_* value so the sap classifies as a debuff in BOTH worlds', () => {
    const simSap = sapInt(-30);
    const { wire, mirror } = roundTrip(simSap);
    // the serializer carried the negative value...
    expect(wireAura(wire, 'enfeeble').value).toBe(-30);
    // ...and the client decoded it (not the old hardcoded 0).
    expect(mirror.value).toBe(-30);
    // so isAuraDebuff agrees across the wire: a debuff offline AND online.
    expect(isAuraDebuff(simSap)).toBe(true);
    expect(isAuraDebuff(mirror)).toBe(true);
  });

  it('sends a POSITIVE buff value so its tooltip shows the real magnitude, still a buff in both worlds', () => {
    const buff: Aura = {
      ...sapInt(40),
      id: 'arcane_intellect',
      name: 'Aether Insight',
    };
    const { wire, mirror } = roundTrip(buff);
    expect(wireAura(wire, 'arcane_intellect').value).toBe(40); // rides the wire now (was omitted)
    expect(mirror.value).toBe(40); // client mirrors the real magnitude (not the old hardcoded 0)
    expect(isAuraDebuff(buff)).toBe(false); // positive value -> still a buff, online and off
    expect(isAuraDebuff(mirror)).toBe(false);
  });

  it('WIRES the Aura.flask marker, sparsely, so the online glyph matches offline', () => {
    // REVERSED at Phase 18 (item flask-buff-glyph-wire-marker). The phase 14
    // answer was that this marker stays off the wire, which meant an online
    // client could not tell a flask buff from the same-family elixir buff (they
    // share an aura ID by design) and painted the same glyph for both. It now
    // rides as the presence-only `fl`, the `und` shape exactly: sparse, so an
    // ordinary aura is byte-unchanged, and read only to choose art.
    const flaskBuff: Aura = {
      id: 'elixir_buff_sta',
      name: 'Ironhusk Fortitude',
      kind: 'buff_sta',
      remaining: 1200,
      duration: 1200,
      value: 15,
      sourceId: 0,
      school: 'nature',
      flask: true,
    };
    const { wire, mirror } = roundTrip(flaskBuff);
    const wired = wireAura(wire, 'elixir_buff_sta');
    expect(wired.fl, 'the marker rides as presence-only 1').toBe(1);
    // The rest of the aura still rides, so the marker is an addition rather
    // than a re-shaping of the record.
    expect(wired.value).toBe(15);
    expect(wired.school).toBe('nature');
    expect(mirror.value).toBe(15);
    expect((mirror as { flask?: boolean }).flask, 'and reaches the mirror').toBe(true);
  });

  it('leaves an ORDINARY aura byte-unchanged: no fl key at all', () => {
    // The sparse half of the contract above. A marker sent falsy on every aura
    // in the game would be a real per-snapshot cost for a rare buff.
    const plainBuff: Aura = {
      id: 'elixir_buff_sta',
      name: 'Ironhusk Fortitude',
      kind: 'buff_sta',
      remaining: 1200,
      duration: 1200,
      value: 15,
      sourceId: 0,
      school: 'nature',
    };
    const { wire, mirror } = roundTrip(plainBuff);
    const wired = wireAura(wire, 'elixir_buff_sta');
    expect('fl' in wired, 'no marker for a non-flask aura').toBe(false);
    expect((mirror as { flask?: boolean }).flask).toBeUndefined();
  });

  it('sends a POSITIVE absorb value so the shield overlay and tooltip work online too', () => {
    const shield: Aura = {
      id: 'power_word_shield',
      name: 'Psalm of Warding',
      kind: 'absorb',
      remaining: 12,
      duration: 12,
      value: 250,
      sourceId: 0,
      school: 'holy',
    };
    const { wire, mirror } = roundTrip(shield);
    expect(wireAura(wire, 'power_word_shield').value).toBe(250);
    expect(wireAura(wire, 'power_word_shield').school).toBe('holy'); // non-physical school rides
    expect(mirror.value).toBe(250); // client mirrors the remaining absorb...
    expect(mirror.school).toBe('holy');
    // ...so the unit-frame shield overlay now derives online exactly as offline.
    expect(absorbTotal([mirror])).toBe(250);
  });

  it('classifies a non-buff_ aura (fear) as a debuff by KIND, not value, across the wire', () => {
    // An incapacitate (fear) stores a random facing angle in value; it now rides the wire like
    // any nonzero value, but the incapacitate tooltip reads NO number, so the inert angle is
    // harmless. Classification stays KIND-based (DEBUFF_AURA_KINDS), identical in both worlds.
    const fear: Aura = {
      id: 'fear',
      name: 'Harrow',
      kind: 'incapacitate',
      remaining: 4,
      duration: 4,
      value: -1.5,
      sourceId: 0,
      school: 'shadow',
    };
    const { wire, mirror } = roundTrip(fear);
    expect(wireAura(wire, 'fear').value).toBe(-1.5); // nonzero value rides raw (sign preserved)
    expect(mirror.value).toBe(-1.5);
    expect(auraEffectDescriptor(fear)?.nums).toBeUndefined(); // incapacitate shows no number
    expect(isAuraDebuff(fear)).toBe(true); // debuff via kind, in both worlds
    expect(isAuraDebuff(mirror)).toBe(true);
  });

  it("round-trips Harrier's Guise so its tooltip shows the real attack power, not 0 (the bug)", () => {
    // The reported bug: online, Harrier's Guise read "Increases attack power by 0" because the
    // positive buff_ap magnitude never rode the wire. It now does, so offline == online.
    const hawk: Aura = {
      id: 'aspect_of_the_hawk',
      name: "Harrier's Guise",
      kind: 'buff_ap',
      remaining: 1800,
      duration: 1800,
      value: 20,
      sourceId: 0,
      school: 'physical',
    };
    const { wire, mirror } = roundTrip(hawk);
    expect(wireAura(wire, 'aspect_of_the_hawk').value).toBe(20);
    expect(mirror.value).toBe(20);
    // end to end: the mirrored aura drives the tooltip descriptor to the real number.
    const desc = auraEffectDescriptor(mirror);
    expect(desc?.key).toBe('hudChrome.auraEffect.increase.ap');
    expect(desc?.nums?.value).toBe(20); // "Increases attack power by 20", never 0
  });

  it('round-trips a dot magnitude, tick cadence, and non-physical school for its tooltip', () => {
    const dot: Aura = {
      id: 'corruption',
      name: 'Blackrot',
      kind: 'dot',
      remaining: 12,
      duration: 12,
      value: 15,
      tickInterval: 3,
      sourceId: 0,
      school: 'shadow',
    };
    const { wire, mirror } = roundTrip(dot);
    expect(wireAura(wire, 'corruption').value).toBe(15);
    expect(wireAura(wire, 'corruption').tickInterval).toBe(3);
    expect(wireAura(wire, 'corruption').school).toBe('shadow');
    expect(mirror.value).toBe(15);
    expect(mirror.tickInterval).toBe(3);
    expect(mirror.school).toBe('shadow');
    const desc = auraEffectDescriptor(mirror);
    expect(desc?.key).toBe('hudChrome.auraEffect.dot');
    expect(desc?.nums?.value).toBe(15);
    expect(desc?.nums?.interval).toBe(3);
    expect(desc?.school).toBe('shadow');
  });

  it('round-trips unbreakable control so the client never offers cancellation', () => {
    const scriptedStasis: Aura = {
      id: 'scripted_stasis',
      name: 'Scripted Stasis',
      kind: 'stasis',
      remaining: 10,
      duration: 10,
      value: 0,
      sourceId: 0,
      school: 'arcane',
      unbreakableControl: true,
    };

    const { wire, mirror } = roundTrip(scriptedStasis);
    expect(wireAura(wire, 'scripted_stasis').ub).toBe(1);
    expect(mirror.unbreakableControl).toBe(true);
  });

  it('round-trips the break-threshold armed marker so the dread band renders online', () => {
    // The v0.34.0 merge audit: the release added the presence-only bt emit
    // (server/game.ts WireAura) for the Lingering Dread victim band, but no
    // client decode existed, so the band (ability_vfx/painter.ts, gated on
    // breakThreshold !== undefined) could never render for online mirrors.
    // Presence-only both ways: the value never crosses the wire.
    const talentedFear: Aura = {
      id: 'fear_incap',
      name: 'Fear',
      kind: 'stasis',
      remaining: 8,
      duration: 8,
      value: 0,
      sourceId: 0,
      school: 'shadow',
      breakThreshold: 120,
    };
    const { wire, mirror } = roundTrip(talentedFear);
    expect(wireAura(wire, 'fear_incap').bt).toBe(1);
    expect('breakThreshold' in wireAura(wire, 'fear_incap')).toBe(false); // presence-only: no value leak
    expect(mirror.breakThreshold).not.toBeUndefined();

    // And the negative arm: an untalented fear (no threshold) stays unmarked
    // and mirrors to undefined, so the band gate stays closed.
    const plainFear: Aura = { ...talentedFear, breakThreshold: undefined };
    const plain = roundTrip(plainFear);
    expect('bt' in wireAura(plain.wire, 'fear_incap')).toBe(false);
    expect(plain.mirror.breakThreshold).toBeUndefined();
  });

  it('clears the armed marker through the in-place decode arm when bt drops', () => {
    // The 20 Hz path: a persisting aura re-uses its mirrored record through
    // the sameAuraShape fast path (aura identity unchanged between
    // snapshots), which is the ONE arm where `= undefined` carries clearing
    // semantics: a fear_incap slot re-armed by an untalented fear must lose
    // the band, not wear a stale one. roundTrip cannot reach this arm (it
    // builds a fresh client per call), so this drives two snapshots into
    // one client by hand.
    const sim = new Sim({
      seed: 1,
      playerClass: 'warrior',
      noPlayer: true,
      world: WIRE_TEST_WORLD,
    });
    const pid = sim.addPlayer('warrior', 'Dreaded');
    const e = sim.entities.get(pid)!;
    e.auras.push({
      id: 'fear_incap',
      name: 'Fear',
      kind: 'stasis',
      remaining: 8,
      duration: 8,
      value: 0,
      sourceId: 0,
      school: 'shadow',
      breakThreshold: 120,
    });
    const client = bareClient(999);
    (client as any).applySnapshot(JSON.parse(JSON.stringify({ t: 'snap', ents: [wireEntity(e)] })));
    const armedEntity = client.entities.get(pid);
    if (!armedEntity) throw new Error('armed entity missing');
    const armed = armedEntity.auras.find((a) => a.id === 'fear_incap');
    if (!armed) throw new Error('armed fear aura missing');
    expect(armed.breakThreshold).not.toBeUndefined();

    // Same aura identity, threshold gone: the in-place arm must CLEAR it.
    e.auras[e.auras.length - 1].breakThreshold = undefined;
    (client as any).applySnapshot(JSON.parse(JSON.stringify({ t: 'snap', ents: [wireEntity(e)] })));
    const mirroredEntity = client.entities.get(pid);
    if (!mirroredEntity) throw new Error('mirrored entity missing');
    const mirrored = mirroredEntity.auras.find((a) => a.id === 'fear_incap');
    if (!mirrored) throw new Error('mirrored fear aura missing');
    // The fast path updates the SAME record object; assert both the clear
    // and the reuse, so this pin cannot silently slide onto the fresh-array
    // arm if the shape check ever changes.
    expect(mirrored).toBe(armed);
    expect(mirrored.breakThreshold).toBeUndefined();
  });

  it('round-trips the imbue judgement range (value2/value3), value omitted when 0', () => {
    const imbue: Aura = {
      id: 'holy_might',
      name: 'Holy Might',
      kind: 'imbue',
      remaining: 300,
      duration: 300,
      value: 0,
      value2: 8,
      value3: 12,
      sourceId: 0,
      school: 'holy',
    };
    const { wire, mirror } = roundTrip(imbue);
    expect('value' in wireAura(wire, 'holy_might')).toBe(false);
    expect(wireAura(wire, 'holy_might').value2).toBe(8);
    expect(wireAura(wire, 'holy_might').value3).toBe(12);
    expect(mirror.value2).toBe(8);
    expect(mirror.value3).toBe(12);
    const desc = auraEffectDescriptor(mirror);
    expect(desc?.key).toBe('hudChrome.auraEffect.imbue');
  });

  it('tolerates an old-server wire aura with no value (backward compatible -> 0)', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      ents: [
        {
          id: 2,
          k: 'mob',
          tid: 'wolf',
          nm: 'Wolf',
          lv: 3,
          x: 0,
          y: 0,
          z: 0,
          f: 0,
          hp: 40,
          mhp: 40,
          auras: [
            {
              id: 'enfeeble',
              name: 'Enfeeble',
              kind: 'buff_int',
              rem: 8,
              dur: 8,
            },
          ],
        },
      ],
    });
    const mirrorEntity = client.entities.get(2);
    if (!mirrorEntity) throw new Error('mirrored entity missing');
    const mirror = mirrorEntity.auras.find((a) => a.kind === 'buff_int');
    if (!mirror) throw new Error('mirrored buff_int aura missing');
    expect(mirror.value).toBe(0);
  });
});

describe('aura decode reuses records across snapshots (allocation fast path)', () => {
  function wolfWire(sim: Sim, mobId: number): Record<string, unknown> {
    return JSON.parse(JSON.stringify(wireEntity(sim.entities.get(mobId)!)));
  }

  function makeMobWithAura(): { sim: Sim; mobId: number } {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Poker');
    const mob = [...sim.entities.values()].find((e) => e.kind === 'mob')!;
    void pid;
    mob.auras.push({
      id: 'corruption',
      name: 'Blackrot',
      kind: 'dot',
      remaining: 12,
      duration: 12,
      value: 15,
      tickInterval: 3,
      sourceId: 0,
      school: 'shadow',
    });
    return { sim, mobId: mob.id };
  }

  it('keeps the same array and record objects while only fields change', () => {
    const { sim, mobId } = makeMobWithAura();
    const client = bareClient(999);
    (client as any).applySnapshot({ t: 'snap', ents: [wolfWire(sim, mobId)] });
    const firstArr = client.entities.get(mobId)!.auras;
    const firstRec = firstArr[0];
    expect(firstRec.remaining).toBe(12);

    // same aura set, only the remaining ticked down: the mirror must update the
    // SAME objects in place (no per-snapshot churn) with the new field values
    sim.entities.get(mobId)!.auras[0].remaining = 7.5;
    (client as any).applySnapshot({ t: 'snap', ents: [wolfWire(sim, mobId)] });
    const secondArr = client.entities.get(mobId)!.auras;
    expect(secondArr).toBe(firstArr);
    expect(secondArr[0]).toBe(firstRec);
    expect(firstRec.remaining).toBe(7.5);
    expect(firstRec.value).toBe(15);
    expect(firstRec.school).toBe('shadow');
  });

  it('rebuilds the list when the aura composition changes', () => {
    const { sim, mobId } = makeMobWithAura();
    const client = bareClient(999);
    (client as any).applySnapshot({ t: 'snap', ents: [wolfWire(sim, mobId)] });
    const firstArr = client.entities.get(mobId)!.auras;

    sim.entities.get(mobId)!.auras.push({
      id: 'venom_bite',
      name: 'Venom Bite',
      kind: 'dot',
      remaining: 6,
      duration: 6,
      value: 4,
      tickInterval: 2,
      sourceId: 0,
      school: 'nature',
    });
    (client as any).applySnapshot({ t: 'snap', ents: [wolfWire(sim, mobId)] });
    const secondArr = client.entities.get(mobId)!.auras;
    expect(secondArr).not.toBe(firstArr); // composition changed: fresh build
    expect(secondArr.map((a) => a.id)).toEqual(['corruption', 'venom_bite']);
    expect(secondArr[1].value).toBe(4);

    // and dropping back to one aura rebuilds again (length mismatch path)
    sim.entities.get(mobId)!.auras.pop();
    (client as any).applySnapshot({ t: 'snap', ents: [wolfWire(sim, mobId)] });
    expect(client.entities.get(mobId)!.auras.map((a) => a.id)).toEqual(['corruption']);
  });
});

describe('aura decode fast-path guards (composition edge cases)', () => {
  function client2(sim: Sim, mobId: number) {
    const client = bareClient(999);
    const apply = () =>
      (client as any).applySnapshot({
        t: 'snap',
        ents: [JSON.parse(JSON.stringify(wireEntity(sim.entities.get(mobId)!)))],
      });
    return { client, apply };
  }

  function makeMobWithTwoAuras(): { sim: Sim; mobId: number } {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    sim.addPlayer('warrior', 'Poker');
    const mob = [...sim.entities.values()].find((e) => e.kind === 'mob')!;
    mob.auras.push(
      {
        id: 'corruption',
        name: 'Blackrot',
        kind: 'dot',
        remaining: 12,
        duration: 12,
        value: 15,
        sourceId: 0,
        school: 'shadow',
      },
      {
        id: 'weakness',
        name: 'Weakness',
        kind: 'buff_ap',
        remaining: 9,
        duration: 9,
        value: -5,
        sourceId: 0,
        school: 'physical',
      },
    );
    return { sim, mobId: mob.id };
  }

  it('a same-length REORDER rebuilds instead of smearing fields across records', () => {
    const { sim, mobId } = makeMobWithTwoAuras();
    const { client, apply } = client2(sim, mobId);
    apply();
    const mob = sim.entities.get(mobId)!;
    // swap the two auras: same ids, same length, different order
    mob.auras.reverse();
    apply();
    const mirrored = client.entities.get(mobId)!.auras;
    expect(mirrored.map((a) => a.id)).toEqual(['weakness', 'corruption']);
    // each record carries ITS aura's fields, not the other slot's
    expect(mirrored[0].value).toBe(-5);
    expect(mirrored[1].value).toBe(15);
    expect(mirrored[1].school).toBe('shadow');
  });

  it('the in-place path clears optional sub-fields the wire stops sending', () => {
    const { sim, mobId } = makeMobWithTwoAuras();
    const mob = sim.entities.get(mobId)!;
    mob.auras[0].stacks = 3;
    mob.auras[0].value2 = 8;
    const { client, apply } = client2(sim, mobId);
    apply();
    const rec = client.entities.get(mobId)!.auras[0];
    expect(rec.stacks).toBe(3);
    expect(rec.value2).toBe(8);
    // same aura set (fast path), but the optionals dropped off the wire
    mob.auras[0].stacks = undefined;
    mob.auras[0].value2 = undefined;
    apply();
    expect(client.entities.get(mobId)!.auras[0]).toBe(rec); // fast path taken
    expect(rec.stacks).toBeUndefined(); // not a stale 3
    expect(rec.value2).toBeUndefined(); // not a stale 8
  });
});

describe('entity-anchored world event scoping', () => {
  it('delivers duel victories across the local zone but not into another zone', () => {
    const server = new GameServer();
    const winnerSocket = fakeWs();
    const sameSocket = fakeWs();
    const otherSocket = fakeWs();
    const spectatorSocket = fakeWs();
    const winner = joinServer(server, winnerSocket, 1, 'Winner');
    const same = joinServer(server, sameSocket, 2, 'Samezone');
    const other = joinServer(server, otherSocket, 3, 'Otherzone');
    const spectator = joinServer(server, spectatorSocket, 4, 'Spectator');
    server.sim.entities.get(winner.pid)!.pos.z = 175;
    server.sim.entities.get(same.pid)!.pos.z = -175; // far beyond EVENT_RADIUS
    server.sim.entities.get(other.pid)!.pos.z = 185; // near, but over the zone edge
    server.sim.entities.get(spectator.pid)!.pos.z = 185;
    spectator.spectating = {
      characterId: winner.characterId,
      name: 'Winner',
    };
    winnerSocket.sent.length = 0;
    sameSocket.sent.length = 0;
    otherSocket.sent.length = 0;
    spectatorSocket.sent.length = 0;

    (server as any).routeEvents([
      {
        type: 'duelEnd',
        winnerName: 'Winner',
        loserName: 'Loser',
        winnerPid: winner.pid,
        loserPid: -1,
        zoneId: 'eastbrook_vale',
      },
    ]);
    const victories = (socket: ReturnType<typeof fakeWs>) =>
      socket.sent
        .flatMap((msg) => (msg.t === 'events' ? msg.list : []))
        .filter((ev: { type: string }) => ev.type === 'duelEnd');
    expect(victories(winnerSocket)).toHaveLength(1);
    expect(victories(sameSocket)).toHaveLength(1);
    expect(victories(otherSocket)).toHaveLength(0);
    expect(victories(spectatorSocket)).toHaveLength(1);
  });

  it('keeps an instanced duel victory with its participants', () => {
    const server = new GameServer();
    const winnerSocket = fakeWs();
    const loserSocket = fakeWs();
    const bystanderSocket = fakeWs();
    const winner = joinServer(server, winnerSocket, 1, 'Winner');
    const loser = joinServer(server, loserSocket, 2, 'Loser');
    const bystander = joinServer(server, bystanderSocket, 3, 'Bystander');
    for (const pid of [winner.pid, loser.pid, bystander.pid]) {
      server.sim.entities.get(pid)!.pos.x = 100_900;
    }
    winnerSocket.sent.length = 0;
    loserSocket.sent.length = 0;
    bystanderSocket.sent.length = 0;

    (server as any).routeEvents([
      {
        type: 'duelEnd',
        winnerName: 'Winner',
        loserName: 'Loser',
        winnerPid: winner.pid,
        loserPid: loser.pid,
        zoneId: null,
      },
    ]);
    const gotVictory = (socket: ReturnType<typeof fakeWs>) =>
      socket.sent.some(
        (msg) =>
          msg.t === 'events' && msg.list.some((ev: { type: string }) => ev.type === 'duelEnd'),
      );
    expect(gotVictory(winnerSocket)).toBe(true);
    expect(gotVictory(loserSocket)).toBe(true);
    expect(gotVictory(bystanderSocket)).toBe(false);
  });

  it('delivers delveRitePulse to sessions near its entityId anchor and not to far ones', () => {
    // The rite pulse is a world event with no pid; eventAnchor must resolve its
    // entityId to the shrine position and interest-scope delivery (EVENT_RADIUS).
    // Pre-fix the field was shrineId, which eventAnchor did not recognize, so
    // the pulse broadcast realm-wide and closed rite popups in unrelated runs.
    const server = new GameServer();
    const near = fakeWs();
    const far = fakeWs();
    const sNear = joinServer(server, near, 1, 'Nearena');
    const sFar = joinServer(server, far, 2, 'Faraway');
    const nearEnt = server.sim.entities.get(sNear.pid)!;
    const farEnt = server.sim.entities.get(sFar.pid)!;
    farEnt.pos.x = nearEnt.pos.x + 500;
    farEnt.pos.z = nearEnt.pos.z + 500;
    near.sent.length = 0;
    far.sent.length = 0;
    // Anchor on the near player's own entity: eventAnchor only reads a live
    // entity's position, so any resolvable id pins the scoping semantics.
    (server as any).routeEvents([
      {
        type: 'delveRitePulse',
        entityId: nearEnt.id,
        shrineKind: 'rite_shrine_bell',
      },
    ]);
    const pulses = (fc: ReturnType<typeof fakeWs>) =>
      fc.sent
        .flatMap((msg) => (msg.t === 'events' ? msg.list : []))
        .filter((ev: { type: string }) => ev.type === 'delveRitePulse');
    expect(pulses(near)).toHaveLength(1);
    expect(pulses(far)).toHaveLength(0);
  });
});

describe('server tick rate on the snap head', () => {
  it('omits tickHz while the meter warms up, then reports the measured rate', () => {
    const server = new GameServer();
    const fc = fakeWs();
    joinServer(server, fc, 1, 'Ticky');
    broadcast(server);
    // fresh server: nothing measured yet, so the head omits the field entirely
    // and the ops profile reports null rather than a fake number
    expect(lastSnap(fc.sent).tickHz).toBeUndefined();
    expect(server.perfProfile().tickHz).toBeNull();
    // Drive the meter the way start() does (one record per callback against
    // wall ms); the loop timer itself cannot run under vitest without flaking.
    const internals = server as any;
    internals.tickRateMeter.record(0, 1);
    for (let t = 50; t <= 3000; t += 50) internals.tickRateMeter.record(t, 1);
    internals.tickHz = internals.tickRateMeter.rate(3000);
    fc.sent.length = 0;
    broadcast(server);
    const snap = lastSnap(fc.sent);
    // parsed by JSON.parse in fakeWs, so this also proves the head stays valid JSON
    expect(snap.tickHz).toBeCloseTo(20, 1);
    expect(snap.tick).toBeTypeOf('number');
    // the same reading rides the ops /api/perf payload (both dispatch arms
    // share perfProfile), rounded for the wire
    expect(server.perfProfile().tickHz).toBeCloseTo(20, 1);
  });

  it('throttles tickHz on the head, re-emitting once the interval elapses', () => {
    const server = new GameServer();
    const fc = fakeWs();
    joinServer(server, fc, 1, 'Ticky');
    const internals = server as any;
    internals.tickRateMeter.record(0, 1);
    for (let t = 50; t <= 3000; t += 50) internals.tickRateMeter.record(t, 1);
    internals.tickHz = internals.tickRateMeter.rate(3000);
    // first head after warm-up carries the value
    broadcast(server);
    expect(lastSnap(fc.sent).tickHz).toBeCloseTo(20, 1);
    // a second head within the throttle window (no sim.time advance) omits it,
    // so the slow-moving scalar does not ride every 20 Hz snapshot. The client
    // holds its last reading across that gap (see the mirror test below).
    fc.sent.length = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).tickHz).toBeUndefined();
    // once sim.time advances past the interval, the next head carries it again
    for (let i = 0; i < 20; i++) server.sim.tick(); // ~1s of sim time
    fc.sent.length = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).tickHz).toBeCloseTo(20, 1);
  });
});

describe('client mirror of the server tick rate', () => {
  it('mirrors tickHz from the snap head and keeps the last value when omitted', () => {
    const client = bareClient(1);
    expect(client.serverTickHz).toBeNull();
    (client as any).applySnapshot({ t: 'snap', tickHz: 19.6, ents: [] });
    expect(client.serverTickHz).toBe(19.6);
    // a warm-up-era head omits the field: the mirror holds the last reading
    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.serverTickHz).toBe(19.6);
  });

  it('rejects junk tickHz values instead of poisoning the mirror', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({ t: 'snap', tickHz: 20, ents: [] });
    // Infinity is the one value only Number.isFinite rejects (typeof passes, > 0 passes)
    for (const junk of ['20', Number.NaN, Number.POSITIVE_INFINITY, -1, 0, null]) {
      (client as any).applySnapshot({ t: 'snap', tickHz: junk, ents: [] });
    }
    expect(client.serverTickHz).toBe(20);
  });
});

describe('Ring of Frost snapshot parity', () => {
  it('mirrors authoritative active rings and clears zones missing from the next snapshot', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      rings: [{ id: '1:20', x: 3, z: 5, r: 6, i: 4.5, dur: 10, rem: 7.25 }],
    });
    expect(client.activeFrostRings).toEqual([
      {
        id: '1:20',
        x: 3,
        z: 5,
        radius: 6,
        innerRadius: 4.5,
        duration: 10,
        remaining: 7.25,
      },
    ]);

    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.activeFrostRings).toEqual([]);
  });

  it('interest-scopes active rings with their server-authored remaining lifetime', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Frostwire', 'mage');
    const caster = server.sim.entities.get(session.pid)!;
    (server.sim as any).groundAoEs.push({
      sourceId: caster.id,
      pos: { x: caster.pos.x + 4, y: caster.pos.y, z: caster.pos.z },
      radius: 6,
      min: 0,
      max: 0,
      remaining: 7.5,
      interval: 10,
      tickTimer: 10,
      school: 'frost',
      ability: 'Ring of Frost',
      frostRing: {
        id: `${caster.id}:10`,
        abilityId: 'rings_of_frost',
        duration: 10,
        freezeDuration: 4,
        innerRadius: 4.5,
        triggeredIds: new Set<number>(),
      },
    });

    broadcast(server);

    expect(lastSnap(fc.sent).rings).toEqual([
      expect.objectContaining({
        id: `${caster.id}:10`,
        r: 6,
        i: 4.5,
        dur: 10,
        rem: 7.5,
      }),
    ]);
  });
});

describe('Temporal Hourglass snapshot parity', () => {
  it('mirrors authoritative ground hourglasses and clears missing traps', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      hourglasses: [{ id: '1:20', x: 3, z: 5, r: 1.75, dur: 30, rem: 21.5 }],
    });
    expect(client.activeTemporalHourglasses).toEqual([
      { id: '1:20', x: 3, z: 5, radius: 1.75, duration: 30, remaining: 21.5 },
    ]);

    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.activeTemporalHourglasses).toEqual([]);
  });

  it('interest-scopes ground hourglasses with server-authored lifetime', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Timewire', 'mage');
    const caster = server.sim.entities.get(session.pid)!;
    (server.sim as any).groundAoEs.push({
      sourceId: caster.id,
      pos: { x: caster.pos.x + 4, y: caster.pos.y, z: caster.pos.z },
      radius: 1.75,
      min: 0,
      max: 0,
      remaining: 21.5,
      interval: 30,
      tickTimer: 30,
      school: 'arcane',
      ability: 'Hourglass of Suspension',
      temporalHourglass: {
        id: `${caster.id}:10`,
        abilityId: 'temporal_hourglass',
        protectiveDuration: 5,
        hostilePveDuration: 60,
        hostilePvpDuration: 10,
        groundDuration: 30,
        healMaxHpPct: 0.3,
        selfCooldownRate: 2,
        allyCooldownRate: 1.75,
      },
    });

    broadcast(server);

    expect(lastSnap(fc.sent).hourglasses).toEqual([
      expect.objectContaining({
        id: `${caster.id}:10`,
        r: 1.75,
        dur: 30,
        rem: 21.5,
      }),
    ]);
  });
});

describe('Consecration snapshot parity', () => {
  it('mirrors active holy ground and clears zones missing from the next snapshot', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      consecrations: [{ id: 'consecration:1:20', x: 3, z: 5, r: 8, dur: 9, rem: 6.5 }],
    });
    expect(client.activeConsecrations).toEqual([
      {
        id: 'consecration:1:20',
        x: 3,
        z: 5,
        radius: 8,
        duration: 9,
        remaining: 6.5,
      },
    ]);

    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.activeConsecrations).toEqual([]);
  });

  it('interest-scopes holy ground with its authoritative remaining lifetime', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Lightwire', 'paladin');
    const caster = server.sim.entities.get(session.pid)!;
    (server.sim as any).groundAoEs.push({
      sourceId: caster.id,
      pos: { x: caster.pos.x + 4, y: caster.pos.y, z: caster.pos.z },
      radius: 8,
      min: 22,
      max: 28,
      remaining: 6.5,
      interval: 1,
      tickTimer: 0.5,
      school: 'holy',
      ability: 'Consecration',
      consecration: { id: `consecration:${caster.id}:10`, duration: 9 },
    });

    broadcast(server);

    expect(lastSnap(fc.sent).consecrations).toEqual([
      expect.objectContaining({
        id: `consecration:${caster.id}:10`,
        r: 8,
        dur: 9,
        rem: 6.5,
      }),
    ]);
  });
});

describe('Shipwreck Captain actionable object snapshots', () => {
  it('round-trips real warning and impact stages with continuous ship clocks', () => {
    const f = bastionFight('normal', 0, new Set([GHOST_CAPTAIN_ID]));
    const captain = bastionBoss(f, GHOST_CAPTAIN_ID);
    putBastion(f, captain, 57, 130);
    putBastion(f, f.tank, 57, 127);
    engageBastion(f, captain);
    tickBastion(f);
    expect(startGhostCaptainMove(f.sim.ctx, f.inst, captain, 'broadside')).toBe(true);
    const lanes = liveBastion(f, GHOST_BROADSIDE_LANE);
    const ship = liveBastion(f, GHOST_BROADSIDE_SHIP)[0];
    expect(lanes).toHaveLength(5);
    const client = bareClient(f.tank.id);
    const apply = () =>
      (client as unknown as SnapshotApplier).applySnapshot({
        t: 'snap',
        ents: JSON.parse(JSON.stringify([...lanes, ship].map((e) => wireEntity(e)))),
      });
    apply();
    expect(client.entities.get(lanes[0].id)).toMatchObject({
      templateId: GHOST_BROADSIDE_LANE,
      castingAbility: GHOST_CAPTAIN_BROADSIDE,
      castTotal: 2.4,
      castRemaining: 2.4,
      scale: 28,
    });
    expect(client.entities.get(ship.id)).toMatchObject({ castTotal: 3, castRemaining: 3 });
    runBastion(f, 2.5);
    expect(lanes[0].templateId).toBe(GHOST_BROADSIDE_FIRE);
    apply();
    expect(client.entities.get(lanes[0].id)).toMatchObject({
      templateId: GHOST_BROADSIDE_FIRE,
      castingAbility: GHOST_CAPTAIN_BROADSIDE,
      castTotal: 0.6,
      castRemaining: 0.5,
    });
    expect(client.entities.get(ship.id)).toMatchObject({
      templateId: GHOST_BROADSIDE_SHIP,
      castTotal: 3,
      castRemaining: 0.5,
    });
  });
});

describe('Ignivar raid actionable reconnect state', () => {
  it('rebuilds and clears Forge Judgment from the authoritative boss cast snapshot', () => {
    const boss = createMob(
      9900,
      MOBS.ignivar_herald_of_the_last_flame,
      MOBS.ignivar_herald_of_the_last_flame.maxLevel,
      { x: 3, y: 0, z: 5 },
    );
    boss.castingAbility = IGNIVAR_JUDGMENT_CAST_ID;
    boss.castTotal = 10;
    boss.castRemaining = 8;
    boss.channeling = false;
    boss.facing = 1.25;
    const client = bareClient(1);

    (client as unknown as SnapshotApplier).applySnapshot({
      t: 'snap',
      ents: [JSON.parse(JSON.stringify(wireEntity(boss)))],
    });

    expect(client.entities.get(boss.id)).toMatchObject({
      castingAbility: IGNIVAR_JUDGMENT_CAST_ID,
      castTotal: 10,
      castRemaining: 8,
      channeling: false,
      facing: 1.25,
    });

    boss.castRemaining = 4;
    boss.channeling = true;
    (client as unknown as SnapshotApplier).applySnapshot({
      t: 'snap',
      ents: [JSON.parse(JSON.stringify(wireEntity(boss)))],
    });
    expect(client.entities.get(boss.id)).toMatchObject({
      castingAbility: IGNIVAR_JUDGMENT_CAST_ID,
      castRemaining: 4,
      channeling: true,
    });

    boss.castingAbility = null;
    boss.castTotal = 0;
    boss.castRemaining = 0;
    boss.channeling = false;
    (client as unknown as SnapshotApplier).applySnapshot({
      t: 'snap',
      ents: [JSON.parse(JSON.stringify(wireEntity(boss)))],
    });
    expect(client.entities.get(boss.id)).toMatchObject({
      castingAbility: null,
      castTotal: 0,
      castRemaining: 0,
      channeling: false,
    });
  });

  it('rebuilds and clears the Shared Pyre target mark after reconnect', () => {
    const sim = new Sim({
      seed: 9900,
      playerClass: 'priest',
      world: WIRE_TEST_WORLD,
    });
    sim.player.auras.push({
      id: VARKHUL_SHARED_PYRE_AURA_ID,
      name: VARKHUL_SHARED_PYRE_NAME,
      kind: 'vulnerability',
      remaining: 4.5,
      duration: 6,
      value: 0,
      value2: 2,
      stacks: 4,
      sourceId: 9901,
      school: 'fire',
      encounterOwned: true,
    });
    const client = bareClient(999);

    (client as unknown as SnapshotApplier).applySnapshot({
      t: 'snap',
      ents: [JSON.parse(JSON.stringify(wireEntity(sim.player)))],
    });

    expect(client.entities.get(sim.player.id)?.auras).toContainEqual(
      expect.objectContaining({
        id: VARKHUL_SHARED_PYRE_AURA_ID,
        remaining: 4.5,
        duration: 6,
        value2: 2,
        stacks: 4,
        sourceId: 9901,
      }),
    );

    sim.player.auras = [];
    (client as unknown as SnapshotApplier).applySnapshot({
      t: 'snap',
      ents: [JSON.parse(JSON.stringify(wireEntity(sim.player)))],
    });
    expect(
      client.entities
        .get(sim.player.id)
        ?.auras.some((aura) => aura.id === VARKHUL_SHARED_PYRE_AURA_ID),
    ).toBe(false);
  });
});

describe('Ignivar meteor snapshot parity', () => {
  it('rebuilds active warnings after reconnect and clears them after impact', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      ignivarMeteors: [{ id: '77:912:0', x: 3, z: 5, r: 2.4, dur: 2.5, rem: 1.4, lead: 0.75 }],
    });
    expect(client.activeIgnivarMeteors).toEqual([
      {
        id: '77:912:0',
        x: 3,
        z: 5,
        radius: 2.4,
        duration: 2.5,
        remaining: 1.4,
        warningLead: 0.75,
      },
    ]);

    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.activeIgnivarMeteors).toEqual([]);
  });

  it('rejects malformed warning rows and clamps remaining time to duration', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      ignivarMeteors: [
        null,
        'primitive-row',
        { id: 'valid', x: 3, z: 5, r: 2.4, dur: 2.5, rem: 9, lead: 0 },
        { id: 'expired', x: 3, z: 5, r: 2.4, dur: 2.5, rem: 0, lead: 0.75 },
        { id: 'bad-lead', x: 3, z: 5, r: 2.4, dur: 2.5, rem: 1, lead: 2.5 },
        { id: 77, x: 3, z: 5, r: 2.4, dur: 2.5, rem: 1, lead: 0.75 },
        {
          id: 'bad-coordinate',
          x: Number.NaN,
          z: 5,
          r: 2.4,
          dur: 2.5,
          rem: 1,
          lead: 0.75,
        },
        { id: 'bad-radius', x: 3, z: 5, r: 0, dur: 2.5, rem: 1, lead: 0.75 },
        { id: 'bad-duration', x: 3, z: 5, r: 2.4, dur: 0, rem: 1, lead: 0.75 },
      ],
    });

    expect(client.activeIgnivarMeteors).toEqual([
      {
        id: 'valid',
        x: 3,
        z: 5,
        radius: 2.4,
        duration: 2.5,
        remaining: 2.5,
        warningLead: 0,
      },
    ]);
  });

  it('interest-scopes active warnings with their authoritative remaining lifetime', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Cinderwire', 'mage');
    const player = server.sim.entities.get(session.pid)!;
    const boss = createMob(
      9901,
      MOBS.ignivar_herald_of_the_last_flame,
      MOBS.ignivar_herald_of_the_last_flame.maxLevel,
      { x: player.pos.x + 4, y: player.pos.y, z: player.pos.z },
    );
    boss.ignivar = {
      meteorCastKey: 912,
      meteorImpactRemaining: 1.4,
      meteorPoints: [
        { x: player.pos.x + 5, z: player.pos.z },
        { x: player.pos.x + 100, z: player.pos.z },
      ],
    } as NonNullable<typeof boss.ignivar>;
    server.sim.entities.set(boss.id, boss);
    // The raid readouts walk the instance slots' mob lists, never the roster.
    server.sim.instances[0].mobIds.push(boss.id);

    broadcast(server);

    expect(lastSnap(fc.sent).ignivarMeteors).toEqual([
      expect.objectContaining({
        id: `${boss.id}:912:0`,
        r: 2.4,
        dur: 2.5,
        rem: 1.4,
        lead: 0.75,
      }),
    ]);
  });
});

describe('Nythraxis Grave Eruption snapshot parity', () => {
  it('rebuilds warning rings and flame patches after reconnect and clears them when absent', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      nythraxisEruptions: [{ id: '77:ge:41:0', x: 3, z: 5, r: 3, dur: 2.5, rem: 1.4, lead: 0.75 }],
      nythraxisFlames: [{ id: '77:gf:3', src: 77, k: 'grave', x: 8, z: 9, r: 3, dur: 12, rem: 7 }],
      nythraxisGravefires: [
        {
          id: '77:gfl:5',
          src: 77,
          x: 10,
          z: 11,
          dx: 0.6,
          dz: 0.8,
          tail: 2,
          head: 20,
          hw: 1.5,
          rem: 4,
        },
      ],
      nythraxisSigils: [{ id: '77:sig:8', src: 77, x: 12, z: 13, r: 4, dur: 15, rem: 11 }],
    });
    expect(client.activeNythraxisGraveEruptions).toEqual([
      {
        id: '77:ge:41:0',
        x: 3,
        z: 5,
        radius: 3,
        duration: 2.5,
        remaining: 1.4,
        warningLead: 0.75,
      },
    ]);
    expect(client.activeNythraxisGraveFlames).toEqual([
      {
        id: '77:gf:3',
        sourceId: 77,
        kind: 'grave',
        x: 8,
        z: 9,
        radius: 3,
        duration: 12,
        remaining: 7,
      },
    ]);
    expect(client.activeNythraxisGravefires).toEqual([
      {
        id: '77:gfl:5',
        sourceId: 77,
        x: 10,
        z: 11,
        dirX: 0.6,
        dirZ: 0.8,
        tail: 2,
        head: 20,
        halfWidth: 1.5,
        remaining: 4,
      },
    ]);
    expect(client.activeNythraxisBindingSigils).toEqual([
      { id: '77:sig:8', sourceId: 77, x: 12, z: 13, radius: 4, duration: 15, remaining: 11 },
    ]);

    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.activeNythraxisGraveEruptions).toEqual([]);
    expect(client.activeNythraxisGraveFlames).toEqual([]);
    expect(client.activeNythraxisGravefires).toEqual([]);
    expect(client.activeNythraxisBindingSigils).toEqual([]);
  });

  it('rejects malformed rows and clamps remaining time to duration', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      nythraxisEruptions: [
        null,
        'primitive-row',
        { id: 'valid', x: 3, z: 5, r: 3, dur: 2.5, rem: 9, lead: 0 },
        { id: 'expired', x: 3, z: 5, r: 3, dur: 2.5, rem: 0, lead: 0.75 },
        { id: 'bad-lead', x: 3, z: 5, r: 3, dur: 2.5, rem: 1, lead: 2.5 },
        { id: 77, x: 3, z: 5, r: 3, dur: 2.5, rem: 1, lead: 0.75 },
        { id: 'bad-coordinate', x: Number.NaN, z: 5, r: 3, dur: 2.5, rem: 1, lead: 0.75 },
        { id: 'bad-radius', x: 3, z: 5, r: 0, dur: 2.5, rem: 1, lead: 0.75 },
        { id: 'bad-duration', x: 3, z: 5, r: 3, dur: 0, rem: 1, lead: 0.75 },
      ],
      nythraxisFlames: [
        null,
        { id: 'valid', src: 77, k: 'soul', x: 8, z: 9, r: 4, dur: 15, rem: 30 },
        { id: 'expired', src: 77, k: 'grave', x: 8, z: 9, r: 3, dur: 12, rem: 0 },
        { id: 'bad-kind', src: 77, k: 'ember', x: 8, z: 9, r: 3, dur: 12, rem: 7 },
        { id: 'bad-source', src: '77', k: 'grave', x: 8, z: 9, r: 3, dur: 12, rem: 7 },
        {
          id: 'bad-coordinate',
          src: 77,
          k: 'grave',
          x: 8,
          z: Number.POSITIVE_INFINITY,
          r: 3,
          dur: 12,
          rem: 7,
        },
        { id: 'bad-radius', src: 77, k: 'grave', x: 8, z: 9, r: 0, dur: 12, rem: 7 },
        { id: 'bad-duration', src: 77, k: 'grave', x: 8, z: 9, r: 3, dur: 0, rem: 7 },
      ],
      nythraxisGravefires: [
        {
          id: 'valid-line',
          src: 77,
          x: 10,
          z: 11,
          dx: 0,
          dz: 1,
          tail: 0,
          head: 12,
          hw: 1.5,
          rem: 20,
        },
        {
          id: 'bad-line',
          src: 77,
          x: 10,
          z: 11,
          dx: 1,
          dz: 1,
          tail: 0,
          head: 12,
          hw: 1.5,
          rem: 20,
        },
      ],
      nythraxisSigils: [
        { id: 'valid-sigil', src: 77, x: 12, z: 13, r: 4, dur: 15, rem: 30 },
        { id: 'bad-sigil', src: 77, x: 12, z: 13, r: 0, dur: 15, rem: 10 },
      ],
    });

    expect(client.activeNythraxisGraveEruptions).toEqual([
      { id: 'valid', x: 3, z: 5, radius: 3, duration: 2.5, remaining: 2.5, warningLead: 0 },
    ]);
    expect(client.activeNythraxisGraveFlames).toEqual([
      {
        id: 'valid',
        sourceId: 77,
        kind: 'soul',
        x: 8,
        z: 9,
        radius: 4,
        duration: 15,
        remaining: 15,
      },
    ]);
    expect(client.activeNythraxisGravefires).toEqual([
      {
        id: 'valid-line',
        sourceId: 77,
        x: 10,
        z: 11,
        dirX: 0,
        dirZ: 1,
        tail: 0,
        head: 12,
        halfWidth: 1.5,
        remaining: 20,
      },
    ]);
    expect(client.activeNythraxisBindingSigils).toEqual([
      { id: 'valid-sigil', sourceId: 77, x: 12, z: 13, radius: 4, duration: 15, remaining: 15 },
    ]);
  });

  it('interest-scopes rings and flames with stable ids and authoritative lifetime', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Gravewire', 'priest');
    const player = server.sim.entities.get(session.pid)!;
    const boss = createMob(
      9903,
      MOBS.nythraxis_scourge_of_thornpeak,
      MOBS.nythraxis_scourge_of_thornpeak.maxLevel,
      { x: player.pos.x + 4, y: player.pos.y, z: player.pos.z },
    );
    boss.nythraxis = {
      eruptionCastKey: 41,
      eruptionImpactRemaining: 1.4,
      eruptionPoints: [
        { x: player.pos.x + 5, z: player.pos.z },
        { x: player.pos.x + 100, z: player.pos.z },
      ],
      graveFlames: [
        {
          seq: 3,
          kind: 'grave',
          x: player.pos.x - 6,
          z: player.pos.z,
          radius: 3,
          remaining: 7,
          tickTimer: 0.4,
        },
        {
          seq: 4,
          kind: 'soul',
          x: player.pos.x + 100,
          z: player.pos.z,
          radius: 4,
          remaining: 7,
          tickTimer: 0.4,
        },
      ],
      gravefires: [
        {
          seq: 5,
          x: player.pos.x - 8,
          z: player.pos.z,
          dirX: 0.6,
          dirZ: 0.8,
          elapsed: 1,
          tickTimer: 0.4,
        },
      ],
      sigil: {
        castKey: 8,
        x: player.pos.x + 9,
        z: player.pos.z,
        remaining: 11,
        ascensionTimer: 1,
        ascensionStacks: 2,
      },
    } as unknown as NonNullable<typeof boss.nythraxis>;
    server.sim.entities.set(boss.id, boss);
    // The raid readouts walk the instance slots' mob lists, never the roster.
    server.sim.instances[0].mobIds.push(boss.id);

    broadcast(server);

    const snap = lastSnap(fc.sent);
    expect(snap.nythraxisEruptions).toEqual([
      expect.objectContaining({ id: `${boss.id}:ge:41:0`, r: 3, dur: 2.5, rem: 1.4, lead: 0.75 }),
    ]);
    expect(snap.nythraxisFlames).toEqual([
      expect.objectContaining({
        id: `${boss.id}:gf:3`,
        src: boss.id,
        k: 'grave',
        r: 3,
        dur: 12,
        rem: 7,
      }),
    ]);
    expect(snap.nythraxisGravefires).toEqual([
      expect.objectContaining({
        id: `${boss.id}:gfl:5`,
        src: boss.id,
        dx: 0.6,
        dz: 0.8,
        tail: 0,
        head: 12,
        hw: 1.5,
        rem: 8.33,
      }),
    ]);
    expect(snap.nythraxisSigils).toEqual([
      expect.objectContaining({
        id: `${boss.id}:sig:8`,
        src: boss.id,
        r: 4,
        dur: 15,
        rem: 11,
      }),
    ]);
    expect(Object.keys(snap.nythraxisFlames[0])).toEqual([
      'id',
      'src',
      'k',
      'x',
      'z',
      'r',
      'dur',
      'rem',
    ]);
    expect(Object.keys(snap.nythraxisGravefires[0])).toEqual([
      'id',
      'src',
      'x',
      'z',
      'dx',
      'dz',
      'tail',
      'head',
      'hw',
      'rem',
    ]);
    expect(Object.keys(snap.nythraxisSigils[0])).toEqual([
      'id',
      'src',
      'x',
      'z',
      'r',
      'dur',
      'rem',
    ]);
  });
});

describe('Varkhul Forgestorm snapshot parity', () => {
  it('rebuilds active warnings after reconnect, clamps lifetime, and rejects malformed rows', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      varkhulForgestorm: [
        {
          id: 'varkhul-forgestorm:9901:1:0:0',
          sourceId: 9901,
          x: 3,
          z: 5,
          r: 4,
          dur: 2.5,
          rem: 9,
          lead: 0,
        },
        { id: 4, sourceId: 9901, x: 3, z: 5, r: 4, dur: 2.5, rem: 1, lead: 0 },
        {
          id: 'bad',
          sourceId: 'bad',
          x: 3,
          z: 5,
          r: 4,
          dur: 2.5,
          rem: 1,
          lead: 0,
        },
        {
          id: 'bad:2',
          sourceId: 9901,
          x: Number.NaN,
          z: 5,
          r: 4,
          dur: 2.5,
          rem: 1,
          lead: 0,
        },
        {
          id: 'bad:3',
          sourceId: 9901,
          x: 3,
          z: Number.NaN,
          r: 4,
          dur: 2.5,
          rem: 1,
          lead: 0,
        },
        {
          id: 'bad:4',
          sourceId: 9901,
          x: 3,
          z: 5,
          r: 0,
          dur: 2.5,
          rem: 1,
          lead: 0,
        },
        {
          id: 'bad:5',
          sourceId: 9901,
          x: 3,
          z: 5,
          r: 4,
          dur: 0,
          rem: 1,
          lead: 0,
        },
        {
          id: 'bad:6',
          sourceId: 9901,
          x: 3,
          z: 5,
          r: 4,
          dur: 2.5,
          rem: 0,
          lead: 0,
        },
        {
          id: 'bad:7',
          sourceId: 9901,
          x: 3,
          z: 5,
          r: 4,
          dur: 2.5,
          rem: 1,
          lead: -1,
        },
      ],
    });

    expect(client.activeVarkhulForgestormWarnings).toEqual([
      {
        id: 'varkhul-forgestorm:9901:1:0:0',
        sourceId: 9901,
        x: 3,
        z: 5,
        radius: 4,
        duration: 2.5,
        remaining: 2.5,
        warningLead: 0,
      },
    ]);

    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.activeVarkhulForgestormWarnings).toEqual([]);
  });

  it('interest-scopes active warnings with stable meteor ids and authoritative time', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Forgewire', 'warrior');
    const player = server.sim.entities.get(session.pid)!;
    const boss = createMob(
      9902,
      MOBS.varkhul_forgefather_of_the_last_flame,
      MOBS.varkhul_forgefather_of_the_last_flame.maxLevel,
      { x: player.pos.x + 4, y: player.pos.y, z: player.pos.z },
    );
    boss.varkhul = {
      forgestormCastKey: 7,
      forgestormWaveIndex: 1,
      forgestormWarningRemaining: 1.4,
      cinderFires: [],
      cinderOrbProjectiles: [],
      forgestormPoints: [
        { x: player.pos.x + 5, y: player.pos.y, z: player.pos.z },
        { x: player.pos.x + 100, y: player.pos.y, z: player.pos.z },
      ],
    } as unknown as NonNullable<typeof boss.varkhul>;
    server.sim.entities.set(boss.id, boss);
    // The raid readouts walk the instance slots' mob lists, never the roster.
    server.sim.instances[0].mobIds.push(boss.id);

    broadcast(server);

    expect(lastSnap(fc.sent).varkhulForgestorm).toEqual([
      expect.objectContaining({
        id: `varkhul-forgestorm:${boss.id}:7:1:0`,
        sourceId: boss.id,
        r: 4,
        dur: 2.5,
        rem: 1.4,
        lead: 0,
      }),
    ]);
  });
});

describe('Varkhul Cinder Orbs snapshot parity', () => {
  it('rebuilds Heroic meteors and all ten individual rune stations after reconnect', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      varkhulAnvilMeteors: [{ id: 'meteor:1', x: 3, z: 5, r: 3.5, dur: 1.8, rem: 1.2, lead: 0 }],
      varkhulAssemblies: [
        {
          bossId: 7,
          hc: 1,
          phase: 'links',
          fx: 10,
          fz: 20,
          hp: 0,
          mhp: 100,
          oh: 0.42,
          bw: 2.25,
          mr: 0,
          beams: [
            { i: 0, cx: -18, cz: 20, ix: -8, iz: 20, bid: 1 },
            { i: 1, cx: 38, cz: 20, ix: 10, iz: 20, bid: null },
          ],
          ib: {
            sid: 7,
            tid: 1,
            bid: 4,
            sx: 2,
            sz: 4,
            tx: 14,
            tz: 20,
            bx: 8,
            bz: 12,
            w: 1.35,
            dur: 5,
            rem: 2.25,
          },
          win: 0,
          round: 1,
          rounds: 2,
          rem: 18,
          cores: [],
          assign: [{ pid: 1, sym: 2, lock: 0 }],
          runes: Array.from({ length: 10 }, (_, sym) => ({
            sym,
            x: sym === 2 ? 14 : sym,
            z: sym === 2 ? 24 : -sym,
            r: 3.3,
            ti: sym,
            tr: 3,
            oa: Math.PI / 10 + (sym * Math.PI) / 5,
            ta: sym === 2 ? 1.2 : 0,
            ga: sym === 2 ? 1.25 : 1,
            c: sym === 2 ? 2 : 0,
            cp: sym === 2 ? 0.5 : 0,
            ap: 0,
            al: 0,
            lock: 0,
          })),
        },
      ],
    });

    expect(client.activeVarkhulAnvilMeteors).toEqual([
      expect.objectContaining({ id: 'meteor:1', radius: 3.5, remaining: 1.2 }),
    ]);
    expect(client.activeVarkhulAssemblies).toEqual([
      expect.objectContaining({
        bossId: 7,
        difficulty: 'heroic',
        phase: 'links',
        forgeOverheat: 0.42,
        forgeBeamWarmupRemaining: 2.25,
        round: 1,
        rounds: 2,
      }),
    ]);
    expect(client.activeVarkhulAssemblies[0].runes).toHaveLength(10);
    expect(client.activeVarkhulAssemblies[0].forgeBeams).toEqual([
      expect.objectContaining({ index: 0, blockerId: 1, blocked: true }),
      expect.objectContaining({ index: 1, blockerId: null, blocked: false }),
    ]);
    expect(client.activeVarkhulAssemblies[0].interceptBeam).toEqual({
      sourceId: 7,
      targetId: 1,
      blockerId: 4,
      sourceX: 2,
      sourceZ: 4,
      targetX: 14,
      targetZ: 20,
      blockerX: 8,
      blockerZ: 12,
      width: 1.35,
      duration: 5,
      remaining: 2.25,
    });
    expect(client.activeVarkhulAssemblies[0].runes[2]).toMatchObject({
      assignedPlayerId: 1,
      trackIndex: 2,
      trackRadius: 3,
      control: 'clockwise',
      controlProgress: 0.5,
    });
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      varkhulAssemblies: [
        {
          bossId: 7,
          hc: 1,
          phase: 'done',
          fx: 10,
          fz: 20,
          hp: 0,
          mhp: 100,
          oh: 1,
          bw: 0,
          mr: 4.5,
          beams: [],
          win: 0,
          round: 1,
          rounds: 2,
          rem: 0,
          cores: [],
          assign: [],
          runes: [],
        },
      ],
    });
    expect(client.activeVarkhulAssemblies).toEqual([
      expect.objectContaining({
        phase: 'done',
        forgeOverheat: 1,
        forgeMeltdownRemaining: 4.5,
        forgeBeams: [],
        interceptBeam: null,
      }),
    ]);
    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.activeVarkhulAnvilMeteors).toEqual([]);
    expect(client.activeVarkhulAssemblies).toEqual([]);
  });

  it('rebuilds permanent fires and traveling orbs after reconnect, then clears omissions', () => {
    const client = bareClient(1);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      varkhulCinderFires: [
        {
          id: '9901:cinder-fire:2:0',
          sourceId: 9901,
          x: 3,
          z: 5,
          r: 2.4,
        },
      ],
      varkhulCinderOrbs: [
        {
          id: '9901:cinder-orbs:2:0:0',
          sourceId: 9901,
          x: 3,
          z: 5,
          dx: 1,
          dz: 0,
          r: 1.1,
          dur: 5.5,
          rem: 4,
        },
      ],
    });

    expect(client.activeVarkhulCinderFires).toEqual([
      expect.objectContaining({ id: '9901:cinder-fire:2:0', radius: 2.4 }),
    ]);
    expect(client.activeVarkhulCinderOrbProjectiles).toEqual([
      expect.objectContaining({
        id: '9901:cinder-orbs:2:0:0',
        radius: 1.1,
        remaining: 4,
        dirX: 1,
        dirZ: 0,
      }),
    ]);
    (client as any).applySnapshot({ t: 'snap', ents: [] });
    expect(client.activeVarkhulCinderFires).toEqual([]);
    expect(client.activeVarkhulCinderOrbProjectiles).toEqual([]);
  });

  it('interest-scopes authoritative Cinder fire and orb positions', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Cinderwire', 'warrior');
    const player = server.sim.entities.get(session.pid)!;
    const boss = createMob(
      9903,
      MOBS.varkhul_forgefather_of_the_last_flame,
      MOBS.varkhul_forgefather_of_the_last_flame.maxLevel,
      { x: player.pos.x + 4, y: player.pos.y, z: player.pos.z },
    );
    boss.varkhul = {
      forgestormCastKey: 0,
      forgestormWaveIndex: 0,
      forgestormWarningRemaining: 0,
      forgestormPoints: [],
      cinderFires: [
        {
          id: `${boss.id}:cinder-fire:6:0`,
          pos: { x: player.pos.x + 6, y: player.pos.y, z: player.pos.z },
          tickTimer: 0.5,
        },
        {
          id: `${boss.id}:cinder-fire:6:1`,
          pos: { x: player.pos.x + 100, y: player.pos.y, z: player.pos.z },
          tickTimer: 0.5,
        },
      ],
      cinderOrbProjectiles: [
        {
          id: `${boss.id}:cinder-orbs:6:0:0`,
          ownerId: player.id,
          pos: { x: player.pos.x + 7, y: player.pos.y, z: player.pos.z },
          dir: { x: 1, z: 0 },
          remaining: 4,
          hitPlayerIds: [player.id],
        },
        {
          id: `${boss.id}:cinder-orbs:6:0:1`,
          ownerId: player.id,
          pos: { x: player.pos.x + 100, y: player.pos.y, z: player.pos.z },
          dir: { x: -1, z: 0 },
          remaining: 4,
          hitPlayerIds: [player.id],
        },
      ],
    } as unknown as NonNullable<typeof boss.varkhul>;
    server.sim.entities.set(boss.id, boss);
    // The raid readouts walk the instance slots' mob lists, never the roster.
    server.sim.instances[0].mobIds.push(boss.id);

    broadcast(server);

    expect(lastSnap(fc.sent).varkhulCinderFires).toEqual([
      expect.objectContaining({
        id: `${boss.id}:cinder-fire:6:0`,
        sourceId: boss.id,
        r: 3.5,
      }),
    ]);
    expect(lastSnap(fc.sent).varkhulCinderOrbs).toEqual([
      expect.objectContaining({
        id: `${boss.id}:cinder-orbs:6:0:0`,
        sourceId: boss.id,
        dx: 1,
        dz: 0,
        r: 1.1,
        dur: 5.5,
        rem: 4,
      }),
    ]);
  });
});

describe('authoritative interaction command outcomes', () => {
  it.each([
    ['loot', { id: -1 }],
    ['pickup', { id: -1 }],
    ['harvest_node', {}],
    ['enter_dungeon', {}],
    ['leave_dungeon', {}],
    ['delve_interact', {}],
  ])('reports a rejected %s command to the requesting client', (cmd, payload) => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Interactor');
    fc.sent.length = 0;
    const rid = 41;

    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd, ...payload, rid }));

    expect(fc.sent).toContainEqual({ t: 'commandOutcome', rid, ok: false });
  });

  it('reports a successful command to the requesting client', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Interactor');
    fc.sent.length = 0;

    const player = server.sim.entities.get(session.pid)!;
    player.dead = true;
    player.ghost = false;
    player.hp = 0;
    server.sim.releaseSpirit(session.pid);
    expect(player.ghost).toBe(true);

    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'resurrect_healer', rid: 42 }));
    expect(fc.sent).toContainEqual({ t: 'commandOutcome', rid: 42, ok: true });
    expect(player.dead).toBe(false);
  });

  it('forwards a valid pickup payload and reports the resulting world change', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Interactor');
    const player = server.sim.entities.get(session.pid)!;
    const object = [...server.sim.entities.values()].find(
      (entity) =>
        entity.kind === 'object' && entity.objectItemId === 'supply_crate' && entity.lootable,
    )!;
    server.sim.players.get(session.pid)!.questLog.set('q_supplies', {
      questId: 'q_supplies',
      counts: [0],
      state: 'active',
    });
    player.pos = { ...object.pos };
    player.prevPos = { ...object.pos };
    fc.sent.length = 0;

    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'pickup', id: object.id, rid: 43 }),
    );

    expect(fc.sent).toContainEqual({ t: 'commandOutcome', rid: 43, ok: true });
    expect(server.sim.countItem('supply_crate', session.pid)).toBe(1);
    expect(object.lootable).toBe(false);
  });
});

describe('negotiated Warlock pet-special wire v1', () => {
  it('advertises the button only to capable clients and disables hidden legacy autocast', () => {
    const server = new GameServer();
    const legacyWire = fakeWs();
    const capableWire = fakeWs();
    const legacy = joinServer(server, legacyWire, 1, 'Legacy', 'warlock');
    const capable = joinServer(server, capableWire, 2, 'Capable', 'warlock', {
      petSpecialWireVersion: 1,
    } as Parameters<GameServer['join']>[7]);
    const legacyOwner = server.sim.entities.get(legacy.pid)!;
    const capableOwner = server.sim.entities.get(capable.pid)!;

    summonPet(server.sim.ctx, legacyOwner, 'gloomshade');
    summonPet(server.sim.ctx, capableOwner, 'gloomshade');
    const legacyPet = petOf(server.sim.ctx, legacy.pid)!;
    const capablePet = petOf(server.sim.ctx, capable.pid)!;
    expect(legacyPet.petAutoSkill).toBe(false);
    expect(capablePet.petAutoSkill).toBe(true);

    const legacyTarget = createMob(server.sim.nextId++, MOBS.forest_wolf, 2, {
      x: legacyPet.pos.x,
      y: legacyPet.pos.y,
      z: legacyPet.pos.z + 12,
    });
    const capableTarget = createMob(server.sim.nextId++, MOBS.forest_wolf, 2, {
      x: capablePet.pos.x,
      y: capablePet.pos.y,
      z: capablePet.pos.z + 12,
    });
    server.sim.addEntity(legacyTarget);
    server.sim.addEntity(capableTarget);
    legacyOwner.targetId = legacyTarget.id;
    capableOwner.targetId = capableTarget.id;

    server.handleMessage(legacy, JSON.stringify({ t: 'cmd', cmd: 'pet_special' }));
    expect(legacyPet.petSkillTimer).toBe(0);
    expect(
      Math.hypot(legacyTarget.pos.x - legacyPet.pos.x, legacyTarget.pos.z - legacyPet.pos.z),
    ).toBe(12);
    server.handleMessage(capable, JSON.stringify({ t: 'cmd', cmd: 'pet_special' }));
    expect(capablePet.petSkillTimer).toBe(15);
    expect(
      Math.hypot(capableTarget.pos.x - capablePet.pos.x, capableTarget.pos.z - capablePet.pos.z),
    ).toBeCloseTo(2.8, 1);

    server.handleMessage(
      legacy,
      JSON.stringify({ t: 'cmd', cmd: 'pet_auto_special', enabled: true }),
    );
    expect(petOf(server.sim.ctx, legacy.pid)?.petAutoSkill).toBe(false);
    server.handleMessage(
      capable,
      JSON.stringify({ t: 'cmd', cmd: 'pet_auto_special', enabled: false }),
    );
    expect(petOf(server.sim.ctx, capable.pid)?.petAutoSkill).toBe(false);
    server.handleMessage(
      capable,
      JSON.stringify({ t: 'cmd', cmd: 'pet_auto_special', enabled: 'true' }),
    );
    expect(petOf(server.sim.ctx, capable.pid)?.petAutoSkill).toBe(false);
    server.handleMessage(
      capable,
      JSON.stringify({ t: 'cmd', cmd: 'pet_auto_special', enabled: true }),
    );
    expect(petOf(server.sim.ctx, capable.pid)?.petAutoSkill).toBe(true);

    broadcast(server);
    const legacySnap = lastSnap(legacyWire.sent);
    const capableSnap = lastSnap(capableWire.sent);
    expect(legacySnap.psw).toBeUndefined();
    expect(capableSnap.psw).toBe(1);

    const legacyClient = bareClient(legacy.pid, { playerClass: 'warlock' });
    const capableClient = bareClient(capable.pid, { playerClass: 'warlock' });
    (legacyClient as any).applySnapshot(legacySnap);
    (capableClient as any).applySnapshot(capableSnap);
    expect(legacyClient.petSpecialCommandsSupported).toBe(false);
    expect(capableClient.petSpecialCommandsSupported).toBe(true);

    (capableClient as any).applySnapshot({ ...capableSnap, psw: 2 });
    expect(capableClient.petSpecialCommandsSupported).toBe(false);
  });

  it('disarms a legacy restored special pet before the first server tick', () => {
    const source = new Sim({
      seed: 991,
      playerClass: 'warlock',
      noPlayer: true,
    });
    const sourcePid = source.addPlayer('warlock', 'Source');
    source.setPlayerLevel(20, sourcePid);
    const sourceOwner = source.entities.get(sourcePid)!;
    summonPet(source.ctx, sourceOwner, 'gloomshade');
    const state = source.serializeCharacter(sourcePid)!;
    state.pet = serializePet(source.ctx, sourcePid);

    const server = new GameServer();
    const wire = fakeWs();
    const joined = server.join(wire.ws, 3, 3, 'LegacyRestore', 'warlock', state);
    if ('error' in joined) throw new Error(joined.error);

    expect(petOf(server.sim.ctx, joined.pid)?.petAutoSkill).toBe(false);
  });

  it('refreshes pet-special capability on linkdead resume and disarms a downgrade', () => {
    const server = new GameServer();
    const firstWire = fakeWs();
    const original = joinServer(server, firstWire, 4, 'ResumeDemonist', 'warlock', {
      petSpecialWireVersion: 1,
    } as Parameters<GameServer['join']>[7]);
    const owner = server.sim.entities.get(original.pid)!;
    summonPet(server.sim.ctx, owner, 'gloomshade');
    const pet = petOf(server.sim.ctx, original.pid)!;
    expect(pet.petAutoSkill).toBe(true);

    firstWire.ws.readyState = 3;
    expect(server.socketClosed(original, firstWire.ws)).toBe(true);
    const legacyWire = fakeWs();
    const legacyResume = server.join(legacyWire.ws, 4, 4, 'ResumeDemonist', 'warlock', null);
    if ('error' in legacyResume) throw new Error(legacyResume.error);
    expect(legacyResume).toBe(original);
    expect(legacyResume.petSpecialWireVersion).toBe(0);
    expect(owner.petSpecialCommandsSupported).toBe(false);
    expect(pet.petAutoSkill).toBe(false);
    legacyWire.sent.length = 0;
    broadcast(server);
    expect(lastSnap(legacyWire.sent).psw).toBeUndefined();

    legacyWire.ws.readyState = 3;
    expect(server.socketClosed(legacyResume, legacyWire.ws)).toBe(true);
    const capableWire = fakeWs();
    const capableResume = server.join(
      capableWire.ws,
      4,
      4,
      'ResumeDemonist',
      'warlock',
      null,
      false,
      { petSpecialWireVersion: 1 } as Parameters<GameServer['join']>[7],
    );
    if ('error' in capableResume) throw new Error(capableResume.error);
    expect(capableResume).toBe(original);
    expect(capableResume.petSpecialWireVersion).toBe(1);
    expect(owner.petSpecialCommandsSupported).toBe(true);
    capableWire.sent.length = 0;
    broadcast(server);
    expect(lastSnap(capableWire.sent).psw).toBe(1);
  });
});

describe('negotiated stable timer wire v3', () => {
  const timerV3 = {
    timerWireVersion: STABLE_TIMER_WIRE_VERSION,
  } as unknown as Parameters<GameServer['join']>[7];

  function testAura(id: string, remaining: number, value = 7): Aura {
    return {
      id,
      name: id,
      kind: 'buff_ap',
      remaining,
      duration: remaining,
      value,
      sourceId: 0,
      school: 'physical',
    };
  }

  it('keeps an unnegotiated recipient on the legacy remaining-time wire', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Legacy', 'mage');
    const player = server.sim.entities.get(session.pid)!;
    const meta = server.sim.meta(session.pid)!;
    player.auras = [];
    player.auras.push(testAura('legacy_aura', 10));
    player.cooldowns.set('legacy_cast', 5);
    meta.nodeHarvestReadyAt.legacy_node = server.sim.time + 30;

    broadcast(server);
    const first = lastSnap(fc.sent);
    expect(first.tw).toBeUndefined();
    expect(first.self.auras[0]).toMatchObject({ id: 'legacy_aura', rem: 10 });
    expect(first.self.auras[0]).not.toHaveProperty('exp');
    expect(first.self.cds.legacy_cast).toBe(5);
    expect(first.self.ncd.legacy_node).toBe(30);

    fc.sent.length = 0;
    server.sim.tick();
    broadcast(server);
    const second = lastSnap(fc.sent);
    expect(second.self.auras[0].rem).toBeLessThan(10);
    expect(second.self.cds.legacy_cast).toBeLessThan(5);
    expect(second.self.ncd.legacy_node).toBeLessThan(30);
  });

  it('round-trips permanent auras through legacy and stable server snapshots', () => {
    for (const stable of [false, true]) {
      const server = new GameServer();
      const fc = fakeWs();
      const session = joinServer(
        server,
        fc,
        stable ? 21 : 20,
        stable ? 'StablePermanent' : 'LegacyPermanent',
        'paladin',
        stable ? timerV3 : undefined,
      );
      const player = server.sim.entities.get(session.pid)!;
      const permanent = testAura('devotion_ward', Number.POSITIVE_INFINITY, 0.05);
      permanent.kind = 'buff_dr';
      permanent.school = 'holy';
      permanent.permanent = true;
      player.auras = [permanent];

      broadcast(server);
      const snapshot = lastSnap(fc.sent);
      expect(snapshot.self.auras[0]).toMatchObject({
        id: 'devotion_ward',
        perm: 1,
      });
      expect(snapshot.self.auras[0]).not.toHaveProperty('exp');
      if (stable) expect(snapshot.self.auras[0]).not.toHaveProperty('rem');
      else {
        expect(snapshot.self.auras[0].dur).toBeGreaterThan(0);
        expect(snapshot.self.auras[0].rem).toBe(snapshot.self.auras[0].dur);
      }

      const client = bareClient(session.pid, { playerClass: 'paladin' });
      (client as any).applySnapshot(snapshot);
      expect(client.player.auras[0]).toMatchObject({
        id: 'devotion_ward',
        permanent: true,
        remaining: Number.POSITIVE_INFINITY,
        duration: Number.POSITIVE_INFINITY,
      });
    }
  });

  it('sends a complete stable first snapshot, then ages omitted timers across skipped ticks', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Stable', 'mage', timerV3);
    const player = server.sim.entities.get(session.pid)!;
    const meta = server.sim.meta(session.pid)!;
    player.auras = [];
    player.auras.push(testAura('stable_aura', 10));
    player.cooldowns.set('stable_cast', 5);
    player.abilityCharges = {
      stable_cast: {
        charges: 1,
        maxCharges: 2,
        recharge: 5,
        rechargeLength: 5,
        recharges: [5],
      },
    };
    meta.nodeHarvestReadyAt.stable_node = server.sim.time + 30;

    broadcast(server);
    const first = lastSnap(fc.sent);
    expect(first.tw).toBe(STABLE_TIMER_WIRE_VERSION);
    expect(first.self.auras[0]).toMatchObject({ id: 'stable_aura', exp: 10 });
    expect(first.self.auras[0]).not.toHaveProperty('rem');
    expect(first.self.cds.stable_cast).toBe(5);
    expect(first.self.achg.stable_cast).toBe(1);
    expect(first.self.achr.stable_cast).toEqual([5, 5]);
    expect(first.self.ncd.stable_node).toBe(30);

    const client = bareClient(session.pid);
    (client as any).applySnapshot(first);
    expect(client.player.auras[0].remaining).toBe(10);
    expect(client.player.cooldowns.get('stable_cast')).toBe(5);
    expect(client.player.abilityCharges?.stable_cast?.recharge).toBe(5);
    expect(client.player.abilityCharges?.stable_cast?.rechargeLength).toBe(5);
    expect(client.nodeHarvestableByMe('stable_node')).toBe(false);

    fc.sent.length = 0;
    for (let i = 0; i < 5; i++) server.sim.tick();
    broadcast(server);
    const later = lastSnap(fc.sent);
    expect(later.tick - first.tick).toBe(5);
    expect(later.self).not.toHaveProperty('auras');
    expect(later.self).not.toHaveProperty('cds');
    expect(later.self).not.toHaveProperty('achg');
    expect(later.self).not.toHaveProperty('achr');
    expect(later.self).not.toHaveProperty('ncd');

    (client as any).applySnapshot(later);
    expect(client.player.auras[0].remaining).toBeCloseTo(9.75, 5);
    expect(client.player.cooldowns.get('stable_cast')).toBeCloseTo(4.75, 5);
    // the retained achr deadline ages the recharge strip across omitted snapshots
    expect(client.player.abilityCharges?.stable_cast?.recharge).toBeCloseTo(4.75, 5);
    expect(client.nodeHarvestableByMe('stable_node')).toBe(false);

    // A Temporal Hourglass window re-ships achr every tick while the unchanged
    // counts stay delta-omitted: the accelerated deadline must land even with
    // NO achg in the snapshot (the decode is deliberately not gated on achg;
    // a nested decode silently dropped these and froze the strip at 1x).
    const accelerated = {
      ...later,
      tick: later.tick + 1,
      time: later.time + 0.05,
      self: { id: session.pid, achr: { stable_cast: [3, 5] } },
    };
    (client as any).applySnapshot(accelerated);
    expect(client.player.abilityCharges?.stable_cast?.recharge).toBeCloseTo(
      3 - accelerated.time,
      5,
    );
    expect(client.player.abilityCharges?.stable_cast?.charges).toBe(1);

    player.auras.length = 0;
    player.cooldowns.clear();
    player.abilityCharges.stable_cast.charges = 2;
    player.abilityCharges.stable_cast.recharge = 0;
    // recharges[] mirrors the real refill invariant (auras.ts empties the
    // per-charge timers when the pool fills); the encoder only reads
    // `recharge`, but the fixture should never model a state the sim cannot be in.
    player.abilityCharges.stable_cast.recharges = [];
    meta.nodeHarvestReadyAt.stable_node = server.sim.time - 1;
    fc.sent.length = 0;
    broadcast(server);
    const cleared = lastSnap(fc.sent);
    expect(cleared.self.auras).toEqual([]);
    expect(cleared.self.cds).toEqual({});
    expect(cleared.self.achg).toEqual({ stable_cast: 2 });
    expect(cleared.self.achr).toEqual({});
    expect(cleared.self.ncd).toEqual({});

    (client as any).applySnapshot(cleared);
    expect(client.player.auras).toEqual([]);
    expect(client.player.cooldowns.size).toBe(0);
    expect(client.player.abilityCharges?.stable_cast?.charges).toBe(2);
    expect(client.player.abilityCharges?.stable_cast?.recharge).toBe(0);
    expect(client.nodeHarvestableByMe('stable_node')).toBe(true);
  });

  it('re-sends aura refreshes, reorder, values, stacks, and charges without timer churn', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'AuraMutations', 'mage', timerV3);
    const player = server.sim.entities.get(session.pid)!;
    player.auras = [];
    const firstAura = testAura('first', 10, 2);
    const secondAura = testAura('second', 12, 3);
    player.auras.push(firstAura, secondAura);

    broadcast(server);
    const first = lastSnap(fc.sent);
    const firstExpiry = first.self.auras.find((a: any) => a.id === 'first').exp;
    const client = bareClient(session.pid);
    (client as any).applySnapshot(first);

    server.sim.tick();
    player.auras.reverse();
    firstAura.remaining = 20;
    secondAura.value = 9;
    secondAura.stacks = 3;
    secondAura.charges = 4;
    fc.sent.length = 0;
    broadcast(server);
    const changed = lastSnap(fc.sent);
    expect(changed.self.auras.map((a: any) => a.id)).toEqual(['second', 'first']);
    expect(changed.self.auras[0]).toMatchObject({
      value: 9,
      stacks: 3,
      charges: 4,
    });
    expect(changed.self.auras[1].exp).toBeGreaterThan(firstExpiry);

    (client as any).applySnapshot(changed);
    expect(client.player.auras.map((a) => a.id)).toEqual(['second', 'first']);
    expect(client.player.auras[0]).toMatchObject({
      value: 9,
      stacks: 3,
      charges: 4,
    });
    expect(client.player.auras[1].remaining).toBeCloseTo(20, 5);
  });

  it('keeps rate-aware cooldown deadlines stable through Temporal Hourglass acceleration', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Accelerated', 'mage', timerV3);
    const player = server.sim.entities.get(session.pid)!;
    player.auras = [];
    player.auras.push({
      ...testAura('temporal_hourglass', 1, 3),
      kind: 'stasis',
      duration: 1,
    });
    player.cooldowns.set('accelerated_cast', 5);
    player.cooldowns.set('temporal_hourglass', 5);

    broadcast(server);
    const first = lastSnap(fc.sent);
    expect(first.self.cds.accelerated_cast).toEqual([3, 3, 1]);
    expect(first.self.cds.temporal_hourglass).toBe(5);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(first);
    expect(client.player.cooldowns.get('accelerated_cast')).toBe(5);

    fc.sent.length = 0;
    for (let i = 0; i < 10; i++) server.sim.tick();
    broadcast(server);
    const accelerated = lastSnap(fc.sent);
    expect(accelerated.self).not.toHaveProperty('cds');
    (client as any).applySnapshot(accelerated);
    expect(client.player.cooldowns.get('accelerated_cast')).toBeCloseTo(3.5, 5);

    fc.sent.length = 0;
    for (let i = 0; i < 10; i++) server.sim.tick();
    broadcast(server);
    const expired = lastSnap(fc.sent);
    expect(expired.self.cds.accelerated_cast).toBe(3);
    (client as any).applySnapshot(expired);
    expect(client.player.cooldowns.get('accelerated_cast')).toBeCloseTo(2, 5);

    player.cooldowns.set('accelerated_cast', 6);
    player.auras.push({
      ...testAura('temporal_hourglass', 2, 2),
      kind: 'stasis',
      duration: 2,
    });
    fc.sent.length = 0;
    broadcast(server);
    expect(lastSnap(fc.sent).self.cds.accelerated_cast).toEqual([5, 2, 3]);

    player.auras = player.auras.filter((aura) => aura.id !== 'temporal_hourglass');
    fc.sent.length = 0;
    broadcast(server);
    const removed = lastSnap(fc.sent);
    expect(removed.self.cds.accelerated_cast).toBe(7);
    (client as any).applySnapshot(removed);
    expect(client.player.cooldowns.get('accelerated_cast')).toBe(6);
  });

  it('freezes retained auras while dead, then resumes absolute decay after resurrection', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Paused', 'mage', timerV3);
    const player = server.sim.entities.get(session.pid)!;
    player.auras = [];
    player.auras.push(testAura('retained', 8));
    broadcast(server);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(lastSnap(fc.sent));

    player.dead = true;
    player.hp = 0;
    fc.sent.length = 0;
    broadcast(server);
    const frozen = lastSnap(fc.sent);
    expect(frozen.self.auras[0]).toMatchObject({ id: 'retained', rem: 8 });
    expect(frozen.self.auras[0]).not.toHaveProperty('exp');
    (client as any).applySnapshot(frozen);
    const frozenRemaining = client.player.auras[0].remaining;

    fc.sent.length = 0;
    for (let i = 0; i < 6; i++) server.sim.tick();
    broadcast(server);
    const whileDead = lastSnap(fc.sent);
    expect(whileDead.self).not.toHaveProperty('auras');
    (client as any).applySnapshot(whileDead);
    expect(client.player.auras[0].remaining).toBe(frozenRemaining);

    player.dead = false;
    player.hp = player.maxHp;
    fc.sent.length = 0;
    broadcast(server);
    const resumed = lastSnap(fc.sent);
    expect(resumed.self.auras[0]).toHaveProperty('exp');
    expect(resumed.self.auras[0]).not.toHaveProperty('rem');
    (client as any).applySnapshot(resumed);

    fc.sent.length = 0;
    server.sim.tick();
    server.sim.tick();
    broadcast(server);
    const decayed = lastSnap(fc.sent);
    expect(decayed.self).not.toHaveProperty('auras');
    (client as any).applySnapshot(decayed);
    expect(client.player.auras[0].remaining).toBeCloseTo(frozenRemaining - 0.1, 5);
  });

  it('keeps legacy and stable entity variants isolated and builds each at most once per tick', () => {
    const server = new GameServer();
    const stableWs = fakeWs();
    const legacyWs = fakeWs();
    const subjectWs = fakeWs();
    const stable = joinServer(server, stableWs, 1, 'StableViewer', 'warrior', timerV3);
    joinServer(server, legacyWs, 2, 'LegacyViewer');
    const subject = joinServer(server, subjectWs, 3, 'Subject', 'mage');
    const subjectEntity = server.sim.entities.get(subject.pid)!;
    subjectEntity.auras = [];
    subjectEntity.auras.push(testAura('shared_aura', 20));

    (server as any).perfDetailActive = true;
    (server as any).bcLegacySerializes = 0;
    (server as any).bcStableSerializes = 0;
    (server as any).bcBaseSerializes = 0;
    broadcast(server);
    const stableFirst = lastSnap(stableWs.sent);
    const legacyFirst = lastSnap(legacyWs.sent);
    const stableRow = stableFirst.ents.find((e: any) => e.id === subject.pid);
    const legacyRow = legacyFirst.ents.find((e: any) => e.id === subject.pid);
    expect(stableRow.auras[0]).toHaveProperty('exp');
    expect(stableRow.auras[0]).not.toHaveProperty('rem');
    expect(legacyRow.auras[0]).toHaveProperty('rem');
    expect(legacyRow.auras[0]).not.toHaveProperty('exp');
    expect((server as any).bcLegacySerializes).toBeLessThanOrEqual(server.sim.entities.size);
    expect((server as any).bcStableSerializes).toBeLessThanOrEqual(server.sim.entities.size);
    expect((server as any).bcBaseSerializes).toBeLessThanOrEqual(server.sim.entities.size);
    expect(
      (server as any).bcLegacySerializes + (server as any).bcStableSerializes,
    ).toBeLessThanOrEqual(server.sim.entities.size * 2);

    const stableClient = bareClient(stable.pid);
    (stableClient as any).applySnapshot(stableFirst);
    stableWs.sent.length = 0;
    legacyWs.sent.length = 0;
    subjectWs.sent.length = 0;
    server.sim.tick();
    broadcast(server);
    const stableSecond = lastSnap(stableWs.sent);
    const legacySecond = lastSnap(legacyWs.sent);
    expect(stableSecond.ents.find((e: any) => e.id === subject.pid)).toBeUndefined();
    expect(stableSecond.keep).toContain(subject.pid);
    expect(legacySecond.ents.find((e: any) => e.id === subject.pid)?.auras[0]).toHaveProperty(
      'rem',
    );
    expect(JSON.stringify(stableSecond).length).toBeLessThan(JSON.stringify(legacySecond).length);
    (stableClient as any).applySnapshot(stableSecond);
    expect(stableClient.entities.get(subject.pid)?.auras[0].remaining).toBeCloseTo(19.95, 5);
  });

  it('uses the recipient capability for spectator self records', () => {
    const server = new GameServer();
    const stableWs = fakeWs();
    const legacyWs = fakeWs();
    const targetWs = fakeWs();
    const stableSpectator = joinServer(server, stableWs, 1, 'StableSpec', 'mage', timerV3);
    const legacySpectator = joinServer(server, legacyWs, 2, 'LegacySpec', 'mage');
    const target = joinServer(server, targetWs, 3, 'Observed', 'mage');
    for (let i = 0; i < 5; i++) server.sim.tick();
    const targetEntity = server.sim.entities.get(target.pid)!;
    targetEntity.auras = [];
    targetEntity.auras.push(testAura('observed_aura', 10));
    targetEntity.cooldowns.set('observed_cast', 5);
    (server as any).enterSpectate(stableSpectator, target);
    (server as any).enterSpectate(legacySpectator, target);
    stableWs.sent.length = 0;
    legacyWs.sent.length = 0;
    broadcast(server);

    const stableSnap = lastSnap(stableWs.sent);
    const legacySnap = lastSnap(legacyWs.sent);
    expect(stableSnap.self.id).toBe(target.pid);
    expect(stableSnap.tw).toBe(STABLE_TIMER_WIRE_VERSION);
    expect(stableSnap.self.auras[0]).toHaveProperty('exp');
    expect(stableSnap.self.cds.observed_cast).toBeCloseTo(server.sim.time + 5, 5);
    expect(legacySnap.self.id).toBe(target.pid);
    expect(legacySnap.tw).toBeUndefined();
    expect(legacySnap.self.auras[0]).toHaveProperty('rem');
    expect(legacySnap.self.cds.observed_cast).toBe(5);
  });

  it('refreshes the negotiated capability on linkdead resume in both directions', () => {
    const server = new GameServer();
    const legacyWs = fakeWs();
    const original = joinServer(server, legacyWs, 1, 'ResumeWire');
    legacyWs.ws.readyState = 3;
    expect(server.socketClosed(original, legacyWs.ws)).toBe(true);

    const stableWs = fakeWs();
    const stableResult = server.join(
      stableWs.ws,
      1,
      1,
      'ResumeWire',
      'warrior',
      null,
      false,
      timerV3,
    );
    if ('error' in stableResult) throw new Error(stableResult.error);
    expect(stableResult).toBe(original);
    expect((stableResult as any).timerWireVersion).toBe(STABLE_TIMER_WIRE_VERSION);
    stableWs.sent.length = 0;
    broadcast(server);
    expect(lastSnap(stableWs.sent).tw).toBe(STABLE_TIMER_WIRE_VERSION);

    stableWs.ws.readyState = 3;
    expect(server.socketClosed(stableResult, stableWs.ws)).toBe(true);
    const fallbackWs = fakeWs();
    const fallback = server.join(fallbackWs.ws, 1, 1, 'ResumeWire', 'warrior', null);
    if ('error' in fallback) throw new Error(fallback.error);
    expect(fallback).toBe(original);
    expect((fallback as any).timerWireVersion).toBe(1);
    fallbackWs.sent.length = 0;
    broadcast(server);
    expect(lastSnap(fallbackWs.sent).tw).toBeUndefined();
  });

  it('falls back to legacy decode solely when the snapshot has no stable marker', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'OldServer', 'mage');
    const player = server.sim.entities.get(session.pid)!;
    player.auras = [];
    player.auras.push(testAura('old_wire', 6));
    player.cooldowns.set('old_cast', 4);
    broadcast(server);
    const first = lastSnap(fc.sent);
    expect(first.tw).toBeUndefined();

    const client = bareClient(session.pid);
    (client as any).applySnapshot(first);
    expect(client.player.auras[0].remaining).toBe(6);
    expect(client.player.cooldowns.get('old_cast')).toBe(4);

    fc.sent.length = 0;
    for (let i = 0; i < 3; i++) server.sim.tick();
    broadcast(server);
    const second = lastSnap(fc.sent);
    expect(second.tw).toBeUndefined();
    (client as any).applySnapshot(second);
    expect(client.player.auras[0].remaining).toBeCloseTo(5.85, 5);
    expect(client.player.cooldowns.get('old_cast')).toBeCloseTo(3.85, 5);
  });

  it('omits stable auras from moving lite records, then sends an explicit remote removal', () => {
    const server = new GameServer();
    const viewerWs = fakeWs();
    const subjectWs = fakeWs();
    const viewer = joinServer(server, viewerWs, 1, 'MovingViewer', 'mage', timerV3);
    const subject = joinServer(server, subjectWs, 2, 'MovingSubject', 'mage');
    const subjectEntity = server.sim.entities.get(subject.pid)!;
    subjectEntity.auras = [testAura('moving_aura', 20)];

    broadcast(server);
    const first = lastSnap(viewerWs.sent);
    const client = bareClient(viewer.pid, { playerClass: 'mage' });
    (client as any).applySnapshot(first);
    expect(client.entities.get(subject.pid)?.auras[0].remaining).toBe(20);

    viewerWs.sent.length = 0;
    server.sim.tick();
    subjectEntity.pos.x += 1;
    subjectEntity.prevPos.x += 1;
    server.sim.grid.update(subjectEntity);
    broadcast(server);
    const moving = lastSnap(viewerWs.sent);
    const lite = moving.ents.find((entity: any) => entity.id === subject.pid);
    expect(lite).toBeDefined();
    expect(lite.k).toBeUndefined();
    expect(lite).not.toHaveProperty('auras');
    (client as any).applySnapshot(moving);
    expect(client.entities.get(subject.pid)?.auras[0].remaining).toBeCloseTo(19.95, 5);

    subjectEntity.auras = [];
    viewerWs.sent.length = 0;
    server.sim.tick();
    broadcast(server);
    const removed = lastSnap(viewerWs.sent);
    const removalRow = removed.ents.find((entity: any) => entity.id === subject.pid);
    expect(removalRow.auras).toEqual([]);
    (client as any).applySnapshot(removed);
    expect(client.entities.get(subject.pid)?.auras).toEqual([]);
  });

  it('retains a remote aura revision across a non-due distance-tier tick', () => {
    const server = new GameServer();
    const viewerWs = fakeWs();
    const subjectWs = fakeWs();
    const viewer = joinServer(server, viewerWs, 1, 'DeferredViewer', 'mage', timerV3);
    const subject = joinServer(server, subjectWs, 2, 'DeferredSubject', 'mage');
    const viewerEntity = server.sim.entities.get(viewer.pid)!;
    const subjectEntity = server.sim.entities.get(subject.pid)!;
    subjectEntity.auras = [testAura('deferred_aura', 20, 2)];
    subjectEntity.pos.x = viewerEntity.pos.x + 60;
    subjectEntity.pos.z = viewerEntity.pos.z;
    subjectEntity.prevPos = { ...subjectEntity.pos };
    server.sim.grid.update(subjectEntity);

    broadcast(server);
    expect(lastSnap(viewerWs.sent).ents.some((entity: any) => entity.id === subject.pid)).toBe(
      true,
    );

    server.sim.tick();
    subjectEntity.auras[0].value = 9;
    viewerWs.sent.length = 0;
    broadcast(server);
    const deferred = lastSnap(viewerWs.sent);
    expect(deferred.ents.find((entity: any) => entity.id === subject.pid)).toBeUndefined();
    expect(deferred.keep).toContain(subject.pid);

    server.sim.tick();
    viewerWs.sent.length = 0;
    broadcast(server);
    const delivered = lastSnap(viewerWs.sent).ents.find((entity: any) => entity.id === subject.pid);
    expect(delivered.k).toBeUndefined();
    expect(delivered.auras[0]).toMatchObject({ id: 'deferred_aura', value: 9 });
  });

  it('eliminates stable aura rebuild churn and aggregate bytes over 160 ticks', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'LongWindow', 'mage');
    const player = server.sim.entities.get(session.pid)!;
    player.auras = [testAura('long_window', 60)];
    const internals = server as any;
    internals.perfDetailActive = true;
    internals.bcBaseSerializes = 0;
    internals.bcLegacySerializes = 0;
    internals.bcStableSerializes = 0;
    let legacyBytes = 0;
    let stableBytes = 0;

    for (let i = 0; i < 160; i++) {
      const legacy = internals.wireCacheFor(player, false);
      const stable = internals.wireCacheFor(player, true);
      legacyBytes += (i === 0 ? legacy.fullJson : legacy.liteJson).length;
      stableBytes += i === 0 ? stable.fullAuraJson.length : `{"keep":[${player.id}]}`.length;
      if (i < 159) server.sim.tick();
    }

    expect(internals.bcBaseSerializes).toBe(160);
    expect(internals.bcLegacySerializes).toBeGreaterThan(150);
    expect(internals.bcStableSerializes).toBe(1);
    expect(internals.wireCache.get(player.id).auraCache.rebuilds).toBe(1);
    expect(stableBytes).toBeLessThan(legacyBytes * 0.35);
  });
});

describe('mount skin identity round trip', () => {
  it.each(['mech_bird', 'chimeglass_tortoise', 'rickshaw_mount', 'goblin_rocket_sled'])(
    'ships %s to another client and clears it on takeoff',
    (skin) => {
      const server = new GameServer();
      const fc = fakeWs();
      const wearer = joinServer(server, fakeWs(), 1, 'Skinned');
      const observer = joinServer(server, fc, 2, 'Observer');
      const rider = server.sim.entities.get(wearer.pid)!;
      wearer.accountCosmetics.mountSkinIds = [skin];
      server.handleMessage(wearer, JSON.stringify({ t: 'cmd', cmd: 'change_mount_skin', skin }));
      expect(rider.mountSkinId).toBe(skin);
      expect(rider.mountKey).toBe('');
      const viewer = bareClient(observer.pid);
      server.sim.tick();
      broadcast(server);
      (viewer as unknown as SnapshotApplier).applySnapshot(lastSnap(fc.sent));
      expect(viewer.entities.get(wearer.pid)?.mountSkinId).toBe(skin);
      server.handleMessage(
        wearer,
        JSON.stringify({ t: 'cmd', cmd: 'change_mount_skin', skin: null }),
      );
      server.sim.tick();
      broadcast(server);
      (viewer as unknown as SnapshotApplier).applySnapshot(lastSnap(fc.sent));
      expect(viewer.entities.get(wearer.pid)?.mountSkinId).toBeNull();
    },
  );
  it.each([...RETIRED_MOUNT_SKIN_IDS])(
    'refuses to wear the retired %s even when the account row grants it',
    (skin) => {
      const server = new GameServer();
      const wearer = joinServer(server, fakeWs(), 1, 'Skinned');
      const rider = server.sim.entities.get(wearer.pid)!;
      wearer.accountCosmetics.mountSkinIds = [skin];
      server.handleMessage(wearer, JSON.stringify({ t: 'cmd', cmd: 'change_mount_skin', skin }));
      expect(rider.mountSkinId).toBeNull();
      expect(server.sim.meta(wearer.pid)?.mountSkinId ?? null).toBeNull();
    },
  );
  // The reported bug, end to end: an alt with Riding and no reins of its own
  // (another character holds them, so the vendor refuses a second set) casts the
  // Summon Mount spell from its own client's spellbook and rides, wearing the
  // account's look on its own client and on a viewer's.
  it('Summon Mount rides without reins, taught and worn over the wire', () => {
    const server = new GameServer();
    const selfFc = fakeWs();
    const viewerFc = fakeWs();
    const wearer = joinServer(server, selfFc, 1, 'Skinned');
    const observer = joinServer(server, viewerFc, 2, 'Observer');
    wearer.accountCosmetics.mountSkinIds = ['rickshaw_mount'];
    const meta = server.sim.meta(wearer.pid)!;
    const self = bareClient(wearer.pid);
    const viewer = bareClient(observer.pid);
    const step = (ticks = 1) => {
      for (let i = 0; i < ticks; i++) {
        server.sim.tick();
        broadcast(server);
        (self as unknown as SnapshotApplier).applySnapshot(lastSnap(selfFc.sent));
        (viewer as unknown as SnapshotApplier).applySnapshot(lastSnap(viewerFc.sent));
      }
    };
    const cast = () =>
      server.handleMessage(
        wearer,
        JSON.stringify({ t: 'cmd', cmd: 'cast', ability: MOUNT_SPELL_ID }),
      );
    const clientKnows = () => self.known.some((k) => k.def.id === MOUNT_SPELL_ID);
    step();
    expect(clientKnows()).toBe(false);
    cast(); // untrained: the server refuses whatever the client sends
    step(40);
    expect(self.entities.get(wearer.pid)!.mountKey).toBe('');

    grantRidingSkill(server.sim.ctx, meta, false);
    step();
    expect(clientKnows()).toBe(true);
    expect(meta.inventory.some((s) => s.itemId.startsWith('reins_'))).toBe(false);
    server.handleMessage(
      wearer,
      JSON.stringify({ t: 'cmd', cmd: 'change_mount_skin', skin: 'rickshaw_mount' }),
    );
    step();
    cast();
    step(40);
    for (const client of [self, viewer]) {
      const rider = client.entities.get(wearer.pid)!;
      expect(rider.mountKey).toBe('valorsteed');
      expect(mountPresentationKey(rider.mountKey, rider.mountSkinId)).toBe('rickshaw_mount');
    }
    cast(); // pressed while riding: dismount
    step();
    expect(self.entities.get(wearer.pid)!.mountKey).toBe('');
  });
  it('shares the identity-update rate limit with other cosmetics', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    try {
      const server = new GameServer();
      const session = joinServer(server, fakeWs(), 1, 'Limiter');
      session.accountCosmetics.mountSkinIds = ['goblin_rocket_sled'];
      const setter = vi.spyOn(server.sim, 'setMountSkin');
      for (let i = 0; i < COSMETIC_OP_BURST + 5; i++) {
        server.handleMessage(
          session,
          JSON.stringify({
            t: 'cmd',
            cmd: 'change_mount_skin',
            skin: i % 2 ? null : 'goblin_rocket_sled',
          }),
        );
      }
      expect(setter).toHaveBeenCalledTimes(COSMETIC_OP_BURST);
    } finally {
      now.mockRestore();
    }
  });
});

describe('World PvP played-time pause wire round-trip', () => {
  it.each(['dead', 'instance'] as const)(
    'mirrors nonzero progress and the %s pause from the authoritative snapshot',
    (pause) => {
      const server = new GameServer();
      const fc = fakeWs();
      const session = joinServer(server, fc, 101, 'Flagbearer');
      const sim = server.sim;
      sim.setPlayerLevel(20, session.pid);
      const player = sim.entities.get(session.pid)!;
      player.pos = { x: 60, y: terrainHeight(60, 700, sim.cfg.seed), z: 700 };
      player.prevPos = { ...player.pos };
      sim.setWorldPvpFlag(true, session.pid);
      expect(sim.players.get(session.pid)!.worldPvp!.flagged).toBe(true);
      sim.players.get(session.pid)!.worldPvp!.rewardTicks = 73 * 60 * 20 + 19;
      const client = bareClient(session.pid);
      if (pause === 'dead') player.dead = true;
      else expect(sim.enterDungeon('hollow_crypt', session.pid)).toBe(true);
      broadcast(server);
      const snap = lastSnap(fc.sent);
      expect(snap.self.wpvp).toMatchObject({
        flagged: true,
        rewardSeconds: 4380,
        rewardPause: pause,
      });
      (client as unknown as SnapshotApplier).applySnapshot(snap);
      expect(client.worldPvpInfo).toEqual(snap.self.wpvp);
      expect(client.worldPvpInfo).toMatchObject({ rewardSeconds: 4380, rewardPause: pause });

      // A later delta clears the paused state without losing the played clock.
      player.dead = false;
      player.pos = { x: 60, y: terrainHeight(60, 700, sim.cfg.seed), z: 700 };
      sim.tickCount += 10; // The existing wpvp wire cadence is twice a second.
      broadcast(server);
      const resumed = lastSnap(fc.sent);
      expect(resumed.self.wpvp).toMatchObject({ rewardSeconds: 4380, rewardPause: null });
      (client as unknown as SnapshotApplier).applySnapshot(resumed);
      expect(client.worldPvpInfo).toEqual(resumed.self.wpvp);
    },
  );
});
