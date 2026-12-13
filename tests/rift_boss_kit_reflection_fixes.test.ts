// Playtest fixes for two ranked-rift kits (round after PR #4854's first pass):
//   - Tholaris's reflection collapse is capped on its FINAL amount, so his
//     melee's Spell Vulnerability (or any damage-taken debuff) can never lift
//     it past the non-lethal cap (rift_boss_kit/hit_hook.ts riftKitFinalHitCap);
//   - a reflection walks through the shared mob mover (walls and props stop
//     it), steps out on open floor in sight of its player, and rejoins its
//     player through a void rift when pinned with no way round;
//   - Durgan's duelists enter the ring at full health and mana, nobody else.
import { describe, expect, it } from 'vitest';
import { RIFT_KIT_NAMES, RIFT_KIT_TUNING } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { RIFT_NONLETHAL_MECHANIC_CAP_PCT } from '../src/sim/rift/ranks';
import { type FloorProbe, reflectionSpot } from '../src/sim/rift/rift_boss_kit/placement';
import { reflectionStuckClock } from '../src/sim/rift/rift_boss_kit/reflection_rules';
import { kitFloorProbe } from '../src/sim/rift/rift_boss_kit/shared';
import type { RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { RiftInstance } from '../src/sim/rift/types';
import type { Sim } from '../src/sim/sim';
import type { SimContext } from '../src/sim/sim_context';
import type { Aura, Entity, SimEvent } from '../src/sim/types';
import { bossFloor } from './util/rift_kit_floor';

const RF = RIFT_KIT_TUNING.reflections;

function sturdy(e: Entity): void {
  if (e.dead) return;
  if (e.kind === 'player' && e.maxHp < 60000) e.maxHp = 60000;
  e.hp = e.maxHp;
}

function hold(sim: Sim, sec: number, keep: Entity[] = []): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < Math.round(sec * 20); i++) {
    for (const e of keep) sturdy(e);
    out.push(...sim.tick(), ...sim.drainEvents());
  }
  return out;
}

function force(sim: Sim, inst: RiftInstance, key: string): void {
  if (!inst.riftBossKit) hold(sim, 0.05);
  const st = inst.riftBossKit;
  if (!st) throw new Error('kit not running');
  for (const k of Object.keys(st.timers)) st.timers[k] = k === key ? 0.05 : 999;
  st.busy = null;
  st.spacing = 0;
}

function summon(sim: Sim, inst: RiftInstance, keep: Entity[]): SimEvent[] {
  force(sim, inst, 'reflections');
  return hold(sim, 0.2 + RF.summonSec, keep);
}

function reflectionOf(sim: Sim, owner: Entity): Entity | undefined {
  return [...sim.entities.values()].find((e) => e.riftKitReflectionOf === owner.id && !e.dead);
}

function ctxOf(sim: Sim): SimContext {
  return (sim as unknown as { ctx: SimContext }).ctx;
}

function debuff(kind: 'spellvuln' | 'vulnerability', value: number): Aura {
  return {
    id: `test_${kind}`,
    name: 'Test Debuff',
    kind,
    value,
    remaining: 60,
    duration: 60,
    sourceId: 0,
    school: 'arcane',
  } as Aura;
}

/** Run the reflection to its collapse with `auras` on the player; the event. */
function collapseWith(auras: Aura[]): {
  hit: Extract<SimEvent, { type: 'damage' }> | undefined;
  player: Entity;
} {
  const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'S', { gm: false });
  summon(sim, inst, [boss, sim.player]);
  hold(sim, RF.limitSec - 0.3, [boss, sim.player]);
  boss.riftKitHold = true;
  sim.player.auras = sim.player.auras.filter(
    (a) => a.kind !== 'spellvuln' && a.kind !== 'vulnerability' && a.kind !== 'absorb',
  );
  sim.player.auras.push(...auras);
  sim.player.maxHp = 1126;
  sim.player.hp = 1126;
  const events: SimEvent[] = [];
  for (let i = 0; i < 12; i++) events.push(...sim.tick(), ...sim.drainEvents());
  const hit = events.find(
    (e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.reflectionCollapse,
  ) as Extract<SimEvent, { type: 'damage' }> | undefined;
  return { hit, player: sim.player };
}

