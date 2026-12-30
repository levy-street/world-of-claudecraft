// Krellun's Abyssal Tentacles (rift_boss_tide, B+) in a ranked rift: they
// burst up from the floor at telegraphed spots (one under a player, the rest
// across the room), and then STAND until the party kills them, lashing the
// nearest player in reach every few seconds. The Buried Hoard tentacles'
// rhythm (hoard_tentacles.ts: a real mob the party cuts down, an attack clock
// per tentacle), sized for a rift room and riding the kit's own view.
//
// Each tentacle is one 'tentacle' effect ('warn' -> 'slam' the burst ->
// 'stand' -> 'sink' once killed) plus a killable mob (the hoard's own
// tentacle template, so the same trunk stands under the arm the renderer
// draws). A lash is its own 'tentacleLash' effect: a telegraphed circle on
// where the target stood, then the hit. Rng: drawn only where the set rises.

import { riftBossAliasName } from '../../content/rift/rift_boss_aliases';
import { RIFT_KIT_NAMES, RIFT_KIT_TUNING } from '../../content/rift/rift_boss_kit_tuning';
import { MOBS } from '../../data';
import { createMob } from '../../entity';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import { HOARD_TENTACLE_TEMPLATE } from '../hoard_tentacles_core';
import type { RiftInstance } from '../types';
import { farFromAll, spacedSpots } from './placement';
import { kitGroupSize, riftKitCadence } from './rules';
import { addEffect, kitFloorProbe, kitHit, nextEffectId, removeEffect } from './shared';
import type { RiftBossKitState, RiftKitTentacleLashView, RiftKitTentacleView } from './types';

const TN = RIFT_KIT_TUNING.tentacles;

/** The tentacles still in the room (rising, up, or standing). */
function liveTentacles(state: RiftBossKitState): RiftKitTentacleView[] {
  return state.effects.filter(
    (e): e is RiftKitTentacleView => e.kind === 'tentacle' && e.phase !== 'sink',
  );
}

/** How many may stand at once for this many players. */
export function tentacleCap(players: number): number {
  return Math.min(TN.maxCount, TN.count + Math.floor(kitGroupSize(players) / 2));
}

/** Raise tentacles up to the standing cap (B+, not busy). True when the
 *  clock may wait a full interval (raised some, or the room is already full);
 *  false retries shortly (no legal spot this time). */
export function startTentacles(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length === 0) return false;
  const live = liveTentacles(state);
  const want = tentacleCap(players.length) - live.length;
  if (want <= 0) return true;
  const probe = kitFloorProbe(ctx, inst);
  const refLift = probe.lift(boss.pos.x, boss.pos.z);
  // One under a player (rng pick), the rest anywhere in the room.
  const p = players[ctx.rng.int(0, players.length - 1)];
  const anchors = [{ x: p.pos.x, z: p.pos.z }];
  const spots = spacedSpots((lo, hi) => ctx.rng.range(lo, hi), probe, {
    center: { x: boss.pos.x, z: boss.pos.z },
    anchors,
    count: want,
    scatter: 1.5,
    fieldRadius: TN.fieldRadius,
    minSpacing: TN.minSpacing,
    radius: TN.radius,
    refLift,
    attempts: 8,
  }).filter((at) => farFromAll(at, live, TN.minSpacing));
  for (const at of spots) {
    addEffect(state, {
      kind: 'tentacle',
      id: nextEffectId(state),
      phase: 'warn',
      x: at.x,
      z: at.z,
      radius: TN.radius,
      entityId: null,
      remaining: TN.warnSec,
      total: TN.warnSec,
    });
  }
  return spots.length > 0;
}

/** The burst: hit whoever stands on the spot, then the tentacle is a mob. */
function erupt(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitTentacleView,
  players: readonly Entity[],
): void {
  const r2 = e.radius * e.radius;
  for (const p of players) {
    const dx = p.pos.x - e.x;
    const dz = p.pos.z - e.z;
    // Dodgeable (a telegraphed circle), so not capped.
    if (dx * dx + dz * dz <= r2)
      kitHit(ctx, boss, state, p, TN, 'shadow', RIFT_KIT_NAMES.tentacle, false);
  }
  const template = MOBS[HOARD_TENTACLE_TEMPLATE];
  if (!template) return;
  const mob = createMob(ctx.nextId++, template, boss.level, ctx.groundPos(e.x, e.z));
  // The rift wears its own name (the vault keeps the template's): display only.
  mob.name = riftBossAliasName(HOARD_TENTACLE_TEMPLATE) ?? mob.name;
  mob.maxHp = Math.max(1, Math.round(boss.maxHp * TN.healthShare));
  mob.hp = mob.maxHp;
  mob.summonedAdd = true;
  mob.facing = Math.atan2(boss.pos.x - e.x, boss.pos.z - e.z);
  mob.prevFacing = mob.facing;
  ctx.addEntity(mob);
  boss.summonedIds.push(mob.id);
  inst.mobIds.push(mob.id);
  e.entityId = mob.id;
  state.tentacleLash.set(e.id, TN.firstLashSec);
}

