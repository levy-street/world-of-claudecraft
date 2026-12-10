// Pure rules behind the ranked-rift boss kits: targeting, distances, timing
// and resolution. No SimContext, no rng (callers draw and pass indices), so a
// Vitest imports every rule directly (tests/rift_boss_kit_rules.test.ts).

import {
  RIFT_KIT_MAX_PLAYERS,
  RIFT_KIT_RANK_KEYS,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';

export interface KitPoint {
  id: number;
  x: number;
  z: number;
}

/** The group size every kit mechanic scales from: the living players in the
 *  room, never past RIFT_KIT_MAX_PLAYERS (five). A raid-size party that gets
 *  into a ranked rift meets the five-player kit, not a bigger one. */
export function kitGroupSize(livingPlayers: number): number {
  return Math.max(0, Math.min(RIFT_KIT_MAX_PLAYERS, Math.floor(livingPlayers)));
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

/** How a settled bout reads (Durgan's duel, feedback round 6).
 *  - 'clean': one stamina pool emptied; the other duelist wins at once.
 *  - 'timeout': the clock ran out; whoever dealt MORE stamina damage wins
 *    (both pools start equal, so that is whoever has more left). A dead-even
 *    bout has no winner and no loser.
 *  - 'collusion': the clock ran out with less than `collusionShare` of one
 *    pool dealt between the two of them: a thrown duel. No winner, and BOTH
 *    count as losers. */
export interface DuelVerdict {
  kind: 'clean' | 'timeout' | 'collusion';
  winnerId: number | null;
  loserIds: number[];
}

export function duelVerdict(
  aId: number,
  bId: number,
  aStamina: number,
  bStamina: number,
  maxStamina: number,
  collusionShare: number,
): DuelVerdict {
  if (duelDecided(aStamina, bStamina)) {
    const winnerId = duelWinner(aId, bId, aStamina, bStamina);
    const loserIds = winnerId === null ? [aId, bId] : [winnerId === aId ? bId : aId];
    return { kind: 'clean', winnerId, loserIds };
  }
  const dealt = Math.max(0, maxStamina - aStamina) + Math.max(0, maxStamina - bStamina);
  if (dealt < maxStamina * collusionShare) {
    return { kind: 'collusion', winnerId: null, loserIds: [aId, bId] };
  }
  const winnerId = duelWinner(aId, bId, aStamina, bStamina);
  return {
    kind: 'timeout',
    winnerId,
    loserIds: winnerId === null ? [] : [winnerId === aId ? bId : aId],
  };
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

/** The ring is closed from outside too: a body of `bodyRadius` that is not a
 *  duelist and stands inside the wall goes back out, just past it, along the
 *  line from the centre (straight out along +x from the dead centre). Null
 *  when it is already outside. */
export function pushOutOfRing(
  pos: { x: number; z: number },
  center: { x: number; z: number },
  radius: number,
  bodyRadius: number,
): { x: number; z: number } | null {
  const outer = radius + bodyRadius;
  const dx = pos.x - center.x;
  const dz = pos.z - center.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d >= outer) return null;
  if (d < 1e-6) return { x: center.x + outer, z: center.z };
  return { x: center.x + (dx / d) * outer, z: center.z + (dz / d) * outer };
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
  return Math.min(max, base + Math.floor(Math.max(0, kitGroupSize(livingPlayers) - 1) / 2));
}

/** How many Skyfall circles one volley drops: one more per extra player,
 *  capped, and never counting past a five-player group (kitGroupSize). */
export function skyStrikeCount(livingPlayers: number, base: number, max: number): number {
  return Math.min(max, base + Math.max(0, kitGroupSize(livingPlayers) - 1));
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

// ---------------------------------------------------------------- phase 2

/** Kaelvyr: the Frozen Heart's chill multiplier after `heldSec` on the current
 *  carrier and `passes` hand-overs: it grows while held, and every pass makes
 *  it colder for good. */
export function heartPower(
  heldSec: number,
  passes: number,
  cfg: { growPerSec: number; perPass: number },
): number {
  return (1 + cfg.growPerSec * Math.max(0, heldSec)) * (1 + cfg.perPass * Math.max(0, passes));
}

/** How long one carrier may hold the heart: the hold limit with an ally to
 *  pass to, the whole heart when the room is one player (nobody can take it). */
export function heartHoldLimit(
  livingPlayers: number,
  cfg: { holdLimitSec: number; durationSec: number },
): number {
  return livingPlayers >= 2 ? cfg.holdLimitSec : cfg.durationSec;
}

/** Who a pass reaches: the carrier's chosen ally (their current target, a
 *  living player on the floor in range) or else the NEAREST ally in range
 *  (ties: lower id). Null when nobody is in range. */
export function heartRecipient(
  carrier: KitPoint,
  chosenId: number | null,
  allies: readonly KitPoint[],
  range: number,
): number | null {
  const r2 = range * range;
  let best: KitPoint | null = null;
  let bestD = Infinity;
  for (const a of allies) {
    if (a.id === carrier.id) continue;
    const d = d2(carrier, a);
    if (d > r2) continue;
    if (a.id === chosenId) return a.id;
    if (d < bestD || (d === bestD && best !== null && a.id < best.id)) {
      best = a;
      bestD = d;
    }
  }
  return best ? best.id : null;
}

/** Kaelvyr's frost strike footprint: a cone from (ox, oz) along `angle`
 *  (atan2(dx, dz), like Entity.facing) of total width `arc`, or a nova. */
export function inFrostStrike(
  p: { x: number; z: number },
  strike: {
    shape: 'cone' | 'nova';
    x: number;
    z: number;
    angle: number;
    arc: number;
    radius: number;
  },
): boolean {
  const dx = p.x - strike.x;
  const dz = p.z - strike.z;
  const dist2 = dx * dx + dz * dz;
  if (dist2 > strike.radius * strike.radius) return false;
  if (strike.shape === 'nova') return true;
  if (dist2 < 0.25) return true;
  let diff = Math.atan2(dx, dz) - strike.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= strike.arc / 2;
}

/** Zhyra's shadow: one step toward its prey at `speed`, never overshooting. */
export function stalkStep(
  from: { x: number; z: number },
  to: { x: number; z: number },
  speed: number,
  dt: number,
): { x: number; z: number } {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1e-6) return { x: from.x, z: from.z };
  const step = Math.min(d, speed * dt);
  return { x: from.x + (dx / d) * step, z: from.z + (dz / d) * step };
}

/** Distance from a point to the segment a-b (yards, flat). */
export function segmentDistance(
  p: { x: number; z: number },
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const len2 = vx * vx + vz * vz;
  let t = len2 > 1e-9 ? ((p.x - ax) * vx + (p.z - az) * vz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + vx * t - p.x;
  const cz = az + vz * t - p.z;
  return Math.sqrt(cx * cx + cz * cz);
}

/** Ossenth's Grave Divide: how many of `living` players turn to bones (half,
 *  rounded down, but never none: a lone player is the bones half first). */
export function divideSkeletonCount(living: number): number {
  const n = kitGroupSize(living);
  if (n <= 0) return 0;
  return Math.max(1, Math.floor(n / 2));
}

/** The most bones one Grave Divide window ever holds: the larger half of a
 *  five-player group (the second window turns the first window's living). A
 *  bigger room still swaps, but never more than this many walk as bones. */
export function divideMaxBones(): number {
  return RIFT_KIT_MAX_PLAYERS - divideSkeletonCount(RIFT_KIT_MAX_PLAYERS);
}

/** Grave Shades raised for a window with `skeletons` bones (none without bones). */
export function divideShadeCount(skeletons: number, base: number, perSkeleton: number): number {
  return skeletons > 0 ? base + perSkeleton * skeletons : 0;
}

/** Mavrok: heat gained per second at this budget (the tempo slot speeds it
 *  like every other cadence). */
export function heatRate(perSec: number, budget: number): number {
  return riftKitSlots(budget).tempo ? perSec / RIFT_KIT_TUNING.tempoCadenceMult : perSec;
}

/** The damage multiplier a player's heat lends their hits on Mavrok. */
export function heatDamageMult(heat: number, max: number, bonus: number): number {
  if (!(max > 0)) return 1;
  return 1 + (Math.max(0, Math.min(max, heat)) / max) * bonus;
}

/** The discharge: heat/max x `dischargeSec` seconds of the player's own
 *  average damage per second against him (floored at `floorSec` of fight). */
export function dischargeAmount(
  heat: number,
  max: number,
  dealt: number,
  fightSec: number,
  cfg: { dischargeSec: number; dpsFloorSec: number },
): number {
  if (!(max > 0) || dealt <= 0) return 0;
  const dps = dealt / Math.max(cfg.dpsFloorSec, fightSec);
  return Math.round((Math.max(0, Math.min(max, heat)) / max) * cfg.dischargeSec * dps);
}

/** What the heat mechanic adds to a player's damage on Mavrok, as a fraction
 *  of their base output, for a player who discharges before the cap every
 *  time (holding at the cap wastes heat and burns). The discharge share does
 *  not depend on WHEN they discharge (it is linear in heat), only on the heat
 *  rate: dischargeSec x rate / max. The passive share is the mean heat bonus
 *  over a ramp from 0 to `dischargeAt` (default: the cap). */
export function heatShareEstimate(
  budget: number,
  cfg: { perSec: number; max: number; damageBonus: number; dischargeSec: number },
  dischargeAt = cfg.max,
): { discharge: number; passive: number; total: number } {
  const rate = heatRate(cfg.perSec, budget);
  const discharge = (cfg.dischargeSec * rate) / cfg.max;
  const passive = ((Math.min(dischargeAt, cfg.max) / cfg.max) * cfg.damageBonus) / 2;
  return { discharge, passive, total: discharge + passive };
}
