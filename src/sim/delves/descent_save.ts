// Save and leave: a solo descent folded into the character's journal on a rest
// floor, and unfolded again at the delve board. The floor plan and the affix plan
// are functions of the run seed, so the save holds the position and what the
// player earned; unfolding rebuilds the rest. A save is spent as it is resumed, so
// it pauses a descent and never rewinds one.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { DELVE_VOTIVES } from '../content/delves/votives';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { DelveBoonState, DelveRun, DelveVow } from '../types';
import { currentDelveFloor, delveBayWindow, planNextEndlessFloor } from './descent';
import { type SavedDescent, setSavedDescent } from './descent_journal';
import { bestTier, newVotiveRuntime, stackCounts, sumBoonSpecial } from './votive_core';

/** Most waiting offers a save carries (a rest floor deals one or two). */
export const MAX_SAVED_OFFERS = 12;

/** Whether this player could save and leave right now: alone, on a rest floor of an
 *  ordinary ranked descent. The Daily and the Weekly are raced, so they never pause. */
export function canSaveDescent(ctx: SimContext, run: DelveRun, pid: number): boolean {
  if (run.mode !== 'descent' || !run.rank || run.daily || !run.partyKey) return false;
  if (run.floorIndex === 0 || !run.boons[pid]) return false;
  if (currentDelveFloor(run)?.kind !== 'rest') return false;
  if ((ctx.partyOf(pid)?.members.length ?? 1) > 1) return false;
  return ctx.partyMembersForKey(run.partyKey).every((id) => id === pid);
}

export function foldDescent(ctx: SimContext, run: DelveRun, meta: PlayerMeta): boolean {
  const pid = meta.entityId;
  const b = run.boons[pid];
  if (!b || !run.rank || !canSaveDescent(ctx, run, pid)) return false;
  const fx = b.fx;
  const resonance: Partial<Record<DelveVow, number>> = {};
  for (const vow of b.resonance) resonance[vow] = (resonance[vow] ?? 0) + 1;
  setSavedDescent(meta, {
    delveId: run.delveId,
    rank: run.rank,
    seed: run.seed,
    levelLift: run.levelLift ?? 0,
    floorIndex: run.floorIndex,
    floorCount: run.floors.length,
    endlessStart: run.endless?.startDepth ?? null,
    affixes: run.affixes.length,
    candles: run.candles[pid] ?? 0,
    candlesSpent: run.candlesSpent[pid] ?? 0,
    eliteMarks: run.eliteMarks[pid] ?? 0,
    seconds: Math.round(ctx.time - (run.startedAt ?? ctx.time)),
    pacts: stackCounts(b.votives).map((s): [string, number] => [s.id, s.count]),
    ...(b.prismatic?.length ? { prismatic: [...b.prismatic] } : {}),
    curses: [...(b.curses ?? [])],
    omen: b.omen,
    resonance,
    banned: [...(b.banned ?? [])],
    offers: b.offers.slice(0, MAX_SAVED_OFFERS).map((o) => ({ ...o, choices: [...o.choices] })),
    rerolls: b.rerolls,
    extraBans: b.extraBans ?? 0,
    draws: b.draws,
    luckEarned: b.luckEarned ?? 0,
    smallOffers: b.smallOffers ?? 0,
    floorsCleared: fx?.floorsCleared ?? 0,
    eliteKills: fx?.eliteKills ?? 0,
    kills: fx?.kills ?? 0,
    martyrUsed: fx?.martyrUsed ?? 0,
    depth: b.depth ?? 0,
    bestBefore: b.bestBefore ?? 0,
    found: b.found ?? 0,
    ...(b.leveling ? { leveling: true } : {}),
    shrineUsed: b.shrineUsed,
    finished: run.finished.includes(pid),
    ...(b.forgedAt === run.floorIndex ? { forged: true } : {}),
    ...(run.fightSeconds ? { fightSeconds: Math.round(run.fightSeconds) } : {}),
    ...(run.splits ? { splits: Array.from(run.splits, (s) => s ?? 0) } : {}),
  });
  return true;
}

/** Put a freshly claimed run (already on the saved seed) back on the saved floor. */
export function unfoldRun(ctx: SimContext, run: DelveRun, s: SavedDescent): void {
  run.levelLift = s.levelLift;
  run.startedAt = ctx.time - s.seconds;
  run.fightSeconds = s.fightSeconds;
  run.splits = s.splits ? [...s.splits] : undefined;
  if (s.endlessStart !== null) {
    run.endless = { floor: 0, startDepth: s.endlessStart };
    run.completed = true;
    while (run.floors.length < s.floorCount) run.floors.push(planNextEndlessFloor(run));
  }
  // The planned floors can shrink under a save (a retuned schedule): stay in range.
  run.floorIndex = Math.min(s.floorIndex, run.floors.length - 1);
  if (run.endless) run.endless.floor = run.floors[run.floorIndex]?.endless ?? 0;
  run.affixes = run.affixPlan.slice(0, Math.max(run.affixes.length, s.affixes));
  run.moduleIndex = run.floorIndex % 2;
  run.modules = delveBayWindow(run.floors, run.floorIndex);
}

/** Hand the player back everything they held. joinDelveDescent attaches it after. */
export function unfoldPlayer(run: DelveRun, pid: number, s: SavedDescent): void {
  const votives = s.pacts.flatMap(([id, n]) => (DELVE_VOTIVES[id] ? Array(n).fill(id) : []));
  const resonance = (Object.entries(s.resonance) as [DelveVow, number][]).flatMap(([vow, n]) =>
    Array(n).fill(vow),
  ) as DelveVow[];
  const b: DelveBoonState = {
    runSeed: run.seed,
    runSlot: run.slot,
    delveId: run.delveId,
    votives,
    ...(s.prismatic ? { prismatic: [...s.prismatic] } : {}),
    omen: s.omen,
    curses: [...s.curses],
    offers: s.offers.map((o) => ({ ...o, tier: bestTier(o.choices), choices: [...o.choices] })),
    rerolls: s.rerolls,
    extraBans: s.extraBans,
    banned: [...s.banned],
    draws: s.draws,
    luckEarned: s.luckEarned,
    smallOffers: s.smallOffers,
    resonance,
    shrine: null,
    shrineUsed: s.shrineUsed,
    ...(s.forged ? { forgedAt: run.floorIndex } : {}),
    special: {},
    depth: s.depth,
    bestBefore: s.bestBefore,
    found: s.found,
    ...(s.leveling ? { leveling: true } : {}),
    fx: {
      ...newVotiveRuntime(),
      floorsCleared: s.floorsCleared,
      eliteKills: s.eliteKills,
      kills: s.kills,
      martyrUsed: s.martyrUsed,
      candles: s.candles,
      candlesSpent: s.candlesSpent,
    },
    rev: 1,
    cache: null,
  };
  b.special = sumBoonSpecial(b);
  run.boons[pid] = b;
  run.memberOrder.push(pid);
  run.candles[pid] = s.candles;
  run.candlesSpent[pid] = s.candlesSpent;
  run.eliteMarks[pid] = s.eliteMarks;
  // The rest floor already paid its Candle, heal and Pact before the save.
  run.restPaid = [`${run.floorIndex}:${pid}`];
  if (s.finished) {
    run.finished.push(pid);
    run.settled.push(pid);
  }
}
