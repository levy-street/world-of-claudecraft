// The descent's extras: named Pact combos, the Cursed Altar, the Weekly's twists,
// the Pact Codex, save and leave, and the end-of-run report with its rival lines.
// Pure rules are tested directly; the rest drives a real offline Sim.

import { describe, expect, it } from 'vitest';
import { PACT_COMBOS, PACT_CURSES, WEEKLY_TWISTS } from '../src/sim/content/delves/descent_extras';
import { DELVE_VOTIVES } from '../src/sim/content/delves/votives';
import { BUILTIN_WORLD, DELVES } from '../src/sim/data';
import {
  ALTAR_LEAVE,
  activeCombos,
  altarChoices,
  comboCompletedBy,
  descentWeekKey,
  isCursedRest,
  parseBargain,
  twistOfWeek,
} from '../src/sim/delves/descent_extras';
import { loadDescentJournal } from '../src/sim/delves/descent_journal';
import { buildDelveFloorPlan } from '../src/sim/delves/floor_plan';
import { drawVotiveChoices, sumBoonSpecial } from '../src/sim/delves/votive_core';
import {
  descentBoardPeriod,
  parseDescentDailyBoard,
  weeklyDelveBoardId,
} from '../src/sim/descent_daily';
import { Sim } from '../src/sim/sim';
import type { DelveRun, SimEvent, WorldContent } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import {
  type DescentEndedEvent,
  type DescentRunTally,
  descentEndView,
  nextDescentGoal,
  nextRival,
} from '../src/ui/hud/delve/descent_end_view';
import { rivalCallout } from '../src/ui/hud/delve/rival_watch';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const RELIQUARY = DELVES.collapsed_reliquary;
/** A Tuesday, the first day of its week. */
const DAY = '2026-12-22';

function atDoor(sim: Sim, pid: number): void {
  const e = sim.entities.get(pid);
  if (!e) throw new Error('no player');
  const { x, z } = RELIQUARY.doorPos;
  e.pos = { x, y: terrainHeight(x, z, 42), z };
  e.prevPos = { ...e.pos };
}

function makeSim(day = DAY): Sim {
  const sim = new Sim({ seed: 11, playerClass: 'mage', autoEquip: true, world: WORLD });
  sim.resetDay = day;
  sim.setPlayerLevel(20);
  atDoor(sim, sim.playerId);
  return sim;
}

/** One finished descent: the First Light rung. */
function earnFirstLight(sim: Sim): void {
  const meta = sim.players.get(sim.playerId);
  if (!meta) throw new Error('no meta');
  meta.delveClears['collapsed_reliquary:normal'] = 1;
}

function runOf(sim: Sim, pid = sim.playerId): DelveRun {
  const run = sim.delveRunForPlayer(pid);
  if (!run) throw new Error('no run');
  return run;
}

/** Kill the floor and walk on, as many floors as asked. */
function descend(sim: Sim, floors: number, pid = sim.playerId): void {
  for (let n = 0; n < floors; n++) {
    const run = runOf(sim, pid);
    const player = sim.entities.get(pid);
    if (!player) throw new Error('no player');
    for (let round = 0; round < 12 && !run.exitPortalOpen; round++) {
      for (const id of [...run.mobIds]) {
        const mob = sim.entities.get(id);
        if (mob && !mob.dead) {
          (sim as any).dealDamage(player, mob, mob.maxHp + 1, false, 'physical', null, 'hit', true);
        }
      }
      for (let i = 0; i < 40 && !run.exitPortalOpen; i++) sim.tick();
      player.hp = player.maxHp;
    }
    (sim as any).advanceDelveModule(run);
  }
}

const events = <T extends SimEvent['type']>(sim: Sim, type: T): Extract<SimEvent, { type: T }>[] =>
  sim.drainEvents().filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

