// Descents for characters who are still leveling: who may enter, how enemies follow the
// party's level, the gentler start, abilities that shrink with their caster, and the
// Endless rewards that stop at the level cap. Drives a real offline Sim in both delves.

import { describe, expect, it } from 'vitest';
import { DELVE_VOTIVES } from '../src/sim/content/delves/votives';
import { RIFT_BOSS_IDS } from '../src/sim/content/rift/mobs';
import { BUILTIN_WORLD, DELVES, ITEMS, MOBS } from '../src/sim/data';
import { DESCENT_PLAIN_BAGS } from '../src/sim/delves/descent_bags';
import { descentGearCandidates, STARTER_GEAR } from '../src/sim/delves/descent_gear';
import { loadDescentJournal } from '../src/sim/delves/descent_journal';
import {
  abilityScale,
  applyAbilityScale,
  DESCENT_LEVELS,
  delveEntryLevel,
  descentEaseCut,
  descentEased,
  descentEaseUntil,
  endlessPayShare,
} from '../src/sim/delves/descent_levels';
import { descentEnemyLevel, stageDescentMob } from '../src/sim/delves/descent_mob';
import { votiveEligible } from '../src/sim/delves/votive_core';
import { createMob } from '../src/sim/entity';
import { updateBossMechanics } from '../src/sim/mob/boss_mechanics';
import { Sim } from '../src/sim/sim';
import type { DelveEntryMode, DelveRun, PlayerClass, WorldContent } from '../src/sim/types';
import { ALL_CLASSES, MAX_LEVEL } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import { descentTrackerView } from '../src/ui/hud/delve/descent_view';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const RELIQUARY = DELVES.collapsed_reliquary;
const LITANY = DELVES.drowned_litany;
const BOTH = [RELIQUARY, LITANY];

function makeSim(level: number, cls: PlayerClass = 'mage'): Sim {
  const sim = new Sim({ seed: 11, playerClass: cls, autoEquip: true, world: WORLD });
  if (level > 1) sim.setPlayerLevel(level);
  return sim;
}

function enter(sim: Sim, delveId: string, tier: string, mode: DelveEntryMode): DelveRun | null {
  const { x, z } = DELVES[delveId].doorPos;
  sim.player.pos = { x, y: terrainHeight(x, z, 42), z };
  sim.player.prevPos = { ...sim.player.pos };
  sim.enterDelveWithMode(delveId, tier, mode);
  return sim.delveRunForPlayer(sim.playerId);
}

const mobsOf = (sim: Sim, run: DelveRun) =>
  run.mobIds.map((id) => sim.entities.get(id)).filter((m) => m !== undefined);

function advance(sim: Sim, run: DelveRun): void {
  run.exitPortalOpen = true;
  (sim as any).advanceDelveModule(run);
}

/** Put a run on its first Endless fight. */
function goEndless(sim: Sim, run: DelveRun): void {
  run.floorIndex = run.floors.length - 1;
  run.completed = true;
  run.surfaceExitId = 1;
  sim.descentEndlessAccept();
  expect(run.endless).toBeTruthy();
  const here = () => run.floors[run.floorIndex];
  while (!here().endless || here().kind !== 'combat') advance(sim, run);
}

/** Kill everything standing; returns the floor's own report. */
function clearFloor(sim: Sim, run: DelveRun) {
  sim.drainEvents();
  const floor = run.floorIndex;
  const corpses = new Set<number>();
  for (let round = 0; round < 12 && !run.exitPortalOpen; round++) {
    for (const mob of mobsOf(sim, run)) {
      if (mob.dead) continue;
      corpses.add(mob.id);
      (sim as any).dealDamage(sim.player, mob, mob.maxHp + 1, false, 'fire', null, 'hit', true);
    }
    for (let i = 0; i < 40 && !run.exitPortalOpen; i++) sim.tick();
    sim.player.hp = sim.player.maxHp;
  }
  expect(run.floorIndex).toBe(floor);
  return [...corpses].map((id) => sim.entities.get(id)?.loot).filter((loot) => !!loot);
}

