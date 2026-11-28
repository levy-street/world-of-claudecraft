// The Reliquary catalog: data-as-code shelves, pages, and relic slots, plus
// pure read-only projections of the table (isCataloguedRelic*, the source
// resolver). No engine logic lives here; runtime marks and pure completion
// math live in src/sim/reliquary.ts. Player-facing names are English content
// re-localized at the client boundary (the sim never emits Reliquary English
// text).
//
// Page table is append-only once product pages ship: append new pages at the
// END and never reorder or remove an id (ids may be referenced by firstFind
// diagnostics and content pin tests). Phase 2 authors Conquerors; Phase 7
// appends Professions (masterwork marks, rare field notes, key specimens);
// Phase 8 appends Horizons (mounts, weapon skins, titles).
//
// Curation rule (performance + product): every relic is hand-listed. Do not
// auto-scrape every loot row. Prefer rare+ chase uniques, signature dungeon
// brand pieces, HEROIC_BOSS_LOOT gear (not mount reins; those are Horizons),
// and epic set members. Heroic upgraded variants (heroic_<base>) are NOT
// catalogued: markItemDiscovered already credits the base id, so listing both
// would double-count completion.

import { HOARD_BASE_ITEM_IDS } from './hoard_loot';
import {
  FURY_STOCK,
  WARFARE_ITEMS,
  WARFARE_TRINKET_STOCK,
  WORLD_PVP_GOODS_STOCK,
} from './pvp_honor';
import { SEASON2_STOCK } from './pvp_honor_season2';
import {
  RIFT_EPIC_ITEM_IDS,
  RIFT_GEAR_ITEM_IDS,
  RIFT_LEGENDARY_ITEM_IDS,
  RIFT_RARE_ITEM_IDS,
} from './rift/items';
import { SMITH_HEART_PLAYABLE } from './smith_heart';
import { SMITH_HEART_FEAT_DEEDS, SMITH_HEART_META_DEED } from './smith_heart_rewards';
import { VAULT_MATERIAL_POOL } from './treasure_maps';

/** Top-level shelf ids (Overview is virtual UI, not a catalog shelf row). */
export type ReliquaryShelfId = 'conquerors' | 'professions' | 'horizons';

/** How a page reads lifetime clear / kill counts from existing player state. */
export type ReliquaryClearSource =
  | { kind: 'dungeon'; dungeonId: string; difficulty?: 'normal' | 'heroic' | 'any' }
  | { kind: 'delve'; delveId: string }
  /** Existing DeedStats.counters key (e.g. thunzharrKills for the world boss). */
  | { kind: 'deed_stat'; stat: string }
  | { kind: 'none' };

/**
 * Which live id space a source hint's `sourceId` is drawn from.
 *
 * 'boss' is the mob-loot arm, and the name is broader than it reads: the
 * catalog credits mid-bosses, elite trash FAMILIES (sanctum_boneguard,
 * sanctum_drakonid), and open-world rares through it, because all three award
 * loot the same way, off a MobTemplate.loot row keyed by a MOBS id.
 */
export type ReliquarySourceKind =
  | 'boss'
  | 'zone'
  | 'profession'
  | 'deed'
  | 'vendor'
  | 'delve'
  | 'rift'
  | 'quest'
  | 'store'
  | 'activity';

/**
 * Authored answer to "where do I get this?" for one relic. Structured ids
 * only, never prose: the client re-localizes from the id, the same way every
 * other Reliquary name crosses the boundary.
 *
 * A relic with several comparable live routes names ALL of them (see
 * ReliquarySourceHints): the honest answer to "where do I hunt this" is every
 * door, not a guess at the best one. A relic carries NO hint only where content
 * names no route at all; those slots are listed in SOURCE_PENDING_RULING in
 * tests/reliquary_content.test.ts, so the gap stays a visible maintainer
 * decision rather than an invented answer.
 */
export interface ReliquarySourceHint {
  readonly sourceKind: ReliquarySourceKind;
  readonly sourceId: string;
}

/** One relic's authored source: a single hint, or an ordered list when content
 *  really awards it through several comparable routes. The list arm is a
 *  NON-EMPTY tuple on purpose: an authored empty array would carry the
 *  `source` key and so suppress a page default while saying nothing, which is
 *  never a meaning anyone intends, so it fails tsc at the authoring site
 *  instead of waiting for the runtime pin. A one-door relic may be authored
 *  as either shape (the resolver normalizes); the catalog convention is the
 *  bare hint, so `Array.isArray(relic.source)` is NOT a valid "is this
 *  multi-door" test anywhere. The tuple also rejects a WIDENED
 *  `readonly ReliquarySourceHint[]` on purpose: a future helper that computes
 *  its door list (a .map over ids) must assert non-emptiness explicitly
 *  rather than hand the catalog a list that could be empty. */
export type ReliquarySourceHints =
  | ReliquarySourceHint
  | readonly [ReliquarySourceHint, ...ReliquarySourceHint[]];

/** The account storefront that grants Armory weapon skins
 *  (grantWeaponSkinsToAccount in server/game.ts, driven by server/claudium.ts).
 *  Its own id space of exactly one entry: there is one storefront. */
export const RELIQUARY_STORE_SOURCE_ID = 'woc_store' as const;

/**
 * Award ACTIVITIES: player actions that write a trophy directly, with no mob,
 * vendor, or quest in between. Each id names its live write site:
 * - corpse_harvest: src/sim/interaction.ts writes gather_event:perfect_specimen
 *   and grants the HARVEST_COMPONENT_SPECIMENS items on a signed jackpot roll.
 * - masterwork_craft: src/sim/professions/crafting.ts writes masterwork:first on
 *   the first lifetime masterwork proc, from ANY of the gear crafts.
 * - rift_first_clear: src/sim/rift/progression.ts addRiftProgressionLoot mints
 *   one class-matched Riftbound band per participant for the party that wins a
 *   ranked rift's first-clear race (src/sim/rift/runs.ts completeRiftClear
 *   gates the call on claim.won AND claim.event, so a dev portal never mints).
 *   The hint is rank-agnostic on purpose: every ranked tier, C included, mints
 *   the rings on its event's first clear.
 * - buried_hoard: src/sim/treasure_vault.ts payOne rolls one piece off the fallen
 *   keeper's table (content/hoard_loot.ts rollHoardBossDrop) when an entrant
 *   opens the hoard's reward chest. The piece is never on the keeper's own mob
 *   loot, so a boss hint would name a door that does not hold it. The same
 *   chest always pays a stack of one corpse-harvest specimen (VAULT_MATERIAL_POOL,
 *   content/treasure_maps.ts, rolled by src/sim/rift/hoard_reward_roll.ts).
 * - weekly_vault_pvp: src/sim/weekly_rewards.ts weeklyLootPool('pvp') rolls Warfare
 *   Season 2 (content/pvp_honor_season2.ts) and nothing else: a PvP-row choice in
 *   the Weekly Vault rolls one piece on open and claimWeeklyReward grants it. It
 *   is the second door to the Vanguard Gallery beside the honor quartermasters.
 */
export const RELIQUARY_ACTIVITY_SOURCE_IDS = [
  'corpse_harvest',
  'masterwork_craft',
  'rift_first_clear',
  'buried_hoard',
  // src/sim/referral_rewards.ts grants the completed-card and inviter reins.
  'referral_cards',
  // Lantern Hall's quartermaster (src/sim/guild_quartermaster.ts) sells the guild's horse and
  // sword for Lantern Seals: a seal counter, not a vendorItems shop, so not a vendor hint.
  'lantern_hall_quartermaster',
  'weekly_vault_pvp',
] as const;
export type ReliquaryActivitySourceId = (typeof RELIQUARY_ACTIVITY_SOURCE_IDS)[number];

/** Rift ranks that award mount reins (RIFT_GREEN / BLUE / EPIC_MOUNT_REINS,
 *  src/sim/rift/progression.ts). C is excluded because its clear rolls no
 *  mount at all: ranks do not inherit each other's tiers. */
export const RELIQUARY_RIFT_RANK_SOURCE_IDS = ['B', 'A', 'S'] as const;
export type ReliquaryRiftRank = (typeof RELIQUARY_RIFT_RANK_SOURCE_IDS)[number];

/** One unique slot on a page. Item relics own via itemsDiscovered; other kinds
 *  use authored marks or existing ownership tables (mounts, skins, titles). */
export type ReliquaryRelicDef =
  | { kind: 'item'; itemId: string; source?: ReliquarySourceHints }
  | { kind: 'mark'; markId: string; source?: ReliquarySourceHints }
  | { kind: 'mount'; mountId: string; source?: ReliquarySourceHints }
  | { kind: 'weapon_skin'; skinId: string; source?: ReliquarySourceHints }
  | { kind: 'title'; deedId: string; source?: ReliquarySourceHints };

export interface ReliquaryPageDef {
  id: string;
  shelf: ReliquaryShelfId;
  /** English content name (client re-localizes). */
  name: string;
  /** Optional English blurb. */
  desc?: string;
  /** Clear-count source; omit or `none` when the page has no clear meter. */
  clearSource?: ReliquaryClearSource;
  /** Display-only SECOND clear meter, rendered by the window after the primary
   *  when present. Never read by completion, rank, or deed math. Must name a
   *  DEED_STAT_KEYS member (the same stat space the deed_stat clearSource arm
   *  draws from); the window validates membership and floors finite positives
   *  before painting, so a drifted stat renders nothing rather than a lie. */
  secondaryClearSource?: { kind: 'deed_stat'; stat: string };
  /** Outside-completion flag, rule 7 (docs/design/reliquary.md), carrying its
   *  REASON so the chrome can name it:
   *  - 'retired': the retired shelf (Vault of Ages). The content stays a
   *    VISIBLE, labeled page rather than a silent delete, but its slots can no
   *    longer be won.
   *  - 'personal': per-character class-personal grants no one can complete.
   *    The Riftbound bands are minted one per character, bound and personal, so
   *    a single character can never hold more than one of the three.
   *  Either way completion math must not count the page: both sides of every
   *  completion pair skip it together (owned AND total, the account-skin
   *  precedent: weapon skins already sit outside the character pair the same
   *  way), and the page-local pair still renders the page's own owned/total.
   *  Absence is the live-content default; every runtime check is truthiness on
   *  the flag, so the reason narrows presentation only. */
  excludeFromCompletion?: 'retired' | 'personal';
  /** Source every un-hinted relic on this page inherits. Authored only where
   *  EVERY relic on the page really shares ONE source, which is why it stays a
   *  single hint rather than a list: a page whose relics need several routes
   *  needs them per relic, not page-wide. */
  sourceDefault?: ReliquarySourceHint;
  /** Ordered relic slots for the page grid. */
  relics: readonly ReliquaryRelicDef[];
}

// ---------------------------------------------------------------------------
// Item-relic helpers (keep page tables readable; no engine behavior)
// ---------------------------------------------------------------------------

/** A page-table entry: a bare id, or an id paired with its own source hint (or
 *  the list of hints, when content really awards it several ways). */
type RelicEntry = string | readonly [string, ReliquarySourceHints];

function entryId(entry: RelicEntry): string {
  return typeof entry === 'string' ? entry : entry[0];
}

/** Omits the key entirely when un-hinted, so an un-authored relic never
 *  carries a `source: undefined` the resolver would have to special-case.
 *
 *  Authored LISTS are frozen here, at the one construction chokepoint: the
 *  resolver answers a multi-door relic with that exact array by reference, so
 *  an unfrozen one would let a caller's in-place sort or push rewrite the
 *  module-level catalog for the whole process, server included. */
function withSource(def: ReliquaryRelicDef, entry: RelicEntry): ReliquaryRelicDef {
  if (typeof entry === 'string') return def;
  const source = entry[1];
  return { ...def, source: 'sourceKind' in source ? source : Object.freeze(source) };
}

/** Every authored hint is frozen at its constructor: the resolver hands
 *  catalog hint objects back by reference (inside frozen lists), so a mutable
 *  hint would let one caller's field write rename a door process-wide, server
 *  included. Freezing here covers every authoring channel at once (bare hints,
 *  list members, page defaults, and the titles() deed hints). */
const hint = (h: ReliquarySourceHint): ReliquarySourceHint => Object.freeze(h);
const fromBoss = (mobId: string): ReliquarySourceHint =>
  hint({ sourceKind: 'boss', sourceId: mobId });
const fromVendor = (npcId: string): ReliquarySourceHint =>
  hint({ sourceKind: 'vendor', sourceId: npcId });
const fromProfession = (professionId: string): ReliquarySourceHint =>
  hint({ sourceKind: 'profession', sourceId: professionId });
const fromDelve = (delveId: string): ReliquarySourceHint =>
  hint({ sourceKind: 'delve', sourceId: delveId });
/** Rank typed against the live ladder (see RELIQUARY_RIFT_RANK_SOURCE_IDS, which
 *  excludes C), so a rift hint cannot name C without failing tsc.
 *
 *  Three authoring uses today, which is why the rank vocabulary is shared
 *  rather than reins-specific: the Horizons mount reins (one rarity tier per
 *  rank), the Rift page's clear-time epics (B is the MINIMUM rank whose clear
 *  pays from the heroic pool), and its S-only legendaries. */
const fromRift = (rank: ReliquaryRiftRank): ReliquarySourceHint =>
  hint({ sourceKind: 'rift', sourceId: rank });
const fromQuest = (questId: string): ReliquarySourceHint =>
  hint({ sourceKind: 'quest', sourceId: questId });
const fromStore = (): ReliquarySourceHint =>
  hint({ sourceKind: 'store', sourceId: RELIQUARY_STORE_SOURCE_ID });
const fromActivity = (activityId: ReliquaryActivitySourceId): ReliquarySourceHint =>
  hint({ sourceKind: 'activity', sourceId: activityId });
const fromZone = (zoneId: string): ReliquarySourceHint =>
  hint({ sourceKind: 'zone', sourceId: zoneId });
const fromDeed = (deedId: string): ReliquarySourceHint =>
  hint({ sourceKind: 'deed', sourceId: deedId });

function items(...entries: readonly RelicEntry[]): ReliquaryRelicDef[] {
  return entries.map((e) => withSource({ kind: 'item', itemId: entryId(e) }, e));
}

function marks(...entries: readonly RelicEntry[]): ReliquaryRelicDef[] {
  return entries.map((e) => withSource({ kind: 'mark', markId: entryId(e) }, e));
}

function mounts(...entries: readonly RelicEntry[]): ReliquaryRelicDef[] {
  return entries.map((e) => withSource({ kind: 'mount', mountId: entryId(e) }, e));
}

function weaponSkins(...entries: readonly RelicEntry[]): ReliquaryRelicDef[] {
  return entries.map((e) => withSource({ kind: 'weapon_skin', skinId: entryId(e) }, e));
}

/** A title relic's deed IS its source: the deed that grants the title is the
 *  only way to earn it, so the hint is attached here rather than hand-repeated
 *  on all 33 rows, where it could only ever drift out of agreement. */
function titles(...ids: readonly string[]): ReliquaryRelicDef[] {
  return ids.map((deedId) => ({
    kind: 'title' as const,
    deedId,
    source: hint({ sourceKind: 'deed', sourceId: deedId }),
  }));
}

// Horizons curated lists (Phase 8). Pin tests lock these to live MOUNTS,
// WEAPON_SKINS, and deeds with title rewards. Ownership stays on existing
// seams (ownedMounts, accountCosmetics.weaponSkinIds, deedsEarned).
export const RELIQUARY_HORIZON_MOUNTS = [
  'valorsteed',
  'stormfeather_griffin',
  'shadowjump_toad',
  'grag_bear',
  'stalkglider_snail',
  'aether_hover_cycle',
  'thunderstrut_gobbler',
  'drakemaw_raptor',
  'avian_strider',
  'lantern_hall_destrier',
  'lanternback_troll',
  'wobbles_slime',
  'terrorspark_groundshaker',
  'nightwing_chimera',
  'referral_raptor',
  'referral_tank',
  // Gourdlight Eve's Emberbristle Broom: Hester's, for five of Old Thatchgrin's daily
  // Emberwoven Sheaves. Earned reins remain owned after the event closes.
  'emberbristle_broom',
  // The Smith's Heart raid's reward (content/mounts.ts SMITHS_HEART_META_MOUNT). Its one door is
  // the raid's meta deed (src/sim/smith_heart_feat_rewards.ts grants it), a hidden deed while the
  // raid is closed, so the hint naming it joins MOUNT_SOURCES with the flip and the slot stays on
  // the pending list (tests/reliquary_content.test.ts SOURCE_PENDING_RULING) until then.
  'quarryheart_charger',
] as const;

