// Rift rank floors: the minimum number of OPEN natural rifts of each rank the
// world must always hold (maintainer tuning). The portal scheduler
// (src/sim/rift/portals.ts updateRiftPortals) fills any unmet floor at once,
// ahead of the hourly per-zone roll and without waiting for a zone's cadence,
// in an empty zone of the floor's scope that can roll that rank
// (src/sim/rift/rank_floors.ts planRiftRankFloorSpawn).
//
// Why each floor exists:
//   - The Farshore and The Willowfen always hold a C-rank rift: the Riftforged
//     Band chain starts with a C-rank race win, so a C rift must never be gone.
//   - The northern row (The Amberfall, The Frostveil Reach, The Drakelands)
//     always holds two S-rank rifts and one A-rank rift. With one portal per
//     zone this fixes the row at exactly S, S, A.
//   - The whole world always holds at least one rift of every rank.
//
// Floors are judged in table order, so a zone-scoped floor claims its zone
// before a world-wide floor looks for room. A floor only ever opens a rank its
// host zone's riftTierWeights can roll, so it never paints a rank onto a zone
// that does not carry it.
//
// A CLEAR holds a floor for RIFT_FLOOR_CLEAR_HOLD seconds (maintainer decision):
// each rift of a rank won inside the hold excuses one unit of every floor of
// that rank whose scope holds it, so a sealed S does not reopen the moment it
// is won. Rift epics and legendaries are gated by portal cadence, not a per-
// player lockout (rift/progression.ts), and an instant refill would make that
// gate a chain. A collapse (nobody won) refills at once.

import type { RiftTier } from '../../types';

/** Seconds a won rift keeps its floor from refilling (30 minutes). */
export const RIFT_FLOOR_CLEAR_HOLD = 30 * 60;

export interface RiftRankFloor {
  /** Zone ids this floor counts and spawns in; 'all' is every eligible zone. */
  readonly zoneIds: readonly string[] | 'all';
  readonly tier: RiftTier;
  /** Open (admitting) rifts of `tier` the scope must hold at all times. */
  readonly min: number;
}

/** The three zones of the map's top row. */
export const RIFT_NORTHERN_ROW_ZONE_IDS: readonly string[] = Object.freeze([
  'amberfall',
  'frostveil',
  'drakelands',
]);

export const RIFT_RANK_FLOORS: readonly RiftRankFloor[] = Object.freeze([
  { zoneIds: ['farshore_isle'], tier: 'C', min: 1 },
  { zoneIds: ['willowfen'], tier: 'C', min: 1 },
  { zoneIds: RIFT_NORTHERN_ROW_ZONE_IDS, tier: 'S', min: 2 },
  { zoneIds: RIFT_NORTHERN_ROW_ZONE_IDS, tier: 'A', min: 1 },
  { zoneIds: 'all', tier: 'C', min: 1 },
  { zoneIds: 'all', tier: 'B', min: 1 },
  { zoneIds: 'all', tier: 'A', min: 1 },
  { zoneIds: 'all', tier: 'S', min: 1 },
]);
