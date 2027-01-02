// Tholaris's Mirror of the Self (rift_boss_arcane, slot a) in a ranked rift.
//
// He casts (his cast bar, a void rift opening beside every player), then a
// REFLECTION of each player (up to the five-player cap) steps out beside them:
// a mob on that player's own class body, named after them, hunting ONLY them
// with copies of their own attacks (reflection_rules.ts picks up to three from
// the live kit, so a healer's reflection throws their damage spells). Each
// reflection takes half damage from the player it copies and full damage from
// everyone else, so the group trades targets; alone, there is no one to trade
// with and the owner hits it at full damage. Tholaris keeps fighting as
// normal the whole time.
//
// A reflection still standing after `limitSec` COLLAPSES into its player: one
// heavy arcane hit (Tether Overload's band, capped below a one-shot from full
// health). The punishment lands on the player whose reflection survived, it
// is read off a visible countdown, and it never lengthens the fight (healing
// Tholaris instead would double-dip with the S-rank Rift Fury clock). A
// reflection whose player died or left the floor fades harmlessly.
//
// The kit drives every body (riftKitHold): the cast bars, the bolts and the
// hits on the sim clock, and its walk through the shared mob mover
// (ctx.moveToward: the room's walls, columns and props stop it like any rift
// mob). A ranged reflection only holds at range with a clear sight line; one
// pinned on geometry with no way round for `stuckSec` sinks into a void rift
// and steps out again beside its player (never through the wall). Rng: the roster pick when more than five
// stand in the room (at the start) and one damage roll per landed attack.

import { RIFT_KIT_NAMES, RIFT_KIT_TUNING } from '../../content/rift/rift_boss_kit_tuning';
import { riftVoidReflectionTemplate } from '../../content/rift/void_reflections';
import { MOBS } from '../../data';
import { createMob } from '../../entity';
import type { SimContext } from '../../sim_context';
import { DT, type Entity, type PlayerClass } from '../../types';
import { riftFx } from '../fx';
import { capRiftNonLethalMechanicDamage } from '../ranks';
import type { RiftInstance } from '../types';
import { reflectionSpot } from './placement';
import {
  type ReflectionAttack,
  reflectionAttacksFor,
  reflectionCastWeight,
  reflectionFightsInMelee,
  reflectionHitMult,
  reflectionStep,
  reflectionStuckClock,
  reflectionTravelSec,
} from './reflection_rules';
import { kitGroupSize, riftKitCadence } from './rules';
import {
  addEffect,
  clearBossBar,
  kitDamageMult,
  kitFloorProbe,
  kitPlayers,
  kitYell,
  nextEffectId,
  removeEffect,
  setBossBar,
} from './shared';
import type { RiftBossKitState, RiftKitReflectionBook, RiftKitReflectionView } from './types';

const RF = RIFT_KIT_TUNING.reflections;

/** The attack a reflection falls back on when its player's kit has none. */
const FALLBACK_ATTACK: ReflectionAttack = {
  name: RIFT_KIT_NAMES.reflectionBlow,
  abilityId: null,
  school: 'arcane',
  melee: true,
  castSec: 0,
};

/** The English name a reflection wears (re-localized on the client:
 *  ui/rift_boss_alias_name.ts). */
export function reflectionName(playerName: string): string {
  return `Reflection of ${playerName}`;
}

function liveReflections(state: RiftBossKitState): RiftKitReflectionView[] {
  return state.effects.filter(
    (e): e is RiftKitReflectionView =>
      e.kind === 'reflection' && (e.phase === 'summon' || e.phase === 'hunt'),
  );
}

/** Start Mirror of the Self (busy). False when nobody is in the room. */
export function startReflections(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length === 0) return false;
  // Five at most (kitGroupSize): a raid-size party sees five, picked by rng.
  const pool = [...players];
  const chosen: Entity[] = [];
  const cap = kitGroupSize(players.length);
  while (chosen.length < cap && pool.length > 0) {
    const i = pool.length > cap - chosen.length ? ctx.rng.int(0, pool.length - 1) : 0;
    chosen.push(pool.splice(i, 1)[0]);
  }
  chosen.sort((a, b) => a.id - b.id);
  const probe = kitFloorProbe(ctx, inst);
  for (const p of chosen) {
    const at = reflectionSpot(probe, p.pos, boss.pos, RF.spawnDist, 0.6);
    addEffect(state, {
      kind: 'reflection',
      id: nextEffectId(state),
      phase: 'summon',
      ownerId: p.id,
      entityId: null,
      x: at.x,
      z: at.z,
      remaining: RF.summonSec,
      total: RF.summonSec,
    });
  }
  setBossBar(boss, RIFT_KIT_NAMES.selfMirror, RF.summonSec, RF.summonSec);
  state.busy = 'reflections';
  kitYell(ctx, boss, 'Face the void within you.');
  return true;
}

