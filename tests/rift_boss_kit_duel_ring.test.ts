// Durgan's duel ring goes out of reach of his own splash (2026-12-13 bot
// test: with the ring 10 yd beside him, a duelist at 10.2 yd died to his
// Sweeping Arc mid-bout). The pure rule (placement.ts duelRingSpot) is pinned
// on fake rooms; the real boss rooms are pinned through a forced duel.
import { describe, expect, it } from 'vitest';
import { RIFT_KIT_TUNING } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { MOBS } from '../src/sim/data';
import {
  clearToward,
  duelRingFallback,
  duelRingSpot,
  type FloorProbe,
  type Pt,
} from '../src/sim/rift/rift_boss_kit/placement';
import { kitFloorProbe } from '../src/sim/rift/rift_boss_kit/shared';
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

function fallbackOpts(boss: Pt, group: Pt | null) {
  return {
    boss,
    group,
    facing: 0,
    offset: D.ringOffset,
    ringRadius: D.ringRadius,
    bodyRadius: D.outsiderBody,
  };
}

/** Open everywhere except a one yard thick wall round a square room: like the
 *  real probe, the ground outside the wall reads as open. */
const walled = (h: number) =>
  room((x, z, r) => {
    const m = Math.max(Math.abs(x), Math.abs(z));
    return m + r <= h || m - r >= h + 1;
  });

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

  it('a room too small for a clear ring: null (the caller uses the fallback)', () => {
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

describe('the ring stays inside the walls (pure)', () => {
  it('open ground beyond a wall is never a ring spot', () => {
    const boss = { x: 0, z: -10 };
    const ring = duelRingSpot(walled(18), opts(boss, { x: 0, z: -5 })) as Pt;
    expect(ring).not.toBeNull();
    // Every point of the ring, with a body thrown out against it, is in the room.
    const rim = D.ringRadius + D.outsiderBody;
    expect(Math.max(Math.abs(ring.x), Math.abs(ring.z)) + rim).toBeLessThanOrEqual(18);
  });

  it('a small walled room: no clear spot, and the fallback is still inside', () => {
    const boss = { x: 0, z: -4 };
    const group = { x: 0, z: -7 };
    const probe = walled(9);
    expect(duelRingSpot(probe, opts(boss, group))).toBeNull();
    const c = duelRingFallback(probe, fallbackOpts(boss, group));
    const rim = D.ringRadius + D.outsiderBody;
    expect(Math.max(Math.abs(c.x), Math.abs(c.z)) + rim).toBeLessThanOrEqual(9);
  });

  it('the fallback goes toward the group when that side is open', () => {
    const c = duelRingFallback(square(40), fallbackOpts({ x: 0, z: 0 }, { x: 0, z: 20 }));
    expect(c.x).toBeCloseTo(0, 5);
    expect(c.z).toBeCloseTo(D.ringOffset, 5);
    const f = duelRingFallback(square(40), {
      ...fallbackOpts({ x: 0, z: 0 }, null),
      facing: Math.PI / 2,
    });
    expect(f.x).toBeCloseTo(D.ringOffset, 5);
  });

  it('nowhere fits a ring: the boss own spot, never past a wall', () => {
    const boss = { x: 0.5, z: 0 };
    expect(duelRingFallback(walled(3), fallbackOpts(boss, { x: 0, z: 2 }))).toEqual(boss);
  });

  it('a forced move stops at a wall or a step, and is whole on open floor', () => {
    const from = { x: 0, z: 0 };
    const stopped = clearToward(walled(3), from, { x: 8, z: 0 }, 0.6);
    expect(stopped.x).toBeGreaterThan(1.5);
    expect(stopped.x).toBeLessThanOrEqual(2.4);
    expect(clearToward(square(40), from, { x: 8, z: 0 }, 0.6)).toEqual({ x: 8, z: 0 });
    const step: FloorProbe = { open: () => true, lift: (x) => (x > 4 ? 2 : 0) };
    expect(clearToward(step, from, { x: 8, z: 0 }, 0.6).x).toBeLessThanOrEqual(4);
    // A staircase (0.25 up per yard, the raised sanctum's slope) is walked.
    const stairs: FloorProbe = { open: () => true, lift: (x) => x * 0.25 };
    expect(clearToward(stairs, from, { x: 8, z: 0 }, 0.6)).toEqual({ x: 8, z: 0 });
  });

  it('him on a staircase: the ring still goes a full offset away', () => {
    const stairs: FloorProbe = { open: () => true, lift: (_x, z) => z * 0.25 };
    const boss = { x: 0, z: 0 };
    const c = duelRingFallback(stairs, fallbackOpts(boss, { x: 0, z: 5 }));
    expect(dist(c, boss)).toBeCloseTo(D.ringOffset, 5);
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

/** Every half-yard cell a body can WALK to from `start` (a flood fill over the
 *  live room), as a membership test: independent of the placement rules. */
function walkableFrom(probe: FloorProbe, start: Pt): { cells: Pt[]; has: (p: Pt) => boolean } {
  const S = 0.5;
  const key = (i: number, j: number) => `${i},${j}`;
  const seen = new Set<string>([key(0, 0)]);
  const queue: [number, number][] = [[0, 0]];
  const cells: Pt[] = [];
  for (let at = queue.pop(); at; at = queue.pop()) {
    const [i, j] = at;
    cells.push({ x: start.x + i * S, z: start.z + j * S });
    for (const [n, m] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      if (seen.has(key(n, m)) || Math.abs(m * S) > 45) continue;
      if (!probe.open(start.x + n * S, start.z + m * S, 0.5)) continue;
      seen.add(key(n, m));
      queue.push([n, m]);
    }
  }
  const has = (p: Pt) => {
    const i = Math.round((p.x - start.x) / S);
    const j = Math.round((p.z - start.z) / S);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) if (seen.has(key(i + a, j + b))) return true;
    return false;
  };
  return { cells, has };
}

describe('Durgan: nobody is thrown out of the real room', () => {
  for (const raised of [false, true]) {
    it(`${raised ? 'raised' : 'flat'} floor: a ring from anywhere he stands is walkable`, () => {
      const { sim, inst, boss } = bossFloor('rift_boss_brute', 'C', { raised });
      const probe = kitFloorProbe(sim.ctx, inst);
      const walk = walkableFrom(probe, boss.pos);
      let tried = 0;
      let onHisFeet = 0;
      const outside: string[] = [];
      for (const b of walk.cells) {
        const di = Math.round((b.x - boss.pos.x) * 2);
        const dj = Math.round((b.z - boss.pos.z) * 2);
        if (di % 8 !== 0 || dj % 8 !== 0 || Math.abs(dj) > 50) continue;
        for (let g = 0; g < 4; g++) {
          const a = (g * Math.PI) / 2;
          const group = { x: b.x + Math.sin(a) * 4, z: b.z + Math.cos(a) * 4 };
          if (!walk.has(group)) continue;
          tried++;
          const c =
            duelRingSpot(probe, opts(b, group)) ?? duelRingFallback(probe, fallbackOpts(b, group));
          if (dist(c, b) < D.ringOffset * 0.6 - 0.01) onHisFeet++;
          for (const p of [c, ...spotsOf(c, b)]) {
            const at = clearToward(probe, c, p, D.outsiderBody);
            if (!walk.has(at)) outside.push(`boss ${di / 2},${dj / 2} group ${g}`);
          }
        }
      }
      expect(tried).toBeGreaterThan(200);
      expect(outside).toEqual([]);
      // The last resorts (a ring right beside him) stay rare: tight corners only.
      expect(onHisFeet / tried).toBeLessThan(0.03);
    });
  }

  it('a forced duel with him against the back wall keeps all three in the room', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_brute', 'C', { partner: true });
    const probe = kitFloorProbe(sim.ctx, inst);
    const walk = walkableFrom(probe, boss.pos);
    // As far back as he can stand on his own line, the group in front of him:
    // straight away from them is out through the wall.
    const back = walk.cells
      .filter((c) => Math.abs(c.x - boss.pos.x) < 0.1)
      .reduce((m, c) => (c.z > m.z ? c : m));
    const thirdId = sim.addPlayer('warrior', 'Holder', { autoEquip: true });
    const third = sim.entities.get(thirdId) as Entity;
    third.level = sim.player.level;
    third.gm = true;
    inst.memberIds.add(thirdId);
    const all = [sim.player, partner as Entity, third];
    const stand = () => {
      boss.pos = { ...boss.pos, x: back.x, z: back.z };
      all.forEach((p, i) => {
        p.pos = { ...boss.pos, x: back.x + (i - 1) * 2, z: back.z - 3 };
        p.prevPos = { ...p.pos };
      });
    };
    stand();
    sim.tick();
    if (!inst.riftBossKit) sim.tick();
    stand();
    force(inst);
    const ring = () => inst.riftBossKit?.effects.find((e) => e.kind === 'duel');
    for (let i = 0; i < 20 && !ring(); i++) sim.tick();
    const duel = ring() as { x: number; z: number; aId: number; bId: number };
    expect(duel).toBeDefined();
    const a = sim.entities.get(duel.aId) as Entity;
    const b = sim.entities.get(duel.bId) as Entity;
    const outsider = all.find((p) => p !== a && p !== b) as Entity;
    expect(dist(a.pos, b.pos)).toBeGreaterThan(HALF);
    for (let i = 0; i < 80; i++) {
      if (i === 20) {
        // A duelist blinks out past the back wall, and somebody barges in.
        a.pos = { ...a.pos, z: back.z + 6 };
        outsider.pos = { ...outsider.pos, x: duel.x + 1, z: duel.z };
      }
      sim.tick();
      sim.drainEvents();
      for (const p of all) expect(walk.has(p.pos)).toBe(true);
      for (const p of [a, b]) expect(dist(p.pos, duel)).toBeLessThanOrEqual(D.ringRadius);
      expect(dist(outsider.pos, duel)).toBeGreaterThanOrEqual(D.ringRadius);
    }
  });
});
