// The end of a descent for one player: one event with the whole run in it, which
// the HUD turns into the end-of-run screen. Emitted once per player per run,
// whichever way they leave (a wipe, an abandon, the stairs, an idle slot freed).
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import type { SimContext } from '../sim_context';
import type { DelveRun, DescentOutcome } from '../types';
import { isDescentRun } from './descent_mob';
import { settlePace } from './descent_pace';
import { settleNemesis } from './nemesis';
import { stackCounts } from './votive_core';

/** How a descent that was not wiped ended: its finale fell, or it was left early. */
export function descentLeaveOutcome(run: DelveRun): DescentOutcome {
  return run.completed ? 'cleared' : 'left';
}

export function reportDescentEnd(
  ctx: SimContext,
  run: DelveRun,
  pid: number,
  outcome: DescentOutcome,
): void {
  const b = run.boons[pid];
  const meta = ctx.players.get(pid);
  if (!b || !isDescentRun(run) || b.reported || !meta) return;
  b.reported = true;
  const depth = b.depth ?? 0;
  const best = b.bestBefore ?? 0;
  settlePace(run, meta, depth);
  const nemesis = outcome === 'fallen' ? settleNemesis(ctx, run, pid) : null;
  ctx.emit({
    type: 'descentEnded',
    pid,
    delveId: run.delveId,
    tierId: run.tierId,
    rank: run.rank ?? null,
    entry: run.twist ? 'weekly' : run.daily ? 'daily' : 'descent',
    outcome,
    depth,
    best,
    // A Weekly plays by its own rules, so it never moves the all-time best.
    newBest: depth > best && !run.twist,
    seconds: Math.max(0, Math.round(ctx.time - (run.startedAt ?? ctx.time))),
    kills: b.fx?.kills ?? 0,
    pacts: stackCounts(b.votives).map((s): [string, number] => [s.id, s.count]),
    curses: [...(b.curses ?? [])],
    found: b.found ?? 0,
    ...(nemesis ? { nemesis } : {}),
  });
}
