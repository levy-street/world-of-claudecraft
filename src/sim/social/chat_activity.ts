// The chat activity clock. Chat is an interaction, but it must not feed
// `PlayerMeta.lastActiveTick`: that clock also gates the pet anti-AFK rule
// (pet_ai.ts), which chat must not satisfy. `lastChatTick` is its own
// session-only stamp, read by the King of the Hill idle rule (pvp/hill_idle.ts).
//
// Guild and officer chat never reach the sim's chat router, so the server
// stamps at its chat boundary (`noteChatLine` in server/game.ts) for every line,
// and the router stamps for the offline and headless hosts.

export interface ChatActivityState {
  /** The last tick this player sent a chat line. Undefined until the first. */
  lastChatTick?: number;
}

/** Stamp the sender's chat clock and return the trimmed line. */
export function noteChatLine(
  sim: { tickCount: number; meta(pid: number): ChatActivityState | null | undefined },
  pid: number,
  raw: string,
): string {
  const text = raw.trim();
  const meta = sim.meta(pid);
  if (text && meta) meta.lastChatTick = sim.tickCount;
  return text;
}
