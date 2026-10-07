// ---------------------------------------------------------------------------
// Votives, Resonances, Omens and the descent unlock ladder (data-as-code).
//
// A Votive is a run-scoped boon: after every cleared fight floor each player is
// offered three and lights one; it lasts until the descent ends. Each Votive
// belongs to one of three Vows (ember = offense, ward = survival, grace =
// sustain and fortune); holding three of one Vow wakes that Vow's Resonance.
// An Omen is a curse taken at the shrine in exchange for a bigger finish.
//
// Effects are restricted to the flat `stats` and `global` modifier groups (the
// ones the stat pass folds through Sim.playerMods), plus a small `special` bag
// the descent code reads itself. That keeps every Votive invisible to the known-
// ability resolver and to the client's movement predictor, so nothing here can
// desync the online client. Pinned by tests/delve_votives.test.ts.
//
// English names and descriptions are the source; the HUD renders them through
// the delveUi.votive.* / delveUi.omen.* t() keys, never these fields.
// ---------------------------------------------------------------------------

import type { DelveVotiveTier, DelveVow, PlayerClass } from '../../types';
import type { GlobalModEffect, Role, StatModEffect } from '../talents';

/** Descent effects the modifier pipeline cannot express; read by the delve code. */
export interface DelveVotiveSpecial {
  /** Heal for this fraction of damage dealt to enemies inside the descent. */
  leechPct?: number;
  /** Restore this fraction of max health and mana whenever a floor is cleared. */
  floorHealPct?: number;
  /** Candles gained when picked (capped by DESCENT_TUNING.maxCandles). */
  candles?: number;
  /** A Candle respawn returns at full health and mana instead of half. */
  fullRespawn?: boolean;
  /** Extra Delve Marks paid when the descent is finished (inside the daily window). */
  finishMarks?: number;
  /** Extra copper at the finish, as a fraction of the clear's copper. */
  finishCopperPct?: number;
  /** Extra XP at the finish, as a fraction of the clear's XP. */
  finishXpPct?: number;
  /** An Omen that snuffs every Candle the player holds when taken. */
  snuffCandles?: boolean;
}

export interface DelveVotiveEffect {
  stats?: StatModEffect;
  global?: GlobalModEffect;
}

export type DescentUnlockId = 'kindling' | 'first_light' | 'candlewatch' | 'hallowed_ground';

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
}

const CASTERS: PlayerClass[] = ['mage', 'warlock', 'priest', 'shaman', 'druid'];
const PHYSICAL: PlayerClass[] = ['warrior', 'rogue', 'paladin', 'hunter', 'shaman', 'druid'];
const HEALERS: PlayerClass[] = ['priest', 'paladin', 'shaman', 'druid'];

