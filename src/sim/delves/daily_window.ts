// The delve daily Marks window, MOVED out of runs.ts so the descent module
// (descent.ts) and the run lifecycle share it without importing each other.
// runs.ts re-exports all three names, so every existing import path resolves
// unchanged. Bodies are byte-identical to their runs.ts originals.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';

// The daily full-payout window: this many clears per reset day (one tally
// shared across delves and tiers) pay full base Marks AND may carry chest/rite
// bonus Marks. Both comparators below read this ONE constant so the base and
// bonus windows cannot desync under a retune.
export const DELVE_DAILY_FULL_CLEARS = 3;

export function refreshDelveDaily(ctx: SimContext, meta: PlayerMeta): void {
  // `resetDay` is supplied by the host (never read from the wall clock here, so
  // the sim stays deterministic), and is the realm's own daily boundary rather
  // than a UTC calendar date, so the delve daily rolls over with every other
  // daily. When unknown (''), the window does not roll over, same-seed replays
  // stay reproducible.
  const today = ctx.resetDay;
  if (today && meta.delveDaily.date !== today) {
    meta.delveDaily = { date: today, firstClearXp: new Set(), markClears: 0 };
  }
}

// Chest/rite bonus Marks ride the SAME daily window as the base payout: a
// clear whose base Marks were paid inside the full-payout window may carry its
// loot-tier bonus Marks; every later clear pays base Marks only. Without this,
// the uncapped premium bonuses (+2 lockpick / +4 rite) let an all-day grinder
// outrun the shop pricing the window exists to protect. Both callers
// (grantLockpickBonus, grantRiteBonus) iterate the member list
// grantDelveRewards just credited, so `markClears` was incremented for the
// clear the bonus rides: that clear was in-window exactly when the incremented
// tally is still `<=` the window (the payout reads pre-increment, hence its
// `<`). Bonus COPPER is deliberately not windowed (copper is not the paced
// currency), and neither is the loot tier itself. Draws no rng.
export function delveBonusMarksFor(
  meta: Pick<PlayerMeta, 'delveDaily'>,
  bonusMarks: number,
): number {
  return meta.delveDaily.markClears <= DELVE_DAILY_FULL_CLEARS ? bonusMarks : 0;
}
