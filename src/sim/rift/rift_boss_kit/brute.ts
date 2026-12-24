// Durgan Riftsunder (rift_boss_brute) in a ranked rift.
//   (a) Riftsunder's Challenge: he throws two players into a small ring beside
//       him and makes them duel with their OWN spells, one round. The duel runs
//       on the existing duel system (social/duel.ts: hostility, the countdown,
//       the never-a-real-death clamp, the end-of-bout aura cleanup), but every
//       hit lands on a separate DUEL STAMINA pool instead of health, so nobody
//       dies. Both pools are the same size; there is NO class or role
//       compensation of any kind. First to empty the other wins at once (the
//       ring opens that tick); if nobody does in 15 s, whoever dealt more
//       stamina damage wins. Both duelists get a fifth of their health back
//       when it is settled. The winner earns Champion's Fury against him; a
//       loser who fought pays nothing. Throwing is judged by ACTIVITY, never
//       by damage (a healer against a damage dealer stays fair): a duelist
//       who was not casting, on the global cooldown or landing hits for at
//       least half the bout did not fight, and then BOTH are Humbled (his
//       hits land harder on them for a while) and he gains a stack of Scorn.
//       Everyone else keeps fighting him outside.
//       A picked tank hands the boss over: he is forced onto the highest-threat
//       player outside the ring for the bout, and comes back to the tank by
//       threat afterwards. With only the two duelists in the room he stands and
//       watches.
//   (b) Riftsunder Charge: two or three stone pillars rise round him; he
//       marks a player, tracks them for a moment, then rushes the locked lane
//       and tramples anyone in it. A standing pillar in the lane stops him
//       cold: it shatters and he is Dazed (stunned, taking extra damage).
//       Baiting him into a pillar is the play; once every pillar is broken, a
//       fresh set rises a few seconds later.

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
  chargeLane,
  clearToward,
  duelRingFallback,
  duelRingSpot,
  farFromAll,
  flatWalk,
} from './placement';
import {
  clampIntoRing,
  type DuelVerdict,
  duelDecided,
  duelFought,
  duelStaminaPool,
  duelVerdict,
  pickPair,
  pushOutOfRing,
} from './rules';
import {
  addEffect,
  clearBossBar,
  kitFloorProbe,
  kitHit,
  kitYell,
  nextEffectId,
  removeAuraById,
  removeEffect,
  setBossBar,
} from './shared';
import type {
  RiftBossKitState,
  RiftKitChargeView,
  RiftKitDuelView,
  RiftKitPillar,
  RiftKitPillarsView,
} from './types';

type DuelState = SimContext['duels'] extends Map<number, infer D> ? D : never;

const D = RIFT_KIT_TUNING.duel;
const PL = RIFT_KIT_TUNING.pillars;
const CG = RIFT_KIT_TUNING.charge;
/** His body's reach for a pillar touch (yards). */
const BODY = 1.2;

function pillarsView(state: RiftBossKitState): RiftKitPillarsView | null {
  for (const e of state.effects) if (e.kind === 'pillars') return e;
  return null;
}

/** Raise a set of pillars when none stand (the B+ 'pillars' row, every few
 *  seconds; a set that is rubble rises again once its clock runs out). */
export function startPillars(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
): boolean {
  if (pillarsView(state)) return false;
  const probe = kitFloorProbe(ctx, inst);
  const refLift = probe.lift(boss.pos.x, boss.pos.z);
  const pillars: RiftKitPillar[] = [];
  const base = ctx.rng.range(0, Math.PI * 2);
  for (let i = 0; i < PL.count; i++) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const a = base + (i * Math.PI * 2) / PL.count + ctx.rng.range(-0.6, 0.6);
      const d = ctx.rng.range(PL.minDist, PL.maxDist);
      const p = { x: boss.pos.x + Math.sin(a) * d, z: boss.pos.z + Math.cos(a) * d };
      if (!farFromAll(p, pillars, PL.minSpacing)) continue;
      if (!probe.open(p.x, p.z, PL.radius + 0.5)) continue;
      if (Math.abs(probe.lift(p.x, p.z) - refLift) > 0.08) continue;
      if (!flatWalk(probe, boss.pos, p, 0.6, refLift, 0.08, 1)) continue;
      state.nextPillarId += 1;
      pillars.push({ id: state.nextPillarId, x: p.x, z: p.z, radius: PL.radius, broken: false });
      break;
    }
  }
  if (pillars.length === 0) return false;
  addEffect(state, {
    kind: 'pillars',
    id: nextEffectId(state),
    phase: 'rise',
    pillars,
    remaining: PL.riseSec,
    total: PL.riseSec,
  });
  return true;
}

