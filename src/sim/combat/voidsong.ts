import { ITEMS } from '../data';
import type { PlayerEquipment } from '../entity';
import { meetsLevelRequirement } from '../item_level_req';
import type { SimContext } from '../sim_context';
import type { Aura, Entity } from '../types';
import {
  ECHO_CAP,
  ECHO_ID,
  ECHO_INTERVAL,
  ECHO_NAME,
  ECHO_PERCENT,
  ECHO_RANGE,
  VOIDSONG_ID,
} from '../voidsong';
import { livingGroupRaidInRadius } from './group_targeting';

function active(source: Entity, equipment: PlayerEquipment | undefined): boolean {
  return (
    (equipment?.mainhand === VOIDSONG_ID || equipment?.offhand === VOIDSONG_ID) &&
    !source.dead &&
    source.inCombat &&
    meetsLevelRequirement(source.level, ITEMS[VOIDSONG_ID])
  );
}

// The reserve belongs to the worn item. Drop it synchronously, even on a
// swap out and back between ticks. Cosmetic weapon donors cannot charge it.
export function clearInactiveEcho(ctx: SimContext, source: Entity): void {
  if (active(source, ctx.players.get(source.id)?.equipment)) return;
  const index = source.auras.findIndex((a) => a.kind === 'voidsong_echo');
  if (index < 0) return;
  source.auras.splice(index, 1);
  ctx.emit({
    type: 'aura',
    sourceId: source.id,
    targetId: source.id,
    abilityId: ECHO_ID,
    name: ECHO_NAME,
    gained: false,
  });
}

// All effective heals (including periodic ticks and Beacon) reach the threat
// accounting seam. Keep fractional credit in hundredths so small HoTs count.
export function storeEcho(ctx: SimContext, source: Entity, healed: number): void {
  if (!active(source, ctx.players.get(source.id)?.equipment)) return;
  let aura = source.auras.find((a) => a.kind === 'voidsong_echo');
  if (!aura) {
    aura = {
      kind: 'voidsong_echo',
      id: ECHO_ID,
      name: ECHO_NAME,
      sourceId: source.id,
      school: 'holy',
      duration: 0,
      remaining: 0,
      permanent: true,
      undispellable: true,
      tickInterval: ECHO_INTERVAL,
      tickTimer: ECHO_INTERVAL,
      value: 0,
    };
    ctx.applyAura(source, aura);
  }
  const credit = Math.min(
    ECHO_CAP * 100,
    aura.value * 100 + (aura.value2 ?? 0) + healed * ECHO_PERCENT,
  );
  aura.value = Math.floor(credit / 100);
  aura.value2 = credit % 100;
}

export function releaseEcho(ctx: SimContext, source: Entity, aura: Aura): void {
  if (!active(source, ctx.players.get(source.id)?.equipment) || aura.value < 1) return;
  let target: Entity | undefined;
  for (const member of livingGroupRaidInRadius(ctx, source, ECHO_RANGE)) {
    if (member.hp >= member.maxHp || !ctx.isFriendlyTo(source, member)) continue;
    // The resolver orders by id, so ties always go to the same ally.
    if (!target || member.hp * target.maxHp < target.hp * member.maxHp) target = member;
  }
  if (!target) return;
  // Any unused portion stays banked. Healing spent on a heal absorb is
  // consumed too. The stored heal already includes crits and multipliers.
  const amount = Math.min(aura.value, target.maxHp - target.hp);
  aura.value -= amount;
  // Respect the recipient's current healing reduction, even on a retarget.
  const landing = Math.round(amount * ctx.healingTakenMult(target));
  ctx.applyHeal(source, target, landing, ECHO_NAME, ECHO_ID, false, false, false, true);
}
