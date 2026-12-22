// The descent's high points: Pact Evolutions, the perilous passage after a boss, and
// the Runaway. Pure rules are tested directly; the rest drives a real offline Sim.

import { describe, expect, it } from 'vitest';
import { PACT_EVOLUTIONS, PACT_EVOLVE_COPIES } from '../src/sim/content/delves/pact_evolutions';
import { PERILS } from '../src/sim/content/delves/perilous_paths';
import { DELVE_VOTIVES } from '../src/sim/content/delves/votives';
import { BUILTIN_WORLD, DELVES } from '../src/sim/data';
import {
  activeEvolutions,
  copiesToEvolve,
  isEvolutionPiece,
} from '../src/sim/delves/pact_evolutions';
import { PATH_SAFE, pathChoiceId, perilAhead } from '../src/sim/delves/perilous_path';
import { floorHasRunaway, RUNAWAY } from '../src/sim/delves/runaway';
import { drawVotiveChoices, sumBoonSpecial } from '../src/sim/delves/votive_core';
import { Sim } from '../src/sim/sim';
import type { DelveRun, Entity, SimEvent, WorldContent } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import {
  evolutionDescription,
  evolutionName,
  evolveSynergyLine,
  perilDescription,
  perilName,
} from '../src/ui/hud/delve/descent_peaks_view';
import { descentPickerView } from '../src/ui/hud/delve/descent_view';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const RELIQUARY = DELVES.collapsed_reliquary;

