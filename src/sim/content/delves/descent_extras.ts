// ---------------------------------------------------------------------------
// The descent's extras (data-as-code): named Pact combos, the Cursed Altar's
// curses, and the Weekly Descent's rule twists. Effects use the same flat
// `stats` / `global` groups and `special` keys as the Pacts themselves, so the
// boon fold (delves/votive_core.ts) reads them with no code of their own.
//
// English names and descriptions are the source; the HUD renders them through
// the hudChrome.descentExtras.* t() keys, never these fields.
// ---------------------------------------------------------------------------

import type { DelveVow } from '../../types';
import type { DelveVotiveEffect, DelveVotiveSpecial } from './votive_cards';

/** Two different Pacts held together wake a combo: one extra bonus, once,
 *  however many copies of either are held. */
export interface PactComboDef {
  id: string;
  name: string;
  description: string;
  pacts: readonly [string, string];
  effect: DelveVotiveEffect;
  special: DelveVotiveSpecial;
}

const combo = (
  id: string,
  name: string,
  description: string,
  pacts: readonly [string, string],
  special: DelveVotiveSpecial,
): PactComboDef => ({ id, name, description, pacts, effect: {}, special });

/** Append-only: a character's Codex stores these ids. No pair needs a class, a
 *  role or an unlock, so every character can find all of them. */
export const PACT_COMBOS: readonly PactComboDef[] = [
  combo(
    'combo_open_flame',
    'Open Flame',
    'Your first hit on each enemy deals 25% more damage.',
    ['vot_first_spark', 'vot_opening_salvo'],
    { firstHitPct: 0.25 },
  ),
  combo(
    'combo_headsman',
    'The Headsman',
    'You deal 15% more damage to enemies below 30% health.',
    ['vot_snuffers_mercy', 'vot_elites_bane'],
    { executePct: 0.15 },
  ),
  combo(
    'combo_iron_maiden',
    'Iron Maiden',
    'Enemies that strike you in melee take 6% of the damage back.',
    ['vot_thornwick', 'vot_thick_tallow'],
    { thornPct: 0.06 },
  ),
  combo(
    'combo_waxen_fortress',
    'Waxen Fortress',
    'Start each floor with a shield worth 10% of your maximum health.',
    ['vot_pilot_light', 'vot_tallow_guard'],
    { floorShieldPct: 0.1 },
  ),
  combo(
    'combo_house_wins',
    'The House Wins',
    'Gain 4 Luck.',
    ['vot_coin_toss', 'vot_gamblers_taper'],
    { luck: 4 },
  ),
  combo(
    'combo_second_wind',
    'Second Wind',
    'Dodging heals you for 5% of your maximum health.',
    ['vot_light_feet', 'vot_runners_breath'],
    { dodgeHealPct: 0.05 },
  ),
  combo(
    'combo_blood_price',
    'Blood Price',
    'Heal for 5% of the damage you deal.',
    ['vot_blood_and_wax', 'vot_second_skin'],
    { leechPct: 0.05 },
  ),
  combo(
    'combo_jackpot_run',
    'Lucky Streak',
    'Gain 5 Luck.',
    ['vot_golden_thread', 'vot_rabbits_foot'],
    { luck: 5 },
  ),
  combo(
    'combo_ring_of_fire',
    'Ring of Fire',
    'Move 10% faster.',
    ['vot_blazing_path', 'vot_comet_trail'],
    { stride: 0.1 },
  ),
  combo(
    'combo_firestorm',
    'Firestorm',
    'Enemies you kill explode for 15% of their maximum health.',
    ['vot_conflagration', 'vot_sparkcatch'],
    { killExplodePct: 0.15 },
  ),
  combo(
    'combo_deep_devotion',
    'Deep Devotion',
    'Deal 2% more damage for each floor cleared this descent.',
    ['vot_depthfire', 'vot_deep_breath'],
    { perFloorPct: 0.02 },
  ),
  combo(
    'combo_eternal_flame',
    'Eternal Flame',
    'Light a Candle, and hold one more than usual.',
    ['vot_everwick', 'vot_phoenix_rise'],
    { candleCap: 1, candles: 1 },
  ),
];

export const PACT_COMBOS_BY_ID: Readonly<Record<string, PactComboDef>> = Object.fromEntries(
  PACT_COMBOS.map((c) => [c.id, c]),
);

