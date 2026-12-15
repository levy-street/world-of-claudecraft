// The profession, recipe and rift dev commands over the live path: a chat frame
// into the real GameServer, and its snapshot into a real ClientWorld.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  loadGuildBankRow: vi.fn(async () => null),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  loadAccountFlair: vi.fn(async () => ({ ai: false, streamer: false, links: {} })),
}));

import { GameServer } from '../../server/game';
import { devProfessions } from '../../src/sim/dev/profession_dev';
import { devRiftSpot } from '../../src/sim/dev/rift_dev';
import { bareClient, broadcast, lastSnap } from '../helpers/bare_client';

function join(gate: string | undefined) {
  vi.stubEnv('ALLOW_DEV_COMMANDS', gate);
  const server = new GameServer();
  const sent: unknown[] = [];
  const ws = { readyState: 1, send: (payload: string) => sent.push(JSON.parse(payload)) };
  const session = server.join(ws as never, 1, 1, 'Rowan', 'warrior', null);
  if ('error' in session) throw new Error(session.error);
  session.blockListLoaded = true;
  const player = server.sim.entities.get(session.pid);
  if (!player) throw new Error('no player');
  // Open ground with room ahead, whichever way that is.
  open: for (let x = -60; x < 60; x += 6) {
    for (let z = -60; z < 60; z += 6) {
      player.pos = server.sim.ctx.groundPos(x, z);
      player.prevPos = { ...player.pos };
      if (devRiftSpot(server.sim.ctx, player)) break open;
    }
  }
  expect(devRiftSpot(server.sim.ctx, player)).not.toBeNull();
  const client = bareClient(session.pid);
  return {
    server,
    session,
    client,
    say: (text: string) =>
      server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'chat', text })),
    sync: () => {
      server.sim.tick();
      broadcast(server);
      (client as unknown as { applySnapshot(snap: unknown): void }).applySnapshot(lastSnap(sent));
    },
  };
}

const myRifts = (server: GameServer, pid: number) =>
  [...server.sim.entities.values()].filter((e) => e.devSpawnOwnerId === pid);

afterEach(() => vi.unstubAllEnvs());

describe('dev commands through the server', () => {
  it('mirrors skills, recipes and the rift to the client', () => {
    const { server, session, client, say, sync } = join('1');
    say('/dev profession alchemy 61');
    say('/dev profession fishing 150');
    sync();
    expect(client.craftSkills.alchemy).toBe(61);
    expect(client.gatheringProficiency.fishing).toBe(150);

    say('/dev profession max');
    say('/dev recipes');
    say('/dev rift A');
    sync();
    expect({ ...client.gatheringProficiency, ...client.craftSkills }).toMatchObject(
      Object.fromEntries(devProfessions().map(({ id, maxSkill }) => [id, maxSkill])),
    );
    const known = server.sim.meta(session.pid)?.knownRecipes;
    expect(known?.size).toBeGreaterThan(100);
    expect(new Set(client.craftingIdentity?.knownRecipes)).toEqual(known);
    const [portal] = myRifts(server, session.pid);
    expect(client.entities.get(portal.id)?.templateId).toBe('rift_portal');
  });

  it.each([undefined, '', '0', 'true'])('refuses every one when the gate is %s', (gate) => {
    const { server, session, say } = join(gate);
    const meta = server.sim.meta(session.pid);
    const state = () =>
      JSON.stringify([
        meta?.craftSkills,
        meta?.gatheringProficiency,
        [...(meta?.knownRecipes ?? [])],
      ]);
    const before = state();
    for (const command of ['profession alchemy 61', 'profession max', 'recipes', 'rift A']) {
      say(`/dev ${command}`);
    }
    expect(JSON.stringify(server.sim.drainEvents())).not.toContain('[dev]');
    server.sim.tick();
    expect(state()).toBe(before);
    expect(myRifts(server, session.pid)).toEqual([]);
  });
});
