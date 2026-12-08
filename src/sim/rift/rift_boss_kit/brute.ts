// Durgan Riftsunder (rift_boss_brute) in a ranked rift.
//   (a) Riftsunder's Challenge: he throws two players into a small ring beside
//       him and makes them duel with their OWN spells, one round. The duel runs
//       on the existing duel system (social/duel.ts: hostility, the countdown,
//       the never-a-real-death clamp, the end-of-bout aura cleanup), but every
//       hit lands on a separate DUEL STAMINA pool instead of health, so nobody
//       dies. Both pools are the same size; there is NO class or role
//       compensation of any kind. First to empty the other wins, or whoever
//       leads when the timer ends; the winner earns Champion's Fury against
//       him, the loser nothing. Everyone else keeps fighting him outside.
//       A picked tank hands the boss over: he is forced onto the highest-threat
//       player outside the ring for the bout, and comes back to the tank by
//       threat afterwards. With only the two duelists in the room he stands and
//       watches.
//   (b) Not decided yet: the 'riftKitB' slot is reserved and empty on purpose
//       (startBruteSecond is the hook to fill).

import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';
import type { SimContext } from '../../sim_context';
import { markQuietDuel } from '../../social/duel';
import { settleTeleportArrival } from '../../teleport_arrival';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import {
  clampIntoRing,
  duelDecided,
  duelRingCenter,
  duelStaminaPool,
  duelWinner,
  pickPair,
} from './rules';
import { addEffect, kitYell, nextEffectId, removeEffect } from './shared';
import type { RiftBossKitState, RiftKitDuelView } from './types';

type DuelState = SimContext['duels'] extends Map<number, infer D> ? D : never;

const D = RIFT_KIT_TUNING.duel;

/** Durgan's second mechanic: intentionally empty until it is designed. */
export function startBruteSecond(
  _ctx: SimContext,
  _boss: Entity,
  _state: RiftBossKitState,
): boolean {
  return false;
}

function finishMechanic(state: RiftBossKitState): void {
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

export function startDuel(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length < 2) return false;
  const ids = players.map((p) => p.id);
  const pair = pickPair(ids, ctx.rng.int(0, ids.length - 1), ctx.rng.int(0, ids.length - 2));
  if (!pair) return false;
  const [aId, bId] = pair;
  const a = ctx.entities.get(aId) as Entity;
  const b = ctx.entities.get(bId) as Entity;
  const outsiders = players.filter((p) => p.id !== aId && p.id !== bId);
  const centroidOf = outsiders.length > 0 ? outsiders : players;
  const centroid = {
    x: centroidOf.reduce((s, p) => s + p.pos.x, 0) / centroidOf.length,
    z: centroidOf.reduce((s, p) => s + p.pos.z, 0) / centroidOf.length,
  };
  const center = duelRingCenter(boss.pos, centroid, boss.facing, D.ringOffset);
  // Drop the pair into the ring, facing each other across it.
  const axis = Math.atan2(center.x - boss.pos.x, center.z - boss.pos.z) + Math.PI / 2;
  const half = D.ringRadius * 0.55;
  for (const [p, sign] of [
    [a, -1],
    [b, 1],
  ] as const) {
    const existing = ctx.duels.get(p.id);
    if (existing) ctx.endDuel(existing, null);
    if (p.castingAbility !== null) ctx.cancelCast(p);
    p.autoAttack = false;
    const g = ctx.groundPos(
      center.x + Math.sin(axis) * half * sign,
      center.z + Math.cos(axis) * half * sign,
    );
    p.pos.x = g.x;
    p.pos.y = g.y;
    p.pos.z = g.z;
    p.prevPos = { ...p.pos };
    settleTeleportArrival(p);
    p.facing = axis + (sign < 0 ? 0 : Math.PI);
    p.riftKitDuel = inst.instanceId;
  }
  // The bout itself is a real duel (hostility + the countdown + the clamp).
  const duel: DuelState = {
    a: aId,
    b: bId,
    state: 'countdown',
    timer: D.countdownSec,
    controlled: new Map([
      [aId, new Set<number>()],
      [bId, new Set<number>()],
    ]),
  } as DuelState;
  ctx.duels.set(aId, duel);
  ctx.duels.set(bId, duel);
  // The kit frame draws the countdown, the fight and the verdict; the social
  // duel's own banners stay silent so the two never contradict each other.
  markQuietDuel(duel);
  // Threat: someone outside the ring holds him for the bout.
  const bout = D.countdownSec + D.fightSec + D.resultSec;
  if (outsiders.length > 0) {
    let holder = outsiders[0];
    let best = -1;
    for (const p of outsiders) {
      const t = boss.threat.get(p.id) ?? 0;
      if (t > best) {
        best = t;
        holder = p;
      }
    }
    boss.forcedTargetId = holder.id;
    boss.forcedTargetTimer = bout;
    boss.aggroTargetId = holder.id;
    state.duelForcedTargetId = holder.id;
  } else {
    boss.riftKitHold = true;
    state.duelBossHeld = true;
  }
  const stamina = duelStaminaPool(a.maxHp, b.maxHp, D.staminaOfMeanMaxHp);
  addEffect(state, {
    kind: 'duel',
    id: nextEffectId(state),
    phase: 'countdown',
    x: center.x,
    z: center.z,
    radius: D.ringRadius,
    aId,
    bId,
    aStamina: stamina,
    bStamina: stamina,
    maxStamina: stamina,
    winnerId: null,
    remaining: D.countdownSec,
    total: D.countdownSec,
  });
  state.busy = 'duel';
  kitYell(ctx, boss, 'You two! Fight for my amusement!');
  return true;
}

