// overworld minimap core (minimap_markers): the delve-vs-overworld discriminator,
// the DISCRIMINATED Marker union per draw kind, the friend/guild/party/stranger
// classification, same-input -> same-output determinism, the ClientWorld-vs-Sim parity
// assertion, and the reused-container allocation budget (the proxy,
// wrapper-level: the per-marker variant objects are rebuilt by design, so only the
// container + reused array reference are the floor).
//
// The in-delve schematic branch is owned by delve_map.ts + delve_map_painter.ts;
// this core models only the overworld branch (minimapMode names the boundary). The
// canvas no-magic-values guard is in tests/minimap_painter.test.ts.

import { describe, expect, it } from 'vitest';
import { FARM_PATCHES } from '../src/sim/content/farm_patches';
import {
  DELVE_X_MIN,
  GATHER_NODES,
  ITEMS,
  QUESTS,
  STATIONS,
  WORLD_QUESTS_BY_ID,
  YUMI_MAZE_X,
  zoneAt,
} from '../src/sim/data';
import { createGroundObject } from '../src/sim/entity';
import { asSiteGrade } from '../src/sim/professions/site_materials';
import { isProfessionQuest } from '../src/sim/quests/ambient_quest_marker';
import { isQuestTurnInNpc } from '../src/sim/types';
import { WORLD_BOSSES, worldBossLockoutId } from '../src/sim/world_boss';
import { STABLE_MAP_NAVIGATION_LANDMARKS } from '../src/ui/map_navigation_landmarks_core';
import {
  createMinimapMarkers,
  FARM_PATCH_MARKER_SIZE,
  FARM_PATCH_MARKER_SIZE_COMPACT,
  MINIMAP_CLIP_INSET,
  type MinimapMarker,
  minimapMode,
  minimapPaintedMarkerClearance,
  minimapSafeCenterRadius,
  minimapWorldObjectiveMarkerAt,
  minimapWorldQuestMarkerAt,
} from '../src/ui/minimap_markers';
import type { IWorld } from '../src/world_api';
import { assertAllocationStable } from './util/alloc_probe';

// A real quest whose giver is also a turn-in npc, so a single npc can carry both the
// 'available' ('!') and 'ready' ('?') glyph branches against real content.
function requireQuestWithGiver() {
  const quest = Object.values(QUESTS).find((q) => q.giverNpcId && !isProfessionQuest(q));
  if (!quest) throw new Error('expected a quest with a giverNpcId');
  return quest;
}
function requireReadyQuest() {
  const quest = Object.values(QUESTS).find(
    (q) => q.giverNpcId && isQuestTurnInNpc(q, q.giverNpcId),
  );
  if (!quest) throw new Error('expected a quest whose giver is also a turn-in npc');
  return quest;
}
const GIVER_QUEST = requireQuestWithGiver();
const READY_QUEST = requireReadyQuest();

const S = 162;
const PPY = 1.7; // base scale at zoom 1
// An overworld player z (delve positions are x in the delve band; x = 0 is overworld).
const PZ = 100;

it('hides other owners vault markers unless they are in the current party', () => {
  const world = makeWorld('sim');
  const portal = createGroundObject(9000, '', 'Hoard', { x: 1, y: 0, z: PZ });
  portal.templateId = 'hoard_entrance';
  portal.vaultOwnerPid = 2;
  world.entities.set(portal.id, portal);
  const shown = () =>
    buildMarkers(world).some(
      (marker) => marker.kind === 'semantic-object' && marker.semantic.kind === 'hoard-entrance',
    );
  expect(shown()).toBe(false);
  portal.vaultOwnerPid = 5;
  expect(shown()).toBe(true);
  portal.vaultOwnerPid = world.player.id;
  expect(shown()).toBe(true);
});

// One scenario as plain construction. `shape` toggles between a "Sim-shaped" stub
// carrying sim-only junk fields the core must ignore and a lean "ClientWorld-mirror"
// stub, so decision-15 parity is a real two-shape assertion.
function makeWorld(shape: 'sim' | 'client'): IWorld {
  const junk = shape === 'sim' ? { hp: 100, maxHp: 100, castingAbility: null } : {};
  const ent = (over: Record<string, unknown>) => ({
    dead: false,
    hostile: false,
    lootable: false,
    aggroTargetId: null,
    questIds: [],
    templateId: '',
    ...junk,
    ...over,
  });
  const player = ent({ id: 1, kind: 'player', name: 'Me', pos: { x: 0, z: PZ }, facing: 0.5 });
  const entities = new Map<number, unknown>([
    [1, player],
    [2, ent({ id: 2, kind: 'player', name: 'Friend', pos: { x: 5, z: PZ } })],
    [3, ent({ id: 3, kind: 'player', name: 'Guild', pos: { x: -5, z: PZ } })],
    [4, ent({ id: 4, kind: 'player', name: 'Nobody', pos: { x: 6, z: PZ } })],
    // id 5 is a party member too: the entity loop must SKIP it (party loop draws it).
    [5, ent({ id: 5, kind: 'player', name: 'Mate', pos: { x: 7, z: PZ } })],
    [
      6,
      ent({
        id: 6,
        kind: 'npc',
        name: 'Giver',
        templateId: GIVER_QUEST.giverNpcId,
        questIds: [GIVER_QUEST.id],
        pos: { x: 8, z: PZ },
      }),
    ],
    [8, ent({ id: 8, kind: 'npc', name: 'Quiet', questIds: [], pos: { x: 9, z: PZ } })],
    [9, ent({ id: 9, kind: 'object', templateId: 'dungeon_door', pos: { x: 10, z: PZ } })],
    [10, ent({ id: 10, kind: 'object', lootable: true, pos: { x: 11, z: PZ } })],
    [11, ent({ id: 11, kind: 'mob', hostile: true, aggroTargetId: 1, pos: { x: 12, z: PZ } })],
    [12, ent({ id: 12, kind: 'mob', hostile: true, aggroTargetId: null, pos: { x: 13, z: PZ } })],
    // A corpse holding ordinary loot for the viewer: untapped, so the shared
    // pool is open to everyone (the mob-loot marker keys on WHAT THIS VIEWER
    // MAY TAKE, never on the lootable flag alone, which a harvest-only body
    // keeps true through its grace window).
    [
      13,
      ent({
        id: 13,
        kind: 'mob',
        hostile: true,
        dead: true,
        lootable: true,
        loot: { copper: 4, items: [] },
        tappedById: null,
        harvestClaimedBy: null,
        pos: { x: 14, z: PZ },
      }),
    ],
    // far beyond the rim -> culled.
    [14, ent({ id: 14, kind: 'mob', hostile: true, pos: { x: 80, z: PZ } })],
    [15, ent({ id: 15, kind: 'object', templateId: 'dungeon_exit', pos: { x: 15, z: PZ } })],
    [
      17,
      ent({ id: 17, kind: 'object', templateId: 'mailbox', lootable: true, pos: { x: 16, z: PZ } }),
    ],
    [
      18,
      ent({
        id: 18,
        kind: 'object',
        templateId: 'noticeboard_eastbrook',
        lootable: true,
        pos: { x: 17, z: PZ },
      }),
    ],
  ]);
  const partyInfo = {
    leader: 1,
    raid: false,
    members: [
      { pid: 1, cls: 'warrior', dead: 0, x: 0, z: PZ }, // self, skipped
      { pid: 5, cls: 'mage', dead: 0, x: 7, z: PZ }, // on-map disc, alive (pip)
      { pid: 16, cls: 'priest', dead: 1, x: 0, z: PZ + 80 }, // off-map arrow, dead
    ],
  };
  const socialInfo = {
    friends: [
      { id: 20, name: 'Friend', online: true },
      { id: 21, name: 'Offline', online: false },
    ],
    blocks: [],
    guild: { id: 1, name: 'G', rank: 'member', members: [{ id: 22, name: 'Guild', online: true }] },
  };
  return {
    player,
    entities,
    partyInfo,
    socialInfo,
    delveRun: null,
    cfg: { seed: 42, playerClass: 'warrior' },
    playerId: 1,
    stationPlacements: STATIONS,
    farmPatches: [],
    questState: (q: string) => (q === GIVER_QUEST.id ? 'available' : 'unavailable'),
    // The gather-node reads. This scenario is not about gathering, but the core
    // consults both members for any node inside the rim, and whether one IS
    // inside the rim is a fact about world content, not about this fixture. It
    // used to carry neither member and passed only because no node happened to
    // sit near (0, PZ); the moment one did, every test in this file threw on
    // `inventory is not iterable`. Supplying them makes the fixture answer for
    // itself whatever the map looks like.
    inventory: [],
    nodeHarvestableByMe: () => true,
    raidLockouts: () => [],
    worldBossActive: () => false,
    // The quest-marker inputs both worlds expose (the phase 23 classifier):
    // questsDone always, and the crafting identity whose cadenceBlockedQuests
    // mirror drives the cooldown variant. The sim shape carries a fuller
    // identity; the client shape only what the cprof mirror guarantees.
    questsDone: new Set<string>(),
    // The viewer's own quest log, which both worlds expose: the object-loot branch
    // consults it so a quest collectable the viewer cannot take draws no blip.
    questLog: new Map(),
    craftingIdentity:
      shape === 'sim'
        ? { version: 1, synced: true, attunedPairs: [], cadenceBlockedQuests: [] }
        : { version: 1, synced: false, cadenceBlockedQuests: [] },
  } as unknown as IWorld;
}

function buildMarkers(world: IWorld): MinimapMarker[] {
  // Snapshot to a fresh array (the core reuses its container) so callers can compare.
  return createMinimapMarkers()
    .build(world, S, PPY)
    .markers.map((m) => ({ ...m }));
}

