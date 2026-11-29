// auras core (auras_view): the debuff allowlist classification, same-input ->
// same-output determinism, the ClientWorld-vs-Sim parity assertion (the
// online wire omits stacks when 1), and the reused-buffer allocation budget (the
// proxy). The DOM half (the keyed pool, the mutable-slot tooltip) is in
// tests/auras_painter.test.ts.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { auraEffectDescriptor } from '../src/ui/aura_effect';
import {
  type AuraInput,
  type AuraMode,
  type AurasDeps,
  type AurasEntityInput,
  auraCancelNeedsConfirm,
  CARRIED_FLAG_AURA_ID,
  compactAuraDuration,
  createAurasView,
  DEBUFF_AURA_KINDS,
  EXPIRING_BLINK_FRAC,
  EXPIRING_BLINK_SEC,
  isAuraDebuff,
  isAuraExpiring,
  isShortDurationBuff,
  SHORT_BUFF_PRIORITY_SEC,
} from '../src/ui/auras_view';
import { setLanguage } from '../src/ui/i18n';
import { localizeSimAuraName } from '../src/ui/sim_i18n';
import { assertAllocationStable } from './util/alloc_probe';

// The "local player" id the isOwn dep compares against (the real host compares
// aura.sourceId to IWorld.playerId).
const OWN_PLAYER_ID = 7;

// Deterministic deps: the icon id mirrors the host (ability id, else `aura_<kind>`),
// the name echoes the source name, the stack formatter is a plain String() (the real
// host wraps formatNumber). No randomness/time, so same input -> same output.
function deps(): AurasDeps {
  return {
    iconId: (a) => (a.id.startsWith('aura_') ? `aura_${a.kind}` : a.id),
    auraName: (a) => `name:${a.name}`,
    formatStacks: (n) => String(n),
    isOwn: (a) => a.sourceId === OWN_PLAYER_ID,
    durationUnits: () => ({ s: 's', m: 'm', h: 'h', d: 'd' }),
    auraEffectHtml: () => '',
  };
}

function aura(over: Partial<AuraInput> & { id: string }): AuraInput {
  return {
    name: over.id,
    kind: 'buff_ap',
    remaining: 10,
    value: 1,
    ...over,
  };
}

function entity(auras: AuraInput[]): AurasEntityInput {
  return { auras };
}

describe('isAuraDebuff: the allowlist classification (lifted into the core)', () => {
  it('classifies every allowlisted debuff kind as a debuff', () => {
    for (const kind of DEBUFF_AURA_KINDS) {
      expect(isAuraDebuff(aura({ id: 'x', kind }))).toBe(true);
    }
  });

  it('classifies a plain buff as not a debuff, but a NEGATIVE-value buff_* as a debuff', () => {
    expect(isAuraDebuff(aura({ id: 'x', kind: 'buff_ap', value: 50 }))).toBe(false);
    expect(isAuraDebuff(aura({ id: 'x', kind: 'buff_armor', value: 100 }))).toBe(false);
    // A buff_* kind whose value saps (a stat-draining curse) reads as a debuff.
    expect(isAuraDebuff(aura({ id: 'x', kind: 'buff_ap', value: -50 }))).toBe(true);
    expect(isAuraDebuff(aura({ id: 'x', kind: 'buff_int', value: -20 }))).toBe(true);
  });

  it('id-styled override: Stormsurge Ready reads as a debuff despite its shared internal_cd kind', () => {
    // Player feedback on PR #3668: Stormsurge's "cannot proc again until
    // Ancestral Strike is back on cooldown" marker should read as a debuff
    // (red border, debuff bar), not a buff.
    expect(
      isAuraDebuff(aura({ id: 'shaman_stormsurge_ready', kind: 'internal_cd', value: 1 })),
    ).toBe(true);
    // The override is per-id, not per-kind: every OTHER internal_cd marker
    // (Heating Up, Convergence Mark, Warspirit Cadence, ...) stays a buff.
    expect(isAuraDebuff(aura({ id: 'heating_up', kind: 'internal_cd', value: 1 }))).toBe(false);
    expect(
      isAuraDebuff(aura({ id: 'shaman_warspirit_cadence', kind: 'internal_cd', value: 0 })),
    ).toBe(false);
  });

  // The view re-exports the shared sim classification set. Pin its exact contents
  // so an accidental removal changes every consumer loudly.
  it('matches the exact shared set of harmful kinds', () => {
    expect([...DEBUFF_AURA_KINDS].sort()).toEqual(
      [
        'affliction_eye',
        'affliction_eye_secondary',
        'affliction_violence',
        'attackspeed',
        'blind',
        'bleed_vuln',
        'cauterize_fatigue',
        // Cosmetic and mechanically inert: listed only so the operator-applied
        // Cheater mark's countdown sorts into the debuff bar.
        'cheater_mark',
        'corrode',
        'cost_tax',
        'critvuln',
        'debuff_ap',
        'disarm',
        'duskfire_claim',
        'dot',
        'expose',
        'faerie_fire',
        'forced_move',
        'heal_absorb',
        'hex',
        'incapacitate',
        'lockout',
        'melting_acid',
        'mortal_wound',
        'necromancy_harvest_mark',
        'polymorph',
        'root',
        'ruinous_brand',
        'sated',
        'silence',
        'slow',
        'spellvuln',
        'stun',
        'sun_verdict',
        'sunder',
        'tongues',
        'vuln_source',
        'vulnerability',
      ].sort(),
    );
  });
});

