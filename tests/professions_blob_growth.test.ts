// Phase 16 item 4: the gear-heavy character-blob growth bound
// (docs/design/professions-tuning-packet-review.md). Builds the WORST-CASE
// professions blob (every field at its plausible ceiling: all live nodes on
// cooldown, every recipe known, every craft and gathering skill capped, all
// three slottable tool-effect slots filled with maximum-length crafter names,
// every archetype pair attuned and hobby-quested, full town focus, every
// cadence window live), settles it to a fixed point through the REAL
// serialize-load-serialize path, and asserts a byte ceiling plus the per-field
// entry caps that make the growth model linear-in-content rather than
// unbounded-per-player. The fixture is a conservative PER-FIELD ceiling
// envelope, not a claim that one character simultaneously reaches every one
// of those states at once (knowing every recipe and having finished every
// repeatable quest cadence, for instance, are not jointly reachable in
// live play): each field is independently maxed so its own entry cap is
// exercised, while the crafted gear payloads and worn cap-slot counts it
// measures stay individually legal on their own.
//
// The gear-heavy bound protects the save path: at 1,000 online the server writes every
// blob whole every 30 s (no dirty tracking), so professions bytes multiply
// straight into autosave write volume. The two content-scaled fields grow at
// roughly 26 bytes per authored node (nodeHarvestCooldowns) and 29 bytes per
// recipe (knownRecipes): a complete new zone (18 nodes) costs about 470 bytes
// of worst case, a starter zone (6) about 155. When authored content pushes
// the settled ceiling past the bound, re-mint it HERE with the measured value
// and record the move (the tests/professions_node_persist.test.ts 2048->4096
// precedent), rather than loosening it ahead of need.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTER_BLOB_WARN_BYTES } from '../server/character_blob_size';
import { BACKPACK_SLOTS, BAG_SOCKETS, bagCapacity } from '../src/sim/bags';
import {
  BANK_BAG_SOCKETS,
  BANK_BASE_SLOTS,
  BANK_MAX_BONUS_SLOTS,
  BANK_PURCHASED_SLOTS_MAX,
  BANK_STORAGE_KEY_MAX_LENGTH,
} from '../src/sim/bank';
import { CLASSES } from '../src/sim/content/classes';
import {
  CRUCIBLE_COLLECTION_ITEMS,
  CRUCIBLE_COLLECTION_PATTERNS,
  CRUCIBLE_COLLECTION_RECIPES,
} from '../src/sim/content/crucible_collections';
import { DEEDS } from '../src/sim/content/deeds';
import { ENCHANTS } from '../src/sim/content/enchants';
import { FARM_CROPS } from '../src/sim/content/farm_crops';
import { FARM_BED_IDS } from '../src/sim/content/farm_patches';
import { GATHER_NODES } from '../src/sim/content/gather_nodes';
import { MEMBERSHIP_ITEMS } from '../src/sim/content/membership';
import {
  CRAFT_RING,
  GATHERING_PROFESSION_IDS,
  GATHERING_PROFESSIONS,
  HARVEST_COMPONENT_ITEMS,
} from '../src/sim/content/professions';
import { SEASON2_JEWELRY_IDS } from '../src/sim/content/pvp_honor_season2';
import { recipeById } from '../src/sim/content/recipes';
import { REFERRAL_ITEMS } from '../src/sim/content/referral';
import { REFERRAL_STAMP_ITEMS } from '../src/sim/content/referral_rewards';
import {
  RELIQUARY_ITEM_TO_PAGES,
  RELIQUARY_MARK_IDS,
  RELIQUARY_PAGES,
} from '../src/sim/content/reliquary';
import { RIFTFORGED_BAND_ITEMS, RIFTFORGED_GEM_ITEMS } from '../src/sim/content/rift/band_items';
import { RIFTFORGED_BAND_RECIPES } from '../src/sim/content/rift/band_recipes';
import { defaultBuild, MAX_LOADOUTS, SAVED_LOADOUT_BAR_SLOTS } from '../src/sim/content/talents';
import { ALL_RECIPES, DELVES, DUNGEONS, ITEMS, QUESTS } from '../src/sim/data';
import { VISITED_MARK_NAMESPACES } from '../src/sim/deeds';
import {
  canEquipItemInSlot,
  MASTERWROUGHT_EQUIP_CAP,
  MASTERWROUGHT_LEGENDARY_CAP,
} from '../src/sim/equipment_rules';
import type { MaterialComposition } from '../src/sim/material_sources';
import {
  VAULT_UPGRADE_RUNGS,
  vaultCapacityPerMaterial,
  vaultMaterialIds,
} from '../src/sim/materials_vault';
import {
  ARCHETYPE_PAIR_TARGETS,
  craftsForPairTarget,
  hobbyCandidatesForPair,
} from '../src/sim/professions/archetype';
import { enchantedPayloadFor } from '../src/sim/professions/enchanting';
import { FARM_MAX_GROW_MS } from '../src/sim/professions/farm_persist';
import { NODE_HARVEST_TABLE } from '../src/sim/professions/gathering';
import { MAX_LEGENDARY_NAME_LENGTH } from '../src/sim/professions/legendary_name';
import { perfectedBonusStats } from '../src/sim/professions/perfecting';
import { withPerfectingBonus } from '../src/sim/professions/perfecting_bonus';
import { MAX_CRAFTED_BY_LENGTH, slotToolEffectRefused } from '../src/sim/professions/tools';
import { MAX_KNOWN_RECIPE_ID_LENGTH, MAX_KNOWN_RECIPE_IDS } from '../src/sim/professions/training';
import { type CharacterState, type PlayerMeta, Sim } from '../src/sim/sim';
import {
  ALL_EQUIP_SLOTS,
  DEED_STAT_KEYS,
  type EquipSlot,
  type InvSlot,
  type ItemInstancePayload,
  MAX_LEVEL,
} from '../src/sim/types';
import { WORLD_BOSSES, worldBossLockoutId } from '../src/sim/world_boss';
import {
  resolveNamedImportSpecifier,
  saveFragmentReturnKeys,
  stateLiteralSpreadKeys,
} from './helpers/save_fragment_keys';
import { stripComments } from './helpers/strip_comments';
import { EMPTY_TEST_WORLD } from './sim_shared';

// This file never spawns, targets, or asserts on a camp, npc, or ground
// object: every expect() resolves to a static content-table length/id, a
// literal the test itself assigns, or a self-consistency check between two
// settle passes of the SAME world config. EMPTY_TEST_WORLD keeps zones,
// terrain, props, and playerStart identical to the built-in world (so
// findSafePos/groundPos still settle every fixture the same way) while
// skipping the camp/npc/ground-object population that this file never reads.
const makeSim = (seed = 31, nowMs?: number) =>
  new Sim({
    seed,
    playerClass: 'warrior',
    autoEquip: false,
    world: EMPTY_TEST_WORLD,
    ...(nowMs === undefined ? {} : { lockoutNowMs: () => nowMs }),
  });

// A fixed EPOCH clock for the byte-MEASURE arm (11d DB review, F2): the
// production anchors are 13-digit epoch milliseconds, and an offline-anchored
// fixture (plantedAtMs re-anchored to 1) understates every farm row by 16
// bytes, 368 across the 23 beds, more than the tracking band is wide. The
// value is 2026-01-01T04:00Z so the craftDaily stamp date and the clock agree
// whatever the gate consults. Threaded through ceilingSim AND the measure
// arm's settle sims so no re-anchor fires and the fixed point holds at full
// anchor width; every other arm keeps the offline clock (they assert caps and
// complements, not bytes).
const CEILING_EPOCH_MS = 1_767_240_000_000;

// The professions-owned key list, mirrored from the roundtrip sweep. The
// scrape test below pins the two lists together so neither can silently
// learn a field the other misses.
const PROFESSIONS_BLOB_FIELDS = [
  'professions',
  'gatheringProficiency',
  'toolEffectSlots',
  'nodeHarvestCooldowns',
  'craftSkills',
  'knownRecipes',
  'equipmentInstance',
  'recipesGrandfathered',
  'masteryResetApplied',
  'proficiencyDisplayHealApplied',
  'townFocus',
  'archetype',
  'questCadence',
  'tierMailSent',
  'questedHobbies',
  'profTierTutorialSent',
  'guildLetterSent',
  'craftDaily',
  'farmPlots',
] as const;

// Every CharacterState key this serializer writes that is NOT professions
// state. Pinned as a literal so the complement test below can assert that
// the two lists TOGETHER cover the whole blob: a new field must be
// classified into one of them, or it stays invisible to this bound. Ordered
// as serializeCharacter writes them (src/sim/sim.ts), conditional keys
// included, since a key absent from the fixture is harmless here while a
// missing one is not.
const NON_PROFESSIONS_BLOB_FIELDS = [
  // Per-link reward receipts and the bounded inviter tier mask, never crafting state.
  'referralRewards',
  'referralInviterRewards',
  // The buddy collection (src/sim/buddies.ts): owned, last and custom names.
  'buddies',
  // Written by the SERVER, not by serializeCharacter: server/game.ts stamps
  // state.jail onto the serialized blob before persisting, so no sim fixture
  // can arm it and the source scrape below cannot see it either. Classified
  // here explicitly so the complement pin stays honest about the one key
  // that enters the blob outside the serializer.
  'jail',
  'contentRevision',
  'materialGathererIdentity',
  'level',
  'xp',
  'lifetimeXp',
  'honor',
  'lifetimeHonor',
  'honorArenaDaily',
  'worldPvp',
  // The World PvP Skull Bag's stored skulls (src/sim/pvp/skull_bag.ts).
  'skullBag',
  'prestigeRank',
  'unlockedMilestones',
  'restedXp',
  'totalPlayedSeconds',
  'copper',
  'hp',
  'resource',
  'pos',
  'facing',
  'dead',
  'ghost',
  'corpsePos',
  'resSickness',
  'unstuckSickness',
  // Persisted buffs (src/sim/aura_persist.ts auraSaveFragment): bounded by
  // MAX_PERSISTED_AURAS and absent while no buff is worn.
  'auras',
  'equipment',
  'inventory',
  'bags',
  'bank',
  'vault',
  'vendorBuyback',
  'questLog',
  // Paused helper cosmetics are retained as bounded character progression.
  'queueRewards',
  'questsDone',
  'worldQuests',
  // Faction standing rows (src/sim/factions.ts), persisted beside the
  // world-quest log they are earned from.
  'factions',
  // Faction currencies (src/sim/factions.ts awardFactionCurrency), the
  // world-quest payout spent at the faction quartermasters: persisted beside
  // the standing rows, world-quest state, never professions state.
  'factionCurrencies',
  // The weekly emissary's pick (src/sim/weekly_quests.ts), beside the world
  // quests it stands next to.
  'weeklyQuest',
  // Seasonal events (src/sim/seasonal/): the day's trick-or-treat knocks and
  // the worn pumpkin head; a bounded ledger (64 ids), never professions state.
  'seasonal',
  'arenaRating',
  'arenaWins',
  'arenaLosses',
  'arena1v1Rating',
  'arena1v1Wins',
  'arena1v1Losses',
  // The W-L-D draws counters (v0.36.0): persisted beside their bracket's
  // wins/losses; classified here at the Phase 21 QA release sync because
  // the release change landed without this guard's row.
  'arena1v1Draws',
  'arena2v2Rating',
  'arena2v2Wins',
  'arena2v2Losses',
  'arena2v2Draws',
  // The battleground group, written together behind one conditional spread.
  'bgRating',
  'bgWins',
  'bgLosses',
  'bgDraws',
  'bgCaptures',
  'weaponStowed',
  'helmHidden',
  'vcupWins',
  'vcupLosses',
  'vcupDraws',
  'vcupGuildWins',
  'vcupGuildLosses',
  'vcupBetWins',
  'vcupBetLosses',
  'vcupBetNet',
  'talents',
  'loadouts',
  'activeLoadout',
  'raidLockouts',
  'pet',
  'cooldowns',
  'skin',
  'skinCatalog',
  'mountSkinId',
  'pendingSkinRank',
  'pendingSkinCatalog',
  'pendingSkinItemId',
  'mountTrainingFeePaid',
  'ridingTrained',
  'ridingTier',
  'pbeBoostKit',
  'delveMarks',
  'delveClears',
  'companionUpgrades',
  'delveLoreUnlocked',
  'delveDaily',
  'heroicDaily',
  // Masterwrought phase 04: the material income gates (content-cardinality
  // bounded, reset per reset day) and the ember week anchor (a fixed date).
  'wyrmfallDaily',
  'emberWeekAnchor',
  'mailWelcomed',
  // The tutorial island's one-shot spawn-greeting latch (sim/tutorial/
  // greeting.ts): a boolean with zero-default omission, bounded by nature.
  'tutorialGreetingSent',
  'deeds',
  'deedStats',
  'activeTitle',
  'activeBorder',
  'renown',
  // The Reliquary trophy hall, written through an IIFE spread like deedStats.
  'reliquary',
  // The corpse-harvest concentration preference (professions/harvest_preference.ts
  // serializeHarvestPreference): absent while it holds the default "all" pick, so a
  // character who has never narrowed a harvest serializes byte-identically to a
  // pre-feature save. Classified here rather than in the professions field list because
  // it is a per-CORPSE display/consume pick, not a professions skill/craft/gathering
  // record the byte ceiling above ever meant to bound.
  'harvestPreference',
  // Intentional Gathering PR4: the compact tracked-goal selection (goal id plus target),
  // absent while no goal is tracked (see saveGatheringGoal). Classified here rather than in
  // the professions field list DELIBERATELY: the byte ceiling above measures the
  // material-capacity payload (skills, recipes, cooldowns, focus, archetype, farm plots),
  // and this is a single small selection record with no content-scaled growth of its own,
  // so it stays out of that measurement rather than moving the ceiling for it.
  'gatheringGoal',
] as const;

// The settled ceiling measured 8,469 bytes when this bound was re-minted
// (2026-07-30, after the review round grew the fixture honest: every equip
// slot instanced and signed, every cadence window live; that content: 120
// nodes, 79 recipes, 10 ring crafts, 4 gathering professions, 7 cadence
// quests). That measurement iterated the launch-era eleven-slot list; the
// v0.33.0 offhand fix retired it, the fixture now instances all twelve
// live slots (ALL_EQUIP_SLOTS), and the settled ceiling re-measured 8,587
// bytes. The phase 20 density pass took the node count 120 to 156 and the
// settled ceiling to a measured 9,451 bytes with about 277 bytes of headroom
// under the then-current 9,728 bound, and recorded that the next authored
// content growth of any size re-mints the bound with its measured value (the
// tests/professions_node_persist.test.ts 2048 -> 4096 -> 8192 precedent)
// rather than squeezing under it. That growth arrived: the Masterwrought
// phase 05 jewelcrafting base catalog took the recipe count 79 to 88 (nine
// knownRecipes entries) and the settled ceiling to a measured 9,734 bytes,
// six over the old bound, so the bound was re-minted at the next round
// step (10 KiB). The phase 06 inscription base catalog then took the
// recipe count 88 to 94 (six knownRecipes entries) and the settled
// ceiling to a measured 9,889 bytes: the 10 KiB bound HELD with about
// 351 bytes of headroom, so it stayed put. The Masterwrought phase 07
// intermediates then took the recipe count 94 to 104 (ten knownRecipes
// entries, about 259 bytes) and added the craftDaily gate stamp (76
// bytes), settling at a measured 10,224 bytes: sixteen bytes under the
// 10 KiB bound, which one more authored recipe would cross, so the bound
// re-mints at the next round step (12 KiB) per the same precedent. The
// tracking band below becomes TWO-sided at 160 either side of the
// measurement (the one-sided band let this note rot 335 bytes upward with
// no red): the band is the re-measure obligation, forcing the next content
// growth to update this note with its measured value, while the round-step
// ceiling stays the structural bound. The Masterwrought phase 08 apex armor
// catalog then took the recipe count 104 to 114 (ten knownRecipes entries),
// settling at a measured 10,499 bytes: the 12 KiB ceiling holds with about
// 1,789 bytes of headroom, and the band below re-centers on the new
// measurement per the same obligation. Phase 09 took the count 114 to 124
// (ten more ids) and settled at a measured 10,756 bytes. The Masterwrought
// phase 10 apex consumables then took the recipe count 124 to 132 (the
// eight APEX_CONSUMABLE_RECIPES rows: three flasks, three role foods, and
// the two station capstones, about 193 bytes of knownRecipes ids),
// settling at a measured 10,949 bytes: the 12 KiB ceiling holds with about
// 1,339 bytes of headroom, and the band re-centers at 160 either side of
// that measurement. The phase 10 enchants add nothing here: an enchant is
// not a recipe, and equipmentInstance already carries one enchant id per
// slot at the fixture's ceiling whatever the catalog holds.
// The farming absorb (masterwrought Phase 11d) is the next growth, and it is
// a UNION, not an authored phase: the merged shape carries this branch's
// craftDaily/wyrmfallDaily/emberWeekAnchor beside farming's farmPlots, and
// the fixture restores farming's every-bed block whole (the amended 11b
// count-pin row: a bound re-minted around a plotless fixture would sit near
// 11 KiB and stay blind to ~4.7 KiB of farmPlots). Predicted from the two
// parents' chains off the shared 9,451 base: 9,451 + 1,498 (this branch's
// phase 05..10 delta to 10,949) + 4,767 (farming's fifth-profession key plus
// 23 full-width beds to 14,218) = 15,716. Measured 16,206: the +490 is 433
// bytes of the FOURTEEN farming recipe ids (FARM_RECIPES plus growth_tonic)
// that joined knownRecipes AFTER farming's Phase 5 re-measure and rotted
// inside its one-sided band (exactly the rot this file's two-sided band
// exists to stop), plus ~57 bytes attributed to intra-band drift on both
// parents' last measurements.
// THAT ~57 IS NOW MEASURED, at Phase 18 (U-MEASURE), the way the 11d QA said
// it had to be: by re-running each parent's own growth fixture against its own
// tree. Throwaway worktrees at the three SHAs the 11d ledger names (base
// e56707a675, ours d5304a78c4, theirs 8cd964d599), plus the phase-20 density
// tree the two chains were ANCHORED at (5e48d72755) and the 11d merge itself
// (b987df912a). Measured: phase-20 9,451, base 9,469, ours 10,949, theirs
// 14,726, merged 16,206. Two things fall out, and neither of them is drift.
//   - Composed from those MEASURED values against the TRUE merge base, the
//     two-parent sum is exact: ours + theirs - base = 10,949 + 14,726 - 9,469
//     = 16,206, the merged measurement, drift ZERO. The residual was never a
//     property of the blob. It was the cost of quoting two note figures
//     instead of measuring the two trees.
//   - The +490 splits into exactly two named terms. Farming's note lagged its
//     own tree by 508 (14,218 recorded, 14,726 measured), of which 433 is the
//     fourteen farm recipe ids already on record and the remaining 75 is
//     questCadence, which no step of farming's chain ever counted: that parent
//     added two work-order cadence quests, q_prof_workorder_kitchens_rice (30
//     characters, 37 as `"<id>":600,`) and q_prof_workorder_kitchens_wheat
//     (31, 38), and 37 + 38 = 75 exactly. Against that, 18 bytes were
//     DOUBLE-COUNTED: both chains were anchored at the phase-20 tree, whose
//     townFocus record is 18 bytes narrower than the real merge base's (60 to
//     78, and that is the whole base-to-base delta), so a term each parent
//     inherited once entered the prediction twice. 508 - 18 = 490, and
//     75 - 18 = 57.
// The lesson is the anchor, not the arithmetic: a two-parent prediction
// subtracts the MERGE BASE it really has, and reads each parent's TREE rather
// than the last number that parent's note happened to record.
// The bound re-mints at 17 KiB, not 16,384: both parents'
// re-mints left over 1 KiB of headroom (10,224 -> 12 KiB; 14,218 -> 15 KiB)
// and 16,384 would leave 178 bytes, thinner than the tracking band itself.
// The band below re-centers at 160 either side of the 16,206 measurement.
// The 11d DB review then trued the fixture to the production shape and the
// re-measure landed at 16,704, EXACTLY the predicted 16,206 + 130 (the
// fourth tool-effect slot: farming became slottable when the hoe phase
// lifted its refusal arm, F1) + 368 (13-digit epoch anchors on all 23 farm
// rows via CEILING_EPOCH_MS, F2): the 17 KiB ceiling HOLDS with 704 bytes
// of headroom at that measurement, 681 after Phase 11e's re-measure to
// 16,727, and the band re-centers on the new measurement. Two terms
// stay DELIBERATELY unmeasured and recorded instead: the rift-forged
// equipmentInstance payload (~354 B per slot on legitimate endgame copies,
// bounded separately by src/sim/item_instance_load.ts; F3) and craftDaily's
// structural clamp bound (32 ids x 64 chars, ~2.1 KB, far above the one
// oncePerDay recipe content funds today; re-mint when the gated set grows,
// F6). The fixture measures crafted, signed, enchanted, stat-rolled
// instances: the professions-CRAFT worst case, not the rift endgame's.
// F3, DECIDED at Masterwrought Phase 12 (the bound-as-policy work): the
// bound's scope FORMALLY EXCLUDES rift-forged payloads, which belong to
// their own bound: a rift payload is REBUILT from bounded progression inputs
// (rift/progression.ts sanitizeRiftGearInstance, about 461 B per legal copy)
// before the load bound runs, and the src/sim/item_instance_load.ts clamps
// bound the LEGAL shapes (string, key-count, key-length, and the rolled/
// charges subtree ceilings). They are NOT a byte bound for a tampered row:
// an unknown top-level OBJECT key survives whole under the key arms alone,
// the forward-compatibility surface that file deliberately refuses to
// size-police (its header records the doctrine). The fixture models the
// professions-craft worst case, and since Phase 12 that case INCLUDES
// Perfecting: the two Masterwrought cap slots carry the Perfected stamp, the
// R2 bind, and the R5 bonus merged into their rolled stats (ceilingSim
// below). F6, the same phase: a NO-OP, recorded as such. Perfecting mints no
// recipe and gates no craft per day, so the oncePerDay set did not grow and
// craftDaily's structural bound stands exactly as F6 left it.
// Masterwrought phase 13 (the orange promotion) is the "next authored
// growth" the Phase 12 note predicted, and it re-minted the ceiling exactly
// as that note recorded: measured 17,351 (prediction 17,263 + 88 = 17,351,
// drift ZERO; the arithmetic is 24 bytes of `"recipe_deed_of_making",` in
// knownRecipes, 22 of `,"quality":"legendary"` inside the promoted cap
// slot's rolled record, and 42 of `,"name":"A..."` at the full 32-char name
// width), which left 57 bytes under the 17 KiB structural ceiling, thinner
// than one recipe id; per the standing precedent the ceiling re-mints at the
// next round step, 18 KiB = 18432, never a squeeze. F6 stays a no-op at
// phase 13 too: recipe_deed_of_making is deliberately NOT oncePerDay
// (promotion pacing lives in the Perfected walk), so the craftDaily
// structural bound still stands exactly as F6 left it.
// BOTH ARE NOW MEASURED, at Phase 18 (U-MEASURE), and both figures above are
// SUPERSEDED. They were carried as "deliberately unmeasured" for six phases,
// which is exactly how a narrative keeps corroborating a number the tree no
// longer holds.
//   F3, the rift-forged payload: measured through the rebuild the notes name
//   (rift/progression.ts sanitizeRiftGearInstance) with boundTo at production
//   width. The widest LEGAL payload is 422 bytes per slot: tier S (the only
//   tier with two gem slots), both gems, upgradeLevel at its ceiling of 5, an
//   enchant at its one legal value, and a sourceEventId at its 128-character
//   ceiling. A realistic endgame copy, whose event id is a dozen characters,
//   is 306. Neither figure on record reproduces: the "~354 B per slot"
//   above and the Phase 12 note's "about 461 B per legal copy" bracket the
//   measurement without matching it. The SCOPE ruling is untouched: the
//   payload is rebuilt from bounded progression inputs before the load bound
//   runs, so it stays outside this bound and belongs to its own.
//   F6, the craftDaily clamp: the "32 ids x 64 chars, ~2.1 KB" product
//   measures 2,245 bytes, and it is UNREACHABLE. professions/daily_gate_load.ts
//   filters saved stamps against ONCE_PER_DAY_RECIPE_IDS, the live content
//   set, BEFORE the 32-entry slice, so a tampered row cannot carry 32
//   arbitrary 64-character ids at all: it carries at most
//   min(32, oncePerDay recipe count) REAL ids. Content holds exactly one
//   (recipe_quickening_catalyst, unchanged since 11d), so the true ceiling is
//   76 bytes in-blob, which is also what the fixture measures. F6's standing
//   instruction survives, but the quantity it tracks is the CONTENT set's byte
//   cost, never the structural product the membership filter retired.
// Crucible integration re-measure: 18,807 bytes. The prior 18 KiB structural
// ceiling is crossed; 20 KiB is the next step with more than 1 KiB headroom.
const PROFESSIONS_BYTE_CEILING = 20480;

