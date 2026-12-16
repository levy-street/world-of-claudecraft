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
  /** True while nobody has entered it and nobody was turned away from it (the
   * host's definition: event still 'open', no instance, not contentLocked).
   * Only an untouched portal may ever be displaced to make room for a floor. */
  readonly untouched?: boolean;
}

export interface RiftFloorSpawn {
  readonly zoneId: string;
  readonly tier: RiftTier;
  /** Set when the zone is occupied: the untouched surplus portal there must be
   * closed first to make room (planRiftRankFloorSpawn's displacement arm). */
  readonly displace?: true;
}

/** A rift won inside the clear hold (RIFT_FLOOR_CLEAR_HOLD). */
export interface RiftRecentClear {
  readonly zoneId: string;
  readonly tier: RiftTier;
}

/** The floors with each recent clear excusing one unit of every floor of its
 * rank whose scope holds its zone (never below zero), so a won rift does not
 * reopen until its hold lapses. Returns the input unchanged with no clears. */
export function riftFloorsAfterRecentClears(
  floors: readonly RiftRankFloor[],
  clears: readonly RiftRecentClear[],
): readonly RiftRankFloor[] {
  if (clears.length === 0) return floors;
  return floors.map((floor) => {
    let excused = 0;
    for (const clear of clears) {
      if (clear.tier === floor.tier && inScope(floor, clear.zoneId)) excused += 1;
    }
    return excused === 0 ? floor : { ...floor, min: Math.max(0, floor.min - excused) };
  });
}

/** Whether a zone's content-authored weights can ever roll `tier`. */
export function riftZoneRollsTier(zone: ZoneDef, tier: RiftTier): boolean {
  return (zone.riftTierWeights?.[tier] ?? 0) > 0;
}

function inScope(floor: RiftRankFloor, zoneId: string): boolean {
  return floor.zoneIds === 'all' || floor.zoneIds.includes(zoneId);
}

function countInScope(
  floor: RiftRankFloor,
  open: readonly RiftFloorPortal[],
  without?: RiftFloorPortal,
): number {
  let count = 0;
  for (const portal of open) {
    if (portal === without) continue;
    if (portal.tier === floor.tier && inScope(floor, portal.zoneId)) count += 1;
  }
  return count;
}

/**
 * The first unmet floor (table order) that has room, and the zone to fill it.
 * A zone has room when it holds no open portal and is not in `skipZoneIds`
 * (zones whose placement already failed this pass). An unmet floor with no room
 * is passed over so a later floor can still be served this pass.
 *
 * Displacement arm: only when NO unmet floor has an empty zone, an unmet floor
 * may take over a zone whose portal is untouched (nobody has entered it) and
 * surplus (closing it leaves every floor that portal counts toward still met).
 * A closed floor-held rift frees its own zone, so it is rare: it covers a
 * restored population (a restart or the first boot after a retune, when every
 * B-capable zone may hold a saved A or S) and a zone whose hourly roll filled
 * it with another rank while a won rift held its floor.
 */
export function planRiftRankFloorSpawn(
  floors: readonly RiftRankFloor[],
  open: readonly RiftFloorPortal[],
  zones: readonly ZoneDef[],
  ordinal: number,
  skipZoneIds: ReadonlySet<string> = new Set(),
): RiftFloorSpawn | null {
  const occupied = new Set(open.map((portal) => portal.zoneId));
  const pickOf = <T>(list: readonly T[]): T => list[Math.max(0, Math.floor(ordinal)) % list.length];
  const unmet = floors.filter((floor) => countInScope(floor, open) < floor.min);
  for (const floor of unmet) {
    const candidates = zones.filter(
      (zone) =>
        inScope(floor, zone.id) &&
        !occupied.has(zone.id) &&
        !skipZoneIds.has(zone.id) &&
        riftZoneRollsTier(zone, floor.tier),
    );
    if (candidates.length === 0) continue;
    return { zoneId: pickOf(candidates).id, tier: floor.tier };
  }
  for (const floor of unmet) {
    const candidates = zones.filter((zone) => {
      if (!inScope(floor, zone.id) || skipZoneIds.has(zone.id)) return false;
      if (!riftZoneRollsTier(zone, floor.tier)) return false;
      const resident = open.find((portal) => portal.zoneId === zone.id);
      if (!resident?.untouched || resident.tier === floor.tier) return false;
      return floors.every(
        (other) =>
          other.tier !== resident.tier ||
          !inScope(other, resident.zoneId) ||
          countInScope(other, open, resident) >= other.min,
      );
    });
    if (candidates.length === 0) continue;
    return { zoneId: pickOf(candidates).id, tier: floor.tier, displace: true };
  }
  return null;
}
