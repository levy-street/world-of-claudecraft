// The Master Baiter Invitational calendar: which UTC instants hold a heat.
//
// Pure integer math on an epoch-millisecond value the CALLER supplies; this file
// never reads a clock and never builds a Date (the civil-date conversion is
// Howard Hinnant's days_from_civil / civil_from_days). The server feeds its
// answer into the sim every tick (server/sim_calendar_feed.ts); the client uses
// the same functions to print the next heat in the player's own local time.
//
// A weekend is the first or third Saturday of a UTC month. Its three heats start
// TOURNAMENT_HEAT_START_HOURS after that Saturday's 00:00 UTC (the last one falls
// on the Sunday) and each lasts TOURNAMENT_HEAT_LENGTH_SEC.

import {
  TOURNAMENT_HEAT_LENGTH_SEC,
  TOURNAMENT_HEAT_START_HOURS,
  TOURNAMENT_SATURDAYS,
} from '../content/fishing_tournament';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export interface TournamentHeat {
  /** `<weekendId>#<1|2|3>`: stable, sortable, safe as a database key. */
  heatId: string;
  /** The weekend's Saturday as `YYYY-MM-DD` (UTC). */
  weekendId: string;
  /** 0, 1 or 2. */
  index: number;
  startMs: number;
  endMs: number;
}

/** Days since 1970-01-01 for a proleptic Gregorian civil date (month 1 to 12). */
export function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** The civil date of a day count since 1970-01-01. */
export function civilFromDays(days: number): { y: number; m: number; d: number } {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

/** 0 = Sunday ... 6 = Saturday. 1970-01-01 was a Thursday. */
function weekday(days: number): number {
  return (((days + 4) % 7) + 7) % 7;
}

const pad = (n: number): string => (n < 10 ? `0${n}` : `${n}`);

/** The tournament Saturdays of one UTC month, as day counts. */
export function tournamentSaturdaysOf(y: number, m: number): number[] {
  const first = daysFromCivil(y, m, 1);
  const firstSat = first + ((6 - weekday(first) + 7) % 7);
  return TOURNAMENT_SATURDAYS.map((n) => firstSat + (n - 1) * 7);
}

/** The three heats of the weekend whose Saturday is `satDays`. */
export function heatsOfWeekend(satDays: number): TournamentHeat[] {
  const { y, m, d } = civilFromDays(satDays);
  const weekendId = `${y}-${pad(m)}-${pad(d)}`;
  const base = satDays * DAY_MS;
  return TOURNAMENT_HEAT_START_HOURS.map((h, index) => {
    const startMs = base + h * HOUR_MS;
    return {
      heatId: `${weekendId}#${index + 1}`,
      weekendId,
      index,
      startMs,
      endMs: startMs + TOURNAMENT_HEAT_LENGTH_SEC * 1000,
    };
  });
}

/** Every heat of the month before, of, and after `nowMs`, in time order. Three
 *  months always cover "the heat now" and "the next heat" (no month is empty). */
function heatsAround(nowMs: number): TournamentHeat[] {
  const { y, m } = civilFromDays(Math.floor(nowMs / DAY_MS));
  const out: TournamentHeat[] = [];
  for (let k = -1; k <= 1; k++) {
    const mm = m + k;
    const yy = mm < 1 ? y - 1 : mm > 12 ? y + 1 : y;
    const mo = mm < 1 ? 12 : mm > 12 ? 1 : mm;
    for (const sat of tournamentSaturdaysOf(yy, mo)) out.push(...heatsOfWeekend(sat));
  }
  return out;
}

/** The heat running at `nowMs` (start inclusive, end exclusive), or null. */
export function tournamentHeatAt(nowMs: number): TournamentHeat | null {
  for (const heat of heatsAround(nowMs)) {
    if (nowMs >= heat.startMs && nowMs < heat.endMs) return heat;
  }
  return null;
}

/** The first heat that starts after `nowMs`. */
export function nextTournamentHeat(nowMs: number): TournamentHeat {
  for (const heat of heatsAround(nowMs)) if (heat.startMs > nowMs) return heat;
  // Unreachable: the month after always holds two weekends.
  throw new Error('no tournament heat ahead');
}

/** When a weekend's last heat ends: the moment its results can be paid. */
export function weekendClosesAtMs(weekendId: string): number {
  const [y, m, d] = weekendId.split('-').map(Number);
  const heats = heatsOfWeekend(daysFromCivil(y, m, d));
  return heats[heats.length - 1].endMs;
}

/** Every weekend whose last heat ended in (fromMs, toMs]. Used by the payout
 *  catch-up after a server was down across a weekend's close. */
export function weekendsClosedBetween(fromMs: number, toMs: number): string[] {
  const out = new Set<string>();
  for (const heat of heatsAround(toMs)) {
    if (heat.index !== TOURNAMENT_HEAT_START_HOURS.length - 1) continue;
    if (heat.endMs > fromMs && heat.endMs <= toMs) out.add(heat.weekendId);
  }
  return [...out];
}

/** A weekendId is well formed (the payout and the route only accept these). */
export function isWeekendId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