// The TWO Masterwrought cap slots (R6/R16: at most two apex pieces worn)
// carry real collection payloads, including immutable bonus provenance and
// permanent binding. The warrior can wear these mail pieces: requiredClass
// on armor is loot-targeting metadata, while admission checks armor weight.
// The legacy vestment/grimoire fixture did not assign its item ids to the
// equipped map. These ids and every ordinary slot now pass real slot admission.
const PERFECTED_CAP_SLOTS: readonly (readonly [EquipSlot, string])[] = [
  ['chest', 'crucible_healer_mail_chest'],
  ['waist', 'crucible_healer_mail_waist'],
];
const STORED_COLLECTION_ITEM_ID = 'crucible_healer_leather_chest';
const RETAINABLE_KNOWN_IDS = new Set([
  ...ALL_RECIPES.map((recipe) => recipe.id),
  ...Object.values(ENCHANTS)
    .filter((enchant) => enchant.acquisition === 'drop')
    .map((enchant) => enchant.id),
]);

// Phase 13: the Perfected cap slots also carry the orange promotion, the
// LEGAL worst case. Since the Crucible Perfecting retune that is BOTH slots
// (MASTERWROUGHT_LEGENDARY_CAP equals the equip cap): rolled.quality
// 'legendary' plus the player-chosen name at its full MAX_LEGENDARY_NAME_LENGTH
// width on each.
const PROMOTED_CAP_SLOTS: readonly EquipSlot[] = PERFECTED_CAP_SLOTS.slice(
  0,
  MASTERWROUGHT_LEGENDARY_CAP,
).map(([slot]) => slot);
const PROMOTED_CAP_NAME = 'A'.repeat(MAX_LEGENDARY_NAME_LENGTH);

// The R2 bind stamp at PRODUCTION width (Phase 12 QA's boundTo digit-width
// note, reopened qr-18). A live wearer's entity id is the character's
// database id, a Postgres 32-bit serial that reaches ten digits, while this
// offline fixture's own entity id is two: stamping meta.entityId understated
// the term by 8 bytes per cap slot. The load path carries boundTo verbatim
// (item_instance_load.ts names no arm for it and nothing re-binds on load,
// which is also what lets the settle stay a fixed point across sims whose
// own ids differ), so the ceiling stamps the widest legal wearer id.
const PRODUCTION_WIDTH_BOUND_TO = 2_147_483_647;

/** Choose the widest real, slot-compatible enchant payload, not a made-up roll. */
function enchantCeiling(itemId: string, payload: ItemInstancePayload): ItemInstancePayload {
  const def = ITEMS[itemId];
  const candidates = Object.values(ENCHANTS)
    .filter(
      (enchant) =>
        enchant.itemSlot === def.slot && (!enchant.requiresPerfected || payload.perfected),
    )
    .map((enchant) => enchantedPayloadFor(payload, enchant));
  candidates.sort(
    (a, b) =>
      Buffer.byteLength(JSON.stringify(b), 'utf8') - Buffer.byteLength(JSON.stringify(a), 'utf8'),
  );
  // The trinket slot (PR 4173) admits no enchant: no ENCHANTS row names it, so
  // its instance carries the bare payload at the ceiling rather than a made-up
  // roll; every other slot still throws when it finds no legal enchant.
  if (!candidates[0]) {
    if (def.slot === 'trinket') return payload;
    throw new Error(`no legal enchant for ${itemId}`);
  }
  return candidates[0];
}

/** Real crafted collection shape: frozen profile, optional earned progress,
 * and at most one cosmetic promotion per worn set (storage has no equip cap). */
function collectionPayload(
  itemId: string,
  signer: string,
  progressed: boolean,
  promoted: boolean,
): ItemInstancePayload {
  const def = CRUCIBLE_COLLECTION_ITEMS[itemId];
  const recipe = recipeById(`recipe_${itemId}`);
  if (!def || !recipe) throw new Error(`missing collection fixture ${itemId}`);
  let payload = withPerfectingBonus(def, recipe, { signer });
  if (progressed) {
    payload = {
      ...payload,
      perfected: true,
      perfectingBound: true,
      boundTo: PRODUCTION_WIDTH_BOUND_TO,
      rolled: {
        stats: Object.fromEntries(
          Object.entries(payload.perfectingBonus ?? {}).filter(([, value]) => value > 0),
        ),
      },
    };
  }
  if (promoted) {
    if (!progressed) throw new Error('promotion requires earned Perfecting');
    payload = {
      ...payload,
      rolled: { ...payload.rolled, quality: 'legendary' },
      name: PROMOTED_CAP_NAME,
    };
  }
  return enchantCeiling(itemId, payload);
}

function ceilingSim(nowMs?: number): Sim {
  const sim = makeSim(31, nowMs);
  sim.setPlayerLevel(MAX_LEVEL);
  const meta = sim.players.get(sim.playerId) as PlayerMeta;
  // Every gathering skill at its own cap (fishing's is higher by design).
  meta.gatheringProficiency = Object.fromEntries(
    Object.values(GATHERING_PROFESSIONS).map((p) => [p.id, p.maxSkill]),
  ) as PlayerMeta['gatheringProficiency'];
  for (const craft of CRAFT_RING) meta.craftSkills[craft.id] = craft.maxSkill;
  for (const id of RETAINABLE_KNOWN_IDS) meta.knownRecipes.add(id);
  for (const node of GATHER_NODES) {
    meta.nodeHarvestReadyAt[node.id] = sim.time + NODE_HARVEST_TABLE[node.type].respawnSeconds;
  }
  // The three slottable slots (fishing is policy-refused), each carrying the
  // longest crafter name a legal mint can stamp and the wordier confirm mode.
  const longName = 'A'.repeat(MAX_CRAFTED_BY_LENGTH);
  meta.toolEffectSlots = {
    mining: {
      effectId: 'gatherers_cache',
      durability: 30,
      maxDurability: 30,
      craftedBy: longName,
      confirmMode: 'prompt',
    },
    logging: {
      effectId: 'artisans_eye',
      durability: 30,
      maxDurability: 30,
      craftedBy: longName,
      confirmMode: 'prompt',
    },
    herbalism: {
      effectId: 'gatherers_cache',
      durability: 30,
      maxDurability: 30,
      craftedBy: longName,
      confirmMode: 'prompt',
    },
    // Farming became SLOTTABLE when the hoe phase lifted its shipless
    // refusal arm (slotToolEffectRefused's own header); the merged worst
    // case is four slots, not three (11d DB review, F1). confirmMode
    // 'always': farming refuses 'prompt' at the mint, and the two spellings
    // are byte-equal.
    farming: {
      effectId: 'gatherers_cache',
      durability: 30,
      maxDurability: 30,
      craftedBy: longName,
      confirmMode: 'always',
    },
  };
  // The daily craft gate at content size: every oncePerDay recipe stamped
  // for a live window (Masterwrought phase 07). Content-scaled like
  // knownRecipes, and the load clamp filters to live gated ids, so this IS
  // the field's ceiling.
  meta.craftDaily = {
    date: '2026-01-01',
    crafted: new Set(ALL_RECIPES.filter((r) => r.oncePerDay).map((r) => r.id)),
  };
  // Every slot carries a real slot-compatible enchanted item. Crafted rows
  // have legal full-width signatures; the ordinary dropped shield cannot.
  // Two collection pieces replace ordinary gear, never enlarge the equip cap.
  // The fixture and the settle assertion both read ALL_EQUIP_SLOTS, so the
  // list length itself needs a literal pin: a slot silently dropped from the
  // live list would shrink the fixture and the measured ceiling in lockstep.
  // 13 with the trinket slot (PR 4173); the ceilings below were re-minted.
  if (ALL_EQUIP_SLOTS.length !== 13)
    throw new Error('live equip slot list changed; re-mint the ceiling');
  for (const slot of ALL_EQUIP_SLOTS) {
    const ordinary = ALL_RECIPES.map((recipe) => ITEMS[recipe.resultItemId]).find(
      (def) =>
        def &&
        !def.masterwrought &&
        !(def.kind === 'weapon' && def.hand === 'twohand') &&
        canEquipItemInSlot('warrior', def, slot),
    );
    // There is no non-Masterwrought crafted shield. A real unsigned shield
    // fills the offhand; inventing a signed crafting output would not be legal.
    const selected =
      ordinary ??
      Object.values(ITEMS).find(
        (def) => !def.masterwrought && canEquipItemInSlot('warrior', def, slot),
      );
    if (!selected) throw new Error(`no legal ordinary item for ${slot}`);
    meta.equipment[slot] = selected.id;
    meta.equipmentInstance[slot] = enchantCeiling(
      selected.id,
      ordinary ? { signer: longName } : {},
    );
  }
  for (const [slot, apexId] of PERFECTED_CAP_SLOTS) {
    meta.equipment[slot] = apexId;
    meta.equipmentInstance[slot] = collectionPayload(
      apexId,
      longName,
      true,
      PROMOTED_CAP_SLOTS.includes(slot),
    );
  }
  // Every repeatable cadence window live (the first mint never set the field,
  // and the `field in state` measurement filter silently forgave it).
  const cadenceQuests = Object.values(QUESTS).filter((q) => q.repeatCadenceTicks);
  // Seven repeatable cadence quests today (six work orders plus the hobby
  // switch); a shrink below that means the fixture no longer arms every
  // window and must be re-checked.
  if (cadenceQuests.length < 7) throw new Error('cadence quest set shrank; re-check the fixture');
  for (const q of cadenceQuests) meta.questCadence.set(q.id, 600);
  // Full focus budget spread across every component family.
  const components = Object.keys(HARVEST_COMPONENT_ITEMS);
  meta.townFocus = Object.fromEntries(
    components.map((c, i) => [c, i < 4 ? 2 : 1]),
  ) as PlayerMeta['townFocus'];
  const firstPair = craftsForPairTarget(ARCHETYPE_PAIR_TARGETS[0]);
  if (!firstPair) throw new Error('no first archetype pair');
  meta.archetype = {
    activeArchetype: firstPair[0],
    pairedMajor: firstPair[1],
    hobbyCraft: hobbyCandidatesForPair(firstPair[0], firstPair[1])[0],
    attunedPairs: [...ARCHETYPE_PAIR_TARGETS],
    switchCount: 9,
    amendsProgress: 3,
  };
  for (const target of ARCHETYPE_PAIR_TARGETS) {
    const pair = craftsForPairTarget(target);
    if (!pair) throw new Error(`unresolvable pair target ${target}`);
    const hobby = hobbyCandidatesForPair(pair[0], pair[1])[0];
    if (!hobby) throw new Error(`no hobby candidate for ${target}`);
    meta.questedHobbies.set(target, hobby);
  }
  meta.tierMailSent.set(firstPair[0], 2);
  meta.tierMailSent.set(firstPair[1], 2);
  meta.profTierTutorialSent = true;
  meta.guildLetterSent = true;
  // Every garden bed planted at full row width: hidden slots at their widest
  // JSON forms (a full-precision roll, a 32-bit seed), every knob and the
  // notice flag true, and the duration EXACTLY at the tamper ceiling so the
  // load-side clamp is a no-op and the settle stays a fixed point. The
  // fresh-Sim load runs at time 0, where the growth phase's anchor rule
  // re-anchors any positive plant time to the floor of 1 and leaves it there
  // on every later load. Content-scaled like nodeHarvestCooldowns: about 203
  // bytes per authored bed at the Phase 5 crop-ladder re-measure (the settled
  // total lives in the ceiling ledger above). Farming's fixture, restored
  // whole at the absorb per the amended 11b count-pin row: a bound re-minted
  // around a plotless fixture would sit near 11 KiB and stay permanently
  // blind to the largest persisted field this absorb adds.
  if (FARM_BED_IDS.size !== 23) throw new Error('farm bed set changed; re-mint the ceiling');
  // Full width includes the crop id column: the Phase 5 ladder shipped ids
  // longer than vale_wheat, so the worst case plants every bed with the
  // WIDEST id the catalog carries. Derived, with the winner pinned, so a
  // future longer id moves the fixture and forces this ceiling re-read.
  const widestCropId = Object.keys(FARM_CROPS).reduce((a, b) => (b.length > a.length ? b : a));
  if (widestCropId !== 'evergarden_pumpkin')
    throw new Error('widest crop id changed; re-measure and re-mint the ceiling');
  const plantAnchorMs = nowMs ?? 1_000;
  for (const bedId of FARM_BED_IDS) {
    meta.farmPlots.set(bedId, {
      cropId: widestCropId,
      plantedAtMs: plantAnchorMs,
      readyAtMs: plantAnchorMs + FARM_MAX_GROW_MS,
      // The widest LEGAL JSON form of a roll is 24 characters, in DECIMAL
      // notation: JSON.stringify switches to exponential only below 1e-6, so
      // a value in [1e-6, 1e-5) prints "0.00000" plus up to 17 significant
      // digits, one character wider than the widest exponential form (23).
      // And it is MINT-REACHABLE, not hand-edit-only: the production
      // replacement mint fnv1a(`${bedId}:${plantedAtMs}:survival`) / 2^32
      // (farm_persist.ts deriveHiddenSlots) lands in that band about one key
      // in a hundred thousand (verified against the module's own fnv1a with a
      // real-shaped key, a live bed id plus a 13-digit epoch anchor:
      // 'bed_eastbrook_1:1756600100591:survival' lands in the 24-character
      // band). MEASURED since Phase 18 (F4's deliberately-unmeasured
      // note retired, reopened qr-18): the value below is a shortest-roundtrip
      // double inside [0, 1), so clampSurvivalRoll passes it through verbatim
      // and the settle stays a fixed point at the full 24-character width, +5
      // bytes per bed over the old 19-character form.
      survivalRoll: 0.0000012345678901234567,
      yieldSeed: 4_294_967_295,
      compost: true,
      watch: true,
      tonic: true,
      notified: true,
    });
  }
  return sim;
}

function professionsBytes(state: CharacterState): number {
  const subset = Object.fromEntries(
    PROFESSIONS_BLOB_FIELDS.filter((field) => field in state).map((field) => [field, state[field]]),
  );
  return Buffer.byteLength(JSON.stringify(subset), 'utf8');
}

function fieldBytes(state: CharacterState, key: keyof CharacterState): number {
  return Buffer.byteLength(JSON.stringify({ [key]: state[key] }), 'utf8') - 1;
}

/** Byte attribution only: remove this integration's new content ids without
 * changing any payload. This is not an old-binary load compatibility test. */
function withoutCrucibleContent(state: CharacterState): CharacterState {
  const copy = JSON.parse(JSON.stringify(state)) as CharacterState;
  const itemIds = new Set([
    ...Object.keys(CRUCIBLE_COLLECTION_ITEMS),
    ...Object.keys(CRUCIBLE_COLLECTION_PATTERNS),
    'formula_lastflame_zeal',
  ]);
  const recipeIds = new Set([
    ...CRUCIBLE_COLLECTION_RECIPES.map((recipe) => recipe.id),
    'enchant_weapon_lastflame_zeal',
  ]);
  copy.knownRecipes = copy.knownRecipes?.filter((id) => !recipeIds.has(id));
  if (copy.deedStats?.itemsDiscovered)
    copy.deedStats.itemsDiscovered = copy.deedStats.itemsDiscovered.filter(
      (id) => !itemIds.has(id),
    );
  if (copy.reliquary) {
    for (const id of Object.keys(CRUCIBLE_COLLECTION_ITEMS)) delete copy.reliquary.firstFind?.[id];
    copy.reliquary.illuminatedPages = copy.reliquary.illuminatedPages?.filter(
      (id) => id !== 'professions_crucible',
    );
  }
  return copy;
}

/**
 * Arm every NON-professions key the ceiling fixture leaves at its default, so
 * the complement pin below is a decisive floor rather than a documentary list.
 *
 * Why it is needed: the source scrape in that test captures only the FIRST key
 * of each spread it matches, so a multi-key conditional group (the battleground
 * four) is represented by one name and the rest are invisible to it. The armed
 * fixture closes that gap from the other side: every key here really is written
 * by a real serialize, survives a real load, and therefore MUST be classified.
 *
 * The one key no sim fixture can arm is `jail` (the server stamps it after
 * serialization); the allowlist carries it explicitly for that reason.
 *
 * Nothing here moves the byte bound: professionsBytes measures only the
 * PROFESSIONS_BLOB_FIELDS subset.
 */
function armNonProfessionsFields(sim: Sim): void {
  const meta = sim.players.get(sim.playerId) as PlayerMeta;
  const e = sim.entities.get(sim.playerId)!;
  // Honor + the daily arena window (dated today, or the load prunes it as a
  // rolled-over day and the key never reaches the settled state).
  meta.honor = 150;
  meta.lifetimeHonor = 900;
  meta.honorArenaDaily = {
    date: new Date().toISOString().slice(0, 10),
    totalWins: 2,
    winsByOpponent: { warrior: 2 },
    fiestaCompletionsByOpponent: { warrior: 1 },
  };
  // The battleground group: one conditional spread, four keys.
  meta.bgWins = 4;
  meta.bgLosses = 2;
  meta.bgCaptures = 3;
  meta.bgRating = 1600;
  // The Vale Cup groups (three spreads, eight keys).
  meta.vcupWins = 3;
  meta.vcupLosses = 1;
  meta.vcupDraws = 1;
  meta.vcupGuildWins = 2;
  meta.vcupGuildLosses = 1;
  meta.vcupBetWins = 2;
  meta.vcupBetLosses = 1;
  meta.vcupBetNet = 250;
  // Riding + the PBE kit stamp.
  meta.mountTrainingFeePaid = true;
  meta.ridingTrained = true;
  meta.ridingTier = 2;
  meta.pbeBoostKit = 1;
  // Both worn cosmetics, through the real validators (they refuse anything
  // unearned or of the wrong reward kind, so the deeds are earned first).
  meta.deedsEarned.set('prog_veteran', '2026-08-08');
  meta.deedsEarned.set('prog_prestige_10', '2026-08-08');
  sim.setActiveTitle('prog_veteran');
  sim.setActiveBorder('prog_prestige_10');
  // The Reliquary blob (sparse: absent while empty).
  meta.reliquary.marks.add('gather_event:pristine_vein');
  // The Masterwrought material gates (zero-default omission: both need real
  // values or the serializer drops the keys and the survival floor never
  // sees them).
  meta.wyrmfallDaily = { date: '2026-08-11', sources: new Set(['rift']) };
  meta.emberWeekAnchor = '2026-08-11';
  // Entity-side appearance toggles.
  e.weaponStowed = true;
  e.helmHidden = true;
}

