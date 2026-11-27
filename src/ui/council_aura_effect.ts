// What the Smith's Heart's Hammer Council auras DO, for their buff/debuff hover
// tooltip (docs/design/tooltip-writing.md). A pure descriptor like the rest of
// aura_effect.ts (which calls this before the generic kind line): it returns a
// hudChrome.auraEffect.council.* key plus the raw numbers, and the HUD formats
// the numbers and renders t(key, values). The three player marks ride a
// zero-value marker kind whose generic line would say nothing true, so each
// says its rule instead; Memory of Stone and Grieving Fury say the survivor's
// share. Every
// number comes from the council's tuning (src/sim/encounters/smith_heart/
// council_ids.ts), the same constants the fight reads; Hammer's Weight says
// its stacks' raise to the Guardian's own swings and the tier's swap count.
// Pinned by tests/smith_heart_council_ui.test.ts.

import {
  COUNCIL_AURAS,
  COUNCIL_DIFFICULTY,
  COUNCIL_TUNING as T,
} from '../sim/encounters/smith_heart/council_ids';
import type { AuraEffectDescriptor, AuraEffectInput } from './aura_effect';
import { tierRange, tierValue } from './heart_tier_damage';

const KEY = 'hudChrome.auraEffect.council';

const pct = (frac: number): number => Math.round(Math.abs(frac) * 100);
/** Normal's damage factor (x1.15 since the parse-calibrated pass of 2026-11-16). */
const NM = COUNCIL_DIFFICULTY.normal.damageMult;
/** Heroic's damage factor; Mythic shares it (pinned), so one range names both. */
const HM = COUNCIL_DIFFICULTY.heroic.damageMult;
/** Normal's and Heroic's lethal-punishment factor (Falling Rock and its
 *  tremor; council_scope.ts punishMult). */
const NP = COUNCIL_DIFFICULTY.normal.punishMult;
const HP = COUNCIL_DIFFICULTY.heroic.punishMult;
/** A Wrath endpoint on a tier, rounded in the fight's two steps
 *  (council_wrath.ts wrathRoll: the punishment roll, then the Wrath factor). */
const wrath = (value: number, tier: 'normal' | 'heroic' | 'mythic'): number =>
  tierValue(
    tierValue(value, COUNCIL_DIFFICULTY[tier].punishMult),
    COUNCIL_DIFFICULTY[tier].wrathMult,
  );

/** Narrow Shelter's crowded share on the tier the aura was worn on: the
 *  aura carries its tier's limit (value2), and every tier's limit is its own
 *  (pinned in tests/smith_heart_council_pillar_limit.test.ts), so the limit
 *  names the row; an unknown one says Normal's. */
function crowdShareFor(limit: number | undefined): number {
  for (const tier of ['normal', 'heroic', 'mythic'] as const) {
    if (COUNCIL_DIFFICULTY[tier].pillarLimit === limit) return COUNCIL_DIFFICULTY[tier].crowdShare;
  }
  return COUNCIL_DIFFICULTY.normal.crowdShare;
}

