// The Book of Deeds evaluator: the deterministic core of the achievements
// system, a system module behind the SimContext seam (the quest_credit.ts
// shape: pure functions, zero rng, state on Sim/PlayerMeta).
//
// Responsibilities:
// - The persisted per-character deed surface: `PlayerMeta.deedsEarned`,
//   `PlayerMeta.deedStats` (lifetime counters + the itemsDiscovered/visited
//   mark sets + dungeonClears), the two selected cosmetics (`activeTitle` and
//   `activeBorder`, each a deed id), and the incrementally maintained
//   `renown` sum.
// - The generic trigger evaluator (`updateDeeds`), run at the very end of the
//   tick tail over dirty players only, and once per player on world join with
//   `retro: true` so veterans get credit for state they verifiably already
//   hold. It draws ZERO rng, so its placement cannot fork the draw order.
// - The bespoke site helpers the gameplay modules call for `manual` deeds
//   (encounter mechanical/perfection/restriction/speed tasks, Vale Cup and
//   Fiesta moments, hidden delights) plus the per-attempt encounter tracking
//   those tasks need (`DeedRuntime`, session-only state on Sim).
//
// Determinism: every function here is a pure state transition over the live
// meta/entity references (the refactor's immutability waiver) plus ctx.emit.
// No Rng, no wall clock; the only time read is the sim clock (ctx.time /
// ctx.tickCount) and the host-supplied ctx.utcDay earn stamp.
//
// src/sim-pure: imports only sibling sim modules and the content tables (no
// render/ui/game/net/DOM/Three, no Math.random/Date.now), so it runs unchanged
// in Node, the browser, and the headless RL env.

import { recordAccountDeed, selfEarner } from './account_ledger';
import { grantBuddy } from './buddies';
import { BUDDY_DEED_REWARDS } from './content/buddy_sources';
import { DEED_ORDER, DEEDS, DEEDS_ERA } from './content/deeds';
import { ENDLESS_MILESTONES } from './content/delves/escalation';
import { FARM_CROP_IDS } from './content/farm_crops';
import { GOURDLIGHT_THATCHGRIN_MARK } from './content/gourdlight_eve_deeds';
import { THATCHGRIN_ID } from './content/gourdlight_eve_scarecrow';
import { GATHERING_PROFESSION_IDS } from './content/professions';
import { REFERRAL_TITLE } from './content/referral_rewards';
import { pointsSpent } from './content/talents';
import { ITEMS, MOBS, zoneAt } from './data';
import { canWearDevBadgeTitle, devBadgeTitleTier } from './dev_badge_titles';
import { onKillForGuildContracts } from './guild_contracts';
import { MUSTER_PIKE_MAX_LEVEL } from './lance_balance_core';
import { LAUNCH_PAPERDOLL_SLOTS } from './launch_paperdoll_slots';
import { emitReferralBossEvidence } from './referral_evidence';
import { ownsReferralTitle } from './referral_rewards';
import {
  accountReliquaryOwnership,
  isHorizonsTitleDeed,
  maybeSyncCuratorRankDeeds,
  noteReliquaryMark,
  onItemDiscovered as onReliquaryItemDiscovered,
  syncCuratorRankDeeds,
  syncIlluminatedPages,
  syncReliquaryCompletionDeeds,
  syncReliquaryMarksFromVisited,
} from './reliquary';
import { RESURRECTION_SICKNESS_ID } from './resurrection';
import type { ArenaMatch, InstanceSlot, PlayerMeta } from './sim';
import type { SimContext } from './sim_context';
import {
  type DamageEventKind,
  DEED_STAT_KEYS,
  type DeedFlagId,
  type DeedMeterId,
  type DeedStatKey,
  type DeedStats,
  type DeedTrigger,
  dist2d,
  type Entity,
  type EquipSlot,
  type ItemDef,
  MAX_LEVEL,
  NYTHRAXIS_ROOM_RADIUS,
} from './types';
import { onDungeonClearedForWeeklyQuests } from './weekly_quests';

// ---------------------------------------------------------------------------
// Pinned site data. These literals are deliberately NOT read live from the
// content tables where a deed's requirement must never grow with content
// (the score-never-decreases rule); the content-integrity test cross-checks
// every id against the real tables instead.
// ---------------------------------------------------------------------------

// The five lifetime-XP milestone deeds that absorbed the legacy cosmetic
// milestone system. Granting one dual-writes the legacy unlockedMilestones id
// for one release (forward-only rollout insurance); loading unions the legacy
// set back into deedsEarned.
export const MILESTONE_DEED_TO_LEGACY: Record<string, string> = {
  prog_veteran: 'veteran',
  prog_champion: 'champion',
  prog_paragon: 'paragon',
  prog_mythic: 'mythic',
  prog_eternal: 'eternal',
};
const LEGACY_MILESTONE_TO_DEED: Record<string, string> = Object.fromEntries(
  Object.entries(MILESTONE_DEED_TO_LEGACY).map(([deed, legacy]) => [legacy, deed]),
);

// Quests whose collect objective can ONLY be satisfied through the ground
// pickup path: the item is a ground-object spawn (a sparkle) with no mob
// loot, vendor, trade, mail, or market source, so the quest sitting in
// questsDone proves at least one successful pickup happened before the
// groundObjectsLooted counter existed. Interact-objective quests (the Royal
// Graves, the crypt ritual circle) and the crypt relic chain are deliberately
// absent: those interaction routes return before the counter bump, so they
// prove nothing about it. PINNED like the sibling literals; the
// content-integrity test re-derives this exact set from the live tables.
export const GROUND_PICKUP_PROVING_QUESTS: readonly string[] = [
  'q_supplies',
  'q_whispers',
  'q_names_of_the_dead',
  'q_gravecallers_trail',
  'q_fenbridge_muster',
  'q_fen_supplies',
  'q_drowned_censers',
  'q_bastion_door',
  'q_aldrics_fallen_star',
  'q_highwatch_summons',
  'q_ogre_totems',
  'q_wyrm_sigils',
  'q_sanctum_gate',
  'q_glimmermere_light',
];

// The highest level any giantslayer-creditable mob can ever spawn at: S-rank
// rift floors now hold a flat level 23 (rift/ranks.ts RIFT_MAX_MOB_LEVEL),
// heroic instances pin every mob to 22 (content/dungeon_difficulty.ts), and
// nothing else exceeds the player cap itself (dummies, the world boss, and
// owned pets are excluded from the killing-blow credit). cmb_giantslayer needs
// a blow five levels up, so past this ceiling minus five (23 - 5 = 18) the
// deed is permanently out of reach; a capped player (20) is at level 20 which
// is above 18, so the deed IS permanently stranded in rifts for capped
// characters and the retro auto-heal DOES fire. Giantslayer is no longer
// earnable inside S-rank rifts (maintainer-accepted in v0.23.0 rank retune).
// PINNED: shipping a higher-level creditable mob is a conscious re-decision of
// the stranded threshold (the content-integrity test cross-checks the ceiling
// against the real tables).
export const MAX_CREDITABLE_MOB_LEVEL = 23;

// How many recent unlock ids the IWorldDeeds.deedsRecent() read returns, on
// every host: the Sim serves its live grant order, the online client fetches
// the same count from the server's character_deeds record. Slightly above the
// Book's 5-slot recent strip so the view core keeps spares after it dedups
// the session-fresh unlocks against the fetched order.
export const DEEDS_RECENT_CAP = 8;

// Dungeon final bosses whose kill credit bumps deedStats.dungeonClears (keys
// '<dungeonId>' and '<dungeonId>:heroic') and the dungeonFinalBossKills
// counter. PINNED as of v1: a future dungeon's boss gets a new deed; this
// list never grows an earned requirement.
export const FINAL_BOSS_DUNGEONS: Record<string, string> = {
  morthen: 'hollow_crypt',
  vael_the_mistcaller: 'sunken_bastion',
  ysolei: 'drowned_temple',
  korzul_the_gravewyrm: 'gravewyrm_sanctum',
  nythraxis_scourge_of_thornpeak: 'nythraxis_boss_arena',
  // Without this entry Zulgar kills write no dungeonClears record, so the
  // dgn_wildheart_basin deed pair ships permanently unearnable (0/1 forever).
  wildheart_high_priest: 'wildheart_basin',
  // The Crucible of the Last Spring raid credits per boss room: each raid
  // room is its own dungeon id, and each boss dies through the generic
  // kill-credit path (no bespoke lockout roster yet; the launch pass owns
  // that), so the eligible snapshot (downed members included) is the
  // recipient set, the wildheart precedent.
  ignivar_herald_of_the_last_flame: 'ignivar_raid_arena',
  varkhul_forgefather_of_the_last_flame: 'ignivar_inner_crucible',
};

// Perfection tasks: zero player deaths inside the boss's heroic instance
// while the boss is engaged. Tainted by onPlayerDeathForDeeds; the window
// re-arms on evade/reset/respawn (resetDeedEncounter).
export const FLAWLESS_TASKS: Record<string, string> = {
  morthen: 'dgn_morthen_flawless',
  ysolei: 'dgn_ysolei_flawless',
  korzul_the_gravewyrm: 'dgn_korzul_flawless',
  nythraxis_scourge_of_thornpeak: 'dgn_nythraxis_deathless',
  varkhul_forgefather_of_the_last_flame: 'dgn_varkhul_flawless',
};

// Kill-order tasks: at boss death, every add it summoned this attempt is dead.
export const ADD_TASKS: Record<string, string> = {
  vael_the_mistcaller: 'dgn_vael_thralls',
  ysolei: 'dgn_ysolei_moonspawn',
  grand_necromancer_velkhar: 'dgn_velkhar_bonewalkers',
  deacon_varric: 'dlv_varric_ringers',
};

// Positioning tasks tainted when the boss's signature splash strikes a player
// other than its current target (Olen's Reaping Arc cleave; Nythraxis's
// Gravebreaker frontal arc). One taint flag per boss attempt.
export const SPLASH_TASKS: Record<string, string> = {
  knight_commander_olen: 'dgn_olen_arc',
  nythraxis_scourge_of_thornpeak: 'dgn_nythraxis_gravebreaker',
};

// Footwork task: no Tolling Bell contact lands on any player this attempt.
const BELL_TASKS: Record<string, string> = {
  sister_nhalia_drowned_canticle: 'dlv_nhalia_bells',
};

// Roster-restriction task: at most 3 unique players field the attempt, counted
// as the union of the boss's damager set (pet damage credits the owner) and
// the recipient envelope at the kill, so a present healer or taunt-only tank
// counts against the cap too.
const TRIO_TASKS: Record<string, string> = {
  morthen: 'dgn_morthen_trio',
};

// Templates whose encounters need per-attempt tracking at the damage site.
const PARTICIPANT_TRACKED = new Set(Object.keys(TRIO_TASKS));

// Bosses whose encounter tasks span a room wider than the generic 120x250
// instance band: the death taint and the task recipients use the boss's own
// room radius around its spawn (the same contract the encounter uses for
// targeting, wipes, and kill credit), never the band.
const ENCOUNTER_ROOM_RADIUS: Record<string, number> = {
  nythraxis_scourge_of_thornpeak: NYTHRAXIS_ROOM_RADIUS,
};

const THUNZHARR_ID = 'thunzharr_waking_peak';
const BALGATH_ID = 'balgath_cyclops';
const WOLF_PACK_TEMPLATE = 'forest_wolf';
const BOG_BLOAT_TEMPLATE = 'bog_bloat';
const MENDER_TEMPLATE = 'gravecaller_mender';
const MENDER_WARD_TEMPLATES = ['gravecaller_cultist', 'gravecaller_summoner'];
// Grave Mending radius (zone2 content); the kill-order deed checks it.
const MENDER_WARD_RADIUS = 14;
// Rolling window for chr_vale_packbreaker: three forest_wolf kill credits by
// the same player within 10 seconds.
const WOLF_WINDOW_SECONDS = 10;
const WOLF_WINDOW_KILLS = 3;
// chr_marsh_unburst: clean bog_bloat kills needed (accumulating, no reset).
// dgn_sanctum_speed: kill Korzul within this many seconds of the party
// claiming the Gravewyrm Sanctum instance. CALIBRATE: the 15-minute figure is
// the design placeholder; retune against live pull timings before a wider
// audience sees it.
const SANCTUM_SPEED_SECONDS = 15 * 60;
const SANCTUM_SPEED_BOSS = 'korzul_the_gravewyrm';
const SANCTUM_SPEED_DEED = 'dgn_sanctum_speed';

// The named overworld terrors whose kill credit feeds a 'slain:<templateId>'
// visited mark (the chr_*_rares deeds). Pinned so the visited set stays
// bounded by construction; every live rare CAMPS mob belongs here UNLESS it
// already has an alternate credit path (the content-integrity test in
// tests/deeds_content.test.ts cross-checks the exact set against CAMPS/MOBS,
// with sethrael_palecoil as the one documented exception: its kill is
// required by q_palecoil, which already feeds prog_mere_at_rest).
export const RARE_SLAIN_TEMPLATES = new Set([
  'old_greyjaw',
  'mogger',
  'grix_the_tunnelking',
  'captain_verlan',
  'wraithbinder_maldrec',
  'mirejaw_the_ravenous',
  'sloomtooth_the_drowned',
  'sister_nhalia',
  'grubjaw',
  'ironvein_foreman',
  'brutok_skullsmasher',
  'voskar_emberwing',
  'marrowlord_varkas',
  'old_cragmaw',
  'shardlord_kazzix',
  'gleamstag',
  'old_marrowshell',
  'aurelhorn',
  // The Drakelands dragonkin brood rework (v0.35): the four standing
  // broodlords (rare-flagged camp elites). Cindraleth's deed rides her kill
  // QUEST trigger instead of a slain mark, so the shipped boss template
  // needs no rare flag.
  'drakemaw_broodlord',
]);

