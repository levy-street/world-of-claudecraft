// The sim half of the EXTRA ACTION buttons (pure defs: extra_action.ts): start
// a press (instant, or a channel on the player's cast bar), land the action
// when its channel completes, and keep each action's cooldown. Called from
// combat/casting_lifecycle.ts (castAbility's press arm and updateCasting's
// completion arm). Draws no rng; the handler it lands may.

import {
  EXTRA_ACTION_CAST_ID,
  type ExtraActionDef,
  extraActionCastId,
  extraActionCooldownKey,
  extraActionForSlot,
  extraActionGranted,
  extraActionMeter,
  extraActionOfCast,
  isExtraActionCast,
} from './extra_action';
import { dischargeHeat } from './rift/rift_boss_kit/ember';
import { passHeart } from './rift/rift_boss_kit/frost';
import { boneBurst, boneClaw, boneWall } from './rift/rift_boss_kit/necro';
import { purifyCorruption } from './rift/rift_boss_kit/tide';
import type { SimContext } from './sim_context';
import type { Entity } from './types';

/** What landing each action does; true when it landed (its cooldown starts).
 *  A refusal emits its own error line. A new extra action adds its row here. */
const HANDLERS: Record<string, (ctx: SimContext, p: Entity) => boolean> = {
  rift_purify: (ctx, p) => purifyCorruption(ctx, p),
  rift_heart_pass: (ctx, p) => passHeart(ctx, p),
  rift_bone_claw: (ctx, p) => boneClaw(ctx, p),
  rift_bone_wall: (ctx, p) => boneWall(ctx, p),
  rift_bone_burst: (ctx, p) => boneBurst(ctx, p),
  rift_heat_discharge: (ctx, p) => dischargeHeat(ctx, p),
};

function land(ctx: SimContext, p: Entity, def: ExtraActionDef): void {
  const landed = HANDLERS[def.id]?.(ctx, p) ?? false;
  if (landed && def.cooldownSec > 0) p.cooldowns.set(extraActionCooldownKey(def), def.cooldownSec);
}

/** The press on one slot. Refusals are the shared casting lines (sim_i18n
 *  re-localizes them). */
export function useExtraAction(ctx: SimContext, p: Entity, slot = 0): void {
  if (p.dead) return;
  const def = extraActionForSlot(p, slot);
  if (!def) {
    ctx.error(p.id, 'That ability is not ready yet.');
    return;
  }
  if (ctx.isStunned(p)) {
    ctx.error(p.id, 'You are stunned!');
    return;
  }
  if ((p.cooldowns.get(extraActionCooldownKey(def)) ?? 0) > 0) {
    ctx.error(p.id, 'That ability is not ready yet.');
    return;
  }
  const meter = extraActionMeter(p, def);
  if (meter !== null && def.meterMin !== undefined && meter < def.meterMin) {
    ctx.error(p.id, 'That ability is not ready yet.');
    return;
  }
  const castId = extraActionCastId(def);
  if (p.castingAbility === castId) return;
  // An instant action (a pass, a claw, a discharge) is an off-GCD press: it
  // never breaks the player's cast or swing, and a refused one costs nothing.
  if (def.channelSec <= 0) {
    land(ctx, p, def);
    return;
  }
  // A channel outranks whatever the player was doing: it is the job.
  if (p.castingAbility !== null) ctx.cancelCast(p);
  p.autoAttack = false;
  p.castingAbility = castId;
  p.castTotal = def.channelSec;
  p.castRemaining = def.channelSec;
  p.castTargetId = null;
  p.castAim = null;
  p.channeling = false;
  ctx.emit({ type: 'castStart', entityId: p.id, ability: castId, time: def.channelSec });
}

/** The bar completed: land the action that was PRESSED (named by the cast
 *  id), and only while its own granting aura is still worn (a purify whose
 *  corruption already ruptured lands nothing). */
export function completeExtraActionCast(ctx: SimContext, p: Entity, castId: string | null): void {
  if (p.dead || !isExtraActionCast(castId)) return;
  // The legacy bare sentinel (a cast started before per-action ids) resolves
  // to slot 0, the only slot that ever channelled then.
  const def =
    castId === EXTRA_ACTION_CAST_ID ? extraActionForSlot(p, 0) : extraActionOfCast(castId);
  if (!def || !extraActionGranted(p, def)) return;
  land(ctx, p, def);
}
