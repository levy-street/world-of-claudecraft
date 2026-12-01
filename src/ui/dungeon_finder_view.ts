// Dungeon Finder window: the pure view core (docs/prd/dungeon-finder.md).
// Maps IWorld-shaped finder state + painter-local UI state (tab, selection,
// staged form choices) to a render model. DOM-free and i18n-free: it emits raw
// ids, numbers, and flags; the painter localizes names via tEntity /
// itemDisplayName / t(). Registered in UI_PURE_CORES (tests/architecture.test.ts)
// and driven directly by tests/dungeon_finder_view.test.ts with both Sim-shaped
// and ClientWorld-shaped inputs.
//
// Time-driven numbers (queue wait, proposal countdown, cooldown, accepted
// count) live in `clocks`, OUTSIDE the render-skip signature: the painter
// repaints structure only when `sig` changes and refreshes the clock text
// slots in place, so a ticking countdown never rebuilds the window.

import {
  HEROIC_DUNGEON_TUNING,
  PER_BOSS_RAID_HEROIC_FINALES,
} from '../sim/content/dungeon_difficulty';
import {
  FINDER_ACTIVITIES,
  FINDER_GUILD_TAG,
  FINDER_LISTING_TAGS,
  type FinderActivity,
  type FinderActivityKind,
  type FinderListingTag,
  finderActivity,
  finderEncounterBodyIds,
} from '../sim/content/dungeon_finder';
import { HEROIC_BOSS_LOOT } from '../sim/content/heroic_loot';
import type { Role } from '../sim/content/talents';
import { activeDungeonDoorPos, DELVE_LIST, DUNGEONS, ITEMS, MOBS, zoneAt } from '../sim/data';
import { lootEntryRollsOnClaim } from '../sim/loot/loot_difficulty_gate';
import { bossLockoutId, PER_BOSS_LOCKOUT_RAIDS } from '../sim/raid_boss_lockout_id';
import { compatibleFinderRoles } from '../sim/social/dungeon_finder';
import type { FinderAdvertCooldownView } from '../sim/social/finder_advert';
import { FINDER_PLAYER_APPLICATION_CAP } from '../sim/social/finder_applications';
import { finderLevelEligible, finderListingLevelEligible } from '../sim/social/finder_level_band';
import { finderDifficultySiblings } from '../sim/social/finder_listing_edit';
import type { DungeonDifficulty, PlayerClass } from '../sim/types';
import { delveCatalogueDetail, delveCatalogueRows } from './dungeon_catalogue_view';
import {
  type FinderCreateAvailableOptionView,
  type FinderCreateBlock,
  type FinderCreateLockedOptionView,
  finderCreateBlock,
  finderCreateLockedOptions,
  finderCreateOptions,
} from './dungeon_finder_create_gate_core';

// ItemDef.quality is an inline optional union in sim/types.ts; name it here for
// the loot rows (undefined quality renders as 'common').
export type FinderItemQuality = 'poor' | 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

import type {
  DungeonFinderBoard,
  DungeonFinderInfo,
  DungeonFinderListingView,
  DungeonFinderMyListingView,
  RaidLockout,
} from '../world_api';

export type FinderTab = 'catalogue' | 'queue' | 'board' | 'vault';

// Directory of the prerendered boss portrait stills (WebP, fixed 128x128).
export const FINDER_PORTRAIT_DIR = '/ui/dungeons';

export type FinderBlockReason = 'level' | null;

/** A per-boss raid's weekly saves on one difficulty (the Smith's Heart): how
 *  many of its encounters MY character is saved to, out of all of them. Null
 *  for every activity that locks per room or not at all. */
export interface FinderBossSaves {
  saved: number;
  total: number;
}

export interface FinderActivityRowView {
  id: string;
  dungeonId: string;
  difficulty: DungeonDifficulty;
  kind: FinderActivityKind | 'delve';
  minLevel: number;
  maxLevel: number;
  size: number;
  eligible: boolean;
  blocked: FinderBlockReason;
  // Whole minutes left on MY lockout for this activity (0 = unlocked). Minute
  // granularity keeps the render-skip signature from churning every second.
  lockedMinutes: number;
  // A per-boss raid's saves (null elsewhere): a partly saved run is no lock,
  // since the door never reads these, so the row names the count instead.
  bossSaves: FinderBossSaves | null;
  selected: boolean;
  // The final boss's prerendered still: the activity's rail/detail icon.
  portraitUrl: string;
}