describe('Pact combos', () => {
  it('pairs two real Pacts any character can be offered', () => {
    for (const combo of PACT_COMBOS) {
      expect(combo.pacts[0]).not.toBe(combo.pacts[1]);
      for (const id of combo.pacts) {
        const def = DELVE_VOTIVES[id];
        expect(def, `${combo.id} ${id}`).toBeDefined();
        expect(def.classes ?? def.roles ?? def.requires ?? def.endlessOnly, id).toBeUndefined();
      }
    }
    expect(new Set(PACT_COMBOS.map((c) => c.id)).size).toBe(PACT_COMBOS.length);
  });

  it('wakes once both are held, once, however many copies', () => {
    const [first, second] = PACT_COMBOS[0].pacts;
    expect(activeCombos([first, first])).toEqual([]);
    expect(activeCombos([first, second, second]).map((c) => c.id)).toEqual([PACT_COMBOS[0].id]);
    expect(comboCompletedBy(second, [first])?.id).toBe(PACT_COMBOS[0].id);
    expect(comboCompletedBy(second, [first, second])).toBeNull();
    const base = { resonance: [], omen: null };
    const one = sumBoonSpecial({ ...base, votives: [first, second] });
    const two = sumBoonSpecial({ ...base, votives: [first, second, second] });
    expect(one.firstHitPct).toBeCloseTo(0.5);
    expect(two.firstHitPct).toBeCloseTo(0.5);
  });

  it('reports the wake and files it in the Codex the first time only', () => {
    const sim = makeSim();
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
    const b = runOf(sim).boons[sim.playerId];
    b.offers = PACT_COMBOS[0].pacts.map((id) => ({ floorIndex: 0, tier: 'c', choices: [id] }));
    sim.drainEvents();
    sim.delveVotivePick(PACT_COMBOS[0].pacts[0]);
    expect(events(sim, 'descentCombo')).toEqual([]);
    sim.delveVotivePick(PACT_COMBOS[0].pacts[1]);
    expect(events(sim, 'descentCombo')).toMatchObject([
      { comboId: PACT_COMBOS[0].id, first: true },
    ]);
    expect(sim.descentJournal.combos).toEqual([PACT_COMBOS[0].id]);
    expect(Object.keys(sim.descentJournal.codex).sort()).toEqual([...PACT_COMBOS[0].pacts].sort());
  });
});

describe('the Cursed Altar', () => {
  it('never holds the opening rest floor, and about one later rest floor in three', () => {
    let held = 0;
    for (let seed = 1; seed <= 1200; seed++) {
      expect(isCursedRest(seed * 7919, 0)).toBe(false);
      if (isCursedRest(seed * 7919, 5)) held += 1;
    }
    expect(held / 1200).toBeGreaterThan(0.25);
    expect(held / 1200).toBeLessThan(0.42);
    for (let seed = 1; seed < 60; seed++) {
      for (const floor of buildDelveFloorPlan(RELIQUARY, 'heroic', seed)) {
        if (floor.cursed) expect(floor.kind).toBe('rest');
      }
    }
  });

  it('prices each Pact with a different curse, and always lets you leave', () => {
    const choices = altarChoices(77, 0, 5, ['vot_tidewax', 'vot_flicker'], ['curse_rust']);
    expect(choices[0]).toBe(ALTAR_LEAVE);
    const bargains = choices.slice(1).map((id) => parseBargain(id));
    expect(bargains.map((x) => x?.votiveId)).toEqual(['vot_tidewax', 'vot_flicker']);
    expect(new Set(bargains.map((x) => x?.curseId)).size).toBe(2);
    expect(bargains.some((x) => x?.curseId === 'curse_rust')).toBe(false);
    for (const id of ['', 'curse_rust', 'nope+vot_tidewax', 'curse_rust+a+b']) {
      expect(parseBargain(id)).toBeNull();
    }
    expect(Object.keys(PACT_CURSES).length).toBeGreaterThanOrEqual(2);
  });

  it('gives the Pact and keeps the curse for the run; leaving gives neither', () => {
    for (const take of [true, false]) {
      const sim = makeSim();
      earnFirstLight(sim);
      sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
      const run = runOf(sim);
      run.floors[5].cursed = true;
      descend(sim, 5);
      const altar = run.objectIds
        .map((id) => sim.entities.get(id))
        .find((o) => o?.name === 'Cursed Altar');
      if (!altar) throw new Error('no altar');
      sim.player.pos = { ...altar.pos };
      sim.delveInteract(altar.id);
      const b = run.boons[sim.playerId];
      const pick = b.shrine?.[take ? 1 : 0] ?? '';
      const before = b.votives.length;
      sim.delveShrineChoose(pick);
      expect(b.curses ?? []).toHaveLength(take ? 1 : 0);
      expect(b.votives.length > before).toBe(take);
      if (take) expect(DELVE_VOTIVES[parseBargain(pick)?.votiveId ?? ''].tier).toBe('s');
    }
  });
});

