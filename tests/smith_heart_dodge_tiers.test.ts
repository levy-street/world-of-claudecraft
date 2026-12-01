// The Smith's Heart's dodgeable damage per tier on the Hammer Council, the
// Guardian of the Breath and the Guardian of the Quench (the shared rows of
// src/sim/encounters/smith_heart/dodge_tiers.ts, the owner's call of
// 2026-11-30, first shipped on the Guardian of the Heat): Normal forgiving
// and byte for byte as before, Heroic a failed dodge leaves a full cloth
// damage dealer at 12 to 20 percent, Mythic a failed dodge kills. The pure
// rolls per fight, then each fight's mechanics as they LAND over a REAL Sim,
// the unavoidable hits beside them untouched, and the final boss untouched.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HAMMER_PIT } from '../src/sim/content/smith_heart_layout';
import { breathScopeForDev } from '../src/sim/encounters/smith_heart/breath';
import {
  BREATH_DIFFICULTY,
  BREATH_NAMES,
  type BreathDifficulty,
  BREATH_TUNING as BT,
} from '../src/sim/encounters/smith_heart/breath_ids';
import {
  type BreathScope,
  burnRoll as breathBurn,
  roll as breathRoll,
  strikeRoll as breathStrike,
} from '../src/sim/encounters/smith_heart/breath_scope';
import { landFork, spawnStrike } from '../src/sim/encounters/smith_heart/breath_storm';
import { councilScopeForDev } from '../src/sim/encounters/smith_heart/council';
import {
  COUNCIL_DIFFICULTY,
  COUNCIL_NAMES,
  type CouncilDifficulty,
  COUNCIL_TUNING as CT,
} from '../src/sim/encounters/smith_heart/council_ids';
import { raisePillar } from '../src/sim/encounters/smith_heart/council_pillars';
import {
  type CouncilScope,
  burnRoll as councilBurn,
  councilDodge,
  damageMult as councilMult,
  roll as councilRoll,
  strikeRoll as councilStrike,
  tierStrike as councilTierStrike,
} from '../src/sim/encounters/smith_heart/council_scope';
import { stepResonance } from '../src/sim/encounters/smith_heart/council_song';
import {
  DODGE_HEROIC,
  DODGE_MYTHIC,
  DODGE_TUNING,
  dodgeBurnSeconds,
  dodgeTierMid,
  dodgeTierRange,
} from '../src/sim/encounters/smith_heart/dodge_tiers';
import { FINAL_DIFFICULTY } from '../src/sim/encounters/smith_heart/final_ids';
import {
  HEAT_DIFFICULTY,
  HEAT_TUNING,
  dodgeRange as heatDodgeRange,
} from '../src/sim/encounters/smith_heart/heat_ids';
import { quenchScopeForDev } from '../src/sim/encounters/smith_heart/quench';
import { landBreath, startBreath } from '../src/sim/encounters/smith_heart/quench_attacks';
import {
  QUENCH_TUNING as QT,
  QUENCH_DIFFICULTY,
  QUENCH_NAMES,
  type QuenchDifficulty,
} from '../src/sim/encounters/smith_heart/quench_ids';
import {
  type QuenchScope,
  roll as quenchRoll,
  strikeRoll as quenchStrike,
} from '../src/sim/encounters/smith_heart/quench_scope';
import { Rng } from '../src/sim/rng';
import { DT, type Entity, type SimEvent } from '../src/sim/types';
import { breathFight } from './helpers/breath_fight';
import { councilFight, hitsOf } from './helpers/council_fight';
import { quenchFight } from './helpers/quench_fight';

/** A level-20 cloth damage dealer's raid health (the rows' reference). */
const CLOTH = DODGE_TUNING.health;
/** The highest cloth health on the balance workbench (Demonology BiS). */
const CLOTH_HIGH = 1477;
const ticks = (s: number) => Math.round(s / DT);
const TIERS = ['normal', 'heroic', 'mythic'] as const;

