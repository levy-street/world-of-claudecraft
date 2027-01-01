// The Muster Grapnel inside rifts and delves (player report: "doesn't work sometimes,
// in a rift was where we noticed"). Two separate faults met there: the instance-wall
// check knew only dungeon slots, so every throw in a rift or a delve was refused as out
// of range; and a haul armed on a rift's raised deck kept the deck's Y lift, which the
// movement step strips, so its first tick read as an outside relocation and dropped it.
import { describe, expect, it } from 'vitest';
import { trinketCooldownKey } from '../src/sim/content/trinkets';
import { arenaOrigin, riftInstanceOrigin } from '../src/sim/data';
import { devHoardDestination, enterDevHoard } from '../src/sim/dev/hoard_travel';
import { RIFT_RANK_BASE_LEVEL } from '../src/sim/rift/ranks';
import { generateRiftFloor, riftLiftAt } from '../src/sim/rift/rift_gen';
import { riftInstanceAtPos } from '../src/sim/rift/runs';
import type { RiftInstance } from '../src/sim/rift/types';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';

const COOLDOWN = trinketCooldownKey('muster_grapnel');

function party() {
  const sim = new Sim({
    seed: 4242,
    playerClass: 'priest',
    autoEquip: true,
    noPlayer: true,
    devCommands: true,
  });
  const healer = sim.addPlayer('priest', 'Healer');
  const ally = sim.addPlayer('warrior', 'Tank');
  for (const pid of [healer, ally]) {
    sim.setPlayerLevel(20, pid);
    sim.chat('/dev god', pid);
  }
  sim.partyInvite(ally, healer);
  sim.partyAccept(ally);
  sim.addItem('muster_grapnel', 1, healer);
  sim.equipItem('muster_grapnel', healer);
  const h = sim.entities.get(healer) as Entity;
  const a = sim.entities.get(ally) as Entity;
  h.cooldowns.delete(COOLDOWN);
  return { sim, h, a };
}

function place(sim: Sim, e: Entity, x: number, z: number): void {
  e.pos = sim.ctx.groundPos(x, z);
  e.prevPos = { ...e.pos };
}

function throwAt(sim: Sim, h: Entity, a: Entity): string[] {
  sim.drainEvents();
  sim.targetEntity(a.id, h.id);
  sim.useItem('muster_grapnel', h.id);
  return sim.drainEvents().flatMap((e) => (e.type === 'error' ? [e.text] : []));
}

function gap(a: Entity, b: Entity): number {
  return Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
}

/** Let the flight play out; true when it was ever seen in the air. */
function fly(sim: Sim, a: Entity): boolean {
  let airborne = false;
  for (let t = 0; t < 20; t++) {
    sim.tick();
    if (a.leap) airborne = true;
  }
  return airborne;
}

/** Both party members in one rift room that has a raised deck, its mobs dead. */
function riftRoom() {
  const { sim, h, a } = party();
  const destination = devHoardDestination(
    'mushroom',
    'rare',
    (seed) => generateRiftFloor(seed, RIFT_RANK_BASE_LEVEL.B, 0).platform !== null,
  );
  if (!destination) throw new Error('no raised room in the search');
  enterDevHoard(sim.ctx, h.id, destination);
  const inst = riftInstanceAtPos(sim.ctx, h.pos);
  if (!inst) throw new Error('missing room');
  for (const id of [...inst.mobIds, ...(inst.bossId === null ? [] : [inst.bossId])]) {
    const mob = sim.entities.get(id);
    if (mob && !mob.dead) sim.ctx.handleDeath(mob, h);
  }
  inst.memberIds.add(a.id);
  const floor = generateRiftFloor(inst.seed, inst.baseLevel, inst.floorIndex);
  const platform = floor.platform;
  if (!platform) throw new Error('no platform');
  const origin = riftInstanceOrigin(inst.slot, inst.floorIndex);
  /** Stand both at room-local z and let one tick seat the deck lift. */
  const stand = (healerZ: number, allyZ: number) => {
    place(sim, h, origin.x, origin.z + healerZ);
    place(sim, a, origin.x, origin.z + allyZ);
    sim.tick();
  };
  const lift = (e: Entity) => riftLiftAt(floor, e.pos.x - origin.x, e.pos.z - origin.z);
  return { sim, h, a, inst, platform, stand, lift };
}

