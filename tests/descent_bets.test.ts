// The gambles on a Pact offer (Prismatic cards, Double or Nothing), offers of up to eight
// cards, Luck up to 40 at half its old weight, and the merchant on the rest floors. Pure
// rules are tested directly; the rest drives a real offline Sim.

import { describe, expect, it } from 'vitest';
import { applyCruelPact } from '../src/sim/combat/affliction';
import { runEffects } from '../src/sim/combat/effect_dispatch';
import { isRestMerchant } from '../src/sim/content/delves/rest_merchant';
import { DELVE_VOTIVE_IDS, DELVE_VOTIVES } from '../src/sim/content/delves/votives';
import { ABILITIES, BUILTIN_WORLD, DELVES, ITEMS, NPCS } from '../src/sim/data';
import { descentJournal, loadDescentJournal } from '../src/sim/delves/descent_journal';
import {
  betChoiceId,
  betPrize,
  PACT_BET,
  parseBetChoice,
  rollPrismatic,
  settleBet,
} from '../src/sim/delves/pact_bet';
import {
  descentLuck,
  drawVotiveChoices,
  sumBoonSpecial,
  VOTIVE_RARITY,
  type VotiveDrawInput,
  votiveTierWeights,
} from '../src/sim/delves/votive_core';
import { Sim } from '../src/sim/sim';
import type {
  DelveRun,
  DelveVotiveOffer,
  PlayerClass,
  SimEvent,
  WorldContent,
} from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import { descentPickerView } from '../src/ui/hud/delve/descent_view';
import { vendorStockFaction, visibleVendorStock } from '../src/ui/vendor_stock_gate_core';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const RELIQUARY = DELVES.collapsed_reliquary;

function makeSim(cls: PlayerClass = 'mage'): Sim {
  const sim = new Sim({ seed: 11, playerClass: cls, autoEquip: true, world: WORLD });
  sim.setPlayerLevel(20);
  const { x, z } = RELIQUARY.doorPos;
  sim.player.pos = { x, y: terrainHeight(x, z, 42), z };
  sim.player.prevPos = { ...sim.player.pos };
  sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
  return sim;
}

function runOf(sim: Sim): DelveRun {
  const run = sim.delveRunForPlayer(sim.playerId);
  if (!run) throw new Error('no run');
  return run;
}
const boonsOf = (sim: Sim) => runOf(sim).boons[sim.playerId];
const only = <T extends SimEvent['type']>(
  events: readonly SimEvent[],
  type: T,
): Extract<SimEvent, { type: T }>[] =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

const INPUT: VotiveDrawInput = {
  seed: 1,
  cls: 'mage',
  role: null,
  owned: [],
  unlocks: [],
  luck: 1,
  floorsCleared: 3,
};
const offerOf = (choices: string[], more: Partial<DelveVotiveOffer> = {}): DelveVotiveOffer => ({
  floorIndex: 0,
  tier: DELVE_VOTIVES[choices[0]].tier,
  choices,
  ...more,
});

