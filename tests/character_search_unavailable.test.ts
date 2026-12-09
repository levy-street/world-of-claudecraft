// @vitest-environment happy-dom

// A failed character search (the shared public-read 429, a network error, an
// expired token) used to resolve as an empty result, so the Social window told
// the player "There is no player named X" about a player who exists. The online
// world now REJECTS on failure: the add-by-name flow shows a distinct "search
// unavailable" notice, and the two typeaheads just show no suggestions.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MailboxWindow, type MailboxWindowDeps } from '../src/ui/mailbox_window';
import { SocialWindow, type SocialWindowDeps } from '../src/ui/social_window';
import type { CharacterSearchResult, IWorld } from '../src/world_api';
import { bareClient } from './helpers/bare_client';

type Search = (q: string) => Promise<CharacterSearchResult[]>;

const BO: CharacterSearchResult = { name: 'Bo', cls: 'mage', level: 3 };
const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('ClientWorld.searchCharacters failure contract', () => {
  const world = () => bareClient(1, { base: 'http://test', token: 't' });

  it('rejects on a non-ok response instead of resolving empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) })),
    );
    await expect(world().searchCharacters('Bo')).rejects.toThrow();
  });

  it('rejects on a network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('network down');
      }),
    );
    await expect(world().searchCharacters('Bo')).rejects.toThrow();
  });

  it('resolves the results, and an honest empty list, on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ results: [BO] }) })),
    );
    await expect(world().searchCharacters('Bo')).resolves.toEqual([BO]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ results: [] }) })),
    );
    await expect(world().searchCharacters('Zz')).resolves.toEqual([]);
  });

  it('resolves empty without a request for a blank query', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(world().searchCharacters('   ')).resolves.toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('social window: a failed search is not "no such player"', () => {
  let root: HTMLElement;
  let friendAdd: ReturnType<typeof vi.fn>;
  let ignoreAdd: ReturnType<typeof vi.fn>;
  let blockAdd: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    friendAdd = vi.fn();
    ignoreAdd = vi.fn();
    blockAdd = vi.fn();
  });

  function openFriends(search: Search): void {
    root = document.createElement('div');
    root.id = 'social-window';
    document.body.appendChild(root);
    const noop = (): void => {};
    const deps: SocialWindowDeps = {
      root: () => root,
      world: () =>
        ({
          playerId: 7,
          player: { id: 7, name: 'Aleron' },
          realm: 'Ashenvale',
          socialInfo: { friends: [], ignores: [], blocks: [], guild: null },
          partyInfo: null,
          searchCharacters: search,
          friendAdd,
          ignoreAdd,
          blockAdd,
        }) as unknown as IWorld,
      closeOthers: noop,
      hideTooltip: noop,
      captureFocus: () => null,
      restoreFocus: noop,
      showPrompt: noop,
      startWhisper: noop,
      openSelfMenu: noop,
      openUnitMenu: noop,
      openNameMenu: noop,
      isMobileLayout: () => false,
    };
    new SocialWindow(deps).toggle();
  }

  const friendInput = (): HTMLInputElement => {
    const input = root.querySelector<HTMLInputElement>('input[data-field="friend"]');
    expect(input, 'the Friends add row never rendered').not.toBeNull();
    return input as HTMLInputElement;
  };

  async function addFriend(name: string): Promise<HTMLElement> {
    friendInput().value = name;
    root.querySelector<HTMLElement>('.soc-add .btn[data-act="friend-add"]')?.click();
    await flush();
    const notice = root.querySelector<HTMLElement>('.soc-notice');
    expect(notice, 'no notice box rendered').not.toBeNull();
    return notice as HTMLElement;
  }

  // Guild invite shares the same resolveAndAct path; its add row needs a guild
  // fixture with invite rights, so the three tab-level add rows stand in for it.
  it.each([
    ['friends', 'friend', 'friend-add', () => friendAdd],
    ['ignore', 'ignore', 'ignore-add', () => ignoreAdd],
    ['block', 'block', 'block-add', () => blockAdd],
  ] as const)(
    'shows the search-unavailable notice when the %s add search fails',
    async (tab, field, act, spy) => {
      openFriends(async () => {
        throw new Error('search failed');
      });
      root.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.click();
      const input = root.querySelector<HTMLInputElement>(`input[data-field="${field}"]`);
      expect(input, `the ${tab} add row never rendered`).not.toBeNull();
      (input as HTMLInputElement).value = 'Bo';
      root.querySelector<HTMLElement>(`.soc-add .btn[data-act="${act}"]`)?.click();
      await flush();
      const notice = root.querySelector<HTMLElement>('.soc-notice');
      expect(notice?.textContent).toBe(
        'Player search is unavailable right now. Try again shortly.',
      );
      expect(notice?.className).toContain('err');
      expect(spy()).not.toHaveBeenCalled();
    },
  );

  it('still says no such player when the search succeeds without a match', async () => {
    openFriends(async () => []);
    const notice = await addFriend('Bo');
    expect(notice.textContent).toContain('Bo');
    expect(notice.textContent).not.toBe(
      'Player search is unavailable right now. Try again shortly.',
    );
    expect(friendAdd).not.toHaveBeenCalled();
  });

  it('adds the friend when the search finds the exact name', async () => {
    openFriends(async () => [BO]);
    await addFriend('bo');
    expect(friendAdd).toHaveBeenCalledWith('Bo');
  });

  it('the typeahead shows no suggestions on a failed search', async () => {
    let fail = false;
    openFriends(async () => {
      if (fail) throw new Error('search failed');
      return [BO];
    });
    const input = friendInput();
    const box = root.querySelector<HTMLElement>('.soc-suggest[data-for="friend"]');
    expect(box, 'the suggestion box never rendered').not.toBeNull();

    input.value = 'Bo';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(500);
    expect(box?.querySelectorAll('.soc-sugg-item').length).toBe(1);

    fail = true;
    input.value = 'Bob';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(500);
    expect(box?.querySelectorAll('.soc-sugg-item').length).toBe(0);
  });
});