function bodyOf(owner: Entity): 'male' | 'female' {
  return owner.modularAppearance?.gender === 'female' ? 'female' : 'male';
}

/** The reflection steps out: a held mob on its player's class body. */
function stepOut(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitReflectionView,
  owner: Entity,
  solo: boolean,
): boolean {
  const meta = ctx.players.get(owner.id);
  const template = MOBS[riftVoidReflectionTemplate(owner.templateId as PlayerClass, bodyOf(owner))];
  if (!meta || !template) return false;
  const mob = createMob(ctx.nextId++, template, boss.level, ctx.groundPos(e.x, e.z));
  mob.name = reflectionName(owner.name);
  mob.scale = owner.scale;
  mob.maxHp = Math.max(1, Math.round(boss.maxHp * RF.healthShare));
  mob.hp = mob.maxHp;
  mob.inCombat = true;
  mob.summonedAdd = true;
  mob.riftKitHold = true;
  mob.riftKitReflectionOf = owner.id;
  mob.facing = Math.atan2(owner.pos.x - e.x, owner.pos.z - e.z);
  mob.prevFacing = mob.facing;
  ctx.addEntity(mob);
  boss.summonedIds.push(mob.id);
  inst.mobIds.push(mob.id);
  const attacks = reflectionAttacksFor(meta.known, RF.maxCastSec, FALLBACK_ATTACK);
  state.reflections.set(e.id, {
    attacks,
    melee: reflectionFightsInMelee(attacks),
    next: 0,
    attackIn: RF.firstAttackSec,
    casting: null,
    bolts: [],
    stuck: 0,
    bestDist: Math.hypot(owner.pos.x - mob.pos.x, owner.pos.z - mob.pos.z),
  });
  e.entityId = mob.id;
  // The personal line each player reads as their reflection steps out.
  if (solo) {
    ctx.emit({
      type: 'log',
      text: 'Your reflection steps out of the void beside you. Strike it down before it collapses into you!',
      color: '#c39bff',
      pid: owner.id,
    });
  } else {
    ctx.emit({
      type: 'log',
      text: 'Your reflection steps out of the void beside you. It takes half damage from you: trade targets with your allies!',
      color: '#c39bff',
      pid: owner.id,
    });
  }
  return true;
}

/** Take a reflection's body off the floor (killed, collapsed, faded, teardown). */
function dropReflection(
  ctx: SimContext,
  inst: RiftInstance | null,
  boss: Entity | undefined,
  id: number,
): void {
  // Whoever was attacking it is left targeting nothing, never a removed entity.
  for (const meta of ctx.players.values()) {
    const player = ctx.entities.get(meta.entityId);
    if (player && player.targetId === id) player.targetId = null;
  }
  if (ctx.entities.has(id)) ctx.dropEntity(id);
  if (inst) inst.mobIds = inst.mobIds.filter((x) => x !== id);
  if (boss) boss.summonedIds = boss.summonedIds.filter((x) => x !== id);
}

function end(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitReflectionView,
  phase: 'shatter' | 'collapse' | 'fade',
): void {
  if (e.entityId !== null) {
    const mob = ctx.entities.get(e.entityId);
    if (mob) {
      e.x = mob.pos.x;
      e.z = mob.pos.z;
    }
    dropReflection(ctx, inst, boss, e.entityId);
  }
  state.reflections.delete(e.id);
  e.phase = phase;
  e.remaining = RF.endSec;
  e.total = RF.endSec;
  state.dirty = true;
}

/** One copied attack lands on its player. Capped: there is nothing to step
 *  out of, so it is never a one-shot. One rng draw. */
function land(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  mob: Entity,
  owner: Entity,
  attack: ReflectionAttack,
): void {
  const raw = Math.round(
    ctx.rng.range(RF.min, RF.max) *
      reflectionCastWeight(attack.castSec, RF.castBonus) *
      kitDamageMult(boss, state),
  );
  ctx.dealDamage(
    mob,
    owner,
    capRiftNonLethalMechanicDamage(raw, owner.maxHp),
    false,
    attack.school,
    attack.name,
    'hit',
    true,
    undefined,
    true,
    false,
    false,
    attack.abilityId,
  );
}

function clearCastBar(mob: Entity): void {
  mob.castingAbility = null;
  mob.castTotal = 0;
  mob.castRemaining = 0;
  mob.castTargetId = null;
}

