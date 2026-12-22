// Pick your path: the perilous passage on the rest floor after a boss. Which rule it
// carries is drawn from the run seed and the floor (never the shared ctx.rng), so a
// Daily shows every player the same doors. The choice travels as a shrine choice
// (descent.ts delveShrineChoose), so it needs no network command of its own.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { PERILS, type PerilDef } from '../content/delves/perilous_paths';
import { Rng } from '../rng';
import type { DelveFloorPlan, DelveRun, Entity } from '../types';

const PERIL_SALT = 0x6d00a5e1;
const PREFIX = 'path_';

/** The choice that keeps to the safe way. */
export const PATH_SAFE = `${PREFIX}safe`;

export function pathChoiceId(perilId: string): string {
  return `${PREFIX}${perilId}`;
}

/** True when these shrine choices are a perilous passage's. */
export function isPathOffer(choices: readonly string[] | null | undefined): boolean {
  return !!choices?.includes(PATH_SAFE);
}

/** The peril a path choice takes, or null (the safe way, or any other choice). */
export function perilOfChoice(choiceId: string): PerilDef | null {
  return choiceId.startsWith(PREFIX) ? (PERILS[choiceId.slice(PREFIX.length)] ?? null) : null;
}

export function perilOf(floor: DelveFloorPlan | null | undefined): PerilDef | null {
  return floor?.peril ? (PERILS[floor.peril] ?? null) : null;
}

/** A floor a peril covers: every fight on the way to the next boss, never the boss. */
function perilCovers(floor: DelveFloorPlan | undefined): boolean {
  return floor?.kind === 'combat' || floor?.kind === 'elite';
}

/** The party steps onto a floor: the peril it is under covers it, or ends at the boss. */
export function carryPeril(run: DelveRun): void {
  if (!run.peril) return;
  const floor = run.floors[run.floorIndex];
  if (floor && perilCovers(floor)) floor.peril = run.peril;
  else run.peril = undefined;
}

/** True on the last floor a peril covers: its offer pays for the whole way. */
export function perilEndsHere(run: DelveRun): boolean {
  return !!perilOf(run.floors[run.floorIndex]) && !perilCovers(run.floors[run.floorIndex + 1]);
}

/** The peril waiting past the current floor: only on a descent's rest floor that
 *  follows a boss, and only when a plain fight comes next. */
export function perilAhead(run: DelveRun): PerilDef | null {
  if (run.mode !== 'descent' || run.floorIndex <= 0) return null;
  if (run.floors[run.floorIndex]?.kind !== 'rest') return null;
  if (run.floors[run.floorIndex + 1]?.kind !== 'combat') return null;
  const ids = Object.keys(PERILS);
  const rng = new Rng((run.seed ^ PERIL_SALT ^ Math.imul(run.floorIndex + 1, 0x9e3779b1)) >>> 0);
  return PERILS[ids[rng.int(0, ids.length - 1)]];
}

/** The peril's extra health and damage on a freshly staged enemy. */
export function applyPerilStats(mob: Entity, floor: DelveFloorPlan | null | undefined): void {
  const peril = perilOf(floor);
  if (!peril) return;
  if (peril.healthPct) {
    mob.maxHp = Math.max(1, Math.round(mob.maxHp * (1 + peril.healthPct)));
    mob.hp = mob.maxHp;
  }
  if (peril.damagePct) {
    const mult = 1 + peril.damagePct;
    if (mob.weapon) {
      mob.weapon = {
        ...mob.weapon,
        min: Math.max(1, Math.round(mob.weapon.min * mult)),
        max: Math.max(1, Math.round(mob.weapon.max * mult)),
      };
    }
    mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * mult;
  }
}
