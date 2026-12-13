// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { chatItemLinkRef, chatLinkInstanceView } from '../src/sim/chat_item_link';
import { ITEMS } from '../src/sim/data';
import type { ItemDef, ItemInstancePayload } from '../src/sim/types';
import { itemDisplayName } from '../src/ui/entity_i18n';
import {
  appendChatMessageBody,
  type ChatLinkBodyDeps,
  chatItemLinkLabel,
  chatLinkPlainText,
} from '../src/ui/hud/chat/chat_link_body';
import { setLanguage } from '../src/ui/i18n';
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