export interface FinderLootItemView {
  itemId: string;
  chance: number; // 0..1 (within a group: the share of the guaranteed roll)
  quality: FinderItemQuality;
}

export interface FinderLootGroupView {
  previewFiltered?: boolean;
  // True when the group's chances partition a full draw (sum ~1), so exactly
  // one item always drops; false for authored bonus groups whose chances sum
  // below 1 (at most one item drops).
  guaranteed: boolean;
  items: FinderLootItemView[];
}

export interface FinderEncounterViewModel {
  mobId: string;
  final: boolean;
  summoned: boolean;
  mechanics: string[];
  portraitUrl: string;
  copper: number;
  // Roll groups: exactly one item of each group drops (chances within a group
  // partition one draw). Singles: independent authored chances.
  groups: FinderLootGroupView[];
  singles: FinderLootItemView[];
  // Extra heroic-only rows appended on heroic difficulty.
  heroicGroups: FinderLootGroupView[];
  heroicSingles: FinderLootItemView[];
}

export interface FinderActivityDetailView {
  id: string;
  dungeonId: string;
  difficulty: DungeonDifficulty;
  kind: FinderActivityKind | 'delve';
  minLevel: number;
  maxLevel: number;
  size: number;
  composition: { tank: number; healer: number; dps: number } | null;
  autoQueue: boolean;
  entrance: { x: number; z: number; zoneId: string };
  lockout: FinderActivity['lockout'];
  lockedMinutes: number;
  bossSaves: FinderBossSaves | null;
  attunementQuestId: string | null;
  heroicMarks: number; // marks per participant on the heroic final boss (0 = none)
  eligible: boolean;
  blocked: FinderBlockReason;
  encounters: FinderEncounterViewModel[];
}

export interface FinderRoleOptionView {
  role: Role;
  eligible: boolean;
  selected: boolean;
}

export interface FinderQueueOptionView {
  id: string;
  dungeonId: string;
  difficulty: DungeonDifficulty;
  kind: FinderActivityKind;
  // The level band, captioned on a level-blocked option.
  minLevel: number;
  maxLevel: number;
  eligible: boolean;
  blocked: FinderBlockReason;
  checked: boolean; // painter-staged pre-join selection, or live selection while queued
}

export interface FinderProposalPanelView {
  id: number;
  activityId: string;
  dungeonId: string;
  difficulty: DungeonDifficulty;
  role: Role;
  size: number;
  myResponse: 'pending' | 'accepted';
}

export interface FinderQueuePanelView {
  roles: FinderRoleOptionView[];
  inParty: boolean;
  isLeader: boolean; // solo counts as leader of self
  queuedActivities: string[]; // live selection while queued ([] otherwise)
  queued: boolean;
  onCooldown: boolean;
  canQueue: boolean; // roles picked, leader-or-solo, not queued, not on cooldown
  options: FinderQueueOptionView[];
  proposal: FinderProposalPanelView | null;
}

export interface FinderListingRowView extends DungeonFinderListingView {
  applicationRole: Role | null;
  dungeonId: string;
  difficulty: DungeonDifficulty;
  kind: FinderActivityKind;
  mine: boolean;
  applied: boolean;
  canApply: boolean;
  blocked: FinderBlockReason;
  // A Guild Party for a guild I am not in: shown, but never appliable.
  guildLocked: boolean;
}

export interface FinderBoardPanelView {
  listings: FinderListingRowView[];
  myListing: DungeonFinderMyListingView | null;
  myApplicationListingId: number | null;
  canCreate: boolean;
  createGate: 'leader' | 'exists' | null;
  // All eligible activities for a new listing (the whole catalogue, filtered
  // to what my current group could lead).
  createOptions: FinderCreateAvailableOptionView[];
  // Activities my group has room for but my level falls outside of: the
  // create form lists them disabled with their level band.
  createLocked: FinderCreateLockedOptionView[];
  // Why Create Group cannot show (null = it can): the board words this
  // reason in the button's place (dungeon_finder_create_gate_core.ts).
  createBlock: FinderCreateBlock | null;
  tags: readonly FinderListingTag[];
  // My guild name ('' = none): a Guild Party needs one to be created.
  guild: string;
  // My listing's advert buttons (null until a snapshot carries the cooldowns).
  advert: FinderAdvertCooldownView | null;
  // The party members other than me that a listing I lead brings along, with
  // the roles their class can fill (empty when solo or not the leader).
  partyMembers: FinderPartyMemberView[];
  // My listing's difficulty switch: the current activity plus the same
  // content's other difficulties (empty when there is nothing to switch to).
  difficultyOptions: FinderDifficultyOptionView[];
}