export const DELVE_VOTIVES: Record<string, DelveVotiveDef> = {
  // ---- Ember (offense) ------------------------------------------------------
  vot_whetted_wick: {
    id: 'vot_whetted_wick',
    name: 'Whetted Wick',
    description: 'Your physical abilities deal 6% more damage.',
    tier: 'tallow',
    vow: 'ember',
    classes: PHYSICAL,
    effect: { global: { meleeDmgPct: 0.06 } },
  },
  vot_kindled_verse: {
    id: 'vot_kindled_verse',
    name: 'Kindled Verse',
    description: 'Your spells deal 6% more damage.',
    tier: 'tallow',
    vow: 'ember',
    classes: CASTERS,
    effect: { global: { spellDmgPct: 0.06 } },
  },
  vot_keen_flame: {
    id: 'vot_keen_flame',
    name: 'Keen Flame',
    description: 'Gain 3% critical strike chance.',
    tier: 'tallow',
    vow: 'ember',
    effect: { stats: { crit: 0.03 } },
  },
  vot_bright_brand: {
    id: 'vot_bright_brand',
    name: 'Bright Brand',
    description:
      'Your physical abilities deal 10% more damage, and you gain 2% critical strike chance.',
    tier: 'beeswax',
    vow: 'ember',
    classes: PHYSICAL,
    effect: { global: { meleeDmgPct: 0.1 }, stats: { crit: 0.02 } },
  },
  vot_bright_psalm: {
    id: 'vot_bright_psalm',
    name: 'Bright Psalm',
    description: 'Your spells deal 10% more damage, and you gain 2% critical strike chance.',
    tier: 'beeswax',
    vow: 'ember',
    classes: CASTERS,
    effect: { global: { spellDmgPct: 0.1 }, stats: { crit: 0.02 } },
  },
  vot_searing_wick: {
    id: 'vot_searing_wick',
    name: 'Searing Wick',
    description:
      'Your critical strikes deal an extra 15% of a normal hit: from 200% to 215% for attacks and abilities, and from 150% to 165% for spells.',
    tier: 'beeswax',
    vow: 'ember',
    effect: { global: { critDmgPhysPct: 0.15, critDmgSpellPct: 0.15 } },
  },
  vot_pyre_heart: {
    id: 'vot_pyre_heart',
    name: 'Pyre Heart',
    description: 'Your abilities and spells deal 12% more damage.',
    tier: 'hallowed',
    vow: 'ember',
    effect: { global: { meleeDmgPct: 0.12, spellDmgPct: 0.12 } },
  },
  vot_ember_tithe: {
    id: 'vot_ember_tithe',
    name: 'Ember Tithe',
    description: 'Heal for 6% of the damage you and your pet deal to enemies in the descent.',
    tier: 'hallowed',
    vow: 'ember',
    effect: {},
    special: { leechPct: 0.06 },
    requires: 'hallowed_ground',
  },

  // ---- Ward (survival) ------------------------------------------------------
  vot_tallow_skin: {
    id: 'vot_tallow_skin',
    name: 'Tallow Skin',
    description: 'Gain 6% maximum health.',
    tier: 'tallow',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.06 } },
  },
  vot_iron_wick: {
    id: 'vot_iron_wick',
    name: 'Iron Wick',
    description: 'Gain 12% armor.',
    tier: 'tallow',
    vow: 'ward',
    effect: { stats: { armorPct: 0.12 } },
  },
  vot_steady_flame: {
    id: 'vot_steady_flame',
    name: 'Steady Flame',
    description: 'Gain 3% dodge chance.',
    tier: 'tallow',
    vow: 'ward',
    effect: { stats: { dodge: 0.03 } },
  },
  vot_warded_vigil: {
    id: 'vot_warded_vigil',
    name: 'Warded Vigil',
    description: 'Gain 10% maximum health and 10% armor.',
    tier: 'beeswax',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.1, armorPct: 0.1 } },
  },
  vot_spare_candle: {
    id: 'vot_spare_candle',
    name: 'Spare Candle',
    description:
      'Gain a Candle (you can hold 2 at most). A Candle lets you rise again after a death.',
    tier: 'beeswax',
    vow: 'ward',
    effect: {},
    special: { candles: 1 },
  },
  vot_unguttering_flame: {
    id: 'vot_unguttering_flame',
    name: 'Unguttering Flame',
    description: 'Gain 15% maximum health and 4% dodge chance.',
    tier: 'hallowed',
    vow: 'ward',
    effect: { stats: { maxHpPct: 0.15, dodge: 0.04 } },
  },
  vot_last_light: {
    id: 'vot_last_light',
    name: 'Last Light',
    description:
      'Gain a Candle (2 at most), and rising from a Candle restores your full health and mana instead of half.',
    tier: 'hallowed',
    vow: 'ward',
    effect: {},
    special: { candles: 1, fullRespawn: true },
    requires: 'hallowed_ground',
  },

  // ---- Grace (sustain and fortune) -------------------------------------------
  vot_mending_wax: {
    id: 'vot_mending_wax',
    name: 'Mending Wax',
    description: 'Clearing a fight floor restores 20% of your maximum health and mana.',
    tier: 'tallow',
    vow: 'grace',
    effect: {},
    special: { floorHealPct: 0.2 },
  },
  vot_soft_glow: {
    id: 'vot_soft_glow',
    name: 'Soft Glow',
    description: 'Your healing spells heal for 8% more.',
    tier: 'tallow',
    vow: 'grace',
    classes: HEALERS,
    effect: { global: { healPct: 0.08 } },
  },
  vot_gilded_wick: {
    id: 'vot_gilded_wick',
    name: 'Gilded Wick',
    description:
      'Finish this descent to earn 1 extra Delve Mark (within the daily three full clears).',
    tier: 'tallow',
    vow: 'grace',
    effect: {},
    special: { finishMarks: 1 },
  },
  vot_warm_hands: {
    id: 'vot_warm_hands',
    name: 'Warm Hands',
    description: 'Your healing spells heal for 15% more, and you gain 10% maximum mana.',
    tier: 'beeswax',
    vow: 'grace',
    classes: HEALERS,
    effect: { global: { healPct: 0.15, manaPct: 0.1 } },
  },
  vot_relit_wick: {
    id: 'vot_relit_wick',
    name: 'Relit Wick',
    description:
      'Gain 10% stamina, and clearing a fight floor restores 10% of your maximum health and mana.',
    tier: 'beeswax',
    vow: 'grace',
    effect: { stats: { staPct: 0.1 } },
    special: { floorHealPct: 0.1 },
  },
  vot_sanctified_wax: {
    id: 'vot_sanctified_wax',
    name: 'Sanctified Wax',
    description:
      'Your healing spells heal for 10% more, and clearing a fight floor restores 35% of your maximum health and mana.',
    tier: 'hallowed',
    vow: 'grace',
    effect: { global: { healPct: 0.1 } },
    special: { floorHealPct: 0.35 },
  },
  vot_golden_censer: {
    id: 'vot_golden_censer',
    name: 'Golden Censer',
    description:
      'Finish this descent to earn 2 extra Delve Marks (within the daily three full clears) and double the copper from the finish.',
    tier: 'hallowed',
    vow: 'grace',
    effect: {},
    special: { finishMarks: 2, finishCopperPct: 1 },
  },
};

export const DELVE_VOTIVE_IDS: string[] = Object.keys(DELVE_VOTIVES);

/** How many Votives of one Vow wake its Resonance. */
export const DELVE_RESONANCE_THRESHOLD = 3;