describe('createAurasView: derivation per mode', () => {
  it('caches tooltip effect HTML until its descriptor inputs or locale version change', () => {
    let locale = 'en';
    let calls = 0;
    const view = createAurasView(
      'all',
      {
        ...deps(),
        auraEffectHtml: (input) => {
          calls++;
          return `${locale}:${input.value}`;
        },
      },
      { effectHtmlCacheVersion: () => locale },
    );
    const input = aura({ id: 'fortitude', value: 5, remaining: 30 });

    expect(view.tick(entity([input])).slots[0].effectHtml).toBe('en:5');
    expect(calls).toBe(1);

    input.remaining = 29;
    expect(view.tick(entity([input])).slots[0].effectHtml).toBe('en:5');
    expect(calls).toBe(1);

    input.value = 6;
    expect(view.tick(entity([input])).slots[0].effectHtml).toBe('en:6');
    expect(calls).toBe(2);

    locale = 'it';
    expect(view.tick(entity([input])).slots[0].effectHtml).toBe('it:6');
    expect(calls).toBe(3);
  });

  it('invalidates cached tooltip HTML for every effect descriptor input', () => {
    const changes: ReadonlyArray<readonly [string, (input: AuraInput) => void]> = [
      ['id', (input) => (input.id = 'renewed_fortitude')],
      ['kind', (input) => (input.kind = 'hot')],
      ['value', (input) => (input.value = 6)],
      ['value2', (input) => (input.value2 = 3)],
      ['value3', (input) => (input.value3 = 4)],
      ['tickInterval', (input) => (input.tickInterval = 1)],
      ['school', (input) => (input.school = 'frost')],
      ['stacks', (input) => (input.stacks = 3)],
    ];

    for (const [field, change] of changes) {
      let calls = 0;
      const view = createAurasView(
        'all',
        {
          ...deps(),
          auraEffectHtml: (input) => {
            calls++;
            return JSON.stringify(input);
          },
        },
        { effectHtmlCacheVersion: () => 'en' },
      );
      const input = aura({
        id: 'fortitude',
        kind: 'dot',
        value: 5,
        value2: 2,
        value3: 3,
        tickInterval: 2,
        school: 'fire',
        stacks: 2,
      });
      const before = view.tick(entity([input])).slots[0].effectHtml;

      change(input);
      const after = view.tick(entity([input])).slots[0].effectHtml;

      expect({ field, calls }).toEqual({ field, calls: 2 });
      expect(after).not.toBe(before);
    }
  });

  it('resolves tooltip effect HTML every tick when cache versioning is not enabled', () => {
    let calls = 0;
    const view = createAurasView('all', {
      ...deps(),
      auraEffectHtml: () => {
        calls++;
        return `call:${calls}`;
      },
    });
    const input = aura({ id: 'fortitude' });

    expect(view.tick(entity([input])).slots[0].effectHtml).toBe('call:1');
    expect(view.tick(entity([input])).slots[0].effectHtml).toBe('call:2');
    expect(calls).toBe(2);
  });

  it("mode 'all' keeps every aura; mode 'debuffs' keeps only debuffs", () => {
    const auras = [
      aura({ id: 'might', kind: 'buff_ap', value: 50 }),
      aura({ id: 'deep_wounds', kind: 'dot', value: 5 }),
      aura({ id: 'sunder', kind: 'sunder', value: 0, stacks: 3 }),
    ];
    const all = createAurasView('all', deps()).tick(entity(auras));
    expect(all.count).toBe(3);

    const debuffs = createAurasView('debuffs', deps()).tick(entity(auras));
    expect(debuffs.count).toBe(2);
    expect(debuffs.slots.slice(0, 2).map((s) => s.key)).toEqual(['deep_wounds', 'sunder']);
  });

  it('surfaces Divine Ascension as a charged buff', () => {
    const state = createAurasView('buffs', deps()).tick(
      entity([
        aura({
          id: 'divine_ascension',
          name: 'Divine Ascension',
          kind: 'internal_cd',
          remaining: 45,
          charges: 5,
          value: 0,
        }),
      ]),
    );

    expect(state.count).toBe(1);
    expect(state.slots[0]).toMatchObject({
      key: 'divine_ascension',
      isDebuff: false,
      stacksText: '5',
    });
  });

  it('renders bleed vulnerability as a non-cancelable debuff, never a helpful buff', () => {
    const bleedVulnerability = aura({
      id: 'hemorrhage_bleed_vuln',
      kind: 'bleed_vuln',
      value: 0.4,
    });

    const all = createAurasView('all', deps()).tick(entity([bleedVulnerability]));
    expect(all.slots[0]).toMatchObject({ isDebuff: true, cancelable: false });
    expect(createAurasView('buffs', deps()).tick(entity([bleedVulnerability])).count).toBe(0);
    expect(createAurasView('debuffs', deps()).tick(entity([bleedVulnerability])).count).toBe(1);
  });

  it('never presents protected helpful control as right-click cancelable', () => {
    const ordinaryStasis = aura({ id: 'ordinary_stasis', kind: 'stasis' });
    const protectedStasis = aura({
      id: 'scripted_stasis',
      kind: 'stasis',
      unbreakableControl: true,
    });

    expect(
      createAurasView('buffs', deps()).tick(entity([ordinaryStasis])).slots[0].cancelable,
    ).toBe(true);
    expect(
      createAurasView('buffs', deps()).tick(entity([protectedStasis])).slots[0].cancelable,
    ).toBe(false);
  });

  // The sibling of the case above, for the other arm of isPlayerRemovableAura. A
  // helpful (positive-value) aura is the only shape where the removability term
  // decides the affordance: a debuff is refused by the isDebuff term regardless. The
  // flag rides the wire as `und` (server/game.ts wireAura), so this is what keeps the
  // online buff bar from offering a cancel the server would refuse.
  it('never offers a right-click cancel on an undispellable helpful aura', () => {
    const ordinaryBoon = aura({ id: 'ordinary_boon', kind: 'buff_ap', value: 50 });
    const boundBoon = aura({
      id: 'bound_boon',
      kind: 'buff_ap',
      value: 50,
      undispellable: true,
    });

    expect(createAurasView('buffs', deps()).tick(entity([ordinaryBoon])).slots[0].cancelable).toBe(
      true,
    );
    expect(createAurasView('buffs', deps()).tick(entity([boundBoon])).slots[0].cancelable).toBe(
      false,
    );
  });

  it('emits one slot PER aura even when two share an id (no core-side dedup)', () => {
    // The sim dedups by id+sourceId, so one entity can carry two auras with the same id
    // from different sources. The core must NOT collapse them (that is the painter's job,
    // by per-frame occurrence): it emits a slot per aura so the painter can disambiguate.
    const state = createAurasView('all', deps()).tick(
      entity([
        aura({ id: 'corruption', name: 'A', kind: 'dot', remaining: 6 }),
        aura({ id: 'corruption', name: 'B', kind: 'dot', remaining: 12 }),
      ]),
    );
    expect(state.count).toBe(2);
    expect(state.slots.slice(0, 2).map((s) => s.key)).toEqual(['corruption', 'corruption']);
    expect(state.slots.slice(0, 2).map((s) => s.name)).toEqual(['name:A', 'name:B']);
  });

  it('derives icon key, debuff flag, duration text, stacks text, name, and remaining', () => {
    const state = createAurasView('all', deps()).tick(
      entity([
        aura({
          id: 'deep_wounds',
          name: 'Gaping Wounds',
          kind: 'dot',
          remaining: 4.2,
          value: 5,
          stacks: 5,
        }),
      ]),
    );
    const s = state.slots[0];
    expect(s.key).toBe('deep_wounds');
    expect(s.iconKey).toBe('deep_wounds');
    expect(s.isDebuff).toBe(true);
    expect(s.durationText).toBe('5s'); // ceil(4.2) = 5
    expect(s.stacksText).toBe('5');
    expect(s.name).toBe('name:Gaping Wounds');
    expect(s.remaining).toBe(4.2);
  });

  it('renders Elemental Convergence effect text through the real top-right buff view path', () => {
    const convergence = aura({
      id: 'elemental_convergence',
      name: 'Elemental Convergence',
      kind: 'buff_dmg_done',
      value: 0.15,
    });
    const viewDeps: AurasDeps = {
      ...deps(),
      auraEffectHtml: (input) => {
        const descriptor = auraEffectDescriptor(input);
        return descriptor ? `${descriptor.key}:${descriptor.nums?.pct ?? ''}` : '';
      },
    };

    const slot = createAurasView('buffs', viewDeps).tick(entity([convergence])).slots[0];
    expect(slot.effectHtml).toBe('hudChrome.auraEffect.dmgDone:15');
  });

  it('explains the first Elemental Convergence school marker in the top-right buff view', () => {
    const primed = aura({
      id: 'convergence_mark',
      name: 'Elemental Convergence',
      kind: 'internal_cd',
      value: 0,
    });
    const viewDeps: AurasDeps = {
      ...deps(),
      auraEffectHtml: (input) => auraEffectDescriptor(input)?.key ?? '',
    };

    const slot = createAurasView('buffs', viewDeps).tick(entity([primed])).slots[0];
    expect(slot.effectHtml).toBe('hudChrome.auraEffect.elementalConvergencePrimed');
  });

  it('derives the debuff school for the border tint (physical fallback; buffs carry none)', () => {
    const state = createAurasView('all', deps()).tick(
      entity([
        aura({ id: 'venom', kind: 'dot', school: 'nature' }),
        // No school on the aura (the wire omits 'physical') -> the physical fallback.
        aura({ id: 'deep_wounds', kind: 'dot' }),
        // A buff never tints: school stays '' even when the aura carries one.
        aura({ id: 'might', kind: 'buff_ap', value: 50, school: 'holy' }),
      ]),
    );
    expect(state.slots.slice(0, 3).map((s) => s.school)).toEqual(['nature', 'physical', '']);
  });

  it('appends the INJECTED duration units (so an in-game language switch lands next tick)', () => {
    // The units are a fired dep, not hardcoded letters: a localized host swaps them per language.
    const localized: AurasDeps = {
      ...deps(),
      durationUnits: () => ({ s: ' sec', m: ' min', h: ' hr', d: ' day' }),
    };
    const v = createAurasView('all', localized);
    expect(v.tick(entity([aura({ id: 'a', remaining: 4.2 })])).slots[0].durationText).toBe(
      '5 sec', // ceil(4.2)=5 + injected suffix
    );
    expect(v.tick(entity([aura({ id: 'a', remaining: 300 })])).slots[0].durationText).toBe('5 min');
  });

  it('renders the WoW-style compact duration per magnitude (20s / 5m / 1h / 2d)', () => {
    const v = createAurasView('all', deps());
    const text = (remaining: number) =>
      v.tick(entity([aura({ id: 'a', remaining })])).slots[0].durationText;
    expect(text(20)).toBe('20s');
    expect(text(4.2)).toBe('5s'); // seconds round UP: never a premature 0s
    expect(text(300)).toBe('5m');
    expect(text(1800)).toBe('30m'); // a long food/scroll buff finally reads its minutes
    expect(text(3600)).toBe('1h'); // Devotion Aura reads 1h, never 3600s
    expect(text(2 * 86400)).toBe('2d');
    expect(text(Number.POSITIVE_INFINITY)).toBe(''); // truly permanent: no label
  });

  it('shows a held tank-swap debuff as a stack count with no countdown, and a real timer off-aggro', () => {
    // The shape src/sim/encounters/tank_swap_stacks.ts keeps on the tank: permanent
    // while they hold the boss (nothing is running down, so no number may count),
    // a true 14 s countdown once the boss is on someone else.
    const v = createAurasView('debuffs', deps());
    const held = v.tick(
      entity([
        aura({
          id: 'nythraxis_dread_curse',
          kind: 'vuln_source',
          remaining: 14,
          duration: 14,
          permanent: true,
          stacks: 3,
          value: 1.05,
        }),
      ]),
    ).slots[0];
    expect(held.stacksText).toBe('3');
    expect(held.durationText).toBe('');
    expect(held.expiring).toBe(false);
    const off = v.tick(
      entity([
        aura({
          id: 'nythraxis_dread_curse',
          kind: 'vuln_source',
          remaining: 9,
          duration: 14,
          stacks: 3,
          value: 1.05,
        }),
      ]),
    ).slots[0];
    expect(off.stacksText).toBe('3');
    expect(off.durationText).toBe('9s');
    expect(off.toggle).toBe(false);
  });

  it('hides the countdown under a PERMANENT aura: a state, not a timer', () => {
    // The world boss's standing ward and the slumber he wears in bed are backed by a long
    // finite duration purely so nothing expires them; "1h" under the icon and "3600 seconds
    // remaining" in the tooltip are the same lie the toggle rule already refuses to tell.
    const v = createAurasView('all', deps());
    const slot = v.tick(
      entity([aura({ id: 'slumber', kind: 'buff_dr', remaining: 3600, permanent: true })]),
    ).slots[0];
    expect(slot.durationText).toBe('');
    expect(slot.toggle).toBe(true);
    expect(slot.expiring).toBe(false);
    // The same aura without the bit is an ordinary timed buff.
    expect(
      v.tick(entity([aura({ id: 'slumber', kind: 'buff_dr', remaining: 3600 })])).slots[0]
        .durationText,
    ).toBe('1h');
    // Scope, stated: the rule is about the BIT, not about buffs. A permanent DEBUFF is a
    // state too (nothing will ever expire it), so it shows no countdown either; a timed
    // debuff is untouched and keeps the timer the fairness contract protects.
    expect(
      v.tick(entity([aura({ id: 'brand', kind: 'dot', remaining: 3600, permanent: true })]))
        .slots[0].durationText,
    ).toBe('');
    expect(
      v.tick(entity([aura({ id: 'brand', kind: 'dot', remaining: 12 })])).slots[0].durationText,
    ).toBe('12s');
  });

  it('hides the countdown under toggle auras (stealth / forms / stance / Shadewolf)', () => {
    const v = createAurasView('all', deps());
    // The sim backs each toggle with a long finite duration (3600s), but a mode
    // shows no countdown (WoW parity): stealth by kind, Shadewolf by id (its
    // aura rides the generic buff_speed kind that Sprint also uses).
    expect(
      v.tick(entity([aura({ id: 'stealth', kind: 'stealth', remaining: 3600 })])).slots[0]
        .durationText,
    ).toBe('');
    expect(
      v.tick(entity([aura({ id: 'bear_form', kind: 'form_bear', remaining: 3600 })])).slots[0]
        .durationText,
    ).toBe('');
    expect(
      v.tick(entity([aura({ id: 'moonkin_form', kind: 'form_moonkin', remaining: 3600 })])).slots[0]
        .durationText,
    ).toBe('');
    expect(
      v.tick(entity([aura({ id: 'shadowform', kind: 'form_shadow', remaining: 3600 })])).slots[0]
        .durationText,
    ).toBe('');
    expect(
      v.tick(entity([aura({ id: 'ghost_wolf', kind: 'buff_speed', remaining: 3600 })])).slots[0]
        .durationText,
    ).toBe('');
    // Sprint shares buff_speed but is a real timed buff: its countdown stays.
    expect(
      v.tick(entity([aura({ id: 'sprint', kind: 'buff_speed', remaining: 15 })])).slots[0]
        .durationText,
    ).toBe('15s');
    // Greater Invisibility rides the stealth kind for its vanish but is a fixed
    // 20s timed buff, so it overrides the kind suppression and shows its countdown.
    expect(
      v.tick(entity([aura({ id: 'greater_invisibility', kind: 'stealth', remaining: 20 })]))
        .slots[0].durationText,
    ).toBe('20s');
  });

  it('hides fake one-day timers for persistent class engine states', () => {
    const v = createAurasView('all', deps());
    for (const id of [
      'hunter_overdraw_counter',
      'shaman_flow_state_progress',
      'shaman_flow_state_ready',
      'shaman_thunder_charges',
      'shaman_warspirit_cadence',
      'moontide',
      'sunwake',
      'old_blood',
      'verdance',
    ]) {
      expect(
        v.tick(entity([aura({ id, kind: 'internal_cd', remaining: 86_400 })])).slots[0]
          .durationText,
        id,
      ).toBe('');
    }
  });

  it('compactAuraDuration boundaries: seconds round UP, larger units to nearest', () => {
    const U = { s: 's', m: 'm', h: 'h', d: 'd' };
    expect(compactAuraDuration(59.9, U)).toBe('60s');
    expect(compactAuraDuration(60, U)).toBe('1m');
    expect(compactAuraDuration(90, U)).toBe('2m'); // nearest, so half rounds up
    expect(compactAuraDuration(3599, U)).toBe('1h'); // 60m promotes, never prints
    expect(compactAuraDuration(5400, U)).toBe('2h');
    expect(compactAuraDuration(86399, U)).toBe('1d'); // 24h promotes the same way
    expect(compactAuraDuration(86400, U)).toBe('1d');
  });

  it('shows a stacks label only when stacks > 1', () => {
    const v = createAurasView('all', deps());
    expect(v.tick(entity([aura({ id: 'a', stacks: undefined })])).slots[0].stacksText).toBe('');
    expect(v.tick(entity([aura({ id: 'a', stacks: 1 })])).slots[0].stacksText).toBe('');
    expect(v.tick(entity([aura({ id: 'a', stacks: 4 })])).slots[0].stacksText).toBe('4');
  });

  it('always badges Druid engine stages, including zero and one', () => {
    const v = createAurasView('all', deps());
    expect(v.tick(entity([aura({ id: 'moontide', stacks: 0 })])).slots[0].stacksText).toBe('0');
    expect(v.tick(entity([aura({ id: 'old_blood', stacks: 1 })])).slots[0].stacksText).toBe('1');
  });

  it('badges remaining charges (shown even at 1) and prefers charges over stacks', () => {
    // A charge-limited aura (Lightning Shield) badges its charge count, unlike stacks it
    // shows at 1, and when both are present charges wins (it is the meaningful count).
    const v = createAurasView('all', deps());
    expect(v.tick(entity([aura({ id: 'lightning_shield', charges: 3 })])).slots[0].stacksText).toBe(
      '3',
    );
    expect(v.tick(entity([aura({ id: 'lightning_shield', charges: 1 })])).slots[0].stacksText).toBe(
      '1',
    );
    expect(
      v.tick(entity([aura({ id: 'lightning_shield', charges: 2, stacks: 5 })])).slots[0].stacksText,
    ).toBe('2');
  });

  it('is deterministic: identical inputs produce deep-equal slot state', () => {
    const build = () => {
      const state = createAurasView('all', deps()).tick(
        entity([
          aura({ id: 'might', value: 50 }),
          aura({ id: 'deep_wounds', kind: 'dot', value: 5 }),
        ]),
      );
      // Snapshot the PRIMITIVE fields (the slots are reused objects, so deep-compare
      // values, never the slot references).
      return state.slots.slice(0, state.count).map((s) => ({ ...s }));
    };
    expect(build()).toEqual(build());
  });
});

