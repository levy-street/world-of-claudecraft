// Persistent social state, mirrored from the server's SocialService. Mirrors
// server/social.ts shapes; kept here so the HUD has no server-side imports.

import type { PlayerFlair } from '../sim/account_flair';
import type { GuildRankDef, GuildRankId } from '../sim/guild_ranks';
import type { ReferralCardsAction, ReferralCardsSnapshot } from '../sim/referral_contract';

export type PresenceStatus = 'online' | 'combat' | 'dungeon' | 'dead' | 'afk';
// A rank id on the guild's ladder (GuildInfo.ranks): 'leader' and 'member' at
// the two ends, 'officer' on the default ladder, custom 'r1'..'r99' between
// (src/sim/guild_ranks.ts owns the vocabulary and every permission rule).
export type GuildRank = GuildRankId;
export type { GuildRankDef };

export interface FriendInfo {
  tier?: 'friend' | 'bound';
  id: number;
  name: string;
  cls: string;
  level: number;
  realm: string;
  // The selected Book of Deeds title: a deed id (never display text; the
  // client localizes through deed_i18n.ts deedTitleText), null when untitled.
  activeTitle: string | null;
  online: boolean;
  zone?: string;
  status?: PresenceStatus;
  // live world position of an online character, for plotting on the map
  x?: number;
  z?: number;
}

export interface GuildMemberInfo extends FriendInfo {
  rank: GuildRank;
  // ISO-8601 timestamp of this member's last world entry, or null if never
  // recorded. Rides the 'social' frame; drives the "last seen" roster readout.
  lastLogin: string | null;
  // Epoch-ms timestamp of when this member joined the guild, or null when the
  // server did not send one. Rides the 'social' frame; drives the roster tenure
  // badges (New / Veteran).
  joinedAt: number | null;
}

// One guild calendar event (the event calendar's guild lane). `day` is a UTC
// 'YYYY-MM-DD'; `hour` is 0-23 or null for an all-day event; `createdBy` is
// the author's display name (verbatim proper noun).
export interface GuildEventInfo {
  id: number;
  day: string;
  hour: number | null;
  title: string;
  note: string;
  createdBy: string;
}

// Guild pledge board (docs/prd/guild-pledge-board.md): the recruiting settings
// the Guild Master and officers control. Mirrors server/social.ts.
export interface GuildPledgeSettings {
  enabled: boolean;
  minLevel: number;
  note: string;
  // Guild board categories (src/sim/guild_board_category.ts): the guild lists
  // itself as new-player friendly, which the Proving Shore signpost opens on
  // by default. Officer-plus editable like the rest of the settings.
  newPlayerFriendly: boolean;
}

// One open pledge on the officer dashboard: who is asking, and since when.
export interface GuildPledgeInfo {
  id: number;
  name: string;
  cls: string;
  level: number;
  realm: string;
  sinceMs: number;
}

// The viewer's OWN standing pledge (unguilded characters only): the guild it
// names, when it was made, and that guild's colour tier for display.
export interface MyPledgeInfo {
  guildName: string;
  sinceMs: number;
  tier: number;
}

export interface GuildInfo {
  id: number;
  name: string;
  rank: GuildRank;
  // The guild's rank ladder, most senior first (docs/prd/guild-custom-ranks.md):
  // each rank's title and permissions. Optional on the mirror because a frame
  // from an older server carries none; readers resolve it through
  // resolveGuildRankLadder, which yields the default ladder then.
  ranks?: GuildRankDef[];
  // The guild billboard: a short officer-set message pinned atop the Guild tab
  // ('' when unset), with the setter's display name for attribution. Rendered
  // as plain escaped text only (player-controlled; never linkified).
  motd: string;
  motdSetBy: string;
  members: GuildMemberInfo[];
  events: GuildEventInfo[];
  // Pledge board: the recruiting settings every member sees, the open pledges
  // (server sends them only to officer-plus; empty for plain members), and the
  // guild's lifetime-XP colour tier (guildTierForLifetimeXp).
  pledgeSettings: GuildPledgeSettings;
  pledges: GuildPledgeInfo[];
  tier: number;
  // Roster expansion (docs/prd/guild-roster-expansion.md): the seats the guild
  // may fill (base seats plus bought pages) and the copper price of the next
  // page, null once the ladder is complete. Both server-derived; optional on
  // the mirror because a frame from an older server carries neither, and the
  // view core (social_view.ts guildView) falls back to the base roster.
  memberCap?: number;
  nextRosterPrice?: number | null;
}

// Presence privacy (server/presence_privacy.ts): who sees this character online
// through friends lists and the guild roster. 'friends' means the players on
// THIS character's own friends list.
export type PresenceMode = 'everyone' | 'friends' | 'none';

export const PRESENCE_MODES: readonly PresenceMode[] = ['everyone', 'friends', 'none'];

export interface SocialInfo {
  friends: FriendInfo[];
  friendsCursor?: number;
  friendsNextCursor?: number | null;
  blocks: { id: number; name: string }[];
  blocksCursor?: number;
  blocksNextCursor?: number | null;
  blocksUnavailable?: boolean;
  // personal chat ignores: hides their public chat from you and nothing else.
  // A block is the heavy tool (invites, whispers, mail, /who all die with it).
  // Neither is the ADMIN "mute", which is a staff silence applied to a player.
  ignores: { id: number; name: string }[];
  guild: GuildInfo | null;
  // The viewer's own standing pledge; null when none (and always null while
  // guilded: joining any guild clears the pledge server-side).
  myPledge: MyPledgeInfo | null;
  // The viewer's own presence setting (the Social window's Friends footer).
  // Absent from an older server's frame, where the control is not shown.
  presenceMode?: PresenceMode;
}

