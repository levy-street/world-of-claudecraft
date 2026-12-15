import { describe, expect, it } from 'vitest';
import { WORLD_PVP_ASSIST_WINDOW } from '../src/sim/pvp/world_pvp_rules';
import {
  eligibleRiftZones,
  RIFT_MIN_LEVEL,
  RIFT_PORTAL_FIRST_AT,
  updateRiftPortals,
} from '../src/sim/rift/portals';
import { Sim } from '../src/sim/sim';
import type { SimEvent } from '../src/sim/types';
import { EMPTY_TEST_WORLD } from './sim_shared';

const DENIAL = 'You cannot enter a rift while fighting other players.';
const ENEMY_ID = 987_654;

function makeReadySim(): Sim {
  const sim = new Sim({
    seed: 777,
    playerClass: 'warrior',
    autoEquip: true,
    devCommands: true,
    riftPortals: true,
    world: EMPTY_TEST_WORLD,
  });
  sim.setPlayerLevel(RIFT_MIN_LEVEL);
  sim.time = RIFT_PORTAL_FIRST_AT + 0.1;
  sim.tickCount += (10 - (sim.tickCount % 20) + 20) % 20;
  for (let pass = 0; pass <= eligibleRiftZones().length; pass++) {
    updateRiftPortals(sim.ctx);
    sim.time += 1;
    sim.tickCount += 20;
  }
  sim.drainEvents();
  return sim;
}

function walkIntoPortal(sim: Sim): SimEvent[] {
  const portal = sim.entities.get(sim.naturalRiftPortals[0].id)!;
  sim.player.hp = sim.player.maxHp;
  sim.player.pos = { ...portal.pos };
  sim.player.prevPos = { ...portal.pos };
  return sim.tick();
}

function inRift(sim: Sim): boolean {
  return sim.riftInstances.some(
    (instance) => instance.partyKey !== null && instance.memberIds.has(sim.player.id),
  );
}

describe('rift entry: no entering during a world PvP fight', () => {
  it('turns away a player an enemy player just hit, then admits them once the fight window lapses', () => {
    const sim = makeReadySim();
    sim.ctx.worldPvpBooks.recentDamage.set(sim.player.id, new Map([[ENEMY_ID, sim.time]]));
    const events = walkIntoPortal(sim);
    expect(events.some((e) => e.type === 'error' && e.text === DENIAL)).toBe(true);
    expect(inRift(sim)).toBe(false);

    sim.time += WORLD_PVP_ASSIST_WINDOW + 1;
    sim.player.riftDeniedAt = undefined;
    walkIntoPortal(sim);
    expect(inRift(sim)).toBe(true);
  });

  it('also turns away the attacker in a world fight', () => {
    const sim = makeReadySim();
    sim.ctx.worldPvpBooks.recentDamage.set(ENEMY_ID, new Map([[sim.player.id, sim.time]]));
    const events = walkIntoPortal(sim);
    expect(events.some((e) => e.type === 'error' && e.text === DENIAL)).toBe(true);
    expect(inRift(sim)).toBe(false);
  });

  it('a player with no world fight walks straight in', () => {
    const sim = makeReadySim();
    const events = walkIntoPortal(sim);
    expect(events.some((e) => e.type === 'error' && e.text === DENIAL)).toBe(false);
    expect(inRift(sim)).toBe(true);
  });
});
