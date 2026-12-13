import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildingRecordColliders } from '../src/sim/authored_town_buildings';
import {
  bankerChestSpots,
  colliderInternalsForTest,
  isBlocked,
  resolveMovement,
} from '../src/sim/colliders';
import { GATHER_TERRAIN_ANCHORS } from '../src/sim/content/gather_nodes';
import { OVERWORLD_GRAVEYARDS } from '../src/sim/content/graveyards';
import { MAILBOXES } from '../src/sim/content/mailboxes';
import { MUSTER_BOARDS } from '../src/sim/content/noticeboards';
import { STATIONS } from '../src/sim/content/professions';
import {
  ZONE2_CAMPS,
  ZONE2_NPCS,
  ZONE2_OBJECTS,
  ZONE2_PROPS,
  ZONE2_QUEST_ORDER,
  ZONE2_ROADS,
  ZONE2_ZONE,
} from '../src/sim/content/zone2';
import { BASE_WORLD, BUILTIN_WORLD, GATHER_NODES, setActiveWorldContent } from '../src/sim/data';
import {
  distancePointToObb,
  FENBRIDGE_BUILDINGS_BY_ID,
  FENBRIDGE_LAYOUT,
  FENBRIDGE_NPC_PLACEMENTS_BY_ID,
  FENBRIDGE_STATIONS_BY_ID,
  localToWorld,
  obbCorners,
  obbsOverlap,
  REMOVED_FENBRIDGE_PLACEMENTS,
  samplePolyline,
} from '../src/sim/fenbridge_layout';
import { findPath, PLAYER_MAX_CLIMB_SLOPE, PLAYER_SWIM_DEPTH } from '../src/sim/pathfind';
import { Sim } from '../src/sim/sim';
import type { NpcDef } from '../src/sim/types';
import { waterLevelAt } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

const SEED = WORLD_SEED;

beforeEach(() => setActiveWorldContent(BASE_WORLD));
afterEach(() => setActiveWorldContent(null));

function expectDeepFrozen(value: unknown): void {
  if (value === null || typeof value !== 'object') return;
  expect(Object.isFrozen(value)).toBe(true);
  for (const child of Object.values(value)) expectDeepFrozen(child);
}

function stableNpcPayload(): Record<string, Omit<NpcDef, 'pos' | 'facing'>> {
  return Object.fromEntries(
    Object.entries(ZONE2_NPCS).map(([id, def]) => {
      const { pos: _pos, facing: _facing, ...payload } = def;
      return [id, payload];
    }),
  );
}

function expectPath(
  label: string,
  from: { x: number; z: number },
  to: { x: number; z: number },
  bodyRadius: number,
): void {
  expect(isBlocked(SEED, from.x, from.z, bodyRadius), `${label} start`).toBe(false);
  expect(isBlocked(SEED, to.x, to.z, bodyRadius), `${label} destination`).toBe(false);
  const path = findPath(from, to, {
    seed: SEED,
    bodyRadius,
    maxClimbSlope: PLAYER_MAX_CLIMB_SLOPE,
    minGround: (x, z) => waterLevelAt(x, z, SEED) - PLAYER_SWIM_DEPTH,
    maxSpan: 128,
  });
  expect(path.length, `${label} path`).toBeGreaterThan(0);
  let current = { ...from };
  for (const waypoint of path) {
    current = resolveMovement(SEED, current.x, current.z, waypoint.x, waypoint.z, bodyRadius);
  }
  expect(Math.hypot(current.x - to.x, current.z - to.z), `${label} reached endpoint`).toBeLessThan(
    0.25,
  );
}

