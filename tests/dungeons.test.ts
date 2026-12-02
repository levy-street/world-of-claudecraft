// Direct unit tests for the dungeon-instancing module (src/sim/instances/dungeons.ts),
// extracted in session I1. Drives the module's exported functions against a real Sim's
// SimContext (and a few via the Sim facade), proving the door-trigger enter/leave path,
// the party-shared instance, the claim -> free empty-reset, and the raid lockouts.

import { describe, expect, it } from 'vitest';
import { resolvePosition } from '../src/sim/colliders';
import {
  HEROIC_DUNGEON_TUNING,
  HEROIC_MARK_CURRENCY_ID,
} from '../src/sim/content/dungeon_difficulty';
import { FARM_HEROIC_PATTERN_GROUP, HEROIC_BOSS_LOOT } from '../src/sim/content/heroic_loot';
import { HEROIC_MARK_LETTER } from '../src/sim/content/letters';
import { FARM_RECIPES } from '../src/sim/content/recipes';
import {
  BUILTIN_WORLD,
  DUNGEON_X_THRESHOLD,
  DUNGEONS,
  ITEMS,
  instanceOrigin,
  MOBS,
} from '../src/sim/data';
import { cryptDevTrigger } from '../src/sim/encounters/hollow_crypt';
import { spawnNythraxisAdds } from '../src/sim/encounters/nythraxis';
import {
  awardHeroicMarks,
  enterDungeon,
  INSTANCE_CLEARED_EMPTY_TIMEOUT,
  instanceKeyFor,
  instanceLockoutMetas,
  instanceOriginOf,
  leaveDungeon,
  updateDoorTriggers,
  updateInstances,
} from '../src/sim/instances/dungeons';
import { isCorpseLootBarred } from '../src/sim/loot/locked_helper_loot';
import { resetEvadingMob } from '../src/sim/mob/locomotion';
import { Sim } from '../src/sim/sim';
import {
  dist2d,
  type Entity,
  INSTANCE_EMPTY_TIMEOUT,
  type MobTemplate,
  NYTHRAXIS_ADD_ID,
  NYTHRAXIS_BOSS_ID,
  PARTY_XP_RANGE,
  type WorldContent,
} from '../src/sim/types';

type AnySim = Sim & Record<string, any>;
type AnyEntity = Entity & Record<string, any>;

// Dungeon doors, instance slots, and instance mobs all spawn from DUNGEON_LIST
// (data), not from WorldContent, and no assertion here reads ambient overworld
// content, so strip camps/npcs/ground objects to keep each Sim and tick cheap
// (the dot_final_tick subsystem-world pattern).
const DUNGEON_TEST_WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: {},
  groundObjects: [],
};

// Seed a divergent preference without issuing a switch. These tests exercise
// the entry mismatch recovery and explicit Reset All guards independently of
// difficulty_selection.test.ts, which drives the live automatic switch.
function selectDifficultyWithoutSwitch(
  sim: AnySim,
  difficulty: 'normal' | 'heroic',
  pid: number,
): void {
  const meta = sim.players.get(pid)!;
  meta.dungeonDifficulty = difficulty;
  const party = sim.partyOf(pid);
  if (party) party.dungeonDifficulty = difficulty;
}

function makeSim(seed = 99): AnySim {
  return new Sim({
    seed,
    playerClass: 'warrior',
    noPlayer: true,
    world: DUNGEON_TEST_WORLD,
  }) as AnySim;
}

function teleport(sim: AnySim, e: AnyEntity, x: number, z: number): void {
  e.pos = sim.groundPos(x, z);
  e.prevPos = { ...e.pos };
  sim.rebucket(e);
}

function hollowDoor(sim: AnySim): AnyEntity {
  return [...sim.entities.values()].find(
    (e: AnyEntity) => e.templateId === 'dungeon_door' && e.dungeonId === 'hollow_crypt',
  ) as AnyEntity;
}

function claimedHollow(sim: AnySim): any {
  return (sim.instances as any[]).find(
    (i) => i.dungeonId === 'hollow_crypt' && i.partyKey !== null,
  );
}

function claimedDungeon(sim: AnySim, dungeonId: string, difficulty = 'normal'): any {
  return (sim.instances as any[]).find(
    (i) => i.dungeonId === dungeonId && i.difficulty === difficulty && i.partyKey !== null,
  );
}

// Total Heroic Marks riding the Ravenpost for one player (awardHeroicMarks's
// mail arm), summed across every letter addressed to them.
function mailedMarksTo(sim: AnySim, pid: number): number {
  const name = sim.players.get(pid)!.name;
  return ((sim.postOffice as any).mail as any[])
    .filter((m) => m.recipientName === name)
    .flatMap((m) => m.items as { itemId: string; count: number }[])
    .filter((s) => s.itemId === HEROIC_MARK_CURRENCY_ID)
    .reduce((n, s) => n + s.count, 0);
}

function mobInInstance(sim: AnySim, inst: any, templateId: string): AnyEntity {
  const mob = inst.mobIds
    .map((id: number) => sim.entities.get(id))
    .find((e: AnyEntity | undefined) => e?.templateId === templateId);
  if (!mob) throw new Error(`missing ${templateId} in ${inst.dungeonId}`);
  return mob as AnyEntity;
}

// Recompute the heroic spawn stats from the RAW base template and the tuning
// record, independently of mobTemplateForDungeonDifficulty, mirroring createMob's
// formulas. Dropping any multiplier from the transform reddens these pins even
// though forcing level 22 alone would already raise the per-level stats.
// Per-mob health overrides (healthMultiplierByMob) take precedence over the
// dungeon-wide healthMultiplier -- e.g. 2026-07-24 nerf: skeleton adds at 2.22x
// their normal-mode pool (3,768 HP) via healthMultiplierByMob.nythraxis_skeleton_warrior.
function expectedHeroicStats(template: MobTemplate, dungeonId: string) {
  const tuning = HEROIC_DUNGEON_TUNING[dungeonId];
  const levelUps = tuning.level - 1;
  const hpMult = template.elite ? 2.3 : 1;
  const dmgMult = template.elite ? 1.5 : 1;
  const tuningDmg = tuning.damageMultiplierByMob?.[template.id] ?? tuning.damageMultiplier;
  const tuningHp = tuning.healthMultiplierByMob?.[template.id] ?? tuning.healthMultiplier;
  const dmg =
    (template.dmgBase * tuningDmg + template.dmgPerLevel * tuningDmg * levelUps) * dmgMult;
  return {
    maxHp: Math.round(
      (template.hpBase * tuningHp + template.hpPerLevel * tuningHp * levelUps) * hpMult,
    ),
    weaponMin: Math.round(dmg * 0.8),
    weaponMax: Math.round(dmg * 1.25),
    armor: Math.round(template.armorPerLevel * tuning.armorMultiplier * levelUps),
  };
}

describe('dungeons: door-trigger entry/exit', () => {
  it('reports whether direct dungeon entry and exit changed the world', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');

    expect(enterDungeon(sim.ctx, 'missing_dungeon', pid)).toBe(false);
    expect(enterDungeon(sim.ctx, 'hollow_crypt', pid)).toBe(true);
    expect(leaveDungeon(sim.ctx, pid)).toBe(true);
    expect(leaveDungeon(sim.ctx, pid)).toBe(false);
  });

  it('walking onto a dungeon door teleports the player into a freshly claimed instance', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    const p = sim.entities.get(pid) as AnyEntity;
    const door = hollowDoor(sim);
    teleport(sim, p, door.pos.x, door.pos.z);

    updateDoorTriggers(sim.ctx, p);

    const slot = sim.instanceSlotAt(p.pos);
    expect(slot).not.toBeNull();
    const inst = claimedHollow(sim);
    expect(inst.slot).toBe(slot);
    expect(inst.partyKey).toBe(instanceKeyFor(sim.ctx, pid)); // solo:<pid>
    expect(inst.mobIds.length).toBeGreaterThan(0); // claimInstance spawned the elites
    expect(inst.exitId).not.toBeNull();
  });

  it('sets the same forward facing on entry for every current and future dungeon definition', () => {
    for (const dungeon of Object.values(DUNGEONS)) {
      const sim = new Sim({
        seed: 99,
        playerClass: 'warrior',
        noPlayer: true,
        devCommands: true,
        world: DUNGEON_TEST_WORLD,
      }) as AnySim;
      const pid = sim.addPlayer('warrior', `Facing-${dungeon.index}`);
      const player = sim.entities.get(pid) as AnyEntity;
      const moveInput = sim.meta(pid)?.moveInput;
      if (!moveInput) throw new Error(`missing move input for ${dungeon.id}`);
      player.facing = Math.PI;
      player.prevFacing = Math.PI;
      moveInput.forward = true;
      moveInput.turnLeft = true;
      moveInput.turnRight = true;

      expect(enterDungeon(sim.ctx, dungeon.id, pid, true), dungeon.id).toBe(true);
      expect(player.facing, dungeon.id).toBe(0);
      expect(player.prevFacing, dungeon.id).toBe(0);
      expect(player.dungeonEntrySeq, dungeon.id).toBe(1);
      expect(moveInput, dungeon.id).toMatchObject({
        forward: true,
        turnLeft: false,
        turnRight: false,
      });
      player.facing = Math.PI;
      player.prevFacing = Math.PI;
      moveInput.turnLeft = true;
      moveInput.turnRight = true;
      expect(enterDungeon(sim.ctx, dungeon.id, pid, true), dungeon.id).toBe(true);
      expect(player.facing, dungeon.id).toBe(0);
      expect(player.prevFacing, dungeon.id).toBe(0);
      expect(moveInput, dungeon.id).toMatchObject({
        forward: true,
        turnLeft: false,
        turnRight: false,
      });
      expect(player.dungeonEntrySeq, dungeon.id).toBe(2);
      expect(enterDungeon(sim.ctx, 'missing_dungeon', pid, true), dungeon.id).toBe(false);
      expect(player.dungeonEntrySeq, dungeon.id).toBe(2);
    }
  });

  // Predefined gate/portal direction (feature request): leaving a dungeon
  // door used to leave the player facing whatever way they last walked
  // inside the instance (e.g. deeper in, away from the exit) instead of a
  // predictable outward direction. leaveDungeon now points the player away
  // from the door along its own authored leaveOffset (detachFromDungeon),
  // the same vector that already places the drop point, so every door's
  // exit facing agrees with its real-world orientation without a second
  // authored field.
  it('sets a predefined facing on exit, derived from the door, never the last interior facing', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Leaver');
    const player = sim.entities.get(pid) as AnyEntity;

    // hollow_crypt has no authored leaveOffset: the default south drop
    // (0, -DUNGEON_DOOR_RETURN_INSET) faces the player back at Math.PI.
    expect(enterDungeon(sim.ctx, 'hollow_crypt', pid)).toBe(true);
    player.facing = 0.6; // an arbitrary interior facing, unrelated to the door
    player.prevFacing = 0.6;
    expect(leaveDungeon(sim.ctx, pid)).toBe(true);
    expect(player.facing).toBeCloseTo(Math.PI, 10);
    expect(player.prevFacing).toBeCloseTo(Math.PI, 10);

    // the_last_keep's facade drops the player forward (-x) onto the
    // terrace: leaveOffset { x: -3.5, z: 0 } faces sideways, -Math.PI / 2,
    // proving the facing tracks the door's own authored offset rather than
    // a single hardcoded direction.
    expect(enterDungeon(sim.ctx, 'the_last_keep', pid, true)).toBe(true);
    player.facing = -2.9;
    player.prevFacing = -2.9;
    expect(leaveDungeon(sim.ctx, pid)).toBe(true);
    expect(player.facing).toBeCloseTo(-Math.PI / 2, 10);
    expect(player.prevFacing).toBeCloseTo(-Math.PI / 2, 10);
  });

  // Bug repro: jumping into a dungeon door mid-air (the reported "jump into the
  // outer entrance" crypt repro) carries the overworld jump's airborne state
  // across the teleport. Every other sim teleport (portals.ts, sim.ts charge/
  // follow, unstuck.ts, spirit.ts) resets vy/jumping/onGround/fallStartY as
  // part of landing "settled"; enterDungeon/leaveDungeon must do the same, or
  // the next vertical pass computes a bogus drop against the stale overworld
  // fallStartY and deals fall damage unrelated to any real fall.
  it('jumping into a dungeon door lands settled, with no fall damage from the leftover overworld jump', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Jumper');
    const p = sim.entities.get(pid) as AnyEntity;
    p.maxHp = p.hp = 100_000;
    const door = hollowDoor(sim);
    teleport(sim, p, door.pos.x, door.pos.z);
    // Mid-air from a jump taken just before crossing the door trigger: the
    // ratcheted fallStartY (player_motion.ts's Math.max climb while airborne)
    // sits well above the door, same as a real jump approaching from higher
    // ground would leave it.
    p.onGround = false;
    p.jumping = true;
    p.vy = -1;
    p.fallStartY = p.pos.y + 30;

    updateDoorTriggers(sim.ctx, p);
    expect(sim.instanceSlotAt(p.pos)).not.toBeNull(); // confirms entry actually happened

    sim.tick();

    expect(p.hp).toBe(100_000);
    expect(p.onGround).toBe(true);
    expect(p.jumping).toBe(false);
    expect(p.fallStartY).toBeCloseTo(p.pos.y, 5);
  });

  it('a party of two walking the same door shares ONE instance (instanceKeyFor)', () => {
    const sim = makeSim();
    const a = sim.addPlayer('warrior', 'Aaa');
    const b = sim.addPlayer('mage', 'Bbb');
    sim.partyInvite(b, a);
    sim.partyAccept(b);
    const ea = sim.entities.get(a) as AnyEntity;
    const eb = sim.entities.get(b) as AnyEntity;
    const door = hollowDoor(sim);

    teleport(sim, ea, door.pos.x, door.pos.z);
    updateDoorTriggers(sim.ctx, ea);
    teleport(sim, eb, door.pos.x, door.pos.z);
    updateDoorTriggers(sim.ctx, eb);

    expect(sim.instanceSlotAt(ea.pos)).toBe(sim.instanceSlotAt(eb.pos));
    const claimed = (sim.instances as any[]).filter(
      (i) => i.dungeonId === 'hollow_crypt' && i.partyKey !== null,
    );
    expect(claimed.length).toBe(1);
    expect(claimed[0].partyKey).toBe(instanceKeyFor(sim.ctx, a));
  });

  it('walking the exit portal climbs the player back out (no DUNGEON_LIST[0] fallback)', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    const p = sim.entities.get(pid) as AnyEntity;
    const door = hollowDoor(sim);
    teleport(sim, p, door.pos.x, door.pos.z);
    updateDoorTriggers(sim.ctx, p);
    const inst = claimedHollow(sim);

    const exit = sim.entities.get(inst.exitId) as AnyEntity;
    teleport(sim, p, exit.pos.x, exit.pos.z);
    updateDoorTriggers(sim.ctx, p);

    expect(sim.instanceSlotAt(p.pos)).toBeNull(); // back outside the instance
  });

  it('leaving the dungeon scrubs the leaver from every inside hate table (no exit dancing)', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Dancer');
    const p = sim.entities.get(pid) as AnyEntity;
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedHollow(sim);

    // Pull the first pack mob: real threat + aggro + a taunt-style forced lock.
    const mob = mobInInstance(sim, inst, 'crypt_ossuary_warrior');
    teleport(sim, p, mob.pos.x + 3, mob.pos.z);
    p.maxHp = p.hp = 1_000_000;
    sim.dealDamage(p, mob, 25, false, 'physical', 'Strike', 'hit', true);
    mob.forcedTargetId = pid;
    mob.forcedTargetTimer = 3;
    expect(mob.threat.get(pid)).toBeGreaterThan(0);
    expect(mob.aggroTargetId).toBe(pid);

    leaveDungeon(sim.ctx, pid);

    expect(sim.instanceSlotAt(p.pos)).toBeNull(); // actually outside
    expect(mob.threat.has(pid)).toBe(false);
    expect(mob.aggroTargetId).toBeNull();
    expect(mob.forcedTargetId).toBeNull();
  });

  it('the mob re-targets a remaining party member instead of chasing the leaver', () => {
    const sim = makeSim();
    const a = sim.addPlayer('warrior', 'Leaver');
    const b = sim.addPlayer('mage', 'Stayer');
    sim.partyInvite(b, a);
    sim.partyAccept(b);
    const ea = sim.entities.get(a) as AnyEntity;
    const eb = sim.entities.get(b) as AnyEntity;
    enterDungeon(sim.ctx, 'hollow_crypt', a);
    enterDungeon(sim.ctx, 'hollow_crypt', b);
    const inst = claimedHollow(sim);

    const mob = mobInInstance(sim, inst, 'crypt_ossuary_warrior');
    teleport(sim, ea, mob.pos.x + 3, mob.pos.z);
    teleport(sim, eb, mob.pos.x - 3, mob.pos.z);
    ea.maxHp = ea.hp = 1_000_000;
    eb.maxHp = eb.hp = 1_000_000;
    // The leaver pulls first and out-threats the stayer, so the mob locks on
    // the leaver; the stayer is on the table with a sliver of threat.
    sim.dealDamage(ea, mob, 100, false, 'physical', 'Strike', 'hit', true);
    sim.dealDamage(eb, mob, 10, false, 'fire', 'Bolt', 'hit', true);
    expect(mob.aggroTargetId).toBe(a);

    leaveDungeon(sim.ctx, a);
    sim.tick();

    expect(mob.threat.has(a)).toBe(false);
    expect(mob.threat.get(b)).toBeGreaterThan(0);
    expect(mob.aggroTargetId).toBe(b);
  });

  // A mid-combat door exit still scrubs the leaver immediately (the #1955
  // anti-exit-kiting fix above stays load-bearing). With nobody left on the
  // table the pack walks home and resets: full health, idle, empty table. That
  // reset is the whole cost of leaving, and it is the ONLY way out of a fight
  // inside a slot (instances/instance_combat_hold.ts): coming back is a fresh
  // pull of a whole pack, never a resumed one.
  describe('mid-combat exit is a classic zone-out reset', () => {
    it('leaving, then walking back in, meets a healed, idle pack with an empty hate table', () => {
      const sim = makeSim();
      const pid = sim.addPlayer('warrior', 'Ticker');
      const p = sim.entities.get(pid) as AnyEntity;
      enterDungeon(sim.ctx, 'hollow_crypt', pid);
      const inst = claimedHollow(sim);

      const mob = mobInInstance(sim, inst, 'crypt_ossuary_warrior');
      teleport(sim, p, mob.pos.x + 3, mob.pos.z);
      p.maxHp = p.hp = 1_000_000;
      sim.dealDamage(p, mob, mob.maxHp - 40, false, 'physical', 'Strike', 'hit', true);
      expect(mob.hp).toBeLessThan(mob.maxHp);
      expect(mob.threat.get(pid)).toBeGreaterThan(0);
      const epochBefore = mob.evadeEpoch;

      leaveDungeon(sim.ctx, pid);
      // The #1955 fix still stands: the leaver is dropped immediately, no dancing.
      expect(mob.threat.has(pid)).toBe(false);
      expect(mob.aggroTargetId).toBeNull();

      // The real tick loop: the mob gives up, walks home, and resets in full.
      for (let i = 0; i < 20 * 15 && mob.evadeEpoch === epochBefore; i++) sim.tick();
      expect(mob.evadeEpoch).toBe(epochBefore + 1);
      expect(mob.hp).toBe(mob.maxHp);
      expect(mob.aiState).toBe('idle');
      expect(mob.inCombat).toBe(false);
      expect(mob.threat.size).toBe(0);

      // A prompt return is a fresh pull: nothing is restored.
      enterDungeon(sim.ctx, 'hollow_crypt', pid);
      sim.tick();
      expect(mob.threat.has(pid)).toBe(false);
      expect(mob.aggroTargetId).toBeNull();
      expect(mob.inCombat).toBe(false);
    });

    it('a full party chaining exits resets the whole pack, and returning re-pulls it whole', () => {
      const sim = makeSim();
      const a = sim.addPlayer('warrior', 'Left1');
      const b = sim.addPlayer('mage', 'Left2');
      sim.partyInvite(b, a);
      sim.partyAccept(b);
      const ea = sim.entities.get(a) as AnyEntity;
      const eb = sim.entities.get(b) as AnyEntity;
      enterDungeon(sim.ctx, 'hollow_crypt', a);
      enterDungeon(sim.ctx, 'hollow_crypt', b);
      const inst = claimedHollow(sim);

      const mob = mobInInstance(sim, inst, 'crypt_ossuary_warrior');
      teleport(sim, ea, mob.pos.x + 3, mob.pos.z);
      teleport(sim, eb, mob.pos.x - 3, mob.pos.z);
      ea.maxHp = ea.hp = 1_000_000;
      eb.maxHp = eb.hp = 1_000_000;
      sim.dealDamage(ea, mob, mob.maxHp - 100, false, 'physical', 'Strike', 'hit', true);
      sim.dealDamage(eb, mob, 10, false, 'fire', 'Bolt', 'hit', true);
      expect(mob.aggroTargetId).toBe(a);
      const damagedHp = mob.hp;

      // Chained exits: the WHOLE pack is scrubbed, not just partially.
      leaveDungeon(sim.ctx, a);
      leaveDungeon(sim.ctx, b);
      expect(mob.threat.size).toBe(0);
      expect(mob.aggroTargetId).toBeNull();
      for (let i = 0; i < 20 * 15 && mob.aiState !== 'idle'; i++) sim.tick();
      expect(mob.hp).toBe(mob.maxHp);
      expect(mob.hp).toBeGreaterThan(damagedHp);

      // Both walk back in: a whole, unengaged pack, not the fight they left.
      enterDungeon(sim.ctx, 'hollow_crypt', a);
      enterDungeon(sim.ctx, 'hollow_crypt', b);
      sim.tick();
      expect(mob.threat.size).toBe(0);
      expect(mob.inCombat).toBe(false);
    });

    it('an evade-home reset is never deferred: it heals and clears the moment the mob is home', () => {
      const sim = makeSim();
      const a = sim.addPlayer('warrior', 'Wanderer');
      const ea = sim.entities.get(a) as AnyEntity;
      enterDungeon(sim.ctx, 'hollow_crypt', a);
      const inst = claimedHollow(sim);

      const mob = mobInInstance(sim, inst, 'crypt_ossuary_warrior');
      teleport(sim, ea, mob.pos.x + 3, mob.pos.z);
      ea.maxHp = ea.hp = 1_000_000;
      sim.dealDamage(ea, mob, mob.maxHp - 40, false, 'physical', 'Strike', 'hit', true);
      leaveDungeon(sim.ctx, a);

      resetEvadingMob(sim.ctx, mob);
      expect(mob.inCombat).toBe(false);
      expect(mob.hp).toBe(mob.maxHp);
      expect(mob.threat.size).toBe(0);
    });
  });
});