// Per-mount sources. A mount is owned through its reins ItemDef (kind 'mount',
// `mount` === the mount key), so every hint below is really a claim about where
// those reins drop: HEROIC_BOSS_LOOT rows (src/sim/content/heroic_loot.ts) for
// the boss arms, the rank's own reins table for the rift arms
// (RIFT_GREEN / BLUE / EPIC_MOUNT_REINS, src/sim/rift/progression.ts), and
// NPC vendorItems for Marla.
//
// valorsteed names ONLY the vendor, deliberately: q_riding_lessons awards no
// item at all (its itemRewards is empty; it gates the Riding skill and the
// reins are a separate 10 gold purchase from Marla afterwards, see the quest
// def in content/zone3.ts), so a quest hint there would name a door that hands
// out nothing.
//
// drakemaw_raptor is the Mirefen world boss's mount: the reins ride Balgath's
// table as an ungrouped 1% personal drop (content/zone2.ts), the "dedicated
// world boss" the 2026-08-04 owner call held them back for.
//
// Nightwing Chimaera is the annual membership bundle's paid mount reward.
//
// The Viridian Valestrider is the Rift Watch quartermaster's Champion row
// (content/faction_vendors.ts).
//
// The Lantern Hall Destrier is Garrick Holt's 40-seal row (content/guild_contracts.ts), an
// activity door because the guild's counter is not a vendorItems shop.
//
// The retired tank placeholders have no new acquisition path. Saved reins
// remain usable. Paid mount skins are deliberately absent here.
//
// Keys are typed against the live mount ladder so a misspelled or renamed key
// fails tsc at the authoring site instead of falling through to the pending
// pin one layer later.
const MOUNT_SOURCES: Readonly<
  Partial<Record<(typeof RELIQUARY_HORIZON_MOUNTS)[number], ReliquarySourceHints>>
> = {
  // One-door mounts are authored as bare hints per the ReliquarySourceHints
  // convention (a one-element list would mean the same thing; the catalog
  // never encodes meaning in the shape).
  valorsteed: fromVendor('stablemaster_marla'),
  avian_strider: fromVendor('npc_rift_watch_quartermaster'),
  lantern_hall_destrier: fromActivity('lantern_hall_quartermaster'),
  nightwing_chimera: fromStore(),
  referral_raptor: fromActivity('referral_cards'),
  wobbles_slime: fromActivity('referral_cards'),
  stormfeather_griffin: [
    fromBoss('morthen'),
    fromBoss('nythraxis_scourge_of_thornpeak'),
    fromRift('B'),
  ],
  shadowjump_toad: [
    fromBoss('vael_the_mistcaller'),
    fromBoss('nythraxis_scourge_of_thornpeak'),
    fromRift('B'),
  ],
  grag_bear: [
    fromBoss('ysolei'),
    fromBoss('wildheart_high_priest'),
    fromBoss('nythraxis_scourge_of_thornpeak'),
    fromRift('A'),
  ],
  stalkglider_snail: [
    fromBoss('korzul_the_gravewyrm'),
    fromBoss('wildheart_high_priest'),
    fromBoss('nythraxis_scourge_of_thornpeak'),
    fromRift('A'),
  ],
  aether_hover_cycle: fromRift('S'),
  thunderstrut_gobbler: fromRift('S'),
  drakemaw_raptor: fromBoss('balgath_cyclops'),
  // Hester sells it for five Emberwoven Sheaves (one per daily Old Thatchgrin kill), and
  // since round 10 Old Thatchgrin himself rarely drops it on a daily looted kill.
  emberbristle_broom: [fromVendor('gourdlight_keeper'), fromBoss('gourdlight_thatchgrin')],
  // The Smith's Heart meta deed's mount: its door is that deed, named only once the raid opens
  // (a hidden deed never surfaces in the Reliquary, not even as a source hint).
  ...(SMITH_HEART_PLAYABLE ? { quarryheart_charger: fromDeed(SMITH_HEART_META_DEED) } : {}),
};

/** Mount slots carrying their MOUNT_SOURCES hints, with RELIQUARY_HORIZON_MOUNTS
 *  left the single authority on membership and order. A mount with no row falls
 *  through bare rather than inventing a route. */
function mountEntries(ids: readonly (typeof RELIQUARY_HORIZON_MOUNTS)[number][]): RelicEntry[] {
  return ids.map((id) => {
    // Own-property read, same reasoning as setMembers below.
    const source = Object.hasOwn(MOUNT_SOURCES, id) ? MOUNT_SOURCES[id] : undefined;
    return source ? ([id, source] as const) : id;
  });
}

export const RELIQUARY_HORIZON_WEAPON_SKINS = [
  'guildmark_arming_sword',
  'brasscap_axe',
  'tempered_flanged_mace',
  'guildmark_dirk',
  'brasscrown_staff',
  'lacquered_wand',
  'fletcher_s_guild_bow',
  'cinderbrand_sword',
  'emberbite_axe',
  'smoulderfall_mace',
  'ashspark_dagger',
  'forgeheart_staff',
  'emberwrought_wand',
  'cinderlatch_crossbow',
  'ice_fang_sword',
  'glaciersplit_axe',
  'rimecrusher_mace',
  'frostbite_dagger',
  'hoarfrost_vigil_staff',
  'everwinter_wand',
  'winterbite',
  'solheim_sword',
  'skyrender_axe',
  'starfall_mace',
  'astravyr_dagger',
  'cosmarch_staff',
  'emberwish_wand',
  'encore_bow',
  'meteorlatch_crossbow',
  'lantern_hall_sword',
  // The Smith's Heart arms (content/weapon_skins.ts SMITHS_HEART_WEAPON_SKINS, in encounter
  // order), earned only through the raid's encounter feats. Listed only once
  // SMITH_HEART_PLAYABLE flips: until then the feats are hidden deeds, and a hidden deed's
  // reward never enters the Reliquary (tests/smith_heart_launch_guard.test.ts and
  // tests/smith_heart_launch_preview.test.ts pin both sides).
  ...(SMITH_HEART_PLAYABLE
    ? ([
        'seamcaller_maul',
        'squallcrest_sword',
        'rimelight_staff',
        'hearthbrand_sword',
        'duskwick_staff',
      ] as const)
    : []),
] as const;

// The skins NOT sold by the store (WeaponSkinDef.earnedFrom), each naming where it is earned.
// With them the page has two doors, so every row names its own (the store's rows the store),
// never leaning on the page default for a door it does not have.
const WEAPON_SKIN_SOURCES: Readonly<
  Partial<Record<(typeof RELIQUARY_HORIZON_WEAPON_SKINS)[number], ReliquarySourceHints>>
> = {
  lantern_hall_sword: fromActivity('lantern_hall_quartermaster'),
  // Each Smith's Heart arm's one door is its encounter's feat deed.
  seamcaller_maul: fromDeed(SMITH_HEART_FEAT_DEEDS.hammer_council),
  squallcrest_sword: fromDeed(SMITH_HEART_FEAT_DEEDS.breath),
  rimelight_staff: fromDeed(SMITH_HEART_FEAT_DEEDS.quench),
  hearthbrand_sword: fromDeed(SMITH_HEART_FEAT_DEEDS.heat),
  duskwick_staff: fromDeed(SMITH_HEART_FEAT_DEEDS.masterless),
};

function weaponSkinEntries(
  ids: readonly (typeof RELIQUARY_HORIZON_WEAPON_SKINS)[number][],
): RelicEntry[] {
  return ids.map((id) => {
    const earned = Object.hasOwn(WEAPON_SKIN_SOURCES, id) ? WEAPON_SKIN_SOURCES[id] : undefined;
    return [id, earned ?? fromStore()] as const;
  });
}

// Hidden deeds NEVER enter the Reliquary, not even as a masked or locked slot:
// a hidden deed's existence is itself the secret, so a placeholder row would
// spoil it just as loudly as the name. The Book of Deeds is their only home,
// where they stay invisible until earned. Keep this list to non-hidden title
// rewards; tests/reliquary_content.test.ts pins both directions.
/** Deeds that grant a title reward (real DEEDS ids only; no invented titles). */
export const RELIQUARY_HORIZON_TITLES = [
  'prog_veteran',
  'prog_champion',
  'prog_paragon',
  'prog_mythic',
  'prog_eternal',
  'dgn_korzul_flawless',
  'dgn_nythraxis_deathless',
  'cmb_thunzharr_unbroken',
  'dlv_nhalia_bells',
  'chr_vale_chapter_iii',
  'chr_marsh_chapter_iii',
  'chr_peaks_chapter_iii',
  'col_discovery_150',
  'col_seven_regalia',
  'pvp_arena_1v1_1900',
  'pvp_vcup_wins_25',
  'soc_market_magnate',
  'exp_world_traveler',
  'prog_guildsworn',
  'prog_masterwright',
  'prog_master_angler',
  'prog_grandmaster_engineering',
  'prog_grandmaster_alchemy',
  'prog_grandmaster_cooking',
  'prog_grandmaster_leatherworking',
  'prog_grandmaster_tailoring',
  'prog_grandmaster_enchanting',
  'prog_grandmaster_weaponcrafting',
  'prog_grandmaster_armorcrafting',
  'pvp_bg_wins_25',
  'col_reliquary_rank_2',
  'col_reliquary_rank_3',
  'col_reliquary_rank_4',
  // WARFARE lifetime-honor ladder (release v0.35.0 sync): every non-hidden
  // title deed pages here per the locked titles-page rule.
  'pvp_honor_sergeant',
  'pvp_honor_knight_lieutenant',
  'pvp_honor_field_marshal',
  // The Reliquary completion ladder (Phase 18). col_reliquary_complete is
  // DELIBERATELY absent, the one exception to the locked titles-page rule:
  // its trigger is owned === total over the character catalog, so putting its
  // own title on this page grows total by one the player cannot own before
  // the grant, making completion unreachable (the non-terminating
  // self-reference). Contrast the rank bridges, which are self-terminating
  // because maybeSyncCuratorRankDeeds early-outs once every due bridge is
  // earned. tests/reliquary_content.test.ts pins the exclusion.
  'col_reliquary_conquerors',
  'col_reliquary_illum_nythraxis_heroic',
  'col_reliquary_illum_thunzharr',
  'col_reliquary_illum_gravewyrm_heroic',
  // Grandmaster Jewelcrafting (Masterwrought phase 05 QA ruling): the ninth
  // per-craft grandmaster title pages here per the locked titles-page rule.
  'prog_grandmaster_jewelcrafting',
  // Grandmaster Inscription (Masterwrought phase 06): the tenth per-craft
  // grandmaster title pages here per the same locked titles-page rule.
  'prog_grandmaster_inscription',
  // The farming capstone (the celebrations phase): Harvestmaster pages here
  // per the locked titles-page rule like every non-hidden title deed.
  'prog_farming_100',
  // The Arcane Calligraphy gold rating (world quests): its Runecaller title
  // pages here per the locked titles-page rule.
  'exp_arcane_calligraphy_gold',
  // The Crucible raid's flawless title (the obligations closeout,
  // docs/prd/ignivar-raid-loot.md): every non-hidden title deed pages here
  // per the locked titles-page rule.
  'dgn_varkhul_flawless',
  // The faction standing Champion titles (world quests): the three vanguard
  // flavor titles page here per the locked titles-page rule.
  'prog_rift_watch_champion',
  'prog_church_order_champion',
  'prog_automatons_champion',
  // The Clue Scroll tenth-casket title (world quests, Stage 3): Treasure
  // Hunter pages here per the locked titles-page rule.
  'exp_clue_ten_caskets',
  // The Drowned Temple lore guide's The Last Verse: Witness of the Choir.
  'dgn_drowned_temple_cantor',
  // Lantern Hall's quartermaster (guild_contracts.ts): the three titles bought with
  // Lantern Seals from the guild's weekly dungeon contracts.
  'feat_guild_writ_runner',
  'feat_guild_hallsworn',
  'feat_guild_of_lantern_hall',
  // The sixth lifetime-XP rung (10,000,000 lifetime experience): Titan
  // pages here per the locked titles-page rule.
  'prog_titan',
  // World PvP streak titles page here per the locked titles-page rule.
  'pvp_flag_1h',
  'pvp_flag_3h',
  'pvp_flag_6h',
  'pvp_flag_24h',
  'pvp_flag_168h',
  // Gourdlight Eve's three title writs (Hester Gourdwick's stall): every non-hidden
  // title deed pages here per the locked titles-page rule.
  'feat_title_gourdlit',
  'feat_title_trickster',
  'feat_title_hollow_grinned',
  // The Haunted Pumpkin hunt's completion title (the Hollow) pages here too, per the
  // same locked titles-page rule (docs/design/reliquary.md, Locked decisions).
  'feat_pumpkin_hunter',
  // Gourdlight Eve's whole-event meta (round 12): the Gourdsworn, same locked rule.
  'feat_gourdlight_eve_complete',
  // The Smith's Heart's flawless Heroic title (the Unshattered): a hidden deed until the raid
  // ships, and a hidden deed never pages here, so it joins the page with the flip.
  ...(SMITH_HEART_PLAYABLE ? (['dgn_smith_heart_flawless'] as const) : []),
] as const;

// Profession lifetime mark ids (Phase 7). Prefer existing visited namespaces
// for rare field notes (`gather_event:*`). Masterwork marks pair with
// `masterwork:*` visited entries written at proc time. The visit is NOT crash
// insurance (both ledgers persist in one character blob on one save cadence,
// so a crash before autosave loses both together): it is the durable copy for
// a blob whose reliquary marks were filtered away, because the restore paths
// differ (restoreDeedStats keeps any registered namespace while
// restoreReliquaryState keeps only currently catalogued ids), so a mark
// dropped from the catalog and later re-added refills from the surviving
// visit at join. A pre-Reliquary binary is NOT covered: it predates the
// namespace registration and drops the visits too.
// History is never invented (the visit exists only if the proc really
// happened).
export const RELIQUARY_PROFESSION_MARKS = {
  /** First lifetime masterwork proc (any craft). */
  masterworkFirst: 'masterwork:first',
  /** First masterwork per craft on the ring that the gallery catalogs. All
   *  seven entries are gear-capable since masterwrought Phase 11o
   *  (2026-08-25): engineering was the exception while its every recipe
   *  produced a slotless, statless tool or an R1-suppressed apex, so
   *  masterworkBonusStats returned null and its mark could never be written
   *  (QA ruling 2026-08-07: the slot stayed catalogued but un-hinted in
   *  SOURCE_PENDING_RULING, an owner call, until "a stats-bearing
   *  engineering craftable would un-pend it"; the 11o copperlens_ocular is
   *  that craftable, so the slot is hinted and off the pending list).
   *  Jewelcrafting
   *  joined the gear-capable side when its trainer ladder landed: its outputs
   *  are stats-bearing rings and necks, so the proc path writes
   *  masterwork:jewelcrafting and the gallery owes it a slot. Inscription
   *  followed with the phase 06 catalog: its tomes are stats-bearing held
   *  offhands, so masterwork:inscription pages here the same way (the
   *  scrolls, slotless consumables, cannot masterwork by design). The
   *  gear-capable set is DERIVED from the live recipes in
   *  tests/reliquary_content.test.ts (both directions), so neither a craft
   *  gaining gear nor a craft losing it can drift from this list. */
  masterworkByCraft: [
    'masterwork:weaponcrafting',
    'masterwork:armorcrafting',
    'masterwork:tailoring',
    'masterwork:leatherworking',
    'masterwork:jewelcrafting',
    // Deliberately INSERTED before engineering rather than appended: the
    // earnable marks group ahead of what was then the pended engineering
    // slot (un-pended 2026-08-25, masterwrought Phase 11o: copperlens_ocular
    // made the craft gear-capable, so every slot here is earnable now).
    // Safe for a shipped page because marks are id-keyed in the sparse blob
    // (no persisted state is index-dependent); the page-table append-only
    // doctrine governs PAGES, and the order pin in
    // tests/reliquary_content.test.ts moved with this row.
    'masterwork:inscription',
    'masterwork:engineering',
  ],
  /** Rare gather / corpse specimen visit marks already written by professions.
   *  golden_harvest joined at masterwrought Phase 18, closing the farm bed's
   *  missing rare-event mapping: the farm bed's rare
   *  event is the fourth flavor the shared gather_event announce writes, and
   *  it sat outside this allowlist (so noteReliquaryMark no-opped for it)
   *  while its three node siblings each had a cell. Inserted BEFORE
   *  perfect_specimen so the three-plus-one shape holds: the gathering
   *  flavors first, then the corpse-harvest one that belongs to no gathering
   *  profession. Safe on a shipped page for the same reason the inscription
   *  masterwork row was: marks are id-keyed in the sparse blob, so no
   *  persisted state is index-dependent, and the order pin in
   *  tests/reliquary_content.test.ts moves with this row. */
  fieldNotes: [
    'gather_event:pristine_vein',
    'gather_event:ancient_heartwood',
    'gather_event:moonlit_bloom',
    'gather_event:golden_harvest',
    'gather_event:perfect_specimen',
  ],
} as const;