// Zone fishing catches that count as "a fish" for the chr_ first-cast deeds
// (weeds and empty hooks do not count). Pinned to the authored tables.
// Exported for the new-zone checklist (tests/professions_zone_rollout.test.ts):
// a complete zone's first-cast deed is only earnable if a row here writes its
// fish:<zone> mark, so the checklist sweeps this table too.
// THE THREE HIGH-BAND CATCHES JOIN EVERY ROW (masterwrought Phase 11i), and
// the verdict is written here rather than left implicit. They are uniform
// across zones by construction (each sits in every zone's cell for its band at
// the same weight), so every water that draws a real table or the Vale fallback
// can land all three. Leaving them out would make the first-catch deed marks
// silently incomplete for exactly the zones the new bands are authored against,
// which is the harder bug to find later; the deeds_content guard intersects
// each row against the tables its zone ACTUALLY draws, so an unearned row would
// red there instead of sitting dormant.
export const ZONE_FISH: Record<string, readonly string[]> = {
  eastbrook_vale: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  mirefen_marsh: [
    'raw_marsh_pike',
    'raw_bog_eel',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  thornpeak_heights: [
    'raw_frostgill_trout',
    'raw_stonescale_carp',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  // The three bottom-map zones (the phase 20 chronicle pairs, Q26): their
  // waters draw the Vale FALLBACK tables until the zone-4 pass authors real
  // ones (professions/fishing.ts, bandTables[zoneId] ?? eastbrook_vale), so
  // the rows list the fallback's own fish and the deeds_content guard
  // intersects them against the tables each zone ACTUALLY draws.
  willowfen: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  galecrest: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  farshore_isle: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  // The remaining starter-tier zones (content/deeds.ts extends the same
  // chronicle pair to them; drakelands skipped, see the comment there) draw
  // the same Vale fallback table, so their rows list the same fish.
  frostveil: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  amberfall: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  nightbloom: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  wraithwood: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  palmreach: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
  evergarden: [
    'raw_mirror_trout',
    'raw_river_perch',
    'glimmerfin_koi',
    'raw_deepbarb_catfish',
    'raw_hollowgill_sturgeon',
    'raw_stillmere_salmon',
  ],
};

// Farming hub zones whose beds feed the chr_ first-harvest chronicle deeds:
// harvesting a SURVIVING crop from a bed in a listed zone writes its
// farm:<zone> mark (professions/farming.ts harvestCrop via the
// onCropHarvestedForDeeds hook below). ANY crop counts on purpose: plantCrop
// carries no bed-tier gate (probed live in the celebrations phase), so every
// hub's chronicle is earnable today with vendor-stocked low-tier seeds; the
// high-tier crop gates never constrain these marks. Exported for the
// new-zone checklist like ZONE_FISH above: a future farm patch zone earns its
// chronicle only when a row lands here, and tests/deeds_content.test.ts pins
// this list against the authored FARM_PATCHES zones from both directions.
export const FARM_CHRONICLE_ZONES: readonly string[] = [
  'eastbrook_vale',
  'mirefen_marsh',
  'thornpeak_heights',
  'evergarden',
];

// The three Chronicler NPCs (interaction-only). Talking to one feeds an
// 'npc:<templateId>' visited mark; Saul additionally drives the
// consecutive-talk counter behind hid_saul_footnote.
export const CHRONICLER_TEMPLATE_IDS = [
  'chronicler_saul',
  'chronicler_osric_fenn',
  'chronicler_edda_hartwell',
] as const;
const SAUL_TEMPLATE_ID = 'chronicler_saul';
const SAUL_TALKS_REQUIRED = 9;

// How close (yards) a POI sweep counts a visit, and the witness radius for
// chr_peaks_waking_witness (inside interest scope, pinned literal).
// Exported for the placement suite's mirror-lake standability arm, which used
// to carry its own copy of this number and could drift silently.
// 24, not a rounder number: within a zone a single-zone all-poi 'visits' deed
// draws from (today: Wayfarer of the Vale/Marsh/Heights), the tightest
// as-authored gap between two of its named places is Eastbrook Vale's
// eastbrook<->reliquary_hill pair at ~49.2yd. A visit radius has to stay
// under half of that or two distinct places on the same checklist could both
// grant from one spot; 24 is the most forgiving value that still clears it
// with margin, and tests/deeds.test.ts (POI_VISIT_RADIUS describe block)
// pins every such zone's tightest gap against it, so a content edit that
// narrows one can't silently break this. A cross-zone deed (The Long Road
// North) is exempt: a player occupies exactly one zone at a time, so two of
// its marks can never be satisfied from the same spot regardless of radius.
// Zones with no all-poi wayfarer deed (e.g. Veiled Hollow) sit closer than
// this in places, which is harmless today since nothing reads two of their
// poi marks together; the pinned test would catch it the day that changes.
export const POI_VISIT_RADIUS = 24;
const THUNZHARR_WITNESS_RADIUS = 100;

// ---------------------------------------------------------------------------
// Persisted state helpers
// ---------------------------------------------------------------------------

export function freshDeedStats(): DeedStats {
  const counters = {} as Record<DeedStatKey, number>;
  for (const k of DEED_STAT_KEYS) counters[k] = 0;
  return { counters, itemsDiscovered: new Set(), visited: new Set(), dungeonClears: {} };
}

// Serialized shape (CharacterState.deedStats). Only non-zero counters and
// non-empty sets are written, and set members are sorted, so an untouched
// subsystem never churns a save and equal states serialize byte-equal.
export interface SavedDeedStats {
  counters?: Partial<Record<DeedStatKey, number>>;
  itemsDiscovered?: string[];
  visited?: string[];
  dungeonClears?: Record<string, number>;
}

export function serializeDeedStats(stats: DeedStats): SavedDeedStats | undefined {
  const counters: Partial<Record<DeedStatKey, number>> = {};
  let anyCounter = false;
  for (const k of DEED_STAT_KEYS) {
    if (stats.counters[k] > 0) {
      counters[k] = stats.counters[k];
      anyCounter = true;
    }
  }
  const out: SavedDeedStats = {};
  if (anyCounter) out.counters = counters;
  if (stats.itemsDiscovered.size > 0) out.itemsDiscovered = [...stats.itemsDiscovered].sort();
  if (stats.visited.size > 0) out.visited = [...stats.visited].sort();
  const clearKeys = Object.keys(stats.dungeonClears).sort();
  if (clearKeys.length > 0) {
    const clears: Record<string, number> = {};
    for (const k of clearKeys) clears[k] = stats.dungeonClears[k];
    out.dungeonClears = clears;
  }
  return anyCounter || out.itemsDiscovered || out.visited || out.dungeonClears ? out : undefined;
}

/** The sparse CharacterState fragment for one save (the sim.ts
 *  serializeCharacter shape every optional field follows): absent when
 *  serializeDeedStats has nothing to write. */
export function deedStatsSaveFragment(stats: DeedStats): { deedStats?: SavedDeedStats } {
  const deedStats = serializeDeedStats(stats);
  return deedStats ? { deedStats } : {};
}

export function restoreDeedStats(saved: SavedDeedStats | undefined): DeedStats {
  const stats = freshDeedStats();
  if (!saved) return stats;
  if (saved.counters) {
    for (const k of DEED_STAT_KEYS) {
      const v = saved.counters[k];
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) stats.counters[k] = Math.floor(v);
    }
  }
  // Bounded on load like the write sites: only real item ids enter
  // itemsDiscovered, and only marks in an AUTHORED NAMESPACE enter visited.
  // Precise about which half that bounds, corrected at the Phase 11e QA: the
  // itemsDiscovered arm really is bounded, because ITEMS is a closed table.
  // The visited arm validates the PREFIX only, so the suffix after the colon
  // is unbounded and a hand-edited save CAN grow that set. Harmless today (the
  // visits evaluator counts only a deed's own authored markIds, so an invented
  // mark satisfies nothing), and pre-existing for every namespace, but the old
  // "cannot grow either set unboundedly" overstated it.
  //
  // The id gate on itemsDiscovered is also a ROLLBACK arm, and it is the one
  // the Phase 11e deploy note first missed: a build whose ITEMS lacks an id
  // DROPS it here and the next autosave writes the reduced set back.
  // hasOwn for the same reason as markItemDiscovered: a prototype-named id in
  // a tampered save indexes an inherited value and must not restore as real.
  for (const id of saved.itemsDiscovered ?? [])
    if (Object.hasOwn(ITEMS, id)) stats.itemsDiscovered.add(id);
  for (const mark of saved.visited ?? []) {
    if (typeof mark !== 'string') continue;
    const ns = mark.slice(0, mark.indexOf(':'));
    if ((VISITED_MARK_NAMESPACES as readonly string[]).includes(ns)) stats.visited.add(mark);
  }
  for (const [k, v] of Object.entries(saved.dungeonClears ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0)
      stats.dungeonClears[k] = Math.floor(v);
  }
  return stats;
}

// ---------------------------------------------------------------------------
// Session runtime (state on Sim, exposed as a live primitive view on the
// seam). Everything here is per-attempt or per-match bookkeeping for manual
// deeds; nothing persists.
// ---------------------------------------------------------------------------

export interface DeedEncounterState {
  // Character keys (deedCharKey; pet damage resolves to the owner) of every
  // player who fielded this attempt: damagers, plus engaged non-damagers folded
  // in by the death scan and the 1 Hz sweep. Keyed on the stable character id so
  // a mid-fight relog counts once (not two pids) and a departed member persists.
  participants: Set<number>;
  // A player died inside the boss's instance while it was engaged.
  deathTainted: boolean;
  // The boss's signature splash struck a non-target player (SPLASH_TASKS).
  splashTainted: boolean;
  // A Deathless Rage cast resolved uninterrupted (Nythraxis wardens task).
  rageResolved: boolean;
  // A Tolling Bell contact landed on a player (Nhalia bells task).
  bellTainted: boolean;
  // Live entity ids of every add this boss summoned this attempt.
  addIds: number[];
  // Adds whose body lies dead but that are not destroyed yet (Velkhar's
  // Unquenched Bonewalkers, sunk and waiting to rise): the kill-order task
  // fails while any is pending.
  pendingAddIds?: Set<number>;
  // World boss only: character keys (deedCharKey) of contributors who died
  // between joining the roster and the kill (cmb_thunzharr_unbroken is personal,
  // not raid-wide). Keyed by character so a relog cannot launder the death.
  diedKeys: Set<number>;
}

export interface DeedRuntime {
  // Per-attempt encounter tracking, keyed by boss entity id. Cleared when the
  // boss dies (consumed), evades home, or respawns.
  encounters: Map<number, DeedEncounterState>;
  // pid -> recent forest_wolf kill-credit times (chr_vale_packbreaker).
  wolfKills: Map<number, number[]>;
  // pid -> consecutive Saul talks with no other NPC in between (session-scoped
  // by design: resets on logout).
  saulTalks: Map<number, number>;
  // bog_bloat corpse entity id -> credited pid, resolved when the delayed
  // death-throes blast fires (chr_marsh_unburst counts blast-clean kills).
  bloatPending: Map<number, number>;
  // Entity ids of gravecaller_mender mobs whose kill-order is already broken:
  // a cultist they still tend was slain first, so a later kill of that mender
  // must NOT grant chr_marsh_hush_the_mending (the deed requires slaying the
  // mender BEFORE any of its cultists). Consumed on a credited mender kill
  // (onMobKillCreditForDeeds), cleared on the in-place respawn (clearMenderTaint)
  // and on despawn (dropEntityFromRoster); an evade reset deliberately keeps it.
  menderTainted: Set<number>;
  // Vale Cup per-match personal-outcome memory (match id keyed; practices can
  // run beside the public match). Cleared when the match ends.
  cupTouched: Map<number, Set<number>>;
  cupGoals: Map<number, Map<number, number>>;
}

export function createDeedRuntime(): DeedRuntime {
  return {
    encounters: new Map(),
    wolfKills: new Map(),
    saulTalks: new Map(),
    bloatPending: new Map(),
    menderTainted: new Set(),
    cupTouched: new Map(),
    cupGoals: new Map(),
  };
}

/** A rename-proof, relog-proof owner key for a character: the stable database
 *  character id on the server, falling back to the transient entity pid offline
 *  and in tests (which mint no characterId). Encounter restriction bookkeeping
 *  keys on this so a relog (which mints a NEW pid for the same character) can
 *  neither launder a death nor slip past the roster cap. */
function deedCharKey(meta: PlayerMeta): number {
  return meta.characterId ?? meta.entityId;
}

/** Resolve a hate-table / damage entity id (a player or its controlled pet) to
 *  its owning character key, or null when it maps to no live player meta. */
function deedCharKeyForEntityId(ctx: SimContext, entityId: number): number | null {
  const ent = ctx.entities.get(entityId);
  const pid = ent ? (ent.kind === 'player' ? ent.id : ent.ownerId) : entityId;
  if (pid === null) return null;
  const meta = ctx.players.get(pid);
  return meta ? deedCharKey(meta) : null;
}

function ensureEncounter(ctx: SimContext, bossId: number): DeedEncounterState {
  let st = ctx.deedRuntime.encounters.get(bossId);
  if (!st) {
    st = {
      participants: new Set(),
      deathTainted: false,
      splashTainted: false,
      rageResolved: false,
      bellTainted: false,
      addIds: [],
      diedKeys: new Set(),
    };
    ctx.deedRuntime.encounters.set(bossId, st);
  }
  return st;
}

/** Re-arm a boss's attempt window. Called from the evade-arrival reset and
 *  the corpse respawn (the two ways an attempt ends without a kill). */
export function resetDeedEncounter(ctx: SimContext, mob: Entity): void {
  ctx.deedRuntime.encounters.delete(mob.id);
  ctx.deedRuntime.bloatPending.delete(mob.id);
}

/** Drop a mender's kill-order taint. Called from respawnMob, which REUSES the
 *  entity id: a taint left by an UNCREDITED death (untapped, or a non-player
 *  kill, so the credited-kill consumption in onMobKillCreditForDeeds never ran)
 *  must not deny the fresh spawn. Deliberately NOT folded into resetDeedEncounter:
 *  that also fires on evade-arrival, where the taint persists by design (kiting
 *  a tainted mender until it evades must not launder the broken order). */
export function clearMenderTaint(ctx: SimContext, entityId: number): void {
  ctx.deedRuntime.menderTainted.delete(entityId);
}

/** Session cleanup when a player leaves the world (server-side long-run
 *  hygiene; the per-pid session maps must not grow across logins). */
export function dropDeedSessionState(ctx: SimContext, pid: number): void {
  ctx.deedDirtyPids.delete(pid);
  ctx.deedDirtyKeys.delete(pid);
  ctx.deedRuntime.wolfKills.delete(pid);
  ctx.deedRuntime.saulTalks.delete(pid);
}

// ---------------------------------------------------------------------------
// The seam callbacks (bound in buildSimContext)
// ---------------------------------------------------------------------------

// Keyed dirty marks. Every mark names WHICH trigger input changed so the
// tick-tail evaluator re-checks only the deeds reading that input (a damage
// tick re-checks the damage deeds, never all ~150 predicates). The generic
// markDeedsDirty stays the catch-all FULL pass: sites that mutate mixed or
// unindexed inputs (quest turn-in, level, talents, and similar) keep using
// it, and it always subsumes narrow keys marked earlier in the tick. A dirty
// pid with NO ctx.deedDirtyKeys entry also takes a full pass, so any direct
// deedDirtyPids.add stays correct by construction.

// Interned per-stat keys: the damage path marks one of these per instance,
// so the key strings are built once, never per call.
const STAT_DIRTY_KEYS = Object.fromEntries(DEED_STAT_KEYS.map((k) => [k, `stat:${k}`])) as Record<
  DeedStatKey,
  string
>;

export function markDeedsDirty(ctx: SimContext, pid: number): void {
  ctx.deedDirtyPids.add(pid);
  // A full pass subsumes any narrow keys marked earlier this tick.
  ctx.deedDirtyKeys.delete(pid);
}

/** Narrow mark: re-check only `key`'s subscribers at the tail. Never
 *  downgrades a full-pass mark (a dirty pid without a keys entry). */
function markDeedDirtyKey(ctx: SimContext, pid: number, key: string): void {
  const keys = ctx.deedDirtyKeys.get(pid);
  if (keys) {
    keys.add(key);
    return;
  }
  if (ctx.deedDirtyPids.has(pid)) return; // already marked for a full pass
  ctx.deedDirtyPids.add(pid);
  ctx.deedDirtyKeys.set(pid, new Set([key]));
}

export function bumpDeedStat(
  ctx: SimContext,
  meta: PlayerMeta,
  stat: DeedStatKey,
  delta: number,
): void {
  if (!(delta > 0)) return;
  meta.deedStats.counters[stat] += delta;
  markDeedDirtyKey(ctx, meta.entityId, STAT_DIRTY_KEYS[stat]);
}

/** Record an item id as discovered (first time it ever enters possession).
 *  Also feeds the quality-first marks; `rolledQuality` carries an instance's
 *  rolled quality (gathered rares) which beats the static def quality.
 *  `opts.retro` is set ONLY by the join-time seed pass (seedItemDiscovery):
 *  it makes the Reliquary fill silent and flags the events it emits, so a
 *  veteran's first login after a rollout never reads as a live find. Every
 *  live acquisition site omits it.
 *
 *  `opts.movement` is the inventory hub's matching flag for a grant that
 *  relocated a copy somebody already held (trade, mail, market, a re-mint).
 *  DISCOVERY IS UNAFFECTED by it, deliberately: seeing a relic for the first
 *  time across a trade window still discovers it and still fills its catalog
 *  slot. It rides here only so the Reliquary's first-find stamp can tell "you
 *  found this on clear N" from "this arrived from somewhere", which is a claim
 *  about provenance rather than about ownership. */
export function markItemDiscovered(
  ctx: SimContext,
  meta: PlayerMeta,
  itemId: string,
  rolledQuality?: string,
  opts?: Readonly<{ retro?: boolean; movement?: boolean }>,
): void {
  // A heroic instance drops the generated heroic_<base> variant in place of
  // the base item (same display name, same set membership); collection deeds
  // key on the BASE ids, so a variant discovery credits its base too, even
  // when the variant itself is already known (the join-time seed funnels
  // through here, retro-crediting held variants). Bases are never variants
  // themselves, so the walk visits at most two ids; the depth cap only
  // guards against a malformed def cycle ever landing in content.
  // A `relicOf` tier (a Tarnished or Sovereign hoard piece) credits the piece it
  // is a tier of the same way, with one difference: its QUALITY is its own. A
  // rare Tarnished copy must never mark the epic its plain tier is.
  let id: string | undefined = itemId;
  let viaTier = false;
  for (let depth = 0; id !== undefined && depth < 3; depth++) {
    // Annotated: indexing by the reassigned `id` would otherwise circularly
    // infer through def.heroicOf (TS7022).
    // hasOwn, not truthiness: ITEMS carries Object.prototype, so a tampered
    // container key like '__proto__' or 'toString' indexes an inherited value
    // and would otherwise enter the PERSISTED discovery ledger as a real id.
    const def: ItemDef | undefined = Object.hasOwn(ITEMS, id) ? ITEMS[id] : undefined;
    if (!def) return; // bounded by construction: only real item ids enter the set
    if (!meta.deedStats.itemsDiscovered.has(id)) {
      meta.deedStats.itemsDiscovered.add(id);
      markDeedDirtyKey(ctx, meta.entityId, 'items');
      // Reliquary sparse first-find + capped recent for catalogued relics only.
      // Rides the same first-obtain hub (including buyback); never dual-writes
      // discovery and never forces saveCharacter (30s autosave / leave).
      onReliquaryItemDiscovered(ctx, meta, id, opts);
    }
    const quality = (id === itemId ? rolledQuality : undefined) ?? def.quality;
    if (!viaTier && (quality === 'rare' || quality === 'epic' || quality === 'legendary')) {
      markVisited(ctx, meta, `quality:${quality}`);
    }
    viaTier = def.heroicOf === undefined && def.relicOf !== undefined;
    id = def.heroicOf ?? def.relicOf;
  }
}

export function markVisited(ctx: SimContext, meta: PlayerMeta, markId: string): void {
  if (meta.deedStats.visited.has(markId)) return;
  meta.deedStats.visited.add(markId);
  markDeedDirtyKey(ctx, meta.entityId, 'visited');
}

/** Idempotent grant, the one path every unlock takes (evaluator and manual
 *  sites alike). Stamps the host utcDay, maintains renown incrementally,
 *  dual-writes the legacy milestone set, bumps wireRev, and emits the
 *  id-based deedUnlocked event. */
export function grantDeed(
  ctx: SimContext,
  meta: PlayerMeta,
  deedId: string,
  opts?: Readonly<{ retro?: boolean }>,
): boolean {
  // DEEDS is a plain object, so a bare index resolves a prototype key
  // ('__proto__', 'constructor') to a truthy Object.prototype member that
  // sails past `!def`. Unlike the cosmetic setters, this path has no later
  // reward-kind gate to catch it: an unguarded hit would run `renown +=
  // undefined` (NaN, and it feeds the SQL sort index) and add a non-string
  // legacy value to unlockedMilestones. Guard at the source.
  if (!Object.hasOwn(DEEDS, deedId)) return false;
  const def = DEEDS[deedId];
  if (!def) return false;
  if (meta.deedsEarned.has(deedId)) return false;
  meta.deedsEarned.set(deedId, ctx.utcDay);
  // The account ledger lists this character among the deed's earners from the
  // same stamp (src/sim/account_ledger.ts): both books and the Reliquary grant
  // lane read the union; every other deed's evaluator stays character-scoped.
  recordAccountDeed(meta.accountLedger, deedId, selfEarner(meta, ctx.utcDay));
  meta.renown += def.renown;
  const legacy = MILESTONE_DEED_TO_LEGACY[deedId];
  if (legacy) meta.unlockedMilestones.add(legacy);
  meta.wireRev++;
  // Grants change only the earned set (renown/milestones/wireRev have no
  // trigger readers), so the meta deeds are the whole re-check surface.
  markDeedDirtyKey(ctx, meta.entityId, 'earned');
  ctx.emit({
    type: 'deedUnlocked',
    deedId,
    pid: meta.entityId,
    ...(opts?.retro ? { retro: true } : {}),
  });
  // Achievement pets (content/buddy_sources.ts): a deed that names
  // a companion grants it on the same call, retro grants
  // included (a character who earned the deed before the pet existed gets it
  // at their next login). The grant is idempotent and draws no rng.
  const buddyReward = BUDDY_DEED_REWARDS[deedId];
  if (buddyReward) grantBuddy(ctx, meta.entityId, buddyReward);
  // Horizons titles score catalogRankOwned. Live grant of a title relic can
  // cross a Curator threshold; keep display rank and zero-Renown bridges aligned
  // without waiting for join retro. The rank bridges for ranks 2 to 4 are
  // themselves Horizons titles (rank 5 deliberately is not: it rewards window
  // border chrome, so it never scores rank in turn), and maybeSync early-outs
  // when every bridge for the current rank is already earned.
  if (def.reward?.kind === 'title' && isHorizonsTitleDeed(deedId)) {
    // ONE ownership snapshot shared by both syncs (its deed surface is a
    // live reference, so the rank sync's grants are visible to the ladder).
    // The sharing is per LEVEL, not per cascade: each ladder grant re-enters
    // grantDeed and this hook builds a fresh snapshot for its own level, so
    // a full ladder cascade builds a handful of snapshots. Bounded by the
    // ladder depth and once-ever per character; accepted.
    const titleOwnership = accountReliquaryOwnership(meta);
    const retroOpts = opts?.retro ? ({ retro: true } as const) : undefined;
    maybeSyncCuratorRankDeeds(ctx, meta, retroOpts, titleOwnership);
    // A title relic earned ANYWHERE (a pvp title as the last missing relic)
    // can complete a completion-ladder read the moment it lands, so the
    // ladder syncs here beside the rank bridges rather than waiting for the
    // next item/mark fill. Recursion through grantDeed terminates: grants are
    // monotone over a finite id set (deedsEarned only grows, checked live per
    // deed) and the sync's early-out short-circuits once all five ladder
    // deeds are earned.
    syncReliquaryCompletionDeeds(ctx, meta, retroOpts, titleOwnership);
  }
  return true;
}

/** Select (or clear, with null) the displayed title: the ONE validator both
 *  worlds reach (the Sim method offline, the server dispatch online). A
 *  non-null id is accepted only when the player has EARNED the deed and its
 *  reward is a title, or when it is a developer-badge rung title
 *  (src/sim/dev_badge_titles.ts, not a deed) the entity's resolved badge tier
 *  reaches; invalid input is a SILENT no-op (defensive against stale clients:
 *  no error event, no player text). On accept the meta field and the entity
 *  wire field are written together, so both read paths agree within the same
 *  tick. `restore` is the join path only: the badge tier resolves AFTER join,
 *  so a persisted rung title is taken as saved and re-checked by the server
 *  once the tier lands (reconcileDevBadgeTitle). */
export function setActiveTitle(
  meta: PlayerMeta,
  e: Entity,
  deedId: string | null,
  opts?: Readonly<{ restore?: boolean }>,
): void {
  if (deedId !== null) {
    if (typeof deedId !== 'string') return;
    if (deedId === REFERRAL_TITLE) {
      if (!ownsReferralTitle(meta.referralRewards)) return;
      meta.activeTitle = deedId;
      e.title = deedId;
      return;
    }
    if (devBadgeTitleTier(deedId) !== undefined) {
      if (!opts?.restore && !canWearDevBadgeTitle(deedId, e.devTier)) return;
      meta.activeTitle = deedId;
      e.title = deedId;
      return;
    }
    // Account-wide: a deed earned by ANY character on the account unlocks its
    // cosmetic for every character (the ledger's display lane).
    if (!meta.deedsEarned.has(deedId) && !meta.accountLedger.deeds.has(deedId)) return;
    // DEEDS is a plain object. The reward-kind check below already refuses a
    // bare prototype key on its own (Object.prototype has no `reward`), so this
    // hasOwn guard's real job is to stay correct if Object.prototype is ever
    // polluted elsewhere, which would otherwise make a prototype-key id resolve
    // a truthy reward. grantDeed needs the same guard for a stronger reason: it
    // has no later kind check to catch the prototype hit.
    if (!Object.hasOwn(DEEDS, deedId)) return;
    if (DEEDS[deedId]?.reward?.kind !== 'title') return;
  }
  meta.activeTitle = deedId;
  e.title = deedId;
}

/** Select (or clear, with null) the displayed nameplate border: the ONE
 *  validator both worlds reach, the exact sibling of setActiveTitle above. The
 *  stored value is the DEED ID, never the reward slug (consumers derive the
 *  slug via DEEDS[id].reward.slug), so a slug rename is a content edit rather
 *  than a save migration. A non-null id is accepted only when the player has
 *  EARNED the deed and its reward is a border; invalid input is a SILENT no-op
 *  (defensive against stale clients: no error event, no player text). On
 *  accept the meta field and the entity wire field are written together, so
 *  both read paths agree within the same tick. */
export function setActiveBorder(meta: PlayerMeta, e: Entity, deedId: string | null): void {
  if (deedId !== null) {
    if (typeof deedId !== 'string') return;
    // Account-wide, exactly like setActiveTitle above.
    if (!meta.deedsEarned.has(deedId) && !meta.accountLedger.deeds.has(deedId)) return;
    // Same prototype-key guard as setActiveTitle above: the two validators
    // stay identical in shape so neither drifts into a weaker check.
    if (!Object.hasOwn(DEEDS, deedId)) return;
    if (DEEDS[deedId]?.reward?.kind !== 'border') return;
  }
  meta.activeBorder = deedId;
  e.border = deedId;
}

// ---------------------------------------------------------------------------
// Trigger evaluation
// ---------------------------------------------------------------------------

// Manual deeds are never satisfied by the generic evaluator; skip them once.
const NON_MANUAL_ORDER: readonly string[] = DEED_ORDER.filter(
  (id) => DEEDS[id].trigger.kind !== 'manual',
);

// Dirty keys per meter: only the discovery-ledger meters have a NARROW mark
// site (markItemDiscovered); every other meter's backing state changes at
// sites that request a full pass, so a narrow key would never fire for them.
// Exported for the deeds_dirty_keys guard test, which instruments each
// meter's reader and fails any future meter that reads narrow-marked state
// (the deedStats ledgers) without declaring the matching key here.
export const METER_DIRTY_KEYS: Record<DeedMeterId, readonly string[]> = {
  prestigeRank: [],
  talentPoints: [],
  arenaRankedMatches: [],
  arenaRankedWins: [],
  bgWins: [],
  bgCaptures: [],
  // The meter reads PlayerMeta.lifetimeHonor directly, never a deedStats ledger,
  // so no narrow dirty key could name anything it consumes: [] is the only
  // honest value, which is the condition the guard test instruments for.
  //
  // Note what this DOES cost, precisely, because an earlier draft of this comment
  // overstated it. The three RESULT sites mark a full pass (battleground result,
  // ranked arena end, fiesta return), but the mid-match drip does not:
  // awardBattlegroundKillHonor, awardBattlegroundAssistHonor and
  // awardFiestaKillHonor all grant honor without marking. So a rank threshold
  // crossed by a killing blow grants at the end of that match rather than on the
  // tick it was crossed. That is a few minutes of latency on a cosmetic title,
  // it is identical on every host, and retro-grant-on-load backstops it, so it is
  // accepted rather than fixed: adding a mark to the per-kill path would put deed
  // work on a combat hot path to make a title appear slightly sooner.
  lifetimeHonor: [],
  // Faction standing reads PlayerMeta.factions directly, never a deedStats
  // ledger, so no narrow key could name it. The two award sites (the world
  // quest turn-in in world_quests.ts and /dev rep in dev_commands.ts) mark a
  // full pass right after awardFactionReputation, so a tier crossing grants
  // on the tick it happens.
  standingRiftWatch: [],
  standingChurchOrder: [],
  standingAutomatons: [],
  // Reads the top-level PlayerMeta.clueCasketsOpened count, never a deedStats
  // ledger, so no narrow key could name it; the one writer (the casket open
  // site in clue_casket.ts) marks a full pass right after the increment.
  clueCasketsOpened: [],
  vcupWins: [],
  vcupGuildWins: [],
  bankPurchasedSlots: [],
  bankSocketsUnlocked: [],
  townFocusPoints: [],
  delveLoreCount: [],
  companionRankBest: [],
  itemsDiscoveredCount: ['items'],
  poorItemsDiscoveredCount: ['items'],
};

/** The narrow dirty keys whose marks must re-check a deed with this trigger.
 *  Kinds returning [] are reachable only through full passes: their inputs
 *  are mutated exclusively at markDeedsDirty sites. THE COMPLETENESS
 *  CONTRACT: everything a narrow site mutates is read only by the trigger
 *  kinds subscribed to that site's key (bumpDeedStat writes one counter,
 *  read by 'stat' alone; markItemDiscovered writes itemsDiscovered, read by
 *  'collectItems' and the two discovery meters; markVisited writes visited,
 *  read by 'visit'/'visits'; grantDeed writes deedsEarned, read by 'meta';
 *  the dungeon clear helper writes dungeonClears, read by 'dungeonClears').
 *  Breaking it delays a grant to the player's next full pass; the
 *  deeds_dirty_keys test pins the mapping against the content table. */
export function narrowKeysForTrigger(trigger: DeedTrigger): readonly string[] {
  switch (trigger.kind) {
    case 'stat':
      return [STAT_DIRTY_KEYS[trigger.stat]];
    case 'collectItems':
      return ['items'];
    case 'visit':
    case 'visits':
      return ['visited'];
    case 'meta':
      // Also reads questsDone, but quest turn-ins request a full pass.
      return ['earned'];
    case 'dungeonClears':
      return ['dungeonClears'];
    case 'meter':
      return METER_DIRTY_KEYS[trigger.meter];
    case 'level':
    case 'lifetimeXp':
    case 'quest':
    case 'quests':
    case 'delveClears':
    case 'arenaRating':
    case 'craftSkill':
    case 'gathering':
    case 'flag':
    case 'manual':
      return [];
  }
}

// key -> its subscribed deeds in NON_MANUAL_ORDER order, so keyed and full
// passes always grant in the same sequence.
const DIRTY_KEY_BUCKETS: ReadonlyMap<string, readonly string[]> = (() => {
  const buckets = new Map<string, string[]>();
  for (const id of NON_MANUAL_ORDER) {
    for (const key of narrowKeysForTrigger(DEEDS[id].trigger)) {
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = [];
        buckets.set(key, bucket);
      }
      bucket.push(id);
    }
  }
  return buckets;
})();

