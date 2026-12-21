// The Daily: one descent a day on a seed everyone shares, solo, ranked on a daily
// board. Two flavours share these rules: the Daily Descent at a delve board (one
// board per delve and tier) and the Daily Rift at a natural rift portal (one board
// per rift rank). The seed is the reset day mixed with the board, so every player
// meets the same floors, Votive offers and affixes that day.
//
// Ranking: deepest floor first, then the faster time; a full clear is simply the
// deepest a run can go. Every attempt counts and the best of the day stands.
//
// Host-agnostic: no ctx beyond the emit, no DOM. The server keeps the board
// (server/descent_daily_board.ts); the offline world answers with the player's own
// best (PlayerMeta.descentDailyBests).

import type { DescentDailyBoardPage, DescentDailyEntry } from '../world_api/dungeons';
import { DESCENT_RANKS } from './content/delves/escalation';
import { DELVES } from './data';
import type { PlayerMeta } from './sim';
import type { SimContext } from './sim_context';
import type { DescentRank, RiftTier } from './types';

export const DESCENT_DAILY_RIFT_TIERS: readonly RiftTier[] = ['C', 'B', 'A', 'S'];
/** Seconds past this all read the same (a run left open for a day). */
export const DESCENT_DAILY_MAX_SECONDS = 99_999;
/** How deep the public board goes. */
export const DESCENT_DAILY_BOARD_MAX = 100;

export interface DescentDailyBest {
  day: string;
  depth: number;
  floors: number;
  seconds: number;
  cleared: boolean;
}

export type DescentDailyBoard =
  | { kind: 'delve'; id: string; delveId: string; tierId: string }
  | { kind: 'rift'; id: string; tier: RiftTier };

export function dailyDelveBoardId(delveId: string, tierId: string): string {
  return `daily_delve:${delveId}:${tierId}`;
}

export function dailyRiftBoardId(tier: RiftTier): string {
  return `daily_rift:${tier}`;
}

/** A board id from the wire, checked against the content it names. */
export function parseDescentDailyBoard(id: string): DescentDailyBoard | null {
  if (typeof id !== 'string' || id.length > 96) return null;
  const parts = id.split(':');
  if (parts[0] === 'daily_delve' && parts.length === 3) {
    const delve = DELVES[parts[1]];
    const known =
      delve?.tiers.some((t) => t.id === parts[2]) ||
      DESCENT_RANKS.includes(parts[2] as DescentRank);
    if (!delve || !known) return null;
    return { kind: 'delve', id, delveId: parts[1], tierId: parts[2] };
  }
  if (parts[0] === 'daily_rift' && parts.length === 2) {
    const tier = DESCENT_DAILY_RIFT_TIERS.find((t) => t === parts[1]);
    return tier ? { kind: 'rift', id, tier } : null;
  }
  return null;
}

/** The day's shared seed for a board: FNV-1a over "day|board", kept under 2^30 so
 *  it never lands in the hoard seed namespace (rift/vault_seed.ts), never 0. */
export function descentDailySeed(resetDay: string, boardId: string): number {
  let h = 0x811c9dc5;
  const text = `${resetDay}|${boardId}`;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h & 0x3fffffff || 1;
}

/** One number, higher is better: depth dominates, a faster time breaks the tie. */
export function descentDailySortKey(depth: number, seconds: number): number {
  const d = Math.max(0, Math.min(999, Math.floor(depth)));
  const s = Math.max(0, Math.min(DESCENT_DAILY_MAX_SECONDS, Math.round(seconds)));
  return d * (DESCENT_DAILY_MAX_SECONDS + 1) + (DESCENT_DAILY_MAX_SECONDS - s);
}

/**
 * A Daily run ended for one player. Keeps their best of the day on the meta and
 * emits the score for the server's board (which keeps the best on its own side).
 */
export function recordDescentDaily(
  ctx: Pick<SimContext, 'emit' | 'resetDay'>,
  meta: PlayerMeta,
  boardId: string,
  day: string,
  result: { depth: number; floors: number; seconds: number; cleared: boolean },
): void {
  // A run that began before the reset belongs to that day's board, which is closed.
  if (day !== ctx.resetDay) return;
  const seconds = Math.max(0, Math.min(DESCENT_DAILY_MAX_SECONDS, Math.round(result.seconds)));
  const depth = Math.max(0, Math.floor(result.depth));
  const bests = meta.descentDailyBests ?? {};
  for (const [board, best] of Object.entries(bests)) if (best.day !== day) delete bests[board];
  const prev = bests[boardId];
  if (!prev || descentDailySortKey(depth, seconds) > descentDailySortKey(prev.depth, prev.seconds))
    bests[boardId] = { day, depth, floors: result.floors, seconds, cleared: result.cleared };
  meta.descentDailyBests = bests;
  ctx.emit({
    type: 'descentDailyScore',
    pid: meta.entityId,
    board: boardId,
    resetDay: day,
    depth,
    floors: result.floors,
    seconds,
    cleared: result.cleared,
  });
}

/** The offline world's board: only this character's own best of the day. */
export function descentDailyPersonalPage(
  meta: Pick<PlayerMeta, 'name' | 'descentDailyBests'>,
  board: string,
  day: string,
): DescentDailyBoardPage {
  const best = meta.descentDailyBests?.[board];
  const self: DescentDailyEntry | null =
    best && best.day === day
      ? {
          rank: 1,
          name: meta.name,
          depth: best.depth,
          floors: best.floors,
          seconds: best.seconds,
          cleared: best.cleared,
        }
      : null;
  return { board, day, leaders: self ? [self] : [], total: self ? 1 : 0, self, personal: true };
}