/** A roll's rounded bounds: what the fight can land for a range. */
const bounds = (r: readonly [number, number] | null): [number, number] => {
  if (!r) throw new Error('no dodge row');
  return [Math.round(r[0]), Math.round(r[1])];
};
const HEROIC_STRIKE = bounds(dodgeTierRange(DODGE_HEROIC, 'strike'));
const MYTHIC_STRIKE = bounds(dodgeTierRange(DODGE_MYTHIC, 'strike'));

/** Hold `e` at full health `hp` (a cloth damage dealer's). */
function fullAt(e: Entity, hp: number): void {
  e.maxHp = hp;
  e.hp = hp;
}

/** Heroic's band: a full cloth left at 12 to 20 percent, never dead. */
function expectHeroicBand(hit: number, label: string): void {
  expect(hit, label).toBeGreaterThanOrEqual(HEROIC_STRIKE[0]);
  expect(hit, label).toBeLessThanOrEqual(HEROIC_STRIKE[1]);
  const left = (CLOTH - hit) / CLOTH;
  expect(left, label).toBeGreaterThanOrEqual(0.12);
  expect(left, label).toBeLessThanOrEqual(0.2);
}

describe('the shared dodge rows (dodge_tiers.ts)', () => {
  it('pins the rows, the reference and the spread: the Heat reads the very same ones', () => {
    expect(DODGE_TUNING.health).toBe(1400);
    expect(DODGE_TUNING.spread).toBe(0.03);
    expect(DODGE_HEROIC).toEqual({ strike: 0.85, burn: 0.44 });
    expect(DODGE_MYTHIC).toEqual({ strike: 2.5, burn: 1.25 });
    // The Heat's numbers did not move (5c0f0b46cf): its rows and reference
    // are these, its ranges byte for byte the shared ones.
    expect(HEAT_DIFFICULTY.normal.dodge).toBeNull();
    expect(HEAT_DIFFICULTY.heroic.dodge).toBe(DODGE_HEROIC);
    expect(HEAT_DIFFICULTY.mythic.dodge).toBe(DODGE_MYTHIC);
    expect(HEAT_TUNING.dodgeHealth).toBe(1400);
    expect(HEAT_TUNING.dodgeSpread).toBe(0.03);
    expect(heatDodgeRange(HEAT_DIFFICULTY.heroic, 'strike')).toEqual([1154.3, 1225.7]);
    for (const tick of [0.5, 1])
      expect(heatDodgeRange(HEAT_DIFFICULTY.heroic, 'burn', tick)).toEqual(
        dodgeTierRange(DODGE_HEROIC, 'burn', tick),
      );
  });

  it('Normal has no row on every fight; Heroic and Mythic share the rows', () => {
    for (const rows of [COUNCIL_DIFFICULTY, BREATH_DIFFICULTY, QUENCH_DIFFICULTY]) {
      expect(rows.normal.dodge).toBeNull();
      expect(rows.heroic.dodge).toBe(DODGE_HEROIC);
      expect(rows.mythic.dodge).toBe(DODGE_MYTHIC);
    }
  });

  it('a strike leaves a full cloth at 12 to 20 percent on Heroic; Mythic kills the highest cloth', () => {
    expect(HEROIC_STRIKE).toEqual([1154, 1226]);
    expect((CLOTH - HEROIC_STRIKE[1]) / CLOTH).toBeGreaterThanOrEqual(0.12);
    expect((CLOTH - HEROIC_STRIKE[0]) / CLOTH).toBeLessThanOrEqual(0.2);
    expect(MYTHIC_STRIKE).toEqual([3395, 3605]);
    expect(MYTHIC_STRIKE[0]).toBeGreaterThan(CLOTH_HIGH * 2);
  });

  it('a burn lands its tick of the floor, a slow pulse one second of it, never a strike', () => {
    expect(dodgeBurnSeconds(0.5)).toBe(0.5);
    expect(dodgeBurnSeconds(1)).toBe(1);
    expect(dodgeBurnSeconds(2)).toBe(1);
    expect(dodgeTierMid(DODGE_HEROIC, 'burn', 0.5)).toBeCloseTo(308, 6);
    expect(dodgeTierMid(DODGE_HEROIC, 'burn', 1)).toBeCloseTo(616, 6);
    expect(dodgeTierMid(DODGE_HEROIC, 'burn', 2)).toBeCloseTo(616, 6);
    expect(dodgeTierMid(DODGE_MYTHIC, 'burn', 1)).toBeCloseTo(1750, 6);
    // Heroic: a step out is survivable, about 2 s of it nearly a death.
    expect(2 * 616).toBeGreaterThanOrEqual(0.8 * CLOTH);
    expect(2 * 616).toBeLessThan(CLOTH);
    expect(dodgeTierMid(null, 'strike')).toBeNull();
    expect(dodgeTierRange(null, 'burn', 1)).toBeNull();
  });
});

