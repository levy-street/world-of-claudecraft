// Pure, DOM-free rules that teach new players how chat channels work. The chat
// window controller is the thin consumer: it paints the live channel badge,
// prints the one-shot hints, and applies a bare-command channel switch.
//
// Three pieces live here:
//  - previewSendTarget: where the line being typed RIGHT NOW will go, so the
//    input can show it before Enter (typing "/p " lights up Party).
//  - bareChannelSwitch: a channel command typed with no message ("/p", "/1")
//    switches the standing send channel instead of hitting "Unknown command".
//  - the one-shot hint policy: which teaching line to print on which social
//    transition, remembered per device so each one shows at most once.
//
// Host-sensitive routing (bare "/g" is guild online, general offline) is
// resolved through sentLineTargetForHost, the same rule the sticky channel uses,
// so the preview can never disagree with where the line really lands.

import type { TranslationKey } from '../../i18n';
import {
  CHAT_TAB_CHANNELS,
  type ChatInputTintTarget,
  type ChatTabChannel,
  channelNeedsJoin,
  isChatTabChannel,
  sentLineTargetForHost,
  WHISPER_TAB,
} from './chat_channels';

export interface ChatHostOpts {
  online: boolean;
}

// "/w Name message" (and its sim aliases, src/sim/social/chat.ts) is a whisper as
// soon as a name and a separating space are typed. sentLineTarget deliberately
// ignores it (it must not become sticky), but the live preview should show it.
const WHISPER_TO_RE = /^\/(?:w|whisper|t|tell)\s+\S+\s/i;

/**
 * The send target to preview for the text currently in the chat input, or null
 * to show nothing. `fallback` is where a PLAIN line goes (the active channel tab,
 * else the sticky channel): it is returned for any non-command text.
 *
 * A slash command previews only once its channel token is complete and followed
 * by a space ("/p " shows Party; "/p" and "/pa" show nothing yet), which is the
 * same shape the sim and server require to route it. Non-channel commands
 * (emotes, rolls, /join, /who) and "!" community commands preview nothing.
 */
export function previewSendTarget(
  typed: string,
  fallback: ChatInputTintTarget,
  opts: ChatHostOpts,
): ChatInputTintTarget | null {
  const text = typed.trimStart();
  if (!text) return null;
  if (text.startsWith('!')) return null;
  if (!text.startsWith('/')) return fallback;
  if (WHISPER_TO_RE.test(text)) return WHISPER_TAB;
  // sentLineTargetForHost trims, so a trailing space alone ("/p ") would read as
  // a bare "/p". Probe with a stand-in message character after whatever was
  // typed: "/p " + "x" routes like "/p x" (Party), while "/p" + "x" is "/px"
  // (no channel), keeping the "token complete plus a space" rule.
  return sentLineTargetForHost(`${text}x`, opts);
}

/**
 * A channel command typed with NO message ("/p", "/party", "/1", "/general",
 * "/gu", "/s"), resolved to the standing channel it names, or null for anything
 * else. The classic client treats this as "switch my chat to that channel"; this
 * engine's routers reject it as an unknown command, which is exactly the dead end
 * new players hit. Opt-in channels that need a /join first (world, lfg) are left
 * alone: bare "/lfg" already opens the Groups window, and a bare "/world" should
 * keep reaching the router rather than silently retargeting an unjoined channel.
 */
export function bareChannelSwitch(raw: string, opts: ChatHostOpts): ChatTabChannel | null {
  const text = raw.trim();
  if (!text.startsWith('/') || /\s/.test(text)) return null;
  const target = sentLineTargetForHost(`${text} x`, opts);
  if (target === null || !isChatTabChannel(target)) return null;
  return channelNeedsJoin(target) ? null : target;
}

// ---------------------------------------------------------------------------
// One-shot teaching hints

export type ChatHintId = 'party' | 'guild' | 'firstSay';
const CHAT_HINT_IDS: readonly ChatHintId[] = ['party', 'guild', 'firstSay'];