describe('dungeons: heroic difficulty', () => {
  it('resets a cleared durable solo claim before starting the selected heroic difficulty', () => {
    const sim = makeSim(456);
    const firstPid = sim.addPlayer('warrior', 'Switcher', { characterId: 77 });

    enterDungeon(sim.ctx, 'hollow_crypt', firstPid);
    const normalInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const normalBoss = mobInInstance(sim, normalInst, 'morthen');
    const firstPlayer = sim.entities.get(firstPid) as AnyEntity;
    teleport(sim, firstPlayer, normalBoss.pos.x, normalBoss.pos.z);
    sim.dealDamage(firstPlayer, normalBoss, normalBoss.hp + 100000, false, 'physical', null, 'hit');
    expect(normalBoss.dead).toBe(true);

    // A relog keeps the anti-exploit durable claim and its defeated boss.
    sim.removePlayer(firstPid);
    const secondPid = sim.addPlayer('warrior', 'Switcher', { characterId: 77 });
    enterDungeon(sim.ctx, 'hollow_crypt', secondPid);
    expect(mobInInstance(sim, normalInst, 'morthen').dead).toBe(true);

    // Loot the defeated boss, leave, select the other difficulty, and explicitly
    // reset the empty old-difficulty claim before entering Heroic.
    normalBoss.lootable = false;
    normalBoss.loot = null;
    leaveDungeon(sim.ctx, secondPid);
    sim.setDungeonDifficulty('heroic', secondPid);
    sim.resetDungeonInstances(secondPid);
    expect(normalInst.partyKey).not.toBeNull();
    expect(normalInst.difficulty).toBe('heroic');
    enterDungeon(sim.ctx, 'hollow_crypt', secondPid);

    const heroicInst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    expect(heroicInst).toBeTruthy();
    expect(mobInInstance(sim, heroicInst, 'morthen').dead).toBe(false);
    // The reset owner actually got IN during the cooldown: the replacement
    // claim is the one entry the lock must always admit.
    expect(sim.instanceSlotAt((sim.entities.get(secondPid) as AnyEntity).pos)).not.toBeNull();
  });

  it('tells a player entering a claim at the other difficulty how to transition', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Confused', { characterId: 78 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, pid);
    selectDifficultyWithoutSwitch(sim, 'heroic', pid);

    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', pid);

    // The old claim still wins (mid-run flips and corpse runs depend on it),
    // but the entry is no longer silent about the difficulty mismatch.
    expect(claimedDungeon(sim, 'hollow_crypt', 'normal')).toBe(inst);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'log' &&
          event.pid === pid &&
          event.text ===
            'This instance is set to Normal difficulty. Use Reset All Instances to start a fresh Heroic run.',
      ),
    ).toBe(true);

    // Matching difficulty re-entry stays quiet.
    leaveDungeon(sim.ctx, pid);
    selectDifficultyWithoutSwitch(sim, 'normal', pid);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) => event.type === 'log' && /Use Reset All Instances/.test(event.text ?? ''),
      ),
    ).toBe(false);
  });

  it('resets an empty claim at its current difficulty, then holds the five-minute cooldown', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Farmer', { characterId: 89 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const claimId = inst.exitId;
    leaveDungeon(sim.ctx, pid);

    sim.drainEvents();
    sim.resetDungeonInstances(pid);

    // No difficulty change was needed: the slot is reclaimed fresh at Normal.
    expect(inst.exitId).not.toBe(claimId);
    expect(inst.difficulty).toBe('normal');
    expect(inst.partyKey).not.toBeNull();
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === pid &&
          event.text === 'All instances have been reset.',
      ),
    ).toBe(true);

    // Nobody has entered the replacement yet, so it is already fresh: a second
    // press neither rebuilds it nor moves the cooldown.
    const freshClaimId = inst.exitId;
    const freshAvailableAt = inst.resetAvailableAt;
    sim.resetDungeonInstances(pid);
    expect(inst.exitId).toBe(freshClaimId);
    expect(inst.resetAvailableAt).toBe(freshAvailableAt);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === pid &&
          event.text ===
            'Your instances are already fresh. Nobody has entered them since they were last reset.',
      ),
    ).toBe(true);

    // Once the run is used, a reset inside the window is refused, so the
    // button is not a zero-downtime Normal boss respawn loop.
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    leaveDungeon(sim.ctx, pid);
    sim.resetDungeonInstances(pid);
    expect(inst.exitId).toBe(freshClaimId);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === pid &&
          event.text === 'Instances can only be reset once every 5 minutes.',
      ),
    ).toBe(true);

    sim.time += INSTANCE_EMPTY_TIMEOUT;
    sim.resetDungeonInstances(pid);
    expect(inst.exitId).not.toBe(freshClaimId);
    expect(inst.difficulty).toBe('normal');
  });

  it('leaves every lockout timing untouched by a same-difficulty reset', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Timekeeper', { characterId: 95 });
    const meta = sim.players.get(pid)!;
    const heroicUntil = sim.time + 3600;
    meta.raidLockouts.set('hollow_crypt:heroic', heroicUntil);
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const claimId = inst.exitId;
    leaveDungeon(sim.ctx, pid);
    const before = [...meta.raidLockouts];

    sim.resetDungeonInstances(pid);

    expect(inst.exitId).not.toBe(claimId);
    expect([...meta.raidLockouts]).toEqual(before);
    expect(meta.raidLockouts.get('hollow_crypt:heroic')).toBe(heroicUntil);
  });

  it('rebuilds a same-difficulty Heroic claim while the leader holds that Heroic lockout, leaving the lockout untouched', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'HeroicLocked', { characterId: 96 });
    sim.setDungeonDifficulty('heroic', pid);
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const claimId = inst.exitId;
    leaveDungeon(sim.ctx, pid);
    const meta = sim.players.get(pid)!;
    const heroicUntil = sim.time + 3600;
    meta.raidLockouts.set('hollow_crypt:heroic', heroicUntil);

    sim.drainEvents();
    sim.resetDungeonInstances(pid);

    // No lockout refuses the rebuild: the locked leader reruns the fresh claim
    // as a loot-less helper, and the lockout itself is never moved.
    expect(inst.exitId).not.toBe(claimId);
    expect(inst.difficulty).toBe('heroic');
    expect(meta.raidLockouts.get('hollow_crypt:heroic')).toBe(heroicUntil);
    const events = sim.drainEvents() as any[];
    expect(
      events.some(
        (event) =>
          event.type === 'error' &&
          event.pid === pid &&
          event.text === 'All instances have been reset.',
      ),
    ).toBe(true);
    expect(events.some((event) => /You are locked to/.test(event.text ?? ''))).toBe(false);
  });

  it('refuses a same-difficulty reset while a party member is still inside', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'OutsideLead', { characterId: 97 });
    const member = sim.addPlayer('priest', 'StillInside', { characterId: 98 });
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', member);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const claimId = inst.exitId;
    leaveDungeon(sim.ctx, leader);

    sim.drainEvents();
    sim.resetDungeonInstances(leader);

    expect(inst.exitId).toBe(claimId);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === leader &&
          event.text === 'You cannot reset instances while someone is still inside.',
      ),
    ).toBe(true);

    leaveDungeon(sim.ctx, member);
    sim.resetDungeonInstances(leader);
    expect(inst.exitId).not.toBe(claimId);
    expect(inst.difficulty).toBe('normal');
  });

  it('lets a cleared Normal run start fresh once, then holds the cooldown', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Clearer', { characterId: 100 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const claimId = inst.exitId;
    const boss = mobInInstance(sim, inst, 'morthen');
    (sim as any).dealDamage(
      sim.entities.get(pid),
      boss,
      boss.hp + 1000,
      false,
      'physical',
      null,
      'hit',
    );
    expect(boss.dead).toBe(true);
    // The kill binds the clearer to this claim (no reforming into a second run).
    expect(sim.dungeonResetLocks.get('char:100:hollow_crypt')).toEqual({
      availableAt: Number.POSITIVE_INFINITY,
      claimId,
    });
    boss.lootable = false;
    leaveDungeon(sim.ctx, pid);

    sim.resetDungeonInstances(pid);

    expect(inst.exitId).not.toBe(claimId);
    expect(inst.difficulty).toBe('normal');
    expect(mobInInstance(sim, inst, 'morthen').dead).toBe(false);
    expect(sim.dungeonResetLocks.get('char:100:hollow_crypt')).toEqual({
      availableAt: sim.time + INSTANCE_EMPTY_TIMEOUT,
      claimId: inst.exitId,
    });
  });

  it('refuses a same-difficulty reset while a released corpse still lies inside', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'CorpseLead', { characterId: 101 });
    const member = sim.addPlayer('priest', 'FallenMember', { characterId: 102 });
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', member);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const claimId = inst.exitId;
    const ghost = sim.entities.get(member) as AnyEntity;
    (sim as any).handleDeath(ghost, mobInInstance(sim, inst, 'morthen'));
    sim.releaseSpirit(member);
    expect(ghost.ghost).toBe(true);
    expect(sim.instanceSlotAt(ghost.pos)).toBeNull();
    leaveDungeon(sim.ctx, leader);

    sim.drainEvents();
    sim.resetDungeonInstances(leader);

    expect(inst.exitId).toBe(claimId);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === leader &&
          event.text === 'You cannot reset instances while someone is still inside.',
      ),
    ).toBe(true);
  });

  it('refuses a same-difficulty reset from a party member who is not the leader', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'TrueLead', { characterId: 103 });
    const member = sim.addPlayer('priest', 'NotLead', { characterId: 104 });
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const claimId = inst.exitId;
    leaveDungeon(sim.ctx, leader);

    sim.drainEvents();
    sim.resetDungeonInstances(member);

    expect(inst.exitId).toBe(claimId);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === member &&
          event.text === 'You are not the party leader.',
      ),
    ).toBe(true);
  });

  it('never resets a claim when the difficulty selected is the one it already uses', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Reselector', { characterId: 99 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const claimId = inst.exitId;
    leaveDungeon(sim.ctx, pid);

    sim.setDungeonDifficulty('normal', pid);

    // Only the explicit Reset All Instances action rebuilds a matching claim;
    // the difficulty toggle stays a pure transition.
    expect(inst.exitId).toBe(claimId);
    expect(inst.resetAvailableAt).toBe(0);
  });

  it('binds a reset to the selected difficulty so toggle-reset-toggle cannot respawn Normal', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'ToggleFarmer', { characterId: 92 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const normalInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, pid);

    sim.setDungeonDifficulty('heroic', pid);
    sim.resetDungeonInstances(pid);
    expect(normalInst.difficulty).toBe('heroic');

    sim.setDungeonDifficulty('normal', pid);
    sim.drainEvents();
    sim.resetDungeonInstances(pid);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === pid &&
          event.text === 'Instances can only be reset once every 5 minutes.',
      ),
    ).toBe(true);
    enterDungeon(sim.ctx, 'hollow_crypt', pid);

    expect(claimedDungeon(sim, 'hollow_crypt', 'normal')).toBeUndefined();
    expect(claimedDungeon(sim, 'hollow_crypt', 'heroic')).toBe(normalInst);
    // Entry into the exact replacement claim during the cooldown succeeded:
    // the conflict predicate must key on the claim identity, not the lock alone.
    expect(sim.instanceSlotAt((sim.entities.get(pid) as AnyEntity).pos)).not.toBeNull();
  });

  it('allows the reverse transition when the five-minute cooldown expires', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Patient', { characterId: 202 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, pid);
    sim.setDungeonDifficulty('heroic', pid);
    sim.resetDungeonInstances(pid);
    const heroicClaimId = inst.exitId;
    sim.setDungeonDifficulty('normal', pid);

    sim.time += INSTANCE_EMPTY_TIMEOUT;
    sim.resetDungeonInstances(pid);

    expect(inst.difficulty).toBe('normal');
    expect(inst.exitId).not.toBe(heroicClaimId);
  });

  it('keeps the cooldown when the owners reform under a new party id', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'Reformer', { characterId: 93 });
    const member = sim.addPlayer('warrior', 'Rejoiner', { characterId: 94 });
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const normalInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, leader);

    sim.setDungeonDifficulty('heroic', leader);
    sim.resetDungeonInstances(leader);
    expect(normalInst.difficulty).toBe('heroic');

    sim.setDungeonDifficulty('normal', leader);
    sim.partyLeave(member);
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', leader);

    expect(claimedDungeon(sim, 'hollow_crypt', 'normal')).toBeUndefined();
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === leader &&
          event.text === 'Instances can only be reset once every 5 minutes.',
      ),
    ).toBe(true);

    sim.time += INSTANCE_EMPTY_TIMEOUT;
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    expect(claimedDungeon(sim, 'hollow_crypt', 'normal')).toBeTruthy();
  });

  it('keeps the cooldown on the claim when every original owner leaves the party', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'OriginalLeader', { characterId: 193 });
    const original = sim.addPlayer('warrior', 'OriginalMember', { characterId: 194 });
    const replacementLeader = sim.addPlayer('warrior', 'ReplacementLeader', {
      characterId: 195,
    });
    const replacementMember = sim.addPlayer('warrior', 'ReplacementMember', {
      characterId: 196,
    });
    sim.partyInvite(original, leader);
    sim.partyAccept(original);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const normalInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, leader);

    sim.setDungeonDifficulty('heroic', leader);
    sim.resetDungeonInstances(leader);
    const resetClaimId = normalInst.exitId;
    expect(normalInst.difficulty).toBe('heroic');

    sim.partyInvite(replacementLeader, leader);
    sim.partyAccept(replacementLeader);
    sim.partyInvite(replacementMember, leader);
    sim.partyAccept(replacementMember);
    sim.partyPromote(replacementLeader, leader);
    sim.partyLeave(leader);
    sim.partyLeave(original);
    sim.setDungeonDifficulty('normal', replacementLeader);
    sim.drainEvents();

    sim.resetDungeonInstances(replacementLeader);

    expect(normalInst.exitId).toBe(resetClaimId);
    expect(normalInst.difficulty).toBe('heroic');
    expect(
      sim
        .drainEvents()
        .some(
          (event) =>
            event.type === 'error' &&
            event.pid === replacementLeader &&
            event.text === 'Instances can only be reset once every 5 minutes.',
        ),
    ).toBe(true);

    sim.partyLeave(replacementMember);
    sim.partyInvite(replacementMember, replacementLeader);
    sim.partyAccept(replacementMember);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', replacementLeader);

    expect(claimedDungeon(sim, 'hollow_crypt', 'normal')).toBeUndefined();
    expect(
      sim
        .drainEvents()
        .some(
          (event) =>
            event.type === 'error' &&
            event.pid === replacementLeader &&
            event.text === 'Instances can only be reset once every 5 minutes.',
        ),
    ).toBe(true);
  });

  it("keeps a reset owner out of another party's pre-created claim during cooldown", () => {
    const sim = makeSim();
    const owner = sim.addPlayer('warrior', 'ResetOwner', { characterId: 95 });
    enterDungeon(sim.ctx, 'hollow_crypt', owner);
    const resetClaim = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, owner);
    sim.setDungeonDifficulty('heroic', owner);
    sim.resetDungeonInstances(owner);
    expect(resetClaim.difficulty).toBe('heroic');

    const friend = sim.addPlayer('warrior', 'Friend', { characterId: 96 });
    const helper = sim.addPlayer('warrior', 'Helper', { characterId: 97 });
    sim.partyInvite(helper, friend);
    sim.partyAccept(helper);
    enterDungeon(sim.ctx, 'hollow_crypt', friend);
    const freshNormal = claimedDungeon(sim, 'hollow_crypt', 'normal');
    expect(freshNormal).toBeTruthy();
    leaveDungeon(sim.ctx, friend);

    sim.partyInvite(owner, friend);
    sim.partyAccept(owner);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', owner);

    expect(sim.instanceSlotAt(sim.entities.get(owner)?.pos ?? { x: 0, y: 0, z: 0 })).toBeNull();
    expect(
      sim
        .drainEvents()
        .some(
          (event) =>
            event.type === 'error' &&
            event.pid === owner &&
            event.text === 'Instances can only be reset once every 5 minutes.',
        ),
    ).toBe(true);
  });

  it('inherits the cooldown from the party claim itself when no member holds a lock', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'ClaimHolder', { characterId: 210 });
    const member = sim.addPlayer('warrior', 'Second', { characterId: 211 });
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, leader);
    sim.setDungeonDifficulty('heroic', leader);
    sim.resetDungeonInstances(leader);
    expect(inst.difficulty).toBe('heroic');

    // Simulate every member's char-keyed lock evaporating (a future join path
    // that forgets them): the claim's own resetAvailableAt must still poison
    // joiners, or roster churn could rotate the cooldown away.
    sim.dungeonResetLocks.clear();
    const joiner = sim.addPlayer('warrior', 'Freshest', { characterId: 212 });
    sim.partyInvite(joiner, leader);
    sim.partyAccept(joiner);
    sim.partyLeave(joiner);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', joiner);

    expect(sim.instanceSlotAt((sim.entities.get(joiner) as AnyEntity).pos)).toBeNull();
    expect(
      sim
        .drainEvents()
        .some(
          (event) =>
            event.type === 'error' &&
            event.pid === joiner &&
            event.text === 'Instances can only be reset once every 5 minutes.',
        ),
    ).toBe(true);
  });

  it('never shortens an existing reset lock when joining a party', () => {
    const sim = makeSim();
    const mule = sim.addPlayer('warrior', 'OldLock', { characterId: 231 });
    enterDungeon(sim.ctx, 'hollow_crypt', mule);
    leaveDungeon(sim.ctx, mule);
    sim.setDungeonDifficulty('heroic', mule);
    sim.resetDungeonInstances(mule);

    // Much later (the mule's lock is nearly expired) the farmer resets too,
    // then briefly joins the mule's party hoping to inherit the shorter lock.
    sim.time += INSTANCE_EMPTY_TIMEOUT - 5;
    const farmer = sim.addPlayer('warrior', 'Launderer', { characterId: 230 });
    enterDungeon(sim.ctx, 'hollow_crypt', farmer);
    const farmerClaim = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, farmer);
    sim.setDungeonDifficulty('heroic', farmer);
    sim.resetDungeonInstances(farmer);
    expect(farmerClaim.difficulty).toBe('heroic');
    sim.partyInvite(farmer, mule);
    sim.partyAccept(farmer);
    sim.partyLeave(farmer);

    // Past the mule's expiry but far inside the farmer's own cooldown: the
    // farmer's own lock must be intact, so rotating to a fresh party key still
    // cannot mint a fresh run (the laundering exploit's actual payoff).
    sim.time += 10;
    sim.setDungeonDifficulty('normal', farmer);
    const helper = sim.addPlayer('warrior', 'CleanHelper', { characterId: 232 });
    sim.partyInvite(helper, farmer);
    sim.partyAccept(helper);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', farmer);

    expect(farmerClaim.difficulty).toBe('heroic');
    expect(sim.instanceSlotAt((sim.entities.get(farmer) as AnyEntity).pos)).toBeNull();
    expect(
      sim
        .drainEvents()
        .some(
          (event) =>
            event.type === 'error' &&
            event.pid === farmer &&
            event.text === 'Instances can only be reset once every 5 minutes.',
        ),
    ).toBe(true);
  });

  it('lets a ghost corpse-run back into the party claim past a partymate reset lock', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'RunLeader', { characterId: 220 });
    const runner = sim.addPlayer('warrior', 'CorpseGhost', { characterId: 221 });
    const locked = sim.addPlayer('warrior', 'RecentReset', { characterId: 222 });
    // The future recruit earns a reset lock on their own solo claim first.
    enterDungeon(sim.ctx, 'hollow_crypt', locked);
    leaveDungeon(sim.ctx, locked);
    sim.setDungeonDifficulty('heroic', locked);
    sim.resetDungeonInstances(locked);

    sim.partyInvite(runner, leader);
    sim.partyAccept(runner);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', runner);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const boss = mobInInstance(sim, inst, 'morthen');
    const ghost = sim.entities.get(runner) as AnyEntity;
    (sim as any).handleDeath(ghost, boss);
    sim.releaseSpirit(runner);
    expect(ghost.ghost).toBe(true);
    expect(ghost.corpseInstanceId).toBe(inst.exitId);

    // A mid-run recruit carries a conflicting reset lock; the corpse run must
    // still get back through the door to resurrect.
    sim.partyInvite(locked, leader);
    sim.partyAccept(locked);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', runner);

    expect(ghost.ghost).toBe(false);
    expect(sim.instanceSlotAt(ghost.pos)).not.toBeNull();
  });

  it('preserves an empty claim while unlooted boss loot remains inside', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Looter', { characterId: 90 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const boss = mobInInstance(sim, inst, 'morthen');
    const player = sim.entities.get(pid) as AnyEntity;
    teleport(sim, player, boss.pos.x, boss.pos.z);
    sim.dealDamage(player, boss, boss.hp + 100000, false, 'physical', null, 'hit');
    expect(boss.lootable).toBe(true);
    leaveDungeon(sim.ctx, pid);
    sim.setDungeonDifficulty('heroic', pid);

    sim.drainEvents();
    sim.resetDungeonInstances(pid);

    expect(inst.partyKey).not.toBeNull();
    expect(sim.entities.get(boss.id)).toBe(boss);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === pid &&
          event.text === 'You cannot reset instances while loot remains inside.',
      ),
    ).toBe(true);
  });

  it('preserves a heroic daily lockout when a used normal claim is rebuilt at Heroic', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Locked', { characterId: 91 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const normalInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, pid);
    selectDifficultyWithoutSwitch(sim, 'heroic', pid);
    const meta = sim.players.get(pid);
    expect(meta).toBeTruthy();
    meta?.raidLockouts.set('hollow_crypt:heroic', Number.MAX_SAFE_INTEGER);
    // The lockout no longer refuses the change's implicit reset: the slot is
    // rebuilt at Heroic, and the explicit reset then finds it already fresh.
    sim.setDungeonDifficulty('heroic', pid);
    expect(normalInst.difficulty).toBe('heroic');

    sim.resetDungeonInstances(pid);
    expect(normalInst.partyKey).not.toBeNull();
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', pid);

    // The locked player walks into the Heroic rebuild (as a helper), and
    // neither reset moved the lockout.
    expect(claimedDungeon(sim, 'hollow_crypt', 'heroic')).toBe(normalInst);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) => event.type === 'log' && event.text === DUNGEONS.hollow_crypt.enterText,
      ),
    ).toBe(true);
    expect(meta?.raidLockouts.get('hollow_crypt:heroic')).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('refuses to reset an owned instance while a player is still inside', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Inside', { characterId: 88 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    sim.setDungeonDifficulty('heroic', pid);

    sim.drainEvents();
    sim.resetDungeonInstances(pid);

    expect(inst.partyKey).not.toBeNull();
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === pid &&
          event.text === 'You cannot reset instances while someone is still inside.',
      ),
    ).toBe(true);
  });

  it('allows only the party leader to reset the party claim', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'Leader', { characterId: 197 });
    const member = sim.addPlayer('mage', 'Member', { characterId: 198 });
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, leader);
    selectDifficultyWithoutSwitch(sim, 'heroic', leader);
    sim.drainEvents();

    sim.resetDungeonInstances(member);

    expect(inst.difficulty).toBe('normal');
    expect(
      sim
        .drainEvents()
        .some(
          (event) =>
            event.type === 'error' &&
            event.pid === member &&
            event.text === 'You are not the party leader.',
        ),
    ).toBe(true);
  });

  it('preserves every claim when one resettable dungeon still contains loot', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Atomic', { characterId: 199 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const hollow = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, pid);
    enterDungeon(sim.ctx, 'sunken_bastion', pid);
    const bastion = claimedDungeon(sim, 'sunken_bastion', 'normal');
    leaveDungeon(sim.ctx, pid);
    const hollowExit = hollow.exitId;
    const bastionExit = bastion.exitId;
    const lootMob = sim.entities.get(bastion.mobIds[0]) as AnyEntity;
    lootMob.lootable = true;
    sim.setDungeonDifficulty('heroic', pid);

    sim.resetDungeonInstances(pid);

    expect(hollow.exitId).toBe(hollowExit);
    expect(hollow.difficulty).toBe('normal');
    expect(bastion.exitId).toBe(bastionExit);
    expect(bastion.difficulty).toBe('normal');
    expect(sim.entities.get(lootMob.id)).toBe(lootMob);
  });

  it('refuses a reset while a released corpse run remains bound to the claim', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'CorpseRunner', { characterId: 200 });
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    const boss = mobInInstance(sim, inst, 'morthen');
    const player = sim.entities.get(pid) as AnyEntity;
    (sim as any).handleDeath(player, boss);
    sim.releaseSpirit(pid);
    expect(player.ghost).toBe(true);
    expect(player.corpseInstanceId).toBe(inst.exitId);
    expect(sim.instanceSlotAt(player.pos)).toBeNull();
    const claimId = inst.exitId;
    sim.setDungeonDifficulty('heroic', pid);
    sim.drainEvents();

    sim.resetDungeonInstances(pid);

    expect(inst.exitId).toBe(claimId);
    expect(inst.difficulty).toBe('normal');
    expect(
      sim
        .drainEvents()
        .some(
          (event) =>
            event.type === 'error' &&
            event.pid === pid &&
            event.text === 'You cannot reset instances while someone is still inside.',
        ),
    ).toBe(true);
  });

  it('includes a raid-allowed claim in Reset All Instances, and nythraxis_crypt (no heroic mode) resets at its clamped Normal difficulty (issue #3784)', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Raider', { characterId: 201 });
    enterDungeon(sim.ctx, 'nythraxis_crypt', pid);
    const raidClaim = claimedDungeon(sim, 'nythraxis_crypt', 'normal');
    leaveDungeon(sim.ctx, pid);
    const claimId = raidClaim.exitId;
    sim.setDungeonDifficulty('heroic', pid);
    sim.drainEvents();

    sim.resetDungeonInstances(pid);

    // nythraxis_crypt is story content with no heroic tuning: the clamped
    // selection is still Normal, so the Heroic toggle left the claim alone
    // and the explicit reset rebuilds it fresh at Normal, exactly like any
    // other dungeon (raid claims used to be dropped from `owned` entirely).
    expect(raidClaim.exitId).not.toBe(claimId);
    expect(raidClaim.difficulty).toBe('normal');
    expect(raidClaim.partyKey).not.toBeNull();
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === pid &&
          event.text === 'All instances have been reset.',
      ),
    ).toBe(true);
  });

  it('claims heroic Hollow Crypt as a fixed heroic instance with level-22 transformed mobs', () => {
    const heroic = makeSim(123);
    const heroicPid = heroic.addPlayer('warrior', 'Hero');
    heroic.setDungeonDifficulty('heroic', heroicPid);

    enterDungeon(heroic.ctx, 'hollow_crypt', heroicPid);

    const heroicInst = claimedDungeon(heroic, 'hollow_crypt', 'heroic');
    expect(heroicInst).toBeTruthy();
    expect(heroicInst.difficulty).toBe('heroic');
    const heroicMorthen = mobInInstance(heroic, heroicInst, 'morthen');
    expect(heroicMorthen.level).toBe(22);

    // The health/damage/armor multipliers must survive independently of the
    // level-22 bump: pin the exact recomputed values, not just a > compare.
    const pins = expectedHeroicStats(MOBS.morthen, 'hollow_crypt');
    expect(heroicMorthen.maxHp).toBe(pins.maxHp);
    expect(heroicMorthen.weapon.min).toBe(pins.weaponMin);
    expect(heroicMorthen.weapon.max).toBe(pins.weaponMax);
    expect(heroicMorthen.stats.armor).toBe(pins.armor);
    // Fire-time mechanic scaling rides these per-entity fields (the mechanic
    // numbers are read from the base MOBS table, not the transformed template).
    // Morthen's encounter (encounters/hollow_crypt/morthen.ts) prices his
    // mechanics on their own factor, apart from the tank-swing floor.
    expect(heroicMorthen.mechanicDamageMult).toBe(
      HEROIC_DUNGEON_TUNING.hollow_crypt.mechanicDamageMultiplierByMob?.morthen,
    );
    expect(heroicMorthen.mechanicDamageMult).toBe(9);
    expect(heroicMorthen.mechanicHealMult).toBe(
      HEROIC_DUNGEON_TUNING.hollow_crypt.healthMultiplier,
    );

    // Anti-kite floor: every heroic mob that walks moves at least 8 (player
    // run speed 7); a template authored immobile stays immobile.
    expect(heroicMorthen.moveSpeed).toBe(8);
    // Heroic bosses can be neither controlled nor snared: a stun and a slow
    // both bounce off (entity-level immunity, since the applyAura gates read
    // the base MOBS table for the template flags).
    const stunAura = (sourceId: number) => ({
      id: 'test_stun',
      name: 'Test Stun',
      kind: 'stun' as const,
      remaining: 3,
      duration: 3,
      value: 0,
      sourceId,
      school: 'physical' as const,
    });
    const slowAura = (sourceId: number) => ({
      id: 'test_slow',
      name: 'Test Slow',
      kind: 'slow' as const,
      remaining: 3,
      duration: 3,
      value: 0.5,
      sourceId,
      school: 'frost' as const,
    });
    (heroic as any).applyAura(heroicMorthen, stunAura(heroicPid));
    (heroic as any).applyAura(heroicMorthen, slowAura(heroicPid));
    expect(heroicMorthen.auras.some((a: any) => a.id === 'test_stun')).toBe(false);
    expect(heroicMorthen.auras.some((a: any) => a.id === 'test_slow')).toBe(false);

    const normal = makeSim(123);
    const normalPid = normal.addPlayer('warrior', 'Normal');
    enterDungeon(normal.ctx, 'hollow_crypt', normalPid);
    const normalInst = claimedDungeon(normal, 'hollow_crypt', 'normal');
    const normalMorthen = mobInInstance(normal, normalInst, 'morthen');
    expect(normalMorthen.level).toBe(10);
    expect(heroicMorthen.maxHp).toBeGreaterThan(normalMorthen.maxHp);
    expect(heroicMorthen.weapon.min).toBeGreaterThan(normalMorthen.weapon.min);
    expect(normalMorthen.mechanicDamageMult).toBeUndefined();
    expect(normalMorthen.mechanicHealMult).toBeUndefined();
    // Normal Morthen keeps his template speed. He is still CC- and snare-immune,
    // but through the TEMPLATE flags (bosses are immune on both difficulties,
    // tests/dungeon_difficulty.test.ts): the heroic entity stamp stays heroic-only.
    expect(normalMorthen.moveSpeed).toBe(7);
    expect(normalMorthen.ccImmune).toBeUndefined();
    expect(normalMorthen.slowImmune).toBeUndefined();
    (normal as any).applyAura(normalMorthen, stunAura(normalPid));
    (normal as any).applyAura(normalMorthen, slowAura(normalPid));
    expect(normalMorthen.auras.some((a: any) => a.id === 'test_stun')).toBe(false);
    expect(normalMorthen.auras.some((a: any) => a.id === 'test_slow')).toBe(false);
  });

  it('supports heroic mode across all five five-player dungeons', () => {
    const finalBosses = [
      ['hollow_crypt', 'morthen'],
      ['sunken_bastion', 'vael_the_mistcaller'],
      ['drowned_temple', 'ysolei'],
      ['gravewyrm_sanctum', 'korzul_the_gravewyrm'],
      ['wildheart_basin', 'wildheart_high_priest'],
    ] as const;

    for (const [dungeonId, bossId] of finalBosses) {
      const sim = makeSim(321);
      const pid = sim.addPlayer('warrior', `Hero-${dungeonId}`);
      sim.setDungeonDifficulty('heroic', pid);

      enterDungeon(sim.ctx, dungeonId, pid);

      const inst = claimedDungeon(sim, dungeonId, 'heroic');
      expect(inst, `${dungeonId} did not claim a heroic instance`).toBeTruthy();
      expect(mobInInstance(sim, inst, bossId).level).toBe(22);
    }
  });

  it('never applies heroic selection to the Nythraxis attunement dungeon', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Attuned');
    sim.setDungeonDifficulty('heroic', pid);

    enterDungeon(sim.ctx, 'nythraxis_crypt', pid);

    expect(claimedDungeon(sim, 'nythraxis_crypt', 'heroic')).toBeUndefined();
    expect(claimedDungeon(sim, 'nythraxis_crypt', 'normal')).toBeTruthy();
  });

  it('a live claim wins over a flipped selection; the new difficulty applies after the reset', () => {
    const sim = makeSim(456);
    const pid = sim.addPlayer('warrior', 'Switcher');

    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const normalInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    expect(mobInInstance(sim, normalInst, 'morthen').level).toBe(10);

    // Flipping the selection mid-claim and re-entering rejoins the existing
    // normal instance (never mutating it, never claiming a parallel one): the
    // claimed difficulty is fixed for the instance's life. This is also the
    // ghost corpse-run path, so a dead member can never be stranded in a fresh
    // parallel instance by a mid-run flip.
    selectDifficultyWithoutSwitch(sim, 'heroic', pid);
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    expect(claimedDungeon(sim, 'hollow_crypt', 'heroic')).toBeUndefined();
    expect(normalInst.partyKey).not.toBeNull();
    expect(normalInst.difficulty).toBe('normal');
    expect(mobInInstance(sim, normalInst, 'morthen').level).toBe(10);

    // Leave and free the slot (fast-forward the empty-instance reset rather than
    // ticking out 300 real sim-seconds, which is slow under CI load); the freed
    // slot clears back to normal and the pending heroic selection applies next.
    leaveDungeon(sim.ctx, pid);
    teleport(sim, sim.entities.get(pid) as AnyEntity, 0, 0);
    normalInst.emptyFor = 100000;
    for (let i = 0; i < 40; i++) sim.tick();
    expect(normalInst.partyKey).toBeNull();
    expect(normalInst.difficulty).toBe('normal');

    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const heroicInst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    expect(heroicInst).toBeTruthy();
    expect(mobInInstance(sim, heroicInst, 'morthen').level).toBe(22);
    // 6000+ ticks of empty-instance countdown: comfortably under a second alone,
    // but borderline at the 5s default under full-suite core contention.
  }, 20000);

  it('a party formed after the leader chose heroic inherits the selection', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'Lead');
    const member = sim.addPlayer('mage', 'Late');
    sim.setDungeonDifficulty('heroic', leader);

    sim.partyInvite(member, leader);
    sim.partyAccept(member);

    expect(sim.dungeonDifficulty(leader)).toBe('heroic');
    expect(sim.dungeonDifficulty(member)).toBe('heroic');
  });

  it("a member's stale personal heroic preference never overrides an unset party", () => {
    const sim = makeSim();
    const member = sim.addPlayer('warrior', 'Stale');
    const leader = sim.addPlayer('mage', 'Fresh');
    sim.setDungeonDifficulty('heroic', member); // stamped while solo
    expect(sim.dungeonDifficulty(member)).toBe('heroic');

    sim.partyInvite(member, leader);
    sim.partyAccept(member);

    // Inside a party the party state is the only authority: the stale solo
    // stamp must not let a non-leader claim heroic at the door.
    expect(sim.dungeonDifficulty(member)).toBe('normal');
    enterDungeon(sim.ctx, 'hollow_crypt', member);
    expect(claimedDungeon(sim, 'hollow_crypt', 'heroic')).toBeUndefined();
    expect(claimedDungeon(sim, 'hollow_crypt', 'normal')).toBeTruthy();

    // Back solo the personal preference still applies.
    sim.partyLeave(member);
    expect(sim.dungeonDifficulty(member)).toBe('heroic');
  });

  it('boss adds summoned in a heroic instance spawn as level-22 transforms', () => {
    const sim = makeSim(31);
    const pid = sim.addPlayer('warrior', 'Adds');
    sim.setDungeonDifficulty('heroic', pid);
    enterDungeon(sim.ctx, 'sunken_bastion', pid);
    const inst = claimedDungeon(sim, 'sunken_bastion', 'heroic');
    const vael = mobInInstance(sim, inst, 'vael_the_mistcaller');

    vael.inCombat = true;
    vael.hp = Math.floor(vael.maxHp * 0.5);
    sim.tick();

    const adds = (vael.summonedIds as number[])
      .map((id) => sim.entities.get(id) as AnyEntity)
      .filter(Boolean);
    expect(adds.length).toBeGreaterThan(0);
    const pins = expectedHeroicStats(MOBS.drowned_thrall, 'sunken_bastion');
    for (const add of adds) {
      expect(add.templateId).toBe('drowned_thrall');
      expect(add.level).toBe(22);
      expect(add.maxHp).toBe(pins.maxHp);
      // Boss-SUMMONED adds swing and fire mechanics at the softer add
      // multiplier, not the dungeon-wide one (see tests/boss_add_leash.test.ts
      // for the weapon pins).
      expect(add.mechanicDamageMult).toBe(HEROIC_DUNGEON_TUNING.sunken_bastion.addDamageMultiplier);
    }
  });

  it('mechanicDamageMult scales aoePulse damage at the fire site', () => {
    // Two identical runs where the ONLY difference is a manually doubled
    // mechanicDamageMult on the same boss: the pulse rng draw is identical, so
    // the landed damage must double (within one point of rounding). This pins
    // the fire-site multiply that heroic spawns rely on.
    const run = (mult?: number): number => {
      const sim = makeSim(444);
      const pid = sim.addPlayer('warrior', 'Pulse');
      enterDungeon(sim.ctx, 'hollow_crypt', pid);
      const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
      const morthen = mobInInstance(sim, inst, 'morthen');
      // Skip his entrance at the Rite Ring (encounters/hollow_crypt): this
      // pins the pulse, not the cinematic.
      cryptDevTrigger(sim.ctx, inst, 'skip');
      if (mult !== undefined) morthen.mechanicDamageMult = mult;
      const p = sim.entities.get(pid) as AnyEntity;
      p.maxHp = 1_000_000;
      p.hp = 1_000_000;
      teleport(sim, p, morthen.pos.x + 1, morthen.pos.z);
      (sim as any).dealDamage(p, morthen, 1, false, 'physical', null, 'hit');
      morthen.pulseTimer = 0.1;
      for (let i = 0; i < 20 * 15; i++) {
        for (const ev of sim.tick() as any[]) {
          if (ev.type === 'damage' && ev.ability === 'Shadow Pulse' && ev.targetId === pid) {
            return ev.amount as number;
          }
        }
      }
      throw new Error('Shadow Pulse never fired');
    };

    const base = run();
    const doubled = run(2);
    expect(base).toBeGreaterThanOrEqual(12); // morthen aoePulse min
    expect(Math.abs(doubled - base * 2)).toBeLessThanOrEqual(1);
  });

  it('allows only the party leader to change the party dungeon difficulty', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'Leader');
    const member = sim.addPlayer('mage', 'Member');
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    sim.drainEvents();

    sim.setDungeonDifficulty('heroic', member);

    expect(sim.dungeonDifficulty(leader)).toBe('normal');
    expect(sim.dungeonDifficulty(member)).toBe('normal');
    expect(
      (sim.drainEvents() as any[]).some(
        (e) => e.type === 'error' && e.pid === member && e.text === 'You are not the party leader.',
      ),
    ).toBe(true);

    sim.setDungeonDifficulty('heroic', leader);

    expect(sim.dungeonDifficulty(leader)).toBe('heroic');
    expect(sim.dungeonDifficulty(member)).toBe('heroic');
  });

  it('a leader-set party difficulty never stamps other members personally', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'Boss');
    const member = sim.addPlayer('mage', 'Along');
    sim.partyInvite(member, leader);
    sim.partyAccept(member);

    sim.setDungeonDifficulty('heroic', leader);
    expect(sim.dungeonDifficulty(member)).toBe('heroic'); // mirrors the party while grouped

    // The member never chose heroic personally: leaving reverts them, and a
    // party they later lead does not inherit the old group's setting.
    sim.partyLeave(member);
    expect(sim.dungeonDifficulty(member)).toBe('normal');
    const third = sim.addPlayer('rogue', 'Newmate');
    sim.partyInvite(third, member);
    sim.partyAccept(third);
    expect(sim.dungeonDifficulty(third)).toBe('normal');
    // The setter keeps their own preference.
    expect(sim.dungeonDifficulty(leader)).toBe('heroic');
  });

  describe('a difficulty change resets the empty old-difficulty claims (no party reform)', () => {
    function partyAfterNormalRun(sim: AnySim) {
      const leader = sim.addPlayer('warrior', 'Leader', { characterId: 301 });
      const member = sim.addPlayer('mage', 'Member', { characterId: 302 });
      sim.partyInvite(member, leader);
      sim.partyAccept(member);
      enterDungeon(sim.ctx, 'hollow_crypt', leader);
      enterDungeon(sim.ctx, 'hollow_crypt', member);
      const normalInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
      leaveDungeon(sim.ctx, leader);
      leaveDungeon(sim.ctx, member);
      sim.drainEvents();
      return { leader, member, normalInst, partyId: sim.partyOf(leader)!.id };
    }

    it('the leader switches an entered party to Heroic and the whole group walks into Heroic', () => {
      const sim = makeSim();
      const { leader, member, normalInst, partyId } = partyAfterNormalRun(sim);
      const normalClaimId = normalInst.exitId;

      sim.setDungeonDifficulty('heroic', leader);

      const events = sim.drainEvents() as any[];
      expect(
        events.some((e) => e.pid === leader && e.text === 'Dungeon difficulty set to Heroic.'),
      ).toBe(true);
      expect(claimedDungeon(sim, 'hollow_crypt', 'normal')).toBeUndefined();
      expect(enterDungeon(sim.ctx, 'hollow_crypt', leader)).toBe(true);
      expect(enterDungeon(sim.ctx, 'hollow_crypt', member)).toBe(true);
      const heroicInst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
      expect(heroicInst).toBeTruthy();
      expect(heroicInst.exitId).not.toBe(normalClaimId);
      expect(heroicInst.partyKey).toBe(`party:${partyId}`);
      expect(mobInInstance(sim, heroicInst, 'morthen').level).toBe(22);
      // Same party throughout: nobody had to leave and re-invite.
      expect(sim.partyOf(leader)!.id).toBe(partyId);
      expect(sim.partyOf(member)!.id).toBe(partyId);
      const members = [leader, member].map((pid) => sim.entities.get(pid) as AnyEntity);
      for (const e of members) expect(sim.instanceSlotAt(e.pos)).toBe(heroicInst.slot);
    });

    it('re-selecting the current difficulty never resets the claim', () => {
      const sim = makeSim();
      const { leader, normalInst } = partyAfterNormalRun(sim);
      const normalClaimId = normalInst.exitId;

      sim.setDungeonDifficulty('normal', leader);

      const events = sim.drainEvents() as any[];
      expect(normalInst.exitId).toBe(normalClaimId);
      expect(normalInst.difficulty).toBe('normal');
      expect(events.some((e) => e.text === 'All instances have been reset.')).toBe(false);
      expect(events.some((e) => /reset/i.test(e.text ?? ''))).toBe(false);
    });

    it('a non-leader selection changes nothing and resets nothing', () => {
      const sim = makeSim();
      const { leader, member, normalInst } = partyAfterNormalRun(sim);
      const normalClaimId = normalInst.exitId;

      sim.setDungeonDifficulty('heroic', member);

      expect(sim.dungeonDifficulty(leader)).toBe('normal');
      expect(normalInst.exitId).toBe(normalClaimId);
      expect(normalInst.difficulty).toBe('normal');
    });

    it('keeps the live claim while a member is inside, and says why', () => {
      const sim = makeSim();
      const { leader, member, normalInst } = partyAfterNormalRun(sim);
      const normalClaimId = normalInst.exitId;
      enterDungeon(sim.ctx, 'hollow_crypt', member);
      sim.drainEvents();

      sim.setDungeonDifficulty('heroic', leader);

      // The selection still changes; only the reset is refused.
      expect(sim.dungeonDifficulty(leader)).toBe('heroic');
      expect(normalInst.exitId).toBe(normalClaimId);
      expect(normalInst.difficulty).toBe('normal');
      expect(
        (sim.drainEvents() as any[]).some(
          (e) =>
            e.type === 'error' &&
            e.pid === leader &&
            e.text === 'You cannot reset instances while someone is still inside.',
        ),
      ).toBe(true);
    });

    it('keeps the five-minute cooldown: switching straight back cannot respawn the old run', () => {
      const sim = makeSim();
      const { leader, normalInst } = partyAfterNormalRun(sim);
      sim.setDungeonDifficulty('heroic', leader);
      const heroicClaimId = normalInst.exitId;
      expect(normalInst.difficulty).toBe('heroic');
      sim.drainEvents();

      sim.setDungeonDifficulty('normal', leader);

      expect(normalInst.exitId).toBe(heroicClaimId);
      expect(normalInst.difficulty).toBe('heroic');
      expect(
        (sim.drainEvents() as any[]).some(
          (e) =>
            e.type === 'error' &&
            e.pid === leader &&
            e.text === 'Instances can only be reset once every 5 minutes.',
        ),
      ).toBe(true);
    });

    it('a selection with no claims to reset is silent about resets', () => {
      const sim = makeSim();
      const pid = sim.addPlayer('warrior', 'Fresh', { characterId: 303 });
      sim.drainEvents();

      sim.setDungeonDifficulty('heroic', pid);

      const texts = (sim.drainEvents() as any[]).map((e) => e.text);
      expect(texts).toContain('Dungeon difficulty set to Heroic.');
      expect(texts).not.toContain('You have no instances to reset.');
    });
  });
});