describe('minimapMode (delve vs overworld discriminator)', () => {
  it('returns overworld for an overworld position with no run (both shapes)', () => {
    expect(minimapMode(makeWorld('sim'))).toBe('overworld');
    expect(minimapMode(makeWorld('client'))).toBe('overworld');
  });

  it('returns delve when the player is in a delve band with an active run', () => {
    const w = makeWorld('client') as unknown as {
      player: { pos: { x: number } };
      delveRun: unknown;
    };
    w.player.pos.x = DELVE_X_MIN + 200; // a delve-band x
    w.delveRun = {
      delveId: 'd',
      modules: ['m'],
      moduleIndex: 0,
      origin: { x: DELVE_X_MIN + 200, z: 0 },
    };
    expect(minimapMode(w as unknown as IWorld)).toBe('delve');
  });

  it('returns yumiMaze anywhere in the Protect Yumi band, run or not', () => {
    const w = makeWorld('client') as unknown as { player: { pos: { x: number } } };
    // Read the band from data.ts: the grid world relocated every instance band onto
    // the far-east instance plane, so a literal x here would rot on the next move.
    w.player.pos.x = YUMI_MAZE_X;
    expect(minimapMode(w as unknown as IWorld)).toBe('yumiMaze');
  });
});

describe('createMinimapMarkers: the discriminated union per draw kind', () => {
  it.each(['sim', 'client'] as const)(
    'centers the glider emblem on its instructor (%s)',
    (shape) => {
      const world = makeWorld(shape);
      world.player.level = 20;
      world.player.pos.x = 203;
      world.player.pos.z = 557;
      Object.assign(world, { worldQuestCycle: '2026-08-31', worldQuestLog: new Map() });
      const model = buildMarkers(world);
      const marker = model.find(
        (entry) => entry.kind === 'world-quest' && entry.questId === 'wq_galecrest_slalom',
      );
      expect(marker).toMatchObject({ mx: S / 2, my: S / 2 });
    },
  );
  it('shows a nearby available world quest as a hit-testable small marker', () => {
    const quest = WORLD_QUESTS_BY_ID.wq_eastbrook_bandits;
    const world = makeWorld('sim') as unknown as {
      player: { level: number; pos: { x: number; z: number } };
      worldQuestCycle: string;
      worldQuestLog: ReadonlyMap<string, never>;
    };
    world.player.level = quest.minLevel;
    world.player.pos.x = quest.area.x;
    world.player.pos.z = quest.area.z;
    world.worldQuestCycle = '2026-08-31';
    world.worldQuestLog = new Map<string, never>();

    const markers = buildMarkers(world as unknown as IWorld);
    const marker = markers.find((candidate) => candidate.kind === 'world-quest');
    expect(marker).toMatchObject({ questId: quest.id, zoneId: quest.zoneId, state: 'available' });
    if (marker?.kind !== 'world-quest') throw new Error('missing world quest marker');
    expect(minimapWorldQuestMarkerAt(markers, marker.mx, marker.my, 10)).toBe(marker);
  });

  it('pins the icon to the rim before entry when the objective area is approaching', () => {
    const quest = WORLD_QUESTS_BY_ID.wq_eastbrook_bandits;
    const world = makeWorld('client') as unknown as {
      player: { level: number; pos: { x: number; z: number } };
      worldQuestCycle: string;
      worldQuestLog: ReadonlyMap<string, never>;
    };
    world.player.level = quest.minLevel;
    world.player.pos.x = quest.area.x + quest.area.radius + 25;
    world.player.pos.z = quest.area.z;
    world.worldQuestCycle = '2026-08-31';
    world.worldQuestLog = new Map<string, never>();

    const marker = buildMarkers(world as unknown as IWorld).find(
      (candidate) => candidate.kind === 'world-quest',
    );
    expect(marker).toMatchObject({ questId: quest.id, state: 'available' });
    if (marker?.kind !== 'world-quest') throw new Error('missing rim marker');
    expect(Math.hypot(marker.mx - S / 2, marker.my - S / 2)).toBeCloseTo(
      minimapSafeCenterRadius(S, 7),
      5,
    );
  });

  it('hides below-level, completed, practice replay, inactive-rotation, and distant world quests', () => {
    const quest = WORLD_QUESTS_BY_ID.wq_eastbrook_bandits;
    const world = makeWorld('sim') as unknown as {
      player: { level: number; pos: { x: number; z: number } };
      worldQuestCycle: string;
      worldQuestLog: ReadonlyMap<
        string,
        { questId: string; count: number; state: string; practiceOnly?: boolean }
      >;
    };
    const worldQuestMarkers = () =>
      buildMarkers(world as unknown as IWorld).filter((marker) => marker.kind === 'world-quest');
    world.player.pos.x = quest.area.x;
    world.player.pos.z = quest.area.z;
    world.worldQuestCycle = '2026-08-31';

    world.player.level = quest.minLevel - 1;
    world.worldQuestLog = new Map();
    expect(worldQuestMarkers()).toEqual([]);

    world.player.level = quest.minLevel;
    world.worldQuestLog = new Map([
      [quest.id, { questId: quest.id, count: quest.count, state: 'completed' }],
    ]);
    expect(worldQuestMarkers()).toEqual([]);

    world.worldQuestLog = new Map([
      [quest.id, { questId: quest.id, count: 0, state: 'active', practiceOnly: true }],
    ]);
    expect(worldQuestMarkers()).toEqual([]);

    world.worldQuestCycle = '2026-09-03';
    world.worldQuestLog = new Map();
    expect(worldQuestMarkers()).toEqual([]);

    world.worldQuestCycle = '2026-08-31';
    world.player.pos.x = quest.area.x + quest.area.radius + 1_000;
    expect(worldQuestMarkers()).toEqual([]);
  });

  it.each(['sim', 'client'] as const)(
    'shows the rerolled-in quest in place of the one it replaced (%s)',
    (shape) => {
      const replaced = WORLD_QUESTS_BY_ID.wq_eastbrook_bandits;
      const replacement = WORLD_QUESTS_BY_ID.wq_eastbrook_calligraphy;
      const world = makeWorld(shape) as unknown as {
        player: { level: number; pos: { x: number; z: number } };
        worldQuestCycle: string;
        worldQuestLog: ReadonlyMap<string, never>;
        worldQuestReplacements: Readonly<Record<string, string>>;
      };
      world.player.level = 20;
      world.worldQuestCycle = '2026-08-31';
      world.worldQuestLog = new Map<string, never>();
      world.worldQuestReplacements = { [replaced.id]: replacement.id };
      const questIds = () =>
        buildMarkers(world as unknown as IWorld).flatMap((marker) =>
          marker.kind === 'world-quest' ? [marker.questId] : [],
        );

      world.player.pos.x = replacement.area.x;
      world.player.pos.z = replacement.area.z;
      expect(questIds()).toContain(replacement.id);
      world.player.pos.x = replaced.area.x;
      world.player.pos.z = replaced.area.z;
      expect(questIds()).not.toContain(replaced.id);
    },
  );

  it('shows the rerolled replacement instead of the rotation quest it replaced', () => {
    const rotated = WORLD_QUESTS_BY_ID.wq_eastbrook_bandits;
    const replacement = WORLD_QUESTS_BY_ID.wq_eastbrook_boars;
    const world = makeWorld('client') as unknown as {
      player: { level: number; pos: { x: number; z: number } };
      worldQuestCycle: string;
      worldQuestLog: ReadonlyMap<string, never>;
      worldQuestReplacements: Readonly<Record<string, string>>;
    };
    const worldQuestIds = () =>
      buildMarkers(world as unknown as IWorld).flatMap((marker) =>
        marker.kind === 'world-quest' ? [marker.questId] : [],
      );
    world.player.level = Math.max(rotated.minLevel, replacement.minLevel);
    world.worldQuestCycle = '2026-08-31';
    world.worldQuestLog = new Map<string, never>();
    world.worldQuestReplacements = { [rotated.id]: replacement.id };

    world.player.pos.x = replacement.area.x;
    world.player.pos.z = replacement.area.z;
    expect(worldQuestIds()).toContain(replacement.id);
    world.player.pos.x = rotated.area.x;
    world.player.pos.z = rotated.area.z;
    expect(worldQuestIds()).not.toContain(rotated.id);
  });

  it('marks an entered objective active while keeping the same small emblem', () => {
    const quest = WORLD_QUESTS_BY_ID.wq_eastbrook_bandits;
    const world = makeWorld('client') as unknown as {
      player: { level: number; pos: { x: number; z: number } };
      worldQuestCycle: string;
      worldQuestLog: ReadonlyMap<string, { questId: string; count: number; state: string }>;
    };
    world.player.level = quest.minLevel;
    world.player.pos.x = quest.area.x;
    world.player.pos.z = quest.area.z;
    world.worldQuestCycle = '2026-08-31';
    world.worldQuestLog = new Map([[quest.id, { questId: quest.id, count: 1, state: 'active' }]]);

    expect(
      buildMarkers(world as unknown as IWorld).find((marker) => marker.kind === 'world-quest'),
    ).toMatchObject({ questId: quest.id, state: 'active' });
  });

  it('shows the fixed world boss as a hit-testable objective until its loot lockout lands', () => {
    const boss = WORLD_BOSSES[0];
    const world = makeWorld('sim') as unknown as {
      player: { pos: { x: number; z: number } };
      raidLockouts(): Array<{ id: string; msRemaining: number }>;
      worldBossActive(bossId: string): boolean;
    };
    world.player.pos.x = boss.pos.x;
    world.player.pos.z = boss.pos.z;
    world.raidLockouts = () => [];
    world.worldBossActive = (bossId) => bossId === boss.templateId;

    const markers = buildMarkers(world as unknown as IWorld);
    const marker = markers.find((candidate) => candidate.kind === 'world-boss');
    expect(marker).toMatchObject({
      bossId: boss.templateId,
      zoneId: zoneAt(boss.pos.x, boss.pos.z).id,
    });
    if (marker?.kind !== 'world-boss') throw new Error('missing world boss marker');
    expect(minimapWorldObjectiveMarkerAt(markers, marker.mx, marker.my, 10)).toBe(marker);

    world.raidLockouts = () => [{ id: worldBossLockoutId(boss.templateId), msRemaining: 60_000 }];
    expect(
      buildMarkers(world as unknown as IWorld).filter(
        (candidate) => candidate.kind === 'world-boss',
      ),
    ).toEqual([]);

    world.raidLockouts = () => [];
    world.worldBossActive = () => false;
    expect(
      buildMarkers(world as unknown as IWorld).filter(
        (candidate) => candidate.kind === 'world-boss',
      ),
    ).toEqual([]);
  });
  it('keeps a painted marker full-corner-safe at the circular clip in both profiles', () => {
    for (const size of [16, 18, 20, 22, 24, 26]) {
      const clearance = minimapPaintedMarkerClearance(size);
      const centerRadius = minimapSafeCenterRadius(S, clearance);
      const outerCornerRadius = centerRadius + clearance;
      expect(outerCornerRadius).toBeLessThanOrEqual(S / 2 - MINIMAP_CLIP_INSET);
    }
  });

  it.each([
    {
      profile: 'standard' as const,
      guild: { radius: 3.5, outline: 1.5 },
      loot: { radius: 4, shoulder: 1, outline: 1.25 },
      aggro: { radius: 3.5, outline: 1.25 },
      arrow: { tip: 6, back: -4, halfY: 4.5, outline: 1.5 },
    },
    {
      profile: 'compact' as const,
      guild: { radius: 5.25, outline: 2 },
      loot: { radius: 6, shoulder: 1.5, outline: 1.75 },
      aggro: { radius: 5.25, outline: 1.75 },
      arrow: { tip: 9, back: -6, halfY: 6.75, outline: 2 },
    },
  ])(
    'contains every sharp outlined $profile silhouette, including its true miter apex',
    ({ profile, guild, loot, aggro, arrow }) => {
      const clipRadius = S / 2 - MINIMAP_CLIP_INSET;
      const diamondClearance = (radius: number, outline: number) =>
        radius + (outline / 2) * Math.SQRT2;
      const sparkClearance = (radius: number, shoulder: number, outline: number) =>
        radius + (outline / 2) * (Math.hypot(shoulder, radius - shoulder) / shoulder);
      const arrowClearance =
        arrow.tip +
        (arrow.outline / 2) * (Math.hypot(arrow.tip - arrow.back, arrow.halfY) / arrow.halfY);
      const specs = [
        { id: 3, kind: 'ally' as const, clearance: diamondClearance(guild.radius, guild.outline) },
        {
          id: 10,
          kind: 'object-loot' as const,
          clearance: sparkClearance(loot.radius, loot.shoulder, loot.outline),
        },
        { id: 11, kind: 'mob' as const, clearance: diamondClearance(aggro.radius, aggro.outline) },
      ];

      for (const spec of specs) {
        const world = makeWorld('client') as unknown as {
          player: { id: number; pos: { x: number; z: number } };
          entities: Map<number, { id: number; pos: { x: number; z: number } }>;
          stationPlacements: unknown[];
          partyInfo: null;
        };
        const target = world.entities.get(spec.id);
        if (!target) throw new Error(`expected seeded marker entity ${spec.id}`);
        world.entities = new Map([
          [world.player.id, world.player],
          [target.id, target],
        ]);
        world.stationPlacements = [];
        world.partyInfo = null;

        const safeCenter = clipRadius - spec.clearance;
        target.pos.x = world.player.pos.x - (safeCenter + 0.01);
        target.pos.z = world.player.pos.z;
        expect(
          createMinimapMarkers()
            .build(world as unknown as IWorld, S, 1, profile)
            .markers.some((marker) => marker.kind === spec.kind),
          `${profile} ${spec.kind} must reject a center whose miter crosses the clip`,
        ).toBe(false);

        target.pos.x = world.player.pos.x - (safeCenter - 0.01);
        const marker = createMinimapMarkers()
          .build(world as unknown as IWorld, S, 1, profile)
          .markers.find((candidate) => candidate.kind === spec.kind);
        expect(marker, `${profile} ${spec.kind} just inside the safe center`).toBeDefined();
        if (!marker) continue;
        expect(
          Math.hypot(marker.mx - S / 2, marker.my - S / 2) + spec.clearance,
        ).toBeLessThanOrEqual(clipRadius);
      }

      const partyWorld = makeWorld('client') as unknown as {
        player: { id: number; pos: { x: number; z: number } };
        entities: Map<number, unknown>;
        stationPlacements: unknown[];
        partyInfo: {
          leader: number;
          raid: boolean;
          members: Array<{ pid: number; cls: string; dead: number; x: number; z: number }>;
        };
      };
      partyWorld.entities = new Map([[partyWorld.player.id, partyWorld.player]]);
      partyWorld.stationPlacements = [];
      partyWorld.partyInfo = {
        leader: partyWorld.player.id,
        raid: false,
        members: [
          {
            pid: partyWorld.player.id,
            cls: 'warrior',
            dead: 0,
            x: partyWorld.player.pos.x,
            z: partyWorld.player.pos.z,
          },
          {
            pid: 99,
            cls: 'priest',
            dead: 0,
            x: partyWorld.player.pos.x - 1000,
            z: partyWorld.player.pos.z,
          },
        ],
      };
      const partyArrow = createMinimapMarkers()
        .build(partyWorld as unknown as IWorld, S, 1, profile)
        .markers.find(
          (marker): marker is Extract<MinimapMarker, { kind: 'party-arrow' }> =>
            marker.kind === 'party-arrow',
        );
      expect(partyArrow).toBeDefined();
      if (partyArrow) {
        expect(
          Math.hypot(partyArrow.mx - S / 2, partyArrow.my - S / 2) + arrowClearance,
        ).toBeCloseTo(clipRadius, 8);
      }
    },
  );

  it('uses the compact quest footprint when deciding whether a rim NPC can draw', () => {
    const world = makeWorld('client');
    const player = world.player;
    const giver = world.entities.get(6);
    if (!giver) throw new Error('expected quest giver fixture');
    world.entities = new Map([
      [player.id, player],
      [giver.id, giver],
    ]);
    Object.defineProperty(world, 'stationPlacements', { value: [] });
    // 62 backing pixels from center: the 20px standard quest art fits, but
    // the 26px compact art would cross the 79px circular clip at its corner.
    giver.pos.x = -62 / PPY;
    giver.pos.z = PZ;
    const core = createMinimapMarkers();
    expect(
      core
        .build(world as unknown as IWorld, S, PPY, 'standard')
        .markers.some((marker) => marker.kind === 'npc'),
    ).toBe(true);
    expect(
      core
        .build(world as unknown as IWorld, S, PPY, 'compact')
        .markers.some((marker) => marker.kind === 'npc'),
    ).toBe(false);
  });

  it('emits exactly the expected kinds, classifies friend/guild, and skips party + stranger', () => {
    const markers = buildMarkers(makeWorld('sim'));
    const kinds = markers.map((m) => m.kind);
    // Dungeon portals and mailbox/noticeboard services paint first, then ally (friend), ally (guild), object-loot, mob(aggro), mob,
    // mob-loot, party-disc (pid 5), party-arrow
    // (pid 16), quest NPCs, player. The stranger
    // (id 4) and the party member (id 5) produce NO entity-loop marker; id 14 is culled.
    //
    // Gather nodes are content, not fixture: on this stage (trees on sites, ore and
    // herbs static) none stands with its full ready raster inside the clip, so no
    // gather-node marker paints here (the locked-dimension suite below stages its
    // own). Static map paintings precede
    // every live entity marker, and the navigation stack remains above both,
    // which is why the whole ordered sequence is asserted rather than a subset.
    expect(kinds).toEqual([
      'portal',
      'portal',
      'service',
      'service',
      'ally',
      'ally',
      'object-loot',
      'mob',
      'mob',
      'mob-loot',
      'party-disc',
      'party-arrow',
      'npc',
      'npc',
      'player',
    ]);
    const allies = markers.filter((m) => m.kind === 'ally') as Extract<
      MinimapMarker,
      { kind: 'ally' }
    >[];
    expect(allies.map((a) => a.ally)).toEqual(['friend', 'guild']);
  });

  it('marks only ONLINE guildmates: a guildmate hiding their presence gets no diamond', () => {
    // server/presence_privacy.ts: a hidden guildmate arrives offline in the
    // roster, and the minimap must not track them through walls anyway.
    const world = makeWorld('sim') as unknown as {
      socialInfo: { guild: { members: { online: boolean }[] } };
    };
    world.socialInfo.guild.members[0].online = false;
    const allies = buildMarkers(world as never).filter((m) => m.kind === 'ally') as Extract<
      MinimapMarker,
      { kind: 'ally' }
    >[];
    expect(allies.map((a) => a.ally)).toEqual(['friend']);
  });

  it('drops the object-loot blip for a quest collectable the viewer is not on the quest for', () => {
    // Same gate the renderer uses to withhold the 3D view (isQuestGatedGroundObjectHidden):
    // an off-quest sparkle is not in the scene, so a blip would point at empty ground.
    // Entity 10 is the plain lootable object; giving it a real collect item id moves it
    // behind the gate, and taking the quest brings the blip back.
    const world = makeWorld('sim') as unknown as {
      entities: Map<number, { objectItemId: string }>;
      questLog: Map<string, { questId: string; counts: number[]; state: string }>;
    };
    const obj = world.entities.get(10);
    if (!obj) throw new Error('expected the seeded lootable object');
    obj.objectItemId = 'supply_crate';
    const questId = ITEMS.supply_crate?.questId;
    if (!questId) throw new Error('expected supply_crate to name its quest');

    const hidden = buildMarkers(world as unknown as IWorld);
    expect(hidden.some((m) => m.kind === 'object-loot')).toBe(false);

    world.questLog.set(questId, { questId, counts: [0], state: 'active' });
    const shown = buildMarkers(world as unknown as IWorld);
    expect(shown.some((m) => m.kind === 'object-loot')).toBe(true);
  });

  it('marks the aggroed mob and the available-quest npc glyph', () => {
    const markers = buildMarkers(makeWorld('sim'));
    const mobs = markers.filter((m) => m.kind === 'mob') as Extract<
      MinimapMarker,
      { kind: 'mob' }
    >[];
    expect(mobs.map((m) => m.aggro)).toEqual([true, false]);
    const npcs = markers.filter((m) => m.kind === 'npc') as Extract<
      MinimapMarker,
      { kind: 'npc' }
    >[];
    // The giver has an available (not ready) quest -> '!'; the quiet npc -> '•'.
    expect(npcs.map((n) => n.glyph)).toEqual(['!', '•']);
    // The marker variant behind each glyph: gold first-offer, neutral none.
    expect(npcs.map((n) => n.marker)).toEqual(['available', 'none']);
  });

  it('never presents friendly summons or their bodies as hostile minimap markers', () => {
    const world = makeWorld('sim') as unknown as {
      entities: Map<number, Record<string, unknown>>;
    };
    world.entities.set(30, {
      id: 30,
      kind: 'mob',
      hostile: false,
      ownerId: 1,
      dead: false,
      lootable: false,
      aggroTargetId: null,
      pos: { x: 12, z: PZ },
    });
    world.entities.set(31, {
      id: 31,
      kind: 'mob',
      hostile: false,
      ownerId: 1,
      dead: true,
      lootable: true,
      aggroTargetId: null,
      pos: { x: 14, z: PZ },
    });

    const markers = buildMarkers(world as unknown as IWorld);
    expect(markers.filter((marker) => marker.kind === 'mob')).toHaveLength(2);
    expect(markers.filter((marker) => marker.kind === 'mob-loot')).toHaveLength(1);
  });

  describe('the corpse marker distinguishes ordinary loot from an open harvest', () => {
    // forest_wolf carries mapped componentTags: harvestable while unclaimed.
    // The seeded corpse (id 13) is re-shaped per case; every other seeded
    // marker is unaffected, so the kinds list is filtered to the two corpse
    // markers.
    type CorpseShape = {
      templateId: string;
      loot: { copper: number; items: unknown[] } | null;
      tappedById: number | null;
      lootFfaTimer?: number;
      harvestClaimedBy: number | null;
      ownerId?: number | null;
      corpseTimer?: number;
    };
    function corpseMarkers(shape: Partial<CorpseShape>, partyPids?: number[]) {
      const world = makeWorld('sim') as unknown as {
        entities: Map<number, Record<string, unknown>>;
        partyInfo: { members: { pid: number }[] } | null;
      };
      const body = world.entities.get(13);
      if (!body) throw new Error('expected the seeded corpse');
      Object.assign(body, shape);
      if (partyPids) world.partyInfo = { members: partyPids.map((pid) => ({ pid })) };
      return buildMarkers(world as unknown as IWorld)
        .map((m) => m.kind)
        .filter((kind) => kind === 'mob-loot' || kind === 'mob-harvest');
    }

    it('keeps the loot square while ordinary loot remains, even with the harvest open', () => {
      expect(corpseMarkers({ templateId: 'forest_wolf', loot: { copper: 4, items: [] } })).toEqual([
        'mob-loot',
      ]);
    });

    it('swaps to the harvest marker on a harvest-only body, and drops it once claimed', () => {
      expect(corpseMarkers({ templateId: 'forest_wolf', loot: null })).toEqual(['mob-harvest']);
      expect(corpseMarkers({ templateId: 'forest_wolf', loot: null, harvestClaimedBy: 9 })).toEqual(
        [],
      );
    });

    it("never advertises a stranger's owner-locked loot as mine", () => {
      const locked = {
        loot: { copper: 4, items: [] },
        tappedById: 9,
        lootFfaTimer: 60,
        harvestClaimedBy: 9,
      };
      expect(corpseMarkers(locked)).toEqual([]);
      // The lock lapses into FFA: the square returns.
      expect(corpseMarkers({ ...locked, lootFfaTimer: 0 })).toEqual(['mob-loot']);
      // A party mate's tap reads as mine through the viewer roster.
      expect(corpseMarkers({ ...locked, tappedById: 5 }, [1, 5])).toEqual(['mob-loot']);
    });

    it('shows neither marker for an owned pet body or an expired body', () => {
      expect(corpseMarkers({ ownerId: 1, loot: { copper: 4, items: [] } })).toEqual([]);
      expect(corpseMarkers({ corpseTimer: 0, loot: { copper: 4, items: [] } })).toEqual([]);
    });
  });

  it('preserves each gathering node type for the painter', () => {
    // Site nodes move, so the live list (IWorld.gatherNodes) is staged: one standing
    // vein, tree and herb patch beside the viewer, in that order.
    const world = makeWorld('sim');
    const near = (type: 'ore' | 'wood' | 'herb', dx: number, dz: number) => {
      const row = GATHER_NODES.find((n) => n.type === type)!;
      return { ...row, pos: { x: world.player.pos.x + dx, z: world.player.pos.z + dz } };
    };
    (world as unknown as { gatherNodes: unknown }).gatherNodes = [
      near('ore', 6, 0),
      near('wood', 0, 6),
      near('herb', -6, 0),
    ];
    const nodes = buildMarkers(world).filter((marker) => marker.kind === 'gather-node');

    expect(nodes.map((node) => node.type)).toEqual(['ore', 'wood', 'herb']);
  });

  it('separates dungeon directions and civic services from generic loot', () => {
    const markers = buildMarkers(makeWorld('sim'));
    expect(
      markers.filter((marker) => marker.kind === 'portal').map((marker) => marker.portal),
    ).toEqual(['dungeon-entrance', 'dungeon-exit']);
    expect(
      markers.filter((marker) => marker.kind === 'service').map((marker) => marker.service),
    ).toEqual(['mailbox', 'noticeboard']);
    expect(markers.filter((marker) => marker.kind === 'object-loot')).toHaveLength(1);
  });

  it('keeps a reconnected owner vault portal on the minimap through the character resolver', () => {
    const world = makeWorld('client') as unknown as {
      player: { id: number; pos: { x: number; z: number } };
      playerId: number;
      partyInfo: null;
      characterId?: number;
      entities: Map<number, unknown>;
    };
    world.player.id = 20;
    world.playerId = 20;
    world.partyInfo = null;
    const portal = {
      id: 2,
      kind: 'object',
      templateId: 'hoard_entrance',
      lootable: true,
      vaultOwnerPid: 10,
      vaultOwnerCharacterId: 701,
      pos: { x: 1, z: PZ },
    };
    world.entities = new Map<number, unknown>([
      [20, world.player],
      [2, portal],
    ]);
    const hoardMarkers = () =>
      buildMarkers(world as unknown as IWorld).filter(
        (marker): marker is Extract<MinimapMarker, { kind: 'semantic-object' }> =>
          marker.kind === 'semantic-object' && marker.semantic.kind === 'hoard-entrance',
      );

    world.characterId = undefined;
    expect(hoardMarkers()).toEqual([]);
    world.characterId = 701;
    expect(hoardMarkers()).toHaveLength(1);
  });

  it('classifies rift and delve rewards before generic loot, then draw-orders navigation above rewards', () => {
    const world = makeWorld('client') as unknown as {
      player: { id: number; pos: { x: number; z: number } };
      entities: Map<number, unknown>;
      delveRun: {
        exitPortalOpen: boolean;
        bountiful: boolean;
        rite: { phase: 'input' };
      };
    };
    const player = world.entities.get(world.player.id);
    if (!player) throw new Error('expected the seeded player');
    const at = (id: number, templateId: string, x: number, extra: Record<string, unknown> = {}) =>
      [
        id,
        {
          id,
          kind: 'object',
          templateId,
          lootable: true,
          pos: { x, z: PZ },
          ...extra,
        },
      ] as const;
    world.entities = new Map<number, unknown>([
      [world.player.id, player],
      // Deliberately interleave source order. The output must group rewards
      // before navigation without sorting or weakening the radial cull.
      at(29, 'hoard_entrance', 1),
      at(30, 'rift_descent', 2),
      at(31, 'rift_treasure', 3),
      at(32, 'rift_exit', 4, { riftTier: 'S' }),
      at(33, 'rift_locked_chest', 5),
      at(34, 'rift_beacon', 6, { lootable: false }),
      at(35, 'delve_module_exit', 7),
      at(36, 'delve_locked_chest', 8),
      at(37, 'delve_surface_exit', 9),
      at(39, 'rift_pylon_lit', 10),
      // A recognized reward beyond the established rim remains culled.
      at(38, 'rift_treasure_open', 80),
    ]);
    world.delveRun = { exitPortalOpen: true, bountiful: true, rite: { phase: 'input' } };

    const markers = buildMarkers(world as unknown as IWorld);
    const semantic = markers.filter(
      (marker): marker is Extract<MinimapMarker, { kind: 'semantic-object' }> =>
        marker.kind === 'semantic-object',
    );
    expect(semantic.map((marker) => marker.semantic)).toEqual([
      { kind: 'rift-mechanic', mechanic: 'pylon', state: 'lit' },
      { kind: 'rift-reward', reward: 'treasure', state: 'available' },
      { kind: 'rift-reward', reward: 'cache', state: 'locked' },
      { kind: 'delve-reward', reward: 'cache', state: 'locked', bountiful: true },
      { kind: 'hoard-entrance' },
      { kind: 'rift-descent' },
      { kind: 'rift-return', route: 'egress', rank: 'S' },
      { kind: 'rift-return', route: 'beacon', rank: null },
      { kind: 'delve-passage', state: 'open' },
      { kind: 'delve-surface' },
    ]);
    expect(markers.filter((marker) => marker.kind === 'object-loot')).toHaveLength(0);
  });

  it('draw-orders quest punctuation above collocated station paintings', () => {
    const world = makeWorld('sim') as unknown as {
      entities: Map<number, { pos: { x: number; z: number } }>;
      stationPlacements: typeof STATIONS;
    };
    const npc = world.entities.get(6);
    if (!npc) throw new Error('expected the seeded quest npc');
    npc.pos = { ...STATIONS[0].pos };
    world.stationPlacements = [STATIONS[0]];
    const markers = buildMarkers(world as unknown as IWorld);
    expect(markers.findIndex((marker) => marker.kind === 'station')).toBeLessThan(
      markers.findIndex((marker) => marker.kind === 'npc'),
    );
  });

  it('orders one collocated stack: static art, live entities, then the existing top markers', () => {
    const anchor = GATHER_NODES.find((node) => node.id === 'wood_eastbrook_4');
    if (!anchor) throw new Error('expected the seeded gathering node');
    const world = makeWorld('sim') as unknown as {
      player: {
        pos: { x: number; z: number };
        ghost: boolean;
        corpsePos: { x: number; z: number };
      };
      entities: Map<number, { pos: { x: number; z: number } }>;
      partyInfo: { members: Array<{ pid: number; x: number; z: number }> };
      stationPlacements: Array<(typeof STATIONS)[number]>;
    };
    world.player.pos = { ...anchor.pos };
    world.player.ghost = true;
    world.player.corpsePos = { ...anchor.pos };
    // Deliberately mix the source-map order: the ally is id 2 and the hostile
    // is id 11, while the portal/service are ids 9 and 17. Output grouping must
    // not depend on which category happened to occur first in world.entities.
    for (const id of [2, 6, 9, 10, 11, 13, 17]) {
      const entity = world.entities.get(id);
      if (!entity) throw new Error(`expected seeded entity ${id}`);
      entity.pos = { ...anchor.pos };
    }
    const party = world.partyInfo.members.find((member) => member.pid === 5);
    if (!party) throw new Error('expected seeded party member');
    party.x = anchor.pos.x;
    party.z = anchor.pos.z;
    world.stationPlacements = [
      {
        ...STATIONS[0],
        id: 'collocated_station',
        pos: { ...anchor.pos },
      },
    ];

    const markers = buildMarkers(world as unknown as IWorld);
    const center = markers.filter((marker) => marker.mx === S / 2 && marker.my === S / 2);
    const kinds = center.map((marker) => marker.kind);
    expect(kinds).toEqual([
      'portal',
      'service',
      'gather-node',
      'station',
      'ally',
      'object-loot',
      'mob',
      'mob-loot',
      'corpse',
      'party-disc',
      'npc',
      'player',
    ]);
  });

  it("renders the '?' glyph when an npc has a ready turn-in (distinct from '!')", () => {
    const world = makeWorld('client') as unknown as {
      entities: Map<number, { templateId: string; questIds: string[] }>;
      questState: (q: string) => string;
    };
    const npc = world.entities.get(6);
    if (!npc) throw new Error('expected the seeded giver npc');
    npc.templateId = READY_QUEST.giverNpcId as string;
    npc.questIds = [READY_QUEST.id];
    world.questState = (q) => (q === READY_QUEST.id ? 'ready' : 'unavailable');
    const npcs = buildMarkers(world as unknown as IWorld).filter(
      (m) => m.kind === 'npc',
    ) as Extract<MinimapMarker, { kind: 'npc' }>[];
    expect(npcs[0].glyph).toBe('?');
    expect(npcs[0].marker).toBe('ready');
  });

  it('hides profession repeat and cooldown offers for both world shapes', () => {
    // Both offline and online-shaped inputs keep ambient profession offers quiet.
    const workOrder = Object.values(QUESTS).find((q) => q.repeatable && q.repeatCadenceTicks);
    if (!workOrder) throw new Error('expected a cadenced work order');
    for (const shape of ['sim', 'client'] as const) {
      const world = makeWorld(shape) as unknown as {
        entities: Map<number, { templateId: string; questIds: string[] }>;
        questState: (q: string) => string;
        questsDone: Set<string>;
        craftingIdentity: { cadenceBlockedQuests: string[] };
      };
      const npc = world.entities.get(6);
      if (!npc) throw new Error('expected the seeded giver npc');
      npc.templateId = workOrder.giverNpcId;
      npc.questIds = [workOrder.id];
      world.questsDone = new Set([workOrder.id]);
      world.questState = (q) => (q === workOrder.id ? 'available' : 'unavailable');
      const offered = buildMarkers(world as unknown as IWorld).filter(
        (m) => m.kind === 'npc',
      ) as Extract<MinimapMarker, { kind: 'npc' }>[];
      expect(offered[0].glyph, `${shape}: offered again`).toBe('•');
      expect(offered[0].marker, `${shape}: offered again`).toBe('none');

      world.questState = () => 'unavailable';
      world.craftingIdentity.cadenceBlockedQuests = [workOrder.id];
      const blocked = buildMarkers(world as unknown as IWorld).filter(
        (m) => m.kind === 'npc',
      ) as Extract<MinimapMarker, { kind: 'npc' }>[];
      expect(blocked[0].glyph, `${shape}: inside the window`).toBe('•');
      expect(blocked[0].marker, `${shape}: inside the window`).toBe('none');

      // The negative arm: the same unavailable state WITHOUT the mirror set
      // keeps the pre-phase neutral dot (an older server payload degrades to
      // today's behavior rather than guessing).
      world.craftingIdentity.cadenceBlockedQuests = [];
      const bare = buildMarkers(world as unknown as IWorld).filter(
        (m) => m.kind === 'npc',
      ) as Extract<MinimapMarker, { kind: 'npc' }>[];
      expect(bare[0].glyph, `${shape}: no mirror`).toBe('•');
      expect(bare[0].marker, `${shape}: no mirror`).toBe('none');
    }
  });

  it("folds across an NPC's quests: a ready turn-in beats a completed repeatable", () => {
    // Acceptance (c) at THIS surface: the fold accumulator (and its break on
    // ready) runs over more than one quest. The work order's giver also
    // gives the attune quest; its ready '?' must win the glyph over the
    // repeat-blue offer.
    const workOrder = Object.values(QUESTS).find((q) => q.repeatable && q.repeatCadenceTicks);
    if (!workOrder) throw new Error('expected a cadenced work order');
    const attune = Object.values(QUESTS).find(
      (q) => q.giverNpcId === workOrder.giverNpcId && !q.repeatable,
    );
    if (!attune) throw new Error('expected a plain quest at the work-order giver');
    const world = makeWorld('sim') as unknown as {
      entities: Map<number, { templateId: string; questIds: string[] }>;
      questState: (q: string) => string;
      questsDone: Set<string>;
    };
    const npc = world.entities.get(6);
    if (!npc) throw new Error('expected the seeded giver npc');
    npc.templateId = workOrder.giverNpcId;
    world.questsDone = new Set([workOrder.id]);
    world.questState = (q) =>
      q === workOrder.id ? 'available' : q === attune.id ? 'ready' : 'unavailable';
    // BOTH orders: with the ready quest first, a fold degenerated to
    // last-value-wins answers 'repeat' (the mutation round proved the
    // ready-last order alone leaves exactly that mutant green).
    for (const questIds of [
      [attune.id, workOrder.id],
      [workOrder.id, attune.id],
    ]) {
      npc.questIds = questIds;
      const npcs = buildMarkers(world as unknown as IWorld).filter(
        (m) => m.kind === 'npc',
      ) as Extract<MinimapMarker, { kind: 'npc' }>[];
      expect(npcs[0].glyph, questIds.join(',')).toBe('?');
      expect(npcs[0].marker, questIds.join(',')).toBe('ready');
    }
  });

  it('classifies party members: an on-map disc (alive -> pip) and an off-map arrow (dead)', () => {
    const markers = buildMarkers(makeWorld('sim'));
    const disc = markers.find((m) => m.kind === 'party-disc') as Extract<
      MinimapMarker,
      { kind: 'party-disc' }
    >;
    const arrow = markers.find((m) => m.kind === 'party-arrow') as Extract<
      MinimapMarker,
      { kind: 'party-arrow' }
    >;
    expect(disc.cls).toBe('mage');
    expect(disc.dead).toBe(false);
    expect(disc.pip).toBe(true);
    expect(disc.radius).toBeGreaterThan(0);
    expect(arrow.cls).toBe('priest');
    expect(arrow.dead).toBe(true);
    expect(Number.isFinite(arrow.angle)).toBe(true);
  });

  it('places the player marker last at the centre, rotated to -facing', () => {
    const markers = buildMarkers(makeWorld('sim'));
    const last = markers[markers.length - 1] as Extract<MinimapMarker, { kind: 'player' }>;
    expect(last.kind).toBe('player');
    expect(last.mx).toBe(S / 2);
    expect(last.my).toBe(S / 2);
    expect(last.angle).toBe(-0.5);
  });

  it('sets the committed zone id for the #zone-label', () => {
    const model = createMinimapMarkers().build(makeWorld('sim'), S, PPY);
    expect(typeof model.zoneId).toBe('string');
    expect(model.zoneId.length).toBeGreaterThan(0);
  });
});

