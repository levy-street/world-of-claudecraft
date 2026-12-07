// The composer side of chat translation: a small control seated at the right end
// of the chat input. The player writes in their own language, picks the language
// to send in (English by default; the choice is remembered), presses the glyph,
// and the input's message is replaced by its translation for them to read, fix,
// and send with Enter as usual. Nothing is sent by the control itself. Pressing
// the glyph again, before editing, puts back what they wrote.
//
// Shown only while the composer is open, the realm offers translation, and the
// player's "Show Translate Buttons in Chat" option is on (the same gate as the
// per-line control in chat_translate_control.ts). It watches the input's own
// style for open/close/resize, so main.ts only mounts it; the decisions live in
// chat_compose_translate_core.ts.

import type { ChatTranslator, IWorld } from '../../../world_api';
import { type SupportedLanguage, supportedLanguages, t } from '../../i18n';
import { LANGUAGE_ENDONYMS } from '../../language_endonyms';
import { safeLocalStorage } from '../../safe_local_storage';
import { bindTouchTap } from '../../touch_tap';
import {
  keepsBracketedNames,
  parseComposeTarget,
  splitComposerLine,
  targetTag,
} from './chat_compose_translate_core';
import { shouldOfferTranslate, translationErrorText } from './chat_translate_control';

/** localStorage key for the chosen language (woc_chat_* rides the settings export). */
export const COMPOSE_TARGET_STORAGE_KEY = 'woc_chat_translate_target';

export interface ComposeTranslateDeps {
  input: HTMLTextAreaElement;
  translator(): ChatTranslator | null;
  /** The player's "Show Translate Buttons in Chat" option. */
  enabled(): boolean;
  /** Interface locales offered as targets, in picker order. */
  targets: readonly string[];
  /** A target's name for the picker (an endonym, never localized). */
  targetName(code: string): string;
  /** Show an already-localized error (the HUD's error toast). */
  showError(text: string): void;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export interface ComposeTranslateHandle {
  /** The control's root, for tests and the evidence rig. */
  readonly root: HTMLElement;
  /** Re-evaluate visibility and placement (also runs on every input change). */
  sync(): void;
}

// Room the control takes inside the input's right edge, plus a small gap.
const CONTROL_GAP_PX = 4;

export function mountComposeTranslate(deps: ComposeTranslateDeps): ComposeTranslateHandle {
  const { input } = deps;
  const doc = input.ownerDocument;
  const root = doc.createElement('div');
  root.className = 'chat-compose-translate';
  root.hidden = true;

  let target = parseComposeTarget(readStored(deps.storage), deps.targets);

  const lang = doc.createElement('label');
  lang.className = 'chat-compose-lang';
  const tag = doc.createElement('span');
  tag.setAttribute('aria-hidden', 'true');
  const select = doc.createElement('select');
  select.setAttribute('aria-label', t('hudChrome.chatTranslate.outTarget'));
  select.title = t('hudChrome.chatTranslate.outTarget');
  for (const code of deps.targets) {
    const option = doc.createElement('option');
    option.value = code;
    option.textContent = deps.targetName(code);
    select.append(option);
  }
  select.value = target;
  tag.textContent = targetTag(target, deps.targets);
  lang.append(tag, select);

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'chat-compose-translate-btn';
  button.textContent = t('hudChrome.chatTranslate.button');
  button.setAttribute('aria-pressed', 'false');
  root.append(lang, button);

  // The original the current translation replaced, while the input still holds
  // exactly that translation. Any edit ends it (the next press translates anew).
  let undo: { original: string; translated: string } | null = null;
  let busy = false;

  const labelButton = (): void => {
    const label = undo
      ? t('hudChrome.chatTranslate.outOriginal')
      : t('hudChrome.chatTranslate.outTitle', { language: deps.targetName(target) });
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(undo !== null));
  };
  labelButton();

  const setInput = (value: string): void => {
    input.value = value;
    // main.ts listens for 'input' to autosize and re-anchor the bar.
    input.dispatchEvent(new Event('input'));
    input.setSelectionRange(value.length, value.length);
  };

