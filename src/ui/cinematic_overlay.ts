// A scripted cinematic's screen (the first is the Masterless Strength's
// death, src/render/smith_heart_fx/final_death_cinematic.ts): the letterbox
// bars, the subtitle and the skip hint, drawn over the world while the HUD is
// hidden (src/game/cinematic_hold.ts owns when). The bars ride a scale on
// two fixed strips (never a layout change); the subtitle is the line's own
// catalog text through t(); the hint names the skip for the input in use.
//
// The pure half (`cinematicOverlayView`) decides what shows; the painter
// writes the DOM only when a value changed.

import { type TranslationKey, t } from './i18n';

/** What the overlay shows this frame. */
export interface CinematicOverlayView {
  /** The bars' share of their full height (0 to 1). */
  bars: number;
  /** The subtitle's catalog key (null none) and its fade. */
  subtitle: string | null;
  subtitleAlpha: number;
  /** The skip hint's catalog key, and its fade: shown as the scene opens,
   *  gone after `CINEMATIC_HINT_SECONDS` so the frame is the film's alone
   *  (the skip still works throughout). */
  hint: TranslationKey;
  hintAlpha: number;
  /** The black over the whole screen (0 clear, 1 black). */
  fade: number;
}

/** How long the skip hint shows as a scene opens (seconds), and its fade. */
export const CINEMATIC_HINT_SECONDS = 3;
const HINT_FADE = 0.6;

/** The hint for the input in use: a gamepad's when one is connected, the
 *  touch screen's on a touch device, else the keyboard's. */
export function cinematicSkipHint(touch: boolean, pad: boolean): TranslationKey {
  if (pad) return 'hudChrome.cinematic.skipPad';
  return touch ? 'hudChrome.cinematic.skipTouch' : 'hudChrome.cinematic.skipKey';
}

/** The overlay's view of a frame of the scene. */
export function cinematicOverlayView(
  frame: {
    bars: number;
    subtitle: string | null;
    subtitleAlpha: number;
    t?: number;
    fade?: number;
  },
  touch: boolean,
  pad: boolean,
  out: CinematicOverlayView = {
    bars: 0,
    subtitle: null,
    subtitleAlpha: 0,
    hint: 'hudChrome.cinematic.skipKey',
    hintAlpha: 0,
    fade: 0,
  },
): CinematicOverlayView {
  out.bars = Math.max(0, Math.min(1, frame.bars));
  out.subtitle = frame.subtitle;
  out.subtitleAlpha = frame.subtitle ? Math.max(0, Math.min(1, frame.subtitleAlpha)) : 0;
  out.hint = cinematicSkipHint(touch, pad);
  const since = frame.t ?? 0;
  const fade = Math.max(0, Math.min(1, (since - CINEMATIC_HINT_SECONDS) / HINT_FADE));
  out.hintAlpha = out.bars * (1 - fade);
  out.fade = Math.max(0, Math.min(1, frame.fade ?? 0));
  return out;
}

/** The overlay's DOM: built once, shown while a scene holds the screen. */
export class CinematicOverlay {
  private readonly root: HTMLDivElement;
  private readonly top: HTMLDivElement;
  private readonly bottom: HTMLDivElement;
  private readonly line: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private readonly black: HTMLDivElement;
  private shownBars = -1;
  private shownKey: string | null = '';
  private shownAlpha = -1;
  private shownHint = '';
  private shownHintAlpha = -1;
  private shownFade = -1;
  private shown = false;

  constructor(doc: Document) {
    this.root = doc.createElement('div');
    this.root.className = 'cinematic-overlay';
    this.root.hidden = true;
    this.top = doc.createElement('div');
    this.top.className = 'cinematic-bar cinematic-bar-top';
    this.bottom = doc.createElement('div');
    this.bottom.className = 'cinematic-bar cinematic-bar-bottom';
    this.line = doc.createElement('div');
    this.line.className = 'cinematic-subtitle';
    this.line.setAttribute('role', 'status');
    this.line.setAttribute('aria-live', 'polite');
    this.hint = doc.createElement('div');
    this.hint.className = 'cinematic-skip';
    this.black = doc.createElement('div');
    this.black.className = 'cinematic-fade';
    this.root.append(this.top, this.bottom, this.line, this.hint, this.black);
    doc.body.appendChild(this.root);
  }

  /** Paint a frame (only what changed). */
  paint(v: CinematicOverlayView): void {
    if (!this.shown) {
      this.shown = true;
      this.root.hidden = false;
    }
    const bars = Math.round(v.bars * 1000) / 1000;
    if (bars !== this.shownBars) {
      this.shownBars = bars;
      this.top.style.transform = `scaleY(${bars})`;
      this.bottom.style.transform = `scaleY(${bars})`;
    }
    const hintAlpha = Math.round(v.hintAlpha * 100) / 100;
    if (hintAlpha !== this.shownHintAlpha) {
      this.shownHintAlpha = hintAlpha;
      this.hint.style.opacity = String(hintAlpha);
    }
    const fade = Math.round(v.fade * 100) / 100;
    if (fade !== this.shownFade) {
      this.shownFade = fade;
      this.black.style.opacity = String(fade);
    }
    if (v.subtitle !== this.shownKey) {
      this.shownKey = v.subtitle;
      this.line.textContent = v.subtitle ? t(v.subtitle as TranslationKey) : '';
    }
    const alpha = Math.round(v.subtitleAlpha * 100) / 100;
    if (alpha !== this.shownAlpha) {
      this.shownAlpha = alpha;
      this.line.style.opacity = String(alpha);
    }
    if (v.hint !== this.shownHint) {
      this.shownHint = v.hint;
      this.hint.textContent = t(v.hint);
    }
  }

  /** Off the screen. */
  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    this.root.hidden = true;
    this.shownBars = -1;
    this.shownKey = '';
    this.shownAlpha = -1;
    this.shownHintAlpha = -1;
    this.shownFade = -1;
  }

  dispose(): void {
    this.root.remove();
  }
}