function tickPillars(state: RiftBossKitState, e: RiftKitPillarsView): void {
  e.remaining -= DT;
  if (e.phase === 'rise') {
    if (e.remaining > 1e-6) return;
    e.phase = 'stand';
    e.remaining = 3600;
    e.total = 3600;
    state.dirty = true;
    return;
  }
  if (e.phase === 'stand') {
    if (!e.pillars.every((p) => p.broken)) return;
    // The rubble lies a moment; the 'pillars' row raises a new set after it.
    e.phase = 'rubble';
    e.remaining = PL.respawnSec;
    e.total = PL.respawnSec;
    state.dirty = true;
    return;
  }
  if (e.remaining <= 1e-6) removeEffect(state, e.id);
}

/** The lane toward the prey right now (the mark tracks them). */
function aimLane(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitChargeView,
  prey: Entity,
): void {
  const probe = kitFloorProbe(ctx, inst);
  const pillars = pillarsView(state);
  const standing = pillars && pillars.phase === 'stand' ? pillars.pillars : [];
  const lane = chargeLane(
    boss.pos,
    prey.pos,
    CG.overshoot,
    CG.maxLength,
    standing,
    BODY,
    probe,
    probe.lift(boss.pos.x, boss.pos.z),
  );
  e.fromX = boss.pos.x;
  e.fromZ = boss.pos.z;
  e.toX = lane.x;
  e.toZ = lane.z;
  e.pillarId = lane.pillarId;
  boss.facing = Math.atan2(prey.pos.x - boss.pos.x, prey.pos.z - boss.pos.z);
}

/** Riftsunder Charge (B+, busy): mark a player. */
export function startCharge(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length === 0) return false;
  const others = players.filter((p) => p.id !== boss.aggroTargetId);
  const pool = others.length > 0 ? others : players;
  const prey = pool[ctx.rng.int(0, pool.length - 1)];
  boss.riftKitHold = true;
  const e: RiftKitChargeView = {
    kind: 'charge',
    id: nextEffectId(state),
    phase: 'mark',
    bossId: boss.id,
    targetId: prey.id,
    fromX: boss.pos.x,
    fromZ: boss.pos.z,
    toX: prey.pos.x,
    toZ: prey.pos.z,
    width: CG.width,
    pillarId: null,
    remaining: CG.markSec,
    total: CG.markSec,
  };
  aimLane(ctx, inst, boss, state, e, prey);
  addEffect(state, e);
  setBossBar(boss, RIFT_KIT_NAMES.charge, CG.markSec, CG.markSec);
  state.busy = 'charge';
  state.chargeHitIds = [];
  kitYell(ctx, boss, 'Nowhere to run!');
  return true;
}

function endCharge(boss: Entity, state: RiftBossKitState): void {
  boss.riftKitHold = false;
  clearBossBar(boss, RIFT_KIT_NAMES.charge);
  finishMechanic(state);
}