describe('the professions blob growth bound (phase 16)', () => {
  it('the field list mirrors the roundtrip sweep exactly, scraped from its source', () => {
    // Two files carry the professions field list (the roundtrip sweep and
    // this bound); this scrape makes drift impossible in either direction.
    // Anchored at the declaration and closed at the first `] as const`, so
    // surrounding prose cannot leak into the capture.
    // Comments stripped first, like every sibling source scrape in this tree
    // (command_schema defines its own stripper for exactly this reason, and
    // farm_verb_reachability imports the shared helper). The block is
    // comment-free today, so this changes nothing now; a `// dropped:
    // 'farmPlots'` note beside a real removal would otherwise keep the two
    // field lists looking identical while they diverged (Phase 11d QA).
    const source = stripComments(
      readFileSync(new URL('./professions_blob_roundtrip.test.ts', import.meta.url), 'utf8'),
    );
    const anchor = source.indexOf('const PROFESSIONS_BLOB_FIELDS = [');
    expect(anchor).toBeGreaterThan(-1);
    const block = source.slice(anchor, source.indexOf('] as const', anchor));
    const scraped = [...block.matchAll(/'([a-zA-Z][a-zA-Z0-9_]*)'/g)].map((m) => m[1]).sort();
    expect(scraped).toEqual([...PROFESSIONS_BLOB_FIELDS].sort());
  });

  it('the settled ceiling honors the byte bound and every entry cap', () => {
    // The fixture promotes MASTERWROUGHT_LEGENDARY_CAP cap slots, every one
    // the equip cap allows since the Crucible Perfecting retune; pin that
    // premise, or a changed sub-cap would silently misstate the worst case by
    // one promotion's bytes (the phase 13 QA test-coverage audit).
    expect(MASTERWROUGHT_LEGENDARY_CAP).toBe(MASTERWROUGHT_EQUIP_CAP);
    const sim = ceilingSim(CEILING_EPOCH_MS);
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    // Settle through one real load (normalizers, one-shot transforms), then
    // prove the result is a fixed point so the measurement is of a REAL
    // steady state, not a pre-normalization inflation. The settle sims carry
    // the SAME epoch clock, or the anchor rule would fold the 13-digit
    // production anchors back to the offline floor and the measurement would
    // understate every farm row (11d DB review, F2).
    const second = makeSim(32, CEILING_EPOCH_MS);
    const pid2 = second.addPlayer('warrior', 'Ceiling', { state: s1 });
    const s2 = second.serializeCharacter(pid2) as CharacterState;
    const third = makeSim(33, CEILING_EPOCH_MS);
    const pid3 = third.addPlayer('warrior', 'CeilingB', { state: s2 });
    const s3 = third.serializeCharacter(pid3) as CharacterState;
    expect(s3).toEqual(s2);
    expect(Object.keys(s3).sort()).toEqual(Object.keys(s2).sort());

    // The fixture really reached every field: an unpopulated field would be
    // silently skipped by the measurement's `field in state` filter (the
    // phase 16 review found questCadence lost exactly this way), and an
    // object- or array-valued field must be NON-EMPTY too, because an empty
    // container satisfies toBeDefined while carrying none of its ceiling.
    for (const field of PROFESSIONS_BLOB_FIELDS) {
      const value = s2[field];
      expect(value, `${field} missing from the settled ceiling`).toBeDefined();
      if (Array.isArray(value)) {
        expect(value.length, `${field} empty at the ceiling`).toBeGreaterThan(0);
      } else if (typeof value === 'object' && value !== null) {
        expect(Object.keys(value).length, `${field} empty at the ceiling`).toBeGreaterThan(0);
      }
    }

    // Entry caps: the two content-scaled fields sit exactly at content size,
    // the per-player fields at their structural caps. These are what keep
    // the blob linear in CONTENT rather than unbounded per player.
    expect(Object.keys(s2.nodeHarvestCooldowns ?? {})).toHaveLength(GATHER_NODES.length);
    expect(s2.knownRecipes ?? []).toHaveLength(RETAINABLE_KNOWN_IDS.size);
    expect(new Set(s2.knownRecipes)).toEqual(RETAINABLE_KNOWN_IDS);
    expect(MAX_KNOWN_RECIPE_IDS).toBe(512);
    // 204 -> 209 recipes and +8 retainable ids at the faction quartermasters
    // (then 209 -> 215 with the six Riftforged Band rows, content/rift/band_recipes.ts)
    // (src/sim/content/faction_vendors.ts, the Buried Hoards merge): five recipes
    // and three formula-taught etchings sold for faction marks.
    expect(new Set(ALL_RECIPES.map((recipe) => recipe.id)).size).toBe(215);
    // 209 with the four learned faction formulas (content/enchants.ts), each
    // a retained `acquisition: 'drop'` enchant id like Zeal; 223 with the six
    // trainer-taught Riftforged Band recipes.
    expect(RETAINABLE_KNOWN_IDS.size).toBe(223);
    expect(RETAINABLE_KNOWN_IDS.size).toBeLessThan(MAX_KNOWN_RECIPE_IDS);
    expect(s2.knownRecipes).toContain('enchant_weapon_lastflame_zeal');
    // Derived from the refusal policy so a profession becoming slottable
    // moves this pin instead of freezing the understatement; the literal 4
    // is pinned beside it so the derivation cannot self-vacuate (11d F1).
    const slottable = GATHERING_PROFESSION_IDS.filter(
      (id) => !slotToolEffectRefused(id, 'gatherers_cache'),
    );
    expect(slottable).toHaveLength(4);
    expect(Object.keys(s2.toolEffectSlots ?? {})).toHaveLength(slottable.length);
    // Content-scaled like knownRecipes: at most one stamp per oncePerDay
    // recipe per day, and the 32-entry load clamp bounds even a tampered row.
    // The floor throw is the file's re-check-the-fixture idiom: at zero
    // flagged recipes the cap self-vacuates to toHaveLength(0) and the
    // presence pin above cannot see an empty crafted array either.
    const gatedRecipeCount = ALL_RECIPES.filter((r) => r.oncePerDay).length;
    if (gatedRecipeCount === 0) {
      throw new Error('no oncePerDay recipe in content; re-check the craftDaily fixture');
    }
    expect(s2.craftDaily?.crafted ?? []).toHaveLength(gatedRecipeCount);
    expect(Object.keys(s2.questedHobbies ?? {})).toHaveLength(ARCHETYPE_PAIR_TARGETS.length);
    // EXACT, not an upper bound: the fixture attunes every authored pair, so
    // a cap pin that tolerated fewer would pass on a normalizer that
    // silently dropped history (the load really does filter this list
    // against the current ring, professions/archetype.ts).
    expect(s2.archetype?.attunedPairs ?? []).toHaveLength(ARCHETYPE_PAIR_TARGETS.length);
    // The tier-mail record is pruned to the ACTIVE pair's two majors on
    // load, which is what keeps it a 2-entry field rather than one that
    // grows a row per craft the character ever touched.
    expect(Object.keys(s2.tierMailSent ?? {})).toHaveLength(2);
    expect(Object.keys(s2.townFocus ?? {})).toHaveLength(
      Object.keys(HARVEST_COMPONENT_ITEMS).length,
    );
    expect(Object.keys(s2.craftSkills ?? {})).toHaveLength(CRAFT_RING.length);
    expect(Object.keys(s2.gatheringProficiency ?? {})).toHaveLength(
      Object.keys(GATHERING_PROFESSIONS).length,
    );
    expect(Object.keys(s2.questCadence ?? {})).toHaveLength(
      Object.values(QUESTS).filter((q) => q.repeatCadenceTicks).length,
    );
    // Every slot but the trinket (PR 4173): trinkets admit no enchant and no
    // crafting signer, so the fixture's empty trinket instance prunes on save.
    expect(Object.keys(s2.equipmentInstance ?? {})).toHaveLength(ALL_EQUIP_SLOTS.length - 1);
    // Content-scaled like the node cooldowns: one row per authored bed, so
    // the field grows with the FARM_PATCHES table, never per player action.
    expect(Object.keys(s2.farmPlots ?? {})).toHaveLength(FARM_BED_IDS.size);
    // The two Perfecting cap-slot rows keep their worst case through the
    // settle: the SHRINK side of the band (the floor sits 380 under the
    // measurement, so deleting the PERFECTED_CAP_SLOTS fixture loop would
    // still pass the band; the content pin here is what reds on that loss).
    expect(PERFECTED_CAP_SLOTS).toHaveLength(MASTERWROUGHT_EQUIP_CAP);
    for (const [slot, itemId] of PERFECTED_CAP_SLOTS) {
      const inst = s2.equipmentInstance?.[slot];
      expect(inst?.perfected, `${slot} keeps the Perfected stamp`).toBe(true);
      expect(inst?.perfectingBound, `${slot} keeps permanent binding`).toBe(true);
      expect(inst?.perfectingBonus).toEqual(
        perfectedBonusStats(ITEMS[itemId], recipeById(`recipe_${itemId}`)!),
      );
      expect(s2.equipment?.[slot]).toBe(itemId);
      expect(canEquipItemInSlot('warrior', ITEMS[itemId], slot)).toBe(true);
      expect(typeof inst?.boundTo, `${slot} keeps the R2 bind`).toBe('number');
      for (const [stat, value] of Object.entries(inst?.perfectingBonus ?? {})) {
        if (value > 0)
          expect(inst?.rolled?.stats?.[stat], `${slot} keeps ${stat}`).toBeGreaterThanOrEqual(
            value,
          );
      }
    }
    // The phase 13 promotion worst case survives the settle too (the same
    // shrink-side reasoning: the floor sits 380 under the measurement, so
    // losing the 88 promotion bytes alone would still pass the band).
    expect(PROMOTED_CAP_SLOTS).toHaveLength(MASTERWROUGHT_LEGENDARY_CAP);
    for (const slot of PROMOTED_CAP_SLOTS) {
      const promoted = s2.equipmentInstance?.[slot];
      expect(promoted?.rolled?.quality, `${slot} keeps its quality`).toBe('legendary');
      expect(promoted?.name, `${slot} keeps its full-width name`).toBe(PROMOTED_CAP_NAME);
    }
    expect(PROMOTED_CAP_NAME).toHaveLength(32);

    // The byte bound itself, on the settled state: the two-sided tracking
    // band around the production-shape measurement (every bed planted
    // full-width at epoch anchor width beside every masterwrought field and
    // all four tool-effect slots; the authoritative narrative lives at the
    // bound's note above). A re-measure obligation, not the structural
    // ceiling: drift past either edge reds here and forces the note to be
    // re-read.
    //
    // RE-MEASURED at Phase 11e: 16,727 bytes, up from 16,704. The whole delta
    // is the crop-id column: evergarden_pumpkin is one character wider than
    // evergarden_greens and the fixture plants it in all 23 beds, so +1 x 23.
    // The BAND ITSELF DID NOT MOVE, because the widening landed inside it;
    // recorded here rather than left at the old figure, since a narrative
    // naming a number the tree no longer holds is what makes a stale bound
    // look corroborated.
    //
    // RE-MEASURED AGAIN at masterwrought Phase 11j: 16,877 bytes, and this
    // time the BAND MOVED, upper edge 16,864 to 16,888. The delta is EXACTLY
    // 24 bytes and it was measured rather than inferred: removing
    // recipe_evergarden_hoe from the corpus and re-running gives 16,853, so
    // the whole of it is `"recipe_evergarden_hoe",` in the knownRecipes array,
    // one id plus its quoting and comma. The band had drifted to within 11
    // bytes of its upper edge across 11f through 11i without anyone re-reading
    // this note, which is the thing worth recording: a single new recipe id
    // was enough to cross it, and the failure looks like a growth regression
    // when it is one row of a content table. The edge moves by the measured
    // delta and no further. That WIDENS the band (the lower edge is unmoved,
    // so 320 becomes 344) and deliberately so: what a tracking band preserves
    // is its HEADROOM above the measurement, 11 bytes before and 11 after, not
    // its width. Keeping the tripwire hugging the measurement is what stops it
    // becoming a budget.
    //
    // AND AGAIN AT masterwrought Phase 11k: 16,924 bytes, upper edge 16,888 to
    // 16,935. The delta is +47 and it is measured the same way rather than
    // inferred: that phase RETIRED one recipe id and minted three, so the
    // arithmetic is minus `"recipe_deepwater_feast",` (25 bytes) plus
    // `"recipe_stonepot_feast",` (24), `"recipe_warspice_feast",` (24) and
    // `"recipe_sageleaf_feast",` (24), which is 72 - 25 = 47 exactly. The
    // headroom above the measurement is kept at 11 bytes for the third time,
    // which is the discipline: the edge tracks the measurement, never the other
    // way round.
    //
    // AND AGAIN AT masterwrought Phase 11l: 17,122 bytes, upper edge 16,935 to
    // 17,133. The delta is +198 and it is the eight trophy consumer recipe ids
    // in knownRecipes, accounted exactly: the quoted-plus-comma cost of each id
    // is its length plus 3, and the eight (recipe_valefire_lantern 26,
    // recipe_oiled_boots 21, recipe_gravewyrm_bone_quiver 31,
    // recipe_hobnail_boots 23, recipe_vale_carving_knife 28,
    // recipe_fenshadow_maul 24, recipe_healing_potion 24,
    // recipe_linen_pouch 21) sum to 198. The phase's review round re-picked
    // the weaponcrafting rung-50 row from recipe_bristleback_maul (26) to
    // recipe_fenshadow_maul (24), predicted 17,124 to 17,122 and measured so.
    // Headroom above the measurement stays 11 bytes, the fourth time running.
    // Since 11l the FLOOR tracks the measurement too: measurement minus 380,
    // the headroom the pre-phase band carried below its own measurement
    // (16,544 under 16,924). The asymmetry IS the discipline: the ceiling
    // tracks growth tightly (11 bytes, less than one id), while the floor is
    // a non-vacuity guard held at the pre-phase slack, so it catches a
    // wholesale shrink (a dropped field, a lost list) rather than one retired
    // id.
    //
    // AND AGAIN AT 11l's second review round: 17,172 bytes, upper edge 17,133
    // to 17,183, floor 16,742 to 16,792. The delta is +50 and it is the two
    // leather trophy consumer ids the round adopted, accounted the same way:
    // recipe_cragmaw_huntcord (23 characters, 26 quoted plus comma) and
    // recipe_cragprowl_belt (21, 24), predicted 17,122 + 50 = 17,172 and
    // measured so. Headroom stays 11 above and 380 below, unchanged.
    //
    // AND AGAIN AT 11l's third fix round: 17,172 bytes, band unchanged. The
    // round re-picked the pelt row's id, recipe_cragmaw_huntcord (23
    // characters, 26 quoted plus comma) out of knownRecipes and
    // recipe_cragwalker_boots in; the round's brief counted the new id at 22
    // and predicted 17,171, the measurement said 17,172, and recounting the
    // id settles it (also 23, 26): the delta is 0. Recorded as the
    // discipline requires, prediction, observation, and the reconciliation.
    //
    // AND AGAIN AT 11l's fourth fix round: 17,171 bytes, upper edge 17,183
    // to 17,182, floor 16,792 to 16,791. The round re-picked the pelt row's
    // id once more, recipe_cragwalker_boots (23 characters, 26 quoted plus
    // comma) out of knownRecipes and recipe_wildgrove_cinch (22, 25) in:
    // predicted 17,172 - 1 = 17,171 and measured so (a temporary exact pin,
    // then restored to the band). Headroom stays 11 above and 380 below.
    //
    // AND AGAIN AT 11l's fifth fix round: 17,171 bytes, band unchanged. The
    // round re-picked the weaponcrafting rung-25 row's id,
    // recipe_vale_carving_knife (25 characters, 28 quoted plus comma) out of
    // knownRecipes and recipe_mirejaw_fang_knife (also 25, 28) in: predicted
    // delta 0, 17,171, and measured so (the same temporary exact pin, then
    // the band restored). The boots' level edit in the same round touches no
    // persisted byte (recipe.level is content, never state).
    //
    // AND AGAIN AT 11l's sixth fix round: 17,143 bytes, upper edge 17,182 to
    // 17,154, floor 16,791 to 16,763. The round output-excluded the chipped
    // tusk and DELETED the weaponcrafting rung-25 row outright, so
    // recipe_mirejaw_fang_knife (25 characters, 28 quoted plus comma) leaves
    // knownRecipes with nothing in its place: predicted 17,171 - 28 = 17,143
    // and measured so (the same temporary exact pin, then the band
    // restored). The first time since the phase began that the measurement
    // moved DOWN; the band moved with it by the same rule (measurement plus
    // 11 above, minus 380 below), so the headroom stays 11 and 380.
    //
    // AND AGAIN AT the 11l QA: 17,101 bytes, upper edge 17,154 to 17,112,
    // floor 16,763 to 16,721. The QA excluded the cracked fetish and the
    // bogiron nugget under the tusk standard, DELETING recipe_valefire_lantern
    // (23 characters, 26 quoted plus comma) and recipe_hobnail_boots (20, 23)
    // from knownRecipes, and re-picked the potion row's id from
    // recipe_healing_potion (21, 24) to recipe_lesser_healing_potion (28, 31):
    // predicted 17,143 - 26 - 23 + 7 = 17,101 and measured so (the same
    // temporary exact pin, then the band restored by the same rule).
    //
    // AND AGAIN AT masterwrought Phase 11m: 17,120 bytes, upper edge 17,112
    // to 17,121, floor 16,721 to 16,740. The delta is +19 and it is the
    // townFocus record, not knownRecipes for once: mapping horn to
    // curved_tusk and gills to mudfin_scale appends two keys to
    // HARVEST_COMPONENT_ITEMS and so two rows to the fixture's full-budget
    // focus allocation, `,"horn":1` (9 bytes) and `,"gills":1` (10 bytes):
    // predicted 17,101 + 19 = 17,120 and measured so (the same temporary
    // exact pin, then the band restored). The ten-key townFocus is the same
    // content-scaled field it always was (one row per mapped family, never
    // per player action); what moved is the family count.
    //
    // THE UPPER EDGE IS NOW MEASUREMENT PLUS ONE, ON PURPOSE. 11l's rule
    // (measurement plus 11 above) was sized for the knownRecipes growth
    // class, where one recipe id costs 20-plus bytes and 11 of headroom
    // catches any single row. It is the wrong window for the townFocus class
    // this state now moves on: one family row costs 9 or 10 bytes (`,"<tag>":1`
    // for a four- or five-letter tag), so an edge 11 above the measurement
    // let an eleventh HARVEST_COMPONENT_ITEMS key land at 17,129 or 17,130 and
    // pass. The window is exact-plus-one so that a single new family row reds
    // here, the same day it lands, and the 11m fix round records the plus-11
    // convention as SUPERSEDED for the townFocus growth class (the minus-380
    // floor is unchanged; nothing about the downward headroom moved). A red
    // here after a deliberate family add is the cue to re-measure and re-base
    // the edge at the new measurement plus one, never to widen it.
    // Re-based at masterwrought Phase 11o: the two on-ramp recipe ids join
    // knownRecipes (measured 17171; edge = measurement plus one).
    //
    // AND AGAIN AT masterwrought Phase 12 (the Perfecting stage, the
    // bound-as-policy work): 17,263 bytes, upper edge 17,172 to 17,264, floor
    // 16,740 to 16,883. The delta is +92 and it is the equipmentInstance
    // record, not knownRecipes (Perfecting mints no recipe): the two
    // Masterwrought cap slots now carry the Perfecting worst case, and each
    // costs exactly 46 bytes on top of its crafted-signed-enchanted row:
    // `,"perfected":true` (17), `,"boundTo":43` (13; the wearer's own entity
    // id, two digits in this fixture, the R2 bind stamp) and the R5 bonus
    // merged into rolled.stats, `,"int":1,"spi":1` (16; the two keys the
    // {str, agi, sta} record did not already carry, from the live bake over
    // sunspun_vestments {int 1, spi 1} and voidbound_grimoire {sta 0, int 1,
    // spi 1}, whose sta 0 changes no byte). Predicted 17,171 + 2 x 46 = 17,263
    // before the run and measured so (the same temporary exact pin, then the
    // band restored). The edge stays measurement plus one (the 11m rule) and
    // the floor measurement minus 380. The 17 KiB structural ceiling HOLDS
    // with 145 bytes of headroom at this measurement: thinner than any prior
    // phase's, and the first measurement the professions-CRAFT worst case
    // has been complete for (F3 above); the next authored growth of any size
    // is likely to cross it, and per the standing precedent that is a
    // re-mint at the next round step with its measured value, never a
    // squeeze.
    //
    // AND AGAIN AT masterwrought Phase 13 (the orange promotion): 17,351
    // bytes, upper edge 17,264 to 17,352, floor 16,883 to 16,971. The delta
    // is +88, predicted from the merged literals BEFORE the run and measured
    // EXACTLY (drift zero), in three accounted terms: the deed recipe id in
    // knownRecipes, `"recipe_deed_of_making",` (21 characters, 24 quoted
    // plus comma); the promoted cap slot's quality override inside its
    // rolled record, `,"quality":"legendary"` (22); and the full-width
    // player name, `,"name":"` plus 32 plus the closing quote (42). Exactly
    // ONE cap slot carried the promotion then (the legendary sub-cap was 1;
    // since the Crucible Perfecting retune PROMOTED_CAP_SLOTS holds both). The edge stays measurement plus one
    // (the 11m rule) and the floor measurement minus 380. The 17 KiB
    // structural ceiling fell to 57 bytes of headroom at this measurement,
    // thinner than one recipe id, and re-minted at 18 KiB = 18432 per the
    // Phase 12 note's own standing precedent (narrative at the bound above).
    // RE-MEASURED at the merge of release/v0.41.0 (tip e19d832b47): +114,
    // predicted from the merged literals and measured EXACTLY (drift zero),
    // in four accounted terms, the release's Bank Storage trainer bag
    // recipes joining knownRecipes: "recipe_duskweave_bag", (23 characters
    // quoted plus comma), "recipe_foragers_haversack", (28),
    // "recipe_resonant_weave_bag", (28), and
    // "recipe_loombound_reagent_satchel", (35). The edge stays measurement
    // plus one and the floor measurement minus 380 (the 11m rule).
    //
    // AND AGAIN AT Phase 18 (the fixture honesty pass, no content moved):
    // 17,596 bytes, upper edge 17,466 to 17,597, floor 17,085 to 17,216. The
    // delta is +131, predicted from the two fixture-width terms BEFORE the
    // run and measured EXACTLY (drift zero): the R2 bind at production width,
    // `,"boundTo":2147483647` for `,"boundTo":45` (this fixture player's own
    // two-digit entity id; +8 per Perfected cap slot, two slots, +16;
    // PRODUCTION_WIDTH_BOUND_TO above records why), and the survivalRoll
    // ceiling at its widest legal JSON form, the 24-character DECIMAL
    // 0.0000012345678901234567 for the 19-character 0.12345678901234566
    // (+5 across all 23 beds, +115; retiring F4's deliberately-unmeasured
    // note; the fixture comment records why decimal beats exponential and
    // that the production mint reaches the width). The audit round corrected
    // the first cut of this paragraph, which had used the 23-character
    // exponential form (measured 17,573) and quoted the Phase 12 fixture's
    // boundTo digits for this fixture's. The edge stays measurement plus one
    // and the floor measurement minus 380 (the 11m rule); the 18 KiB
    // structural ceiling holds with 836 bytes of headroom.
    //
    // Faction ladder rework: 18,975 measured (the four learned faction
    // formula ids joining retained knowledge, content/enchants.ts: 134 bytes
    // at their widths plus quotes and commas, and the worn copy's widest
    // enchant marker growing with the longest new id). Edge measurement plus
    // one, floor measurement minus 380.
    const bytes = professionsBytes(s2);
    // Crucible 2026-09-05: 18,807 = 17,596 + 1,189 (33 new recipe ids) + 32
    // (Zeal) - 10 (legal equipment payloads, including new binding/provenance,
    // replacing the invented three-stat rolls). Same narrow tracking band.
    // One quest recipe adds exactly 30 UTF-8 bytes to retained knowledge.
    // +247 at the faction quartermasters (Buried Hoards merge, measured exactly):
    // the five vendor recipe ids and three vendor enchant ids in knownRecipes.
    // Crucible Perfecting retune (2026-12-01): +80, 19,222 -> 19,302, fully
    // accounted. +64: the second promoted cap slot (the legendary sub-cap now
    // equals the equip cap), `,"quality":"legendary"` (22) plus the full-width
    // name `,"name":"` + 32 + quote (42). +16: the healer waist's record minted
    // at six item levels gains a Stamina key, `,"sta":1` (8), once in
    // perfectingBonus and once in the Perfected rolled.stats it merges into.
    // Edge measurement plus one, floor measurement minus 380.
    // +149 with the six Riftforged Band recipe ids (19,371 measured).
    expect(bytes).toBeGreaterThan(18922);
    expect(bytes).toBeLessThan(19452);
    // Strictly dominated by the band's upper edge while the band holds:
    // kept as documentation that the structural ceiling also bounds this
    // state, never the live guard.
    expect(bytes).toBeLessThanOrEqual(PROFESSIONS_BYTE_CEILING);
  });

  it('the two field lists together cover the whole blob, so a new field must be classified', () => {
    // THE COMPLEMENT PIN. The scrape above only cross-checks the two
    // professions lists against EACH OTHER, so a professions field added to
    // neither is invisible to both: the sweep would not exercise it and this
    // bound would not measure it. Subtracting the pinned non-professions
    // allowlist from the real settled key set closes that hole in the one
    // direction it can be closed: a new key must be added to one list or the
    // other, and choosing which is the classification decision.
    const sim = ceilingSim();
    // Two layers, and the comment says which does what: the SCRAPE below sees
    // one key per matched spread across the three write forms, and this armed
    // fixture is the decisive floor for everything actually serialized, the
    // multi-key groups the scrape can only represent by their first name
    // included.
    armNonProfessionsFields(sim);
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    const settled = makeSim(37);
    const pid = settled.addPlayer('warrior', 'Complement', { state: s1 });
    const state = settled.serializeCharacter(pid) as CharacterState;
    const nonProfessions = new Set<string>(NON_PROFESSIONS_BLOB_FIELDS);
    // The armed set really did survive the round trip: without this, a load
    // that silently dropped one of these would quietly shrink the floor back.
    for (const key of [
      'honor',
      'honorArenaDaily',
      'bgWins',
      'bgRating',
      'vcupWins',
      'vcupBetNet',
      'ridingTrained',
      'ridingTier',
      'pbeBoostKit',
      'activeTitle',
      'activeBorder',
      'reliquary',
      'wyrmfallDaily',
      'emberWeekAnchor',
      'weaponStowed',
      'helmHidden',
    ]) {
      expect(key in state, `the fixture must arm "${key}" through a real load`).toBe(true);
    }
    const professionsKeys = Object.keys(state).filter((key) => !nonProfessions.has(key));
    expect(professionsKeys.sort()).toEqual([...PROFESSIONS_BLOB_FIELDS].sort());
    // FIXTURE-INDEPENDENCE ARM (the fix-round audit): the settled fixture
    // cannot arm every CONDITIONAL key, so also scrape the keys the
    // serializer actually WRITES out of its source (conditional spreads
    // included) and require each to be classified in one of the two lists.
    // The one key written OUTSIDE serializeCharacter is the server's jail
    // stamp (server/game.ts assigns state.jail after serialization), which
    // the allowlist carries explicitly for that reason.
    const simFileUrl = new URL('../src/sim/sim.ts', import.meta.url);
    const simSrc = readFileSync(simFileUrl, 'utf8');
    // AST-based, over a regex patchwork on purpose (fix-round review): a same-file regex
    // can describe a plain key or a `cond && {k}`/`cond ? {a} : {b}` guard, but it cannot
    // describe "resolve this call's import and read the OTHER module's return shape" at
    // all, and every attempt to bolt that on by widening the regex either missed a wrapped
    // call (parenthesized, a namespace/property callee) or silently matched nothing rather
    // than refusing. `stateLiteralSpreadKeys` walks the REAL state literal in
    // Sim.serializeCharacter with the TypeScript parser already used elsewhere in this
    // tree (see `tests/helpers/method_call_sites.ts`) and throws on any spread shape it
    // does not have a resolution rule for, rather than skipping it.
    const { literalKeys, helperCallNames } = stateLiteralSpreadKeys(
      simSrc,
      'src/sim/sim.ts',
      'Sim',
      'serializeCharacter',
    );
    const written = new Set<string>(literalKeys);
    // Every bare `...someSaveFragment(...)` call the literal spreads names a helper
    // DECLARED IN ANOTHER MODULE (nodeReadinessSaveFragment, wyrmfallDailySaveFragment,
    // craftDailySaveFragment, questCadenceSaveFragment, farmPlotsSaveFragment,
    // serializeHarvestPreference, deedStatsSaveFragment, reliquarySaveFragment,
    // materialGathererIdentitySaveFragment, as of this writing): the call site carries no
    // key literal at all, only an identifier, so the AST walk above can find the CALL but
    // never the KEYS it produces. Follow the call's own named import (alias-aware: an
    // `import { foo as bar }` call site must look up `foo` in the target module, never the
    // local `bar`) to its declaring module and read the keys OFF THAT DECLARATION, so a
    // save-fragment helper that grows a new key is caught the moment it does, with no list
    // to update by hand here. Unresolvable is a hard failure, never a silent skip: a helper
    // this cannot resolve to a real declaration is exactly the shape this arm must catch.
    for (const helperName of helperCallNames) {
      const resolved = resolveNamedImportSpecifier(simSrc, 'src/sim/sim.ts', helperName);
      if (!resolved) {
        throw new Error(
          `serializeCharacter spreads "${helperName}(...)" but no named import for it was ` +
            'found in src/sim/sim.ts; a save-fragment helper must resolve to its own module ' +
            'so this guard can scrape the keys it writes',
        );
      }
      const helperUrl = new URL(`${resolved.modulePath}.ts`, simFileUrl);
      const helperSrc = readFileSync(helperUrl, 'utf8');
      for (const key of saveFragmentReturnKeys(
        resolved.exportedName,
        helperSrc,
        helperUrl.pathname,
      )) {
        written.add(key);
      }
    }
    expect(written.size).toBeGreaterThan(20); // the scrape genuinely parsed the literal
    // Named so a resolver regression reddens here by name instead of silently sweeping
    // less: "reliquary" is reachable ONLY through a bare helper call (reliquarySaveFragment
    // carries no key literal at its own call site), and "gatheringGoal" is reachable ONLY
    // through the REVERSED ternary `saved === undefined ? {} : { gatheringGoal: saved }`
    // (the key sits in the FALSE branch, the one a "read after `?`" scrape misses; this PR's
    // own regression, since gatheringGoal is new here).
    for (const key of ['level', 'activeBorder', 'reliquary', 'gatheringGoal']) {
      expect(written.has(key), `the scrape must reach "${key}"`).toBe(true);
    }
    for (const key of written) {
      expect(
        nonProfessions.has(key) || (PROFESSIONS_BLOB_FIELDS as readonly string[]).includes(key),
        `serialized key "${key}" is classified in neither field list`,
      ).toBe(true);
    }
  });

  it('oversized junk drops on load, alone, in every container that carries an instance', () => {
    // The write side is deliberately load-bounded (the node_persist doctrine:
    // both anti-tamper arms live on the LOAD side), so the junk serializes
    // once and the next load is where the bound bites.
    //
    // DOCTRINE NOTE on what these clamps do NOT reach: an instance parked in
    // market or mail escrow lives in world_state, not in characters.state,
    // and re-enters a character only at runtime through grantCopies. So the
    // character blob is bounded with a one-save lag (the copy is bounded the
    // next time that character loads) while world_state itself stays
    // unbounded by this rule. Recorded, not fixed here: escrow rows are
    // server-minted from live payloads rather than parsed from a stored
    // blob.
    const sim = ceilingSim();
    const meta = sim.players.get(sim.playerId) as PlayerMeta;
    const overLengthId = 'x'.repeat(MAX_KNOWN_RECIPE_ID_LENGTH + 1);
    const atLengthId = 'y'.repeat(MAX_KNOWN_RECIPE_ID_LENGTH);
    meta.knownRecipes.add(overLengthId);
    meta.knownRecipes.add(atLengthId);
    // A NON-STRING id: no legal writer produces one, and the filter's
    // typeof arm was untested until the review round asked for it.
    meta.knownRecipes.add(42 as unknown as string);
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    expect(s1.knownRecipes?.some((id) => id.length > MAX_KNOWN_RECIPE_ID_LENGTH)).toBe(true);
    const overSigner = 'S'.repeat(MAX_CRAFTED_BY_LENGTH + 1);
    const legalSigner = 'A'.repeat(MAX_CRAFTED_BY_LENGTH);
    const corruptSlot = ALL_EQUIP_SLOTS[0];
    const keptSlot = ALL_EQUIP_SLOTS[3];
    const numericSlot = ALL_EQUIP_SLOTS[2];
    const corrupt = s1.equipmentInstance?.[corruptSlot];
    if (!corrupt) throw new Error('ceiling fixture lost its first equip instance');
    corrupt.signer = overSigner;
    const numeric = s1.equipmentInstance?.[numericSlot];
    if (!numeric) throw new Error('ceiling fixture lost its third equip instance');
    numeric.signer = 42 as unknown as string;
    // BAG stacks carry most signed instances in real play (the mint sites
    // put crafted copies into inventory, not equipment), so the clamp must
    // bite there too; the review round found an equipment-only first cut.
    if (!s1.inventory?.[0]) throw new Error('ceiling fixture has no inventory row');
    // Current saves carry canonical source buckets. This arm models historical
    // sourceless stock, whose legacy instance signer is sanitized on load;
    // retaining the buckets would create a different, ambiguous source record.
    s1.inventory[0] = {
      itemId: 'roasted_boar',
      count: 1,
      instance: { enchant: 'enchant_weapon_might', signer: overSigner },
    };
    // The SURVIVOR half of the bag arm: a legal maximum-length signer on
    // another bag row must come back byte-faithfully, or a clamp that simply
    // deleted every bag signer would pass the drop pins above.
    s1.inventory.push({
      itemId: 'roasted_boar',
      count: 1,
      instance: { enchant: 'enchant_weapon_might', signer: legalSigner },
    });
    const bagSurvivorIndex = s1.inventory.length - 1;
    // The two containers the first cut never reached at all.
    s1.bank = {
      inventory: [
        {
          itemId: 'roasted_boar',
          count: 1,
          instance: { enchant: 'enchant_weapon_might', signer: overSigner },
        },
        {
          itemId: 'roasted_boar',
          count: 1,
          instance: { enchant: 'enchant_weapon_might', signer: legalSigner },
        },
      ],
      purchasedSlots: 0,
      bonusSlots: 0,
    };
    s1.vendorBuyback = [
      {
        itemId: 'roasted_boar',
        count: 1,
        instance: { enchant: 'enchant_weapon_might', signer: overSigner },
      },
    ];
    const second = makeSim(34);
    const pid2 = second.addPlayer('warrior', 'Junk', { state: s1 });
    const s2 = second.serializeCharacter(pid2) as CharacterState;
    // Both bogus ids dropped; every legal id (retired shapes included)
    // survived, INCLUDING one exactly at the length ceiling.
    expect(s2.knownRecipes?.every((id) => id.length <= MAX_KNOWN_RECIPE_ID_LENGTH)).toBe(true);
    expect(s2.knownRecipes?.every((id) => typeof id === 'string')).toBe(true);
    expect(s2.knownRecipes).toContain(atLengthId);
    expect(s2.knownRecipes).not.toContain(overLengthId);
    expect(s2.knownRecipes).toHaveLength((s1.knownRecipes?.length ?? 0) - 2);
    // The boundary pair, pinned against the constant and then the constant
    // against its literal: a 500-character junk id left the whole 65..499
    // band unpinned, which the review round called out.
    expect(atLengthId).toHaveLength(64);
    expect(MAX_KNOWN_RECIPE_ID_LENGTH).toBe(64);
    // Every corrupt signer dropped ALONE, with the KEY genuinely removed (an
    // explicit-undefined key would survive 'in' checks): each slot's
    // instance survives, and a legal maximum-length signer is untouched
    // wherever it sits.
    expect('signer' in (s2.equipmentInstance?.[corruptSlot] ?? {})).toBe(false);
    expect(s2.equipmentInstance?.[corruptSlot]?.enchant).toBe(
      s1.equipmentInstance?.[corruptSlot]?.enchant,
    );
    expect('signer' in (s2.equipmentInstance?.[numericSlot] ?? {})).toBe(false);
    expect(s2.equipmentInstance?.[numericSlot]?.enchant).toBe(
      s1.equipmentInstance?.[numericSlot]?.enchant,
    );
    expect(s2.equipmentInstance?.[keptSlot]?.signer).toBe(legalSigner);
    expect('signer' in (s2.inventory?.[0]?.instance ?? {})).toBe(false);
    expect(s2.inventory?.[0]?.instance?.enchant).toBe('enchant_weapon_might');
    expect(s2.inventory?.[bagSurvivorIndex]?.materialSources).toEqual([
      { source: { signer: legalSigner }, count: 1 },
    ]);
    expect(s2.inventory?.[bagSurvivorIndex]?.instance?.enchant).toBe('enchant_weapon_might');
    expect('signer' in (s2.bank?.inventory?.[0]?.instance ?? {})).toBe(false);
    expect(s2.bank?.inventory?.[0]?.instance?.enchant).toBe('enchant_weapon_might');
    expect(s2.bank?.inventory?.[1]?.materialSources).toEqual([
      { source: { signer: legalSigner }, count: 1 },
    ]);
    expect(s2.bank?.inventory?.[1]?.instance?.enchant).toBe('enchant_weapon_might');
    expect(s2.bank?.inventory?.[0]?.materialSources).toEqual([{ source: {}, count: 1 }]);
    expect(s2.vendorBuyback?.[0]?.materialSources).toEqual([{ source: {}, count: 1 }]);
    expect('signer' in (s2.vendorBuyback?.[0]?.instance ?? {})).toBe(false);
    expect(s2.vendorBuyback?.[0]?.instance?.enchant).toBe('enchant_weapon_might');
  });

  it('a bagged over-keyed payload with a VALID rift survives as the rebuilt payload', () => {
    // THE ORDER PIN (fix-round review): the bags arm used to run the payload
    // bound BEFORE the rift rebuild, so an over-keyed row that still carried
    // a valid rift was destroyed by the key-count arm while the SAME row on
    // an equipped slot survived (the rebuild reduces it to its bounded keys
    // first). Both arms now rebuild first; this red-goes-green only under
    // that order.
    const sim = ceilingSim();
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    const junkKeys = Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [`junk${i}`, i] as const),
    );
    s1.inventory = [
      ...(s1.inventory ?? []),
      {
        itemId: 'riftbound_band_of_might',
        count: 1,
        instance: {
          ...junkKeys,
          rift: { tier: 'C', upgradeLevel: 1, sourceEventId: 'evt_order_pin', gems: [] },
        } as unknown as InvSlot['instance'],
      },
    ];
    const second = makeSim(41);
    const pid2 = second.addPlayer('warrior', 'RiftOrder', { state: s1 });
    const s2 = second.serializeCharacter(pid2) as CharacterState;
    const row = s2.inventory?.find((slot) => slot.itemId === 'riftbound_band_of_might');
    expect(row?.instance?.rift).toBeTruthy();
    const rebuiltRift = row?.instance?.rift as { sourceEventId?: string } | undefined;
    expect(rebuiltRift?.sourceEventId).toBe('evt_order_pin');
    // The rebuild, not the junk, is what survived.
    expect('junk0' in (row?.instance ?? {})).toBe(false);
  });

  it('the buyback and bank arms rebuild a valid rift row too (the whole-branch completion)', () => {
    // The rebuild ran only on equipment and bags; the whole-branch review
    // found the bound's deliberate rift skip left the bank and buyback rows
    // as the two containers where an over-keyed valid-rift row was still
    // destroyed whole by the key-count arm. Same order pin as the bags arm
    // above, on both remaining containers.
    const sim = ceilingSim();
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    const junkKeys = Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [`junk${i}`, i] as const),
    );
    const riftRow = {
      itemId: 'riftbound_band_of_might',
      count: 1,
      instance: {
        ...junkKeys,
        rift: { tier: 'C', upgradeLevel: 1, sourceEventId: 'evt_order_pin', gems: [] },
      } as unknown as InvSlot['instance'],
    };
    s1.vendorBuyback = [JSON.parse(JSON.stringify(riftRow))];
    s1.bank = {
      inventory: [JSON.parse(JSON.stringify(riftRow))],
      purchasedSlots: 8,
      bonusSlots: 0,
    };
    const second = makeSim(43);
    const pid2 = second.addPlayer('warrior', 'RiftBooks', { state: s1 });
    const s2 = second.serializeCharacter(pid2) as CharacterState;
    for (const [container, row] of [
      ['buyback', s2.vendorBuyback?.[0]],
      ['bank', s2.bank?.inventory?.find((slot) => slot.itemId === 'riftbound_band_of_might')],
    ] as const) {
      const rebuilt = row?.instance?.rift as { sourceEventId?: string } | undefined;
      expect(rebuilt?.sourceEventId, `${container} rift survives rebuilt`).toBe('evt_order_pin');
      expect('junk0' in (row?.instance ?? {}), `${container} junk gone`).toBe(false);
    }
  });

  it('the marker bound reaches a bag row whose rift the rebuild REFUSES (the F1 bypass)', () => {
    // The fix-wave review loaded a 100,000-char marker through the real
    // path and watched the rift-refusal continue skip the bound on exactly
    // this shape while the diagnostic named every drop but this one. The
    // bound now runs BEFORE the rift block; this arm drives the real loader
    // so a control-flow reorder cannot re-open the skip silently.
    const sim = ceilingSim();
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    s1.inventory = [
      ...(s1.inventory ?? []),
      {
        itemId: 'wolf_fang', // wrong item for any rift shell: the rebuild refuses
        count: 1,
        craftedRecipeId: 'r'.repeat(100_000),
        instance: {
          rift: { tier: 'C', upgradeLevel: 1, sourceEventId: 'evt_refused', gems: [] },
        } as unknown as InvSlot['instance'],
      },
    ];
    // The bank wiring too (one loader drive covers both arms): its RAW
    // marker routes through the same doctrine helper.
    s1.bank = {
      inventory: [{ itemId: 'wolf_fang', count: 1, craftedRecipeId: 'b'.repeat(100_000) }],
      purchasedSlots: 8,
      bonusSlots: 0,
    };
    const second = makeSim(47);
    const pid2 = second.addPlayer('warrior', 'MarkerBound', { state: s1 });
    const s2 = second.serializeCharacter(pid2) as CharacterState;
    const row = s2.inventory?.find((slot) => slot.itemId === 'wolf_fang');
    expect(row, 'the row itself survives (only its junk drops)').toBeTruthy();
    expect(row?.craftedRecipeId, 'the oversized marker dropped').toBeUndefined();
    expect(row?.instance, 'the refused rift dropped too').toBeUndefined();
    const bankRow = s2.bank?.inventory?.find((slot) => slot.itemId === 'wolf_fang');
    expect(bankRow, 'the bank row survives').toBeTruthy();
    expect(bankRow?.craftedRecipeId, 'the bank marker dropped too').toBeUndefined();
  });

  it('a knownRecipes value stored as a STRING loads the character instead of throwing', () => {
    // THE CRASH REGRESSION. sanitizeKnownRecipeIds used to take an array and
    // call .filter on it, so a stored string threw `filter is not a
    // function` inside Sim.addPlayer: that character could never log in
    // again, on any host, and no amount of retrying fixed it. The filter is
    // total now, so the corrupt VALUE drops and the login proceeds.
    const sim = ceilingSim();
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    s1.knownRecipes = 'recipe_tough_jerky' as unknown as string[];
    const second = makeSim(35);
    const pid2 = second.addPlayer('warrior', 'StringRecipes', { state: s1 });
    const meta2 = second.players.get(pid2) as PlayerMeta;
    expect(meta2.knownRecipes.size).toBe(0);
    // The rest of the character really loaded: the value dropped, not the
    // login (a fixture that only asserted "did not throw" would pass on a
    // load that silently bailed out early).
    expect(meta2.copper).toBe(s1.copper);
    expect(Object.keys(meta2.craftSkills)).toHaveLength(CRAFT_RING.length);
    expect(second.serializeCharacter(pid2)?.knownRecipes).toEqual([]);
  });

  it('caps a corrupt knownRecipes row at its entry ceiling, keeping the first ids in order', () => {
    // The COUNT half of the shape bound: 10,000 well-shaped ids are each
    // individually legal, so only an entry cap keeps them off every autosave.
    const sim = ceilingSim();
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    const bulkIds: string[] = [];
    for (let i = 0; i <= MAX_KNOWN_RECIPE_IDS; i++) bulkIds.push(`recipe_bulk_${i}`);
    s1.knownRecipes = bulkIds;
    const second = makeSim(36);
    const pid2 = second.addPlayer('warrior', 'BulkRecipes', { state: s1 });
    const s2 = second.serializeCharacter(pid2) as CharacterState;
    expect(s2.knownRecipes).toHaveLength(MAX_KNOWN_RECIPE_IDS);
    // Order preserved, cut from the TAIL: the ids a real catalog would have
    // written first are the ones that survive.
    expect(s2.knownRecipes?.[0]).toBe('recipe_bulk_0');
    expect(s2.knownRecipes?.[511]).toBe('recipe_bulk_511');
    expect(s2.knownRecipes).not.toContain('recipe_bulk_512');
    expect(MAX_KNOWN_RECIPE_IDS).toBe(512);
  });
});