export interface FinderPartyMemberView {
  pid: number;
  name: string;
  cls: PlayerClass;
  level: number;
  roles: Role[];
  // The role I assigned on my published listing (null = their own selection).
  assigned: Role | null;
}

export interface FinderDifficultyOptionView {
  id: string;
  difficulty: DungeonDifficulty;
  current: boolean;
  // My group fits the option's level band and size.
  eligible: boolean;
}

// Live text slots the painter refreshes in place (1 Hz max), outside `sig`.
export interface FinderClocksView {
  queueWaited: number | null; // whole seconds in queue
  cooldown: number; // whole seconds left (0 = clear)
  proposalRemaining: number | null; // whole seconds left on the proposal
  proposalAccepted: number | null; // members accepted so far
  proposalSize: number | null;
}

export type DungeonFinderViewModel =
  | { kind: 'loading' }
  | {
      kind: 'live';
      tab: FinderTab;
      rows: FinderActivityRowView[];
      detail: FinderActivityDetailView | null;
      queue: FinderQueuePanelView;
      board: FinderBoardPanelView;
      clocks: FinderClocksView;
      sig: string;
    };

export interface FinderPartyRosterEntry {
  pid: number;
  name: string;
  cls: PlayerClass;
  level: number;
}

export interface DungeonFinderViewInput {
  info: DungeonFinderInfo | null;
  board: DungeonFinderBoard | null;
  playerLevel: number;
  playerClass: PlayerClass;
  playerId: number;
  specRole: Role | null;
  // Derived from partyInfo by the painter (null = solo).
  party: {
    leader: number;
    size: number;
    // The roster, for the leader's "bring your party" role pickers.
    members?: readonly FinderPartyRosterEntry[];
  } | null;
  // The current party leader's name (mine, if I lead), used only to recognize
  // a board listing as MY OWN group when I am a non-leader member (the board
  // carries no member pids, only class/level/role; character names are
  // unique PER REALM, and the board is realm-scoped, so a name match is
  // exact in production). Null when solo.
  partyLeaderName: string | null;
  lockouts: RaidLockout[];
  // My mirrored guild name ('' = guildless), for Guild Party gating.
  playerGuild?: string;
  // Painter-local UI state.
  tab: FinderTab;
  selectedActivityId: string | null;
  stagedActivityIds: readonly string[]; // pre-join checklist while NOT queued
  includeDelves?: boolean;
}

function partyMembersFor(
  input: DungeonFinderViewInput,
  info: DungeonFinderInfo,
): FinderPartyMemberView[] {
  const assigned = new Map((info.myListing?.partyRoles ?? []).map((e) => [e.pid, e.role]));
  return (input.party?.members ?? [])
    .filter((member) => member.pid !== input.playerId)
    .map((member) => ({
      ...member,
      roles: compatibleFinderRoles(member.cls, member.level, null),
      assigned: assigned.get(member.pid) ?? null,
    }));
}

function difficultyOptionsFor(
  info: DungeonFinderInfo,
  members: readonly FinderPartyRosterEntry[] | null,
  level: number,
): FinderDifficultyOptionView[] {
  const mine = info.myListing;
  const current = mine ? finderActivity(mine.activityId) : undefined;
  // A running expedition's difficulty belongs to its instance.
  if (!current || info.expedition?.open) return [];
  const siblings = finderDifficultySiblings(current.id);
  if (siblings.length === 0) return [];
  const levels = members?.map((member) => member.level) ?? [level];
  const size = members?.length ?? 1;
  return [current, ...siblings]
    .sort((a, b) => FINDER_ACTIVITIES.indexOf(a) - FINDER_ACTIVITIES.indexOf(b))
    .map((activity) => ({
      id: activity.id,
      difficulty: activity.difficulty,
      current: activity.id === current.id,
      eligible:
        activity.id === current.id ||
        (size < activity.size && levels.every((l) => listingBlockReasonFor(activity, l) === null)),
    }));
}

