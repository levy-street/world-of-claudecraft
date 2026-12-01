import {
  HEROIC_DUNGEON_TUNING,
  HEROIC_MOB_TUNING,
  type HeroicMobTuning,
  NORMAL_DUNGEON_TUNING,
  PER_BOSS_RAID_HEROIC_FINALES,
  SELF_TUNED_HEROIC_DUNGEON_IDS,
  SELF_TUNED_HEROIC_TRASH_TUNING,
  type SelfTunedHeroicTrashTuning,
} from '../content/dungeon_difficulty';
import { MOBS } from '../data';
import { IGNIVAR_LIFT_ROOM_ID } from '../ignivar_raid_ids';
import type { DungeonDifficulty, Entity, MobTemplate } from '../types';

export const HEROIC_DUNGEON_IDS = new Set([
  ...Object.keys(HEROIC_DUNGEON_TUNING),
  ...Object.keys(HEROIC_MOB_TUNING),
  IGNIVAR_LIFT_ROOM_ID,
  // Claimable on Heroic with no generic record: their fights own the tier
  // (heroicMobTuningFor finds nothing, so spawns stay the base templates,
  // except the trash a SELF_TUNED_HEROIC_TRASH_TUNING row names).
  ...SELF_TUNED_HEROIC_DUNGEON_IDS,
]);

function heroicMobTuningFor(dungeonId: string): HeroicMobTuning | undefined {
  return HEROIC_MOB_TUNING[dungeonId] ?? HEROIC_DUNGEON_TUNING[dungeonId];
}

/** A self-tuned raid's Heroic trash row, when it names this template (a boss
 *  body or an encounter's add is never named: those own their tier). */
function selfTunedHeroicTrashFor(
  dungeonId: string,
  templateId: string,
): SelfTunedHeroicTrashTuning | undefined {
  const row = SELF_TUNED_HEROIC_TRASH_TUNING[dungeonId];
  return row?.mobs.includes(templateId) ? row : undefined;
}

// Every heroic-instance mob that walks moves at least this fast (player
// RUN_SPEED is 7), so heroic pulls cannot be kited on foot; escapes need a
// sprint cooldown.
export const HEROIC_MIN_MOVE_SPEED = 8;

/** A template's heroic move speed. The floor lifts a slow walker; a template
 *  authored immobile (moveSpeed 0: an egg sac, a totem, a shackle, a rooted
 *  boss) stays immobile, or the floor would set it wandering and chasing. */
export function heroicMoveSpeed(templateMoveSpeed: number): number {
  if (templateMoveSpeed <= 0) return templateMoveSpeed;
  return Math.max(templateMoveSpeed, HEROIC_MIN_MOVE_SPEED);
}

/** The final boss of an instance with one (its heroic tuning row's, else a per-boss raid's
 *  finale, the Smith's Heart's Ashgrand), or undefined. Difficulty-agnostic. */
export function finalBossIdFor(dungeonId: string): string | undefined {
  return (
    HEROIC_DUNGEON_TUNING[dungeonId]?.finalBossId ??
    PER_BOSS_RAID_HEROIC_FINALES[dungeonId]?.finalBossId
  );
}

export function claimDifficultyForDungeon(
  dungeonId: string,
  selected: DungeonDifficulty,
): DungeonDifficulty {
  return selected === 'heroic' && HEROIC_DUNGEON_IDS.has(dungeonId) ? 'heroic' : 'normal';
}

// Boss-summoned add waves (spawnBossAdds passes { summonedAdd: true }) swing
// at the tuning table's addDamageMultiplier, which is LARGER than the trash
// value where a boss summons (summoned adds are non-elite, so landing the
// same per-swing floor needs a bigger factor); everything else, including the
// spawn-list guards flanking a boss, uses the dungeon-wide damageMultiplier
// unless the mob has a damageMultiplierByMob override.
export interface HeroicSpawnRole {
  summonedAdd?: boolean;
}

