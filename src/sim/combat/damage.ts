// Post-mitigation damage core, extracted from the Sim monolith (C1).
//
// This module owns the post-mitigation damage pipeline: dealDamage's amp/absorb/
// duel/fiesta/arena routing + death handoff, the two reactive hooks it drives
// (maybeFrenzyOnHit, reflectSpellWard), the death teardown (handleDeath), and the
// XP-grant chain (grantXp -> accrueLifetimeXp, whose tail marks the player dirty
// for the Book of Deeds tick-tail evaluator). It is the widest-coupled slice in
// the refactor, so it consumes a large slice of the SimContext seam.
//
// PRIME DIRECTIVE: this is a MOVE, not a rewrite. Every function below is the former
// `Sim` method verbatim, with `this.X` rewritten to `ctx.X` (the SimContext seam) or
// to a sibling function in this module. Statement order, branch order, and the
// in-place mutation (the refactor's immutability waiver) are preserved exactly so the
// parity gate's full-state trace AND rng draw-order log stay byte-identical. The ONLY
// rng draw in this slice is `ctx.rng.chance(fr.chance)` in maybeFrenzyOnHit, guarded
// by a non-carrier early bail BEFORE any rng touch; its global stream position must
// not move.
//
// Crit/dodge/miss/armor are resolved UPSTREAM (meleeSwing/rangedSwing, C5): dealDamage
// receives an already-mitigated integer. Parry and block resolve upstream in the
// shared melee hit tables; overkill is implicit via Math.max(0, hp - amount).
//
// `src/sim`-pure: no DOM/Three/render/ui/game/net imports, no Math.random/Date.now
// (enforced by tests/architecture.test.ts).

import { rollBossBuddyDrops } from '../buddy_drops';
import { MEMBERSHIP_XP_MULTIPLIER } from '../content/membership';
import { ABILITIES, DELVES, GROUP_XP_BONUS, ITEMS, MOBS } from '../data';
import * as deedsMod from '../deeds';
import { reflectionIgnoresHit } from '../encounters/drowned_temple/reflection_guard';
import { bastionWardHitPoints } from '../encounters/sunken_bastion/ward_hits';
import { recalcPlayerStats } from '../entity';
import { DAMAGE_IDLE_DESPAWN_MOB_IDS, DAMAGE_IDLE_DESPAWN_SECONDS } from '../entity_roster';
import { weaponHand } from '../equipment_rules';
import { emitIgnivarRaidNarrativeOnDeath } from '../ignivar_raid_lore';
import { recordExpeditionEncounterDeath } from '../instances/dungeon_expeditions';
import {
  claimedInstanceForMob,
  lockNormalDungeonResetOnBossKill,
  spawnBossExitPortal,
} from '../instances/dungeons';
import { isImmuneInPlace } from '../instances/instance_combat_hold';
import { awardQueueEncounter, recordQueueDamage } from '../instances/queue_participation';
import { earnedClaimLockout } from '../instances/raid_return';
import { isKillParticipant, killParticipationPos } from '../loot/kill_participation';
import { helperLootScaleFor, isHelperPaidKill, splitLootHelpers } from '../loot/locked_helper_loot';
import { membershipActive } from '../membership';
import { wearsMembershipArmour } from '../membership_armour';
import { perfectMembershipArmour } from '../membership_armour_progression';
import { isMembershipWeapon, membershipWeaponShape } from '../membership_weapon';
import { applyBossCorpseHold } from '../mob/boss_corpse_hold';
import { spawnWidowHatchlingOnEggDeath } from '../mob/egg_hatchling';
import { isEvadingWildMob } from '../mob/evade_immunity';
import { kitUseHoldsThroughHits } from '../mob/trash_kit/encounter_use';
import { oathShare } from '../mob/trash_kit/temple_choir';
import { effigyHideBypassed, noteEffigyBlow } from '../muster_effigy';
import { EFFIGY_WARD_AURA_ID } from '../muster_effigy_core';
import { creditMusterTrophyKill } from '../muster_trophy';
import {
  NYTHRAXIS_BONE_SPIKE_HIT_DAMAGE,
  nythraxisBoneSpikeWardHit,
} from '../nythraxis_bone_spike';
import { grantAbilityDevotion } from '../paladin_devotion';
import { isBuddyMob } from '../pet/buddy_ai';
import { snapshotPetOnOwnerDeath } from '../pet/pet_owner_revive';
import {
  recordCorpseHarvestDeath,
  releaseCorpseHarvest,
} from '../professions/corpse_harvest_session';
import {
  pvpDamageMultiplier,
  worldPvpOnOwnedPetDamaged,
  worldPvpOnPlayerDamaged,
  worldPvpOnPlayerDeath,
} from '../pvp';
import { worldPvpXpAmount } from '../pvp/world_pvp_rewards_rules';
import { referralArmourXpActive } from '../referral_armour';
import { emitReferralBossEvidence } from '../referral_evidence';
import { resolveRespawnSeconds } from '../respawn_policy';
import { aurasSurvivingDeath } from '../resurrection';
import { riftKitFinalHitCap, riftKitHitHook } from '../rift/rift_boss_kit/hit_hook';
import { computeCharacterModifiers } from '../set_bonus_mods';
import type { PlayerMeta } from '../sim';
import type { DamageResolution, SimContext } from '../sim_context';
import { addThreat, clearThreat, petCanSeeStealthedTarget } from '../threat';
import { creditDummyDrill } from '../tutorial/dummy_drill';
import type { DamageEventKind, Entity } from '../types';
import {
  berserkerCritDamage,
  dist2d,
  isConsuming,
  isNonSpellCast,
  MAX_LEVEL,
  mobXpValue,
  NYTHRAXIS_BOSS_ID,
  PARTY_XP_RANGE,
  rageFromDealing,
  rageFromTaking,
  rageGenAuraMult,
  STANCE_MASTERY_BATTLE_CRIT_DMG,
  STANCE_MASTERY_GUARDED_CUT,
  STANCE_MASTERY_GUARDED_HP_PCT,
  TITANS_GRIP_DMG_PENALTY,
  virtualLevel,
  xpForLevel,
} from '../types';
import { onWorldBossKilledForWeeklyQuests } from '../weekly_quests';
import { recordWeeklyBossKill } from '../weekly_rewards';
import { WORLD_BOSS_CORPSE_SECONDS, worldBossLootContributors } from '../world_boss';
import { emitAbsorbCredit } from './absorb_credit';
import {
  afflictionOnDeath,
  clearAfflictionState,
  hasAfflictionConsumePushbackImmunity,
  mitigateVicariousSuffering,
  onAfflictionDamage,
} from './affliction';
import { barrowstoneSave } from './balgath_trinkets';
import { isUnbreakableControlAura } from './cc';
import { stopChannelVisual } from './channel_visuals';
import { chronomancyConvertArcaneDamage, stripTemporalEchoes } from './chronomancy';
import {
  cleanupCraftedCollectionAuras,
  craftedPetDamageMultiplier,
  isCraftedCollectionAura,
  onCraftedCollectionDamage,
} from './crafted_collection_effects';
import { recordDamageTaken } from './damage_history';
import { destructionOnDeath } from './destruction';
import {
  cauterizeFireDamageMult,
  fireMageCauterize,
  igniteOnCrit,
  PERSONAL_BARRIER_IDS,
} from './fire_mage';
import { formAutoRageMult } from './form_swing';
import { clearFieldcraftState } from './hunter_fieldcraft';
import { lonelySoulDamageMult, lonelySoulPetFloor } from './hunter_lonely_soul';
import { clearPacklordState } from './hunter_packlord';
import {
  breakEnduringCourserBurst,
  clearHunterTalentState,
  courserGuiseDazeOnDamage,
} from './hunter_shared';
import {
  clearOssuaryMarks,
  despawnTemporaryNecromancyUndead,
  isTemporaryNecromancyUndead,
  markFuneralHarvestDamage,
  necromancyOnDeath,
  recordOssuaryMarkDamage,
} from './necromancy';
import { cleanupPaladinAegis } from './paladin_aegis';
import { stripBeaconOfLight } from './paladin_beacon';
import { protectionConsecrationDamageReduction } from './paladin_consecration';
import {
  answerDebtOfLight,
  DEBT_OF_LIGHT_DEVOTION,
  debtOfLightAura,
} from './paladin_debt_of_light';
import { clearRadiantResonanceReservation } from './paladin_radiant_resonance';
import { stripSunGodVerdicts } from './paladin_sun_verdict';
import { stripPaladinDevotionsFromSource } from './paladin_support';
import { masteredPaladinAuraValue } from './paladin_talents';
import { isValkyrsCallingAirborne } from './paladin_valkyrs_calling_state';
import { veilboundMarkDamageMultiplier } from './paladin_veilbound_march';
import { doctrineConvertDamage } from './priest/doctrine';
import { cleanupPriestState } from './priest/lifecycle';
import { shadowChoirDamage } from './priest/shadow_talents';
import {
  priestOnAuraEnded,
  priestOnShieldConsumed,
  priestOnVigilTriggered,
} from './priest/talents';
import { duskhymnChannelStopped, vespersEchoDamage, vespersOnEntityDeath } from './priest/vespers';
import { questGateBlocksDamage } from './quest_damage_gate';
import { foulPlayGuardsBreak } from './rogue_talents';
import { onHarvestDeath, tetherRedirect } from './sanctum_trinkets';
import { applySetProcs } from './set_procs';
import { clearSpiritmendCurrents, UNLEASH_WEAPON_GUARD_ID } from './shaman_spiritmend';
import { clearShamanTalentState, onShamanDamageTaken } from './shaman_talents';
import { elementalTranceManaFromDamage } from './shaman_warspirit';
import { fallDamageKeepsStealth } from './stealth_fall';
import { onDamageTaken, onShieldConsumed, onSpellCrit, resetProcState } from './talent_procs';
import { onTrinketDamage } from './trinkets';
import { emitRainOfFireStop } from './warlock_meteor_events';

// How long a slain mob's corpse persists (seconds) before it is cleared. Sole user
// is handleDeath, so the constant lives here with the death-domain code.
// Exported so the respawn policy's guard can check it against the zone tiers:
// updateMob defers an in-place respawn while a corpse is still lootable, so the
// effective delay is max(tier, this). See tests/respawn_policy.test.ts.
export const CORPSE_DURATION = 60;
// Self attack-speed buff a wounded frenzyOnHit mob gains; sole user maybeFrenzyOnHit.
const BLOOD_FRENZY_AURA_ID = 'blood_frenzy';
const VICTORY_RUSH_WINDOW = 20;
const PURSUIT_SPEED_DURATION = 6;
const BLOODBATH_DURATION = 8;
const BLOODBATH_MAX_STACKS = 5;

// Baseline uninterruptible casts and a resolved talent modifier can each block
// classic-era damage pushback. The resolved check is player-only and reads the
// same flat ability record as casting/tooltips; mobs fall back to authored defs.
function ignoresDamagePushback(ctx: SimContext, target: Entity, abilityId: string): boolean {
  return (
    abilityId === 'ghost_wolf' ||
    ABILITIES[abilityId]?.uninterruptible === true ||
    ctx.resolvedAbility(abilityId, target.id)?.damagePushbackImmune === true ||
    (abilityId === 'drain_life' && hasAfflictionConsumePushbackImmunity(target))
  );
}

