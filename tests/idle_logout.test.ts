// @vitest-environment happy-dom
// Idle logout (server/idle_logout.ts): 30 minutes without acting opens a 60
// second warning; only moving cancels it; when it runs out the session leaves
// like the Log Out button (clean leave, or the world-fight hold). Covers the
// pure step, the sweep against a fake server, the client wire parser and
// overlay, and the sim's movement-only clock (lastMoveTick).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../server/world_pvp_departure', () => ({ holdWorldFightSession: vi.fn(() => false) }));

import {
  IDLE_LOGOUT_IDLE_SECONDS,
  IDLE_LOGOUT_WARNING_SECONDS,
  idleLogoutSecondsLeft,
  idleLogoutStep,
  sweepIdleLogouts,
} from '../server/idle_logout';
import { holdWorldFightSession } from '../server/world_pvp_departure';
import { parseIdleLogoutNotice } from '../src/net/idle_logout_wire';
import { BUILTIN_WORLD } from '../src/sim/data';
import { advanceExclusiveMovement } from '../src/sim/player_movement_modes';
import { Sim } from '../src/sim/sim';
import { trackRealMovement } from '../src/sim/social/away';
import type { WorldContent } from '../src/sim/types';
import {
  applyIdleLogoutNotice,
  hideIdleLogoutOverlay,
  showIdleLogoutOverlay,
} from '../src/ui/idle_logout_overlay';

const IDLE = 36_000; // 30 min of 20 Hz ticks
const WARN = 1_200; // 60 s of 20 Hz ticks

describe('idle logout timing', () => {
  it('is 30 minutes idle and a 60 second warning', () => {
    expect(IDLE_LOGOUT_IDLE_SECONDS).toBe(1800);
    expect(IDLE_LOGOUT_WARNING_SECONDS).toBe(60);
  });
});

describe('idleLogoutStep', () => {
  it('warns exactly at 30 minutes idle, not a tick before', () => {
    expect(idleLogoutStep(100 + IDLE - 1, 100, undefined, null)).toBe('none');
    expect(idleLogoutStep(100 + IDLE, 100, undefined, null)).toBe('warn');
  });

  it('moving after the warning opened clears it', () => {
    expect(idleLogoutStep(5000, 10, 4001, 4000)).toBe('clear');
  });

  it('a move from before the warning does not clear it', () => {
    expect(idleLogoutStep(5000, 10, 4000, 4000)).toBe('none');
    expect(idleLogoutStep(5000, 10, undefined, 4000)).toBe('none');
  });

  it('a cast during the warning (lastActiveTick moves, lastMoveTick does not) still logs out', () => {
    expect(idleLogoutStep(4000 + WARN, 4500, 10, 4000)).toBe('out');
  });

  it('logs out exactly when the 60 seconds run out', () => {
    expect(idleLogoutStep(4000 + WARN - 1, 10, undefined, 4000)).toBe('none');
    expect(idleLogoutStep(4000 + WARN, 10, undefined, 4000)).toBe('out');
  });
});

function fakeServer() {
  const meta = { lastActiveTick: 0, lastMoveTick: undefined as number | undefined };
  const session = {
    pid: 1,
    name: 'Idler',
    left: false,
    linkdead: false,
    spectating: null,
    ws: { close: vi.fn() },
  } as any;
  const sent: unknown[] = [];
  const server = {
    sim: { tickCount: 0, meta: (pid: number) => (pid === 1 ? meta : null) },
    clients: new Map([[1, session]]),
    send: (_s: unknown, m: unknown) => sent.push(m),
    socketClosed: vi.fn(),
    leave: vi.fn(async () => {}),
  } as any;
  return { server, session, meta, sent };
}

