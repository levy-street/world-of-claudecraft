// Direct unit tests for src/sim/combat/casting_lifecycle.ts (C4a). These drive the
// EXPORTED module functions against a real Sim's SimContext (sim.ctx) so the moved
// branches are exercised on their own, independent of the parity golden: a timed
// cast start -> progress -> finish (applyAbility -> runEffects), a channel start ->
// tick -> finish, an interrupt (cancelCast), a pushback (timed + channel branches),
// and a determinism/replay assertion. Proves the extracted module is callable and the
// move preserved behavior.

import { describe, expect, it } from 'vitest';
import {
  cancelCast,
  castAbility,
  pushbackCast,
  updateCasting,
} from '../src/sim/combat/casting_lifecycle';
import { handleDeath } from '../src/sim/combat/damage';
import { ABILITIES } from '../src/sim/content/classes';
import { BUILTIN_WORLD, LAKE, MOBS } from '../src/sim/data';
import { clearNythraxisWardChannelCast } from '../src/sim/encounters/nythraxis';
import { createMob } from '../src/sim/entity';
import { ACTIONS, applyAction } from '../src/sim/obs';
import { startFishing } from '../src/sim/professions/fishing';
import { advancePendingProjectiles } from '../src/sim/projectile_travel';
import { Sim } from '../src/sim/sim';
import { readyArenaFighter } from '../src/sim/social/arena';
import { fiestaDownEntity } from '../src/sim/social/fiesta';
import { releasePlayerSpirit, resurrectAtSpiritHealer } from '../src/sim/spirit';
import type { Aura, Entity, PlayerClass, WorldContent } from '../src/sim/types';
import {
  CAST_PUSHBACK_SEC,
  CAST_QUEUE_WINDOW_SEC,
  CHANNEL_PUSHBACK_FRACTION,
  DT,
  FISHING_CAST_ID,
  GATHER_CAST_ID,
} from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import { placeAtHarvestSpot, siteNodeId, standSiteNode } from './helpers/harvest_spot';
import { placePlayerInOpenField } from './helpers/open_field';

type AnySim = Sim & Record<string, any>;
type AnyEntity = Entity & Record<string, any>;

// Every test spawns its own target via createMob (and spirit healers come from
// the OVERWORLD_GRAVEYARDS constant, not WorldContent), so no assertion reads
// ambient camps/npcs/ground objects: strip them to keep each Sim and tick cheap
// (the dot_final_tick subsystem-world pattern).
const CAST_TEST_WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: {},
  groundObjects: [],
};

function makeSim(cls: PlayerClass, level: number): { sim: AnySim; p: AnyEntity; meta: any } {
  const sim = new Sim({
    seed: 99,
    playerClass: cls,
    autoEquip: true,
    world: CAST_TEST_WORLD,
  }) as AnySim;
  sim.setPlayerLevel(level);
  placePlayerInOpenField(sim);
  const p = sim.player as AnyEntity;
  const meta = sim.players.get(p.id);
  p.resource = p.maxResource;
  return { sim, p, meta };
}

// An idle hostile target in range + faced, so an offensive cast passes its guards.
function spawnTarget(sim: AnySim, p: AnyEntity, level = 1, dz = 6): AnyEntity {
  const mob = createMob(sim.nextId++, MOBS.forest_wolf, level, {
    x: p.pos.x,
    y: p.pos.y,
    z: p.pos.z + dz,
  }) as AnyEntity;
  mob.maxHp = 5000;
  mob.hp = 5000;
  mob.hostile = true;
  mob.aiState = 'idle';
  sim.addEntity(mob);
  p.facing = Math.atan2(mob.pos.x - p.pos.x, mob.pos.z - p.pos.z);
  sim.targetEntity(mob.id, p.id);
  return mob;
}

// Drive the per-tick lifecycle directly until the cast clears (guarded).
function drainCast(sim: AnySim, p: AnyEntity, meta: any): number {
  let n = 0;
  while (p.castingAbility && n++ < 1000) updateCasting(sim.ctx, p, meta);
  return n;
}

// A hostile mob that is currently ATTACKING the player (Entity.aggroTargetId),
// but never selected as the player's target: the fixture auto-acquire-on-cast
// (issue #2787) is meant to find. Never calls sim.targetEntity.
function spawnAttacker(sim: AnySim, p: AnyEntity, dz: number, level = 1): AnyEntity {
  const mob = createMob(sim.nextId++, MOBS.forest_wolf, level, {
    x: p.pos.x,
    y: p.pos.y,
    z: p.pos.z + dz,
  }) as AnyEntity;
  mob.maxHp = 5000;
  mob.hp = 5000;
  mob.hostile = true;
  mob.aiState = 'chase';
  mob.aggroTargetId = p.id;
  sim.addEntity(mob);
  return mob;
}

