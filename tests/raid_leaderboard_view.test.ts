// The leaderboard window's Raids tab: the pure core (raid_leaderboard_view.ts)
// and its markup builders (raid_leaderboard_html.ts).
//  - the loading / error / empty / ranked discriminators and the pager,
//  - row derivation per board (players: class, level, guild; guilds: members),
//  - the viewer's own row on each board,
//  - the switch model, and that the page's own kind wins over the switch,
//  - parity: the offline Sim's empty page and a ClientWorld-shaped page.
import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import {
  raidBoardSwitchHtml,
  raidHeaderHtml,
  raidPodiumSlot,
  raidRowHtml,
  raidScoringNoteHtml,
} from '../src/ui/raid_leaderboard_html';
import {
  buildRaidLeaderboardView,
  DEFAULT_RAID_BOARD,
  type RaidBoardViewer,
  type RaidLeaderboardRow,
  raidBoardSwitch,
} from '../src/ui/raid_leaderboard_view';
import type { RaidLeaderboardEntry, RaidLeaderboardPage } from '../src/world_api';

const VIEWER: RaidBoardViewer = { name: 'Aela', guild: 'Iron Oath' };

function entry(over: Partial<RaidLeaderboardEntry> = {}): RaidLeaderboardEntry {
  return { rank: 1, name: 'Aela', score: 10, normalClears: 4, heroicClears: 2, ...over };
}

function page(over: Partial<RaidLeaderboardPage> = {}): RaidLeaderboardPage {
  return {
    leaders: [entry()],
    page: 0,
    pageCount: 1,
    total: 1,
    pageSize: 50,
    kind: 'players',
    ...over,
  };
}

describe('buildRaidLeaderboardView', () => {
  it('passes the async discriminators through', () => {
    expect(buildRaidLeaderboardView({ kind: 'loading' })).toEqual({ kind: 'loading' });
    expect(buildRaidLeaderboardView({ kind: 'error' })).toEqual({ kind: 'error' });
  });

  it('lands the offline Sim (which ranks no raids) on the empty state of the asked board', async () => {
    const sim = new Sim({ seed: 1, playerClass: 'warrior', noPlayer: true });
    for (const kind of ['players', 'guilds'] as const) {
      const p = await sim.raidLeaderboard(kind);
      expect(p.kind).toBe(kind);
      expect(buildRaidLeaderboardView({ kind: 'page', page: p, viewer: VIEWER })).toEqual({
        kind: 'empty',
        board: kind,
      });
    }
  });

  it('derives player rows (known class only, guild tag, own row)', () => {
    const view = buildRaidLeaderboardView({
      kind: 'page',
      viewer: VIEWER,
      page: page({
        leaders: [
          entry({ cls: 'mage', level: 60, guild: 'Iron Oath' }),
          entry({ rank: 2, name: 'Borin', cls: 'pirate' as never, memberCount: 9 }),
        ],
        total: 2,
      }),
    });
    expect(view.kind).toBe('ranked');
    if (view.kind !== 'ranked') return;
    expect(view.rows).toEqual([
      {
        rank: 1,
        name: 'Aela',
        score: 10,
        normalClears: 4,
        heroicClears: 2,
        cls: 'mage',
        level: 60,
        guild: 'Iron Oath',
        memberCount: null,
        me: true,
      },
      {
        rank: 2,
        name: 'Borin',
        score: 10,
        normalClears: 4,
        heroicClears: 2,
        cls: null,
        level: null,
        guild: null,
        memberCount: null,
        me: false,
      },
    ]);
    expect(view.pager).toBeNull();
  });

  it('derives guild rows and marks the viewer guild, never a same-named character', () => {
    const view = buildRaidLeaderboardView({
      kind: 'page',
      viewer: VIEWER,
      page: page({
        kind: 'guilds',
        leaders: [
          entry({ name: 'Iron Oath', memberCount: 12, level: 60 }),
          entry({ rank: 2, name: 'Aela', memberCount: 3 }),
        ],
      }),
    });
    if (view.kind !== 'ranked') throw new Error('expected ranked');
    expect(view.board).toBe('guilds');
    expect(view.rows.map((r) => [r.name, r.memberCount, r.level, r.me])).toEqual([
      ['Iron Oath', 12, null, true],
      ['Aela', 3, null, false],
    ]);
    const unguilded = buildRaidLeaderboardView({
      kind: 'page',
      viewer: { name: 'Zed', guild: '' },
      page: page({ kind: 'guilds', leaders: [entry({ name: 'Oath' })] }),
    });
    if (unguilded.kind !== 'ranked') throw new Error('expected ranked');
    expect(unguilded.rows[0].me).toBe(false);
  });

  it('builds the pager from the server-clamped page', () => {
    const view = buildRaidLeaderboardView({
      kind: 'page',
      viewer: VIEWER,
      page: page({ page: 2, pageCount: 3, total: 120 }),
    });
    if (view.kind !== 'ranked') throw new Error('expected ranked');
    expect(view.page).toBe(2);
    expect(view.pager).toEqual({ page: 2, pageCount: 3, prevDisabled: false, nextDisabled: true });
  });

  it('is deterministic for the same input', () => {
    const input = { kind: 'page' as const, viewer: VIEWER, page: page() };
    expect(buildRaidLeaderboardView(input)).toEqual(buildRaidLeaderboardView(input));
  });
});

