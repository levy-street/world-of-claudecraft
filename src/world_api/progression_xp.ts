import type {
  DevLeaderboardPage,
  GuildLeaderboardPage,
  GuildRosterInfo,
  LeaderboardPage,
  RaidLeaderboardPage,
} from '../sim/leaderboard_page';

export type { GuildRosterEntry, GuildRosterInfo } from '../sim/leaderboard_page';

import type { GuildBoardCategory } from '../sim/guild_board_category';
import type { RaidBoardKind } from '../sim/raid_board';
import type { PlayerClass } from '../sim/types';

export type { GuildBoardCategory } from '../sim/guild_board_category';
export type { RaidBoardKind } from '../sim/raid_board';

// One officer-plus member the server saw ONLINE when it served the board row
// (docs/prd/guild-pledge-board.md, "Officers online"): the Guild Master first,
// then officers, each tier by name. Names are the same public roster names the
// drill-in shows; no ids, no positions.
export interface GuildBoardOfficer {
  name: string;
  rank: 'leader' | 'officer';
}

// One ranked row of the lifetime-XP leaderboard (Max-Level XP Overflow). Always
// computed server-side; the client only displays it.
export interface LeaderboardEntry {
  rank: number;
  name: string;
  cls: PlayerClass;
  level: number;
  virtualLevel: number;
  lifetimeXp: number;
  prestigeRank: number;
  // The character's selected Book of Deeds title: a deed id the client
  // localizes through deed_i18n.ts (never display text), null when untitled
  // (the DeedsLeaderboardEntry shape).
  title: string | null;
  // The character's guild display name, shown beside the name in the `<Guild>`
  // treatment the nameplate already uses. Absent when unguilded (guilds live only
  // in the server social DB, so the offline Sim resolves it from the entity's
  // passive display field, which stays '' offline).
  guild?: string;
  realm?: string; // present on the global (cross-realm) home-page board
}

// One ranked row of the GUILD high-score board. A guild's score is the SUM of
// every member's lifetimeXp; memberCount and topLevel are shown alongside. Like
// LeaderboardEntry it is always computed server-side (guilds live only in the
// server social DB, never in the deterministic sim), so the offline Sim ranks no
// guilds and the client only displays what the server ranked.
export interface GuildLeaderboardEntry {
  rank: number;
  name: string;
  memberCount: number;
  totalLifetimeXp: number;
  topLevel: number;
  realm?: string; // present on the global (cross-realm) board
  // Guild pledge board (docs/prd/guild-pledge-board.md): the recruiting status
  // the Guild Master sets. pledgesOpen absent means the server predates the
  // pledge board, so the client shows NO pledge affordances at all (never a
  // guessed default). The note is the Master's free-text recruiting line
  // ('' omitted from the wire); minLevel 1 means no floor.
  pledgesOpen?: boolean;
  pledgeMinLevel?: number;
  pledgeNote?: string;
  // Guild board categories (src/sim/guild_board_category.ts): the guild opted
  // into the new-player-friendly listing. Absent means opted out, so a
  // pre-category server's rows read as plain guilds.
  newPlayerFriendly?: boolean;
  // Officer presence, resolved LIVE against this realm's sessions at serve
  // time (never cached with the ranking): absent when no Guild Master or
  // officer is online, or on the cross-realm board, which cannot see other
  // realms' sessions.
  onlineOfficers?: GuildBoardOfficer[];
}

// One ranked row of the DEVELOPER high-score board: contributors ranked by how
// many pull requests they have had MERGED into the open-source repo. Sourced
// from GitHub's pulls API (cached server-side), the same for every realm, so
// the offline Sim ranks none (empty page) and the client only displays what
// the server ranked. `devTier` is the rung the merged-PR count earns (1-5).
export interface DevLeaderboardEntry {
  rank: number;
  login: string;
  mergedPrs: number;
  devTier: number;
}

