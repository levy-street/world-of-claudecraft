import { FERRY_PORTS } from '../src/ui/ferry_port_map_core';
// Tests for the overworld map window pure core (map_window_view.ts):
//  - the mode discriminator (delve vs overworld) under both world shapes,
//  - the pure overworld draw model: Sim-vs-ClientWorld parity + determinism,
//  - per-state geometry: the current-zone square + cursor at zoom 1, the zoomed
//    sub-rect above it, current-zone-only markers/detail, the player arrow, and
//    ally dedup/order.
//
// DOM/Three/2D-context-free, so this Node suite drives the core directly. The
// painter's canvas draws (map_window_painter.ts) need a real 2D context +
// getComputedStyle and are covered by the no-magic-values source guard instead.

import { describe, expect, it } from 'vitest';
import { buildingContainsPoint, buildingLocalToWorld } from '../src/sim/building_layout';
import { FARM_PATCHES } from '../src/sim/content/farm_patches';
import { GLIDER_NPC_DEF, WORLD_QUEST_GLIDER } from '../src/sim/content/world_quest_glider';
import {
  BUILTIN_WORLD,
  CAMPS,
  DELVE_LIST,
  DELVE_X_MIN,
  DUNGEONS,
  GATHER_NODES,
  instanceOrigin,
  NPCS,
  PORTALS,
  PROPS,
  QUESTS,
  STATIONS,
  STRIP_MAX_X,
  STRIP_MIN_X,
  WORLD_QUESTS,
  ZONES,
  zoneAt,
} from '../src/sim/data';
import { EASTBROOK_LAYOUT } from '../src/sim/eastbrook_layout';
import { KIT_BUILDINGS } from '../src/sim/kit_buildings';
import { asSiteGrade } from '../src/sim/professions/site_materials';
import type { QuestObjectiveRef } from '../src/sim/quest_targets';
import {
  emptyZoneProps,
  type GatherNodeDef,
  type NoticeboardDef,
  type QuestProgress,
  type WorldQuestProgress,
  type WorldServicesDef,
  type ZonePropsDef,
} from '../src/sim/types';
import type { Decoration } from '../src/sim/world';
import { WORLD_BOSSES, worldBossLockoutId } from '../src/sim/world_boss';
import { worldQuestCycleForResetDay } from '../src/sim/world_quest_rotation';
import { activeWorldQuestsForCycle } from '../src/sim/world_quests';
import { isNodeToolLockedFor } from '../src/ui/hud/professions/gathering_view';
import { STABLE_MAP_NAVIGATION_LANDMARKS } from '../src/ui/map_navigation_landmarks_core';
import {
  buildingFootprintCorners,
  buildOverworldMapModel,
  gatherNodeMarkerAt,
  MAP_GATHER_NODE_HIT_RADIUS,
  MAP_LANDMARK_MAX_NUDGE_YD,
  MAP_LANDMARK_PLACEMENT_BY_PROFILE,
  MAP_LANDMARK_SEPARATION,
  MAP_MAX_ZOOM,
  MAP_NAVIGATION_HIT_RADIUS,
  MAP_NPC_GLYPH_HIT_RADIUS,
  MAP_SERVICE_HIT_RADIUS,
  MAP_STATION_NPC_SEPARATION,
  MAP_TOUCH_POINT_HIT_RADIUS_CSS_PX,
  type MapPointMarkerHit,
  mapBuildingMarkerKind,
  mapPointMarkerHits,
  mapPointMarkerHitsInto,
  mapWindowMode,
  npcMarkerAt,
  type OverworldMapInput,
  questAreaObjectivesAt,
  questAreaObjectivesAtInto,
  serviceMarkerAt,
  worldBossMarkerAt,
  worldQuestMarkerAt,
} from '../src/ui/map_window_view';
import type { IWorld } from '../src/world_api';

const ZONE = ZONES[0];
const ZONE_CZ = (ZONE.zMin + ZONE.zMax) / 2; // a z inside the committed zone band
const CANVAS = 560;
const ZONE_MIN_X = ZONE.xMin ?? STRIP_MIN_X;
const ZONE_MAX_X = ZONE.xMax ?? STRIP_MAX_X;
const FULL_SPAN = Math.max(ZONE_MAX_X - ZONE_MIN_X, ZONE.zMax - ZONE.zMin);
const ZONE_CX = (ZONE_MIN_X + ZONE_MAX_X) / 2;
const LABELS_ZOOM = 1;
// Explicit combat content keeps generic glyph geometry independent of ambient
// profession-offer visibility and content-table insertion order.
const GIVER_QUEST = QUESTS.q_wolves;
const READY_QUEST = QUESTS.q_wolves;

// One scenario as plain data, so we can build two structurally-distinct IWorld
// stubs (a "Sim-shaped" one carrying extra sim-only fields the core must ignore,
// and a lean "ClientWorld-mirror-shaped" one) and assert identical output
// Iteration order of consumed collections is kept identical.
function makeOverworldWorld(
  shape: 'sim' | 'client',
  questLog: Map<string, QuestProgress> = new Map(),
  level = 1,
  worldQuestLog: Map<string, WorldQuestProgress> = new Map(),
  worldQuestCycle = '2026-08-31',
): IWorld {
  const simJunk = shape === 'sim' ? { hp: 100, maxHp: 100, castingAbility: null } : {};
  const player = {
    id: 1,
    kind: 'player',
    name: 'Me',
    pos: { x: 0, z: ZONE_CZ },
    facing: 0.5,
    level,
    ...simJunk,
  };
  const npc = {
    id: 2,
    kind: 'npc',
    name: 'Giver',
    templateId: GIVER_QUEST.giverNpcId,
    questIds: [GIVER_QUEST.id],
    pos: { x: 10, z: ZONE_CZ },
    ...simJunk,
  };
  const entities = new Map<number, unknown>([
    [player.id, player],
    [npc.id, npc],
  ]);
  const socialInfo = {
    friends: [{ id: 10, name: 'FriendA', online: true, x: 0, z: ZONE_CZ }],
    guild: {
      members: [
        { id: 10, name: 'FriendA', online: true, x: 0, z: ZONE_CZ }, // dup id -> deduped
        { id: 11, name: 'GuildB', online: true, x: 5, z: ZONE_CZ },
      ],
    },
  };
  // The quest-marker inputs both worlds expose (the phase 23 classifier):
  // questsDone always, and the crafting identity whose cadenceBlockedQuests
  // mirror drives the cooldown variant. The sim shape carries the fuller
  // identity a live Sim builds; the client shape carries only what the cprof
  // mirror guarantees, so the core must not read past it.
  const craftingIdentity =
    shape === 'sim'
      ? { version: 1, synced: true, attunedPairs: [], cadenceBlockedQuests: [] }
      : { version: 1, synced: false, cadenceBlockedQuests: [] };
  return {
    player,
    entities,
    socialInfo,
    delveRun: null,
    cfg: { seed: 42, playerClass: 'warrior' },
    playerId: 1,
    questState: (q: string) => (q === GIVER_QUEST.id ? 'available' : 'unavailable'),
    questLog,
    worldQuestCycle,
    worldQuestLog,
    questsDone: new Set<string>(),
    craftingIdentity,
    // Gather-node marker inputs (mirrors minimap_markers fixture): inventory
    // + harvestability so a zone with real GATHER_NODES content does not throw
    // on the tool scan / ready read the core runs for every in-zone node.
    inventory: [],
    gatheringProficiency: {},
    nodeHarvestableByMe: () => true,
    raidLockouts: () => [],
    worldBossActive: () => false,
    stationPlacements: STATIONS,
    civicServicePlacements: [],
    farmPatches: FARM_PATCHES,
  } as unknown as IWorld;
}

/** makeOverworldWorld plus a party roster (issue 2652): self (pid 1, must draw
 *  no marker), one alive member inside the zone/view, one dead member inside
 *  the zone/view, and one member well outside the committed zone. */
/** Hands the world a live gather node list (IWorld.gatherNodes): site nodes move,
 *  so a test that needs nodes at particular spots stages them here. */
function withGatherNodes(world: IWorld, nodes: readonly GatherNodeDef[]): IWorld {
  (world as unknown as { gatherNodes: readonly GatherNodeDef[] }).gatherNodes = nodes;
  return world;
}

function makeOverworldWorldWithParty(shape: 'sim' | 'client'): IWorld {
  const world = makeOverworldWorld(shape) as unknown as { partyInfo: unknown };
  world.partyInfo = {
    leader: 1,
    raid: false,
    master: { enabled: false, looter: 0, threshold: 'uncommon' },
    members: [
      { pid: 1, name: 'Me', cls: 'warrior', dead: 0, x: 0, z: ZONE_CZ },
      { pid: 5, name: 'Ally', cls: 'mage', dead: 0, x: 15, z: ZONE_CZ },
      { pid: 6, name: 'Fallen', cls: 'priest', dead: 1, x: -15, z: ZONE_CZ },
      { pid: 7, name: 'FarAway', cls: 'rogue', dead: 0, x: ZONE_MAX_X + 50, z: ZONE_CZ },
    ],
  };
  return world as unknown as IWorld;
}

function makeDelveWorld(shape: 'sim' | 'client'): IWorld {
  const simJunk = shape === 'sim' ? { hp: 100 } : {};
  return {
    player: {
      id: 1,
      kind: 'player',
      name: 'Me',
      pos: { x: DELVE_X_MIN + 200, z: 0 },
      facing: 0,
      ...simJunk,
    },
    entities: new Map(),
    socialInfo: null,
    delveRun: {
      delveId: 'd',
      modules: ['m'],
      moduleIndex: 0,
      origin: { x: DELVE_X_MIN + 200, z: 0 },
    },
    cfg: { seed: 42, playerClass: 'warrior' },
    playerId: 1,
    questState: () => 'unavailable',
    questLog: new Map(),
  } as unknown as IWorld;
}

const NO_DECOR: Decoration[] = [];

function input(
  world: IWorld,
  zoom: number,
  decorations: Decoration[] = NO_DECOR,
  props: ZonePropsDef = PROPS,
  services?: WorldServicesDef,
): OverworldMapInput {
  if (services) {
    (world as unknown as { civicServicePlacements: unknown[] }).civicServicePlacements = [
      ...(services.mailboxes ?? []).map(({ x, z }) => ({ kind: 'mailbox' as const, x, z })),
      ...(services.noticeboards ?? []).map(({ x, z }) => ({
        kind: 'noticeboard' as const,
        x,
        z,
      })),
    ];
  }
  return {
    world,
    props,
    zone: ZONE,
    zoom,
    center: null,
    canvasSize: CANVAS,
    decorations,
  };
}

function noticeboardAt(x: number, z: number): NoticeboardDef {
  const board = BUILTIN_WORLD.services?.noticeboards?.[0];
  if (!board) throw new Error('expected the built-in noticeboard fixture');
  return {
    ...board,
    x,
    z,
    frontStandingPoint: { x: x + 30, z: z + 30 },
  };
}

describe('mapWindowMode (delve vs overworld discriminator)', () => {
  it('classifies the Last Keep and Dawnhold interiors as castle, never overworld', () => {
    for (const id of ['the_last_keep', 'dawnhold_castle'] as const) {
      const origin = instanceOrigin(DUNGEONS[id].index, 0);
      const world = makeOverworldWorld('client');
      world.player.pos.x = origin.x;
      world.player.pos.z = origin.z;
      expect(mapWindowMode(world)).toBe('castle');
    }
  });

  it('returns overworld for an overworld position with no run (both shapes)', () => {
    expect(mapWindowMode(makeOverworldWorld('sim'))).toBe('overworld');
    expect(mapWindowMode(makeOverworldWorld('client'))).toBe('overworld');
  });

  it('returns delve when the player is in a delve band with an active run (both shapes)', () => {
    expect(mapWindowMode(makeDelveWorld('sim'))).toBe('delve');
    expect(mapWindowMode(makeDelveWorld('client'))).toBe('delve');
  });

  it('returns overworld in a delve band when no run is active (the data-absent trap)', () => {
    const world = makeDelveWorld('client') as unknown as { delveRun: unknown };
    world.delveRun = null;
    expect(mapWindowMode(world as unknown as IWorld)).toBe('overworld');
  });
});

