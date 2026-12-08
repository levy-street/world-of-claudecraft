// Pure model for the classic-style chat channel tabs (no DOM, no Three). The HUD
// (hud.ts) owns the tab DOM and wiring; this module owns the *rules*: which
// channels a tab can bind to, the slash prefix each one prepends to plain text,
// and the localStorage parse/serialize. Keeping it DOM-free lets the logic be
// unit-tested without a browser.

import type { TranslationKey } from '../../i18n';

// Channels a chat tab can be bound to, in the order shown in the "add channel"
// menu. `say` is the engine default for unprefixed text. `whisper` is omitted
// on purpose (it targets a specific player and has no standing channel).
export const CHAT_TAB_CHANNELS = [
  'say',
  'yell',
  'party',
  'battleground',
  'general',
  'world',
  'lfg',
  'guild',
  'officer',
] as const;
export type ChatTabChannel = (typeof CHAT_TAB_CHANNELS)[number];

export function isChatTabChannel(v: unknown): v is ChatTabChannel {
  return typeof v === 'string' && (CHAT_TAB_CHANNELS as readonly string[]).includes(v);
}

// The whisper "channel" has no standing SEND channel (each whisper targets a
// specific player), so it is deliberately kept out of CHAT_TAB_CHANNELS above.
// It can still be opened as a FILTER-ONLY tab that collects every whisper (sent
// and received, all carrying chan 'whisper') in one place, away from the busy
// All view. Typing in that tab replies to the last whisperer (see
// composeWhisperReply); it never binds a send prefix like a real channel.
export const WHISPER_TAB = 'whisper';
export type WhisperTab = typeof WHISPER_TAB;

// A tab the "+" menu can open: a send-capable channel OR the whisper collector.
export type ChatOpenTab = ChatTabChannel | WhisperTab;

export function isChatOpenTab(v: unknown): v is ChatOpenTab {
  return v === WHISPER_TAB || isChatTabChannel(v);
}

// The two always-present built-in views: the combined chat log and the combat
// log. They are not openable tabs (no send channel, never removed).
export type ChatTabId = 'all' | 'combat' | ChatOpenTab;

// Slash prefix prepended to plain text typed while a channel tab is active, so a
// message reaches that channel without the player retyping the command. These
// mirror the commands parsed in src/sim/sim.ts and server/game.ts:
//  - `say` is explicit: online sessions remember whisper/guild modes, so a
//    neutral Say input must reset that server-side state instead of relying on
//    unprefixed text.
//  - `/general ` (not `/g `, which the server routes to GUILD) hits the
//    always-on general channel.
//  - `/gu ` / `/o ` are guild / officer (server-side social channels).
const CHANNEL_SEND_PREFIX: Record<ChatTabChannel, string> = {
  say: '/say ',
  yell: '/y ',
  party: '/p ',
  battleground: '/bg ',
  general: '/general ',
  world: '/world ',
  lfg: '/lfg ',
  guild: '/gu ',
  officer: '/o ',
};

export function channelSendPrefix(channel: ChatTabChannel): string {
  return CHANNEL_SEND_PREFIX[channel];
}

// Opt-in global channels that need an explicit /join before the sim/server will
// deliver to them. Opening a tab for one of these auto-joins it.
export const AUTO_JOIN_CHANNELS: readonly ChatTabChannel[] = ['world', 'lfg'];

export function channelNeedsJoin(channel: ChatTabChannel): boolean {
  return AUTO_JOIN_CHANNELS.includes(channel);
}

// i18n keys for each channel's short tab label.
export const CHANNEL_LABEL_KEYS: Record<ChatTabChannel, TranslationKey> = {
  say: 'hud.core.chatChannels.names.say',
  yell: 'hud.core.chatChannels.names.yell',
  party: 'hud.core.chatChannels.names.party',
  battleground: 'hud.core.chatChannels.names.battleground',
  general: 'hud.core.chatChannels.names.general',
  world: 'hud.core.chatChannels.names.world',
  lfg: 'hud.core.chatChannels.names.lfg',
  guild: 'hud.core.chatChannels.names.guild',
  officer: 'hud.core.chatChannels.names.officer',
};