/** A curse the Cursed Altar asks for in exchange for an S tier Pact. It lasts
 *  until the descent ends. */
export interface PactCurseDef {
  id: string;
  name: string;
  description: string;
  effect: DelveVotiveEffect;
  special: DelveVotiveSpecial;
  /** Candles that go out as the bargain is struck. */
  snuff?: number;
}

export const PACT_CURSES: Readonly<Record<string, PactCurseDef>> = {
  curse_brittle: {
    id: 'curse_brittle',
    name: 'Brittle Bones',
    description: 'You have 12% less maximum health.',
    effect: { stats: { maxHpPct: -0.12 } },
    special: {},
  },
  curse_rust: {
    id: 'curse_rust',
    name: 'Creeping Rust',
    description: 'You have 25% less armor.',
    effect: { stats: { armorPct: -0.25 } },
    special: {},
  },
  curse_dull: {
    id: 'curse_dull',
    name: 'Dulled Edge',
    description: 'Your abilities, spells and healing are 8% weaker.',
    effect: { global: { meleeDmgPct: -0.08, spellDmgPct: -0.08, healPct: -0.08 } },
    special: {},
  },
  curse_ill_luck: {
    id: 'curse_ill_luck',
    name: 'Ill Luck',
    description: 'You lose 3 Luck.',
    effect: {},
    special: { luck: -3 },
  },
  curse_cold_wick: {
    id: 'curse_cold_wick',
    name: 'Cold Wick',
    description: 'One of your Candles goes out at once.',
    effect: {},
    special: {},
    snuff: 1,
  },
};

/** The stable name a Cursed Altar's entity travels under; the HUD localizes it. */
export const CURSED_ALTAR_NAME = 'Cursed Altar';

export const CURSED_ALTAR = {
  /** Chance a rest floor past the first holds an altar. Rest floors come every
   *  five floors, so this is about one altar in fifteen. */
  chance: 1 / 3,
  /** Bargains shown beside "walk away". */
  bargains: 2,
} as const;

/** One week's rule change. Every field is read where the rule lives. */
export interface WeeklyTwistDef {
  id: string;
  name: string;
  description: string;
  /** Every Pact offered belongs to this Vow. */
  vow?: DelveVow;
  /** Extra cards on every offer. */
  extraCards?: number;
  /** Elites standing in each plain fight, in place of the usual one. */
  elitesPerFight?: number;
  /** Elite floors become boss floors. */
  bossRush?: boolean;
  /** Players start with no Candles and rest floors light none. */
  noCandles?: boolean;
  /** Luck every player starts with. */
  luck?: number;
  /** Extra enemy health and damage (0.25 = 25%). */
  enemyPct?: number;
  /** Affixes awake from the first floor, on top of the rank's. */
  extraAffixes?: number;
}

/** The rotation, one per week in order. */
export const WEEKLY_TWISTS: readonly WeeklyTwistDef[] = [
  {
    id: 'ember_week',
    name: 'Nothing but Embers',
    description: 'Every Pact offered is an Ember Pact.',
    vow: 'ember',
  },
  {
    id: 'twice_the_elites',
    name: 'Twice the Elites',
    description: 'Every plain fight holds 2 elites. Offers show 1 more card.',
    elitesPerFight: 2,
    extraCards: 1,
  },
  {
    id: 'last_wick',
    name: 'The Last Wick',
    description: 'You start with no Candles and rest floors light none. Offers show 1 more card.',
    noCandles: true,
    extraCards: 1,
  },
  {
    id: 'boss_rush',
    name: 'Boss Rush',
    description: 'Every elite floor is a boss floor.',
    bossRush: true,
  },
  {
    id: 'high_stakes',
    name: 'High Stakes',
    description: 'You start with 5 extra Luck. Enemies have 25% more health and damage.',
    luck: 5,
    enemyPct: 0.25,
  },
  {
    id: 'restless_depths',
    name: 'Restless Depths',
    description: 'Two more affixes are awake from the first floor. Offers show 1 more card.',
    extraAffixes: 2,
    extraCards: 1,
  },
];

export function weeklyTwist(id: string | null | undefined): WeeklyTwistDef | null {
  return WEEKLY_TWISTS.find((t) => t.id === id) ?? null;
}