describe('the dodgeable rolls, pure, per fight', () => {
  const rng = (seed: number) => ({ rng: new Rng(seed) });
  const council = (tier: CouncilDifficulty, seed: number) =>
    ({ ctx: rng(seed), rules: COUNCIL_DIFFICULTY[tier] }) as unknown as CouncilScope;
  const breath = (tier: BreathDifficulty, seed: number) =>
    ({ ctx: rng(seed), rules: BREATH_DIFFICULTY[tier], boss: {} }) as unknown as BreathScope;
  const quench = (tier: QuenchDifficulty, seed: number) =>
    ({ ctx: rng(seed), rules: QUENCH_DIFFICULTY[tier], boss: {} }) as unknown as QuenchScope;
  const body = {} as Entity;

  it('Normal rolls byte for byte as before, one draw each, on every fight', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const a = council('normal', seed);
      const b = council('normal', seed);
      expect(councilStrike(a, body, CT.rushMin, CT.rushMax)).toBe(
        councilRoll(b, body, CT.rushMin, CT.rushMax),
      );
      expect(councilBurn(a, body, CT.resonanceMin, CT.resonanceMax, CT.resonanceEvery)).toBe(
        councilRoll(b, body, CT.resonanceMin, CT.resonanceMax),
      );
      expect(councilTierStrike(a, body)).toBeNull();
      // No draw spent by the null: the next rolls still agree.
      expect(councilRoll(a, body, 1, 1000)).toBe(councilRoll(b, body, 1, 1000));
      const c = breath('normal', seed);
      const d = breath('normal', seed);
      expect(breathStrike(c, BT.strikeMin, BT.strikeMax)).toBe(
        breathRoll(d, BT.strikeMin, BT.strikeMax),
      );
      expect(breathBurn(c, BT.vortexMin, BT.vortexMax, BT.vortexTick)).toBe(
        breathRoll(d, BT.vortexMin, BT.vortexMax),
      );
      const e = quench('normal', seed);
      const g = quench('normal', seed);
      expect(quenchStrike(e, QT.crossMin, QT.crossMax)).toBe(
        quenchRoll(g, QT.crossMin, QT.crossMax),
      );
    }
  });

  it("Normal's ranges are pinned to the numbers they always rolled", () => {
    const r = (min: number, max: number, m: number) => [
      Math.max(1, Math.round(min * m)),
      Math.max(1, Math.round(max * m)),
    ];
    const cn = COUNCIL_DIFFICULTY.normal.damageMult;
    expect(r(CT.rushMin, CT.rushMax, cn)).toEqual([552, 644]);
    expect(r(CT.riseMin, CT.riseMax, cn)).toEqual([138, 173]);
    expect(r(CT.rubbleMin, CT.rubbleMax, cn)).toEqual([103, 126]);
    expect(r(CT.resonanceMin, CT.resonanceMax, cn)).toEqual([173, 207]);
    expect(COUNCIL_DIFFICULTY.normal.crowdShare).toBe(0.5);
    expect([CT.wrathMin, CT.wrathMax]).toEqual([440, 520]);
    const bn = BREATH_DIFFICULTY.normal.damageMult;
    expect(r(BT.strikeMin, BT.strikeMax, bn)).toEqual([368, 437]);
    expect(r(BT.drawnMin, BT.drawnMax, bn)).toEqual([322, 368]);
    expect(r(BT.forkMin, BT.forkMax, bn)).toEqual([276, 322]);
    expect(r(BT.chargedMin, BT.chargedMax, bn)).toEqual([69, 86]);
    expect(r(BT.vortexMin, BT.vortexMax, bn)).toEqual([103, 126]);
    expect(r(BT.pinMin, BT.pinMax, bn)).toEqual([103, 126]);
    const qn = QUENCH_DIFFICULTY.normal.damageMult;
    expect(qn).toBe(1.75);
    expect(r(QT.breathMin, QT.breathMax, qn)).toEqual([420, 490]);
    expect(r(QT.crossMin, QT.crossMax, qn)).toEqual([525, 613]);
  });

  it('Heroic strikes stay in the band and Mythic strikes kill, whatever the mechanic', () => {
    for (let seed = 1; seed <= 40; seed++) {
      expectHeroicBand(councilStrike(council('heroic', seed), body, 1, 2), `council ${seed}`);
      expectHeroicBand(breathStrike(breath('heroic', seed), 1, 2), `breath ${seed}`);
      expectHeroicBand(quenchStrike(quench('heroic', seed), 1, 2), `quench ${seed}`);
      expect(councilStrike(council('mythic', seed), body, 1, 2)).toBeGreaterThanOrEqual(CLOTH);
      expect(breathStrike(breath('mythic', seed), 1, 2)).toBeGreaterThanOrEqual(CLOTH);
      expect(quenchStrike(quench('mythic', seed), 1, 2)).toBeGreaterThanOrEqual(CLOTH);
    }
  });

  it("each burn's tick lands its share of the tier's floor a second", () => {
    const within = (v: number, tier: 'heroic' | 'mythic', tick: number) => {
      const [lo, hi] = bounds(
        dodgeTierRange(tier === 'heroic' ? DODGE_HEROIC : DODGE_MYTHIC, 'burn', tick),
      );
      expect(v).toBeGreaterThanOrEqual(lo);
      expect(v).toBeLessThanOrEqual(hi);
    };
    for (const tier of ['heroic', 'mythic'] as const) {
      within(councilBurn(council(tier, 3), body, 1, 2, CT.rubbleTick), tier, 1);
      within(councilBurn(council(tier, 3), body, 1, 2, CT.resonanceEvery), tier, 1);
      // Restless Stone rings every 2 s: one second's burn, never a strike.
      within(councilBurn(council(tier, 3), body, 1, 2, CT.pulseEvery), tier, 1);
      within(breathBurn(breath(tier, 3), 1, 2, BT.chargedTick), tier, BT.chargedTick);
      within(breathBurn(breath(tier, 3), 1, 2, BT.vortexTick), tier, BT.vortexTick);
      within(breathBurn(breath(tier, 3), 1, 2, BT.pinTick), tier, BT.pinTick);
    }
    expect(CT.pulseEvery).toBe(2);
    expect([CT.rubbleTick, CT.resonanceEvery, BT.chargedTick, BT.pinTick]).toEqual([1, 1, 1, 1]);
    expect(BT.vortexTick).toBe(0.5);
  });
});