/** Test seam: the deeds subscribed to one narrow dirty key. */
export function deedIdsForDirtyKey(key: string): readonly string[] {
  return DIRTY_KEY_BUCKETS.get(key) ?? [];
}

// The ordered union of the buckets named by a keyed mark (single-key marks,
// the overwhelmingly common case, reuse the prebuilt bucket allocation-free).
// Multi-key unions (a crit tick marks stat:damageDealt plus stat:crits) are
// memoized by their sorted key signature: the union is a pure function of the
// static buckets, and distinct signatures are bounded by the handful of sites
// that mark more than one key, so the cache stays tiny while the full-catalog
// filter walk runs once per signature instead of once per dirty player per
// tick.
const KEY_UNION_CACHE = new Map<string, readonly string[]>();
function deedListForKeys(keys: ReadonlySet<string>): readonly string[] {
  if (keys.size === 1) {
    const [key] = keys;
    return DIRTY_KEY_BUCKETS.get(key) ?? [];
  }
  const sig = [...keys].sort().join('|');
  let ids = KEY_UNION_CACHE.get(sig);
  if (ids === undefined) {
    const member = new Set<string>();
    for (const key of keys) {
      for (const id of DIRTY_KEY_BUCKETS.get(key) ?? []) member.add(id);
    }
    ids = member.size === 0 ? [] : NON_MANUAL_ORDER.filter((id) => member.has(id));
    KEY_UNION_CACHE.set(sig, ids);
  }
  return ids;
}

