// ClientWorld's Master Baiter Invitational board read: GET /api/fishing-tournament
// with the bearer (so the server can add the viewer's own line and token purse).
// Never rejects: any failure (offline, 401, non-JSON) resolves the empty board,
// like the other leaderboard reads. The body is re-shaped field by field so a
// malformed response can never put a non-number into a weight the UI divides.

import { apiUrl } from '../client_origin';
import {
  EMPTY_TOURNAMENT_BOARD,
  type FishingTournamentBoard,
  type FishingTournamentBuyResult,
  type FishingTournamentOverallRow,
  type FishingTournamentRodSkinResult,
  type FishingTournamentRow,
  type FishingTournamentStandings,
} from '../sim/fishing_tournament/board';

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function row(v: unknown): FishingTournamentRow {
  const o = obj(v) ?? {};
  const out: FishingTournamentRow = {
    rank: num(o.rank),
    name: str(o.name),
    totalCg: num(o.totalCg),
  };
  if (typeof o.tokens === 'number') out.tokens = num(o.tokens);
  return out;
}

function standings(o: Record<string, unknown>): FishingTournamentStandings {
  return { leaders: arr(o.leaders).map(row), self: o.self ? row(o.self) : null };
}

/** Shape an untrusted response body into a board. Exported for the test. */
export function parseFishingTournamentBoard(raw: unknown): FishingTournamentBoard {
  const o = obj(raw);
  if (!o) return EMPTY_TOURNAMENT_BOARD;
  const live = obj(o.live);
  const weekend = obj(o.weekend);
  const latest = obj(o.latest);
  const self = obj(o.self);
  const shop = obj(o.shop);
  return {
    live: live
      ? {
          ...standings(live),
          heatId: str(live.heatId),
          weekendId: str(live.weekendId),
          heatIndex: num(live.heatIndex),
          endsInSec: num(live.endsInSec),
        }
      : null,
    weekend: weekend ? { ...standings(weekend), weekendId: str(weekend.weekendId) } : null,
    latest: latest
      ? {
          weekendId: str(latest.weekendId),
          winners: arr(latest.winners).map(row),
          entrants: num(latest.entrants),
        }
      : null,
    overall: arr(o.overall).map((v): FishingTournamentOverallRow => {
      const r = obj(v) ?? {};
      return {
        rank: num(r.rank),
        name: str(r.name),
        tokensEarned: num(r.tokensEarned),
        wins: num(r.wins),
        bestCg: num(r.bestCg),
      };
    }),
    self: self
      ? { tokens: num(self.tokens), tokensEarned: num(self.tokensEarned), wins: num(self.wins) }
      : null,
    nextHeatStartMs: typeof o.nextHeatStartMs === 'number' ? num(o.nextHeatStartMs) : null,
    shop: shop ? { canShop: shop.canShop === true, owned: arr(shop.owned).map(str) } : null,
  };
}

export async function buyFishingTournamentReward(
  base: string,
  token: string,
  rewardId: string,
): Promise<FishingTournamentBuyResult> {
  try {
    const res = await fetch(apiUrl('/api/fishing-tournament/buy', base), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ rewardId }),
    });
    const body = obj(await res.json().catch(() => null)) ?? {};
    if (res.ok && body.ok === true) return { ok: true, tokens: num(body.tokens) };
    const code = typeof body.code === 'string' ? body.code : 'fishing_tournament.failed';
    return { ok: false, code };
  } catch {
    return { ok: false, code: 'fishing_tournament.failed' };
  }
}

/** Wear or take off a bought rod skin (POST /api/fishing-tournament/rod-skin).
 *  Never rejects: a network or parse failure is the generic failure code. */
export async function changeFishingRodSkin(
  base: string,
  token: string,
  skinId: string | null,
): Promise<FishingTournamentRodSkinResult> {
  try {
    const res = await fetch(apiUrl('/api/fishing-tournament/rod-skin', base), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ skin: skinId }),
    });
    const body = obj(await res.json().catch(() => null)) ?? {};
    if (res.ok && body.ok === true) return { ok: true };
    const code = typeof body.code === 'string' ? body.code : 'fishing_tournament.failed';
    return { ok: false, code };
  } catch {
    return { ok: false, code: 'fishing_tournament.failed' };
  }
}

export async function fetchFishingTournamentBoard(
  base: string,
  token: string,
): Promise<FishingTournamentBoard> {
  try {
    const res = await fetch(apiUrl('/api/fishing-tournament', base), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return EMPTY_TOURNAMENT_BOARD;
    return parseFishingTournamentBoard(await res.json());
  } catch {
    return EMPTY_TOURNAMENT_BOARD;
  }
}
