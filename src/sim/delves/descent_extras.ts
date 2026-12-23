// The rules behind the descent's extras (content/delves/descent_extras.ts):
// which combos a hand of Pacts wakes, what a Cursed Altar offers, and which twist
// a week runs. Pure functions over ids and seeds; every draw is a run-local Rng.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import {
  CURSED_ALTAR,
  PACT_COMBOS,
  PACT_CURSES,
  type PactComboDef,
  WEEKLY_TWISTS,
  type WeeklyTwistDef,
} from '../content/delves/descent_extras';
import { Rng } from '../rng';

const ALTAR_FLOOR_SALT = 0x4c7a11ed;
const ALTAR_CURSE_SALT = 0x51bada55;

/** The combos these held Pacts wake, in table order. */
export function activeCombos(votives: readonly string[]): PactComboDef[] {
  return PACT_COMBOS.filter((c) => c.pacts.every((id) => votives.includes(id)));
}

/** The combo taking `id` would complete, or null. */
export function comboCompletedBy(id: string, votives: readonly string[]): PactComboDef | null {
  if (votives.includes(id)) return null;
  const after = [...votives, id];
  return (
    PACT_COMBOS.find((c) => c.pacts.includes(id) && c.pacts.every((p) => after.includes(p))) ?? null
  );
}

// ----- the Cursed Altar ------------------------------------------------------------

/** Whether the rest floor in this plan slot holds an altar (never the first). */
export function isCursedRest(seed: number, slot: number): boolean {
  if (slot <= 0) return false;
  return new Rng((seed ^ ALTAR_FLOOR_SALT ^ Math.imul(slot + 1, 0x9e3779b1)) >>> 0).chance(
    CURSED_ALTAR.chance,
  );
}

/** The altar's other choice: walk away with nothing. */
export const ALTAR_LEAVE = 'leave';

/** A bargain's choice id: the curse taken and the Pact it buys. */
export function bargainId(curseId: string, votiveId: string): string {
  return `${curseId}+${votiveId}`;
}

export function parseBargain(id: string): { curseId: string; votiveId: string } | null {
  const [curseId, votiveId, extra] = id.split('+');
  if (!curseId || !votiveId || extra !== undefined || !PACT_CURSES[curseId]) return null;
  return { curseId, votiveId };
}

/** The altar's choices: walk away, then one bargain per Pact dealt, each with a
 *  different curse the player does not carry yet (all of them carried: any). */
export function altarChoices(
  seed: number,
  memberSlot: number,
  slot: number,
  pacts: readonly string[],
  curses: readonly string[],
): string[] {
  const rng = new Rng(
    (seed ^ ALTAR_CURSE_SALT ^ Math.imul(memberSlot + 1, 0x9e3779b1) ^ (slot * 7919)) >>> 0,
  );
  const all = Object.keys(PACT_CURSES);
  const fresh = all.filter((id) => !curses.includes(id));
  const deck = fresh.length >= pacts.length ? fresh : [...all];
  const out: string[] = [ALTAR_LEAVE];
  for (const votiveId of pacts) {
    if (deck.length === 0) break;
    out.push(bargainId(deck.splice(rng.int(0, deck.length - 1), 1)[0], votiveId));
  }
  return out;
}

// ----- the week --------------------------------------------------------------------

/** Days since 1970-01-01 for a "YYYY-MM-DD" key, or null for anything else. */
function dayNumber(day: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  // Howard Hinnant's days_from_civil: exact integer calendar math, no Date.
  const month = Number(m[2]);
  const y = Number(m[1]) - (month <= 2 ? 1 : 0);
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + Number(m[3]) - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** The week a reset day belongs to, counted from Tuesday 1970-01-06 (Tuesday is the
 *  realm's weekly reset). An unknown day ('' before the host sets one) is week 0. */
export function descentWeekIndex(resetDay: string): number {
  const day = dayNumber(resetDay);
  return day === null ? 0 : Math.floor((day - 5) / 7);
}

/** The Weekly's period key, stored where the Daily stores its reset day. */
export function descentWeekKey(resetDay: string): string {
  return `week-${descentWeekIndex(resetDay)}`;
}

export function twistOfWeek(resetDay: string): WeeklyTwistDef {
  const n = WEEKLY_TWISTS.length;
  return WEEKLY_TWISTS[((descentWeekIndex(resetDay) % n) + n) % n];
}
