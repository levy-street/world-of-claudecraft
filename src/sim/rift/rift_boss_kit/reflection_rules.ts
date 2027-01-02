// PURE rules for Tholaris's Mirror of the Self (reflections.ts): which of a
// player's own attacks their reflection copies, how it fights with them, and
// how hard a player hits their own reflection. No SimContext, no rng: pinned
// by tests/rift_boss_kit_reflections.test.ts.

import type { AbilityDef, AbilityEffect } from '../../types';

/** The effect types that make an ability an ATTACK worth copying. */
const DAMAGE_EFFECTS: ReadonlySet<AbilityEffect['type']> = new Set([
  'directDamage',
  'weaponStrike',
  'weaponDamage',
  'chainDamage',
  'dot',
  'finisherDamage',
  'empoweredCone',
]);

/** Most attacks a reflection copies from its player's kit. */
export const REFLECTION_MAX_ATTACKS = 3;

/** One attack a reflection copies: the real ability's name and id (the
 *  combat log, cast bar and attack animation read them), its school, and
 *  whether it is a melee blow or a cast/shot at range. */
export interface ReflectionAttack {
  name: string;
  abilityId: string | null;
  school: AbilityDef['school'];
  melee: boolean;
  /** Seconds of cast bar before it lands (0 = instant). */
  castSec: number;
}

/** The slice of a known ability the pick reads (KnownAbility satisfies it). */
export interface ReflectionKitEntry {
  def: Pick<
    AbilityDef,
    | 'id'
    | 'name'
    | 'school'
    | 'range'
    | 'passive'
    | 'requiresTarget'
    | 'targetType'
    | 'targetMode'
    | 'learnLevel'
  >;
  castTime: number;
  effects: readonly Pick<AbilityEffect, 'type'>[];
}

/** An ability that hurts an enemy target: no passives, no heals or buffs, no
 *  ground-aimed area. */
export function isCopyableAttack(entry: ReflectionKitEntry): boolean {
  const d = entry.def;
  if (d.passive || !d.requiresTarget || d.targetMode === 'position') return false;
  if (d.targetType !== undefined && d.targetType !== 'enemy') return false;
  return entry.effects.some((e) => DAMAGE_EFFECTS.has(e.type));
}

/** The attacks a player's reflection copies, from their LIVE kit (so a
 *  healer's reflection still attacks, with their damage spells): the most
 *  advanced first (highest learn level, then id), at most
 *  REFLECTION_MAX_ATTACKS. Empty when the kit has no attack at all; the
 *  caller then falls back to `fallback`. Deterministic: no rng. */
export function reflectionAttacksFor(
  kit: readonly ReflectionKitEntry[],
  maxCastSec: number,
  fallback: ReflectionAttack,
): ReflectionAttack[] {
  const picks = kit
    .filter(isCopyableAttack)
    .sort(
      (a, b) =>
        b.def.learnLevel - a.def.learnLevel ||
        (a.def.id < b.def.id ? -1 : a.def.id > b.def.id ? 1 : 0),
    )
    .slice(0, REFLECTION_MAX_ATTACKS)
    .map(
      (k): ReflectionAttack => ({
        name: k.def.name,
        abilityId: k.def.id,
        school: k.def.school,
        melee: k.def.range <= 5,
        castSec: Math.max(0, Math.min(maxCastSec, k.castTime)),
      }),
    );
  return picks.length > 0 ? picks : [fallback];
}

/** A reflection fights in melee when most of what it copied is melee. */
export function reflectionFightsInMelee(attacks: readonly ReflectionAttack[]): boolean {
  const melee = attacks.filter((a) => a.melee).length;
  return melee * 2 >= attacks.length && melee > 0;
}

/** How hard `attackerId` hits the reflection of `ownerId`: `ownMult` on their
 *  own reflection while someone else is in the room to trade with, full
 *  damage otherwise (solo, or a teammate's reflection). */
export function reflectionHitMult(
  attackerId: number,
  ownerId: number,
  livingPlayers: number,
  ownMult: number,
): number {
  return attackerId === ownerId && livingPlayers > 1 ? ownMult : 1;
}

/** The damage multiplier on a copied attack: longer casts land harder (the
 *  cast bar is the tell). */
export function reflectionCastWeight(castSec: number, castBonus: number): number {
  return 1 + castBonus * castSec;
}

/** Seconds a copied bolt flies `dist` yards before it lands. */
export function reflectionTravelSec(dist: number, speed: number, maxSec: number): number {
  return Math.max(0, Math.min(maxSec, dist / Math.max(1e-6, speed)));
}

/** The next step of a reflection gliding toward its player: where it stands
 *  after `step` yards, stopping `reach` short of the player (never past). */
export function reflectionStep(
  from: { x: number; z: number },
  to: { x: number; z: number },
  reach: number,
  step: number,
): { x: number; z: number; moved: boolean } {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.hypot(dx, dz);
  if (d <= reach + 0.05) return { x: from.x, z: from.z, moved: false };
  const go = Math.min(step, d - reach);
  return { x: from.x + (dx / d) * go, z: from.z + (dz / d) * go, moved: true };
}

/** The stuck clock of a reflection walking to its player: back to 0 while it
 *  is in reach or gets at least `progress` yards nearer than its best, else
 *  it runs. `bestDist` is the nearest it has been since the clock last reset. */
export function reflectionStuckClock(
  clock: { stuck: number; bestDist: number },
  dist: number,
  inReach: boolean,
  progress: number,
  dt: number,
): { stuck: number; bestDist: number } {
  if (inReach || dist <= clock.bestDist - progress) return { stuck: 0, bestDist: dist };
  return { stuck: clock.stuck + dt, bestDist: clock.bestDist };
}