describe('dungeons: heroic marks', () => {
  it('registers the heroic_mark item the award path references', () => {
    expect(ITEMS[HEROIC_MARK_CURRENCY_ID]).toBeTruthy();
    expect(ITEMS[HEROIC_MARK_CURRENCY_ID].quality).toBe('rare');
    expect(ITEMS[HEROIC_MARK_CURRENCY_ID].sellValue).toBe(0);
    // Every tuned final boss must be a real mob record (ids are string-matched
    // at runtime with no compile check).
    for (const tuning of Object.values(HEROIC_DUNGEON_TUNING)) {
      expect(MOBS[tuning.finalBossId], `${tuning.id} finalBossId`).toBeTruthy();
    }
  });

  it('grants Heroic Marks directly at kill time without requiring a corpse loot action', () => {
    const sim = makeSim(9);
    const leader = sim.addPlayer('warrior', 'Lead');
    const member = sim.addPlayer('mage', 'Mate');
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', member);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    const me = sim.entities.get(member) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    teleport(sim, me, morthen.pos.x - 1, morthen.pos.z);
    const fullCapacity = sim.bagCapacity;
    sim.players.get(leader)!.inventory = Array.from({ length: fullCapacity }, () => ({
      itemId: 'worn_sword',
      count: 1,
    }));

    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');

    expect(morthen.dead).toBe(true);
    expect(sim.meta(leader)!.heroicMarks).toBe(1);
    expect(sim.meta(member)!.heroicMarks).toBe(1);
    // Two direct kill-time grants land together: the marks credit the currency
    // balance (no bag slot, even with the bags full) and the Masterwrought
    // phase 04 Wyrmfall Core stack takes the one new slot (awardWyrmfallCores
    // rides the same death-hub call). No ember here: the bare test Sim has no
    // resetDay, so the weekly check stays closed, like every other calendar gate.
    expect(sim.players.get(leader)!.inventory).toHaveLength(fullCapacity + 1);
    expect(sim.countItem(HEROIC_MARK_CURRENCY_ID, leader)).toBe(0);
    expect(sim.countItem('wyrmfall_core', leader)).toBeGreaterThanOrEqual(1);
    const markSlots = ((morthen.loot?.items ?? []) as any[]).filter(
      (s) => s.itemId === HEROIC_MARK_CURRENCY_ID,
    );
    expect(markSlots).toHaveLength(0);

    // The balance and lockout serialize together. No transient corpse state is
    // required for the marks to survive a logout or process restart.
    expect(sim.serializeCharacter(leader)?.heroicMarks).toBe(1);
  });

  it('drops no marks from a normal final boss or heroic trash', () => {
    const normal = makeSim(10);
    const nPid = normal.addPlayer('warrior', 'Norm');
    enterDungeon(normal.ctx, 'hollow_crypt', nPid);
    const nInst = claimedDungeon(normal, 'hollow_crypt', 'normal');
    const nMorthen = mobInInstance(normal, nInst, 'morthen');
    (normal as any).dealDamage(
      normal.entities.get(nPid),
      nMorthen,
      nMorthen.hp + 10,
      false,
      'physical',
      null,
      'hit',
    );
    expect(nMorthen.dead).toBe(true);
    expect(
      ((nMorthen.loot?.items ?? []) as any[]).some((s) => s.itemId === HEROIC_MARK_CURRENCY_ID),
    ).toBe(false);
    // A NORMAL final-boss kill also never grants the daily lockout.
    expect(normal.players.get(nPid)!.raidLockouts.size).toBe(0);

    const heroic = makeSim(11);
    const hPid = heroic.addPlayer('warrior', 'Hero');
    heroic.setDungeonDifficulty('heroic', hPid);
    enterDungeon(heroic.ctx, 'hollow_crypt', hPid);
    const hInst = claimedDungeon(heroic, 'hollow_crypt', 'heroic');
    const trash = (hInst.mobIds as number[])
      .map((id) => heroic.entities.get(id) as AnyEntity)
      .find((e) => e && e.templateId !== 'morthen');
    expect(trash).toBeTruthy();
    (heroic as any).dealDamage(
      heroic.entities.get(hPid),
      trash,
      (trash as AnyEntity).hp + 10,
      false,
      'physical',
      null,
      'hit',
    );
    expect((trash as AnyEntity).dead).toBe(true);
    expect(
      (((trash as AnyEntity).loot?.items ?? []) as any[]).some(
        (s) => s.itemId === HEROIC_MARK_CURRENCY_ID,
      ),
    ).toBe(false);
    // Heroic TRASH kills never grant the daily lockout either (finalBossId gate).
    expect(heroic.players.get(hPid)!.raidLockouts.size).toBe(0);
  });
});

