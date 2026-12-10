// Extra-rage conversion: a weaponStrike that carries `extraRage` consumes rage
// beyond its printed cost and turns each extra point into flat bonus damage on
// that strike, capped at `max` so one press cannot swallow a full rage bar.
//
// Called from the weaponStrike arm of effect_dispatch.ts AFTER the cost was
// billed (casting_lifecycle spends before runEffects), so `p.resource` is the
// rage left over. With `executeWindowOnly` (Early Grave) the conversion runs
// only inside the execute window (`extraRageApplies`): a Sudden Death cast on
// a healthy target converts nothing, so the proc cannot turn a full rage bar
// into a one-shot on a player (checked in PvP duels). The consumed rage
// counts as spent for Colossal Might's cooldown shave. Draws no rng.

import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { AbilityDef, Entity } from '../types';
import { applyRageSpendCooldownRefund } from './casting_lifecycle';
import { targetOutsideExecuteWindow } from './execute_threshold';

/** Whether this strike converts extra rage against `target` right now. */
export function extraRageApplies(
  ability: Pick<AbilityDef, 'id' | 'executeThreshold' | 'requiresTargetHpBelow'>,
  spec: ExtraRageSpec,
  target: Pick<Entity, 'hp' | 'maxHp'>,
): boolean {
  if (!spec.executeWindowOnly) return true;
  return !targetOutsideExecuteWindow(ability, target.hp, target.maxHp);
}

export interface ExtraRageSpec {
  /** The most rage one strike may consume beyond its cost. */
  max: number;
  /** Flat bonus damage per extra rage point consumed. */
  perRage: number;
  /** Convert only while the target is inside the ability's execute window. */
  executeWindowOnly?: boolean;
}

/** Pure: how much extra rage a strike takes from `available`, whole points only. */
export function extraRageToConsume(available: number, spec: ExtraRageSpec): number {
  if (!(spec.max > 0) || !(available > 0)) return 0;
  return Math.min(spec.max, Math.floor(available));
}

/** Consume the extra rage and return the flat bonus it buys (0 for non-rage casters). */
export function consumeExtraRage(
  ctx: SimContext,
  p: Entity,
  meta: PlayerMeta,
  spec: ExtraRageSpec,
): number {
  if (p.resourceType !== 'rage') return 0;
  const spent = extraRageToConsume(p.resource, spec);
  if (spent <= 0) return 0;
  p.resource -= spent;
  applyRageSpendCooldownRefund(ctx, p, meta, spent);
  return spent * spec.perRage;
}
