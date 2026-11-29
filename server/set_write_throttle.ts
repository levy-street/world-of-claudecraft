// Per-session budget for saved-set writes and applies (saveSet, the legacy
// saveLoadout, renameLoadout, and switchLoadout).
//
// Every accepted write rebuilds and resends the player's whole set list in the
// heavy self snapshot: up to MAX_LOADOUTS records, each with its bounded bar
// layout. The shared command lane (msg_lanes.ts, 30 a second) is far above what a
// person ever does with sets and well within what a script could use to force that
// resend every frame, so writes get their own small token bucket: a burst no one
// clicking reaches, then a couple a second. A drained bucket drops the frame
// silently, like the message lanes. Applying a set shares the bucket: it changes
// the active set, which resends the same list, and it runs the gear swap.
//
// Wall clock on purpose: this is server transport policy, never sim state, so it
// does not belong in the deterministic sim (src/sim/CLAUDE.md).

export const SET_WRITE_BURST = 6;
export const SET_WRITE_REFILL_PER_SECOND = 2;

interface Budget {
  tokens: number;
  atSec: number;
}

/** Spend one set write for `session` at `nowSec`; false means drop the frame. */
export class SetWriteThrottle {
  private readonly budgets = new WeakMap<object, Budget>();

  allow(session: object, nowSec: number): boolean {
    const budget = this.budgets.get(session) ?? { tokens: SET_WRITE_BURST, atSec: nowSec };
    const elapsed = Math.max(0, nowSec - budget.atSec);
    budget.tokens = Math.min(
      SET_WRITE_BURST,
      budget.tokens + elapsed * SET_WRITE_REFILL_PER_SECOND,
    );
    budget.atSec = nowSec;
    this.budgets.set(session, budget);
    if (budget.tokens < 1) return false;
    budget.tokens -= 1;
    return true;
  }
}
