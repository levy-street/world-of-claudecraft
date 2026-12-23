// The Votive / Resonance / Omen / unlock catalog (src/sim/content/delves/votives.ts)
// and the pure offer core (src/sim/delves/votive_core.ts). Pins the safety rules a
// run-scoped boon must keep (stats and global modifiers only, so nothing can reach
// the known-ability resolver or the client's movement predictor), that every class
// gets full three-card offers, that the HUD's English mirrors the content word for
// word, and the deterministic, Vow-leaning draw.

import { describe, expect, it } from 'vitest';
import {
  DELVE_OMENS,
  DELVE_RESONANCES,
  DELVE_VOTIVE_IDS,
  DELVE_VOTIVES,
  DELVE_VOWS,
  DESCENT_UNLOCKS,
} from '../src/sim/content/delves/votives';
import { CLASSES } from '../src/sim/data';
import {
  drawShrineChoices,
  drawVotiveChoices,
  foldDelveBoonMods,
  leadingVow,
  resonantVows,
  sumBoonSpecial,
  votiveDrawSeed,
  votiveEligible,
} from '../src/sim/delves/votive_core';
import type { DelveVotiveTier, PlayerClass } from '../src/sim/types';
import { tOptional } from '../src/ui/i18n';

const ALL_CLASSES = Object.keys(CLASSES) as PlayerClass[];
const TIERS: DelveVotiveTier[] = ['d', 'c', 'b', 'a', 's'];

describe('the Pact catalog', () => {
  it('keys every record by its own id', () => {
    for (const [id, def] of Object.entries(DELVE_VOTIVES)) expect(def.id).toBe(id);
    for (const [id, def] of Object.entries(DELVE_OMENS)) expect(def.id).toBe(id);
    for (const [vow, def] of Object.entries(DELVE_RESONANCES)) expect(def.vow).toBe(vow);
  });

  it('touches only the flat stats and global modifier groups', () => {
    const sources = [
      ...Object.values(DELVE_VOTIVES),
      ...Object.values(DELVE_RESONANCES),
      ...Object.values(DELVE_OMENS),
    ];
    for (const src of sources) {
      expect(Object.keys(src.effect).every((k) => k === 'stats' || k === 'global')).toBe(true);
    }
  });

  it('never hands out movement speed (the client predictor could not mirror it)', () => {
    for (const def of Object.values(DELVE_VOTIVES)) {
      expect(JSON.stringify(def.effect)).not.toMatch(/speed/i);
    }
  });

  it('gives every Vow at least one Pact in every tier', () => {
    for (const vow of DELVE_VOWS) {
      for (const tier of TIERS) {
        expect(
          DELVE_VOTIVE_IDS.some(
            (id) => DELVE_VOTIVES[id].vow === vow && DELVE_VOTIVES[id].tier === tier,
          ),
          `${vow} ${tier}`,
        ).toBe(true);
      }
    }
  });

  it('offers every class three distinct cards in every tier, before any unlock', () => {
    for (const cls of ALL_CLASSES) {
      for (const tier of TIERS) {
        for (let seed = 1; seed <= 20; seed++) {
          const cards = drawVotiveChoices({
            seed,
            cls,
            role: null,
            forceTier: tier,
            luck: 1,
            floorsCleared: 0,
            owned: [],
            unlocks: [],
          });
          expect(cards.length, `${cls} ${tier}`).toBe(3);
          expect(new Set(cards).size).toBe(3);
          for (const id of cards) expect(votiveEligible(id, cls, null, [])).toBe(true);
        }
      }
    }
  });

  it('keeps unlock-gated Pacts out of the pool until their rung is earned', () => {
    const gated = DELVE_VOTIVE_IDS.filter((id) => DELVE_VOTIVES[id].requires);
    expect(gated.length).toBeGreaterThan(0);
    for (const id of gated) {
      expect(votiveEligible(id, 'warrior', null, [])).toBe(false);
      expect(votiveEligible(id, 'warrior', null, [DELVE_VOTIVES[id].requires!])).toBe(true);
    }
    const rungs = new Set(DESCENT_UNLOCKS.map((u) => u.id));
    for (const id of gated) expect(rungs.has(DELVE_VOTIVES[id].requires!)).toBe(true);
  });

  it('mirrors every name and description into the delveUi.descent catalog word for word', () => {
    for (const def of Object.values(DELVE_VOTIVES)) {
      expect(tOptional(`delveUi.descent.votive.${def.id}.name`)).toBe(def.name);
      expect(tOptional(`delveUi.descent.votive.${def.id}.desc`)).toBe(def.description);
    }
    for (const def of Object.values(DELVE_OMENS)) {
      expect(tOptional(`delveUi.descent.omen.${def.id}.name`)).toBe(def.name);
      expect(tOptional(`delveUi.descent.omen.${def.id}.desc`)).toBe(def.description);
    }
    for (const def of Object.values(DELVE_RESONANCES)) {
      expect(tOptional(`delveUi.descent.resonance.${def.vow}.name`)).toBe(def.name);
      expect(tOptional(`delveUi.descent.resonance.${def.vow}.desc`)).toBe(def.description);
    }
    for (const rung of DESCENT_UNLOCKS) {
      expect(tOptional(`delveUi.descent.unlock.${rung.id}.name`)).toBe(rung.name);
      expect(tOptional(`delveUi.descent.unlock.${rung.id}.desc`)).toBe(rung.description);
    }
  });

  it('states each modifier Pact number in its description (tooltip-writing rule)', () => {
    const pct = (n: number): string => `${Math.round(Math.abs(n) * 100)}%`;
    for (const def of Object.values(DELVE_VOTIVES)) {
      const numbers = [
        ...Object.values(def.effect.stats ?? {}),
        ...Object.values(def.effect.global ?? {}),
      ].filter((v): v is number => typeof v === 'number');
      for (const n of numbers) expect(def.description, def.id).toContain(pct(n));
    }
  });
});