describe('Tholaris: the collapse cap holds after every damage-taken amp', () => {
  const cap = Math.floor(1126 * RIFT_NONLETHAL_MECHANIC_CAP_PCT);

  it("with his melee's 20% Spell Vulnerability it still lands at most the cap", () => {
    const { hit, player } = collapseWith([debuff('spellvuln', 0.2)]);
    expect(hit).toBeDefined();
    expect(hit?.amount ?? 0).toBeLessThanOrEqual(cap);
    // Still the heavy hit: the cap, not less.
    expect(hit?.amount ?? 0).toBe(cap);
    expect(player.dead).toBe(false);
    expect(player.hp).toBeGreaterThanOrEqual(1126 - cap);
  });

  it('with stacked damage-taken debuffs too', () => {
    const { hit, player } = collapseWith([debuff('spellvuln', 0.2), debuff('vulnerability', 0.3)]);
    expect(hit?.amount ?? 0).toBeLessThanOrEqual(cap);
    expect(player.dead).toBe(false);
  });

  it("caps only the collapse: the reflection's copied attacks keep their amps", () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'S', { gm: false });
    summon(sim, inst, [boss, sim.player]);
    const r = reflectionOf(sim, sim.player) as Entity;
    sim.player.auras.push(debuff('spellvuln', 0.5));
    sim.player.maxHp = 1000;
    sim.player.hp = 1000;
    const dealt = sim.dealDamage(r, sim.player, 800, false, 'arcane', 'Mirrored Blow', 'hit');
    expect(dealt).toBeGreaterThan(900);
  });
});

/** A blocked spot in the boss room with open floor `side` yards either side of
 *  it along x, on one flat tier; the wall a reflection must walk round. */
function wallInRoom(
  probe: FloorProbe,
  boss: Entity,
  side: number,
): { wall: { x: number; z: number }; a: { x: number; z: number }; b: { x: number; z: number } } {
  for (let rad = 4; rad < 40; rad += 1) {
    for (let k = 0; k < 48; k++) {
      const ang = (k / 48) * Math.PI * 2;
      const x = boss.pos.x + Math.sin(ang) * rad;
      const z = boss.pos.z + Math.cos(ang) * rad;
      if (probe.open(x, z, 0.3)) continue;
      const a = { x: x - side, z };
      const b = { x: x + side, z };
      if (!probe.open(a.x, a.z, 1) || !probe.open(b.x, b.z, 1)) continue;
      const lift = probe.lift(a.x, a.z);
      if (Math.abs(probe.lift(b.x, b.z) - lift) > 0.05) continue;
      return { wall: { x, z }, a, b };
    }
  }
  throw new Error('no wall in the room');
}

