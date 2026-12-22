// What makes a descent worth another go: the Pact Forge on its rest floors, the Nemesis
// that ended the last one, and the race against your best run. Pure rules are tested
// directly; the rest drives a real offline Sim.

import { describe, expect, it } from 'vitest';
import { DELVE_VOTIVES } from '../src/sim/content/delves/votives';
import { BUILTIN_WORLD, DELVES, MOBS } from '../src/sim/data';
import { descentJournal, loadDescentJournal } from '../src/sim/delves/descent_journal';
import { settlePace } from '../src/sim/delves/descent_pace';
import { canBeNemesis } from '../src/sim/delves/nemesis';
import {
  FORGE_COST,
  FORGE_HEAT,
  FORGE_OPEN,
  forgeAllows,
  forgeChoiceId,
  forgeHeat,
  parseForgeChoice,
} from '../src/sim/delves/pact_forge';
import { sumBoonSpecial } from '../src/sim/delves/votive_core';
import { Sim } from '../src/sim/sim';
import type { DelveRun, Entity, SimEvent, WorldContent } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import { paceLine } from '../src/ui/hud/delve/descent_peaks_view';
import { pactForgeView } from '../src/ui/hud/delve/pact_forge_view';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const RELIQUARY = DELVES.collapsed_reliquary;
const CASTELLAN = 'reliquary_ossuary_castellan';
/** The plan index of a rank S descent's second rest floor. */
const SECOND_REST = 5;

function atDoor(sim: Sim): void {
  const { x, z } = RELIQUARY.doorPos;
  sim.player.pos = { x, y: terrainHeight(x, z, 42), z };
  sim.player.prevPos = { ...sim.player.pos };
}

function enter(sim: Sim): DelveRun {
  atDoor(sim);
  sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
  return runOf(sim);
}

function makeSim(): Sim {
  const sim = new Sim({ seed: 11, playerClass: 'mage', autoEquip: true, world: WORLD });
  sim.setPlayerLevel(20);
  return sim;
}

function runOf(sim: Sim): DelveRun {
  const run = sim.delveRunForPlayer(sim.playerId);
  if (!run) throw new Error('no run');
  return run;
}

const metaOf = (sim: Sim) => sim.players.get(sim.playerId)!;
const boonsOf = (sim: Sim) => runOf(sim).boons[sim.playerId];

const only = <T extends SimEvent['type']>(
  events: readonly SimEvent[],
  type: T,
): Extract<SimEvent, { type: T }>[] =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

function hit(sim: Sim, from: Entity, to: Entity, amount: number): void {
  (sim as any).dealDamage(from, to, amount, false, 'physical', null, 'hit', true);
}

/** Kill the current floor's enemies and let the passage open. Every event on the way. */
function clearFloor(sim: Sim): SimEvent[] {
  const run = runOf(sim);
  const seen: SimEvent[] = [];
  for (let round = 0; round < 12 && !run.exitPortalOpen; round++) {
    for (const id of [...run.mobIds]) {
      const mob = sim.entities.get(id);
      if (mob && !mob.dead) hit(sim, sim.player, mob, mob.maxHp + 1);
    }
    for (let i = 0; i < 40 && !run.exitPortalOpen; i++) seen.push(...sim.tick());
    sim.player.hp = sim.player.maxHp;
  }
  return seen;
}

function descendTo(sim: Sim, floorIndex: number): void {
  while (runOf(sim).floorIndex < floorIndex) {
    clearFloor(sim);
    (sim as any).advanceDelveModule(runOf(sim));
  }
}

/** Hold exactly these Pacts, with nothing waiting to be picked. */
function hold(sim: Sim, votives: string[]): void {
  const b = boonsOf(sim);
  b.votives = [...votives];
  b.resonance = [];
  b.offers = [];
  b.special = sumBoonSpecial(b);
}