describe('dungeons: heroic boss drops', () => {
  function killFinalBoss(sim: AnySim, dungeonId: string, bossId: string): AnyEntity {
    const pid = sim.addPlayer('warrior', 'Slayer');
    sim.setDungeonDifficulty('heroic', pid);
    enterDungeon(sim.ctx, dungeonId, pid);
    const inst = claimedDungeon(sim, dungeonId, 'heroic');
    const boss = mobInInstance(sim, inst, bossId);
    (sim as any).dealDamage(
      sim.entities.get(pid),
      boss,
      boss.hp + 1000,
      false,
      'physical',
      null,
      'hit',
    );
    return boss;
  }

  it('a heroic final-boss corpse carries one equipment item', () => {
    const dropped = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const sim = makeSim(seed);
      const boss = killFinalBoss(sim, 'hollow_crypt', 'morthen');
      const gear = (boss.loot?.items ?? []).filter(
        (entry) => ITEMS[entry.itemId]?.slot && ITEMS[entry.itemId]?.kind !== 'bag',
      );
      expect(gear, 'seed ' + seed).toHaveLength(1);
      dropped.add(gear[0].itemId);
    }
    expect(dropped.size).toBeGreaterThan(1);
  });

  it('trash killed after the heroic final boss still pays the group that kill locked', () => {
    // The final-boss kill stamps the heroic lockout on everyone in the claim.
    // They earned it HERE (clearedBy), so they are no locked-out helpers in
    // the rest of this run: leftover trash keeps its loot roster and its loot
    // (loot/locked_helper_loot.ts splitLootHelpers earnedLockoutHere).
    let paid = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const sim = makeSim(seed);
      const boss = killFinalBoss(sim, 'hollow_crypt', 'morthen');
      const pid = boss.lootRecipientIds?.[0] as number;
      expect(sim.players.get(pid)?.raidLockouts.has('hollow_crypt:heroic')).toBe(true);
      const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
      expect(inst.clearedBy.has(pid)).toBe(true);
      const trash = inst.mobIds
        .map((id: number) => sim.entities.get(id))
        .find(
          (m: AnyEntity | undefined) =>
            m !== undefined &&
            !m.dead &&
            m.hostile &&
            MOBS[m.templateId]?.boss !== true &&
            MOBS[m.templateId]?.bossCorpseHold !== true,
        ) as AnyEntity;
      expect(trash, `seed ${seed} has living trash`).toBeTruthy();
      (sim as any).dealDamage(
        sim.entities.get(pid),
        trash,
        trash.hp + 1000,
        false,
        'physical',
        null,
        'hit',
      );
      expect(trash.dead).toBe(true);
      expect(trash.lootHelperIds).toBeUndefined();
      expect(trash.lootRecipientIds).toContain(pid);
      if ((trash.loot?.copper ?? 0) > 0 || (trash.loot?.items.length ?? 0) > 0) paid++;
    }
    expect(paid).toBeGreaterThan(0);
  });

  it('normal final bosses and heroic trash never drop the heroic epics', () => {
    const normal = makeSim(3);
    const nPid = normal.addPlayer('warrior', 'Norm');
    enterDungeon(normal.ctx, 'hollow_crypt', nPid);
    const nBoss = mobInInstance(
      normal,
      claimedDungeon(normal, 'hollow_crypt', 'normal'),
      'morthen',
    );
    (normal as any).dealDamage(
      normal.entities.get(nPid),
      nBoss,
      nBoss.hp + 1000,
      false,
      'physical',
      null,
      'hit',
    );
    const heroicIds = new Set(
      Object.values(HEROIC_BOSS_LOOT)
        .flat()
        .filter((e) => !e.preserveSourceTier && e.itemId && ITEMS[e.itemId]?.quality === 'epic')
        .map((e) => e.itemId),
    );
    expect(((nBoss.loot?.items ?? []) as any[]).some((s) => heroicIds.has(s.itemId))).toBe(false);
  });

  it('every heroic FIVE-MAN final boss carries the farming pattern group, appended last', () => {
    // Farming's dungeon channel (masterwrought Phase 11f). The five-man final
    // bosses each gain ONE appended rollGroup carrying the two rung-75 farm
    // patterns; the raid table and the mid-boss table deliberately do not (the
    // raid's farm channel rides its BASE table instead, with the feast pattern
    // and the tier-4 seeds).
    //
    // The membership is DERIVED from FARM_RECIPES rather than listed, so a
    // re-tiered row reds here instead of leaving the group stale.
    const expectedIds = FARM_RECIPES.filter(
      (r) => r.acquisition?.includes('drop') && r.skillReq === 75,
    )
      .map((r) => `pattern_${r.resultItemId}`)
      .sort();
    expect(expectedIds, 'the two rung-75 patterns').toHaveLength(2);

    const FIVE_MAN_FINAL_BOSSES = [
      'morthen',
      'vael_the_mistcaller',
      'ysolei',
      'korzul_the_gravewyrm',
      'wildheart_high_priest',
    ];
    for (const bossId of FIVE_MAN_FINAL_BOSSES) {
      const table = HEROIC_BOSS_LOOT[bossId];
      expect(table, bossId).toBeDefined();
      const farmRows = table.filter((e) => e.rollGroup === FARM_HEROIC_PATTERN_GROUP);
      expect(farmRows.map((e) => e.itemId).sort(), bossId).toEqual(expectedIds);
      for (const row of farmRows) expect(row.chance, `${bossId} ${row.itemId}`).toBe(0.04);
      // THE APPEND POSITION IS THE CONTRACT, and it is the detail that is easy
      // to get wrong here: in every heroic table the ungrouped mount rows sit
      // LAST, and loot_roll.ts walks heroic entries in array order, so a group
      // spliced in above them would move each mount's chance() draw one
      // position later. Appended after them it adds exactly one draw at the
      // very end and every existing heroic draw keeps its position.
      const lowestFarmIndex = Math.min(
        ...table.flatMap((e, i) => (e.rollGroup === FARM_HEROIC_PATTERN_GROUP ? [i] : [])),
      );
      const highestOtherIndex = Math.max(
        ...table.flatMap((e, i) => (e.rollGroup === FARM_HEROIC_PATTERN_GROUP ? [] : [i])),
      );
      expect(lowestFarmIndex, `${bossId}: the farm group must be appended last`).toBeGreaterThan(
        highestOtherIndex,
      );
    }
    // And the two tables that must NOT carry it: the raid boss (its farm
    // channel is on the base table) and the mid-boss (not a final boss).
    for (const bossId of ['nythraxis_scourge_of_thornpeak', 'wildheart_beastmaster']) {
      expect(
        HEROIC_BOSS_LOOT[bossId].some((e) => e.rollGroup === FARM_HEROIC_PATTERN_GROUP),
        `${bossId} must not carry the five-man farm group`,
      ).toBe(false);
    }
  });

  it('a heroic five-man really sheds a farm pattern, and a normal one never can', () => {
    // The drive behind the table pin above: the group is not merely authored,
    // it resolves through the real heroic claim. Seeds are swept until a hit
    // lands because the rate is 0.08 per clear; the sweep is bounded and the
    // arm states what it found, so a group that stopped resolving fails here
    // rather than staying green on a table read alone.
    const patternIds = new Set(
      HEROIC_BOSS_LOOT.morthen
        .filter((e) => e.rollGroup === FARM_HEROIC_PATTERN_GROUP)
        .map((e) => e.itemId),
    );
    expect(patternIds.size).toBe(2);
    let heroicHits = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const sim = makeSim(seed);
      const boss = killFinalBoss(sim, 'hollow_crypt', 'morthen');
      const hits = ((boss.loot?.items ?? []) as any[]).filter((s) => patternIds.has(s.itemId));
      // At most ONE per kill: the group is partitioned, never compounded.
      expect(hits.length, `seed ${seed}`).toBeLessThanOrEqual(1);
      heroicHits += hits.length;
    }
    expect(heroicHits, 'a 0.08 group over 120 heroic clears must land some hits').toBeGreaterThan(
      0,
    );
    // The negative arm: the same boss on NORMAL never sheds one, because the
    // whole heroic block only runs for a heroic claim.
    for (let seed = 1; seed <= 30; seed++) {
      const sim = makeSim(seed);
      const pid = sim.addPlayer('warrior', 'Norm');
      enterDungeon(sim.ctx, 'hollow_crypt', pid);
      const boss = mobInInstance(sim, claimedDungeon(sim, 'hollow_crypt', 'normal'), 'morthen');
      (sim as any).dealDamage(
        sim.entities.get(pid),
        boss,
        boss.hp + 1000,
        false,
        'physical',
        null,
        'hit',
      );
      expect(
        ((boss.loot?.items ?? []) as any[]).some((s) => patternIds.has(s.itemId)),
        `normal seed ${seed}`,
      ).toBe(false);
    }
  }, 60_000);

  it('a heroic Nythraxis kill drops raid-tier heroic set pieces plus one heroic-only weapon', () => {
    // The explicit heroic raid table carries only the heroic-ONLY extras: the
    // three bespoke raid weapons in a single roll group (one drops per kill). The
    // heroic set pieces and legendaries are not listed here: the boss's normal
    // set-piece and legendary drops auto-upgrade to their raid-tier heroic
    // variants in a heroic claim (loot/loot_roll.ts + heroic_variants.ts).
    const heroicTable = HEROIC_BOSS_LOOT.nythraxis_scourge_of_thornpeak;
    // The table now also carries the two blue mount reins as independent
    // sub-1% draws (the mount drop matrix); the weapon contract applies to the
    // roll-grouped entries only.
    // The trinket slot once added the four raid trinkets (content/trinkets.ts) to
    // the same group; they moved to heroic five-man bosses on 2026-10-08
    // (content/nythraxis_loot.ts), so the three weapons fill the group again and
    // a kill still pays exactly one heroic-only exclusive.
    const exclusiveEntries = heroicTable.filter((e) => e.rollGroup !== undefined);
    const mountEntries = heroicTable.filter((e) => e.rollGroup === undefined);
    const exclusiveIds = exclusiveEntries.flatMap((e) => (e.itemId ? [e.itemId] : []));
    const weaponIds = exclusiveIds.filter((id) => ITEMS[id]?.kind === 'weapon');
    const trinketIds = exclusiveIds.filter((id) => ITEMS[id]?.slot === 'trinket');
    const groups = new Set(exclusiveEntries.map((e) => e.rollGroup));
    expect(groups.size).toBe(1);
    expect(new Set(exclusiveIds).size).toBe(3);
    expect(new Set(weaponIds).size).toBe(3);
    expect(trinketIds).toEqual([]);
    expect(exclusiveEntries.reduce((sum, e) => sum + e.chance, 0)).toBeCloseTo(1, 10);
    const groupShare = (ids: string[]) =>
      exclusiveEntries
        .filter((e) => e.itemId && ids.includes(e.itemId))
        .reduce((sum, e) => sum + e.chance, 0);
    expect(groupShare(weaponIds)).toBeCloseTo(1, 10);
    // The heroic raid carries the two RARE mounts and the two UNCOMMON ones. The
    // hover-cycle is deliberately absent: it is epic now, and epic mounts are rift
    // S-clear exclusive, so the raid must not be a back door to one.
    expect(mountEntries.map((e) => e.itemId).sort()).toEqual([
      'reins_grag_bear',
      'reins_shadowjump_toad',
      'reins_stalkglider_snail',
      'reins_stormfeather_griffin',
    ]);
    // Rates follow rarity, derived rather than hand-listed: rare 0.1%, uncommon 0.5%.
    for (const e of mountEntries) {
      const quality = ITEMS[e.itemId!]?.quality;
      expect(quality, `${e.itemId} is a drop-tier mount`).not.toBe('epic');
      expect(e.chance, `${e.itemId} (${quality}) chance`).toBe(quality === 'rare' ? 0.001 : 0.005);
    }

    const droppedExclusives = new Set<string>();
    const droppedVariants = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const sim = makeSim(seed);
      const tank = sim.addPlayer('warrior', 'Tank');
      sim.players.get(tank)!.questsDone.add('q_nythraxis_bound_guardian');
      for (let i = 0; i < 4; i++) {
        const p = sim.addPlayer('mage', `D${i}`);
        sim.partyInvite(p, tank);
        sim.partyAccept(p);
      }
      sim.convertPartyToRaid(tank);
      sim.setDungeonDifficulty('heroic', tank);
      sim.enterDungeon('nythraxis_boss_arena', tank);
      const inst = claimedDungeon(sim, 'nythraxis_boss_arena', 'heroic');
      const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
      (sim as any).dealDamage(
        sim.entities.get(tank),
        boss,
        boss.hp + 1000,
        false,
        'physical',
        null,
        'hit',
      );
      const items = (boss.loot?.items ?? []) as any[];
      // Exactly one heroic-only exclusive per kill (one roll group summing to 1.0).
      const exclusives = items.filter((s) => exclusiveIds.includes(s.itemId));
      expect(exclusives.length, `seed ${seed} exclusives`).toBe(1);
      for (const s of exclusives) droppedExclusives.add(s.itemId);
      // The set-piece / legendary drops are upgraded to their heroic variants.
      for (const s of items)
        if (String(s.itemId).startsWith('heroic_')) droppedVariants.add(s.itemId);
    }
    // Over eight kills a weapon shows up, and the set-piece swap is live.
    expect([...droppedExclusives].some((id) => weaponIds.includes(id))).toBe(true);
    expect(droppedVariants.size).toBeGreaterThan(2);
  });
});

