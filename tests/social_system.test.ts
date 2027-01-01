import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuildPledgeSettingsInput } from '../server/guild_pledge_settings_cmd';
import { resolveRealm } from '../server/realm';
import {
  type CharInfo,
  type CharRef,
  type GuildEventRow,
  type GuildRank,
  type GuildRosterPurchase,
  PLEDGE_REPLEDGE_COOLDOWN_MS,
  type Presence,
  type SocialDb,
  type SocialEvent,
  SocialService,
  type SocialTransport,
  validateGuildName,
} from '../server/social';
import type { ChatSenderFlair } from '../src/sim/account_flair';
import { GUILD_BANK_RIGHTS, type GuildBankRight } from '../src/sim/guild_bank_rights';
import {
  defaultGuildRankLadder,
  type GuildRankDef,
  resolveGuildRankLadder,
} from '../src/sim/guild_ranks';
import {
  GUILD_ROSTER_BASE_MEMBERS,
  GUILD_ROSTER_MAX_MEMBERS,
  GUILD_ROSTER_MAX_PAGES,
  GUILD_ROSTER_PAGE_PRICES,
  guildRosterCap,
} from '../src/sim/guild_roster';
import type { SimEvent } from '../src/sim/types';
import type { GuildPledgeSettings } from '../src/world_api/social_graph';

// ---------------------------------------------------------------------------
// In-memory fakes — let us exercise the full SocialService logic (friends,
// ignore, guilds, presence, chat routing) without Postgres or sockets.
// ---------------------------------------------------------------------------

class FakeDb implements SocialDb {
  private chars = new Map<number, CharInfo & { activeTitle: string | null }>();
  // guild pledges (docs/prd/guild-pledge-board.md)
  pledges = new Map<number, { guildId: number; sinceMs: number }>();
  pledgeSettingsByGuild = new Map<number, GuildPledgeSettings>();
  ladder = new Map<string, { rejectCount: number; rejectedAtMs: number }>();
  accountOf = new Map<number, number>();
  guildXpTotals = new Map<number, number>();
  // guild roster expansion (docs/prd/guild-roster-expansion.md): pages bought
  rosterPages = new Map<number, number>();
  // guild custom ranks (docs/prd/guild-custom-ranks.md): the stored ladder
  // (absent = NULL = the default ladder, like the guilds.ranks column)
  ladders = new Map<number, GuildRankDef[]>();

  async guildRanks(guildId: number): Promise<GuildRankDef[]> {
    return resolveGuildRankLadder(this.ladders.get(guildId) ?? null);
  }
  async setGuildRankLadder(
    guildId: number,
    leaderCharId: number,
    ladder: readonly GuildRankDef[],
  ): Promise<boolean> {
    // Mirrors the real compare-and-set: the caller must STILL lead this guild,
    // and holders of a dropped rank fall back to the joining rank in the same
    // write.
    const leader = this.members.get(leaderCharId);
    if (!leader || leader.guildId !== guildId || leader.rank !== 'leader') return false;
    this.ladders.set(
      guildId,
      ladder.map((r) => ({ ...r, perms: [...r.perms] })),
    );
    const kept = new Set(ladder.map((r) => r.id));
    for (const m of this.members.values()) {
      if (m.guildId === guildId && !kept.has(m.rank)) m.rank = 'member';
    }
    return true;
  }

  async guildByName(name: string): Promise<{ id: number; name: string } | null> {
    for (const [id, gname] of this.guilds) {
      if (gname.toLowerCase() === name.toLowerCase()) return { id, name: gname };
    }
    return null;
  }
  async guildPledgeSettings(guildId: number): Promise<GuildPledgeSettings> {
    return (
      this.pledgeSettingsByGuild.get(guildId) ?? {
        enabled: true,
        minLevel: 1,
        note: '',
        newPlayerFriendly: false,
      }
    );
  }
  async setGuildPledgeSettings(guildId: number, settings: GuildPledgeSettingsInput) {
    // The Postgres store merges an absent flag inside its UPDATE (COALESCE);
    // the fake does the same over its stored row.
    const current = await this.guildPledgeSettings(guildId);
    this.pledgeSettingsByGuild.set(guildId, {
      ...settings,
      newPlayerFriendly: settings.newPlayerFriendly ?? current.newPlayerFriendly,
    });
  }
  async guildPledges(guildId: number) {
    const rows: (CharInfo & { sinceMs: number })[] = [];
    for (const [charId, p] of this.pledges) {
      if (p.guildId !== guildId) continue;
      const c = this.chars.get(charId);
      if (c) rows.push({ ...c, sinceMs: p.sinceMs });
    }
    return rows;
  }
  async pledgeOf(charId: number) {
    const p = this.pledges.get(charId);
    if (!p) return null;
    return { guildId: p.guildId, guildName: this.guilds.get(p.guildId) ?? '', sinceMs: p.sinceMs };
  }
  async upsertPledge(charId: number, guildId: number) {
    this.pledges.set(charId, { guildId, sinceMs: 0 });
  }
  async deletePledge(charId: number) {
    this.pledges.delete(charId);
  }
  pledgeCooldowns = new Map<number, number>();
  cooldownClock = () => 0;
  async lastPledgeAtMs(charId: number) {
    return this.pledgeCooldowns.get(charId) ?? null;
  }
  async touchPledgeCooldown(charId: number) {
    this.pledgeCooldowns.set(charId, this.cooldownClock());
  }
  async accountIdForCharacter(charId: number) {
    return this.accountOf.get(charId) ?? charId + 1000;
  }
  async pledgeLadder(guildId: number, accountId: number) {
    return this.ladder.get(`${guildId}:${accountId}`) ?? null;
  }
  async bumpPledgeLadder(guildId: number, accountId: number) {
    const key = `${guildId}:${accountId}`;
    const prior = this.ladder.get(key);
    const next = { rejectCount: (prior?.rejectCount ?? 0) + 1, rejectedAtMs: this.nowMs };
    this.ladder.set(key, next);
    return next.rejectCount;
  }
  async wipePledgeLadder(guildId: number, accountId: number) {
    this.ladder.delete(`${guildId}:${accountId}`);
  }
  async guildLifetimeXpTotal(guildId: number) {
    return this.guildXpTotals.get(guildId) ?? 0;
  }
  /** The fake clock bumpPledgeLadder stamps rejections with (tests advance it). */
  nowMs = 1_000_000;
  private friends = new Map<number, Set<number>>();
  blocks = new Map<number, Set<number>>();
  ignores = new Map<number, Set<number>>();
  private guilds = new Map<number, string>();
  private members = new Map<number, { guildId: number; rank: string }>();
  private nextGuildId = 1;

  addChar(id: number, name: string, cls = 'warrior', level = 10, realm = 'Claudemoon'): void {
    this.chars.set(id, { id, name, cls, level, realm, activeTitle: null });
  }

  // Test helper mirroring the state->>'activeTitle' column read (a deed id or null).
  setActiveTitle(id: number, deedId: string | null): void {
    const c = this.chars.get(id);
    if (c) c.activeTitle = deedId;
  }

  async findCharacterByName(name: string): Promise<CharInfo | null> {
    const trimmed = name.trim();
    const exact = [...this.chars.values()].find((c) => c.name === trimmed);
    if (exact) return exact;
    const ci = [...this.chars.values()].filter(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase(),
    );
    return ci.length === 1 ? ci[0] : null;
  }
  async getCharacter(id: number): Promise<CharInfo | null> {
    return this.chars.get(id) ?? null;
  }

  async addFriend(c: number, f: number): Promise<void> {
    (this.friends.get(c) ?? this.friends.set(c, new Set()).get(c)!).add(f);
  }
  async removeFriend(c: number, f: number): Promise<void> {
    this.friends.get(c)?.delete(f);
  }
  async listFriends(c: number): Promise<(CharInfo & { activeTitle: string | null })[]> {
    return [...(this.friends.get(c) ?? [])].map((id) => this.chars.get(id)!).filter(Boolean);
  }
  async whoFriended(c: number): Promise<number[]> {
    return [...this.friends.entries()].filter(([, set]) => set.has(c)).map(([id]) => id);
  }

  async addBlock(c: number, b: number): Promise<void> {
    (this.blocks.get(c) ?? this.blocks.set(c, new Set()).get(c)!).add(b);
  }
  async removeBlock(c: number, b: number): Promise<void> {
    this.blocks.get(c)?.delete(b);
  }
  async listBlocks(c: number): Promise<CharRef[]> {
    return [...(this.blocks.get(c) ?? [])].map((id) => {
      const ch = this.chars.get(id)!;
      return { id: ch.id, name: ch.name };
    });
  }
  async blockedIds(c: number): Promise<number[]> {
    return [...(this.blocks.get(c) ?? [])];
  }

  async addIgnore(c: number, m: number): Promise<void> {
    (this.ignores.get(c) ?? this.ignores.set(c, new Set()).get(c)!).add(m);
  }
  async removeIgnore(c: number, m: number): Promise<void> {
    this.ignores.get(c)?.delete(m);
  }
  async listIgnores(c: number): Promise<CharRef[]> {
    return [...(this.ignores.get(c) ?? [])].map((id) => {
      const ch = this.chars.get(id)!;
      return { id: ch.id, name: ch.name };
    });
  }
  async ignoredIds(c: number): Promise<number[]> {
    return [...(this.ignores.get(c) ?? [])];
  }

  async createGuildWithLeader(
    name: string,
    leaderId: number,
  ): Promise<{ guildId: number } | { error: 'name_taken' | 'already_in_guild' }> {
    if ([...this.guilds.values()].some((n) => n.toLowerCase() === name.toLowerCase()))
      return { error: 'name_taken' };
    if (this.members.has(leaderId)) return { error: 'already_in_guild' };
    const id = this.nextGuildId++;
    this.guilds.set(id, name);
    this.members.set(leaderId, { guildId: id, rank: 'leader' });
    // Mirrors the real transaction: founding a guild clears the founder's
    // standing pledge.
    this.pledges.delete(leaderId);
    return { guildId: id };
  }
  async deleteGuild(id: number): Promise<void> {
    this.guilds.delete(id);
    for (const [cid, m] of [...this.members]) if (m.guildId === id) this.members.delete(cid);
  }
  async guildMembership(c: number): Promise<{
    guildId: number;
    guildName: string;
    rank: string;
    rosterPages: number;
    ranks: GuildRankDef[];
  } | null> {
    const m = this.members.get(c);
    return m
      ? {
          guildId: m.guildId,
          guildName: this.guilds.get(m.guildId)!,
          rank: m.rank,
          rosterPages: this.rosterPages.get(m.guildId) ?? 0,
          ranks: await this.guildRanks(m.guildId),
        }
      : null;
  }
  /** Test helper: seat a character at an arbitrary rank id. */
  setRankRaw(c: number, rank: string): void {
    const m = this.members.get(c);
    if (m) m.rank = rank;
  }
  async buyGuildRosterPage(
    guildId: number,
    expectedPages: number,
    leaderCharId: number,
  ): Promise<'ok' | 'stale' | 'no_guild'> {
    if (!this.guilds.has(guildId)) return 'no_guild';
    // Mirrors the real compare-and-set: the floored count must still match,
    // the ladder must have a page left, and the buyer must STILL be leader.
    const pages = Math.max(0, this.rosterPages.get(guildId) ?? 0);
    const buyer = this.members.get(leaderCharId);
    if (pages !== expectedPages || pages >= GUILD_ROSTER_MAX_PAGES) return 'stale';
    if (!buyer || buyer.guildId !== guildId || buyer.rank !== 'leader') return 'stale';
    this.rosterPages.set(guildId, pages + 1);
    return 'ok';
  }
  async addGuildMemberAtomic(
    guildId: number,
    c: number,
    rank: string,
    requirePledge = false,
  ): Promise<'ok' | 'full' | 'already_member' | 'no_guild' | 'no_pledge'> {
    if (!this.guilds.has(guildId)) return 'no_guild';
    if (this.members.has(c)) return 'already_member';
    const count = [...this.members.values()].filter((m) => m.guildId === guildId).length;
    // Mirrors the real transaction: the cap is the guild's OWN (base seats
    // plus bought pages), read from the guild row, never caller-supplied.
    if (count >= guildRosterCap(this.rosterPages.get(guildId) ?? 0)) return 'full';
    // Mirrors the real transaction: the pledge is consumed with the seat, and
    // a missing pledge to THIS guild refuses the whole seat.
    if (requirePledge) {
      const p = this.pledges.get(c);
      if (!p || p.guildId !== guildId) return 'no_pledge';
      this.pledges.delete(c);
    }
    this.members.set(c, { guildId, rank });
    return 'ok';
  }
  async removeGuildMember(c: number, guildId: number): Promise<boolean> {
    // Mirrors the real predicate: a member who has since joined another guild
    // is not this guild's to remove.
    if (this.members.get(c)?.guildId !== guildId) return false;
    return this.members.delete(c);
  }
  async setGuildRank(c: number, guildId: number, rank: string): Promise<boolean> {
    // Mirrors the real predicate: character AND guild must both match, and the
    // caller learns whether a row actually moved (false = refused, stamp nothing).
    const m = this.members.get(c);
    if (!m || m.guildId !== guildId) return false;
    m.rank = rank;
    return true;
  }
  async transferGuildLeader(
    guildId: number,
    fromCharId: number,
    toCharId: number,
    stepDownRank: string,
  ): Promise<'ok' | 'not_leader' | 'not_member' | 'no_guild'> {
    if (!this.guilds.has(guildId)) return 'no_guild';
    const fromM = this.members.get(fromCharId);
    if (!fromM || fromM.guildId !== guildId || fromM.rank !== 'leader') return 'not_leader';
    const toM = this.members.get(toCharId);
    if (!toM || toM.guildId !== guildId) return 'not_member';
    toM.rank = 'leader';
    fromM.rank = stepDownRank;
    return 'ok';
  }
  private lastLogins = new Map<number, string>();
  setLastLogin(id: number, iso: string): void {
    this.lastLogins.set(id, iso);
  }
  // Epoch-ms guild-join stamps (guild_members.joined_at). Unstamped members
  // report null (the wire's defensive arm), never a fake epoch-0 "Veteran".
  private joinedAts = new Map<number, number>();
  setJoinedAt(id: number, epochMs: number): void {
    this.joinedAts.set(id, epochMs);
  }
  async guildAccountCount(guildId: number): Promise<number> {
    const accounts = new Set<number>();
    for (const [charId, m] of this.members) {
      if (m.guildId === guildId) accounts.add(await this.accountIdForCharacter(charId));
    }
    return accounts.size;
  }
  async guildMembers(guildId: number): Promise<
    (CharInfo & {
      rank: string;
      lastLogin: string | null;
      activeTitle: string | null;
      joinedAt: number | null;
    })[]
  > {
    return [...this.members.entries()]
      .filter(([, m]) => m.guildId === guildId)
      .map(([cid, m]) => ({
        ...this.chars.get(cid)!,
        rank: m.rank,
        lastLogin: this.lastLogins.get(cid) ?? null,
        joinedAt: this.joinedAts.get(cid) ?? null,
      }));
  }
  guildCount(): number {
    return this.guilds.size;
  } // test helper: detect orphaned guilds

  // guild billboard (motd)
  private motds = new Map<number, { motd: string; motdSetBy: string }>();
  async setGuildMotd(guildId: number, motd: string, setBy: string): Promise<void> {
    this.motds.set(guildId, { motd, motdSetBy: setBy });
  }
  async guildMotd(guildId: number): Promise<{ motd: string; motdSetBy: string }> {
    return this.motds.get(guildId) ?? { motd: '', motdSetBy: '' };
  }

  // guild calendar events
  private events = new Map<number, GuildEventRow & { guildId: number }>();
  private nextEventId = 1;
  async guildEvents(guildId: number, fromDay: string): Promise<GuildEventRow[]> {
    return [...this.events.values()]
      .filter((e) => e.guildId === guildId && e.day >= fromDay)
      .sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id)
      .map(({ guildId: _g, ...row }) => row);
  }
  async guildEventCount(guildId: number, fromDay: string): Promise<number> {
    return (await this.guildEvents(guildId, fromDay)).length;
  }
  async createGuildEvent(
    guildId: number,
    creatorId: number,
    day: string,
    hour: number | null,
    title: string,
    note: string,
  ): Promise<number> {
    const id = this.nextEventId++;
    const createdBy = this.chars.get(creatorId)?.name ?? '';
    this.events.set(id, { id, guildId, day, hour, title, note, createdBy });
    return id;
  }
  async deleteGuildEvent(eventId: number, guildId: number): Promise<boolean> {
    const e = this.events.get(eventId);
    if (!e || e.guildId !== guildId) return false;
    this.events.delete(eventId);
    return true;
  }
  async pruneGuildEvents(guildId: number, beforeDay: string): Promise<void> {
    for (const [id, e] of [...this.events]) {
      if (e.guildId === guildId && e.day < beforeDay) this.events.delete(id);
    }
  }
}

class FakeTransport implements SocialTransport {
  pledgeStamps: { characterId: number; pledgeGuild: string; guildTier: number }[] = [];
  applyPledge(characterId: number, pledgeGuild: string, guildTier: number): void {
    this.pledgeStamps.push({ characterId, pledgeGuild, guildTier });
  }
  online = new Set<number>();
  presence = new Map<number, Presence>();
  delivered = new Map<number, SocialEvent[]>();
  snapshotCount = new Map<number, number>();
  renamed: { id: number; guildId: number; oldName: string; newName: string }[] = [];
  blockSets = new Map<number, number[]>();
  ignoreSets = new Map<number, number[]>();
  // Roster expansion purse half (docs/prd/guild-roster-expansion.md): a
  // character with no purse entry is "offline" (nothing live to charge).
  purse = new Map<number, number>();
  refunds: { characterId: number; copper: number }[] = [];
  rosterExpansions: { characterId: number; guildId: number; pages: number; copper: number }[] = [];
  // The purchase seam, mirroring the real coordinator's arms
  // (server/guild_roster_transport.ts) over the in-memory purse and the fake
  // compare-and-set: a character with no purse entry has no live session,
  // a short purse is refunded and refused, a refusal from the write refunds,
  // and a landed page records the expansion the audit line would carry.
  async buyRosterPage(
    characterId: number,
    guildId: number,
    expectedPages: number,
    price: number,
  ): Promise<GuildRosterPurchase> {
    const have = this.purse.get(characterId);
    if (have === undefined) return { outcome: 'session_lost' };
    const took = Math.min(have, price);
    this.purse.set(characterId, have - took);
    if (took < price) {
      this.refundPurse(characterId, took);
      return { outcome: 'cannotAfford' };
    }
    let result: 'ok' | 'stale' | 'no_guild';
    try {
      result = await this.db.buyGuildRosterPage(guildId, expectedPages, characterId);
    } catch (error) {
      this.refundPurse(characterId, price);
      return { outcome: 'retry', error };
    }
    if (result !== 'ok') {
      this.refundPurse(characterId, price);
      return { outcome: result };
    }
    const pages = expectedPages + 1;
    this.rosterExpansions.push({ characterId, guildId, pages, copper: price });
    return { outcome: 'ok', pages };
  }
  private refundPurse(characterId: number, copper: number): void {
    this.refunds.push({ characterId, copper });
    this.purse.set(characterId, (this.purse.get(characterId) ?? 0) + copper);
  }

  constructor(private db: FakeDb) {}

  setOnline(id: number, p: Presence = { zone: 'Mirewood', status: 'online' }): void {
    this.online.add(id);
    this.presence.set(id, p);
  }
  setOffline(id: number): void {
    this.online.delete(id);
    this.presence.delete(id);
  }