/**
 * Apex fine-grade materials (key signed-field trophies via itemsDiscovered).
 * The corpse block mirrors HARVEST_COMPONENT_SPECIMENS values (pinned
 * bidirectionally in tests/reliquary_content.test.ts so a new harvest family
 * cannot land without its Reliquary slot); the fine_* trio are the gathering
 * jackpots, and glimmerfin_koi is fishing's (FISHING_RARE_ID, the one rare
 * catch every band table pays; fishing has no world nodes, so no fine_* grade
 * exists for it and the koi is the ladder's jackpot instead).
 */
export const RELIQUARY_PROFESSION_SPECIMEN_ITEMS = [
  'pristine_hide',
  'pristine_silk',
  'pristine_venom_gland',
  'prime_cut',
  'pristine_claw',
  'fine_thorium_ore',
  'fine_elderwood_log',
  'fine_sunpetal_herb',
  'glimmerfin_koi',
] as const;

/** Field-note flavor to the gathering profession that works its source
 *  (gatherRareEventFlavor plus NODE_HARVEST_TABLE, src/sim/professions/).
 *  The first three are node types (ore to mining, wood to logging, herb to
 *  herbalism); golden_harvest has no node at all, since a farm bed is worked
 *  rather than found, so it names farming as the profession whose harvest
 *  rolls it (professions/farming.ts harvestCrop).
 *  gather_event:perfect_specimen is absent on purpose: it fires on corpse
 *  harvest, which belongs to no gathering profession and takes the
 *  corpse_harvest ACTIVITY hint instead.
 *
 *  Exported because the client's cell-art resolver paints each field note
 *  with its gathering profession's art and must read that pairing from here
 *  rather than re-listing it. Farming is the one member with no committed
 *  gather_* sheet art, so the resolver gives its note an authored glyph and
 *  reads this map for the SOURCE HINT only. */
export const FIELD_NOTE_PROFESSIONS: Readonly<Record<string, string>> = Object.freeze({
  'gather_event:pristine_vein': 'mining',
  'gather_event:ancient_heartwood': 'logging',
  'gather_event:moonlit_bloom': 'herbalism',
  'gather_event:golden_harvest': 'farming',
});

/** Specimen jackpot to its gathering profession. The five corpse-harvest
 *  pristine specimens are absent for the same reason as perfect_specimen, and
 *  take the same corpse_harvest activity hint. Stays private, unlike its
 *  exported sibling above: specimen relics are `kind: 'item'` and resolve
 *  their art through ITEMS, so the cell-art resolver never reads this map. */
const SPECIMEN_PROFESSIONS: Readonly<Record<string, string>> = Object.freeze({
  fine_thorium_ore: 'mining',
  fine_elderwood_log: 'logging',
  fine_sunpetal_herb: 'herbalism',
  // The rare catch (FISHING_RARE_ID): every FISHING_TABLES_BY_BAND cell pays
  // it, and only the fishing profession can reel it in, so it takes the
  // profession hint like the fine_* trio rather than the corpse fallback.
  glimmerfin_koi: 'fishing',
});

/** Ids carrying a profession hint where the map has one, and the `fallback`
 *  hint (the activity that really awards them) everywhere it deliberately does
 *  not. Keeps the curated id lists above the single authority on membership
 *  and order. The fallback is required: both live pages have one, and a page
 *  that wants un-hinted fall-through authors bare entries directly. */
function withProfessions(
  ids: readonly string[],
  professionById: Readonly<Record<string, string>>,
  fallback: ReliquarySourceHint,
): (readonly [string, ReliquarySourceHint])[] {
  return ids.map((id) => {
    // Own-property read, same reasoning as setMembers below.
    const professionId = Object.hasOwn(professionById, id) ? professionById[id] : undefined;
    if (professionId) return [id, fromProfession(professionId)] as const;
    return [id, fallback] as const;
  });
}

/** Adds the Buried Hoard door to a specimen the hoard chest also pays. */
function withHoardMaterialHint(
  entry: readonly [string, ReliquarySourceHint],
): readonly [string, ReliquarySourceHints] {
  const [id, hint] = entry;
  if (!VAULT_MATERIAL_POOL.includes(id)) return entry;
  return [id, [hint, fromActivity('buried_hoard')]] as const;
}

// Epic set members, pinned to the same id lists as col_set_* deeds in
// content/deeds.ts so collection pages and Reliquary set pages stay aligned.
// Leveling haste kits (vale / boundstone / greyjaw) stay out of Conquerors;
// they are world-drop kits, not instance spoils.
export const RELIQUARY_SET_MEMBERS = {
  deathlord: [
    'deathlord_warplate',
    'deathlord_legguards',
    'deathlord_sabatons',
    'deathlords_dread_visage',
  ],
  wyrmshadow: [
    'wyrmshadow_harness',
    'wyrmshadow_treads',
    'wyrmshadow_legguards',
    'wyrmshadow_talongrips',
  ],
  necromancers: [
    'necromancers_starshroud',
    'necromancers_soulsteps',
    'necromancers_legwraps',
    'necromancers_soulspire_mantle',
  ],
  crownforged: [
    'crownforged_gauntlets',
    'crownforged_girdle',
    'crownforged_dreadhelm',
    'crownforged_warspaulders',
  ],
  nighttalon: [
    'nighttalon_grips',
    'nighttalon_waistband',
    'nighttalon_crown',
    'nighttalon_shoulderguards',
  ],
  soulflame: ['soulflame_gloves', 'soulflame_cord', 'soulflame_cowl', 'soulflame_mantle'],
  stormcallers: [
    'stormcallers_handguards',
    'stormcallers_waistguard',
    'stormcallers_crown',
    'stormcallers_spaulders',
  ],
  bramblehide: [
    'bramblehide_crown',
    'bramblehide_mantle',
    'bramblehide_harness',
    'bramblehide_cinch',
    'bramblehide_legguards',
    'bramblehide_grips',
    'bramblehide_treads',
  ],
} as const;

// Per-member source for the set pages. A set page cannot take a page default:
// its members are gathered from across the world (raid, world boss, Sanctum
// mid-bosses, open-world rares), which is the point of the page.
//
// 26 of the 28 members below ALSO appear on their own dungeon or world-boss
// page, authored there independently, and the cross-page agreement pin in
// tests/reliquary_content.test.ts holds those two authorings equal so this
// table cannot drift away from the source page.
//
// deathlord_sabatons and necromancers_legwraps are the exceptions in one
// sense left: since Phase 21 both ALSO sit on conquerors_spoils_of_the_realm
// with byte-identical hints, so the cross-page agreement pin now constrains
// them like every shared member; keep this table and the Spoils rows moving
// together. They are also no longer the only relics credited to a rare rather
// than a boss (the whole Spoils page is), but they remain the pattern's
// origin: each drops from its named
// rare's dedicated chase roll group at 0.25, versus a 0.001 trickle off common
// zone trash, so the rare is the source a player actually farms, not a coin
// flip between two routes. Each pairs its rare with the ZONE that rare camps
// in, because "which rare" is only half the answer for an open-world drop: the
// other half is where to go looking for it.
//
// Keys typed against the live set-member ladder, same rationale as
// MOUNT_SOURCES above.
const SET_MEMBER_SOURCES: Readonly<
  Partial<
    Record<
      (typeof RELIQUARY_SET_MEMBERS)[keyof typeof RELIQUARY_SET_MEMBERS][number],
      ReliquarySourceHints
    >
  >
> = {
  deathlord_warplate: fromBoss('korzul_the_gravewyrm'),
  deathlord_legguards: fromBoss('grand_necromancer_velkhar'),
  deathlord_sabatons: [fromBoss('ironvein_foreman'), fromZone('thornpeak_heights')],
  deathlords_dread_visage: fromBoss('korzul_the_gravewyrm'),
  wyrmshadow_harness: fromBoss('korzul_the_gravewyrm'),
  wyrmshadow_treads: fromBoss('korgath_the_bound'),
  wyrmshadow_legguards: fromBoss('grand_necromancer_velkhar'),
  wyrmshadow_talongrips: fromBoss('korzul_the_gravewyrm'),
  necromancers_starshroud: fromBoss('korzul_the_gravewyrm'),
  necromancers_soulsteps: fromBoss('grand_necromancer_velkhar'),
  necromancers_legwraps: [fromBoss('marrowlord_varkas'), fromZone('thornpeak_heights')],
  necromancers_soulspire_mantle: fromBoss('korzul_the_gravewyrm'),
  crownforged_gauntlets: fromBoss('thunzharr_waking_peak'),
  crownforged_girdle: fromBoss('thunzharr_waking_peak'),
  crownforged_dreadhelm: fromBoss('nythraxis_scourge_of_thornpeak'),
  crownforged_warspaulders: fromBoss('nythraxis_scourge_of_thornpeak'),
  nighttalon_grips: fromBoss('thunzharr_waking_peak'),
  nighttalon_waistband: fromBoss('thunzharr_waking_peak'),
  nighttalon_crown: fromBoss('nythraxis_scourge_of_thornpeak'),
  nighttalon_shoulderguards: fromBoss('nythraxis_scourge_of_thornpeak'),
  soulflame_gloves: fromBoss('thunzharr_waking_peak'),
  soulflame_cord: fromBoss('thunzharr_waking_peak'),
  soulflame_cowl: fromBoss('nythraxis_scourge_of_thornpeak'),
  soulflame_mantle: fromBoss('nythraxis_scourge_of_thornpeak'),
  stormcallers_handguards: fromBoss('thunzharr_waking_peak'),
  stormcallers_waistguard: fromBoss('thunzharr_waking_peak'),
  stormcallers_crown: fromBoss('nythraxis_scourge_of_thornpeak'),
  stormcallers_spaulders: fromBoss('nythraxis_scourge_of_thornpeak'),
  bramblehide_crown: fromBoss('the_gorgebloom'),
  bramblehide_mantle: fromBoss('the_gorgebloom'),
  bramblehide_harness: fromBoss('wildheart_high_priest'),
  bramblehide_cinch: fromBoss('the_gorgebloom'),
  bramblehide_legguards: fromBoss('wildheart_high_priest'),
  bramblehide_grips: fromBoss('wildheart_beastmaster'),
  bramblehide_treads: fromBoss('wildheart_beastmaster'),
};

/** Set-page members carrying their SET_MEMBER_SOURCES hint. A member with no
 *  row falls through un-hinted rather than inventing one; the coverage test
 *  reds on it. */
function setMembers(
  ids: readonly (typeof RELIQUARY_SET_MEMBERS)[keyof typeof RELIQUARY_SET_MEMBERS][number][],
): RelicEntry[] {
  return ids.map((id) => {
    // Own-property read: an id like 'constructor' or 'toString' would otherwise
    // walk the prototype and hand back a function as if it were a hint.
    const source = Object.hasOwn(SET_MEMBER_SOURCES, id) ? SET_MEMBER_SOURCES[id] : undefined;
    return source ? ([id, source] as const) : id;
  });
}

// HEROIC_BOSS_LOOT gear only (mount reins excluded; Horizons owns mounts).
// Tests pin these lists against the live table so a new heroic gear row fails
// until it is deliberately added here.
/** New heroic epics whose Reliquary slot waits for their painted icon art
 *  (a relic cell needs committed dark-card art; weapons cannot park on the
 *  art-pending list). Each joins its heroic page in the art pass. */
export const RELIQUARY_ART_PENDING_HEROIC: readonly string[] = [
  'sextons_burial_spade',
  'rimesilk_hood',
];