describe('raidBoardSwitch', () => {
  it('opens on the players board and marks exactly the active button', () => {
    expect(DEFAULT_RAID_BOARD).toBe('players');
    expect(raidBoardSwitch('guilds')).toEqual([
      { board: 'players', active: false },
      { board: 'guilds', active: true },
    ]);
  });
});

describe('raid leaderboard markup', () => {
  const row: RaidLeaderboardRow = {
    rank: 1,
    name: '<b>Aela</b>',
    score: 1234,
    normalClears: 4,
    heroicClears: 410,
    cls: 'mage',
    level: 60,
    guild: 'Iron & Oath',
    memberCount: null,
    me: true,
  };

  it('escapes names and spells every cell', () => {
    const html = raidRowHtml(row);
    expect(html).toContain('lb-row-raids lb-mine');
    expect(html).toContain('&lt;b&gt;Aela&lt;/b&gt;');
    expect(html).not.toContain('<b>Aela');
    expect(html).toContain('Iron &amp; Oath');
    expect(html).toContain('<span class="lb-raid-mid">60</span>');
    expect(html).toContain('<span class="lb-raid-heroic">410</span>');
    expect(html).toContain('<span class="lb-xp">1,234</span>');
  });

  it('shows members in the middle cell on the guilds board', () => {
    const html = raidRowHtml({
      ...row,
      cls: null,
      level: null,
      guild: null,
      memberCount: 12,
      me: false,
    });
    expect(html).toContain('<span class="lb-raid-mid">12</span>');
    expect(raidHeaderHtml('guilds')).toContain('Members');
    expect(raidHeaderHtml('players')).toContain('Raid Score');
  });

  it('renders the switch as a pressed-state group', () => {
    const html = raidBoardSwitchHtml(raidBoardSwitch('players'));
    expect(html).toContain('role="group"');
    expect(html).toContain('data-leaderboard-raid-board="players" aria-pressed="true"');
    expect(html).toContain('data-leaderboard-raid-board="guilds" aria-pressed="false"');
  });

  it('states the heroic weight, and the guild rule only on the guilds board', () => {
    expect(raidScoringNoteHtml('players')).toContain('A heroic kill scores 3.');
    expect(raidScoringNoteHtml('players')).not.toContain('current members');
    expect(raidScoringNoteHtml('guilds')).toContain('current members');
  });

  it('fills a podium card with the score and the kill split, or an unclaimed plinth', () => {
    const filled = raidPodiumSlot({ place: 1, rankText: '1', entry: row });
    expect(filled.filled).toBe(true);
    expect(filled.metricHtml).toBe('1,234');
    expect(filled.detailHtml).toContain('Heroic');
    const empty = raidPodiumSlot({ place: 3, rankText: '3', entry: null });
    expect(empty).toMatchObject({ filled: false, metricHtml: '', detailHtml: '' });
  });
});
