// Ossenth, the Gravecaller (rift_boss_necro) in a ranked rift.
//   (a) Skeletal Curse: one DAMAGE DEALER becomes a skeleton and raises two
//       bonewalkers with them. The skeleton loses their spellbook and gets an
//       EXTRA ACTION bar instead: Claw (tears an add apart, or rakes Ossenth)
//       and Bone Wall (shields an ally). Nothing ends the form early.
//   (b) Grave Divide: half the room turns to bones and Grave Shades rise. The
//       bones half can only harm the shades, and may Burst back to flesh at the
//       price of healing Ossenth, more each time; the tank and the healer are
//       never bones together (necro_roles.ts).
//       The living half can only harm Ossenth, while the shades hunt the
//       living. Every 20 seconds the halves swap. A shade still standing at a
//       swap sinks into Ossenth and heals him, so the bones must finish their
//       window's shades before they become the living again.
//
// The divide is not a sides-of-the-room split: nobody moves anywhere, the two
// halves share one floor and the roles live on the players themselves, the
// bones half fights with the curse's own bar, and its failure feeds the boss
// rather than spilling adds across a line.

import { effectivePlayerAttackRange } from '../../combat/player_attack_reach';
import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';
import { partyFrameRole } from '../../party_role';
import type { SimContext } from '../../sim_context';
import { DT, type Entity, MELEE_RANGE } from '../../types';
import type { RiftInstance } from '../types';
import { curseTargets, type NecroRoles, necroRoles, pickDivideBones } from './necro_roles';
import { divideMaxBones, divideShadeCount, divideSkeletonCount } from './rules';
import {
  addEffect,
  kitPlayers,
  kitYell,
  nextEffectId,
  removeAuraById,
  removeEffect,
} from './shared';
import type { RiftBossKitState, RiftKitDivideView, RiftKitSkeletonView } from './types';

const SK = RIFT_KIT_TUNING.skeleton;
const DV = RIFT_KIT_TUNING.divide;
export const RIFT_GRAVE_SHADE_ID = 'rift_grave_shade';
const BONEWALKER_ID = 'rift_bonewalker';

