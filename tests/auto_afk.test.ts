// Auto-AFK idle timer (src/sim/social/away.ts updateAutoAfk): 15 minutes with
// no action and no chat flags a player AFK; any later action clears an auto
// flag, and a typed /afk or /dnd is never touched. Unit arms drive the helper
// through a minimal fake SimContext; the Sim arms prove it runs in the real
// per-player tick loop.
import { describe, expect, it } from 'vitest';
import { BUILTIN_WORLD } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { AUTO_AFK_IDLE_SECONDS, AUTO_AFK_IDLE_TICKS, updateAutoAfk } from '../src/sim/social/away';
import type { SimEvent, WorldContent } from '../src/sim/types';

const LOG_ON = 'You are now Away From Keyboard: Away From Keyboard';
const LOG_OFF = 'You are no longer Away From Keyboard.';

function fakes(tickCount: number, lastActiveTick: number) {
  const events: SimEvent[] = [];
  const chatTokens = new Map<number, { tokens: number; at: number }>();
  const ctx = {
    tickCount,
    time: tickCount / 20,
    chatTokens,
    emit: (ev: SimEvent) => events.push(ev),
  } as any;
  const e = { afk: false, pos: { x: 0, z: 0 } } as any;
  const meta = { entityId: 7, away: null, lastActiveTick } as any;
  return { events, ctx, e, meta, chatTokens };
}

describe('auto-AFK timing', () => {
  it('is fifteen minutes of 20 Hz ticks', () => {
    expect(AUTO_AFK_IDLE_SECONDS).toBe(900);
    expect(AUTO_AFK_IDLE_TICKS).toBe(18000);
  });
});

describe('updateAutoAfk', () => {
  it('stays clear one tick short of the idle window', () => {
    const { ctx, e, meta, events } = fakes(100 + 17999, 100);
    updateAutoAfk(ctx, meta, e);
    expect(meta.away).toBe(null);
    expect(e.afk).toBe(false);
    expect(events).toHaveLength(0);
  });

  it('flags AFK at the idle window with the default message and notice', () => {
    const { ctx, e, meta, events } = fakes(100 + 18000, 100);
    updateAutoAfk(ctx, meta, e);
    expect(meta.away).toEqual({ mode: 'afk', message: 'Away From Keyboard', autoTick: 100 });
    expect(e.afk).toBe(true);
    expect(events).toEqual([{ type: 'log', text: LOG_ON, color: '#ffd100', pid: 7 }]);
  });

  it('fires once, not every idle tick', () => {
    const { ctx, e, meta, events } = fakes(100 + 18000, 100);
    updateAutoAfk(ctx, meta, e);
    ctx.tickCount += 1;
    updateAutoAfk(ctx, meta, e);
    expect(events).toHaveLength(1);
    expect(meta.away?.mode).toBe('afk');
  });

  it('recent chat holds the flag off even with no action', () => {
    const { ctx, e, meta, events, chatTokens } = fakes(100 + 18000, 100);
    chatTokens.set(7, { tokens: 3, at: ctx.time - (AUTO_AFK_IDLE_SECONDS - 1) });
    updateAutoAfk(ctx, meta, e);
    expect(meta.away).toBe(null);
    expect(events).toHaveLength(0);
    // Once the last message is itself 15 minutes old, the flag fires.
    chatTokens.set(7, { tokens: 3, at: ctx.time - AUTO_AFK_IDLE_SECONDS });
    updateAutoAfk(ctx, meta, e);
    expect(meta.away?.mode).toBe('afk');
  });

  it('any later action (cast, attack, pet command) clears an auto flag', () => {
    const { ctx, e, meta, events } = fakes(100 + 18000, 100);
    updateAutoAfk(ctx, meta, e);
    ctx.tickCount += 5;
    meta.lastActiveTick = ctx.tickCount; // e.g. casting_lifecycle stamps a cast
    updateAutoAfk(ctx, meta, e);
    expect(meta.away).toBe(null);
    expect(e.afk).toBe(false);
    expect(events.map((ev: any) => ev.text)).toEqual([LOG_ON, LOG_OFF]);
  });

  it('never overrides or clears a typed /afk', () => {
    const { ctx, e, meta, events } = fakes(100 + 18000, 100);
    meta.away = { mode: 'afk', message: 'lunch' };
    e.afk = true;
    updateAutoAfk(ctx, meta, e);
    meta.lastActiveTick = ctx.tickCount + 1;
    ctx.tickCount += 2;
    updateAutoAfk(ctx, meta, e);
    expect(meta.away).toEqual({ mode: 'afk', message: 'lunch' });
    expect(events).toHaveLength(0);
  });

  it('never overrides Do Not Disturb', () => {
    const { ctx, e, meta, events } = fakes(100 + 18000, 100);
    meta.away = { mode: 'dnd', message: 'raiding' };
    updateAutoAfk(ctx, meta, e);
    expect(meta.away).toEqual({ mode: 'dnd', message: 'raiding' });
    expect(e.afk).toBe(false);
    expect(events).toHaveLength(0);
  });
});

const BARE_WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };

function idleSim() {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true, world: BARE_WORLD });
  const pid = sim.addPlayer('warrior', 'Idler');
  sim.tick();
  const meta = sim.meta(pid)!;
  // Back-date the last action instead of ticking 18000 times.
  meta.lastActiveTick = sim.tickCount - AUTO_AFK_IDLE_TICKS + 1;
  return { sim, pid, meta };
}

function logs(events: SimEvent[], pid: number): string[] {
  return events
    .filter((ev): ev is Extract<SimEvent, { type: 'log' }> => ev.type === 'log' && ev.pid === pid)
    .map((ev) => ev.text);
}

describe('auto-AFK in the Sim tick loop', () => {
  it('an idle player goes AFK on the tick the window closes, and the nameplate bit follows', () => {
    const { sim, pid, meta } = idleSim();
    const ev = sim.tick();
    expect(logs(ev, pid)).toContain(LOG_ON);
    expect(meta.away?.mode).toBe('afk');
    expect(sim.entities.get(pid)!.afk).toBe(true);
  });

  it('moving brings an auto-AFK player back', () => {
    const { sim, pid, meta } = idleSim();
    sim.tick();
    meta.moveInput.forward = true;
    const ev = sim.tick();
    expect(logs(ev, pid)).toContain(LOG_OFF);
    expect(meta.away).toBe(null);
    expect(sim.entities.get(pid)!.afk).toBe(false);
  });

  it('chatting resets the idle clock without touching lastActiveTick', () => {
    const { sim, pid, meta } = idleSim();
    const before = meta.lastActiveTick;
    sim.chat('still here', pid);
    const ev = sim.tick();
    expect(logs(ev, pid)).not.toContain(LOG_ON);
    expect(meta.away).toBe(null);
    expect(meta.lastActiveTick).toBe(before);
  });
});