function makeSim(): Sim {
  const sim = new Sim({ seed: 11, playerClass: 'mage', autoEquip: true, world: WORLD });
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

function hit(sim: Sim, mob: Entity, amount: number): void {
  (sim as any).dealDamage(sim.player, mob, amount, false, 'physical', null, 'hit', true);
}

const mobsOf = (sim: Sim): Entity[] =>
  runOf(sim)
    .mobIds.map((id) => sim.entities.get(id))
    .filter((m): m is Entity => !!m && !m.dead);

/** Kill the current floor's enemies and let the passage open. */
function clearFloor(sim: Sim): void {
  const run = runOf(sim);
  for (let round = 0; round < 12 && !run.exitPortalOpen; round++) {
    for (const mob of mobsOf(sim)) hit(sim, mob, mob.maxHp + 1);
    for (let i = 0; i < 40 && !run.exitPortalOpen; i++) sim.tick();
    sim.player.hp = sim.player.maxHp;
  }
}

/** Walk on until the player stands on this plan index. */
function descendTo(sim: Sim, floorIndex: number): void {
  while (runOf(sim).floorIndex < floorIndex) {
    clearFloor(sim);
    (sim as any).advanceDelveModule(runOf(sim));
  }
}

const only = <T extends SimEvent['type']>(
  events: readonly SimEvent[],
  type: T,
): Extract<SimEvent, { type: T }>[] =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const drained = <T extends SimEvent['type']>(sim: Sim, type: T) => only(sim.drainEvents(), type);

/** The plan index of the rest floor after the rank S descent's first boss. */
const REST_AFTER_BOSS = 5;

describe('Pact Evolutions', () => {
  it('evolves real Pacts any character can be offered, each with an effect of its own', () => {
    for (const e of PACT_EVOLUTIONS) {
      expect(DELVE_VOTIVES[e.pact], e.pact).toBeDefined();
      expect(DELVE_VOTIVES[e.pact].requires ?? DELVE_VOTIVES[e.pact].endlessOnly).toBeUndefined();
      for (const key of Object.keys(e.special)) {
        expect(
          Object.values(DELVE_VOTIVES).some((d) => key in (d.special ?? {})),
          `${e.name} ${key}`,
        ).toBe(false);
      }
    }
    expect(new Set(PACT_EVOLUTIONS.map((e) => e.pact)).size).toBe(PACT_EVOLUTIONS.length);
  });

  it('wakes at the third copy, once, however many more are held', () => {
    const id = 'vot_wickstorm';
    expect(PACT_EVOLVE_COPIES).toBe(3);
    expect(activeEvolutions([id, id])).toEqual([]);
    expect(copiesToEvolve(id, [id, id])).toBe(1);
    expect(isEvolutionPiece(id, [id, id])).toBe(true);
    expect(activeEvolutions([id, id, id]).map((e) => e.pact)).toEqual([id]);
    expect(isEvolutionPiece(id, [id, id, id])).toBe(false);
    const base = { resonance: [], omen: null };
    const three = sumBoonSpecial({ ...base, votives: [id, id, id] });
    const five = sumBoonSpecial({ ...base, votives: [id, id, id, id, id] });
    expect(three.stormShare).toBeCloseTo(0.15);
    expect(five.stormShare).toBeCloseTo(0.15);
  });

  it('announces the evolution on the pick that completes it', () => {
    const sim = makeSim();
    const b = runOf(sim).boons[sim.playerId];
    b.offers = [0, 1, 2, 3].map(() => ({
      floorIndex: 0,
      tier: 'a' as const,
      choices: ['vot_snake_eyes'],
    }));
    sim.drainEvents();
    sim.delveVotivePick('vot_snake_eyes');
    sim.delveVotivePick('vot_snake_eyes');
    expect(drained(sim, 'descentEvolved')).toEqual([]);
    sim.delveVotivePick('vot_snake_eyes');
    expect(drained(sim, 'descentEvolved')).toMatchObject([{ pactId: 'vot_snake_eyes' }]);
    sim.delveVotivePick('vot_snake_eyes');
    expect(drained(sim, 'descentEvolved')).toEqual([]);
  });

  it('deals a piece first when an offer asks for one, nearest to evolving first', () => {
    const base = {
      cls: 'mage' as const,
      role: null,
      unlocks: [],
      luck: 1,
      floorsCleared: 5,
      owned: ['vot_blazing_path', 'vot_charmed_wax', 'vot_charmed_wax', 'vot_keen_flame'],
    };
    for (let seed = 1; seed <= 40; seed++) {
      const cards = drawVotiveChoices({ ...base, seed, pieces: 1, guaranteedS: 1 });
      expect(cards).toHaveLength(3);
      expect(new Set(cards).size).toBe(3);
      expect(cards).toContain('vot_charmed_wax');
      expect(cards.some((id) => DELVE_VOTIVES[id].tier === 's')).toBe(true);
    }
  });

  it('Eye of the Storm strikes again with a share of what was dealt', () => {
    const sim = makeSim();
    descendTo(sim, 1);
    const b = runOf(sim).boons[sim.playerId];
    b.votives.push('vot_wickstorm', 'vot_wickstorm', 'vot_wickstorm');
    b.special = sumBoonSpecial(b);
    const mob = mobsOf(sim)[0];
    mob.maxHp = mob.hp = 1_000_000;
    mob.pos = { ...sim.player.pos, x: sim.player.pos.x + 3 };
    sim.drainEvents();
    hit(sim, mob, 1000);
    const strikes: number[] = [];
    for (let i = 0; i < 60; i++) {
      for (const ev of only(sim.tick(), 'damage')) {
        if (ev.targetId === mob.id && ev.votive === 'vot_wickstorm') strikes.push(ev.amount);
      }
    }
    expect(strikes.length).toBeGreaterThan(0);
    expect(strikes[0]).toBeGreaterThan(0);
    expect(strikes[0]).toBeLessThanOrEqual(400);
  });
});

describe('the perilous passage', () => {
  it('waits only on a rest floor after a boss, with one rule per floor', () => {
    const sim = makeSim();
    const run = runOf(sim);
    expect(perilAhead(run)).toBeNull();
    descendTo(sim, 4);
    expect(perilAhead(run)).toBeNull();
    descendTo(sim, REST_AFTER_BOSS);
    const peril = perilAhead(run);
    expect(peril && PERILS[peril.id]).toBe(peril);
    expect(perilAhead(run)).toBe(peril);
    const at = (kind: string) =>
      sim.entities.get(run.objectIds.find((id) => run.objectState[id].kind === kind)!)!.pos;
    // The two ways down stand evenly either side of the hallway's middle.
    const [safe, perilous] = [at('module_exit'), at('perilous_door')];
    expect(safe.x + perilous.x).toBeCloseTo(run.origin.x * 2);
    expect(safe.z).toBeCloseTo(perilous.z);
    expect(perilous.x - safe.x).toBeGreaterThan(8);
  });

  it('asks first, then holds to its rule until the boss, and pays at the last fight', () => {
    const sim = makeSim();
    const run = runOf(sim);
    descendTo(sim, REST_AFTER_BOSS);
    const door = run.objectIds.find((id) => run.objectState[id].kind === 'perilous_door')!;
    const peril = perilAhead(run)!;
    sim.player.pos = { ...sim.entities.get(door)!.pos };
    expect(sim.delveInteract(door)).not.toBe(false);
    expect(run.boons[sim.playerId].shrine).toEqual([PATH_SAFE, pathChoiceId(peril.id)]);
    sim.delveShrineChoose(PATH_SAFE);
    sim.tick();
    expect(run.floorIndex).toBe(REST_AFTER_BOSS);
    expect(run.peril).toBeUndefined();
    // The safe way only closed the question: it can be asked again.
    sim.delveInteract(door);
    sim.delveShrineChoose(pathChoiceId(peril.id));
    for (let i = 0; i < 3; i++) sim.tick();
    expect(run.floorIndex).toBe(REST_AFTER_BOSS + 1);
    expect(sim.delveRun?.peril).toBe(peril.id);
    // The fight, the elite floor and the second fight are all under it; only the last pays.
    const b = run.boons[sim.playerId];
    b.votives.push('vot_blazing_path');
    for (const left of [2, 1, 0]) {
      expect(sim.delveRun?.peril).toBe(peril.id);
      b.offers = [];
      clearFloor(sim);
      expect(!!b.offers[0].guaranteedS).toBe(left === 0);
      if (left > 0) (sim as any).advanceDelveModule(run);
    }
    const offer = b.offers[0];
    expect(offer).toMatchObject({ guaranteedS: 1, pieces: 1 });
    expect(offer.choices).toContain('vot_blazing_path');
    expect(offer.choices.filter((id) => DELVE_VOTIVES[id].tier === 's').length).toBeGreaterThan(1);
    // The boss is fought as always.
    (sim as any).advanceDelveModule(run);
    expect(sim.delveRun?.peril).toBeNull();
    expect(run.peril).toBeUndefined();
  });
});

describe('perilous rules', () => {
  /** The first fight floor (or the elite floor, 2) staged under this rule, or none. */
  function staged(peril?: string, floorIndex = 1): Entity[] {
    const sim = makeSim();
    const run = runOf(sim);
    run.peril = peril;
    descendTo(sim, floorIndex);
    return mobsOf(sim);
  }
  const elites = (mobs: Entity[]): number =>
    mobs.filter((m) => RELIQUARY.elitePool.includes(m.templateId)).length;

  it('each change the floor the way their text says', () => {
    const plain = staged();
    expect(elites(plain)).toBe(1);
    const colossus = staged('colossus');
    expect(colossus[0].maxHp / plain[0].maxHp).toBeCloseTo(1.8, 1);
    const angry = staged('bloodlust');
    expect(angry[0].weapon!.max / plain[0].weapon!.max).toBeCloseTo(1.6, 1);
    expect(angry[0].maxHp).toBe(plain[0].maxHp);
    expect(elites(staged('vanguard'))).toBe(3);
    const swarm = staged('swarm');
    expect(elites(swarm)).toBe(1);
    expect(swarm.length).toBe(plain.length * 2 - 1);
  });

  it('reach the elite floor too', () => {
    const plain = staged(undefined, 2);
    expect(elites(plain)).toBe(1);
    const vanguard = staged('vanguard', 2);
    expect(vanguard.length).toBe(plain.length);
    expect(elites(vanguard)).toBe(3);
    const swarm = staged('swarm', 2);
    expect(swarm.length).toBe(plain.length * 2 - 1);
  });
});

describe('Pact Hoard', () => {
  it('deals its gift as one face-down card, ahead of the offers already waiting', () => {
    const sim = makeSim();
    const b = runOf(sim).boons[sim.playerId];
    const waiting = { floorIndex: 0, tier: 'd' as const, choices: ['vot_iron_wick'] };
    b.offers = [{ floorIndex: 0, tier: 's', choices: ['vot_votive_hoard'] }, waiting];
    sim.delveVotivePick('vot_votive_hoard');
    expect(b.offers).toHaveLength(2);
    const [gift] = b.offers;
    expect(gift).toMatchObject({ gift: true, tier: 'b' });
    expect(DELVE_VOTIVES[gift.choices[0]].tier).toBe('b');
    expect(b.votives).not.toContain(gift.choices[0]);
    const view = descentPickerView(sim.delveRun);
    expect(view?.cards).toHaveLength(1);
    expect(view?.reroll).toBeNull();
    expect(view?.bans).toBe(0);
    // It cannot be banned or redrawn, only taken; then the waiting offer comes back.
    b.rerolls = 1;
    sim.delveVotiveBan(gift.choices[0]);
    sim.delveVotiveReroll();
    expect(b.offers[0].choices).toEqual(gift.choices);
    sim.delveVotivePick(gift.choices[0]);
    expect(b.votives).toContain(gift.choices[0]);
    expect(b.offers).toHaveLength(1);
    expect(b.offers[0].choices).toEqual(waiting.choices);
  });
});

describe('the peaks on screen', () => {
  it('mirrors every name and description into the catalog word for word', () => {
    for (const e of PACT_EVOLUTIONS) {
      expect(evolutionName(e.pact)).toBe(e.name);
      expect(evolutionDescription(e.pact)).toBe(e.description);
    }
    for (const p of Object.values(PERILS)) {
      expect(perilName(p.id)).toBe(p.name);
      expect(perilDescription(p.id)).toBe(p.description);
    }
  });

  it('says on the card how close a Pact is to evolving', () => {
    const id = 'vot_blazing_path';
    expect(evolveSynergyLine(id, [])).toBeNull();
    expect(evolveSynergyLine(id, [id])).toBe('Copy 2 of 3 toward Scorched Earth');
    expect(evolveSynergyLine(id, [id, id])).toContain('Evolves into Scorched Earth');
    expect(evolveSynergyLine(id, [id, id, id])).toBeNull();
    expect(evolveSynergyLine('vot_keen_flame', ['vot_keen_flame'])).toBeNull();
  });

  it('shows the passage as a choice of two, even beside a used altar', () => {
    const sim = makeSim();
    const run = runOf(sim);
    descendTo(sim, REST_AFTER_BOSS);
    run.boons[sim.playerId].shrineUsed = true;
    const door = run.objectIds.find((id) => run.objectState[id].kind === 'perilous_door')!;
    sim.player.pos = { ...sim.entities.get(door)!.pos };
    sim.delveInteract(door);
    const view = descentPickerView(sim.delveRun);
    expect(view?.kind).toBe('shrine');
    expect(view?.cards.map((c) => c.id)).toEqual([PATH_SAFE, pathChoiceId(perilAhead(run)!.id)]);
  });
});

describe('the Runaway', () => {
  it('holds to about one fight floor in five, the same for the same seed', () => {
    let held = 0;
    const run = { mode: 'descent', floors: [{ kind: 'combat' }], floorIndex: 0 } as any;
    for (let seed = 1; seed <= 2000; seed++) {
      run.seed = Math.imul(seed, 0x9e3779b1) >>> 0;
      if (floorHasRunaway(run)) held += 1;
      expect(floorHasRunaway(run)).toBe(floorHasRunaway(run));
    }
    expect(held / 2000).toBeGreaterThan(RUNAWAY.chance - 0.04);
    expect(held / 2000).toBeLessThan(RUNAWAY.chance + 0.04);
    run.floors = [{ kind: 'boss' }];
    expect(floorHasRunaway(run)).toBe(false);
  });

  /** On the first fight floor, with one ordered. */
  function withRunaway() {
    const sim = makeSim();
    descendTo(sim, 1);
    const run = runOf(sim);
    run.boons[sim.playerId].offers = [];
    sim.drainEvents();
    run.runawaySpent = undefined;
    run.runawayForced = true;
    const sighted = only(sim.tick(), 'descentRunaway');
    const goblin = sim.entities.get(run.runaway!.id)!;
    return { sim, goblin, sighted };
  }

  it('pays one more offer when caught, and never holds the passage shut', () => {
    const { sim, goblin, sighted } = withRunaway();
    const run = runOf(sim);
    expect(run.mobIds).not.toContain(goblin.id);
    expect(sighted).toMatchObject([{ phase: 'sighted' }]);
    hit(sim, goblin, goblin.maxHp + 1);
    expect(only(sim.tick(), 'descentRunaway')).toMatchObject([{ phase: 'caught' }]);
    expect(run.boons[sim.playerId].offers).toHaveLength(1);
    expect(run.exitPortalOpen).toBe(false);
    expect(run.runaway).toBeUndefined();
  });

  it('runs, and is gone after its twenty seconds with nothing paid', () => {
    const { sim, goblin } = withRunaway();
    const run = runOf(sim);
    const from = { ...goblin.pos };
    let moved = 0;
    let gone = false;
    const phases: string[] = [];
    for (let i = 0; i < 460 && !gone; i++) {
      for (const ev of only(sim.tick(), 'descentRunaway')) phases.push(ev.phase);
      sim.player.hp = sim.player.maxHp;
      moved = Math.max(moved, Math.hypot(goblin.pos.x - from.x, goblin.pos.z - from.z));
      gone = !sim.entities.has(goblin.id);
    }
    expect(gone).toBe(true);
    expect(moved).toBeGreaterThan(5);
    expect(phases).toEqual(['escaped']);
    expect(run.boons[sim.playerId].offers).toHaveLength(0);
  });
});
