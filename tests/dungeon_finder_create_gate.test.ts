// @vitest-environment happy-dom
// The Groups board's Create Group gate (src/ui/dungeon_finder_create_gate_core.ts):
// every reason the board gives in place of the button, in priority order, the
// create form's level-locked rows, the notice painter's English text, and the
// real window for a level 15 solo character and a non-leader party member.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FINDER_ACTIVITIES,
  FINDER_ACTIVITY_CATALOGUE,
  type FinderActivity,
} from '../src/sim/content/dungeon_finder';
import { SMITH_HEART_PLAYABLE } from '../src/sim/content/smith_heart';
import { createGroupFormHtml } from '../src/ui/dungeon_create_form';
import {
  finderCreateBlock,
  finderCreateLockedOptions,
  finderCreateOptions,
} from '../src/ui/dungeon_finder_create_gate_core';
import { finderCreateGateHtml } from '../src/ui/dungeon_finder_navigation';
import { buildDungeonFinderView, type DungeonFinderViewInput } from '../src/ui/dungeon_finder_view';
import { DungeonFinderWindow } from '../src/ui/dungeon_finder_window';
import type { IWorld } from '../src/world_api';

vi.mock('../src/game/audio', () => ({ audio: { click: vi.fn() } }));

function activity(over: Partial<FinderActivity> & Pick<FinderActivity, 'id'>): FinderActivity {
  const base = FINDER_ACTIVITIES[0];
  return { ...base, dungeonId: over.id, ...over };
}

// A small synthetic catalogue so every branch is reachable on purpose.
const FIVE_A = activity({ id: 'five_a', kind: 'dungeon', minLevel: 10, maxLevel: 12, size: 5 });
const FIVE_B = activity({ id: 'five_b', kind: 'dungeon', minLevel: 14, maxLevel: 16, size: 5 });
const RAID = activity({ id: 'raid_a', kind: 'raid', minLevel: 20, maxLevel: 20, size: 10 });
const SOLO = activity({ id: 'solo_a', kind: 'solo', minLevel: 5, maxLevel: 20, size: 5 });
const SET = [FIVE_A, FIVE_B, RAID];

function gate(over: Partial<Parameters<typeof finderCreateBlock>[0]> = {}) {
  return finderCreateBlock({
    activities: SET,
    level: 11,
    partySize: 1,
    hasListing: false,
    isLeader: true,
    ...over,
  });
}