describe('dungeons: heroic daily lockouts', () => {
  function heroicClear(sim: AnySim, pid: number, dungeonId: string, bossId: string): void {
    sim.setDungeonDifficulty('heroic', pid);
    enterDungeon(sim.ctx, dungeonId, pid);
    const inst = claimedDungeon(sim, dungeonId, 'heroic');
    const boss = mobInInstance(sim, inst, bossId);
    (sim as any).dealDamage(
      sim.entities.get(pid),
      boss,
      boss.hp + 1000,
      false,
      'physical',
      null,
      'hit',
    );
    // Leave and free the claim so a re-entry must re-claim (fast-forward the
    // empty-instance reset rather than ticking out 300 real sim-seconds).
    leaveDungeon(sim.ctx, pid);
    teleport(sim, sim.entities.get(pid) as AnyEntity, 0, 0);
    inst.emptyFor = 100000;
    for (let i = 0; i < 40; i++) sim.tick();
  }

  it('a heroic clear locks the heroic claim for the day: a rerun is a loot-less helper run, the normal run stays open', () => {
    const sim = makeSim(5);
    const pid = sim.addPlayer('warrior', 'Raider');
    heroicClear(sim, pid, 'hollow_crypt', 'morthen');
    expect(sim.players.get(pid)!.raidLockouts.has('hollow_crypt:heroic')).toBe(true);
    const marksAfterClear = sim.meta(pid)!.heroicMarks;

    // Heroic re-entry is no longer refused: the locked player claims a fresh
    // heroic run and walks in.
    sim.setDungeonDifficulty('heroic', pid);
    sim.drainEvents();
    expect(enterDungeon(sim.ctx, 'hollow_crypt', pid)).toBe(true);
    const rerun = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    expect(rerun).toBeTruthy();
    const p = sim.entities.get(pid) as AnyEntity;
    expect(p.pos.x).toBeGreaterThan(DUNGEON_X_THRESHOLD);
    expect((sim.drainEvents() as any[]).some((e) => /You are locked to/.test(e.text ?? ''))).toBe(
      false,
    );

    // ...but as a helper: the rerun kill names them on lootHelperIds, rolls no
    // corpse loot for an all-helper roster, and pays no second Heroic Mark.
    const morthen = mobInInstance(sim, rerun, 'morthen');
    (sim as any).dealDamage(p, morthen, morthen.hp + 1000, false, 'physical', null, 'hit');
    expect(morthen.dead).toBe(true);
    expect(morthen.lootHelperIds).toEqual([pid]);
    expect(sim.meta(pid)!.heroicMarks).toBe(marksAfterClear);

    // Leave and free the rerun claim (fast-forwarded, as heroicClear does).
    leaveDungeon(sim.ctx, pid);
    teleport(sim, p, 0, 0);
    rerun.emptyFor = 100000;
    for (let i = 0; i < 40; i++) sim.tick();

    // The same day, the NORMAL run is still available (independent lockout key).
    sim.setDungeonDifficulty('normal', pid);
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    expect(claimedDungeon(sim, 'hollow_crypt', 'normal')).toBeTruthy();
  });

  it('rewards again after the heroic lockout reset even when the UTC day is unchanged', () => {
    let now = 1_000_000;
    const sim = new Sim({
      seed: 5,
      playerClass: 'warrior',
      noPlayer: true,
      lockoutNowMs: () => now,
      raidResetMs: () => now + 24 * 3600 * 1000,
      world: DUNGEON_TEST_WORLD,
    }) as AnySim;
    sim.utcDay = '2026-07-12';
    const pid = sim.addPlayer('warrior', 'Raider');
    heroicClear(sim, pid, 'hollow_crypt', 'morthen');

    const meta = sim.players.get(pid)!;
    expect(meta.raidLockouts.has('hollow_crypt:heroic')).toBe(true);
    expect(meta.raidLockouts.has('hollow_crypt')).toBe(false); // never the normal key
    expect(sim.meta(pid)!.heroicMarks).toBe(1);

    // Past the realm reset boundary the claim and reward are available again,
    // even though host UTC midnight has not changed.
    now = (meta.raidLockouts.get('hollow_crypt:heroic') ?? now) + 1;
    heroicClear(sim, pid, 'hollow_crypt', 'morthen');
    expect(sim.utcDay).toBe('2026-07-12');
    expect(sim.meta(pid)!.heroicMarks).toBe(2);
  });

  it('the kill locks EVERY current party member, wherever they stand', () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const camper = sim.addPlayer('mage', 'Camper');
    sim.partyInvite(camper, leader);
    sim.partyAccept(camper);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    // The camper never walks through the door: they idle back at the world
    // spawn, far outside the instance and the party-xp corpse range.
    teleport(sim, sim.entities.get(camper) as AnyEntity, 0, 0);

    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');
    expect(morthen.dead).toBe(true);

    // Both party members are locked to the heroic claim for the day (and only
    // the :heroic key: the plain normal key must stay untouched)...
    for (const pid of [leader, camper]) {
      expect(sim.players.get(pid)!.raidLockouts.has('hollow_crypt:heroic'), `pid ${pid}`).toBe(
        true,
      );
      expect(sim.players.get(pid)!.raidLockouts.has('hollow_crypt'), `plain key pid ${pid}`).toBe(
        false,
      );
    }
    // ...while marks stay participation-gated: only the nearby leader is paid.
    // The camper never walked through the door this run, so the mail arm skips
    // them too: roster membership alone earns the lockout, never mailed income.
    expect(sim.meta(leader)!.heroicMarks).toBe(1);
    expect(sim.meta(camper)!.heroicMarks).toBe(0);
    expect(mailedMarksTo(sim, camper)).toBe(0);
    expect(
      ((morthen.loot?.items ?? []) as any[]).some((s) => s.itemId === HEROIC_MARK_CURRENCY_ID),
    ).toBe(false);
  });

  it('mails a healer waiting back at camp who entered this run, and never twice', () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const healer = sim.addPlayer('priest', 'Heals');
    sim.partyInvite(healer, leader);
    sim.partyAccept(healer);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', healer);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    // The healer ran the dungeon, then stepped out to wait at camp: still a
    // group member, far from the corpse at kill time.
    leaveDungeon(sim.ctx, healer);
    teleport(sim, sim.entities.get(healer) as AnyEntity, 0, 0);

    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');
    expect(morthen.dead).toBe(true);

    // Locked and paid by mail: they entered this run, so distance costs them
    // only the delivery route, never the reward.
    expect(sim.players.get(healer)!.raidLockouts.has('hollow_crypt:heroic')).toBe(true);
    expect(sim.meta(healer)!.heroicMarks).toBe(0);
    expect(mailedMarksTo(sim, healer)).toBe(1);

    // A repeat settlement on the same claim (the alreadyLocked guard) must not
    // pay anyone again, bags or mail.
    awardHeroicMarks(sim.ctx, morthen, [sim.players.get(leader)!]);
    expect(sim.meta(leader)!.heroicMarks).toBe(1);
    expect(mailedMarksTo(sim, healer)).toBe(1);
  });

  it("uses a released participant's corpse position for loot and Heroic Mark eligibility", () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const member = sim.addPlayer('mage', 'Fallen');
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', member);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    const me = sim.entities.get(member) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    teleport(sim, me, morthen.pos.x - 1, morthen.pos.z);

    me.dead = true;
    me.hp = 0;
    sim.releaseSpirit(member);
    expect(me.ghost).toBe(true);
    expect(sim.instanceSlotAt(me.pos)).toBeNull();
    expect(me.corpseInstanceId).toBe(inst.exitId);

    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');

    expect(new Set(morthen.lootRecipientIds)).toEqual(new Set([leader, member]));
    expect(sim.meta(member)!.heroicMarks).toBe(1);
  });

  it('a member who left the party mid-run but stayed inside is still locked by the kill', () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const buddy = sim.addPlayer('priest', 'Buddy');
    const quitter = sim.addPlayer('mage', 'Quit');
    sim.partyInvite(buddy, leader);
    sim.partyAccept(buddy);
    sim.partyInvite(quitter, leader);
    sim.partyAccept(quitter);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', buddy);
    enterDungeon(sim.ctx, 'hollow_crypt', quitter);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    teleport(sim, sim.entities.get(buddy) as AnyEntity, morthen.pos.x - 1, morthen.pos.z);
    teleport(sim, sim.entities.get(quitter) as AnyEntity, morthen.pos.x, morthen.pos.z + 2);
    sim.partyLeave(quitter); // no longer in the group, still standing in the boss room

    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');
    expect(morthen.dead).toBe(true);

    for (const pid of [leader, buddy, quitter]) {
      expect(sim.players.get(pid)!.raidLockouts.has('hollow_crypt:heroic'), `pid ${pid}`).toBe(
        true,
      );
      expect(sim.players.get(pid)!.raidLockouts.has('hollow_crypt'), `plain key pid ${pid}`).toBe(
        false,
      );
    }
    // The quitter ran the dungeon (they entered this run and stood in the boss
    // room) but left the credit party, so their marks ride the Ravenpost.
    expect(sim.meta(quitter)!.heroicMarks).toBe(0);
    expect(mailedMarksTo(sim, quitter)).toBe(1);
  });

  it("locks a released member who leaves the party using their corpse's instance position", () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const buddy = sim.addPlayer('priest', 'Buddy');
    const quitter = sim.addPlayer('mage', 'Quit');
    sim.partyInvite(buddy, leader);
    sim.partyAccept(buddy);
    sim.partyInvite(quitter, leader);
    sim.partyAccept(quitter);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', buddy);
    enterDungeon(sim.ctx, 'hollow_crypt', quitter);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    const qe = sim.entities.get(quitter) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    teleport(sim, sim.entities.get(buddy) as AnyEntity, morthen.pos.x - 1, morthen.pos.z);
    teleport(sim, qe, morthen.pos.x, morthen.pos.z + 2);

    qe.dead = true;
    qe.hp = 0;
    sim.releaseSpirit(quitter);
    expect(qe.ghost).toBe(true);
    expect(sim.instanceSlotAt(qe.pos)).toBeNull();
    expect(sim.instanceSlotAt(qe.corpsePos!)).toBe(inst.slot);
    sim.partyLeave(quitter);

    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');

    expect(sim.players.get(quitter)!.raidLockouts.has('hollow_crypt:heroic')).toBe(true);
    // Locked away from the corpse but a real participant (they entered and died
    // in there), so the marks arrive end to end as the reward letter's exact
    // attachment rather than dropping into distant bags.
    expect(sim.meta(quitter)!.heroicMarks).toBe(0);
    const letter = ((sim.postOffice as any).mail as any[]).find(
      (m) =>
        m.recipientName === sim.players.get(quitter)!.name &&
        m.letterId === HEROIC_MARK_LETTER.letterId,
    );
    expect(letter).toBeDefined();
    expect(letter.items).toEqual([
      {
        itemId: HEROIC_MARK_CURRENCY_ID,
        count: HEROIC_DUNGEON_TUNING.hollow_crypt.marksPerParticipant,
      },
    ]);
    expect(mailedMarksTo(sim, quitter)).toBe(1);
  });

  it('ignores a released corpse bound to an older instance claim', () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const buddy = sim.addPlayer('priest', 'Buddy');
    const stale = sim.addPlayer('mage', 'Stale');
    sim.partyInvite(buddy, leader);
    sim.partyAccept(buddy);
    sim.partyInvite(stale, leader);
    sim.partyAccept(stale);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', buddy);
    enterDungeon(sim.ctx, 'hollow_crypt', stale);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    const se = sim.entities.get(stale) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    teleport(sim, sim.entities.get(buddy) as AnyEntity, morthen.pos.x - 1, morthen.pos.z);
    teleport(sim, se, morthen.pos.x, morthen.pos.z + 2);

    se.dead = true;
    se.hp = 0;
    sim.releaseSpirit(stale);
    expect(se.corpseInstanceId).toBe(inst.exitId);
    // A freed and reused slot gets a different exit entity. Model that new
    // claim identity while leaving the old corpse at identical coordinates.
    se.corpseInstanceId = (inst.exitId ?? 0) + 1;
    sim.partyLeave(stale);

    expect(instanceLockoutMetas(sim.ctx, inst).map((meta) => meta.entityId)).not.toContain(stale);
    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');
    expect(sim.players.get(stale)!.raidLockouts.has('hollow_crypt:heroic')).toBe(false);
    expect(sim.meta(stale)!.heroicMarks).toBe(0);
    expect(mailedMarksTo(sim, stale)).toBe(0);
  });

  it('an uncredited final-boss death still locks the owning party (no marks, no credit)', () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const member = sim.addPlayer('mage', 'Mate');
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', member);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    expect(morthen.tappedById ?? null).toBeNull(); // nobody ever hit him

    // A source-less killing blow: no tap, no player credit resolves, so the
    // whole credited block in handleDeath (xp, loot, marks) is skipped.
    (sim as any).dealDamage(null, morthen, morthen.hp + 10, false, 'physical', null, 'hit');
    expect(morthen.dead).toBe(true);

    // No credit means no marks were created: nobody is paid to bags and the
    // Ravenpost carries nothing, for anyone.
    expect(
      ((morthen.loot?.items ?? []) as any[]).some((s) => s.itemId === HEROIC_MARK_CURRENCY_ID),
    ).toBe(false);
    for (const pid of [leader, member]) {
      expect(sim.meta(pid)!.heroicMarks, `bags pid ${pid}`).toBe(0);
      expect(mailedMarksTo(sim, pid), `mail pid ${pid}`).toBe(0);
    }
    // ...but the kill-site lockout is credit-free and still locks the party.
    expect(sim.players.get(leader)!.raidLockouts.has('hollow_crypt:heroic')).toBe(true);
    expect(sim.players.get(member)!.raidLockouts.has('hollow_crypt:heroic')).toBe(true);
  });

  it('a locked party may follow an unlocked recruit into a fresh heroic claim, as loot-less helpers', () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const member = sim.addPlayer('mage', 'Mate');
    sim.partyInvite(member, leader);
    sim.partyAccept(member);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', member);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    const me = sim.entities.get(member) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    teleport(sim, me, morthen.pos.x - 1, morthen.pos.z);
    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');

    // Everyone leaves; the empty claim frees (fast-forwarded).
    leaveDungeon(sim.ctx, leader);
    leaveDungeon(sim.ctx, member);
    teleport(sim, le, 0, 0);
    teleport(sim, me, 0, 0);
    inst.emptyFor = 100000;
    for (let i = 0; i < 40; i++) sim.tick();
    expect(inst.partyKey).toBeNull();

    // A fresh recruit (never locked) joins the party and claims a NEW heroic
    // instance with a living boss.
    const recruit = sim.addPlayer('priest', 'Fresh');
    sim.partyInvite(recruit, leader);
    sim.partyAccept(recruit);
    enterDungeon(sim.ctx, 'hollow_crypt', recruit);
    const fresh = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    expect(fresh).toBeTruthy();
    expect(mobInInstance(sim, fresh, 'morthen').dead).toBe(false);

    // The locked leader walks in while that boss is alive...
    sim.drainEvents();
    expect(enterDungeon(sim.ctx, 'hollow_crypt', leader)).toBe(true);
    expect(le.pos.x).toBeGreaterThan(DUNGEON_X_THRESHOLD);
    expect((sim.drainEvents() as any[]).some((e) => /You are locked to/.test(e.text ?? ''))).toBe(
      false,
    );

    // ...but only the unlocked recruit can loot the kill: the locked leader
    // helps for nothing, so the recruit cannot ferry the party into a second
    // day of epics.
    const freshBoss = mobInInstance(sim, fresh, 'morthen');
    const re = sim.entities.get(recruit) as AnyEntity;
    teleport(sim, re, freshBoss.pos.x + 1, freshBoss.pos.z);
    teleport(sim, le, freshBoss.pos.x - 1, freshBoss.pos.z);
    (sim as any).dealDamage(re, freshBoss, freshBoss.hp + 10, false, 'physical', null, 'hit');
    expect(freshBoss.dead).toBe(true);
    expect(freshBoss.lootHelperIds).toEqual([leader]);
    expect(freshBoss.lootRecipientIds).toEqual([recruit]);
  });

  it('a tap-runner who left the party and the instance is still locked by the kill', () => {
    const sim = makeSim(5);
    const leader = sim.addPlayer('warrior', 'Lead');
    const runner = sim.addPlayer('mage', 'Runner');
    const buddy = sim.addPlayer('priest', 'Buddy');
    sim.partyInvite(runner, leader);
    sim.partyAccept(runner);
    sim.partyInvite(buddy, leader);
    sim.partyAccept(buddy);
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', runner);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    const re = sim.entities.get(runner) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    teleport(sim, re, morthen.pos.x - 1, morthen.pos.z);

    // The runner first-taps the boss, then leaves the party AND the dungeon.
    // The tap persists, so the death-time credit (loot rights + the mark slot)
    // still lands on the runner, wherever they now stand.
    (sim as any).dealDamage(re, morthen, 10, false, 'physical', null, 'hit');
    expect(morthen.tappedById).toBe(runner);
    sim.partyLeave(runner);
    teleport(sim, re, 0, 0);
    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');
    expect(morthen.dead).toBe(true);
    expect(sim.meta(runner)!.heroicMarks).toBe(1);
    expect(
      ((morthen.loot?.items ?? []) as any[]).some((s) => s.itemId === HEROIC_MARK_CURRENCY_ID),
    ).toBe(false);

    // The rewarded runner carries the daily lockout like everyone else: a
    // rewarded-but-unlocked runner could otherwise loot a fresh solo heroic as
    // a full player and double the day's epics.
    expect(sim.players.get(runner)!.raidLockouts.has('hollow_crypt:heroic')).toBe(true);
    expect(sim.players.get(leader)!.raidLockouts.has('hollow_crypt:heroic')).toBe(true);

    // Rejoining the party lets the runner back into the CLEARED claim, even
    // though the mark was already delivered.
    sim.partyInvite(runner, leader);
    sim.partyAccept(runner);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'hollow_crypt', runner);
    expect(re.pos.x).toBeGreaterThan(DUNGEON_X_THRESHOLD);
  });

  it('a locked player may enter a clear they took no part in, but its boss corpse stays barred to them', () => {
    const sim = makeSim(5);
    // A clears heroic solo and is locked; the claim frees.
    const a = sim.addPlayer('warrior', 'LockedA');
    sim.setDungeonDifficulty('heroic', a);
    enterDungeon(sim.ctx, 'hollow_crypt', a);
    const first = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const boss1 = mobInInstance(sim, first, 'morthen');
    const ae = sim.entities.get(a) as AnyEntity;
    teleport(sim, ae, boss1.pos.x + 1, boss1.pos.z);
    (sim as any).dealDamage(ae, boss1, boss1.hp + 10, false, 'physical', null, 'hit');
    leaveDungeon(sim.ctx, a);
    teleport(sim, ae, 0, 0);
    first.emptyFor = 100000;
    for (let i = 0; i < 40; i++) sim.tick();
    expect(first.partyKey).toBeNull();

    // An unlocked recruit parties up with A, claims a fresh heroic, and kills
    // its boss alone while A waits outside.
    const c = sim.addPlayer('priest', 'Fresh');
    sim.partyInvite(a, c);
    sim.partyAccept(a);
    sim.setDungeonDifficulty('heroic', c);
    enterDungeon(sim.ctx, 'hollow_crypt', c);
    const fresh = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const boss2 = mobInInstance(sim, fresh, 'morthen');
    const ce = sim.entities.get(c) as AnyEntity;
    teleport(sim, ce, boss2.pos.x + 1, boss2.pos.z);
    (sim as any).dealDamage(ce, boss2, boss2.hp + 10, false, 'physical', null, 'hit');
    expect(boss2.dead).toBe(true);

    // A walks in: no lockout bars the door any more.
    sim.drainEvents();
    expect(enterDungeon(sim.ctx, 'hollow_crypt', a)).toBe(true);
    expect(ae.pos.x).toBeGreaterThan(DUNGEON_X_THRESHOLD);
    expect((sim.drainEvents() as any[]).some((e) => /You are locked to/.test(e.text ?? ''))).toBe(
      false,
    );
    // This clear was never A's, and A already holds the heroic lockout without
    // being on the corpse's kill-time roster, so the corpse gate keeps A off
    // the epics of a second run that day. The recruit keeps full rights.
    expect(boss2.lootRecipientIds).toEqual([c]);
    const nowMs = sim.ctx.lockoutNowMs();
    expect(
      isCorpseLootBarred(boss2, a, sim.players.get(a)!.raidLockouts, sim.instances, nowMs),
    ).toBe(true);
    expect(
      isCorpseLootBarred(boss2, c, sim.players.get(c)!.raidLockouts, sim.instances, nowMs),
    ).toBe(false);
    // The recruit, whose clear it is, can still walk back in.
    leaveDungeon(sim.ctx, c);
    enterDungeon(sim.ctx, 'hollow_crypt', c);
    expect(ce.pos.x).toBeGreaterThan(DUNGEON_X_THRESHOLD);
  });

  it('a locked player still walks back into the cleared live claim (corpse-run / loot)', () => {
    const sim = makeSim(5);
    const pid = sim.addPlayer('warrior', 'Raider');
    sim.setDungeonDifficulty('heroic', pid);
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const p = sim.entities.get(pid) as AnyEntity;
    teleport(sim, p, morthen.pos.x + 1, morthen.pos.z);
    (sim as any).dealDamage(p, morthen, morthen.hp + 10, false, 'physical', null, 'hit');
    expect(sim.players.get(pid)!.raidLockouts.has('hollow_crypt:heroic')).toBe(true);

    // Step out and walk back in (loot retrieval / corpse-run): the claim is
    // still live, and the lockout this very kill stamped never bars its
    // kill-time looters from the corpse.
    leaveDungeon(sim.ctx, pid);
    expect(p.pos.x).toBeLessThan(DUNGEON_X_THRESHOLD);
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    expect(p.pos.x).toBeGreaterThan(DUNGEON_X_THRESHOLD);
    expect(inst.partyKey).not.toBeNull();
    expect(
      isCorpseLootBarred(
        morthen,
        pid,
        sim.players.get(pid)!.raidLockouts,
        sim.instances,
        sim.ctx.lockoutNowMs(),
      ),
    ).toBe(false);
  });
});

