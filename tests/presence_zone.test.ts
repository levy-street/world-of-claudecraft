import { describe, expect, it, vi } from 'vitest';

// Mock the db layer so no Postgres is needed (mirrors who_filter/snapshots tests).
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

import { adminLiveLocation } from '../server/admin_live_location';
import { drainRelay } from '../server/discord_relay';
import { GameServer } from '../server/game';
import {
  arenaOrigin,
  battlegroundOrigin,
  delveOrigin,
  instanceOrigin,
  isRiftPos,
  riftInstanceOrigin,
  yumiMazeOrigin,
} from '../src/sim/data';

function makeServerWithPlayer(): { server: any; session: any; entity: any } {
  const server: any = new GameServer();
  const ws = { readyState: 1, send: () => {} };
  const session = server.join(ws, 1, 1, 'Tester', 'warrior', null);
  if ('error' in session) throw new Error(session.error);
  session.blockListLoaded = true;
  const entity = server.sim.entities.get(session.pid);
  return { server, session, entity };
}

describe('presenceOf zone resolution', () => {
  it('reports the overworld zone for a freshly spawned player', () => {
    const { server, session } = makeServerWithPlayer();
    const presence = server.presenceOf(session);
    expect(presence.zone).toBe('Eastbrook Vale');
    expect(presence.status).toBe('online');
  });

  it('names the dungeon and reports "dungeon" status when dungeonId is set', () => {
    const { server, session, entity } = makeServerWithPlayer();
    entity.dungeonId = 'hollow_crypt';
    const presence = server.presenceOf(session);
    expect(presence.zone).toBe('The Hollow Crypt');
    expect(presence.status).toBe('dungeon');
  });

  it('names the dungeon by instance position (no dungeonId on the player entity)', () => {
    const { server, session, entity } = makeServerWithPlayer();
    // Players moved into a dungeon get their position set to the instance origin
    // but never get e.dungeonId assigned, so the position must resolve the zone.
    entity.dungeonId = null;
    const origin = instanceOrigin(0, 0); // hollow_crypt is index 0
    entity.pos.x = origin.x;
    entity.pos.z = origin.z;
    const presence = server.presenceOf(session);
    expect(presence.zone).toBe('The Hollow Crypt');
    expect(presence.status).toBe('dungeon');
  });

  it('names the delve and reports "dungeon" status at a delve instance position', () => {
    const { server, session, entity } = makeServerWithPlayer();
    entity.dungeonId = null;
    const origin = delveOrigin(0, 0); // collapsed_reliquary is index 0
    entity.pos.x = origin.x;
    entity.pos.z = origin.z;
    const presence = server.presenceOf(session);
    expect(presence.zone).toBe('The Collapsed Reliquary');
    expect(presence.status).toBe('dungeon');
  });

  it('names the rift from entry to exit, then the overworld zone again', () => {
    const { server, session, entity } = makeServerWithPlayer();
    expect(server.presenceOf(session).zone).toBe('Eastbrook Vale');

    server.sim.enterRift(4242, 20, session.pid);
    expect(isRiftPos(entity.pos.x)).toBe(true);
    expect(server.presenceOf(session)).toMatchObject({ zone: 'Rift', status: 'dungeon' });

    server.sim.leaveRift(session.pid);
    expect(isRiftPos(entity.pos.x)).toBe(false);
    expect(server.presenceOf(session)).toMatchObject({ zone: 'Eastbrook Vale', status: 'online' });
  });

  it('names a treasure hoard, which borrows a rift slot, as a Buried Hoard', () => {
    const { server, session } = makeServerWithPlayer();
    server.sim.enterRift(4242, 20, session.pid);
    const run = server.sim.riftInstances.find((i: any) => i.partyKey !== null);
    run.vault = { rarity: 'common', ownerPid: session.pid, headCount: 1, level: 20 };
    expect(server.presenceOf(session)).toMatchObject({ zone: 'Buried Hoard', status: 'dungeon' });
  });

  it('never falls back to an overworld zone on any rift slot or floor', () => {
    const { server, session, entity } = makeServerWithPlayer();
    for (const [slot, floor] of [
      [0, 0],
      [0, 5],
      [63, 0],
    ]) {
      const origin = riftInstanceOrigin(slot, floor);
      entity.pos.x = origin.x;
      entity.pos.z = origin.z;
      expect(server.presenceOf(session).zone).toBe('Rift');
    }
  });

  it.each([
    ['The Ashen Coliseum', arenaOrigin(0)],
    ['Thornhollow Fields', battlegroundOrigin(0)],
    ['Protect Yumi', yumiMazeOrigin(0)],
  ])('names the PvP venue %s and keeps the ordinary status', (venue, origin) => {
    const { server, session, entity } = makeServerWithPlayer();
    const home = { x: entity.pos.x, z: entity.pos.z };
    entity.pos.x = origin.x;
    entity.pos.z = origin.z;
    expect(server.presenceOf(session)).toMatchObject({ zone: venue, status: 'online' });
    entity.inCombat = true;
    expect(server.presenceOf(session)).toMatchObject({ zone: venue, status: 'combat' });
    expect(adminLiveLocation(server.sim, entity)).toMatchObject({
      kind: 'pvp',
      zoneId: null,
      zone: venue,
      instance: null,
    });
    entity.inCombat = false;
    entity.pos.x = home.x;
    entity.pos.z = home.z;
    expect(server.presenceOf(session)).toMatchObject({ zone: 'Eastbrook Vale', status: 'online' });
  });

  it('gives a Discord community post the same location as presence', () => {
    const { server, session, entity } = makeServerWithPlayer();
    const postedZone = () => {
      server.relay.relayCooldown.clear();
      expect(server.relay.handleRelayCommand(session, '!lfg one more')).toBe(true);
      return drainRelay().map((item) => item.zone);
    };
    drainRelay();
    expect(postedZone()).toEqual(['Eastbrook Vale']);
    server.sim.enterRift(4242, 20, session.pid);
    expect(postedZone()).toEqual(['Rift']);
    server.sim.leaveRift(session.pid);
    // A player inside a dungeon carries no dungeonId, so only the position names it.
    const origin = instanceOrigin(0, 0);
    entity.pos.x = origin.x;
    entity.pos.z = origin.z;
    expect(postedZone()).toEqual(['The Hollow Crypt']);
    entity.pos.x = arenaOrigin(0).x;
    entity.pos.z = arenaOrigin(0).z;
    expect(postedZone()).toEqual(['The Ashen Coliseum']);
  });

  it('shows staff a rift, with the zone its entrance stands in', () => {
    const { server, session, entity } = makeServerWithPlayer();
    expect(adminLiveLocation(server.sim, entity).kind).toBe('overworld');
    server.sim.enterRift(4242, 20, session.pid);
    expect(adminLiveLocation(server.sim, entity)).toMatchObject({
      kind: 'rift',
      instance: 'Rift',
      zoneId: 'eastbrook_vale',
      poi: null,
    });
    server.sim.leaveRift(session.pid);
    expect(adminLiveLocation(server.sim, entity).kind).toBe('overworld');
  });

  it('reports "afk" status for an idle player flagged away in afk mode', () => {
    const { server, session } = makeServerWithPlayer();
    server.sim.meta(session.pid).away = { mode: 'afk', message: 'brb' };
    expect(server.presenceOf(session).status).toBe('afk');
  });

  it('does not report "afk" for the dnd away mode (private state)', () => {
    const { server, session } = makeServerWithPlayer();
    server.sim.meta(session.pid).away = { mode: 'dnd', message: 'raiding' };
    expect(server.presenceOf(session).status).toBe('online');
  });

  it('dead, dungeon, and combat all outrank afk', () => {
    const { server, session, entity } = makeServerWithPlayer();
    server.sim.meta(session.pid).away = { mode: 'afk', message: 'brb' };

    entity.dead = true;
    expect(server.presenceOf(session).status).toBe('dead');
    entity.dead = false;

    entity.dungeonId = 'hollow_crypt';
    expect(server.presenceOf(session).status).toBe('dungeon');
    entity.dungeonId = null;

    entity.inCombat = true;
    expect(server.presenceOf(session).status).toBe('combat');
    entity.inCombat = false;

    // With every higher-priority state cleared, afk shows through.
    expect(server.presenceOf(session).status).toBe('afk');
  });
});
