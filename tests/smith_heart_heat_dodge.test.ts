// The Guardian of the Heat's dodgeable damage per tier (heat_ids.ts
// HeatDodgeRules, the owner's call of 2026-11-30): Normal forgiving and
// unchanged, Heroic a failed mechanic leaves a full cloth damage dealer at
// about 10 to 20 percent, Mythic a failed mechanic kills. Measured as it LANDS
// on a cloth wearer over a REAL Sim, mechanic by mechanic, plus the pure rolls
// byte for byte against the old ones on Normal.

import { describe, expect, it } from 'vitest';
import { HEARTH_WELL } from '../src/sim/content/smith_heart_layout';
import {
  dodgeMid,
  dodgeRange,
  HEAT_DIFFICULTY,
  HEAT_NAMES,
  type HeatDifficulty,
  HEAT_TUNING as T,
} from '../src/sim/encounters/smith_heart/heat_ids';
import {
  burnRoll,
  damageMult,
  type HeatScope,
  punishMult,
  roll,
  seedMult,
  strikeRoll,
} from '../src/sim/encounters/smith_heart/heat_scope';
import { Rng } from '../src/sim/rng';
import { DT, type Entity, type SimEvent } from '../src/sim/types';
import { hitsOf } from './helpers/council_fight';
import { type HeatFight, heatFight } from './helpers/heat_fight';

/** Cloth damage dealers' raid health. The balance workbench's BiS / best live
 *  Heroic parse loadouts: Frost 1,295, Affliction 1,317, Fire 1,335,
 *  Destruction 1,377, Shadow 1,463, Demonology 1,477; the bot raid's BiS pull:
 *  Ivaline (mage) 1,395, Morvane (warlock) 1,437. */
const IVALINE = 1395;
const MORVANE = 1437;
const CLOTH_HIGH = 1477;
/** The highest tank's raid health on the workbench (Protection warrior). */
const TANK_HIGH = 2732;

const ticks = (s: number) => Math.round(s / DT);

function hold(f: HeatFight): void {
  const st = f.state();
  if (!st) throw new Error('no fight');
  st.fistTimer = 999;
  st.flareTimer = 999;
  st.seedTimer = 999;
  st.zoneTimer = 999;
  st.wheelTimer = 999;
  st.cinderTimer = 999;
  st.coalTimer = 999;
  st.brandTimer = 999;
}

/** A pulled fight on `tier` with `n` warriors (the first its tank) and a
 *  cloth damage dealer at `hp` full health on the shore, out of everything. */
function pulled(tier: HeatDifficulty, n = 2, hp = IVALINE): { f: HeatFight; cloth: Entity } {
  const f = heatFight(n, 31);
  if (tier !== 'normal') f.dev(`/dev heart heat ${tier}`);
  const pid = f.sim.addPlayer('mage', 'Ivaline');
  const cloth = f.sim.ctx.entities.get(pid) as Entity;
  f.put(cloth, HEARTH_WELL.x + HEARTH_WELL.r + 6, 2);
  expect(f.dev('/dev heart heat pull')).toBe(true);
  f.boss().threat.set(f.players[0].id, 1e6);
  f.tick(2);
  hold(f);
  cloth.maxHp = hp;
  cloth.hp = hp;
  return { f, cloth };
}

/** The first hit of `name` on the cloth in `ev`. */
function firstHit(ev: readonly SimEvent[], name: string, cloth: Entity): number {
  const hits = hitsOf(ev, name, cloth.id);
  expect(hits.length, name).toBeGreaterThanOrEqual(1);
  return hits[0];
}

type Strike = 'ring' | 'swell' | 'flare' | 'zone' | 'land' | 'splash' | 'seed';

/** Fail one dodgeable mechanic with the cloth: returns its first hit (the
 *  cloth's health left is the caller's to read). */
