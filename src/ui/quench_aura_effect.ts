// What the Smith's Heart's Guardian of the Quench auras DO, for their
// buff/debuff hover tooltip (docs/design/tooltip-writing.md). A pure
// descriptor like the rest of aura_effect.ts (which calls this before the
// generic kind line): it returns a hudChrome.auraEffect.quenchGuardian.* key
// plus the raw numbers, and the HUD formats the numbers and renders
// t(key, values). The cold bar and the huddle's warmth ride quiet
// `internal_cd` markers (no stat at all), and the freeze and the water are
// a stun and a root whose generic lines would not say what comes next, so
// each says its rule instead. Every number comes from the fight's tuning
// (src/sim/encounters/smith_heart/quench_ids.ts), the same constants the sim
// reads; the bar's value comes off the aura itself. Pinned by
// tests/smith_heart_quench_ui.test.ts.

import {
  QUENCH_AURAS,
  QUENCH_DIFFICULTY,
  QUENCH_TUNING as T,
} from '../sim/encounters/smith_heart/quench_ids';
import type { AuraEffectDescriptor, AuraEffectInput } from './aura_effect';
import { dodgeTierValues, heroicThroughMythic, tierRange, tierValue } from './heart_tier_damage';

const KEY = 'hudChrome.auraEffect.quenchGuardian';
const N = QUENCH_DIFFICULTY.normal;
const H = QUENCH_DIFFICULTY.heroic;
const M = QUENCH_DIFFICULTY.mythic;
/** Living Warmth as "1 cold per X% of health healed" (whole percent). */
const warmthPer = (rate: number): number => Math.round(1 / rate);

const pct = (frac: number): number => Math.round(Math.abs(frac) * 100);
/** Normal's damage factor (x2 since the parse-calibrated pass of 2026-11-16). */
const NM = QUENCH_DIFFICULTY.normal.damageMult;
/** Heroic's damage factor; Mythic shares it (pinned), so one range names both. */
const HM = QUENCH_DIFFICULTY.heroic.damageMult;
/** A Crossing Blade's Heroic and Mythic ranges, as the fight rolls them: each
 *  tier's dodge strike (quench_ids.ts `dodge`). */
const CROSS_TIERS = {
  ...dodgeTierValues('heroic', H.dodge, 'strike', T.crossMin, T.crossMax, H.damageMult),
  ...dodgeTierValues('mythic', M.dodge, 'strike', T.crossMin, T.crossMax, M.damageMult),
};
/** The shatter's factor per tier: damage times the tier's own shatter factor. */
const shatterMult = (tier: 'normal' | 'heroic' | 'mythic'): number =>
  QUENCH_DIFFICULTY[tier].damageMult * QUENCH_DIFFICULTY[tier].shatterMult;
/** Seconds to fill the bar alone, whole. */
const FILL_SECONDS = Math.round(T.coldMax / T.coldRise);

