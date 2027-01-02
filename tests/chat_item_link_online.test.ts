import { afterEach, describe, expect, it, vi } from 'vitest';

// The online path of exact-copy chat links: the authoritative GameServer
// resolves the reference against the sender's bags inside the sim router and
// the events frame carries the public link view to the listener's client.
// The db layer is mocked so no Postgres is needed (the ignore_chat idiom).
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

import { type ClientSession, GameServer } from '../server/game';
import { chatItemLinkRef, chatLinkInstanceView } from '../src/sim/chat_item_link';
import type { ItemInstancePayload } from '../src/sim/types';

const BLADE = 'redbrook_blade';
const COPY: ItemInstancePayload = {
  guid: '00000000-0000-4000-8000-000000000001',
  name: 'Dawnsplitter',
  perfected: true,
  rolled: { quality: 'legendary' },
  enchant: 'enchant_weapon_might',
};

interface FakeClient {
  sent: any[];
  ws: any;
}

function fakeWs(): FakeClient {
  const sent: any[] = [];
  return { sent, ws: { readyState: 1, send: (payload: string) => sent.push(JSON.parse(payload)) } };
}

function join(server: GameServer, fc: FakeClient, id: number, name: string): ClientSession {
  const session = server.join(fc.ws, id, id, name, 'warrior', null);
  if ('error' in session) throw new Error(session.error);
  session.blockListLoaded = true;
  return session;
}

function chatsOf(fc: FakeClient): any[] {
  return fc.sent
    .flatMap((msg) => (msg.t === 'events' ? msg.list : []))
    .filter((ev: any) => ev.type === 'chat');
}

afterEach(() => vi.restoreAllMocks());

describe('exact-copy chat links online', () => {
  function rig() {
    const server = new GameServer();
    const speaker = fakeWs();
    const listener = fakeWs();
    const a = join(server, speaker, 1, 'Aleph');
    const b = join(server, listener, 2, 'Bet');
    const ae = server.sim.entities.get(a.pid)!;
    const be = server.sim.entities.get(b.pid)!;
    be.pos.x = ae.pos.x;
    be.pos.y = ae.pos.y;
    be.pos.z = ae.pos.z;
    server.sim.meta(a.pid)!.inventory.push({ itemId: BLADE, count: 1, instance: { ...COPY } });
    return { server, a, listener };
  }

  function say(server: GameServer, session: ClientSession, text: string): void {
    server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'chat', text }));
    (server as any).routeEvents(server.sim.tick());
  }

  it('a held copy reaches the listener as its public view, never its owner-only fields', () => {
    const { server, a, listener } = rig();
    const ref = chatItemLinkRef(BLADE, COPY)!;
    say(server, a, `/s look [[i:${BLADE}@${ref}]]`);
    const line = chatsOf(listener).at(-1);
    expect(line.text).toBe(`look [[i:${BLADE}@${ref}]]`);
    expect(line.itemLinks).toEqual([{ itemId: BLADE, ref, instance: chatLinkInstanceView(COPY) }]);
    expect(JSON.stringify(line)).not.toContain(COPY.guid!);
  });

  it('a client cannot claim a copy it does not hold', () => {
    const { server, a, listener } = rig();
    const forged = chatItemLinkRef(BLADE, { name: 'Godslayer', rolled: { quality: 'legendary' } });
    say(server, a, `/s [[i:${BLADE}@${forged}]]`);
    expect('itemLinks' in chatsOf(listener).at(-1)).toBe(false);
  });

  it('guild and officer chat resolve links, a line sticky to either included', () => {
    const { server, a } = rig();
    const ref = chatItemLinkRef(BLADE, COPY)!;
    const link = { itemId: BLADE, ref, instance: chatLinkInstanceView(COPY) };
    const social = (server as any).social;
    const guild = vi.spyOn(social, 'guildChat').mockResolvedValue(false as never);
    const officer = vi.spyOn(social, 'officerChat').mockResolvedValue(false as never);
    say(server, a, `/g [[i:${BLADE}@${ref}]]`);
    // A plain line now sticks to guild: it must carry the same resolved link.
    say(server, a, `again [[i:${BLADE}@${ref}]]`);
    say(server, a, `/o [[i:${BLADE}@${ref}]]`);
    say(server, a, `still [[i:${BLADE}@${ref}]]`);
    expect(guild.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      [`[[i:${BLADE}@${ref}]]`, [link]],
      [`again [[i:${BLADE}@${ref}]]`, [link]],
    ]);
    expect(officer.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      [`[[i:${BLADE}@${ref}]]`, [link]],
      [`still [[i:${BLADE}@${ref}]]`, [link]],
    ]);
  });

  it('a delivered guild or officer line is logged for moderation, sticky lines included', async () => {
    const { server, a } = rig();
    const social = (server as any).social;
    vi.spyOn(social, 'guildChat').mockResolvedValue(true as never);
    vi.spyOn(social, 'officerChat').mockResolvedValue(true as never);
    const log = vi.spyOn((server as any).chatLog, 'log').mockImplementation(() => {});
    say(server, a, '/o first');
    say(server, a, 'sticky');
    await Promise.resolve();
    await Promise.resolve();
    expect(log.mock.calls.map((c: any[]) => [c[0].channel, c[0].message])).toEqual([
      ['officer', 'first'],
      ['officer', 'sticky'],
    ]);
  });
});
