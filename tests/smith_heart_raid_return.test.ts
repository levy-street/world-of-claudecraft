// The raid return route for the Smith's Heart (src/sim/instances/raid_return.ts):
// the raid locks per boss and is ONE claim, so its family is its one room. A
// raider the run's kills saved, who then left the group, walks back through the
// door into THAT run once it is cleared (final boss down), for a corpse run or
// the loot left on a corpse, instead of landing in an empty claim of their own.
// A run still in progress, a raider the run never saved, and a raider past the
// weekly reset all keep the ordinary door. Driven through a real Sim, the real
// death hub and the real enterDungeon door.
import { describe, expect, it } from 'vitest';
import {
  SMITH_HEART_COUNCIL,
  SMITH_HEART_DUNGEON,
  SMITH_HEART_FINAL_BOSS,
  SMITH_HEART_GUARDIANS,
} from '../src/sim/content/smith_heart';
import { BUILTIN_WORLD, DUNGEONS } from '../src/sim/data';
import { enterDungeon, leaveDungeon } from '../src/sim/instances/dungeons';
import { durableMemberKey, raidFamilyOf } from '../src/sim/instances/raid_return';
import { type InstanceSlot, Sim } from '../src/sim/sim';
import type { Entity, WorldContent } from '../src/sim/types';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const WEEK = 7 * 24 * 60 * 60 * 1000;
const T0 = 2900 * WEEK + 2 * 24 * 60 * 60 * 1000;
const ROUTE = [
  ...SMITH_HEART_COUNCIL,
  SMITH_HEART_GUARDIANS.breath,
  SMITH_HEART_GUARDIANS.quench,
  SMITH_HEART_GUARDIANS.heat,
  SMITH_HEART_FINAL_BOSS,
];

interface Run {
  sim: Sim;
  inst: InstanceSlot;
  pids: number[];
  clock: { now: number };
}

function run(names: readonly string[]): Run {
  const clock = { now: T0 };
  const sim = new Sim({
    seed: 5,
    playerClass: 'warrior',
    noPlayer: true,
    world: WORLD,
    devCommands: true,
    lockoutNowMs: () => clock.now,
    weeklyRaidResetMs: (now) => (Math.floor(now / WEEK) + 1) * WEEK,
  });
  const pids = names.map((name) => sim.addPlayer('warrior', name));
  for (const pid of pids.slice(1)) {
    sim.partyInvite(pid, pids[0]);
    sim.partyAccept(pid);
  }
  for (const pid of pids) expect(enterDungeon(sim.ctx, SMITH_HEART_DUNGEON, pid)).toBe(true);
  const inst = sim.ctx.instances.find(
    (i) => i.dungeonId === SMITH_HEART_DUNGEON && i.partyKey !== null,
  ) as InstanceSlot;
  return { sim, inst, pids, clock };
}

function kill(r: Run, mobId: string): void {
  const index = DUNGEONS[SMITH_HEART_DUNGEON].spawns.findIndex((s) => s.mobId === mobId);
  const mob = r.sim.ctx.entities.get(r.inst.mobIds[index]) as Entity;
  r.sim.ctx.handleDeath(mob, r.sim.ctx.entities.get(r.pids[0]) as Entity);
}

/** The raider leaves the group and walks out, then back in at the door. */
function leaveAndReturn(r: Run, pid: number): InstanceSlot | undefined {
  r.sim.partyLeave(pid);
  leaveDungeon(r.sim.ctx, pid);
  expect(enterDungeon(r.sim.ctx, SMITH_HEART_DUNGEON, pid)).toBe(true);
  const e = r.sim.ctx.entities.get(pid) as Entity;
  return r.sim.ctx.instances.find(
    (i) =>
      i.dungeonId === SMITH_HEART_DUNGEON &&
      i.partyKey !== null &&
      Math.abs(e.pos.z - r.sim.ctx.instanceOriginOf(i).z) < 250 &&
      Math.abs(e.pos.x - r.sim.ctx.instanceOriginOf(i).x) < 300,
  );
}

describe("the Smith's Heart raid return route", () => {
  it('is a one-room family', () => {
    expect(raidFamilyOf(SMITH_HEART_DUNGEON)).toEqual([SMITH_HEART_DUNGEON]);
  });

  it('every boss kill names the raiders it saved in the return ledger', () => {
    const r = run(['Lead', 'Second']);
    kill(r, SMITH_HEART_GUARDIANS.breath);
    for (const pid of r.pids) {
      expect(r.inst.raidReturnKeys.has(durableMemberKey(r.sim.ctx, pid)), `${pid}`).toBe(true);
    }
  });

  it('a raider who left a cleared run walks back into that run, not a fresh claim', () => {
    const r = run(['Lead', 'Leaver']);
    for (const mobId of ROUTE) kill(r, mobId);
    const landed = leaveAndReturn(r, r.pids[1]);
    expect(landed).toBe(r.inst);
    // No second claim was minted for the leaver.
    expect(
      r.sim.ctx.instances.filter((i) => i.dungeonId === SMITH_HEART_DUNGEON && i.partyKey !== null),
    ).toHaveLength(1);
  });

  it('a run still in progress, or a raider past the weekly reset, keeps the ordinary door', () => {
    const live = run(['Lead', 'Leaver']);
    kill(live, SMITH_HEART_GUARDIANS.breath);
    const fresh = leaveAndReturn(live, live.pids[1]);
    expect(fresh).toBeDefined();
    expect(fresh).not.toBe(live.inst);

    const cleared = run(['Lead', 'Leaver']);
    for (const mobId of ROUTE) kill(cleared, mobId);
    cleared.clock.now = T0 + WEEK;
    const after = leaveAndReturn(cleared, cleared.pids[1]);
    expect(after).not.toBe(cleared.inst);
  });

  it('a raider the run never saved is not routed into it', () => {
    const r = run(['Lead']);
    for (const mobId of ROUTE) kill(r, mobId);
    const stranger = r.sim.addPlayer('warrior', 'Stranger');
    expect(enterDungeon(r.sim.ctx, SMITH_HEART_DUNGEON, stranger)).toBe(true);
    const own = r.sim.ctx.instances.filter(
      (i) => i.dungeonId === SMITH_HEART_DUNGEON && i.partyKey !== null,
    );
    expect(own).toHaveLength(2);
    expect(r.inst.raidReturnKeys.has(durableMemberKey(r.sim.ctx, stranger))).toBe(false);
  });
});
