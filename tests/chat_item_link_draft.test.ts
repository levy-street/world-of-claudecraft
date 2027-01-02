import { afterEach, describe, expect, it } from 'vitest';
import { chatItemLinkRef } from '../src/sim/chat_item_link';
import { heroicVariantId } from '../src/sim/content/heroic_variants';
import { ITEMS } from '../src/sim/data';
import type { ItemInstancePayload } from '../src/sim/types';
import { itemDisplayName } from '../src/ui/entity_i18n';
import type { ChatContextMenuPort } from '../src/ui/hud/chat/chat_window_controller';
import { ChatWindowController } from '../src/ui/hud/chat/chat_window_controller';
import { setLanguage } from '../src/ui/i18n';
import { FakeDocument } from './helpers/fake_dom';

afterEach(() => {
  setLanguage('en');
});

function makeController() {
  const document = new FakeDocument();
  document.element('chatlog-tabs');
  const input = document.element('chat-input', 'input');
  const chatLog = document.element('chatlog');
  const combatLog = document.element('combatlog');
  const menu = document.element('ctx-menu');
  const contextMenu: ChatContextMenuPort = {
    element: menu as unknown as HTMLElement,
    opener: () => null,
    setOpener: () => {},
    close: () => {},
    place: () => {},
    bind: () => {},
  };
  const controller = new ChatWindowController({
    document: document as unknown as Document,
    storage: { getItem: () => null, setItem: () => {} },
    chatLog: chatLog as unknown as HTMLElement,
    combatLog: combatLog as unknown as HTMLElement,
    contextMenu,
    sendChat: () => {},
    isMobileLayout: () => false,
    itemDisplayName: (itemId) => {
      const item = ITEMS[itemId];
      return item ? itemDisplayName(item) : null;
    },
    questTitle: (questId) => questId,
    selectedQuestId: () => null,
    hasQuest: () => false,
    showError: () => {},
    openWhoTab: () => false,
    openGroupFinder: () => {},
    isOnline: () => false,
    socialKnown: () => true,
    chatMembership: () => ({ inParty: false, guild: null, inBattleground: false }),
    logHint: () => {},
  });
  controller.init();
  return { input, controller };
}

describe('item links in a chat draft', () => {
  it('preserves distinct base and heroic item ids when their display names match', () => {
    const { input, controller } = makeController();

    setLanguage('en');
    const baseId = 'moonshroud_robe';
    const heroicId = heroicVariantId(baseId);
    expect(ITEMS[heroicId].name).toBe(ITEMS[baseId].name);

    controller.insertItemLink(baseId);
    controller.insertItemLink(heroicId);

    expect(input.value).toBe('[Moonwrack Robe] [Moonwrack Robe]');
    expect(controller.composeSend(input.value)).toBe(`/say [[i:${baseId}]] [[i:${heroicId}]]`);
  }, 15_000);

  it('names one exact copy: its chosen name in the draft, its reference in the token', () => {
    setLanguage('en');
    const { input, controller } = makeController();
    const copy: ItemInstancePayload = {
      guid: 'owner-only',
      name: 'Dawnsplitter',
      perfected: true,
      rolled: { quality: 'legendary' },
    };
    controller.insertItemLink('redbrook_blade', copy);
    expect(input.value).toBe('[Dawnsplitter]');
    const ref = chatItemLinkRef('redbrook_blade', copy);
    expect(ref).not.toBeNull();
    expect(controller.composeSend(input.value)).toBe(`/say [[i:redbrook_blade@${ref}]]`);
  });

  it('links a copy with nothing public to show as the plain item', () => {
    setLanguage('en');
    const { input, controller } = makeController();
    controller.insertItemLink('redbrook_blade', { guid: 'owner-only', locked: true });
    expect(controller.composeSend(input.value)).toBe('/say [[i:redbrook_blade]]');
  });
});