// The catalogue and Quick Match read the strict band; the Groups board (a
// listing's Apply and its difficulty switch) only needs minLevel, the sim's
// own rule (src/sim/social/finder_level_band.ts).
function blockReasonFor(activity: FinderActivity, level: number): FinderBlockReason {
  return finderLevelEligible(activity, level) ? null : 'level';
}

function listingBlockReasonFor(activity: FinderActivity, level: number): FinderBlockReason {
  return finderListingLevelEligible(activity, level) ? null : 'level';
}

/** The remaining ms of each lock id still held (absent = not saved). */
function heldLockMs(lockouts: readonly RaidLockout[], id: string): number {
  const hit = lockouts.find((l) => l.id === id);
  return hit && hit.msRemaining > 0 ? hit.msRemaining : 0;
}

/** A per-boss raid's saves for MY character on the activity's difficulty
 *  (raid_boss_lockout_id.ts ids, `<raid>:<encounter>[:heroic]`, one per
 *  finder encounter, a council keyed on its first body), plus the longest
 *  lock left among them. Null for an activity that does not lock per boss. */
export function bossSavesFor(
  activity: FinderActivity,
  lockouts: readonly RaidLockout[],
): (FinderBossSaves & { ms: number }) | null {
  if (!PER_BOSS_LOCKOUT_RAIDS.has(activity.dungeonId)) return null;
  let saved = 0;
  let ms = 0;
  for (const encounter of activity.encounters) {
    const held = heldLockMs(
      lockouts,
      bossLockoutId(activity.dungeonId, encounter.mobId, activity.difficulty),
    );
    if (held > 0) saved++;
    ms = Math.max(ms, held);
  }
  return { saved, total: activity.encounters.length, ms };
}

function bossSavesView(
  activity: FinderActivity,
  lockouts: readonly RaidLockout[],
): FinderBossSaves | null {
  const saves = bossSavesFor(activity, lockouts);
  return saves ? { saved: saves.saved, total: saves.total } : null;
}

// The longest remaining lock across the activity's rooms: a family that locks
// per boss room (the Ignivar raid) reads every room it declares, so a player
// locked to Varkhul alone still sees the lock on the one catalogue row. A raid
// that locks per BOSS (the Smith's Heart) reads as locked only once every one
// of its bosses holds a save on that difficulty (until then the run still pays
// its unsaved bosses, and bossSaves names the count).
export function lockoutMinutesFor(activity: FinderActivity, lockouts: RaidLockout[]): number {
  if (activity.lockout === 'none') return 0;
  const saves = bossSavesFor(activity, lockouts);
  if (saves) {
    if (saves.total === 0 || saves.saved < saves.total) return 0;
    return Math.max(1, Math.ceil(saves.ms / 60000));
  }
  const ids = [activity.dungeonId, ...(activity.lockoutDungeonIds ?? [])];
  let ms = 0;
  for (const id of ids) {
    const key = activity.difficulty === 'heroic' ? `${id}:heroic` : id;
    const hit = lockouts.find((l) => l.id === key);
    if (hit) ms = Math.max(ms, hit.msRemaining);
  }
  return ms > 0 ? Math.max(1, Math.ceil(ms / 60000)) : 0;
}

function lootItem(entry: { itemId?: string; chance: number }): FinderLootItemView | null {
  if (!entry.itemId) return null;
  const def = ITEMS[entry.itemId];
  if (!def) return null;
  return { itemId: entry.itemId, chance: entry.chance, quality: def.quality ?? 'common' };
}