function tickCharge(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitChargeView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase === 'mark') {
    setBossBar(boss, RIFT_KIT_NAMES.charge, e.total, e.remaining);
    const prey = players.find((p) => p.id === e.targetId);
    // The lane tracks the prey until the mark ends, then locks.
    if (prey) {
      aimLane(ctx, inst, boss, state, e, prey);
      if (ctx.tickCount % 2 === 0) state.dirty = true;
    }
    if (e.remaining > 1e-6) return;
    clearBossBar(boss, RIFT_KIT_NAMES.charge);
    const len = Math.hypot(e.toX - e.fromX, e.toZ - e.fromZ);
    e.phase = 'rush';
    e.remaining = Math.max(DT, len / CG.speed);
    e.total = e.remaining;
    state.dirty = true;
    return;
  }
  if (e.phase === 'rush') {
    const k = Math.min(1, 1 - Math.max(0, e.remaining) / e.total);
    const x0 = boss.pos.x;
    const z0 = boss.pos.z;
    const g = ctx.groundPos(e.fromX + (e.toX - e.fromX) * k, e.fromZ + (e.toZ - e.fromZ) * k);
    boss.pos.x = g.x;
    boss.pos.y = g.y;
    boss.pos.z = g.z;
    // Trample whoever the stretch he just covered passes over (once each).
    for (const p of players) {
      if (state.chargeHitIds.includes(p.id)) continue;
      const vx = boss.pos.x - x0;
      const vz = boss.pos.z - z0;
      const l2 = vx * vx + vz * vz;
      let t = l2 > 1e-9 ? ((p.pos.x - x0) * vx + (p.pos.z - z0) * vz) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const cx = x0 + vx * t - p.pos.x;
      const cz = z0 + vz * t - p.pos.z;
      if (cx * cx + cz * cz > e.width * e.width) continue;
      state.chargeHitIds.push(p.id);
      kitHit(ctx, boss, state, p, CG, 'physical', RIFT_KIT_NAMES.charge, false);
    }
    if (e.remaining > 1e-6) return;
    const pillars = pillarsView(state);
    const pillar = pillars?.pillars.find((p) => p.id === e.pillarId && !p.broken);
    if (pillar && pillars) {
      pillar.broken = true;
      ctx.applyAura(boss, {
        id: RIFT_KIT_AURA.dazed,
        name: RIFT_KIT_NAMES.dazed,
        kind: 'stun',
        remaining: CG.dazeSec,
        duration: CG.dazeSec,
        value: CG.dazedDamageTakenMult,
        sourceId: boss.id,
        school: 'physical',
      } as Parameters<SimContext['applyAura']>[1]);
      e.phase = 'dazed';
      e.remaining = CG.dazeSec;
      e.total = CG.dazeSec;
      kitYell(ctx, boss, 'Graah! My head!');
    } else {
      e.pillarId = null;
      e.phase = 'recover';
      e.remaining = CG.recoverSec;
      e.total = CG.recoverSec;
    }
    state.dirty = true;
    return;
  }
  if (e.remaining > 1e-6) return;
  removeEffect(state, e.id);
  endCharge(boss, state);
}

/** Dazed Durgan takes extra damage (hit_hook.ts). */
export function bruteDazedMult(boss: Entity): number {
  return boss.auras.some((a) => a.id === RIFT_KIT_AURA.dazed) ? CG.dazedDamageTakenMult : 1;
}

function finishMechanic(state: RiftBossKitState): void {
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

/** A duelist dropped into the ring starts the bout fresh: full health and,
 *  for a mana class, full mana (rage, energy and the rest stay as they are).
 *  Only the two duelists, only at the drop, so it is a fair start, never a
 *  free heal for the room. Draws no rng. */
function enterRingFresh(ctx: SimContext, p: Entity): void {
  if (p.dead) return;
  const heal = p.maxHp - p.hp;
  if (heal > 0) {
    p.hp = p.maxHp;
    ctx.emit({ type: 'heal', targetId: p.id, amount: heal });
  }
  if (p.resourceType === 'mana') p.resource = p.maxResource;
}

export function startDuel(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length < 2) {
    // The challenge needs a pair: say so once, so a solo fight is never left
    // wondering where the duel went.
    if (!state.duelSoloNoted && players.length === 1) {
      state.duelSoloNoted = true;
      kitYell(ctx, boss, 'Only one of you? No one to pit you against. Shame.');
      ctx.emit({
        type: 'log',
        text: "Riftsunder's Challenge needs two players in the room. Alone, you are spared the duel.",
        color: '#e8b04a',
        pid: players[0].id,
      });
    }
    return false;
  }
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
  // Drop the pair into the ring, facing each other across it. The ring goes
  // out of reach of the boss's own splash when the room allows it, and always
  // inside the room's walls.
  const half = D.ringRadius * 0.55;
  const probe = kitFloorProbe(ctx, inst);
  const center =
    duelRingSpot(probe, {
      boss: boss.pos,
      group: outsiders.length > 0 ? centroid : null,
      facing: boss.facing,
      dists: D.ringDists,
      half,
      ringRadius: D.ringRadius,
      bodyRadius: D.outsiderBody,
      minBossDist: D.ringMinBossDist,
      minGroupDist: D.ringMinGroupDist,
    }) ??
    duelRingFallback(probe, {
      boss: boss.pos,
      group: centroid,
      facing: boss.facing,
      offset: D.ringOffset,
      ringRadius: D.ringRadius,
      bodyRadius: D.outsiderBody,
    });
  const axis = Math.atan2(center.x - boss.pos.x, center.z - boss.pos.z) + Math.PI / 2;
  for (const [p, sign] of [
    [a, -1],
    [b, 1],
  ] as const) {
    const existing = ctx.duels.get(p.id);
    if (existing) ctx.endDuel(existing, null);
    if (p.castingAbility !== null) ctx.cancelCast(p);
    p.autoAttack = false;
    const spot = clearToward(
      probe,
      center,
      {
        x: center.x + Math.sin(axis) * half * sign,
        z: center.z + Math.cos(axis) * half * sign,
      },
      D.outsiderBody,
    );
    const g = ctx.groundPos(spot.x, spot.z);
    p.pos.x = g.x;
    p.pos.y = g.y;
    p.pos.z = g.z;
    p.prevPos = { ...p.pos };
    settleTeleportArrival(p);
    p.facing = axis + (sign < 0 ? 0 : Math.PI);
    p.riftKitDuel = inst.instanceId;
    enterRingFresh(ctx, p);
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
    verdict: null,
    remaining: D.countdownSec,
    total: D.countdownSec,
  });
  state.busy = 'duel';
  state.duelActivity.clear();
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

