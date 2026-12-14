// Tree nodes online: the real GameServer and the real ClientWorld, joined by the JSON
// they would exchange over the socket. Only Postgres is mocked.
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
import { isSiteNodeType } from '../src/sim/content/site_kinds';
import { GATHER_NODES } from '../src/sim/data';
import { bareClient, broadcast, fakeWs, joinServer, lastSnap } from './helpers/bare_client';

function setup() {
  const server = new GameServer();
  const viewers = [0, 1].map((i) => {
    const ws = fakeWs();
    const session = joinServer(server, ws, 71 + i, `Logger${'ab'[i]}`);
    return { ws, session, client: bareClient(session.pid) };
  });
  /** One snapshot round: the raw frames, after each went through JSON into its client. */
  const sync = () => {
    for (const v of viewers) v.ws.sent.length = 0;
    broadcast(server);
    return viewers.map((v) => {
      const snap = lastSnap(v.ws.sent);
      if (snap) (v.client as any).applySnapshot(JSON.parse(JSON.stringify(snap)));
      return snap as any;
    });
  };
  return { server, viewers, sync };
}

describe('tree nodes over the wire', () => {
  it('shows every client exactly the trees the server has, and only the static ore and herbs before that', () => {
    const { server, viewers, sync } = setup();
    // Trees arrive on the one site wire: none before it. The static ore and herb rows
    // (not on the site engine in this stage) are known to the client up front.
    const staticRows = GATHER_NODES.filter((n) => !isSiteNodeType(n.type));
    expect(staticRows.length).toBeGreaterThan(0);
    expect(new Set(staticRows.map((n) => n.type))).toEqual(new Set(['ore', 'herb']));
    expect(viewers[0].client.gatherNodes).toEqual(staticRows);
    expect(viewers[0].client.gatherNodes.some((n) => isSiteNodeType(n.type))).toBe(false);
    sync();
    for (const v of viewers) expect(v.client.gatherNodes).toEqual(server.sim.gatherNodes);
    expect(viewers[0].client.gatherNodes.some((n) => n.type === 'wood')).toBe(true);
    expect(viewers[0].client.gatherNodes.some((n) => n.type === 'ore')).toBe(true);
    expect(viewers[0].client.gatherNodes.some((n) => n.type === 'herb')).toBe(true);
  });

  it('follows a tree that moves, changes wood, or rests', () => {
    const { server, viewers, sync } = setup();
    sync();
    const site = server.sim.woodTrees.sites[0];
    server.sim.woodTrees.hold(site.row.id, 3, 2);
    sync();
    const seen = () => viewers[0].client.gatherNodes.find((n) => n.id === site.row.id);
    expect(seen()?.pos).toEqual(site.spots[3]);
    expect(seen()?.wood).toBe(2);
    site.tree = null;
    server.sim.woodTrees.rev++;
    sync();
    expect(seen()).toBeUndefined();
  });

  it('sends the trees once, then nothing until one changes', () => {
    const { server, viewers, sync } = setup();
    // The first round carries the trees. Under load the server's own loop may already
    // have broadcast that round between the join and here, so read the result (the
    // client has them) rather than which frame carried them.
    sync();
    expect(viewers[0].client.gatherNodes).toEqual(server.sim.gatherNodes);
    expect(viewers[0].client.gatherNodes.length).toBeGreaterThan(0);
    for (const snap of sync()) expect(snap?.self?.wtree).toBeUndefined();
    const site = server.sim.woodTrees.sites[0];
    server.sim.woodTrees.hold(site.row.id, 2, 1);
    // The change reaches every client (by this round, or by a loop round just before it).
    sync();
    for (const v of viewers) {
      expect(v.client.gatherNodes).toEqual(server.sim.gatherNodes);
      expect(v.client.gatherNodes.find((n) => n.id === site.row.id)?.pos).toEqual(site.spots[2]);
    }
  });

  it('a client cannot chop a tree from where it used to stand', () => {
    const { server, viewers, sync } = setup();
    const { session } = viewers[0];
    const site = server.sim.woodTrees.sites[0];
    server.sim.woodTrees.hold(site.row.id, 0, 1);
    const p = server.sim.entities.get(session.pid)!;
    for (const e of server.sim.entities.values()) if (e.kind === 'mob') e.dead = true;
    p.pos = { ...p.pos, x: site.spots[0].x + 2, z: site.spots[0].z };
    p.prevPos = { ...p.pos };
    server.sim.addItem('handaxe', 1, session.pid);
    const far = site.spots.findIndex((s) => Math.hypot(s.x - p.pos.x, s.z - p.pos.z) > 8);
    server.sim.woodTrees.hold(site.row.id, far, 1);
    sync();
    expect(server.sim.harvestNode(site.row.id, false, session.pid)).toBe(false);
    server.sim.woodTrees.hold(site.row.id, 0, 1);
    expect(server.sim.harvestNode(site.row.id, false, session.pid)).toBe(true);
  });
});
