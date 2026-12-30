// Pure, host-agnostic core for the Social panel (#social-window): friends,
// guild, ignore, and raid tabs. It owns the two DOM-free decisions the panel
// makes: (1) the structural signature that tells the per-frame loop whether the
// panel must be fully rebuilt (tab / online / guild-membership / raid-roster
// change) versus refreshed in place, and (2) the per-tab row view models (which
// rows, each row's status-dot kind, link-vs-plain name, and which guild/raid
// action buttons are allowed). i18n + DOM live in social_window; this returns
// keyed (not localized) labels so the marking + permission rules are unit-tested
// in Node, mirroring the vendor/talents pure cores.
//
// DOM/Three-free and i18n-free (registered in tests/architecture.test.ts
// UI_PURE_CORES); world types are imported type-only from world_api so the same
// model is derived from a Sim and a ClientWorld mirror.

import {
  guildBankNextLevelSlots,
  guildLevelAccountsRequired,
  guildLevelForPages,
} from '../sim/guild_level';
import {
  GUILD_RANK_LEADER_ID,
  guildRankCan,
  guildRankCanRemove,
  guildRankDemoteTo,
  guildRankPromoteTo,
} from '../sim/guild_ranks';
import { GUILD_ROSTER_BASE_MEMBERS, GUILD_ROSTER_PAGE_SEATS } from '../sim/guild_roster';
import type {
  FriendInfo,
  GuildMemberInfo,
  GuildPledgeSettings,
  MyPledgeInfo,
  PartyInfo,
  PartyMemberInfo,
  SocialInfo,
} from '../world_api';
import {
  type GuildRankLabel,
  guildLadder,
  guildRankLabel,
  viewerGuildCan,
} from './guild_ranks_view';

export type SocialTab =
  | 'friends'
  | 'guild'
  | 'ranks'
  | 'who'
  | 'pledges'
  | 'ignore'
  | 'block'
  | 'raid';

/** Structural identity of the panel: which tab, online or not, and the guild
 *  membership/rank plus whether that rank may recruit (which changes the
 *  footer's invite row AND the recruiters-only Pledges tab; a ladder edit can
 *  flip it without the rank id moving)
 *  plus the open-pledge count (the Pledges tab label carries it), the roster
 *  cap and next page price (the footer's buy button is rendered from them, so
 *  a bought page must rebuild it or it keeps advertising the old price), and
 *  the raid roster shape. Content within a tab (a friend's zone, a member's
 *  hp) does NOT count, so it refreshes in place rather than triggering a full
 *  rebuild. */
export function socialStructSig(
  tab: SocialTab,
  social: SocialInfo | null,
  party: PartyInfo | null,
): string {
  const g = social?.guild ?? null;
  const raidSig = party
    ? `${party.raid ? 1 : 0}:${party.leader}:${party.members.map((m) => `${m.pid}.${m.group}`).join(',')}`
    : 'solo';
  const rosterSig = `${g?.memberCap ?? 0}:${g?.nextRosterPrice ?? 'none'}`;
  const recruit = viewerGuildCan(g, 'invite') ? 1 : 0;
  return `${tab}|${social !== null}|${g?.id ?? 0}|${g?.rank ?? ''}:${recruit}|${g?.pledges?.length ?? 0}|${rosterSig}|${raidSig}|${social?.presenceMode ?? ''}`;
}

/** The status dot kind for a presence row: 'off' when offline, otherwise the
 *  presence status ('online' when none is reported). */
export function socialDot(online: boolean, status: string | undefined): string {
  return online ? (status ?? 'online') : 'off';
}

export interface FriendRow {
  tier?: 'bound';
  name: string;
  cls: string;
  level: number;
  online: boolean;
  /** Status dot kind: 'off' | 'online' | 'combat' | 'dungeon' | 'dead' | 'afk'. */
  dot: string;
  status: string | undefined;
  zone: string | undefined;
  /** The selected Book of Deeds title as a DEED ID (null untitled); the
   *  painter localizes through deed_i18n.ts and hides on ''. */
  activeTitle: string | null;
}