export const RELIQUARY_HEROIC_GEAR = {
  // The Hollow Crypt rework spread Morthen's heroic epics over the four bosses
  // (hollow_crypt.md 8.2); they share the one shipped heroic page.
  sexton_marrow: ['cryptplate_helm'],
  rimeweb: ['bonechill_striders', 'bonechill_cord'],
  // The Slippers moved here off Morthen to join their Handwraps (2026-10-08).
  cantor_ilvane: ['shadowpulse_handwraps', 'shadowpulse_slippers'],
  morthen: ['morthens_cryptforged_hauberk', 'lunarward_cinch', 'bastion_sigil'],
  // The Sunken Bastion rework moved three of Vael's heroic epics onto Olen and
  // the new Gaoler Ossick (sunken_bastion.md 8.2); they share the one heroic page.
  knight_commander_olen: [
    'drowned_commanders_breastplate',
    'mistforged_pauldrons',
    'tideguard_faceguard',
  ],
  // The Mooring Stone came off the heroic Nythraxis raid (2026-10-08).
  gaoler_ossick: [
    'gaolyard_striders',
    'sash_of_the_sunken_court',
    'gaolers_iron_key',
    'mooring_stone',
  ],
  // The Gaol Turnkey takes two of Vael's heroic epics (2026-10-08).
  gaol_turnkey: ['sunken_court_mantle', 'dreamroot_boots'],
  vael_the_mistcaller: ['mistcallers_fang', 'tidebound_spaulders', 'stormjar'],
  // The Drowned Temple rework moved four of Ysolei's heroic pieces onto
  // Choirmother Selthe and the new Tideglass Colossus (drowned_temple.md 8.2)
  // and gave each a new heroic epic; they share the one heroic page.
  choirmother_selthe: ['choirmothers_casque', 'pale_chorus_vestment'],
  tideglass_colossus: [
    'tidewoven_trousers',
    'lunar_choir_leggings',
    'tideworn_warboots',
    'tideglass_warmaul',
    // The Echoing Lens came off the heroic Nythraxis raid (2026-10-08).
    'echoing_lens',
  ],
  // The Mere Hydra takes two of Ysolei's heroic epics (2026-10-08).
  mere_hydra_head_center: ['stormbark_mantle', 'choir_blessed_spaulders'],
  ysolei: ['lunar_tide_greatstaff', 'menders_hourglass'],
  korzul_the_gravewyrm: [
    'gravewyrm_cleaver',
    'shroud_of_the_gravewyrm',
    'wildsoul_maul',
    // The Gravewyrm Sanctum rework's Quenchwater Flask (gravewyrm_sanctum.md 9.2).
    'quenchwater_flask',
  ],
  // The Gravewyrm Sanctum rework (gravewyrm_sanctum.md 9.2): Korgath and
  // Velkhar each pay a new epic and a trinket, Korzul a trinket; all three
  // share the one heroic page.
  // Korzul's heroic epics spread over the Sanctum (2026-10-08): two each to
  // Korgath and Velkhar.
  korgath_the_bound: [
    'foremans_last_link',
    'hammer_of_the_open_lock',
    'gravewyrm_claws',
    'gravescale_girdle',
  ],
  grand_necromancer_velkhar: [
    'phial_of_the_tithe',
    'vestments_of_the_waking_rite',
    'sanctum_prowlers_grips',
    'wyrmchoir_handwraps',
  ],
  // The Wildheart Basin rework moved two of Zulgar's heroic epics onto the
  // promoted Fanglord Beastmaster and the Gorgebloom (wildheart_basin.md 8.2)
  // and gave each a new epic and a trinket; they share the one heroic page.
  // The Hunter's Tally and the Wellspring Seed came off the heroic Nythraxis
  // raid (2026-10-08).
  wildheart_beastmaster: [
    'bloodmane_war_legguards',
    'fanglords_whistle',
    'fanglords_hide_mantle',
    'hunters_tally',
  ],
  the_gorgebloom: [
    'sunbone_oracles_crown',
    'gorgebloom_seedpod',
    'thornroot_greathelm',
    'wellspring_seed',
  ],
  wildheart_high_priest: [
    'basin_stalkers_tunic',
    'verdant_heart_vestment',
    'sunbone_ritual_hauberk',
    'greatfang_of_the_basin',
    'paired_talons',
  ],
  // The four raid trinkets moved to heroic five-man bosses (2026-10-08).
  nythraxis_scourge_of_thornpeak: [
    'deathless_greatblade',
    'scepter_of_the_deathless_court',
    'stormcallers_focus',
  ],
  // Crucible of the Last Spring: the heroic-only weapon, shield, offhand,
  // quiver and trinket appends.
  // The sigil redemption tokens that share both bosses' heroic tables are
  // NOT catalogued (kind 'tool'): they are per-slot redemption currency the
  // Crucible Quartermaster consumes, not unique spoils, the same carve-out
  // the delve pages apply to Marks-counter tools and heroic_mark itself.
  ignivar_herald_of_the_last_flame: [
    'forgefathers_warhammer',
    'anvilguard_blade',
    'springtouched_crozier',
    'wand_of_quenched_sparks',
    // The raid trinkets (content/trinkets.ts), heroic exclusives here and
    // Normal off-set drops too, so also on the Normal page.
    'kindling_orb',
    'molten_fletching',
    'last_flame_lantern',
  ],
  varkhul_forgefather_of_the_last_flame: [
    'bulwark_of_the_inner_crucible',
    'ember_wardens_barrier',
    'varkhul_emberward',
    'heart_of_the_end_greatblade',
    'forgefire_spire',
    'staff_of_the_last_spring',
    'orb_of_the_last_spring',
    'cinder_of_the_first_design',
    'infernal_quiver',
    // The raid trinkets (content/trinkets.ts), heroic exclusives here and
    // Normal off-set drops too, so also on the Normal page.
    'forgefathers_temper',
    'heart_of_the_crucible',
  ],
} as const;

// ---------------------------------------------------------------------------
// Conquerors shelf (Phase 2)
// ---------------------------------------------------------------------------
// Order: append-only. Phase 1 stub id `conquerors_hollow_crypt` is kept and
// expanded with real Hollow Crypt uniques (boundstone_helm moved to Sanctum).

// ---------------------------------------------------------------------------
// The Rift page (Phase 21)
// ---------------------------------------------------------------------------
// Per-rare hint table keyed by the LIVE RIFT_RARE_ITEM_IDS array (`satisfies`
// asserts exhaustiveness both ways), so a new themed rare fails tsc here until
// its doors are authored. Each row follows the 13a every-door standard: it
// names EVERY mob whose static loot really carries the item (theme wiring
// src/sim/content/rift/themes.ts, loot rows src/sim/content/rift/mobs.ts):
// the theme boss's fat roll first, then its trash's slim ones in mobs.ts
// table order. graskbreaker_girdle has one trash carrier (the Warcamp theme
// keeps rift_marrow_troll, whose loot still carries bonelord_mantle beside the
// Boneyard's own rift_marrow_golem),
// pactbound_vestments spans both citadel bosses plus both citadel trash, and
// pitlords_cleaver is the pit lord's alone.
const RIFT_RARE_SOURCES = {
  hoarfrost_edge: [
    fromBoss('rift_boss_frost'),
    fromBoss('rift_frost_revenant'),
    fromBoss('rift_rime_elemental'),
  ],
  emberforge_gauntlets: [
    fromBoss('rift_boss_ember'),
    fromBoss('rift_ember_fiend'),
    fromBoss('rift_magma_brute'),
  ],
  broodmother_carapace: [
    fromBoss('rift_boss_venom'),
    fromBoss('rift_venom_weaver'),
    fromBoss('rift_thornback'),
  ],
  bonelord_mantle: [
    fromBoss('rift_boss_necro'),
    fromBoss('rift_boneclad'),
    fromBoss('rift_marrow_golem'),
    fromBoss('rift_marrow_troll'),
  ],
  graskbreaker_girdle: [fromBoss('rift_boss_brute'), fromBoss('rift_stone_ogre')],
  voidscar_handwraps: [
    fromBoss('rift_boss_arcane'),
    fromBoss('rift_void_acolyte'),
    fromBoss('rift_dread_stalker'),
  ],
  stormscale_treads: [
    fromBoss('rift_boss_storm'),
    fromBoss('rift_storm_caller'),
    fromBoss('rift_stormscale'),
  ],
  abyssal_loop: [
    fromBoss('rift_boss_tide'),
    fromBoss('rift_tide_thrall'),
    fromBoss('rift_deep_lurker'),
  ],
  pactbound_vestments: [
    fromBoss('rift_boss_ritualist'),
    fromBoss('rift_boss_pitlord'),
    fromBoss('rift_hellguard'),
    fromBoss('rift_pact_acolyte'),
  ],
  pitlords_cleaver: fromBoss('rift_boss_pitlord'),
} as const satisfies Record<(typeof RIFT_RARE_ITEM_IDS)[number], ReliquarySourceHints>;

// ---------------------------------------------------------------------------
// Rares of the Realm + Spoils of the Realm (Phase 21)
// ---------------------------------------------------------------------------
// The 19 named overworld rares whose kill credit writes a `slain:<templateId>`
// visited mark (RARE_SLAIN_TEMPLATES in src/sim/deeds.ts; hand-listed here
// rather than imported because content stays engine-free and deeds.ts sits
// above this module in the import graph), paired with the zone each one camps
// in. Order is the RARE_SLAIN_TEMPLATES order, zone1 to drakelands, and the
// derivation pins in tests/reliquary_content.test.ts hold both the pairing and
// the order equal to the live set, so a new rare or a moved camp reds there.
const REALM_RARE_ZONES = [
  ['old_greyjaw', 'eastbrook_vale'],
  ['mogger', 'eastbrook_vale'],
  ['grix_the_tunnelking', 'eastbrook_vale'],
  ['captain_verlan', 'eastbrook_vale'],
  ['wraithbinder_maldrec', 'eastbrook_vale'],
  ['mirejaw_the_ravenous', 'mirefen_marsh'],
  ['sloomtooth_the_drowned', 'mirefen_marsh'],
  ['sister_nhalia', 'mirefen_marsh'],
  ['grubjaw', 'mirefen_marsh'],
  ['ironvein_foreman', 'thornpeak_heights'],
  ['brutok_skullsmasher', 'thornpeak_heights'],
  ['voskar_emberwing', 'thornpeak_heights'],
  ['marrowlord_varkas', 'thornpeak_heights'],
  ['old_cragmaw', 'thornpeak_heights'],
  ['shardlord_kazzix', 'thornpeak_heights'],
  ['gleamstag', 'veiled_hollow'],
  ['old_marrowshell', 'veiled_hollow'],
  ['aurelhorn', 'veiled_hollow'],
  ['drakemaw_broodlord', 'drakelands'],
] as const;

// ---------------------------------------------------------------------------
// Warfare pages (Phase 21)
// ---------------------------------------------------------------------------
// Both quartermasters front the SAME canonical honor stock: FURY at the
// Eastbrook arena (FURY_NPC in content/pvp_honor.ts) and Warmarshal Draven
// Kole at the Highwatch hub (content/zone3.ts, spawned under a reserved id by
// src/sim/pvp/warfare_quartermaster.ts), each with vendorItems = HONOR_VENDOR_STOCK (the
// HONOR_QUARTERMASTER_STOCK gear plus one cosmetic companion whistle no page counts).
// Every slot therefore names both counters through one shared tuple. Honor
// purchases flow through the ordinary buyItem discovery path
// (markItemDiscovered + noteRelicObtain), so ownership needs no new state.
const WARFARE_VENDOR_HINTS = [fromVendor('fury'), fromVendor('warmarshal_draven_kole')] as const;
// The two pages PARTITION the live stock by the defs' own set field: the five
// battle kits (set-tagged armor, seven pieces each) fill the gallery in
// FURY_STOCK order (the authored-defs kit order: furyforged, stormbound,
// ashstalker, cinderweave, thornhide, each helmet to feet; the shop window's
// WARFARE_SHOP_SET_ORDER re-sorts by armor class instead and stays a display
// concern), and the set-less jewelry and weapons fill the armory. Deriving
// from FURY_STOCK keeps membership and order from ever trailing the content;
// the partition and both floors are pinned in tests/reliquary_content.test.ts.
// The two honor trinkets (WARFARE_TRINKET_STOCK) are set-less honor purchases
// from the same two counters, so they close the armory after the kit's
// jewelry and weapons, followed by the World PvP goods (the Skull Bag).
const WARFARE_GALLERY_ITEM_IDS = FURY_STOCK.filter((id) => WARFARE_ITEMS[id].set !== undefined);
const WARFARE_ARMORY_ITEM_IDS = [
  ...FURY_STOCK.filter((id) => WARFARE_ITEMS[id].set === undefined),
  ...WARFARE_TRINKET_STOCK,
  ...WORLD_PVP_GOODS_STOCK,
];
// Warfare Season 2 ("Vanguard", content/pvp_honor_season2.ts) is sold by the same
// two quartermasters: its 27 spec sets and four weapons fill one page, in stock
// order (class, then spec, each helmet to gloves, then the weapons). The PvP
// row of the Weekly Vault rolls the same stock, so every slot names both
// counters and that activity.
const VANGUARD_GALLERY_ITEM_IDS = [...SEASON2_STOCK];
const VANGUARD_SOURCE_HINTS = [...WARFARE_VENDOR_HINTS, fromActivity('weekly_vault_pvp')] as const;

/**
 * Freeze the whole page table at its one construction site: the top-level
 * array, every page object, and every page's relics list. `readonly` is a
 * compile-time claim only, and this table is handed out by reference to every
 * host (the client bundle, the authoritative server, the RL env) and read by
 * the catalog-index memo in src/sim/reliquary.ts, which keys on this array's
 * IDENTITY and caches the id lists it walks out of it. A runtime write to a
 * page or a relics array would leave that memo answering with a stale index
 * for the whole process, and the index gates a persisted deed grant
 * (col_reliquary_complete). Nothing mutates these today; freezing turns the
 * memo's immutability assumption into an enforced contract, the same reason
 * the relic source hints and lists are frozen at their constructors above.
 *
 * The relic OBJECTS are frozen here too: hint / withSource freeze only the
 * source-hint VALUES on a relic, never the relic record itself, so without the
 * inner loop a runtime write to relic.itemId (or any id member) would still
 * invalidate the cached index while every container stayed frozen.
 */
function freezePageTable(pages: ReliquaryPageDef[]): readonly ReliquaryPageDef[] {
  for (const page of pages) {
    for (const relic of page.relics) Object.freeze(relic);
    Object.freeze(page.relics);
    if (page.clearSource !== undefined) Object.freeze(page.clearSource);
    if (page.secondaryClearSource !== undefined) Object.freeze(page.secondaryClearSource);
    Object.freeze(page);
  }
  return Object.freeze(pages);
}

