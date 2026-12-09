import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ChatMembership } from '../src/ui/hud/chat/chat_channel_hints_core';
import {
  type ChatContextMenuPort,
  ChatWindowController,
} from '../src/ui/hud/chat/chat_window_controller';
import { t } from '../src/ui/i18n';
import { FakeDocument, type FakeElement, FakeWindow } from './helpers/fake_dom';

class MemoryStorage {
  readonly values = new Map<string, string>();

  constructor(initial: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(initial)) this.values.set(key, value);
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

// An item and a quest the client can name but the chat-link parser cannot
// encode (its charset is [A-Za-z0-9_]+). No shipped content id looks like this;
// the day one does, these are what keeps it from reaching chat as raw source.
const ODD_ITEM_ID = 'qa-test.item';
const ODD_QUEST_ID = 'q-odd.quest';

const ITEM_NAMES: Record<string, string> = {
  sword: 'Iron Sword',
  [ODD_ITEM_ID]: 'Odd Relic',
};

function keydown(key: string, altKey = false): Event {
  const event = new Event('keydown', { cancelable: true });
  Object.defineProperty(event, 'key', { value: key });
  Object.defineProperty(event, 'altKey', { value: altKey });
  return event;
}

function dragEvent(type: string): Event {
  return new Event(type, { cancelable: true });
}

interface Harness {
  social: { known: boolean };
  membership: ChatMembership;
  controller: ChatWindowController;
  document: FakeDocument;
  input: FakeElement;
  chatLog: FakeElement;
  combatLog: FakeElement;
  storage: MemoryStorage;
  sent: string[];
  errors: string[];
  activateContextAction(action: string): void;
  shownPanes: HTMLElement[];
  hints: string[];
}

function makeHarness(
  initialStorage: Record<string, string> = {},
  selectedQuest: string | null = null,
  isMobileLayout = false,
  online = false,
): Harness {
  const social = { known: true };
  // A member of everything by default, so a bare switch is allowed.
  const membership: ChatMembership = {
    inParty: true,
    guild: { rank: 'leader' },
    inBattleground: true,
  };
  const document = new FakeDocument();
  const tabs = document.element('chatlog-tabs');
  tabs.clientWidth = 400;
  const input = document.element('chat-input', 'input');
  // Mounted, as in the real page: the channel badge is inserted beside it.
  document.body.appendChild(input);
  const chatLog = document.element('chatlog');
  const combatLog = document.element('combatlog');
  const menu = document.element('ctx-menu');
  const storage = new MemoryStorage(initialStorage);
  const sent: string[] = [];
  const errors: string[] = [];
  const shownPanes: HTMLElement[] = [];
  const hints: string[] = [];
  let opener: HTMLElement | null = null;
  let handleContextAction: (action: string) => void = () => {};
  const contextMenu: ChatContextMenuPort = {
    element: menu as unknown as HTMLElement,
    opener: () => opener,
    setOpener: (next) => {
      opener = next;
    },
    close: () => {
      menu.style.display = 'none';
      opener = null;
    },
    place: () => {},
    bind: (onActivate) => {
      handleContextAction = onActivate;
    },
  };
  const controller = new ChatWindowController({
    document: document as unknown as Document,
    storage,
    chatLog: chatLog as unknown as HTMLElement,
    combatLog: combatLog as unknown as HTMLElement,
    contextMenu,
    sendChat: (line) => sent.push(line),
    isMobileLayout: () => isMobileLayout,
    // ODD_ITEM_ID / ODD_QUEST_ID resolve like any other content record: they are
    // in the tables and they have names. The ONLY thing wrong with them is the
    // charset, which is exactly the case #2459 is about.
    itemDisplayName: (itemId) => ITEM_NAMES[itemId] ?? null,
    questTitle: (questId) => (questId === 'q_wolves' ? 'Thin the Pack' : questId),
    selectedQuestId: () => selectedQuest,
    hasQuest: (questId) => questId === 'q_wolves' || questId === ODD_QUEST_ID,
    showError: (text) => errors.push(text),
    openWhoTab: () => false,
    openGroupFinder: () => {},
    afterTabShown: (pane) => shownPanes.push(pane),
    isOnline: () => online,
    socialKnown: () => social.known,
    chatMembership: () => membership,
    logHint: (text) => hints.push(text),
  });
  return {
    social,
    membership,
    controller,
    document,
    input,
    chatLog,
    combatLog,
    storage,
    sent,
    errors,
    shownPanes,
    hints,
    activateContextAction: (action) => handleContextAction(action),
  };
}

function tabsBar(harness: Harness): FakeElement {
  const bar = harness.document.getElementById('chatlog-tabs');
  if (!bar) throw new Error('missing #chatlog-tabs');
  return bar;
}

function tabButton(harness: Harness, id: string): FakeElement {
  const button = tabsBar(harness).children.find((child) => child.dataset.tab === id);
  if (!button) throw new Error(`no tab button for ${id}`);
  return button;
}

function addButton(harness: Harness): FakeElement {
  const button = tabsBar(harness).children.find((child) =>
    child.classList.contains('chat-tab-add'),
  );
  if (!button) throw new Error('no "+" add button');
  return button;
}

describe('ChatWindowController', () => {
  it('restores tabs once, rejoins opt-in channels, and applies the active filter', () => {
    const harness = makeHarness({
      woc_chat_tabs: '["world","lfg","party"]',
      woc_chat_active_tab: 'world',
    });
    const worldLine = harness.document.createElement('div');
    worldLine.dataset.chan = 'world';
    const partyLine = harness.document.createElement('div');
    partyLine.dataset.chan = 'party';
    harness.chatLog.append(worldLine, partyLine);

    harness.controller.init();
    harness.controller.init();

    expect(harness.sent).toEqual(['/join world', '/join lfg']);
    expect(worldLine.classList.contains('chat-hidden')).toBe(false);
    expect(partyLine.classList.contains('chat-hidden')).toBe(true);
    expect(harness.chatLog.classList.contains('active')).toBe(true);
    expect(harness.combatLog.classList.contains('active')).toBe(false);
    expect(harness.shownPanes.at(-1)).toBe(harness.chatLog);
    expect(harness.controller.composeSend('need one tank')).toBe('/world need one tank');
    expect(harness.input.style.color).toBe('#ff9d5c');
  });

  it('uses tab primitives and clears an inactive channel unread badge when selected', () => {
    const harness = makeHarness({ woc_chat_tabs: '["party"]' });
    harness.controller.init();

    const party = tabButton(harness, 'party');
    expect(tabButton(harness, 'all').classList.contains('ui-tab')).toBe(true);
    expect(party.classList.contains('ui-tab')).toBe(true);
    expect(addButton(harness).classList.contains('ui-tab--add')).toBe(true);

    const first = harness.document.createElement('div');
    const second = harness.document.createElement('div');
    harness.controller.hideIfFiltered(first as unknown as HTMLElement, 'party');
    harness.controller.hideIfFiltered(second as unknown as HTMLElement, 'party');

    const badge = party.children.find((child) => child.classList.contains('ui-badge'));
    expect(badge?.textContent).toBe('2');
    expect(badge?.getAttribute('aria-hidden')).toBe('true');

    party.dispatchEvent(new Event('click'));

    expect(party.children.some((child) => child.classList.contains('ui-badge'))).toBe(false);

    const activeLine = harness.document.createElement('div');
    harness.controller.hideIfFiltered(activeLine as unknown as HTMLElement, 'party');
    expect(party.children.some((child) => child.classList.contains('ui-badge'))).toBe(false);
  });

  it('preserves unread counts across reorder and discards them when a channel closes', () => {
    const harness = makeHarness({ woc_chat_tabs: '["party","world"]' });
    harness.controller.init();

    for (let i = 0; i < 2; i += 1) {
      const line = harness.document.createElement('div');
      harness.controller.hideIfFiltered(line as unknown as HTMLElement, 'party');
    }

    tabButton(harness, 'party').dispatchEvent(keydown('ArrowRight', true));

    const reorderedParty = tabButton(harness, 'party');
    expect(
      reorderedParty.children.find((child) => child.classList.contains('ui-badge'))?.textContent,
    ).toBe('2');

    reorderedParty.dispatchEvent(new Event('contextmenu', { cancelable: true }));
    const closedLine = harness.document.createElement('div');
    harness.controller.hideIfFiltered(closedLine as unknown as HTMLElement, 'party');

    addButton(harness).dispatchEvent(new Event('click'));
    harness.activateContextAction('party');

    expect(
      tabButton(harness, 'party').children.some((child) => child.classList.contains('ui-badge')),
    ).toBe(false);
  });

  it('reports the visible pane after activating a tab', () => {
    const harness = makeHarness();
    harness.controller.init();

    tabButton(harness, 'combat').dispatchEvent(new Event('click'));

    expect(harness.chatLog.classList.contains('active')).toBe(false);
    expect(harness.combatLog.classList.contains('active')).toBe(true);
    expect(harness.shownPanes.at(-1)).toBe(harness.combatLog);
  });

  it('mirrors typed joins without sending a duplicate command or changing the send tab', () => {
    const harness = makeHarness();
    harness.controller.init();

    harness.controller.syncTabsForInput('/join world');

    expect(harness.sent).toEqual([]);
    // A fresh device starts with the default General tab; the typed join adds World.
    expect(harness.storage.getItem('woc_chat_tabs')).toBe('["general","world"]');
    expect(harness.controller.composeSend('hello')).toBe('/say hello');
  });

  it('converts inserted quest and item labels once, then clears the draft mapping', () => {
    const harness = makeHarness();
    harness.controller.init();
    harness.controller.insertQuestLink('q_wolves');
    harness.controller.insertItemLink('sword');
    harness.controller.insertItemLink('missing');

    expect(harness.input.value).toBe('[Thin the Pack] [Iron Sword]');
    expect(harness.input.focused).toBe(true);
    expect(harness.controller.composeSend(harness.input.value)).toBe(
      '/say [[q:q_wolves]] [[i:sword]]',
    );
    expect(harness.controller.composeSend('[Thin the Pack]')).toBe('/say [Thin the Pack]');
  });

  it('routes /who to the Social window Who tab online, and falls through offline', () => {
    const harness = makeHarness();
    harness.controller.init();
    // offline: openWhoTab declines (the harness default), so the line is NOT
    // consumed and reaches the world, where the Sim prints its classic line
    expect(harness.controller.maybeHandleLocalChatCommand('/who Thornpeak')).toBe(false);
    expect(harness.sent).toEqual([]);
    // online: the tab takes the trimmed filter and the line never reaches chat
    const online = makeHarness();
    const opened: string[] = [];
    (online.controller as unknown as { deps: { openWhoTab(f: string): boolean } }).deps.openWhoTab =
      (f) => {
        opened.push(f);
        return true;
      };
    online.controller.init();
    expect(online.controller.maybeHandleLocalChatCommand('/who  Thornpeak ')).toBe(true);
    expect(online.controller.maybeHandleLocalChatCommand('/WHO')).toBe(true);
    expect(online.controller.maybeHandleLocalChatCommand('/whoa')).toBe(false);
    expect(opened).toEqual(['Thornpeak', '']);
    expect(online.sent).toEqual([]);
  });

  it('opens the Groups window on a bare /lfg (any case) but leaves /lfg <message> to the channel', () => {
    const harness = makeHarness();
    let opened = 0;
    (harness.controller as unknown as { deps: { openGroupFinder(): void } }).deps.openGroupFinder =
      () => {
        opened++;
      };
    harness.controller.init();
    expect(harness.controller.maybeHandleLocalChatCommand('/LFG')).toBe(true);
    expect(harness.controller.maybeHandleLocalChatCommand(' /lfg  ')).toBe(true);
    expect(harness.controller.maybeHandleLocalChatCommand('/lfg need a healer')).toBe(false);
    expect(harness.controller.maybeHandleLocalChatCommand('/lfgx')).toBe(false);
    expect(opened).toBe(2);
    expect(harness.sent).toEqual([]);
  });

  it('handles quest sharing through the injected authoritative quest state', () => {
    const missing = makeHarness();
    missing.controller.init();
    expect(missing.controller.maybeHandleLocalChatCommand('/share')).toBe(true);
    expect(missing.sent).toEqual([]);
    expect(missing.errors).toHaveLength(1);

    const selected = makeHarness({}, 'q_wolves');
    selected.controller.init();
    expect(selected.controller.maybeHandleLocalChatCommand('/share now')).toBe(true);
    expect(selected.sent).toEqual(['/p [[q:q_wolves]]']);
    expect(selected.controller.maybeHandleLocalChatCommand('/party hello')).toBe(false);
  });

  // #2459: three encode sites used to mint a token from an id the chat parser
  // cannot match. Such a token is not dropped by parseChatSegments, it survives
  // as a text segment, so the player and every recipient read the literal
  // "[[i:...]]" source instead of a link.
  it('drops a shift-click item link rather than drafting a token the parser will not match', () => {
    const harness = makeHarness();
    harness.controller.init();

    harness.controller.insertItemLink(ODD_ITEM_ID);

    // Nothing drafted at all: no label, and no pending mapping left behind that
    // a later send could splice in. The label assertion has to come FIRST,
    // because applyPendingLinks drains the queue on its first non-empty call, so
    // a composeSend of unrelated text ahead of it would empty the very thing
    // this is trying to observe.
    expect(harness.input.value).toBe('');
    expect(harness.controller.composeSend('[Odd Relic]')).not.toContain('[[i:');
    expect(harness.controller.composeSend('look at this')).toBe('/say look at this');
  });

  it('still drafts the linkable stacks around a dropped one', () => {
    // The guard must be per-link, not a latch that poisons the rest of the draft.
    const harness = makeHarness();
    harness.controller.init();

    harness.controller.insertItemLink('sword');
    harness.controller.insertItemLink(ODD_ITEM_ID);
    harness.controller.insertItemLink('sword');

    expect(harness.input.value).toBe('[Iron Sword] [Iron Sword]');
    expect(harness.controller.composeSend(harness.input.value)).toBe(
      '/say [[i:sword]] [[i:sword]]',
    );
  });

  it('drops a questlog shift-click link on an unlinkable quest id', () => {
    const harness = makeHarness();
    harness.controller.init();

    harness.controller.insertQuestLink(ODD_QUEST_ID);

    expect(harness.input.value).toBe('');
    expect(harness.controller.composeSend(`[${ODD_QUEST_ID}]`)).not.toContain('[[q:');
  });

  it('refuses /share for an unlinkable quest id and says why, rather than sending raw text', () => {
    const harness = makeHarness({}, ODD_QUEST_ID);
    harness.controller.init();

    // The command is still consumed (it is a /share), but nothing goes out.
    expect(harness.controller.maybeHandleLocalChatCommand('/share')).toBe(true);
    expect(harness.sent).toEqual([]);
    // Which string, spelled out: "can't be shared" is the truthful outcome, and
    // the sibling "select a quest" copy would be a lie here (one IS selected and
    // hasQuest already returned true for it).
    expect(harness.errors).toEqual([t('hudChrome.questShare.notShareable')]);
    expect(harness.errors[0]).not.toBe(t('hudChrome.questShare.noQuestSelected'));
  });

  it('composes plain text as a reply on a restored whisper tab', () => {
    const harness = makeHarness({
      woc_chat_tabs: '["whisper"]',
      woc_chat_active_tab: 'whisper',
    });
    harness.controller.init();

    expect(harness.controller.composeSend('ready')).toBe('/r ready');
    expect(harness.input.style.color).toBe('#ff80ff');
  });

  // Issue #1365: chat tabs can be dragged to reorder, and the order persists.
  it('drops the /bg send-stickiness when the match ends, so plain text goes to say', () => {
    // Review catch: the server clears its own remembered channel on bgEnd, but
    // the HUD composes a plain line through ITS sticky before anything is sent.
    // Without the client half, the first plain line after every match is still
    // composed as "/bg ..." and comes back refused.
    const harness = makeHarness();
    harness.controller.init();

    harness.controller.noteSentChannel('/bg incoming mid', false);
    expect(harness.controller.composeSend('on my way'), 'the sticky is live').toBe('/bg on my way');

    harness.controller.clearBattlegroundSticky();

    // Composed for SAY (the explicit prefix is how this controller spells the
    // default), which is the point: it reaches say instead of being refused by a
    // battleground the player already left.
    expect(harness.controller.composeSend('on my way'), 'plain text falls back to say').toBe(
      '/say on my way',
    );
  });

  it('is actually WIRED to the bgEnd arm, not just callable', () => {
    // The two cases above drive the method directly, so they would both stay
    // green if the hud stopped calling it: they pin the behavior, not the hookup.
    // This reads the source instead, which is the same shape the repo already
    // uses for hud wiring it cannot reach from a unit test. It proves the call
    // EXISTS inside the bgEnd arm; it cannot prove the arm runs, which the sim
    // suite covers by asserting bgEnd is emitted.
    const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
    const arm = hud.slice(hud.indexOf("case 'bgEnd': {"));
    const armEnd = arm.indexOf("case '");
    expect(
      arm.slice(0, armEnd > 0 ? armEnd : 4000),
      'the bgEnd arm must clear the battleground send-stickiness',
    ).toContain('clearBattlegroundSticky()');
  });

  it('leaves a NON-battleground sticky alone when a match ends', () => {
    // The reset is scoped: a player who was last talking in party or guild keeps
    // that sticky across a battleground ending they were not chatting in.
    const harness = makeHarness();
    harness.controller.init();
    harness.controller.noteSentChannel('/p pulling now', false);
    harness.controller.clearBattlegroundSticky();
    expect(harness.controller.composeSend('pulling now')).toBe('/p pulling now');
  });

  describe('tab reordering (issue #1365)', () => {
    it('drags a channel tab onto a sibling to reorder it, and persists the new order', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild","party"]' });
      harness.controller.init();

      tabButton(harness, 'world').dispatchEvent(dragEvent('dragstart'));
      tabButton(harness, 'party').dispatchEvent(dragEvent('dragover'));
      tabButton(harness, 'party').dispatchEvent(dragEvent('drop'));
      tabButton(harness, 'world').dispatchEvent(dragEvent('dragend'));

      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["guild","world","party"]');
      const order = tabsBar(harness)
        .children.filter((child) => child.dataset.tab)
        .map((child) => child.dataset.tab);
      expect(order).toEqual(['all', 'combat', 'guild', 'world', 'party']);
      // The dragged tab keeps keyboard focus after the strip rebuilds.
      expect(tabButton(harness, 'world').focused).toBe(true);
    });

    it('drags a channel tab onto the "+" add button to move it to the end', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild","party"]' });
      harness.controller.init();

      tabButton(harness, 'world').dispatchEvent(dragEvent('dragstart'));
      addButton(harness).dispatchEvent(dragEvent('dragover'));
      addButton(harness).dispatchEvent(dragEvent('drop'));

      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["guild","party","world"]');
    });

    it('a stray drop on "+" with no drag in progress leaves the tab order untouched', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      addButton(harness).dispatchEvent(dragEvent('drop'));

      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["world","guild"]');
    });

    it('reorders a channel tab with Alt+ArrowRight, the non-drag accessible path, and persists it', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      tabButton(harness, 'world').dispatchEvent(keydown('ArrowRight', true));

      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["guild","world"]');
      expect(tabButton(harness, 'world').focused).toBe(true);
    });

