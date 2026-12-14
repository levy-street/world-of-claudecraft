// Surveys the shipped world for ground a herb can grow on and writes the sites to
// src/sim/content/herb_site_spots.ts. The twin of scripts/ore/survey_ore_sites.ts,
// run after it (and after the wood survey): herbs keep clear of tree and vein sites.
// Rerun it after a terrain, collider or scatter change:
//   npx esbuild scripts/herb/survey_herb_sites.ts --bundle --platform=node //     --define:import.meta.env={} --format=cjs --outfile=<scratch>/herb.cjs && node <scratch>/herb.cjs [--write]
//
// A spot is kept when it is dry, gentle, OPEN grassland: the terrain itself paints it
// as grass (its splat weight, read from the same chunk builder the renderer runs) and,
// in every zone whose grass is green, green rather than snow, sand or scorch. It is
// clear of every solid, every tree and vein site and the branches of natural trees,
// workable from a full ring of free standing points that can be walked to from the
// zone hub without swimming, and in plain sight from most bearings. A site is a 30
// yard circle with enough such spots.
// Deterministic: the one Rng is seeded, grid order everywhere else.
import { writeFileSync } from 'node:fs';
import { generateDressing } from '../../src/render/foliage_dressing_spots';
import { beginChunkGeometry, fillChunkVertexRow } from '../../src/render/terrain_chunk_build';
import { SEALED_BORDERS } from '../../src/sim/border_edges';
import { isBlocked, lineOfSightClear } from '../../src/sim/colliders';
import { FARM_PATCHES } from '../../src/sim/content/farm_patches';
import { GATHER_TERRAIN_ANCHORS } from '../../src/sim/content/gather_nodes';
import {
  HERB_SITE_RADIUS,
  HERB_SITES_PER_ZONE,
  HERB_ZONES,
} from '../../src/sim/content/herb_sites';
import { ORE_SITE_SPOTS } from '../../src/sim/content/ore_site_spots';
import { WOOD_SITE_SPOTS } from '../../src/sim/content/wood_site_spots';
import {
  CAMPS,
  MOBS,
  NPCS,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  ZONES,
  zoneContaining,
  zoneXBounds,
} from '../../src/sim/data';
import { MAX_AGGRO_RADIUS } from '../../src/sim/mob/aggro_ranges';
import { PLAYER_BODY_RADIUS, PLAYER_MAX_CLIMB_SLOPE } from '../../src/sim/pathfind';
import { groundSightClear, nearestNaturalTree } from '../../src/sim/professions/wood_natural_trees';
import { reachIsWorkable } from '../lib/site_spot_reach';
import { Rng } from '../../src/sim/rng';
import { INTERACT_RANGE } from '../../src/sim/types';
import {
  groundHeight,
  roadDistance,
  terrainSteepness,
  terrainSteepnessAt,
  waterLevel,
} from '../../src/sim/world';
import { WORLD_BOSSES } from '../../src/sim/world_boss';
import { WORLD_SEED } from '../../src/sim/world_seed';

const SEED = WORLD_SEED;
const sea = waterLevel();
const STEP = 3;
const MIN_SPOTS = 8;
const MAX_SPOTS = 24;
const SPOT_GAP = 4;
/** Sites of one zone start this far apart; smaller steps until eight fit. */
const SITE_GAPS = [85, 72, 60, 52, 45, 38];

const g = (x: number, z: number) => groundHeight(x, z, SEED);
const ring = (x: number, z: number, r: number, n: number) =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
  });

/** Ground reachable on foot from the zone hub (wading is fine, swimming is not). */
const CELL = 2;
function flood(zone: (typeof ZONES)[number]): Set<string> {
  const [x0, x1] = zoneXBounds(zone);
  const M = 60;
  const passable = (x: number, z: number) =>
    g(x, z) > sea - 0.9 && !isBlocked(SEED, x, z, PLAYER_BODY_RADIUS);
  const seen = new Set<string>();
  const queue: [number, number][] = [];
  const hub = zone.hub;
  // The hub center itself may hold a building: start from all free plaza cells.
  for (let dx = -20; dx <= 20; dx += CELL)
    for (let dz = -20; dz <= 20; dz += CELL) {
      const i = Math.round((hub.x + dx) / CELL);
      const j = Math.round((hub.z + dz) / CELL);
      if (queue.length || !passable(i * CELL, j * CELL)) continue;
      const open = ring(i * CELL, j * CELL, 4, 8).filter((p) => passable(p.x, p.z)).length;
      if (open < 8) continue;
      seen.add(`${i},${j}`);
      queue.push([i, j]);
    }
  for (let head = 0; head < queue.length; head++) {
    const [i, j] = queue[head];
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = (i + a) * CELL;
      const z = (j + b) * CELL;
      if (x < x0 - M || x > x1 + M || z < zone.zMin - M || z > zone.zMax + M) continue;
      const key = `${i + a},${j + b}`;
      if (seen.has(key) || !passable(x, z)) continue;
      const rise = g(x, z) - g(i * CELL, j * CELL);
      if (rise > CELL * PLAYER_MAX_CLIMB_SLOPE) continue;
      if (rise > 0 && terrainSteepnessAt(x, z, SEED) > PLAYER_MAX_CLIMB_SLOPE) continue;
      seen.add(key);
      queue.push([i + a, j + b]);
    }
  }
  return seen;
}