describe('the offer core', () => {
  it('is deterministic per seed, and the draw seed separates players and draws', () => {
    const input = {
      cls: 'mage' as const,
      role: null,
      forceTier: 'c' as const,
      luck: 1,
      floorsCleared: 0,
      owned: [],
      unlocks: [],
    };
    const a = drawVotiveChoices({ ...input, seed: votiveDrawSeed(77, 0, 0) });
    expect(drawVotiveChoices({ ...input, seed: votiveDrawSeed(77, 0, 0) })).toEqual(a);
    const seeds = new Set([
      votiveDrawSeed(77, 0, 0),
      votiveDrawSeed(77, 1, 0),
      votiveDrawSeed(77, 0, 1),
    ]);
    expect(seeds.size).toBe(3);
  });

  it('an offer shows at least its guaranteed S cards, in shuffled places', () => {
    const firstTwoAlwaysS: boolean[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const cards = drawVotiveChoices({
        seed,
        cls: 'warlock',
        role: null,
        luck: 1,
        floorsCleared: 0,
        owned: [],
        unlocks: [],
        guaranteedS: 2,
      });
      expect(cards).toHaveLength(3);
      expect(cards.filter((id) => DELVE_VOTIVES[id].tier === 's').length).toBeGreaterThanOrEqual(2);
      firstTwoAlwaysS.push(cards.slice(0, 2).every((id) => DELVE_VOTIVES[id].tier === 's'));
    }
    // The shuffle moves the S cards around, so they are not always the first two.
    expect(firstTwoAlwaysS).toContain(false);
  });

  it('a boss offer shows at least two cards of A tier or better, and S only by luck', () => {
    let withS = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const cards = drawVotiveChoices({
        seed,
        cls: 'warlock',
        role: null,
        luck: 1,
        floorsCleared: 0,
        owned: [],
        unlocks: [],
        guaranteedA: 2,
      });
      const tiers = cards.map((id) => DELVE_VOTIVES[id].tier);
      expect(cards).toHaveLength(3);
      expect(tiers.filter((tier) => tier === 'a' || tier === 's').length).toBeGreaterThanOrEqual(2);
      if (tiers.includes('s')) withS += 1;
    }
    // Three cards at 3% each: about one offer in eleven.
    expect(withS).toBeLessThan(50);
  });

  it('never re-offers a held Pact', () => {
    const owned = ['vot_tallow_skin', 'vot_iron_wick'];
    for (let seed = 1; seed <= 30; seed++) {
      const cards = drawVotiveChoices({
        seed,
        cls: 'warrior',
        role: null,
        forceTier: 'd',
        luck: 1,
        floorsCleared: 0,
        owned,
        unlocks: [],
      });
      for (const id of owned) expect(cards).not.toContain(id);
    }
  });

  it('leads with the Vow held most, ties to the latest pick', () => {
    expect(leadingVow([])).toBeNull();
    expect(leadingVow(['vot_tallow_skin'])).toBe('ward');
    expect(leadingVow(['vot_tallow_skin', 'vot_keen_flame'])).toBe('ember');
    expect(leadingVow(['vot_tallow_skin', 'vot_iron_wick', 'vot_keen_flame'])).toBe('ward');
  });

  it('wakes a Resonance at three of a Vow', () => {
    expect(resonantVows(['vot_tallow_skin', 'vot_iron_wick'])).toEqual([]);
    expect(resonantVows(['vot_tallow_skin', 'vot_iron_wick', 'vot_steady_flame'])).toEqual([
      'ward',
    ]);
  });

  it('folds held effects additively without touching the base', () => {
    const base = {
      spec: null,
      role: null,
      selected: {},
      stats: { maxHpPct: 0.02, crit: 0.01 },
      global: { meleeDmgPct: 0.05 },
      abilities: {},
      grants: [],
      procs: [],
    } as any;
    const folded = foldDelveBoonMods(base, {
      votives: ['vot_tallow_skin', 'vot_whetted_wick'],
      resonance: [],
      omen: 'omen_thin_blood',
    } as any);
    expect(folded.stats.maxHpPct).toBeCloseTo(0.02 + 0.06 - 0.15);
    expect(folded.global.meleeDmgPct).toBeCloseTo(0.11);
    expect(base.stats.maxHpPct).toBe(0.02);
    expect(folded.abilities).toBe(base.abilities);
  });

  it('sums the descent specials of every held source', () => {
    const sp = sumBoonSpecial({
      votives: ['vot_mending_wax', 'vot_relit_wick', 'vot_gilded_wick'],
      resonance: ['grace'],
      omen: 'omen_heavy_hands',
    });
    expect(sp.floorHealPct).toBeCloseTo(0.2 + 0.1 + 0.25);
    expect(sp.finishMarks).toBe(1 + 2);
    expect(sp.finishXpPct).toBeCloseTo(0.5);
  });

  it('offers only Rest at the shrine before First Light, Rest plus two Omens after', () => {
    expect(drawShrineChoices(5, 0, 3, [])).toEqual(['rest']);
    const choices = drawShrineChoices(5, 0, 3, ['first_light']);
    expect(choices[0]).toBe('rest');
    expect(choices.length).toBe(3);
    for (const id of choices.slice(1)) expect(DELVE_OMENS[id]).toBeDefined();
    expect(new Set(choices).size).toBe(3);
  });
});
