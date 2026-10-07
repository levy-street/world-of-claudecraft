// ClientWorld's lockpick mirror, MOVED out of src/net/online.ts under the
// monolith ratchet (body verbatim; `this.lockpickState` became the `current`
// argument and the return value). lockpickState rides no snapshot field: the
// authoritative lockpick* events rebuild it. The events still flow to the HUD
// (drainEvents) for transient feedback (juice and sounds).

import type { SimEvent } from '../sim/types';
import type { LockpickView } from '../world_api';

/** The lockpick view after one event (a step mutates the live view in place,
 * exactly as the inline mirror did). */
export function nextLockpickState(current: LockpickView | null, ev: SimEvent): LockpickView | null {
  if (ev.type === 'lockpickSession') {
    return {
      sessionId: ev.sessionId,
      objectId: ev.objectId,
      w: ev.w,
      h: ev.h,
      col: ev.col,
      row: ev.row,
      page: ev.page,
      pageCount: ev.pageCount,
      tries: ev.tries,
      triesTotal: ev.triesTotal,
      lootTier: ev.lootTier,
      allowed: ev.allowed,
      visible: ev.visible,
      stepTimeoutMs: ev.stepTimeoutMs,
    };
  }
  if (ev.type === 'lockpickStep') {
    const s = current;
    if (s && s.sessionId === ev.sessionId) {
      s.col = ev.col;
      s.row = ev.row;
      s.page = ev.page;
      s.pageCount = ev.pageCount;
      s.tries = ev.tries;
      s.triesTotal = ev.triesTotal;
      s.visible = ev.visible;
    }
    return current;
  }
  if (ev.type === 'lockpickEnd') {
    return current?.sessionId === ev.sessionId ? null : current;
  }
  return current;
}
