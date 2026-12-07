// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COMPOSE_TARGET_STORAGE_KEY,
  type ComposeTranslateDeps,
  mountComposeTranslate,
} from '../src/ui/hud/chat/chat_compose_translate';
import {
  keepsBracketedNames,
  parseComposeTarget,
  splitComposerLine,
  targetTag,
} from '../src/ui/hud/chat/chat_compose_translate_core';
import { t } from '../src/ui/i18n';
import type { ChatTranslateResult, ChatTranslator } from '../src/world_api';

const TARGETS = ['en', 'en_CA', 'es', 'es_ES', 'pt_BR', 'tr_TR', 'zh_CN', 'zh_TW'];

afterEach(() => {
  document.body.replaceChildren();
});

describe('splitComposerLine', () => {
  it('translates plain text whole', () => {
    expect(splitComposerLine('  alguém para a Drowned?  ')).toEqual({
      prefix: '',
      body: 'alguém para a Drowned?',
    });
  });

  it('keeps a channel command and a whisper recipient as typed', () => {
    expect(splitComposerLine('/p falta um tanque')).toEqual({
      prefix: '/p ',
      body: 'falta um tanque',
    });
    expect(splitComposerLine('/guild boa noite a todos')).toEqual({
      prefix: '/guild ',
      body: 'boa noite a todos',
    });
    expect(splitComposerLine('/w Thrainn obrigado pela ajuda')).toEqual({
      prefix: '/w Thrainn ',
      body: 'obrigado pela ajuda',
    });
    expect(splitComposerLine('/r já vou')).toEqual({ prefix: '/r ', body: 'já vou' });
    expect(splitComposerLine('/me acena')).toEqual({ prefix: '/me ', body: 'acena' });
  });

  it('offers nothing for empty lines, commands without a message, and "!" commands', () => {
    for (const raw of [
      '',
      '   ',
      '/who',
      '/join world',
      '/w Thrainn',
      '/p ',
      '/roll 100',
      '!lfg tank',
    ]) {
      expect(splitComposerLine(raw)).toBeNull();
    }
  });
});

describe('keepsBracketedNames', () => {
  it('needs every bracketed link name to survive unchanged', () => {
    expect(
      keepsBracketedNames('vendo [Cord of Storms] barato', 'selling [Cord of Storms] cheap'),
    ).toBe(true);
    expect(keepsBracketedNames('vendo [Cord of Storms]', 'selling [Cordão das Tempestades]')).toBe(
      false,
    );
    expect(keepsBracketedNames('sem links', 'no links')).toBe(true);
  });
});

describe('targetTag and parseComposeTarget', () => {
  it('shows the language code, with the region only when two locales share it', () => {
    expect(targetTag('en', TARGETS)).toBe('EN');
    expect(targetTag('en_CA', TARGETS)).toBe('EN-CA');
    expect(targetTag('pt_BR', TARGETS)).toBe('PT');
    expect(targetTag('zh_TW', TARGETS)).toBe('ZH-TW');
  });

  it('falls back to English for a missing or unknown stored value', () => {
    expect(parseComposeTarget(null, TARGETS)).toBe('en');
    expect(parseComposeTarget('xx', TARGETS)).toBe('en');
    expect(parseComposeTarget('tr_TR', TARGETS)).toBe('tr_TR');
  });
});

type Translate = ReturnType<
  typeof vi.fn<(text: string, target: string) => Promise<ChatTranslateResult>>
>;

function setup(
  opts: {
    available?: boolean | null;
    enabled?: boolean;
    result?: ChatTranslateResult | ((text: string) => ChatTranslateResult);
    stored?: string;
  } = {},
) {
  const input = document.createElement('textarea');
  input.id = 'chat-input';
  input.maxLength = 255;
  document.body.append(input);
  const result = opts.result ?? { ok: true, translation: 'need a tank', source: 'pt' };
  const translate: Translate = vi.fn(async (text: string) =>
    typeof result === 'function' ? result(text) : result,
  );
  const translator: ChatTranslator = {
    availability: () => (opts.available === undefined ? true : opts.available),
    translate,
  };
  const store = new Map<string, string>(
    opts.stored ? [[COMPOSE_TARGET_STORAGE_KEY, opts.stored]] : [],
  );
  const errors: string[] = [];
  const deps: ComposeTranslateDeps = {
    input,
    translator: () => translator,
    enabled: () => opts.enabled ?? true,
    targets: TARGETS,
    targetName: (code) => `name:${code}`,
    showError: (text) => errors.push(text),
    storage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => {
        store.set(k, v);
      },
    },
  };
  const handle = mountComposeTranslate(deps);
  const open = (value = '') => {
    input.value = value;
    input.style.display = 'block';
    handle.sync();
  };
  const button = handle.root.querySelector('button') as HTMLButtonElement;
  const select = handle.root.querySelector('select') as HTMLSelectElement;
  return { input, handle, translate, errors, store, open, button, select };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('mountComposeTranslate: when it shows', () => {
  it('shows only while the composer is open, the realm offers it, and the option is on', () => {
    const on = setup();
    expect(on.handle.root.hidden).toBe(true);
    on.open('oi');
    expect(on.handle.root.hidden).toBe(false);
    expect(on.input.nextElementSibling).toBe(on.handle.root);
    on.input.style.display = 'none';
    on.handle.sync();
    expect(on.handle.root.hidden).toBe(true);

    for (const opts of [{ available: false }, { available: null }, { enabled: false }]) {
      const off = setup(opts);
      off.open('oi');
      expect(off.handle.root.hidden).toBe(true);
      expect(off.input.style.paddingRight).toBe('');
    }
  });

  it('is an accessible control with a language picker', () => {
    const { button, select, open } = setup();
    open('oi');
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe(
      t('hudChrome.chatTranslate.outTitle', { language: 'name:en' }),
    );
    expect(select.getAttribute('aria-label')).toBe(t('hudChrome.chatTranslate.outTarget'));
    expect([...select.options].map((o) => o.value)).toEqual(TARGETS);
  });
});