describe('isAuraExpiring + the expiring slot flag (the QoL blink threshold)', () => {
  it('blinks inside min(10s, 30% of duration) and never on missing/zero duration', () => {
    // Short 12s DoT: threshold is 3.6s (30%), not the flat 10s.
    expect(isAuraExpiring(3.5, 12)).toBe(true);
    expect(isAuraExpiring(3.7, 12)).toBe(false);
    // Long buff: threshold caps at the flat 10s.
    expect(isAuraExpiring(9, 1800)).toBe(true);
    expect(isAuraExpiring(11, 1800)).toBe(false);
    // Exactly at the boundary blinks (<=).
    expect(isAuraExpiring(EXPIRING_BLINK_SEC, 1800)).toBe(true);
    expect(isAuraExpiring(12 * EXPIRING_BLINK_FRAC, 12)).toBe(true);
    // A missing/zero duration (an old server) or an already-expired aura never blinks.
    expect(isAuraExpiring(2, undefined)).toBe(false);
    expect(isAuraExpiring(2, 0)).toBe(false);
    expect(isAuraExpiring(0, 12)).toBe(false);
  });

  it('sets slot.expiring for a dying DoT and clears it on refresh, never on toggles', () => {
    const view = createAurasView('all', deps());
    const dying = view.tick(
      entity([
        aura({ id: 'rend', kind: 'dot', remaining: 2, duration: 12 }),
        aura({ id: 'might', kind: 'buff_ap', remaining: 300, duration: 600 }),
        // A toggle shows no countdown, so it must never blink even at 1s left.
        aura({ id: 'bear', kind: 'form_bear', remaining: 1, duration: 3600 }),
      ]),
    );
    expect(dying.slots.slice(0, 3).map((s) => [s.key, s.expiring])).toEqual([
      ['rend', true],
      ['might', false],
      ['bear', false],
    ]);
    // The same pooled slot clears the flag when the aura is refreshed.
    const refreshed = view.tick(
      entity([aura({ id: 'rend', kind: 'dot', remaining: 12, duration: 12 })]),
    );
    expect(refreshed.slots[0].expiring).toBe(false);
  });
});