describe('sweepIdleLogouts', () => {
  beforeEach(() => vi.mocked(holdWorldFightSession).mockReset().mockReturnValue(false));

  it('warns once, then logs out with a clean leave when nobody moves', () => {
    const { server, session, sent } = fakeServer();
    server.sim.tickCount = IDLE;
    sweepIdleLogouts(server);
    server.sim.tickCount += 1;
    sweepIdleLogouts(server);
    expect(sent).toEqual([{ t: 'idleLogout', phase: 'warn', seconds: 60 }]);
    server.sim.tickCount = IDLE + WARN;
    sweepIdleLogouts(server);
    expect(sent.at(-1)).toEqual({ t: 'idleLogout', phase: 'out' });
    expect(holdWorldFightSession).toHaveBeenCalledWith(server, session);
    expect(server.leave).toHaveBeenCalledWith(session, 'idle logout');
    // The server started this logout, so it also closes the transport.
    expect(session.ws.close).toHaveBeenCalledTimes(1);
  });

  it('a recent world fight holds the body instead of leaving', () => {
    const { server, session } = fakeServer();
    vi.mocked(holdWorldFightSession).mockReturnValue(true);
    server.sim.tickCount = IDLE;
    sweepIdleLogouts(server);
    server.sim.tickCount = IDLE + WARN;
    sweepIdleLogouts(server);
    expect(holdWorldFightSession).toHaveBeenCalledTimes(1);
    expect(server.leave).not.toHaveBeenCalled();
    expect(session.ws.close).not.toHaveBeenCalled(); // the hold path closes it itself
  });

  it('moving during the warning clears it and restarts the clock', () => {
    const { server, meta, sent } = fakeServer();
    server.sim.tickCount = IDLE;
    sweepIdleLogouts(server);
    meta.lastMoveTick = IDLE + 10;
    meta.lastActiveTick = IDLE + 10;
    server.sim.tickCount = IDLE + 11;
    sweepIdleLogouts(server);
    server.sim.tickCount = IDLE + WARN + 50;
    sweepIdleLogouts(server);
    expect(sent).toEqual([
      { t: 'idleLogout', phase: 'warn', seconds: 60 },
      { t: 'idleLogout', phase: 'clear' },
    ]);
    expect(server.leave).not.toHaveBeenCalled();
  });

  it('skips linkdead and departed sessions', () => {
    const { server, session, sent } = fakeServer();
    session.linkdead = true;
    server.sim.tickCount = IDLE + WARN * 3;
    sweepIdleLogouts(server);
    session.linkdead = false;
    session.left = true;
    sweepIdleLogouts(server);
    expect(sent).toEqual([]);
    expect(server.leave).not.toHaveBeenCalled();
  });

  it('a dropped socket pauses the warning and the resume resends only the time left', () => {
    const { server, session, sent } = fakeServer();
    server.sim.tickCount = IDLE;
    sweepIdleLogouts(server);
    session.linkdead = true;
    server.sim.tickCount = IDLE + 400; // 20 s later, still linkdead
    sweepIdleLogouts(server);
    session.linkdead = false;
    session.ws = { close: vi.fn() }; // resumed on a fresh socket
    server.sim.tickCount = IDLE + 401;
    sweepIdleLogouts(server);
    expect(sent).toEqual([
      { t: 'idleLogout', phase: 'warn', seconds: 60 },
      { t: 'idleLogout', phase: 'warn', seconds: 40 },
    ]);
    // Reconnecting did not restart the countdown: it still ends on the original deadline.
    server.sim.tickCount = IDLE + WARN;
    sweepIdleLogouts(server);
    expect(sent.at(-1)).toEqual({ t: 'idleLogout', phase: 'out' });
    expect(server.leave).toHaveBeenCalledTimes(1);
  });

  it('a spectating moderator is left alone and any open warning is closed', () => {
    const { server, session, sent } = fakeServer();
    server.sim.tickCount = IDLE;
    sweepIdleLogouts(server);
    session.spectating = { characterId: 9, name: 'Target' };
    server.sim.tickCount = IDLE + WARN * 2;
    sweepIdleLogouts(server);
    expect(sent).toEqual([
      { t: 'idleLogout', phase: 'warn', seconds: 60 },
      { t: 'idleLogout', phase: 'clear' },
    ]);
    expect(server.leave).not.toHaveBeenCalled();
  });
});

describe('idleLogoutSecondsLeft', () => {
  it('counts whole seconds down to zero, never below', () => {
    expect(idleLogoutSecondsLeft(100, 100)).toBe(60);
    expect(idleLogoutSecondsLeft(100 + 1, 100)).toBe(60);
    expect(idleLogoutSecondsLeft(100 + 20, 100)).toBe(59);
    expect(idleLogoutSecondsLeft(100 + WARN, 100)).toBe(0);
    expect(idleLogoutSecondsLeft(100 + WARN * 2, 100)).toBe(0);
  });
});

describe('parseIdleLogoutNotice', () => {
  it('accepts the three server frames', () => {
    expect(parseIdleLogoutNotice({ t: 'idleLogout', phase: 'warn', seconds: 60 })).toEqual({
      phase: 'warn',
      seconds: 60,
    });
    expect(parseIdleLogoutNotice({ t: 'idleLogout', phase: 'clear' })).toEqual({ phase: 'clear' });
    expect(parseIdleLogoutNotice({ t: 'idleLogout', phase: 'out' })).toEqual({ phase: 'out' });
  });

  it('rejects malformed frames', () => {
    expect(parseIdleLogoutNotice({ t: 'other', phase: 'out' })).toBeNull();
    expect(parseIdleLogoutNotice({ t: 'idleLogout', phase: 'bogus' })).toBeNull();
    expect(parseIdleLogoutNotice({ t: 'idleLogout', phase: 'warn' })).toBeNull();
    expect(parseIdleLogoutNotice({ t: 'idleLogout', phase: 'warn', seconds: -1 })).toBeNull();
    expect(
      parseIdleLogoutNotice({ t: 'idleLogout', phase: 'warn', seconds: Number.NaN }),
    ).toBeNull();
  });
});