    it('Alt+ArrowLeft at the leftmost channel tab is a no-op that leaves the keystroke unconsumed', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      const event = keydown('ArrowLeft', true);
      tabButton(harness, 'world').dispatchEvent(event);

      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["world","guild"]');
      // Not consumed: the browser's own Alt+Left back-navigation is left alone.
      expect(event.defaultPrevented).toBe(false);
    });

    it('Alt+Arrow on All/Combat never reorders (they are not channel tabs)', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      const event = keydown('ArrowRight', true);
      tabButton(harness, 'all').dispatchEvent(event);

      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["world","guild"]');
      expect(event.defaultPrevented).toBe(false);
    });

    it('plain ArrowRight roves keyboard focus across the tablist without activating a tab', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world"]' });
      harness.controller.init();

      tabButton(harness, 'all').dispatchEvent(keydown('ArrowRight'));

      expect(tabButton(harness, 'combat').focused).toBe(true);
      expect(tabButton(harness, 'combat').tabIndex).toBe(0);
      expect(tabButton(harness, 'all').tabIndex).toBe(-1);
      // Roving focus never activates a tab: still showing the All view.
      expect(harness.chatLog.classList.contains('active')).toBe(true);
      expect(harness.combatLog.classList.contains('active')).toBe(false);
    });

    it('Home and End jump roving focus to the first and last tab (WAI-ARIA tablist keys)', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      const end = keydown('End');
      tabButton(harness, 'all').dispatchEvent(end);
      expect(tabButton(harness, 'guild').focused).toBe(true);
      expect(end.defaultPrevented).toBe(true);

      const home = keydown('Home');
      tabButton(harness, 'guild').dispatchEvent(home);
      expect(tabButton(harness, 'all').focused).toBe(true);
      expect(home.defaultPrevented).toBe(true);

      // Alt+Home is not a reorder gesture: no move, no reorder, keystroke left alone.
      const altHome = keydown('Home', true);
      tabButton(harness, 'world').dispatchEvent(altHome);
      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["world","guild"]');
      expect(tabButton(harness, 'all').focused).toBe(true);
      expect(altHome.defaultPrevented).toBe(false);
    });

    it('wraps roving focus from the last tab back to the first (and vice versa)', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world"]' });
      harness.controller.init();

      tabButton(harness, 'world').dispatchEvent(keydown('ArrowRight'));
      expect(tabButton(harness, 'all').focused).toBe(true);

      tabButton(harness, 'all').dispatchEvent(keydown('ArrowLeft'));
      expect(tabButton(harness, 'world').focused).toBe(true);
    });

    it('roving ArrowRight then Alt+ArrowLeft reorders an inactive channel tab reached only by keyboard', () => {
      // This is the exact accessibility gap a plain "only the active tab is
      // reachable" implementation would have: without roving nav, a keyboard
      // user starting on All could never Tab onto an inactive channel tab to
      // reorder it with Alt+Arrow.
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      tabButton(harness, 'all').dispatchEvent(keydown('ArrowRight'));
      tabButton(harness, 'combat').dispatchEvent(keydown('ArrowRight'));
      expect(tabButton(harness, 'world').tabIndex).toBe(0);

      // "world" sits first in chatTabs; Alt+ArrowRight swaps it past "guild".
      tabButton(harness, 'world').dispatchEvent(keydown('ArrowRight', true));

      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["guild","world"]');
      // Reordering via keyboard never changes which view is active.
      expect(harness.chatLog.classList.contains('active')).toBe(true);
    });

    it('clears the roving focus target when its tab closes, falling back to the active tab', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      tabButton(harness, 'all').dispatchEvent(keydown('ArrowRight'));
      tabButton(harness, 'combat').dispatchEvent(keydown('ArrowRight'));
      expect(tabButton(harness, 'world').tabIndex).toBe(0);

      tabButton(harness, 'world').dispatchEvent(new Event('contextmenu', { cancelable: true }));

      expect(harness.storage.getItem('woc_chat_tabs')).toBe('["guild"]');
      expect(tabButton(harness, 'all').tabIndex).toBe(0);
    });

    it('clicking a tab re-latches the roving tabindex to it, even after roving elsewhere', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      // Rove onto "world" without activating it (the roving target and the
      // active tab now disagree).
      tabButton(harness, 'all').dispatchEvent(keydown('ArrowRight'));
      tabButton(harness, 'combat').dispatchEvent(keydown('ArrowRight'));
      expect(tabButton(harness, 'world').tabIndex).toBe(0);

      tabButton(harness, 'guild').dispatchEvent(new Event('click'));

      expect(tabButton(harness, 'guild').tabIndex).toBe(0);
      expect(tabButton(harness, 'world').tabIndex).toBe(-1);
    });

    it('shows drag-visual classes during a drag and clears them on drop and on dragend', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
      harness.controller.init();

      const source = tabButton(harness, 'world');
      source.dispatchEvent(dragEvent('dragstart'));
      expect(source.classList.contains('chat-tab-dragging')).toBe(true);

      const target = tabButton(harness, 'guild');
      target.dispatchEvent(dragEvent('dragover'));
      expect(target.classList.contains('drop-target')).toBe(true);

      target.dispatchEvent(dragEvent('dragleave'));
      expect(target.classList.contains('drop-target')).toBe(false);

      // Dropping "world" back onto itself is a no-op reorder (reorderChatTabs
      // returns the same array), so dropDraggingTab returns before renderTabs()
      // would otherwise wipe the drag-visual classes via its rebuild; dragend's
      // explicit cleanup is what clears them here.
      source.dispatchEvent(dragEvent('dragover'));
      expect(source.classList.contains('drop-target')).toBe(true);
      source.dispatchEvent(dragEvent('drop'));
      source.dispatchEvent(dragEvent('dragend'));

      expect(tabButton(harness, 'world').classList.contains('chat-tab-dragging')).toBe(false);
      expect(tabButton(harness, 'world').classList.contains('drop-target')).toBe(false);
    });

    it('channel tabs are not draggable on mobile layout, where drag would fight swipe-to-scroll', () => {
      const harness = makeHarness({ woc_chat_tabs: '["world"]' }, null, true);
      harness.controller.init();

      expect(tabButton(harness, 'world').draggable).toBe(false);
    });
  });
});