// One ranked row of the RAID board: a character (kind 'players') or a guild
// (kind 'guilds', the sum over its current members) ranked by weighted raid
// boss kills (src/sim/raid_board.ts: a heroic kill counts RAID_HEROIC_WEIGHT
// normal ones). Always computed server-side from the persisted Book of Deeds
// clear record; the client only displays it.
export interface RaidLeaderboardEntry {
  rank: number;
  /** The character name, or the guild name on the guilds board. */
  name: string;
  /** normalClears + RAID_HEROIC_WEIGHT * heroicClears, the ranked number. */
  score: number;
  normalClears: number;
  heroicClears: number;
  /** Players board only: the character's class, level, and guild tag
   *  (omitted when unguilded). */
  cls?: PlayerClass;
  level?: number;
  guild?: string;
  /** Guilds board only: the eligible members the sum covers. */
  memberCount?: number;
  realm?: string; // present on the global (cross-realm) board
}

export interface IWorldProgressionXp {
  xp: number;
  // Post-cap progression (Max-Level XP Overflow). All server-authoritative;
  // the client renders these as-is and derives virtual level from lifetimeXp.
  lifetimeXp: number;
  prestigeRank: number;
  unlockedMilestones: string[];
  // Classic Rested XP pool (inn-rested kill-XP bonus); 0 when not rested.
  restedXp: number;
  // True while the player stands in a rest area (an inn, the Mirefen tavern, the
  // harbormaster's house) out of combat: the classic "Resting" state that fills the
  // rested pool (src/sim/progression/xp.ts isResting). Both worlds derive it from the
  // player's own position and combat flag, so it needs no wire field.
  readonly resting: boolean;
  // Lifetime played time in seconds for the SELF character (the same running
  // total the /playtime chat command reports and the save persists). The
  // offline Sim derives it live from the sim clock; the online ClientWorld
  // mirrors the server's self wire, which quantizes to whole minutes so the
  // delta gate ships it about once a minute instead of every tick. Display
  // only (the character sheet's Time Played line); no gameplay reads it.
  playtimeSeconds: number;
  // Flat per-craft skill tracking (#1126): one independent, additive-only skill
  // value for each of the ten crafts on the professions ring, keyed by craft id
  // (see src/sim/content/professions.ts and src/sim/professions/wheel.ts). No
  // conserved-mass economy yet, so this is a plain read of the persisted counters.
  craftSkills: Record<string, number>;
  // Gathering profession proficiency (Mining/Logging/Herbalism), keyed by
  // profession id. Independent, additive counters: gaining one never changes
  // another. Minimal read stub for issue #1119; reconcile with issue #1164
  // (a broader professions facet) once that lands.
  gatheringProficiency: Record<string, number>;
  // Post-cap progression: the realm-scoped lifetime-XP leaderboard, and the
  // opt-in cosmetic prestige action. Paged server-side (a realm can hold far
  // more than one page of max-level players); page is 0-based.
  leaderboard(page?: number, pageSize?: number): Promise<LeaderboardPage>;
  // The realm-scoped guild high-score board (guilds ranked by summed member
  // lifetime XP), paged server-side the same way as the player board. Guilds are
  // a server-only social system, so the offline Sim resolves an empty page.
  // `category` narrows the board to guilds wearing that opt-in tag (the
  // server filters its cached ranking BEFORE paging, so pages stay full and
  // the total counts only matching guilds); null is the whole board.
  guildLeaderboard(
    page?: number,
    pageSize?: number,
    category?: GuildBoardCategory | null,
  ): Promise<GuildLeaderboardPage>;
  /** The public roster drill-in behind the signpost guild board: the Guild
   *  Master, then officers, then members, each rank tier ranked by lifetime
   *  XP. Guilds are online-only, so the offline Sim resolves null, and null
   *  also answers an unknown guild (both render the localized empty state).
   *  ClientWorld fetches the cached server read and REJECTS on a transport
   *  failure or malformed body, so the window can show its retry state
   *  instead of misreading a dead server as an empty board. */
  guildRoster(name: string): Promise<GuildRosterInfo | null>;
  // The developer high-score board (contributors ranked by merged PRs), sourced
  // from the repo's GitHub pulls API and paged the same way. The same data for
  // every realm; the offline Sim resolves an empty page.
  devLeaderboard(page?: number, pageSize?: number): Promise<DevLeaderboardPage>;
  // The realm-scoped raid board: characters, or guilds (summed over current
  // members), ranked by weighted raid boss kills, paged server-side the same
  // way. Ranked from the server's character table, so the offline Sim
  // resolves an empty page of the requested kind.
  raidLeaderboard(
    kind: RaidBoardKind,
    page?: number,
    pageSize?: number,
  ): Promise<RaidLeaderboardPage>;
  prestige(): void;
}
