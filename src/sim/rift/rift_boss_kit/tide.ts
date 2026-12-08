// Krellun, the Depthmaw (rift_boss_tide) in a ranked rift.
//   (a) Undertow: a cast at his feet, then the current drags everyone toward
//       him, then a breaking wave hits whoever is still close and throws
//       everyone in the room back. Running out against the pull is the dodge.
//   (b) Abyssal Corruption: from the pull, every player carries a personal
//       corruption bar that fills steadily. The EXTRA ACTION button (Purify, a
//       short channel: no casting or swinging while it runs) empties it
//       WHENEVER the player chooses, and leaves a pool of the washed-out
//       corruption under them that stings and corrupts whoever stands in it,
//       so where to cleanse matters. A full bar ruptures and kills.
//       With (b), tentacles burst from the floor at telegraphed spots, on the
//       players and across the room.

import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';
import { isExtraActionCast } from '../../extra_action';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { spacedSpots } from './placement';
import { heatRate, undertowStep } from './rules';
import {
  addEffect,
  clearBossBar,
  kitFloorProbe,
  kitHit,
  kitPlayers,
  kitYell,
  nextEffectId,
  removeAuraById,
  removeEffect,
  setBossBar,
} from './shared';
import type {
  RiftBossKitState,
  RiftKitCorruptionView,
  RiftKitTentacleView,
  RiftKitUndertowView,
} from './types';

const U = RIFT_KIT_TUNING.undertow;
const C = RIFT_KIT_TUNING.corruption;
const POOL = RIFT_KIT_TUNING.corruptionPool;
const TN = RIFT_KIT_TUNING.tentacles;
/** The view publishes corruption in steps of this many points (wire churn). */
const STEP = 2;

function quantize(v: number): number {
  return Math.floor(v / STEP) * STEP;
}

function corruptionView(state: RiftBossKitState): RiftKitCorruptionView | null {
  for (const e of state.effects) if (e.kind === 'corruption') return e;
  return null;
}

export function startUndertow(ctx: SimContext, boss: Entity, state: RiftBossKitState): void {
  const total = U.castSec;
  addEffect(state, {
    kind: 'undertow',
    id: nextEffectId(state),
    phase: 'cast',
    x: boss.pos.x,
    z: boss.pos.z,
    waveRadius: U.waveRadius,
    knockRadius: U.knockRadius,
    remaining: total,
    total,
  });
  boss.riftKitHold = true;
  setBossBar(boss, RIFT_KIT_NAMES.undertow, total, total);
  state.busy = 'undertow';
  kitYell(ctx, boss, 'The deep pulls you home!');
}

/** Light every player's corruption bar (the mechanic's one start). */
export function startCorruption(ctx: SimContext, boss: Entity, state: RiftBossKitState): boolean {
  if (corruptionView(state)) return false;
  addEffect(state, {
    kind: 'corruption',
    id: nextEffectId(state),
    max: C.max,
    entries: [],
    remaining: 3600,
    total: 3600,
  });
  state.poolTick = POOL.tickSec;
  kitYell(ctx, boss, 'The abyss festers in you.');
  return true;
}

/** The corruption meter worn as an aura: its stacks are what the Purify
 *  button shows and fills (extra_action.ts meterMax). */
function wearCorruption(ctx: SimContext, boss: Entity, p: Entity, value: number): void {
  const shown = Math.floor(value);
  const aura = p.auras.find((a) => a.id === RIFT_KIT_AURA.corruption);
  if (aura) {
    aura.value = shown;
    aura.stacks = shown;
    return;
  }
  ctx.applyAura(p, {
    id: RIFT_KIT_AURA.corruption,
    name: RIFT_KIT_NAMES.corruption,
    kind: 'internal_cd',
    remaining: 3600,
    duration: 3600,
    permanent: true,
    value: shown,
    stacks: shown,
    sourceId: boss.id,
    school: 'shadow',
    encounterOwned: true,
  } as Parameters<SimContext['applyAura']>[1]);
}

/** The extra action landed: the bar empties and the corruption pools at the
 *  player's feet. False (with an error line) when there is too little to
 *  wash out. */