describe('buildOverworldMapModel (pure draw model)', () => {
  it('Sim-shaped and ClientWorld-mirror-shaped stubs render identically', () => {
    const sim = makeOverworldWorld('sim');
    const client = makeOverworldWorld('client');
    expect(sim).not.toBe(client);
    const fromSim = buildOverworldMapModel(input(sim, 3));
    const fromClient = buildOverworldMapModel(input(client, 3));
    expect(fromSim).toEqual(fromClient);
  });

  it('draws a rerolled slot as its replacement, never the quest it replaced', () => {
    const cycle = worldQuestCycleForResetDay('2026-08-31');
    const replaced = activeWorldQuestsForCycle(cycle).find((quest) => quest.zoneId === ZONE.id);
    const replacement = WORLD_QUESTS.find(
      (quest) => quest.zoneId === ZONE.id && quest.id !== replaced?.id,
    );
    expect(replaced, 'a board quest in the first zone').toBeDefined();
    expect(replacement, 'another authored quest in the first zone').toBeDefined();
    if (!replaced || !replacement) return;
    const base = makeOverworldWorld('sim', new Map(), 20, new Map(), cycle);
    const plain = buildOverworldMapModel(input(base, 1));
    expect(plain.worldQuests.map((marker) => marker.questId)).toContain(replaced.id);
    const rerolled = {
      ...base,
      worldQuestReplacements: { [replaced.id]: replacement.id },
    } as IWorld;
    const model = buildOverworldMapModel(input(rerolled, 1));
    const ids = model.worldQuests.map((marker) => marker.questId);
    expect(ids).toContain(replacement.id);
    expect(ids).not.toContain(replaced.id);
  });

  it('is deterministic: identical inputs produce a deep-equal model', () => {
    const a = buildOverworldMapModel(input(makeOverworldWorld('sim'), 3));
    const b = buildOverworldMapModel(input(makeOverworldWorld('sim'), 3));
    expect(a).toEqual(b);
  });

  it('at zoom 1 frames only the current zone square and is not draggable', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    expect(model.cursor).toBe('default');
    expect(model.detail).not.toBeNull();
    // zoom 1 = the current zone framed as a square; no global world bounds are
    // involved. The visible region equals that zone-local frame.
    expect(model.view.spanX).toBe(model.view.spanZ);
    expect(model.view).toEqual({
      spanX: FULL_SPAN,
      spanZ: FULL_SPAN,
      minX: ZONE_CX - FULL_SPAN / 2,
      maxX: ZONE_CX + FULL_SPAN / 2,
      minZ: ZONE_CZ - FULL_SPAN / 2,
      maxZ: ZONE_CZ + FULL_SPAN / 2,
    });
    expect(model.region).toEqual({
      minX: ZONE_CX - FULL_SPAN / 2,
      maxX: ZONE_CX + FULL_SPAN / 2,
      minZ: ZONE_CZ - FULL_SPAN / 2,
      maxZ: ZONE_CZ + FULL_SPAN / 2,
    });
    expect(model.zoneId).toBe(ZONE.id);
  });

  it('zooms into a smaller square sub-rect and turns draggable above zoom 1', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), 3));
    expect(model.cursor).toBe('grab');
    // the visible span is the framed square divided by the zoom (uniform, square)
    expect(model.view.spanX).toBeCloseTo(FULL_SPAN / 3, 6);
    expect(model.region.maxX - model.region.minX).toBeCloseTo(FULL_SPAN / 3, 6);
    expect(model.region.maxZ - model.region.minZ).toBeCloseTo(FULL_SPAN / 3, 6);
  });

  it('builds the detail overlay from current-zone content at zone scale', () => {
    const decor: Decoration[] = [
      { kind: 'rock', x: 0, z: ZONE_CZ, scale: 1, variant: 0, biome: ZONE.biome },
      { kind: 'tree', x: 1, z: ZONE_CZ, scale: 1, variant: 0, biome: ZONE.biome },
      { kind: 'tree2', x: -1, z: ZONE_CZ, scale: 1, variant: 0, biome: ZONE.biome },
    ];
    const detail = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1, decor)).detail;
    expect(detail).not.toBeNull();
    // rock/tree(pine)/tree2(oak) map to the three decoration color keys, in order.
    expect(detail?.decorations.map((d) => d.kind)).toEqual(['rock', 'tree', 'oak']);
  });

  it('projects markers at world scale: +X is map-left, centred on the player when zoomed in', () => {
    // A galecrest-shaped realm (x 180..540); the player at (394, 697) projects by
    // the world region (east = map-left) and, being interior, sits centred at max
    // zoom (the map is world-relative now, not one zone stretched to the canvas).
    const col: typeof ZONE = {
      ...ZONE,
      id: 'col_zone',
      zMin: 180,
      zMax: 700,
      xMin: 180,
      xMax: 540,
    };
    const world = makeOverworldWorld('sim') as unknown as {
      player: { pos: { x: number; z: number } };
    };
    world.player.pos.x = 394;
    world.player.pos.z = 500;
    const model = buildOverworldMapModel({
      world: world as unknown as IWorld,
      zone: col,
      props: PROPS,
      zoom: MAP_MAX_ZOOM,
      center: null,
      canvasSize: CANVAS,
      decorations: NO_DECOR,
    });
    expect(model.player).not.toBeNull();
    // centred within a pixel at max zoom, since (394, 500) is interior
    expect(model.player?.mx).toBeCloseTo(CANVAS / 2, 0);
    expect(model.player?.my).toBeCloseTo(CANVAS / 2, 0);
    // matches the world region transform exactly (+X is map-left)
    const r = model.region;
    expect(model.player?.mx).toBeCloseTo(((r.maxX - 394) / (r.maxX - r.minX)) * CANVAS, 6);
  });

  it('classifies the Eastbrook landmark before its semantic inn kind', () => {
    expect(mapBuildingMarkerKind({ kind: 'inn', landmark: 'eastbrook_grand_armoury' })).toBe(
      'armoury',
    );
    expect(mapBuildingMarkerKind({ kind: 'inn' })).toBe('inn');

    // Round 4 retired the armoury from the shipped world (the barracks
    // garrison holds its lot as a decor prop, which draws no building
    // marker), so the classification path is proven on a synthetic landmark
    // lot instead of a shipped placement.
    const world = makeOverworldWorld('sim') as unknown as {
      player: { pos: { x: number; z: number } };
    };
    world.player.pos.x = 17.5;
    world.player.pos.z = -5.5;
    const landmarkProps = {
      ...PROPS,
      buildings: [
        {
          kind: 'house',
          landmark: 'eastbrook_grand_armoury',
          x: 17.5,
          z: -5.5,
          w: 13,
          d: 9,
          rot: -Math.PI / 2,
        },
      ],
    } as ZonePropsDef;
    const detail = buildOverworldMapModel(
      input(world as unknown as IWorld, MAP_MAX_ZOOM, NO_DECOR, landmarkProps),
    ).detail;
    const armouries = detail?.buildings.filter((building) => building.kind === 'armoury');
    expect(armouries).toHaveLength(1);
    const shipped = buildOverworldMapModel(input(world as unknown as IWorld, MAP_MAX_ZOOM)).detail;
    expect(shipped?.buildings.filter((building) => building.kind === 'armoury')).toHaveLength(0);
  });

  it('maps every rebuilt Eastbrook building, civic prop, stall, and authored wall segment', () => {
    // Re-pinned 2026-08 for the Eastbrook harbor move (d19aa33f76,
    // docs/design/eastbrook-revamp/site-plan.md): the town now spans the
    // harbor district (z -78..-128) while the preserved armoury stays at
    // (17.5,-5.5), a z spread no MAP_MAX_ZOOM viewport (span 60 + detail
    // margin) can contain. Zoom 1 frames the whole zone and keeps the detail
    // overlay non-null (span 360 < DETAIL_SPAN), same convention as the
    // zone-scale decoration test above.
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    const detail = model.detail;
    expect(detail).not.toBeNull();
    if (!detail) return;

    expect(
      detail.buildings.filter((marker) => marker.kind !== 'wall').map((marker) => marker.id),
    ).toEqual([
      ...EASTBROOK_LAYOUT.preservedBuildings.map((building) => building.id),
      ...EASTBROOK_LAYOUT.buildings.map((building) => building.id),
      // The Weekly Vault hall (PR 4052) is authored as its own layout site and
      // appended to ZONE1_PROPS.buildings after the town list, so its footprint
      // draws last.
      EASTBROOK_LAYOUT.weeklyVault.id,
    ]);
    expect(
      detail.props.filter((marker) => marker.kind === 'well').map((marker) => marker.id),
    ).toEqual([EASTBROOK_LAYOUT.civic.monument.id]);
    const stallMarkerIds = detail.props
      .filter((marker) => marker.kind === 'stall')
      .map((marker) => marker.id);
    expect(stallMarkerIds).toEqual([
      'eastbrook_market_stall_world_market',
      'eastbrook_market_stall_provisions',
    ]);
    expect(stallMarkerIds).not.toContain('eastbrook_market_stall_artisans');
    expect(
      detail.buildings.filter((marker) => marker.kind === 'wall').map((marker) => marker.id),
    ).toEqual(EASTBROOK_LAYOUT.wall.segments.map((segment) => segment.id));
    expect(detail.buildings.every((marker) => marker.points.length === 4)).toBe(true);
    expect(
      detail.buildings.every((marker) =>
        marker.points.every((point) => Number.isFinite(point.mx) && Number.isFinite(point.my)),
      ),
    ).toBe(true);
  });

  it('projects wall footprints from the injected active-world dimensions', () => {
    const props = emptyZoneProps();
    props.walls = [
      {
        id: 'custom_wall',
        assetId: '/models/props/custom_wall.glb',
        x: 1,
        z: 2,
        w: 8,
        d: 1,
        rot: 0,
        height: 3,
      },
    ];
    const model = buildOverworldMapModel(
      input(makeOverworldWorld('client'), MAP_MAX_ZOOM, NO_DECOR, props),
    );
    const detail = model.detail;
    expect(detail?.buildings).toHaveLength(1);
    const wall = detail?.buildings[0];
    expect(wall).toMatchObject({ id: 'custom_wall', kind: 'wall' });
    if (!wall) return;
    // Scale off the model's OWN projected region: the map is world-region
    // relative, so the visible x span is the realm rect, not the full world
    // width. Deriving it here keeps this an assertion about the footprint
    // transform rather than about which constants bound the region.
    const spanX = model.view.spanX;
    const spanZ = model.view.spanZ;
    expect(Math.abs(wall.points[1].mx - wall.points[0].mx)).toBeCloseTo((8 / spanX) * CANVAS, 10);
    expect(Math.abs(wall.points[2].my - wall.points[1].my)).toBeCloseTo((1 / spanZ) * CANVAS, 10);
  });

  it('renders only injected custom-world town records without canonical Eastbrook leakage', () => {
    const props = emptyZoneProps();
    props.buildings.push({
      id: 'custom_hall',
      assetId: '/models/props/custom_hall.glb',
      kind: 'house',
      x: 0,
      z: 0,
      w: 6,
      d: 5,
      rot: 0,
      height: 7,
    });
    props.wells.push({ id: 'custom_well', x: 4, z: 0, r: 1 });
    props.stalls.push({ id: 'custom_stall', x: -4, z: 0, rot: 0, r: 1 });
    props.walls = [
      {
        id: 'custom_wall',
        assetId: '/models/props/custom_wall.glb',
        x: 0,
        z: 8,
        w: 7,
        d: 0.5,
        rot: 0,
        height: 3,
      },
    ];

    const detail = buildOverworldMapModel(
      input(makeOverworldWorld('client'), MAP_MAX_ZOOM, NO_DECOR, props),
    ).detail;
    expect(detail?.buildings.map((marker) => [marker.id, marker.kind])).toEqual([
      ['custom_hall', 'house'],
      ['custom_wall', 'wall'],
    ]);
    expect(detail?.props.map((marker) => [marker.id, marker.kind])).toEqual([
      ['custom_well', 'well'],
      ['custom_stall', 'stall'],
    ]);
  });

  it('emits a player arrow at -facing and one quest-giver glyph when zoomed in', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), LABELS_ZOOM));
    expect(model.player).not.toBeNull();
    expect(model.player?.angle).toBe(-0.5);
    // the npc has an available quest from its own giver -> one gold '!' glyph
    expect(model.npcs).toHaveLength(1);
    expect(model.npcs[0].kind).toBe('available');
    // the glyph carries its quest identity for the hover tooltip
    expect(model.npcs[0].quests).toEqual([{ questId: GIVER_QUEST.id, kind: 'available' }]);
  });

  it('hit-tests the nearest glyph within the hover radius (and misses outside it)', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    const glyph = model.npcs[0];
    expect(npcMarkerAt(model.npcs, glyph.mx, glyph.my)).toBe(glyph);
    expect(npcMarkerAt(model.npcs, glyph.mx + 5, glyph.my - 5)).toBe(glyph); // slack
    expect(npcMarkerAt(model.npcs, glyph.mx + 500, glyph.my)).toBeNull();
    expect(npcMarkerAt([], glyph.mx, glyph.my)).toBeNull();
  });

  it('still shows the quest-giver glyph when the npc entity is not mirrored (online interest-radius parity)', () => {
    // Online, ClientWorld.entities only carries entities inside the ~120-130yd
    // interest radius, so a distant quest giver is never mirrored into it. The
    // glyph must resolve from static NPCS content regardless, exactly like the
    // quest-area blobs already do (documented at the top of this file).
    const world = makeOverworldWorld('client') as unknown as { entities: Map<number, unknown> };
    world.entities.delete(2); // the seeded giver npc; only the player remains
    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    expect(model.npcs).toHaveLength(1);
    expect(model.npcs[0].kind).toBe('available');
    expect(model.npcs[0].quests).toEqual([{ questId: GIVER_QUEST.id, kind: 'available' }]);
  });

  it("marks the glyph ready when a turn-in is ready (the '?' branch, not '!')", () => {
    const world = makeOverworldWorld('client') as unknown as {
      entities: Map<number, { templateId: string; questIds: string[] }>;
      questState: (q: string) => string;
    };
    // Re-point the in-zone npc (id 2) at a quest whose giver is its turn-in npc,
    // and make that quest ready: hasReady wins, so the painter draws '?' not '!'.
    const npc = world.entities.get(2);
    if (!npc) throw new Error('expected the seeded in-zone npc');
    npc.templateId = READY_QUEST.giverNpcId as string;
    npc.questIds = [READY_QUEST.id];
    world.questState = (q) => (q === READY_QUEST.id ? 'ready' : 'unavailable');
    const model = buildOverworldMapModel(input(world as unknown as IWorld, LABELS_ZOOM));
    expect(model.npcs).toHaveLength(1);
    expect(model.npcs[0].kind).toBe('ready');
  });

  it('classifies the repeat and cooldown variants identically for both world shapes', () => {
    // Generic cadence classification at the map surface: a synthetic non-profession
    // combat repeatable (giver in this test's zone), driven through a Sim-shaped
    // and a ClientWorld-mirror-shaped stub. After one completion the offer
    // is the blue repeat glyph; inside the window it is the dimmed cooldown
    // glyph; and a non-repeatable quest stays pixel-identical gold
    // (acceptance (b)'s negative, the GIVER_QUEST arm above). This pins the
    // CLASSIFIER over each world's data shape; true world-to-world parity
    // of the inputs rests on the online cadence/attunement suites pinning
    // the qdone and cprof mirrors.
    const giverId = 'test_map_view_repeat_giver';
    const workOrder = {
      ...QUESTS.q_wolves,
      id: 'q_test_map_view_repeat',
      giverNpcId: giverId,
      turnInNpcId: giverId,
      repeatable: true,
      repeatCadenceTicks: 1200,
    };
    QUESTS[workOrder.id] = workOrder;
    NPCS[giverId] = { ...NPCS.marshal_redbrook, id: giverId, questIds: [workOrder.id] };
    try {
      for (const shape of ['sim', 'client'] as const) {
        const world = makeOverworldWorld(shape) as unknown as {
          questsDone: Set<string>;
          craftingIdentity: { cadenceBlockedQuests: string[] };
          questState: (q: string) => string;
        };
        world.questsDone = new Set([workOrder.id]);
        world.questState = (q) => (q === workOrder.id ? 'available' : 'unavailable');
        const offered = buildOverworldMapModel(input(world as unknown as IWorld, 1));
        const offeredGlyph = offered.npcs.find((n) =>
          n.quests.some((q) => q.questId === workOrder.id),
        );
        expect(offeredGlyph?.kind, `${shape}: offered again`).toBe('repeat');

        world.questState = () => 'unavailable';
        world.craftingIdentity.cadenceBlockedQuests = [workOrder.id];
        const blocked = buildOverworldMapModel(input(world as unknown as IWorld, 1));
        const blockedGlyph = blocked.npcs.find((n) =>
          n.quests.some((q) => q.questId === workOrder.id),
        );
        expect(blockedGlyph?.kind, `${shape}: inside the window`).toBe('cooldown');
      }
    } finally {
      delete QUESTS[workOrder.id];
      delete NPCS[giverId];
    }
  });

  it('projects only current-zone POIs and portals by the zone-local transform', () => {
    // ZONE (eastbrook_vale) carries POIs and one overworld dungeon entrance.
    // At the opening zoom every DRAWN vale POI is present and no neighbouring
    // zone can contribute a marker. A hideOnMap record keeps its slot in the
    // zone's poi list (deed visit marks reference it, and the labels resolve
    // through POSITIONAL locale keys) but draws nothing, so the marker list is
    // the visible subset and each marker still carries its original index.
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), LABELS_ZOOM));
    const drawnPoiIndices = ZONE.pois
      .map((poi, index) => ({ poi, index }))
      .filter(({ poi }) => !poi.hideOnMap)
      .map(({ index }) => index);
    expect(model.pois).toHaveLength(drawnPoiIndices.length);
    expect(new Set(model.pois.map((p) => p.zoneId))).toEqual(new Set([ZONE.id]));
    expect(model.pois.map((p) => p.poiIndex)).toEqual(drawnPoiIndices);
    const r = model.region;
    const poi0 = ZONE.pois[0];
    expect(model.pois[0].mx).toBeCloseTo(((r.maxX - poi0.x) / (r.maxX - r.minX)) * CANVAS, 6);
    expect(model.pois[0].my).toBeCloseTo(((r.maxZ - poi0.z) / (r.maxZ - r.minZ)) * CANVAS, 6);
    // dungeon portals in view are finite-projected (portals show at every zoom)
    expect(model.portals.every((p) => Number.isFinite(p.mx) && Number.isFinite(p.my))).toBe(true);
  });

  it('draws no marker for a hideOnMap POI and leaves its neighbours their poiIndex', () => {
    // A retired landmark (the demolished Sowfield is the shipped case) keeps
    // its record so its deed visit mark still resolves, and only stops drawing
    // a label. The index must NOT be re-packed: poi labels resolve through the
    // positional locale key entities.zones.<zone>.pois.<index>.label, so
    // renumbering would mistranslate every landmark after the hidden one.
    const [first, second, third] = ZONE.pois;
    const zone = {
      ...ZONE,
      pois: [first, { ...second, hideOnMap: true }, third],
    };
    const model = buildOverworldMapModel({
      ...input(makeOverworldWorld('sim'), LABELS_ZOOM),
      zone,
    });
    expect(model.pois.map((p) => p.poiIndex)).toEqual([0, 2]);

    // The same three POIs with nothing hidden draw all three, and the two
    // survivors project to exactly the pixels they carried above: hiding a
    // neighbour moves no other marker.
    const shown = buildOverworldMapModel({
      ...input(makeOverworldWorld('sim'), LABELS_ZOOM),
      zone: { ...ZONE, pois: [first, second, third] },
    });
    expect(shown.pois.map((p) => p.poiIndex)).toEqual([0, 1, 2]);
    expect(model.pois.map((p) => [p.mx, p.my])).toEqual([
      [shown.pois[0].mx, shown.pois[0].my],
      [shown.pois[2].mx, shown.pois[2].my],
    ]);
  });

  it('projects every authored delve door and both sides of overworld passages in their zones', () => {
    for (const zone of ZONES) {
      const model = buildOverworldMapModel({
        ...input(makeOverworldWorld('sim'), 1),
        zone,
      });
      const expected = STABLE_MAP_NAVIGATION_LANDMARKS.filter(
        (landmark) => landmark.zoneId === zone.id,
      );
      expect(model.navigation, zone.id).toHaveLength(expected.length);
      for (const landmark of expected) {
        const marker = model.navigation.find((candidate) =>
          landmark.kind === 'delve-entrance'
            ? candidate.kind === landmark.kind && candidate.delveId === landmark.id
            : candidate.kind === landmark.kind &&
              candidate.portalId === landmark.id &&
              candidate.destinationZoneId === landmark.destinationZoneId,
        );
        expect(marker, `${zone.id}: ${landmark.kind} ${landmark.id}`).toBeDefined();
        expect(Number.isFinite(marker?.mx)).toBe(true);
        expect(Number.isFinite(marker?.my)).toBe(true);
      }
    }
    expect(
      STABLE_MAP_NAVIGATION_LANDMARKS.filter((landmark) => landmark.kind === 'delve-entrance'),
    ).toHaveLength(DELVE_LIST.length);
    expect(
      STABLE_MAP_NAVIGATION_LANDMARKS.filter((landmark) => landmark.kind === 'world-passage'),
    ).toHaveLength(PORTALS.length * 2);
  });

  it('shows distinct live Rift and Buried Hoard entrances within the disclosure range', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      player: { pos: { x: number; z: number } };
      entities: Map<number, Record<string, unknown>>;
    };
    const p = world.player.pos;
    const rift = (id: number, x: number, templateId = 'rift_portal') => ({
      id,
      kind: 'object',
      templateId,
      name: `Rift ${id}`,
      riftTier: id === 20 ? 'S' : undefined,
      pos: { x, z: p.z },
    });
    world.entities.set(20, rift(20, p.x + 80));
    world.entities.set(21, rift(21, p.x - 80.01));
    world.entities.set(22, rift(22, p.x + 10, 'mailbox'));
    world.entities.set(23, rift(23, p.x + 12, 'hoard_entrance'));

    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    expect(model.navigation.filter((marker) => marker.kind === 'rift-entrance')).toEqual([
      expect.objectContaining({ kind: 'rift-entrance', name: 'Rift 20', rank: 'S' }),
    ]);
    expect(model.navigation.filter((marker) => marker.kind === 'hoard-entrance')).toEqual([
      expect.objectContaining({ kind: 'hoard-entrance' }),
    ]);
  });

  it('dedups allies by id (friend wins ties) and orders friends before guild (zoomed in)', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), LABELS_ZOOM));
    expect(model.allies.map((a) => a.kind)).toEqual(['friend', 'guild']);
    expect(model.allies.map((a) => a.name)).toEqual(['FriendA', 'GuildB']);
  });

  it('is empty solo / with no party formed', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), LABELS_ZOOM));
    expect(model.party).toEqual([]);
  });

  describe('party markers (issue 2652)', () => {
    it('projects one marker per member, excluding self and a member outside the committed zone', () => {
      const model = buildOverworldMapModel(input(makeOverworldWorldWithParty('sim'), LABELS_ZOOM));
      expect(model.party.map((m) => m.name)).toEqual(['Ally', 'Fallen']);
    });

    it('carries only cls/dead/name identity, no resolved color, at the same projection every other marker uses', () => {
      const model = buildOverworldMapModel(input(makeOverworldWorldWithParty('sim'), LABELS_ZOOM));
      const ally = model.party.find((m) => m.name === 'Ally');
      expect(ally).toBeDefined();
      if (!ally) return;
      expect(Object.keys(ally).sort()).toEqual(['cls', 'dead', 'mx', 'my', 'name'].sort());
      expect(ally.cls).toBe('mage');
      expect(ally.dead).toBe(false);
      const r = model.region;
      expect(ally.mx).toBeCloseTo(((r.maxX - 15) / (r.maxX - r.minX)) * CANVAS, 6);
      expect(ally.my).toBeCloseTo(((r.maxZ - ZONE_CZ) / (r.maxZ - r.minZ)) * CANVAS, 6);
    });

    it('marks a dead member dead, distinctly from an alive one', () => {
      const model = buildOverworldMapModel(input(makeOverworldWorldWithParty('sim'), LABELS_ZOOM));
      const fallen = model.party.find((m) => m.name === 'Fallen');
      expect(fallen?.dead).toBe(true);
      expect(fallen?.cls).toBe('priest');
    });

    it('drops a member outside the committed zone, like every other marker kind', () => {
      const model = buildOverworldMapModel(input(makeOverworldWorldWithParty('sim'), LABELS_ZOOM));
      expect(model.party.some((m) => m.name === 'FarAway')).toBe(false);
    });

    it('Sim-shaped and ClientWorld-mirror-shaped stubs render an identical party array', () => {
      const fromSim = buildOverworldMapModel(
        input(makeOverworldWorldWithParty('sim'), LABELS_ZOOM),
      );
      const fromClient = buildOverworldMapModel(
        input(makeOverworldWorldWithParty('client'), LABELS_ZOOM),
      );
      expect(fromSim.party).toEqual(fromClient.party);
    });

    it('draws a party member who is also an online friend once, as the party marker, not twice', () => {
      const world = makeOverworldWorldWithParty('sim') as unknown as {
        socialInfo: {
          friends: { id: number; name: string; online: boolean; x: number; z: number }[];
        };
      };
      // 'Ally' is party pid 5 at x=15; also list them as an online friend at the
      // same spot, the common case of partying with someone on your friends list.
      world.socialInfo.friends.push({ id: 99, name: 'Ally', online: true, x: 15, z: ZONE_CZ });
      const model = buildOverworldMapModel(input(world as unknown as IWorld, LABELS_ZOOM));
      expect(model.party.filter((m) => m.name === 'Ally')).toHaveLength(1);
      expect(model.allies.filter((a) => a.name === 'Ally')).toHaveLength(0);
    });
  });

  // NPC quest-giver glyphs get their own zone-culling coverage below: they
  // resolve from static NPCS content, not the entity mirror, so they are not
  // interest-radius limited the way the player/ally markers here are.
  it('drops player and ally markers outside the committed zone', () => {
    const world = makeOverworldWorld('client') as unknown as {
      player: { pos: { x: number; z: number } };
      socialInfo: {
        friends: { x?: number; z?: number }[];
        guild: { members: { x?: number; z?: number }[] };
      };
    };
    const outsideX = ZONE_MAX_X + 50;
    world.player.pos.x = outsideX;
    for (const friend of world.socialInfo.friends) friend.x = outsideX;
    for (const member of world.socialInfo.guild.members) member.x = outsideX;
    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    expect(model.player).toBeNull();
    expect(model.allies).toEqual([]);
  });

  it('drops an npc quest-giver glyph outside the committed zone z-band (static content, not entity-scoped)', () => {
    // questGiverNpcMarkers resolves from static NPCS content, so unlike the
    // player/ally markers above it is never interest-radius limited, but it
    // is still zone-scoped the same way every other marker family is: the
    // shared inZone/inView(x,z) test, not z alone.
    const world = makeOverworldWorld('client');
    const outsideZone = { ...ZONE, zMin: ZONE.zMax + 1000, zMax: ZONE.zMax + 2000 };
    const model = buildOverworldMapModel({
      world,
      props: PROPS,
      zone: outsideZone,
      zoom: 1,
      center: null,
      canvasSize: CANVAS,
      decorations: NO_DECOR,
    });
    expect(model.npcs).toEqual([]);
  });

  it('drops an npc quest-giver glyph inside the zone z-band but outside its x-range', () => {
    // Zones are not z-disjoint (a z band can hold multiple zones side by
    // side), so the x test is load bearing: a giver whose z falls inside
    // this zone's band but whose x falls outside its x-range must still be
    // culled, not just projected off-canvas.
    const world = makeOverworldWorld('client');
    const outsideXZone = { ...ZONE, xMin: ZONE_MAX_X + 1000, xMax: ZONE_MAX_X + 2000 };
    const model = buildOverworldMapModel({
      world,
      props: PROPS,
      zone: outsideXZone,
      zoom: 1,
      center: null,
      canvasSize: CANVAS,
      decorations: NO_DECOR,
    });
    expect(model.npcs).toEqual([]);
  });

  it('uses a rectangular column zone as the sole frame, with ocean letterboxing', () => {
    const col = ZONES.find((z) => z.id === 'galecrest');
    if (!col || col.xMin === undefined || col.xMax === undefined)
      throw new Error('expected galecrest column bounds');
    const world = makeOverworldWorld('client') as unknown as {
      player: { pos: { x: number; z: number } };
    };
    world.player.pos = { x: (col.xMin + col.xMax) / 2, z: (col.zMin + col.zMax) / 2 };
    const model = buildOverworldMapModel({
      world: world as unknown as IWorld,
      zone: col,
      props: PROPS,
      zoom: 1,
      center: null,
      canvasSize: CANVAS,
      decorations: NO_DECOR,
    });
    const span = Math.max(col.xMax - col.xMin, col.zMax - col.zMin);
    expect(model.view.spanX).toBe(span);
    expect(model.view.spanZ).toBe(span);
    expect(model.pois).toHaveLength(col.pois.length);
    expect(model.pois.every((poi) => poi.zoneId === col.id)).toBe(true);
    expect(model.player?.mx).toBeCloseTo(CANVAS / 2, 6);
    expect(model.player?.my).toBeCloseTo(CANVAS / 2, 6);
  });

  it('exposes the zoom ceiling used by the zoom control', () => {
    expect(MAP_MAX_ZOOM).toBeGreaterThan(1);
  });
});