function lootGroups(entries: { itemId?: string; chance: number; rollGroup?: string }[]): {
  groups: FinderLootGroupView[];
  singles: FinderLootItemView[];
} {
  const byGroup = new Map<string, FinderLootItemView[]>();
  const singles: FinderLootItemView[] = [];
  for (const entry of entries) {
    const item = lootItem(entry);
    if (!item) continue;
    if (entry.rollGroup) {
      const list = byGroup.get(entry.rollGroup) ?? [];
      list.push(item);
      byGroup.set(entry.rollGroup, list);
    } else {
      singles.push(item);
    }
  }
  return {
    groups: [...byGroup.values()].map((items) => ({
      guaranteed: items.reduce((sum, i) => sum + i.chance, 0) >= 0.999,
      items,
    })),
    singles,
  };
}

function buildEncounters(
  activity: Pick<FinderActivity, 'encounters' | 'difficulty'>,
): FinderEncounterViewModel[] {
  const out: FinderEncounterViewModel[] = [];
  for (const enc of activity.encounters) {
    const mob = MOBS[enc.mobId];
    if (!mob) continue;
    // Mirror the roller's difficulty gate: a heroic activity never previews a
    // Normal-only row, because the heroic kill never rolls it.
    const heroicClaim = activity.difficulty === 'heroic';
    // A boss of several bodies (the Mere Hydra's three heads) pays every
    // body's table once per kill, so the one preview adds them up.
    const bodyIds = finderEncounterBodyIds(enc);
    const loot = bodyIds
      .flatMap((bodyId) => MOBS[bodyId]?.loot ?? [])
      .filter((e) => !e.questId && lootEntryRollsOnClaim(e, heroicClaim));
    const { groups, singles } = lootGroups(loot);
    let copper = 0;
    // Mirror the roller's money arm: a heroic activity's finale pays the
    // raised heroicCopper base (same truthy-copper gate), so the preview
    // must advertise the number the kill actually pays.
    const heroicFinale = activity.difficulty === 'heroic' && enc.final === true;
    for (const e of loot)
      if (e.copper)
        copper += heroicFinale && e.heroicCopper !== undefined ? e.heroicCopper : e.copper;
    const heroicLoot = heroicClaim
      ? lootGroups(bodyIds.flatMap((bodyId) => HEROIC_BOSS_LOOT[bodyId] ?? []))
      : { groups: [], singles: [] };
    // Mirror the roller's heroic-append gate exactly: a heroic claim rolls
    // HEROIC_BOSS_LOOT for ANY encounter that has a table, finale or not
    // (loot_roll.ts reads the table by mob id with no finale condition), so
    // the preview must not hide a non-finale boss's heroic slot, and it lists
    // the table's group-less singles too (the Wildheart Beastmaster's
    // heroic-only Duskwhisper is one).
    out.push({
      mobId: enc.mobId,
      final: enc.final === true,
      summoned: enc.summoned === true,
      mechanics: [...enc.mechanics],
      portraitUrl: `${FINDER_PORTRAIT_DIR}/${enc.mobId}.webp`,
      copper,
      groups,
      singles,
      heroicGroups: heroicLoot.groups,
      heroicSingles: heroicLoot.singles,
    });
  }
  return out;
}

/** All procedural item icons the catalogue can paint, derived through the same
 *  encounter/heroic-loot path as the visible detail model. Main uses this as a
 *  loading-screen priority list so selecting any activity never serializes a
 *  cold 96px icon on the UI thread. */
export function finderLootItemIds(): string[] {
  const ids = new Set<string>();
  for (const activity of FINDER_ACTIVITIES) {
    for (const encounter of buildEncounters(activity)) {
      for (const group of [...encounter.groups, ...encounter.heroicGroups]) {
        for (const item of group.items) ids.add(item.itemId);
      }
      for (const item of [...encounter.singles, ...encounter.heroicSingles]) ids.add(item.itemId);
    }
  }
  return [...ids];
}

