// The Smith's Heart's tank-swap stacks (the owner's brief of 2026-11-28):
// each guardian's tank-buster lays a stack with no limit, and every stack
// makes THAT guardian's own auto-attacks land harder on the carrier (aura kind
// 'swing_vuln', src/sim/combat/swing_vuln.ts, read in damage.ts). The
// tank-busters, other attackers and magic keep their plain size, so a tank
// part-way up the stacks lives through the next buster; Heroic and Mythic
// swap at fewer stacks, each steeper.

import { describe, expect, it } from 'vitest';
import { isAutoAttackHit, swingVulnAmp } from '../src/sim/combat/swing_vuln';
import { effectiveArmorOf } from '../src/sim/effective_stats';
import { BREATH_DIFFICULTY } from '../src/sim/encounters/smith_heart/breath_ids';
import { councilScopeForDev } from '../src/sim/encounters/smith_heart/council';
import {
  COUNCIL_AURAS,
  COUNCIL_DIFFICULTY,
  COUNCIL_NAMES,
  COUNCIL_TUNING,
} from '../src/sim/encounters/smith_heart/council_ids';
import { landWeight } from '../src/sim/encounters/smith_heart/council_wrath';
import { QUENCH_DIFFICULTY } from '../src/sim/encounters/smith_heart/quench_ids';
import { addSwingStack, swingStacks } from '../src/sim/encounters/smith_heart/swing_stack';
import { type Aura, type Entity, mobArmorReduction, type SimEvent } from '../src/sim/types';
import { councilFight, hitsOf } from './helpers/council_fight';

function pulledCouncil() {
  const f = councilFight(2);
  expect(f.dev('/dev heart council pull')).toBe(true);
  f.tick(2);
  const { guardian, singer } = f.bodies();
  if (!guardian || !singer) throw new Error('no council');
  // The tank in the Guardian's reach, the clocks quiet.
  const tank = f.players[0];
  f.put(tank, f.local(guardian).x + 2, f.local(guardian).z);
  return { f, g: guardian as Entity, singer: singer as Entity, tank };
}

const aura = (id: string, sourceId: number, value: number, kind: Aura['kind']): Aura =>
  ({
    id,
    name: id,
    kind,
    remaining: 10,
    duration: 10,
    value,
    sourceId,
    school: 'physical',
  }) as Aura;

describe('swing_vuln: the pure reads', () => {
  it('an auto-attack is the one physical hit without an ability label', () => {
    expect(isAutoAttackHit(null, 'physical')).toBe(true);
    expect(isAutoAttackHit("Hammer's Weight", 'physical')).toBe(false);
    expect(isAutoAttackHit('Cleave', 'physical')).toBe(false);
    expect(isAutoAttackHit(null, 'frost')).toBe(false);
  });

  it('sums only the swing_vuln auras laid by the attacking body', () => {
    const auras = [
      aura('a', 7, 0.5, 'swing_vuln'),
      aura('b', 7, 0.25, 'swing_vuln'),
      aura('c', 8, 9, 'swing_vuln'),
      aura('d', 7, 9, 'vuln_source'),
    ];
    expect(swingVulnAmp(auras, 7)).toBeCloseTo(0.75, 9);
    expect(swingVulnAmp(auras, 8)).toBeCloseTo(9, 9);
    expect(swingVulnAmp(auras, 9)).toBe(0);
    expect(swingVulnAmp([], 7)).toBe(0);
  });
});

describe('swing_vuln in the damage path', () => {
  it("raises only the laying boss's auto-attacks on the carrier", () => {
    const { f, g, singer, tank } = pulledCouncil();
    const hit = (src: Entity, ability: string | null, school: string): number => {
      tank.maxHp = 50000;
      tank.hp = 50000;
      return f.sim.ctx.dealDamage(src, tank, 100, false, school, ability, 'hit', true);
    };
    const plain = {
      swing: hit(g, null, 'physical'),
      named: hit(g, COUNCIL_NAMES.weight, 'physical'),
      other: hit(singer, null, 'physical'),
      frost: hit(g, null, 'frost'),
    };
    expect(plain.swing).toBeGreaterThan(0);
    addSwingStack(f.sim.ctx, tank, g, {
      id: 'test_swing_stack',
      name: 'Test Stack',
      step: 1.5,
      seconds: 30,
      school: 'physical',
      value3: 3,
    });
    expect(hit(g, null, 'physical')).toBe(Math.round(plain.swing * 2.5));
    // A named blow, another attacker's swing and magic all keep their size.
    expect(hit(g, COUNCIL_NAMES.weight, 'physical')).toBe(plain.named);
    expect(hit(singer, null, 'physical')).toBe(plain.other);
    expect(hit(g, null, 'frost')).toBe(plain.frost);
  });
});

describe('the real swing: Sim.mobSwing on a stacked tank', () => {
  it('lands the stacks onto the same roll, an unstacked twin the control', () => {
    const swings = (stacked: boolean): number[] => {
      const { f, g, tank } = pulledCouncil();
      if (stacked)
        addSwingStack(f.sim.ctx, tank, g, {
          id: 'test_swing_stack',
          name: 'Test Stack',
          step: 1.5,
          seconds: 30,
          school: 'physical',
          value3: 3,
        });
      const out: number[] = [];
      for (let i = 0; i < 12; i++) {
        tank.maxHp = 50000;
        tank.hp = 50000;
        f.sim.mobSwing(g, tank);
        out.push(50000 - tank.hp);
      }
      return out;
    };
    const plain = swings(false);
    const raised = swings(true);
    // The stack draws no rng: both twins roll the same swings.
    expect(plain.some((d) => d > 0)).toBe(true);
    for (const [i, d] of plain.entries()) {
      if (d === 0) expect(raised[i]).toBe(0);
      else expect(Math.abs(raised[i] - d * 2.5)).toBeLessThanOrEqual(2);
    }
  });
});

