// Saved sets through the authoritative server: the saveSet / renameLoadout
// dispatch, the boundary parser, the per-session write budget, and the setApplied
// event reaching the owning client.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type WebSocket from 'ws';
import { type ClientSession, GameServer } from '../server/game';
import { SET_WRITE_BURST, SetWriteThrottle } from '../server/set_write_throttle';
import { parseSaveSetRequest } from '../src/sim/talent_allocation_input';

interface Frame {
  t?: string;
  list?: { type?: string; index?: number }[];
  self?: { tal?: { loadouts?: Record<string, unknown>[]; activeLoadout?: number } };
}

function setup(): { server: GameServer; sent: Frame[]; session: ClientSession } {
  const server = new GameServer();
  const sent: Frame[] = [];
  const ws = {
    readyState: 1,
    send: (payload: string) => sent.push(JSON.parse(payload) as Frame),
  } as unknown as WebSocket;
  const joined = server.join(ws, 1, 1, 'Setkeeper', 'warrior', null);
  if ('error' in joined) throw new Error(joined.error);
  joined.blockListLoaded = true;
  server.sim.setPlayerLevel(20, joined.pid);
  return { server, sent, session: joined };
}

function command(server: GameServer, session: ClientSession, message: Record<string, unknown>) {
  server.handleMessage(session, JSON.stringify({ t: 'cmd', ...message }));
}

function lastTal(server: GameServer, sent: Frame[]) {
  (server as unknown as { broadcastSnapshots(): void }).broadcastSnapshots();
  for (let i = sent.length - 1; i >= 0; i--) {
    if (sent[i].t === 'snap' && sent[i].self?.tal) return sent[i].self?.tal;
  }
  return undefined;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseSaveSetRequest', () => {
  it('keeps a safe non-negative integer requestId and drops anything else', () => {
    expect(parseSaveSetRequest({ name: 'A', requestId: 7 })?.requestId).toBe(7);
    for (const bad of ['7', -1, 1.5, 2 ** 60, null]) {
      expect(parseSaveSetRequest({ name: 'A', requestId: bad }), String(bad)).not.toHaveProperty(
        'requestId',
      );
    }
  });

  it('opts into gear only on a strict true and keeps an untrusted layout for the sim to bound', () => {
    expect(parseSaveSetRequest({ name: 'A', captureGear: 'true' })?.captureGear).toBe(false);
    expect(parseSaveSetRequest({ name: 'A', captureGear: 1 })?.captureGear).toBe(false);
    expect(parseSaveSetRequest({ name: 'A', captureGear: true })?.captureGear).toBe(true);
    expect(parseSaveSetRequest({ name: 'A' })).not.toHaveProperty('layout');
    expect(parseSaveSetRequest({ name: 'A', layout: { v: 1 } })?.layout).toEqual({ v: 1 });
  });

  it('rejects a frame with no string name or an alloc that does not parse', () => {
    expect(parseSaveSetRequest({ name: 7 })).toBeNull();
    expect(parseSaveSetRequest({ name: 'A', alloc: { spec: 'arms' } })).toBeNull();
    expect(parseSaveSetRequest({ name: 'A', alloc: { spec: 'arms', rows: {} } })?.alloc).toEqual({
      spec: 'arms',
      rows: {},
    });
    expect(parseSaveSetRequest({ name: 'A', bar: 'nope' })?.bar).toEqual([]);
  });
});

describe('SetWriteThrottle', () => {
  it('allows a burst, then refills at its rate, per session', () => {
    const throttle = new SetWriteThrottle();
    const a = {};
    const b = {};
    for (let i = 0; i < SET_WRITE_BURST; i++) expect(throttle.allow(a, 100)).toBe(true);
    expect(throttle.allow(a, 100)).toBe(false);
    expect(throttle.allow(b, 100), 'another session has its own budget').toBe(true);
    expect(throttle.allow(a, 100.5), 'half a second refills one write').toBe(true);
    expect(throttle.allow(a, 100.5)).toBe(false);
  });
});

describe('saved sets through the server', () => {
  it('saves a set with its layout, and does not capture gear on a non-boolean flag', () => {
    const { server, sent, session } = setup();
    const layout = { v: 1, forms: { normal: { bar: [{ type: 'ability', id: 'heroic_strike' }] } } };
    command(server, session, {
      cmd: 'saveSet',
      name: 'Tank',
      bar: [],
      layout,
      captureGear: 'true',
    });
    const tal = lastTal(server, sent);
    expect(tal?.loadouts?.[0]).toMatchObject({ name: 'Tank', layout });
    expect(tal?.loadouts?.[0]).not.toHaveProperty('gear');
  });

  it('renames a set and ignores a malformed index', () => {
    const { server, sent, session } = setup();
    command(server, session, { cmd: 'saveSet', name: 'Tank', bar: [] });
    command(server, session, { cmd: 'renameLoadout', index: 'zero', name: 'Bad' });
    command(server, session, { cmd: 'renameLoadout', index: 0, name: 'Protection' });
    expect(lastTal(server, sent)?.loadouts?.map((s) => s.name)).toEqual(['Protection']);
  });

  it('meters set writes per session so a flood cannot force a resend every frame', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { server, sent, session } = setup();
    for (let i = 0; i < SET_WRITE_BURST + 3; i++) {
      command(server, session, { cmd: 'saveSet', name: `S${i}`, bar: [] });
    }
    expect(lastTal(server, sent)?.loadouts).toHaveLength(SET_WRITE_BURST);
  });

  it('meters applies with the same budget, and a dropped frame marks no heavy rebuild', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { server, session } = setup();
    command(server, session, { cmd: 'saveSet', name: 'A', bar: [] });
    const applies = vi.spyOn(server.sim, 'switchLoadout');
    for (let i = 0; i < SET_WRITE_BURST + 3; i++) {
      command(server, session, { cmd: 'switchLoadout', index: 0 });
    }
    expect(applies).toHaveBeenCalledTimes(SET_WRITE_BURST - 1);
    const s = session as unknown as { selfHeavyDirty: boolean };
    s.selfHeavyDirty = false;
    command(server, session, { cmd: 'switchLoadout', index: 0 });
    command(server, session, { cmd: 'saveSet', name: 'B', bar: [] });
    expect(s.selfHeavyDirty, 'a throttled frame must not buy a heavy re-serialize').toBe(false);
  });

  it('marks the heavy self once an accepted set write reaches the sim', () => {
    const { server, session } = setup();
    const s = session as unknown as { selfHeavyDirty: boolean };
    s.selfHeavyDirty = false;
    command(server, session, { cmd: 'saveSet', name: 'A', bar: [] });
    expect(s.selfHeavyDirty).toBe(true);
    s.selfHeavyDirty = false;
    command(server, session, { cmd: 'saveSet', bar: [] });
    expect(s.selfHeavyDirty, 'a malformed frame marks nothing').toBe(false);
  });

  it('delivers setApplied to the owning client when a set is applied', () => {
    const { server, sent, session } = setup();
    command(server, session, { cmd: 'saveSet', name: 'Tank', bar: [] });
    sent.length = 0;
    command(server, session, { cmd: 'switchLoadout', index: 0 });
    (server as unknown as { routeEvents(events: unknown[]): void }).routeEvents(
      server.sim.drainEvents(),
    );
    const events = sent.filter((f) => f.t === 'events').flatMap((f) => f.list ?? []);
    expect(events).toContainEqual(expect.objectContaining({ type: 'setApplied', index: 0 }));
  });
});
