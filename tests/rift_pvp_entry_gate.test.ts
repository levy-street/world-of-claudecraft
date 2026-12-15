import { afterAll, describe, expect, it } from 'vitest';
import { WORLD_PVP_ASSIST_WINDOW } from '../src/sim/pvp/world_pvp_rules';
import {
  eligibleRiftZones,
  RIFT_MIN_LEVEL,
  RIFT_PORTAL_FIRST_AT,
  updateRiftPortals,
} from '../src/sim/rift/portals';
import { Sim } from '../src/sim/sim';
import type { SimEvent } from '../src/sim/types';
import { ensureLocaleLoaded, setLanguage } from '../src/ui/i18n';
import { localizeSimText } from '../src/ui/sim_i18n';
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

  it('denies once per notice window, not every tick the fighter stands in the portal', () => {
    const sim = makeReadySim();
    sim.ctx.worldPvpBooks.recentDamage.set(sim.player.id, new Map([[ENEMY_ID, sim.time]]));
    const count = (events: SimEvent[]) =>
      events.filter((e) => e.type === 'error' && e.text === DENIAL).length;
    expect(count(walkIntoPortal(sim))).toBe(1);
    let repeats = 0;
    for (let i = 0; i < 20; i++) repeats += count(walkIntoPortal(sim));
    expect(repeats, 'one second later: still throttled').toBe(0);
    expect(inRift(sim)).toBe(false);
  });

  it('a ghost is not fighting: the PvP gate never answers a corpse run', () => {
    const sim = makeReadySim();
    sim.ctx.worldPvpBooks.recentDamage.set(sim.player.id, new Map([[ENEMY_ID, sim.time]]));
    sim.player.hp = 0;
    sim.player.dead = true;
    sim.player.ghost = true;
    const portal = sim.entities.get(sim.naturalRiftPortals[0].id)!;
    sim.drainEvents();
    sim.enterRift(
      sim.naturalRiftPortals[0].seed,
      20,
      sim.player.id,
      { x: portal.pos.x, z: portal.pos.z },
      portal,
    );
    const text = JSON.stringify(sim.drainEvents());
    expect(text).not.toContain(DENIAL);
    expect(text, 'the ghost gets the death rule instead').toContain(
      'You cannot enter a rift while dead.',
    );
  });
});

describe('rift entry: the PvP denial is localized', () => {
  afterAll(() => setLanguage('en'));

  it('maps to its catalog key in a filled locale', async () => {
    await ensureLocaleLoaded('zh_CN');
    setLanguage('zh_CN');
    expect(localizeSimText(DENIAL)).toBe('与其他玩家交战时无法进入裂隙。');
  });
});
