// The overworld entrance of the instance a far-off position lies in: the
// dungeon's walk-up door (every interior raid room carries its outer entrance
// as doorPos), a delve's door, or the spot a rift party stepped through its
// portal (the run's returnPos). Null for a position out in the open world.
//
// One answer, two consumers: the release graveyard (spirit.ts ghostGraveyard
// picks the yard nearest this entrance) and the corpse marker (a ghost whose
// body lies inside an instance is pointed at the door it has to walk back
// through, not at the far-off instance band). Keeping both on this helper
// means the marker always leads to the door the release logic itself assumed.
//
// `src/sim`-pure: no DOM/Three/render/ui/game/net imports.

import {
  DELVES,
  delveAt,
  dungeonAt,
  isDelvePos,
  isRiftPos,
  RIFT_REGION_HALF_X,
  RIFT_REGION_HALF_Z,
  riftInstanceOrigin,
} from './data';
import { dungeonDoorPos } from './moved_objects';
import type { SimContext } from './sim_context';
import type { Entity, Vec3 } from './types';

export type InstanceEntranceContext = Pick<
  SimContext,
  'objectMoves' | 'delveRunForPlayer' | 'riftInstances'
>;

/**
 * Where `pos` leads back to in the overworld when it lies inside an instance,
 * else null. `pid` names the player whose delve run is consulted (a claimed
 * delve resolves by run, an unclaimed one by its x band).
 */
export function overworldEntranceAt(
  ctx: InstanceEntranceContext,
  pid: number,
  pos: { readonly x: number; readonly z: number },
): { x: number; z: number } | null {
  const dungeon = dungeonAt(pos.x);
  if (dungeon) {
    const door = dungeonDoorPos(ctx.objectMoves, dungeon);
    return { x: door.x, z: door.z };
  }
  if (isDelvePos(pos.x)) {
    const run = ctx.delveRunForPlayer(pid);
    const door = run ? DELVES[run.delveId]?.doorPos : undefined;
    if (door) return { x: door.x, z: door.z };
    const unclaimed = delveAt(pos.x);
    if (unclaimed) return { x: unclaimed.doorPos.x, z: unclaimed.doorPos.z };
  }
  // A rift floor answers to the overworld spot its party stepped through the
  // portal. Scanned off ctx.riftInstances (not rift/runs riftInstanceAtPos) to
  // avoid a rift/runs import cycle through spirit.ts.
  if (isRiftPos(pos.x)) {
    for (const inst of ctx.riftInstances) {
      if (inst.partyKey === null) continue;
      const o = riftInstanceOrigin(inst.slot, inst.floorIndex);
      if (
        Math.abs(pos.x - o.x) <= RIFT_REGION_HALF_X &&
        Math.abs(pos.z - o.z) <= RIFT_REGION_HALF_Z
      ) {
        return { x: inst.returnPos.x, z: inst.returnPos.z };
      }
    }
  }
  return null;
}

/**
 * Bind a ghost's corpse to the instance it lies in: the live claim id (the
 * re-entry resurrection gate) and the overworld entrance (the corpse marker's
 * target). Called at release and when a saved ghost is restored; both are
 * recomputed from corpsePos rather than persisted.
 */
export function bindCorpseToInstance(
  ctx: InstanceEntranceContext & Pick<SimContext, 'instanceClaimIdAt'>,
  p: Entity,
): void {
  const corpse: Vec3 | null = p.corpsePos;
  p.corpseInstanceId = corpse ? ctx.instanceClaimIdAt(corpse) : null;
  p.corpseEntrance = corpse ? overworldEntranceAt(ctx, p.id, corpse) : null;
}

/**
 * Where the minimap corpse marker should lead a ghost: the instance
 * entrance when the body lies inside an instance, else the body itself. Null
 * when there is no corpse to run to.
 */
export function corpseRunTarget(
  p: Pick<Entity, 'corpsePos' | 'corpseEntrance'>,
): { x: number; z: number } | null {
  if (!p.corpsePos) return null;
  return p.corpseEntrance ?? p.corpsePos;
}
