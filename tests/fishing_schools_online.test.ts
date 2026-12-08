// Shoals and schools online: the real GameServer and the real ClientWorld, joined by
// the JSON they would exchange over the socket. Only Postgres is mocked.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  loadAccountFlair: vi.fn(async () => ({ ai: false, streamer: false, links: {} })),
}));

import { GameServer } from '../server/game';
import { KIT_FISH } from '../src/sim/content/fishing_schools';
import { feastOwnerKey } from '../src/sim/professions/feast';
import {
  type FishingSchool,
  placeFishingSchool,
  schoolShareFor,
} from '../src/sim/professions/fishing_schools';
import { slotEffect } from '../src/sim/professions/tools';
import type { PlayerMeta } from '../src/sim/sim';
import { type Entity, FISHING_CAST_ID } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';
import {
  bareClient,
  broadcast,
  type FakeClient,
  fakeWs,
  joinServer,
  lastSnap,
} from './helpers/bare_client';

const SPOT = { x: -98, z: 70, stand: { x: -93.2, z: 68.7 } };
const POLE = 'simple_fishing_pole';

function setup() {
  const server = new GameServer();
  const sockets = [fakeWs(), fakeWs()];
  const sessions = sockets.map((ws, i) => joinServer(server, ws, 91 + i, `Angler${'ab'[i]}`));
  const internals = server.sim as unknown as {
    entities: Map<number, Entity>;
    players: Map<number, PlayerMeta>;
  };
  // Mobs interrupt casts; this file is about the fish.
  for (const e of internals.entities.values()) {
    if (e.kind !== 'mob') continue;
    Object.assign(e, { dead: true, hp: 0, aiState: 'dead', respawnTimer: 9999, corpseTimer: 9999 });
  }
  server.sim.fishingSchoolState.schools.clear();
  server.sim.fishingSchoolState.rev++;
  const school = placeFishingSchool(server.sim.ctx, SPOT.x, SPOT.z, 'eastbrook_vale');
  const anglers = sessions.map((session, i) => {
    const p = internals.entities.get(session.pid)!;
    const meta = internals.players.get(session.pid)!;
    p.pos = {
      x: SPOT.stand.x,
      y: groundHeight(SPOT.stand.x, SPOT.stand.z, server.sim.cfg.seed),
      z: SPOT.stand.z,
    };
    p.prevPos = { ...p.pos };
    p.facing = Math.atan2(SPOT.x - SPOT.stand.x, SPOT.z - SPOT.stand.z);
    server.sim.addItem(POLE, 1, session.pid);
    return { session, p, meta, ws: sockets[i], client: bareClient(session.pid) };
  });
  return { server, school, anglers, a: anglers[0], b: anglers[1] };
}

type World = ReturnType<typeof setup>;

/** One snapshot round: through JSON, into each client. */
function sync(w: World): void {
  for (const x of w.anglers) x.ws.sent.length = 0;
  broadcast(w.server);
  for (const x of w.anglers) {
    const snap = lastSnap(x.ws.sent);
    if (snap) (x.client as any).applySnapshot(JSON.parse(JSON.stringify(snap)));
  }
}

const sentText = (ws: FakeClient) => JSON.stringify(ws.sent);
const eventsOf = (ws: FakeClient): any[] =>
  ws.sent.flatMap((m: any) => (m.t === 'events' ? (m.list ?? m.events ?? []) : []));

function use(w: World, who: World['a']): void {
  w.server.handleMessage(who.session, JSON.stringify({ t: 'cmd', cmd: 'use', item: POLE }));
}

/** Cast, wait for the bite on the real tick, reel. `u` pins the catch draw. */
function fish(w: World, who: World['a'], u: number): any[] {
  use(w, who);
  expect(who.p.castingAbility).toBe(FISHING_CAST_ID);
  for (let i = 0; i < 300 && who.p.fishReelDeadlineTick <= 0; i++)
    (w.server as any).routeEvents(w.server.sim.tick());
  expect(who.p.fishReelDeadlineTick).toBeGreaterThan(0);
  who.ws.sent.length = 0;
  const rng = w.server.sim.ctx.rng;
  const next = rng.next;
  rng.next = () => u;
  use(w, who);
  rng.next = next;
  (w.server as any).routeEvents(w.server.sim.drainEvents());
  return eventsOf(who.ws);
}

const left = (school: FishingSchool, who: World['a']) => schoolShareFor(school, who.meta);