  charCache = new Map<number, CharInfo>();
  byCharacterId(id: number) {
    const c = this.online.has(id) ? (this.charCache.get(id) ?? null) : null;
    return c ? { characterId: c.id, name: c.name } : null;
  }
  byName(_name: string) {
    return null;
  }
  isOnline(id: number): boolean {
    return this.online.has(id);
  }
  locationOf(id: number): Presence | null {
    return this.online.has(id) ? (this.presence.get(id) ?? null) : null;
  }
  deliver(id: number, events: SocialEvent[]): void {
    const arr = this.delivered.get(id) ?? [];
    arr.push(...events);
    this.delivered.set(id, arr);
  }
  pushSnapshot(id: number): void {
    this.snapshotCount.set(id, (this.snapshotCount.get(id) ?? 0) + 1);
  }
  onGuildRenamed(id: number, guildId: number, oldName: string, newName: string): void {
    this.renamed.push({ id, guildId, oldName, newName });
    this.deliver(id, [{ type: 'guildRenamed', guildId, newName }]);
  }
  onBlocksChanged(id: number, ids: number[]): void {
    this.blockSets.set(id, ids);
  }
  founded: number[] = [];
  onGuildFounded(id: number): void {
    this.founded.push(id);
  }
  // Guild Bank Phase 3 seams. created records the commit-arm seed/fee hook;
  // disbanded records the book evict; holdings is what guildDisband's guard
  // reads (default an EMPTY book, so pre-guild-bank tests disband freely;
  // set a guild's entry to non-empty holdings or null to drive the guard).
  created: { id: number; guildId: number }[] = [];
  onGuildCreated(id: number, guildId: number): void {
    this.created.push({ id, guildId });
  }
  disbanded: number[] = [];
  onGuildDisbanded(guildId: number): void {
    this.disbanded.push(guildId);
  }
  holdings = new Map<number, { copper: number; items: number } | null>();
  guildBankDeleteWindows = new Set<number>();
  beginGuildBankDelete(guildId: number): { copper: number; items: number } | null {
    if (this.guildBankDeleteWindows.has(guildId)) return null;
    const holdings = this.guildBankHoldingsFor(guildId);
    if (holdings) this.guildBankDeleteWindows.add(guildId);
    return holdings;
  }
  endGuildBankDelete(guildId: number): void {
    this.guildBankDeleteWindows.delete(guildId);
  }
  guildBankHoldingsFor(guildId: number): { copper: number; items: number } | null {
    const h = this.holdings.get(guildId);
    return h === undefined ? { copper: 0, items: 0 } : h;
  }
  // Every synchronous guild membership/rank stamp, in call order (the Guild
  // Bank Phase 2 seam: game.ts pairs setPlayerGuild with
  // setPlayerGuildMembership behind this). Recorded for ALL characters,
  // online or not: the real transport no-ops offline ids itself.
  membershipStamps: {
    id: number;
    membership: {
      guildId: number;
      guildName: string;
      rank: GuildRank;
      bankRights?: GuildBankRight[];
    } | null;
  }[] = [];
  onGuildMembershipChanged(
    id: number,
    membership: {
      guildId: number;
      guildName: string;
      rank: GuildRank;
      bankRights?: GuildBankRight[];
    } | null,
  ): void {
    this.membershipStamps.push({ id, membership });
  }
  isBlocking(recipientId: number, senderCharacterId: number, _senderAccountId?: number): boolean {
    return !!this.db.blocks.get(recipientId)?.has(senderCharacterId);
  }
  notLoaded = new Set<number>();
  blockListLoaded(characterId: number): boolean {
    return !this.notLoaded.has(characterId);
  }
  onIgnoresChanged(id: number, ids: number[]): void {
    this.ignoreSets.set(id, ids);
  }
  isIgnoringChat(recipientId: number, senderCharacterId: number): boolean {
    return !!this.db.ignores.get(recipientId)?.has(senderCharacterId);
  }
  // Operator-set account flair of the sender, attached to guild/officer chat at
  // fan-out. Per-character, so a test can give one speaker flair and assert it
  // rides their guild line; an unset character has none, like an ordinary player.
  flair = new Map<number, ChatSenderFlair>();
  chatFlairFor(senderCharacterId: number): ChatSenderFlair | undefined {
    return this.flair.get(senderCharacterId);
  }

  eventsFor(id: number): SocialEvent[] {
    return this.delivered.get(id) ?? [];
  }
  errorsFor(id: number): string[] {
    return this.eventsFor(id)
      .filter((e) => e.type === 'error')
      .map((e: any) => e.text);
  }
  textFor(id: number): string[] {
    return this.eventsFor(id)
      .filter((e) => e.type === 'log' || e.type === 'chat')
      .map((e: any) => e.text ?? '');
  }
  clear(): void {
    this.delivered.clear();
    this.snapshotCount.clear();
    this.renamed = [];
  }
}

// Test harness: characters 1..N, with helpers to flip presence. Tests that
// exercise guild-name screening inject their own predicate; everything else
// runs with the harness default (screen nothing). The constructors themselves
// have no defaults: every host must decide what it screens.
function setup(
  cfg: {
    isNameOffensive?: (name: string) => boolean;
    findHardHit?: (text: string) => string | null;
  } = {},
) {
  const db = new FakeDb();
  const tx = new FakeTransport(db);
  let clock = 1000;
  db.cooldownClock = () => clock;
  const svc = new SocialService(
    db,
    tx,
    () => clock,
    cfg.isNameOffensive ?? (() => false),
    cfg.findHardHit ?? (() => null),
  );
  const actors = new Map<number, { characterId: number; name: string }>();
  const add = (id: number, name: string, opts: { cls?: string; level?: number } = {}) => {
    db.addChar(id, name, opts.cls, opts.level);
    tx.charCache.set(id, {
      id,
      name,
      cls: opts.cls ?? 'warrior',
      level: opts.level ?? 10,
      realm: 'Claudemoon',
    });
    actors.set(id, { characterId: id, name });
  };
  return {
    db,
    tx,
    svc,
    actors,
    add,
    actor: (id: number) => actors.get(id)!,
    advance: (ms: number) => {
      clock += ms;
    },
    now: () => clock,
  };
}

describe('resolveRealm', () => {
  it('accepts realm-style display names', () => {
    expect(resolveRealm('Claudemoon')).toBe('Claudemoon');
    expect(resolveRealm('Area 52')).toBe('Area 52');
    expect(resolveRealm("Mal'Ganis")).toBe("Mal'Ganis");
    expect(resolveRealm('  Ironforge  ')).toBe('Ironforge');
  });
  it('falls back to the default for empty or invalid names', () => {
    expect(resolveRealm(undefined)).toBe('Claudemoon');
    expect(resolveRealm('')).toBe('Claudemoon');
    expect(resolveRealm('x'.repeat(25))).toBe('Claudemoon');
    expect(resolveRealm('drop;table')).toBe('Claudemoon');
  });
});

describe('validateGuildName', () => {
  it('accepts 3-24 letters with single interior spaces', () => {
    expect(validateGuildName('Knights')).toBe('Knights');
    expect(validateGuildName('  Iron Vanguard ')).toBe('Iron Vanguard');
  });
  it('rejects too short, too long, digits, and doubled spaces', () => {
    expect(validateGuildName('ab')).toBeNull();
    expect(validateGuildName('x'.repeat(25))).toBeNull();
    expect(validateGuildName('Team99')).toBeNull();
    expect(validateGuildName('Iron  Vanguard')).toBeNull();
  });
});

describe('friends', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
  });

  it('adds a friend and reflects it in the snapshot', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet');
    const snap = await h.svc.snapshot(1);
    expect(snap.friends.map((f) => f.name)).toEqual(['Bet']);
    expect(h.tx.errorsFor(1)).toHaveLength(0);
  });

  it('shows online friends first, with zone and status', async () => {
    h.add(3, 'Gimel');
    await h.svc.friendAdd(h.actor(1), 'Bet');
    await h.svc.friendAdd(h.actor(1), 'Gimel');
    h.tx.setOnline(3, { zone: 'Hollow Crypt', status: 'dungeon' });
    const snap = await h.svc.snapshot(1);
    expect(snap.friends[0].name).toBe('Gimel');
    expect(snap.friends[0].online).toBe(true);
    expect(snap.friends[0].zone).toBe('Hollow Crypt');
    expect(snap.friends[0].status).toBe('dungeon');
    expect(snap.friends[1].online).toBe(false);
    expect(snap.friends[1].zone).toBeUndefined();
  });

  it('carries live coordinates for online friends (for the world map)', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet');
    h.tx.setOnline(2, { zone: 'Mirewood', status: 'online', x: 12.5, z: -34 });
    const snap = await h.svc.snapshot(1);
    expect(snap.friends[0].x).toBe(12.5);
    expect(snap.friends[0].z).toBe(-34);
  });

  it('refuses self-friending and duplicates', async () => {
    await h.svc.friendAdd(h.actor(1), 'Aleph');
    expect(h.tx.errorsFor(1).join()).toMatch(/yourself/i);
    await h.svc.friendAdd(h.actor(1), 'Bet');
    h.tx.clear();
    await h.svc.friendAdd(h.actor(1), 'Bet');
    expect(h.tx.errorsFor(1).join()).toMatch(/already your friend/i);
  });

  it('errors on an unknown name', async () => {
    await h.svc.friendAdd(h.actor(1), 'Nobody');
    expect(h.tx.errorsFor(1).join()).toMatch(/No character named/i);
  });

  it('removes a friend', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet');
    await h.svc.friendRemove(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(1)).friends).toHaveLength(0);
  });

  it('does not claim success when removing someone who is not a friend', async () => {
    await h.svc.friendRemove(h.actor(1), 'Bet');
    expect(h.tx.errorsFor(1).join()).toMatch(/not on your friends list/i);
    expect(h.tx.textFor(1).join()).not.toMatch(/removed from friends/i);
  });

  it('notifies watching friends when a character comes online', async () => {
    // 1 has 2 on their friends list; 2 logs in
    await h.svc.friendAdd(h.actor(1), 'Bet');
    h.tx.setOnline(1);
    h.tx.clear();
    await h.svc.announcePresence(h.actor(2), true);
    expect(h.tx.textFor(1).join()).toMatch(/Bet has come online/);
    expect(h.tx.snapshotCount.get(1)).toBe(1);
  });

  it('does not notify a watcher the actor has blocked (stale friend-of-me edge)', async () => {
    // 1 has 2 on their friends list (a "watches 2" edge); 2 then blocks 1, which
    // only cleans 2's OWN friend edge, never 1's, so 1 keeps watching 2 unless
    // announcePresence itself checks the block.
    await h.svc.friendAdd(h.actor(1), 'Bet');
    h.tx.setOnline(1);
    await h.db.addBlock(2, 1); // Bet blocks Aleph directly (bypassing blockAdd's own-edge cleanup)
    h.tx.clear();
    await h.svc.announcePresence(h.actor(2), true);
    expect(h.tx.textFor(1)).toHaveLength(0);
    expect(h.tx.snapshotCount.get(1) ?? 0).toBe(0);
  });

  it('does not notify a watcher who has blocked the actor', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet');
    h.tx.setOnline(1);
    await h.db.addBlock(1, 2); // Aleph (the watcher) blocks Bet (the actor)
    h.tx.clear();
    await h.svc.announcePresence(h.actor(2), true);
    expect(h.tx.textFor(1)).toHaveLength(0);
    expect(h.tx.snapshotCount.get(1) ?? 0).toBe(0);
  });

  it('hides live presence for a friend who has blocked the viewer (stale one-directional edge)', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet'); // Aleph friends Bet
    h.tx.setOnline(2, { zone: 'Mirewood', status: 'online', x: 5, z: 9 });
    await h.svc.blockAdd(h.actor(2), 'Aleph'); // Bet blocks Aleph; Aleph's own edge to Bet survives
    const snap = await h.svc.snapshot(1);
    expect(snap.friends.map((f) => f.name)).toEqual(['Bet']);
    expect(snap.friends[0].online).toBe(false);
    expect(snap.friends[0].x).toBeUndefined();
    expect(snap.friends[0].zone).toBeUndefined();
  });

  it('fails closed on a snapshot when the friend has a persisted block but their live block list has not loaded yet (#2437)', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet'); // Aleph friends Bet
    await h.db.addBlock(2, 1); // Bet has persisted a block on Aleph
    h.tx.setOnline(2, { zone: 'Mirewood', status: 'online', x: 5, z: 9 });
    h.tx.notLoaded.add(2); // but Bet's session block list has not loaded yet
    const snap = await h.svc.snapshot(1);
    expect(snap.friends[0].online).toBe(false);
    expect(snap.friends[0].x).toBeUndefined();
    expect(snap.friends[0].zone).toBeUndefined();
  });

  it('does not notify or refresh a watcher whose own block list has not loaded yet (#2437)', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet'); // Aleph watches Bet
    h.tx.setOnline(1);
    h.tx.notLoaded.add(1); // Aleph's session block list has not loaded yet
    h.tx.clear();
    await h.svc.announcePresence(h.actor(2), true);
    expect(h.tx.textFor(1)).toHaveLength(0);
    expect(h.tx.snapshotCount.get(1) ?? 0).toBe(0);
  });
});

describe('ignore / block', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
    // a third party, so the mute tests can assert the two tiers stay independent
    h.add(3, 'Gimel');
  });

  it('blocks a player and surfaces the updated block set to the transport', async () => {
    await h.svc.blockAdd(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(1)).blocks.map((b) => b.name)).toEqual(['Bet']);
    expect(h.tx.blockSets.get(1)).toEqual([2]);
  });

  it('blocking someone also removes them from friends', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet');
    await h.svc.blockAdd(h.actor(1), 'Bet');
    const snap = await h.svc.snapshot(1);
    expect(snap.friends).toHaveLength(0);
    expect(snap.blocks.map((b) => b.name)).toEqual(['Bet']);
  });

  it('unblocks and clears the transport block set', async () => {
    await h.svc.blockAdd(h.actor(1), 'Bet');
    await h.svc.blockRemove(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(1)).blocks).toHaveLength(0);
    expect(h.tx.blockSets.get(1)).toEqual([]);
  });

  it('pushes a snapshot refresh to the blocked target too, not just the actor (#2437)', async () => {
    h.tx.setOnline(2);
    h.tx.clear();
    await h.svc.blockAdd(h.actor(1), 'Bet');
    expect(h.tx.snapshotCount.get(2)).toBe(1);
    h.tx.clear();
    await h.svc.blockRemove(h.actor(1), 'Bet');
    expect(h.tx.snapshotCount.get(2)).toBe(1);
  });

  it('does not claim success when unignoring someone who is not ignored', async () => {
    await h.svc.blockRemove(h.actor(1), 'Bet');
    expect(h.tx.errorsFor(1).join()).toMatch(/not on your block list/i);
    expect(h.tx.textFor(1).join()).not.toMatch(/no longer blocked/i);
  });

  it('refuses to block yourself', async () => {
    await h.svc.blockAdd(h.actor(1), 'Aleph');
    expect(h.tx.errorsFor(1).join()).toMatch(/yourself/i);
  });

  // --- ignores: the chat-only tier ------------------------------------------
  // An ignore must behave like a block in the plumbing (persisted, surfaced to the
  // transport so routeEvents can enforce it) and UNLIKE a block everywhere the
  // two tiers are supposed to differ.

  it('ignores a player and surfaces the updated mute set to the transport', async () => {
    await h.svc.ignoreAdd(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(1)).ignores.map((m) => m.name)).toEqual(['Bet']);
    // this is the set GameServer copies into session.ignoredIds; without it the
    // chat filter has nothing to enforce
    expect(h.tx.ignoreSets.get(1)).toEqual([2]);
  });

  it('ignoring someone does NOT remove them from friends (a block does)', async () => {
    // The load-bearing difference between the two tiers: ignoring a chatty friend
    // is a normal thing to want, so it must not quietly unfriend them.
    await h.svc.friendAdd(h.actor(1), 'Bet');
    await h.svc.ignoreAdd(h.actor(1), 'Bet');
    const snap = await h.svc.snapshot(1);
    expect(snap.friends.map((f) => f.name)).toEqual(['Bet']);
    expect(snap.ignores.map((m) => m.name)).toEqual(['Bet']);
    // and the contrast: blocking DOES evict them
    await h.svc.blockAdd(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(1)).friends).toHaveLength(0);
  });

  it('ignoring someone leaves the block list alone, and vice versa', async () => {
    await h.svc.ignoreAdd(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(1)).blocks).toHaveLength(0);
    await h.svc.blockAdd(h.actor(1), 'Gimel');
    const snap = await h.svc.snapshot(1);
    expect(snap.ignores.map((m) => m.name)).toEqual(['Bet']);
    expect(snap.blocks.map((b) => b.name)).toEqual(['Gimel']);
  });

  it('unignores and clears the transport ignore set', async () => {
    await h.svc.ignoreAdd(h.actor(1), 'Bet');
    await h.svc.ignoreRemove(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(1)).ignores).toHaveLength(0);
    expect(h.tx.ignoreSets.get(1)).toEqual([]);
  });

  it('does not claim success when unignoring someone who is not ignored', async () => {
    await h.svc.ignoreRemove(h.actor(1), 'Bet');
    expect(h.tx.errorsFor(1).join()).toMatch(/not on your ignore list/i);
    expect(h.tx.textFor(1).join()).not.toMatch(/no longer ignored/i);
  });

  it('refuses to ignore yourself', async () => {
    await h.svc.ignoreAdd(h.actor(1), 'Aleph');
    expect(h.tx.errorsFor(1).join()).toMatch(/yourself/i);
    expect((await h.svc.snapshot(1)).ignores).toHaveLength(0);
  });

  it('refuses to ignore the same player twice', async () => {
    await h.svc.ignoreAdd(h.actor(1), 'Bet');
    h.tx.clear();
    await h.svc.ignoreAdd(h.actor(1), 'Bet');
    expect(h.tx.errorsFor(1).join()).toMatch(/already ignored/i);
    expect((await h.svc.snapshot(1)).ignores).toHaveLength(1);
  });

  // These two readouts are the exact strings src/ui/server_i18n.ts matches with
  // /^Your mute list is empty\.$/ and /^Muted \((\d+)\): (.+)$/, so pin them.
  it('/ignorelist reads out the empty list', async () => {
    await h.svc.ignoreList(h.actor(1));
    expect(h.tx.textFor(1).join()).toBe('Your ignore list is empty.');
  });

  it('/ignorelist reads out the ignored names in the localizable format', async () => {
    await h.svc.ignoreAdd(h.actor(1), 'Bet');
    await h.svc.ignoreAdd(h.actor(1), 'Gimel');
    h.tx.clear();
    await h.svc.ignoreList(h.actor(1));
    expect(h.tx.textFor(1).join()).toBe('Ignored (2): Bet, Gimel');
  });

  it('/blocklist reads out the blocked names in the localizable format', async () => {
    await h.svc.blockList(h.actor(1));
    expect(h.tx.textFor(1).join()).toBe('Your block list is empty.');
    await h.svc.blockAdd(h.actor(1), 'Bet');
    h.tx.clear();
    await h.svc.blockList(h.actor(1));
    expect(h.tx.textFor(1).join()).toBe('Blocked (1): Bet');
  });

  it('refuses to friend a player you are BLOCKING (an ignore is fine)', async () => {
    await h.svc.blockAdd(h.actor(1), 'Bet');
    h.tx.clear();
    await h.svc.friendAdd(h.actor(1), 'Bet');
    expect(h.tx.errorsFor(1).join()).toMatch(/blocking/i);
    const snap = await h.svc.snapshot(1);
    expect(snap.friends).toHaveLength(0);
    expect(snap.blocks.map((b) => b.name)).toEqual(['Bet']);
  });

  it('refuses a friend add when the TARGET has blocked the actor, even while offline', async () => {
    // Bet blocked Aleph; Aleph never sees Bet's own block list, so this must be
    // checked server-side regardless of who is currently online. A blocked
    // stalker must not be able to re-add the blocker and keep tracking them.
    await h.db.addBlock(2, 1); // Bet (target) has blocked Aleph (actor)
    await h.svc.friendAdd(h.actor(1), 'Bet');
    expect(h.tx.errorsFor(1)).toHaveLength(1);
    const snap = await h.svc.snapshot(1);
    expect(snap.friends).toHaveLength(0);
  });
});

