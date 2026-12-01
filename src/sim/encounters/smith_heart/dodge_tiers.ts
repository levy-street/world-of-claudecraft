// Leaf, pure: the Smith's Heart's dodgeable damage per tier (the owner's
// call of 2026-11-30, first on the Guardian of the Heat, then the Hammer
// Council, the Guardian of the Breath and the Guardian of the Quench).
//
// The rule: Normal forgives (no row: every mechanic keeps its tuned range
// times the tier's factor, byte for byte), Heroic punishes (a failed dodge
// leaves a full-health cloth damage dealer at about 15 percent, a burning
// floor hurts a lot but leaves time to step out), Mythic kills (a failed
// dodge is a death). Each row is a SHARE of DODGE_TUNING.health, a level-20
// cloth damage dealer's raid health, so what lands is the tier's whatever the
// mechanic's own range: a strike (one hit a player plays the mechanic right
// takes nothing from) and a burn (a floor or a pulse that bites whoever
// stays in it, per second).
//
// Only what a player who plays the mechanic right takes nothing from rides a
// row; each fight's ids document which of its mechanics do. Imports nothing;
// no rng of its own (rollDodgeTier draws once from the rng it is handed).

/** One tier's dodgeable damage, as shares of DODGE_TUNING.health. */
export interface DodgeTierRules {
  /** One strike's landed middle. */
  readonly strike: number;
  /** A burning floor's a second: each tick lands its part of it. */
  readonly burn: number;
}

/** What a dodgeable hit is: one strike, or a burning floor's tick. */
export type DodgeKind = 'strike' | 'burn';

export const DODGE_TUNING = {
  // A level-20 cloth damage dealer's raid health. The balance workbench's BiS
  // / best live Heroic parse loadouts give the cloth damage specs 1,295
  // (Frost) to 1,477 (Demonology), the bot raid's BiS pull logged a mage at
  // 1,395 and a warlock at 1,437.
  health: 1400,
  // Each roll lands within this share of its middle.
  spread: 0.03,
  // A burn's tick lands at most this many seconds of the floor: a pulse that
  // samples slower than a second (the Hammer Council's Restless Stone rings
  // every 2 s) catches a body that may have just stepped in, so it lands one
  // second's burn, never a strike. Every faster tick lands its own part.
  burnTickCap: 1,
} as const;

/** Heroic: a strike leaves a full cloth damage dealer near 15 percent (1,190
 *  of 1,400), two without a heal kill; a floor burns 616 a second, so about
 *  2 s in it is nearly a death. */
export const DODGE_HEROIC: DodgeTierRules = { strike: 0.85, burn: 0.44 };

/** Mythic: a failed dodge kills. 3,500, past the highest cloth health (about
 *  1,480 BiS) and a full tank's (about 2,730 BiS) alike, since every one of
 *  these is the tank's to dodge too; a floor burns 1,750 a second. */
export const DODGE_MYTHIC: DodgeTierRules = { strike: 2.5, burn: 1.25 };

/** The seconds of a burn one tick of `tick` seconds lands (burnTickCap). */
export function dodgeBurnSeconds(tick: number): number {
  return Math.min(tick, DODGE_TUNING.burnTickCap);
}

/** A dodgeable hit's landed middle on a tier (before the body's own factor;
 *  a burn's for one tick of `tick` seconds), or null on a tier with no row
 *  (Normal: the mechanic's tuned range times its factor). */
export function dodgeTierMid(row: DodgeTierRules | null, kind: DodgeKind, tick = 1): number | null {
  if (!row) return null;
  return DODGE_TUNING.health * (kind === 'strike' ? row.strike : row.burn * dodgeBurnSeconds(tick));
}

/** A dodgeable hit's roll range on a tier (dodgeTierMid within spread), or
 *  null on a tier with no row. */
export function dodgeTierRange(
  row: DodgeTierRules | null,
  kind: DodgeKind,
  tick = 1,
): readonly [number, number] | null {
  const mid = dodgeTierMid(row, kind, tick);
  if (mid === null) return null;
  const k = DODGE_TUNING.spread;
  return [mid * (1 - k), mid * (1 + k)];
}

/** The rng a roll draws from (the sim's Rng satisfies it). */
export interface DodgeRng {
  range(min: number, max: number): number;
}

/** One dodgeable hit on a tier: its row's range times the body's own factor
 *  (1 unless a transform set it), rounded as every Smith's Heart fight rolls,
 *  one rng draw; or null WITHOUT a draw on a tier with no row, so the caller
 *  rolls its tuned range exactly as before. */
export function rollDodgeTier(
  rng: DodgeRng,
  row: DodgeTierRules | null,
  kind: DodgeKind,
  bodyMult: number,
  tick = 1,
): number | null {
  const r = dodgeTierRange(row, kind, tick);
  if (!r) return null;
  return Math.max(1, Math.round(rng.range(r[0], r[1]) * bodyMult));
}