describe('determinism', () => {
  it('Sim-shaped and ClientWorld-mirror-shaped stubs produce identical markers', () => {
    const sim = makeWorld('sim');
    const client = makeWorld('client');
    expect(sim).not.toBe(client);
    expect(buildMarkers(sim)).toEqual(buildMarkers(client));
  });

  it('is deterministic: identical inputs produce deep-equal markers', () => {
    expect(buildMarkers(makeWorld('sim'))).toEqual(buildMarkers(makeWorld('sim')));
  });
});

describe('stable overworld navigation markers', () => {
  it('projects every delve door and both sides of every world passage at the player-centered point', () => {
    for (const landmark of STABLE_MAP_NAVIGATION_LANDMARKS) {
      const world = makeWorld('client') as unknown as {
        player: { id: number; pos: { x: number; z: number } };
        entities: Map<number, { id: number; pos: { x: number; z: number } }>;
        stationPlacements: unknown[];
      };
      world.player.pos = { x: landmark.x, z: landmark.z };
      world.entities = new Map([[world.player.id, world.player]]);
      world.stationPlacements = [];
      const markers = buildMarkers(world as unknown as IWorld).filter(
        (marker) => marker.kind === 'stable-navigation',
      );
      expect(markers).toContainEqual({
        kind: 'stable-navigation',
        mx: S / 2,
        my: S / 2,
        navigation: landmark.kind,
      });
    }
  });

  it('draw-orders static navigation above ordinary dynamics and below NPC/player guidance', () => {
    const landmark = STABLE_MAP_NAVIGATION_LANDMARKS[0];
    const world = makeWorld('sim') as unknown as {
      player: { id: number; pos: { x: number; z: number } };
      entities: Map<number, unknown>;
      stationPlacements: unknown[];
    };
    world.player.pos = { x: landmark.x, z: landmark.z };
    world.entities = new Map<number, unknown>([
      [world.player.id, world.player],
      [
        50,
        {
          id: 50,
          kind: 'mob',
          name: 'Nearby mob',
          templateId: '',
          dead: false,
          lootable: false,
          aggroTargetId: null,
          pos: { ...world.player.pos },
        },
      ],
    ]);
    world.stationPlacements = [];
    const kinds = buildMarkers(world as unknown as IWorld).map((marker) => marker.kind);
    expect(kinds.indexOf('mob')).toBeLessThan(kinds.indexOf('stable-navigation'));
    expect(kinds.indexOf('stable-navigation')).toBeLessThan(kinds.indexOf('player'));
  });
});