const named = [
  ...CAMPS.filter((c) => MOBS[c.mobId]?.rare || MOBS[c.mobId]?.boss).map((c) => ({
    ...c.center,
    r: c.radius,
  })),
  ...WORLD_BOSSES.map((b) => ({ ...b.pos, r: 0 })),
];
const neighbours = [
  ...GATHER_TERRAIN_ANCHORS.filter((n) => n.type === 'herb').map((n) => n.pos),
  ...FARM_PATCHES.flatMap((p) => p.beds),
  ...Object.values(NPCS).map((n) => n.pos),
];

// Every bush, fern and mushroom the client draws, on both foliage densities. They are
// soft, so no collider knows about them, but one on top of a herb hides it.
const brush = [false, true].flatMap((dense) => generateDressing(SEED, dense));

const spotsOf = (table: Readonly<Record<string, readonly (readonly number[])[]>>) =>
  Object.values(table).flatMap((sites) =>
    sites.flatMap((s) =>
      Array.from({ length: s.length / 2 }, (_, k) => ({ x: s[k * 2], z: s[k * 2 + 1] })),
    ),
  );
const centersOf = (table: Readonly<Record<string, readonly (readonly number[])[]>>) =>
  Object.values(table).flatMap((sites) => sites.map((s) => ({ x: s[0], z: s[1] })));
// The trees' and veins' ground, so a herb never grows inside their sites.
const otherSpots = [...spotsOf(WOOD_SITE_SPOTS), ...spotsOf(ORE_SITE_SPOTS)];
const otherSites = [...centersOf(WOOD_SITE_SPOTS), ...centersOf(ORE_SITE_SPOTS)];

/** The ground the terrain paints, per 3 yard vertex: its grass splat weight and
 *  whether that grass is green. Read from the renderer's own chunk builder, so the
 *  survey and the screen agree on where the meadow is. */
const CHUNK = 48;
interface Ground {
  grass: number;
  green: boolean;
}
function paintedGround(zone: (typeof ZONES)[number]): Map<string, Ground> {
  const frozen = zone.biome === 'frost';
  const [x0, x1] = zoneXBounds(zone);
  const out = new Map<string, Ground>();
  for (let cx = Math.floor(x0 / CHUNK) * CHUNK; cx < x1; cx += CHUNK)
    for (let cz = Math.floor(zone.zMin / CHUNK) * CHUNK; cz < zone.zMax; cz += CHUNK) {
      const st = beginChunkGeometry(cx, cz, CHUNK, STEP, SEED, true, 0, false);
      for (let gj = 0; gj < st.gh; gj++) fillChunkVertexRow(st, gj);
      for (let gj = 1; gj < st.gh - 1; gj++)
        for (let gi = 1; gi < st.gw - 1; gi++) {
          const v = gj * st.gw + gi;
          const x = Math.round(st.positions[v * 3]);
          const z = Math.round(st.positions[v * 3 + 2]);
          const [r, g, b] = [st.colors[v * 3], st.colors[v * 3 + 1], st.colors[v * 3 + 2]];
          const green = g > r * 1.08 && g > b * 1.15;
          out.set(`${x},${z}`, {
            grass: st.splats?.[v * 4] ?? 0,
            // In a snowbound zone, bare thawed tundra counts as well as green turf:
            // anything darker than the snowfield.
            green: green || (frozen && Math.max(r, g, b) < SNOW_BRIGHTNESS),
          });
        }
    }
  return out;
}
/** Frostveil is snow nearly to its southern border; its herbs grow on the thawed,
 *  snow-free ground between the drifts, never on the snowfield itself. */