describe('dungeons: heroic Nythraxis raid arena', () => {
  // Compact attuned-raid harness (the full version lives in
  // tests/nythraxis_encounter.test.ts): five raiders, all attuned, leader
  // selects the difficulty, tank claims the arena and everyone walks in (the
  // per-run entry record is what the heroic mail arm pays against).
  function raidSetup(difficulty: 'normal' | 'heroic') {
    const sim = makeSim(77);
    const tank = sim.addPlayer('warrior', 'Tank');
    sim.players.get(tank)!.questsDone.add('q_nythraxis_bound_guardian');
    const raiders: number[] = [tank];
    for (let i = 0; i < 4; i++) {
      const pid = sim.addPlayer('mage', `Dps${i}`);
      sim.players.get(pid)!.questsDone.add('q_nythraxis_bound_guardian');
      sim.partyInvite(pid, tank);
      sim.partyAccept(pid);
      raiders.push(pid);
    }
    sim.convertPartyToRaid(tank);
    if (difficulty === 'heroic') sim.setDungeonDifficulty('heroic', tank);
    for (const pid of raiders) {
      sim.enterDungeon('nythraxis_crypt', pid);
      sim.enterDungeon('nythraxis_boss_arena', pid);
    }
    const inst = claimedDungeon(sim, 'nythraxis_boss_arena', difficulty);
    return { sim, tank, raiders, inst };
  }

  it('a heroic raid claim spawns the transformed boss and scaled add waves', () => {
    const { sim, inst } = raidSetup('heroic');
    expect(inst).toBeTruthy();
    expect(inst.difficulty).toBe('heroic');

    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    const pins = expectedHeroicStats(MOBS[NYTHRAXIS_BOSS_ID], 'nythraxis_boss_arena');
    expect(boss.level).toBe(22);
    expect(boss.maxHp).toBe(pins.maxHp);
    expect(boss.weapon.min).toBe(pins.weaponMin);
    expect(boss.weapon.max).toBe(pins.weaponMax);
    expect(boss.mechanicDamageMult).toBe(1.488);

    // The encounter's scripted add waves inherit the instance difficulty.
    spawnNythraxisAdds(sim.ctx, boss);
    const adds = (boss.summonedIds as number[])
      .map((id) => sim.entities.get(id) as AnyEntity)
      .filter(Boolean);
    expect(adds.length).toBeGreaterThan(0);
    const addPins = expectedHeroicStats(MOBS[NYTHRAXIS_ADD_ID], 'nythraxis_boss_arena');
    for (const add of adds) {
      expect(add.templateId).toBe(NYTHRAXIS_ADD_ID);
      expect(add.level).toBe(22);
      expect(add.maxHp).toBe(addPins.maxHp);
      // Encounter add waves ride the per-mob override (7.5x holds the Royal
      // Guard at the heroic 500 floor), not the boss's dungeon-wide 8.75x.
      expect(add.mechanicDamageMult).toBe(
        HEROIC_DUNGEON_TUNING.nythraxis_boss_arena.damageMultiplierByMob?.[NYTHRAXIS_ADD_ID],
      );
    }
  });

  it('a normal raid claim carries the normal retune; a heroic kill pays marks to every raider', () => {
    const normal = raidSetup('normal');
    const nBoss = mobInInstance(normal.sim, normal.inst, NYTHRAXIS_BOSS_ID);
    // The boss keeps the 120k health pool and its new melee factor;
    // skeletons retain their separate 5x tuning.
    expect(nBoss.maxHp).toBe(120000);
    expect(nBoss.mechanicDamageMult).toBe(1.132);
    spawnNythraxisAdds(normal.sim.ctx, nBoss);
    const nAdd = normal.sim.entities.get((nBoss.summonedIds as number[])[0]) as AnyEntity;
    expect(nAdd.mechanicDamageMult).toBe(5);

    const { sim, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    raiders.forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + (i - 2), boss.pos.z - 4);
    });

    (sim as any).dealDamage(
      sim.entities.get(raiders[0]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );

    expect(boss.dead).toBe(true);
    for (const pid of raiders) expect(sim.meta(pid)!.heroicMarks).toBe(3);
    expect(
      ((boss.loot?.items ?? []) as any[]).some((s) => s.itemId === HEROIC_MARK_CURRENCY_ID),
    ).toBe(false);
  });

  it('pays marks to a raider locked from far back, so lockout never outruns reward', () => {
    const { sim, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    // The melee stack takes the kill at the boss; the back-line healer holds
    // well past PARTY_XP_RANGE, but is still a raid member inside the instance.
    raiders.slice(0, 4).forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + (i - 2), boss.pos.z - 4);
    });
    const healer = raiders[4];
    teleport(sim, sim.entities.get(healer) as AnyEntity, boss.pos.x, boss.pos.z + 140);
    expect(dist2d(sim.entities.get(healer)!.pos, boss.pos)).toBeGreaterThan(PARTY_XP_RANGE);

    (sim as any).dealDamage(
      sim.entities.get(raiders[0]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    expect(boss.dead).toBe(true);

    // The whole raid takes the daily lockout, the far healer included...
    expect(sim.players.get(healer)!.raidLockouts.has('nythraxis_boss_arena:heroic')).toBe(true);
    // ...so the marks must reach them too. Inside a claimed instance the whole
    // claim footprint is in the death-time participation snapshot, so the
    // back-line healer gets the direct heroic-mark pay instead of the fallback
    // Ravenpost arm reserved for lockout recipients outside that snapshot.
    expect(boss.lootRecipientIds).toContain(healer);
    expect(sim.meta(healer)!.heroicMarks).toBe(3);
    const healerName = sim.players.get(healer)!.name;
    const mailedMarks = ((sim.postOffice as any).mail as any[])
      .filter((m) => m.recipientName === healerName)
      .flatMap((m) => m.items as { itemId: string; count: number }[])
      .filter((s) => s.itemId === HEROIC_MARK_CURRENCY_ID)
      .reduce((n, s) => n + s.count, 0);
    expect(mailedMarks).toBe(0);
  });

  it('lets a locked ghost return to its defeated heroic raid instance for loot', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    raiders.forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + (i - 2), boss.pos.z - 4);
    });

    const tankEntity = sim.entities.get(tank) as AnyEntity;
    (sim as any).handleDeath(tankEntity, boss);
    expect(tankEntity.dead).toBe(true);
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    expect(boss.dead).toBe(true);
    expect(sim.players.get(tank)!.raidLockouts.has('nythraxis_boss_arena:heroic')).toBe(true);

    sim.releaseSpirit(tank);
    expect(tankEntity.ghost).toBe(true);
    expect(sim.instanceSlotAt(tankEntity.pos)).toBeNull();
    sim.drainEvents();

    enterDungeon(sim.ctx, 'nythraxis_crypt', tank);

    expect(tankEntity.dead).toBe(true);
    expect(tankEntity.ghost).toBe(true);
    expect(sim.instanceInfoAt(tankEntity.pos)?.dungeonId).toBe('nythraxis_crypt');

    enterDungeon(sim.ctx, 'nythraxis_boss_arena', tank);

    expect(tankEntity.dead).toBe(false);
    expect(tankEntity.ghost).toBe(false);
    expect(sim.instanceInfoAt(tankEntity.pos)).toEqual({
      slot: inst.slot,
      dungeonId: 'nythraxis_boss_arena',
    });
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' && event.text === 'You are locked to Heroic Nythraxis Raid Arena.',
      ),
    ).toBe(false);
  });

  it('a ghost whose corpse is bound to an older Nythraxis claim walks in but is not resurrected', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    raiders.forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + (i - 2), boss.pos.z - 4);
    });

    const tankEntity = sim.entities.get(tank) as AnyEntity;
    (sim as any).handleDeath(tankEntity, boss);
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    sim.releaseSpirit(tank);
    expect(tankEntity.corpseInstanceId).toBe(inst.exitId);
    // A reclaimed slot creates a new exit entity while retaining the same
    // coordinates. Model that new claim identity around the old corpse.
    tankEntity.corpseInstanceId = (inst.exitId ?? 0) + 1;
    // A reclaimed slot is a different run, so its cleared-run ledgers start
    // empty: the tank holds no return key on it.
    inst.clearedBy.delete(tank);
    inst.raidReturnKeys.delete(`entity:${tank}`);
    sim.drainEvents();

    enterDungeon(sim.ctx, 'nythraxis_boss_arena', tank);

    // No lockout bars the door, so the locked spirit enters its raid's live
    // claim; its body lies in a different claim, so the re-entry is no free
    // resurrection.
    expect(tankEntity.dead).toBe(true);
    expect(tankEntity.ghost).toBe(true);
    expect(sim.instanceInfoAt(tankEntity.pos)).toEqual({
      slot: inst.slot,
      dungeonId: 'nythraxis_boss_arena',
    });
    expect(
      (sim.drainEvents() as any[]).some((event) => /You are locked to/.test(event.text ?? '')),
    ).toBe(false);
  });

  it('recognizes an eligible corpse in the wide Nythraxis side wing', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    const origin = instanceOriginOf(inst);
    const wingX = origin.x + 200;
    const wingZ = origin.z + 50;
    teleport(sim, boss, wingX, wingZ);
    raiders.forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, wingX + i - 2, wingZ - 4);
    });

    const tankEntity = sim.entities.get(tank) as AnyEntity;
    (sim as any).handleDeath(tankEntity, boss);
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    expect(boss.lootRecipientIds).toContain(tank);

    sim.releaseSpirit(tank);
    const corpsePos = tankEntity.corpsePos;
    if (!corpsePos) throw new Error('release did not preserve the side-wing corpse position');
    expect(Math.abs(corpsePos.x - origin.x)).toBeGreaterThan(120);
    enterDungeon(sim.ctx, 'nythraxis_crypt', tank);

    expect(tankEntity.dead).toBe(true);
    expect(tankEntity.ghost).toBe(true);

    enterDungeon(sim.ctx, 'nythraxis_boss_arena', tank);

    expect(tankEntity.dead).toBe(false);
    expect(tankEntity.ghost).toBe(false);
    expect(sim.instanceInfoAt(tankEntity.pos)).toEqual({
      slot: inst.slot,
      dungeonId: 'nythraxis_boss_arena',
    });
  });

  it('admits a living locked raider back into the defeated heroic claim they cleared', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    raiders.forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + (i - 2), boss.pos.z - 4);
    });
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    expect(inst.raidReturnKeys.has(`entity:${tank}`)).toBe(true);

    const tankEntity = sim.entities.get(tank) as AnyEntity;
    teleport(sim, tankEntity, 0, 0);
    sim.drainEvents();
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', tank);

    expect(sim.instanceInfoAt(tankEntity.pos)).toEqual({
      slot: inst.slot,
      dungeonId: 'nythraxis_boss_arena',
    });
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' && event.text === 'You are locked to Heroic Nythraxis Raid Arena.',
      ),
    ).toBe(false);
  });

  it('admits a raider locked by an EARLIER run into the defeated heroic claim, barred from its corpse', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    raiders.forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + (i - 2), boss.pos.z - 4);
    });
    // A late recruit already locked by another run joins before the kill. Even
    // counted as an entrant of this run, the kill re-stamps their lock but
    // records no cleared run for them: the lock predates it.
    const recruit = sim.addPlayer('mage', 'Recruit');
    sim.players.get(recruit)!.questsDone.add('q_nythraxis_bound_guardian');
    sim.players
      .get(recruit)!
      .raidLockouts.set('nythraxis_boss_arena:heroic', Number.MAX_SAFE_INTEGER);
    sim.partyInvite(recruit, tank);
    sim.partyAccept(recruit);
    inst.enteredBy.add(recruit);
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    expect(inst.raidReturnKeys.has(`entity:${recruit}`)).toBe(false);
    sim.drainEvents();

    enterDungeon(sim.ctx, 'nythraxis_boss_arena', recruit);

    // No lockout bars the door: the recruit walks into the cleared claim...
    expect(sim.instanceInfoAt((sim.entities.get(recruit) as AnyEntity).pos)).toEqual({
      slot: inst.slot,
      dungeonId: 'nythraxis_boss_arena',
    });
    expect(
      (sim.drainEvents() as any[]).some((event) => /You are locked to/.test(event.text ?? '')),
    ).toBe(false);
    // ...but holds the claim's lockout without being on the kill-time loot
    // roster, so the corpse gate keeps them off the boss's loot.
    expect(boss.lootRecipientIds).not.toContain(recruit);
    expect(
      isCorpseLootBarred(
        boss,
        recruit,
        sim.players.get(recruit)!.raidLockouts,
        sim.instances,
        sim.ctx.lockoutNowMs(),
      ),
    ).toBe(true);
  });

  it('keeps a same-claim locked ghost released through the crypt and resurrects at the arena', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    raiders.slice(1).forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + i, boss.pos.z - 4);
    });

    const tankEntity = sim.entities.get(tank) as AnyEntity;
    teleport(sim, tankEntity, boss.pos.x + 100, boss.pos.z);
    (sim as any).handleDeath(tankEntity, boss);
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    expect(sim.players.get(tank)!.raidLockouts.has('nythraxis_boss_arena:heroic')).toBe(true);
    // The dead tank's corpse is inside the same claimed instance; #4143 widened
    // kill participation to the whole claim footprint so the lockout and loot
    // rights travel together even beyond the overworld party range.
    expect(boss.lootRecipientIds).toContain(tank);

    sim.releaseSpirit(tank);
    enterDungeon(sim.ctx, 'nythraxis_crypt', tank);

    expect(tankEntity.dead).toBe(true);
    expect(tankEntity.ghost).toBe(true);
    expect(sim.instanceInfoAt(tankEntity.pos)?.dungeonId).toBe('nythraxis_crypt');
    sim.drainEvents();

    enterDungeon(sim.ctx, 'nythraxis_boss_arena', tank);

    expect(tankEntity.dead).toBe(false);
    expect(tankEntity.ghost).toBe(false);
    expect(sim.instanceInfoAt(tankEntity.pos)?.dungeonId).toBe('nythraxis_boss_arena');
  });

  it('a locked ghost whose defeated heroic claim was freed enters a fresh claim without resurrecting', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    raiders.forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + (i - 2), boss.pos.z - 4);
    });

    const tankEntity = sim.entities.get(tank) as AnyEntity;
    (sim as any).handleDeath(tankEntity, boss);
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    sim.releaseSpirit(tank);
    raiders.slice(1).forEach((pid) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, 0, 0);
    });
    inst.emptyFor = 100000;
    updateInstances(sim.ctx);
    expect(inst.partyKey).toBeNull();
    const corpseClaimId = tankEntity.corpseInstanceId;
    sim.drainEvents();

    enterDungeon(sim.ctx, 'nythraxis_boss_arena', tank);

    // No lockout bars the door, so the spirit walks into a freshly claimed
    // arena (as a helper); its body belonged to the freed claim, so the
    // fresh one is no free resurrection.
    expect(tankEntity.dead).toBe(true);
    expect(tankEntity.ghost).toBe(true);
    expect(sim.instanceSlotAt(tankEntity.pos)).not.toBeNull();
    expect(sim.ctx.instanceClaimIdAt(tankEntity.pos)).not.toBe(corpseClaimId);
    expect(
      (sim.drainEvents() as any[]).some((event) => /You are locked to/.test(event.text ?? '')),
    ).toBe(false);
  });

  it('lets a returning ghost leave the crypt if its defeated claim is freed', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    raiders.forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + (i - 2), boss.pos.z - 4);
    });

    const tankEntity = sim.entities.get(tank) as AnyEntity;
    (sim as any).handleDeath(tankEntity, boss);
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    sim.releaseSpirit(tank);
    enterDungeon(sim.ctx, 'nythraxis_crypt', tank);
    expect(tankEntity.ghost).toBe(true);
    expect(sim.instanceInfoAt(tankEntity.pos)?.dungeonId).toBe('nythraxis_crypt');

    raiders.slice(1).forEach((pid) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, 0, 0);
    });
    inst.emptyFor = 100000;
    updateInstances(sim.ctx);
    expect(inst.partyKey).toBeNull();

    leaveDungeon(sim.ctx, tank);

    expect(tankEntity.dead).toBe(true);
    expect(tankEntity.ghost).toBe(true);
    expect(sim.instanceInfoAt(tankEntity.pos)).toBeNull();
  });

  it('lets a locked ghost corpse-run back into an undefeated heroic claim, as a loot-less helper', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    const tankEntity = sim.entities.get(tank) as AnyEntity;
    sim.players.get(tank)!.raidLockouts.set('nythraxis_boss_arena:heroic', Number.MAX_SAFE_INTEGER);
    tankEntity.dead = true;
    tankEntity.hp = 0;
    sim.releaseSpirit(tank);
    sim.drainEvents();

    enterDungeon(sim.ctx, 'nythraxis_boss_arena', tank);

    // No lockout bars the door: the spirit returns to the claim its body lies
    // in and resurrects there, like any corpse run.
    expect(tankEntity.dead).toBe(false);
    expect(tankEntity.ghost).toBe(false);
    expect(sim.instanceInfoAt(tankEntity.pos)).toEqual({
      slot: inst.slot,
      dungeonId: 'nythraxis_boss_arena',
    });
    expect(
      (sim.drainEvents() as any[]).some((event) => /You are locked to/.test(event.text ?? '')),
    ).toBe(false);

    // The kill then names the locked tank a helper, off the loot roster.
    raiders.slice(1).forEach((pid, i) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, boss.pos.x + i, boss.pos.z - 4);
    });
    (sim as any).dealDamage(
      sim.entities.get(raiders[1]),
      boss,
      boss.hp + 100,
      false,
      'physical',
      null,
      'hit',
    );
    expect(boss.dead).toBe(true);
    expect(boss.lootHelperIds).toEqual([tank]);
    expect(boss.lootRecipientIds).not.toContain(tank);
  });

  it('binds a released side-wing corpse to the wide Nythraxis claim', () => {
    const { sim, tank, raiders, inst } = raidSetup('heroic');
    const boss = mobInInstance(sim, inst, NYTHRAXIS_BOSS_ID);
    const fallen = raiders[1];
    const tankEntity = sim.entities.get(tank) as AnyEntity;
    const fallenEntity = sim.entities.get(fallen) as AnyEntity;
    const origin = instanceOriginOf(inst);
    teleport(sim, tankEntity, boss.pos.x + 1, boss.pos.z);
    teleport(sim, fallenEntity, boss.spawnPos.x + 180, boss.spawnPos.z);
    expect(Math.abs(fallenEntity.pos.x - origin.x)).toBeGreaterThan(120);

    fallenEntity.dead = true;
    fallenEntity.hp = 0;
    sim.releaseSpirit(fallen);
    expect(fallenEntity.corpseInstanceId).toBe(inst.exitId);
    sim.partyLeave(fallen);

    (sim as any).dealDamage(tankEntity, boss, boss.hp + 100, false, 'physical', null, 'hit');

    expect(sim.players.get(fallen)!.raidLockouts.has('nythraxis_boss_arena:heroic')).toBe(true);
    expect(sim.meta(fallen)!.heroicMarks).toBe(0);
  });

  it('the empty-instance reaper never frees the arena while raiders stand in its far corner', () => {
    const { sim, raiders, inst } = raidSetup('normal');
    const origin = instanceOriginOf(inst);
    // NYTHRAXIS_LAYOUT (dungeon_layout.ts) is one hall about 100 by 100 yd; its
    // far front corner is a real, in-fight position that must stay inside
    // instanceClaimContains's NYTHRAXIS_ROOM_RADIUS carve-out.
    const tombX = origin.x + 48;
    const tombZ = origin.z + 18;
    raiders.forEach((pid) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, tombX, tombZ);
    });
    inst.emptyFor = 100000; // even pre-loaded, an occupied check must reset it
    updateInstances(sim.ctx);
    expect(inst.partyKey).not.toBeNull();
    expect(inst.emptyFor).toBe(0);
  });

  it('Reset All Instances refuses the arena while a raider stands in its wide outer floor (issue #3784)', () => {
    const { sim, tank, raiders, inst } = raidSetup('normal');
    const origin = instanceOriginOf(inst);
    const tombX = origin.x + 210;
    const tombZ = origin.z + 20;
    raiders.forEach((pid) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, tombX, tombZ);
    });
    sim.setDungeonDifficulty('heroic', tank);
    sim.drainEvents();

    sim.resetDungeonInstances(tank);

    expect(inst.difficulty).toBe('normal');
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === tank &&
          event.text === 'You cannot reset instances while someone is still inside.',
      ),
    ).toBe(true);
  });

  it('a heroic-locked raid leader can still switch the raid claim to Heroic with Reset All Instances, the same way a standard heroic-locked claim can (issue #3784)', () => {
    const { sim, tank, raiders, inst } = raidSetup('normal');
    raiders.forEach((pid) => {
      teleport(sim, sim.entities.get(pid) as AnyEntity, 0, 0);
    });
    sim.players.get(tank)!.raidLockouts.set('nythraxis_boss_arena:heroic', 999999999);
    selectDifficultyWithoutSwitch(sim, 'heroic', tank);
    sim.drainEvents();

    sim.resetDungeonInstances(tank);

    // No lockout refuses the rebuild (the locked leader runs it as a loot-less
    // helper), and the lockout itself is never moved.
    expect(inst.difficulty).toBe('heroic');
    expect(inst.partyKey).not.toBeNull();
    expect(sim.players.get(tank)!.raidLockouts.get('nythraxis_boss_arena:heroic')).toBe(999999999);
    const events = sim.drainEvents() as any[];
    expect(
      events.some(
        (event) =>
          event.type === 'error' &&
          event.pid === tank &&
          event.text === 'All instances have been reset.',
      ),
    ).toBe(true);
    expect(events.some((event) => /You are locked to/.test(event.text ?? ''))).toBe(false);
  });
});

