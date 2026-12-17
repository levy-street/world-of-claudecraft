// The client read of a Daily board (server/descent_daily_board.ts). Any failure
// resolves an empty board for today, so the menus show "no runs yet" rather than throw.
import { apiUrl } from '../client_origin';
import type {
  DescentDailyBoardPage,
  DescentDailyEntry,
  DescentEndlessBoardPage,
  DescentEndlessEntry,
} from '../world_api';

function parseEntry(raw: unknown): DescentDailyEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  if (typeof r.name !== 'string') return null;
  return {
    rank: num(r.rank),
    name: r.name,
    depth: num(r.depth),
    floors: num(r.floors),
    seconds: num(r.seconds),
    cleared: r.cleared === true,
  };
}

export async function fetchDescentDailyBoard(
  base: string,
  board: string,
  viewer?: string,
): Promise<DescentDailyBoardPage> {
  const empty: DescentDailyBoardPage = { board, day: '', leaders: [], total: 0, self: null };
  try {
    const who = viewer ? `&viewer=${encodeURIComponent(viewer)}` : '';
    const res = await fetch(
      apiUrl(`/api/descent-daily/leaderboard?board=${encodeURIComponent(board)}${who}`, base),
    );
    if (!res.ok) return empty;
    const data = (await res.json()) as Record<string, unknown>;
    const leaders = Array.isArray(data.leaders)
      ? data.leaders.map(parseEntry).filter((e): e is DescentDailyEntry => e !== null)
      : [];
    return {
      board,
      day: typeof data.day === 'string' ? data.day : '',
      leaders,
      total: typeof data.total === 'number' ? data.total : leaders.length,
      self: parseEntry(data.self),
    };
  } catch {
    return empty;
  }
}

/** The client read of an all-time Endless board (same route family, same fallback). */
export async function fetchDescentEndlessBoard(
  base: string,
  board: string,
  viewer?: string,
): Promise<DescentEndlessBoardPage> {
  const empty: DescentEndlessBoardPage = { board, leaders: [], total: 0, self: null };
  const entry = (raw: unknown): DescentEndlessEntry | null => {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.name !== 'string' || typeof r.depth !== 'number') return null;
    return { rank: typeof r.rank === 'number' ? r.rank : 0, name: r.name, depth: r.depth };
  };
  try {
    const who = viewer ? `&viewer=${encodeURIComponent(viewer)}` : '';
    const res = await fetch(
      apiUrl(`/api/descent-endless/leaderboard?board=${encodeURIComponent(board)}${who}`, base),
    );
    if (!res.ok) return empty;
    const data = (await res.json()) as Record<string, unknown>;
    const leaders = Array.isArray(data.leaders)
      ? data.leaders.map(entry).filter((e): e is DescentEndlessEntry => e !== null)
      : [];
    return {
      board,
      leaders,
      total: typeof data.total === 'number' ? data.total : leaders.length,
      self: entry(data.self),
    };
  } catch {
    return empty;
  }
}