describe('allocation budget (the reused-reference proxy, wrapper floor)', () => {
  it('reuses the returned container AND its markers array across calls', () => {
    // The wrapper floor: the container object + its markers array stay identical. The
    // per-marker variant objects ARE rebuilt each call (a discriminated union cannot
    // share one fat reused slot), so we probe only the container, not its array
    // elements; at the minimap's 10Hz cadence that churn is covered by perf_tour.
    const core = createMinimapMarkers();
    const world = makeWorld('sim');
    expect(() => assertAllocationStable(() => core.build(world, S, PPY))).not.toThrow();
  });
});

describe('station markers (Professions 2.0)', () => {
  // A viewer in the Eastbrook square: the four zone-1 stations (forge,
  // kitchens, loom, toolworks) sit inside the rim at this scale, while the
  // Fenbridge tannery (z 314) and Highwatch apothecary (z 660) sit far
  // beyond it. Station markers are STATIC content positions: no per-viewer
  // state, so both host shapes and any social/profession stub state must
  // produce byte-identical markers (the graphics-fairness doctrine).
  // Re-pinned 2026-08 for the Eastbrook harbor move (d19aa33f76,
  // docs/design/eastbrook-revamp/site-plan.md): the square is now the harbor
  // market at the civic center (-14,-102); the four re-seated stations sit
  // 23-31 yards out, inside the rim.
  const VIEW_POS = { x: -14, z: -102 };

  function makeStationWorld(shape: 'sim' | 'client', over: Record<string, unknown> = {}): IWorld {
    const junk = shape === 'sim' ? { hp: 100, maxHp: 100, castingAbility: null } : {};
    const player = {
      id: 1,
      kind: 'player',
      name: 'Me',
      pos: { ...VIEW_POS },
      facing: 0,
      dead: false,
      lootable: false,
      aggroTargetId: null,
      questIds: [],
      templateId: '',
      ...junk,
    };
    return {
      player,
      entities: new Map([[1, player]]),
      partyInfo: null,
      socialInfo: { friends: [], blocks: [], guild: null },
      delveRun: null,
      cfg: { seed: 42, playerClass: 'warrior' },
      playerId: 1,
      stationPlacements: STATIONS,
      farmPatches: [],
      questState: () => 'unavailable',
      nodeHarvestableByMe: () => true,
      raidLockouts: () => [],
      worldBossActive: () => false,
      // Paired with nodeHarvestableByMe above: both gather-node reads, both
      // needed by any viewer with a node inside the rim, which the "field
      // viewer" case below now is (wood_eastbrook_5 is 12 yards from (0, 150)).
      inventory: [],
      ...over,
    } as unknown as IWorld;
  }

  function stationMarkers(world: IWorld): MinimapMarker[] {
    return buildMarkers(world).filter((m) => m.kind === 'station');
  }

  it('projects one marker per in-range station at the exact canvas px (both shapes)', () => {
    for (const shape of ['sim', 'client'] as const) {
      const markers = stationMarkers(makeStationWorld(shape));
      // The four Eastbrook stations; the two other-zone stations are culled.
      expect(markers, shape).toHaveLength(4);
      // The forge (STATIONS[0]; coordinates read live from STATIONS[0].pos)
      // lands at the projected px:
      // mx = half - dx * pxPerYard, my = half - dz * pxPerYard.
      const half = S / 2;
      const forge = STATIONS[0];
      expect(forge.id).toBe('station_eastbrook_forge');
      const projected = markers.find(
        (m) =>
          Math.abs(m.mx - (half - (forge.pos.x - VIEW_POS.x) * PPY)) < 1e-9 &&
          Math.abs(m.my - (half - (forge.pos.z - VIEW_POS.z) * PPY)) < 1e-9,
      );
      expect(projected, `${shape}: forge marker at the projected px`).toBeDefined();
    }
  });

  it('culls stations beyond the rim: a field viewer far from every town sees none', () => {
    const world = makeStationWorld('sim');
    (world.player as unknown as { pos: { x: number; z: number } }).pos = { x: 0, z: 150 };
    expect(stationMarkers(world)).toHaveLength(0);
  });

  it('reads the active IWorld station surface, so a custom world leaks no built-in markers', () => {
    expect(stationMarkers(makeStationWorld('sim', { stationPlacements: [] }))).toEqual([]);
    const custom = [
      {
        id: 'custom_station',
        type: 'forge',
        zoneId: 'custom',
        pos: { x: -12, z: -100 },
        masterNpcId: 'custom_master',
      },
    ] as const;
    const markers = stationMarkers(makeStationWorld('sim', { stationPlacements: custom }));
    expect(markers).toEqual([
      {
        kind: 'station',
        stationId: 'custom_station',
        type: 'forge',
        mx: S / 2 - (-12 - VIEW_POS.x) * PPY,
        my: S / 2 - (-100 - VIEW_POS.z) * PPY,
      },
    ]);
  });

  it('is host- and viewer-invariant: shapes and unrelated stub state never change the set', () => {
    const base = stationMarkers(makeStationWorld('sim'));
    expect(stationMarkers(makeStationWorld('client'))).toEqual(base);
    // Differing quest/social/profession state (another viewer, effectively):
    // the station layer must not read ANY of it.
    const busy = makeStationWorld('client', {
      questState: () => 'available',
      nodeHarvestableByMe: () => false,
      socialInfo: {
        friends: [{ id: 20, name: 'Friend', online: true }],
        blocks: [],
        guild: { id: 1, name: 'G', rank: 'member', members: [] },
      },
    });
    expect(stationMarkers(busy)).toEqual(base);
  });

  it('draws stations before the player arrow (draw order: the arrow stays on top)', () => {
    const markers = buildMarkers(makeStationWorld('sim'));
    expect(markers[markers.length - 1].kind).toBe('player');
    const lastStation = markers.map((m) => m.kind).lastIndexOf('station');
    expect(lastStation).toBeGreaterThanOrEqual(0);
    expect(lastStation).toBeLessThan(markers.length - 1);
  });

  // Farm patches ride the same static-content doctrine as the stations above:
  // one pin per site, no per-viewer state, identical on both hosts.
  function farmMarkers(world: IWorld): MinimapMarker[] {
    return buildMarkers(world).filter((m) => m.kind === 'farm-patch');
  }

  // The Eastbrook allotments (-21.5, -81.5) sit 20 yd from the civic center,
  // inside the rim from VIEW_POS; the tier-2 Mirefen site (z 341) is far
  // beyond it.
  const NEAR_PATCH = FARM_PATCHES.find((patch) => patch.id === 'patch_eastbrook');
  const FAR_PATCH = FARM_PATCHES.find((patch) => patch.id === 'patch_mirefen');

  it('projects one marker per in-range patch anchor at the exact canvas px (both shapes)', () => {
    expect(NEAR_PATCH).toBeDefined();
    if (!NEAR_PATCH) return;
    for (const shape of ['sim', 'client'] as const) {
      const markers = farmMarkers(makeStationWorld(shape, { farmPatches: FARM_PATCHES }));
      expect(markers, shape).toEqual([
        {
          kind: 'farm-patch',
          patchId: 'patch_eastbrook',
          mx: S / 2 - (NEAR_PATCH.x - VIEW_POS.x) * PPY,
          my: S / 2 - (NEAR_PATCH.z - VIEW_POS.z) * PPY,
        },
      ]);
    }
  });

  it('culls a patch beyond the rim and a zone with no patch at all', () => {
    expect(FAR_PATCH).toBeDefined();
    if (!FAR_PATCH) return;
    expect(farmMarkers(makeStationWorld('sim', { farmPatches: [FAR_PATCH] }))).toEqual([]);
    expect(farmMarkers(makeStationWorld('sim', { farmPatches: [] }))).toEqual([]);
  });

  it('sizes the pin from its own painted footprint, not a marker-art row', () => {
    // Literals, not a re-read of the constant production uses: the pin has no
    // MapMarkerArtId, so these two numbers are the whole size contract.
    expect(FARM_PATCH_MARKER_SIZE).toBe(16);
    expect(FARM_PATCH_MARKER_SIZE_COMPACT).toBe(22);
  });

  it('drops a patch whose painted footprint would cross the minimap rim', () => {
    expect(NEAR_PATCH).toBeDefined();
    if (!NEAR_PATCH) return;
    // Straddle the exact safe-centre radius for a standard-profile pin. The
    // margin is deliberately far smaller than the gap to any neighbouring
    // marker size, so drawing this cull from the wrong footprint flips an arm.
    const clearance = minimapPaintedMarkerClearance(FARM_PATCH_MARKER_SIZE);
    const safeYards = minimapSafeCenterRadius(S, clearance) / PPY;
    const at = (yards: number) => ({ ...NEAR_PATCH, x: VIEW_POS.x, z: VIEW_POS.z + yards });
    expect(
      farmMarkers(makeStationWorld('sim', { farmPatches: [at(safeYards - 0.01)] })),
    ).toHaveLength(1);
    expect(farmMarkers(makeStationWorld('sim', { farmPatches: [at(safeYards + 0.01)] }))).toEqual(
      [],
    );
  });

  it('gives the compact touch profile its own larger clearance', () => {
    expect(NEAR_PATCH).toBeDefined();
    if (!NEAR_PATCH) return;
    const compactClearance = minimapPaintedMarkerClearance(FARM_PATCH_MARKER_SIZE_COMPACT);
    const compactSafeYards = minimapSafeCenterRadius(S, compactClearance) / PPY;
    // A patch just outside the COMPACT safe radius but inside the standard one:
    // the standard profile keeps it, the compact profile culls it.
    const patch = { ...NEAR_PATCH, x: VIEW_POS.x, z: VIEW_POS.z + compactSafeYards + 0.01 };
    const world = makeStationWorld('sim', { farmPatches: [patch] });
    expect(farmMarkers(world)).toHaveLength(1);
    const compact = createMinimapMarkers()
      .build(world, S, PPY, 'compact')
      .markers.filter((m) => m.kind === 'farm-patch');
    expect(compact).toEqual([]);
  });

  it('is viewer-invariant: quest, social, and profession state never change the set', () => {
    const base = farmMarkers(makeStationWorld('sim', { farmPatches: FARM_PATCHES }));
    expect(base).toHaveLength(1);
    const busy = makeStationWorld('client', {
      farmPatches: FARM_PATCHES,
      questState: () => 'available',
      nodeHarvestableByMe: () => false,
      socialInfo: {
        friends: [{ id: 20, name: 'Friend', online: true }],
        blocks: [],
        guild: { id: 1, name: 'G', rank: 'member', members: [] },
      },
    });
    expect(farmMarkers(busy)).toEqual(base);
  });

  it('draws patches before the player arrow (draw order: the arrow stays on top)', () => {
    const markers = buildMarkers(makeStationWorld('sim', { farmPatches: FARM_PATCHES }));
    expect(markers[markers.length - 1].kind).toBe('player');
    const lastPatch = markers.map((m) => m.kind).lastIndexOf('farm-patch');
    expect(lastPatch).toBeGreaterThanOrEqual(0);
    expect(lastPatch).toBeLessThan(markers.length - 1);
  });
});

