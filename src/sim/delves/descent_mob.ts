// How a descent enemy is staged. A descent (delve or Daily, never a Standard run)
// spawns every enemy at the highest level in the party, read again on each rest
// floor (followPartyLevel), so nobody fights enemies above that and none falls behind. The levels the old rules added on top (the
// Heroic tier's bonus, one per DESCENT_TUNING.levelEvery floors of depth and one
// per ENDLESS_TUNING.levelEvery Endless floors) become health and damage instead:
//
//   level   the party's highest level, from 1 to MAX_LEVEL (descent_levels.ts)
//   steps   floor.levelBonus: tier bonus + depth levels + Endless levels
//   stats   health, weapon damage and mechanic damage x (1 + 5% per step)
//
// On top come the floor's depth scale, the Endless climb, and the descent stamp
// (copper multiplier and overall floor) that loot_roll.ts reads for every
// descent drop. Every delve spawn path goes through stageDescentMob, special
// rooms included (the Drowned Litany Baptistry waves, egg sacs and hatchlings).
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now.

import { weeklyTwist } from '../content/delves/descent_extras';
import { DESCENT_RANK_TUNING } from '../content/delves/escalation';
import { RIFT_BOSS_IDS } from '../content/rift/mobs';
import { DELVES, MOBS } from '../data';
import { applyEndlessScaling, descentTierCopperMult } from '../endless_descent';
import { type DelveFloorPlan, type DelveRun, type Entity, MAX_LEVEL } from '../types';
import { applyAbilityScale, descentEaseCut } from './descent_levels';
import { applyDelveFloorScaling, applyDelveStatAffixes, delveDepthAt } from './floor_plan';
import { applyPerilStats } from './perilous_path';

export const DESCENT_LEVEL_STEP = {
  /** Health and damage one former enemy level is worth (one level is ~4.7%). */
  pct: 0.05,
};

/** True for a run that follows the descent rules (Daily included). */
export function isDescentRun(run: DelveRun): boolean {
  return run.mode === 'descent';
}

/** Bring the enemies' level up to the party's: called on each rest floor. */
export function followPartyLevel(run: DelveRun, levels: readonly number[]): void {
  const delve = DELVES[run.delveId];
  if (!isDescentRun(run) || !delve || levels.length === 0) return;
  run.levelLift = Math.max(...levels) - delve.minLevel;
}

/** The level every enemy of this descent spawns at. */
export function descentEnemyLevel(run: DelveRun): number {
  const min = DELVES[run.delveId]?.minLevel ?? 1;
  return Math.max(1, Math.min(MAX_LEVEL, min + (run.levelLift ?? 0)));
}

/** Health and damage for `steps` levels a descent adds as stats, not levels. */
export function applyDescentLevelSteps(mob: Entity, steps: number): void {
  if (steps <= 0) return;
  const mult = 1 + DESCENT_LEVEL_STEP.pct * steps;
  mob.maxHp = Math.max(1, Math.round(mob.maxHp * mult));
  mob.hp = mob.maxHp;
  if (mob.weapon) {
    mob.weapon = {
      ...mob.weapon,
      min: Math.max(1, Math.round(mob.weapon.min * mult)),
      max: Math.max(1, Math.round(mob.weapon.max * mult)),
    };
  }
  mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * mult;
}

/** A descent rank's health and damage (negative: a D rank is weaker). */
export function applyDescentRankStats(mob: Entity, pct: number): void {
  if (pct === 0) return;
  const mult = Math.max(0.1, 1 + pct);
  mob.maxHp = Math.max(1, Math.round(mob.maxHp * mult));
  mob.hp = mob.maxHp;
  if (mob.weapon) {
    mob.weapon = {
      ...mob.weapon,
      min: Math.max(1, Math.round(mob.weapon.min * mult)),
      max: Math.max(1, Math.round(mob.weapon.max * mult)),
    };
  }
  mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * mult;
}

/** The level steps of the floor the run is on (tier, depth and Endless). */
export function descentLevelSteps(run: DelveRun, floor: DelveFloorPlan | null): number {
  if (floor) return floor.levelBonus;
  const tier = DELVES[run.delveId]?.tiers.find((t) => t.id === run.tierId);
  return tier?.enemyLevelBonus ?? 0;
}

/** The copper a template's own table drops, before any multiplier. */
function tableCopper(mobId: string | undefined): number {
  return (MOBS[mobId ?? '']?.loot ?? []).reduce((sum, entry) => sum + (entry.copper ?? 0), 0);
}

/** A rift boss carries a level 20 rift's gold. In a descent it pays the purse of the
 *  delve's own boss instead, at every level, so boss floors are no gold farm. */
function bossPurse(run: DelveRun, mob: Entity): number {
  const own = DELVES[run.delveId]?.bosses ?? [];
  // Not every rift boss template carries the boss flag (the Ritualist does not).
  const boss = MOBS[mob.templateId]?.boss || RIFT_BOSS_IDS.includes(mob.templateId);
  if (!boss || own.includes(mob.templateId)) return 1;
  const carried = tableCopper(mob.templateId);
  return carried > 0 ? Math.min(1, tableCopper(own[0]) / carried) : 1;
}

/**
 * Stage a freshly created descent mob (created at descentEnemyLevel): level
 * steps, depth scale, Endless climb and the loot stamp. A no-op outside a descent.
 */
export function stageDescentMob(mob: Entity, run: DelveRun, floor: DelveFloorPlan | null): void {
  if (!isDescentRun(run)) return;
  applyDescentLevelSteps(mob, descentLevelSteps(run, floor));
  if (run.rank) applyDescentRankStats(mob, DESCENT_RANK_TUNING[run.rank].statPct);
  applyDescentRankStats(mob, weeklyTwist(run.twist)?.enemyPct ?? 0);
  applyDelveFloorScaling(mob, floor?.scalePct ?? 0);
  if (floor?.endless) applyEndlessScaling(mob, floor.endless);
  applyPerilStats(mob, floor);
  const tmpl = MOBS[mob.templateId];
  applyDelveStatAffixes(mob, run.affixes, !!(tmpl?.elite || tmpl?.boss));
  if (tmpl) applyAbilityScale(mob, tmpl);
  if (tmpl?.elite || tmpl?.boss) {
    applyDescentRankStats(mob, -descentEaseCut(DELVES[run.delveId], mob.level));
  }
  mob.copperMult = descentTierCopperMult(run.tierId, run.rank) * bossPurse(run, mob);
  mob.descentFloor = delveDepthAt(run.floors, run.floorIndex);
  if (floor?.endless) mob.descentEndless = true;
}