function fail(tier: HeatDifficulty, which: Strike, hp = IVALINE): { hit: number; cloth: Entity } {
  const { f, cloth } = pulled(tier, 2, hp);
  const W = HEARTH_WELL;
  switch (which) {
    case 'ring': {
      f.boss().hp = Math.floor(f.boss().maxHp * 0.69);
      f.tick(ticks(T.sinkSeconds + 0.1));
      const o = f.state()?.overflow;
      if (!o?.next) throw new Error('no overflow');
      // No Falling Cinder volley on top (a targeted hit, not this mechanic).
      o.boltIn = 999;
      const off = o.next.gaps[0] + Math.PI / 4;
      f.put(cloth, W.x + Math.sin(off) * 16, W.z + Math.cos(off) * 16);
      const rule = HEAT_DIFFICULTY[tier].waves[0];
      const ev = f.tick(ticks(rule.lead + (16 - T.ringStart) / rule.speed + 0.5), true);
      return { hit: firstHit(ev, HEAT_NAMES.overflow, cloth), cloth };
    }
    case 'swell': {
      const victim = f.players[1];
      const spot = { x: W.x + 16, z: 0 };
      f.put(victim, spot.x, spot.z);
      expect(f.dev('/dev heart heat fist', victim.id)).toBe(true);
      f.put(cloth, spot.x + 14, 0.5);
      const ev = f.tick(ticks(T.fistCast + 5));
      return { hit: firstHit(ev, HEAT_NAMES.swell, cloth), cloth };
    }
    case 'flare': {
      f.put(cloth, W.x + T.flareReach + 6, 0);
      const st = f.state();
      if (!st) throw new Error('no fight');
      st.flareTimer = 0.05;
      const ev = f.tick(2);
      expect(f.boss().aggroTargetId).not.toBe(cloth.id);
      return { hit: firstHit(ev, HEAT_NAMES.flare, cloth), cloth };
    }
    case 'zone': {
      f.dev('/dev heart heat phase 2');
      hold(f);
      f.put(cloth, W.x + W.r + 2, 0);
      f.dev('/dev heart heat zones');
      const ev = f.tick(ticks(T.zoneWarn + 0.05));
      return { hit: firstHit(ev, HEAT_NAMES.zone, cloth), cloth };
    }
    case 'land':
    case 'splash': {
      f.dev('/dev heart heat phase 3');
      hold(f);
      f.dev('/dev heart heat ember');
      const st = f.state();
      if (!st) throw new Error('no fight');
      const fall = st.falls[0];
      // It hunts a warrior, never the cloth (its catch kills outright).
      const quarry = f.players[1];
      fall.quarry = quarry.id;
      if (which === 'land') {
        f.put(cloth, fall.x, fall.z);
        const ev = f.tick(ticks(T.cinderFallWarn + 0.1));
        return { hit: firstHit(ev, HEAT_NAMES.cinderLand, cloth), cloth };
      }
      // The cloth stands beside the hunted player as it is caught.
      f.tick(ticks(T.cinderFallWarn + 0.1));
      const c = st.cinders[0];
      const cinder = f.sim.ctx.entities.get(c.id) as Entity;
      const q = f.local(quarry);
      f.put(cloth, q.x + 1.5, q.z);
      cinder.pos.x = quarry.pos.x + 2;
      cinder.pos.z = quarry.pos.z;
      const ev = f.tick(ticks(1), false);
      return { hit: firstHit(ev, HEAT_NAMES.cinder, cloth), cloth };
    }
    case 'seed': {
      f.dev('/dev heart heat phase 2');
      hold(f);
      // The others well out of the cloth's seed's reach.
      f.put(f.players[0], W.x + W.r + 5, -30);
      f.put(f.players[1], W.x + W.r + 5, -34);
      f.put(cloth, W.x + W.r + 6, 20);
      f.dev('/dev heart heat seeds');
      const ev = f.tick(ticks(T.seedLife + 0.2));
      return { hit: firstHit(ev, HEAT_NAMES.seed, cloth), cloth };
    }
  }
}

