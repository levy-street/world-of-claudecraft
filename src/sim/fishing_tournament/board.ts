// The Master Baiter Invitational board: what the K window's Fishing Tournament tab
// shows. Three rows: the latest weekend's winners, the all-time scoreboard, and
// the current score (the live heat while one runs, else the open weekend's
// standings so far). The types are the IWorld read shape (world_api/professions.ts);
// the live row is built here from the sim's own state so the offline Sim and
// the server answer it identically. Weights in hundredths of a pound.

import {
  TOURNAMENT_PARTICIPATION_TOKENS,
  TOURNAMENT_PLACE_TOKENS,
} from '../content/fishing_tournament';
import { DT } from '../types';
import { type FishingTournamentState, rankTournamentEntries } from './state';

/** How many rows each board shows. */
export const TOURNAMENT_BOARD_SIZE = 10;

export interface FishingTournamentRow {
  rank: number;
  name: string;
  totalCg: number;
  /** Tokens paid for this place (the latest-winners row only). */
  tokens?: number;
}

export interface FishingTournamentOverallRow {
  rank: number;
  name: string;
  tokensEarned: number;
  wins: number;
  bestCg: number;
}

export interface FishingTournamentStandings {
  leaders: FishingTournamentRow[];
  /** The viewer's own line when they scored, wherever they place. */
  self: FishingTournamentRow | null;
}

export interface FishingTournamentBoard {
  /** The heat running now, or null. */
  live:
    | (FishingTournamentStandings & {
        heatId: string;
        weekendId: string;
        heatIndex: number;
        endsInSec: number;
      })
    | null;
  /** The open (not yet paid) weekend's standings, best heat per entrant. */
  weekend: (FishingTournamentStandings & { weekendId: string }) | null;
  /** The last paid weekend. */
  latest: { weekendId: string; winners: FishingTournamentRow[]; entrants: number } | null;
  /** All-time, by tokens earned. */
  overall: FishingTournamentOverallRow[];
  /** The viewer's token purse; null offline or logged out. */
  self: { tokens: number; tokensEarned: number; wins: number } | null;
  /** When the next heat starts (epoch ms), from the host clock; null offline. */
  nextHeatStartMs: number | null;
  /** The token shop for this viewer: may they buy right now (in world, by a
   *  Tournament Master), and the once-per-account rewards they already own.
   *  Null offline or logged out. */
  shop: { canShop: boolean; owned: string[] } | null;
}

/** A token-shop purchase answer: the new balance, or the server's stable error
 *  code (server/http/error_codes.ts fishing_tournament.*). */
export type FishingTournamentBuyResult = { ok: true; tokens: number } | { ok: false; code: string };

/** A rod-skin change answer: done, or the server's stable error code. */
export type FishingTournamentRodSkinResult = { ok: true } | { ok: false; code: string };

export const EMPTY_TOURNAMENT_BOARD: FishingTournamentBoard = Object.freeze({
  live: null,
  weekend: null,
  latest: null,
  overall: [],
  self: null,
  nextHeatStartMs: null,
  shop: null,
}) as FishingTournamentBoard;

/** The live heat's standings for one viewer (by entrant key). */
export function liveTournamentStandings(
  state: FishingTournamentState,
  viewerKey: string | null,
  tickCount: number,
): FishingTournamentBoard['live'] {
  const heat = state.heat;
  if (!heat) return null;
  const ranked = rankTournamentEntries(state.entries.values());
  const rows = ranked.map((e, i) => ({ rank: i + 1, name: e.name, totalCg: e.totalCg }));
  const selfAt = viewerKey === null ? -1 : ranked.findIndex((e) => e.key === viewerKey);
  return {
    heatId: heat.heatId,
    weekendId: heat.weekendId,
    heatIndex: heat.index,
    endsInSec: Math.max(0, Math.ceil((heat.endsAtTick - tickCount) * DT)),
    leaders: rows.slice(0, TOURNAMENT_BOARD_SIZE),
    self: selfAt < 0 ? null : rows[selfAt],
  };
}

export interface WeekendScore {
  accountId: number;
  name: string;
  totalCg: number;
  /** Sort key for "who reached it first": the heat id, then seconds into it. */
  heatId: string;
  reachedSec: number;
}

export interface WeekendPayoutRow extends WeekendScore {
  rank: number;
  tokens: number;
}

/** Rank a weekend's best-heat scores and decide each account's tokens: the
 *  place table for the top ten, plus the participation token for everyone who
 *  landed a fish. Pure, so the server's payout and its test share one answer. */
export function rankWeekendPayout(scores: readonly WeekendScore[]): WeekendPayoutRow[] {
  return [...scores]
    .filter((s) => s.totalCg > 0)
    .sort(
      (a, b) =>
        b.totalCg - a.totalCg ||
        (a.heatId < b.heatId ? -1 : a.heatId > b.heatId ? 1 : 0) ||
        a.reachedSec - b.reachedSec ||
        a.accountId - b.accountId,
    )
    .map((s, i) => ({
      ...s,
      rank: i + 1,
      tokens: (TOURNAMENT_PLACE_TOKENS[i] ?? 0) + TOURNAMENT_PARTICIPATION_TOKENS,
    }));
}
