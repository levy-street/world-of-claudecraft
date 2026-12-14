import { describe, expect, it, vi } from 'vitest';

// Mock the db layer so no Postgres is needed; only the live GameServer event
// routing is under test (the 2033 stub trap: an event type must be proven to
// flow server to client, not just emitted into the sim's buffer).
vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  loadAccountFlair: vi.fn(async () => ({ ai: false, streamer: false, links: {} })),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  setAccountWeaponSkinLoadout: vi.fn(async () => ({
    completedQuestIds: [],
    mechChromaIds: [],
    weaponSkinIds: [],
    weaponSkinLoadout: {},
  })),
}));

import { type ClientSession, GameServer } from '../server/game';
import { INTEREST_DROP_RADIUS, INTEREST_QUERY_RADIUS } from '../server/interest_policy';
import { ClientWorld } from '../src/net/online';
import { GATHER_NODES } from '../src/sim/content/gather_nodes';
import { zoneAt } from '../src/sim/data';
import { woodSiteSpots } from '../src/sim/professions/wood_trees';
import type { PlayerMeta } from '../src/sim/sim';
import { type Entity, GATHER_CAST_ID, INTERACT_RANGE, type SimEvent } from '../src/sim/types';
import { siteNodeId, standSiteNode } from './helpers/harvest_spot';

// An Eastbrook vein site; liveSetup stands it as grade 1 (tier 1, copper).
const NODE_ID = siteNodeId('ore', 'eastbrook_vale');
// Bravo's idle spot: inside Eastbrook Vale but outside the interest radius of the
// vein (asserted in liveSetup), so a delivery to Bravo proves zone fanout.
const BRAVO_AT = { x: -150, z: 150 };

type SimInternals = {
  entities: Map<number, Entity>;
  players: Map<number, PlayerMeta>;
};

interface FakeClient {
  sent: any[];
  ws: any;
}

function fakeWs(): FakeClient {
  const sent: any[] = [];
  return { sent, ws: { readyState: 1, send: (payload: string) => sent.push(JSON.parse(payload)) } };
}

function joinServer(server: GameServer, fc: FakeClient, id: number, name: string): ClientSession {
  const session = server.join(fc.ws, id, id, name, 'warrior', null);
  if ('error' in session) throw new Error(session.error);
  session.blockListLoaded = true;
  return session;
}

/** Every SimEvent delivered to this client across all `events` frames. */
function deliveredEvents(fc: FakeClient): SimEvent[] {
  return fc.sent.filter((m) => m.t === 'events').flatMap((m) => m.list as SimEvent[]);
}

function clearSent(...fcs: FakeClient[]): void {
  for (const fc of fcs) fc.sent.length = 0;
}

function moveTo(internals: SimInternals, pid: number, x: number, z: number): void {
  const e = internals.entities.get(pid);
  if (!e) throw new Error(`missing entity ${pid}`);
  e.pos = { x, y: e.pos.y, z };
  e.prevPos = { ...e.pos };
}

// Alpha harvests at the eastbrook ore node; Bravo idles FAR away (BRAVO_AT, well
// outside the ~120 yd interest radius) but inside eastbrook_vale, so receiving
// the broadcast proves zone fanout rather than interest proximity; Charlie
// stands in mirefen_marsh (z 340) and must never receive it.
function liveSetup() {
  const server = new GameServer();
  const fcA = fakeWs();
  const fcB = fakeWs();
  const fcC = fakeWs();
  const sa = joinServer(server, fcA, 91, 'Alpha');
  const sb = joinServer(server, fcB, 92, 'Bravo');
  const sc = joinServer(server, fcC, 93, 'Charlie');
  const internals = server.sim as unknown as SimInternals;
  const node = standSiteNode(server.sim, NODE_ID, 1);
  moveTo(internals, sa.pid, node.pos.x, node.pos.z);
  // Precondition guard: Bravo is in the vein's zone and out of its interest reach.
  expect(zoneAt(BRAVO_AT.x, BRAVO_AT.z).id).toBe('eastbrook_vale');
  const bravoDist = Math.hypot(BRAVO_AT.x - node.pos.x, BRAVO_AT.z - node.pos.z);
  expect(bravoDist).toBeGreaterThan(Math.max(INTEREST_DROP_RADIUS, INTEREST_QUERY_RADIUS));
  moveTo(internals, sb.pid, BRAVO_AT.x, BRAVO_AT.z);
  moveTo(internals, sc.pid, 0, 340);
  // #2343: every node harvest needs the matching-profession tool in bags
  // (addItem draws no rng; its loot event drains with the settle tick below).
  server.sim.addItem('copper_mining_pick', 1, sa.pid);
  // One tick settles the join and re-indexes the spatial grid (the
  // corpse_harvest_sim idiom), then drop the join-time traffic.
  server.sim.tick();
  clearSent(fcA, fcB, fcC);
  return { server, internals, fcA, fcB, fcC, sa, sb, sc };
}

