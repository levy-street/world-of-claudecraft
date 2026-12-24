// Auto-greed over the wire: the client command, the server's own checks, and the
// setting coming back to every member in the party snapshot.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
}));

import { GameServer } from '../server/game';
import { bareClient } from './helpers/bare_client';

function setup() {
  const server = new GameServer();
  const join = (id: number, name: string) => {
    const sent: any[] = [];
    const ws = { readyState: 1, send: (p: string) => sent.push(JSON.parse(p)) };
    const session = server.join(ws as any, id, id, name, 'warrior', null) as any;
    session.blockListLoaded = true;
    return { session, sent, pid: session.pid as number };
  };
  const leader = join(1, 'Aaa');
  const member = join(2, 'Bbb');
  server.sim.partyInvite(member.pid, leader.pid);
  server.sim.partyAccept(member.pid);
  const send = (session: any, frame: Record<string, unknown>) => {
    const raw = JSON.stringify({ t: 'cmd', ...frame });
    (server as any).dispatchMessage(session, JSON.parse(raw), raw, 0);
  };
  const setting = () => server.sim.partyOf(leader.pid)?.lootStrategies.autoGreed;
  return { server, leader, member, send, setting };
}

describe('auto-greed wire', () => {
  it('ClientWorld sends exactly the command the server dispatches', () => {
    const { leader, send, setting } = setup();
    const client = bareClient(leader.pid);
    const frames: Record<string, unknown>[] = [];
    (client as any).cmd = (frame: Record<string, unknown>) => frames.push(frame);
    client.setPartyAutoGreed('epic');
    client.setPartyAutoGreed(null);
    expect(frames).toEqual([
      { cmd: 'setAutoGreed', quality: 'epic' },
      { cmd: 'setAutoGreed', quality: null },
    ]);
    send(leader.session, frames[0]);
    expect(setting()).toBe('epic');
    send(leader.session, frames[1]);
    expect(setting()).toBeNull();
  });

  it('refuses a member and ignores malformed values', () => {
    const { leader, member, send, setting } = setup();
    send(member.session, { cmd: 'setAutoGreed', quality: 'rare' });
    expect(setting()).toBeNull();
    send(leader.session, { cmd: 'setAutoGreed', quality: 'rare' });
    for (const frame of [{ quality: 'common' }, { quality: 4 }, { quality: ['epic'] }, {}])
      send(leader.session, { cmd: 'setAutoGreed', ...frame });
    expect(setting()).toBe('rare');
  });

  it('reaches every member in the party snapshot, on and off', () => {
    const { server, leader, member, send } = setup();
    const mirrors = [leader, member].map((p) => ({ ...p, client: bareClient(p.pid) }));
    const sync = () => {
      server.sim.tick();
      (server as any).broadcastSnapshots();
      return mirrors.map(({ sent, client }) => {
        for (const msg of sent.splice(0)) if (msg.t === 'snap') (client as any).applySnapshot(msg);
        return client.partyInfo?.autoGreed;
      });
    };
    expect(sync()).toEqual([null, null]);
    send(leader.session, { cmd: 'setAutoGreed', quality: 'legendary' });
    expect(sync()).toEqual(['legendary', 'legendary']);
    send(leader.session, { cmd: 'setAutoGreed', quality: null });
    expect(sync()).toEqual([null, null]);
  });
});
