// The admin live-players panel's location readout for one entity, moved out of
// server/game.ts under the monolith ratchet: a pure function of the sim's instance and
// delve lookups plus the static zone/dungeon/delve tables, so it needs no GameServer
// state. Dungeon first (a claimed slot or a door-stamped id), then a delve run, then a
// rift floor (its zone is the one the entrance stands in), then a PvP venue (named as
// its own zone, it has no entrance), else the overworld zone with its nearest named POI
// inside ADMIN_LOCATION_POI_RADIUS.

import { DELVES, DUNGEONS, isRiftPos, zoneAt } from '../src/sim/data';
import { RIFT_ZONE_NAME } from '../src/sim/instance_zone_names';
import { riftInstanceAtPos } from '../src/sim/rift/runs';
import type { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { pvpVenueName } from './instance_zone_name';
import { round2 } from './tick_perf_log';

const ADMIN_LOCATION_POI_RADIUS = 32;

export interface AdminLiveLocation {
  kind: 'overworld' | 'dungeon' | 'delve' | 'rift' | 'pvp';
  zoneId: string | null;
  zone: string;
  instanceId: string | null;
  instance: string | null;
  instanceSlot: number | null;
  poiIndex: number | null;
  poi: string | null;
  poiDistance: number | null;
}

export function adminLiveLocation(
  sim: Pick<Sim, 'instanceInfoAt' | 'delveRunForPlayer' | 'ctx'>,
  e: Entity,
): AdminLiveLocation {
  const instance = sim.instanceInfoAt(e.pos);
  const dungeonId = e.dungeonId ?? instance?.dungeonId ?? null;
  if (dungeonId) {
    const dungeon = DUNGEONS[dungeonId];
    const zone = dungeon ? zoneAt(dungeon.doorPos.x, dungeon.doorPos.z) : zoneAt(e.pos.x, e.pos.z);
    return {
      kind: 'dungeon',
      zoneId: zone.id,
      zone: zone.name,
      instanceId: dungeonId,
      instance: dungeon?.name ?? dungeonId,
      instanceSlot: instance?.slot ?? null,
      poiIndex: null,
      poi: null,
      poiDistance: null,
    };
  }

  const delveRun = sim.delveRunForPlayer(e.id);
  if (delveRun) {
    const delve = DELVES[delveRun.delveId];
    const zone = delve ? zoneAt(delve.doorPos.x, delve.doorPos.z) : zoneAt(e.pos.x, e.pos.z);
    return {
      kind: 'delve',
      zoneId: zone.id,
      zone: zone.name,
      instanceId: delveRun.delveId,
      instance: delve?.name ?? delveRun.delveId,
      instanceSlot: delveRun.slot,
      poiIndex: null,
      poi: null,
      poiDistance: null,
    };
  }

  if (isRiftPos(e.pos.x)) {
    const rift = riftInstanceAtPos(sim.ctx, e.pos);
    const zone = rift ? zoneAt(rift.returnPos.x, rift.returnPos.z) : null;
    return {
      kind: 'rift',
      zoneId: zone?.id ?? null,
      zone: zone?.name ?? RIFT_ZONE_NAME,
      instanceId: null,
      instance: RIFT_ZONE_NAME,
      instanceSlot: rift?.slot ?? null,
      poiIndex: null,
      poi: null,
      poiDistance: null,
    };
  }

  const venue = pvpVenueName(e.pos.x);
  if (venue) {
    return {
      kind: 'pvp',
      zoneId: null,
      zone: venue,
      instanceId: null,
      instance: null,
      instanceSlot: null,
      poiIndex: null,
      poi: null,
      poiDistance: null,
    };
  }

  const zone = zoneAt(e.pos.x, e.pos.z);
  let bestIndex: number | null = null;
  let bestDistance = ADMIN_LOCATION_POI_RADIUS;
  for (let i = 0; i < zone.pois.length; i++) {
    const poi = zone.pois[i];
    const distance = Math.hypot(e.pos.x - poi.x, e.pos.z - poi.z);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }
  const poi = bestIndex === null ? null : zone.pois[bestIndex];
  return {
    kind: 'overworld',
    zoneId: zone.id,
    zone: zone.name,
    instanceId: null,
    instance: null,
    instanceSlot: null,
    poiIndex: bestIndex,
    poi: poi?.label ?? null,
    poiDistance: poi ? round2(bestDistance) : null,
  };
}