/** Normal's tuned range for each strike (its factor), as it always rolled. */
function normalRange(which: Strike): [number, number] {
  const nm = HEAT_DIFFICULTY.normal.damageMult;
  const pm = HEAT_DIFFICULTY.normal.punishMult;
  const r = (min: number, max: number, m: number): [number, number] => [
    Math.round(min * m),
    Math.round(max * m),
  ];
  switch (which) {
    case 'ring':
      return r(T.ringMin, T.ringMax, nm);
    case 'swell':
      return r(T.waveMin, T.waveMax, nm);
    case 'flare':
      return r(T.flareMin, T.flareMax, nm);
    case 'zone':
      return r(T.zoneMin, T.zoneMax, pm);
    case 'land':
      return r(T.cinderLandMin, T.cinderLandMax, nm);
    case 'splash':
      return r(T.cinderSplashMin, T.cinderSplashMax, nm);
    case 'seed':
      return r(T.seedMax * 0.95, T.seedMax * 1.05, nm);
  }
}

const STRIKES: readonly Strike[] = ['ring', 'swell', 'flare', 'zone', 'land', 'splash', 'seed'];

describe('Guardian of the Heat: dodgeable damage per tier, as it lands on cloth', () => {
  it('pins the rows: Normal none, Heroic about 85 percent of a cloth raid health, Mythic far past a tank', () => {
    expect(HEAT_DIFFICULTY.normal.dodge).toBeNull();
    expect(T.dodgeHealth).toBe(1400);
    const h = dodgeMid(HEAT_DIFFICULTY.heroic, 'strike') ?? 0;
    expect(h).toBeCloseTo(0.85 * 1400, 6);
    // Its whole roll leaves a full Ivaline and Morvane between 10 and 20 percent.
    const [lo, hi] = dodgeRange(HEAT_DIFFICULTY.heroic, 'strike') ?? [0, 0];
    for (const hp of [IVALINE, MORVANE, T.dodgeHealth]) {
      expect((hp - Math.round(hi)) / hp, `${hp}`).toBeGreaterThanOrEqual(0.1);
      expect((hp - Math.round(lo)) / hp, `${hp}`).toBeLessThanOrEqual(0.2);
    }
    // Mythic: past 150 percent of the highest cloth, and past a full tank.
    const [mLo] = dodgeRange(HEAT_DIFFICULTY.mythic, 'strike') ?? [0];
    expect(mLo).toBeGreaterThan(CLOTH_HIGH * 1.5);
    expect(mLo).toBeGreaterThan(TANK_HIGH * 1.2);
  });

  for (const which of STRIKES) {
    it(`${which}: Normal lands its old range, Heroic leaves a full cloth at 10 to 20 percent, Mythic kills`, () => {
      const [nLo, nHi] = normalRange(which);
      const n = fail('normal', which);
      expect(n.hit).toBeGreaterThanOrEqual(nLo);
      expect(n.hit).toBeLessThanOrEqual(nHi);
      expect(n.cloth.dead).toBe(false);

      const h = fail('heroic', which);
      const left = (IVALINE - h.hit) / IVALINE;
      expect(h.cloth.dead).toBe(false);
      expect(left, `${which} heroic hit ${h.hit}`).toBeGreaterThanOrEqual(0.1);
      expect(left, `${which} heroic hit ${h.hit}`).toBeLessThanOrEqual(0.2);
      // Far harder than Normal's, and than Heroic's old damageMult range.
      expect(h.hit).toBeGreaterThan(nHi);

      const m = fail('mythic', which, CLOTH_HIGH);
      expect(m.cloth.dead, `${which} mythic`).toBe(true);
      expect(m.hit).toBeGreaterThan(CLOTH_HIGH * 1.5);
    });
  }

  it("Wakefire's burn: Heroic about 2 s in it is nearly a death, Mythic 1 s kills", () => {
    for (const tier of ['heroic', 'mythic'] as const) {
      const { f, cloth } = pulled(tier, 2, 1e6);
      f.dev('/dev heart heat phase 2');
      hold(f);
      f.put(cloth, HEARTH_WELL.x + HEARTH_WELL.r + 2, 0);
      f.dev('/dev heart heat zones');
      f.tick(ticks(T.zoneWarn + 0.05));
      const ev = f.tick(ticks(T.zoneBurn + 0.5));
      const burns = hitsOf(ev, HEAT_NAMES.zone, cloth.id);
      // A tick every zoneTick s through its burn, each its share of the tier's
      // burn a second.
      expect(burns.length).toBeGreaterThanOrEqual(Math.floor(T.zoneBurn / T.zoneTick) - 1);
      const [lo, hi] = dodgeRange(HEAT_DIFFICULTY[tier], 'burn', T.zoneTick) ?? [0, 0];
      for (const b of burns) {
        expect(b).toBeGreaterThanOrEqual(Math.round(lo));
        expect(b).toBeLessThanOrEqual(Math.round(hi));
      }
      const perSecond = (lo + hi) / 2 / T.zoneTick;
      if (tier === 'heroic') {
        // About 2 s of it: nearly a full Ivaline, not quite.
        expect(2 * perSecond).toBeGreaterThanOrEqual(0.8 * IVALINE);
        expect(2 * perSecond).toBeLessThan(IVALINE);
      } else expect(perSecond).toBeGreaterThan(CLOTH_HIGH);
    }
  });
});

