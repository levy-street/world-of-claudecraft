// ---------------------------------------------------------------------------
// The roguelike descent: floor schedule and depth tuning (data-as-code).
// docs/prd/delves-roguelike.md is the design; src/sim/delves/floor_plan.ts and
// src/sim/delves/descent.ts are the code that reads these tables.
// ---------------------------------------------------------------------------

import type { DelveFloorKind, DescentRank } from '../../types';
import type { DescentUnlockId } from './votive_cards';

/** Endless milestones, by board depth (the descent's own floors count). Each one
 *  is a deed (Renown, and a title or the Riftbound border); the first four also add
 *  a perk on every later descent and two Endless-only Pacts that join the pool. */
export const ENDLESS_MILESTONES: readonly {
  depth: number;
  deedId: string;
  unlock?: DescentUnlockId;
}[] = [
  { depth: 25, deedId: 'dlv_endless_25', unlock: 'deep_25' },
  { depth: 50, deedId: 'dlv_endless_50', unlock: 'deep_50' },
  { depth: 75, deedId: 'dlv_endless_75', unlock: 'deep_75' },
  { depth: 100, deedId: 'dlv_endless_hundred', unlock: 'deep_100' },
  { depth: 250, deedId: 'dlv_endless_250' },
];

/** The ranks a descent can be opened at, easiest first. */
export const DESCENT_RANKS: readonly DescentRank[] = ['D', 'C', 'B', 'A', 'S'];

/** How much of a rift boss's kit (its rankMechanics) runs on a descent boss floor, by rank. */
export const DESCENT_RIFT_BOSS_BUDGET: Readonly<Record<DescentRank, number>> = {
  D: 1,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
};

/**
 * What a descent rank changes. tierId is the delve tier it runs on (A and S are
 * Heroic: its floor schedule, level 9 gate, clear rewards and deeds); the
 * tier's own enemy level bonus is dropped, the rank's statPct replaces it.
 *
 *   statPct       enemy health, weapon and mechanic damage (-0.15 = 15% weaker)
 *   startAffixes  affixes awake from the first floor (one more wakes per elite floor)
 *   copperMult    descent copper multiplier (C = the old Normal 7.5, A = the old Heroic 15)
 */
export const DESCENT_RANK_TUNING: Readonly<
  Record<
    DescentRank,
    { tierId: 'normal' | 'heroic'; statPct: number; startAffixes: number; copperMult: number }
  >
> = {
  D: { tierId: 'normal', statPct: -0.15, startAffixes: 0, copperMult: 6 },
  C: { tierId: 'normal', statPct: 0, startAffixes: 0, copperMult: 7.5 },
  B: { tierId: 'normal', statPct: 0.1, startAffixes: 1, copperMult: 11 },
  A: { tierId: 'heroic', statPct: 0.25, startAffixes: 1, copperMult: 15 },
  S: { tierId: 'heroic', statPct: 0.4, startAffixes: 2, copperMult: 18 },
};

/** A rank rides the board's tierId over the wire as "rank_S" (no new command field). */
export function descentRankTierToken(rank: DescentRank): string {
  return `rank_${rank}`;
}

/** The rank a "rank_X" tier token names, or null for a plain tier id. */
export function parseDescentRankToken(tierId: string): DescentRank | null {
  if (!tierId.startsWith('rank_')) return null;
  const rank = tierId.slice(5);
  return DESCENT_RANKS.find((r) => r === rank) ?? null;
}

/**
 * Floors per starting tier. Both delves share the shape: two warm-up fights, an
 * elite a third of the way down (the run's first real test, and the depth at
 * which a second affix wakes), a shrine as a breather before the last push, and
 * the delve's authored finale boss. Heroic adds one more fight on each side of
 * the shrine.
 */
export const DESCENT_FLOOR_SCHEDULE: Record<string, DelveFloorKind[]> = {
  // One cycle of DESCENT_FLOOR_CYCLE, its boss slot the delve's finale; Heroic runs two.
  normal: ['rest', 'combat', 'elite', 'combat', 'finale'],
  heroic: [
    'rest',
    'combat',
    'elite',
    'combat',
    'boss',
    'rest',
    'combat',
    'elite',
    'combat',
    'finale',
  ],
};

/** The floor cycle a descent repeats, Endless included: a rest floor (a Pact, a
 *  Candle, a full heal), a fight, the elite floor, a fight, then a boss (a random
 *  rift boss; the delve's own boss on the finale slot). */
export const DESCENT_FLOOR_CYCLE: readonly DelveFloorKind[] = [
  'rest',
  'combat',
  'elite',
  'combat',
  'boss',
];

/**
 * Depth tuning. Enemy LEVEL is the primary lever because the classic hit, crit
 * and dodge tables are level based; the small per-floor health and damage step
 * keeps every floor a little harder than the last without breaking those
 * tables. Votives are sized to outpace this curve slightly, so a run that
 * picks well feels stronger by the finale rather than merely keeping up.
 */
/** Candles each player starts a Standard delve with: one, which is the classic
 * two-death rule (the first death respawns, the second ends the run). */
export const STANDARD_DELVE_CANDLES = 1;

export const DESCENT_TUNING = {
  /** +1 enemy level every this many floors of depth (floor index / levelEvery). */
  levelEvery: 4,
  /** Extra enemy health and weapon damage per floor below the first. */
  scalePerFloor: 0.03,
  /** A cleared fight floor pays this share of the player's current level bar. */
  floorXpPct: 0.1,
  /** Each kill inside a descent pays this share of the level bar (elites and bosses: the second). */
  killXpPct: 0.03,
  eliteKillXpPct: 0.15,
  /** Banked copper per cleared floor, as a share of the tier's copper band. */
  floorCopperPct: 0.5,
  /** Candles each player starts a descent with, and the most they can hold. */
  startingCandles: 1,
  maxCandles: 2,
  /** Health and mana a Candle respawn returns with (Last Light makes it full). */
  respawnPct: 0.5,
  /** Marks an elite floor banks per player, by tier (the Litany doubles it). */
  eliteMarks: { normal: 1, heroic: 2 } as Record<string, number>,
  /** Affixes that wake once the elite floor falls. */
  affixesAfterElite: 1,
  /** Every this many floors of depth is a boss floor: the delve's own boss,
   * scaled like the rest of the floor, whose Votive offer holds 2 S cards. */
  bossEvery: 5,
  /** After every this many floors of depth comes a rest floor (not counted as
   * depth): the Wayside Shrine and a Candle for everyone. */
  restEvery: 10,
  /** The NPC row the rest floor merchant borrows (rest_merchant.ts), and his distance
   * from the Pact Forge. */
  restVendorId: 'npc_rift_watch_quartermaster',
  restVendorYards: 2,
  /** Rekindles (offer rerolls) per run once the Kindling rung is unlocked. */
  rerollsWhenUnlocked: 1,
  /** Votives a player may ban per run: a ban takes the card out of every later
   * draw that run and puts a fresh card in its place on the offer. */
  bansPerRun: 10,
  /** Omens the shrine offers beside Rest, once the First Light rung is unlocked. */
  shrineOmenChoices: 2,
  /** Votive offers a player who joins mid-run receives at once (catch-up). */
  maxCatchUpOffers: 2,
};
