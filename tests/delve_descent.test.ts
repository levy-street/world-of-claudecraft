// The roguelike descent (docs/prd/delves-roguelike.md): the seeded floor plan,
// the two-bay physical window, depth escalation, Candles, banked floor rewards,
// the elite floor, the Wayside Shrine, Votive offers and picks, Resonance, Omens,
// the failed-run settlement, the unlock ladder and persistence. Pure modules are
// tested directly; everything else drives a real offline Sim.

import { describe, expect, it } from 'vitest';
import { DESCENT_TUNING, delveVotiveTierForFloor } from '../src/sim/content/delves/escalation';
import { DELVE_VOTIVES } from '../src/sim/content/delves/votives';
import { BUILTIN_WORLD, DELVES, delveModuleZOffset, MOBS } from '../src/sim/data';
import { DELVE_DAILY_FULL_CLEARS } from '../src/sim/delves/daily_window';
import {
  delveBayWindow,
  grantDescentFinish,
  queueVotiveOffer,
  settleDescentForPlayer,
  stageDelveFloors,
} from '../src/sim/delves/descent';
import { isDelvePuzzleKind } from '../src/sim/delves/drowned_litany_rooms';
import {
  applyDelveFloorScaling,
  buildDelveAffixPlan,
  buildDelveFloorPlan,
  DELVE_IMPLEMENTED_AFFIXES,
  delveFloorLevelBonus,
  delveFloorScalePct,
} from '../src/sim/delves/floor_plan';
import {
  freeDelveRun,
  grantDelveRewards,
  rollDelveAffixes,
  sanitizeDelveDeepest,
} from '../src/sim/delves/runs';
import { descentUnlocksFor } from '../src/sim/delves/votive_core';
import { createMob } from '../src/sim/entity';
import { Sim } from '../src/sim/sim';
import type { DelveRun, SimEvent, WorldContent } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const RELIQUARY = DELVES.collapsed_reliquary;
const LITANY = DELVES.drowned_litany;

const captured = new WeakMap<Sim, SimEvent[]>();

function makeSim(seed = 42): Sim {
  const sim = new Sim({ seed, playerClass: 'warrior', autoEquip: true, world: WORLD });
  sim.resetDay = '2026-10-08';
  // tick() hands its events back and clears them, so keep a copy for the asserts.
  const log: SimEvent[] = [];
  captured.set(sim, log);
  const tick = sim.tick.bind(sim);
  (sim as any).tick = () => {
    const events = tick();
    log.push(...events);
    return events;
  };
  return sim;
}

/** Every event since the last call (ticked and not-yet-ticked alike). */
function takeEvents(sim: Sim): SimEvent[] {
  const log = captured.get(sim) ?? [];
  return [...log.splice(0), ...sim.drainEvents()];
}

function enter(
  sim: Sim,
  delveId = 'collapsed_reliquary',
  tier: 'normal' | 'heroic' = 'normal',
  level?: number,
): DelveRun {
  const delve = DELVES[delveId];
  const tierDef = delve.tiers.find((t) => t.id === tier);
  sim.setPlayerLevel(level ?? tierDef?.minPlayerLevel ?? delve.minLevel);
  const p = sim.player;
  p.pos = {
    x: delve.doorPos.x,
    y: terrainHeight(delve.doorPos.x, delve.doorPos.z, 42),
    z: delve.doorPos.z,
  };
  p.prevPos = { ...p.pos };
  sim.enterDelve(delveId, tier);
  const run = sim.delveRunForPlayer(sim.playerId);
  if (!run) throw new Error('did not enter the delve');
  return run;
}

function meta(sim: Sim) {
  return (sim as any).players.get(sim.playerId);
}

/** Kill everything on the floor and trip every room puzzle until the passage opens. */
function clearFloor(sim: Sim, run: DelveRun): void {
  for (let round = 0; round < 12 && !run.exitPortalOpen; round++) {
    for (const id of [...run.mobIds]) {
      const mob = sim.entities.get(id);
      if (mob && !mob.dead) {
        (sim as any).dealDamage(
          sim.player,
          mob,
          mob.maxHp + 1,
          false,
          'physical',
          null,
          'hit',
          true,
        );
      }
    }
    for (const id of run.objectIds) {
      const st = run.objectState[id];
      if (!st) continue;
      if (isDelvePuzzleKind(st.kind)) st.triggered = true;
      if (st.kind === 'locked_door') st.open = true;
    }
    for (let i = 0; i < 20 * 4 && !run.exitPortalOpen; i++) sim.tick();
  }
  sim.player.hp = sim.player.maxHp;
}

