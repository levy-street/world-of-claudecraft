// GET /api/fishing-tournament: the Master Baiter Invitational board the K window's
// Fishing Tournament tab reads (src/net/fishing_tournament_board_fetch.ts).
// Public read with OPTIONAL auth: an anonymous caller gets the board, a signed-in
// one also gets their own lines and token purse. The board itself is assembled by
// FishingTournamentService (fishing_tournament_service.ts), injected at boot by
// configureFishingTournamentRuntime so `routes` stays a static array.

import type { FishingTournamentBoard } from '../src/sim/fishing_tournament/board';
import type { RodSkinFailure, RodSkinOutcome } from './fishing_rod_skins';
import type { BuyOutcome, ShopFailure } from './fishing_tournament_shop';
import type { ErrorCode } from './http/error_codes';
import { HttpError } from './http/errors';
import { withBody } from './http/middleware/body';
import { FISHING_TOURNAMENT_WRITE_POLICY, rateLimit } from './http/middleware/rate_limit';
import { requireAccount } from './http/middleware/require_account';
import type { Ctx, RouteDef } from './http/types';
import { json } from './http_util';

export interface FishingTournamentRuntime {
  board(accountId: number | null): Promise<FishingTournamentBoard>;
  buy(accountId: number, rewardId: string): Promise<BuyOutcome>;
  /** Wear or take off a bought rod skin (fishing_rod_skins.ts). */
  changeRodSkin(accountId: number, skin: unknown): Promise<RodSkinOutcome>;
  /** A character entered the world: stamp its account's worn rod skin. */
  join(accountId: number, pid: number): void;
}

let runtime: FishingTournamentRuntime | null = null;

export function configureFishingTournamentRuntime(rt: FishingTournamentRuntime): void {
  runtime = rt;
}

/** The game server's join hook (server/game.ts): a no-op before boot wiring. */
export function fishingTournamentJoin(accountId: number, pid: number): void {
  runtime?.join(accountId, pid);
}

/** Clear the injected runtime so a unit test can install its own fake. */
export function resetFishingTournamentRuntimeForTests(): void {
  runtime = null;
}

const optionalReadAccount = requireAccount({ scope: 'read', optional: true });
const activeAccount = requireAccount({ scope: 'active' });

/** Each refusal as an HTTP status and its stable code (http/error_codes.ts). */
const FAILURE: Record<ShopFailure, [number, ErrorCode]> = {
  unknown_reward: [400, 'fishing_tournament.unknown_reward'],
  not_in_world: [409, 'fishing_tournament.not_in_world'],
  not_at_master: [403, 'fishing_tournament.not_at_master'],
  insufficient_tokens: [409, 'fishing_tournament.insufficient_tokens'],
  already_owned: [409, 'fishing_tournament.already_owned'],
  busy: [429, 'fishing_tournament.busy'],
  failed: [503, 'fishing_tournament.failed'],
};

/** POST /api/fishing-tournament/buy {rewardId}: spend tokens at a Tournament
 *  Master; the reward arrives by mail to the character in world. */
async function buyHandler(ctx: Ctx): Promise<void> {
  const rt = runtime;
  if (rt === null) throw new Error('fishing tournament runtime is not configured');
  const account = ctx.account;
  if (!account) throw new HttpError(401, 'auth.token_missing');
  const rewardId = (ctx.body as Record<string, unknown> | null | undefined)?.rewardId;
  if (typeof rewardId !== 'string' || rewardId.length > 40) {
    throw new HttpError(400, 'fishing_tournament.unknown_reward');
  }
  const outcome = await rt.buy(account.accountId, rewardId);
  if (!outcome.ok) {
    const [status, code] = FAILURE[outcome.reason];
    throw new HttpError(status, code);
  }
  json(ctx.res, 200, { ok: true, tokens: outcome.tokens });
}

const ROD_SKIN_FAILURE: Record<RodSkinFailure, [number, ErrorCode]> = {
  unknown_skin: [400, 'fishing_tournament.unknown_reward'],
  not_owned: [403, 'fishing_tournament.not_owned'],
  busy: [429, 'fishing_tournament.busy'],
  failed: [503, 'fishing_tournament.failed'],
};

/** POST /api/fishing-tournament/rod-skin {skin}: wear a bought rod skin (or
 *  null to take it off). Account wide; the character need not be in world. */
async function rodSkinHandler(ctx: Ctx): Promise<void> {
  const rt = runtime;
  if (rt === null) throw new Error('fishing tournament runtime is not configured');
  const account = ctx.account;
  if (!account) throw new HttpError(401, 'auth.token_missing');
  const skin = (ctx.body as Record<string, unknown> | null | undefined)?.skin;
  if (skin !== null && (typeof skin !== 'string' || skin.length > 40)) {
    throw new HttpError(400, 'fishing_tournament.unknown_reward');
  }
  const outcome = await rt.changeRodSkin(account.accountId, skin);
  if (!outcome.ok) {
    const [status, code] = ROD_SKIN_FAILURE[outcome.reason];
    throw new HttpError(status, code);
  }
  json(ctx.res, 200, { ok: true });
}

async function boardHandler(ctx: Ctx): Promise<void> {
  const rt = runtime;
  if (rt === null) {
    throw new Error('fishing tournament runtime is not configured');
  }
  await optionalReadAccount(ctx, async () => {
    json(ctx.res, 200, await rt.board(ctx.account?.accountId ?? null));
  });
}

export const routes: RouteDef[] = [
  { method: 'GET', path: '/api/fishing-tournament', surface: 'api', handler: boardHandler },
  {
    method: 'POST',
    path: '/api/fishing-tournament/buy',
    surface: 'api',
    middleware: [activeAccount, rateLimit(FISHING_TOURNAMENT_WRITE_POLICY), withBody()],
    handler: buyHandler,
  },
  {
    method: 'POST',
    path: '/api/fishing-tournament/rod-skin',
    surface: 'api',
    middleware: [activeAccount, rateLimit(FISHING_TOURNAMENT_WRITE_POLICY), withBody()],
    handler: rodSkinHandler,
  },
];
