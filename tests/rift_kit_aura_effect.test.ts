// The ranked-rift kit auras' hover rules (src/ui/rift_kit_aura_effect.ts): each card's
// numbers are the kit tuning the sim reads, and the routing goes through the shared
// auraEffectDescriptor so the buff/debuff tooltips actually show them.

import { describe, expect, it } from 'vitest';
import { RIFT_KIT_AURA, RIFT_KIT_TUNING } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { auraEffectDescriptor } from '../src/ui/aura_effect';
import { t, tOptional } from '../src/ui/i18n';
import { riftKitAuraEffectDescriptor } from '../src/ui/rift_kit_aura_effect';

const T = RIFT_KIT_TUNING;

describe('rift kit aura effects', () => {
  it('Abyssal Corruption names the Purify channel length and the rupture pulse', () => {
    const d = riftKitAuraEffectDescriptor({ id: RIFT_KIT_AURA.corruption, kind: 'dot', value: 0 });
    expect(d).toEqual({
      key: 'hudChrome.auraEffect.riftKit.corruption',
      nums: { channel: T.corruption.purifySec, pulse: T.corruption.rupture.pulseSec },
    });
  });

  it('the silk snare states the live slow and its length', () => {
    const d = riftKitAuraEffectDescriptor({
      id: RIFT_KIT_AURA.silkSnare,
      kind: 'slow',
      value: T.threads.slowMult,
    });
    expect(d).toEqual({
      key: 'hudChrome.auraEffect.riftKit.silkSnare',
      nums: { pct: Math.round((1 - T.threads.slowMult) * 100), seconds: T.threads.slowSec },
    });
  });

  it('the tether states the live slow and break distance', () => {
    const d = riftKitAuraEffectDescriptor({
      id: RIFT_KIT_AURA.tetherSlow,
      kind: 'slow',
      value: T.tether.slowMult,
    });
    expect(d?.nums).toEqual({ pct: 40, yards: T.tether.breakDistance });
  });

  it("Champion's Fury states the damage bonus", () => {
    const d = riftKitAuraEffectDescriptor({
      id: RIFT_KIT_AURA.champion,
      kind: 'damage_up' as never,
      value: 0,
    });
    expect(d?.nums).toEqual({ pct: Math.round((T.duel.championDamageMult - 1) * 100) });
  });

  it('Rift Fury reads the live stacks, then says when it stops growing', () => {
    const E = T.softEnrage;
    const three = riftKitAuraEffectDescriptor({
      id: RIFT_KIT_AURA.softEnrage,
      kind: 'internal_cd',
      value: 3,
      stacks: 3,
    });
    expect(three).toEqual({
      key: 'hudChrome.auraEffect.riftKit.riftFury',
      nums: { pct: 30, per: Math.round(E.dmgPerStack * 100), every: E.stackEverySec },
    });
    const max = riftKitAuraEffectDescriptor({
      id: RIFT_KIT_AURA.softEnrage,
      kind: 'internal_cd',
      value: E.maxStacks,
      stacks: E.maxStacks,
    });
    expect(max).toEqual({
      key: 'hudChrome.auraEffect.riftKit.riftFuryMax',
      nums: { pct: Math.round(E.maxStacks * E.dmgPerStack * 100) },
    });
  });

  it('is null for any other aura, and every key it returns has a catalog row', () => {
    expect(riftKitAuraEffectDescriptor({ id: 'renew', kind: 'hot', value: 5 })).toBeNull();
    for (const id of Object.values(RIFT_KIT_AURA)) {
      const d = riftKitAuraEffectDescriptor({ id, kind: 'slow', value: 1, stacks: 2 });
      if (d) expect(tOptional(d.key as never), d.key).toBeTruthy();
    }
  });

  it('routes through the shared descriptor the tooltips use', () => {
    const d = auraEffectDescriptor({ id: RIFT_KIT_AURA.corruption, kind: 'dot', value: 10 });
    expect(d?.key).toBe('hudChrome.auraEffect.riftKit.corruption');
    expect(t(d?.key as never, { channel: '1.5' })).toContain('1.5 sec');
  });
});