/** Settle a bout: both duelists heal, the winner earns Champion's Fury, and a
 *  thrown duel Humbles both and feeds Durgan a stack of Scorn. */
function settle(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitDuelView,
  verdict: DuelVerdict,
): void {
  e.winnerId = verdict.winnerId;
  e.verdict = verdict.thrown ? 'collusion' : verdict.kind;
  for (const id of [e.aId, e.bId]) {
    const p = ctx.entities.get(id);
    if (!p || p.dead) continue;
    const heal = Math.min(p.maxHp - p.hp, Math.round(p.maxHp * D.endHealShare));
    if (heal <= 0) continue;
    p.hp += heal;
    ctx.emit({ type: 'heal', targetId: p.id, amount: heal });
  }
  for (const id of verdict.penalizedIds) {
    const p = ctx.entities.get(id);
    if (!p || p.dead) continue;
    removeAuraById(ctx, p, RIFT_KIT_AURA.humbled);
    ctx.applyAura(p, {
      id: RIFT_KIT_AURA.humbled,
      name: RIFT_KIT_NAMES.humbled,
      kind: 'internal_cd',
      remaining: D.humbledDurationSec,
      duration: D.humbledDurationSec,
      value: D.humbledDamageTakenMult,
      sourceId: boss.id,
      school: 'physical',
      encounterOwned: true,
    } as Parameters<SimContext['applyAura']>[1]);
    ctx.emit({
      type: 'log',
      text: 'A thrown duel! You are both Humbled, and Durgan grows scornful.',
      color: '#ff7a5a',
      pid: id,
    });
  }
  if (verdict.thrown) {
    addScorn(ctx, boss, state);
    kitYell(ctx, boss, 'Cowards! You waste my time.');
  }
  if (verdict.winnerId === null) {
    for (const id of [e.aId, e.bId]) {
      ctx.emit({ type: 'log', text: 'The challenge ends in a draw.', color: '#e8b04a', pid: id });
    }
    return;
  }
  const winner = ctx.entities.get(verdict.winnerId);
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
    pid: verdict.winnerId,
  });
  kitYell(ctx, boss, 'Ha! A worthy champion. Come, then!');
}

/** Durgan's Scorn: one more stack (up to the cap) for the rest of the fight;
 *  each adds to everything he deals (shared.ts kitDamageMult, hit_hook.ts). */
function addScorn(ctx: SimContext, boss: Entity, state: RiftBossKitState): void {
  const stacks = Math.min(D.scornMaxStacks, state.scornStacks + 1);
  if (stacks === state.scornStacks) return;
  state.scornStacks = stacks;
  state.dirty = true;
  removeAuraById(ctx, boss, RIFT_KIT_AURA.scorn);
  ctx.applyAura(boss, {
    id: RIFT_KIT_AURA.scorn,
    name: RIFT_KIT_NAMES.scorn,
    kind: 'internal_cd',
    remaining: 3600,
    duration: 3600,
    permanent: true,
    value: stacks,
    stacks,
    sourceId: boss.id,
    school: 'physical',
  } as Parameters<SimContext['applyAura']>[1]);
}

