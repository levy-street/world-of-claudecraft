import { describe, expect, it } from 'vitest';
import { isBlocked, lineOfSightClear } from '../src/sim/colliders';
import { DEV_RIFT_GRADES, devRiftSpot } from '../src/sim/dev/rift_dev';
import { RIFT_MIN_LEVEL, riftGroundClear } from '../src/sim/rift/portals';
import { RIFT_RANK_BASE_LEVEL } from '../src/sim/rift/ranks';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { groundHeight, WATER_LEVEL } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

function makeSim(devCommands = true): Sim {
  const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior', autoEquip: true, devCommands });
  sim.setPlayerLevel(RIFT_MIN_LEVEL);
  return sim;
}

function place(sim: Sim, x: number, z: number, facing = 0): void {
  sim.player.pos = { x, y: groundHeight(x, z, WORLD_SEED), z };
  sim.player.prevPos = { ...sim.player.pos };
  sim.player.facing = facing;
}

/** Stands the player on open ground with a clear spot ahead. */
function placeInTheOpen(sim: Sim): void {
  for (let step = 0; step < 400; step++) {
    place(sim, -60 + (step % 20) * 6, -60 + Math.floor(step / 20) * 6);
    const spot = devRiftSpot(sim.ctx, sim.player);
    if (spot && groundHeight(sim.player.pos.x, sim.player.pos.z, WORLD_SEED) > WATER_LEVEL + 1) {
      return;
    }
  }
  throw new Error('no open ground found');
}

function rifts(sim: Sim): Entity[] {
  return [...sim.entities.values()].filter((e) => e.templateId === 'rift_portal');
}

function errors(sim: Sim): string[] {
  return sim.drainEvents().flatMap((ev) => (ev.type === 'error' ? [ev.text] : []));
}

describe('/dev rift', () => {
  it.each(DEV_RIFT_GRADES)('opens a %s rift straight ahead, facing the player', (grade) => {
    const sim = makeSim();
    placeInTheOpen(sim);
    sim.chat(`/dev rift ${grade.toLowerCase()}`);
    const [portal, ...rest] = rifts(sim);
    expect(rest).toEqual([]);
    expect(portal.riftTier).toBe(grade);
    expect(portal.riftBaseLevel).toBe(RIFT_RANK_BASE_LEVEL[grade]);
    const dx = portal.pos.x - sim.player.pos.x;
    const dz = portal.pos.z - sim.player.pos.z;
    expect(Math.hypot(dx, dz)).toBeGreaterThan(3);
    expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(8.001);
    expect(Math.atan2(dx, dz)).toBeCloseTo(sim.player.facing);
    expect(portal.facing).toBeCloseTo(sim.player.facing + Math.PI);
  });

  it('leads into an unranked run when walked through', () => {
    const sim = makeSim();
    placeInTheOpen(sim);
    sim.chat('/dev rift B');
    place(sim, rifts(sim)[0].pos.x, rifts(sim)[0].pos.z);
    sim.tick();
    const run = sim.riftInstances.find((inst) => inst.partyKey !== null);
    expect(run?.baseLevel).toBe(RIFT_RANK_BASE_LEVEL.B);
    expect(run?.tier).toBeNull();
  });

  it('replaces only the rift the same player opened before', () => {
    const sim = makeSim();
    const otherPid = sim.addPlayer('mage', 'Other');
    placeInTheOpen(sim);
    const other = sim.entities.get(otherPid);
    if (!other) throw new Error('no second player');
    other.pos = { ...sim.player.pos };
    other.facing = sim.player.facing;
    sim.chat('/dev portal 5');
    sim.chat('/dev rift C', otherPid);
    sim.chat('/dev rift C');
    expect(rifts(sim)).toHaveLength(3);
    sim.chat('/dev rift S');
    expect(rifts(sim).map((e) => [e.devSpawnOwnerId, e.riftTier])).toEqual([
      [undefined, expect.anything()],
      [otherPid, 'C'],
      [sim.playerId, 'S'],
    ]);
    sim.removePlayer(otherPid);
    expect(rifts(sim).some((e) => e.devSpawnOwnerId === otherPid)).toBe(false);
  });

  it('never opens behind a wall, but works from where a town teleport lands', () => {
    const sim = makeSim();
    // Somewhere in town, clear ground ahead lies on the far side of a building.
    let behindWall = false;
    for (let i = 0; i < 4000 && !behindWall; i++) {
      place(sim, -70 + (i % 50) * 3, -160 + Math.floor(i / 50) * 3);
      const { x, z } = sim.player.pos;
      behindWall =
        !isBlocked(WORLD_SEED, x, z, 0.5) &&
        riftGroundClear(WORLD_SEED, x, z + 8) &&
        !lineOfSightClear(WORLD_SEED, sim.player.pos, sim.ctx.groundPos(x, z + 8)) &&
        [4, 5, 6, 7].every((d) => !riftGroundClear(WORLD_SEED, x, z + d));
    }
    expect(behindWall).toBe(true);
    sim.chat('/dev rift C');
    expect(rifts(sim)).toEqual([]);

    sim.chat('/dev town fenbridge');
    sim.chat('/dev rift C');
    expect(rifts(sim)).toHaveLength(1);
  });

  it.each(['', ' D', ' SS', ' 3', ' -1', ' C B', ' constructor'])(
    'refuses a bad grade: "%s"',
    (arg) => {
      const sim = makeSim();
      placeInTheOpen(sim);
      sim.drainEvents();
      sim.chat(`/dev rift${arg}`);
      expect(errors(sim)).toEqual(['[dev] Usage: /dev rift <C|B|A|S>.']);
      expect(rifts(sim)).toEqual([]);
    },
  );

  it('refuses when nothing ahead can hold a rift, keeping the one already open', () => {
    const sim = makeSim();
    placeInTheOpen(sim);
    sim.chat('/dev rift C');
    const [open] = rifts(sim);
    // Open water: find a point whose whole line ahead lies under the waterline.
    let found = false;
    for (let x = -170; x <= 170 && !found; x += 5) {
      for (let z = -170; z <= 900 && !found; z += 5) {
        found = [4, 5, 6, 7, 8].every((d) => groundHeight(x, z + d, WORLD_SEED) < WATER_LEVEL);
        if (found) place(sim, x, z);
      }
    }
    expect(found).toBe(true);
    sim.drainEvents();
    sim.chat('/dev rift S');
    expect(errors(sim)).toEqual([
      '[dev] No clear ground ahead for a rift. Turn or move, then try again.',
    ]);
    expect(rifts(sim)).toEqual([open]);
  });

  it('refuses inside an instance and while dead', () => {
    const sim = makeSim();
    sim.chat('/dev dungeon hollow_crypt');
    sim.drainEvents();
    sim.chat('/dev rift C');
    expect(errors(sim)).toEqual(['[dev] A rift can only open in the open world.']);

    const dead = makeSim();
    placeInTheOpen(dead);
    dead.player.dead = true;
    dead.drainEvents();
    dead.chat('/dev rift C');
    expect(errors(dead)).toEqual(['[dev] You cannot open a rift while dead.']);
    expect([...rifts(sim), ...rifts(dead)]).toEqual([]);
  });

  it('is inert without devCommands', () => {
    const sim = makeSim(false);
    placeInTheOpen(sim);
    sim.drainEvents();
    sim.chat('/dev rift C');
    expect(rifts(sim)).toEqual([]);
    expect(JSON.stringify(sim.drainEvents())).not.toContain('[dev]');
  });
});
