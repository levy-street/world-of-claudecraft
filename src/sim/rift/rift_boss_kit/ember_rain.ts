// Mavrok's Cinder Hail (rift_boss_ember, B+, busy): the raid fire boss's safe
// spot (Ignivar's Forge Judgment, src/sim/ignivar_forge_judgment.ts) sized for
// a rift room. He stops and calls it: one shelter (a safe circle) opens within
// a short run of every player and away from him, and fire meteors fall one
// after another across the room, each a telegraphed circle that hits whoever
// stands in it. When the bar ends a Forge Blast scorches everyone still
// outside the shelter (capped below a one-shot, but heavy).
//
// One 'emberRain' effect carries the shelter and every meteor (each with its
// own landing time), so the online mirror needs nothing new. Rng: drawn only
// at the start (the shelter, then the meteor spots).

import { RIFT_KIT_NAMES, RIFT_KIT_TUNING } from '../../content/rift/rift_boss_kit_tuning';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { farFromAll, shelterSpot, spacedSpots } from './placement';
import { riftKitSlots } from './rules';
import {
  addEffect,
  clearBossBar,
  kitFloorProbe,
  kitHit,
  kitYell,
  nextEffectId,
  removeEffect,
  setBossBar,
} from './shared';
import type { RiftBossKitState, RiftKitEmberRainView } from './types';

const ER = RIFT_KIT_TUNING.emberRain;

/** Inside the shelter (its rim counts as inside). */
export function inShelter(p: { x: number; z: number }, e: RiftKitEmberRainView): boolean {
  return Math.hypot(p.x - e.shelterX, p.z - e.shelterZ) <= e.shelterRadius;
}

/** When the i-th of `count` meteors lands, seconds into the call: the first
 *  at `firstFallSec + fallSec`, the last a beat before the blast. */
export function emberRainLandTimes(count: number): number[] {
  const first = ER.firstFallSec + ER.fallSec;
  const last = Math.max(first, ER.castSec - 0.4);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(count <= 1 ? first : first + ((last - first) * i) / (count - 1));
  }
  return out;
}

/** Start the call. False when no shelter fits (it retries a moment later). */
export function startEmberRain(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length === 0) return false;
  const probe = kitFloorProbe(ctx, inst);
  const refLift = probe.lift(boss.pos.x, boss.pos.z);
  const draw = (lo: number, hi: number) => ctx.rng.range(lo, hi);
  const shelter = shelterSpot(draw, probe, {
    players: players.map((p) => ({ x: p.pos.x, z: p.pos.z })),
    boss: { x: boss.pos.x, z: boss.pos.z },
    radius: ER.shelterRadius,
    minBossDist: ER.shelterMinBossDist,
    maxReach: ER.shelterReach,
    refLift,
    attempts: 10,
  });
  if (!shelter) return false;
  const count = riftKitSlots(state.budget).tempo ? ER.tempoMeteors : ER.meteors;
  // One meteor on each player (the first few), the rest across the room; none
  // inside the shelter, so it is always the safe place to be.
  const keepOut = [shelter];
  const keepOutDist = ER.shelterRadius + ER.meteorRadius + 0.5;
  const spots = spacedSpots(draw, probe, {
    center: { x: boss.pos.x, z: boss.pos.z },
    anchors: players.map((p) => ({ x: p.pos.x, z: p.pos.z })),
    count: count + 3,
    scatter: 2,
    fieldRadius: ER.fieldRadius,
    minSpacing: ER.meteorSpacing,
    radius: ER.meteorRadius,
    refLift,
    attempts: 6,
  })
    .filter((at) => farFromAll(at, keepOut, keepOutDist))
    .slice(0, count);
  const times = emberRainLandTimes(spots.length);
  boss.riftKitHold = true;
  addEffect(state, {
    kind: 'emberRain',
    id: nextEffectId(state),
    phase: 'falling',
    bossId: boss.id,
    shelterX: shelter.x,
    shelterZ: shelter.z,
    shelterRadius: ER.shelterRadius,
    meteors: spots.map((at, i) => ({
      id: i,
      x: at.x,
      z: at.z,
      radius: ER.meteorRadius,
      at: times[i],
      fall: ER.fallSec,
      landed: false,
    })),
    remaining: ER.castSec,
    total: ER.castSec,
  });
  setBossBar(boss, RIFT_KIT_NAMES.emberRain, ER.castSec, ER.castSec);
  state.busy = 'emberRain';
  kitYell(ctx, boss, 'Into the shelter, or burn!');
  return true;
}

/** Per tick for one call: land the meteors that are due, then the blast. */
export function tickEmberRain(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitEmberRainView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase === 'blast') {
    if (e.remaining <= 1e-6) removeEffect(state, e.id);
    return;
  }
  setBossBar(boss, RIFT_KIT_NAMES.emberRain, e.total, Math.max(0, e.remaining));
  const elapsed = e.total - e.remaining;
  for (const m of e.meteors) {
    if (m.landed || elapsed + 1e-6 < m.at) continue;
    m.landed = true;
    state.dirty = true;
    const r2 = m.radius * m.radius;
    for (const p of players) {
      const dx = p.pos.x - m.x;
      const dz = p.pos.z - m.z;
      // Dodgeable (a telegraphed circle), so not capped.
      if (dx * dx + dz * dz <= r2)
        kitHit(ctx, boss, state, p, ER, 'fire', RIFT_KIT_NAMES.emberRain, false);
    }
  }
  if (e.remaining > 1e-6) return;
  clearBossBar(boss, RIFT_KIT_NAMES.emberRain);
  boss.riftKitHold = false;
  for (const p of players) {
    if (inShelter(p.pos, e)) continue;
    // The whole room bar one circle: capped below a one-shot.
    kitHit(ctx, boss, state, p, ER.blast, 'fire', RIFT_KIT_NAMES.forgeBlast, true);
  }
  e.phase = 'blast';
  e.remaining = ER.blastSec;
  e.total = ER.blastSec;
  state.dirty = true;
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

/** Teardown: his hold and bar come off with the call. */
export function clearEmberRain(boss: Entity | undefined, state: RiftBossKitState): void {
  if (!boss) return;
  for (const e of state.effects) {
    if (e.kind !== 'emberRain' || e.phase !== 'falling') continue;
    boss.riftKitHold = false;
    clearBossBar(boss, RIFT_KIT_NAMES.emberRain);
  }
}