export const RELIQUARY_PAGES: readonly ReliquaryPageDef[] = freezePageTable([
  // ---- Five-man dungeons: normal chase uniques ----
  // Clear meters on these pages read BOTH difficulties ('any') unless noted:
  // every relic below also drops on the Heroic claim (HEROIC_BOSS_LOOT pays the
  // base id or a heroic_<base> variant that folds back to it), so a Heroic run
  // is a run at the page's spoils and counts. The heroic-only epic pages keep their
  // 'heroic' filter, and the Crucible raid pages keep 'normal' because their
  // Normal tables hold normalOnly rows Heroic never pays. Derived and pinned by
  // tests/reliquary_content.test.ts ("count every difficulty that pays").
  {
    id: 'conquerors_hollow_crypt',
    shelf: 'conquerors',
    name: 'The Hollow Crypt',
    desc: 'Signature spoils claimed from Morthen and the Hollow Crypt.',
    // Normal clears only (2026-10-09): Morthen's four uncommon brand pieces
    // drop on Normal alone (a Heroic kill pays no uncommon gear), so Heroic
    // cannot pay the whole page; Heroic runs count on the Heroic page below.
    clearSource: { kind: 'dungeon', dungeonId: 'hollow_crypt', difficulty: 'normal' },
    // Four bosses pay the page since every boss's blue roll joined it
    // (2026-10-08), so every row names its own; the first five are Morthen's.
    // The rework's three rare chase rows (Spadehaft, Fang, Hymnal) join this
    // page with their painted art (the dark-card rule), not before.
    relics: items(
      ['cryptbone_greaves', fromBoss('morthen')],
      ['cryptbone_helm', fromBoss('morthen')],
      ['cryptbone_pauldrons', fromBoss('morthen')],
      ['greyjaw_hide_boots', fromBoss('morthen')],
      ['gravewoven_bag', fromBoss('morthen')],
      // Every boss's Normal blue roll (2026-10-08): a cloth, leather and mail
      // piece of one slot plus a weapon, each paid on Heroic by its rare copy.
      ['spadeworn_gauntlets', fromBoss('sexton_marrow')],
      ['gravedirt_grips', fromBoss('sexton_marrow')],
      ['bellrope_mitts', fromBoss('sexton_marrow')],
      ['rimewreath_coif', fromBoss('rimeweb')],
      ['rime_laced_hood', fromBoss('rimeweb')],
      ['lamenting_veil', fromBoss('rimeweb')],
      ['choirward_pauldrons', fromBoss('cantor_ilvane')],
      ['choristers_spaulders', fromBoss('cantor_ilvane')],
      ['cantors_stole', fromBoss('cantor_ilvane')],
      ['knellbound_hauberk', fromBoss('morthen')],
      ['candlewatch_jerkin', fromBoss('morthen')],
      ['robe_of_the_unquiet_rite', fromBoss('morthen')],
      ['gravecallers_rod', fromBoss('morthen')],
    ),
  },
  {
    id: 'conquerors_hollow_crypt_heroic',
    shelf: 'conquerors',
    name: 'Heroic Hollow Crypt',
    desc: 'Heroic-only epics from Morthen the Gravecaller.',
    clearSource: { kind: 'dungeon', dungeonId: 'hollow_crypt', difficulty: 'heroic' },
    // The shipped eight keep their slots and order; the rework moved four of
    // them to the new bosses (hinted per boss). Its two new epics join with
    // their painted art (RELIQUARY_ART_PENDING_HEROIC).
    relics: items(
      ['morthens_cryptforged_hauberk', fromBoss('morthen')],
      ['shadowpulse_handwraps', fromBoss('cantor_ilvane')],
      ['bonechill_striders', fromBoss('rimeweb')],
      ['lunarward_cinch', fromBoss('morthen')],
      ['cryptplate_helm', fromBoss('sexton_marrow')],
      ['shadowpulse_slippers', fromBoss('cantor_ilvane')],
      ['bonechill_cord', fromBoss('rimeweb')],
      ['bastion_sigil', fromBoss('morthen')],
    ),
  },
  {
    id: 'conquerors_sunken_bastion',
    shelf: 'conquerors',
    name: 'The Sunken Bastion',
    desc: 'Rare and epic spoils from Olen, Gaoler Ossick and Vael the Fogbinder.',
    clearSource: { kind: 'dungeon', dungeonId: 'sunken_bastion', difficulty: 'any' },
    // Three bosses, and every relic drops from exactly one of them, so the page
    // takes no default: each row names its own. The rework's two rare chase
    // weapons append after the shipped slots.
    relics: items(
      ['tideguard_greaves', fromBoss('knight_commander_olen')],
      ['tideguard_sabatons', fromBoss('vael_the_mistcaller')],
      ['eelscale_leggings', fromBoss('knight_commander_olen')],
      ['tidescale_vest', fromBoss('gaoler_ossick')],
      ['drowned_prayer_leggings', fromBoss('knight_commander_olen')],
      ['drowned_prayer_sandals', fromBoss('vael_the_mistcaller')],
      ['eelscale_treads', fromBoss('vael_the_mistcaller')],
      ['mistcallers_duffel', fromBoss('vael_the_mistcaller')],
      ['knight_commanders_longsword', fromBoss('knight_commander_olen')],
      ['gaolyard_cudgel', fromBoss('gaoler_ossick')],
      // Every boss's Normal blue roll (2026-10-08): a cloth, leather and mail
      // piece of one slot plus a weapon, each paid on Heroic by its rare copy.
      ['portcullis_girdle', fromBoss('gaol_turnkey')],
      ['cellwatch_belt', fromBoss('gaol_turnkey')],
      ['lanternwick_sash', fromBoss('gaol_turnkey')],
      ['turnkeys_shank', fromBoss('gaol_turnkey')],
      ['gaolyard_jerkin', fromBoss('gaoler_ossick')],
      ['brinewarden_robe', fromBoss('gaoler_ossick')],
      ['fogbinders_rod', fromBoss('vael_the_mistcaller')],
    ),
  },
  {
    id: 'conquerors_sunken_bastion_heroic',
    shelf: 'conquerors',
    name: 'Heroic Sunken Bastion',
    desc: 'Heroic-only epics from Olen, Gaoler Ossick and Vael the Fogbinder.',
    clearSource: { kind: 'dungeon', dungeonId: 'sunken_bastion', difficulty: 'heroic' },
    // The shipped eight keep their slots and order; the rework moved three of
    // them to Olen and Ossick and appends its new epics. Three bosses pay the
    // page, so every row names its own.
    relics: items(
      ['mistcallers_fang', fromBoss('vael_the_mistcaller')],
      ['tidebound_spaulders', fromBoss('vael_the_mistcaller')],
      ['sash_of_the_sunken_court', fromBoss('gaoler_ossick')],
      ['mistforged_pauldrons', fromBoss('knight_commander_olen')],
      ['tideguard_faceguard', fromBoss('knight_commander_olen')],
      ['sunken_court_mantle', fromBoss('gaol_turnkey')],
      ['dreamroot_boots', fromBoss('gaol_turnkey')],
      ['stormjar', fromBoss('vael_the_mistcaller')],
      ['drowned_commanders_breastplate', fromBoss('knight_commander_olen')],
      ['gaolyard_striders', fromBoss('gaoler_ossick')],
      ['gaolers_iron_key', fromBoss('gaoler_ossick')],
      ['mooring_stone', fromBoss('gaoler_ossick')],
    ),
  },
  {
    id: 'conquerors_drowned_temple',
    shelf: 'conquerors',
    name: 'The Drowned Temple',
    desc: 'Rare spoils from Choirmother Selthe, the Tideglass Colossus and Ysolei, Avatar of the Drowned Moon.',
    clearSource: { kind: 'dungeon', dungeonId: 'drowned_temple', difficulty: 'any' },
    // Three bosses pay the page, so every row names its own. The rework's two
    // rare chase rows append after the shipped slots.
    relics: items(
      ['ysols_pearl_greaves', fromBoss('ysolei')],
      ['moonshroud_breastplate', fromBoss('ysolei')],
      ['moonshroud_robe', fromBoss('ysolei')],
      ['moonshroud_tunic', fromBoss('ysolei')],
      ['selthes_seastriders', fromBoss('choirmother_selthe')],
      ['chorus_conch', fromBoss('choirmother_selthe')],
      ['tideglass_shiv', fromBoss('tideglass_colossus')],
      // Every boss's Normal blue roll (2026-10-08): a cloth, leather and mail
      // piece of one slot plus a weapon, each paid on Heroic by its rare copy.
      ['conchplate_sabatons', fromBoss('choirmother_selthe')],
      ['pale_chorus_slippers', fromBoss('choirmother_selthe')],
      ['tideglass_gauntlets', fromBoss('tideglass_colossus')],
      ['moonburn_grips', fromBoss('tideglass_colossus')],
      ['prism_etched_handwraps', fromBoss('tideglass_colossus')],
      ['mere_crested_helm', fromBoss('mere_hydra_head_center')],
      ['mereskin_hood', fromBoss('mere_hydra_head_center')],
      ['merewater_cowl', fromBoss('mere_hydra_head_center')],
      ['merecleaver', fromBoss('mere_hydra_head_center')],
      ['moonwrack_stave', fromBoss('ysolei')],
    ),
  },
  {
    id: 'conquerors_drowned_temple_heroic',
    shelf: 'conquerors',
    name: 'Heroic Drowned Temple',
    desc: 'Heroic-only epics from Choirmother Selthe, the Tideglass Colossus and Ysolei.',
    clearSource: { kind: 'dungeon', dungeonId: 'drowned_temple', difficulty: 'heroic' },
    // The shipped eight keep their slots and order; the rework moved four of
    // them to Selthe and the Colossus and appends its two new epics.
    relics: items(
      ['lunar_tide_greatstaff', fromBoss('ysolei')],
      ['tidewoven_trousers', fromBoss('tideglass_colossus')],
      ['choirmothers_casque', fromBoss('choirmother_selthe')],
      ['stormbark_mantle', fromBoss('mere_hydra_head_center')],
      ['lunar_choir_leggings', fromBoss('tideglass_colossus')],
      ['choir_blessed_spaulders', fromBoss('mere_hydra_head_center')],
      ['tideworn_warboots', fromBoss('tideglass_colossus')],
      ['menders_hourglass', fromBoss('ysolei')],
      ['pale_chorus_vestment', fromBoss('choirmother_selthe')],
      ['tideglass_warmaul', fromBoss('tideglass_colossus')],
      ['echoing_lens', fromBoss('tideglass_colossus')],
    ),
  },
  {
    id: 'conquerors_gravewyrm_sanctum',
    shelf: 'conquerors',
    name: 'Gravewyrm Sanctum',
    desc: 'Rare and epic spoils from the Sanctum bosses and Korzul the Gravewyrm.',
    clearSource: { kind: 'dungeon', dungeonId: 'gravewyrm_sanctum', difficulty: 'any' },
    // FIVE live LOOT TABLES drop this page's relics (sanctum_boneguard and
    // sanctum_drakonid elite trash plus the three bosses), and all five are
    // authored here; recipes and quests add further non-loot routes.
    //
    // The seven rows that used to sit un-hinted were never a single-source
    // question: each really is awarded through two or three comparable doors,
    // so each names all of them rather than picking a winner.
    // - boundstone_helm: boneguard_bonus 0.04, korgath_bonus 0.08, and the
    //   armorcrafting recipe recipe_ironbound_warplate_helm.
    // - boundstone_girdle: boneguard_bonus 0.04 and korzul_bonus 0.05.
    // - gravewyrm_mantle: drakonid_bonus 0.05 and korgath_bonus 0.08.
    // - gravewyrm_gauntlets: drakonid_bonus 0.05, korzul_bonus 0.05, and the
    //   WEAPONcrafting recipe recipe_forgeguard_bulwark_gauntlets (the combo
    //   pair authored it on the weapon side; see content/recipes.ts).
    // - staff_of_velkhar and shadowmeld_tunic: korgath_bonus 0.1 and
    //   velkhar_bonus 0.1. q_velkhar's guaranteed mage / rogue reward needs no
    //   hint of its own: its kill objective IS grand_necromancer_velkhar, so
    //   the quest is the same door the velkhar hint already names. That
    //   same-door elision is the RULE for every Sanctum quest reward whose
    //   kill objective is the hinted boss: it also covers q_velkhar's warrior
    //   arm (boneguard_breastplate) and q_korgath's korgaths_chainwraps for
    //   all three classes. Only q_gravewyrm points at a DIFFERENT boss, so it
    //   alone is named directly (next bullet).
    // - wyrmcult_grand_robe: korgath_bonus 0.1 plus the guaranteed mage reward
    //   of q_gravewyrm, whose kill objective is korzul instead. Those are two
    //   DIFFERENT doors, so the quest is named directly rather than folded into
    //   a mob hint that would send half its finders to the wrong boss.
    relics: items(
      // Mid-boss and trash chase (rare+)
      [
        'boundstone_helm',
        [
          fromBoss('sanctum_boneguard'),
          fromBoss('korgath_the_bound'),
          fromProfession('armorcrafting'),
        ],
      ],
      ['boundstone_girdle', [fromBoss('sanctum_boneguard'), fromBoss('korzul_the_gravewyrm')]],
      ['gravewyrm_mantle', [fromBoss('sanctum_drakonid'), fromBoss('korgath_the_bound')]],
      [
        'gravewyrm_gauntlets',
        [
          fromBoss('sanctum_drakonid'),
          fromBoss('korzul_the_gravewyrm'),
          fromProfession('weaponcrafting'),
        ],
      ],
      ['gravewyrm_thornmaul', fromBoss('sanctum_drakonid')],
      ['korgaths_chainwraps', fromBoss('korgath_the_bound')],
      ['staff_of_velkhar', [fromBoss('korgath_the_bound'), fromBoss('grand_necromancer_velkhar')]],
      ['shadowmeld_tunic', [fromBoss('korgath_the_bound'), fromBoss('grand_necromancer_velkhar')]],
      ['wyrmcult_grand_robe', [fromBoss('korgath_the_bound'), fromQuest('q_gravewyrm')]],
      ['gravewyrm_sabatons', fromBoss('korgath_the_bound')],
      ['wyrmcult_soulsteps', fromBoss('korgath_the_bound')],
      ['wyrmshadow_treads', fromBoss('korgath_the_bound')],
      ['boneguard_breastplate', fromBoss('grand_necromancer_velkhar')],
      ['gravewyrm_stalkers_treads', fromBoss('grand_necromancer_velkhar')],
      ['deathlord_legguards', fromBoss('grand_necromancer_velkhar')],
      ['necromancers_soulsteps', fromBoss('grand_necromancer_velkhar')],
      // The dungeon rung of the materials-satchel ladder (bank-storage):
      // velkhar_bonus 0.2, Velkhar's table only, so one door is the truth.
      ['necromancers_reagent_satchel', fromBoss('grand_necromancer_velkhar')],
      ['wyrmshadow_legguards', fromBoss('grand_necromancer_velkhar')],
      // Korzul final
      ['wyrmfang_greatblade', fromBoss('korzul_the_gravewyrm')],
      ['staff_of_the_gravewyrm', fromBoss('korzul_the_gravewyrm')],
      ['fang_of_korzul', fromBoss('korzul_the_gravewyrm')],
      ['deathlord_warplate', fromBoss('korzul_the_gravewyrm')],
      ['necromancers_starshroud', fromBoss('korzul_the_gravewyrm')],
      ['wyrmshadow_harness', fromBoss('korzul_the_gravewyrm')],
      ['deathlords_dread_visage', fromBoss('korzul_the_gravewyrm')],
      ['necromancers_soulspire_mantle', fromBoss('korzul_the_gravewyrm')],
      ['wyrmshadow_talongrips', fromBoss('korzul_the_gravewyrm')],
      ['nightfangs_greatstaff', fromBoss('korzul_the_gravewyrm')],
      ['wildgrowth_leggings', fromBoss('korzul_the_gravewyrm')],
      ['grovewardens_grips', fromBoss('korzul_the_gravewyrm')],
      ['verdant_walkers', fromBoss('korzul_the_gravewyrm')],
      // korzul_bonus 0.05 plus the leatherworking trophy recipe
      // recipe_gravewyrm_bone_quiver (Masterwrought phase 11l): two
      // comparable doors, so both are named, the boundstone_helm shape.
      [
        'gravewyrm_bone_quiver',
        [fromBoss('korzul_the_gravewyrm'), fromProfession('leatherworking')],
      ],
      // The raid pieces relocated off Nythraxis (content/nythraxis_loot.ts),
      // each on its home boss: Normal from its bonus roll, Heroic as its
      // raid-tier copy from the same boss (content/heroic_loot.ts).
      ['bonewrought_greatsword', fromBoss('korgath_the_bound')],
      ['bonewrought_bulwark', fromBoss('korgath_the_bound')],
      ['thornpeak_wardblade', fromBoss('korgath_the_bound')],
      ['votive_ward_of_the_deathless_court', fromBoss('grand_necromancer_velkhar')],
      ['wraithfire_orb', fromBoss('grand_necromancer_velkhar')],
      ['courtiers_bonefang', fromBoss('grand_necromancer_velkhar')],
      ['gravecourt_hewer', fromBoss('korzul_the_gravewyrm')],
      ['stormhymn_chain_grips', fromBoss('korzul_the_gravewyrm')],
      ['stormhymn_chain_treads', fromBoss('korzul_the_gravewyrm')],
    ),
  },
  {
    id: 'conquerors_gravewyrm_sanctum_heroic',
    shelf: 'conquerors',
    name: 'Heroic Gravewyrm Sanctum',
    desc: 'Heroic-only epics and trinkets from Korgath the Bound, Grand Necromancer Velkhar and Korzul the Gravewyrm.',
    clearSource: { kind: 'dungeon', dungeonId: 'gravewyrm_sanctum', difficulty: 'heroic' },
    // The shipped seven keep their slots and order; the rework (gravewyrm_
    // sanctum.md section 10) appends Korzul's Quenchwater Flask, then Korgath's
    // and Velkhar's new epics and trinkets, each hinted to its boss.
    relics: items(
      // The shipped slots keep their order; four of Korzul's epics now name
      // Korgath and Velkhar (2026-10-08).
      ['gravewyrm_cleaver', fromBoss('korzul_the_gravewyrm')],
      ['shroud_of_the_gravewyrm', fromBoss('korzul_the_gravewyrm')],
      ['sanctum_prowlers_grips', fromBoss('grand_necromancer_velkhar')],
      ['gravewyrm_claws', fromBoss('korgath_the_bound')],
      ['gravescale_girdle', fromBoss('korgath_the_bound')],
      ['wyrmchoir_handwraps', fromBoss('grand_necromancer_velkhar')],
      ['wildsoul_maul', fromBoss('korzul_the_gravewyrm')],
      ['quenchwater_flask', fromBoss('korzul_the_gravewyrm')],
      ['hammer_of_the_open_lock', fromBoss('korgath_the_bound')],
      ['vestments_of_the_waking_rite', fromBoss('grand_necromancer_velkhar')],
      ['foremans_last_link', fromBoss('korgath_the_bound')],
      ['phial_of_the_tithe', fromBoss('grand_necromancer_velkhar')],
    ),
  },
  {
    id: 'conquerors_wildheart_basin',
    shelf: 'conquerors',
    name: 'The Wildheart Basin',
    desc: 'Signature weapons from the Fanglord Beastmaster, the Gorgebloom and Zulgar.',
    clearSource: { kind: 'dungeon', dungeonId: 'wildheart_basin', difficulty: 'any' },
    // The rework (wildheart_basin.md section 9) appends the Gorgebloom's rare
    // chase row; Duskwhisper and the Beastspear name the promoted Fanglord
    // Beastmaster, a real boss now.
    relics: items(
      ['fanglords_beastspear', fromBoss('wildheart_beastmaster')],
      ['duskwhisper', fromBoss('wildheart_beastmaster')],
      ['wildheart_tuskblade', fromBoss('wildheart_high_priest')],
      ['wildheart_hexwood_staff', fromBoss('wildheart_high_priest')],
      ['wildheart_fangknife', fromBoss('wildheart_high_priest')],
      ['falls_blessed_staff', fromBoss('the_gorgebloom')],
      // The raid pieces relocated off Nythraxis (content/nythraxis_loot.ts),
      // each on its home boss: Normal from its bonus roll, Heroic as its
      // raid-tier copy from the same boss (content/heroic_loot.ts).
      ['direfang_greatblade', fromBoss('wildheart_beastmaster')],
      ['direfang_quiver', fromBoss('wildheart_beastmaster')],
      ['bramblehide_grips', fromBoss('wildheart_beastmaster')],
      ['bramblehide_treads', fromBoss('wildheart_beastmaster')],
      ['bramblehide_crown', fromBoss('the_gorgebloom')],
      ['bramblehide_mantle', fromBoss('the_gorgebloom')],
      ['bramblehide_cinch', fromBoss('the_gorgebloom')],
      ['bramblehide_harness', fromBoss('wildheart_high_priest')],
      ['bramblehide_legguards', fromBoss('wildheart_high_priest')],
      ['thornpeak_moonhide_cowl', fromBoss('wildheart_high_priest')],
    ),
  },
  {
    id: 'conquerors_wildheart_basin_heroic',
    shelf: 'conquerors',
    name: 'Heroic Wildheart Basin',
    desc: 'Heroic-only epics and trinkets from the Fanglord Beastmaster, the Gorgebloom and Zulgar, Voice of the Basin.',
    clearSource: { kind: 'dungeon', dungeonId: 'wildheart_basin', difficulty: 'heroic' },
    // The shipped seven keep their slots and order; the rework moved two of
    // them to the Beastmaster and the Gorgebloom and appends their new epics
    // and trinkets.
    relics: items(
      ['basin_stalkers_tunic', fromBoss('wildheart_high_priest')],
      ['verdant_heart_vestment', fromBoss('wildheart_high_priest')],
      ['sunbone_ritual_hauberk', fromBoss('wildheart_high_priest')],
      ['greatfang_of_the_basin', fromBoss('wildheart_high_priest')],
      ['sunbone_oracles_crown', fromBoss('the_gorgebloom')],
      ['bloodmane_war_legguards', fromBoss('wildheart_beastmaster')],
      ['paired_talons', fromBoss('wildheart_high_priest')],
      ['fanglords_whistle', fromBoss('wildheart_beastmaster')],
      ['fanglords_hide_mantle', fromBoss('wildheart_beastmaster')],
      ['gorgebloom_seedpod', fromBoss('the_gorgebloom')],
      ['thornroot_greathelm', fromBoss('the_gorgebloom')],
      ['hunters_tally', fromBoss('wildheart_beastmaster')],
      ['wellspring_seed', fromBoss('the_gorgebloom')],
    ),
  },
  // ---- Raid ----
  {
    id: 'conquerors_nythraxis',
    shelf: 'conquerors',
    name: 'Nythraxis Raid',
    desc: 'Epic and legendary spoils from Nythraxis, Scourge of Thornpeak.',
    // 'any', like the five-mans above: both difficulties share the first
    // Nythraxis pool (content/nythraxis_loot.ts), so a Heroic clear pays every
    // relic on this page and counts on its meter. The Crucible raid pages keep
    // 'normal' (Heroic replaces their slots with exclusives).
    clearSource: { kind: 'dungeon', dungeonId: 'nythraxis_boss_arena', difficulty: 'any' },
    // The raid's one boss drops every relic on the page.
    sourceDefault: fromBoss('nythraxis_scourge_of_thornpeak'),
    relics: items(
      'deathless_heartwood',
      'kingsbane_last_oath',
      'maul_of_the_scourged_wilds',
      'crownforged_dreadhelm',
      'crownforged_warspaulders',
      'nighttalon_crown',
      'nighttalon_shoulderguards',
      'soulflame_cowl',
      'soulflame_mantle',
      'stormcallers_crown',
      'stormcallers_spaulders',
    ),
  },
  {
    id: 'conquerors_nythraxis_heroic',
    shelf: 'conquerors',
    name: 'Heroic Nythraxis Raid',
    desc: 'Heroic-only raid weapons from Nythraxis.',
    clearSource: { kind: 'dungeon', dungeonId: 'nythraxis_boss_arena', difficulty: 'heroic' },
    sourceDefault: fromBoss('nythraxis_scourge_of_thornpeak'),
    relics: items(...RELIQUARY_HEROIC_GEAR.nythraxis_scourge_of_thornpeak),
  },
  // ---- World boss ----
  {
    id: 'conquerors_thunzharr',
    shelf: 'conquerors',
    name: 'Thunzharr, the Waking Peak',
    desc: 'Personal epic spoils from the Waking Peak world boss.',
    clearSource: { kind: 'deed_stat', stat: 'thunzharrKills' },
    // The world boss drops every relic on the page.
    sourceDefault: fromBoss('thunzharr_waking_peak'),
    relics: items(
      'crownforged_gauntlets',
      'nighttalon_grips',
      'soulflame_gloves',
      'stormcallers_handguards',
      'crownforged_girdle',
      'nighttalon_waistband',
      'soulflame_cord',
      'stormcallers_waistguard',
      'vestments_of_the_waking_grove',
    ),
  },
  {
    id: 'conquerors_balgath',
    shelf: 'conquerors',
    name: 'Balgath, the Buried Foreman',
    desc: 'Spoils dragged back out of the Mirefen barrow-mounds.',
    clearSource: { kind: 'deed_stat', stat: 'balgathKills' },
    // Every relic here comes off the boss himself and nowhere else, which is what a world
    // boss page is supposed to mean: no shared tier, no second door, no page you can
    // complete without meeting him. The three Foreman's Wage rares are his too, but they
    // only ever fall to a contributor at or below level 13 (LootEntry.maxPlayerLevel), so
    // a page completed at twenty was either started as a local or finished across a trade:
    // the wage pieces are unbound, and discovery counts on the first copy a character
    // ever holds, however it arrived. His reins are on the Horizons mounts page, never
    // here (the curation rule above).
    sourceDefault: fromBoss('balgath_cyclops'),
    relics: items(
      'foremans_barrowmaul',
      'barrowhide_pauldrons',
      'mirestone_stride',
      'loomshard_eye',
      'foremans_wage_band',
      'mirelight_locket',
      'fenwright_grips',
      // His caster's staff and his five trinkets, his own and nowhere else's.
      'craterglass_stave',
      'knucklebone_of_balgath',
      'muster_standard',
      'guttered_eye',
      'barrowstone_heart',
      'muster_grapnel',
    ),
  },
  // ---- Delves (rare+ uniques; mark-shop signature pieces included) ----
  {
    id: 'conquerors_collapsed_reliquary',
    shelf: 'conquerors',
    name: 'The Collapsed Reliquary',
    desc: 'Signature rares from the Collapsed Reliquary lockpick chest.',
    clearSource: { kind: 'delve', delveId: 'collapsed_reliquary' },
    // Both rares have TWO live routes at once, and both are named: the lockpick
    // chest (delveChestItemsForTier, content/delves/lockpick_tiers.ts) and
    // Brother Halven's heroicClear Marks stock (content/delves/shop.ts). The
    // 'delve' kind is what makes the chest sayable: the chest is not a boss, so
    // the honest answer is the delve it lives in, which is also this delve's
    // boardNpcId home for the vendor half.
    relics: items(
      ['deacon_reliquary_helm', [fromDelve('collapsed_reliquary'), fromVendor('brother_halven')]],
      ['varric_shadow_cowl', [fromDelve('collapsed_reliquary'), fromVendor('brother_halven')]],
    ),
  },
  {
    id: 'conquerors_drowned_litany',
    shelf: 'conquerors',
    name: 'The Drowned Litany',
    desc: 'Rare and epic spoils from the Drowned Litany.',
    clearSource: { kind: 'delve', delveId: 'drowned_litany' },
    // The first six come only from the Drowned Reliquary Rite chest
    // (drownedLitanyChestItemsForTier, content/delves/drowned_litany_loot.ts,
    // RARE and EPIC pools). No boss kill opens it, the Rite puzzle does
    // (src/sim/delves/drowned_litany_rite.ts), so the delve itself is the
    // honest answer: the chest lives inside the Drowned Litany and nowhere
    // else. The last two are Marks-stock only, with no chest route at all, so
    // their vendor is certain.
    relics: items(
      ['nhalias_bell_maul', fromDelve('drowned_litany')],
      ['widow_silk_hood', fromDelve('drowned_litany')],
      ['nhalias_litany_rod', fromDelve('drowned_litany')],
      ['blackwater_vanguard_chest', fromDelve('drowned_litany')],
      ['siltstep_leggings', fromDelve('drowned_litany')],
      ['sunken_reliquary_hood', fromDelve('drowned_litany')],
      ['sister_nhalia_choir_plate', fromVendor('brother_halven_marsh')],
      ['drowned_choir_fang', fromVendor('brother_halven_marsh')],
    ),
  },
  // ---- Epic set pages (members shared with dungeon/world-boss pages) ----
  {
    id: 'conquerors_set_deathlord',
    shelf: 'conquerors',
    name: 'Barrowlord Battlegear',
    desc: 'The full Deathlord plate family.',
    clearSource: { kind: 'none' },
    relics: items(...setMembers(RELIQUARY_SET_MEMBERS.deathlord)),
  },
  {
    id: 'conquerors_set_wyrmshadow',
    shelf: 'conquerors',
    name: 'Nightfang Vestments',
    desc: 'The full Wyrmshadow leather family.',
    clearSource: { kind: 'none' },
    relics: items(...setMembers(RELIQUARY_SET_MEMBERS.wyrmshadow)),
  },
  {
    id: 'conquerors_set_necromancers',
    shelf: 'conquerors',
    name: 'Mournweave Raiment',
    desc: 'The full Necromancers cloth family.',
    clearSource: { kind: 'none' },
    relics: items(...setMembers(RELIQUARY_SET_MEMBERS.necromancers)),
  },
  {
    id: 'conquerors_set_crownforged',
    shelf: 'conquerors',
    name: 'Bonewrought Regalia',
    desc: 'The full Crownforged plate family.',
    clearSource: { kind: 'none' },
    relics: items(...setMembers(RELIQUARY_SET_MEMBERS.crownforged)),
  },
  {
    id: 'conquerors_set_nighttalon',
    shelf: 'conquerors',
    name: 'Direfang Pelt',
    desc: 'The full Nighttalon leather family.',
    clearSource: { kind: 'none' },
    relics: items(...setMembers(RELIQUARY_SET_MEMBERS.nighttalon)),
  },
  {
    id: 'conquerors_set_soulflame',
    shelf: 'conquerors',
    name: 'Wraithfire Regalia',
    desc: 'The full Soulflame cloth family.',
    clearSource: { kind: 'none' },
    relics: items(...setMembers(RELIQUARY_SET_MEMBERS.soulflame)),
  },
  {
    id: 'conquerors_set_stormcallers',
    shelf: 'conquerors',
    name: 'Galecall Vestments',
    desc: 'The full Stormcallers cloth family.',
    clearSource: { kind: 'none' },
    relics: items(...setMembers(RELIQUARY_SET_MEMBERS.stormcallers)),
  },

  // ---- Professions shelf (Phase 7): lifetime prestige, not every craft ----
  {
    id: 'professions_masterwork',
    shelf: 'professions',
    name: 'Masterwork Gallery',
    desc: 'Lifetime trophies for first masterworks. Empty until the next proc if a veteran predates the gallery (no invented craft history).',
    clearSource: { kind: 'none' },
    // Each per-craft mark names its craft. masterworkFirst names the ACTIVITY
    // instead: it fires on the first masterwork from ANY gear-capable craft
    // (src/sim/professions/crafting.ts), so no single profession id is its
    // source, but "land a masterwork proc" is exactly the thing a player does
    // to earn it.
    relics: marks(
      [RELIQUARY_PROFESSION_MARKS.masterworkFirst, fromActivity('masterwork_craft')],
      // Every per-craft mark carries its profession hint. masterwork:
      // engineering rode SOURCE_PENDING_RULING as a BARE entry (no hint)
      // while no engineering recipe could proc a masterwork; masterwrought
      // Phase 11o's copperlens_ocular (a stats-bearing, non-masterwrought
      // held offhand) made the craft gear-capable, which is exactly the
      // un-pend condition the 2026-08-07 QA ruling named, so the slot is
      // hinted like its six siblings since 2026-08-25. The gear-capability
      // pin in tests/reliquary_content.test.ts derives the eligible set from
      // craftBonusStatsFor and reds if either side moves.
      ...RELIQUARY_PROFESSION_MARKS.masterworkByCraft.map(
        (markId) => [markId, fromProfession(markId.slice('masterwork:'.length))] as const,
      ),
    ),
  },
  {
    id: 'professions_field_notes',
    shelf: 'professions',
    name: 'Rare Field Notes',
    desc: 'Signature rare finds from the wild: veins, heartwood, moonlit blooms, golden harvests, and perfect specimens.',
    clearSource: { kind: 'none' },
    // gatherRareEventFlavor (src/sim/professions/gather_events.ts) maps the
    // node type to the flavor, and NODE_HARVEST_TABLE maps that node type to
    // the profession that works it: ore to mining, wood to logging, herb to
    // herbalism. golden_harvest comes off the same announce with a STRUCTURAL
    // source instead of a node (a farm bed is never a gather node), so it
    // names farming. perfect_specimen is the corpse-harvest flavor, and
    // corpse harvest belongs to no gathering profession, so it names the
    // corpse_harvest activity (the src/sim/interaction.ts write site) rather
    // than a profession it does not have.
    relics: marks(
      ...withProfessions(
        RELIQUARY_PROFESSION_MARKS.fieldNotes,
        FIELD_NOTE_PROFESSIONS,
        fromActivity('corpse_harvest'),
      ),
    ),
  },
  {
    id: 'professions_specimens',
    shelf: 'professions',
    name: 'Key Specimens',
    desc: "Pristine corpse specimens, apex fine-grade field materials, and the angler's chase: a crafter museum in miniature.",
    clearSource: { kind: 'none' },
    // The fine_* trio are gathering-node jackpots, so each names the profession
    // that works its node family (MATERIAL_GRADES in
    // src/sim/professions/material_grades.ts pairs the base material with its
    // fine id), and glimmerfin_koi is fishing's counterpart (see
    // SPECIMEN_PROFESSIONS). The five pristine specimens come from corpse
    // harvest, which no gathering profession owns, so they name the
    // corpse_harvest activity, the same answer gather_event:perfect_specimen
    // gives (src/sim/interaction.ts awards the mark and these five items
    // together). All five are also the Buried Hoard chest's material stack
    // (VAULT_MATERIAL_POOL), so they name buried_hoard as a second door. The
    // CRAFTED FISHING ROD LADDER closes the angler's
    // chase, and since masterwrought Phase 11i that ladder is three rungs, not
    // two. Engineering crafts all three at the toolworks (ROD_RECIPES in
    // content/recipes.ts), so every one of them names the craft. What differs
    // is the SECOND door, and the difference is the reason each rod's hint pair
    // is authored rather than derived:
    //
    // - stormreel and tidewrought are trainer-taught, and the Drowned Litany
    //   Marks counter sells the finished rods (content/delves/shop.ts, the
    //   non-crafter route), so each names the craft plus the board keeper: the
    //   Marks-stock-only vendor idiom the Litany page set
    //   (sister_nhalia_choir_plate). They are shop rows on the Litany board
    //   ONLY; the Collapsed Reliquary counter carries no tool rows, so no
    //   second delve door exists to name.
    // - clockreel, the apex rung, names the craft and NOTHING ELSE, which is a
    //   deliberate authored answer rather than an omission. No counter stocks
    //   the finished rod; the Heroic Quartermaster stocks its SCHEMATIC
    //   (pattern_clockreel_fishing_rod, 16 marks, content/heroic_vendor.ts).
    //   A vendor hint points a player at where the RELIC itself is bought, so
    //   naming the quartermaster here would send a collector to a counter that
    //   has never sold the thing they are hunting. The schematic is a step on
    //   the craft route, and the craft hint already covers it.
    relics: items(
      ...withProfessions(
        RELIQUARY_PROFESSION_SPECIMEN_ITEMS,
        SPECIMEN_PROFESSIONS,
        fromActivity('corpse_harvest'),
      ).map(withHoardMaterialHint),
      [
        'stormreel_fishing_rod',
        [fromProfession('engineering'), fromVendor('brother_halven_marsh')],
      ],
      [
        'tidewrought_fishing_rod',
        [fromProfession('engineering'), fromVendor('brother_halven_marsh')],
      ],
      ['clockreel_fishing_rod', [fromProfession('engineering')]],
      // NO HOE PAGE, and the reason is the LAND-TOOL precedent rather than the
      // one first written down (masterwrought Phase 11j). "A crafted gathering
      // tool is not conquerable unique loot" is contradicted by this very
      // shelf, which catalogues three crafted rods; what actually decides it is
      // that arcanite_mining_pick, elderwood_axe and sunpetal_sickle carry no
      // relic row either, so the pick, axe, sickle and hoe are consistent and
      // only the ROD family is catalogued. Known residual, now RATIFIED and no
      // longer an unruled one: RULED (qr-19-apex-hoe-reliquary-decline,
      // 2026-09-01, under qr-19-best-for-project) keeps the decline on that
      // corrected ground, as the Reliquary twin of the deed decline
      // (qr-19-apex-hoe-deed-decline). The reliquary is the one surface where
      // the completed tier-5 tool family reads asymmetric, one of five.
      // Authoring a hoe page later also means growing the DOC_RELICS pin in
      // tests/delve_shop.test.ts in the same change, since both hoe rungs sit
      // on a delve counter, and extending the exact catalog-art assertions in
      // tests/reliquary_cell_art.test.ts for the newly reachable item rows.
    ),
  },

  // ---- Horizons shelf (Phase 8): mounts, account weapon skins, deed titles ----
  {
    id: 'horizons_mounts',
    shelf: 'horizons',
    name: 'Mounts',
    desc: 'Rideable mounts from the stable, heroic reins, Rift epics, and rarer saddles. Ownership follows the live reins seam (bags and bank).',
    clearSource: { kind: 'none' },
    // Earnable mounts name every door that awards their reins (see
    // MOUNT_SOURCES above): the four heroic reins each drop from two or three
    // HEROIC_BOSS_LOOT bosses AND from their Rift rank's ladder, the two epic
    // reins are Rift-only, and valorsteed is Marla's counter. The page-wide
    // Remaining source-pending mounts are content gaps,
    // not vocabulary gaps, and stay hand-listed in SOURCE_PENDING_RULING.
    relics: mounts(...mountEntries(RELIQUARY_HORIZON_MOUNTS)),
  },
  {
    id: 'horizons_weapon_skins',
    shelf: 'horizons',
    name: 'Weapon Skins',
    desc: 'Account-wide Armory weapon skins. Empty offline or without account cosmetics; never character loot.',
    clearSource: { kind: 'none' },
    // Armory skins are granted only by Claudium store purchases
    // (grantWeaponSkinsToAccount, server/game.ts, driven by server/claudium.ts).
    // That is an account-level storefront rather than a boss, zone, profession,
    // deed, or in-world vendor NPC, and the 'store' kind now names it. One
    // storefront awards every skin on the page, which is exactly the condition
    // a page default was for. Lantern Hall's earned blade gave the page a second door, so every
    // row now names its own (weaponSkinEntries): the store rows the store, the guild's blade the
    // guild's quartermaster.
    relics: weaponSkins(...weaponSkinEntries(RELIQUARY_HORIZON_WEAPON_SKINS)),
  },
  {
    id: 'horizons_titles',
    shelf: 'horizons',
    name: 'Titles',
    desc: 'Titles earned from the Book of Deeds. Cosmetic only: never power, drop rate, or pity.',
    clearSource: { kind: 'none' },
    relics: titles(...RELIQUARY_HORIZON_TITLES),
  },

  // ---- The Rift (Phase 21): the procedural dungeon's whole chase ladder ----
  {
    id: 'conquerors_the_rift',
    shelf: 'conquerors',
    name: 'The Rift',
    desc: 'Signature spoils of the shifting Rift, from its roaming horrors to the twin treasures of the S-rank chase.',
    clearSource: { kind: 'deed_stat', stat: 'riftClears' },
    secondaryClearSource: { kind: 'deed_stat', stat: 'riftSRankClears' },
    // Ascending chase order, each group SPREAD from its live rift/items.ts
    // array so membership and order can never trail the content: the ten
    // themed world-drop rares (RIFT_RARE_SOURCES above), the four clear-time
    // epics (riftHeroicClearPool seeds them; B is the minimum rank whose clear
    // pays from that pool), and the two S-only legendary rolls
    // (addRiftClearGearLoot rolls each independently on an S clear alone).
    //
    // The three first-clear Riftbound bands are deliberately NOT here: they
    // live on horizons_riftbound instead. shellForClass maps each class to
    // exactly ONE band, the mint stamps boundTo + personalFor, and trade, mail,
    // and market all refuse bound instances, so no character can ever hold more
    // than one of the three. Three slots on this page would make its completion
    // unreachable and dead-end the Conquerors shelf deed behind it.
    relics: items(
      ...RIFT_RARE_ITEM_IDS.map((id) => [id, RIFT_RARE_SOURCES[id]] as const),
      ...RIFT_EPIC_ITEM_IDS.map((id) => [id, fromRift('B')] as const),
      ...RIFT_LEGENDARY_ITEM_IDS.map((id) => [id, fromRift('S')] as const),
    ),
  },

  // ---- The Buried Hoards: what the treasure maps dig up ----
  {
    id: 'conquerors_buried_hoards',
    shelf: 'conquerors',
    name: 'The Buried Hoards',
    desc: 'Spoils of the hoards the treasure maps lead to, four from each keeper that guards one.',
    // No clear count: the only counter a hoard moves (clueCasketsOpened) also
    // counts every Treasure Casket, so it would not be this page's number.
    clearSource: { kind: 'none' },
    // One slot per PIECE, never per tier. A piece drops Tarnished, plain or
    // Sovereign by the map's rarity (content/hoard_loot.ts), and the three are
    // the same relic the way a heroic_<base> copy is: listing the tiers would
    // triple the page and make completion mean owning every piece three times.
    // The plain id is the slot, and the hoard generator folds the other two
    // tiers onto it (ItemDef.relicOf) at the first-obtain hub. Spread from the
    // live piece list, keeper by keeper.
    relics: items(...HOARD_BASE_ITEM_IDS.map((id) => [id, fromActivity('buried_hoard')] as const)),
  },

  // ---- Rares of the Realm (Phase 21): every named overworld rare, as marks ----
  // The PRD sketched ONE page holding both the kill proofs and the loot; the
  // single-kind-per-page pin (the emit path depends on it) forces the split
  // into this marks page and the Spoils items page below.
  {
    id: 'conquerors_rares_of_the_realm',
    shelf: 'conquerors',
    name: 'Rares of the Realm',
    desc: 'Proof of every named rare brought low across the realm.',
    clearSource: { kind: 'none' },
    // One mark per rare, written by the kill-credit site in src/sim/deeds.ts
    // (onMobKillCreditForDeeds dual-writes the visited mark and the Reliquary
    // mark for every eligible party member). Each slot pairs the rare with the
    // zone it camps in, the open-world answer the set-page precedent set.
    relics: marks(
      ...REALM_RARE_ZONES.map(
        ([templateId, zoneId]) =>
          [`slain:${templateId}`, [fromBoss(templateId), fromZone(zoneId)]] as const,
      ),
    ),
  },

  // ---- Spoils of the Realm (Phase 21): the rares' signature loot ----
  // Exactly the rare+ loot of the 19 REALM_RARE_ZONES templates, in template
  // order then per-template loot-row order, deduped on later templates
  // (cryptstalker_jerkin and hollowbone_hauberk keep their first slot; their
  // fromBoss lists still name every rare that drops them). FIVE templates
  // contribute no rare+ item at all (old_greyjaw, grubjaw, old_marrowshell,
  // aurelhorn, drakemaw_broodlord): their signature drops are uncommon or
  // below, so they stay off this page by quality, the thunzharr
  // inert_storm_shard precedent, and the marks page above is their whole
  // representation. deathlord_sabatons and necromancers_legwraps also sit on
  // their set pages with byte-identical hints (multi-page fill is intentional,
  // rule 5; the cross-page agreement pin now covers both).
  {
    id: 'conquerors_spoils_of_the_realm',
    shelf: 'conquerors',
    name: 'Spoils of the Realm',
    desc: 'Signature treasures carried by the named rares of the realm.',
    clearSource: { kind: 'none' },
    relics: items(
      // Mogger + Wraithbinder Maldrec (Eastbrook Vale)
      ['moggers_shiv', [fromBoss('mogger'), fromZone('eastbrook_vale')]],
      [
        'cryptstalker_jerkin',
        [fromBoss('mogger'), fromBoss('wraithbinder_maldrec'), fromZone('eastbrook_vale')],
      ],
      // Grix the Tunnelking (Eastbrook Vale)
      ['moggers_copper_cudgel', [fromBoss('grix_the_tunnelking'), fromZone('eastbrook_vale')]],
      [
        'hollowbone_hauberk',
        [
          fromBoss('grix_the_tunnelking'),
          fromBoss('wraithbinder_maldrec'),
          fromZone('eastbrook_vale'),
        ],
      ],
      // Captain Verlan (Eastbrook Vale)
      ['verlans_oathblade', [fromBoss('captain_verlan'), fromZone('eastbrook_vale')]],
      ['hollow_vigil_staff', [fromBoss('captain_verlan'), fromZone('eastbrook_vale')]],
      ['gravewardens_shiv', [fromBoss('captain_verlan'), fromZone('eastbrook_vale')]],
      // Wraithbinder Maldrec (Eastbrook Vale)
      ['maldrecs_soulbinder', [fromBoss('wraithbinder_maldrec'), fromZone('eastbrook_vale')]],
      ['gravewoven_raiment', [fromBoss('wraithbinder_maldrec'), fromZone('eastbrook_vale')]],
      // Mirejaw the Ravenous (Mirefen Marsh)
      ['fen_reaver_glaive', [fromBoss('mirejaw_the_ravenous'), fromZone('mirefen_marsh')]],
      ['mirejaw_oracle_staff', [fromBoss('mirejaw_the_ravenous'), fromZone('mirefen_marsh')]],
      // Sloomtooth the Drowned (Mirefen Marsh)
      ['tidereaver_gaff', [fromBoss('sloomtooth_the_drowned'), fromZone('mirefen_marsh')]],
      ['sloomtooth_tidefang', [fromBoss('sloomtooth_the_drowned'), fromZone('mirefen_marsh')]],
      ['drowned_tide_scepter', [fromBoss('sloomtooth_the_drowned'), fromZone('mirefen_marsh')]],
      // Sister Nhalia (Mirefen Marsh)
      ['nhalias_dirgeblade', [fromBoss('sister_nhalia'), fromZone('mirefen_marsh')]],
      // Ironvein Foreman (Thornpeak Heights). gutripper_shiv has a SECOND live
      // door the 13a standard must name: q_drogmar hands it to rogues as a
      // guaranteed reward, and that quest's kill objective is warlord_drogmar,
      // a DIFFERENT mob, so the quest is named directly (the wyrmcult_grand_robe
      // rule) rather than folded into the rare hint.
      [
        'gutripper_shiv',
        [fromBoss('ironvein_foreman'), fromQuest('q_drogmar'), fromZone('thornpeak_heights')],
      ],
      ['deathlord_sabatons', [fromBoss('ironvein_foreman'), fromZone('thornpeak_heights')]],
      // Brutok Skullsmasher (Thornpeak Heights)
      ['brutoks_maul', [fromBoss('brutok_skullsmasher'), fromZone('thornpeak_heights')]],
      ['crag_warden_cudgel', [fromBoss('brutok_skullsmasher'), fromZone('thornpeak_heights')]],
      ['skullsplitter_dirk', [fromBoss('brutok_skullsmasher'), fromZone('thornpeak_heights')]],
      ['stormroot_cowl', [fromBoss('brutok_skullsmasher'), fromZone('thornpeak_heights')]],
      // The rare world-drop bag (bank-storage): Brutok's elevated row is the
      // only rare-template carrier (the ordinary-mob world-drop rows are not
      // in the slain walk), so the hint names him alone. The bag also drops
      // off ordinary mobs in Mirefen Marsh (zone2's fen_troll) and Thornpeak,
      // but the zone arm pins exactly ONE zone beside the boss hints and
      // walks every hinted boss's camps against it (zoneHintShapeOk refuses
      // a second zone, and Brutok camps in Thornpeak), so mirefen_marsh
      // cannot be hinted; those farm rows are the acknowledged dominated
      // routes in tests/reliquary_content.test.ts.
      ['wayfarers_backpack', [fromBoss('brutok_skullsmasher'), fromZone('thornpeak_heights')]],
      // Voskar the Emberwing (Thornpeak Heights)
      ['emberwing_legguards', [fromBoss('voskar_emberwing'), fromZone('thornpeak_heights')]],
      ['emberfang_warblade', [fromBoss('voskar_emberwing'), fromZone('thornpeak_heights')]],
      ['stormvotive_hauberk', [fromBoss('voskar_emberwing'), fromZone('thornpeak_heights')]],
      // Marrowlord Varkas (Thornpeak Heights)
      ['necromancers_legwraps', [fromBoss('marrowlord_varkas'), fromZone('thornpeak_heights')]],
      // Old Cragmaw (Thornpeak Heights)
      ['cragmaw_huntcord', [fromBoss('old_cragmaw'), fromZone('thornpeak_heights')]],
      ['cragmaw_prowlboots', [fromBoss('old_cragmaw'), fromZone('thornpeak_heights')]],
      ['cragthorn_greatstaff', [fromBoss('old_cragmaw'), fromZone('thornpeak_heights')]],
      ['boneglass_shiv', [fromBoss('old_cragmaw'), fromZone('thornpeak_heights')]],
      ['cragmaw_huntquiver', [fromBoss('old_cragmaw'), fromZone('thornpeak_heights')]],
      // Shardlord Kazzix (Thornpeak Heights)
      ['shardfang_grips', [fromBoss('shardlord_kazzix'), fromZone('thornpeak_heights')]],
      // The Gleamstag (Veiled Hollow)
      ['gleamstag_charm', [fromBoss('gleamstag'), fromZone('veiled_hollow')]],
    ),
  },

  // ---- Warfare pages (Phase 21): the whole honor stock, kits then armory ----
  {
    id: 'conquerors_warfare_gallery',
    shelf: 'conquerors',
    name: 'Warfare Gallery',
    desc: 'The five Warfare battle kits of the first season, now sold piece by piece for gold.',
    clearSource: { kind: 'none' },
    relics: items(...WARFARE_GALLERY_ITEM_IDS.map((id) => [id, WARFARE_VENDOR_HINTS] as const)),
  },
  {
    id: 'conquerors_warfare_armory',
    shelf: 'conquerors',
    name: 'Warfare Armory',
    desc: 'Warfare jewelry, weapons and goods purchased with hard-won honor.',
    clearSource: { kind: 'none' },
    relics: items(...WARFARE_ARMORY_ITEM_IDS.map((id) => [id, WARFARE_VENDOR_HINTS] as const)),
  },

  // ---- Vault of Ages (Phase 21): the retired shelf, outside completion ----
  // Rule 7 (docs/design/reliquary.md): retired content becomes a visible,
  // labeled page, never a silent delete. The four ids are the v0.24.x heroic
  // Nythraxis drops v0.25.0 retired (RETIRED_HEROIC_ITEMS in heroic_loot.ts,
  // save-compat defs). They can never be won again, so the page is
  // excludeFromCompletion (see the field's doc comment) and deliberately
  // SOURCELESS: a hint would name a door that no longer exists, and
  // tests/retired_heroic_items.test.ts holds this page to zero hints so it
  // can never quietly become an acquisition-route surface. Hand-listed in
  // sorted key order on purpose: the derivation pin in
  // tests/reliquary_content.test.ts compares against the live table, so a
  // fifth retirement reds there until it is paged here.
  {
    id: 'horizons_vault_of_ages',
    shelf: 'horizons',
    name: 'Vault of Ages',
    desc: 'Retired treasures of a bygone age. These relics can no longer be won; the vault honors the veterans who keep them.',
    clearSource: { kind: 'none' },
    excludeFromCompletion: 'retired',
    relics: items(
      'deathless_warguard_legmail',
      'scourgehide_carapace',
      'soulforged_warplate',
      'soulrend_diadem',
    ),
  },

  // ---- Riftbound (Phase 21): the class-personal bands, outside completion ----
  // The showcase page for the three first-clear bands. A character is minted
  // exactly ONE of them (shellForClass in src/sim/rift/progression.ts picks by
  // class) and the instance is bound and personal, so no one can ever fill all
  // three slots: the page is excludeFromCompletion 'personal' and its slots
  // sit outside both completion pairs while the page still shows a player the
  // whole family and their own band inside it. Spread from the live array in
  // array order, exactly as the Rift page carried them.
  {
    id: 'horizons_riftbound',
    shelf: 'horizons',
    name: 'Riftbound',
    desc: "The personal Riftbound bands, minted for every champion in the party that wins a ranked Rift's first clear. A character can only ever hold their own.",
    clearSource: { kind: 'none' },
    excludeFromCompletion: 'personal',
    relics: items(
      ...RIFT_GEAR_ITEM_IDS.map((id) => [id, fromActivity('rift_first_clear')] as const),
    ),
  },

  // ---- Crucible of the Last Spring (the Ignivar raid, per boss room) ----
  // Each raid room is its own dungeon id with its own clear record, so the
  // raid pages come per boss, the conquerors_nythraxis shape. The sigil
  // redemption tokens on both bosses' tables are deliberately NOT catalogued
  // (kind 'tool', redemption currency, see RELIQUARY_HEROIC_GEAR above); the
  // vendor-redeemed tier pieces are not catalogued either: beyond being a
  // chosen purchase, paging all 145 would grow the relic catalog by roughly
  // half against the design doc's deliberate-authoring bound on catalog
  // growth and the measured autosave cost per catalogued id; if the sets
  // earn a prestige surface it should be an authored per-lineage page shape
  // (the honor-stock precedent), a curator decision recorded for the
  // maintainer. Emberward is catalogued on Varkhul's heroic page because its
  // 3 percent roll is heroic-only. Forgebreaker's one-time quest shaping
  // lives on its own personal professions page, never a conquerors page:
  // its class restriction must not dead-end col_reliquary_conquerors.
  {
    id: 'conquerors_ignivar',
    shelf: 'conquerors',
    name: 'Crucible of the Last Spring',
    desc: 'Epic spoils claimed from Ignivar, Herald of the Last Flame.',
    clearSource: { kind: 'dungeon', dungeonId: 'ignivar_raid_arena', difficulty: 'normal' },
    // The arena's one boss drops every relic on the page.
    sourceDefault: fromBoss('ignivar_herald_of_the_last_flame'),
    relics: items(
      'cinderfang_kris',
      'slagrender_cleaver',
      'pendant_of_the_first_tempering',
      'ignivars_ember_choker',
      'locket_of_the_last_flame',
      'heartspring_amulet',
      'cord_of_the_last_flame',
      'springbinder_sash',
      'cinderbark_cinch',
      'slagstalker_belt',
      'moonscorch_waistwrap',
      'grovetender_belt',
      'forgewall_girdle',
      'warforged_waistguard',
      'stormkindled_chain',
      'tidebinder_links',
      // The raid trinkets (content/trinkets.ts) drop on both difficulties, so
      // they fill this page and the heroic page (rule 5, multi-page fill).
      'kindling_orb',
      'molten_fletching',
      'last_flame_lantern',
    ),
  },
  {
    id: 'conquerors_ignivar_heroic',
    shelf: 'conquerors',
    name: 'Heroic Crucible of the Last Spring',
    desc: 'Heroic-only weapons and the raid trinkets from Ignivar, Herald of the Last Flame.',
    clearSource: { kind: 'dungeon', dungeonId: 'ignivar_raid_arena', difficulty: 'heroic' },
    sourceDefault: fromBoss('ignivar_herald_of_the_last_flame'),
    relics: items(...RELIQUARY_HEROIC_GEAR.ignivar_herald_of_the_last_flame),
  },
  {
    id: 'conquerors_varkhul',
    shelf: 'conquerors',
    name: 'The Inner Crucible',
    desc: 'Epic spoils claimed from Varkhul, Forgefather of the Last Flame.',
    clearSource: { kind: 'dungeon', dungeonId: 'ignivar_inner_crucible', difficulty: 'normal' },
    // The wing's one boss drops every normal relic on the page. Emberward is
    // heroic-only and lives on the heroic page below. Forgebreaker lives on
    // its personal professions page because the quest craft is not boss loot.
    sourceDefault: fromBoss('varkhul_forgefather_of_the_last_flame'),
    relics: items(
      'seal_of_the_forgewall',
      'band_of_marked_strikes',
      'circle_of_cinders',
      'loop_of_quiet_springs',
      'cindersoaked_slippers',
      'steps_of_quiet_water',
      'ashenbark_treads',
      'ashrunner_boots',
      'scorchgrove_striders',
      'dewfall_moccasins',
      'anvilstance_sabatons',
      'furnace_march_greaves',
      'thundershock_treads',
      'springwarden_sabatons',
      // The raid trinkets (content/trinkets.ts) drop on both difficulties, so
      // they fill this page and the heroic page (rule 5, multi-page fill).
      'forgefathers_temper',
      'heart_of_the_crucible',
    ),
  },
  {
    id: 'conquerors_varkhul_heroic',
    shelf: 'conquerors',
    name: 'Heroic Inner Crucible',
    desc: 'Heroic-only shields, held offhands and weapons, and the raid trinkets, from Varkhul, Forgefather of the Last Flame.',
    clearSource: { kind: 'dungeon', dungeonId: 'ignivar_inner_crucible', difficulty: 'heroic' },
    sourceDefault: fromBoss('varkhul_forgefather_of_the_last_flame'),
    relics: items(...RELIQUARY_HEROIC_GEAR.varkhul_forgefather_of_the_last_flame),
  },
  // Roots' Bramblehide (the feral druid's Strength leather family off the
  // Nythraxis raid). Appended at the END, after the Crucible pages, per the
  // append-only page order; the family's seven members also sit on the
  // conquerors_nythraxis page above, and the cross-page agreement pin holds
  // both authorings equal.
  {
    id: 'conquerors_set_bramblehide',
    shelf: 'conquerors',
    name: "Roots' Bramblehide",
    desc: 'The full Bramblehide leather family.',
    clearSource: { kind: 'none' },
    relics: items(...setMembers(RELIQUARY_SET_MEMBERS.bramblehide)),
  },
  {
    id: 'professions_crucible',
    shelf: 'professions',
    name: 'Crucible Craftsmanship',
    desc: 'Eleven raid-crafted collections, each offering a chest, waist, and feet piece. Manuals and formulas are knowledge, not relics.',
    clearSource: { kind: 'none' },
    relics: items(
      ['crucible_str_mail_chest', fromProfession('armorcrafting')],
      ['crucible_str_mail_waist', fromProfession('armorcrafting')],
      ['crucible_str_mail_feet', fromProfession('armorcrafting')],
      ['crucible_tank_mail_chest', fromProfession('armorcrafting')],
      ['crucible_tank_mail_waist', fromProfession('armorcrafting')],
      ['crucible_tank_mail_feet', fromProfession('armorcrafting')],
      ['crucible_caster_mail_chest', fromProfession('armorcrafting')],
      ['crucible_caster_mail_waist', fromProfession('armorcrafting')],
      ['crucible_caster_mail_feet', fromProfession('armorcrafting')],
      ['crucible_healer_mail_chest', fromProfession('armorcrafting')],
      ['crucible_healer_mail_waist', fromProfession('armorcrafting')],
      ['crucible_healer_mail_feet', fromProfession('armorcrafting')],
      ['crucible_agi_leather_chest', fromProfession('leatherworking')],
      ['crucible_agi_leather_waist', fromProfession('leatherworking')],
      ['crucible_agi_leather_feet', fromProfession('leatherworking')],
      ['crucible_str_leather_chest', fromProfession('leatherworking')],
      ['crucible_str_leather_waist', fromProfession('leatherworking')],
      ['crucible_str_leather_feet', fromProfession('leatherworking')],
      ['crucible_tank_leather_chest', fromProfession('leatherworking')],
      ['crucible_tank_leather_waist', fromProfession('leatherworking')],
      ['crucible_tank_leather_feet', fromProfession('leatherworking')],
      ['crucible_caster_leather_chest', fromProfession('leatherworking')],
      ['crucible_caster_leather_waist', fromProfession('leatherworking')],
      ['crucible_caster_leather_feet', fromProfession('leatherworking')],
      ['crucible_healer_leather_chest', fromProfession('leatherworking')],
      ['crucible_healer_leather_waist', fromProfession('leatherworking')],
      ['crucible_healer_leather_feet', fromProfession('leatherworking')],
      ['crucible_caster_cloth_chest', fromProfession('tailoring')],
      ['crucible_caster_cloth_waist', fromProfession('tailoring')],
      ['crucible_caster_cloth_feet', fromProfession('tailoring')],
      ['crucible_healer_cloth_chest', fromProfession('tailoring')],
      ['crucible_healer_cloth_waist', fromProfession('tailoring')],
      ['crucible_healer_cloth_feet', fromProfession('tailoring')],
    ),
  },
  // The one-time quest shaping is class-restricted and soulbound. Its own
  // page celebrates the smith without making an impossible requirement for
  // the five classes that cannot take the chain. Appended at the true tail
  // to preserve page order; the shelf still places it under professions.
  {
    id: 'professions_forgebreaker',
    shelf: 'professions',
    name: 'Forgebreaker',
    desc: 'The voice of the Last Spring, freed from the forge and carried in a hammer of your own making.',
    clearSource: { kind: 'none' },
    excludeFromCompletion: 'personal',
    sourceDefault: fromProfession('weaponcrafting'),
    relics: items('varkhul_forgebreaker'),
  },
  // Warfare Season 2 (content/pvp_honor_season2.ts): appended per the
  // append-only page table; it files under the Conquerors shelf by its shelf id.
  {
    id: 'conquerors_vanguard_gallery',
    shelf: 'conquerors',
    name: 'Vanguard Gallery',
    desc: 'The Warfare Season 2 spec sets and weapons, bought with honor.',
    clearSource: { kind: 'none' },
    // Class-personal stock (each set is class-locked and the shop lists only the
    // viewer's own class), so no single character can fill it: outside both
    // completion pairs, the Riftbound precedent, so the Conquerors capstone never
    // needs a character of every class.
    excludeFromCompletion: 'personal',
    relics: items(...VANGUARD_GALLERY_ITEM_IDS.map((id) => [id, VANGUARD_SOURCE_HINTS] as const)),
  },
]);

