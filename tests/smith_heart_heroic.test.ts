// The Smith's Heart's Heroic tier is reachable in play (the owner's call:
// "do everything the other raids have"): a Heroic selection claims a Heroic
// Heart through SELF_TUNED_HEROIC_DUNGEON_IDS (content/dungeon_difficulty.ts),
// which claims the tier WITHOUT the generic level-22 template transform, since
// every fight carries its own Heroic row (encounters/smith_heart tier_health.ts,
// tier_swing.ts and each fight's difficulty table). The per-boss Heroic lock
// strikes apart from the Normal one, nobody is ever stamped with a room-style
// `smith_heart:heroic` lock, and the dev tier switch still reaches Heroic on a
// Normal claim. Mythic stays dev-only. Its Heroic finale pays what the other
// raids' Heroic finals pay (content/dungeon_difficulty.ts
// PER_BOSS_RAID_HEROIC_FINALES, instances/raid_boss_finale.ts): 3 Heroic
// Marks and the Wyrmfall Cores to every raider the finale's Heroic lock finds
// unsaved, and the 20g raid Heroic money base on the corpse.
import { describe, expect, it } from 'vitest';
import { discordFeedDeed } from '../server/deeds_records';
import {
  HEROIC_DUNGEON_TUNING,
  HEROIC_MARK_CURRENCY_ID,
  HEROIC_MOB_TUNING,
  NYTHRAXIS_HEROIC_COPPER,
  PER_BOSS_RAID_HEROIC_FINALES,
  SELF_TUNED_HEROIC_DUNGEON_IDS,
} from '../src/sim/content/dungeon_difficulty';
import {
  SMITH_HEART_COUNCIL,
  SMITH_HEART_DUNGEON,
  SMITH_HEART_FINAL_BOSS,
  SMITH_HEART_GUARDIANS,
} from '../src/sim/content/smith_heart';
import {
  SMITH_HEART_HEROIC_DEED,
  SMITH_HEART_TITLE_DEED,
} from '../src/sim/content/smith_heart_rewards';
import { BUILTIN_WORLD, DUNGEONS, MOBS } from '../src/sim/data';
import { FLAWLESS_TASKS } from '../src/sim/deeds';
import { breathDifficulty, setBreathDevTier } from '../src/sim/encounters/smith_heart/breath';
import { councilDifficulty } from '../src/sim/encounters/smith_heart/council';
import { finalDifficulty } from '../src/sim/encounters/smith_heart/final';
import { heatDifficulty } from '../src/sim/encounters/smith_heart/heat';
import { quenchDifficulty } from '../src/sim/encounters/smith_heart/quench';
import {
  claimDifficultyForDungeon,
  HEROIC_DUNGEON_IDS,
  mobTemplateForDungeonDifficulty,
} from '../src/sim/instances/difficulty';
import { enterDungeon, heroicLockoutId } from '../src/sim/instances/dungeons';
import { payPerBossRaidHeroicFinale } from '../src/sim/instances/raid_boss_finale';
import { WYRMFALL_CORE_ITEM_ID } from '../src/sim/professions/masterwrought_materials';
import { type InstanceSlot, Sim } from '../src/sim/sim';
import type { Entity, WorldContent } from '../src/sim/types';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const WEEK = 7 * 24 * 60 * 60 * 1000;
const T0 = 2900 * WEEK + 2 * 24 * 60 * 60 * 1000;
const BOSSES = [...SMITH_HEART_COUNCIL, ...Object.values(SMITH_HEART_GUARDIANS).slice(1)];

function heart(heroic: boolean): { sim: Sim; inst: InstanceSlot; pids: number[] } {
  const sim = new Sim({
    seed: 7,
    playerClass: 'warrior',
    noPlayer: true,
    world: WORLD,
    devCommands: true,
    lockoutNowMs: () => T0,
    weeklyRaidResetMs: (now) => (Math.floor(now / WEEK) + 1) * WEEK,
  });
  const pids = ['Lead', 'Second'].map((name) => sim.addPlayer('warrior', name));
  sim.partyInvite(pids[1], pids[0]);
  sim.partyAccept(pids[1]);
  if (heroic) sim.setDungeonDifficulty('heroic', pids[0]);
  for (const pid of pids) expect(enterDungeon(sim.ctx, SMITH_HEART_DUNGEON, pid)).toBe(true);
  const inst = sim.ctx.instances.find(
    (i) => i.dungeonId === SMITH_HEART_DUNGEON && i.partyKey !== null,
  ) as InstanceSlot;
  return { sim, inst, pids };
}

