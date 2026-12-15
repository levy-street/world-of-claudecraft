// Where the next school of a zone surfaces. A position is rolled fresh every time,
// anywhere in the zone's surveyed water (content/fishing_school_water.ts), so there
// is no list of spots to learn or to camp.
//
// Three draws make a spot: a WATER (lake or coast), a stretch of it, and a point in
// that stretch. Drawing the stretch before the point spreads schools evenly along a
// shore instead of piling them up wherever the shallows happen to be wide.
//
// Pure and draw-disciplined: every roll comes from the caller's private Rng.

import { FISHING_SCHOOL_WATER } from '../content/fishing_school_water';
import { FISHING_WATER_CELL } from '../content/fishing_schools';
import type { Rng } from '../rng';

export interface SchoolPoint {
  x: number;
  z: number;
}

/** One kind of water in one zone, cut into square stretches of cell centers. */
type Stretches = readonly (readonly SchoolPoint[])[];

const STRETCH = 36;
/** Each lake stretch is worth this much of the zone's rolls, up to the cap: a pond
 *  is a rare find, a real lake draws close to half the schools. */
const LAKE_SHARE_PER_STRETCH = 0.1;
const LAKE_SHARE_MAX = 0.4;
/** Preferred distance to any other live school, halved until something fits. */
const SPACING = 48;
/** Preferred distance from where this slot's last school was. */
const MOVE = 70;
const TRIES = 40;
const ROUNDS = 4;

function decode(runs: string): SchoolPoint[] {
  const out: SchoolPoint[] = [];
  if (runs === '') return out;
  for (const run of runs.split(',')) {
    const [i, j, n] = run.split(' ').map(Number);
    for (let k = 0; k < n; k++)
      out.push({ x: i * FISHING_WATER_CELL, z: (j + k) * FISHING_WATER_CELL });
  }
  return out;
}

function stretches(cells: readonly SchoolPoint[]): Stretches {
  const by = new Map<string, SchoolPoint[]>();
  for (const c of cells) {
    const key = `${Math.floor(c.x / STRETCH)}:${Math.floor(c.z / STRETCH)}`;
    const list = by.get(key);
    if (list) list.push(c);
    else by.set(key, [c]);
  }
  return [...by.values()];
}

const cache = new Map<string, { lake: Stretches; coast: Stretches }>();

function waterOf(zoneId: string): { lake: Stretches; coast: Stretches } | null {
  const known = cache.get(zoneId);
  if (known) return known;
  if (!Object.hasOwn(FISHING_SCHOOL_WATER, zoneId)) return null;
  const raw = FISHING_SCHOOL_WATER[zoneId];
  const water = { lake: stretches(decode(raw.lake)), coast: stretches(decode(raw.coast)) };
  cache.set(zoneId, water);
  return water;
}

/** Every surveyed cell center of a zone's water. */
export function schoolWaterCells(zoneId: string): SchoolPoint[] {
  const water = waterOf(zoneId);
  return water ? [...water.lake.flat(), ...water.coast.flat()] : [];
}

const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng.next() * list.length)];
const tenth = (v: number): number => Math.round(v * 10) / 10;

/** A fresh spot in this zone's water, away from the live schools and from this
 *  slot's last one. Null only when the zone has no water at all. */
export function pickSchoolSpot(
  rng: Rng,
  zoneId: string,
  live: readonly SchoolPoint[],
  last: SchoolPoint | null,
): SchoolPoint | null {
  const water = waterOf(zoneId);
  if (!water || water.lake.length + water.coast.length === 0) return null;
  const lakeShare =
    water.coast.length === 0
      ? 1
      : Math.min(LAKE_SHARE_MAX, water.lake.length * LAKE_SHARE_PER_STRETCH);
  let spot: SchoolPoint | null = null;
  for (let round = 0; round < ROUNDS; round++) {
    const spacing = SPACING / 2 ** round;
    const move = MOVE / 2 ** round;
    for (let i = 0; i < TRIES; i++) {
      const cell = pick(rng, pick(rng, rng.next() < lakeShare ? water.lake : water.coast));
      const at = {
        x: tenth(cell.x + (rng.next() - 0.5) * FISHING_WATER_CELL),
        z: tenth(cell.z + (rng.next() - 0.5) * FISHING_WATER_CELL),
      };
      spot = at;
      if (last && Math.hypot(last.x - at.x, last.z - at.z) < move) continue;
      if (live.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < spacing)) continue;
      return at;
    }
  }
  return spot;
}
