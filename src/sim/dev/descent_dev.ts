// [dev] /dev endless <floor>: relabel the Endless floor the player stands on as
// that overall floor, so clearing it records that depth on the Endless board and
// pays its depth deeds (the floor 100 Riftbound deed). The mobs already on the
// floor keep their strength; the floors planned after it shift to follow the new
// number. Needs an Endless floor first.

import { DELVE_DEEPEST_MAX } from '../delves/runs';
import { stampDescentBest } from '../descent_tier';
import { setAbyssalPressure } from '../endless_descent';
import type { SimContext } from '../sim_context';

const USAGE = '[dev] Usage: /dev endless <floor>, while on an Endless descent floor.';

export function handleDescentDevChat(ctx: SimContext, raw: string, pid: number): boolean {
  if (handleDescentBestDev(ctx, raw, pid)) return true;
  const m = /^\/(?:dev\s+endless|devendless)(?:\s+(\d+))?\s*$/i.exec(raw);
  if (!m) return false;
  const run = ctx.delveRunForPlayer(pid);
  const floor = run?.floors[run.floorIndex];
  if (!run?.endless || !floor?.endless || !m[1]) {
    ctx.emit({ type: 'log', text: USAGE, pid });
    return true;
  }
  const n = Math.max(1, Number(m[1]) - run.endless.startDepth);
  // Shift this floor and the ones already planned (and staged) after it, so the
  // planner carries on from the new number and the passage still has somewhere to go.
  const shift = n - floor.endless;
  for (let i = run.floorIndex; i < run.floors.length; i++) {
    const planned = run.floors[i];
    if (planned?.endless) planned.endless += shift;
  }
  run.endless.floor = n;
  setAbyssalPressure(run.boons, n);
  ctx.emit({
    type: 'log',
    text: `[dev] This Endless floor now counts as floor ${run.endless.startDepth + n}. Clear it to record it.`,
    pid,
  });
  return true;
}

// [dev] /dev descentbest <floor>: set your deepest descent floor ever (the
// Descent Sigil's number and rung). 0 clears it. It can lower the record too.
function handleDescentBestDev(ctx: SimContext, raw: string, pid: number): boolean {
  const m = /^\/(?:dev\s+descentbest|devdescentbest)(?:\s+(\d+))?\s*$/i.exec(raw);
  if (!m) return false;
  const meta = ctx.players.get(pid);
  if (!meta || m[1] === undefined) {
    ctx.emit({ type: 'log', text: '[dev] Usage: /dev descentbest <floor> (0 clears it).', pid });
    return true;
  }
  meta.delveDeepest = Math.min(DELVE_DEEPEST_MAX, Number(m[1]));
  stampDescentBest(ctx.entities.get(pid), meta.delveDeepest);
  ctx.emit({ type: 'log', text: `[dev] Deepest descent floor set to ${meta.delveDeepest}.`, pid });
  return true;
}