// The whisper collector tab reuses the existing "Whisper" action label for its
// short tab caption, so it needs no new i18n key (and reads localized at once).
export const WHISPER_TAB_LABEL_KEY: TranslationKey = 'hud.chat.context.whisper';

// The i18n key for any openable tab's short caption (channel name or whisper).
export function chatOpenTabLabelKey(tab: ChatOpenTab): TranslationKey {
  return tab === WHISPER_TAB ? WHISPER_TAB_LABEL_KEY : CHANNEL_LABEL_KEYS[tab];
}

// Per-channel display colors: the single source of truth shared by the chat LOG
// lines (hud.ts tints each line by channel) and the chat INPUT (whose text is
// tinted to signal the channel a plain typed line will reach). Kept here,
// DOM-free, so both consumers read one table instead of duplicating hex
// literals. Covers the send-capable tab channels plus the non-tab log channels
// (whisper, emote, roll). `say` is the neutral default: it doubles as the
// fallback for any unrecognized log channel and as the "no tint" signal below.
export type ChatColorChannel = ChatTabChannel | WhisperTab | 'emote' | 'roll' | 'raidWarning';

const CHAT_CHANNEL_COLORS: Record<ChatColorChannel, string> = {
  say: '#f0ead8',
  yell: '#ff5040',
  party: '#7fd4ff',
  // Deliberately warm, not green or blue: both of those are GROUP colours here
  // (party, guild, lfg), and this is the one channel that also reaches the
  // people trying to kill you. Your own team already talks in party-blue,
  // since the match welds each side into a party. Separated from world's
  // softer #ff9d5c by saturation; the nearest hue is emote, which never
  // collides in practice because emotes render bare and this carries a
  // [Battleground] prefix.
  battleground: '#ff8c1a',
  // Vibrant orange raid warning for leader alerts to the party/raid.
  raidWarning: '#ff4800',
  general: '#ffc864',
  world: '#ff9d5c',
  lfg: '#5cd6a0',
  guild: '#40d264',
  officer: '#4ce0c0',
  whisper: '#ff80ff',
  emote: '#ff8040',
  roll: '#ffd100',
};

// Color for a chat LOG line on the given channel. Unknown channels fall back to
// the neutral `say` color, matching the chat switch's historical default arm.
export function chatChannelColor(channel: string): string {
  return CHAT_CHANNEL_COLORS[channel as ChatColorChannel] ?? CHAT_CHANNEL_COLORS.say;
}

// The tint target for the chat input: a standing send channel or the whisper
// collector (whose plain text replies as a whisper).
export type ChatInputTintTarget = ChatTabChannel | WhisperTab;

// Tint color for the chat INPUT when a plain typed line will reach `channel`, or
// null to keep the input's default color. `say` (the neutral default) and no
// channel both fall back to the default; every other channel tints to its color.
export function chatInputTint(channel: ChatInputTintTarget | null): string | null {
  if (channel === null || channel === 'say') return null;
  return CHAT_CHANNEL_COLORS[channel];
}

// Compose the text actually sent for a message typed while a channel tab is
// active. An explicit slash command the player typed always wins (so "/w bob hi"
// from the World tab still whispers); a "!" community command (lfg/wts/event/...)
// is likewise passed through untouched, so the server's "!" relay intercept still
// fires (prefixing it as "/say !lfg ..." would hide it from that gate); otherwise
// the channel prefix is prepended.
export function composeChatLine(channel: ChatTabChannel, typed: string): string {
  const text = typed.trim();
  if (!text || text.startsWith('/') || text.startsWith('!')) return text;
  return channelSendPrefix(channel) + text;
}

// Compose the text sent for a message typed while the whisper collector tab is
// active. Plain text defaults to a reply to whoever last whispered you (/r), so
// reading and answering whispers both happen from that one tab. An explicit
// slash command still wins (so "/w Bob hi" whispers Bob directly), exactly like
// composeChatLine. With no one to reply to, the sim surfaces its existing
// "no one has whispered you recently" notice.
export function composeWhisperReply(typed: string): string {
  const text = typed.trim();
  if (!text || text.startsWith('/')) return text;
  return `/r ${text}`;
}