describe('casting_lifecycle: timed cast start -> progress -> finish', () => {
  it('starts a timed cast (gcd armed, state set) and resolves the ability on completion', () => {
    const { sim, p, meta } = makeSim('priest', 12);
    p.hp = Math.max(1, p.maxHp - 500);
    const hp0 = p.hp;
    // Whispered Prayer (friendly, never misses) so finish -> applyAbility -> runEffects is observable.
    castAbility(sim.ctx, 'lesser_heal', p.id);
    expect(p.castingAbility).toBe('lesser_heal');
    expect(p.castRemaining).toBeGreaterThan(0);
    expect(p.gcdRemaining).toBeGreaterThan(0);
    const ticks = drainCast(sim, p, meta);
    expect(p.castingAbility).toBeNull(); // FINISHED via updateCasting
    expect(ticks).toBeGreaterThan(1); // actually progressed over multiple ticks
    expect(p.hp).toBeGreaterThan(hp0); // applyAbility ran the heal effect
  });

  it('resolves a completed hostile cast against the target selected at cast start', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    const firstTarget = spawnTarget(sim, p, 12, 6);
    const firstHp0 = firstTarget.hp;
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBe('fireball');
    expect(p.castTargetId).toBe(firstTarget.id);

    const secondTarget = spawnTarget(sim, p, 12, 8);
    const secondHp0 = secondTarget.hp;
    expect(p.targetId).toBe(secondTarget.id);
    sim.rng.chance = () => true;
    drainCast(sim, p, meta);

    expect(p.castingAbility).toBeNull();
    expect(p.castTargetId).toBeNull();
    expect(sim.ctx.pendingProjectiles[0]?.targetId).toBe(firstTarget.id);
    for (let i = 0; i < 200 && sim.ctx.pendingProjectiles.length > 0; i++)
      advancePendingProjectiles(sim.ctx);
    expect(firstTarget.hp).toBeLessThan(firstHp0);
    expect(secondTarget.hp).toBe(secondHp0);
  });

  it('cancels a plain timed (non-channel) hostile cast the instant its locked target dies', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    const mob = spawnTarget(sim, p, 12, 6);
    sim.drainEvents();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBe('fireball');
    expect(p.castTargetId).toBe(mob.id);
    expect(p.castRemaining).toBeGreaterThan(1); // well short of the 1.5s cast's natural finish

    handleDeath(sim.ctx, mob, p); // another source (an AoE, a DoT tick, ...) kills it mid-cast
    updateCasting(sim.ctx, p, meta); // the very next tick catches it, no waiting for a pulse

    expect(p.castingAbility).toBeNull(); // interrupted immediately, never ran to completion
    expect(p.castTargetId).toBeNull();
    expect(p.castRemaining).toBe(0);
    const events = sim.drainEvents();
    const stops = events.filter((e: any) => e.type === 'castStop' && e.entityId === p.id);
    expect(stops.some((e: any) => e.success === false)).toBe(true); // a genuine cancel
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'error',
        text: 'You have no target.',
        reason: 'target_dead',
      }),
    );
    expect(sim.ctx.pendingProjectiles.length).toBe(0); // the cast never resolved into a hit
  });

  it('cancels a plain timed hostile cast when its locked target is removed from the world entirely (not merely marked dead)', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    const mob = spawnTarget(sim, p, 12, 6);
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castTargetId).toBe(mob.id);
    sim.drainEvents();

    sim.entities.delete(mob.id); // despawned/removed outright, never marked .dead
    updateCasting(sim.ctx, p, meta);

    expect(p.castingAbility).toBeNull();
    const events = sim.drainEvents();
    expect(
      events.some((e: any) => e.type === 'castStop' && e.entityId === p.id && e.success === false),
    ).toBe(true);
    // A target that vanished, rather than one confirmed dead, carries no
    // target_dead reason (mirrors castAbility's own start-time gate).
    const errEvent = events.find((e: any) => e.type === 'error') as any;
    expect(errEvent?.text).toBe('You have no target.');
    expect(errEvent?.reason).toBeUndefined();
  });

  it('does NOT cancel a channeling cast via the new tick-level check (channels keep their own per-pulse target check)', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    expect(sim.setSpec('arcane')).toBe(true);
    const mob = spawnTarget(sim, p, 12, 6);
    p.resource = p.maxResource;
    castAbility(sim.ctx, 'arcane_missiles', p.id);
    expect(p.channeling).toBe(true);
    expect(p.castTargetId).toBe(mob.id);

    handleDeath(sim.ctx, mob, p); // dies well before the 1s-interval first pulse
    updateCasting(sim.ctx, p, meta); // one tick later: the new timed-cast check must not fire here

    expect(p.castingAbility).toBe('arcane_missiles'); // still running; only the per-pulse check may cancel it
    expect(p.channeling).toBe(true);
  });

  it('does not cancel a combat-resurrection cast even though its (deliberately dead) target stays dead', () => {
    const { sim, p, meta } = makeSim('mage', 20);
    expect(sim.setSpec('arcane')).toBe(true);
    const ally = sim.entities.get(sim.addPlayer('warrior', 'Fallen')) as AnyEntity;
    placePlayerInOpenField(sim, ally.id, { x: 2 });
    sim.partyInvite(ally.id, p.id);
    sim.partyAccept(ally.id);
    ally.dead = true;
    ally.hp = 0;
    ally.corpsePos = { ...ally.pos };
    p.resource = p.maxResource;
    sim.targetEntity(ally.id, p.id);
    castAbility(sim.ctx, 'temporal_reversal', p.id);
    expect(p.castingAbility).toBe('temporal_reversal');
    expect(p.castTargetId).toBe(ally.id);

    for (let i = 0; i < 10; i++) updateCasting(sim.ctx, p, meta); // well inside the 2s cast

    // The new dead/gone-target check is excluded for targetsDead casts (its own
    // reach/dead-ally gate above already owns this); it must still be running.
    expect(p.castingAbility).toBe('temporal_reversal');
  });

  it('does not cancel a friendly heal when its target dies mid-cast (still falls back to self at completion)', () => {
    const { sim, p, meta } = makeSim('priest', 12);
    const ally = sim.entities.get(sim.addPlayer('warrior', 'Ally')) as AnyEntity;
    placePlayerInOpenField(sim, ally.id, { x: 2 });
    p.hp = Math.max(1, p.maxHp - 500);
    const selfHp0 = p.hp;
    sim.targetEntity(ally.id, p.id);
    castAbility(sim.ctx, 'lesser_heal', p.id);
    expect(p.castingAbility).toBe('lesser_heal');
    expect(p.castTargetId).toBe(ally.id);

    handleDeath(sim.ctx, ally, null); // the heal target dies mid-cast

    for (let i = 0; i < 3; i++) {
      updateCasting(sim.ctx, p, meta);
      expect(p.castingAbility).toBe('lesser_heal'); // never cancelled early by the new check
    }
    drainCast(sim, p, meta);

    expect(p.castingAbility).toBeNull(); // ran to its natural completion
    expect(p.hp).toBeGreaterThan(selfHp0); // resolveFriendlyTarget fell back to the caster
  });

  it('resolves a completed friendly heal against the target locked at cast start', () => {
    const { sim, p, meta } = makeSim('priest', 12);
    const ally = sim.entities.get(sim.addPlayer('warrior', 'Ally')) as AnyEntity;
    const bystander = sim.entities.get(sim.addPlayer('rogue', 'Bystander')) as AnyEntity;
    placePlayerInOpenField(sim, ally.id, { x: 2 });
    placePlayerInOpenField(sim, bystander.id, { x: 4 });
    ally.hp = Math.max(1, ally.maxHp - 500);
    bystander.hp = Math.max(1, bystander.maxHp - 500);
    const allyHp0 = ally.hp;
    const bystanderHp0 = bystander.hp;

    sim.targetEntity(ally.id, p.id);
    castAbility(sim.ctx, 'lesser_heal', p.id);
    expect(p.castingAbility).toBe('lesser_heal');
    expect(p.castTargetId).toBe(ally.id);

    sim.targetEntity(bystander.id, p.id); // retarget mid-cast
    expect(p.targetId).toBe(bystander.id);
    drainCast(sim, p, meta);

    expect(p.castingAbility).toBeNull();
    expect(p.castTargetId).toBeNull();
    expect(ally.hp).toBeGreaterThan(allyHp0); // the heal landed on the locked target
    expect(bystander.hp).toBe(bystanderHp0); // the current target got nothing
  });
});

describe('casting_lifecycle: Vanish escape stealth blocks a hostile cast (issue #2426)', () => {
  function vanishAura(sourceId: number): Aura {
    return {
      id: 'vanish',
      name: 'Smokefade',
      kind: 'stealth',
      remaining: 10,
      duration: 10,
      value: 0.5,
      sourceId,
      school: 'physical',
    };
  }

  it('refuses to start a hostile cast against a target that just vanished', () => {
    const { sim, p } = makeSim('mage', 12);
    const target = spawnTarget(sim, p, 12, 6);
    const hp0 = target.hp;
    target.auras.push(vanishAura(target.id));
    const errors: Array<Record<string, any>> = [];
    const orig = (sim as any).emit.bind(sim);
    (sim as any).emit = (e: Record<string, any>) => {
      errors.push(e);
      orig(e);
    };
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBeNull(); // never started
    expect(errors.some((e) => e.type === 'error' && e.text === 'You have no target.')).toBe(true);
    expect(target.hp).toBe(hp0);
  });

  it('still starts the cast against a target that has an ordinary (non-escape) stealth aura', () => {
    // Only Vanish's aura (id 'vanish') carries escape semantics (hasEscapeStealth,
    // threat.ts); this pins that the new gate is scoped to that aura, not to every
    // 'stealth'-kind buff.
    const { sim, p } = makeSim('mage', 12);
    const target = spawnTarget(sim, p, 12, 6);
    target.auras.push({
      id: 'some_other_stealth',
      name: 'Test Cloak',
      kind: 'stealth',
      remaining: 10,
      duration: 10,
      value: 0.5,
      sourceId: target.id,
      school: 'physical',
    });
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBe('fireball');
  });
});