describe('ChatWindowController pointer-only blur (Space must not re-click the last-used tab)', () => {
  // The discriminator is UIEvent.detail (src/ui/pointer_blur.ts): a pointer click
  // carries detail > 0, keyboard and programmatic activation carry 0.
  function click(detail: number): Event {
    const event = new Event('click', { cancelable: true });
    Object.defineProperty(event, 'detail', { value: detail });
    return event;
  }

  it('a mouse click selects the tab and drops its focus; a keyboard click keeps it', () => {
    const harness = makeHarness({ woc_chat_tabs: '["world","guild"]' });
    harness.controller.init();

    const world = tabButton(harness, 'world');
    world.focus();
    world.dispatchEvent(click(1));
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('world');
    expect(world.focused).toBe(false);

    const guild = tabButton(harness, 'guild');
    guild.focus();
    guild.dispatchEvent(click(0));
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('guild');
    expect(guild.focused).toBe(true);
  });

  it('the "+" channel-menu trigger drops focus after a mouse click, on open and on toggle-close', () => {
    const harness = makeHarness({ woc_chat_tabs: '["world"]' });
    harness.controller.init();

    const add = addButton(harness);
    const menu = harness.document.getElementById('ctx-menu');
    if (!menu) throw new Error('missing #ctx-menu');
    add.focus();
    add.dispatchEvent(click(1));
    expect(menu.style.display).toBe('block');
    expect(add.focused).toBe(false);
    // Second pointer click on the still-open menu's own trigger: the toggle-close arm.
    add.focus();
    add.dispatchEvent(click(1));
    expect(menu.style.display).toBe('none');
    expect(add.focused).toBe(false);
    // Keyboard activation (detail 0) keeps its focus on either arm.
    add.focus();
    add.dispatchEvent(click(0));
    expect(menu.style.display).toBe('block');
    expect(add.focused).toBe(true);
  });
});

