// ---------------------------------------------------------------------------
// GENERATED card data for the descent's Votives (the Votive catalog design doc).
// Edit the catalog table and regenerate rather than hand-editing a card here.
// Each card is one copy's worth: Votives stack without limit, every copy adds
// its effect again (votive_core.ts sumBoonSpecial; MULT keys multiply).
// ---------------------------------------------------------------------------

import type { DelveVotiveTier, DelveVow, PlayerClass } from '../../types';
import type { GlobalModEffect, Role, StatModEffect } from '../talents';

/** Descent effects the modifier pipeline cannot express, read by the descent
 * code (descent.ts) and the Votive effects (delves/votive_effects.ts). Every
 * key is one copy's amount. */
export interface DelveVotiveSpecial {
  // Pact Evolutions (pact_evolutions.ts): counted once, not per copy.
  ablazePct?: number;
  bulwarkPulse?: number;
  critDmgPerLuck?: number;
  echoPower?: number;
  killCdrSec?: number;
  pieceCards?: number;
  spreadBurstPct?: number;
  stormShare?: number;
  trailPower?: number;
  trailReach?: number;
  aoeCut?: number;
  bracing?: number;
  bulwarkPct?: number;
  candleCap?: number;
  candleChance?: number;
  candleSpentPct?: number;
  candles?: number;
  ccCut?: number;
  cdrPct?: number;
  chainPct?: number;
  coinToss?: number;
  comet?: number;
  consumablePct?: number;
  costCut?: number;
  critBurnPct?: number;
  critCdrSec?: number;
  critPer6Luck?: number;
  crown?: number;
  cutPerLuck?: number;
  depthBurnPct?: number;
  dmgPerLuck?: number;
  dmgPerSpeed?: number;
  dodgeHealPct?: number;
  dodgePerSpeed?: number;
  dotEchoChance?: number;
  dotSpread?: number;
  drift?: number;
  echoChance?: number;
  eliteBanePct?: number;
  eliteKillPct?: number;
  eliteMarksBonus?: number;
  emberCritBlast?: number;
  emberResBurnPct?: number;
  emberResPct?: number;
  everwick?: number;
  executePct?: number;
  extraCards?: number;
  finishCopperPct?: number;
  finishMarks?: number;
  finishXpPct?: number;
  firstHitCut?: number;
  firstHitPct?: number;
  flicker?: number;
  floorCdrSec?: number;
  floorCopperBonus?: number;
  floorHealPct?: number;
  floorRestorePerLuck?: number;
  floorShieldPct?: number;
  floorXpBonus?: number;
  fullHpPct?: number;
  fullRespawn?: number;
  gamblerTaken?: number;
  gutter?: number;
  hazardCut?: number;
  hoard?: number;
  jackpot?: number;
  killExplodePct?: number;
  killFreeCastSec?: number;
  killRestorePct?: number;
  killSpeedPct?: number;
  killStackPct?: number;
  lantern?: number;
  ledger?: number;
  leechPct?: number;
  lootChance?: number;
  lowHpGuard?: number;
  luck?: number;
  luckPerSpeed?: number;
  martyr?: number;
  missingHpCap?: number;
  movingRegen?: number;
  nextOfferSmall?: number;
  oocRegenPct?: number;
  oocStride?: number;
  overflowCap?: number;
  overhealStrike?: number;
  perCandleDmg?: number;
  perCandleHp?: number;
  perEmberPct?: number;
  perFloorHp?: number;
  perFloorPct?: number;
  perFloorShield?: number;
  perGraceHeal?: number;
  phoenix?: number;
  pressureExplodePct?: number;
  pressurePct?: number;
  pressureSeal?: number;
  pyreDealt?: number;
  pyreTaken?: number;
  radiantPct?: number;
  rerolls?: number;
  respawnBonus?: number;
  restLuck?: number;
  restOffer?: number;
  slowCut?: number;
  snakeEyes?: number;
  snuffCandles?: number;
  speedPerLuck?: number;
  stillPct?: number;
  stride?: number;
  thornPct?: number;
  trailPct?: number;
  vengeful?: number;
  vigilCap?: number;
  vigilWard?: number;
  vsDottedPct?: number;
  walkingFlame?: number;
  wardResShield?: number;
  wayfarer?: number;
  wheel?: number;
  wickstorm?: number;
  windWard?: number;
}

/** Special keys that combine as 1 - (1 - a)(1 - b) across copies (cuts that
 * must never reach 100%); every other key adds. */
export const DELVE_VOTIVE_MULT_KEYS: ReadonlySet<keyof DelveVotiveSpecial> = new Set([
  'costCut',
  'cdrPct',
  'firstHitCut',
  'slowCut',
  'ccCut',
  'aoeCut',
  'pressureSeal',
  'hazardCut',
]);

export interface DelveVotiveEffect {
  stats?: StatModEffect;
  global?: GlobalModEffect;
}

export type DescentUnlockId =
  | 'kindling'
  | 'first_light'
  | 'candlewatch'
  | 'hallowed_ground'
  // Endless milestones (ENDLESS_MILESTONES): earned by the milestone deeds.
  | 'deep_25'
  | 'deep_50'
  | 'deep_75'
  | 'deep_100';

export interface DelveVotiveDef {
  id: string;
  name: string;
  description: string;
  tier: DelveVotiveTier;
  vow: DelveVow;
  /** Offered only to these classes (undefined = every class). */
  classes?: PlayerClass[];
  /** Offered only to these talent roles (undefined = every role). */
  roles?: Role[];
  effect: DelveVotiveEffect;
  special?: DelveVotiveSpecial;
  /** Joins the pool only once the character has unlocked this ladder rung. */
  requires?: DescentUnlockId;
  /** Offered only on Endless floors. */
  endlessOnly?: boolean;
  /** Never offered while the player holds this Votive. */
  excludedBy?: string;
}

const CASTERS: PlayerClass[] = ['mage', 'warlock', 'priest', 'shaman', 'druid'];
const PHYSICAL: PlayerClass[] = ['warrior', 'rogue', 'paladin', 'hunter', 'shaman', 'druid'];
const HEALERS: PlayerClass[] = ['priest', 'paladin', 'shaman', 'druid'];
const MELEE: PlayerClass[] = ['warrior', 'rogue', 'paladin', 'shaman', 'druid'];
const DOT: PlayerClass[] = ['warlock', 'priest', 'druid', 'hunter', 'rogue'];
const PET: PlayerClass[] = ['hunter', 'warlock'];
const ABSORB: PlayerClass[] = ['priest', 'mage', 'warlock', 'paladin'];