function releaseBout(
  ctx: SimContext,
  boss: Entity | undefined,
  state: RiftBossKitState,
  e: RiftKitDuelView,
) {
  for (const id of [e.aId, e.bId]) {
    const p = ctx.entities.get(id);
    if (p) p.riftKitDuel = undefined;
    const duel = ctx.duels.get(id);
    if (duel && duel.endedTick === undefined && (duel.a === e.aId || duel.a === e.bId)) {
      ctx.endDuel(duel, null);
    }
  }
  if (boss) {
    if (state.duelBossHeld) boss.riftKitHold = false;
    if (state.duelForcedTargetId !== null && boss.forcedTargetId === state.duelForcedTargetId) {
      boss.forcedTargetTimer = 0;
      boss.forcedTargetId = null;
    }
  }
  state.duelBossHeld = false;
  state.duelForcedTargetId = null;
}

function crown(ctx: SimContext, boss: Entity, winnerId: number | null, e: RiftKitDuelView) {
  e.winnerId = winnerId;
  if (winnerId === null) {
    for (const id of [e.aId, e.bId]) {
      ctx.emit({ type: 'log', text: 'The challenge ends in a draw.', color: '#e8b04a', pid: id });
    }
    return;
  }
  const winner = ctx.entities.get(winnerId);
  if (!winner || winner.dead) return;
  ctx.applyAura(winner, {
    id: RIFT_KIT_AURA.champion,
    name: RIFT_KIT_NAMES.champion,
    kind: 'internal_cd',
    remaining: D.championDurationSec,
    duration: D.championDurationSec,
    value: D.championDamageMult,
    sourceId: winner.id,
    school: 'physical',
  });
  ctx.emit({
    type: 'log',
    text: "You win the challenge! Champion's Fury burns in you.",
    color: '#ffd24a',
    pid: winnerId,
  });
  kitYell(ctx, boss, 'Ha! A worthy champion. Come, then!');
}

/** The live social duel behind a kit bout, or null once it ended (a forfeit,
 *  a logout, a teardown). */
function liveDuel(ctx: SimContext, e: RiftKitDuelView): DuelState | null {
  const duel = ctx.duels.get(e.aId);
  if (!duel || duel.endedTick !== undefined) return null;
  if (!((duel.a === e.aId && duel.b === e.bId) || (duel.a === e.bId && duel.b === e.aId)))
    return null;
  return duel;
}