describe('Prismatic Pacts', () => {
  it('turns up about once in fifty cards, the same for the same seed', () => {
    const cards = DELVE_VOTIVE_IDS.slice(0, 5);
    let hits = 0;
    for (let seed = 1; seed <= 8000; seed++) hits += rollPrismatic(seed, cards).length;
    const share = hits / (8000 * cards.length);
    expect(share).toBeGreaterThan(PACT_BET.prismaticChance * 0.85);
    expect(share).toBeLessThan(PACT_BET.prismaticChance * 1.15);
    for (let seed = 1; seed <= 200; seed++) {
      expect(rollPrismatic(seed, cards)).toEqual(rollPrismatic(seed, cards));
    }
  });

  it('counts as two copies: two more cards in every later offer', () => {
    const sim = makeSim();
    const b = boonsOf(sim);
    b.offers = [offerOf(['vot_fortunes_wick'], { prismatic: ['vot_fortunes_wick'] })];
    sim.drainEvents();
    sim.delveVotivePick('vot_fortunes_wick');
    expect(b.votives).toEqual(['vot_fortunes_wick', 'vot_fortunes_wick']);
    expect(b.special.extraCards).toBe(2);
    expect(b.prismatic).toEqual(['vot_fortunes_wick']);
    expect(only(sim.drainEvents(), 'delveVotiveChosen')).toMatchObject([{ prismatic: true }]);
    expect(sim.delveRun?.prismatic).toEqual(['vot_fortunes_wick']);
  });

  it('says so on the card, and how far it takes an evolution', () => {
    const run = {
      ...makeSim().delveRun!,
      votives: ['vot_wickstorm'],
      offer: offerOf(['vot_wickstorm'], { prismatic: ['vot_wickstorm'], serial: 4 }),
    };
    const card = descentPickerView(run)!.cards[0];
    expect(card.prismatic).toBe(true);
    expect(card.cardClass).toContain('dv-evolves');
    expect(card.synergy.join(' ')).toContain('Counts as 2 copies');
    expect(card.litName).toContain('Prismatic');
  });

  it('survives a save, and junk in one does not', () => {
    const sim = makeSim();
    const journal = descentJournal(sim.players.get(sim.playerId)!);
    const saved = {
      delveId: 'collapsed_reliquary',
      rank: 'S',
      seed: 5,
      floorIndex: 5,
      floorCount: 10,
      pacts: [['vot_wickstorm', 2]],
      prismatic: ['vot_wickstorm', 'vot_nope', 'vot_pyre_heart'],
      offers: [{ choices: ['vot_pyre_heart'], prismatic: ['vot_pyre_heart', 'x'], bet: 2 }],
    };
    const loaded = loadDescentJournal({ ...journal, saved } as unknown)?.saved;
    expect(loaded?.prismatic).toEqual(['vot_wickstorm']);
    expect(loaded?.offers[0]).toMatchObject({ prismatic: ['vot_pyre_heart'], bet: 2 });
  });
});

describe('Double or Nothing', () => {
  it('names its prize: the next tier, then Prismatic, then nothing more', () => {
    expect(betPrize({}, 'vot_pyre_heart')).toBe('s');
    expect(betPrize({}, 'vot_wickstorm')).toBe('prismatic');
    expect(betPrize({ prismatic: ['vot_wickstorm'] }, 'vot_wickstorm')).toBeNull();
    expect(betPrize({ gift: true }, 'vot_pyre_heart')).toBeNull();
    expect(parseBetChoice(betChoiceId('vot_pyre_heart'))).toBe('vot_pyre_heart');
    expect(parseBetChoice('vot_pyre_heart')).toBeNull();
    for (const id of DELVE_VOTIVE_IDS) expect(betChoiceId(id).length).toBeLessThanOrEqual(48);
  });

  it('wins half the time, and a win is always exactly one tier up', () => {
    let wins = 0;
    const offer = offerOf(['vot_warded_vigil', 'vot_pyre_heart']);
    for (let seed = 1; seed <= 4000; seed++) {
      const won = settleBet({ ...INPUT, seed }, offer, 'vot_warded_vigil');
      if (!won) continue;
      wins += 1;
      expect(DELVE_VOTIVES[won.pactId].tier).toBe('a');
      expect(offer.choices).not.toContain(won.pactId);
      expect(won.prismatic).toBe(false);
    }
    expect(wins / 4000).toBeGreaterThan(0.46);
    expect(wins / 4000).toBeLessThan(0.54);
  });

  it('turns an S card Prismatic, and a Prismatic card keeps its shine as it rises', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = settleBet({ ...INPUT, seed }, offerOf(['vot_wickstorm']), 'vot_wickstorm');
      if (s) expect(s).toEqual({ pactId: 'vot_wickstorm', prismatic: true });
      const shiny = offerOf(['vot_pyre_heart'], { prismatic: ['vot_pyre_heart'] });
      const a = settleBet({ ...INPUT, seed }, shiny, 'vot_pyre_heart');
      if (a) expect([DELVE_VOTIVES[a.pactId].tier, a.prismatic]).toEqual(['s', true]);
    }
  });

  it('replaces the whole offer on a win and ends it on a loss', () => {
    const seen = new Set<string>();
    const sim = makeSim();
    const b = boonsOf(sim);
    for (let i = 0; i < 40 && seen.size < 2; i++) {
      b.offers = [offerOf(['vot_warded_vigil', 'vot_pyre_heart', 'vot_quickflame'])];
      const held = b.votives.length;
      sim.drainEvents();
      sim.delveVotivePick(betChoiceId('vot_warded_vigil'));
      const [ev] = only(sim.drainEvents(), 'descentBet');
      expect(ev.pactId).toBe('vot_warded_vigil');
      expect(b.votives.length).toBe(held);
      if (ev.won === null) {
        seen.add('lost');
        expect(b.offers).toHaveLength(0);
      } else {
        seen.add('won');
        expect(b.offers).toMatchObject([{ choices: [ev.won], bet: 1 }]);
        // A card won cannot be redrawn, only taken or bet again.
        b.rerolls = 1;
        sim.delveVotiveReroll();
        sim.delveVotiveBan(ev.won);
        expect(b.offers[0].choices).toEqual([ev.won]);
        const view = descentPickerView(sim.delveRun)!;
        expect([view.reroll, view.bans, view.autoReveal]).toEqual([null, 0, true]);
        sim.delveVotivePick(ev.won);
        expect(b.votives.length).toBe(held + 1);
      }
    }
    expect([...seen].sort()).toEqual(['lost', 'won']);
  });

  it('refuses a gift, a card not on offer, and a Prismatic S card', () => {
    const sim = makeSim();
    const b = boonsOf(sim);
    b.offers = [offerOf(['vot_warded_vigil'], { gift: true })];
    sim.delveVotivePick(betChoiceId('vot_warded_vigil'));
    expect(b.offers).toHaveLength(1);
    b.offers = [offerOf(['vot_wickstorm'], { prismatic: ['vot_wickstorm'] })];
    sim.delveVotivePick(betChoiceId('vot_wickstorm'));
    sim.delveVotivePick(betChoiceId('vot_pyre_heart'));
    expect(b.offers).toHaveLength(1);
  });
});