/** The fight's aura's descriptor, or null when `a` is not one of them. */
export function quenchAuraEffectDescriptor(a: AuraEffectInput): AuraEffectDescriptor | null {
  switch (a.id) {
    case QUENCH_AURAS.cold:
      return {
        key: `${KEY}.cold`,
        nums: {
          cold: Math.round(a.value ?? 0),
          max: T.coldMax,
          fill: FILL_SECONDS,
          radius: T.warmR,
          others: T.warmNeed,
          fall: T.coldFall,
          freeze: T.freezeSeconds,
          healPct: warmthPer(N.lifeWarmth),
          heroicHealPct: warmthPer(H.lifeWarmth),
        },
      };
    case QUENCH_AURAS.warmth:
      return {
        key: `${KEY}.warmth`,
        nums: { fall: T.coldFall, linger: T.strainLinger },
      };
    case QUENCH_AURAS.frozen:
      return {
        key: `${KEY}.frozen`,
        nums: {
          pct: pct(T.frozenPct),
          min: tierValue(T.shatterMin, shatterMult('normal')),
          max: tierValue(T.shatterMax, shatterMult('normal')),
          brittle: pct(T.brittlePct),
          seconds: T.brittleSeconds,
          radius: QUENCH_DIFFICULTY.normal.splashR,
          cold: QUENCH_DIFFICULTY.normal.splashCold,
          heroicRadius: QUENCH_DIFFICULTY.heroic.splashR,
          heroicCold: QUENCH_DIFFICULTY.heroic.splashCold,
          ...tierRange('heroic', T.shatterMin, T.shatterMax, shatterMult('heroic')),
          ...tierRange('mythic', T.shatterMin, T.shatterMax, shatterMult('mythic')),
        },
      };
    case QUENCH_AURAS.brittle:
      return {
        key: `${KEY}.brittle`,
        nums: { pct: pct(a.value ?? T.brittlePct), cap: T.brittleSplashCap },
      };
    case QUENCH_AURAS.splashed:
      return { key: `${KEY}.splashed`, nums: { cold: Math.round(a.value ?? 0) } };
    case QUENCH_AURAS.trapped:
      return {
        key: `${KEY}.trapped`,
        nums: {
          min: tierValue(T.trapMin, NM),
          max: tierValue(T.trapMax, NM),
          ...tierRange('heroic', T.trapMin, T.trapMax, HM),
          seconds: T.trapSeconds,
        },
      };
    // Her entrance's marker (frozen, or waking): out of reach until she
    // breaks out of the ice.
    case QUENCH_AURAS.intro:
      return { key: `${KEY}.intro`, nums: {} };
    case QUENCH_AURAS.awake:
      return {
        key: `${KEY}.awake`,
        nums: {
          lock: QUENCH_DIFFICULTY.normal.slashLock,
          min: tierValue(T.crossMin, NM),
          max: tierValue(T.crossMax, NM),
          cold: T.crossCold,
          ...heroicThroughMythic(CROSS_TIERS),
        },
      };
    case QUENCH_AURAS.marked:
      return {
        key: `${KEY}.marked`,
        nums: {
          order: a.value ?? 1,
          count: a.value2 ?? 1,
          lock: QUENCH_DIFFICULTY.normal.slashLock,
          min: tierValue(T.crossMin, NM),
          max: tierValue(T.crossMax, NM),
          cold: T.crossCold,
          ...heroicThroughMythic(CROSS_TIERS),
        },
      };
    case QUENCH_AURAS.rime:
      // On a raid frame the row carries no value, only the crust's left as a
      // percent of its carrier's health (party_frame_info.ts).
      if (a.poolPct !== undefined)
        return {
          key: `${KEY}.rimePool`,
          nums: { pct: Math.round(a.poolPct), seconds: T.rimeSeconds, radius: T.rimeBurstR },
        };
      // The crust's left rides `value`, its whole `value2`; the burst's cold
      // and the carrier's cold rate are the tier's, named per tier (Mythic
      // shares Heroic's, pinned in tests/smith_heart_quench_rime.test.ts).
      return {
        key: `${KEY}.rime`,
        nums: {
          left: Math.max(0, Math.round(a.value ?? 0)),
          whole: Math.max(0, Math.round(a.value2 ?? a.value ?? 0)),
          seconds: T.rimeSeconds,
          slow: pct(1 - T.rimeSlow),
          normalMult: N.rimeColdMult,
          heroicMult: H.rimeColdMult,
          radius: T.rimeBurstR,
          cold: N.splashCold,
          heroicCold: H.splashCold,
          normalAbsorb: N.rimeAbsorb,
          heroicAbsorb: H.rimeAbsorb,
          heroicTargets: H.rimeTargets,
          mythicTargets: M.rimeTargets,
        },
      };
    case QUENCH_AURAS.rimeSlow:
      return {
        key: `${KEY}.rimeSlow`,
        nums: {
          slow: pct(1 - T.rimeSlow),
          normalMult: N.rimeColdMult,
          heroicMult: H.rimeColdMult,
        },
      };
    // Rime-Tempered (quench_temper.ts): the live tier's numbers ride the
    // aura (`value` the Frost damage taken, `value2` the cold a stack,
    // `value3` the swap count); the tiers' limits come from the rows.
    case QUENCH_AURAS.tempered: {
      const stacks = Math.max(1, a.stacks ?? 1);
      const perStack = a.value2 ?? N.temperCold;
      return {
        key: `${KEY}.tempered`,
        nums: {
          stacks,
          floor: Math.min(T.coldMax, stacks * perStack),
          pct: pct(a.value ?? N.temperFrost * stacks),
          cold: perStack,
          per: pct((a.value ?? N.temperFrost * stacks) / stacks),
          seconds: T.temperSeconds,
          swap: a.value3 ?? N.temperSwap,
          heroicMax: H.temperMax,
          max: T.coldMax,
          normalMax: N.temperMax,
          normalFloor: N.temperMax * N.temperCold,
        },
      };
    }
    case QUENCH_AURAS.deepening:
      return {
        key: `${KEY}.deepening`,
        nums: {
          every: T.deepenEvery,
          step: pct(T.deepenStep),
          stacks: a.stacks ?? 0,
          total: pct(T.deepenStep * (a.stacks ?? 0)),
        },
      };
    default:
      return null;
  }
}
