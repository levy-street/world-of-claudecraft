// Pure, host-agnostic descriptor for what a buff/debuff actually DOES, used to
// enrich the aura hover tooltip (previously name + remaining time only). Given an
// aura's kind/value/etc, it returns an i18n key plus the RAW numbers to splice in
// (and, for damage-over-time auras, the school). It stays DOM-free and i18n-free:
// the HUD consumer formats the numbers via formatNumber, resolves the localized
// school name, and renders t(key, values). That keeps every kind->effect mapping
// unit-testable without a DOM (reference: stat_tooltip.ts core + its painter).
//
// The `value` field is overloaded per AuraKind; the semantics below mirror the sim
// apply sites (recalc/movement/combat), not guesses:
//   - flat stat buffs (buff_ap/armor/int/...): value is the flat amount.
//   - slow: value is a movement multiplier < 1 (slow = min(slow, value)).
//   - attackspeed: value multiplies the swing interval (m *= value); > 1 = slower.
//   - buff_speed: value is an ABSOLUTE movement multiplier floored to 1.0.
//   - buff_haste: value divides the swing/cast interval (m /= value); > 1 = faster.
//   - tongues: value multiplies casting time (m = max(m, value)); > 1 = slower casts.
//   - mortal_wound/cost_tax/critvuln/vulnerability/spellvuln/expose/buff_dodge:
//     value is a 0..1 fraction shown as a percent.

import { BURDEN_AURA_ID } from '../sim/boss_ranged_geometry';
import {
  ECHO_CONVERT_AOE,
  ECHO_GROUP_CONVERT_AOE,
  ECHO_GROUP_CONVERT_SINGLE,
} from '../sim/combat/chronomancy';
import {
  BRUIN_RUSH_WINDOW_ID,
  MOONTIDE_STAGES,
  OLD_BLOOD_STAGES,
  PIN_DURATION,
  PIN_SLOW_MULT,
  VERDANCE_STAGES,
} from '../sim/combat/druid_engines';
import {
  SPOREMENDER_ARMOR_MULT,
  SPOREMENDER_HEALING_DONE_PCT,
  SPOREMENDER_MOVE_SPEED_MULT,
} from '../sim/combat/druid_sporemender';
import {
  COLDSIGHT_READ_AURA_ID,
  COLDSIGHT_READ_FELL_SHOT_MULT,
  COLDSIGHT_READ_LONG_DRAW_MULT,
} from '../sim/combat/hunter_coldsight_read';
import { BENISON_WHISPER_AURA_ID } from '../sim/combat/priest/benison_dawnweave';
import {
  GLOAM_STAGES,
  KNOCKOUT_PER_PIP,
  REDLINE_MAX_DEPTH,
  VENOM_RITUAL_STAGES,
} from '../sim/combat/rogue_engines';
import {
  ELEMENTAL_TRANCE_MANA_PCT,
  GALEHEART_ECHO_COUNT,
  GALEHEART_ECHO_DAMAGE,
  WARSPIRIT_CADENCE_STEPS,
} from '../sim/combat/shaman_warspirit';
import {
  IGNIVAR_SOAK_REQUIRED_PLAYERS,
  IGNIVAR_SOAK_SHARED_MAX_HP,
} from '../sim/encounters/ignivar';
import {
  VARKHUL_ASSEMBLY_CORE_AURA_ID,
  VARKHUL_ASSEMBLY_FIXATE_AURA_ID,
  VARKHUL_ASSEMBLY_LINK_AURA_ID,
  VARKHUL_CINDER_ORBS_AURA_ID,
  VARKHUL_FORGE_BEAM_EXPOSURE_AURA_ID,
  VARKHUL_MAKERS_BRAND_AURA_ID,
  VARKHUL_MAKERS_BRAND_DURATION,
  VARKHUL_MAKERS_BRAND_MAX_STACKS,
  VARKHUL_MAKERS_BRAND_PER_STACK,
  VARKHUL_MAKERS_BRAND_TANK_SWAP_STACKS,
} from '../sim/encounters/varkhul';
import { EFFIGY_OPENED_AURA_ID, EFFIGY_WARD_AURA_ID } from '../sim/muster_effigy_core';
import {
  NYTHRAXIS_ASCENSION_AURA_ID,
  NYTHRAXIS_ASCENSION_HASTE_AURA_ID,
  NYTHRAXIS_BOUND_AURA_ID,
  NYTHRAXIS_BOUND_SECONDS_NORMAL,
  NYTHRAXIS_BOUND_STUN_AURA_ID,
  NYTHRAXIS_BOUND_VULNERABILITY,
  NYTHRAXIS_UNBOUND_AURA_ID,
} from '../sim/nythraxis_binding_sigil';
import {
  NYTHRAXIS_IMPALED_AURA_ID,
  NYTHRAXIS_IMPALED_TICK_MAX_HP_HEROIC,
  NYTHRAXIS_IMPALED_TICK_MAX_HP_NORMAL,
  NYTHRAXIS_IMPALED_TICK_SECONDS,
} from '../sim/nythraxis_bone_spike';
import {
  NYTHRAXIS_BONE_STORM_AURA_ID,
  NYTHRAXIS_BONE_STORM_RADIUS,
  NYTHRAXIS_BONE_STORM_WHIRL_TICK_MAX_HP_NORMAL,
} from '../sim/nythraxis_bone_storm';
import {
  NYTHRAXIS_DREAD_CURSE_AURA_ID,
  NYTHRAXIS_DREAD_CURSE_DURATION,
  NYTHRAXIS_DREAD_CURSE_EVERY,
  NYTHRAXIS_DREAD_CURSE_HIT_MAX_HP_NORMAL,
  NYTHRAXIS_DREAD_CURSE_MAX_STACKS,
  NYTHRAXIS_DREAD_CURSE_PER_STACK_NORMAL,
  NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS,
} from '../sim/nythraxis_dread_curse';
import {
  NYTHRAXIS_CROWN_ENDURES_AURA_ID,
  NYTHRAXIS_CROWN_ENDURES_HASTE_AURA_ID,
  NYTHRAXIS_ENRAGE_HASTE_BONUS,
} from '../sim/nythraxis_enrage_clock';
import { NYTHRAXIS_KINGS_WRATH_AURA_ID } from '../sim/nythraxis_kings_wrath';
import type { AuraKind } from '../sim/types';
import {
  CAT_FORM_MOVE_MULT,
  ENRAGE_DMG_DONE,
  ENRAGE_HASTE_PCT,
  ENRAGE_MOVE_MULT,
  FAERIE_FIRE_ARMOR_PCT,
  RECKLESSNESS_RAGE_GEN,
  SUNDER_ARMOR_PCT_PER_STACK,
} from '../sim/types';
import { VARKHUL_ASSEMBLY_BURDEN_TICK_SECONDS } from '../sim/varkhul_assembly';
import {
  VARKHUL_SHARED_PYRE_AURA_ID,
  VARKHUL_SHARED_PYRE_RAID_DAMAGE_PER_MISSING,
  VARKHUL_SHARED_PYRE_REQUIRED_NORMAL,
  VARKHUL_SHARED_PYRE_TOTAL_DAMAGE_HEROIC,
  VARKHUL_SHARED_PYRE_TOTAL_DAMAGE_NORMAL,
} from '../sim/varkhul_shared_pyre';
import { bastionAuraEffectDescriptor } from './bastion_aura_effect';
import { breathAuraEffectDescriptor } from './breath_aura_effect';
import { councilAuraEffectDescriptor } from './council_aura_effect';
import { cryptAuraEffectDescriptor } from './crypt_aura_effect';
import { finalAuraEffectDescriptor } from './final_aura_effect';
import { gourdlightAuraEffectDescriptor } from './gourdlight_aura_effect';
import { hardEnrageAuraEffectDescriptor } from './hard_enrage_aura_effect';
import { heatAuraEffectDescriptor } from './heat_aura_effect';
import { quenchAuraEffectDescriptor } from './quench_aura_effect';
import { sanctumAuraEffectDescriptor } from './sanctum_aura_effect';
import { templeAuraEffectDescriptor } from './temple_aura_effect';
import { type TrinketAuraViewer, trinketAuraEffectDescriptor } from './trinket_aura_effect';
import { wildheartAuraEffectDescriptor } from './wildheart_aura_effect';