// The standing channel the actually-sent line reached, used to update the sticky
// "last used" send channel so the next opened input (on the All tab) defaults
// there. Plain text (no leading slash) went to `say`. An explicit slash command
// maps by its leading token; only the standing channels below are recognized, so
// whisper / reply (`/w`, `/r`), emotes (`/me`, `/dance`), rolls (`/roll`),
// channel membership (`/join`, `/leave`), the ambiguous bare `/g` (general
// offline, guild online), and any unknown command return null and leave the sticky
// channel unchanged. A `!` community command (`!lfg`, `!events`) is a transient
// command like a roll, and it is host-dependent anyway (the server relay gate
// consumes it online; offline it would land in say), so it also returns null.
// Host-independent by design: only prefixes that route identically offline and
// online are mapped (hence `/gu`/`/general`, never `/g`).
export function sentLineChannel(line: string): ChatTabChannel | null {
  const text = line.trim();
  if (!text) return null;
  if (text.startsWith('!')) return null;
  if (!text.startsWith('/')) return 'say';
  const cmd = parseChannelCommand(text);
  return cmd?.complete && isChatTabChannel(cmd.target) ? cmd.target : null;
}

// The leading command token of every line that routes to a standing channel or a
// whisper reply, lower-case, without the slash. One table for every reader (the
// sticky channel, the live preview, the bare-command switch), so they cannot
// drift apart. "/1" is the numbered-channel shortcut for General (the sim
// router); bare "/g" is deliberately absent because it is host-dependent (see
// sentLineTargetForHost).
const CHANNEL_COMMAND_TOKENS: Readonly<Record<string, ChatInputTintTarget>> = {
  p: 'party',
  party: 'party',
  bg: 'battleground',
  y: 'yell',
  yell: 'yell',
  s: 'say',
  say: 'say',
  gu: 'guild',
  guild: 'guild',
  o: 'officer',
  officer: 'officer',
  general: 'general',
  '1': 'general',
  world: 'world',
  lfg: 'lfg',
  r: WHISPER_TAB,
  reply: WHISPER_TAB,
};

export interface ChannelCommand {
  /** Where a line starting with this command goes. */
  target: ChatInputTintTarget;
  /** True once whitespace follows the token ("/p " or "/p hi"), the shape the
   *  routers need before they treat the rest of the line as the message. */
  complete: boolean;
  /** True when nothing but the token was typed ("/p"), a bare command. */
  bare: boolean;
}

/**
 * The channel command a line starts with, or null when it starts with none.
 * Leading whitespace is ignored. With `opts` the host-dependent bare "/g" is
 * resolved too (guild online, general offline); without it "/g" is no command.
 */
export function parseChannelCommand(
  line: string,
  opts?: { online: boolean },
): ChannelCommand | null {
  const match = /^\/(\S+)(\s*)/.exec(line.trimStart());
  if (!match) return null;
  const token = match[1].toLowerCase();
  const target =
    token === 'g'
      ? opts
        ? opts.online
          ? 'guild'
          : 'general'
        : undefined
      : Object.hasOwn(CHANNEL_COMMAND_TOKENS, token)
        ? CHANNEL_COMMAND_TOKENS[token]
        : undefined;
  if (target === undefined) return null;
  const complete = match[2] !== '';
  const bare = match[0].length === line.trimStart().length;
  return { target, complete, bare };
}

// Like sentLineChannel, but ALSO recognizes a whisper REPLY (`/r`, `/reply`) as
// the 'whisper' target. This is what makes the chat input STAY on the last thing
// you sent: after you reply to a whisper, the next plain line keeps replying
// (composeWhisperReply -> `/r`, which the server routes to the same last-whisperer)
// instead of snapping back to your previous standing channel. Only `/r` sticks, not
// an explicit `/w Name`: the latter is a deliberate one-off to a specific person,
// and sticking it would send the NEXT plain line to whoever last whispered YOU (the
// server's `/r` target), not that person. Emotes, rolls, channel membership, and
// unknown commands still return null (sticky unchanged).
export function sentLineTarget(line: string): ChatInputTintTarget | null {
  const text = line.trim();
  if (text.startsWith('/')) {
    const cmd = parseChannelCommand(text);
    if (cmd?.complete && cmd.target === WHISPER_TAB) return WHISPER_TAB;
  }
  return sentLineChannel(line);
}

