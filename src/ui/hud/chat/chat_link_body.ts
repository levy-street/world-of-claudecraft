// Chat message bodies with quest and item links, moved out of hud.ts.
//
// A body is plain text with name-free link tokens (src/ui/hud/quest/
// quest_link.ts parses them). Quest tokens open the quest dialog; item tokens
// become quality-colored, inspectable spans whose tooltip is the HUD's own
// item tooltip. An item token that carries a copy reference
// (`[[i:id@ref]]`) shows that exact copy ONLY when the chat event carries
// the matching sim-resolved link (`itemLinks`, src/sim/chat_item_link.ts):
// the per-copy payload comes from the event, never from the text, so a typed
// or forged reference renders the base item.
//
// Nodes only: everything is built with createElement/textContent, so nothing
// here can inject markup. The label is resolved locally (the reader's own
// language); the one player-authored part, a legendary copy's chosen name,
// passes through the reader's profanity mask like the rest of the body.

import { chatItemLinkFor } from '../../../sim/chat_item_link';
import { ITEMS, QUESTS } from '../../../sim/data';
import type { ItemDef, ItemInstancePayload } from '../../../sim/types';
import { questTitle } from '../../entity_display_core';
import { itemDisplayName } from '../../entity_i18n';
import { instanceBaseName, tooltipEffectiveQuality } from '../../item_instance_tooltip';
import { itemNameColor } from '../../item_name_color';
import { knownItemDef, ownEntry } from '../../known_item';
import { lootQualityAriaName } from '../../loot_quality_view';
import { parseChatSegments } from '../quest/quest_link';

export interface ChatLinkBodyDeps {
  readonly doc: Document;
  /** The reader's profanity mask for chat text (identity when the filter is off). */
  maskChat(text: string): string;
  /** The HUD item tooltip for a copy (the bags' tooltip builder). */
  itemTooltip(item: ItemDef, instance: ItemInstancePayload | undefined): string;
  attachTooltip(el: HTMLElement, html: () => string): void;
  /** Open a linked quest; the author's pid lets party members accept a share. */
  openLinkedQuest(questId: string, fromPid: number | undefined): void;
}

/** The bracketed label of an item link: a named copy's chosen name (masked)
 *  or the localized def name, plus the loot-quality word when the copy has
 *  one. Colored by the copy's EFFECTIVE quality, so a promoted legendary
 *  reads orange even though its def is epic. */
export function chatItemLinkLabel(
  item: ItemDef,
  instance: ItemInstancePayload | undefined,
  maskChat: (text: string) => string,
): { text: string; color: string } {
  const name =
    typeof instance?.name === 'string'
      ? maskChat(instance.name)
      : instanceBaseName(item, instance, itemDisplayName(item));
  return {
    text: `[${lootQualityAriaName(name, instance)}]`,
    color: itemNameColor({ kind: item.kind, quality: tooltipEffectiveQuality(item, instance) }),
  };
}

/** Append one item link. An unknown id (content drift between players)
 *  degrades to a plain "[?]". */
export function appendChatItemLink(
  deps: ChatLinkBodyDeps,
  parent: HTMLElement,
  itemId: string,
  instance?: ItemInstancePayload,
): void {
  // knownItemDef, not bare truthiness: the token charset admits prototype
  // keys ([[i:constructor]] is peer-typed text).
  const item = knownItemDef(ITEMS, itemId);
  if (!item) {
    parent.append(deps.doc.createTextNode(deps.maskChat('[?]')));
    return;
  }
  const label = chatItemLinkLabel(item, instance, deps.maskChat);
  const link = deps.doc.createElement('span');
  link.className = 'chat-item-link';
  link.style.color = label.color;
  link.textContent = label.text;
  link.tabIndex = 0;
  deps.attachTooltip(link, () => deps.itemTooltip(item, instance));
  parent.append(link);
}

function appendQuestLink(
  deps: ChatLinkBodyDeps,
  parent: HTMLElement,
  questId: string,
  fromPid: number | undefined,
): void {
  if (!ownEntry(QUESTS, questId)) {
    parent.append(deps.doc.createTextNode(deps.maskChat('[?]')));
    return;
  }
  const link = deps.doc.createElement('span');
  link.className = 'chat-quest-link';
  link.textContent = `[${questTitle(questId)}]`;
  link.setAttribute('role', 'button');
  link.tabIndex = 0;
  const open = (): void => deps.openLinkedQuest(questId, fromPid);
  link.addEventListener('click', open);
  link.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    open();
  });
  parent.append(link);
}

/** A player chat body: masked text, clickable quest links bound to the
 *  author, and item links resolved against the event's `itemLinks`. */
export function appendChatMessageBody(
  deps: ChatLinkBodyDeps,
  parent: HTMLElement,
  text: string,
  fromPid: number | undefined,
  itemLinks: unknown,
): void {
  for (const seg of parseChatSegments(text)) {
    if (seg.kind === 'text') {
      if (seg.value) parent.append(deps.doc.createTextNode(deps.maskChat(seg.value)));
    } else if (seg.kind === 'item') {
      appendChatItemLink(deps, parent, seg.itemId, chatItemLinkFor(itemLinks, seg.itemId, seg.ref));
    } else {
      appendQuestLink(deps, parent, seg.questId, fromPid);
    }
  }
}

/** The plain-text form of a chat body with every token replaced by its
 *  [Name]: for 3D chat bubbles, which cannot host interactive spans. A
 *  linked copy's chosen name shows here too. Unmasked: the caller masks the
 *  whole string. */
export function chatLinkPlainText(text: string, itemLinks: unknown): string {
  return parseChatSegments(text)
    .map((s) => {
      if (s.kind === 'text') return s.value;
      if (s.kind === 'item') {
        const item = knownItemDef(ITEMS, s.itemId);
        if (!item) return '[?]';
        return chatItemLinkLabel(item, chatItemLinkFor(itemLinks, s.itemId, s.ref), (x) => x).text;
      }
      return `[${ownEntry(QUESTS, s.questId) ? questTitle(s.questId) : '?'}]`;
    })
    .join('');
}
