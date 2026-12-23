// ---------------------------------------------------------------------------
// Pact Evolutions (data-as-code): a Pact held PACT_EVOLVE_COPIES times becomes a
// named, stronger Pact with an effect of its own, on top of what its copies give.
// The effect counts once, however many more copies are held. Effects use the same
// `special` keys as the Pacts, so the boon fold (delves/votive_core.ts) reads them.
//
// English names and descriptions are the source; the HUD renders them through the
// hudChrome.descentPeaks.evolution.* t() keys, never these fields.
// ---------------------------------------------------------------------------

import type { DelveVotiveEffect, DelveVotiveSpecial } from './votive_cards';

/** Copies of one Pact that evolve it. */
export const PACT_EVOLVE_COPIES = 3;

export interface PactEvolutionDef {
  /** The Pact that evolves; at most one evolution each. */
  pact: string;
  name: string;
  description: string;
  effect: DelveVotiveEffect;
  special: DelveVotiveSpecial;
}

const evolution = (
  pact: string,
  name: string,
  description: string,
  special: DelveVotiveSpecial,
): PactEvolutionDef => ({ pact, name, description, effect: {}, special });

export const PACT_EVOLUTIONS: readonly PactEvolutionDef[] = [
  evolution(
    'vot_wickstorm',
    'Eye of the Storm',
    'A storm follows you. Every 2 sec in combat, lightning strikes up to 3 enemies within 12 yards, each for 15% of the damage you dealt since the last strike.',
    { stormShare: 0.15 },
  ),
  evolution(
    'vot_wildfire_wax',
    'Wildfire Unbound',
    "When your damage over time effects spread, the fire also bursts for 10% of the dead enemy's maximum health on every enemy it reaches.",
    { spreadBurstPct: 0.1 },
  ),
  evolution(
    'vot_echo_flame',
    'Endless Echo',
    'Each echo strikes for 75% of the damage instead of 50%.',
    { echoPower: 0.25 },
  ),
  evolution(
    'vot_crown_of_cinders',
    'Crown of the Pyre King',
    'Killing an elite or a boss sets you ablaze: deal 40% more damage for 20 sec.',
    { ablazePct: 0.4 },
  ),
  evolution(
    'vot_blazing_path',
    'Scorched Earth',
    'Your fire reaches 8 yards and burns twice as hard.',
    { trailReach: 4, trailPower: 1 },
  ),
  evolution(
    'vot_snake_eyes',
    'Loaded Dice',
    'One card in every Pact offer is a Pact you already hold, one close to evolving first.',
    { pieceCards: 1 },
  ),
  evolution(
    'vot_charmed_wax',
    'Heart of Gold',
    'Your critical strikes deal an extra 1% of a normal hit for every point of Luck you have.',
    { critDmgPerLuck: 0.01 },
  ),
  evolution(
    'vot_renewing_bulwark',
    'Breaking Bulwark',
    'Each time your shield returns in combat, it strikes every enemy within 8 yards for twice its size.',
    { bulwarkPulse: 2 },
  ),
  evolution(
    'vot_mending_breath',
    "Reaper's Breath",
    'Each enemy you kill also cuts your active cooldowns by 3 sec.',
    { killCdrSec: 3 },
  ),
];

export const PACT_EVOLUTIONS_BY_PACT: Readonly<Record<string, PactEvolutionDef>> =
  Object.fromEntries(PACT_EVOLUTIONS.map((e) => [e.pact, e]));
