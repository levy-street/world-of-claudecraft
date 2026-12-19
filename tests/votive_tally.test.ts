// What the HUD counts of a descent's Votives (src/ui/hud/delve/votive_tally.ts),
// and the sim's credit tags it reads (delves/votive_effects.ts).

import { describe, expect, it } from 'vitest';
import { votiveCreditForAbility, votiveDotCredit } from '../src/sim/delves/votive_effects';
import type { Aura, SimEvent } from '../src/sim/types';
import { VotiveTally } from '../src/ui/hud/delve/votive_tally';
import { setLanguage } from '../src/ui/i18n';

type DamageEvent = Extract<SimEvent, { type: 'damage' }>;

const ME = 7;

function hit(amount: number, extra: Partial<DamageEvent> = {}): DamageEvent {
  return {
    type: 'damage',
    sourceId: ME,
    targetId: 100,
    amount,
    crit: false,
    school: 'fire',
    ability: null,
    kind: 'hit',
    ...extra,
  };
}

describe('Votive damage credit (sim)', () => {
  it('credits a Votive proc to its card and nothing else', () => {
    expect(votiveCreditForAbility('votive_echo_flame')).toBe('vot_echo_flame');
    expect(votiveCreditForAbility('votive_conflagration')).toBe('vot_conflagration');
    expect(votiveCreditForAbility('votive_living_fury')).toBe('vot_living_pyre');
    expect(votiveCreditForAbility('votive_abyss_eater')).toBe('vot_abyss_eater');
    expect(votiveCreditForAbility('votive_everburning_pitch')).toBe('vot_everburning_pitch');
    expect(votiveCreditForAbility('votive_grace_ascendant')).toBe('vot_grace_ascendant');
    expect(votiveCreditForAbility('fireball')).toBeNull();
    expect(votiveCreditForAbility(null)).toBeNull();
  });

  it('credits Wildfire Wax spread ticks and the Votive burns', () => {
    const dot = { id: 'corruption', kind: 'dot' } as Aura;
    expect(votiveDotCredit(dot)).toBeNull();
    expect(votiveDotCredit({ ...dot, votiveSpread: true })).toBe('vot_wildfire_wax');
    expect(votiveDotCredit({ ...dot, id: 'votive_sparkcatch_7' })).toBe('vot_sparkcatch');
    expect(votiveDotCredit({ ...dot, id: 'votive_kindled_7' })).toBe('vot_kindled_pact');
    expect(votiveDotCredit({ ...dot, id: 'votive_depthfire_7' })).toBe('vot_depthfire');
  });
});

describe('VotiveTally', () => {
  setLanguage('en');

  it('counts nothing until the player holds a Votive', () => {
    const tally = new VotiveTally();
    tally.onDamage(hit(500, { votive: 'vot_echo_flame' }), ME);
    expect(tally.votiveDamage()).toBe(0);
    expect(tally.line()).toBeNull();
  });

  it('counts the player and pet, card hits and bonuses, and resets with no Votives', () => {
    const tally = new VotiveTally();
    tally.sync(1);
    tally.onDamage(hit(600), ME);
    tally.onDamage(hit(200, { votive: 'vot_echo_flame' }), ME);
    tally.onDamage(hit(200, { sourceId: 55, sourceOwnerId: ME, votiveBonus: 50 }), ME);
    // Someone else's hit and damage the player took are not theirs.
    tally.onDamage(hit(999, { sourceId: 3, votive: 'vot_echo_flame' }), ME);
    tally.onDamage(hit(999, { sourceId: 100, targetId: ME }), ME);
    expect(tally.total).toBe(1000);
    expect(tally.votiveDamage()).toBe(250);
    expect(tally.share()).toBeCloseTo(0.25);
    expect(tally.procs.get('vot_echo_flame')).toBe(1);
    expect(tally.line()).toContain('250');
    expect(tally.recap((id) => (id === 'vot_echo_flame' ? 'Fiz Echo' : id))).toHaveLength(2);
    tally.sync(0);
    expect(tally.total).toBe(0);
    expect(tally.votiveDamage()).toBe(0);
  });
});