describe('finderCreateBlock reasons (priority order)', () => {
  it('lets the button show when some activity fits my level and has a free seat', () => {
    expect(gate()).toBeNull();
    expect(gate({ level: 20, partySize: 5 })).toBeNull();
  });

  it('names an open listing first, even over leadership and level', () => {
    expect(gate({ hasListing: true, isLeader: false, level: 1 })).toEqual({ reason: 'exists' });
  });

  it('names leadership next, even when my level would also block', () => {
    expect(gate({ isLeader: false, level: 1 })).toEqual({ reason: 'leader' });
    expect(gate({ isLeader: false })).toEqual({ reason: 'leader' });
  });

  it('gives the lowest level that opens a group activity, and the raid level', () => {
    // Below everything: the first dungeon opens at 10.
    expect(gate({ level: 5 })).toEqual({ reason: 'level', nextLevel: 10, raidLevel: 20 });
    expect(gate({ level: 9 })).toEqual({ reason: 'level', nextLevel: 10, raidLevel: 20 });
  });

  it('never caps a listing at maxLevel: above a band, the activity is still open', () => {
    // Level 13 is past five_a (10 to 12) and short of five_b: five_a lists.
    expect(gate({ level: 13 })).toBeNull();
    expect(gate({ level: 17 })).toBeNull();
    expect(finderCreateOptions(SET, 17, 1)).toEqual([
      { id: 'five_a', dungeonId: 'five_a', difficulty: 'normal', maxLevel: 12, overLevelCap: true },
      { id: 'five_b', dungeonId: 'five_b', difficulty: 'normal', maxLevel: 16, overLevelCap: true },
    ]);
    // Inside the band the option carries no over-level hint.
    expect(finderCreateOptions(SET, 11, 1)[0]).toMatchObject({ id: 'five_a', overLevelCap: false });
    // At exactly maxLevel the leader is still in range.
    expect(finderCreateOptions(SET, 12, 1)[0]).toMatchObject({ id: 'five_a', overLevelCap: false });
  });

  it('skips activities my party is already too big for when naming the next level', () => {
    expect(gate({ level: 5, partySize: 5 })).toEqual({
      reason: 'level',
      nextLevel: 20,
      raidLevel: 20,
    });
  });

  it('reports no level at all when nothing lies ahead', () => {
    expect(
      finderCreateBlock({ ...baseInput(), activities: [FIVE_A], level: 5, partySize: 5 }),
    ).toEqual({
      reason: 'level',
      nextLevel: null,
      raidLevel: null,
    });
  });

  it('reports a party already as large as every activity open at my level', () => {
    expect(gate({ level: 15, partySize: 5 })).toEqual({ reason: 'full', raidLevel: 20 });
    expect(finderCreateBlock({ ...baseInput(), activities: [FIVE_A], partySize: 5 })).toEqual({
      reason: 'full',
      raidLevel: null,
    });
  });

  it('never counts a solo activity, which the create form cannot list', () => {
    // The solo row fits level 7, but the create form only offers dungeons and
    // raids, so no option opens and the notice points at the dungeon at 10.
    expect(finderCreateOptions([SOLO, FIVE_A], 7, 1)).toEqual([]);
    expect(
      finderCreateBlock({ ...baseInput(), activities: [SOLO, FIVE_A, RAID], level: 7 }),
    ).toEqual({ reason: 'level', nextLevel: 10, raidLevel: 20 });
  });
});

function baseInput() {
  return { activities: SET, level: 11, partySize: 1, hasListing: false, isLeader: true };
}

