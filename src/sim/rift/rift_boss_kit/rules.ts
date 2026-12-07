// Pure rules behind the ranked-rift boss kits: targeting, distances, timing
// and resolution. No SimContext, no rng (callers draw and pass indices), so a
// Vitest imports every rule directly (tests/rift_boss_kit_rules.test.ts).

import { RIFT_KIT_RANK_KEYS, RIFT_KIT_TUNING } from '../../content/rift/rift_boss_kit_tuning';

export interface KitPoint {
  id: number;
  x: number;
  z: number;
}

/** Which kit slots a rank budget (RIFT_RANK_MECHANIC_BUDGET) opens: C opens
 *  (a), B adds (b), A adds the tempo, S adds the soft enrage. */
export function riftKitSlots(budget: number): {
  a: boolean;
  b: boolean;
  tempo: boolean;
  enrage: boolean;
} {
  return {
    a: budget > RIFT_KIT_RANK_KEYS.indexOf('riftKitA'),
    b: budget > RIFT_KIT_RANK_KEYS.indexOf('riftKitB'),
    tempo: budget > RIFT_KIT_RANK_KEYS.indexOf('riftKitTempo'),
    enrage: budget > RIFT_KIT_RANK_KEYS.indexOf('riftKitEnrage'),
  };
}

/** A mechanic's interval at this budget (the tempo slot shortens every cadence). */
export function riftKitCadence(everySec: number, budget: number): number {
  return riftKitSlots(budget).tempo ? everySec * RIFT_KIT_TUNING.tempoCadenceMult : everySec;
}

function d2(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

/** Chain lightning: from the primary, each jump goes to the NEAREST player not
 *  yet hit within `jumpRadius` of the LAST one hit (ties: lower id). Returns
 *  the ordered hit ids, primary first. Spreading out is the counterplay. */
export function chainLightningHops(
  primaryId: number,
  players: readonly KitPoint[],
  jumpRadius: number,
  maxHits: number,
): number[] {
  const byId = new Map(players.map((p) => [p.id, p]));
  const first = byId.get(primaryId);
  if (!first || maxHits <= 0) return [];
  const hops = [primaryId];
  const hit = new Set(hops);
  let last = first;
  const r2 = jumpRadius * jumpRadius;
  while (hops.length < maxHits) {
    let best: KitPoint | null = null;
    let bestD = Infinity;
    for (const p of players) {
      if (hit.has(p.id)) continue;
      const d = d2(last, p);
      if (d > r2) continue;
      if (d < bestD || (d === bestD && best !== null && p.id < best.id)) {
        best = p;
        bestD = d;
      }
    }
    if (!best) break;
    hops.push(best.id);
    hit.add(best.id);
    last = best;
  }
  return hops;
}

/** The tether snaps once the pair stands at least `breakDistance` apart. */
export function tetherBroken(
  a: { x: number; z: number },
  b: { x: number; z: number },
  breakDistance: number,
): boolean {
  return d2(a, b) >= breakDistance * breakDistance;
}

/** Two distinct picks from a sorted id list using two rng-drawn indices. The
 *  second index is drawn over the REMAINING ids, so it can never repeat. */
export function pickPair(
  sortedIds: readonly number[],
  firstIndex: number,
  secondIndex: number,
): [number, number] | null {
  if (sortedIds.length < 2) return null;
  const a = sortedIds[firstIndex % sortedIds.length];
  const rest = sortedIds.filter((id) => id !== a);
  return [a, rest[secondIndex % rest.length]];
}

/** The equal duel stamina pool: a share of the mean of both max-health pools.
 *  Both duelists get exactly this; nothing about class or role moves it. */
export function duelStaminaPool(maxHpA: number, maxHpB: number, share: number): number {
  return Math.max(1, Math.round(((maxHpA + maxHpB) / 2) * share));
}

/** Who won: the first to empty the other's stamina, else whoever has more left
 *  when the timer ends; a dead-even bout has no winner. */
export function duelWinner(
  aId: number,
  bId: number,
  aStamina: number,
  bStamina: number,
): number | null {
  if (aStamina <= 0 && bStamina > 0) return bId;
  if (bStamina <= 0 && aStamina > 0) return aId;
  if (aStamina === bStamina) return null;
  return aStamina > bStamina ? aId : bId;
}

/** The duel ends early the moment either stamina is empty. */
export function duelDecided(aStamina: number, bStamina: number): boolean {
  return aStamina <= 0 || bStamina <= 0;
}

/** Pull a point back inside a ring (the duel arena), keeping a small margin. */
export function clampIntoRing(
  pos: { x: number; z: number },
  center: { x: number; z: number },
  radius: number,
): { x: number; z: number } | null {
  const inner = Math.max(0.1, radius - 0.35);
  const dx = pos.x - center.x;
  const dz = pos.z - center.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d <= inner) return null;
  if (d < 1e-6) return { x: center.x, z: center.z };
  return { x: center.x + (dx / d) * inner, z: center.z + (dz / d) * inner };
}