const METERS: Record<DeedMeterId, (meta: PlayerMeta) => number> = {
  prestigeRank: (m) => m.prestigeRank,
  talentPoints: (m) => pointsSpent(m.talents),
  arenaRankedMatches: (m) => m.arenaWins + m.arenaLosses + m.arena2v2Wins + m.arena2v2Losses,
  arenaRankedWins: (m) => m.arenaWins + m.arena2v2Wins,
  bgWins: (m) => m.bgWins,
  bgCaptures: (m) => m.bgCaptures,
  // LIFETIME honor, never the spendable balance: a rank once earned survives
  // every purchase at the WARFARE quartermaster.
  lifetimeHonor: (m) => m.lifetimeHonor,
  // Faction standing per allied faction (awardFactionReputation only adds).
  // Optional chaining: a legacy save restores without the block until the
  // first award seeds it.
  standingRiftWatch: (m) => m.factions?.rift_watch ?? 0,
  standingChurchOrder: (m) => m.factions?.church_order ?? 0,
  standingAutomatons: (m) => m.factions?.automatons ?? 0,
  // Lifetime Treasure Caskets opened. Tolerates a missing field the same way.
  clueCasketsOpened: (m) => m.clueCasketsOpened ?? 0,
  vcupWins: (m) => m.vcupWins,
  vcupGuildWins: (m) => m.vcupGuildWins,
  bankPurchasedSlots: (m) => m.bank.purchasedSlots,
  bankSocketsUnlocked: (m) => m.bank.unlockedSockets,
  townFocusPoints: (m) => {
    // Allocation-free sum (tick-tail predicate: no Object.values array).
    let n = 0;
    for (const k in m.townFocus) n += m.townFocus[k];
    return n;
  },
  delveLoreCount: (m) => m.delveLoreUnlocked.size,
  companionRankBest: (m) => Math.max(0, ...Object.values(m.companionUpgrades)),
  itemsDiscoveredCount: (m) => m.deedStats.itemsDiscovered.size,
  poorItemsDiscoveredCount: (m) => {
    let n = 0;
    for (const id of m.deedStats.itemsDiscovered) if (ITEMS[id]?.quality === 'poor') n++;
    return n;
  },
};

// The heroic-mark daily circuit reads the four launch heroics, PINNED (the
// Nythraxis arena also pays marks but is deliberately not required).
const MARK_CIRCUIT_DUNGEONS = [
  'hollow_crypt',
  'sunken_bastion',
  'drowned_temple',
  'gravewyrm_sanctum',
];

const FLAGS: Record<DeedFlagId, (meta: PlayerMeta, e: Entity) => boolean> = {
  talentSpecChosen: (m) => m.talents.spec !== null,
  talentCapstone: (m) => typeof m.talents.rows[20] === 'string',
  hasRestedXp: (m) => m.restedXp > 0,
  // Guild membership is server-stamped onto the entity; offline it stays ''
  // (never satisfiable there, matching the offline-sandbox model).
  guildMember: (_m, e) => e.guild !== '',
  // Slot list PINNED as of v1 (LAUNCH_PAPERDOLL_SLOTS); a future twelfth slot
  // does not grow this deed, so already-earned rows keep their meaning.
  allEquipSlotsFilled: (m) => LAUNCH_PAPERDOLL_SLOTS.every((slot) => !!m.equipment[slot]),
  nonDefaultSkin: (m) => m.skinCatalog === 'mech' || m.skin > 0,
  // The marked set resets whenever the authoritative reward window advances,
  // so containment of all four ids already means one complete circuit.
  heroicMarkCircuit: (m) => MARK_CIRCUIT_DUNGEONS.every((d) => m.heroicDaily.marked.has(d)),
  companionsBothMax: (m) =>
    (m.companionUpgrades.companion_tessa ?? 0) >= 3 &&
    (m.companionUpgrades.companion_edda ?? 0) >= 3,
  // Era feats are minted per era; this one is satisfiable only while the
  // launch era is current (DEEDS_ERA is bumped by the maintainer at era
  // boundaries, at which point the deed stays visible as a history marker).
  firstEraCap: (_m, e) => DEEDS_ERA === 'first_era' && e.level >= MAX_LEVEL,
};

function dungeonClearCount(
  stats: DeedStats,
  dungeonId: string,
  difficulty?: 'normal' | 'heroic',
): number {
  if (difficulty === 'heroic') return stats.dungeonClears[`${dungeonId}:heroic`] ?? 0;
  if (difficulty === 'normal') return stats.dungeonClears[dungeonId] ?? 0;
  return (stats.dungeonClears[dungeonId] ?? 0) + (stats.dungeonClears[`${dungeonId}:heroic`] ?? 0);
}

function delveClearCount(meta: PlayerMeta, delveId?: string, tier?: 'normal' | 'heroic'): number {
  // Allocation-free filter over the '<delveId>' / '<delveId>:<tier>' keys
  // (tick-tail predicate: no Object.entries tuples, no split arrays).
  // ASSUMES at most one colon per key, the runs.ts clearKey format (delve ids
  // are colon-free, tiers are normal/heroic); a second colon would change
  // what counts as the tier segment.
  let n = 0;
  for (const key in meta.delveClears) {
    const sep = key.indexOf(':');
    if (delveId !== undefined) {
      const head = sep === -1 ? key.length : sep;
      if (head !== delveId.length || !key.startsWith(delveId)) continue;
    }
    if (tier !== undefined) {
      if (sep === -1 || key.length - sep - 1 !== tier.length || !key.startsWith(tier, sep + 1))
        continue;
    }
    n += meta.delveClears[key];
  }
  return n;
}

function countAtLeast(values: Record<string, number>, floor: number): number {
  let n = 0;
  for (const v of Object.values(values)) if (v >= floor) n++;
  return n;
}

export function checkDeedTrigger(meta: PlayerMeta, e: Entity, trigger: DeedTrigger): boolean {
  switch (trigger.kind) {
    case 'level':
      return e.level >= trigger.level;
    case 'lifetimeXp':
      return meta.lifetimeXp >= trigger.amount;
    case 'quest':
      return meta.questsDone.has(trigger.questId);
    case 'quests':
      return trigger.questIds.every((q) => meta.questsDone.has(q));
    case 'stat':
      return meta.deedStats.counters[trigger.stat] >= trigger.count;
    case 'dungeonClears':
      return (
        dungeonClearCount(meta.deedStats, trigger.dungeonId, trigger.difficulty) >= trigger.count
      );
    case 'delveClears':
      return delveClearCount(meta, trigger.delveId, trigger.tier) >= trigger.count;
    case 'arenaRating':
      return (trigger.bracket === '2v2' ? meta.arena2v2Rating : meta.arenaRating) >= trigger.rating;
    case 'craftSkill':
      if (trigger.craftId !== undefined)
        return (meta.craftSkills[trigger.craftId] ?? 0) >= trigger.level;
      return countAtLeast(meta.craftSkills, trigger.level) >= (trigger.count ?? 1);
    case 'gathering':
      if (trigger.professionId !== undefined) {
        return meta.gatheringProficiency[trigger.professionId] >= trigger.amount;
      }
      return (
        GATHERING_PROFESSION_IDS.filter((p) => meta.gatheringProficiency[p] >= trigger.amount)
          .length >= (trigger.count ?? 1)
      );
    case 'collectItems': {
      const need = trigger.count ?? trigger.itemIds.length;
      let have = 0;
      for (const id of trigger.itemIds) if (meta.deedStats.itemsDiscovered.has(id)) have++;
      return have >= need;
    }
    case 'visit':
      return meta.deedStats.visited.has(trigger.markId);
    case 'visits': {
      const need = trigger.count ?? trigger.markIds.length;
      let have = 0;
      for (const mark of trigger.markIds) if (meta.deedStats.visited.has(mark)) have++;
      return have >= need;
    }
    case 'meta':
      return (
        trigger.deedIds.every((id) => meta.deedsEarned.has(id)) &&
        (trigger.questIds ?? []).every((q) => meta.questsDone.has(q))
      );
    case 'meter':
      return METERS[trigger.meter](meta) >= trigger.amount;
    case 'flag':
      return FLAGS[trigger.flag](meta, e);
    case 'manual':
      return false;
  }
}

/** One pass over `ids`, granting whatever holds; reports whether anything
 *  granted (the fixpoint drivers loop on that). */
function evaluateDeedList(
  ctx: SimContext,
  meta: PlayerMeta,
  e: Entity,
  ids: readonly string[],
  opts: { retro?: boolean } | undefined,
): boolean {
  let granted = false;
  for (const id of ids) {
    if (meta.deedsEarned.has(id)) continue;
    if (checkDeedTrigger(meta, e, DEEDS[id].trigger)) {
      grantDeed(ctx, meta, id, opts);
      granted = true;
    }
  }
  return granted;
}

