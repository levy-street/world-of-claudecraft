// The live channel badge on the chat input: a small coloured label ("Party",
// "General", "Whisper") that shows where the line being typed will go BEFORE the
// player presses Enter. The decision (which channel, which colour) is the pure
// previewSendTarget in ./chat_channel_hints_core; this module only owns the one
// element, its text, its colour and its position.
//
// The badge is mounted as the input's previous sibling, in whatever parent the
// input currently has (the desktop composer sits at body level, the mobile one
// is moved into the chat panel when chat opens). Sharing the parent means it
// shares the input's containing block, stacking context and UI zoom, so it is
// positioned from the input's offset box and can never end up under a layer the
// input is drawn above.
//
// Cold chrome: it repaints on a chat-input keystroke, focus or viewport resize,
// never per frame, and writes only when the label, colour or position actually
// changed. Per repaint it reads the input's offset box plus one bounding rect
// (for the flip decision), after the composer's own autosize and anchoring have
// run, because the owner listens at the document (bubble phase), which fires
// after the input's own listeners.

const BADGE_ID = 'chat-channel-badge';
// Above the input's left edge by default; when there is no room above (the
// mobile composer at the top of the screen with the keyboard open) it moves
// below the input's RIGHT edge, away from the left-aligned chat tabs.
const BELOW_CLASS = 'chat-channel-badge-below';
// Badge height in CSS px with headroom for the larger mobile label and UI scale,
// used only to decide whether it fits above.
const FLIP_MARGIN_PX = 32;

export class ChatChannelBadge {
  private el: HTMLElement | null = null;
  private anchor: HTMLElement | null = null;
  private lastLabel = '';
  private lastColor = '';
  private lastLeft = Number.NaN;
  private lastTop = Number.NaN;
  private lastBelow = false;
  private shown = false;

  constructor(private readonly doc: Document) {}

  /** Whether the badge is currently visible (a viewport resize repaints it). */
  get visible(): boolean {
    return this.shown;
  }

  /** Show `label` tinted `color`, pinned to the input's top-left corner. */
  show(label: string, color: string, input: HTMLElement): void {
    const parent = input.parentElement;
    if (!parent) return;
    // Every layout read first, in one pass, before this call writes anything.
    const below = input.getBoundingClientRect().top < FLIP_MARGIN_PX;
    const x = input.offsetLeft;
    const y = input.offsetTop;
    const left = Math.round(below ? x + input.offsetWidth : x);
    const top = Math.round(below ? y + input.offsetHeight : y);
    const el = this.ensure();
    if (el.parentElement !== parent || this.anchor !== input) {
      parent.insertBefore(el, input);
      this.anchor = input;
    }
    if (label !== this.lastLabel) {
      el.textContent = label;
      this.lastLabel = label;
    }
    if (color !== this.lastColor) {
      el.style.setProperty('--chat-badge-color', color);
      this.lastColor = color;
    }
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

  private ensure(): HTMLElement {
    if (this.el) return this.el;
    const el = this.doc.createElement('div');
    el.id = BADGE_ID;
    el.className = 'chat-channel-badge';
    // Decorative for assistive tech: the input's placeholder and the chat log's
    // own channel prefixes already carry the channel in text.
    el.setAttribute('aria-hidden', 'true');
    el.hidden = true;
    this.el = el;
    return el;
  }
}