function body(sim: Sim, inst: InstanceSlot, mobId: string): Entity {
  const index = DUNGEONS[inst.dungeonId].spawns.findIndex((s) => s.mobId === mobId);
  const mob = sim.ctx.entities.get(inst.mobIds[index]);
  if (!mob) throw new Error(`${mobId} not placed`);
  return mob;
}

describe("the Smith's Heart Heroic tier", () => {
  it('opts in by name, with no generic heroic record to double-scale it', () => {
    expect(SELF_TUNED_HEROIC_DUNGEON_IDS).toEqual([SMITH_HEART_DUNGEON]);
    expect(HEROIC_DUNGEON_IDS.has(SMITH_HEART_DUNGEON)).toBe(true);
    expect(HEROIC_DUNGEON_TUNING[SMITH_HEART_DUNGEON]).toBeUndefined();
    expect(HEROIC_MOB_TUNING[SMITH_HEART_DUNGEON]).toBeUndefined();
    expect(claimDifficultyForDungeon(SMITH_HEART_DUNGEON, 'heroic')).toBe('heroic');
    expect(claimDifficultyForDungeon(SMITH_HEART_DUNGEON, 'normal')).toBe('normal');
    // Every Heart boss spawns as authored on Heroic: no level-22 lift, no
    // multipliers, no move-speed floor. Its trash takes the raid's own Heroic
    // step instead (SELF_TUNED_HEROIC_TRASH_TUNING,
    // tests/smith_heart_heroic_trash.test.ts), never the generic level 22.
    for (const spawn of DUNGEONS[SMITH_HEART_DUNGEON].spawns) {
      const base = MOBS[spawn.mobId];
      const tuned = mobTemplateForDungeonDifficulty(base, SMITH_HEART_DUNGEON, 'heroic');
      if (base.boss) expect(tuned, spawn.mobId).toBe(base);
      else expect(tuned.maxLevel, spawn.mobId).toBe(base.maxLevel);
    }
  });

  it('a Heroic selection claims a Heroic Heart and every fight reads it', () => {
    const { sim, inst } = heart(true);
    expect(inst.difficulty).toBe('heroic');
    expect(councilDifficulty(inst)).toBe('heroic');
    expect(breathDifficulty(inst)).toBe('heroic');
    expect(quenchDifficulty(inst)).toBe('heroic');
    expect(heatDifficulty(inst)).toBe('heroic');
    expect(finalDifficulty(inst)).toBe('heroic');
    for (const id of [...BOSSES, SMITH_HEART_FINAL_BOSS]) {
      const mob = body(sim, inst, id);
      // The generic heroic stamp (applyDungeonMobTuning) never ran.
      expect(mob.level, id).toBe(MOBS[id].maxLevel);
      expect(mob.mechanicDamageMult, id).toBeUndefined();
      expect(mob.chargeEnabled, id).toBeUndefined();
    }
  });

  it('a Normal selection still claims Normal', () => {
    const { inst } = heart(false);
    expect(inst.difficulty).toBe('normal');
    expect(breathDifficulty(inst)).toBe('normal');
    expect(finalDifficulty(inst)).toBe('normal');
  });

  it('a Heroic kill saves the raid to that boss on Heroic only, never to a room lock', () => {
    const { sim, inst, pids } = heart(true);
    const guardian = SMITH_HEART_GUARDIANS.breath;
    sim.ctx.handleDeath(body(sim, inst, guardian), sim.ctx.entities.get(pids[0]) as Entity);
    for (const pid of pids) {
      const locks = sim.meta(pid)?.raidLockouts;
      expect(locks?.get(`${SMITH_HEART_DUNGEON}:${guardian}:heroic`), `${pid}`).toBeGreaterThan(T0);
      expect(locks?.has(`${SMITH_HEART_DUNGEON}:${guardian}`)).toBe(false);
      expect(locks?.has(heroicLockoutId(SMITH_HEART_DUNGEON))).toBe(false);
    }
  });

  it('keeps the dev tier switch: Heroic rules on a Normal claim', () => {
    const { inst } = heart(false);
    setBreathDevTier(inst, 'heroic', true);
    expect(inst.difficulty).toBe('normal');
    expect(breathDifficulty(inst)).toBe('heroic');
    setBreathDevTier(inst, 'heroic', false);
    expect(breathDifficulty(inst)).toBe('normal');
    // Mythic is reached only through the dev switch, never a claim.
    setBreathDevTier(inst, 'mythic', true);
    expect(breathDifficulty(inst)).toBe('mythic');
  });
});

