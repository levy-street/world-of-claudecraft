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
  isDelvePos,
  isRiftPos,
  zoneAt,
} from '../src/sim/data';
import { riftInstanceAtPos } from '../src/sim/rift/runs';
import { HOARD_ZONE_NAME, RIFT_ZONE_NAME } from '../src/sim/rift/zone_names';
import type { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';

/**
 * The dungeon, delve or rift an entity is inside, named as its own zone, or null
 * in the overworld (and in the PvP bands, which are not dungeons). Resolved in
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

/** The instance an entity is inside, else the overworld zone it stands in. */
export function playerZoneName(sim: Pick<Sim, 'ctx'>, e: Entity): string {
  return instanceZoneName(sim, e) ?? zoneAt(e.pos.x, e.pos.z).name;
}
