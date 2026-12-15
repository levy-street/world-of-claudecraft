// @vitest-environment happy-dom
//
// The clickable channel tag at the head of a chat line: it is found in every
// locale's template, sits where the plain tag sat, and leaves the rest of the
// line (the sender, links in the body) alone.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHAT_TEMPLATE_KEYS } from '../src/ui/chat_template_keys';
import { chatChannelTagEl, splitChannelTag } from '../src/ui/hud/chat/chat_channel_tag';
import { CHAT_TAB_CHANNELS } from '../src/ui/hud/chat/chat_channels';
import {
  appendChatLineParts,
  CHAT_MESSAGE_TOKEN,
  CHAT_NAME_TOKEN,
} from '../src/ui/hud/chat/chat_line';
import { ensureLocaleLoaded, setLanguage, supportedLanguages, t } from '../src/ui/i18n';

const render = (key: (typeof CHAT_TEMPLATE_KEYS)[keyof typeof CHAT_TEMPLATE_KEYS]) =>
  t(key, { name: CHAT_NAME_TOKEN, message: CHAT_MESSAGE_TOKEN });
const leadOf = (rendered: string) => rendered.split(CHAT_NAME_TOKEN)[0];

const TAGGED = CHAT_TAB_CHANNELS.filter((channel) => channel !== 'say' && channel !== 'yell');

function line(rendered: string, onOpen: (() => void) | null, message = 'hello') {
  const div = document.createElement('div');
  const sender = document.createElement('span');
  sender.className = 'chat-player-name';
  sender.textContent = 'Zyx';
  appendChatLineParts(div, rendered, {
    channelTag: onOpen ? (tag) => chatChannelTagEl(document, 'guild', tag, onOpen) : null,
    roleTag: null,
    aiTag: null,
    streamerBadge: null,
    sender,
    appendBody: (parent) => parent.append(document.createTextNode(message)),
  });
  document.body.append(div);
  return { div, sender, tag: div.querySelector<HTMLElement>('.chat-channel-tag') };
}

afterEach(() => {
  document.body.textContent = '';
  setLanguage('en');
});

describe('splitChannelTag', () => {
  it('finds the tag of every tagged channel in every locale, and none on say or yell', async () => {
    for (const lang of supportedLanguages) {
      await ensureLocaleLoaded(lang);
      setLanguage(lang);
      for (const channel of TAGGED) {
        const split = splitChannelTag(leadOf(render(CHAT_TEMPLATE_KEYS[channel])));
        expect(split?.tag, `${lang} ${channel}`).toMatch(/^\[[^[\]]+\]$/);
      }
      for (const channel of ['say', 'yell', 'whisper', 'toWhisper', 'emote', 'roll'] as const) {
        const lead = leadOf(render(CHAT_TEMPLATE_KEYS[channel]));
        expect(splitChannelTag(lead), `${lang} ${channel}`).toBeNull();
      }
    }
  });

  it("takes the inner bracket of the pseudo-locale's wrapped template", () => {
    expect(splitChannelTag('[[Guild] ')).toEqual({ before: '[', tag: '[Guild]', after: ' ' });
  });
});

describe('the clickable tag in a chat line', () => {
  it('replaces the plain tag in place without changing the line text', () => {
    const { div, tag } = line(render(CHAT_TEMPLATE_KEYS.guild), () => {});
    expect(tag?.textContent).toBe('[Guild]');
    expect(div.firstChild).toBe(tag);
    expect(div.textContent).toBe('[Guild] Zyx: hello');
  });

  it('is a named, focusable button', () => {
    const { tag } = line(render(CHAT_TEMPLATE_KEYS.guild), () => {});
    expect(tag?.getAttribute('role')).toBe('button');
    expect(tag?.tabIndex).toBe(0);
    expect(tag?.getAttribute('aria-label')).toBe('Go to the Guild chat tab');
  });

  it('never reads a bracket in the message as a tag', () => {
    const { div } = line(render(CHAT_TEMPLATE_KEYS.say), () => {}, '[Guild] come here');
    expect(div.querySelector('.chat-channel-tag')).toBeNull();
    expect(div.textContent).toBe('Zyx says: [Guild] come here');
  });

  it('stays plain text without a builder', () => {
    const { div, tag } = line(render(CHAT_TEMPLATE_KEYS.raidWarning), null);
    expect(tag).toBeNull();
    expect(div.textContent).toBe('[Raid Warning] Zyx: hello');
  });

  it('opens once per mouse click, touch tap, Enter and Space, and never from the name', () => {
    const open = vi.fn();
    const { tag, sender } = line(render(CHAT_TEMPLATE_KEYS.guild), open);
    if (!tag) throw new Error('no tag');

    tag.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(open).toHaveBeenCalledTimes(1);

    for (const type of ['pointerdown', 'pointerup']) {
      tag.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 3 }));
    }
    // The click the browser synthesizes after the tap must not open it again.
    tag.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(open).toHaveBeenCalledTimes(2);

    // The window-level game keys (Enter opens the composer, Space jumps) never see a
    // press the tag used.
    const gameKeys = vi.fn();
    document.body.addEventListener('keydown', gameKeys);
    for (const key of ['Enter', ' ', 'a']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      tag.dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(key !== 'a');
    }
    expect(gameKeys).toHaveBeenCalledTimes(1);
    document.body.removeEventListener('keydown', gameKeys);
    expect(open).toHaveBeenCalledTimes(4);

    sender.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(open).toHaveBeenCalledTimes(4);
  });

  it('a mouse click drops focus; a keyboard press keeps it', () => {
    const { tag } = line(render(CHAT_TEMPLATE_KEYS.guild), () => {});
    tag?.focus();
    tag?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(document.activeElement).toBe(tag);
    tag?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(document.activeElement).not.toBe(tag);
  });
});