const FINAL_HEROIC_LOCK = `${SMITH_HEART_DUNGEON}:${SMITH_HEART_FINAL_BOSS}:heroic`;

function killFinal(sim: Sim, inst: InstanceSlot, pids: number[]): Entity {
  const boss = body(sim, inst, SMITH_HEART_FINAL_BOSS);
  for (const pid of pids) {
    const p = sim.ctx.entities.get(pid) as Entity;
    p.pos = { x: boss.pos.x + 2, y: boss.pos.y, z: boss.pos.z };
    p.prevPos = { ...p.pos };
    sim.ctx.rebucket(p);
  }
  sim.ctx.handleDeath(boss, sim.ctx.entities.get(pids[0]) as Entity);
  return boss;
}

describe("the Smith's Heart Heroic finale pay", () => {
  it("names the raid finale and pays the raid boss rooms' 3 marks", () => {
    expect(Object.keys(PER_BOSS_RAID_HEROIC_FINALES)).toEqual([SMITH_HEART_DUNGEON]);
    const finale = PER_BOSS_RAID_HEROIC_FINALES[SMITH_HEART_DUNGEON];
    expect(finale.finalBossId).toBe(SMITH_HEART_FINAL_BOSS);
    expect(finale.marksPerParticipant).toBe(
      HEROIC_DUNGEON_TUNING.nythraxis_boss_arena.marksPerParticipant,
    );
    expect(finale.marksPerParticipant).toBe(3);
  });

  it('a Heroic kill pays every unsaved raider marks, cores and the raid Heroic gold', () => {
    const { sim, inst, pids } = heart(true);
    const boss = killFinal(sim, inst, pids);
    for (const pid of pids) {
      expect(sim.meta(pid)?.heroicMarks, `${pid}`).toBe(3);
      const cores = sim.countItem(WYRMFALL_CORE_ITEM_ID, pid);
      expect(cores, `${pid}`).toBeGreaterThanOrEqual(1);
      expect(cores, `${pid}`).toBeLessThanOrEqual(3);
    }
    const copper = boss.loot?.copper ?? 0;
    expect(copper).toBeGreaterThanOrEqual(Math.ceil(NYTHRAXIS_HEROIC_COPPER * 0.6));
    expect(copper).toBeLessThanOrEqual(Math.ceil(NYTHRAXIS_HEROIC_COPPER * 1.4));
  });

  it('a raider already saved to the Heroic finale is paid nothing', () => {
    const { sim, inst, pids } = heart(true);
    sim.meta(pids[1])?.raidLockouts.set(FINAL_HEROIC_LOCK, T0 + WEEK);
    killFinal(sim, inst, pids);
    expect(sim.meta(pids[0])?.heroicMarks).toBe(3);
    expect(sim.meta(pids[1])?.heroicMarks).toBe(0);
    expect(sim.countItem(WYRMFALL_CORE_ITEM_ID, pids[1])).toBe(0);
  });

  it('a Normal kill and a guardian kill pay no Heroic finale', () => {
    const normal = heart(false);
    killFinal(normal.sim, normal.inst, normal.pids);
    for (const pid of normal.pids) {
      expect(normal.sim.meta(pid)?.heroicMarks).toBe(0);
      expect(normal.sim.countItem(WYRMFALL_CORE_ITEM_ID, pid)).toBe(0);
    }
    const heroic = heart(true);
    const guardian = body(heroic.sim, heroic.inst, SMITH_HEART_GUARDIANS.heat);
    heroic.sim.ctx.handleDeath(guardian, heroic.sim.ctx.entities.get(heroic.pids[0]) as Entity);
    for (const pid of heroic.pids) expect(heroic.sim.meta(pid)?.heroicMarks).toBe(0);
  });

  it('mails an unsaved raider who entered but stood away, and pays no one on an uncredited kill', () => {
    const { sim, inst, pids } = heart(true);
    const mailed: [number, string, number][] = [];
    sim.ctx.mailHeroicMarks = (pid, itemId, count) => {
      mailed.push([pid, itemId, count]);
    };
    const metas = pids.map((pid) => sim.meta(pid) as NonNullable<ReturnType<Sim['meta']>>);
    const fresh = new Set(pids);
    payPerBossRaidHeroicFinale(sim.ctx, inst, SMITH_HEART_FINAL_BOSS, metas, fresh, [metas[0]]);
    expect(metas[0].heroicMarks).toBe(3);
    expect(metas[1].heroicMarks).toBe(0);
    expect(mailed).toEqual([[pids[1], HEROIC_MARK_CURRENCY_ID, 3]]);
    // No credited participant: nothing is paid, nothing is drawn.
    const before = sim.ctx.rng.next;
    let draws = 0;
    sim.ctx.rng.next = () => {
      draws++;
      return before.call(sim.ctx.rng);
    };
    payPerBossRaidHeroicFinale(sim.ctx, inst, SMITH_HEART_FINAL_BOSS, metas, fresh, []);
    expect(draws).toBe(0);
    expect(metas[0].heroicMarks).toBe(3);
  });
});

