// The raid board's server read: entry mapping, the cached + single-flight
// read per (kind, scope), the moderation bust, the cold-failure degrade, and
// the served body both dispatch arms share; plus the leaderboard route fork.
import type * as http from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  configureLeaderboardRuntime,
  resetLeaderboardRuntimeForTests,
  routes,
} from '../../server/leaderboard';
import {
  buildRaidBoard,
  bustRaidBoardCaches,
  getRaidBoard,
  RAID_BOARD_TTL_MS,
  raidGuildEntries,
  raidPlayerEntries,
  resetRaidBoardForTests,
  serveRaidBoard,
  setRaidBoardReadsForTests,
} from '../../server/raid_board';
import type { RaidGuildRow, RaidPlayerRow } from '../../server/raid_board_db';
import { decodeRaidBoardPage } from '../../src/net/raid_board_wire';
import { type FakeRes, fakeCtx } from './helpers';

function player(name: string, score: number, guild: string | null = null): RaidPlayerRow {
  return {
    name,
    class: 'priest',
    level: 60,
    realm: 'Claudemoon',
    guild,
    normalClears: score,
    heroicClears: 0,
    score,
  };
}

function guildRow(name: string, score: number): RaidGuildRow {
  return { name, realm: 'Claudemoon', memberCount: 7, normalClears: score, heroicClears: 0, score };
}

afterEach(() => {
  resetRaidBoardForTests();
  resetLeaderboardRuntimeForTests();
  vi.restoreAllMocks();
});

describe('raid board entry mapping', () => {
  it('ranks player rows by position and keeps absent fields off the wire', () => {
    const realm = raidPlayerEntries([player('A', 9, 'Oath'), player('B', 4)], 'realm');
    expect(realm).toEqual([
      {
        rank: 1,
        name: 'A',
        score: 9,
        normalClears: 9,
        heroicClears: 0,
        cls: 'priest',
        level: 60,
        guild: 'Oath',
      },
      { rank: 2, name: 'B', score: 4, normalClears: 4, heroicClears: 0, cls: 'priest', level: 60 },
    ]);
    expect(raidPlayerEntries([player('A', 9)], 'global')[0].realm).toBe('Claudemoon');
  });

  it('carries the member count on guild rows and the realm only when global', () => {
    expect(raidGuildEntries([guildRow('Oath', 12)], 'realm')).toEqual([
      { rank: 1, name: 'Oath', score: 12, normalClears: 12, heroicClears: 0, memberCount: 7 },
    ]);
    expect(raidGuildEntries([guildRow('Oath', 12)], 'global')[0].realm).toBe('Claudemoon');
  });
});

describe('raid board cache', () => {
  it('reads each (kind, scope) through its own single-flight cache', async () => {
    const players = vi.fn(async (_l: number, o: { global?: boolean }) => [
      player(o.global ? 'G' : 'R', 3),
    ]);
    const guilds = vi.fn(async () => [guildRow('Oath', 5)]);
    setRaidBoardReadsForTests({ players, guilds });
    const [a, b] = await Promise.all([
      getRaidBoard('players', 'realm'),
      getRaidBoard('players', 'realm'),
    ]);
    expect(a).toBe(b);
    expect(players).toHaveBeenCalledTimes(1);
    expect(players).toHaveBeenCalledWith(1000, { global: false });
    expect((await getRaidBoard('players', 'global'))[0].name).toBe('G');
    expect(players).toHaveBeenLastCalledWith(1000, { global: true });
    expect((await getRaidBoard('guilds', 'realm'))[0].memberCount).toBe(7);
    expect(guilds).toHaveBeenCalledTimes(1);
    // Warm: no further reads.
    await getRaidBoard('players', 'realm');
    expect(players).toHaveBeenCalledTimes(2);
    expect(Object.isFrozen(a)).toBe(true);
  });

  it('refreshes after the moderation bust', async () => {
    let name = 'Before';
    const players = vi.fn(async () => [player(name, 1)]);
    setRaidBoardReadsForTests({ players, guilds: async () => [] });
    expect((await getRaidBoard('players', 'realm'))[0].name).toBe('Before');
    name = 'After';
    bustRaidBoardCaches();
    expect((await getRaidBoard('players', 'realm'))[0].name).toBe('After');
    expect(players).toHaveBeenCalledTimes(2);
  });

  it('refreshes each board after the 30 s TTL, not before', async () => {
    expect(RAID_BOARD_TTL_MS).toBe(30_000);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-01T00:00:00Z'));
      const players = vi.fn(async () => [player('A', 1)]);
      setRaidBoardReadsForTests({ players, guilds: async () => [] });
      await getRaidBoard('players', 'realm');
      vi.setSystemTime(new Date('2026-12-01T00:00:29Z'));
      await getRaidBoard('players', 'realm');
      expect(players).toHaveBeenCalledTimes(1);
      vi.setSystemTime(new Date('2026-12-01T00:00:31Z'));
      await getRaidBoard('players', 'realm');
      expect(players).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('the bust drops all four (kind, scope) caches', async () => {
    const players = vi.fn(async () => [player('A', 1)]);
    const guilds = vi.fn(async () => [guildRow('Oath', 1)]);
    setRaidBoardReadsForTests({ players, guilds });
    for (const kind of ['players', 'guilds'] as const) {
      for (const scope of ['realm', 'global'] as const) await getRaidBoard(kind, scope);
    }
    expect(players).toHaveBeenCalledTimes(2);
    expect(guilds).toHaveBeenCalledTimes(2);
    bustRaidBoardCaches();
    for (const kind of ['players', 'guilds'] as const) {
      for (const scope of ['realm', 'global'] as const) await getRaidBoard(kind, scope);
    }
    expect(players).toHaveBeenCalledTimes(4);
    expect(guilds).toHaveBeenCalledTimes(4);
  });

  it('degrades a cold guild read failure to an empty board too', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setRaidBoardReadsForTests({
      players: async () => [],
      guilds: async () => {
        throw new Error('db down');
      },
    });
    expect(await getRaidBoard('guilds', 'global')).toEqual([]);
  });

  it('degrades a cold read failure to an empty board, never a throw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setRaidBoardReadsForTests({
      players: async () => {
        throw new Error('db down');
      },
      guilds: async () => [],
    });
    expect(await getRaidBoard('players', 'realm')).toEqual([]);
  });
});

