// The two harvest-reach rules every site spot must pass, shared by the site surveys
// (scripts/ore/survey_ore_sites.ts, scripts/herb/survey_herb_sites.ts) and mirrored by
// tests/gather_node_placement.test.ts, which pins them over the shipped tables:
//
// - no water in reach: no ground inside the INTERACT_RANGE disc sits under the sea
//   plane, so a gatherer never has to stand in the surf to work the node;
// - no cliff in reach (trees and herbs only): no gradient inside the disc beats the
//   player climb limit. A vein surfaces at the foot of high ground by design, so it
//   is exempt (its own seat is still held by the survey's slope rules).
//
// The sampling matches the test's sweeps: 0.5 yard rings with at least 24 spokes and
// arcs no wider than 0.35 yards for water, plus a 0.5 yard grid over the disc.

import { PLAYER_MAX_CLIMB_SLOPE } from '../../src/sim/pathfind';
import { INTERACT_RANGE } from '../../src/sim/types';
import { groundHeight, terrainSteepness, waterLevel } from '../../src/sim/world';

const STEP = 0.5;
const SPOKES = 24;
const WATER_ARC = 0.35;

/** Lowest freeboard over the sea plane anywhere in the harvest reach; below 0 is water. */
export function seaClearanceInReach(seed: number, x: number, z: number): number {
  const sea = waterLevel();
  const free = (px: number, pz: number) => groundHeight(px, pz, seed) - sea;
  let worst = free(x, z);
  for (let r = STEP; r <= INTERACT_RANGE; r += STEP) {
    const spokes = Math.max(SPOKES, Math.ceil((2 * Math.PI * r) / WATER_ARC));
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2;
      worst = Math.min(worst, free(x + Math.cos(a) * r, z + Math.sin(a) * r));
    }
  }
  for (let dx = -INTERACT_RANGE; dx <= INTERACT_RANGE; dx += STEP) {
    for (let dz = -INTERACT_RANGE; dz <= INTERACT_RANGE; dz += STEP) {
      if (dx * dx + dz * dz > INTERACT_RANGE * INTERACT_RANGE) continue;
      worst = Math.min(worst, free(x + dx, z + dz));
    }
  }
  return worst;
}

/** Steepest exact terrain gradient anywhere in the harvest reach, spot included. */
export function steepestInReach(seed: number, x: number, z: number): number {
  let worst = terrainSteepness(x, z, seed);
  for (let r = STEP; r <= INTERACT_RANGE; r += STEP) {
    for (let k = 0; k < SPOKES; k++) {
      const a = (k / SPOKES) * Math.PI * 2;
      worst = Math.max(worst, terrainSteepness(x + Math.cos(a) * r, z + Math.sin(a) * r, seed));
    }
  }
  return worst;
}

/** Does a spot of this kind pass both reach rules? */
export function reachIsWorkable(
  type: 'wood' | 'ore' | 'herb',
  seed: number,
  x: number,
  z: number,
): boolean {
  if (seaClearanceInReach(seed, x, z) < 0) return false;
  return type === 'ore' || steepestInReach(seed, x, z) <= PLAYER_MAX_CLIMB_SLOPE;
}
