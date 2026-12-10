// What the ranked-rift boss kits' auras DO, for their buff/debuff hover tooltip.
// A pure descriptor like the rest of aura_effect.ts (which calls this before the
// generic kind line): it returns a hudChrome.auraEffect.riftKit.* key plus the raw
// numbers, and the HUD formats the numbers and renders t(key, values).
//
// Each card states the live rule from the kit tuning (RIFT_KIT_TUNING in
// src/sim/content/rift/rift_boss_kit_tuning.ts, the same constants the kits read):
// Abyssal Corruption kills when it runs out and the Extra Action washes it off;
// the Lightning Tether slows both ends and snaps past its distance; Zhyra's silk
// slows whoever touches a strand; Champion's Fury
// is the duel winner's damage against the boss; Humbled is a thrown duel's
// extra damage taken from Durgan and Durgan's Scorn his thrown-duel stacks;
// Rift Fury is the boss's growing
// soft enrage, read from the live stack count. Pinned by
// tests/rift_kit_aura_effect.test.ts.

import { RIFT_KIT_AURA, RIFT_KIT_TUNING } from '../sim/content/rift/rift_boss_kit_tuning';
import type { AuraEffectDescriptor, AuraEffectInput } from './aura_effect';

const KEY = 'hudChrome.auraEffect.riftKit';

const pct = (frac: number): number => Math.round(Math.abs(frac) * 100);

/** The rift kit aura's descriptor, or null when `a` is not one of them. */
export function riftKitAuraEffectDescriptor(a: AuraEffectInput): AuraEffectDescriptor | null {
  const T = RIFT_KIT_TUNING;
  switch (a.id) {
    case RIFT_KIT_AURA.corruption:
      return {
        key: `${KEY}.corruption`,
        nums: { channel: T.corruption.purifySec, pulse: T.corruption.rupture.pulseSec },
      };
    case RIFT_KIT_AURA.tetherSlow:
      return {
        key: `${KEY}.tether`,
        nums: { pct: pct(1 - T.tether.slowMult), yards: T.tether.breakDistance },
      };
    case RIFT_KIT_AURA.silkSnare:
      return {
        key: `${KEY}.silkSnare`,
        nums: { pct: pct(1 - T.threads.slowMult), seconds: T.threads.slowSec },
      };
    case RIFT_KIT_AURA.champion:
      return { key: `${KEY}.champion`, nums: { pct: pct(T.duel.championDamageMult - 1) } };
    case RIFT_KIT_AURA.humbled:
      return {
        key: `${KEY}.humbled`,
        nums: { pct: pct(T.duel.humbledDamageTakenMult - 1), seconds: T.duel.humbledDurationSec },
      };
    case RIFT_KIT_AURA.scorn: {
      const D = T.duel;
      const stacks = Math.min(D.scornMaxStacks, Math.max(1, Math.round(a.stacks ?? a.value ?? 1)));
      return {
        key: `${KEY}.scorn`,
        nums: {
          pct: pct(stacks * D.scornDmgPerStack),
          per: pct(D.scornDmgPerStack),
          max: pct(D.scornMaxStacks * D.scornDmgPerStack),
        },
      };
    }
    case RIFT_KIT_AURA.softEnrage: {
      const E = T.softEnrage;
      const stacks = Math.min(E.maxStacks, Math.max(1, Math.round(a.stacks ?? a.value ?? 1)));
      // At the cap it stops growing: say so rather than promise another step.
      if (stacks >= E.maxStacks)
        return { key: `${KEY}.riftFuryMax`, nums: { pct: pct(stacks * E.dmgPerStack) } };
      return {
        key: `${KEY}.riftFury`,
        nums: {
          pct: pct(stacks * E.dmgPerStack),
          per: pct(E.dmgPerStack),
          every: E.stackEverySec,
        },
      };
    }
    case RIFT_KIT_AURA.frozenHeart:
      return {
        key: `${KEY}.frozenHeart`,
        nums: { hold: T.heart.holdLimitSec, lock: T.heart.passLockSec, range: T.heart.passRange },
      };
    case RIFT_KIT_AURA.skeleton:
      return { key: `${KEY}.skeleton`, nums: { seconds: T.skeleton.durationSec } };
    case RIFT_KIT_AURA.skeletonDivide:
      return { key: `${KEY}.skeletonDivide`, nums: { seconds: T.divide.windowSec } };
    case RIFT_KIT_AURA.boneWall:
      return { key: `${KEY}.boneWall`, nums: {} };
    case RIFT_KIT_AURA.heat: {
      const H = T.heat;
      const heat = Math.max(0, Math.min(H.max, Math.round(a.stacks ?? a.value ?? 0)));
      return {
        key: `${KEY}.heat`,
        nums: {
          heat,
          max: H.max,
          pct: Math.round((heat / H.max) * H.damageBonus * 1000) / 10,
          burn: pct(H.burnShare),
        },
      };
    }
    default:
      return null;
  }
}
