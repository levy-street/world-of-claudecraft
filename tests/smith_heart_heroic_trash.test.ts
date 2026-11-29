// The Smith's Heart's Heroic trash (content/dungeon_difficulty.ts
// SELF_TUNED_HEROIC_TRASH_TUNING, applied by instances/difficulty.ts): on a
// Heroic claim the eight trash templates of the spawn list take health 1.29
// (the raid's own boss step), melee and kit 1.29 (the owner's decision of
// 2026-11-29: the damage step equals the health step) and the heroic
// move-speed floor (the Hammer Vein Warder exempt: it keeps its slow 4.2),
// Normal spawns them as authored, the boss bodies and every encounter add keep
// their own tier numbers (no double scale), and the claim draws exactly the
// rng it drew before (determinism).
import { describe, expect, it } from 'vitest';
import {
  SELF_TUNED_HEROIC_DUNGEON_IDS,
  SELF_TUNED_HEROIC_TRASH_TUNING,
} from '../src/sim/content/dungeon_difficulty';
import {
  SMITH_HEART_DUNGEON,
  SMITH_HEART_MOBS,
  SMITH_HEART_PLAYABLE,
} from '../src/sim/content/smith_heart';
import { BUILTIN_WORLD, DUNGEONS, MOBS } from '../src/sim/data';
import { BREATH_DIFFICULTY } from '../src/sim/encounters/smith_heart/breath_ids';
import { ISLE_MOBS } from '../src/sim/encounters/smith_heart/breath_isle_ids';
import { COUNCIL_DIFFICULTY } from '../src/sim/encounters/smith_heart/council_ids';
import { FINAL_DIFFICULTY } from '../src/sim/encounters/smith_heart/final_ids';
import { FINAL_ADD_MOBS } from '../src/sim/encounters/smith_heart/final_phase_ids';
import { HEAT_DIFFICULTY, HEAT_MOBS } from '../src/sim/encounters/smith_heart/heat_ids';
import { QUENCH_DIFFICULTY } from '../src/sim/encounters/smith_heart/quench_ids';
import {
  HEROIC_MIN_MOVE_SPEED,
  mobTemplateForDungeonDifficulty,
} from '../src/sim/instances/difficulty';
import { enterDungeon } from '../src/sim/instances/dungeons';
import { type InstanceSlot, Sim } from '../src/sim/sim';
import type { Entity, WorldContent } from '../src/sim/types';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const ROW = SELF_TUNED_HEROIC_TRASH_TUNING[SMITH_HEART_DUNGEON];
const SPAWNS = DUNGEONS[SMITH_HEART_DUNGEON].spawns;
const TRASH = [...new Set(SPAWNS.filter((s) => !MOBS[s.mobId].boss).map((s) => s.mobId))];
const BOSSES = [...new Set(SPAWNS.filter((s) => MOBS[s.mobId].boss).map((s) => s.mobId))];
const ENCOUNTER_ADDS = [
  ...Object.values(ISLE_MOBS),
  ...Object.values(HEAT_MOBS),
  ...Object.values(FINAL_ADD_MOBS),
];

function claim(heroic: boolean, seed = 7): { sim: Sim; inst: InstanceSlot; draws: number } {
  const sim = new Sim({
    seed,
    playerClass: 'warrior',
    noPlayer: true,
    world: WORLD,
    devCommands: true,
  });
  const pid = sim.addPlayer('warrior', 'Lead');
  if (heroic) sim.setDungeonDifficulty('heroic', pid);
  let draws = 0;
  sim.ctx.rng.setObserver(() => draws++);
  expect(enterDungeon(sim.ctx, SMITH_HEART_DUNGEON, pid, true)).toBe(true);
  sim.ctx.rng.setObserver(null);
  const inst = sim.ctx.instances.find(
    (i) => i.dungeonId === SMITH_HEART_DUNGEON && i.partyKey !== null,
  ) as InstanceSlot;
  return { sim, inst, draws };
}

function bodies(sim: Sim, inst: InstanceSlot): Entity[] {
  return inst.mobIds.slice(0, SPAWNS.length).map((id) => sim.ctx.entities.get(id) as Entity);
}

