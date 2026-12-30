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
// Every command is read through parseChannelCommand (chat_channels.ts), the one
// token table the sticky channel uses too, so the preview can never disagree
// with where the line really lands. Host-sensitive bare "/g" (guild online,
// general offline) is resolved there from the host flag.

import type { GuildInfo, IWorld } from '../../../world_api';
import { viewerGuildCan } from '../../guild_ranks_view';
import type { TranslationKey } from '../../i18n';
import {
  CHAT_TAB_CHANNELS,
  type ChatInputTintTarget,
  type ChatTabChannel,
  channelNeedsJoin,
  isChatTabChannel,
  parseChannelCommand,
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
  const cmd = parseChannelCommand(text, opts);
  return cmd?.complete ? cmd.target : null;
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
  const cmd = parseChannelCommand(raw.trim(), opts);
  if (cmd === null || !cmd.bare || !isChatTabChannel(cmd.target)) return null;
  return channelNeedsJoin(cmd.target) ? null : cmd.target;
}

/** What the player belongs to right now, for the channels that need membership. */
export interface ChatMembership {
  inParty: boolean;
  /** The player's guild, or null when guildless (always null offline). */
  guild: Pick<GuildInfo, 'rank' | 'ranks'> | null;
  inBattleground: boolean;
}

// The two membership reads the join hints and the bare-switch check share, so
// the per-tick hint observer and the switch refusal can never disagree.
/** Whether the player is in a party (either host). */
export function inPartyOf(world: Pick<IWorld, 'partyInfo'>): boolean {
  return world.partyInfo !== null;
}

/** The player's guild, or null when guildless (either host; always null offline). */
export function guildOf(world: Pick<IWorld, 'socialInfo'>): ChatMembership['guild'] {
  return world.socialInfo?.guild ?? null;
}

/** The membership snapshot of a world (either host). */
export function chatMembershipOf(
  world: Pick<IWorld, 'partyInfo' | 'socialInfo' | 'bgInfo'>,
): ChatMembership {
  return {
    inParty: inPartyOf(world),
    guild: guildOf(world),
    // Only an ACTIVE match routes /bg (bgActiveMatchForFighter): the form-up
    // countdown and the ended hold refuse it.
    inBattleground: world.bgInfo?.match?.state === 'active',
  };
}

/**
 * Whether the player can talk in `channel` right now. A bare channel switch to a
 * channel that fails this would announce "Now talking in Guild" and then bounce
 * every plain line with an error, so the switch is refused up front instead.
 * Officer chat follows the guild's own rank ladder (the 'officerChat'
 * permission), the same rule the server applies. UX only: the routers still
 * decide every send.
 */
export function channelUsable(channel: ChatTabChannel, membership: ChatMembership): boolean {
  switch (channel) {
    case 'party':
      return membership.inParty;
    case 'guild':
      return membership.guild !== null;
    case 'officer':
      return viewerGuildCan(membership.guild, 'officerChat');
    case 'battleground':
      return membership.inBattleground;
    default:
      return true;
  }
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
 * The command that reaches each channel on EVERY host, shown by the "/channels"
 * listing and the hints. General is "/general" (the same word the input's
 * placeholder teaches; "/1" also works), never "/g": bare "/g" is guild online
 * (the classic meaning) but general offline, so teaching it for General would
 * send new players' messages to their guild.
 * tests/chat_channel_hints_core.test.ts pins every row to the real router rule.
 */
export const CHANNEL_SHORTCUTS: Record<ChatTabChannel, string> = {
  say: '/s',
  yell: '/y',
  party: '/p',
  battleground: '/bg',
  general: '/general',
  world: '/world',
  lfg: '/lfg',
  guild: '/gu',
  officer: '/o',
};

/** The client-answered command that prints the channel listing. */
export function isChannelsCommand(raw: string): boolean {
  return /^\/channels\s*$/i.test(raw.trim());
}

/** One "/channels" row: the channel, its talk command, and the /join it needs first. */
export interface ChannelListingRow {
  channel: ChatTabChannel;
  command: string;
  /** "/join world" for an opt-in channel (the server drops lines until joined), else null. */
  join: string | null;
}

/** The listing rows in the "+" menu's channel order. */
export function channelListing(): readonly ChannelListingRow[] {
  return CHAT_TAB_CHANNELS.map((channel) => ({
    channel,
    command: CHANNEL_SHORTCUTS[channel],
    join: channelNeedsJoin(channel) ? `/join ${channel}` : null,
  }));
}
