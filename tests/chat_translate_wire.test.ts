import { describe, expect, it, vi } from 'vitest';
import {
  CHAT_TRANSLATE_NETWORK_CODE,
  createChatTranslatorWire,
} from '../src/net/chat_translate_wire';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('chat translate wire: availability', () => {
  it('is null until the one probe lands, then the realm answer; probes once', async () => {
    const fetchImpl = vi.fn(async () => json(200, { enabled: true }));
    const wire = createChatTranslatorWire(
      () => '',
      () => 't',
      fetchImpl as unknown as typeof fetch,
    );
    expect(wire.availability()).toBeNull();
    expect(wire.availability()).toBeNull();
    await flush();
    expect(wire.availability()).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reads a disabled realm, an error status, and a network failure as off', async () => {
    for (const impl of [
      async () => json(200, { enabled: false }),
      async () => json(500, {}),
      async () => {
        throw new TypeError('offline');
      },
    ]) {
      const wire = createChatTranslatorWire(
        () => '',
        () => 't',
        vi.fn(impl) as unknown as typeof fetch,
      );
      wire.availability();
      await flush();
      expect(wire.availability()).toBe(false);
    }
  });
});

describe('chat translate wire: translate', () => {
  it('posts the line with the bearer and returns the translation', async () => {
    const fetchImpl = vi.fn(async (_url: unknown, _init?: RequestInit) =>
      json(200, { translation: 'hello', source: 'pt', cached: false }),
    );
    const wire = createChatTranslatorWire(
      () => 'https://realm.test',
      () => 'tok',
      fetchImpl as unknown as typeof fetch,
    );
    expect(await wire.translate('oi', 'en')).toEqual({
      ok: true,
      translation: 'hello',
      source: 'pt',
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toContain('/api/chat/translate');
    expect((init?.headers as Record<string, string> | undefined)?.Authorization).toBe('Bearer tok');
    expect(JSON.parse(String(init?.body))).toEqual({ text: 'oi', target: 'en' });
  });

  it('remembers a translation for the session (no second request)', async () => {
    const fetchImpl = vi.fn(async () => json(200, { translation: 'hello', source: null }));
    const wire = createChatTranslatorWire(
      () => '',
      () => 't',
      fetchImpl as unknown as typeof fetch,
    );
    await wire.translate('oi', 'en');
    expect(await wire.translate('oi', 'en')).toEqual({
      ok: true,
      translation: 'hello',
      source: null,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('surfaces the server code (and retry seconds), never prose', async () => {
    const quota = createChatTranslatorWire(
      () => '',
      () => 't',
      vi.fn(async () =>
        json(429, { code: 'chat_translate.quota', detail: 'english' }),
      ) as unknown as typeof fetch,
    );
    expect(await quota.translate('oi', 'en')).toEqual({ ok: false, code: 'chat_translate.quota' });
    const limited = createChatTranslatorWire(
      () => '',
      () => 't',
      vi.fn(async () =>
        json(429, { code: 'rate_limit.exceeded', retryAfterSeconds: 12 }),
      ) as unknown as typeof fetch,
    );
    expect(await limited.translate('oi', 'en')).toEqual({
      ok: false,
      code: 'rate_limit.exceeded',
      retryAfterSeconds: 12,
    });
  });

  it('maps a transport failure to the generic failed code and does not remember it', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('offline');
    });
    const wire = createChatTranslatorWire(
      () => '',
      () => 't',
      fetchImpl as unknown as typeof fetch,
    );
    expect(await wire.translate('oi', 'en')).toEqual({
      ok: false,
      code: CHAT_TRANSLATE_NETWORK_CODE,
    });
    await wire.translate('oi', 'en');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
