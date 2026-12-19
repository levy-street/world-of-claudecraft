// ---------------------------------------------------------------------------
// The roguelike descent: floor schedule and depth tuning (data-as-code).
// docs/prd/delves-roguelike.md is the design; src/sim/delves/floor_plan.ts and
// src/sim/delves/descent.ts are the code that reads these tables.
// ---------------------------------------------------------------------------

import type { DelveFloorKind } from '../../types';

/**
 * Floors per starting tier. Both delves share the shape: two warm-up fights, an
 * elite a third of the way down (the run's first real test, and the depth at
 * which a second affix wakes), a shrine as a breather before the last push, and
 * the delve's authored finale boss. Heroic adds one more fight on each side of
 * the shrine.
 */
export const DESCENT_FLOOR_SCHEDULE: Record<string, DelveFloorKind[]> = {
  normal: ['combat', 'combat', 'elite', 'shrine', 'combat', 'finale'],
  heroic: ['combat', 'combat', 'elite', 'combat', 'shrine', 'combat', 'finale'],
};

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
