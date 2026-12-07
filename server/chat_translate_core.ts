// Chat translation: the host-agnostic core behind POST /api/chat/translate.
//
// A player who reads a chat line in a language they do not speak can ask for it
// in their interface language. The translation runs on the HOST (secrets and the
// network call stay here, the same split as server/rift_upgrader.ts), so every
// client gets it the same way: browser, desktop, Android, and iOS alike, with
// nothing to install.
//
// The feature is OFF unless the operator sets CHAT_TRANSLATE_PROVIDER plus that
// provider's key and CHAT_TRANSLATE_MODEL (see chatTranslateConfigFromEnv); an
// unconfigured realm answers `enabled: false` and the client never shows the
// control. Cost is bounded three ways: a per-account per-minute window, a
// per-account daily quota, and a realm-wide daily ceiling, all checked BEFORE any
// provider call, plus a result cache so a busy line is translated once per target
// language however many readers ask.
//
// Everything here is pure or takes its IO (fetch, clock, the hard-word lookup)
// through the deps bag, so tests drive it with no network and no Postgres.

import { readBodyCapped } from './bounded_body';

export type ChatTranslateProvider = 'anthropic' | 'openai';

export interface ChatTranslateConfig {
  provider: ChatTranslateProvider;
  url: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  perMinute: number;
  perDay: number;
  realmPerDay: number;
}

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_PER_MINUTE = 10;
const DEFAULT_PER_DAY = 200;
const DEFAULT_REALM_PER_DAY = 20_000;
const MAX_RESPONSE_BYTES = 32 * 1024;
const MAX_OUTPUT_TOKENS = 600;
/** Distinct (target, text) results kept in memory. A cached hit costs nothing. */
export const CHAT_TRANSLATE_CACHE_MAX = 2_000;
/** A translation may run longer than its source, but never unboundedly so. */
export const MAX_TRANSLATION_LEN = 600;

function clampInt(raw: string | undefined, def: number, min: number, max: number): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || raw === undefined || raw.trim() === '') return def;
  return Math.max(min, Math.min(max, n));
}

/**
 * The operator's opt-in. Null (feature off) unless a provider, its key, and a
 * model are ALL set: a missing piece must never fall back to a default model or
 * a default key, so a realm only pays for translation it deliberately enabled.
 */
export function chatTranslateConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ChatTranslateConfig | null {
  const provider = env.CHAT_TRANSLATE_PROVIDER?.trim().toLowerCase();
  const model = env.CHAT_TRANSLATE_MODEL?.trim();
  if (!model) return null;
  const limits = {
    timeoutMs: clampInt(env.CHAT_TRANSLATE_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 2_000, 30_000),
    perMinute: clampInt(env.CHAT_TRANSLATE_PER_MINUTE, DEFAULT_PER_MINUTE, 1, 120),
    perDay: clampInt(env.CHAT_TRANSLATE_PER_DAY, DEFAULT_PER_DAY, 1, 10_000),
    realmPerDay: clampInt(env.CHAT_TRANSLATE_REALM_PER_DAY, DEFAULT_REALM_PER_DAY, 1, 1_000_000),
  };
  if (provider === 'anthropic') {
    const apiKey = env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) return null;
    const url = env.CHAT_TRANSLATE_URL?.trim() || 'https://api.anthropic.com/v1/messages';
    return { provider, url, apiKey, model, ...limits };
  }
  if (provider === 'openai') {
    const apiKey = env.OPENAI_API_KEY?.trim();
    if (!apiKey) return null;
    const url = env.CHAT_TRANSLATE_URL?.trim() || 'https://api.openai.com/v1/responses';
    return { provider, url, apiKey, model, ...limits };
  }
  return null;
}

/**
 * The client interface locales (src/ui i18n SUPPORTED_LANGUAGES) mapped to the
 * language name the prompt asks for. A target outside this table is rejected
 * before any provider call, so the request body can never smuggle free text into
 * the prompt through the language field.
 */