// The World Map never showed the active Rift's floor name: OverworldMapModel
// carried no rift field at all, unlike MinimapModel, which already threads
// world.riftFloor through (minimap_markers.ts). These pin the same threading
// here, both shapes, ranked and dev-portal (null-tier) runs.
describe('rift floor title override (model.rift, mirrors MinimapModel.rift)', () => {
  function withRiftFloor(world: IWorld, riftFloor: { name: string; tier: string | null } | null) {
    return { ...(world as unknown as Record<string, unknown>), riftFloor } as unknown as IWorld;
  }

  it('is null outside a rift, for both world shapes', () => {
    const sim = buildOverworldMapModel(input(makeOverworldWorld('sim'), LABELS_ZOOM));
    const client = buildOverworldMapModel(input(makeOverworldWorld('client'), LABELS_ZOOM));
    expect(sim.rift).toBeNull();
    expect(client.rift).toBeNull();
  });

  it('carries the generated floor name with a null rank for a dev-portal run', () => {
    const world = withRiftFloor(makeOverworldWorld('sim'), {
      name: 'The Sunken Vault',
      tier: null,
    });
    const model = buildOverworldMapModel(input(world, LABELS_ZOOM));
    expect(model.rift).toEqual({ name: 'The Sunken Vault', rank: null });
  });

  it('carries the C/B/A/S rank for a ranked run, identically for both world shapes', () => {
    const riftFloor = { name: 'The Shattered Archive', tier: 'B' };
    const sim = buildOverworldMapModel(
      input(withRiftFloor(makeOverworldWorld('sim'), riftFloor), LABELS_ZOOM),
    );
    const client = buildOverworldMapModel(
      input(withRiftFloor(makeOverworldWorld('client'), riftFloor), LABELS_ZOOM),
    );
    expect(sim.rift).toEqual({ name: 'The Shattered Archive', rank: 'B' });
    expect(client.rift).toEqual(sim.rift);
  });
});