const SNOW_BRIGHTNESS = 0.75;
/** Where Frostveil's thawed ground runs out, herbs grow this close to a pine. */
const FOREST_EDGE = 10;
/** A zone whose own grass is green (most of them) grows herbs only on green ground,
 *  never on snow, sand or scorch. Amberfall's gold and Nightbloom's violet meadows
 *  are their grass, so there the grass layer itself is the meadow. */
const GREEN_ZONE_MIN = 300;
/** Plains, not slopes: gentler than a vein's hill foot. */
const PLAINS_STEEPNESS = 0.35;

/** Zones whose herbs reach further than their lushest ground. The Drakelands turn from
 *  green forest (south, round Wyrmwatch) through a drying grass fringe into open dune
 *  sand and then the volcanic belt (scorch from about z 2260). Its herbs may grow out
 *  on the dunes (any ground, green or not, `grass` 0) but never north of `maxZ`, a
 *  hundred yards short of the scorch, and at least `north` of its sites stand north of
 *  `northZ`, out on the sand, so they are not all crowded round the hub. */
const ZONE_REACH: Readonly<
  Record<string, { grass: number; green: boolean; north: number; northZ: number; maxZ: number }>
> = {
  drakelands: { grass: 0, green: false, north: 4, northZ: 2040, maxZ: 2160 },
};

function grassy(
  ground: Map<string, Ground>,
  greenZone: boolean,
  x: number,
  z: number,
  minGrass = 0.8,
): boolean {
  // The herb and the ground a step round it are all meadow.
  for (const [dx, dz] of [
    [0, 0],
    [STEP, 0],
    [-STEP, 0],
    [0, STEP],
    [0, -STEP],
  ]) {
    const at = ground.get(`${x + dx},${z + dz}`);
    if (!at || at.grass < minGrass || (greenZone && !at.green)) return false;
  }
  return true;
}

function good(
  x: number,
  z: number,
  zone: (typeof ZONES)[number],
  reached: Set<string>,
  meadow: (x: number, z: number) => boolean,
): boolean {
  if (zoneContaining(x, z)?.id !== zone.id) return false;
  if (g(x, z) < sea + 1.5) return false;
  // Off the world rim, and off a sealed border's crest, where movement stops dead.
  if (x < WORLD_MIN_X + 40 || x > WORLD_MAX_X - 40) return false;
  if (z < WORLD_MIN_Z + 40 || z > WORLD_MAX_Z - 40) return false;
  if (SEALED_BORDERS.some((b) => x >= b.lo && x <= b.hi && Math.abs(z - b.at) < 50)) return false;
  if (Math.hypot(x - zone.hub.x, z - zone.hub.z) < zone.hub.radius + 12) return false;
  if (roadDistance(x, z) < 6) return false;
  // Frostveil's thawed ground lies along its pine woods and gentle rises, so there a
  // herb may stand at a forest edge and on a little more slope.
  const frozen = zone.biome === 'frost';
  if (terrainSteepness(x, z, SEED) > (frozen ? 0.5 : PLAINS_STEEPNESS)) return false;
  if (!meadow(x, z)) return false;
  // Open ground, out from under the branches of the natural trees.
  if (nearestNaturalTree(SEED, x, z) < (frozen ? 3.5 : 6)) return false;
  if (otherSpots.some((p) => Math.abs(p.x - x) < 12 && Math.hypot(p.x - x, p.z - z) < 12))
    return false;
  if (neighbours.some((p) => Math.hypot(p.x - x, p.z - z) < 8)) return false;
  if (named.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + MAX_AGGRO_RADIUS + INTERACT_RANGE))
    return false;
  if (brush.some((b) => Math.abs(b.x - x) < 2.5 && Math.hypot(b.x - x, b.z - z) < 2.5))
    return false;
  if (isBlocked(SEED, x, z, 1.2)) return false;
  // The whole working ring is dry, level, free and walkable to: the gatherer kneels
  // at the herb, so it stands off it about a body and a half.
  for (const p of ring(x, z, 1.8, 8)) {
    if (g(p.x, p.z) < sea + 0.5) return false;
    if (Math.abs(g(p.x, p.z) - g(x, z)) > 1) return false;
    if (isBlocked(SEED, p.x, p.z, PLAYER_BODY_RADIUS)) return false;
  }
  const key = (p: { x: number; z: number }) =>
    `${Math.round(p.x / CELL)},${Math.round(p.z / CELL)}`;
  if (ring(x, z, 2.4, 12).filter((p) => reached.has(key(p))).length < 10) return false;
  // No sea inside the harvest reach, and no cliff (scripts/lib/site_spot_reach.ts).
  if (!reachIsWorkable('herb', SEED, x, z)) return false;
  // In plain sight from 12 yards on at least 9 of 12 bearings: a herb is low, so the
  // ground between must not hide it either.
  return (
    ring(x, z, 12, 12).filter(
      (p) => lineOfSightClear(SEED, p, { x, z }) && groundSightClear(SEED, p, { x, z }),
    ).length >= 9
  );
}