/** The attack leaves the reflection: a blow lands now, a bolt flies. */
function release(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  book: RiftKitReflectionBook,
  mob: Entity,
  owner: Entity,
  index: number,
): void {
  const attack = book.attacks[index];
  book.attackIn = riftKitCadence(RF.attackEverySec, state.budget);
  if (attack.melee) {
    land(ctx, boss, state, mob, owner, attack);
    return;
  }
  ctx.emit({
    type: 'spellfx',
    sourceId: mob.id,
    targetId: owner.id,
    school: attack.school,
    fx: 'projectile',
  });
  const dist = Math.hypot(owner.pos.x - mob.pos.x, owner.pos.z - mob.pos.z);
  book.bolts.push({
    attack: index,
    landIn: reflectionTravelSec(dist, RF.boltSpeed, RF.maxTravelSec),
  });
}

/** Pinned on geometry with no way round: it sinks into a void rift and steps
 *  out of another beside its player (the summon's own spot rule, so open
 *  floor in sight of them), never through the wall. Draws no rng. */
function rejoin(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  book: RiftKitReflectionBook,
  mob: Entity,
  owner: Entity,
): void {
  riftFx(ctx, mob.pos.x, mob.pos.z, 'arcane', 'nova');
  const at = reflectionSpot(kitFloorProbe(ctx, inst), owner.pos, boss.pos, RF.spawnDist, 0.6);
  const g = ctx.groundPos(at.x, at.z);
  mob.pos = { x: g.x, y: g.y, z: g.z };
  mob.prevPos = { ...mob.pos };
  riftFx(ctx, g.x, g.z, 'arcane', 'nova');
  book.stuck = 0;
  book.bestDist = Math.hypot(owner.pos.x - g.x, owner.pos.z - g.z);
}

function fight(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  book: RiftKitReflectionBook,
  mob: Entity,
  owner: Entity,
): void {
  // Bolts in flight land on arrival.
  for (let i = book.bolts.length - 1; i >= 0; i--) {
    const bolt = book.bolts[i];
    bolt.landIn -= DT;
    if (bolt.landIn > 1e-6) continue;
    book.bolts.splice(i, 1);
    land(ctx, boss, state, mob, owner, book.attacks[bolt.attack]);
  }
  // Walk toward its player through the shared mob mover: walls, columns and
  // props stop it (it slides round what it can). A ranged copy holds at range
  // only while it can see its player; walled off, it closes like a melee one.
  const sees = book.melee || ctx.hasLineOfSight(mob, owner);
  const reach = book.melee || !sees ? RF.meleeReach : RF.rangedReach;
  let dist = Math.hypot(owner.pos.x - mob.pos.x, owner.pos.z - mob.pos.z);
  const inReach = dist <= reach + 0.05;
  if (!inReach && book.casting === null) {
    const goal = reflectionStep(mob.pos, owner.pos, reach, dist);
    ctx.moveToward(mob, { x: goal.x, y: owner.pos.y, z: goal.z }, RF.moveSpeed);
    dist = Math.hypot(owner.pos.x - mob.pos.x, owner.pos.z - mob.pos.z);
    const clock = reflectionStuckClock(book, dist, false, RF.stuckProgress, DT);
    book.stuck = clock.stuck;
    book.bestDist = clock.bestDist;
    if (book.stuck >= RF.stuckSec - 1e-6) {
      rejoin(ctx, inst, boss, book, mob, owner);
      dist = Math.hypot(owner.pos.x - mob.pos.x, owner.pos.z - mob.pos.z);
    }
  } else if (inReach) {
    book.stuck = 0;
    book.bestDist = dist;
  }
  mob.facing = Math.atan2(owner.pos.x - mob.pos.x, owner.pos.z - mob.pos.z);
  if (book.casting) {
    const attack = book.attacks[book.casting.attack];
    // An interrupt (or anything else) cleared its cast bar: the cast is lost.
    if (mob.castingAbility !== attack.name) {
      book.casting = null;
      book.attackIn = 1;
      return;
    }
    book.casting.left -= DT;
    mob.castRemaining = Math.max(0, book.casting.left);
    if (book.casting.left > 1e-6) return;
    const index = book.casting.attack;
    book.casting = null;
    clearCastBar(mob);
    ctx.emit({ type: 'castStop', entityId: mob.id, success: true });
    release(ctx, boss, state, book, mob, owner, index);
    return;
  }
  book.attackIn -= DT;
  if (book.attackIn > 1e-6) return;
  if (!sees || dist > reach + (book.melee ? 1.3 : 19)) return;
  const index = book.next;
  book.next = (book.next + 1) % book.attacks.length;
  const attack = book.attacks[index];
  if (attack.castSec <= 0) {
    release(ctx, boss, state, book, mob, owner, index);
    return;
  }
  mob.castingAbility = attack.name;
  mob.castTotal = attack.castSec;
  mob.castRemaining = attack.castSec;
  mob.castTargetId = owner.id;
  mob.channeling = false;
  ctx.emit({ type: 'castStart', entityId: mob.id, ability: attack.name, time: attack.castSec });
  book.casting = { attack: index, left: attack.castSec };
}