function buildDetail(
  activity: FinderActivity,
  level: number,
  lockouts: RaidLockout[],
): FinderActivityDetailView {
  const entrance = DUNGEONS[activity.entranceDungeonId];
  const door = entrance ? activeDungeonDoorPos(entrance) : { x: 0, z: 0 };
  // The heroic final's marks: the room tuning, else a per-boss raid's finale.
  const marks =
    HEROIC_DUNGEON_TUNING[activity.dungeonId]?.marksPerParticipant ??
    PER_BOSS_RAID_HEROIC_FINALES[activity.dungeonId]?.marksPerParticipant ??
    0;
  const blocked = blockReasonFor(activity, level);
  return {
    id: activity.id,
    dungeonId: activity.dungeonId,
    difficulty: activity.difficulty,
    kind: activity.kind,
    minLevel: activity.minLevel,
    maxLevel: activity.maxLevel,
    size: activity.size,
    composition: activity.composition ? { ...activity.composition } : null,
    autoQueue: activity.autoQueue,
    entrance: { x: door.x, z: door.z, zoneId: zoneAt(door.x, door.z).id },
    lockout: activity.lockout,
    lockedMinutes: lockoutMinutesFor(activity, lockouts),
    bossSaves: bossSavesView(activity, lockouts),
    attunementQuestId: activity.attunementQuestId ?? null,
    heroicMarks: activity.difficulty === 'heroic' ? marks : 0,
    eligible: blocked === null,
    blocked,
    encounters: buildEncounters(activity),
  };
}