describe('Guardian of the Heat: the dodgeable rolls, pure', () => {
  /** A scope on `tier` over its own seeded rng (all a roll reads). */
  function scope(tier: HeatDifficulty, seed: number): HeatScope {
    return {
      ctx: { rng: new Rng(seed) },
      rules: HEAT_DIFFICULTY[tier],
      boss: {},
    } as unknown as HeatScope;
  }

  it('Normal rolls byte for byte as before: the tuned range times its factor, one draw each', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const a = scope('normal', seed);
      const b = scope('normal', seed);
      expect(strikeRoll(a, T.ringMin, T.ringMax)).toBe(roll(b, T.ringMin, T.ringMax));
      expect(strikeRoll(a, T.zoneMin, T.zoneMax, punishMult(a))).toBe(
        roll(b, T.zoneMin, T.zoneMax, punishMult(b)),
      );
      expect(burnRoll(a, T.wellMin, T.wellMax, T.wellTick)).toBe(roll(b, T.wellMin, T.wellMax));
      expect(burnRoll(a, T.trailMin, T.trailMax, T.trailTick)).toBe(
        roll(b, T.trailMin, T.trailMax),
      );
      expect(burnRoll(a, T.scorchMin, T.scorchMax, T.scorchTick)).toBe(
        roll(b, T.scorchMin, T.scorchMax),
      );
      expect(burnRoll(a, T.zoneBurnMin, T.zoneBurnMax, T.zoneTick)).toBe(
        roll(b, T.zoneBurnMin, T.zoneBurnMax),
      );
    }
    expect(seedMult(scope('normal', 1))).toBe(damageMult(scope('normal', 1)));
  });

  it('every burning floor: Heroic about 2 s nearly kills a full cloth, Mythic 1 s kills', () => {
    for (const tick of [T.wellTick, T.trailTick, T.scorchTick, T.zoneTick]) {
      const per = Math.round(2 / tick);
      const h = scope('heroic', 7);
      let sum = 0;
      for (let i = 0; i < per; i++) sum += burnRoll(h, 1, 2, tick);
      expect(sum, `heroic ${tick}`).toBeGreaterThanOrEqual(0.8 * IVALINE);
      expect(sum, `heroic ${tick}`).toBeLessThan(MORVANE);
      const m = scope('mythic', 7);
      let one = 0;
      for (let i = 0; i < Math.round(1 / tick); i++) one += burnRoll(m, 1, 2, tick);
      expect(one, `mythic ${tick}`).toBeGreaterThan(CLOTH_HIGH);
    }
  });

  it("a Hearthseed's burst at the seed is the tier's strike", () => {
    const h = scope('heroic', 1);
    expect(T.seedMax * seedMult(h)).toBeCloseTo(dodgeMid(HEAT_DIFFICULTY.heroic, 'strike') ?? 0, 6);
  });
});