describe('active-quest objective areas (the classic POI blobs)', () => {
  // A kill quest whose target mob camps inside the committed zone band, so the
  // quest-area branch exercises real content rather than a synthetic fixture.
  function requireKillQuestInZone() {
    for (const q of Object.values(QUESTS)) {
      for (const obj of q.objectives) {
        if (obj.type !== 'kill') continue;
        const camp = CAMPS.find(
          (c) => c.mobId === obj.targetMobId && c.center.z >= ZONE.zMin && c.center.z < ZONE.zMax,
        );
        if (camp) return { quest: q, camp };
      }
    }
    throw new Error('expected a kill quest with a camp in the first zone');
  }
  const { quest } = requireKillQuestInZone();
  const activeLog = (): Map<string, QuestProgress> =>
    new Map([
      [
        quest.id,
        { questId: quest.id, counts: quest.objectives.map(() => 0), state: 'active' as const },
      ],
    ]);

  it('plots a blob over the target camp for an active kill quest (both shapes, identical)', () => {
    const sim = buildOverworldMapModel(input(makeOverworldWorld('sim', activeLog()), 1));
    const client = buildOverworldMapModel(input(makeOverworldWorld('client', activeLog()), 1));
    expect(sim.questAreas.length).toBeGreaterThan(0);
    expect(client.questAreas).toEqual(sim.questAreas);
    for (const a of sim.questAreas) {
      expect(a.radius).toBeGreaterThan(0);
      expect(Number.isFinite(a.mx)).toBe(true);
      expect(Number.isFinite(a.my)).toBe(true);
    }
  });

  it('plots nothing with an empty quest log or once the quest is turn-in ready', () => {
    expect(buildOverworldMapModel(input(makeOverworldWorld('sim'), 1)).questAreas).toEqual([]);
    const readyLog: Map<string, QuestProgress> = new Map([
      [
        quest.id,
        {
          questId: quest.id,
          counts: quest.objectives.map((o) => o.count),
          state: 'ready' as const,
        },
      ],
    ]);
    expect(
      buildOverworldMapModel(input(makeOverworldWorld('sim', readyLog), 1)).questAreas,
    ).toEqual([]);
  });

  it('scales the blob radius with the zoom level', () => {
    const z1 = buildOverworldMapModel(input(makeOverworldWorld('sim', activeLog()), 1));
    const z2 = buildOverworldMapModel(input(makeOverworldWorld('sim', activeLog()), 2));
    expect(z2.questAreas[0].radius).toBeCloseTo(z1.questAreas[0].radius * 2, 5);
  });

  it('numbers areas by the quest log acceptance order', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim', activeLog()), 1));
    // single-quest log: every area carries badge number 1
    for (const a of model.questAreas) expect(a.numbers).toEqual([1]);
  });

  it('drops the badges of an untracked quest and keeps the tracked numbering', () => {
    // Untracking is presentation state (quest_tracking_core): the quest stays in
    // the log and keeps its acceptance number, its BADGES just leave the map, the
    // same way its row leaves the atlas rail and the HUD tracker.
    const tracked = buildOverworldMapModel(input(makeOverworldWorld('sim', activeLog()), 1));
    expect(tracked.questAreas.length).toBeGreaterThan(0);
    const untracked = buildOverworldMapModel({
      ...input(makeOverworldWorld('sim', activeLog()), 1),
      untrackedQuestIds: new Set([quest.id]),
    });
    expect(untracked.questAreas).toEqual([]);
    // An unrelated id in the set changes nothing.
    const other = buildOverworldMapModel({
      ...input(makeOverworldWorld('sim', activeLog()), 1),
      untrackedQuestIds: new Set(['q_not_in_the_log']),
    });
    expect(other.questAreas).toEqual(tracked.questAreas);
  });

  it('plots one blob per gather-node cluster, and the zone cull keeps them', () => {
    // The gather branch of questObjectiveAreas is the one that groups a flat node
    // table into clusters (quest_targets.ts pushNodeCluster), and it is the one
    // this pure core can silently swallow: the zone-band cull here reads a
    // circle's CENTRE, so a cluster centroid landing outside the committed band
    // drops the blob from every map with nothing red. Nothing exercised a gather
    // objective through this core before, so nothing would have caught it.
    const gatherQuest = Object.values(QUESTS).find((q) =>
      q.objectives.some((o) => o.type === 'gather' && o.nodeType === 'ore'),
    );
    expect(gatherQuest, 'expected a quest with an ore gather objective').toBeDefined();
    if (!gatherQuest) return;
    const log: Map<string, QuestProgress> = new Map([
      [
        gatherQuest.id,
        {
          questId: gatherQuest.id,
          counts: gatherQuest.objectives.map(() => 0),
          state: 'active' as const,
        },
      ],
    ]);
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim', log), 1));
    // Both IWorld shapes, through the clustering path specifically. The existing
    // two-shape identity test above runs with an EMPTY quest log, so it never
    // reaches the gather branch at all; this makes the host-parity claim for that
    // branch real rather than structural.
    const client = buildOverworldMapModel(input(makeOverworldWorld('client', log), 1));
    expect(client.questAreas).toEqual(model.questAreas);
    const zoneOre = GATHER_NODES.filter(
      (n) => n.type === 'ore' && n.pos.z >= ZONE.zMin && n.pos.z < ZONE.zMax,
    );
    expect(zoneOre.length).toBeGreaterThan(1);
    // Survived the cull, and fewer blobs than nodes: a per-node implementation
    // would put one on each, which is the smear this replaced.
    expect(model.questAreas.length).toBeGreaterThan(0);
    expect(
      model.questAreas.length,
      `${model.questAreas.length} blobs for ${zoneOre.length} in-zone ore nodes`,
    ).toBeLessThan(zoneOre.length);
    for (const a of model.questAreas) {
      expect(Number.isFinite(a.mx)).toBe(true);
      expect(Number.isFinite(a.my)).toBe(true);
      expect(a.radius).toBeGreaterThan(0);
    }
  });

  it('hit-tests a hovered point to the objective identities under it (deduped)', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim', activeLog()), 1));
    const a = model.questAreas[0];
    // the blob carries its objective identity for the tooltip
    expect(a.objectives.length).toBeGreaterThan(0);
    const inside = questAreaObjectivesAt(model.questAreas, a.mx, a.my);
    expect(inside.length).toBeGreaterThan(0);
    expect(inside.some((r) => r.questId === quest.id)).toBe(true);
    // far outside every blob: nothing under the cursor
    expect(questAreaObjectivesAt(model.questAreas, -10_000, -10_000)).toEqual([]);
    // overlapping duplicates never repeat a ref
    const dup = questAreaObjectivesAt([...model.questAreas, ...model.questAreas], a.mx, a.my);
    expect(dup).toEqual(inside);
  });

  it('fills a reusable objective prefix in first-seen order without stale duplicates', () => {
    const first: QuestObjectiveRef = { questId: 'quest-a', objectiveIndex: 0 };
    const second: QuestObjectiveRef = { questId: 'quest-a', objectiveIndex: 1 };
    const third: QuestObjectiveRef = { questId: 'quest-b', objectiveIndex: 0 };
    const stale: QuestObjectiveRef = { questId: 'stale', objectiveIndex: 99 };
    const output = [stale, stale, stale];
    const areas = [
      { mx: 0, my: 0, radius: 5, objectives: [first, second], numbers: [1] },
      {
        mx: 1,
        my: 0,
        radius: 5,
        objectives: [{ ...first }, third],
        numbers: [1, 2],
      },
    ];

    const activeCount = questAreaObjectivesAtInto(areas, 0, 0, output);
    expect(activeCount).toBe(3);
    expect(output).toEqual([first, second, third]);

    const retainedCapacity = [...output];
    expect(questAreaObjectivesAtInto(areas, 100, 100, output)).toBe(0);
    expect(output).toEqual(retainedCapacity);
  });
});

describe('world-quest zone markers', () => {
  it.each(['sim', 'client'] as const)(
    'marks only the glider instructor when selected (%s)',
    (shape) => {
      const world = makeOverworldWorld(shape, new Map(), 20);
      const zone = ZONES.find((entry) => entry.id === 'galecrest')!;
      const model = buildOverworldMapModel({
        ...input(world, 1),
        zone,
        selectedWorldQuestId: WORLD_QUEST_GLIDER.id,
      });
      const marker = model.worldQuests.find((entry) => entry.questId === WORLD_QUEST_GLIDER.id)!;
      expect(marker).toBeDefined();
      expect(marker.areaVisible).toBe(false);
      expect(marker.radius).toBe(0);
      const { x, z } = GLIDER_NPC_DEF.pos;
      expect(marker.mx).toBeCloseTo(
        ((model.region.maxX - x) / (model.region.maxX - model.region.minX)) * CANVAS,
      );
      expect(marker.my).toBeCloseTo(
        ((model.region.maxZ - z) / (model.region.maxZ - model.region.minZ)) * CANVAS,
      );
      expect(WORLD_QUEST_GLIDER.area.radius).toBe(330);
    },
  );
  const quest = (() => {
    const found = WORLD_QUESTS.find((candidate) => candidate.zoneId === ZONE.id);
    if (!found) throw new Error('expected a world quest in the first zone');
    return found;
  })();

  function progress(
    state: WorldQuestProgress['state'],
    extras: Partial<WorldQuestProgress> = {},
  ): Map<string, WorldQuestProgress> {
    return new Map([[quest.id, { questId: quest.id, count: 2, state, ...extras }]]);
  }

  it('projects the daily objectives, including both Galecrest challenges', () => {
    let projected = 0;
    for (const zone of ZONES) {
      const world = makeOverworldWorld('sim', new Map(), 20);
      world.player.pos.x = ((zone.xMin ?? -500) + (zone.xMax ?? 500)) / 2;
      world.player.pos.z = (zone.zMin + zone.zMax) / 2;
      const model = buildOverworldMapModel({ ...input(world, 1), zone });
      expect(model.worldQuests.length, zone.id).toBe(
        zone.id === 'proving_shore'
          ? 0
          : zone.id === 'galecrest' || zone.id === 'evergarden'
            ? 2
            : 1,
      );
      if (model.worldQuests[0]) {
        expect(model.worldQuests[0].radius, zone.id).toBeGreaterThan(0);
        projected++;
      }
    }
    // 14: Proving Shore left the daily rotation.
    expect(projected).toBe(14);
  });

  it('appears from its minimum level in both hosts and changes to active state', () => {
    const below = buildOverworldMapModel(
      input(makeOverworldWorld('sim', new Map(), quest.minLevel - 1), 1),
    );
    expect(below.worldQuests).toEqual([]);

    const sim = buildOverworldMapModel(
      input(makeOverworldWorld('sim', new Map(), quest.minLevel), 1),
    );
    const client = buildOverworldMapModel(
      input(makeOverworldWorld('client', new Map(), quest.minLevel), 1),
    );
    expect(sim.worldQuests).toEqual(client.worldQuests);
    expect(sim.worldQuests).toEqual([
      expect.objectContaining({ questId: quest.id, state: 'available' }),
    ]);

    const active = buildOverworldMapModel(
      input(makeOverworldWorld('sim', new Map(), quest.minLevel, progress('active')), 1),
    );
    expect(active.worldQuests[0]).toMatchObject({ questId: quest.id, state: 'active' });
  });

  it('stays hidden when a legacy server never advertises a world-quest cycle', () => {
    const legacy = buildOverworldMapModel(
      input(makeOverworldWorld('client', new Map(), quest.minLevel, new Map(), ''), 1),
    );
    expect(legacy.worldQuests).toEqual([]);
  });

  it('hides a completed cycle entry and scales/hit-tests the live emblem', () => {
    const completed = buildOverworldMapModel(
      input(makeOverworldWorld('sim', new Map(), quest.minLevel, progress('completed')), 1),
    );
    expect(completed.worldQuests).toEqual([]);

    const practice = buildOverworldMapModel(
      input(
        makeOverworldWorld(
          'sim',
          new Map(),
          quest.minLevel,
          progress('active', { practiceOnly: true }),
        ),
        1,
      ),
    );
    expect(practice.worldQuests).toEqual([]);

    const atQuest = (zoom: number) => {
      const world = makeOverworldWorld('sim', new Map(), quest.minLevel);
      world.player.pos.x = quest.area.x;
      world.player.pos.z = quest.area.z;
      return buildOverworldMapModel(input(world, zoom));
    };
    const z1 = atQuest(1);
    const z2 = atQuest(2);
    const marker = z1.worldQuests[0];
    expect(z2.worldQuests[0].radius).toBeCloseTo(marker.radius * 2, 5);
    expect(worldQuestMarkerAt(z1.worldQuests, marker.mx, marker.my, 14)).toBe(marker);
    expect(worldQuestMarkerAt(z1.worldQuests, -10_000, -10_000, 14)).toBeNull();
  });

  it('keeps the objective area hidden until its icon is selected', () => {
    const hidden = buildOverworldMapModel(
      input(makeOverworldWorld('sim', new Map(), quest.minLevel), 1),
    );
    const revealed = buildOverworldMapModel({
      ...input(makeOverworldWorld('sim', new Map(), quest.minLevel), 1),
      selectedWorldQuestId: quest.id,
    });
    expect(hidden.worldQuests[0]).toMatchObject({ questId: quest.id, areaVisible: false });
    expect(revealed.worldQuests[0]).toMatchObject({ questId: quest.id, areaVisible: true });
  });
});

