// Racing your best run: how long each fight took, summed floor by floor, against the
// deepest descent the character has made in the same delve at the same rank. Only the
// fights are timed (stepping in to the last enemy falling), so choosing a Pact or resting
// costs nothing. Kept in the descent journal; a Daily or a Weekly has boards of its own.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { DelveRun } from '../types';
import { bestPace, setBestPace } from './descent_journal';

/** The journal key of a run's best, or null for a run that is not timed. */
export function paceKey(run: DelveRun): string | null {
  if (run.mode !== 'descent' || !run.rank || run.daily || run.twist) return null;
  return `${run.delveId}:${run.rank}`;
}

/** The party stepped onto a floor: the clock starts if it is a fight. */
export function startFloorClock(ctx: SimContext, run: DelveRun): void {
  const kind = run.floors[run.floorIndex]?.kind;
  run.floorClockAt = kind && kind !== 'rest' && kind !== 'shrine' ? ctx.time : undefined;
}

/** The floor fell: add its fight to the run's total, filed under its depth. */
export function stopFloorClock(ctx: SimContext, run: DelveRun, depth: number): void {
  if (run.floorClockAt === undefined || depth < 1) return;
  run.fightSeconds = (run.fightSeconds ?? 0) + Math.max(0, ctx.time - run.floorClockAt);
  run.floorClockAt = undefined;
  run.splits ??= [];
  // At least 1: a 0 in a run to beat means nobody timed that floor.
  run.splits[depth - 1] = Math.max(1, Math.round(run.fightSeconds));
}

export interface PaceReading {
  /** Seconds behind the best run at this depth (negative: ahead of it). */
  pace?: number;
  /** The first floor deeper than the best run went. */
  pastBest?: true;
}

/** This depth against the player's best run; empty without one to race. */
export function readPace(run: DelveRun, meta: PlayerMeta, depth: number): PaceReading {
  const key = paceKey(run);
  const best = key ? bestPace(meta, key) : null;
  if (!best || best.length === 0) return {};
  if (depth === best.length + 1) return { pastBest: true };
  const [now, then] = [run.splits?.[depth - 1], best[depth - 1]];
  return now && then ? { pace: now - then } : {};
}

/** The run is over for this player: the deeper run is the one to beat, or the faster of
 *  two that went as deep. */
export function settlePace(run: DelveRun, meta: PlayerMeta, depth: number): void {
  const key = paceKey(run);
  const mine = (run.splits ?? []).slice(0, depth);
  if (!key || mine.length === 0) return;
  const best = bestPace(meta, key) ?? [];
  const last = mine.length - 1;
  if (mine.length < best.length) return;
  if (mine.length === best.length && (mine[last] ?? 0) >= (best[last] ?? 0)) return;
  // A floor nobody timed (the finale opens no passage) is 0: no reading there.
  setBestPace(
    meta,
    key,
    Array.from(mine, (s) => s ?? 0),
  );
}
