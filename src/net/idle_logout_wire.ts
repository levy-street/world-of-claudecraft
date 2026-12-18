// Client half of the idle-logout notice the server sends (server/idle_logout.ts
// owns the rule and the IdleLogoutMessage it emits). Pure and DOM-free: turns a
// loose JSON frame into a typed notice, or null for anything malformed, so a
// bad frame can never open or close the countdown by accident.

export type IdleLogoutNotice =
  | { phase: 'warn'; seconds: number }
  | { phase: 'clear' }
  | { phase: 'out' };

export function parseIdleLogoutNotice(msg: {
  t?: unknown;
  [k: string]: unknown;
}): IdleLogoutNotice | null {
  if (msg.t !== 'idleLogout') return null;
  if (msg.phase === 'clear' || msg.phase === 'out') return { phase: msg.phase };
  if (msg.phase !== 'warn') return null;
  const seconds = msg.seconds;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return null;
  return { phase: 'warn', seconds: Math.round(seconds) };
}