function descend(sim: Sim, run: DelveRun): void {
  (sim as any).advanceDelveModule(run);
}

function eventsOf<T extends SimEvent['type']>(events: SimEvent[], type: T) {
  return events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
}

function die(sim: Sim): void {
  (sim as any).dealDamage(
    null,
    sim.player,
    sim.player.maxHp + 100,
    false,
    'physical',
    null,
    'hit',
    true,
  );
  sim.releaseSpiritInDelve(sim.playerId);
}

/** Put a specific Votive offer at the front of the player's queue. */
function offer(run: DelveRun, pid: number, choices: string[], floorIndex = 0): void {
  run.boons[pid].offers.unshift({ floorIndex, tier: 'tallow', choices });
}

describe('the floor plan (pure)', () => {
  it('stages one floor per schedule entry, finale last, for every tier and many seeds', () => {
    for (const delve of [RELIQUARY, LITANY]) {
      for (const tierId of ['normal', 'heroic']) {
        for (let seed = 1; seed <= 60; seed++) {
          const plan = buildDelveFloorPlan(delve, tierId, seed);
          expect(plan.map((f) => f.kind)).toEqual(delve.floorSchedule[tierId]);
          expect(plan[plan.length - 1].moduleId).toBe(delve.finaleModuleId);
          for (let i = 1; i < plan.length; i++) {
            expect(plan[i].moduleId, `seed ${seed} floor ${i} repeats`).not.toBe(
              plan[i - 1].moduleId,
            );
          }
        }
      }
    }
  });

  it('deals every room before repeating one (a deck, not independent draws)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const plan = buildDelveFloorPlan(LITANY, 'heroic', seed).slice(0, -1);
      const pool = LITANY.modules.filter((m) => m !== LITANY.finaleModuleId);
      const firstPass = plan.slice(0, Math.min(pool.length, plan.length)).map((f) => f.moduleId);
      // The deck can skip a combat-only room on an elite/shrine floor, so allow
      // at most one repeat inside the first pass, never two.
      expect(firstPass.length - new Set(firstPass).size).toBeLessThanOrEqual(1);
    }
  });

  it('never stages an elite or a shrine in a combat-only room (the Baptistry)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const floor of buildDelveFloorPlan(LITANY, 'heroic', seed)) {
        if (floor.kind === 'elite' || floor.kind === 'shrine') {
          expect(floor.moduleId).not.toBe('litany_baptistry');
        }
      }
    }
  });

  it('gives the elite floor an elite from the delve pool, and only that floor', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      const plan = buildDelveFloorPlan(RELIQUARY, 'normal', seed);
      for (const floor of plan) {
        if (floor.kind === 'elite') {
          expect(RELIQUARY.elitePool).toContain(floor.eliteMobId);
          seen.add(floor.eliteMobId as string);
        } else {
          expect(floor.eliteMobId).toBeUndefined();
        }
      }
    }
    expect(seen.size).toBe(RELIQUARY.elitePool.length);
    for (const id of [...RELIQUARY.elitePool, ...LITANY.elitePool])
      expect(MOBS[id]?.elite).toBe(true);
  });

  it('is deterministic for a seed and forks across seeds', () => {
    expect(buildDelveFloorPlan(RELIQUARY, 'heroic', 99)).toEqual(
      buildDelveFloorPlan(RELIQUARY, 'heroic', 99),
    );
    const shapes = new Set(
      [1, 2, 3, 4, 5, 6].map((s) =>
        buildDelveFloorPlan(RELIQUARY, 'heroic', s)
          .map((f) => f.moduleId)
          .join(','),
      ),
    );
    expect(shapes.size).toBeGreaterThan(1);
  });

  it('escalates with depth: one level every few floors, a small health and damage step per floor', () => {
    expect(delveFloorLevelBonus(0, 0)).toBe(0);
    expect(delveFloorLevelBonus(0, DESCENT_TUNING.levelEvery - 1)).toBe(0);
    expect(delveFloorLevelBonus(0, DESCENT_TUNING.levelEvery)).toBe(1);
    expect(delveFloorLevelBonus(3, DESCENT_TUNING.levelEvery * 2)).toBe(5);
    expect(delveFloorScalePct(0)).toBe(0);
    expect(delveFloorScalePct(5)).toBeCloseTo(5 * DESCENT_TUNING.scalePerFloor);
    const heroic = buildDelveFloorPlan(RELIQUARY, 'heroic', 7);
    const tierBonus = RELIQUARY.tiers.find((t) => t.id === 'heroic')!.enemyLevelBonus;
    heroic.forEach((floor, i) => {
      expect(floor.levelBonus).toBe(delveFloorLevelBonus(tierBonus, i));
      expect(floor.scalePct).toBe(delveFloorScalePct(i));
    });
  });

  it('scales a fresh mob by the floor scale (health and weapon), never the template', () => {
    const template = MOBS.reliquary_ledger_wraith;
    const plain = createMob(1, template, 8, { x: 0, y: 0, z: 0 });
    const scaled = createMob(2, template, 8, { x: 0, y: 0, z: 0 });
    applyDelveFloorScaling(scaled, 0.15);
    expect(scaled.maxHp).toBe(Math.round(plain.maxHp * 1.15));
    expect(scaled.hp).toBe(scaled.maxHp);
    expect(scaled.weapon.max).toBe(Math.round(plain.weapon.max * 1.15));
    expect(MOBS.reliquary_ledger_wraith.hpBase).toBe(template.hpBase);
  });

  it('plans one affix to wake on Normal and two on Heroic, all implemented, Heroic first matches the start roll', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const normal = buildDelveAffixPlan(RELIQUARY, 'normal', seed);
      const heroic = buildDelveAffixPlan(RELIQUARY, 'heroic', seed);
      expect(normal.length).toBe(DESCENT_TUNING.affixesAfterElite);
      expect(heroic.length).toBe(1 + DESCENT_TUNING.affixesAfterElite);
      expect(new Set(heroic).size).toBe(heroic.length);
      for (const id of [...normal, ...heroic]) expect(DELVE_IMPLEMENTED_AFFIXES.has(id)).toBe(true);
      expect(rollDelveAffixes(RELIQUARY, 'heroic', seed)).toEqual(heroic.slice(0, 1));
      expect(rollDelveAffixes(RELIQUARY, 'normal', seed)).toEqual([]);
    }
  });

  it('stages the next floor in the other bay (two bays, alternating)', () => {
    const plan = buildDelveFloorPlan(RELIQUARY, 'normal', 3);
    for (let i = 0; i < plan.length; i++) {
      const window = delveBayWindow(plan, i);
      expect(window.length).toBe(2);
      expect(window[i % 2]).toBe(plan[i].moduleId);
      if (i + 1 < plan.length) expect(window[(i + 1) % 2]).toBe(plan[i + 1].moduleId);
    }
  });

  it('draws Votive tiers by depth: tallow, then beeswax, then hallowed', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(delveVotiveTierForFloor)).toEqual([
      'tallow',
      'tallow',
      'beeswax',
      'beeswax',
      'hallowed',
      'hallowed',
      'hallowed',
    ]);
  });
});