/** Check every unearned non-manual deed for one player and grant to a
 *  fixpoint within the same pass (metas over freshly granted deeds resolve
 *  immediately; bounded because each iteration must grant at least once). */
export function evaluateDeedsFor(
  ctx: SimContext,
  meta: PlayerMeta,
  e: Entity,
  retro: boolean,
): void {
  const opts = retro ? { retro: true } : undefined;
  while (evaluateDeedList(ctx, meta, e, NON_MANUAL_ORDER, opts)) {
    // fixpoint: loop until a pass grants nothing
  }
}

/** The keyed tick-tail arm: re-check only the buckets the tick's marks
 *  named; an absent set means a full pass (markDeedsDirty and any direct
 *  deedDirtyPids.add). A grant can only enable 'earned' readers (the meta
 *  deeds), so the fixpoint widens the list once, to include that bucket,
 *  instead of re-walking the whole catalog. Outcome-identical to the full
 *  pass under the completeness contract on narrowKeysForTrigger. */
function evaluateDeedsKeyed(
  ctx: SimContext,
  meta: PlayerMeta,
  e: Entity,
  keys: ReadonlySet<string> | undefined,
): void {
  if (!keys) {
    evaluateDeedsFor(ctx, meta, e, false);
    return;
  }
  let ids = deedListForKeys(keys);
  if (ids.length === 0) return;
  let widened = keys.has('earned');
  while (evaluateDeedList(ctx, meta, e, ids, undefined)) {
    if (!widened) {
      widened = true;
      const member = new Set(ids);
      for (const id of DIRTY_KEY_BUCKETS.get('earned') ?? []) member.add(id);
      ids = NON_MANUAL_ORDER.filter((id) => member.has(id));
    }
  }
}

/** The tick-tail evaluator. Runs immediately after the delayed-event drain
 *  and before the grid refresh: it sees same-tick delayed-event results, and
 *  because it draws ZERO rng its position cannot fork the draw order (the
 *  Vale Cup tail precedent). Work is proportional to dirty players plus the
 *  1 Hz proximity sweep; idle worlds pay a Set-size check. */
export function updateDeeds(ctx: SimContext): void {
  if (ctx.tickCount % 20 === 0) sweepProximityMarks(ctx);
  if (ctx.deedDirtyPids.size === 0) return;
  const pids = [...ctx.deedDirtyPids];
  // Snapshot the keyed marks beside the set (grants during the pass re-mark
  // the player, and both containers must drain together).
  const keySnapshots = pids.map((pid) => ctx.deedDirtyKeys.get(pid));
  ctx.deedDirtyPids.clear();
  ctx.deedDirtyKeys.clear();
  for (let i = 0; i < pids.length; i++) {
    const pid = pids[i];
    const meta = ctx.players.get(pid);
    const e = ctx.entities.get(pid);
    if (!meta || !e) continue;
    // A Fiesta bout standardizes the character to level 20, which can move
    // Entity.level UP for a low-level player and must never satisfy level
    // deeds; the restore site re-marks the player dirty on bout exit.
    if (meta.fiestaRestore) continue;
    evaluateDeedsKeyed(ctx, meta, e, keySnapshots[i]);
    // Grants re-mark the player dirty (manual-site semantics); the in-pass
    // fixpoint already resolved everything, so drop the redundant mark.
    ctx.deedDirtyPids.delete(pid);
    ctx.deedDirtyKeys.delete(pid);
  }
}

// The 1 Hz sweep behind the poisVisited marks (within POI_VISIT_RADIUS of a
// named ZoneDef poi), the Thunzharr witness mark, and the roster-restriction fold
// (every live hate-table member of a participant-tracked boss, so a non-damager
// who leaves before the kill still counts against the trio cap). Deterministic:
// fixed cadence on the sim clock, insertion-order iteration, zero rng.
function sweepProximityMarks(ctx: SimContext): void {
  // Resolve the live boss through the scheduler's tracked ids (a seam view)
  // instead of scanning the whole entity map every second: liveness is
  // validated on read because a slot id lingers on the lootable corpse until
  // the scheduler clears it. Witnessing is thereby scoped to the SCHEDULED
  // rise, the deed's contract (a template copy staged outside the scheduler
  // is not the waking peak rising).
  let thunzharr: Entity | null = null;
  for (const id of ctx.worldBossEntityIds) {
    if (id === null) continue;
    const ent = ctx.entities.get(id);
    if (ent && ent.kind === 'mob' && !ent.dead && ent.templateId === THUNZHARR_ID) {
      thunzharr = ent;
      break;
    }
  }
  for (const meta of ctx.players.values()) {
    const e = ctx.entities.get(meta.entityId);
    if (!e || e.dead) continue;
    const zone = zoneAt(e.pos.x, e.pos.z);
    for (const poi of zone.pois ?? []) {
      // The mark keys on the stable poi id, never the display label (a label copy
      // edit must not strand exploration progress). Custom-map pois may omit the
      // id; only the static ZONES carry one, and only they drive exploration deeds.
      if (poi.id === undefined) continue;
      if (dist2d(e.pos, { x: poi.x, y: 0, z: poi.z }) <= POI_VISIT_RADIUS) {
        markVisited(ctx, meta, `poi:${zone.id}:${poi.id}`);
      }
    }
    if (thunzharr && dist2d(e.pos, thunzharr.pos) <= THUNZHARR_WITNESS_RADIUS) {
      markVisited(ctx, meta, `witness:${THUNZHARR_ID}`);
    }
  }
  // Roster restriction: fold each participant-tracked boss's live hate table
  // (owner-resolved to character keys, so healing threat and pet damage both
  // count) into its durable attempt set. This closes the departed-non-damager
  // hole the kill-time envelope misses: a member captured here persists in the
  // roster even after they leave before the kill. The encounters map is scoped
  // to active attempts, so the scan stays small; it writes only deed runtime
  // state (never an entity or the rng), so its placement cannot fork the draw.
  for (const [bossId, st] of ctx.deedRuntime.encounters) {
    const boss = ctx.entities.get(bossId);
    // A vanished boss entity can never resolve to a kill: prune its leaked entry
    // (dropEntityFromRoster is the primary cleanup; this is the backstop for any
    // despawn path that bypasses it). Map deletion mid-iteration is safe here.
    if (!boss) {
      ctx.deedRuntime.encounters.delete(bossId);
      continue;
    }
    if (boss.dead || !PARTICIPANT_TRACKED.has(boss.templateId)) continue;
    for (const attackerId of boss.threat.keys()) {
      const key = deedCharKeyForEntityId(ctx, attackerId);
      if (key !== null) st.participants.add(key);
    }
  }
}

// ---------------------------------------------------------------------------
// World join: load-time seeding, retro fallbacks, and the retro pass
// ---------------------------------------------------------------------------

/** Union the legacy milestone set into deedsEarned (load path; the legacy
 *  earn day is unknown, so the stamp is ''). lifetimeXp is monotonic, so the
 *  retro evaluation would re-grant these anyway; the union preserves the
 *  exact legacy record without re-emitting events for it. */
export function unionLegacyMilestones(meta: PlayerMeta): void {
  for (const legacy of meta.unlockedMilestones) {
    const deedId = LEGACY_MILESTONE_TO_DEED[legacy];
    if (deedId && !meta.deedsEarned.has(deedId)) meta.deedsEarned.set(deedId, '');
  }
}

/** The sim is authoritative for renown: recompute from the earned set on
 *  every load (the saved number exists only for a later SQL sort index). */
export function recomputeRenown(meta: PlayerMeta): void {
  let renown = 0;
  // deedsEarned keys come verbatim from the save, so a hostile blob can carry
  // a prototype key; hasOwn keeps the bare index from resolving Object.prototype
  // (the `?? 0` already coerces the miss to 0, so this only makes the intent
  // explicit and matches the grantDeed guard above).
  for (const id of meta.deedsEarned.keys())
    if (Object.hasOwn(DEEDS, id)) renown += DEEDS[id]?.renown ?? 0;
  meta.renown = renown;
}

const RETRO_SEED = { retro: true } as const;

/** Seed the discovery ledger from what the character already holds (bags,
 *  bank, the Materials Vault, equipment, and the vendor buyback list, whose
 *  entries were all once possessed), so veterans keep credit for what they
 *  still own. Runs on every join; the set only grows, so re-seeding is
 *  idempotent.
 *
 *  Every call here is RETRO: the character already owned these before the
 *  join, so the Reliquary fills silently (no recent push, no invented clear
 *  provenance) and the events carry the retro flag. This is the ONLY caller
 *  that sets it, and the flag buys exactly three things: the CLIENT collapses
 *  the fills into one catch-up summary line instead of a toast per relic; the
 *  deedUnlocked grants this join pass produces skip the server's guild /
 *  activity-feed fan-out through its ev.retro gate; and the server's
 *  illumination marquee (the detectActivity reliquaryUnlock arm in
 *  server/game.ts) drops retro events, so a seed-pass fill that completes a
 *  page never marquees. reliquaryUnlock's presentation payload is self-scoped
 *  (HEAVY_SELF_EVENTS), but its illuminatedPageId field drives that marquee
 *  fan-out since Phase 18: a new retro-shaped emit path that drops the flag
 *  would announce every back-catalog illumination at join. */
export function seedItemDiscovery(ctx: SimContext, meta: PlayerMeta): void {
  for (const slot of meta.inventory) {
    markItemDiscovered(ctx, meta, slot.itemId, slot.instance?.rolled?.quality, RETRO_SEED);
  }
  for (const slot of meta.bank.inventory) {
    markItemDiscovered(ctx, meta, slot.itemId, slot.instance?.rolled?.quality, RETRO_SEED);
  }
  // Ordinary vault stock carries no instance quality. Sorted: stock is
  // persisted as an object keyed by item id and Postgres jsonb re-orders object
  // keys, so the raw walk order differs between a server-loaded and an offline
  // character. The PERSISTED itemsDiscovered array is already host-identical
  // (serializeDeedStats sorts on the way out); this protects the LIVE Set order
  // that rides the dstats self wire.
  for (const itemId of Object.keys(meta.vault.stock).sort()) {
    markItemDiscovered(ctx, meta, itemId, undefined, RETRO_SEED);
  }
  // Identity-preserving vault rows retain rolled quality. Sort on every field
  // that can affect the discovery marks, rather than on JSON serialization
  // whose nested key order differs after a Postgres jsonb round trip.
  for (const slot of [...meta.vault.special].sort((a, b) => {
    const ak = `${a.itemId}\u0000${a.instance?.rolled?.quality ?? ''}\u0000${a.craftedRecipeId ?? ''}`;
    const bk = `${b.itemId}\u0000${b.instance?.rolled?.quality ?? ''}\u0000${b.craftedRecipeId ?? ''}`;
    return ak < bk ? -1 : ak > bk ? 1 : 0;
  })) {
    markItemDiscovered(ctx, meta, slot.itemId, slot.instance?.rolled?.quality, RETRO_SEED);
  }
  // Sorted for the same reason: meta.equipment is rebuilt by spreading the save
  // blob, so its key order is jsonb-hostage too.
  for (const [slot, itemId] of (
    Object.entries(meta.equipment) as [EquipSlot, string | undefined][]
  ).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (itemId)
      markItemDiscovered(
        ctx,
        meta,
        itemId,
        meta.equipmentInstance[slot]?.rolled?.quality,
        RETRO_SEED,
      );
  }
  for (const bagId of meta.bags) {
    if (bagId) markItemDiscovered(ctx, meta, bagId, undefined, RETRO_SEED);
  }
  // Bank socket bags (phase 06): a persisted container position like the
  // carried sockets above, so a bag parked in the bank still seeds discovery.
  for (const bagId of meta.bank.socketBags) {
    if (bagId) markItemDiscovered(ctx, meta, bagId, undefined, RETRO_SEED);
  }
  for (const slot of meta.vendorBuyback) {
    // Buyback entries can carry an instance payload (masterwork/signed sales,
    // #2398); the rolled quality rides along like the sibling loops so
    // quality-first discovery credit is never under-counted for a row that
    // preserved its instance.
    markItemDiscovered(ctx, meta, slot.itemId, slot.instance?.rolled?.quality, RETRO_SEED);
  }
}

/** Retro grants that a state predicate cannot express, in two shapes, both
 *  idempotent and re-run on every world join:
 *  - PROOF inferences: persisted state proves the action happened before its
 *    counter existed, so the deed is back-credited exactly like the rollout's
 *    retro pass did for state predicates.
 *  - STRANDED heals: the earning action has become permanently impossible for
 *    THIS character (no earn path can ever exist again), so leaving the deed
 *    visible-but-unearnable would violate the no-permanently-missable rule
 *    (docs/design/deeds.md rule 5) and dead-end feat_book_complete. The deed
 *    is granted rather than left stranded. */
