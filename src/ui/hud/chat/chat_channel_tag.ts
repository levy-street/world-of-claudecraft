// The clickable channel tag at the head of a chat line ("[Guild]", "[Party]"):
// activating it takes the player to that channel's tab. The caller supplies the
// jump; this module only finds the tag in the localized template and builds its
// element. Nodes only (createElement/textContent), so nothing here can inject
// markup.

import { t } from '../../i18n';
import { blurIfPointerClick } from '../../pointer_blur';
import { bindTouchTap } from '../../touch_tap';
import { CHANNEL_LABEL_KEYS, type ChatTabChannel } from './chat_channels';

// The innermost bracket pair, so the pseudo-locale's own outer bracket
// ("[[Guild] name: ...]") is left out of the tag.
const TAG_RE = /\[[^[\]]+\]/;

/** Split the template text before the sender's name around its channel tag, or
 *  null when the line has none ("{name} says: ..."). */
export function splitChannelTag(
  lead: string,
): { before: string; tag: string; after: string } | null {
  const match = TAG_RE.exec(lead);
  if (!match) return null;
  return {
    before: lead.slice(0, match.index),
    tag: match[0],
    after: lead.slice(match.index + match[0].length),
  };
}

/** The tag as a link to its channel's tab, for mouse, touch and keyboard. */
export function chatChannelTagEl(
  doc: Document,
  channel: ChatTabChannel,
  tag: string,
  onOpen: () => void,
): HTMLSpanElement {
  const el = doc.createElement('span');
  el.className = 'chat-channel-tag';
  el.textContent = tag;
  const label = t('hudChrome.chatTabs.goTo', { channel: t(CHANNEL_LABEL_KEYS[channel]) });
  el.title = label;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', label);
  el.tabIndex = 0;
  // bindTouchTap covers the mouse click too; a second click listener would fire twice.
  bindTouchTap(el, (event) => {
    onOpen();
    // A mouse click must not leave the tag focused, or the next Space re-presses it.
    blurIfPointerClick(event as MouseEvent, el);
  });
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    // Keep the press off the game's own keys: Enter opens the composer, Space jumps.
    event.stopPropagation();
    onOpen();
  });
  return el;
}
