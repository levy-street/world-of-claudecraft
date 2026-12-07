// Krellun, the Depthmaw (rift_boss_tide) in a ranked rift.
//   (a) Undertow: a cast at his feet, then the current drags everyone toward
//       him, then a breaking wave hits whoever is still close and throws
//       everyone in the room back. Running out against the pull is the dodge.
//   (b) Abyssal Corruption: marked players must press the EXTRA ACTION button
//       (Purify, a short channel: no casting or swinging while it runs) before
//       the mark ruptures, which kills.

import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';
import { isExtraActionCast } from '../../extra_action';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { corruptionRuptures, riftKitSlots, undertowStep } from './rules';
import {
  addEffect,
  clearBossBar,
  kitHit,
  kitYell,
  nextEffectId,
  removeAuraById,
  removeEffect,
  setBossBar,
} from './shared';
import type { RiftBossKitState, RiftKitCorruptionView, RiftKitUndertowView } from './types';

const U = RIFT_KIT_TUNING.undertow;
const C = RIFT_KIT_TUNING.corruption;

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

export function startCorruption(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  if (players.length === 0) return;
  const count = riftKitSlots(state.budget).tempo && players.length >= 3 ? C.tempoTargets : 1;
  const pool = [...players];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const victim = pool.splice(ctx.rng.int(0, pool.length - 1), 1)[0];
    ctx.applyAura(victim, {
      id: RIFT_KIT_AURA.corruption,
      name: RIFT_KIT_NAMES.corruption,
      kind: 'internal_cd',
      remaining: C.durationSec,
      duration: C.durationSec,
      value: 0,
      sourceId: boss.id,
      school: 'shadow',
      encounterOwned: true,
    });
    addEffect(state, {
      kind: 'corruption',
      id: nextEffectId(state),
      phase: 'marked',
      targetId: victim.id,
      purifying: false,
      remaining: C.durationSec,
      total: C.durationSec,
    });
    ctx.emit({
      type: 'log',
      text: 'Abyssal Corruption seeps into you. Purify it before it ruptures!',
      color: '#7fd6c8',
      pid: victim.id,
    });
  }
  state.busy = 'corruption';
  kitYell(ctx, boss, 'The abyss festers in you.');
}

/** The extra action landed: the mark is washed away. */
export function purifyCorruption(ctx: SimContext, p: Entity): void {
  removeAuraById(ctx, p, RIFT_KIT_AURA.corruption);
  for (const inst of ctx.riftInstances) {
    const state = inst.riftBossKit;
    if (!state) continue;
    for (const e of state.effects) {
      if (e.kind !== 'corruption' || e.targetId !== p.id || e.phase !== 'marked') continue;
      e.phase = 'purified';
      e.purifying = false;
      e.remaining = 1;
      e.total = 1;
      state.dirty = true;
    }
  }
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
  e: RiftKitCorruptionView,
  players: readonly Entity[],
): void {
  const victim = ctx.entities.get(e.targetId);
  e.remaining -= DT;
  if (e.phase === 'marked') {
    // Dead, gone, or off the floor (hearth, leave): the mark simply lifts; it
    // never ruptures on someone outside the rift.
    if (!victim || victim.dead || !players.some((p) => p.id === victim.id)) {
      if (victim) removeAuraById(ctx, victim, RIFT_KIT_AURA.corruption);
      removeEffect(state, e.id);
    } else {
      const purifying = isExtraActionCast(victim.castingAbility);
      if (purifying !== e.purifying) {
        e.purifying = purifying;
        state.dirty = true;
      }
      if (corruptionRuptures(e.remaining, false)) {
        removeAuraById(ctx, victim, RIFT_KIT_AURA.corruption);
        if (isExtraActionCast(victim.castingAbility)) ctx.cancelCast(victim);
        // The one-shot: the boulder/death-zone pattern, flat hp + max hp.
        ctx.dealDamage(
          boss,
          victim,
          victim.hp + victim.maxHp,
          false,
          'shadow',
          RIFT_KIT_NAMES.corruptionDetonate,
          'hit',
          true,
        );
        e.phase = 'rupture';
        e.remaining = 1;
        e.total = 1;
        state.dirty = true;
      }
    }
  } else if (e.remaining <= 1e-6) {
    removeEffect(state, e.id);
  }
  if (state.busy === 'corruption' && !state.effects.some((x) => x.kind === 'corruption')) {
    state.busy = null;
    state.spacing = RIFT_KIT_TUNING.spacingSec;
  }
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
    else if (e.kind === 'corruption') tickCorruption(ctx, boss, state, e, players);
  }
}

/** Teardown (evade, death, floor reset): every mark comes off. */
export function clearTide(
  ctx: SimContext,
  boss: Entity | undefined,
  state: RiftBossKitState,
): void {
  for (const e of state.effects) {
    if (e.kind !== 'corruption') continue;
    const victim = ctx.entities.get(e.targetId);
    if (victim) removeAuraById(ctx, victim, RIFT_KIT_AURA.corruption);
  }
  if (boss) {
    boss.riftKitHold = false;
    clearBossBar(boss, RIFT_KIT_NAMES.undertow);
  }
}