describe('casting_lifecycle: auto-acquire on cast with no target (issue #2787)', () => {
  it('acquires the nearest ATTACKING mob over a closer idle one', () => {
    const { sim, p } = makeSim('mage', 12);
    const idleNear = spawnTarget(sim, p, 1, 4); // idle, closer, never attacking
    idleNear.aiState = 'idle';
    const attackerFar = spawnAttacker(sim, p, 12); // farther, but actually attacking
    sim.targetEntity(null, p.id); // spawnTarget above selected idleNear; clear it
    expect(p.targetId).toBeNull();

    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.targetId).toBe(attackerFar.id);
    expect(p.castingAbility).toBe('fireball'); // the cast actually started
    expect(p.castTargetId).toBe(attackerFar.id);
  });

  it('among several attackers, picks the nearest one', () => {
    const { sim, p } = makeSim('mage', 12);
    const near = spawnAttacker(sim, p, 6);
    const mid = spawnAttacker(sim, p, 14);
    const far = spawnAttacker(sim, p, 22);
    expect(p.targetId).toBeNull();

    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.targetId).toBe(near.id);
    void mid;
    void far;
  });

  it('never overrides an existing target, even one nearer than the attacker', () => {
    const { sim, p } = makeSim('mage', 12);
    const selected = spawnTarget(sim, p, 1, 15); // explicitly targeted, farther away
    const attacker = spawnAttacker(sim, p, 6); // closer, actively attacking, but not selected
    expect(p.targetId).toBe(selected.id);

    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.targetId).toBe(selected.id); // unchanged
    expect(p.castTargetId).toBe(selected.id);
    void attacker;
  });

  it('still errors "You have no target." when no mob is attacking the player', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p); // an idle mob exists, but is never targeted here
    sim.targetEntity(null, p.id);
    const errors: Array<Record<string, any>> = [];
    const orig = (sim as any).emit.bind(sim);
    (sim as any).emit = (e: Record<string, any>) => {
      errors.push(e);
      orig(e);
    };

    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.targetId).toBeNull();
    expect(p.castingAbility).toBeNull();
    expect(errors.some((e) => e.type === 'error' && e.text === 'You have no target.')).toBe(true);
  });

  it('also auto-acquires for a dual-purpose (targetType "any") ability', () => {
    // The generic 'any' acquire arm has no LIVE consumer on this line: the
    // paladin overhaul retired holy_shock to legacy-hidden, and Unleash
    // Weapon resolves its own target before this arm runs. Unhide the legacy
    // exemplar for the pin (restored below) so the arm stays guarded for the
    // next dual-purpose ability that ships.
    const { sim, p } = makeSim('paladin', 12);
    ABILITIES.holy_shock.hiddenFromPlayer = false;
    try {
      sim.setSpec('holy');
      const attacker = spawnAttacker(sim, p, 8);
      expect(p.targetId).toBeNull();

      castAbility(sim.ctx, 'holy_shock', p.id);
      expect(p.targetId).toBe(attacker.id);
    } finally {
      ABILITIES.holy_shock.hiddenFromPlayer = true;
    }
    expect(p.castingAbility).toBeNull(); // holy_shock is instant (castTime 0)
  });

  it('flows the auto-acquired target through a TIMED cast to completion (applyAbility)', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    const attacker = spawnAttacker(sim, p, 10);
    const hp0 = attacker.hp;
    sim.rng.chance = () => true; // guarantee the hit lands

    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castTargetId).toBe(attacker.id);
    drainCast(sim, p, meta);
    expect(p.castingAbility).toBeNull();
    for (let i = 0; i < 200 && sim.ctx.pendingProjectiles.length > 0; i++)
      advancePendingProjectiles(sim.ctx);
    expect(attacker.hp).toBeLessThan(hp0); // resolved against the auto-acquired mob
  });

  it('behaves identically through the headless RL action path (applyAction/ability_N)', () => {
    // Offline/server path: a direct castAbility call.
    const direct = makeSim('mage', 12);
    const directAttacker = spawnAttacker(direct.sim, direct.p, 10);
    castAbility(direct.sim.ctx, 'fireball', direct.p.id);

    // Headless RL path: the exact same castAbilityBySlot call the RL env's
    // applyAction dispatches for an 'ability_N' action (src/sim/obs.ts).
    const headless = makeSim('mage', 12);
    const headlessAttacker = spawnAttacker(headless.sim, headless.p, 10);
    const slot = headless.meta.known.findIndex((k: any) => k.def.id === 'fireball');
    expect(slot).toBeGreaterThanOrEqual(0);
    applyAction(headless.sim, ACTIONS.indexOf(`ability_${slot + 1}` as (typeof ACTIONS)[number]));

    expect(headless.p.targetId).toBe(headlessAttacker.id);
    expect(headless.p.castingAbility).toBe(direct.p.castingAbility);
    expect(direct.p.targetId).toBe(directAttacker.id);
  });
});

describe('casting_lifecycle: channel start -> tick -> finish', () => {
  it('starts Consume damage on the first channel update instead of waiting one second', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    const mob = spawnTarget(sim, p);
    const mobHp0 = mob.hp;

    castAbility(sim.ctx, 'drain_life', p.id);
    updateCasting(sim.ctx, p, meta);

    expect(p.channelTicksLeft).toBe(2);
    expect(sim.ctx.pendingProjectiles).toHaveLength(1);
    for (let tick = 0; tick < 20 && mob.hp === mobHp0; tick++) {
      advancePendingProjectiles(sim.ctx);
    }
    expect(mob.hp).toBeLessThan(mobHp0);
  });

  it('starts a channel (channeling, resource spent at START), ticks drain, then finishes', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    const mob = spawnTarget(sim, p);
    p.hp = Math.max(1, p.maxHp - 300);
    const res0 = p.resource;
    castAbility(sim.ctx, 'drain_life', p.id);
    expect(p.castingAbility).toBe('drain_life');
    expect(p.channeling).toBe(true);
    expect(p.resource).toBeLessThan(res0); // channels spend at START
    const mobHp0 = mob.hp;
    const ticks = drainCast(sim, p, meta);
    expect(p.castingAbility).toBeNull(); // channel ran to completion
    expect(ticks).toBeGreaterThan(1);
    // Each channel bolt deals its damage when it reaches the target (projectile_travel),
    // a few ticks after it is fired: let the last bolts land.
    for (let i = 0; i < 20 && mob.hp >= mobHp0; i++) sim.tick();
    expect(mob.hp).toBeLessThan(mobHp0); // applyChannelTick dealt drain damage
  });

  it('keeps channel ticks on the target locked at channel start after retargeting', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    const first = spawnTarget(sim, p, 12, 6);
    const firstHp0 = first.hp;
    sim.drainEvents();
    castAbility(sim.ctx, 'drain_life', p.id);
    expect(p.channeling).toBe(true);
    expect(p.castTargetId).toBe(first.id);

    const second = spawnTarget(sim, p, 12, 8); // spawnTarget also retargets p to it
    const secondHp0 = second.hp;
    expect(p.targetId).toBe(second.id);
    drainCast(sim, p, meta);

    const stops = sim
      .drainEvents()
      .filter((e: any) => e.type === 'castStop' && e.entityId === p.id);
    expect(stops.some((e: any) => e.success === false)).toBe(false); // never cancelled
    for (let i = 0; i < 200 && sim.ctx.pendingProjectiles.length > 0; i++)
      advancePendingProjectiles(sim.ctx);
    expect(first.hp).toBeLessThan(firstHp0); // ticks kept hitting the locked target
    expect(second.hp).toBe(secondHp0); // the new current target was never drained
  });

  it('keeps a channel ticking when the current target is cleared mid-channel', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    const mob = spawnTarget(sim, p, 12, 6);
    const mobHp0 = mob.hp;
    sim.drainEvents();
    castAbility(sim.ctx, 'drain_life', p.id);
    expect(p.castTargetId).toBe(mob.id);

    for (let i = 0; i < 25; i++) updateCasting(sim.ctx, p, meta); // past the 1s tick
    sim.targetEntity(null, p.id); // clear the current target mid-channel
    expect(p.targetId).toBeNull();
    for (let i = 0; i < 25; i++) updateCasting(sim.ctx, p, meta); // crosses the 2s tick
    expect(p.castingAbility).toBe('drain_life'); // NOT cancelled by the cleared target
    expect(p.channeling).toBe(true);

    drainCast(sim, p, meta);
    const stops = sim
      .drainEvents()
      .filter((e: any) => e.type === 'castStop' && e.entityId === p.id);
    expect(stops.some((e: any) => e.success === false)).toBe(false); // never cancelled
    expect((stops.at(-1) as any)?.success).toBe(true); // ran to completion
    for (let i = 0; i < 200 && sim.ctx.pendingProjectiles.length > 0; i++)
      advancePendingProjectiles(sim.ctx);
    expect(mob.hp).toBeLessThan(mobHp0); // the locked target kept taking ticks
  });

  it('cancels the channel when the locked target dies mid-channel', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    const mob = spawnTarget(sim, p, 12, 6);
    sim.drainEvents();
    castAbility(sim.ctx, 'drain_life', p.id);
    expect(p.castTargetId).toBe(mob.id);

    for (let i = 0; i < 22; i++) updateCasting(sim.ctx, p, meta); // the 1s tick fired
    expect(p.castingAbility).toBe('drain_life');
    handleDeath(sim.ctx, mob, p); // the locked target dies mid-channel
    for (let i = 0; i < 25 && p.castingAbility; i++) updateCasting(sim.ctx, p, meta);

    expect(p.castingAbility).toBeNull(); // the 2s tick found a dead locked target
    expect(p.channeling).toBe(false);
    expect(p.castTargetId).toBeNull();
    expect(p.castRemaining).toBe(0);
    // cancelCast emitted castStop(success:false). (updateCasting's channel branch also
    // emits a trailing success:true because the cancel zeroed castRemaining, a
    // pre-existing quirk of mid-tick cancellation, so assert on the cancel event.)
    const stops = sim
      .drainEvents()
      .filter((e: any) => e.type === 'castStop' && e.entityId === p.id);
    expect(stops.some((e: any) => e.success === false)).toBe(true);
  });

  it('keeps Litany of Woe on the existing projectile channel path', () => {
    const { sim, p } = makeSim('priest', 20);
    const mob = spawnTarget(sim, p, 20, 6);
    sim.drainEvents();
    castAbility(sim.ctx, 'mind_flay', p.id);

    const events: any[] = [];
    for (let tick = 0; tick < 25; tick++) events.push(...sim.tick());

    expect(
      events.some(
        (event) =>
          event.type === 'spellfx' &&
          event.fx === 'projectile' &&
          event.sourceId === p.id &&
          event.targetId === mob.id,
      ),
    ).toBe(true);
  });
});

