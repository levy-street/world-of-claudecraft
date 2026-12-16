// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CHAT_LINK_BOUND_SENTINEL,
  chatItemLinkRef,
  chatLinkInstanceView,
} from '../src/sim/chat_item_link';
import { ITEMS, QUESTS } from '../src/sim/data';
import type { ItemDef, ItemInstancePayload } from '../src/sim/types';
import { questTitle } from '../src/ui/entity_display_core';
import { itemDisplayName } from '../src/ui/entity_i18n';
import {
  appendChatMessageBody,
  type ChatLinkBodyDeps,
  chatItemLinkLabel,
  chatLinkPlainText,
} from '../src/ui/hud/chat/chat_link_body';
import { setLanguage, t } from '../src/ui/i18n';
import { instanceBindingLines } from '../src/ui/item_instance_tooltip';
import { itemNameColor } from '../src/ui/item_name_color';

const BLADE = 'redbrook_blade';
const COPY: ItemInstancePayload = {
  name: 'Dawnsplitter',
  perfected: true,
  rolled: { quality: 'legendary' },
  enchant: 'enchant_weapon_might',
};
const REF = chatItemLinkRef(BLADE, COPY)!;
const LINKS = [{ itemId: BLADE, ref: REF, instance: chatLinkInstanceView(COPY)! }];

afterEach(() => setLanguage('en'));

function render(text: string, itemLinks: unknown) {
  const tooltips: { item: ItemDef; instance?: ItemInstancePayload }[] = [];
  const thunks: (() => string)[] = [];
  const deps: ChatLinkBodyDeps = {
    doc: document,
    maskChat: (s) => s.replace(/darn/g, '****'),
    itemTooltip: (item, instance) => {
      tooltips.push({ item, instance });
      return 'tooltip';
    },
    attachTooltip: (_el, html) => thunks.push(html),
    openLinkedQuest: () => {},
  };
  const parent = document.createElement('div');
  appendChatMessageBody(deps, parent, text, 1, itemLinks);
  for (const thunk of thunks) thunk();
  return { parent, tooltips };
}

describe('chat item links render the linked copy', () => {
  it('a resolved legendary shows its chosen name, legendary color, and its own tooltip', () => {
    const { parent, tooltips } = render(`see [[i:${BLADE}@${REF}]]`, LINKS);
    const link = parent.querySelector<HTMLElement>('.chat-item-link')!;
    expect(link.textContent).toBe('[Dawnsplitter]');
    expect(link.style.color).toBe(
      itemNameColor({ kind: ITEMS[BLADE].kind, quality: 'legendary' }).toLowerCase(),
    );
    expect(tooltips).toEqual([{ item: ITEMS[BLADE], instance: chatLinkInstanceView(COPY) }]);
  });

  it('a reference with no matching sim link renders the base item', () => {
    const { parent, tooltips } = render(`[[i:${BLADE}@${REF}]]`, undefined);
    expect(parent.textContent).toBe(`[${itemDisplayName(ITEMS[BLADE])}]`);
    expect(tooltips[0].instance).toBeUndefined();
    // a link resolved for ANOTHER token in the line never decorates this one
    const other = render(`[[i:${BLADE}@deadbeef]]`, LINKS);
    expect(other.tooltips[0].instance).toBeUndefined();
  });

  it('masks a chosen name like the rest of the body', () => {
    const copy = { name: 'darn blade' };
    const ref = chatItemLinkRef(BLADE, copy)!;
    const { parent } = render(`[[i:${BLADE}@${ref}]]`, [{ itemId: BLADE, ref, instance: copy }]);
    expect(parent.textContent).toBe('[**** blade]');
  });

  it('the label and bubble text resolve in the reader language, the chosen name stays as written', () => {
    expect(chatItemLinkLabel(ITEMS[BLADE], undefined, (s) => s).text).toBe(
      `[${itemDisplayName(ITEMS[BLADE])}]`,
    );
    expect(chatLinkPlainText(`hi [[i:${BLADE}@${REF}]]`, LINKS)).toBe('hi [Dawnsplitter]');
    expect(chatLinkPlainText(`hi [[i:${BLADE}@${REF}]]`, undefined)).toBe(
      `hi [${itemDisplayName(ITEMS[BLADE])}]`,
    );
  });
});

describe('chat quest links open the linked quest', () => {
  function renderQuest(text: string) {
    const opened: [string, number | undefined][] = [];
    const deps: ChatLinkBodyDeps = {
      doc: document,
      maskChat: (s) => s,
      itemTooltip: () => '',
      attachTooltip: () => {},
      openLinkedQuest: (questId, fromPid) => opened.push([questId, fromPid]),
    };
    const parent = document.createElement('div');
    appendChatMessageBody(deps, parent, text, 7, undefined);
    return { parent, opened };
  }
  const QUEST = Object.keys(QUESTS)[0];

  it('a known quest is a focusable button that opens with the author pid', () => {
    const { parent, opened } = renderQuest(`do [[q:${QUEST}]]`);
    const link = parent.querySelector<HTMLElement>('.chat-quest-link')!;
    expect(link.textContent).toBe(`[${questTitle(QUEST)}]`);
    expect(link.getAttribute('role')).toBe('button');
    expect(link.tabIndex).toBe(0);
    link.click();
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    link.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    link.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }));
    link.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', cancelable: true }));
    expect(opened).toEqual([
      [QUEST, 7],
      [QUEST, 7],
      [QUEST, 7],
    ]);
  });

  it('an unknown or prototype quest id renders as [?]', () => {
    for (const id of ['no_such_quest', 'constructor']) {
      const { parent } = renderQuest(`[[q:${id}]]`);
      expect(parent.querySelector('.chat-quest-link')).toBeNull();
      expect(parent.textContent).toBe('[?]');
    }
  });
});

describe('the linked copy tooltip states the bind from the sentinel', () => {
  it('a bound link view still reads as bound, never as unbound', () => {
    const view = chatLinkInstanceView({ boundTo: 41 })!;
    expect(view.boundTo).toBe(CHAT_LINK_BOUND_SENTINEL);
    const html = instanceBindingLines(view, 'weapon');
    expect(html).toContain(t('hudChrome.crafting.commissionBound'));
    expect(html).not.toContain(t('hudChrome.crafting.commissionUnbound'));
  });
});

describe('the HUD feeds each chat event its own resolved links', () => {
  // The chat log, the speech bubble and the raid-warning banner all read the
  // event's itemLinks; dropping any of these, or the reset that keeps one
  // line's links off the next, would quietly unlink copies or leak them.
  const hud = readFileSync(path.join(__dirname, '../src/ui/hud.ts'), 'utf8').replace(
    /^\s*\/\/.*$/gm,
    '',
  );
  it('sets the links for the chat log, then clears them after the event', () => {
    const set = hud.indexOf('this.chatEventItemLinks = ev.itemLinks;');
    const reset = hud.indexOf('this.chatEventItemLinks = undefined;');
    expect(set).toBeGreaterThan(0);
    expect(reset).toBeGreaterThan(set);
    expect(hud.split('this.chatEventItemLinks = ').length - 1).toBe(2);
    expect(hud).toMatch(
      /appendChatMessageBody\(this\.chatLinkDeps, parent, text, fromPid, this\.chatEventItemLinks\)/,
    );
  });

  it('the raid-warning banner and the bubble show resolved, masked names', () => {
    expect(hud).toContain(
      'this.raidWarningBanner.show(this.maskChat(chatLinkPlainText(text, ev.itemLinks)));',
    );
    expect(hud).toContain('this.maskChat(chatLinkPlainText(visibleText, ev.itemLinks))');
  });
});