/** Fall for good to this enemy: no Candle left. */
function fallTo(sim: Sim, killer: Entity): SimEvent[] {
  runOf(sim).candles[sim.playerId] = 0;
  hit(sim, killer, sim.player, sim.player.maxHp * 50);
  expect(sim.player.dead).toBe(true);
  sim.releaseSpirit();
  return sim.drainEvents();
}

describe('the Pact Forge', () => {
  it('prices a copy so that three weak Pacts never buy a strong one', () => {
    expect(FORGE_HEAT.d * 3).toBeLessThan(FORGE_COST.c);
    expect(FORGE_HEAT.c * 3).toBeLessThan(FORGE_COST.a);
    expect(FORGE_HEAT.b * 3).toBe(FORGE_COST.s);
    expect(forgeHeat(['vot_iron_wick', 'vot_tallow_skin', 'vot_bright_psalm'])).toBe(6);
  });

  it('needs three held Pacts to burn, and the copied one still in hand', () => {
    const held = ['vot_iron_wick', 'vot_keen_flame', 'vot_waxen_hide'];
    const burn = [...held];
    expect(forgeAllows(held, { burn, pactId: 'vot_iron_wick' })).toBe(false);
    expect(forgeAllows([...held, 'vot_iron_wick'], { burn, pactId: 'vot_iron_wick' })).toBe(true);
    expect(forgeAllows([...held, 'vot_wickstorm'], { burn, pactId: 'vot_wickstorm' })).toBe(false);
    expect(forgeAllows(held, { burn: burn.slice(0, 2), pactId: 'vot_iron_wick' })).toBe(false);
  });

  it('writes a deal short enough for the command it rides on, and reads it back', () => {
    const ids = Object.keys(DELVE_VOTIVES);
    const deal = { burn: ids.slice(-3), pactId: ids[ids.length - 4] };
    expect(forgeChoiceId(deal).length).toBeLessThan(48);
    expect(parseForgeChoice(forgeChoiceId(deal))).toEqual(deal);
    for (const junk of ['forge', 'forge:>', 'forge:1.2.3', 'forge:9999.1.2>3', 'rest'])
      expect(parseForgeChoice(junk), junk).toBeNull();
  });

  it('strikes once per rest floor, and can complete an evolution', () => {
    const sim = makeSim();
    const run = enter(sim);
    expect(sim.delveRun?.forge).toBe(false);
    descendTo(sim, SECOND_REST);
    const fuel = ['vot_bright_psalm', 'vot_slow_burn', 'vot_warded_vigil'];
    hold(sim, [...fuel, 'vot_wickstorm', 'vot_wickstorm']);
    const forge = run.objectIds.find((id) => run.objectState[id].kind === 'pact_forge')!;
    sim.player.pos = { ...sim.entities.get(forge)!.pos };
    sim.drainEvents();
    sim.delveInteract(forge);
    expect(only(sim.drainEvents(), 'delveShrineOffer')).toMatchObject([{ choices: [FORGE_OPEN] }]);
    sim.delveShrineChoose(forgeChoiceId({ burn: fuel, pactId: 'vot_wickstorm' }));
    expect(boonsOf(sim).votives).toEqual(['vot_wickstorm', 'vot_wickstorm', 'vot_wickstorm']);
    expect(only(sim.drainEvents(), 'descentEvolved')).toMatchObject([{ pactId: 'vot_wickstorm' }]);
    expect(sim.delveRun?.forge).toBe(false);
    // The same floor's forge is spent, whatever is asked of it.
    hold(sim, [...fuel, 'vot_wickstorm']);
    sim.delveShrineChoose(forgeChoiceId({ burn: fuel, pactId: 'vot_wickstorm' }));
    expect(boonsOf(sim).votives).toHaveLength(4);
  });

  it('takes the Resonance the burned Pacts held up', () => {
    const sim = makeSim();
    enter(sim);
    descendTo(sim, SECOND_REST);
    const wards = ['vot_warded_vigil', 'vot_stoneset', 'vot_unbowed'];
    hold(sim, [...wards, 'vot_wickstorm']);
    boonsOf(sim).resonance = ['ward'];
    sim.delveShrineChoose(forgeChoiceId({ burn: wards, pactId: 'vot_wickstorm' }));
    expect(boonsOf(sim).resonance).toEqual([]);
  });

  it('shows what the heat buys, evolutions first, and warns before one is lost', () => {
    const held = ['vot_charmed_wax', 'vot_charmed_wax', 'vot_charmed_wax', 'vot_wickstorm'];
    const empty = pactForgeView(held, [], null);
    expect(empty.copies.every((c) => c.disabled)).toBe(true);
    expect(empty.warning).toBeNull();
    expect(empty.ready).toBe(false);
    expect(pactForgeView(held, ['vot_charmed_wax'], null).warning).toContain('Heart of Gold');
    const near = ['vot_blazing_path', 'vot_snake_eyes', 'vot_snake_eyes', 'vot_pyre_heart'];
    expect(pactForgeView(near, [], null).copies[0]).toMatchObject({
      id: 'vot_snake_eyes',
      evolves: 'Evolves into Loaded Dice!',
    });
  });
});