describe('isShortDurationBuff + slot.shortDuration (the low-tier buff-cap priority rule)', () => {
  it('is short at or under SHORT_BUFF_PRIORITY_SEC, and never on missing/zero/permanent duration', () => {
    expect(isShortDurationBuff(6)).toBe(true); // Raised Guard's active-mitigation window
    expect(isShortDurationBuff(SHORT_BUFF_PRIORITY_SEC)).toBe(true); // boundary: inclusive
    expect(isShortDurationBuff(SHORT_BUFF_PRIORITY_SEC + 1)).toBe(false);
    expect(isShortDurationBuff(1800)).toBe(false); // a raid buff
    expect(isShortDurationBuff(undefined)).toBe(false); // an old server's mirror
    expect(isShortDurationBuff(0)).toBe(false);
  });

  it('sets slot.shortDuration from the aura duration, for every mode', () => {
    const view = createAurasView('all', deps());
    const state = view.tick(
      entity([
        aura({ id: 'raised_guard_dr', kind: 'buff_dr_phys', remaining: 6, duration: 6 }),
        aura({ id: 'might', kind: 'buff_ap', remaining: 1800, duration: 1800 }),
        aura({ id: 'foreign_dot', kind: 'dot', remaining: 6, duration: 6 }),
      ]),
    );
    expect(state.slots.map((s) => s.shortDuration)).toEqual([true, false, true]);
  });
});

