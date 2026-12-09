// Tholaris, the Voidseer (rift_boss_arcane) in a ranked rift.
//   (a) Mirror of the Void: he splits into four (himself plus three copies)
//       standing round the room. Only he takes damage; he carries a subtle tell
//       (the renderer draws it from `realId`), and a hit on a copy lashes back
//       at its attacker. Strip a slice of his health while they stand and they
//       shatter harmlessly; fail and they burst on everyone.
//   (b) Void Mirror: a short cast, then a few seconds of reflected spells.
//       Direct spell hits bounce back into their casters; stop casting.
//   (c) Void Shards (B and up, with the reflect): telegraphed shards fall from the
//       ceiling, one near each of a few players and the rest spread across the
//       room, never closer than `minSpacing` to each other, so there are
//       always real gaps to stand in.

import { RIFT_KIT_NAMES, RIFT_KIT_TUNING } from '../../content/rift/rift_boss_kit_tuning';
import { MOBS } from '../../data';
import { createMob } from '../../entity';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { roomCornerAnchors, spacedSpots } from './placement';
import { mirrorFound, reflectedAmount, voidShardCount } from './rules';
import {
  addEffect,
  clearBossBar,
  kitDamageMult,
  kitFloorProbe,
  kitHit,
  kitYell,
  nextEffectId,
  removeEffect,
  setBossBar,
} from './shared';
import type {
  RiftBossKitState,
  RiftKitMirrorView,
  RiftKitReflectView,
  RiftKitShardView,
} from './types';

const M = RIFT_KIT_TUNING.mirror;
const R = RIFT_KIT_TUNING.reflect;
const S = RIFT_KIT_TUNING.voidShards;

