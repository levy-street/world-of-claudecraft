// The Muster Grapnel inside rifts and delves (player report: "doesn't work sometimes,
// in a rift was where we noticed"). Two separate faults met there: the instance-wall
// check knew only dungeon slots, so every throw in a rift or a delve was refused as out
// of range; and a haul armed on a rift's raised deck kept the deck's Y lift, which the
// movement step strips, so its first tick read as an outside relocation and dropped it.
import { describe, expect, it } from 'vitest';
import { trinketCooldownKey } from '../src/sim/content/trinkets';
import { arenaOrigin, DUNGEONS, instanceOrigin, riftInstanceOrigin } from '../src/sim/data';
import { devHoardDestination, enterDevHoard } from '../src/sim/dev/hoard_travel';
import { shareInstanceSpace } from '../src/sim/instances/shared_instance';
import { RIFT_RANK_BASE_LEVEL } from '../src/sim/rift/ranks';
import { generateRiftFloor, riftLiftAt } from '../src/sim/rift/rift_gen';
import { riftInstanceAtPos } from '../src/sim/rift/runs';
import type { RiftFloorPlan, RiftInstance } from '../src/sim/rift/types';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';

const COOLDOWN = trinketCooldownKey('muster_grapnel');

function party(seed = 4242) {
  const sim = new Sim({
    seed,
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
  expect(h.cooldowns.get(COOLDOWN) ?? 0).toBeGreaterThan(80);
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

/** Both party members on the first generated floor that `has` the feature, mobs dead. */
function floorWith(has: (floor: RiftFloorPlan) => boolean, baseLevel = 20) {
  const { sim, h, a } = party();
  let seed = 1;
  while (!has(generateRiftFloor(seed, baseLevel, 0))) {
    if (++seed > 2000) throw new Error('no such floor in the search');
  }
  sim.enterRift(seed, baseLevel, h.id);
  const inst = riftInstanceAtPos(sim.ctx, h.pos);
  if (!inst) throw new Error('missing room');
  for (const id of inst.mobIds) {
    const mob = sim.entities.get(id);
    if (mob && !mob.dead) sim.ctx.handleDeath(mob, h);
  }
  inst.memberIds.add(a.id);
  const floor = generateRiftFloor(inst.seed, inst.baseLevel, inst.floorIndex);
  return { sim, h, a, inst, floor, origin: riftInstanceOrigin(inst.slot, inst.floorIndex) };
}

describe('Muster Grapnel past the rift hazards', () => {
  const WAYS_OUT = ['beaconId', 'exitId', 'descentId'] as const;
  it.each(WAYS_OUT)('never throws an ally through the %s, in flight or on landing', (way) => {
    // Facing 0 lands the ally on the thrower's far side; PI would land on the beacon.
    for (const facing of [0, Math.PI]) {
      const { sim, h, a, inst } = floorWith((f) => !f.iceZone && !f.gate);
      const beacon = sim.entities.get(inst.beaconId ?? -1);
      if (!beacon) throw new Error('no beacon');
      // The one object stands in for each way off the floor.
      inst.beaconId = null;
      inst[way] = beacon.id;
      inst.descentOpen = way === 'descentId';
      const floorIndex = inst.floorIndex;
      place(sim, h, beacon.pos.x + 2.6, beacon.pos.z);
      place(sim, a, beacon.pos.x - 5, beacon.pos.z);
      h.facing = facing;
      a.hp = 1;
      expectHauled(sim, h, a);
      expect(a.hp).toBeGreaterThan(100);
      expect(riftInstanceAtPos(sim.ctx, a.pos)).toBe(inst);
      expect(inst.floorIndex).toBe(floorIndex);
    }
  });

  it('heals an ally hauled to a thrower pressed against a closed gate', () => {
    const { sim, h, a, inst, floor, origin } = floorWith((f) => f.gate !== null && !f.iceZone);
    const gate = floor.gate;
    if (!gate) throw new Error('no gate');
    expect(inst.gateOpen).toBe(false);
    const face = origin.z + gate.z - gate.hd - 0.6;
    const laneX = origin.x + gate.x + 3; // clear of the props on the centre line
    place(sim, h, laneX, face);
    place(sim, a, laneX, face - 6);
    h.facing = 0;
    a.hp = 1;
    expectHauled(sim, h, a);
    expect(a.hp).toBeGreaterThan(100);
    expect(a.pos.z).toBeLessThan(origin.z + gate.z - gate.hd);
  });

  it('carries an ally over S-rank lava alive, whenever its burn ticks', () => {
    const { sim, h, a, floor, origin } = floorWith(
      (f) => f.hazards.length > 0 && !f.iceZone && !f.gate && f.rollers.length === 0,
      RIFT_RANK_BASE_LEVEL.S,
    );
    a.devGod = false; // the burn must be able to kill
    const lava = floor.hazards[0];
    const x = origin.x + lava.x;
    const south = origin.z + lava.z - (lava.rz ?? lava.r) - 2;
    const north = origin.z + lava.z + (lava.rz ?? lava.r) + 2;
    for (let offset = 0; offset < 20; offset++) {
      place(sim, h, x, south);
      place(sim, a, x, north);
      h.facing = Math.PI;
      h.cooldowns.delete(COOLDOWN);
      expect(throwAt(sim, h, a)).toEqual([]);
      expect(fly(sim, a)).toBe(true);
      expect(a.dead, `offset ${offset}`).toBe(false);
      sim.tick();
    }
    place(sim, a, x, (south + north) / 2);
    for (let t = 0; t < 20; t++) sim.tick();
    expect(a.dead, 'standing in it still kills').toBe(true);
  });

  it('carries an ally over a rolling boulder that would have bowled them aside', () => {
    const { sim, h, a, inst, floor, origin } = floorWith((f) => f.rollers.length > 0);
    const boulder = sim.entities.get(inst.rollerIds[0]);
    const lane = floor.rollers[0];
    if (!boulder) throw new Error('no boulder');
    const z = origin.z + (lane.z0 + lane.z1) / 2;
    boulder.pos = sim.ctx.groundPos(origin.x + lane.x, z);
    place(sim, a, origin.x + lane.x, z);
    place(sim, h, origin.x + lane.x, z - 9);
    a.hp = 1;
    expect(throwAt(sim, h, a)).toEqual([]);
    sim.tick();
    expect(a.leap).toBeTruthy();
    expect(a.riftRollerUntil ?? 0).toBe(0);
    fly(sim, a);
    expect(a.hp).toBeGreaterThan(100);
    expect(gap(h, a)).toBeLessThan(3);
  });
});

describe('Muster Grapnel on rift ice', () => {
  function iceRoom() {
    const { sim, h, a, floor, origin } = floorWith((f) => f.iceZone !== null);
    const ice = floor.iceZone;
    if (!ice) throw new Error('no ice');
    return { sim, h, a, ice: { ...ice, x: origin.x + ice.x, z: origin.z + ice.z } };
  }

  it('lands an ally beside a thrower on or off the ice, healed and not sliding', () => {
    for (const onIce of [true, false]) {
      const { sim, h, a, ice } = iceRoom();
      const south = ice.z - ice.hd;
      place(sim, h, ice.x, onIce ? south + 2 : south - 3);
      place(sim, a, ice.x, south + 9);
      sim.tick();
      a.hp = 1;
      expectHauled(sim, h, a);
      expect(a.hp).toBeGreaterThan(100);
      expect(a.riftSliding ?? false).toBe(false);
    }
  });

  it('pulls an ally out of a slide already under way', () => {
    for (const throwerZ of [-3, 2]) {
      const { sim, h, a, ice } = iceRoom();
      place(sim, h, ice.x, ice.z - ice.hd + throwerZ);
      place(sim, a, ice.x, ice.z - ice.hd + 9);
      a.riftSlideDirX = 0;
      a.riftSlideDirZ = 1;
      a.riftSliding = true;
      sim.tick();
      expect(a.riftSliding).toBe(true);
      expectHauled(sim, h, a);
      expect(a.riftSliding).toBe(false);
      expect(a.riftSlideDirZ).toBe(0);
    }
  });
});

describe('Muster Grapnel in the other instances', () => {
  it('still hauls an ally inside one dungeon slot', () => {
    const { sim, h, a } = party();
    sim.enterDungeon('hollow_crypt', h.id);
    sim.enterDungeon('hollow_crypt', a.id);
    place(sim, a, h.pos.x, h.pos.z + 8);
    expectHauled(sim, h, a);
  });

  it('stops at a locked delve door instead of passing through it', () => {
    let tested = false;
    for (let seed = 1; seed < 40 && !tested; seed++) {
      const { sim, h, a } = party(seed);
      sim.enterDelve('collapsed_reliquary', 'normal', h.id);
      const run = sim.ctx.delveRunForPlayer(h.id);
      const door = run?.objectIds
        .map((id) => ({ e: sim.entities.get(id), state: run.objectState[id] }))
        .find((o) => o.state?.kind === 'locked_door' && !o.state.open)?.e;
      if (!door) continue;
      tested = true;
      place(sim, h, door.pos.x, door.pos.z + 6);
      place(sim, a, door.pos.x, door.pos.z - 6);
      expect(throwAt(sim, h, a)).toEqual([]);
      expect(fly(sim, a)).toBe(true);
      expect(a.pos.z).toBeGreaterThan(door.pos.z - 4);
      expect(a.pos.z).toBeLessThan(door.pos.z);
    }
    expect(tested).toBe(true);
  });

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

  it('tells two claims of one kind apart, and inside from outside', () => {
    const { sim, h, a } = party();
    const outside = { ...a.pos };
    const same = () => shareInstanceSpace(sim.ctx, h, a);
    expect(same()).toBe(true);

    const [first, second] = sim.riftInstances;
    first.partyKey = 'one';
    second.partyKey = 'two';
    const at = (e: Entity, o: { x: number; z: number }) => place(sim, e, o.x, o.z);
    at(h, riftInstanceOrigin(first.slot, first.floorIndex));
    at(a, riftInstanceOrigin(first.slot, first.floorIndex));
    expect(same()).toBe(true);
    at(a, riftInstanceOrigin(second.slot, second.floorIndex));
    expect(same()).toBe(false);

    at(h, instanceOrigin(DUNGEONS.hollow_crypt.index, 0));
    at(a, instanceOrigin(DUNGEONS.hollow_crypt.index, 0));
    expect(same()).toBe(true);
    at(a, instanceOrigin(DUNGEONS.hollow_crypt.index, 1));
    expect(same()).toBe(false);
    at(a, outside);
    expect(same()).toBe(false);

    const stranger = sim.entities.get(sim.addPlayer('rogue', 'Stranger')) as Entity;
    sim.setPlayerLevel(20, stranger.id);
    at(h, outside);
    sim.enterDelve('collapsed_reliquary', 'normal', h.id);
    sim.enterDelve('collapsed_reliquary', 'normal', stranger.id);
    expect(sim.ctx.delveRunForPlayer(h.id)).not.toBeNull();
    expect(sim.ctx.delveRunForPlayer(stranger.id)).not.toBeNull();
    expect(shareInstanceSpace(sim.ctx, h, stranger)).toBe(false);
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