describe('Luck and offer size', () => {
  it('deals up to eight different cards', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const cards = drawVotiveChoices({ ...INPUT, seed, cards: 12 });
      expect(cards).toHaveLength(8);
      expect(new Set(cards).size).toBe(8);
    }
  });

  it('caps Luck at 40, worth what 20 was worth before', () => {
    const boons = { votives: [], resonance: [], omen: null, special: { luck: 90 }, luckEarned: 0 };
    expect(descentLuck(boons)).toBe(40);
    // The old top: a boost of 0.1 for each of the 19 points above the first.
    const old = VOTIVE_RARITY.baseWeights.map((w, i) => w * (1 + 1.9) ** i);
    const oldD = old[0] / old.reduce((a, w) => a + w, 0);
    expect(votiveTierWeights(40, 0)[0]).toBeLessThan(oldD);
    expect(votiveTierWeights(40, 0)[0]).toBeGreaterThan(oldD * 0.9);
  });

  it('never rolls S above its cap, and gives the rest to A', () => {
    expect(votiveTierWeights(1, 0)[4]).toBeCloseTo(0.03);
    for (const luck of [1, 10, 20, 40]) {
      for (const floors of [0, 15, 40, 100]) {
        const shares = votiveTierWeights(luck, floors);
        expect(shares[4]).toBeLessThanOrEqual(VOTIVE_RARITY.maxS + 1e-9);
        expect(shares.reduce((a, w) => a + w, 0)).toBeCloseTo(1);
      }
    }
    const top = votiveTierWeights(40, 38);
    expect(top[4]).toBeCloseTo(VOTIVE_RARITY.maxS);
    expect(top[3]).toBeGreaterThan(0.55);
  });

  it('still counts the copies of Fortune Runner for its speed cap', () => {
    const special = sumBoonSpecial({
      votives: ['vot_fortune_runner', 'vot_fortune_runner'],
      resonance: [],
      omen: null,
    });
    expect((special.speedPerLuck ?? 0) / VOTIVE_RARITY.speedPerLuckPerCopy).toBeCloseTo(2);
  });
});

