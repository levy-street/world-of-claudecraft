// The Master Baiter Invitational's host clock: which heat the calendar says runs
// at `nowMs`, in the shape the sim stores (src/sim/fishing_tournament/state.ts
// HostHeat). The realm-calendar feed (sim_calendar_feed.ts) asks every tick, so
// the answer is memoized until the next heat edge: a steady tick is one compare.

import {
  nextTournamentHeat,
  type TournamentHeat,
  tournamentHeatAt,
} from '../src/sim/fishing_tournament/schedule';
import type { HostHeat } from '../src/sim/fishing_tournament/state';

let memo: { heat: TournamentHeat | null; validFrom: number; validUntil: number } | null = null;

/** The heat running at `nowMs`, or null. Pure apart from the memo. */
export function hostTournamentHeatAt(nowMs: number): HostHeat | null {
  if (!memo || nowMs < memo.validFrom || nowMs >= memo.validUntil) {
    const heat = tournamentHeatAt(nowMs);
    memo = {
      heat,
      validFrom: heat ? heat.startMs : nowMs,
      validUntil: heat ? heat.endMs : nextTournamentHeat(nowMs).startMs,
    };
  }
  const heat = memo.heat;
  if (!heat) return null;
  return {
    heatId: heat.heatId,
    weekendId: heat.weekendId,
    index: heat.index,
    endsInSec: Math.max(1, Math.ceil((heat.endMs - nowMs) / 1000)),
  };
}

/** Test seam: forget the memo. */
export function resetTournamentCalendarMemoForTests(): void {
  memo = null;
}
