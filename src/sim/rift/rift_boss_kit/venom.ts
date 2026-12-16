// Zhyra, the Silkmother (rift_boss_venom) in a ranked rift.
//   (a) Ceiling Ambush: she climbs to the ceiling and cannot be harmed; only
//       her shadow moves, drifting after one player slower than a run. It
//       stops and flares, then she drops onto whoever stands under it: a big
//       hit there and a small venom splash round it. Walking out from under
//       the shadow is the dodge.
//   (b) Silken Snare: faint threads of silk are strung across the floor, only
//       ever across open, flat floor on her tier (never over stairs, steps or
//       props: placement.ts strandOnFlatFloor samples the floor along each).
//       Touching one snaps it and she pounces on whoever touched it (while she
//       is on the ceiling, her shadow turns on them instead).

import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { strandOnFlatFloor } from './placement';
import { riftKitSlots, segmentDistance, stalkStep } from './rules';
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
  RiftKitAmbushView,
  RiftKitPounceView,
  RiftKitThread,
  RiftKitThreadsView,
} from './types';

const A = RIFT_KIT_TUNING.ambush;
const TH = RIFT_KIT_TUNING.threads;

function finishMechanic(state: RiftBossKitState): void {
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

function placeBoss(ctx: SimContext, boss: Entity, x: number, z: number, lift: number): void {
  const g = ctx.groundPos(x, z);
  boss.pos.x = g.x;
  boss.pos.z = g.z;
  boss.pos.y = g.y + lift;
  // A raised boss floor re-stands its mobs on the tier each tick
  // (runs.ts liftRiftEntities); the lift rides on top of it there.
  boss.riftKitLift = lift > 0 ? lift : undefined;
}

export function startAmbush(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length === 0) return false;
  // A pounce in flight owns the boss's hold and position: it lands first and
  // the climb retries a moment later (the row's retrySec).
  if (state.effects.some((e) => e.kind === 'pounce')) return false;
  const others = players.filter((p) => p.id !== boss.aggroTargetId);
  const pool = others.length > 0 ? others : players;
  const prey = pool[ctx.rng.int(0, pool.length - 1)];
  boss.riftKitHold = true;
  boss.damageImmune = true;
  addEffect(state, {
    kind: 'ambush',
    id: nextEffectId(state),
    phase: 'climb',
    bossId: boss.id,
    preyId: prey.id,
    x: boss.pos.x,
    z: boss.pos.z,
    radius: A.radius,
    splashRadius: A.splashRadius,
    remaining: A.climbSec,
    total: A.climbSec,
  });
  setBossBar(boss, RIFT_KIT_NAMES.ambush, A.climbSec, A.climbSec);
  state.busy = 'ambush';
  kitYell(ctx, boss, 'Look up, little flies.');
  return true;
}

function preyOf(e: RiftKitAmbushView, players: readonly Entity[]): Entity | undefined {
  return players.find((p) => p.id === e.preyId) ?? players[0];
}