/** Humbled: Durgan's hits on a thrown duel's duelists land harder (hit_hook.ts). */
export function bruteHumbledMult(target: Entity): number {
  return target.auras.some((a) => a.id === RIFT_KIT_AURA.humbled) ? D.humbledDamageTakenMult : 1;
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
  inst: RiftInstance,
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
    if (e.kind === 'pillars') tickPillars(state, e);
    else if (e.kind === 'charge') tickCharge(ctx, inst, boss, state, e, players);
    else if (e.kind === 'duelRepel') {
      e.remaining -= DT;
      if (e.remaining <= 1e-6) removeEffect(state, e.id);
    }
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
        const clamped = clampIntoRing(p.pos, e, e.radius);
        if (clamped) {
          // Measured from the centre, so a blink past a wall comes back inside.
          const back = clearToward(kitFloorProbe(ctx, inst), e, clamped, D.outsiderBody);
          p.pos.x = back.x;
          p.pos.z = back.z;
        }
      }
      // ...and it is closed from outside: only the two duelists stand in it.
      for (const p of players) {
        if (p.id === e.aId || p.id === e.bId) continue;
        const pushed = pushOutOfRing(p.pos, e, e.radius, D.outsiderBody);
        if (!pushed) continue;
        // Never through a wall: the push stops at the last clear floor.
        const out = clearToward(kitFloorProbe(ctx, inst), p.pos, pushed, D.outsiderBody);
        p.pos.x = out.x;
        p.pos.z = out.z;
        repelFlash(state, e, p);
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
      if (a && b) {
        trackActivity(state, a);
        trackActivity(state, b);
      }
      // A clean win opens the ring the same tick; otherwise the clock decides.
      if (!duelDecided(e.aStamina, e.bStamina) && e.remaining > 1e-6) continue;
      const elapsed = Math.max(0, e.total - Math.max(0, e.remaining));
      const fought = (id: number) =>
        duelFought(state.duelActivity.get(id)?.activeSec ?? 0, elapsed, D.fightActiveShare);
      const verdict = duelVerdict(
        e.aId,
        e.bId,
        e.aStamina,
        e.bStamina,
        fought(e.aId),
        fought(e.bId),
      );
      releaseBout(ctx, boss, state, e);
      settle(ctx, boss, state, e, verdict);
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

/** One fight tick of a duelist's activity: busy while casting, on the global
 *  cooldown, or within `hitCreditSec` of landing a hit on their rival. */
function trackActivity(state: RiftBossKitState, p: Entity): void {
  let book = state.duelActivity.get(p.id);
  if (!book) {
    book = { activeSec: 0, hitSec: 0 };
    state.duelActivity.set(p.id, book);
  }
  if (p.castingAbility !== null || p.gcdRemaining > 0 || book.hitSec > 0) book.activeSec += DT;
  book.hitSec = Math.max(0, book.hitSec - DT);
}

/** The wall flashes where an outsider touched it (once per `repelFlashSec`
 *  per player, so standing against it does not flood the view). */
function repelFlash(state: RiftBossKitState, ring: RiftKitDuelView, p: Entity): void {
  for (const x of state.effects) if (x.kind === 'duelRepel' && x.targetId === p.id) return;
  const dx = p.pos.x - ring.x;
  const dz = p.pos.z - ring.z;
  const d = Math.max(1e-6, Math.sqrt(dx * dx + dz * dz));
  addEffect(state, {
    kind: 'duelRepel',
    id: nextEffectId(state),
    targetId: p.id,
    x: ring.x + (dx / d) * ring.radius,
    z: ring.z + (dz / d) * ring.radius,
    remaining: D.repelFlashSec,
    total: D.repelFlashSec,
  });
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
      // A landed hit on the rival is activity (auto attacks included).
      const book = state.duelActivity.get(attackerId) ?? { activeSec: 0, hitSec: 0 };
      book.hitSec = D.hitCreditSec;
      state.duelActivity.set(attackerId, book);
    }
    return true;
  }
  return false;
}

export function clearBrute(ctx: SimContext, boss: Entity | undefined, state: RiftBossKitState) {
  for (const e of state.effects) if (e.kind === 'duel') releaseBout(ctx, boss, state, e);
  if (boss && state.boss === 'brute') {
    boss.riftKitHold = false;
    clearBossBar(boss, RIFT_KIT_NAMES.charge);
    removeAuraById(ctx, boss, RIFT_KIT_AURA.dazed);
    removeAuraById(ctx, boss, RIFT_KIT_AURA.scorn);
  }
}
