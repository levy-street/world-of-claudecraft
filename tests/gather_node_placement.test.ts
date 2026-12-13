// Gather-node placement: does every authored node in src/sim/content/gather_nodes.ts
// sit somewhere a player can actually reach, stand on, and work?
//
// Nothing validated a node COORDINATE before this file, and the content had drifted
// badly: six of the eleven herb patches sat on a lake floor about 4 yards under the
// surface, all three Eastbrook ones included, so the only way to pick a herb in the
// starting zone was to swim to the bottom of Mirror Lake. A seventh node, a wood
// stand, sat in the Glimmermere shallows against a wall whose gradient reaches 3.28
// rise/run inside its own harvest reach.
//
// Every threshold here is a SHIPPED constant, never a fresh number: the movement
// climb limit and body radius come from the pathfinding module, the harvest reach
// is the same INTERACT_RANGE the harvest gate uses, and the water margin matches
// the one generateDecorations already screens world props with. The point is that
// this file cannot drift away from the rules the game actually enforces.
//
// The seed is the shipped world seed, and only that one. Terrain is a pure
// function of (x, z, seed): node coordinates are hand-authored against THIS
// world, so validating them at any other seed would be checking placements
// against terrain that never ships.
//
// SITE NODES AND STATIC NODES. The kind on the site engine
// (content/site_kinds.ts SITE_NODE_TYPES: trees, in this build) no longer sits on
// fixed authored coordinates. Every GATHER_NODES row of that kind is a SITE (eight
// per zone, content/wood_sites.ts), and its node stands on one of the site's
// surveyed spots (content/wood_site_spots.ts) for a while, then rests and comes
// back on another (professions/wood_trees.ts). A site row's `pos` is only its first
// spot. Ore veins and herb patches are NOT on the engine: they keep the authored
// static rows (content/gather_nodes.ts GATHER_NODE_ROWS), always standing at their
// `pos`, exactly as the base table audited them. So every physical arm below sweeps
// PLACES: every surveyed spot of every site plus every static row's own `pos`, the
// whole set of places a player can ever find a node standing. The old wood static
// rows live on only as GATHER_TERRAIN_ANCHORS, which shape terrain and carry no
// prop, so nothing here screens them.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isBlocked } from '../src/sim/colliders';
import { isSiteNodeType, SITE_NODE_TYPES } from '../src/sim/content/site_kinds';
import { WOOD_SITE_RADIUS, WOOD_SITES_PER_ZONE, WOOD_ZONES } from '../src/sim/content/wood_sites';
import {
  BASE_WORLD,
  CAMPS,
  GATHER_NODE_TYPES,
  GATHER_NODES,
  MOBS,
  PROPS,
  STRIP_MAX_X,
  STRIP_MIN_X,
  setActiveWorldContent,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  ZONES,
  zoneAt,
} from '../src/sim/data';
import { POI_VISIT_RADIUS } from '../src/sim/deeds';
import { MAX_AGGRO_RADIUS } from '../src/sim/mob/aggro_ranges';
import { PLAYER_BODY_RADIUS, PLAYER_MAX_CLIMB_SLOPE, PLAYER_SWIM_DEPTH } from '../src/sim/pathfind';
import { NODE_HARVEST_TABLE, STATIC_NODE_RESPAWN_SEC } from '../src/sim/professions/gathering';
import { woodSiteSpots } from '../src/sim/professions/wood_trees';
import { GATHER_NODE_BODIES } from '../src/sim/prop_layout';
import { type GatherNodeType, INTERACT_RANGE } from '../src/sim/types';
import {
  DECORATION_MAX_SLOPE,
  groundHeight,
  isInWaterBody,
  roadDistance,
  SEALED_BORDERS,
  terrainHeight,
  terrainSteepness,
  terrainSteepnessAt,
  waterLevel,
  waterLevelAt,
} from '../src/sim/world';
import { WORLD_BOSSES } from '../src/sim/world_boss';
import { WORLD_SEED } from '../src/sim/world_seed';

// The live shipped seed (src/sim/world_seed.ts, the one both hosts build
// from), never a copy: every geometry assertion below is about THE world.
//
setActiveWorldContent(BASE_WORLD);
beforeEach(() => setActiveWorldContent(BASE_WORLD));
afterEach(() => setActiveWorldContent(null));

// One literal pin, deliberately: every suite now derives from the shared
// constant, so without this line a seed change would reshuffle the whole
// persistent world with a fully green suite (the constant-self-comparison
// trap). Moving the shipped seed must be a decision that reddens a test.
it('the shipped world seed is pinned to its literal', () => {
  expect(WORLD_SEED).toBe(20061);
});

// Freeboard a node needs above the local water surface. The NUMBER is not a new
// one: generateDecorations (world.ts) refuses to anchor a tree or boulder below
// waterLevel() + 1, and a gather node is the same kind of object, a procedurally
// placed world prop seated on the heightfield. The PREDICATE here is deliberately
// not the same: that screen reads terrainHeight against the global waterLevel()
// everywhere, while this reads groundHeight against waterLevelAt and only inside
// a declared water body, so a dry sunken feature (the Mirefen impact crater is
// one) stays legal exactly as isInWaterBody documents. The two predicates WERE
// separated by the v0.32.0 expansion's coastal starter kits: seven shipped
// expansion nodes sat below the global line (down to 3.6yd under it on the
// Wickharbor cove floor, whose two nodes moved ashore at the v0.34.0 merge)
// while passing this declared-water screen, which is
// why the world-plane check is now its own arm below (the sea-plane arm and its
// in-reach companion) rather than a claim in this comment. Measured headroom on
// the shipped content when this margin landed: the tightest passing node
// cleared by 0.57yd (ore_mirefen_t2, a genuine bank inside a lake's blend
// ring), and the tightest FAILING one missed by 0.54yd (the old
// wood_thornpeak_1, ankle deep in the Glimmermere), so the line sits in a real
// gap rather than splitting a cluster.
const WATER_MARGIN = 1;

// A node's "harvest reach" is exactly the gate harvestNode enforces: flat 2D
// distance <= INTERACT_RANGE (gathering.ts distToNode). Every arm below that
// talks about the ground AROUND a node means this disc.
const REACH = INTERACT_RANGE;

/** Height the local water surface sits at, or -Infinity where no water is declared. */
function waterAt(x: number, z: number): number {
  return waterLevelAt(x, z, WORLD_SEED);
}

/** True where the ground is high enough above any declared water to be dry land. */
function isDryLand(x: number, z: number): boolean {
  if (!isInWaterBody(x, z)) return true; // no water declared here at all
  return groundHeight(x, z, WORLD_SEED) >= waterAt(x, z) + WATER_MARGIN;
}

/** Deep enough under a declared water surface that a player swims instead of walking. */
function isSwimDepth(x: number, z: number): boolean {
  return groundHeight(x, z, WORLD_SEED) < waterAt(x, z) - PLAYER_SWIM_DEPTH;
}

/**
 * Can a player hold this exact spot? These are the sim's own rules, not a
 * restatement: player_motion strips control and slides the player downhill off
 * ground whose gradient beats MAX_CLIMB_SLOPE (its steepGround arm, which reads
 * the memoized terrainSteepnessAt, so this uses the same function), a static
 * collider pushes the body out (colliders.isBlocked), and ground below swim
 * depth means treading water rather than standing.
 */
function canStand(x: number, z: number): boolean {
  if (isBlocked(WORLD_SEED, x, z, PLAYER_BODY_RADIUS)) return false;
  if (isSwimDepth(x, z)) return false;
  return terrainSteepnessAt(x, z, WORLD_SEED) <= PLAYER_MAX_CLIMB_SLOPE;
}

// Sampling density for the two reach sweeps below. Both use the same fan so a
// gradient the slope arm rejects cannot hide in a gap the stand arm would have
// looked at: at 0.5yd rings and 24 spokes the widest arc gap is about 1.3yd at
// the far edge of reach. This is a screen, not a proof, and it deliberately
// costs more than it needs to; the whole file runs in about a second.
const SWEEP_STEP = 0.5;
const SWEEP_SPOKES = 24;

/**
 * Steepest gradient anywhere in a node's harvest reach, node included. Uses the
 * EXACT terrainSteepness rather than the cell-memoized terrainSteepnessAt,
 * because this arm is about the shape of the ground a prop is anchored into
 * (world.ts screens scatter props the same way) rather than about the movement
 * gate, which is what canStand covers.
 */
function steepestInReach(x: number, z: number): number {
  let worst = terrainSteepness(x, z, WORLD_SEED);
  for (let r = SWEEP_STEP; r <= REACH; r += SWEEP_STEP) {
    for (let k = 0; k < SWEEP_SPOKES; k++) {
      const a = (k / SWEEP_SPOKES) * Math.PI * 2;
      worst = Math.max(
        worst,
        terrainSteepness(x + Math.cos(a) * r, z + Math.sin(a) * r, WORLD_SEED),
      );
    }
  }
  return worst;
}

/**
 * How far from a node's own centre the nearest standable ground can legitimately
 * sit when NOTHING foreign is in the way. An ore vein and a wood pile are solid
 * bodies centred on their own coordinate, so a player is pushed clear by the
 * node's radius plus their own; the extra sweep step is because nearestStandSpot
 * samples on a 0.5yd ring and so cannot report a finer distance than that.
 *
 * ONE definition, read by both the arm and its counter-example. They used to
 * compute it separately, which meant loosening the arm left the counter-example
 * still passing against its own private copy: a mutation pass caught exactly
 * that, so the number lives here and nowhere else.
 */
function selfClearanceFor(nodeType: string): number {
  return (GATHER_NODE_BODIES[nodeType]?.r ?? 0) + PLAYER_BODY_RADIUS + SWEEP_STEP;
}

/** The closest spot inside the harvest reach a player can stand on, or null. */
function nearestStandSpot(x: number, z: number): { x: number; z: number; r: number } | null {
  if (canStand(x, z)) return { x, z, r: 0 };
  for (let r = SWEEP_STEP; r <= REACH; r += SWEEP_STEP) {
    for (let k = 0; k < SWEEP_SPOKES; k++) {
      const a = (k / SWEEP_SPOKES) * Math.PI * 2;
      const sx = x + Math.cos(a) * r;
      const sz = z + Math.sin(a) * r;
      if (canStand(sx, sz)) return { x: sx, z: sz, r };
    }
  }
  return null;
}

// --- hub reachability -------------------------------------------------------
// A coarse walkability flood, stepping the sim's own uphill wall rule. findPath
// cannot answer this: its window caps at 64 cells per axis and it falls back to
// a straight line past that, so it would report every far node "reachable" by
// fiat. Water is traversable because players swim, which is why a submerged node
// still passes THIS arm and gets caught by the dry-land and stand-spot arms
// instead: each arm fails for its own reason.

const FLOOD_CELL = 2; // yards per cell
const FLOOD_MARGIN = 45; // yards of slack around the hub + nodes bounding box

/** Height the body rides at: the water surface when submerged, else the ground. */
function rideHeight(x: number, z: number): number {
  const h = groundHeight(x, z, WORLD_SEED);
  const wl = waterAt(x, z);
  return h < wl ? wl : h;
}