// ---- the Hammer Council, over a real claim --------------------------------------------

function councilPulled(tier: CouncilDifficulty) {
  const f = councilFight(4, 17);
  if (tier !== 'normal') f.dev(`/dev heart council ${tier} on`);
  f.dev('/dev heart council pull');
  f.tick();
  const st = f.state();
  if (!st) throw new Error('the council did not pull');
  st.weightTimer = 999;
  st.wakeTimer = 999;
  st.rockTimer = 999;
  st.boltTimer = 999;
  st.songTimer = 999;
  st.rushTimer = 999;
  st.pulseTimer = 999;
  st.songDue = null;
  st.energy = 0;
  const s = councilScopeForDev(f.sim.ctx, f.inst);
  if (!s) throw new Error('no council scope');
  return { f, s, st };
}

describe('Hammer Council: the dodgeable hits as they land', () => {
  it('Wake the Stone: Normal its old range, Heroic leaves a full cloth at 12 to 20 percent, Mythic kills', () => {
    for (const tier of TIERS) {
      const { f, s } = councilPulled(tier);
      const singer = f.bodies().singer as Entity;
      const cloth = f.players[3];
      fullAt(cloth, CLOTH);
      // A clear spot well off the carved columns and the bodies.
      const spot = { x: HAMMER_PIT.x + 14, z: HAMMER_PIT.z - 16 };
      f.put(cloth, spot.x, spot.z);
      const before = f.pillars().length;
      const ev: SimEvent[] = [];
      f.sim.ctx.emit = ((e: SimEvent) => ev.push(e)) as typeof f.sim.ctx.emit;
      const pillar = raisePillar(
        f.sim.ctx,
        f.inst,
        singer,
        [singer],
        [cloth],
        f.local(cloth).x,
        f.local(cloth).z,
        councilMult(s, singer),
        true,
        false,
        councilDodge(s, singer),
      );
      expect(pillar).not.toBeNull();
      expect(f.pillars().length).toBe(before + 1);
      const [hit] = hitsOf(ev, COUNCIL_NAMES.wake, cloth.id);
      if (tier === 'normal') {
        expect(hit).toBeGreaterThanOrEqual(138);
        expect(hit).toBeLessThanOrEqual(173);
      } else if (tier === 'heroic') {
        expectHeroicBand(hit, 'wake heroic');
        expect(cloth.dead).toBe(false);
      } else {
        expect(hit).toBeGreaterThanOrEqual(MYTHIC_STRIKE[0]);
        expect(cloth.dead).toBe(true);
      }
    }
  });

  it("a soul's own rise and the cursed pillar keep their tuned ranges on every tier", () => {
    const { f, s } = councilPulled('mythic');
    const g = f.bodies().guardian as Entity;
    const cloth = f.players[3];
    fullAt(cloth, CLOTH);
    f.put(cloth, HAMMER_PIT.x + 14, HAMMER_PIT.z - 16);
    const ev: SimEvent[] = [];
    f.sim.ctx.emit = ((e: SimEvent) => ev.push(e)) as typeof f.sim.ctx.emit;
    // No dodge passed: the tuned range at the tier's factor.
    raisePillar(
      f.sim.ctx,
      f.inst,
      g,
      [g],
      [cloth],
      f.local(cloth).x,
      f.local(cloth).z,
      councilMult(s, g),
      true,
    );
    const [hit] = hitsOf(ev, COUNCIL_NAMES.wake, cloth.id);
    const m = COUNCIL_DIFFICULTY.mythic.damageMult;
    expect(hit).toBeGreaterThanOrEqual(Math.round(CT.riseMin * m));
    expect(hit).toBeLessThanOrEqual(Math.round(CT.riseMax * m));
    expect(cloth.dead).toBe(false);
  });

  it("Resonance rings each ally near its carrier for its tier's burn, never the carrier", () => {
    for (const tier of TIERS) {
      const { f, s, st } = councilPulled(tier);
      const [carrier, ally] = [f.players[2], f.players[3]];
      fullAt(ally, 1e6);
      fullAt(carrier, 1e6);
      f.put(carrier, HAMMER_PIT.x + 14, HAMMER_PIT.z - 16);
      f.put(ally, HAMMER_PIT.x + 16, HAMMER_PIT.z - 16);
      for (const p of f.players.slice(0, 2)) f.put(p, HAMMER_PIT.x - 20, HAMMER_PIT.z + 20);
      st.resonance.push({ playerId: carrier.id, remaining: 6, tick: DT / 2 });
      const ev: SimEvent[] = [];
      f.sim.ctx.emit = ((e: SimEvent) => ev.push(e)) as typeof f.sim.ctx.emit;
      expect(stepResonance(s)).toBe(1);
      const [hit] = hitsOf(ev, COUNCIL_NAMES.resonance, ally.id);
      expect(hitsOf(ev, COUNCIL_NAMES.resonance, carrier.id)).toEqual([]);
      if (tier === 'normal') {
        expect(hit).toBeGreaterThanOrEqual(173);
        expect(hit).toBeLessThanOrEqual(207);
      } else {
        const row = tier === 'heroic' ? DODGE_HEROIC : DODGE_MYTHIC;
        const [lo, hi] = bounds(dodgeTierRange(row, 'burn', CT.resonanceEvery));
        expect(hit).toBeGreaterThanOrEqual(lo);
        expect(hit).toBeLessThanOrEqual(hi);
      }
    }
  });
});