describe('addSwingStack', () => {
  it('has no limit, refreshes the clock and follows the body that laid the last', () => {
    const { f, g, singer, tank } = pulledCouncil();
    const spec = {
      id: 'test_swing_stack',
      name: 'Test Stack',
      step: 0.4,
      seconds: 25,
      school: 'physical' as const,
      value2: 7,
      value3: 4,
    };
    for (let k = 1; k <= 12; k++) expect(addSwingStack(f.sim.ctx, tank, g, spec)).toBe(k);
    const a = tank.auras.find((x) => x.id === spec.id) as Aura;
    expect(swingStacks(tank, spec.id)).toBe(12);
    expect(a.kind).toBe('swing_vuln');
    expect(a.value).toBeCloseTo(12 * 0.4, 9);
    expect([a.value2, a.value3, a.undispellable]).toEqual([7, 4, true]);
    a.remaining = 3;
    addSwingStack(f.sim.ctx, tank, singer, spec);
    expect(a.remaining).toBe(25);
    expect(a.sourceId).toBe(singer.id);
    expect(swingStacks(tank, 'none')).toBe(0);
  });

  it("a re-stack emits applyAura's refresh event: stacks, source and the refresh mark", () => {
    const { f, g, tank } = pulledCouncil();
    const spec = {
      id: 'test_swing_stack',
      name: 'Test Stack',
      step: 0.4,
      seconds: 25,
      school: 'physical' as const,
      value3: 4,
    };
    addSwingStack(f.sim.ctx, tank, g, spec);
    const seen: SimEvent[] = [];
    const emit = f.sim.ctx.emit;
    f.sim.ctx.emit = (e: SimEvent) => {
      seen.push(e);
      emit(e);
    };
    try {
      addSwingStack(f.sim.ctx, tank, g, spec);
    } finally {
      f.sim.ctx.emit = emit;
    }
    const ev = seen.filter((e) => e.type === 'aura' && e.targetId === tank.id);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({
      type: 'aura',
      name: 'Test Stack',
      gained: true,
      sourceId: g.id,
      abilityId: 'test_swing_stack',
      stacks: 2,
      refresh: true,
    });
  });
});

describe("Hammer's Weight lays the stacks and never rides them", () => {
  it('each Weight adds a stack of its tier, no limit, and hits no harder for them', () => {
    const { f, g, tank } = pulledCouncil();
    const s = councilScopeForDev(f.sim.ctx, f.inst);
    if (!s) throw new Error('no scope');
    const rules = COUNCIL_DIFFICULTY.normal;
    const mult = (COUNCIL_TUNING.weightMult * rules.damageMult) / rules.swingMult;
    const hits: number[] = [];
    for (let k = 1; k <= rules.weightSwap + 3; k++) {
      tank.maxHp = 50000;
      tank.hp = 50000;
      landWeight(s, g, tank.id);
      hits.push(...hitsOf(f.tick(1), COUNCIL_NAMES.weight, tank.id));
      const a = tank.auras.find((x) => x.id === COUNCIL_AURAS.weight);
      expect(a?.stacks).toBe(k);
      expect(a?.kind).toBe('swing_vuln');
      expect(a?.sourceId).toBe(g.id);
      expect(a?.value).toBeCloseTo(k * rules.weightStep, 9);
      expect(a?.value3).toBe(rules.weightSwap);
      // Refreshed by the Weight (one tick has run since).
      expect(a?.remaining).toBeGreaterThan(COUNCIL_TUNING.weightSeconds - 0.1);
    }
    expect(hits).toHaveLength(rules.weightSwap + 3);
    // The plain blow's ceiling, however many stacks the tank carries.
    const dr = mobArmorReduction(g, tank, effectiveArmorOf(tank));
    const ceiling = Math.ceil(g.weapon.max * mult * (1 - dr)) + 1;
    for (const h of hits) expect(h).toBeLessThanOrEqual(ceiling);
  });

  it("outlasts the Weight's real cadence, so the stacks build on the tank that keeps her", () => {
    // The bar waits for a free Guardian: about 26 to 42 sec apart in the bot raids.
    expect(COUNCIL_TUNING.weightSeconds).toBeGreaterThan(42);
  });
});

describe('the tiers: Heroic and Mythic swap sooner, every stack steeper', () => {
  const rows = [
    [
      'council',
      (t: 'normal' | 'heroic' | 'mythic') => COUNCIL_DIFFICULTY[t],
      'weightStep',
      'weightSwap',
    ],
    [
      'breath wind',
      (t: 'normal' | 'heroic' | 'mythic') => BREATH_DIFFICULTY[t],
      'blowStep',
      'blowSwap',
    ],
    [
      'breath storm',
      (t: 'normal' | 'heroic' | 'mythic') => BREATH_DIFFICULTY[t],
      'thunderStep',
      'thunderSwap',
    ],
    [
      'quench',
      (t: 'normal' | 'heroic' | 'mythic') => QUENCH_DIFFICULTY[t],
      'temperStep',
      'temperSwap',
    ],
  ] as const;
  for (const [name, row, step, swap] of rows) {
    it(name, () => {
      const N = row('normal') as unknown as Record<string, number>;
      const H = row('heroic') as unknown as Record<string, number>;
      const M = row('mythic') as unknown as Record<string, number>;
      expect(N[step]).toBeGreaterThan(0);
      expect(H[step]).toBeGreaterThan(N[step]);
      expect(H[swap]).toBeLessThan(N[swap]);
      expect(H[swap]).toBeGreaterThanOrEqual(2);
      expect([M[step], M[swap]]).toEqual([H[step], H[swap]]);
    });
  }
});