  const activate = (): void => {
    if (busy) return;
    const translator = deps.translator();
    if (!translator) return;
    if (undo && input.value === undo.translated) {
      const { original } = undo;
      undo = null;
      setInput(original);
      labelButton();
      return;
    }
    const sent = input.value;
    const parts = splitComposerLine(sent);
    if (!parts) {
      deps.showError(t('hudChrome.chatTranslate.outNothing'));
      return;
    }
    busy = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = t('hudChrome.chatTranslate.pending');
    const asked = target;
    void translator.translate(parts.body, asked).then((result) => {
      busy = false;
      button.removeAttribute('aria-busy');
      button.textContent = t('hudChrome.chatTranslate.button');
      // The player closed the composer or kept typing: their text wins.
      if (input.value !== sent || root.hidden) return;
      if (!result.ok) {
        deps.showError(translationErrorText(result));
        return;
      }
      if (!keepsBracketedNames(parts.body, result.translation)) {
        deps.showError(t('apiError.chat_translate.failed'));
        return;
      }
      const next = parts.prefix + result.translation;
      if (input.maxLength > 0 && next.length > input.maxLength) {
        deps.showError(t('hudChrome.chatTranslate.outTooLong'));
        return;
      }
      undo = { original: sent, translated: next };
      setInput(next);
      labelButton();
    });
  };

  // Keep the input focused (and a phone's keyboard up) through a press.
  button.addEventListener('pointerdown', (ev) => ev.preventDefault());
  bindTouchTap(button, () => activate());

  select.addEventListener('change', () => {
    target = parseComposeTarget(select.value, deps.targets);
    tag.textContent = targetTag(target, deps.targets);
    writeStored(deps.storage, target);
    undo = null;
    labelButton();
    input.focus();
  });

  input.addEventListener('input', () => {
    if (undo && input.value !== undo.translated) {
      undo = null;
      labelButton();
    }
  });

  const sync = (): void => {
    const open = input.style.display === 'block' && input.isConnected;
    const offered = open && shouldOfferTranslate(deps.translator(), deps.enabled());
    if (!offered) {
      if (!root.hidden) root.hidden = true;
      if (input.style.paddingRight) input.style.paddingRight = '';
      if (!open) undo = null;
      return;
    }
    // Ride along when main.ts moves the input (the touch HUD seats it in the chat panel).
    if (root.previousElementSibling !== input) input.after(root);
    root.hidden = false;
    const width = root.offsetWidth;
    const pad = `${width + CONTROL_GAP_PX * 2}px`;
    if (input.style.paddingRight !== pad) input.style.paddingRight = pad;
    const host = root.offsetParent;
    if (!host) return;
    const box = input.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    const left = `${Math.round(box.right - frame.left - width - CONTROL_GAP_PX)}px`;
    const top = `${Math.round(box.top - frame.top + (box.height - root.offsetHeight) / 2)}px`;
    if (root.style.left !== left) root.style.left = left;
    if (root.style.top !== top) root.style.top = top;
  };

  // Open, close, autosize and re-anchor all land on the input's style attribute.
  const Observer = doc.defaultView?.MutationObserver;
  if (Observer) new Observer(sync).observe(input, { attributes: true, attributeFilter: ['style'] });
  input.addEventListener('input', sync);
  input.addEventListener('focus', sync);
  doc.defaultView?.addEventListener('resize', sync);
  sync();
  return { root, sync };
}

/** The game's wiring (main.ts): the live world, the option, the HUD's error toast. */
export function mountComposeTranslateInGame(deps: {
  input: HTMLTextAreaElement;
  world: Pick<IWorld, 'chatTranslator'>;
  settings: { get(key: 'chatTranslate'): boolean };
  hud: { showLocalizedError(text: string): void };
}): ComposeTranslateHandle {
  return mountComposeTranslate({
    input: deps.input,
    translator: () => deps.world.chatTranslator,
    enabled: () => deps.settings.get('chatTranslate'),
    targets: supportedLanguages,
    targetName: (code) => LANGUAGE_ENDONYMS[code as SupportedLanguage] ?? code,
    showError: (text) => deps.hud.showLocalizedError(text),
    storage: safeLocalStorage(),
  });
}

function readStored(storage: Pick<Storage, 'getItem'> | null): string | null {
  try {
    return storage?.getItem(COMPOSE_TARGET_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function writeStored(storage: Pick<Storage, 'setItem'> | null, value: string): void {
  try {
    storage?.setItem(COMPOSE_TARGET_STORAGE_KEY, value);
  } catch {
    // A full or locked store only loses the remembered choice.
  }
}