/** The council aura's descriptor, or null when `a` is not one of them. */
export function councilAuraEffectDescriptor(a: AuraEffectInput): AuraEffectDescriptor | null {
  switch (a.id) {
    // The entrance's marker (asleep, or waking): out of reach until it ends.
    case COUNCIL_AURAS.intro:
      return { key: `${KEY}.intro`, nums: {} };
    case COUNCIL_AURAS.wakeMark:
      return {
        key: `${KEY}.wakeMark`,
        nums: {
          radius: T.riseKnockRadius,
          min: tierValue(T.riseMin, NM),
          max: tierValue(T.riseMax, NM),
          ...tierRange('heroic', T.riseMin, T.riseMax, HM),
        },
      };
    case COUNCIL_AURAS.rockMark:
      return {
        key: `${KEY}.rockMark`,
        nums: {
          total: tierValue(T.rockTotal, NP),
          radius: T.rockRadius,
          soakers: T.rockMinSoakers,
          penalty: pct(T.rockPenaltyMult - 1),
          tremorMin: tierValue(T.rockTremorMin, NP),
          tremorMax: tierValue(T.rockTremorMax, NP),
          soulReach: T.soulRockReach,
          heroicTotal: tierValue(T.rockTotal, HP),
          ...tierRange('heroicTremor', T.rockTremorMin, T.rockTremorMax, HP),
        },
      };
    case COUNCIL_AURAS.resonance:
      return {
        key: `${KEY}.resonance`,
        nums: {
          every: T.resonanceEvery,
          min: tierValue(T.resonanceMin, NM),
          max: tierValue(T.resonanceMax, NM),
          radius: a.value2 && a.value2 > 0 ? a.value2 : T.resonanceRadius,
          ...tierRange('heroic', T.resonanceMin, T.resonanceMax, HM),
        },
      };
    case COUNCIL_AURAS.rushMark:
      return {
        key: `${KEY}.rushMark`,
        nums: {
          windup: T.rushWindup,
          stun: T.rushStunSeconds,
          exposed: pct(T.rushExposed),
          exposedSeconds: T.rushExposedSeconds,
          min: tierValue(T.rushMin, NM),
          max: tierValue(T.rushMax, NM),
          ...tierRange('heroic', T.rushMin, T.rushMax, HM),
        },
      };
    case COUNCIL_AURAS.rushExposed:
      return { key: `${KEY}.rushExposed`, nums: { pct: pct(a.value) } };
    case COUNCIL_AURAS.collapse:
      return {
        key: `${KEY}.collapse`,
        // A Mythic-only rule, so its range is Mythic's resolved one.
        nums: {
          every: T.collapseEvery,
          min: tierValue(T.collapseMin, COUNCIL_DIFFICULTY.mythic.damageMult),
          max: tierValue(T.collapseMax, COUNCIL_DIFFICULTY.mythic.damageMult),
        },
      };
    // Grieving Fury's two (encounters/smith_heart/council_fury.ts): the
    // damage the survivor's tier gave it, and its haste.
    case COUNCIL_AURAS.memory:
      return { key: `${KEY}.memory`, nums: { pct: pct(a.value) } };
    case COUNCIL_AURAS.fury:
      return { key: `${KEY}.fury`, nums: { pct: pct(a.value - 1) } };
    case COUNCIL_AURAS.pillarLimit:
      return {
        key: `${KEY}.pillarLimit`,
        // The Guardian's Wrath on whoever no pillar hides: the tier's damage
        // factor times its own Wrath factor (Heroic's and Mythic's kill anyone
        // unhidden short of a tank's strong defensive or an immunity).
        nums: {
          limit: a.value2 ?? 0,
          share: pct(crowdShareFor(a.value2)),
          min: wrath(T.wrathMin, 'normal'),
          max: wrath(T.wrathMax, 'normal'),
          heroicMin: wrath(T.wrathMin, 'heroic'),
          heroicMax: wrath(T.wrathMax, 'heroic'),
          mythicMin: wrath(T.wrathMin, 'mythic'),
          mythicMax: wrath(T.wrathMax, 'mythic'),
        },
      };
    // Hammer's Weight (council_wrath.ts landWeight): the live tier's stacks
    // ride the aura (`value` the summed raise to her swings, `value3` the
    // swap count).
    case COUNCIL_AURAS.weight: {
      const stacks = Math.max(1, a.stacks ?? 1);
      const total = a.value ?? COUNCIL_DIFFICULTY.normal.weightStep * stacks;
      return {
        key: `${KEY}.weight`,
        nums: {
          stacks,
          pct: pct(total),
          per: pct(total / stacks),
          seconds: T.weightSeconds,
          swap: a.value3 ?? COUNCIL_DIFFICULTY.normal.weightSwap,
        },
      };
    }
    default:
      return null;
  }
}