function finishMechanic(state: RiftBossKitState): void {
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

function dropCopies(ctx: SimContext, ids: readonly number[]): void {
  for (const id of ids) if (ctx.entities.has(id)) ctx.dropEntity(id);
}

export function startMirror(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
): void {
  const template = MOBS[boss.templateId];
  if (!template) return;
  // One standing point per corner of the room (the copies spread right out:
  // finding him means looking round the whole room, not one tight ring).
  const probe = kitFloorProbe(ctx, inst);
  const anchors = roomCornerAnchors(probe, boss.pos, probe.lift(boss.pos.x, boss.pos.z), {
    bodyRadius: 1,
    inset: M.cornerInset,
    maxReach: M.cornerMaxReach,
    minReach: M.cornerMinReach,
  }).slice(0, M.copies + 1);
  const realSlot = ctx.rng.int(0, anchors.length - 1);
  const center = {
    x: anchors.reduce((s, a) => s + a.x, 0) / anchors.length,
    z: anchors.reduce((s, a) => s + a.z, 0) / anchors.length,
  };
  const copyIds: number[] = [];
  anchors.forEach((at, slot) => {
    if (slot === realSlot) return;
    const copy = createMob(ctx.nextId++, template, boss.level, ctx.groundPos(at.x, at.z));
    copy.name = boss.name;
    copy.color = boss.color;
    copy.scale = boss.scale;
    copy.maxHp = boss.maxHp;
    copy.hp = boss.hp;
    copy.inCombat = true;
    copy.riftKitHold = true;
    copy.riftKitCopyOf = boss.id;
    copy.facing = Math.atan2(center.x - at.x, center.z - at.z);
    copy.prevFacing = copy.facing;
    ctx.addEntity(copy);
    copyIds.push(copy.id);
  });
  const home = anchors[realSlot];
  const ground = ctx.groundPos(home.x, home.z);
  boss.pos.x = ground.x;
  boss.pos.z = ground.z;
  boss.pos.y = ground.y;
  boss.prevPos = { ...boss.pos };
  boss.facing = Math.atan2(center.x - home.x, center.z - home.z);
  boss.riftKitHold = true;
  state.mirrorHpAtStart = boss.hp;
  state.mirrorCooldowns.clear();
  addEffect(state, {
    kind: 'mirror',
    id: nextEffectId(state),
    phase: 'gather',
    realId: boss.id,
    copyIds,
    remaining: M.gatherSec,
    total: M.gatherSec,
  });
  setBossBar(boss, RIFT_KIT_NAMES.mirror, M.gatherSec + M.activeSec, M.gatherSec + M.activeSec);
  state.busy = 'mirror';
  kitYell(ctx, boss, 'Which of us is real?');
}

export function startReflect(ctx: SimContext, boss: Entity, state: RiftBossKitState): void {
  addEffect(state, {
    kind: 'reflect',
    id: nextEffectId(state),
    phase: 'windup',
    bossId: boss.id,
    remaining: R.windupSec,
    total: R.windupSec,
  });
  setBossBar(boss, RIFT_KIT_NAMES.reflect, R.windupSec, R.windupSec);
  state.busy = 'reflect';
  kitYell(ctx, boss, 'Your magic is mine.');
}

/** One volley: one shard near each of up to `count` players (rng order), the
 *  rest spread over the room, every pair at least `minSpacing` apart. Not a
 *  busy mechanic: it falls on top of whatever else is happening (A and S). */
export function startVoidShards(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  if (players.length === 0) return;
  const count = voidShardCount(players.length, S.baseCount, S.maxCount);
  const pool = [...players];
  const anchors: { x: number; z: number }[] = [];
  // At most every other shard on a player: the rest spread the room.
  while (anchors.length < Math.ceil(count / 2) && pool.length > 0) {
    const p = pool.splice(ctx.rng.int(0, pool.length - 1), 1)[0];
    anchors.push({ x: p.pos.x, z: p.pos.z });
  }
  const probe = kitFloorProbe(ctx, inst);
  const spots = spacedSpots((lo, hi) => ctx.rng.range(lo, hi), probe, {
    center: { x: boss.pos.x, z: boss.pos.z },
    anchors,
    count,
    scatter: S.scatter,
    fieldRadius: S.fieldRadius,
    minSpacing: S.minSpacing,
    radius: S.radius,
    refLift: probe.lift(boss.pos.x, boss.pos.z),
    attempts: 10,
  });
  for (const at of spots) {
    addEffect(state, {
      kind: 'shard',
      id: nextEffectId(state),
      phase: 'falling',
      x: at.x,
      z: at.z,
      radius: S.radius,
      remaining: S.fallSec,
      total: S.fallSec,
    });
  }
}

/** The copies wear his health bar AND his cast bar exactly, so neither the
 *  unit frames nor the nameplates are a tell (only the subtle VFX glint is). */
function wearBossFrame(ctx: SimContext, boss: Entity, e: RiftKitMirrorView): void {
  for (const id of e.copyIds) {
    const copy = ctx.entities.get(id);
    if (!copy) continue;
    copy.maxHp = boss.maxHp;
    copy.hp = Math.max(1, boss.hp);
    copy.castingAbility = boss.castingAbility;
    copy.castTotal = boss.castTotal;
    copy.castRemaining = boss.castRemaining;
    copy.castTargetId = null;
    copy.channeling = false;
  }
}

function tickMirror(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitMirrorView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase === 'gather') {
    setBossBar(boss, RIFT_KIT_NAMES.mirror, M.gatherSec + M.activeSec, e.remaining + M.activeSec);
    wearBossFrame(ctx, boss, e);
    if (e.remaining > 1e-6) return;
    e.phase = 'active';
    e.remaining = M.activeSec;
    e.total = M.activeSec;
    state.dirty = true;
    return;
  }
  if (e.phase === 'active') {
    setBossBar(boss, RIFT_KIT_NAMES.mirror, M.gatherSec + M.activeSec, e.remaining);
    wearBossFrame(ctx, boss, e);
    const found = mirrorFound(state.mirrorHpAtStart, boss.hp, boss.maxHp, M.breakFraction);
    if (!found && e.remaining > 1e-6) return;
    if (!found) {
      for (const p of players) {
        kitHit(ctx, boss, state, p, M.shatter, 'arcane', RIFT_KIT_NAMES.mirrorShatter, true);
      }
    }
    dropCopies(ctx, e.copyIds);
    clearBossBar(boss, RIFT_KIT_NAMES.mirror);
    boss.riftKitHold = false;
    e.phase = found ? 'broken' : 'shatter';
    e.remaining = 0.9;
    e.total = 0.9;
    state.dirty = true;
    finishMechanic(state);
    return;
  }
  if (e.remaining <= 1e-6) removeEffect(state, e.id);
}