export type AuraSchool = 'physical' | 'fire' | 'frost' | 'arcane' | 'shadow' | 'holy' | 'nature';

// Structural subset of Aura the descriptor needs; keeps this module decoupled from
// the full sim Aura shape so a Vitest can drive it with plain literals.
export interface AuraEffectInput {
  id?: string;
  kind: AuraKind;
  value: number;
  value2?: number;
  value3?: number;
  tickInterval?: number;
  school?: AuraSchool;
  stacks?: number;
  poolPct?: number;
  charges?: number;
}

export interface AuraEffectDescriptor {
  // dotted hudChrome.auraEffect.* key the HUD renders via t(key, values)
  key: string;
  // raw numbers to splice in; the consumer runs each through formatNumber
  nums?: Record<string, number>;
  // when set, the consumer injects the localized school name as {school}
  school?: AuraSchool;
}

const round = (n: number): number => Math.round(n);
// percent a multiplier raises/lowers a quantity, e.g. mult 1.4 -> 40, 0.5 -> 50
const pctFromMult = (mult: number): number => Math.abs(round((mult - 1) * 100));
// percent from a 0..1 fraction, e.g. 0.3 -> 30
const pctFromFrac = (frac: number): number => Math.abs(round(frac * 100));

const KEY = 'hudChrome.auraEffect';

export function auraEffectMaximumFractionDigits(value: number): number {
  return Number.isInteger(value) ? 0 : 1;
}

// Flat stat buffs share one shape: positive raises the stat, negative lowers it.
const flatStat = (statKey: string, value: number): AuraEffectDescriptor => ({
  key: `${KEY}.${value < 0 ? 'reduce' : 'increase'}.${statKey}`,
  nums: { value: Math.abs(round(value)) },
});

/**
 * Describe an aura's gameplay effect. This switch is intentionally exhaustive:
 * adding an AuraKind without player-facing explanation is a compile-time error.
 */