describe('a descent through the live Sim', () => {
  it('claims a run with its floor plan, bay window, a Candle and a boon state', () => {
    const sim = makeSim();
    const run = enter(sim);
    expect(run.floors.map((f) => f.kind)).toEqual(RELIQUARY.floorSchedule.normal);
    expect(run.floorIndex).toBe(0);
    expect(run.moduleIndex).toBe(0);
    expect(run.modules).toEqual(delveBayWindow(run.floors, 0));
    expect(run.candles[sim.playerId]).toBe(DESCENT_TUNING.startingCandles);
    expect(meta(sim).delveBoons).toBe(run.boons[sim.playerId]);
    const wire = sim.delveRun!;
    expect(wire.floorCount).toBe(run.floors.length);
    expect(wire.floorKinds).toEqual(RELIQUARY.floorSchedule.normal);
    expect(wire.candles).toBe(1);
  });

  it('a cleared fight floor banks XP and copper and queues a Tallow offer', () => {
    const sim = makeSim();
    const run = enter(sim);
    takeEvents(sim);
    const copper0 = meta(sim).copper;
    clearFloor(sim, run);
    const events = takeEvents(sim);
    const cleared = eventsOf(events, 'delveFloorCleared').find((e) => e.pid === sim.playerId)!;
    expect(cleared.floorIndex).toBe(0);
    expect(cleared.xp).toBe(Math.round(420 * DESCENT_TUNING.floorXpPct));
    expect(cleared.copper).toBeGreaterThan(0);
    expect(meta(sim).copper).toBeGreaterThanOrEqual(copper0 + cleared.copper);
    const offer0 = run.boons[sim.playerId].offers[0];
    expect(offer0.tier).toBe('tallow');
    expect(offer0.choices.length).toBe(3);
    expect(new Set(offer0.choices).size).toBe(3);
    expect(sim.delveRun!.offer?.choices).toEqual(offer0.choices);
  });

  it('lighting a Votive applies it through playerMods and rejects anything not on offer', () => {
    const sim = makeSim();
    const run = enter(sim);
    const pid = sim.playerId;
    const hp0 = sim.player.maxHp;
    offer(run, pid, ['vot_tallow_skin', 'vot_keen_flame', 'vot_iron_wick']);
    sim.delveVotivePick('vot_pyre_heart');
    expect(run.boons[pid].votives).toEqual([]);
    sim.delveVotivePick('vot_tallow_skin');
    expect(run.boons[pid].votives).toEqual(['vot_tallow_skin']);
    expect(sim.player.maxHp).toBeGreaterThan(hp0);
    expect((sim as any).playerMods(meta(sim)).stats.maxHpPct).toBeCloseTo(
      meta(sim).talentMods.stats.maxHpPct + 0.06,
    );
    expect(meta(sim).talentMods.stats.maxHpPct).not.toBeCloseTo(
      (sim as any).playerMods(meta(sim)).stats.maxHpPct,
    );
    sim.delveVotivePick('vot_keen_flame'); // no offer left
    expect(run.boons[pid].votives).toEqual(['vot_tallow_skin']);
  });

  it('descending moves the party to the next floor in the other bay', () => {
    const sim = makeSim();
    const run = enter(sim);
    clearFloor(sim, run);
    takeEvents(sim);
    const next = run.floors[1].moduleId;
    descend(sim, run);
    expect(run.floorIndex).toBe(1);
    expect(run.moduleIndex).toBe(1);
    expect(run.modules[1]).toBe(next);
    expect(run.modules[0]).toBe(run.floors[2].moduleId); // the bay just left is re-staged
    expect(eventsOf(takeEvents(sim), 'delveFloorEntered').some((e) => e.floorIndex === 1)).toBe(
      true,
    );
    expect(sim.delveRunForPlayer(sim.playerId)).toBe(run);
  });

  it('the elite floor stages its elite, banks Marks and wakes the planned affix', () => {
    const sim = makeSim();
    const run = enter(sim);
    clearFloor(sim, run);
    descend(sim, run);
    clearFloor(sim, run);
    expect(run.affixes).toEqual([]);
    descend(sim, run);
    expect(run.floors[run.floorIndex].kind).toBe('elite');
    const eliteId = run.floors[run.floorIndex].eliteMobId!;
    const elite = run.mobIds
      .map((id) => sim.entities.get(id)!)
      .find((m) => m.templateId === eliteId);
    expect(elite).toBeDefined();
    takeEvents(sim);
    clearFloor(sim, run);
    expect(run.eliteMarks[sim.playerId]).toBe(DESCENT_TUNING.eliteMarks.normal);
    expect(run.affixes).toEqual(run.affixPlan.slice(0, 1));
    const events = takeEvents(sim);
    expect(eventsOf(events, 'delveAffixAdded').length).toBe(1);
    expect(meta(sim).delveDeepest).toBe(3);
    const deed = {
      reliquary_ossuary_castellan: 'dlv_elite_castellan',
      reliquary_gravecall_hierophant: 'dlv_elite_hierophant',
    }[eliteId]!;
    expect(meta(sim).deedsEarned.has(deed)).toBe(true);
  });

  it('the shrine floor is quiet: no enemies, a shrine, an open passage, and Rest restores', () => {
    const sim = makeSim();
    const run = enter(sim);
    for (let i = 0; i < 3; i++) {
      clearFloor(sim, run);
      descend(sim, run);
    }
    expect(run.floors[run.floorIndex].kind).toBe('shrine');
    expect(run.mobIds.length).toBe(0);
    const shrineId = run.objectIds.find((id) => run.objectState[id].kind === 'descent_shrine')!;
    expect(shrineId).toBeDefined();
    sim.tick();
    expect(run.exitPortalOpen).toBe(true);
    const shrine = sim.entities.get(shrineId)!;
    sim.player.pos = { ...shrine.pos };
    sim.player.prevPos = { ...shrine.pos };
    expect(sim.delveInteract(shrineId)).toBe(true);
    expect(run.boons[sim.playerId].shrine).toEqual(['rest']); // no First Light yet
    sim.player.hp = 1;
    run.candles[sim.playerId] = 0;
    sim.delveShrineChoose('rest');
    expect(sim.player.hp).toBe(sim.player.maxHp);
    expect(run.candles[sim.playerId]).toBe(1);
    expect(sim.delveInteract(shrineId)).toBe(false); // once per floor
  });

  it('a full Normal descent finishes on the finale and pays the banked elite Marks', () => {
    const sim = makeSim();
    const run = enter(sim, 'collapsed_reliquary', 'normal', 20);
    while (run.floorIndex < run.floors.length - 1) {
      clearFloor(sim, run);
      descend(sim, run);
    }
    expect(run.floors[run.floorIndex].kind).toBe('finale');
    const boss = run.mobIds
      .map((id) => sim.entities.get(id)!)
      .find((m) => m.templateId === 'deacon_varric')!;
    expect(boss.level).toBe(MOBS.deacon_varric.minLevel + run.floors[run.floorIndex].levelBonus);
    const marks0 = meta(sim).delveMarks;
    takeEvents(sim);
    grantDelveRewards((sim as any).ctx, run);
    // in-window Normal clear: 1 base + 1 banked elite Mark
    expect(meta(sim).delveMarks - marks0).toBe(1 + DESCENT_TUNING.eliteMarks.normal);
    expect(meta(sim).delveDeepest).toBe(run.floors.length);
    const unlocks = eventsOf(takeEvents(sim), 'delveUnlock').map((e) => e.unlockId);
    expect(unlocks).toContain('first_light');
    expect(sim.delveUnlocks).toEqual(expect.arrayContaining(['kindling', 'first_light']));
  });
});

