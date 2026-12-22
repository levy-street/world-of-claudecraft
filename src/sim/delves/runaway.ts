// The Runaway: on some of a descent's fight floors, a Coinsack Scurrier (the Buried
// Hoards' goblin, rift/hoard_goblin.ts) breaks cover once the first enemy falls. It
// never fights: it runs, and RUNAWAY.escapeSec later it is gone. Caught in time, it
// pays every player in the run one more Pact offer.
//
// It is NOT one of the room's enemies (run.mobIds), so it never holds the passage
// shut. Whether a floor has one is drawn from the run seed, never the shared ctx.rng.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { MOBS } from '../data';
import { createMob } from '../entity';
import { riftFx } from '../rift/fx';
import { HOARD_GOBLIN_ESCAPE_CAST } from '../rift/hoard_control_cast_ids';
import {
  furthestPoint,
  HOARD_GOBLIN_SPEED_SHARE,
  HOARD_GOBLIN_TEMPLATE_ID,
} from '../rift/hoard_goblin';
import { Rng } from '../rng';
import type { SimContext } from '../sim_context';
import { type DelveRun, DT, type Entity, RUN_SPEED } from '../types';
import { currentDelveFloor, queueVotiveOffer } from './descent';
import { descentEnemyLevel, isDescentRun, stageDescentMob } from './descent_mob';

export const RUNAWAY = {
  /** Share of fight floors that hold one. */
  chance: 0.2,
  /** Seconds from breaking cover to its escape: enough for a melee class to run it down. */
  escapeSec: 20,
  /** Its health, as a share of the floor's weakest enemy. */
  healthShare: 0.45,
  /** It breaks cover at a room spot at least this far from every player. */
  minYards: 8,
};

const RUNAWAY_SALT = 0x2b1dfa57;
const REPICK_SEC = 1;
/** It sheds a flash of gold this often, so it can be followed through a dark room. */
const GLINT_SEC = 0.6;

/** Whether this floor of the run holds a Runaway. */
export function floorHasRunaway(run: DelveRun): boolean {
  if (!isDescentRun(run)) return false;
  const kind = currentDelveFloor(run)?.kind;
  if (kind !== 'combat' && kind !== 'elite') return false;
  return new Rng(
    (run.seed ^ RUNAWAY_SALT ^ Math.imul(run.floorIndex + 1, 0x9e3779b1)) >>> 0,
  ).chance(RUNAWAY.chance);
}

function runPlayers(ctx: SimContext, run: DelveRun): Entity[] {
  const pids = run.partyKey ? ctx.partyMembersForKey(run.partyKey) : [];
  return pids.map((pid) => ctx.entities.get(pid)).filter((e): e is Entity => !!e);
}

/** Per tick, after the room's own rules. `spots` are the room's spawn points in world
 *  coordinates, asked for only when one breaks cover. */
export function tickRunaway(
  ctx: SimContext,
  run: DelveRun,
  spots: () => { x: number; z: number }[],
): void {
  const state = run.runaway;
  if (!state) {
    if (run.runawaySpent === run.floorIndex) return;
    if (!run.runawayForced && !roomIsFighting(ctx, run)) return;
    if (!run.runawayForced && !floorHasRunaway(run)) {
      run.runawaySpent = run.floorIndex;
      return;
    }
    breakCover(ctx, run, spots());
    return;
  }
  const mob = ctx.entities.get(state.id);
  if (!mob) {
    run.runaway = undefined;
    return;
  }
  if (mob.dead) {
    settleCaught(ctx, run, mob);
    return;
  }
  // The bar is its own clock, rewritten every tick: only a kill beats it.
  mob.castingAbility = HOARD_GOBLIN_ESCAPE_CAST;
  mob.castTotal = RUNAWAY.escapeSec;
  mob.castRemaining = Math.max(0, state.escapeAt - ctx.time);
  mob.castTargetId = null;
  mob.channeling = false;
  if (ctx.time >= state.glintAt) {
    state.glintAt = ctx.time + GLINT_SEC;
    riftFx(ctx, mob.pos.x, mob.pos.z, 'holy', 'burst');
  }
  if (ctx.time < state.escapeAt) return;
  riftFx(ctx, mob.pos.x, mob.pos.z, 'arcane', 'burst', 'rift_portal_enter');
  for (const e of runPlayers(ctx, run)) {
    ctx.emit({ type: 'descentRunaway', phase: 'escaped', pid: e.id });
  }
  dropRunaway(ctx, run);
}