describe('casting_lifecycle: interrupt (cancelCast)', () => {
  it('clears cast state and emits castStop(success:false)', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    sim.drainEvents();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBe('fireball');
    cancelCast(sim.ctx, p);
    expect(p.castingAbility).toBeNull();
    expect(p.channeling).toBe(false);
    expect(p.castRemaining).toBe(0);
    const stop = sim.drainEvents().find((e: any) => e.type === 'castStop' && e.entityId === p.id);
    expect(stop).toBeTruthy();
    expect((stop as any).success).toBe(false);
  });

  it('clears the locked cast target on interrupt', () => {
    const { sim, p } = makeSim('mage', 12);
    const mob = spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castTargetId).toBe(mob.id);
    cancelCast(sim.ctx, p);
    expect(p.castTargetId).toBeNull();
  });
});

// A press already moving used to start the cast anyway, arming the GCD, only for
// player_motion's own move-to-cancel check to kill it on the very next tick (the same
// held movement keys never went away): a full GCD spent for a cast that never had a
// chance to complete. These pin the fix: the press is denied outright while movement
// input is held, before the GCD or any cost/proc is touched.
describe('casting_lifecycle: a movement-sensitive press denies outright while already moving', () => {
  it('denies a normal timed cast press and never arms the GCD', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    spawnTarget(sim, p);
    meta.moveInput.forward = true;
    sim.drainEvents();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBeNull();
    expect(p.gcdRemaining).toBe(0);
    const events = sim.drainEvents();
    expect(
      events.some(
        (e: any) =>
          e.type === 'error' && e.pid === p.id && e.text === "You can't cast while moving.",
      ),
    ).toBe(true);
  });

  it('denies a channel press and never arms the GCD', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    expect(sim.setSpec('arcane')).toBe(true);
    spawnTarget(sim, p);
    meta.moveInput.strafeLeft = true;
    castAbility(sim.ctx, 'arcane_missiles', p.id);
    expect(p.castingAbility).toBeNull();
    expect(p.channeling).toBe(false);
    expect(p.gcdRemaining).toBe(0);
  });

  it('starts the cast normally once movement input is released', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    spawnTarget(sim, p);
    meta.moveInput.forward = true;
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBeNull(); // denied while moving
    meta.moveInput.forward = false;
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBe('fireball');
    expect(p.gcdRemaining).toBeGreaterThan(0);
  });

  it('starts a normal timed cast while rooted even if movement input is held', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    spawnTarget(sim, p);
    p.auras.push({
      id: 'test_root',
      name: 'Test Root',
      kind: 'root',
      remaining: 3,
      duration: 3,
      value: 0,
      sourceId: p.id,
      school: 'nature',
    });
    meta.moveInput.forward = true;
    sim.drainEvents();

    castAbility(sim.ctx, 'fireball', p.id);

    expect(p.castingAbility).toBe('fireball');
    expect(p.gcdRemaining).toBeGreaterThan(0);
    expect(
      sim
        .drainEvents()
        .some(
          (e: any) =>
            e.type === 'error' && e.pid === p.id && e.text === "You can't cast while moving.",
        ),
    ).toBe(false);
  });

  it('still starts a def-level castWhileMoving ability while moving (mobility is unaffected)', () => {
    ABILITIES.fireball.castWhileMoving = true;
    try {
      const { sim, p, meta } = makeSim('mage', 12);
      spawnTarget(sim, p);
      meta.moveInput.forward = true;
      castAbility(sim.ctx, 'fireball', p.id);
      expect(p.castingAbility).toBe('fireball');
      expect(p.gcdRemaining).toBeGreaterThan(0);
    } finally {
      delete ABILITIES.fireball.castWhileMoving;
    }
  });

  it('a press while stationary that only starts moving mid-cast still costs the GCD (unchanged)', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castingAbility).toBe('fireball');
    const gcdAtCastStart = p.gcdRemaining;
    expect(gcdAtCastStart).toBeGreaterThan(0);
    meta.moveInput.forward = true;
    sim.tick();
    expect(p.castingAbility).toBeNull(); // interrupted by movement
    expect(p.gcdRemaining).toBeGreaterThan(0); // still costs the GCD it already armed
  });

  it('denies before standing, drawing, breaking travel form, or clearing a mount channel', () => {
    const { sim, p, meta } = makeSim('shaman', 12);
    spawnTarget(sim, p);
    p.sitting = true;
    p.weaponStowed = true;
    p.mountKey = 'valorsteed';
    p.mountCastRemaining = 0.75;
    p.mountCastKey = 'valorsteed';
    p.auras.push({
      id: 'ghost_wolf',
      name: 'Shadewolf',
      kind: 'buff_speed',
      remaining: 60,
      duration: 60,
      value: 1.4,
      sourceId: p.id,
      school: 'nature',
    });
    meta.moveInput.forward = true;

    castAbility(sim.ctx, 'lightning_bolt', p.id);

    expect(p.castingAbility).toBeNull();
    expect(p.gcdRemaining).toBe(0);
    expect(p.sitting).toBe(true);
    expect(p.weaponStowed).toBe(true);
    expect(p.auras.some((a: Aura) => a.id === 'ghost_wolf')).toBe(true);
    expect(p.mountKey).toBe('valorsteed');
    expect(p.mountCastRemaining).toBe(0.75);
    expect(p.mountCastKey).toBe('valorsteed');
    expect(p.castTargetId).toBeNull();
    expect(p.castAim).toBeNull();
  });
});