describe("the Smith's Heart Heroic trash row", () => {
  it('names exactly the spawn list trash: no boss body, no encounter add', () => {
    expect(SELF_TUNED_HEROIC_DUNGEON_IDS).toContain(SMITH_HEART_DUNGEON);
    expect(Object.keys(SELF_TUNED_HEROIC_TRASH_TUNING)).toEqual([SMITH_HEART_DUNGEON]);
    expect([...ROW.mobs].sort()).toEqual([...TRASH].sort());
    expect(TRASH).toHaveLength(8);
    for (const id of [...BOSSES, ...ENCOUNTER_ADDS]) {
      expect(SMITH_HEART_MOBS[id], id).toBeTruthy();
      expect(ROW.mobs, id).not.toContain(id);
    }
    // No encounter add is a spawn-list template either (the row's ids are
    // spawned by the claim alone).
    for (const id of ENCOUNTER_ADDS)
      expect(
        SPAWNS.some((s) => s.mobId === id),
        id,
      ).toBe(false);
  });

  it("derives its health from the raid's boss steps; its damage equals the health step", () => {
    const rows = [
      BREATH_DIFFICULTY,
      COUNCIL_DIFFICULTY,
      HEAT_DIFFICULTY,
      QUENCH_DIFFICULTY,
      FINAL_DIFFICULTY,
    ];
    const health = rows.map((r) => r.heroic.healthMult / r.normal.healthMult);
    expect(health.reduce((a, b) => a + b, 0) / health.length).toBeCloseTo(1.289, 3);
    expect(ROW.healthMultiplier).toBe(1.29);
    // The owner's decision of 2026-11-29: Heroic trash hits harder by the
    // same step it gains in health (no longer the bosses' swing ratio).
    expect(ROW.damageMultiplier).toBe(1.29);
    expect(ROW.damageMultiplier).toBe(ROW.healthMultiplier);
  });

  it('exempts only the Hammer Vein Warder from the heroic move-speed floor', () => {
    expect(ROW.keepAuthoredSpeed).toEqual(['heart_hammer_warder']);
    const hammer = MOBS.heart_hammer_warder;
    expect(hammer.moveSpeed).toBe(4.2);
    const tuned = mobTemplateForDungeonDifficulty(hammer, SMITH_HEART_DUNGEON, 'heroic');
    expect(tuned.moveSpeed).toBe(4.2);
    // Still on the Heroic health and damage step.
    expect(tuned.hpBase).toBeCloseTo(hammer.hpBase * ROW.healthMultiplier, 6);
    expect(tuned.dmgBase).toBeCloseTo(hammer.dmgBase * ROW.damageMultiplier, 6);
    // Every other trash template keeps the floor.
    for (const id of ROW.mobs.filter((m) => m !== 'heart_hammer_warder')) {
      const base = MOBS[id];
      const t = mobTemplateForDungeonDifficulty(base, SMITH_HEART_DUNGEON, 'heroic');
      expect(t.moveSpeed, id).toBe(Math.max(base.moveSpeed, HEROIC_MIN_MOVE_SPEED));
      expect(t.moveSpeed, id).toBeGreaterThanOrEqual(HEROIC_MIN_MOVE_SPEED);
    }
  });

  it('leaves every boss body and encounter add as authored on Heroic', () => {
    for (const id of [...BOSSES, ...ENCOUNTER_ADDS]) {
      const base = MOBS[id];
      expect(mobTemplateForDungeonDifficulty(base, SMITH_HEART_DUNGEON, 'heroic'), id).toBe(base);
      expect(
        mobTemplateForDungeonDifficulty(base, SMITH_HEART_DUNGEON, 'heroic', { summonedAdd: true }),
        id,
      ).toBe(base);
    }
  });

  it('scales the trash only within the Heart (the same template elsewhere is untouched)', () => {
    const base = MOBS.heart_ring_warder;
    expect(mobTemplateForDungeonDifficulty(base, 'hollow_crypt_unknown', 'heroic')).toBe(base);
    expect(mobTemplateForDungeonDifficulty(base, SMITH_HEART_DUNGEON, 'normal')).toBe(base);
  });
});