export interface DelveResonanceDef {
  vow: DelveVow;
  name: string;
  description: string;
  effect: DelveVotiveEffect;
  special?: DelveVotiveSpecial;
}

export const DELVE_RESONANCES: Record<DelveVow, DelveResonanceDef> = {
  ember: {
    vow: 'ember',
    name: 'Ember Resonance',
    description:
      'Your critical strikes deal an extra 10% of a normal hit: from 200% to 210% for attacks and abilities, and from 150% to 160% for spells.',
    effect: { global: { critDmgPhysPct: 0.1, critDmgSpellPct: 0.1 } },
  },
  ward: {
    vow: 'ward',
    name: 'Ward Resonance',
    description: 'Gain 5% maximum health and a Candle (2 at most).',
    effect: { stats: { maxHpPct: 0.05 } },
    special: { candles: 1 },
  },
  grace: {
    vow: 'grace',
    name: 'Grace Resonance',
    description:
      'Your healing spells heal for 5% more, and clearing a fight floor restores 25% of your maximum health and mana.',
    effect: { global: { healPct: 0.05 } },
    special: { floorHealPct: 0.25 },
  },
};

export const DELVE_VOWS: DelveVow[] = ['ember', 'ward', 'grace'];

/** The shrine's always-available choice: rest instead of taking an Omen. */
export const DELVE_SHRINE_REST = 'rest';

export interface DelveOmenDef {
  id: string;
  name: string;
  description: string;
  effect: DelveVotiveEffect;
  special: DelveVotiveSpecial;
}

/** Omens: a personal curse for the rest of the descent, paid back at the finish.
 * The payoff only lands if the descent is finished; a wipe forfeits it. */
export const DELVE_OMENS: Record<string, DelveOmenDef> = {
  omen_thin_blood: {
    id: 'omen_thin_blood',
    name: 'Thin Blood',
    description:
      'You have 15% less maximum health. Finish the descent for 2 extra Delve Marks (within the daily three full clears).',
    effect: { stats: { maxHpPct: -0.15 } },
    special: { finishMarks: 2 },
  },
  omen_rusted_mail: {
    id: 'omen_rusted_mail',
    name: 'Rusted Mail',
    description:
      'You have 30% less armor. Finish the descent for 2 extra Delve Marks (within the daily three full clears).',
    effect: { stats: { armorPct: -0.3 } },
    special: { finishMarks: 2 },
  },
  omen_heavy_hands: {
    id: 'omen_heavy_hands',
    name: 'Heavy Hands',
    description:
      'Your abilities, spells and healing are 10% weaker. Finish the descent for 2 extra Delve Marks (within the daily three full clears) and 50% more clear XP.',
    effect: { global: { meleeDmgPct: -0.1, spellDmgPct: -0.1, healPct: -0.1 } },
    special: { finishMarks: 2, finishXpPct: 0.5 },
  },
  omen_snuffed_wick: {
    id: 'omen_snuffed_wick',
    name: 'Snuffed Wick',
    description:
      'Every Candle you hold goes out. Until you gain another, your next death ends the descent for your whole party. Finish it for 3 extra Delve Marks (within the daily three full clears).',
    effect: {},
    special: { snuffCandles: true, finishMarks: 3 },
  },
};

export const DELVE_OMEN_IDS: string[] = Object.keys(DELVE_OMENS);

// ---------------------------------------------------------------------------
// The unlock ladder. Each rung widens the descent's OPTIONS (a reroll, the
// Omens, a starting offer, a wider Hallowed pool), never raw power, so meta
// progress makes runs more interesting without trivializing them. Rungs derive
// from persisted facts (delveDeepest and delveClears), so a veteran with clears
// from before the descent existed starts with the rungs they have earned.
// ---------------------------------------------------------------------------

export type DescentUnlockRequirement =
  | { kind: 'deepest'; floors: number }
  | { kind: 'clears'; count: number; tier?: 'heroic' };

export interface DescentUnlockDef {
  id: DescentUnlockId;
  name: string;
  /** What the rung grants (English source of delveUi.unlock.<id>.desc). */
  description: string;
  requirement: DescentUnlockRequirement;
}

export const DESCENT_UNLOCKS: DescentUnlockDef[] = [
  {
    id: 'kindling',
    name: 'Kindling',
    description:
      'Clear an elite floor: once per descent, Rekindle a Votive offer for three new choices.',
    requirement: { kind: 'deepest', floors: 3 },
  },
  {
    id: 'first_light',
    name: 'First Light',
    description: 'Finish a descent: the shrine offers Omens, curses that pay out at the finish.',
    requirement: { kind: 'clears', count: 1 },
  },
  {
    id: 'candlewatch',
    name: 'Candlewatch',
    description: 'Finish 5 descents: begin every descent with a Tallow Votive offer.',
    requirement: { kind: 'clears', count: 5 },
  },
  {
    id: 'hallowed_ground',
    name: 'Hallowed Ground',
    description: 'Finish a Heroic descent: Ember Tithe and Last Light join the Hallowed Votives.',
    requirement: { kind: 'clears', count: 1, tier: 'heroic' },
  },
];