const out: Record<string, number[][]> = {};
/** Sites of every zone already surveyed: neighbours across a border stay apart too. */
const taken: { x: number; z: number }[] = [];
for (const zone of ZONES) {
  if (!Object.hasOwn(HERB_ZONES, zone.id)) continue;
  const reached = flood(zone);
  const ground = paintedGround(zone);
  let greens = 0;
  for (const at of ground.values()) if (at.grass >= 0.8 && at.green) greens++;
  const greenZone = greens >= GREEN_ZONE_MIN;
  const reach = ZONE_REACH[zone.id];
  const meadow = (x: number, z: number) =>
    reach
      ? z <= reach.maxZ && grassy(ground, greenZone && reach.green, x, z, reach.grass)
      : grassy(ground, greenZone, x, z);
  const [x0, x1] = zoneXBounds(zone);
  const spots: { x: number; z: number }[] = [];
  for (let x = Math.ceil(x0 / STEP) * STEP; x < x1; x += STEP)
    for (let z = Math.ceil(zone.zMin / STEP) * STEP; z < zone.zMax; z += STEP)
      if (good(x, z, zone, reached, meadow)) spots.push({ x, z });
  const rng = new Rng(
    [...zone.id].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 0x4e2b) >>> 0,
  );
  const shuffled = <T>(list: readonly T[]): T[] => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const inside = (c: { x: number; z: number }) =>
    spots.filter((s) => Math.hypot(s.x - c.x, s.z - c.z) <= HERB_SITE_RADIUS);
  // A tight zone (a small island, a snowbound realm) gets a second, closer pass:
  // herbs may then grow nearer the tree and vein sites and the next zone's herbs.
  const PASSES = [
    { taken: 60, other: 30, room: MIN_SPOTS * 2 },
    { taken: 45, other: 22, room: Math.round(MIN_SPOTS * 1.5) },
  ];
  let sites: { x: number; z: number; spots: { x: number; z: number }[] }[] = [];
  for (const pass of PASSES) {
    const apart = (c: { x: number; z: number }) =>
      taken.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= pass.taken) &&
      otherSites.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= pass.other);
    const centers = shuffled(spots).filter((c) => inside(c).length >= pass.room && apart(c));
    for (const gap of SITE_GAPS) {
      for (let attempt = 0; attempt < 40 && sites.length < HERB_SITES_PER_ZONE; attempt++) {
        const picked: typeof sites = [];
        for (const c of attempt === 0 ? centers : shuffled(centers)) {
          if (picked.length === HERB_SITES_PER_ZONE) break;
          if (picked.some((s) => Math.hypot(s.x - c.x, s.z - c.z) < gap)) continue;
          const kept: { x: number; z: number }[] = [];
          for (const s of shuffled(inside(c))) {
            if (kept.length === MAX_SPOTS) break;
            if (kept.every((k) => Math.hypot(k.x - s.x, k.z - s.z) >= SPOT_GAP)) kept.push(s);
          }
          if (kept.length >= MIN_SPOTS) picked.push({ ...c, spots: kept });
        }
        if (picked.length > sites.length) sites = picked;
      }
      if (sites.length === HERB_SITES_PER_ZONE) break;
    }
    if (sites.length === HERB_SITES_PER_ZONE) break;
  }
  // Frostveil has too little snow-free ground for every site. The rest grow in the
  // lee of its pine woods: snow-covered meadow within FOREST_EDGE yards of a pine,
  // never the open snowfield, and only after the thawed ground has been used.
  if (sites.length < HERB_SITES_PER_ZONE && zone.biome === 'frost') {
    const edge = (x: number, z: number) =>
      grassy(ground, false, x, z) && nearestNaturalTree(SEED, x, z) <= FOREST_EDGE;
    const lee: { x: number; z: number }[] = [];
    for (let x = Math.ceil(x0 / STEP) * STEP; x < x1; x += STEP)
      for (let z = Math.ceil(zone.zMin / STEP) * STEP; z < zone.zMax; z += STEP)
        if (good(x, z, zone, reached, edge)) lee.push({ x, z });
    const inLee = (c: { x: number; z: number }) =>
      lee.filter((s) => Math.hypot(s.x - c.x, s.z - c.z) <= HERB_SITE_RADIUS);
    const pass = PASSES[PASSES.length - 1];
    const apart = (c: { x: number; z: number }) =>
      taken.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= pass.taken) &&
      otherSites.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= pass.other);
    const centers = shuffled(lee).filter((c) => inLee(c).length >= pass.room && apart(c));
    for (const gap of SITE_GAPS) {
      for (const c of centers) {
        if (sites.length === HERB_SITES_PER_ZONE) break;
        if (sites.some((s) => Math.hypot(s.x - c.x, s.z - c.z) < gap)) continue;
        const kept: { x: number; z: number }[] = [];
        for (const s of shuffled(inLee(c))) {
          if (kept.length === MAX_SPOTS) break;
          if (kept.every((k) => Math.hypot(k.x - s.x, k.z - s.z) >= SPOT_GAP)) kept.push(s);
        }
        if (kept.length >= MIN_SPOTS) sites.push({ ...c, spots: kept });
      }
      if (sites.length === HERB_SITES_PER_ZONE) break;
    }
    console.log(zone.id, 'forest-edge spots', lee.length);
  }
  // A zone that must reach north: its northern sites are chosen first, then the rest
  // fill in round them. Kept only when it still places as many sites as before.
  if (reach) {
    const pass = PASSES[0];
    const apart = (c: { x: number; z: number }) =>
      taken.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= pass.taken) &&
      otherSites.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= pass.other);
    const pool = shuffled(spots).filter((c) => inside(c).length >= pass.room && apart(c));
    const chosen: typeof sites = [];
    const fill = (from: { x: number; z: number }[], want: number) => {
      for (const gap of SITE_GAPS) {
        for (const c of from) {
          if (chosen.length >= want) return;
          if (chosen.some((s) => Math.hypot(s.x - c.x, s.z - c.z) < gap)) continue;
          const kept: { x: number; z: number }[] = [];
          for (const s of shuffled(inside(c))) {
            if (kept.length === MAX_SPOTS) break;
            if (kept.every((k) => Math.hypot(k.x - s.x, k.z - s.z) >= SPOT_GAP)) kept.push(s);
          }
          if (kept.length >= MIN_SPOTS) chosen.push({ ...c, spots: kept });
        }
      }
    };
    fill(
      pool.filter((c) => c.z >= reach.northZ),
      reach.north,
    );
    fill(pool, HERB_SITES_PER_ZONE);
    const northern = chosen.filter((c) => c.z >= reach.northZ).length;
    console.log(zone.id, 'northern sites', northern, 'of', chosen.length);
    if (chosen.length >= sites.length) sites = chosen;
  }
  taken.push(...sites);
  sites.sort((a, b) => a.z - b.z || a.x - b.x);
  out[zone.id] = sites.map((s) => s.spots.flatMap((p) => [p.x, p.z]));
  console.log(
    zone.id,
    'valid spots',
    spots.length,
    'reached',
    reached.size,
    'green',
    greenZone,
    'sites',
    sites.length,
    'spots per site',
    sites.map((s) => s.spots.length).join(','),
    'hub distance',
    sites.map((s) => Math.round(Math.hypot(s.x - zone.hub.x, s.z - zone.hub.z))).join(','),
  );
}

if (process.argv.includes('--write')) {
  const rows = Object.entries(out)
    .map(
      ([id, sites]) => `  ${id}: [\n${sites.map((s) => `    [${s.join(', ')}],`).join('\n')}\n  ],`,
    )
    .join('\n');
  writeFileSync(
    'src/sim/content/herb_site_spots.ts',
    `// Written by scripts/herb/survey_herb_sites.ts; rerun it, never edit by hand.\n// Per zone, per site: x, z, x, z, ... of every spot a herb may grow on.\n// biome-ignore format: survey output\nexport const HERB_SITE_SPOTS: Readonly<Record<string, readonly (readonly number[])[]>> = {\n${rows}\n};\n`,
  );
}