describe("the Smith's Heart Heroic deeds", () => {
  it('a Heroic kill earns the Heroic clear and, with nobody dead, the Unshattered title', () => {
    expect(FLAWLESS_TASKS[SMITH_HEART_FINAL_BOSS]).toBe(SMITH_HEART_TITLE_DEED);
    const { sim, inst, pids } = heart(true);
    killFinal(sim, inst, pids);
    sim.tick();
    for (const pid of pids) {
      const earned = sim.meta(pid)?.deedsEarned;
      expect(earned?.has(SMITH_HEART_HEROIC_DEED), `${pid}`).toBe(true);
      expect(earned?.has(SMITH_HEART_TITLE_DEED), `${pid}`).toBe(true);
    }
  });

  it('a raider dying during the fight keeps the title back; Normal pays neither', () => {
    const { sim, inst, pids } = heart(true);
    const boss = body(sim, inst, SMITH_HEART_FINAL_BOSS);
    const fallen = sim.ctx.entities.get(pids[1]) as Entity;
    fallen.pos = { x: boss.pos.x + 2, y: boss.pos.y, z: boss.pos.z };
    boss.threat.set(pids[0], 10);
    sim.ctx.handleDeath(fallen, boss);
    killFinal(sim, inst, [pids[0]]);
    sim.tick();
    expect(sim.meta(pids[0])?.deedsEarned.has(SMITH_HEART_HEROIC_DEED)).toBe(true);
    expect(sim.meta(pids[0])?.deedsEarned.has(SMITH_HEART_TITLE_DEED)).toBe(false);
    const normal = heart(false);
    killFinal(normal.sim, normal.inst, normal.pids);
    normal.sim.tick();
    for (const pid of normal.pids) {
      const earned = normal.sim.meta(pid)?.deedsEarned;
      expect(earned?.has(SMITH_HEART_HEROIC_DEED)).toBe(false);
      expect(earned?.has(SMITH_HEART_TITLE_DEED)).toBe(false);
    }
  });

  it('stays off the Discord feed while the raid is closed (hidden deeds never post)', () => {
    expect(discordFeedDeed(SMITH_HEART_TITLE_DEED)).toBeNull();
    expect(discordFeedDeed(SMITH_HEART_HEROIC_DEED)).toBeNull();
  });
});
