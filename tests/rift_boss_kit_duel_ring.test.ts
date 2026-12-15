// Durgan's duel ring goes out of reach of his own splash (2026-12-13 bot
// test: with the ring 10 yd beside him, a duelist at 10.2 yd died to his
// Sweeping Arc mid-bout). The pure rule (placement.ts duelRingSpot) is pinned
// on fake rooms; the real boss rooms are pinned through a forced duel.
import { describe, expect, it } from 'vitest';
import { RIFT_KIT_TUNING } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { MOBS } from '../src/sim/data';
import { duelRingSpot, type FloorProbe, type Pt } from '../src/sim/rift/rift_boss_kit/placement';
import type { RiftInstance } from '../src/sim/rift/types';
import type { Entity, RiftTier } from '../src/sim/types';
import { bossFloor } from './util/rift_kit_floor';

const D = RIFT_KIT_TUNING.duel;
const HALF = D.ringRadius * 0.55;

/** A flat room: open where `inside` says so. */
function room(inside: (x: number, z: number, r: number) => boolean): FloorProbe {
  return { open: inside, lift: () => 0 };
}
const square = (h: number) => room((x, z, r) => Math.abs(x) + r <= h && Math.abs(z) + r <= h);

function spotsOf(c: Pt, boss: Pt): Pt[] {
  const side = Math.atan2(c.x - boss.x, c.z - boss.z) + Math.PI / 2;
  return [-1, 1].map((s) => ({
    x: c.x + Math.sin(side) * HALF * s,
    z: c.z + Math.cos(side) * HALF * s,
  }));
}
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

function opts(boss: Pt, group: Pt | null) {
  return {
    boss,
    group,
    facing: 0,
    dists: D.ringDists,
    half: HALF,
    ringRadius: D.ringRadius,
    bodyRadius: D.outsiderBody,
    minBossDist: D.ringMinBossDist,
    minGroupDist: D.ringMinGroupDist,
  };
}

describe('duelRingSpot (pure)', () => {
  it('the tuning keeps the duelists out of his Stomp and his Arc', () => {
    const def = MOBS.rift_boss_brute;
    expect(D.ringMinBossDist).toBeGreaterThan(def.stomp?.radius ?? 0);
    expect(D.ringMinGroupDist).toBeGreaterThan(def.cleave?.radius ?? 0);
    expect(Math.min(...D.ringDists)).toBeGreaterThanOrEqual(D.ringMinBossDist);
  });

  it('an open room: straight away from the group, farthest distance', () => {
    const boss = { x: 0, z: 0 };
    const group = { x: 0, z: 5 };
    const c = duelRingSpot(square(40), opts(boss, group));
    expect(c).not.toBeNull();
    const ring = c as Pt;
    expect(ring.x).toBeCloseTo(0, 5);
    expect(ring.z).toBeCloseTo(-Math.max(...D.ringDists), 5);
    for (const p of spotsOf(ring, boss)) {
      expect(dist(p, boss)).toBeGreaterThanOrEqual(D.ringMinBossDist);
      expect(dist(p, group)).toBeGreaterThanOrEqual(D.ringMinGroupDist);
    }
  });

  it('a wall behind the boss: the sweep finds a clear bearing instead', () => {
    const boss = { x: 0, z: 0 };
    const group = { x: 0, z: 5 };
    // Nothing open beyond z < -4 (the wall), plenty of room to the sides.
    const probe = room((x, z, r) => Math.abs(x) + r <= 40 && z - r >= -4 && z + r <= 40);
    const ring = duelRingSpot(probe, opts(boss, group)) as Pt;
    expect(ring).not.toBeNull();
    for (const p of spotsOf(ring, boss)) {
      expect(probe.open(p.x, p.z, D.outsiderBody)).toBe(true);
      expect(dist(p, boss)).toBeGreaterThanOrEqual(D.ringMinBossDist);
      expect(dist(p, group)).toBeGreaterThanOrEqual(D.ringMinGroupDist);
    }
  });

  it('a room too small for a clear ring: null (the caller keeps the old ring)', () => {
    expect(duelRingSpot(square(10), opts({ x: 0, z: 0 }, { x: 0, z: 3 }))).toBeNull();
  });

  it('another tier is never used', () => {
    const probe: FloorProbe = { open: () => true, lift: (_x, z) => (z < -5 ? 2 : 0) };
    const boss = { x: 0, z: 0 };
    const ring = duelRingSpot(probe, opts(boss, { x: 0, z: 5 })) as Pt;
    expect(ring).not.toBeNull();
    for (const p of [ring, ...spotsOf(ring, boss)]) expect(probe.lift(p.x, p.z)).toBe(0);
  });
});

function force(inst: RiftInstance): void {
  const st = inst.riftBossKit;
  if (!st) throw new Error('kit not running');
  for (const k of Object.keys(st.timers)) st.timers[k] = k === 'duel' ? 0.05 : 999;
  st.busy = null;
  st.spacing = 0;
}

describe('Durgan: the real ring is out of his reach', () => {
  for (const tier of ['C', 'B', 'A', 'S'] as RiftTier[]) {
    it(`rank ${tier}: both duelists clear of his Stomp and the holder's Arc`, () => {
      const { sim, inst, boss, partner } = bossFloor('rift_boss_brute', tier, {
        partner: true,
        partnerClass: 'priest',
      });
      const thirdId = sim.addPlayer('warrior', 'Holder', { autoEquip: true });
      const third = sim.entities.get(thirdId) as Entity;
      third.level = sim.player.level;
      third.gm = true;
      third.pos = { ...sim.player.pos, x: sim.player.pos.x - 2 };
      inst.memberIds.add(thirdId);
      sim.tick();
      sim.drainEvents();
      if (!inst.riftBossKit) sim.tick();
      force(inst);
      for (let i = 0; i < 20 && !inst.riftBossKit?.effects.some((e) => e.kind === 'duel'); i++) {
        sim.tick();
        sim.drainEvents();
      }
      const duel = inst.riftBossKit?.effects.find((e) => e.kind === 'duel') as
        | { aId: number; bId: number }
        | undefined;
      expect(duel).toBeDefined();
      const ids = [duel?.aId, duel?.bId];
      const duelists = [sim.player, partner as Entity, third].filter((p) => ids.includes(p.id));
      const outsiders = [sim.player, partner as Entity, third].filter((p) => !ids.includes(p.id));
      expect(duelists).toHaveLength(2);
      for (const d of duelists) {
        expect(dist(d.pos, boss.pos)).toBeGreaterThanOrEqual(D.ringMinBossDist - 0.05);
        for (const o of outsiders)
          expect(dist(d.pos, o.pos)).toBeGreaterThan(MOBS.rift_boss_brute.cleave?.radius ?? 0);
      }
    });
  }
});