export function dealDamage(
  ctx: SimContext,
  source: Entity | null,
  target: Entity,
  amount: number,
  crit: boolean,
  school: string,
  ability: string | null,
  kind: DamageEventKind,
  noRage = false,
  threatOpts?: { flat?: number; mult?: number },
  // Whether this is a DIRECT attack (auto-attack swing or a direct-hit spell) as
  // opposed to incidental damage (Lightning Shield/Thorns/spiked-hide reflect, DoT
  // ticks). Only direct damage may walk a mob's leash anchor; passive damage must
  // let the mob leash (evade home) so it can't be kited an unlimited distance.
  direct = true,
  attackAnimationStarted = false,
  // The amount is ALREADY fully source-modified (e.g. a Fiendlore share of damage the
  // owner already took): skip the source-output mods (Defensive Stance's own-damage cut,
  // Weakening Hex) so they are not applied a second time. Target-side amps, absorb, death,
  // and events still run so the redirected hit lands normally on the pet.
  alreadyFinal = false,
  // Stable content id for talent-proc filters. `ability` remains the display label.
  abilityId: string | null = null,
  // Whether this dealDamage call is one iteration of an AREA effect (an
  // aoeDamage/groundAoE fan-out) rather than a single-target hit. Only read by
  // the Chronomancy Temporal Echo conversion (combat/chronomancy.ts): area
  // Arcane damage converts to healing at a reduced rate. Defaults false, so
  // every single-target caller is unchanged and byte-identical.
  aoe = false,
  resolution?: DamageResolution,
  // Exact copies derive from HP already lost by another hit. They still respect
  // full immunities and lethal handling, but must not be mitigated, amplified,
  // absorbed, or redirected a second time.
  resolvedHpLoss = false,
): number {
  if (resolution) resolution.landedHpLoss = 0;
  if (resolvedHpLoss) alreadyFinal = true;
  // Provenance for proc accounting (crafted collections): a copy or redirect
  // share must never earn a second charge, but a ward-normalized ORIGINAL hit
  // below is still the player's own attack. Captured before the ward rule
  // turns on the modifier bypass, so the two decisions stay separate.
  const copiedHit = alreadyFinal;
  // The same split for the crit EFFECTS a resolved copy must not re-fire
  // (Ignition banking, spell-crit talent procs): an exact copy of a critical
  // (a Brand echo) already fired them on the original, so its copy is silent;
  // a ward-normalized hit is the player's own critical and still fires them,
  // rng draw included. Captured before the ward rule for the same reason.
  const copiedResolvedHit = resolvedHpLoss;
  if (target.dead) return 0;
  if (target.damageImmune) return 0;
  // A Tideglass Reflection never takes damage from the player it mirrors.
  if (reflectionIgnoresHit(source, target)) return 0;
  // Ranked-rift boss kits (rift/rift_boss_kit/hit_hook.ts): a Tholaris
  // reflection, Durgan's duel stamina, and the Rift/Champion's Fury scales.
  const kitAmount = riftKitHitHook(ctx, source, target, amount, school, direct, ability);
  if (kitAmount === null) return 0;
  amount = kitAmount;
  // A Nythraxis Bone Spike is a ward (nythraxis_bone_spike.ts): any player or
  // pet hit lands exactly one point, whatever it would have dealt, and the
  // spike's pool is its hit count. Resolved like an exact copy so no source
  // mod, target amp, absorb, or crit multiplier can move it off one; the
  // crit ROLL itself is kept, and the hit keeps its original-attack
  // provenance (copiedHit above), so proc accounting still sees the
  // player's own hit.
  if (nythraxisBoneSpikeWardHit(source, target)) {
    amount = NYTHRAXIS_BONE_SPIKE_HIT_DAMAGE;
    resolvedHpLoss = true;
    alreadyFinal = true;
  }
  // The Sunken Bastion's Iron Cage and Drowned Anchor are wards the same way
  // (encounters/sunken_bastion/ward_hits.ts): a fixed number of points a hit.
  const bastionWard = bastionWardHitPoints(source, target);
  if (bastionWard !== null) {
    amount = bastionWard;
    resolvedHpLoss = true;
    alreadyFinal = true;
  }
  // Quest-gated destructible (e.g. Broodmother eggs): only a player (or pet) whose
  // owner has the gating quest active/ready may harm it; other hits are a no-op.
  if (questGateBlocksDamage(ctx.players, source, target)) return 0;
  // A pet (an owned mob) cannot strike a stealthed enemy player, just as it
  // cannot see or acquire one (pet/pet_ai.ts). No proximity detection, unlike a
  // wild mob.
  if (
    source?.kind === 'mob' &&
    source.ownerId !== null &&
    target.kind === 'player' &&
    !petCanSeeStealthedTarget(target)
  )
    return 0;
  if (target.gm || target.devGod || (target.profilerInvulnerable && ctx.devCommands)) {
    // GMs, /dev god, and the profiler-only flag are invulnerable (every damage
    // path funnels here). The two dev-only modes still EMIT a zero-damage event:
    // the renderer keys attacker swing animations and FCT off damage events, so
    // a silent return would remove the combat presentation load being profiled.
    // Presentation only, no threat, procs, deed counters, or rng. Real GMs
    // (production, no devCommands) stay fully silent as before.
    if ((target.devGod || target.profilerInvulnerable) && ctx.devCommands && source) {
      ctx.emit({
        type: 'damage',
        sourceId: source.id,
        targetId: target.id,
        amount: 0,
        crit: false,
        school,
        ability,
        abilityId,
        kind,
        ...(attackAnimationStarted ? { attackAnimationStarted: true as const } : {}),
      });
    }
    return 0;
  }
  if (isValkyrsCallingAirborne(target)) return 0;
  // Ice Block (Cold Coffin): while encased in stasis the mage is FULLY immune to
  // damage (owner 2026-07-13), so nothing gets through until it is cancelled or
  // expires. Every damage path funnels here, so this covers melee, spells, and DoTs.
  if (target.auras.some((a) => a.kind === 'stasis')) return 0;
  // A wild mob that broke leash is in 'evade': it has dropped its hate table
  // and walks home without fighting back, healing to full only on arrival.
  // Classic mechanics make it immune while it retreats, so it can't be chipped
  // down or killed outright for a risk-free kill. Owned pets use pet AI, not
  // wild-mob leash recovery, and must not inherit this immunity from stale state.
  // Direct attacks report an Evade result (FCT word + combat log line); DoT and
  // reflect ticks stay silent so a dotted evader does not spam a word per tick.
  // The early return keeps every downstream effect off: no threat, no combat
  // entry, no stealth break, no tap. A mob holding in place inside an instance
  // is immune while stuck, then becomes attackable once it phases to its target.
  if (
    isEvadingWildMob(target) ||
    (target.kind === 'mob' && target.ownerId === null && isImmuneInPlace(target))
  ) {
    if (direct && source) {
      ctx.emit({
        type: 'damage',
        sourceId: source.id,
        targetId: target.id,
        amount: 0,
        crit: false,
        school,
        ability,
        abilityId,
        kind: 'evade',
      });
    }
    return 0;
  }
  amount = Math.max(0, amount);
  if (!resolvedHpLoss) amount = Math.round(amount * veilboundMarkDamageMultiplier(source, target));
  const attackAnimation = attackAnimationStarted ? { attackAnimationStarted: true as const } : {};

  // Cauterize (fire spec): +12% Fire damage to enemies while the caster is burning
  // (combat/fire_mage.ts). Returns 1x for everyone else and for the self-burn, so all
  // other damage is byte-identical.
  if (!alreadyFinal) amount = Math.round(amount * cauterizeFireDamageMult(source, target, school));

  // [dev] A god-mode player (/dev god) hits for 100x so a solo tester can chew
  // through raid bosses to inspect drops without one-shotting them past their phase
  // transitions. Gated on devCommands so it can never apply in production (where gm
  // marks real, non-fighting game masters). Draws no rng.
  if (!resolvedHpLoss && source?.devGod && source.kind === 'player' && ctx.devCommands)
    amount = Math.round(amount * 100);
  // Dev "smite" mode: a flagged player's hit one-shots any mob (overrides the
  // rolled amount before mitigation, so armor/absorb can't save the target). Only
  // the player's own damage, only vs mobs; never touches players/NPCs/PvP.
  if (source?.oneShot && source.kind === 'player' && target.kind === 'mob' && ctx.devCommands) {
    amount = target.maxHp * 1000 + 1_000_000;
  }

  // Master Armorer is a live equipment condition, not a stat baked at talent
  // recompute time. It applies to every school while the Arms warrior's current
  // mainhand is two-handed. Redirected already-final damage skips source output
  // modifiers so the same original hit cannot receive the mastery twice.
  if (!alreadyFinal && source?.kind === 'player' && source.id !== target.id && amount > 0) {
    const sourceMeta = ctx.players.get(source.id);
    const twoHandPct = sourceMeta ? ctx.playerMods(sourceMeta).global.masteryTwoHandDmgPct : 0;
    if (twoHandPct > 0 && sourceMeta) {
      const mainhandId = sourceMeta.equipment.mainhand;
      const base = mainhandId ? ITEMS[mainhandId] : undefined;
      const mainhand =
        base && !(isMembershipWeapon(base.id) && !source.membershipActive)
          ? membershipWeaponShape(base, sourceMeta.cls, sourceMeta.talents.spec)
          : undefined;
      if (mainhand?.kind === 'weapon' && weaponHand(mainhand) === 'twohand')
        amount = Math.round(amount * (1 + twoHandPct));
    }
  }

  // Defensive Stance, classic: deal 10% less, take 10% less (and +30% threat below)
  if (
    !alreadyFinal &&
    source &&
    source.id !== target.id &&
    source.auras.some((a) => a.kind === 'defensive_stance')
  ) {
    amount = Math.round(amount * 0.9);
  }
  if (
    !resolvedHpLoss &&
    source &&
    source.id !== target.id &&
    target.auras.some((a) => a.kind === 'defensive_stance')
  ) {
    amount = Math.round(amount * 0.9);
  }

  // Shield Wall ward: a big defensive cooldown, fraction less damage from any
  // source, any school, DoT ticks included. Non-stacking: the strongest ward wins.
  if (!resolvedHpLoss && amount > 0) {
    let ward = 0;
    for (const a of target.auras) if (a.kind === 'shield_wall') ward = Math.max(ward, a.value);
    if (ward > 0) amount = Math.round(amount * (1 - ward));
  }

  // Expose: a cracked-guard debuff amplifies the physical damage the victim
  // takes (from any attacker) until it expires. Armor is already applied at the
  // swing site, so this rides on top of the post-mitigation amount.
  if (!resolvedHpLoss && school === 'physical' && amount > 0) {
    let exposeMult = 1;
    for (const a of target.auras) if (a.kind === 'expose') exposeMult += a.value;
    if (exposeMult !== 1) amount = Math.round(amount * exposeMult);
  }

  // Spell Vulnerability: a `spellvuln` debuff amplifies all NON-physical (magic)
  // damage the victim takes from every attacker. Holy is excluded so healing-
  // school spells are untouched. Stacks additively across active debuffs and
  // lands before absorb shields, so a soaked hit still soaks the amplified total.
  if (!resolvedHpLoss && amount > 0 && school !== 'physical' && school !== 'holy') {
    let amp = 0;
    for (const a of target.auras) {
      if (a.kind === 'spellvuln') amp += a.value;
    }
    if (amp > 0) amount = Math.round(amount * (1 + amp));
  }

  // Curse of frailty: a cursed victim takes more damage from every source. The
  // offensive mirror of Defensive Stance's cut above. Multiple curses stack
  // additively (sum of amps) so layered curses can't multiply out of control.
  if (!resolvedHpLoss && amount > 0) {
    let vuln = 0;
    for (const a of target.auras) if (a.kind === 'vulnerability') vuln += a.value;
    if (vuln > 0) amount = Math.round(amount * (1 + vuln));
  }

  // Breachmaker only sharpens the originating Warrior's attacks. It must not
  // become a raid-wide vulnerability when another attacker hits the target.
  if (!resolvedHpLoss && source && amount > 0) {
    let sourceVulnerability = 0;
    for (const aura of target.auras) {
      if (aura.kind === 'vuln_source' && aura.sourceId === source.id) {
        sourceVulnerability += aura.value;
      }
    }
    if (sourceVulnerability > 0) {
      amount = Math.round(amount * (1 + sourceVulnerability));
    }
  }

  // Weakening Hex: a hexed source deals less damage (mirrors the healing cut in
  // applyHeal). Self-damage paths (source === target) are left untouched.
  if (!alreadyFinal && source && source.id !== target.id) {
    const hexMult = ctx.hexOutputMult(source);
    if (hexMult !== 1) amount = Math.round(amount * hexMult);
  }

  if (!alreadyFinal && source && source.id !== target.id && amount > 0) {
    cleanupCraftedCollectionAuras(ctx, source);
    let damageDone = 0;
    for (const aura of source.auras) {
      if (
        aura.kind === 'buff_dmg_done' ||
        aura.kind === 'bloodbath' ||
        aura.kind === 'buff_avatar' ||
        aura.kind === 'enrage'
      ) {
        damageDone += aura.value;
      } else if (aura.kind === 'sanguine') {
        damageDone += aura.value2 ?? 0;
      }
    }
    damageDone += craftedPetDamageMultiplier(ctx, source) - 1;
    if (damageDone !== 0) amount = Math.round(amount * Math.max(0, 1 + damageDone));
  }

  // Titan's Grip: dual-wielding with a two-hander in either hand pays a flat
  // physical-damage penalty (the WoW 3.1.0 model; TITANS_GRIP_DMG_PENALTY in
  // types.ts). Source-side and physical-only: whites, weapon strikes, and
  // physical dots all pay it; spells and incidental non-physical damage never do.
  if (
    !alreadyFinal &&
    source &&
    source.id !== target.id &&
    amount > 0 &&
    school === 'physical' &&
    source.titansGrip
  ) {
    amount = Math.round(amount * (1 - TITANS_GRIP_DMG_PENALTY));
  }

  if (!resolvedHpLoss && source && source.id !== target.id && amount > 0) {
    let reduction = protectionConsecrationDamageReduction(ctx.groundAoEs, target);
    for (const aura of target.auras) {
      if (aura.kind === 'buff_dr') {
        // The drill yard's plank hide lets through the blows of whoever put its lantern out
        // (muster_effigy.ts): a per-player window on one shared effigy.
        if (aura.id === EFFIGY_WARD_AURA_ID && effigyHideBypassed(ctx, source)) continue;
        reduction += masteredPaladinAuraValue(target, aura.id, aura.value);
      } else if (aura.kind === 'die_by_sword') reduction += aura.value;
    }
    if (reduction > 0) amount = Math.round(amount * Math.max(0, 1 - reduction));
  }

  if (!resolvedHpLoss && source && source.id !== target.id && amount > 0 && school === 'physical') {
    let reduction = 0;
    for (const aura of target.auras) {
      if (aura.kind === 'buff_dr_phys') reduction += aura.value;
    }
    if (reduction > 0) amount = Math.round(amount * Math.max(0, 1 - reduction));
  }

  // Pact Deepened: Fiendhide's magic reduction exists only while the authored
  // armor aura is active. Physical hits continue through the normal armor path.
  if (
    !resolvedHpLoss &&
    source &&
    source.id !== target.id &&
    amount > 0 &&
    school !== 'physical' &&
    target.kind === 'player' &&
    target.auras.some((aura) => aura.id === 'demon_skin' && aura.kind === 'buff_armor')
  ) {
    const targetMeta = ctx.players.get(target.id);
    const magicCut = targetMeta ? ctx.playerMods(targetMeta).global.warlockFiendhideMagicDrPct : 0;
    if (magicCut > 0) amount = Math.round(amount * Math.max(0, 1 - magicCut));
  }

  // Gloamveil Form (Shadowform): while in the form, the caster's SHADOW-school damage
  // is amplified (classic +15%). School-scoped so only shadow spells benefit, and a
  // source-output mod (skipped when the amount is already final, e.g. a redirect share).
  // Every shadow damage path (direct nuke, DoT tick, Mind Flay channel, AoE) funnels
  // here, so this one site covers them all; the boost is dynamic (it follows the form).
  if (!alreadyFinal && source && school === 'shadow' && amount > 0) {
    const form = source.auras.find((a) => a.kind === 'form_shadow');
    if (form) amount = Math.round(amount * (1 + form.value / 100));
  }

  // Lonely Soul (hunter choice row): a petless hunter deals 10% more damage.
  // Source-output, so the alreadyFinal guard keeps a redirect share clean.
  if (!alreadyFinal && source && source.id !== target.id && amount > 0) {
    const lonely = lonelySoulDamageMult(ctx, source);
    if (lonely !== 1) amount = Math.round(amount * lonely);
  }

  // Warded (mage choice row): the wearer takes barrierDrPct less damage while
  // their own personal barrier (an ice_barrier absorb aura) is up. Checked
  // target-side BEFORE absorb shields soak, so the cut stretches the barrier it
  // is anchored to. Draws no rng.
  if (
    !resolvedHpLoss &&
    source &&
    source.id !== target.id &&
    amount > 0 &&
    target.kind === 'player' &&
    target.auras.some((a) => a.kind === 'absorb' && PERSONAL_BARRIER_IDS.includes(a.id))
  ) {
    const wardedMeta = ctx.players.get(target.id);
    const wardedCut = wardedMeta ? ctx.playerMods(wardedMeta).global.barrierDrPct : 0;
    if (wardedCut > 0) amount = Math.round(amount * Math.max(0, 1 - wardedCut));
  }

  // "Find Weakness": a critvuln debuff makes the target's exposed flesh take
  // extra damage from CRITICAL hits only (any attacker, any school). Applied
  // after the defensive-stance reduction, before absorb shields soak it.
  if (!resolvedHpLoss && crit && amount > 0 && source && source.id !== target.id) {
    const bonus = ctx.critVulnBonus(target);
    if (bonus > 0) amount = Math.round(amount * (1 + bonus));
  }

  // Berserker Stance increases the resolved critical hit without changing how
  // that critical was rolled. The alreadyFinal guard keeps redirected damage
  // from applying the source-side bonus a second time.
  if (!alreadyFinal && crit && amount > 0 && source && source.id !== target.id) {
    const bonus = berserkerCritDamage(source);
    if (bonus > 0) amount = Math.round(amount * (1 + bonus));
  }

  if (
    !alreadyFinal &&
    crit &&
    amount > 0 &&
    ability !== null &&
    source &&
    source.id !== target.id &&
    source.auras.some((aura) => aura.kind === 'battle_stance')
  ) {
    const sourceMeta = ctx.players.get(source.id);
    if (sourceMeta && ctx.playerMods(sourceMeta).global.stanceMastery > 0) {
      amount = Math.round(amount * (1 + STANCE_MASTERY_BATTLE_CRIT_DMG));
    }
  }

  const sourcePlayer = ctx.pvpController(source);
  const targetPlayer = ctx.pvpController(target);

  // WARFARE applies to ALL hostile player-vs-player combat and never to PvE
  // (owner rule). Both sides resolve to the player who controls them, so a pet,
  // guardian or totem fights with its owner's Offense and takes hits with its
  // owner's Defense. Self-damage, friendly effects, and anything touching a mob
  // no player controls stay byte-identical. dealDamage receives post-mitigation
  // damage, so this deterministic step sits after the upstream armor/resist roll
  // and before absorb shields.
  if (
    !resolvedHpLoss &&
    amount > 0 &&
    source &&
    sourcePlayer &&
    targetPlayer &&
    sourcePlayer.id !== targetPlayer.id &&
    ctx.isHostileTo(source, target)
  ) {
    amount = Math.max(0, Math.round(amount * pvpDamageMultiplier(sourcePlayer, targetPlayer)));
  }

  if (
    !resolvedHpLoss &&
    source &&
    source.id !== target.id &&
    amount >= target.maxHp * STANCE_MASTERY_GUARDED_HP_PCT &&
    target.auras.some((aura) => aura.kind === 'defensive_stance')
  ) {
    const targetMeta = ctx.players.get(target.id);
    if (targetMeta && ctx.playerMods(targetMeta).global.stanceMastery > 0) {
      amount = Math.round(amount * (1 - STANCE_MASTERY_GUARDED_CUT));
    }
  }

  // Ranked-rift kit: a Tholaris reflection's collapse is capped on the FINAL
  // amount, after every target-side amp above (rift_boss_kit/hit_hook.ts).
  if (!resolvedHpLoss && amount > 0) amount = riftKitFinalHitCap(source, target, amount, ability);

  // Ignition (fire mage mastery, combat/fire_mage.ts): a Fire-school ABILITY
  // crit banks a stacking burn of the RESOLVED amount. Guards inside; a burn
  // tick carries crit=false so it can never re-ignite itself. Draws no rng.
  // An exact copy of a critical (copiedResolvedHit) banks nothing a second
  // time; a ward-normalized original critical still banks its one point.
  if (!copiedResolvedHit) igniteOnCrit(ctx, source, target, amount, crit, school, ability);

  // Debt of Light answers BEFORE the generic shields: it is a deliberately armed
  // single-hit answer, so it must be the thing that eats the blow the paladin
  // armed it for rather than whatever passive absorb happens to be worn. Its
  // return hit is queued and dealt after the incoming damage resolves, so the
  // attacker's own defenses apply to it normally and it can never recurse (the
  // aura is gone by then).
  let debtReturn: { attacker: Entity; amount: number } | null = null;

  // absorb shields soak damage first
  let totalAbsorbed = 0;
  if (!resolvedHpLoss && amount > 0) {
    const armed = debtOfLightAura(target);
    if (armed) {
      const answer = answerDebtOfLight(armed.value, amount, !!source && source.id !== target.id);
      if (answer && source) {
        amount -= answer.soaked;
        totalAbsorbed += answer.soaked;
        emitAbsorbCredit(ctx, armed, target, answer.soaked);
        target.auras.splice(target.auras.indexOf(armed), 1);
        ctx.emit({ type: 'aura', targetId: target.id, name: armed.name, gained: false });
        if (target.kind === 'player') grantAbilityDevotion(target, DEBT_OF_LIGHT_DEVOTION);
        if (answer.soaked > 0 && !source.dead) {
          debtReturn = { attacker: source, amount: answer.soaked };
        }
      }
    }
  }
  // Same `!resolvedHpLoss` guard as the Debt of Light block above: an amount that
  // is ALREADY an exact landed-HP-loss copy (the Ruinous Brand echo) has passed
  // through the target's absorbs once and must not be soaked a second time.
  if (!resolvedHpLoss && amount > 0) {
    cleanupCraftedCollectionAuras(ctx, target);
    for (let i = target.auras.length - 1; i >= 0 && amount > 0; i--) {
      const a = target.auras[i];
      if (a.kind !== 'absorb') continue;
      const soaked = Math.min(a.value, amount);
      a.value -= soaked;
      amount -= soaked;
      totalAbsorbed += soaked;
      emitAbsorbCredit(ctx, a, target, soaked);
      // Unleash Weapon protects against one damage event only. Any unused
      // protection falls away after that hit instead of behaving like a
      // conventional multi-hit absorb shield.
      if (a.id === UNLEASH_WEAPON_GUARD_ID) a.value = 0;
      if (a.value <= 0) {
        target.auras.splice(i, 1);
        ctx.emit({ type: 'aura', targetId: target.id, name: a.name, gained: false });
        // Talent procs listening for a fully consumed shield (deterministic).
        const shielder = ctx.entities.get(a.sourceId);
        if (
          shielder &&
          !shielder.dead &&
          shielder.kind === 'player' &&
          !isCraftedCollectionAura(a.id)
        ) {
          onShieldConsumed(ctx, shielder, a.id, target);
          priestOnShieldConsumed(ctx, shielder, a, target, source);
        }
      }
    }
  }

  if (!resolvedHpLoss && target.kind === 'player' && amount > 0) {
    const meta = ctx.players.get(target.id);
    if (meta?.cls === 'hunter') {
      breakEnduringCourserBurst(ctx, target);
      // Courser's Guise daze: taking real damage while the aspect (or its Pack
      // Rally form) is up halves the hunter's speed for 4s. Co-located here so it
      // shares the canonical hunter-damage-taken guards: post-absorb `amount > 0`
      // means a fully soaked hit never dazes, `!resolvedHpLoss` means a
      // pre-resolved damage share never re-dazes, and only hunters pay the scan.
      // Fall damage, drowning, and fatigue all route through dealDamage and so DO
      // daze (classic-accurate: fall damage dazing Cheetah is the famous case); an
      // incidental max-HP-buff HP clamp goes through recalcPlayerStats, never
      // dealDamage, so it does not.
      courserGuiseDazeOnDamage(ctx, target);
    }
    const share = meta ? ctx.playerMods(meta).global.petDmgSharePct : 0;
    const pet = share > 0 ? ctx.petOf(target.id) : null;
    if (pet && !pet.dead) {
      const petFloor = lonelySoulPetFloor(ctx, target, pet);
      const redirected = Math.min(
        amount,
        Math.round(amount * share),
        Math.max(0, pet.hp - petFloor),
      );
      if (redirected > 0) {
        amount -= redirected;
        ctx.dealDamage(
          source,
          pet,
          redirected,
          crit,
          school,
          ability,
          kind,
          noRage,
          threatOpts,
          direct,
          attackAnimationStarted,
          // The share is already fully source-modified: don't re-apply the source's
          // Defensive Stance cut / Weakening Hex to the pet's portion.
          true,
          abilityId,
          // Carry the AoE flag so a redirected slice of an area Arcane hit still
          // rates its Temporal Echo conversion at the area (15%) coefficient, not
          // the single-target 40%.
          aoe,
        );
      }
    }
  }

  // Affliction's active defensive resolves after ordinary absorbs and pet
  // sharing, so only damage that would reach health can be reduced/transferred.
  if (!resolvedHpLoss) {
    amount = mitigateVicariousSuffering(ctx, source, target, amount, abilityId);
    // Foreman's Last Link moves its share of what is left to the tether's
    // wearer (combat/sanctum_trinkets.ts).
    amount = tetherRedirect(ctx, source, target, amount, school, abilityId);
    // A heroic Drowned Temple singer under a guard's Moonset Oath passes a
    // share of the hit onto the guard (mob/trash_kit/temple_choir.ts).
    amount = oathShare(ctx, source, target, amount, school, ability, abilityId);
  }

  if (target.damageFloorHp !== undefined) {
    amount = Math.min(amount, Math.max(0, target.hp - target.damageFloorHp));
  }

  // Sacred Bulwark (Guardian Ward): an enemy lethal hit spends the ward, clamps
  // overkill to the health actually lost, and restores the wearer from the aura's
  // data value. The damage still falls through the shared tail below so combat,
  // counters, CC/stealth breaks, consumption, pushback, rage, and deeds all run.
  // Sourceless and self damage do not spend this enemy-hit defensive.
  let guardianWardRestore = 0;
  const guardianWardEnemyHit =
    source?.kind === 'mob' && source.ownerId === null
      ? source.hostile
      : !!source && ctx.isHostileTo(source, target);
  if (
    amount > 0 &&
    target.kind === 'player' &&
    source &&
    source.id !== target.id &&
    guardianWardEnemyHit &&
    target.hp - amount <= 0
  ) {
    const wardIdx = target.auras.findIndex((a) => a.kind === 'guardian_ward');
    if (wardIdx >= 0) {
      const ward = target.auras[wardIdx];
      target.auras.splice(wardIdx, 1);
      ctx.emit({ type: 'aura', targetId: target.id, name: ward.name, gained: false });
      amount = Math.max(0, target.hp);
      guardianWardRestore = Math.max(1, Math.round(target.maxHp * ward.value));
    }
  }

  // duels end at 1 hp, nobody dies. A duel that already ended earlier THIS
  // SAME tick (endDuel defers the ctx.duels delete to tick-tail, see
  // social/duel.ts) still matches here on purpose: a reciprocal lethal hit
  // against the other duelist, resolving later in the same tick, must be
  // clamped too instead of producing a real death on a simultaneous double-kill.
  // Keyed purely on lifetime (still live, or ended this very tick) rather than
  // `duel.state === 'active'`: state is never flipped when a duel ends, so an
  // ended entry that outlives its own tick (only reachable today via
  // Sim.removePlayer ending a duel outside a tick) would otherwise still clamp
  // for one extra tick.
  const duel = target.kind === 'player' ? ctx.duels.get(target.id) : undefined;
  if (
    guardianWardRestore === 0 &&
    duel &&
    (duel.endedTick === undefined || duel.endedTick === ctx.tickCount) &&
    sourcePlayer &&
    (sourcePlayer.id === duel.a || sourcePlayer.id === duel.b)
  ) {
    if (target.hp - amount < 1) {
      amount = Math.max(0, target.hp - 1);
      target.hp = 1;
      ctx.emit({
        type: 'damage',
        sourceId: source?.id ?? -1,
        targetId: target.id,
        amount,
        crit,
        school,
        ability,
        abilityId,
        kind,
        absorbed: totalAbsorbed || undefined,
        ...attackAnimation,
      });
      // The duel-terminal early return skips the shared tail below, including
      // the landed-hit session cancel: without this a duel-ending blow left
      // the loser fishing at 1 hp. Runs AFTER the damage emit so the event
      // order matches the tail (damage, then castStop). Unconditional on
      // kind and amount BY DESIGN: this arm only ever sees a landed 'hit' or
      // 'block' whose INCOMING amount was real (entering the clamp requires
      // amount >= hp >= 1 on a living target); the clamped EMITTED amount
      // can still be 0 when the loser already stood at exactly 1 hp, and
      // that blow landed too, so it cancels like any other. The tail's
      // self-hit exclusion is NOT
      // implied, because a duelist's own damage (the Cauterize burn carries
      // the caster's own id) can land the clamped blow, so it is restated
      // here. Spell casts keep the classic no-cancel (the tail's pushback
      // never applied to this terminal hit either).
      if (sourcePlayer.id !== target.id && isNonSpellCast(target.castingAbility)) {
        ctx.cancelCast(target);
      }
      // Book of Deeds: the clamped terminal hit counts (zero rng; the early
      // return skips the shared deed site and the session RewardCounters).
      if (resolution) resolution.landedHpLoss = amount;
      shadowChoirDamage(ctx, source, target, amount, school, copiedHit);
      if (source) deedsMod.onDamageDealtForDeeds(ctx, source, target, amount, crit, kind);
      ctx.endDuel(duel, sourcePlayer.id);
      return amount;
    }
  }

  // Fiesta takedowns score a point and put the victim on a (growing) respawn
  // timer instead of permanently eliminating them — the party never stops.
  const match = target.kind === 'player' ? ctx.arenaMatches.get(target.id) : undefined;
  // Fiesta lifesteal augment: heal the attacker for a slice of damage dealt.
  if (
    match?.fiesta &&
    match.state === 'active' &&
    sourcePlayer &&
    amount > 0 &&
    ctx.isArenaCrossTeam(match, sourcePlayer.id, target.id)
  ) {
    const ls = ctx.players.get(sourcePlayer.id)?.fiestaSpecial.lifestealPct ?? 0;
    if (ls > 0 && !sourcePlayer.dead && sourcePlayer.hp < sourcePlayer.maxHp) {
      const heal = Math.max(1, Math.round(amount * ls));
      sourcePlayer.hp = Math.min(sourcePlayer.maxHp, sourcePlayer.hp + heal);
      ctx.emit({ type: 'heal', targetId: sourcePlayer.id, amount: heal });
    }
  }
  if (
    guardianWardRestore === 0 &&
    match?.fiesta &&
    match.state === 'active' &&
    sourcePlayer &&
    ctx.isArenaCrossTeam(match, sourcePlayer.id, target.id)
  ) {
    if (target.hp - amount <= 0) {
      amount = Math.max(0, target.hp);
      target.hp = 0;
      ctx.emit({
        type: 'damage',
        sourceId: source?.id ?? -1,
        targetId: target.id,
        amount,
        crit,
        school,
        ability,
        abilityId,
        kind,
        absorbed: totalAbsorbed || undefined,
        ...attackAnimation,
      });
      // Book of Deeds: the clamped terminal hit counts (zero rng).
      if (resolution) resolution.landedHpLoss = amount;
      shadowChoirDamage(ctx, source, target, amount, school, copiedHit);
      if (source) deedsMod.onDamageDealtForDeeds(ctx, source, target, amount, crit, kind);
      ctx.fiestaTakedown(match, sourcePlayer.id, target);
      return amount;
    }
  }

  // Protect Yumi downs bench the victim on a flat respawn timer, like Fiesta:
  // never the permanent ranked elimination below. MUST stay above that arm.
  if (
    guardianWardRestore === 0 &&
    match?.yumi &&
    match.state === 'active' &&
    sourcePlayer &&
    ctx.isArenaCrossTeam(match, sourcePlayer.id, target.id)
  ) {
    if (target.hp - amount <= 0) {
      amount = Math.max(0, target.hp);
      target.hp = 0;
      ctx.emit({
        type: 'damage',
        sourceId: source?.id ?? -1,
        targetId: target.id,
        amount,
        crit,
        school,
        ability,
        abilityId,
        kind,
        ...attackAnimation,
      });
      // Book of Deeds: the clamped terminal hit counts (zero rng).
      if (resolution) resolution.landedHpLoss = amount;
      shadowChoirDamage(ctx, source, target, amount, school, copiedHit);
      if (source) deedsMod.onDamageDealtForDeeds(ctx, source, target, amount, crit, kind);
      ctx.yumiPlayerDown(match, target, sourcePlayer.id);
      return amount;
    }
  }

  // Ranked arena eliminations use normal death state so clients and combat
  // logic see a real 0 HP defeat. The return timer revives everyone after.
  if (
    guardianWardRestore === 0 &&
    match &&
    !match.fiesta &&
    !match.yumi &&
    match.state === 'active' &&
    sourcePlayer &&
    ctx.isArenaCrossTeam(match, sourcePlayer.id, target.id)
  ) {
    if (match.defeated.has(target.id)) return 0;
    if (target.hp - amount <= 0) {
      amount = Math.max(0, target.hp);
      target.hp = 0;
      ctx.emit({
        type: 'damage',
        sourceId: source?.id ?? -1,
        targetId: target.id,
        amount,
        crit,
        school,
        ability,
        abilityId,
        kind,
        absorbed: totalAbsorbed || undefined,
        ...attackAnimation,
      });
      // Book of Deeds: the clamped terminal hit counts (zero rng).
      if (resolution) resolution.landedHpLoss = amount;
      shadowChoirDamage(ctx, source, target, amount, school, copiedHit);
      if (source) deedsMod.onDamageDealtForDeeds(ctx, source, target, amount, crit, kind);
      recordOssuaryMarkDamage(source, target, amount, abilityId);
      markFuneralHarvestDamage(ctx, source, target, amount);
      match.defeated.add(target.id);
      handleDeath(ctx, target, source, ability);
      const loserTeam = ctx.arenaTeamOf(match, target.id);
      if (loserTeam && ctx.isArenaTeamWiped(match, loserTeam)) {
        ctx.endArenaMatch(match, loserTeam === 'A' ? 'B' : 'A', 'defeat');
      }
      return amount;
    }
  }

  // Cauterize (fire spec passive, combat/fire_mage.ts): the FIRST lethal hit heals the
  // mage to 25% max HP and sets them burning instead of killing them. Checked before
  // the generic cheat-death: on a save it negates the blow (returns 0), so the generic
  // save below sees a non-lethal amount and does not also fire.
  const cauterized = fireMageCauterize(ctx, target, amount);
  if (cauterized !== null) amount = cauterized;
  // Deterministic row talent: a lethal hit leaves the player at 1 HP, then
  // arms the authored internal cooldown. Ranked eliminations above remain
  // authoritative and intentionally bypass this world-combat save.
  if (target.kind === 'player' && amount >= target.hp && !target.dead) {
    const meta = ctx.players.get(target.id);
    const icd = meta ? ctx.playerMods(meta).global.cheatDeathIcd : 0;
    if (icd > 0) {
      if (!target.procState) target.procState = { counters: {}, icds: {} };
      if (target.procState.icds.cheat_death === undefined) {
        target.procState.icds.cheat_death = icd;
        amount = Math.max(0, target.hp - 1);
        ctx.emit({
          type: 'spellfx',
          sourceId: target.id,
          targetId: target.id,
          school: 'holy',
          fx: 'wardBloom',
        });
        ctx.emit({
          type: 'log',
          pid: target.id,
          text: 'A deathward saves you!',
          color: '#ffd100',
        });
      }
    }
  }

  // The Barrowstone Heart (combat/balgath_trinkets.ts): the last save asked, so every
  // class and talent save above gets its turn first. A lethal hit turns the wearer to
  // stone at 1 health instead. A guardian ward that already caught this blow has saved
  // the wearer, so the Heart is not spent on it.
  if (guardianWardRestore === 0) {
    const stoned = barrowstoneSave(ctx, target, amount);
    if (stoned !== null) amount = stoned;
  }

  // A Protect Yumi cat: the yumi module owns the clamp, the sudden-death
  // taken-multiplier, tiebreak bookkeeping, and win detection. Amps and
  // absorb shields already resolved above, so a shielded cat soaks first.
  if (target.kind === 'mob') {
    const ymatch = ctx.yumiCatMatches.get(target.id);
    if (ymatch) {
      const landedHpLoss = ctx.yumiCatDamaged(
        ymatch,
        source,
        target,
        amount,
        crit,
        school,
        ability,
        kind,
        attackAnimationStarted,
      );
      if (resolution) resolution.landedHpLoss = landedHpLoss;
      shadowChoirDamage(ctx, source, target, landedHpLoss, school, copiedHit);
      return landedHpLoss;
    }
  }

  const preHp = target.hp;
  target.hp = guardianWardRestore || Math.max(0, target.hp - amount);
  // Snapshot before reactive heals can restore health or nested damage can add loss.
  const craftedHpLoss = Math.max(0, preHp - target.hp);
  recordQueueDamage(ctx, source, target, craftedHpLoss);
  if (resolution) resolution.landedHpLoss = Math.max(0, preHp - target.hp);
  // Chronomancy Rewind (combat/damage_history.ts): log the REAL HP loss this player
  // just took, tagged by sim tick, so Rewind can restore a fraction of recent damage.
  // (preHp - target.hp) is post-mitigation and post-absorb by construction, so fully
  // absorbed / avoided / overkill damage never enters the history. Players only.
  if (target.kind === 'player') recordDamageTaken(target, preHp - target.hp, ctx.tickCount);
  ctx.emit({
    type: 'damage',
    sourceId: source?.id ?? -1,
    targetId: target.id,
    amount,
    crit,
    school,
    ability,
    abilityId,
    kind,
    absorbed: totalAbsorbed || undefined,
    ...attackAnimation,
  });
  if (guardianWardRestore > 0) {
    ctx.emit({ type: 'heal', targetId: target.id, amount: guardianWardRestore });
  }

  // Chronomancy Temporal Echo (combat/chronomancy.ts): siphon a fraction of the
  // caster's LANDED Arcane damage into the ally they marked. Uses (preHp -
  // target.hp), the amount that actually reduced health, so absorbed, avoided,
  // and overkill damage never fabricate healing. Draws no rng. Non-arcane damage
  // and non-player sources are filtered inside. The PvP-context early returns
  // above (duel/fiesta/arena) intentionally skip conversion (PRD 13.9 defers PvP
  // tuning to a later phase).
  chronomancyConvertArcaneDamage(ctx, source, preHp - target.hp, school, aoe, abilityId);
  shadowChoirDamage(ctx, source, target, craftedHpLoss, school, copiedHit);
  doctrineConvertDamage(ctx, source, preHp - target.hp, school, abilityId ?? null);
  vespersEchoDamage(ctx, source, target, preHp - target.hp, abilityId ?? null);
  onAfflictionDamage(ctx, source, target, preHp - target.hp);
  recordOssuaryMarkDamage(source, target, preHp - target.hp, abilityId);
  markFuneralHarvestDamage(ctx, source, target, preHp - target.hp);

  if (amount > 0) {
    if (target.kind === 'mob' && DAMAGE_IDLE_DESPAWN_MOB_IDS.has(target.templateId)) {
      target.damageIdleDespawnTimer = DAMAGE_IDLE_DESPAWN_SECONDS;
    }
    for (let i = target.auras.length - 1; i >= 0; i--) {
      const breakable = target.auras[i];
      if (breakable.breaksOnDamage && !isUnbreakableControlAura(breakable)) {
        // Foul Play (rogue row, docs/design/rogue-v029-class-design.md): the
        // caster's own dot ticks never break the caster's own incapacitate.
        if (foulPlayGuardsBreak(ctx, source, breakable.kind, breakable.sourceId, direct)) {
          continue;
        }
        if (breakable.breakThreshold !== undefined && breakable.breakThreshold > amount) {
          breakable.breakThreshold -= amount;
          continue;
        }
        // Fear family (G5): damage-scaled break chance instead of insta-break.
        // The rng draw happens only while such an aura is present, so builds
        // without the new fears keep their draw order untouched.
        if (
          breakable.breakChanceScale !== undefined &&
          target.maxHp > 0 &&
          !ctx.rng.chance(Math.min(1, amount / (breakable.breakChanceScale * target.maxHp)))
        ) {
          continue;
        }
        ctx.emit({
          type: 'aura',
          targetId: target.id,
          name: breakable.name,
          gained: false,
        });
        target.auras.splice(i, 1);
        priestOnAuraEnded(ctx, target, breakable);
      }
    }
  }

  // A proc echo fires once its carrier falls below the stored health fraction.
  // The heal is source-owned and consumes no RNG.
  if (amount > 0 && !target.dead && target.maxHp > 0) {
    for (let i = target.auras.length - 1; i >= 0; i--) {
      const aura = target.auras[i];
      if (aura.kind !== 'heal_echo') continue;
      if (target.hp >= target.maxHp * (aura.value2 ?? 0)) continue;
      target.auras.splice(i, 1);
      ctx.emit({ type: 'aura', targetId: target.id, name: aura.name, gained: false });
      const healer = ctx.entities.get(aura.sourceId);
      if (healer && !healer.dead) {
        const healed = ctx.applyHeal(healer, target, aura.value, aura.name);
        if (aura.id === 'seraphic_vigil') {
          priestOnVigilTriggered(ctx, healer, target, healed);
        }
        ctx.emit({
          type: 'spellfx',
          sourceId: aura.sourceId,
          targetId: target.id,
          school: aura.school,
          fx: 'echoBurst',
        });
      }
    }
  }

  // taking or dealing real damage breaks stealth (a fall leaves Stalk and the
  // rogue stealths up: combat/stealth_fall.ts)
  if (amount > 0) {
    if (!fallDamageKeepsStealth(source, target, ability)) ctx.breakStealth(target);
    if (source && source.id !== target.id) {
      ctx.breakStealth(source);
    }
  }

  if (source && source.id !== target.id) ctx.enterCombat(source, target);
  onCraftedCollectionDamage(ctx, source, target, craftedHpLoss, school, direct, copiedHit);
  if (!copiedHit) onTrinketDamage(ctx, source, target, craftedHpLoss, school, direct, ability);
  if (direct) ctx.refreshMobLeashFromAction(source, target);

  // classic threat: damage (and the ability's flat bonus) lands on the mob's
  // hate table, scaled by the attacker's stance/form modifiers
  if (
    source &&
    source.id !== target.id &&
    target.kind === 'mob' &&
    target.hostile &&
    (source.kind === 'player' || source.ownerId !== null)
  ) {
    const threat =
      (amount * (threatOpts?.mult ?? 1) + (threatOpts?.flat ?? 0)) * ctx.threatMod(source, school);
    addThreat(target, source.id, threat);
  }

  // Tap rights: the first player (or their pet) to damage a mob owns it. Classic-era
  // behavior for every mob, including rares: pet damage taps. A camper who
  // monopolizes a rare's tap through their pet alone does not deny anyone the kill
  // reward, because rares also track PERSONAL loot contribution (below, mirroring
  // world bosses): every player who lands a hit gets their own credit toward a
  // guaranteed quest drop regardless of who holds the tap, so tap rights only gate
  // who owns the corpse/party-loot roll, never who is credited for a personal
  // quest item.
  if (
    source &&
    target.kind === 'mob' &&
    target.hostile &&
    target.tappedById === null &&
    amount > 0
  ) {
    const sourcePid = source.kind === 'player' ? source.id : source.ownerId;
    const sourceMeta = sourcePid !== null ? ctx.players.get(sourcePid) : null;
    if (sourceMeta && !sourceMeta.leaving) target.tappedById = sourcePid;
  }

  // Personal-drop contributor roster: every player (or pet owner) who lands a hit on
  // a world boss OR a rare becomes a permanent loot contributor. Unlike the hate
  // table above, this set is NEVER pruned when they die, release their spirit, or
  // drop off threat, so a contributor who died still gets credit. Read at death by
  // worldBossLootContributors. Rares reuse this contributor tracking (not the
  // world-boss PERSONAL LOOT TABLE roll, just the roster) so a guaranteed personal
  // quest drop (a rare's `chance: 1` quest item, e.g. greyjaw_fang) can be credited
  // to every quest-needing contributor, not just whoever holds the tap. A rare has a
  // single camp spawn shared by the whole zone: without this, a camper's aggressive
  // pet re-tapping it the instant it respawns (petPickTarget's anti-AFK window,
  // pet/pet_ai.ts) would monopolize the guaranteed drop forever, and a passerby who
  // lands one hit to steal the tap back would also steal it from the player who
  // actually farmed the kill. Tracking contribution, not tap, closes both holes
  // without changing the classic pet-tap rule itself.
  if (
    source &&
    amount > 0 &&
    (MOBS[target.templateId]?.worldBoss || MOBS[target.templateId]?.rare)
  ) {
    const contributorId = source.kind === 'player' ? source.id : source.ownerId;
    if (contributorId !== null) target.bossDamagers.add(contributorId);
  }

  // Book of Deeds bookkeeping (pure state transitions, zero rng): the
  // persisted lifetime damage counters beside the session RewardCounters
  // below, plus encounter participant tracking for the roster tasks.
  if (source) deedsMod.onDamageDealtForDeeds(ctx, source, target, amount, crit, kind);
  // The hub dummy lesson (tutorial/dummy_drill.ts): one credit per blow that
  // actually lands on a training dummy. Zero rng.
  if (source && amount > 0) creditDummyDrill(ctx, source, target);
  // The muster's pike drill (muster_effigy.ts): a blow on the Straw Foreman while its
  // lantern is out for this player. Zero rng.
  noteEffigyBlow(ctx, source, target, amount, abilityId);

  // Thornhollow Fields assists: remember who softened a player before the blow
  // that finishes them. Only real damage on a live player counts, and the
  // battleground module owns every other rule (same match, opposing teams, the
  // assist window); this hub only reports the hit.
  if (source && amount > 0 && target.kind === 'player' && !target.dead) {
    ctx.bgOnPlayerDamaged(target, source);
    // World PvP assists: the same idea for a flagged victim in the open world
    // (src/sim/pvp/world_pvp.ts owns the flag, the pair, and the window rules).
    worldPvpOnPlayerDamaged(ctx, target, source);
  } else if (source && amount > 0 && target.kind === 'mob' && target.ownerId !== null) {
    // A hit on a player's PET marks an aggressor as a hit on the owner would.
    worldPvpOnOwnedPetDamaged(ctx, target, source);
  }

  if (source && source.kind === 'player' && source.id !== target.id) {
    const meta = ctx.players.get(source.id);
    if (meta) meta.counters.damageDealt += amount;
    // Elemental Trance (shaman Warspirit signature): the trance returns a
    // fifth of all damage dealt as mana. Deterministic, no rng, no events.
    elementalTranceManaFromDamage(ctx, source, amount);
    // Talent procs listening for spell crits (a chance trigger draws the
    // shared stream, talent_procs.ts). An exact copy of a critical
    // (copiedResolvedHit) fired them on the original and stays silent; a
    // ward-normalized original critical still fires them, so the draw order
    // matches any other landed critical.
    if (!copiedResolvedHit && crit && school !== 'physical' && ability) {
      onSpellCrit(ctx, source, abilityId, target);
    }
    if (source.resourceType === 'rage' && !noRage && school === 'physical' && !ability) {
      const isWarrior = meta?.cls === 'warrior';
      const seasonedCrit =
        isWarrior &&
        crit &&
        ctx.playerMods(meta).spec === 'arms' &&
        meta.known.some((known) => known.def.id === 'seasoned_soldier' && known.def.passive)
          ? 1.1
          : 1;
      // v0.27.1 rage fix: warriors are back on the shared classic 7.5x outgoing
      // scale (rageFromDealing). The talents-v2 era ran a warrior-only 9x mint
      // here, a hidden ~20% income buff that co-fed the fury overpower incident.
      const baseRage = rageFromDealing(amount, source.level);
      const talentMult = isWarrior ? 1 + ctx.playerMods(meta).global.autoRagePct : 1;
      // Bruin Form white swings mint double rage (combat/form_swing.ts): the
      // bear swings twice as fast for half the damage, so rage per second
      // doubles while white damage does not.
      source.resource = Math.min(
        source.maxResource,
        source.resource +
          baseRage *
            (isWarrior ? talentMult * rageGenAuraMult(source) * seasonedCrit : 1) *
            formAutoRageMult(source),
      );
    }
  }
  if (target.kind === 'player') {
    const meta = ctx.players.get(target.id);
    if (meta) meta.counters.damageTaken += amount;
    // Talent procs listening for big single hits (deterministic, ICD-gated).
    if (amount > 0 && !target.dead) {
      onDamageTaken(ctx, target, amount);
      onShamanDamageTaken(ctx, target, amount);
    }
    if (target.resourceType === 'rage' && source && source.id !== target.id) {
      const isWarrior = meta?.cls === 'warrior';
      const baseRage = isWarrior
        ? amount / Math.max(1, source.level)
        : rageFromTaking(amount, source.level);
      target.resource = Math.min(
        target.maxResource,
        target.resource + baseRage * (isWarrior ? rageGenAuraMult(target) : 1),
      );
    }
    if (isConsuming(target)) {
      target.eating = null;
      target.drinking = null;
    }
    if (target.sitting) target.sitting = false;
    // classic-era spell pushback: a landed hit delays the cast rather than
    // cancelling it (misses and fully absorbed hits don't push back)
    if (
      target.castingAbility &&
      source &&
      source.id !== target.id &&
      (amount > 0 || totalAbsorbed > 0) &&
      (kind === 'hit' || kind === 'block')
    ) {
      // A non-spell cast (fishing/gather) cancels outright instead of pushing
      // back, and the hit counts even when a shield soaked ALL of it or a
      // block took the edge off: a blocked swing still lands at least a
      // point of damage and still rolls its knockback rider, so it ends the
      // session exactly like a clean hit (miss/dodge/parry never reach this
      // arm at all). Spell pushback keeps the classic kind gate below: only
      // an unblocked, unabsorbed hit pushes a cast back, exactly as before
      // this arm widened. The Demon Heal channel is deliberately NOT folded
      // in: it takes the normal channel pushback below, as today. A G3 use
      // that holds through hits (the Remembrance Candle's draining relight,
      // mob/trash_kit/encounter_use.ts) is the one non-spell cast a hit spares.
      if (isNonSpellCast(target.castingAbility)) {
        if (!kitUseHoldsThroughHits(ctx, target)) ctx.cancelCast(target);
      } else if (
        amount > 0 &&
        kind === 'hit' &&
        !ignoresDamagePushback(ctx, target, target.castingAbility)
      ) {
        ctx.pushbackCast(target);
      }
    }
  }

  // Reactive "Frenzy": a wounded mob carrying frenzyOnHit may lash out faster.
  // Rolls only for mobs that actually carry the trait (the helper bails before
  // touching rng otherwise), so existing fixed-seed combat stays byte-identical.
  if (kind === 'hit' && amount > 0 && !target.dead && target.hp > 0) {
    maybeFrenzyOnHit(ctx, target, source);
  }
  reflectSpellWard(ctx, source, target, amount, kind, school);

  // Debt of Light's answer, once the incoming hit has fully resolved: the share of
  // what was soaked goes back to the attacker as Holy damage. The aura was
  // already removed when the blow was answered, so this can neither re-arm nor
  // recurse, and noRage keeps the return from feeding the paladin's own meters
  // a second time.
  if (debtReturn && !debtReturn.attacker.dead && debtReturn.amount > 0) {
    dealDamage(
      ctx,
      target,
      debtReturn.attacker,
      debtReturn.amount,
      false,
      'holy',
      'Debt of Light',
      'hit',
      true,
    );
  }

  if (target.hp <= 0) {
    // A fiesta fighter who somehow bottoms out via a non-takedown path (a
    // friendly DoT tail, self-damage) is benched, not killed — never let the
    // party-mode hp hit a permanent death + graveyard flow.
    const fmatch = target.kind === 'player' ? ctx.arenaMatches.get(target.id) : undefined;
    if (fmatch?.fiesta && fmatch.state === 'active' && !ctx.arenaIsDown(fmatch, target.id)) {
      ctx.fiestaDown(fmatch, target, null);
    } else if (fmatch?.yumi && fmatch.state === 'active' && !ctx.arenaIsDown(fmatch, target.id)) {
      // Same non-takedown bottom-out safety for Protect Yumi: bench, never
      // the permanent death + graveyard flow.
      ctx.yumiPlayerDown(fmatch, target, null);
    } else {
      handleDeath(ctx, target, source, ability);
    }
  }
  return amount;
}

