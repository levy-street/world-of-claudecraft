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

import type { DelveVow } from '../../types';
import type { DelveVotiveEffect, DelveVotiveSpecial } from './votive_cards';

// The cards themselves are generated from the Votive catalog (votive_cards.ts).
export {
  DELVE_VOTIVE_IDS,
  DELVE_VOTIVE_MULT_KEYS,
  DELVE_VOTIVES,
  type DelveVotiveDef,
  type DelveVotiveEffect,
  type DelveVotiveSpecial,
  type DescentUnlockId,
} from './votive_cards';

import type { DescentUnlockId } from './votive_cards';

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
  fortune: {
    vow: 'fortune',
    name: 'Fortune Resonance',
    description: 'Gain 2 Luck.',
    effect: {},
    special: { luck: 2 },
  },
};

export const DELVE_VOWS: DelveVow[] = ['ember', 'ward', 'grace', 'fortune'];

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
    special: { snuffCandles: 1, finishMarks: 3 },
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
      'Clear an elite floor: once per descent, Rekindle a Pact offer for three new choices.',
    requirement: { kind: 'deepest', floors: 3 },
  },
  {
    id: 'first_light',
    name: 'First Light',
    description:
      'Finish a descent: Cursed Altars wake on some rest floors, trading an S Pact for a curse.',
    requirement: { kind: 'clears', count: 1 },
  },
  {
    id: 'candlewatch',
    name: 'Candlewatch',
    description: 'Finish 5 descents: begin every descent with a Pact offer.',
    requirement: { kind: 'clears', count: 5 },
  },
  {
    id: 'hallowed_ground',
    name: 'Hallowed Ground',
    description: 'Finish a Heroic descent: Ember Tithe and Last Light join the Pact pool.',
    requirement: { kind: 'clears', count: 1, tier: 'heroic' },
  },
];