export const TRANSLATE_TARGETS: Readonly<Record<string, string>> = Object.freeze({
  en: 'English',
  en_CA: 'English',
  es: 'Latin American Spanish',
  es_ES: 'European Spanish (Spain)',
  fr_FR: 'French',
  fr_CA: 'Canadian French',
  it_IT: 'Italian',
  de_DE: 'German',
  zh_CN: 'Simplified Chinese',
  zh_TW: 'Traditional Chinese',
  ko_KR: 'Korean',
  ja_JP: 'Japanese',
  pt_BR: 'Brazilian Portuguese',
  ru_RU: 'Russian',
  cs_CZ: 'Czech',
  nl_NL: 'Dutch',
  pl_PL: 'Polish',
  id_ID: 'Indonesian',
  tr_TR: 'Turkish',
  sv_SE: 'Swedish',
  vi_VN: 'Vietnamese',
  da_DK: 'Danish',
});

export function isTranslateTarget(target: string): boolean {
  return Object.hasOwn(TRANSLATE_TARGETS, target);
}

// Chat link tokens ([[i:item_id]] / [[q:quest_id]], src/sim chat segments). They
// render as item and quest links on the client, so a translation must carry each
// one through byte-identical; a reply that drops or alters one is refused.
const LINK_TOKEN_RE = /\[\[[iq]:[A-Za-z0-9_:-]+\]\]/g;

function linkTokens(text: string): string[] {
  return (text.match(LINK_TOKEN_RE) ?? []).slice().sort();
}

export function sameLinkTokens(source: string, translation: string): boolean {
  const a = linkTokens(source);
  const b = linkTokens(translation);
  return a.length === b.length && a.every((tok, i) => tok === b[i]);
}

/**
 * The system prompt. The rules come from testing real chat lines from this game:
 * without them a model translates MMO shorthand literally ("lf tank for drowned
 * hc" became a fish tank), renames proper nouns, and invents a meaning for
 * unknown slang instead of leaving it alone.
 */
export function systemPrompt(targetName: string): string {
  return [
    `You translate player chat from an online fantasy MMO into ${targetName}.`,
    'Rules:',
    '- Translate the meaning, keeping the tone (casual stays casual, short stays short).',
    '- Read MMO shorthand as gamers mean it: lf/lfg/lfm = looking for (group/more), wts/wtb = want to sell/buy, hc = heroic, tank/healer/dps = party roles, aggro, pull, wipe, buff, nerf, loot, ilvl = item level, inv = invite, gg, ty, np, brb, afk.',
    '- Keep names of players, places, bosses, dungeons, spells, and items exactly as written: never translate them or add a gloss in brackets.',
    '- Difficulty and role words are not names: translate heroic/heroica/heroik, normal, healer/curandeiro and the like.',
    '- Copy every token of the form [[i:...]] or [[q:...]] exactly, unchanged, in a natural position.',
    '- Text in single square brackets, like [Cord of the Tempest], is an item or quest name: copy it exactly, brackets included.',
    '- If a word is unknown slang or a name, keep it as written; never invent a meaning.',
    `- If the message is already in ${targetName}, return it unchanged.`,
    'Reply with JSON only: {"source": "<ISO 639-1 code of the original language, or \\"und\\">", "translation": "<the translated message>"}',
    `The "translation" value must be written in ${targetName}.`,
  ].join('\n');
}

export interface TranslationOutcome {
  translation: string;
  /** ISO 639-1 code of the source language, or null when the model could not tell. */
  source: string | null;
}

// Targets written in their own script. A reply for one of these that carries no
// character of that script is in the wrong language (a small model will now and
// then answer in English whatever it was asked), so it is refused rather than
// shown under a "Translated" label. Latin-script targets cannot be told apart
// this cheaply and are trusted to the prompt.
const TARGET_SCRIPT: Readonly<Record<string, RegExp>> = Object.freeze({
  zh_CN: /\p{Script=Han}/u,
  zh_TW: /\p{Script=Han}/u,
  ja_JP: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
  ko_KR: /\p{Script=Hangul}/u,
  ru_RU: /\p{Script=Cyrillic}/u,
});

/**
 * Whether a translation is plausibly in the target's script. A reply equal to the
 * source passes (the rule for a message already in the target, or one made only
 * of names and shorthand like "gg").
 */
export function inTargetScript(target: string, source: string, translation: string): boolean {
  const script = Object.hasOwn(TARGET_SCRIPT, target) ? TARGET_SCRIPT[target] : null;
  if (!script || translation === source) return true;
  return script.test(translation.replace(LINK_TOKEN_RE, ''));
}

