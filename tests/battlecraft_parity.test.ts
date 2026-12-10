// Battlecraft (Arms) raid DPS parity pass: pins the three tuning changes and
// the two new mechanics (Early Grave's extra-rage conversion, Sudden Death
// rolling from weapon strikes).
import { afterEach, describe, expect, it } from 'vitest';
import { anchorProbeInOpenField } from '../scripts/probe_anchor';
import {
  consumeExtraRage,
  extraRageApplies,
  extraRageToConsume,
} from '../src/sim/combat/warrior_extra_rage';
import {
  SUDDEN_DEATH_CHANCE,
  SUDDEN_DEATH_DURATION,
  weaponStrikeRollsSuddenDeath,
} from '../src/sim/combat/warrior_sudden_death';
import { ABILITIES, ARMS_EARLY_GRAVE_EFFECTS } from '../src/sim/content/classes';
import { TALENTS } from '../src/sim/content/talents';
import { MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { setLanguage, supportedLanguages } from '../src/ui/i18n';
import { tTalent } from '../src/ui/talent_i18n';

// biome-ignore lint/suspicious/noExplicitAny: test reaches a few Sim internals.
type AnySim = any;

function armsDuel(seed: number, spec: 'arms' | 'fury' | 'prot' = 'arms') {
  const sim = new Sim({ seed, playerClass: 'warrior', autoEquip: false }) as AnySim;
  sim.setPlayerLevel(20);
  anchorProbeInOpenField(sim);
  for (const id of [...sim.entities.keys()]) if (id !== sim.playerId) sim.removeEntity(id);
  expect(sim.setSpec(spec)).toBe(true);
  sim.tick();
  const p: Entity = sim.player;
  const mob = createMob(sim.nextId++, MOBS.training_dummy, 20, {
    x: p.pos.x,
    y: p.pos.y,
    z: p.pos.z + 2,
  });
  mob.hostile = true;
  mob.moveSpeed = 0;
  mob.maxHp = 1_000_000;
  mob.hp = 100_000; // below 20%: Early Grave is usable
  mob.weapon.min = 0;
  mob.weapon.max = 0;
  sim.addEntity(mob);
  sim.targetEntity(mob.id);
  p.facing = Math.atan2(mob.pos.x - p.pos.x, mob.pos.z - p.pos.z);
  p.gcdRemaining = 0;
  sim.drainEvents();
  return { sim, p, mob };
}

function earlyGraveDamage(sim: AnySim, mobId: number): number {
  return sim
    .tick()
    .filter(
      (e: AnySim) =>
        e.type === 'damage' && e.targetId === mobId && e.amount > 0 && e.ability === 'Early Grave',
    )
    .reduce((sum: number, e: AnySim) => sum + e.amount, 0);
}

describe('Battlecraft parity: tuning values', () => {
  it('Master Armorer is 25% two-handed damage', () => {
    const arms = TALENTS.warrior.specs.find((s) => s.id === 'arms')!;
    expect(arms.mastery.effect.global?.masteryTwoHandDmgPct).toBe(0.25);
    expect(arms.mastery.description).toContain('25%');
  });

  it('Arms Early Grave is a weapon strike that converts up to 30 extra rage at 15 each', () => {
    const arms = [
      {
        type: 'weaponStrike',
        bonus: 40,
        extraRage: { max: 30, perRage: 15, executeWindowOnly: true },
      },
    ];
    expect(ARMS_EARLY_GRAVE_EFFECTS).toEqual(arms);
    expect(armsDuel(4100, 'arms').sim.resolvedAbility('execute').effects).toEqual(arms);
  });

  it('the shared Early Grave, and so Fury, Protection and no-spec, is untouched', () => {
    expect(ABILITIES.execute.effects).toEqual([{ type: 'directDamage', min: 60, max: 75 }]);
    const fury = armsDuel(4100, 'fury').sim.resolvedAbility('execute');
    expect(fury.cost).toBe(0);
    expect(fury.effects).toEqual([
      { type: 'directDamage', min: 60, max: 75 },
      { type: 'gainResource', amount: 20 },
    ]);
    const prot = armsDuel(4100, 'prot').sim.resolvedAbility('execute');
    expect(prot.effects).toEqual([{ type: 'directDamage', min: 60, max: 75 }]);
  });

  it('the Arms tooltip teaches the difference through its spec note', () => {
    expect(ABILITIES.execute.specNotes?.arms).toContain('30 more of your rage');
    expect(ABILITIES.execute.specNotes?.arms).toContain('15 damage per point');
  });

  it('Sudden Death is 15% for 10 sec and rolls from weapon strikes too', () => {
    expect(SUDDEN_DEATH_CHANCE).toBe(0.15);
    expect(SUDDEN_DEATH_DURATION).toBe(10);
    expect(ABILITIES.sudden_death.description).toContain('15%');
  });
});

describe('Master Armorer text in every language', () => {
  afterEach(() => setLanguage('en'));
  it('names the live percentage (the authored locale strings bypass the effect)', () => {
    const arms = TALENTS.warrior.specs.find((s) => s.id === 'arms')!;
    const pct = Math.round((arms.mastery.effect.global?.masteryTwoHandDmgPct ?? 0) * 100);
    expect(pct).toBe(25);
    for (const lang of supportedLanguages) {
      setLanguage(lang);
      const text = tTalent({ kind: 'talentMastery', spec: arms, field: 'description' });
      expect(text, lang).toMatch(new RegExp(`(^|\\D)${pct}(\\D|$)`));
      expect(text, lang).not.toMatch(/(^|\D)10(\D|$)/);
    }
  });
});

describe('extraRageToConsume', () => {
  const spec = { max: 30, perRage: 10 };
  it('takes whole points up to the cap', () => {
    expect(extraRageToConsume(0, spec)).toBe(0);
    expect(extraRageToConsume(12.7, spec)).toBe(12);
    expect(extraRageToConsume(30, spec)).toBe(30);
    expect(extraRageToConsume(95, spec)).toBe(30);
  });
  it('takes nothing for a non-positive cap', () => {
    expect(extraRageToConsume(50, { max: 0, perRage: 10 })).toBe(0);
  });
});

describe('Early Grave extra-rage conversion (live cast)', () => {
  it('spends the cost plus up to 30 more rage', () => {
    const { sim, p } = armsDuel(4101);
    const cost = sim.resolvedAbility('execute').cost;
    p.resource = cost + 50;
    sim.castAbility('execute');
    expect(p.resource).toBe(20);

    const b = armsDuel(4101);
    b.p.resource = cost + 12;
    b.sim.castAbility('execute');
    expect(b.p.resource).toBe(0);
  });

  it('turns the extra rage into more damage on the same roll', () => {
    const run = (extra: number) => {
      const { sim, p, mob } = armsDuel(4102);
      p.resource = sim.resolvedAbility('execute').cost + extra;
      sim.castAbility('execute');
      return earlyGraveDamage(sim, mob.id);
    };
    const bare = run(0);
    const full = run(30);
    expect(bare).toBeGreaterThan(0);
    // 450 flat bonus before armor and mastery: the gap is far above rounding.
    expect(full - bare).toBeGreaterThan(150);
  });
});

describe('Early Grave extra rage: edge cases', () => {
  it('spends the extra rage even when the strike does not land', () => {
    const { sim, p, mob } = armsDuel(4105);
    const cost = sim.resolvedAbility('execute').cost;
    p.resource = cost + 40;
    // Every roll at 0: the attack table's first band (a miss).
    sim.rng.next = () => 0;
    sim.castAbility('execute');
    expect(p.resource).toBe(10);
    const strikes = sim
      .tick()
      .filter(
        (e: AnySim) => e.type === 'damage' && e.targetId === mob.id && e.ability === 'Early Grave',
      );
    expect(strikes.length).toBeGreaterThan(0);
    expect(strikes.every((e: AnySim) => e.amount === 0 && e.kind !== 'hit')).toBe(true);
  });

  it('a caster without rage converts nothing', () => {
    const p = { resourceType: 'mana', resource: 80 } as Entity;
    const bonus = consumeExtraRage(
      null as unknown as Parameters<typeof consumeExtraRage>[0],
      p,
      null as unknown as Parameters<typeof consumeExtraRage>[2],
      { max: 30, perRage: 15 },
    );
    expect(bonus).toBe(0);
    expect(p.resource).toBe(80);
  });
});

describe('the conversion runs only inside the execute window', () => {
  it('pins the gate on and reads the ability threshold', () => {
    const eg = ABILITIES.execute;
    expect(ARMS_EARLY_GRAVE_EFFECTS[0]).toMatchObject({ extraRage: { executeWindowOnly: true } });
    const gated = { max: 30, perRage: 15, executeWindowOnly: true };
    expect(extraRageApplies(eg, gated, { hp: 199, maxHp: 1000 })).toBe(true);
    expect(extraRageApplies(eg, gated, { hp: 200, maxHp: 1000 })).toBe(true);
    expect(extraRageApplies(eg, gated, { hp: 201, maxHp: 1000 })).toBe(false);
    const open = { max: 30, perRage: 15 };
    expect(extraRageApplies(eg, open, { hp: 1000, maxHp: 1000 })).toBe(true);
  });

  const freeGraveRageLeft = (targetHp: number) => {
    const { sim, p, mob } = armsDuel(4104);
    mob.hp = targetHp;
    p.resource = 60;
    sim.ctx.applyAura(p, {
      id: 'sudden_death',
      name: 'Sudden Death',
      kind: 'sudden_death',
      remaining: 10,
      duration: 10,
      value: 0,
      sourceId: p.id,
      school: 'physical',
    });
    sim.castAbility('execute');
    expect(p.auras.some((a: AnySim) => a.kind === 'sudden_death')).toBe(false);
    return p.resource;
  };

  it('a Sudden Death Early Grave on a healthy target keeps the rage', () => {
    expect(freeGraveRageLeft(900_000)).toBe(60);
  });

  it('the same free cast in execute range spends up to 30', () => {
    expect(freeGraveRageLeft(100_000)).toBe(30);
  });
});

describe('Sudden Death from weapon strikes', () => {
  it('Early Grave itself never re-arms the window', () => {
    expect(weaponStrikeRollsSuddenDeath('execute')).toBe(false);
    expect(weaponStrikeRollsSuddenDeath('slam')).toBe(true);
    expect(weaponStrikeRollsSuddenDeath('mortal_strike')).toBe(true);
  });

  // Cast one weapon strike with every rng.chance forced true, and count the
  // draws made at the Sudden Death chance: a direct pin of "one draw for Arms,
  // zero for every other spec", not just an outcome check.
  const strike = (spec: 'arms' | 'fury', abilityId: string) => {
    const { sim, p, mob } = armsDuel(4103, spec);
    const chances: number[] = [];
    sim.rng.chance = (pct: number) => {
      chances.push(pct);
      return true;
    };
    p.resource = 100;
    p.auras = p.auras.filter((a: AnySim) => a.kind !== 'sudden_death');
    const hpBefore = mob.hp;
    sim.castAbility(abilityId);
    return {
      landed: mob.hp < hpBefore,
      procced: p.auras.some((a: AnySim) => a.kind === 'sudden_death'),
      sdDraws: chances.filter((c) => c === SUDDEN_DEATH_CHANCE).length,
    };
  };

  it('a landed Arms weapon strike rolls once and can open the window', () => {
    const r = strike('arms', 'slam');
    expect(r.landed).toBe(true);
    expect(r.sdDraws).toBe(1);
    expect(r.procced).toBe(true);
  });

  it('Early Grave neither rolls nor opens it', () => {
    const r = strike('arms', 'execute');
    expect(r.landed).toBe(true);
    expect(r.sdDraws).toBe(0);
    expect(r.procced).toBe(false);
  });

  it('a landed Fury weapon strike draws nothing for Sudden Death', () => {
    const r = strike('fury', 'bloodthirst');
    expect(r.landed).toBe(true);
    expect(r.sdDraws).toBe(0);
    expect(r.procced).toBe(false);
  });
});