// ---------------------------------------------------------------------------
// The WHOLE-CHARACTER maximal blob (Masterwrought Phase 18, the U-MEASURE
// unit). The professions bound above measures one block of the save; the
// server's size signal (server/character_blob_size.ts, CHARACTER_BLOB_WARN_BYTES)
// is derived from the whole character, and its derivation had rested on a
// 38.9 KB figure taken on the v0.36.0 tree plus an ARITHMETIC carry ("roughly
// 41.4 KB, about 3.2x") that the Phase 11d QA labelled as such and handed
// forward as bound-policy debt. This block replaces the carry with a
// measurement through the REAL serializer: the professions ceiling fixture
// above, every conditional non-professions key armed, and every remaining
// container at its legal ceiling (content-sized or structurally capped),
// settled to a fixed point through two real loads exactly like the
// professions arm.
//
// The fixture is the LEGAL worst case, never a tamper shape: every entry
// count is a live content-table size or a load-side structural cap, each
// pinned below so a container that quietly shrinks (a dropped field, a load
// clamp that started truncating) reds by name rather than inside the band.
//
// Deliberately UNARMED, recorded rather than modelled (each is class- or
// host-specific and would make the fixture a different character):
//   - the persisted pet (hunter beasts and mage elementals persist; this is
//     the professions fixture's warrior, which has none);
//   - the loadout gear snapshots (SavedLoadout.gear is opt-in per save);
//   - the Materials Vault `special` rows (identity-preserving material
//     stacks share the per-material capacity with `stock`, so they displace
//     compact rows rather than adding to them);
//   - the server's post-serialize `jail` stamp (server/game.ts), a few bytes.
const MAXIMAL_EPOCH_DATE = '2026-01-01';
const SEVEN_DAYS_MS = 7 * 24 * 3_600_000;

/** Every `markIds` array authored anywhere inside the deed table, flattened. */
function authoredDeedMarkIds(): string[] {
  const out = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const child of node) walk(child);
      return;
    }
    if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
        if (key === 'markIds' && Array.isArray(value)) {
          for (const id of value) if (typeof id === 'string') out.add(id);
        } else walk(value);
      }
    }
  };
  walk(DEEDS);
  return [...out];
}

/** The widest UNRESTRICTED bag in the catalog (a materials-only bag feeds the
 *  narrower pool). Derived, with the winner pinned by the caller. */
function widestUnrestrictedBag(): { id: string; slots: number } {
  let best: { id: string; slots: number } | null = null;
  for (const def of Object.values(ITEMS)) {
    if (def.kind !== 'bag' || def.materialsOnly === true) continue;
    const slots = def.bagSlots ?? 0;
    if (!best || slots > best.slots) best = { id: def.id, slots };
  }
  if (!best) throw new Error('no unrestricted bag in content; re-check the fixture');
  return best;
}

function instancedRow(itemId: string, signer: string, progressed = true): InvSlot {
  return {
    itemId,
    count: 1,
    instance: collectionPayload(itemId, signer, progressed, progressed),
    craftedRecipeId: `recipe_${itemId}`,
  };
}