describe('create form level-locked rows', () => {
  it('lists dungeons and raids outside my level that my group has room for', () => {
    expect(finderCreateLockedOptions(SET, 11, 1).map((o) => o.id)).toEqual(['five_b', 'raid_a']);
    expect(finderCreateLockedOptions(SET, 11, 1)[1]).toMatchObject({
      minLevel: 20,
      maxLevel: 20,
    });
    // A full party of five never sees five-player rows as locked by level.
    expect(finderCreateLockedOptions(SET, 11, 5).map((o) => o.id)).toEqual(['raid_a']);
    // Solo rows never appear: the form has no solo category.
    expect(finderCreateLockedOptions([SOLO], 30, 1)).toEqual([]);
  });

  it("never lists an unreleased activity (the Smith's Heart stays invisible)", () => {
    expect(SMITH_HEART_PLAYABLE).toBe(false);
    const unreleased = FINDER_ACTIVITY_CATALOGUE.filter((a) => a.released === false).map(
      (a) => a.id,
    );
    expect(unreleased.length).toBeGreaterThan(0);
    for (const level of [1, 15, 19, 20]) {
      const view = buildDungeonFinderView(viewInput({ playerLevel: level }));
      if (view.kind !== 'live') throw new Error('expected live view');
      const ids = [...view.board.createLocked, ...view.board.createOptions].map((o) => o.id);
      for (const id of unreleased) expect(ids).not.toContain(id);
    }
  });

  it('renders locked rows disabled with their level band, never selectable', () => {
    const view = buildDungeonFinderView(viewInput({ playerLevel: 17 }));
    if (view.kind !== 'live') throw new Error('expected live view');
    const root = document.createElement('div');
    root.innerHTML = createGroupFormHtml(view.board, view.queue, {
      kind: 'raid',
      activity: null,
      role: null,
      tags: new Set(),
      guildOnly: false,
      partyRoles: new Map(),
    });
    const raids = [...root.querySelectorAll<HTMLButtonElement>('[data-createopt]')];
    expect(raids.length).toBeGreaterThan(0);
    for (const button of raids) {
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('aria-checked')).toBe('false');
      expect(button.querySelector('.df-difficulty-level')?.textContent).toBe('Requires level 20');
      // The level caption is part of the accessible name.
      const ids = button.getAttribute('aria-labelledby')?.split(' ') ?? [];
      expect(ids).toContain(button.querySelector('.df-difficulty-level')?.id);
    }
    expect(root.querySelector('.df-activity-group--locked')).not.toBeNull();
    expect(root.querySelector('[data-act="create"]')?.hasAttribute('disabled')).toBe(true);
    // The empty-category line still heads the list; the locked raids say why.
    expect(root.querySelector('.df-create > p.df-note')).not.toBeNull();
    expect(root.textContent).toContain('No eligible activities in this category.');
    expect(root.querySelector('[role="radiogroup"] .df-note')).toBeNull();
  });

  it('keeps a mixed group: the open difficulty selectable, the locked one captioned', () => {
    const view = buildDungeonFinderView(viewInput({ playerLevel: 17 }));
    if (view.kind !== 'live') throw new Error('expected live view');
    const root = document.createElement('div');
    root.innerHTML = createGroupFormHtml(view.board, view.queue, {
      kind: 'dungeon',
      // Lower dungeons list too now (no maxLevel cap), so pick the Temple.
      activity: 'drowned_temple_normal',
      role: 'tank',
      tags: new Set(),
      guildOnly: false,
      partyRoles: new Map(),
    });
    const normal = root.querySelector<HTMLButtonElement>(
      '[data-createopt="drowned_temple_normal"]',
    );
    const heroic = root.querySelector<HTMLButtonElement>(
      '[data-createopt="drowned_temple_heroic"]',
    );
    expect(normal?.disabled).toBe(false);
    expect(normal?.getAttribute('aria-checked')).toBe('true');
    expect(normal?.querySelector('.df-difficulty-level')).toBeNull();
    expect(heroic?.disabled).toBe(true);
    expect(heroic?.querySelector('.df-difficulty-level')?.textContent).toBe('Requires level 20');
    // A group with one open difficulty is not dimmed as a whole.
    expect(
      root
        .querySelector('[data-dungeon="drowned_temple"]')
        ?.classList.contains('df-activity-group--locked'),
    ).toBe(false);
  });
});

describe('create form over-level hint (anti-boost)', () => {
  function form(level: number, activity: string | null): HTMLElement {
    const view = buildDungeonFinderView(viewInput({ playerLevel: level }));
    if (view.kind !== 'live') throw new Error('expected live view');
    const root = document.createElement('div');
    root.innerHTML = createGroupFormHtml(view.board, view.queue, {
      kind: 'dungeon',
      activity,
      role: 'tank',
      tags: new Set(),
      guildOnly: false,
      partyRoles: new Map(),
    });
    return root;
  }

  it('warns a leader above the picked activity that kill XP stops, and still lets it publish', () => {
    const root = form(15, 'hollow_crypt_normal');
    expect(root.querySelector('.df-create-over-level')?.textContent).toBe(
      "You are above this activity's level range (up to 10). Enemies 5 or more levels below the group's highest member give no kill experience to anyone in the group.",
    );
    expect(root.querySelector('[data-act="create"]')?.hasAttribute('disabled')).toBe(false);
  });

  it('says nothing to a leader inside the band', () => {
    expect(form(8, 'hollow_crypt_normal').querySelector('.df-create-over-level')).toBeNull();
  });
});

