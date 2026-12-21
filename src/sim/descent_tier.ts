// The Descent Sigil ladder: a cosmetic badge for the deepest descent floor a
// character has ever reached (PlayerMeta.delveDeepest, Endless floors included).
// It grants no gameplay power; the sim only stamps the number on the entity
// (Entity.descentBest) so nameplates, the player card and the leaderboard can
// show it. Pure and host-agnostic, like dev_tier.ts beside it.

export interface DescentTierCore {
  /** 1-based rung (1 = Delver, 6 = Voidwalker). */
  index: number;
  /** Stable machine key (presentation lookup, CSS hooks). */
  key: DescentTierKey;
  /** Deepest floor needed to reach this rung. */
  threshold: number;
}

export type DescentTierKey =
  | 'delver'
  | 'deepdelver'
  | 'unfathomed'
  | 'abyssbound'
  | 'riftbound'
  | 'voidwalker';

export const DESCENT_TIER_DEFS: readonly DescentTierCore[] = [
  { index: 1, key: 'delver', threshold: 10 },
  { index: 2, key: 'deepdelver', threshold: 25 },
  { index: 3, key: 'unfathomed', threshold: 50 },
  { index: 4, key: 'abyssbound', threshold: 75 },
  { index: 5, key: 'riftbound', threshold: 100 },
  { index: 6, key: 'voidwalker', threshold: 150 },
];

/** The rung a deepest floor reaches, or undefined below the first. */
export function descentTierFor(best: number | undefined): DescentTierCore | undefined {
  let out: DescentTierCore | undefined;
  for (const def of DESCENT_TIER_DEFS) if ((best ?? 0) >= def.threshold) out = def;
  return out;
}

/** Stamp a player's deepest floor on their entity (absent at zero). */
export function stampDescentBest(e: { descentBest?: number } | undefined, deepest: number): void {
  if (!e) return;
  e.descentBest = deepest > 0 ? Math.floor(deepest) : undefined;
}