export function tickBruteEffects(
  ctx: SimContext,
  _inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  // The outside holder died: let threat pick the boss's target again.
  if (state.duelForcedTargetId !== null) {
    const holder = ctx.entities.get(state.duelForcedTargetId);
    if (!holder || holder.dead) {
      if (boss.forcedTargetId === state.duelForcedTargetId) {
        boss.forcedTargetId = null;
        boss.forcedTargetTimer = 0;
      }
      state.duelForcedTargetId = null;
    }
  }
  for (const e of [...state.effects]) {
    if (e.kind !== 'duel') continue;
    e.remaining -= DT;
    const a = ctx.entities.get(e.aId);
    const b = ctx.entities.get(e.bId);
    if (e.phase !== 'result') {
      // A duelist who died, left the floor (hearth, leave, a moderation move)
      // or whose duel ended some other way ends the bout with no winner: the
      // ring never drags anyone back from outside the rift.
      const onFloor = (id: number) => players.some((p) => p.id === id);
      if (!a || !b || a.dead || b.dead || !onFloor(e.aId) || !onFloor(e.bId) || !liveDuel(ctx, e)) {
        releaseBout(ctx, boss, state, e);
        removeEffect(state, e.id);
        finishMechanic(state);
        continue;
      }
      // The ring holds them: nobody walks, blinks or charges out of it.
      for (const p of [a, b]) {
        const back = clampIntoRing(p.pos, e, e.radius);
        if (back) {
          p.pos.x = back.x;
          p.pos.z = back.z;
        }
      }
    }
    if (e.phase === 'countdown') {
      // The fight starts on the social duel's own clock (it turns the pair
      // hostile), so stamina and hostility can never disagree for a tick.
      if (liveDuel(ctx, e)?.state !== 'active') continue;
      e.phase = 'fight';
      e.remaining = D.fightSec;
      e.total = D.fightSec;
      state.dirty = true;
      continue;
    }
    if (e.phase === 'fight') {
      if (!duelDecided(e.aStamina, e.bStamina) && e.remaining > 1e-6) continue;
      const winnerId = duelWinner(e.aId, e.bId, e.aStamina, e.bStamina);
      releaseBout(ctx, boss, state, e);
      crown(ctx, boss, winnerId, e);
      e.phase = 'result';
      e.remaining = D.resultSec;
      e.total = D.resultSec;
      state.dirty = true;
      finishMechanic(state);
      continue;
    }
    if (e.remaining <= 1e-6) removeEffect(state, e.id);
  }
}

/** A duelist's hit on the other duelist: it lands on stamina, never health.
 *  Returns true when the hit was consumed by the duel. */
export function duelAbsorbHit(
  state: RiftBossKitState,
  attackerId: number,
  targetId: number,
  amount: number,
): boolean {
  for (const e of state.effects) {
    if (e.kind !== 'duel' || e.phase === 'result') continue;
    const aHitsB = attackerId === e.aId && targetId === e.bId;
    const bHitsA = attackerId === e.bId && targetId === e.aId;
    if (!aHitsB && !bHitsA) continue;
    // Every duelist-on-duelist hit is consumed while the bout runs, so health
    // never moves; it only scores once the fight phase is live, and only until
    // one pool is empty (the first to empty the other wins: a hit landing in
    // the same tick after that cannot turn a win into a draw).
    if (e.phase === 'fight' && !duelDecided(e.aStamina, e.bStamina)) {
      if (aHitsB) e.bStamina = Math.max(0, e.bStamina - amount);
      else e.aStamina = Math.max(0, e.aStamina - amount);
      state.dirty = true;
    }
    return true;
  }
  return false;
}

export function clearBrute(ctx: SimContext, boss: Entity | undefined, state: RiftBossKitState) {
  for (const e of state.effects) if (e.kind === 'duel') releaseBout(ctx, boss, state, e);
}