/** Friends-tab rows in source order. */
export function friendRows(social: SocialInfo | null): FriendRow[] {
  const friends = social?.friends ?? [];
  return friends.map((f: FriendInfo) => ({
    ...(f.tier === 'bound' ? { tier: f.tier } : {}),
    name: f.name,
    cls: f.cls,
    level: f.level,
    online: f.online,
    dot: socialDot(f.online, f.status),
    status: f.status,
    zone: f.zone,
    activeTitle: f.activeTitle ?? null,
  }));
}

export interface IgnoreRow {
  name: string;
}

/** Blocked-tab rows in source order: the BLOCKED list (the heavy tier). */
export function blockRows(social: SocialInfo | null): IgnoreRow[] {
  const blocks = social?.blocks ?? [];
  return blocks.map((b) => ({ name: b.name }));
}

export function socialPageControls(social: SocialInfo | null, kind: 'friend' | 'block') {
  const cursor = kind === 'friend' ? social?.friendsCursor : social?.blocksCursor;
  const next = kind === 'friend' ? social?.friendsNextCursor : social?.blocksNextCursor;
  return {
    first: typeof cursor === 'number' && cursor > 0,
    next: typeof next === 'number' && Number.isSafeInteger(next) && next > 0 ? next : null,
  };
}

/** Blocked-tab rows in source order: the IGNORED list (chat-only, the light tier). */
export function ignoreRows(social: SocialInfo | null): IgnoreRow[] {
  const ignores = social?.ignores ?? [];
  return ignores.map((i) => ({ name: i.name }));
}

export interface GuildRow {
  name: string;
  cls: string;
  level: number;
  online: boolean;
  dot: string;
  status: string | undefined;
  zone: string | undefined;
  /** ISO-8601 timestamp of the member's last world entry, or null if unknown.
   *  The painter formats it (relative/date) and localizes; the core just
   *  passes it through. */
  lastLogin: string | null;
  /** Epoch-ms timestamp of when the member joined the guild, or null if
   *  unknown. The painter derives the tenure badge from it (tenureTier);
   *  the core just passes it through. */
  joinedAt: number | null;
  /** The selected Book of Deeds title as a DEED ID (null untitled), as on
   *  FriendRow. */
  activeTitle: string | null;
  /** This member's rank id on the guild's ladder. */
  rank: string;
  /** The rank's keyed display label (the painter localizes). */
  rankLabel: GuildRankLabel;
  /** True when this row is the viewing player. */
  self: boolean;
  /** Whisper button is shown (online + not self). */
  canWhisper: boolean;
  /** Hand over leadership (viewer is leader, target is not self). */
  canTransfer: boolean;
  /** Promote one rank up (the viewer's rank holds 'promote', the target sits
   *  strictly below it, and the next rank is still below the viewer; never to
   *  Guild Master, which is a transfer). promoteLabel names that next rank. */
  canPromote: boolean;
  promoteLabel: GuildRankLabel | null;
  /** Demote one rank down (same reach rule; never below the joining rank).
   *  demoteLabel names that next rank. */
  canDemote: boolean;
  demoteLabel: GuildRankLabel | null;
  /** Remove from guild: the viewer's rank holds 'remove' and the target sits
   *  strictly below it (so never self, the leader, or an equal rank). */
  canKick: boolean;
}

export interface GuildView {
  /** Null when the viewer has no guild (the tab shows the empty state). */
  guild: {
    name: string;
    rank: string;
    /** The viewer's own rank label (the guild head line). */
    rankLabel: GuildRankLabel;
    /** The viewer's rank may invite (the footer's invite row). */
    canInvite: boolean;
    memberCount: number;
    /** The guild billboard message ('' when unset) and its setter's display
     *  name ('' when unset). The painter escapes the text; never linkified. */
    motd: string;
    motdSetBy: string;
    /** True iff the viewer's rank holds the 'motd' permission (the Guild
     *  Master and officers on the default ladder); UX only, the server
     *  enforces the real gate. */
    canEditMotd: boolean;
    /** The guild's lifetime-XP colour tier (guildTierForLifetimeXp, mirrored
     *  from the server): styles the guild-head name, matching the nameplate
     *  ladder and the guild board. */
    tier: number;
    /** Roster expansion (docs/prd/guild-roster-expansion.md): the seats the
     *  guild may fill, the copper price of the next 20-seat page (null once
     *  the ladder is complete), and whether the viewer may buy it (leader
     *  only, and only while a page is left). UX only: the server re-prices
     *  from the guild row and refuses everyone else. A mirror from an older
     *  server carries neither field and falls back to the base roster. */
    memberCap: number;
    nextRosterPrice: number | null;
    canExpandRoster: boolean;
    rows: GuildRow[];
  } | null;
}