describe('Tholaris: a reflection walks, it never passes through walls or props', () => {
  it('a collider between it and its player: no step ever crosses it', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'B');
    summon(sim, inst, [boss, sim.player]);
    boss.riftKitHold = true;
    const r = reflectionOf(sim, sim.player) as Entity;
    const probe = kitFloorProbe(ctxOf(sim), inst);
    const { a, b } = wallInRoom(probe, boss, 4);
    // Player on one side, reflection on the other, the collider between.
    const pa = sim.groundPos(a.x, a.z);
    const pb = sim.groundPos(b.x, b.z);
    sim.player.pos = { ...pa };
    sim.player.prevPos = { ...pa };
    r.pos = { ...pb };
    r.prevPos = { ...pb };
    // Straight line blocked: the old glide went right through here.
    let blockedLine = false;
    for (let i = 1; i < 20; i++) {
      const t = i / 20;
      if (!probe.open(pb.x + (pa.x - pb.x) * t, pb.z + (pa.z - pb.z) * t, 0.3)) blockedLine = true;
    }
    expect(blockedLine).toBe(true);
    let rejoined = 0;
    let walked = 0;
    for (let tick = 0; tick < 20 * 8; tick++) {
      for (const e of [boss, sim.player]) sturdy(e);
      sim.player.pos = { ...pa };
      const from = { x: r.pos.x, z: r.pos.z };
      const events = [...sim.tick(), ...sim.drainEvents()];
      if (!sim.entities.has(r.id)) break;
      const to = { x: r.pos.x, z: r.pos.z };
      const step = Math.hypot(to.x - from.x, to.z - from.z);
      if (step > RF.moveSpeed * 0.05 + 0.05) {
        // Only ever a rejoin through a void rift, never a slide through.
        expect(events.some((e) => e.type === 'spellfxAt' && e.school === 'arcane')).toBe(true);
        rejoined++;
        continue;
      }
      if (step > 0) walked++;
      // Every walked step stays on open floor (sampled along the step).
      for (let i = 0; i <= 4; i++) {
        const x = from.x + ((to.x - from.x) * i) / 4;
        const z = from.z + ((to.z - from.z) * i) / 4;
        expect(probe.open(x, z, 0.1), `tick ${tick} at ${x.toFixed(2)},${z.toFixed(2)}`).toBe(true);
      }
    }
    expect(walked + rejoined).toBeGreaterThan(0);
  });

  it('pinned with no way round, it rejoins its player through a void rift', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'B');
    summon(sim, inst, [boss, sim.player]);
    boss.riftKitHold = true;
    const r = reflectionOf(sim, sim.player) as Entity;
    const ctx = ctxOf(sim);
    // A wall it can find no way round: the mover never gets it a step nearer.
    ctx.moveToward = () => false;
    const away = sim.groundPos(sim.player.pos.x + 12, sim.player.pos.z);
    r.pos = { ...away };
    r.prevPos = { ...away };
    const before = hold(sim, RF.stuckSec - 0.3, [boss, sim.player]);
    expect(Math.hypot(r.pos.x - away.x, r.pos.z - away.z)).toBeLessThan(1e-6);
    expect(before.some((e) => e.type === 'spellfxAt')).toBe(false);
    const events = hold(sim, 0.5, [boss, sim.player]);
    const d = Math.hypot(r.pos.x - sim.player.pos.x, r.pos.z - sim.player.pos.z);
    expect(d).toBeLessThanOrEqual(RF.spawnDist + 0.01);
    // The void rift at both ends: where it sank and where it stepped out.
    const rifts = events.filter((e) => e.type === 'spellfxAt' && e.fx === 'nova');
    expect(rifts.length).toBeGreaterThanOrEqual(2);
    // Out on open floor, in sight of its player.
    const probe = kitFloorProbe(ctx, inst);
    expect(probe.open(r.pos.x, r.pos.z, 0.6)).toBe(true);
    expect(ctx.hasLineOfSight(r, sim.player)).toBe(true);
  });

  it('steps out on open floor with a clear line to its player', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'A');
    summon(sim, inst, [boss, sim.player]);
    const r = reflectionOf(sim, sim.player) as Entity;
    const ctx = ctxOf(sim);
    const probe = kitFloorProbe(ctx, inst);
    const view = inst.riftBossKit?.effects.find(
      (e): e is Extract<RiftKitEffectView, { kind: 'reflection' }> => e.kind === 'reflection',
    );
    expect(view).toBeDefined();
    expect(probe.open(r.pos.x, r.pos.z, 0.6)).toBe(true);
    expect(ctx.hasLineOfSight(r, sim.player)).toBe(true);
  });

  it('is deterministic: the same seed walks the same path round the wall', () => {
    const stream = (): string => {
      const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'B');
      summon(sim, inst, [boss, sim.player]);
      boss.riftKitHold = true;
      const r = reflectionOf(sim, sim.player) as Entity;
      const { a, b } = wallInRoom(kitFloorProbe(ctxOf(sim), inst), boss, 4);
      sim.player.pos = sim.groundPos(a.x, a.z);
      r.pos = sim.groundPos(b.x, b.z);
      r.prevPos = { ...r.pos };
      const path: string[] = [];
      for (let i = 0; i < 20 * 5; i++) {
        sturdy(boss);
        sturdy(sim.player);
        sim.tick();
        sim.drainEvents();
        path.push(`${r.pos.x.toFixed(4)},${r.pos.z.toFixed(4)}`);
      }
      return path.join(';');
    };
    const one = stream();
    expect(stream()).toBe(one);
  });
});