describe('mailbox recipient typeahead: a failed search shows no suggestions', () => {
  it('clears the list instead of leaving an unhandled rejection', async () => {
    vi.useFakeTimers();
    let fail = false;
    const root = document.createElement('div');
    document.body.appendChild(root);
    const noop = (): void => {};
    const deps: MailboxWindowDeps = {
      itemIcon: () => '<span class="item-icon"></span>',
      moneyHtml: () => '',
      itemTooltip: () => '',
      attachTooltip: noop,
      root: () => root,
      world: () =>
        ({
          inventory: [],
          player: { name: 'Aleron' },
          mailInfo: {
            unread: 0,
            messages: [],
            postage: 30,
            maxAttachments: 3,
            deliverySeconds: 60,
          },
          mailMarkRead: noop,
          searchCharacters: async () => {
            if (fail) throw new Error('search failed');
            return [BO];
          },
        }) as unknown as IWorld,
      closeOthers: noop,
      hideTooltip: noop,
      captureFocus: () => null,
      restoreFocus: noop,
      showError: noop,
      syncBags: noop,
    };
    const win = new MailboxWindow(deps);
    win.open();
    (root.querySelector('[data-tab="send"]') as HTMLElement).click();
    const input = root.querySelector<HTMLInputElement>('#mail-to');
    expect(input, 'the recipient field never rendered').not.toBeNull();
    const options = (): number => root.querySelectorAll('[role="option"]').length;

    (input as HTMLInputElement).value = 'Bo';
    input?.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(500);
    expect(options()).toBe(1);

    fail = true;
    (input as HTMLInputElement).value = 'Bob';
    input?.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(500);
    expect(options()).toBe(0);
  });
});