export function retroFallbackGrants(ctx: SimContext, meta: PlayerMeta, player: Entity): void {
  // Proof: every craft skill except enchanting only ever comes from
  // successful crafts, so a positive value on any other craft proves the
  // first craft happened before the counter existed. Enchanting is excluded
  // because disenchant and apply-enchant (professions/enchanting.ts) gain
  // that skill without any craft, and it has no recipes, so its value can
  // never prove one.
  if (Object.entries(meta.craftSkills).some(([craftId, v]) => craftId !== 'enchanting' && v > 0)) {
    grantDeed(ctx, meta, 'prog_first_craft', { retro: true });
  }
  // Proof: attunedPairs records every archetype pair this character ever
  // attuned (written only by professions/archetype.ts: attuneArchetypePair
  // and the save-restore of that same history, both downstream of a real
  // quest-validated attunement), so a non-empty history proves an attunement
  // happened before the attunementsCompleted counter existed. Without this
  // arm a veteran who attuned once and never switches would be PERMANENTLY
  // stranded (attunement can be once-ever for a player who never switches).
  if (meta.archetype.attunedPairs.length > 0) {
    grantDeed(ctx, meta, 'prog_guildsworn', { retro: true });
  }
  // Proof: every ground object is a quest item whose pickup is denied unless
  // its quest is active (interaction.ts), so a done proving quest can only
  // have been completed through the pickup path. The counter itself stays
  // honest at whatever the character actually accrued since the rollout.
  if (GROUND_PICKUP_PROVING_QUESTS.some((q) => meta.questsDone.has(q))) {
    grantDeed(ctx, meta, 'exp_something_shiny', { retro: true });
  }
  // Stranded: once no creditable mob can sit five levels up (the heroic pin
  // is the ceiling), the killing blow is permanently out of reach; a level
  // never goes back down (prestige is cosmetic), so past the window the deed
  // strands for the character's whole future. Below the threshold the live
  // kill site stays the only grant path.
  if (player.level + 5 > MAX_CREDITABLE_MOB_LEVEL) {
    grantDeed(ctx, meta, 'cmb_giantslayer', { retro: true });
  }
  // Stranded: rested XP neither accrues nor drains at the cap (the accrual
  // gate in progression/xp.ts and the fromKill drain gate in
  // combat/damage.ts), so a capped character with an empty pool can never
  // flip the hasRestedXp flag; a nonzero frozen pool already retro-grants
  // through the flag predicate on this same join.
  if (player.level >= MAX_LEVEL && meta.restedXp <= 0) {
    grantDeed(ctx, meta, 'prog_well_rested', { retro: true });
  }
  // Stranded: the muster's rack lends its pikes to level 19 and below only (muster_pike.ts),
  // so past that level the pike drill behind Point Taken can never be finished again, and a
  // level never goes back down. Below the cap the drill's own turn-in stays the only grant.
  if (player.level > MUSTER_PIKE_MAX_LEVEL && !meta.questsDone.has('q_muster_pike_drill')) {
    grantDeed(ctx, meta, 'cmb_point_taken', { retro: true });
  }
  // Proof: unique catalogued Reliquary fills already live on itemsDiscovered.
  // Veterans who crossed Curator rank thresholds before the rank deed bridges
  // shipped get cosmetic titles/borders on join (zero Renown; grantDeed is
  // idempotent). Live rank-ups still grant from onItemDiscovered.
  // Catalog marks reuse the visit ledger (gather_event:*, masterwork:*, and
  // since Phase 21 the slain:* rare proofs), which their own live call sites
  // write when the real event happens: silent retro only (no unlock toast),
  // and never a kill or a craft history nobody performed.
  // Deliberately UNCOUNTED too: the client's one join summary line spends
  // retro reliquaryUnlock events (item fills only); mark refills emit nothing
  // and stay out of that count, so this call's return value is dropped.
  // Must run BEFORE the rank sync so a mark that refills here can rank up.
  syncReliquaryMarksFromVisited(meta);
  // ONE ownership snapshot for the three syncs below (deed surface live, so
  // each sync sees the grants of the one before it; a join would otherwise
  // scan inventory + bank once per sync).
  const joinOwnership = accountReliquaryOwnership(meta);
  syncCuratorRankDeeds(ctx, meta, { retro: true }, joinOwnership);
  // Phase 18 completion ladder, retro-flagged like the rank bridges: a
  // veteran who finished a flagship page, the Conquerors shelf, or the whole
  // catalog before the ladder shipped is credited silently at join.
  syncReliquaryCompletionDeeds(ctx, meta, { retro: true }, joinOwnership);
  // The join sweep for the sticky illumination record (silent, no events): a
  // pre-Phase-18 blob has no illuminatedPages at all, and without this sweep
  // a veteran's already-complete pages would marquee as FIRST illuminations
  // on a later catalog-growth re-completion. Runs AFTER the ladder sync by
  // choice, though order is inert today: the ladder emits no reliquaryUnlock,
  // so it cannot race the sweep's silent recording.
  syncIlluminatedPages(meta, joinOwnership);
}

// ---------------------------------------------------------------------------
// Combat / death sites (called from combat/damage.ts and mob modules)
// ---------------------------------------------------------------------------

/** Damage bookkeeping: the persisted lifetime counters beside the session
 *  RewardCounters (same shared site, same amounts, minus the training dummy),
 *  plus encounter participant tracking. Unlike the session ledger, the deed
 *  counters ALSO count the terminal PvP hits whose arms return before the
 *  shared site (duel finisher, fiesta takedown, yumi player-down, ranked
 *  arena elimination); the yumi cat stays uncounted (a mode-scoped objective
 *  mob, not combat). Called from the dealDamage post-mitigation path with a
 *  non-null source; draws no rng and never branches sim behavior. */
export function onDamageDealtForDeeds(
  ctx: SimContext,
  source: Entity,
  target: Entity,
  amount: number,
  crit: boolean,
  kind: DamageEventKind,
): void {
  if (source.kind === 'player' && source.id !== target.id) {
    const meta = ctx.players.get(source.id);
    if (meta) {
      if (target.kind === 'mob' && MOBS[target.templateId]?.dummy === true) {
        // The training dummy is a zero-risk target: it feeds only its own
        // practice counter, never the real combat ledger.
        bumpDeedStat(ctx, meta, 'dummyDamage', amount);
      } else {
        bumpDeedStat(ctx, meta, 'damageDealt', amount);
        if (crit && kind === 'hit' && amount > 0) bumpDeedStat(ctx, meta, 'crits', 1);
      }
    }
  }
  if (target.kind === 'mob' && PARTICIPANT_TRACKED.has(target.templateId) && amount > 0) {
    const pid = source.kind === 'player' ? source.id : source.ownerId;
    const damagerMeta = pid !== null ? ctx.players.get(pid) : undefined;
    if (damagerMeta) ensureEncounter(ctx, target.id).participants.add(deedCharKey(damagerMeta));
  }
}

/** Player death bookkeeping: the lifetime deaths counter, the hidden
 *  Keeper's Toll delight, perfection-window taints, and the world-boss
 *  personal-survival record. */
export function onPlayerDeathForDeeds(ctx: SimContext, e: Entity): void {
  const meta = ctx.players.get(e.id);
  if (meta) {
    bumpDeedStat(ctx, meta, 'deaths', 1);
    if (e.auras.some((a) => a.id === RESURRECTION_SICKNESS_ID)) {
      grantDeed(ctx, meta, 'hid_keepers_toll_twice');
    }
  }
  // A player death inside a tracked boss's engaged room feeds two per-attempt
  // records: it taints the perfection window (the window re-arms on evade or
  // respawn via resetDeedEncounter), and it folds the dying member into the
  // roster-restriction set so a healer/tank who died and released out of the
  // instance still counts against the trio cap (deedCharKey survives the relog
  // a release+rejoin mints). The position test is per boss: a boss with a room
  // radius uses it (the Nythraxis arena interior is wider than the generic
  // band); every other boss keeps the band.
  for (const inst of ctx.instances) {
    if (inst.partyKey === null) continue;
    const origin = ctx.instanceOriginOf(inst);
    const inBand = Math.abs(e.pos.x - origin.x) < 120 && Math.abs(e.pos.z - origin.z) < 250;
    for (const mobId of inst.mobIds) {
      const boss = ctx.entities.get(mobId);
      if (!boss || boss.dead) continue;
      const flawless = FLAWLESS_TASKS[boss.templateId] !== undefined;
      const tracked = PARTICIPANT_TRACKED.has(boss.templateId);
      if (!flawless && !tracked) continue;
      if (boss.threat.size === 0) continue; // not engaged: no live attempt
      const radius = ENCOUNTER_ROOM_RADIUS[boss.templateId];
      // The room circle is clipped to the slot's own z band: arena slots sit
      // 500 apart in z with the spawn skewed high, so the raw circle would
      // reach into the next slot; x needs no clip (the 260 yd reach stays far
      // inside the 600 yd dungeon spacing).
      const inRoom =
        radius !== undefined
          ? dist2d(e.pos, boss.spawnPos) <= radius && Math.abs(e.pos.z - origin.z) < 250
          : inBand;
      if (!inRoom) continue;
      if (flawless) ensureEncounter(ctx, boss.id).deathTainted = true;
      if (tracked && meta) ensureEncounter(ctx, boss.id).participants.add(deedCharKey(meta));
    }
  }
  // World boss: a contributor dying mid-fight loses only their own unbroken
  // credit (personal, so an open-world crowd cannot fail it for anyone else).
  // Deliberately an entity scan, NOT the worldBossEntityIds view the 1 Hz
  // sweep uses: kill credit (onWorldBossKilledForDeeds) works off whichever
  // boss entity actually died, staged copies included, so the death taint
  // must observe the same set. Per-death cadence, so the scan is off the
  // hot path.
  for (const ent of ctx.entities.values()) {
    if (ent.kind !== 'mob' || ent.dead || ent.templateId !== THUNZHARR_ID) continue;
    // A heal-only contributor never lands damage (so is absent from bossDamagers),
    // but their live threat entry proves they were engaged. handleDeath runs this
    // hook BEFORE it clears the dying player off the hate table, so the threat
    // read here is still the pre-death table. Threat is keyed on the player's own
    // id (healing threat and pet damage both resolve to the owner id already), so
    // no owner resolution is needed.
    if (meta && (ent.bossDamagers.has(e.id) || ent.threat.has(e.id)))
      ensureEncounter(ctx, ent.id).diedKeys.add(deedCharKey(meta));
  }
}

/** A boss summoned adds this attempt; the kill-order tasks check the whole
 *  list is dead when the boss falls. */
export function onBossAddsSummonedForDeeds(ctx: SimContext, boss: Entity, addIds: number[]): void {
  if (!ADD_TASKS[boss.templateId]) return;
  ensureEncounter(ctx, boss.id).addIds.push(...addIds);
}

/** A tracked boss's dead add is pending (its body lies dead but it will rise
 *  again: Velkhar's Unquenched Bonewalkers) or no longer pending. */
export function setBossAddPendingForDeeds(
  ctx: SimContext,
  boss: Entity,
  addId: number,
  pending: boolean,
): void {
  if (!ADD_TASKS[boss.templateId]) return;
  const st = ensureEncounter(ctx, boss.id);
  if (!pending) {
    st.pendingAddIds?.delete(addId);
    return;
  }
  st.pendingAddIds ??= new Set();
  st.pendingAddIds.add(addId);
}

/** The boss's tracked splash (Reaping Arc cleave / Gravebreaker arc) struck a
 *  player other than its current target: taint the positioning task. */
export function onBossSplashHitForDeeds(ctx: SimContext, boss: Entity): void {
  if (!SPLASH_TASKS[boss.templateId]) return;
  ensureEncounter(ctx, boss.id).splashTainted = true;
}

/** A Tolling Bell contact landed on a player. */
export function onBellContactForDeeds(ctx: SimContext, boss: Entity): void {
  if (!BELL_TASKS[boss.templateId]) return;
  ensureEncounter(ctx, boss.id).bellTainted = true;
}

/** A Deathless Rage cast resolved uninterrupted (never broken by the
 *  wardstones): the wardens task fails for this attempt. */
export function onDeathlessRageResolvedForDeeds(ctx: SimContext, boss: Entity): void {
  ensureEncounter(ctx, boss.id).rageResolved = true;
}

// Players physically inside an instance's band ("every player inside that
// instance" is the encounter-task recipient standard; the completion deeds
// use the kill-credit eligible snapshot instead, exactly like XP).
function playersInInstance(ctx: SimContext, inst: InstanceSlot): PlayerMeta[] {
  const origin = ctx.instanceOriginOf(inst);
  const out: PlayerMeta[] = [];
  for (const meta of ctx.players.values()) {
    const e = ctx.entities.get(meta.entityId);
    if (!e) continue;
    if (Math.abs(e.pos.x - origin.x) < 120 && Math.abs(e.pos.z - origin.z) < 250) out.push(meta);
  }
  return out;
}

// Players inside a tracked boss's room radius around its spawn, dead players
// included (the raid-room MEMBERSHIP standard nythraxisRoomMetas uses for
// kill credit and the lockout; iteration stays this module's insertion-order
// convention, and grants are idempotent, so ordering carries no weight).
// The circle is clipped to the boss slot's own z band so a raider in the
// adjacent arena slot (500 apart in z, spawn skewed high) never qualifies.
function playersInRoom(
  ctx: SimContext,
  boss: Entity,
  radius: number,
  origin: { x: number; z: number },
): PlayerMeta[] {
  const out: PlayerMeta[] = [];
  for (const meta of ctx.players.values()) {
    const e = ctx.entities.get(meta.entityId);
    if (!e) continue;
    if (dist2d(e.pos, boss.spawnPos) <= radius && Math.abs(e.pos.z - origin.z) < 250) {
      out.push(meta);
    }
  }
  return out;
}

function instanceForMob(ctx: SimContext, mob: Entity): InstanceSlot | undefined {
  return ctx.instances.find((i) => i.partyKey !== null && i.mobIds.includes(mob.id));
}

/** Shared final-boss clear credit: bumps the per-dungeon clear record and the
 *  pinned five-boss kill counter, plus the full-party social deed and the
 *  Sanctum speed task. `recipients` is the kill-credit snapshot (party
 *  members in XP range, downed members included) or the raid room roster. */
export function onDungeonFinalBossKilledForDeeds(
  ctx: SimContext,
  mob: Entity,
  inst: InstanceSlot | undefined,
  recipients: PlayerMeta[],
): void {
  const dungeonId = FINAL_BOSS_DUNGEONS[mob.templateId];
  if (!dungeonId) return;
  const heroic = inst?.difficulty === 'heroic';
  const clearKey = heroic ? `${dungeonId}:heroic` : dungeonId;
  for (const meta of recipients) {
    meta.deedStats.dungeonClears[clearKey] = (meta.deedStats.dungeonClears[clearKey] ?? 0) + 1;
    // The clear record is written directly (not through bumpDeedStat), so
    // its readers need their own narrow mark beside the counter bumps.
    markDeedDirtyKey(ctx, meta.entityId, 'dungeonClears');
    bumpDeedStat(ctx, meta, 'dungeonFinalBossKills', 1);
    const party = ctx.partyOf(meta.entityId);
    if (
      party &&
      !party.raid &&
      party.members.length === 5 &&
      party.members.every((pid) => recipients.some((r) => r.entityId === pid))
    ) {
      bumpDeedStat(ctx, meta, 'fullPartyDungeonClears', 1);
    }
  }
  if (
    mob.templateId === SANCTUM_SPEED_BOSS &&
    inst?.claimedAt !== undefined &&
    ctx.time - inst.claimedAt <= SANCTUM_SPEED_SECONDS
  ) {
    for (const meta of recipients) grantDeed(ctx, meta, SANCTUM_SPEED_DEED);
  }
}

