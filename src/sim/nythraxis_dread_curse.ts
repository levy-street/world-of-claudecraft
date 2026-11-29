// Dread Curse: the Nythraxis tank-swap debuff, on BOTH difficulties.
//
// Two halves. The HIT: every NYTHRAXIS_DREAD_CURSE_EVERY seconds, if the aggro
// holder is inside the boss's melee reach, Nythraxis lands a max-hp shadow hit.
// The STACKS: the tank he is fighting gains one stack of Dread Curse for every
// TANK_SWAP_STACK_SECONDS of holding him, with no limit, and each stack raises
// the damage that tank takes FROM NYTHRAXIS (kind 'vuln_source', source-scoped,
// so the guards' hits are not amplified). The hit no longer adds a stack; it is
// amplified by the stacks like everything else he does. The stacking, the
// off-aggro drop and the swap call live in encounters/tank_swap_stacks.ts,
// shared with Ignivar; Heroic raises the hit and the per-stack bonus only.
//
// `src/sim`-pure: no rng, no wall clock, no DOM. The driver in
// encounters/nythraxis.ts owns the cadence timer and the held-time state.

import {
  TANK_SWAP_STACKS,
  type TankSwapAuraSpec,
  tankSwapAuraStacks,
} from './encounters/tank_swap_stacks';
import { mobEffectiveMeleeRange } from './mob/combat_profile';
import type { SimContext } from './sim_context';
import { type DungeonDifficulty, dist2d, type Entity } from './types';

export const NYTHRAXIS_DREAD_CURSE_AURA_ID = 'nythraxis_dread_curse';
export const NYTHRAXIS_DREAD_CURSE_CAST_ID = 'Dread Curse';
export const NYTHRAXIS_DREAD_CURSE_EVERY = 12;
export const NYTHRAXIS_DREAD_CURSE_HIT_MAX_HP_NORMAL = 0.25;
export const NYTHRAXIS_DREAD_CURSE_HIT_MAX_HP_HEROIC = 0.3;
export const NYTHRAXIS_DREAD_CURSE_PER_STACK_NORMAL = 0.35;
export const NYTHRAXIS_DREAD_CURSE_PER_STACK_HEROIC = 0.5;
/** The stack count at which the other tank must taunt (published to the guide). */
export const NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS = TANK_SWAP_STACKS;

export function nythraxisDreadCurseHitMaxHp(difficulty: DungeonDifficulty): number {
  return difficulty === 'heroic'
    ? NYTHRAXIS_DREAD_CURSE_HIT_MAX_HP_HEROIC
    : NYTHRAXIS_DREAD_CURSE_HIT_MAX_HP_NORMAL;
}

export function nythraxisDreadCursePerStack(difficulty: DungeonDifficulty): number {
  return difficulty === 'heroic'
    ? NYTHRAXIS_DREAD_CURSE_PER_STACK_HEROIC
    : NYTHRAXIS_DREAD_CURSE_PER_STACK_NORMAL;
}

/** The stack aura for this tier, as the shared held-time module applies it. */
export function nythraxisDreadCurseAuraSpec(difficulty: DungeonDifficulty): TankSwapAuraSpec {
  return {
    id: NYTHRAXIS_DREAD_CURSE_AURA_ID,
    name: NYTHRAXIS_DREAD_CURSE_CAST_ID,
    school: 'shadow',
    perStack: nythraxisDreadCursePerStack(difficulty),
    // The hit fraction rides the aura so the tooltip reads the tier's number.
    value2: nythraxisDreadCurseHitMaxHp(difficulty),
  };
}

/** Current Dread Curse stacks this boss has on the target (0 when none). */
export function nythraxisDreadCurseStacks(target: Entity, bossId: number): number {
  return tankSwapAuraStacks(target, NYTHRAXIS_DREAD_CURSE_AURA_ID, bossId);
}

export type DreadCurseOutcome = 'outOfReach' | 'applied';

/**
 * Land one Dread Curse hit on the aggro holder: the max-hp shadow hit, which
 * the holder's own stacks amplify. Returns 'outOfReach' when the target is
 * outside melee reach (the cadence re-arms and nothing lands, the same hold
 * Ignivar's Forge Strike applies).
 */
export function castNythraxisDreadCurse(
  ctx: SimContext,
  boss: Entity,
  target: Entity,
  difficulty: DungeonDifficulty,
): DreadCurseOutcome {
  if (dist2d(boss.pos, target.pos) > mobEffectiveMeleeRange(boss)) return 'outOfReach';
  // alreadyFinal: the redo's max-hp fractions follow the Ignivar / Varkhul
  // convention (Forge Strike, Maker's Brand), where the percentage IS the
  // mechanic and a damage-done debuff on the boss does not shrink it. The two
  // legacy Nythraxis sites (Soul Rend, Deathless Rage) keep their conditional
  // form because their normal-mode hits were never meant to be guaranteed.
  ctx.dealDamage(
    boss,
    target,
    Math.ceil(target.maxHp * nythraxisDreadCurseHitMaxHp(difficulty)),
    false,
    'shadow',
    NYTHRAXIS_DREAD_CURSE_CAST_ID,
    'hit',
    true,
    undefined,
    false,
    false,
    true,
  );
  ctx.emit({
    type: 'spellfx',
    sourceId: boss.id,
    targetId: target.id,
    school: 'shadow',
    fx: 'projectile',
  });
  return 'applied';
}

/**
 * Strip every live Dread Curse stack from `targets` (the driver drops the
 * held-time records alongside). The held clock already stops for as long as
 * the boss storms (the driver's `!storming` gate), but stacks a tank carries
 * into Bone Storm keep amplifying damage FROM Nythraxis (the aura's
 * `vuln_source` kind), which covers the storm's own whirl ticks and Bone
 * Slams: the raid cannot predict or react to the storm's hash-ranked charge
 * landing back on the raider who is still carrying stacks, so the two majors
 * overlapping could stack into a hit nobody can heal through. Called the
 * instant the storm begins, and when the encounter ends (a kill or a reset),
 * since the holder's aura has no timer of its own to run out.
 */
export function clearNythraxisDreadCurse(
  ctx: SimContext,
  boss: Entity,
  targets: Iterable<Entity>,
): void {
  for (const target of targets) {
    const held = target.auras.some(
      (aura) => aura.id === NYTHRAXIS_DREAD_CURSE_AURA_ID && aura.sourceId === boss.id,
    );
    if (!held) continue;
    target.auras = target.auras.filter(
      (aura) => !(aura.id === NYTHRAXIS_DREAD_CURSE_AURA_ID && aura.sourceId === boss.id),
    );
    ctx.emit({
      type: 'aura',
      targetId: target.id,
      name: NYTHRAXIS_DREAD_CURSE_CAST_ID,
      gained: false,
    });
  }
}