function viewInput(over: Partial<DungeonFinderViewInput> = {}): DungeonFinderViewInput {
  return {
    info: {
      roles: ['tank'],
      eligibleRoles: ['tank', 'dps'],
      queue: null,
      cooldown: 0,
      proposal: null,
      myListing: null,
      myApplication: null,
    },
    board: [],
    playerLevel: 15,
    playerClass: 'warrior',
    playerId: 1,
    specRole: null,
    party: null,
    partyLeaderName: null,
    lockouts: [],
    tab: 'board',
    selectedActivityId: null,
    stagedActivityIds: [],
    ...over,
  };
}

describe('view core wiring on the real catalogue', () => {
  function board(over: Partial<DungeonFinderViewInput> = {}) {
    const view = buildDungeonFinderView(viewInput(over));
    if (view.kind !== 'live') throw new Error('expected live view');
    return view.board;
  }

  it('a level 15 solo character may list the lower dungeons it has outgrown', () => {
    expect(board().createBlock).toBeNull();
    const crypt = board().createOptions.find((o) => o.id === 'hollow_crypt_normal');
    expect(crypt).toMatchObject({ maxLevel: 10, overLevelCap: true });
    // Below every dungeon's minLevel the notice still names the next level.
    const first = Math.min(
      ...FINDER_ACTIVITIES.filter((a) => a.kind === 'dungeon').map((a) => a.minLevel),
    );
    expect(board({ playerLevel: first - 1 }).createBlock).toMatchObject({
      reason: 'level',
      nextLevel: first,
    });
  });

  it('a level 20 leader can create; a non-leader member is told why not', () => {
    expect(board({ playerLevel: 20 }).createBlock).toBeNull();
    expect(board({ party: { leader: 2, size: 2 } }).createBlock).toEqual({ reason: 'leader' });
  });

  it('a leader with a listing is pointed at it', () => {
    const myListing = { id: 4, activityId: 'drowned_temple_normal', tags: [], applicants: [] };
    const info = viewInput().info as NonNullable<DungeonFinderViewInput['info']>;
    expect(board({ playerLevel: 17, info: { ...info, myListing } }).createBlock).toEqual({
      reason: 'exists',
    });
  });

  it('a full party of five below the raid level is told it is full', () => {
    expect(board({ playerLevel: 17, party: { leader: 1, size: 5 } }).createBlock).toEqual({
      reason: 'full',
      raidLevel: 20,
    });
  });

  it('a level change repaints: the gate rides the render-skip signature', () => {
    const a = buildDungeonFinderView(viewInput({ playerLevel: 15 }));
    const b = buildDungeonFinderView(viewInput({ playerLevel: 16 }));
    if (a.kind !== 'live' || b.kind !== 'live') throw new Error('expected live view');
    expect(a.sig).not.toBe(b.sig);
  });
});

describe('notice painter (English source)', () => {
  function text(html: string): string[] {
    const root = document.createElement('div');
    root.innerHTML = html;
    return [...root.querySelectorAll('p')].map((p) => p.textContent ?? '');
  }

  it('words each reason, adding the raid line only when it is news', () => {
    expect(text(finderCreateGateHtml({ reason: 'exists' }))).toEqual([
      'Your group is already listed.',
      'Close your listing to publish a different one.',
    ]);
    expect(text(finderCreateGateHtml({ reason: 'leader' }))).toEqual([
      'Only your party leader can publish a listing.',
    ]);
    expect(text(finderCreateGateHtml({ reason: 'level', nextLevel: 16, raidLevel: 20 }))).toEqual([
      'Reach level 16 to create a group.',
      'Raids open at level 20.',
    ]);
    expect(text(finderCreateGateHtml({ reason: 'level', nextLevel: 20, raidLevel: 20 }))).toEqual([
      'Reach level 20 to create a group.',
    ]);
    expect(
      text(finderCreateGateHtml({ reason: 'level', nextLevel: null, raidLevel: null })),
    ).toEqual(['No group activity matches your level.']);
    expect(text(finderCreateGateHtml({ reason: 'full', raidLevel: 20 }))).toEqual([
      'Your party is already full for every activity at your level.',
      'Raids open at level 20.',
    ]);
    expect(text(finderCreateGateHtml({ reason: 'full', raidLevel: null }))).toEqual([
      'Your party is already full for every activity at your level.',
    ]);
  });
});