describe('casting_lifecycle: pushbackCast', () => {
  it('delays a timed cast by CAST_PUSHBACK_SEC (does not cancel)', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    const rem0 = p.castRemaining;
    const tot0 = p.castTotal;
    pushbackCast(p);
    expect(p.castingAbility).toBe('fireball'); // delayed, NOT cancelled
    expect(p.castRemaining).toBeCloseTo(rem0 + CAST_PUSHBACK_SEC, 9);
    expect(p.castTotal).toBeCloseTo(tot0 + CAST_PUSHBACK_SEC, 9);
  });

  it('shaves a channel by CHANNEL_PUSHBACK_FRACTION of its total', () => {
    const { sim, p } = makeSim('warlock', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'drain_life', p.id);
    const rem0 = p.castRemaining;
    const tot0 = p.castTotal;
    pushbackCast(p);
    expect(p.channeling).toBe(true);
    expect(p.castRemaining).toBeCloseTo(Math.max(0, rem0 - tot0 * CHANNEL_PUSHBACK_FRACTION), 9);
  });

  // Bug report: taking hits during a Consume channel should drop the ticks the
  // shortened channel no longer has room for (classic-era pushback trims the
  // trailing tick count along with the time), not fire them all in one burst
  // the instant the clipped channel ends. pushbackCast only ever shortens
  // castRemaining; it never touches channelTickTimer/channelTicksLeft, so the
  // two clocks fall out of lockstep and updateCasting's completion-time flush
  // (meant only to rescue a single tick lost to floating-point drift, see the
  // Arcane Missiles 5-barrage fix) used to force-fire every tick pushback had
  // orphaned, all at the same instant, instead of dropping them.
  it('drops ticks a channel-ending pushback orphans instead of bursting them at completion', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'drain_life', p.id);
    updateCasting(sim.ctx, p, meta); // Consume's first pulse fires on the very first update
    expect(p.channelTicksLeft).toBe(2); // two of the drain's three ticks still owed
    expect(sim.ctx.pendingProjectiles).toHaveLength(1);

    // Four hits (each CHANNEL_PUSHBACK_FRACTION = 25% of the channel's total)
    // fully exhaust castRemaining without ever advancing the tick clock: by
    // construction neither owed tick's own schedule has come due yet.
    pushbackCast(p);
    pushbackCast(p);
    pushbackCast(p);
    pushbackCast(p);
    expect(p.castRemaining).toBe(0);
    // Pushback gives up the boundaries the shortened channel can no longer
    // reach, so both owed ticks are already surrendered before completion.
    expect(p.channelTicksLeft).toBe(0);

    let maxFiredInOneUpdate = 0;
    let updates = 0;
    while (p.castingAbility && updates++ < 1000) {
      const before = sim.ctx.pendingProjectiles.length;
      updateCasting(sim.ctx, p, meta);
      maxFiredInOneUpdate = Math.max(
        maxFiredInOneUpdate,
        sim.ctx.pendingProjectiles.length - before,
      );
    }

    expect(p.castingAbility).toBeNull(); // the channel still completes
    // Only the tick that fired before the channel was cut short ever goes out;
    // both ticks the pushback orphaned are dropped, never bundled into a
    // same-instant completion burst.
    expect(sim.ctx.pendingProjectiles).toHaveLength(1);
    expect(maxFiredInOneUpdate).toBeLessThanOrEqual(1);
    expect(p.channelTicksLeft).toBe(0);
  });

  it('still fires the drain fixed-count exactly, unpushed (the flush gate is a no-op here)', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'drain_life', p.id);
    drainCast(sim, p, meta);
    expect(p.castingAbility).toBeNull();
    expect(sim.ctx.pendingProjectiles).toHaveLength(3); // all 3 ticks land, none dropped
    expect(p.channelTicksLeft).toBe(0);
  });

  it('drops only the one tick a smaller pushback orphans, without bursting it with a neighbor', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'drain_life', p.id);
    updateCasting(sim.ctx, p, meta); // tick 1 fires
    expect(p.channelTicksLeft).toBe(2);

    // Two hits (50% of the channel's total) leave enough time for tick 2's own
    // schedule to still come due naturally, but not tick 3's: a PARTIAL clip,
    // distinct from the full-exhaustion case above, so the fix's due-time gate
    // is exercised at its boundary rather than only the all-or-nothing extreme.
    pushbackCast(p);
    pushbackCast(p);
    expect(p.castRemaining).toBeGreaterThan(0);

    let maxFiredInOneUpdate = 0;
    let updates = 0;
    while (p.castingAbility && updates++ < 1000) {
      const before = sim.ctx.pendingProjectiles.length;
      updateCasting(sim.ctx, p, meta);
      maxFiredInOneUpdate = Math.max(
        maxFiredInOneUpdate,
        sim.ctx.pendingProjectiles.length - before,
      );
    }

    expect(p.castingAbility).toBeNull();
    // Tick 2 still lands on its own schedule; only tick 3 (the one the
    // pushback's shortened duration no longer has room for) is dropped, and
    // it is dropped alone rather than bundled with tick 2 into a burst.
    expect(sim.ctx.pendingProjectiles).toHaveLength(2);
    expect(maxFiredInOneUpdate).toBeLessThanOrEqual(1);
    expect(p.channelTicksLeft).toBe(0);
  });

  it('still flushes a tick whose own timer is a hair positive at completion (floating-point drift, e.g. Arcane Missiles)', () => {
    const { sim, p, meta } = makeSim('warlock', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'drain_life', p.id);
    // The residual the Arcane Missiles 5-barrage bug pins: after this update's
    // ordinary DT decrement, channelTickTimer lands a hair ABOVE zero (drift),
    // so the ordinary "if (channelTickTimer <= 0)" firing check above does NOT
    // catch it, at the exact same update where castRemaining also completes.
    // This is independent of pushback: it pins that the fix's due-time gate
    // still rescues a genuinely-due tick, not just drops everything on sight.
    p.channelTickTimer = DT + 3e-16;
    p.castRemaining = DT;
    p.channelTicksLeft = 1;
    const before = sim.ctx.pendingProjectiles.length;
    updateCasting(sim.ctx, p, meta);
    expect(sim.ctx.pendingProjectiles.length - before).toBe(1); // the due tick still fires
    expect(p.castingAbility).toBeNull();
    expect(p.channelTicksLeft).toBe(0);
  });

  it('drops even the first tick of a non-front-loaded channel pushed back before it ever comes due (mind_flay)', () => {
    const { sim, p, meta } = makeSim('priest', 14);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'mind_flay', p.id);
    // Unlike Consume, mind_flay's first tick is not front-loaded to fire on
    // the very first update: nothing has fired yet at channel start.
    expect(p.channelTicksLeft).toBe(3);
    expect(sim.ctx.pendingProjectiles).toHaveLength(0);

    // Four hits fully exhaust castRemaining before mind_flay's first tick
    // (due at channelTickEvery, about 1s in) ever has a chance to fire.
    pushbackCast(p);
    pushbackCast(p);
    pushbackCast(p);
    pushbackCast(p);
    expect(p.castRemaining).toBe(0);

    drainCast(sim, p, meta);
    expect(p.castingAbility).toBeNull();
    expect(sim.ctx.pendingProjectiles).toHaveLength(0); // every tick dropped, none forced
    expect(p.channelTicksLeft).toBe(0);
  });

  it('drops the fixed-count ticks a shortened channel no longer reaches', () => {
    const { sim, p } = makeSim('warlock', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'drain_life', p.id);
    // Consume runs 3s over 3 ticks with the first pulse front-loaded to one DT,
    // so its tick boundaries sit at 0.05s, 1.05s and 2.05s.
    expect(p.channelTicksLeft).toBe(3);
    pushbackCast(p); // 3.00s to 2.25s: every boundary still fits
    expect(p.channelTicksLeft).toBe(3);
    pushbackCast(p); // 2.25s to 1.50s: the 2.05s boundary no longer fits
    expect(p.channelTicksLeft).toBe(2);
  });
});

// A fixed-count channel tick queues exactly one bolt (Aether Darts, Consume), and
// driving updateCasting alone never advances the projectile queue, so the queue
// length is a running count of the ticks fired.
function runChannelTicks(
  sim: AnySim,
  p: AnyEntity,
  meta: any,
  pushbackOnTicks: number[],
): number[] {
  const firedPerTick: number[] = [];
  let queued = sim.ctx.pendingProjectiles.length;
  for (let i = 0; p.castingAbility && i < 400; i++) {
    if (pushbackOnTicks.includes(i)) pushbackCast(p);
    updateCasting(sim.ctx, p, meta);
    const now = sim.ctx.pendingProjectiles.length;
    firedPerTick.push(now - queued);
    queued = now;
  }
  return firedPerTick;
}

function totalFired(perTick: number[]): number {
  return perTick.reduce((a, b) => a + b, 0);
}

describe('casting_lifecycle: channel pushback costs the ticks it removes', () => {
  // Aether Darts: 3s over 3 ticks with no front-load, so its boundaries land at
  // 1s, 2s and 3s and the last one coincides with the channel's own end.
  function aetherDartsCaster() {
    const { sim, p, meta } = makeSim('mage', 20);
    expect(sim.setSpec('arcane')).toBe(true);
    spawnTarget(sim, p, 12);
    castAbility(sim.ctx, 'arcane_missiles', p.id);
    expect(p.channeling).toBe(true);
    expect(p.channelTicksLeft).toBe(3);
    return { sim, p, meta };
  }

  it('lands every authored tick, one per boundary, when nothing pushes back', () => {
    const { sim, p, meta } = aetherDartsCaster();
    const perTick = runChannelTicks(sim, p, meta, []);
    expect(totalFired(perTick)).toBe(3);
    expect(Math.max(...perTick)).toBe(1); // never two missiles inside one sim tick
    // The final boundary coincides with the channel's end, so the drift-recovery
    // flush is what delivers it: it must still land.
    expect(perTick[perTick.length - 1]).toBe(1);
  });

  it('loses the tail ticks that no longer fit after two pushbacks', () => {
    const { sim, p, meta } = aetherDartsCaster();
    const perTick = runChannelTicks(sim, p, meta, [0, 1]);
    expect(totalFired(perTick)).toBeLessThan(3); // the shortened channel costs ticks
    expect(totalFired(perTick)).toBeGreaterThan(0);
    expect(Math.max(...perTick)).toBe(1); // the end flush never dumps the rest of the barrage
  });

  it('never fires more ticks than the channel authored, however often it is hit', () => {
    const { sim, p, meta } = aetherDartsCaster();
    const everyTick = Array.from({ length: 60 }, (_, i) => i);
    const perTick = runChannelTicks(sim, p, meta, everyTick);
    expect(totalFired(perTick)).toBeLessThan(3);
    expect(Math.max(...perTick, 0)).toBeLessThanOrEqual(1);
  });

  it('costs a pushed Consume real drain damage and self-heal', () => {
    const runDrain = (pushbackOnTicks: number[]) => {
      const { sim, p, meta } = makeSim('warlock', 12);
      const mob = spawnTarget(sim, p);
      p.hp = 1; // room for every self-heal to land unclamped
      const mobHp0 = mob.hp;
      castAbility(sim.ctx, 'drain_life', p.id);
      const perTick = runChannelTicks(sim, p, meta, pushbackOnTicks);
      for (let i = 0; i < 200 && sim.ctx.pendingProjectiles.length > 0; i++)
        advancePendingProjectiles(sim.ctx);
      return { perTick, simTicks: perTick.length, healed: p.hp - 1, dealt: mobHp0 - mob.hp };
    };

    const clean = runDrain([]);
    const pushed = runDrain([0, 1]);
    expect(totalFired(clean.perTick)).toBe(3);
    expect(pushed.simTicks).toBeLessThan(clean.simTicks); // pushback did shorten it
    expect(totalFired(pushed.perTick)).toBeLessThan(3); // and it cost pulses
    expect(Math.max(...pushed.perTick)).toBe(1); // never a whole drain in one sim tick
    expect(pushed.dealt).toBeLessThan(clean.dealt);
    expect(pushed.healed).toBeLessThan(clean.healed);
  });
});