// Reactive beast "Frenzy": when a mob with the frenzyOnHit trait is struck by a
// player (or their pet), it has a chance to fly into a blood frenzy and swing
// faster for a few seconds. Modelled as a refreshable buff_haste self-aura — the
// same primitive packFrenzy uses — so it rides the normal aura tick and snapshot
// wire with no new Entity field. The struck mob buffs ITSELF, so there is no
// recursion risk (the buff is not damage) and no player-facing debuff string.
function maybeFrenzyOnHit(ctx: SimContext, target: Entity, source: Entity | null): void {
  const fr = MOBS[target.templateId]?.frenzyOnHit;
  if (!fr) return; // non-carriers never reach rng — keeps determinism neutral
  if (target.kind !== 'mob' || !target.hostile || target.ownerId !== null) return;
  if (!source || source.id === target.id) return;
  const fromPlayer = source.kind === 'player' || source.ownerId !== null;
  if (!fromPlayer) return;
  if (!ctx.rng.chance(fr.chance)) return;
  const name = fr.name ?? 'Blood Frenzy';
  const existing = target.auras.find((a) => a.id === BLOOD_FRENZY_AURA_ID);
  if (existing) {
    existing.remaining = fr.duration; // refresh on each further wound; don't stack
    return;
  }
  target.auras.push({
    id: BLOOD_FRENZY_AURA_ID,
    name,
    kind: 'buff_haste',
    remaining: fr.duration,
    duration: fr.duration,
    value: fr.hasteMult,
    sourceId: target.id,
    school: 'physical',
  });
  ctx.emit({ type: 'aura', targetId: target.id, name, gained: true });
  ctx.emit({
    type: 'log',
    text: `${target.name} flies into a frenzy!`,
    color: '#ff8c00',
    entityId: target.id,
  });
  ctx.emit({
    type: 'spellfx',
    sourceId: target.id,
    targetId: target.id,
    school: 'physical',
    fx: 'nova',
  });
}

