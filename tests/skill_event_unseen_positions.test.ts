// Footprints in Ash: an unseen fighter (`eventUnseen`) reaches no other client
// through the entity stream (server/entity_observation.ts), so no other
// position readout may carry them either. Pinned here for every one of them:
// the shared rule (src/sim/party_frame_info.ts positionHiddenFrom and
// partyFramePosition), the offline party frame (collectPartyInfo), the server
// party wire (shared projection rows, server/party_frame_projection.ts), and
// the friend and guild presence row (GameServer.presenceOf, which also feeds
// the socialpos push). The fighter always sees their own live position.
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
import { partyFramePosition, positionHiddenFrom } from '../src/sim/party_frame_info';
import type { ActiveSkillEvent } from '../src/sim/pvp/skill_events';
import { Sim } from '../src/sim/sim';
import type { PartyInfo } from '../src/world_api';

const CENTRE = { x: 120, z: -40 };

function fakeEvent(): ActiveSkillEvent {
  // Only the centre is read by the position rule; the rest never ticks here.
  return { ...CENTRE, kind: 'footprints', phase: 'running', participants: [] } as never;
}

function rowOf(info: PartyInfo | null, pid: number): { x: number; z: number } {
  const m = info?.members.find((r) => r.pid === pid);
  if (!m) throw new Error(`no party row for ${pid}`);
  return { x: m.x, z: m.z };
}

describe('the unseen position rule', () => {
  it('hides an unseen fighter from everyone but themselves', () => {
    const e = { id: 7, eventUnseen: true, pos: { x: 3.5, y: 0, z: 9.25 } };
    expect(positionHiddenFrom(e, 7)).toBe(false);
    expect(positionHiddenFrom(e, 8)).toBe(true);
    expect(positionHiddenFrom(e, -1)).toBe(true);
    expect(positionHiddenFrom({ ...e, eventUnseen: undefined }, 8)).toBe(false);
  });

  it('pins the party frame position to the event centre for others, live for self', () => {
    const e = { id: 7, eventUnseen: true, pos: { x: 3.5, y: 0, z: 9.25 } };
    expect(partyFramePosition(e, 8, CENTRE)).toEqual(CENTRE);
    expect(partyFramePosition(e, 7, CENTRE)).toEqual({ x: 3.5, z: 9.25 });
    const seen = { ...e, eventUnseen: undefined };
    expect(partyFramePosition(seen, 8, CENTRE)).toEqual({ x: 3.5, z: 9.25 });
  });
});

describe('the offline party frame (collectPartyInfo)', () => {
  it('pins an unseen partner to the centre and keeps your own row live', () => {
    const sim = new Sim({ seed: 42, playerClass: 'warrior' });
    const me = sim.primaryId;
    const other = sim.addPlayer('mage', 'Bet');
    sim.partyInvite(other, me);
    sim.partyAccept(other);
    const otherE = sim.entities.get(other);
    const meE = sim.entities.get(me);
    if (!otherE || !meE) throw new Error('missing entities');
    otherE.pos.x = 11.5;
    otherE.pos.z = 22.5;
    expect(rowOf(sim.partyInfo, other)).toEqual({ x: 11.5, z: 22.5 });

    sim.skillEventState.active = fakeEvent();
    otherE.eventUnseen = true;
    expect(rowOf(sim.partyInfo, other)).toEqual(CENTRE);

    meE.eventUnseen = true;
    expect(rowOf(sim.partyInfo, me)).toEqual({ x: meE.pos.x, z: meE.pos.z });
  });
});

describe('the server party wire and presence', () => {
  function serverWithParty() {
    // biome-ignore lint/suspicious/noExplicitAny: reaching private GameServer seams, as presence_zone.test.ts does
    const server: any = new GameServer();
    const ws = { readyState: 1, send: () => {} };
    const a = server.join(ws, 1, 1, 'Aleph', 'warrior', null);
    const b = server.join(ws, 2, 2, 'Bet', 'mage', null);
    if ('error' in a || 'error' in b) throw new Error('join failed');
    server.sim.partyInvite(b.pid, a.pid);
    server.sim.partyAccept(b.pid);
    return { server, a, b };
  }

  it('sends the unseen member live to themselves and pinned to everyone else', () => {
    const { server, a, b } = serverWithParty();
    const bE = server.sim.entities.get(b.pid);
    bE.pos.x = 33.333;
    bE.pos.z = 44.444;
    server.sim.skillEventState.active = fakeEvent();
    bE.eventUnseen = true;
    server.partyFrameProjectionCache.beginBroadcast();
    // The projection row is shared by the whole party in one pass: build it
    // for the partner first, then make sure the member still gets the truth.
    expect(rowOf(server.partyWire(a.pid), b.pid)).toEqual(CENTRE);
    expect(rowOf(server.partyWire(b.pid), b.pid)).toEqual({ x: 33.33, z: 44.44 });

    server.partyFrameProjectionCache.beginBroadcast();
    expect(rowOf(server.partyWire(b.pid), b.pid)).toEqual({ x: 33.33, z: 44.44 });
    expect(rowOf(server.partyWire(a.pid), b.pid)).toEqual(CENTRE);

    // Revealed again: everyone gets the live position.
    delete bE.eventUnseen;
    server.partyFrameProjectionCache.beginBroadcast();
    expect(rowOf(server.partyWire(a.pid), b.pid)).toEqual({ x: 33.33, z: 44.44 });
  });

  it('drops the position from an unseen fighter presence row (friends, guild, socialpos)', () => {
    const { server, b } = serverWithParty();
    const bE = server.sim.entities.get(b.pid);
    const before = server.presenceOf(b);
    expect(typeof before.x).toBe('number');
    expect(typeof before.z).toBe('number');
    server.sim.skillEventState.active = fakeEvent();
    bE.eventUnseen = true;
    const hidden = server.presenceOf(b);
    expect(hidden.x).toBeUndefined();
    expect(hidden.z).toBeUndefined();
    expect(hidden.zone).toBe(before.zone);
  });
});