describe('Fenbridge canonical pure layout', () => {
  it('is a deterministic, deeply frozen source of truth that imports only the shared town kit', () => {
    const source = readFileSync(new URL('../src/sim/fenbridge_layout.ts', import.meta.url), 'utf8');
    const imports = source.match(/^import[\s\S]*?from '([^']+)';/gm) ?? [];
    expect(imports.map((line) => line.replace(/^[\s\S]*from '/, '').replace(/';$/, ''))).toEqual([
      './placed_town_kit',
    ]);
    expect(source).not.toMatch(/\b(?:document|window|THREE|Math\.random|Date|performance)\b/);
    expect(FENBRIDGE_LAYOUT.id).toBe('fenbridge_rebuild_v1');
    expectDeepFrozen(FENBRIDGE_LAYOUT);
    expectDeepFrozen(REMOVED_FENBRIDGE_PLACEMENTS);
  });

  it('pins the five painted buildings, their anchors, turns, and door stands', () => {
    // The painted Tidehold set in the Fenrire look, one model per role
    // (tests/fenbridge_placed_buildings.test.ts measures each record off its file).
    expect(
      FENBRIDGE_LAYOUT.buildings.map((b) => [
        b.id,
        b.kind,
        b.assetId.replace(/^.*\//, '').replace(/\.glb$/, ''),
        b.placement.x,
        b.placement.z,
        b.placement.rotation,
      ]),
    ).toEqual([
      // stood grand (fenbridge_layout.ts): each steps back from its street and
      // out from the square, so the bigger model keeps its door on the same street
      ['fenbridge_warden_gatehouse', 'house', 'house_a', 11.6, 274.6, Math.PI / 2],
      ['fenbridge_crooked_reed_inn', 'inn', 'tavern', 13.55, 298, Math.PI / 2],
      ['fenbridge_lantern_chapel', 'chapel', 'hall', -16.2, 299.6, -Math.PI / 2],
      ['fenbridge_moonwort_apothecary', 'house', 'shop_b', 12.75, 326.4, Math.PI / 2],
      ['fenbridge_gilded_strongbox', 'house', 'shop_a', -12.3, 325.3, -Math.PI / 2],
    ]);

    const roadSamples = FENBRIDGE_LAYOUT.roads.flatMap((road) => samplePolyline(road.points, 0.25));
    for (let left = 0; left < FENBRIDGE_LAYOUT.buildings.length; left++) {
      const building = FENBRIDGE_LAYOUT.buildings[left];
      expect(building.assetId).toMatch(/^\/models\/tidehold\/(?:fenrire\/)?[a-z_]+\.glb$/);
      expect(FENBRIDGE_BUILDINGS_BY_ID[building.id]).toBe(building);
      // the visitor's stand at the foot of the stoop (1.8 yd off the wall at
      // authored size, growing with the building), and the way they look
      // standing there: out of the door, away from the wall
      expect(building.frontClearance, building.id).toBeCloseTo(1.8 * building.placement.scale, 9);
      expect(distancePointToObb(building.frontStandingPoint, building.footprint)).toBeCloseTo(
        building.frontClearance,
      );
      const out = localToWorld(building.frontStandingPoint, building.frontFacing, 0, 1);
      expect(distancePointToObb(out, building.footprint), building.id).toBeGreaterThan(
        building.frontClearance,
      );
      // every door opens onto a street or the cistern square: its stand is
      // within a few strides of a road centreline or of the cistern
      const nearestRoad = Math.min(
        ...roadSamples.map((point) =>
          Math.hypot(
            point.x - building.frontStandingPoint.x,
            point.z - building.frontStandingPoint.z,
          ),
        ),
      );
      const cistern = FENBRIDGE_LAYOUT.civic.cistern.position;
      const toCistern = Math.hypot(
        cistern.x - building.frontStandingPoint.x,
        cistern.z - building.frontStandingPoint.z,
      );
      expect(nearestRoad < 4 || toCistern < 6, `${building.id} door to street`).toBe(true);
      // the walls, every annex and the whole drawn reach stay apart from
      // every other building's
      const boxes = [building.footprint, ...building.annexes, building.reach];
      for (let right = left + 1; right < FENBRIDGE_LAYOUT.buildings.length; right++) {
        const other = FENBRIDGE_LAYOUT.buildings[right];
        for (const box of boxes) {
          for (const otherBox of [other.footprint, ...other.annexes, other.reach]) {
            expect(obbsOverlap(box, otherBox), `${box.id} overlaps ${otherBox.id}`).toBe(false);
          }
        }
      }
      // ...and, stood grand, the drawn models reach past the ring the four
      // entrances sit on (the town stands open) by no more than ten yards,
      // and never into an entrance: no wall or annex within two yards of a
      // crossing, no eave within a yard and a half
      for (const box of boxes) {
        for (const corner of obbCorners(box)) {
          expect(
            Math.hypot(
              corner.x - FENBRIDGE_LAYOUT.civic.center.x,
              corner.z - FENBRIDGE_LAYOUT.civic.center.z,
            ),
            box.id,
          ).toBeLessThan(FENBRIDGE_LAYOUT.wall.radius + 10);
        }
      }
      for (const gate of FENBRIDGE_LAYOUT.wall.gates) {
        for (const box of [building.footprint, ...building.annexes]) {
          expect(distancePointToObb(gate.crossing, box), `${box.id} by ${gate.id}`).toBeGreaterThan(
            2,
          );
        }
        expect(
          distancePointToObb(gate.crossing, building.reach),
          `${building.id} reach by ${gate.id}`,
        ).toBeGreaterThan(1.5);
      }
    }
  });

  it('pins the civic pieces and bounded repeated-asset inventory', () => {
    expect(FENBRIDGE_LAYOUT.hub).toEqual({ center: { x: 0, z: 300 }, radius: 34 });
    expect(FENBRIDGE_LAYOUT.civic.center).toEqual({ x: 0, z: 303 });
    expect(FENBRIDGE_LAYOUT.civic.cistern).toMatchObject({
      id: 'fenbridge_mirelight_cistern',
      assetId: '/models/props/fenbridge_mirelight_cistern.glb',
      position: { x: 0, z: 303 },
      radius: 1.8,
    });
    expect(FENBRIDGE_LAYOUT.civic.provisionStall).toMatchObject({
      id: 'fenbridge_provision_stall',
      assetId: '/models/props/fenbridge_provision_stall.glb',
      position: { x: 3, z: 294.5 },
    });
    expect(FENBRIDGE_LAYOUT.civic.musterBoard).toMatchObject({
      id: 'fenbridge_muster_board',
      assetId: '/models/props/fenbridge_muster_board.glb',
      position: { x: -6, z: 278 },
    });
    expect(FENBRIDGE_LAYOUT.repeated.boardwalks).toHaveLength(10);
    // Continuous runs down the main street (not scattered planks): six from
    // the south gate to the cistern, four from the crossroads to the north gate.
    expect(
      FENBRIDGE_LAYOUT.repeated.boardwalks.filter((b) => Math.abs(b.position.x) < 0.01).length,
    ).toBe(10);
    expect(FENBRIDGE_LAYOUT.repeated.boardwalks.every((boardwalk) => !boardwalk.blocking)).toBe(
      true,
    );
    expect(FENBRIDGE_LAYOUT.repeated.musterOrders).toEqual([
      {
        id: 'fenbridge_muster_order_west',
        position: { x: -3.75, z: 274.8 },
        assetId: '/models/quest/fenbridge_muster_order.glb',
        itemId: 'fen_muster_order',
        blocking: false,
      },
      {
        id: 'fenbridge_muster_order_east',
        position: { x: 3.75, z: 274.8 },
        assetId: '/models/quest/fenbridge_muster_order.glb',
        itemId: 'fen_muster_order',
        blocking: false,
      },
    ]);
  });

  it('stands open: four six-yard entrances on the old ring, no palisade wing and no gate arch', () => {
    // The open town (2026-10): the palisade and its four gate arches came
    // down, so nothing is built on the ring. The four entrances keep the
    // ring's road crossings, so every street still meets the marsh where it
    // always did.
    expect(FENBRIDGE_LAYOUT.wall.radius).toBe(31.5);
    expect(FENBRIDGE_LAYOUT.wall.segments).toEqual([]);
    expect(
      FENBRIDGE_LAYOUT.wall.gates.map((gate) => ({
        id: gate.id,
        roadId: gate.roadId,
        crossing: gate.crossing,
        width: gate.width,
      })),
    ).toEqual([
      {
        id: 'fenbridge_gate_south',
        roadId: 'south_causeway',
        crossing: { x: 0, z: 271.5 },
        width: 6,
      },
      {
        id: 'fenbridge_gate_west',
        roadId: 'west_marsh',
        crossing: { x: 30.5, z: 313 },
        width: 6,
      },
      {
        id: 'fenbridge_gate_east',
        roadId: 'east_marsh',
        crossing: { x: -30.5, z: 314 },
        width: 6,
      },
      {
        id: 'fenbridge_gate_north',
        roadId: 'north_fen',
        crossing: { x: 0, z: 334.5 },
        width: 6,
      },
    ]);
    for (const gate of FENBRIDGE_LAYOUT.wall.gates) {
      // An entrance, not a gate: its six yards on the ring and nothing built.
      expect(gate, gate.id).not.toHaveProperty('arch');
      expect(Math.hypot(gate.end.x - gate.start.x, gate.end.z - gate.start.z)).toBeCloseTo(6, 10);
      // ...and its street still runs through the crossing.
      const road = FENBRIDGE_LAYOUT.roads.find((candidate) => candidate.id === gate.roadId);
      expect(road?.gateId, gate.id).toBe(gate.id);
      expect(road?.points, gate.id).toContainEqual(gate.crossing);
    }
  });

  it('leaves the old ring line open ground that a body walks straight across', () => {
    const { center } = FENBRIDGE_LAYOUT.civic;
    const { radius } = FENBRIDGE_LAYOUT.wall;
    // No palisade wing, gate jamb or arch stands on or beside the old ring
    // line: the only colliders there are the grand buildings' own walls (the
    // ones their records stand), which reach past it now.
    const ownWalls = FENBRIDGE_LAYOUT.buildings.flatMap((building) => {
      const record = BASE_WORLD.props.buildings.find((candidate) => candidate.id === building.id);
      if (!record) throw new Error(`no props record for ${building.id}`);
      return buildingRecordColliders(record, 0, () => 0, SEED);
    });
    const isOwnWall = (collider: { x: number; z: number }) =>
      ownWalls.some(
        (wall) => Math.abs(wall.x - collider.x) < 1e-6 && Math.abs(wall.z - collider.z) < 1e-6,
      );
    const onRing = colliderInternalsForTest
      .staticWorldColliders(SEED)
      .filter(
        (collider) =>
          Math.abs(Math.hypot(collider.x - center.x, collider.z - center.z) - radius) < 1.5,
      );
    expect(onRing.length).toBeGreaterThan(0);
    expect(onRing.filter((collider) => !isOwnWall(collider))).toEqual([]);
    for (const gate of FENBRIDGE_LAYOUT.wall.gates) {
      expect(isBlocked(SEED, gate.crossing.x, gate.crossing.z, 0.8), gate.id).toBe(false);
    }
    // Between the entrances, where the wings stood: at the middle of each of
    // the four stretches the ring line is clear for the largest body, and a
    // body walks straight across it, out of town and back in, with nothing
    // to stop it or slide it. Two stretches now carry a grand building over
    // the line at their middles (the apothecary on the north-west, the bank on
    // the north-east): there the walls stand across it, and the traversal
    // suite below walks round behind every building instead. The middles of
    // the other two stay open (the warden house's walls cross the south-west
    // stretch too, but nearer the south entrance than its middle).
    const sorted = [...FENBRIDGE_LAYOUT.wall.gates].sort((left, right) => left.angle - right.angle);
    const at = (angle: number, distance: number) => ({
      x: center.x + Math.cos(angle) * distance,
      z: center.z + Math.sin(angle) * distance,
    });
    const covered: string[] = [];
    for (let index = 0; index < sorted.length; index++) {
      const gate = sorted[index];
      const next = sorted[(index + 1) % sorted.length];
      const end = next.startAngle > gate.endAngle ? next.startAngle : next.startAngle + 2 * Math.PI;
      const angle = (gate.endAngle + end) / 2;
      const label = `between ${gate.id} and ${next.id}`;
      // a building stands over the line where its walls do (its eaves may
      // reach over a stretch a body still walks straight across)
      const standing = FENBRIDGE_LAYOUT.buildings.find((building) =>
        [radius - 3, radius, radius + 3].some(
          (distance) => distancePointToObb(at(angle, distance), building.footprint) < 0.5,
        ),
      );
      if (standing) {
        covered.push(`${label}: ${standing.id}`);
        continue;
      }
      const onLine = at(angle, radius);
      expect(isBlocked(SEED, onLine.x, onLine.z, 0.8), label).toBe(false);
      const inside = at(angle, radius - 3);
      const outside = at(angle, radius + 3);
      const out = resolveMovement(SEED, inside.x, inside.z, outside.x, outside.z, 0.5);
      expect(Math.hypot(out.x - outside.x, out.z - outside.z), `${label}, out`).toBeLessThan(0.01);
      const back = resolveMovement(SEED, outside.x, outside.z, inside.x, inside.z, 0.5);
      expect(Math.hypot(back.x - inside.x, back.z - inside.z), `${label}, in`).toBeLessThan(0.01);
    }
    expect(covered).toEqual([
      'between fenbridge_gate_west and fenbridge_gate_north: fenbridge_moonwort_apothecary',
      'between fenbridge_gate_north and fenbridge_gate_east: fenbridge_gilded_strongbox',
    ]);
  });

  it('keeps every exterior road suffix unchanged beyond the four new gate connectors', () => {
    const [south, west, east, north] = FENBRIDGE_LAYOUT.roads;
    expect(south.points.slice(0, 3)).toEqual([
      { x: 0, z: 80 },
      { x: 0, z: 180 },
      { x: -8, z: 240 },
    ]);
    expect(west.points.slice(-4)).toEqual([
      { x: 45, z: 336 },
      { x: 92, z: 350 },
      { x: 102, z: 392 },
      { x: 90, z: 420 },
    ]);
    expect(east.points.slice(-2)).toEqual([
      { x: -40, z: 370 },
      { x: -80, z: 420 },
    ]);
    expect(north.points.slice(-3)).toEqual([
      { x: 10, z: 400 },
      { x: 20, z: 470 },
      { x: 45, z: 515 },
    ]);
    // the north street runs straight up from the cistern square to its gate
    expect(north.points.slice(0, 2)).toEqual([
      { x: 0, z: 307.5 },
      { x: 0, z: 334.5 },
    ]);
    for (const road of FENBRIDGE_LAYOUT.roads) {
      const gate = FENBRIDGE_LAYOUT.wall.gates.find((candidate) => candidate.id === road.gateId);
      expect(gate, road.id).toBeDefined();
      expect(road.points).toContainEqual(gate?.crossing);
    }
  });

  it('keeps all four canonical road centerlines clear of civic and building collision', () => {
    const stall = FENBRIDGE_LAYOUT.civic.provisionStall;
    for (const road of FENBRIDGE_LAYOUT.roads) {
      for (const point of samplePolyline(road.points, 0.2)) {
        if (Math.hypot(point.x, point.z - 303) > 35) continue;
        for (const building of FENBRIDGE_LAYOUT.buildings) {
          for (const box of [building.footprint, ...building.annexes]) {
            // 0.8 is the largest ordinary pet/body radius exercised below.
            expect(distancePointToObb(point, box), `${road.id}:${box.id}`).toBeGreaterThanOrEqual(
              0.8,
            );
          }
        }
        expect(
          distancePointToObb(point, stall.footprint),
          `${road.id}:stall`,
        ).toBeGreaterThanOrEqual(0.8);
        expect(Math.hypot(point.x, point.z - 303), `${road.id}:cistern`).toBeGreaterThanOrEqual(
          FENBRIDGE_LAYOUT.civic.cistern.radius + 0.8,
        );
      }
    }
  });

  it('keeps every west and east gate-connector span runtime-clear for the largest body', () => {
    const connectors = [
      { roadId: 'west_marsh', suffixEntry: { x: 45, z: 336 } },
      { roadId: 'east_marsh', suffixEntry: { x: -40, z: 370 } },
    ] as const;

    for (const connector of connectors) {
      const road = FENBRIDGE_LAYOUT.roads.find((candidate) => candidate.id === connector.roadId);
      expect(road, connector.roadId).toBeDefined();
      if (!road) continue;

      const suffixIndex = road.points.findIndex(
        (point) => point.x === connector.suffixEntry.x && point.z === connector.suffixEntry.z,
      );
      expect(suffixIndex, `${connector.roadId} suffix entry`).toBeGreaterThan(0);

      const gate = FENBRIDGE_LAYOUT.wall.gates.find((candidate) => candidate.id === road.gateId);
      expect(gate, `${connector.roadId} gate`).toBeDefined();
      if (!gate) continue;
      const gateIndex = road.points.findIndex(
        (point) => point.x === gate.crossing.x && point.z === gate.crossing.z,
      );
      expect(gateIndex, `${connector.roadId} crossing`).toBeGreaterThan(0);
      expect(gateIndex, `${connector.roadId} crossing`).toBeLessThan(road.points.length - 1);

      const radial = {
        x: gate.crossing.x - FENBRIDGE_LAYOUT.civic.center.x,
        z: gate.crossing.z - FENBRIDGE_LAYOUT.civic.center.z,
      };
      for (const [point, side] of [
        [road.points[gateIndex - 1], -1],
        [road.points[gateIndex + 1], 1],
      ] as const) {
        const dx = point.x - gate.crossing.x;
        const dz = point.z - gate.crossing.z;
        expect(dx * radial.z - dz * radial.x, `${connector.roadId} radial alignment`).toBeCloseTo(
          0,
          10,
        );
        expect(Math.sign(dx * radial.x + dz * radial.z), `${connector.roadId} radial side`).toBe(
          side,
        );
        expect(Math.hypot(dx, dz), `${connector.roadId} straight approach`).toBeCloseTo(4, 10);
      }

      const samples = samplePolyline(road.points.slice(0, suffixIndex + 1), 0.05);
      expect(samples.length, `${connector.roadId} dense samples`).toBeGreaterThan(1_000);
      for (const point of samples) {
        expect(
          isBlocked(SEED, point.x, point.z, 0.8),
          `${connector.roadId} connector at ${point.x},${point.z}`,
        ).toBe(false);
      }
    }
  });

  it('keeps the north connector runtime-clear of the preserved Mirefen wood anchor', () => {
    const north = FENBRIDGE_LAYOUT.roads.find((road) => road.id === 'north_fen');
    // The old authored wood row survives as a terrain anchor only (its graded ground
    // stays); the live wood_mirefen_1 is a tree site that stands elsewhere.
    const woodNode = GATHER_TERRAIN_ANCHORS.find((node) => node.id === 'wood_mirefen_1');
    expect(north).toBeDefined();
    expect(woodNode).toMatchObject({
      id: 'wood_mirefen_1',
      type: 'wood',
      pos: { x: 20, z: 375 },
    });
    expect(GATHER_NODES.find((node) => node.id === 'wood_mirefen_1')?.pos).not.toEqual({
      x: 20,
      z: 375,
    });
    if (!north || !woodNode) return;

    const connectorSamples = samplePolyline(north.points.slice(0, 2), 0.1);
    for (const bodyRadius of [0.5, 0.8]) {
      for (const point of connectorSamples) {
        expect(
          isBlocked(SEED, point.x, point.z, bodyRadius),
          `north connector ${bodyRadius} at ${point.x},${point.z}`,
        ).toBe(false);
        expect(
          Math.hypot(point.x - woodNode.pos.x, point.z - woodNode.pos.z),
          `wood_mirefen_1 clearance for ${bodyRadius}`,
        ).toBeGreaterThanOrEqual(0.42 + bodyRadius);
      }
    }
  });
});

