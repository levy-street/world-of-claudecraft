// Endless: past a descent's last floor (a delve Descent or a Rift Descent, Daily
// runs included), the party may say yes and keep going. Floors keep coming, each
// harder than the last, and every fifth one adds a stack of Abyssal Pressure.
//
// Scaling, endless floor n (n = 1 is the first floor past the finale):
//   enemy health x 1.06^n, enemy damage x 1.04^n (compounding),
//   +1 enemy level every 3 endless floors.
// Abyssal Pressure: one stack every 5 endless floors. Each stack: +10% enemy
// damage, and Votive healing and leech cut by 10% (capped at 50%).
//
// The Endless board is all-time, one row per character per board (a delve and
// tier, or a rift rank), ranked only by the last floor completed: the descent's
// own floors plus every endless floor cleared. No clock.
//
// Host-agnostic: no DOM; the server keeps the board (server/descent_daily_board.ts).

import type { DescentEndlessBoardPage, DescentEndlessEntry } from '../world_api/dungeons';
import { DESCENT_RANK_TUNING, DESCENT_RANKS } from './content/delves/escalation';
import { DELVES } from './data';
import { votiveRuntime } from './delves/votive_core';
import { DESCENT_DAILY_RIFT_TIERS } from './descent_daily';
import { ENDLESS_SEED_FLAG } from './rift/vault_seed';
import type { PlayerMeta } from './sim';
import type { SimContext } from './sim_context';
import type { DelveBoonState, DescentRank, Entity, RiftTier } from './types';

export const ENDLESS_TUNING = {
  healthPerFloor: 0.06,
  damagePerFloor: 0.04,
  levelEvery: 3,
  pressureEvery: 5,
  pressureDamagePerStack: 0.1,
  pressureHealCutPerStack: 0.1,
  pressureHealCutMax: 0.5,
  /** Extra copper per Endless floor, on monster drops and the floor's banked copper. */
  copperPerFloor: 0.1,
} as const;

/** Every copper a descent pays (delve or rift, Daily included; never a Standard
 *  run) is this many times what the same kill, floor or clear pays elsewhere.
 *  A delve's Normal tier pays half of Heroic; rifts (tiers C to S) pay the full rate. */
export const DESCENT_COPPER_MULT = 15;
export const DESCENT_COPPER_MULT_BY_TIER: Readonly<Record<string, number>> = { normal: 7.5 };

/** The descent copper multiplier for a delve tier id (a rift passes none). */
export function descentTierCopperMult(tierId?: string, rank?: DescentRank | null): number {
  if (rank) return DESCENT_RANK_TUNING[rank].copperMult;
  return (tierId && DESCENT_COPPER_MULT_BY_TIER[tierId]) || DESCENT_COPPER_MULT;
}

/** The copper multiplier an Endless floor pays (1 off Endless). */
export function endlessCopperMult(endlessFloor: number | null | undefined): number {
  return 1 + ENDLESS_TUNING.copperPerFloor * Math.max(0, endlessFloor ?? 0);
}

/** A descent floor's whole copper multiplier: the tier's, then Endless depth. */
export function descentCopperMult(
  endlessFloor: number | null | undefined,
  tierId?: string,
  rank?: DescentRank | null,
): number {
  return descentTierCopperMult(tierId, rank) * endlessCopperMult(endlessFloor);
}

export function endlessLevelBonus(endlessFloor: number): number {
  return Math.floor(Math.max(0, endlessFloor) / ENDLESS_TUNING.levelEvery);
}

export function abyssalPressureStacks(endlessFloor: number): number {
  return Math.floor(Math.max(0, endlessFloor) / ENDLESS_TUNING.pressureEvery);
}

/** The share of Votive healing and leech Abyssal Pressure takes away. */
export function abyssalPressureHealCut(endlessFloor: number): number {
  return Math.min(
    ENDLESS_TUNING.pressureHealCutMax,
    abyssalPressureStacks(endlessFloor) * ENDLESS_TUNING.pressureHealCutPerStack,
  );
}