describe('raid board body', () => {
  it('pages the window and names the board and kind', () => {
    const entries = raidPlayerEntries(
      Array.from({ length: 5 }, (_, i) => player(`P${i}`, 10 - i)),
      'realm',
    );
    const body = buildRaidBoard('Claudemoon', 'realm', 'players', entries, 1, 2) as Record<
      string,
      unknown
    >;
    expect(body).toMatchObject({
      realm: 'Claudemoon',
      scope: 'realm',
      board: 'raids',
      metric: 'raidScore',
      kind: 'players',
      page: 1,
      pageCount: 3,
      total: 5,
      pageSize: 2,
    });
    expect((body.leaders as { name: string }[]).map((e) => e.name)).toEqual(['P2', 'P3']);
  });

  it('serves through the cache for the requested kind', async () => {
    setRaidBoardReadsForTests({
      players: async () => [],
      guilds: async () => [guildRow('Oath', 2)],
    });
    const body = (await serveRaidBoard('Claudemoon', 'global', 'guilds', 0, 50)) as Record<
      string,
      unknown
    >;
    expect(body.kind).toBe('guilds');
    expect(body.scope).toBe('global');
    expect(body.total).toBe(1);
  });
});

describe('leaderboard route raid fork', () => {
  function captured(res: http.ServerResponse): Record<string, unknown> {
    return JSON.parse((res as unknown as FakeRes).body ?? 'null');
  }
  const handler = routes.find((r) => r.path === '/api/leaderboard')?.handler;

  it('serves ?board=raids and ?board=raidGuilds from the raid board, never the XP board', async () => {
    const getLeaderboard = vi.fn(async () => []);
    configureLeaderboardRuntime({ getLeaderboard } as never);
    setRaidBoardReadsForTests({
      players: async () => [player('Aela', 7)],
      guilds: async () => [guildRow('Oath', 9), guildRow('Ash', 3)],
    });
    const p = fakeCtx({ method: 'GET', url: '/api/leaderboard', query: { board: 'raids' } });
    await handler?.(p);
    const pb = captured(p.res);
    expect(pb).toMatchObject({ board: 'raids', kind: 'players', metric: 'raidScore', total: 1 });
    const g = fakeCtx({
      method: 'GET',
      url: '/api/leaderboard',
      query: { board: 'raidGuilds', scope: 'global', pageSize: '1', page: '1' },
    });
    await handler?.(g);
    const gb = captured(g.res);
    expect(gb).toMatchObject({ kind: 'guilds', scope: 'global', page: 1, pageSize: 1, total: 2 });
    expect((gb.leaders as { name: string }[])[0].name).toBe('Ash');
    expect(getLeaderboard).not.toHaveBeenCalled();
  });
});

describe('raid board wire round trip', () => {
  // The server body through JSON and the client decoder: a renamed field or a
  // string count would drop every row online and paint an empty board.
  it('every served player and guild row survives the client decoder', () => {
    const players = raidPlayerEntries(
      [player('Aela', 9, 'Oath'), { ...player('Bryn', 4), heroicClears: 1, score: 7 }],
      'global',
    );
    const guilds = raidGuildEntries([guildRow('Oath', 12), guildRow('Ember', 3)], 'realm');
    for (const [kind, entries] of [
      ['players', players],
      ['guilds', guilds],
    ] as const) {
      const wire = JSON.parse(
        JSON.stringify(buildRaidBoard('Claudemoon', 'realm', kind, entries, 0, 50)),
      );
      const decoded = decodeRaidBoardPage(wire, kind, 0, 50);
      expect(decoded.kind).toBe(kind);
      expect(decoded.leaders).toEqual(entries);
    }
  });
});