describe('Fenbridge content projection and preservation', () => {
  it('projects the zone, roads, static town props, and preserved remote props from the layout', () => {
    expect(ZONE2_ZONE).toMatchObject({
      id: 'mirefen_marsh',
      hub: { x: 0, z: 300, radius: 34, name: 'Fenbridge' },
      graveyard: { x: -18, z: 286 },
      lakes: [
        { x: -110, z: 310, radius: 35 },
        { x: 60, z: 380, radius: 25 },
        { x: -40, z: 450, radius: 20 },
      ],
    });
    expect(ZONE2_ZONE.pois.map(({ id, x, z }) => ({ id, x, z }))).toEqual([
      { id: 'fenbridge', x: 0, z: 300 },
      { id: 'prowler_reeds', x: -40, z: 230 },
      { id: 'deepfen_shallows', x: -105, z: 300 },
      { id: 'widow_thicket', x: 80, z: 315 },
      { id: 'drowned_chapel', x: 100, z: 435 },
      { id: 'troll_mounds', x: -95, z: 440 },
      { id: 'gravecaller_encampment', x: 0, z: 485 },
      { id: 'the_sunken_bastion', x: 45, z: 515 },
      // Appended, never inserted: the locale overlays key POI labels by index.
      { id: 'barrowmound_reach', x: 0, z: 390 },
      // The world boss's crater lair (MIREFEN_IMPACT_CRATER), appended in its turn.
      { id: 'starfall_crater', x: 149.5, z: 295 },
    ]);
    expect(ZONE2_ROADS).toEqual(
      FENBRIDGE_LAYOUT.roads.map((road) => road.points.map((point) => ({ ...point }))),
    );
    expect(ZONE2_PROPS.buildings.map((building) => building.id)).toEqual(
      FENBRIDGE_LAYOUT.buildings.map((building) => building.id),
    );
    expect(ZONE2_PROPS.wells.map((well) => well.id)).toEqual([FENBRIDGE_LAYOUT.civic.cistern.id]);
    expect(ZONE2_PROPS.stalls.map((stall) => stall.id)).toEqual([
      FENBRIDGE_LAYOUT.civic.provisionStall.id,
    ]);
    // Fenbridge stands open: the zone projects no wall at all.
    expect(ZONE2_PROPS.walls).toEqual([]);
    expect(ZONE2_PROPS.fences).toEqual([]);
    expect(ZONE2_PROPS.docks).toEqual(FENBRIDGE_LAYOUT.preservedProps.docks);
    expect(ZONE2_PROPS.tents).toEqual(FENBRIDGE_LAYOUT.preservedProps.tents);
    expect(ZONE2_PROPS.marshReeds).toEqual(FENBRIDGE_LAYOUT.preservedProps.marshReeds);
    expect(ZONE2_PROPS.crates).toEqual(FENBRIDGE_LAYOUT.preservedProps.crates);
    expect(ZONE2_PROPS.campfires).toEqual([
      [16, 470],
      [-25, 489],
      [0, 506],
    ]);
    expect(ZONE2_PROPS.mudHuts).toEqual(FENBRIDGE_LAYOUT.preservedProps.mudHuts);
    expect(ZONE2_PROPS.ruinRings).toEqual(FENBRIDGE_LAYOUT.preservedProps.ruinRings);
    expect(ZONE2_PROPS.graveyards).toEqual([{ x: -18, z: 286 }]);
  });

  it('preserves camp order, count, and every non-town camp coordinate', () => {
    expect(ZONE2_CAMPS).toEqual([
      { mobId: 'mire_prowler', center: { x: -40, z: 230 }, radius: 22, count: 7 },
      { mobId: 'mire_prowler', center: { x: 35, z: 225 }, radius: 20, count: 6 },
      { mobId: 'deepfen_murloc', center: { x: -82, z: 273 }, radius: 15, count: 8 },
      { mobId: 'deepfen_murloc', center: { x: -120, z: 350 }, radius: 13, count: 6 },
      { mobId: 'mirejaw_the_ravenous', center: { x: -132, z: 333 }, radius: 5, count: 1 },
      { mobId: 'mire_widow', center: { x: 70, z: 300 }, radius: 20, count: 7 },
      { mobId: 'mire_widow', center: { x: 95, z: 340 }, radius: 16, count: 6 },
      { mobId: 'mirefen_broodmother', center: { x: 98, z: 348 }, radius: 3, count: 1 },
      // The quest-dedupe pass interleaves the Broodmother egg clutch with the
      // widow packs (it reuses their two camp centers and radii deliberately, so
      // the clutch reads as part of the nest rather than a separate pile) and
      // adds the Drowned Warlord elite capstone. Every Fenbridge coordinate
      // above and below is untouched, which is what this pin exists to prove.
      { mobId: 'spider_egg', center: { x: 70, z: 300 }, radius: 20, count: 7 },
      { mobId: 'spider_egg', center: { x: 95, z: 340 }, radius: 16, count: 6 },
      { mobId: 'drowned_dead', center: { x: 90, z: 420 }, radius: 20, count: 8 },
      { mobId: 'drowned_dead', center: { x: 115, z: 450 }, radius: 16, count: 6 },
      { mobId: 'sloomtooth_the_drowned', center: { x: 118, z: 455 }, radius: 5, count: 1 },
      { mobId: 'drowned_warlord', center: { x: 98, z: 432 }, radius: 3, count: 1 },
      { mobId: 'fen_troll', center: { x: -80, z: 420 }, radius: 22, count: 7 },
      { mobId: 'fen_troll', center: { x: -105, z: 455 }, radius: 18, count: 6 },
      { mobId: 'grubjaw', center: { x: -120, z: 480 }, radius: 8, count: 1 },
      { mobId: 'gravecaller_cultist', center: { x: 15, z: 470 }, radius: 20, count: 7 },
      { mobId: 'gravecaller_cultist', center: { x: -25, z: 490 }, radius: 16, count: 6 },
      { mobId: 'gravecaller_summoner', center: { x: -5, z: 500 }, radius: 12, count: 4 },
      { mobId: 'gravecaller_mender', center: { x: 18, z: 472 }, radius: 8, count: 2 },
      { mobId: 'sister_nhalia', center: { x: 24, z: 492 }, radius: 5, count: 1 },
      { mobId: 'deacon_voss', center: { x: 0, z: 510 }, radius: 2, count: 1 },
      { mobId: 'bog_bloat', center: { x: 72, z: 428 }, radius: 11, count: 5 },
      { mobId: 'bog_bloat', center: { x: 110, z: 440 }, radius: 11, count: 4 },
    ]);
  });

  it('preserves quest order and non-muster ground objects while moving exactly two orders', () => {
    expect(ZONE2_QUEST_ORDER).toEqual([
      'q_fenbridge_muster',
      // The Mirefen muster's chain (content/mirefen_muster_quests.ts): Fenwick's summons,
      // the Commander's pike drill and his weekly, ahead of Skerrit's own pike quest.
      'q_muster_summons',
      'q_muster_pike_drill',
      'q_muster_trophy',
      // The world boss's level-spread mechanic: Skerrit lends the Shardpike, and the quest
      // sits second because he stands on the approach, before the prowler work in the fen.
      'q_socketwrights_due',
      'q_prowlers',
      'q_prowler_pelts',
      'q_fen_supplies',
      'q_the_codfather',
      'q_deepfen',
      'q_idols',
      'q_aldrics_fallen_star',
      'q_deepfen_purge',
      'q_widows',
      'q_broodmother',
      'q_drowned',
      'q_drowned_censers',
      'q_no_rest',
      'q_rite_of_redemption',
      'q_trolls',
      'q_troll_fetishes',
      'q_grubjaw',
      'q_cult_camp',
      'q_summoners',
      'q_deacon',
      'q_bastion_door',
      'q_olen',
      'q_mistcaller',
      'q_prof_workorder_tannery',
    ]);
    // The quest-dedupe pass prepends the burnable Mudfin huts (q_deepfen_purge),
    // so the Fenbridge muster order sits at index 1 rather than 0. Its two
    // positions are unchanged, and the slice below proves every later Fenbridge
    // ground object is untouched in both content and order.
    expect(ZONE2_OBJECTS[0]).toEqual({
      itemId: 'murloc_hut',
      name: 'Mudfin Hut',
      positions: [
        { x: -78, z: 269 },
        { x: -83, z: 266 },
        { x: -74, z: 275 },
        { x: -117, z: 346 },
        { x: -123, z: 354 },
      ],
    });
    expect(ZONE2_OBJECTS[1]).toEqual({
      itemId: 'fen_muster_order',
      name: 'Fenbridge Muster Order',
      positions: [
        { x: -3.75, z: 274.8 },
        { x: 3.75, z: 274.8 },
      ],
    });
    expect(ZONE2_OBJECTS.slice(2)).toEqual([
      {
        itemId: 'lost_caravan_goods',
        name: 'Lost Caravan Goods',
        positions: [
          { x: 1, z: 192 },
          { x: -3, z: 206 },
          { x: -6, z: 221 },
          { x: -8, z: 237 },
          { x: -7, z: 252 },
          { x: -3, z: 268 },
          { x: 2, z: 283 },
        ],
      },
      {
        itemId: 'rusted_censer',
        name: 'Rusted Censer',
        positions: [
          { x: 96, z: 429 },
          { x: 103, z: 430 },
          { x: 99, z: 434 },
          { x: 106, z: 437 },
          { x: 97, z: 440 },
          { x: 104, z: 441 },
        ],
      },
      {
        itemId: 'bastion_ward_stone',
        name: 'Bastion Ward Stone',
        positions: [
          { x: 43, z: 512 },
          { x: 48, z: 517 },
        ],
      },
      {
        itemId: 'unknown_alien_weaponry',
        name: 'Smoldering Meteor Debris',
        positions: [{ x: 151.8, z: 294.2 }],
      },
    ]);
  });

  it('pins the complete stable NPC payload while projecting only position and facing', () => {
    // The layout places FENBRIDGE TOWN's service NPCs, and until now every zone-2 NPC was
    // one. Socketwright Skerrit is the first that is not: he stands out in the fen at
    // (-22, 358), deliberately off the boss's x=0 marching spine, so a town placement would
    // be wrong for him. The allowlist keeps the pin's teeth: a FUTURE town NPC that forgets
    // its placement still fails here rather than being absorbed by a loosened comparison.
    const OUTSIDE_TOWN = new Set(['socketwright_skerrit']);
    expect(Object.keys(ZONE2_NPCS).filter((id) => !OUTSIDE_TOWN.has(id))).toEqual(
      FENBRIDGE_LAYOUT.services.npcs.map((npc) => npc.id),
    );
    // ...and every allowlisted NPC really is outside the town's own footprint, so the list
    // cannot become a place to hide a missing placement.
    for (const id of OUTSIDE_TOWN) {
      expect(Object.keys(ZONE2_NPCS), id).toContain(id);
      expect(
        FENBRIDGE_LAYOUT.services.npcs.map((npc) => npc.id),
        id,
      ).not.toContain(id);
    }
    // Re-pinned for q_rite_of_redemption joining brother_aldric_fen's quest
    // list (the only NPC-payload delta vs the prior pin; zone2.ts diff-checked).
    // Re-pinned again for Socketwright Skerrit, the world boss's Shardpike lender: a whole
    // new NPC record rather than a delta on an existing one. He is outside the town layout
    // (see the allowlist above), so this payload grows while the placement list does not.
    // Both digests below were re-measured on the MERGED tree with his record in.
    // Re-pinned again for the farming go-live: farmer_teasel joined ZONE2_NPCS
    // (and this layout's services.npcs) as the ninth Fenbridge NPC; the eight
    // prior payloads are byte-identical (zone2.ts diff-checked).
    // Re-pinned at the Phase 18 seed-feeding copy pass (commit 58e904a4b6),
    // which cleared the grandfathered em dashes out of the prose the mediawiki
    // seed publishes. Exactly three payload fields moved, all greetings, all
    // rewordings of a dash into a colon or a conjunction. No other field, no
    // placement field, and no key order changed (proved by replaying the
    // pre-pass zone2.ts against the current siblings: the payload reproduces
    // the previous digest with only these three strings restored). The three
    // are asserted BEFORE the digest so each moved field is described where it
    // can actually fail, rather than only inside the hash.
    expect(ZONE2_NPCS.brother_aldric_fen.greeting).toBe(
      'The Light keep you above the water, $N. The dead in this fen do not sleep: they wade.',
    );
    expect(ZONE2_NPCS.provisioner_hale.greeting).toBe(
      'Dry boots, dry bread, dry powder: at Fenbridge you get two of the three on a good day.',
    );
    expect(ZONE2_NPCS.scout_maren.greeting).toBe(
      'Quiet feet and a short blade keep you breathing out here. Speak quick, for I am due back in the reeds.',
    );
    // Re-pinned for Intentional Gathering (PR3): field_kit, the
    // corpse-harvest key, joined two vendorItems rows: provisioner_hale
    // (appended last, after ironreel_fishing_rod) and farmer_teasel
    // (appended last, after compost). Nothing else in any def, and no
    // placement field, changed. Asserted BEFORE the digest, same as the
    // greeting rows above, so each moved row is described where it can
    // actually fail; the counterfactual ahead of the digest strips exactly
    // these two rows and reproduces the PRE-PR3 hash byte for byte.
    expect(ZONE2_NPCS.provisioner_hale.vendorItems).toEqual([
      'fenbridge_rye',
      'marsh_mint_tea',
      'smoked_eel',
      'silvermist_cordial',
      'lesser_healing_potion',
      'lesser_mana_potion',
      'bogiron_mace',
      'fenreed_staff',
      'mirefen_skinner',
      'bogiron_hauberk',
      'marshcloth_robe',
      'reedwoven_jerkin',
      'fenwalker_boots',
      'reedwoven_trousers',
      'copper_mining_pick',
      'iron_mining_pick',
      'handaxe',
      'felling_axe',
      'gathering_sickle',
      'bronze_sickle',
      'simple_fishing_pole',
      'ironreel_fishing_rod',
      'field_kit',
    ]);
    expect(ZONE2_NPCS.farmer_teasel.vendorItems).toEqual([
      'marsh_rice_seed',
      'bog_beet_seed',
      'compost',
      'field_kit',
    ]);
    // PRE-PR3 counterfactual: strip exactly the two field_kit rows the
    // assertions above just proved are real (provisioner_hale, farmer_teasel),
    // one row each, and the remaining payload reproduces the digest that was
    // pinned here before PR3 landed, byte for byte. Any OTHER drift in any
    // other field would still show up as a mismatch on this expectation.
    const PR3_FIELD_KIT_VENDOR_ROWS = ['provisioner_hale', 'farmer_teasel'] as const;
    function withoutPr3FieldKitRows(): Record<string, Omit<NpcDef, 'pos' | 'facing'>> {
      const payload = stableNpcPayload();
      for (const id of PR3_FIELD_KIT_VENDOR_ROWS) {
        const def = payload[id];
        const items = def.vendorItems;
        if (!items) throw new Error(`${id} has no vendorItems to strip field_kit from`);
        const idx = items.indexOf('field_kit');
        if (idx < 0) throw new Error(`${id} vendorItems carries no field_kit row to strip`);
        payload[id] = {
          ...def,
          vendorItems: [...items.slice(0, idx), ...items.slice(idx + 1)],
        };
      }
      // ...and the one questIds row the muster chain added (Fenwick's summons).
      const fenwick = payload.warden_fenwick;
      payload.warden_fenwick = {
        ...fenwick,
        questIds: fenwick.questIds.filter((q) => q !== 'q_muster_summons'),
      };
      return payload;
    }
    expect(
      createHash('sha256').update(JSON.stringify(withoutPr3FieldKitRows())).digest('hex'),
      'stripping exactly the two PR3 field_kit rows reproduces the pre-PR3 digest',
    ).toBe('c48d636424501e45551ad2c4566eb2877a7a31cbeed80738d0300e9b9d3e4945');
    // CURRENT digest, WITH the two field_kit rows. Measured on the merged
    // working tree; the counterfactual above already proves the only content
    // difference from the pre-PR3 payload is those two rows.
    expect(createHash('sha256').update(JSON.stringify(stableNpcPayload())).digest('hex')).toBe(
      '4a758d33ed83f0dfa452f58719c05e2034007fd75fae5c4a2c0df0a5b5be3883',
    );
    for (const placement of FENBRIDGE_LAYOUT.services.npcs) {
      expect(FENBRIDGE_NPC_PLACEMENTS_BY_ID[placement.id]).toBe(placement);
      expect(ZONE2_NPCS[placement.id].pos).toEqual(placement.position);
      expect(ZONE2_NPCS[placement.id].facing).toBe(placement.facing);
    }
  });

  it('projects the exact mailbox, graveyard, and preserved tannery station', () => {
    expect(MAILBOXES[1]).toEqual({ x: 3.2, z: 310.2 });
    expect(OVERWORLD_GRAVEYARDS.find((graveyard) => graveyard.id === 'gy_fenbridge')).toEqual({
      id: 'gy_fenbridge',
      name: 'Fenbridge Barrow',
      x: -18,
      z: 286,
    });
    const station = STATIONS.find((candidate) => candidate.id === 'station_fenbridge_tannery');
    const stationPos = FENBRIDGE_STATIONS_BY_ID.station_fenbridge_tannery.position;
    const heskPos = ZONE2_NPCS.tanner_hesk.pos;
    expect(station).toEqual({
      id: 'station_fenbridge_tannery',
      type: 'tannery',
      zoneId: 'mirefen_marsh',
      pos: { x: stationPos.x, z: stationPos.z },
      masterNpcId: 'tanner_hesk',
    });
    // Station + master work an open yard in the north-east corner, the
    // tanner at the cluster's own stand beside the station; the yard stepped
    // east and north off the grand bank's back wall.
    expect(stationPos).toEqual({ x: -26, z: 327 });
    expect(heskPos).toEqual({ x: -24, z: 328.5 });
    const bank = FENBRIDGE_BUILDINGS_BY_ID.fenbridge_gilded_strongbox;
    expect(distancePointToObb(heskPos, bank.reach)).toBeGreaterThan(2);
    expect(distancePointToObb(stationPos, bank.reach)).toBeGreaterThan(4);
    const masterDistance = Math.hypot(stationPos.x - heskPos.x, stationPos.z - heskPos.z);
    expect(masterDistance).toBeGreaterThanOrEqual(1);
    expect(masterDistance).toBeLessThanOrEqual(3);
    expect(FENBRIDGE_LAYOUT.services.rest).toEqual({
      id: 'fenbridge_inn_rest',
      buildingId: 'fenbridge_crooked_reed_inn',
    });
    expect(
      ZONE2_PROPS.buildings.find(
        (building) => building.id === FENBRIDGE_LAYOUT.services.rest.buildingId,
      )?.kind,
    ).toBe('inn');
  });

  it('projects the muster board through active services into exact runtime collision', () => {
    expect(MUSTER_BOARDS).toEqual([
      {
        id: 'fenbridge_muster_board',
        assetId: '/models/props/fenbridge_muster_board.glb',
        x: -6,
        z: 278,
        rotation: FENBRIDGE_LAYOUT.civic.musterBoard.rotation,
        width: 2.4,
        depth: 0.6,
        height: 2.6,
        frontStandingPoint: FENBRIDGE_LAYOUT.civic.musterBoard.frontStandingPoint,
      },
    ]);
    expect(BUILTIN_WORLD.services?.musterBoards).toBe(MUSTER_BOARDS);
    const board = MUSTER_BOARDS[0];
    const collider = colliderInternalsForTest
      .staticWorldColliders(SEED)
      .find(
        (candidate) =>
          candidate.type === 'obb' &&
          candidate.x === board.x &&
          candidate.z === board.z &&
          candidate.hw === board.width / 2 &&
          candidate.hd === board.depth / 2 &&
          candidate.rot === board.rotation,
      );
    expect(collider).toBeDefined();
    expect(collider?.moveTopY).toBeUndefined();
    expect(isBlocked(SEED, board.x, board.z, 0.2)).toBe(true);
  });

  it('pins the complete stable removal inventory', () => {
    expect(REMOVED_FENBRIDGE_PLACEMENTS.buildings.map((placement) => placement.id)).toEqual([
      'legacy_fenbridge_building_00',
      'legacy_fenbridge_building_01',
      'legacy_fenbridge_building_02',
      'legacy_fenbridge_building_03',
    ]);
    expect(REMOVED_FENBRIDGE_PLACEMENTS.wells[0]).toMatchObject({
      id: 'legacy_fenbridge_well',
      replacedBy: 'fenbridge_mirelight_cistern',
      x: 0,
      z: 302,
      radius: 1.5,
    });
    expect(REMOVED_FENBRIDGE_PLACEMENTS.stalls[0]).toMatchObject({
      id: 'legacy_fenbridge_stall',
      replacedBy: 'fenbridge_provision_stall',
      x: -5,
      z: 310.5,
    });
    expect(REMOVED_FENBRIDGE_PLACEMENTS.campfires.map((placement) => placement.id)).toEqual([
      'legacy_fenbridge_campfire_00',
      'legacy_fenbridge_campfire_01',
    ]);
    expect(REMOVED_FENBRIDGE_PLACEMENTS.fences.map((placement) => placement.id)).toEqual([
      'legacy_fenbridge_fence_00',
      'legacy_fenbridge_fence_01',
    ]);
    expect(REMOVED_FENBRIDGE_PLACEMENTS.npcPlacements).toHaveLength(8);
  });
});

