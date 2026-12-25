// Melee stops at walls inside dungeons, raids and rifts. Everywhere else a
// melee attack still skips line of sight (ability_line_of_sight.ts). One rule
// for both sides of a fight: a player, a mob and a pet all ask it, so nobody
// can swing through a shut gate at someone who cannot swing back.
//
// Draws no rng and writes nothing.
import { colliderCellAt } from './collider_cells';
import { pushOut } from './collider_pushout';
import type { Collider } from './collider_shapes';
import { instanceLocal, SIGHT_HEIGHT } from './colliders';
import {
  DUNGEON_X_THRESHOLD,
  isArenaPos,
  isBgPos,
  isDelvePos,
  isRiftPos,
  isYumiMazePos,
} from './data';
import { interiorCollidersNear } from './interior_collider_cells';
import { interiorCollidersFor } from './interior_collider_sets';
import { riftRegionAt } from './rift_regions';
import type { SimContext } from './sim_context';
import type { Entity } from './types';
import { groundHeight } from './world';

/** Radius of each probe along the swing (yards), the sight line's own. */
const MELEE_WALL_PROBE_R = 0.05;

function standsAbove(list: readonly Collider[], x: number, z: number, eye: number): boolean {
  for (const c of list) {
    const top = c.cameraTopY ?? c.moveTopY;
    if (top !== undefined && top <= eye) continue;
    if (c.baseY !== undefined && c.baseY > eye) continue;
    if (pushOut(c, x, z, MELEE_WALL_PROBE_R) !== null) return true;
  }
  return false;
}

/**
 * Does a wall, a shut gate or a pillar stand between two melee bodies in a
 * dungeon, raid or rift? Narrower than line of sight on purpose: anything whose
 * known top sits under the eye line (floor clutter, a crate or coffin lid a
 * fighter may be standing on) never stops a swing. Always false elsewhere, so
 * the open world, the battleground and the delves keep their own melee rules.
 * The arena has its own check (ability_line_of_sight.ts).
 */
export function meleeWallBetween(
  seed: number,
  from: { x: number; z: number },
  to: { x: number; z: number },
  riftToken = 0,
): boolean {
  if (from.x <= DUNGEON_X_THRESHOLD) return false;
  const inRift = isRiftPos(from.x);
  if (!inRift && (isBgPos(from.x) || isYumiMazePos(from.x))) return false;
  if (!inRift && (isDelvePos(from.x) || isArenaPos(from.x))) return false;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dz) / 0.5));
  const eyeFrom = groundHeight(from.x, from.z, seed) + SIGHT_HEIGHT;
  const eyeTo = groundHeight(to.x, to.z, seed) + SIGHT_HEIGHT;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = from.x + dx * t;
    const z = from.z + dz * t;
    const eye = eyeFrom + (eyeTo - eyeFrom) * t;
    if (inRift) {
      const region = riftRegionAt(riftToken, x, z);
      const list = region && colliderCellAt(region.cells, x - region.ox, z - region.oz);
      if (list && standsAbove(list, x - region.ox, z - region.oz, eye)) return true;
    } else {
      const { ox, oz, interior, dungeonId } = instanceLocal(x, z);
      const all = interiorCollidersFor(dungeonId, interior, ox, oz);
      const list = interiorCollidersNear(all, x - ox, z - oz, MELEE_WALL_PROBE_R);
      if (standsAbove(list, x - ox, z - oz, eye)) return true;
    }
  }
  return false;
}

export function meleeStoppedByWall(
  ctx: Pick<SimContext, 'cfg' | 'riftCollisionToken'>,
  attacker: Entity,
  target: Entity,
): boolean {
  return meleeWallBetween(ctx.cfg.seed, attacker.pos, target.pos, ctx.riftCollisionToken);
}