describe('dungeons: ghost corpse-run re-entry', () => {
  it('the tick loop pulls a ghost through the door and resurrects it at the entry', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    const p = sim.entities.get(pid) as AnyEntity;
    // enter, die inside, release the spirit to the outdoor graveyard
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    expect(sim.instanceSlotAt(p.pos)).not.toBeNull();
    p.dead = true;
    sim.releaseSpirit(pid);
    expect(p.ghost).toBe(true);
    expect(sim.instanceSlotAt(p.pos)).toBeNull(); // ghost is outside the instance

    // stand the ghost on the door and tick once: the tick loop now runs door triggers
    // for ghosts (sim.ts), so it is pulled back in and resurrected at the entrance.
    const door = hollowDoor(sim);
    teleport(sim, p, door.pos.x, door.pos.z);
    sim.tick();

    expect(p.dead).toBe(false);
    expect(p.ghost).toBe(false);
    expect(sim.instanceSlotAt(p.pos)).not.toBeNull(); // back inside, alive
  });

  it('pulls a ghost back into the Abandoned Crypt from a realistic (collision-resolved) approach', () => {
    // A ghost can only re-enter through the walk-in proximity trigger (interact()
    // refuses it while dead), so the door's own world position must be reachable
    // through the FULL collider stack, not just teleportable onto directly. The
    // crypt door reuses the "mine entrance" decorative prop for its visual, and
    // that prop's rock-mound collider used to bleed forward far enough to swallow
    // the door tile itself, stranding every ghost outside the 2.0yd trigger.
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'CryptRunner');
    const p = sim.entities.get(pid) as AnyEntity;
    enterDungeon(sim.ctx, 'nythraxis_crypt', pid);
    expect(sim.instanceSlotAt(p.pos)).not.toBeNull();
    p.dead = true;
    sim.releaseSpirit(pid);
    expect(p.ghost).toBe(true);
    expect(sim.instanceSlotAt(p.pos)).toBeNull();

    const door = [...sim.entities.values()].find(
      (e: AnyEntity) => e.templateId === 'dungeon_door' && e.dungeonId === 'nythraxis_crypt',
    ) as AnyEntity;
    // The door's own world position must itself be walkable (not buried inside
    // the mound's collider); resolving it against the full collider stack must
    // be a no-op, proving a real approach can actually reach the trigger.
    const resolved = resolvePosition(sim.cfg.seed, door.pos.x, door.pos.z, 0.5);
    expect(dist2d({ ...resolved, y: 0 }, door.pos)).toBeLessThan(1e-6);
    teleport(sim, p, resolved.x, resolved.z);
    sim.tick();

    expect(p.dead).toBe(false);
    expect(p.ghost).toBe(false);
    expect(sim.instanceSlotAt(p.pos)).not.toBeNull();
  });
});

describe('dungeons: empty-instance reset', () => {
  it('updateInstances frees an empty claimed instance past the timeout', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    const p = sim.entities.get(pid) as AnyEntity;
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedHollow(sim);
    const mobIds = [...inst.mobIds];
    const objectIds = [...inst.objectIds];
    const exitId = inst.exitId as number;
    inst.resetAvailableAt = sim.time + INSTANCE_EMPTY_TIMEOUT;
    expect(mobIds.length).toBeGreaterThan(0);

    // Move the player out to the overworld, jump the empty timer past the timeout.
    teleport(sim, p, 0, 0);
    inst.emptyFor = 100000;
    updateInstances(sim.ctx); // tickCount 0 % 20 === 0, so the reaper runs

    expect(inst.partyKey).toBeNull();
    expect(inst.mobIds.length).toBe(0);
    expect(inst.objectIds.length).toBe(0);
    expect(inst.exitId).toBeNull();
    expect(inst.resetAvailableAt).toBe(0);
    expect(mobIds.every((id) => !sim.entities.has(id))).toBe(true);
    expect(objectIds.every((id) => !sim.entities.has(id))).toBe(true);
    expect(sim.entities.has(exitId)).toBe(false);
  });

  it('an occupied instance never resets (emptyFor stays 0)', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedHollow(sim);
    inst.emptyFor = 100000; // even pre-loaded, an occupied check resets it
    updateInstances(sim.ctx);
    expect(inst.partyKey).not.toBeNull();
    expect(inst.emptyFor).toBe(0);
  });
});

// A clean heroic final-boss kill that also wipes the whole party (nobody left
// to resurrect) must not be an unrecoverable total loss of the boss's dropped
// gear: unlike a Rift portal, the door never despawns, but the claim's own
// empty-timeout still tore the corpse and its loot down after only 5 minutes.
describe('dungeons: a cleared heroic claim outlives the ordinary empty-timeout', () => {
  it('survives past the ordinary 5-minute timeout once the final boss is dead, and the extended one still frees it', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'Lead');
    sim.setDungeonDifficulty('heroic', leader);
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'heroic');
    const morthen = mobInInstance(sim, inst, 'morthen');
    const le = sim.entities.get(leader) as AnyEntity;
    teleport(sim, le, morthen.pos.x + 1, morthen.pos.z);
    (sim as any).dealDamage(le, morthen, morthen.hp + 10, false, 'physical', null, 'hit');
    expect(morthen.dead).toBe(true);
    expect(inst.clearedBy.size, 'the final-boss kill stamps clearedBy').toBeGreaterThan(0);

    // Move the party out, and push emptyFor past the ORDINARY timeout: a
    // cleared claim must not free here.
    teleport(sim, le, 0, 0);
    inst.emptyFor = INSTANCE_EMPTY_TIMEOUT + 1;
    updateInstances(sim.ctx);
    expect(inst.partyKey, 'a cleared claim survives the ordinary timeout').not.toBeNull();

    // Past the extended loot-recovery window, the reaper finally frees it.
    inst.emptyFor = INSTANCE_CLEARED_EMPTY_TIMEOUT + 1;
    updateInstances(sim.ctx);
    expect(inst.partyKey, 'freed once the extended grace elapses').toBeNull();
  });

  it('an ordinary normal-difficulty run never earns the extended grace (no clearedBy stamp)', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    expect(inst.clearedBy.size).toBe(0);
    const p = sim.entities.get(pid) as AnyEntity;
    teleport(sim, p, 0, 0);
    inst.emptyFor = INSTANCE_EMPTY_TIMEOUT + 1;
    updateInstances(sim.ctx);
    expect(inst.partyKey, 'no heroic clear means the ordinary timeout still applies').toBeNull();
  });
});

describe('dungeons: concurrent-instance capacity', () => {
  it('more than six solo parties can hold their own Hollow Crypt instance at once', () => {
    const sim = makeSim();
    const PARTIES = 8; // was capped at 6 concurrent instances before the bump
    for (let i = 0; i < PARTIES; i++) {
      const pid = sim.addPlayer('warrior', `Solo${i}`);
      sim.drainEvents();
      enterDungeon(sim.ctx, 'hollow_crypt', pid);
      const events = sim.drainEvents() as any[];
      expect(
        events.some((e) => e.type === 'error' && /All instances of .* are busy/.test(e.text ?? '')),
      ).toBe(false);
    }
    const claimed = (sim.instances as any[]).filter(
      (i) => i.dungeonId === 'hollow_crypt' && i.partyKey !== null,
    );
    expect(claimed.length).toBe(PARTIES);
    // every claimed party landed in a distinct slot (no double-booking)
    expect(new Set(claimed.map((i) => i.slot)).size).toBe(PARTIES);
  });
});