/**
 * Innate "warded" mobs reflect flat damage onto a caster whose SPELL connects
 * — the magic-school twin of melee thorns (which only punishes melee swings).
 * Fires for any non-physical hit the mob survives; the reflected blow is
 * mob-sourced, so it can never re-trigger a reflect (players carry no template).
 */
function reflectSpellWard(
  ctx: SimContext,
  source: Entity | null,
  target: Entity,
  amount: number,
  kind: DamageEventKind,
  school: string,
): void {
  if (source?.kind !== 'player' || source.id === target.id) return;
  if (
    target.kind !== 'mob' ||
    target.hp <= 0 ||
    kind !== 'hit' ||
    amount <= 0 ||
    school === 'physical'
  )
    return;
  const ward = MOBS[target.templateId]?.spellReflect;
  if (!ward) return;
  dealDamage(
    ctx,
    target,
    source,
    ward.value,
    false,
    ward.school ?? 'shadow',
    ward.name ?? 'Spell Reflection',
    'hit',
    true,
  );
}

export function handleDeath(
  ctx: SimContext,
  e: Entity,
  killer: Entity | null,
  killerAbility?: string | null,
): void {
  // A nested damage proc can finish this death before its original hit resumes.
  if (e.dead) return;
  if (e.kind === 'player') {
    clearSpiritmendCurrents(ctx, e.id);
    clearShamanTalentState(ctx, e);
    // A new death decides its own PvP Resurrect offer (pvp_resurrect.ts, stamped
    // in worldPvpOnPlayerDeath below): drop one a revive outside spirit.ts
    // reviveAt left behind (battleground seating, the delve respawn). Only a
    // LIVING player's death resets it, so a second pass over the same corpse
    // keeps the offer this death earned.
    if (!e.dead) {
      e.pvpResurrect = false;
      e.pvpResurrectWait = 0;
    }
  }
  // A dead mob keeps no route and no plan throttle (mob/chase_route.ts).
  if (e.chaseRoute !== undefined) e.chaseRoute = undefined;
  vespersOnEntityDeath(ctx, e);
  afflictionOnDeath(ctx, e);
  destructionOnDeath(ctx, e);
  necromancyOnDeath(ctx, e);
  // Death bursts can chain back into this entity while the hooks still need it alive.
  // If that nested call settled the death, do not award its loot or buddy rolls again.
  if (e.dead) return;
  resetProcState(e);
  cleanupPaladinAegis(ctx, e.id);
  stripSunGodVerdicts(ctx, e.id);
  stripPaladinDevotionsFromSource(ctx, e.id);
  e.dead = true;
  e.hp = 0;
  // A corpse is not mid-throw: no Typhoon fall credit or steering lock
  // survives into the next life (combat/knockback_launch.ts).
  if (e.launchedBy) e.launchedBy = undefined;
  ctx.clearNonPlayerStatAuras(e);
  // Death cannot shed persistent death penalties or encounter-owned unbreakable
  // control. The encounter script remains responsible for releasing its markers.
  e.auras = aurasSurvivingDeath(e.auras);
  e.ccDr.clear();
  stopChannelVisual(ctx, e);
  emitRainOfFireStop(ctx, e);
  // Death is a cast cancel (see the comment below), and this hub bypasses
  // cancelCast's own teardown entirely, so the corpse-harvest release must be
  // called explicitly here too, before the field it reads is cleared.
  // Idempotent: a no-op for every death that was never mid-harvest.
  releaseCorpseHarvest(ctx, e.id);
  // The Duskhymn 2pc channel slow (Warfare Season 2) likewise leaves the
  // target with the channel; a no-op unless mid-Litany of Woe.
  duskhymnChannelStopped(ctx, e);
  e.castingAbility = null;
  e.castTargetId = null;
  // Death is a cast cancel: mirror cancelCast's teardown of the channel and
  // queue state, not just castingAbility. An encounter force-channel (the
  // Nythraxis wardstone, encounters/nythraxis.ts) clears itself only while
  // castingAbility still names it, so a death that nulls castingAbility alone
  // strands channeling=true with channelTickEvery 0, and the victim's next
  // hard cast runs the channel tick branch once per sim tick for the whole
  // cast bar (issue #3400).
  e.castRemaining = 0;
  e.channeling = false;
  e.channelTicksLeft = 0;
  e.castAim = null;
  e.queuedCastAbility = null;
  e.queuedCastAim = null;
  e.queuedCastTargetId = null;
  clearRadiantResonanceReservation(e);
  // Hidden per-cast state: death ends any gather/fishing session, so
  // the fields must return to inert here too (the parity samplers rely on them
  // being 0/'' at every sampled frame outside a live cast; cancelCast owns the
  // ordinary cancel paths, but a lethal non-hit tick reaches death directly).
  e.gatherCastNodeId = '';
  e.gatherCastToolRarity = '';
  e.gatherCastEffectConfirmed = false;
  e.craftCastRecipeId = '';
  e.craftCastCommission = false;
  e.craftCastBatchRemaining = 0;
  e.craftCastBatchTotal = 0;
  e.enchantCastItemId = '';
  e.enchantCastBagSlot = 0;
  e.enchantCastEnchantId = '';
  e.enchantCastEquipSlot = '';
  e.enchantCastConfirmReplace = false;
  e.enchantCastTargetPin = '';
  e.toolRechargeCastProfessionId = '';
  e.fishBiteAtTick = 0;
  e.fishReelDeadlineTick = 0;
  e.fishCastZoneId = '';
  // A dragonkin egg that DIES here (a shot, the chain ripple, the broodlord
  // shout, the proximity ambush: every real break runs through dealDamage)
  // is CRACKED: the brood pass hatches only flagged corpses, so an egg
  // fiat-flagged dead outside the damage path (the test-suite despawnMobs
  // idiom, admin sweeps) never detonates the clutch (mob/dragonkin_brood.ts).
  if (e.kind === 'mob' && MOBS[e.templateId]?.broodEgg) e.broodCracked = true;
  ctx.emit({ type: 'death', entityId: e.id, killerId: killer?.id ?? -1 });
  if (e.kind === 'mob') emitIgnivarRaidNarrativeOnDeath(ctx, e);

  // The `kill` set-proc trigger, dispatched here because this is the one place
  // every death resolves. After the death emit so the event order players and
  // the parity samplers observe is unchanged (the death lands first, any proc
  // aura second), and before the threat sweep below so `e` is still a live
  // object: only its dead flag and auras have been touched.
  //
  // This shifts no rng for existing characters: applySetProcs returns before
  // touching ctx.rng when no equipped proc matches the trigger, and no shipped
  // set declares a `kill` proc. Preserve that early return.
  if (killer && killer.id !== e.id && !killer.dead) {
    applySetProcs(ctx, killer, e, 'kill');
  }
  // The Phial of the Tithe pays every nearby wearer for an enemy's death
  // (combat/sanctum_trinkets.ts). No rng.
  if (e.kind === 'mob') onHarvestDeath(ctx, e);

  // a dead mob keeps no raid marker — respawnMob reuses the same entity id,
  // so a stale mark would otherwise reappear on the respawn
  if (e.kind === 'mob') ctx.clearEntityMarker(e.id);

  // Book of Deeds death bookkeeping runs BEFORE the hate tables are cleared just
  // below, so its world-boss survival taint and the engaged-room folds observe
  // the dying player's own pre-death threat: a heal-only contributor leaves no
  // damage trace, so their live threat entry is the only proof they were engaged,
  // and the clear loop would erase it out from under the hook. (The player-block
  // counters and side effects stay below; only this pure read-of-threat moves up.)
  if (e.kind === 'player') deedsMod.onPlayerDeathForDeeds(ctx, e);

  // the dead drop off every hate table (and any taunt lock on them)
  for (const m of ctx.entities.values()) {
    if (m.kind !== 'mob' || m.id === e.id) continue;
    m.threat.delete(e.id);
    if (m.forcedTargetId === e.id) {
      m.forcedTargetId = null;
      m.forcedTargetTimer = 0;
    }
  }

  if (e.kind === 'player') {
    // Chronomancy: a dead mage feeds no more Arcane damage, so drop any Temporal
    // Echo marks it placed on living allies (a mark on a dying ally is already
    // shed by aurasSurvivingDeath above). Keyed by sourceId, so marks THIS player
    // carries from another chronomancer are left alone.
    stripTemporalEchoes(ctx, e.id);
    cleanupPriestState(ctx, e.id);
    stripBeaconOfLight(ctx, e.id);
    clearAfflictionState(ctx, e.id);
    const meta = ctx.players.get(e.id);
    if (meta?.cls === 'hunter') {
      clearHunterTalentState(ctx, e);
      clearPacklordState(ctx, e);
      clearFieldcraftState(ctx, e);
    }
    if (meta) meta.counters.deaths++;
    // Death force-dismounts (the mount bolts); the persisted selection stays,
    // so remounting after the corpse run is one keypress. Stats recalc on the
    // next mount toggle / resurrect recalc, and a dead player draws no swings,
    // so the stale crit mirror is inert. Draws no rng. Any in-flight summon or
    // dismount transition is cancelled too, so a mid-cast death does not leave a
    // rooted, half-summoned player.
    e.mountKey = '';
    e.mountCastRemaining = 0;
    e.mountCastKey = '';
    // The Book of Deeds death hook (lifetime deaths counter, the Keeper's Toll
    // delight, perfection-window taints, the world-boss survival record) already
    // ran above, before the hate tables were cleared.
    e.autoAttack = false;
    e.queuedOnSwing = null;
    delete e.queuedOnSwingFree;
    delete e.queuedOnSwingCostMultiplier;
    e.queuedCastAbility = null;
    e.queuedCastAim = null;
    e.queuedCastTargetId = null;
    e.comboPoints = 0;
    e.eating = null;
    e.drinking = null;
    e.sitting = false;
    e.chargeTargetId = null;
    e.chargePath = [];
    if (e.leap !== undefined) e.leap = null;
    if (e.valkyrsCalling !== undefined) e.valkyrsCalling = null;
    e.followTargetId = null;
    // Classic-era death recap: the killer entity id (real kill credit already
    // lives on the killer entity passed in here, the same source kill-credit /
    // loot resolution reuses) plus the raw killing-ability name, if any. The
    // client resolves and localizes both, and renders the ONE death log line
    // (no separate sim-side notice: two lines on every death, and a doubled
    // "You have died." for the no-killer case, was the earlier bug here).
    ctx.emit({
      type: 'playerDeath',
      pid: e.id,
      killerId: killer && killer.id !== e.id ? killer.id : undefined,
      killerAbility: killerAbility ?? undefined,
    });
    // Thornhollow Fields: carrier death drops the flag in place. The corpse
    // lies where it fell and the player's own Release press sends the spirit to
    // the warded keep graveyard, where the team wave clock raises it.
    ctx.bgOnPlayerDeath(e, killer);
    // World PvP: a flagged player's death in the open world moves the gold
    // stake and pays the honor pool to everyone who worked for the kill. Pure
    // ledger arithmetic on the sim clock, zero rng. Every other death only
    // ends the victim's kill streak and any bounty it earned.
    worldPvpOnPlayerDeath(ctx, e, killer);
    for (const m of ctx.entities.values()) {
      if (m.kind === 'mob' && !m.dead && m.aggroTargetId === e.id && m.aiState !== 'dead') {
        // turn on the next nearby attacker; go home only if nobody is left
        ctx.retargetMob(m);
      }
    }
    // Temporary Necromancy servants are intentionally excluded from petOf so they
    // cannot replace the persistent Graveguard in pet commands or persistence.
    // They still share the owner's death lifecycle and must unravel immediately.
    despawnTemporaryNecromancyUndead(ctx, e.id);
    clearOssuaryMarks(ctx, e.id);
    // The owner's persistent pet does not outlive them: without this the pet was orphaned
    // (still owned, owner present-but-dead) so updatePet's despawn guard never
    // fired and petPickTarget's `!owner.dead` gate left it idle and unkillable.
    // Route it through handleDeath so the owned-mob branch below applies: warlock
    // demons unravel, a hunter's beast leaves a revivable corpse (Revive Pet).
    // Recorded FIRST, while the pet is still standing, so the owner's own
    // resurrection can hand back exactly the pet this death is about to take
    // (pet/pet_owner_revive.ts). Pure state, no rng.
    snapshotPetOnOwnerDeath(ctx, e.id);
    const pet = ctx.petOf(e.id);
    if (pet) handleDeath(ctx, pet, killer, killerAbility);
    return;
  }

  if (e.kind === 'mob') {
    const template = MOBS[e.templateId];
    const run = ctx.delveRunForMob(e.id);
    if (
      run &&
      template &&
      DELVES[run.delveId]?.bosses.includes(template.id) &&
      !run.completed &&
      !run.objective.complete
    ) {
      run.objective.complete = true;
      ctx.onDelveBossDefeated(run);
    }
    if (
      run?.affixes.includes('restless_graves') &&
      template &&
      !template.boss &&
      !template.elite &&
      !e.affixSpawned
    ) {
      run.restlessPending.push({
        at: ctx.time + 3,
        x: e.pos.x,
        z: e.pos.z,
        mobId: 'reliquary_bonewalker',
      });
    }
    e.aiState = 'dead';
    e.corpseTimer = CORPSE_DURATION;
    // Respawn cadence is the zone's, not one flat world timer: the policy leaf
    // reads the mob's SPAWN point so a corpse dragged across a border still
    // returns on its home band's schedule. Draws rng ONLY for a template with an
    // authored respawnWindow (Grix the Tunnelking), so the parity draw order is
    // unchanged for every fixed-schedule death. The closure is allocated only
    // for those templates: nearly every death would discard it.
    // A run-scoped mob (an escort ambush wave) was never placed by a camp, so it
    // has no home to return to and never respawns in place; its run drops it.
    e.respawnTimer = e.runScoped
      ? Number.POSITIVE_INFINITY
      : resolveRespawnSeconds(
          template,
          e.spawnPos,
          ctx.cfg.respawnSeconds,
          template?.respawnWindow ? (min, max) => ctx.rng.range(min, max) : null,
        );
    // A fixed respawn also caps corpse decay so the mob returns on schedule whether
    // or not its loot was looted (training dummy: 10s).
    if (template?.respawnSeconds !== undefined) {
      e.corpseTimer = Math.min(e.corpseTimer, template.respawnSeconds);
    }
    // World bosses: snapshot the contributor set from the hate table BEFORE it is
    // cleared below, keep a long lootable-corpse window so every contributor can
    // loot, and never auto-respawn in place: the world-boss scheduler is the sole
    // respawner (it drops the corpse once the window elapses). Summoned adds
    // collapse with the boss: leaving them alive would harass looters for the
    // whole window, and a slain add's in-place respawn timer would revive it
    // mid-window (only fires for worldBoss templates, so no parity rng change).
    const worldBossContribs = template?.worldBoss ? worldBossLootContributors(ctx, e) : null;
    // Rares: same contributor roster as a world boss, but used only to widen who is
    // eligible for a guaranteed personal quest drop (rollLoot's questId branch below),
    // never to run the world-boss PERSONAL LOOT TABLE roll. Snapshot BEFORE
    // clearThreat below, exactly like worldBossContribs.
    const rareContribs =
      !template?.worldBoss && template?.rare ? worldBossLootContributors(ctx, e) : null;
    if (template?.worldBoss) {
      e.corpseTimer = WORLD_BOSS_CORPSE_SECONDS;
      e.respawnTimer = Infinity;
      ctx.despawnSummonedAdds(e);
    }
    // Instance bosses hold their lootable corpse for BOSS_CORPSE_HOLD_SECONDS:
    // corpseTimer is the loot window, and an instance boss that never respawns
    // in place went unlootable and invisible on the 60s trash decay while its
    // loot still sat on the entity. Only ever raises the timer; a fixed
    // respawnSeconds caps it like the decay above, and an open-world boss, a
    // world boss, or a per-player summon is left on the classic window
    // (mob/boss_corpse_hold.ts). Draws no rng.
    applyBossCorpseHold(e, template);
    e.aggroTargetId = null;
    clearThreat(e);
    if (e.ownerId !== null) {
      // A cosmetic buddy (src/sim/pet/buddy_ai.ts) has no revive command and
      // no corpse mechanics of its own. isHostileTo/isEnemyTargetCandidate
      // (sim.ts, targeting.ts) keep it out of ordinary hostile damage
      // entirely, so this arm should be unreachable in practice, but a
      // stray non-hostility-gated damage source (a hits-everyone AoE, a
      // /dev command) must never leave it as a permanent stray corpse the
      // way the Infinity corpseTimer below deliberately does for a real,
      // revivable pet. Despawn outright instead; the owner can re-summon it.
      if (isBuddyMob(e)) {
        ctx.dropEntity(e.id);
        return;
      }
      const owner = ctx.entities.get(e.ownerId);
      const ownerMeta = owner ? ctx.players.get(owner.id) : null;
      if (owner && ownerMeta?.cls === 'hunter') clearPacklordState(ctx, owner);
      e.corpseTimer = Infinity;
      e.respawnTimer = Infinity;
      e.hostile = false;
      e.inCombat = false;
      ctx.emit({ type: 'log', text: `${e.name} dies.`, color: '#f66', pid: e.ownerId });
      // a slain summoned demon lingers only briefly, then unravels (updateMob)
      if (MOBS[e.templateId]?.family === 'demon' || isTemporaryNecromancyUndead(e)) {
        e.corpseTimer = 3;
      }
      return; // owned pets drop no loot/credit; demons unravel, hunters revive or abandon
    }
    ctx.frenzyPackmates(e); // wild packmates fly into a frenzy when one falls
    ctx.armDeathThroes(e); // volatile corpses begin to destabilize, then burst

    // Credit goes to the tapping player, unless authoritative leave teardown
    // already froze that character before its persistence await. Immediate
    // removal would clear the tap, so mirror that result and fall back to the
    // live killing player instead of dropping the whole party's reward.
    const tapperMeta = e.tappedById !== null ? ctx.players.get(e.tappedById) : null;
    const killerPid = killer?.kind === 'player' ? killer.id : (killer?.ownerId ?? null);
    const killerMeta = killerPid !== null ? ctx.players.get(killerPid) : null;
    const creditId =
      e.tappedById !== null && tapperMeta && !tapperMeta.leaving
        ? e.tappedById
        : killerPid !== null && killerMeta && !killerMeta.leaving
          ? killerPid
          : null;
    const meta = creditId !== null ? ctx.players.get(creditId) : null;
    const creditEntity = creditId !== null ? ctx.entities.get(creditId) : null;
    // Resolve the owning claim once for corpse participation and both reward
    // awarders below; the slot remains stable throughout this death path.
    const claimedInst = claimedInstanceForMob(ctx, e.id);
    awardQueueEncounter(ctx, claimedInst, e);
    recordExpeditionEncounterDeath(claimedInst, e);
    let heroicRewardRecipients: PlayerMeta[] = [];
    // Locked-out helpers this kill does NOT pay (loot/locked_helper_loot.ts):
    // they still lock and earn kill credit, but roll for no pet. Helpers are
    // paid only on the lockout-stamping kill with an eligible player in it.
    let unpaidHelpers: PlayerMeta[] = [];
    // A regrown encounter part (the Mere Hydra's head) paid on its first death.
    if (meta && creditEntity && !meta.leaving && !e.regrown) {
      const tmpl = MOBS[e.templateId];
      // xpMult 0 marks a puzzle-object mob (the 1 HP spider egg-sac): killable
      // in one hit by design, so it must not pay full kill XP.
      const eliteMult = (tmpl?.elite ? 2 : 1) * (tmpl?.xpMult ?? 1);
      // party play: kill credit, xp split and quest progress shared with
      // members nearby (classic group rules + group bonus). A member downed
      // during the fight still counts while their corpse is in range: classic
      // groups credit fallen members (and their loot rights), they are not
      // erased for dying or for releasing to the graveyard after the kill.
      const party = ctx.partyOf(creditEntity.id);
      const eligible: PlayerMeta[] = [];
      if (party) {
        for (const mPid of party.members) {
          const mMeta = ctx.players.get(mPid);
          // A released player entity stands at the graveyard, but their body is
          // still where they fell: the corpse is their participation position
          // (loot/kill_participation.ts), so releasing during the final seconds
          // does not erase XP, loot-roll, or Heroic Mark rights. Inside a
          // claimed instance the whole claim footprint shares the kill.
          const participationPos = killParticipationPos(
            ctx.entities.get(mPid),
            claimedInst?.exitId ?? null,
          );
          if (
            mMeta &&
            !mMeta.leaving &&
            participationPos &&
            isKillParticipant(
              participationPos,
              e.pos,
              claimedInst !== null &&
                ctx.instanceClaimIdAt(participationPos) === claimedInst.exitId,
            )
          )
            eligible.push(mMeta);
        }
      }
      if (eligible.length === 0) eligible.push(meta);
      heroicRewardRecipients = eligible;
      // Locked-out helpers (loot/locked_helper_loot.ts) keep XP, quest and kill
      // credit below, but never the corpse: read BEFORE this kill stamps any
      // lockout, so a first clear is never mistaken for a helper run, and a
      // player THIS claim's own final-boss kill locked still loots the rest of
      // the run. The loot snapshot names only the eligible half; an all-helper
      // kill keeps the full roster there (it rolls no loot, so nothing is owed).
      const { eligible: lootEligible, helpers: lootHelpers } = splitLootHelpers(
        eligible,
        claimedInst,
        ctx.lockoutNowMs(),
        (member) => claimedInst !== null && earnedClaimLockout(ctx, claimedInst, member.entityId),
      );
      e.lootRecipientIds = (lootEligible.length > 0 ? lootEligible : eligible).map(
        (member) => member.entityId,
      );
      if (lootHelpers.length > 0) e.lootHelperIds = lootHelpers.map((member) => member.entityId);
      const helpersPaid = isHelperPaidKill(
        claimedInst,
        e.templateId,
        lootEligible.length,
        lootHelpers.length,
      );
      if (helpersPaid) e.lootHelpersPaid = true;
      else unpaidHelpers = lootHelpers;
      const bonus = GROUP_XP_BONUS[Math.min(eligible.length, GROUP_XP_BONUS.length) - 1];

      meta.counters.kills++;
      if (creditEntity.targetId === e.id) creditEntity.autoAttack = false;
      if (!creditEntity.dead) {
        const killMods = ctx.playerMods(meta).global;
        if (killMods.onKillSpeedPct > 0) {
          ctx.applyAura(creditEntity, {
            id: 'pursuit',
            name: 'Pursuit',
            kind: 'buff_speed',
            value: 1 + killMods.onKillSpeedPct,
            remaining: PURSUIT_SPEED_DURATION,
            duration: PURSUIT_SPEED_DURATION,
            sourceId: creditEntity.id,
            school: 'physical',
          });
        }
        // Kill Chain (rogue row, docs/design/rogue-v029-class-design.md):
        // killing blows refresh Smokefade and refill combo points. Refreshes,
        // never banks past the combo cap; draws no rng.
        if (killMods.onKillCombo > 0) {
          creditEntity.comboPoints = Math.min(
            5,
            creditEntity.comboPoints + Math.round(killMods.onKillCombo),
          );
        }
        if (killMods.onKillVanishReset > 0) creditEntity.cooldowns.delete('vanish');
        if (killMods.bloodbathPct > 0) {
          const existing = creditEntity.auras.find((aura) => aura.kind === 'bloodbath');
          if (existing) {
            existing.stacks = Math.min(BLOODBATH_MAX_STACKS, (existing.stacks ?? 1) + 1);
            existing.value = killMods.bloodbathPct * existing.stacks;
            existing.remaining = BLOODBATH_DURATION;
            existing.duration = BLOODBATH_DURATION;
          } else {
            ctx.applyAura(creditEntity, {
              id: 'bloodbath',
              name: 'Bloodbath',
              kind: 'bloodbath',
              value: killMods.bloodbathPct,
              remaining: BLOODBATH_DURATION,
              duration: BLOODBATH_DURATION,
              sourceId: creditEntity.id,
              school: 'physical',
              stacks: 1,
            });
          }
          recalcPlayerStats(
            creditEntity,
            meta.cls,
            meta.equipment,
            ctx.playerMods(meta),
            meta.equipmentInstance,
          );
        }
      }
      if (
        meta.cls === 'warrior' &&
        ctx.playerMods(meta).grants.some((grant) => grant.ability === 'victory_rush')
      ) {
        ctx.applyAura(creditEntity, {
          id: 'victory_rush',
          name: "Victor's Surge",
          kind: 'victory_rush',
          value: 0,
          remaining: VICTORY_RUSH_WINDOW,
          duration: VICTORY_RUSH_WINDOW,
          sourceId: creditEntity.id,
          school: 'physical',
        });
      }
      // combo points are character-bound: unspent points survive the kill and
      // carry to the next target (they fade on their own via updateComboExpiry)
      for (const member of eligible) {
        const mE = ctx.entities.get(member.entityId);
        if (!mE) continue;
        // mobXpValue keeps the level-diff (anti-farm) scaling; grantXp now
        // routes the award to lifetimeXp even at the cap, so the party gate no
        // longer blocks max-level members — it just forwards every positive award.
        const xpGain = Math.round(
          (mobXpValue(e.level, mE.level) * eliteMult * bonus) / eligible.length,
        );
        if (xpGain > 0) grantXp(ctx, xpGain, member, { fromKill: true });
        ctx.onMobKilledForQuests(e, member);
        ctx.onMobKilledForWorldQuests(e, member);
      }
      // A destroyed Broodmother egg may hatch a widow that swarms the killer.
      if (e.templateId === 'spider_egg' && killer) spawnWidowHatchlingOnEggDeath(ctx, e, killer);
      // World bosses use PERSONAL loot for every contributor (rolled below from the
      // hate-table snapshot), not the tapper/party shared-corpse roll. Rares pass
      // their own damage-contributor snapshot (rareContribs) so rollLoot's guaranteed
      // personal quest-item entries (questId, chance:1) can credit every contributing
      // quest-needer, not just the tap-credited party.
      // Helpers roll on no item: the corpse's need/greed set is the eligible
      // half, a lockout boss's items shrink to that half's share of the kill
      // (a kill with no helper pays in full), and helpers ride the contributor pool
      // for personal quest items and the trade group for bind-on-pickup
      // hand-offs. A helper-only kill rolls on the helpers, but its shared items
      // and its gold are stripped (helperLootScaleFor), so only quest items remain.
      if (!template?.worldBoss) {
        const questContributors =
          lootHelpers.length > 0 && lootEligible.length > 0
            ? [...(rareContribs ?? []), ...lootHelpers]
            : rareContribs;
        ctx.rollLoot(
          e,
          meta,
          lootEligible.length > 0 ? lootEligible : eligible,
          questContributors ?? undefined,
          {
            scale: helperLootScaleFor(
              claimedInst,
              e.templateId,
              lootEligible.length,
              lootHelpers.length,
            ),
            helpers: lootEligible.length > 0 ? lootHelpers : [],
          },
        );
      }
      // Book of Deeds kill credit: lifetime counters, slain marks, dungeon
      // clears, and the encounter skill tasks that resolve at this death.
      deedsMod.onMobKillCreditForDeeds(ctx, e, killer, meta, eligible);
      if (e.templateId !== 'nythraxis_scourge_of_thornpeak')
        emitReferralBossEvidence(ctx, e, eligible, claimedInst?.dungeonId);
    }
    // Settle the heroic reward and its realm-reset lockout together. This runs
    // even without player credit so the owning group cannot dodge the lockout;
    // only the participation snapshot above receives marks.
    lockNormalDungeonResetOnBossKill(ctx, e);
    recordWeeklyBossKill(ctx, e, heroicRewardRecipients, claimedInst);
    // Boss pets and their challenge looks (content/buddy_sources.ts): one
    // independent roll per credited player, never a corpse item, then the
    // speed/dps looks for the same roster. World bosses roll on the
    // never-pruned contributor roster below instead. Draws rng ONLY for a
    // Heroic-claim kill of a boss that carries a companion row.
    if (!template?.worldBoss) {
      // Locked-out helpers roll for the pet only on the kill that pays them
      // (the lockout-stamping kill with an eligible player in it); a
      // helper-only kill rolls no pet for anyone (loot/locked_helper_loot.ts).
      const petRecipients =
        unpaidHelpers.length > 0
          ? heroicRewardRecipients.filter((member) => !unpaidHelpers.includes(member))
          : heroicRewardRecipients;
      rollBossBuddyDrops(ctx, e, petRecipients, claimedInst);
    }
    ctx.awardHeroicMarks(e, heroicRewardRecipients, claimedInst);
    // Intentional Gathering PR3: the kill-credit priority snapshot for a
    // future corpse-harvest cast, taken from the exact same eligible list the
    // heroic-reward award above uses (empty means the corpse is public at
    // once). Owned pets return earlier in this function and never reach here.
    // A regrown encounter part (the Mere Hydra's head) was harvestable once.
    if (!e.regrown) recordCorpseHarvestDeath(ctx, e, heroicRewardRecipients);
    // A bossExitPortal dungeon opens its far-end exit the moment the final
    // boss falls (both difficulties; no-op everywhere else).
    spawnBossExitPortal(ctx, e);
    // Nythraxis normal and heroic raid lockouts use a wider room sweep than
    // generic dungeon claims. Run it after heroic settlement so its lock stamp
    // cannot make first-clear participants look previously rewarded.
    if (e.templateId === NYTHRAXIS_BOSS_ID) ctx.grantNythraxisLockout(e);
    // Personal loot is independent of tap/party kill credit: it goes to everyone who
    // damaged the boss, so it rolls outside the credited-player block above.
    if (worldBossContribs) {
      ctx.rollWorldBossLoot(e, worldBossContribs);
      rollBossBuddyDrops(ctx, e, worldBossContribs, null);
      // World-boss deeds ride the same never-pruned contributor roster.
      deedsMod.onWorldBossKilledForDeeds(ctx, e, worldBossContribs);
      // A seasonal field boss never counts toward the weekly (a seasonal window must
      // not gate a weekly quest): seasonal/scarecrow.ts.
      if (!template?.seasonalEvent) onWorldBossKilledForWeeklyQuests(ctx, worldBossContribs);
      // The muster's weekly counts his kill for every contributor carrying it.
      creditMusterTrophyKill(ctx, e, worldBossContribs);
    }
    // Masterwrought materials (phase 04): Wyrmfall Cores and the weekly ember
    // check for the same participation snapshot. Deliberately BELOW every loot
    // roll on this path (rollLoot above, rollWorldBossLoot for a world boss),
    // so its single count draw always appends to the tick's rng sequence and
    // can never reorder a loot roll, whatever kind of kill this is. Draw-order
    // neutral to move here from above the world-boss block: an instance kill
    // has no worldBossContribs and a world boss is never hosted in an instance
    // slot, so no kill reaches both a wyrmfall draw and a world-boss roll.
    ctx.awardWyrmfallCores(e, heroicRewardRecipients, claimedInst);
  }
}