function finishMechanic(state: RiftBossKitState): void {
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

function dist2(a: Entity, b: Entity): number {
  const dx = a.pos.x - b.pos.x;
  const dz = a.pos.z - b.pos.z;
  return dx * dx + dz * dz;
}

/** Raise `count` adds of `mobId` through the shared rift-scaled add spawn and
 *  return their ids (the kit keeps them to despawn at teardown). */
function raise(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  mobId: string,
  count: number,
) {
  if (count <= 0) return [];
  const before = boss.summonedIds.length;
  ctx.spawnBossAdds(boss, mobId, count);
  const ids = boss.summonedIds.slice(before);
  state.raisedIds.push(...ids);
  return ids;
}

function boneUp(ctx: SimContext, boss: Entity, p: Entity, mode: 'curse' | 'divide', sec: number) {
  const curse = mode === 'curse';
  ctx.applyAura(p, {
    id: curse ? RIFT_KIT_AURA.skeleton : RIFT_KIT_AURA.skeletonDivide,
    name: curse ? RIFT_KIT_NAMES.skeleton : RIFT_KIT_NAMES.divideSkeleton,
    kind: 'internal_cd',
    remaining: sec,
    duration: sec,
    value: 0,
    sourceId: boss.id,
    school: 'shadow',
    encounterOwned: true,
  });
  p.riftKitForm = mode;
  if (p.castingAbility !== null) ctx.cancelCast(p);
  p.autoAttack = false;
}

function boneDown(ctx: SimContext, p: Entity | undefined, mode: 'curse' | 'divide'): void {
  if (!p) return;
  removeAuraById(ctx, p, mode === 'curse' ? RIFT_KIT_AURA.skeleton : RIFT_KIT_AURA.skeletonDivide);
  if (p.riftKitForm === mode) p.riftKitForm = undefined;
}

function healBoss(ctx: SimContext, boss: Entity, amount: number): void {
  const heal = Math.min(boss.maxHp - boss.hp, Math.round(amount));
  if (heal <= 0) return;
  boss.hp += heal;
  ctx.emit({ type: 'heal', targetId: boss.id, amount: heal });
}

/** Everyone's role on his floor. The player he is on counts as the tank when no
 *  tank-spec player is here; with no such target, the top of the floor's threat. */
function roomRoles(ctx: SimContext, boss: Entity, players: readonly Entity[]): NecroRoles {
  let tankId = boss.aggroTargetId;
  if (!players.some((p) => p.id === tankId)) {
    tankId = null;
    let tankThreat = 0;
    for (const p of players) {
      const threat = boss.threat.get(p.id) ?? 0;
      if (threat > tankThreat) {
        tankThreat = threat;
        tankId = p.id;
      }
    }
  }
  const specs = players.map((p) => {
    const meta = ctx.players.get(p.id);
    const role = meta ? partyFrameRole(meta.talentMods.role, meta.cls, p.auras) : 'dps';
    return { id: p.id, role };
  });
  return necroRoles(specs, tankId);
}

export function startSkeleton(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
  solo: boolean,
): boolean {
  if (players.length === 0) return false;
  // Damage dealers only: the form cannot be ended early, so it must never take
  // the tank or the healer out of the fight.
  const pool = curseTargets(
    players.filter((p) => !p.riftKitForm).map((p) => p.id),
    roomRoles(ctx, boss, players),
    solo,
  );
  if (pool.length === 0) return false;
  const victimId = pool[ctx.rng.int(0, pool.length - 1)];
  const victim = players.find((p) => p.id === victimId) as Entity;
  boneUp(ctx, boss, victim, 'curse', SK.durationSec);
  raise(ctx, boss, state, BONEWALKER_ID, SK.adds);
  addEffect(state, {
    kind: 'skeleton',
    id: nextEffectId(state),
    phase: 'risen',
    mode: 'curse',
    targetId: victim.id,
    remaining: SK.durationSec,
    total: SK.durationSec,
  });
  state.busy = 'skeleton';
  ctx.emit({
    type: 'log',
    text: 'Your flesh falls away. Until the curse ends, use your bone bar: Claw the adds or wall an ally.',
    color: '#b8f5a8',
    pid: victim.id,
  });
  kitYell(ctx, boss, 'Shed that tiresome flesh.');
  return true;
}

export function startDivide(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  const free = players.filter((p) => !p.riftKitForm);
  if (free.length === 0) return false;
  const ids = free.map((p) => p.id);
  const bones = pickDivideBones(
    ids,
    divideSkeletonCount(free.length),
    roomRoles(ctx, boss, players),
    (lo, hi) => ctx.rng.int(lo, hi),
  );
  const living = ids.filter((id) => !bones.includes(id));
  state.divideBursts = 0;
  const view: RiftKitDivideView = {
    kind: 'divide',
    id: nextEffectId(state),
    phase: 'swap',
    window: 1,
    windows: DV.windows,
    skeletonIds: bones,
    livingIds: living,
    shadeIds: [],
    remaining: DV.windowSec,
    total: DV.windowSec,
  };
  openWindow(ctx, boss, state, view);
  addEffect(state, view);
  state.busy = 'divide';
  kitYell(ctx, boss, 'Half of you belong to me already.');
  return true;
}

function openWindow(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitDivideView,
): void {
  for (const id of e.skeletonIds) {
    const p = ctx.entities.get(id);
    if (p && !p.dead) boneUp(ctx, boss, p, 'divide', DV.windowSec);
  }
  const shades = raise(
    ctx,
    boss,
    state,
    RIFT_GRAVE_SHADE_ID,
    divideShadeCount(e.skeletonIds.length, DV.shadesBase, DV.shadesPerSkeleton),
  );
  for (const id of shades) {
    const shade = ctx.entities.get(id);
    if (shade) shade.riftKitShade = state.bossId;
  }
  e.shadeIds = shades;
}

/** A window closed: every shade still standing sinks into the boss and heals him. */
function closeWindow(ctx: SimContext, boss: Entity, state: RiftBossKitState, e: RiftKitDivideView) {
  let healed = 0;
  for (const id of e.shadeIds) {
    const shade = ctx.entities.get(id);
    if (!shade) continue;
    if (!shade.dead) healed += Math.round(boss.maxHp * DV.shadeHealShare);
    ctx.dropEntity(id);
  }
  state.raisedIds = state.raisedIds.filter((id) => !e.shadeIds.includes(id));
  e.shadeIds = [];
  if (healed > 0 && !boss.dead) {
    healBoss(ctx, boss, healed);
    ctx.emit({
      type: 'log',
      text: 'The Grave Shades sink into Ossenth and mend his bones.',
      color: '#b8f5a8',
      entityId: boss.id,
    });
  }
  for (const id of e.skeletonIds) boneDown(ctx, ctx.entities.get(id), 'divide');
}

function tickDivide(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitDivideView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase === 'swap' && e.total - e.remaining >= 1) {
    e.phase = 'split';
    state.dirty = true;
  }
  // The halves only count players still on the floor.
  const onFloor = (id: number) => players.some((p) => p.id === id);
  const keepBones = e.skeletonIds.filter(onFloor);
  const keepLiving = e.livingIds.filter(onFloor);
  if (keepBones.length !== e.skeletonIds.length || keepLiving.length !== e.livingIds.length) {
    for (const id of e.skeletonIds) if (!onFloor(id)) boneDown(ctx, ctx.entities.get(id), 'divide');
    e.skeletonIds = keepBones;
    e.livingIds = keepLiving;
    state.dirty = true;
  }
  const liveShades = e.shadeIds.filter((id) => {
    const s = ctx.entities.get(id);
    return s !== undefined && !s.dead;
  });
  if (liveShades.length !== e.shadeIds.length) {
    e.shadeIds = liveShades;
    state.dirty = true;
  }
  // The shades hunt the LIVING half (nearest first), never the bones.
  const living = players.filter((p) => !p.riftKitForm);
  for (const id of liveShades) {
    const shade = ctx.entities.get(id) as Entity;
    let best: Entity | null = null;
    let bestD = Infinity;
    for (const p of living) {
      const d = dist2(shade, p);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      shade.forcedTargetId = best.id;
      shade.forcedTargetTimer = 1;
      shade.aggroTargetId = best.id;
      shade.inCombat = true;
      if (shade.aiState === 'idle') shade.aiState = 'chase';
    }
  }
  if (e.remaining > 1e-6) return;
  const returned = state.divideReturned;
  state.divideReturned = undefined;
  closeWindow(ctx, boss, state, e);
  if (e.window >= e.windows) {
    removeEffect(state, e.id);
    finishMechanic(state);
    return;
  }
  // Swap: the living become the bones and the bones live again. A room past
  // five players still never walks more bones than a five-player group's
  // larger half (divideMaxBones); the rest stay living (rng, roster order).
  // Burst restores the living role immediately, but does not grant a second turn.
  const nextBones = pickDivideBones(
    e.livingIds.filter((id) => !returned?.includes(id)),
    divideMaxBones(),
    roomRoles(ctx, boss, players),
    (lo, hi) => ctx.rng.int(lo, hi),
  );
  const stayLiving = e.livingIds.filter((id) => !nextBones.includes(id));
  e.livingIds = [...e.skeletonIds, ...stayLiving].sort((a, b) => a - b);
  e.skeletonIds = nextBones;
  e.window += 1;
  e.phase = 'swap';
  e.remaining = DV.windowSec;
  e.total = DV.windowSec;
  openWindow(ctx, boss, state, e);
  state.dirty = true;
}

