// The Pact Forge: on a rest floor, once, burn three held Pacts for one more copy of a
// Pact still held. The burned Pacts give heat by tier and a copy costs heat by tier, so
// three weak Pacts never buy a strong one. The deal travels as a shrine choice made of
// catalog positions ("forge:4.17.17>92"), short enough for the command it rides on.
// Pure rules over ids; descent.ts strikes the deal.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { DELVE_VOTIVE_IDS, DELVE_VOTIVES } from '../content/delves/votives';
import type { DelveVotiveTier } from '../types';

/** Pacts burned for one copy. */
export const FORGE_BURNS = 3;
/** Heat one burned Pact gives. */
export const FORGE_HEAT: Readonly<Record<DelveVotiveTier, number>> = {
  d: 1,
  c: 2,
  b: 3,
  a: 4,
  s: 5,
};
/** Heat one more copy of a Pact costs. */
export const FORGE_COST: Readonly<Record<DelveVotiveTier, number>> = {
  d: 3,
  c: 4,
  b: 5,
  a: 7,
  s: 9,
};

/** The shrine offer that opens the forge's window. */
export const FORGE_OPEN = 'forge';
const PREFIX = 'forge:';

export interface ForgeDeal {
  burn: string[];
  pactId: string;
}

export function forgeHeat(burn: readonly string[]): number {
  return burn.reduce((sum, id) => sum + FORGE_HEAT[DELVE_VOTIVES[id]?.tier ?? 'd'], 0);
}

export function forgeCost(pactId: string): number {
  return FORGE_COST[DELVE_VOTIVES[pactId]?.tier ?? 's'];
}

/** The Pacts left once these are burned, or null when they are not all held. */
export function afterBurning(votives: readonly string[], burn: readonly string[]): string[] | null {
  const left = [...votives];
  for (const id of burn) {
    // The latest copy goes, so the build keeps its first-picked order.
    const at = left.lastIndexOf(id);
    if (at < 0) return null;
    left.splice(at, 1);
  }
  return left;
}

/** Whether a player holding these Pacts can strike this deal. */
export function forgeAllows(votives: readonly string[], deal: ForgeDeal): boolean {
  if (deal.burn.length !== FORGE_BURNS || !DELVE_VOTIVES[deal.pactId]) return false;
  const left = afterBurning(votives, deal.burn);
  return !!left?.includes(deal.pactId) && forgeHeat(deal.burn) >= forgeCost(deal.pactId);
}

export function forgeChoiceId(deal: ForgeDeal): string {
  const at = (id: string): number => DELVE_VOTIVE_IDS.indexOf(id);
  return `${PREFIX}${deal.burn.map(at).join('.')}>${at(deal.pactId)}`;
}

/** The deal a choice names, or null for any other choice. */
export function parseForgeChoice(choiceId: string): ForgeDeal | null {
  const m = /^forge:(\d+(?:\.\d+)*)>(\d+)$/.exec(choiceId);
  if (!m) return null;
  const burn = m[1].split('.').map((n) => DELVE_VOTIVE_IDS[Number(n)]);
  const pactId = DELVE_VOTIVE_IDS[Number(m[2])];
  return pactId && burn.every((id) => !!id) ? { burn, pactId } : null;
}