describe('world-boss zone markers', () => {
  const boss = WORLD_BOSSES[0];
  const bossZone = zoneAt(boss.pos.x, boss.pos.z);

  function bossModel(shape: 'sim' | 'client', completed = false) {
    const world = makeOverworldWorld(shape) as IWorld & {
      raidLockouts(): Array<{ id: string; msRemaining: number }>;
      worldBossActive(bossId: string): boolean;
    };
    world.worldBossActive = (bossId) => bossId === boss.templateId;
    world.raidLockouts = () =>
      completed ? [{ id: worldBossLockoutId(boss.templateId), msRemaining: 60_000 }] : [];
    return buildOverworldMapModel({ ...input(world, 1), zone: bossZone });
  }

  it('projects the fixed boss location identically in both hosts while its lockout is absent', () => {
    const sim = bossModel('sim');
    const client = bossModel('client');

    expect(sim.worldBosses).toEqual(client.worldBosses);
    expect(sim.worldBosses).toEqual([expect.objectContaining({ bossId: boss.templateId })]);
    const marker = sim.worldBosses[0];
    expect(worldBossMarkerAt(sim.worldBosses, marker.mx, marker.my, 14)).toBe(marker);
    expect(marker).not.toHaveProperty('radius');
    expect(marker).not.toHaveProperty('areaVisible');
  });

  it('hides the marker after the personal-loot lockout marks the boss completed', () => {
    expect(bossModel('sim', true).worldBosses).toEqual([]);
    expect(bossModel('client', true).worldBosses).toEqual([]);
  });

  it('hides the marker while the scheduled boss is not alive', () => {
    const world = makeOverworldWorld('sim');
    expect(buildOverworldMapModel({ ...input(world, 1), zone: bossZone }).worldBosses).toEqual([]);
  });
});

// Zone-map gather nodes: every authored ore/wood/herb in the committed zone,
// at full-zone zoom (the surface the player asked for) and when zoomed in.
// Distinct from the quest-area gather blobs above (those only mark active
// collect objectives and cluster them).
describe('zone-map gather nodes', () => {
  const zoneNodes = GATHER_NODES.filter((n) => n.zoneId === ZONE.id);

  it('emits every in-zone node at full-zone zoom (zoom 1), with both world shapes equal', () => {
    expect(zoneNodes.length).toBeGreaterThan(0);
    const sim = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    const client = buildOverworldMapModel(input(makeOverworldWorld('client'), 1));
    expect(sim.gatherNodes).toEqual(client.gatherNodes);
    expect(sim.gatherNodes).toHaveLength(zoneNodes.length);
    // All three profession types appear (eastbrook has six of each).
    const types = new Set(sim.gatherNodes.map((n) => n.type));
    expect(types).toEqual(new Set(['ore', 'wood', 'herb']));
    // Toolless viewer: every node is locked (#2343), and the stub marks ready.
    for (const n of sim.gatherNodes) {
      expect(n.locked).toBe(true);
      expect(n.ready).toBe(true);
      expect(n.nodeId).toMatch(/^(ore|wood|herb)_/);
      expect(Number.isFinite(n.mx)).toBe(true);
      expect(Number.isFinite(n.my)).toBe(true);
    }
  });

  it('projects a known node to the world-region transform (+X is map-left)', () => {
    const vein = zoneNodes.find((n) => n.id === 'ore_eastbrook_1');
    expect(vein, 'ore_eastbrook_1 is the Copper Dig pin').toBeDefined();
    if (!vein) return;
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    const marker = model.gatherNodes.find((n) => n.nodeId === vein.id);
    expect(marker).toBeDefined();
    if (!marker) return;
    const r = model.region;
    expect(marker.mx).toBeCloseTo(((r.maxX - vein.pos.x) / (r.maxX - r.minX)) * CANVAS, 6);
    expect(marker.my).toBeCloseTo(((r.maxZ - vein.pos.z) / (r.maxZ - r.minZ)) * CANVAS, 6);
  });

  it('composes ready and locked independently (cooldown can still be unlocked)', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      inventory: { itemId: string; count: number }[];
      gatheringProficiency: Record<string, number>;
      nodeHarvestableByMe: (id: string) => boolean;
    };
    // A copper pick (tier 1 mining) unlocks ore; wood AND herb stay locked
    // without their tools (each profession resolves its own tool scan, so a
    // wrong NODE_HARVEST_TABLE professionId shows here). Mark the first
    // eastbrook ore on cooldown for this viewer.
    world.inventory = [{ itemId: 'copper_mining_pick', count: 1 }];
    world.gatheringProficiency = { mining: 1 };
    const coolId = 'ore_eastbrook_1';
    world.nodeHarvestableByMe = (id) => id !== coolId;
    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    const ore = model.gatherNodes.filter((n) => n.type === 'ore');
    const wood = model.gatherNodes.filter((n) => n.type === 'wood');
    const herb = model.gatherNodes.filter((n) => n.type === 'herb');
    expect(ore.length).toBeGreaterThan(0);
    expect(wood.length).toBeGreaterThan(0);
    expect(herb.length).toBeGreaterThan(0);
    for (const n of ore) expect(n.locked).toBe(false);
    for (const n of wood) expect(n.locked).toBe(true);
    for (const n of herb) expect(n.locked).toBe(true);
    const cooled = model.gatherNodes.find((n) => n.nodeId === coolId);
    expect(cooled).toMatchObject({ ready: false, locked: false, type: 'ore' });
  });

  it('reads each node tier through the wield gate (mixed-tier zone, both boundary sides)', () => {
    const mirefen = ZONES[1];
    expect(mirefen.id, 'the mixed-tier zone this test leans on').toBe('mirefen_marsh');
    const build = (
      inventory: { itemId: string; count: number }[],
      proficiency: Record<string, number> | undefined,
    ) => {
      const world = makeOverworldWorld('sim') as unknown as {
        inventory: unknown;
        gatheringProficiency: unknown;
        gatherNodes: unknown;
      };
      world.inventory = inventory;
      world.gatheringProficiency = proficiency;
      // A site's grade is live state (IWorld.gatherNodes): Mirefen's first vein
      // stands as copper (grade 1) and its second as iron (grade 2) here.
      world.gatherNodes = GATHER_NODES.map((n) =>
        n.id === 'ore_mirefen_1'
          ? asSiteGrade(n, 1)
          : n.id === 'ore_mirefen_2'
            ? asSiteGrade(n, 2)
            : n,
      );
      return buildOverworldMapModel({
        ...input(world as unknown as IWorld, 1),
        zone: mirefen,
      });
    };
    const lockOf = (model: { gatherNodes: { nodeId: string; locked: boolean }[] }, id: string) =>
      model.gatherNodes.find((n) => n.nodeId === id)?.locked;
    // A tier-1 pick works tier-1 veins only: the per-node tier read.
    const copper = build([{ itemId: 'copper_mining_pick', count: 1 }], { mining: 1 });
    expect(lockOf(copper, 'ore_mirefen_1')).toBe(false);
    expect(lockOf(copper, 'ore_mirefen_2')).toBe(true);
    // An iron (tier 2) pick wields at proficiency 40 exactly (the shipped
    // TIER2 wield floor, pinned as a literal)...
    const wields = build([{ itemId: 'iron_mining_pick', count: 1 }], { mining: 40 });
    expect(lockOf(wields, 'ore_mirefen_1')).toBe(false);
    expect(lockOf(wields, 'ore_mirefen_2')).toBe(false);
    // ...and degrades at 39: the same owned pick still works as the best
    // lower tier the counter can wield, so tier-1 veins open while tier-2
    // veins stay locked (the wield arm, not the tier compare).
    const under = build([{ itemId: 'iron_mining_pick', count: 1 }], { mining: 39 });
    expect(lockOf(under, 'ore_mirefen_1')).toBe(false);
    expect(lockOf(under, 'ore_mirefen_2')).toBe(true);
    // A client mirror before its first gprof delta has NO proficiency map at
    // all: the read coerces to 0, so an owned higher tool degrades to tier 1.
    const preGprof = build([{ itemId: 'iron_mining_pick', count: 1 }], undefined);
    expect(lockOf(preGprof, 'ore_mirefen_1')).toBe(false);
    expect(lockOf(preGprof, 'ore_mirefen_2')).toBe(true);
  });

  it('locked agrees with the minimap classifier for every in-zone node', () => {
    // The map inlines the memoized lock resolve; isNodeToolLockedFor is the
    // classifier the minimap and the node tooltip share. A mixed inventory
    // (ore unlocked, wood/herb locked) keeps both arms of the comparison live.
    const world = makeOverworldWorld('sim') as unknown as {
      inventory: { itemId: string; count: number }[];
      gatheringProficiency: Record<string, number>;
    };
    world.inventory = [{ itemId: 'copper_mining_pick', count: 1 }];
    world.gatheringProficiency = { mining: 1 };
    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    const locks = new Set(model.gatherNodes.map((n) => n.locked));
    expect(locks).toEqual(new Set([true, false]));
    for (const marker of model.gatherNodes) {
      const content = GATHER_NODES.find((c) => c.id === marker.nodeId);
      expect(content).toBeDefined();
      if (!content) continue;
      expect(marker.locked, `${marker.nodeId} lock agrees with isNodeToolLockedFor`).toBe(
        isNodeToolLockedFor(world as unknown as IWorld, content),
      );
    }
  });

  it('memoizes the tool scan per profession and reads proficiency once per build', () => {
    let inventoryReads = 0;
    let proficiencyReads = 0;
    const world = makeOverworldWorld('sim') as unknown as Record<string, unknown>;
    Object.defineProperty(world, 'inventory', {
      get: () => {
        inventoryReads += 1;
        return [];
      },
    });
    Object.defineProperty(world, 'gatheringProficiency', {
      get: () => {
        proficiencyReads += 1;
        return {};
      },
    });
    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    // The loop genuinely crossed every node (the count proves the scan ran).
    expect(model.gatherNodes).toHaveLength(zoneNodes.length);
    // One viewerUsableToolTier resolve per profession, never per node.
    expect(inventoryReads).toBe(3);
    // The proficiency map is hoisted beside the memo: one read for a defined
    // map like this stub's. (An undefined getter cannot stick in `??=` and
    // re-reads per profession; that pre-gprof arm is covered by the wield
    // test above, and correctness there is the fail-closed lock.)
    expect(proficiencyReads).toBe(1);
  });

  it('hit-tests the nearest gather icon and misses outside the radius', () => {
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    // Copper Dig ores sit on top of each other at zone scale, so pick the
    // node that is farthest from every other gather marker: a tiny offset
    // then still resolves to THAT icon, not a neighbour.
    let node = model.gatherNodes[0];
    let bestMin = -1;
    for (const candidate of model.gatherNodes) {
      let minD2 = Number.POSITIVE_INFINITY;
      for (const other of model.gatherNodes) {
        if (other === candidate) continue;
        const dx = other.mx - candidate.mx;
        const dy = other.my - candidate.my;
        minD2 = Math.min(minD2, dx * dx + dy * dy);
      }
      if (minD2 > bestMin) {
        bestMin = minD2;
        node = candidate;
      }
    }
    expect(gatherNodeMarkerAt(model.gatherNodes, node.mx, node.my)).toBe(node);
    expect(gatherNodeMarkerAt(model.gatherNodes, node.mx + 2, node.my - 2)).toBe(node);
    // Pin the radius itself, both sides of the boundary (an isolated node, so
    // no neighbour can absorb the outside probe).
    expect(
      gatherNodeMarkerAt(model.gatherNodes, node.mx + MAP_GATHER_NODE_HIT_RADIUS - 0.5, node.my),
    ).toBe(node);
    expect(
      gatherNodeMarkerAt(model.gatherNodes, node.mx + MAP_GATHER_NODE_HIT_RADIUS + 0.5, node.my),
    ).toBeNull();
    expect(gatherNodeMarkerAt([], node.mx, node.my)).toBeNull();
  });

  it('resolves the NEAREST icon in a tight field (not the first, not the last)', () => {
    // Site nodes stand 30yd circles apart, so the live list is staged: three
    // Eastbrook veins standing ~4px apart at zone scale, so a probe near one
    // keeps its neighbours inside the radius too: first-wins, last-wins, and
    // nearest-wins genuinely disagree here.
    const ydPerPx = FULL_SPAN / CANVAS;
    const base = GATHER_NODES.find((n) => n.id === 'ore_eastbrook_1')!;
    const tight = ['ore_eastbrook_1', 'ore_eastbrook_2', 'ore_eastbrook_3'].map((id, i) => {
      const row = GATHER_NODES.find((n) => n.id === id)!;
      return { ...row, pos: { x: base.pos.x + i * 4 * ydPerPx, z: base.pos.z } };
    });
    const model = buildOverworldMapModel(
      input(withGatherNodes(makeOverworldWorld('sim'), tight), 1),
    );
    expect(model.gatherNodes.map((n) => n.nodeId)).toEqual([
      'ore_eastbrook_1',
      'ore_eastbrook_2',
      'ore_eastbrook_3',
    ]);
    const first = model.gatherNodes.find((n) => n.nodeId === 'ore_eastbrook_1');
    const last = model.gatherNodes.find((n) => n.nodeId === 'ore_eastbrook_3');
    expect(first).toBeDefined();
    expect(last).toBeDefined();
    if (!first || !last) return;
    const d2 = (ax: number, ay: number, bx: number, by: number) =>
      (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
    const r2 = MAP_GATHER_NODE_HIT_RADIUS * MAP_GATHER_NODE_HIT_RADIUS;
    // Fixture guard: each probe keeps BOTH veins in radius, so the scan has a
    // real choice to make (a drifted content layout would silently defuse
    // this test without it).
    const probeFirst = { mx: first.mx + 1, my: first.my + 1 };
    const probeLast = { mx: last.mx + 1, my: last.my + 1 };
    expect(d2(probeFirst.mx, probeFirst.my, last.mx, last.my)).toBeLessThanOrEqual(r2);
    expect(d2(probeLast.mx, probeLast.my, first.mx, first.my)).toBeLessThanOrEqual(r2);
    // Biased toward the FIRST vein in model order: a last-wins scan fails.
    expect(gatherNodeMarkerAt(model.gatherNodes, probeFirst.mx, probeFirst.my)).toBe(first);
    // Biased toward the LAST vein in the field: a first-wins scan fails.
    expect(gatherNodeMarkerAt(model.gatherNodes, probeLast.mx, probeLast.my)).toBe(last);
  });

  it('drops every node when only the committed zone id differs (the id filter alone)', () => {
    // Same frame as Eastbrook, a different committed zone id: every Eastbrook
    // node still projects inside the view rect, so ONLY the zone-id guard can
    // empty this model. The live list holds Eastbrook's nodes alone (Mirefen's
    // first sites stand inside the Eastbrook frame's padding, and under a
    // Mirefen id they would rightly show), so the leak test below cannot see a
    // deleted id filter; this one can.
    const eastbrookOnly = GATHER_NODES.filter((n) => n.zoneId === ZONE.id);
    const own = buildOverworldMapModel(
      input(withGatherNodes(makeOverworldWorld('sim'), eastbrookOnly), 1),
    );
    expect(own.gatherNodes.length).toBeGreaterThan(0); // non-vacuity: they DO project
    const model = buildOverworldMapModel({
      ...input(withGatherNodes(makeOverworldWorld('sim'), eastbrookOnly), 1),
      zone: { ...ZONE, id: ZONES[1].id },
    });
    expect(model.gatherNodes).toEqual([]);
  });

  it('culls nodes outside the zoomed view rect (pan pays only for what is on screen)', () => {
    // zoom 3 framed at the player: the visible square is 120yd wide and the
    // cull pads it by the marker margin, so the band runs to +-84yd. Site nodes
    // move, so the live list is staged around the player: one node in plain
    // view, one just inside each of three pad edges, and one just past each of
    // three edges, so a cull that stopped culling and one that culled
    // everything both red.
    const world = makeOverworldWorld('sim');
    const p = world.player.pos;
    const at = (id: string, dx: number, dz: number) => {
      const row = GATHER_NODES.find((n) => n.id === id)!;
      return { ...row, pos: { x: p.x + dx, z: p.z + dz } };
    };
    const staged = [
      at('wood_eastbrook_2', -10, 5), // in plain view
      at('wood_eastbrook_3', -79, 0), // inside the west pad
      at('ore_eastbrook_1', -89, 0), // past the west bound
      at('herb_eastbrook_5', 89, 0), // past the east bound
      at('herb_eastbrook_4', 0, -79), // inside the south pad
      at('wood_eastbrook_5', 0, 89), // past the north bound
      at('ore_eastbrook_2', 79, 0), // inside the east pad
    ];
    const model = buildOverworldMapModel(input(withGatherNodes(world, staged), 3));
    const kept = new Set(model.gatherNodes.map((n) => n.nodeId));
    expect(kept.has('wood_eastbrook_2')).toBe(true);
    expect(kept.has('wood_eastbrook_3')).toBe(true);
    expect(kept.has('ore_eastbrook_1')).toBe(false);
    expect(kept.has('herb_eastbrook_5')).toBe(false);
    expect(kept.has('herb_eastbrook_4')).toBe(true);
    expect(kept.has('wood_eastbrook_5')).toBe(false);
    expect(kept.has('ore_eastbrook_2')).toBe(true);
    expect(model.gatherNodes).toHaveLength(4);
  });

  it('never leaks nodes from another zone into the committed zone model', () => {
    const foreign = GATHER_NODES.find((n) => n.zoneId !== ZONE.id);
    expect(foreign).toBeDefined();
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    expect(model.gatherNodes.some((n) => n.nodeId === foreign?.id)).toBe(false);
    for (const n of model.gatherNodes) {
      const content = GATHER_NODES.find((c) => c.id === n.nodeId);
      expect(content?.zoneId).toBe(ZONE.id);
    }
  });
});