describe('Tholaris: where a reflection steps out (the line to its player)', () => {
  /** A flat room, half-size 15 x 10 on (100, 50), with a thin wall at x 101.2 to 101.6. */
  const walled: FloorProbe = {
    open: (x, z, r) =>
      Math.abs(x - 100) <= 15 - r &&
      Math.abs(z - 50) <= 10 - r &&
      !(x + r >= 101.2 && x - r <= 101.6),
    lift: () => 0,
  };

  it('never behind a wall from its player, even when the spot itself is open', () => {
    const player = { x: 100, z: 50 };
    const at = reflectionSpot(walled, player, { x: 100, z: 44 }, 3, 0.6);
    // The preferred side (x 103) is open floor, but across the wall.
    expect(walled.open(103, 50, 0.6)).toBe(true);
    expect(at.x).toBeLessThan(101.2);
    expect(walled.open(at.x, at.z, 0.6)).toBe(true);
  });

  it('a spot inside a prop or out of the room falls back to the nearest valid one', () => {
    // Only a small pocket of open floor round the player.
    const pocket: FloorProbe = {
      open: (x, z, r) => Math.hypot(x - 100, z - 50) + r <= 2.2,
      lift: () => 0,
    };
    const player = { x: 100, z: 50 };
    const at = reflectionSpot(pocket, player, { x: 100, z: 44 }, 3, 0.6);
    expect(at).not.toEqual(player);
    expect(pocket.open(at.x, at.z, 0.6)).toBe(true);
    expect(Math.hypot(at.x - 100, at.z - 50)).toBeLessThan(3);
  });

  it('the stuck clock runs only while it is out of reach and no nearer', () => {
    let c = { stuck: 0, bestDist: 10 };
    c = reflectionStuckClock(c, 10, false, 0.5, 0.05);
    expect(c.stuck).toBeCloseTo(0.05, 6);
    c = reflectionStuckClock(c, 9.8, false, 0.5, 0.05);
    expect(c.stuck).toBeCloseTo(0.1, 6);
    c = reflectionStuckClock(c, 9.4, false, 0.5, 0.05);
    expect(c).toEqual({ stuck: 0, bestDist: 9.4 });
    c = reflectionStuckClock({ stuck: 2, bestDist: 5 }, 8, true, 0.5, 0.05);
    expect(c).toEqual({ stuck: 0, bestDist: 8 });
  });
});

describe('Durgan: the duelists enter the ring fresh', () => {
  it('both duelists at full health and mana; a third player untouched', () => {
    const { sim, inst, partner } = bossFloor('rift_boss_brute', 'B', {
      partner: true,
      partnerClass: 'mage',
    });
    const thirdId = sim.addPlayer('priest', 'Third', { autoEquip: true });
    const third = sim.entities.get(thirdId) as Entity;
    third.level = sim.player.level;
    third.gm = true;
    third.pos = { ...sim.player.pos, x: sim.player.pos.x - 2 };
    inst.memberIds.add(thirdId);
    sim.tick();
    sim.drainEvents();
    force(sim, inst, 'duel');
    const all = [sim.player, partner as Entity, third];
    for (const p of all) {
      p.hp = Math.round(p.maxHp * 0.3);
      if (p.resourceType === 'mana') p.resource = Math.round(p.maxResource * 0.1);
    }
    const lowHp = new Map(all.map((p) => [p.id, p.hp]));
    const lowMana = new Map(all.map((p) => [p.id, p.resource]));
    sim.tick();
    sim.drainEvents();
    const duel = inst.riftBossKit?.effects.find((e) => e.kind === 'duel') as
      | Extract<RiftKitEffectView, { kind: 'duel' }>
      | undefined;
    expect(duel).toBeDefined();
    if (!duel) return;
    const duelists = new Set([duel.aId, duel.bId]);
    for (const p of all) {
      if (duelists.has(p.id)) {
        expect(p.hp, p.name).toBe(p.maxHp);
        if (p.resourceType === 'mana') expect(p.resource, p.name).toBe(p.maxResource);
      } else {
        // Nobody else is topped up (a tick of regen at most).
        expect(p.hp, p.name).toBeLessThan(p.maxHp * 0.35);
        expect(p.hp).toBeGreaterThanOrEqual((lowHp.get(p.id) ?? 0) - 1);
        if (p.resourceType === 'mana')
          expect(p.resource, p.name).toBeLessThan((lowMana.get(p.id) ?? 0) + p.maxResource * 0.05);
      }
    }
    // A mana duelist is in the pair for this seed or not; rage stays as it was.
    const warrior = all.find((p) => p.resourceType === 'rage');
    if (warrior && duelists.has(warrior.id)) expect(warrior.resource).toBe(lowMana.get(warrior.id));
  });
});
