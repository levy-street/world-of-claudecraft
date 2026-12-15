// Ember Form follows the mount rule (src/sim/combat/mount_rule_forms.ts): usable in
// dungeons, but refused during a battleground match and on a ship's deck, and taken
// off where a mount is taken away (the battleground seat's clean slate, the ship
// casting off, picking up freight).
import { describe, expect, it } from 'vitest';
import {
  EASTBROOK_FERRY_HULL,
  EASTBROOK_NIGHTBLOOM_FERRY,
} from '../src/sim/content/transport_ships';
import { ABILITIES, WORLD_QUESTS_BY_ID } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { bgRespond } from '../src/sim/social/battleground';
import { shipToWorld } from '../src/sim/transport_ship';
import { DT, type Entity, type SimEvent } from '../src/sim/types';
import { groundHeight, terrainHeight, WATER_LEVEL } from '../src/sim/world';
import { hasWorldQuestDeliveryCargo } from '../src/sim/world_quest_delivery';
import { WORLD_SEED } from '../src/sim/world_seed';
import { placePlayerInOpenField } from './helpers/open_field';
import { EMPTY_TEST_WORLD } from './sim_shared';

const FORM_ID = 'fireball_form';
const BG_MSG = "You can't do that in a battleground.";
const SHIP_MSG = "You can't do that aboard a ship.";
const FREIGHT_MSG = "You can't do that while carrying freight.";

function must<T>(value: T | null | undefined, label: string): T {
  if (value == null) throw new Error(label);
  return value;
}

function errorTexts(events: SimEvent[]): (string | undefined)[] {
  return events.filter((ev) => ev.type === 'error').map((ev) => (ev as { text?: string }).text);
}

function wearsForm(e: Entity): boolean {
  return e.auras.some((a) => a.kind === 'form_fireball');
}

/** Cast Ember Form for `pid` and run its two-second cast to completion. */
function activate(sim: Sim, pid: number): void {
  const e = must(sim.entities.get(pid), 'entity');
  e.resource = e.maxResource;
  sim.castAbility(FORM_ID, pid);
  expect(e.castingAbility).toBe(FORM_ID);
  for (let i = 0; i < 40; i++) sim.tick();
  expect(wearsForm(e)).toBe(true);
}

describe('Ember Form flags', () => {
  it('carries the mount rule: out of combat, no battleground, no ship, dungeons allowed', () => {
    expect(ABILITIES[FORM_ID]).toMatchObject({
      requiresOutOfCombat: true,
      requiresOutsideBattleground: true,
      requiresOffShip: true,
      requiresNoFreight: true,
    });
    expect(ABILITIES[FORM_ID].requiresOutsideInstance).toBeUndefined();
  });
});

describe('Ember Form in a battleground', () => {
  function tenQueuedWithEmberMage(): { sim: Sim; pids: number[]; mage: number } {
    const sim = new Sim({
      seed: 42,
      playerClass: 'warrior',
      noPlayer: true,
      world: EMPTY_TEST_WORLD,
    });
    const pids: number[] = [];
    const classes = ['warrior', 'mage', 'priest', 'rogue', 'hunter'] as const;
    for (let i = 0; i < 10; i++) {
      const pid = sim.addPlayer(classes[i % 5], `P${i}`);
      const e = must(sim.entities.get(pid), 'entity');
      const x = (i % 5) * 2 - 4;
      e.pos = { x, y: groundHeight(x, -40, sim.cfg.seed), z: -40 };
      e.prevPos = { ...e.pos };
      sim.ctx.rebucket(e);
      sim.setPlayerLevel(20, pid);
      pids.push(pid);
    }
    const mage = pids[1];
    activate(sim, mage);
    for (const pid of pids) sim.bgQueueJoin(pid);
    sim.tick(); // the pop lands as an offer
    for (const pid of pids) bgRespond(sim.ctx, true, pid);
    expect(sim.bgMatchFor(mage), 'the seat really happened').not.toBeNull();
    return { sim, pids, mage };
  }

  it('takes Ember Form off when the match seats the mage, like a mount', () => {
    const { sim, mage } = tenQueuedWithEmberMage();
    expect(wearsForm(must(sim.entities.get(mage), 'entity'))).toBe(false);
  });

  it('refuses to cast Ember Form during the match', () => {
    const { sim, mage } = tenQueuedWithEmberMage();
    const e = must(sim.entities.get(mage), 'entity');
    e.cooldowns.clear();
    e.gcdRemaining = 0;
    e.inCombat = false;
    e.resource = e.maxResource;
    sim.drainEvents();

    sim.castAbility(FORM_ID, mage);

    expect(e.castingAbility).toBeNull();
    expect(wearsForm(e)).toBe(false);
    expect(errorTexts(sim.drainEvents())).toContain(BG_MSG);
  });
});

