// King of the Hill's idle rule (src/sim/pvp/hill_idle.ts): 300 seconds without
// an interaction makes a player idle; an idle player keeps the hill and its
// Honor, stops counting only while an active rival stands inside, and counts
// again once the rival is gone. An idle stealther shows a plume every 30 s.
import { describe, expect, it } from 'vitest';
import { BUILTIN_WORLD } from '../src/sim/data';
import { HILL_CAPTURE_SECONDS, spawnHillNow } from '../src/sim/pvp';
import {
  HILL_IDLE_SECONDS,
  HILL_PLUME_SECONDS,
  hillContestCounts,
  hillPlayerIdle,
} from '../src/sim/pvp/hill_idle';
import { Sim } from '../src/sim/sim';
import { noteChatLine } from '../src/sim/social/chat_activity';
import { DT, type Entity, type WorldContent } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';

const SEED = 7;
const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };

function ent(sim: Sim, pid: number): Entity {
  return sim.entities.get(pid)!;
}
function put(sim: Sim, pid: number, inside: boolean, dx = 0): void {
  const hill = sim.hillState.active!;
  const x = inside ? hill.x + dx : hill.x + hill.radius + 5 + dx;
  const e = ent(sim, pid);
  e.pos = { x, y: groundHeight(x, hill.z, SEED), z: hill.z };
  e.prevPos = { ...e.pos };
}
function rig(names: string[]): { sim: Sim; pids: number[] } {
  const sim = new Sim({ seed: SEED, playerClass: 'rogue', noPlayer: true, world: WORLD });
  sim.resetDay = '2026-07-08';
  const pids = names.map((name, i) => {
    const pid = sim.addPlayer('rogue', name, { autoEquip: true, characterId: 1000 + i });
    sim.setPlayerLevel(20, pid);
    // Nobody dies here: the rule under test is the headcount.
    ent(sim, pid).maxHp = 1e6;
    ent(sim, pid).hp = 1e6;
    return pid;
  });
  expect(spawnHillNow(sim.ctx, 'drakelands')).not.toBeNull();
  pids.forEach((pid, i) => {
    put(sim, pid, false, i);
  });
  sim.tick();
  return { sim, pids };
}
/** Run `seconds`, keeping the named players active on every tick. */
function run(sim: Sim, seconds: number, active: number[] = []): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    for (const pid of active) sim.meta(pid)!.lastActiveTick = sim.tickCount;
    sim.tick();
  }
}
function goIdle(sim: Sim, pid: number): void {
  sim.meta(pid)!.lastActiveTick = sim.tickCount - HILL_IDLE_SECONDS / DT;
  sim.meta(pid)!.lastChatTick = undefined;
}
function stealth(sim: Sim, pid: number): void {
  const e = ent(sim, pid);
  e.auras.push({
    id: 'stealth',
    name: 'Stealth',
    kind: 'stealth',
    remaining: 9999,
    duration: 9999,
    value: 1,
    sourceId: pid,
  } as Entity['auras'][number]);
  e.stealthed = true;
}
/** Aleph holds the hill alone and has just gone idle. */
function idleHolder(names: string[]) {
  const r = rig(names);
  put(r.sim, r.pids[0], true);
  run(r.sim, HILL_CAPTURE_SECONDS + 1);
  expect(r.sim.hillInfoFor(r.pids[0])!.holder).toBe('you');
  goIdle(r.sim, r.pids[0]);
  return r;
}

describe('the pure rule', () => {
  it('turns idle at exactly 300 seconds, on the later of the two clocks', () => {
    const ticks = HILL_IDLE_SECONDS / DT;
    expect(HILL_IDLE_SECONDS).toBe(300);
    expect(hillPlayerIdle(ticks - 1, { lastActiveTick: 0 })).toBe(false);
    expect(hillPlayerIdle(ticks, { lastActiveTick: 0 })).toBe(true);
    expect(hillPlayerIdle(ticks, { lastActiveTick: 0, lastChatTick: 1 })).toBe(false);
  });

  it('leaves an idle player out only while another group has an active player', () => {
    const inside = new Map([
      [1, 'party:1'],
      [2, 'party:1'],
      [3, 'solo:3'],
    ]);
    const counts = (idle: number[]) => Object.fromEntries(hillContestCounts(inside, new Set(idle)));
    expect(counts([])).toEqual({ 'party:1': 2, 'solo:3': 1 });
    // The 2v1 with one idle plays as a 1v1.
    expect(counts([2])).toEqual({ 'party:1': 1, 'solo:3': 1 });
    expect(counts([1, 2])).toEqual({ 'solo:3': 1 });
    // The idle visitor drops out against the active pair.
    expect(counts([3])).toEqual({ 'party:1': 2 });
    // Nobody active: everyone counts.
    expect(counts([1, 2, 3])).toEqual({ 'party:1': 2, 'solo:3': 1 });
  });
});