/** Where the duel ring goes: `offset` yards from the boss toward where the
 *  group stands (the open floor), so it is always inside the room. */
export function duelRingCenter(
  boss: { x: number; z: number },
  groupCentroid: { x: number; z: number } | null,
  facing: number,
  offset: number,
): { x: number; z: number } {
  let dx = groupCentroid ? groupCentroid.x - boss.x : 0;
  let dz = groupCentroid ? groupCentroid.z - boss.z : 0;
  let d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.5) {
    dx = Math.sin(facing);
    dz = Math.cos(facing);
    d = 1;
  }
  return { x: boss.x + (dx / d) * offset, z: boss.z + (dz / d) * offset };
}

/** The purify channel completes after `purifySec` uninterrupted seconds. */
export function purifyComplete(elapsedSec: number, purifySec: number): boolean {
  return elapsedSec >= purifySec - 1e-6;
}

/** Corruption ruptures (the one-shot) only if nobody purified it in time. */
export function corruptionRuptures(remainingSec: number, purified: boolean): boolean {
  return !purified && remainingSec <= 1e-6;
}

/** The four standing points of the mirror (boss + copies) round the boss. The
 *  real boss takes `realSlot` (an rng-drawn index), the copies the rest. */
export function mirrorAnchors(
  center: { x: number; z: number },
  radius: number,
  count: number,
  rotation: number,
): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < count; i++) {
    const a = rotation + (i / count) * Math.PI * 2;
    out.push({ x: center.x + Math.sin(a) * radius, z: center.z + Math.cos(a) * radius });
  }
  return out;
}

/** The copies shatter early once the group has stripped this much of the real
 *  boss's health since they appeared (they found him). */
export function mirrorFound(
  hpAtStart: number,
  hpNow: number,
  maxHp: number,
  fraction: number,
): boolean {
  return hpAtStart - hpNow >= maxHp * fraction;
}

/** How many void shards one volley drops for this many living players. */
export function voidShardCount(livingPlayers: number, base: number, max: number): number {
  return Math.min(max, base + Math.floor(Math.max(0, livingPlayers - 1) / 2));
}

/** One undertow tick: the point slides `speed * dt` toward the centre, never
 *  past a one-yard core (nobody is stacked inside the boss). */
export function undertowStep(
  pos: { x: number; z: number },
  center: { x: number; z: number },
  speed: number,
  dt: number,
): { x: number; z: number } {
  const dx = center.x - pos.x;
  const dz = center.z - pos.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  const room = d - 1;
  if (room <= 0) return { x: pos.x, z: pos.z };
  const step = Math.min(room, speed * dt);
  return { x: pos.x + (dx / d) * step, z: pos.z + (dz / d) * step };
}

/** S-rank soft enrage: Rift Fury stacks earned after `combatSec` of combat. */
export function softEnrageStacks(
  combatSec: number,
  cfg: { afterSec: number; stackEverySec: number; maxStacks: number },
): number {
  if (combatSec < cfg.afterSec) return 0;
  return Math.min(cfg.maxStacks, 1 + Math.floor((combatSec - cfg.afterSec) / cfg.stackEverySec));
}

/** The reflected amount: a share of the hit, capped against the caster's pool. */
export function reflectedAmount(
  amount: number,
  share: number,
  casterMaxHp: number,
  capShare: number,
): number {
  return Math.max(1, Math.floor(Math.min(amount * share, casterMaxHp * capShare)));
}