/** Every deed consequence of a credited mob kill. Called from handleDeath's
 *  kill-credit block with the same snapshot XP/quests/loot use. */
export function onMobKillCreditForDeeds(
  ctx: SimContext,
  mob: Entity,
  killer: Entity | null,
  credited: PlayerMeta,
  eligible: PlayerMeta[],
): void {
  const tmpl = MOBS[mob.templateId];
  // A shared kill credits XP, quest progress, and loot to every eligible
  // party member (damage.ts), not just the tapper: the lifetime kills
  // counter must match, like every sibling stat in this file (dungeon
  // clears, thunzharr kills, the rare-slain marks two lines below).
  for (const meta of eligible) bumpDeedStat(ctx, meta, 'kills', 1);

  // chr_vale_packbreaker: three forest_wolf kill credits inside a rolling
  // 10 s window (session-scoped times; pruned on every push).
  if (mob.templateId === WOLF_PACK_TEMPLATE) {
    const times = ctx.deedRuntime.wolfKills.get(credited.entityId) ?? [];
    const cutoff = ctx.time - WOLF_WINDOW_SECONDS;
    const recent = times.filter((t) => t >= cutoff);
    recent.push(ctx.time);
    ctx.deedRuntime.wolfKills.set(credited.entityId, recent);
    if (recent.length >= WOLF_WINDOW_KILLS) grantDeed(ctx, credited, 'chr_vale_packbreaker');
  }

  // chr_marsh_unburst: the clean-kill check resolves when the delayed
  // death-throes blast fires (onBloatDetonatedForDeeds).
  if (mob.templateId === BOG_BLOAT_TEMPLATE) {
    ctx.deedRuntime.bloatPending.set(mob.id, credited.entityId);
  }

  // chr_*_rares: party kills credit every eligible member, like quest credit.
  // The Reliquary trophy rides the same arm (the crafting / gather_events /
  // interaction dual-write idiom): the visit is the durable ledger copy the
  // join-time retro reads, the noteReliquaryMark is the live fill with its
  // unlock toast and recent-ring push.
  if (RARE_SLAIN_TEMPLATES.has(mob.templateId)) {
    for (const meta of eligible) {
      markVisited(ctx, meta, `slain:${mob.templateId}`);
      noteReliquaryMark(ctx, meta, `slain:${mob.templateId}`);
    }
  }

  // cmb_giantslayer: the killing blow itself (a pet's blow credits its
  // owner), on a mob at least five levels up; dummies and the world boss are
  // excluded by design.
  const killerPid = killer ? (killer.kind === 'player' ? killer.id : killer.ownerId) : null;
  if (killerPid !== null && !tmpl?.dummy && !tmpl?.worldBoss) {
    const killerEntity = ctx.entities.get(killerPid);
    const killerMeta = ctx.players.get(killerPid);
    if (killerEntity && killerMeta && mob.level >= killerEntity.level + 5) {
      grantDeed(ctx, killerMeta, 'cmb_giantslayer');
    }
  }

  // chr_marsh_hush_the_mending kill-order taint: felling a warded cultist marks
  // every living mender still tending it (within the Grave Mending radius of the
  // now-dead cultist) as broken-order, so a later kill of that mender cannot claim
  // the deed. The deed is "slay the mender BEFORE any of the cultists it tends".
  if (MENDER_WARD_TEMPLATES.includes(mob.templateId)) {
    for (const ent of ctx.entities.values()) {
      if (ent.kind !== 'mob' || ent.dead || ent.templateId !== MENDER_TEMPLATE) continue;
      if (dist2d(ent.pos, mob.pos) <= MENDER_WARD_RADIUS) {
        ctx.deedRuntime.menderTainted.add(ent.id);
      }
    }
  }

  // chr_marsh_hush_the_mending: a mender felled by your blow while it still
  // tends a living cultist within its Grave Mending radius, AND whose kill-order
  // is intact (no cultist it tends was slain first). The taint is consumed here
  // whether or not the grant fires.
  if (mob.templateId === MENDER_TEMPLATE && killerPid !== null) {
    const killerMeta = ctx.players.get(killerPid);
    if (killerMeta && !ctx.deedRuntime.menderTainted.has(mob.id)) {
      for (const ent of ctx.entities.values()) {
        if (ent.kind !== 'mob' || ent.dead) continue;
        if (!MENDER_WARD_TEMPLATES.includes(ent.templateId)) continue;
        if (dist2d(ent.pos, mob.pos) <= MENDER_WARD_RADIUS) {
          grantDeed(ctx, killerMeta, 'chr_marsh_hush_the_mending');
          break;
        }
      }
    }
    ctx.deedRuntime.menderTainted.delete(mob.id);
  }

  // Dungeon completion credit (the Nythraxis raid routes through the room
  // roster at the lockout site instead, so it is excluded here).
  const inst = instanceForMob(ctx, mob);
  if (FINAL_BOSS_DUNGEONS[mob.templateId] && mob.templateId !== 'nythraxis_scourge_of_thornpeak') {
    onDungeonFinalBossKilledForDeeds(ctx, mob, inst, eligible);
    onDungeonClearedForWeeklyQuests(ctx, FINAL_BOSS_DUNGEONS[mob.templateId], eligible);
  }

  // Encounter skill tasks resolve at the tracked boss's death; recipients are
  // every player inside the instance (the encounter-window standard, widened
  // to the boss's room radius where one is declared), falling back to the
  // eligible snapshot outside instances.
  const st = ctx.deedRuntime.encounters.get(mob.id);
  const roomRadius = ENCOUNTER_ROOM_RADIUS[mob.templateId];
  const taskRecipients = inst
    ? roomRadius !== undefined
      ? playersInRoom(ctx, mob, roomRadius, ctx.instanceOriginOf(inst))
      : playersInInstance(ctx, inst)
    : eligible;
  // the tasks this kill met, for Lantern Hall's task contracts (guild_contracts.ts) below
  const tasksMet: string[] = [];
  const flawlessDeed = FLAWLESS_TASKS[mob.templateId];
  if (flawlessDeed && inst?.difficulty === 'heroic' && !st?.deathTainted) {
    for (const meta of taskRecipients) grantDeed(ctx, meta, flawlessDeed);
    tasksMet.push(flawlessDeed);
  }
  const trioDeed = TRIO_TASKS[mob.templateId];
  if (trioDeed) {
    // The attempt roster is the union of the recorded participant keys (damagers
    // plus the death-scan and sweep folds) and the present recipients, all as
    // stable character keys: an attacker or healer who died or left the envelope
    // still counts, and a relog cannot split one character across two pids.
    const attempt = new Set(st?.participants ?? []);
    for (const meta of taskRecipients) attempt.add(deedCharKey(meta));
    if (attempt.size <= 3) {
      for (const meta of taskRecipients) grantDeed(ctx, meta, trioDeed);
    }
  }
  const addDeed = ADD_TASKS[mob.templateId];
  if (addDeed) {
    const allDead =
      (st?.pendingAddIds?.size ?? 0) === 0 &&
      (st?.addIds ?? []).every((id) => {
        const add = ctx.entities.get(id);
        return !add || add.dead;
      });
    if (allDead) {
      for (const meta of taskRecipients) grantDeed(ctx, meta, addDeed);
      tasksMet.push(addDeed);
    }
  }
  const splashDeed = SPLASH_TASKS[mob.templateId];
  if (splashDeed && !st?.splashTainted) {
    for (const meta of taskRecipients) grantDeed(ctx, meta, splashDeed);
    tasksMet.push(splashDeed);
  }
  const bellDeed = BELL_TASKS[mob.templateId];
  if (bellDeed && !st?.bellTainted) {
    for (const meta of taskRecipients) grantDeed(ctx, meta, bellDeed);
  }
  if (mob.templateId === 'nythraxis_scourge_of_thornpeak' && !st?.rageResolved) {
    for (const meta of taskRecipients) grantDeed(ctx, meta, 'dgn_nythraxis_wardens');
  }
  // Lantern Hall's weekly contracts ride the same credit: the kill's eligible roster, the
  // encounter's recipients and the tasks met (src/sim/guild_contracts.ts)
  onKillForGuildContracts(
    ctx,
    mob,
    inst?.difficulty === 'heroic',
    eligible,
    taskRecipients,
    tasksMet,
    (meta, deedId) => grantDeed(ctx, meta, deedId),
  );
  ctx.deedRuntime.encounters.delete(mob.id);
}

/** Nythraxis raid credit rides the same room roster the raid lockout stamps
 *  (dead raiders in the room included), never the party-XP snapshot. */
export function onNythraxisKillForDeeds(
  ctx: SimContext,
  boss: Entity,
  roomMetas: PlayerMeta[],
): void {
  onDungeonFinalBossKilledForDeeds(ctx, boss, instanceForMob(ctx, boss), roomMetas);
  onDungeonClearedForWeeklyQuests(ctx, FINAL_BOSS_DUNGEONS[boss.templateId], roomMetas);
  emitReferralBossEvidence(ctx, boss, roomMetas);
}

/** World-boss credit: the loot-roster snapshot (never pruned by dying). */
export function onWorldBossKilledForDeeds(
  ctx: SimContext,
  mob: Entity,
  contributors: PlayerMeta[],
): void {
  // Per-boss credit, matched on template id. An explicit branch per boss rather than a
  // table because the deeds differ in SHAPE: only Thunzharr has an unbroken-run deed, so a
  // table would carry optionals most bosses never use.
  // Old Thatchgrin (Gourdlight Eve's field boss): his seasonal feat (feat_old_thatchgrin).
  if (mob.templateId === THATCHGRIN_ID) {
    for (const meta of contributors) {
      bumpDeedStat(ctx, meta, 'thatchgrinKills', 1);
      // the whole-event checklist's leaf (feat_gourdlight_eve_complete)
      markVisited(ctx, meta, GOURDLIGHT_THATCHGRIN_MARK);
    }
    ctx.deedRuntime.encounters.delete(mob.id);
    return;
  }
  if (mob.templateId === BALGATH_ID) {
    for (const meta of contributors) {
      grantDeed(ctx, meta, 'cmb_balgath');
      bumpDeedStat(ctx, meta, 'balgathKills', 1);
    }
    ctx.deedRuntime.encounters.delete(mob.id);
    return;
  }
  if (mob.templateId !== THUNZHARR_ID) return;
  const st = ctx.deedRuntime.encounters.get(mob.id);
  for (const meta of contributors) {
    grantDeed(ctx, meta, 'cmb_thunzharr');
    bumpDeedStat(ctx, meta, 'thunzharrKills', 1);
    if (!st?.diedKeys.has(deedCharKey(meta))) grantDeed(ctx, meta, 'cmb_thunzharr_unbroken');
  }
  ctx.deedRuntime.encounters.delete(mob.id);
}

/** The delayed bog_bloat death-throes blast resolved: a credited kill where
 *  the blast dealt the credited player no damage is a clean kill. */
export function onBloatDetonatedForDeeds(
  ctx: SimContext,
  corpse: Entity,
  damagedPids: readonly number[],
): void {
  const creditedPid = ctx.deedRuntime.bloatPending.get(corpse.id);
  if (creditedPid === undefined) return;
  ctx.deedRuntime.bloatPending.delete(corpse.id);
  if (damagedPids.includes(creditedPid)) return;
  const meta = ctx.players.get(creditedPid);
  if (meta) bumpDeedStat(ctx, meta, 'bloatCleanKills', 1);
}

/** Fall damage killed the player (the sim-side motion deps wrapper observes
 *  the 'Falling' label so the shared pure kernel stays untouched). */
export function onFallDeathForDeeds(ctx: SimContext, e: Entity): void {
  const meta = ctx.players.get(e.id);
  if (meta) grantDeed(ctx, meta, 'hid_fall_death');
}

// ---------------------------------------------------------------------------
// Arena / Fiesta sites
// ---------------------------------------------------------------------------

/** A Fiesta bout counts for deeds only when it is a real matchmade bout:
 *  every seated combatant is human. Offline practice bouts are staged with
 *  bots (Sim.fiestaBotPids, exposed as a live seam view); the online server
 *  never seats fiesta bots, so online bouts always pass. */
export function fiestaBoutCountsForDeeds(ctx: SimContext, match: ArenaMatch): boolean {
  const pids = [...match.teamA, ...match.teamB];
  return pids.every((pid) => !ctx.fiestaBotPids.includes(pid));
}

/** Fiesta takedown moments (real bouts only): the sim-side doublekill window
 *  and shutdown conditions, not the word-cue else-if chain, and the personal
 *  five-takedown bout tally. */
export function onFiestaTakedownForDeeds(
  ctx: SimContext,
  match: ArenaMatch,
  killerPid: number,
  opts: { rapid: boolean; victimStreak: number; killerKills: number },
): void {
  if (!fiestaBoutCountsForDeeds(ctx, match)) return;
  const meta = ctx.players.get(killerPid);
  if (!meta) return;
  if (opts.rapid) grantDeed(ctx, meta, 'pvp_fiesta_double');
  if (opts.victimStreak >= 3) grantDeed(ctx, meta, 'pvp_fiesta_shutdown');
  if (opts.killerKills >= 5) grantDeed(ctx, meta, 'pvp_fiesta_five_kills');
}

/** A ring power-up grab (real bouts only) feeds the pinned coverage marks. */
export function onFiestaPowerupForDeeds(
  ctx: SimContext,
  match: ArenaMatch,
  pid: number,
  defId: string,
): void {
  if (!fiestaBoutCountsForDeeds(ctx, match)) return;
  const meta = ctx.players.get(pid);
  if (meta) markVisited(ctx, meta, `fiesta:${defId}`);
}

/** Arena match resolution: ranked standings feed the meter deeds (marked
 *  dirty here so rating bands grant the same tick), the first-match grant
 *  covers draws the win/loss meters cannot see, and the Fiesta end-of-bout
 *  moments resolve while the augment picks are still on the meta.
 *  completedBout is false when the bout ended on a forfeit: the win-family
 *  grants and the ranked branch still count (mirroring the ranked ladder,
 *  so a disconnect cannot grief an earned win), but the full-bout deed
 *  requires the bout to run to completion (a timeout is a completed bout). */