describe('who may enter', () => {
  it('opens a descent at level 1 in both delves, and its A and S ranks at level 9', () => {
    for (const delve of BOTH) {
      expect(delveEntryLevel(delve, 'descent', 'normal')).toBe(1);
      expect(delveEntryLevel(delve, 'descent', 'heroic')).toBe(9);
      for (const rank of ['rank_D', 'rank_C', 'rank_B']) {
        expect(enter(makeSim(1), delve.id, rank, 'descent')?.mode, `${delve.id} ${rank}`).toBe(
          'descent',
        );
      }
      expect(enter(makeSim(8), delve.id, 'rank_A', 'descent')).toBeNull();
      expect(enter(makeSim(9), delve.id, 'rank_S', 'descent')?.rank).toBe('S');
    }
  });

  it('keeps the delve level for a Standard run, the Daily and the Weekly', () => {
    for (const delve of BOTH) {
      for (const mode of ['standard', 'daily', 'weekly'] as const) {
        const tier = mode === 'standard' ? 'normal' : 'rank_D';
        expect(delveEntryLevel(delve, mode, 'normal')).toBe(delve.minLevel);
        expect(enter(makeSim(delve.minLevel - 1), delve.id, tier, mode), mode).toBeNull();
        expect(enter(makeSim(delve.minLevel), delve.id, tier, mode), mode).not.toBeNull();
      }
    }
  });
});

describe('enemies at the level of the party', () => {
  it('stand at the level of whoever opened the descent, from level 1', () => {
    for (const delve of BOTH) {
      for (const level of [1, 5, 20]) {
        const sim = makeSim(level);
        const run = enter(sim, delve.id, 'rank_D', 'descent')!;
        advance(sim, run);
        expect(mobsOf(sim, run).length).toBeGreaterThan(0);
        for (const mob of mobsOf(sim, run)) expect(mob.level, `${delve.id} ${level}`).toBe(level);
      }
    }
  });

  it('catch up with a level gained mid-run on the next rest floor, not before', () => {
    const sim = makeSim(9);
    const run = enter(sim, RELIQUARY.id, 'rank_S', 'descent')!;
    advance(sim, run);
    sim.setPlayerLevel(12);
    while (run.floors[run.floorIndex + 1].kind !== 'rest') {
      advance(sim, run);
      for (const mob of mobsOf(sim, run)) expect(mob.level).toBe(9);
    }
    advance(sim, run);
    expect(descentEnemyLevel(run)).toBe(12);
    advance(sim, run);
    for (const mob of mobsOf(sim, run)) expect(mob.level).toBe(12);
  });

  it('keep a level below the delve through a save', () => {
    const saved = { delveId: RELIQUARY.id, rank: 'D', seed: 5, floorIndex: 5, floorCount: 10 };
    const load = (levelLift: unknown) =>
      loadDescentJournal({ codex: {}, combos: [], saved: { ...saved, levelLift } })?.saved;
    expect(load(-6)?.levelLift).toBe(-6);
    expect(load(13)?.levelLift).toBe(13);
    expect(load('x')?.levelLift).toBe(0);
  });
});

describe('the gentler start', () => {
  it('fades out two levels short of the delve own level', () => {
    expect(BOTH.map(descentEaseUntil)).toEqual([5, 10]);
    for (const delve of BOTH) {
      const until = descentEaseUntil(delve);
      expect(descentEaseCut(delve, 1)).toBeCloseTo(DESCENT_LEVELS.easeCut);
      expect(descentEaseCut(delve, until - 1)).toBeGreaterThan(0);
      expect(descentEaseCut(delve, until)).toBe(0);
      expect([descentEased(delve, until - 1), descentEased(delve, until)]).toEqual([true, false]);
    }
  });

  it('keeps elites out of plain fights until then', () => {
    for (const delve of BOTH) {
      for (const [level, elites] of [
        [1, 0],
        [descentEaseUntil(delve), 1],
      ]) {
        const sim = makeSim(level);
        const run = enter(sim, delve.id, 'rank_D', 'descent')!;
        advance(sim, run);
        const found = mobsOf(sim, run).filter((m) => delve.elitePool.includes(m.templateId));
        expect(found.length, `${delve.id} ${level}`).toBe(elites);
      }
    }
  });
});

