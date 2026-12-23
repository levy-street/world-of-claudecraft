// The rules behind Pact Evolutions (content/delves/pact_evolutions.ts): which held
// Pacts have evolved, and which are close. Pure functions over ids: an evolution is
// always read from the copies held, so a save and a resume need nothing of their own.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import {
  PACT_EVOLUTIONS,
  PACT_EVOLUTIONS_BY_PACT,
  PACT_EVOLVE_COPIES,
  type PactEvolutionDef,
} from '../content/delves/pact_evolutions';

function copies(votives: readonly string[], id: string): number {
  let n = 0;
  for (const held of votives) if (held === id) n += 1;
  return n;
}

/** The evolutions these held Pacts have reached, in table order. */
export function activeEvolutions(votives: readonly string[]): PactEvolutionDef[] {
  if (votives.length < PACT_EVOLVE_COPIES) return [];
  return PACT_EVOLUTIONS.filter((e) => copies(votives, e.pact) >= PACT_EVOLVE_COPIES);
}

/** The evolution this Pact has reached, or null. */
export function evolvedPact(id: string, votives: readonly string[]): PactEvolutionDef | null {
  const def = PACT_EVOLUTIONS_BY_PACT[id];
  return def && copies(votives, id) >= PACT_EVOLVE_COPIES ? def : null;
}

/** Copies this Pact still needs to evolve; 0 once it has, or when it never does. */
export function copiesToEvolve(id: string, votives: readonly string[]): number {
  if (!PACT_EVOLUTIONS_BY_PACT[id]) return 0;
  return Math.max(0, PACT_EVOLVE_COPIES - copies(votives, id));
}

/** True for a Pact already started (held at least once) that can still evolve. */
export function isEvolutionPiece(id: string, votives: readonly string[]): boolean {
  const left = copiesToEvolve(id, votives);
  return left > 0 && left < PACT_EVOLVE_COPIES;
}