function route(server: GameServer, events: SimEvent[]): void {
  (server as any).routeEvents(events);
}

// harvestNode STARTS a gather cast; the draws, grant, and events
// land at completion. Mirror the lifecycle completion arm synchronously so
// the hunted rng stream stays free of world-tick noise (the
// gather_rare_events.test.ts completeCastNow idiom).
function completeCastNow(server: GameServer, pid: number): void {
  const p = server.sim.entities.get(pid);
  const meta = server.sim.players.get(pid);
  if (!p || !meta) throw new Error('missing player');
  p.castingAbility = null;
  p.castRemaining = 0;
  server.sim.ctx.completeGatherCast(p, meta);
}

describe('gather events over the live server (Professions 2.0)', () => {
  it('a real harvest delivers gatherResult (with qty and rareEvent) to the harvesting client only', () => {
    const { server, fcA, fcB, fcC, sa } = liveSetup();

    expect(server.sim.harvestNode(NODE_ID, undefined, sa.pid)).toBe(true);
    completeCastNow(server, sa.pid);
    route(server, server.sim.drainEvents());

    const mine = deliveredEvents(fcA).filter((e) => e.type === 'gatherResult');
    expect(mine).toHaveLength(1);
    const g = mine[0];
    if (g.type !== 'gatherResult') throw new Error('expected gatherResult');
    expect(g.pid).toBe(sa.pid);
    expect(g.nodeId).toBe(NODE_ID);
    expect(g.itemId).toBe('copper_ore');
    // The rare-event payload fields ride the wire: qty reflects the granted
    // units (1 at proficiency 0, x5 only on a rare event) and rareEvent is
    // explicitly present, null on a miss.
    expect(g).toHaveProperty('rareEvent');
    expect(g.qty).toBe(g.rareEvent ? 5 : 1);

    // Personal event: nobody else receives a gatherResult.
    expect(deliveredEvents(fcB).filter((e) => e.type === 'gatherResult')).toHaveLength(0);
    expect(deliveredEvents(fcC).filter((e) => e.type === 'gatherResult')).toHaveLength(0);
  });

  it('a rare event reaches an in-zone other player and never an out-of-zone player', () => {
    const { server, internals, fcA, fcB, fcC, sa } = liveSetup();
    const meta = internals.players.get(sa.pid);
    if (!meta) throw new Error('missing harvester meta');

    // Hunt the deterministic shared rng stream until draw #2 hits: reset the
    // session-only cooldown and bag state between attempts so every iteration
    // is a clean granted harvest. No ticks inside the loop, so no combat or
    // respawn noise interleaves with the hunted stream.
    let hitEvents: SimEvent[] | null = null;
    for (let i = 0; i < 3000 && !hitEvents; i++) {
      // The wipe removes the #2343 tool too; re-add it by direct push (event-
      // and draw-free) so every iteration passes the tool gate.
      meta.inventory.length = 0;
      meta.inventory.push({ itemId: 'copper_mining_pick', count: 1 });
      delete meta.nodeHarvestReadyAt[NODE_ID];
      expect(server.sim.harvestNode(NODE_ID, undefined, sa.pid)).toBe(true);
      completeCastNow(server, sa.pid);
      const events = server.sim.drainEvents();
      if (events.some((e) => e.type === 'gatherRareEvent')) hitEvents = events;
    }
    if (!hitEvents) throw new Error('no rare event within 3000 harvests');
    clearSent(fcA, fcB, fcC);
    route(server, hitEvents);

    // The finder gets their own copy.
    const toFinder = deliveredEvents(fcA).filter((e) => e.type === 'gatherRareEvent');
    expect(toFinder).toHaveLength(1);
    if (toFinder[0].type !== 'gatherRareEvent') throw new Error('expected gatherRareEvent');
    expect(toFinder[0].pid).toBe(sa.pid);
    expect(toFinder[0].flavor).toBe('pristine_vein');
    expect(toFinder[0].finderName).toBe('Alpha');
    expect(toFinder[0].finderPid).toBe(sa.pid);

    // The in-zone (but out-of-interest-range) player receives the zone
    // broadcast, addressed to their own pid.
    const toBravo = deliveredEvents(fcB).filter((e) => e.type === 'gatherRareEvent');
    expect(toBravo).toHaveLength(1);
    if (toBravo[0].type !== 'gatherRareEvent') throw new Error('expected gatherRareEvent');
    expect(toBravo[0].pid).not.toBe(sa.pid);
    expect(toBravo[0].flavor).toBe('pristine_vein');
    expect(toBravo[0].finderName).toBe('Alpha');
    expect(toBravo[0].itemId).toBe('copper_ore');
    // The hit's PERSONAL gatherResult stays with the finder even on a rare event.
    expect(deliveredEvents(fcB).filter((e) => e.type === 'gatherResult')).toHaveLength(0);

    // The out-of-zone player receives nothing.
    expect(deliveredEvents(fcC).filter((e) => e.type === 'gatherRareEvent')).toHaveLength(0);
  });
});