describe('dungeons: raid lockout gate', () => {
  function attunedRaid(sim: AnySim): number {
    const leader = sim.addPlayer('warrior', 'Lead');
    while ((sim.partyOf(leader)?.members.length ?? 1) < 5) {
      const pid = sim.addPlayer('priest', `Fill${sim.players.size}`);
      sim.partyInvite(pid, leader);
      sim.partyAccept(pid);
    }
    sim.convertPartyToRaid(leader);
    sim.players.get(leader)!.questsDone.add('q_nythraxis_bound_guardian');
    return leader;
  }

  it('includes the Nythraxis boss arena claim in Reset All Instances (issue #3784)', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    const claim = claimedDungeon(sim, 'nythraxis_boss_arena', 'normal');
    const claimId = claim.exitId;
    // Flipped from inside, so the change's implicit reset is refused and the
    // explicit Reset All is what moves the claim once the raid is outside.
    sim.setDungeonDifficulty('heroic', leader);
    expect(claim.exitId).toBe(claimId);
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);

    sim.resetDungeonInstances(leader);

    expect(claim.exitId).not.toBe(claimId);
    expect(claim.difficulty).toBe('heroic');
    expect(claim.partyKey).not.toBeNull();
  });

  it('charges a same-difficulty raid reset the five-minute cooldown a tier switch skips', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    const claim = claimedDungeon(sim, 'nythraxis_boss_arena', 'normal');
    const claimId = claim.exitId;
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);

    sim.resetDungeonInstances(leader);
    expect(claim.exitId).not.toBe(claimId);
    expect(claim.difficulty).toBe('normal');
    expect(claim.resetAvailableAt).toBe(sim.time + INSTANCE_EMPTY_TIMEOUT);

    // Without a kill there is no raid lockout to throttle trash respawns, so
    // once the fresh run is used the rebuild pays the cooldown like a five-man.
    const freshClaimId = claim.exitId;
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    sim.drainEvents();
    sim.resetDungeonInstances(leader);
    expect(claim.exitId).toBe(freshClaimId);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) => event.text === 'Instances can only be reset once every 5 minutes.',
      ),
    ).toBe(true);
  });

  it('a Reset pressed right after a raid tier switch charges no cooldown, so the raid can switch back', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    const claim = claimedDungeon(sim, 'nythraxis_boss_arena', 'normal');
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);

    sim.setDungeonDifficulty('heroic', leader);
    const heroicClaimId = claim.exitId;
    expect(claim.difficulty).toBe('heroic');
    // The door and chat prompts say "Reset"; the switch already gave a fresh
    // run, so the press is a no-op rather than a cooldown-charging rebuild.
    sim.resetDungeonInstances(leader);
    expect(claim.exitId).toBe(heroicClaimId);
    expect(claim.resetAvailableAt).toBe(0);
    expect(sim.dungeonResetLocks.size).toBe(0);

    sim.setDungeonDifficulty('normal', leader);
    expect(claim.difficulty).toBe('normal');
    expect(claim.exitId).not.toBe(heroicClaimId);
  });

  it('tells a raid member entering a claim at the other difficulty how to transition, same as a standard dungeon', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    const inst = claimedDungeon(sim, 'nythraxis_boss_arena', 'normal');
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    selectDifficultyWithoutSwitch(sim, 'heroic', leader);

    sim.drainEvents();
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);

    // The claim still wins (mid-run flips and corpse runs depend on it), but
    // entry is no longer silent about the mismatch, exactly like a standard
    // dungeon (previously raid claims were exempted from this notice too).
    expect(claimedDungeon(sim, 'nythraxis_boss_arena', 'normal')).toBe(inst);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'log' &&
          event.pid === leader &&
          event.text ===
            'This instance is set to Normal difficulty. Use Reset All Instances to start a fresh Heroic run.',
      ),
    ).toBe(true);
  });

  it('tells a raid member the reverse mismatch too: a Heroic claim against a Normal selection', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    selectDifficultyWithoutSwitch(sim, 'heroic', leader);
    sim.resetDungeonInstances(leader);
    const inst = claimedDungeon(sim, 'nythraxis_boss_arena', 'heroic');
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    selectDifficultyWithoutSwitch(sim, 'normal', leader);

    sim.drainEvents();
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);

    expect(claimedDungeon(sim, 'nythraxis_boss_arena', 'heroic')).toBe(inst);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'log' &&
          event.pid === leader &&
          event.text ===
            'This instance is set to Heroic difficulty. Use Reset All Instances to start a fresh Normal run.',
      ),
    ).toBe(true);
  });

  it("allows a normal-tier reset while the raid room's own lockout applies to the target difficulty, leaving the lockout untouched", () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    const inst = claimedDungeon(sim, 'nythraxis_boss_arena', 'normal');
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    sim.setDungeonDifficulty('heroic', leader);
    sim.resetDungeonInstances(leader);
    expect(inst.difficulty).toBe('heroic');

    // As if the leader had already cleared the arena on Normal earlier
    // today: that lockout is keyed on the plain dungeon id (normal-tier),
    // independent of the heroic key. It no longer bars a fresh Normal claim
    // through Reset All (the locked leader reruns it as a loot-less helper).
    sim.time += INSTANCE_EMPTY_TIMEOUT;
    sim.players.get(leader)!.raidLockouts.set('nythraxis_boss_arena', 999999999);
    selectDifficultyWithoutSwitch(sim, 'normal', leader);
    sim.drainEvents();

    sim.resetDungeonInstances(leader);

    expect(inst.difficulty).toBe('normal');
    expect(inst.partyKey).not.toBeNull();
    expect(sim.players.get(leader)!.raidLockouts.get('nythraxis_boss_arena')).toBe(999999999);
    const events = sim.drainEvents() as any[];
    expect(
      events.some(
        (event) =>
          event.type === 'error' &&
          event.pid === leader &&
          event.text === 'All instances have been reset.',
      ),
    ).toBe(true);
    expect(events.some((event) => /You are locked to/.test(event.text ?? ''))).toBe(false);
  });

  it('a raid can switch difficulty again right after a reset: no five-minute cooldown rides a raid claim switching tier', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    const members = sim.partyOf(leader)!.members as number[];
    for (const m of members) {
      sim.players.get(m)!.characterId = 700 + m;
      sim.players.get(m)!.questsDone.add('q_nythraxis_bound_guardian');
      enterDungeon(sim.ctx, 'nythraxis_boss_arena', m);
    }
    for (const m of members) teleport(sim, sim.entities.get(m) as AnyEntity, 0, 0);
    selectDifficultyWithoutSwitch(sim, 'heroic', leader);
    sim.resetDungeonInstances(leader);
    const inst = claimedDungeon(sim, 'nythraxis_boss_arena', 'heroic');
    expect(inst).toBeDefined();
    // The reported bug: the Normal to Heroic switch stamped the five-minute
    // reset cooldown on the claim AND on every raid member, so a raid that
    // bounced off Heroic could not drop back to Normal (or correct a wrong
    // pick) for five minutes. Raid rooms stamp their own daily/weekly
    // lockout at both tiers, and a locked raider reruns a fresh claim only
    // as a loot-less helper, so the cooldown guarded nothing there and only
    // stranded the group.
    expect(inst.resetAvailableAt).toBeLessThanOrEqual(sim.time);
    for (const m of members) {
      expect(sim.dungeonResetLocks.has(`char:${700 + m}:nythraxis_boss_arena`)).toBe(false);
    }
    expect(sim.dungeonResetLocks.size).toBe(0);
    selectDifficultyWithoutSwitch(sim, 'normal', leader);
    sim.drainEvents();

    // The change itself runs the reset (no separate Reset All click needed).
    sim.setDungeonDifficulty('normal', leader);

    expect(inst.difficulty).toBe('normal');
    expect(inst.partyKey).not.toBeNull();
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === leader &&
          event.text === 'Dungeon difficulty set to Normal.',
      ),
    ).toBe(true);
    // Every member walks straight into the fresh Normal claim.
    for (const m of members) {
      sim.drainEvents();
      expect(enterDungeon(sim.ctx, 'nythraxis_boss_arena', m)).toBe(true);
      expect(
        (sim.drainEvents() as any[]).some(
          (event) => event.text === 'Instances can only be reset once every 5 minutes.',
        ),
      ).toBe(false);
    }
  });

  it('a raid reformed under a fresh party id claims a fresh slot at once, exactly what Reset All now gives it; a daily-locked leader still switches and enters', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    sim.setDungeonDifficulty('heroic', leader);

    const others = (sim.partyOf(leader)!.members as number[]).filter((m) => m !== leader);
    for (const m of others) sim.partyLeave(m);
    for (const m of others) {
      sim.partyInvite(m, leader);
      sim.partyAccept(m);
    }
    sim.convertPartyToRaid(leader);
    sim.setDungeonDifficulty('normal', leader);
    sim.drainEvents();

    expect(enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader)).toBe(true);
    expect(claimedDungeon(sim, 'nythraxis_boss_arena', 'normal').partyKey).toBe(
      instanceKeyFor(sim.ctx, leader),
    );

    // The reform was never the exploit. With the arena cleared on Normal
    // today, the locked leader may still switch tiers and walk into a fresh
    // Normal claim: the lockout only makes them a loot-less helper there.
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    sim.players.get(leader)!.raidLockouts.set('nythraxis_boss_arena', 999999999);
    sim.drainEvents();
    sim.setDungeonDifficulty('heroic', leader);
    sim.setDungeonDifficulty('normal', leader);
    const ownClaim = (sim.instances as any[]).find(
      (i) =>
        i.dungeonId === 'nythraxis_boss_arena' && i.partyKey === instanceKeyFor(sim.ctx, leader),
    );
    expect(ownClaim?.difficulty).toBe('normal');
    expect(enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader)).toBe(true);
    expect(sim.instanceSlotAt(sim.entities.get(leader)!.pos)).toBe(ownClaim.slot);
    expect(
      (sim.drainEvents() as any[]).some((event) => /You are locked to/.test(event.text ?? '')),
    ).toBe(false);
  });

  it('a fresh recruit joining a raid after a reset inherits no reset lock (there is none to inherit), while a standard-dungeon recruit still inherits one', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    sim.setDungeonDifficulty('heroic', leader);

    const recruit = sim.addPlayer('priest', 'LateJoiner', { characterId: 601 });
    sim.partyInvite(recruit, leader);
    sim.partyAccept(recruit);

    expect(sim.dungeonResetLocks.has('char:601:nythraxis_boss_arena')).toBe(false);
    expect(sim.dungeonResetLocks.size).toBe(0);

    // The standard-dungeon arm is untouched: a solo runner's Hollow Crypt reset
    // still stamps the lock, and a recruit joining them still inherits it.
    const solo = sim.addPlayer('mage', 'CryptRunner', { characterId: 602 });
    enterDungeon(sim.ctx, 'hollow_crypt', solo);
    teleport(sim, sim.entities.get(solo) as AnyEntity, 0, 0);
    sim.setDungeonDifficulty('heroic', solo);
    sim.resetDungeonInstances(solo);
    expect(sim.dungeonResetLocks.has('char:602:hollow_crypt')).toBe(true);
    const cryptRecruit = sim.addPlayer('mage', 'CryptJoiner', { characterId: 603 });
    sim.partyInvite(cryptRecruit, solo);
    sim.partyAccept(cryptRecruit);
    expect(sim.dungeonResetLocks.has('char:603:hollow_crypt')).toBe(true);
    expect(sim.dungeonResetLocks.size).toBe(2);
  });

  it('one Reset All over a standard claim and a raid claim stamps the cooldown per claim: the crypt pays it, the arena does not', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'Lead', { characterId: 650 });
    while ((sim.partyOf(leader)?.members.length ?? 1) < 5) {
      const pid = sim.addPlayer('priest', `Fill${sim.players.size}`);
      sim.partyInvite(pid, leader);
      sim.partyAccept(pid);
    }
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const cryptInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, leader);
    sim.convertPartyToRaid(leader);
    sim.players.get(leader)!.questsDone.add('q_nythraxis_bound_guardian');
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    const arenaInst = claimedDungeon(sim, 'nythraxis_boss_arena', 'normal');
    teleport(sim, sim.entities.get(leader) as AnyEntity, 0, 0);
    sim.setDungeonDifficulty('heroic', leader);
    sim.drainEvents();

    sim.resetDungeonInstances(leader);

    expect(cryptInst.difficulty).toBe('heroic');
    expect(arenaInst.difficulty).toBe('heroic');
    // Same call, two verdicts: the five-man claim keeps its five-minute
    // cooldown and member locks (the free-boss-respawn guard it exists for),
    // the raid claim carries none.
    expect(cryptInst.resetAvailableAt).toBeGreaterThan(sim.time);
    expect(arenaInst.resetAvailableAt).toBeLessThanOrEqual(sim.time);
    expect(sim.dungeonResetLocks.has('char:650:hollow_crypt')).toBe(true);
    expect(sim.dungeonResetLocks.has('char:650:nythraxis_boss_arena')).toBe(false);
    expect([...sim.dungeonResetLocks.keys()].every((key) => key.endsWith(':hollow_crypt'))).toBe(
      true,
    );
  });

  it('the Ignivar chain switches tier and back without the five-minute cooldown (the lift, its one reclaimed room, carries none)', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    const members = sim.partyOf(leader)!.members as number[];
    for (const m of members) {
      sim.players.get(m)!.characterId = 800 + m;
      expect(enterDungeon(sim.ctx, 'ignivar_forge_lift', m)).toBe(true);
    }
    for (const m of members) teleport(sim, sim.entities.get(m) as AnyEntity, 0, 0);
    selectDifficultyWithoutSwitch(sim, 'heroic', leader);
    sim.resetDungeonInstances(leader);
    const lift = claimedDungeon(sim, 'ignivar_forge_lift', 'heroic');
    expect(lift).toBeDefined();
    expect(lift.resetAvailableAt).toBeLessThanOrEqual(sim.time);
    expect(sim.dungeonResetLocks.size).toBe(0);
    selectDifficultyWithoutSwitch(sim, 'normal', leader);
    sim.drainEvents();

    // The change itself runs the reset (no separate Reset All click needed).
    sim.setDungeonDifficulty('normal', leader);

    expect(lift.difficulty).toBe('normal');
    expect(lift.partyKey).toBe(instanceKeyFor(sim.ctx, leader));
    expect(
      (sim.drainEvents() as any[]).some(
        (event) => event.pid === leader && event.text === 'Dungeon difficulty set to Normal.',
      ),
    ).toBe(true);
    for (const m of members) expect(enterDungeon(sim.ctx, 'ignivar_forge_lift', m)).toBe(true);
  });

  it('Reset All Instances is atomic across everything the key owns: a raid claim can block resetting an unrelated standard dungeon claim held under the same party', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'Lead');
    while ((sim.partyOf(leader)?.members.length ?? 1) < 5) {
      const pid = sim.addPlayer('priest', `Fill${sim.players.size}`);
      sim.partyInvite(pid, leader);
      sim.partyAccept(pid);
    }
    // The party holds a stale standard-dungeon claim from before converting
    // to a raid; Reset All Instances resets everything the key owns
    // together, or nothing.
    enterDungeon(sim.ctx, 'hollow_crypt', leader);
    const cryptInst = claimedDungeon(sim, 'hollow_crypt', 'normal');
    leaveDungeon(sim.ctx, leader);
    sim.convertPartyToRaid(leader);
    sim.players.get(leader)!.questsDone.add('q_nythraxis_bound_guardian');
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader);
    const arenaInst = claimedDungeon(sim, 'nythraxis_boss_arena', 'normal');
    const arenaClaimId = arenaInst.exitId;
    // The raider is still standing inside the arena; the crypt is empty.
    sim.setDungeonDifficulty('heroic', leader);
    sim.drainEvents();

    sim.resetDungeonInstances(leader);

    // The occupied raid claim blocks the WHOLE reset, including the
    // unrelated, empty, otherwise-resettable crypt claim.
    expect(cryptInst.difficulty).toBe('normal');
    expect(arenaInst.exitId).toBe(arenaClaimId);
    expect(arenaInst.difficulty).toBe('normal');
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === leader &&
          event.text === 'You cannot reset instances while someone is still inside.',
      ),
    ).toBe(true);
  });

  it('an active lockout no longer blocks entry: the locked raider walks in as a loot-less helper', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    sim.players.get(leader)!.raidLockouts.set('nythraxis_boss_arena', 999999999);
    sim.drainEvents();

    expect(enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader)).toBe(true);

    const events = sim.drainEvents() as any[];
    expect(events.some((e) => /You are locked to/.test(e.text ?? ''))).toBe(false);
    const le = sim.entities.get(leader) as AnyEntity;
    expect(sim.instanceSlotAt(le.pos)).not.toBeNull(); // entered

    // The only raider inside is the locked one: the kill names them a helper.
    const boss = mobInInstance(
      sim,
      claimedDungeon(sim, 'nythraxis_boss_arena', 'normal'),
      NYTHRAXIS_BOSS_ID,
    );
    (sim as any).dealDamage(le, boss, boss.hp + 100, false, 'physical', null, 'hit');
    expect(boss.dead).toBe(true);
    expect(boss.lootHelperIds).toEqual([leader]);
  });

  it('an expired lockout neither blocks entry nor makes the raider a helper', () => {
    const sim = makeSim();
    const leader = attunedRaid(sim);
    sim.players.get(leader)!.raidLockouts.set('nythraxis_boss_arena', 0); // 0 <= lockoutNowMs
    sim.drainEvents();

    expect(enterDungeon(sim.ctx, 'nythraxis_boss_arena', leader)).toBe(true);

    const events = sim.drainEvents() as any[];
    expect(events.some((e) => /You are locked to/.test(e.text ?? ''))).toBe(false);
    const le = sim.entities.get(leader) as AnyEntity;
    expect(sim.instanceSlotAt(le.pos)).not.toBeNull(); // entered

    const boss = mobInInstance(
      sim,
      claimedDungeon(sim, 'nythraxis_boss_arena', 'normal'),
      NYTHRAXIS_BOSS_ID,
    );
    (sim as any).dealDamage(le, boss, boss.hp + 100, false, 'physical', null, 'hit');
    expect(boss.dead).toBe(true);
    expect(boss.lootHelperIds).toBeUndefined();
    expect(boss.lootRecipientIds).toContain(leader);
  });

  it('a non-raid party cannot enter the raid-required arena', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    sim.players.get(pid)!.questsDone.add('q_nythraxis_bound_guardian');
    sim.drainEvents();
    enterDungeon(sim.ctx, 'nythraxis_boss_arena', pid);
    const events = sim.drainEvents() as any[];
    expect(
      events.some(
        (e) =>
          e.type === 'error' && e.text === 'You must convert your party to a raid group first.',
      ),
    ).toBe(true);
  });
});

describe('dungeons: Ignivar linked-room family in Reset All Instances (issue #3784)', () => {
  // A minimal hand-built claim for one room of the chain, the
  // ignivar_weekly_lockout.test.ts idiom: no mobs/npcs/objects, just enough
  // shape for resetDungeonInstances and the family occupancy walk to read.
  function familyClaim(sim: AnySim, dungeonId: string, partyKey: string): any {
    const inst = {
      dungeonId,
      difficulty: 'normal' as const,
      slot: 0,
      partyKey,
      mobIds: [] as number[],
      raidReturnKeys: new Set<string>(),
      raidBossWelcomeKeys: new Set<string>(),
      npcIds: [] as number[],
      objectIds: [] as number[],
      exitId: sim.ctx.nextId++,
      bossExitId: null,
      emptyFor: 0,
      resetAvailableAt: 0,
      clearedBy: new Set<number>(),
      enteredBy: new Set<number>(),
      combatExitMemory: new Map(),
    };
    (sim.instances as any[]).push(inst);
    return inst;
  }

  it('blocks resetting the lift room while a raider stands in a deeper family room already at the target difficulty', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'DeepRaider', { characterId: 501 });
    const key = instanceKeyFor(sim.ctx, leader);
    const lift = familyClaim(sim, 'ignivar_forge_lift', key); // normal: needs the transition
    const arena = familyClaim(sim, 'ignivar_raid_arena', key);
    arena.difficulty = 'heroic'; // already at the target: excluded from `resettable` on its own
    const arenaOrigin = instanceOrigin(DUNGEONS.ignivar_raid_arena.index, 0);
    teleport(sim, sim.entities.get(leader) as AnyEntity, arenaOrigin.x, arenaOrigin.z);
    sim.setDungeonDifficulty('heroic', leader);
    sim.drainEvents();

    sim.resetDungeonInstances(leader);

    // The arena is not itself resettable (it already matches the target
    // difficulty), so a per-claim-only occupancy check would never look at
    // it and would let the lift reset succeed. Family-wide occupancy
    // (mirroring the empty-instance reaper) still catches the raider
    // standing there and refuses.
    expect(lift.difficulty).toBe('normal');
    expect(lift.partyKey).toBe(key);
    expect(
      (sim.drainEvents() as any[]).some(
        (event) =>
          event.type === 'error' &&
          event.pid === leader &&
          event.text === 'You cannot reset instances while someone is still inside.',
      ),
    ).toBe(true);
  });

  it('reclaims only the lift immediately; a deeper Ignivar room is freed, not preserved, so a difficulty switch cannot skip re-clearing the chain', () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'ClearRaider', { characterId: 502 });
    const key = instanceKeyFor(sim.ctx, leader);
    const lift = familyClaim(sim, 'ignivar_forge_lift', key);
    const arena = familyClaim(sim, 'ignivar_raid_arena', key);
    const liftClaimId = lift.exitId;
    sim.setDungeonDifficulty('heroic', leader);

    sim.resetDungeonInstances(leader);

    // The lift, the raid's only overworld door, is reclaimed immediately at
    // the new difficulty, exactly like a standard dungeon's single room.
    expect(lift.exitId).not.toBe(liftClaimId);
    expect(lift.difficulty).toBe('heroic');
    expect(lift.partyKey).toBe(key);
    // The deeper room is freed, NOT reclaimed: the group's checkpoint is
    // gone, so re-entering must walk the whole chain again instead of
    // zoning straight into a freshly spawned heroic boss with none of that
    // room's own trash re-fought.
    expect(arena.partyKey).toBeNull();
    expect(arena.difficulty).toBe('normal');
    expect(arena.exitId).toBeNull();
  });

  it("allows a normal-tier reset while the raid room's own WEEKLY lockout applies, leaving the lockout untouched (Ignivar arm)", () => {
    const sim = makeSim();
    const leader = sim.addPlayer('warrior', 'WeeklyLocked', { characterId: 503 });
    const key = instanceKeyFor(sim.ctx, leader);
    const lift = familyClaim(sim, 'ignivar_forge_lift', key);
    lift.difficulty = 'heroic';
    const arena = familyClaim(sim, 'ignivar_raid_arena', key);
    arena.difficulty = 'heroic';
    // As if the leader had already cleared the arena on Normal earlier this
    // week: WEEKLY_LOCKOUT_RAID_ROOMS carries its own normal-tier lock,
    // independent of the DAILY_LOCKOUT_RAID_ROOMS arm nythraxis_boss_arena
    // exercises elsewhere. It no longer refuses the rebuild: the locked
    // leader reruns the chain as a loot-less helper.
    sim.players.get(leader)!.raidLockouts.set('ignivar_raid_arena', 999999999);
    selectDifficultyWithoutSwitch(sim, 'normal', leader);
    sim.drainEvents();

    sim.resetDungeonInstances(leader);

    // The lift is reclaimed at Normal; the deeper arena is freed, not rebuilt.
    expect(lift.difficulty).toBe('normal');
    expect(lift.partyKey).toBe(key);
    expect(arena.partyKey).toBeNull();
    expect(sim.players.get(leader)!.raidLockouts.get('ignivar_raid_arena')).toBe(999999999);
    const events = sim.drainEvents() as any[];
    expect(
      events.some(
        (event) =>
          event.type === 'error' &&
          event.pid === leader &&
          event.text === 'All instances have been reset.',
      ),
    ).toBe(true);
    expect(events.some((event) => /You are locked to/.test(event.text ?? ''))).toBe(false);
  });
});

describe('dungeons: pure helpers', () => {
  it('instanceKeyFor keys solo vs party players', () => {
    const sim = makeSim();
    const a = sim.addPlayer('warrior', 'Aaa');
    expect(instanceKeyFor(sim.ctx, a)).toBe(`solo:${a}`);
    const b = sim.addPlayer('mage', 'Bbb');
    sim.partyInvite(b, a);
    sim.partyAccept(b);
    const party = sim.partyOf(a)!;
    expect(instanceKeyFor(sim.ctx, a)).toBe(`party:${party.id}`);
    expect(instanceKeyFor(sim.ctx, b)).toBe(`party:${party.id}`);
  });

  it('instanceOriginOf matches the data instanceOrigin for the slot', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    enterDungeon(sim.ctx, 'hollow_crypt', pid);
    const inst = claimedHollow(sim);
    expect(instanceOriginOf(inst)).toEqual(instanceOrigin(DUNGEONS.hollow_crypt.index, inst.slot));
  });
});

describe('dungeons: leaveDungeon guard', () => {
  it('leaveDungeon from the overworld is a no-op (no fallback teleport)', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Solo');
    const p = sim.entities.get(pid) as AnyEntity;
    teleport(sim, p, 0, 0);
    const before = { ...p.pos };
    leaveDungeon(sim.ctx, pid);
    expect(p.pos.x).toBe(before.x);
    expect(p.pos.z).toBe(before.z);
  });
});