/** Guild-tab view: the header (name + viewer rank + count) and per-member rows
 *  with each action button's permission resolved against the viewer's rank on
 *  the guild's ladder (src/sim/guild_ranks.ts, the rules the server enforces). */
export function guildView(social: SocialInfo | null, myName: string): GuildView {
  const guild = social?.guild ?? null;
  if (!guild) return { guild: null };
  const ladder = guildLadder(guild);
  const me = guild.rank;
  const rows = guild.members.map((m: GuildMemberInfo) => {
    const self = m.name === myName;
    const promoteTo = self ? null : guildRankPromoteTo(ladder, me, m.rank);
    const demoteTo = self ? null : guildRankDemoteTo(ladder, me, m.rank);
    return {
      name: m.name,
      cls: m.cls,
      level: m.level,
      online: m.online,
      dot: socialDot(m.online, m.status),
      status: m.status,
      zone: m.zone,
      lastLogin: m.lastLogin ?? null,
      joinedAt: m.joinedAt ?? null,
      activeTitle: m.activeTitle ?? null,
      rank: m.rank,
      rankLabel: guildRankLabel(ladder, m.rank),
      self,
      canWhisper: m.online && !self,
      canTransfer: !self && me === GUILD_RANK_LEADER_ID,
      canPromote: promoteTo !== null,
      promoteLabel: promoteTo === null ? null : guildRankLabel(ladder, promoteTo),
      canDemote: demoteTo !== null,
      demoteLabel: demoteTo === null ? null : guildRankLabel(ladder, demoteTo),
      canKick: !self && guildRankCanRemove(ladder, me, m.rank),
    };
  });
  return {
    guild: {
      name: guild.name,
      rank: me,
      rankLabel: guildRankLabel(ladder, me),
      canInvite: guildRankCan(ladder, me, 'invite'),
      memberCount: guild.members.length,
      motd: guild.motd ?? '',
      motdSetBy: guild.motdSetBy ?? '',
      canEditMotd: guildRankCan(ladder, me, 'motd'),
      tier: guild.tier ?? 0,
      ...rosterOf(guild),
      rows,
    },
  };
}

/** Roster expansion (docs/prd/guild-roster-expansion.md), as the Guild tab
 *  footer and its buy prompt read it: the guild's seat cap, the copper price
 *  of the next page (null once the ladder is complete), and whether the
 *  viewer may buy it (leader only, and only while a page is left). UX only:
 *  the server re-prices from the guild row and refuses everyone else. */
export interface GuildRosterView {
  memberCap: number;
  nextRosterPrice: number | null;
  canExpandRoster: boolean;
  /** The guild's level (src/sim/guild_level.ts): one plus its bought pages. */
  level: number;
  /** Different player accounts the guild needs before the next page. */
  accountsNeeded: number;
  /** Guild bank slots at the next level, or null when the next level adds none. */
  nextBankSlots: number | null;
}

/** The roster view WITHOUT the per-member rows guildView also maps: the
 *  footer and the click handler only need these three facts, and a 1,000-seat
 *  roster makes the row mapping the expensive half of a rebuild. Null for a
 *  guildless viewer. A mirror from an older server carries neither roster
 *  field and falls back to the base roster with nothing to buy. */
export function guildRosterView(social: SocialInfo | null): GuildRosterView | null {
  const guild = social?.guild ?? null;
  return guild ? rosterOf(guild) : null;
}

function rosterOf(guild: NonNullable<SocialInfo['guild']>): GuildRosterView {
  const nextRosterPrice = guild.nextRosterPrice ?? null;
  const memberCap = guild.memberCap ?? GUILD_ROSTER_BASE_MEMBERS;
  // The pages the cap was built from: the server sends the cap, never the
  // count, and the cap is base seats plus whole pages by construction.
  const pages = Math.max(
    0,
    Math.round((memberCap - GUILD_ROSTER_BASE_MEMBERS) / GUILD_ROSTER_PAGE_SEATS),
  );
  const level = guildLevelForPages(pages);
  return {
    memberCap,
    nextRosterPrice,
    canExpandRoster: guild.rank === 'leader' && nextRosterPrice !== null,
    level,
    accountsNeeded: guildLevelAccountsRequired(pages),
    nextBankSlots: guildBankNextLevelSlots(level),
  };
}