describe('casting_lifecycle: spell queue (#1360)', () => {
  it('errors on a press outside the queue window (unchanged behavior)', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.castRemaining).toBeGreaterThan(CAST_QUEUE_WINDOW_SEC);
    const errors: Array<Record<string, any>> = [];
    const orig = (sim as any).emit.bind(sim);
    (sim as any).emit = (e: Record<string, any>) => {
      errors.push(e);
      orig(e);
    };
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBeNull();
    expect(errors.some((e) => e.type === 'error' && e.text === 'You are busy.')).toBe(true);
    void meta;
  });

  it('queues a press within the tail of the cast and fires it on completion', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    expect(p.castingAbility).toBe('fireball'); // still finishing the first cast

    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBe('fireball');
    expect(p.castingAbility).toBe('fireball'); // the in-flight cast is untouched

    // finish draining the first cast; the tick that completes it fires the queued one
    while (p.queuedCastAbility) sim.tick();
    expect(p.queuedCastAbility).toBeNull();
    expect(p.castingAbility).toBe('fireball'); // the queued cast just started
    expect(p.castRemaining).toBeGreaterThan(CAST_QUEUE_WINDOW_SEC);
  });

  it('keeps only a single queued slot: a later press overwrites the earlier one', () => {
    const { sim, p } = makeSim('priest', 12);
    spawnTarget(sim, p); // smite (the second queued press) requires a hostile target
    p.hp = Math.max(1, p.maxHp - 500);
    castAbility(sim.ctx, 'lesser_heal', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();

    castAbility(sim.ctx, 'lesser_heal', p.id);
    expect(p.queuedCastAbility).toBe('lesser_heal');
    castAbility(sim.ctx, 'smite', p.id); // a distinct second press replaces the queued slot
    expect(p.queuedCastAbility).toBe('smite'); // not 'lesser_heal': proves overwrite, not keep-first
  });

  it('drops a press queued in the tail of a fishing cast instead of stranding it', () => {
    const { sim, p, meta } = makeSim('mage', 12);
    p.castingAbility = FISHING_CAST_ID;
    p.castTotal = 10;
    p.castRemaining = CAST_QUEUE_WINDOW_SEC; // inside the queue window
    p.channeling = false;

    castAbility(sim.ctx, 'fireball', p.id); // pressed during the fishing tail
    expect(p.queuedCastAbility).toBeNull(); // never queued against fishing

    p.castRemaining = 0;
    updateCasting(sim.ctx, p, meta); // fishing completes via ctx.completeFishing
    expect(p.castingAbility).toBeNull();
    expect(p.queuedCastAbility).toBeNull(); // still nothing lingering to misfire later
  });

  it('drops the queued cast when the current cast is interrupted, not completed', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBe('fireball');

    cancelCast(sim.ctx, p);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.castingAbility).toBeNull();
  });

  it('carries the queued aim point through to the fired ground-targeted cast', () => {
    const { sim, p } = makeSim('mage', 20);
    sim.setSpec('fire'); // Flamestrike is a DPS-spec ability (Chronomancy gating)
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();

    const aim = { x: p.pos.x + 5, z: p.pos.z + 5 };
    castAbility(sim.ctx, 'flamestrike', p.id, aim);
    expect(p.queuedCastAbility).toBe('flamestrike');
    expect(p.queuedCastAim).toEqual(aim);

    // finish draining the fireball; the completing tick fires the queued, aimed cast
    while (p.queuedCastAbility) sim.tick();
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
    // Flamestrike is a real 2s cast now (fire-spec redesign, instant only under Hot
    // Streak): once the queued cast fires it becomes the active cast, carrying the
    // queued aim point through. Draining it lands the blast without a cooldown.
    expect(p.castingAbility).toBe('flamestrike');
    // The queued aim point carried through (the cast resolves a y ground height).
    expect(p.castAim?.x).toBe(aim.x);
    expect(p.castAim?.z).toBe(aim.z);
    while (p.castingAbility) sim.tick();
    expect(p.cooldowns.has('flamestrike')).toBe(false);
  });

  it('holds a queued cast that would complete before the arming GCD clears, and fires it once the GCD does', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    // Owner 2026-07-13: haste now shortens the GCD too (floored at MIN_GCD). At +300%
    // spell haste the cast shrinks to base/4 while the GCD floors at 0.75, so the cast
    // still completes well inside the arming GCD (the case this test exercises).
    p.spellHaste = 3;
    castAbility(sim.ctx, 'flash_heal', p.id); // starts a cast; GCD armed at the floored 0.75s
    expect(p.gcdRemaining).toBeCloseTo(0.75, 5);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();

    castAbility(sim.ctx, 'flash_heal', p.id);
    expect(p.queuedCastAbility).toBe('flash_heal');

    while (p.castingAbility === 'flash_heal') sim.tick(); // drains to completion
    // the cast finished but the GCD from its own start is still running: the queued
    // press must be held, not dropped
    expect(p.queuedCastAbility).toBe('flash_heal');
    expect(p.castingAbility).toBeNull();
    expect(p.gcdRemaining).toBeGreaterThan(0);

    while (p.queuedCastAbility) sim.tick(); // retried every tick until the GCD clears
    expect(p.queuedCastAbility).toBeNull();
    expect(p.castingAbility).toBe('flash_heal'); // the held press finally fired
  });
});