// ---- the Guardian of the Breath -------------------------------------------------------

function breathPulled(tier: BreathDifficulty) {
  const f = breathFight(4, 23);
  if (tier !== 'normal') f.dev(`/dev heart breath ${tier}`);
  expect(f.dev('/dev heart breath pull')).toBe(true);
  f.tick(2);
  const s = breathScopeForDev(f.sim.ctx, f.inst);
  if (!s) throw new Error('no breath scope');
  return { f, s };
}

describe('Guardian of the Breath: the dodgeable hits as they land', () => {
  it("Leaping Bolt: its first target keeps the tuned range, every player it leaps to the tier's strike", () => {
    for (const tier of TIERS) {
      const { f, s } = breathPulled(tier);
      const at = f.local(f.boss());
      const [first, second] = [f.players[2], f.players[3]];
      fullAt(first, CLOTH);
      fullAt(second, CLOTH);
      f.put(first, at.x + 6, at.z);
      f.put(second, at.x + 6, at.z + 3);
      // The others out of the bolt's leap.
      f.put(f.players[0], at.x - 12, at.z);
      f.put(f.players[1], at.x - 12, at.z + 12);
      const ev: SimEvent[] = [];
      f.sim.ctx.emit = ((e: SimEvent) => ev.push(e)) as typeof f.sim.ctx.emit;
      const path = landFork(s, first.id);
      expect(path.map((p) => p.id)).toEqual([first.id, second.id]);
      const m = BREATH_DIFFICULTY[tier].damageMult;
      const [hit1] = hitsOf(ev, BREATH_NAMES.fork, first.id);
      expect(hit1).toBeGreaterThanOrEqual(Math.round(BT.forkMin * m));
      expect(hit1).toBeLessThanOrEqual(Math.round(BT.forkMax * m));
      const [hit2] = hitsOf(ev, BREATH_NAMES.fork, second.id);
      if (tier === 'normal') {
        expect(hit2).toBeGreaterThanOrEqual(276);
        expect(hit2).toBeLessThanOrEqual(322);
      } else if (tier === 'heroic') expectHeroicBand(hit2, 'leap heroic');
      else expect(second.dead).toBe(true);
    }
  });

  it("a lightning strike's circle: Normal its old range, Heroic the band, Mythic kills", () => {
    for (const tier of TIERS) {
      const { f, s } = breathPulled(tier);
      const at = f.local(f.boss());
      const cloth = f.players[3];
      fullAt(cloth, CLOTH);
      const spot = { x: at.x + 8, z: at.z + 4 };
      f.put(cloth, spot.x, spot.z);
      for (const p of f.players.slice(0, 3)) f.put(p, at.x - 12, at.z - 8);
      spawnStrike(s, spot.x, spot.z, 'barrage', 0.5);
      const ev = f.tick(ticks(0.6), false);
      const [hit] = hitsOf(ev, BREATH_NAMES.strike, cloth.id);
      if (tier === 'normal') {
        expect(hit).toBeGreaterThanOrEqual(368);
        expect(hit).toBeLessThanOrEqual(437);
      } else if (tier === 'heroic') {
        expectHeroicBand(hit, 'strike heroic');
        expect(cloth.dead).toBe(false);
      } else expect(cloth.dead).toBe(true);
    }
  });
});

