// Surveys the shipped world for ALL the water a school of fish can live in and
// writes it to src/sim/content/fishing_school_water.ts. Rerun it after a terrain or
// lake change:
//   npx esbuild scripts/fishing/survey_school_sites.ts --bundle --platform=node \
//     --format=cjs --outfile=<scratch>/survey.cjs && node <scratch>/survey.cjs [--write]
//
// A cell is kept when a school centered ANYWHERE in it lies over deep water, a player
// can stand within casting reach of it, and some spot the real cast lands from can be
// reached from a zone hub on foot: wading is fine, swimming is not. Deterministic: no
// randomness, grid order only.
import { writeFileSync } from 'node:fs';
import { resolvePosition } from '../../src/sim/colliders';
import { FISHING_WATER_CELL } from '../../src/sim/content/fishing_schools';
import { TRANSPORT_ROUTES } from '../../src/sim/content/transport_ships';
import { STRIP_MAX_X, STRIP_MIN_X, ZONES } from '../../src/sim/data';
import { PLAYER_SWIM_DEPTH } from '../../src/sim/pathfind';
import { firstSchoolSampleAhead } from '../../src/sim/professions/fishing';
import { groundHeight, inHollowOpenSea, waterLevel, waterLevelAt } from '../../src/sim/world';

const SEED = Number(process.env.WOC_SEED ?? 20061);
const STEP = FISHING_WATER_CELL;
const HALF = STEP / 2;
// The little Glimmermere pond is the one water the design rules out.
const EXCLUDED_ZONES = new Set(['thornpeak_heights']);
const STAND_MIN = 5;
const STAND_MAX = 13;
const level = waterLevel();
const g = (x: number, z: number) => groundHeight(x, z, SEED);
const deep = (x: number, z: number) =>
  g(x, z) < level - PLAYER_SWIM_DEPTH - 0.4 && waterLevelAt(x, z, SEED) === level;

// Flood fill from every hub over a coarse grid. Swimming counts as travel, a
// rise steeper than a climbable bank does not.
const CELL = 3;
const X0 = -620;
const X1 = 620;
const Z0 = -260;
const Z1 = 2420;
const W = Math.ceil((X1 - X0) / CELL);
const H = Math.ceil((Z1 - Z0) / CELL);
const heights = new Float32Array(W * H);
for (let j = 0; j < H; j++)
  for (let i = 0; i < W; i++) heights[j * W + i] = Math.max(level, g(X0 + i * CELL, Z0 + j * CELL));
const reached = new Uint8Array(W * H);
const queue: number[] = [];
for (const zone of ZONES) {
  const i = Math.round((zone.hub.x - X0) / CELL);
  const j = Math.round((zone.hub.z - Z0) / CELL);
  if (i < 0 || j < 0 || i >= W || j >= H) continue;
  reached[j * W + i] = 1;
  queue.push(j * W + i);
}
while (queue.length) {
  const at = queue.pop() as number;
  const i = at % W;
  const j = (at - i) / W;
  for (const [di, dj] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const a = i + di;
    const b = j + dj;
    if (a < 0 || b < 0 || a >= W || b >= H) continue;
    const to = b * W + a;
    // Nobody swims through the fatigue band to reach a fishing spot.
    if (heights[to] <= level && inHollowOpenSea(X0 + a * CELL, Z0 + b * CELL)) continue;
    if (reached[to] || heights[to] - heights[at] > CELL * 1.0) continue;
    reached[to] = 1;
    queue.push(to);
  }
}

// The same fill on foot alone: water over swimming depth stops it.
const onFoot = new Uint8Array(W * H);
for (const zone of ZONES) {
  const i = Math.round((zone.hub.x - X0) / CELL);
  const j = Math.round((zone.hub.z - Z0) / CELL);
  if (i < 0 || j < 0 || i >= W || j >= H) continue;
  onFoot[j * W + i] = 1;
  queue.push(j * W + i);
}
while (queue.length) {
  const at = queue.pop() as number;
  const i = at % W;
  const j = (at - i) / W;
  const from = g(X0 + i * CELL, Z0 + j * CELL);
  for (const [di, dj] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const a = i + di;
    const b = j + dj;
    if (a < 0 || b < 0 || a >= W || b >= H || onFoot[b * W + a]) continue;
    const h = g(X0 + a * CELL, Z0 + b * CELL);
    if (h < level - PLAYER_SWIM_DEPTH || h - from > CELL) continue;
    onFoot[b * W + a] = 1;
    queue.push(b * W + a);
  }
}

// The longest line plus the school's own radius.
const CAST_MAX = 28;
/** Some ground reached on foot that the real cast lands in this school from. */
function castOnFoot(x: number, z: number): boolean {
  for (let d = 4; d <= CAST_MAX; d++) {
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      const sx = x + Math.sin(a) * d;
      const sz = z + Math.cos(a) * d;
      const h = g(sx, sz);
      if (h < level - PLAYER_SWIM_DEPTH + 0.1 || h > level + 4) continue;
      if (h <= level + 0.6 && inHollowOpenSea(sx, sz)) continue;
      const i = Math.round((sx - X0) / CELL);
      const j = Math.round((sz - Z0) / CELL);
      if (i < 0 || j < 0 || i >= W || j >= H || !onFoot[j * W + i]) continue;
      const steep = [g(sx + 1, sz), g(sx - 1, sz), g(sx, sz + 1), g(sx, sz - 1)].some(
        (n) => Math.abs(n - h) > 0.85,
      );
      if (steep) continue;
      const free = resolvePosition(SEED, sx, sz, 0.5);
      if (Math.hypot(free.x - sx, free.z - sz) > 0.05) continue;
      if (firstSchoolSampleAhead([{ x, z }], sx, sz, Math.atan2(x - sx, z - sz), SEED)) return true;
    }
  }
  return false;
}
/** Wherever in the cell the school is centered. */
const cellOnFoot = (x: number, z: number): boolean =>
  castOnFoot(x, z) &&
  [-HALF, HALF].every((ox) => [-HALF, HALF].every((oz) => castOnFoot(x + ox, z + oz)));