// ---- guild pledge board (docs/prd/guild-pledge-board.md) -------------------

/** One open pledge on the officer dashboard. */
export interface PledgeRow {
  name: string;
  cls: string;
  level: number;
  /** Epoch ms of when the pledge was made; the painter formats the date. */
  sinceMs: number;
}

/** The officer Pledges tab's view: the recruiting settings editor plus the
 *  open pledges awaiting a decision. */
export interface PledgePanelView {
  settings: GuildPledgeSettings;
  rows: PledgeRow[];
}

/**
 * The Pledges tab (settings editor + accept/reject rows) exists only for ranks
 * that may recruit (the 'invite' permission: the Guild Master and officers on
 * the default ladder): null hides the tab entirely (other ranks and the
 * unguilded never see it; the server enforces the real gate, and only sends
 * the pledge list to recruiters anyway). Rows keep the server's order (oldest
 * pledge first).
 */
export function pledgePanelView(social: SocialInfo | null): PledgePanelView | null {
  const guild = social?.guild ?? null;
  if (!guild || !viewerGuildCan(guild, 'invite')) return null;
  return {
    settings: guild.pledgeSettings ?? {
      enabled: true,
      minLevel: 1,
      note: '',
      newPlayerFriendly: false,
    },
    rows: (guild.pledges ?? []).map((p) => ({
      name: p.name,
      cls: p.cls,
      level: p.level,
      sinceMs: p.sinceMs,
    })),
  };
}

/** The unguilded viewer's own standing pledge (shown on the guild tab's empty
 *  state, with the withdraw action); null when guilded or not pledged. */
export function myPledgeView(social: SocialInfo | null): MyPledgeInfo | null {
  if (!social || social.guild) return null;
  return social.myPledge ?? null;
}

/** Membership under 7 days marks a member a "recruit". */
export const TENURE_RECRUIT_MS = 7 * 24 * 60 * 60 * 1000;
/** Membership of 30 days or more marks a member "veteran". */
export const TENURE_VETERAN_MS = 30 * 24 * 60 * 60 * 1000;

export type TenureTier = 'recruit' | 'veteran';

/**
 * Guild-roster tenure tier from the member's joinedAt (epoch ms) and the
 * caller's clock: under 7 days is 'recruit', 30 days or more is 'veteran', in
 * between (and unknown joinedAt) is no tier (guildDisplayedRole renders the
 * plain member role then). A joinedAt in the future (clock skew) lands in the
 * 'recruit' arm by construction. Returns a keyed tier, never display text: the
 * painter localizes. Cosmetic-only by design: the tier is derived from the
 * viewer's own clock and only styles the viewer's roster, so it must never
 * gate a permission or any gameplay outcome; if tenure ever becomes
 * gameplay-relevant, compute it server-side first.
 */
export function tenureTier(joinedAt: number | null, now: number): TenureTier | null {
  if (joinedAt === null) return null;
  const tenureMs = now - joinedAt;
  if (tenureMs < TENURE_RECRUIT_MS) return 'recruit';
  if (tenureMs >= TENURE_VETERAN_MS) return 'veteran';
  return null;
}

/** The one role chip a guild-roster row displays: a rank label, or a
 *  tenure-derived role for a plain member. */
export type GuildRosterChip =
  | { kind: 'rank'; label: GuildRankLabel }
  | { kind: 'tenure'; tier: TenureTier };

/**
 * Resolve the ONE role chip a guild-roster row shows (one chip per row, by
 * design): every rank above the joining one, and a joining rank the guild
 * titled itself, displays its rank label and never a tenure label; a member
 * of the UNTITLED joining rank displays the tenure tier AS the role
 * ('recruit' under 7 days, 'veteran' at 30 days or more) and the plain
 * member label in between or when joinedAt is unknown (a null tier).
 * DISPLAY-ONLY: the underlying rank, every permission computation, and the
 * roster sort are untouched; this only picks the chip's keyed label, which
 * the painter localizes.
 */