/** Append-only page order (table order). */
export const RELIQUARY_PAGE_ORDER: readonly string[] = RELIQUARY_PAGES.map((p) => p.id);

/** Stable id -> page def. */
export const RELIQUARY_PAGES_BY_ID: Readonly<Record<string, ReliquaryPageDef>> = Object.fromEntries(
  RELIQUARY_PAGES.map((p) => [p.id, p]),
);

/** Item id -> page ids that list it (multi-page fill is intentional). */
export const RELIQUARY_ITEM_TO_PAGES: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const page of RELIQUARY_PAGES) {
    for (const relic of page.relics) {
      if (relic.kind !== 'item') continue;
      const list = map.get(relic.itemId);
      if (list) list.push(page.id);
      else map.set(relic.itemId, [page.id]);
    }
  }
  return map;
})();

/** Authored mark ids that are Reliquary trophies (profession marks, etc.). */
export const RELIQUARY_MARK_IDS: ReadonlySet<string> = (() => {
  const set = new Set<string>();
  for (const page of RELIQUARY_PAGES) {
    for (const relic of page.relics) {
      if (relic.kind === 'mark') set.add(relic.markId);
    }
  }
  return set;
})();

/** Mark id -> page ids that list it (multi-page fill is intentional). */
export const RELIQUARY_MARK_TO_PAGES: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const page of RELIQUARY_PAGES) {
    for (const relic of page.relics) {
      if (relic.kind !== 'mark') continue;
      const list = map.get(relic.markId);
      if (list) list.push(page.id);
      else map.set(relic.markId, [page.id]);
    }
  }
  return map;
})();