describe('holding while idle', () => {
  it('keeps the hill and keeps earning Honor with no rival inside', () => {
    const { sim, pids } = idleHolder(['Aleph']);
    const before = sim.meta(pids[0])!.honor;
    run(sim, 121);
    expect(sim.hillInfoFor(pids[0])).toMatchObject({ holder: 'you', holderCount: 1 });
    expect(sim.meta(pids[0])!.honor - before).toBe(18);
  });

  it('loses it to one active rival, then takes it back once they leave', () => {
    const { sim, pids } = idleHolder(['Aleph', 'Bet']);
    const [a, b] = pids;
    put(sim, b, true, 20);
    run(sim, HILL_CAPTURE_SECONDS - 2, [b]);
    expect(sim.hillInfoFor(a)!.holder).toBe('you');
    run(sim, 3, [b]);
    expect(sim.hillInfoFor(b)!.holder).toBe('you');
    expect(sim.hillInfoFor(a)!.holder).toBe('other');
    put(sim, b, false);
    run(sim, HILL_CAPTURE_SECONDS + 2, [b]);
    expect(sim.hillInfoFor(a)).toMatchObject({ holder: 'you', holderCount: 1 });
  });

  it('counts again the moment the player acts, so the rival only ties', () => {
    const { sim, pids } = idleHolder(['Aleph', 'Bet']);
    const [a, b] = pids;
    put(sim, b, true, 20);
    run(sim, 20, [b]);
    expect(sim.hillInfoFor(b)!.contest).toBeGreaterThan(15);
    run(sim, HILL_CAPTURE_SECONDS, [a, b]);
    expect(sim.hillInfoFor(a)!.holder).toBe('you');
    expect(sim.hillInfoFor(b)!.contestPaused).toBe(true);
  });

  it('plays a 2v1 as a 1v1 while one of the two is idle', () => {
    const { sim, pids } = idleHolder(['Aleph', 'Bet', 'Gimel']);
    const [a, b, c] = pids;
    sim.partyInvite(b, a);
    sim.partyAccept(b);
    put(sim, b, true, 5);
    put(sim, c, true, 20);
    goIdle(sim, a);
    run(sim, HILL_CAPTURE_SECONDS + 5, [b, c]);
    expect(sim.hillInfoFor(b)).toMatchObject({ holder: 'you', holderCount: 1, rivalCount: 1 });
    // The active one leaves too: the lone rival now takes it.
    put(sim, b, false);
    run(sim, HILL_CAPTURE_SECONDS + 2, [b, c]);
    expect(sim.hillInfoFor(c)!.holder).toBe('you');
  });

  it('pauses, not wipes, the capture clock of an idle player when a rival walks in', () => {
    const { sim, pids } = rig(['Aleph', 'Bet']);
    const [a, b] = pids;
    put(sim, a, true);
    goIdle(sim, a);
    run(sim, 20);
    put(sim, b, true, 20);
    run(sim, 5, [b]);
    put(sim, b, false);
    run(sim, 12, [b]);
    expect(sim.hillInfoFor(a)!.holder).toBe('you');
  });
});

describe('what counts as an interaction', () => {
  it('movement input, sim chat and the server chat boundary all do', () => {
    const { sim, pids } = rig(['Aleph']);
    const [a] = pids;
    const idle = () => hillPlayerIdle(sim.tickCount, sim.meta(a)!);
    goIdle(sim, a);
    expect(idle()).toBe(true);
    sim.meta(a)!.moveInput.forward = true;
    sim.tick();
    sim.meta(a)!.moveInput.forward = false;
    expect(idle()).toBe(false);
    goIdle(sim, a);
    sim.chat('still here', a);
    expect(idle()).toBe(false);
    goIdle(sim, a);
    expect(noteChatLine(sim, a, '  /g still here ')).toBe('/g still here');
    expect(idle()).toBe(false);
  });
});

describe('the stealth plume', () => {
  /** Seconds (from now) at which a new plume shows, over `seconds`. */
  function plumeTimes(sim: Sim, viewer: number, seconds: number, active: number[] = []): number[] {
    const seen = new Set<number>();
    const times: number[] = [];
    for (let s = 1; s <= seconds; s++) {
      run(sim, 1, active);
      for (const p of sim.hillInfoFor(viewer)!.plumes ?? []) {
        if (!seen.has(p.seq)) times.push(s);
        seen.add(p.seq);
      }
    }
    return times;
  }

  it('shows a rival the spot every 30 seconds, with nothing about the player', () => {
    const { sim, pids } = idleHolder(['Aleph', 'Bet']);
    const [a, b] = pids;
    stealth(sim, a);
    const times = plumeTimes(sim, b, 65, [b]);
    expect(HILL_PLUME_SECONDS).toBe(30);
    expect(times).toHaveLength(3);
    expect(times[1] - times[0]).toBe(30);
    expect(times[2] - times[1]).toBe(30);
    const at = ent(sim, a).pos;
    run(sim, 27, [b]);
    const plume = sim.hillInfoFor(b)!.plumes![0];
    expect(Object.keys(plume).sort()).toEqual(['seq', 'x', 'z']);
    expect(plume.x).toBeCloseTo(at.x, 1);
    expect(plume.z).toBeCloseTo(at.z, 1);
    expect(ent(sim, a).stealthed).toBe(true);
    // It fades from the readout.
    run(sim, 5, [b]);
    expect(sim.hillInfoFor(b)!.plumes).toBeUndefined();
  });

  it('never shows for an active stealther, a visible idler, or one outside', () => {
    const { sim, pids } = idleHolder(['Aleph', 'Bet']);
    const [a, b] = pids;
    expect(plumeTimes(sim, b, 35, [b])).toEqual([]);
    stealth(sim, a);
    expect(plumeTimes(sim, b, 35, [a, b])).toEqual([]);
    goIdle(sim, a);
    put(sim, a, false);
    expect(plumeTimes(sim, b, 35, [b])).toEqual([]);
  });
});