function tickReflect(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitReflectView,
) {
  e.remaining -= DT;
  if (e.phase === 'windup') {
    setBossBar(boss, RIFT_KIT_NAMES.reflect, e.total, e.remaining);
    if (e.remaining > 1e-6) return;
    clearBossBar(boss, RIFT_KIT_NAMES.reflect);
    e.phase = 'active';
    e.remaining = R.activeSec;
    e.total = R.activeSec;
    state.dirty = true;
    ctx.emit({
      type: 'log',
      text: 'Tholaris raises a Void Mirror. Stop casting!',
      color: '#c39bff',
      entityId: boss.id,
    });
    return;
  }
  if (e.remaining > 1e-6) return;
  removeEffect(state, e.id);
  finishMechanic(state);
}

function tickShard(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitShardView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.remaining > 1e-6) return;
  if (e.phase === 'impact') {
    removeEffect(state, e.id);
    return;
  }
  const r2 = e.radius * e.radius;
  for (const p of players) {
    const dx = p.pos.x - e.x;
    const dz = p.pos.z - e.z;
    // Dodgeable (a telegraphed circle), so not capped.
    if (dx * dx + dz * dz <= r2)
      kitHit(ctx, boss, state, p, S, 'arcane', RIFT_KIT_NAMES.voidShards, false);
  }
  e.phase = 'impact';
  e.remaining = 0.7;
  e.total = 0.7;
  state.dirty = true;
}

export function tickArcaneEffects(
  ctx: SimContext,
  _inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'mirror') tickMirror(ctx, boss, state, e, players);
    else if (e.kind === 'reflect') tickReflect(ctx, boss, state, e);
    else if (e.kind === 'shard') tickShard(ctx, boss, state, e, players);
    else if (e.kind === 'reflectHit') {
      e.remaining -= DT;
      if (e.remaining <= 1e-6) removeEffect(state, e.id);
    }
  }
}

/** The reflect shield is up right now (hit hook reads it). */
export function reflectActive(state: RiftBossKitState): boolean {
  return state.effects.some((e) => e.kind === 'reflect' && e.phase === 'active');
}

/** A direct spell hit on a shielded Tholaris: bounce it into the caster. */
export function reflectSpell(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  caster: Entity,
  amount: number,
  school: string,
): void {
  const back = reflectedAmount(
    amount * (1 + state.furyStacks * RIFT_KIT_TUNING.softEnrage.dmgPerStack),
    R.share,
    caster.maxHp,
    R.capOfCasterMaxHp,
  );
  addEffect(state, {
    kind: 'reflectHit',
    id: nextEffectId(state),
    bossId: boss.id,
    casterId: caster.id,
    remaining: 0.5,
    total: 0.5,
  });
  ctx.dealDamage(boss, caster, back, false, school, RIFT_KIT_NAMES.reflected, 'hit', true);
}

/** A hit landed on a copy: nothing on the copy, a lash on the attacker. */
export function copyBacklash(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  attacker: Entity,
): void {
  const ready = state.mirrorCooldowns.get(attacker.id) ?? 0;
  if (ready > state.combatSec) return;
  state.mirrorCooldowns.set(attacker.id, state.combatSec + M.backlash.cooldownSec);
  // Never a one-shot: a wrong guess stings, it does not kill.
  const raw = Math.round(
    ctx.rng.range(M.backlash.min, M.backlash.max) * kitDamageMult(boss, state),
  );
  const amount = Math.min(raw, Math.floor(attacker.maxHp * 0.5));
  ctx.dealDamage(
    boss,
    attacker,
    amount,
    false,
    'arcane',
    RIFT_KIT_NAMES.mirrorBacklash,
    'hit',
    true,
  );
}

export function clearArcane(ctx: SimContext, boss: Entity | undefined, state: RiftBossKitState) {
  for (const e of state.effects) if (e.kind === 'mirror') dropCopies(ctx, e.copyIds);
  if (boss) {
    boss.riftKitHold = false;
    clearBossBar(boss, RIFT_KIT_NAMES.mirror);
    clearBossBar(boss, RIFT_KIT_NAMES.reflect);
  }
}
