// The offline (and headless) answer to IWorld.fishingTournamentBoard: only the
// live heat of the local world. Winners, the all-time board and token purses
// are account-level and live only on the server.

import type { SimContext } from '../sim_context';
import {
  EMPTY_TOURNAMENT_BOARD,
  type FishingTournamentBoard,
  type FishingTournamentBuyResult,
  type FishingTournamentRodSkinResult,
  liveTournamentStandings,
} from './board';
import { tournamentEntrantKey } from './state';

/** Tokens live on a realm only: offline the shop always refuses. */
export function offlineFishingTournamentBuy(
  _rewardId: string,
): Promise<FishingTournamentBuyResult> {
  return Promise.resolve({ ok: false, code: 'fishing_tournament.not_in_world' });
}

/** Rod skins are bought with realm tokens: offline nobody owns one. */
export function offlineChangeRodSkin(
  _skinId: string | null,
): Promise<FishingTournamentRodSkinResult> {
  return Promise.resolve({ ok: false, code: 'fishing_tournament.not_in_world' });
}

export function offlineFishingTournamentBoard(
  ctx: SimContext,
  pid: number,
): Promise<FishingTournamentBoard> {
  const meta = ctx.players.get(pid);
  const key = meta ? tournamentEntrantKey(meta) : null;
  return Promise.resolve({
    ...EMPTY_TOURNAMENT_BOARD,
    live: liveTournamentStandings(ctx.fishingSchools.tournament, key, ctx.tickCount),
  });
}
