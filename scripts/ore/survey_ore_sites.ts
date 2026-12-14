// Surveys the shipped world for ground an ore vein can surface on and writes the
// sites to src/sim/content/ore_site_spots.ts. The twin of
// scripts/wood/survey_wood_sites.ts, run after it: the veins keep clear of the tree
// sites. Rerun it after a terrain, collider or scatter change:
//   npx esbuild scripts/ore/survey_ore_sites.ts --bundle --platform=node \
//     --define:import.meta.env={} --format=cjs --outfile=<scratch>/ore.cjs && node <scratch>/ore.cjs [--write]
//
// A spot is kept when it is dry, gentle ground at the foot of a hill or mountain (the
// land climbs ORE_RELIEF_MIN within ORE_RELIEF_REACH, or turns to cliff), clear of
// every solid and every tree site, workable from a full ring of free standing points
// that can be walked to from the zone hub without swimming, and in plain sight from
// most bearings. A site is a 30 yard circle with enough such spots.
// Deterministic: the one Rng is seeded, grid order everywhere else.
import { writeFileSync } from 'node:fs';
import { generateDressing } from '../../src/render/foliage_dressing_spots';
import { SEALED_BORDERS } from '../../src/sim/border_edges';
import { isBlocked, lineOfSightClear } from '../../src/sim/colliders';
import { FARM_PATCHES } from '../../src/sim/content/farm_patches';
import { GATHER_TERRAIN_ANCHORS } from '../../src/sim/content/gather_nodes';
import {
  ORE_RELIEF_MIN,
  ORE_RELIEF_REACH,
  ORE_SITE_RADIUS,
  ORE_SITES_PER_ZONE,
  ORE_ZONES,
} from '../../src/sim/content/ore_sites';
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
// soft, so no collider knows about them, but one against a vein hides its face.
const brush = [false, true].flatMap((dense) => generateDressing(SEED, dense));

// The trees' ground, so a vein never surfaces inside a tree site.
const treeSpots = Object.values(WOOD_SITE_SPOTS).flatMap((sites) =>
  sites.flatMap((s) =>
    Array.from({ length: s.length / 2 }, (_, k) => ({ x: s[k * 2], z: s[k * 2 + 1] })),
  ),
);
const treeSites = Object.values(WOOD_SITE_SPOTS).flatMap((sites) =>
  sites.map((s) => ({ x: s[0], z: s[1] })),
);

/** At the foot of high ground: within the reach the land climbs ORE_RELIEF_MIN above
 *  this spot, or turns too steep to walk up. A lone rock in open meadow is not it. */
function hillFoot(x: number, z: number): boolean {
  const y = g(x, z);
  for (let r = 5; r <= ORE_RELIEF_REACH; r += 3)
    for (const p of ring(x, z, r, 16)) {
      if (g(p.x, p.z) - y >= ORE_RELIEF_MIN) return true;
      if (r <= 11 && terrainSteepness(p.x, p.z, SEED) > PLAYER_MAX_CLIMB_SLOPE * 1.2) return true;
    }
  return false;
}