describe('abilities', () => {
  it('hit as written from their caster own level up, and less below it', () => {
    for (const id of [...RIFT_BOSS_IDS, ...RELIQUARY.bosses, ...LITANY.bosses]) {
      const tmpl = MOBS[id];
      expect(abilityScale(tmpl, tmpl.minLevel), id).toBe(1);
      expect(abilityScale(tmpl, MAX_LEVEL), id).toBe(1);
      const low = abilityScale(tmpl, 1);
      expect(low, id).toBeGreaterThan(0);
      expect(low, id).toBeLessThan(0.5);
      // The heaviest cast leaves a fresh character (about 100 health) standing.
      expect((tmpl.bigCast?.max ?? 0) * low, id).toBeLessThan(25);
    }
  });

  it('shrinks shields, poisons and bolts with the slams', () => {
    const at = (id: string, level: number) => {
      const mob = createMob(1, MOBS[id], level, { x: 0, y: 0, z: 0 });
      applyAbilityScale(mob, MOBS[id]);
      return mob;
    };
    const boss = at('rift_boss_frost', 1);
    expect(boss.mechanicDamageMult).toBeLessThan(0.5);
    expect(boss.mechanicHealMult).toBe(boss.mechanicDamageMult);
    expect(boss.onHitMult).toBe(boss.mechanicDamageMult);
    expect(at('reliquary_gravecall_hierophant', 1).rangedDamageMult).toBeLessThan(1);
    expect(at('rift_boss_frost', MAX_LEVEL).onHitMult).toBeUndefined();
  });
});

describe('gear for a new character', () => {
  it('has something to drop for every class from level 1', () => {
    for (const cls of ALL_CLASSES) {
      const ids = descentGearCandidates(cls, 1, 'uncommon');
      expect(ids.length, cls).toBeGreaterThan(1);
      expect(ids.some((id) => STARTER_GEAR.includes(id))).toBe(true);
    }
    for (const id of STARTER_GEAR) expect(ITEMS[id]?.slot, id).toBeDefined();
    const late = descentGearCandidates('warrior', 5, 'uncommon');
    expect(late.some((id) => STARTER_GEAR.includes(id))).toBe(false);
  });
});

describe('boss gold and caster gear', () => {
  it('pays a rift boss only the purse of the delve own boss, at every level', () => {
    const purse = (level: number, delveId: string) => {
      const sim = makeSim(level);
      const run = enter(sim, delveId, 'rank_S', 'descent')!;
      while (run.floors[run.floorIndex].kind !== 'boss') advance(sim, run);
      const boss = mobsOf(sim, run).find((m) => MOBS[m.templateId].boss)!;
      const table = MOBS[boss.templateId].loot.reduce((sum, l) => sum + (l.copper ?? 0), 0);
      return table * (boss.copperMult ?? 1);
    };
    for (const delve of BOTH) {
      const own = MOBS[delve.bosses[0]].loot.reduce((sum, l) => sum + (l.copper ?? 0), 0);
      expect(purse(9, delve.id), delve.id).toBeCloseTo(own * 18);
      expect(purse(MAX_LEVEL, delve.id), delve.id).toBeCloseTo(own * 18);
    }
  });

  it('gives Deacon Vandric one Ringer per wave below level 10, two from there', () => {
    for (const [level, perWave] of [
      [3, 1],
      [9, 1],
      [10, 2],
    ] as const) {
      const sim = makeSim(level);
      const run = enter(sim, RELIQUARY.id, 'rank_D', 'descent')!;
      while (run.floorIndex < run.floors.length - 1) advance(sim, run);
      const boss = mobsOf(sim, run).find((m) => m.templateId === 'deacon_varric')!;
      const before = run.mobIds.length;
      boss.hp = Math.floor(boss.maxHp * 0.5);
      updateBossMechanics(sim.ctx, boss);
      expect(run.mobIds.length - before, `level ${level}`).toBe(perWave);
      boss.hp = Math.floor(boss.maxHp * 0.2);
      updateBossMechanics(sim.ctx, boss);
      expect(run.mobIds.length - before, `level ${level}`).toBe(perWave * 2);
    }
  });

  it('pays that same purse for every rift boss, flagged a boss or not', () => {
    const sim = makeSim(6);
    const run = enter(sim, RELIQUARY.id, 'rank_D', 'descent')!;
    const table = (id: string) => MOBS[id].loot.reduce((sum, l) => sum + (l.copper ?? 0), 0);
    for (const id of RIFT_BOSS_IDS) {
      const boss = createMob(9_000_000, MOBS[id], 6, sim.player.pos);
      stageDescentMob(boss, run, null);
      expect(table(id) * boss.copperMult!, id).toBeLessThanOrEqual(table('deacon_varric') * 6 + 1);
    }
  });

  it('drops a caster no weapon without Intellect, at any level', () => {
    for (const cls of ['mage', 'priest', 'warlock'] as const) {
      let weapons = 0;
      for (let level = 1; level <= MAX_LEVEL; level++) {
        for (const quality of ['uncommon', 'rare'] as const) {
          for (const id of descentGearCandidates(cls, level, quality)) {
            if (ITEMS[id].slot !== 'mainhand') continue;
            weapons += 1;
            expect(ITEMS[id].stats?.int ?? 0, `${cls} ${level} ${id}`).toBeGreaterThan(0);
          }
        }
      }
      expect(weapons, cls).toBeGreaterThan(0);
    }
    expect(descentGearCandidates('rogue', 1, 'uncommon')).toContain('vale_carving_knife');
  });
});