describe('zone-map civic services', () => {
  it('projects mailbox and noticeboard centers from the IWorld service snapshot', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      questState: () => 'unavailable';
      stationPlacements: unknown[];
    };
    world.questState = () => 'unavailable';
    world.stationPlacements = [];
    const mailbox = { x: 42, z: ZONE_CZ + 37 };
    const noticeboard = noticeboardAt(-44, ZONE_CZ - 31);
    const services: WorldServicesDef = {
      mailboxes: [mailbox],
      noticeboards: [noticeboard],
    };

    const model = buildOverworldMapModel(
      input(world as unknown as IWorld, 1, NO_DECOR, PROPS, services),
    );
    const project = (x: number, z: number) => ({
      mx: ((model.region.maxX - x) / (model.region.maxX - model.region.minX)) * CANVAS,
      my: ((model.region.maxZ - z) / (model.region.maxZ - model.region.minZ)) * CANVAS,
    });

    expect(model.services).toEqual([
      { ...project(mailbox.x, mailbox.z), kind: 'mailbox' },
      { ...project(noticeboard.x, noticeboard.z), kind: 'noticeboard' },
    ]);
    expect(model.services[1]).not.toEqual(
      expect.objectContaining(
        project(noticeboard.frontStandingPoint.x, noticeboard.frontStandingPoint.z),
      ),
    );
  });

  it('does not infer services from live entities when custom content omits the snapshot', () => {
    const world = makeOverworldWorld('client') as unknown as {
      entities: Map<number, unknown>;
    };
    world.entities.set(99, {
      id: 99,
      kind: 'object',
      templateId: 'mailbox',
      pos: { x: 0, z: ZONE_CZ },
    });
    world.entities.set(100, {
      id: 100,
      kind: 'object',
      templateId: 'noticeboard_eastbrook',
      pos: { x: 5, z: ZONE_CZ },
    });

    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    expect(model.services).toEqual([]);
  });

  it('filters services by committed zone and zoomed view, and never emits muster boards', () => {
    const muster = BUILTIN_WORLD.services?.musterBoards?.[0];
    if (!muster) throw new Error('expected the built-in muster-board fixture');
    const world = makeOverworldWorld('sim') as unknown as {
      questState: () => 'unavailable';
      stationPlacements: unknown[];
    };
    world.questState = () => 'unavailable';
    world.stationPlacements = [];
    const services: WorldServicesDef = {
      mailboxes: [
        { x: 20, z: ZONE_CZ + 10 },
        { x: ZONE_MAX_X - 1, z: ZONE_CZ },
        { x: ZONE_MAX_X + 1, z: ZONE_CZ },
      ],
      noticeboards: [noticeboardAt(-20, ZONE_CZ - 10)],
      musterBoards: [
        {
          ...muster,
          x: 0,
          z: ZONE_CZ,
          frontStandingPoint: { x: 0, z: ZONE_CZ - 2 },
        },
      ],
    };

    const model = buildOverworldMapModel(
      input(world as unknown as IWorld, 3, NO_DECOR, PROPS, services),
    );
    expect(model.services.map((service) => service.kind)).toEqual(['mailbox', 'noticeboard']);
    expect(model.services).toHaveLength(2);
  });

  it('never clamps off-screen services or stations onto a zoomed map edge', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      questState: () => 'unavailable';
      player: { pos: { x: number; z: number } };
      stationPlacements: unknown[];
    };
    world.questState = () => 'unavailable';
    world.player.pos = { x: 0, z: ZONE_CZ };
    world.stationPlacements = [
      {
        id: 'offscreen_forge',
        type: 'forge',
        zoneId: ZONE.id,
        pos: { x: 50, z: ZONE_CZ },
        masterNpcId: 'custom_master',
      },
      {
        id: 'edge_loom',
        type: 'loom',
        zoneId: ZONE.id,
        pos: { x: 29, z: ZONE_CZ },
        masterNpcId: 'custom_master',
      },
    ];
    const model = buildOverworldMapModel(
      input(world as unknown as IWorld, MAP_MAX_ZOOM, NO_DECOR, PROPS, {
        mailboxes: [
          { x: 50, z: ZONE_CZ },
          { x: -29, z: ZONE_CZ },
        ],
      }),
    );

    expect(model.region).toMatchObject({ minX: -30, maxX: 30 });
    expect(model.services).toHaveLength(1);
    expect(model.stations).toHaveLength(1);
    expect(model.services[0].mx).toBeLessThanOrEqual(CANVAS - 8);
    expect(model.stations[0].mx).toBeGreaterThanOrEqual(8);
  });

  it.each([
    {
      edge: 'left',
      point: { x: FULL_SPAN / MAP_MAX_ZOOM / 2, z: ZONE_CZ },
      axis: 'mx' as const,
      expected: 12,
    },
    {
      edge: 'right',
      point: { x: -FULL_SPAN / MAP_MAX_ZOOM / 2, z: ZONE_CZ },
      axis: 'mx' as const,
      expected: CANVAS - 12,
    },
    {
      edge: 'top',
      point: { x: 0, z: ZONE_CZ + FULL_SPAN / MAP_MAX_ZOOM / 2 },
      axis: 'my' as const,
      expected: 12,
    },
    {
      edge: 'bottom',
      point: { x: 0, z: ZONE_CZ - FULL_SPAN / MAP_MAX_ZOOM / 2 },
      axis: 'my' as const,
      expected: CANVAS - 12,
    },
  ])(
    'keeps an on-screen $edge landmark at the exact standard edge inset',
    ({ point, axis, expected }) => {
      const world = makeOverworldWorld('sim') as unknown as {
        questState: () => 'unavailable';
        player: { pos: { x: number; z: number } };
        stationPlacements: unknown[];
      };
      world.questState = () => 'unavailable';
      world.player.pos = { x: 0, z: ZONE_CZ };
      world.stationPlacements = [];

      const model = buildOverworldMapModel(
        input(world as unknown as IWorld, MAP_MAX_ZOOM, NO_DECOR, PROPS, {
          mailboxes: [point],
        }),
      );

      expect(model.region).toMatchObject({ minX: -30, maxX: 30 });
      expect(model.services).toHaveLength(1);
      expect(model.services[0][axis]).toBe(expected);
    },
  );

  it('rejects both service kinds outside a rectangular committed zone but inside its view', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      questState: () => 'unavailable';
      stationPlacements: unknown[];
    };
    world.questState = () => 'unavailable';
    world.stationPlacements = [];
    const rectangularZone = {
      ...ZONE,
      id: 'narrow_service_zone',
      xMin: -50,
      xMax: 50,
      zMin: ZONE_CZ - 180,
      zMax: ZONE_CZ + 180,
      pois: [],
    };
    const model = buildOverworldMapModel({
      ...input(world as unknown as IWorld, 1, NO_DECOR, PROPS, {
        mailboxes: [{ x: 80, z: ZONE_CZ }],
        noticeboards: [noticeboardAt(-80, ZONE_CZ)],
      }),
      zone: rectangularZone,
    });
    expect(model.region.minX).toBeLessThan(-80);
    expect(model.region.maxX).toBeGreaterThan(80);
    expect(model.services).toEqual([]);
  });

  it('allocates services and stations deterministically clear of quest glyphs and one another', () => {
    const giverId = GIVER_QUEST.giverNpcId;
    if (!giverId) throw new Error('expected the fixture quest giver id');
    const giver = NPCS[giverId];
    if (!giver) throw new Error('expected the fixture quest giver definition');
    const world = makeOverworldWorld('sim') as unknown as {
      questState: (questId: string) => 'available' | 'unavailable';
      stationPlacements: unknown[];
    };
    world.questState = (questId) => (questId === GIVER_QUEST.id ? 'available' : 'unavailable');
    world.stationPlacements = [
      {
        id: 'collocated_forge',
        type: 'forge',
        zoneId: ZONE.id,
        pos: { ...giver.pos },
        masterNpcId: giver.id,
      },
    ];
    const services: WorldServicesDef = {
      mailboxes: [{ ...giver.pos }],
      noticeboards: [noticeboardAt(giver.pos.x, giver.pos.z)],
    };
    const mapInput = input(world as unknown as IWorld, 1, NO_DECOR, PROPS, services);

    const first = buildOverworldMapModel(mapInput);
    const second = buildOverworldMapModel(mapInput);
    expect(MAP_LANDMARK_SEPARATION).toBe(24);
    expect(first.services).toEqual(second.services);
    expect(first.stations).toEqual(second.stations);
    expect(first.services.map((service) => service.kind)).toEqual(['mailbox', 'noticeboard']);
    expect(first.npcs.length).toBeGreaterThan(0);
    const landmarks = [...first.services, ...first.stations];
    expect(landmarks).toHaveLength(3);
    // Every landmark stays within the world-yard nudge cap of its authored
    // projection (all three sources are collocated at the giver). At the
    // full-zone scale the 24px separation cannot be honored inside the cap,
    // so the badges overlap at their true spot instead of drifting: that IS
    // the contract now (the old unbounded search carried a badge 27 world
    // yards from the thing it marked).
    const authored = {
      mx: ((ZONE_CX + FULL_SPAN / 2 - giver.pos.x) / FULL_SPAN) * CANVAS,
      my: ((ZONE_CZ + FULL_SPAN / 2 - giver.pos.z) / FULL_SPAN) * CANVAS,
    };
    const maxNudgePx = MAP_LANDMARK_MAX_NUDGE_YD * (CANVAS / FULL_SPAN) + 1e-6;
    for (const landmark of landmarks) {
      expect(Math.hypot(landmark.mx - authored.mx, landmark.my - authored.my)).toBeLessThanOrEqual(
        maxNudgePx,
      );
    }
  });

  it('uses compact collision geometry without moving spatially truthful gather nodes', () => {
    const giverId = GIVER_QUEST.giverNpcId;
    if (!giverId) throw new Error('expected the fixture quest giver id');
    const giver = NPCS[giverId];
    if (!giver) throw new Error('expected the fixture quest giver definition');
    const world = makeOverworldWorld('sim') as unknown as {
      questState: (questId: string) => 'available' | 'unavailable';
      stationPlacements: unknown[];
    };
    world.questState = (questId) => (questId === GIVER_QUEST.id ? 'available' : 'unavailable');
    world.stationPlacements = [
      {
        id: 'collocated_forge',
        type: 'forge',
        zoneId: ZONE.id,
        pos: { ...giver.pos },
        masterNpcId: giver.id,
      },
    ];
    const services: WorldServicesDef = {
      mailboxes: [{ ...giver.pos }],
      noticeboards: [noticeboardAt(giver.pos.x, giver.pos.z)],
    };
    const standardInput = input(world as unknown as IWorld, 1, NO_DECOR, PROPS, services);
    const standard = buildOverworldMapModel({ ...standardInput, markerProfile: 'standard' });
    const compact = buildOverworldMapModel({ ...standardInput, markerProfile: 'compact' });

    expect(MAP_LANDMARK_PLACEMENT_BY_PROFILE).toEqual({
      standard: { separation: 24, edgeInset: 12 },
      compact: { separation: 34, edgeInset: 17 },
    });
    expect(Object.isFrozen(MAP_LANDMARK_PLACEMENT_BY_PROFILE)).toBe(true);
    expect(Object.isFrozen(MAP_LANDMARK_PLACEMENT_BY_PROFILE.compact)).toBe(true);
    expect(compact.gatherNodes).toEqual(standard.gatherNodes);

    // Both profiles hold the SAME world-yard nudge cap: at the full-zone
    // scale neither separation (24px or 34px) fits inside it for collocated
    // landmarks, so both keep the badges at their authored spot; the profile
    // geometry still matters at closer zooms, where the cap converts to more
    // pixels than the separation needs.
    const authored = {
      mx: ((ZONE_CX + FULL_SPAN / 2 - giver.pos.x) / FULL_SPAN) * CANVAS,
      my: ((ZONE_CZ + FULL_SPAN / 2 - giver.pos.z) / FULL_SPAN) * CANVAS,
    };
    const maxNudgePx = MAP_LANDMARK_MAX_NUDGE_YD * (CANVAS / FULL_SPAN) + 1e-6;
    for (const landmarks of [
      [...compact.services, ...compact.stations],
      [...standard.services, ...standard.stations],
    ]) {
      for (const landmark of landmarks) {
        expect(landmark.mx).toBeGreaterThan(0);
        expect(landmark.mx).toBeLessThan(CANVAS);
        expect(landmark.my).toBeGreaterThan(0);
        expect(landmark.my).toBeLessThan(CANVAS);
        expect(
          Math.hypot(landmark.mx - authored.mx, landmark.my - authored.my),
        ).toBeLessThanOrEqual(maxNudgePx);
      }
    }
  });

  it('caps every real Eastbrook station badge inside the world-yard nudge bound at zoom 1', () => {
    // The owner-reported bug: at the full-zone frame the constant-pixel
    // de-overlap search moved the Toolworks badge 27 world yards south, onto
    // a player standing on the strand. The cap converts to canvas pixels at
    // the live scale, so no badge may render further than
    // MAP_LANDMARK_MAX_NUDGE_YD from its authored projection at ANY zoom.
    const model = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    const zoneStations = STATIONS.filter((station) => station.zoneId === ZONE.id);
    expect(model.stations).toHaveLength(zoneStations.length);
    const maxNudgePx = MAP_LANDMARK_MAX_NUDGE_YD * (CANVAS / FULL_SPAN) + 1e-6;
    for (const station of zoneStations) {
      const marker = model.stations.find((candidate) => candidate.stationId === station.id);
      expect(marker).toBeDefined();
      if (!marker) continue;
      const mx = ((ZONE_CX + FULL_SPAN / 2 - station.pos.x) / FULL_SPAN) * CANVAS;
      const my = ((ZONE_CZ + FULL_SPAN / 2 - station.pos.z) / FULL_SPAN) * CANVAS;
      expect(Math.hypot(marker.mx - mx, marker.my - my)).toBeLessThanOrEqual(maxNudgePx);
    }
  });

  it('hit-tests the nearest displaced service marker and misses outside its touch radius', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      questState: () => 'unavailable';
      stationPlacements: unknown[];
    };
    world.questState = () => 'unavailable';
    world.stationPlacements = [];
    const services: WorldServicesDef = {
      mailboxes: [{ x: 30, z: ZONE_CZ }],
      noticeboards: [noticeboardAt(-30, ZONE_CZ)],
    };
    const model = buildOverworldMapModel(
      input(world as unknown as IWorld, 1, NO_DECOR, PROPS, services),
    );
    const marker = model.services[0];
    expect(marker).toBeDefined();
    if (!marker) return;
    expect(MAP_SERVICE_HIT_RADIUS).toBe(10);
    expect(serviceMarkerAt(model.services, marker.mx, marker.my)).toBe(marker);
    expect(
      serviceMarkerAt(model.services, marker.mx + MAP_SERVICE_HIT_RADIUS + 0.5, marker.my),
    ).toBeNull();
    expect(serviceMarkerAt([], marker.mx, marker.my)).toBeNull();

    const mailbox = { mx: 0, my: 0, kind: 'mailbox' as const };
    const noticeboard = { mx: 4, my: 0, kind: 'noticeboard' as const };
    expect(serviceMarkerAt([mailbox, noticeboard], 3, 0)).toBe(noticeboard);
    expect(serviceMarkerAt([mailbox], MAP_SERVICE_HIT_RADIUS, 0)).toBe(mailbox);
  });
});