describe('minimap corpse marker (ghost run)', () => {
  it('marks the body with a corpse skull only while the player is a ghost', () => {
    const world = makeWorld('sim');
    // alive (not a ghost): no corpse marker
    expect(buildMarkers(world).some((m) => m.kind === 'corpse')).toBe(false);
    // a ghost with a nearby body: a corpse marker appears at the body
    (world.player as unknown as { ghost: boolean; corpsePos: unknown }).ghost = true;
    (world.player as unknown as { ghost: boolean; corpsePos: unknown }).corpsePos = {
      x: 3,
      y: 0,
      z: PZ,
    };
    expect(buildMarkers(world).some((m) => m.kind === 'corpse')).toBe(true);
  });
});

// The gather-node marker's locked dimension. The viewer stands ON
// the new tier-2 mirefen vein (ore_mirefen_t2), where the rim covers exactly
// five nodes in GATHER_NODES order: ore_mirefen_1, ore_mirefen_3,
// wood_mirefen_1, herb_mirefen_3 (all tier 1) and the tier-2 vein itself at
// the map centre. Actionable info on every preset: locked resolves from the
// bags, never a graphics knob.
//
// The count has moved twice with content, re-minted each time rather than
// loosened. It read five, then four when herb_mirefen_1 (4 yards under the
// (60, 380) pool) moved onto dry shore 47.0 yards out, past the 43.53-yard
// rim; the v0.32.0 merge then moved the anchor vein itself off (48,352)
// (an expansion collider took the spot), and from (36,350) wood_mirefen_1
// sits back inside the rim at 32.8 yards. That widens the coverage the arms
// below care about: an ore vein a pick unlocks beside a herb patch AND a
// wood stand it does not.
//
// Site nodes (content/site_kinds.ts) now move between surveyed spots and stand at a
// live grade, so the rim is STAGED through the live list (IWorld.gatherNodes) in
// the same shape: four grade-1 nodes in rim order (ore, ore, wood, herb) and a
// grade-2 vein under the viewer at the map centre.
describe('gather-node markers: the locked dimension', () => {
  const T2 = { x: 36, z: 350 };
  const row = (id: string) => {
    const found = GATHER_NODES.find((n) => n.id === id);
    if (!found) throw new Error(`missing ${id}`);
    return found;
  };
  const standing = (id: string, grade: 1 | 2, dx: number, dz: number) => ({
    ...asSiteGrade(row(id), grade),
    pos: { x: T2.x + dx, z: T2.z + dz },
  });
  const LIVE = [
    standing('ore_mirefen_1', 1, 12, 6),
    standing('ore_mirefen_3', 1, -14, 9),
    standing('wood_mirefen_1', 1, 6, -22),
    standing('herb_mirefen_3', 1, -9, -17),
    // Ore stays on the static path this stage: the base game's tier-2 vein.
    standing('ore_mirefen_t2', 2, 0, 0),
  ];

  function makeGatherWorld(
    shape: 'sim' | 'client',
    opts: {
      inventory?: { itemId: string; count: number }[];
      harvestable?: (id: string) => boolean;
      /** The viewer's counters (R22): a tooled fixture must also carry the
       *  proficiency its tools ask, or the wield-filtered scan reads them
       *  as unusable exactly like the sim's harvest gate would. */
      gatheringProficiency?: Record<string, number>;
    } = {},
  ): IWorld {
    const junk = shape === 'sim' ? { hp: 100, maxHp: 100, castingAbility: null } : {};
    const player = {
      id: 1,
      kind: 'player',
      name: 'Me',
      pos: { x: T2.x, z: T2.z },
      facing: 0,
      dead: false,
      lootable: false,
      aggroTargetId: null,
      questIds: [],
      templateId: '',
      ...junk,
    };
    return {
      player,
      entities: new Map([[1, player]]),
      partyInfo: null,
      socialInfo: null,
      delveRun: null,
      cfg: { seed: 42, playerClass: 'warrior' },
      playerId: 1,
      stationPlacements: STATIONS,
      farmPatches: [],
      gatherNodes: LIVE,
      inventory: opts.inventory ?? [],
      gatheringProficiency: opts.gatheringProficiency ?? {},
      nodeHarvestableByMe: opts.harvestable ?? (() => true),
      questState: () => 'unavailable',
      raidLockouts: () => [],
      worldBossActive: () => false,
    } as unknown as IWorld;
  }

  function gatherMarkers(world: IWorld) {
    return buildMarkers(world).filter((m) => m.kind === 'gather-node') as Extract<
      MinimapMarker,
      { kind: 'gather-node' }
    >[];
  }

  it('a toolless viewer sees EVERY node locked (#2343: bare hands never gather)', () => {
    const markers = gatherMarkers(makeGatherWorld('sim'));
    expect(markers.map((m) => m.locked)).toEqual([true, true, true, true, true]);
    // The centre marker is the tier-2 vein under the viewer, still ready:
    // locked is the tool dimension, never the respawn one.
    const centre = markers.find((m) => m.mx === S / 2 && m.my === S / 2);
    expect(centre).toMatchObject({ locked: true, ready: true });
  });

  it('the WIELDED tier-2 pick unlocks only the ore nodes; herb stays locked without a sickle', () => {
    const tooled = gatherMarkers(
      makeGatherWorld('sim', {
        inventory: [{ itemId: 'iron_mining_pick', count: 1 }],
        // The pick must wield (R22): mining 40, its own requirement.
        gatheringProficiency: { mining: 40 },
      }),
    );
    // GATHER_NODES rim order: ore t1, ore t1, wood t1, herb t1, ore t2
    // (centre): the pick unlocks the ores alone; the wood stand and the herb
    // patch both stay locked without their own implements.
    expect(tooled.map((m) => m.locked)).toEqual([false, false, true, true, false]);
    // The R22 degrade arm: the SAME pick with the counter short works as its
    // best wieldable lower tier, so the tier-1 ores open and the tier-2
    // centre vein still locks (owned is not fully earned).
    const unearned = gatherMarkers(
      makeGatherWorld('sim', { inventory: [{ itemId: 'iron_mining_pick', count: 1 }] }),
    );
    expect(unearned.map((m) => m.locked)).toEqual([false, false, true, true, true]);
    // Locked composes WITH the respawn dimension, never replaces it: a
    // cooling locked vein keeps ready=false (the silhouette the painter keeps
    // readable under the locked tint).
    const cooling = gatherMarkers(makeGatherWorld('sim', { harvestable: () => false }));
    const centre = cooling.find((m) => m.mx === S / 2 && m.my === S / 2);
    expect(centre).toMatchObject({ locked: true, ready: false });
  });

  it('both IWorld shapes produce identical gather markers (decision-15 parity)', () => {
    expect(gatherMarkers(makeGatherWorld('sim'))).toEqual(gatherMarkers(makeGatherWorld('client')));
  });

  it('the proficiency map is read ONCE per build (the offline getter copies per access)', () => {
    // The hoist this pins is the change's entire purpose: Sim's
    // gatheringProficiency getter spread-copies the live map on every access,
    // so a per-profession read is per-build garbage no reference probe can
    // see. Model the copying getter and count: the multi-profession rim
    // (ore + wood + herb professions in range) must cost exactly one read.
    let reads = 0;
    const world = makeGatherWorld('sim', {
      inventory: [{ itemId: 'iron_mining_pick', count: 1 }],
    }) as { gatheringProficiency?: Record<string, number> };
    delete world.gatheringProficiency;
    Object.defineProperty(world, 'gatheringProficiency', {
      get() {
        reads++;
        return { mining: 40 };
      },
    });
    const markers = gatherMarkers(world as unknown as IWorld);
    expect(markers.length).toBeGreaterThan(0); // the rim really had nodes
    expect(reads).toBe(1);
  });

  it('both shapes agree on the R22 wield axis, each locked vector pinned literally', () => {
    // The toolless parity arm above cannot discriminate on the wield axis: an
    // empty bag with an empty counter map locks every node in both shapes, so
    // the two would still agree if the wield filter were wired into only one
    // of them. These fixtures carry the SAME covering tier-2 pick in BOTH
    // shapes and differ only in the counter, which is precisely the field a
    // mirror can drop (the Sim getter copies the live map; ClientWorld
    // rebuilds it from the gprof wire field). Agreement alone is not the
    // assertion either: each shape's locked vector is pinned literally, so a
    // pair that agreed on a WRONG vector still reds.
    const PICK = [{ itemId: 'iron_mining_pick', count: 1 }];
    // Covering but not fully wieldable (R22): mining 0 degrades the pick to
    // tier 1, so tier-1 ore opens while the tier-2 centre vein stays locked.
    const unearnedSim = gatherMarkers(
      makeGatherWorld('sim', { inventory: PICK, gatheringProficiency: { mining: 0 } }),
    );
    const unearnedClient = gatherMarkers(
      makeGatherWorld('client', { inventory: PICK, gatheringProficiency: { mining: 0 } }),
    );
    expect(unearnedSim.map((m) => m.locked)).toEqual([false, false, true, true, true]);
    expect(unearnedClient).toEqual(unearnedSim);
    // The same pick at the pick's own requirement flips the ore rows open
    // (rim order: ore t1, ore t1, wood t1, herb t1, ore t2 at the centre);
    // the wood stand and the herb patch keep locking for want of their own
    // implements, in both shapes.
    const earnedSim = gatherMarkers(
      makeGatherWorld('sim', { inventory: PICK, gatheringProficiency: { mining: 40 } }),
    );
    const earnedClient = gatherMarkers(
      makeGatherWorld('client', { inventory: PICK, gatheringProficiency: { mining: 40 } }),
    );
    expect(earnedSim.map((m) => m.locked)).toEqual([false, false, true, true, false]);
    expect(earnedClient).toEqual(earnedSim);
    // The pair genuinely discriminates: the counter, and nothing else, moved
    // the vector, so this parity assertion is not two copies of one constant.
    expect(earnedSim.map((m) => m.locked)).not.toEqual(unearnedSim.map((m) => m.locked));
  });
});

