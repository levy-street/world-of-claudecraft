// The per-line chat translation control. Hud.chatLogFrom hands each finished
// player line here; when the realm offers translation (IWorldChat.chatTranslator)
// and the player has the option on, a small glyph is appended to the line. Pressing
// it asks the realm for the message in the interface language and draws the
// result UNDER the original, labelled, so the player always sees what was really
// typed next to what the machine made of it. Pressing it again hides or shows
// the translation without a second request.
//
// Split as the HUD contract asks: the decisions (offer the control or not, the
// label text) are pure functions a test calls directly; appendTranslateControl is
// the thin DOM painter. The message body renders through the host's own body
// painter, so item/quest links and the profanity mask behave exactly as they do
// on the original line.

import type { ChatTranslateResult, ChatTranslator } from '../../../world_api';
import { userFacingApiError } from '../../api_error_i18n';
import { t } from '../../i18n';
import { bindTouchTap } from '../../touch_tap';

export interface ChatTranslateHost {
  /** The world's translator (null offline). */
  translator(): ChatTranslator | null;
  /** The player's "Show Translate Buttons in Chat" option. */
  enabled(): boolean;
  /** The interface locale to translate into (i18n getLanguage()). */
  target(): string;
  /** Paint a message body (links, masking) into `parent`, as the original line does. */
  renderBody(parent: HTMLElement, text: string): void;
}

/** Whether a line gets the control: the option is on and the realm said yes. */
export function shouldOfferTranslate(translator: ChatTranslator | null, enabled: boolean): boolean {
  if (!enabled || !translator) return false;
  return translator.availability() === true;
}

/** BCP 47 form of an interface locale code (pt_BR -> pt-BR) for Intl. */
export function localeTag(locale: string): string {
  return locale.replace('_', '-');
}

/**
 * The label in front of a translation: "Translated from Turkish" in the reader's
 * language when the realm named the source, a bare "Translated" otherwise (or
 * when the runtime cannot name that language).
 */
export function translationLabel(source: string | null, target: string): string {
  if (source) {
    try {
      const names = new Intl.DisplayNames([localeTag(target)], { type: 'language' });
      const language = names.of(source);
      if (language && language !== source) return t('hudChrome.chatTranslate.from', { language });
    } catch {
      // An unknown code or an old runtime: fall through to the plain label.
    }
  }
  return t('hudChrome.chatTranslate.translated');
}

/** The localized text for a failed translation (by its stable server code). */
export function translationErrorText(result: Extract<ChatTranslateResult, { ok: false }>): string {
  const params =
    result.retryAfterSeconds === undefined
      ? undefined
      : { retryAfterSeconds: result.retryAfterSeconds };
  return userFacingApiError({ code: result.code, params });
}

/**
 * Append the translate control to a finished chat line, if the line qualifies.
 * `text` is the raw message body (with its [[i:...]] / [[q:...]] link tokens),
 * the same string the line's own body was painted from.
 */
export function appendTranslateControl(
  line: HTMLElement,
  text: string,
  host: ChatTranslateHost,
): void {
  const translator = host.translator();
  if (!translator || !shouldOfferTranslate(translator, host.enabled())) return;
  const doc = line.ownerDocument;
  const button = doc.createElement('span');
  button.className = 'chat-translate-btn';
  button.textContent = t('hudChrome.chatTranslate.button');
  const title = t('hudChrome.chatTranslate.buttonTitle');
  button.title = title;
  button.setAttribute('role', 'button');
  button.setAttribute('aria-label', title);
  button.setAttribute('aria-expanded', 'false');
  button.tabIndex = 0;

  let shown: HTMLElement | null = null;
  let busy = false;
  const activate = (): void => {
    if (busy) return;
    if (shown) {
      shown.hidden = !shown.hidden;
      button.setAttribute('aria-expanded', String(!shown.hidden));
      return;
    }
    busy = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = t('hudChrome.chatTranslate.pending');
    const target = host.target();
    void translator.translate(text, target).then((result) => {
      busy = false;
      button.removeAttribute('aria-busy');
      button.textContent = t('hudChrome.chatTranslate.button');
      const out = doc.createElement('div');
      out.className = 'chat-translation';
      if (result.ok) {
        const label = doc.createElement('span');
        label.className = 'chat-translation-label';
        label.textContent = translationLabel(result.source, target);
        out.append(label);
        host.renderBody(out, result.translation);
        // Keep a failed attempt retryable; only a real translation is kept.
        shown = out;
        button.setAttribute('aria-expanded', 'true');
      } else {
        out.classList.add('chat-translation-error');
        out.textContent = translationErrorText(result);
        // The error line replaces itself on the next press.
        bindTouchTap(out, () => out.remove());
      }
      line.querySelector(':scope > .chat-translation-error')?.remove();
      line.append(out);
    });
  };
  bindTouchTap(button, (ev) => {
    // The line's own handlers (the sender name's menu) must not see this tap.
    ev.stopPropagation();
    activate();
  });
  button.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    activate();
  });
  line.append(button);
}