describe('Endless pays the leveling only', () => {
  it('gives full XP below the cap and nothing at it', () => {
    expect(endlessPayShare(1)).toBe(1);
    expect(endlessPayShare(MAX_LEVEL - 1)).toBe(1);
    expect(endlessPayShare(MAX_LEVEL)).toBe(0);
  });

  it('pays XP and copper to a level 10, off the board', () => {
    const sim = makeSim(10);
    const run = enter(sim, RELIQUARY.id, 'rank_D', 'descent')!;
    goEndless(sim, run);
    const meta = sim.players.get(sim.playerId)!;
    const before = { xp: meta.xp, copper: meta.copper };
    const loot = clearFloor(sim, run);
    expect(meta.xp + (sim.player.level - 10) * 1e6).toBeGreaterThan(before.xp);
    expect(meta.copper).toBeGreaterThan(before.copper);
    expect(loot.some((l) => l.copper > 0)).toBe(true);
    for (const { itemId } of loot.flatMap((l) => l.items)) {
      expect(!!ITEMS[itemId]?.slot || DESCENT_PLAIN_BAGS.includes(itemId), itemId).toBe(true);
    }
    expect(meta.descentEndlessBests ?? {}).toEqual({});
    expect(sim.delveRun?.leveling).toBe(true);
  });

  it('banks no Marks on its elite and boss floors, and shows none', () => {
    const sim = makeSim(10);
    const run = enter(sim, RELIQUARY.id, 'rank_D', 'descent')!;
    goEndless(sim, run);
    run.eliteMarks[sim.playerId] = 1; // banked before the finish, which paid it
    for (const kind of ['elite', 'boss'] as const) {
      while (run.floors[run.floorIndex].kind !== kind) advance(sim, run);
      clearFloor(sim, run);
      expect(run.eliteMarks[sim.playerId], kind).toBe(1);
    }
    expect(descentTrackerView(sim.delveRun!, () => '').eliteMarksLine).toBeNull();
  });

  it('never offers a Pact that only pays Marks', () => {
    const offered = (endless: boolean) =>
      ['vot_gilded_wick', 'vot_lamplighters_purse', 'vot_golden_censer', 'vot_golden_hour'].filter(
        (id) => {
          expect(DELVE_VOTIVES[id], id).toBeDefined();
          return votiveEligible(id, 'mage', null, [], [], endless);
        },
      );
    expect(offered(false).length).toBe(4);
    expect(offered(true)).toEqual([]);
  });

  it('pays a level 20 nothing, on the board', () => {
    const sim = makeSim(MAX_LEVEL);
    const run = enter(sim, RELIQUARY.id, 'rank_D', 'descent')!;
    goEndless(sim, run);
    const meta = sim.players.get(sim.playerId)!;
    const before = { life: meta.lifetimeXp, copper: meta.copper };
    const loot = clearFloor(sim, run);
    expect({ life: meta.lifetimeXp, copper: meta.copper }).toEqual(before);
    expect(loot.every((l) => l.copper === 0 && l.items.length === 0)).toBe(true);
    expect(Object.values(meta.descentEndlessBests ?? {}).length).toBe(1);
  });
});