describe('gather-node markers scale with the rim, not the node table (phase 16)', () => {
  // The zone-scaling half of the client projection: the SCANNED set is the
  // whole authored table (an accepted O(nodes) walk at the minimap's 10 Hz
  // redraw), but the DRAWN set must stay bounded by the rim cull however many
  // zones ship nodes. Both arms below fail if the cull is dropped or its
  // comparison flips; neither moves when a new zone adds nodes.
  function nodeWorldAt(x: number, z: number): IWorld {
    const player = {
      id: 1,
      kind: 'player',
      name: 'Me',
      pos: { x, z },
      facing: 0,
      dead: false,
      lootable: false,
      aggroTargetId: null,
      questIds: [],
      templateId: '',
    };
    return {
      player,
      entities: new Map([[1, player]]),
      partyInfo: null,
      socialInfo: null,
      delveRun: null,
      cfg: { seed: 42, playerClass: 'warrior' },
      playerId: 1,
      stationPlacements: [],
      farmPatches: [],
      inventory: [],
      gatheringProficiency: {},
      nodeHarvestableByMe: () => true,
      questState: () => 'unavailable',
      raidLockouts: () => [],
      worldBossActive: () => false,
    } as unknown as IWorld;
  }
  function nodeMarkersAt(x: number, z: number) {
    return buildMarkers(nodeWorldAt(x, z)).filter((m) => m.kind === 'gather-node');
  }
  const READY_RIM_PX = minimapSafeCenterRadius(S, minimapPaintedMarkerClearance(18));

  it('draws exactly the in-rim subset, probed standing on one node of every zone', () => {
    const zones = [...new Set(GATHER_NODES.map((n) => n.zoneId))];
    // Every shipped zone carries nodes since the v0.32.0 starter kits, so the
    // probe genuinely tours the whole world.
    expect(zones.length).toBeGreaterThanOrEqual(14);
    for (const zoneId of zones) {
      const anchor = GATHER_NODES.find((n) => n.zoneId === zoneId);
      if (!anchor) throw new Error(`no node in ${zoneId}`);
      const inRim = GATHER_NODES.filter((n) => {
        const dx = (n.pos.x - anchor.pos.x) * PPY;
        const dz = (n.pos.z - anchor.pos.z) * PPY;
        return dx * dx + dz * dz <= READY_RIM_PX * READY_RIM_PX;
      });
      const drawn = nodeMarkersAt(anchor.pos.x, anchor.pos.z);
      expect(drawn, `zone ${zoneId}`).toHaveLength(inRim.length);
      // Position identity, not just cardinality: a cull that kept the WRONG
      // nodes at the right count must fail, so pin the projected coordinate
      // set (markers carry no node id; mx/my is half - delta * PPY).
      const expectCoords = inRim
        .map(
          (n) =>
            `${S / 2 - (n.pos.x - anchor.pos.x) * PPY},${S / 2 - (n.pos.z - anchor.pos.z) * PPY}`,
        )
        .sort();
      expect(drawn.map((m) => `${m.mx},${m.my}`).sort(), `zone ${zoneId} coords`).toEqual(
        expectCoords,
      );
      // Standing on a node always draws at least that node, and the rim
      // genuinely culls (far zones never ride along).
      expect(inRim.length).toBeGreaterThanOrEqual(1);
      expect(inRim.length).toBeLessThan(GATHER_NODES.length);
    }
  });

  it('a viewer far from every node draws zero node markers regardless of the table size', () => {
    expect(nodeMarkersAt(99000, 99000)).toHaveLength(0);
  });
});