describe('casting_lifecycle: GCD-tail queue (WotLK-style spell queue)', () => {
  // The general arm of the queue: a press during the final CAST_QUEUE_WINDOW_SEC
  // of a bare GCD (no cast in flight) loads the same single slot the cast-tail
  // queue uses, and the updateCasting retry arm fires it the tick the GCD clears.

  it('queues an instant pressed inside the GCD tail and fires it the moment the GCD clears', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'shadow_word_pain', p.id); // instant: arms the GCD, no cast in flight
    expect(p.castingAbility).toBeNull();
    expect(p.gcdRemaining).toBeGreaterThan(CAST_QUEUE_WINDOW_SEC);

    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'shadow_word_pain', p.id); // pressed inside the GCD tail
    expect(p.queuedCastAbility).toBe('shadow_word_pain');
    expect(p.gcdRemaining).toBeGreaterThan(0); // held, not fired through the GCD

    while (p.queuedCastAbility) sim.tick(); // retried every tick until the GCD clears
    expect(p.queuedCastAbility).toBeNull();
    // The held press fired as a fresh cast the tick the GCD cleared: a NEW full
    // GCD is armed, which an unfired (dropped) press could never produce.
    expect(p.gcdRemaining).toBeGreaterThan(CAST_QUEUE_WINDOW_SEC);
  });

  it('stays silent and unqueued on a press earlier than the queue window (classic spam)', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    expect(p.gcdRemaining).toBeGreaterThan(CAST_QUEUE_WINDOW_SEC); // well outside the tail

    const events: Array<Record<string, any>> = [];
    const orig = (sim as any).emit.bind(sim);
    (sim as any).emit = (e: Record<string, any>) => {
      events.push(e);
      orig(e);
    };
    castAbility(sim.ctx, 'smite', p.id); // early press: dropped, silently
    expect(p.queuedCastAbility).toBeNull();
    expect(p.castingAbility).toBeNull();
    expect(events.some((e) => e.type === 'error')).toBe(false);
  });

  it('a later press inside the GCD tail overwrites the earlier one (last-press-wins)', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    // Half hp: the queued heal is meaningful, and the priest survives the
    // aggroed wolf chewing on them through the GCD-wait ticks below.
    p.hp = Math.max(1, Math.floor(p.maxHp / 2));
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();

    castAbility(sim.ctx, 'lesser_heal', p.id);
    expect(p.queuedCastAbility).toBe('lesser_heal');
    castAbility(sim.ctx, 'smite', p.id); // a distinct second press replaces the queued slot
    expect(p.queuedCastAbility).toBe('smite'); // not 'lesser_heal': proves overwrite, not keep-first
  });

  it('re-runs the full gate set when the held press fires: a press whose mana is gone refuses', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'smite', p.id);
    expect(p.queuedCastAbility).toBe('smite');

    p.resource = 0; // the mana the press was made with is gone before the GCD clears
    const events: Array<Record<string, any>> = [];
    const orig = (sim as any).emit.bind(sim);
    (sim as any).emit = (e: Record<string, any>) => {
      events.push(e);
      orig(e);
    };
    let n = 0;
    while (p.queuedCastAbility && n++ < 100) sim.tick();
    expect(p.queuedCastAbility).toBeNull(); // slot consumed by the refused fire, not stuck
    expect(p.castingAbility).toBeNull(); // the cast never started
    expect(events.some((e) => e.type === 'error' && e.text === 'Not enough mana!')).toBe(true);
  });

  it('an off-GCD ability pressed during the GCD fires immediately and never touches the queue', () => {
    const { sim, p } = makeSim('warrior', 40);
    spawnTarget(sim, p, 1, 2); // dz 2: inside melee range for the hamstring press
    castAbility(sim.ctx, 'hamstring', p.id); // instant on-GCD press arms the GCD
    expect(p.gcdRemaining).toBeGreaterThan(0);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'hamstring', p.id); // load the slot: a held press to protect
    expect(p.queuedCastAbility).toBe('hamstring');

    castAbility(sim.ctx, 'berserker_rage', p.id); // offGcd: bypasses the GCD outright
    expect(p.cooldowns.has('berserker_rage')).toBe(true); // it fired now, not later
    expect(p.queuedCastAbility).toBe('hamstring'); // and the held press is undisturbed
  });

  it('pins the exact window boundary: gcdRemaining at the window queues, just above drops', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    p.gcdRemaining = CAST_QUEUE_WINDOW_SEC + 0.01;
    castAbility(sim.ctx, 'smite', p.id);
    expect(p.queuedCastAbility).toBeNull(); // just above the window: classic silent drop
    p.gcdRemaining = CAST_QUEUE_WINDOW_SEC;
    castAbility(sim.ctx, 'smite', p.id);
    expect(p.queuedCastAbility).toBe('smite'); // exactly the window edge queues
  });

  it('carries the queued aim point through the GCD arm to the fired ground-targeted cast', () => {
    const { sim, p } = makeSim('mage', 20);
    sim.setSpec('fire'); // Flamestrike is a DPS-spec ability (Chronomancy gating)
    spawnTarget(sim, p);
    // A bare GCD tail with no cast in flight (the GCD source is irrelevant here;
    // what this pins is that the GCD arm stores and carries the aim point).
    p.gcdRemaining = CAST_QUEUE_WINDOW_SEC;
    expect(p.castingAbility).toBeNull();

    const aim = { x: p.pos.x + 5, z: p.pos.z + 5 };
    castAbility(sim.ctx, 'flamestrike', p.id, aim);
    expect(p.queuedCastAbility).toBe('flamestrike');
    expect(p.queuedCastAim).toEqual(aim);

    while (p.queuedCastAbility) sim.tick();
    expect(p.castingAbility).toBe('flamestrike'); // the held press fired as a fresh cast
    expect(p.castAim?.x).toBe(aim.x);
    expect(p.castAim?.z).toBe(aim.z);
  });

  it('a silence landing during the hold refuses the queued press at fire time', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'smite', p.id);
    expect(p.queuedCastAbility).toBe('smite');

    p.auras.push({
      id: 'test_silence',
      name: 'Test Silence',
      kind: 'silence',
      remaining: 10,
      duration: 10,
      value: 0,
      sourceId: p.id,
      school: 'shadow',
    });
    const events: Array<Record<string, any>> = [];
    const orig = (sim as any).emit.bind(sim);
    (sim as any).emit = (e: Record<string, any>) => {
      events.push(e);
      orig(e);
    };
    let n = 0;
    while (p.queuedCastAbility && n++ < 100) sim.tick();
    expect(p.queuedCastAbility).toBeNull(); // slot consumed by the refused fire, not stuck
    expect(p.castingAbility).toBeNull(); // the silenced press never started
    expect(events.some((e) => e.type === 'error' && e.text === 'You are silenced!')).toBe(true);
  });

  it('a fresh press landing in the one-tick gap after the GCD clears discards the stale held press', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    p.hp = Math.max(1, Math.floor(p.maxHp / 2));
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'smite', p.id);
    expect(p.queuedCastAbility).toBe('smite');

    // The gap: gcdRemaining zeroes in updateTimers AFTER the updateCasting retry
    // arm ran that tick, so a fresh press can see a clear GCD while the slot is
    // still loaded. The fresh press is the newest intent: it must win outright.
    p.gcdRemaining = 0;
    castAbility(sim.ctx, 'lesser_heal', p.id);
    expect(p.castingAbility).toBe('lesser_heal'); // the fresh press started casting now
    expect(p.queuedCastAbility).toBeNull(); // and the stale smite press was discarded

    while (p.castingAbility) sim.tick();
    expect(p.castingAbility).toBeNull(); // nothing fired behind the completed heal
  });

  it('a non-Sentence press inside the tail replaces a GCD-held Sentence (last-press-wins)', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    // A held Sentence, loaded by hand (only a warlock can press it for real).
    // The preserve guard shields it from needle_of_fate/sentence presses only.
    p.queuedCastAbility = 'sentence';
    p.queuedCastAim = null;
    castAbility(sim.ctx, 'smite', p.id);
    expect(p.queuedCastAbility).toBe('smite');
  });

  it('a blink-through escape press never eats the queued follow-up', () => {
    const { sim, p, meta } = makeSim('mage', 40);
    spawnTarget(sim, p);
    meta.talentMods.global.blinkCast = 1; // Flickerstep: blink slips through mid-cast
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBe('fireball');

    // The escape weave: an on-GCD instant committing THROUGH the busy guard.
    // It relocates the mage but must leave both the cast in progress and the
    // follow-up queued behind that cast untouched.
    castAbility(sim.ctx, 'blink', p.id);
    expect(p.castingAbility).toBe('fireball');
    expect(p.queuedCastAbility).toBe('fireball');
  });

  it('carries the mouseover target override through the queue to the fired cast', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p); // the SELECTED target stays hostile the whole time
    const allyPid = sim.addPlayer('warrior', 'Mouseover');
    const ally = sim.entities.get(allyPid) as AnyEntity;
    ally.pos = { x: p.pos.x, y: p.pos.y, z: p.pos.z - 2 };
    ally.prevPos = { ...ally.pos };
    sim.rebucket(ally);
    ally.hp = Math.max(1, Math.floor(ally.maxHp / 2)); // the heal has room to land
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();

    // A Clique-style mouseover press: castTargetId overrides the selection.
    castAbility(sim.ctx, 'lesser_heal', p.id, undefined, allyPid);
    expect(p.queuedCastAbility).toBe('lesser_heal');
    expect(p.queuedCastTargetId).toBe(allyPid);

    while (p.queuedCastAbility) sim.tick();
    expect(p.castingAbility).toBe('lesser_heal');
    // The fired press kept the override: it resolves against the hovered ally,
    // not the selected hostile or the self fallback (the wrong-unit heal this
    // pins away).
    expect(p.castTargetId).toBe(allyPid);
  });

  it('an on-cooldown press inside the tail queues, then surfaces the refusal when it fires', () => {
    const { sim, p } = makeSim('priest', 40);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    p.cooldowns.set('smite', 5); // the pressed ability is on cooldown
    castAbility(sim.ctx, 'smite', p.id);
    expect(p.queuedCastAbility).toBe('smite'); // the tail press queues regardless

    const events: Array<Record<string, any>> = [];
    const orig = (sim as any).emit.bind(sim);
    (sim as any).emit = (e: Record<string, any>) => {
      events.push(e);
      orig(e);
    };
    let n = 0;
    while (p.queuedCastAbility && n++ < 100) sim.tick();
    expect(p.castingAbility).toBeNull(); // the cooldown gate refused the fire
    // Deliberate semantics: the refusal is accurate feedback through the
    // existing matched string, not silence (gates re-run at fire time).
    expect(
      events.some((e) => e.type === 'error' && e.text === 'That ability is not ready yet.'),
    ).toBe(true);
  });

  it('death clears a GCD-held slot so it never fires posthumously', () => {
    const { sim, p, meta } = makeSim('priest', 40);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'shadow_word_pain', p.id);
    while (p.gcdRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'smite', p.id);
    expect(p.queuedCastAbility).toBe('smite'); // held against a bare GCD, no cast in flight

    handleDeath(sim.ctx, p, null);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
    for (let i = 0; i < 20; i++) updateCasting(sim.ctx, p, meta);
    expect(p.castingAbility).toBeNull(); // nothing fired after death
  });
});