/** At least one of the floor's enemies has fallen and at least one still stands. */
function roomIsFighting(ctx: SimContext, run: DelveRun): boolean {
  let alive = 0;
  for (const id of run.mobIds) {
    const e = ctx.entities.get(id);
    if (e && !e.dead) alive += 1;
  }
  return alive > 0 && alive < run.mobIds.length;
}

function breakCover(ctx: SimContext, run: DelveRun, spots: { x: number; z: number }[]): void {
  run.runawaySpent = run.floorIndex;
  run.runawayForced = false;
  const template = MOBS[HOARD_GOBLIN_TEMPLATE_ID];
  const players = runPlayers(ctx, run).filter((e) => !e.dead);
  if (!template || spots.length === 0 || players.length === 0) return;
  // The nearest spot that is not on top of anyone: close enough to be seen and chased.
  const near = (p: { x: number; z: number }): number =>
    Math.min(...players.map((e) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z)));
  const ordered = [...spots].sort((a, b) => near(a) - near(b));
  const spot = ordered.find((p) => near(p) >= RUNAWAY.minYards) ?? ordered[ordered.length - 1];
  const mob = createMob(
    ctx.nextId++,
    template,
    descentEnemyLevel(run),
    ctx.groundPos(spot.x, spot.z),
  );
  stageDescentMob(mob, run, currentDelveFloor(run));
  const room = run.mobIds.map((id) => ctx.entities.get(id)?.maxHp ?? 0).filter((hp) => hp > 0);
  if (room.length > 0) {
    mob.maxHp = Math.max(1, Math.round(Math.min(...room) * RUNAWAY.healthShare));
    mob.hp = mob.maxHp;
  }
  ctx.addEntity(mob);
  run.runaway = {
    id: mob.id,
    escapeAt: ctx.time + RUNAWAY.escapeSec,
    points: spots,
    goal: -1,
    repickIn: 0,
    glintAt: ctx.time,
  };
  for (const e of runPlayers(ctx, run)) {
    ctx.emit({
      type: 'descentRunaway',
      phase: 'sighted',
      seconds: RUNAWAY.escapeSec,
      pid: e.id,
    });
  }
}

function settleCaught(ctx: SimContext, run: DelveRun, mob: Entity): void {
  run.runaway = undefined;
  mob.castingAbility = null;
  mob.castRemaining = 0;
  riftFx(ctx, mob.pos.x, mob.pos.z, 'holy', 'burst');
  for (const e of runPlayers(ctx, run)) {
    ctx.emit({ type: 'descentRunaway', phase: 'caught', pid: e.id });
    queueVotiveOffer(ctx, run, e.id, run.floorIndex);
  }
}

/** Remove it with its floor. One killed on that very tick still pays. */
export function dropRunaway(ctx: SimContext, run: DelveRun): void {
  const state = run.runaway;
  if (!state) return;
  const mob = ctx.entities.get(state.id);
  if (mob?.dead) {
    settleCaught(ctx, run, mob);
    return;
  }
  run.runaway = undefined;
  if (!mob) return;
  for (const meta of ctx.players.values()) {
    const e = ctx.entities.get(meta.entityId);
    if (e?.targetId === state.id) e.targetId = null;
  }
  ctx.dropEntity(state.id);
}

/** Mob AI arm (mob/locomotion.ts). False when this goblin belongs to no descent. */
export function updateRunawayMotion(ctx: SimContext, mob: Entity): boolean {
  const run = ctx.delveRuns.find((r) => r.runaway?.id === mob.id);
  const state = run?.runaway;
  if (!run || !state) return false;
  mob.aggroTargetId = null;
  mob.swingTimer = Math.max(mob.swingTimer, 1);
  if (ctx.isStunned(mob) || ctx.isRooted(mob)) {
    mob.aiState = 'idle';
    return true;
  }
  const players = runPlayers(ctx, run).filter((e) => !e.dead);
  state.repickIn -= DT;
  const goal = state.points[state.goal];
  const arrived = !!goal && Math.hypot(goal.x - mob.pos.x, goal.z - mob.pos.z) < 1.5;
  if (!goal || arrived || state.repickIn <= 0) {
    state.goal = furthestPoint(state.points, { x: 0, z: 0 }, players, state.goal);
    state.repickIn = REPICK_SEC;
  }
  const target = state.points[state.goal];
  if (!target) return true;
  mob.aiState = 'flee';
  const speed = Math.min(
    RUN_SPEED * HOARD_GOBLIN_SPEED_SHARE,
    mob.moveSpeed * ctx.moveSpeedMult(mob),
  );
  const dest = ctx.groundPos(target.x, target.z);
  mob.facing = Math.atan2(dest.x - mob.pos.x, dest.z - mob.pos.z);
  ctx.moveToward(mob, dest, speed);
  return true;
}