function tickSkeleton(
  ctx: SimContext,
  state: RiftBossKitState,
  e: RiftKitSkeletonView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase === 'ended') {
    if (e.remaining <= 1e-6) removeEffect(state, e.id);
    return;
  }
  const p = players.find((x) => x.id === e.targetId);
  const worn = p?.auras.some((a) => a.id === RIFT_KIT_AURA.skeleton) ?? false;
  if (!p || !worn || e.remaining <= 1e-6) {
    boneDown(ctx, ctx.entities.get(e.targetId), 'curse');
    e.phase = 'ended';
    e.remaining = 0.8;
    e.total = 0.8;
    state.dirty = true;
    if (state.busy === 'skeleton') finishMechanic(state);
  }
}

export function tickNecroEffects(
  ctx: SimContext,
  _inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'skeleton') tickSkeleton(ctx, state, e, players);
    else if (e.kind === 'divide') tickDivide(ctx, boss, state, e, players);
    else if (e.kind === 'boneAct') {
      e.remaining -= DT;
      if (e.remaining <= 1e-6) removeEffect(state, e.id);
    }
  }
}

// ---------------------------------------------------------------- the bone bar

/** The necro kit fight `p` is in, with its boss and floor roster. */
function necroFight(
  ctx: SimContext,
  p: Entity,
): { state: RiftBossKitState; boss: Entity; players: Entity[] } | null {
  for (const inst of ctx.riftInstances) {
    const state = inst.riftBossKit;
    if (!state || state.boss !== 'necro') continue;
    const players = kitPlayers(ctx, inst);
    if (!players.some((q) => q.id === p.id)) continue;
    const boss = ctx.entities.get(state.bossId);
    if (!boss || boss.dead) return null;
    return { state, boss, players };
  }
  return null;
}