describe('guilds', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
    h.add(3, 'Gimel');
    h.tx.setOnline(1);
    h.tx.setOnline(2);
    h.tx.setOnline(3);
  });

  it('creates a guild with the founder as leader', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    const snap = await h.svc.snapshot(1);
    expect(snap.guild?.name).toBe('Iron Vanguard');
    expect(snap.guild?.rank).toBe('leader');
    expect(snap.guild?.members.map((m) => m.name)).toEqual(['Aleph']);
  });

  it('carries each guild member last_login through the snapshot', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    const iso = '2026-07-03T12:00:00.000Z';
    h.db.setLastLogin(2, iso);
    const snap = await h.svc.snapshot(1);
    const bet = snap.guild?.members.find((m) => m.name === 'Bet');
    const aleph = snap.guild?.members.find((m) => m.name === 'Aleph');
    expect(bet?.lastLogin).toBe(iso);
    expect(aleph?.lastLogin).toBeNull(); // never stamped
  });

  it('carries each guild member joined_at through the snapshot as epoch ms', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    const joined = Date.UTC(2026, 6, 3, 12, 0, 0);
    h.db.setJoinedAt(2, joined);
    const snap = await h.svc.snapshot(1);
    const bet = snap.guild?.members.find((m) => m.name === 'Bet');
    const aleph = snap.guild?.members.find((m) => m.name === 'Aleph');
    expect(bet?.joinedAt).toBe(joined);
    expect(aleph?.joinedAt).toBeNull(); // never stamped in the fake
  });

  it("refreshes guildmates' panels when a member comes online, even non-friends (#100)", async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    // Aleph and Bet are guildmates but NOT friends; Gimel is unrelated
    h.tx.clear();
    await h.svc.announcePresence(h.actor(2), true);
    expect(h.tx.snapshotCount.get(1) ?? 0).toBeGreaterThan(0); // guildmate refreshed
    expect(h.tx.snapshotCount.get(3) ?? 0).toBe(0); // unrelated player untouched
    expect(h.tx.snapshotCount.get(2) ?? 0).toBe(0); // the actor doesn't refresh itself here
  });

  it('does not double-notify someone who is both a friend and a guildmate (#100)', async () => {
    await h.svc.friendAdd(h.actor(1), 'Bet'); // Aleph friends Bet
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    await h.svc.announcePresence(h.actor(2), true);
    expect(h.tx.snapshotCount.get(1) ?? 0).toBe(1); // exactly one refresh, not two
  });

  it('does not refresh a guildmate the actor has blocked (guild membership survives a block)', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.blockAdd(h.actor(2), 'Aleph'); // Bet blocks the actor; guild membership is untouched
    h.tx.clear();
    await h.svc.announcePresence(h.actor(1), true);
    expect(h.tx.snapshotCount.get(2) ?? 0).toBe(0);
  });

  it("hides a blocked guildmate's live presence in the guild roster, in either block direction", async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.setOnline(2, { zone: 'Mirewood', status: 'online', x: 1, z: 2 });
    // Aleph (the viewer) blocks guildmate Bet; guild membership is untouched.
    await h.svc.blockAdd(h.actor(1), 'Bet');
    let snap = await h.svc.snapshot(1);
    let bet = snap.guild?.members.find((m) => m.name === 'Bet');
    expect(bet).toBeDefined();
    expect(bet?.online).toBe(false);

    await h.svc.blockRemove(h.actor(1), 'Bet');
    // Now the reverse: Bet blocks Aleph (the viewer) instead.
    await h.svc.blockAdd(h.actor(2), 'Aleph');
    snap = await h.svc.snapshot(1);
    bet = snap.guild?.members.find((m) => m.name === 'Bet');
    expect(bet).toBeDefined();
    expect(bet?.online).toBe(false);
  });

  it('rejects an invalid or duplicate guild name', async () => {
    await h.svc.guildCreate(h.actor(1), 'no');
    expect(h.tx.errorsFor(1).join()).toMatch(/3-24 letters/);
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    h.tx.clear();
    await h.svc.guildCreate(h.actor(2), 'iron vanguard');
    expect(h.tx.errorsFor(2).join()).toMatch(/already exists/i);
  });

  it('refuses an offensive guild name at creation via the injected screen', async () => {
    const screened: string[] = [];
    const s = setup({
      isNameOffensive: (name) => {
        screened.push(name);
        return /forbidden/i.test(name);
      },
    });
    s.add(1, 'Aleph');
    s.tx.setOnline(1);
    await s.svc.guildCreate(s.actor(1), '  Forbidden Legion  ');
    // The exact English literal is load-bearing: server_i18n's EXACT matcher
    // localizes it byte-for-byte (guild.nameNotAllowed).
    expect(s.tx.errorsFor(1)).toEqual(['That guild name is not allowed.']);
    // The screen sees the VALIDATED (trimmed) name, after the format gate.
    expect(screened).toEqual(['Forbidden Legion']);
    // A refused create leaves nothing behind: no guild row, no founder credit,
    // no membership.
    expect(s.db.guildCount()).toBe(0);
    expect(s.tx.founded).toEqual([]);
    expect((await s.svc.snapshot(1)).guild).toBeNull();
  });

  it('accepts a clean guild name through the same screen', async () => {
    const s = setup({ isNameOffensive: (name) => /forbidden/i.test(name) });
    s.add(1, 'Aleph');
    s.tx.setOnline(1);
    await s.svc.guildCreate(s.actor(1), 'Iron Vanguard');
    expect(s.tx.errorsFor(1)).toEqual([]);
    expect(s.tx.founded).toEqual([1]);
    expect((await s.svc.snapshot(1)).guild?.name).toBe('Iron Vanguard');
  });

  it('does not screen when the harness injects no predicate (screen-nothing default)', async () => {
    // The harness default screens nothing: FakeDb suites that never inject a
    // predicate must keep creating guilds freely.
    await h.svc.guildCreate(h.actor(1), 'Forbidden Legion');
    expect(h.tx.errorsFor(1)).toEqual([]);
    expect((await h.svc.snapshot(1)).guild?.name).toBe('Forbidden Legion');
  });

  it('refuses a format-invalid name with the rules message before the screen ever runs', async () => {
    // Ordering pin, negative arm: validateGuildName gates FIRST, so a name that
    // fails the format rules is refused with nameRules and the predicate is
    // never consulted (swapping the two blocks flips which error this gets).
    const screened: string[] = [];
    const s = setup({
      isNameOffensive: (name) => {
        screened.push(name);
        return true;
      },
    });
    s.add(1, 'Aleph');
    s.tx.setOnline(1);
    await s.svc.guildCreate(s.actor(1), 'xx');
    expect(s.tx.errorsFor(1).join()).toMatch(/3-24/);
    expect(screened).toEqual([]);
  });

  it('requires every SocialService construction site to choose a screening predicate', () => {
    const db = new FakeDb();
    const tx = new FakeTransport(db);
    // Fail-closed pin: the 4th and 5th constructor params (the offensive-name
    // and hard-word screens) deliberately have no defaults, so a host that
    // forgets either fails to compile. Restoring a fail-open default makes
    // this construction legal and tsc then rejects the unused expect-error,
    // failing the gate.
    // @ts-expect-error three args must not construct a SocialService
    const svc = new SocialService(db, tx, () => 1000);
    expect(svc).toBeInstanceOf(SocialService);
  });

  it('wires the real offensiveName screen at the production construction site (source pin)', async () => {
    // The whole suite injects its own predicates, so the one edge connecting
    // the tested service to the real screen is server/game.ts; pin it at the
    // source level (title_reads precedent) so replacing it with () => false
    // cannot ship silently.
    const { readFileSync } = await import('node:fs');
    const game = readFileSync(new URL('../server/game.ts', import.meta.url), 'utf8');
    const site = game.slice(game.indexOf('new SocialService('));
    expect(site.length).toBeGreaterThan(0);
    expect(site.slice(0, 700)).toContain('offensiveName(');
    // The 5th param must be the real chat filter's hard tier, same rationale.
    expect(site.slice(0, 700)).toContain('chatFilter.findHardHit(');
  });

  it('runs an injected guild creator only after validation and content screening', async () => {
    const screened = setup({ isNameOffensive: (name) => name === 'Blocked Banner' });
    screened.add(1, 'Aleph');
    const calls: Array<[string, number]> = [];
    const create = async (name: string, leaderId: number) => {
      calls.push([name, leaderId]);
      return { guildId: 41 } as const;
    };

    expect(await screened.svc.guildCreate(screened.actor(1), 'no', create)).toBe(false);
    expect(await screened.svc.guildCreate(screened.actor(1), 'Blocked Banner', create)).toBe(false);
    expect(calls).toEqual([]);

    expect(await screened.svc.guildCreate(screened.actor(1), 'Atomic Banner', create)).toBe(true);
    expect(calls).toEqual([['Atomic Banner', 1]]);
    expect(screened.tx.membershipStamps).toContainEqual({
      id: 1,
      membership: {
        guildId: 41,
        guildName: 'Atomic Banner',
        rank: 'leader',
        bankRights: [...GUILD_BANK_RIGHTS],
      },
    });
    expect(screened.tx.created).toContainEqual({ id: 1, guildId: 41 });
    expect(screened.tx.founded).toEqual([1]);
  });

  it('never turns a committed guild into a refusal when a live follow-up hook throws', async () => {
    const isolated = setup();
    isolated.add(1, 'Aleph');
    isolated.tx.onGuildMembershipChanged = () => {
      throw new Error('live stamp failed');
    };
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const created = await isolated.svc.guildCreate(
        isolated.actor(1),
        'Durable Banner',
        async () => ({
          guildId: 42,
        }),
      );

      expect(created).toBe(true);
      expect(isolated.tx.created).toEqual([{ id: 1, guildId: 42 }]);
      expect(isolated.tx.founded).toEqual([1]);
      expect(isolated.tx.textFor(1).join()).toContain('Durable Banner');
      expect(logged).toHaveBeenCalledWith(
        'guild create post-commit membership stamp failed:',
        expect.any(Error),
      );
    } finally {
      logged.mockRestore();
    }
  });

  it('fires onGuildFounded exactly once, on the committed create only (the soc_guild_founded feed)', async () => {
    // Every refusal arm must stay silent: an invalid name, then a real
    // founding, then a duplicate name, then a create while already guilded.
    await h.svc.guildCreate(h.actor(1), 'no');
    expect(h.tx.founded).toEqual([]);
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    expect(h.tx.founded).toEqual([1]);
    await h.svc.guildCreate(h.actor(2), 'iron vanguard');
    await h.svc.guildCreate(h.actor(1), 'Second Banner');
    expect(h.tx.founded).toEqual([1]);
    // A JOIN never counts as founding.
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    expect(h.tx.founded).toEqual([1]);
  });

  it('invites, accepts, and broadcasts the join to all members', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    expect(h.tx.eventsFor(2).some((e) => e.type === 'guildInvite')).toBe(true);
    await h.svc.guildAccept(h.actor(2));
    const snap = await h.svc.snapshot(2);
    expect(snap.guild?.name).toBe('Knights');
    expect(snap.guild?.rank).toBe('member');
    // leader saw the join broadcast
    expect(h.tx.textFor(1).join()).toMatch(/Bet has joined the guild/);
  });

  it('propagates an admin rename without DB reads or social snapshot fanout', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    h.tx.clear();
    h.db.guildMembership = () => {
      throw new Error('rename propagation must not read membership');
    };
    h.db.guildMembers = () => {
      throw new Error('rename propagation must not read members');
    };

    h.svc.guildRenamed(1, 'Knights', 'Dawn Guard', [1, 1]);

    expect(h.tx.renamed).toEqual([
      { id: 1, guildId: 1, oldName: 'Knights', newName: 'Dawn Guard' },
    ]);
    expect(h.tx.eventsFor(1)).toContainEqual({
      type: 'guildRenamed',
      guildId: 1,
      newName: 'Dawn Guard',
    });
    expect(h.tx.snapshotCount.size).toBe(0);
  });

  it('cancels pending invitations and notifies both online sides without the old name', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildInvite(h.actor(1), 'Gimel');
    h.tx.clear();

    h.svc.guildRenamed(1, 'Knights', 'Dawn Guard', [1]);

    expect(h.tx.eventsFor(1)).toContainEqual({ type: 'guildInviteCancelled' });
    expect(h.tx.eventsFor(2)).toEqual([{ type: 'guildInviteCancelled' }]);
    expect(h.tx.eventsFor(3)).toEqual([{ type: 'guildInviteCancelled' }]);
    expect(JSON.stringify([...h.tx.delivered.values()])).not.toContain('Knights');
    await h.svc.guildAccept(h.actor(2));
    expect(h.tx.errorsFor(2).join()).toMatch(/expired/i);
    await h.svc.guildAccept(h.actor(3));
    expect(h.tx.errorsFor(3).join()).toMatch(/expired/i);
  });

  it('keeps another guild pending invitation intact during a rename', async () => {
    h.add(4, 'Dalet');
    h.tx.setOnline(4);
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildCreate(h.actor(3), 'Raiders');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildInvite(h.actor(3), 'Dalet');
    h.tx.clear();

    h.svc.guildRenamed(1, 'Knights', 'Dawn Guard', [1]);

    expect(h.tx.eventsFor(2)).toEqual([{ type: 'guildInviteCancelled' }]);
    expect(h.tx.eventsFor(4)).toHaveLength(0);
    await h.svc.guildAccept(h.actor(4));
    expect((await h.svc.snapshot(4)).guild?.name).toBe('Raiders');
  });

  it('hard-bounds malformed admin member lists to the largest roster a guild can buy', () => {
    // The bound is the ABSOLUTE roster ceiling (base seats plus every ladder
    // page), not any one guild's bought cap: the admin transaction already
    // bounded the ids, and this re-applies the same ceiling independently.
    const beyond = GUILD_ROSTER_MAX_MEMBERS + 20;
    for (let id = 1; id <= beyond; id++) h.tx.setOnline(id);
    h.tx.clear();

    h.svc.guildRenamed(
      1,
      'Knights',
      'Dawn Guard',
      Array.from({ length: beyond }, (_, index) => index + 1),
    );

    expect(GUILD_ROSTER_MAX_MEMBERS).toBe(1000);
    expect(h.tx.renamed).toHaveLength(GUILD_ROSTER_MAX_MEMBERS);
    expect(h.tx.renamed.at(-1)?.id).toBe(GUILD_ROSTER_MAX_MEMBERS);
  });

  it('only officers and leaders may invite', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    await h.svc.guildInvite(h.actor(2), 'Gimel'); // Bet is a plain member
    expect(h.tx.errorsFor(2).join()).toMatch(/officers and the Guild Master/i);
  });

  it('promotes a member to officer who can then invite', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildPromote(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(2)).guild?.rank).toBe('officer');
    await h.svc.guildInvite(h.actor(2), 'Gimel');
    expect(h.tx.eventsFor(3).some((e) => e.type === 'guildInvite')).toBe(true);
  });

  it('awaits the rank-change broadcast so members reliably receive it', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    // Force the member lookup that broadcastGuild/pushGuild depend on to resolve
    // on a later macrotask. If the rank step fails to await the broadcast, the
    // promote notice will not have been delivered by the time the call resolves.
    const realMembers = h.db.guildMembers.bind(h.db);
    h.db.guildMembers = (guildId: number) =>
      new Promise((resolve) => {
        setTimeout(() => {
          void realMembers(guildId).then(resolve);
        }, 0);
      });
    await h.svc.guildPromote(h.actor(1), 'Bet');
    expect(h.tx.textFor(2).join()).toMatch(/Bet is now Officer/);
  });

  it('expires a stale invite', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    h.advance(61_000);
    await h.svc.guildAccept(h.actor(2));
    expect(h.tx.errorsFor(2).join()).toMatch(/expired/i);
    expect((await h.svc.snapshot(2)).guild).toBeNull();
  });

  it('rejects inviting someone who already has a pending guild invite', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildCreate(h.actor(3), 'Raiders');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    h.tx.clear();
    // a second guild tries to invite Bet while the first invite is still live
    await h.svc.guildInvite(h.actor(3), 'Bet');
    expect(h.tx.errorsFor(3).join()).toMatch(/already has a pending guild invitation/i);
    // the original invite is untouched, so Bet still joins the first guild
    await h.svc.guildAccept(h.actor(2));
    expect((await h.svc.snapshot(2)).guild?.name).toBe('Knights');
  });

  it('allows a fresh invite once the previous one has expired', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildCreate(h.actor(3), 'Raiders');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    h.advance(61_000); // first invite lapses
    h.tx.clear();
    await h.svc.guildInvite(h.actor(3), 'Bet');
    expect(h.tx.errorsFor(3)).toHaveLength(0);
    expect(h.tx.eventsFor(2).some((e) => e.type === 'guildInvite')).toBe(true);
  });

  it('never delivers a guild invite to a target who ignores the inviter, looking like a decline', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.blockAdd(h.actor(2), 'Aleph'); // Bet ignores Aleph
    h.tx.clear();
    await h.svc.guildInvite(h.actor(1), 'Bet');
    // the inviter sees only the ordinary confirmation, no error
    expect(h.tx.textFor(1)).toContain('You have invited Bet to the guild.');
    expect(h.tx.errorsFor(1)).toHaveLength(0);
    // the target never sees the invite
    expect(h.tx.eventsFor(2).some((e) => e.type === 'guildInvite')).toBe(false);
    // and no pending state was created: accepting reports the usual lapse
    await h.svc.guildAccept(h.actor(2));
    expect(h.tx.errorsFor(2).join()).toMatch(/expired/i);
    expect((await h.svc.snapshot(2)).guild).toBeNull();
    // other guilds can still invite the target right away
    await h.svc.guildCreate(h.actor(3), 'Raiders');
    h.tx.clear();
    await h.svc.guildInvite(h.actor(3), 'Bet');
    expect(h.tx.eventsFor(2).some((e) => e.type === 'guildInvite')).toBe(true);
  });

  it('unignoring the inviter restores their guild invites', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.blockAdd(h.actor(2), 'Aleph');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    expect(h.tx.eventsFor(2).some((e) => e.type === 'guildInvite')).toBe(false);
    await h.svc.blockRemove(h.actor(2), 'Aleph');
    h.tx.clear();
    await h.svc.guildInvite(h.actor(1), 'Bet');
    expect(h.tx.eventsFor(2).some((e) => e.type === 'guildInvite')).toBe(true);
    await h.svc.guildAccept(h.actor(2));
    expect((await h.svc.snapshot(2)).guild?.name).toBe('Knights');
  });

  it.each(['guildChat', 'officerChat'] as const)(
    'keeps account blocks when %s sender logs out during the roster read',
    async (method) => {
      await h.svc.guildCreate(h.actor(1), 'Knights');
      for (const [id, name] of [
        [2, 'Bet'],
        [3, 'Gimel'],
      ] as const) {
        await h.svc.guildInvite(h.actor(1), name);
        await h.svc.guildAccept(h.actor(id));
        await h.svc.guildPromote(h.actor(1), name);
      }
      h.tx.clear();
      // Production keeps account IDs, not every alt character ID, in this cache.
      const blockedAccounts = new Set([101]);
      vi.spyOn(h.tx, 'isBlocking').mockImplementation(
        (recipient, sender, account) =>
          recipient === 2 && blockedAccounts.has(account ?? (h.tx.online.has(sender) ? 101 : -1)),
      );
      const members = h.db.guildMembers.bind(h.db);
      let release!: () => void;
      let started!: () => void;
      const waiting = new Promise<void>((done) => {
        release = done;
      });
      const entered = new Promise<void>((done) => {
        started = done;
      });
      h.db.guildMembers = async (id) => {
        started();
        await waiting;
        return members(id);
      };
      const delivery = h.svc[method]({ ...h.actor(1), accountId: 101 }, 'delayed message');
      await entered;
      h.tx.online.delete(1);
      release();
      expect(await delivery).toBe(true);
      expect(h.tx.eventsFor(2)).toEqual([]);
      expect(
        h.tx
          .eventsFor(3)
          .some((event) => event.type === 'chat' && event.text === 'delayed message'),
      ).toBe(true);
    },
  );

  it('keeps account blocks when a guild inviter logs out during the roster read', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    h.tx.clear();
    vi.spyOn(h.tx, 'isBlocking').mockImplementation(
      (recipient, sender, account) =>
        recipient === 2 && (account ?? (h.tx.online.has(sender) ? 101 : -1)) === 101,
    );
    const members = h.db.guildMembers.bind(h.db);
    h.db.guildMembers = async (id) => {
      h.tx.online.delete(1);
      return members(id);
    };
    expect(await h.svc.guildInvite({ ...h.actor(1), accountId: 101 }, 'Bet')).toBe('blocked');
    expect(h.tx.eventsFor(2)).toEqual([]);
    await h.svc.guildAccept(h.actor(2));
    expect(await h.db.guildMembership(2)).toBeNull();
  });

  it('routes guild chat only to guild members', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    const ok = await h.svc.guildChat(h.actor(1), 'hello guild');
    expect(ok).toBe(true);
    expect(
      h.tx
        .eventsFor(1)
        .some((e) => e.type === 'chat' && e.channel === 'guild' && e.text === 'hello guild'),
    ).toBe(true);
    expect(h.tx.eventsFor(2).some((e) => e.type === 'chat' && e.text === 'hello guild')).toBe(true);
    expect(h.tx.eventsFor(3)).toHaveLength(0); // Gimel is not in the guild
  });

  it('the snapshot carries each friend and roster member activeTitle (deed id or null)', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.friendAdd(h.actor(1), 'Gimel');
    h.db.setActiveTitle(2, 'prog_veteran');
    h.db.setActiveTitle(3, null);
    const snap = await h.svc.snapshot(1);
    const bet = snap.guild?.members.find((m) => m.name === 'Bet');
    const aleph = snap.guild?.members.find((m) => m.name === 'Aleph');
    expect(bet?.activeTitle).toBe('prog_veteran');
    expect(aleph?.activeTitle).toBeNull();
    const gimel = snap.friends.find((f) => f.name === 'Gimel');
    expect(gimel?.activeTitle).toBeNull();
    h.db.setActiveTitle(3, 'hid_saul_footnote');
    const snap2 = await h.svc.snapshot(1);
    expect(snap2.friends.find((f) => f.name === 'Gimel')?.activeTitle).toBe('hid_saul_footnote');
  });

  it('stamps the sender title (a deed id) on guild and officer chat, omitted when untitled', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    // titled sender: the deed ID rides fromTitle on every delivered copy
    const titled = { ...h.actor(1), activeTitle: 'prog_veteran' };
    expect(await h.svc.guildChat(titled, 'hail')).toBe(true);
    for (const id of [1, 2]) {
      const line = h.tx.eventsFor(id).find((e) => e.type === 'chat')!;
      expect(line.type === 'chat' && line.fromTitle).toBe('prog_veteran');
    }
    // untitled sender (null and absent alike): the key is omitted entirely
    h.tx.clear();
    expect(await h.svc.guildChat({ ...h.actor(1), activeTitle: null }, 'plain')).toBe(true);
    const plain = h.tx.eventsFor(2).find((e) => e.type === 'chat')!;
    expect('fromTitle' in plain).toBe(false);
    // officer chat stamps the same way, and omits the key untitled
    await h.svc.guildPromote(h.actor(1), 'Bet');
    h.tx.clear();
    expect(await h.svc.officerChat(titled, 'ranks')).toBe(true);
    const officer = h.tx.eventsFor(2).find((e) => e.type === 'chat')!;
    expect(officer.type === 'chat' && officer.fromTitle).toBe('prog_veteran');
    h.tx.clear();
    expect(await h.svc.officerChat({ ...h.actor(1), activeTitle: null }, 'bare')).toBe(true);
    const bareOfficer = h.tx.eventsFor(2).find((e) => e.type === 'chat')!;
    expect('fromTitle' in bareOfficer).toBe(false);
  });

  it('keeps the chat fromTitle field type identical across SocialEvent and SimEvent', () => {
    // The guild/officer relay frame is its own union member (no fromPid), but
    // the client casts it into the one SimEvent switch, so the title field
    // must stay assignment-compatible in both directions.
    type SocialTitle = Extract<SocialEvent, { type: 'chat' }>['fromTitle'];
    type SimTitle = Extract<SimEvent, { type: 'chat' }>['fromTitle'];
    const a: SocialTitle = 'prog_veteran' as SimTitle;
    const b: SimTitle = 'prog_veteran' as SocialTitle;
    expect(a).toBe(b);
  });

  it('stamps the sender class on guild and officer chat, omitted with no live meta', async () => {
    // classId rides the guild/officer relay the same way fromTitle does (the
    // same fix, for the same interest-scope reason): actorFor(session) reads
    // it off the LIVE sim meta in game.ts, so a test actor built without a
    // `cls` (no live meta) omits the key, and one built with it carries it.
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    const withClass = { ...h.actor(1), cls: 'warrior' as const };
    expect(await h.svc.guildChat(withClass, 'hail')).toBe(true);
    for (const id of [1, 2]) {
      const line = h.tx.eventsFor(id).find((e) => e.type === 'chat')!;
      expect(line.type === 'chat' && line.classId).toBe('warrior');
    }
    h.tx.clear();
    expect(await h.svc.guildChat(h.actor(1), 'no live meta')).toBe(true);
    const noMeta = h.tx.eventsFor(2).find((e) => e.type === 'chat')!;
    expect('classId' in noMeta).toBe(false);
    await h.svc.guildPromote(h.actor(1), 'Bet');
    h.tx.clear();
    expect(await h.svc.officerChat(withClass, 'ranks')).toBe(true);
    const officer = h.tx.eventsFor(2).find((e) => e.type === 'chat')!;
    expect(officer.type === 'chat' && officer.classId).toBe('warrior');
  });

  it('suppresses guild chat from a player the recipient ignores', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildInvite(h.actor(1), 'Gimel');
    await h.svc.guildAccept(h.actor(3));
    // Bet ignores Aleph
    await h.svc.blockAdd(h.actor(2), 'Aleph');
    h.tx.clear();
    const ok = await h.svc.guildChat(h.actor(1), 'hello guild');
    expect(ok).toBe(true);
    // Aleph still sees their own line; an uninvolved member (Gimel) sees it
    expect(h.tx.eventsFor(1).some((e) => e.type === 'chat' && e.text === 'hello guild')).toBe(true);
    expect(h.tx.eventsFor(3).some((e) => e.type === 'chat' && e.text === 'hello guild')).toBe(true);
    // Bet, who ignores Aleph, receives nothing
    expect(h.tx.eventsFor(2)).toHaveLength(0);
  });

  it('suppresses officer chat from an officer the recipient ignores', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildPromote(h.actor(1), 'Bet');
    // Bet ignores the Guild Master Aleph
    await h.svc.blockAdd(h.actor(2), 'Aleph');
    h.tx.clear();
    expect(await h.svc.officerChat(h.actor(1), 'officers only')).toBe(true);
    expect(h.tx.eventsFor(1).some((e) => e.type === 'chat' && e.channel === 'officer')).toBe(true);
    expect(h.tx.eventsFor(2)).toHaveLength(0);
  });

  // Guild and officer chat fan out through tx.deliver and NEVER pass the
  // routeEvents chat filter, so they must consult the ignore list here. Without
  // these two call sites, ignoring a guildmate does nothing in the one channel you
  // actually read them in, and the routeEvents tests would still be green.
  it('suppresses guild chat from a player the recipient has IGNORED', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildInvite(h.actor(1), 'Gimel');
    await h.svc.guildAccept(h.actor(3));
    // Bet ignores Aleph (an ignore, NOT a block: they are still guildmates and Bet
    // has not ignored them)
    await h.svc.ignoreAdd(h.actor(2), 'Aleph');
    h.tx.clear();

    expect(await h.svc.guildChat(h.actor(1), 'hello guild')).toBe(true);

    // the speaker still sees their own line, and an uninvolved member hears it
    expect(h.tx.eventsFor(1).some((e) => e.type === 'chat' && e.text === 'hello guild')).toBe(true);
    expect(h.tx.eventsFor(3).some((e) => e.type === 'chat' && e.text === 'hello guild')).toBe(true);
    // Bet, who ignored Aleph, receives nothing
    expect(h.tx.eventsFor(2)).toHaveLength(0);
  });

  it('suppresses officer chat from an officer the recipient has IGNORED', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildPromote(h.actor(1), 'Bet');
    await h.svc.ignoreAdd(h.actor(2), 'Aleph');
    h.tx.clear();

    expect(await h.svc.officerChat(h.actor(1), 'officers only')).toBe(true);

    expect(h.tx.eventsFor(1).some((e) => e.type === 'chat' && e.channel === 'officer')).toBe(true);
    expect(h.tx.eventsFor(2)).toHaveLength(0);
  });

  it('an unignored guildmate still hears guild chat (the negative)', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();

    expect(await h.svc.guildChat(h.actor(1), 'hello guild')).toBe(true);
    expect(h.tx.eventsFor(2).some((e) => e.type === 'chat' && e.text === 'hello guild')).toBe(true);
  });

  // Guild and officer chat fan out through tx.deliver and NEVER pass through
  // routeEvents, which is where every OTHER channel gets its sender flair attached.
  // So these two call sites are the only thing that puts an [AI] tag or a streamer's
  // links on a guild/officer line: drop them and a flagged account speaking in the
  // one channel their guild actually reads arrives bare, with no entity record to
  // fall back on if they are outside the recipient's interest scope.
  const SPEAKER_FLAIR = {
    ai: true,
    links: { twitch: 'https://twitch.tv/someone' },
  } as const;

  it('attaches the SPEAKER flair to guild chat, for every recipient', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    // Aleph (character 1) is a flagged account; Bet is not.
    h.tx.flair.set(1, { ...SPEAKER_FLAIR });
    h.tx.clear();

    expect(await h.svc.guildChat(h.actor(1), 'hello guild')).toBe(true);

    const heard = h.tx.eventsFor(2).find((e) => e.type === 'chat');
    expect(heard).toBeDefined();
    expect(heard?.type === 'chat' && heard.flair).toEqual(SPEAKER_FLAIR);
    // The speaker's own echo carries it too (the event is built once for the fan-out).
    const echo = h.tx.eventsFor(1).find((e) => e.type === 'chat');
    expect(echo?.type === 'chat' && echo.flair).toEqual(SPEAKER_FLAIR);
  });

  it('attaches the SPEAKER flair to officer chat', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildPromote(h.actor(1), 'Bet');
    h.tx.flair.set(1, { ...SPEAKER_FLAIR });
    h.tx.clear();

    expect(await h.svc.officerChat(h.actor(1), 'officers only')).toBe(true);

    const heard = h.tx.eventsFor(2).find((e) => e.type === 'chat');
    expect(heard?.type === 'chat' && heard.channel).toBe('officer');
    expect(heard?.type === 'chat' && heard.flair).toEqual(SPEAKER_FLAIR);
  });

  it('leaves an UNFLAGGED speaker guild/officer line bare (no flair key at all)', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildPromote(h.actor(1), 'Bet');
    // No h.tx.flair entry for Aleph: an ordinary player.
    h.tx.clear();

    expect(await h.svc.guildChat(h.actor(1), 'hello guild')).toBe(true);
    expect(await h.svc.officerChat(h.actor(1), 'officers only')).toBe(true);

    // undefined, NOT {}. The absence is what keeps an ordinary chat line
    // byte-unchanged on the wire, and what the client reads as "no evidence"
    // rather than "this sender has no flair".
    for (const e of h.tx.eventsFor(2)) {
      if (e.type !== 'chat') continue;
      expect(e.flair, e.channel).toBeUndefined();
    }
    expect(h.tx.eventsFor(2).filter((e) => e.type === 'chat')).toHaveLength(2);
  });

  it('blocks guild chat from a non-member', async () => {
    const ok = await h.svc.guildChat(h.actor(1), 'anyone there?');
    expect(ok).toBe(false);
    expect(h.tx.errorsFor(1).join()).toMatch(/not in a guild/i);
  });

  it('forbids the Guild Master from leaving while members remain (classic-MMO rule)', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    await h.svc.guildLeave(h.actor(1));
    expect(h.tx.errorsFor(1).join()).toMatch(/promote a new leader or disband/i);
    expect((await h.svc.snapshot(1)).guild?.rank).toBe('leader'); // still GM
  });

  it('transfers leadership explicitly, stepping the old leader down to officer', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildTransferLeader(h.actor(1), 'Bet');
    expect((await h.svc.snapshot(2)).guild?.rank).toBe('leader');
    expect((await h.db.guildMembership(1))?.rank).toBe('officer');
    // now the former leader (an officer) may leave normally
    await h.svc.guildLeave(h.actor(1));
    expect(await h.db.guildMembership(1)).toBeNull();
  });

  it('lets the Guild Master disband the whole guild', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    await h.svc.guildDisband(h.actor(1));
    expect((await h.svc.snapshot(1)).guild).toBeNull();
    expect((await h.svc.snapshot(2)).guild).toBeNull();
    expect(h.tx.textFor(2).join()).toMatch(/disbanded/i);
  });

  it('only officers+leader send and receive officer chat', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2)); // Bet is a plain member
    h.tx.clear();
    // a member can't use officer chat
    expect(await h.svc.officerChat(h.actor(2), 'secret')).toBe(false);
    expect(h.tx.errorsFor(2).join()).toMatch(/officers and the Guild Master/i);
    // promote Bet, then officer chat reaches both officers/leader
    await h.svc.guildPromote(h.actor(1), 'Bet');
    h.tx.clear();
    expect(await h.svc.officerChat(h.actor(1), 'officers only')).toBe(true);
    expect(
      h.tx
        .eventsFor(1)
        .some((e) => e.type === 'chat' && e.channel === 'officer' && e.text === 'officers only'),
    ).toBe(true);
    expect(h.tx.eventsFor(2).some((e) => e.type === 'chat' && e.channel === 'officer')).toBe(true);
  });

  it('disbands the guild when the last member leaves', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildLeave(h.actor(1));
    expect((await h.svc.snapshot(1)).guild).toBeNull();
    // a fresh create of the same name must now succeed
    await h.svc.guildCreate(h.actor(2), 'Knights');
    expect((await h.svc.snapshot(2)).guild?.name).toBe('Knights');
  });

  it('lets a leader kick a member but not the reverse', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.clear();
    await h.svc.guildKick(h.actor(2), 'Aleph'); // member can't kick
    expect(h.tx.errorsFor(2).join()).toMatch(/officers and the Guild Master/i);
    await h.svc.guildKick(h.actor(1), 'Bet'); // leader can
    expect((await h.svc.snapshot(2)).guild).toBeNull();
    expect(h.tx.textFor(2).join()).toMatch(/removed from/i);
  });

  it('prevents joining two guilds at once', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildCreate(h.actor(2), 'Raiders');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    h.tx.clear();
    await h.svc.guildInvite(h.actor(1), 'Bet');
    expect(h.tx.errorsFor(1).join()).toMatch(/already in a guild/i);
  });
});