// Clear of the ferries: a school never surfaces under a hull or a berth.
const LANE_CLEARANCE = 26;
const lanePoints = TRANSPORT_ROUTES.flatMap((r) => [
  ...r.berths,
  ...r.lanes.flatMap((lane) =>
    lane.slice(1).flatMap((b, i) => {
      const a = lane[i];
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 6);
      return Array.from({ length: n }, (_, k) => ({
        x: a.x + ((b.x - a.x) * k) / n,
        z: a.z + ((b.z - a.z) * k) / n,
      }));
    }),
  ),
]);
const inLane = (x: number, z: number) =>
  lanePoints.some((p) => Math.hypot(p.x - x, p.z - z) < LANE_CLEARANCE);

function hasStand(x: number, z: number): boolean {
  for (let d = STAND_MIN; d <= STAND_MAX; d += 1) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const sx = x + Math.sin(a) * d;
      const sz = z + Math.cos(a) * d;
      const h = g(sx, sz);
      if (h < level - 0.3 || h > level + 4) continue;
      if (h <= level + 0.6 && inHollowOpenSea(sx, sz)) continue; // swim fatigue (fatigue.ts)
      let flat = true;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (Math.abs(g(sx + dx, sz + dz) - h) > 0.85) flat = false;
      if (!flat) continue;
      const free = resolvePosition(SEED, sx, sz, 0.5);
      if (Math.hypot(free.x - sx, free.z - sz) > 0.05) continue;
      const i = Math.round((sx - X0) / CELL);
      const j = Math.round((sz - Z0) / CELL);
      if (i < 0 || j < 0 || i >= W || j >= H || !reached[j * W + i]) continue;
      return true;
    }
  }
  return false;
}

/** Deep under the whole school, wherever in the cell it is centered. */
function cellIsDeep(x: number, z: number): boolean {
  for (const ox of [-HALF, 0, HALF])
    for (const oz of [-HALF, 0, HALF]) {
      if (!deep(x + ox, z + oz)) return false;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (!deep(x + ox + Math.sin(a) * 2.5, z + oz + Math.cos(a) * 2.5)) return false;
      }
    }
  return true;
}

const rows: string[] = [];
let total = 0;
for (const zone of ZONES) {
  if (EXCLUDED_ZONES.has(zone.id)) continue;
  const xMin = zone.xMin ?? STRIP_MIN_X;
  const xMax = zone.xMax ?? STRIP_MAX_X;
  const runs: Record<'lake' | 'coast', string[]> = { lake: [], coast: [] };
  const counts = { lake: 0, coast: 0 };
  for (let i = Math.ceil((xMin + 8) / STEP); i * STEP < xMax - 8; i++) {
    let open: { kind: 'lake' | 'coast'; j: number; n: number } | null = null;
    const close = () => {
      if (open) runs[open.kind].push([i, open.j, open.n].join(' '));
      open = null;
    };
    for (let j = Math.ceil((zone.zMin + 8) / STEP); j * STEP < zone.zMax - 8; j++) {
      const x = i * STEP;
      const z = j * STEP;
      const free = resolvePosition(SEED, x, z, 2.5 + HALF * Math.SQRT2);
      const ok =
        Math.hypot(free.x - x, free.z - z) <= 0.05 &&
        cellIsDeep(x, z) &&
        !inLane(x, z) &&
        hasStand(x, z) &&
        cellOnFoot(x, z);
      if (!ok) {
        close();
        continue;
      }
      const kind = zone.lakes.some((l) => Math.hypot(x - l.x, z - l.z) < l.radius * 1.6)
        ? 'lake'
        : 'coast';
      if (open && (open as { kind: string }).kind !== kind) close();
      open ??= { kind, j, n: 0 };
      open.n++;
      counts[kind]++;
      total++;
    }
    close();
  }
  console.error(zone.id.padEnd(20), 'lake', counts.lake, 'coast', counts.coast);
  rows.push(
    `  ${zone.id}: {\n    lake: '${runs.lake.join(',')}',\n    coast: '${runs.coast.join(',')}',\n  },`,
  );
}
console.error('total cells', total);
if (process.argv.includes('--write')) {
  writeFileSync(
    'src/sim/content/fishing_school_water.ts',
    `// All the water a school of fish can appear in, as runs of surveyed grid cells:
// 'i j n' is the n cells from (i, j) up along z, each FISHING_WATER_CELL wide. A
// school may be centered anywhere inside a cell: the water is deep under all of it,
// and ground a player can walk or wade to is inside casting reach. Thornpeak Heights is
// deliberately absent. Regenerate with scripts/fishing/survey_school_sites.ts after
// a terrain change; tests/fishing_schools.test.ts re-checks it on the live terrain.

export interface FishingZoneWater {
  lake: string;
  coast: string;
}

export const FISHING_SCHOOL_WATER: Readonly<Record<string, FishingZoneWater>> = {
${rows.join('\n')}
};
`,
  );
}