/** Take a tentacle's mob off the floor (killed or teardown). */
function dropMob(ctx: SimContext, inst: RiftInstance, boss: Entity | undefined, id: number) {
  // Whoever was attacking it is left targeting nothing, never a removed entity.
  for (const meta of ctx.players.values()) {
    const player = ctx.entities.get(meta.entityId);
    if (player && player.targetId === id) player.targetId = null;
  }
  if (ctx.entities.has(id)) ctx.dropEntity(id);
  inst.mobIds = inst.mobIds.filter((x) => x !== id);
  if (boss) boss.summonedIds = boss.summonedIds.filter((x) => x !== id);
}

/** The nearest living player within reach of the root, ties to the lower id. */
function lashTarget(e: RiftKitTentacleView, players: readonly Entity[]): Entity | null {
  let best: Entity | null = null;
  let bestD = TN.lashReach * TN.lashReach;
  for (const p of players) {
    const dx = p.pos.x - e.x;
    const dz = p.pos.z - e.z;
    const d = dx * dx + dz * dz;
    if (d < bestD || (d === bestD && best !== null && p.id < best.id)) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function tickStanding(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitTentacleView,
  players: readonly Entity[],
): void {
  const mob = e.entityId !== null ? ctx.entities.get(e.entityId) : undefined;
  if (!mob || mob.dead || mob.hp <= 0) {
    // Cut down: it sinks, and the lash it was winding up goes with it.
    if (e.entityId !== null) dropMob(ctx, inst, boss, e.entityId);
    e.entityId = null;
    e.phase = 'sink';
    e.remaining = TN.sinkSec;
    e.total = TN.sinkSec;
    state.dirty = true;
    state.tentacleLash.delete(e.id);
    for (const l of [...state.effects])
      if (l.kind === 'tentacleLash' && l.tentacleId === e.id && l.phase === 'warn')
        removeEffect(state, l.id);
    return;
  }
  const left = (state.tentacleLash.get(e.id) ?? TN.firstLashSec) - DT;
  if (left > 1e-6) {
    state.tentacleLash.set(e.id, left);
    return;
  }
  const prey = lashTarget(e, players);
  if (!prey) {
    // Nobody in reach: look again in a moment.
    state.tentacleLash.set(e.id, 0.5);
    return;
  }
  state.tentacleLash.set(e.id, riftKitCadence(TN.lashEverySec, state.budget));
  mob.facing = Math.atan2(prey.pos.x - e.x, prey.pos.z - e.z);
  addEffect(state, {
    kind: 'tentacleLash',
    id: nextEffectId(state),
    phase: 'warn',
    tentacleId: e.id,
    fromX: e.x,
    fromZ: e.z,
    x: prey.pos.x,
    z: prey.pos.z,
    radius: TN.lashRadius,
    remaining: TN.lashWarnSec,
    total: TN.lashWarnSec,
  });
}

function tickTentacle(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitTentacleView,
  players: readonly Entity[],
): void {
  if (e.phase === 'stand') {
    tickStanding(ctx, inst, boss, state, e, players);
    return;
  }
  e.remaining -= DT;
  if (e.remaining > 1e-6) return;
  if (e.phase === 'warn') {
    erupt(ctx, inst, boss, state, e, players);
    e.phase = 'slam';
    e.remaining = TN.slamSec;
    e.total = TN.slamSec;
    state.dirty = true;
    return;
  }
  if (e.phase === 'slam') {
    // Up for good: it stands until it is killed.
    e.phase = 'stand';
    e.remaining = 3600;
    e.total = 3600;
    state.dirty = true;
    return;
  }
  removeEffect(state, e.id);
}

function tickLash(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitTentacleLashView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.remaining > 1e-6) return;
  if (e.phase === 'hit') {
    removeEffect(state, e.id);
    return;
  }
  const r2 = e.radius * e.radius;
  for (const p of players) {
    const dx = p.pos.x - e.x;
    const dz = p.pos.z - e.z;
    // Dodgeable (a telegraphed circle), so not capped.
    if (dx * dx + dz * dz <= r2)
      kitHit(ctx, boss, state, p, TN, 'shadow', RIFT_KIT_NAMES.tentacle, false);
  }
  e.phase = 'hit';
  e.remaining = TN.lashHitSec;
  e.total = TN.lashHitSec;
  state.dirty = true;
}

/** Per tick: every tentacle and every lash. */
export function tickTentacles(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'tentacle') tickTentacle(ctx, inst, boss, state, e, players);
    else if (e.kind === 'tentacleLash') tickLash(ctx, boss, state, e, players);
  }
}

/** Teardown: every standing tentacle leaves the floor with the fight. */
export function clearTentacles(
  ctx: SimContext,
  inst: RiftInstance | null,
  boss: Entity | undefined,
  state: RiftBossKitState,
): void {
  for (const e of state.effects) {
    if (e.kind !== 'tentacle' || e.entityId === null) continue;
    if (inst) dropMob(ctx, inst, boss, e.entityId);
    else if (ctx.entities.has(e.entityId)) ctx.dropEntity(e.entityId);
    e.entityId = null;
  }
  state.tentacleLash.clear();
}
