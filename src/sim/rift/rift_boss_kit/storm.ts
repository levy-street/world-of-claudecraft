// Ixavor, Stormcaller (rift_boss_storm) in a ranked rift.
//   (a) Chain Lightning: a cast at one player, then a bolt that jumps to the
//       nearest unhit player within a few yards of the last hit. Standing a
//       little apart is the counterplay.
//   (b) Lightning Tether: two players are linked and slowed; they must get the
//       break distance apart before the link overloads on both. Solo, the link
//       runs from the player to Ixavor himself.

import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { chainLightningHops, pickPair, tetherBroken } from './rules';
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
import type { RiftBossKitState, RiftKitChainCastView, RiftKitTetherView } from './types';

const CH = RIFT_KIT_TUNING.chain;
const T = RIFT_KIT_TUNING.tether;

function finishMechanic(state: RiftBossKitState): void {
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

export function startChain(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  if (players.length === 0) return;
  // Prefer someone other than the tank, so the bolt starts out in the group.
  const others = players.filter((p) => p.id !== boss.aggroTargetId);
  const pool = others.length > 0 ? others : players;
  const target = pool[ctx.rng.int(0, pool.length - 1)];
  addEffect(state, {
    kind: 'chainCast',
    id: nextEffectId(state),
    bossId: boss.id,
    targetId: target.id,
    jumpRadius: CH.jumpRadius,
    remaining: CH.castSec,
    total: CH.castSec,
  });
  setBossBar(boss, RIFT_KIT_NAMES.chain, CH.castSec, CH.castSec);
  state.busy = 'chain';
}

export function startTether(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  if (players.length === 0) return;
  let aId: number;
  let bId: number;
  if (players.length >= 2) {
    const ids = players.map((p) => p.id);
    const pair = pickPair(ids, ctx.rng.int(0, ids.length - 1), ctx.rng.int(0, ids.length - 2)) as [
      number,
      number,
    ];
    [aId, bId] = pair;
  } else {
    aId = players[0].id;
    bId = boss.id;
  }
  for (const id of [aId, bId]) {
    const e = ctx.entities.get(id);
    if (!e || e.kind !== 'player') continue;
    ctx.applyAura(e, {
      id: RIFT_KIT_AURA.tetherSlow,
      name: RIFT_KIT_NAMES.tether,
      kind: 'slow',
      remaining: T.durationSec,
      duration: T.durationSec,
      value: T.slowMult,
      sourceId: boss.id,
      school: 'nature',
      encounterOwned: true,
    });
  }
  addEffect(state, {
    kind: 'tether',
    id: nextEffectId(state),
    phase: 'linked',
    aId,
    bId,
    breakDistance: T.breakDistance,
    remaining: T.durationSec,
    total: T.durationSec,
  });
  state.busy = 'tether';
  kitYell(ctx, boss, 'Bound by the storm!');
}

function tickChainCast(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitChainCastView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  setBossBar(boss, RIFT_KIT_NAMES.chain, e.total, e.remaining);
  if (e.remaining > 1e-6) return;
  clearBossBar(boss, RIFT_KIT_NAMES.chain);
  removeEffect(state, e.id);
  const target = players.find((p) => p.id === e.targetId) ?? players[0];
  if (target) {
    const hops = chainLightningHops(
      target.id,
      players.map((p) => ({ id: p.id, x: p.pos.x, z: p.pos.z })),
      CH.jumpRadius,
      CH.maxHits,
    );
    for (const id of hops) {
      const p = ctx.entities.get(id);
      if (p && !p.dead) kitHit(ctx, boss, state, p, CH, 'nature', RIFT_KIT_NAMES.chain, true);
    }
    addEffect(state, {
      kind: 'chainBolt',
      id: nextEffectId(state),
      bossId: boss.id,
      hops,
      remaining: CH.boltSec,
      total: CH.boltSec,
    });
  }
  finishMechanic(state);
}

function endTetherSlows(ctx: SimContext, e: RiftKitTetherView): void {
  for (const id of [e.aId, e.bId]) {
    const p = ctx.entities.get(id);
    if (p?.kind === 'player') removeAuraById(ctx, p, RIFT_KIT_AURA.tetherSlow);
  }
}

function tickTether(ctx: SimContext, boss: Entity, state: RiftBossKitState, e: RiftKitTetherView) {
  e.remaining -= DT;
  if (e.phase !== 'linked') {
    if (e.remaining <= 1e-6) removeEffect(state, e.id);
    return;
  }
  const a = ctx.entities.get(e.aId);
  const b = ctx.entities.get(e.bId);
  if (!a || !b || a.dead || b.dead) {
    endTetherSlows(ctx, e);
    removeEffect(state, e.id);
    finishMechanic(state);
    return;
  }
  if (tetherBroken(a.pos, b.pos, e.breakDistance)) {
    endTetherSlows(ctx, e);
    e.phase = 'broken';
    e.remaining = 0.6;
    e.total = 0.6;
    state.dirty = true;
    finishMechanic(state);
    return;
  }
  if (e.remaining > 1e-6) return;
  endTetherSlows(ctx, e);
  for (const p of [a, b]) {
    if (p.kind === 'player')
      kitHit(ctx, boss, state, p, T, 'nature', RIFT_KIT_NAMES.tetherOverload, true);
  }
  e.phase = 'overload';
  e.remaining = 0.8;
  e.total = 0.8;
  state.dirty = true;
  finishMechanic(state);
}

export function tickStormEffects(
  ctx: SimContext,
  _inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'chainCast') tickChainCast(ctx, boss, state, e, players);
    else if (e.kind === 'tether') tickTether(ctx, boss, state, e);
    else if (e.kind === 'chainBolt') {
      e.remaining -= DT;
      if (e.remaining <= 1e-6) removeEffect(state, e.id);
    }
  }
}

export function clearStorm(ctx: SimContext, boss: Entity | undefined, state: RiftBossKitState) {
  for (const e of state.effects) if (e.kind === 'tether') endTetherSlows(ctx, e);
  if (boss) clearBossBar(boss, RIFT_KIT_NAMES.chain);
}