describe('Candles', () => {
  it('the first death spends a Candle and respawns at half; the next ends the descent', () => {
    const sim = makeSim();
    const run = enter(sim);
    takeEvents(sim);
    die(sim);
    expect(sim.player.dead).toBe(false);
    expect(run.candles[sim.playerId]).toBe(0);
    expect(run.candlesSpent[sim.playerId]).toBe(1);
    expect(sim.player.hp).toBe(Math.max(1, Math.round(sim.player.maxHp * 0.5)));
    expect(eventsOf(takeEvents(sim), 'delveCandleSpent')[0]?.candlesLeft).toBe(0);
    die(sim);
    expect(run.partyKey).toBeNull();
    const failed = eventsOf(takeEvents(sim), 'delveFailed')[0];
    expect(failed.floorIndex).toBe(0);
    expect(failed.floorCount).toBe(RELIQUARY.floorSchedule.normal.length);
    expect(meta(sim).delveBoons).toBeNull();
  });

  it('Spare Candle adds one (two at most) and Last Light makes a Candle respawn full', () => {
    const sim = makeSim();
    const run = enter(sim);
    const pid = sim.playerId;
    offer(run, pid, ['vot_spare_candle', 'vot_keen_flame', 'vot_iron_wick']);
    sim.delveVotivePick('vot_spare_candle');
    expect(run.candles[pid]).toBe(2);
    offer(run, pid, ['vot_last_light', 'vot_keen_flame', 'vot_iron_wick']);
    sim.delveVotivePick('vot_last_light');
    expect(run.candles[pid]).toBe(DESCENT_TUNING.maxCandles);
    die(sim);
    expect(sim.player.hp).toBe(sim.player.maxHp);
  });

  it('a Votive survives a Candle respawn (the respawn re-bakes stats through playerMods)', () => {
    const sim = makeSim();
    const run = enter(sim);
    offer(run, sim.playerId, ['vot_tallow_skin', 'vot_keen_flame', 'vot_iron_wick']);
    sim.delveVotivePick('vot_tallow_skin');
    const boosted = sim.player.maxHp;
    die(sim);
    expect(sim.player.maxHp).toBe(boosted);
  });
});