export const DELVE_VOTIVES: Record<string, DelveVotiveDef> = {
  vot_whetted_wick: {
    id: 'vot_whetted_wick',
    name: 'Whetted Wick',
    description: 'Your physical abilities deal 6% more damage.',
    tier: 'c',
    vow: 'ember',
    classes: PHYSICAL,
    effect: { global: { meleeDmgPct: 0.06 } },
  },
  vot_kindled_verse: {
    id: 'vot_kindled_verse',
    name: 'Kindled Verse',
    description: 'Your spells deal 6% more damage.',
    tier: 'c',
    vow: 'ember',
    classes: CASTERS,
    effect: { global: { spellDmgPct: 0.06 } },
  },
  vot_keen_flame: {
    id: 'vot_keen_flame',
    name: 'Keen Flame',
    description: 'Gain 3% critical strike chance.',
    tier: 'd',
    vow: 'ember',
    effect: { stats: { crit: 0.03 } },
  },
  vot_bright_brand: {
    id: 'vot_bright_brand',
    name: 'Bright Brand',
    description:
      'Your physical abilities deal 10% more damage, and you gain 2% critical strike chance.',
    tier: 'b',
    vow: 'ember',
    classes: PHYSICAL,
    effect: { global: { meleeDmgPct: 0.1 }, stats: { crit: 0.02 } },
  },
  vot_bright_psalm: {
    id: 'vot_bright_psalm',
    name: 'Bright Psalm',
    description: 'Your spells deal 10% more damage, and you gain 2% critical strike chance.',
    tier: 'b',
    vow: 'ember',
    classes: CASTERS,
    effect: { global: { spellDmgPct: 0.1 }, stats: { crit: 0.02 } },
  },
  vot_searing_wick: {
    id: 'vot_searing_wick',
    name: 'Searing Wick',
    description:
      'Your critical strikes deal an extra 15% of a normal hit: from 200% to 215% for attacks and abilities, and from 150% to 165% for spells.',
    tier: 'b',
    vow: 'ember',
    effect: { global: { critDmgPhysPct: 0.15, critDmgSpellPct: 0.15 } },
  },
  vot_pyre_heart: {
    id: 'vot_pyre_heart',
    name: 'Pyre Heart',
    description: 'Your abilities and spells deal 12% more damage.',
    tier: 'a',
    vow: 'ember',
    effect: { global: { meleeDmgPct: 0.12, spellDmgPct: 0.12 } },
  },
  vot_ember_tithe: {
    id: 'vot_ember_tithe',
    name: 'Ember Tithe',
    description: 'Heal for 15% of the damage you and your pet deal to enemies in the descent.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { leechPct: 0.15 },
    requires: 'hallowed_ground',
  },
  vot_tallow_skin: {
    id: 'vot_tallow_skin',
    name: 'Tallow Skin',
    description: 'Gain 6% maximum health.',
    tier: 'c',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.06 } },
  },
  vot_iron_wick: {
    id: 'vot_iron_wick',
    name: 'Iron Wick',
    description: 'Gain 12% armor.',
    tier: 'd',
    vow: 'ward',
    effect: { stats: { armorPct: 0.12 } },
  },
  vot_steady_flame: {
    id: 'vot_steady_flame',
    name: 'Steady Flame',
    description: 'Gain 3% dodge chance.',
    tier: 'd',
    vow: 'ward',
    effect: { stats: { dodge: 0.03 } },
  },
  vot_warded_vigil: {
    id: 'vot_warded_vigil',
    name: 'Warded Vigil',
    description: 'Gain 10% maximum health and 10% armor.',
    tier: 'b',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.1, armorPct: 0.1 } },
  },
  vot_spare_candle: {
    id: 'vot_spare_candle',
    name: 'Spare Candle',
    description:
      'Gain a Candle, up to your Candle cap. A Candle lets you rise again after a death.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { candles: 1 },
  },
  vot_unguttering_flame: {
    id: 'vot_unguttering_flame',
    name: 'Unguttering Flame',
    description: 'Gain 15% maximum health and 5% dodge chance.',
    tier: 'a',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.15, dodge: 0.05 } },
  },
  vot_last_light: {
    id: 'vot_last_light',
    name: 'Last Light',
    description:
      'Gain a Candle, and rising from a Candle restores your full health and mana instead of half.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { candles: 1, fullRespawn: 1 },
    requires: 'hallowed_ground',
  },
  vot_mending_wax: {
    id: 'vot_mending_wax',
    name: 'Mending Wax',
    description: 'Clearing a fight floor restores 20% of your maximum health and mana.',
    tier: 'c',
    vow: 'grace',
    effect: {},
    special: { floorHealPct: 0.2 },
  },
  vot_soft_glow: {
    id: 'vot_soft_glow',
    name: 'Soft Glow',
    description: 'Your healing spells heal for 10% more.',
    tier: 'c',
    vow: 'grace',
    classes: HEALERS,
    effect: { global: { healPct: 0.1 } },
  },
  vot_gilded_wick: {
    id: 'vot_gilded_wick',
    name: 'Gilded Wick',
    description:
      'Finish this descent to earn 1 extra Delve Mark (within the daily three full clears).',
    tier: 'd',
    vow: 'grace',
    effect: {},
    special: { finishMarks: 1 },
  },
  vot_warm_hands: {
    id: 'vot_warm_hands',
    name: 'Warm Hands',
    description: 'Your healing spells heal for 15% more, and you gain 10% maximum mana.',
    tier: 'b',
    vow: 'grace',
    classes: HEALERS,
    effect: { global: { healPct: 0.15, manaPct: 0.1 } },
  },
  vot_relit_wick: {
    id: 'vot_relit_wick',
    name: 'Relit Wick',
    description:
      'Gain 10% stamina, and clearing a fight floor restores 10% of your maximum health and mana.',
    tier: 'b',
    vow: 'grace',
    effect: { stats: { staPct: 0.1 } },
    special: { floorHealPct: 0.1 },
  },
  vot_sanctified_wax: {
    id: 'vot_sanctified_wax',
    name: 'Sanctified Wax',
    description:
      'Your healing spells heal for 10% more, and clearing a fight floor restores 35% of your maximum health and mana.',
    tier: 'a',
    vow: 'grace',
    effect: { global: { healPct: 0.1 } },
    special: { floorHealPct: 0.35 },
  },
  vot_golden_censer: {
    id: 'vot_golden_censer',
    name: 'Golden Censer',
    description:
      'Finish this descent to earn 2 extra Delve Marks (within the daily three full clears) and double the copper from the finish.',
    tier: 'a',
    vow: 'grace',
    effect: {},
    special: { finishMarks: 2, finishCopperPct: 1 },
  },
  vot_pitch_wick: {
    id: 'vot_pitch_wick',
    name: 'Pitch Wick',
    description: 'Your damage over time effects deal 8% more damage.',
    tier: 'c',
    vow: 'ember',
    classes: DOT,
    effect: { global: { dotDmgPct: 0.08 } },
  },
  vot_slow_burn: {
    id: 'vot_slow_burn',
    name: 'Slow Burn',
    description: 'Your damage over time effects deal 10% more damage.',
    tier: 'b',
    vow: 'ember',
    classes: DOT,
    effect: { global: { dotDmgPct: 0.1 } },
  },
  vot_seething_tallow: {
    id: 'vot_seething_tallow',
    name: 'Seething Tallow',
    description: 'Your damage over time effects deal 25% more damage.',
    tier: 'a',
    vow: 'ember',
    classes: DOT,
    effect: { global: { dotDmgPct: 0.25 } },
  },
  vot_everburning_pitch: {
    id: 'vot_everburning_pitch',
    name: 'Everburning Pitch',
    description:
      'Your damage over time effects deal 50% more damage, and each tick has a 20% chance to strike again for 50% of its damage. Chance past 100% adds another strike.',
    tier: 's',
    vow: 'ember',
    classes: DOT,
    effect: { global: { dotDmgPct: 0.5 } },
    special: { dotEchoChance: 0.2 },
  },
  vot_quickmatch: {
    id: 'vot_quickmatch',
    name: 'Quickmatch',
    description: 'Your auto-attacks are 5% faster.',
    tier: 'd',
    vow: 'ember',
    classes: PHYSICAL,
    effect: { global: { meleeHastePct: 0.05 } },
  },
  vot_fleet_verse: {
    id: 'vot_fleet_verse',
    name: 'Fleet Verse',
    description: 'Gain 5% spell haste.',
    tier: 'd',
    vow: 'ember',
    classes: CASTERS,
    effect: { global: { spellHastePct: 0.05 } },
  },
  vot_beast_brand: {
    id: 'vot_beast_brand',
    name: 'Beast Brand',
    description: 'Your pet deals 10% more damage.',
    tier: 'd',
    vow: 'ember',
    classes: PET,
    effect: { global: { petDmgPct: 0.1 } },
  },
  vot_tempered_taper: {
    id: 'vot_tempered_taper',
    name: 'Tempered Taper',
    description: 'Gain 5% strength and 5% agility.',
    tier: 'd',
    vow: 'ember',
    classes: PHYSICAL,
    effect: { stats: { strPct: 0.05, agiPct: 0.05 } },
  },
  vot_lamp_oil_mind: {
    id: 'vot_lamp_oil_mind',
    name: 'Lamp-Oil Mind',
    description: 'Gain 6% intellect.',
    tier: 'd',
    vow: 'ember',
    classes: CASTERS,
    effect: { stats: { intPct: 0.06 } },
  },
  vot_first_spark: {
    id: 'vot_first_spark',
    name: 'First Spark',
    description: 'Your first hit on each enemy deals 25% more damage.',
    tier: 'c',
    vow: 'ember',
    effect: {},
    special: { firstHitPct: 0.25 },
  },
  vot_snuffers_mercy: {
    id: 'vot_snuffers_mercy',
    name: "Snuffer's Mercy",
    description: 'Deal 15% more damage to enemies below 30% health.',
    tier: 'c',
    vow: 'ember',
    effect: {},
    special: { executePct: 0.15 },
  },
  vot_cinder_step: {
    id: 'vot_cinder_step',
    name: 'Cinder Step',
    description: 'Killing an enemy grants 20% movement speed for 10 sec.',
    tier: 'c',
    vow: 'ember',
    effect: {},
    special: { killSpeedPct: 0.2 },
  },
  vot_sparkcatch: {
    id: 'vot_sparkcatch',
    name: 'Sparkcatch',
    description: 'Your critical strikes leave a burn that deals 10% of the hit over 4 sec.',
    tier: 'c',
    vow: 'ember',
    effect: {},
    special: { critBurnPct: 0.1 },
  },
  vot_twin_swing: {
    id: 'vot_twin_swing',
    name: 'Twin Swing',
    description: 'Your auto-attacks have a 10% chance to swing again.',
    tier: 'b',
    vow: 'ember',
    classes: MELEE,
    effect: { global: { extraAttackPct: 0.1 } },
  },
  vot_smoldering_hex: {
    id: 'vot_smoldering_hex',
    name: 'Smoldering Hex',
    description:
      'Your damage over time effects deal 15% more damage, and you gain 2% critical strike chance.',
    tier: 'b',
    vow: 'ember',
    classes: DOT,
    effect: { global: { dotDmgPct: 0.15 }, stats: { crit: 0.02 } },
  },
  vot_wildfire_wax: {
    id: 'vot_wildfire_wax',
    name: 'Wildfire Wax',
    description:
      'When an enemy dies with your damage over time effects on it, all of them spread at full duration to every enemy within 8 yards, refreshing any already there. Each extra copy adds 4 yards and makes the spread effects deal 10% more damage.',
    tier: 's',
    vow: 'ember',
    classes: DOT,
    effect: {},
    special: { dotSpread: 1 },
  },
  vot_packfire: {
    id: 'vot_packfire',
    name: 'Packfire',
    description: 'Your pet deals 15% more damage, and you deal 4% more damage.',
    tier: 'b',
    vow: 'ember',
    classes: PET,
    effect: { global: { petDmgPct: 0.15, meleeDmgPct: 0.04, spellDmgPct: 0.04 } },
  },
  vot_rising_heat: {
    id: 'vot_rising_heat',
    name: 'Rising Heat',
    description:
      'Each kill on a floor grants 2% more damage, up to 5 stacks. The stacks clear when you leave the floor.',
    tier: 'b',
    vow: 'ember',
    effect: {},
    special: { killStackPct: 0.02 },
  },
  vot_molten_edge: {
    id: 'vot_molten_edge',
    name: 'Molten Edge',
    description: 'Your physical critical strikes deal an extra 20% of a normal hit.',
    tier: 'b',
    vow: 'ember',
    classes: PHYSICAL,
    effect: { global: { critDmgPhysPct: 0.2 } },
  },
  vot_white_psalm: {
    id: 'vot_white_psalm',
    name: 'White Psalm',
    description: 'Your spell critical strikes deal an extra 20% of a normal hit.',
    tier: 'b',
    vow: 'ember',
    classes: CASTERS,
    effect: { global: { critDmgSpellPct: 0.2 } },
  },
  vot_elites_bane: {
    id: 'vot_elites_bane',
    name: "Elite's Bane",
    description: 'Deal 15% more damage to elites and bosses.',
    tier: 'b',
    vow: 'ember',
    effect: {},
    special: { eliteBanePct: 0.15 },
  },
  vot_spark_cascade: {
    id: 'vot_spark_cascade',
    name: 'Spark Cascade',
    description:
      'Each critical strike cuts your active cooldowns by 1 sec, at most once per second.',
    tier: 'a',
    vow: 'ember',
    effect: {},
    special: { critCdrSec: 1 },
  },
  vot_ember_chain: {
    id: 'vot_ember_chain',
    name: 'Ember Chain',
    description:
      'Your direct damage spells arc to one more enemy within 6 yards for 25% of the damage.',
    tier: 'a',
    vow: 'ember',
    classes: CASTERS,
    effect: {},
    special: { chainPct: 0.25 },
  },
  vot_conflagration: {
    id: 'vot_conflagration',
    name: 'Conflagration',
    description:
      'Enemies you kill explode, dealing 25% of their maximum health as fire damage to enemies within 10 yards.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { killExplodePct: 0.25 },
  },
  vot_living_pyre: {
    id: 'vot_living_pyre',
    name: 'Living Fury',
    description:
      'Deal 5% more damage for each Ember Pact you hold. With 5 or more, your critical strikes explode for 6% of the hit per Ember Pact to enemies within 5 yards.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { perEmberPct: 0.05, emberCritBlast: 0.06 },
  },
  vot_bonfire_stance: {
    id: 'vot_bonfire_stance',
    name: 'Bonfire Stance',
    description: 'After standing still for 2 sec, deal 15% more damage until you move.',
    tier: 'a',
    vow: 'ember',
    effect: {},
    special: { stillPct: 0.15 },
  },
  vot_echo_flame: {
    id: 'vot_echo_flame',
    name: 'Fiz Echo',
    description:
      'Any damage you deal, including damage over time, area damage and your pet, has a 50% chance to strike again for 50% of the damage. Chance past 100% adds another echo.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { echoChance: 0.5 },
  },
  vot_blood_and_wax: {
    id: 'vot_blood_and_wax',
    name: 'Blood and Wax',
    description: 'Deal 1% more damage for every 1% of health you are missing, up to 50%.',
    tier: 'a',
    vow: 'ember',
    effect: {},
    special: { missingHpCap: 0.5 },
  },
  vot_kindled_pact: {
    id: 'vot_kindled_pact',
    name: 'Kindled Pact',
    description:
      'Each Ember Resonance stack also makes you deal 5% more damage, and makes your critical strikes burn the target for another 10% of the hit over 4 sec.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { emberResPct: 0.05, emberResBurnPct: 0.1 },
  },
  vot_crown_of_cinders: {
    id: 'vot_crown_of_cinders',
    name: 'Crown of Cinders',
    description:
      'Deal 5% more damage for every elite you have killed this descent, counting the ones you killed before you lit it.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { eliteKillPct: 0.05 },
  },
  vot_lantern_strike: {
    id: 'vot_lantern_strike',
    name: 'Lantern Strike',
    description:
      'Every 5 sec in combat, your next hit is a guaranteed critical strike. More copies make it 1 sec sooner each, down to every 1 sec.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { lantern: 1 },
  },
  vot_pyrebound: {
    id: 'vot_pyrebound',
    name: 'Pyrebound',
    description: 'Deal 20% more damage, but take 10% more damage.',
    tier: 'a',
    vow: 'ember',
    effect: {},
    special: { pyreDealt: 0.2, pyreTaken: 0.1 },
  },
  vot_inferno_heart: {
    id: 'vot_inferno_heart',
    name: 'Inferno Heart',
    description:
      'Your abilities and spells cost 15% less and deal 6% more damage. Warlocks also get back 15% of the Condemnation that Sentence uses.',
    tier: 'a',
    vow: 'ember',
    effect: { global: { meleeDmgPct: 0.06, spellDmgPct: 0.06 } },
    special: { costCut: 0.15 },
  },
  vot_whetstone_ash: {
    id: 'vot_whetstone_ash',
    name: 'Whetstone Ash',
    description: 'Gain 5% attack power.',
    tier: 'd',
    vow: 'ember',
    classes: PHYSICAL,
    effect: { stats: { apPct: 0.05 } },
  },
  vot_inkwax: {
    id: 'vot_inkwax',
    name: 'Inkwax',
    description: 'Your spells deal 5% more damage, and you gain 2% spell haste.',
    tier: 'c',
    vow: 'ember',
    classes: CASTERS,
    effect: { global: { spellDmgPct: 0.05, spellHastePct: 0.02 } },
  },
  vot_ashen_focus: {
    id: 'vot_ashen_focus',
    name: 'Ashen Focus',
    description:
      'Gain 2% critical strike chance, and your critical strikes deal an extra 5% of a normal hit.',
    tier: 'c',
    vow: 'ember',
    effect: { stats: { crit: 0.02 }, global: { critDmgPhysPct: 0.05, critDmgSpellPct: 0.05 } },
  },
  vot_fuse_wick: {
    id: 'vot_fuse_wick',
    name: 'Fuse Wick',
    description:
      'Your cooldowns recover 6% faster. More copies multiply, never past twice as fast.',
    tier: 'b',
    vow: 'ember',
    effect: {},
    special: { cdrPct: 0.06 },
  },
  vot_opening_salvo: {
    id: 'vot_opening_salvo',
    name: 'Opening Salvo',
    description: 'Deal 20% more damage to enemies at full health.',
    tier: 'b',
    vow: 'ember',
    effect: {},
    special: { fullHpPct: 0.2 },
  },
  vot_festering_mark: {
    id: 'vot_festering_mark',
    name: 'Festering Mark',
    description: 'Deal 8% more damage to enemies carrying your damage over time effect.',
    tier: 'b',
    vow: 'ember',
    effect: {},
    special: { vsDottedPct: 0.08 },
  },
  vot_ember_debt: {
    id: 'vot_ember_debt',
    name: 'Ember Debt',
    description:
      'Each Candle you spend this descent makes you deal 6% more damage for the rest of the run.',
    tier: 'b',
    vow: 'ember',
    effect: {},
    special: { candleSpentPct: 0.06 },
  },
  vot_depthfire: {
    id: 'vot_depthfire',
    name: 'Depthfire',
    description:
      'Deal 2% more damage for every floor cleared this descent, Endless floors included. Every 5th floor cleared also makes your hits burn for another 5% of the hit over 4 sec.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { perFloorPct: 0.02, depthBurnPct: 0.05 },
  },
  vot_abyss_eater: {
    id: 'vot_abyss_eater',
    name: 'Abyss Eater',
    description:
      'Deal 10% more damage for each stack of Abyssal Pressure on the floor. With any Pressure, enemies you kill explode for 10% of their maximum health per stack to enemies within 6 yards.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { pressurePct: 0.1, pressureExplodePct: 0.1 },
  },
  vot_wickstorm: {
    id: 'vot_wickstorm',
    name: 'Wickstorm',
    description:
      'Every 3rd ability or spell you cast deals double damage, and a damage over time effect it applies keeps the bonus for its whole duration. Each extra copy adds another 100%.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { wickstorm: 1 },
  },
  vot_waxen_hide: {
    id: 'vot_waxen_hide',
    name: 'Waxen Hide',
    description: 'Gain 8% stamina.',
    tier: 'd',
    vow: 'ward',
    effect: { stats: { staPct: 0.08 } },
  },
  vot_thick_tallow: {
    id: 'vot_thick_tallow',
    name: 'Thick Tallow',
    description: 'Gain 8% armor and 2% dodge chance.',
    tier: 'c',
    vow: 'ward',
    effect: { stats: { armorPct: 0.08, dodge: 0.02 } },
  },
  vot_steady_hands: {
    id: 'vot_steady_hands',
    name: 'Steady Hands',
    description: 'Damage pushes your casts back 50% less. More copies multiply.',
    tier: 'd',
    vow: 'ward',
    classes: CASTERS,
    effect: { global: { castPushbackReduction: 0.5 } },
  },
  vot_bulwark_taper: {
    id: 'vot_bulwark_taper',
    name: 'Bulwark Taper',
    description: 'Your absorb shields are 10% stronger.',
    tier: 'd',
    vow: 'ward',
    classes: ABSORB,
    effect: { global: { absorbPct: 0.1 } },
  },
  vot_ironwax_grip: {
    id: 'vot_ironwax_grip',
    name: 'Ironwax Grip',
    description: 'Gain 4% strength and 6% armor.',
    tier: 'c',
    vow: 'ward',
    classes: PHYSICAL,
    effect: { stats: { strPct: 0.04, armorPct: 0.06 } },
  },
  vot_hearthwatch: {
    id: 'vot_hearthwatch',
    name: 'Hearthwatch',
    description: 'Out of combat in the descent, regain 5% of your maximum health every second.',
    tier: 'c',
    vow: 'ward',
    effect: {},
    special: { oocRegenPct: 0.05 },
  },
  vot_pilot_light: {
    id: 'vot_pilot_light',
    name: 'Pilot Light',
    description:
      'Entering a floor grants a shield that absorbs 10% of your maximum health for 10 sec.',
    tier: 'c',
    vow: 'ward',
    effect: {},
    special: { floorShieldPct: 0.1 },
  },
  vot_tallow_guard: {
    id: 'vot_tallow_guard',
    name: 'Tallow Guard',
    description: 'The first hit each enemy lands on you deals 30% less damage.',
    tier: 'c',
    vow: 'ward',
    effect: {},
    special: { firstHitCut: 0.3 },
  },
  vot_cold_wax: {
    id: 'vot_cold_wax',
    name: 'Cold Wax',
    description: 'Slows and roots on you last 25% shorter.',
    tier: 'd',
    vow: 'ward',
    effect: {},
    special: { slowCut: 0.25 },
  },
  vot_sentinel_wick: {
    id: 'vot_sentinel_wick',
    name: 'Sentinel Wick',
    description: 'Gain 5% maximum health, and you generate 20% more threat.',
    tier: 'd',
    vow: 'ward',
    roles: ['tank'],
    effect: { stats: { maxHpPct: 0.05 }, global: { threatPct: 0.2 } },
  },
  vot_hardening_shell: {
    id: 'vot_hardening_shell',
    name: 'Hardening Shell',
    description:
      'Once per floor, dropping below 50% health makes you immune to damage for 2 sec and heals you for 25% of your maximum health.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { lowHpGuard: 1 },
  },
  vot_guttering_guard: {
    id: 'vot_guttering_guard',
    name: 'Guttering Guard',
    description:
      'Once per floor, a hit that drops you below 25% health grants a shield that absorbs 20% of your maximum health for 6 sec.',
    tier: 'a',
    vow: 'ward',
    effect: {},
    special: { gutter: 1 },
  },
  vot_thornwick: {
    id: 'vot_thornwick',
    name: 'Thornwick',
    description: 'Enemies that strike you in melee take 6% of that damage back as fire damage.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { thornPct: 0.06 },
  },
  vot_candlemaker: {
    id: 'vot_candlemaker',
    name: 'Candlemaker',
    description: 'Clearing a floor without dying on it has a 25% chance to give you a Candle.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { candleChance: 0.25 },
  },
  vot_unbowed: {
    id: 'vot_unbowed',
    name: 'Unbowed',
    description: 'Stuns, fears and incapacitates on you last 25% shorter.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { ccCut: 0.25 },
  },
  vot_ash_ward: {
    id: 'vot_ash_ward',
    name: 'Ash Ward',
    description: 'Your absorb shields are 15% stronger, and you gain 6% maximum health.',
    tier: 'b',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.06 }, global: { absorbPct: 0.15 } },
  },
  vot_sealed_flame: {
    id: 'vot_sealed_flame',
    name: 'Sealed Flame',
    description: 'Take 20% less damage from area effects.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { aoeCut: 0.2 },
  },
  vot_long_vigil: {
    id: 'vot_long_vigil',
    name: 'Long Vigil',
    description: 'Every 3 sec in combat, take 1% less damage, up to 8%. Leaving combat resets it.',
    tier: 'a',
    vow: 'ward',
    effect: {},
    special: { vigilCap: 0.08 },
  },
  vot_light_feet: {
    id: 'vot_light_feet',
    name: 'Light Feet',
    description: 'Dodging or parrying an attack heals you for 5% of your maximum health.',
    tier: 'a',
    vow: 'ward',
    effect: {},
    special: { dodgeHealPct: 0.05 },
  },
  vot_last_gasp: {
    id: 'vot_last_gasp',
    name: 'Last Gasp',
    description: 'Below 35% health, regain 2% of your maximum health every second.',
    tier: 'b',
    vow: 'ward',
    effect: { global: { secondWindPctPerSec: 0.02 } },
  },
  vot_unbroken_vigil: {
    id: 'vot_unbroken_vigil',
    name: 'Unbroken Vigil',
    description:
      'Every 8 sec, a ward absorbs the next hit on you in full. More copies make it 1 sec sooner each, down to every 4 sec.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { vigilWard: 1 },
  },
  vot_martyrs_candle: {
    id: 'vot_martyrs_candle',
    name: "Martyr's Candle",
    description:
      'Once per descent, a killing blow while you have no Candles leaves you at 1 health and immune to damage for 5 sec.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { martyr: 1 },
  },
  vot_twin_wicks: {
    id: 'vot_twin_wicks',
    name: 'Twin Wicks',
    description: 'You can hold one more Candle, and you gain a Candle now.',
    tier: 'a',
    vow: 'ward',
    effect: {},
    special: { candleCap: 1, candles: 1 },
  },
  vot_phoenix_rise: {
    id: 'vot_phoenix_rise',
    name: 'Phoenix Rise',
    description: 'Rising from a Candle happens where you fell, with 5 sec of immunity to damage.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { phoenix: 1 },
  },
  vot_bastion_flame: {
    id: 'vot_bastion_flame',
    name: 'Bastion Flame',
    description: 'Gain 20% maximum health, but deal 5% less damage.',
    tier: 'a',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.2 }, global: { meleeDmgPct: -0.05, spellDmgPct: -0.05 } },
  },
  vot_ironheart_pact: {
    id: 'vot_ironheart_pact',
    name: 'Ironheart Pact',
    description:
      'Each Ward Resonance stack gives you a shield that absorbs 10% of your maximum health every 15 sec.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { wardResShield: 0.1 },
  },
  vot_renewing_bulwark: {
    id: 'vot_renewing_bulwark',
    name: 'Renewing Bulwark',
    description: 'Every 15 sec, gain a shield that absorbs 10% of your maximum health.',
    tier: 'a',
    vow: 'ward',
    effect: {},
    special: { bulwarkPct: 0.1 },
  },
  vot_vengeful_ward: {
    id: 'vot_vengeful_ward',
    name: 'Vengeful Ward',
    description:
      'A hit that takes more than 15% of your maximum health deals half of that damage back to the attacker.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { vengeful: 0.5 },
  },
  vot_hallowed_bulwark: {
    id: 'vot_hallowed_bulwark',
    name: 'Hallowed Bulwark',
    description: 'Gain 12% maximum health, 15% armor and 5% dodge chance.',
    tier: 'a',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.12, armorPct: 0.15, dodge: 0.05 } },
  },
  vot_undying_ember: {
    id: 'vot_undying_ember',
    name: 'Undying Ember',
    description: 'Each Candle you hold grants 8% maximum health and 3% more damage.',
    tier: 'a',
    vow: 'ward',
    effect: {},
    special: { perCandleHp: 0.08, perCandleDmg: 0.03 },
  },
  vot_tallow_pane: {
    id: 'vot_tallow_pane',
    name: 'Tallow Pane',
    description: 'Gain 5% maximum health and 4% armor.',
    tier: 'd',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.05, armorPct: 0.04 } },
  },
  vot_deep_breath: {
    id: 'vot_deep_breath',
    name: 'Deep Breath',
    description: 'Rising from a Candle restores 15% more health and mana.',
    tier: 'c',
    vow: 'ward',
    effect: {},
    special: { respawnBonus: 0.15 },
  },
  vot_pressure_seal: {
    id: 'vot_pressure_seal',
    name: 'Pressure Seal',
    description: "Abyssal Pressure's extra enemy damage is 25% weaker against you.",
    tier: 'c',
    vow: 'ward',
    effect: {},
    special: { pressureSeal: 0.25 },
    endlessOnly: true,
  },
  // Endless milestone Pacts: Endless only, two per milestone deed (ENDLESS_MILESTONES).
  vot_long_exhale: {
    id: 'vot_long_exhale',
    name: 'Long Exhale',
    description: 'Clearing a fight floor restores 30% of your maximum health and mana.',
    tier: 'b',
    vow: 'grace',
    effect: {},
    special: { floorHealPct: 0.3 },
    requires: 'deep_25',
    endlessOnly: true,
  },
  vot_abyssal_hide: {
    id: 'vot_abyssal_hide',
    name: 'Abyssal Hide',
    description: 'Each floor you clear grants 1.5% maximum health for the rest of the run.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { perFloorHp: 0.015 },
    requires: 'deep_25',
    endlessOnly: true,
  },
  vot_pressure_diver: {
    id: 'vot_pressure_diver',
    name: 'Pressure Diver',
    description: 'Deal 8% more damage for each stack of Abyssal Pressure on the floor.',
    tier: 'a',
    vow: 'ember',
    effect: {},
    special: { pressurePct: 0.08 },
    requires: 'deep_50',
    endlessOnly: true,
  },
  vot_lantern_hoard: {
    id: 'vot_lantern_hoard',
    name: 'Lantern Hoard',
    description: 'Gain 3 Luck.',
    tier: 'a',
    vow: 'fortune',
    effect: {},
    special: { luck: 3 },
    requires: 'deep_50',
    endlessOnly: true,
  },
  vot_drowned_crown: {
    id: 'vot_drowned_crown',
    name: 'Drowned Crown',
    description:
      'Deal 12% more damage for each stack of Abyssal Pressure on the floor. With any Pressure, enemies you kill explode for 15% of their maximum health per stack to enemies within 6 yards.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { pressurePct: 0.12, pressureExplodePct: 0.15 },
    requires: 'deep_75',
    endlessOnly: true,
  },
  vot_deepward_shell: {
    id: 'vot_deepward_shell',
    name: 'Deepward Shell',
    description:
      'Each floor starts with a shield that absorbs 3% of your maximum health for every floor cleared this descent.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { perFloorShield: 0.03 },
    requires: 'deep_75',
    endlessOnly: true,
  },
  vot_riftheart: {
    id: 'vot_riftheart',
    name: 'Riftheart',
    description:
      'Deal 3% more damage for every floor cleared this descent, Endless floors included.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { perFloorPct: 0.03 },
    requires: 'deep_100',
    endlessOnly: true,
  },
  vot_last_lantern: {
    id: 'vot_last_lantern',
    name: 'Last Lantern',
    description:
      'Gain a Candle now. Clearing a fight floor restores 25% of your maximum health and mana.',
    tier: 's',
    vow: 'grace',
    effect: {},
    special: { candles: 1, floorHealPct: 0.25 },
    requires: 'deep_100',
    endlessOnly: true,
  },
  vot_stoneset: {
    id: 'vot_stoneset',
    name: 'Stoneset',
    description: 'Gain 12% armor and 6% maximum health.',
    tier: 'b',
    vow: 'ward',
    effect: { stats: { armorPct: 0.12, maxHpPct: 0.06 } },
  },
  vot_bracing_wick: {
    id: 'vot_bracing_wick',
    name: 'Bracing Wick',
    description:
      'After rising from a Candle, take 50% less damage for 8 sec. More copies add 4 sec each.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { bracing: 1 },
  },
  vot_iron_lung: {
    id: 'vot_iron_lung',
    name: 'Lead Lung',
    description: 'Affix and hazard damage, such as Bad Air and Blackwater, hurts you 35% less.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { hazardCut: 0.35 },
  },
  vot_second_skin: {
    id: 'vot_second_skin',
    name: 'Second Skin',
    description: 'Each floor you clear grants 1% maximum health for the rest of the run.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { perFloorHp: 0.01 },
  },
  vot_wardens_oath: {
    id: 'vot_wardens_oath',
    name: "Warden's Oath",
    description: 'Gain 20% maximum health, and you generate 30% more threat.',
    tier: 'a',
    vow: 'ward',
    roles: ['tank'],
    effect: { stats: { maxHpPct: 0.2 }, global: { threatPct: 0.3 } },
  },
  vot_depthbound_ward: {
    id: 'vot_depthbound_ward',
    name: 'Dubbed Ward',
    description:
      'Each floor starts with a shield that absorbs 1% of your maximum health for every floor cleared this descent.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { perFloorShield: 0.01 },
  },
  vot_everwick: {
    id: 'vot_everwick',
    name: 'Everwick',
    description: 'Gain a Candle now, and every 5th floor you clear gives you another.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { candles: 1, everwick: 1 },
  },
  vot_quiet_breath: {
    id: 'vot_quiet_breath',
    name: 'Quiet Breath',
    description: 'Your mana regeneration is 20% faster.',
    tier: 'd',
    vow: 'grace',
    effect: { global: { manaRegenPct: 0.2 } },
  },
  vot_kind_ember: {
    id: 'vot_kind_ember',
    name: 'Kind Ember',
    description: 'Your heal over time effects heal for 10% more.',
    tier: 'd',
    vow: 'grace',
    classes: HEALERS,
    effect: { global: { hotHealPct: 0.1 } },
  },
  vot_copper_wick: {
    id: 'vot_copper_wick',
    name: 'Copper Wick',
    description: 'Fight floors bank 50% more copper.',
    tier: 'd',
    vow: 'grace',
    effect: {},
    special: { floorCopperBonus: 0.5 },
  },
  vot_scholars_taper: {
    id: 'vot_scholars_taper',
    name: "Scholar's Taper",
    description: 'Fight floors bank 25% more experience.',
    tier: 'd',
    vow: 'grace',
    effect: {},
    special: { floorXpBonus: 0.25 },
  },
  vot_lucky_drip: {
    id: 'vot_lucky_drip',
    name: 'Lucky Drip',
    description: 'Ordinary enemies you kill have a 15% chance to drop triple copper.',
    tier: 'b',
    vow: 'grace',
    effect: {},
    special: { lootChance: 0.15 },
  },
  vot_mending_breath: {
    id: 'vot_mending_breath',
    name: 'Mending Breath',
    description: 'Killing an enemy restores 5% of your maximum health and mana.',
    tier: 'c',
    vow: 'grace',
    effect: {},
    special: { killRestorePct: 0.05 },
  },
  vot_gentle_light: {
    id: 'vot_gentle_light',
    name: 'Gentle Light',
    description: 'Your critical heals heal for an extra 20% of a normal heal.',
    tier: 'c',
    vow: 'grace',
    classes: HEALERS,
    effect: { global: { critDmgHealPct: 0.2 } },
  },
  vot_wellspring: {
    id: 'vot_wellspring',
    name: 'Wellspring',
    description: 'Clearing a floor cuts all your cooldowns by 30 sec.',
    tier: 'b',
    vow: 'grace',
    effect: {},
    special: { floorCdrSec: 30 },
  },
  vot_lamplighters_purse: {
    id: 'vot_lamplighters_purse',
    name: "Lamplighter's Purse",
    description: 'The elite floor banks 1 extra Delve Mark for the finish.',
    tier: 'b',
    vow: 'grace',
    effect: {},
    special: { eliteMarksBonus: 1 },
  },
  vot_fortunes_wick: {
    id: 'vot_fortunes_wick',
    name: 'Dual Fortune',
    description: 'Every later Pact offer shows one more card, up to 8.',
    tier: 's',
    vow: 'grace',
    effect: {},
    special: { extraCards: 1 },
  },
  vot_overflow: {
    id: 'vot_overflow',
    name: 'Overflow',
    description: 'Overhealing on yourself becomes a shield, up to 10% of your maximum health.',
    tier: 'b',
    vow: 'grace',
    classes: HEALERS,
    effect: {},
    special: { overflowCap: 0.1 },
  },
  vot_rekindler: {
    id: 'vot_rekindler',
    name: 'Rekindler',
    description: 'Gain one more Rekindle this descent.',
    tier: 'c',
    vow: 'grace',
    effect: {},
    special: { rerolls: 1 },
  },
  vot_tidewax: {
    id: 'vot_tidewax',
    name: 'Tidewax',
    description:
      'Gain 25% maximum mana. For 4 sec after a kill, your abilities cost no mana, rage, energy or Focus.',
    tier: 's',
    vow: 'grace',
    classes: CASTERS,
    effect: { global: { manaPct: 0.25 } },
    special: { killFreeCastSec: 4 },
  },
  vot_shrine_blessing: {
    id: 'vot_shrine_blessing',
    name: 'Shrine Blessing',
    description: 'Each rest floor also gives you a B tier Pact offer.',
    tier: 'b',
    vow: 'grace',
    effect: {},
    special: { restOffer: 1 },
  },
  vot_golden_hour: {
    id: 'vot_golden_hour',
    name: 'Golden Hour',
    description:
      'Finish this descent for 100% more clear experience and 2 extra Delve Marks (within the daily three full clears). Each extra copy pays its Marks past that limit.',
    tier: 's',
    vow: 'grace',
    effect: {},
    special: { finishXpPct: 1, finishMarks: 2 },
  },
  vot_endless_wick: {
    id: 'vot_endless_wick',
    name: 'Endless Wick',
    description: 'Clearing a fight floor restores 100% of your maximum health and mana.',
    tier: 's',
    vow: 'grace',
    effect: {},
    special: { floorHealPct: 1 },
  },
  vot_votive_hoard: {
    id: 'vot_votive_hoard',
    name: 'Pact Hoard',
    description: 'Gain a random B tier Pact of your leading Vow right away.',
    tier: 's',
    vow: 'grace',
    effect: {},
    special: { hoard: 1 },
  },
  vot_strong_brew: {
    id: 'vot_strong_brew',
    name: 'Strong Brew',
    description:
      'Potions, food, abilities and bandages heal you for 50% more in the descent. Mana you buy with health is raised by 50% too.',
    tier: 'a',
    vow: 'grace',
    effect: {},
    special: { consumablePct: 0.5 },
  },
  vot_grace_ascendant: {
    id: 'vot_grace_ascendant',
    name: 'Grace Ascendant',
    description:
      'For each Grace Pact you hold, heal for 10% more. Half of your overhealing strikes the nearest enemy as holy damage.',
    tier: 's',
    vow: 'grace',
    effect: {},
    special: { perGraceHeal: 0.1, overhealStrike: 0.5 },
  },
  vot_radiant_overflow: {
    id: 'vot_radiant_overflow',
    name: 'Radiant Overflow',
    description: '15% of the healing you do also strikes the nearest enemy as holy damage.',
    tier: 'a',
    vow: 'grace',
    classes: HEALERS,
    effect: {},
    special: { radiantPct: 0.15 },
  },
  vot_four_leaf_taper: {
    id: 'vot_four_leaf_taper',
    name: 'Four-Leaf Taper',
    description: 'Gain 1 Luck.',
    tier: 'd',
    vow: 'fortune',
    effect: {},
    special: { luck: 1 },
  },
  vot_loaded_wick: {
    id: 'vot_loaded_wick',
    name: 'Loaded Wick',
    description: 'Gain 3 Luck, but your next Pact offer shows only 2 cards.',
    tier: 'd',
    vow: 'fortune',
    effect: {},
    special: { luck: 3, nextOfferSmall: 1 },
  },
  vot_coin_toss: {
    id: 'vot_coin_toss',
    name: 'Coin Toss',
    description: 'Each floor you clear has a 50% chance to give you 1 Luck.',
    tier: 'c',
    vow: 'fortune',
    effect: {},
    special: { coinToss: 0.5 },
  },
  vot_charmed_wax: {
    id: 'vot_charmed_wax',
    name: 'Charmed Wax',
    description: 'Gain 1 Luck, and 1% critical strike chance for every 6 Luck you have.',
    tier: 'c',
    vow: 'fortune',
    effect: {},
    special: { luck: 1, critPer6Luck: 0.01 },
  },
  vot_second_glance: {
    id: 'vot_second_glance',
    name: 'Second Glance',
    description: 'Gain 1 Luck and one more Rekindle this descent.',
    tier: 'c',
    vow: 'fortune',
    effect: {},
    special: { luck: 1, rerolls: 1 },
  },
  vot_gamblers_taper: {
    id: 'vot_gamblers_taper',
    name: "Gambler's Taper",
    description: 'Gain 3 Luck, but take 5% more damage.',
    tier: 'c',
    vow: 'fortune',
    effect: {},
    special: { luck: 3, gamblerTaken: 0.05 },
  },
  vot_fortunes_favor: {
    id: 'vot_fortunes_favor',
    name: "Fortune's Favor",
    description: 'Deal 0.5% more damage for every point of Luck you have.',
    tier: 'b',
    vow: 'fortune',
    effect: {},
    special: { dmgPerLuck: 0.005 },
  },
  vot_charmed_hide: {
    id: 'vot_charmed_hide',
    name: 'Charmed Hide',
    description: 'Take 0.25% less damage for every point of Luck you have, up to 20%.',
    tier: 'b',
    vow: 'fortune',
    effect: {},
    special: { cutPerLuck: 0.0025 },
  },
  vot_wishing_well: {
    id: 'vot_wishing_well',
    name: 'Wishing Well',
    description: 'Each rest floor gives you 2 Luck.',
    tier: 'b',
    vow: 'fortune',
    effect: {},
    special: { restLuck: 2 },
  },
  vot_snake_eyes: {
    id: 'vot_snake_eyes',
    name: 'Snake Eyes',
    description: 'Gain 1 Luck. While you have 20 Luck or more, Pact offers show one more card.',
    tier: 'a',
    vow: 'fortune',
    effect: {},
    special: { luck: 1, snakeEyes: 1 },
  },
  vot_jackpot: {
    id: 'vot_jackpot',
    name: 'Jackpot',
    description:
      'One card in every Pact offer rolls its tier twice and keeps the better. Each copy you hold does this for one more card.',
    tier: 'a',
    vow: 'fortune',
    effect: {},
    special: { jackpot: 1 },
  },
  vot_golden_thread: {
    id: 'vot_golden_thread',
    name: 'Golden Thread',
    description: 'Gain 5 Luck.',
    tier: 'a',
    vow: 'fortune',
    effect: {},
    special: { luck: 5 },
  },
  vot_fates_ledger: {
    id: 'vot_fates_ledger',
    name: "Fate's Ledger",
    description: 'Each B tier or better Pact you pick gives you 1 Luck.',
    tier: 'a',
    vow: 'fortune',
    effect: {},
    special: { ledger: 1 },
  },
  vot_ladys_grace: {
    id: 'vot_ladys_grace',
    name: 'Eerie Grace',
    description:
      'Clearing a floor restores 1% of your maximum health and mana for every point of Luck you have.',
    tier: 'a',
    vow: 'fortune',
    effect: {},
    special: { floorRestorePerLuck: 0.01 },
  },
  vot_fortunes_crown: {
    id: 'vot_fortunes_crown',
    name: "Fortune's Crown",
    description:
      'Your Luck counts double, up to the cap of 40. Each more copy adds another multiple.',
    tier: 's',
    vow: 'fortune',
    effect: {},
    special: { crown: 1 },
  },
  vot_wheel_of_fate: {
    id: 'vot_wheel_of_fate',
    name: 'Wheel of Fate',
    description: 'Gain 3 Luck, and one card in every Pact offer is A tier or better.',
    tier: 's',
    vow: 'fortune',
    effect: {},
    special: { luck: 3, wheel: 1 },
  },
  vot_quickflame: {
    id: 'vot_quickflame',
    name: 'Quickflame',
    description: 'Gain 3% movement speed, and deal 2% more damage.',
    tier: 'd',
    vow: 'ember',
    effect: { global: { meleeDmgPct: 0.02, spellDmgPct: 0.02 } },
    special: { stride: 0.03 },
  },
  vot_running_ember: {
    id: 'vot_running_ember',
    name: 'Running Ember',
    description: 'Gain 4% movement speed and 3% critical strike chance.',
    tier: 'c',
    vow: 'ember',
    effect: { stats: { crit: 0.03 } },
    special: { stride: 0.04 },
  },
  vot_momentum_wick: {
    id: 'vot_momentum_wick',
    name: 'Momentum Wick',
    description:
      'Gain 5% movement speed, and deal 0.5% more damage for every 1% of Pact movement speed you have.',
    tier: 'b',
    vow: 'ember',
    effect: {},
    special: { stride: 0.05, dmgPerSpeed: 0.5 },
  },
  vot_comet_trail: {
    id: 'vot_comet_trail',
    name: 'Comet Trail',
    description:
      'Gain 10% movement speed. Every 20 yards you move charges a Comet: your next hit deals 100% more damage.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { stride: 0.1, comet: 1 },
  },
  vot_blazing_path: {
    id: 'vot_blazing_path',
    name: 'Blazing Path',
    description:
      'Gain 10% movement speed. You leave a trail of fire wherever you go. Every second, in or out of combat, it burns enemies within 4 yards for 10% of your attack power or intellect.',
    tier: 's',
    vow: 'ember',
    effect: {},
    special: { stride: 0.1, trailPct: 0.1 },
  },
  vot_fleet_foot: {
    id: 'vot_fleet_foot',
    name: 'Fleet Foot',
    description: 'Gain 3% movement speed and 2% dodge chance.',
    tier: 'd',
    vow: 'ward',
    effect: { stats: { dodge: 0.02 } },
    special: { stride: 0.03 },
  },
  vot_slipstream: {
    id: 'vot_slipstream',
    name: 'Slipstream',
    description: 'Gain 4% movement speed, and slows and roots on you last 20% shorter.',
    tier: 'c',
    vow: 'ward',
    effect: {},
    special: { stride: 0.04, slowCut: 0.2 },
  },
  vot_untouchable_wax: {
    id: 'vot_untouchable_wax',
    name: 'Untouchable Wax',
    description:
      'Gain 6% movement speed, and 1% dodge chance for every 5% of Pact movement speed you have.',
    tier: 'b',
    vow: 'ward',
    effect: {},
    special: { stride: 0.06, dodgePerSpeed: 0.2 },
  },
  vot_wind_ward: {
    id: 'vot_wind_ward',
    name: 'Wind Ward',
    description:
      'Gain 8% movement speed. Taking a hit breaks slows and roots on you, at most every 10 sec.',
    tier: 'a',
    vow: 'ward',
    effect: {},
    special: { stride: 0.08, windWard: 1 },
  },
  vot_flicker: {
    id: 'vot_flicker',
    name: 'Flicker',
    description:
      'Gain 10% movement speed. After you move 10 yards, the next hit on you deals no damage.',
    tier: 's',
    vow: 'ward',
    effect: {},
    special: { stride: 0.1, flicker: 1 },
  },
  vot_light_step: {
    id: 'vot_light_step',
    name: 'Light Step',
    description: 'Gain 3% movement speed, and your mana regeneration is 10% faster.',
    tier: 'd',
    vow: 'grace',
    effect: { global: { manaRegenPct: 0.1 } },
    special: { stride: 0.03 },
  },
  vot_pilgrims_pace: {
    id: 'vot_pilgrims_pace',
    name: "Pilgrim's Pace",
    description: 'Gain 5% movement speed, and 15% more out of combat in the descent.',
    tier: 'c',
    vow: 'grace',
    effect: {},
    special: { stride: 0.05, oocStride: 0.15 },
  },
  vot_runners_breath: {
    id: 'vot_runners_breath',
    name: "Runner's Breath",
    description:
      'Gain 5% movement speed, and regain 2% of your maximum health every second while moving.',
    tier: 'b',
    vow: 'grace',
    effect: {},
    special: { stride: 0.05, movingRegen: 0.02 },
  },
  vot_swiftwater: {
    id: 'vot_swiftwater',
    name: 'Swiftwater',
    description:
      'Gain 7% movement speed, and clearing a fight floor restores 25% of your maximum health and mana.',
    tier: 'a',
    vow: 'grace',
    effect: {},
    special: { stride: 0.07, floorHealPct: 0.25 },
  },
  vot_wayfarers_grace: {
    id: 'vot_wayfarers_grace',
    name: "Wayfarer's Grace",
    description:
      'Gain 10% movement speed, and every 100 yards you travel restores 15% of your maximum health and mana.',
    tier: 's',
    vow: 'grace',
    effect: {},
    special: { stride: 0.1, wayfarer: 0.15 },
  },
  vot_quicksilver_coin: {
    id: 'vot_quicksilver_coin',
    name: 'Quicksilver Coin',
    description: 'Gain 4% movement speed and 1 Luck.',
    tier: 'c',
    vow: 'fortune',
    effect: {},
    special: { stride: 0.04, luck: 1 },
  },
  vot_fortune_runner: {
    id: 'vot_fortune_runner',
    name: 'Fortune Runner',
    description: 'Gain 1% movement speed for every 4 Luck you have, up to 15%.',
    tier: 'b',
    vow: 'fortune',
    effect: {},
    special: { speedPerLuck: 0.0025 },
  },
  vot_rabbits_foot: {
    id: 'vot_rabbits_foot',
    name: "Rabbit's Foot",
    description: 'Gain 6% movement speed and 3 Luck.',
    tier: 'a',
    vow: 'fortune',
    effect: {},
    special: { stride: 0.06, luck: 3 },
  },
  vot_gilded_wings: {
    id: 'vot_gilded_wings',
    name: 'Gilded Wings',
    description:
      'Gain 10% movement speed, and 1 Luck for every 5% of Pact movement speed you have.',
    tier: 's',
    vow: 'fortune',
    effect: {},
    special: { stride: 0.1, luckPerSpeed: 0.2 },
  },
  vot_drifting_wick: {
    id: 'vot_drifting_wick',
    name: 'Drifting Wick',
    description:
      'Gain 5% movement speed and a charge that lets one cast or channel finish while you move, recharging every 10 sec. More copies add a charge and recharge 2 sec faster each, down to 5 sec.',
    tier: 's',
    vow: 'ember',
    classes: CASTERS,
    effect: {},
    special: { stride: 0.05, drift: 1 },
    excludedBy: 'vot_walking_flame',
  },
  vot_walking_flame: {
    id: 'vot_walking_flame',
    name: 'Walking Flame',
    description: 'Gain 5% movement speed, and every cast and channel finishes while you move.',
    tier: 's',
    vow: 'ember',
    classes: CASTERS,
    effect: {},
    special: { stride: 0.05, walkingFlame: 1 },
  },
};

export const DELVE_VOTIVE_IDS: string[] = Object.keys(DELVE_VOTIVES);