function maximalCharacterSim(): Sim {
  const sim = ceilingSim(CEILING_EPOCH_MS);
  armNonProfessionsFields(sim);
  const meta = sim.players.get(sim.playerId) as PlayerMeta;
  const e = sim.entities.get(sim.playerId)!;
  const longName = 'A'.repeat(MAX_CRAFTED_BY_LENGTH);
  const instanceItemId = STORED_COLLECTION_ITEM_ID;

  // Deeds no longer grant companions. Arm the complete retained collection
  // explicitly so removing those rewards does not shrink this field to absent.
  meta.buddies.owned = new Set(['horse', 'crystal_lich', 'forgemaw', 'sprites']);
  meta.buddies.last = 'crystal_lich';
  meta.buddies.names = {
    horse: 'ABCDEFGHIJKLMNOP',
    crystal_lich: 'ABCDEFGHIJKLMNOP',
    forgemaw: 'ABCDEFGHIJKLMNOP',
    sprites: 'ABCDEFGHIJKLMNOP',
  };

  // Progression at the cap, every counter wide.
  sim.setPlayerLevel(MAX_LEVEL);
  meta.lifetimeXp = 999_999_999;
  meta.copper = 999_999_999;
  meta.honor = 999_999;
  meta.lifetimeHonor = 999_999_999;
  meta.arenaRating = 3000;
  meta.arenaWins = 99_999;
  meta.arenaLosses = 99_999;
  meta.arena2v2Rating = 3000;
  meta.arena2v2Wins = 99_999;
  meta.arena2v2Losses = 99_999;
  meta.arenaDraws = 9_999;
  meta.arena2v2Draws = 9_999;
  meta.bgDraws = 9_999;
  const classes = Object.keys(CLASSES);
  const perClass = Object.fromEntries(classes.map((c) => [c, 99]));
  meta.honorArenaDaily = {
    date: new Date().toISOString().slice(0, 10),
    totalWins: 999,
    winsByOpponent: { ...perClass },
    lossesByOpponent: { ...perClass },
    fiestaCompletionsByOpponent: { ...perClass },
    bgResultsByOpponent: { ...perClass },
    bgFirstWinClaimed: true,
  };

  // Quests: every quest completed (membership-only on load, preserved as
  // history), and every repeatable cadence quest active AGAIN on top (the one
  // legal way a quest sits in both lists), each row at its full width.
  for (const id of Object.keys(QUESTS)) meta.questsDone.add(id);
  for (const q of Object.values(QUESTS)) {
    if (!q.repeatCadenceTicks) continue;
    meta.questLog.set(q.id, {
      questId: q.id,
      counts: q.objectives.map(() => 0),
      state: 'active',
      ...(q.rev === undefined ? {} : { rev: q.rev }),
    });
  }

  // Bags: every slot holds a signed, enchanted, Perfected and promoted
  // collection copy. Storage is not subject to the worn promotion cap.
  // Their id differs from both worn pieces, so promotion's unique-equip
  // admission can produce them while the fixture's equipped pair is worn.
  // 16 slots is the unrestricted ceiling today (the 20- and 24-slot bags are
  // materials-only satchels feeding the narrower pool; an instanced row is the
  // wider per-slot payload, so the general bag is the byte-maximal choice).
  const bag = widestUnrestrictedBag();
  if (bag.slots !== 16) {
    throw new Error(`widest unrestricted bag changed (${bag.id} ${bag.slots}); re-measure`);
  }
  meta.bags = Array.from({ length: BAG_SOCKETS }, () => bag.id);
  const carried = bagCapacity(meta.bags);
  meta.inventory = Array.from({ length: carried }, () => instancedRow(instanceItemId, longName));

  // Bank: the full purchased ladder, the full entitlement bonus, every gold
  // socket unlocked and filled with the widest bag, every slot instanced, and
  // the storage-receipt dedupe list at its documented ceiling (one key per
  // 6-slot rung, each at the key length cap).
  const bankSlots = BANK_BASE_SLOTS + BANK_PURCHASED_SLOTS_MAX + BANK_MAX_BONUS_SLOTS;
  const bankRungs = BANK_PURCHASED_SLOTS_MAX / 6;
  meta.bank = {
    inventory: Array.from({ length: bankSlots + BANK_BAG_SOCKETS * bag.slots }, () =>
      instancedRow(instanceItemId, longName),
    ),
    purchasedSlots: BANK_PURCHASED_SLOTS_MAX,
    bonusSlots: BANK_MAX_BONUS_SLOTS,
    unlockedSockets: BANK_BAG_SOCKETS,
    socketBags: Array.from({ length: BANK_BAG_SOCKETS }, () => bag.id),
    appliedStorageKeys: Array.from({ length: bankRungs }, (_, i) =>
      `${i}`.padEnd(BANK_STORAGE_KEY_MAX_LENGTH, 'k'),
    ),
  };
  // Buyback: 12 signed, unbound collection copies with minted bonus provenance.
  // A progressed/promoted copy is bound and cannot legally be sold here.
  // Distinct legal signers prevent recordVendorBuyback merging them into one row.
  meta.vendorBuyback = Array.from({ length: 12 }, (_, index) =>
    instancedRow(
      instanceItemId,
      String.fromCharCode(65 + index).repeat(MAX_CRAFTED_BY_LENGTH),
      false,
    ),
  );
  // Materials Vault: the top rung, every material at the per-material ceiling.
  meta.vault.upgrades = VAULT_UPGRADE_RUNGS;
  const perMaterial = vaultCapacityPerMaterial(meta.vault);
  for (const id of vaultMaterialIds()) meta.vault.stock[id] = perMaterial;

  // Every raid and world-boss lockout live (a week out on the fixture clock).
  for (const id of Object.keys(DUNGEONS)) {
    meta.raidLockouts.set(id, CEILING_EPOCH_MS + SEVEN_DAYS_MS);
  }
  for (const boss of WORLD_BOSSES) {
    meta.raidLockouts.set(worldBossLockoutId(boss.templateId), CEILING_EPOCH_MS + SEVEN_DAYS_MS);
  }

  // The Book of Deeds complete: every deed earned, every counter wide, every
  // item ever discovered (ITEMS is a closed table, so this is the bound), every
  // authored visit mark, every dungeon cleared on both difficulties.
  for (const id of Object.keys(DEEDS)) meta.deedsEarned.set(id, '2026-08-08');
  for (const k of DEED_STAT_KEYS) meta.deedStats.counters[k] = 999_999;
  for (const id of Object.keys(ITEMS)) meta.deedStats.itemsDiscovered.add(id);
  for (const mark of authoredDeedMarkIds()) {
    const ns = mark.slice(0, mark.indexOf(':'));
    if ((VISITED_MARK_NAMESPACES as readonly string[]).includes(ns))
      meta.deedStats.visited.add(mark);
  }
  for (const id of Object.keys(DUNGEONS)) {
    meta.deedStats.dungeonClears[id] = 999;
    meta.deedStats.dungeonClears[`${id}:heroic`] = 999;
  }
  // The Reliquary complete: every catalogued relic first-found with a clear
  // count and an obtain tally, every authored mark, the recent ring full, every
  // page illuminated.
  const relicIds = [...RELIQUARY_ITEM_TO_PAGES.keys()];
  for (const id of relicIds) {
    meta.reliquary.firstFind[id] = { clears: 999 };
    meta.reliquary.counts[id] = 999_999;
  }
  for (const mark of RELIQUARY_MARK_IDS) meta.reliquary.marks.add(mark);
  meta.reliquary.recent = relicIds.slice(0, 12);
  for (const page of RELIQUARY_PAGES) meta.reliquary.illuminatedPages.add(page.id);

  // Delves: every delve cleared and first-cleared today, every companion at a
  // wide rank, every lore entry unlocked (the order list is module-private in
  // delves/runs.ts, so its five ids are scraped from the source like the
  // roundtrip field list above), and the heroic daily marked for every dungeon.
  meta.delveMarks = 999_999;
  for (const d of Object.values(DELVES)) {
    meta.delveClears[d.id] = 999;
    if (d.autoCompanionId) meta.companionUpgrades[d.autoCompanionId] = 9;
    meta.delveDaily.firstClearXp.add(d.id);
  }
  meta.delveDaily.date = MAXIMAL_EPOCH_DATE;
  meta.delveDaily.markClears = 999;
  const runsSrc = stripComments(
    readFileSync(new URL('../src/sim/delves/runs.ts', import.meta.url), 'utf8'),
  );
  const loreAnchor = runsSrc.indexOf('const DELVE_LORE_ORDER = [');
  if (loreAnchor < 0) throw new Error('DELVE_LORE_ORDER moved; re-check the fixture');
  const loreBlock = runsSrc.slice(loreAnchor, runsSrc.indexOf('] as const', loreAnchor));
  for (const m of loreBlock.matchAll(/'([a-z_]+)'/g)) meta.delveLoreUnlocked.add(m[1]);
  meta.heroicDaily.date = MAXIMAL_EPOCH_DATE;
  for (const id of Object.keys(DUNGEONS)) meta.heroicDaily.marked.add(id);

  // Talents: a full allocation, and the loadout list at its cap, each loadout
  // a full allocation with every bar slot filled.
  meta.talents = defaultBuild(meta.cls, MAX_LEVEL);
  const firstAbility = meta.known[0]?.def.id;
  if (!firstAbility) throw new Error('the capped warrior knows no ability; re-check');
  meta.loadouts = Array.from({ length: MAX_LOADOUTS }, (_, i) => ({
    name: `Loadout ${i}`.padEnd(24, 'x'),
    alloc: defaultBuild(meta.cls, MAX_LEVEL),
    bar: Array.from({ length: SAVED_LOADOUT_BAR_SLOTS }, () => firstAbility),
  }));
  meta.activeLoadout = 0;
  // Every known ability with a cooldown mid-cooldown, plus the potion timer.
  for (const known of meta.known) {
    if (known.cooldown > 0) e.cooldowns.set(known.def.id, 30);
  }
  e.potionCooldownUntil = sim.time + 60;
  return sim;
}

type MaterialSourceCase = 'representative' | 'varied' | 'premium-per-unit';
const MATERIAL_SOURCE_CASES: readonly MaterialSourceCase[] = [
  'representative',
  'varied',
  'premium-per-unit',
];

function measuredMaterialComposition(
  units: number,
  shape: MaterialSourceCase,
  cursor: { value: number },
): MaterialComposition {
  if (shape === 'representative') {
    return [
      { source: { gatherer: { kind: 'character', id: 4242, name: 'Aeliana' } }, count: units },
    ];
  }
  if (shape === 'varied') {
    const counts = Array.from(
      { length: 5 },
      (_, index) => Math.floor(units / 5) + (index < units % 5 ? 1 : 0),
    );
    return counts
      .filter((count) => count > 0)
      .map((count, index) => ({
        source: {
          gatherer: {
            kind: 'character' as const,
            id: 2_147_483_647 - index,
            name: `Gatherer${index}`.padEnd(16, 'x'),
          },
        },
        count,
      }));
  }
  return Array.from({ length: units }, () => {
    const id = 2_147_483_647 - cursor.value++;
    return {
      source: {
        gatherer: { kind: 'character' as const, id, name: 'P'.repeat(16) },
        signer: 'S'.repeat(16),
      },
      count: 1,
    };
  });
}

function applyMeasuredMaterialCase(sim: Sim, shape: MaterialSourceCase): void {
  const meta = sim.players.get(sim.playerId) as PlayerMeta;
  const cursor = { value: 0 };
  const materialIds = [...vaultMaterialIds()];
  const materialId = materialIds[0] ?? Object.keys(ITEMS)[0];
  if (!materialId) throw new Error('no material id available for source matrix');
  const materialBag = Object.values(ITEMS).find(
    (item) => item.kind === 'bag' && item.materialsOnly === true && item.bagSlots === 24,
  );
  if (!materialBag) throw new Error('24-slot material bag missing from live catalog');
  const stack = (units: number) => ({
    itemId: materialId,
    count: units,
    materialSources: measuredMaterialComposition(units, shape, cursor),
  });
  meta.bags = Array.from({ length: BAG_SOCKETS }, () => materialBag.id);
  meta.inventory = Array.from({ length: bagCapacity(meta.bags) }, () => stack(20));
  const bankSlots = BANK_BASE_SLOTS + BANK_PURCHASED_SLOTS_MAX + BANK_MAX_BONUS_SLOTS;
  meta.bank.inventory = Array.from({ length: bankSlots + BANK_BAG_SOCKETS * 24 }, () => stack(20));
  meta.vault.stock = {};
  const perMaterial = vaultCapacityPerMaterial(meta.vault);
  meta.vault.special = materialIds.map((id) => ({ ...stack(perMaterial), itemId: id }));
  meta.vendorBuyback = Array.from({ length: 12 }, () => stack(20));
}

function sourceCount(state: CharacterState): number {
  const keys = new Set<string>();
  const add = (slot: InvSlot): void => {
    for (const row of slot.materialSources ?? []) keys.add(JSON.stringify(row.source));
  };
  for (const slot of state.inventory ?? []) add(slot);
  for (const slot of state.bank?.inventory ?? []) add(slot);
  for (const slot of state.vendorBuyback ?? []) add(slot);
  for (const slot of state.vault?.special ?? []) add(slot);
  return keys.size;
}

function materialSourceBytes(state: CharacterState): number {
  return Buffer.byteLength(JSON.stringify(state), 'utf8');
}

// This matrix measures source-bearing occupancy separately from the existing
// gear-heavy band. Its rows describe legal source compositions, not a universal
// maximum or an expected production occupancy.
describe('whole-character material source composition matrix', () => {
  it('measures representative and maximal source shapes with conservation', () => {
    for (const shape of MATERIAL_SOURCE_CASES) {
      const sim = maximalCharacterSim();
      applyMeasuredMaterialCase(sim, shape);
      const first = sim.serializeCharacter(sim.playerId) as CharacterState;
      const secondSim = makeSim(52, CEILING_EPOCH_MS);
      const secondPid = secondSim.addPlayer('warrior', `Matrix-${shape}`, { state: first });
      const second = secondSim.serializeCharacter(secondPid) as CharacterState;
      const thirdSim = makeSim(53, CEILING_EPOCH_MS);
      const thirdPid = thirdSim.addPlayer('warrior', `Matrix-${shape}-again`, { state: second });
      const third = thirdSim.serializeCharacter(thirdPid) as CharacterState;

      expect(third).toEqual(second);
      expect(second.inventory).toHaveLength(112);
      expect(second.bank?.inventory).toHaveLength(228);
      expect(second.vendorBuyback).toHaveLength(12);
      expect(second.vault?.special).toHaveLength(vaultMaterialIds().size);
      expect(second.vault?.stock).toEqual({});
      expect(second.inventory.every((slot) => slot.count === 20)).toBe(true);
      expect(second.bank?.inventory.every((slot) => slot.count === 20)).toBe(true);
      const perMaterial = vaultCapacityPerMaterial({ upgrades: VAULT_UPGRADE_RUNGS });
      expect(perMaterial).toBe(1000);
      expect(second.vault?.special?.every((slot) => slot.count === perMaterial)).toBe(true);

      const expectedSources =
        shape === 'representative'
          ? 1
          : shape === 'varied'
            ? 5
            : 112 * 20 + 228 * 20 + 12 * 20 + vaultMaterialIds().size * perMaterial;
      expect(sourceCount(second)).toBe(expectedSources);
      process.stdout.write(
        `[professions-blob-material-sources] ${JSON.stringify({
          label: shape,
          compactJSONBytes: materialSourceBytes(second),
          sources: sourceCount(second),
          warningBytes: CHARACTER_BLOB_WARN_BYTES,
          relationToWarning:
            materialSourceBytes(second) < CHARACTER_BLOB_WARN_BYTES ? 'below' : 'at-or-above',
          physicalUnits: 112 * 20 + 228 * 20 + 12 * 20 + vaultMaterialIds().size * perMaterial,
        })}\n`,
      );
    }
  });
});