describe('mountComposeTranslate: translating what you wrote', () => {
  it('replaces the message, keeps the channel prefix, and puts the original back on a second press', async () => {
    const s = setup();
    const inputs: string[] = [];
    s.input.addEventListener('input', () => inputs.push(s.input.value));
    s.open('/p falta um tanque');
    s.button.click();
    await flush();
    expect(s.translate).toHaveBeenCalledWith('falta um tanque', 'en');
    expect(s.input.value).toBe('/p need a tank');
    expect(s.button.getAttribute('aria-pressed')).toBe('true');
    expect(s.button.getAttribute('aria-label')).toBe(t('hudChrome.chatTranslate.outOriginal'));
    s.button.click();
    expect(s.input.value).toBe('/p falta um tanque');
    expect(s.button.getAttribute('aria-pressed')).toBe('false');
    expect(s.translate).toHaveBeenCalledTimes(1);
    // main.ts autosizes the bar off 'input'; both swaps announce themselves.
    expect(inputs).toEqual(['/p need a tank', '/p falta um tanque']);
  });

  it('an edit after translating ends the undo; the next press translates the edited text', async () => {
    const s = setup({ result: (text) => ({ ok: true, translation: `EN(${text})`, source: 'pt' }) });
    s.open('oi');
    s.button.click();
    await flush();
    s.input.value = 'EN(oi) e mais';
    s.input.dispatchEvent(new Event('input'));
    expect(s.button.getAttribute('aria-pressed')).toBe('false');
    s.button.click();
    await flush();
    expect(s.translate).toHaveBeenLastCalledWith('EN(oi) e mais', 'en');
  });

  it('says so, without a request, when there is no message', () => {
    const s = setup();
    s.open('/who');
    s.button.click();
    expect(s.translate).not.toHaveBeenCalled();
    expect(s.errors).toEqual([t('hudChrome.chatTranslate.outNothing')]);
  });

  it('shows the localized error and leaves the text alone when the realm refuses', async () => {
    const s = setup({ result: { ok: false, code: 'chat_translate.quota' } });
    s.open('oi');
    s.button.click();
    await flush();
    expect(s.input.value).toBe('oi');
    expect(s.errors).toEqual([t('apiError.chat_translate.quota')]);
  });

  it('drops a result when the player kept typing or closed the composer', async () => {
    const s = setup();
    s.open('oi');
    s.button.click();
    s.input.value = 'oi tudo bem';
    await flush();
    expect(s.input.value).toBe('oi tudo bem');
    s.open('outra');
    s.button.click();
    s.input.style.display = 'none';
    s.handle.sync();
    await flush();
    expect(s.input.value).toBe('outra');
  });

  it('refuses a translation that changed an item link name', async () => {
    const s = setup({ result: { ok: true, translation: 'selling [Cordão]', source: 'pt' } });
    s.open('vendo [Cord of Storms]');
    s.button.click();
    await flush();
    expect(s.input.value).toBe('vendo [Cord of Storms]');
    expect(s.errors).toEqual([t('apiError.chat_translate.failed')]);
  });

  it('refuses a translation too long for one chat message', async () => {
    const s = setup({ result: { ok: true, translation: 'x'.repeat(260), source: 'pt' } });
    s.open('oi');
    s.button.click();
    await flush();
    expect(s.input.value).toBe('oi');
    expect(s.errors).toEqual([t('hudChrome.chatTranslate.outTooLong')]);
  });

  it('ignores presses while a request is in flight', async () => {
    const s = setup();
    s.open('oi');
    s.button.click();
    s.button.click();
    await flush();
    expect(s.translate).toHaveBeenCalledTimes(1);
  });
});

describe('mountComposeTranslate: the language picker', () => {
  it('remembers the chosen language and translates into it', async () => {
    const s = setup();
    s.open('oi');
    s.select.value = 'tr_TR';
    s.select.dispatchEvent(new Event('change'));
    expect(s.store.get(COMPOSE_TARGET_STORAGE_KEY)).toBe('tr_TR');
    expect(s.handle.root.querySelector('.chat-compose-lang span')?.textContent).toBe('TR');
    s.button.click();
    await flush();
    expect(s.translate).toHaveBeenCalledWith('oi', 'tr_TR');
  });

  it('starts from the stored language', () => {
    const s = setup({ stored: 'zh_TW' });
    expect(s.select.value).toBe('zh_TW');
    expect(s.handle.root.querySelector('.chat-compose-lang span')?.textContent).toBe('ZH-TW');
  });
});