export function buildDungeonFinderView(input: DungeonFinderViewInput): DungeonFinderViewModel {
  const { info } = input;
  if (!info) return { kind: 'loading' };

  const level = input.playerLevel;
  const specRole = input.specRole;
  const selectedId =
    input.selectedActivityId &&
    (finderActivity(input.selectedActivityId) ||
      (input.includeDelves && DELVE_LIST.some((d) => `delve:${d.id}` === input.selectedActivityId)))
      ? input.selectedActivityId
      : FINDER_ACTIVITIES[0].id;

  const rows: FinderActivityRowView[] = FINDER_ACTIVITIES.map((a) => {
    const blocked = blockReasonFor(a, level);
    const finalEnc = a.encounters.find((e) => e.final) ?? a.encounters[a.encounters.length - 1];
    return {
      portraitUrl: `${FINDER_PORTRAIT_DIR}/${finalEnc.mobId}.webp`,
      id: a.id,
      dungeonId: a.dungeonId,
      difficulty: a.difficulty,
      kind: a.kind,
      minLevel: a.minLevel,
      maxLevel: a.maxLevel,
      size: a.size,
      eligible: blocked === null,
      blocked,
      lockedMinutes: lockoutMinutesFor(a, input.lockouts),
      bossSaves: bossSavesView(a, input.lockouts),
      selected: a.id === selectedId,
    };
  });
  if (input.includeDelves) rows.push(...delveCatalogueRows(level, selectedId));
  const selected = finderActivity(selectedId);
  const delve = input.includeDelves ? DELVE_LIST.find((d) => `delve:${d.id}` === selectedId) : null;
  const detail = selected
    ? buildDetail(selected, level, input.lockouts)
    : delve
      ? delveCatalogueDetail(
          selectedId,
          level,
          buildEncounters({
            difficulty: 'normal',
            encounters: delve.bosses.map((mobId) => ({ mobId, final: true, mechanics: [] })),
          }),
        )
      : null;

  // --- Quick Match panel ---
  const eligibleRoles = compatibleFinderRoles(input.playerClass, level, specRole);
  const roleOptions: FinderRoleOptionView[] = (['tank', 'healer', 'dps'] as const).map((role) => ({
    role,
    eligible: eligibleRoles.includes(role),
    selected: info.roles.includes(role),
  }));
  const queued = info.queue !== null;
  const isLeader = input.party === null || input.party.leader === input.playerId;
  const onCooldown = info.cooldown > 0;
  const options: FinderQueueOptionView[] = FINDER_ACTIVITIES.filter((a) => a.autoQueue).map((a) => {
    const blocked = blockReasonFor(a, level);
    return {
      id: a.id,
      dungeonId: a.dungeonId,
      difficulty: a.difficulty,
      kind: a.kind,
      minLevel: a.minLevel,
      maxLevel: a.maxLevel,
      eligible: blocked === null,
      blocked,
      checked: queued
        ? (info.queue?.activities.includes(a.id) ?? false)
        : input.stagedActivityIds.includes(a.id),
    };
  });
  const proposalActivity = info.proposal ? finderActivity(info.proposal.activityId) : null;
  const queuePanel: FinderQueuePanelView = {
    roles: roleOptions,
    inParty: input.party !== null,
    isLeader,
    queuedActivities: info.queue ? [...info.queue.activities] : [],
    queued,
    onCooldown,
    canQueue:
      !queued &&
      !onCooldown &&
      isLeader &&
      info.roles.length > 0 &&
      options.some((o) => o.checked && o.eligible),
    options,
    proposal:
      info.proposal && proposalActivity
        ? {
            id: info.proposal.id,
            activityId: info.proposal.activityId,
            dungeonId: proposalActivity.dungeonId,
            difficulty: proposalActivity.difficulty,
            role: info.proposal.role,
            size: info.proposal.size,
            myResponse: info.proposal.myResponse,
          }
        : null,
  };

  // --- Premade board panel ---
  const board = input.board ?? [];
  const applications = info.myApplications ?? (info.myApplication ? [info.myApplication] : []);
  const listings: FinderListingRowView[] = [];
  for (const listing of board) {
    const activity = finderActivity(listing.activityId);
    if (!activity) continue;
    const applied = applications.some((application) => application.listingId === listing.id);
    const mine = info.myListing?.id === listing.id;
    const locked = lockoutMinutesFor(activity, input.lockouts) > 0;
    // Hide a listing for the group I am ALREADY part of, whether I lead it
    // (mine) or I am one of the leader's party members browsing the same
    // board (matched by leader name: the board carries no member pids).
    const alreadyInGroup =
      mine || (input.partyLeaderName !== null && listing.leaderName === input.partyLeaderName);
    if (alreadyInGroup) continue;
    // Issue #2030: a listing for a dungeon/raid I am currently locked out of
    // is not something I can usefully apply to, and showing it invites a
    // player to join a group only to discover the lockout at the door. Hide
    // it from the browse list. A listing I have already applied to stays
    // visible even while locked out, so its row (and withdraw control) keep
    // existing: otherwise a pending application could never be withdrawn
    // once the lockout landed. My OWN listing no longer reaches this filter
    // (the issue-2031 alreadyInGroup skip above hides it from browse
    // entirely); a locked-out leader keeps managing theirs through the
    // separate `myListing` panel, which no lockout ever filters. The `!mine`
    // guard stays as belt and braces should the skip above ever narrow.
    if (!applied && !mine && locked) continue;
    const blocked = listingBlockReasonFor(activity, level);
    const guildLocked =
      listing.tags.includes(FINDER_GUILD_TAG) &&
      (!input.playerGuild || input.playerGuild !== listing.guild);
    const applicationRole = listing.expedition
      ? (info.roles.find((role) => eligibleRoles.includes(role)) ?? eligibleRoles[0] ?? null)
      : null;
    const roleFit = listing.expedition
      ? applicationRole !== null
      : activity.composition === null || info.roles.some((r) => (listing.needed?.[r] ?? 0) > 0);
    const pendingAvailable = listing.expedition
      ? applications.length < FINDER_PLAYER_APPLICATION_CAP &&
        applications.every((app) => app.remaining !== undefined)
      : applications.length === 0;
    listings.push({
      ...listing,
      dungeonId: activity.dungeonId,
      difficulty: activity.difficulty,
      kind: activity.kind,
      mine,
      applied,
      applicationRole,
      blocked,
      guildLocked,
      canApply:
        !mine &&
        !guildLocked &&
        blocked === null &&
        input.party === null &&
        !applied &&
        pendingAvailable &&
        (!listing.expedition || (!queued && info.proposal === null)) &&
        listing.size < listing.capacity &&
        roleFit,
    });
  }
  const partySize = input.party?.size ?? 1;
  const boardPanel: FinderBoardPanelView = {
    listings,
    myListing: info.myListing,
    myApplicationListingId: applications[0]?.listingId ?? null,
    canCreate: info.myListing === null && isLeader,
    createGate: info.myListing !== null ? 'exists' : isLeader ? null : 'leader',
    createOptions: finderCreateOptions(FINDER_ACTIVITIES, level, partySize),
    createLocked: finderCreateLockedOptions(FINDER_ACTIVITIES, level, partySize),
    createBlock: finderCreateBlock({
      activities: FINDER_ACTIVITIES,
      level,
      partySize,
      hasListing: info.myListing !== null,
      isLeader,
    }),
    tags: FINDER_LISTING_TAGS,
    guild: input.playerGuild ?? '',
    advert: info.advert ?? null,
    // A running expedition seats by its own roster roles, so no pickers there.
    partyMembers:
      isLeader && !(info.myListing && info.expedition?.open) ? partyMembersFor(input, info) : [],
    difficultyOptions: difficultyOptionsFor(info, input.party?.members ?? null, level),
  };

  const clocks: FinderClocksView = {
    queueWaited: info.queue?.waited ?? null,
    cooldown: info.cooldown,
    proposalRemaining: info.proposal?.remaining ?? null,
    proposalAccepted: info.proposal?.accepted ?? null,
    proposalSize: info.proposal?.size ?? null,
  };

  // Render-skip signature: every STRUCTURAL input, none of the 1 Hz clock
  // numbers (those repaint through the clock slots). Kept as raw source data,
  // matched verbatim, so the painter rebuilds exactly when a source changes.
  const sig = JSON.stringify([
    input.tab,
    selectedId,
    rows.map((r) => [r.eligible, r.blocked, r.lockedMinutes, r.bossSaves?.saved ?? null]),
    info.roles,
    eligibleRoles,
    queuePanel.isLeader,
    queuePanel.queued,
    queuePanel.onCooldown,
    queuePanel.canQueue,
    options.map((o) => [o.id, o.eligible, o.blocked, o.checked]),
    info.proposal ? [info.proposal.id, info.proposal.role, info.proposal.myResponse] : null,
    listings.map((l) => [
      l.id,
      l.size,
      l.needed,
      l.tags,
      l.members,
      l.applied,
      l.canApply,
      l.mine,
      l.applicationRole,
      l.details,
      l.expedition,
      l.guild,
      l.guildLocked,
    ]),
    boardPanel.guild,
    boardPanel.advert,
    boardPanel.partyMembers,
    boardPanel.difficultyOptions,
    info.myListing
      ? {
          ...info.myListing,
          // Applicant expiry is not displayed here. Keep the controls mounted
          // until the applicant actually changes or leaves the listing.
          applicants: info.myListing.applicants.map(
            ({ remaining: _remaining, ...applicant }) => applicant,
          ),
        }
      : null,
    applications.map((app) => app.listingId),
    boardPanel.canCreate,
    boardPanel.createBlock,
    boardPanel.createLocked.map((o) => o.id),
    input.stagedActivityIds,
  ]);

  return {
    kind: 'live',
    tab: input.tab,
    rows,
    detail,
    queue: queuePanel,
    board: boardPanel,
    clocks,
    sig,
  };
}

