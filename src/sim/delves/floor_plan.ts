// The descent's floor plan and depth math (pure; docs/prd/delves-roguelike.md
// sections 4, 5.1 and 5.2). Everything here is a function of the delve record,
// the tier and the run seed, drawn from a run-local Rng stream, so the server,
// the offline world and a replay all stage the same descent, and building a
// plan never touches the shared sim draw order.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { DESCENT_TUNING } from '../content/delves/escalation';
import { RIFT_BOSS_IDS } from '../content/rift/mobs';
import { DELVE_AFFIXES, DELVE_MODULES } from '../data';
import { Rng } from '../rng';
import type { DelveDef, DelveFloorKind, DelveFloorPlan, Entity } from '../types';
import { isCursedRest } from './descent_extras';

/** Salt for the floor-plan stream (distinct from the module, spawn-set, affix,
 * Bountiful, rite and lock-board streams already derived from the run seed). */
const FLOOR_PLAN_SALT = 0x0f1a2b3c;
/** Salt for the affix plan, kept equal to the pre-descent affix roll so a
 * Heroic run's first affix for a given seed is unchanged. */
const AFFIX_SALT = 0x5a11c0de;
/** Salt for a boss floor's rift boss draw (its own stream, per floor). */
const DESCENT_BOSS_SALT = 0x0b055f17;

/** The rift boss a descent's boss floor stages: seeded per run and floor slot. */
export function descentFloorBoss(seed: number, slot: number): string | undefined {
  if (RIFT_BOSS_IDS.length === 0) return undefined;
  const rng = new Rng((seed ^ DESCENT_BOSS_SALT ^ Math.imul(slot + 1, 0x9e3779b1)) >>> 0);
  return RIFT_BOSS_IDS[rng.int(0, RIFT_BOSS_IDS.length - 1)];
}

// Affixes that actually have a sim hook; the plan only ever draws from these so
// a run never reveals an inert affix. (grave_tax / unstable_roof / cult_remnants
// keep their registry + UI entries and join once they are implemented.)
export const DELVE_IMPLEMENTED_AFFIXES = new Set<string>([
  'restless_graves',
  'bad_air',
  'candleblind',
  'high_water',
  'lively_choir',
  'belligerent_dead',
]);

/** An affix a plan may draw: one with a sim hook above, or a descent stat affix. */
export function isPlannableDelveAffix(id: string): boolean {
  return DELVE_IMPLEMENTED_AFFIXES.has(id) || !!DELVE_AFFIXES[id]?.stats;
}

/** The schedule a tier runs (unknown tiers fall back to Normal's). */
export function delveFloorSchedule(delve: DelveDef, tierId: string): DelveFloorKind[] {
  return delve.floorSchedule[tierId] ?? delve.floorSchedule.normal ?? ['finale'];
}

/** Flat enemy levels on a floor: the tier's bonus plus one per `levelEvery` floors. */
export function delveFloorLevelBonus(tierBonus: number, floorIndex: number): number {
  return tierBonus + Math.floor(Math.max(0, floorIndex) / DESCENT_TUNING.levelEvery);
}

/** Extra enemy health and weapon damage on a floor, as a fraction. */
export function delveFloorScalePct(floorIndex: number): number {
  return Math.round(Math.max(0, floorIndex) * DESCENT_TUNING.scalePerFloor * 1000) / 1000;
}