describe('harvest marker full silhouette at the circular rim', () => {
  it.each([
    { profile: 'standard' as const, radius: 3.5, outline: 1.25 },
    { profile: 'compact' as const, radius: 5.25, outline: 1.75 },
  ])('contains the bottom miter corners in $profile mode', ({ profile, radius, outline }) => {
    const world = makeWorld('client');
    const corpse = world.entities.get(13);
    if (!corpse) throw new Error('missing corpse marker fixture');
    corpse.templateId = 'forest_wolf';
    corpse.loot = null;
    // The painter's triangle has vertices (0,-r), (r,0.7r), (-r,0.7r).
    // Its widest radial stroke point is a bottom miter, not the top apex.
    const cornerX = radius + (outline / 2) * ((Math.hypot(1, 1.7) + 1) / 1.7);
    const cornerY = radius * 0.7 + outline / 2;
    const envelope = Math.hypot(cornerX, cornerY);
    const safeCenter = S / 2 - MINIMAP_CLIP_INSET - envelope;
    corpse.pos.x = world.player.pos.x - (safeCenter + 0.01);
    corpse.pos.z = world.player.pos.z;
    const harvest = () =>
      createMinimapMarkers()
        .build(world, S, 1, profile)
        .markers.filter((marker) => marker.kind === 'mob-harvest');
    expect(harvest()).toEqual([]);
    corpse.pos.x = world.player.pos.x - (safeCenter - 0.01);
    expect(harvest()).toHaveLength(1);
  });
});

