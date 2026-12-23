// Prismatic Pacts and Double or Nothing: the two gambles on a Pact offer. Any card can
// come up Prismatic and counts as two copies. A card can also be bet on a coin flip:
// won, it becomes a card one tier higher (an S card turns Prismatic); lost, the whole
// offer is gone. Pure rules over ids and seeds; descent.ts applies them. Every roll is
// on a stream of its own, so neither moves the cards an offer deals.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { DELVE_VOTIVE_IDS, DELVE_VOTIVES } from '../content/delves/votives';
import { Rng } from '../rng';
import type { DelveVotiveOffer, DelveVotiveTier } from '../types';
import { VOTIVE_TIER_ORDER, type VotiveDrawInput, votiveEligible } from './votive_core';

export const PACT_BET = {
  /** The chance of each card to come up Prismatic. */
  prismaticChance: 1 / 50,
  /** Copies a Prismatic Pact counts as. */
  prismaticCopies: 2,
  /** The chance to win a bet. */
  winChance: 0.5,
} as const;

const PRISM_SALT = 0x5b15a71c;
const BET_SALT = 0x2b0171e5;
const PREFIX = 'bet:';

/** The cards of a fresh hand that come up Prismatic. */
export function rollPrismatic(seed: number, choices: readonly string[]): string[] {
  const rng = new Rng((seed ^ PRISM_SALT) >>> 0);
  // One roll per card whatever comes up, so a card's luck never hangs on its neighbours.
  return choices.filter(() => rng.next() < PACT_BET.prismaticChance);
}

/** A bet travels as a Pact pick ("bet:vot_wickstorm"), on the command picks already use. */
export function betChoiceId(pactId: string): string {
  return PREFIX + pactId;
}

/** The Pact a bet names, or null for a plain pick. */
export function parseBetChoice(id: string): string | null {
  return id.startsWith(PREFIX) ? id.slice(PREFIX.length) : null;
}

/** What winning a bet on this card makes of it: a card of the next tier, the same card
 *  Prismatic (S has no higher tier), or null when it cannot rise any further. */
export function betPrize(
  offer: Pick<DelveVotiveOffer, 'gift' | 'prismatic'>,
  pactId: string,
): DelveVotiveTier | 'prismatic' | null {
  const def = DELVE_VOTIVES[pactId];
  if (!def || offer.gift) return null;
  const next = VOTIVE_TIER_ORDER[VOTIVE_TIER_ORDER.indexOf(def.tier) + 1];
  if (next) return next;
  return offer.prismatic?.includes(pactId) ? null : 'prismatic';
}

/** Flip the coin on one card of an offer. Returns the hand a win deals (one card), or
 *  null when the bet is lost. A Prismatic card that wins stays Prismatic. */
export function settleBet(
  input: VotiveDrawInput,
  offer: DelveVotiveOffer,
  pactId: string,
): { pactId: string; prismatic: boolean } | null {
  const rng = new Rng((input.seed ^ BET_SALT) >>> 0);
  if (rng.next() >= PACT_BET.winChance) return null;
  const prismatic = !!offer.prismatic?.includes(pactId);
  const out = [...(input.exclude ?? []), ...offer.choices];
  const from = VOTIVE_TIER_ORDER.indexOf(DELVE_VOTIVES[pactId].tier) + 1;
  for (const tier of VOTIVE_TIER_ORDER.slice(from)) {
    const pool = DELVE_VOTIVE_IDS.filter(
      (id) =>
        DELVE_VOTIVES[id].tier === tier &&
        !out.includes(id) &&
        (!input.vow || DELVE_VOTIVES[id].vow === input.vow) &&
        votiveEligible(id, input.cls, input.role, input.unlocks, input.owned, input.endless),
    );
    if (pool.length > 0) return { pactId: pool[rng.int(0, pool.length - 1)], prismatic };
  }
  return { pactId, prismatic: true };
}