describe('the Nemesis', () => {
  it('is whoever ended the descent, and counts its kills', () => {
    const sim = makeSim();
    const run = enter(sim);
    descendTo(sim, 1);
    const killer = sim.entities.get(run.mobIds[0])!;
    const ended = only(fallTo(sim, killer), 'descentEnded');
    expect(ended).toMatchObject([{ nemesis: { mobId: killer.templateId, kills: 1 } }]);
    expect(sim.descentJournal.nemesis).toEqual({ mobId: killer.templateId, kills: 1 });
  });

  it('waits in the next descent, stronger, and pays once it falls', () => {
    const sim = makeSim();
    descentJournal(metaOf(sim)).nemesis = { mobId: CASTELLAN, kills: 2 };
    const run = enter(sim);
    descendTo(sim, 2);
    expect(run.nemesis).toBeUndefined();
    descendTo(sim, 3);
    const nemesis = sim.entities.get(run.nemesis!.entityId)!;
    expect(nemesis.templateId).toBe(CASTELLAN);
    expect(run.mobIds).toContain(nemesis.id);
    // It joins the room: the floor's own elite still stands, and it outlasts that one.
    const others = run.mobIds.map((id) => sim.entities.get(id)!).filter((m) => m !== nemesis);
    expect(nemesis.scale).toBeCloseTo(MOBS[CASTELLAN].scale * 1.5);
    expect(nemesis.maxHp).toBeGreaterThan(Math.max(...others.map((m) => m.maxHp)));
    expect(sim.delveRun?.nemesis).toMatchObject({ mobId: CASTELLAN, kills: 2 });
    boonsOf(sim).offers = [];
    const seen = [];
    for (let i = 0; i < 40; i++) seen.push(...sim.tick());
    expect(only(seen, 'descentNemesis')).toMatchObject([{ phase: 'met', kills: 2 }]);
    hit(sim, sim.player, nemesis, nemesis.maxHp + 1);
    expect(only(sim.tick(), 'descentNemesis')).toMatchObject([{ phase: 'beaten' }]);
    expect(boonsOf(sim).offers).toHaveLength(1);
    expect(boonsOf(sim).offers[0].guaranteedA).toBe(1);
    expect(sim.descentJournal.nemesis).toBeUndefined();
    // Once a descent, whatever happens later in it.
    descentJournal(metaOf(sim)).nemesis = { mobId: CASTELLAN, kills: 1 };
    clearFloor(sim);
    descendTo(sim, 6);
    expect(run.nemesis).toBeUndefined();
  });

  it('as a Rift boss, takes the first boss floor', () => {
    const sim = makeSim();
    descentJournal(metaOf(sim)).nemesis = { mobId: 'rift_boss_storm', kills: 1 };
    const run = enter(sim);
    descendTo(sim, 4);
    expect(sim.delveRun?.bossMobId).toBe('rift_boss_storm');
    expect(run.mobIds).toEqual([run.nemesis!.entityId]);
  });

  it('never stands in a raced run', () => {
    const sim = makeSim();
    sim.resetDay = '2026-12-22';
    descentJournal(metaOf(sim)).nemesis = { mobId: CASTELLAN, kills: 1 };
    atDoor(sim);
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'daily');
    descendTo(sim, 3);
    expect(runOf(sim).nemesis).toBeUndefined();
  });

  it('is a real enemy, never the Runaway', () => {
    expect(canBeNemesis(CASTELLAN)).toBe(true);
    expect(canBeNemesis('hoard_coinsack_scurrier')).toBe(false);
    expect(canBeNemesis('nobody')).toBe(false);
  });
});