// The Guild Bank Phase 2 stamp seam: every COMMITTED membership/rank mutation
// must reach onGuildMembershipChanged synchronously from its call site (the
// transport owner pairs the sim's name + membership stamps behind it), because
// the guild bank's officer-plus gate reads the stamped rank: a demote that only
// arrived via the async pushSnapshot path would leave a stale-officer window.
// Refused mutations must stamp NOTHING.
describe('guild membership stamps (onGuildMembershipChanged)', () => {
  let h: ReturnType<typeof setup>;
  const G = { guildId: 1, guildName: 'Iron Vanguard' }; // FakeDb ids start at 1
  beforeEach(async () => {
    h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
    h.add(3, 'Gimel');
    h.tx.setOnline(1);
    h.tx.setOnline(2);
    h.tx.setOnline(3);
  });
  const joinBet = async () => {
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
  };

  it('create stamps the founder as leader, exactly once', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    expect(h.tx.membershipStamps).toEqual([
      { id: 1, membership: { ...G, rank: 'leader', bankRights: [...GUILD_BANK_RIGHTS] } },
    ]);
  });

  it('a refused create (name taken / already in a guild) stamps nothing', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    h.tx.membershipStamps = [];
    await h.svc.guildCreate(h.actor(2), 'Iron Vanguard'); // name taken
    await h.svc.guildCreate(h.actor(1), 'Second Banner'); // already in a guild
    await h.svc.guildCreate(h.actor(3), 'x'); // invalid name
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('accept stamps the joiner as member; an expired invite stamps nothing', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    h.tx.membershipStamps = [];
    await joinBet();
    expect(h.tx.membershipStamps).toEqual([
      { id: 2, membership: { ...G, rank: 'member', bankRights: [] } },
    ]);
    h.tx.membershipStamps = [];
    await h.svc.guildAccept(h.actor(3)); // no invite at all
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('promote and demote stamp the target with the new rank; a refused rank change stamps nothing', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    h.tx.membershipStamps = [];
    await h.svc.guildPromote(h.actor(1), 'Bet');
    expect(h.tx.membershipStamps).toEqual([
      { id: 2, membership: { ...G, rank: 'officer', bankRights: [...GUILD_BANK_RIGHTS] } },
    ]);
    h.tx.membershipStamps = [];
    await h.svc.guildDemote(h.actor(1), 'Bet');
    expect(h.tx.membershipStamps).toEqual([
      { id: 2, membership: { ...G, rank: 'member', bankRights: [] } },
    ]);
    h.tx.membershipStamps = [];
    await h.svc.guildDemote(h.actor(2), 'Aleph'); // not the leader: refused
    await h.svc.guildPromote(h.actor(1), 'Gimel'); // not in the guild: refused
    await h.svc.guildDemote(h.actor(1), 'Bet'); // already member: refused
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('a promote whose UPDATE matched no row (target left mid-flight) stamps NOTHING', async () => {
    // The privilege-escalation race the predicated setGuildRank closes: the
    // leader promotes Bet, but Bet's removal commits between the rank step's
    // membership read and its UPDATE. The write matches zero rows, so the
    // service must refuse and never stamp the officer rank the DB refused
    // (the guild bank's officer gate honors the stamp, and a removed
    // character gets no corrective push).
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    const realSetGuildRank = h.db.setGuildRank.bind(h.db);
    h.db.setGuildRank = async (c, guildId, rank) => {
      // Outside this process's per-guild queue (another realm process).
      await h.db.removeGuildMember(2, 1);
      return realSetGuildRank(c, guildId, rank);
    };
    h.tx.membershipStamps = [];
    await h.svc.guildPromote(h.actor(1), 'Bet');
    expect(h.tx.membershipStamps).toEqual([]);
    expect(await h.db.guildMembership(2)).toBeNull();
  });

  it('a promote racing a guild SWITCH cannot rewrite the new guild or stamp the old one', async () => {
    // Same window, worse shape: Bet leaves guild A and founds guild B before
    // A's promote UPDATE lands. The guild_id predicate must miss (B's row is
    // untouched) and no stamp may assert an officer rank in A.
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    const realSetGuildRank = h.db.setGuildRank.bind(h.db);
    h.db.setGuildRank = async (c, guildId, rank) => {
      await h.db.removeGuildMember(2, 1);
      await h.svc.guildCreate(h.actor(2), 'Second Banner');
      return realSetGuildRank(c, guildId, rank);
    };
    h.tx.membershipStamps = [];
    await h.svc.guildPromote(h.actor(1), 'Bet');
    // The create's leader stamp for guild B, and nothing else: no officer-in-A stamp, and B's row keeps its leader rank.
    expect(h.tx.membershipStamps).toEqual([
      {
        id: 2,
        membership: {
          guildId: 2,
          guildName: 'Second Banner',
          rank: 'leader',
          bankRights: [...GUILD_BANK_RIGHTS],
        },
      },
    ]);
    expect(await h.db.guildMembership(2)).toMatchObject({
      guildId: 2,
      guildName: 'Second Banner',
      rank: 'leader',
    });
  });

  // Two authority changes in one guild must finish in order: each reads the
  // ladder or the roster, waits on the database, then stamps the live bank
  // rights. Interleaved, the stale one could stamp last and keep rights the
  // guild had just taken away.
  const gate = () => {
    let open = () => {};
    const wait = new Promise<void>((res) => {
      open = res;
    });
    return { open, wait };
  };
  const settle = () => new Promise((res) => setTimeout(res, 0));
  const lastStamp = (id: number) =>
    h.tx.membershipStamps.filter((s) => s.id === id).at(-1)?.membership;
  const noBankLadder = () =>
    defaultGuildRankLadder().map((r) => (r.id === 'officer' ? { ...r, perms: [] } : r));

  it('a promote overlapping a ladder save cannot stamp rights the save took away', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    const held = gate();
    const real = h.db.setGuildRank.bind(h.db);
    h.db.setGuildRank = async (c, guildId, rank) => {
      const moved = await real(c, guildId, rank);
      await held.wait; // the promote already read the OLD ladder
      return moved;
    };
    const promote = h.svc.guildPromote(h.actor(1), 'Bet');
    await settle();
    const save = h.svc.guildSetRanks(h.actor(1), noBankLadder());
    await settle();
    held.open();
    await Promise.all([promote, save]);
    expect((await h.db.guildMembership(2))?.rank).toBe('officer');
    expect(lastStamp(2)).toEqual({ ...G, rank: 'member', bankRights: [] });
  });

  it('a disband overlapping a ladder save leaves nobody stamped into the dead guild', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    const held = gate();
    const real = h.db.guildMembers.bind(h.db);
    let first = true;
    h.db.guildMembers = async (guildId) => {
      const rows = await real(guildId);
      if (first) {
        first = false;
        await held.wait; // the save already read the full roster
      }
      return rows;
    };
    const save = h.svc.guildSetRanks(h.actor(1), defaultGuildRankLadder());
    await settle();
    const disband = h.svc.guildDisband(h.actor(1));
    await settle();
    held.open();
    await Promise.all([save, disband]);
    expect(await h.db.guildMembership(2)).toBeNull();
    expect(lastStamp(1)).toBeNull();
    expect(lastStamp(2)).toBeNull();
  });

  it('a leave overlapping a ladder save cannot be stamped back into the guild', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    await h.svc.guildPromote(h.actor(1), 'Bet');
    const held = gate();
    const real = h.db.guildMembers.bind(h.db);
    let first = true;
    h.db.guildMembers = async (guildId) => {
      const rows = await real(guildId);
      if (first) {
        first = false;
        await held.wait; // the save already read Bet as a member
      }
      return rows;
    };
    const save = h.svc.guildSetRanks(h.actor(1), defaultGuildRankLadder());
    await settle();
    const leave = h.svc.guildLeave(h.actor(2));
    await settle();
    held.open();
    await Promise.all([save, leave]);
    expect(await h.db.guildMembership(2)).toBeNull();
    expect(lastStamp(2)).toBeNull();
  });

  // The job ahead of a queued one can change the very facts it was allowed on.
  // Each pair below holds the first job open inside the database, starts the
  // second (whose early check still passes), then lets both finish.
  const overlap = async (
    method: 'transferGuildLeader' | 'setGuildRank' | 'setGuildRankLadder' | 'addGuildMemberAtomic',
    first: () => Promise<unknown>,
    second: () => Promise<unknown>,
  ) => {
    const held = gate();
    const db = h.db as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
    const real = db[method].bind(h.db);
    db[method] = async (...args) => {
      db[method] = real;
      await held.wait;
      const result = await real(...args);
      await settle(); // committed, not yet stamped
      return result;
    };
    const a = first();
    await settle();
    const b = second();
    await settle();
    held.open();
    await Promise.all([a, b]);
  };
  const joinGimel = async () => {
    await h.svc.guildInvite(h.actor(1), 'Gimel');
    await h.svc.guildAccept(h.actor(3));
  };
  // Aleph leads, Bet is an officer, Gimel a member.
  const trio = async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    await h.svc.guildPromote(h.actor(1), 'Bet');
    await joinGimel();
    h.tx.clear();
    h.tx.membershipStamps = [];
  };
  const rankOf = async (id: number) => (await h.db.guildMembership(id))?.rank ?? null;

  it('a kick cannot remove a member who was just handed leadership', async () => {
    await trio();
    await overlap(
      'transferGuildLeader',
      () => h.svc.guildTransferLeader(h.actor(1), 'Gimel'),
      () => h.svc.guildKick(h.actor(2), 'Gimel'),
    );
    expect(await rankOf(3)).toBe('leader');
    expect(lastStamp(3)?.rank).toBe('leader');
    expect(h.tx.errorsFor(2)).toEqual(['You cannot remove the Guild Master.']);
  });

  it('a leave is refused once the leaver has been handed leadership', async () => {
    await trio();
    await overlap(
      'transferGuildLeader',
      () => h.svc.guildTransferLeader(h.actor(1), 'Gimel'),
      () => h.svc.guildLeave(h.actor(3)),
    );
    expect(await rankOf(3)).toBe('leader');
    expect(lastStamp(3)?.rank).toBe('leader');
  });

  it('a disband is refused once the leader has handed leadership over', async () => {
    await trio();
    await overlap(
      'transferGuildLeader',
      () => h.svc.guildTransferLeader(h.actor(1), 'Bet'),
      () => h.svc.guildDisband(h.actor(1)),
    );
    expect(h.db.guildCount()).toBe(1);
    expect(await rankOf(2)).toBe('leader');
    expect(h.tx.errorsFor(1)).toEqual(['Only the Guild Master may disband the guild.']);
  });

  it('a kick is refused once its actor has been demoted, or their rank lost the permission', async () => {
    await trio();
    await overlap(
      'setGuildRank',
      () => h.svc.guildDemote(h.actor(1), 'Bet'),
      () => h.svc.guildKick(h.actor(2), 'Gimel'),
    );
    expect(await rankOf(3)).toBe('member');
    await h.svc.guildPromote(h.actor(1), 'Bet');
    await overlap(
      'setGuildRankLadder',
      () => h.svc.guildSetRanks(h.actor(1), noBankLadder()), // an officer with no permissions
      () => h.svc.guildKick(h.actor(2), 'Gimel'),
    );
    expect(await rankOf(3)).toBe('member');
  });

  it('a kick is refused once its target has been promoted beside the actor', async () => {
    await trio();
    await overlap(
      'setGuildRank',
      () => h.svc.guildPromote(h.actor(1), 'Gimel'),
      () => h.svc.guildKick(h.actor(2), 'Gimel'),
    );
    expect(await rankOf(3)).toBe('officer');
    expect(lastStamp(3)?.rank).toBe('officer');
  });

  it('a kick overlapping an accept cannot be stamped back into the guild', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Gimel');
    const realAdd = h.db.addGuildMemberAtomic.bind(h.db);
    let kick: Promise<void> | undefined;
    h.db.addGuildMemberAtomic = async (...args) => {
      const result = await realAdd(...args);
      kick = h.svc.guildKick(h.actor(1), 'Gimel'); // seated, not yet stamped
      await settle();
      return result;
    };
    await h.svc.guildAccept(h.actor(3));
    await kick;
    expect(await rankOf(3)).toBeNull();
    expect(lastStamp(3)).toBeNull();
  });

  it('a promote queued behind a ladder save stamps the NEW rights', async () => {
    await trio();
    await overlap(
      'setGuildRankLadder',
      () => h.svc.guildSetRanks(h.actor(1), noBankLadder()),
      () => h.svc.guildPromote(h.actor(1), 'Gimel'),
    );
    expect(await rankOf(3)).toBe('officer');
    expect(lastStamp(3)).toEqual({ ...G, rank: 'member', bankRights: [] });
  });

  it('a leave overlapping a promote cannot be stamped back into the guild', async () => {
    await trio();
    await overlap(
      'setGuildRank',
      () => h.svc.guildPromote(h.actor(1), 'Gimel'),
      () => h.svc.guildLeave(h.actor(3)),
    );
    expect(await rankOf(3)).toBeNull();
    expect(lastStamp(3)).toBeNull();
  });

  it('a kick whose target moved to another guild first removes and stamps nothing', async () => {
    await trio();
    const real = h.db.removeGuildMember.bind(h.db);
    h.db.removeGuildMember = async (c, guildId) => {
      // Outside this process's per-guild queue (another realm process).
      await real(3, 1);
      await h.db.createGuildWithLeader('Second Banner', 3);
      return real(c, guildId);
    };
    await h.svc.guildKick(h.actor(1), 'Gimel');
    expect(await h.db.guildMembership(3)).toMatchObject({ guildId: 2, rank: 'leader' });
    expect(h.tx.membershipStamps).toEqual([]);
    expect(h.tx.errorsFor(1)).toEqual(['Gimel is not in your guild.']);
  });

  it('a ladder save whose roster read fails changes nothing', async () => {
    await trio();
    h.db.guildMembers = async () => {
      throw new Error('database unavailable');
    };
    await expect(h.svc.guildSetRanks(h.actor(1), noBankLadder())).rejects.toThrow();
    expect(await h.db.guildRanks(1)).toEqual(defaultGuildRankLadder());
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('kick stamps the target null (even offline); a refused kick stamps nothing', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    h.tx.setOffline(2); // the stamp seam records regardless; the owner no-ops offline
    h.tx.membershipStamps = [];
    await h.svc.guildKick(h.actor(1), 'Bet');
    expect(h.tx.membershipStamps).toEqual([{ id: 2, membership: null }]);
    h.tx.membershipStamps = [];
    await h.svc.guildKick(h.actor(1), 'Gimel'); // not in the guild: refused
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('leave stamps the leaver null in both arms (others remain / last member out)', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    h.tx.membershipStamps = [];
    await h.svc.guildLeave(h.actor(2)); // others remain
    expect(h.tx.membershipStamps).toEqual([{ id: 2, membership: null }]);
    h.tx.membershipStamps = [];
    await h.svc.guildLeave(h.actor(1)); // last member out: the disband arm
    expect(h.tx.membershipStamps).toEqual([{ id: 1, membership: null }]);
    // A blocked leave (leader with members remaining) stamps nothing.
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard II');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.membershipStamps = [];
    await h.svc.guildLeave(h.actor(1)); // refused: must transfer or disband first
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('leader transfer stamps BOTH rows: target to leader, former leader to officer', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    h.tx.membershipStamps = [];
    await h.svc.guildTransferLeader(h.actor(1), 'Bet');
    expect(h.tx.membershipStamps).toEqual([
      { id: 2, membership: { ...G, rank: 'leader', bankRights: [...GUILD_BANK_RIGHTS] } },
      { id: 1, membership: { ...G, rank: 'officer', bankRights: [...GUILD_BANK_RIGHTS] } },
    ]);
    h.tx.membershipStamps = [];
    await h.svc.guildTransferLeader(h.actor(1), 'Bet'); // no longer leader: refused
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('disband stamps EVERY member null, online or offline', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await joinBet();
    await h.svc.guildInvite(h.actor(1), 'Gimel');
    await h.svc.guildAccept(h.actor(3));
    h.tx.setOffline(3); // offline members clear too (they re-stamp null at next join)
    h.tx.membershipStamps = [];
    await h.svc.guildDisband(h.actor(1));
    const stamps = [...h.tx.membershipStamps].sort((a, b) => a.id - b.id);
    expect(stamps).toEqual([
      { id: 1, membership: null },
      { id: 2, membership: null },
      { id: 3, membership: null },
    ]);
    h.tx.membershipStamps = [];
    await h.svc.guildDisband(h.actor(1)); // no guild anymore: refused
    expect(h.tx.membershipStamps).toEqual([]);
  });
});

describe('guild atomicity (#149)', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
    h.tx.setOnline(1);
    h.tx.setOnline(2);
  });

  it('two racing guild_create packets from one character leave no orphan guild', async () => {
    // Both calls pass the "are you already in a guild?" check before either
    // writes its member row. The non-atomic flow created two guilds and orphaned
    // the leaderless second one; the atomic create must produce exactly one.
    await Promise.all([
      h.svc.guildCreate(h.actor(1), 'Iron Vanguard'),
      h.svc.guildCreate(h.actor(1), 'Storm Wardens'),
    ]);
    expect(h.db.guildCount()).toBe(1);
    const snap = await h.svc.snapshot(1);
    expect(snap.guild?.rank).toBe('leader');
    expect(snap.guild?.members.map((m) => m.name)).toEqual(['Aleph']);
  });

  it('refuses to create a second guild when already in one (no orphan)', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    h.tx.clear();
    await h.svc.guildCreate(h.actor(1), 'Raiders');
    expect(h.tx.errorsFor(1).join()).toMatch(/already in a guild/i);
    expect(h.db.guildCount()).toBe(1);
  });

  it('guildAccept surfaces a full guild reported by the atomic add', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    h.db.addGuildMemberAtomic = async () => 'full';
    await h.svc.guildAccept(h.actor(2));
    expect(h.tx.errorsFor(2).join()).toMatch(/full/i);
    expect((await h.svc.snapshot(2)).guild).toBeNull();
  });

  it('guildAccept surfaces a vanished guild reported by the atomic add', async () => {
    await h.svc.guildCreate(h.actor(1), 'Knights');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    h.db.addGuildMemberAtomic = async () => 'no_guild';
    await h.svc.guildAccept(h.actor(2));
    expect(h.tx.errorsFor(2).join()).toMatch(/no longer exists/i);
    expect((await h.svc.snapshot(2)).guild).toBeNull();
  });

  it('two racing /gleader transfers to different targets never both succeed', async () => {
    // Both calls read "actor is still Guild Master" before either write
    // lands. The non-atomic flow (two independent setGuildRank writes with
    // no lock or re-check between them) let both promotions through, so the
    // guild ended up with two members simultaneously ranked leader.
    h.add(3, 'Cee');
    h.tx.setOnline(3);
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildInvite(h.actor(1), 'Cee');
    await h.svc.guildAccept(h.actor(3));
    h.tx.clear();

    await Promise.all([
      h.svc.guildTransferLeader(h.actor(1), 'Bet'),
      h.svc.guildTransferLeader(h.actor(1), 'Cee'),
    ]);

    const guildId = (await h.db.guildMembership(1))!.guildId;
    const leaders = (await h.db.guildMembers(guildId)).filter((m) => m.rank === 'leader');
    expect(leaders).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Guild calendar events: officer-gated create/remove, validation, the snapshot
// lane, and the structured calendarResult outcomes the client localizes.
// ---------------------------------------------------------------------------

describe('guild calendar events', () => {
  // The fake clock starts at epoch 1000ms, so "today" is 1970-01-01.
  const TODAY = '1970-01-01';
  const NEXT_WEEK = '1970-01-08';

  async function guildOf3() {
    const h = setup();
    h.add(1, 'Lead');
    h.add(2, 'Officer');
    h.add(3, 'Member');
    await h.svc.guildCreate(h.actor(1), 'Night Watch');
    await h.svc.guildInvite(h.actor(1), 'Officer');
    // invites need the target online
    return h;
  }

  async function seatedGuild() {
    const h = setup();
    h.add(1, 'Lead');
    h.add(2, 'Officer');
    h.add(3, 'Member');
    h.tx.setOnline(2);
    h.tx.setOnline(3);
    await h.svc.guildCreate(h.actor(1), 'Night Watch');
    await h.svc.guildInvite(h.actor(1), 'Officer');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildInvite(h.actor(1), 'Member');
    await h.svc.guildAccept(h.actor(3));
    await h.svc.guildPromote(h.actor(1), 'Officer');
    h.tx.clear();
    return h;
  }

  function resultsFor(h: Awaited<ReturnType<typeof seatedGuild>>, id: number): string[] {
    return h.tx
      .eventsFor(id)
      .filter((e) => e.type === 'calendarResult')
      .map((e: any) => e.code);
  }

  it('lets the leader and officers book events; members see them in the snapshot', async () => {
    const h = await seatedGuild();
    await h.svc.guildEventCreate(h.actor(1), {
      day: NEXT_WEEK,
      hour: 20,
      title: 'Crypt night',
      note: 'Bring water.',
    });
    await h.svc.guildEventCreate(h.actor(2), {
      day: TODAY,
      hour: null,
      title: 'Fishing derby',
      note: '',
    });
    expect(resultsFor(h, 1)).toEqual(['created']);
    expect(resultsFor(h, 2)).toEqual(['created']);
    const snap = await h.svc.snapshot(3);
    expect(snap.guild?.events.map((e) => e.title)).toEqual(['Fishing derby', 'Crypt night']);
    expect(snap.guild?.events[1]).toMatchObject({ day: NEXT_WEEK, hour: 20, createdBy: 'Lead' });
  });

  it('refuses a plain member, a non-member, and bad input', async () => {
    const h = await seatedGuild();
    await h.svc.guildEventCreate(h.actor(3), { day: NEXT_WEEK, hour: 20, title: 'X', note: '' });
    expect(resultsFor(h, 3)).toEqual(['notOfficer']);
    h.add(9, 'Loner');
    await h.svc.guildEventCreate(h.actor(9), { day: NEXT_WEEK, hour: 20, title: 'X', note: '' });
    expect(resultsFor(h, 9)).toEqual(['notInGuild']);
    await h.svc.guildEventCreate(h.actor(1), { day: 'not-a-day', hour: 20, title: 'X', note: '' });
    await h.svc.guildEventCreate(h.actor(1), { day: '1970-02-30', hour: 20, title: 'X', note: '' });
    await h.svc.guildEventCreate(h.actor(1), { day: '1969-12-01', hour: 20, title: 'X', note: '' });
    await h.svc.guildEventCreate(h.actor(1), { day: NEXT_WEEK, hour: 20, title: '   ', note: '' });
    expect(resultsFor(h, 1)).toEqual(['badInput', 'badInput', 'badInput', 'badInput']);
    expect((await h.svc.snapshot(1)).guild?.events).toHaveLength(0);
  });

  it('caps the upcoming calendar and reports calendarFull', async () => {
    const h = await seatedGuild();
    for (let i = 0; i < 25; i++) {
      await h.svc.guildEventCreate(h.actor(1), {
        day: NEXT_WEEK,
        hour: null,
        title: `Event ${i}`,
        note: '',
      });
    }
    await h.svc.guildEventCreate(h.actor(1), {
      day: NEXT_WEEK,
      hour: null,
      title: 'One too many',
      note: '',
    });
    expect(resultsFor(h, 1).filter((c) => c === 'calendarFull')).toHaveLength(1);
    expect((await h.svc.snapshot(1)).guild?.events).toHaveLength(25);
  });

  it('removes events (officer+ only) and reports eventGone for a stale id', async () => {
    const h = await seatedGuild();
    await h.svc.guildEventCreate(h.actor(1), {
      day: NEXT_WEEK,
      hour: 19,
      title: 'Raid',
      note: '',
    });
    const evId = (await h.svc.snapshot(1)).guild?.events[0]?.id;
    if (evId === undefined) throw new Error('event not created');
    h.tx.clear();
    await h.svc.guildEventRemove(h.actor(3), evId);
    expect(resultsFor(h, 3)).toEqual(['notOfficer']);
    await h.svc.guildEventRemove(h.actor(2), evId);
    expect(resultsFor(h, 2)).toEqual(['removed']);
    await h.svc.guildEventRemove(h.actor(2), evId);
    expect(resultsFor(h, 2)).toEqual(['removed', 'eventGone']);
    expect((await h.svc.snapshot(1)).guild?.events).toHaveLength(0);
  });

  it('pushes a fresh snapshot to online members after create and remove', async () => {
    const h = await seatedGuild();
    await h.svc.guildEventCreate(h.actor(2), {
      day: NEXT_WEEK,
      hour: null,
      title: 'Meet',
      note: '',
    });
    expect(h.tx.snapshotCount.get(2) ?? 0).toBeGreaterThan(0);
    expect(h.tx.snapshotCount.get(3) ?? 0).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Guild billboard (motd): officer-gated set/clear, the server clamp, the
// snapshot lane, and the structured motdResult outcomes the client localizes.
// ---------------------------------------------------------------------------

describe('guild billboard (motd)', () => {
  // Leader (1) + officer (2) + member (3), officers/member online, motdResult
  // lane cleared; the seatedGuild recipe from the calendar suite.
  async function seatedGuild() {
    const h = setup();
    h.add(1, 'Lead');
    h.add(2, 'Officer');
    h.add(3, 'Member');
    h.tx.setOnline(2);
    h.tx.setOnline(3);
    await h.svc.guildCreate(h.actor(1), 'Night Watch');
    await h.svc.guildInvite(h.actor(1), 'Officer');
    await h.svc.guildAccept(h.actor(2));
    await h.svc.guildInvite(h.actor(1), 'Member');
    await h.svc.guildAccept(h.actor(3));
    await h.svc.guildPromote(h.actor(1), 'Officer');
    h.tx.clear();
    return h;
  }

  function resultsFor(h: Awaited<ReturnType<typeof seatedGuild>>, id: number): string[] {
    return h.tx
      .eventsFor(id)
      .filter((e) => e.type === 'motdResult')
      .map((e: any) => e.code);
  }

  it('lets an officer set the billboard; the snapshot carries text + setter', async () => {
    const h = await seatedGuild();
    await h.svc.guildSetMotd(h.actor(2), 'Raid night Friday. Discord: discord.gg/example');
    expect(resultsFor(h, 2)).toEqual(['set']);
    const snap = await h.svc.snapshot(3);
    expect(snap.guild?.motd).toBe('Raid night Friday. Discord: discord.gg/example');
    expect(snap.guild?.motdSetBy).toBe('Officer');
  });

  it('lets the leader set the billboard', async () => {
    const h = await seatedGuild();
    await h.svc.guildSetMotd(h.actor(1), 'Welcome to Night Watch');
    expect(resultsFor(h, 1)).toEqual(['set']);
    const snap = await h.svc.snapshot(1);
    expect(snap.guild?.motd).toBe('Welcome to Night Watch');
    expect(snap.guild?.motdSetBy).toBe('Lead');
  });

  it('denies a plain member with notOfficer and writes nothing', async () => {
    const h = await seatedGuild();
    await h.svc.guildSetMotd(h.actor(1), 'Original');
    h.tx.clear();
    await h.svc.guildSetMotd(h.actor(3), 'Member takeover');
    expect(resultsFor(h, 3)).toEqual(['notOfficer']);
    const snap = await h.svc.snapshot(3);
    expect(snap.guild?.motd).toBe('Original');
    expect(snap.guild?.motdSetBy).toBe('Lead');
  });

  it('denies a character with no guild with notInGuild', async () => {
    const h = await seatedGuild();
    h.add(9, 'Loner');
    await h.svc.guildSetMotd(h.actor(9), 'Hello?');
    expect(resultsFor(h, 9)).toEqual(['notInGuild']);
  });

  it('trims and clamps the text to 240 characters (241 in, 240 stored)', async () => {
    const h = await seatedGuild();
    await h.svc.guildSetMotd(h.actor(2), `  ${'x'.repeat(241)}  `);
    const snap = await h.svc.snapshot(2);
    expect(snap.guild?.motd).toBe('x'.repeat(240));
    expect(snap.guild?.motd).toHaveLength(240);
  });

  it('never stores a lone surrogate when the clamp lands inside an astral pair', async () => {
    const h = await seatedGuild();
    // 239 ascii chars + an astral codepoint (2 UTF-16 units): the 240 slice
    // would cut the pair in half; the stored text drops the orphaned half.
    await h.svc.guildSetMotd(h.actor(2), `${'x'.repeat(239)}\u{1F600}`);
    const snap = await h.svc.snapshot(2);
    expect(snap.guild?.motd).toBe('x'.repeat(239));
    // and a well-formed message is untouched
    expect([...(snap.guild?.motd ?? '')].every((c) => !/[\uD800-\uDFFF]/.test(c))).toBe(true);
  });

  it('an empty (or whitespace-only) message clears the billboard and its attribution', async () => {
    const h = await seatedGuild();
    await h.svc.guildSetMotd(h.actor(2), 'Something');
    await h.svc.guildSetMotd(h.actor(1), '   ');
    expect(resultsFor(h, 1)).toEqual(['set']);
    const snap = await h.svc.snapshot(2);
    expect(snap.guild?.motd).toBe('');
    expect(snap.guild?.motdSetBy).toBe('');
  });

  it('pushes a fresh snapshot to every ONLINE guild member, and not to outsiders', async () => {
    const h = await seatedGuild();
    h.add(9, 'Loner');
    h.tx.setOnline(9);
    await h.svc.guildSetMotd(h.actor(2), 'Meeting at dusk');
    expect(h.tx.snapshotCount.get(2) ?? 0).toBeGreaterThan(0);
    expect(h.tx.snapshotCount.get(3) ?? 0).toBeGreaterThan(0);
    expect(h.tx.snapshotCount.get(9) ?? 0).toBe(0);
  });

  it('a fresh guild starts with an empty billboard', async () => {
    const h = await seatedGuild();
    const snap = await h.svc.snapshot(1);
    expect(snap.guild?.motd).toBe('');
    expect(snap.guild?.motdSetBy).toBe('');
  });
});

// ---------------------------------------------------------------------------
// Deed unlock broadcast: marquee unlocks fan out to online guildmates and to
// the players who friended the earner. The caller (game.ts) owns the marquee
// bar, the retro gate, and the opt-out; this layer owns audience resolution,
// the ignore filter, and the id-based event shape.
// ---------------------------------------------------------------------------

// Earner 1 leads a guild seating 2 and 3; 4 follows the earner from outside
// the guild; 5 is unrelated. Shared by broadcastDeedUnlock and its Phase 18
// sibling broadcastIllumination, which fan out to the same audience.
async function deedSetup() {
  const h = setup();
  h.add(1, 'Earner');
  h.add(2, 'Guildie');
  h.add(3, 'Officerin');
  h.add(4, 'Follower');
  h.add(5, 'Stranger');
  for (const id of [1, 2, 3, 4, 5]) h.tx.setOnline(id);
  const created = await h.db.createGuildWithLeader('Bookbinders', 1);
  if ('error' in created) throw new Error('guild seed failed');
  await h.db.addGuildMemberAtomic(created.guildId, 2, 'member');
  await h.db.addGuildMemberAtomic(created.guildId, 3, 'officer');
  await h.db.addFriend(4, 1); // 4 put the earner on THEIR list
  return h;
}

describe('broadcastDeedUnlock', () => {
  it('delivers one id-based frame to online guildmates and followers, never the earner', async () => {
    const h = await deedSetup();
    await h.svc.broadcastDeedUnlock(h.actor(1), 'prog_veteran');
    // The exact wire shape: ids and the earner's name only. Pinning the FULL
    // object also proves no `text` field rides along (the server never sends
    // English for this event; the client composes the visible line).
    const expected = { type: 'deedBroadcast', characterName: 'Earner', deedId: 'prog_veteran' };
    expect(h.tx.eventsFor(2)).toEqual([expected]);
    expect(h.tx.eventsFor(3)).toEqual([expected]);
    expect(h.tx.eventsFor(4)).toEqual([expected]);
    expect(h.tx.eventsFor(1)).toEqual([]); // the earner's toast is client-side
    expect(h.tx.eventsFor(5)).toEqual([]); // strangers never hear it
  });

  it('skips offline members and recipients who ignore the earner', async () => {
    const h = await deedSetup();
    h.tx.setOffline(2);
    await h.db.addBlock(3, 1); // 3 ignores the earner
    await h.svc.broadcastDeedUnlock(h.actor(1), 'cmb_thunzharr');
    expect(h.tx.eventsFor(2)).toEqual([]);
    expect(h.tx.eventsFor(3)).toEqual([]);
    expect(h.tx.eventsFor(4)).toHaveLength(1);
  });

  it('skips a recipient the earner has ignored', async () => {
    const h = await deedSetup();
    await h.db.addBlock(1, 2); // the earner blocks guildmate 2
    await h.db.addBlock(1, 4); // and follower 4 (blockAdd cannot unfriend THEIR edge)
    await h.svc.broadcastDeedUnlock(h.actor(1), 'prog_veteran');
    expect(h.tx.eventsFor(2)).toEqual([]);
    expect(h.tx.eventsFor(4)).toEqual([]);
    expect(h.tx.eventsFor(3)).toHaveLength(1); // unblocked guildmate still hears it
  });

  it('delivers exactly once to a follower who is also a guildmate', async () => {
    const h = await deedSetup();
    await h.db.addFriend(2, 1); // guildmate 2 also follows the earner
    await h.svc.broadcastDeedUnlock(h.actor(1), 'prog_veteran');
    expect(h.tx.eventsFor(2)).toHaveLength(1);
  });

  it('is a quiet no-op for a guildless earner nobody follows', async () => {
    const h = setup();
    h.add(9, 'Hermit');
    h.tx.setOnline(9);
    await h.svc.broadcastDeedUnlock(h.actor(9), 'prog_veteran');
    expect(h.tx.delivered.size).toBe(0);
  });

  it('keeps the SocialEvent and SimEvent declarations structurally identical', () => {
    // The event is declared in BOTH unions (SocialEvent for server delivery,
    // SimEvent so the one client event switch stays well-typed) and the client
    // casts one to the other on the events-frame passthrough. A field added or
    // retyped on either side alone reds tsc here: the literal must satisfy the
    // SocialEvent arm AND annotate as the SimEvent arm, and flow back. The
    // runtime toEqual below is a tautology (one object compared with itself);
    // the pin lives in the annotations, enforced by tsc --noEmit, not vitest.
    const fromSocial: Extract<SimEvent, { type: 'deedBroadcast' }> = {
      type: 'deedBroadcast',
      characterName: 'Earner',
      deedId: 'prog_veteran',
    } satisfies Extract<SocialEvent, { type: 'deedBroadcast' }>;
    const fromSim: Extract<SocialEvent, { type: 'deedBroadcast' }> = fromSocial;
    expect(fromSim).toEqual(fromSocial);
  });
});

// ---------------------------------------------------------------------------
// Reliquary Illumination broadcast (Phase 18): first-ever page Illuminations
// fan out to the same audience as marquee deed unlocks. The caller (game.ts)
// owns the first-ever gate, the retro gate, the fail-closed page validation,
// and the opt-out; this layer owns audience resolution, the block filters,
// and the id-based event shape, exactly as for broadcastDeedUnlock.
// ---------------------------------------------------------------------------

describe('broadcastIllumination', () => {
  const PAGE_ID = 'conquerors_thunzharr';

  it('delivers one id-based illumination frame to guildmates and followers, never the earner', async () => {
    const h = await deedSetup();
    await h.svc.broadcastIllumination(h.actor(1), PAGE_ID);
    // The exact wire shape: the page id and the earner's name only. Pinning
    // the FULL object also proves no `text` field rides along (the server
    // never sends English for this event; the client composes the line from
    // reliquary_i18n plus its own chrome key).
    const expected = {
      type: 'reliquaryIlluminationBroadcast',
      characterName: 'Earner',
      pageId: PAGE_ID,
    };
    expect(h.tx.eventsFor(2)).toEqual([expected]);
    expect(h.tx.eventsFor(3)).toEqual([expected]);
    expect(h.tx.eventsFor(4)).toEqual([expected]);
    expect(h.tx.eventsFor(1)).toEqual([]); // the earner's banner is client-side
    expect(h.tx.eventsFor(5)).toEqual([]); // strangers never hear it
  });

  it('skips offline members and recipients who ignore the illumination earner', async () => {
    const h = await deedSetup();
    h.tx.setOffline(2);
    await h.db.addBlock(3, 1); // 3 ignores the earner
    await h.svc.broadcastIllumination(h.actor(1), PAGE_ID);
    expect(h.tx.eventsFor(2)).toEqual([]);
    expect(h.tx.eventsFor(3)).toEqual([]);
    expect(h.tx.eventsFor(4)).toHaveLength(1);
  });

  it('skips a recipient the illumination earner has ignored', async () => {
    const h = await deedSetup();
    await h.db.addBlock(1, 2); // the earner blocks guildmate 2
    await h.db.addBlock(1, 4); // and follower 4 (blockAdd cannot unfriend THEIR edge)
    await h.svc.broadcastIllumination(h.actor(1), PAGE_ID);
    expect(h.tx.eventsFor(2)).toEqual([]);
    expect(h.tx.eventsFor(4)).toEqual([]);
    expect(h.tx.eventsFor(3)).toHaveLength(1); // unblocked guildmate still hears it
  });

  it('delivers the illumination exactly once to a follower who is also a guildmate', async () => {
    const h = await deedSetup();
    await h.db.addFriend(2, 1); // guildmate 2 also follows the earner
    await h.svc.broadcastIllumination(h.actor(1), PAGE_ID);
    expect(h.tx.eventsFor(2)).toHaveLength(1);
  });

  it('is a quiet no-op for a guildless illumination earner nobody follows', async () => {
    const h = setup();
    h.add(9, 'Hermit');
    h.tx.setOnline(9);
    await h.svc.broadcastIllumination(h.actor(9), PAGE_ID);
    expect(h.tx.delivered.size).toBe(0);
  });

  it('keeps the illumination SocialEvent and SimEvent declarations structurally identical', () => {
    // The deedBroadcast pin's Phase 18 twin: the literal must satisfy the
    // SocialEvent arm AND annotate as the SimEvent arm, and flow back.
    // The runtime toEqual below is a tautology (one object compared with
    // itself): the real pin is the two type annotations plus satisfies, which
    // only `tsc --noEmit` in the gate enforces, never vitest.
    const fromSocial: Extract<SimEvent, { type: 'reliquaryIlluminationBroadcast' }> = {
      type: 'reliquaryIlluminationBroadcast',
      characterName: 'Earner',
      pageId: PAGE_ID,
    } satisfies Extract<SocialEvent, { type: 'reliquaryIlluminationBroadcast' }>;
    const fromSim: Extract<SocialEvent, { type: 'reliquaryIlluminationBroadcast' }> = fromSocial;
    expect(fromSim).toEqual(fromSocial);
    // The one runtime-decisive claim: the wire shape is exactly these keys.
    expect(Object.keys(fromSim).sort()).toEqual(['characterName', 'pageId', 'type']);
  });
});

// ---------------------------------------------------------------------------
// Guild Bank Phase 3: the create-commit hook (book seed + fee, via the
// transport) and the disband guard over the live book's holdings.
// ---------------------------------------------------------------------------

describe('guild bank persistence hooks (Guild Bank Phase 3)', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
    h.tx.setOnline(1);
    h.tx.setOnline(2);
  });

  it('onGuildCreated fires once, in the committed success arm only, AFTER the founder stamp', async () => {
    // The default creator still reports false for every refusal and true only
    // after its guild/member transaction commits. GameServer injects the paid,
    // fully atomic creator in production.
    await expect(h.svc.guildCreate(h.actor(1), 'no')).resolves.toBe(false); // invalid name
    expect(h.tx.created).toEqual([]);
    await expect(h.svc.guildCreate(h.actor(1), 'Iron Vanguard')).resolves.toBe(true);
    expect(h.tx.created).toEqual([{ id: 1, guildId: 1 }]);
    // Ordering: the membership stamp (the authorization input) landed BEFORE
    // the seed/fee hook, in the same synchronous success arm.
    expect(h.tx.membershipStamps).toEqual([
      {
        id: 1,
        membership: {
          guildId: 1,
          guildName: 'Iron Vanguard',
          rank: 'leader',
          bankRights: [...GUILD_BANK_RIGHTS],
        },
      },
    ]);
    // Refusals after: duplicate name, already guilded. No further hook calls.
    await expect(h.svc.guildCreate(h.actor(2), 'iron vanguard')).resolves.toBe(false);
    await expect(h.svc.guildCreate(h.actor(1), 'Second Banner')).resolves.toBe(false);
    expect(h.tx.created).toEqual([{ id: 1, guildId: 1 }]);
  });

  it('disband refuses while the bank holds copper, and again while it holds items', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    for (const holdings of [
      { copper: 5, items: 0 },
      { copper: 0, items: 1 },
    ]) {
      h.tx.holdings.set(1, holdings);
      await h.svc.guildDisband(h.actor(1));
      expect(h.tx.errorsFor(1)).toContain(
        'The guild bank must be emptied before the guild can be disbanded.',
      );
      // Refused: the guild survives, nothing stamped, nothing evicted.
      expect(h.db.guildCount()).toBe(1);
      expect(h.tx.membershipStamps).toEqual(
        expect.arrayContaining([expect.objectContaining({ membership: expect.anything() })]),
      );
      expect(h.tx.disbanded).toEqual([]);
      h.tx.clear();
    }
    // The refusal stamped NOTHING beyond the create's founder stamp.
    expect(h.tx.membershipStamps).toHaveLength(1);
  });

  it('disband fails CLOSED when no book is loaded (holdings null)', async () => {
    // An unloaded book cannot prove the persisted row is empty (the oversized
    // boot-skip state): the guard must refuse rather than cascade-delete it.
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    h.tx.holdings.set(1, null);
    await h.svc.guildDisband(h.actor(1));
    expect(h.tx.errorsFor(1)).toContain(
      'The guild bank must be emptied before the guild can be disbanded.',
    );
    expect(h.db.guildCount()).toBe(1);
    expect(h.tx.disbanded).toEqual([]);
  });

  it('an empty bank disbands: the guild deletes, members clear, the book evicts once', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    // The default FakeTransport holdings are an EMPTY book ({0, 0}).
    h.tx.membershipStamps = [];
    await h.svc.guildDisband(h.actor(1));
    expect(h.db.guildCount()).toBe(0);
    expect(h.tx.membershipStamps).toEqual([{ id: 1, membership: null }]);
    expect(h.tx.disbanded).toEqual([1]); // the evict hook, exactly once
    // A second disband finds no guild and evicts nothing further.
    await h.svc.guildDisband(h.actor(1));
    expect(h.tx.disbanded).toEqual([1]);
  });

  it('the guard reads holdings for the LEADER path only after the rank checks', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.holdings.set(1, { copper: 99, items: 0 });
    // A member cannot reach the guard: the rank refusal comes first and the
    // bank refusal line never fires for them.
    await h.svc.guildDisband(h.actor(2));
    expect(h.tx.errorsFor(2)).toContain('Only the Guild Master may disband the guild.');
    expect(h.tx.errorsFor(2)).not.toContain(
      'The guild bank must be emptied before the guild can be disbanded.',
    );
    expect(h.db.guildCount()).toBe(1);
  });
});