describe('settlement and abandon', () => {
  function reachEliteCleared(sim: Sim, run: DelveRun): void {
    for (let i = 0; i < 2; i++) {
      clearFloor(sim, run);
      descend(sim, run);
    }
    clearFloor(sim, run);
  }

  it('a wipe after the elite pays the banked Marks once, spending one daily-window slot', () => {
    const sim = makeSim();
    const run = enter(sim);
    reachEliteCleared(sim, run);
    const m = meta(sim);
    const marks0 = m.delveMarks;
    run.candles[sim.playerId] = 0;
    die(sim);
    expect(m.delveMarks - marks0).toBe(DESCENT_TUNING.eliteMarks.normal);
    expect(m.delveDaily.markClears).toBe(1);
  });

  it('pays nothing for the banked Marks once the daily window is spent', () => {
    const sim = makeSim();
    const run = enter(sim);
    reachEliteCleared(sim, run);
    const m = meta(sim);
    m.delveDaily = {
      date: sim.resetDay,
      firstClearXp: new Set(),
      markClears: DELVE_DAILY_FULL_CLEARS,
    };
    const marks0 = m.delveMarks;
    run.candles[sim.playerId] = 0;
    die(sim);
    expect(m.delveMarks).toBe(marks0);
  });

  it('Abandon settles, drops the Votives and frees a solo run', () => {
    const sim = makeSim();
    const run = enter(sim);
    offer(run, sim.playerId, ['vot_tallow_skin', 'vot_keen_flame', 'vot_iron_wick']);
    sim.delveVotivePick('vot_tallow_skin');
    const boosted = sim.player.maxHp;
    sim.leaveDelve();
    expect(run.partyKey).toBeNull();
    expect(meta(sim).delveBoons).toBeNull();
    expect(sim.player.maxHp).toBeLessThan(boosted);
  });

  it('the once-a-second sweep drops a boon pointer whose run no longer holds the player', () => {
    const sim = makeSim();
    const run = enter(sim);
    offer(run, sim.playerId, ['vot_tallow_skin', 'vot_keen_flame', 'vot_iron_wick']);
    sim.delveVotivePick('vot_tallow_skin');
    // Yank the player out of the band without any exit path running.
    const door = RELIQUARY.doorPos;
    sim.player.pos = { x: door.x, y: 0, z: door.z };
    sim.player.prevPos = { ...sim.player.pos };
    (sim as any).rebucket(sim.player);
    for (let i = 0; i < 21; i++) sim.tick();
    expect(meta(sim).delveBoons).toBeNull();
    expect(run.boons[sim.playerId]).toBeDefined(); // the run keeps its record
  });
});