describe('Fenbridge runtime safety and traversal', () => {
  it('spawns every NPC at its exact authored transform and keeps Petra a live banker chest', () => {
    const sim = new Sim({ seed: SEED, playerClass: 'warrior', noPlayer: true, world: BASE_WORLD });
    for (const placement of FENBRIDGE_LAYOUT.services.npcs) {
      const entity = [...sim.entities.values()].find(
        (candidate) => candidate.kind === 'npc' && candidate.templateId === placement.id,
      );
      expect(entity, placement.id).toBeDefined();
      expect({ x: entity?.pos.x, z: entity?.pos.z }, placement.id).toEqual(placement.position);
      expect(entity?.facing, `${placement.id} facing`).toBe(placement.facing);
      expect(
        isBlocked(SEED, placement.position.x, placement.position.z, placement.bodyRadius),
      ).toBe(false);
    }

    const petra = FENBRIDGE_NPC_PLACEMENTS_BY_ID.bursar_petra_vell;
    const chest = bankerChestSpots(SEED).find(
      (spot) => spot.anchorX === petra.position.x && spot.anchorZ === petra.position.z,
    );
    expect(chest).toMatchObject({
      anchorX: petra.position.x,
      anchorZ: petra.position.z,
    });
    // Chest local offset is chosen by the banker-chest placer against the live
    // apron; pin that it is finite and beside Petra, not a fixed local slot.
    expect(chest?.localPlacement).toEqual(
      expect.objectContaining({
        x: expect.any(Number),
        z: expect.any(Number),
        rotationY: expect.any(Number),
      }),
    );
    expect(petra.anchorId).toBe('fenbridge_gilded_strongbox_teller');
    expect(FENBRIDGE_LAYOUT.services.bank).toMatchObject({
      id: 'fenbridge_bank_service',
      buildingId: 'fenbridge_gilded_strongbox',
      npcId: 'bursar_petra_vell',
      // the door on the model's front (-Z) face, at the bank's grand scale
      // (1.5: authored -1.6, -4.2), and Petra on its doorstep
      entrance: { localPosition: { x: expect.closeTo(-2.4, 9), z: expect.closeTo(-6.3, 9) } },
      teller: { localPosition: { x: expect.closeTo(-2.4, 9), z: expect.closeTo(-6.3, 9) } },
    });
    expect(petra.position).toEqual(FENBRIDGE_LAYOUT.services.bank.teller.standingPoint);
    // the doorstep grows with the building: 1.8 yd at authored size
    expect(
      Math.hypot(
        petra.position.x - FENBRIDGE_LAYOUT.services.bank.teller.position.x,
        petra.position.z - FENBRIDGE_LAYOUT.services.bank.teller.position.z,
      ),
    ).toBeCloseTo(1.8 * 1.5, 9);
    expect(isBlocked(SEED, petra.position.x, petra.position.z, 0.8)).toBe(false);
    expect(isBlocked(SEED, chest?.x ?? 0, chest?.z ?? 0, 0.5)).toBe(true);
  });

  it('pathfinds bidirectionally from the civic square to every gate, NPC, service, order, and entrance', () => {
    const square = { x: 3, z: 303 };
    const southCauseway = { x: 0, z: 266 };
    const destinations = [
      ...FENBRIDGE_LAYOUT.wall.gates.map((gate) => {
        const dx = gate.crossing.x - FENBRIDGE_LAYOUT.civic.center.x;
        const dz = gate.crossing.z - FENBRIDGE_LAYOUT.civic.center.z;
        const length = Math.hypot(dx, dz);
        return {
          id: gate.id,
          point: {
            x: gate.crossing.x + (dx / length) * 4,
            z: gate.crossing.z + (dz / length) * 4,
          },
        };
      }),
      ...FENBRIDGE_LAYOUT.services.npcs.map((npc) => ({ id: npc.id, point: npc.position })),
      ...FENBRIDGE_LAYOUT.services.stations.map((station) => ({
        id: station.id,
        point: station.position,
      })),
      {
        id: FENBRIDGE_LAYOUT.services.mailbox.id,
        point: FENBRIDGE_LAYOUT.services.mailbox.frontStandingPoint,
      },
      {
        id: FENBRIDGE_LAYOUT.services.graveyard.id,
        point: FENBRIDGE_LAYOUT.services.graveyard.position,
      },
      {
        id: FENBRIDGE_LAYOUT.civic.musterBoard.id,
        point: FENBRIDGE_LAYOUT.civic.musterBoard.frontStandingPoint,
      },
      {
        id: FENBRIDGE_LAYOUT.civic.provisionStall.id,
        point: FENBRIDGE_LAYOUT.civic.provisionStall.customerStandingPoint,
      },
      ...FENBRIDGE_LAYOUT.repeated.musterOrders.map((order) => ({
        id: order.id,
        point: order.position,
      })),
      ...FENBRIDGE_LAYOUT.buildings.map((building) => ({
        id: `${building.id}:entrance`,
        point: building.frontStandingPoint,
      })),
      {
        id: 'fenbridge_gilded_strongbox:teller',
        point: FENBRIDGE_LAYOUT.services.bank.teller.standingPoint,
      },
    ];

    for (const bodyRadius of [0.5, 0.8]) {
      expectPath(`south-to-square:${bodyRadius}`, southCauseway, square, bodyRadius);
      expectPath(`square-to-south:${bodyRadius}`, square, southCauseway, bodyRadius);
      for (const destination of destinations) {
        expectPath(`${destination.id}:out:${bodyRadius}`, square, destination.point, bodyRadius);
        expectPath(`${destination.id}:back:${bodyRadius}`, destination.point, square, bodyRadius);
      }
    }

    // Round the back of every building, three yards past its drawn reach,
    // from the nearest entrance just outside the town: stood grand, the
    // buildings stand over the old ring line, and a body still walks behind
    // each one and back out.
    const entrances = destinations.slice(0, FENBRIDGE_LAYOUT.wall.gates.length);
    for (const building of FENBRIDGE_LAYOUT.buildings) {
      const behind = localToWorld(
        building.reach.center,
        building.reach.rotation,
        0,
        building.reach.halfDepth + 3,
      );
      const nearest = [...entrances].sort(
        (left, right) =>
          Math.hypot(left.point.x - behind.x, left.point.z - behind.z) -
          Math.hypot(right.point.x - behind.x, right.point.z - behind.z),
      )[0];
      for (const bodyRadius of [0.5, 0.8]) {
        const label = `${building.id}:behind from ${nearest.id}:${bodyRadius}`;
        expectPath(`${label}:out`, nearest.point, behind, bodyRadius);
        expectPath(`${label}:back`, behind, nearest.point, bodyRadius);
      }
    }
  });
});
