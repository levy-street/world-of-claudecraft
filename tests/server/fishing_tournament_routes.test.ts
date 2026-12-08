import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  configureFishingTournamentRuntime,
  type FishingTournamentRuntime,
  resetFishingTournamentRuntimeForTests,
  routes,
} from '../../server/fishing_tournament';
import { HttpError } from '../../server/http/errors';
import { FISHING_TOURNAMENT_WRITE_POLICY } from '../../server/http/middleware/rate_limit';
import { EMPTY_TOURNAMENT_BOARD } from '../../src/sim/fishing_tournament/board';
import { fakeCtx } from './helpers/fake_ctx';
import type { FakeRes } from './helpers/fake_http';

function route(path: string) {
  const r = routes.find((x) => x.method === 'POST' && x.path === path);
  if (!r) throw new Error(`no route ${path}`);
  return r;
}

function runtime(over: Partial<FishingTournamentRuntime> = {}): FishingTournamentRuntime {
  return {
    board: async () => EMPTY_TOURNAMENT_BOARD,
    buy: async () => ({ ok: true, tokens: 0 }),
    changeRodSkin: vi.fn(async () => ({ ok: true as const })),
    join: () => {},
    ...over,
  };
}

/** The handler alone, as the pipeline calls it once the middleware passed. */
async function call(path: string, body: unknown, accountId: number | null = 7) {
  const ctx = fakeCtx({
    method: 'POST',
    url: path,
    body,
    account: accountId === null ? undefined : { accountId, scope: 'full' },
  });
  try {
    await route(path).handler(ctx);
  } catch (err) {
    if (err instanceof HttpError) return { status: err.status, code: err.code };
    throw err;
  }
  const res = ctx.res as unknown as FakeRes;
  return { status: res.statusCode, body: JSON.parse(res.body) };
}

afterEach(() => resetFishingTournamentRuntimeForTests());

describe('POST /api/fishing-tournament/rod-skin', () => {
  it('passes a skin id or null to the runtime and answers ok', async () => {
    const rt = runtime();
    configureFishingTournamentRuntime(rt);
    expect(await call('/api/fishing-tournament/rod-skin', { skin: 'gilded_reel' })).toEqual({
      status: 200,
      body: { ok: true },
    });
    expect(await call('/api/fishing-tournament/rod-skin', { skin: null })).toMatchObject({
      status: 200,
    });
    expect(rt.changeRodSkin).toHaveBeenNthCalledWith(1, 7, 'gilded_reel');
    expect(rt.changeRodSkin).toHaveBeenNthCalledWith(2, 7, null);
  });

  it('refuses a missing, wrong-typed or oversized skin before the runtime', async () => {
    const rt = runtime();
    configureFishingTournamentRuntime(rt);
    for (const body of [{}, { skin: 3 }, { skin: 'x'.repeat(41) }, null]) {
      expect(await call('/api/fishing-tournament/rod-skin', body)).toEqual({
        status: 400,
        code: 'fishing_tournament.unknown_reward',
      });
    }
    expect(rt.changeRodSkin).not.toHaveBeenCalled();
  });

  it('maps each refusal to its status and stable code', async () => {
    const cases = [
      ['unknown_skin', 400, 'fishing_tournament.unknown_reward'],
      ['not_owned', 403, 'fishing_tournament.not_owned'],
      ['busy', 429, 'fishing_tournament.busy'],
      ['failed', 503, 'fishing_tournament.failed'],
    ] as const;
    for (const [reason, status, code] of cases) {
      configureFishingTournamentRuntime(
        runtime({ changeRodSkin: async () => ({ ok: false, reason }) }),
      );
      expect(await call('/api/fishing-tournament/rod-skin', { skin: 'gilded_reel' })).toEqual({
        status,
        code,
      });
    }
  });

  it('needs a signed-in account', async () => {
    configureFishingTournamentRuntime(runtime());
    expect(await call('/api/fishing-tournament/rod-skin', { skin: null }, null)).toEqual({
      status: 401,
      code: 'auth.token_missing',
    });
  });
});

describe('the tournament write routes', () => {
  it('mount the tournament write rate limit on both buy and rod-skin', () => {
    expect(FISHING_TOURNAMENT_WRITE_POLICY).toMatchObject({
      name: 'fishing_tournament_write',
      limit: 20,
      keyClass: 'ip+account',
    });
    for (const path of ['/api/fishing-tournament/buy', '/api/fishing-tournament/rod-skin']) {
      expect(route(path).middleware?.length).toBe(3);
    }
  });
});
