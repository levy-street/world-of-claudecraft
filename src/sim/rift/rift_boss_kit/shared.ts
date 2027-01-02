// Shared plumbing for the ranked-rift boss kits: who is in the room, how a kit
// hit lands, the effect list and the boss cast bar. Every kit module imports
// from here; nothing here decides a mechanic.

import { isBlocked } from '../../colliders';
import { RIFT_KIT_TUNING } from '../../content/rift/rift_boss_kit_tuning';
import { RIFT_REGION_HALF_X, RIFT_REGION_HALF_Z, riftInstanceOrigin } from '../../data';
import { emitMobYell } from '../../mob/yells';
import type { SimContext } from '../../sim_context';
import type { Aura, Entity } from '../../types';
import { capRiftNonLethalMechanicDamage } from '../ranks';
import { generateRiftFloor, riftLiftAt } from '../rift_gen';
import type { RiftInstance } from '../types';
import type { FloorProbe } from './placement';
import type { RiftBossKitState, RiftKitEffectView } from './types';

/** Living players standing on this instance's floor, sorted by id (the
 *  stable order every rng-indexed pick reads). */
export function kitPlayers(ctx: SimContext, inst: RiftInstance): Entity[] {
  const origin = riftInstanceOrigin(inst.slot, inst.floorIndex);
  return [...inst.memberIds]
    .sort((a, b) => a - b)
    .map((id) => ctx.entities.get(id))
    .filter(
      (e): e is Entity =>
        e !== undefined &&
        e.kind === 'player' &&
        !e.dead &&
        Math.abs(e.pos.x - origin.x) <= RIFT_REGION_HALF_X &&
        Math.abs(e.pos.z - origin.z) <= RIFT_REGION_HALF_Z,
    );
}

/** Rift Fury plus Durgan's Scorn: the share his own damage grows by (kit hits
 *  here, his melee in hit_hook.ts). */
export function kitFuryMult(state: RiftBossKitState): number {
  const T = RIFT_KIT_TUNING;
  return (
    1 + state.furyStacks * T.softEnrage.dmgPerStack + state.scornStacks * T.duel.scornDmgPerStack
  );
}

/** The boss's damage line for kit hits: his rank multiplier times Rift Fury
 *  (and Scorn). */
export function kitDamageMult(boss: Entity, state: RiftBossKitState): number {
  return (boss.mechanicDamageMult ?? 1) * kitFuryMult(state);
}

/** Roll and land one kit hit. `capped` hits (nothing to step out of) can
 *  never one-shot from full health; dodgeable ones are not capped. One rng
 *  draw per call. */
export function kitHit(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  target: Entity,
  band: { min: number; max: number },
  school: Aura['school'],
  ability: string,
  capped: boolean,
): number {
  const raw = Math.round(ctx.rng.range(band.min, band.max) * kitDamageMult(boss, state));
  const amount = capped ? capRiftNonLethalMechanicDamage(raw, target.maxHp) : raw;
  return ctx.dealDamage(boss, target, amount, false, school, ability, 'hit', true);
}

export function addEffect(state: RiftBossKitState, effect: RiftKitEffectView): void {
  state.effects.push(effect);
  state.dirty = true;
}

export function nextEffectId(state: RiftBossKitState): number {
  state.nextEffectId += 1;
  return state.nextEffectId;
}

export function removeEffect(state: RiftBossKitState, id: number): void {
  const before = state.effects.length;
  state.effects = state.effects.filter((e) => e.id !== id);
  if (state.effects.length !== before) state.dirty = true;
}

/** The boss's own cast bar, named by the mechanic (the Starwake precedent:
 *  the client localizes the English name through the sim matcher). The kit
 *  drives it on its own clock; nothing pushes it back. */
export function setBossBar(boss: Entity, name: string, total: number, remaining: number): void {
  boss.castingAbility = name;
  boss.castTotal = total;
  boss.castRemaining = Math.max(0, remaining);
  boss.castTargetId = null;
  boss.channeling = false;
}

export function clearBossBar(boss: Entity, name?: string): void {
  if (name !== undefined && boss.castingAbility !== name) return;
  boss.castingAbility = null;
  boss.castTotal = 0;
  boss.castRemaining = 0;
  boss.castTargetId = null;
}

export function kitYell(ctx: SimContext, boss: Entity, text: string): void {
  emitMobYell(ctx, boss, text);
}

export function removeAuraById(ctx: SimContext, e: Entity, auraId: string): boolean {
  // Spliced in place: live references to the aura list stay valid.
  let removed = false;
  for (let i = e.auras.length - 1; i >= 0; i--) {
    if (e.auras[i].id !== auraId) continue;
    e.auras.splice(i, 1);
    removed = true;
  }
  if (!removed) return false;
  if (e.kind === 'player') ctx.recalcPlayer(e);
  return true;
}

/** The live room as a placement probe (placement.ts): the floor region, the
 *  rift's own colliders (walls, pillars, props) and the floor lift (the raised
 *  sanctum and its stairs). Read-only; draws no rng. */
export function kitFloorProbe(ctx: SimContext, inst: RiftInstance): FloorProbe {
  const floor = generateRiftFloor(inst.seed, inst.baseLevel, inst.floorIndex, inst.upgrade);
  const origin = riftInstanceOrigin(inst.slot, inst.floorIndex);
  return {
    open: (x, z, r) =>
      Math.abs(x - origin.x) <= RIFT_REGION_HALF_X - r &&
      Math.abs(z - origin.z) <= RIFT_REGION_HALF_Z - r &&
      !isBlocked(ctx.cfg.seed, x, z, r, false, undefined, ctx.riftCollisionToken),
    lift: (x, z) => riftLiftAt(floor, x - origin.x, z - origin.z),
  };
}
