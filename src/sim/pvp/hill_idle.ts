// King of the Hill: the idle rule (owner spec 2026-12-21).
//
// A player who has not interacted with the game for HILL_IDLE_SECONDS (no
// movement input, cast, attack, pet command or chat line) is idle. An idle
// player still holds the hill and still earns its Honor, but while an ACTIVE
// player of any other group stands inside, they stop counting toward the
// headcount, so a passing rival can take the hill from them. Once no active
// rival is left inside they count again, and can take the hill back.
//
// Stealth is untouched by the count. An idle player who is stealthed inside a
// risen hill gives off a breath plume every HILL_PLUME_SECONDS, which everyone
// in the hill's zone sees: only the spot is shared, never who stands there.
//
// `hillContestCounts` and `hillPresentCounts` are plain functions of their
// arguments; the rest reads the ctx clocks. No rng, no DOM, no wall clock.

import type { SimContext } from '../sim_context';
import { DT } from '../types';

/** No interaction for this long makes a player idle on the hill. */
export const HILL_IDLE_SECONDS = 300;
/** An idle stealthed player inside the hill shows a plume this often. */
export const HILL_PLUME_SECONDS = 30;
/** A plume stays in the readout this long, and plays for as long on screen. */
export const HILL_PLUME_LIFETIME_SECONDS = 3;

/** One breath plume: a spot, never an owner. */
export interface HillPlume {
  seq: number;
  x: number;
  z: number;
  /** The tick it rose on: whole ticks, so the 30 seconds never drift. */
  tick: number;
}

/** The plumes of one hill: those still showing, and when each hidden idle
 *  player (by pid) shows the next one, as a tick. */
export interface HillPlumeBook {
  seq: number;
  live: HillPlume[];
  nextTick: Map<number, number>;
}

/** The activity clocks this rule reads off PlayerMeta. */
export interface ActivityClocks {
  lastActiveTick: number;
  lastChatTick?: number;
}

/** Has this player gone HILL_IDLE_SECONDS without interacting? */
export function hillPlayerIdle(tickCount: number, clocks: ActivityClocks): boolean {
  const last = Math.max(clocks.lastActiveTick, clocks.lastChatTick ?? Number.NEGATIVE_INFINITY);
  return (tickCount - last) * DT >= HILL_IDLE_SECONDS;
}

/** Everyone standing inside, by group, idle or not. */
export function hillPresentCounts(insideKeys: ReadonlyMap<number, string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const key of insideKeys.values()) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

/** The headcount the contest is decided on: an idle player is left out while
 *  an active player of any OTHER group stands inside. A group left with nobody
 *  has no row. */
export function hillContestCounts(
  insideKeys: ReadonlyMap<number, string>,
  idle: ReadonlySet<number>,
): Map<string, number> {
  const activeGroups = new Set<string>();
  for (const [pid, key] of insideKeys) if (!idle.has(pid)) activeGroups.add(key);
  const counts = new Map<string, number>();
  for (const [pid, key] of insideKeys) {
    const rivalActive = activeGroups.size > (activeGroups.has(key) ? 1 : 0);
    if (idle.has(pid) && rivalActive) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** The idle players among those inside. */
export function hillIdleInside(
  ctx: SimContext,
  insideKeys: ReadonlyMap<number, string>,
): Set<number> {
  const idle = new Set<number>();
  for (const pid of insideKeys.keys()) {
    const meta = ctx.players.get(pid);
    if (meta && hillPlayerIdle(ctx.tickCount, meta)) idle.add(pid);
  }
  return idle;
}

/** One presence pass of the plumes: drop the faded ones, then let every idle
 *  stealthed player inside show one when theirs is due. Acting, leaving the
 *  circle or dropping stealth forgets the player's clock. */
export function updateHillPlumes(
  ctx: SimContext,
  hill: { plumes?: HillPlumeBook },
  idle: ReadonlySet<number>,
): void {
  const book = hill.plumes;
  if (book) {
    book.live = book.live.filter(
      (p) => (ctx.tickCount - p.tick) * DT < HILL_PLUME_LIFETIME_SECONDS,
    );
    for (const pid of book.nextTick.keys()) {
      if (!idle.has(pid) || !ctx.entities.get(pid)?.stealthed) book.nextTick.delete(pid);
    }
  }
  for (const pid of idle) {
    const e = ctx.entities.get(pid);
    if (!e?.stealthed) continue;
    hill.plumes ??= { seq: 0, live: [], nextTick: new Map() };
    if (ctx.tickCount < (hill.plumes.nextTick.get(pid) ?? 0)) continue;
    hill.plumes.nextTick.set(pid, ctx.tickCount + Math.round(HILL_PLUME_SECONDS / DT));
    hill.plumes.live.push({ seq: ++hill.plumes.seq, x: e.pos.x, z: e.pos.z, tick: ctx.tickCount });
  }
}

/** The plumes as the readout carries them: rounded spots, no owner and no
 *  time, so an unchanged readout stays elided on the wire. */
export function hillPlumeReadout(hill: {
  plumes?: HillPlumeBook;
}): { seq: number; x: number; z: number }[] | undefined {
  const live = hill.plumes?.live;
  if (!live || live.length === 0) return undefined;
  return live.map((p) => ({
    seq: p.seq,
    x: Math.round(p.x * 10) / 10,
    z: Math.round(p.z * 10) / 10,
  }));
}