function tickAmbush(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitAmbushView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase === 'climb') {
    const k = Math.min(1, 1 - e.remaining / e.total);
    placeBoss(ctx, boss, e.x, e.z, A.ceilingHeight * k * k * (3 - 2 * k));
    setBossBar(boss, RIFT_KIT_NAMES.ambush, e.total, e.remaining);
    if (e.remaining > 1e-6) return;
    clearBossBar(boss, RIFT_KIT_NAMES.ambush);
    e.phase = 'stalk';
    e.remaining = A.stalkSec;
    e.total = A.stalkSec;
    state.dirty = true;
    return;
  }
  if (e.phase === 'stalk') {
    const prey = preyOf(e, players);
    if (prey) {
      if (prey.id !== e.preyId) e.preyId = prey.id;
      const next = stalkStep(e, prey.pos, A.stalkSpeed, DT);
      e.x = next.x;
      e.z = next.z;
    }
    // Her body rides the ceiling right above her shadow.
    placeBoss(ctx, boss, e.x, e.z, A.ceilingHeight);
    if (ctx.tickCount % 2 === 0) state.dirty = true;
    if (e.remaining > 1e-6) return;
    e.phase = 'lock';
    e.remaining = A.lockSec;
    e.total = A.lockSec;
    state.dirty = true;
    return;
  }
  if (e.phase === 'lock') {
    if (e.remaining > 1e-6) return;
    // The drop: she lands on the shadow.
    placeBoss(ctx, boss, e.x, e.z, 0);
    boss.prevPos = { ...boss.pos };
    boss.damageImmune = false;
    const r2 = A.radius * A.radius;
    const s2 = A.splashRadius * A.splashRadius;
    for (const p of players) {
      const dx = p.pos.x - e.x;
      const dz = p.pos.z - e.z;
      const d = dx * dx + dz * dz;
      if (d <= r2) kitHit(ctx, boss, state, p, A, 'nature', RIFT_KIT_NAMES.ambush, false);
      else if (d <= s2)
        kitHit(ctx, boss, state, p, A.splash, 'nature', RIFT_KIT_NAMES.ambushSplash, true);
    }
    e.phase = 'drop';
    e.remaining = A.dropSec;
    e.total = A.dropSec;
    state.dirty = true;
    return;
  }
  if (e.remaining > 1e-6) return;
  boss.riftKitHold = false;
  removeEffect(state, e.id);
  finishMechanic(state);
}

export function startThreads(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (state.effects.some((e) => e.kind === 'threads')) return false;
  const count = riftKitSlots(state.budget).tempo ? TH.tempoCount : TH.count;
  const probe = kitFloorProbe(ctx, inst);
  // Her tier: the floor under her x,z (the lift is read by position, never by
  // her height, so a start while the ambush has her on the ceiling is fine).
  const refLift = probe.lift(boss.pos.x, boss.pos.z);
  const threads: RiftKitThread[] = [];
  for (let i = 0; i < count; i++) {
    // A few tries per thread to keep it on flat open floor and off every
    // player (no instant pounce); a thread with no clean spot is skipped.
    for (let attempt = 0; attempt < TH.attempts; attempt++) {
      const a = ctx.rng.range(0, Math.PI * 2);
      const r = ctx.rng.range(2, TH.fieldRadius * 0.8);
      const dir = ctx.rng.range(0, Math.PI);
      const half = ctx.rng.range(TH.minLength, TH.maxLength) / 2;
      const cx = boss.pos.x + Math.sin(a) * r;
      const cz = boss.pos.z + Math.cos(a) * r;
      const t: RiftKitThread = {
        ax: cx - Math.sin(dir) * half,
        az: cz - Math.cos(dir) * half,
        bx: cx + Math.sin(dir) * half,
        bz: cz + Math.cos(dir) * half,
        snapped: false,
      };
      if (!strandOnFlatFloor(t, probe, TH.floorSamples, refLift, TH.maxRise)) continue;
      if (players.every((p) => segmentDistance(p.pos, t.ax, t.az, t.bx, t.bz) > TH.clearance)) {
        threads.push(t);
        break;
      }
    }
  }
  if (threads.length === 0) return false;
  addEffect(state, {
    kind: 'threads',
    id: nextEffectId(state),
    phase: 'weave',
    width: TH.width,
    threads,
    remaining: TH.weaveSec,
    total: TH.weaveSec,
  });
  kitYell(ctx, boss, 'Mind the silk.');
  return true;
}

/** The silk clings: the toucher is slowed for a few seconds (a fresh touch
 *  refreshes it). A visible debuff with its own hover card. */
function snare(ctx: SimContext, boss: Entity, victim: Entity): void {
  removeAuraById(ctx, victim, RIFT_KIT_AURA.silkSnare);
  ctx.applyAura(victim, {
    id: RIFT_KIT_AURA.silkSnare,
    name: RIFT_KIT_NAMES.threads,
    kind: 'slow',
    remaining: TH.slowSec,
    duration: TH.slowSec,
    value: TH.slowMult,
    sourceId: boss.id,
    school: 'nature',
    encounterOwned: true,
  });
}

