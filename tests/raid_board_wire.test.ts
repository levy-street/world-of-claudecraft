// ClientWorld's raid board wire helpers (src/net/raid_board_wire.ts): the
// request path and the trust-boundary decode of a served page.
import { describe, expect, it } from 'vitest';
import {
  decodeRaidBoardEntry,
  decodeRaidBoardPage,
  emptyRaidBoardPage,
  raidBoardPath,
} from '../src/net/raid_board_wire';

describe('raid board wire', () => {
  it('builds the shared ?board= path for each kind', () => {
    expect(raidBoardPath('players', 0, 50)).toBe('/api/leaderboard?board=raids&page=0&pageSize=50');
    expect(raidBoardPath('guilds', 2, 25)).toBe(
      '/api/leaderboard?board=raidGuilds&page=2&pageSize=25',
    );
  });

  it('keeps a well-formed row and drops unknown optional values', () => {
    expect(
      decodeRaidBoardEntry({
        rank: 1,
        name: 'Aela',
        score: 10,
        normalClears: 4,
        heroicClears: 2,
        cls: 'mage',
        level: 60,
        guild: 'Oath',
        realm: 'Claudemoon',
      }),
    ).toEqual({
      rank: 1,
      name: 'Aela',
      score: 10,
      normalClears: 4,
      heroicClears: 2,
      cls: 'mage',
      level: 60,
      guild: 'Oath',
      realm: 'Claudemoon',
    });
    expect(
      decodeRaidBoardEntry({
        rank: 2,
        name: 'B',
        score: 1,
        normalClears: 1,
        heroicClears: 0,
        cls: 'pirate',
        guild: '',
      }),
    ).toEqual({ rank: 2, name: 'B', score: 1, normalClears: 1, heroicClears: 0 });
  });

  it('drops a row missing its name or any count', () => {
    const ok = { rank: 1, name: 'A', score: 1, normalClears: 1, heroicClears: 0 };
    expect(decodeRaidBoardEntry(ok)).not.toBeNull();
    for (const bad of [
      { ...ok, name: '' },
      { ...ok, rank: 0 },
      { ...ok, score: undefined },
      { ...ok, normalClears: -1 },
      { ...ok, heroicClears: 'x' },
      null,
      'row',
    ]) {
      expect(decodeRaidBoardEntry(bad)).toBeNull();
    }
  });

  it('tags the page with the requested kind and survives a foreign body', () => {
    const page = decodeRaidBoardPage(
      {
        leaders: [
          { rank: 1, name: 'A', score: 3, normalClears: 0, heroicClears: 1, memberCount: 5 },
          // An XP-board row (an older server ignoring ?board): no score, dropped.
          { rank: 2, name: 'X', lifetimeXp: 99 },
        ],
        page: 0,
        pageCount: 1,
        total: 1,
        pageSize: 50,
        kind: 'players',
      },
      'guilds',
      0,
      50,
    );
    expect(page.kind).toBe('guilds');
    expect(page.leaders.map((e) => e.name)).toEqual(['A']);
    expect(page.leaders[0].memberCount).toBe(5);
    expect(decodeRaidBoardPage('nope', 'players', 3, 50)).toEqual({
      leaders: [],
      page: 3,
      pageCount: 1,
      total: 0,
      pageSize: 50,
      kind: 'players',
    });
    expect(emptyRaidBoardPage('guilds', 50)).toEqual({
      leaders: [],
      page: 0,
      pageCount: 1,
      total: 0,
      pageSize: 50,
      kind: 'guilds',
    });
  });
});
