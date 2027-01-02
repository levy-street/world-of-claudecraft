import { afterAll, describe, expect, it } from 'vitest';
import { applyHeal } from '../src/sim/combat/heal';
import { WORLD_PVP_ASSIST_WINDOW } from '../src/sim/pvp/world_pvp_rules';
import {
  eligibleRiftZones,
  RIFT_MIN_LEVEL,
  RIFT_PORTAL_FIRST_AT,
  updateRiftPortals,
} from '../src/sim/rift/portals';
import { Sim } from '../src/sim/sim';
import type { Entity, SimEvent } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';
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

/** Open ground in the Drakelands (the spot tests/world_pvp.test.ts uses). Two
 *  players are world PvP hostile there once both raise their flags. */
const FFA_SPOT = { x: 353.8, z: 2262.4 };

function addFighter(sim: Sim, name: string, dx: number): Entity {
  const pid = sim.addPlayer('priest', name, { autoEquip: true });
  sim.setPlayerLevel(RIFT_MIN_LEVEL, pid);
  const e = sim.entities.get(pid)!;
  const x = FFA_SPOT.x + dx;
  e.pos = { x, y: groundHeight(x, FFA_SPOT.z, 777), z: FFA_SPOT.z };
  e.prevPos = { ...e.pos };
  e.hp = e.maxHp;
  return e;
}

/** The portal path of enterRift (what a walk-in or a click calls). */
function tryEnter(sim: Sim, e: Entity): string {
  const portal = sim.entities.get(sim.naturalRiftPortals[0].id)!;
  e.riftDeniedAt = undefined;
  sim.drainEvents();
  sim.enterRift(sim.naturalRiftPortals[0].seed, 20, e.id, { x: e.pos.x, z: e.pos.z }, portal);
  return JSON.stringify(sim.drainEvents());
}

function hitFor(sim: Sim, attacker: Entity, victim: Entity): void {
  sim.ctx.dealDamage(attacker, victim, 5, false, 'physical', 'Smite', 'hit');
}

function healFor(sim: Sim, healer: Entity, target: Entity): void {
  target.hp = Math.max(1, target.hp - 50);
  applyHeal(sim.ctx, healer, target, 40, 'Flash Heal', null, false, false);
}

describe('rift entry: the PvP gate on real world PvP hits and heals', () => {
  it('a real flagged hit turns away both the attacker and the victim', () => {
    const sim = makeReadySim();
    const attacker = addFighter(sim, 'Raider', 0);
    const victim = addFighter(sim, 'Mark', 2);
    sim.setWorldPvpFlag(true, attacker.id);
    sim.setWorldPvpFlag(true, victim.id);
    const bystander = addFighter(sim, 'Onlooker', 6);
    sim.setWorldPvpFlag(true, bystander.id);
    hitFor(sim, attacker, victim);
    expect(tryEnter(sim, bystander), 'flagged but not fighting').not.toContain(DENIAL);
    expect(tryEnter(sim, victim)).toContain(DENIAL);
    expect(tryEnter(sim, attacker)).toContain(DENIAL);
  });

  it('a healer keeping a world PvP fighter up is turned away too', () => {
    const sim = makeReadySim();
    const attacker = addFighter(sim, 'Raider', 0);
    const victim = addFighter(sim, 'Mark', 2);
    const healer = addFighter(sim, 'Mender', 4);
    sim.setWorldPvpFlag(true, attacker.id);
    sim.setWorldPvpFlag(true, healer.id);
    sim.setWorldPvpFlag(true, victim.id);
    hitFor(sim, attacker, victim);
    healFor(sim, healer, victim);
    expect(sim.ctx.worldPvpBooks.recentSupport.get(victim.id)?.has(healer.id)).toBe(true);
    expect(tryEnter(sim, healer)).toContain(DENIAL);

    sim.time += WORLD_PVP_ASSIST_WINDOW + 1;
    expect(tryEnter(sim, healer), 'admitted once the window lapses').not.toContain(DENIAL);
  });

  it('flagged friends healing each other with no enemy around are not in a fight', () => {
    const sim = makeReadySim();
    const a = addFighter(sim, 'Friend', 0);
    const b = addFighter(sim, 'Pal', 2);
    sim.setWorldPvpFlag(true, a.id);
    sim.setWorldPvpFlag(true, b.id);
    healFor(sim, a, b);
    expect(sim.ctx.worldPvpBooks.recentSupport.get(b.id)?.has(a.id)).toBe(true);
    expect(tryEnter(sim, a)).not.toContain(DENIAL);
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