function boneAct(
  state: RiftBossKitState,
  action: 'claw' | 'wall' | 'burst',
  sourceId: number,
  targetId: number,
): void {
  addEffect(state, {
    kind: 'boneAct',
    id: nextEffectId(state),
    action,
    sourceId,
    targetId,
    remaining: 0.6,
    total: 0.6,
  });
}

/** Claw: the targeted (or nearest) raised add within reach loses a big slice
 *  of its health. A Grave Divide skeleton can only claw shades. */
export function boneClaw(ctx: SimContext, p: Entity): boolean {
  const fight = necroFight(ctx, p);
  if (!fight) {
    ctx.error(p.id, 'That ability is not ready yet.');
    return false;
  }
  const { boss, state } = fight;
  const shadesOnly = p.riftKitForm === 'divide';
  const fits = (e: Entity | undefined): e is Entity =>
    e !== undefined &&
    !e.dead &&
    state.raisedIds.includes(e.id) &&
    (!shadesOnly || e.riftKitShade !== undefined) &&
    clawReaches(p, e);
  // The Skeletal Curse may rake Ossenth himself (a Grave Divide skeleton cannot
  // harm him): when he is the target, or when no add is in reach.
  const bossFits = !shadesOnly && !boss.dead && clawReaches(p, boss);
  let target: Entity | null = null;
  const chosen = p.targetId !== null ? ctx.entities.get(p.targetId) : undefined;
  if (fits(chosen)) target = chosen;
  else if (p.targetId === boss.id && bossFits) target = boss;
  else {
    let bestD = Infinity;
    for (const id of state.raisedIds) {
      const e = ctx.entities.get(id);
      if (!fits(e)) continue;
      const d = dist2(p, e);
      if (d < bestD || (d === bestD && target !== null && e.id < target.id)) {
        bestD = d;
        target = e;
      }
    }
    if (!target && bossFits) target = boss;
  }
  if (!target) {
    ctx.error(p.id, 'Out of range.');
    return false;
  }
  const share = target.id === boss.id ? SK.claw.bossMaxHpShare : SK.claw.addMaxHpShare;
  const amount = Math.max(1, Math.round(target.maxHp * share));
  ctx.dealDamage(p, target, amount, false, 'shadow', RIFT_KIT_NAMES.boneClaw, 'hit', true);
  boneAct(state, 'claw', p.id, target.id);
  return true;
}

/** Claw reach: its own range, or the player's melee reach on that body (a big
 *  boss is struck at the edge of his body, not his pivot), the larger. */
function clawReaches(p: Entity, e: Entity): boolean {
  const reach = Math.max(SK.claw.range, effectivePlayerAttackRange(e, MELEE_RANGE));
  return dist2(p, e) <= reach * reach;
}

/** Bone Wall: the targeted ally (else the most hurt one in range, the caster
 *  included) gains a bone shield sized from THEIR max health. */