export function grantXp(
  ctx: SimContext,
  amount: number,
  meta: PlayerMeta,
  opts?: { fromKill?: boolean },
): void {
  const p = ctx.entities.get(meta.entityId);
  if (!p || amount <= 0) return;
  if (!ctx.worldPvpDisabled) amount = worldPvpXpAmount(amount, meta.worldPvp);
  // Rested XP bonus: the classic-era rule only doubles KILL xp (not quests), and
  // never past the cap (no level bar to advance). The bonus equals the rested
  // amount drawn down, so the effective award is up to 2x while the pool lasts.
  let restedBonus = 0;
  if (opts?.fromKill && p.level < MAX_LEVEL && meta.restedXp > 0) {
    restedBonus = Math.min(Math.floor(meta.restedXp), amount);
    meta.restedXp -= restedBonus;
    amount += restedBonus;
  }
  if (
    (membershipActive(meta, ctx.time) && wearsMembershipArmour(meta.equipment)) ||
    referralArmourXpActive(ctx, meta)
  ) {
    amount = Math.floor(amount * MEMBERSHIP_XP_MULTIPLIER);
  }
  // Lifetime XP accrues for EVERY award, including at the cap — this is what
  // makes post-cap progression work. It feeds the virtual level, the
  // leaderboard, and cosmetic milestones. The level bar below only advances
  // while under the cap; once capped the remainder lives on in lifetimeXp
  // rather than being discarded to gold/zero (FR-1.4).
  accrueLifetimeXp(ctx, amount, meta, p);
  meta.counters.xpGained += amount;
  ctx.emit({
    type: 'xp',
    amount,
    pid: p.id,
    ...(restedBonus > 0 ? { rested: restedBonus } : {}),
  });

  if (p.level >= MAX_LEVEL) return; // bar frozen at cap; lifetimeXp already credited

  meta.xp += amount;
  while (p.level < MAX_LEVEL && meta.xp >= xpForLevel(p.level)) {
    meta.xp -= xpForLevel(p.level);
    p.level++;
    perfectMembershipArmour(meta, p.level);
    meta.counters.levelUps++;
    // Re-bake the flat talent mods at the new level BEFORE the stat pass: spec mastery
    // magnitudes scale with level (min(1, level/20) in accumulate), so a ding must
    // strengthen the mastery without waiting for a respec/spec-pick/relog re-bake.
    meta.talentMods = computeCharacterModifiers(meta.cls, meta.talents, p.level, meta.equipment);
    recalcPlayerStats(p, meta.cls, meta.equipment, ctx.playerMods(meta), meta.equipmentInstance);
    p.hp = p.maxHp;
    if (p.resourceType === 'mana') p.resource = p.maxResource;
    ctx.emit({ type: 'levelup', level: p.level, pid: p.id });
    ctx.refreshKnownAbilities(meta, true);
    ctx.syncPetLevel(p);
  }
  // Dinged to cap mid-grant: clear the leftover from the BAR. It is not lost —
  // the full award was already added to lifetimeXp above (FR-1.4).
  if (p.level >= MAX_LEVEL) meta.xp = 0;
}

