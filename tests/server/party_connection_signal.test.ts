// The group learns within seconds that a member's connection died
// (server/party_connection_signal.ts), long before the keepalive sweep gives
// the socket up. Unit half: the silence clock, the probe ping, the stall guard.
// Server half: a real GameServer party, read through the party wire payload.

import { describe, expect, it, vi } from 'vitest';
import { type ClientSession, GameServer } from '../../server/game';
import { noteClientFrame } from '../../server/keepalive_sweep';
import {
  PARTY_SIGNAL_LOST_MS,
  PartyConnectionSignal,
  type PartySignalSession,
} from '../../server/party_connection_signal';
import type { PartyInfo } from '../../src/world_api';

function socket() {
  return { readyState: 1, ping: vi.fn(), send: vi.fn(), close: vi.fn(), terminate: vi.fn() };
}

function watch(grouped = true) {
  const ws = socket();
  const session: PartySignalSession = { linkdead: false, ws };
  const signal = new PartyConnectionSignal(new Map([[1, session]]), () => ({
    partyOf: () => (grouped ? {} : null),
  }));
  return { ws, session, signal };
}

/** One sweep a second, from second `from` to second `to` inclusive. */
function sweeps(signal: { sweep(now: number): void }, from: number, to: number): void {
  for (let s = from; s <= to; s++) signal.sweep(s * 1000);
}

describe('PartyConnectionSignal', () => {
  it('reports a silent member after ten seconds and clears on the next frame', () => {
    expect(PARTY_SIGNAL_LOST_MS).toBe(10_000);
    const { ws, signal } = watch();
    signal.sweep(0);
    noteClientFrame(ws, 1000);
    sweeps(signal, 1, 10);
    expect(signal.connected(1)).toBe(true);
    signal.sweep(11_000);
    expect(signal.connected(1)).toBe(false);
    noteClientFrame(ws, 11_500);
    signal.sweep(12_000);
    expect(signal.connected(1)).toBe(true);
  });

  it('pings a quiet member, so one who only answers pings is never reported', () => {
    const { ws, signal } = watch();
    signal.sweep(0);
    noteClientFrame(ws, 0);
    for (let s = 1; s <= 60; s++) {
      const before = ws.ping.mock.calls.length;
      signal.sweep(s * 1000);
      if (ws.ping.mock.calls.length > before) noteClientFrame(ws, s * 1000 + 50);
      expect(signal.connected(1)).toBe(true);
    }
    expect(ws.ping.mock.calls.length).toBeGreaterThan(5);
  });

  it('sends no extra ping to a talking member or to one outside a group', () => {
    const solo = watch(false);
    const busy = watch();
    for (let s = 0; s <= 30; s++) {
      noteClientFrame(busy.ws, s * 1000);
      if (s === 0) noteClientFrame(solo.ws, 0);
      solo.signal.sweep(s * 1000);
      busy.signal.sweep(s * 1000);
    }
    expect(solo.ws.ping).not.toHaveBeenCalled();
    expect(busy.ws.ping).not.toHaveBeenCalled();
  });

  it('a server stall reports nobody and forgets nobody', () => {
    const { ws, signal } = watch();
    signal.sweep(0);
    noteClientFrame(ws, 0);
    signal.sweep(1000);
    // Thirty seconds without a sweep: frames may still be queued unread.
    sweeps(signal, 31, 40);
    expect(signal.connected(1)).toBe(true);
    signal.sweep(41_000);
    expect(signal.connected(1)).toBe(false);
    signal.sweep(71_000);
    expect(signal.connected(1)).toBe(false);
  });

  it('a linkdead or departed member reads as not connected at once', () => {
    const { session, signal } = watch();
    expect(signal.connected(1)).toBe(true);
    session.linkdead = true;
    expect(signal.connected(1)).toBe(false);
    expect(signal.connected(99)).toBe(false);
  });
});

describe('the party payload', () => {
  it('shows the silent member to the group without dropping the session', () => {
    const server = new GameServer();
    const [a, b] = [socket(), socket()];
    const join = (ws: unknown, account: number, name: string): ClientSession => {
      const joined = server.join(ws as never, account, account + 100, name, 'warrior', null);
      if ('error' in joined) throw new Error(joined.error);
      return joined;
    };
    const healer = join(a, 11, 'Healer');
    const tank = join(b, 12, 'Tank');
    server.sim.partyInvite(tank.pid, healer.pid);
    server.sim.partyAccept(tank.pid);
    const internals = server as unknown as {
      partySignal: { sweep(now: number): void };
      partyFrameProjectionCache: { beginBroadcast(): void };
      partyWire(pid: number): PartyInfo;
    };
    const tankSeenByHealer = () => {
      internals.partyFrameProjectionCache.beginBroadcast();
      return internals.partyWire(healer.pid).members.find((m) => m.pid === tank.pid)?.connected;
    };
    internals.partySignal.sweep(0);
    noteClientFrame(b, 0);
    expect(tankSeenByHealer()).toBe(1);
    for (let s = 1; s <= 10; s++) {
      noteClientFrame(a, s * 1000);
      internals.partySignal.sweep(s * 1000);
    }
    expect(tankSeenByHealer()).toBe(0);
    expect(tank.linkdead).toBe(false);
    expect(b.terminate).not.toHaveBeenCalled();
  });
});