describe('the whole-character gear-heavy maximal blob (Phase 18 U-MEASURE)', () => {
  it('measures the conservative full-gear plus referral-receipt field envelope without truncation', () => {
    const source = maximalCharacterSim();
    const settled = makeSim(54, CEILING_EPOCH_MS);
    const pid = settled.addPlayer('warrior', 'ReceiptEnvelope', {
      state: source.serializeCharacter(source.playerId)!,
    });
    const baseline = settled.serializeCharacter(pid)!;
    // Independent field maxima, NOT a simultaneously reachable storage state:
    // 284 actual receipts need 284 protected bags (proved in referral_reward_growth),
    // so their bags would replace the heavy item payloads in this fixture.
    const receipts = Object.fromEntries(
      Array.from({ length: 284 }, (_, index) => [2_147_483_647 - index, { redeemed: 31 }]),
    );
    const loaded = makeSim(55, CEILING_EPOCH_MS);
    const loadedPid = loaded.addPlayer('warrior', 'ReceiptEnvelope', {
      state: { ...baseline, referralRewards: receipts, referralInviterRewards: 31 },
    });
    const state = loaded.serializeCharacter(loadedPid)!;
    expect(state.referralRewards).toEqual(receipts);
    expect(state.referralInviterRewards).toBe(31);
    expect(state.bank).toEqual(baseline.bank);
    const bytes = Buffer.byteLength(JSON.stringify(state));
    const baselineBytes = Buffer.byteLength(JSON.stringify(baseline));
    // +19 at the merge of the Staff of Changing's discovery id (PR 4281);
    // +26 with reins_nightwing_chimera.
    // 258,415 -> 258,437 with Wobbles the Slime's reins (+22, kept).
    // Release merge adds 555 bytes, independently pinned by the content equation below:
    // skull 42 + Titan 26 + PvP titles 138 + Hard maze 34 + skull bag 62
    // + vault retune 119 + quiver 66 + quest shields 68. No storage limit changes.
    // Advanced riding adds the sparse ridingTier scalar (+15, PR 4390).
    // +204 with the locked-out helper title chain: five deed rows (179) and the
    // helperBossKills counter (25).
    // Crucible Perfecting retune: +80, the same two professions-block terms
    // (the second promotion, the healer waist's Stamina key); stored copies
    // keep their key set.
    // The Riftforged Band rework: 261,480 -> 262,949 (+1,469): six recipe ids
    // in knownRecipes (+149) plus the new band items' discovery ids.
    // Quest chain and recovery +143, five deeds +178, three Core discovery ids +67.
    // Rift currency in the Materials Vault: 263,621 -> 264,876 (+1,255), the
    // vault stocking Rift Essence and the 50 rift gems as materials.
    expect(baselineBytes).toBe(264876 + 68);
    expect(bytes - baselineBytes).toBe(8284);
    // 266,699 -> 266,721 with Wobbles the Slime's reins (+22, kept).
    // Helper title chain +204 and Crucible Perfecting retune +80 (the same
    // accounted terms as the baseline above), plus the Riftforged Band rework's
    // +1469 and +388, its four crafting quest ids (+68), and the Rift currency vault stock's +1255.
    expect(bytes).toBe(269764 + 204 + 80 + 1469 + 388 + 68 + 1255);
    // The Riftforged Band rework re-minted the warning to 288 KiB, which this
    // envelope now sits under (saves above it would still remain whole).
    expect(bytes).toBeLessThan(CHARACTER_BLOB_WARN_BYTES);
    process.stdout.write(
      `[referral-conservative-blob-envelope] ${JSON.stringify({ bytes, baselineBytes, receiptBytes: bytes - baselineBytes, warningBytes: CHARACTER_BLOB_WARN_BYTES })}\n`,
    );
  });

  it('settles to a fixed point with every container at its legal ceiling, inside the band', () => {
    const sim = maximalCharacterSim();
    const s1 = sim.serializeCharacter(sim.playerId) as CharacterState;
    const second = makeSim(52, CEILING_EPOCH_MS);
    const pid2 = second.addPlayer('warrior', 'Maximal', { state: s1 });
    const s2 = second.serializeCharacter(pid2) as CharacterState;
    const third = makeSim(53, CEILING_EPOCH_MS);
    const pid3 = third.addPlayer('warrior', 'MaximalB', { state: s2 });
    const s3 = third.serializeCharacter(pid3) as CharacterState;
    expect(s3).toEqual(s2);
    expect(Object.keys(s3).sort()).toEqual(Object.keys(s2).sort());
    expect(s2.buddies).toEqual({
      owned: ['horse', 'crystal_lich', 'forgemaw', 'sprites'],
      last: 'crystal_lich',
      names: {
        horse: 'ABCDEFGHIJKLMNOP',
        crystal_lich: 'ABCDEFGHIJKLMNOP',
        forgemaw: 'ABCDEFGHIJKLMNOP',
        sprites: 'ABCDEFGHIJKLMNOP',
      },
    });
    // Four retained companions and maximum-length custom names, including the key.
    const fullBuddyCollectionBytes = Buffer.byteLength(JSON.stringify(s2.buddies), 'utf8') + 11;
    expect(fullBuddyCollectionBytes).toBe(218);
    const stampBuddyBytes = 39; // Sprites' owned id (10) plus named row (29).
    const buddyCollectionBytes = fullBuddyCollectionBytes - stampBuddyBytes;

    // The professions block rides inside at its own ceiling: the same band the
    // professions arm pins, so the two measurements can never describe
    // different fixtures.
    const professions = professionsBytes(s2);
    // Upper edge +149 for the six Riftforged Band recipe ids (19,371 measured).
    expect(professions).toBeGreaterThan(18922);
    expect(professions).toBeLessThan(19452);

    // Every container really reached its ceiling through the load (the
    // `field in state` and non-empty pins above are the pattern): a load clamp
    // that started truncating, or a field the serializer dropped, reds here
    // by name rather than as a band miss.
    expect(s2.level).toBe(MAX_LEVEL);
    expect(s2.questsDone).toHaveLength(Object.keys(QUESTS).length);
    const cadenceCount = Object.values(QUESTS).filter((q) => q.repeatCadenceTicks).length;
    expect(s2.questLog).toHaveLength(cadenceCount);
    expect(cadenceCount).toBeGreaterThanOrEqual(7);
    expect(s2.bags?.every((id) => id && ITEMS[id]?.bagSlots === 16)).toBe(true);
    expect(s2.bags).toHaveLength(4);
    expect(BACKPACK_SLOTS).toBe(16);
    expect(s2.inventory).toHaveLength(16 + 4 * 16);
    // Derived from the load-side name rule so a widened crafter alphabet moves
    // the fixture instead of freezing an understatement, with the literal
    // pinned beside it so the derivation cannot self-vacuate (the 11d F1
    // idiom). The signer answers to isLegalCrafterName, NOT to the generic
    // payload string ceiling, so 16 is the widest signer any legal mint can
    // stamp, not a fixture choice.
    expect(MAX_CRAFTED_BY_LENGTH).toBe(16);
    expect(
      s2.inventory?.every((row) => row.instance?.signer?.length === MAX_CRAFTED_BY_LENGTH),
    ).toBe(true);
    expect(s2.bank?.inventory).toHaveLength(24 + 72 + 36 + 4 * 16);
    expect(s2.bank?.purchasedSlots).toBe(72);
    expect(s2.bank?.bonusSlots).toBe(36);
    expect(s2.bank?.unlockedSockets).toBe(4);
    expect(s2.bank?.appliedStorageKeys).toHaveLength(12);
    expect(s2.bank?.appliedStorageKeys?.every((k) => k.length === 200)).toBe(true);
    expect(s2.vendorBuyback).toHaveLength(12);
    expect(new Set(s2.vendorBuyback?.map((row) => row.instance?.signer)).size).toBe(12);
    for (const row of [...(s2.inventory ?? []), ...(s2.bank?.inventory ?? [])]) {
      expect(row.itemId).toBe(STORED_COLLECTION_ITEM_ID);
      expect(row.instance?.perfectingBound).toBe(true);
      expect(row.instance?.boundTo).toBe(PRODUCTION_WIDTH_BOUND_TO);
      expect(row.instance?.perfected).toBe(true);
      expect(row.instance?.perfectingBonus).toEqual(
        perfectedBonusStats(ITEMS[row.itemId], recipeById(`recipe_${row.itemId}`)!),
      );
      expect(row.instance?.name).toBe(PROMOTED_CAP_NAME);
      expect(row.instance?.rolled?.quality).toBe('legendary');
    }
    for (const row of s2.vendorBuyback ?? []) {
      // Bound copies cannot be sold; the legal buyback maximum is unprogressed.
      expect(row.instance?.perfectingBonus).toBeDefined();
      expect(row.instance?.boundTo).toBeUndefined();
      expect(row.instance?.perfectingBound).toBeUndefined();
      expect(row.instance?.perfected).toBeUndefined();
      expect(row.instance?.name).toBeUndefined();
    }
    expect(Object.keys(s2.vault?.stock ?? {})).toHaveLength(vaultMaterialIds().size);
    expect(vaultMaterialIds().size).toBeGreaterThan(100);
    expect(s2.vault?.upgrades).toBe(VAULT_UPGRADE_RUNGS);
    expect(Object.keys(s2.raidLockouts ?? {})).toHaveLength(
      Object.keys(DUNGEONS).length + WORLD_BOSSES.length,
    );
    expect(Object.keys(s2.deeds ?? {})).toHaveLength(Object.keys(DEEDS).length);
    expect(s2.deedStats?.itemsDiscovered).toHaveLength(Object.keys(ITEMS).length);
    expect(Object.keys(ITEMS).length).toBeGreaterThan(900);
    expect(s2.deedStats?.visited?.length ?? 0).toBeGreaterThan(20);
    expect(Object.keys(s2.deedStats?.dungeonClears ?? {})).toHaveLength(
      2 * Object.keys(DUNGEONS).length,
    );
    expect(Object.keys(s2.reliquary?.firstFind ?? {})).toHaveLength(RELIQUARY_ITEM_TO_PAGES.size);
    expect(s2.reliquary?.marks).toHaveLength(RELIQUARY_MARK_IDS.size);
    expect(s2.reliquary?.recent).toHaveLength(12);
    expect(s2.reliquary?.illuminatedPages).toHaveLength(RELIQUARY_PAGES.length);
    expect(Object.keys(s2.delveClears ?? {})).toHaveLength(Object.keys(DELVES).length);
    expect(s2.delveLoreUnlocked).toHaveLength(5);
    expect(s2.heroicDaily?.marked).toHaveLength(Object.keys(DUNGEONS).length);
    expect(s2.loadouts).toHaveLength(MAX_LOADOUTS);
    expect(s2.loadouts?.every((l) => l.bar.length === SAVED_LOADOUT_BAR_SLOTS)).toBe(true);
    expect(Object.keys(s2.cooldowns?.abilities ?? {}).length).toBeGreaterThan(5);
    expect(Object.keys(s2.honorArenaDaily?.winsByOpponent ?? {})).toHaveLength(
      Object.keys(CLASSES).length,
    );

    // THE MEASUREMENT, in the save path's own unit (UTF-8 bytes, what
    // characterUpdateStatement measures). Band discipline as the professions
    // arm: the upper edge is measurement plus one and the floor measurement
    // minus 380, so any growth reds the day it lands and a wholesale shrink
    // cannot hide.
    //
    // MEASURED at Phase 18 (U-MEASURE): 151,495 bytes against the committed tip
    // 021d6c32ad, taken in a throwaway worktree at that SHA because the branch's
    // working tree was carrying other Phase 18 units' in-flight content at the
    // time and a band anchored on a moving tree is anchored on nothing.
    //
    // RE-BASED, same phase, to 151,525 bytes, band 151,145..151,526. The delta
    // is +30 and it is MEASURED, not inferred: the per-key split before and
    // after moves in exactly one key, `reliquary` 16,907 to 16,937, and no
    // other key moves at all. The whole of it is ONE new mark id joining
    // reliquary.marks, `gather_event:golden_harvest` (27 characters, 30 bytes
    // as `"<id>",` in the sorted array), which the phase's farm-bed rare-event
    // unit added to RELIQUARY_MARK_IDS (31 members to 32). Predicted from that
    // id's own literal BEFORE the confirming run and measured EXACTLY, drift
    // zero. The professions block did not move (17,596 both sides).
    // Two corrections to the first cut of this paragraph, both of which a
    // measurement settles and a guess would not: the zone and temple content
    // edits in flight beside it move NOTHING here (they re-tune existing rows
    // rather than add ids), and the item and deed tables did not grow either
    // (profession_items.ts added a noDiscard flag to an existing item and
    // deeds.ts only comments), so `deedStats.itemsDiscovered`, `deeds` and
    // `questsDone` are byte-identical across the re-base. "Some content rows
    // landed" is the shape of claim this file exists to refuse: the honest
    // statement names the ONE row and its byte count.
    //
    // THE PHASE-CLOSE OBLIGATION, and it is not discharged by this re-base.
    // This band is measured against a tree whose content is STILL MOVING, so
    // every figure here is provisional until the phase's last content unit
    // lands. A red here mid-phase is not a regression and is never widened
    // away: re-measure, attribute the delta to the rows that caused it the way
    // the +30 is attributed above, and re-base at measurement minus 380 and
    // plus one. The band is then re-measured ONCE MORE AT THE PHASE CLOSE,
    // after the last content unit, and THAT measurement is the one the QA twin
    // freezes. Carrying this instruction forward is the point: a successor who
    // finds this arm red and only moves the numbers has done half the work.
    //
    // TWO predictions were on record and they disagreed, so both are stated.
    // The STANDING carry was the Phase 11d arithmetic one, "roughly 41.4 KB"
    // (38.9 KB taken on the v0.36.0 tree, plus the professions block's growth
    // since), and it is labelled an arithmetic carry in its own source. The
    // honest statement of it is that it was never a measurement of THIS
    // fixture: the 38.9 KB recipe armed level, quests, recipes, nodes, beds,
    // skills and 140 instanced container slots, and nothing else. It predates
    // the Book of Deeds (deedStats alone measured 30,145 in that baseline, the
    // largest single term), the Reliquary, the Materials Vault, the raid
    // lockouts, the loadout list and the bank purchase ladder, and it counted
    // 140 instanced slots where the legal ceiling is now 268 (80 carried, 176
    // bank, 12 buyback). The measurement is 3.66x that carry, and the carry is
    // superseded, not adjusted.
    //
    // The SECOND prediction was derived for this run and written before it:
    // every large container built straight from the live content tables and
    // stringified, with no serializer in the loop, summing to 136,196; plus
    // the professions block's own measured 17,596 (17,595 in-blob: the
    // subset's two braces go, one separating comma arrives); plus a 2,414
    // allowance for the scalars and small records, itself the measured
    // non-professions remainder of the professions ceiling fixture at the
    // Phase 11d merged tree. PREDICTED 156,205, measured 151,495, drift
    // -4,710, and every term of it is accounted:
    //   -2,144  the crafter signature at its real width. The prediction
    //           stamped 24 characters; the widest signer a legal mint can
    //           stamp is MAX_CRAFTED_BY_LENGTH = 16, because the load answers
    //           it to isLegalCrafterName (item_instance_load.ts) rather than
    //           to the generic payload string ceiling. 8 bytes x 268 rows.
    //   -3,917  the Reliquary tally is NOT a second top-level record. The
    //           fixture writes reliquary.counts as its own map; the serializer
    //           folds each tally into that relic's firstFind entry as a
    //           `count` field (serializeReliquaryState), so the 285 relic ids
    //           are paid for once, not twice.
    //   -1,040  the loadout allocation and bar at their real widths (the
    //           allocation is a spec plus six talent rows, and a bar entry is
    //           an ability id like `heroic_strike`, shorter than the
    //           prediction's guess).
    //     -116  one digit per vault stock row, 116 materials.
    //      +12  the widest unrestricted bag id is one character wider than the
    //           prediction assumed, across `bags` and `bank.socketBags`.
    //   +2,863  deedStats.visited, which the prediction left empty and the
    //           fixture arms from the authored deed marks.
    //     -365  the scalar allowance, which really measures 2,049 here.
    // The three terms the prediction got EXACTLY right are the ones that are
    // pure content-table arithmetic with no shape question in them: `deeds`
    // (10,369), `questsDone` (4,620) and `raidLockouts` (541).
    // The locked-out helper title chain (five dgn_helper_* deed rows, 179 bytes, and
    // the helperBossKills counter, 25) is stripped first, so every historical pin
    // below keeps measuring the catalogue it was minted against.
    const helperDeedIds = new Set([
      'dgn_helper_helper',
      'dgn_helper_assistant',
      'dgn_helper_oathkeeper',
      'dgn_helper_lightbearer',
      'dgn_helper_selfless',
    ]);
    const ledgerS2: CharacterState = {
      ...s2,
      deeds: Object.fromEntries(
        Object.entries(s2.deeds ?? {}).filter(([id]) => !helperDeedIds.has(id)),
      ),
      deedStats: {
        ...s2.deedStats,
        counters: Object.fromEntries(
          Object.entries(s2.deedStats?.counters ?? {}).filter(([id]) => id !== 'helperBossKills'),
        ),
      } as CharacterState['deedStats'],
    };
    expect(
      Buffer.byteLength(JSON.stringify(s2), 'utf8') -
        Buffer.byteLength(JSON.stringify(ledgerS2), 'utf8'),
    ).toBe(179 + 25);
    const bytes = Buffer.byteLength(JSON.stringify(ledgerS2), 'utf8');
    // The maximal fixture fills every DEEDS row. Isolate the new seasonal Feat
    // before replaying the historical content ledger: exactly 35 bytes for
    // `"feat_pumpkin_hunter":"2026-08-08",`. This does not change any ceiling.
    const withoutPumpkinHunter: CharacterState = {
      ...ledgerS2,
      deeds: Object.fromEntries(
        Object.entries(ledgerS2.deeds ?? {}).filter(([id]) => id !== 'feat_pumpkin_hunter'),
      ),
    };
    expect(ledgerS2.deeds?.feat_pumpkin_hunter).toBe('2026-08-08');
    const pumpkinHunterBytes =
      bytes - Buffer.byteLength(JSON.stringify(withoutPumpkinHunter), 'utf8');
    expect(pumpkinHunterBytes).toBe(35);
    const withoutSeasonalBoss: CharacterState = {
      ...withoutPumpkinHunter,
      deeds: Object.fromEntries(
        Object.entries(withoutPumpkinHunter.deeds ?? {}).filter(
          ([id]) => id !== 'feat_old_thatchgrin',
        ),
      ),
      deedStats: {
        ...withoutPumpkinHunter.deedStats,
        counters: Object.fromEntries(
          Object.entries(withoutPumpkinHunter.deedStats?.counters ?? {}).filter(
            ([id]) => id !== 'thatchgrinKills',
          ),
        ),
        itemsDiscovered: (withoutPumpkinHunter.deedStats?.itemsDiscovered ?? []).filter(
          (id) => id !== 'thatchgrin_sweet_sack' && id !== 'strawling_charm',
        ),
      },
    };
    const seasonalBossBytes =
      Buffer.byteLength(JSON.stringify(withoutPumpkinHunter), 'utf8') -
      Buffer.byteLength(JSON.stringify(withoutSeasonalBoss), 'utf8');
    expect(seasonalBossBytes).toBe(102);
    // The rest of Gourdlight Eve (feature/halloween-event), stripped the same way so the
    // historical ledger below replays the v0.45.0 integration's own catalogue exactly.
    // Phase 1 adds 143: the rounds quest id (22), feat_gourdlight_guise's deed row (37)
    // and four discovered item ids (84). Phase 3 adds 270: the three title-writ Feat rows
    // (112) and seven discovered item ids, three draughts, three writs and the broom's
    // reins (158). Round 9 adds 110: Hester's five toys as discovered item ids. The six
    // rotating dailies add 352: their quest ids (165) and nine discovered item ids (187).
    // Ids are listed literally so a new Gourdlight row reds here by name.
    const gourdlightDeeds = new Set([
      'feat_gourdlight_guise',
      'feat_title_gourdlit',
      'feat_title_trickster',
      'feat_title_hollow_grinned',
      'feat_gourdlight_doorsteps',
      'feat_gourdlight_errands',
      'feat_gourdlight_frights',
      'feat_gourdlight_eve_complete',
    ]);
    const gourdlightItems = new Set([
      'carved_pumpkin_head',
      'gourdlight_sweet',
      'gourdlight_treat_pouch',
      'jar_of_mischief',
      'rattlebone_draught',
      'haunting_draught',
      'batwing_draught',
      'writ_of_the_gourdlit',
      'writ_of_the_trickster',
      'writ_of_the_hollow_grin',
      'reins_emberbristle_broom',
      'prankers_pumpkin',
      'wanderwisp_lantern',
      'sack_of_startled_bats',
      'murmurwick_candle',
      'gurglegreen_cauldron',
      'crabapple_chew',
      'gourdseed_brittle',
      'hearthroot_toffee',
      'lantern_mint_drop',
      'owlwatch_fudge',
      'emberwoven_sheaf',
      'cursed_candle_stub',
      'gourdlight_crow_feather',
      'thatchgrin_patch_pumpkin',
    ]);
    const gourdlightQuests = new Set([
      'q_gourdlight_rounds',
      'q_gourdlight_daily_patch',
      'q_gourdlight_daily_boo',
      'q_gourdlight_daily_wicks',
      'q_gourdlight_daily_towns',
      'q_gourdlight_daily_feathers',
      'q_gourdlight_daily_baskets',
    ]);
    const withoutGourdlightEve: CharacterState = {
      ...withoutSeasonalBoss,
      questsDone: (withoutSeasonalBoss.questsDone ?? []).filter((id) => !gourdlightQuests.has(id)),
      deeds: Object.fromEntries(
        Object.entries(withoutSeasonalBoss.deeds ?? {}).filter(([id]) => !gourdlightDeeds.has(id)),
      ),
      deedStats: {
        ...withoutSeasonalBoss.deedStats,
        visited: (withoutSeasonalBoss.deedStats?.visited ?? []).filter(
          (mark) => !mark.startsWith('gourdlight:'),
        ),
        itemsDiscovered: (withoutSeasonalBoss.deedStats?.itemsDiscovered ?? []).filter(
          (id) => !gourdlightItems.has(id),
        ),
      },
    };
    const gourdlightRestBytes =
      Buffer.byteLength(JSON.stringify(withoutSeasonalBoss), 'utf8') -
      Buffer.byteLength(JSON.stringify(withoutGourdlightEve), 'utf8');
    // round 10: the cauldron's id is 3 characters shorter than the retired play broom's
    // Round 12 adds four deed rows plus the bounded 27-mark checklist, 1,125 bytes.
    expect(gourdlightRestBytes).toBe(143 + 270 + 107 + 352 + 1125);
    // Every Gourdlight Eve byte in this fixture: 35 + 102 + 143 + 270 + 107 + 352 + 1,125 = 2,134.
    const gourdlightEveBytes = pumpkinHunterBytes + seasonalBossBytes + gourdlightRestBytes;
    expect(gourdlightEveBytes).toBe(2134);
    // Attribute the stamp-card feature independently from the historical ledger:
    // twenty more bank slots, five discoverable item ids and the paired sprites. Mount relics reuse
    // an existing illuminated page and add no character-save key in this fixture.
    // Preserve this historical attribution: Wobbles already existed before its reins
    // moved into the referral table; the companion contribution is the paired sprites.
    const stampIds = new Set(
      Object.keys(REFERRAL_STAMP_ITEMS).filter((id) => id !== 'reins_wobbles_slime'),
    );
    const beforeStampCards: CharacterState = {
      ...withoutGourdlightEve,
      buddies: {
        ...ledgerS2.buddies!,
        owned: ledgerS2.buddies!.owned!.filter((id) => id !== 'sprites'),
        names: Object.fromEntries(
          Object.entries(ledgerS2.buddies!.names ?? {}).filter(([id]) => id !== 'sprites'),
        ),
      },
      bank: {
        ...ledgerS2.bank!,
        bonusSlots: 16,
        inventory: ledgerS2.bank!.inventory.slice(0, -20),
      },
      deedStats: {
        ...withoutGourdlightEve.deedStats,
        itemsDiscovered: (withoutGourdlightEve.deedStats?.itemsDiscovered ?? []).filter(
          (id) => !stampIds.has(id),
        ),
      },
    };
    expect(stampIds.size).toBe(5);
    const stampCardBytes =
      bytes - gourdlightEveBytes - Buffer.byteLength(JSON.stringify(beforeStampCards), 'utf8');
    const bankRewardBytes =
      20 * (Buffer.byteLength(JSON.stringify(ledgerS2.bank!.inventory[0]), 'utf8') + 1);
    const stampDiscoveryBytes = [...stampIds].reduce((sum, id) => sum + id.length + 3, 0);
    expect(stampCardBytes).toBe(bankRewardBytes + stampDiscoveryBytes + stampBuddyBytes);
    // Check the current payload independently of the historical counterfactual ledger.
    expect(bytes).toBeLessThan(CHARACTER_BLOB_WARN_BYTES);
    process.stdout.write(
      `[referral-blob-growth] ${JSON.stringify({ bytes, stampCardBytes, bankRewardBytes, stampDiscoveryBytes, stampBuddyBytes })}\n`,
    );
    // The two Band releases add 66 discoveries, six recipes, twelve quests
    // and five deeds. Strip these together (+1,469, +388 and +68 bytes) so
    // the historical ledger below replays unchanged.
    const bandItemIds = new Set([
      ...Object.keys(RIFTFORGED_BAND_ITEMS),
      ...Object.keys(RIFTFORGED_GEM_ITEMS),
    ]);
    const bandRecipeIds = new Set(RIFTFORGED_BAND_RECIPES.map((recipe) => recipe.id));
    const bandDeeds = new Set([
      'dgn_riftforged',
      'dgn_bound_to_the_beyond',
      'dgn_flawless_resonance',
      'dgn_transcendence',
      'dgn_master_of_the_rift',
    ]);
    const withoutBand: CharacterState = {
      ...beforeStampCards,
      questsDone: beforeStampCards.questsDone?.filter((id) => !id.startsWith('q_band_')),
      deeds: Object.fromEntries(
        Object.entries(beforeStampCards.deeds ?? {}).filter(([id]) => !bandDeeds.has(id)),
      ),
      knownRecipes: (beforeStampCards.knownRecipes ?? []).filter((id) => !bandRecipeIds.has(id)),
      deedStats: {
        ...beforeStampCards.deedStats,
        itemsDiscovered: (beforeStampCards.deedStats?.itemsDiscovered ?? []).filter(
          (id) => !bandItemIds.has(id),
        ),
      },
    };
    expect(bandItemIds.size).toBe(66);
    expect(bandRecipeIds.size).toBe(6);
    const bandBytes =
      Buffer.byteLength(JSON.stringify(beforeStampCards), 'utf8') -
      Buffer.byteLength(JSON.stringify(withoutBand), 'utf8');
    expect(bandBytes).toBe(1469 + 388 + 68);
    // Referral armour adds seven discovery ids and no saved entitlement fields.
    // Strip only these entries before replaying the historical growth ledger.
    const referralIds = new Set(Object.keys(REFERRAL_ITEMS));
    const withoutReferral: CharacterState = {
      ...withoutBand,
      deedStats: {
        ...withoutBand.deedStats,
        itemsDiscovered: (withoutBand.deedStats?.itemsDiscovered ?? []).filter(
          (id) => !referralIds.has(id),
        ),
      },
    };
    expect(referralIds.size).toBe(7);
    const beforeReferralBytes = Buffer.byteLength(JSON.stringify(withoutReferral), 'utf8');
    // 241,763 on the membership integration: the release's 233,515 plus the
    // quest gear (+5,019), quest blues (+1,688) and role fill (+1,541) underneath.
    // 242,954 on the v0.45.0 integration: plus the Mirefen world-boss branch (+1,191).
    // 249,054 with the five-dungeon rework (PR 4352), re-measured 2026-10 at
    // its merge 106a086b617: +6,100, not the +3,130 first attributed here
    // (reliquary +2,453, deedStats.itemsDiscovered +2,818, and 24 more deeds
    // +829). 249,939 with the account-wide buddy merge 7bc9c74af57: +885, the
    // new buddies record (+179 with its key) and +706 of discoverable item ids.
    // Unchanged from there through the referral cards and the later v0.45.0
    // integration merges. 249,958 with the Staff of Changing's discovery id
    // (`"membership_staff",`, +19, PR 4281), isolated with membership below.
    // 249,984 -> 250,006 with Wobbles the Slime's reins (+22, kept).
    // Advanced riding adds the sparse ridingTier scalar (+15, PR 4390).
    // Crucible Perfecting retune: +80, the same two accounted terms.
    // Rift currency in the Materials Vault: +1,255 (Rift Essence and the 50
    // rift gems now stocked as materials), the same term as the baseline.
    expect(beforeReferralBytes).toBe(252250);
    expect(bytes - gourdlightEveBytes - stampCardBytes - bandBytes - beforeReferralBytes).toBe(122);
    expect(fieldBytes(withoutBand, 'deedStats') - fieldBytes(withoutReferral, 'deedStats')).toBe(
      122,
    );
    // Membership adds nine discoverable item ids (the eight pieces, then the
    // Staff of Changing's 19 bytes, PR 4281) and no character entitlement
    // fields; the byte history below predates the staff. Isolate the measured content-only growth from the settled save:
    // 233,360 -> 233,515 bytes, all 155 bytes in itemsDiscovered (241,608 ->
    // 241,763 with the quest gear, blues and role fill underneath; 242,799 -> 242,954 with
    // the Mirefen world-boss branch too; 249,784 -> 249,939 with the five-dungeon
    // rework and the account-wide buddies). Removing only those ids
    // must reproduce the preceding measurement exactly.
    const membershipIds = new Set(Object.keys(MEMBERSHIP_ITEMS));
    const withoutMembership: CharacterState = {
      ...withoutReferral,
      deedStats: {
        ...withoutReferral.deedStats,
        itemsDiscovered: (withoutReferral.deedStats?.itemsDiscovered ?? []).filter(
          (id) => !membershipIds.has(id),
        ),
      },
    };
    expect(membershipIds.size).toBe(9);
    const beforeMembershipBytes = Buffer.byteLength(JSON.stringify(withoutMembership), 'utf8');
    // 249,810 -> 249,832 with Wobbles the Slime's reins (+22, kept).
    // Crucible Perfecting retune: +80, the same two accounted terms.
    // Rift currency in the Materials Vault: +1,255, the same term again.
    expect(beforeMembershipBytes).toBe(252076);
    expect(beforeReferralBytes - beforeMembershipBytes).toBe(174);
    expect(
      fieldBytes(withoutReferral, 'deedStats') - fieldBytes(withoutMembership, 'deedStats'),
    ).toBe(174);

    // Isolate this retune from all inherited content and identity changes.
    const priorVault = structuredClone(ledgerS2);
    if (!priorVault.vault) throw new Error('maximal fixture lacks its vault');
    const stockRows = Object.keys(priorVault.vault.stock).length;
    priorVault.vault.upgrades = 5;
    for (const id of Object.keys(priorVault.vault.stock)) priorVault.vault.stock[id] = 200;
    const vaultRetuneBytes = bytes - Buffer.byteLength(JSON.stringify(priorVault), 'utf8');
    expect(vaultRetuneBytes).toBe(stockRows + 1);
    // 169 material rows (118 plus Rift Essence and the 50 rift gems) + 1.
    expect(vaultRetuneBytes).toBe(170);
    process.stdout.write(
      `[professions-blob-compact-vault] ${JSON.stringify({
        bytes,
        stockRows,
        vaultRetuneBytes,
        warningBytes: CHARACTER_BLOB_WARN_BYTES,
      })}\n`,
    );

    const reMint =
      'the whole-character band is a RE-MEASURE obligation, not a budget: ' +
      'record the measured value in the ledger above with what moved it, then re-base ' +
      'the floor at measurement minus 380 and the edge at measurement plus one. ' +
      'Never widen the edge to absorb a difference. THE PHASE IS STILL LANDING ' +
      'CONTENT: this band is measured against a moving tree, so a red here mid-phase ' +
      'means re-measure and re-base, and the band is re-measured ONCE MORE at the ' +
      'phase close after the LAST content unit lands. The close measurement is the ' +
      'one the QA twin freezes.';
    // RE-BASED at the Phase 18 QA close, the measurement the twin froze:
    // 151,584 bytes, up 59 from the 151,525 the sweep measured. The mover was
    // the tenth release sync (release/v0.42.0), whose content the fixture
    // walked; no packet unit added a field to the blob in the QA round, and the
    // shape remained unchanged (the same containers at the same ceilings,
    // still a fixed point).
    //
    // RE-BASED again after the two v0.42.0 mount integrations: 151,656 bytes,
    // exactly +72. The one moving top-level key is deedStats: its closed-world
    // itemsDiscovered set gained `reins_mech_bird` (18 serialized bytes),
    // `reins_lanternback_troll` (26), and `reins_chimeglass_tortoise` (28).
    // Those three `"<id>",` terms sum to the measured delta; no persisted shape
    // or legal ceiling moved.
    //
    // RE-BASED again after the Field Kit discovery (intentional gathering
    // kit): 151,668 bytes, exactly +12. deedStats.itemsDiscovered gained one
    // more entry, `field_kit` (9 characters, 12 bytes as `"field_kit",` in the
    // array). MEASURED directly below, not inferred: cloning the settled state
    // with that one entry removed and re-stringifying isolates the term from
    // every other key in the blob. Re-measured and re-based per the rule
    // above, never widened: the floor is measurement minus 380 and the edge is
    // measurement plus one, so the band remains exactly 381 bytes wide.
    // Crucible integration 2026-09-05: 209,261 bytes measured on the
    // pre-field-kit, pre-hammer tree (the anchor the field_kit and hammer
    // blocks below both build their deltas from). The current catalog with
    // the OLD fixture measured
    // 156,144; the six fixture-repair deltas below sum to 53,117 exactly.
    // Most growth is previously omitted stored progress and promotion, not a
    // per-swap ledger or solely the two new fields.
    const fixtureBaseline = {
      equipment: 273,
      equipmentInstance: 1593,
      inventory: 16254,
      bank: 38365,
      vendorBuyback: 2454,
      knownRecipes: 5937,
    } as const;
    const fixtureDelta = Object.fromEntries(
      Object.entries(fixtureBaseline).map(([key, value]) => [
        key,
        fieldBytes(withoutReferral, key as keyof typeof fixtureBaseline) - value,
      ]),
    );
    // Re-pinned 2026-09-11 with the stamina baseline model: a masterwork or
    // Perfecting bake on a caster piece now carries its Stamina growth beside
    // Intellect and Spirit (tierDeltaStats, item_budget.ts), so every baked
    // copy in the maximal bags and bank is a few bytes longer and the
    // equipped-instance delta shrinks by the same shape.
    // Faction ladder rework: knownRecipes +134 (the four learned faction
    // formula ids at their widths plus quotes and commas), equipmentInstance
    // +11 (the worn copy's widest legal enchant marker is now a faction
    // formula id); the professions band above re-measured at 18,975.
    // The trinket slot (PR 4173) then adds its equipment row (the id-ordered
    // first trinket a warrior can wear, bastion_sigil): 115 to 141.
    // Crucible Perfecting retune: equipmentInstance -6 to 74 (+80), the
    // second promoted cap slot (64) and the healer waist's Stamina key (16).
    expect(fixtureDelta).toEqual({
      equipment: 141,
      equipmentInstance: 74,
      inventory: 16400,
      bank: 36080,
      vendorBuyback: 756,
      // 62 + 134: the four learned faction formula ids retained in
      // knownRecipes (content/enchants.ts, the faction ladder rework).
      // 196 + 247: the faction quartermasters' five recipe ids and three enchant
      // ids in knownRecipes (itemized at the professions band above).
      knownRecipes: 443,
    });
    // field_kit (below) is the ONE Field Kit deedStats entry inside this same
    // settled state; the fixture-repair deltas above are Crucible-only and
    // measured against the pre-field-kit baseline, so subtract it here rather
    // than folding it into 156,144. Isolating it FIRST (rather than folding
    // it into the hammer-recipe arithmetic below) keeps the two PRs' content
    // deltas independently attributable: field_kit touches only
    // deedStats.itemsDiscovered, the hammer recipe/proof content below is
    // diffed against this SAME field-kit-excluded snapshot, so neither term
    // contaminates the other regardless of merge order.
    const fieldKitDiscoveries = (withoutReferral.deedStats?.itemsDiscovered ?? []).filter(
      (id) => id === 'field_kit',
    );
    expect(
      fieldKitDiscoveries,
      'field_kit must appear exactly once in the settled itemsDiscovered set',
    ).toHaveLength(1);
    const withoutFieldKit: CharacterState = {
      ...withoutReferral,
      deedStats: {
        ...withoutReferral.deedStats,
        itemsDiscovered: (withoutReferral.deedStats?.itemsDiscovered ?? []).filter(
          (id) => id !== 'field_kit',
        ),
      },
    };
    const counterfactualBytes = Buffer.byteLength(JSON.stringify(withoutFieldKit), 'utf8');
    // The five World PvP deed dates add only 138 bytes: three 27-byte rows,
    // one 28-byte row and one 29-byte row. The timer is unarmed in this fixture.
    const pvpTitleDeedIds = [
      'pvp_flag_1h',
      'pvp_flag_3h',
      'pvp_flag_6h',
      'pvp_flag_24h',
      'pvp_flag_168h',
    ] as const;
    const withoutPvpTitleDeeds = JSON.parse(JSON.stringify(withoutFieldKit)) as CharacterState;
    for (const id of pvpTitleDeedIds) {
      expect(withoutFieldKit.deeds?.[id]).toBe('2026-08-08');
      delete withoutPvpTitleDeeds.deeds?.[id];
    }
    expect(fieldBytes(withoutFieldKit, 'deeds') - fieldBytes(withoutPvpTitleDeeds, 'deeds')).toBe(
      138,
    );
    expect(
      counterfactualBytes - Buffer.byteLength(JSON.stringify(withoutPvpTitleDeeds), 'utf8'),
    ).toBe(138);
    for (const key of Object.keys(withoutFieldKit) as (keyof CharacterState)[]) {
      if (key !== 'deeds') expect(withoutPvpTitleDeeds[key], key).toEqual(withoutFieldKit[key]);
    }
    expect(
      beforeReferralBytes - counterfactualBytes,
      'field_kit contributes exactly one array entry',
    ).toBe(12);

    // The one-time hammer recipe/proof content adds against the pre-hammer,
    // field-kit-excluded fixture (156144): the Crucible fixture-repair deltas
    // above, plus 183 bytes of existing quest/deed/Reliquary catalog entries
    // the hammer recipe references, plus the 1,548-byte Bramblehide/Nythgap
    // release content delta measured directly below (commit 0ca3d01a60:
    // one new deed, 28 deedStats.itemsDiscovered ids across the normal and
    // heroic forms, 14 reliquary.firstFind rows, and one new
    // reliquary.illuminatedPages entry, all still present in
    // `withoutFieldKit`). Diffed against `withoutFieldKit` (not `withoutReferral`) so
    // field_kit's 12 bytes never leak into either attributed term. MEASURED
    // after this release merge's settle (hammer content, field_kit, and the
    // Bramblehide content together): the equation and every forgeBaseline
    // delta below hold exactly as recorded on the pre-field-kit,
    // pre-Bramblehide tree once the Bramblehide rows are counterfactually
    // removed below.
    const BRAMBLEHIDE_NORMAL_ITEM_IDS = [
      'bramblehide_cinch',
      'bramblehide_crown',
      'bramblehide_grips',
      'bramblehide_harness',
      'bramblehide_legguards',
      'bramblehide_mantle',
      'bramblehide_treads',
      'courtiers_bonefang',
      'gravecourt_hewer',
      'stormhymn_chain_grips',
      'stormhymn_chain_treads',
      'thornpeak_moonhide_cowl',
      'thornpeak_wardblade',
      'votive_ward_of_the_deathless_court',
    ] as const;
    /** Byte attribution only: remove the Bramblehide/Nythgap release content
     * (the one deed, its itemsDiscovered ids, its reliquary firstFind rows,
     * and its Reliquary page) without changing any other payload. Mirrors
     * `withoutCrucibleContent` above; the two never overlap in item id. */
    function withoutBramblehideContent(state: CharacterState): CharacterState {
      const copy = JSON.parse(JSON.stringify(state)) as CharacterState;
      const discoveredIds = new Set([
        ...BRAMBLEHIDE_NORMAL_ITEM_IDS,
        ...BRAMBLEHIDE_NORMAL_ITEM_IDS.map((id) => `heroic_${id}`),
      ]);
      if (copy.deeds) delete copy.deeds['col_set_bramblehide'];
      if (copy.deedStats?.itemsDiscovered)
        copy.deedStats.itemsDiscovered = copy.deedStats.itemsDiscovered.filter(
          (id) => !discoveredIds.has(id),
        );
      if (copy.reliquary) {
        for (const id of BRAMBLEHIDE_NORMAL_ITEM_IDS) delete copy.reliquary.firstFind?.[id];
        copy.reliquary.illuminatedPages = copy.reliquary.illuminatedPages?.filter(
          (id) => id !== 'conquerors_set_bramblehide',
        );
      }
      return copy;
    }
    // The two goblin_rocket_sled/rallycart_rxt developer-mount reins items
    // (content/items.ts, content/mounts.ts): dev-grant only, on the same
    // terms as the other DEVELOPER_MOUNTS reins rows, so they join
    // deedStats.itemsDiscovered (the closed-world Object.keys(ITEMS) set the
    // fixture arms) but touch no other field: neither RELIQUARY_MARK_IDS nor
    // RELIQUARY_ITEM_TO_PAGES gains a row for them, because reliquary.ts adds
    // them to RELIQUARY_HORIZON_MOUNTS through `mounts(...)`, the {kind:
    // 'mount'} relic family, which reads live mount ownership rather than
    // persisted reliquary state (the same reasoning that keeps the DEEDS/
    // deeds.ts Vale Cup and Fiesta retirement edits in this same merge byte-
    // neutral: those touch only desc/renown/feat metadata on EXISTING ids,
    // never deedStats or reliquary). MEASURED directly, isolating the three ids
    // the same way withoutFieldKit/withoutBramblehideContent do: 71 bytes
    // exactly, `"reins_rallycart_rxt",` (19 characters, 22 bytes) plus
    // `"reins_goblin_rocket_sled",` (24 characters, 27 bytes) plus
    // `"reins_avian_strider",` (19 characters, 22 bytes) in the sorted
    // itemsDiscovered array.
    const DEV_MOUNT_RELEASE_ITEM_IDS = [
      'reins_rallycart_rxt',
      'reins_goblin_rocket_sled',
      'reins_avian_strider',
      'reins_nightwing_chimera',
      'reins_wobbles_slime',
    ] as const;
    function withoutDevMountReleaseContent(state: CharacterState): CharacterState {
      const copy = JSON.parse(JSON.stringify(state)) as CharacterState;
      if (copy.deedStats?.itemsDiscovered)
        copy.deedStats.itemsDiscovered = copy.deedStats.itemsDiscovered.filter(
          (id) => !(DEV_MOUNT_RELEASE_ITEM_IDS as readonly string[]).includes(id),
        );
      return copy;
    }
    const withoutDevMountRelease = withoutDevMountReleaseContent(withoutFieldKit);
    const devMountReleaseDelta =
      fieldBytes(withoutFieldKit, 'deedStats') - fieldBytes(withoutDevMountRelease, 'deedStats');
    // 97 -> 119 with Wobbles the Slime's reins (`"reins_wobbles_slime",`, 22 bytes).
    expect(devMountReleaseDelta).toBe(119);
    expect(
      counterfactualBytes - Buffer.byteLength(JSON.stringify(withoutDevMountRelease), 'utf8'),
    ).toBe(119);
    // The Mirefen world boss (Balgath, the One-Eyed Foreman) and its quest
    // chain: the one content mover on this branch. Attributed exactly the way
    // withoutFieldKit, withoutBramblehideContent and withoutDevMountRelease
    // above are, by cloning the settled state and removing only this feature's
    // ids. It touches five top-level keys and nothing else, and each term is
    // MEASURED, not inferred:
    //   questsDone    +22  `"q_socketwrights_due",`, the Socketwright's Due
    //                      quest that hands out the Shardpike.
    //   raidLockouts  +42  `"worldboss:balgath_cyclops":<ms>,`, the world-boss
    //                      lockout row the fixture arms for every shipped boss,
    //                      beside the existing worldboss:thunzharr_waking_peak.
    //   deeds         +58  cmb_balgath (27) and cmb_balgath_ten (31) as
    //                      `"<id>":"2026-08-08",`.
    //   deedStats    +181  the balgathKills counter the two deeds trigger on
    //                      (22) plus the eight new item ids in the closed-world
    //                      itemsDiscovered set (159).
    //   reliquary    +369  seven firstFind rows (348) and the one
    //                      conquerors_balgath illuminated page (21).
    // skerrits_shardpike is the eighth discovered id but carries NO firstFind
    // row: the quest tool is not a Reliquary relic, so it pays in
    // itemsDiscovered only. Diffed against withoutDevMountRelease, like the
    // Bramblehide block below, so none of the three release deltas can leak
    // into another; the id sets are disjoint, so the order they compose in
    // cannot change any term.
    const BALGATH_ITEM_IDS = [
      'barrowhide_pauldrons',
      'fenwright_grips',
      'foremans_barrowmaul',
      'foremans_wage_band',
      'loomshard_eye',
      'mirelight_locket',
      'mirestone_stride',
      'skerrits_shardpike',
      // The Mirefen muster rework's lent pike: `"muster_shardpike",` (19 bytes) in
      // itemsDiscovered only, no firstFind row (a loan is not a relic).
      'muster_shardpike',
      // Balgath's loot: five trinkets and the Craterglass Stave, each with an
      // itemsDiscovered id and a Reliquary firstFind row (115 + 295 bytes).
      'knucklebone_of_balgath',
      'muster_standard',
      'guttered_eye',
      'barrowstone_heart',
      'muster_grapnel',
      'craterglass_stave',
    ] as const;
    // The muster quest chain (content/mirefen_muster_quests.ts) and its drill deed.
    const MUSTER_QUEST_IDS = ['q_muster_summons', 'q_muster_pike_drill', 'q_muster_trophy'];
    function withoutBalgathContent(state: CharacterState): CharacterState {
      const copy = JSON.parse(JSON.stringify(state)) as CharacterState;
      const itemIds = new Set<string>(BALGATH_ITEM_IDS);
      if (copy.deeds) {
        delete copy.deeds['cmb_balgath'];
        delete copy.deeds['cmb_balgath_ten'];
        delete copy.deeds['cmb_point_taken'];
      }
      if (copy.deedStats?.counters) delete copy.deedStats.counters['balgathKills'];
      if (copy.deedStats?.itemsDiscovered)
        copy.deedStats.itemsDiscovered = copy.deedStats.itemsDiscovered.filter(
          (id) => !itemIds.has(id),
        );
      if (copy.questsDone)
        copy.questsDone = copy.questsDone.filter(
          (id) => id !== 'q_socketwrights_due' && !MUSTER_QUEST_IDS.includes(id),
        );
      if (copy.raidLockouts) {
        delete copy.raidLockouts['worldboss:balgath_cyclops'];
        delete copy.raidLockouts['weeklyquest:q_muster_trophy'];
      }
      if (copy.reliquary) {
        for (const id of BALGATH_ITEM_IDS) delete copy.reliquary.firstFind?.[id];
        copy.reliquary.illuminatedPages = copy.reliquary.illuminatedPages?.filter(
          (id) => id !== 'conquerors_balgath',
        );
      }
      return copy;
    }
    const withoutBalgath = withoutBalgathContent(withoutDevMountRelease);
    const balgathDelta = Object.fromEntries(
      (['questsDone', 'raidLockouts', 'deeds', 'deedStats', 'reliquary'] as const).map((key) => [
        key,
        fieldBytes(withoutDevMountRelease, key) - fieldBytes(withoutBalgath, key),
      ]),
    );
    // The muster quest chain adds MEASURED: questsDone +59 (its three quest ids) and deeds
    // +31 (cmb_point_taken); its weekly is a kill credit that owns no item, so deedStats
    // gains nothing from it, and the fixture's weekly lock is not armed, so raidLockouts
    // is unchanged.
    expect(balgathDelta).toEqual({
      questsDone: 81,
      raidLockouts: 42,
      deeds: 89,
      // deedStats 200 -> 315 and reliquary 369 -> 664 with Balgath's loot (six ids).
      deedStats: 315,
      reliquary: 664,
    });
    // The five keys above are the WHOLE delta: the whole-state diff matches
    // their sum, so no other field moved with this feature.
    expect(
      Buffer.byteLength(JSON.stringify(withoutDevMountRelease), 'utf8') -
        Buffer.byteLength(JSON.stringify(withoutBalgath), 'utf8'),
    ).toBe(1191);
    expect(Object.values(balgathDelta).reduce((sum, value) => sum + value, 0)).toBe(1191);
    const preReleaseCounterfactual = withoutBramblehideContent(withoutBalgath);
    // The Bramblehide/Nythgap release content, attributed exactly against
    // f73615a511 (the last test-ledger commit, where the settled ceiling
    // measured 209,486): one deed (35 bytes), 28 deedStats.itemsDiscovered
    // ids across the normal and heroic forms (742 bytes), and 14 reliquary
    // firstFind rows plus one illuminated page (771 bytes), summing to the
    // 1,548-byte total this merge's content brought in (current staged
    // measures 211,034, exactly 209,486 + 1,548). Every other professions
    // and non-professions field is byte-identical across the merge.
    // Measured against withoutBalgath, not withoutFieldKit: the three dev-mount
    // ids and the world-boss content isolated above must not leak into this
    // delta, or the deedStats term would read 813 (742 + the 71 already
    // attributed) and then more again with the world boss's own ids.
    const bramblehideDelta = Object.fromEntries(
      (['deeds', 'deedStats', 'reliquary'] as const).map((key) => [
        key,
        fieldBytes(withoutBalgath, key) - fieldBytes(preReleaseCounterfactual, key),
      ]),
    );
    expect(bramblehideDelta).toEqual({ deeds: 35, deedStats: 742, reliquary: 771 });
    expect(Object.values(bramblehideDelta).reduce((sum, value) => sum + value, 0)).toBe(1548);
    // Plus 50 for the two Eastbrook hub practice quests (q_hub_know_your_numbers,
    // q_hub_healing_numbers) joining questsDone in this maximal fixture: 23 and
    // 21 characters as `"<id>",` in the sorted array (26 + 24 bytes). MEASURED,
    // not inferred, same as every other row this equation names.
    // Plus 375 at the release/v0.43.0 merge into feature/world-quests: the
    // branch's eight world-quest deeds in the maximal character's deeds row
    // (+285; 0abacf03af, c5f0329076, 2e6508f52b, 91fdf36c86) and its four quest
    // items in deedStats.itemsDiscovered (+90; c5d5fe1718). Removing both
    // reproduces every release pin; measured on the merged tree.
    // Plus 358 at the wq-reputation merge: the 15 faction quartermaster item
    // ids in the maximal character's deedStats.itemsDiscovered (sorted array
    // rows of `"<id>",`). MEASURED on the merged tree (55,601 to 55,959;
    // the deedStats row below moves 111 to 469 by the same 358).
    // Plus 282 at the faction standing deeds: the seven prog_*_trusted /
    // prog_*_champion / prog_faction_champion_all ids in the maximal
    // character's deeds row (each `"<id>":"2026-08-08",`: 170 characters of
    // ids plus 16 bytes of quoting, colon, date and comma per row). MEASURED
    // (55,959 to 56,241; the deeds row below moves 317 to 599).
    // Plus 105 at the Clue Scroll content: the two exp_clue_* deed ids in the
    // deeds row (41 characters of ids plus 2 x 16 = 73) and the two clue item
    // ids (clue_scroll, treasure_casket) in deedStats.itemsDiscovered (26
    // characters of ids plus 2 x 3 = 32). Predicted from the literals BEFORE
    // the run (56,241 to 56,346; the deeds row below moves 599 to 672 and
    // deedStats 469 to 501).
    // Plus 154 at the fourth release/v0.44.0 base merge: the release's
    // Eastbrook ferry round-trip deed (exp_harbor_to_harbor, +36 in the deeds
    // row) and its four ferry:<from>_<to> visit marks (+118 in deedStats), earned
    // in this maximal fixture (the release's own attribution).
    // Plus 13,496 for the Warfare Season 2 honor stock (139 item ids across the
    // maximal fixture's discovered-item and reliquary fields). MEASURED on the
    // release: the settled blob grew by exactly this much when the stock landed.
    // Plus 1,209 for the Mirefen world-boss branch merged over release/v0.44.0 (799,
    // then +410 with Balgath's loot): the five-key balgathDelta measured and summed above.
    expect(counterfactualBytes - 156144).toBe(
      Object.values(fixtureDelta).reduce((sum, value) => sum + value, 0) +
        183 +
        1548 +
        50 +
        // 49 -> 71 with the Viridian Valestrider's reins (PR 4175, release/v0.44.0 base merge) in the dev-mount isolation; 97 with reins_nightwing_chimera (+26); 119 with
        // reins_wobbles_slime (+22).
        119 +
        375 +
        358 +
        // Plus 17 at the weekly emissary rebase: the Emissary's Cache id in the
        // maximal character's deedStats.itemsDiscovered (the deedStats row
        // below moves 469 to 486 by the same 17). MEASURED (56,241 to 56,258).
        // Plus 105 at the Clue Scroll content (the two deed ids and the two
        // item ids).
        282 +
        17 +
        105 +
        // Plus 371 at the faction ladder rework: the 17 new faction rows
        // (13 periphery pieces and 4 formulas) in the maximal character's
        // deedStats.itemsDiscovered, 320 characters of ids plus 3 bytes of
        // quoting and comma each. Predicted from the literals BEFORE the run
        // (56,508 to 56,879; the deedStats row below moves by the same 371).
        371 +
        // Plus 1,136 at the trinket slot (PR 4173) landing on the integration
        // branch: the 18 trinket ids in the maximal character's
        // deedStats.itemsDiscovered (270 characters of ids plus 18 x 3 = 324)
        // and the 17 trinket Reliquary pages in its reliquary rows (+812).
        // MEASURED on the integration tree (the deedStats row below moves by
        // the same 324 and reliquary 80 to 892).
        1136 +
        // Plus 13,496 at the second release/v0.44.0 base merge: Warfare Season 2's
        // 139 honor item ids (deedStats.itemsDiscovered +4,648 and the reliquary
        // rows +8,848, the release's own attribution).
        13496 +
        // The feral staff adds one discovery (23 bytes) and one existing-page
        // Reliquary entry (53 bytes), isolated below.
        76 +
        // The eight Season 2 rings and necks (2026-10-02): eight discoveries
        // (+224, each id plus 3 bytes) and eight existing-page Reliquary entries
        // (+464, each id plus 33 bytes), isolated below. MEASURED.
        688 +
        // Plus 154 at the fourth release/v0.44.0 base merge (the ferry deed and
        // its four visit marks, attributed above).
        154 +
        // Plus 533 at the faction currency stock (Buried Hoards merge): the 19 new
        // faction quartermaster item ids (recipes, formulas, their crafted goods,
        // cartographers_ink, the allied conveniences) in deedStats.itemsDiscovered.
        // Its other mover, the eight retainable recipe and enchant ids in
        // knownRecipes (+247), is already inside fixtureDelta.knownRecipes above.
        533 +
        // Plus 4,711 at the Buried Hoards content: cmb_coinsack_caught in the deeds
        // row (+35), the 96 hoard gear ids and the four treasure_map_* ids in
        // itemsDiscovered (+2,889), the hoardGoblinKills counter (+26), and the 32
        // hoard gear reliquary.firstFind rows plus the conquerors_buried_hoards page
        // (+1,761), Blaine's itemization; MEASURED on the 2026-09-28 merged tree.
        4711 +
        // Plus 1,191 for the Mirefen world-boss branch (balgathDelta above), at its
        // release/v0.45.0 merge.
        1191 +
        // Plus 5,019 at the choose-one leveling quest gear: its 245 item ids in
        // deedStats.itemsDiscovered (5,019 = the ids' characters plus 245 x 3 of
        // quoting and comma; greens carry no Reliquary pages). Predicted from the
        // literals BEFORE the run and MEASURED equal (77,204 to 82,223).
        5019 +
        // Plus 1,688 at the quest blue rewards: the 76 rare item ids generated for
        // the quests that already reward a blue (1,688 = the ids' characters plus
        // 76 x 3; quest rares carry no Reliquary pages either). Predicted from the
        // literals BEFORE the run and MEASURED equal (82,223 to 83,911).
        1688 +
        // Plus 1,541 at the quest role fill: the 49 leather caster greens and the
        // 26 rares of the own-armor rule (1,541 = the ids' characters plus 75 x 3,
        // no Reliquary pages). Predicted from the literals BEFORE the run and
        // MEASURED equal (83,911 to 85,452).
        1541 +
        // Membership's nine discoverable item ids (the eight pieces plus the Staff
        // of Changing's 19 bytes, PR 4281), isolated from withoutReferral above.
        174 +
        // Plus 6,100 at the five-dungeon rework (PR 4352) on the v0.45.0
        // integration, MEASURED 2026-10 across its merge (fc742198392 to
        // 106a086b617): deeds +829 (24 more deed rows, its encounter deeds and
        // its lore guide's), deedStats.itemsDiscovered +2,818 and reliquary
        // +2,453. The branch's own attribution (3,089 + 41) undercounted the
        // merged tree by 2,970.
        829 +
        2818 +
        2453 +
        // Companion items are removed: 724 discovery bytes less than the release.
        // The four supported companions remain collection state only.
        buddyCollectionBytes +
        // Lantern Hall deeds and discovered seal/reins ids.
        281 +
        // Plus 42 for the World PvP trophy skull: `"pvp_trophy_skull",` in
        // deedStats.itemsDiscovered (+19; the deedStats row below moves by the
        // same 19) and, because the skull is a provenance-tracked material, its
        // row in the Materials Vault stock this fixture fills to every
        // material's ceiling (+23). MEASURED on this tree.
        42 +
        // Plus 26 for the sixth lifetime-XP rung: prog_titan in the deeds row
        // (10 characters of id plus 16 bytes of quoting, colon, date and comma),
        // earned by this maximal fixture. MEASURED (77,204 to 77,230).
        26 +
        // The five World PvP title dates, isolated above without any other field change.
        138 +
        // Plus 34 for the Hard wisp-maze deed row that this maximal fixture earns,
        // measured on the merged v0.45 tree.
        34 +
        // Plus 62 for the World PvP Skull Bag (an honor purchase, so a Warfare
        // armory relic): `"pvp_skull_bag",` in deedStats.itemsDiscovered (+16)
        // and its reliquary.firstFind row (+46). MEASURED on this tree.
        62 +
        // The ten-rung vault raises the compact ceiling from 200 to 1000:
        // one extra digit in each of 118 stock rows plus upgrades 5 to 10.
        // This composes with every inherited content delta above.
        119 +
        // The Crucible hunter quiver adds 18 deedStats and 48 reliquary bytes.
        66 +
        // Plus 68 for the three leveling quest shields (content/quest_shields.ts):
        // `"lychgate_buckler",` (+19), `"bastion_kite_shield",` (+22) and
        // `"barrowfield_tower_shield",` (+27) in deedStats.itemsDiscovered. Quest
        // rewards carry no Reliquary page, so no firstFind row. MEASURED.
        68 +
        // Advanced riding adds the sparse scalar ,"ridingTier":2 (15 bytes).
        15 +
        // Plus 1,255 for Rift currency in the Materials Vault: Rift Essence
        // and the 50 rift gems now stocked as materials in the maximal vault.
        1255,
    );
    const forgeBaseline = {
      questsDone: 4606,
      knownRecipes: 5953,
      deeds: 10360,
      deedStats: 31570,
      reliquary: 18895,
    } as const;
    expect(
      Object.fromEntries(
        Object.entries(forgeBaseline).map(([key, previous]) => [
          key,
          Buffer.byteLength(
            JSON.stringify(preReleaseCounterfactual[key as keyof typeof forgeBaseline]),
            'utf8',
          ) - previous,
        ]),
      ),
      // questsDone moved from 50 to 100 against the SAME forgeBaseline reference
      // point: the +50 hub practice quest delta above, on top of the prior +50
      // this row already carried. deeds 32 -> 317 and deedStats 21 -> 111 at the
      // release/v0.43.0 merge: the world-quest deeds (+285) and quest items
      // (+90) attributed in the +375 above. deedStats 111 -> 469 at the
      // wq-reputation merge: the faction quartermaster items (+358 above).
      // deeds 317 -> 599 at the faction standing deeds (+282 above); deedStats
      // 469 -> 486 at the weekly emissary rebase (+17 above). deeds 599 -> 672
      // and deedStats 486 -> 518 at the Clue Scroll content (+73 and +32 of the
      // +105 above). At the 2026-09-28 Buried Hoards merge: deeds +35, deedStats
      // +3,448 (533 + 2,889 + 26), knownRecipes +247, reliquary +1,761 (the +533,
      // +4,711 and fixtureDelta +247 above).
    ).toEqual({
      // Faction ladder rework: knownRecipes 30 + 134 (the four learned formula
      // ids), deedStats 518 + 371 (the 17 faction ladder rows), the same two
      // terms the settled-ceiling equation above names. deedStats 889 + 324
      // and reliquary 80 -> 892 at the trinket slot (PR 4173): the 18 trinket
      // item ids and the 17 trinket Reliquary pages (+324 and +812 of the
      // +1,136 above).
      questsDone: 100,
      knownRecipes: 411,
      // deeds 672 -> 708 and deedStats 5,861 -> 5,979 at the fourth
      // release/v0.44.0 base merge: the ferry deed and its four visit marks
      // (the +154 above).
      // deeds 743 -> 1,572 and reliquary 11,501 -> 13,954 at the five-dungeon
      // rework, lore guide deed included, MEASURED 2026-10 across its merge
      // (the +829 and +2,453 above; the branch's own +648 + 41 and +993
      // undercounted the merged tree).
      // deeds 1,572 -> 1,808 with Lantern Hall (#4530), its deed rows (+236 of the +281
      // above), MEASURED on the merged tree.
      deeds: 2006,
      // deedStats +4,648 and reliquary +8,848 at the second release/v0.44.0 base
      // merge: Warfare Season 2's 139 item ids (the 13,496 attributed above).
      // deedStats 9,427 -> 14,446 at the choose-one leveling quest gear: its
      // 245 item ids (the +5,019 above), then -> 16,134 at the quest blue
      // rewards' 76 rare ids (the +1,688 above), then -> 17,675 at the quest
      // role fill's 75 ids (the +1,541 above).
      // Then -> 17,830 with membership item discovery (+155, measured above).
      // Then -> 20,648 at the five-dungeon rework (PR 4352): the +2,818 above,
      // MEASURED across its merge (the branch's own +1,448 undercounted).
      // Then -> 21,354: the 36 legacy buddy item ids add 706 discovery bytes.
      // Then -> 21,373 with the Staff of Changing's discovery id (+19, PR 4281).
      // +18 for the sprite buddy's whistle id in itemsDiscovered: 21373 -> 21436.
      deedStats: 21080,
      reliquary: 14565,
    });
    // Removing field_kit AND the Bramblehide release content reproduces the
    // pre-field-kit, pre-Bramblehide baseline WITH the hammer content still
    // applied: 3884 alone measured 209,261 here (hammer content absent); the
    // hammer content adds its own +213 on top (composed, not inferred: 3885
    // alone recorded that same +213 against its pre-field-kit tree). MEASURED
    // after the real merge settle: 209,474. RE-MEASURED at 209,524 once the
    // hub training dummy and hub healing dummy PRs landed their two guided
    // practice quests (+50, attributed above; neither dummy nor its NPC touches
    // any other field this fixture tracks). RE-MEASURED at 223,269 for Warfare
    // Season 2: exactly +13,496, the 139 honor item ids attributed above.
    expect(
      Buffer.byteLength(JSON.stringify(preReleaseCounterfactual), 'utf8'),
      'field_kit and the Bramblehide release content removed, must reproduce the recorded pre-field-kit Crucible+hammer baseline',
      // 209,773 -> 210,148 at the release/v0.43.0 merge into feature/world-quests:
      // the world-quest deeds and items (+375, attributed above) stay in this
      // counterfactual, which removes only field_kit and the Bramblehide content.
      // 210,506 -> 210,788 at the faction standing deeds (+282, the seven ids).
      // 210,148 -> 210,506 at the wq-reputation merge: the 15 faction
      // quartermaster item ids (+358, attributed above) stay here too.
      // 210,506 -> 210,788 at the faction standing deeds (+282), in the deeds
      // row this counterfactual keeps; +17 at the weekly emissary rebase;
      // +105 at the Clue Scroll content (the two deed ids and the two item ids).
      // 210,910 -> 211,426 at the faction ladder rework (+516: the 17 faction
      // rows in deedStats, +371, the four learned formula ids in knownRecipes,
      // +134, and the worn copy's wider enchant marker, +11), all attributed
      // in the growth equation above.
      // 211,426 -> 212,588 at the trinket slot (PR 4173): the +1,136 of trinket
      // ids and Reliquary pages attributed above plus the 26-byte trinket
      // equipment row, both of which this counterfactual keeps.
      // 212,588 -> 226,084 at the second release/v0.44.0 base merge (+13,496,
      // the Warfare Season 2 stock this counterfactual keeps).
      // 226,084 -> 226,238 at the fourth release/v0.44.0 base merge (+154, the
      // ferry deed and its visit marks, which this counterfactual keeps).
      // 226,238 -> 231,729 at the 2026-09-28 Buried Hoards merge (+5,491: the
      // +247 knownRecipes, +533 and +4,711 attributed above, all kept here).
      // 231,729 -> 236,748 at the choose-one leveling quest gear (+5,019, the
      // 245 item ids attributed above, kept here).
      // 236,748 -> 238,436 at the quest blue rewards (+1,688, the 76 rare ids).
      // 238,436 -> 239,977 at the quest role fill (+1,541, the 75 ids).
      // Membership's eight discovered item ids remain here: +155 bytes (240,132).
      // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: +6,100
      // (240,132 -> 246,232), MEASURED 2026-10 across its merge (the +829,
      // +2,818 and +2,453 attributed above; the branch's own +3,130 undercounted).
      // Retained buddy data adds 706 discovery bytes and 179 collection bytes (247,117).
      // The Staff of Changing's discovery id adds 19 (247,136, PR 4281).
      // The sprite buddy's whistle id adds 18 (247,154).
      // Advanced riding contributes 15 bytes for the armed ridingTier scalar.
      // Crucible Perfecting retune: +80 (second promotion, healer waist Stamina key).
      // Rift currency in the Materials Vault: +1,255 (same term as above).
    ).toBe(249380);
    // Removing ONLY field_kit (the Bramblehide release content and the two
    // dev-mount reins items still present, current staged tree) reproduces
    // 209,524 plus the 1,548-byte Bramblehide delta plus the 71-byte
    // dev-mount delta attributed above: 211,143. OSSBrain integration
    // (goblin_rocket_sled, rallycart_rxt) and the Viridian Valestrider are the
    // dev-mount movers, MEASURED via the devMountReleaseDelta isolation, not
    // inferred; the hub practice quests are the +50 above it. RE-MEASURED at
    // 211,392 for the Viridian Valestrider, exactly +22 over the 211,370
    // above: the one new developer-only mount reins id in
    // deedStats.itemsDiscovered (`"reins_avian_strider",`), inside the same
    // devMountReleaseDelta isolation. RE-MEASURED at 224,888 for Warfare
    // Season 2: exactly +13,496, the same 139 honor item ids.
    expect(
      counterfactualBytes,
      'field_kit removed, must reproduce the current staged Crucible+hammer+Bramblehide+dev-mount+Balgath baseline',
      // 211,370 -> 211,745 at the release/v0.43.0 merge into feature/world-quests:
      // plus the world-quest deeds and items (+375), which this baseline keeps.
      // 211,745 -> 212,103 at the wq-reputation merge (+358, the faction items).
      // 212,103 -> 212,385 at the faction standing deeds (+282); +17 at the
      // weekly emissary rebase; +105 at the Clue Scroll content.
      // 212,507 -> 213,023 at the faction ladder rework (+516, as above).
      // 213,023 -> 213,045 with the Viridian Valestrider's reins (release/v0.44.0 base merge) (+22).
      // 213,045 -> 214,207 at the trinket slot (PR 4173): +1,136 of trinket ids
      // and Reliquary pages plus the 26-byte trinket equipment row.
      // 214,207 -> 227,703 at the second release/v0.44.0 base merge (+13,496).
      // 227,703 -> 227,857 at the fourth release/v0.44.0 base merge (+154).
      // 227,857 -> 233,348 at the 2026-09-28 Buried Hoards merge (+5,491, kept).
      // 233,348 -> 238,367 at the choose-one leveling quest gear (+5,019, kept).
      // 238,367 -> 240,055 at the quest blue rewards (+1,688, kept).
      // 240,055 -> 241,596 at the quest role fill (+1,541, kept).
      // Membership's eight discovered item ids remain here: +155 bytes (241,751).
      // 241,751 -> 242,942 with the Mirefen world-boss branch on the v0.45.0
      // integration (+1,191, the balgathDelta above: the boss content, Balgath's
      // loot, and the muster weekly as a kill credit with no item of its own).
      // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: +6,100
      // (242,942 -> 249,042), MEASURED 2026-10 across its merge (the branch's
      // own +3,130 undercounted).
      // Retained buddy data adds 706 discovery bytes and 179 collection bytes (249,927).
      // The Staff of Changing's discovery id adds 19 (249,946, PR 4281); reins_nightwing_chimera adds 26 (249,972).
      // reins_wobbles_slime adds 22 (249,994).
      // Advanced riding contributes the same 15 bytes here.
      // Crucible Perfecting retune: +80 (second promotion, healer waist Stamina key).
      // Rift currency in the Materials Vault: +1,255 (same term as above).
    ).toBe(252238);
    const priorContent = withoutCrucibleContent(withoutReferral);
    const contentDelta = Object.fromEntries(
      (['knownRecipes', 'deedStats', 'reliquary'] as const).map((key) => [
        key,
        fieldBytes(withoutReferral, key) - fieldBytes(priorContent, key),
      ]),
    );
    expect(contentDelta).toEqual({ knownRecipes: 1221, deedStats: 1328, reliquary: 1971 });
    expect(beforeReferralBytes - Buffer.byteLength(JSON.stringify(priorContent), 'utf8')).toBe(
      4520,
    );
    const metadataDelta = Object.fromEntries(
      (['perfectingBonus', 'perfectingBound'] as const).map((field) => {
        const stripped = JSON.parse(JSON.stringify(withoutReferral)) as CharacterState;
        const instances = [
          ...Object.values(stripped.equipmentInstance ?? {}),
          ...(stripped.inventory ?? []).map((row) => row.instance),
          ...(stripped.bank?.inventory ?? []).map((row) => row.instance),
          ...(stripped.vendorBuyback ?? []).map((row) => row.instance),
        ];
        for (const instance of instances) if (instance) delete instance[field];
        return [field, beforeReferralBytes - Buffer.byteLength(JSON.stringify(stripped), 'utf8')];
      }),
    );
    // Crucible Perfecting retune: perfectingBonus +8, the healer waist record's
    // new `,"sta":1` key (its rolled.stats twin is not in this field).
    expect(metadataDelta).toEqual({ perfectingBonus: 11880, perfectingBound: 5934 });
    // Combined fixture (Crucible baseline + hammer recipe/proof content +
    // field_kit + the Bramblehide/Nythgap release content, commit
    // 0ca3d01a60), measured after this release merge's settle: 211,034
    // bytes (f73615a511, the last test-ledger commit, measured 209,486; the
    // Bramblehide content attributed above accounts for the full +1,548
    // difference).
    //
    // RE-BASED for the merge of the OSSBrain v0.42.0 integration into the
    // hub practice branch: 211,133 bytes, exactly +50 (the two hub practice
    // quests in questsDone) plus +49 (the two developer-only mount reins
    // items, devMountReleaseDelta), each attributed above and each already
    // measured alone on its own parent (211,084 and 211,083 against the
    // shared 211,034). Re-based per the standing rule (floor measurement
    // minus 380, edge measurement plus one, band width unchanged at 381):
    // 210,753..211,134.
    //
    // RE-BASED 2026-09-11 for the stamina baseline model (item_budget.ts,
    // PR 3993): 211,382 bytes, +249 over the 211,133 above. What moved it: a
    // masterwork or Perfecting bake on a caster piece now carries its Stamina
    // growth beside Intellect and Spirit (tierDeltaStats), so every baked copy
    // in the maximal bags and bank is a few bytes longer (the fixtureDelta
    // block above records the same shape: inventory +80, bank +176,
    // equipped-instance delta -7), while the Perfecting bonus metadata lost
    // the zero-valued Spirit keys the old normaliser wrote (-8). Re-based per
    // the standing rule (floor measurement minus 380, edge measurement plus
    // one, band width unchanged at 381): 211,002..211,383.
    // Shifted +17 at the weekly emissary rebase: the held weekly pick row.
    // RE-BASED at the Clue Scroll content: +105 (the two exp_clue_* deed ids in
    // the deeds row, +73, and the two clue item ids in
    // deedStats.itemsDiscovered, +32), both attributed in the growth equation
    // above; no container or ceiling changed shape. On the quests integration
    // branch: 212,519 bytes. Floor at measurement minus 380, edge at
    // measurement plus one: 212,139..212,520.
    // RE-BASED at the faction ladder rework: +516 (the 17 faction rows in
    // deedStats.itemsDiscovered, +371; the four learned formula ids in
    // knownRecipes, +134; the worn copy's wider enchant marker, +11), all
    // attributed in the growth equation above: 213,035 bytes; 213,057 with the Viridian Valestrider's reins (release/v0.44.0 base merge)
    // (+22, the one reins id in deedStats.itemsDiscovered). Floor at
    // measurement minus 380, edge at measurement plus one: 212,677..213,058.
    // RE-BASED at the trinket slot (PR 4173) landing on the integration
    // branch: 214,219 bytes, up 1,162 from 213,057. The movers are the 18
    // trinket ids in deedStats.itemsDiscovered (+324), the 17 trinket
    // Reliquary pages in the reliquary rows (+812) and the trinket equipment
    // row (+26), all attributed in the growth equation above; the trinket's
    // empty instance prunes on save, so no container or ceiling changed shape.
    // Floor at measurement minus 380, edge at measurement plus one:
    // 213,839..214,220.
    // RE-BASED at the second release/v0.44.0 base merge: 227,715 bytes,
    // up 13,496 from 214,219: Warfare Season 2's 139 honor item ids in
    // deedStats.itemsDiscovered and the reliquary firstFind rows (the release's
    // own attribution); no container or ceiling changed shape. Floor at
    // measurement minus 380, edge at measurement plus one: 227,335..227,716.
    // RE-BASED at the fourth release/v0.44.0 base merge: 227,869 bytes,
    // up 154 from 227,715: the release's Eastbrook ferry round-trip deed in the
    // deeds row (+36) and its four visit marks in deedStats (+118), the
    // release's own attribution; no container or ceiling changed shape. Floor
    // at measurement minus 380, edge at measurement plus one:
    // 227489..227870.
    // RE-BASED at the 2026-09-28 release/v0.44.0 merge into feature/buried-hoards:
    // 233,360 bytes, up 5,491 from 227,869: the faction quartermasters' eight
    // retainable recipe and enchant ids in knownRecipes (+247), their 19 item ids
    // in deedStats.itemsDiscovered (+533), and the Buried Hoards content (+4,711:
    // the Coinsack deed, the 100 hoard and treasure-map item ids, the goblin
    // counter, and the 32 firstFind rows plus the hoard Reliquary page), all
    // attributed in the growth equation above; no container or ceiling changed
    // shape. Floor at measurement minus 380, edge at measurement plus one:
    // 232980..233361.
    // RE-BASED at the choose-one leveling quest gear: 238,379 bytes, up 5,019
    // from 233,360: its 245 item ids in deedStats.itemsDiscovered, attributed in
    // the growth equation above (predicted from the literals and measured
    // equal); no container or ceiling changed shape. Floor at measurement minus
    // 380, edge at measurement plus one: 237999..238380.
    // RE-BASED at the quest blue rewards: 240,067 bytes, up 1,688 from 238,379:
    // the 76 rare item ids in deedStats.itemsDiscovered, attributed above
    // (predicted and measured equal); no container or ceiling changed shape.
    // Floor at measurement minus 380, edge at measurement plus one:
    // 239687..240068.
    // RE-BASED for memberships: measured 233,515 bytes, exactly +155 from
    // eight ids in deedStats.itemsDiscovered, isolated above. No container,
    // persisted entitlement field, or ceiling changed. The same 381-byte band
    // moves to measurement minus 380 and measurement plus one.
    // RE-BASED for referral armour: measured 233,637 bytes, exactly +122
    // from the seven discovery ids isolated above. Trusted inviter/account
    // entitlement stays outside CharacterState. Preserve the same 381-byte band.
    // RE-BASED at the quest role fill: 241,608 bytes, up 1,541 from 240,067:
    // the 75 leather caster and own-armor ids in deedStats.itemsDiscovered,
    // attributed above (predicted and measured equal); no container or ceiling
    // changed shape. Floor at measurement minus 380, edge at measurement plus
    // one: 241228..241609.
    // RE-BASED at the membership integration (quest gear, quest blues, the role
    // fill, memberships and referral armour together): 241,885 bytes = 233,360 +
    // 5,019 + 1,688 + 1,541 + 155 + 122, each attributed above. Floor at
    // measurement minus 380, edge at measurement plus one: 241505..241886.
    // RE-BASED at the v0.45.0 integration (the membership integration plus the
    // Mirefen world-boss branch): 243,076 bytes = 241,885 + 1,191 (the
    // balgathDelta attributed above); no container or ceiling changed shape.
    // Floor at measurement minus 380, edge at measurement plus one:
    // 242696..243077.
    // RE-BASED with the five-dungeon rework (PR 4352) on the v0.45.0 integration:
    // 246,206 bytes = 243,076 + 3,089 + 41, attributed above. Floor at measurement
    // minus 380, edge at measurement plus one: 245826..246207.
    // Buddy discovery and collection fields add 885 bytes; keep the 381-byte band.
    // RE-BASED 2026-10 on the merged v0.45.0 integration: 250,061 bytes =
    // 243,076 + 6,100 (the five-dungeon rework MEASURED across its merge
    // 106a086b617: deeds +829, deedStats.itemsDiscovered +2,818, reliquary
    // +2,453; the 3,089 + 41 above undercounted by 2,970) + 885 (buddies). No
    // container or ceiling changed shape, and nothing has moved it since through
    // the head of the integration branch. Floor at measurement minus 380, edge
    // at measurement plus one: 249681..250062.
    // RE-BASED for the Staff of Changing (PR 4281): 250,080 bytes, exactly +19
    // from its one discovery id, isolated above with membership.
    // RE-BASED for the Nightwing Chimaera (reins_nightwing_chimera): 250,106 bytes,
    // +26 from its discovery id, isolated above in DEV_MOUNT_RELEASE_ITEM_IDS.
    // Same 381-byte band: 249726..250107.
    // RE-BASED for Wobbles the Slime (reins_wobbles_slime): 250,128 bytes, +22
    // from its discovery id, isolated above in DEV_MOUNT_RELEASE_ITEM_IDS.
    // Same 381-byte band: 249748..250129.
    // RE-BASED for the sprite buddy: 250,146 bytes, +18 from its whistle id in
    // itemsDiscovered. Floor at measurement minus 380, edge at measurement plus
    // one: 249766..250147.
    // Release composition: 250,982 bytes excluding referral cards; retain the 381-byte band.
    // RE-BASED for advanced riding: up exactly 15 for the sparse ridingTier
    // scalar (250,273). Same 381-byte band.
    // RE-BASED for the Crucible Perfecting retune: 251,117 bytes, +80, the
    // second promoted cap slot (64) and the healer waist's Stamina key in its
    // Perfecting record and rolled.stats (16). Same 381-byte band.
    // RE-BASED for the Riftforged Band rework: 252,506 bytes, exactly +1,469
    // (the six recipe ids and 63 discovery ids isolated above as bandBytes).
    // Floor at measurement minus 380, edge at measurement plus one:
    // The quest chain adds 388 bytes to 252,894. Keep the same 381-byte band.
    // RE-BASED for Rift currency in the Materials Vault: 254,229 bytes, exactly
    // +1,255 (Rift Essence and the 50 rift gems stocked as vault materials).
    // Same 381-byte band: 253849..254230.
    // RE-BASED for the band crafting quests: 254,297 bytes, exactly +68 (four ids in
    // questsDone). Same 381-byte band: 253917..254298.
    expect(bytes - gourdlightEveBytes - stampCardBytes, reMint).toBeGreaterThan(253917);
    expect(bytes - gourdlightEveBytes - stampCardBytes, reMint).toBeLessThan(254298);

    // The Crucible database review approved 229,376 bytes (224 KiB), the first
    // 32-KiB step above the corrected 209,261-byte pre-field-kit fixture it was
    // minted against (historical: that is the figure the threshold's own 32-KiB
    // step was derived from, not this arm's measurement). The previous
    // 163,840-byte threshold warned on this legal modeled state. Measured here,
    // after this release merge's settle: this combined fixture (hammer
    // content, field_kit, the Bramblehide release content, and the two hub
    // practice quests) was 211,084 bytes; with the Warfare Season 2 stock it is
    // 224,900 bytes, 4,476 bytes of headroom below the threshold. Pin the measured
    // relation: a lower threshold or further content growth crossing it
    // requires re-measuring and reviewing both sides together, never silently
    // widening this test's narrow tracking band or the warn threshold itself.
    // This remains a warning only; the save-path tests prove oversized saves
    // stay whole.
    expect(bytes).toBeLessThan(CHARACTER_BLOB_WARN_BYTES);
  });
});