export function guildRosterChip(label: GuildRankLabel, tier: TenureTier | null): GuildRosterChip {
  if (tier && label.kind === 'default' && label.rank === 'member') return { kind: 'tenure', tier };
  return { kind: 'rank', label };
}

export type GuildRosterGroup = 'online' | 'offline';

/** A guild-roster render item for the grouped view: either a group HEADER carrying
 *  the group's member count, or a single MEMBER row. */
export type GuildRosterItem =
  | { kind: 'header'; group: GuildRosterGroup; count: number }
  | { kind: 'member'; row: GuildRow };

/**
 * Group a guild roster online-first: an "online" header (+ count) over the online
 * members, then an "offline" header (+ count) over the offline members. Preserves
 * the source order within each group (guildView's secondary sort). Empty groups emit
 * NO header (never an empty "Offline (0)"), so an all-online or all-offline roster
 * renders exactly one group. `hideOffline` drops the offline header AND its rows
 * entirely (the online header's count still reflects the real online membership, since
 * the filter only suppresses the offline group's rendering). A DOM-free, i18n-free
 * pure projection: the painter localizes each header and formats the count.
 */
export function guildRosterItems(rows: GuildRow[], hideOffline: boolean): GuildRosterItem[] {
  const online = rows.filter((r) => r.online);
  const offline = rows.filter((r) => !r.online);
  const items: GuildRosterItem[] = [];
  if (online.length > 0) {
    items.push({ kind: 'header', group: 'online', count: online.length });
    for (const row of online) items.push({ kind: 'member', row });
  }
  if (!hideOffline && offline.length > 0) {
    items.push({ kind: 'header', group: 'offline', count: offline.length });
    for (const row of offline) items.push({ kind: 'member', row });
  }
  return items;
}

export interface RaidMemberRow {
  pid: number;
  name: string;
  cls: PartyMemberInfo['cls'];
  level: number;
  /** Health percent, rounded, 0..100 (mhp floored to 1 to avoid divide-by-0). */
  hpPct: number;
  /** True when this member leads the raid. */
  isLead: boolean;
  /** Group to move this member to, or null when no move button is shown
   *  (viewer not leader, or the other group is full at 5). */
  moveTo: 1 | 2 | null;
}

export interface RaidGroupView {
  group: 1 | 2;
  count: number;
  members: RaidMemberRow[];
}

export interface RaidView {
  /** True when the party is a raid (the two-group layout is shown). */
  raid: boolean;
  /** When not a raid: whether the viewer (leader of a 5+ party) may convert. */
  canConvert: boolean;
  /** When a raid: whether the viewer (leader of a <=5 raid) may fold it back into
   *  a normal party. Raid groups cannot enter standard instances, so a small raid
   *  can un-convert; a larger one must shed members first. */
  canUnconvert: boolean;
  /** Present only when raid is true. */
  groups: [RaidGroupView, RaidGroupView] | null;
}

/** Raid-tab view: when not a raid, a flag for the convert action; when a raid,
 *  the two groups with each member's hp percent and move-target eligibility,
 *  plus whether the leader may un-convert a small raid. */
export function raidView(party: PartyInfo | null, myPid: number): RaidView {
  if (!party?.raid) {
    const canConvert = !!party && party.leader === myPid && party.members.length >= 5;
    return { raid: false, canConvert, canUnconvert: false, groups: null };
  }
  const leader = party.leader === myPid;
  const byGroup: Record<1 | 2, PartyMemberInfo[]> = {
    1: party.members.filter((m) => m.group === 1),
    2: party.members.filter((m) => m.group === 2),
  };
  const buildGroup = (group: 1 | 2): RaidGroupView => {
    const otherGroup: 1 | 2 = group === 1 ? 2 : 1;
    const otherFull = byGroup[otherGroup].length >= 5;
    const members = byGroup[group].map((m) => ({
      pid: m.pid,
      name: m.name,
      cls: m.cls,
      level: m.level,
      hpPct: Math.round((m.hp / Math.max(1, m.mhp)) * 100),
      isLead: m.pid === party.leader,
      moveTo: leader && !otherFull ? otherGroup : null,
    }));
    return { group, count: byGroup[group].length, members };
  };
  const canUnconvert = leader && party.members.length <= 5;
  return { raid: true, canConvert: false, canUnconvert, groups: [buildGroup(1), buildGroup(2)] };
}