// Host-aware sticky resolution for the ONE alias sentLineTarget cannot resolve on
// its own: bare "/g". It routes to GUILD online (the server intercepts it, see
// server/game.ts) but GENERAL offline (the sim router, src/sim/social/chat.ts), so
// the host-independent map deliberately returns null for it. The client knows its
// host, so it resolves "/g" here and keeps the player in the channel they just spoke
// in (the reported bug: talking in guild via "/g" then reverting to General). Every
// other line, including the unambiguous "/gu"/"/guild", falls through to
// sentLineTarget unchanged.
export function sentLineTargetForHost(
  line: string,
  opts: { online: boolean },
): ChatInputTintTarget | null {
  if (/^\/g\s/i.test(line.trim())) return opts.online ? 'guild' : 'general';
  return sentLineTarget(line);
}

// Persistence: the ordered list of channel tabs the player has opened. The
// built-in `all` / `combat` views are implicit and not stored. Parsing is
// defensive: unknown, duplicate, or malformed entries are dropped so a corrupt
// or forward-version blob can never throw inside the HUD.
export function parseChatTabs(raw: string | null): ChatOpenTab[] {
  if (!raw) return [];
  let arr: unknown;
  try {
    arr = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  const out: ChatOpenTab[] = [];
  for (const v of arr) {
    if (isChatOpenTab(v) && !out.includes(v)) out.push(v);
  }
  return out;
}

export function serializeChatTabs(tabs: ChatOpenTab[]): string {
  return JSON.stringify(tabs);
}

// Reorder an open-tab list by moving `moved` to sit immediately before `before`
// (dragging a tab onto a sibling), or to the end of the list when `before` is
// null (dragging onto the "+" add button) or equal to `moved` itself (dropped
// on its own position). Every no-op, including one where the computed order
// happens to match the input (dragging a tab onto the neighbor it already
// sits before, or dropping the last tab on "+"), returns the ORIGINAL `tabs`
// reference, not just an equal-looking copy, so a caller can compare by
// reference to decide whether anything actually needs a rerender/persist.
// Defensive like the rest of this module: an unknown `moved` id, or a
// `before` id no longer in the list (a stale drag target from a tab that
// closed mid-gesture), is one more such no-op.
export function reorderChatTabs(
  tabs: ChatOpenTab[],
  moved: ChatOpenTab,
  before: ChatOpenTab | null,
): ChatOpenTab[] {
  if (!tabs.includes(moved)) return tabs;
  if (before !== null && (before === moved || !tabs.includes(before))) return tabs;
  const rest = tabs.filter((tab) => tab !== moved);
  let next: ChatOpenTab[];
  if (before === null) {
    next = [...rest, moved];
  } else {
    const index = rest.indexOf(before);
    next = [...rest.slice(0, index), moved, ...rest.slice(index)];
  }
  return next.every((tab, i) => tab === tabs[i]) ? tabs : next;
}

// Swap `moved` with its immediate left (`step: -1`) or right (`step: 1`)
// neighbor: the keyboard-accessible non-drag reorder path (Alt+ArrowLeft /
// Alt+ArrowRight on a focused tab), which reaches the same persisted order as
// a drag. A no-op (returns the input unchanged) at either edge of the list or
// for an id the list does not contain.
export function stepChatTab(tabs: ChatOpenTab[], moved: ChatOpenTab, step: -1 | 1): ChatOpenTab[] {
  const index = tabs.indexOf(moved);
  if (index < 0) return tabs;
  const target = index + step;
  if (target < 0 || target >= tabs.length) return tabs;
  const next = [...tabs];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