// ---------------------------------------------------------------------------
// Proposal popup (the WoW-style "group found" prompt shown OUTSIDE the finder
// window, at the top of the screen). Same pure-core rules as the window view:
// DOM/i18n-free, clock numbers outside the signature.
// ---------------------------------------------------------------------------

export interface FinderProposalPopupSlot {
  role: Role;
  total: number;
  accepted: number;
  mine: boolean; // my assigned role slot (highlighted)
}

export interface FinderProposalPopupView {
  dungeonId: string;
  difficulty: DungeonDifficulty;
  slots: FinderProposalPopupSlot[];
  myResponse: 'pending' | 'accepted';
  remaining: number; // whole seconds (clock slot, OUTSIDE sig)
  sig: string;
}

// null = no live proposal (the popup closes itself).
export function buildFinderProposalPopupView(
  info: DungeonFinderInfo | null,
): FinderProposalPopupView | null {
  const p = info?.proposal;
  if (!p) return null;
  const activity = finderActivity(p.activityId);
  if (!activity || activity.composition === null) return null;
  const comp = activity.composition;
  const slots: FinderProposalPopupSlot[] = (['tank', 'healer', 'dps'] as const).map((role) => ({
    role,
    total: comp[role],
    accepted: Math.min(comp[role], p.acceptedByRole?.[role] ?? 0),
    mine: p.role === role,
  }));
  return {
    dungeonId: activity.dungeonId,
    difficulty: activity.difficulty,
    slots,
    myResponse: p.myResponse,
    remaining: p.remaining,
    sig: JSON.stringify([
      p.id,
      p.myResponse,
      slots.map((s) => [s.role, s.total, s.accepted, s.mine]),
    ]),
  };
}
