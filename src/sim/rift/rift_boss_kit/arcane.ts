// Tholaris, the Voidseer (rift_boss_arcane) in a ranked rift.
//   (a) Mirror of the Self (reflections.ts): a void reflection of every
//       player steps out beside them and hunts them with their own attacks;
//       trade targets (each takes half damage from its own player) before
//       they collapse into their players.
//   (b) Void Shards (B and up): telegraphed shards fall from the ceiling, one
//       near each of a few players and the rest spread across the room, never
//       closer than `minSpacing` to each other, so there are always real gaps
//       to stand in. They fall on top of the reflections.

import { RIFT_KIT_NAMES, RIFT_KIT_TUNING } from '../../content/rift/rift_boss_kit_tuning';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { spacedSpots } from './placement';
import { clearReflections, tickReflections } from './reflections';
import { voidShardCount } from './rules';
import { addEffect, kitFloorProbe, kitHit, nextEffectId, removeEffect } from './shared';
import type { RiftBossKitState, RiftKitShardView } from './types';

const S = RIFT_KIT_TUNING.voidShards;

/** One volley: one shard near each of up to `count` players (rng order), the
 *  rest spread over the room, every pair at least `minSpacing` apart. Not a
 *  busy mechanic: it falls on top of whatever else is happening. */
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
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'shard') tickShard(ctx, boss, state, e, players);
  }
  tickReflections(ctx, inst, boss, state, players);
}

export function clearArcane(ctx: SimContext, boss: Entity | undefined, state: RiftBossKitState) {
  clearReflections(ctx, boss, state);
}
