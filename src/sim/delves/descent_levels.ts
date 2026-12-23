// Who may enter a descent, and how it meets a character who is still leveling.
//
//   entry    a descent opens at level 1 on ranks D, C and B, and at level 9 on A and S,
//            in every delve. The Daily and the Weekly are races, so they keep the
//            delve's own level, as a Standard run does.
//   level    enemies follow the highest level in the party, read again on each rest
//            floor: a level gained mid-run is an edge until then, never for good
//   ease     until two levels short of the delve's own (5 in the Reliquary, 10 in the
//            Litany): no elite in a plain fight, no Nemesis, and elites and bosses up
//            to 40% weaker, less so with each level
//   kits     abilities deal the damage they were written for at the enemy's own
//            authored level; below it they shrink with its weapon
//   Endless  pays full XP, gear, a starter bag and copper, but only to a character
//            below MAX_LEVEL; nobody still leveling as they entered goes on the
//            Endless board
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import type { DelveDef, DelveEntryMode, Entity, MobTemplate } from '../types';
import { MAX_LEVEL } from '../types';

export const DESCENT_LEVELS = {
  /** The level a descent opens at, and the one its A and S ranks ask for. */
  entry: 1,
  highRankEntry: 9,
  /** A descent is eased until this many levels short of the delve's own. */
  easeShortOf: 2,
  /** Health and damage an elite or a boss loses at level 1, fading to nothing. */
  easeCut: 0.4,
  /** The share of a descent's XP an Endless floor pays a character still leveling. */
  endlessXpShare: 1,
} as const;

/** The level this run type asks for on this tier. */
export function delveEntryLevel(
  delve: Pick<DelveDef, 'minLevel' | 'tiers'>,
  mode: DelveEntryMode,
  tierId: string,
): number {
  const tierMin = delve.tiers.find((t) => t.id === tierId)?.minPlayerLevel;
  if (mode === 'descent' || mode === 'resume') {
    return tierMin ? DESCENT_LEVELS.highRankEntry : DESCENT_LEVELS.entry;
  }
  return Math.max(delve.minLevel, tierMin ?? 0);
}

/** The first level at which a descent of this delve is no longer eased. */
export function descentEaseUntil(delve: Pick<DelveDef, 'minLevel'>): number {
  return Math.max(1, delve.minLevel - DESCENT_LEVELS.easeShortOf);
}

/** True while a descent of this delve, its enemies at this level, is eased. */
export function descentEased(delve: Pick<DelveDef, 'minLevel'>, enemyLevel: number): boolean {
  return enemyLevel < descentEaseUntil(delve);
}

/** What an elite or a boss of this level loses of its health and damage. */
export function descentEaseCut(delve: Pick<DelveDef, 'minLevel'>, enemyLevel: number): number {
  const until = descentEaseUntil(delve);
  if (enemyLevel >= until) return 0;
  return (DESCENT_LEVELS.easeCut * (until - enemyLevel)) / (until - 1);
}

/** How hard an enemy's abilities hit at this level, against its own authored level: its
 *  weapon's curve, never above 1. */
export function abilityScale(
  tmpl: Pick<MobTemplate, 'dmgBase' | 'dmgPerLevel' | 'minLevel'>,
  level: number,
): number {
  if (level >= tmpl.minLevel) return 1;
  const at = (l: number): number => tmpl.dmgBase + tmpl.dmgPerLevel * (l - 1);
  return Math.min(1, Math.max(0.05, at(level) / Math.max(1, at(tmpl.minLevel))));
}

/** Shrink a low-level enemy's abilities: ground slams, casts and shields, what its hits
 *  leave behind, and a caster's bolts (which already grow a little with its level). */
export function applyAbilityScale(mob: Entity, tmpl: MobTemplate): void {
  const scale = abilityScale(tmpl, mob.level);
  if (scale === 1) return;
  mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * scale;
  mob.mechanicHealMult = (mob.mechanicHealMult ?? 1) * scale;
  mob.onHitMult = (mob.onHitMult ?? 1) * scale;
  const bolt = tmpl.petSpell;
  if (bolt) {
    // The bolt's own level curve (Sim.updateRangedPetAttack) is already in the roll.
    const own = (bolt.min + mob.level * 0.8) / (bolt.min + tmpl.minLevel * 0.8);
    mob.rangedDamageMult = (mob.rangedDamageMult ?? 1) * Math.min(1, scale / own);
  }
}

/** The share of a descent's XP an Endless floor pays at this level (0: nothing at all,
 *  loot and copper included). */
export function endlessPayShare(level: number): number {
  return level < MAX_LEVEL ? DESCENT_LEVELS.endlessXpShare : 0;
}