describe('Groups board window', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  function open(level: number, partyInfo: unknown = null) {
    const root = document.createElement('div');
    root.id = 'dungeon-finder-window';
    document.body.append(root);
    const world = {
      partyInfo,
      player: { level },
      playerId: 1,
      cfg: { playerClass: 'warrior' },
      talentRole: 'tank',
      talentSpec: 'protection',
      dungeonFinderBoard: [],
      raidLockouts: () => [],
      dungeonFinderInfo: {
        roles: ['tank'],
        eligibleRoles: ['tank'],
        cooldown: 0,
        queue: null,
        proposal: null,
        myListing: null,
        myApplication: null,
      },
    };
    const window = new DungeonFinderWindow({
      root: () => root,
      world: () => world as unknown as IWorld,
      closeOthers: vi.fn(),
      captureFocus: () => null,
      restoreFocus: vi.fn(),
      hideTooltip: vi.fn(),
      showOnMap: vi.fn(),
      itemIcon: () => '',
      itemTooltip: () => '',
      moneyHtml: () => '',
      attachTooltip: vi.fn(),
    });
    window.open();
    return root;
  }

  it('a level 15 solo character keeps the button: outgrown dungeons still list', () => {
    const root = open(15);
    expect(root.querySelector('[data-start-create]')).not.toBeNull();
    expect(root.querySelector('.df-create-gate')).toBeNull();
  });

  it('a level 5 solo character sees why, not a silent gap', () => {
    const root = open(5);
    expect(root.querySelector('[data-start-create]')).toBeNull();
    const notice = root.querySelector('.df-navigation .df-create-gate');
    expect(notice?.getAttribute('data-create-gate')).toBe('level');
    expect(notice?.textContent).toContain('Reach level 7 to create a group.');
    expect(notice?.textContent).toContain('Raids open at level 20.');
    expect(root.querySelector('.df-board-empty')?.textContent).toBe('No listings right now.');
  });

  it('a non-leader party member is told only the leader can publish', () => {
    const root = open(20, {
      leader: 2,
      members: [
        { pid: 2, name: 'Lead', cls: 'priest', level: 20 },
        { pid: 1, name: 'Me', cls: 'warrior', level: 20 },
      ],
    });
    expect(root.querySelector('[data-start-create]')).toBeNull();
    expect(root.querySelector('.df-create-gate')?.textContent).toBe(
      'Only your party leader can publish a listing.',
    );
    expect(root.querySelector('.df-board-empty')?.textContent).toBe('No listings right now.');
  });

  it('a full party of five below the raid level is told it is full (ClientWorld-shaped roster)', () => {
    // The online mirror decodes partyInfo from JSON; the roster includes me.
    const members = [1, 2, 3, 4, 5].map((pid) => ({
      pid,
      name: `M${pid}`,
      cls: 'warrior',
      level: 17,
    }));
    const root = open(17, JSON.parse(JSON.stringify({ leader: 1, members, junk: 1 })));
    expect(root.querySelector('[data-start-create]')).toBeNull();
    const notice = root.querySelector('.df-create-gate');
    expect(notice?.getAttribute('data-create-gate')).toBe('full');
    expect(notice?.getAttribute('role')).toBe('note');
    expect(notice?.textContent).toContain(
      'Your party is already full for every activity at your level.',
    );
    expect(notice?.textContent).toContain('Raids open at level 20.');
  });

  it('a level 20 solo character keeps the button and the invitation', () => {
    const root = open(20);
    expect(root.querySelector('[data-start-create]')).not.toBeNull();
    expect(root.querySelector('.df-create-gate')).toBeNull();
    expect(root.querySelector('.df-board-empty')?.textContent).toBe(
      'No listings right now. Publish one!',
    );
  });
});