describe('zone-map touch point-marker resolution', () => {
  const npc = { mx: 8, my: 0, kind: 'available' as const, quests: [] };
  const navigation = {
    mx: 2,
    my: 0,
    kind: 'delve-entrance' as const,
    delveId: DELVE_LIST[0].id,
  };
  const station = { mx: 4, my: 0, stationId: 'station', type: 'forge' as const };
  const service = { mx: 3, my: 0, kind: 'mailbox' as const };
  const gather = {
    mx: 0,
    my: 0,
    nodeId: 'node',
    type: 'ore' as const,
    ready: true,
    locked: false,
  };
  const farm = { mx: 6, my: 0, patchId: 'patch', zoneId: ZONE.id };

  it('uses a physical 20px radius and resolves overlapping targets globally by distance', () => {
    expect(MAP_TOUCH_POINT_HIT_RADIUS_CSS_PX).toBe(20);
    expect(
      mapPointMarkerHits([npc], [navigation], [service], [station], [gather], [farm], 0, 0, 20),
    ).toEqual([
      { kind: 'gather', marker: gather, distance2: 0 },
      { kind: 'navigation', marker: navigation, distance2: 4 },
      { kind: 'service', marker: service, distance2: 9 },
      { kind: 'station', marker: station, distance2: 16 },
      { kind: 'farm', marker: farm, distance2: 36 },
      { kind: 'npc', marker: npc, distance2: 64 },
    ]);
  });

  it('reuses its accepted-hit slots while preserving distance and tie ordering', () => {
    const output: MapPointMarkerHit[] = [];
    const tiedNpc = { ...npc, mx: 5 };
    const tiedNavigation = { ...navigation, mx: 5 };
    const tiedStation = { ...station, mx: 5 };
    const tiedService = { ...service, mx: 5 };
    const tiedGather = { ...gather, mx: 5 };
    const tiedFarm = { ...farm, mx: 5 };

    const firstCount = mapPointMarkerHitsInto(
      [tiedNpc],
      [tiedNavigation],
      [tiedService],
      [tiedStation],
      [tiedGather],
      [tiedFarm],
      0,
      0,
      5,
      output,
    );
    expect(firstCount).toBe(6);
    expect(output.map((hit) => hit.kind)).toEqual([
      'npc',
      'navigation',
      'station',
      'service',
      'gather',
      'farm',
    ]);
    const slots = new Set(output);

    const secondCount = mapPointMarkerHitsInto(
      [{ ...npc, mx: 4 }],
      [{ ...navigation, mx: 3 }],
      [{ ...service, mx: 2 }],
      [{ ...station, mx: 1 }],
      [{ ...gather, mx: 0 }],
      [{ ...farm, mx: 3 }],
      0,
      0,
      5,
      output,
    );
    expect(secondCount).toBe(6);
    expect(new Set(output)).toEqual(slots);
    expect(output.map((hit) => [hit.kind, hit.distance2])).toEqual([
      ['gather', 0],
      ['station', 1],
      ['service', 4],
      ['navigation', 9],
      ['farm', 9],
      ['npc', 16],
    ]);

    const missCount = mapPointMarkerHitsInto([], [], [], [], [], [], 0, 0, 5, output);
    expect(missCount).toBe(0);
    expect(output).toHaveLength(6);
    expect(new Set(output)).toEqual(slots);
  });

  it('breaks exact-distance ties in visual top order and excludes misses', () => {
    const tiedNpc = { ...npc, mx: 5 };
    const tiedNavigation = { ...navigation, mx: 5 };
    const tiedStation = { ...station, mx: 5 };
    const tiedService = { ...service, mx: 5 };
    const tiedGather = { ...gather, mx: 5 };
    const tiedFarm = { ...farm, mx: 5 };
    expect(
      mapPointMarkerHits(
        [tiedNpc],
        [tiedNavigation],
        [tiedService],
        [tiedStation],
        [tiedGather],
        [tiedFarm],
        0,
        0,
        5,
      ).map((hit) => hit.kind),
    ).toEqual(['npc', 'navigation', 'station', 'service', 'gather', 'farm']);
    expect(mapPointMarkerHits([tiedNpc], [], [], [], [], [], 0, 0, 4.9)).toEqual([]);
  });

  it('keeps a forgiving hover target across the full navigation painting', () => {
    expect(MAP_NAVIGATION_HIT_RADIUS).toBeGreaterThan(MAP_NPC_GLYPH_HIT_RADIUS);
    expect(
      mapPointMarkerHits(
        [],
        [navigation],
        [],
        [],
        [],
        [],
        navigation.mx + MAP_NAVIGATION_HIT_RADIUS,
        navigation.my,
        MAP_NPC_GLYPH_HIT_RADIUS,
      ).map((hit) => hit.kind),
    ).toEqual(['navigation']);
  });
});

describe('zone-map crafting stations', () => {
  const zoneStations = STATIONS.filter((station) => station.zoneId === ZONE.id);

  it('projects every active-world station in the committed zone with its stable identity', () => {
    const sim = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    const client = buildOverworldMapModel(input(makeOverworldWorld('client'), 1));
    expect(sim.stations).toEqual(client.stations);
    expect(sim.stations).toHaveLength(zoneStations.length);
    expect(new Set(sim.stations.map((station) => station.type))).toEqual(
      new Set(['forge', 'kitchens', 'loom', 'toolworks']),
    );

    for (const station of zoneStations) {
      const marker = sim.stations.find((candidate) => candidate.stationId === station.id);
      expect(marker).toBeDefined();
      expect(marker?.type).toBe(station.type);
      expect(Number.isFinite(marker?.mx)).toBe(true);
      expect(Number.isFinite(marker?.my)).toBe(true);
    }
  });

  it('reads the active IWorld station list and filters foreign-zone placements', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      stationPlacements: Array<{
        id: string;
        type: 'forge' | 'tannery';
        zoneId: string;
        pos: { x: number; z: number };
        masterNpcId: string;
      }>;
    };
    world.stationPlacements = [
      {
        id: 'custom_forge',
        type: 'forge',
        zoneId: ZONE.id,
        pos: { x: 28, z: ZONE_CZ + 30 },
        masterNpcId: 'custom_master',
      },
      {
        id: 'foreign_tannery',
        type: 'tannery',
        zoneId: ZONES[1].id,
        pos: { x: 28, z: ZONE_CZ + 30 },
        masterNpcId: 'foreign_master',
      },
    ];
    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    expect(model.stations).toHaveLength(1);
    expect(model.stations[0]).toMatchObject({ stationId: 'custom_forge', type: 'forge' });
  });

  it('pushes a station badge clear of an overlapping quest glyph only within the world-yard cap', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      questState: () => 'available';
    };
    world.questState = () => 'available';

    // Full-zone frame: the cap converts to fewer pixels than the required
    // separation, so badges hold their authored spot and overlap the glyphs
    // honestly (bounded drift) instead of walking yards away.
    const fullZone = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    expect(fullZone.stations.length).toBeGreaterThan(0);
    expect(fullZone.npcs.length).toBeGreaterThan(0);
    const maxNudgePx = MAP_LANDMARK_MAX_NUDGE_YD * (CANVAS / FULL_SPAN) + 1e-6;
    for (const station of zoneStations) {
      const marker = fullZone.stations.find((candidate) => candidate.stationId === station.id);
      expect(marker).toBeDefined();
      if (!marker) continue;
      const mx = ((ZONE_CX + FULL_SPAN / 2 - station.pos.x) / FULL_SPAN) * CANVAS;
      const my = ((ZONE_CZ + FULL_SPAN / 2 - station.pos.z) / FULL_SPAN) * CANVAS;
      expect(Math.hypot(marker.mx - mx, marker.my - my)).toBeLessThanOrEqual(maxNudgePx);
    }

    // Closer zoom over the town: the same cap now converts to more pixels
    // than the separation needs, so the classic de-overlap resumes and every
    // badge clears every quest glyph.
    const zoomed = buildOverworldMapModel({
      ...input(world as unknown as IWorld, 4),
      center: { x: -14, z: -102 },
    });
    expect(zoomed.stations.length).toBeGreaterThan(0);
    expect(zoomed.npcs.length).toBeGreaterThan(0);
    for (const station of zoomed.stations) {
      const nearest = Math.min(
        ...zoomed.npcs.map((npc) => Math.hypot(station.mx - npc.mx, station.my - npc.my)),
      );
      expect(nearest).toBeGreaterThanOrEqual(MAP_STATION_NPC_SEPARATION - 1e-6);
    }
  });
});

describe('atlas layer filters', () => {
  it('hides only player-selectable marker layers while retaining navigation and self', () => {
    const world = makeOverworldWorldWithParty('sim');
    const baseline = buildOverworldMapModel(input(world, LABELS_ZOOM));
    const model = buildOverworldMapModel({
      ...input(world, LABELS_ZOOM),
      filters: {
        quests: false,
        gather: false,
        dungeons: false,
        services: false,
        players: false,
      },
    });

    expect(model.questAreas).toEqual([]);
    expect(model.npcs).toEqual([]);
    expect(model.gatherNodes).toEqual([]);
    expect(model.portals).toEqual([]);
    expect(model.services).toEqual([]);
    expect(model.stations).toEqual([]);
    expect(model.allies).toEqual([]);
    expect(model.party).toEqual([]);
    expect(model.player).not.toBeNull();
    expect(model.navigation).toEqual(baseline.navigation);
  });

  it('projects the selected quest route from the player to the objective', () => {
    const world = makeOverworldWorld('sim');
    const route = { questId: 'q_wolves', x: 30, z: ZONE_CZ + 24 };
    const model = buildOverworldMapModel({ ...input(world, 1), route });

    expect(model.route).not.toBeNull();
    expect(model.route?.from).toEqual(
      expect.objectContaining({ mx: expect.any(Number), my: expect.any(Number) }),
    );
    expect(model.route?.to).toEqual(
      expect.objectContaining({ mx: expect.any(Number), my: expect.any(Number) }),
    );
    expect(model.route?.to).not.toEqual(model.route?.from);
  });
});