// #2343: the tool-use dispatch over the REAL command path. The suites above
// call sim.harvestNode directly; these prove a raw {cmd:'use'} wire message
// on a pick reaches useGatherToolItem server-side (handleMessage -> useItem),
// starts the gather cast on the node, and that the no-node denial event is
// delivered to the using client only and mirrors into a real ClientWorld
// event queue (the surface the HUD drains).
describe('gathering-tool use over the live command path (#2343)', () => {
  it("a pick {cmd:'use'} beside the vein starts the gather cast server-side and grants to the user only", () => {
    const { server, internals, fcA, fcB, sa } = liveSetup();

    server.handleMessage(sa, JSON.stringify({ t: 'cmd', cmd: 'use', item: 'copper_mining_pick' }));
    const alpha = internals.entities.get(sa.pid);
    if (!alpha) throw new Error('missing entity');
    expect(alpha.castingAbility).toBe(GATHER_CAST_ID);
    expect(alpha.gatherCastNodeId).toBe(NODE_ID);

    completeCastNow(server, sa.pid);
    route(server, server.sim.drainEvents());
    const mine = deliveredEvents(fcA).filter((e) => e.type === 'gatherResult');
    expect(mine).toHaveLength(1);
    if (mine[0].type !== 'gatherResult') throw new Error('expected gatherResult');
    expect(mine[0].pid).toBe(sa.pid);
    expect(mine[0].nodeId).toBe(NODE_ID);
    expect(mine[0].itemId).toBe('copper_ore');
    expect(deliveredEvents(fcB).filter((e) => e.type === 'gatherResult')).toHaveLength(0);
  });

  it("a pick {cmd:'use'} with no vein in reach delivers gatherToolNoNode to the user only and mirrors into ClientWorld", () => {
    const { server, internals, fcA, fcB, sa } = liveSetup();

    // Precondition guard, not the assertion under test: the idle spot is
    // genuinely ore-free within interact range, so the denial below is the
    // no-node arm and never a range coincidence.
    moveTo(internals, sa.pid, 300, 0);
    // Every surveyed spot any vein site can stand on, not just the rows' first.
    for (const node of GATHER_NODES) {
      if (node.type !== 'ore') continue;
      const spots = woodSiteSpots(node.id);
      expect(spots.length, node.id).toBeGreaterThan(0);
      for (const spot of spots) {
        expect(Math.hypot(300 - spot.x, 0 - spot.z)).toBeGreaterThan(INTERACT_RANGE);
      }
    }

    server.handleMessage(sa, JSON.stringify({ t: 'cmd', cmd: 'use', item: 'copper_mining_pick' }));
    const alpha = internals.entities.get(sa.pid);
    if (!alpha) throw new Error('missing entity');
    expect(alpha.castingAbility).toBe(null);
    route(server, server.sim.drainEvents());
    const expected = { type: 'gatherToolNoNode', pid: sa.pid, professionId: 'mining' };
    expect(deliveredEvents(fcA).filter((e) => e.type === 'gatherToolNoNode')).toEqual([expected]);
    expect(deliveredEvents(fcB).filter((e) => e.type === 'gatherToolNoNode')).toHaveLength(0);

    // Mirror leg: the exact events frames fcA received, replayed through the
    // real ClientWorld.onMessage, land in the queue the HUD drains. Kept
    // bespoke on purpose (issue #2088): only eventQueue is needed here, unlike
    // the shared tests/helpers/bare_client.ts bareClient(), which sets every
    // declared field.
    const client: any = Object.create(ClientWorld.prototype);
    client.eventQueue = [];
    for (const frame of fcA.sent.filter((m) => m.t === 'events')) {
      client.onMessage(JSON.stringify(frame));
    }
    expect(client.drainEvents().filter((e: SimEvent) => e.type === 'gatherToolNoNode')).toEqual([
      expected,
    ]);
  });
});