describe('First Light', () => {
  const altarOf = (sim: Sim, run: DelveRun) =>
    run.objectIds.map((id) => sim.entities.get(id)).find((o) => o?.name === 'Cursed Altar');

  it('is what puts a Cursed Altar on the floor', () => {
    for (const earned of [false, true]) {
      const sim = makeSim();
      if (earned) earnFirstLight(sim);
      sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
      const run = runOf(sim);
      run.floors[5].cursed = true;
      descend(sim, 5);
      expect(!!altarOf(sim, run)).toBe(earned);
    }
  });

  it('is checked again by the altar itself', () => {
    const sim = makeSim();
    earnFirstLight(sim);
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
    const run = runOf(sim);
    run.floors[5].cursed = true;
    descend(sim, 5);
    const altar = altarOf(sim, run);
    if (!altar) throw new Error('no altar');
    const meta = sim.players.get(sim.playerId);
    if (!meta) throw new Error('no meta');
    meta.delveClears = {};
    sim.player.pos = { ...altar.pos };
    sim.delveInteract(altar.id);
    expect(run.boons[sim.playerId].shrine).toBeNull();
  });
});

describe('the Weekly', () => {
  it('turns over on Tuesday and walks the whole rotation', () => {
    expect(descentWeekKey('2026-12-21')).not.toBe(descentWeekKey('2026-12-22'));
    expect(descentWeekKey('2026-12-22')).toBe(descentWeekKey('2026-12-28'));
    const seen = new Set<string>();
    for (let d = 0; d < WEEKLY_TWISTS.length; d++) {
      const day = new Date(Date.UTC(2026, 11, 22 + d * 7)).toISOString().slice(0, 10);
      seen.add(twistOfWeek(day).id);
    }
    expect(seen.size).toBe(WEEKLY_TWISTS.length);
    expect(twistOfWeek('').id).toBe(WEEKLY_TWISTS[0].id);
  });

  it('shares the Daily board shape on a week key', () => {
    const board = weeklyDelveBoardId('collapsed_reliquary', 'S');
    expect(parseDescentDailyBoard(board)?.id).toBe(board);
    expect(parseDescentDailyBoard('weekly_delve:nowhere:S')).toBeNull();
    expect(descentBoardPeriod(board, DAY)).toBe(descentWeekKey(DAY));
    expect(descentBoardPeriod('daily_delve:collapsed_reliquary:S', DAY)).toBe(DAY);
  });

  it('offers only the twist Vow', () => {
    for (let seed = 1; seed < 40; seed++) {
      const cards = drawVotiveChoices({
        seed,
        cls: 'mage',
        role: null,
        owned: [],
        unlocks: [],
        luck: 1,
        floorsCleared: 3,
        vow: 'ember',
      });
      expect(cards.length).toBeGreaterThan(0);
      for (const id of cards) expect(DELVE_VOTIVES[id].vow).toBe('ember');
    }
  });

  it('is solo-scored on its own board and never moves the all-time best', () => {
    const sim = makeSim();
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_C', 'weekly');
    expect(runOf(sim).twist).toBe(twistOfWeek(DAY).id);
    descend(sim, 2);
    sim.drainEvents();
    sim.leaveDelve();
    const out = sim.drainEvents();
    expect(out).toContainEqual(
      expect.objectContaining({
        type: 'descentDailyScore',
        board: weeklyDelveBoardId('collapsed_reliquary', 'C'),
        resetDay: descentWeekKey(DAY),
        depth: 1,
      }),
    );
    expect(out).toContainEqual(
      expect.objectContaining({ type: 'descentEnded', entry: 'weekly', newBest: false }),
    );
    expect(sim.delveDeepest).toBe(0);
  });
});