// The realm's online roster as the Social window's Who tab mirrors it (the
// `who` frame, answered per request by the `who` command). `rows` is the
// server-filtered, name-ordered slice capped at `limit`; `total` is the
// uncapped match count so the tab can say "showing N of M" and invite a
// narrower filter. Carries NO positions: the realm-wide roster is public
// presence, and live x/z stay friend/guild-gated on the socialpos frame.
export interface WhoRosterEntry {
  name: string;
  cls: string;
  level: number;
  zone: string;
  status: PresenceStatus;
  /** Guild name, '' when unguilded. */
  guild: string;
}

export interface WhoRosterInfo {
  /** The sanitized filter the server applied (echoed so a stale answer is recognizable). */
  filter: string;
  rows: WhoRosterEntry[];
  total: number;
  limit: number;
}

export interface CharacterSearchResult {
  name: string;
  cls: string;
  level: number;
}

// The public character sheet, as served by GET /api/public/characters/:name/sheet.
// This is the already-crawlable subset (the same one behind the public /c/:name
// page), so it deliberately carries NO wallet balance, Discord/GitHub identity,
// or equipped gear: those stay on the proximity-gated entity wire, visible only
// when you are actually standing next to the player. (One consented exception:
// applying to a group listing shares worn gear with that listing's leader, via
// DungeonFinderApplicantView.gear in the leader's own finder snapshot.)
export interface CharacterProfile {
  name: string;
  cls: string;
  classLabel: string;
  spec: string;
  level: number;
  guild: string | null;
  zone: string;
  skin: number;
  realm: string;
}

export interface IWorldSocialGraph {
  // persistent social: friends, ignore/block, guilds (online play only)
  socialInfo: SocialInfo | null;
  socialFriendsPage(cursor: number): void;
  socialBlocksPage(cursor: number): void;
  referralCardsSnapshot(): ReferralCardsSnapshot | null;
  referralCardsAction(action: ReferralCardsAction): void;
  friendAdd(name: string): void;
  friendRemove(name: string): void;
  blockAdd(name: string): void;
  blockRemove(name: string): void;
  // personal chat ignore: chat-only, and unlike a block it may coexist with a friendship
  ignoreAdd(name: string): void;
  ignoreRemove(name: string): void;
  guildCreate(name: string): void;
  guildInvite(name: string): void;
  // Guild pledge board (docs/prd/guild-pledge-board.md): the public
  // aspiration, its withdrawal, the officer decision, and the recruiting
  // settings. Online-only like every guild op; the offline Sim no-ops.
  guildPledge(name: string): void;
  guildPledgeWithdraw(): void;
  guildPledgeDecide(name: string, accept: boolean): void;
  setGuildPledgeSettings(settings: GuildPledgeSettings): void;
  guildAccept(): void;
  guildDecline(): void;
  guildLeave(): void;
  guildKick(name: string): void;
  guildPromote(name: string): void;
  guildDemote(name: string): void;
  guildTransfer(name: string): void;
  guildDisband(): void;
  // guild calendar events (officers + the Guild Master manage; everyone views
  // them via socialInfo.guild.events)
  guildEventCreate(day: string, hour: number | null, title: string, note: string): void;
  guildEventRemove(eventId: number): void;
  // guild billboard: set (or clear, with '') the message pinned atop the Guild
  // tab. Officers + the Guild Master only; the server enforces the rank gate.
  guildSetMotd(text: string): void;
  // Roster expansion: buy the next 20-seat page from the viewer's OWN purse.
  // Guild Master only; the server prices the page from the guild row and
  // refuses everyone else (socialInfo.guild.nextRosterPrice is the UX price,
  // never the charged one). Inert offline.
  guildBuyRosterPage(): void;
  // Guild custom ranks: replace the guild's whole rank ladder (titles, order,
  // permissions). Guild Master only; the server re-validates the ladder with
  // the same sanitizer the client ran and refuses everyone else. Members on a
  // rank the new ladder drops fall back to the joining rank. Inert offline.
  guildSetRanks(ranks: readonly GuildRankDef[]): void;
  // The Who tab's roster mirror: null until the first `who` answer lands (and
  // forever offline, the socialInfo idiom). whoRequest asks the server for the
  // roster narrowed by a name / zone / guild substring ('' for everyone); the
  // answer replaces whoInfo. Sorting and class filtering are client-side over
  // the delivered rows (src/ui/who_tab_view.ts).
  whoInfo: WhoRosterInfo | null;
  whoRequest(filter: string): void;
  // realm-scoped username typeahead for friend/ignore/guild search. Resolves []
  // only when no character matches; a search that could not run (rate limit,
  // network, auth) REJECTS, so callers never report a failure as "no such player".
  // Offline there is no realm to search, so the Sim always resolves [].
  searchCharacters(query: string): Promise<CharacterSearchResult[]>;
  // public profile for any character on the realm, by name. Lets the player menu
  // show info for someone you have only seen in chat and who is nowhere near
  // your ~120yd interest scope (so there is no entity to read locally).
  // Resolves to null offline, and when the name does not exist.
  characterProfile(name: string): Promise<CharacterProfile | null>;
  // Operator-set account flair (cosmetic): the AI-operated mark and an official
  // streamer's platform links, for the [AI] chat tag and the player menu's stream
  // links. Resolves by NAME (not pid) because chat reaches you from players far
  // outside your interest scope, where no entity exists. Null offline and for an
  // unknown or unflagged name. A pure LOCAL read (the flair rides the entity wire
  // and the chat event), so unlike characterProfile it is synchronous.
  accountFlair(name: string): PlayerFlair | null;
}
