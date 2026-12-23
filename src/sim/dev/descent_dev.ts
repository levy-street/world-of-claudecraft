// [dev] /dev endless <floor>: relabel the Endless floor the player stands on as
// that overall floor, so clearing it records that depth on the Endless board and
// pays its depth deeds (the floor 100 Riftbound deed). The mobs already on the
// floor keep their strength; the floors planned after it shift to follow the new
// number. Needs an Endless floor first.

import { DELVE_VOTIVES } from '../content/delves/votives';
import { grantPact, queueVotiveOffer } from '../delves/descent';
import { recordNemesis } from '../delves/descent_journal';
import { canBeNemesis } from '../delves/nemesis';
import { DELVE_DEEPEST_MAX } from '../delves/runs';
import { stampDescentBest } from '../descent_tier';
import { setAbyssalPressure } from '../endless_descent';
import type { SimContext } from '../sim_context';

const USAGE = '[dev] Usage: /dev endless <floor>, while on an Endless descent floor.';

export function handleDescentDevChat(ctx: SimContext, raw: string, pid: number): boolean {
  if (handleDescentBestDev(ctx, raw, pid)) return true;
  if (handleDescentPeaksDev(ctx, raw, pid)) return true;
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

// [dev] /dev pact <id> [copies]: take a Pact at once, as if picked (three copies of one
// with an evolution evolve it; the vot_ prefix is optional).
// [dev] /dev prismatic: every card of the offer on screen is Prismatic (deals one if none).
// [dev] /dev runaway: a Runaway breaks cover on this floor now.
// [dev] /dev nemesis <mob id>: that enemy is your Nemesis (again: one more kill for it).
function handleDescentPeaksDev(ctx: SimContext, raw: string, pid: number): boolean {
  const say = (text: string): void => ctx.emit({ type: 'log', text: `[dev] ${text}`, pid });
  const run = ctx.delveRunForPlayer(pid);
  if (/^\/dev\s+prismatic\s*$/i.test(raw)) {
    const b = run?.boons[pid];
    if (!run || !b) {
      say('Usage: /dev prismatic, while in a descent.');
      return true;
    }
    if (b.offers.length === 0) queueVotiveOffer(ctx, run, pid, run.floorIndex);
    const offer = b.offers[0];
    // A new serial turns the cards face down again.
    b.draws += 1;
    if (offer) b.offers[0] = { ...offer, prismatic: [...offer.choices], serial: b.draws };
    return true;
  }
  if (/^\/dev\s+runaway\s*$/i.test(raw)) {
    if (run?.mode !== 'descent') {
      say('Usage: /dev runaway, while in a descent.');
      return true;
    }
    run.runawaySpent = undefined;
    run.runawayForced = true;
    return true;
  }
  const foe = /^\/dev\s+nemesis(?:\s+(\w+))?\s*$/i.exec(raw);
  if (foe) {
    const meta = ctx.players.get(pid);
    const mobId = (foe[1] ?? '').toLowerCase();
    if (!meta || !canBeNemesis(mobId)) {
      say('Usage: /dev nemesis <mob id>. Example: /dev nemesis reliquary_ossuary_castellan');
      return true;
    }
    recordNemesis(meta, mobId);
    if (run) run.nemesisMet = undefined;
    say('It waits on the next floor it can stand on.');
    return true;
  }
  const m = /^\/dev\s+pact(?:\s+(\w+))?(?:\s+(\d+))?\s*$/i.exec(raw);
  if (!m) return false;
  const asked = (m[1] ?? '').toLowerCase();
  const id = asked.startsWith('vot_') ? asked : `vot_${asked}`;
  if (!run?.boons[pid] || !DELVE_VOTIVES[id]) {
    say('Usage: /dev pact <id> [copies], while in a descent. Example: /dev pact wickstorm 3');
    return true;
  }
  const copies = Math.max(1, Math.min(20, Number(m[2] ?? 1)));
  for (let i = 0; i < copies; i++) grantPact(ctx, id, pid);
  return true;
}
