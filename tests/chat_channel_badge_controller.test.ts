import { describe, expect, it } from 'vitest';
import { ChatChannelBadge } from '../src/ui/hud/chat/chat_channel_badge_controller';
import { FakeDocument, type FakeElement } from './helpers/fake_dom';

const PARTY = '#7fd4ff';
const GENERAL = '#ffc0a0';

type Box = { left: number; top: number; width: number; height: number };

// The input's offset box (what the badge is positioned from) and its viewport
// rect (what the flip decision reads) are set together, as a browser reports them.
function place(input: FakeElement, offset: Box, viewportTop = offset.top): void {
  input.offsetLeft = offset.left;
  input.offsetTop = offset.top;
  input.offsetWidth = offset.width;
  input.offsetHeight = offset.height;
  input.setRect({ ...offset, top: viewportTop });
}

function setup(offset: Box = { left: 40.4, top: 300.6, width: 360, height: 30 }) {
  const doc = new FakeDocument();
  const panel = doc.createElement('div');
  doc.body.appendChild(panel);
  const before = panel.appendChild(doc.createElement('div'));
  const input = panel.appendChild(doc.element('chat-input', 'textarea'));
  place(input, offset);
  const badge = new ChatChannelBadge(doc as unknown as Document);
  const show = (label: string, color: string) =>
    badge.show(label, color, input as unknown as HTMLElement);
  const el = () =>
    doc
      .getElementById('chat-input')
      ?.parentElement?.children.find((c) => (c as { id?: string }).id === 'chat-channel-badge') as
      | (FakeElement & { hidden?: boolean; id?: string })
      | undefined;
  return { doc, panel, before, input, badge, show, el };
}

describe('ChatChannelBadge (the live channel label beside the chat input)', () => {
  it('mints nothing until first shown, then one decorative element just before the input', () => {
    const { panel, before, input, show, el } = setup();
    expect(panel.children).toEqual([before, input]);
    show('Party', PARTY);
    show('General', GENERAL);
    expect(panel.children).toHaveLength(3);
    expect(panel.children[1]).toBe(el());
    expect(panel.children[2]).toBe(input);
    expect(el()?.id).toBe('chat-channel-badge');
    expect(el()?.classList.contains('chat-channel-badge')).toBe(true);
    expect(el()?.attributes.get('aria-hidden')).toBe('true');
  });

  it('follows the input into a new parent (the mobile composer moves into the chat panel)', () => {
    const { doc, panel, input, show, el } = setup();
    show('Party', PARTY);
    const chatPanel = doc.body.appendChild(doc.createElement('div'));
    chatPanel.appendChild(input);
    show('Party', PARTY);
    expect(panel.children.some((c) => (c as { id?: string }).id === 'chat-channel-badge')).toBe(
      false,
    );
    expect(chatPanel.children).toEqual([el(), input]);
  });

  it('paints the label and channel colour at the input top-left offset (rounded)', () => {
    const { show, el } = setup();
    show('Party', PARTY);
    expect(el()?.textContent).toBe('Party');
    expect(el()?.style.getPropertyValue('--chat-badge-color')).toBe(PARTY);
    expect(el()?.style.left).toBe('40px');
    expect(el()?.style.top).toBe('301px');
    expect(el()?.classList.contains('chat-channel-badge-below')).toBe(false);
    expect(el()?.hidden).toBe(false);
  });

  it('flips below the input right edge when there is no room above it on screen', () => {
    // Offset box inside the panel, but the panel itself sits at the top of the screen.
    const { input, show, el } = setup();
    place(input, { left: 10, top: 6, width: 300, height: 40 }, 8);
    show('Party', PARTY);
    expect(el()?.classList.contains('chat-channel-badge-below')).toBe(true);
    expect(el()?.style.left).toBe('310px');
    expect(el()?.style.top).toBe('46px');
    // Room again (offset unchanged, the screen position moved): back above, left edge.
    place(input, { left: 10, top: 6, width: 300, height: 40 }, 200);
    show('Party', PARTY);
    expect(el()?.classList.contains('chat-channel-badge-below')).toBe(false);
    expect(el()?.style.left).toBe('10px');
    expect(el()?.style.top).toBe('6px');
    // The flip margin (32 CSS px of headroom above the input) is the boundary.
    place(input, { left: 10, top: 6, width: 300, height: 40 }, 31);
    show('Party', PARTY);
    expect(el()?.classList.contains('chat-channel-badge-below')).toBe(true);
    place(input, { left: 10, top: 6, width: 300, height: 40 }, 32);
    show('Party', PARTY);
    expect(el()?.classList.contains('chat-channel-badge-below')).toBe(false);
  });

  it('writes nothing when shown again with the same label, colour and position', () => {
    const { panel, show, el } = setup();
    show('Party', PARTY);
    const badge = el() as FakeElement;
    // Sentinels: any write on the repeat call would overwrite them.
    badge.textContent = 'sentinel';
    badge.style.left = 'sentinel';
    badge.style.top = 'sentinel';
    badge.style.setProperty('--chat-badge-color', 'sentinel');
    const order = [...panel.children];
    show('Party', PARTY);
    expect(panel.children).toEqual(order);
    expect(badge.textContent).toBe('sentinel');
    expect(badge.style.left).toBe('sentinel');
    expect(badge.style.top).toBe('sentinel');
    expect(badge.style.getPropertyValue('--chat-badge-color')).toBe('sentinel');
    // A changed label rewrites only the label.
    show('General', PARTY);
    expect(badge.textContent).toBe('General');
    expect(badge.style.left).toBe('sentinel');
  });

  it('does nothing while the input is detached', () => {
    const { input, show, badge, el } = setup();
    input.remove();
    show('Party', PARTY);
    expect(badge.visible).toBe(false);
    expect(el()).toBeUndefined();
  });

  it('hide is idempotent and a later show reveals it again', () => {
    const { badge, show, el } = setup();
    badge.hide(); // before any show: no element, no throw
    show('Party', PARTY);
    expect(badge.visible).toBe(true);
    badge.hide();
    expect(badge.visible).toBe(false);
    const node = el() as FakeElement & { hidden?: unknown };
    expect(node.hidden).toBe(true);
    node.hidden = 'sentinel';
    badge.hide();
    expect(node.hidden).toBe('sentinel');
    show('Party', PARTY);
    expect(node.hidden).toBe(false);
  });
});