describe('save and leave', () => {
  it('is refused off a rest floor, on the first floor and in a raced run', () => {
    const sim = makeSim();
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
    expect(sim.delveRun?.canSave).toBe(false);
    descend(sim, 1);
    sim.saveDescent();
    expect(sim.delveRunForPlayer(sim.playerId)).not.toBeNull();
    expect(sim.descentJournal.saved).toBeNull();
    const weekly = makeSim();
    weekly.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'weekly');
    descend(weekly, 5);
    expect(weekly.delveRun?.canSave).toBe(false);
  });

  it('resumes the same run from a reloaded character, once', () => {
    const sim = makeSim();
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
    const run = runOf(sim);
    const b = run.boons[sim.playerId];
    b.offers = PACT_COMBOS[0].pacts.map((id) => ({ floorIndex: 0, tier: 'c', choices: [id] }));
    for (const id of PACT_COMBOS[0].pacts) sim.delveVotivePick(id);
    descend(sim, 5);
    const kept = {
      seed: run.seed,
      floors: structuredClone(run.floors),
      affixes: [...run.affixes],
      candles: run.candles[sim.playerId],
      offers: structuredClone(b.offers),
      special: { ...b.special },
      depth: b.depth,
    };
    sim.drainEvents();
    sim.saveDescent();
    expect(sim.delveRunForPlayer(sim.playerId)).toBeNull();
    // A paused descent has not ended: no end screen.
    expect(events(sim, 'descentEnded')).toEqual([]);

    const state = JSON.parse(JSON.stringify(sim.serializeCharacter(sim.playerId)));
    const later = makeSim();
    const pid = later.addPlayer('mage', 'Again', { state });
    atDoor(later, pid);
    later.enterDelveWithMode('collapsed_reliquary', 'rank_D', 'resume', pid);
    const back = runOf(later, pid);
    const held = back.boons[pid];
    expect({
      seed: back.seed,
      floors: back.floors,
      affixes: back.affixes,
      candles: back.candles[pid],
      offers: held.offers,
      special: held.special,
      depth: held.depth,
    }).toEqual(kept);
    expect(back.rank).toBe('S');
    expect(back.floorIndex).toBe(5);
    // The rest floor's Candle and Pact were paid before the save, and the save is spent.
    for (let i = 0; i < 40; i++) later.tick();
    expect(back.candles[pid]).toBe(kept.candles);
    expect(held.offers).toHaveLength(kept.offers.length);
    later.leaveDelve(pid);
    atDoor(later, pid);
    later.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'resume', pid);
    expect(later.delveRunForPlayer(pid)).toBeNull();
  });

  it('drops anything it does not know from a tampered save', () => {
    expect(loadDescentJournal('junk')).toBeUndefined();
    expect(loadDescentJournal({ saved: { delveId: 'nowhere', rank: 'S' } })?.saved).toBeNull();
    const journal = loadDescentJournal({
      codex: { nope: [1, 1, 1], vot_tidewax: ['x', -4, 9] },
      combos: ['nope', PACT_COMBOS[0].id, PACT_COMBOS[0].id],
      saved: {
        delveId: 'collapsed_reliquary',
        rank: 'S',
        seed: 5,
        floorIndex: 3,
        floorCount: 10,
        pacts: [
          ['vot_tidewax', 1e9],
          ['nope', 2],
        ],
        curses: ['nope', 'curse_rust'],
        offers: [{ choices: ['nope'] }, { choices: ['vot_flicker'], floorIndex: 1 }],
      },
    });
    expect(journal?.codex).toEqual({ vot_tidewax: [1, 0, 9] });
    expect(journal?.combos).toEqual([PACT_COMBOS[0].id]);
    expect(journal?.saved?.pacts).toEqual([['vot_tidewax', 5000]]);
    expect(journal?.saved?.curses).toEqual(['curse_rust']);
    expect(journal?.saved?.offers.map((o) => o.choices)).toEqual([['vot_flicker']]);
  });
});

