// The sim half of the EXTRA ACTION button (pure defs: extra_action.ts): start
// the channel on a press, land the action when the bar completes. Called from
// combat/casting_lifecycle.ts (castAbility's press arm and updateCasting's
// completion arm). Draws no rng; the handler it lands may.

import {
  EXTRA_ACTION_CAST_ID,
  type ExtraActionDef,
  extraActionFor,
  isExtraActionCast,
} from './extra_action';
import { purifyCorruption } from './rift/rift_boss_kit/tide';
import type { SimContext } from './sim_context';
import type { Entity } from './types';

/** What landing each action does. A new extra action adds its row here. */
const HANDLERS: Record<string, (ctx: SimContext, p: Entity, def: ExtraActionDef) => void> = {
  rift_purify: (ctx, p) => purifyCorruption(ctx, p),
};

/** The press. Refusals are the shared casting lines (sim_i18n re-localizes). */
export function useExtraAction(ctx: SimContext, p: Entity): void {
  if (p.dead) return;
  const def = extraActionFor(p);
  if (!def) {
    ctx.error(p.id, 'That ability is not ready yet.');
    return;
  }
  if (ctx.isStunned(p)) {
    ctx.error(p.id, 'You are stunned!');
    return;
  }
  if (isExtraActionCast(p.castingAbility)) return;
  // The button outranks whatever the player was doing: it is the job.
  if (p.castingAbility !== null) ctx.cancelCast(p);
  p.autoAttack = false;
  if (def.channelSec <= 0) {
    HANDLERS[def.id]?.(ctx, p, def);
    return;
  }
  p.castingAbility = EXTRA_ACTION_CAST_ID;
  p.castTotal = def.channelSec;
  p.castRemaining = def.channelSec;
  p.castTargetId = null;
  p.castAim = null;
  p.channeling = false;
  ctx.emit({
    type: 'castStart',
    entityId: p.id,
    ability: EXTRA_ACTION_CAST_ID,
    time: def.channelSec,
  });
}

/** The bar completed: the granting aura must still be there (a purify whose
 *  corruption already ruptured lands nothing). */
export function completeExtraActionCast(ctx: SimContext, p: Entity): void {
  const def = extraActionFor(p);
  if (!def || p.dead) return;
  HANDLERS[def.id]?.(ctx, p, def);
}
