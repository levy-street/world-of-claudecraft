// The optional `itemLinks` field every player-to-player chat emit spreads,
// the speakerTitle / speakerClass pattern: absent (no key at all) for a line
// that links no copy the sender holds, so ordinary chat events stay
// byte-identical to their pre-link shape. Pure; zero rng.

import { type ChatItemLink, playerChatLinkCopies, resolveChatItemLinks } from '../chat_item_link';
import type { PlayerMeta } from '../sim';

export function chatItemLinksField(
  meta: Pick<PlayerMeta, 'inventory' | 'equipment' | 'equipmentInstance'>,
  text: string,
): { itemLinks?: ChatItemLink[] } {
  if (!text.includes('@')) return {};
  const itemLinks = resolveChatItemLinks(text, playerChatLinkCopies(meta));
  return itemLinks.length > 0 ? { itemLinks } : {};
}

/** The same resolution as a bare list, for the server's guild and officer
 *  chat, which never pass through the sim router. A sender with no live
 *  player state links nothing. */
export function chatItemLinksFor(
  meta: Pick<PlayerMeta, 'inventory' | 'equipment' | 'equipmentInstance'> | null | undefined,
  text: string,
): ChatItemLink[] {
  return meta ? (chatItemLinksField(meta, text).itemLinks ?? []) : [];
}
