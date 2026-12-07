// Chat translation API surface (registry-only RouteDefs, scaffolded by
// `npm run new:endpoint`). The logic lives in ./chat_translate_core; this module
// is the thin HTTP shell around it.
//
//   GET  /api/chat/translate   { enabled }: whether this realm offers translation,
//                              read once by the client to decide whether to draw
//                              the per-line control. Public, rate-limited, no body.
//   POST /api/chat/translate   { text, target } -> { translation, source, cached }:
//                              one chat line into one interface locale. Full-scope
//                              bearer (moderation-gated), then the core's quotas.
//
// Off by default: with no CHAT_TRANSLATE_* configuration the GET answers
// { enabled: false } and the POST answers 503 chat_translate.disabled, so the
// route costs nothing on a realm that has not opted in. New routes are
// registry-only: there is no legacy-ladder twin, by design.

import { MAX_CHAT_MESSAGE_LEN } from '../src/sim/sim';
import {
  ChatTranslateService,
  chatTranslateConfigFromEnv,
  TRANSLATE_TARGETS,
  type TranslateResult,
} from './chat_translate_core';
import { accountAndScopeForToken, moderationStatusForAccount } from './db';
import { ctxAccountId } from './http/context';
import { HttpError } from './http/errors';
import { logger } from './http/logger';
import { type BearerActiveGuardDb, createActiveGuard } from './http/middleware/bearer_active_guard';
import { withBody } from './http/middleware/body';
import { enum_, type Infer, object, str } from './http/schema';
import type { Ctx, RouteDef } from './http/types';
import { json } from './http_util';
import { publicReadRateLimited } from './ratelimit';

// The bearer guard reads its token + moderation status through this seam; the
// production default is the real db.ts reads. A test swaps in a fake, no Postgres.
export type ChatTranslateDb = BearerActiveGuardDb;

const REAL_CHAT_TRANSLATE_DB: ChatTranslateDb = {
  accountAndScopeForToken,
  moderationStatusForAccount,
};
let chatTranslateDb: ChatTranslateDb = REAL_CHAT_TRANSLATE_DB;

/** Override the db seam with a fake (test-only; merges over the real reads). */
export function setChatTranslateDbForTests(overrides: Partial<ChatTranslateDb>): void {
  chatTranslateDb = { ...REAL_CHAT_TRANSLATE_DB, ...overrides };
}

/** Restore the real db seam after an override (test-only). */
export function resetChatTranslateDbForTests(): void {
  chatTranslateDb = REAL_CHAT_TRANSLATE_DB;
}

// ---------------------------------------------------------------------------
// Runtime. The service is built lazily from the environment on first use; boot
// injects the realm's hard-word check (owned by GameServer's ChatFilter) through
// configureChatTranslateRuntime, so a translation can never surface a slur the
// realm blocks in ordinary chat. A test installs its own service.
// ---------------------------------------------------------------------------

export interface ChatTranslateRuntime {
  findHardHit(text: string): string | null;
}

let runtime: ChatTranslateRuntime | null = null;
let service: ChatTranslateService | null = null;

/** Inject the main.ts game hooks the translation check needs (boot). */
export function configureChatTranslateRuntime(rt: ChatTranslateRuntime): void {
  runtime = rt;
}

/** Install a service (test-only), or null to rebuild from the environment. */
export function setChatTranslateServiceForTests(next: ChatTranslateService | null): void {
  service = next;
}

function useService(): ChatTranslateService {
  service ??= new ChatTranslateService({
    config: chatTranslateConfigFromEnv(),
    maxInputLen: MAX_CHAT_MESSAGE_LEN,
    findHardHit: (text) => runtime?.findHardHit(text) ?? null,
    onFailure: (reason) => logger.warn({ reason }, 'chat translate provider failed'),
  });
  return service;
}

const TARGET_CODES = Object.keys(TRANSLATE_TARGETS) as [string, ...string[]];

export const chatTranslateBodySchema = object({
  text: str({ minLength: 1, maxLength: MAX_CHAT_MESSAGE_LEN }),
  target: enum_(TARGET_CODES),
});
export type ChatTranslateBody = Infer<typeof chatTranslateBodySchema>;

/** GET /api/chat/translate: { enabled } for this realm. */
async function statusHandler(ctx: Ctx): Promise<void> {
  if (!publicReadRateLimited(ctx.req).allowed) {
    json(ctx.res, 429, { error: 'rate limited' });
    return;
  }
  json(ctx.res, 200, { enabled: useService().enabled });
}

function throwFor(result: Exclude<TranslateResult, { ok: true }>): never {
  switch (result.reason) {
    case 'disabled':
      throw new HttpError(503, 'chat_translate.disabled');
    case 'invalid':
      throw new HttpError(400, 'chat_translate.invalid_input');
    case 'minute':
      throw new HttpError(429, 'rate_limit.exceeded', {
        retryAfterSeconds: result.retryAfterSeconds ?? 60,
      });
    case 'day':
    case 'realm':
      throw new HttpError(429, 'chat_translate.quota');
    case 'failed':
      throw new HttpError(502, 'chat_translate.failed');
  }
}

/** POST /api/chat/translate: translate one chat line into one interface locale. */
async function translateHandler(ctx: Ctx): Promise<void> {
  const decoded = chatTranslateBodySchema.decode(ctx.body ?? {});
  // A schema-shape failure maps to 422 validation.failed through the pipeline.
  if (!decoded.ok) throw decoded;
  const svc = useService();
  if (!svc.enabled) throw new HttpError(503, 'chat_translate.disabled');
  const result = await svc.translate(ctxAccountId(ctx), decoded.value.text, decoded.value.target);
  if (!result.ok) throwFor(result);
  json(ctx.res, 200, {
    translation: result.translation,
    source: result.source,
    cached: result.cached,
  });
}

// Moderation-gated, full-scope bearer: a banned or suspended account cannot
// spend the realm's translation budget, and a read-only companion token cannot.
const authGuard = createActiveGuard(() => chatTranslateDb);

export const routes: RouteDef[] = [
  {
    method: 'GET',
    path: '/api/chat/translate',
    surface: 'api',
    handler: statusHandler,
  },
  {
    method: 'POST',
    path: '/api/chat/translate',
    surface: 'api',
    // The per-account minute window, day quota, and realm ceiling live in the
    // core service (they must count only real provider calls, never cache hits).
    middleware: [authGuard, withBody()],
    handler: translateHandler,
  },
];