function good(x: number, z: number, zone: (typeof ZONES)[number], reached: Set<string>): boolean {
  if (zoneContaining(x, z)?.id !== zone.id) return false;
  if (g(x, z) < sea + 1.5) return false;
  // Off the world rim, and off a sealed border's crest, where movement stops dead.
  if (x < WORLD_MIN_X + 40 || x > WORLD_MAX_X - 40) return false;
  if (z < WORLD_MIN_Z + 40 || z > WORLD_MAX_Z - 40) return false;
  if (SEALED_BORDERS.some((b) => x >= b.lo && x <= b.hi && Math.abs(z - b.at) < 50)) return false;
  if (Math.hypot(x - zone.hub.x, z - zone.hub.z) < zone.hub.radius + 12) return false;
  if (roadDistance(x, z) < 6) return false;
  if (terrainSteepness(x, z, SEED) > 0.6) return false;
  // Out from under the branches of the natural trees: a low pine hides a rock.
  if (nearestNaturalTree(SEED, x, z) < 6) return false;
  if (treeSpots.some((p) => Math.abs(p.x - x) < 12 && Math.hypot(p.x - x, p.z - z) < 12))
    return false;
  if (neighbours.some((p) => Math.hypot(p.x - x, p.z - z) < 8)) return false;
  if (named.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + MAX_AGGRO_RADIUS + INTERACT_RANGE))
    return false;
  if (!hillFoot(x, z)) return false;
  if (brush.some((b) => Math.abs(b.x - x) < 3 && Math.hypot(b.x - x, b.z - z) < 3)) return false;
  if (isBlocked(SEED, x, z, 1.8)) return false;
  // The whole working ring is dry, free and walkable to. The vein is a boulder about
  // two and a half yards across, so the ring stands off it further than a tree's.
  for (const p of ring(x, z, 2.6, 8)) {
    if (g(p.x, p.z) < sea + 0.5) return false;
    if (Math.abs(g(p.x, p.z) - g(x, z)) > 2) return false;
    if (isBlocked(SEED, p.x, p.z, PLAYER_BODY_RADIUS)) return false;
  }
  // A boulder sits badly on a ledge no wider than itself: its own footprint is gentle.
  for (const p of ring(x, z, 1.3, 8)) if (terrainSteepness(p.x, p.z, SEED) > 0.9) return false;
  const key = (p: { x: number; z: number }) =>
    `${Math.round(p.x / CELL)},${Math.round(p.z / CELL)}`;
  if (ring(x, z, 2.8, 12).filter((p) => reached.has(key(p))).length < 9) return false;
  // No sea inside the harvest reach (scripts/lib/site_spot_reach.ts).
  if (!reachIsWorkable('ore', SEED, x, z)) return false;
  // In plain sight from 12 yards on at least 9 of 12 bearings. The hill behind a vein
  // may hide it from above, the side nobody walks up from.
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
  if (!Object.hasOwn(ORE_ZONES, zone.id)) continue;
  const reached = flood(zone);
  const [x0, x1] = zoneXBounds(zone);
  const spots: { x: number; z: number }[] = [];
  for (let x = Math.ceil(x0 / STEP) * STEP; x < x1; x += STEP)
    for (let z = Math.ceil(zone.zMin / STEP) * STEP; z < zone.zMax; z += STEP)
      if (good(x, z, zone, reached)) spots.push({ x, z });
  const rng = new Rng(
    [...zone.id].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 0x0e7a) >>> 0,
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
    spots.filter((s) => Math.hypot(s.x - c.x, s.z - c.z) <= ORE_SITE_RADIUS);
  const apart = (c: { x: number; z: number }) =>
    taken.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= 60) &&
    treeSites.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= 30);
  const centers = shuffled(spots).filter((c) => inside(c).length >= MIN_SPOTS * 2 && apart(c));
  let sites: { x: number; z: number; spots: { x: number; z: number }[] }[] = [];
  for (const gap of SITE_GAPS) {
    for (let attempt = 0; attempt < 40 && sites.length < ORE_SITES_PER_ZONE; attempt++) {
      const picked: typeof sites = [];
      for (const c of attempt === 0 ? centers : shuffled(centers)) {
        if (picked.length === ORE_SITES_PER_ZONE) break;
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
    if (sites.length === ORE_SITES_PER_ZONE) break;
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
    'src/sim/content/ore_site_spots.ts',
    `// Written by scripts/ore/survey_ore_sites.ts; rerun it, never edit by hand.\n// Per zone, per site: x, z, x, z, ... of every spot a vein may surface on.\n// biome-ignore format: survey output\nexport const ORE_SITE_SPOTS: Readonly<Record<string, readonly (readonly number[])[]>> = {\n${rows}\n};\n`,
  );
}