function pounce(ctx: SimContext, boss: Entity, state: RiftBossKitState, victim: Entity): void {
  const ambush = state.effects.find((x): x is RiftKitAmbushView => x.kind === 'ambush');
  if (ambush) {
    // On the ceiling: the shadow turns on whoever touched the silk.
    if (ambush.phase === 'stalk' || ambush.phase === 'climb') {
      ambush.preyId = victim.id;
      state.dirty = true;
    }
    return;
  }
  if (boss.riftKitHold || state.effects.some((x) => x.kind === 'pounce')) return;
  boss.riftKitHold = true;
  addEffect(state, {
    kind: 'pounce',
    id: nextEffectId(state),
    bossId: boss.id,
    targetId: victim.id,
    fromX: boss.pos.x,
    fromZ: boss.pos.z,
    toX: victim.pos.x,
    toZ: victim.pos.z,
    remaining: TH.pounceSec,
    total: TH.pounceSec,
  });
}

function tickPounce(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitPounceView,
): void {
  e.remaining -= DT;
  if (e.remaining > 1e-6) return;
  removeEffect(state, e.id);
  boss.riftKitHold = false;
  const victim = ctx.entities.get(e.targetId);
  // She lands beside where they stood when they touched the thread.
  const dx = e.fromX - e.toX;
  const dz = e.fromZ - e.toZ;
  const d = Math.sqrt(dx * dx + dz * dz);
  const off = d > 1e-3 ? 1.5 / d : 0;
  placeBoss(ctx, boss, e.toX + dx * off, e.toZ + dz * off, 0);
  boss.prevPos = { ...boss.pos };
  if (victim && !victim.dead) {
    boss.facing = Math.atan2(victim.pos.x - boss.pos.x, victim.pos.z - boss.pos.z);
    kitHit(ctx, boss, state, victim, TH, 'nature', RIFT_KIT_NAMES.pounce, false);
  }
}

function tickThreads(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitThreadsView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase === 'weave') {
    if (e.remaining > 1e-6) return;
    e.phase = 'set';
    e.remaining = TH.durationSec;
    e.total = TH.durationSec;
    state.dirty = true;
    return;
  }
  for (const t of e.threads) {
    if (t.snapped) continue;
    for (const p of players) {
      if (segmentDistance(p.pos, t.ax, t.az, t.bx, t.bz) > e.width) continue;
      t.snapped = true;
      state.dirty = true;
      snare(ctx, boss, p);
      pounce(ctx, boss, state, p);
      break;
    }
  }
  if (e.remaining <= 1e-6 || e.threads.every((t) => t.snapped)) removeEffect(state, e.id);
}

export function tickVenomEffects(
  ctx: SimContext,
  _inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'ambush') tickAmbush(ctx, boss, state, e, players);
    else if (e.kind === 'threads') tickThreads(ctx, boss, state, e, players);
    else if (e.kind === 'pounce') tickPounce(ctx, boss, state, e);
  }
}

/** Teardown: she comes down from the ceiling and can be hurt again. */
export function clearVenom(ctx: SimContext, boss: Entity | undefined, state: RiftBossKitState) {
  if (!boss || state.boss !== 'venom') return;
  const lifted = state.effects.some((e) => e.kind === 'ambush' && e.phase !== 'drop');
  if (lifted) {
    placeBoss(ctx, boss, boss.pos.x, boss.pos.z, 0);
    boss.prevPos = { ...boss.pos };
  }
  // Only lift what the kit itself set (a live ambush): never another system's.
  if (lifted) boss.damageImmune = false;
  boss.riftKitHold = false;
  clearBossBar(boss, RIFT_KIT_NAMES.ambush);
}