export function boneWall(ctx: SimContext, p: Entity): boolean {
  const fight = necroFight(ctx, p);
  if (!fight) {
    ctx.error(p.id, 'That ability is not ready yet.');
    return false;
  }
  const r2 = SK.wall.range * SK.wall.range;
  const allies = fight.players.filter((q) => dist2(p, q) <= r2);
  let target = allies.find((q) => q.id === p.targetId) ?? null;
  if (!target) {
    for (const q of allies) {
      const frac = q.hp / Math.max(1, q.maxHp);
      const best = target ? target.hp / Math.max(1, target.maxHp) : Infinity;
      if (frac < best) target = q;
    }
  }
  if (!target) {
    ctx.error(p.id, 'Out of range.');
    return false;
  }
  removeAuraById(ctx, target, RIFT_KIT_AURA.boneWall);
  ctx.applyAura(target, {
    id: RIFT_KIT_AURA.boneWall,
    name: RIFT_KIT_NAMES.boneWall,
    kind: 'absorb',
    value: Math.round(target.maxHp * SK.wall.maxHpShare),
    remaining: SK.wall.durationSec,
    duration: SK.wall.durationSec,
    sourceId: p.id,
    school: 'shadow',
  });
  boneAct(fight.state, 'wall', p.id, target.id);
  return true;
}

/** Burst (Grave Divide only): back to flesh at once, from anywhere. The price is
 *  a mended boss: each Burst heals him, and each further one in the same Divide
 *  heals him more. The Skeletal Curse has no way out but its clock. */
export function boneBurst(ctx: SimContext, p: Entity): boolean {
  const fight = necroFight(ctx, p);
  if (!fight || p.riftKitForm !== 'divide') {
    ctx.error(p.id, 'That ability is not ready yet.');
    return false;
  }
  const { boss, state } = fight;
  const bursts = state.divideBursts ?? 0;
  healBoss(ctx, boss, boss.maxHp * (DV.burstHealShare + DV.burstHealStep * bursts));
  state.divideBursts = bursts + 1;
  boneAct(state, 'burst', p.id, p.id);
  const divide = state.effects.find(
    (effect): effect is RiftKitDivideView =>
      effect.kind === 'divide' && effect.skeletonIds.includes(p.id),
  );
  if (divide) {
    divide.skeletonIds = divide.skeletonIds.filter((id) => id !== p.id);
    state.divideReturned ??= [];
    state.divideReturned.push(p.id);
    divide.livingIds.push(p.id);
    divide.livingIds.sort((a, b) => a - b);
    state.dirty = true;
  }
  boneDown(ctx, p, 'divide');
  return true;
}

/** Hit rules while the bones walk (called from hit_hook.ts). Null = consumed. */
export function necroHitRule(
  attacker: Entity | null,
  target: Entity,
  ability: string | null,
): 'land' | 'consume' | null {
  // The shades never touch the bones half.
  if (attacker?.riftKitShade !== undefined) return target.riftKitForm ? 'consume' : null;
  if (attacker?.riftKitForm) {
    // A skeleton lands only its own bar: Claw (boneClaw picks a legal target:
    // the raised, or Ossenth for the curse).
    return ability === RIFT_KIT_NAMES.boneClaw ? 'land' : 'consume';
  }
  // The living cannot harm a shade.
  // (Their pets neither: a pet is a mob with an owner.)
  if (
    target.riftKitShade !== undefined &&
    (attacker?.kind === 'player' || (attacker?.ownerId ?? null) !== null)
  )
    return 'consume';
  return null;
}

/** Teardown: everyone gets their flesh back; the shades and adds go. */
export function clearNecro(ctx: SimContext, state: RiftBossKitState): void {
  if (state.boss !== 'necro') return;
  for (const e of state.effects) {
    if (e.kind === 'skeleton') boneDown(ctx, ctx.entities.get(e.targetId), 'curse');
    if (e.kind === 'divide')
      for (const id of e.skeletonIds) boneDown(ctx, ctx.entities.get(id), 'divide');
  }
  for (const id of state.raisedIds) {
    const e = ctx.entities.get(id);
    if (e && !e.dead) ctx.dropEntity(id);
  }
  state.raisedIds = [];
}