export function purifyCorruption(ctx: SimContext, p: Entity): boolean {
  for (const inst of ctx.riftInstances) {
    const state = inst.riftBossKit;
    if (!state || state.boss !== 'tide') continue;
    const value = state.corruption.get(p.id);
    if (value === undefined) continue;
    const boss = ctx.entities.get(state.bossId);
    if (!boss || !kitPlayers(ctx, inst).some((q) => q.id === p.id)) break;
    if (value < C.minPurify) break;
    state.corruption.set(p.id, 0);
    wearCorruption(ctx, boss, p, 0);
    const view = corruptionView(state);
    if (view) for (const entry of view.entries) if (entry.id === p.id) entry.value = 0;
    addEffect(state, {
      kind: 'pool',
      id: nextEffectId(state),
      ownerId: p.id,
      x: p.pos.x,
      z: p.pos.z,
      radius: POOL.radius,
      remaining: POOL.durationSec,
      total: POOL.durationSec,
    });
    return true;
  }
  ctx.error(p.id, 'That ability is not ready yet.');
  return false;
}

/** Tentacles (B+, not busy): telegraphed spots on players and across the room. */
export function startTentacles(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length === 0) return false;
  const count = Math.min(TN.maxCount, TN.count + Math.floor(players.length / 2));
  const probe = kitFloorProbe(ctx, inst);
  const refLift = probe.lift(boss.pos.x, boss.pos.z);
  // One tentacle under each of up to `count` players (rng-shuffled), the rest anywhere.
  const pool = [...players];
  const anchors: { x: number; z: number }[] = [];
  while (anchors.length < count && pool.length > 0) {
    const p = pool.splice(ctx.rng.int(0, pool.length - 1), 1)[0];
    anchors.push({ x: p.pos.x, z: p.pos.z });
  }
  const spots = spacedSpots((lo, hi) => ctx.rng.range(lo, hi), probe, {
    center: { x: boss.pos.x, z: boss.pos.z },
    anchors,
    count,
    scatter: 1.5,
    fieldRadius: TN.fieldRadius,
    minSpacing: TN.minSpacing,
    radius: TN.radius,
    refLift,
    attempts: 8,
  });
  for (const at of spots) {
    addEffect(state, {
      kind: 'tentacle',
      id: nextEffectId(state),
      phase: 'warn',
      x: at.x,
      z: at.z,
      radius: TN.radius,
      remaining: TN.warnSec,
      total: TN.warnSec,
    });
  }
  return spots.length > 0;
}

function tickUndertow(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitUndertowView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase === 'cast') {
    setBossBar(boss, RIFT_KIT_NAMES.undertow, e.total, e.remaining);
    if (e.remaining > 1e-6) return;
    clearBossBar(boss, RIFT_KIT_NAMES.undertow);
    e.phase = 'pull';
    e.remaining = U.pullSec;
    e.total = U.pullSec;
    state.dirty = true;
    return;
  }
  if (e.phase === 'pull') {
    const center = { x: e.x, z: e.z };
    for (const p of players) {
      const next = undertowStep(p.pos, center, U.pullSpeed, DT);
      p.pos.x = next.x;
      p.pos.z = next.z;
    }
    if (e.remaining > 1e-6) return;
    // The breaker: hit whoever the current dragged in, throw everyone clear.
    const centerBody = { ...boss, pos: { ...boss.pos, x: e.x, z: e.z } };
    for (const p of players) {
      const dx = p.pos.x - e.x;
      const dz = p.pos.z - e.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= U.waveRadius * U.waveRadius) {
        kitHit(ctx, boss, state, p, U, 'frost', RIFT_KIT_NAMES.undertowWave, true);
      }
      if (!p.dead && d2 <= U.knockRadius * U.knockRadius) {
        ctx.applyKnockback(centerBody, p, U.knockback);
      }
    }
    e.phase = 'wave';
    e.remaining = U.waveSec;
    e.total = U.waveSec;
    state.dirty = true;
    return;
  }
  if (e.remaining > 1e-6) return;
  removeEffect(state, e.id);
  boss.riftKitHold = false;
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

