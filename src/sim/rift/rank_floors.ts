// Pure planner for the rift rank floors (src/sim/content/rift/rank_floors.ts).
// Given the open portals and the eligible zones, name the next floor spawn the
// scheduler owes, or null when every floor is met (or no zone has room).
//
// Rng-free and host-agnostic: the host zone is chosen by the spawn ordinal over
// the candidate list (in ZONES order), so a replay picks the same zone and the
// choice still rotates between candidates across spawns.

import type { RiftRankFloor } from '../content/rift/rank_floors';
import type { RiftTier, ZoneDef } from '../types';

/** One open, admitting portal as the floors count it (a won portal standing
 * only for its loot-recovery grace is NOT admitting and must be left out). */
export interface RiftFloorPortal {
  readonly zoneId: string;
  readonly tier: RiftTier;
}

export interface RiftFloorSpawn {
  readonly zoneId: string;
  readonly tier: RiftTier;
}

/** Whether a zone's content-authored weights can ever roll `tier`. */
export function riftZoneRollsTier(zone: ZoneDef, tier: RiftTier): boolean {
  return (zone.riftTierWeights?.[tier] ?? 0) > 0;
}

function inScope(floor: RiftRankFloor, zoneId: string): boolean {
  return floor.zoneIds === 'all' || floor.zoneIds.includes(zoneId);
}

/**
 * The first unmet floor (table order) that has room, and the zone to fill it.
 * A zone has room when it holds no open portal and is not in `skipZoneIds`
 * (zones whose placement already failed this pass). An unmet floor with no room
 * is passed over so a later floor can still be served this pass.
 */
export function planRiftRankFloorSpawn(
  floors: readonly RiftRankFloor[],
  open: readonly RiftFloorPortal[],
  zones: readonly ZoneDef[],
  ordinal: number,
  skipZoneIds: ReadonlySet<string> = new Set(),
): RiftFloorSpawn | null {
  const occupied = new Set(open.map((portal) => portal.zoneId));
  for (const floor of floors) {
    let count = 0;
    for (const portal of open) {
      if (portal.tier === floor.tier && inScope(floor, portal.zoneId)) count += 1;
    }
    if (count >= floor.min) continue;
    const candidates = zones.filter(
      (zone) =>
        inScope(floor, zone.id) &&
        !occupied.has(zone.id) &&
        !skipZoneIds.has(zone.id) &&
        riftZoneRollsTier(zone, floor.tier),
    );
    if (candidates.length === 0) continue;
    const pick = candidates[Math.max(0, Math.floor(ordinal)) % candidates.length];
    return { zoneId: pick.id, tier: floor.tier };
  }
  return null;
}