export const CHAT_HINT_KEYS: Record<ChatHintId, TranslationKey> = {
  party: 'hudChrome.chatHints.joinedParty',
  guild: 'hudChrome.chatHints.joinedGuild',
  firstSay: 'hudChrome.chatHints.firstSay',
};

/** Defensive parse of the per-device "already shown" set: junk never throws. */
export function parseShownHints(raw: string | null): Set<ChatHintId> {
  const out = new Set<ChatHintId>();
  if (!raw) return out;
  let arr: unknown;
  try {
    arr = JSON.parse(raw);
  } catch {
    return out;
  }
  if (!Array.isArray(arr)) return out;
  for (const v of arr) {
    if ((CHAT_HINT_IDS as readonly unknown[]).includes(v)) out.add(v as ChatHintId);
  }
  return out;
}

export function serializeShownHints(shown: ReadonlySet<ChatHintId>): string {
  return JSON.stringify(CHAT_HINT_IDS.filter((id) => shown.has(id)));
}

export interface ChatSocialState {
  inParty: boolean;
  inGuild: boolean;
}

/**
 * The hints a social change earns: joining a party or a guild, each once per
 * device. Only a real transition counts (out to in between two observations), so
 * a character that logs in already grouped or guilded is never lectured; the
 * first observation (`prev` null) only latches the baseline.
 */
export function socialHintsFor(
  prev: ChatSocialState | null,
  next: ChatSocialState,
  shown: ReadonlySet<ChatHintId>,
): ChatHintId[] {
  if (prev === null) return [];
  const out: ChatHintId[] = [];
  if (!prev.inParty && next.inParty && !shown.has('party')) out.push('party');
  if (!prev.inGuild && next.inGuild && !shown.has('guild')) out.push('guild');
  return out;
}

/**
 * Whether sending `typed` should earn the first-Say hint: a plain line (no slash
 * command, no "!" community command) that is going to Say, and the hint has not
 * been shown on this device. An explicit "/s" already shows the player knows.
 */
export function earnsFirstSayHint(
  typed: string,
  target: ChatInputTintTarget,
  shown: ReadonlySet<ChatHintId>,
): boolean {
  const text = typed.trim();
  if (!text || text.startsWith('/') || text.startsWith('!')) return false;
  return target === 'say' && !shown.has('firstSay');
}

// ---------------------------------------------------------------------------
// Fresh-install tab layout

/**
 * The channel tabs a device starts with before the player has ever saved a
 * layout. General sits next to All and Combat from the first login so the tab
 * strip itself shows that tabs are channels. General needs no /join.
 */
export const DEFAULT_CHAT_TABS: readonly ChatTabChannel[] = ['general'];

// ---------------------------------------------------------------------------
// The "/channels" listing

/**
 * The shortest command that reaches each channel on EVERY host, shown by the
 * "/channels" listing and the hints. General is "/1", never "/g": bare "/g" is
 * guild online (the classic meaning) but general offline, so teaching it for
 * General would send new players' messages to their guild.
 * tests/chat_channel_hints.test.ts pins every row to the real router rule.
 */
export const CHANNEL_SHORTCUTS: Record<ChatTabChannel, string> = {
  say: '/s',
  yell: '/y',
  party: '/p',
  battleground: '/bg',
  general: '/1',
  world: '/world',
  lfg: '/lfg',
  guild: '/gu',
  officer: '/o',
};

/** The client-answered command that prints the channel listing. */
export function isChannelsCommand(raw: string): boolean {
  return /^\/channels\s*$/i.test(raw.trim());
}

/** The listing rows in the "+" menu's channel order. */
export function channelListing(): readonly { channel: ChatTabChannel; command: string }[] {
  return CHAT_TAB_CHANNELS.map((channel) => ({ channel, command: CHANNEL_SHORTCUTS[channel] }));
}