describe('Votives, Resonance and Omens', () => {
  it('leans offers toward the Vow the player has chosen (one card from it when one is left)', () => {
    const sim = makeSim();
    const run = enter(sim);
    const pid = sim.playerId;
    offer(run, pid, ['vot_tallow_skin', 'vot_keen_flame', 'vot_mending_wax']);
    sim.delveVotivePick('vot_tallow_skin');
    for (let floor = 0; floor < 4; floor++) {
      run.boons[pid].offers = [];
      queueVotiveOffer((sim as any).ctx, run, pid, floor);
      const choices = run.boons[pid].offers[0].choices;
      expect(choices.some((id: string) => DELVE_VOTIVES[id].vow === 'ward')).toBe(true);
    }
  });

  it('three Votives of one Vow wake its Resonance once (Ward: a Candle and the deed)', () => {
    const sim = makeSim();
    const run = enter(sim);
    const pid = sim.playerId;
    takeEvents(sim);
    for (const id of ['vot_tallow_skin', 'vot_iron_wick', 'vot_steady_flame']) {
      offer(run, pid, [id, 'vot_keen_flame', 'vot_mending_wax']);
      sim.delveVotivePick(id);
    }
    expect(run.boons[pid].resonance).toEqual(['ward']);
    expect(run.candles[pid]).toBe(2);
    expect(eventsOf(takeEvents(sim), 'delveResonance').filter((e) => e.pid === pid).length).toBe(1);
    expect(meta(sim).deedsEarned.has('dlv_resonance')).toBe(true);
    offer(run, pid, ['vot_warded_vigil', 'vot_keen_flame', 'vot_mending_wax']);
    sim.delveVotivePick('vot_warded_vigil');
    expect(run.boons[pid].resonance).toEqual(['ward']);
  });

  it('Rekindle needs the Kindling rung, then replaces the offer once', () => {
    const fresh = makeSim();
    const run = enter(fresh);
    offer(run, fresh.playerId, ['vot_tallow_skin', 'vot_keen_flame', 'vot_mending_wax']);
    fresh.delveVotiveReroll();
    expect(run.boons[fresh.playerId].offers[0].choices).toEqual([
      'vot_tallow_skin',
      'vot_keen_flame',
      'vot_mending_wax',
    ]);

    const vet = makeSim();
    vet.setPlayerLevel(10);
    meta(vet).delveDeepest = 3;
    const run2 = enter(vet);
    expect(run2.boons[vet.playerId].rerolls).toBe(1);
    const before = ['vot_tallow_skin', 'vot_keen_flame', 'vot_mending_wax'];
    offer(run2, vet.playerId, before);
    vet.delveVotiveReroll();
    const after = run2.boons[vet.playerId].offers[0].choices;
    expect(after.some((id) => before.includes(id))).toBe(false);
    expect(run2.boons[vet.playerId].rerolls).toBe(0);
  });

  it('the shrine offers Omens after First Light; an Omen curses now and pays at the finish', () => {
    const sim = makeSim();
    meta(sim).delveClears['collapsed_reliquary:normal'] = 1;
    const run = enter(sim, 'collapsed_reliquary', 'normal', 20);
    const pid = sim.playerId;
    for (let i = 0; i < 3; i++) {
      clearFloor(sim, run);
      descend(sim, run);
    }
    const shrineId = run.objectIds.find((id) => run.objectState[id].kind === 'descent_shrine')!;
    const shrine = sim.entities.get(shrineId)!;
    sim.player.pos = { ...shrine.pos };
    sim.player.prevPos = { ...shrine.pos };
    sim.delveInteract(shrineId);
    const choices = run.boons[pid].shrine!;
    expect(choices[0]).toBe('rest');
    expect(choices.length).toBe(1 + DESCENT_TUNING.shrineOmenChoices);
    const hp0 = sim.player.maxHp;
    run.boons[pid].shrine = ['rest', 'omen_thin_blood'];
    sim.delveShrineChoose('omen_thin_blood');
    expect(run.boons[pid].omen).toBe('omen_thin_blood');
    expect(sim.player.maxHp).toBeLessThan(hp0);
    while (run.floorIndex < run.floors.length - 1) {
      clearFloor(sim, run);
      descend(sim, run);
    }
    const marks0 = meta(sim).delveMarks;
    grantDelveRewards((sim as any).ctx, run);
    // base 1 + elite 1 + omen 2, all inside the daily window
    expect(meta(sim).delveMarks - marks0).toBe(1 + DESCENT_TUNING.eliteMarks.normal + 2);
    expect(meta(sim).deedsEarned.has('dlv_omen_finish')).toBe(true);
  });

  it('Snuffed Wick puts out every Candle', () => {
    const sim = makeSim();
    const run = enter(sim);
    run.boons[sim.playerId].shrine = ['rest', 'omen_snuffed_wick'];
    sim.delveShrineChoose('omen_snuffed_wick');
    expect(run.candles[sim.playerId]).toBe(0);
  });

  it('rebuilds the cached modifiers when talents or gear replace the base', () => {
    const sim = makeSim();
    const run = enter(sim);
    offer(run, sim.playerId, ['vot_keen_flame', 'vot_tallow_skin', 'vot_iron_wick']);
    sim.delveVotivePick('vot_keen_flame');
    const m = meta(sim);
    const first = (sim as any).playerMods(m);
    expect((sim as any).playerMods(m)).toBe(first); // cached
    m.talentMods = {
      ...m.talentMods,
      stats: { ...m.talentMods.stats, crit: m.talentMods.stats.crit + 0.01 },
    };
    const second = (sim as any).playerMods(m);
    expect(second).not.toBe(first);
    expect(second.stats.crit).toBeCloseTo(m.talentMods.stats.crit + 0.03);
  });

  it('Ember Tithe heals the attacker for a share of damage dealt to a mob', () => {
    const sim = makeSim();
    const run = enter(sim);
    offer(run, sim.playerId, ['vot_ember_tithe', 'vot_keen_flame', 'vot_tallow_skin']);
    sim.delveVotivePick('vot_ember_tithe');
    const mob = sim.entities.get(run.mobIds[0])!;
    sim.player.hp = 10;
    (sim as any).dealDamage(sim.player, mob, 50, false, 'physical', null, 'hit', true);
    expect(sim.player.hp).toBe(10 + Math.round(50 * 0.06));
  });
});