describe('idle logout overlay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.replaceChildren();
  });
  afterEach(() => {
    hideIdleLogoutOverlay();
    vi.useRealTimers();
  });

  const overlay = () => document.getElementById('idle-logout-overlay');

  it('shows a non-blocking veil with no button and counts down', () => {
    showIdleLogoutOverlay(60);
    const el = overlay();
    expect(el).not.toBeNull();
    expect(el?.classList.contains('idle-logout-overlay')).toBe(true);
    expect(el?.querySelector('button')).toBeNull();
    expect(el?.textContent).toContain('60');
    vi.advanceTimersByTime(5_000);
    expect(el?.textContent).toContain('55');
  });

  it('routes warn, clear and out', () => {
    const logout = vi.fn();
    applyIdleLogoutNotice({ phase: 'warn', seconds: 60 }, logout);
    expect(overlay()).not.toBeNull();
    applyIdleLogoutNotice({ phase: 'clear' }, logout);
    expect(overlay()).toBeNull();
    expect(logout).not.toHaveBeenCalled();
    applyIdleLogoutNotice({ phase: 'out' }, logout);
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('a second warning replaces the first instead of stacking', () => {
    showIdleLogoutOverlay(60);
    showIdleLogoutOverlay(60);
    expect(document.querySelectorAll('#idle-logout-overlay')).toHaveLength(1);
  });
});

describe('the sim movement clock (lastMoveTick): real movement only', () => {
  const BARE: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };

  function walker() {
    const sim = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true, world: BARE });
    const pid = sim.addPlayer('warrior', 'Walker');
    const meta = sim.meta(pid);
    if (!meta) throw new Error('no meta');
    sim.tick();
    sim.tick();
    return { sim, meta };
  }

  it('walking stamps lastMoveTick; standing still does not', () => {
    const { sim, meta } = walker();
    expect(meta.lastMoveTick).toBeUndefined();
    meta.moveInput.forward = true;
    sim.tick(); // the step that travels
    sim.tick(); // the tick that sees the travel
    expect(meta.lastMoveTick).toBe(sim.tickCount - 1);
    meta.moveInput.forward = false;
    sim.tick(); // sees the last step taken with the key held
    const moved = meta.lastMoveTick;
    sim.tick();
    sim.tick();
    expect(meta.lastMoveTick).toBe(moved); // standing still stamps nothing more
  });

  it('turning on the spot is activity but not real movement', () => {
    const { sim, meta } = walker();
    meta.moveInput.turnLeft = true;
    for (let i = 0; i < 10; i++) sim.tick();
    expect(meta.lastActiveTick).toBe(sim.tickCount);
    expect(meta.lastMoveTick).toBeUndefined();
  });
});

describe('trackRealMovement', () => {
  function rig() {
    const ctx = { tickCount: 100 } as any;
    const e = { pos: { x: 0, z: 0 } } as any;
    const meta = {} as any;
    trackRealMovement(ctx, meta, e); // seeds the tracked position
    return { ctx, e, meta };
  }

  it('travel with input held counts', () => {
    const { ctx, e, meta } = rig();
    meta.moveInputTick = 100;
    e.pos.x = 0.35;
    ctx.tickCount = 101;
    trackRealMovement(ctx, meta, e);
    expect(meta.lastMoveTick).toBe(100);
  });

  it('holding a key into a wall (input, no travel) does not count', () => {
    const { ctx, e, meta } = rig();
    meta.moveInputTick = 100;
    e.pos.x = 0.01;
    ctx.tickCount = 101;
    trackRealMovement(ctx, meta, e);
    expect(meta.lastMoveTick).toBeUndefined();
  });

  it('being knocked back or carried (travel, no input) does not count', () => {
    const { ctx, e, meta } = rig();
    e.pos.x = 5;
    ctx.tickCount = 101;
    trackRealMovement(ctx, meta, e);
    expect(meta.lastMoveTick).toBeUndefined();
  });

  it('jumping straight up (height only) does not count', () => {
    const { ctx, e, meta } = rig();
    meta.moveInputTick = 100;
    e.pos.y = 2;
    ctx.tickCount = 101;
    trackRealMovement(ctx, meta, e);
    expect(meta.lastMoveTick).toBeUndefined();
  });

  it('a seated cannon gunner aiming is activity, never real movement', () => {
    const ctx = { tickCount: 500, emit: () => {} } as any;
    const p = { afk: false, pos: { x: 0, z: 0 } } as any;
    const meta = {
      entityId: 1,
      away: null,
      lastActiveTick: 0,
      vehicle: {},
      moveInput: { forward: false, turnLeft: true },
    } as any;
    trackRealMovement(ctx, meta, p);
    expect(advanceExclusiveMovement(ctx, p, meta, {} as any)).toBe(true);
    expect(meta.lastActiveTick).toBe(500);
    ctx.tickCount = 501;
    trackRealMovement(ctx, meta, p); // the seat never travels
    expect(meta.lastMoveTick).toBeUndefined();
  });
});
