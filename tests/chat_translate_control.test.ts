// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appendTranslateControl,
  type ChatTranslateHost,
  shouldOfferTranslate,
  translationErrorText,
  translationLabel,
} from '../src/ui/hud/chat/chat_translate_control';
import { setLanguage, t } from '../src/ui/i18n';
import type { ChatTranslateResult, ChatTranslator } from '../src/world_api';

afterEach(() => setLanguage('en'));

function translator(
  available: boolean | null,
  result: ChatTranslateResult = { ok: true, translation: 'hello', source: 'pt' },
): ChatTranslator & { translate: ReturnType<typeof vi.fn> } {
  return { availability: () => available, translate: vi.fn(async () => result) };
}

function host(tr: ChatTranslator | null, enabled = true): ChatTranslateHost {
  return {
    translator: () => tr,
    enabled: () => enabled,
    target: () => 'en',
    renderBody: (parent, text) => parent.append(document.createTextNode(text)),
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function line(): HTMLDivElement {
  const div = document.createElement('div');
  div.textContent = '[General] Brannoch: oi';
  document.body.append(div);
  return div;
}

describe('shouldOfferTranslate', () => {
  it('needs the option on AND the realm to have said yes', () => {
    expect(shouldOfferTranslate(translator(true), true)).toBe(true);
    expect(shouldOfferTranslate(translator(true), false)).toBe(false);
    expect(shouldOfferTranslate(translator(false), true)).toBe(false);
    expect(shouldOfferTranslate(translator(null), true)).toBe(false);
    expect(shouldOfferTranslate(null, true)).toBe(false);
  });
});

describe('translationLabel', () => {
  it('names the source language in the reader locale', () => {
    expect(translationLabel('pt', 'en')).toBe(
      t('hudChrome.chatTranslate.from', { language: 'Portuguese' }),
    );
  });

  it('falls back to the plain label with no or an unknown source', () => {
    expect(translationLabel(null, 'en')).toBe(t('hudChrome.chatTranslate.translated'));
    expect(translationLabel('zz', 'en')).toBe(t('hudChrome.chatTranslate.translated'));
  });
});

describe('translationErrorText', () => {
  it('localizes the stable server codes', () => {
    expect(translationErrorText({ ok: false, code: 'chat_translate.quota' })).toBe(
      t('apiError.chat_translate.quota'),
    );
    expect(translationErrorText({ ok: false, code: 'chat_translate.failed' })).toBe(
      t('apiError.chat_translate.failed'),
    );
  });
});

describe('appendTranslateControl', () => {
  it('draws nothing when the realm has no translation or the option is off', () => {
    for (const h of [host(null), host(translator(false)), host(translator(true), false)]) {
      const div = line();
      appendTranslateControl(div, 'oi', h);
      expect(div.querySelector('.chat-translate-btn')).toBeNull();
    }
  });

  it('draws an accessible glyph button', () => {
    const div = line();
    appendTranslateControl(div, 'oi', host(translator(true)));
    const btn = div.querySelector<HTMLElement>('.chat-translate-btn');
    expect(btn?.getAttribute('role')).toBe('button');
    expect(btn?.getAttribute('aria-label')).toBe(t('hudChrome.chatTranslate.buttonTitle'));
    expect(btn?.tabIndex).toBe(0);
    expect(btn?.getAttribute('aria-expanded')).toBe('false');
  });

  it('translates on press, draws the result under the original, and toggles it without a second request', async () => {
    const tr = translator(true);
    const div = line();
    appendTranslateControl(div, 'oi', host(tr));
    const btn = div.querySelector<HTMLElement>('.chat-translate-btn');
    btn?.click();
    await flush();
    const out = div.querySelector<HTMLElement>('.chat-translation');
    expect(out?.textContent).toBe(
      `${t('hudChrome.chatTranslate.from', { language: 'Portuguese' })}hello`,
    );
    // The original line text is untouched.
    expect(div.firstChild?.textContent).toBe('[General] Brannoch: oi');
    expect(btn?.getAttribute('aria-expanded')).toBe('true');
    btn?.click();
    expect(out?.hidden).toBe(true);
    btn?.click();
    expect(out?.hidden).toBe(false);
    expect(tr.translate).toHaveBeenCalledTimes(1);
    expect(tr.translate).toHaveBeenCalledWith('oi', 'en');
  });

  it('answers with Enter from the keyboard', async () => {
    const tr = translator(true);
    const div = line();
    appendTranslateControl(div, 'oi', host(tr));
    const btn = div.querySelector<HTMLElement>('.chat-translate-btn');
    btn?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();
    expect(tr.translate).toHaveBeenCalledTimes(1);
  });

  it('shows a localized error and lets the player try again', async () => {
    const tr = translator(true, { ok: false, code: 'chat_translate.quota' });
    const div = line();
    appendTranslateControl(div, 'oi', host(tr));
    const btn = div.querySelector<HTMLElement>('.chat-translate-btn');
    btn?.click();
    await flush();
    expect(div.querySelector('.chat-translation-error')?.textContent).toBe(
      t('apiError.chat_translate.quota'),
    );
    btn?.click();
    await flush();
    expect(tr.translate).toHaveBeenCalledTimes(2);
    // The second error replaced the first rather than stacking.
    expect(div.querySelectorAll('.chat-translation-error')).toHaveLength(1);
  });

  it('ignores presses while a request is in flight', async () => {
    const tr = translator(true);
    const div = line();
    appendTranslateControl(div, 'oi', host(tr));
    const btn = div.querySelector<HTMLElement>('.chat-translate-btn');
    btn?.click();
    btn?.click();
    btn?.click();
    await flush();
    expect(tr.translate).toHaveBeenCalledTimes(1);
    expect(div.querySelectorAll('.chat-translation')).toHaveLength(1);
  });
});