export function isCataloguedRelicItem(itemId: string): boolean {
  return RELIQUARY_ITEM_TO_PAGES.has(itemId);
}

/** True when markId is an authored Reliquary trophy mark. */
export function isCataloguedRelicMark(markId: string): boolean {
  return RELIQUARY_MARK_IDS.has(markId);
}

/** Shared frozen empty answer, so the no-source arm never allocates and never
 *  gets mutated by a caller that mistook it for its own array. The
 *  hint-bearing arms DO allocate a fresh frozen wrapper per call, which is
 *  immaterial on this cold rebuild path. */
const NO_SOURCE_HINTS: readonly ReliquarySourceHint[] = Object.freeze([]);

/**
 * The source hints a relic answers with on a given page: its OWN hints, else
 * the page default as a one-element list, else the empty list. The empty list
 * is a real answer ("content names no source"), not a missing value the caller
 * should paper over with prose.
 *
 * A relic's own hints win WHOLESALE over the page default: they are never
 * merged. A page default says "unless a relic knows better", and a relic that
 * lists its doors knows better about all of them, so folding the default back
 * in could only append a route the authoring deliberately left out.
 *
 * THE one implementation of that precedence: every production caller, the
 * client view included, goes through here rather than re-spelling
 * `?? sourceDefault` (tests may re-spell it deliberately as an independent
 * oracle).
 *
 * Takes the page DEF, not a page id. The same relic sits on two pages (a set
 * member on both its boss page and its set page), so the page has to come from
 * the caller either way, and a def closes the hole an id lookup would open: a
 * synthetic page reusing a live id would otherwise silently inherit the live
 * catalog row's default instead of its own.
 */
export function reliquaryRelicSource(
  page: ReliquaryPageDef | undefined,
  relic: ReliquaryRelicDef,
): readonly ReliquarySourceHint[] {
  const own = relic.source;
  // `in` rather than Array.isArray: it narrows the readonly-array arm without
  // the any[] widening Array.isArray brings to a readonly union.
  //
  // For CATALOG-BUILT relics every arm answers a FROZEN list of FROZEN hints:
  // the list arm is the catalog's own array (frozen at construction in
  // withSource), the two wrapper arms freeze their fresh one-element list so a
  // caller cannot learn to mutate the answer on the cheap arms and then
  // corrupt the shared one, and the hint objects themselves are frozen by the
  // hint() constructor. A synthetic def handed an inline array answers that
  // exact array as-is; callers own the mutability of their own synthetics.
  if (own !== undefined) return 'sourceKind' in own ? Object.freeze([own]) : own;
  const fallback = page?.sourceDefault;
  return fallback ? Object.freeze([fallback]) : NO_SOURCE_HINTS;
}