// ---- the Guardian of the Quench -------------------------------------------------------

describe('Guardian of the Quench: the dodgeable hits as they land', () => {
  it("Quenching Breath: its target keeps the tuned range, anyone else in the cone the tier's strike", () => {
    for (const tier of TIERS) {
      const f = quenchFight(3, 29);
      if (tier !== 'normal') f.dev(`/dev heart quench ${tier}`);
      expect(f.dev('/dev heart quench pull')).toBe(true);
      f.tick(2);
      const s = quenchScopeForDev(f.sim.ctx, f.inst);
      if (!s) throw new Error('no quench scope');
      const at = f.local(f.boss());
      const facing = 0;
      const [tank, cloth] = [f.players[0], f.players[1]];
      fullAt(tank, 1e6);
      fullAt(cloth, CLOTH);
      f.put(tank, at.x, at.z + 6);
      f.put(cloth, at.x + 1, at.z + 10);
      f.put(f.players[2], at.x, at.z - 15);
      s.boss.aggroTargetId = tank.id;
      const ev: SimEvent[] = [];
      f.sim.ctx.emit = ((e: SimEvent) => ev.push(e)) as typeof f.sim.ctx.emit;
      const hit = landBreath(s, facing);
      expect(hit.map((p) => p.id).sort()).toEqual([tank.id, cloth.id].sort());
      const [onTank] = hitsOf(ev, QUENCH_NAMES.breath, tank.id);
      expect(onTank).toBeGreaterThanOrEqual(420);
      expect(onTank).toBeLessThanOrEqual(490);
      const [onCloth] = hitsOf(ev, QUENCH_NAMES.breath, cloth.id);
      if (tier === 'normal') {
        expect(onCloth).toBeGreaterThanOrEqual(420);
        expect(onCloth).toBeLessThanOrEqual(490);
      } else if (tier === 'heroic') {
        expectHeroicBand(onCloth, 'breath heroic');
        expect(cloth.dead).toBe(false);
      } else expect(cloth.dead).toBe(true);
    }
  });
});