describe("ownFirst (the target strip): the local player's auras lead and mark own", () => {
  it('sorts own auras first (group-stable) and flags them; others stay unflagged', () => {
    const view = createAurasView('all', deps(), { ownFirst: true });
    const state = view.tick(
      entity([
        aura({ id: 'mob_frenzy', kind: 'buff_haste', sourceId: 99 }),
        aura({ id: 'my_dot', kind: 'dot', sourceId: OWN_PLAYER_ID }),
        aura({ id: 'other_dot', kind: 'dot', sourceId: 42 }),
        aura({ id: 'my_hot', kind: 'hot', sourceId: OWN_PLAYER_ID }),
      ]),
    );
    expect(state.count).toBe(4);
    const keys = state.slots.slice(0, 4).map((s) => s.key);
    // own auras lead in their application order, then the rest in theirs
    expect(keys).toEqual(['my_dot', 'my_hot', 'mob_frenzy', 'other_dot']);
    expect(state.slots.slice(0, 4).map((s) => s.own)).toEqual([true, true, false, false]);
  });

  it('a missing or zero sourceId (an old server mirror) is never own', () => {
    const view = createAurasView('all', deps(), { ownFirst: true });
    const state = view.tick(
      entity([
        aura({ id: 'no_src', kind: 'dot' }),
        aura({ id: 'zero_src', kind: 'dot', sourceId: 0 }),
      ]),
    );
    expect(state.slots.slice(0, state.count).every((s) => !s.own)).toBe(true);
  });

  it("a non-ownFirst view never flags own even for the player's own auras", () => {
    const view = createAurasView('all', deps());
    const state = view.tick(entity([aura({ id: 'my_dot', kind: 'dot', sourceId: OWN_PLAYER_ID })]));
    expect(state.slots[0].own).toBe(false);
  });
});

describe('Sim-shaped and ClientWorld-mirror-shaped auras derive identically', () => {
  it('a Sim aura {stacks:1} and a ClientWorld-mirror aura {stacks:undefined} yield the same slot', () => {
    // The wire omits stacks when 1 (server_i18n: WireAura.stacks sent only > 1), so the
    // online mirror presents stacks:undefined where the Sim presents stacks:1. Both must
    // render no stacks badge and otherwise identical state.
    const simShaped = aura({
      id: 'deep_wounds',
      name: 'Gaping Wounds',
      kind: 'dot',
      remaining: 6,
      value: 5,
      stacks: 1,
    });
    const clientShaped = aura({
      id: 'deep_wounds',
      name: 'Gaping Wounds',
      kind: 'dot',
      remaining: 6,
      value: 5,
    });
    const fromSim = createAurasView('all', deps()).tick(entity([simShaped])).slots[0];
    const fromClient = createAurasView('all', deps()).tick(entity([clientShaped])).slots[0];
    expect({ ...fromClient }).toEqual({ ...fromSim });
    expect(fromSim.stacksText).toBe('');
  });

  it('value-based debuff classification now AGREES across the wire (the negative value is sent)', () => {
    // A negative-value buff_* aura (a mob stat-sap, e.g. enfeeble on buff_int or Withering
    // Wail on buff_ap) reads as a debuff via the value < 0 branch. The wire now carries the
    // value SPARSELY (server/game.ts sends it only when negative; src/net/online.ts decodes
    // `a.value ?? 0`), so the ClientWorld mirror presents the SAME negative value the Sim
    // does and both worlds classify the sap as a debuff. (The end-to-end encode/decode round
    // trip is proven in tests/snapshots.test.ts; here we pin the pure classification over
    // the two shapes the wire now produces.)
    const simSap = aura({
      id: 'enfeeble',
      name: 'Enfeeble',
      kind: 'buff_int',
      remaining: 8,
      value: -30,
    });
    const clientSap = aura({
      id: 'enfeeble',
      name: 'Enfeeble',
      kind: 'buff_int',
      remaining: 8,
      value: -30,
    });
    expect(isAuraDebuff(simSap)).toBe(true); // offline: debuff border
    expect(isAuraDebuff(clientSap)).toBe(true); // online: the wire now sends the value
    // A POSITIVE buff value is omitted by the sparse wire and decodes to 0, so a real buff
    // stays a buff in both worlds.
    expect(isAuraDebuff(aura({ id: 'might', kind: 'buff_ap', value: 50 }))).toBe(false);
    expect(isAuraDebuff(aura({ id: 'might', kind: 'buff_ap', value: 0 }))).toBe(false);
    // Allowlisted kinds do NOT depend on value, so they stay a debuff under BOTH shapes
    // (the parity-safe path the rest of the strip relies on).
    expect(isAuraDebuff(aura({ id: 'rip', kind: 'dot', value: 0 }))).toBe(true);
    expect(isAuraDebuff(aura({ id: 'sap', kind: 'debuff_ap', value: 0 }))).toBe(true);
  });

  it('marks a wire-faithful mirror sap isDebuff via the real view, so the low cap keeps it', () => {
    // The painter's debuff-priority low cap keys on slot.isDebuff (auras_painter.ts: a
    // debuff is never culled). Now that the wire carries the negative value, a mirror sap
    // flows through the REAL view as isDebuff:true, exactly as the Sim aura does, so the low
    // preset can no longer hide it. (The cap half -- a debuff past the buff budget still
    // renders on low -- is pinned in tests/auras_painter.test.ts.)
    const mirrorSap = aura({ id: 'enfeeble', kind: 'buff_int', value: -30 });
    const slot = createAurasView('all', deps()).tick(entity([mirrorSap])).slots[0];
    expect(slot.isDebuff).toBe(true);
  });
});