// Fire a bubbling-phase event at the document whose target is the chat input,
// the way a real keystroke reaches the controller's document listener.
function fireInputEvent(harness: Harness, type: 'input' | 'focusin' | 'focusout'): void {
  (harness.input as unknown as { id: string }).id = 'chat-input';
  const event = new Event(type);
  Object.defineProperty(event, 'target', { value: harness.input });
  harness.document.dispatchEvent(event);
}

// A world whose party and guild state is the given pair, for the join-hint observer.
function socialWorld(inParty: boolean, inGuild: boolean) {
  return {
    partyInfo: inParty ? ({} as never) : null,
    socialInfo: inGuild ? ({ guild: { rank: 'member' } } as never) : null,
  };
}

function click(detail: number): Event {
  const event = new Event('click', { cancelable: true });
  Object.defineProperty(event, 'detail', { value: detail });
  return event;
}

function badge(harness: Harness): FakeElement | undefined {
  return harness.document.body.children.find((child) => child.className === 'chat-channel-badge');
}

// Set the input's offset box and its viewport rect together, as a browser reports them.
function placeInput(
  harness: Harness,
  box: { left: number; top: number; width: number; height: number },
): void {
  harness.input.offsetLeft = box.left;
  harness.input.offsetTop = box.top;
  harness.input.offsetWidth = box.width;
  harness.input.offsetHeight = box.height;
  harness.input.setRect(box);
}

