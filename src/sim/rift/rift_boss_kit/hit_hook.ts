// The one damage-pipeline hook the ranked-rift kits need
// (combat/damage.ts dealDamage, beside the other early ward/immunity rules).
// Before any mitigation it can: halve a player's hit on their OWN Tholaris
// reflection (while someone else can trade with them), move a duel hit
// onto duel stamina, keep duelists off the boss, and scale hits by Rift Fury
// and Durgan's Scorn (boss melee), Humbled (a thrown duel's duelists under Durgan), or
// Champion's Fury (the duel winner on the boss).
//
// Returns the amount to continue with; null means "consumed, land nothing".
// Cheap for every other hit: a handful of field reads and out.

import { RIFT_KIT_AURA, RIFT_KIT_TUNING } from '../../content/rift/rift_boss_kit_tuning';
import type { SimContext } from '../../sim_context';
import type { Entity } from '../../types';
import type { RiftInstance } from '../types';
import { bruteDazedMult, bruteHumbledMult, duelAbsorbHit } from './brute';
import { emberHitScale } from './ember';
import { necroHitRule } from './necro';
import { reflectionCollapseFinalCap, reflectionHitScale } from './reflections';
import { kitFuryMult } from './shared';
import type { RiftBossKitState } from './types';

function kitFor(
  ctx: SimContext,
  bossId: number,
): { inst: RiftInstance; state: RiftBossKitState } | null {
  for (const inst of ctx.riftInstances) {
    const state = inst.riftBossKit;
    if (state && state.bossId === bossId) return { inst, state };
  }
  return null;
}

function kitForInstance(ctx: SimContext, instanceId: number): RiftBossKitState | null {
  for (const inst of ctx.riftInstances) {
    if (inst.instanceId === instanceId) return inst.riftBossKit ?? null;
  }
  return null;
}

export function riftKitHitHook(
  ctx: SimContext,
  source: Entity | null,
  target: Entity,
  amount: number,
  _school: string,
  _direct: boolean,
  ability: string | null,
): number | null {
  if (
    target.riftKitReflectionOf === undefined &&
    !target.riftKitBoss &&
    target.riftKitDuel === undefined &&
    !source?.riftKitBoss &&
    source?.riftKitDuel === undefined &&
    target.riftKitShade === undefined &&
    source?.riftKitShade === undefined &&
    source?.riftKitForm === undefined
  )
    return amount;
  // A miss/dodge (amount 0) is only an event: let it through untouched.
  if (amount <= 0) return amount;
  const attacker = source ? (ctx.pvpController(source) ?? source) : null;

  // Ossenth's bones: skeletons land only their own bar, the living cannot
  // harm a shade, the shades never touch the bones.
  if (necroHitRule(attacker, target, ability) === 'consume') return null;

  // A Tholaris reflection: half damage from its own player (trade targets).
  if (target.riftKitReflectionOf !== undefined)
    return reflectionHitScale(ctx, attacker, target, amount);

  // Duelists: hits between them land on stamina; nothing else they do lands
  // on the boss while the bout runs.
  if (attacker?.riftKitDuel !== undefined) {
    const state = kitForInstance(ctx, attacker.riftKitDuel);
    if (state && target.kind === 'player' && duelAbsorbHit(state, attacker.id, target.id, amount))
      return null;
    if (target.riftKitBoss) return null;
  }

  if (target.riftKitBoss && attacker) {
    const kit = kitFor(ctx, target.id);
    if (kit) {
      // Mavrok: the attacker's heat grows the hit (and banks their average).
      if (kit.state.boss === 'ember' && attacker.kind === 'player') {
        return emberHitScale(kit.state, attacker, amount, ability);
      }
      // Durgan dazed against a pillar takes more from everyone.
      const dazed = kit.state.boss === 'brute' ? bruteDazedMult(target) : 1;
      if (attacker.auras.some((a) => a.id === RIFT_KIT_AURA.champion)) {
        return amount * RIFT_KIT_TUNING.duel.championDamageMult * dazed;
      }
      if (dazed !== 1) return amount * dazed;
    }
  }

  // S rank Rift Fury and Durgan's Scorn: his own swings grow (kit hits already
  // carry both). A Humbled duelist takes more from everything he deals.
  if (source?.riftKitBoss && target.kind === 'player') {
    const kit = kitFor(ctx, source.id);
    if (kit) {
      const fury = ability === null ? kitFuryMult(kit.state) : 1;
      const humbled = kit.state.boss === 'brute' ? bruteHumbledMult(target) : 1;
      if (fury !== 1 || humbled !== 1) return amount * fury * humbled;
    }
  }
  return amount;
}

/** The second, LATE hook (combat/damage.ts, after every target-side amp and
 *  cut, right before absorb shields): a Tholaris reflection's collapse is
 *  capped on its FINAL amount, so the boss's Spell Vulnerability (or any
 *  damage-taken debuff) can never lift it past the non-lethal cap. Every
 *  other hit returns untouched after one field read. */
export function riftKitFinalHitCap(
  source: Entity | null,
  target: Entity,
  amount: number,
  ability: string | null,
): number {
  if (source?.riftKitReflectionOf === undefined) return amount;
  return reflectionCollapseFinalCap(source, target, amount, ability);
}