/** Stamp an endless floor's scaling on a freshly created mob (draws no rng). */
export function applyEndlessScaling(mob: Entity, endlessFloor: number): void {
  if (endlessFloor <= 0) return;
  const hp = (1 + ENDLESS_TUNING.healthPerFloor) ** endlessFloor;
  const dmg =
    (1 + ENDLESS_TUNING.damagePerFloor) ** endlessFloor *
    (1 + abyssalPressureStacks(endlessFloor) * ENDLESS_TUNING.pressureDamagePerStack);
  mob.maxHp = Math.max(1, Math.round(mob.maxHp * hp));
  mob.hp = mob.maxHp;
  if (mob.weapon) {
    mob.weapon = {
      ...mob.weapon,
      min: Math.max(1, Math.round(mob.weapon.min * dmg)),
      max: Math.max(1, Math.round(mob.weapon.max * dmg)),
    };
  }
  mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * dmg;
}

/** Point every member's Votive state at the current floor's Pressure cut. */
export function setAbyssalPressure(
  boons: Record<number, DelveBoonState>,
  endlessFloor: number,
): void {
  const cut = abyssalPressureHealCut(endlessFloor);
  const stacks = abyssalPressureStacks(endlessFloor);
  for (const b of Object.values(boons)) {
    b.pressureCut = cut;
    // Abyss Eater, Pressure Seal and the Endless-only cards read these.
    const fx = votiveRuntime(b);
    fx.pressure = stacks;
    fx.endlessFloor = endlessFloor;
  }
}

/** A Votive heal or leech after Abyssal Pressure. */
export function pressuredHeal(b: DelveBoonState | null | undefined, pct: number): number {
  return pct * (1 - (b?.pressureCut ?? 0));
}

/** The seed of an endless rift lap: the run's seed mixed with the lap, in the
 *  Endless namespace (rift/vault_seed.ts ENDLESS_SEED_FLAG), never the bare flag.
 *  A Daily stays shared. */
export function endlessLapSeed(baseSeed: number, lap: number): number {
  let h = (baseSeed ^ 0x3e9d1e55) >>> 0;
  h = Math.imul(h ^ (lap + 1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return ((h & 0x3fffffff || 1) | ENDLESS_SEED_FLAG) >>> 0;
}

export function endlessDelveBoardId(delveId: string, tierId: string): string {
  return `endless_delve:${delveId}:${tierId}`;
}

export function endlessRiftBoardId(tier: RiftTier): string {
  return `endless_rift:${tier}`;
}

/** A board id from the wire, checked against the content it names. */
export function parseEndlessBoard(id: string): string | null {
  if (typeof id !== 'string' || id.length > 96) return null;
  const parts = id.split(':');
  if (parts[0] === 'endless_delve' && parts.length === 3) {
    const delve = DELVES[parts[1]];
    if (!delve) return null;
    const known =
      delve.tiers.some((t) => t.id === parts[2]) || DESCENT_RANKS.includes(parts[2] as DescentRank);
    return known ? id : null;
  }
  if (parts[0] === 'endless_rift' && parts.length === 2) {
    return DESCENT_DAILY_RIFT_TIERS.some((t) => t === parts[1]) ? id : null;
  }
  return null;
}

/** An endless floor fell: the player's last floor completed goes to the board.
 *  The server keeps the deepest; the meta keeps it for the offline world. */
export function recordDescentEndless(
  ctx: Pick<SimContext, 'emit'>,
  meta: PlayerMeta,
  boardId: string,
  depth: number,
): void {
  const d = Math.max(0, Math.floor(depth));
  const bests = meta.descentEndlessBests ?? {};
  if ((bests[boardId] ?? 0) < d) bests[boardId] = d;
  meta.descentEndlessBests = bests;
  ctx.emit({ type: 'descentEndlessScore', pid: meta.entityId, board: boardId, depth: d });
}

/** The offline world's Endless board: only this character's own best. */
export function descentEndlessPersonalPage(
  meta: Pick<PlayerMeta, 'name' | 'descentEndlessBests'>,
  board: string,
): DescentEndlessBoardPage {
  const depth = meta.descentEndlessBests?.[board] ?? 0;
  const self: DescentEndlessEntry | null = depth > 0 ? { rank: 1, name: meta.name, depth } : null;
  return { board, leaders: self ? [self] : [], total: self ? 1 : 0, self, personal: true };
}