describe('ChatWindowController new-player channel teaching', () => {
  it('starts a fresh device with a General tab, but keeps a saved empty layout empty', () => {
    const fresh = makeHarness();
    fresh.controller.init();
    expect(tabButton(fresh, 'general')).toBeTruthy();
    expect(fresh.sent).toEqual([]);

    const saved = makeHarness({ woc_chat_tabs: '[]' });
    saved.controller.init();
    expect(tabsBar(saved).children.some((child) => child.dataset.tab === 'general')).toBe(false);
  });

  it('previews the channel a typed prefix will reach before Enter', () => {
    const harness = makeHarness();
    harness.controller.init();
    placeInput(harness, { left: 12, top: 400, width: 300, height: 24 });

    harness.input.value = '/p hi';
    fireInputEvent(harness, 'input');
    const el = badge(harness);
    expect(el?.textContent).toBe(t('hud.core.chatChannels.names.party'));
    expect((el as unknown as { hidden: boolean }).hidden).toBe(false);
    expect(el?.style.left).toBe('12px');
    expect(el?.style.top).toBe('400px');
    expect(harness.input.style.color).toBe('#7fd4ff');

    // Plain text previews where it goes from this tab (Say on All).
    harness.input.value = 'hello';
    fireInputEvent(harness, 'input');
    expect(el?.textContent).toBe(t('hud.core.chatChannels.names.say'));

    // A non-channel command hides it; so does leaving the input.
    harness.input.value = '/dance';
    fireInputEvent(harness, 'input');
    expect((el as unknown as { hidden: boolean }).hidden).toBe(true);
    harness.input.value = '/1 hi';
    fireInputEvent(harness, 'input');
    expect(el?.textContent).toBe(t('hud.core.chatChannels.names.general'));
    fireInputEvent(harness, 'focusout');
    expect((el as unknown as { hidden: boolean }).hidden).toBe(true);
  });

  it('re-places a visible badge when the viewport resizes (the mobile keyboard opening)', () => {
    const harness = makeHarness();
    const view = new FakeWindow(800, 600) as FakeWindow & { visualViewport?: EventTarget };
    view.visualViewport = new EventTarget();
    (harness.document as unknown as { defaultView: unknown }).defaultView = view;
    harness.controller.init();
    placeInput(harness, { left: 12, top: 400, width: 300, height: 24 });
    harness.input.value = '/p hi';
    fireInputEvent(harness, 'input');
    const el = badge(harness);
    expect(el?.style.top).toBe('400px');

    // The keyboard pins the composer to the top: no room above, so it flips below.
    placeInput(harness, { left: 6, top: 6, width: 500, height: 40 });
    view.visualViewport.dispatchEvent(new Event('resize'));
    expect(el?.classList.contains('chat-channel-badge-below')).toBe(true);
    expect(el?.style.left).toBe('506px');
    expect(el?.style.top).toBe('46px');

    // A window resize re-places it too.
    placeInput(harness, { left: 20, top: 300, width: 300, height: 24 });
    view.dispatchEvent(new Event('resize'));
    expect(el?.style.top).toBe('300px');

    // A hidden badge stays hidden: a resize never shows it on its own.
    fireInputEvent(harness, 'focusout');
    placeInput(harness, { left: 30, top: 200, width: 300, height: 24 });
    view.dispatchEvent(new Event('resize'));
    expect((el as unknown as { hidden: boolean }).hidden).toBe(true);
    expect(el?.style.top).toBe('300px');
  });

  it('previews bare "/g" as Guild online', () => {
    const harness = makeHarness({}, null, false, true);
    harness.controller.init();
    harness.input.value = '/g hi';
    fireInputEvent(harness, 'input');
    expect(badge(harness)?.textContent).toBe(t('hud.core.chatChannels.names.guild'));
  });

  it('a bare channel command switches the send channel instead of erroring', () => {
    const harness = makeHarness({ woc_chat_tabs: '[]' });
    harness.controller.init();

    expect(harness.controller.maybeHandleLocalChatCommand('/p')).toBe(true);
    expect(harness.sent).toEqual([]);
    expect(harness.hints).toEqual([
      t('hudChrome.chatHints.switched', { channel: t('hud.core.chatChannels.names.party') }),
    ]);
    expect(harness.controller.composeSend('hello')).toBe('/p hello');
    expect(harness.input.style.color).toBe('#7fd4ff');

    expect(harness.controller.maybeHandleLocalChatCommand('/s')).toBe(true);
    expect(harness.hints.at(-1)).toBe(t('hudChrome.chatHints.switchedSay'));
    expect(harness.controller.composeSend('hello')).toBe('/say hello');

    // A line WITH a message is not intercepted.
    expect(harness.controller.maybeHandleLocalChatCommand('/p hello')).toBe(false);
  });

  it('a bare switch moves a filtered view to All, so its confirmation is visible', () => {
    const harness = makeHarness({ woc_chat_tabs: '["general","party"]' });
    harness.controller.init();
    tabButton(harness, 'general').dispatchEvent(click(1));
    expect(harness.controller.composeSend('hi')).toBe('/general hi');

    // Even with the Party tab open, the view goes to All: the Party tab's filter
    // would hide the "Now talking in Party" line the switch prints.
    harness.controller.maybeHandleLocalChatCommand('/p');
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('all');
    expect(harness.controller.composeSend('hi')).toBe('/p hi');

    harness.controller.maybeHandleLocalChatCommand('/y');
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('all');
    expect(harness.controller.composeSend('hi')).toBe('/y hi');
  });

  it('/channels lists every channel with its shortcut', () => {
    const harness = makeHarness();
    harness.controller.init();
    expect(harness.controller.maybeHandleLocalChatCommand('/channels')).toBe(true);
    expect(harness.hints[0]).toBe(t('hudChrome.chatHints.channelsTitle'));
    expect(harness.hints).toContain(
      t('hudChrome.chatHints.channelsRow', {
        channel: t('hud.core.chatChannels.names.general'),
        command: '/general',
      }),
    );
    expect(harness.hints).toHaveLength(10);
    // Opt-in channels name the /join they need first.
    expect(harness.hints).toContain(
      t('hudChrome.chatHints.channelsRowJoin', {
        channel: t('hud.core.chatChannels.names.world'),
        join: '/join world',
        command: '/world',
      }),
    );
  });

  it('/channels and a bare switch from the Combat Log move to All, where their lines show', () => {
    const harness = makeHarness();
    harness.controller.init();
    tabButton(harness, 'combat').dispatchEvent(click(1));
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('combat');
    harness.controller.maybeHandleLocalChatCommand('/channels');
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('all');

    tabButton(harness, 'combat').dispatchEvent(click(1));
    harness.controller.maybeHandleLocalChatCommand('/general');
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('all');
    expect(harness.controller.composeSend('hi')).toBe('/general hi');
  });

  it('/channels from a channel tab moves to All, where its lines are visible', () => {
    const harness = makeHarness({ woc_chat_tabs: '["general"]' });
    harness.controller.init();
    tabButton(harness, 'general').dispatchEvent(click(1));
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('general');
    harness.controller.maybeHandleLocalChatCommand('/channels');
    expect(harness.storage.getItem('woc_chat_active_tab')).toBe('all');
  });

  it('joining a party prints the hint once per device and opens a Party tab', () => {
    const harness = makeHarness({ woc_chat_tabs: '[]' });
    harness.controller.init();
    harness.controller.observeSocial(socialWorld(false, false));
    expect(harness.hints).toEqual([]);

    harness.controller.observeSocial(socialWorld(true, false));
    expect(harness.hints).toEqual([t('hudChrome.chatHints.joinedParty')]);
    expect(tabButton(harness, 'party')).toBeTruthy();
    // The new tab does not steal the view.
    expect(harness.controller.composeSend('hi')).toBe('/say hi');

    harness.controller.observeSocial(socialWorld(false, false));
    harness.controller.observeSocial(socialWorld(true, true));
    expect(harness.hints).toEqual([
      t('hudChrome.chatHints.joinedParty'),
      t('hudChrome.chatHints.joinedGuild'),
    ]);
    expect(harness.storage.getItem('woc_chat_hints')).toBe('["party","guild"]');

    // A later session on the same device never repeats them.
    const later = makeHarness({ woc_chat_hints: '["party","guild"]' });
    later.controller.init();
    later.controller.observeSocial(socialWorld(false, false));
    later.controller.observeSocial(socialWorld(true, true));
    expect(later.hints).toEqual([]);
  });

  it('online: a guild that lands after login is not read as a fresh join', () => {
    const harness = makeHarness({}, null, false, true);
    harness.controller.init();
    // Before the async social frame: membership unknown, nothing latches.
    harness.social.known = false;
    harness.controller.observeSocial(socialWorld(false, false));
    harness.social.known = true;
    harness.controller.observeSocial(socialWorld(true, true));
    expect(harness.hints).toEqual([]);
    // A real join after the baseline still teaches.
    harness.controller.observeSocial(socialWorld(false, true));
    harness.controller.observeSocial(socialWorld(true, true));
    expect(harness.hints).toEqual([t('hudChrome.chatHints.joinedParty')]);
  });

  it('logging in already grouped prints nothing', () => {
    const harness = makeHarness();
    harness.controller.init();
    harness.controller.observeSocial(socialWorld(true, true));
    harness.controller.observeSocial(socialWorld(true, true));
    expect(harness.hints).toEqual([]);
  });

  it("the first plain Say line earns one tip, printed after the player's own line, once", () => {
    const harness = makeHarness();
    harness.controller.init();
    harness.controller.composeSend('hello');
    expect(harness.hints).toEqual([]);
    // A nearby stranger's Say line does not trigger it, nor does another channel.
    harness.controller.noteLineAppended('say', false);
    harness.controller.noteLineAppended('party', true);
    expect(harness.hints).toEqual([]);
    // The player's own echoed Say line is in the log: the tip follows it.
    harness.controller.noteLineAppended('say', true);
    expect(harness.hints).toEqual([t('hudChrome.chatHints.firstSay')]);
    expect(harness.storage.getItem('woc_chat_hints')).toBe('["firstSay"]');

    harness.controller.composeSend('again');
    harness.controller.noteLineAppended('say', true);
    expect(harness.hints).toHaveLength(1);
  });

  it('a Say line that never comes back leaves the tip unspent for the next plain Say', () => {
    const harness = makeHarness();
    harness.controller.init();
    harness.controller.composeSend('hello');
    expect(harness.storage.getItem('woc_chat_hints')).toBeNull();
    // Any later send that does not earn it disarms it: an explicit "/s" shows the
    // player already knows Say, so its echo must not print the tip.
    harness.controller.composeSend('/s hi');
    harness.controller.noteLineAppended('say', true);
    harness.controller.composeSend('/p hi');
    harness.controller.noteLineAppended('party', true);
    expect(harness.hints).toEqual([]);
    expect(harness.storage.getItem('woc_chat_hints')).toBeNull();
    // The next plain Say line re-arms it, and its echo prints the tip.
    harness.controller.composeSend('hello again');
    harness.controller.noteLineAppended('say', true);
    expect(harness.hints).toEqual([t('hudChrome.chatHints.firstSay')]);
  });

  it('a plain line to another channel never earns the Say tip', () => {
    const harness = makeHarness({ woc_chat_tabs: '[]' });
    harness.controller.init();
    harness.controller.maybeHandleLocalChatCommand('/p');
    harness.controller.composeSend('hello group');
    harness.controller.noteLineAppended('say', true);
    expect(harness.hints).not.toContain(t('hudChrome.chatHints.firstSay'));
  });

  it('refuses a bare switch to a channel the player is not in, and keeps the old one', () => {
    const harness = makeHarness({ woc_chat_tabs: '[]' });
    harness.controller.init();
    harness.membership.inParty = false;
    harness.membership.guild = { rank: 'member' };
    harness.membership.inBattleground = false;
    const refused = (channel: string) =>
      t('hudChrome.chatHints.cannotSwitch', {
        channel: t(`hud.core.chatChannels.names.${channel}` as never),
      });

    for (const [cmd, channel] of [
      ['/p', 'party'],
      ['/o', 'officer'],
      ['/bg', 'battleground'],
    ] as const) {
      expect(harness.controller.maybeHandleLocalChatCommand(cmd)).toBe(true);
      expect(harness.errors.at(-1)).toBe(refused(channel));
    }
    expect(harness.hints).toEqual([]);
    expect(harness.controller.composeSend('hi')).toBe('/say hi');

    // A plain member may still use guild chat; guildless may not.
    harness.controller.maybeHandleLocalChatCommand('/gu');
    expect(harness.controller.composeSend('hi')).toBe('/gu hi');
    harness.membership.guild = null;
    harness.controller.maybeHandleLocalChatCommand('/s');
    expect(harness.controller.maybeHandleLocalChatCommand('/gu')).toBe(true);
    expect(harness.errors.at(-1)).toBe(refused('guild'));
    expect(harness.controller.composeSend('hi')).toBe('/say hi');
  });

  it('a tab switch mid-message keeps the typed command preview tint', () => {
    const harness = makeHarness({ woc_chat_tabs: '["general"]' });
    harness.controller.init();
    harness.input.value = '/p hi';
    fireInputEvent(harness, 'input');
    expect(harness.input.style.color).toBe('#7fd4ff');
    tabButton(harness, 'general').dispatchEvent(click(1));
    expect(harness.input.style.color).toBe('#7fd4ff');
  });
});