describe('King of the Hill minimap marker', () => {
  it.each(['sim', 'client'] as const)(
    'projects the real circle and centre for %s, at every zoom',
    (shape) => {
      const world = makeWorld(shape);
      Object.assign(world, { hillInfo: { x: 10, z: PZ + 5, radius: 50, phase: 'active' } });
      const builder = createMinimapMarkers();
      for (const scale of [0.5, 1, 2]) {
        const hill = builder.build(world, S, scale).markers.find((m) => m.kind === 'hill');
        expect(hill).toEqual({
          kind: 'hill',
          mx: S / 2 - 10 * scale,
          my: S / 2 - 5 * scale,
          radius: 50 * scale,
          phase: 'active',
        });
      }
      // The circle stays at its true centre; its skull stays visible at the rim.
      Object.assign(world, { hillInfo: { x: 100, z: PZ, radius: 50, phase: 'warning' } });
      expect(builder.build(world, S, 1).markers.find((m) => m.kind === 'hill')).toMatchObject({
        skull: { mx: S / 2 - minimapSafeCenterRadius(S, 12), my: S / 2 },
        mx: S / 2 - 100,
        radius: 50,
        phase: 'warning',
      });
      Object.assign(world, { hillInfo: { x: 200, z: PZ, radius: 50, phase: 'active' } });
      expect(builder.build(world, S, 1).markers.some((m) => m.kind === 'hill')).toBe(false);
      Object.assign(world, { hillInfo: null });
      expect(builder.build(world, S, 1).markers.some((m) => m.kind === 'hill')).toBe(false);
    },
  );

  it('never puts an overworld hill on an interior minimap', () => {
    const world = makeWorld('client');
    Object.assign(world, {
      hillInfo: { x: 0, z: PZ, radius: 50, phase: 'active' },
      riftFloor: { name: 'Rift', tier: 'C' },
    });
    expect(
      createMinimapMarkers()
        .build(world, S, 1)
        .markers.some((m) => m.kind === 'hill'),
    ).toBe(false);
  });
});
