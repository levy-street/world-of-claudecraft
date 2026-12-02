// The live channel badge over the chat input: a small coloured label ("Party",
// "General", "Whisper") that shows where the line being typed will go BEFORE the
// player presses Enter. The decision (which channel, which colour) is the pure
// previewSendTarget in ./chat_channel_hints; this module only owns the one
// element, its text, its colour and its position.
//
// Cold chrome: it repaints on a chat-input keystroke or focus, never per frame,
// and writes only when the label, colour or position actually changed. It reads
// the input's box once per repaint (the one layout read its perf-budget row
// grants), after the composer's own autosize and anchoring have run, because the
// owner listens at the document (bubble phase), which fires after the input's
// own listeners.

const BADGE_ID = 'chat-channel-badge';
// Above the input by default; flipped below it when there is no room above (the
// mobile composer sits at the top of its panel).
const BELOW_CLASS = 'chat-channel-badge-below';
// Rough badge height in CSS px, used only to decide whether it fits above.
const FLIP_MARGIN_PX = 24;

export class ChatChannelBadge {
  private el: HTMLElement | null = null;
  private lastLabel = '';
  private lastColor = '';
  private lastLeft = Number.NaN;
  private lastTop = Number.NaN;
  private lastBelow = false;
  private shown = false;

  constructor(private readonly doc: Document) {}

  /** Show `label` tinted `color`, pinned to the input's top-left corner. */
  show(label: string, color: string, input: HTMLElement): void {
    const el = this.ensure();
    if (!el) return;
    if (label !== this.lastLabel) {
      el.textContent = label;
      this.lastLabel = label;
    }
    if (color !== this.lastColor) {
      el.style.setProperty('--chat-badge-color', color);
      this.lastColor = color;
    }
    const rect = input.getBoundingClientRect();
    const below = rect.top < FLIP_MARGIN_PX;
    const left = Math.round(rect.left);
    const top = Math.round(below ? rect.bottom : rect.top);
    if (left !== this.lastLeft) {
      el.style.left = `${left}px`;
      this.lastLeft = left;
    }
    if (top !== this.lastTop) {
      el.style.top = `${top}px`;
      this.lastTop = top;
    }
    if (below !== this.lastBelow) {
      el.classList.toggle(BELOW_CLASS, below);
      this.lastBelow = below;
    }
    if (!this.shown) {
      el.hidden = false;
      this.shown = true;
    }
  }

  hide(): void {
    if (!this.shown || !this.el) return;
    this.el.hidden = true;
    this.shown = false;
  }

  private ensure(): HTMLElement | null {
    if (this.el) return this.el;
    const body = this.doc.body;
    if (!body) return null;
    const el = this.doc.createElement('div');
    el.id = BADGE_ID;
    el.className = 'chat-channel-badge';
    // Decorative for assistive tech: the input's placeholder and the chat log's
    // own channel prefixes already carry the channel in text.
    el.setAttribute('aria-hidden', 'true');
    el.hidden = true;
    body.appendChild(el);
    this.el = el;
    return el;
  }
}