/**
 * player_motion's wall rule in SHAPE, not verbatim: an uphill step is refused
 * when the step itself beats the climb limit OR it lands on ground whose own
 * gradient does, so approaching a wall at an angle cannot cheat it, and downhill
 * is never refused. Four deliberate divergences, all in the permissive direction
 * so this cannot invent a wall the game does not have: it rides rideHeight where
 * movement reads groundHeight and skips the block entirely while swimming, it
 * treats a swim-depth destination as passable outright, it steps 2 yards where a
 * player steps about RUN_SPEED * DT (which climbs the east rim roughly 2 yards
 * further than a 0.5-yard flood), and it refuses a blocked step where movement
 * would slide along the collider.
 */
/**
 * Is a FLOOD CELL passable, as opposed to its exact centre point? These are not
 * the same question once small world bodies exist. A gather node's own body is
 * a 0.44yd circle, which with the player's 0.5yd radius blocks a 0.94yd disc,
 * and probing only the cell centre therefore blanks a whole 2yd cell because a
 * rock sits in the middle of it. A player walks past that rock; the flood has
 * to be able to as well, or every ore and wood node on an even coordinate
 * reports itself unreachable.
 *
 * So the cell is passable when ANY of nine samples is: the centre plus a ring
 * at 0.8yd offsets. The 0.8 is chosen against the shipped radii rather than
 * picked: the four diagonal samples sit 1.13yd from the centre, clear of the
 * 0.94yd disc a node's own body can block, while staying inside the cell's own
 * 1.0yd half-width. Anything big enough to be a real wall still blanks all
 * nine. This is one more divergence in the PERMISSIVE direction, which is the
 * only direction this flood is allowed to differ in (see stepAllowed below).
 */
const CELL_PROBE_OFFSET = 0.8;
function cellPassable(x: number, z: number): boolean {
  for (const dx of [0, -CELL_PROBE_OFFSET, CELL_PROBE_OFFSET]) {
    for (const dz of [0, -CELL_PROBE_OFFSET, CELL_PROBE_OFFSET]) {
      if (!isBlocked(WORLD_SEED, x + dx, z + dz, PLAYER_BODY_RADIUS)) return true;
    }
  }
  return false;
}

function stepAllowed(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
  if (!cellPassable(toX, toZ)) return false;
  const h0 = rideHeight(fromX, fromZ);
  const h1 = rideHeight(toX, toZ);
  const run = Math.hypot(toX - fromX, toZ - fromZ);
  if (h1 <= h0 || run <= 1e-5) return true;
  if ((h1 - h0) / run > PLAYER_MAX_CLIMB_SLOPE) return false;
  if (isSwimDepth(toX, toZ)) return true; // swimming skips the climb gate
  return terrainSteepnessAt(toX, toZ, WORLD_SEED) <= PLAYER_MAX_CLIMB_SLOPE;
}

interface Box {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

function floodFrom(origin: { x: number; z: number }, box: Box): Set<string> {
  const cell = (v: number) => Math.round(v / FLOOD_CELL);
  const key = (cx: number, cz: number) => `${cx},${cz}`;
  const start: [number, number] = [cell(origin.x), cell(origin.z)];
  const reached = new Set([key(start[0], start[1])]);
  const queue: [number, number][] = [start];
  for (let head = 0; head < queue.length; head++) {
    const [cx, cz] = queue[head];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nx = (cx + dx) * FLOOD_CELL;
        const nz = (cz + dz) * FLOOD_CELL;
        if (nx < box.xMin || nx > box.xMax || nz < box.zMin || nz > box.zMax) continue;
        const k = key(cx + dx, cz + dz);
        if (reached.has(k)) continue;
        if (!stepAllowed(cx * FLOOD_CELL, cz * FLOOD_CELL, nx, nz)) continue;
        reached.add(k);
        queue.push([cx + dx, cz + dz]);
      }
    }
  }
  return reached;
}

function boxAround(points: { x: number; z: number }[]): Box {
  return {
    xMin: Math.max(-WORLD_MAX_X, Math.min(...points.map((p) => p.x)) - FLOOD_MARGIN),
    xMax: Math.min(WORLD_MAX_X, Math.max(...points.map((p) => p.x)) + FLOOD_MARGIN),
    zMin: Math.min(...points.map((p) => p.z)) - FLOOD_MARGIN,
    zMax: Math.max(...points.map((p) => p.z)) + FLOOD_MARGIN,
  };
}

function cellKey(x: number, z: number): string {
  return `${Math.round(x / FLOOD_CELL)},${Math.round(z / FLOOD_CELL)}`;
}

// The hub CENTRE is not guaranteed walkable: several expansion hubs seat a
// structure on the exact centre (Eldershine's great tree, the Wyrmwatch
// brazier, Icemantle's hearth), and a player gathers from the plaza around
// it. The flood therefore starts from the nearest passable cell inside the
// hub circle; a hub with NO passable cell at all would return the centre and
// flood nothing, which the reachability arm below then reports node by node.
function hubFloodStart(zone: (typeof ZONES)[number]): { x: number; z: number } {
  const { x, z } = zone.hub;
  if (cellPassable(x, z)) return { x, z };
  const radius = zone.hub.radius ?? 30;
  for (let ring = FLOOD_CELL; ring <= radius; ring += FLOOD_CELL) {
    for (let dx = -ring; dx <= ring; dx += FLOOD_CELL) {
      for (let dz = -ring; dz <= ring; dz += FLOOD_CELL) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        if (cellPassable(x + dx, z + dz)) return { x: x + dx, z: z + dz };
      }
    }
  }
  return { x, z };
}

// Every place a node can stand. A site row contributes its surveyed spots, in
// survey order (spot 0 is the row's `pos`); a static row (a kind not on the site
// engine) contributes its one authored `pos`, which is where it always stands.
// The physical arms below sweep this list.
interface Place {
  id: string;
  nodeId: string;
  type: GatherNodeType;
  zoneId: string;
  /** True for a site spot, false for a static row's own `pos`. */
  site: boolean;
  x: number;
  z: number;
}
const SITE_ROWS = GATHER_NODES.filter((n) => isSiteNodeType(n.type));
const STATIC_ROWS = GATHER_NODES.filter((n) => !isSiteNodeType(n.type));
const PLACES: readonly Place[] = GATHER_NODES.flatMap((node): Place[] =>
  isSiteNodeType(node.type)
    ? woodSiteSpots(node.id).map((p, i) => ({
        id: `${node.id} spot ${i}`,
        nodeId: node.id,
        type: node.type,
        zoneId: node.zoneId,
        site: true,
        x: p.x,
        z: p.z,
      }))
    : [
        {
          id: node.id,
          nodeId: node.id,
          type: node.type,
          zoneId: node.zoneId,
          site: false,
          x: node.pos.x,
          z: node.pos.z,
        },
      ],
);
const SITE_SPOTS = PLACES.filter((p) => p.site);
const STATIC_PLACES = PLACES.filter((p) => !p.site);
// The site tables of the kinds on the engine in this build: trees only. Ore veins
// and herbs are static here, so they have no site radius, mix or per-zone count.
const SITE_RADIUS: Readonly<Partial<Record<GatherNodeType, number>>> = {
  wood: WOOD_SITE_RADIUS,
};
const SITE_ZONES: Readonly<Partial<Record<GatherNodeType, Readonly<Record<string, unknown>>>>> = {
  wood: WOOD_ZONES,
};
const SITES_PER_ZONE: Readonly<Partial<Record<GatherNodeType, number>>> = {
  wood: WOOD_SITES_PER_ZONE,
};
const at = (s: Place) => `${s.id} at (${s.x},${s.z})`;

// Reachability floods are the one expensive thing here, so run each zone's once
// and share it across the arms that need it. The box spans every place.
const reachedByZone = new Map<string, Set<string>>();
for (const zone of ZONES) {
  const nodes = PLACES.filter((s) => s.zoneId === zone.id);
  const start = hubFloodStart(zone);
  reachedByZone.set(zone.id, floodFrom(start, boxAround([start, ...nodes])));
}

// Named points used as counter-examples below. Every one is measured, not
// assumed, and each is asserted to genuinely have the property it stands for, so
// an arm can never pass because its counter-example quietly stopped being one.
const ON_MIRROR_LAKE_FLOOR = { x: -86, z: 90 }; // where herb_eastbrook_1 used to sit
const IN_GLIMMERMERE_SHALLOWS = { x: -55, z: 765 }; // where wood_thornpeak_1 used to sit
// The deliberate-geometry screens the slope arm applies to every node. Since
// v0.32.0 nearSteepWalls paints a broad ADVISORY band around every border
// (world.ts: the border hills are "never a hard wall", and legitimate gather
// ground sits inside the 4-sigma band), so the screen is the two shapes a
// player genuinely cannot work: the world-rim margin and a sealed border
// crest (crossesSealedBorder is a hard movement wall; 48 is
// SEALED_RIDGE_SIGMA * 4, the crest's own relief band).
function againstWorldRim(x: number, z: number): boolean {
  return (
    x <= WORLD_MIN_X + 40 || x >= WORLD_MAX_X - 40 || z <= WORLD_MIN_Z + 40 || z >= WORLD_MAX_Z - 40
  );
}
function onSealedCrest(x: number, z: number): boolean {
  return SEALED_BORDERS.some((b) => x >= b.lo && x <= b.hi && Math.abs(z - b.at) < 48);
}

// The pre-expansion fixture here was the east rim wall at (165,0); the
// v0.32.0 world fades the rim into flat, REACHABLE staging ground, so the
// wall counter-example moved to a Great Maze terrain-wall corner, which is
// steep, wall-banded, and encloses its own standable foot away from the
// zone flood (measured: steepness 4.59, spot (-231.5,452.0) unreached).
const ON_MAZE_WALL_POCKET = { x: -232, z: 452 };
// Shared once, the same reason reachedByZone above is: the stand-spot and
// reachability counter-example arms below both flood this exact origin
// against this exact box (ZONES[0].hub, boxed around the hub and the maze
// pocket), so computing it twice bought nothing but wall time.
const MAZE_WALL_FLOOD_BOX = boxAround([ZONES[0].hub, ON_MAZE_WALL_POCKET]);
const MAZE_WALL_FLOOD = floodFrom(ZONES[0].hub, MAZE_WALL_FLOOD_BOX);
// The Eastbrook lake dock's plank surface: groundHeight rides dockSurfaceHeight
// above the shore terrain here, so the two really differ.
const ON_A_DOCK_PLANK = { x: PROPS.docks[0].x, z: PROPS.docks[0].z };
// Re-pinned 2026-08 for the Eastbrook harbor move (d19aa33f76,
// docs/design/eastbrook-revamp/site-plan.md): the old fixture (-29,0) sat
// inside the origin town's ring wall, and the move demolished the wall and
// emptied that ground. This point sits just inside the relocated smithy's
// west wall at the crafts district (smithy lot (-2,-122)), with standable
// ground a yard away, the same shallow shape the old fixture had.
const INSIDE_A_TOWN_COLLIDER = { x: -7, z: -123 };
// Genuinely enclosed, not merely overlapping: the nearest ground a player
// can hold is 4yd away, nearly three times the widest clearance a node's own
// body can account for, and still inside the harvest reach the sweep
// searches so the fixture fails on distance rather than on running out of
// room. This is the counter-example the buried-in-geometry arm needs.
// Re-staged 2026-10 inside the sealed quay cottage
// (EASTBROOK_BUILDINGS_BY_ID.eastbrook_quay_cottage) when the genshin artstyle
// merge (8bff2cec638) cleared the Wolf Run barracks the old (17, -6) fixture
// sat inside.
const DEEP_INSIDE_A_BUILDING = { x: -59, z: -55 };

