// A SET Shardpike is planted (src/sim/lance_trial.ts advanceLanceBrace): once the balance
// earns the set, the thrust window only counts down. The beam stops, a lean cannot fumble
// it, a slam cannot kick it, and the window still runs out. The bracing phase before the
// set is the control: the same push and the same slam still move it there.
import { describe, expect, it } from 'vitest';
import {
  LANCE_REST_SECONDS,
  LANCE_SET_SECONDS,
  LANCE_WINDOW_SECONDS,
} from '../src/sim/lance_balance_core';
import { advanceLanceBrace, shockLanceBraces } from '../src/sim/lance_trial';
import { Sim } from '../src/sim/sim';
import type { SimContext } from '../src/sim/sim_context';
import { DT, type Entity, type MoveInput } from '../src/sim/types';

const TICKS_PER_SECOND = Math.round(1 / DT);

/** Ticks a timer takes to reach `seconds`, accumulating DT exactly as the sim does. */
function ticksToReach(seconds: number): number {
  let t = 0;
  let n = 0;
  while (t < seconds) {
    t += DT;
    n++;
  }
  return n;
}

function move(over: Partial<MoveInput> = {}): MoveInput {
  return {
    forward: false,
    back: false,
    turnLeft: false,
    turnRight: false,
    strafeLeft: false,
    strafeRight: false,
    jump: false,
    dive: false,
    surface: false,
    ...over,
  } as MoveInput;
}

function braced() {
  const sim = new Sim({ seed: 91, playerClass: 'warrior', autoEquip: true });
  const ctx = (sim as unknown as { ctx: SimContext }).ctx;
  sim.player.onGround = true;
  sim.player.vx = 0;
  sim.player.vy = 0;
  sim.player.vz = 0;
  sim.addItem('skerrits_shardpike', 1, sim.playerId);
  sim.equipItem('skerrits_shardpike');
  sim.lanceBrace();
  const meta = sim.players.get(sim.playerId);
  if (!meta?.lance) throw new Error('Brace failed');
  return { sim, ctx, meta, p: sim.player };
}

describe('a set Shardpike is planted', () => {
  it('a lean toward the rail neither moves the beam nor fumbles the pike', () => {
    const h = braced();
    const session = h.meta.lance;
    if (!session) throw new Error('no session');
    session.phase = 'steadied';
    session.beam = { balance: 0.9, velocity: 2, t: 5 };
    for (let i = 0; i < 2 * TICKS_PER_SECOND; i++) {
      expect(advanceLanceBrace(h.ctx, h.p, move({ strafeRight: true }))).toBe(true);
    }
    expect(h.meta.lance?.phase).toBe('steadied');
    expect(h.meta.lance?.beam).toEqual({ balance: 0.9, velocity: 2, t: 5 });
    expect(h.meta.lanceRestUntil ?? 0).toBe(0);
  });

  it('a slam does not kick a set beam, but still kicks one that is bracing', () => {
    const h = braced();
    const session = h.meta.lance;
    if (!session) throw new Error('no session');
    const at = { x: h.p.pos.x + 3, z: h.p.pos.z };
    const before = { ...session.beam };
    shockLanceBraces(h.ctx, at.x, at.z, 6);
    expect(h.meta.lance?.beam.velocity).not.toBe(before.velocity);

    session.phase = 'steadied';
    const set = { ...session.beam };
    shockLanceBraces(h.ctx, at.x, at.z, 6);
    expect(h.meta.lance?.beam).toEqual(set);
  });

  it('the window still runs out and rests the pike', () => {
    const h = braced();
    const session = h.meta.lance;
    if (!session) throw new Error('no session');
    session.phase = 'steadied';
    const ticks = ticksToReach(LANCE_WINDOW_SECONDS);
    let endedAt = -1;
    for (let i = 1; i <= ticks + 2; i++) {
      advanceLanceBrace(h.ctx, h.p, move());
      if (!h.meta.lance) {
        endedAt = i;
        break;
      }
    }
    expect(endedAt).toBe(ticks);
    expect(h.meta.lanceRestUntil).toBeCloseTo(h.sim.time + LANCE_REST_SECONDS, 6);
  });

  it('end to end: the set tick opens the window and it lasts exactly as long as before', () => {
    // Drive a real brace from 'bracing', held at dead centre so it never fumbles, through the
    // set and out the far side. The set tick counts as the window's first tick (as it always
    // did), so the session ends LANCE_SET_SECONDS + LANCE_WINDOW_SECONDS after the brace.
    const h = braced();
    let setAt = -1;
    let endedAt = -1;
    const limit = Math.round((LANCE_SET_SECONDS + LANCE_WINDOW_SECONDS) * TICKS_PER_SECOND) + 5;
    for (let i = 1; i <= limit; i++) {
      const s = h.meta.lance;
      if (!s) break;
      if (s.phase === 'bracing') s.beam = { ...s.beam, balance: 0, velocity: 0 };
      advanceLanceBrace(h.ctx, h.p, move());
      if (setAt < 0 && h.meta.lance?.phase === 'steadied') setAt = i;
      if (!h.meta.lance) {
        endedAt = i;
        break;
      }
    }
    expect(setAt).toBe(ticksToReach(LANCE_SET_SECONDS));
    // Exact: counting the set tick twice (or not at all) moves this by one.
    expect(endedAt - setAt + 1).toBe(ticksToReach(LANCE_WINDOW_SECONDS));
  });

  it('the set and window lengths are the approved ones', () => {
    // The end-to-end test measures against these constants, so pin them to their numbers.
    expect(LANCE_SET_SECONDS).toBe(5);
    expect(LANCE_WINDOW_SECONDS).toBe(6);
  });

  const shoves: [string, (p: Entity, anchor: { x: number; z: number }) => void][] = [
    ['knocked into the air', (p) => (p.onGround = false)],
    ['carried by an outside velocity', (p) => (p.vx = 4)],
    ['dragged off the anchor', (p, a) => (p.pos = { ...p.pos, x: a.x + 1 })],
  ];
  for (const [how, shove] of shoves) {
    it(`a shove still breaks a set stance: ${how}`, () => {
      const h = braced();
      const session = h.meta.lance;
      if (!session) throw new Error('no session');
      session.phase = 'steadied';
      shove(h.p, { x: session.anchorX, z: session.anchorZ });
      expect(advanceLanceBrace(h.ctx, h.p, move())).toBe(false);
      expect(h.meta.lance).toBeUndefined();
      expect(h.meta.lanceRestUntil).toBeCloseTo(h.sim.time + LANCE_REST_SECONDS, 6);
    });
  }

  it('jumping out of a set stance is still a clean release with no rest', () => {
    const h = braced();
    const session = h.meta.lance;
    if (!session) throw new Error('no session');
    session.phase = 'steadied';
    expect(advanceLanceBrace(h.ctx, h.p, move({ jump: true }))).toBe(false);
    expect(h.meta.lance).toBeUndefined();
    expect(h.meta.lanceRestUntil ?? 0).toBe(0);
  });

  it('while still bracing, the same push walks the beam onto the rail', () => {
    const h = braced();
    let fumbled = false;
    for (let i = 0; i < 5 * TICKS_PER_SECOND; i++) {
      advanceLanceBrace(h.ctx, h.p, move({ strafeRight: true }));
      if (!h.meta.lance) {
        fumbled = true;
        break;
      }
    }
    expect(fumbled).toBe(true);
    expect(h.meta.lanceRestUntil ?? 0).toBeGreaterThan(0);
  });
});