export function mobTemplateForDungeonDifficulty(
  template: MobTemplate,
  dungeonId: string,
  difficulty: DungeonDifficulty,
  role?: HeroicSpawnRole,
): MobTemplate {
  if (difficulty !== 'heroic') {
    // Normal retunes are per mob (see NORMAL_DUNGEON_TUNING); a dungeon with
    // no record, or a mob with no factor, spawns from the raw base template.
    // NOTE for the next normal-tuning author: a mob absent from the per-mob
    // map still gets the health multiplier here but NO mechanic stamping in
    // applyDungeonMobTuning below, so every mechanic-bearing or healing mob
    // the dungeon can spawn must be listed (the coverage tests in
    // tests/gravewyrm_normal_tuning.test.ts pin this for the Sanctum).
    const normal = NORMAL_DUNGEON_TUNING[dungeonId];
    if (!normal) return template;
    const dmgMult = normal.damageMultiplierByMob[template.id] ?? 1;
    const hpMult = normal.healthMultiplierByMob?.[template.id] ?? normal.healthMultiplier;
    return {
      ...template,
      hpBase: template.hpBase * hpMult,
      hpPerLevel: template.hpPerLevel * hpMult,
      dmgBase: template.dmgBase * dmgMult,
      dmgPerLevel: template.dmgPerLevel * dmgMult,
    };
  }
  const tuning = heroicMobTuningFor(dungeonId);
  if (!tuning) {
    // A self-tuned raid: its named trash takes the raid's own Heroic step
    // (level and armor kept), every other template spawns as authored. A
    // keepAuthoredSpeed template skips the move-speed floor.
    const trash = selfTunedHeroicTrashFor(dungeonId, template.id);
    if (!trash) return template;
    const keepSpeed = trash.keepAuthoredSpeed?.includes(template.id) ?? false;
    return {
      ...template,
      hpBase: template.hpBase * trash.healthMultiplier,
      hpPerLevel: template.hpPerLevel * trash.healthMultiplier,
      dmgBase: template.dmgBase * trash.damageMultiplier,
      dmgPerLevel: template.dmgPerLevel * trash.damageMultiplier,
      moveSpeed: keepSpeed ? template.moveSpeed : heroicMoveSpeed(template.moveSpeed),
    };
  }
  const dmgMult =
    tuning.damageMultiplierByMob?.[template.id] ??
    (role?.summonedAdd ? tuning.addDamageMultiplier : tuning.damageMultiplier);
  const hpMult = tuning.healthMultiplierByMob?.[template.id] ?? tuning.healthMultiplier;
  return {
    ...template,
    minLevel: tuning.level,
    maxLevel: tuning.level,
    hpBase: template.hpBase * hpMult,
    hpPerLevel: template.hpPerLevel * hpMult,
    dmgBase: template.dmgBase * dmgMult,
    dmgPerLevel: template.dmgPerLevel * dmgMult,
    armorPerLevel: template.armorPerLevel * tuning.armorMultiplier,
    moveSpeed: heroicMoveSpeed(template.moveSpeed),
  };
}

export function mobLevelForDungeonDifficulty(
  dungeonId: string,
  difficulty: DungeonDifficulty,
  rolledLevel: number,
): number {
  if (difficulty !== 'heroic') return rolledLevel;
  return heroicMobTuningFor(dungeonId)?.level ?? rolledLevel;
}

// Boss/support mechanic numbers (aoePulse, bigCast, stomp damage; mendAlly,
// wardAllies, stoneskin amounts) are read from the base MOBS table at FIRE
// time, not from the spawn-time transformed template, so the template
// multipliers above cannot reach them. Instead a tuned spawn (heroic, or a
// normal dungeon with a NORMAL_DUNGEON_TUNING record) carries these
// per-entity multipliers, applied at each fire site AFTER the rng draw (the
// draw count and order stay identical to an untuned spawn, which the parity
// gate pins). Boss-flagged mobs additionally become CC- and snare-immune on
// heroic (the entity-level twins of the template ccImmune/slowImmune flags,
// which are also base-table reads): heroic bosses can be neither controlled
// nor kited.
export function applyDungeonMobTuning(
  mob: Entity,
  dungeonId: string,
  difficulty: DungeonDifficulty,
  role?: HeroicSpawnRole,
): void {
  if (difficulty !== 'heroic') {
    // Normal retunes: the mob's own melee factor drives its mechanics too, so
    // an aoePulse/stomp keeps pace with the swing it lands between, unless the
    // tuning carries a mechanicDamageMultiplierByMob override (an avoidable
    // telegraphed mechanic priced independently of the tank-swing floor).
    // Heals from support mobs keep pace with the doubled health pool.
    const normal = NORMAL_DUNGEON_TUNING[dungeonId];
    const dmgMult = normal?.damageMultiplierByMob[mob.templateId];
    if (normal && dmgMult !== undefined) {
      mob.mechanicDamageMult = normal.mechanicDamageMultiplierByMob?.[mob.templateId] ?? dmgMult;
      mob.mechanicHealMult = normal.healthMultiplier;
      // A petSpell caster's nuke is rolled from the base table and cannot be
      // reached by the template transform (melee only) or by
      // mechanicDamageMult, so it takes its own factor or stays at 1.
      const ranged = normal.rangedDamageMultiplierByMob?.[mob.templateId];
      if (ranged !== undefined) mob.rangedDamageMult = ranged;
    }
    return;
  }
  const tuning = heroicMobTuningFor(dungeonId);
  if (!tuning) {
    // A self-tuned raid's named trash: its kit keeps pace with its swing.
    const trash = selfTunedHeroicTrashFor(dungeonId, mob.templateId);
    if (!trash) return;
    mob.mechanicDamageMult = trash.damageMultiplier;
    mob.mechanicHealMult = trash.healthMultiplier;
    return;
  }
  mob.mechanicDamageMult =
    tuning.mechanicDamageMultiplierByMob?.[mob.templateId] ??
    tuning.damageMultiplierByMob?.[mob.templateId] ??
    (role?.summonedAdd ? tuning.addDamageMultiplier : tuning.damageMultiplier);
  mob.mechanicHealMult = tuning.healthMultiplier;
  mob.mechanicBurnDamageMult = tuning.burnDamageMultiplierByMob?.[mob.templateId];
  if (MOBS[mob.templateId]?.boss) {
    mob.ccImmune = true;
    mob.slowImmune = true;
  }
  // Heroic-only anti-kite activation: a template that carries `charge` only
  // actually charges when its spawn is stamped here, so normal spawns of the
  // same template never charge (mob/charge.ts gates on the entity flag).
  if (MOBS[mob.templateId]?.charge) mob.chargeEnabled = true;
}