/** Strip anything that could break a single chat line: control characters, newlines. */
function cleanLine(text: string): string {
  return text
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse the model's JSON reply and enforce the output contract: one clean line,
 * bounded length, every link token preserved. Null on any breach (the caller
 * answers a coded failure; nothing unvalidated reaches a player).
 */
export function parseTranslationReply(raw: string, sourceText: string): TranslationOutcome | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const { translation, source } = parsed as { translation?: unknown; source?: unknown };
  if (typeof translation !== 'string') return null;
  const line = cleanLine(translation);
  if (!line || line.length > MAX_TRANSLATION_LEN) return null;
  if (!sameLinkTokens(sourceText, line)) return null;
  const code =
    typeof source === 'string' && /^[a-z]{2,3}$/.test(source.trim().toLowerCase())
      ? source.trim().toLowerCase()
      : null;
  return { translation: line, source: code === 'und' ? null : code };
}

/** Build the provider request (url + init) for one translation. Pure. */
export function providerRequest(
  config: ChatTranslateConfig,
  text: string,
  targetName: string,
): { url: string; init: RequestInit } {
  const system = systemPrompt(targetName);
  if (config.provider === 'anthropic') {
    return {
      url: config.url,
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: MAX_OUTPUT_TOKENS,
          temperature: 0,
          system,
          messages: [{ role: 'user', content: text }],
        }),
      },
    };
  }
  return {
    url: config.url,
    init: {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        max_output_tokens: MAX_OUTPUT_TOKENS,
        input: [
          { role: 'system', content: system },
          { role: 'user', content: text },
        ],
      }),
    },
  };
}

