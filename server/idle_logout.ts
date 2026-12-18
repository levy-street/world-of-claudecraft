// Idle logout: a player who has not acted for IDLE_LOGOUT_IDLE_SECONDS gets a
// IDLE_LOGOUT_WARNING_SECONDS warning, and only moving the character cancels
// it. Acting means the sim's `lastActiveTick` (moving, casting, attacking, pet
// commands); interacts, chat and damage taken never count. During the warning
// only `lastMoveTick` (src/sim/social/away.ts trackRealMovement: the character
// really travelled under the player's own input) cancels it, so a
// cast alone does not keep the session alive.
//
// When the warning runs out, the session leaves exactly like the Log Out
// button: a clean, immediate leave (no linkdead grace), unless a recent world
// fight holds the body in the world (server/world_pvp_departure.ts), the same
// as a closed client. The client is told first so it returns to the login
// screen instead of treating the closed socket as a drop to reconnect from.
//
// Server-only by design: the offline browser world and the headless env have
// no session to end. Runs once per world-loop callback from GameServer, next
// to the linkdead sweep; the sim clock (tickCount) is the only time source.

import { DT } from '../src/sim/types';
import type { ClientSession, GameServer } from './game';
import { holdWorldFightSession } from './world_pvp_departure';

export const IDLE_LOGOUT_IDLE_SECONDS = 30 * 60;
export const IDLE_LOGOUT_WARNING_SECONDS = 60;
const IDLE_TICKS = Math.round(IDLE_LOGOUT_IDLE_SECONDS / DT);
const WARNING_TICKS = Math.round(IDLE_LOGOUT_WARNING_SECONDS / DT);

/** Server-to-client notice. `warn` opens the countdown (whole seconds left),
 *  `clear` closes it, `out` precedes the logout itself. */
export type IdleLogoutMessage =
  | { t: 'idleLogout'; phase: 'warn'; seconds: number }
  | { t: 'idleLogout'; phase: 'clear' }
  | { t: 'idleLogout'; phase: 'out' };

export type IdleLogoutStep = 'none' | 'warn' | 'clear' | 'out';

/** Pure decision for one session on one sweep. `warnedAt` is the tick the
 *  current warning opened on, or null while none is open. */
export function idleLogoutStep(
  tickCount: number,
  lastActiveTick: number,
  lastMoveTick: number | undefined,
  warnedAt: number | null,
): IdleLogoutStep {
  if (warnedAt === null) return tickCount - lastActiveTick >= IDLE_TICKS ? 'warn' : 'none';
  if (lastMoveTick !== undefined && lastMoveTick > warnedAt) return 'clear';
  return tickCount - warnedAt >= WARNING_TICKS ? 'out' : 'none';
}

// The open warning per session: the tick it opened on and the socket it was
// sent to. It survives a dropped socket on purpose (a held session resumes on
// the SAME session object), so reconnecting cannot restart the countdown; a
// resumed socket is re-sent the warning with only the time that is left.
const warnings = new WeakMap<ClientSession, { at: number; ws: ClientSession['ws'] }>();

type IdleLogoutServer = Pick<GameServer, 'sim' | 'clients' | 'send' | 'socketClosed' | 'leave'>;

function warn(server: IdleLogoutServer, session: ClientSession, seconds: number): void {
  server.send(session, { t: 'idleLogout', phase: 'warn', seconds } satisfies IdleLogoutMessage);
}

/** Whole seconds left on a warning that opened on tick `at`. */
export function idleLogoutSecondsLeft(tickCount: number, at: number): number {
  return Math.max(0, Math.ceil((WARNING_TICKS - (tickCount - at)) * DT));
}

/** One sweep over every live session. A linkdead session is paused (its
 *  warning kept, see `warnings`); a moderator spectating someone cannot move,
 *  so the sweep leaves them alone and closes any warning they had. */
export function sweepIdleLogouts(server: IdleLogoutServer): void {
  if (server.clients.size === 0) return;
  const tick = server.sim.tickCount;
  for (const session of server.clients.values()) {
    if (session.left || session.linkdead) continue;
    const open = warnings.get(session);
    if (session.spectating) {
      if (open) {
        warnings.delete(session);
        server.send(session, { t: 'idleLogout', phase: 'clear' } satisfies IdleLogoutMessage);
      }
      continue;
    }
    const meta = server.sim.meta(session.pid);
    if (!meta) continue;
    const step = idleLogoutStep(tick, meta.lastActiveTick, meta.lastMoveTick, open?.at ?? null);
    if (step === 'warn') {
      warnings.set(session, { at: tick, ws: session.ws });
      warn(server, session, IDLE_LOGOUT_WARNING_SECONDS);
    } else if (step === 'clear') {
      warnings.delete(session);
      server.send(session, { t: 'idleLogout', phase: 'clear' } satisfies IdleLogoutMessage);
    } else if (step === 'out') {
      warnings.delete(session);
      server.send(session, { t: 'idleLogout', phase: 'out' } satisfies IdleLogoutMessage);
      console.log(`- ${session.name} logged out for inactivity`);
      if (holdWorldFightSession(server, session)) continue;
      void server.leave(session, 'idle logout');
      // The server started this logout, so it also ends the transport (the
      // notice above flushes first): a client that ignores the notice is not
      // left staring at a world it is no longer in. leave() already marked the
      // session, so this close is a socketClosed() no-op.
      session.ws.close();
    } else if (open && open.ws !== session.ws) {
      // Resumed after a drop mid-warning: show the countdown again, time left only.
      open.ws = session.ws;
      warn(server, session, idleLogoutSecondsLeft(tick, open.at));
    }
  }
}
