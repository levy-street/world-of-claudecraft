import { describe, expect, it } from 'vitest';
import { gainDoom, resolveSentence } from '../src/sim/combat/affliction';
import { DELVES } from '../src/sim/data';
import { votiveRuntime } from '../src/sim/delves/votive_core';
import { BLAZING_PATH_AURA, clearVotiveAuras, echoCount } from '../src/sim/delves/votive_effects';
import { setAbyssalPressure } from '../src/sim/endless_descent';
import { Sim } from '../src/sim/sim';
import type { Entity, SimEvent } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import { heldVotivesView } from '../src/ui/hud/delve/descent_view';
import { VotiveTally } from '../src/ui/hud/delve/votive_tally';

const LIVE = {
  luck: 1,
  floors: 0,
  eliteKills: 0,
  candles: 1,
  candlesSpent: 0,
  stride: 0,
  pressure: 0,
  vowCards: {},
  resonance: {},
};

/** A mage on a fight floor with these Pacts, one mob parked `yards` away, asleep. */
function onFightFloor(pacts: string[], yards: number): { sim: Sim; mob: Entity } {
  const sim = new Sim({ seed: 11, playerClass: 'mage', autoEquip: true });
  sim.setPlayerLevel(20);
  const { x, z } = DELVES.collapsed_reliquary.doorPos;
  sim.player.pos = { x, y: terrainHeight(x, z, 11), z };
  sim.player.prevPos = { ...sim.player.pos };
  sim.enterDelveWithMode('collapsed_reliquary', 'rank_C', 'descent');
  const run = sim.delveRunForPlayer(sim.playerId);
  if (!run) throw new Error('no run');
  const b = run.boons[sim.playerId];
  for (const id of pacts) {
    b.offers = [{ floorIndex: 0, tier: 's', choices: [id] }];
    sim.delveVotivePick(id);
  }
  b.offers = [];
  for (let i = 0; i < 40 && !run.exitPortalOpen; i++) sim.tick();
  (sim as unknown as { advanceDelveModule(r: typeof run): void }).advanceDelveModule(run);
  const mobs = run.mobIds.flatMap((id) => sim.entities.get(id) ?? []);
  const mob = mobs[0];
  if (!mob) throw new Error('no mob on the fight floor');
  for (const m of mobs) {
    m.aiState = 'idle';
    m.pos = { ...m.pos, z: sim.player.pos.z + (m === mob ? yards : 60) };
    m.prevPos = { ...m.pos };
    m.pos.x = m.prevPos.x = sim.player.pos.x;
    sim.ctx.rebucket(m);
  }
  sim.player.inCombat = false;
  return { sim, mob };
}

describe('Blazing Path', () => {
  it('burns a nearby enemy while the player stands still, out of combat', () => {
    const { sim, mob } = onFightFloor(['vot_blazing_path'], 3);
    const events: SimEvent[] = [];
    for (let i = 0; i < 40; i++) events.push(...sim.tick());
    const burns = events.filter(
      (e) => e.type === 'damage' && e.targetId === mob.id && e.votive === 'vot_blazing_path',
    );
    expect(burns.length).toBeGreaterThan(0);
  });

  it('marks its holder for the trail, and the mark leaves with the Pacts', () => {
    const { sim } = onFightFloor(['vot_blazing_path'], 50);
    for (let i = 0; i < 25; i++) sim.tick();
    const lit = () => sim.player.auras.some((a) => a.id === BLAZING_PATH_AURA);
    expect(lit()).toBe(true);
    clearVotiveAuras(sim.player);
    expect(lit()).toBe(false);
    const plain = onFightFloor(['vot_whetted_wick'], 50).sim;
    for (let i = 0; i < 25; i++) plain.tick();
    expect(plain.player.auras.some((a) => a.id === BLAZING_PATH_AURA)).toBe(false);
  });
});

