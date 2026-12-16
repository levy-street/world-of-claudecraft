import { describe, expect, it } from 'vitest';
import { BUILTIN_WORLD } from '../src/sim/data';
import { RIFT_RANK_BASE_LEVEL } from '../src/sim/rift/ranks';
import { RIFT_MAX_PLAYERS, riftOccupancyFull, riftPlayerCap } from '../src/sim/rift/roster_cap';
import { instancePlayerIds } from '../src/sim/rift/runs';
import { Sim } from '../src/sim/sim';

const FULL_TEXT = 'This rift can hold only five adventurers at a time.';

const TEST_WORLD = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };

function makeSim(): Sim {
  return new Sim({
    seed: 99117,
    playerClass: 'warrior',
    noPlayer: true,
    autoEquip: true,
    devCommands: true,
    riftPortals: true,
    world: TEST_WORLD,
  });
}

/** Six level-20 players in one raid group (a party tops out at five). */
function sixPlayerRaid(sim: Sim): number[] {
  const pids = ['Aleph', 'Bet', 'Gimel', 'Dalet', 'He', 'Vav'].map((name) =>
    sim.addPlayer('warrior', name),
  );
  for (const pid of pids) sim.setPlayerLevel(20, pid);
  const [leader, ...rest] = pids;
  for (const pid of rest.slice(0, 4)) {
    sim.partyInvite(pid, leader);
    sim.partyAccept(pid);
  }
  sim.convertPartyToRaid(leader);
  sim.partyInvite(rest[4], leader);
  sim.partyAccept(rest[4]);
  expect(sim.partyOf(leader)?.members).toHaveLength(6);
  return pids;
}

const SEED = 424242;

describe('rift occupancy cap (pure)', () => {
  it('caps every ordinary rift run at five', () => {
    expect(RIFT_MAX_PLAYERS).toBe(5);
    expect(riftPlayerCap(false)).toBe(5);
  });

  it('never caps a Buried Hoard run (it has its own reward-roster cap)', () => {
    expect(riftPlayerCap(true)).toBeNull();
  });

  it('turns away a sixth entrant but never counts the entrant against themselves', () => {
    expect(riftOccupancyFull(5, [1, 2, 3, 4], 9)).toBe(false);
    expect(riftOccupancyFull(5, [1, 2, 3, 4, 5], 9)).toBe(true);
    expect(riftOccupancyFull(5, [1, 2, 3, 4, 9], 9)).toBe(false);
    expect(riftOccupancyFull(null, [1, 2, 3, 4, 5, 6, 7], 9)).toBe(false);
  });
});

describe('rift occupancy cap (enterRift)', () => {
  it('admits five of a six-player raid into an S rift and turns the sixth away', () => {
    const sim = makeSim();
    const pids = sixPlayerRaid(sim);
    sim.drainEvents();
    for (const pid of pids) sim.enterRift(SEED, RIFT_RANK_BASE_LEVEL.S, pid);

    const runs = sim.riftInstances.filter((inst) => inst.partyKey !== null);
    expect(runs).toHaveLength(1);
    const run = runs[0];
    expect(run.memberIds).toEqual(new Set(pids.slice(0, 5)));
    expect(instancePlayerIds(sim.ctx, run)).toHaveLength(5);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'error', pid: pids[5], text: FULL_TEXT }),
    );
  });

  it('frees a slot when someone steps out, so five at a time still holds', () => {
    const sim = makeSim();
    const pids = sixPlayerRaid(sim);
    for (const pid of pids) sim.enterRift(SEED, RIFT_RANK_BASE_LEVEL.S, pid);
    const run = sim.riftInstances.find((inst) => inst.partyKey !== null)!;

    sim.leaveRift(pids[0]);
    expect(instancePlayerIds(sim.ctx, run)).toHaveLength(4);
    sim.enterRift(SEED, RIFT_RANK_BASE_LEVEL.S, pids[5]);
    expect(instancePlayerIds(sim.ctx, run)).toHaveLength(5);
    expect(instancePlayerIds(sim.ctx, run)).toContain(pids[5]);

    // The member who stepped out is now the one over the cap.
    sim.drainEvents();
    sim.enterRift(SEED, RIFT_RANK_BASE_LEVEL.S, pids[0]);
    expect(instancePlayerIds(sim.ctx, run)).not.toContain(pids[0]);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'error', pid: pids[0], text: FULL_TEXT }),
    );
  });

  it('holds a released ghost slot: no swap-in for the dead, and the corpse run stays open', () => {
    const sim = makeSim();
    const pids = sixPlayerRaid(sim);
    for (const pid of pids) sim.enterRift(SEED, RIFT_RANK_BASE_LEVEL.S, pid);
    const run = sim.riftInstances.find((inst) => inst.partyKey !== null)!;

    // pids[0] dies and releases: a ghost at an overworld graveyard, off the floor.
    const ghost = sim.entities.get(pids[0])!;
    ghost.dead = true;
    ghost.ghost = true;
    ghost.pos = { x: run.returnPos.x, y: ghost.pos.y, z: run.returnPos.z };
    expect(instancePlayerIds(sim.ctx, run)).toHaveLength(4);

    // The sixth raider cannot take the dead member's slot. (They were already
    // turned away once at this same sim time, so clear the 4s notice throttle.)
    sim.entities.get(pids[5])!.riftDeniedAt = undefined;
    sim.drainEvents();
    sim.enterRift(SEED, RIFT_RANK_BASE_LEVEL.S, pids[5]);
    expect(instancePlayerIds(sim.ctx, run)).not.toContain(pids[5]);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'error', pid: pids[5], text: FULL_TEXT }),
    );

    // The ghost walks back in for their corpse.
    sim.enterRift(SEED, RIFT_RANK_BASE_LEVEL.S, pids[0]);
    expect(instancePlayerIds(sim.ctx, run)).toContain(pids[0]);
    expect(instancePlayerIds(sim.ctx, run)).toHaveLength(5);
  });

  it.each(['C', 'B', 'A'] as const)('caps a %s-rank rift at five too', (rank) => {
    const sim = makeSim();
    const pids = sixPlayerRaid(sim);
    sim.drainEvents();
    for (const pid of pids) sim.enterRift(SEED, RIFT_RANK_BASE_LEVEL[rank], pid);
    const run = sim.riftInstances.find((inst) => inst.partyKey !== null)!;
    expect(instancePlayerIds(sim.ctx, run)).toHaveLength(5);
    expect(run.memberIds.has(pids[5])).toBe(false);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'error', pid: pids[5], text: FULL_TEXT }),
    );
  });
});
