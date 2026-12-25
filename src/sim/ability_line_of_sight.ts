// Which abilities must respect line of sight, extracted from the Sim
// coordinator as a pure rule (no sim state: an ability record and the caster).
import { isArenaPos } from './data';
import { meleeStoppedByWall } from './melee_walls';
import type { SimContext } from './sim_context';
import { type AbilityDef, type Entity, MELEE_RANGE } from './types';

/** Does `ability` need a clear line to its target? Ranged and every non-physical
 *  school always do. Melee/auto-attack skips the full line of sight everywhere else
 *  (it is always at point-blank range; dungeon and rift walls stop it through the
 *  narrower melee_walls.ts instead), but the arena's thin enclosing walls sit well
 *  within MELEE_RANGE: without this, a combatant pressed against a wall can swing
 *  through it at an opponent on the far side. Ranked fairness requires every
 *  attack to respect the same walls movement does inside the pit. */
export function abilityNeedsLineOfSight(ability: AbilityDef, source?: Entity): boolean {
  if (!ability.requiresTarget) return false;
  if (ability.school !== 'physical' || ability.range > MELEE_RANGE) return true;
  return source !== undefined && isArenaPos(source.pos.x);
}

/** Does a dungeon or rift wall stop this melee ability (melee_walls.ts)? */
export function meleeAbilityWalled(
  ctx: SimContext,
  ability: AbilityDef,
  source: Entity,
  target: Entity,
): boolean {
  return ability.requiresTarget && meleeStoppedByWall(ctx, source, target);
}