describe('racing your best run', () => {
  const KEY = 'collapsed_reliquary:S';

  it('reads each fight floor against the best run, then says when it is past it', () => {
    const sim = makeSim();
    descentJournal(metaOf(sim)).paces = { [KEY]: [100, 200] };
    enter(sim);
    descendTo(sim, 1);
    const read = (): { pace?: number; pastBest?: true } => {
      const [ev] = only(clearFloor(sim), 'delveFloorCleared');
      (sim as any).advanceDelveModule(runOf(sim));
      return ev;
    };
    const first = read();
    expect(first.pace).toBeLessThan(-50);
    expect(read().pace).toBeLessThan(-150);
    expect(read()).toMatchObject({ pastBest: true });
    const later = read();
    expect(later.pace).toBeUndefined();
    expect(later.pastBest).toBeUndefined();
  });

  it('keeps the deeper run, or the faster of two that went as deep', () => {
    const sim = makeSim();
    const meta = metaOf(sim);
    const run = enter(sim);
    const end = (splits: number[]) => {
      run.splits = splits;
      settlePace(run, meta, splits.length);
      return meta.descentJournal?.paces?.[KEY];
    };
    expect(end([50, 90])).toEqual([50, 90]);
    expect(end([10])).toEqual([50, 90]);
    expect(end([40, 95])).toEqual([50, 90]);
    expect(end([60, 80])).toEqual([60, 80]);
    expect(end([70, 99, 140])).toEqual([70, 99, 140]);
    run.daily = '2026-12-22';
    expect(end([1, 1, 1, 1])).toEqual([70, 99, 140]);
  });

  it('says it in plain words', () => {
    expect(paceLine({ pace: -12 })).toEqual({
      text: '12 sec faster than your best run',
      tone: 'ahead',
    });
    expect(paceLine({ pace: 75 })?.text).toBe('1 min 15 sec slower than your best run');
    expect(paceLine({ pastBest: true })?.tone).toBe('past');
    expect(paceLine({})).toBeNull();
  });
});

describe('the journal', () => {
  it('loads a Nemesis and a best run back, and drops junk', () => {
    const nemesis = { mobId: CASTELLAN, kills: 3 };
    const paces = { 'collapsed_reliquary:S': [40, 0, 90] };
    expect(MOBS[CASTELLAN]).toBeDefined();
    expect(loadDescentJournal({ codex: {}, combos: [], nemesis, paces })).toMatchObject({
      nemesis,
      paces,
    });
    const junk = loadDescentJournal({
      nemesis: { mobId: 'nobody', kills: 2 },
      paces: { 'nowhere:S': [1], 'collapsed_reliquary:Z': [1], 'collapsed_reliquary:A': 'x' },
    });
    expect(junk?.nemesis).toBeUndefined();
    expect(junk?.paces).toBeUndefined();
  });

  it('carries the used forge and the fight clock through a save', () => {
    const sim = makeSim();
    const run = enter(sim);
    descendTo(sim, SECOND_REST);
    boonsOf(sim).forgedAt = run.floorIndex;
    run.fightSeconds = 77;
    run.splits = [10, 20, 40, 77];
    sim.saveDescent();
    atDoor(sim);
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'resume');
    expect(sim.delveRun?.forge).toBe(false);
    expect(runOf(sim).fightSeconds).toBe(77);
    expect(runOf(sim).splits).toEqual([10, 20, 40, 77]);
  });
});