describe('echo Pacts past 100%', () => {
  it('turn every full 100% into a sure echo and roll the rest', () => {
    expect([echoCount(0.5, 0.49), echoCount(0.5, 0.5)]).toEqual([1, 0]);
    expect([echoCount(1, 0), echoCount(1, 0.99)]).toEqual([1, 1]);
    expect([echoCount(1.5, 0.49), echoCount(1.5, 0.5)]).toEqual([2, 1]);
    expect(echoCount(0.2 * 5, 0.99)).toBe(1);
  });

  it('deal the third Fiz Echo copy', () => {
    const { sim, mob } = onFightFloor(['vot_echo_flame', 'vot_echo_flame', 'vot_echo_flame'], 20);
    mob.maxHp = mob.hp = 1e6;
    const dealt: number[] = [];
    for (let i = 0; i < 200; i++) {
      sim.ctx.dealDamage(sim.player, mob, 100, false, 'fire', 'Fireball', 'hit', true);
      const events = sim.drainEvents().filter((e) => e.type === 'damage' && e.targetId === mob.id);
      const hit = events.find((e) => e.type === 'damage' && !e.votive);
      const echo = events.find((e) => e.type === 'damage' && e.votive === 'vot_echo_flame');
      if (hit?.type !== 'damage' || echo?.type !== 'damage') throw new Error('no echo');
      dealt.push(Math.round((echo.amount / hit.amount) * 2));
    }
    expect([...new Set(dealt)].sort()).toEqual([1, 2]);
    expect(dealt.filter((n) => n === 2).length / dealt.length).toBeCloseTo(0.5, 0);
  });
});

describe('the held Pact list', () => {
  it('runs best tier first, then most copies, then pick order', () => {
    const view = heldVotivesView(
      [
        'vot_keen_flame',
        'vot_crown_of_cinders',
        'vot_whetted_wick',
        'vot_whetted_wick',
        'vot_wildfire_wax',
        'vot_wildfire_wax',
        'vot_wildfire_wax',
        'vot_blazing_path',
      ],
      [],
      LIVE,
    );
    expect(view.votives.map((v) => v.id)).toEqual([
      'vot_wildfire_wax',
      'vot_crown_of_cinders',
      'vot_blazing_path',
      'vot_whetted_wick',
      'vot_keen_flame',
    ]);
  });
});

describe('the Pact damage share', () => {
  it("does not count a Pact hit's bonus on top of the hit itself", () => {
    const tally = new VotiveTally();
    tally.sync(1);
    const hit = (amount: number, extra: object) =>
      tally.onDamage(
        { type: 'damage', sourceId: 1, targetId: 2, amount, ...extra } as Extract<
          SimEvent,
          { type: 'damage' }
        >,
        1,
      );
    hit(500, {});
    hit(500, { votive: 'vot_echo_flame', votiveBonus: 200 });
    expect(tally.share()).toBeCloseTo(0.5);
  });
});

describe('Inferno Heart', () => {
  it('gives an all-in warlock spell back its share of what it spent', () => {
    for (const [copies, back] of [
      [0, 0],
      [1, 15],
      [2, 28],
    ]) {
      const sim = new Sim({ seed: 11, playerClass: 'warlock', autoEquip: false });
      sim.setPlayerLevel(20);
      sim.setSpec('affliction');
      const mob = { ...sim.player, id: 9_001, kind: 'mob', templateId: 'forest_wolf' } as Entity;
      mob.auras = [];
      mob.hp = mob.maxHp = 1e6;
      sim.entities.set(mob.id, mob);
      const meta = sim.players.get(sim.playerId);
      if (!meta) throw new Error('no meta');
      const costCut = 1 - 0.85 ** copies;
      meta.delveBoons = { votives: [], resonance: [], special: { costCut } } as never;
      gainDoom(sim.ctx, sim.player, 100);
      resolveSentence(sim.ctx, sim.player, mob, 'Sentence');
      const left = sim.player.auras.find((a) => a.kind === 'affliction_doom')?.stacks ?? 0;
      expect(left).toBe(back);
      expect(mob.hp).toBeLessThan(mob.maxHp);
    }
  });
});

describe('Abyssal Pressure on Pact shields', () => {
  it('thins them by a tenth a stack, to half at most, and leaves one-hit wards whole', () => {
    for (const [endless, share] of [
      [0, 1],
      [5, 0.9],
      [15, 0.7],
      [60, 0.5],
    ]) {
      const { sim } = onFightFloor(['vot_renewing_bulwark', 'vot_unbroken_vigil'], 50);
      const run = sim.delveRunForPlayer(sim.playerId);
      if (!run) throw new Error('no run');
      clearVotiveAuras(sim.player);
      votiveRuntime(run.boons[sim.playerId]).bulwarkAt = 0;
      votiveRuntime(run.boons[sim.playerId]).vigilAt = 0;
      setAbyssalPressure(run.boons, endless);
      for (let i = 0; i < 25; i++) sim.tick();
      const value = (id: string) => sim.player.auras.find((a) => a.id === id)?.value ?? 0;
      expect(value('votive_renewing_bulwark') / (sim.player.maxHp * 0.1)).toBeCloseTo(share, 1);
      expect(value('votive_unbroken_vigil')).toBe(sim.player.maxHp * 10);
    }
  });
});