describe('guild bank guard on last-member guildLeave (Guild Bank Phase 3)', () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
    h.tx.setOnline(1);
    h.tx.setOnline(2);
  });

  it('a solo Guild Master /gquit with a stocked bank is refused BEFORE any row moves', async () => {
    // Last-member-out deletes the guild, which cascades the guild_banks row
    // away exactly like /gdisband: without this guard a solo GM /gquit
    // destroys the whole book.
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    for (const holdings of [{ copper: 7, items: 0 }, { copper: 0, items: 2 }, null]) {
      h.tx.holdings.set(1, holdings);
      h.tx.membershipStamps = [];
      await h.svc.guildLeave(h.actor(1));
      expect(h.tx.errorsFor(1)).toContain(
        'The guild bank must be emptied before the guild can be disbanded.',
      );
      // Refused before ANY mutation: still a member, guild alive, no stamp,
      // no evict.
      expect(h.db.guildCount()).toBe(1);
      expect(await h.db.guildMembership(1)).not.toBeNull();
      expect(h.tx.membershipStamps).toEqual([]);
      expect(h.tx.disbanded).toEqual([]);
      h.tx.clear();
    }
  });

  it('a solo Guild Master /gquit with an empty bank deletes the guild and evicts once', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    h.tx.membershipStamps = [];
    await h.svc.guildLeave(h.actor(1)); // default holdings: the empty book
    expect(h.db.guildCount()).toBe(0);
    expect(await h.db.guildMembership(1)).toBeNull();
    expect(h.tx.membershipStamps).toEqual([{ id: 1, membership: null }]);
    expect(h.tx.disbanded).toEqual([1]);
  });

  it('a NON-last member leaving never consults the guard (the bank cannot trap them)', async () => {
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    await h.svc.guildInvite(h.actor(1), 'Bet');
    await h.svc.guildAccept(h.actor(2));
    h.tx.holdings.set(1, { copper: 999, items: 9 }); // stocked bank
    await h.svc.guildLeave(h.actor(2)); // Bet leaves; Aleph remains
    expect(h.tx.errorsFor(2)).not.toContain(
      'The guild bank must be emptied before the guild can be disbanded.',
    );
    expect(await h.db.guildMembership(2)).toBeNull(); // the leave went through
    expect(h.db.guildCount()).toBe(1); // guild survives with its bank
    expect(h.tx.disbanded).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Guild pledges (docs/prd/guild-pledge-board.md)
// ---------------------------------------------------------------------------

describe('guild pledges', () => {
  const DAY = 24 * 60 * 60 * 1000;

  async function seed(cfg: Parameters<typeof setup>[0] = {}) {
    const h = setup(cfg);
    h.add(1, 'Leader');
    h.add(2, 'Officer');
    h.add(3, 'Plain');
    h.add(4, 'Aspirant', { level: 10 });
    const created = await h.db.createGuildWithLeader('Bookbinders', 1);
    if ('error' in created) throw new Error('guild seed failed');
    await h.db.addGuildMemberAtomic(created.guildId, 2, 'officer');
    await h.db.addGuildMemberAtomic(created.guildId, 3, 'member');
    return { ...h, guildId: created.guildId };
  }

  it('pledges to an open guild, notifies online officers only, stamps the badge', async () => {
    const h = await seed();
    h.tx.setOnline(1);
    h.tx.setOnline(4);
    // Plain member 3 online too: never notified, wrong rank.
    h.tx.setOnline(3);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Bookbinders' });
    const leaderLines = (h.tx.delivered.get(1) ?? []).map((e) => (e.type === 'log' ? e.text : ''));
    expect(leaderLines).toContain('Aspirant has pledged to your guild.');
    // Officer 2 is OFFLINE: nothing delivered.
    expect(h.tx.delivered.get(2) ?? []).toEqual([]);
    const plainLines = (h.tx.delivered.get(3) ?? []).map((e) => (e.type === 'log' ? e.text : ''));
    expect(plainLines).not.toContain('Aspirant has pledged to your guild.');
    // The badge stamp rode the pledge (tier 0: the fake guild has no xp).
    expect(h.tx.pledgeStamps.at(-1)).toEqual({
      characterId: 4,
      pledgeGuild: 'Bookbinders',
      guildTier: 0,
    });
  });

  it('refuses a closed guild, an under-level pledger, and a member', async () => {
    const h = await seed();
    await h.db.setGuildPledgeSettings(h.guildId, {
      enabled: false,
      minLevel: 1,
      note: '',
      newPlayerFriendly: false,
    });
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(await h.db.pledgeOf(4)).toBeNull();
    await h.db.setGuildPledgeSettings(h.guildId, {
      enabled: true,
      minLevel: 20,
      note: '',
      newPlayerFriendly: false,
    });
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(await h.db.pledgeOf(4)).toBeNull();
    await h.db.setGuildPledgeSettings(h.guildId, {
      enabled: true,
      minLevel: 1,
      note: '',
      newPlayerFriendly: false,
    });
    await h.svc.guildPledge(h.actor(3), 'Bookbinders');
    expect(await h.db.pledgeOf(3)).toBeNull();
  });

  it('walks the rejection ladder: a day, a week, then forever', async () => {
    const h = await seed();
    const account = await h.db.accountIdForCharacter(4);
    const pledgeAndReject = async () => {
      await h.svc.guildPledge(h.actor(4), 'Bookbinders');
      expect(await h.db.pledgeOf(4)).not.toBeNull();
      h.db.nowMs = h.now();
      await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', false);
      expect(await h.db.pledgeOf(4)).toBeNull();
    };
    await pledgeAndReject();
    // Inside the day: refused. Past it: allowed.
    h.advance(23 * 60 * 60 * 1000);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(await h.db.pledgeOf(4)).toBeNull();
    h.advance(2 * 60 * 60 * 1000);
    await pledgeAndReject();
    // Second rejection: a week.
    h.advance(6 * DAY);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(await h.db.pledgeOf(4)).toBeNull();
    h.advance(2 * DAY);
    await pledgeAndReject();
    // Third rejection: forever.
    h.advance(365 * DAY);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(await h.db.pledgeOf(4)).toBeNull();
    expect((await h.db.pledgeLadder(h.guildId, account!))?.rejectCount).toBe(3);
  });

  it('a real guild invite wipes the ladder', async () => {
    const h = await seed();
    const account = await h.db.accountIdForCharacter(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    h.db.nowMs = h.now();
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', false);
    expect(await h.db.pledgeLadder(h.guildId, account!)).not.toBeNull();
    h.tx.setOnline(4);
    await h.svc.guildInvite(h.actor(2), 'Aspirant');
    expect(await h.db.pledgeLadder(h.guildId, account!)).toBeNull();
    // And once the global re-pledge cooldown passes, the aspirant may pledge
    // again with no ladder in the way.
    h.advance(PLEDGE_REPLEDGE_COOLDOWN_MS);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(await h.db.pledgeOf(4)).not.toBeNull();
  });

  it('refuses a re-pledge inside the cooldown window, to any guild', async () => {
    const h = await seed();
    await h.db.createGuildWithLeader('Inkwrights', 5);
    h.add(5, 'Scribe');
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    // Switching targets inside the window is refused with the remaining time.
    h.advance(60_000);
    await h.svc.guildPledge(h.actor(4), 'Inkwrights');
    expect(h.tx.errorsFor(4).at(-1)).toBe('You can pledge again in 4 more minutes.');
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Bookbinders' });
    // The last minute reads singular.
    h.advance(PLEDGE_REPLEDGE_COOLDOWN_MS - 90_000);
    await h.svc.guildPledge(h.actor(4), 'Inkwrights');
    expect(h.tx.errorsFor(4).at(-1)).toBe('You can pledge again in 1 more minute.');
    // Past the window the switch goes through.
    h.advance(31_000);
    await h.svc.guildPledge(h.actor(4), 'Inkwrights');
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Inkwrights' });
  });

  it('withdrawing does not dodge the cooldown: the stamp survives the row delete', async () => {
    const h = await seed();
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    await h.svc.guildPledgeWithdraw(h.actor(4));
    expect(await h.db.pledgeOf(4)).toBeNull();
    h.advance(60_000);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(h.tx.errorsFor(4).at(-1)).toBe('You can pledge again in 4 more minutes.');
    expect(await h.db.pledgeOf(4)).toBeNull();
  });

  it('accept with the pledger online resolves into the standard invite', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    const invites = (h.tx.delivered.get(4) ?? []).filter((e) => e.type === 'guildInvite');
    expect(invites).toHaveLength(1);
    // The pledge is the standing request: it outlives the invite send, so a
    // dropped or ignored invite can never make the request disappear.
    expect(await h.db.pledgeOf(4)).not.toBeNull();
    // Accepting the invite seats them; joining clears any pledge state.
    await h.svc.guildAccept(h.actor(4));
    expect(await h.db.guildMembership(4)).toMatchObject({ guildName: 'Bookbinders' });
    expect(await h.db.pledgeOf(4)).toBeNull();
    // Joining restamps the live pledge tag from durable truth (now empty), so
    // a later guild leave cannot resurface a stale pledged nameplate line.
    expect(h.tx.pledgeStamps.at(-1)).toEqual({ characterId: 4, pledgeGuild: '', guildTier: 0 });
  });

  it('accepting an OFFLINE pledger seats them directly, wiping the ladder, no invite involved', async () => {
    const h = await seed();
    h.tx.setOnline(1);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    // Seed a ladder rung so the wipe is observable: acceptance is the guild
    // saying "we do want you", exactly like a real invite.
    const account = await h.db.accountIdForCharacter(4);
    await h.db.bumpPledgeLadder(h.guildId, account!);
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(await h.db.guildMembership(4)).toMatchObject({
      guildName: 'Bookbinders',
      rank: 'member',
    });
    expect(await h.db.pledgeOf(4)).toBeNull();
    expect(await h.db.pledgeLadder(h.guildId, account!)).toBeNull();
    expect((h.tx.delivered.get(4) ?? []).filter((e) => e.type === 'guildInvite')).toHaveLength(0);
    // Online members heard the join line.
    expect(h.tx.textFor(1)).toContain('Aspirant has joined the guild.');
  });

  it('an offline accept against a full guild refuses and keeps the pledge on the board', async () => {
    const h = await seed();
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    // Fill the roster to the real service cap (the seed already added 3).
    for (let i = 0; i < GUILD_ROSTER_BASE_MEMBERS - 3; i++) {
      const id = 100 + i;
      h.add(id, `Filler${i}`);
      await h.db.addGuildMemberAtomic(h.guildId, id, 'member');
    }
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(h.tx.errorsFor(2).at(-1)).toBe('Your guild is full.');
    expect(await h.db.guildMembership(4)).toBeNull();
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Bookbinders' });
  });

  it('an offline accept for a pledger who joined elsewhere drops the stale pledge', async () => {
    const h = await seed();
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    h.add(5, 'Scribe');
    const other = await h.db.createGuildWithLeader('Inkwrights', 5);
    if ('error' in other) throw new Error('guild seed failed');
    await h.db.addGuildMemberAtomic(other.guildId, 4, 'member');
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(h.tx.errorsFor(2).at(-1)).toBe('Aspirant is already in a guild.');
    expect(await h.db.pledgeOf(4)).toBeNull();
    expect((await h.db.guildMembership(4))?.guildName).toBe('Inkwrights');
  });

  it('a pledge survives logout: the dropped invite leaves the request standing, an offline re-accept seats them', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    // Officer accepts while the pledger is online: the invite goes out.
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect((h.tx.delivered.get(4) ?? []).filter((e) => e.type === 'guildInvite')).toHaveLength(1);
    // The pledger logs out before answering: the pending invite drops, but
    // the pledge row persists.
    h.svc.forget(4);
    h.tx.setOffline(4);
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Bookbinders' });
    // The dropped invite is truly gone.
    await h.svc.guildAccept(h.actor(4));
    expect(await h.db.guildMembership(4)).toBeNull();
    // The officer accepts the still-standing pledge while they are offline:
    // seated directly, found in the guild on next login.
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(await h.db.guildMembership(4)).toMatchObject({ guildName: 'Bookbinders' });
    expect(await h.db.pledgeOf(4)).toBeNull();
    // Stamped with the seat, for a login that raced it: the joining rank, no rights.
    expect(h.tx.membershipStamps.filter((s) => s.id === 4).at(-1)?.membership).toMatchObject({
      guildName: 'Bookbinders',
      rank: 'member',
      bankRights: [],
    });
  });

  it('accepting a pledger who blocks the officer stays silent and leaves the request standing', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    h.db.blocks.set(4, new Set([2]));
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    // The fake-success arm: the officer sees the ordinary confirmation and no
    // invite reaches the blocker. The pledge stays standing, exactly like an
    // invite the pledger never answered, so nothing the officer observes
    // (including the board row surviving) can reveal the block.
    expect(h.tx.textFor(2)).toContain('You have invited Aspirant to the guild.');
    expect((h.tx.delivered.get(4) ?? []).filter((e) => e.type === 'guildInvite')).toHaveLength(0);
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Bookbinders' });
    expect(await h.db.guildMembership(4)).toBeNull();
  });

  it('an online accept for a pledger who joined elsewhere drops the stale pledge', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    h.add(5, 'Scribe');
    const other = await h.db.createGuildWithLeader('Inkwrights', 5);
    if ('error' in other) throw new Error('guild seed failed');
    await h.db.addGuildMemberAtomic(other.guildId, 4, 'member');
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(h.tx.errorsFor(2).at(-1)).toBe('Aspirant is already in a guild.');
    expect(await h.db.pledgeOf(4)).toBeNull();
    expect((await h.db.guildMembership(4))?.guildName).toBe('Inkwrights');
  });

  it('an online accept against a full guild refuses and keeps the pledge on the board', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    for (let i = 0; i < GUILD_ROSTER_BASE_MEMBERS - 3; i++) {
      const id = 100 + i;
      h.add(id, `Filler${i}`);
      await h.db.addGuildMemberAtomic(h.guildId, id, 'member');
    }
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(h.tx.errorsFor(2).at(-1)).toBe('Your guild is full.');
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Bookbinders' });
  });

  it('a duplicate accept hits the pending-invite refusal and keeps the pledge', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(h.tx.errorsFor(2).at(-1)).toBe('Aspirant already has a pending guild invitation.');
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Bookbinders' });
    // The first accept's invite still stands and seats them normally.
    await h.svc.guildAccept(h.actor(4));
    expect(await h.db.guildMembership(4)).toMatchObject({ guildName: 'Bookbinders' });
    expect(await h.db.pledgeOf(4)).toBeNull();
  });

  it('declining the pledged guild invite withdraws the pledge: no offline force-seat', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    // The explicit "no" to the guild they pledged to ends the standing
    // request, so a later accept cannot seat them while offline.
    await h.svc.guildDecline(h.actor(4));
    expect(await h.db.pledgeOf(4)).toBeNull();
    h.tx.setOffline(4);
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(h.tx.errorsFor(2).at(-1)).toBe('Aspirant has no pledge to your guild.');
    expect(await h.db.guildMembership(4)).toBeNull();
  });

  it('declining an unrelated guild invite leaves the pledge standing', async () => {
    const h = await seed();
    h.add(5, 'Scribe');
    const other = await h.db.createGuildWithLeader('Inkwrights', 5);
    if ('error' in other) throw new Error('guild seed failed');
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    await h.svc.guildInvite(h.actor(5), 'Aspirant');
    await h.svc.guildDecline(h.actor(4));
    expect(await h.db.pledgeOf(4)).toMatchObject({ guildName: 'Bookbinders' });
  });

  it('founding a guild clears the founder standing pledge', async () => {
    const h = await seed();
    h.tx.setOnline(2);
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    expect(await h.db.pledgeOf(4)).not.toBeNull();
    const boardPushes = h.tx.snapshotCount.get(2) ?? 0;
    const ok = await h.svc.guildCreate(h.actor(4), 'Aspirant Collective');
    expect(ok).toBe(true);
    expect(await h.db.pledgeOf(4)).toBeNull();
    // The live tag restamps from durable truth (now empty) and the pledged
    // guild's officers hear the board row disappear.
    expect(h.tx.pledgeStamps.at(-1)).toEqual({ characterId: 4, pledgeGuild: '', guildTier: 0 });
    expect(h.tx.snapshotCount.get(2) ?? 0).toBeGreaterThan(boardPushes);
  });

  it('rejecting after an accept cancels the outstanding invite: the reject stops the join', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect((h.tx.delivered.get(4) ?? []).filter((e) => e.type === 'guildInvite')).toHaveLength(1);
    // The officer changes their mind while the invite is still pending: the
    // explicit no must cancel the invite, not just bump the ladder.
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', false);
    expect(await h.db.pledgeOf(4)).toBeNull();
    expect(
      (h.tx.delivered.get(4) ?? []).filter((e) => e.type === 'guildInviteCancelled'),
    ).toHaveLength(1);
    // The inviting officer hears the cancel too (the guildRenamed shape).
    expect(
      (h.tx.delivered.get(2) ?? []).filter((e) => e.type === 'guildInviteCancelled'),
    ).toHaveLength(1);
    // The cancelled invite can no longer seat them.
    await h.svc.guildAccept(h.actor(4));
    expect(await h.db.guildMembership(4)).toBeNull();
    expect(h.tx.errorsFor(4).at(-1)).toBe('The guild invitation has expired.');
  });

  it('a withdraw racing the offline seat rolls the seat back', async () => {
    const h = await seed();
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    // The pledger's withdraw lands after the officer's pledge read but before
    // the seat transaction: the consent is gone, so the seat must refuse.
    const realSeat = h.db.addGuildMemberAtomic.bind(h.db);
    h.db.addGuildMemberAtomic = async (guildId, charId, rank, requirePledge) => {
      await h.db.deletePledge(4);
      return realSeat(guildId, charId, rank, requirePledge);
    };
    await h.svc.guildPledgeDecide(h.actor(2), 'Aspirant', true);
    expect(await h.db.guildMembership(4)).toBeNull();
    expect(h.tx.errorsFor(2).at(-1)).toBe('Aspirant has no pledge to your guild.');
  });

  it('withdraw clears the pledge and restamps the badge', async () => {
    const h = await seed();
    h.tx.setOnline(4);
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    await h.svc.guildPledgeWithdraw(h.actor(4));
    expect(await h.db.pledgeOf(4)).toBeNull();
    expect(h.tx.pledgeStamps.at(-1)).toEqual({ characterId: 4, pledgeGuild: '', guildTier: 0 });
  });

  it('officer-plus gates and note truncation on settings', async () => {
    const h = await seed();
    await h.svc.setGuildPledgeSettings(h.actor(3), { enabled: false, minLevel: 5, note: 'x' });
    expect((await h.db.guildPledgeSettings(h.guildId)).enabled).toBe(true);
    await h.svc.setGuildPledgeSettings(h.actor(1), {
      enabled: false,
      minLevel: 5,
      note: 'a'.repeat(200),
    });
    const after = await h.db.guildPledgeSettings(h.guildId);
    expect(after.enabled).toBe(false);
    expect(after.minLevel).toBe(5);
    expect(after.note).toHaveLength(90);
  });

  it('persists the new-player-friendly opt-in, keeps it for an older client, and gates it', async () => {
    const h = await seed();
    await h.svc.setGuildPledgeSettings(h.actor(1), {
      enabled: true,
      minLevel: 1,
      note: '',
      newPlayerFriendly: true,
    });
    expect((await h.db.guildPledgeSettings(h.guildId)).newPlayerFriendly).toBe(true);
    // An older client's write carries no flag (guild_pledge_settings_cmd.ts):
    // the stored opt-in survives the other fields changing around it.
    await h.svc.setGuildPledgeSettings(h.actor(1), { enabled: false, minLevel: 3, note: 'x' });
    expect(await h.db.guildPledgeSettings(h.guildId)).toEqual({
      enabled: false,
      minLevel: 3,
      note: 'x',
      newPlayerFriendly: true,
    });
    // Officer-plus gated like every other setting: a plain member's write is refused whole.
    await h.svc.setGuildPledgeSettings(h.actor(3), {
      enabled: false,
      minLevel: 3,
      note: 'x',
      newPlayerFriendly: false,
    });
    expect((await h.db.guildPledgeSettings(h.guildId)).newPlayerFriendly).toBe(true);
    // Every member's snapshot carries the flag (the social window's editor reads it).
    const plain = await h.svc.snapshot(3);
    expect(plain.guild?.pledgeSettings.newPlayerFriendly).toBe(true);
    // Clearing it writes false, never a default.
    await h.svc.setGuildPledgeSettings(h.actor(1), {
      enabled: true,
      minLevel: 1,
      note: '',
      newPlayerFriendly: false,
    });
    expect((await h.db.guildPledgeSettings(h.guildId)).newPlayerFriendly).toBe(false);
  });

  it('refuses a board note the chat filter hard tier hits, storing nothing', async () => {
    const h = await seed({
      findHardHit: (text) => (text.includes('slurword') ? 'slurword' : null),
    });
    const before = await h.db.guildPledgeSettings(h.guildId);
    await h.svc.setGuildPledgeSettings(h.actor(1), {
      enabled: false,
      minLevel: 7,
      note: 'we are a slurword guild',
    });
    // The whole write is refused, not just the note: nothing changed.
    expect(await h.db.guildPledgeSettings(h.guildId)).toEqual(before);
    expect(h.tx.errorsFor(1).at(-1)).toBe('That board note is not allowed.');
    // A clean note from the same guild still writes.
    await h.svc.setGuildPledgeSettings(h.actor(1), {
      enabled: true,
      minLevel: 7,
      note: 'we are a friendly guild',
    });
    expect((await h.db.guildPledgeSettings(h.guildId)).note).toBe('we are a friendly guild');
  });

  it('the snapshot shows pledges to officers only, and myPledge to the pledger', async () => {
    const h = await seed();
    await h.svc.guildPledge(h.actor(4), 'Bookbinders');
    const officer = await h.svc.snapshot(2);
    expect(officer.guild?.pledges.map((r) => r.name)).toEqual(['Aspirant']);
    const plain = await h.svc.snapshot(3);
    expect(plain.guild?.pledges).toEqual([]);
    expect(plain.guild?.pledgeSettings.enabled).toBe(true);
    const mine = await h.svc.snapshot(4);
    expect(mine.myPledge?.guildName).toBe('Bookbinders');
  });
});