describe('zone-map farm patches', () => {
  const EASTBROOK_PATCH = FARM_PATCHES.find((patch) => patch.id === 'patch_eastbrook');

  it('projects the committed zone patch anchor identically on both hosts', () => {
    expect(EASTBROOK_PATCH).toBeDefined();
    if (!EASTBROOK_PATCH) return;
    const sim = buildOverworldMapModel(input(makeOverworldWorld('sim'), 1));
    const client = buildOverworldMapModel(input(makeOverworldWorld('client'), 1));
    expect(sim.farmPatches).toEqual(client.farmPatches);
    expect(sim.farmPatches).toHaveLength(1);
    expect(sim.farmPatches[0]).toMatchObject({
      patchId: 'patch_eastbrook',
      zoneId: ZONE.id,
    });
    expect(Number.isFinite(sim.farmPatches[0].mx)).toBe(true);
    expect(Number.isFinite(sim.farmPatches[0].my)).toBe(true);
  });

  it('caps the farm-patch badge inside the world-yard nudge bound like other landmarks', () => {
    // The release/v0.41.0 merge landed the patch loop WITHOUT the cap the
    // release had threaded through every other placeLandmarkBadge call, so
    // the one badge that marks a place a player walks back to every day was
    // the one badge still free to drift up to MAP_LANDMARK_PLACEMENT_STEPS
    // pixels (about 30 yards at the full-zone frame). Decisive fixture: a
    // mailbox badge is placed first, exactly on the patch's projection, so the
    // farm badge MUST collide. Under the cap (6.2 px here: 4 yd over the 360 yd
    // span at 560 px, which stepLimit rounds to 6) no candidate inside the cap
    // clears the 24 px separation, so the badge stays at its
    // authored projection; without the cap the search walks to the first
    // clear ring, 24 px out, three times the bound. The real Eastbrook patch
    // is not displaced at zoom 1, which is why the fixture is synthetic.
    const world = makeOverworldWorld('sim') as unknown as {
      questState: () => 'unavailable';
      stationPlacements: unknown[];
      farmPatches: Array<{
        id: string;
        zoneId: string;
        tier: number;
        x: number;
        z: number;
        beds: readonly { id: string; x: number; z: number }[];
      }>;
    };
    world.questState = () => 'unavailable';
    world.stationPlacements = [];
    const site = { x: 24, z: ZONE_CZ + 24 };
    world.farmPatches = [
      { id: 'crowded_patch', zoneId: ZONE.id, tier: 1, x: site.x, z: site.z, beds: [] },
    ];
    const services: WorldServicesDef = { mailboxes: [{ x: site.x, z: site.z }] };
    const model = buildOverworldMapModel(
      input(world as unknown as IWorld, 1, NO_DECOR, PROPS, services),
    );
    expect(model.services).toHaveLength(1);
    expect(model.farmPatches).toHaveLength(1);
    const mx = ((ZONE_CX + FULL_SPAN / 2 - site.x) / FULL_SPAN) * CANVAS;
    const my = ((ZONE_CZ + FULL_SPAN / 2 - site.z) / FULL_SPAN) * CANVAS;
    // The blocker really sits on the projection (the collision is real).
    expect(Math.hypot(model.services[0].mx - mx, model.services[0].my - my)).toBeLessThan(1e-6);
    // The cap itself is a literal pin, not only an input to the arithmetic
    // below: every other bound in this file derives from the same constant
    // the production code reads, so widening the cap (4 to 12 keeps 12 yd
    // under the 24 px separation at this frame) would move both sides
    // together and leave every arm green (11m QA).
    expect(MAP_LANDMARK_MAX_NUDGE_YD).toBe(4);
    const maxNudgePx = MAP_LANDMARK_MAX_NUDGE_YD * (CANVAS / FULL_SPAN) + 1e-6;
    expect(maxNudgePx).toBeLessThan(MAP_LANDMARK_SEPARATION);
    const drift = Math.hypot(model.farmPatches[0].mx - mx, model.farmPatches[0].my - my);
    expect(drift).toBeLessThanOrEqual(maxNudgePx);
  });

  it('reads the active IWorld patch list and filters foreign-zone sites', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      farmPatches: Array<{
        id: string;
        zoneId: string;
        tier: number;
        x: number;
        z: number;
        beds: readonly { id: string; x: number; z: number }[];
      }>;
    };
    world.farmPatches = [
      { id: 'custom_patch', zoneId: ZONE.id, tier: 1, x: 24, z: ZONE_CZ + 24, beds: [] },
      { id: 'foreign_patch', zoneId: ZONES[1].id, tier: 2, x: 24, z: ZONE_CZ + 24, beds: [] },
    ];
    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    expect(model.farmPatches).toHaveLength(1);
    expect(model.farmPatches[0]).toMatchObject({ patchId: 'custom_patch', zoneId: ZONE.id });
  });

  it('draws nothing in a zone whose content authors no patch', () => {
    const world = makeOverworldWorld('sim') as unknown as { farmPatches: unknown[] };
    world.farmPatches = [];
    expect(buildOverworldMapModel(input(world as unknown as IWorld, 1)).farmPatches).toEqual([]);
  });

  it('joins the shared landmark layer, so a patch badge clears every quest glyph', () => {
    const world = makeOverworldWorld('sim') as unknown as {
      questState: () => 'available';
      farmPatches: unknown[];
    };
    world.questState = () => 'available';
    // Park the patch anchor exactly on the quest giver so the allocator has to
    // displace it; the authored Eastbrook site is nowhere near one.
    world.farmPatches = [
      { id: 'patch_on_giver', zoneId: ZONE.id, tier: 1, x: 10, z: ZONE_CZ, beds: [] },
    ];
    const model = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    expect(model.farmPatches).toHaveLength(1);
    expect(model.npcs.length).toBeGreaterThan(0);
    const patch = model.farmPatches[0];
    for (const npc of model.npcs) {
      expect(Math.hypot(patch.mx - npc.mx, patch.my - npc.my)).toBeGreaterThanOrEqual(
        MAP_STATION_NPC_SEPARATION - 1e-6,
      );
    }
  });

  it('enters the landmark layer itself, so a second patch clears the first', () => {
    const world = makeOverworldWorld('sim') as unknown as { farmPatches: unknown[] };
    // Two sites on the SAME world position: the first keeps its projection and
    // the second must be displaced, which is only possible if an accepted patch
    // badge joins the shared landmark list. Since the release/v0.41.0 merge the
    // farm badge takes the world-yard nudge cap like every landmark, so the
    // de-overlap is asserted where the cap allows it: the zoom-4 town frame,
    // where the cap converts to more pixels than the separation needs (the
    // same two-half shape as the station cap arm above). At the full-zone
    // frame the second badge holds its authored spot inside the cap instead of
    // walking yards away.
    const site = { x: 40, z: ZONE_CZ + 40 };
    world.farmPatches = [
      { id: 'patch_first', zoneId: ZONE.id, tier: 1, x: site.x, z: site.z, beds: [] },
      { id: 'patch_second', zoneId: ZONE.id, tier: 2, x: site.x, z: site.z, beds: [] },
    ];
    const zoomed = buildOverworldMapModel({
      ...input(world as unknown as IWorld, 4),
      center: { x: site.x, z: site.z },
    });
    expect(zoomed.farmPatches.map((patch) => patch.patchId)).toEqual([
      'patch_first',
      'patch_second',
    ]);
    const [first, second] = zoomed.farmPatches;
    expect(Math.hypot(first.mx - second.mx, first.my - second.my)).toBeGreaterThanOrEqual(
      MAP_STATION_NPC_SEPARATION - 1e-6,
    );
    const fullZone = buildOverworldMapModel(input(world as unknown as IWorld, 1));
    const maxNudgePx = MAP_LANDMARK_MAX_NUDGE_YD * (CANVAS / FULL_SPAN) + 1e-6;
    const [firstFull, secondFull] = fullZone.farmPatches;
    expect(
      Math.hypot(firstFull.mx - secondFull.mx, firstFull.my - secondFull.my),
    ).toBeLessThanOrEqual(maxNudgePx);
  });

  it('clears the stations placed before it on the same landmark layer', () => {
    const world = makeOverworldWorld('sim') as unknown as { farmPatches: unknown[] };
    // Same world position as the Eastbrook forge (STATIONS[0]). Asserted at the
    // zoom-4 town frame for the reason the arm above records: under the
    // world-yard cap the full-zone frame holds badges at their true spots.
    const forge = STATIONS.find((station) => station.id === 'station_eastbrook_forge');
    expect(forge).toBeDefined();
    if (!forge) return;
    world.farmPatches = [
      { id: 'patch_on_forge', zoneId: ZONE.id, tier: 1, x: forge.pos.x, z: forge.pos.z, beds: [] },
    ];
    const model = buildOverworldMapModel({
      ...input(world as unknown as IWorld, 4),
      center: { x: forge.pos.x, z: forge.pos.z },
    });
    const patch = model.farmPatches[0];
    expect(patch).toBeDefined();
    expect(model.stations.length).toBeGreaterThan(0);
    for (const station of model.stations) {
      expect(Math.hypot(patch.mx - station.mx, patch.my - station.my)).toBeGreaterThanOrEqual(
        MAP_STATION_NPC_SEPARATION - 1e-6,
      );
    }
  });
});

describe('placed-kit silhouettes', () => {
  it('draws the Drakelands rebuild kit buildings from the derived footprints', () => {
    // The rebuilt Wyrmwatch draws through the env-prop pipeline, never through
    // props.buildings, so the map takes its silhouettes from the derived kit
    // footprints (sim/kit_buildings.ts): the tavern reads as the inn, the
    // stables and halls as houses, and the church as a chapel.
    const world = makeOverworldWorld('sim') as unknown as {
      player: { pos: { x: number; z: number } };
    };
    const inn = KIT_BUILDINGS.find((b) => b.kind === 'inn');
    expect(inn).toBeDefined();
    if (!inn) return;
    world.player.pos.x = inn.x;
    world.player.pos.z = inn.z;
    // the fixture zone is ZONES[0]; the kit stands in the Drakelands
    const drakelands = ZONES.find((z) => z.pois.some((poi) => poi.id === 'wyrmwatch'));
    expect(drakelands).toBeDefined();
    if (!drakelands) return;
    const detail = buildOverworldMapModel({
      ...input(world as unknown as IWorld, MAP_MAX_ZOOM),
      zone: drakelands,
    }).detail;
    expect(detail).not.toBeNull();
    const kit = detail?.buildings.filter((b) => b.id?.startsWith('kit:')) ?? [];
    expect(kit.map((b) => b.kind)).toContain('inn');
    expect(kit.map((b) => b.kind)).toContain('house');
    expect(kit.find((b) => b.kind === 'inn')?.id).toBe(inn.id);
    for (const b of kit) expect(b.points).toHaveLength(4);
    const chapel = KIT_BUILDINGS.find((b) => b.kind === 'chapel');
    expect(chapel).toBeDefined();
    if (!chapel) return;
    world.player.pos.x = chapel.x;
    world.player.pos.z = chapel.z;
    const keep = buildOverworldMapModel({
      ...input(world as unknown as IWorld, MAP_MAX_ZOOM),
      zone: drakelands,
    }).detail;
    expect(keep?.buildings.some((b) => b.kind === 'chapel' && b.id === chapel.id)).toBe(true);
  });
});

describe('building footprint corners', () => {
  it('strokes the rectangle that blocks a body: the collider transform, not its mirror', () => {
    // A rotated kit building (the Wyrmwatch tavern hall at 105 degrees): the
    // four corners must be buildingLocalToWorld's corners, and every corner
    // nudged inward must sit inside buildingContainsPoint's rectangle while
    // nudged outward it must not. A mirrored transform passes neither.
    const inn = KIT_BUILDINGS.find((b) => b.kind === 'inn');
    expect(inn).toBeDefined();
    if (!inn) return;
    expect(Math.abs(Math.sin(2 * inn.rot))).toBeGreaterThan(0.3); // not axis-aligned
    const corners = buildingFootprintCorners(inn);
    const expected = [
      buildingLocalToWorld(inn, -inn.w / 2, -inn.d / 2),
      buildingLocalToWorld(inn, inn.w / 2, -inn.d / 2),
      buildingLocalToWorld(inn, inn.w / 2, inn.d / 2),
      buildingLocalToWorld(inn, -inn.w / 2, inn.d / 2),
    ];
    corners.forEach((corner, i) => {
      expect(corner.x).toBeCloseTo(expected[i].x, 9);
      expect(corner.z).toBeCloseTo(expected[i].z, 9);
      const inward = { x: (corner.x - inn.x) * 0.9 + inn.x, z: (corner.z - inn.z) * 0.9 + inn.z };
      const outward = {
        x: (corner.x - inn.x) * 1.15 + inn.x,
        z: (corner.z - inn.z) * 1.15 + inn.z,
      };
      expect(buildingContainsPoint(inn, inward.x, inward.z)).toBe(true);
      expect(buildingContainsPoint(inn, outward.x, outward.z)).toBe(false);
    });
  });
});

describe('ferry ports on the zone map', () => {
  it.each(['sim', 'client'] as const)(
    'shows distant ports on the %s world with route identity',
    (shape) => {
      const world = makeOverworldWorld(shape);
      world.ferryView = () => ({ clock: 0 }) as ReturnType<IWorld['ferryView']>;
      for (const port of FERRY_PORTS) {
        const zone = ZONES.find((candidate) => candidate.id === port.zoneId)!;
        const model = buildOverworldMapModel({ ...input(world, 1), zone });
        const marker = model.navigation.find((candidate) => candidate.kind === 'ferry-port');
        expect(marker).toMatchObject(port);
        expect(marker?.mx).toBeGreaterThanOrEqual(0);
        expect(marker?.mx).toBeLessThanOrEqual(CANVAS);
        expect(marker?.my).toBeGreaterThanOrEqual(0);
        expect(marker?.my).toBeLessThanOrEqual(CANVAS);
      }
    },
  );

  it('omits ports when the world runs no ferries and when panned out of view', () => {
    const world = makeOverworldWorld('client');
    world.ferryView = () => null;
    expect(
      buildOverworldMapModel(input(world, 1)).navigation.some((m) => m.kind === 'ferry-port'),
    ).toBe(false);
    world.ferryView = () => ({ clock: 0 }) as ReturnType<IWorld['ferryView']>;
    const model = buildOverworldMapModel(input(world, MAP_MAX_ZOOM));
    expect(model.navigation.some((m) => m.kind === 'ferry-port')).toBe(false);
  });
});