/** Pull the reply text out of either provider's response body. */
export function providerReplyText(
  provider: ChatTranslateProvider,
  body: Record<string, unknown>,
): string | null {
  if (provider === 'anthropic') {
    const content = body.content;
    if (!Array.isArray(content)) return null;
    const parts: string[] = [];
    for (const part of content) {
      if (part && typeof part === 'object' && (part as { type?: unknown }).type === 'text') {
        const text = (part as { text?: unknown }).text;
        if (typeof text === 'string') parts.push(text);
      }
    }
    return parts.length ? parts.join('') : null;
  }
  if (typeof body.output_text === 'string') return body.output_text;
  if (!Array.isArray(body.output)) return null;
  for (const item of body.output) {
    const content =
      item && typeof item === 'object' ? (item as { content?: unknown }).content : null;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (
        part &&
        typeof part === 'object' &&
        (part as { type?: unknown }).type === 'output_text' &&
        typeof (part as { text?: unknown }).text === 'string'
      ) {
        return (part as { text: string }).text;
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Quota: per-account minute window + per-account day + realm day. The day is the
// UTC calendar day, so every counter resets together at 00:00 UTC.
// ---------------------------------------------------------------------------

export type QuotaVerdict = 'ok' | 'minute' | 'day' | 'realm';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** Bounds the per-account maps against a flood of distinct accounts. */
const MAX_TRACKED_ACCOUNTS = 20_000;

export class TranslateQuota {
  private day = -1;
  private realmUsed = 0;
  private readonly dayUsed = new Map<number, number>();
  private readonly minute = new Map<number, number[]>();

  constructor(
    private readonly limits: Pick<ChatTranslateConfig, 'perMinute' | 'perDay' | 'realmPerDay'>,
  ) {}

  private roll(now: number): void {
    const day = Math.floor(now / DAY_MS);
    if (day === this.day) return;
    this.day = day;
    this.realmUsed = 0;
    this.dayUsed.clear();
  }

  /** Check and, when allowed, consume one translation for `accountId`. */
  take(accountId: number, now: number): QuotaVerdict {
    this.roll(now);
    const recent = (this.minute.get(accountId) ?? []).filter((t) => t > now - MINUTE_MS);
    if (recent.length >= this.limits.perMinute) {
      this.minute.set(accountId, recent);
      return 'minute';
    }
    const used = this.dayUsed.get(accountId) ?? 0;
    if (used >= this.limits.perDay) return 'day';
    if (this.realmUsed >= this.limits.realmPerDay) return 'realm';
    recent.push(now);
    this.minute.set(accountId, recent);
    this.dayUsed.set(accountId, used + 1);
    this.realmUsed += 1;
    if (this.minute.size > MAX_TRACKED_ACCOUNTS) {
      const oldest = this.minute.keys().next().value;
      if (oldest !== undefined && oldest !== accountId) this.minute.delete(oldest);
    }
    return 'ok';
  }

  /** Seconds until the per-minute window frees a slot for `accountId`. */
  retryAfterSeconds(accountId: number, now: number): number {
    const oldest = this.minute.get(accountId)?.[0];
    if (oldest === undefined) return 1;
    return Math.max(1, Math.ceil((oldest + MINUTE_MS - now) / 1000));
  }
}

// ---------------------------------------------------------------------------
// The service: cache, quota, provider call, output checks.
// ---------------------------------------------------------------------------

export type TranslateResult =
  | { ok: true; translation: string; source: string | null; cached: boolean }
  | {
      ok: false;
      reason: 'disabled' | 'invalid' | 'minute' | 'day' | 'realm' | 'failed';
      retryAfterSeconds?: number;
    };

export interface ChatTranslateDeps {
  config: ChatTranslateConfig | null;
  fetch?: typeof fetch;
  now?: () => number;
  /** The realm's hard-word (slur) check; a translation that trips it is refused. */
  findHardHit?: (text: string) => string | null;
  /** Ops visibility for a failed provider call: a short reason, never chat text or keys. */
  onFailure?: (reason: string) => void;
  maxInputLen: number;
}

export class ChatTranslateService {
  private readonly cache = new Map<string, TranslationOutcome>();
  private readonly quota: TranslateQuota | null;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;

  constructor(private readonly deps: ChatTranslateDeps) {
    this.quota = deps.config ? new TranslateQuota(deps.config) : null;
    this.fetchImpl = deps.fetch ?? fetch;
    this.now = deps.now ?? Date.now;
  }

  get enabled(): boolean {
    return this.deps.config !== null;
  }

  async translate(accountId: number, rawText: string, target: string): Promise<TranslateResult> {
    const config = this.deps.config;
    if (!config || !this.quota) return { ok: false, reason: 'disabled' };
    const text = cleanLine(rawText);
    if (!text || text.length > this.deps.maxInputLen || !isTranslateTarget(target)) {
      return { ok: false, reason: 'invalid' };
    }
    const key = `${target}\u0000${text}`;
    const hit = this.cache.get(key);
    if (hit) {
      // Refresh recency: Map iteration order is insertion order, so re-inserting
      // keeps the eviction below least-recently-used.
      this.cache.delete(key);
      this.cache.set(key, hit);
      return { ok: true, ...hit, cached: true };
    }
    const now = this.now();
    const verdict = this.quota.take(accountId, now);
    if (verdict !== 'ok') {
      return verdict === 'minute'
        ? {
            ok: false,
            reason: 'minute',
            retryAfterSeconds: this.quota.retryAfterSeconds(accountId, now),
          }
        : { ok: false, reason: verdict };
    }
    const outcome = await this.callProvider(config, text, TRANSLATE_TARGETS[target]);
    if (!outcome) return { ok: false, reason: 'failed' };
    if (!inTargetScript(target, text, outcome.translation)) {
      this.fail('reply not in the target script');
      return { ok: false, reason: 'failed' };
    }
    if (this.deps.findHardHit?.(outcome.translation)) return { ok: false, reason: 'failed' };
    this.cache.set(key, outcome);
    if (this.cache.size > CHAT_TRANSLATE_CACHE_MAX) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return { ok: true, ...outcome, cached: false };
  }

  private fail(reason: string): null {
    this.deps.onFailure?.(reason);
    return null;
  }

  private async callProvider(
    config: ChatTranslateConfig,
    text: string,
    targetName: string,
  ): Promise<TranslationOutcome | null> {
    const { url, init } = providerRequest(config, text, targetName);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const response = await this.fetchImpl(url, { ...init, signal: controller.signal });
      const body = await readBodyCapped(response, MAX_RESPONSE_BYTES);
      if (!response.ok) return this.fail(`provider http ${response.status}`);
      const parsed = JSON.parse(body) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return this.fail('provider body not an object');
      }
      const reply = providerReplyText(config.provider, parsed as Record<string, unknown>);
      const outcome = reply === null ? null : parseTranslationReply(reply, text);
      return outcome ?? this.fail('reply broke the output contract');
    } catch (err) {
      return this.fail(err instanceof Error ? err.name : 'provider call threw');
    } finally {
      clearTimeout(timer);
    }
  }
}