function tickOne(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitReflectionView,
  players: readonly Entity[],
): void {
  const owner = players.find((p) => p.id === e.ownerId);
  if (e.phase === 'summon') {
    e.remaining -= DT;
    if (e.remaining > 1e-6) return;
    if (!owner || !stepOut(ctx, inst, boss, state, e, owner, players.length <= 1)) {
      removeEffect(state, e.id);
      return;
    }
    e.phase = 'hunt';
    e.remaining = RF.limitSec;
    e.total = RF.limitSec;
    state.dirty = true;
    return;
  }
  if (e.phase === 'hunt') {
    const mob = e.entityId !== null ? ctx.entities.get(e.entityId) : undefined;
    if (!mob || mob.dead || mob.hp <= 0) {
      end(ctx, inst, boss, state, e, 'shatter');
      return;
    }
    if (!owner) {
      end(ctx, inst, boss, state, e, 'fade');
      return;
    }
    e.x = mob.pos.x;
    e.z = mob.pos.z;
    e.remaining -= DT;
    if (e.remaining <= 1e-6) {
      // Not killed in time: it collapses into its player. Capped twice: here
      // on the roll, and again on the FINAL amount after every damage-taken
      // amp (reflectionCollapseFinalCap, through hit_hook.ts).
      const raw = Math.round(
        ctx.rng.range(RF.collapse.min, RF.collapse.max) * kitDamageMult(boss, state),
      );
      ctx.dealDamage(
        mob,
        owner,
        capRiftNonLethalMechanicDamage(raw, owner.maxHp),
        false,
        'arcane',
        RIFT_KIT_NAMES.reflectionCollapse,
        'hit',
        true,
      );
      end(ctx, inst, boss, state, e, 'collapse');
      return;
    }
    const book = state.reflections.get(e.id);
    if (book) fight(ctx, inst, boss, state, book, mob, owner);
    return;
  }
  e.remaining -= DT;
  if (e.remaining <= 1e-6) removeEffect(state, e.id);
}

/** Per tick: every reflection, then his cast bar, then the busy gate. */
export function tickReflections(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'reflection') tickOne(ctx, inst, boss, state, e, players);
  }
  const summoning = state.effects.find(
    (e): e is RiftKitReflectionView => e.kind === 'reflection' && e.phase === 'summon',
  );
  if (summoning) setBossBar(boss, RIFT_KIT_NAMES.selfMirror, summoning.total, summoning.remaining);
  else clearBossBar(boss, RIFT_KIT_NAMES.selfMirror);
  if (state.busy === 'reflections' && liveReflections(state).length === 0) {
    state.busy = null;
    state.spacing = RIFT_KIT_TUNING.spacingSec;
  }
}

/** The hit hook's rule (hit_hook.ts): a player's own reflection takes
 *  `ownDamageMult` from them while someone else is in the room to trade with. */
export function reflectionHitScale(
  ctx: SimContext,
  attacker: Entity | null,
  target: Entity,
  amount: number,
): number {
  const ownerId = target.riftKitReflectionOf;
  if (ownerId === undefined || !attacker || attacker.kind !== 'player') return amount;
  if (attacker.id !== ownerId) return amount;
  const inst = ctx.riftInstances.find((i) => i.mobIds.includes(target.id));
  const living = inst ? kitPlayers(ctx, inst).length : 1;
  return amount * reflectionHitMult(attacker.id, ownerId, living, RF.ownDamageMult);
}

/** Teardown: every reflection leaves the floor with the fight. */
export function clearReflections(
  ctx: SimContext,
  boss: Entity | undefined,
  state: RiftBossKitState,
): void {
  const inst = ctx.riftInstances.find((i) => i.riftBossKit === state) ?? null;
  for (const e of state.effects) {
    if (e.kind !== 'reflection' || e.entityId === null) continue;
    dropReflection(ctx, inst, boss, e.entityId);
    e.entityId = null;
  }
  state.reflections.clear();
  if (boss) clearBossBar(boss, RIFT_KIT_NAMES.selfMirror);
}

/** The late hit hook's rule (hit_hook.ts riftKitFinalHitCap): a reflection's
 *  collapse into its own player never lands past the non-lethal cap of their
 *  max health, whatever Spell Vulnerability or damage-taken debuff they wear.
 *  Every other hit a reflection lands is returned untouched. */
export function reflectionCollapseFinalCap(
  source: Entity,
  target: Entity,
  amount: number,
  ability: string | null,
): number {
  if (source.riftKitReflectionOf !== target.id) return amount;
  if (ability !== RIFT_KIT_NAMES.reflectionCollapse) return amount;
  return capRiftNonLethalMechanicDamage(amount, target.maxHp);
}