describe('the end of a run', () => {
  const ended = (over: Partial<DescentEndedEvent> = {}): DescentEndedEvent => ({
    type: 'descentEnded',
    pid: 1,
    delveId: 'collapsed_reliquary',
    tierId: 'heroic',
    rank: 'S',
    entry: 'descent',
    outcome: 'fallen',
    depth: 23,
    best: 20,
    newBest: true,
    seconds: 754,
    kills: 91,
    pacts: [
      ['vot_first_spark', 3],
      ['vot_tidewax', 1],
    ],
    curses: [],
    found: 2,
    ...over,
  });
  const tally: DescentRunTally = {
    damage: 1000,
    pactShare: 0.5,
    biggestHit: 90,
    topPact: null,
    killer: { name: 'Ledger Wraith', ability: null },
  };

  it('is reported once, whichever way the player leaves', () => {
    const sim = makeSim();
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
    descend(sim, 2);
    sim.drainEvents();
    sim.leaveDelve();
    expect(events(sim, 'descentEnded')).toMatchObject([
      { outcome: 'left', depth: 1, best: 0, newBest: true },
    ]);
  });

  it('names the nearest goal, a Sigil rung or an Endless milestone', () => {
    expect(nextDescentGoal(23)?.depth).toBe(25);
    expect(nextDescentGoal(160)?.depth).toBe(250);
    expect(nextDescentGoal(400)).toBeNull();
  });

  it('puts the strongest Pact first and only a fall names a killer', () => {
    const view = descentEndView(ended(), tally, { rank: 1, name: 'Bryn', depth: 24 });
    expect(view.pacts.map((p) => p.id)).toEqual(['vot_tidewax', 'vot_first_spark']);
    expect(view.record?.isNew).toBe(true);
    expect(view.killer).toContain('Ledger Wraith');
    expect(view.hooks).toHaveLength(3);
    expect(descentEndView(ended({ outcome: 'cleared' }), tally, null).killer).toBeNull();
    const weekly = descentEndView(
      ended({ entry: 'weekly', newBest: false, found: 0 }),
      tally,
      null,
    );
    expect(weekly.hooks).toEqual([]);
    expect(weekly.record).toBeNull();
  });
});

describe('rivals', () => {
  const page = {
    board: 'b',
    total: 3,
    self: { rank: 3, name: 'Me', depth: 9 },
    leaders: [
      { rank: 1, name: 'Duallam', depth: 12 },
      { rank: 2, name: 'Bryn', depth: 10 },
      { rank: 3, name: 'Me', depth: 9 },
    ],
  };

  it('calls out who was passed, a new best, and the lead', () => {
    expect(rivalCallout(page, 8, 9, 'Me')).toBeNull();
    expect(rivalCallout(page, 9, 10, 'Me')).toContain('10');
    expect(rivalCallout(page, 10, 11, 'Me')).toContain('Bryn');
    expect(rivalCallout(page, 11, 12, 'Me')).toBeNull();
    const lead = rivalCallout(page, 12, 13, 'Me');
    expect(lead).toBeTruthy();
    expect(lead).not.toContain('Duallam');
  });

  it('picks the closest name still ahead, never the viewer', () => {
    expect(nextRival(page.leaders, 9, 'me')?.name).toBe('Bryn');
    expect(nextRival(page.leaders, 11, 'me')?.name).toBe('Duallam');
    expect(nextRival(page.leaders, 13, 'me')).toBeNull();
  });
});
