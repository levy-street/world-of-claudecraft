// Tells a group early that one of its members lost connection.
//
// The keepalive sweep (keepalive_sweep.ts) takes 30 to 60 seconds to give up on
// a socket that died without a close, and only then does the session go
// linkdead. A group in a fight needs to know sooner. This watch reads the same
// "last frame processed" clock and reports a grouped player as not connected
// after PARTY_SIGNAL_LOST_MS of silence, probing a quiet socket with an extra
// ping first so a player who simply sends nothing is never reported.
//
// Display only: it feeds PartyMemberInfo.connected, which only the player's own
// group receives. It never closes a socket, never touches the keepalive verdict
// (awaitingPong) and never starts the linkdead grace.
import { socketSilenceMs } from './keepalive_sweep';

export const PARTY_SIGNAL_SWEEP_MS = 1_000;
/** Silence after which a quiet socket is asked for a sign of life, and the gap
 *  between two such pings. */
export const PARTY_SIGNAL_PROBE_MS = 3_000;
/** Silence after which the group sees the player as disconnected. */
export const PARTY_SIGNAL_LOST_MS = 10_000;
/** A sweep this late means the server itself stalled: frames are still queued
 *  unread, so silence is counted again from that moment. */
export const PARTY_SIGNAL_STALL_MS = 2_500;

export interface PartySignalSession {
  linkdead: boolean;
  ws: { readyState: number; ping(): void };
}

export class PartyConnectionSignal<S extends PartySignalSession> {
  private lastSweepAt = Number.NEGATIVE_INFINITY;
  private judgedFrom = Number.NEGATIVE_INFINITY;
  private readonly probedAt = new WeakMap<object, number>();
  private silent = new Set<number>();

  constructor(
    private readonly sessions: ReadonlyMap<number, S>,
    private readonly sim: () => { partyOf(pid: number): unknown },
  ) {}

  /** Called on every loop callback; does its work once a second. */
  sweep(nowMs = Date.now()): void {
    const gap = nowMs - this.lastSweepAt;
    if (gap < PARTY_SIGNAL_SWEEP_MS) return;
    this.lastSweepAt = nowMs;
    if (gap > PARTY_SIGNAL_STALL_MS) this.judgedFrom = nowMs;
    const silent = new Set<number>();
    for (const [pid, session] of this.sessions) {
      const { ws } = session;
      if (session.linkdead || ws.readyState !== 1) continue;
      const silence = Math.min(socketSilenceMs(ws, nowMs), nowMs - this.judgedFrom);
      // A stall says nothing new about a socket already reported: it stays
      // reported until it speaks.
      const heard = socketSilenceMs(ws, nowMs) < PARTY_SIGNAL_LOST_MS;
      if (silence >= PARTY_SIGNAL_LOST_MS || (this.silent.has(pid) && !heard)) silent.add(pid);
      if (silence < PARTY_SIGNAL_PROBE_MS || !this.sim().partyOf(pid)) continue;
      if (nowMs - (this.probedAt.get(ws) ?? Number.NEGATIVE_INFINITY) < PARTY_SIGNAL_PROBE_MS)
        continue;
      this.probedAt.set(ws, nowMs);
      try {
        ws.ping();
      } catch {
        /* socket torn down mid-iteration */
      }
    }
    this.silent = silent;
  }

  /** What the group is told about this member. */
  connected(pid: number): boolean {
    const session = this.sessions.get(pid);
    return session !== undefined && !session.linkdead && !this.silent.has(pid);
  }
}