describe('casting_lifecycle: force-stop clears drop the queued slot', () => {
  it('death (handleDeath) clears a queued press', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBe('fireball');

    handleDeath(sim.ctx, p, null);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
  });

  it('readyArenaFighter (arena ready/reset) clears a queued press', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBe('fireball');

    readyArenaFighter(sim.ctx, p, { clearPrep: true });
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
  });

  it('fiestaDownEntity clears a queued press', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBe('fireball');

    fiestaDownEntity(sim.ctx, p, null);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
  });

  it('releasePlayerSpirit clears a queued press', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBe('fireball');

    p.hp = 0;
    handleDeath(sim.ctx, p, null); // release requires the player to already be dead
    // handleDeath already clears the queue; re-arm it here so this test actually
    // exercises releasePlayerSpirit's own clear instead of passing on death's.
    p.queuedCastAbility = 'fireball';
    p.queuedCastAim = null;
    releasePlayerSpirit(sim.ctx, p.id);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
  });

  it('resurrectAtSpiritHealer (revive) clears a queued press', () => {
    const { sim, p } = makeSim('mage', 12);
    spawnTarget(sim, p);
    castAbility(sim.ctx, 'fireball', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'fireball', p.id);
    expect(p.queuedCastAbility).toBe('fireball');

    handleDeath(sim.ctx, p, null);
    releasePlayerSpirit(sim.ctx, p.id);
    // both handleDeath and releasePlayerSpirit already clear the queue; re-arm it
    // here so this test actually exercises resurrectAtSpiritHealer's own clear.
    p.queuedCastAbility = 'fireball';
    p.queuedCastAim = null;
    resurrectAtSpiritHealer(sim.ctx, p.id);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
  });

  it('clearNythraxisWardChannelCast clears a queued press behind the ward channel', () => {
    const { sim, p } = makeSim('mage', 12);
    p.castingAbility = 'nythraxis_ward_channel';
    p.channeling = true;
    p.castTotal = 10;
    p.castRemaining = CAST_QUEUE_WINDOW_SEC;
    castAbility(sim.ctx, 'fireball', p.id); // pressed during the ward-channel's tail
    expect(p.queuedCastAbility).toBe('fireball');

    clearNythraxisWardChannelCast(p);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
  });
});

describe('casting_lifecycle: session starts clear the queued slot', () => {
  // The one load path that can survive into a gather/fishing session is the
  // GCD-held slot from a spell completed just before it (fireQueuedCast holds
  // the slot while the arming GCD runs). The session end paths never call
  // fireQueuedCast, so without the start-clear the retry arm fires the stale
  // press unprompted one idle tick after the session ends.
  function armHeldQueuedPress(sim: AnySim, p: AnyEntity) {
    p.spellHaste = 3;
    castAbility(sim.ctx, 'flash_heal', p.id);
    while (p.castRemaining > CAST_QUEUE_WINDOW_SEC) sim.tick();
    castAbility(sim.ctx, 'flash_heal', p.id);
    expect(p.queuedCastAbility).toBe('flash_heal');
    while (p.castingAbility === 'flash_heal') sim.tick();
    // Cast done, GCD still running: the press is held, not dropped.
    expect(p.queuedCastAbility).toBe('flash_heal');
    expect(p.gcdRemaining).toBeGreaterThan(0);
  }

  function teleportToLakeShore(sim: AnySim, p: AnyEntity) {
    const pz = LAKE.z - LAKE.radius - 2;
    p.pos.x = LAKE.x;
    p.pos.z = pz;
    p.pos.y = terrainHeight(LAKE.x, pz, sim.cfg.seed);
    p.prevPos = { ...p.pos };
    p.facing = Math.atan2(0, LAKE.z - pz);
  }

  it('startFishing drops a held queued press', () => {
    const { sim, p, meta } = makeSim('priest', 40);
    armHeldQueuedPress(sim, p);
    teleportToLakeShore(sim, p);
    sim.addItem('simple_fishing_pole', 1);
    startFishing(sim.ctx, p, meta);
    expect(p.castingAbility).toBe(FISHING_CAST_ID);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
  });

  it('harvestNode drops a held queued press', () => {
    const { sim, p } = makeSim('priest', 40);
    armHeldQueuedPress(sim, p);
    // An ore vein for the copper pick. Ore is on the site engine
    // (professions/wood_trees.ts): a row's static pos is only its first surveyed
    // spot and the vein may be resting, so stand it (draw-free) and step onto where
    // it lives, instead of reading GATHER_NODES[0] (a wood site since the rework).
    const node = standSiteNode(sim, siteNodeId('ore', 'eastbrook_vale'));
    sim.addItem('copper_mining_pick', 1);
    placeAtHarvestSpot(sim, p.id, node.id);
    expect(sim.harvestNode(node.id, undefined, p.id)).toBe(true);
    expect(p.castingAbility).toBe(GATHER_CAST_ID);
    expect(p.queuedCastAbility).toBeNull();
    expect(p.queuedCastAim).toBeNull();
  });

  it('end to end: no spell fires unprompted after a fishing session ends', () => {
    const { sim, p, meta } = makeSim('priest', 40);
    armHeldQueuedPress(sim, p);
    teleportToLakeShore(sim, p);
    sim.addItem('simple_fishing_pole', 1);
    startFishing(sim.ctx, p, meta);
    expect(p.castingAbility).toBe(FISHING_CAST_ID);
    // Drive the session to its natural got-away end off the hidden deadlines.
    sim.tickCount = p.fishBiteAtTick;
    updateCasting(sim.ctx, p, meta);
    expect(p.fishReelDeadlineTick).toBeGreaterThan(0);
    sim.tickCount = p.fishReelDeadlineTick + 1;
    updateCasting(sim.ctx, p, meta);
    expect(p.castingAbility).toBeNull();
    // Let the GCD fully clear and idle ticks run: nothing may fire. Without
    // the start-clear, the held flash_heal fires here unprompted the moment
    // the GCD clears. Checked per tick (sim.tick flushes the event list, so
    // an event scan after the loop would miss the misfire).
    for (let i = 0; i < 30; i++) {
      sim.tick();
      expect(p.castingAbility, `unprompted cast on idle tick ${i}`).toBeNull();
    }
    expect(p.queuedCastAbility).toBeNull();
  });
});

describe('casting_lifecycle: determinism', () => {
  it('same seed + same module-driven sequence -> identical end state', () => {
    const run = () => {
      const { sim, p, meta } = makeSim('warlock', 12);
      const mob = spawnTarget(sim, p);
      p.hp = Math.max(1, p.maxHp - 300);
      castAbility(sim.ctx, 'drain_life', p.id);
      for (let i = 0; i < 22; i++) updateCasting(sim.ctx, p, meta); // a channel tick fires
      pushbackCast(p); // mid-channel pushback
      drainCast(sim, p, meta); // run to completion
      return { hp: p.hp, resource: p.resource, mobHp: mob.hp, casting: p.castingAbility };
    };
    expect(run()).toEqual(run());
  });
});

describe('casting_lifecycle: physical ranged shots resolve on projectile impact (Long Draw)', () => {
  it('deals no damage at cast completion; damage lands when the arrow arrives', () => {
    const { sim, p, meta } = makeSim('hunter', 20);
    expect(sim.setSpec('marksmanship')).toBe(true);
    p.resource = p.maxResource = 500;
    const mob = spawnTarget(sim, p, 20, 20); // 20yd: within 35yd range, beyond the 8yd deadzone
    const events: Array<Record<string, any>> = [];
    const orig = (sim as any).emit.bind(sim);
    (sim as any).emit = (e: Record<string, any>) => {
      events.push(e);
      orig(e);
    };
    const hp0 = mob.hp;
    castAbility(sim.ctx, 'aimed_shot', p.id);
    expect(p.castingAbility).toBe('aimed_shot');
    drainCast(sim, p, meta); // run the 3s cast to completion (updateCasting only, no projectile step)
    // The shot is LAUNCHED at cast completion, not landed: no damage yet, a bolt is in flight.
    expect(mob.hp).toBe(hp0);
    expect(
      events.some(
        (e) => e.type === 'spellfx' && e.fx === 'projectile' && e.attackAnimation === 'ranged-shot',
      ),
    ).toBe(true);
    // Advance ticks so the arrow travels and connects.
    for (let i = 0; i < 60 && mob.hp === hp0; i++) sim.tick();
    expect(mob.hp).toBeLessThan(hp0);
    expect(
      events.some(
        (e) =>
          e.type === 'damage' && e.ability === 'Long Draw' && e.attackAnimationStarted === true,
      ),
    ).toBe(true);
  });
});