function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Stage a descent. Fight, elite and shrine floors deal modules from a shuffled
 * deck of the delve's pool (re-shuffled onto the end when it runs dry), so a
 * run sees every room before any repeats, and a module never appears twice in a
 * row. A `combatOnly` room (the Baptistry's scripted waves) only hosts a plain
 * fight. The finale is always the delve's authored finale module.
 */
export function buildDelveFloorPlan(
  delve: DelveDef,
  tierId: string,
  seed: number,
  /** A ranked descent drops the tier's level bonus: the rank's stats replace it. */
  ranked = false,
): DelveFloorPlan[] {
  const schedule = delveFloorSchedule(delve, tierId);
  const tier = delve.tiers.find((t) => t.id === tierId) ?? delve.tiers[0];
  const rng = new Rng((seed ^ FLOOR_PLAN_SALT) >>> 0);
  // The Litany Baptistry is a scripted set piece: a descent has no room mechanics.
  const pool = delve.modules.filter(
    (id) => id !== delve.finaleModuleId && id !== 'litany_baptistry',
  );
  let deck: string[] = shuffled(rng, pool);
  let prev: string | null = null;
  const deal = (kind: DelveFloorKind): string => {
    const allowed = (id: string): boolean =>
      id !== prev && (kind === 'combat' || !DELVE_MODULES[id]?.combatOnly);
    let at = deck.findIndex(allowed);
    if (at < 0) {
      deck = deck.concat(shuffled(rng, pool));
      at = deck.findIndex(allowed);
    }
    if (at < 0) return pool.find(allowed) ?? pool[0] ?? delve.finaleModuleId;
    return deck.splice(at, 1)[0];
  };
  const eliteMobId =
    delve.elitePool.length > 0
      ? delve.elitePool[rng.int(0, delve.elitePool.length - 1)]
      : undefined;
  return schedule.map((kind, i) => {
    const moduleId = kind === 'finale' ? delve.finaleModuleId : deal(kind);
    prev = moduleId;
    const plan: DelveFloorPlan = {
      kind,
      moduleId,
      levelBonus: delveFloorLevelBonus(ranked ? 0 : tier.enemyLevelBonus, i),
      scalePct: delveFloorScalePct(i),
    };
    if (kind === 'rest' && isCursedRest(seed, i)) plan.cursed = true;
    if (kind === 'elite' && eliteMobId) plan.eliteMobId = eliteMobId;
    if (kind === 'boss') {
      const bossMobId = descentFloorBoss(seed, i);
      if (bossMobId) plan.bossMobId = bossMobId;
    }
    return plan;
  });
}

/**
 * A Standard delve: the classic fixed run (the pre-descent module picker,
 * restored as its own mode). `moduleCount` rooms dealt from a shuffle of the
 * delve's pool, each a plain fight at the tier's level bonus with no depth
 * scaling, then the finale. No elite, no shrine. Seeded the way the old picker
 * was (Rng(seed), no salt), so a Standard seed deals the rooms it always did.
 */
export function buildStandardDelveFloorPlan(
  delve: DelveDef,
  tierId: string,
  seed: number,
): DelveFloorPlan[] {
  const tierIdx = delve.tiers.findIndex((t) => t.id === tierId);
  const tier = delve.tiers[tierIdx >= 0 ? tierIdx : 0];
  const count = delve.moduleCount[tierIdx >= 0 ? tierIdx : 0] ?? delve.moduleCount[0];
  const pool = delve.modules.filter((id) => id !== delve.finaleModuleId);
  const rooms = shuffled(new Rng(seed), pool).slice(0, count);
  return [...rooms, delve.finaleModuleId].map((moduleId) => ({
    kind: moduleId === delve.finaleModuleId ? 'finale' : 'combat',
    moduleId,
    levelBonus: tier.enemyLevelBonus,
    scalePct: 0,
  }));
}

/**
 * Every affix the run will reveal, in reveal order: the tier's starting affixes
 * first, then `affixesAfterElite` more that wake when the elite floor falls.
 * Drawn from the delve theme's implemented, non-blessing affixes only.
 */
export function buildDelveAffixPlan(
  delve: DelveDef,
  tierId: string,
  seed: number,
  descent = true,
  /** Affixes awake from the start (a ranked descent's); the tier's count otherwise. */
  startAffixes?: number,
): string[] {
  const tier = delve.tiers.find((t) => t.id === tierId) ?? delve.tiers[0];
  const count = Math.max(0, startAffixes ?? tier.affixCount) + DESCENT_TUNING.affixesAfterElite;
  // The stat affixes are a descent's alone: a Standard run keeps the classic pool.
  const pool = Object.values(DELVE_AFFIXES).filter(
    (a) =>
      !a.blessing &&
      (descent || !a.stats) &&
      a.themes.includes(delve.theme) &&
      isPlannableDelveAffix(a.id),
  );
  if (!pool.length || count <= 0) return [];
  const rng = new Rng(seed ^ AFFIX_SALT);
  return shuffled(rng, pool)
    .slice(0, Math.min(count, pool.length))
    .map((a) => a.id);
}

/** How many planned affixes are awake once `floorsCleared` floors have fallen. */
export function delveActiveAffixCount(
  delve: DelveDef,
  tierId: string,
  floors: readonly DelveFloorPlan[],
  floorsCleared: number,
  startAffixes?: number,
): number {
  const tier = delve.tiers.find((t) => t.id === tierId) ?? delve.tiers[0];
  let n = Math.max(0, startAffixes ?? tier.affixCount);
  for (let i = 0; i < Math.min(floorsCleared, floors.length); i++) {
    if (floors[i].kind === 'elite') n += DESCENT_TUNING.affixesAfterElite;
  }
  return n;
}

/** The descent depth of a floor (1-based): rest floors do not count. */
export function delveDepthAt(floors: readonly DelveFloorPlan[], floorIndex: number): number {
  let depth = 0;
  for (let i = 0; i <= floorIndex && i < floors.length; i++) {
    if (floors[i].kind !== 'rest') depth += 1;
  }
  return Math.max(1, depth);
}

/** Stamp the awake stat affixes on a freshly created descent mob (before addEntity). */
export function applyDelveStatAffixes(
  mob: Entity,
  affixIds: readonly string[],
  isBossOrElite: boolean,
): void {
  for (const id of affixIds) {
    const st = DELVE_AFFIXES[id]?.stats;
    if (!st) continue;
    if (st.targets === 'trash' && isBossOrElite) continue;
    if (st.targets === 'boss' && !isBossOrElite) continue;
    if (st.healthMult && st.healthMult !== 1) {
      mob.maxHp = Math.max(1, Math.round(mob.maxHp * st.healthMult));
      mob.hp = mob.maxHp;
    }
    if (st.damageMult && st.damageMult !== 1 && mob.weapon) {
      mob.weapon = {
        ...mob.weapon,
        min: Math.max(1, Math.round(mob.weapon.min * st.damageMult)),
        max: Math.max(1, Math.round(mob.weapon.max * st.damageMult)),
      };
    }
    if (st.moveSpeedMult && st.moveSpeedMult !== 1) mob.moveSpeed *= st.moveSpeedMult;
    if (st.mechanicDamageMult && st.mechanicDamageMult !== 1) {
      mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * st.mechanicDamageMult;
    }
  }
}

/** Apply a floor's depth scaling to a freshly created mob (health and weapon). */
export function applyDelveFloorScaling(mob: Entity, scalePct: number): void {
  if (scalePct <= 0) return;
  const mult = 1 + scalePct;
  mob.maxHp = Math.max(1, Math.round(mob.maxHp * mult));
  mob.hp = mob.maxHp;
  if (mob.weapon) {
    mob.weapon = {
      ...mob.weapon,
      min: Math.max(1, Math.round(mob.weapon.min * mult)),
      max: Math.max(1, Math.round(mob.weapon.max * mult)),
    };
  }
}