describe('Guardian of the Quench: a taunt during Quenching Breath', () => {
  it('the tank the cone was aimed at keeps the tuned range, the new target in it the strike', () => {
    const f = quenchFight(3, 29);
    f.dev('/dev heart quench heroic');
    expect(f.dev('/dev heart quench pull')).toBe(true);
    f.tick(2);
    const s = quenchScopeForDev(f.sim.ctx, f.inst);
    if (!s) throw new Error('no quench scope');
    const at = f.local(f.boss());
    const [tank, other] = [f.players[0], f.players[1]];
    fullAt(tank, 1e6);
    fullAt(other, 1e6);
    f.put(tank, at.x, at.z + 6);
    f.put(other, at.x + 1, at.z + 10);
    f.put(f.players[2], at.x, at.z - 15);
    // Aimed at the tank as the bar begins, then a taunt moves the guardian.
    s.boss.aggroTargetId = tank.id;
    expect(startBreath(s)).toBe(true);
    const bar = s.st.bar;
    expect(bar?.aimedId).toBe(tank.id);
    s.boss.aggroTargetId = other.id;
    const ev: SimEvent[] = [];
    f.sim.ctx.emit = ((e: SimEvent) => ev.push(e)) as typeof f.sim.ctx.emit;
    landBreath(s, bar?.facing ?? 0, bar?.aimedId ?? null);
    const [onTank] = hitsOf(ev, QUENCH_NAMES.breath, tank.id);
    expect(onTank).toBeGreaterThanOrEqual(420);
    expect(onTank).toBeLessThanOrEqual(490);
    expectHeroicBand(hitsOf(ev, QUENCH_NAMES.breath, other.id)[0], 'taunting tank');
  });
});

// ---- the final boss, untouched ---------------------------------------------------------

describe('the Masterless Strength keeps its own rules', () => {
  it('no final module reads the dodge rows, and the Heat numbers its Molten Swells borrow did not move', () => {
    const dir = join(__dirname, '../src/sim/encounters/smith_heart');
    for (const name of readdirSync(dir).filter((n) => n.startsWith('final'))) {
      const src = readFileSync(join(dir, name), 'utf8');
      expect(src, name).not.toMatch(/dodge_tiers|strikeRoll|burnRoll|dodgeRange|dodgeMid/);
    }
    for (const tier of TIERS) expect('dodge' in FINAL_DIFFICULTY[tier]).toBe(false);
    // final_heat.ts rolls its Molten Swells off these at its own factor.
    expect([HEAT_TUNING.waveMin, HEAT_TUNING.waveMax]).toEqual([380, 440]);
  });
});