function expectHauled(sim: Sim, h: Entity, a: Entity): void {
  const before = gap(h, a);
  expect(before).toBeGreaterThan(5);
  expect(throwAt(sim, h, a)).toEqual([]);
  expect(a.leap?.abilityId).toBe('trinket_muster_grapnel');
  expect(fly(sim, a)).toBe(true);
  expect(a.leap ?? null).toBeNull();
  expect(gap(h, a)).toBeLessThan(3);
}

describe('Muster Grapnel in a rift', () => {
  it('hauls an ally across the flat floor', () => {
    const { sim, h, a, platform, stand, lift } = riftRoom();
    stand(platform.rampZ0 - 12, platform.rampZ0 - 3);
    expect(lift(a)).toBe(0);
    expectHauled(sim, h, a);
  });

  it('hauls an ally standing on the raised deck, landing at deck height with the heal', () => {
    const { sim, h, a, platform, stand, lift } = riftRoom();
    stand(platform.rampZ1 + 3, platform.rampZ1 + 12);
    expect(lift(a)).toBeGreaterThan(0.3);
    a.hp = 1;
    expectHauled(sim, h, a);
    expect(a.hp).toBeGreaterThan(100);
    expect(a.pos.y).toBeCloseTo(sim.ctx.groundPos(a.pos.x, a.pos.z).y + lift(a), 2);
  });

  it('hauls an ally down off the deck and up onto it', () => {
    for (const up of [false, true]) {
      const { sim, h, a, platform, stand, lift } = riftRoom();
      const floorZ = platform.rampZ0 - 4;
      const deckZ = platform.rampZ1 + 4;
      stand(up ? deckZ : floorZ, up ? floorZ : deckZ);
      expect(lift(a) > 0).toBe(!up);
      expectHauled(sim, h, a);
      expect(lift(a) > 0).toBe(up);
      expect(a.pos.y).toBeCloseTo(sim.ctx.groundPos(a.pos.x, a.pos.z).y + lift(a), 2);
    }
  });

  it('still refuses a room no live rift claims', () => {
    const { sim, h, a, inst, platform, stand } = riftRoom();
    stand(platform.rampZ0 - 12, platform.rampZ0 - 3);
    const key = inst.partyKey;
    (inst as RiftInstance).partyKey = null;
    expect(throwAt(sim, h, a)).toEqual(['Out of range.']);
    expect(a.leap ?? null).toBeNull();
    expect(h.cooldowns.get(COOLDOWN) ?? 0).toBe(0);
    inst.partyKey = key;
    expect(throwAt(sim, h, a)).toEqual([]);
  });
});

describe('Muster Grapnel in the other instances', () => {
  it('hauls a duo partner inside one delve run', () => {
    const { sim, h, a } = party();
    sim.enterDelve('collapsed_reliquary', 'normal', h.id);
    const run = sim.ctx.delveRunForPlayer(h.id);
    if (!run) throw new Error('no delve run');
    place(sim, h, run.origin.x, h.pos.z);
    place(sim, a, run.origin.x, h.pos.z + 9);
    expect(sim.ctx.delveRunForPlayer(a.id)).toBe(run);
    expectHauled(sim, h, a);
  });

  it('stays refused on the arena floor', () => {
    const { sim, h, a } = party();
    const arena = arenaOrigin(0);
    place(sim, h, arena.x, arena.z);
    place(sim, a, arena.x + 8, arena.z);
    expect(throwAt(sim, h, a)).toEqual(['Out of range.']);
    expect(a.leap ?? null).toBeNull();
  });
});