describe('Strong Brew', () => {
  const manaBought = (copies: number, spell: 'cruel_pact' | 'life_tap'): number => {
    const sim = makeSim('warlock');
    boonsOf(sim).special.consumablePct = 0.5 * copies;
    const p = sim.player;
    p.hp = p.maxHp;
    p.resource = 0;
    const effect = { type: 'lifeTap', hp: 30, mana: 30 } as const;
    if (spell === 'cruel_pact') applyCruelPact(sim.ctx, p, 0.12, 0.1, 0);
    else {
      const known = sim.resolvedAbility('shadow_bolt', sim.playerId)!;
      const res = { ...known, def: ABILITIES.life_tap, effects: [effect] };
      runEffects(sim.ctx, p, sim.players.get(sim.playerId)!, p, res);
    }
    return p.resource;
  };

  it('raises the mana Cruel Pact and Hard Bargain give', () => {
    for (const spell of ['cruel_pact', 'life_tap'] as const) {
      const plain = manaBought(0, spell);
      expect(plain, spell).toBeGreaterThan(0);
      expect(Math.abs(manaBought(1, spell) - plain * 1.5), spell).toBeLessThanOrEqual(1);
    }
  });
});

describe('the rest floor merchant', () => {
  const merchantOf = (sim: Sim) =>
    runOf(sim)
      .objectIds.map((id) => sim.entities.get(id))
      .find((e) => !!e && isRestMerchant(e));

  it('stands on every rest floor, two yards from the forge and facing it', () => {
    const sim = makeSim();
    expect(merchantOf(sim)).toBeDefined();
    const run = runOf(sim);
    for (let i = 1; i <= 5; i++) {
      run.exitPortalOpen = true;
      (sim as any).advanceDelveModule(run);
      expect(!!merchantOf(sim), `floor ${i}`).toBe(run.floors[i].kind === 'rest');
    }
    const forge = sim.entities.get(
      run.objectIds.find((id) => run.objectState[id]?.kind === 'pact_forge')!,
    )!;
    const him = merchantOf(sim)!;
    expect(Math.hypot(him.pos.x - forge.pos.x, him.pos.z - forge.pos.z)).toBeCloseTo(2);
    const dir = Math.atan2(forge.pos.x - him.pos.x, forge.pos.z - him.pos.z);
    expect(Math.cos(dir - him.facing)).toBeCloseTo(1);
  });

  it('buys anything and sells low-level supplies for copper', () => {
    const sim = makeSim();
    const him = merchantOf(sim)!;
    expect(visibleVendorStock(him, new Map(), new Set())).toEqual(him.vendorItems);
    // Online the mirror carries the stock of the NPC row he borrows, not his own.
    const mirrored = { ...him, vendorItems: [...NPCS[him.templateId].vendorItems!] };
    expect(visibleVendorStock(mirrored, new Map(), new Set())).toEqual(him.vendorItems);
    expect(vendorStockFaction(him)).toBeUndefined();
    for (const id of him.vendorItems) {
      expect(['food', 'drink', 'potion'], id).toContain(ITEMS[id].kind);
      expect(ITEMS[id].buyValue!, id).toBeGreaterThan(ITEMS[id].sellValue);
    }
    sim.player.pos = { ...him.pos };
    const meta = sim.players.get(sim.playerId)!;
    meta.copper = 1_000_000;
    sim.drainEvents();
    sim.buyItem(him.id, NPCS[him.templateId].vendorItems![0]);
    expect(meta.copper).toBe(1_000_000);
    sim.buyItem(him.id, 'minor_healing_potion');
    const left = meta.copper;
    expect(left).toBeLessThan(1_000_000);
    expect(sim.countItem('minor_healing_potion')).toBeGreaterThan(0);
    sim.addItem('wolf_fang', 1);
    sim.sellItem('wolf_fang', 1);
    expect(meta.copper).toBeGreaterThan(left);
  });
});