describe('shoals and schools online', () => {
  it('reach every client alike, and no count ever does', () => {
    const w = setup();
    const rich = w.server.sim.fishingSchoolState.add(
      { zoneId: 'galecrest', x: 300, z: 500 },
      'raw_stillmere_salmon',
      99999,
      { rich: true, regular: 7777, prized: 6666 },
    );
    sync(w);
    for (const x of w.anglers) {
      expect(x.client.fishingSchools).toEqual(w.server.sim.fishingSchools);
      expect(x.client.fishingSchools.find((s) => s.id === rich.id)).toMatchObject({
        rich: true,
        prizedItemId: 'raw_stillmere_salmon',
        rodTier: 6,
        skill: 200,
      });
      expect(x.client.fishedOutSchools).toEqual([]);
      expect(sentText(x.ws)).toContain('"fsch"');
      expect(sentText(x.ws)).not.toMatch(/7777|6666|"stock"|"shares"/);
    }
  }, 60_000);

  it('sends the list again only when it changes', () => {
    const w = setup();
    sync(w);
    sync(w);
    expect(sentText(w.a.ws)).not.toContain('"fsch"');
    w.server.sim.fishingSchoolState.schools.delete(w.school.id);
    w.server.sim.fishingSchoolState.rev++;
    sync(w);
    expect(w.a.client.fishingSchools).toEqual([]);
  });

  it('lands a fish through the real command, spending only that angler', () => {
    const w = setup();
    const events = fish(w, w.a, 0);
    expect(events.find((e) => e.type === 'fishingResult')).toMatchObject({
      itemId: KIT_FISH.eastbrook_vale[1],
      pid: w.a.session.pid,
    });
    expect(left(w.school, w.a)).toEqual({ regular: 20, prized: 4 });
    expect(left(w.school, w.b)).toEqual({ regular: 20, prized: 5 });
    sync(w);
    expect(w.a.client.inventory.some((s) => s.itemId === 'raw_mirror_trout')).toBe(true);
  }, 60_000);

  it('tells only the angler who emptied it, and only that it is empty', () => {
    const w = setup();
    w.school.shares.set(feastOwnerKey(w.a.meta), { regular: 0, prized: 1 });
    fish(w, w.a, 0);
    sync(w);
    expect(w.a.client.fishedOutSchools).toEqual([w.school.id]);
    expect(w.b.client.fishedOutSchools).toEqual([]);
    w.a.ws.sent.length = 0;
    use(w, w.a);
    (w.server as any).routeEvents(w.server.sim.drainEvents());
    expect(eventsOf(w.a.ws)).toContainEqual(
      expect.objectContaining({ type: 'error', text: 'You have caught all the fish here.' }),
    );
    use(w, w.b);
    expect(w.b.p.castingAbility).toBe(FISHING_CAST_ID);
  }, 60_000);

  it('lands a trophy: announced to the angler alone, in the bags, title deed earned', () => {
    const w = setup();
    w.server.sim.fishingSchoolState.rollTrophy = () => 'diamond_stillmere_salmon';
    w.b.ws.sent.length = 0;
    const events = fish(w, w.a, 0);
    expect(events.find((e) => e.type === 'fishingResult')).toMatchObject({
      itemId: 'diamond_stillmere_salmon',
      quality: 'legendary',
    });
    expect(eventsOf(w.b.ws).some((e) => e.type === 'fishingResult')).toBe(false);
    (w.server as any).routeEvents(w.server.sim.tick());
    sync(w);
    expect(w.a.client.inventory.some((s) => s.itemId === 'diamond_stillmere_salmon')).toBe(true);
    expect(w.a.meta.deedsEarned.has('col_fifteen_thousand_casts')).toBe(true);
    expect(w.a.client.deedsEarned.has('col_fifteen_thousand_casts')).toBe(true);
  }, 60_000);

  it('refuses a high pool to a novice, by the server, whatever the client asks', () => {
    const w = setup();
    w.server.sim.fishingSchoolState.schools.clear();
    placeFishingSchool(w.server.sim.ctx, SPOT.x, SPOT.z, 'eastbrook_vale', 'raw_stillmere_salmon');
    use(w, w.a);
    expect(w.a.p.castingAbility).toBeNull();
    (w.server as any).routeEvents(w.server.sim.drainEvents());
    expect(eventsOf(w.a.ws)).toContainEqual(
      expect.objectContaining({ type: 'gatherDenied', surface: 'fishing', requiredTier: 6 }),
    );
  });

  it('gives two realms started at different times different pools', () => {
    const place = (salt: number) => {
      const now = vi.spyOn(Date, 'now').mockReturnValue(salt);
      const server = new GameServer();
      now.mockRestore();
      server.sim.tick();
      for (let i = 0; i < 20; i++) server.sim.tick();
      return server.sim.fishingSchoolState.wireJson();
    };
    const one = place(1_790_000_000_000);
    expect(JSON.parse(one).length).toBeGreaterThan(60);
    expect(place(1_790_000_123_456)).not.toBe(one);
  }, 60_000);
});