export function auraEffectDescriptor(
  a: AuraEffectInput,
  // The local player, for their own trinket auras whose amount scales with
  // their live power (trinket_aura_effect.ts); omitted, those read number-free.
  viewer?: TrinketAuraViewer,
): AuraEffectDescriptor | null {
  // Every trinket aura explains itself in full (its generic kind line would
  // not say what the trinket does with it).
  const trinket = trinketAuraEffectDescriptor(a, viewer);
  if (trinket) return trinket;
  // Gourdlight Eve's encounter auras say their rule (gourdlight_aura_effect.ts).
  const gourdlight = gourdlightAuraEffectDescriptor(a);
  if (gourdlight) return gourdlight;
  // The Wildheart Basin's marks and boss auras say their rule (wildheart_aura_effect.ts).
  const basin = wildheartAuraEffectDescriptor(a);
  if (basin) return basin;
  // The Gravewyrm Sanctum's boss auras say their rule (sanctum_aura_effect.ts).
  const sanctum = sanctumAuraEffectDescriptor(a);
  if (sanctum) return sanctum;
  // Forge-Fury, the Smith's Heart's hard enrage, says its rule (hard_enrage_aura_effect.ts).
  const forgeFury = hardEnrageAuraEffectDescriptor(a);
  if (forgeFury) return forgeFury;
  // The Smith's Heart's Masterless Strength says its rules and marks
  // (final_aura_effect.ts; before the Breath's, which share the wind's id).
  const final = finalAuraEffectDescriptor(a);
  if (final) return final;
  // The Smith's Heart's Hammer Council marks say theirs (council_aura_effect.ts).
  const council = councilAuraEffectDescriptor(a);
  if (council) return council;
  // The Guardian of the Breath's wind, calm and storm say theirs (breath_aura_effect.ts).
  const breath = breathAuraEffectDescriptor(a);
  if (breath) return breath;
  // The Guardian of the Quench's cold, ice and blades say theirs (quench_aura_effect.ts).
  const quench = quenchAuraEffectDescriptor(a);
  if (quench) return quench;
  // The Guardian of the Heat's marks and phases say theirs (heat_aura_effect.ts).
  const heat = heatAuraEffectDescriptor(a);
  if (heat) return heat;
  // The Sunken Bastion's marks say theirs (bastion_aura_effect.ts).
  const bastion = bastionAuraEffectDescriptor(a);
  if (bastion) return bastion;
  // The Hollow Crypt's trash and wing-boss marks say theirs (crypt_aura_effect.ts).
  const crypt = cryptAuraEffectDescriptor(a);
  if (crypt) return crypt;
  // The Drowned Temple's boss auras say theirs (temple_aura_effect.ts).
  const temple = templeAuraEffectDescriptor(a);
  if (temple) return temple;
  // This is a four-second placement marker, not a damage-taken modifier. Its
  // countdown and localized name are the complete tooltip; the generic
  // vulnerability copy would misleadingly claim that it adds 0% damage taken.
  if (a.id === VARKHUL_CINDER_ORBS_AURA_ID) return null;
  // Shadow Choir's ability description explains its conversion; it grants no damage bonus.
  if (a.id === 'choir_of_deliverance' && a.kind === 'buff_dmg_done' && a.value === 0) return null;
  if (a.id === 'priest_stilled_mind_crit') {
    return { key: `${KEY}.stilledMindCrit`, nums: {} };
  }
  if (a.id === VARKHUL_ASSEMBLY_FIXATE_AURA_ID) {
    return { key: `${KEY}.varkhulSentinelsGaze`, nums: {} };
  }
  if (a.id === VARKHUL_ASSEMBLY_CORE_AURA_ID) {
    return {
      key: `${KEY}.varkhulMoltenCore`,
      nums: { interval: VARKHUL_ASSEMBLY_BURDEN_TICK_SECONDS, min: 2, max: 10 },
    };
  }
  if (a.id === VARKHUL_ASSEMBLY_LINK_AURA_ID) {
    return {
      key: `${KEY}.varkhulForgeLink`,
      nums: {},
    };
  }
  if (a.id === VARKHUL_FORGE_BEAM_EXPOSURE_AURA_ID) {
    return { key: `${KEY}.varkhulCrucibleExposure`, nums: {} };
  }
  if (a.id === 'shaman_mending_current') {
    return a.poolPct !== undefined
      ? { key: `${KEY}.mendingCurrentPercent`, nums: { pct: round(a.poolPct) } }
      : { key: `${KEY}.mendingCurrent`, nums: { value: round(a.value) } };
  }
  // Balgath's Barrow Burden: the same shared-soak split, so the same sentence, priced
  // from the mark itself (value2 is the total fraction, stacks the players it asks for).
  if (a.id === BURDEN_AURA_ID) {
    const players = Math.max(1, Math.floor(a.stacks ?? 4));
    const total = pctFromFrac(a.value2 ?? 0);
    return {
      key: `${KEY}.sharedPyre`,
      nums: { total, players, perPlayer: round(total / players) },
    };
  }
  if (a.id === 'ignivar_shared_pyre') {
    const total = pctFromFrac(IGNIVAR_SOAK_SHARED_MAX_HP);
    return {
      key: `${KEY}.sharedPyre`,
      nums: {
        total,
        players: IGNIVAR_SOAK_REQUIRED_PLAYERS,
        perPlayer: round(total / IGNIVAR_SOAK_REQUIRED_PLAYERS),
      },
    };
  }
  if (a.id === VARKHUL_SHARED_PYRE_AURA_ID) {
    const players = Math.max(1, Math.floor(a.stacks ?? VARKHUL_SHARED_PYRE_REQUIRED_NORMAL));
    const total = pctFromFrac(
      a.value2 !== undefined && a.value2 > 0
        ? a.value2
        : players > VARKHUL_SHARED_PYRE_REQUIRED_NORMAL
          ? VARKHUL_SHARED_PYRE_TOTAL_DAMAGE_HEROIC
          : VARKHUL_SHARED_PYRE_TOTAL_DAMAGE_NORMAL,
    );
    return {
      key: `${KEY}.varkhulSharedPyre`,
      nums: {
        total,
        players,
        perPlayer: round(total / players),
        missingPenalty: pctFromFrac(VARKHUL_SHARED_PYRE_RAID_DAMAGE_PER_MISSING),
      },
    };
  }
  if (a.id === VARKHUL_MAKERS_BRAND_AURA_ID) {
    return {
      key: `${KEY}.makersBrand`,
      nums: {
        duration: VARKHUL_MAKERS_BRAND_DURATION,
        max: VARKHUL_MAKERS_BRAND_MAX_STACKS,
        pct: pctFromFrac(VARKHUL_MAKERS_BRAND_PER_STACK),
        swap: VARKHUL_MAKERS_BRAND_TANK_SWAP_STACKS,
      },
    };
  }
  if (
    a.id === NYTHRAXIS_ASCENSION_HASTE_AURA_ID ||
    a.id === NYTHRAXIS_BOUND_STUN_AURA_ID ||
    a.id === NYTHRAXIS_CROWN_ENDURES_HASTE_AURA_ID
  ) {
    return null;
  }
  if (a.id === NYTHRAXIS_ASCENSION_AURA_ID) {
    return {
      key: `${KEY}.nythraxisAscension`,
      nums: {
        stacks: Math.max(1, Math.trunc(a.stacks ?? 1)),
        pct: pctFromFrac(a.value),
      },
    };
  }
  if (a.id === NYTHRAXIS_BOUND_AURA_ID) {
    return {
      key: `${KEY}.nythraxisBound`,
      nums: {
        pct: pctFromFrac(NYTHRAXIS_BOUND_VULNERABILITY),
        // The burn window is per difficulty and rides the aura's value2.
        duration: a.value2 ?? NYTHRAXIS_BOUND_SECONDS_NORMAL,
      },
    };
  }
  if (a.id === NYTHRAXIS_UNBOUND_AURA_ID) {
    return {
      key: `${KEY}.nythraxisUnbound`,
      nums: { pct: pctFromFrac(a.value) },
    };
  }
  if (a.id === NYTHRAXIS_KINGS_WRATH_AURA_ID) {
    return {
      key: `${KEY}.nythraxisKingsWrath`,
      nums: { pct: pctFromFrac(a.value) },
    };
  }
  if (a.id === NYTHRAXIS_BONE_STORM_AURA_ID) {
    return {
      key: `${KEY}.nythraxisBoneStorm`,
      nums: {
        // The whirl tick is per difficulty and rides the aura's value2; a
        // mirror that has not carried it yet falls back to the normal number.
        tick: pctFromFrac(a.value2 ?? NYTHRAXIS_BONE_STORM_WHIRL_TICK_MAX_HP_NORMAL),
        radius: NYTHRAXIS_BONE_STORM_RADIUS,
      },
    };
  }
  if (a.id === NYTHRAXIS_CROWN_ENDURES_AURA_ID) {
    return {
      key: `${KEY}.nythraxisCrownEndures`,
      nums: {
        stacks: Math.max(1, Math.trunc(a.stacks ?? 1)),
        pct: pctFromFrac(a.value),
        haste: pctFromFrac(NYTHRAXIS_ENRAGE_HASTE_BONUS),
      },
    };
  }
  if (a.id === NYTHRAXIS_DREAD_CURSE_AURA_ID) {
    // The aura's value is stacks x per-stack, and the per-stack bonus is the one
    // number heroic changes (nythraxis_dread_curse.ts), so read it back off the
    // live aura instead of guessing the difficulty; a mirror that has not
    // carried the value yet falls back to the normal-mode bonus.
    const stacks = Math.max(1, Math.trunc(a.stacks ?? 1));
    const perStackFrac = a.value > 0 ? a.value / stacks : NYTHRAXIS_DREAD_CURSE_PER_STACK_NORMAL;
    return {
      key: `${KEY}.nythraxisDreadCurse`,
      nums: {
        perStack: pctFromFrac(perStackFrac),
        duration: NYTHRAXIS_DREAD_CURSE_DURATION,
        stacks,
        max: NYTHRAXIS_DREAD_CURSE_MAX_STACKS,
        pct: pctFromFrac(perStackFrac * stacks),
        hit: pctFromFrac(a.value2 ?? NYTHRAXIS_DREAD_CURSE_HIT_MAX_HP_NORMAL),
        every: NYTHRAXIS_DREAD_CURSE_EVERY,
        swap: NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS,
      },
    };
  }
  if (a.id === NYTHRAXIS_IMPALED_AURA_ID) {
    // Unbreakable encounter stun with a per-second max-health drain the aura does
    // not carry (the driver reads the difficulty); both tiers are spelled.
    return {
      key: `${KEY}.nythraxisImpaled`,
      nums: {
        normal: pctFromFrac(NYTHRAXIS_IMPALED_TICK_MAX_HP_NORMAL),
        heroic: pctFromFrac(NYTHRAXIS_IMPALED_TICK_MAX_HP_HEROIC),
        interval: NYTHRAXIS_IMPALED_TICK_SECONDS,
      },
    };
  }
  if (a.id === 'temporal_hourglass' && a.kind === 'stasis') {
    return { key: `${KEY}.temporalHourglass`, nums: {} };
  }
  // A slumbering world boss in bed (src/sim/mob/slumber.ts): a value-zero buff_dr whose
  // whole job is to tell the raid he is asleep, so it must never fall through to the
  // generic "reduces damage by 0%" line.
  if (a.id === 'slumber' && a.kind === 'buff_dr') {
    // value2 1: a NIGHT sleeper (Old Thatchgrin hanging on his pole by day)
    if (a.value2 === 1) return { key: `${KEY}.slumberNight`, nums: {} };
    return { key: `${KEY}.slumber`, nums: {} };
  }
  // The drill yard's effigy (src/sim/muster_effigy.ts): its plank hide, and a player's own
  // open window on it (an inert timer; the window's truth lives on the muster army).
  if (a.id === EFFIGY_WARD_AURA_ID && a.kind === 'buff_dr') {
    return { key: `${KEY}.effigyPlankHide`, nums: { pct: pctFromFrac(a.value) } };
  }
  if (a.id === EFFIGY_OPENED_AURA_ID && a.kind === 'internal_cd') {
    return { key: `${KEY}.effigyLanternOut`, nums: {} };
  }
  if (a.id === 'heating_up' && a.kind === 'internal_cd') {
    return { key: `${KEY}.heatingUp`, nums: {} };
  }
  if (a.id === 'convergence_mark' && a.kind === 'internal_cd') {
    return { key: `${KEY}.elementalConvergencePrimed`, nums: {} };
  }
  if (a.id === 'galeheart_weapon' && a.kind === 'imbue') {
    return {
      key: `${KEY}.galeheartWeapon`,
      nums: {
        steps: WARSPIRIT_CADENCE_STEPS,
        count: GALEHEART_ECHO_COUNT,
        pct: pctFromFrac(GALEHEART_ECHO_DAMAGE),
      },
    };
  }
  if (a.id === 'elemental_trance' && a.kind === 'buff_dr') {
    return {
      key: `${KEY}.elementalTrance`,
      nums: { pct: pctFromFrac(a.value), mana: pctFromFrac(ELEMENTAL_TRANCE_MANA_PCT) },
    };
  }
  // v0.42.0 Coldsight (docs/design/class-balance-v042.md): the banked
  // opportunity a completed Fevered Draw grants. Shown on the buff itself
  // (per the design's "show the charge on the existing aura surface") since
  // whether it is armed is conditional state a static ability tooltip can't
  // reflect.
  if (a.id === COLDSIGHT_READ_AURA_ID && a.kind === 'hunter_coldsight_read') {
    return {
      key: `${KEY}.coldsightRead`,
      nums: {
        longDrawPct: pctFromMult(COLDSIGHT_READ_LONG_DRAW_MULT),
        fellShotPct: pctFromMult(COLDSIGHT_READ_FELL_SHOT_MULT),
      },
    };
  }
  if (a.kind === 'hunter_ferocity') {
    const stacks = Math.min(3, Math.max(0, Math.trunc(a.stacks ?? a.value)));
    return { key: `${KEY}.hunterFerocity`, nums: { stacks, pct: stacks * 10 } };
  }
  // Rogue spec-engine states (combat/rogue_engines.ts): the tooltip must teach
  // the interaction, not just name the buff (owner playtest: players should
  // never need the design doc to know what a stage or pip is for).
  if (a.id === 'venom_ritual' && a.kind === 'venom_ritual') {
    return {
      key: `${KEY}.venomRitual`,
      nums: { stacks: a.stacks ?? 1, max: VENOM_RITUAL_STAGES },
    };
  }
  if (a.id === 'gloam' && a.kind === 'gloam') {
    return { key: `${KEY}.gloam`, nums: { stacks: a.stacks ?? 1, max: GLOAM_STAGES } };
  }
  if (a.id === 'redline' && a.kind === 'redline') {
    return {
      key: `${KEY}.redline`,
      nums: {
        stacks: a.stacks ?? 1,
        max: REDLINE_MAX_DEPTH,
        pct: pctFromFrac(KNOCKOUT_PER_PIP),
      },
    };
  }
  if (a.id === 'veilstrike' && a.kind === 'buff_dmg_done') {
    return { key: `${KEY}.veilstrikeWindow`, nums: { pct: pctFromFrac(a.value) } };
  }
  if (a.id === 'veiled_edge' && a.kind === 'veiled_edge') {
    // v0.42 (docs/design/class-balance-v042.md, "Skulduggery"): the
    // repeatable veil-window Edge bonus was halved (+100% -> +50%, Ashveil
    // 4pc +200% -> +100%), so the number must read the aura's actual armed
    // VALUE (`veiledEdgeArmValue`, base VEILED_EDGE_BONUS or the set bonus)
    // rather than a hardcoded "double". `veiledEdgeStrike`, not the old
    // `veiledEdge` key: see the hud_chrome.ts catalog comment for why this
    // could not reuse the original key.
    return { key: `${KEY}.veiledEdgeStrike`, nums: { pct: pctFromFrac(a.value) } };
  }
  if (a.kind === 'dusk_economy') {
    return { key: `${KEY}.duskEconomy`, nums: { pct: pctFromFrac(a.value) } };
  }
  if (a.id === 'moontide' && a.kind === 'moontide') {
    return { key: `${KEY}.moontide`, nums: { stacks: a.stacks ?? 0, max: MOONTIDE_STAGES } };
  }
  if (a.id === 'old_blood' && a.kind === 'old_blood') {
    return {
      key: `${KEY}.oldBlood`,
      nums: { stacks: a.stacks ?? 0, max: OLD_BLOOD_STAGES },
    };
  }
  if (a.id === 'verdance' && a.kind === 'verdance') {
    return {
      key: `${KEY}.verdance`,
      nums: { stacks: a.stacks ?? 0, max: VERDANCE_STAGES },
    };
  }
  if (a.kind === 'internal_cd') {
    if (a.id === BRUIN_RUSH_WINDOW_ID) {
      return {
        key: `${KEY}.bruinRushWindow`,
        nums: { pct: pctFromMult(PIN_SLOW_MULT), sec: PIN_DURATION },
      };
    }
    if (a.id === 'colossal_might_cap' || a.id === 'overflowing_power_cap') {
      return { key: `${KEY}.cooldownCap`, nums: { used: round(a.value), cap: 10 } };
    }
    if (a.id === 'funeral_harvest_lockout') {
      return { key: `${KEY}.funeralHarvestLock` };
    }
    if (a.id === 'wlk_leaden_root_lock') {
      return { key: `${KEY}.leadenHexLock` };
    }
    if (a.id === 'wlk_forbidden_reflection') {
      return { key: `${KEY}.forbiddenReflectionReady` };
    }
    if (a.id === 'wlk_forbidden_reflection_lock') {
      return { key: `${KEY}.forbiddenReflectionLock` };
    }
  }
  // Thornhollow Fields' carried-flag buff. Unlike every other row here it does not
  // describe a stat: it names the AFFORDANCE, because right-click-to-drop is
  // otherwise undiscoverable and this hover is the only surface that can teach it.
  if (a.id === 'bg_carried_flag' && a.kind === 'flag_carried') {
    return { key: `${KEY}.carriedFlag`, nums: {} };
  }
  if (a.id === 'world_quest_delivery_cargo' && a.kind === 'world_quest_cargo') {
    return {
      key: `${KEY}.carryingFreight`,
      nums: { pct: pctFromMult(a.value) },
    };
  }
  switch (a.kind) {
    case 'dot':
      return {
        key: `${KEY}.dot`,
        nums: { value: round(a.value), interval: a.tickInterval ?? 1 },
        school: a.school,
      };
    case 'hot':
      return { key: `${KEY}.hot`, nums: { value: round(a.value), interval: a.tickInterval ?? 1 } };
    case 'absorb':
      return { key: `${KEY}.absorb`, nums: { value: round(a.value) }, school: a.school };
    case 'heal_absorb':
      return { key: `${KEY}.healAbsorb`, nums: { value: round(a.value) } };
    case 'thorns':
      return { key: `${KEY}.thorns`, nums: { value: round(a.value) }, school: a.school };
    case 'stasis':
      return { key: `${KEY}.stasis` };

    case 'slow':
      return { key: `${KEY}.slow`, nums: { pct: pctFromMult(a.value) } };
    case 'buff_speed':
      return { key: `${KEY}.speed`, nums: { pct: pctFromMult(a.value) } };
    case 'attackspeed':
      // value multiplies the swing interval: > 1 slower, < 1 faster.
      return {
        key: a.value >= 1 ? `${KEY}.attackSpeedSlow` : `${KEY}.attackSpeedFast`,
        nums: { pct: pctFromMult(a.value) },
      };
    case 'buff_haste':
      // value divides the swing/cast interval: > 1 faster.
      return { key: `${KEY}.haste`, nums: { pct: pctFromMult(a.value) } };
    case 'tongues':
      return { key: `${KEY}.tongues`, nums: { pct: pctFromMult(a.value) } };

    case 'buff_ap':
      return flatStat('ap', a.value);
    case 'buff_str':
      return flatStat('str', a.value);
    case 'debuff_ap':
      return flatStat('ap', -Math.abs(a.value));
    case 'buff_armor':
      return flatStat('armor', a.value);
    case 'buff_spellpower':
      return { key: `${KEY}.increase.sp`, nums: { value: round(a.value) } };
    case 'pet_damage_pct':
      return { key: `${KEY}.petDamage`, nums: { pct: Math.abs(round(a.value)) } };
    case 'pet_spellhaste':
      return { key: `${KEY}.petHaste`, nums: { pct: pctFromFrac(a.value) } };
    case 'buff_spellcrit':
      return { key: `${KEY}.crit`, nums: { pct: pctFromFrac(a.value) } };
    case 'buff_spelldmg':
      return { key: `${KEY}.spellDamage`, nums: { pct: pctFromFrac(a.value) } };
    case 'buff_spellhaste':
      return { key: `${KEY}.spellHaste`, nums: { pct: pctFromFrac(a.value) } };
    case 'sated':
      return { key: `${KEY}.sated` };
    case 'cauterize_fatigue':
      return { key: `${KEY}.cauterizeFatigue` };
    case 'seasonal_cosmetic':
      return { key: `${KEY}.seasonalCosmetic` };
    case 'cast_shield':
      return { key: `${KEY}.castShield` };
    // Mage empowerment moments (owner playtest: every worn buff should read).
    case 'combustion':
      return { key: `${KEY}.combustionCrit`, nums: {} };
    case 'overload':
      return { key: `${KEY}.overloadNext`, nums: { pct: pctFromFrac(a.value) } };
    case 'power_echo':
      return { key: `${KEY}.powerEchoNext`, nums: { pct: pctFromFrac(a.value) } };
    case 'ice_floes':
      return { key: `${KEY}.iceFloesCasts`, nums: { n: round(a.value) } };
    case 'next_cast_free':
      return { key: `${KEY}.freeCast`, nums: {} };
    case 'next_execute_free':
      return { key: `${KEY}.freeExecute` };
    case 'next_cast_instant':
      if (a.id === BENISON_WHISPER_AURA_ID) {
        return { key: `${KEY}.benisonWhisper`, nums: { pct: pctFromFrac(a.value) } };
      }
      return { key: `${KEY}.instantCast`, nums: {} };
    case 'benison_prayers':
      return {
        key: `${KEY}.benisonPrayers`,
        nums: { pct: pctFromFrac(a.value) },
      };
    case 'next_cast_cheap':
      return { key: `${KEY}.cheapCast`, nums: { pct: pctFromFrac(a.value) } };
    case 'paladin_radiant_resonance':
      return {
        key: `${KEY}.radiantResonance`,
        nums: { pct: pctFromFrac(a.value), castTime: 1.5 },
      };
    case 'paladin_solar_reprisal':
      return {
        key: `${KEY}.solarReprisal`,
        nums: { pct: pctFromFrac(a.value) },
      };
    case 'paladin_dawns_wrath':
      return {
        key: `${KEY}.dawnsWrath`,
        nums: { pct: pctFromFrac(a.value) },
      };
    case 'resource_sap':
      return { key: `${KEY}.resourceSap`, nums: { value: round(a.value), interval: 2 } };
    case 'next_attack_crit':
      return { key: `${KEY}.nextAttackCrit` };
    case 'heal_echo':
      return {
        key: `${KEY}.healEcho`,
        nums: { value: round(a.value), threshold: pctFromFrac(a.value2 ?? 0) },
      };
    case 'buff_int':
      return flatStat('int', a.value);
    case 'buff_agi':
      return flatStat('agi', a.value);
    case 'buff_sta':
      return flatStat('sta', a.value);
    case 'buff_spi':
      return flatStat('spi', a.value);
    case 'buff_allstats':
      return flatStat('allStats', a.value);
    case 'buff_allstats_pct':
      // Percentage drain on the whole stat block (The Keeper's Toll / Resurrection
      // Sickness and Unstuck Sickness both carry value -0.75 -> "Reduces all attributes
      // by 75%"). Always a drain.
      return { key: `${KEY}.allStatsPctReduce`, nums: { pct: pctFromFrac(a.value) } };
    // Percent raid buffs: value is integer percent POINTS (5 = +5%), rendered directly.
    case 'buff_stats_pct':
      return { key: `${KEY}.increasePct.allStats`, nums: { pct: round(a.value) } };
    case 'buff_int_pct':
      return { key: `${KEY}.increasePct.int`, nums: { pct: round(a.value) } };
    case 'buff_sta_pct':
      return { key: `${KEY}.increasePct.sta`, nums: { pct: round(a.value) } };
    case 'buff_armor_pct':
      return { key: `${KEY}.increasePct.armor`, nums: { pct: round(a.value) } };
    case 'buff_ap_pct':
      return { key: `${KEY}.increasePct.ap`, nums: { pct: round(a.value) } };
    case 'buff_dodge':
      // The staggerHit mob affix rides buff_dodge with a NEGATIVE value, so the
      // sign picks the direction (mirrors flatStat).
      return {
        key: `${KEY}.${a.value < 0 ? 'dodgeReduce' : 'dodge'}`,
        nums: { pct: pctFromFrac(a.value) },
      };
    case 'shield_wall':
      return { key: `${KEY}.damageReduction`, nums: { pct: pctFromFrac(a.value) } };
    case 'guardian_ward':
      return { key: `${KEY}.guardianWard`, nums: { pct: pctFromFrac(a.value) } };

    case 'sunder': {
      // Sunder Armor is a PERCENT reduction: SUNDER_ARMOR_PCT_PER_STACK per stack
      // (effectiveArmor max-combines it, not the aura's `value`, which now carries the
      // threat constant). Expose Armor lands the full cap in one cast.
      const stacks = a.stacks ?? 1;
      const pct = round(SUNDER_ARMOR_PCT_PER_STACK * stacks * 100);
      return stacks > 1
        ? { key: `${KEY}.armorPctStacks`, nums: { pct, stacks } }
        : { key: `${KEY}.armorPct`, nums: { pct } };
    }
    case 'faerie_fire':
      // Fixed-percent armor reduction (does not stack with Sunder).
      return { key: `${KEY}.armorPct`, nums: { pct: round(FAERIE_FIRE_ARMOR_PCT * 100) } };
    case 'melting_acid':
      // Percent armor reduction carried on the aura itself; shares the same
      // max-combine group as Sunder and Faerie Fire, so it reads identically.
      return { key: `${KEY}.armorPct`, nums: { pct: pctFromFrac(a.value) } };
    case 'corrode': {
      // Mob corrosion: a FLAT, stacking armor shred (value per stack). Keeps the
      // flat-reduction wording the old shared `sunder` kind used.
      const stacks = a.stacks ?? 1;
      const total = round(a.value * stacks);
      return stacks > 1
        ? { key: `${KEY}.armorFlatStacks`, nums: { value: total, stacks } }
        : { key: `${KEY}.armorFlat`, nums: { value: total } };
    }
    case 'expose':
      // The mob expose affix raises physical damage taken (exposeMult += value).
      return { key: `${KEY}.physVuln`, nums: { pct: pctFromFrac(a.value) } };
    case 'mortal_wound':
      return { key: `${KEY}.mortalWound`, nums: { pct: pctFromFrac(a.value) } };
    case 'vulnerability':
      return { key: `${KEY}.vulnerability`, nums: { pct: pctFromFrac(a.value) } };
    case 'spellvuln':
      return { key: `${KEY}.spellVuln`, nums: { pct: pctFromFrac(a.value) } };
    case 'critvuln':
      return { key: `${KEY}.critVuln`, nums: { pct: pctFromFrac(a.value) } };
    case 'cost_tax':
      return { key: `${KEY}.costTax`, nums: { pct: pctFromFrac(a.value) } };
    case 'bleed_vuln':
      return { key: `${KEY}.bleedVuln`, nums: { pct: pctFromFrac(a.value) } };
    case 'vuln_source':
      return { key: `${KEY}.sourceVuln`, nums: { pct: pctFromFrac(a.value) } };
    // A boss's tank-swap stacks (combat/swing_vuln.ts): its own swings only.
    case 'swing_vuln':
      return { key: `${KEY}.swingVuln`, nums: { pct: pctFromFrac(a.value) } };

    // Crowd control / silence-family: the meaningful summary is the restriction,
    // not a number.
    case 'stun':
      return { key: `${KEY}.stun` };
    case 'root':
      return { key: `${KEY}.root` };
    case 'incapacitate':
      return { key: `${KEY}.incapacitate` };
    case 'polymorph':
      return { key: `${KEY}.polymorph` };
    case 'hex':
      // Weakening Hex throttles outgoing damage AND healing by (1 - value); it is
      // not a loss-of-control effect.
      return { key: `${KEY}.hex`, nums: { pct: pctFromFrac(a.value) } };
    case 'blind':
      return { key: `${KEY}.blind` };
    case 'silence':
      return { key: `${KEY}.silence` };
    case 'disarm':
      return { key: `${KEY}.disarm` };
    case 'lockout':
      return { key: `${KEY}.lockout` };

    case 'imbue':
      return { key: `${KEY}.imbue` };
    case 'stealth':
      return { key: `${KEY}.stealth`, nums: { pct: pctFromMult(a.value) } };
    case 'form_bear':
      return { key: `${KEY}.formBear` };
    case 'form_cat':
      // The aura value is the threat multiplier; the speed is the constant
      // moveSpeedMult reads, so the buff line resolves it the same way.
      return { key: `${KEY}.wolfForm`, nums: { pct: pctFromMult(CAT_FORM_MOVE_MULT) } };
    case 'form_travel':
      return { key: `${KEY}.formTravel`, nums: { pct: pctFromMult(a.value) } };
    case 'battle_stance':
      return { key: `${KEY}.battleStance` };
    case 'berserker_stance':
      return { key: `${KEY}.berserkerStance` };
    case 'form_fireball':
      return { key: `${KEY}.formFireball`, nums: { pct: pctFromMult(a.value) } };
    case 'form_moonkin':
      return { key: `${KEY}.formMoonkin`, nums: { pct: 20, armorPct: 50 } };
    case 'form_sporemender':
      return {
        key: `${KEY}.formSporemender`,
        nums: {
          pct: Math.round(SPOREMENDER_HEALING_DONE_PCT * 100),
          armorPct: Math.round((SPOREMENDER_ARMOR_MULT - 1) * 100),
          slowPct: Math.round((1 - SPOREMENDER_MOVE_SPEED_MULT) * 100),
        },
      };
    case 'form_shadow':
      return { key: `${KEY}.formShadow`, nums: { pct: Math.abs(round(a.value)) } };
    case 'soul_fragments':
      return {
        key: `${KEY}.resourceCount`,
        nums: { value: a.stacks ?? round(a.value), max: 5 },
      };
    case 'form_lich':
      return { key: `${KEY}.formLich`, nums: { targets: 2, pct: 50 } };
    case 'affliction_doom':
      return {
        key: `${KEY}.resourceCount`,
        nums: { value: a.stacks ?? round(a.value), max: 100 },
      };
    case 'affliction_eye':
      return {
        key: `${KEY}.afflictionEye`,
        nums: { interval: a.tickInterval ?? 2.5, pct: 100 },
      };
    case 'affliction_eye_secondary':
      return { key: `${KEY}.afflictionEyeSecondary`, nums: { doomPct: 50, echoPct: 35 } };
    case 'affliction_accomplice':
      return {
        key: `${KEY}.afflictionAccomplice`,
        nums: { value: round(a.value), interval: 2 },
      };
    case 'affliction_violence':
      return {
        key: `${KEY}.afflictionViolence`,
        nums: {
          charges: a.charges ?? 1,
          doom: round(a.value),
          damage: round(a.value2 ?? 0),
        },
      };
    case 'affliction_vicarious':
      return { key: `${KEY}.afflictionVicarious`, nums: { pct: 20, max: round(a.value) } };
    case 'affliction_possession':
      return { key: `${KEY}.afflictionPossession`, nums: {} };
    case 'affliction_judgment':
      return {
        key: `${KEY}.afflictionJudgment`,
        nums: { eyePct: 100, sentencePct: 20, refund: round(a.value) },
      };
    case 'affliction_litany':
      return {
        key: `${KEY}.afflictionLitany`,
        nums: {
          damage: round(a.value),
          targets: round(a.value3 ?? 0),
          radius: round(a.value2 ?? 0),
        },
      };
    case 'affliction_fate_threads': {
      const stacks = a.stacks ?? round(a.value);
      return {
        key: `${KEY}.afflictionFateThreads`,
        nums: { stacks, sentencePct: stacks * 6, doom: stacks },
      };
    }
    case 'affliction_consume_threads': {
      const stacks = a.stacks ?? round(a.value);
      return { key: `${KEY}.afflictionConsumeThreads`, nums: { stacks, doom: stacks } };
    }
    case 'necromancy_harvest_mark':
      return { key: `${KEY}.necromancyHarvestMark` };
    case 'necromancy_ossuary_mark':
      return {
        key: `${KEY}.necromancyOssuaryMark`,
        nums: {
          storedPct: pctFromFrac(a.value),
          lancePct: pctFromFrac(a.value2 ?? 0),
          radius: round(a.value3 ?? 0),
        },
      };
    case 'necromancy_death_echo':
      return { key: `${KEY}.necromancyDeathEcho`, nums: { radius: 6 } };
    case 'warlock_anchor':
      return { key: `${KEY}.warlockAnchor`, nums: { range: 40 } };
    case 'form_metamorph':
      return { key: `${KEY}.formMetamorph`, nums: { pct: 35 } };
    case 'buff_energyregen':
      return { key: `${KEY}.energyRegen`, nums: { pct: pctFromFrac(a.value) } };
    case 'defensive_stance':
      return { key: `${KEY}.defensiveStance` };
    case 'righteous_fury':
      return { key: `${KEY}.righteousFury` };
    case 'overpower_charge': {
      const stacks = a.stacks ?? 1;
      return {
        key: `${KEY}.overpowerCharge`,
        nums: { stacks, pct: pctFromFrac(a.value) * stacks },
      };
    }
    case 'sweeping_strikes':
      return { key: `${KEY}.sweepingStrikes`, nums: { pct: 100, targets: 1 } };
    case 'fingers_of_frost':
      return { key: `${KEY}.fingersOfFrost`, nums: { charges: a.stacks ?? 1, pct: 300 } };
    case 'brain_freeze':
      return { key: `${KEY}.brainFreeze` };
    case 'winters_chill':
      return { key: `${KEY}.wintersChill`, nums: { charges: a.charges ?? 1 } };
    case 'icicles':
      return { key: `${KEY}.icicles`, nums: { value: a.stacks ?? 1, max: 5 } };
    case 'destruction_ruin':
      return {
        key: `${KEY}.resourceCount`,
        nums: { value: a.stacks ?? round(a.value), max: 5 },
      };
    case 'desolation':
      return {
        key: `${KEY}.desolation`,
        nums: { charges: a.stacks ?? 1, castPct: 30 },
      };
    case 'ruinous_brand':
      return {
        key: `${KEY}.ruinousBrand`,
        nums: { charges: a.stacks ?? 1, otherPct: pctFromFrac(a.value), selfPct: 25 },
      };
    case 'duskfire_claim':
      return { key: `${KEY}.duskfireClaim`, nums: { value: Math.max(1, round(a.value)) } };
    case 'pyre_guardian':
      return {
        key: `${KEY}.pyreGuardian`,
        nums: { ruin: 1, ruinInterval: 1, damage: 84, damageInterval: 2, radius: 8 },
      };
    case 'perfect_moment':
      return { key: `${KEY}.perfectMoment` };

    // Fiesta power-ups: value is a body-size / jump-height multiplier.
    case 'buff_scale':
      return { key: `${KEY}.scale`, nums: { pct: pctFromMult(a.value) } };
    case 'buff_jump':
      return { key: `${KEY}.jump`, nums: { pct: pctFromMult(a.value) } };

    // Rune of Power / Elemental Convergence, and Direhowl's demoralize in its
    // negative pct form: the bearer DEALS less damage (pctFromFrac abs()es it).
    case 'buff_dmg_done':
      return {
        key: a.value < 0 ? `${KEY}.dmgDoneReduce` : `${KEY}.dmgDone`,
        nums: { pct: pctFromFrac(a.value) },
      };

    // Warrior choice-row auras. Value semantics follow the live consumers:
    //   - buff_crit/buff_rage_gen: 0..1 fraction added to crit chance / rage gen.
    //   - buff_reckless: value is the crit fraction; the rage-gen half is the
    //     fixed RECKLESSNESS_RAGE_GEN rageGenAuraMult applies.
    //   - buff_avatar: value is the damage-dealt fraction (the colossus body
    //     scale is the cosmetic AVATAR_SCALE, not shown).
    //   - bloodbath: value is the TOTAL crit+damage fraction (stack-scaled).
    //   - die_by_sword: value is the damage-taken cut dealDamage applies.
    //   - sanguine: value is the swing-interval multiplier (< 1 = faster; shown
    //     as the attacks-per-second gain, 1/value - 1) and value2 the damage
    //     fraction.
    case 'buff_crit':
      return { key: `${KEY}.crit`, nums: { pct: pctFromFrac(a.value) } };
    case 'buff_rage_gen':
      return { key: `${KEY}.rageGen`, nums: { pct: pctFromFrac(a.value) } };
    case 'buff_reckless':
      return {
        key: `${KEY}.reckless`,
        nums: { pct: pctFromFrac(a.value), ragePct: pctFromFrac(RECKLESSNESS_RAGE_GEN) },
      };
    case 'buff_avatar':
      return { key: `${KEY}.avatar`, nums: { pct: pctFromFrac(a.value) } };
    case 'bloodbath':
      return { key: `${KEY}.bloodbath`, nums: { pct: pctFromFrac(a.value) } };
    case 'die_by_sword':
      return { key: `${KEY}.dieBySword`, nums: { pct: pctFromFrac(a.value) } };
    case 'sanguine':
      // The haste half is shown as the attacks-per-second gain (1/mult - 1),
      // so the designed 10% (mult 1/1.1) reads exactly 10%, not 9%.
      return {
        key: `${KEY}.sanguine`,
        nums: {
          hastePct: a.value > 0 ? Math.abs(round((1 / a.value - 1) * 100)) : 0,
          dmgPct: pctFromFrac(a.value2 ?? 0),
        },
      };
    case 'battle_trance':
      // The warrior free-strike proc: the summary is the covered abilities,
      // not a number (their names are baked per locale in the catalog value).
      return { key: `${KEY}.battleTrance` };
    case 'revenge_free':
      return { key: `${KEY}.revengeFree` };
    case 'victory_rush':
      return { key: `${KEY}.victoryRush` };
    case 'buff_maxhp_pct':
      // Rallying Cry: value is the temporary max-health fraction.
      return { key: `${KEY}.maxHpPct`, nums: { pct: pctFromFrac(a.value) } };

    case 'enrage':
      return {
        key: `${KEY}.enrage`,
        nums: {
          damagePct: pctFromFrac(ENRAGE_DMG_DONE),
          hastePct: pctFromFrac(ENRAGE_HASTE_PCT),
          movePct: pctFromMult(ENRAGE_MOVE_MULT),
        },
      };
    case 'sudden_death':
      return { key: `${KEY}.suddenDeath` };
    case 'aoe_echo':
      return { key: `${KEY}.aoeEcho`, nums: { charges: a.charges ?? 1, pct: 40, targets: 4 } };
    case 'sure_crit':
      return { key: `${KEY}.sureCrit`, nums: { charges: a.charges ?? 1 } };
    case 'internal_cd':
      return { key: `${KEY}.internalCooldown` };
    case 'temporal_echo': {
      // The mark's value carries the single-target conversion it was placed
      // with (an individual mark or a Cascada group mark), so classify against
      // the real rates in combat/chronomancy.ts rather than a literal that
      // rots when the individual rate is re-tuned.
      const isGroupMark = a.value <= ECHO_GROUP_CONVERT_SINGLE;
      return {
        key: `${KEY}.temporalEcho`,
        nums: {
          singlePct: pctFromFrac(a.value),
          areaPct: pctFromFrac(isGroupMark ? ECHO_GROUP_CONVERT_AOE : ECHO_CONVERT_AOE),
        },
      };
    }
    case 'arcane_charge': {
      const stacks = a.stacks ?? round(a.value);
      return {
        key: `${KEY}.arcaneCharge`,
        nums: {
          stacks,
          damagePct: stacks * 30,
          castPct: stacks * 5,
          costMult: 2 ** stacks,
        },
      };
    }
    case 'buff_dr':
      return { key: `${KEY}.damageReduction`, nums: { pct: pctFromFrac(a.value) } };
    case 'buff_dr_phys':
      return { key: `${KEY}.physicalReduction`, nums: { pct: pctFromFrac(a.value) } };

    default:
      // NOT exhaustive by design: the class wave adds aura kinds that carry no
      // tooltip descriptor (engine banks, structural presentation, internal
      // markers). They safely render with no effect line rather than forcing a
      // placeholder string, which is the contract auras_view documents.
      return null;
  }
}
