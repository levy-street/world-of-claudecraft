import { describe, expect, it } from 'vitest';
import {
  frostIcicleCharges,
  frostMageAfterCast,
  ICE_LANCE_FROZEN_MULT,
  ICICLE_MAX,
  resolveFrozenCast,
  WINTERS_CHILL_CHARGES,
} from '../src/sim/combat/frost_mage';
import { ABILITIES, abilitiesKnownAt } from '../src/sim/content/classes';
import {
  computeTalentModifiers,
  emptyAllocation,
  type TalentAllocation,
} from '../src/sim/content/talents';
import { MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import type { PlayerMeta } from '../src/sim/sim';
import { Sim } from '../src/sim/sim';
import type { Aura, Entity, SimEvent } from '../src/sim/types';

// Rimeneedle (owner design 2026-07-14, combat/frost_mage.ts + content): the
// frost spender. Rimelance impacts and Frostglobe pulses bank Icicles (up to 5);
// at a full stack Rimeneedle is castable and consumes the whole stack. It deals
// a token hit that ignores Spell Power, freezes the target where it can, and
// always plants Winter's Chill, so the follow-up spells Shatter.

type TestSim = Sim & {
  nextId: number;
  players: Map<number, PlayerMeta>;
  addEntity(entity: Entity): void;
};

function makeSim(opts?: { spec?: string | null; seed?: number }): { sim: TestSim; p: Entity } {
  const sim = new Sim({
    seed: opts?.seed ?? 90210,
    playerClass: 'mage',
    autoEquip: true,
  }) as unknown as TestSim;
  sim.setPlayerLevel(20);
  const spec = opts?.spec === undefined ? 'frost' : opts.spec;
  if (spec !== null) expect(sim.setSpec(spec)).toBe(true);
  sim.tick();
  return { sim, p: sim.player };
}

function spawnTarget(sim: TestSim, p: Entity, dz = 8): Entity {
  const mob = createMob(sim.nextId++, MOBS.training_dummy, 20, {
    x: p.pos.x,
    y: p.pos.y,
    z: p.pos.z + dz,
  });
  mob.maxHp = 500000;
  mob.hp = 500000;
  mob.hostile = true;
  mob.aiState = 'idle';
  sim.addEntity(mob);
  p.facing = Math.atan2(mob.pos.x - p.pos.x, mob.pos.z - p.pos.z);
  sim.targetEntity(mob.id, p.id);
  return mob;
}

function damageEvents(events: SimEvent[], abilityName: string) {
  return events.filter(
    (e): e is Extract<SimEvent, { type: 'damage' }> =>
      e.type === 'damage' && e.ability === abilityName,
  );
}

function castAndResolve(
  sim: TestSim,
  p: Entity,
  abilityId: string,
  abilityName: string,
  maxTicks = 160,
): SimEvent[] {
  p.gcdRemaining = 0;
  p.resource = p.maxResource;
  sim.castAbility(abilityId);
  const events: SimEvent[] = [...sim.drainEvents()];
  for (let i = 0; i < maxTicks; i++) {
    events.push(...sim.tick());
    if (damageEvents(events, abilityName).length > 0) break;
  }
  return events;
}

// Rimeneedle landed on the caster's current target: its Winter's Chill is up.
function spikeLanded(sim: TestSim, p: Entity): boolean {
  const target = p.targetId == null ? undefined : sim.ctx.entities.get(p.targetId);
  return target?.auras.some((a) => a.id === 'winters_chill' && a.sourceId === p.id) ?? false;
}

function pushAura(e: Entity, aura: Partial<Aura> & Pick<Aura, 'id' | 'name' | 'kind'>): void {
  e.auras.push({
    value: 0,
    remaining: 999,
    duration: 999,
    school: 'frost',
    ...aura,
  } as Aura);
}

const alloc = (spec: string | null): TalentAllocation => ({ ...emptyAllocation(), spec });
const knownIds = (spec: string | null): Set<string> =>
  new Set(
    abilitiesKnownAt('mage', 20, computeTalentModifiers('mage', alloc(spec))).map((k) => k.def.id),
  );

describe('Rimeneedle content def', () => {
  it('pins the icicle-gated setup spender and its token hit', () => {
    const def = ABILITIES.glacial_spike;
    expect(def).toBeDefined();
    expect(def.name).toBe('Rimeneedle');
    expect(def.specs).toEqual(['frost']);
    // A 2.2 sec cast, no cooldown (the Icicle gate is the limiter).
    expect(def.castTime).toBe(2.2);
    expect(def.cooldown).toBe(0);
    expect(def.school).toBe('frost');
    // Gated on a FULL Icicles stack, which the cast consumes.
    expect(def.requiresAuraKind).toBe('icicles');
    expect(def.requiresAuraStacks).toBe(ICICLE_MAX);
    // A token hit plus the target root, one rank. The hit ignores Spell Power
    // (coefficient 0): at the default cast-time coefficient it would lift
    // sustained frost past the fire PvE floor. Its Winter's Chill rides
    // frostMageAfterCast, not an effect row.
    expect(def.ranks ?? []).toHaveLength(0);
    expect(def.effects).toEqual([
      { type: 'directDamage', min: 28, max: 36, spellPowerCoeff: 0 },
      { type: 'root', duration: 4 },
    ]);
  });

  it('its hit ignores Spell Power (same seed, same roll, any Spell Power)', () => {
    const hitWith = (spellPower: number) => {
      const { sim, p } = makeSim();
      spawnTarget(sim, p);
      p.spellPower = spellPower;
      pushAura(p, { id: 'icicles', name: 'Icicles', kind: 'icicles', stacks: ICICLE_MAX });
      const hits = damageEvents(
        castAndResolve(sim, p, 'glacial_spike', 'Rimeneedle'),
        'Rimeneedle',
      );
      expect(hits).toHaveLength(1);
      return hits[0].amount;
    };
    const base = hitWith(0);
    expect(base).toBeGreaterThan(0);
    expect(hitWith(2000)).toBe(base);
  });

  it('is a frost-only ability', () => {
    expect(knownIds('frost').has('glacial_spike')).toBe(true);
    expect(knownIds('fire').has('glacial_spike')).toBe(false);
    expect(knownIds(null).has('glacial_spike')).toBe(false);
  });
});

describe('Icicles build-up', () => {
  it('a Rimelance impact banks one Icicle, capped at ICICLE_MAX', () => {
    // Seed hunted (post-merge camp order) so the first 10 Rimelance casts all
    // LAND (a resisted bolt never impacts, so it banks nothing); the loop only
    // needs 7, the extra landed casts are margin. Under seed 90210 the merged
    // stream resists cast 5. Re-hunted from seed 11 after the Eastbrook camp
    // respacing merged in: world-gen draws 5 rng values per camp mob, so
    // thinning the zone-1 camps shifted every seed's stream and seed 11 now
    // resists cast 3. Seed 12 lands all 10 again, so the loop below is
    // unchanged. Re-hunted again when the Mirefen mudfin huts became solid
    // walls: the camp murlocs' wander now settles on other ticks, which shifts
    // the shared stream, and seed 12 resists cast 5. Seed 13 lands all 10.
    // Re-hunted for the wander fix around those huts (an idle pick inside a
    // hut wall is skipped for one more pause, mob/locomotion.ts): the stream
    // forks again and seed 13 banks nothing on cast 5. Seed 14 passes the loop.
    const { sim, p } = makeSim({ seed: 14 });
    spawnTarget(sim, p);
    expect(frostIcicleCharges(p.auras)).toBe(0);
    for (let n = 1; n <= ICICLE_MAX + 2; n++) {
      castAndResolve(sim, p, 'frostbolt', 'Rimelance');
      expect(frostIcicleCharges(p.auras)).toBe(Math.min(n, ICICLE_MAX));
    }
  });
});

describe('Rimeneedle gating + payoff', () => {
  it('does not cast below a full Icicle stack (the stack is untouched)', () => {
    const { sim, p } = makeSim();
    const target = spawnTarget(sim, p);
    pushAura(p, { id: 'icicles', name: 'Icicles', kind: 'icicles', stacks: ICICLE_MAX - 1 });
    p.gcdRemaining = 0;
    p.resource = p.maxResource;
    sim.castAbility('glacial_spike');
    const events: SimEvent[] = [...sim.drainEvents()];
    for (let i = 0; i < 160; i++) events.push(...sim.tick());
    // Blocked: no root planted, the Icicles are not spent.
    expect(target.auras.some((a) => a.kind === 'root')).toBe(false);
    expect(frostIcicleCharges(p.auras)).toBe(ICICLE_MAX - 1);
  });

  it('at a full stack it fires, consumes every Icicle, and freezes the target', () => {
    const { sim, p } = makeSim();
    const target = spawnTarget(sim, p);
    pushAura(p, { id: 'icicles', name: 'Icicles', kind: 'icicles', stacks: ICICLE_MAX });
    const events = castAndResolve(sim, p, 'glacial_spike', 'Rimeneedle');
    // It landed with its one token hit.
    expect(spikeLanded(sim, p)).toBe(true);
    const hits = damageEvents(events, 'Rimeneedle');
    expect(hits).toHaveLength(1);
    expect(hits[0].amount).toBeGreaterThan(0);
    // It consumed the whole Icicle stack.
    expect(frostIcicleCharges(p.auras)).toBe(0);
    // It froze the target (a root aura), so isRooted counts it as frozen and the
    // follow-up spells Shatter.
    expect(target.auras.some((a) => a.kind === 'root')).toBe(true);
  });

  // Issue #2632: Rimeneedle's cast bar completes (mana spent, cooldown armed)
  // several ticks before its frost bolt actually reaches the target (the
  // projectile travels at PROJECTILE_SPEED). A rapid second press landing in
  // that window used to re-check the Icicles gate, find it still at full stacks
  // (the aura was only removed once the bolt LANDED, inside runEffects), and get
  // wrongly accepted as a second legitimate cast off the same stack.
  it('rejects a second press made while the first bolt is still in flight (issue #2632)', () => {
    const { sim, p } = makeSim();
    spawnTarget(sim, p);
    pushAura(p, { id: 'icicles', name: 'Icicles', kind: 'icicles', stacks: ICICLE_MAX });
    p.gcdRemaining = 0;
    p.resource = p.maxResource;
    sim.castAbility('glacial_spike');
    const events: SimEvent[] = [...sim.drainEvents()];
    expect(
      events.some(
        (e) => e.type === 'castStart' && e.entityId === p.id && e.ability === 'glacial_spike',
      ),
    ).toBe(true);

    // Tick only far enough for the 2.0s cast bar to complete: the cast stops
    // successfully, but the bolt (roughly 6 ticks over the spawnTarget distance)
    // has not landed yet, so the Icicles gate is the only thing being tested.
    let castCompleted = false;
    for (let i = 0; i < 60 && !castCompleted; i++) {
      events.push(...sim.tick());
      castCompleted = events.some((e) => e.type === 'castStop' && e.entityId === p.id && e.success);
    }
    expect(castCompleted).toBe(true);
    expect(spikeLanded(sim, p)).toBe(false);

    // A rapid second press in that window: must be rejected outright, not
    // accepted as a fresh cast against the same (already-spent) Icicles stack.
    const beforeSecondPress = events.length;
    p.gcdRemaining = 0;
    p.resource = p.maxResource;
    sim.castAbility('glacial_spike');
    events.push(...sim.drainEvents());
    const secondPressEvents = events.slice(beforeSecondPress);
    expect(
      secondPressEvents.some(
        (e) => e.type === 'castStart' && e.entityId === p.id && e.ability === 'glacial_spike',
      ),
    ).toBe(false);
    expect(secondPressEvents.some((e) => e.type === 'error')).toBe(true);

    // Let the first (and only accepted) bolt land, then confirm exactly one
    // Rimeneedle flew and landed, and the whole Icicle stack was spent once.
    for (let i = 0; i < 20; i++) events.push(...sim.tick());
    expect(
      events.filter(
        (e) => e.type === 'spellfx' && e.sourceId === p.id && e.ability === 'glacial_spike',
      ),
    ).toHaveLength(1);
    expect(spikeLanded(sim, p)).toBe(true);
    expect(frostIcicleCharges(p.auras)).toBe(0);
  });
});

// Rimeneedle's boss-relevant payoff: its root never lands on a crowd-control
// immune target (raid bosses, the boss dummies), so the impact also plants
// Winter's Chill, the debuff Winterlash plants. Its charges are not crowd
// control, so the follow-up Ice Lances Shatter for their 3x even on a boss.
describe("Rimeneedle plants Winter's Chill", () => {
  const chillOf = (e: Entity) => e.auras.find((a) => a.kind === 'winters_chill');

  it('plants full charges on a crowd-control-immune target, which the next Ice Lances spend', () => {
    const { sim, p } = makeSim();
    const target = spawnTarget(sim, p);
    target.ccImmune = true;
    pushAura(p, { id: 'icicles', name: 'Icicles', kind: 'icicles', stacks: ICICLE_MAX });
    const events = castAndResolve(sim, p, 'glacial_spike', 'Rimeneedle');
    // The token hit lands even where the freeze cannot.
    expect(damageEvents(events, 'Rimeneedle')).toHaveLength(1);
    // The freeze bounced off, but Winter's Chill landed with its full charges.
    expect(target.auras.some((a) => a.kind === 'root')).toBe(false);
    expect(chillOf(target)?.charges).toBe(WINTERS_CHILL_CHARGES);
    expect(chillOf(target)?.sourceId).toBe(p.id);

    const meta = sim.players.get(p.id) as PlayerMeta;
    for (let n = WINTERS_CHILL_CHARGES - 1; n >= 0; n--) {
      expect(resolveFrozenCast(sim.ctx, p, meta, ABILITIES.ice_lance, target)).toEqual({
        treatAsFrozen: true,
        damageMult: ICE_LANCE_FROZEN_MULT,
      });
      expect(chillOf(target)?.charges ?? 0).toBe(n);
    }
    // Both charges spent: the third Ice Lance is an ordinary one.
    expect(resolveFrozenCast(sim.ctx, p, meta, ABILITIES.ice_lance, target).treatAsFrozen).toBe(
      false,
    );
  });

  it('still freezes a target that can be frozen, and the freeze spends no charge', () => {
    const { sim, p } = makeSim();
    const target = spawnTarget(sim, p);
    pushAura(p, { id: 'icicles', name: 'Icicles', kind: 'icicles', stacks: ICICLE_MAX });
    castAndResolve(sim, p, 'glacial_spike', 'Rimeneedle');
    expect(target.auras.some((a) => a.kind === 'root')).toBe(true);
    expect(chillOf(target)?.charges).toBe(WINTERS_CHILL_CHARGES);
    // An Ice Lance into the mage's own freeze Shatters without touching the chill.
    const meta = sim.players.get(p.id) as PlayerMeta;
    expect(resolveFrozenCast(sim.ctx, p, meta, ABILITIES.ice_lance, target).treatAsFrozen).toBe(
      true,
    );
    expect(chillOf(target)?.charges).toBe(WINTERS_CHILL_CHARGES);
  });

  it('plants nothing when the cast is refused below a full Icicle stack', () => {
    const { sim, p } = makeSim();
    const target = spawnTarget(sim, p);
    target.ccImmune = true;
    pushAura(p, { id: 'icicles', name: 'Icicles', kind: 'icicles', stacks: ICICLE_MAX - 1 });
    p.gcdRemaining = 0;
    p.resource = p.maxResource;
    sim.castAbility('glacial_spike');
    const events: SimEvent[] = [...sim.drainEvents()];
    for (let i = 0; i < 160; i++) events.push(...sim.tick());
    // Refused (the stack is untouched and no spike ever flew), so nothing planted.
    expect(events.some((e) => e.type === 'castStart' && e.ability === 'glacial_spike')).toBe(false);
    expect(frostIcicleCharges(p.auras)).toBe(ICICLE_MAX - 1);
    expect(chillOf(target)).toBeUndefined();
  });

  it('plants nothing when the spike is resisted (the Icicles are still spent)', () => {
    const { sim, p } = makeSim();
    const target = spawnTarget(sim, p);
    target.ccImmune = true;
    pushAura(p, { id: 'icicles', name: 'Icicles', kind: 'icicles', stacks: ICICLE_MAX });
    // Every chance roll fails, so the spell hit roll fails: a guaranteed resist.
    sim.ctx.rng.chance = () => false;
    const events = castAndResolve(sim, p, 'glacial_spike', 'Rimeneedle');
    const spikes = damageEvents(events, 'Rimeneedle');
    expect(spikes).toHaveLength(1);
    expect(spikes[0].kind).toBe('resist');
    expect(frostIcicleCharges(p.auras)).toBe(0);
    expect(chillOf(target)).toBeUndefined();
  });

  it('is inert for a mage not committed to frost', () => {
    const { sim, p } = makeSim({ spec: null });
    const target = spawnTarget(sim, p);
    const meta = sim.players.get(p.id) as PlayerMeta;
    frostMageAfterCast(sim.ctx, p, meta, ABILITIES.glacial_spike, target);
    expect(chillOf(target)).toBeUndefined();
  });

  it('draws no rng: the plant leaves the shared stream untouched', () => {
    const { sim, p } = makeSim();
    const target = spawnTarget(sim, p);
    const meta = sim.players.get(p.id) as PlayerMeta;
    let draws = 0;
    sim.ctx.rng.setObserver(() => draws++);
    frostMageAfterCast(sim.ctx, p, meta, ABILITIES.glacial_spike, target);
    sim.ctx.rng.setObserver(null);
    expect(chillOf(target)?.charges).toBe(WINTERS_CHILL_CHARGES);
    expect(draws).toBe(0);
  });
});
