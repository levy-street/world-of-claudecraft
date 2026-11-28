// The Smith's Heart's Heroic tier is reachable in play (the owner's call:
// "do everything the other raids have"): a Heroic selection claims a Heroic
// Heart through SELF_TUNED_HEROIC_DUNGEON_IDS (content/dungeon_difficulty.ts),
// which claims the tier WITHOUT the generic level-22 template transform, since
// every fight carries its own Heroic row (encounters/smith_heart tier_health.ts,
// tier_swing.ts and each fight's difficulty table). The per-boss Heroic lock
// strikes apart from the Normal one, nobody is ever stamped with a room-style
// `smith_heart:heroic` lock, and the dev tier switch still reaches Heroic on a
// Normal claim. Mythic stays dev-only.
import { describe, expect, it } from 'vitest';
import {
  HEROIC_DUNGEON_TUNING,
  HEROIC_MOB_TUNING,
  SELF_TUNED_HEROIC_DUNGEON_IDS,
} from '../src/sim/content/dungeon_difficulty';
import {
  SMITH_HEART_COUNCIL,
  SMITH_HEART_DUNGEON,
  SMITH_HEART_FINAL_BOSS,
  SMITH_HEART_GUARDIANS,
} from '../src/sim/content/smith_heart';
import { BUILTIN_WORLD, DUNGEONS, MOBS } from '../src/sim/data';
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
    // Every Heart template spawns as authored on Heroic: no level-22 lift, no
    // multipliers, no move-speed floor.
    for (const spawn of DUNGEONS[SMITH_HEART_DUNGEON].spawns) {
      const base = MOBS[spawn.mobId];
      expect(mobTemplateForDungeonDifficulty(base, SMITH_HEART_DUNGEON, 'heroic')).toBe(base);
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