// Add to the monotonic lifetime counter, emitting cosmetic virtual-level-up
// events past the cap. Cheap: one add plus an O(log n) table lookup, never
// touched on the per-tick hot path. The legacy milestone check unified into
// the Book of Deeds: the dirty mark at the tail hands the lifetime-XP (and
// level) predicates to the tick-tail evaluator, whose grant path dual-writes
// unlockedMilestones and emits deedUnlocked as the single grant event.
function accrueLifetimeXp(ctx: SimContext, amount: number, meta: PlayerMeta, p: Entity): void {
  const atCap = p.level >= MAX_LEVEL;
  const beforeVL = atCap ? virtualLevel(meta.lifetimeXp) : 0;
  meta.lifetimeXp += amount;
  // 64-bit-safe invariant: JS numbers are exact to 2^53. A single character
  // reaching this is effectively impossible, but clamp + log if it ever does.
  if (meta.lifetimeXp >= Number.MAX_SAFE_INTEGER) {
    meta.lifetimeXp = Number.MAX_SAFE_INTEGER;
    console.warn(`lifetimeXp for ${meta.name} hit the 2^53 ceiling and was clamped`);
  }
  if (atCap) {
    const afterVL = virtualLevel(meta.lifetimeXp);
    for (let v = beforeVL + 1; v <= afterVL; v++) {
      ctx.emit({ type: 'virtualLevelUp', level: v, pid: p.id });
    }
  }
  ctx.markDeedsDirty(meta.entityId);
}
