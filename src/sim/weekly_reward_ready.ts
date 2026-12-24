// Whether a durable character save holds a Weekly Vault reward its player could collect now.
// Pure and host-agnostic (the raid_lockout_state.ts idiom), so the server's character list can
// flag a roster row without booting a Sim. The save is settled by the same function the live
// world runs on login, so a week that ended while the character was offline already counts.
import type { CharacterState } from './character_state';
import { ALL_CLASSES, type PlayerClass } from './types';
import { weeklyRewardAvailability } from './weekly_reward_availability';
import {
  sanitizeWeeklyRewards,
  settleWeeklyRewards,
  type WeeklyRewardState,
} from './weekly_rewards';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Skip the loot catalogs for the common save: nothing banked and the week still running. */
function mayHoldReward(raw: Partial<WeeklyRewardState>, nowMs: number): boolean {
  if (!Array.isArray(raw.vaults) || raw.vaults.length > 0 || raw.legacyPending) return true;
  return typeof raw.resetAtMs === 'number' && raw.resetAtMs > 0 && raw.resetAtMs <= nowMs;
}

/** True when the oldest completed week offers at least one vault to open or item to take.
 *  Only that week counts, because the keeper serves the backlog strictly in order. */
export function weeklyVaultReady(
  saved: Pick<CharacterState, 'weeklyRewards' | 'deedStats'> | null | undefined,
  cls: PlayerClass,
  level: number,
  nowMs: number,
): boolean {
  const raw = saved?.weeklyRewards;
  if (!raw || typeof raw !== 'object' || !mayHoldReward(raw, nowMs)) return false;
  // The class column is free text: a retired class must not fail its account's whole list.
  if (!ALL_CLASSES.includes(cls)) return false;
  // A fresh copy: the caller's save is never touched.
  const state = sanitizeWeeklyRewards(raw, false, cls);
  if (!state) return false;
  // The next boundary only labels the new week, which this answer never reads.
  settleWeeklyRewards(
    state,
    cls,
    saved?.deedStats?.dungeonClears ?? {},
    nowMs,
    (now) => now + WEEK_MS,
  );
  const batch = state.vaults[0];
  if (!batch || batch.resetAtMs > nowMs) return false;
  const eligible = { ...batch, bossUnlocks: batch.bossUnlocks ?? state.bossUnlocks };
  // A fixed item survives an interrupted opening. The loot focus is ignored on purpose: a slot
  // it empties is still collectable, because the player can change the focus at the keeper.
  return batch.choices.some(
    (choice) =>
      !!choice.itemId || weeklyRewardAvailability(eligible, choice, cls, level).tables.length > 0,
  );
}