describe('allocation budget (the reused-reference proxy)', () => {
  const drive = (mode: AuraMode) => {
    const view = createAurasView(mode, deps());
    // Vary the aura data each call (remaining ticks down, stacks change) so the probe
    // proves the reused slots are mutated in place, not reallocated.
    let frame = 0;
    return () => {
      frame += 1;
      return view.tick(
        entity([
          aura({ id: 'might', value: 50, remaining: 30 - frame * 0.1 }),
          aura({
            id: 'deep_wounds',
            kind: 'dot',
            value: 5,
            remaining: 12 - frame * 0.05,
            stacks: frame,
          }),
        ]),
      );
    };
  };

  it("the 'all' view reuses its container AND its slot array across frames", () => {
    const tick = drive('all');
    expect(() => assertAllocationStable(tick)).not.toThrow();
    expect(() => assertAllocationStable(() => tick().slots)).not.toThrow();
  });

  it("the 'debuffs' view reuses its container AND its slot array across frames", () => {
    const tick = drive('debuffs');
    expect(() => assertAllocationStable(tick)).not.toThrow();
    expect(() => assertAllocationStable(() => tick().slots)).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Thornhollow Fields' carried-flag buff. Its icon is not upkeep decoration: it is
// the ONLY affordance for the voluntary flag drop, so three properties are
// load-bearing and each is asserted under BOTH a Sim-shaped aura and the leaner
// ClientWorld mirror (the wire omits stacks/duration/sourceId), because the two
// hosts must derive the same slot.
// ---------------------------------------------------------------------------
describe('auras_view: permanent Benison preparation', () => {
  it.each([0, Number.POSITIVE_INFINITY])(
    'omits badge and tooltip countdowns with remaining %s',
    (remaining) => {
      const view = createAurasView('buffs', deps());
      const slot = view.tick(
        entity([
          aura({
            id: 'priest_benison_prayers',
            kind: 'benison_prayers',
            name: 'Choirmend',
            remaining,
            duration: 0,
            value: 0.3,
            stacks: 3,
          }),
        ]),
      ).slots[0];
      expect(slot.durationText).toBe('');
      // The painter forwards toggle to renderTooltip to suppress the seconds line.
      expect(slot.toggle).toBe(true);
      expect(slot.expiring).toBe(false);
      expect(slot.stacksText).toBe('3');
      const whisper = view.tick(
        entity([
          aura({
            id: 'priest_benison_whisper',
            kind: 'next_cast_instant',
            remaining: 60,
            duration: 60,
            value: 1,
          }),
        ]),
      ).slots[0];
      expect(whisper.durationText).toBe('1m');
      expect(whisper.toggle).toBe(false);
    },
  );
});

describe('auras_view: the carried-flag buff', () => {
  // Sim-shaped: every optional field present, exactly as src/sim applies it.
  const simShaped = (): AuraInput => ({
    id: CARRIED_FLAG_AURA_ID,
    name: 'Carrying the Flag',
    kind: 'flag_carried',
    value: 0,
    remaining: 720,
    duration: 720,
    sourceId: OWN_PLAYER_ID,
    stacks: 1,
    school: 'physical',
  });
  // ClientWorld-mirror-shaped: the sparse wire omits stacks (1), duration, sourceId
  // and the physical school entirely (server/game.ts WireAura).
  const mirrorShaped = (): AuraInput => ({
    id: CARRIED_FLAG_AURA_ID,
    name: 'Carrying the Flag',
    kind: 'flag_carried',
    value: 0,
    remaining: 720,
  });
  const shapes: Array<[string, () => AuraInput]> = [
    ['Sim-shaped', simShaped],
    ['ClientWorld-mirror-shaped', mirrorShaped],
  ];

  for (const [label, build] of shapes) {
    it(`shows NO countdown (${label}): it is a mode, not a 12-minute timer`, () => {
      const slot = createAurasView('buffs', deps()).tick(entity([build()])).slots[0];
      expect(slot.key).toBe(CARRIED_FLAG_AURA_ID);
      // The sim backs it with a longer-than-any-match duration purely so nothing can
      // expire it; rendering "12m" would read as "the flag leaves me in 12 minutes".
      expect(slot.durationText).toBe('');
      expect(slot.toggle).toBe(true);
      expect(slot.expiring).toBe(false);
      // Contrast, so the assertion is not just "this view never labels anything".
      const timed = createAurasView('buffs', deps()).tick(
        entity([aura({ id: 'bg_sprint_rune', kind: 'buff_speed', remaining: 15 })]),
      ).slots[0];
      expect(timed.durationText).toBe('15s');
      expect(timed.toggle).toBe(false);
    });

    it(`is CANCELABLE in buffs mode (${label}): the drop affordance exists`, () => {
      const slot = createAurasView('buffs', deps()).tick(entity([build()])).slots[0];
      // Same predicate the sim's cancel path answers to, so the offered cancel is
      // never one the server refuses.
      expect(slot.cancelable).toBe(true);
      expect(slot.isDebuff).toBe(false);
    });

    it(`is never shed by the low-tier buff cap (${label})`, () => {
      const slot = createAurasView('buffs', deps()).tick(entity([build()])).slots[0];
      // The painter keys its fairness exemption on this flag; an ordinary buff
      // carries it false, so the cap still sheds cosmetic upkeep.
      expect(slot.alwaysRender).toBe(true);
      const plain = createAurasView('buffs', deps()).tick(
        entity([aura({ id: 'battle_shout', kind: 'buff_ap' })]),
      ).slots[0];
      expect(plain.alwaysRender).toBe(false);
    });
  }

  it('derives an IDENTICAL slot from both host shapes (the parity assertion)', () => {
    const sim = createAurasView('buffs', deps()).tick(entity([simShaped()])).slots[0];
    const pick = (s: typeof sim) => ({
      key: s.key,
      durationText: s.durationText,
      stacksText: s.stacksText,
      toggle: s.toggle,
      alwaysRender: s.alwaysRender,
      cancelable: s.cancelable,
      isDebuff: s.isDebuff,
    });
    const simPick = pick(sim);
    const mirror = createAurasView('buffs', deps()).tick(entity([mirrorShaped()])).slots[0];
    expect(pick(mirror)).toEqual(simPick);
  });

  it('cancelling it needs a touch confirm; an ordinary buff does not', () => {
    // The gate the HUD reads: on touch the cancel gesture is a long press, which is
    // also the tooltip-peek gesture, so this one cancel must not fire by accident.
    expect(auraCancelNeedsConfirm(CARRIED_FLAG_AURA_ID)).toBe(true);
    expect(auraCancelNeedsConfirm('battle_shout')).toBe(false);
    expect(auraCancelNeedsConfirm('ghost_wolf')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The well-fed food buff. Every buff food mints the ONE unified 'well_fed'
// aura id (Masterwrought 11c: last eaten wins across the whole family; an
// elixir coexists because the ids can never collide). On the buff bar it is
// an ordinary timed buff: its display name rides the AURA_NAME_KEY matcher
// exactly like the elixir auras, and it is NOT a toggle, so
// compactAuraDuration applies and the remaining time shows.
// ---------------------------------------------------------------------------
describe('auras_view: the well-fed food buff', () => {
  const wellFed = (): AuraInput => ({
    id: 'well_fed',
    name: 'Well Fed',
    kind: 'buff_sta',
    value: 2,
    remaining: 600,
    duration: 600,
  });

  it('resolves its display name through the AURA_NAME_KEY row, like the elixirs', () => {
    // Non-null proves the matcher ROW exists (a missing row returns null and
    // the buff bar would fall back to the raw sim string in every locale);
    // the en identity round-trip proves the row's EN value matches the aura
    // string the dishes actually mint.
    setLanguage('en');
    expect(localizeSimAuraName('Well Fed')).not.toBeNull();
    expect(localizeSimAuraName('Well Fed')).toBe('Well Fed');
  });

  it('shows its remaining time: a real timed buff, never a toggle', () => {
    const slot = createAurasView('buffs', deps()).tick(entity([wellFed()])).slots[0];
    expect(slot.key).toBe('well_fed');
    expect(slot.toggle).toBe(false);
    expect(slot.durationText).toBe('10m'); // compactAuraDuration: 600s reads 10m
    expect(slot.isDebuff).toBe(false);
    expect(slot.expiring).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The HUD half of the touch confirm. The buff-bar cancel listener lives inside the
// Hud class (no seam a Node test can drive), so the DECISION is pinned above as a
// pure predicate and the WIRING is pinned here against the real source, which is
// what stops the two drifting into a long-press that drops the flag with no prompt.
// ---------------------------------------------------------------------------
describe('hud.ts: the buff-bar cancel routes a flag drop through the touch confirm', () => {
  const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
  const start = hud.indexOf('attachCancel: (el, cancelableAuraId) => {');
  const handler = hud.slice(start, hud.indexOf('private readonly buffBarPainter', start));

  it('gates on BOTH the predicate and the touch host, then confirms before cancelling', () => {
    expect(start).toBeGreaterThan(-1);
    expect(handler).toContain('auraCancelNeedsConfirm(auraId)');
    // body.mobile-touch is the canonical touch-interface signal main.ts toggles.
    expect(handler).toContain("document.body.classList.contains('mobile-touch')");
    // The shared focus-trapped confirm family, not a bespoke prompt.
    expect(handler).toContain('this.confirmDialog(');
    expect(handler).toContain("t('hudChrome.bg.dropFlagConfirmTitle')");
    expect(handler).toContain("t('hudChrome.bg.dropFlagConfirmBody')");
    expect(handler).toContain("t('hudChrome.bg.dropFlagConfirmAccept')");
    // The cancel only fires from the OK callback on that arm...
    expect(handler).toContain('() => this.sim.cancelAura(auraId)');
    // ...and the arm returns, so it can never also fall through to the instant call.
    expect(handler).toMatch(/\);\s*return;\s*}\s*this\.sim\.cancelAura\(auraId\);/);
  });

  it('a desktop right-click stays instant (no confirm on the non-touch path)', () => {
    // The unconditional cancel is the LAST statement, outside the gated block: an
    // ordinary buff, and the flag on desktop, cancel with no prompt.
    const gate = handler.indexOf('auraCancelNeedsConfirm');
    const instant = handler.lastIndexOf('this.sim.cancelAura(auraId);');
    expect(instant).toBeGreaterThan(gate);
  });
});

// ---------------------------------------------------------------------------
// Urgency ordering on the player's own strips (opts.orderByUrgency). The band
// resolver itself is unit-tested in tests/aura_strip_order_core.test.ts; what matters
// here is that the view turns bands into SLOT ORDER, leaves every other view's
// order exactly as it was, and does not break the reused-pool allocation contract.
// ---------------------------------------------------------------------------
describe('auras view: urgency ordering', () => {
  // Deliberately built in the WRONG reading order: long raid buffs applied first
  // (as they are in a real pull), the cooldowns you actually time applied last.
  const raidBuffed = (): AuraInput[] => [
    aura({ id: 'bl_might', remaining: 1800, duration: 1800 }),
    aura({ id: 'arcane_int', kind: 'buff_int', remaining: 1800, duration: 1800 }),
    aura({ id: 'well_fed', kind: 'buff_sta', remaining: 900, duration: 900 }),
    aura({ id: 'battle_shout', remaining: 120, duration: 120 }),
    aura({ id: 'sprint', kind: 'buff_speed', remaining: 9, duration: 15 }),
    aura({ id: 'heroism', kind: 'buff_haste', remaining: 34, duration: 40 }),
  ];
  const keys = (s: { slots: { key: string }[]; count: number }) =>
    s.slots.slice(0, s.count).map((x) => x.key);

  it('puts the soonest-to-expire band nearest the anchor and upkeep at the far end', () => {
    const view = createAurasView('buffs', deps(), { orderByUrgency: true });
    expect(keys(view.tick(entity(raidBuffed())))).toEqual([
      // band 0 (under a minute), then 1 (under five), then 2 (under thirty), then upkeep
      'sprint',
      'heroism',
      'battle_shout',
      'well_fed',
      'bl_might',
      'arcane_int',
    ]);
  });

  it('orders BOTH player-strip modes by default, with no option passed', () => {
    // The default is what hud.ts actually constructs, so a regression that only shows up
    // without the explicit flag would otherwise ship unseen.
    expect(keys(createAurasView('buffs', deps()).tick(entity(raidBuffed())))).toEqual([
      'sprint',
      'heroism',
      'battle_shout',
      'well_fed',
      'bl_might',
      'arcane_int',
    ]);
    const debuffs = [
      aura({ id: 'curse_weak', kind: 'debuff_ap', remaining: 110, duration: 120 }),
      aura({ id: 'frostbite', kind: 'slow', remaining: 5, duration: 8 }),
    ];
    expect(keys(createAurasView('debuffs', deps()).tick(entity(debuffs)))).toEqual([
      'frostbite',
      'curse_weak',
    ]);
  });

  it("leaves the SHARED 'all' mode in sim application order by default", () => {
    // 'all' drives the target strip and the party mini-strips (party_frame_row.ts), which
    // must not silently pick up the player-strip ordering.
    expect(keys(createAurasView('all', deps()).tick(entity(raidBuffed())))).toEqual([
      'bl_might',
      'arcane_int',
      'well_fed',
      'battle_shout',
      'sprint',
      'heroism',
    ]);
  });

  it('lets an explicit opt-out fall back to sim application order', () => {
    const view = createAurasView('buffs', deps(), { orderByUrgency: false });
    expect(keys(view.tick(entity(raidBuffed())))).toEqual([
      'bl_might',
      'arcane_int',
      'well_fed',
      'battle_shout',
      'sprint',
      'heroism',
    ]);
  });

  it('keeps sim application order INSIDE a band, so equal-urgency icons never swap', () => {
    const view = createAurasView('buffs', deps(), { orderByUrgency: true });
    const same = [
      aura({ id: 'first', remaining: 20, duration: 30 }),
      aura({ id: 'second', remaining: 10, duration: 30 }),
      aura({ id: 'third', remaining: 30, duration: 30 }),
    ];
    // All three are band 0. A comparator-based sort would order them 10/20/30; the
    // banding pass must not, because that is the per-tick reshuffle it exists to avoid.
    expect(keys(view.tick(entity(same)))).toEqual(['first', 'second', 'third']);
  });

  it('sends a toggle to the far end even though the sim backs it with a long duration', () => {
    const view = createAurasView('buffs', deps(), { orderByUrgency: true });
    const withStance = [
      aura({ id: 'battle_stance', kind: 'battle_stance', remaining: 3600, duration: 3600 }),
      aura({ id: 'bl_might', remaining: 1800, duration: 1800 }),
      aura({ id: 'sprint', kind: 'buff_speed', remaining: 9, duration: 15 }),
    ];
    // Not merely "after sprint": the stance must land behind the 30 minute buff too,
    // which banding by its raw 3600s remaining would also produce by accident.
    expect(keys(view.tick(entity(withStance)))).toEqual(['sprint', 'bl_might', 'battle_stance']);
  });

  it('orders the debuff strip on the same rule', () => {
    const view = createAurasView('debuffs', deps(), { orderByUrgency: true });
    const debuffs = [
      aura({ id: 'curse_weak', kind: 'debuff_ap', remaining: 110, duration: 120 }),
      aura({ id: 'frostbite', kind: 'slow', remaining: 5, duration: 8 }),
    ];
    expect(keys(view.tick(entity(debuffs)))).toEqual(['frostbite', 'curse_weak']);
  });

  it('lets ownFirst win when both are asked for, so the target strip is untouched', () => {
    const view = createAurasView('all', deps(), { ownFirst: true, orderByUrgency: true });
    const mixed = [
      // Someone else's, and the most urgent thing on the target.
      aura({ id: 'other_dot', kind: 'dot', remaining: 3, duration: 12, sourceId: 99 }),
      // Yours, and the least urgent.
      aura({ id: 'my_dot', kind: 'dot', remaining: 900, duration: 900, sourceId: OWN_PLAYER_ID }),
    ];
    // Urgency alone would lead with other_dot; ownFirst must still lead with yours.
    expect(keys(view.tick(entity(mixed)))).toEqual(['my_dot', 'other_dot']);
  });

  it('an aura crossing a band boundary moves, and nothing else does', () => {
    const view = createAurasView('buffs', deps(), { orderByUrgency: true });
    const at = (heroism: number) =>
      keys(
        view.tick(
          entity([
            aura({ id: 'bl_might', remaining: 1800, duration: 1800 }),
            aura({ id: 'battle_shout', remaining: 120, duration: 120 }),
            aura({ id: 'heroism', kind: 'buff_haste', remaining: heroism, duration: 300 }),
          ]),
        ),
      );
    // Heroism at 90s shares the under-five-minutes band with the shout, and lost the
    // tie to it on application order.
    expect(at(90)).toEqual(['battle_shout', 'heroism', 'bl_might']);
    // Ticking under a minute promotes it a band, and only it moves.
    expect(at(59)).toEqual(['heroism', 'battle_shout', 'bl_might']);
  });

  it('keeps the reused-pool allocation contract under the extra passes', () => {
    const view = createAurasView('buffs', deps(), { orderByUrgency: true });
    let frame = 0;
    const tick = () => {
      frame += 1;
      // Ticks a buff ACROSS a band boundary during the probe, so the ordering passes
      // are genuinely re-running rather than settling into one stable answer.
      return view.tick(
        entity([
          aura({ id: 'bl_might', remaining: 1800 - frame, duration: 1800 }),
          aura({ id: 'heroism', kind: 'buff_haste', remaining: 62 - frame, duration: 300 }),
        ]),
      );
    };
    expect(() => assertAllocationStable(tick)).not.toThrow();
    expect(() => assertAllocationStable(() => tick().slots)).not.toThrow();
  });
});
