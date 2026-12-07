// The online half of IWorldChat.chatTranslator: the REST client for the realm's
// opt-in chat translation (server/chat_translate.ts). Kept out of ClientWorld
// (src/net/online.ts holds one field that builds this) so the logic tests alone.
//
// availability() answers from one cached GET per session: null until it lands,
// then the realm's { enabled }. A failed probe reads as "off" (no control is
// drawn) rather than retrying in a loop; the next session asks again.
// translate() posts one line; every failure resolves to a stable error code the
// HUD localizes through apiError.* (never English from the wire).

import { apiUrl } from '../client_origin';
import type { ChatTranslateResult, ChatTranslator } from '../world_api';

/** The code a transport failure (offline, aborted, non-JSON) reports. */
export const CHAT_TRANSLATE_NETWORK_CODE = 'chat_translate.failed';
const TRANSLATE_TIMEOUT_MS = 15_000;

export function createChatTranslatorWire(
  base: () => string,
  token: () => string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): ChatTranslator {
  let available: boolean | null = null;
  let probing = false;
  // One result per (target, text) for the session: re-opening a translation the
  // player already asked for costs no request and no quota.
  const memo = new Map<string, ChatTranslateResult>();

  async function probe(): Promise<void> {
    try {
      const res = await fetchImpl(apiUrl('/api/chat/translate', base()));
      const body = res.ok ? await res.json() : null;
      available = body?.enabled === true;
    } catch {
      available = false;
    }
  }

  return {
    availability(): boolean | null {
      if (available === null && !probing) {
        probing = true;
        void probe();
      }
      return available;
    },
    async translate(text: string, target: string): Promise<ChatTranslateResult> {
      const key = `${target}\u0000${text}`;
      const known = memo.get(key);
      if (known) return known;
      try {
        const res = await fetchImpl(apiUrl('/api/chat/translate', base()), {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${token()}` },
          body: JSON.stringify({ text, target }),
          signal: AbortSignal.timeout(TRANSLATE_TIMEOUT_MS),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || typeof body?.translation !== 'string') {
          const code = typeof body?.code === 'string' ? body.code : CHAT_TRANSLATE_NETWORK_CODE;
          const retry = body?.retryAfterSeconds;
          return typeof retry === 'number'
            ? { ok: false, code, retryAfterSeconds: retry }
            : { ok: false, code };
        }
        const result: ChatTranslateResult = {
          ok: true,
          translation: body.translation,
          source: typeof body.source === 'string' ? body.source : null,
        };
        memo.set(key, result);
        if (memo.size > 500) {
          const oldest = memo.keys().next().value;
          if (oldest !== undefined) memo.delete(oldest);
        }
        return result;
      } catch {
        return { ok: false, code: CHAT_TRANSLATE_NETWORK_CODE };
      }
    },
  };
}
