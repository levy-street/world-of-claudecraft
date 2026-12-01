// Resolved per-difficulty damage for the Smith's Heart aura tooltips
// (docs/design/tooltip-writing.md: resolved values, never "X% more"). Every
// encounter hit rolls its tuned range and multiplies it by the tier's damage
// factor (the encounters' `roll`: Math.max(1, round(value * mult))), so a
// tooltip shows Normal's range from the tuning and each harder tier's range
// through this one rounding rule. The client cannot know which tier a pull is
// on, so the tooltip names every tier's resolved range. Pure: the five fights'
// descriptors (council/breath/quench/heat/final[_phase]_aura_effect.ts) call
// it with their own difficulty table's factor. Pinned by
// tests/smith_heart_tier_tooltips.test.ts.

import {
  type DodgeKind,
  type DodgeTierRules,
  dodgeTierRange,
} from '../sim/encounters/smith_heart/dodge_tiers';

/** One tuned value at a tier's damage factor, rounded the way the fight rolls. */
export function tierValue(value: number, mult: number): number {
  return Math.max(1, Math.round(value * mult));
}

/** A tuned min/max range at a tier's damage factor, under `<prefix>Min/Max`. */
export function tierRange(
  prefix: string,
  min: number,
  max: number,
  mult: number,
): Record<string, number> {
  return { [`${prefix}Min`]: tierValue(min, mult), [`${prefix}Max`]: tierValue(max, mult) };
}

/** A dodgeable mechanic's range on one tier under `<prefix>Min/Max`, as the
 *  fight rolls it (encounters/smith_heart/dodge_tiers.ts rollDodgeTier): the
 *  tier's dodge row (a strike, or a burn's one tick of `tick` seconds, at a
 *  factor of one), or on a tier with none (Normal) the tuned range at the
 *  tier's damage factor. */
export function dodgeTierValues(
  prefix: string,
  row: DodgeTierRules | null,
  kind: DodgeKind,
  min: number,
  max: number,
  mult: number,
  tick = 1,
): Record<string, number> {
  const r = dodgeTierRange(row, kind, tick);
  return r ? tierRange(prefix, r[0], r[1], 1) : tierRange(prefix, min, max, mult);
}

/** For a line that still names Heroic and Mythic together under one
 *  `<h>Min/Max` pair (its locale fills say so too): Heroic's least to Mythic's
 *  most out of the two tiers' own ranges (`<h>` and `<m>`), so the line holds
 *  on both tiers now that their dodge rows differ. Each tier's own range waits
 *  on that line's reword with its non-Latin fills. */
export function heroicThroughMythic(
  nums: Record<string, number>,
  h = 'heroic',
  m = 'mythic',
): Record<string, number> {
  return { [`${h}Min`]: nums[`${h}Min`], [`${h}Max`]: nums[`${m}Max`] };
}