describe('Ember Form aboard a ship', () => {
  const ROUTE = EASTBROOK_NIGHTBLOOM_FERRY;
  const DECK = WATER_LEVEL + EASTBROOK_FERRY_HULL.mainDeckY;
  const DEPART_EAST = ROUTE.timings.docked;

  function mageSim(): Sim {
    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'mage' });
    sim.setPlayerLevel(20);
    placePlayerInOpenField(sim);
    sim.tick();
    return sim;
  }

  function setClock(sim: Sim, clock: number): void {
    sim.transportClockOffset = clock - sim.time;
  }

  function placeOnDeck(e: Entity, lx: number, lz: number): void {
    const b = ROUTE.berths[0];
    const at = shipToWorld({ x: b.x, z: b.z, rot: b.rot, baseY: WATER_LEVEL }, lx, lz);
    e.pos = { x: at.x, y: DECK, z: at.z };
    e.prevPos = { ...e.pos };
    e.vx = 0;
    e.vy = 0;
    e.vz = 0;
    e.onGround = true;
  }

  it('refuses to cast Ember Form on the moored deck', () => {
    const sim = mageSim();
    const p = sim.player;
    setClock(sim, 10);
    placeOnDeck(p, 0, -3);
    sim.tick();
    p.resource = p.maxResource;
    sim.drainEvents();

    sim.castAbility(FORM_ID);

    expect(p.castingAbility).toBeNull();
    expect(wearsForm(p)).toBe(false);
    expect(errorTexts(sim.drainEvents())).toContain(SHIP_MSG);
  });

  it('still lets a worn Ember Form be toggled off on deck', () => {
    const sim = mageSim();
    const p = sim.player;
    activate(sim, p.id);
    setClock(sim, 10);
    placeOnDeck(p, 0, -3);
    sim.tick();
    p.gcdRemaining = 0;
    sim.drainEvents();

    sim.castAbility(FORM_ID);

    expect(wearsForm(p)).toBe(false);
    expect(errorTexts(sim.drainEvents())).not.toContain(SHIP_MSG);
  });

  it('takes Ember Form off when the ship casts off, like a mount', () => {
    const sim = mageSim();
    const p = sim.player;
    activate(sim, p.id);
    setClock(sim, DEPART_EAST - 0.5);
    placeOnDeck(p, 1.5, 0.8);
    for (let i = 0; i < Math.round(1 / DT); i++) sim.tick();

    expect(p.ferryRide).toBeTruthy();
    expect(wearsForm(p)).toBe(false);
  });
});

describe('Ember Form while carrying freight', () => {
  const quest = WORLD_QUESTS_BY_ID.wq_eastbrook_bandits;

  /** A mage standing at the delivery quest's crate pile, quest active. */
  function mageAtFreight(): { sim: Sim; pickup: Entity } {
    const sim = new Sim({ seed: 424, playerClass: 'mage', autoEquip: true });
    sim.setPlayerLevel(Math.max(quest.minLevel, 11));
    sim.utcDay = '2026-08-31';
    sim.resetDay = '2026-08-31';
    const p = sim.player;
    p.pos.x = quest.area.x;
    p.pos.z = quest.area.z;
    p.pos.y = terrainHeight(p.pos.x, p.pos.z, sim.cfg.seed);
    p.prevPos = { ...p.pos };
    sim.tick();
    if (quest.objective.type !== 'delivery') throw new Error('Missing delivery fixture');
    const objective = quest.objective;
    const pickup = must(
      [...sim.entities.values()].find((e) => e.objectItemId === objective.pickupObjectItemId),
      'freight pickup',
    );
    return { sim, pickup };
  }

  it('takes Ember Form off when freight is picked up, like a mount', () => {
    const { sim, pickup } = mageAtFreight();
    const p = sim.player;
    activate(sim, p.id);
    p.pos = { ...pickup.pos };

    expect(sim.pickUpObject(pickup.id)).toBe(true);

    expect(hasWorldQuestDeliveryCargo(p)).toBe(true);
    expect(wearsForm(p)).toBe(false);
  });

  it('refuses to cast Ember Form while carrying freight', () => {
    const { sim, pickup } = mageAtFreight();
    const p = sim.player;
    p.pos = { ...pickup.pos };
    expect(sim.pickUpObject(pickup.id)).toBe(true);
    p.inCombat = false;
    p.resource = p.maxResource;
    sim.drainEvents();

    sim.castAbility(FORM_ID);

    expect(p.castingAbility).toBeNull();
    expect(wearsForm(p)).toBe(false);
    expect(errorTexts(sim.drainEvents())).toContain(FREIGHT_MSG);
  });
});