function tickCorruption(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  view: RiftKitCorruptionView,
  players: readonly Entity[],
): void {
  // Players who left the floor (or died) drop their bar: a death is already the
  // price, so a revived player starts clean at 0 (pinned in the feedback test).
  for (const id of [...state.corruption.keys()]) {
    if (players.some((p) => p.id === id)) continue;
    const gone = ctx.entities.get(id);
    if (gone) removeAuraById(ctx, gone, RIFT_KIT_AURA.corruption);
    state.corruption.delete(id);
  }
  const rate = heatRate(C.perSec, state.budget);
  const pools = state.effects.filter((e) => e.kind === 'pool');
  let changed = false;
  const entries: RiftKitCorruptionView['entries'] = [];
  for (const p of players) {
    let value = state.corruption.get(p.id);
    if (value === undefined) {
      value = 0;
      changed = true;
    }
    const before = quantize(value);
    let gain = rate;
    for (const pool of pools) {
      const dx = p.pos.x - pool.x;
      const dz = p.pos.z - pool.z;
      if (dx * dx + dz * dz <= pool.radius * pool.radius) {
        gain += C.poolPerSec;
        break;
      }
    }
    const prev = value;
    value = Math.min(C.max, value + gain * DT);
    // One personal warning as the bar crosses into its last quarter.
    if (prev < C.max * C.warnShare && value >= C.max * C.warnShare) {
      ctx.emit({
        type: 'log',
        text: 'Abyssal Corruption seeps into you. Purify it before it ruptures!',
        color: '#7fd6c8',
        pid: p.id,
      });
    }
    if (value >= C.max - 1e-6) {
      // The rupture: the boulder/death-zone pattern, flat hp + max hp.
      removeAuraById(ctx, p, RIFT_KIT_AURA.corruption);
      if (isExtraActionCast(p.castingAbility)) ctx.cancelCast(p);
      ctx.dealDamage(
        boss,
        p,
        p.hp + p.maxHp,
        false,
        'shadow',
        RIFT_KIT_NAMES.corruptionDetonate,
        'hit',
        true,
      );
      addEffect(state, {
        kind: 'rupture',
        id: nextEffectId(state),
        targetId: p.id,
        remaining: 1,
        total: 1,
      });
      value = 0;
      changed = true;
    }
    state.corruption.set(p.id, value);
    if (!p.dead) wearCorruption(ctx, boss, p, value);
    const purifying = isExtraActionCast(p.castingAbility);
    const old = view.entries.find((x) => x.id === p.id);
    if (quantize(value) !== before || old?.purifying !== purifying) changed = true;
    entries.push({ id: p.id, value: quantize(value), purifying });
  }
  if (changed || entries.length !== view.entries.length) {
    view.entries = entries;
    state.dirty = true;
  }
}

/** The pools sting whoever stands in them, once a second, all together. */
function tickPools(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  state.poolTick -= DT;
  const sting = state.poolTick <= 1e-6;
  if (sting) state.poolTick += POOL.tickSec;
  for (const e of [...state.effects]) {
    if (e.kind !== 'pool') continue;
    e.remaining -= DT;
    if (e.remaining <= 1e-6) {
      removeEffect(state, e.id);
      continue;
    }
    if (!sting) continue;
    for (const p of players) {
      const dx = p.pos.x - e.x;
      const dz = p.pos.z - e.z;
      if (dx * dx + dz * dz <= e.radius * e.radius)
        kitHit(ctx, boss, state, p, POOL, 'shadow', RIFT_KIT_NAMES.corruptionPool, true);
    }
  }
}

function tickTentacle(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitTentacleView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.remaining > 1e-6) return;
  if (e.phase === 'slam') {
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
  e.phase = 'slam';
  e.remaining = TN.slamSec;
  e.total = TN.slamSec;
  state.dirty = true;
}

export function tickTideEffects(
  ctx: SimContext,
  _inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'undertow') tickUndertow(ctx, boss, state, e, players);
    else if (e.kind === 'tentacle') tickTentacle(ctx, boss, state, e, players);
    else if (e.kind === 'rupture') {
      e.remaining -= DT;
      if (e.remaining <= 1e-6) removeEffect(state, e.id);
    }
  }
  tickPools(ctx, boss, state, players);
  const view = corruptionView(state);
  if (view) tickCorruption(ctx, boss, state, view, players);
}

/** Teardown (evade, death, floor reset): every bar comes off. */
export function clearTide(
  ctx: SimContext,
  boss: Entity | undefined,
  state: RiftBossKitState,
): void {
  for (const id of state.corruption.keys()) {
    const p = ctx.entities.get(id);
    if (p) removeAuraById(ctx, p, RIFT_KIT_AURA.corruption);
  }
  state.corruption.clear();
  if (boss && state.boss === 'tide') {
    boss.riftKitHold = false;
    clearBossBar(boss, RIFT_KIT_NAMES.undertow);
  }
}