// ---------------------------------------------------------------------------
// Guild roster expansion (docs/prd/guild-roster-expansion.md): the Guild
// Master buys 20-seat pages from their OWN purse, reserve-at-gate like the
// creation fee, priced from the guild row by pages already bought.
// ---------------------------------------------------------------------------

describe('guild roster expansion', () => {
  const GOLD = 10_000;
  const PAGE_ONE = GUILD_ROSTER_PAGE_PRICES[0];
  const PAGE_TWO = GUILD_ROSTER_PAGE_PRICES[1];

  // The two GuildRosterResultCode declarations (server/social.ts and
  // src/sim/types.ts, which cannot import each other) must stay identical:
  // this fails to COMPILE if either side adds or renames a code alone.
  type ServerCode = import('../server/social').GuildRosterResultCode;
  type SimCode = import('../src/sim/types').GuildRosterResultCode;
  type Same = [ServerCode] extends [SimCode]
    ? [SimCode] extends [ServerCode]
      ? true
      : false
    : false;
  const codesInLockstep: Same = true;

  function rosterEvents(h: ReturnType<typeof setup>, id: number): SocialEvent[] {
    return h.tx
      .eventsFor(id)
      .filter((e) => e.type === 'guildRosterResult' || e.type === 'guildRosterExpanded');
  }

  async function founded() {
    const h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
    h.add(3, 'Gimel');
    h.add(4, 'Aspirant');
    h.tx.setOnline(1);
    h.tx.setOnline(2);
    h.tx.setOnline(4);
    await h.svc.guildCreate(h.actor(1), 'Knights');
    const guildId = (await h.db.guildMembership(1))!.guildId;
    await h.db.addGuildMemberAtomic(guildId, 2, 'officer');
    await h.db.addGuildMemberAtomic(guildId, 3, 'member');
    // Enough different accounts for the account rule through page two
    // (src/sim/guild_level.ts: 10, 12, then 14): offline members, so no
    // broadcast below changes.
    for (let id = 20; id < 31; id += 1) {
      h.add(id, `Filler${id}`);
      await h.db.addGuildMemberAtomic(guildId, id, 'member');
    }
    h.tx.clear();
    return { ...h, guildId };
  }

  it('refuses the next level until enough different accounts are in the guild, charging nothing', async () => {
    const h = setup();
    h.add(1, 'Aleph');
    h.add(2, 'Bet');
    h.add(3, 'Gimel');
    h.tx.setOnline(1);
    h.tx.purse.set(1, 100 * GOLD);
    await h.svc.guildCreate(h.actor(1), 'Smallfolk');
    const guildId = (await h.db.guildMembership(1))!.guildId;
    await h.db.addGuildMemberAtomic(guildId, 2, 'member');
    await h.db.addGuildMemberAtomic(guildId, 3, 'member');
    // Character 3 is an alt on character 2's account: it counts once.
    h.db.accountOf.set(3, h.db.accountOf.get(2) ?? 2 + 1000);
    h.tx.clear();
    const purse = h.tx.purse.get(1);
    await h.svc.guildBuyRosterPage(h.actor(1));
    expect(rosterEvents(h, 1)).toEqual([
      { type: 'guildRosterResult', code: 'needAccounts', accounts: { need: 10, have: 2 } },
    ]);
    expect(h.tx.purse.get(1)).toBe(purse);
    expect(h.tx.rosterExpansions).toEqual([]);
    expect(await h.db.guildMembership(1)).toMatchObject({ rosterPages: 0 });
  });

  it('keeps the server and sim result-code unions in lockstep', () => {
    expect(codesInLockstep).toBe(true);
  });

  it('refuses a guildless buyer with notInGuild and never touches a purse', async () => {
    const h = setup();
    h.add(9, 'Loner');
    h.tx.setOnline(9);
    h.tx.purse.set(9, 100 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(9));
    expect(rosterEvents(h, 9)).toEqual([{ type: 'guildRosterResult', code: 'notInGuild' }]);
    expect(h.tx.purse.get(9)).toBe(100 * GOLD);
    expect(h.tx.rosterExpansions).toEqual([]);
  });

  it('refuses an officer with notLeader and never touches their purse', async () => {
    const h = await founded();
    h.tx.purse.set(2, 100 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(2));
    expect(rosterEvents(h, 2)).toEqual([{ type: 'guildRosterResult', code: 'notLeader' }]);
    expect(h.tx.purse.get(2)).toBe(100 * GOLD);
    expect(await h.db.guildMembership(2)).toMatchObject({ rosterPages: 0 });
  });

  it('sells the Guild Master the first page for 40 gold, widens the cap, and tells the guild', async () => {
    const h = await founded();
    h.tx.purse.set(1, 50 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(1));
    // The page price left the purse; the commit hook saw exactly that charge.
    expect(PAGE_ONE).toBe(40 * GOLD);
    expect(h.tx.purse.get(1)).toBe(10 * GOLD);
    expect(h.tx.refunds).toEqual([]);
    expect(h.tx.rosterExpansions).toEqual([
      { characterId: 1, guildId: h.guildId, pages: 1, copper: PAGE_ONE },
    ]);
    // Every ONLINE member heard the success line (the buyer included); the
    // offline member did not, and a stranger did not.
    const line = { type: 'guildRosterExpanded', byName: 'Aleph', cap: 120 };
    expect(rosterEvents(h, 1)).toEqual([line]);
    expect(rosterEvents(h, 2)).toEqual([line]);
    expect(rosterEvents(h, 3)).toEqual([]);
    expect(rosterEvents(h, 4)).toEqual([]);
    // The snapshot re-pushed to the online members carries the new cap and
    // the NEXT page's price (120 gold: the ramp's second step).
    expect(h.tx.snapshotCount.get(1)).toBe(1);
    expect(h.tx.snapshotCount.get(2)).toBe(1);
    const snap = await h.svc.snapshot(1);
    expect(snap.guild?.memberCap).toBe(120);
    expect(snap.guild?.nextRosterPrice).toBe(PAGE_TWO);
    expect(PAGE_TWO).toBe(120 * GOLD);
  });

  it('prices the next page from the row and refuses a short purse with the price, refunding the partial charge', async () => {
    const h = await founded();
    h.db.rosterPages.set(h.guildId, 1);
    h.tx.purse.set(1, 50 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(1));
    expect(rosterEvents(h, 1)).toEqual([
      { type: 'guildRosterResult', code: 'cannotAfford', price: PAGE_TWO },
    ]);
    // Whatever the gate took came straight back: the purse is whole.
    expect(h.tx.purse.get(1)).toBe(50 * GOLD);
    expect(h.tx.refunds).toEqual([{ characterId: 1, copper: 50 * GOLD }]);
    expect(h.tx.rosterExpansions).toEqual([]);
    expect(await h.db.guildMembership(1)).toMatchObject({ rosterPages: 1 });
  });

  it('a Guild Master whose live session is gone gets no answer and no charge', async () => {
    const h = await founded();
    // No purse entry at all: the transport has no live session to charge, so
    // the purchase reports session_lost and there is nobody to message.
    await h.svc.guildBuyRosterPage(h.actor(1));
    expect(rosterEvents(h, 1)).toEqual([]);
    expect(h.tx.refunds).toEqual([]);
    expect(h.tx.rosterExpansions).toEqual([]);
    expect(await h.db.guildMembership(1)).toMatchObject({ rosterPages: 0 });
  });

  it('refuses a complete ladder with maxed and charges nothing', async () => {
    const h = await founded();
    h.db.rosterPages.set(h.guildId, GUILD_ROSTER_MAX_PAGES);
    h.tx.purse.set(1, 100_000 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(1));
    expect(rosterEvents(h, 1)).toEqual([{ type: 'guildRosterResult', code: 'maxed' }]);
    expect(h.tx.purse.get(1)).toBe(100_000 * GOLD);
    const snap = await h.svc.snapshot(1);
    expect(snap.guild?.memberCap).toBe(1000);
    expect(snap.guild?.nextRosterPrice).toBeNull();
  });

  it('refunds and asks for a retry when another purchase landed first (stale compare-and-set)', async () => {
    const h = await founded();
    h.db.buyGuildRosterPage = async () => 'stale';
    h.tx.purse.set(1, 50 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(1));
    expect(rosterEvents(h, 1)).toEqual([{ type: 'guildRosterResult', code: 'retry' }]);
    expect(h.tx.purse.get(1)).toBe(50 * GOLD);
    expect(h.tx.refunds).toEqual([{ characterId: 1, copper: PAGE_ONE }]);
    expect(h.tx.rosterExpansions).toEqual([]);
    expect(rosterEvents(h, 2)).toEqual([]);
  });

  it('refunds and reports notInGuild when the guild vanished under the buy', async () => {
    const h = await founded();
    h.db.buyGuildRosterPage = async () => 'no_guild';
    h.tx.purse.set(1, 50 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(1));
    expect(rosterEvents(h, 1)).toEqual([{ type: 'guildRosterResult', code: 'notInGuild' }]);
    expect(h.tx.purse.get(1)).toBe(50 * GOLD);
    expect(h.tx.rosterExpansions).toEqual([]);
  });

  it('refunds and rethrows when the page write throws', async () => {
    const h = await founded();
    h.db.buyGuildRosterPage = async () => {
      throw new Error('boom');
    };
    h.tx.purse.set(1, 50 * GOLD);
    await expect(h.svc.guildBuyRosterPage(h.actor(1))).rejects.toThrow('boom');
    expect(h.tx.purse.get(1)).toBe(50 * GOLD);
    expect(h.tx.refunds).toEqual([{ characterId: 1, copper: PAGE_ONE }]);
    // The buyer is not left staring at a button that did nothing: the retry
    // line lands before the cause goes to the dispatcher's log.
    expect(rosterEvents(h, 1)).toEqual([{ type: 'guildRosterResult', code: 'retry' }]);
    expect(h.tx.rosterExpansions).toEqual([]);
  });

  it('a Guild Master demoted between the read and the write is refunded and told to retry', async () => {
    const h = await founded();
    const realBuy = h.db.buyGuildRosterPage.bind(h.db);
    h.db.buyGuildRosterPage = async (guildId, expectedPages, leaderCharId) => {
      // The leadership hand-off lands after the service's membership read
      // but before its compare-and-set: the seat of consent is gone.
      await h.db.transferGuildLeader(guildId, 1, 2, 'officer');
      return realBuy(guildId, expectedPages, leaderCharId);
    };
    h.tx.purse.set(1, 50 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(1));
    expect(rosterEvents(h, 1)).toEqual([{ type: 'guildRosterResult', code: 'retry' }]);
    expect(h.tx.purse.get(1)).toBe(50 * GOLD);
    expect(h.tx.rosterExpansions).toEqual([]);
    expect(await h.db.guildMembership(1)).toMatchObject({ rank: 'officer', rosterPages: 0 });
  });

  it('the invite gate and the atomic seat both honour the bought cap', async () => {
    const h = await founded();
    // Fill the base roster (founded() seats 14: the founder, the officer, the
    // member, and the eleven account-rule fillers).
    for (let i = 0; i < GUILD_ROSTER_BASE_MEMBERS - 14; i++) {
      const id = 100 + i;
      h.add(id, `Filler${i}`);
      expect(await h.db.addGuildMemberAtomic(h.guildId, id, 'member')).toBe('ok');
    }
    h.add(999, 'Overflow');
    expect(await h.db.addGuildMemberAtomic(h.guildId, 999, 'member')).toBe('full');
    await h.svc.guildInvite(h.actor(1), 'Aspirant');
    expect(h.tx.errorsFor(1).at(-1)).toBe('Your guild is full.');
    expect(h.tx.eventsFor(4).some((e) => e.type === 'guildInvite')).toBe(false);
    // One page later both gates open, at the new cap and no further.
    h.tx.purse.set(1, 50 * GOLD);
    await h.svc.guildBuyRosterPage(h.actor(1));
    h.tx.clear();
    expect(await h.db.addGuildMemberAtomic(h.guildId, 999, 'member')).toBe('ok');
    await h.svc.guildInvite(h.actor(1), 'Aspirant');
    expect(h.tx.errorsFor(1)).toEqual([]);
    expect(h.tx.eventsFor(4).some((e) => e.type === 'guildInvite')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Guild custom ranks (docs/prd/guild-custom-ranks.md): the Guild Master's rank
// ladder drives EVERY rank gate (invite, remove, promote/demote, the bank
// stamp, officer chat, billboard, calendar, pledge notifications), the save is
// Guild-Master-only and validated whole, and every member's live bank stamp
// follows a ladder edit immediately.
// ---------------------------------------------------------------------------

describe('guild custom ranks', () => {
  const G = { guildId: 1, guildName: 'Iron Vanguard' };
  const ALL = [
    'invite',
    'remove',
    'promote',
    ...GUILD_BANK_RIGHTS,
    'officerChat',
    'motd',
    'events',
  ] as GuildRankDef['perms'];
  // Leader Lead (1), officer Offi (2), members Vet (3) and Rook (4), all
  // online; Out (5) is online and unguilded.
  async function seated(cfg: Parameters<typeof setup>[0] = {}) {
    const h = setup(cfg);
    for (const [id, name] of [
      [1, 'Lead'],
      [2, 'Offi'],
      [3, 'Vet'],
      [4, 'Rook'],
      [5, 'Out'],
    ] as const) {
      h.add(id, name);
      h.tx.setOnline(id);
    }
    await h.svc.guildCreate(h.actor(1), 'Iron Vanguard');
    for (const name of ['Offi', 'Vet', 'Rook']) {
      await h.svc.guildInvite(h.actor(1), name);
      const id = name === 'Offi' ? 2 : name === 'Vet' ? 3 : 4;
      await h.svc.guildAccept(h.actor(id));
    }
    await h.svc.guildPromote(h.actor(1), 'Offi');
    h.tx.clear();
    h.tx.membershipStamps = [];
    return h;
  }
  // A ladder with a bank-holding Veteran rank between the officer and the
  // joining rank, and an untitled custom rank below it.
  const ladder = (officerPerms: GuildRankDef['perms'] = ['invite', 'remove', 'promote']) => [
    { id: 'leader', name: '', perms: ALL },
    { id: 'officer', name: '', perms: officerPerms },
    {
      id: 'r1',
      name: 'Veteran',
      perms: [...GUILD_BANK_RIGHTS, 'officerChat'] as GuildRankDef['perms'],
    },
    { id: 'r2', name: '', perms: [] as GuildRankDef['perms'] },
    { id: 'member', name: '', perms: [] as GuildRankDef['perms'] },
  ];

  it('the snapshot carries the default ladder until the Guild Master edits it', async () => {
    const h = await seated();
    const snap = await h.svc.snapshot(3);
    expect(snap.guild?.ranks).toEqual(defaultGuildRankLadder());
    expect(snap.guild?.members.map((m) => [m.name, m.rank])).toEqual([
      ['Lead', 'leader'],
      ['Offi', 'officer'],
      ['Rook', 'member'],
      ['Vet', 'member'],
    ]);
  });

  it('only the Guild Master may save ranks; an officer is refused and nothing changes', async () => {
    const h = await seated();
    await h.svc.guildSetRanks(h.actor(2), ladder());
    expect(h.tx.errorsFor(2)).toEqual(['Only the Guild Master may change ranks.']);
    expect(await h.db.guildRanks(1)).toEqual(defaultGuildRankLadder());
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('a malformed ladder is dropped silently (the client validates first)', async () => {
    const h = await seated();
    await h.svc.guildSetRanks(h.actor(1), [{ id: 'member', name: '', perms: [] }]);
    await h.svc.guildSetRanks(h.actor(1), 'not a ladder');
    expect(h.tx.eventsFor(1)).toEqual([]);
    expect(await h.db.guildRanks(1)).toEqual(defaultGuildRankLadder());
  });

  it('a title that trips the hard-word screen is refused before any write', async () => {
    const h = await seated({ findHardHit: (t) => (t.includes('Vile') ? 'vile' : null) });
    const bad = ladder();
    bad[2].name = 'Vile Rank';
    await h.svc.guildSetRanks(h.actor(1), bad);
    expect(h.tx.errorsFor(1)).toEqual(['That rank title is not allowed.']);
    expect(await h.db.guildRanks(1)).toEqual(defaultGuildRankLadder());
  });

  it('a saved ladder is announced, lands in every snapshot, and restamps every member', async () => {
    const h = await seated();
    await h.svc.guildSetRanks(h.actor(1), ladder());
    for (const id of [1, 2, 3, 4]) {
      expect(h.tx.textFor(id)).toContain('The guild ranks have been updated.');
    }
    expect(h.tx.textFor(5)).toEqual([]);
    expect((await h.svc.snapshot(4)).guild?.ranks.map((r) => r.id)).toEqual([
      'leader',
      'officer',
      'r1',
      'r2',
      'member',
    ]);
    // The officer lost the default ladder's bank permission: its live stamp
    // drops to the read-only tier in the same call (never a stale officer).
    expect(h.tx.membershipStamps).toContainEqual({
      id: 2,
      membership: { ...G, rank: 'member', bankRights: [] },
    });
    expect(h.tx.membershipStamps).toContainEqual({
      id: 1,
      membership: { ...G, rank: 'leader', bankRights: [...GUILD_BANK_RIGHTS] },
    });
  });

  it('a Guild Master who lost leadership mid-save is refused by the compare-and-set', async () => {
    const h = await seated();
    const real = h.db.setGuildRankLadder.bind(h.db);
    h.db.setGuildRankLadder = async (guildId, leaderId, next) => {
      await h.db.transferGuildLeader(guildId, 1, 2, 'officer');
      return real(guildId, leaderId, next);
    };
    await h.svc.guildSetRanks(h.actor(1), ladder());
    expect(h.tx.errorsFor(1)).toEqual(['Only the Guild Master may change ranks.']);
    expect(await h.db.guildRanks(1)).toEqual(defaultGuildRankLadder());
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('promoting onto a bank-holding custom rank stamps the officer tier and names the title', async () => {
    const h = await seated();
    await h.svc.guildSetRanks(h.actor(1), ladder());
    h.tx.clear();
    h.tx.membershipStamps = [];
    await h.svc.guildPromote(h.actor(1), 'Vet'); // member -> r2 (untitled)
    expect(h.tx.textFor(4)).toContain('Vet is now [Rank 3].');
    await h.svc.guildPromote(h.actor(1), 'Vet'); // r2 -> r1 (Veteran, holds the bank)
    expect(h.tx.textFor(4)).toContain('Vet is now [Veteran].');
    expect(h.tx.membershipStamps).toEqual([
      { id: 3, membership: { ...G, rank: 'member', bankRights: [] } },
      { id: 3, membership: { ...G, rank: 'officer', bankRights: [...GUILD_BANK_RIGHTS] } },
    ]);
    expect((await h.db.guildMembership(3))?.rank).toBe('r1');
  });

  it('a save from an outdated game writes nothing and says to reload', async () => {
    const h = await seated();
    h.svc.guildRanksOutdated(h.actor(1));
    expect(h.tx.errorsFor(1)).toEqual([
      'Your game is out of date. Reload it before changing guild ranks.',
    ]);
    expect(await h.db.guildRanks(1)).toEqual(defaultGuildRankLadder());
  });

  it('an officer granted Promote lifts members up to one rank below its own, never beside it', async () => {
    const h = await seated();
    await h.svc.guildSetRanks(h.actor(1), ladder(['promote', ...GUILD_BANK_RIGHTS]));
    h.tx.clear();
    await h.svc.guildPromote(h.actor(2), 'Vet'); // member -> r2
    await h.svc.guildPromote(h.actor(2), 'Vet'); // r2 -> r1
    expect((await h.db.guildMembership(3))?.rank).toBe('r1');
    await h.svc.guildPromote(h.actor(2), 'Vet'); // r1 -> officer would be its own rank
    expect(h.tx.errorsFor(2)).toEqual(['You can only do that to members below your own rank.']);
    expect((await h.db.guildMembership(3))?.rank).toBe('r1');
    h.tx.clear();
    await h.svc.guildDemote(h.actor(2), 'Lead'); // the Guild Master is out of reach
    expect(h.tx.errorsFor(2)).toEqual(['You can only do that to members below your own rank.']);
  });

  it('refuses a promotion into a rank with bank rights the promoter lacks', async () => {
    const h = await seated();
    await h.svc.guildSetRanks(h.actor(1), ladder()); // the officer promotes but has no bank
    await h.svc.guildPromote(h.actor(2), 'Vet'); // member -> r2, no bank there: allowed
    h.tx.clear();
    h.tx.membershipStamps = [];
    await h.svc.guildPromote(h.actor(2), 'Vet'); // r2 -> r1 holds the bank
    expect(h.tx.errorsFor(2)).toEqual([
      'You cannot move a member to a rank with guild bank rights you do not have.',
    ]);
    expect((await h.db.guildMembership(3))?.rank).toBe('r2');
    expect(h.tx.membershipStamps).toEqual([]);
    expect(h.tx.textFor(4)).toEqual([]);
    await h.svc.guildPromote(h.actor(1), 'Vet'); // the Guild Master still may
    expect((await h.db.guildMembership(3))?.rank).toBe('r1');
  });

  it('refuses a demotion that would hand out bank rights the demoter lacks', async () => {
    const h = await seated();
    const next = ladder();
    next[2].perms = [];
    next[3].perms = ['bankWithdrawGold']; // the LOWER rank holds the treasury
    await h.svc.guildSetRanks(h.actor(1), next);
    await h.svc.guildPromote(h.actor(1), 'Vet');
    await h.svc.guildPromote(h.actor(1), 'Vet'); // Vet -> r1
    h.tx.clear();
    h.tx.membershipStamps = [];
    await h.svc.guildDemote(h.actor(2), 'Vet');
    expect(h.tx.errorsFor(2)).toEqual([
      'You cannot move a member to a rank with guild bank rights you do not have.',
    ]);
    expect((await h.db.guildMembership(3))?.rank).toBe('r1');
    expect(h.tx.membershipStamps).toEqual([]);
  });

  it('the default ladder keeps the pre-ladder rank-change refusals word for word', async () => {
    const h = await seated();
    await h.svc.guildPromote(h.actor(2), 'Rook'); // officers cannot change ranks
    expect(h.tx.errorsFor(2)).toEqual(['Only the Guild Master may change ranks.']);
    await h.svc.guildPromote(h.actor(1), 'Offi'); // only a transfer goes higher
    await h.svc.guildDemote(h.actor(1), 'Rook'); // already at the bottom
    expect(h.tx.errorsFor(1)).toEqual(['Offi is already Officer.', 'Rook is already Member.']);
  });

  it('deleting a held rank drops its holders to the joining rank and restamps them', async () => {
    const h = await seated();
    await h.svc.guildSetRanks(h.actor(1), ladder());
    await h.svc.guildPromote(h.actor(1), 'Vet');
    await h.svc.guildPromote(h.actor(1), 'Vet'); // Vet -> r1 (bank)
    h.tx.membershipStamps = [];
    const without = ladder().filter((r) => r.id !== 'r1');
    await h.svc.guildSetRanks(h.actor(1), without);
    expect((await h.db.guildMembership(3))?.rank).toBe('member');
    expect(h.tx.membershipStamps).toContainEqual({
      id: 3,
      membership: { ...G, rank: 'member', bankRights: [] },
    });
  });

  it('invite follows the ladder: a granted custom rank may, a revoked officer may not', async () => {
    const h = await seated();
    const next = ladder([]);
    next[3].perms = ['invite']; // the untitled r2 may recruit
    await h.svc.guildSetRanks(h.actor(1), next);
    await h.svc.guildPromote(h.actor(1), 'Vet'); // Vet -> r2
    h.tx.clear();
    await h.svc.guildInvite(h.actor(2), 'Out');
    expect(h.tx.errorsFor(2)).toEqual(['Only officers and the Guild Master may invite.']);
    expect(await h.svc.guildInvite(h.actor(3), 'Out')).toBe('sent');
  });

  it('remove follows the ladder and reaches strictly lower ranks only', async () => {
    const h = await seated();
    const next = ladder(['remove']);
    await h.svc.guildSetRanks(h.actor(1), next);
    await h.svc.guildPromote(h.actor(1), 'Vet');
    await h.svc.guildPromote(h.actor(1), 'Vet'); // Vet -> r1 (no remove)
    h.tx.clear();
    await h.svc.guildKick(h.actor(3), 'Rook');
    expect(h.tx.errorsFor(3)).toEqual(['Only officers and the Guild Master may remove members.']);
    await h.svc.guildKick(h.actor(2), 'Vet'); // officer (remove) over r1
    expect(await h.db.guildMembership(3)).toBeNull();
  });

  it('officer chat follows the ladder for speakers AND listeners', async () => {
    const h = await seated();
    await h.svc.guildSetRanks(h.actor(1), ladder(['invite']));
    await h.svc.guildPromote(h.actor(1), 'Vet');
    await h.svc.guildPromote(h.actor(1), 'Vet'); // Vet -> r1 (officerChat)
    h.tx.clear();
    expect(await h.svc.officerChat(h.actor(2), 'hello')).toBe(false);
    expect(h.tx.errorsFor(2)).toEqual(['Only officers and the Guild Master can use officer chat.']);
    expect(await h.svc.officerChat(h.actor(3), 'veterans only')).toBe(true);
    const heard = (id: number) =>
      h.tx.eventsFor(id).some((e) => e.type === 'chat' && e.text === 'veterans only');
    expect([1, 2, 3, 4].map(heard)).toEqual([true, false, true, false]);
  });

  it('the billboard and calendar follow their own permissions', async () => {
    const h = await seated();
    const next = ladder(['motd']);
    next[4].perms = ['events']; // every joining member may book events
    await h.svc.guildSetRanks(h.actor(1), next);
    h.tx.clear();
    await h.svc.guildSetMotd(h.actor(2), 'Raid at eight');
    await h.svc.guildSetMotd(h.actor(4), 'nope');
    await h.svc.guildEventCreate(h.actor(4), {
      day: new Date(h.now()).toISOString().slice(0, 10),
      hour: 20,
      title: 'Raid',
      note: '',
    });
    await h.svc.guildEventCreate(h.actor(2), {
      day: new Date(h.now()).toISOString().slice(0, 10),
      hour: 21,
      title: 'Officers',
      note: '',
    });
    const codes = (id: number, type: string) =>
      h.tx
        .eventsFor(id)
        .filter((e) => e.type === type)
        .map((e: any) => e.code);
    expect(codes(2, 'motdResult')).toEqual(['set']);
    expect(codes(4, 'motdResult')).toEqual(['notOfficer']);
    expect(codes(4, 'calendarResult')).toEqual(['created']);
    expect(codes(2, 'calendarResult')).toEqual(['notOfficer']);
  });

  it('pledge notifications reach the ranks that may invite', async () => {
    const h = await seated();
    const next = ladder([]);
    next[2].perms = ['invite']; // Veteran recruits; the officer no longer does
    await h.svc.guildSetRanks(h.actor(1), next);
    await h.svc.guildPromote(h.actor(1), 'Vet');
    await h.svc.guildPromote(h.actor(1), 'Vet'); // Vet -> r1
    h.tx.clear();
    await h.svc.guildPledge(h.actor(5), 'Iron Vanguard');
    const told = (id: number) => h.tx.textFor(id).includes('Out has pledged to your guild.');
    expect([1, 2, 3, 4].map(told)).toEqual([true, false, true, false]);
    // The officer dashboard follows the same permission.
    expect((await h.svc.snapshot(3)).guild?.pledges.map((p) => p.name)).toEqual(['Out']);
    expect((await h.svc.snapshot(2)).guild?.pledges).toEqual([]);
  });

  it('a transfer steps the old leader down to the most senior remaining rank', async () => {
    const h = await seated();
    const next = ladder().filter((r) => r.id !== 'officer');
    await h.svc.guildSetRanks(h.actor(1), next); // Offi falls back to member
    h.tx.membershipStamps = [];
    await h.svc.guildTransferLeader(h.actor(1), 'Rook');
    expect((await h.db.guildMembership(1))?.rank).toBe('r1');
    // r1 holds the bank, so the stepped-down leader keeps vault access.
    expect(h.tx.membershipStamps).toContainEqual({
      id: 1,
      membership: { ...G, rank: 'officer', bankRights: [...GUILD_BANK_RIGHTS] },
    });
  });

  it('an id the ladder does not know reads as the joining rank everywhere', async () => {
    const h = await seated();
    h.db.setRankRaw(2, 'r42'); // a rank deleted under a racing write
    const snap = await h.svc.snapshot(2);
    expect(snap.guild?.rank).toBe('member');
    expect(snap.guild?.members.find((m) => m.name === 'Offi')?.rank).toBe('member');
    await h.svc.guildInvite(h.actor(2), 'Out');
    expect(h.tx.errorsFor(2)).toEqual(['Only officers and the Guild Master may invite.']);
  });
});