export function onArenaMatchEndForDeeds(
  ctx: SimContext,
  match: ArenaMatch,
  winnerTeam: 'A' | 'B' | null,
  completedBout: boolean,
): void {
  const ranked = !match.fiesta && !match.yumi;
  const pids = [...match.teamA, ...match.teamB];
  if (ranked) {
    for (const pid of pids) {
      const meta = ctx.players.get(pid);
      if (!meta) continue;
      grantDeed(ctx, meta, 'pvp_arena_first_match');
      // Ratings and win/loss meters moved before this call: full pass.
      markDeedsDirty(ctx, pid);
    }
    return;
  }
  if (match.fiesta && fiestaBoutCountsForDeeds(ctx, match)) {
    const winners = winnerTeam === 'A' ? match.teamA : winnerTeam === 'B' ? match.teamB : [];
    if (completedBout) {
      for (const pid of pids) {
        const meta = ctx.players.get(pid);
        if (meta) grantDeed(ctx, meta, 'pvp_fiesta_first_bout');
      }
    }
    for (const pid of winners) {
      const meta = ctx.players.get(pid);
      if (!meta) continue;
      grantDeed(ctx, meta, 'pvp_fiesta_first_win');
      // One pick per wave, three waves: the structural bout maximum. Picks
      // are still on the meta here; returnFromArena clears them later.
      if (meta.fiestaAugments.length === 3) grantDeed(ctx, meta, 'pvp_fiesta_full_build');
    }
  }
}

// ---------------------------------------------------------------------------
// Vale Cup sites: REMOVED with the minigame (the New Eastbrook program,
// docs/design/eastbrook-revamp/master-plan.md). The vale cup deed CATALOG
// rows stay retired-in-place: their meters persist on PlayerMeta and the
// meter map below keeps historical progress readable, but no live site
// grants them anymore.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Delve sites
// ---------------------------------------------------------------------------

/** A delve clear credited to one member: the clear predicates re-evaluate,
 *  and a Heroic run whose whole-run roster watermark never saw a second
 *  player is the solo-clear restriction task. */
export function onDelveClearForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  run: { tierId: string; deedMaxParty?: number },
): void {
  // delveClears (and the lore ledger) moved in the caller: full pass.
  markDeedsDirty(ctx, meta.entityId);
  if (run.tierId === 'heroic' && (run.deedMaxParty ?? 1) <= 1) {
    grantDeed(ctx, meta, 'dlv_solo_heroic');
  }
}

// ---- The roguelike descent (delves/descent.ts) ----

/** Elite-floor elites, keyed by template id: their floor fell with the player in it. */
export const DESCENT_ELITE_DEEDS: Record<string, string> = {
  reliquary_ossuary_castellan: 'dlv_elite_castellan',
  reliquary_gravecall_hierophant: 'dlv_elite_hierophant',
  litany_silt_colossus: 'dlv_elite_colossus',
  litany_drowned_precentor: 'dlv_elite_precentor',
};

/** A descent's elite floor fell with this player present. */
export function onDescentEliteClearedForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  eliteMobId: string,
): void {
  const deedId = DESCENT_ELITE_DEEDS[eliteMobId];
  if (deedId) grantDeed(ctx, meta, deedId);
}

/** A player woke a Resonance (three Votives of one Vow). */
export function onDescentResonanceForDeeds(ctx: SimContext, meta: PlayerMeta): void {
  grantDeed(ctx, meta, 'dlv_resonance');
}

/** A player finished a descent: the cursed finish (an altar curse or an Omen held),
 *  and the Heroic no-Candle-lost task. */
export function onDescentFinishForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  finish: { tierId: string; cursed: boolean; candlesSpent: number },
): void {
  if (finish.cursed) grantDeed(ctx, meta, 'dlv_omen_finish');
  if (finish.tierId === 'heroic' && finish.candlesSpent === 0) {
    grantDeed(ctx, meta, 'dlv_heroic_unscathed');
  }
}

/** The Endless floor that earns the secret Riftbound Boulder deed, the deed, and
 *  the mount it hands over. */
export const ENDLESS_BOULDER_DEPTH = 250;
const ENDLESS_BOULDER_DEED = 'hid_riftbound_boulder';
const ENDLESS_BOULDER_REINS = 'reins_riftbound_boulder';

/** A player cleared an Endless floor at this overall depth (the board's number).
 *  Every milestone at or below it is granted; floor 250 also earns the secret
 *  Riftbound Boulder deed and, the first time, the Boulder's reins. A build
 *  without the mount grants the deeds alone. */
export function onDescentEndlessDepthForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  depth: number,
): void {
  for (const m of ENDLESS_MILESTONES) {
    if (depth >= m.depth) grantDeed(ctx, meta, m.deedId);
  }
  if (depth < ENDLESS_BOULDER_DEPTH) return;
  if (!grantDeed(ctx, meta, ENDLESS_BOULDER_DEED)) return;
  if (!ITEMS[ENDLESS_BOULDER_REINS]) return;
  ctx.addItem(ENDLESS_BOULDER_REINS, 1, meta.entityId, { source: `deed:${ENDLESS_BOULDER_DEED}` });
}

/** A player's earned descent unlocks changed: the whole-ladder deed. */
export function onDescentUnlocksForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  earned: number,
  total: number,
): void {
  if (total > 0 && earned >= total) grantDeed(ctx, meta, 'dlv_descent_ladder');
}

/** A lockpick session ended in success: the premium-ante flawless solve, and
 *  the hidden Bountiful Coffer crack. */
export function onLockpickSuccessForDeeds(
  ctx: SimContext,
  ownerPid: number,
  ante: number,
  isCoffer: boolean,
): void {
  const meta = ctx.players.get(ownerPid);
  if (!meta) return;
  if (ante === 1) grantDeed(ctx, meta, 'dlv_tumbler_premium');
  if (isCoffer) grantDeed(ctx, meta, 'hid_bountiful_coffer');
}

/** The Drowned Litany rite finale completed on the last correct touch. */
export function onRiteFinaleForDeeds(ctx: SimContext, pid: number, mistakes: number): void {
  if (mistakes !== 0) return;
  const meta = ctx.players.get(pid);
  if (meta) grantDeed(ctx, meta, 'dlv_rite_flawless');
}

/** The rank 3 companion boon actually saved someone. */
export function onCompanionReviveForDeeds(ctx: SimContext, ownerPid: number): void {
  const meta = ctx.players.get(ownerPid);
  if (meta) grantDeed(ctx, meta, 'hid_companion_save');
}

// ---------------------------------------------------------------------------
// Social / chat / interaction sites
// ---------------------------------------------------------------------------

/** An NPC talk resolved (the interact path). Chroniclers feed their visited
 *  mark; Saul additionally advances his consecutive-talk counter, which any
 *  other NPC talk resets (session-scoped by design). */
export function onNpcTalkedForDeeds(ctx: SimContext, meta: PlayerMeta, templateId: string): void {
  if ((CHRONICLER_TEMPLATE_IDS as readonly string[]).includes(templateId)) {
    markVisited(ctx, meta, `npc:${templateId}`);
  }
  if (templateId === SAUL_TEMPLATE_ID) {
    const talks = (ctx.deedRuntime.saulTalks.get(meta.entityId) ?? 0) + 1;
    ctx.deedRuntime.saulTalks.set(meta.entityId, talks);
    if (talks >= SAUL_TALKS_REQUIRED) grantDeed(ctx, meta, 'hid_saul_footnote');
  } else {
    ctx.deedRuntime.saulTalks.delete(meta.entityId);
  }
}

/** Doing business with a banker (the interact bank arm or any successful
 *  bank operation) marks that branch of the Gilded Strongbox. */
export function onBankerBusinessForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  bankerTemplateId: string,
): void {
  markVisited(ctx, meta, `npc:${bankerTemplateId}`);
  // A banker is still an NPC conversation as far as Saul's ledger cares.
  ctx.deedRuntime.saulTalks.delete(meta.entityId);
}

/** A successful fishing cast resolved to a real fish (weeds and boots do not
 *  count) in `zoneId`'s waters. */
export function onFishCaughtForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  zoneId: string,
  itemId: string,
): void {
  if ((ZONE_FISH[zoneId] ?? []).includes(itemId)) markVisited(ctx, meta, `fish:${zoneId}`);
}

/** A harvest collected a SURVIVING crop from a farm bed in `zoneId` (withered
 *  plots pay husks, never a chronicle: the fish rule that weeds and boots do
 *  not count). Writes the farm:<zone> mark the chr_ first-harvest chronicle
 *  deeds read. Marks only, zero rng, draw-order neutral (the deed-credit
 *  line in src/sim/professions/CLAUDE.md). */
export function onCropHarvestedForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  zoneId: string,
  cropId?: string,
): void {
  if (FARM_CHRONICLE_ZONES.includes(zoneId)) markVisited(ctx, meta, `farm:${zoneId}`);
  // The per-crop collection mark (masterwrought DECISION E). Gated on the
  // catalog so a crop id that is not a shipped crop can never mint a mark: the
  // namespace has to stay bounded, which is the same rule the zone list above
  // follows and what the namespace assertion in the deeds tests exists for.
  if (cropId !== undefined && FARM_CROP_IDS.has(cropId)) {
    markVisited(ctx, meta, `farm_crop:${cropId}`);
  }
}

/** A plain /roll (classic 1-100 bounds) landed exactly 100. */
export function onChatRollForDeeds(
  ctx: SimContext,
  pid: number,
  lo: number,
  hi: number,
  result: number,
): void {
  if (lo !== 1 || hi !== 100 || result !== 100) return;
  const meta = ctx.players.get(pid);
  if (meta) grantDeed(ctx, meta, 'hid_roll_hundred');
}

/** A /cheer resolved with a living Yumi in earshot. The cat entity only
 *  exists during a Protect Yumi bout, so proximity already implies a live
 *  match; works for fighters and walk-up spectators alike. */
export function onCheerForDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  e: Entity,
  yumiTemplateId: string,
  range: number,
): void {
  for (const ent of ctx.entities.values()) {
    if (ent.kind !== 'mob' || ent.dead || ent.templateId !== yumiTemplateId) continue;
    if (dist2d(ent.pos, e.pos) <= range) {
      grantDeed(ctx, meta, 'hid_yumi_cheer');
      return;
    }
  }
}

// Mark namespaces every visited entry must belong to (asserted by the deeds
// tests so no unbounded key source can ever feed the set).
export const VISITED_MARK_NAMESPACES = [
  'poi',
  'gather',
  'fish',
  'npc',
  'slain',
  'quality',
  'fiesta',
  'dungeon',
  'witness',
  // Rare gather-event finds (the marks were authored dormant before their
  // deed consumers): the three node flavors written by announceGatherRareEvent
  // plus the corpse-harvest perfect_specimen jackpot. Registering the
  // namespace also lets restoreDeedStats keep marks an older save
  // already carries (they serialized fine but were dropped on load while the
  // namespace was unregistered).
  'gather_event',
  // Per-craft rare-tier milestones (issue #2055): the first rare-or-better
  // output a player crafts IN THAT CRAFT (professions/crafting.ts craftItem).
  'craft_rare',
  // Lifetime masterwork procs (first ever, then first per craft), written on
  // the same arm as the Reliquary mark in professions/crafting.ts. The visit
  // is the durable proof of the proc, so it must survive a save: without the
  // namespace registered it would serialize fine and be dropped on load,
  // exactly the gather_event bug above, and the mark could never refill.
  'masterwork',
  // Farming celebration marks (the celebrations phase): farm:planted, the
  // first-planting proof written at plant success, and the farm:<zone>
  // first-harvest chronicle marks (onCropHarvestedForDeeds above), both
  // written from professions/farming.ts. Registered so restoreDeedStats
  // keeps them across saves (the gather_event lesson above).
  'farm',
  // Per-CROP first-harvest marks, farm_crop:<cropId>, the collection behind
  // col_farm_roster (masterwrought DECISION E). A separate namespace from
  // 'farm' above on purpose: that one is zone-keyed and closed at four, this
  // one is crop-keyed and grows with the catalog, so keeping them apart is
  // what lets each be reasoned about on its own.
  //
  // REGISTERING IT IS THE WHOLE POINT, not bookkeeping. An unregistered
  // namespace serializes fine and is silently DROPPED by restoreDeedStats on
  // load, so the collection could never refill and the deed would be
  // unearnable for anyone who logs out mid-roster. That is the gather_event
  // and masterwork bug twice over; tests/deeds_content.test.ts pins the round
  // trip rather than trusting this comment.
  'farm_crop',
  // The apex feast craft mark (masterwrought Phase 11k), written at the same
  // craft-credit arm as craft_rare and masterwork above. ONE key today,
  // 'apex_feast:crafted', deliberately bounded rather than keyed per feast id:
  // the deed asks whether a player has cooked an apex feast at all, and the
  // three rungs are the same act with a different plate on it, so a per-id key
  // would write three permanent entries where the question has one answer.
  //
  // REGISTERED FOR THE USUAL REASON, which this packet has now paid for three
  // times (gather_event, masterwork, farm_crop): an unregistered namespace
  // serializes fine and is silently DROPPED by restoreDeedStats on load, so the
  // mark could never refill and the deed would be unearnable for anyone who
  // logs out after the craft. tests/deeds_content.test.ts pins the round trip
  // rather than trusting this comment.
  'apex_feast',
  // Scheduled ferry crossings (transport_ferry.ts), one mark per direction,
  // ferry:<from berth>_<to berth>, written when a living passenger steps off
  // at the destination. Registered so a save keeps a one-way crossing until
  // the return trip completes the deed.
  'ferry',
  // Gourdlight Eve's whole-event checklist (content/gourdlight_eve_deeds.ts): knocks,
  // frights per town, errands, the Thatchgrin kill and the pumpkin hunt, every id built
  // from the event's own tables (seasonal/gourdlight_deed_marks.ts writes them).
  // Registered so a save keeps a half-done checklist across sessions and editions.
  'gourdlight',
] as const;