describe('the unlock ladder and persistence', () => {
  it('derives every rung from deepest-descent and clear counts', () => {
    expect(descentUnlocksFor({ delveDeepest: 0, delveClears: {} })).toEqual([]);
    expect(descentUnlocksFor({ delveDeepest: 3, delveClears: {} })).toEqual(['kindling']);
    expect(
      descentUnlocksFor({ delveDeepest: 0, delveClears: { 'collapsed_reliquary:normal': 1 } }),
    ).toEqual(['kindling', 'first_light']);
    expect(
      descentUnlocksFor({
        delveDeepest: 7,
        delveClears: { 'collapsed_reliquary:normal': 4, 'drowned_litany:heroic': 1 },
      }),
    ).toEqual(['kindling', 'first_light', 'candlewatch', 'hallowed_ground']);
  });

  it('Candlewatch starts every descent with a Tallow offer', () => {
    const sim = makeSim();
    meta(sim).delveClears['collapsed_reliquary:normal'] = 5;
    const run = enter(sim);
    expect(run.boons[sim.playerId].offers[0]?.tier).toBe('tallow');
  });

  it('saves the deepest descent only when set, and loads it hardened', () => {
    const sim = new Sim({ seed: 7, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Delver');
    expect(sim.serializeCharacter(pid)?.delveDeepest).toBeUndefined();
    (sim as any).players.get(pid).delveDeepest = 4;
    const saved = sim.serializeCharacter(pid)!;
    expect(saved.delveDeepest).toBe(4);
    const sim2 = new Sim({ seed: 7, playerClass: 'warrior', noPlayer: true });
    const pid2 = sim2.addPlayer('warrior', 'Delver', { state: saved });
    expect((sim2 as any).players.get(pid2).delveDeepest).toBe(4);
    expect(sanitizeDelveDeepest(Number.NaN)).toBe(0);
    expect(sanitizeDelveDeepest(-5)).toBe(0);
    expect(sanitizeDelveDeepest(1e9)).toBe(64);
    expect(sanitizeDelveDeepest('3')).toBe(0);
  });

  it('stageDelveFloors keeps a hand-staged chain self-consistent', () => {
    const sim = makeSim();
    const run = enter(sim);
    stageDelveFloors(run, ['reliquary_bell_niche', 'reliquary_finale']);
    expect(run.floors.map((f) => f.kind)).toEqual(['combat', 'finale']);
    expect(run.modules).toEqual(['reliquary_bell_niche', 'reliquary_finale']);
  });
});

describe('review regressions', () => {
  it('an Omen applies its stat curse even after the boon cache was rebuilt on a tick', () => {
    const sim = makeSim();
    const run = enter(sim);
    run.boons[sim.playerId].shrine = ['rest', 'omen_thin_blood'];
    sim.tick(); // playerMods rebuilds its cache at the current rev
    const hp0 = sim.player.maxHp;
    sim.delveShrineChoose('omen_thin_blood');
    expect(sim.player.maxHp).toBeLessThan(hp0);
  });

  it('a recalc from a stripped aura keeps the Votives (playerMods, not raw talents)', () => {
    const sim = makeSim();
    const run = enter(sim);
    offer(run, sim.playerId, ['vot_tallow_skin', 'vot_keen_flame', 'vot_iron_wick']);
    sim.delveVotivePick('vot_tallow_skin');
    const boosted = sim.player.maxHp;
    (sim as any).recalcPlayer(sim.player);
    expect(sim.player.maxHp).toBe(boosted);
  });

  it('keeps the pre-staged bay still when the bay before it is re-staged (Litany rooms differ in depth)', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const sim = makeSim(seed);
      const run = enter(sim, 'drowned_litany');
      for (let i = 0; i < run.floors.length - 1; i++) {
        const nextBay = (run.floorIndex + 1) % 2;
        const before = delveModuleZOffset(run.modules, nextBay);
        stageAdvance(run);
        expect(delveModuleZOffset(run.modules, run.moduleIndex)).toBe(before);
      }
    }
  });

  it('freeing a run settles every member who never settled (an idle timeout after the elite)', () => {
    const sim = makeSim();
    const run = enter(sim);
    run.eliteMarks[sim.playerId] = 1;
    const marks0 = meta(sim).delveMarks;
    freeDelveRun((sim as any).ctx, run);
    expect(meta(sim).delveMarks - marks0).toBe(1);
  });

  it('elite Marks pay once, and a later finish still pays the other finish extras', () => {
    const sim = makeSim();
    const run = enter(sim);
    const pid = sim.playerId;
    run.eliteMarks[pid] = 1;
    run.boons[pid].votives = ['vot_gilded_wick'];
    run.boons[pid].special = { finishMarks: 1 };
    settleDescentForPlayer((sim as any).ctx, run, pid);
    const afterSettle = meta(sim).delveMarks;
    grantDescentFinish((sim as any).ctx, run, meta(sim), pid, { xp: 0, copper: 0 });
    // the Gilded Wick Mark lands; the elite Mark does not pay twice
    expect(meta(sim).delveMarks - afterSettle).toBe(1);
    grantDescentFinish((sim as any).ctx, run, meta(sim), pid, { xp: 0, copper: 0 });
    expect(meta(sim).delveMarks - afterSettle).toBe(1);
  });

  it('re-attaches a lost boon pointer for a player the run still holds', () => {
    const sim = makeSim();
    const run = enter(sim);
    offer(run, sim.playerId, ['vot_tallow_skin', 'vot_keen_flame', 'vot_iron_wick']);
    sim.delveVotivePick('vot_tallow_skin');
    meta(sim).delveBoons = null; // a reconnect rebuilds PlayerMeta
    for (let i = 0; i < 21; i++) sim.tick();
    expect(meta(sim).delveBoons).toBe(run.boons[sim.playerId]);
  });
});

/** Advance the bookkeeping exactly as advanceDelveModule does, without combat. */
function stageAdvance(run: DelveRun): void {
  run.floorIndex += 1;
  run.moduleIndex = run.floorIndex % 2;
  run.modules = delveBayWindow(run.floors, run.floorIndex);
}