describe('gather node placement: every node sits on ground a player can work', () => {
  it('the swept set is every site row with its surveyed spots, plus every static row', () => {
    // Which kinds are which in this build, stated per kind: trees are site
    // nodes, ore veins and herb patches are static authored rows.
    expect(SITE_NODE_TYPES).toEqual(['wood']);
    expect(isSiteNodeType('wood')).toBe(true);
    expect(isSiteNodeType('ore')).toBe(false);
    expect(isSiteNodeType('herb')).toBe(false);
    // Non-vacuity for every arm below: each site row is a real site with a
    // survey behind it, its `pos` is its first spot, and the sweep is not empty.
    expect(SITE_ROWS.length).toBeGreaterThan(0);
    expect(SITE_SPOTS.length).toBeGreaterThan(SITE_ROWS.length);
    for (const node of SITE_ROWS) {
      const spots = woodSiteSpots(node.id);
      expect(spots.length, `${node.id} has no surveyed spots`).toBeGreaterThan(0);
      expect(spots[0], `${node.id}'s pos is not its first spot`).toEqual({
        x: node.pos.x,
        z: node.pos.z,
      });
    }
    // Every static row is a vein or a herb, has no survey, and is swept at its
    // own `pos`.
    expect(STATIC_ROWS.length).toBeGreaterThan(0);
    expect(new Set(STATIC_ROWS.map((n) => n.type))).toEqual(new Set(['ore', 'herb']));
    for (const node of STATIC_ROWS) {
      expect(woodSiteSpots(node.id), `${node.id} is static, so it has no survey`).toEqual([]);
    }
    expect(STATIC_PLACES.map((p) => [p.id, p.x, p.z])).toEqual(
      STATIC_ROWS.map((n) => [n.id, n.pos.x, n.pos.z]),
    );
    expect(PLACES.length).toBe(SITE_SPOTS.length + STATIC_ROWS.length);
  });

  it('dry land: no spot sits at or under a declared water surface', () => {
    const wet = PLACES.filter((s) => !isDryLand(s.x, s.z)).map(
      (s) =>
        `${at(s)} clears the water by ${(groundHeight(s.x, s.z, WORLD_SEED) - waterAt(s.x, s.z)).toFixed(2)}yd, needs ${WATER_MARGIN}`,
    );
    expect(wet).toEqual([]);
  });

  it('the dry-land arm rejects a lake floor and the shallows, so it can fail', () => {
    // Both are real placements this change moved off. Assert the property first
    // (these points ARE wet), then that the arm says so.
    expect(isInWaterBody(ON_MIRROR_LAKE_FLOOR.x, ON_MIRROR_LAKE_FLOOR.z)).toBe(true);
    expect(groundHeight(ON_MIRROR_LAKE_FLOOR.x, ON_MIRROR_LAKE_FLOOR.z, WORLD_SEED)).toBeLessThan(
      waterAt(ON_MIRROR_LAKE_FLOOR.x, ON_MIRROR_LAKE_FLOOR.z),
    );
    expect(isDryLand(ON_MIRROR_LAKE_FLOOR.x, ON_MIRROR_LAKE_FLOOR.z)).toBe(false);
    // The shallows are ABOVE the waterline yet still fail: freeboard alone is
    // what this arm measures, not merely "is it submerged".
    expect(
      groundHeight(IN_GLIMMERMERE_SHALLOWS.x, IN_GLIMMERMERE_SHALLOWS.z, WORLD_SEED),
    ).toBeGreaterThan(waterAt(IN_GLIMMERMERE_SHALLOWS.x, IN_GLIMMERMERE_SHALLOWS.z));
    expect(isDryLand(IN_GLIMMERMERE_SHALLOWS.x, IN_GLIMMERMERE_SHALLOWS.z)).toBe(false);
  });

  // The render seats ONE world-spanning water surface at waterLevel()
  // (src/render/water.ts: a plane per zone plus the shared apron on the high
  // tier, a single 3000yd plane on the low tier), so ground below that height
  // shows water EVERYWHERE, while the dry-land arm above screens only
  // DECLARED water bodies and the swim rules engage only inside them. A node
  // outside every declared body can therefore pass every sim rule and still
  // render under the sea (the phase 20 authoring pass found candidates doing
  // exactly that, and the census below found seven SHIPPED ones). The
  // freeboard is WATER_MARGIN, the same yard generateDecorations demands of
  // every other procedurally seated world prop.
  const seaFreeboardAt = (x: number, z: number): number =>
    groundHeight(x, z, WORLD_SEED) - waterLevel();

  // No exemptions. There WAS an exemption list here, holding the three nodes
  // that shipped at or under the waterline (ore_frostveil_2 under it outright,
  // wood_evergarden_2 and ore_willowfen_1 at half a yard) on the reading that
  // relocating expansion starter nodes was zone-4-pass content work rather
  // than a side effect of a guard landing. Four earlier members had already
  // retired that way at the release/v0.34.0 merge, when open-sea swim turned
  // herb_galecrest_1, ore_galecrest_2, herb_farshore_isle_2 and
  // wood_farshore_isle_1 from render-only violations into nodes a player
  // cannot stand at. The last three retired the same way here: a vein
  // rendering on a pond floor is the defect a player reports, not a decision
  // to record, so all three moved ashore and the list went with them. A node
  // under the sea plane now simply reds.
  it('sea plane: every spot clears the WORLD water surface by the prop freeboard', () => {
    const low = PLACES.filter((s) => seaFreeboardAt(s.x, s.z) < WATER_MARGIN).map(
      (s) => `${at(s)} clears the sea plane by ${seaFreeboardAt(s.x, s.z).toFixed(2)}yd`,
    );
    expect(low).toEqual([]);
  });

  it('the sea-plane floor is exercised by real content, not passing by slack', () => {
    // What the retired exemption list used to do, without the license: name
    // the tightest shipped spot, so the floor is provably load-bearing rather
    // than clearing by twenty yards everywhere. The surveys keep every site spot
    // a yard and a half above the sea, and the authored static vein and herb rows hold
    // the same floor, so the tightest passer sits inside a yard of the bound; if
    // this reds, terrain or the waterline moved under a spot.
    let tightest = Number.POSITIVE_INFINITY;
    let who = '';
    for (const s of PLACES) {
      const freeboard = seaFreeboardAt(s.x, s.z);
      if (freeboard < tightest) {
        tightest = freeboard;
        who = s.id;
      }
    }
    expect(tightest, `tightest freeboard is ${who}`).toBeGreaterThanOrEqual(WATER_MARGIN);
    expect(tightest, `tightest freeboard is ${who}`).toBeLessThan(WATER_MARGIN + 1);
  });

  // The water sweep samples MORE densely than the slope sweeps above, and the
  // reason is the shape of what it hunts rather than a taste for precision. A
  // cliff is a broad feature, so the fan's widening arc gap (about 1.3yd at
  // the edge of reach) cannot hide one. A waterline is a CONTOUR, and a tongue
  // of sea reaching into a disc can be narrower than that gap the whole way
  // in, so on a coarse fan the ANSWER depends on the spoke count you happened
  // to pick: the old herb_farshore_isle_4 spot on the Gull Mere neck reads
  // +0.07 on 24 spokes and -0.13 on 36, because a 36-spoke ray lands in a
  // sliver the 24-spoke rays straddle. So this sweep uses two grids whose
  // resolution is stated rather than incidental. Rings at SWEEP_STEP with the
  // spoke count derived from WATER_ARC cover every radius including the RIM,
  // which is where a shoreline usually crosses a disc and where a square
  // lattice has no samples at all; the lattice covers the interior, where
  // rings spread out. Together no point of the disc is further than about
  // WATER_ARC from a sample. Still a screen and not a proof (a channel
  // thinner than that can cross between samples), but a screen whose blind
  // spot is a number.
  const WATER_ARC = 0.35;
  /**
   * How far the LOWEST ground anywhere in a node's harvest reach sits above the
   * world water surface. Negative means open water inside the disc.
   */
  const seaClearanceInReach = (x: number, z: number): number => {
    let worst = seaFreeboardAt(x, z);
    for (let r = SWEEP_STEP; r <= REACH; r += SWEEP_STEP) {
      const spokes = Math.max(SWEEP_SPOKES, Math.ceil((2 * Math.PI * r) / WATER_ARC));
      for (let k = 0; k < spokes; k++) {
        const a = (k / spokes) * Math.PI * 2;
        worst = Math.min(worst, seaFreeboardAt(x + Math.cos(a) * r, z + Math.sin(a) * r));
      }
    }
    for (let dx = -REACH; dx <= REACH; dx += SWEEP_STEP) {
      for (let dz = -REACH; dz <= REACH; dz += SWEEP_STEP) {
        if (dx * dx + dz * dz > REACH * REACH) continue;
        worst = Math.min(worst, seaFreeboardAt(x + dx, z + dz));
      }
    }
    return worst;
  };

  // Computed once and shared, the same reason reachedByZone above is: the
  // arm right below and the tightest-pair check inside the next test both run
  // this exact sweep over every surveyed spot, and re-running it bought nothing
  // but wall time, since the function is a pure read of the (seed, position)
  // pair both arms already validate.
  const seaClearanceBySpot = new Map(
    PLACES.map((s) => [s.id, seaClearanceInReach(s.x, s.z)] as const),
  );
  function cachedSeaClearance(spotId: string): number {
    const cached = seaClearanceBySpot.get(spotId);
    if (cached === undefined) throw new Error(`no cached sea clearance for ${spotId}`);
    return cached;
  }

  it('no water in reach: a gatherer never has to stand in the sea to work a node', () => {
    // Freeboard at the node's own point is not the whole question, and the
    // shipped content proved it: five nodes cleared the sea plane where they
    // stood while the waterline cut THROUGH their harvest disc, so part of the
    // ground a player may legally gather from was open water and the prop read
    // as standing in the surf (wood_farshore_isle_6 was the worst, with the sea
    // 2 yards out, 1.32yd deep inside the reach and a fifth of the disc under
    // water; the player report that opened this was "some of the gathering
    // nodes are in the water"). Three more failed the point arm above as well.
    // The reach is the same INTERACT_RANGE disc harvestNode enforces, so this
    // arm is about exactly the ground the gate lets a player use, and the
    // bound is the waterline itself: ground under it is water, and a node
    // whose working area contains water is not placed on land. Swept over every
    // surveyed spot: the surveys hold only a ring a body and a half out to the
    // sea line, so this disc-wide rule is not implied by them.
    const wet = PLACES.filter((s) => cachedSeaClearance(s.id) < 0).map(
      (s) =>
        `${at(s)} has open water ${(-cachedSeaClearance(s.id)).toFixed(2)}yd deep inside its ${REACH}yd harvest reach`,
    );
    expect(wet).toEqual([]);
  });

  it('the in-reach arm rejects the pre-fix shore spots, and is not passing by slack', () => {
    // Non-vacuity in both directions. Every one of these is a spot this change
    // moved a node off, so the arm has to fail at all of them or it is not the
    // rule that forced the relocations. They are also the proof that the arm
    // sees something the point-freeboard arm above cannot: each one PASSES
    // that arm (dry where the node stood) and fails only here.
    //
    // A sixth node moved in the same pass and is deliberately NOT listed:
    // herb_farshore_isle_4's old spot on the Gull Mere neck sits tangent to
    // the waterline rather than over it, and it moved on the placement
    // judgement the player report named (open water on four of its eight
    // compass bearings at 14 yards, and the waterline on a fifth) rather than
    // because this arm failed it. Listing it would be claiming a red this arm
    // does not produce.
    const MOVED_OFF: [string, number, number][] = [
      ['wood_farshore_isle_6', 210, -24],
      ['herb_galecrest_2', 406, 412],
      ['wood_willowfen_6', -417, 580],
      ['herb_amberfall_1', -342, 2110],
      ['wood_willowfen_2', -392, 322],
    ];
    for (const [id, x, z] of MOVED_OFF) {
      expect(seaFreeboardAt(x, z), `${id}'s old spot was dry AT the node`).toBeGreaterThanOrEqual(
        WATER_MARGIN,
      );
      expect(seaClearanceInReach(x, z), `${id}'s old spot had water in reach`).toBeLessThan(0);
    }
    // And the bound bites on the shipped spots rather than clearing them by
    // yards: the tightest spot sits within half a yard of the waterline at the
    // far edge of its reach (or under it, which the arm above reports by
    // name; this arm only owns the non-vacuity, so it does not red twice for
    // one shoreline).
    let tightest = Number.POSITIVE_INFINITY;
    let who = '';
    for (const s of PLACES) {
      const clearance = cachedSeaClearance(s.id);
      if (clearance < tightest) {
        tightest = clearance;
        who = s.id;
      }
    }
    expect(tightest, `tightest in-reach clearance is ${who}`).toBeLessThan(0.5);
  });

  it('the sea-plane arm rejects the Wickharbor cove floor, so it can fail', () => {
    // herb_galecrest_1's pre-v0.34.0 spot: the harbor cove carves the ground
    // to 3.6yd BELOW the world sea plane, outside every declared water body,
    // so the dry-land arm passes and only depth-aware arms can object.
    // Before open-sea swim the swim rules never engaged out here, a player
    // walked the cove floor, every other arm passed, and this arm was the
    // ONE that said no; since the water overhaul the open sea is real water,
    // so the stand-spot arm now also refuses (the cove floor is swim depth,
    // nothing in reach is standable). Assert both: the sea-plane arm still
    // fires here (its non-vacuity, and it stays the only guard for the
    // shallow wadeable band the exemption list records, where players stand
    // fine and only the render sits underwater), and the swim model really
    // did close the walk-the-cove-floor hole.
    const ON_WICKHARBOR_COVE_FLOOR = { x: 448, z: 400 };
    expect(isInWaterBody(ON_WICKHARBOR_COVE_FLOOR.x, ON_WICKHARBOR_COVE_FLOOR.z)).toBe(false);
    expect(isDryLand(ON_WICKHARBOR_COVE_FLOOR.x, ON_WICKHARBOR_COVE_FLOOR.z)).toBe(true);
    expect(nearestStandSpot(ON_WICKHARBOR_COVE_FLOOR.x, ON_WICKHARBOR_COVE_FLOOR.z)).toBeNull();
    expect(seaFreeboardAt(ON_WICKHARBOR_COVE_FLOOR.x, ON_WICKHARBOR_COVE_FLOOR.z)).toBeLessThan(0);
  });

  it('walkable slope: no spot is a cliff, and no spot has one in its reach', () => {
    // Both halves matter and neither subsumes the other. The old wood_thornpeak_1
    // measured a perfectly walkable 0.94 AT the node while the wall inside its
    // own reach hit 3.28, so a node-only check passed it; the reach sweep is what
    // caught it. Both figures come from the sweep below, so re-measuring with it
    // reproduces them.
    expect(
      DECORATION_MAX_SLOPE,
      'this arm reads the movement climb limit as the prop-anchoring limit too; world.ts says they are the same gradient, and they are two independent literals, so pin the equality rather than the coincidence',
    ).toBe(PLAYER_MAX_CLIMB_SLOPE);
    const bad: string[] = [];
    for (const s of PLACES) {
      const { x, z } = s;
      const own = terrainSteepness(x, z, WORLD_SEED);
      if (own > PLAYER_MAX_CLIMB_SLOPE) bad.push(`${at(s)} stands on ${own.toFixed(2)}`);
      // The reach sweep holds every kind in this build, the base rule: the
      // veins are the authored static rows, with no foot-of-the-hill exemption.
      const reach = steepestInReach(x, z);
      if (reach > PLAYER_MAX_CLIMB_SLOPE) {
        bad.push(`${at(s)} has a ${reach.toFixed(2)} cliff inside its ${REACH}yd harvest reach`);
      }
      if (againstWorldRim(x, z)) bad.push(`${at(s)} sits against the world rim`);
      if (onSealedCrest(x, z)) bad.push(`${at(s)} sits on a sealed border crest`);
    }
    expect(bad).toEqual([]);
  });

  it('no kind is exempt from the reach sweep: the static veins are swept like the rest', () => {
    // Per kind, stated explicitly. The ore site stage exempts surveyed vein
    // spots from the reach sweep (a vein surfaces at the foot of a wall there);
    // in this build veins are the authored static rows, which the base table
    // held to the full sweep, so the arm above runs on them with no exemption.
    // Non-vacuity: the veins really are in the swept set, as static places.
    const veins = PLACES.filter((s) => s.type === 'ore');
    expect(veins.length).toBeGreaterThan(0);
    expect(veins.every((s) => !s.site)).toBe(true);
    const walled = veins.filter((s) => steepestInReach(s.x, s.z) > PLAYER_MAX_CLIMB_SLOPE);
    expect(walled.map(at)).toEqual([]);
  });

  it('the slope arm rejects the maze wall and the reach sweep rejects a wall in range', () => {
    expect(
      terrainSteepness(ON_MAZE_WALL_POCKET.x, ON_MAZE_WALL_POCKET.z, WORLD_SEED),
    ).toBeGreaterThan(PLAYER_MAX_CLIMB_SLOPE);
    // The rim and sealed-crest screens have live fixtures: a point inside the
    // rim margin, and the midpoint of a shipped sealed crest, both rejected
    // by the exact predicates the node sweep runs.
    expect(againstWorldRim(WORLD_MAX_X - 10, 0)).toBe(true);
    expect(SEALED_BORDERS.length).toBeGreaterThan(0);
    const crest = SEALED_BORDERS[0];
    expect(onSealedCrest((crest.lo + crest.hi) / 2, crest.at)).toBe(true);
    // The reach sweep on its own: walkable at the point, cliff within reach.
    expect(
      terrainSteepness(IN_GLIMMERMERE_SHALLOWS.x, IN_GLIMMERMERE_SHALLOWS.z, WORLD_SEED),
    ).toBeLessThanOrEqual(PLAYER_MAX_CLIMB_SLOPE);
    expect(steepestInReach(IN_GLIMMERMERE_SHALLOWS.x, IN_GLIMMERMERE_SHALLOWS.z)).toBeGreaterThan(
      PLAYER_MAX_CLIMB_SLOPE,
    );
  });

  it('no collider overlap: no node is buried inside a building, trunk or fence', () => {
    // A static ore vein is ITSELF a solid body (prop_layout.ts
    // GATHER_NODE_BODIES, turned into colliders by colliders.ts), so `isBlocked`
    // at a vein's centre is true BY DESIGN and asking whether the centre is
    // clear could never be satisfied. Site nodes (trees here) move, so the
    // static grid carries no tree body, and herbs are soft; the arm keeps the
    // shape that holds for all three.
    //
    // The question that still means something is whether anything FOREIGN
    // buries the node. A node blocked only by its own body clears as soon as
    // you step past its radius plus the player's; a node inside a building or
    // a trunk has no clear ground anywhere near it. So the arm bounds HOW FAR
    // the nearest unblocked ground is, and the bound is built from the shipped
    // radii rather than picked: own body radius plus PLAYER_BODY_RADIUS, plus
    // one sweep step of slack because nearestStandSpot samples on a 0.5yd ring
    // and therefore cannot report a distance finer than that. (Per kind: ore
    // carries its static body in this build, wood and herb carry none, so their
    // clearance is the player's own radius plus that step; the arm reads it from
    // the table, which the next test pins.)
    const buried: string[] = [];
    for (const s of PLACES) {
      const selfClearance = selfClearanceFor(s.type);
      const spot = nearestStandSpot(s.x, s.z);
      if (!spot) buried.push(`${at(s)} has no unblocked ground in reach`);
      else if (spot.r > selfClearance) {
        buried.push(
          `${at(s)} is buried in foreign geometry: nearest standable ground is ${spot.r.toFixed(2)}yd out, past its ${selfClearance.toFixed(2)}yd clearance`,
        );
      }
    }
    expect(buried).toEqual([]);
  });

  it('the collider arm rejects a point inside a town collider, so it can fail', () => {
    expect(
      isBlocked(WORLD_SEED, INSIDE_A_TOWN_COLLIDER.x, INSIDE_A_TOWN_COLLIDER.z, PLAYER_BODY_RADIUS),
    ).toBe(true);
    // Per kind, the bodies this build ships: a static vein has its solid body
    // back, a site tree has none (it moves), a herb is soft.
    expect(GATHER_NODE_BODIES.ore).toEqual({ r: 0.44, top: 0.45 + 0.39 });
    expect(GATHER_NODE_BODIES.wood).toBeNull();
    expect(GATHER_NODE_BODIES.herb).toBeNull();
    // Blocked alone does not fail the arm (every static ore node is blocked at
    // its own centre by its own body). What the arm actually reads is
    // the DISTANCE to the nearest standable ground, so the counter-example has
    // to fail on THAT measure or it stops being one.
    //
    // The town-collider point above does not: it sits just inside a wall, and
    // standable ground is about a yard away, inside the self-clearance any ore
    // node already claims. That is worth stating rather than hiding, because it
    // marks exactly how much this arm can see: it catches ENCLOSED, not merely
    // overlapping. DEEP_INSIDE_A_BUILDING is the point that genuinely is
    // enclosed, and both facts are asserted so neither can rot.
    const widestSelfClearance = Math.max(...GATHER_NODE_TYPES.map(selfClearanceFor));
    const shallow = nearestStandSpot(INSIDE_A_TOWN_COLLIDER.x, INSIDE_A_TOWN_COLLIDER.z);
    expect(shallow, 'the shallow fixture must still be standable-adjacent').not.toBeNull();
    expect(shallow?.r ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(widestSelfClearance);

    const buried = nearestStandSpot(DEEP_INSIDE_A_BUILDING.x, DEEP_INSIDE_A_BUILDING.z);
    expect(
      buried === null || buried.r > widestSelfClearance,
      'the buried fixture must fail the arm, or the arm proves nothing',
    ).toBe(true);
    // Still measurable rather than merely absent: the nearest standable ground
    // is inside the harvest reach the sweep searches, so this fixture fails on
    // DISTANCE and not because the sweep simply ran out of room.
    expect(buried).not.toBeNull();
    expect(buried?.r ?? 0).toBeLessThanOrEqual(REACH);
    // And the bound is tight enough to be worth having.
    expect(widestSelfClearance).toBeLessThan(REACH);
  });

  it('a stand spot: every node can be worked from a spot that is itself reachable', () => {
    // Existence alone is not enough: a standable ledge walled off from the rest
    // of the zone would satisfy "there is somewhere to stand" while being no use
    // to a player, so the spot has to sit in the hub's reachable set too.
    const stranded: string[] = [];
    for (const s of PLACES) {
      const spot = nearestStandSpot(s.x, s.z);
      if (!spot) {
        stranded.push(`${at(s)} has nowhere within ${REACH}yd a player can stand`);
        continue;
      }
      expect(spot.r).toBeLessThanOrEqual(REACH);
      if (!reachedByZone.get(s.zoneId)?.has(cellKey(spot.x, spot.z))) {
        stranded.push(
          `${s.id}'s stand spot (${spot.x.toFixed(1)},${spot.z.toFixed(1)}) is cut off from the ${s.zoneId} hub`,
        );
      }
    }
    expect(stranded).toEqual([]);
  });

  it('the stand-spot arm rejects a lake floor, whose whole reach is swim depth', () => {
    expect(isSwimDepth(ON_MIRROR_LAKE_FLOOR.x, ON_MIRROR_LAKE_FLOOR.z)).toBe(true);
    expect(nearestStandSpot(ON_MIRROR_LAKE_FLOOR.x, ON_MIRROR_LAKE_FLOOR.z)).toBeNull();
  });

  it('the stand-spot arm rejects a standable spot that is walled off', () => {
    // The other half of that arm, which the lake floor cannot exercise: it
    // returns null before the reachability leg is ever consulted. At the maze
    // wall a spot IS standable, and the leg is the only thing that rejects it.
    // Floods its own box containing the point, because the Eastbrook box stops
    // near x = -12 and using it would pass for being out of bounds instead.
    // Shared with the reachability arm below (MAZE_WALL_FLOOD): same origin,
    // same box, computed once above.
    const spot = nearestStandSpot(ON_MAZE_WALL_POCKET.x, ON_MAZE_WALL_POCKET.z);
    expect(spot, 'the maze fixture must be standable, or it proves nothing').not.toBeNull();
    if (!spot) return;
    expect(MAZE_WALL_FLOOD.has(cellKey(spot.x, spot.z))).toBe(false);
  });

  it('hub reachability: every spot is walkable-or-swimmable from its zone hub', () => {
    const cut: string[] = [];
    for (const s of PLACES) {
      const reached = reachedByZone.get(s.zoneId);
      expect(reached, `no flood for zone ${s.zoneId}`).toBeDefined();
      if (!reached?.has(cellKey(s.x, s.z)))
        cut.push(`${at(s)} is cut off from the ${s.zoneId} hub`);
    }
    expect(cut).toEqual([]);
  });

  it('the reachability arm rejects a point walled off in the maze pocket', () => {
    // Flood a box that deliberately CONTAINS the maze point, so failing to
    // reach it is the wall's doing and not the bounding box's. Shared with the
    // stand-spot arm above (MAZE_WALL_FLOOD): same origin, same box, computed
    // once above.
    expect(ON_MAZE_WALL_POCKET.x).toBeLessThanOrEqual(MAZE_WALL_FLOOD_BOX.xMax);
    expect(ON_MAZE_WALL_POCKET.z).toBeLessThanOrEqual(MAZE_WALL_FLOOD_BOX.zMax);
    expect(ON_MAZE_WALL_POCKET.z).toBeGreaterThanOrEqual(MAZE_WALL_FLOOD_BOX.zMin);
    // NOT the hub cell: floodFrom seeds that unconditionally, so asserting it
    // would hold for a flood that spread nowhere at all. A cell 100 yards out
    // (west, INSIDE this box; the box's east edge sits at the hub margin)
    // proves the flood actually travelled before the wall stopped it.
    expect(MAZE_WALL_FLOOD.has(cellKey(-100, 0))).toBe(true);
    expect(MAZE_WALL_FLOOD.has(cellKey(ON_MAZE_WALL_POCKET.x, ON_MAZE_WALL_POCKET.z))).toBe(false);
  });

  it('zone containment: a node resolves to the zone whose material it grants', () => {
    // nodeMaterialFor(node.type, node.zoneId) keys the yield off the DECLARED
    // zoneId, so a node standing in one band while claiming another hands out
    // that other zone's material. zoneAt is the same resolver the sim uses, and
    // it is exclusive at zMax where the existing band check in
    // tests/gather_nodes.test.ts is inclusive on both ends: a node exactly on a
    // boundary passes there and is mis-zoned here. Every spot, not just the
    // row's first: a node standing on any of them grants the row's zone.
    const misplaced: string[] = [];
    for (const s of PLACES) {
      const zone = zoneAt(s.x, s.z).id;
      if (zone !== s.zoneId) misplaced.push(`${at(s)} claims ${s.zoneId} but stands in ${zone}`);
      if (Math.abs(s.x) > WORLD_MAX_X) misplaced.push(`${at(s)} is outside the world's x bounds`);
    }
    expect(misplaced).toEqual([]);
  });

  it('the zone arm rejects a boundary z the inclusive band check would allow', () => {
    const eastbrook = ZONES[0];
    expect(eastbrook.id).toBe('eastbrook_vale');
    // z === zMax passes "z >= zMin && z <= zMax" for eastbrook_vale, yet zoneAt
    // hands it to the next band, which is precisely the mis-zoned yield case.
    const boundary = eastbrook.zMax;
    expect(boundary >= eastbrook.zMin && boundary <= eastbrook.zMax).toBe(true);
    expect(zoneAt(0, boundary).id).not.toBe(eastbrook.id);
  });

  it('minimum spacing: no two nodes collapse into one harvest reach', () => {
    // Two nodes closer than the reach are one node to a player: useGatherToolItem
    // has to arbitrate between them, and the props overlap. One site holds one
    // node at a time, so the rule is between places of DIFFERENT nodes (any two
    // of which can stand at once): site spot against site spot, site spot
    // against a static vein or herb row, and static row against static row.
    // INTERACT_RANGE is the floor rather than a fresh number, inclusive.
    const close: string[] = [];
    for (let i = 0; i < PLACES.length; i++) {
      const a = PLACES[i];
      for (let j = i + 1; j < PLACES.length; j++) {
        const b = PLACES[j];
        if (a.nodeId === b.nodeId) continue;
        if (Math.abs(a.x - b.x) >= INTERACT_RANGE) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < INTERACT_RANGE) close.push(`${a.id} and ${b.id} are ${d.toFixed(2)}yd apart`);
      }
    }
    expect(close).toEqual([]);
  });

  it('the spacing floor is exercised by real content, not passing by slack', () => {
    // Without this the arm above could hold simply because nothing comes close
    // to the floor. Two scopes, each bracketed. SITE pairs (a tree spot against
    // any other node's place): the wood survey keeps every tree spot 8 yards off
    // every static vein and herb row (scripts/wood/survey_wood_sites.ts, its
    // `neighbours` cut), and the tightest such pair sits right on that keep-out,
    // so a survey that stopped honouring it, or a static row moved onto a tree
    // site, reds here. Tree sites of different zones sit tens of yards apart, so
    // the tightest site pair is always a tree spot against a static row in this
    // build. STATIC pairs (the authored vein and herb rows): the base table's
    // bracket [INTERACT_RANGE, INTERACT_RANGE + 1), held by the Eastbrook ore
    // trio at exactly 5 yards (tests/gather_tool_use.test.ts leans on that 5yd
    // pair to prove nearest-node selection), so any vein nudged closer reds.
    const SITE_NEIGHBOUR_KEEPOUT = 8;
    const tightestOf = (scope: readonly Place[], counts: (a: Place, b: Place) => boolean) => {
      let tightest = Number.POSITIVE_INFINITY;
      let pair = '';
      for (let i = 0; i < scope.length; i++) {
        const a = scope[i];
        for (let j = i + 1; j < scope.length; j++) {
          const b = scope[j];
          if (a.nodeId === b.nodeId || Math.abs(a.x - b.x) >= tightest || !counts(a, b)) continue;
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d < tightest) {
            tightest = d;
            pair = `${a.id} / ${b.id}`;
          }
        }
      }
      return { tightest, pair };
    };
    const site = tightestOf(PLACES, (a, b) => a.site || b.site);
    expect(site.tightest, `tightest site pair ${site.pair}`).toBeGreaterThanOrEqual(
      SITE_NEIGHBOUR_KEEPOUT,
    );
    expect(site.tightest, `tightest site pair ${site.pair}`).toBeLessThan(
      SITE_NEIGHBOUR_KEEPOUT + 1,
    );
    const stat = tightestOf(STATIC_PLACES, () => true);
    expect(stat.tightest, `tightest static pair ${stat.pair}`).toBeGreaterThanOrEqual(
      INTERACT_RANGE,
    );
    expect(stat.tightest, `tightest static pair ${stat.pair}`).toBeLessThan(INTERACT_RANGE + 1);
  });

  it('a site is a 30 yard circle of distinct spots', () => {
    // content/wood_sites.ts: "A node's site is a circle 30 yards across".
    // Every spot sits within SITE_RADIUS of the site's centre, so no two spots
    // of one site are further apart than the diameter, and no two coincide (a
    // repeat would weight the draw toward one place). Site rows only: a static
    // vein or herb row stands at one place and has no circle.
    const bad: string[] = [];
    let widest = 0;
    for (const node of SITE_ROWS) {
      const spots = woodSiteSpots(node.id);
      const radius = SITE_RADIUS[node.type];
      expect(radius, `${node.type} has no site radius`).toBeDefined();
      const diameter = 2 * (radius ?? 0);
      for (let i = 0; i < spots.length; i++) {
        for (let j = i + 1; j < spots.length; j++) {
          const d = Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z);
          widest = Math.max(widest, d);
          if (d > diameter) bad.push(`${node.id} spots ${i} and ${j} are ${d.toFixed(1)}yd apart`);
          if (d === 0) bad.push(`${node.id} spots ${i} and ${j} coincide`);
        }
      }
    }
    expect(bad).toEqual([]);
    // Not by slack: the widest site really spans its whole circle.
    expect(widest).toBe(2 * Math.max(...Object.values(SITE_RADIUS).map((r) => r ?? 0)));
  });

  // The circuit-design arms below (count floors, spatial coverage, the road
  // band, named-mob margins) used to audit two scopes, the tuned strip at six
  // nodes a type and the bottom-map zones at their own density, with the other
  // expansion zones on a two-per-type starter kit. The site rework put every
  // zone with sites on ONE contract for the kind on the engine (trees here):
  // eight sites a zone, by the same survey and the same rules. Ore veins and
  // herb patches are still the authored static rows, so the base table's
  // per-scope arms (tuned strip, bottom map) stay, scoped to the static kinds.
  const SITE_ZONE_IDS = Object.keys(WOOD_ZONES);
  const SITE_KINDS = GATHER_NODE_TYPES.filter(isSiteNodeType);
  const STATIC_KINDS = GATHER_NODE_TYPES.filter((t) => !isSiteNodeType(t));

  it('the site tables name the same real zones, every zone but the tutorial', () => {
    // Per kind: wood has the one site table; ore and herb have none in this
    // build (static rows), and each static kind's authored rows still cover
    // exactly the site zones.
    expect(Object.keys(SITE_ZONES)).toEqual(['wood']);
    expect(SITE_KINDS).toEqual(['wood']);
    expect(STATIC_KINDS).toEqual(['ore', 'herb']);
    for (const type of STATIC_KINDS) {
      expect(
        [...new Set(STATIC_ROWS.filter((n) => n.type === type).map((n) => n.zoneId))].sort(),
        `${type} static rows cover the site zones`,
      ).toEqual([...SITE_ZONE_IDS].sort());
    }
    const zoneIds = ZONES.map((zn) => zn.id);
    for (const id of SITE_ZONE_IDS) expect(zoneIds, `${id} is not a zone`).toContain(id);
    // The Proving Shore tutorial has no sites on purpose (the site tables say so).
    expect(zoneIds.filter((id) => !SITE_ZONE_IDS.includes(id))).toEqual(['proving_shore']);
  });

  it('count floor: every site zone carries exactly eight sites of every site kind', () => {
    // A relocation must never be allowed to drain a zone of a kind (moving a
    // site across a band boundary would), and the count is the density the
    // world is tuned around. Exact, not a floor: the rows are generated from
    // the surveys, so a survey that placed seven sites reds here by name.
    // The literal pin stops the shared constants from drifting together.
    // Ore and herbs are static here and are counted by the authored-row arms
    // below.
    expect(SITES_PER_ZONE).toEqual({ wood: 8 });
    for (const zoneId of SITE_ZONE_IDS) {
      for (const type of SITE_KINDS) {
        const zones = SITE_ZONES[type] ?? {};
        const perZone = SITES_PER_ZONE[type] ?? 0;
        expect(Object.hasOwn(zones, zoneId), `${zoneId} has no ${type} mix`).toBe(true);
        const ofType = GATHER_NODES.filter((n) => n.zoneId === zoneId && n.type === type);
        expect(ofType.length, `${zoneId} offers ${ofType.length} ${type} site(s)`).toBe(perZone);
        // Ids are the zone's n-th site, numbered from 1.
        expect(ofType.map((n) => Number(n.id.slice(n.id.lastIndexOf('_') + 1)))).toEqual(
          Array.from({ length: perZone }, (_, i) => i + 1),
        );
      }
    }
    expect(SITE_ROWS.length).toBe(SITE_ZONE_IDS.length * 1 * 8);
    expect(GATHER_NODES.length).toBe(SITE_ROWS.length + STATIC_ROWS.length);
  });

  // The authored vein and herb rows, audited exactly as the base table audited
  // every static kind (see the static-kind arms that follow). TUNED: the
  // original strip, whose circuits phases 8 to 10 rebuilt against these floors.
  // BOTTOM: the three bottom-map zones the phase 20 density pass grew to the
  // strip's own density. The other expansion zones carry a two-per-kind starter
  // kit.
  const TUNED_ZONE_IDS = ['eastbrook_vale', 'mirefen_marsh', 'thornpeak_heights'] as const;
  const TUNED_ZONES = ZONES.filter((zn) => (TUNED_ZONE_IDS as readonly string[]).includes(zn.id));
  const BOTTOM_ZONE_IDS = ['willowfen', 'galecrest', 'farshore_isle'] as const;
  const BOTTOM_ZONES = ZONES.filter((zn) => (BOTTOM_ZONE_IDS as readonly string[]).includes(zn.id));
  const staticIn = (zoneId: string, type: GatherNodeType) =>
    STATIC_ROWS.filter((n) => n.zoneId === zoneId && n.type === type);

  it('the tuned-zone and bottom-zone static scopes name real zones, in order', () => {
    expect(TUNED_ZONES.map((zn) => zn.id)).toEqual([...TUNED_ZONE_IDS]);
    expect(BOTTOM_ZONES.map((zn) => zn.id)).toEqual([...BOTTOM_ZONE_IDS]);
  });

  it('count floor: every TUNED zone keeps six of each static kind, at least one tier 1', () => {
    // The base table's tuned-zone floor, scoped to the kinds that are still
    // static (ore and herb). A relocation must never drain a zone of a kind,
    // and the total is NOT enough on its own: Thornpeak carries six of each
    // but only two tier 1, so a total-only floor would pass a move that left a
    // starter tool with nothing to work.
    for (const zone of TUNED_ZONES) {
      for (const type of STATIC_KINDS) {
        const ofType = staticIn(zone.id, type);
        expect(
          ofType.length,
          `${zone.id} offers only ${ofType.length} ${type} node(s)`,
        ).toBeGreaterThanOrEqual(6);
        expect(
          ofType.filter((n) => n.tier === 1).length,
          `${zone.id} offers no tier-1 ${type} node, so a starter tool cannot work the zone`,
        ).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('the tuned static count floors are exercised by real content, not passing by slack', () => {
    let leanestTotal = Number.POSITIVE_INFINITY;
    let leanestTier1 = Number.POSITIVE_INFINITY;
    for (const zone of TUNED_ZONES) {
      for (const type of STATIC_KINDS) {
        const ofType = staticIn(zone.id, type);
        leanestTotal = Math.min(leanestTotal, ofType.length);
        leanestTier1 = Math.min(leanestTier1, ofType.filter((n) => n.tier === 1).length);
      }
    }
    // Every tuned zone carries exactly six veins and six patches, and Thornpeak
    // exactly two tier-1 of each (its additions went to tier 2 and tier 3,
    // because tier 3 is what carries a gatherer's last 25 points).
    expect(leanestTotal).toBe(6);
    expect(leanestTier1).toBe(2);
  });

  it('the added higher-tier static node of each kind is the one further from its hub', () => {
    // The rule the tier-ramp block in gather_nodes.ts states: of a type's two
    // additions in a later zone, the higher tier goes to the further one. The
    // static kinds only (ore and herb in this build): trees are sites, whose
    // grade is drawn per life from the zone mix rather than authored per row.
    let groupsChecked = 0;
    for (const zone of ZONES) {
      for (const type of STATIC_KINDS) {
        const added = staticIn(zone.id, type).filter((n) => /(_[456]|_t[23]b)$/.test(n.id));
        if (added.length < 2) continue;
        const byTier = [...added].sort((a, b) => a.tier - b.tier);
        const lowest = byTier[0];
        const highest = byTier[byTier.length - 1];
        if (lowest.tier === highest.tier) continue; // all one tier (Eastbrook)
        const hubDist = (n: (typeof added)[number]) =>
          Math.hypot(n.pos.x - zone.hub.x, n.pos.z - zone.hub.z);
        expect(
          hubDist(highest),
          `${highest.id} (tier ${highest.tier}) is ${hubDist(highest).toFixed(1)}yd from the ${zone.id} hub but ${lowest.id} (tier ${lowest.tier}) is ${hubDist(lowest).toFixed(1)}`,
        ).toBeGreaterThan(hubDist(lowest));
        groupsChecked += 1;
      }
    }
    // Non-vacuity: Mirefen and Thornpeak both ramp their veins and their herbs
    // (the discovery regex empties silently on an id rename).
    expect(groupsChecked).toBe(2 * STATIC_KINDS.length);
  });

  it('every tuned and bottom zone lands on one static harvest ceiling per kind', () => {
    // The base table held every zone's ceiling (nodes * 3600 / respawn) flat at
    // 270 an hour over all three kinds sharing one 240 second respawn. Per kind
    // now: a static kind (ore and herb) keeps that flat respawn, so each one's
    // share of the ceiling is six nodes at 240 seconds, 90 an hour, in every
    // tuned and bottom zone, 180 for the two together. A site kind's entry is
    // not a respawn at all but the once-per-life lock ceiling
    // (TREE_CHOP_LOCK_SEC), so it has no ceiling here.
    expect(STATIC_NODE_RESPAWN_SEC).toBe(240);
    for (const type of STATIC_KINDS) {
      expect(NODE_HARVEST_TABLE[type].respawnSeconds, `${type} respawn`).toBe(
        STATIC_NODE_RESPAWN_SEC,
      );
    }
    for (const type of SITE_KINDS) {
      expect(NODE_HARVEST_TABLE[type].respawnSeconds, `${type} lock ceiling`).not.toBe(
        STATIC_NODE_RESPAWN_SEC,
      );
    }
    for (const zone of [...TUNED_ZONES, ...BOTTOM_ZONES]) {
      let zoneCeiling = 0;
      for (const type of STATIC_KINDS) {
        const ceiling =
          (staticIn(zone.id, type).length * 3600) / NODE_HARVEST_TABLE[type].respawnSeconds;
        expect(ceiling, `${zone.id} ${type} harvest ceiling`).toBe(90);
        zoneCeiling += ceiling;
      }
      expect(zoneCeiling, `${zone.id} static harvest ceiling`).toBe(180);
    }
  });

  it('count floor: every bottom-map zone carries six of each static kind, all of them tier 1', () => {
    for (const zone of BOTTOM_ZONES) {
      for (const type of STATIC_KINDS) {
        const ofType = staticIn(zone.id, type);
        expect(
          ofType.length,
          `${zone.id} offers only ${ofType.length} ${type} node(s)`,
        ).toBeGreaterThanOrEqual(6);
        // Tier 1 across the WHOLE kit: re-tiering is the zone-4 pass's decision.
        for (const node of ofType) {
          expect(node.tier, `${node.id} outruns the bottom-zone tier-1 density pass`).toBe(1);
        }
      }
    }
  });

  it('the bottom-zone static count floor is exercised by real content, not passing by slack', () => {
    const leanest = Math.min(
      ...BOTTOM_ZONES.flatMap((zone) => STATIC_KINDS.map((type) => staticIn(zone.id, type).length)),
    );
    expect(leanest).toBe(6);
  });

  it('spatial coverage: the sites reach at least as much of every zone as its mob camps', () => {
    // The count floor above says a zone HAS eight tree sites; it cannot say
    // they are spread. Eight sites thickened into one clearing would satisfy
    // it while leaving most of the zone with nothing to gather.
    //
    // The metric is an AREA measure: the share of a zone's walkable-and-dry
    // ground within COVERAGE_RADIUS of any place a node may stand (every
    // surveyed tree spot, plus every static vein and herb row's `pos`). The bar
    // is the world's own answer to "how thickly is content laid out", the same
    // measure over the zone's mob camp centres, plus the old absolute floor the
    // bottom-map zones held. The static-node era sat BELOW the camp figure by
    // design (six nodes a type); eight tree sites of many spots each, with the
    // static vein and herb rows, sit above it in every zone, and that is the
    // relationship pinned now, derived per zone rather than a fresh number.
    //
    // If this arm ever reds, read the message before assuming a site moved: the
    // denominator is walkable-and-dry ground, so terrain, water or a collider
    // change moves the fraction too. The lattice is 4 yards (the old arm's was 2
    // over six zones); over fourteen zones the finer grid bought only wall time.
    //
    // The absolute floor is the base table's, per scope: 43 for the bottom-map
    // zones and 38 for the tuned strip (the two base coverage arms). The other
    // expansion zones had no coverage arm in the base table (a two-per-kind
    // starter kit), so they answer to the camp bar alone. In this build the
    // veins are static rows rather than eight vein sites, so two starter zones
    // (drakelands and evergarden, about 42 percent) clear their camps but not
    // the 43 the ore site stage could hold everywhere; the base scopes are the
    // stage-correct bar.
    const COVERAGE_RADIUS = 40;
    const TUNED_COVERAGE_FLOOR_PCT = 38;
    const BOTTOM_COVERAGE_FLOOR_PCT = 43;
    const floorFor = (zoneId: string): number => {
      if ((TUNED_ZONE_IDS as readonly string[]).includes(zoneId)) return TUNED_COVERAGE_FLOOR_PCT;
      if ((BOTTOM_ZONE_IDS as readonly string[]).includes(zoneId)) return BOTTOM_COVERAGE_FLOOR_PCT;
      return 0;
    };
    const LATTICE = 4;
    const reachPct = (
      cells: { x: number; z: number }[],
      centres: readonly { x: number; z: number }[],
    ): number => {
      let hit = 0;
      for (const c of cells) {
        if (centres.some((p) => Math.hypot(p.x - c.x, p.z - c.z) <= COVERAGE_RADIUS)) hit++;
      }
      return (hit / cells.length) * 100;
    };
    const thin: string[] = [];
    let campsCompared = 0;
    for (const zone of ZONES.filter((zn) => SITE_ZONE_IDS.includes(zn.id))) {
      // The zone's own authored rect, NOT zoneAt membership: beyond the strip
      // the southmost-band FALLBACK arm of zoneAt claims the open staging
      // ground out to the world rim, and that ground is not circuit territory.
      const cells: { x: number; z: number }[] = [];
      const rectX0 = zone.xMin ?? STRIP_MIN_X;
      const rectX1 = zone.xMax ?? STRIP_MAX_X;
      for (let x = rectX0; x <= rectX1; x += LATTICE) {
        for (let z = zone.zMin; z <= zone.zMax; z += LATTICE) {
          if (canStand(x, z) && isDryLand(x, z)) cells.push({ x, z });
        }
      }
      expect(cells.length, `${zone.id} has no walkable ground sampled`).toBeGreaterThan(0);
      const spots = PLACES.filter((s) => s.zoneId === zone.id);
      const camps = CAMPS.filter((c) => zoneAt(c.center.x, c.center.z).id === zone.id).map(
        (c) => c.center,
      );
      const sitePct = reachPct(cells, spots);
      const campPct = camps.length > 0 ? reachPct(cells, camps) : 0;
      if (camps.length > 0) campsCompared++;
      const floor = floorFor(zone.id);
      const bar = Math.max(floor, campPct);
      if (sitePct < bar) {
        thin.push(
          `${zone.id} keeps ${sitePct.toFixed(1)} percent of its walkable ground within ${COVERAGE_RADIUS}yd of a site spot, against its camps' ${campPct.toFixed(1)} and the ${floor} floor`,
        );
      }
    }
    expect(thin).toEqual([]);
    // The camp comparison is live in every zone, not skipped for want of camps.
    expect(campsCompared).toBe(SITE_ZONE_IDS.length);
  });

  // Placement margin (the R33 arm). A vein once shipped 2.2 yards from Grix
  // the Tunnelking's spawn centre; the first arm that closed it measured BASE
  // aggro against the node CENTRE, in the starting zone only. Both halves
  // undershot the real reach: aggro is level-scaled (src/sim/mob/locomotion.ts,
  // base + 1.5 yards per level the mob has over the player, floored at 4,
  // clamped at MAX_AGGRO_RADIUS), and a gatherer may legally stand
  // INTERACT_RANGE from the node centre, so it is the whole harvest disc that
  // has to clear the reach. Measured for the zone's own leveling player
  // (levelRange floor), the level the zone's content is authored for.
  //
  // The bound is the STANDING worst case: a mob rolled to its spawn ring's
  // edge, detecting at the scaled radius, against the disc's near edge. The
  // idle WANDER ring adds a transient tail deliberately NOT priced in (the
  // ordinary-world risk texture every camp-adjacent node accepts).
  //
  // Scope: NAMED mobs (camps whose mob is rare or boss flagged, plus the
  // WORLD_BOSSES registry). Ordinary and generic-elite camps are deliberate
  // gathering risk.
  //
  // The static era carried an allowlist of deliberate dangers (a herb beside
  // Mogger, the ironvein dig in the foreman's shadow, and so on). Per kind now:
  // every tree row is gone, because the wood survey keeps every SITE spot clear
  // of every named mob's whole clamped reach plus the harvest disc, so a hot
  // site spot is a survey regression, not a decision to record. The vein and
  // herb rows are still the authored static ones, so their deliberate dangers
  // stay allowlisted exactly as the base table recorded them.
  const scaledAggro = (base: number, mobLevel: number, playerLevel: number) =>
    Math.max(4, Math.min(MAX_AGGRO_RADIUS, base + (mobLevel - playerLevel) * 1.5));

  // The deliberate dangers, node:mob, sorted, all of them static vein and herb
  // rows (the base table's list less its wood entries).
  const DELIBERATE_DANGERS = [
    // Mogger's meadow: the patch sits beside the group-quest boss, sharing the
    // danger of a fight the zone already tells players to bring friends to.
    'herb_eastbrook_5:mogger',
    // Gorrak's band: the ringleader's aggro walks out to this patch; Gorrak is
    // himself a quest target, and no tutorial quest routes anyone here.
    'herb_eastbrook_6:gorrak',
    // The drowned bank: t2 ore beside the marsh's named lurker.
    'ore_mirefen_4:sloomtooth_the_drowned',
    // The cult side of the marsh: t2 ore inside Sister Nhalia's vigil.
    'ore_mirefen_t2b:sister_nhalia',
    // The ironvein dig is the foreman's own story: all three veins sit in his
    // shadow, flavour aimed at a player who can survive the level-17 zone.
    'ore_thornpeak_1:ironvein_foreman',
    'ore_thornpeak_2:ironvein_foreman',
    'ore_thornpeak_t2:ironvein_foreman',
    // Stormcrag, among the elementals: exactly on the world boss's scaled
    // reach (R33 names it deliberate).
    'ore_thornpeak_t3b:thunzharr_waking_peak',
  ];

  // Every place-versus-named-mob pairing with the margin rule's clearance:
  // distance minus spawn ring minus scaled reach minus the harvest disc.
  // Negative means the disc overlaps the reach (the pairing is "hot").
  function namedMobClearances(): { key: string; clearance: number; site: boolean }[] {
    const out: { key: string; clearance: number; site: boolean }[] = [];
    const namedCamps = CAMPS.filter((c) => MOBS[c.mobId]?.rare || MOBS[c.mobId]?.boss);
    for (const s of PLACES) {
      const playerLevel = zoneAt(s.x, s.z).levelRange[0];
      for (const camp of namedCamps) {
        const mob = MOBS[camp.mobId];
        const reach = camp.radius + scaledAggro(mob.aggroRadius, mob.maxLevel, playerLevel);
        const d = Math.hypot(s.x - camp.center.x, s.z - camp.center.z);
        out.push({ key: `${s.id}:${camp.mobId}`, clearance: d - reach - REACH, site: s.site });
      }
      for (const boss of WORLD_BOSSES) {
        const mob = MOBS[boss.templateId];
        if (!mob) continue;
        const reach = scaledAggro(mob.aggroRadius, mob.maxLevel, playerLevel);
        const d = Math.hypot(s.x - boss.pos.x, s.z - boss.pos.z);
        out.push({
          key: `${s.id}:${boss.templateId}`,
          clearance: d - reach - REACH,
          site: s.site,
        });
      }
    }
    return out;
  }

  it('no surveyed spot puts a gatherer inside a named mob reach; static rows only where pinned', () => {
    const namedCamps = CAMPS.filter(
      (camp) => MOBS[camp.mobId]?.rare === true || MOBS[camp.mobId]?.boss === true,
    );
    expect(namedCamps.length, 'no named camps found, so this arm proves nothing').toBeGreaterThan(
      0,
    );
    // Both halves of the scope are populated: rare camps and boss-flagged
    // camps (the quest bosses) each contribute, so neither filter arm can
    // silently go dead.
    expect(namedCamps.some((c) => MOBS[c.mobId]?.boss === true)).toBe(true);
    expect(namedCamps.some((c) => MOBS[c.mobId]?.rare === true)).toBe(true);
    expect(WORLD_BOSSES.length, 'no world bosses, so the boss half proves nothing').toBeGreaterThan(
      0,
    );
    const all = namedMobClearances();
    expect(all.length, 'no pairings measured, so this arm proves nothing').toBeGreaterThan(100);
    // Site spots (trees): none hot.
    const hotSites = all
      .filter((p) => p.site && p.clearance < 0)
      .map((p) => `${p.key} overlaps by ${(-p.clearance).toFixed(2)}yd`);
    expect(hotSites).toEqual([]);
    // Not passing by slack: the tightest site pairing sits on the margin itself
    // (the surveys cut at exactly the clamped reach plus the disc), so a spot
    // nudged a yard toward a named mob reds above.
    const tightest = all
      .filter((p) => p.site)
      .reduce((min, p) => Math.min(min, p.clearance), Number.POSITIVE_INFINITY);
    expect(tightest).toBeLessThan(1);
    // Static rows (veins and herbs): hot exactly where the deliberate dangers
    // say, and both static kinds are on the list.
    expect(new Set(DELIBERATE_DANGERS.map((e) => e.split('_')[0]))).toEqual(
      new Set(['herb', 'ore']),
    );
    const hotStatic = [
      ...new Set(all.filter((p) => !p.site && p.clearance < 0).map((p) => p.key)),
    ].sort();
    expect(hotStatic).toEqual(DELIBERATE_DANGERS);
    expect([...DELIBERATE_DANGERS].sort()).toEqual(DELIBERATE_DANGERS);
  });

  it('every allowlisted static danger stays at its RECORDED heat (the clearance floor)', () => {
    // The base table's clearance floor for the static vein and herb rows: a
    // deliberate danger is a recorded number, not an unbounded license.
    // Negative = yards of overlap; one yard of tolerance.
    const EXPECTED_CLEARANCE: Record<string, number> = {
      'herb_eastbrook_5:mogger': -0.98,
      'herb_eastbrook_6:gorrak': -4.53,
      'ore_mirefen_4:sloomtooth_the_drowned': -5.0,
      'ore_mirefen_t2b:sister_nhalia': -8.98,
      'ore_thornpeak_1:ironvein_foreman': -13.05,
      'ore_thornpeak_2:ironvein_foreman': -0.95,
      'ore_thornpeak_t2:ironvein_foreman': -23.67,
      'ore_thornpeak_t3b:thunzharr_waking_peak': -5.0,
    };
    expect(Object.keys(EXPECTED_CLEARANCE).sort()).toEqual(DELIBERATE_DANGERS);
    const worst = new Map<string, number>();
    for (const pairing of namedMobClearances()) {
      const prev = worst.get(pairing.key);
      if (prev === undefined || pairing.clearance < prev) worst.set(pairing.key, pairing.clearance);
    }
    for (const [key, expected] of Object.entries(EXPECTED_CLEARANCE)) {
      const actual = worst.get(key);
      expect(actual, `${key} was measured when allowlisted`).toBeDefined();
      expect(
        Math.abs((actual ?? 0) - expected),
        `${key} drifted from its recorded clearance (${expected} to ${actual?.toFixed(2)})`,
      ).toBeLessThanOrEqual(1);
    }
  });

  it('every allowlisted pair names a real static row and a real named mob', () => {
    const staticIds = new Set(STATIC_ROWS.map((n) => n.id));
    const namedIds = new Set([
      ...CAMPS.filter((c) => MOBS[c.mobId]?.rare === true || MOBS[c.mobId]?.boss === true).map(
        (c) => c.mobId,
      ),
      ...WORLD_BOSSES.map((b) => b.templateId),
    ]);
    for (const entry of DELIBERATE_DANGERS) {
      const [nodeId, mobId] = entry.split(':');
      expect(staticIds.has(nodeId), `${entry} names a node that is not a static row`).toBe(true);
      expect(namedIds.has(mobId), `${entry} names a mob that is not a named rare or boss`).toBe(
        true,
      );
    }
  });

  it('the margin arm mirrors the LIVE aggro formula (source pin on locomotion)', () => {
    // scaledAggro above re-implements production's level scaling because
    // locomotion exports no helper; this pin keeps the FORMULA mirror honest
    // (slope, floor, clamp). What it deliberately does not cover: the arm
    // feeds maxLevel where production reads the live mob.level, the
    // conservative worst case a margin rule wants. Comment-stripped and
    // whitespace-collapsed so neither prose nor a formatter wrap can satisfy
    // or dodge it.
    const source = readFileSync(path.resolve(process.cwd(), 'src/sim/mob/locomotion.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|\s)\/\/.*$/gm, '$1')
      .replace(/\s+/g, '')
      .replace(/,\)/g, ')');
    const formula =
      'Math.max(4,Math.min(MAX_AGGRO_RADIUS,template.aggroRadius+(mob.level-e.level)*1.5))';
    // EXACTLY twice: the boss branch and the general branch each carry a
    // copy, and a bare toContain would stay green while EITHER copy drifted
    // (the general branch has a live behavioral kill in
    // tests/mob_scan_counters.test.ts; the boss copy's slope has no
    // behavioral pin, so this count is what keeps it honest).
    expect(source.split(formula).length - 1).toBe(2);
  });

  it('counter-example: the old Grix-side vein spots fail the margin rule; every Eastbrook vein spot clears it', () => {
    const grix = CAMPS.find((c) => c.mobId === 'grix_the_tunnelking');
    expect(grix).toBeDefined();
    if (!grix) throw new Error('missing Grix camp');
    const mob = MOBS[grix.mobId];
    const reach = grix.radius + scaledAggro(mob.aggroRadius, mob.maxLevel, 1);
    const clearanceAt = (x: number, z: number) =>
      Math.hypot(x - grix.center.x, z - grix.center.z) - reach - REACH;
    // The shipped-then-moved static spots, carried through the 2026-08
    // headland translation (-60,-24) and then the phase 0b move to the
    // Mirefen road (+110,+230) so they keep their original offsets from Grix:
    // both inside the scaled reach.
    expect(clearanceAt(-49, 150)).toBeLessThan(0);
    expect(clearanceAt(-26, 127)).toBeLessThan(0);
    // Their replacements clear it with real margin (the base pin: the veins are
    // static rows in this build), and so does every Eastbrook vein row, even
    // for a level-1 miner.
    const five = STATIC_ROWS.find((n) => n.id === 'ore_eastbrook_5');
    const six = STATIC_ROWS.find((n) => n.id === 'ore_eastbrook_6');
    expect(five && clearanceAt(five.pos.x, five.pos.z)).toBeGreaterThan(0);
    expect(six && clearanceAt(six.pos.x, six.pos.z)).toBeGreaterThan(0);
    const veins = STATIC_PLACES.filter((s) => s.type === 'ore' && s.zoneId === 'eastbrook_vale');
    expect(veins.length).toBe(6);
    for (const s of veins) expect(clearanceAt(s.x, s.z), s.id).toBeGreaterThan(0);
  });

  it('road clearance: no site spot sits inside the 5 yard prop road band', () => {
    // generateDecorations refuses to anchor a world prop within 5 yards of a
    // road (world.ts, `roadDistance(x, z) < 5`). The static era could not adopt
    // that as an arm (the Copper Dig veins stood beside the mine road on
    // purpose, and verge placements in the expansion zones were pinned as a
    // recorded exemption set). The wood survey holds every tree spot 6 yards off
    // any road, so for trees the screen is a plain rule now. The static vein and
    // herb rows keep the base table's recorded exemption sets (the next arm).
    const onRoad = SITE_SPOTS.filter((s) => roadDistance(s.x, s.z) < 5).map(
      (s) => `${at(s)} is ${roadDistance(s.x, s.z).toFixed(2)}yd from a road`,
    );
    expect(onRoad).toEqual([]);
    // Not by slack: the tightest spot sits on the surveys' own 6 yard cut.
    const tightest = SITE_SPOTS.reduce(
      (min, s) => Math.min(min, roadDistance(s.x, s.z)),
      Number.POSITIVE_INFINITY,
    );
    expect(tightest).toBeLessThan(7);
  });

  it('the static road band holds exactly the recorded exemptions', () => {
    // The base table's two exemption pins (tuned strip and expansion zones),
    // narrowed to the kinds that are still static (ore and herb): their wood
    // members (wood_amberfall_2, wood_wraithwood_1) are site rows now and
    // answer to the plain rule above. A NEW in-band vein or herb must be a
    // human adding to these lists, not a drift the suite cannot see.
    const inBand = (tuned: boolean) =>
      STATIC_ROWS.filter(
        (n) =>
          (TUNED_ZONE_IDS as readonly string[]).includes(n.zoneId) === tuned &&
          roadDistance(n.pos.x, n.pos.z) < 5,
      )
        .map((n) => n.id)
        .sort();
    expect(inBand(true)).toEqual(['herb_thornpeak_2', 'ore_mirefen_2']);
    const EXPANSION_ROAD_EXEMPT = [
      'herb_amberfall_2',
      'herb_palmreach_1',
      'herb_palmreach_2',
      'herb_veiled_hollow_2',
      'herb_wraithwood_2',
      'ore_galecrest_1',
    ];
    expect(inBand(false)).toEqual(EXPANSION_ROAD_EXEMPT);
    // Severity floor, per exemption: each is a VERGE placement, not a roadway
    // one, so an exempt node drifting under a full yard from the centre line
    // reds here even while it stays on the list (ore_galecrest_1, at about
    // 1.17yd, is the tightest).
    for (const id of EXPANSION_ROAD_EXEMPT) {
      const node = STATIC_ROWS.find((n) => n.id === id);
      expect(node, `${id} names a live static row`).toBeDefined();
      if (!node) continue;
      expect(
        roadDistance(node.pos.x, node.pos.z),
        `${id} drifted from the verge into the roadway`,
      ).toBeGreaterThanOrEqual(1);
    }
  });

  it('every node level equals its zone authored level (the ceil-midpoint rule)', () => {
    // The one GatherNodeDef field no other arm pinned (the QA round): level
    // feeds the profession-XP green/gray curve (gatherActionXp in
    // src/sim/professions/profession_xp.ts, called from gathering.ts), and
    // the GatherNodeDef doc in
    // src/sim/types.ts states the authoring rule this arm enforces: every
    // node of every tier carries the ceil of its zone levelRange midpoint
    // (willowfen and galecrest 20, farshore_isle 5, the strip 4/10/17).
    // World-wide and cross-table (node records against zone records), so a
    // record drifting from its zone's number reds here by name.
    for (const node of GATHER_NODES) {
      const zone = ZONES.find((zn) => zn.id === node.zoneId);
      expect(zone, `${node.id} names a live zone`).toBeDefined();
      if (!zone) continue;
      const [lo, hi] = zone.levelRange;
      expect(node.level, `${node.id} level`).toBe(Math.ceil((lo + hi) / 2));
    }
  });

  it('render anchor: groundHeight and terrainHeight agree at every node', () => {
    // src/render/gather_nodes.ts seats each node prop at terrainHeight, while
    // every check above (and all movement) uses groundHeight, which adds the
    // dock plank and raised-walkway surfaces on top of the same baseline.
    // Where the two disagree the prop renders sunk into the platform a player is
    // standing on, so a node authored onto a dock or a walkway tier is a bug even
    // though it is dry, level, clear and reachable. Every place: each surveyed
    // site spot and each static vein and herb row.
    const raised = PLACES.filter(
      (s) =>
        Math.abs(groundHeight(s.x, s.z, WORLD_SEED) - terrainHeight(s.x, s.z, WORLD_SEED)) > 1e-9,
    ).map((s) => `${at(s)} is anchored on a raised walkable surface`);
    expect(raised).toEqual([]);
  });

  it('the Mirror Lake landmark stays reachable on foot without swimming', () => {
    // Moving the Eastbrook herbs onto the bank took them outside this landmark's
    // visit radius, so Wayfarer of the Vale no longer collects the mark while you
    // pick. That is only acceptable while the landmark itself can still be
    // visited dry, and nothing else asserts it: after the relocation no test and
    // no parity golden touches this POI at all, so a future lake-radius or
    // edit-layer change could flood the shore and quietly turn a deed step into a
    // swim. One standable, dry point inside the radius is all the deed needs.
    const poi = ZONES[0].pois.find((p) => p.id === 'mirror_lake');
    expect(poi, 'mirror_lake POI missing from eastbrook_vale').toBeDefined();
    if (!poi) return;
    const VISIT_RADIUS = POI_VISIT_RADIUS; // the live deeds constant, no copy to drift
    let best = Number.NEGATIVE_INFINITY;
    for (let dx = -VISIT_RADIUS; dx <= VISIT_RADIUS; dx += 0.5) {
      for (let dz = -VISIT_RADIUS; dz <= VISIT_RADIUS; dz += 0.5) {
        if (Math.hypot(dx, dz) > VISIT_RADIUS) continue;
        const x = poi.x + dx;
        const z = poi.z + dz;
        if (!canStand(x, z) || !isDryLand(x, z)) continue;
        const wl = waterAt(x, z);
        best = Math.max(
          best,
          wl === -Infinity ? Number.POSITIVE_INFINITY : groundHeight(x, z, WORLD_SEED) - wl,
        );
      }
    }
    expect(
      best,
      `no dry standable ground within ${VISIT_RADIUS}yd of the Mirror Lake landmark`,
    ).toBeGreaterThanOrEqual(WATER_MARGIN);
  });

  it('the anchor arm rejects a dock plank, where the two really differ', () => {
    const { x, z } = ON_A_DOCK_PLANK;
    const lift = groundHeight(x, z, WORLD_SEED) - terrainHeight(x, z, WORLD_SEED);
    expect(lift).toBeGreaterThan(0.2);
    expect(groundHeight(x, z, WORLD_SEED)).not.toBeCloseTo(terrainHeight(x, z, WORLD_SEED), 9);
  });
});
