// Pure, DOM-free rules for the tab a channel earns the first time the player
// talks in it: the first guild or officer line of the player's own that reaches
// the log opens that channel's chat tab.
//
// "First time" is once per channel per device. A channel is settled as soon as
// the player has talked in it OR has closed its tab, so a tab the player removed
// on purpose is never put back. The trigger is the delivered line, never the
// send: a line the server refused (no guild, no officer rank, muted) is never
// delivered, so it opens nothing and settles nothing.

import type { IWorld } from '../../../world_api';
import type { ChatTabChannel } from './chat_channels';

export const AUTO_TAB_CHANNELS = ['guild', 'officer'] as const satisfies readonly ChatTabChannel[];
export type AutoTabChannel = (typeof AUTO_TAB_CHANNELS)[number];

export function isAutoTabChannel(v: unknown): v is AutoTabChannel {
  return (AUTO_TAB_CHANNELS as readonly unknown[]).includes(v);
}

/** Defensive parse of the per-device settled set: junk never throws. */
export function parseSettledAutoTabs(raw: string | null): Set<AutoTabChannel> {
  if (!raw) return new Set();
  try {
    const arr: unknown = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter(isAutoTabChannel) : []);
  } catch {
    return new Set();
  }
}

export function serializeSettledAutoTabs(settled: ReadonlySet<AutoTabChannel>): string {
  return JSON.stringify(AUTO_TAB_CHANNELS.filter((channel) => settled.has(channel)));
}

/**
 * Whether a chat line is the player's own. Sim-routed lines carry the speaker's
 * pid, which decides alone. Guild and officer lines are relayed by the server's
 * social service with no pid (server/social.ts), so those match on the sender
 * name, which is unique across characters.
 */
export function isOwnChatLine(
  world: Pick<IWorld, 'playerId' | 'player'>,
  from: string,
  fromPid: number | undefined,
): boolean {
  return fromPid === undefined ? from === world.player.name : fromPid === world.playerId;
}
