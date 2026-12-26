// The one answer to "where is this player", as English text, for every surface
// that shows it to someone else: friends, guild roster, /who and the Discord
// relay. The client localizes the name (src/ui/server_i18n.ts localizeZone).
//
// Every instance sits on the far-east instance plane, where zoneAt() has no zone
// to match and clamps to the southmost one (Eastbrook Vale), so an instance must
// be named here BEFORE the overworld lookup.
import {
  DUNGEON_X_THRESHOLD,
  DUNGEONS,
  delveAt,
  dungeonAt,
  isArenaPos,
  isBgPos,
  isDelvePos,
  isRiftPos,
  isYumiMazePos,
  zoneAt,
} from '../src/sim/data';
import {
  ARENA_ZONE_NAME,
  BATTLEGROUND_ZONE_NAME,
  HOARD_ZONE_NAME,
  RIFT_ZONE_NAME,
  YUMI_ZONE_NAME,
} from '../src/sim/instance_zone_names';
import { riftInstanceAtPos } from '../src/sim/rift/runs';
import type { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';

/**
 * The dungeon, delve or rift an entity is inside, named as its own zone, or null
 * in the overworld and in a PvP match. Non-null is what earns the 'dungeon'
 * presence status, so the PvP venues are named separately below. Resolved in
 * order: an explicit dungeonId portal field, a delve position, a rift position,
 * then any other instance-plane x as a dungeon. A rift is named by its band, so
 * a floor with no live run still never reads as an overworld zone; the live run
 * only tells a treasure hoard apart.
 */
export function instanceZoneName(sim: Pick<Sim, 'ctx'>, e: Entity): string | null {
  const { pos } = e;
  if (e.dungeonId) return DUNGEONS[e.dungeonId]?.name ?? e.dungeonId;
  if (isDelvePos(pos.x)) return delveAt(pos.x)?.name ?? null;
  if (isRiftPos(pos.x)) {
    return riftInstanceAtPos(sim.ctx, pos)?.vault ? HOARD_ZONE_NAME : RIFT_ZONE_NAME;
  }
  if (pos.x > DUNGEON_X_THRESHOLD) return dungeonAt(pos.x)?.name ?? null;
  return null;
}

/** The PvP venue whose instance band contains `x`, or null outside all of them. */
export function pvpVenueName(x: number): string | null {
  if (isArenaPos(x)) return ARENA_ZONE_NAME;
  if (isBgPos(x)) return BATTLEGROUND_ZONE_NAME;
  if (isYumiMazePos(x)) return YUMI_ZONE_NAME;
  return null;
}

/** The instance or PvP venue an entity is inside, else its overworld zone. */
export function playerZoneName(sim: Pick<Sim, 'ctx'>, e: Entity): string {
  return instanceZoneName(sim, e) ?? pvpVenueName(e.pos.x) ?? zoneAt(e.pos.x, e.pos.z).name;
}