describe("a Heroic Smith's Heart claim's trash", () => {
  it('spawns tougher, harder hitting and on the heroic speed floor; Normal as authored', () => {
    const normal = claim(false);
    const heroic = claim(true);
    expect(normal.inst.difficulty).toBe('normal');
    expect(heroic.inst.difficulty).toBe('heroic');
    const n = bodies(normal.sim, normal.inst);
    const h = bodies(heroic.sim, heroic.inst);
    let trash = 0;
    SPAWNS.forEach((spawn, i) => {
      const t = MOBS[spawn.mobId];
      const a = n[i];
      const b = h[i];
      expect(a.templateId).toBe(spawn.mobId);
      expect(b.templateId).toBe(spawn.mobId);
      // Same level on both tiers: no level-22 lift.
      expect(b.level, spawn.mobId).toBe(a.level);
      expect(b.stats.armor, spawn.mobId).toBe(a.stats.armor);
      // Normal: the authored template, unstamped.
      expect(a.moveSpeed, spawn.mobId).toBe(t.moveSpeed);
      expect(a.mechanicDamageMult, spawn.mobId).toBeUndefined();
      if (t.boss) {
        // A boss body owns its tier (tier_health.ts, tier_swing.ts at the pull).
        expect(b.maxHp, spawn.mobId).toBe(a.maxHp);
        expect(b.weapon, spawn.mobId).toEqual(a.weapon);
        expect(b.moveSpeed, spawn.mobId).toBe(t.moveSpeed);
        expect(b.mechanicDamageMult, spawn.mobId).toBeUndefined();
        return;
      }
      trash++;
      expect(Math.abs(b.maxHp - a.maxHp * ROW.healthMultiplier), spawn.mobId).toBeLessThanOrEqual(
        1,
      );
      expect(b.maxHp).toBeGreaterThan(a.maxHp);
      const wa = a.weapon as { min: number; max: number };
      const wb = b.weapon as { min: number; max: number };
      expect(Math.abs(wb.min - wa.min * ROW.damageMultiplier), spawn.mobId).toBeLessThanOrEqual(1);
      expect(Math.abs(wb.max - wa.max * ROW.damageMultiplier), spawn.mobId).toBeLessThanOrEqual(1);
      expect(wb.max).toBeGreaterThan(wa.max);
      if (spawn.mobId === 'heart_hammer_warder') {
        // The slow stone keeps its authored pace (its run clip tops out near
        // 5 yd/s): exempt from the floor on Heroic.
        expect(b.moveSpeed, spawn.mobId).toBe(t.moveSpeed);
        expect(b.moveSpeed).toBeLessThan(HEROIC_MIN_MOVE_SPEED);
      } else {
        expect(b.moveSpeed, spawn.mobId).toBe(Math.max(t.moveSpeed, HEROIC_MIN_MOVE_SPEED));
        expect(b.moveSpeed).toBeGreaterThanOrEqual(HEROIC_MIN_MOVE_SPEED);
      }
      expect(b.mechanicDamageMult, spawn.mobId).toBe(ROW.damageMultiplier);
    });
    expect(trash).toBe(SPAWNS.filter((s) => !MOBS[s.mobId].boss).length);
  });

  it("scales a caller's bolt with its swing", () => {
    const { sim, inst } = claim(true);
    const caller = bodies(sim, inst).find((e) => e.templateId === 'heart_breath_caller');
    expect(MOBS.heart_breath_caller.trashKit?.bolt).toBeTruthy();
    expect(caller?.mechanicDamageMult).toBe(1.29);
  });

  it('draws the same rng as a Normal claim and reproduces from its seed', () => {
    const normal = claim(false, 11);
    const a = claim(true, 11);
    const b = claim(true, 11);
    expect(a.draws).toBe(normal.draws);
    expect(a.sim.ctx.rng.next()).toBe(normal.sim.ctx.rng.next());
    const pa = bodies(a.sim, a.inst).map((e) => [
      e.maxHp,
      e.weapon?.min,
      e.weapon?.max,
      e.moveSpeed,
    ]);
    const pb = bodies(b.sim, b.inst).map((e) => [
      e.maxHp,
      e.weapon?.min,
      e.weapon?.max,
      e.moveSpeed,
    ]);
    expect(pa).toEqual(pb);
  });

  it('keeps the raid behind its launch flag', () => {
    expect(SMITH_HEART_PLAYABLE).toBe(false);
  });
});
