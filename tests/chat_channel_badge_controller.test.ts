import { describe, expect, it } from 'vitest';
import { ChatChannelBadge } from '../src/ui/hud/chat/chat_channel_badge_controller';
import { FakeDocument, type FakeElement } from './helpers/fake_dom';

const PARTY = '#7fd4ff';
const GENERAL = '#ffc0a0';

function setup(rect = { left: 40.4, top: 300.6, width: 360, height: 30 }) {
  const doc = new FakeDocument();
  const input = doc.element('chat-input', 'textarea');
  input.setRect(rect);
  const badge = new ChatChannelBadge(doc as unknown as Document);
  const show = (label: string, color: string) =>
    badge.show(label, color, input as unknown as HTMLElement);
  const el = () => doc.body.children[0] as FakeElement & { hidden?: boolean; id?: string };
  return { doc, input, badge, show, el };
}

describe('ChatChannelBadge (the live channel label over the chat input)', () => {
  it('mints nothing until first shown, then one decorative element on the body', () => {
    const { doc, show, el } = setup();
    expect(doc.body.children).toHaveLength(0);
    show('Party', PARTY);
    show('General', GENERAL);
    expect(doc.body.children).toHaveLength(1);
    expect(el().id).toBe('chat-channel-badge');
    expect(el().classList.contains('chat-channel-badge')).toBe(true);
    expect(el().attributes.get('aria-hidden')).toBe('true');
  });

  it('paints the label and channel colour, pinned to the input top-left (rounded)', () => {
    const { show, el } = setup();
    show('Party', PARTY);
    expect(el().textContent).toBe('Party');
    expect(el().style.getPropertyValue('--chat-badge-color')).toBe(PARTY);
    expect(el().style.left).toBe('40px');
    expect(el().style.top).toBe('301px');
    expect(el().classList.contains('chat-channel-badge-below')).toBe(false);
    expect(el().hidden).toBe(false);
  });

  it('flips below the input when there is no room above it', () => {
    const { input, show, el } = setup({ left: 10, top: 8, width: 300, height: 40 });
    show('Party', PARTY);
    expect(el().classList.contains('chat-channel-badge-below')).toBe(true);
    expect(el().style.top).toBe('48px');
    // Room again: back above, anchored to the top edge.
    input.setRect({ left: 10, top: 200, width: 300, height: 40 });
    show('Party', PARTY);
    expect(el().classList.contains('chat-channel-badge-below')).toBe(false);
    expect(el().style.top).toBe('200px');
  });

  it('writes nothing when shown again with the same label, colour and position', () => {
    const { show, el } = setup();
    show('Party', PARTY);
    // Sentinels: any write on the repeat call would overwrite them.
    el().textContent = 'sentinel';
    el().style.left = 'sentinel';
    el().style.top = 'sentinel';
    el().style.setProperty('--chat-badge-color', 'sentinel');
    show('Party', PARTY);
    expect(el().textContent).toBe('sentinel');
    expect(el().style.left).toBe('sentinel');
    expect(el().style.top).toBe('sentinel');
    expect(el().style.getPropertyValue('--chat-badge-color')).toBe('sentinel');
    // A changed label rewrites only the label.
    show('General', PARTY);
    expect(el().textContent).toBe('General');
    expect(el().style.left).toBe('sentinel');
  });

  it('hide is idempotent and a later show reveals it again', () => {
    const { badge, show, el } = setup();
    badge.hide(); // before any show: no element, no throw
    show('Party', PARTY);
    badge.hide();
    expect(el().hidden).toBe(true);
    el().hidden = 'sentinel' as never;
    badge.hide();
    expect(el().hidden).toBe('sentinel');
    show('Party', PARTY);
    expect(el().hidden).toBe(false);
  });
});
