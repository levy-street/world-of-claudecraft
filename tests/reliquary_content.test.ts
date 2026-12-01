// Reliquary Conqueror catalog integrity: every page source, relic item id, and
// heroic / set membership pin resolves against live content tables. The
// CATALOG stays curated (hand lists in content/reliquary.ts, never an
// unbounded auto-scrape), while this suite DERIVES its expectations from the
// live loot / deed tables so a content change reds until the curator decides.
// Update the literal floors and totals deliberately when product adds content.

import { describe, expect, it } from 'vitest';
import { stackSizeOf } from '../src/sim/bags';
import { CLASSES } from '../src/sim/content/classes';
import { DEED_ORDER, DEEDS } from '../src/sim/content/deeds';
import { drownedLitanyChestItemsForTier } from '../src/sim/content/delves/drowned_litany_loot';
import { delveChestItemsForTier } from '../src/sim/content/delves/lockpick_tiers';
import { DELVE_SHOPS } from '../src/sim/content/delves/shop';
import {
  HEROIC_BOSS_LOOT,
  NYTHRAXIS_RAID_BOSS_ID,
  RETIRED_HEROIC_ITEMS,
} from '../src/sim/content/heroic_loot';
import { HEROIC_VENDOR_STOCK } from '../src/sim/content/heroic_vendor';
import { HOARD_BASE_ITEM_IDS } from '../src/sim/content/hoard_loot';
import { IGNIVAR_DROP_PLACEHOLDER_IDS } from '../src/sim/content/ignivar_drops';
import {
  SET_WARFARE_ASHSTALKER,
  SET_WARFARE_CINDERWEAVE,
  SET_WARFARE_FURYFORGED,
  SET_WARFARE_STORMBOUND,
  SET_WARFARE_THORNHIDE,
} from '../src/sim/content/item_sets';
import { FISHING_RARE_ID, FISHING_TABLES_BY_BAND } from '../src/sim/content/items';
import { MOUNT_KEYS, MOUNTS } from '../src/sim/content/mounts';
import {
  CRAFT_RING,
  craftById,
  GATHERING_PROFESSIONS,
  HARVEST_COMPONENT_SPECIMENS,
} from '../src/sim/content/professions';
import {
  FURY_NPC_ID,
  FURY_STOCK,
  HONOR_QUARTERMASTER_STOCK,
  WARFARE_ITEMS,
  WARFARE_TRINKET_STOCK,
  WORLD_PVP_GOODS_STOCK,
} from '../src/sim/content/pvp_honor';
import {
  isCataloguedRelicItem,
  isCataloguedRelicMark,
  RELIQUARY_ACTIVITY_SOURCE_IDS,
  RELIQUARY_ART_PENDING_HEROIC,
  RELIQUARY_HEROIC_GEAR,
  RELIQUARY_HORIZON_MOUNTS,
  RELIQUARY_HORIZON_TITLES,
  RELIQUARY_HORIZON_WEAPON_SKINS,
  RELIQUARY_ITEM_TO_PAGES,
  RELIQUARY_MARK_IDS,
  RELIQUARY_MARK_TO_PAGES,
  RELIQUARY_PAGE_ORDER,
  RELIQUARY_PAGES,
  RELIQUARY_PAGES_BY_ID,
  RELIQUARY_PROFESSION_MARKS,
  RELIQUARY_PROFESSION_SPECIMEN_ITEMS,
  RELIQUARY_RIFT_RANK_SOURCE_IDS,
  RELIQUARY_SET_MEMBERS,
  RELIQUARY_STORE_SOURCE_ID,
  type ReliquaryPageDef,
  type ReliquaryRelicDef,
  type ReliquarySourceHint,
  reliquaryRelicSource,
} from '../src/sim/content/reliquary';
import {
  RIFT_EPIC_ITEM_IDS,
  RIFT_GEAR_ITEM_IDS,
  RIFT_ITEMS,
  RIFT_LEGENDARY_ITEM_IDS,
  RIFT_RARE_ITEM_IDS,
} from '../src/sim/content/rift/items';
import { SMITH_HEART_PLAYABLE } from '../src/sim/content/smith_heart';
import { VAULT_MATERIAL_POOL } from '../src/sim/content/treasure_maps';
import {
  RESERVED_WEAPON_SKIN_IDS,
  WEAPON_SKIN_LIST,
  WEAPON_SKINS,
} from '../src/sim/content/weapon_skins';
import {
  ALL_RECIPES,
  CAMPS,
  DELVES,
  DUNGEONS,
  ITEMS,
  MOBS,
  NPCS,
  QUESTS,
  ZONES,
  zoneContaining,
} from '../src/sim/data';
import { RARE_SLAIN_TEMPLATES } from '../src/sim/deeds';
import type { LootTier } from '../src/sim/lockpick';
import { mountItemId } from '../src/sim/mounts';
import { craftBonusStatsFor } from '../src/sim/professions/crafting';
import {
  ARMOR_SECONDARY_BY_TYPE,
  DISENCHANT_MATERIAL_BY_QUALITY,
} from '../src/sim/professions/disenchant_reagents';
import { gatherRareEventFlavor } from '../src/sim/professions/gather_events';
import { NODE_HARVEST_TABLE, NODE_MATERIAL_TABLE } from '../src/sim/professions/gathering';
import { MATERIAL_GRADES } from '../src/sim/professions/material_grades';
import {
  catalogCharacterCompletion,
  catalogRankOwned,
  catalogRelicCompletion,
} from '../src/sim/reliquary';
import { riftHeroicClearPool, riftNormalClearPool } from '../src/sim/rift/loot_pools';
import {
  createRiftGearInstance,
  RIFT_BLUE_MOUNT_REINS,
  RIFT_EPIC_MOUNT_REINS,
  RIFT_GREEN_MOUNT_REINS,
} from '../src/sim/rift/progression';
import { Rng } from '../src/sim/rng';
import { ALL_CLASSES, DEED_STAT_KEYS, type ItemDef, type PlayerClass } from '../src/sim/types';
import { weeklyLootPool } from '../src/sim/weekly_rewards';

const CONQUEROR_PAGES = RELIQUARY_PAGES.filter((p) => p.shelf === 'conquerors');
const PROFESSION_PAGES = RELIQUARY_PAGES.filter((p) => p.shelf === 'professions');
const HORIZON_PAGES = RELIQUARY_PAGES.filter((p) => p.shelf === 'horizons');

function itemRelicIds(page: ReliquaryPageDef): string[] {
  return page.relics.filter((r) => r.kind === 'item').map((r) => r.itemId);
}

function markRelicIds(page: ReliquaryPageDef): string[] {
  return page.relics.filter((r) => r.kind === 'mark').map((r) => r.markId);
}

/** Mount reins are Horizons-owned; Conqueror heroic pages must not list them. */
function isMountReinsId(itemId: string): boolean {
  return itemId.startsWith('reins_');
}

/** Buddy whistles are cosmetics, not relics: like mount reins they name a
 *  collectible the Collections window tracks and no Reliquary page ever
 *  catalogs, so a boss table that drops one owes the museum nothing for it. */
function isBuddyWhistleId(itemId: string): boolean {
  return ITEMS[itemId]?.kind === 'buddy';
}

/** `heroic_<base>` ids are auto-generated stat copies (heroic_variants.ts), not the heroic
 *  UNIQUES the Reliquary catalogs (docs/design/reliquary.md, "Adding a page"): the base id
 *  already holds the slot, so listing the variant would double-count one weapon. The catalog
 *  has never contained one. Same shape of deliberate carve-out as mount reins. */
function isHeroicVariantId(itemId: string): boolean {
  return itemId.startsWith('heroic_');
}

/** Redemption tokens (kind 'tool') are per-slot currency a quartermaster
 *  consumes (the Crucible sigils, the heroic_mark pattern), not unique spoils,
 *  so the museum never catalogs them. Same carve-out the delve derivation
 *  already applies to rare+ tools on the Marks counters (delveRarePlusIds). */
function isRedemptionTokenId(itemId: string): boolean {
  return ITEMS[itemId]?.kind === 'tool';
}

// Classifies EVERY live quality (`satisfies` pins the union): a new ItemDef
// quality tier fails tsc here until the curator sorts it museum-in or out.
const RARE_PLUS_BY_QUALITY = {
  poor: false,
  common: false,
  uncommon: false,
  rare: true,
  epic: true,
  legendary: true,
} satisfies Record<NonNullable<ItemDef['quality']>, boolean>;
const RARE_PLUS_QUALITIES = new Set(
  Object.entries(RARE_PLUS_BY_QUALITY)
    .filter(([, rarePlus]) => rarePlus)
    .map(([quality]) => quality),
);

/** Rare-or-better by live ITEMS quality (missing or unknown ids never are). */
function isRarePlus(itemId: string): boolean {
  const item = ITEMS[itemId];
  return item !== undefined && RARE_PLUS_QUALITIES.has(item.quality ?? 'common');
}

/**
 * Every mob a dungeon can field: DungeonDef.spawns[].mobId plus each reached
 * mob's boss-summoned adds (MobTemplate.summonAdds), followed recursively
 * with a visited set so chained summons stay bounded. Summoned adds drop
 * through the same MobTemplate.loot seam as spawned mobs, so the museum
 * derivations below must reach them too.
 */
function dungeonMobIds(dungeonId: string): string[] {
  const dungeon = DUNGEONS[dungeonId];
  expect(dungeon, dungeonId).toBeDefined();
  const visited = new Set<string>();
  const queue = dungeon.spawns.map((s) => s.mobId);
  while (queue.length > 0) {
    const mobId = queue.pop();
    if (mobId === undefined || visited.has(mobId)) continue;
    visited.add(mobId);
    const mob = MOBS[mobId];
    expect(mob, `${dungeonId} reaches unknown mob ${mobId}`).toBeDefined();
    if (mob?.summonAdds) queue.push(mob.summonAdds.mobId);
  }
  return [...visited];
}

/** Item ids a dungeon's ground objects (DungeonDef.objects) yield on
 *  interaction; templateId rows are door/exit portals, never loot. */
function dungeonObjectItemIds(dungeonId: string): string[] {
  const objects = DUNGEONS[dungeonId].objects ?? [];
  return objects.filter((o) => o.templateId === undefined && o.itemId !== '').map((o) => o.itemId);
}

/**
 * Rare+ drop ids a dungeon can actually yield. The seam: DUNGEONS (data.ts
 * merge of DUNGEON_DEFS + TEMPLE_DUNGEON_DEFS + WILDHEART_DUNGEON_DEFS)
 * reaches its mobs through dungeonMobIds (spawns plus summoned adds), loot
 * hangs off MobTemplate.loot (src/sim/types.ts), never the DungeonDef itself,
 * and ground objects contribute their interaction yield. Filler falls out by
 * live ITEMS quality, not hand-listing.
 *
 * DELIBERATE CARVE-OUT, written at the read per docs/design/reliquary.md's
 * own curation latitude ("do not auto-include every loot table row without
 * review"): kind 'recipe' pattern items are EXCLUDED from the derived set.
 * The phase 11 apex patterns are epic drops on the Nythraxis table, but a
 * pattern is repeatable (0.04 per kill), tradable, and consumed on learn:
 * not conquerable unique loot, so no Reliquary page exists for one and the
 * equality pin must not demand it (the build decision in the Phase 11 BUILT
 * ledger; the ruling-10 tools precedent plus non-uniqueness carry the call).
 * The carve-out is kind-keyed, never id-listed, so a future pattern joins it
 * automatically; its vacuity guard below pins that it excludes EXACTLY the
 * live raid patterns and nothing else, so it can never silently over-carve.
 */
function isReliquaryCarvedOut(itemId: string): boolean {
  return ITEMS[itemId]?.kind === 'recipe';
}

// Crafting materials fall out by kind too: 'junk' is the material
// convention (crucible_professions.ts), and a reagent like the Core of the
// Last Flame is banked and consumed, not a conquerable relic (the
// professions doctrine: the crafted OUTPUTS are the uniques). The liveness
// arm in the raid-page describe proves this filter excludes a real epic row.
function isMaterialId(itemId: string): boolean {
  return (
    ITEMS[itemId]?.kind === 'junk' ||
    // Forgebreaker's retained quest ember is spent by its one-use recipe.
    // The hammer is the unique, not the consumed proof. Ordinary quest items
    // are NOT excluded: only live recipe reagents join the material rule.
    (ITEMS[itemId]?.kind === 'quest' &&
      ALL_RECIPES.some((recipe) => recipe.reagents.some((reagent) => reagent.itemId === itemId)))
  );
}

function dungeonRarePlusLootIds(
  dungeonId: string,
  opts?: { includeCarvedOut?: boolean },
): string[] {
  // The includeCarvedOut arm exists ONLY for the vacuity guard below, which
  // diffs this ONE walk against itself instead of second-modeling it (the
  // recorded second-model-of-a-walk trap): a future third loot source added
  // here is automatically covered by the guard with no twin to update. The
  // flag lifts the recipe carve-out alone: redemption tokens (the Crucible
  // sigils are epic 'tool' rows on both raid bosses' tables) and materials
  // fall out by kind on both arms, and the liveness pins in the raid-page
  // describe prove each of those two filters really excludes something.
  const include = opts?.includeCarvedOut === true;
  const admits = (itemId: string): boolean =>
    isRarePlus(itemId) &&
    !isRedemptionTokenId(itemId) &&
    !isMaterialId(itemId) &&
    (include || !isReliquaryCarvedOut(itemId));
  const ids = new Set<string>();
  for (const mobId of dungeonMobIds(dungeonId)) {
    for (const entry of MOBS[mobId]?.loot ?? []) {
      if (entry.itemId !== undefined && admits(entry.itemId)) ids.add(entry.itemId);
    }
  }
  for (const itemId of dungeonObjectItemIds(dungeonId)) {
    if (admits(itemId)) ids.add(itemId);
  }
  return [...ids].sort();
}

/** Every item id a dungeon's mobs (summoned adds included) or ground objects
 *  can yield, any quality. */
function dungeonLootIdsAnyQuality(dungeonId: string): Set<string> {
  const ids = new Set<string>();
  for (const mobId of dungeonMobIds(dungeonId)) {
    for (const entry of MOBS[mobId]?.loot ?? []) {
      if (entry.itemId !== undefined) ids.add(entry.itemId);
    }
  }
  for (const itemId of dungeonObjectItemIds(dungeonId)) ids.add(itemId);
  return ids;
}

/**
 * Rng whose chance() answers follow a fixed script and whose every OTHER draw
 * fails loudly. Both delve chest functions draw at most two chance() rolls
 * per call and nothing else; this class ENFORCES that premise instead of
 * assuming it: a chance() past the script end throws (a third draw can never
 * silently read as false), and any non-chance draw (range/int/pick) funnels
 * through next(), where the observer seam (src/sim/rng.ts setObserver) throws
 * before the call could fall through to the real seeded stream and let the
 * enumeration silently under-derive a page.
 */
class ScriptedRng extends Rng {
  private readonly script: readonly boolean[];
  private cursor = 0;
  constructor(script: readonly boolean[]) {
    super(1);
    this.script = script;
    this.setObserver(() => {
      throw new Error('ScriptedRng: non-chance rng draw (range/int/pick) in a chest function');
    });
  }
  override chance(_p: number): boolean {
    const answer = this.script[this.cursor];
    if (answer === undefined) {
      throw new Error(
        `ScriptedRng: chance() draw ${this.cursor + 1} runs past the ${this.script.length}-draw script`,
      );
    }
    this.cursor += 1;
    return answer;
  }
}

const CHANCE_SCRIPTS: readonly (readonly boolean[])[] = [
  [false, false],
  [false, true],
  [true, false],
  [true, true],
];

// The chest-function contract is TAKEN from the live signature instead of
// hand-rolled, so a parameter change on delveChestItemsForTier reaches the
// enumeration below as a tsc error rather than a silently unexercised arm.
type ChestFn = typeof delveChestItemsForTier;
// The sibling function must keep that same shape (it is enumerated through the
// same seam): a divergent signature reds tsc here, at the contract.
drownedLitanyChestItemsForTier satisfies ChestFn;

// Keys typed against the live union: a new LootTier fails tsc here until the
// enumeration below covers it.
const LOOT_TIERS = Object.keys({
  premium: true,
  medium: true,
  low: true,
} satisfies Record<LootTier, true>) as LootTier[];

/** All item ids a delve chest function can emit, enumerated behaviorally over
 *  every tier, class, bountiful arm, and chance-draw script. */
function reachableChestItemIds(chest: ChestFn): Set<string> {
  const ids = new Set<string>();
  const classes = Object.keys(CLASSES) as PlayerClass[];
  for (const tier of LOOT_TIERS) {
    for (const cls of classes) {
      for (const bountiful of [false, true]) {
        for (const script of CHANCE_SCRIPTS) {
          for (const drop of chest(tier, cls, new ScriptedRng(script), bountiful)) {
            ids.add(drop.itemId);
          }
        }
      }
    }
  }
  return ids;
}

/**
 * Rare+ museum candidates for a delve: chest-reachable ids plus the delve's
 * Marks stock, minus crafted gathering tools (ItemDef.kind 'tool'): tool rows
 * are profession-ladder equipment sold for Marks, not delve spoils.
 */
function delveRarePlusIds(chest: ChestFn, delveId: string): string[] {
  const ids = reachableChestItemIds(chest);
  for (const entry of DELVE_SHOPS[delveId] ?? []) ids.add(entry.itemId);
  return [...ids].filter((id) => isRarePlus(id) && ITEMS[id]?.kind !== 'tool').sort();
}

/**
 * Delve to chest-function pairing plus each delve's snug vacuity floor
 * (literal floors: update when catalog content lands). The delve equality
 * test iterates ALL of Object.keys(DELVES) through this map, so a new delve
 * reds there until it is wired here.
 */
const CHEST_FN_BY_DELVE: Record<string, { chest: ChestFn; floor: number }> = {
  collapsed_reliquary: { chest: delveChestItemsForTier, floor: 2 },
  drowned_litany: { chest: drownedLitanyChestItemsForTier, floor: 8 },
};

describe('Reliquary Conqueror catalog structure', () => {
  it('ships Conquerors + Professions + Horizons (full three-shelf product)', () => {
    // 27 + the four Crucible raid pages (per-boss N+H, the obligations
    // closeout of docs/prd/ignivar-raid-loot.md) + the Roots' Bramblehide
    // set page (the eighth epic armor family).
    // +1: conquerors_vanguard_gallery (Warfare Season 2).
    // +1: the Buried Hoards page.
    // +1: conquerors_balgath (the Mirefen world boss).
    expect(CONQUEROR_PAGES.length).toBe(35);
    expect(PROFESSION_PAGES.length).toBe(5);
    expect(HORIZON_PAGES.length).toBe(5);
    // Literal: update when product adds a page (45 with the Mirefen world boss page).
    expect(RELIQUARY_PAGES.length).toBe(45);
    expect(
      RELIQUARY_PAGES.every(
        (p) => p.shelf === 'conquerors' || p.shelf === 'professions' || p.shelf === 'horizons',
      ),
    ).toBe(true);
    expect(HORIZON_PAGES.map((p) => p.id)).toEqual([
      'horizons_mounts',
      'horizons_weapon_skins',
      'horizons_titles',
      'horizons_vault_of_ages',
      'horizons_riftbound',
    ]);
  });

  it('pins the catalog totals through the production completion math', () => {
    // Full-ownership fixture through the real completion functions. Scope:
    // this pin covers catalog CONTENT drift (the de-duped relic totals) and
    // the total math, including the character-side skin subtraction. It does
    // NOT see per-surface wiring: one shared allOwned lookup answers all five
    // surfaces, so a crossed surface lookup would count identically here. The
    // per-surface arms are pinned in tests/reliquary_state.test.ts
    // ('pageCompletion owns mounts / skins / titles from live seams only' and
    // 'catalogRelicCompletion counts Horizons fills for Overview totals').
    const allOwned = { has: () => true };
    const full = catalogRelicCompletion({
      itemsDiscovered: allOwned,
      marks: allOwned,
      ownedMounts: allOwned,
      weaponSkins: allOwned,
      deedsEarned: allOwned,
    });
    // Literal: update when catalog content lands. Phase 21 adds the 16 scoring
    // Rift chase items (conquerors_the_rift), then the 19 rare-slain marks and
    // the 29 NEW Spoils uniques (31 slots minus the 2 set members already
    // catalogued; a relic on two pages is one relic), then the 47 Warfare
    // honor pieces and the 3 fishing additions (the koi and both rods):
    // 223 + 16 + 19 + 29 + 47 + 3 = 337, plus the three daggers the v0.36.0 release
    // merge added to live content (rimefang on the Rift page, duskwhisper on
    // Wildheart Basin, boneglass_shiv on Spoils): 340, plus the jewelcrafting
    // masterwork mark the trainer ladder made earnable: 341, plus the
    // Grandmaster Jewelcrafting title-shelf slot the phase 05 QA ruling
    // authored: 342, plus the Masterwrought phase 06 inscription pair (the
    // masterwork:inscription mark and the Grandmaster Inscription title-shelf
    // slot): 344, plus the absorbed farming packet's Harvestmaster title-shelf
    // slot: 345, plus the Masterwrought phase 11i apex fishing rod, the third
    // rung of the crafted rod ladder the specimen page already catalogues: 346.
    // Catalog growth reverts
    // page completion for finished players, per docs/design/reliquary.md.
    // The three excludeFromCompletion pages add
    // slots and 0 to BOTH pairs: the Vault of Ages contributes four retired
    // slots and horizons_riftbound the three class-personal Riftbound bands,
    // plus the personal Forgebreaker quest craft. The flag keeps each page out of owned AND total (the dedicated
    // vault and riftbound pins in this file and tests/reliquary_state.test.ts
    // hold both sides), so none of these pages moves these two literals.
    // The bank-storage merge (release/v0.41.0, 2026-08-29) pages the release's
    // two live bag drops (wayfarers_backpack on Spoils,
    // necromancers_reagent_satchel on Gravewyrm Sanctum), the
    // derivation-equality pins' own demand: 348 on the merged tree
    // (346 + 2; the release's own chain read 342 = 340 + 2). The four
    // Crucible raid pages (the 2026-08-30 sync merge) add the release's 43
    // distinct new item ids (its own chain read 385 = 342 + 43): 391. The
    // masterwrought Phase 18 golden-harvest field note is the 392nd, retiring
    // the farming phase's ledgered cell deferral. The release/v0.42.0 merge
    // adds one relic more, the Bonebound Rickshaw's horizons_mounts slot (the
    // release's own chain read 386 = 340 + 1 + 45): 393, MEASURED on the
    // merged tree. Lanternback Troll and Chimeglass Tortoise add the final two
    // mount relics: 395. The Cluckwork Mech Bird store mount adds the 396th.
    // Moving Emberward from Varkhul's normal page to its
    // heroic page in the same release re-slots a relic already catalogued, so
    // it moves neither this pair nor the character pair below.
    // Eleven Crucible collections add 33 distinct crafted item relics: 429.
    // Roots Bramblehide adds its seven FERAL-locked raid pieces (each on the
    // Nythraxis page and its own set page, one relic apiece) and the seven
    // Nythraxis gap-fill drops one relic apiece: 443. The OSSBrain candidate
    // side of THIS merge independently adds two more SOURCE_PENDING_RULING
    // horizons_mounts rows (goblin_rocket_sled, rallycart_rxt): 445, MEASURED
    // on the merged tree. UNION MERGE: base plus both deltas, the professions
    // and release branches content is disjoint.
    // The world-quest branch's Arcane Calligraphy gold title joins the titles
    // page at the release/v0.43.0 merge: 441. The three faction standing
    // Champion titles (Riftwarden, Dawnkeeper, Forgemaster) join it: 444. The
    // Clue Scroll Treasure Hunter title joins it: 445.
    // the Viridian Valestrider's reins (PR 4175, release/v0.44.0 base merge) takes a horizons_mounts slot: 446.
    // the trinket slot's 18 trinkets (PR 4173): twelve item relics plus the five Crucible raid trinkets: 463.
    // The seven Mirefen world boss relics (conquerors_balgath) plus his Craterglass
    // Stave and five trinkets on the same page: 495 + 13 = 508.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 558.
    // Two referral reward mounts and nightwing_chimera join Horizons. Wobbles the
    // Slime (a developer mount, pending its route) takes one more slot: 567.
    // The Smith's Heart's reserved Quarryheart Charger takes one more Horizons mount slot: 582.
    expect(full).toEqual({ owned: 582, total: 582 });
    // The Warfare Season 2 Vanguard Gallery (135 set pieces and four weapons)
    // is class-personal and sits outside completion, so it moves neither pair.
    const character = catalogCharacterCompletion({
      itemsDiscovered: allOwned,
      marks: allOwned,
      ownedMounts: allOwned,
      deedsEarned: allOwned,
    });
    // Literal: update when catalog content lands (same deltas as the overview
    // pair above, including the three release-merged daggers, both craft
    // masterwork marks, the two Grandmaster title-shelf slots, the two
    // bank-storage bag drops, and the 43 Crucible raid relics; marks are
    // character-scoped, so this trails the overview by the 29 account-scoped
    // weapon skins). The phase 11i apex rod is an ITEM, so it moves this pair
    // by the same one as the overview: 319 on the merged tree before the raid
    // pages (317 + 2), 362 with them, and 363 with the Phase 18
    // golden-harvest MARK, which is character-scoped like every other mark.
    // 364 with the release/v0.42.0 Bonebound Rickshaw: a MOUNT is
    // character-scoped too, so it moves this pair by the same one as the
    // overview (only the weapon skins are account-scoped). Lanternback Troll
    // and Chimeglass Tortoise add two more character-scoped slots: 366. The
    // Cluckwork Mech Bird is another character-scoped mount slot: 367. Eleven
    // Crucible collections (character-scoped items) add 33: 400. Roots
    // Bramblehide seven pieces plus the seven Nythraxis gap-fill drops (all
    // character-scoped items) add 14: 414. The OSSBrain candidate side of
    // THIS merge independently adds its own two character-scoped mount slots
    // (goblin_rocket_sled, rallycart_rxt), the same +2 as the overview pair
    // above: 416, MEASURED on the merged tree. UNION MERGE: base plus both
    // deltas, see the overview pair's note above.
    // 412 at the release/v0.43.0 merge: the Arcane Calligraphy gold title slot.
    // 415 with the three faction standing Champion title slots. 416 with the
    // Clue Scroll Treasure Hunter title slot. 417 with the Viridian Valestrider's reins (PR 4175, release/v0.44.0 base merge). 434 with the trinket slot's 18 trinkets (PR 4173).
    // 466 + 13 with the Mirefen world boss page's relics, staff and trinkets: 479.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 529;
    // 532 with the two referral reward mounts and nightwing_chimera; 537 with
    // Wobbles the Slime's character-scoped mount slot. 552 with the Smith's Heart's reserved
    // Quarryheart Charger.
    expect(character).toEqual({ owned: 552, total: 552 });
    // The Warfare Season 2 page is class-personal, outside completion.
  });

  it('pins the final measured catalog shape: total slots and distinct marks', () => {
    // Literal: MEASURED through the live page table, update when catalog
    // content lands. 249 slots shipped before Phase 21 (measured at the
    // phase base; the phase plan's 245 baseline undercounted the live
    // catalog by 4, and the measured value wins), and the seven Phase 21
    // pages add 123 slots (16 Rift + 19 slain marks + 31 Spoils + 47
    // Warfare + 3 fishing + 4 retired vault + 3 Riftbound bands): 372, plus the
    // three daggers the v0.36.0 release merge added to live content (375), the
    // jewelcrafting masterwork slot the trainer ladder earned (376), the
    // Grandmaster Jewelcrafting title slot the phase 05 QA ruling authored
    // (377), the two Masterwrought phase 06 inscription slots (the
    // masterwork:inscription mark slot and the Grandmaster Inscription title
    // slot): 379, and the absorbed farming packet's Harvestmaster title slot
    // on horizons_titles: 380, and the Masterwrought phase 11i apex fishing rod
    // slot on professions_specimens: 381, and the two bank-storage bag drops
    // the release/v0.41.0 merge paged (wayfarers_backpack on Spoils,
    // necromancers_reagent_satchel on Gravewyrm Sanctum): 383, and the
    // Bonebound Rickshaw slot the release/v0.42.0 merge added to
    // horizons_mounts: 384 total. Lanternback Troll and Chimeglass Tortoise
    // add the next two mount slots: 386 before later catalog growth.
    // Slots, not unique relics: the eight excludeFromCompletion slots (four
    // vault, three bands, one Forgebreaker) count here while adding zero to every completion
    // pair, and every duplicate ITEM slot counts again here where the overview
    // counts the relic once (28 such slots, the two Spoils set repeats among
    // them; most predate Phase 21), which is why this number exceeds the
    // overview total above by 36.
    const slots = RELIQUARY_PAGES.reduce((n, page) => n + page.relics.length, 0);
    // Diagnostic names the per-page breakdown, so a red here says WHICH page
    // moved instead of only that the sum did. The four Crucible raid pages
    // add 41 slots (16 + 4 + 14 + 7 since the 2026-09-07 Heroic
    // redistribution moved three relics between pages) on top of the 375
    // measured before them,
    // and the raid's flawless title joins the titles page, plus the two
    // Varkhul legendaries at the launch wiring: 419; then 418 when the
    // maintainer pulled Forgebreaker to route it through crafting. The
    // masterwrought Phase 18 golden-harvest field note is the one slot after
    // that: 427, and the release/v0.42.0 Bonebound Rickshaw mount slot the
    // next: 428. Lanternback Troll and Chimeglass Tortoise bring the merged
    // total to 430. The Cluckwork Mech Bird adds one more mount slot: 431.
    // Moving Emberward from Varkhul's normal page to its heroic page in the
    // same release re-slots it and keeps this total fixed. The one-time
    // Forgebreaker quest adds one personal slot beside 33 Crucible crafts,
    // taking the total to 465. Roots Bramblehide adds 14 slots (seven on the
    // Nythraxis page, seven on its own set page) and the seven Nythraxis
    // gap-fill drops add seven more slots on the Nythraxis page: 486. The
    // OSSBrain candidate side of THIS merge independently adds its own two
    // horizons_mounts slots (goblin_rocket_sled, rallycart_rxt): 488,
    // MEASURED on the merged tree. UNION MERGE: base plus both deltas, see
    // the completion pair note above. The Arcane Calligraphy gold title adds
    // one titles-page slot at the release/v0.43.0 merge into feature/world-quests:
    // 484. The three faction standing Champion titles add three more: 487.
    // The Clue Scroll Treasure Hunter title adds one more: 488. The Buried
    // Hoards page adds 32: 520. The release's Viridian Valestrider
    // horizons_mounts slot joins at the release/v0.44.0 merge: 521.
    expect(
      slots,
      `slot total moved; per page: ${RELIQUARY_PAGES.map((p) => `${p.id}=${p.relics.length}`).join(', ')}`,
      // the trinket slot's 18 trinkets (PR 4173): twelve slots plus two per Crucible raid trinket: 511.
      // +139 at the second release/v0.44.0 base merge: the Warfare Season 2 page: 650.
      // +32 at the 2026-09-28 merge into feature/buried-hoards: the Buried Hoards page: 682.
      // +13 the Mirefen world boss page (seven relics, his staff and five trinkets): 695.
      // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 745.
    ).toBe(778); // plus two referral reward mounts, nightwing_chimera, wobbles_slime and the
    // Smith's Heart's reserved Quarryheart Charger
    // Distinct mark ids: the 10 shipped before Phase 21, the 19 rare-slain
    // proofs of conquerors_rares_of_the_realm, the two craft masterwork
    // marks (masterwork:jewelcrafting, masterwork:inscription), and the
    // masterwrought Phase 18 gather_event:golden_harvest field note. Neither
    // branch's new content (Crucible/Forgebreaker items, Roots' Bramblehide
    // set, the Nythraxis gap-fill drops, the two new pending mounts, the
    // seven Mirefen world boss items) is a mark, so this total is unchanged
    // by the merge.
    expect(
      RELIQUARY_MARK_IDS.size,
      `mark total moved; by namespace: ${[
        ...[...RELIQUARY_MARK_IDS]
          .reduce((acc, id) => {
            const ns = id.includes(':') ? `${id.slice(0, id.indexOf(':'))}:*` : id;
            return acc.set(ns, (acc.get(ns) ?? 0) + 1);
          }, new Map<string, number>())
          .entries(),
      ]
        .map(([ns, n]) => `${ns}=${n}`)
        .join(', ')}`,
    ).toBe(32);
  });

  it('keeps every page single-kind (the emit path depends on it)', () => {
    // Structural, not cosmetic. emitReliquaryUnlock (src/sim/reliquary.ts)
    // decides Illumination from accountReliquaryOwnership, which deliberately
    // omits account weapon skins: the server cannot answer account cosmetics
    // from inside the sim. That is only safe while a page holds ONE relic kind,
    // because an item or mark fill can then only ever reach item or mark pages,
    // never a skin page whose ownership the emit path cannot see. A mixed page
    // would illuminate inconsistently online (window says complete, emit does
    // not, or the reverse), so it must not ship silently: land the account
    // cosmetic surface on the emit path first, then relax this.
    for (const page of RELIQUARY_PAGES) {
      const kinds = new Set(page.relics.map((r) => r.kind));
      expect(kinds.size, `${page.id} mixes relic kinds: ${[...kinds].sort().join(', ')}`).toBe(1);
    }
  });

  it('the Conquerors shelf shape the capstone gate depends on: non-empty item pages only', () => {
    // syncReliquaryCompletionDeeds gates the whole-catalog walk behind the
    // shelf deed on a necessity argument: owned === total implies the shelf
    // is complete. That implication holds only while every conquerors page
    // is non-empty and carries NO weapon_skin relic (skin ownership is
    // account-scoped, invisible to accountReliquaryOwnership, and
    // subtracted from the character total, so a conquerors skin page would
    // keep the shelf deed permanently ungrantable while owned === total
    // stays reachable: the capstone would dead-end silently). An empty page
    // can never read complete at all (total > 0 is part of complete). This
    // arm reds the catalog edit before the gate can strand anyone; a
    // conquerors-shelf pending slot would be the same hazard one step
    // removed, so the pending table must never name a conquerors page.
    // Since Phase 18 the stake is doubled: the shelf deed and the three
    // flagship Illumination deeds are non-feat BOOK_COMPLETE_REQUIREMENTS
    // members, so a pended conquerors slot would also dead-end
    // feat_book_complete for every player, the exact failure the capstone's
    // feat flag exists to avoid.
    expect(CONQUEROR_PAGES.length).toBeGreaterThan(0);
    for (const page of CONQUEROR_PAGES) {
      expect(page.relics.length, `${page.id} is empty`).toBeGreaterThan(0);
      for (const relic of page.relics) {
        expect(relic.kind, `${page.id} carries a ${relic.kind} relic`).not.toBe('weapon_skin');
      }
    }
    for (const pageId of Object.keys(SOURCE_PENDING_RULING)) {
      expect(
        RELIQUARY_PAGES_BY_ID[pageId]?.shelf,
        `${pageId} is a conquerors page with a pending (unearnable) slot`,
      ).not.toBe('conquerors');
    }
  });

  it('keeps page ids unique and PAGE_ORDER identical to table order', () => {
    const ids = RELIQUARY_PAGES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(RELIQUARY_PAGE_ORDER).toEqual(ids);
    for (const id of ids) {
      expect(RELIQUARY_PAGES_BY_ID[id]?.id).toBe(id);
    }
  });

  it('absorbs the Phase 1 stub page id with real Hollow Crypt uniques', () => {
    const page = RELIQUARY_PAGES_BY_ID.conquerors_hollow_crypt;
    expect(page).toBeDefined();
    expect(page.shelf).toBe('conquerors');
    expect(page.clearSource).toEqual({
      kind: 'dungeon',
      dungeonId: 'hollow_crypt',
      difficulty: 'normal',
    });
    const relics = itemRelicIds(page);
    expect(relics).toContain('cryptbone_helm');
    expect(relics).toContain('gravewoven_bag');
    // boundstone_helm is Sanctum loot; Phase 1 stub placed it on Hollow Crypt.
    expect(relics).not.toContain('boundstone_helm');
    expect(itemRelicIds(RELIQUARY_PAGES_BY_ID.conquerors_gravewyrm_sanctum)).toContain(
      'boundstone_helm',
    );
  });

  it('every page has a non-empty name and at least one relic', () => {
    for (const page of RELIQUARY_PAGES) {
      expect(page.name.length).toBeGreaterThan(0);
      expect(page.relics.length).toBeGreaterThan(0);
    }
  });
});

describe('Reliquary relic item ids resolve in ITEMS', () => {
  it('every item relic id exists in ITEMS', () => {
    const missing: string[] = [];
    for (const page of RELIQUARY_PAGES) {
      for (const relic of page.relics) {
        if (relic.kind !== 'item') continue;
        if (!ITEMS[relic.itemId]) missing.push(`${page.id}:${relic.itemId}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('no copper vendor and no disenchant yield stocks a catalogued relic', () => {
    // Two unflagged world-source grant paths whose SAFETY is a content fact,
    // not a code property. buyItem (src/sim/items.ts) counts every purchase,
    // sanctioned for CURRENCY vendors (delve Marks, heroic marks, WARFARE
    // honor) where the coin is earned in the world; a catalogued relic on a
    // plain copper vendorItems list would open a gold-repeatable tally climb.
    // Honor-ONLY rows (priceHonor with no copper buyValue, buyItem's own
    // price classification) are therefore exempt: the Warfare pages catalog
    // the two honor quartermasters' whole stock, and honor is never
    // gold-buyable. Disenchant yields (materials plus typed secondaries) also
    // count, a self-loop only if a yield id were ever catalogued. Both swept
    // sets are empty of relics today; this reds the day a content edit
    // changes either, forcing the classification decision instead of silently
    // inheriting "counts".
    // Takes the PRICE PAIR rather than an id, so the classifier can be driven
    // with a synthetic row no live item has to exhibit.
    const honorOnly = (price: { buyValue?: number; priceHonor?: number }): boolean => {
      const copper = price.buyValue !== undefined && price.buyValue > 0;
      const honor = price.priceHonor !== undefined && price.priceHonor > 0;
      return honor && !copper;
    };
    const priceOf = (itemId: string): { buyValue?: number; priceHonor?: number } => ({
      buyValue: ITEMS[itemId]?.buyValue,
      priceHonor: ITEMS[itemId]?.priceHonor,
    });
    // The ONE copper exemption, decided rather than inherited: Warfare Season 1
    // (FURY_STOCK) sells for gold since the owner rule of 2026-10-02 ("make the
    // last season of PvP sets just worth gold"). A repeat gold purchase climbs
    // only the relic's obtain COUNT, which is information and never a score (no
    // completion read or deed reads it, see syncReliquaryCompletionDeeds), so
    // the climb is cosmetic. Named by id so any other copper-priced relic still
    // reds here.
    const season1Gold = new Set(FURY_STOCK);
    const vendorOffenders: string[] = [];
    let honorExempt = 0;
    let season1Exempt = 0;
    for (const [npcId, npc] of Object.entries(NPCS)) {
      for (const itemId of npc.vendorItems ?? []) {
        if (!isCataloguedRelicItem(itemId)) continue;
        if (honorOnly(priceOf(itemId))) {
          honorExempt += 1;
          continue;
        }
        if (season1Gold.has(itemId)) {
          season1Exempt += 1;
          continue;
        }
        vendorOffenders.push(`${npcId}:${itemId}`);
      }
    }
    expect(vendorOffenders).toEqual([]);
    expect(season1Exempt).toBe(FURY_STOCK.length * 2);
    // The exemption's own premises: it really covers the two Warfare counters
    // (the entry stock plus Warfare Season 2 on both NPCS rows) and nothing rides it that could also
    // be bought for copper (a dual-priced row would fall back into the sweep
    // above by construction; this pins the classifier's copper half live).
    // The Warfare Season 2 stock and the two honor trinkets ride the same
    // exemption on both counters.
    expect(honorExempt).toBe((HONOR_QUARTERMASTER_STOCK.length - FURY_STOCK.length) * 2);
    expect(
      HONOR_QUARTERMASTER_STOCK.filter((id) => !season1Gold.has(id)).every((id) =>
        honorOnly(priceOf(id)),
      ),
    ).toBe(true);
    expect(honorOnly(priceOf('deacon_reliquary_helm'))).toBe(false);
    // The DUAL-PRICED arm, which the live catalog exhibits nowhere today: an
    // item purchasable with BOTH honor and copper is not exempt, because the
    // copper half is exactly the gold-repeatable tally climb this sweep exists
    // to catch. Synthetic on purpose; a live-only assertion here would be
    // vacuous until someone authored the very row that must not slip through.
    expect(honorOnly({ buyValue: 100, priceHonor: 50 })).toBe(false);
    // The two neighbouring arms, so the negative above is not the only shape
    // the classifier is driven with.
    expect(honorOnly({ priceHonor: 50 })).toBe(true);
    expect(honorOnly({ buyValue: 100 })).toBe(false);
    expect(honorOnly({})).toBe(false);
    const yieldOffenders = [
      ...Object.values(DISENCHANT_MATERIAL_BY_QUALITY),
      ...Object.values(ARMOR_SECONDARY_BY_TYPE),
      // typedSecondaryFor's two weapon fallbacks, the only yields not in a table.
      'resonant_timber',
      'resonant_steel',
    ].filter((id) => isCataloguedRelicItem(id));
    expect(yieldOffenders).toEqual([]);
    // Vacuity floors: both swept sets are populated, and every swept yield
    // value is a REAL item id (a table reshape to objects would otherwise
    // make isCataloguedRelicItem silently false for every entry).
    expect(Object.values(NPCS).some((n) => (n.vendorItems?.length ?? 0) > 0)).toBe(true);
    const sweptYields = [
      ...Object.values(DISENCHANT_MATERIAL_BY_QUALITY),
      ...Object.values(ARMOR_SECONDARY_BY_TYPE),
      'resonant_timber',
      'resonant_steel',
    ];
    expect(sweptYields.length).toBeGreaterThan(2);
    expect(sweptYields.every((v) => typeof v === 'string' && ITEMS[v] !== undefined)).toBe(true);
  });

  it('does not catalog heroic_ variants (base ids already fill via discovery)', () => {
    for (const page of RELIQUARY_PAGES) {
      for (const id of itemRelicIds(page)) {
        expect(id.startsWith('heroic_')).toBe(false);
      }
    }
  });

  it('maps every catalogued item id to a NON-EMPTY page list', () => {
    // The premise behind Phase 17's predicate unification: noteRelicItemFind
    // swapped its "pages array non-empty" gate for isCataloguedRelicItem
    // (which is membership in this index), a behavior-preserving swap ONLY
    // while no key maps to an empty list. The index builder creates a key
    // together with its first page, so this can red only if the builder is
    // rewritten; if it ever does, a catalogued relic on no page would mint a
    // first find whose chat line renders inert. (A direct
    // isCataloguedRelicItem-vs-index agreement pin would be vacuous: the
    // predicate IS the index membership test.)
    // The Phase 21 measured final, hand-carried: 237 unique catalogued item
    // ids, plus the three daggers the v0.36.0 release merge added (240), plus
    // the Masterwrought phase 11i apex fishing rod (241), plus the two
    // bank-storage bag drops the release/v0.41.0 merge paged (243), plus the
    // Crucible raid relics incl. the Varkhul shield the 2026-08-30 sync merge
    // paged (Forgebreaker left the pages with its loot row, pending its
    // crafting chain; the release's own chain read 284 = 242 + 42): 285, the
    // sixth figure of the ledger row's "all pinned" claim; the other five are
    // the page/overview/character/slot/mark literals nearby.
    // 33 Crucible collection items plus the personal Forgebreaker shaping: 319.
    // Plus the seven Roots Bramblehide pieces and the seven Nythraxis
    // gap-fill drops: 333. UNION MERGE: base plus both deltas, see the
    // completion pair note above.
    // Plus the twelve trinkets (content/trinkets.ts), one page each: 345.
    // Plus the five Crucible raid trinkets (each on its boss's Normal and
    // Heroic page, one id each): 350.
    // +139: the Warfare Season 2 page (second release/v0.44.0 base merge): 489.
    // Plus the Mirefen world boss page's 13 items (seven relics, staff, five trinkets): 534.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 583.
    expect(RELIQUARY_ITEM_TO_PAGES.size).toBe(594);
    for (const [id, pages] of RELIQUARY_ITEM_TO_PAGES) {
      expect(pages.length, `catalogued id ${id} maps to an empty page list`).toBeGreaterThan(0);
    }
  });

  it('does not catalog mount reins on Conqueror pages (Horizons owns mounts)', () => {
    for (const page of CONQUEROR_PAGES) {
      for (const id of itemRelicIds(page)) {
        expect(isMountReinsId(id)).toBe(false);
      }
    }
  });

  it('splits into non-stackable gear plus exactly the stackable specimen relics', () => {
    // The obtain tally (Phase 17) increments per COPY, so which relics can
    // arrive as a stack of more than one is load-bearing rather than trivia:
    // for everything in the gear bucket a grant is always one copy and the
    // per-copy and per-call readings coincide, while the specimen bucket is
    // the reason src/sim/sim.ts addItem passes its `count` through instead of
    // a literal 1. stackSizeOf is the one authority both sides read.
    const stackable: string[] = [];
    const gear: string[] = [];
    for (const page of RELIQUARY_PAGES) {
      for (const id of itemRelicIds(page)) {
        (stackSizeOf(ITEMS[id]) > 1 ? stackable : gear).push(id);
      }
    }
    // Exact list, not a count: a new stackable relic has to be looked at
    // (per-copy counting is right for it, but so is the window's phrasing).
    // gleamstag_charm joined with the Spoils page (Phase 21): a stackable rare
    // junk trophy off The Gleamstag, obtained and counted per copy like the
    // specimens. glimmerfin_koi joined the specimen page in the same phase
    // (the fishing jackpot, stackable junk like the raw catches around it).
    expect([...new Set(stackable)].sort()).toEqual([
      'fine_elderwood_log',
      'fine_sunpetal_herb',
      'fine_thorium_ore',
      'gleamstag_charm',
      'glimmerfin_koi',
      'prime_cut',
      'pristine_claw',
      'pristine_hide',
      'pristine_silk',
      'pristine_venom_gland',
    ]);
    // Every stackable one is a Professions-shelf specimen or the one Spoils
    // trophy above, never instance gear: that is what makes the bucket a
    // knowable list rather than a drift.
    for (const id of stackable) {
      if (id === 'gleamstag_charm') continue;
      expect(
        (RELIQUARY_PROFESSION_SPECIMEN_ITEMS as readonly string[]).includes(id),
        `${id} is not a specimen`,
      ).toBe(true);
    }
    // Vacuity floor: the gear bucket is the overwhelming majority.
    expect(gear.length).toBeGreaterThan(100);
  });

  it('isCataloguedRelicItem matches the item index and rejects junk', () => {
    expect(isCataloguedRelicItem('cryptbone_helm')).toBe(true);
    expect(isCataloguedRelicItem('boundstone_helm')).toBe(true);
    expect(isCataloguedRelicItem('bone_fragments')).toBe(false);
    expect(isCataloguedRelicItem('inert_storm_shard')).toBe(false);
    expect(isCataloguedRelicItem('not_an_item')).toBe(false);
  });
});

describe('Reliquary dungeon clear meters count every difficulty that pays the page', () => {
  // A page's clear meter is a count of runs at the page's spoils. A Normal-only
  // filter is honest only where Heroic cannot pay the whole page (a normalOnly
  // row with no heroic counterpart); everywhere Heroic drops every relic, a
  // Heroic run IS a run at the page and the meter counts both difficulties.
  // Player report: Heroic Hollow Crypt runs left "N clears" unmoved while
  // filling the five relics. Derived from the live tables, so a new page or a
  // new normalOnly row re-decides its own filter here.
  // Scoped to the PAGE'S OWN dungeon: a Heroic claim in this dungeon pays a
  // relic when one of its mobs carries a non-normalOnly base row, or its
  // HEROIC_BOSS_LOOT append carries the id (or a heroic_<base> variant that
  // folds back to it), or a ground object of the dungeon yields it. An
  // unrelated outdoor mob or another boss's heroic table says nothing here.
  function heroicPays(dungeonId: string, itemId: string): boolean {
    if (dungeonObjectItemIds(dungeonId).includes(itemId)) return true;
    for (const mobId of dungeonMobIds(dungeonId)) {
      for (const row of MOBS[mobId]?.loot ?? []) {
        if (row.itemId === itemId && row.normalOnly !== true) return true;
      }
      for (const row of HEROIC_BOSS_LOOT[mobId] ?? []) {
        if (!row.itemId) continue;
        if (row.itemId === itemId || ITEMS[row.itemId]?.heroicOf === itemId) return true;
      }
    }
    return false;
  }
  function normalPays(dungeonId: string, itemId: string): boolean {
    if (dungeonObjectItemIds(dungeonId).includes(itemId)) return true;
    for (const mobId of dungeonMobIds(dungeonId)) {
      for (const row of MOBS[mobId]?.loot ?? []) if (row.itemId === itemId) return true;
    }
    return false;
  }
  // An omitted difficulty reads as 'any' at runtime (dungeonClearCount sums
  // both keys), so the arms normalize it rather than skipping the page.
  const dungeonPages = RELIQUARY_PAGES.flatMap((p) =>
    p.clearSource?.kind === 'dungeon' && p.clearSource.difficulty !== 'heroic'
      ? [
          {
            page: p,
            dungeonId: p.clearSource.dungeonId,
            difficulty: p.clearSource.difficulty ?? ('any' as const),
          },
        ]
      : [],
  );

  it('sweeps at least the five five-man pages and the three raid pages', () => {
    expect(dungeonPages.length).toBeGreaterThanOrEqual(8);
  });

  it("an 'any' meter is only authored where Heroic and Normal both pay every relic", () => {
    for (const { page, dungeonId, difficulty } of dungeonPages) {
      if (difficulty !== 'any') continue;
      for (const id of itemRelicIds(page)) {
        expect(heroicPays(dungeonId, id), `${page.id}: Heroic never pays ${id}`).toBe(true);
        expect(normalPays(dungeonId, id), `${page.id}: Normal never pays ${id}`).toBe(true);
      }
    }
  });

  it("a 'normal' meter is only authored where Heroic cannot pay the whole page", () => {
    for (const { page, dungeonId, difficulty } of dungeonPages) {
      if (difficulty !== 'normal') continue;
      const unpaid = itemRelicIds(page).filter((id) => !heroicPays(dungeonId, id));
      expect(
        unpaid.length,
        `${page.id}: Heroic pays every relic, so its Heroic runs must count on the meter (difficulty 'any')`,
      ).toBeGreaterThan(0);
    }
  });

  it('the five-man and Nythraxis pages count both difficulties; the Crucible raid pages and the Hollow Crypt keep the Normal filter', () => {
    const byId = Object.fromEntries(dungeonPages.map((d) => [d.page.id, d.difficulty]));
    // Morthen's four uncommon brand pieces drop on Normal alone since Heroic
    // stopped paying uncommon gear (2026-10-09); Heroic runs count on the
    // Heroic Hollow Crypt page instead.
    expect(byId.conquerors_hollow_crypt).toBe('normal');
    expect(byId.conquerors_sunken_bastion).toBe('any');
    expect(byId.conquerors_drowned_temple).toBe('any');
    expect(byId.conquerors_gravewyrm_sanctum).toBe('any');
    expect(byId.conquerors_wildheart_basin).toBe('any');
    // The raid shares its first pool across both difficulties, so it counts both.
    expect(byId.conquerors_nythraxis).toBe('any');
    expect(byId.conquerors_ignivar).toBe('normal');
    expect(byId.conquerors_varkhul).toBe('normal');
  });
});

describe('Reliquary clear sources map to live content', () => {
  it('dungeon clear sources reference real DUNGEONS ids', () => {
    for (const page of RELIQUARY_PAGES) {
      const src = page.clearSource;
      if (!src || src.kind !== 'dungeon') continue;
      expect(DUNGEONS[src.dungeonId], `${page.id} dungeon ${src.dungeonId}`).toBeDefined();
    }
  });

  it('delve clear sources reference real DELVES ids', () => {
    for (const page of RELIQUARY_PAGES) {
      const src = page.clearSource;
      if (!src || src.kind !== 'delve') continue;
      expect(DELVES[src.delveId], `${page.id} delve ${src.delveId}`).toBeDefined();
    }
  });

  it('deed_stat clear sources reference real DEED_STAT_KEYS', () => {
    for (const page of RELIQUARY_PAGES) {
      const src = page.clearSource;
      if (!src || src.kind !== 'deed_stat') continue;
      expect(DEED_STAT_KEYS).toContain(src.stat);
    }
  });

  it('secondaryClearSource stats reference real DEED_STAT_KEYS (the display-only second meter)', () => {
    // Mirror of the clearSource pin above for the Phase 21 second meter: the
    // window reads the named counter straight off the deeds facet, so a stat
    // outside DEED_STAT_KEYS would render 0 forever with no failing gate.
    let checked = 0;
    for (const page of RELIQUARY_PAGES) {
      const src = page.secondaryClearSource;
      if (!src) continue;
      checked += 1;
      expect(src.kind, page.id).toBe('deed_stat');
      expect(DEED_STAT_KEYS, page.id).toContain(src.stat);
    }
    // The Rift page carries the one authored secondary meter today; the pin
    // keeps the pairing literal so a swap to another counter is a decision.
    expect(checked).toBeGreaterThanOrEqual(1);
    expect(RELIQUARY_PAGES_BY_ID.conquerors_the_rift.secondaryClearSource).toEqual({
      kind: 'deed_stat',
      stat: 'riftSRankClears',
    });
    expect(RELIQUARY_PAGES_BY_ID.conquerors_the_rift.clearSource).toEqual({
      kind: 'deed_stat',
      stat: 'riftClears',
    });
  });

  it('covers every live five-man / raid final boss dungeon with N+H pages', () => {
    // Hand copy of the module-private FINAL_BOSS_DUNGEONS list in
    // src/sim/deeds.ts (grown deliberately with new content, the wildheart
    // and Crucible raid entries). Not derived: a new rare+ dungeon is caught
    // by the growth sweep below, not by this list.
    const required = [
      'ignivar_raid_arena',
      'ignivar_inner_crucible',
      'hollow_crypt',
      'sunken_bastion',
      'drowned_temple',
      'gravewyrm_sanctum',
      'wildheart_basin',
      'nythraxis_boss_arena',
    ];
    for (const dungeonId of required) {
      // The base-spoils page: 'normal' on the raids, 'any' on the five-mans
      // whose Heroic claim pays the same relics (the clear-meter rule below).
      const normal = RELIQUARY_PAGES.filter(
        (p) =>
          p.clearSource?.kind === 'dungeon' &&
          p.clearSource.dungeonId === dungeonId &&
          p.clearSource.difficulty !== 'heroic',
      );
      const heroic = RELIQUARY_PAGES.filter(
        (p) =>
          p.clearSource?.kind === 'dungeon' &&
          p.clearSource.dungeonId === dungeonId &&
          p.clearSource.difficulty === 'heroic',
      );
      expect(normal.length, `normal page for ${dungeonId}`).toBe(1);
      expect(heroic.length, `heroic page for ${dungeonId}`).toBe(1);
    }
  });

  it('covers both live delves and the Thunzharr world boss', () => {
    expect(RELIQUARY_PAGES_BY_ID.conquerors_collapsed_reliquary.clearSource).toEqual({
      kind: 'delve',
      delveId: 'collapsed_reliquary',
    });
    expect(RELIQUARY_PAGES_BY_ID.conquerors_drowned_litany.clearSource).toEqual({
      kind: 'delve',
      delveId: 'drowned_litany',
    });
    expect(RELIQUARY_PAGES_BY_ID.conquerors_thunzharr.clearSource).toEqual({
      kind: 'deed_stat',
      stat: 'thunzharrKills',
    });
  });
});

describe('Reliquary heroic gear pins against HEROIC_BOSS_LOOT', () => {
  const HEROIC_PAGE_BY_BOSS: Record<string, string> = {
    // The Hollow Crypt rework: four bosses, one shared heroic page.
    sexton_marrow: 'conquerors_hollow_crypt_heroic',
    rimeweb: 'conquerors_hollow_crypt_heroic',
    cantor_ilvane: 'conquerors_hollow_crypt_heroic',
    morthen: 'conquerors_hollow_crypt_heroic',
    // The Sunken Bastion rework: four bosses, one shared heroic page (the Gaol
    // Turnkey took two of Vael's heroic epics on 2026-10-08).
    knight_commander_olen: 'conquerors_sunken_bastion_heroic',
    gaoler_ossick: 'conquerors_sunken_bastion_heroic',
    gaol_turnkey: 'conquerors_sunken_bastion_heroic',
    vael_the_mistcaller: 'conquerors_sunken_bastion_heroic',
    // The Drowned Temple rework: four bosses, one shared heroic page (the Mere
    // Hydra's center head took two of Ysolei's heroic epics on 2026-10-08).
    choirmother_selthe: 'conquerors_drowned_temple_heroic',
    tideglass_colossus: 'conquerors_drowned_temple_heroic',
    mere_hydra_head_center: 'conquerors_drowned_temple_heroic',
    ysolei: 'conquerors_drowned_temple_heroic',
    korzul_the_gravewyrm: 'conquerors_gravewyrm_sanctum_heroic',
    // The Wildheart Basin rework: three bosses, one shared heroic page.
    wildheart_beastmaster: 'conquerors_wildheart_basin_heroic',
    the_gorgebloom: 'conquerors_wildheart_basin_heroic',
    wildheart_high_priest: 'conquerors_wildheart_basin_heroic',
    // The Gravewyrm Sanctum rework: three bosses, one shared heroic page.
    korgath_the_bound: 'conquerors_gravewyrm_sanctum_heroic',
    grand_necromancer_velkhar: 'conquerors_gravewyrm_sanctum_heroic',
    [NYTHRAXIS_RAID_BOSS_ID]: 'conquerors_nythraxis_heroic',
    ignivar_herald_of_the_last_flame: 'conquerors_ignivar_heroic',
    varkhul_forgefather_of_the_last_flame: 'conquerors_varkhul_heroic',
  };

  /** The live ids a heroic page is expected to catalog, all carve-outs applied
   *  (mount reins, auto-generated heroic variants, redemption tokens, and the
   *  kind 'recipe' patterns).
   *
   *  THE CONDITION THIS JSDOC USED TO DEFER ON HAS ARRIVED. It said the raid
   *  carve-out was "deliberately NOT threaded here" because patterns rode the
   *  BASE Nythraxis table only, and that if a kind 'recipe' pattern ever
   *  entered a HEROIC_BOSS_LOOT table, isReliquaryCarvedOut should be threaded
   *  into this filter and the vacuity diff extended to the heroic walk.
   *  masterwrought Phase 11f put two on every heroic five-man table, so both
   *  are done here rather than left as an inline `kind === 'recipe'` twin of a
   *  predicate defined 650 lines above (the second-model-of-a-walk trap: two
   *  models of one rule drift, and the guard below can only pin the one it
   *  calls). The verdict itself is unchanged and is both packets': a pattern
   *  is a teaching item spent to learn, the catalog records what a player
   *  HOLDS, so it takes no page. */
  function catalogueableHeroicIds(
    entries: (typeof HEROIC_BOSS_LOOT)[string],
    opts?: { includeCarvedOut?: boolean },
  ): string[] {
    // The includeCarvedOut arm exists ONLY for the vacuity guard below, and it
    // is a FLAG on this one walk rather than a second walk beside it, exactly
    // as dungeonRarePlusLootIds does it: a future fourth pre-filter added here
    // is then covered by the guard automatically, with no twin to update.
    const include = opts?.includeCarvedOut === true;
    const liveIds: string[] = [];
    for (const e of entries) {
      // Migrated base drops keep their existing normal-page curation.
      if (e.preserveSourceTier) continue;
      if (typeof e.itemId !== 'string') continue;
      if (isMountReinsId(e.itemId) || isHeroicVariantId(e.itemId)) continue;
      if (isRedemptionTokenId(e.itemId)) continue;
      if (!include && isReliquaryCarvedOut(e.itemId)) continue;
      liveIds.push(e.itemId);
    }
    return [...new Set(liveIds)].sort();
  }

  it('the heroic carve-out removes EXACTLY the live heroic patterns, and really fires', () => {
    // The vacuity guard the JSDoc above prescribes, in the same diff-against-
    // itself shape the dungeon walk uses rather than a re-implementation: run
    // the same filter with the carve-out disabled and diff. Without it the
    // threaded call could carve nothing, or everything, and every heroic
    // equality pin would still pass.
    const removed = new Set<string>();
    for (const bossId of Object.keys(HEROIC_PAGE_BY_BOSS)) {
      const entries = HEROIC_BOSS_LOOT[bossId] ?? [];
      const kept = new Set(catalogueableHeroicIds(entries));
      for (const id of catalogueableHeroicIds(entries, { includeCarvedOut: true })) {
        if (!kept.has(id)) removed.add(id);
      }
    }
    // The two rung-75 farming patterns masterwrought Phase 11f appended, and
    // nothing else: over-carving a real relic reds here just as loudly.
    expect([...removed].sort()).toEqual([
      'pattern_highwatch_barley_porridge',
      'pattern_highwatch_gourd_soup',
    ]);
  });

  /** Bosses whose heroic table holds at least one catalogue-able unique. A boss drops out
   *  of this list ONLY when every one of its live ids is a carve-out, which the sweep below
   *  asserts item by item, so a boss can never fall out of the pins by accident. */
  const GEAR_BOSSES = Object.keys(HEROIC_BOSS_LOOT)
    .filter((bossId) => catalogueableHeroicIds(HEROIC_BOSS_LOOT[bossId]).length > 0)
    .sort();

  /** The SOURCE_PENDING_RULING pattern for whole bosses: a visible maintainer
   *  decision that a boss's heroic page is deliberately deferred, never an
   *  accident. Both pins below stay bidirectional: a pended boss must still be
   *  a live GEAR_BOSSES member (the row cannot rot after a retune) and must
   *  have NO page yet (authoring the page forces the row out of this ledger).
   *  Empty since the Crucible raid pages landed (the PRD obligations closeout);
   *  the mechanism stays for the next deferred boss. */
  const HEROIC_PAGE_PENDING: Record<string, string> = {};

  it('carves out variants, reins, and tokens, never a bespoke heroic unique', () => {
    // Positive controls: each carve-out predicate really fires on a live id.
    expect(isHeroicVariantId('heroic_duskwhisper')).toBe(true);
    expect(isRedemptionTokenId('sigil_anvil_chest')).toBe(true);
    // Negative controls: bespoke heroic uniques the catalog DOES list stay
    // catalogue-able under both predicates.
    expect(isHeroicVariantId('morthens_cryptforged_hauberk')).toBe(false);
    expect(isRedemptionTokenId('forgefathers_warhammer')).toBe(false);
    // The token carve-out is live in the heroic derivation: both raid bosses
    // carry sigil tokens their heroic pages must not list.
    expect(
      HEROIC_BOSS_LOOT.ignivar_herald_of_the_last_flame.some(
        (e) => typeof e.itemId === 'string' && isRedemptionTokenId(e.itemId),
      ),
    ).toBe(true);
    // The catalog itself has never listed a variant or token id, on any page.
    for (const page of CONQUEROR_PAGES) {
      for (const id of itemRelicIds(page)) {
        expect(isHeroicVariantId(id), id).toBe(false);
        expect(isRedemptionTokenId(id), id).toBe(false);
      }
    }
    // Anti-vacuity: something is actually excluded, and every id of every excluded boss is
    // a carve-out, so GEAR_BOSSES cannot silently shed a boss that still owes the catalog.
    // Korgath and Velkhar were the last all-carve-out bosses until the
    // Gravewyrm Sanctum rework gave each a new epic and trinket, so no whole
    // boss drops out today; the walk still proves the filter excludes ids.
    const droppedBosses = Object.keys(HEROIC_BOSS_LOOT).filter((b) => !GEAR_BOSSES.includes(b));
    const excludesSomething = Object.values(HEROIC_BOSS_LOOT).some(
      (entries) =>
        catalogueableHeroicIds(entries).length <
        new Set(entries.flatMap((e) => (typeof e.itemId === 'string' ? [e.itemId] : []))).size,
    );
    expect(excludesSomething).toBe(true);
    for (const bossId of droppedBosses) {
      for (const entry of HEROIC_BOSS_LOOT[bossId]) {
        if (entry.preserveSourceTier) continue;
        expect(
          typeof entry.itemId === 'string' &&
            (isMountReinsId(entry.itemId) ||
              isHeroicVariantId(entry.itemId) ||
              isRedemptionTokenId(entry.itemId)),
          `${bossId} drops ${String(entry.itemId)}, which is not a carve-out`,
        ).toBe(true);
      }
    }
  });

  it('RELIQUARY_HEROIC_GEAR lists every catalogue-able HEROIC_BOSS_LOOT id', () => {
    // The pending ledger only defers live gear bosses; a stale row reds here.
    for (const bossId of Object.keys(HEROIC_PAGE_PENDING)) {
      expect(GEAR_BOSSES, `${bossId} pended but not a live gear boss`).toContain(bossId);
    }
    const AUTHORED_BOSSES = GEAR_BOSSES.filter((b) => HEROIC_PAGE_PENDING[b] === undefined);
    // Bidirectional first: the loop below walks live bosses, so a stale
    // RELIQUARY_HEROIC_GEAR key for a removed boss would sit unnoticed as
    // dead data without this pin.
    expect(Object.keys(RELIQUARY_HEROIC_GEAR).sort()).toEqual(AUTHORED_BOSSES);
    for (const bossId of AUTHORED_BOSSES) {
      // New epics waiting for their art are carved out until the art pass.
      const liveGear = catalogueableHeroicIds(HEROIC_BOSS_LOOT[bossId]).filter(
        (id) => !RELIQUARY_ART_PENDING_HEROIC.includes(id),
      );
      const authored = [
        ...(RELIQUARY_HEROIC_GEAR[bossId as keyof typeof RELIQUARY_HEROIC_GEAR] ?? []),
      ]
        .slice()
        .sort();
      expect(authored, `heroic gear for ${bossId}`).toEqual(liveGear);
    }
  });

  it('each heroic page relics exactly match RELIQUARY_HEROIC_GEAR for its bosses', () => {
    // A page may serve several bosses of one dungeon (the Hollow Crypt's four):
    // it lists exactly the union of their heroic gear.
    const byPage = new Map<string, string[]>();
    for (const [bossId, pageId] of Object.entries(HEROIC_PAGE_BY_BOSS)) {
      byPage.set(pageId, [...(byPage.get(pageId) ?? []), bossId]);
    }
    for (const [pageId, bosses] of byPage) {
      const page = RELIQUARY_PAGES_BY_ID[pageId];
      expect(page, pageId).toBeDefined();
      const gear = bosses.flatMap((bossId) => {
        const list = RELIQUARY_HEROIC_GEAR[bossId as keyof typeof RELIQUARY_HEROIC_GEAR];
        expect(list, bossId).toBeDefined();
        return [...(list ?? [])];
      });
      if (!page) continue;
      expect(itemRelicIds(page).sort()).toEqual([...new Set(gear)].sort());
    }
  });

  it('every HEROIC_BOSS_LOOT boss with catalogue-able gear has a mapped heroic page', () => {
    expect(GEAR_BOSSES.length).toBeGreaterThan(0);
    for (const bossId of GEAR_BOSSES) {
      if (HEROIC_PAGE_PENDING[bossId] !== undefined) {
        // The other bidirectional arm: a pended boss that gains its page must
        // leave the ledger in the same change.
        expect(HEROIC_PAGE_BY_BOSS[bossId], `${bossId} paged AND pended`).toBeUndefined();
        continue;
      }
      expect(HEROIC_PAGE_BY_BOSS[bossId], `page map for ${bossId}`).toBeDefined();
    }
  });
});

describe('Reliquary Rift page pins against live rift content', () => {
  it('derives its slots from the three EARNABLE live rift item arrays in ascending chase order', () => {
    const page = RELIQUARY_PAGES_BY_ID.conquerors_the_rift;
    expect(page).toBeDefined();
    expect(page.shelf).toBe('conquerors');
    // EQUALITY against the live arrays in append-only group order (rares,
    // clear-time epics, S legendaries), so the page can never trail
    // rift/items.ts: a new array member reds here (and the hint table in
    // content/reliquary.ts reds tsc) until the curator authors it. The
    // first-clear bands are deliberately ABSENT: they are class-personal and
    // live on horizons_riftbound (the derivation pin below).
    expect(itemRelicIds(page)).toEqual([
      ...RIFT_RARE_ITEM_IDS,
      ...RIFT_EPIC_ITEM_IDS,
      ...RIFT_LEGENDARY_ITEM_IDS,
    ]);
    // 17 plus the two rift trinkets (sundered_prism, gamblers_die): 19.
    expect(page.relics.length).toBe(19);
    // Band absence stated directly, so a re-added band reds on the claim it
    // breaks rather than only on the ordered equality above. The floor keeps
    // the loop from running zero times on an emptied source array (the
    // dead-alternate-negative shape).
    expect(RIFT_GEAR_ITEM_IDS.length).toBeGreaterThanOrEqual(3);
    for (const bandId of RIFT_GEAR_ITEM_IDS) {
      expect(itemRelicIds(page), bandId).not.toContain(bandId);
    }
    // Snug per-group vacuity floors: an emptied source array would otherwise
    // shrink the page silently while the equality above stayed green.
    expect(RIFT_RARE_ITEM_IDS.length).toBeGreaterThanOrEqual(10);
    expect(RIFT_EPIC_ITEM_IDS.length).toBeGreaterThanOrEqual(4);
    expect(RIFT_LEGENDARY_ITEM_IDS.length).toBeGreaterThanOrEqual(2);
  });

  it('no conquerors item relic is class-exclusive at its mint site (the completability floor)', () => {
    // The reachability arm behind the page split. A relic minted for SOME
    // classes but not ALL can never be filled by every character, so a
    // conquerors page carrying one would make its own completion, the shelf
    // deed, and feat_book_complete unreachable for most of the roster. The
    // class-exclusive set is DERIVED from the live mint site (drive
    // createRiftGearInstance over every CLASSES key) rather than named, so the
    // pin cannot go stale against a re-tuned shellForClass.
    //
    // Today createRiftGearInstance is the only class-exclusive mint site in
    // the catalog's reach. A future one needs its own arm here: this sweep
    // only sees ids this derivation produces.
    const classes = Object.keys(CLASSES) as PlayerClass[];
    const mintCounts = new Map<string, number>();
    for (const cls of classes) {
      const { itemId } = createRiftGearInstance('rift-reach-pin', 'C', cls, 1);
      mintCounts.set(itemId, (mintCounts.get(itemId) ?? 0) + 1);
    }
    const classExclusive = new Set(
      [...mintCounts].filter(([, n]) => n < classes.length).map(([id]) => id),
    );
    // Positive control: the three bands really ARE class-exclusive, so the
    // sweep below is testing a populated set rather than passing vacuously.
    expect([...classExclusive].sort()).toEqual([...RIFT_GEAR_ITEM_IDS].sort());
    expect(classes.length).toBeGreaterThanOrEqual(9);
    const offenders: string[] = [];
    for (const page of RELIQUARY_PAGES) {
      if (page.shelf !== 'conquerors') continue;
      for (const relicId of itemRelicIds(page)) {
        if (classExclusive.has(relicId)) offenders.push(`${page.id}:${relicId}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the first-clear mint site covers exactly the Riftbound band array', () => {
    // The horizons_riftbound page composition and the activity pin both read
    // RIFT_GEAR_ITEM_IDS, so between themselves they are a self-comparison: a
    // fourth id appended to the array would page a slot the mint site never
    // awards while both stayed green. This arm binds the array to the
    // independent shellForClass literals in src/sim/rift/progression.ts:
    // minting over EVERY playable class must produce the array as a set, in
    // both directions.
    const minted = new Set(
      (Object.keys(CLASSES) as PlayerClass[]).map(
        (cls) => createRiftGearInstance('rift-mint-pin', 'C', cls, 1).itemId,
      ),
    );
    expect([...minted].sort()).toEqual([...RIFT_GEAR_ITEM_IDS].sort());
  });
});

describe('Reliquary Riftbound page (class-personal, outside completion)', () => {
  const riftbound = RELIQUARY_PAGES_BY_ID.horizons_riftbound;

  it('derives its slots from the live Riftbound band array, in array order', () => {
    // EQUALITY in ORDER against the live array, both directions at once: the
    // page spreads RIFT_GEAR_ITEM_IDS, so a fourth band reds here until it is
    // paged, and a band removed from the content reds here until the page
    // drops it. The array is bound to the independent shellForClass mint
    // literals by the mint-site arm in the Rift describe above, so this pin
    // plus that arm reach the write site.
    expect(riftbound).toBeDefined();
    expect(itemRelicIds(riftbound)).toEqual([...RIFT_GEAR_ITEM_IDS]);
    expect([...RIFT_GEAR_ITEM_IDS]).toEqual(itemRelicIds(riftbound));
    expect(riftbound.relics.length).toBe(3);
  });

  it('is a horizons page flagged personal, with every slot hinted at the first clear', () => {
    // NOT conquerors: the shelf-shape pin forbids an unearnable conquerors
    // slot (the capstone gate walks that shelf), and no character can ever
    // hold more than one band. Unlike the retired vault this page IS hinted:
    // the bands have a real live door, they are simply not all reachable by
    // one character.
    expect(riftbound.shelf).toBe('horizons');
    expect(riftbound.excludeFromCompletion).toBe('personal');
    expect(riftbound.clearSource).toEqual({ kind: 'none' });
    expect(riftbound.secondaryClearSource).toBeUndefined();
    expect(riftbound.sourceDefault).toBeUndefined();
    for (const relic of riftbound.relics) {
      expect(reliquaryRelicSource(riftbound, relic)).toEqual([
        { sourceKind: 'activity', sourceId: 'rift_first_clear' },
      ]);
    }
  });

  it('moves NEITHER side of either completion pair (both-sides exclusion, measured)', () => {
    // The production helpers over the live catalog versus the same catalog
    // with the page removed: identical pairs with everything owned, so the
    // page adds 3 slots and 0 to owned AND total of both pairs. Mirrors the
    // vault arm, because the flag reason must not change the scoring rule.
    const allOwned = { has: () => true };
    const noBands = RELIQUARY_PAGES.filter((p) => p.id !== 'horizons_riftbound');
    expect(noBands.length).toBe(RELIQUARY_PAGES.length - 1);
    const surfaces = {
      itemsDiscovered: allOwned,
      marks: allOwned,
      ownedMounts: allOwned,
      weaponSkins: allOwned,
      deedsEarned: allOwned,
    };
    expect(catalogRelicCompletion(surfaces)).toEqual(catalogRelicCompletion(surfaces, noBands));
    expect(catalogCharacterCompletion(surfaces)).toEqual(
      catalogCharacterCompletion(surfaces, noBands),
    );
    // And owning ONLY a band (the realistic case: one per character) scores
    // zero in both pairs.
    const oneBand = new Set([RIFT_GEAR_ITEM_IDS[0]]);
    expect(catalogRelicCompletion({ itemsDiscovered: oneBand }).owned).toBe(0);
    expect(catalogCharacterCompletion({ itemsDiscovered: oneBand }).owned).toBe(0);
    // The rank surface pinned for this reason too, not only the vault's: the
    // fill is real membership but Curator rank must not move on it.
    expect(catalogRankOwned({ itemsDiscovered: oneBand })).toBe(0);
  });
});

describe('Reliquary outside-completion pages (the flagged set)', () => {
  it('flags exactly the four pages, in catalog order, each with its reason', () => {
    // Catalog-wide companion to the per-page pins: the flag is the one lever
    // that removes a page from every completion pair, so its whole membership
    // is pinned in one place. Forgebreaker's approved one-time, class-restricted
    // shaping adds the third personal page without widening completion.
    expect(
      RELIQUARY_PAGES.filter((p) => p.excludeFromCompletion !== undefined).map((p) => [
        p.id,
        p.excludeFromCompletion,
      ]),
    ).toEqual([
      ['horizons_vault_of_ages', 'retired'],
      ['horizons_riftbound', 'personal'],
      ['professions_forgebreaker', 'personal'],
      // Class-locked Warfare Season 2 stock: no single character can fill it.
      ['conquerors_vanguard_gallery', 'personal'],
    ]);
    // Both reasons are live, so neither arm of the reason-driven chrome
    // (window chip, styles) is pinned against an empty set. Sorting keeps
    // undefined last by spec, so the unflagged majority is asserted too.
    const reasons = new Set(RELIQUARY_PAGES.map((p) => p.excludeFromCompletion));
    expect([...reasons].sort()).toEqual(['personal', 'retired', undefined]);
  });
});

describe('Reliquary Rares of the Realm pages pin against the live rare tables', () => {
  /** Rare+ loot ids of one template, in loot-row order (money rows skipped). */
  function rarePlusLootIds(templateId: string): string[] {
    const out: string[] = [];
    for (const row of MOBS[templateId]?.loot ?? []) {
      if (typeof row.itemId !== 'string' || !isRarePlus(row.itemId)) continue;
      if (isBuddyWhistleId(row.itemId)) continue; // a cosmetic, never a relic
      out.push(row.itemId);
    }
    return out;
  }

  it('marks page is a bijection with RARE_SLAIN_TEMPLATES in live set order', () => {
    const page = RELIQUARY_PAGES_BY_ID.conquerors_rares_of_the_realm;
    expect(page).toBeDefined();
    expect(page.shelf).toBe('conquerors');
    expect(page.clearSource).toEqual({ kind: 'none' });
    // EQUALITY in ORDER, both directions at once: RARE_SLAIN_TEMPLATES is
    // authored zone1 to drakelands and Set iteration preserves insertion
    // order, so the page derives from the live kill-credit set and a new rare
    // (or a removed one) reds here until the page moves with it.
    expect(markRelicIds(page)).toEqual([...RARE_SLAIN_TEMPLATES].map((t) => `slain:${t}`));
    // Snug floor (the bijection above makes the two counts one number).
    expect(RARE_SLAIN_TEMPLATES.size).toBe(19);
    // Every slot: exactly one boss hint naming its OWN template plus one zone
    // hint (the camp zone; the zone truth arm walks the live camp against it,
    // the boss truth arm's mark branch owns the kill-credit claim).
    for (const relic of page.relics) {
      if (relic.kind !== 'mark') continue;
      const hints = reliquaryRelicSource(page, relic);
      expect(hints, relic.markId).toHaveLength(2);
      expect(hints[0].sourceKind, relic.markId).toBe('boss');
      expect(`slain:${hints[0].sourceId}`, relic.markId).toBe(relic.markId);
      expect(hints[1].sourceKind, relic.markId).toBe('zone');
    }
  });

  it('spoils page EQUALS the live rare+ loot walk of the 19 templates, deduped', () => {
    const page = RELIQUARY_PAGES_BY_ID.conquerors_spoils_of_the_realm;
    expect(page).toBeDefined();
    expect(page.shelf).toBe('conquerors');
    expect(page.clearSource).toEqual({ kind: 'none' });
    // The live walk: template order (RARE_SLAIN_TEMPLATES, zone1 to
    // drakelands), per-template loot-row order, first template keeps a shared
    // id. A new rare+ row on any rare's table reds here until it is paged.
    const derived: string[] = [];
    const carriers = new Map<string, string[]>();
    for (const templateId of RARE_SLAIN_TEMPLATES) {
      for (const itemId of rarePlusLootIds(templateId)) {
        const prior = carriers.get(itemId);
        if (prior === undefined) {
          carriers.set(itemId, [templateId]);
          derived.push(itemId);
        } else {
          prior.push(templateId);
        }
      }
    }
    expect(itemRelicIds(page)).toEqual(derived);
    // Snug vacuity floor: an emptied loot merge would otherwise shrink the
    // walk (and the page) silently while the equality stayed green.
    expect(derived.length).toBeGreaterThanOrEqual(33);
    // Per-item boss hints EQUAL the carrier set in walk order (the 13a
    // every-door standard: a shared drop names every rare that carries it),
    // plus exactly one zone hint. gutripper_shiv also names its quest door,
    // which the quest truth arm and acknowledgment sweep own.
    for (const relic of page.relics) {
      if (relic.kind !== 'item') continue;
      const hints = reliquaryRelicSource(page, relic);
      const bosses = hints.filter((h) => h.sourceKind === 'boss').map((h) => h.sourceId);
      expect(bosses, relic.itemId).toEqual(carriers.get(relic.itemId));
      expect(
        hints.filter((h) => h.sourceKind === 'zone'),
        relic.itemId,
      ).toHaveLength(1);
      // At most one profession door per spoils relic: a craft route beside
      // a rare's roll is a deliberate second door (the gravewyrm quiver's
      // shape), never a bundle of them. None is named today: the phase 11l
      // huntcord door was withdrawn in the third fix round, and the fourth
      // round's re-pick (recipe_wildgrove_cinch) outputs a trash drop no
      // page catalogs, so this arm is vacuous over the spoils page; the
      // positive control below proves the filter sees a profession hint.
      expect(
        hints.filter((h) => h.sourceKind === 'profession').length,
        relic.itemId,
      ).toBeLessThanOrEqual(1);
    }
    // Positive control for the vacuous arm above: the same filter, run over
    // the one slot that DOES carry a craft door (gravewyrm_bone_quiver on
    // conquerors_gravewyrm_sanctum, the boss-plus-leatherworking shape),
    // yields exactly one profession hint. A filter that stopped seeing
    // sourceKind 'profession' would pass every spoils relic and red here.
    const sanctum = RELIQUARY_PAGES_BY_ID.conquerors_gravewyrm_sanctum;
    const quiver = sanctum.relics.find(
      (r) => r.kind === 'item' && r.itemId === 'gravewyrm_bone_quiver',
    );
    if (!quiver)
      throw new Error('conquerors_gravewyrm_sanctum lost its gravewyrm_bone_quiver slot');
    expect(
      reliquaryRelicSource(sanctum, quiver).filter((h) => h.sourceKind === 'profession'),
    ).toEqual([{ sourceKind: 'profession', sourceId: 'leatherworking' }]);
  });

  it('the five no-drop rares stay marks-only (signatures sub-rare by quality)', () => {
    // The inverse arm: these templates contribute ZERO rare+ ids, so the
    // marks page is their whole representation, and their uncommon-or-below
    // signature drops stay off the museum by QUALITY, never hand-listing
    // (the thunzharr inert_storm_shard precedent).
    const noDrop = [...RARE_SLAIN_TEMPLATES].filter((t) => rarePlusLootIds(t).length === 0);
    expect([...noDrop].sort()).toEqual([
      'aurelhorn',
      'drakemaw_broodlord',
      'grubjaw',
      'old_greyjaw',
      'old_marrowshell',
    ]);
    const marksPage = RELIQUARY_PAGES_BY_ID.conquerors_rares_of_the_realm;
    for (const templateId of noDrop) {
      // Vacuity: each really has a live loot table (the filter judged rows,
      // not an absent mob), and nothing on it is catalogued anywhere.
      const loot = (MOBS[templateId].loot ?? [])
        .map((row) => row.itemId)
        .filter((id): id is string => typeof id === 'string');
      expect(loot.length, templateId).toBeGreaterThan(0);
      for (const itemId of loot) {
        expect(isCataloguedRelicItem(itemId), `${templateId}:${itemId}`).toBe(false);
      }
      expect(markRelicIds(marksPage), templateId).toContain(`slain:${templateId}`);
    }
  });
});

describe('Reliquary Warfare pages pin against the live honor stock', () => {
  const gallery = RELIQUARY_PAGES_BY_ID.conquerors_warfare_gallery;
  const armory = RELIQUARY_PAGES_BY_ID.conquerors_warfare_armory;

  it('the two pages partition FURY_STOCK by the defs own set field, in stock order', () => {
    // Derivation regime like the Rift page: the pages spread the live stock,
    // so this re-derives the SAME partition and adds the arms the content
    // cannot self-check. Membership: kit pieces are exactly the set-tagged
    // defs, the armory is exactly the set-less remainder, and together they
    // are the WHOLE stock (a new honor row can never land unpaged). Order:
    // FURY_STOCK order, the authored-defs kit order (furyforged, stormbound,
    // ashstalker, cinderweave, thornhide, helmet to feet within each), NOT
    // the shop window's armor-class re-sort (WARFARE_SHOP_SET_ORDER stays a
    // display concern).
    // The two honor trinkets (WARFARE_TRINKET_STOCK) and the World PvP goods
    // (WORLD_PVP_GOODS_STOCK, the Skull Bag) close the armory: they are set-less
    // honor purchases from the same counters, outside FURY_STOCK.
    const setTagged = FURY_STOCK.filter((id) => WARFARE_ITEMS[id].set !== undefined);
    const setless = FURY_STOCK.filter((id) => WARFARE_ITEMS[id].set === undefined);
    expect(itemRelicIds(gallery)).toEqual(setTagged);
    expect(itemRelicIds(armory)).toEqual([
      ...setless,
      ...WARFARE_TRINKET_STOCK,
      ...WORLD_PVP_GOODS_STOCK,
    ]);
    // Warfare Season 2 has its own Vanguard gallery page, so the two Warfare
    // pages partition the entry tier plus the trinkets, not the whole counter.
    expect([...itemRelicIds(gallery), ...itemRelicIds(armory)].sort()).toEqual(
      [...FURY_STOCK, ...WARFARE_TRINKET_STOCK, ...WORLD_PVP_GOODS_STOCK].sort(),
    );
    // Snug vacuity floors (a defs edit that dropped the set tags would
    // otherwise drain the gallery into the armory with the union still green).
    expect(itemRelicIds(gallery).length).toBe(35);
    expect(itemRelicIds(armory).length).toBe(15);
    // The kit half really is the five Warfare families at seven pieces each,
    // pinned against the item_sets.ts set ids (the partition's other axis).
    const byKit = new Map<string, number>();
    for (const id of itemRelicIds(gallery)) {
      const set = WARFARE_ITEMS[id].set;
      expect(set, id).toBeDefined();
      byKit.set(set as string, (byKit.get(set as string) ?? 0) + 1);
    }
    expect([...byKit.keys()].sort()).toEqual(
      [
        SET_WARFARE_FURYFORGED,
        SET_WARFARE_STORMBOUND,
        SET_WARFARE_ASHSTALKER,
        SET_WARFARE_CINDERWEAVE,
        SET_WARFARE_THORNHIDE,
      ].sort(),
    );
    for (const [kit, count] of byKit) expect(count, kit).toBe(7);
    // ORDER, not just membership and per-kit counts: the page spreads the live
    // stock, so the five kits must appear as five contiguous runs of seven in
    // the authored defs order. A defs edit that interleaved two kits would keep
    // every assertion above green while the page painted a scrambled gallery.
    expect(itemRelicIds(gallery).map((id) => WARFARE_ITEMS[id].set)).toEqual([
      ...Array<string>(7).fill(SET_WARFARE_FURYFORGED),
      ...Array<string>(7).fill(SET_WARFARE_STORMBOUND),
      ...Array<string>(7).fill(SET_WARFARE_ASHSTALKER),
      ...Array<string>(7).fill(SET_WARFARE_CINDERWEAVE),
      ...Array<string>(7).fill(SET_WARFARE_THORNHIDE),
    ]);
    // The quality arm: epic-only is vacuous as a page filter today (the whole
    // stock is epic), so it is asserted as a STOCK fact instead; a sub-epic
    // honor row would red here and force the museum-in-or-out decision.
    for (const id of HONOR_QUARTERMASTER_STOCK) expect(ITEMS[id]?.quality, id).toBe('epic');
  });

  it('both hinted quartermasters really sell every slot (and every slot names both)', () => {
    // The generic vendor truth arm walks these hints too; this arm pins the
    // page-level premise directly: one canonical stock behind two NPCS rows
    // (FURY at the arena, the Warmarshal at Highwatch), so every relic on
    // both pages answers the same two counters, byte-stable in authored
    // order.
    expect(FURY_NPC_ID).toBe('fury');
    for (const npcId of ['fury', 'warmarshal_draven_kole']) {
      // The shared companion whistle is excluded from the gear collection.
      const stock = new Set(
        (NPCS[npcId]?.vendorItems ?? []).filter((id) => ITEMS[id]?.kind !== 'buddy'),
      );
      expect(stock.size, npcId).toBe(HONOR_QUARTERMASTER_STOCK.length);
      for (const id of HONOR_QUARTERMASTER_STOCK) {
        expect(stock.has(id), `${npcId} sells ${id}`).toBe(true);
      }
    }
    for (const page of [gallery, armory]) {
      for (const relic of page.relics) {
        expect(reliquaryRelicSource(page, relic)).toEqual([
          { sourceKind: 'vendor', sourceId: 'fury' },
          { sourceKind: 'vendor', sourceId: 'warmarshal_draven_kole' },
        ]);
      }
    }
  });
});

describe('Reliquary Vault of Ages (retired, outside completion)', () => {
  const vault = RELIQUARY_PAGES_BY_ID.horizons_vault_of_ages;

  it('derives its slots from RETIRED_HEROIC_ITEMS bidirectionally (the retirement growth sweep)', () => {
    // BOTH directions in one equality: every page slot is a retired id, and
    // every retired id is paged. The catalog hand-lists the four ids (so this
    // pin cannot self-compare a derivation against itself), which is what
    // makes this the retirement pattern's growth sweep: a FIFTH id landing in
    // RETIRED_HEROIC_ITEMS reds here until the curator pages it.
    expect(vault).toBeDefined();
    expect(itemRelicIds(vault)).toEqual(Object.keys(RETIRED_HEROIC_ITEMS).sort());
    expect(itemRelicIds(vault).length).toBe(4);
  });

  it('is a horizons page, retired-flagged, with no clear meter and no source hints', () => {
    // NOT conquerors: the shelf-shape pin above forbids an unearnable
    // conquerors slot (the capstone gate walks that shelf), and the vault is
    // unearnable by definition. Sourceless by design: a retired relic has no
    // door to name (the retired-guard suite pins the same fact from the
    // acquisition side).
    expect(vault.shelf).toBe('horizons');
    expect(vault.excludeFromCompletion).toBe('retired');
    expect(vault.clearSource).toEqual({ kind: 'none' });
    expect(vault.secondaryClearSource).toBeUndefined();
    expect(vault.sourceDefault).toBeUndefined();
    for (const relic of vault.relics) {
      expect(reliquaryRelicSource(vault, relic)).toEqual([]);
    }
  });

  it('moves NEITHER side of either completion pair (both-sides exclusion, measured)', () => {
    // The production helpers over the live catalog versus the same catalog
    // with the vault page removed: identical pairs with everything owned, so
    // the vault adds 4 slots and 0 to owned AND total of both pairs. One-sided
    // filtering would show up here as a pair mismatch (free progress or an
    // unreachable 100%).
    const allOwned = { has: () => true };
    const noVault = RELIQUARY_PAGES.filter((p) => p.id !== 'horizons_vault_of_ages');
    expect(noVault.length).toBe(RELIQUARY_PAGES.length - 1);
    const surfaces = {
      itemsDiscovered: allOwned,
      marks: allOwned,
      ownedMounts: allOwned,
      weaponSkins: allOwned,
      deedsEarned: allOwned,
    };
    expect(catalogRelicCompletion(surfaces)).toEqual(catalogRelicCompletion(surfaces, noVault));
    expect(catalogCharacterCompletion(surfaces)).toEqual(
      catalogCharacterCompletion(surfaces, noVault),
    );
    // And owning ONLY the vault items scores zero in both pairs.
    const vaultOnly = new Set(itemRelicIds(vault));
    expect(catalogRelicCompletion({ itemsDiscovered: vaultOnly }).owned).toBe(0);
    expect(catalogCharacterCompletion({ itemsDiscovered: vaultOnly }).owned).toBe(0);
  });
});

describe('Reliquary set pages pin against col_set_* deeds', () => {
  // World-drop leveling kits stay out of Conquerors (rationale next to
  // RELIQUARY_SET_MEMBERS in content/reliquary.ts): they are world-drop haste
  // kits, not instance spoils, so they get no set page.
  const LEVELING_KIT_DEEDS = [
    'col_set_vale_arcanist',
    'col_set_boundstone_vanguard',
    'col_set_greyjaw_stalker',
  ];

  // "One" page per deed is structural, not asserted here: the lookup is
  // id-keyed through RELIQUARY_PAGES_BY_ID and global page-id uniqueness has
  // its own pin in the catalog-structure describe.
  it('every non-kit col_set_* deed maps to a set page with matching members', () => {
    const setDeedIds = Object.keys(DEEDS).filter((id) => id.startsWith('col_set_'));
    // Literal: update when catalog content lands (snug floor: 3 kits + 7 sets).
    expect(setDeedIds.length).toBeGreaterThanOrEqual(10);
    for (const kitId of LEVELING_KIT_DEEDS) {
      // The exclusion list must stay real deed ids, and excluded kits page-less.
      expect(setDeedIds, kitId).toContain(kitId);
      const kitKey = kitId.slice('col_set_'.length);
      expect(RELIQUARY_PAGES_BY_ID[`conquerors_set_${kitKey}`], kitId).toBeUndefined();
    }
    const pagedDeedIds = setDeedIds.filter((id) => !LEVELING_KIT_DEEDS.includes(id));
    for (const deedId of pagedDeedIds) {
      const setKey = deedId.slice('col_set_'.length);
      const page = RELIQUARY_PAGES_BY_ID[`conquerors_set_${setKey}`];
      expect(page, `col_set deed ${deedId} needs a conquerors_set_${setKey} page`).toBeDefined();
      // Existence guard: a hand-written page cannot bypass the members table.
      expect(
        RELIQUARY_SET_MEMBERS[setKey as keyof typeof RELIQUARY_SET_MEMBERS],
        setKey,
      ).toBeDefined();
      const deed = DEEDS[deedId];
      expect(deed.trigger.kind, deedId).toBe('collectItems');
      if (!page || deed.trigger.kind !== 'collectItems') continue;
      const deedItems = [...deed.trigger.itemIds].sort();
      // Load-bearing pin: page == deed. A members == deed restatement adds
      // nothing: the page is BUILT from RELIQUARY_SET_MEMBERS
      // (content/reliquary.ts) and the next test pins page == members.
      expect(itemRelicIds(page).sort(), deedId).toEqual(deedItems);
    }
    // Bidirectional: every authored set key has its live col_set_* deed.
    for (const setKey of Object.keys(RELIQUARY_SET_MEMBERS)) {
      expect(pagedDeedIds, setKey).toContain(`col_set_${setKey}`);
    }
  });

  it('set pages list exactly RELIQUARY_SET_MEMBERS and use clearSource none', () => {
    for (const setKey of Object.keys(
      RELIQUARY_SET_MEMBERS,
    ) as (keyof typeof RELIQUARY_SET_MEMBERS)[]) {
      const pageId = `conquerors_set_${setKey}`;
      const page = RELIQUARY_PAGES_BY_ID[pageId];
      expect(page, pageId).toBeDefined();
      expect(page.clearSource).toEqual({ kind: 'none' });
      expect(itemRelicIds(page).sort()).toEqual([...RELIQUARY_SET_MEMBERS[setKey]].sort());
    }
  });
});

describe('Reliquary curation bounds (no full-table scrape)', () => {
  it('refuses known trash / material ids that appear on boss tables', () => {
    const trash = [
      'bone_fragments',
      'linen_scrap',
      'spider_leg',
      // Poor trash again since masterwrought Phase 11l's sixth fix round
      // output-excluded it (it was briefly a common TROPHY_RECIPES reagent),
      // refused as a non-relic exactly as before the phase.
      'chipped_tusk',
      'inert_storm_shard',
      'deepfen_pearl',
      'copper',
    ];
    for (const id of trash) {
      expect(isCataloguedRelicItem(id), id).toBe(false);
    }
  });

  it('does not auto-include every uncommon filler from early bosses', () => {
    // Guaranteed green fillers that are not Hollow Crypt brand pieces.
    expect(isCataloguedRelicItem('quilted_trousers')).toBe(false);
    expect(isCataloguedRelicItem('oiled_boots')).toBe(false);
    expect(isCataloguedRelicItem('trollhide_leggings')).toBe(false);
    expect(isCataloguedRelicItem('bloodmane_warleggings')).toBe(false);
  });

  it('item-to-pages index only contains catalogued ids and multi-page fills are intentional', () => {
    // Shared epic set pieces appear on both the source page and the set page.
    const pages = RELIQUARY_ITEM_TO_PAGES.get('deathlord_warplate');
    expect(pages).toBeDefined();
    expect(pages!.length).toBeGreaterThanOrEqual(2);
    expect(pages).toContain('conquerors_gravewyrm_sanctum');
    expect(pages).toContain('conquerors_set_deathlord');
  });
});

describe('Reliquary Thunzharr and delve unique coverage', () => {
  it('Thunzharr page equals the world-boss rare+ personal loot (live zone3 table)', () => {
    const boss = MOBS.thunzharr_waking_peak;
    expect(boss).toBeDefined();
    expect(boss.worldBoss).toBe(true);
    // Both epic roll groups are DRAWN every kill (draw-order parity), but
    // rollWorldBossLoot's per-contributor gearWon cap discards a second gear
    // win, so a kill awards AT MOST ONE Tier-2 piece per contributor
    // (src/sim/world_boss.ts); the guaranteed storm trophy is groupless
    // filler and always drops.
    const groups = [
      ...new Set(boss.loot.map((e) => e.rollGroup).filter((g): g is string => g !== undefined)),
    ].sort();
    expect(groups).toEqual(['thunzharr_t2', 'thunzharr_t2_belt']);
    const derived = [
      ...new Set(
        boss.loot
          .map((e) => e.itemId)
          .filter((id): id is string => id !== undefined && isRarePlus(id)),
      ),
    ].sort();
    // Literal: update when catalog content lands (snug vacuity floor).
    expect(derived.length).toBeGreaterThanOrEqual(9);
    const page = RELIQUARY_PAGES_BY_ID.conquerors_thunzharr;
    expect(itemRelicIds(page).sort()).toEqual(derived);
    // Every rare+ entry sits in a roll group; the poor trophy does not, and it
    // stays off the museum by item quality, not hand-listing.
    for (const entry of boss.loot) {
      if (entry.itemId !== undefined && isRarePlus(entry.itemId)) {
        expect(entry.rollGroup, entry.itemId).toBeDefined();
      }
    }
    expect(ITEMS.inert_storm_shard?.quality).toBe('poor');
    expect(boss.loot.some((e) => e.itemId === 'inert_storm_shard')).toBe(true);
    expect(itemRelicIds(page)).not.toContain('inert_storm_shard');
  });

  it('every delve page equals its live rare+ chest and Marks-stock ids', () => {
    // EQUALITY regime, table-driven: the loop walks ALL live DELVES through
    // CHEST_FN_BY_DELVE, so a new delve reds here until it is wired to its
    // chest function and its page lists exactly the derived rare+ set.
    // Bidirectional first: the loop below only walks LIVE delves, so a stale
    // row for a deleted delve would sit here unnoticed without this pin.
    expect(Object.keys(CHEST_FN_BY_DELVE).sort()).toEqual(Object.keys(DELVES).sort());
    for (const delveId of Object.keys(DELVES)) {
      const wired = CHEST_FN_BY_DELVE[delveId];
      expect(wired, `CHEST_FN_BY_DELVE has no entry for delve ${delveId}`).toBeDefined();
      if (!wired) continue;
      const page = RELIQUARY_PAGES.find(
        (p) => p.clearSource?.kind === 'delve' && p.clearSource.delveId === delveId,
      );
      expect(page, `no Reliquary page clears delve ${delveId}`).toBeDefined();
      if (!page) continue;
      const derived = delveRarePlusIds(wired.chest, delveId);
      expect(derived.length, `${delveId} vacuity floor`).toBeGreaterThanOrEqual(wired.floor);
      expect(itemRelicIds(page).sort(), page.id).toEqual(derived);
    }
  });

  it('Collapsed Reliquary: Marks stock is live and chest staples stay off', () => {
    // The two heroic-gated signature rares reach the page from both the
    // lockpick chest function and the Marks vendor stock (equality above);
    // this arm proves the stock half really carries BOTH signature rares
    // today, not merely that the shop is non-empty, and that each row keeps
    // its heroic gate (the adjective the comment leans on).
    for (const itemId of ['deacon_reliquary_helm', 'varric_shadow_cowl']) {
      const row = DELVE_SHOPS.collapsed_reliquary.find((e) => e.itemId === itemId);
      expect(row, itemId).toBeDefined();
      expect(row?.gate, itemId).toBe('heroicClear');
    }
    // Uncommon chest staples stay off the unique grid (quality filter).
    expect(isCataloguedRelicItem('reliquary_plate_chest')).toBe(false);
  });

  it('Drowned Litany: tool exclusion stays live and near-misses stay off', () => {
    // The equality above holds after one data-driven exclusion: crafted
    // gathering tools (ItemDef.kind 'tool') on the Marks counter are
    // profession-ladder rows, not Litany spoils, so delveRarePlusIds filters
    // them by kind. This arm proves the shop really stocks rare+ tools today.
    expect(
      DELVE_SHOPS.drowned_litany.some(
        (e) => ITEMS[e.itemId]?.kind === 'tool' && isRarePlus(e.itemId),
      ),
    ).toBe(true);
    const litany = itemRelicIds(RELIQUARY_PAGES_BY_ID.conquerors_drowned_litany);
    // Common delve greens stay off the unique grid.
    expect(litany).not.toContain('siltguard_helm');
    // Known near-miss: nhalias_dirgeblade drops from the OPEN-WORLD zone2
    // rare sister_nhalia, not the Drowned Litany finale; it stays off.
    expect(litany).not.toContain('nhalias_dirgeblade');
  });
});

// EQUALITY regime for all five: each page lists exactly the union of its
// dungeon's reachable rare+ drops (spawned mobs, their summoned adds, and
// ground-object yields; see dungeonRarePlusLootIds for the seam). Heroic-only
// epics live on the heroic pages via HEROIC_BOSS_LOOT, pinned in their own
// describe. Floors are snug vacuity guards. Literal: update when catalog
// content lands. Module scope so the growth sweep can assert this map plus
// hollow_crypt covers every dungeon that has rare+ loot.
const EQUALITY_PAGES: Record<string, { pageId: string; floor: number }> = {
  sunken_bastion: { pageId: 'conquerors_sunken_bastion', floor: 8 },
  drowned_temple: { pageId: 'conquerors_drowned_temple', floor: 5 },
  // Sanctum and Basin grew by the relocated Nythraxis raid pieces (9 and 10,
  // content/nythraxis_loot.ts); the raid page shrank by the same nineteen.
  gravewyrm_sanctum: { pageId: 'conquerors_gravewyrm_sanctum', floor: 41 },
  wildheart_basin: { pageId: 'conquerors_wildheart_basin', floor: 14 },
  nythraxis_boss_arena: { pageId: 'conquerors_nythraxis', floor: 11 },
  // The Crucible raid rooms (per-boss pages). The derivation excludes the
  // sigil redemption tokens by kind; the token-liveness arm below proves the
  // filter excludes something real.
  // The floors count the raid trinkets (three on Ignivar, two on Varkhul) over
  // the 2026-09-07 redistribution's floors (16 / 14: the wand and both held
  // offhands moved to the heroic pages with their drops).
  ignivar_raid_arena: { pageId: 'conquerors_ignivar', floor: 19 },
  ignivar_inner_crucible: { pageId: 'conquerors_varkhul', floor: 16 },
};

describe('Reliquary dungeon and raid pages derive from live mob loot', () => {
  it('excludes exactly the consumed Forgefather quest ember, not ordinary quest relics', () => {
    const questMaterials = [
      ...new Set(Object.keys(DUNGEONS).flatMap((id) => [...dungeonLootIdsAnyQuality(id)])),
    ]
      .filter((id) => ITEMS[id]?.kind === 'quest' && isRarePlus(id) && isMaterialId(id))
      .sort();
    expect(questMaterials).toEqual(['forgefathers_ember']);
    expect(ALL_RECIPES.find((recipe) => recipe.id === 'recipe_varkhul_forgebreaker')).toMatchObject(
      {
        acquisition: ['quest'],
        consumeOnCraft: true,
        reagents: expect.arrayContaining([
          { itemId: 'forgefathers_ember', count: 1, noDiscount: true },
        ]),
      },
    );
    expect(dungeonRarePlusLootIds('ignivar_inner_crucible')).not.toContain('forgefathers_ember');
    expect(isCataloguedRelicItem('forgefathers_ember')).toBe(false);
  });

  it('normal dungeon and raid pages equal their live rare+ mob drops', () => {
    for (const [dungeonId, { pageId, floor }] of Object.entries(EQUALITY_PAGES)) {
      const derived = dungeonRarePlusLootIds(dungeonId);
      expect(derived.length, `${dungeonId} vacuity floor`).toBeGreaterThanOrEqual(floor);
      expect(itemRelicIds(RELIQUARY_PAGES_BY_ID[pageId]).sort(), pageId).toEqual(derived);
    }
  });

  it('the recipe carve-out excludes EXACTLY the live raid patterns and nothing else', () => {
    // The vacuity guard for isReliquaryCarvedOut: run THE SAME derivation
    // walk with the carve-out disabled and diff it against the protected
    // form (never a re-implemented twin: the second-model trap). The
    // removed set must be exactly the live patterns reachable through the
    // walked dungeon loot (kind 'recipe': repeatable tradable
    // consumed-on-learn teaching drops, not conquerable unique loot, per the
    // recorded verdict of both packets), so the carve-out can neither
    // over-carve a real relic nor go silently dead, and a future loot source
    // in the walk is covered automatically. Grew by one at masterwrought
    // Phase 11f, which put pattern_harvest_feast on the Nythraxis base table;
    // its five siblings ride the heroic five-man tables and the rift, neither
    // of which this dungeon-loot walk reaches.
    const removed = new Set<string>();
    for (const dungeonId of Object.keys(EQUALITY_PAGES)) {
      const protectedSet = new Set(dungeonRarePlusLootIds(dungeonId));
      for (const id of dungeonRarePlusLootIds(dungeonId, { includeCarvedOut: true })) {
        if (!protectedSet.has(id)) removed.add(id);
      }
    }
    expect([...removed].sort()).toEqual([
      'formula_lastflame_zeal',
      'pattern_crucible_agi_leather',
      'pattern_crucible_caster_cloth',
      'pattern_crucible_caster_leather',
      'pattern_crucible_caster_mail',
      'pattern_crucible_healer_cloth',
      'pattern_crucible_healer_leather',
      'pattern_crucible_healer_mail',
      'pattern_crucible_str_leather',
      'pattern_crucible_str_mail',
      'pattern_crucible_tank_leather',
      'pattern_crucible_tank_mail',
      'pattern_duskforged_bulwark',
      'pattern_duskforged_warblade',
      'pattern_gyrelens_array',
      'pattern_harvest_feast',
      'pattern_makers_charm',
      'pattern_masters_field_forge',
      'pattern_prismglass_loop',
      'pattern_ridgebreaker',
      'pattern_voidbound_grimoire',
      'pattern_warhewn_signet',
      'pattern_wyrmfall_pendant',
    ]);
    // The predicate itself stays kind-keyed: a real relic never carves.
    expect(isReliquaryCarvedOut('duskforged_warblade')).toBe(false);
    expect(isReliquaryCarvedOut('pattern_duskforged_warblade')).toBe(true);
  });

  it('the redemption-token filter really excludes live rare+ tool rows', () => {
    // Liveness for the isRedemptionTokenId arm of dungeonRarePlusLootIds:
    // both Crucible bosses carry epic sigil tokens on their NORMAL tables, so
    // without the filter the equality pins above would force currency onto
    // the museum grid. Positive premise (the raw walk really sees rare+
    // tools) plus the filtered result staying token-free.
    const rawRarePlusTools = dungeonMobIds('ignivar_raid_arena')
      .flatMap((mobId) => (MOBS[mobId]?.loot ?? []).map((e) => e.itemId))
      .filter((id): id is string => typeof id === 'string')
      .filter((id) => isRarePlus(id) && isRedemptionTokenId(id));
    expect(rawRarePlusTools.length).toBeGreaterThanOrEqual(6);
    for (const dungeonId of ['ignivar_raid_arena', 'ignivar_inner_crucible']) {
      for (const id of dungeonRarePlusLootIds(dungeonId)) {
        expect(isRedemptionTokenId(id), `${dungeonId} derived ${id}`).toBe(false);
      }
    }
    // The material carve-out is live, not vacuous: the staged core reagent
    // is an EPIC junk-kind row on both bosses and must fall out here.
    expect(ITEMS.lastflame_core?.quality).toBe('epic');
    const raidFinaleBosses: Record<string, string> = {
      ignivar_raid_arena: 'ignivar_herald_of_the_last_flame',
      ignivar_inner_crucible: 'varkhul_forgefather_of_the_last_flame',
    };
    for (const [dungeonId, bossId] of Object.entries(raidFinaleBosses)) {
      const raw = (MOBS[bossId]?.loot ?? []).map((e) => e.itemId);
      expect(raw, `${dungeonId} raw table carries the core`).toContain('lastflame_core');
      expect(dungeonRarePlusLootIds(dungeonId)).not.toContain('lastflame_core');
    }
  });

  it('the Varkhul legendaries: Emberward is Heroic-only and Forgebreaker is personally crafted', () => {
    // Emberward's drop and museum route move as one unit: it is absent from
    // Varkhul's normal table and page, present in the heroic append and page,
    // and remains catalogued globally. Forgebreaker is deliberately off both
    // loot tables and catalogued on its own personal professions page.
    const normalLootIds = (MOBS.varkhul_forgefather_of_the_last_flame.loot ?? []).map(
      (entry) => entry.itemId,
    );
    const heroicLootIds = (HEROIC_BOSS_LOOT.varkhul_forgefather_of_the_last_flame ?? []).map(
      (entry) => entry.itemId,
    );
    expect(IGNIVAR_DROP_PLACEHOLDER_IDS.size).toBe(0);
    expect(isCataloguedRelicItem('varkhul_emberward')).toBe(true);
    expect(normalLootIds).not.toContain('varkhul_emberward');
    expect(heroicLootIds).toContain('varkhul_emberward');
    expect(itemRelicIds(RELIQUARY_PAGES_BY_ID.conquerors_varkhul)).not.toContain(
      'varkhul_emberward',
    );
    expect(itemRelicIds(RELIQUARY_PAGES_BY_ID.conquerors_varkhul_heroic)).toContain(
      'varkhul_emberward',
    );
    expect(isCataloguedRelicItem('varkhul_forgebreaker')).toBe(true);
    expect(itemRelicIds(RELIQUARY_PAGES_BY_ID.professions_forgebreaker)).toEqual([
      'varkhul_forgebreaker',
    ]);
    expect(normalLootIds).not.toContain('varkhul_forgebreaker');
    expect(heroicLootIds).not.toContain('varkhul_forgebreaker');
  });

  it('the mob walk really reaches boss-summoned adds', () => {
    // Pins the summonAdds arm as REACHED so the walk cannot silently rot: the
    // arm yields no loot ids today (drowned_thrall has an empty loot table),
    // so the equality pins above would stay green if it stopped being walked.
    const bastionSpawns = DUNGEONS.sunken_bastion.spawns.map((s) => s.mobId);
    expect(bastionSpawns).not.toContain('drowned_thrall');
    expect(MOBS.vael_the_mistcaller.summonAdds?.mobId).toBe('drowned_thrall');
    expect(dungeonMobIds('sunken_bastion')).toContain('drowned_thrall');
  });

  it('the loot walk really reaches dungeon ground objects', () => {
    // Pins the ground-object arm as REACHED for the same reason: the wardstones
    // are quest items (never rare+), so the equality pins above cannot see this
    // arm stop contributing.
    const fromMobs = new Set(
      dungeonMobIds('nythraxis_boss_arena').flatMap((mobId) =>
        (MOBS[mobId]?.loot ?? []).map((entry) => entry.itemId),
      ),
    );
    expect(fromMobs.has('bastion_ward_stone')).toBe(false);
    expect(dungeonObjectItemIds('nythraxis_boss_arena')).toContain('bastion_ward_stone');
    // Premise guard: the derivation skips templateId rows on the stated
    // ground that portals never carry loot. Hold that premise for every live
    // dungeon object, so a future portal-with-loot reds here instead of
    // silently vanishing from the walk. Vacuity floor: at least one portal
    // row must exist for the sweep to be checking anything.
    const portalRows = Object.entries(DUNGEONS).flatMap(([dungeonId, dungeon]) =>
      (dungeon.objects ?? [])
        .filter((o) => o.templateId !== undefined)
        .map((o) => ({ dungeonId, o })),
    );
    expect(portalRows.length).toBeGreaterThanOrEqual(1);
    for (const { dungeonId, o } of portalRows) {
      expect(o.itemId, `${dungeonId} portal object carries loot the walk skips`).toBe('');
    }
  });

  it('the Drowned Temple page desc names both live loot sources', () => {
    // The page pools rare drops from BOTH temple bosses, so the blurb has to
    // name both; derived from the live MOBS names, never a copy of the string.
    const page = RELIQUARY_PAGES_BY_ID.conquerors_drowned_temple;
    expect(page.desc).toBeDefined();
    expect(page.desc).toContain(MOBS.choirmother_selthe.name);
    expect(page.desc).toContain(MOBS.tideglass_colossus.name);
    expect(page.desc).toContain(MOBS.ysolei.name);
  });

  it('page descs that cite a full live boss name stay pinned to it', () => {
    // Same staleness class the Drowned Temple reword fixed (a blurb crediting
    // yesterday's boss list), swept over every page whose desc carries a FULL
    // live mob name (the Drowned Temple pair has its own dedicated test
    // above). Pages using a short form (Olen, Morthen, Ysolei alone, Zulgar
    // alone, "Nythraxis" on the heroic page) are not pinnable against MOBS
    // and stay curated prose.
    const DESC_BOSSES: Record<string, string[]> = {
      // The Bastion rework's fog shades wear Vael's own name (the veil hides
      // him among them), so a desc naming him names them too.
      conquerors_sunken_bastion: ['gaoler_ossick', 'vael_the_mistcaller', 'vael_fog_shade'],
      conquerors_sunken_bastion_heroic: ['gaoler_ossick', 'vael_the_mistcaller', 'vael_fog_shade'],
      // The Drowned Temple heroic page names its first two bosses in full and
      // Ysolei by her short form.
      conquerors_drowned_temple_heroic: ['choirmother_selthe', 'tideglass_colossus'],
      conquerors_gravewyrm_sanctum: ['korzul_the_gravewyrm'],
      // The Gravewyrm Sanctum heroic page names all three bosses in full.
      conquerors_gravewyrm_sanctum_heroic: [
        'korgath_the_bound',
        'grand_necromancer_velkhar',
        'korzul_the_gravewyrm',
      ],
      // The Wildheart Basin pages name the Fanglord Beastmaster in full (and
      // Zulgar in full on the heroic page); "the Gorgebloom" is the lower-case
      // running form of "The Gorgebloom".
      conquerors_wildheart_basin: ['wildheart_beastmaster'],
      conquerors_wildheart_basin_heroic: ['wildheart_beastmaster', 'wildheart_high_priest'],
      conquerors_hollow_crypt_heroic: ['morthen'],
      conquerors_nythraxis: ['nythraxis_scourge_of_thornpeak'],
      conquerors_ignivar: ['ignivar_herald_of_the_last_flame'],
      conquerors_ignivar_heroic: ['ignivar_herald_of_the_last_flame'],
      conquerors_varkhul: ['varkhul_forgefather_of_the_last_flame'],
      conquerors_varkhul_heroic: ['varkhul_forgefather_of_the_last_flame'],
    };
    for (const [pageId, mobIds] of Object.entries(DESC_BOSSES)) {
      const page = RELIQUARY_PAGES_BY_ID[pageId];
      expect(page, pageId).toBeDefined();
      for (const mobId of mobIds) {
        expect(page.desc, `${pageId} desc names ${mobId}`).toContain(MOBS[mobId].name);
      }
    }
    // Completeness guard: the hand table IS the live set of (page, full-name)
    // pairs, derived here from every page desc against every live MOBS name,
    // so a future desc that starts naming a full boss must land in the table
    // (or the dedicated Drowned Temple test) instead of escaping the sweep.
    const derivedPairs: Record<string, string[]> = {};
    for (const page of RELIQUARY_PAGES) {
      if (!page.desc) continue;
      const named = Object.keys(MOBS)
        .filter((mobId) => page.desc!.includes(MOBS[mobId].name))
        .sort();
      if (named.length > 0) derivedPairs[page.id] = named;
    }
    const expected: Record<string, string[]> = {
      conquerors_drowned_temple: ['choirmother_selthe', 'tideglass_colossus', 'ysolei'],
      ...Object.fromEntries(
        Object.entries(DESC_BOSSES).map(([pageId, mobIds]) => [pageId, [...mobIds].sort()]),
      ),
    };
    expect(derivedPairs).toEqual(expected);
  });

  it('Hollow Crypt: rare+ equality plus four curated uncommon brand pieces', () => {
    // SUBSET regime with explicit inclusions: the entry dungeon's only rare+
    // drop is the gravewoven_bag, so the page adds the four uncommon Crypt
    // brand pieces as deliberate curation. Both halves pin against live loot.
    const page = RELIQUARY_PAGES_BY_ID.conquerors_hollow_crypt;
    const pageIds = itemRelicIds(page);
    const derived = dungeonRarePlusLootIds('hollow_crypt');
    // Literal: update when catalog content lands (snug vacuity floor).
    expect(derived.length).toBeGreaterThanOrEqual(1);
    // The rework's three new rare chase rows join the page with their painted
    // art (a relic cell needs committed dark-card art); until then they are
    // the only derived rare+ ids the page leaves out.
    const ART_PENDING_RARES = ['cantors_hymnal', 'rimeweb_fang', 'sextons_spadehaft'];
    for (const id of ART_PENDING_RARES) expect(derived, id).toContain(id);
    expect(pageIds.filter((id) => isRarePlus(id)).sort()).toEqual(
      derived.filter((id) => !ART_PENDING_RARES.includes(id)),
    );
    const CURATED_UNCOMMON = [
      'cryptbone_greaves',
      'cryptbone_helm',
      'cryptbone_pauldrons',
      'greyjaw_hide_boots',
    ];
    expect(pageIds.filter((id) => !isRarePlus(id)).sort()).toEqual([...CURATED_UNCOMMON].sort());
    // Every page id, curated uncommons included, is a real Crypt drop.
    const live = dungeonLootIdsAnyQuality('hollow_crypt');
    for (const id of pageIds) {
      expect(live.has(id), `${id} is not dropped in hollow_crypt`).toBe(true);
    }
  });
});

describe('Reliquary growth sweeps (new content must page or opt out)', () => {
  it('every dungeon whose mobs carry rare+ loot maps to a base-spoils page', () => {
    // Add a `dungeonId: 'rationale'` row here only when a dungeon's rare+
    // drops deliberately stay out of the museum. Empty since the Crucible
    // raid pages landed (the PRD obligations closeout); the mechanism stays
    // for the next deliberate opt-out.
    const EXCLUDED_DUNGEONS: Record<string, string> = {
      // Dev-gated only: its one drop is the essence quest's personal remnant (a quest item,
      // no spoils). The opt-out lifts with SMITH_HEART_PLAYABLE, so the raid's real loot
      // must page here the day it ships.
      ...(SMITH_HEART_PLAYABLE ? {} : { smith_heart: 'dev-gated raid, quest remnant only' }),
    };
    const pageByDungeon = new Map<string, string>();
    for (const page of RELIQUARY_PAGES) {
      const src = page.clearSource;
      // The base-spoils page ('normal' or 'any'), never the heroic-only page.
      if (src?.kind === 'dungeon' && src.difficulty !== 'heroic') {
        pageByDungeon.set(src.dungeonId, page.id);
      }
    }
    const withRarePlus = Object.keys(DUNGEONS).filter(
      (id) => dungeonRarePlusLootIds(id).length > 0,
    );
    // Contents-pin completeness: a dungeon with rare+ loot must sit under an
    // equality regime, EQUALITY_PAGES (exact pin), hollow_crypt's curated
    // subset test, or an explicit EXCLUDED_DUNGEONS opt-out; a NEW rare+
    // dungeon reds here until the curator picks one, so its page can never
    // pass on mere existence without a contents pin.
    expect([...withRarePlus].sort()).toEqual(
      [...Object.keys(EQUALITY_PAGES), 'hollow_crypt', ...Object.keys(EXCLUDED_DUNGEONS)].sort(),
    );
    for (const dungeonId of withRarePlus) {
      if (EXCLUDED_DUNGEONS[dungeonId] !== undefined) continue;
      expect(
        pageByDungeon.get(dungeonId),
        `dungeon ${dungeonId} has rare+ loot but no Reliquary page`,
      ).toBeDefined();
    }
  });

  it('every live delve has a page (clearSource delve linkage)', () => {
    const pageByDelve = new Map<string, string>();
    for (const page of RELIQUARY_PAGES) {
      const src = page.clearSource;
      if (src?.kind === 'delve') pageByDelve.set(src.delveId, page.id);
    }
    const delveIds = Object.keys(DELVES);
    // Literal: update when catalog content lands (snug vacuity floor).
    expect(delveIds.length).toBeGreaterThanOrEqual(2);
    for (const delveId of delveIds) {
      expect(pageByDelve.get(delveId), `delve ${delveId} has no Reliquary page`).toBeDefined();
    }
  });

  it('every worldBoss mob maps to a page (a new world boss must be paged)', () => {
    // Hand map on purpose: a world-boss page reads a deed_stat counter, not a
    // dungeon or delve clearSource, so the linkage cannot be derived from the
    // pages; a NEW worldBoss: true mob reds here until it is paged and mapped.
    const WORLD_BOSS_PAGES: Record<string, string> = {
      thunzharr_waking_peak: 'conquerors_thunzharr',
      balgath_cyclops: 'conquerors_balgath',
    };
    // A world boss whose EVERY drop is a tool, or the reins of a mount the Horizons
    // mount page already slots, has nothing a boss page would list (the token carve-out
    // above): Gourdlight Eve's Old Thatchgrin pays event currency, a cosmetic toy and
    // the Emberbristle Broom's reins, whose slot lives on horizons_mounts with his
    // boss hint. Keyed on the drops, not on any flag, so a boss that drops even one
    // piece of gear stays in the sweep, seasonal or not.
    const pagedMountReins = (itemId: string) => {
      const def = ITEMS[itemId];
      return (
        def?.kind === 'mount' && (RELIQUARY_HORIZON_MOUNTS as readonly string[]).includes(def.mount)
      );
    };
    const nothingToPage = (m: (typeof MOBS)[string]) =>
      m.loot.length > 0 &&
      m.loot.every(
        (e) =>
          e.itemId !== undefined && (isRedemptionTokenId(e.itemId) || pagedMountReins(e.itemId)),
      );
    expect(nothingToPage(MOBS.gourdlight_thatchgrin)).toBe(true);
    const bossIds = Object.values(MOBS)
      .filter((m) => m.worldBoss === true && !nothingToPage(m))
      .map((m) => m.id);
    // Keeps the worldBoss filter arm live (the repo's only world boss today).
    expect(bossIds).toContain('thunzharr_waking_peak');
    for (const bossId of bossIds) {
      const pageId = WORLD_BOSS_PAGES[bossId];
      expect(pageId, `world boss ${bossId} has no Reliquary page`).toBeDefined();
      expect(RELIQUARY_PAGES_BY_ID[pageId], pageId).toBeDefined();
    }
  });
});

/**
 * Can this craft ever proc a masterwork? Answered through craftBonusStatsFor,
 * the SAME gate the proc path consults in crafting.ts (the R1 arm included:
 * a masterwrought output never bakes a bonus, so a craft whose only
 * stat-bearing output is apex reads masterwork-incapable here exactly as it
 * is in play), over the craft's live recipes: a craft returns null everywhere
 * either because every output is slotless or statless (engineering's base
 * tools) OR because its only stat-bearing outputs are masterwrought and the
 * R1 arm suppresses them (engineering since phase 09's gyrelens_array; the
 * pin below holds that distinction). Shared by both masterwork pins below so
 * the two cannot derive eligibility differently.
 */
function craftIsGearCapable(craftId: string): boolean {
  return ALL_RECIPES.some((recipe) => {
    if (recipe.professionId !== craftId) return false;
    const def = ITEMS[recipe.resultItemId];
    if (!def) return false;
    return craftBonusStatsFor(def, recipe) !== null;
  });
}

describe('Reliquary Professions shelf (Phase 7)', () => {
  it('authors masterwork, field notes, specimens, and the personal Forgebreaker page', () => {
    expect(PROFESSION_PAGES.map((p) => p.id).sort()).toEqual(
      [
        'professions_crucible',
        'professions_field_notes',
        'professions_forgebreaker',
        'professions_masterwork',
        'professions_specimens',
      ].sort(),
    );
    for (const page of PROFESSION_PAGES) {
      expect(page.relics.length).toBeGreaterThan(0);
      expect(page.clearSource).toEqual({ kind: 'none' });
    }
  });

  it('masterwork page lists first + gear-craft lifetime marks only', () => {
    const page = RELIQUARY_PAGES_BY_ID.professions_masterwork;
    // Literal pin (not self-comparison of the content export).
    expect(markRelicIds(page)).toEqual([
      'masterwork:first',
      'masterwork:weaponcrafting',
      'masterwork:armorcrafting',
      'masterwork:tailoring',
      'masterwork:leatherworking',
      'masterwork:jewelcrafting',
      'masterwork:inscription',
      'masterwork:engineering',
    ]);
    expect(RELIQUARY_PROFESSION_MARKS.masterworkFirst).toBe('masterwork:first');
    // Craft suffixes must match live CRAFT_RING ids (call site uses professionId).
    const craftIds = new Set(CRAFT_RING.map((c) => c.id));
    for (const markId of RELIQUARY_PROFESSION_MARKS.masterworkByCraft) {
      const craftId = markId.slice('masterwork:'.length);
      expect(craftIds.has(craftId), markId).toBe(true);
    }
  });

  it('a masterwork craft is hinted iff it is gear-capable (derived, not ring membership)', () => {
    // Ring membership alone let masterwork:engineering ship an unearnable
    // hint. From phase 09 to masterwrought Phase 11o the reason was R1
    // suppression, not tool-only output (gyrelens_array is a stats-bearing
    // engineering craft that craftBonusStatsFor nulls as masterwrought);
    // the 11o copperlens_ocular then made the craft capable through the
    // same live gate, which is exactly the drift this arm exists to catch
    // in BOTH directions: a tool-only craft gaining a hint, and a craft
    // becoming gear-capable while its slot still sits pended (QA ruling
    // 2026-08-07; its un-pend condition fired 2026-08-25).
    const page = RELIQUARY_PAGES_BY_ID.professions_masterwork;
    const pendedMarks = new Set(SOURCE_PENDING_RULING.professions_masterwork);
    let gearCapableCount = 0;
    for (const markId of RELIQUARY_PROFESSION_MARKS.masterworkByCraft) {
      const craftId = markId.slice('masterwork:'.length);
      const gearCapable = craftIsGearCapable(craftId);
      if (gearCapable) gearCapableCount += 1;
      const relic = page.relics.find((r) => r.kind === 'mark' && r.markId === markId);
      expect(relic, markId).toBeDefined();
      const hinted = relic !== undefined && reliquaryRelicSource(page, relic).length > 0;
      expect(hinted, `${markId} hinted iff gear-capable`).toBe(gearCapable);
      expect(pendedMarks.has(markId), `${markId} pended iff NOT gear-capable`).toBe(!gearCapable);
    }
    // Liveness: the derivation is worthless if it calls everything
    // ineligible. All seven since masterwrought Phase 11o made engineering
    // gear-capable (copperlens_ocular).
    expect(gearCapableCount).toBe(7);
  });

  it('R1 still suppresses the apex def; engineering is capable through the 11o ocular alone', () => {
    // The phase 09 premise pin, re-derived at masterwrought Phase 11o:
    // gyrelens_array is a stats-bearing, slot-bearing engineering output and
    // the R1 arm (craftBonusStatsFor nulling masterwrought defs) still bakes
    // it nothing, so when Phase 12 moves suppression to the effect gate this
    // arm reds on the RIGHT line. The craft as a whole is gear-capable now,
    // and EXACTLY through the non-masterwrought ocular: pinning the full
    // capable-output set keeps the R1 arm's reach visible (a second capable
    // output, or the apex def slipping past suppression, both red here).
    const def = ITEMS.gyrelens_array;
    expect(def.stats).toBeDefined();
    expect(def.slot).toBe('offhand');
    expect(def.masterwrought).toBe(true);
    const recipe = ALL_RECIPES.find((r) => r.resultItemId === 'gyrelens_array');
    expect(recipe).toBeDefined();
    if (!recipe) return;
    expect(recipe.professionId).toBe('engineering');
    expect(craftBonusStatsFor(def, recipe)).toBeNull();
    expect(craftIsGearCapable('engineering')).toBe(true);
    const capableOutputs = ALL_RECIPES.filter((r) => {
      if (r.professionId !== 'engineering') return false;
      const out = ITEMS[r.resultItemId];
      return !!out && craftBonusStatsFor(out, r) !== null;
    }).map((r) => r.resultItemId);
    expect(capableOutputs).toEqual(['copperlens_ocular']);
  });

  it('every gear-capable craft owns a masterwork slot (derived FROM the recipes)', () => {
    // The blind spot this closes: the pin above walks masterworkByCraft, so it
    // can only judge crafts the hand list already names. A craft that BECOMES
    // gear-capable while absent from the list is invisible to it, and that is
    // exactly what shipped: jewelcrafting's trainer ladder made the craft
    // masterwork-capable, crafting.ts started writing masterwork:jewelcrafting,
    // and the gallery discarded every one of those marks because the list had
    // no row. Sweeping CRAFT_RING and deriving the eligible set from the live
    // recipes reds on the missing row instead of the missing hint.
    const derivedEligible = CRAFT_RING.map((craft) => craft.id)
      .filter((craftId) => craftIsGearCapable(craftId))
      .sort();
    const catalogued = RELIQUARY_PROFESSION_MARKS.masterworkByCraft.map((markId) =>
      markId.slice('masterwork:'.length),
    );
    const missing = derivedEligible.filter((craftId) => !catalogued.includes(craftId));
    expect(
      missing,
      `gear-capable crafts with no Reliquary masterwork slot: ${missing.join(', ')}`,
    ).toEqual([]);
    // Literal, so the derivation cannot go quietly vacuous: these are the
    // seven crafts whose recipes really produce stats-bearing equipment today
    // (inscription joined with the phase 06 tomes, its slotless scrolls
    // cannot masterwork; engineering joined at masterwrought Phase 11o with
    // the copperlens_ocular, its tools and R1-suppressed apex still bake
    // nothing).
    expect(derivedEligible).toEqual([
      'armorcrafting',
      'engineering',
      'inscription',
      'jewelcrafting',
      'leatherworking',
      'tailoring',
      'weaponcrafting',
    ]);
  });

  it('field notes reuse visited gather_event:* namespaces', () => {
    const page = RELIQUARY_PAGES_BY_ID.professions_field_notes;
    // Literal pin matches deed visit marks (col_pristine_vein etc.).
    expect(markRelicIds(page)).toEqual([
      'gather_event:pristine_vein',
      'gather_event:ancient_heartwood',
      'gather_event:moonlit_bloom',
      // masterwrought Phase 18 retired the farming phase's deliberate absence:
      // the farm-bed flavor now has its cell beside the three node siblings,
      // so the allowlist no longer documents a missing row here.
      'gather_event:golden_harvest',
      'gather_event:perfect_specimen',
    ]);
    expect([...RELIQUARY_PROFESSION_MARKS.fieldNotes]).toEqual(markRelicIds(page));
  });

  it('specimen page item ids all exist in ITEMS and match the curated export', () => {
    const page = RELIQUARY_PAGES_BY_ID.professions_specimens;
    // Literal pin (not only self-comparison of the content export). The two
    // rods sit AFTER the curated specimen export on purpose: they are the
    // angler's chase (crafted / Marks-bought tools), not signed field
    // specimens, so they are authored as explicit page entries rather than
    // joining RELIQUARY_PROFESSION_SPECIMEN_ITEMS.
    expect(itemRelicIds(page)).toEqual([
      'pristine_hide',
      'pristine_silk',
      'pristine_venom_gland',
      'prime_cut',
      'pristine_claw',
      'fine_thorium_ore',
      'fine_elderwood_log',
      'fine_sunpetal_herb',
      'glimmerfin_koi',
      'stormreel_fishing_rod',
      'tidewrought_fishing_rod',
      'clockreel_fishing_rod',
    ]);
    expect([
      ...RELIQUARY_PROFESSION_SPECIMEN_ITEMS,
      'stormreel_fishing_rod',
      'tidewrought_fishing_rod',
      'clockreel_fishing_rod',
    ]).toEqual(itemRelicIds(page));
    for (const id of itemRelicIds(page)) {
      expect(ITEMS[id], id).toBeDefined();
      expect(isCataloguedRelicItem(id)).toBe(true);
    }
    // The koi premise: the specimen row really is the live fishing jackpot id
    // (the rare catch every band table pays), not a re-spelled cousin.
    expect(FISHING_RARE_ID).toBe('glimmerfin_koi');
    expect((RELIQUARY_PROFESSION_SPECIMEN_ITEMS as readonly string[]).at(-1)).toBe(FISHING_RARE_ID);
  });

  it('all three rods are craftable; the two trainer rungs are on the Litany counter and only there', () => {
    // The rod slots' two doors, walked back to their live tables. Craft half:
    // both recipes output the rods under the engineering profession (the same
    // derivation the profession truth arm uses; this arm pins the recipe IDS
    // so a renamed recipe reds here first). Vendor half: both rods are
    // DELVE_SHOPS rows of the Drowned Litany board, whose keeper is
    // brother_halven_marsh, the authored vendor hint. The spec that planned
    // this page assumed the rods sat on BOTH delve boards; live content stocks
    // them on the Litany board ONLY, so the inverse arm below pins the
    // Collapsed Reliquary counter rod-free and the page authors no second
    // delve door (following the Marks-stock-only vendor idiom,
    // sister_nhalia_choir_plate precedent).
    //
    // Phase 11i added a THIRD rung, and it deliberately does NOT walk this
    // loop: the clockreel is craft-only, so the vendor half below would fail
    // on it truthfully. It gets its own arm underneath, which pins the
    // craft-only shape POSITIVELY rather than just leaving the rod out of the
    // list (a rod silently missing from a two-name literal is exactly how the
    // page comment went stale in the first place).
    const vendoredRodIds = ['stormreel_fishing_rod', 'tidewrought_fishing_rod'];
    for (const rodId of vendoredRodIds) {
      const recipes = ALL_RECIPES.filter((r) => r.resultItemId === rodId);
      expect(recipes.length, rodId).toBe(1);
      expect(recipes[0].id, rodId).toBe(`recipe_${rodId}`);
      expect(recipes[0].professionId, rodId).toBe('engineering');
      const litanyRow = DELVE_SHOPS.drowned_litany.find((e) => e.itemId === rodId);
      expect(litanyRow, `${rodId} on the Litany Marks counter`).toBeDefined();
      const collapsedRow = DELVE_SHOPS.collapsed_reliquary.find((e) => e.itemId === rodId);
      expect(collapsedRow, `${rodId} must not sit on the entry-delve counter`).toBeUndefined();
    }
    expect(DELVES.drowned_litany.boardNpcId).toBe('brother_halven_marsh');
    // Both slots answer craft + keeper, byte-stable in authored order.
    const page = RELIQUARY_PAGES_BY_ID.professions_specimens;
    for (const rodId of vendoredRodIds) {
      const relic = page.relics.find((r) => r.kind === 'item' && r.itemId === rodId);
      expect(relic, rodId).toBeDefined();
      expect(reliquaryRelicSource(page, relic!)).toEqual([
        { sourceKind: 'profession', sourceId: 'engineering' },
        { sourceKind: 'vendor', sourceId: 'brother_halven_marsh' },
      ]);
    }
  });

  it('the apex rod is craft-only: no counter stocks it, and the page says so', () => {
    // The Phase 11i rung. THREE independent facts, because the interesting
    // failure is a future content change quietly giving the rod a shop row and
    // leaving the one-hint page behind: (1) it really is engineering-crafted,
    // (2) NO delve counter stocks the finished rod, and (3) the authored hint
    // list is exactly the craft, with no vendor door invented for it.
    const rodId = 'clockreel_fishing_rod';
    const recipes = ALL_RECIPES.filter((r) => r.resultItemId === rodId);
    expect(recipes.length).toBe(1);
    expect(recipes[0].id).toBe(`recipe_${rodId}`);
    expect(recipes[0].professionId).toBe('engineering');
    for (const [delveId, rows] of Object.entries(DELVE_SHOPS)) {
      expect(
        rows.find((e) => e.itemId === rodId),
        `${rodId} must not be stocked on the ${delveId} counter`,
      ).toBeUndefined();
    }
    const page = RELIQUARY_PAGES_BY_ID.professions_specimens;
    const relic = page.relics.find((r) => r.kind === 'item' && r.itemId === rodId);
    expect(relic).toBeDefined();
    expect(reliquaryRelicSource(page, relic!)).toEqual([
      { sourceKind: 'profession', sourceId: 'engineering' },
    ]);
    // The schematic IS sold, and the page deliberately does not name that
    // counter (a vendor hint points at where the RELIC is bought). Pinning the
    // stock row here is what keeps the omission readable as a decision: if the
    // quartermaster ever stops carrying the pattern, this arm says so rather
    // than the page quietly meaning something else.
    const patternRow = HEROIC_VENDOR_STOCK.find(
      (e) => e.itemId === 'pattern_clockreel_fishing_rod',
    );
    expect(patternRow).toBeDefined();
  });

  it('every corpse-harvest specimen family has its slot on the specimen page', () => {
    // Bidirectional guard against concurrent-content drift: PR 2905 added the
    // claw family on the release side while this branch curated the page, and
    // the literal pin above alone could not red on the union. A new
    // HARVEST_COMPONENT_SPECIMENS family now fails here until its jackpot item
    // is added to RELIQUARY_PROFESSION_SPECIMEN_ITEMS.
    const specimenIds = new Set<string>(RELIQUARY_PROFESSION_SPECIMEN_ITEMS);
    for (const [family, itemId] of Object.entries(HARVEST_COMPONENT_SPECIMENS)) {
      expect(specimenIds.has(itemId), `harvest family '${family}' (${itemId})`).toBe(true);
    }
  });

  it('RELIQUARY_MARK_IDS is derived from pages and indexes mark pages', () => {
    expect(RELIQUARY_MARK_IDS.size).toBeGreaterThan(0);
    for (const markId of RELIQUARY_MARK_IDS) {
      expect(isCataloguedRelicMark(markId)).toBe(true);
      expect(RELIQUARY_MARK_TO_PAGES.get(markId)?.length).toBeGreaterThan(0);
    }
    // Unknown ids never land in the allowlist.
    expect(isCataloguedRelicMark('not_a_mark')).toBe(false);
    expect(isCataloguedRelicMark('masterwork:cooking')).toBe(false);
    expect(RELIQUARY_MARK_IDS.has('gather_event:pristine_vein')).toBe(true);
    expect(RELIQUARY_MARK_IDS.has('masterwork:first')).toBe(true);
  });
});

describe('Reliquary Horizons shelf (Phase 8)', () => {
  it('authors non-empty Horizons pages with only mount / skin / title relics', () => {
    // Phase 21 amendment: BOTH outside-completion pages joined this shelf as
    // ITEM pages (horizons is the one shelf whose shape pins tolerate a page
    // no one can finish; the conquerors capstone gate must never meet one), so
    // the three Phase 8 COLLECTION pages keep the mount / skin / title shape
    // and the flagged pages are exempted by their flag rather than by id.
    for (const page of HORIZON_PAGES) {
      expect(page.relics.length).toBeGreaterThan(0);
      expect(page.clearSource).toEqual({ kind: 'none' });
      if (page.excludeFromCompletion !== undefined) continue;
      for (const relic of page.relics) {
        expect(['mount', 'weapon_skin', 'title']).toContain(relic.kind);
      }
    }
    // The exemption stays snug: exactly the two flagged Horizons pages today,
    // each named with the reason that exempts it.
    expect(
      HORIZON_PAGES.filter((p) => p.excludeFromCompletion !== undefined).map((p) => [
        p.id,
        p.excludeFromCompletion,
      ]),
    ).toEqual([
      ['horizons_vault_of_ages', 'retired'],
      ['horizons_riftbound', 'personal'],
    ]);
  });

  it('mount page lists every live mount key exactly once (hand list = MOUNT_KEYS)', () => {
    const page = RELIQUARY_PAGES_BY_ID.horizons_mounts;
    const ids = page.relics.filter((r) => r.kind === 'mount').map((r) => r.mountId);
    expect(ids).toEqual([...RELIQUARY_HORIZON_MOUNTS]);
    expect([...ids].sort()).toEqual([...MOUNT_KEYS].sort());
    for (const id of ids) {
      expect(MOUNTS[id as keyof typeof MOUNTS], id).toBeDefined();
    }
    // No duplicate slots.
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('weapon skin page lists every obtainable Armory skin exactly once', () => {
    const page = RELIQUARY_PAGES_BY_ID.horizons_weapon_skins;
    const ids = page.relics.filter((r) => r.kind === 'weapon_skin').map((r) => r.skinId);
    expect(ids).toEqual([...RELIQUARY_HORIZON_WEAPON_SKINS]);
    // every skin but the Smith's Heart's while the raid is closed (obtainable nowhere yet,
    // so no row); they join the page the day SMITH_HEART_PLAYABLE flips
    expect(RESERVED_WEAPON_SKIN_IDS.length).toBeGreaterThan(0);
    const live = WEAPON_SKIN_LIST.filter(
      (s) => SMITH_HEART_PLAYABLE || !RESERVED_WEAPON_SKIN_IDS.includes(s.id),
    )
      .map((s) => s.id)
      .sort();
    expect([...ids].sort()).toEqual(live);
    for (const id of ids) {
      expect(WEAPON_SKINS[id], id).toBeDefined();
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('title page lists every non-hidden deed with a title reward and only those', () => {
    const page = RELIQUARY_PAGES_BY_ID.horizons_titles;
    const ids = page.relics.filter((r) => r.kind === 'title').map((r) => r.deedId);
    expect(ids).toEqual([...RELIQUARY_HORIZON_TITLES]);
    // Bidirectional: the hand list is exactly the live non-hidden title rewards, so a new
    // title deed must be added here and a hidden one can never silently re-enter.
    // ONE exclusion: col_reliquary_complete rewards a title but must stay OFF
    // the page, because its trigger is owned === total over the character
    // catalog; listing its own title would grow total by one the player
    // cannot own before the grant, deadlocking completion (the
    // non-terminating self-reference). The explicit arm below pins the
    // exclusion so a future hand-add reds a test, not just review.
    const liveTitles = DEED_ORDER.filter(
      (id) =>
        DEEDS[id].reward?.kind === 'title' && !DEEDS[id].hidden && id !== 'col_reliquary_complete',
    );
    expect([...ids].sort()).toEqual([...liveTitles].sort());
    // The exclusion arm, both premise halves: the deed really rewards a title
    // (so the filter above really is excluding a would-be member, not a
    // border or rewardless deed) AND the hand list does not carry it.
    expect(DEEDS.col_reliquary_complete.reward?.kind).toBe('title');
    expect(DEEDS.col_reliquary_complete.hidden).toBeFalsy();
    expect(RELIQUARY_HORIZON_TITLES).not.toContain('col_reliquary_complete');
    expect(ids).not.toContain('col_reliquary_complete');
    expect(DEEDS.feat_pumpkin_hunter.reward).toEqual({ kind: 'title', text: 'the Hollow' });
    expect(DEEDS.feat_pumpkin_hunter.feat).toBe(true);
    // Seasonal Feat titles page like every other non-hidden title (the locked rule).
    expect(ids).toContain('feat_pumpkin_hunter');
    for (const id of ids) {
      expect(DEEDS[id], id).toBeDefined();
      expect(DEEDS[id].reward?.kind).toBe('title');
      expect(DEEDS[id].hidden, id).toBeFalsy();
    }
    // Hidden deeds stay out of the Reliquary entirely (no masked slots); the Book of Deeds
    // is their home. Anchored on a real hidden title deed so the filter arm above is proven
    // live: this reds if hid_saul_footnote is re-listed OR loses its `hidden` flag.
    const hiddenTitles = DEED_ORDER.filter(
      (id) => DEEDS[id].reward?.kind === 'title' && DEEDS[id].hidden,
    );
    expect(hiddenTitles).toContain('hid_saul_footnote');
    for (const id of hiddenTitles) {
      expect(ids, id).not.toContain(id);
    }
    // Curator rank 5 stays border-only: this pins the REASON it can never
    // enter the title list above (the equality would catch the entry itself,
    // but only this reds if the deed's reward kind flips to a title).
    expect(DEEDS.col_reliquary_rank_5.reward?.kind).toBe('border');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('does not place mount reins as item relics on any page', () => {
    for (const page of RELIQUARY_PAGES) {
      for (const id of itemRelicIds(page)) {
        expect(isMountReinsId(id), `${page.id}:${id}`).toBe(false);
      }
    }
  });
});

describe('Reliquary vs character creation', () => {
  it('no class starter kit item is a catalogued relic', () => {
    // sim.addPlayer runs seedItemDiscovery for EVERY join, creation included,
    // and the seed walks all held items with {retro: true}: a catalogued
    // starter item would enter every brand-new character's Reliquary silently
    // (no toast, no clears, retro provenance) on day one. Starter kits and
    // the catalog must stay disjoint; a page that wants a starter id must
    // instead decide what creation-time credit should look like.
    const classIds = Object.keys(CLASSES);
    expect(classIds.length).toBeGreaterThan(0);
    // startOffhand is optional per class, so it has no per-class truthy guard;
    // this keeps the field name itself live (a rename would skip that arm).
    expect(Object.values(CLASSES).some((def) => def.startOffhand)).toBe(true);
    for (const classId of classIds) {
      const def = CLASSES[classId as keyof typeof CLASSES];
      // Field liveness: a ClassDef rename would otherwise turn this loop
      // vacuous (undefined ids skip the assertion).
      expect(def.startWeapon, `${classId} startWeapon`).toBeTruthy();
      expect(def.startChest, `${classId} startChest`).toBeTruthy();
      const kit = [
        def.startWeapon,
        def.startChest,
        ...(def.startOffhand ? [def.startOffhand] : []),
        ...def.startItems.map((s) => s.itemId),
      ];
      for (const itemId of kit) {
        expect(isCataloguedRelicItem(itemId), `${classId} starter ${itemId}`).toBe(false);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Source hints: the catalog's answer to "where do I get this?"
// ---------------------------------------------------------------------------

/** The id a relic slot carries, whatever its kind. */
function relicSlotId(relic: ReliquaryRelicDef): string {
  switch (relic.kind) {
    case 'item':
      return relic.itemId;
    case 'mark':
      return relic.markId;
    case 'mount':
      return relic.mountId;
    case 'weapon_skin':
      return relic.skinId;
    case 'title':
      return relic.deedId;
  }
}

const ZONE_IDS = new Set(ZONES.map((z) => z.id));
const PROFESSION_SOURCE_IDS = new Set<string>([
  ...Object.keys(GATHERING_PROFESSIONS),
  ...CRAFT_RING.map((c) => c.id),
]);
const ACTIVITY_SOURCE_IDS = new Set<string>(RELIQUARY_ACTIVITY_SOURCE_IDS);
const RIFT_RANK_SOURCE_IDS = new Set<string>(RELIQUARY_RIFT_RANK_SOURCE_IDS);

/**
 * Does an authored sourceId exist in the live table its kind names? The switch
 * is exhaustive with no default, so a new ReliquarySourceKind fails tsc here
 * until its id space is wired, rather than silently validating against nothing.
 *
 * Boss ids are checked by MOBS KEY MEMBERSHIP, never by rank flags: the catalog
 * credits mid-bosses (knight_commander_olen, choirmother_selthe,
 * korgath_the_bound, grand_necromancer_velkhar) that are elite without boss,
 * elite TRASH families (sanctum_boneguard, sanctum_drakonid), and named rares
 * (wildheart_beastmaster, ironvein_foreman, marrowlord_varkas), all of which a
 * flag check would wrongly reject. 'boss' is the mob-loot arm, not a rank claim.
 *
 * The three kinds with no engine table of their own answer against the pinned
 * id spaces the catalog exports (store, activity, rift rank), so a fabricated
 * id in those spaces is rejected the same way a fabricated mob id is.
 */
function sourceIdResolves(hint: ReliquarySourceHint): boolean {
  // Object.hasOwn, not a bare index: production's resolver arms are ownEntry
  // guarded (reliquary_labels), so a prototype-key sourceId ('constructor')
  // must be rejected here too or this helper would validate an id the module
  // it validates refuses to render.
  switch (hint.sourceKind) {
    case 'boss':
      return Object.hasOwn(MOBS, hint.sourceId);
    case 'vendor':
      return Object.hasOwn(NPCS, hint.sourceId);
    case 'zone':
      return ZONE_IDS.has(hint.sourceId);
    case 'profession':
      return PROFESSION_SOURCE_IDS.has(hint.sourceId);
    case 'deed':
      return Object.hasOwn(DEEDS, hint.sourceId);
    case 'delve':
      return Object.hasOwn(DELVES, hint.sourceId);
    case 'quest':
      return Object.hasOwn(QUESTS, hint.sourceId);
    case 'rift':
      return RIFT_RANK_SOURCE_IDS.has(hint.sourceId);
    case 'store':
      return hint.sourceId === RELIQUARY_STORE_SOURCE_ID;
    case 'activity':
      return ACTIVITY_SOURCE_IDS.has(hint.sourceId);
  }
}

/**
 * Mount key -> the ItemDef ids that OWN it (kind 'mount' with `mount` === the
 * key). A mount is never awarded directly: its reins item is, so every truth
 * pin on a mount slot has to translate the slot id before it can walk a live
 * award table. Built once from live ITEMS.
 */
const REINS_ITEMS_BY_MOUNT = (() => {
  const map = new Map<string, string[]>();
  for (const item of Object.values(ITEMS)) {
    if (item.kind !== 'mount' || item.mount === undefined) continue;
    map.set(item.mount, [...(map.get(item.mount) ?? []), item.id]);
  }
  return map;
})();

/** The one reins item id for a mount. Asserts uniqueness rather than picking
 *  the first: two ownership items for one mount would make every mount pin
 *  below silently answer about whichever happened to be defined first. */
function reinsItemIdForMount(mountId: string): string {
  const ids = REINS_ITEMS_BY_MOUNT.get(mountId) ?? [];
  expect(ids, `ownership reins item for mount ${mountId}`).toHaveLength(1);
  return ids[0];
}

/** The live award id behind a relic slot: a mount answers through its reins
 *  item, every other kind is its own id. */
function awardIdForSlot(relic: ReliquaryRelicDef, slotId: string): string {
  return relic.kind === 'mount' ? reinsItemIdForMount(slotId) : slotId;
}

/** Rift rank -> the reins table that rank's clear rolls
 *  (src/sim/rift/progression.ts). Keys typed against the live rank id space, so
 *  a new awarding rank fails tsc here until its table is wired. The mapping
 *  hand-mirrors an inline ternary in addRiftClearGearLoot; the behavioral pin
 *  that drives that production path per rank lives in
 *  tests/rift_rank_tuning.test.ts, which is what keeps this mirror honest. */
const RIFT_REINS_BY_RANK: Record<
  (typeof RELIQUARY_RIFT_RANK_SOURCE_IDS)[number],
  readonly string[]
> = {
  B: RIFT_GREEN_MOUNT_REINS,
  A: RIFT_BLUE_MOUNT_REINS,
  S: RIFT_EPIC_MOUNT_REINS,
};

/** NPC -> everything its counter really sells, reached the way the game reaches
 *  it: a delve's board NPC fronts that delve's DELVE_SHOPS counter, and a plain
 *  world NPC sells its own vendorItems. */
const STOCK_BY_NPC = (() => {
  const map = new Map<string, Set<string>>();
  const add = (npcId: string, itemId: string) => {
    const stock = map.get(npcId) ?? new Set<string>();
    stock.add(itemId);
    map.set(npcId, stock);
  };
  for (const [delveId, delve] of Object.entries(DELVES)) {
    for (const entry of DELVE_SHOPS[delveId] ?? []) add(delve.boardNpcId, entry.itemId);
  }
  for (const [npcId, npc] of Object.entries(NPCS)) {
    for (const itemId of npc.vendorItems ?? []) add(npcId, itemId);
  }
  return map;
})();

/** Delve id -> every item id that delve can award: its chest function over
 *  every tier / class / bountiful arm / chance script, plus its Marks counter.
 *  This is the whole meaning of a 'delve' hint, so the truth pin and the
 *  competing-route sweep both read it. */
const DELVE_AWARDABLE_IDS = new Map<string, Set<string>>(
  Object.entries(CHEST_FN_BY_DELVE).map(([delveId, { chest }]) => {
    const ids = reachableChestItemIds(chest);
    for (const entry of DELVE_SHOPS[delveId] ?? []) ids.add(entry.itemId);
    return [delveId, ids];
  }),
);

/**
 * Activity id -> the exact trophies its write site awards. Literal on the two
 * mark ids because they ARE literals at the write sites (src/sim/interaction.ts
 * writes gather_event:perfect_specimen; src/sim/professions/crafting.ts writes
 * masterwork:first), and derived from live HARVEST_COMPONENT_SPECIMENS for the
 * item half, so a new harvest family joins the corpse-harvest answer on its own.
 */
const ACTIVITY_AWARDS: Readonly<Record<string, readonly string[]>> = {
  corpse_harvest: ['gather_event:perfect_specimen', ...Object.values(HARVEST_COMPONENT_SPECIMENS)],
  masterwork_craft: ['masterwork:first'],
  // Derived from the live array: addRiftProgressionLoot mints one
  // class-matched band per winner of a ranked rift's first-clear race, and
  // horizons_riftbound is the page that catalogs them. The claim that
  // createRiftGearInstance covers exactly this array is NOT free here (the
  // mint literals live in shellForClass); the mint-site arm in the Rift page
  // describe pins it over every class.
  rift_first_clear: RIFT_GEAR_ITEM_IDS,
  // Derived from the live piece list: treasure_vault.ts payOne rolls one piece
  // (at the tier the map buys, each tier discovering its piece through
  // ItemDef.relicOf) when an entrant opens a hoard's reward chest.
  buried_hoard: [...HOARD_BASE_ITEM_IDS, ...VAULT_MATERIAL_POOL],
  referral_cards: ['reins_referral_raptor', 'reins_wobbles_slime'],
  // src/sim/guild_quartermaster.ts grants the guild's reins, its account-wide blade and its four
  // account-wide elemental arms
  lantern_hall_quartermaster: [
    'reins_lantern_hall_destrier',
    'lantern_hall_sword',
    'hearthbrand_sword',
    'squallcrest_sword',
    'rimelight_staff',
    'duskwick_staff',
  ],
  // Derived from the live PvP row of the Weekly Vault over every class
  // (weeklyLootPool('pvp'), which a PvP-row choice rolls on open and
  // claimWeeklyReward grants): Warfare Season 2, the Vanguard Gallery's stock.
  weekly_vault_pvp: [...new Set(ALL_CLASSES.flatMap((cls) => weeklyLootPool('pvp', cls)))],
};

/**
 * Every live award-route table the acknowledgment sweep walks, inverted to
 * item/slot -> routes. Module scope on purpose: the sweep, its per-family
 * negative proofs, and the pending-mounts inverse sweep all read the SAME
 * maps, so none of the three can drift onto a private notion of "route".
 */
const ROUTE_MAPS = (() => {
  const lootMobsByItem = new Map<string, string[]>();
  for (const [mobId, mob] of Object.entries(MOBS)) {
    for (const row of mob.loot ?? []) {
      // Money-only loot rows carry no itemId.
      if (typeof row.itemId !== 'string') continue;
      lootMobsByItem.set(row.itemId, [...(lootMobsByItem.get(row.itemId) ?? []), mobId]);
    }
  }
  const heroicMobsByItem = new Map<string, string[]>();
  for (const [mobId, rows] of Object.entries(HEROIC_BOSS_LOOT)) {
    for (const row of rows) {
      if (typeof row.itemId !== 'string') continue;
      heroicMobsByItem.set(row.itemId, [...(heroicMobsByItem.get(row.itemId) ?? []), mobId]);
    }
  }
  const vendorsByItem = new Map<string, string[]>();
  for (const [delveId, delve] of Object.entries(DELVES)) {
    for (const entry of DELVE_SHOPS[delveId] ?? []) {
      vendorsByItem.set(entry.itemId, [
        ...(vendorsByItem.get(entry.itemId) ?? []),
        delve.boardNpcId,
      ]);
    }
  }
  for (const [npcId, npc] of Object.entries(NPCS)) {
    for (const itemId of npc.vendorItems ?? []) {
      vendorsByItem.set(itemId, [...(vendorsByItem.get(itemId) ?? []), npcId]);
    }
  }
  const questsByItem = new Map<string, { questId: string; killTargets: string[] }[]>();
  for (const [questId, quest] of Object.entries(QUESTS)) {
    const rewards = Object.values(quest.itemRewards ?? {});
    const killTargets = (quest.objectives ?? [])
      .filter((o) => o.type === 'kill')
      .map((o) => o.targetMobId);
    for (const itemId of rewards) {
      if (typeof itemId !== 'string') continue;
      questsByItem.set(itemId, [...(questsByItem.get(itemId) ?? []), { questId, killTargets }]);
    }
  }
  const recipesByItem = new Map<string, { id: string; professionId: string }[]>();
  for (const recipe of ALL_RECIPES) {
    recipesByItem.set(recipe.resultItemId, [
      ...(recipesByItem.get(recipe.resultItemId) ?? []),
      { id: recipe.id, professionId: recipe.professionId },
    ]);
  }
  // Delve CHESTS, separate from the shop counters already in vendorsByItem:
  // the chest is the route the 'delve' kind was added to be able to name.
  const chestDelvesByItem = new Map<string, string[]>();
  for (const [delveId, { chest }] of Object.entries(CHEST_FN_BY_DELVE)) {
    for (const itemId of reachableChestItemIds(chest)) {
      chestDelvesByItem.set(itemId, [...(chestDelvesByItem.get(itemId) ?? []), delveId]);
    }
  }
  // A delve's board NPC fronts that delve, so naming the delve names its
  // counter too. Unexercised today (both Collapsed Reliquary rows carry their
  // vendor hint explicitly as well); it is here so a delve-only authoring
  // stays honest instead of reddening on its own shop.
  const delvesByBoardNpc = new Map<string, string[]>();
  for (const [delveId, delve] of Object.entries(DELVES)) {
    delvesByBoardNpc.set(delve.boardNpcId, [
      ...(delvesByBoardNpc.get(delve.boardNpcId) ?? []),
      delveId,
    ]);
  }
  // The Rift MOUNT ladder, by rank: the one rift route that is a route.
  const riftRanksByItem = new Map<string, string[]>();
  for (const [rank, reins] of Object.entries(RIFT_REINS_BY_RANK)) {
    for (const itemId of reins) {
      riftRanksByItem.set(itemId, [...(riftRanksByItem.get(itemId) ?? []), rank]);
    }
  }
  // The account storefront: one route, every live Armory skin.
  // the store sells every skin but the earned ones (WeaponSkinDef.earnedFrom)
  const storeSkinIds = new Set<string>(
    Object.values(WEAPON_SKINS)
      .filter((skin) => !skin.earnedFrom)
      .map((skin) => skin.id),
  );
  // The activity write sites, inverted to slot -> activities.
  const activitiesBySlot = new Map<string, string[]>();
  for (const [activityId, slotIds] of Object.entries(ACTIVITY_AWARDS)) {
    for (const slotId of slotIds) {
      activitiesBySlot.set(slotId, [...(activitiesBySlot.get(slotId) ?? []), activityId]);
    }
  }
  return {
    lootMobsByItem,
    heroicMobsByItem,
    vendorsByItem,
    questsByItem,
    recipesByItem,
    chestDelvesByItem,
    delvesByBoardNpc,
    riftRanksByItem,
    storeSkinIds,
    activitiesBySlot,
  };
})();

type RouteFamily =
  | 'mob'
  | 'heroic'
  | 'vendor'
  | 'quest'
  | 'recipe'
  | 'delveChest'
  | 'riftReins'
  | 'store'
  | 'activity';

/**
 * Walk every comparable live route for ONE slot against a hint list. Pure over
 * ROUTE_MAPS, which is what lets the negative proofs hand it a doctored hint
 * list and watch each family actually fail: the main sweep alone could have a
 * family whose acknowledgment check rotted to always-true and never know.
 */
function judgeSlotRoutes(
  relicKind: ReliquaryRelicDef['kind'],
  slotId: string,
  awardId: string,
  hints: readonly ReliquarySourceHint[],
): { counts: Record<RouteFamily, number>; unacknowledged: string[] } {
  const counts: Record<RouteFamily, number> = {
    mob: 0,
    heroic: 0,
    vendor: 0,
    quest: 0,
    recipe: 0,
    delveChest: 0,
    riftReins: 0,
    store: 0,
    activity: 0,
  };
  const unacknowledged: string[] = [];
  const names = (kind: ReliquarySourceHint['sourceKind'], id: string): boolean =>
    hints.some((h) => h.sourceKind === kind && h.sourceId === id);
  const judge = (family: RouteFamily, routeKey: string, acknowledged: boolean): void => {
    counts[family] += 1;
    if (!acknowledged) unacknowledged.push(routeKey);
  };
  for (const mobId of ROUTE_MAPS.lootMobsByItem.get(awardId) ?? []) {
    judge('mob', `mob:${mobId}`, names('boss', mobId));
  }
  for (const mobId of ROUTE_MAPS.heroicMobsByItem.get(awardId) ?? []) {
    judge('heroic', `heroic:${mobId}`, names('boss', mobId));
  }
  for (const npcId of ROUTE_MAPS.vendorsByItem.get(awardId) ?? []) {
    judge(
      'vendor',
      `vendor:${npcId}`,
      names('vendor', npcId) ||
        (ROUTE_MAPS.delvesByBoardNpc.get(npcId) ?? []).some((delveId) => names('delve', delveId)),
    );
  }
  for (const q of ROUTE_MAPS.questsByItem.get(awardId) ?? []) {
    // Two acknowledged shapes: naming the quest outright, or naming a mob the
    // quest's own kill objective targets (same door, said the other way).
    judge(
      'quest',
      `quest:${q.questId}`,
      names('quest', q.questId) || q.killTargets.some((mobId) => names('boss', mobId)),
    );
  }
  for (const r of ROUTE_MAPS.recipesByItem.get(awardId) ?? []) {
    // A crafted relic credited to its own crafting profession is the one
    // acknowledged recipe shape. Any other hint kind leaves the recipe a
    // competing door.
    judge('recipe', `recipe:${r.id}`, names('profession', r.professionId));
  }
  for (const delveId of ROUTE_MAPS.chestDelvesByItem.get(awardId) ?? []) {
    judge('delveChest', `delveChest:${delveId}`, names('delve', delveId));
  }
  for (const rank of ROUTE_MAPS.riftRanksByItem.get(awardId) ?? []) {
    judge('riftReins', `riftReins:${rank}`, names('rift', rank));
  }
  if (
    (relicKind === 'weapon_skin' && ROUTE_MAPS.storeSkinIds.has(slotId)) ||
    (relicKind === 'mount' && slotId === 'nightwing_chimera')
  ) {
    judge('store', `store:${RELIQUARY_STORE_SOURCE_ID}`, names('store', RELIQUARY_STORE_SOURCE_ID));
  }
  for (const activityId of ROUTE_MAPS.activitiesBySlot.get(slotId) ?? []) {
    judge('activity', `activity:${activityId}`, names('activity', activityId));
  }
  return { counts, unacknowledged };
}

/** Every (page, relic) slot in table order, the shape most checks below walk. */
const RELIC_SLOTS = RELIQUARY_PAGES.flatMap((page) =>
  page.relics.map((relic) => ({ page, relic, slotId: relicSlotId(relic) })),
);

/**
 * Relic SLOTS content does not name one source for, keyed by page so the
 * exemption is per (page, relic) rather than per id. That scoping is
 * load-bearing: several ids sit on two pages, and a bare id key would let one
 * hinted on its boss page but bare on its set page (or the reverse) escape the
 * coverage sweep on the strength of the other page's authoring.
 *
 * Every row is a deliberate, evidenced exclusion awaiting a MAINTAINER RULING,
 * never an authoring gap: authoring any of them would mean inventing an answer
 * the content does not support. The bidirectional pin below holds this table
 * exactly equal to the un-hinted set, so a ruling that lands must delete its
 * row here in the same change.
 */
const SOURCE_PENDING_RULING: Readonly<Record<string, readonly string[]>> = {
  // The two gaps are CONTENT gaps, not vocabulary gaps: no live table awards
  // any of them, so there is no door to name. Every other slot the catalog
  // used to leave pending turned out to be a several-doors slot rather than a
  // no-answer slot, and Phase 13b authored all of them (a relic lists every
  // comparable route it really has).
  //
  // drakemaw_raptor LEFT this list on 2026-08-25: the reins now ride the
  // Mirefen world boss's table (content/zone2.ts, the "dedicated world boss"
  // the 2026-08-04 owner call held them back for), so its Horizons slot names
  // that door (MOUNT_SOURCES in content/reliquary.ts).
  // The annual and referral tank placeholders have no new source; their
  // saved reins remain valid. Chimaera and Wobbles now fill those reward slots.
  // lanternback_troll: DEVELOPER_MOUNTS, dev-grant only, deliberately absent
  // from vendors, quests, mob loot, heroic loot, and the rift reins pools (see
  // the def comments in content/mounts.ts).
  // avian_strider left this list when the Rift Watch quartermaster's Champion
  // row gave it a route (content/faction_vendors.ts), and drakemaw_raptor when
  // Balgath's table did (MOUNT_SOURCES hints both).
  // quarryheart_charger: the Smith's Heart meta deed's mount; its hint names that deed, a
  // hidden deed until SMITH_HEART_PLAYABLE flips, so the hint and this exemption swap then.
  horizons_mounts: [
    'lanternback_troll',
    'referral_tank',
    'terrorspark_groundshaker',
    ...(SMITH_HEART_PLAYABLE ? [] : ['quarryheart_charger']),
  ],
  // masterwork:engineering rode here as unearnable (QA ruling 2026-08-07,
  // R1 suppression on the craft's only stats-bearing output) until
  // masterwrought Phase 11o (2026-08-25) shipped copperlens_ocular, a
  // stats-bearing NON-masterwrought engineering offhand: craftIsGearCapable
  // flipped through the live gate rather than through the Phase 12
  // suppression move the old note predicted, the three pins moved together
  // (the gearCapableCount liveness literal, the R1-premise arm, this pended
  // row), and the slot is hinted like its six siblings. Nothing professions-
  // side is pending any more.
};

/**
 * The difficulty-aware boss-route standard: a dungeon page that names a
 * difficulty must find the credited drop on THAT difficulty's table (a
 * normal-page relic that only drops on heroic, or vice versa, is a wrong
 * credit even though the union would pass it); non-dungeon pages and
 * difficulty-less or 'any' pages span both tables by design.
 */
function bossRouteSatisfies(
  difficulty: 'normal' | 'heroic' | 'any' | undefined,
  fromLoot: boolean,
  fromHeroic: boolean,
): boolean {
  if (difficulty === 'heroic') return fromHeroic;
  if (difficulty === 'normal') return fromLoot;
  return fromLoot || fromHeroic;
}

/** The zone sweep's shape gate, named so its trip-wire is provable: a zone
 *  hint is checkable only beside at least one boss hint (zero bosses says
 *  nothing checkable), and only as a SINGLE zone (two zones beside one camp
 *  walk would leave one of them unverifiable). Phase 21 loosened the boss half
 *  from EXACTLY one to AT LEAST one: the Spoils page's shared drops name two
 *  rares plus their one shared zone, a shape the view already renders by
 *  design (one line per boss plus the zone line; the two-bosses-one-zone pin
 *  in tests/reliquary_view.test.ts owns that rendering), and the sweep below
 *  checks EVERY hinted boss's camps against the one zone either way. */
function zoneHintShapeOk(bossCount: number, zoneCount: number): boolean {
  return bossCount >= 1 && zoneCount === 1;
}

/**
 * A boss hint on a MARK slot claims the mob's KILL CREDIT writes the mark: no
 * loot row can carry a mark id, so the loot walk the item arm uses says
 * nothing here. The one live pairing is the rare-slain family, and its write
 * site is literal (onMobKillCreditForDeeds writes `slain:<templateId>` for
 * every RARE_SLAIN_TEMPLATES member), so the claim is true iff the mark id
 * embeds exactly the hinted template and that template is in the live set.
 * Any other mark with a boss hint has no derivation and fails.
 */
function markBossHintSatisfies(markId: string, mobId: string): boolean {
  return markId === `slain:${mobId}` && RARE_SLAIN_TEMPLATES.has(mobId);
}

/** `pageId:slotId` keys, the shape the sweeps below test membership against. */
const PENDING_KEYS = new Set<string>(
  Object.entries(SOURCE_PENDING_RULING).flatMap(([pageId, ids]) =>
    ids.map((id) => `${pageId}:${id}`),
  ),
);

function slotKey(pageId: string, slotId: string): string {
  return `${pageId}:${slotId}`;
}

/** Distinct resolved sources per page. Literal and COMPLETE (all 28 pages), so
 *  partial authoring cannot pass: a page that loses half its hints reds here
 *  even while every surviving hint still validates. Update deliberately with
 *  the authoring, the same regime as the totals pins above. */
const EXPECTED_DISTINCT_SOURCES: Record<string, number> = {
  // Four since every Crypt boss's blue roll joined the page (2026-10-08).
  conquerors_hollow_crypt: 4,
  // The Hollow Crypt rework: four bosses pay the heroic page.
  conquerors_hollow_crypt_heroic: 4,
  // Four since the Gaol Turnkey's blue roll joined the page (2026-10-08).
  conquerors_sunken_bastion: 4,
  conquerors_sunken_bastion_heroic: 4,
  // Four since the Mere Hydra's blue roll joined the page (2026-10-08).
  conquerors_drowned_temple: 4,
  conquerors_drowned_temple_heroic: 4,
  // NINE since Masterwrought phase 11l: the trophy recipe route added
  // fromProfession('leatherworking') beside the quiver's korzul hint.
  conquerors_gravewyrm_sanctum: 9,
  // The Gravewyrm Sanctum rework: all three bosses pay the heroic page.
  conquerors_gravewyrm_sanctum_heroic: 3,
  // The Wildheart Basin rework: the Gorgebloom's staff joins the normal page;
  // all three bosses pay the heroic page.
  conquerors_wildheart_basin: 3,
  conquerors_wildheart_basin_heroic: 3,
  conquerors_nythraxis: 1,
  conquerors_nythraxis_heroic: 1,
  // The Crucible raid pages: each room's one boss drops every relic, so all
  // four ride a page default, the conquerors_nythraxis shape.
  conquerors_ignivar: 1,
  conquerors_ignivar_heroic: 1,
  conquerors_varkhul: 1,
  conquerors_varkhul_heroic: 1,
  conquerors_thunzharr: 1,
  // One door: everything on his page comes off the boss himself.
  conquerors_balgath: 1,
  conquerors_collapsed_reliquary: 2,
  conquerors_drowned_litany: 2,
  conquerors_set_deathlord: 4,
  conquerors_set_wyrmshadow: 3,
  conquerors_set_necromancers: 4,
  conquerors_set_crownforged: 2,
  conquerors_set_nighttalon: 2,
  conquerors_set_soulflame: 2,
  conquerors_set_stormcallers: 2,
  // Roots' Bramblehide: three since the family moved off the raid boss onto
  // the three Wildheart Basin bosses (2026-10-08).
  conquerors_set_bramblehide: 3,
  // 8 = activity (masterworkFirst) + the seven gear-capable craft
  // professions (engineering hinted since masterwrought Phase 11o un-pended
  // it; the count read 7 while its mark rode SOURCE_PENDING_RULING
  // un-hinted).
  professions_masterwork: 8,
  // 5 = corpse_harvest (perfect_specimen) + the three node-working gathering
  // professions + farming, whose golden-harvest cell landed at masterwrought
  // Phase 18.
  professions_field_notes: 5,
  // 8 = corpse_harvest + the four gathering professions with a jackpot slot
  // (mining, logging, herbalism, fishing) + the rods' engineering craft and
  // their Litany board keeper (Phase 21) + buried_hoard, whose reward chest
  // pays the five corpse-harvest specimens.
  professions_specimens: 8,
  professions_crucible: 3,
  professions_forgebreaker: 1,
  // 13 = the four heroic bosses + the raid + Marla + rift A/B/S + the Mirefen
  // world boss, whose reins joined his table, + the Rift Watch quartermaster
  // (the Viridian Valestrider's Champion reins, content/faction_vendors.ts) +
  // the WOC Store's annual membership Chimaera reward; the one pending-ruling
  // absence resolves to nothing.
  // plus the referral-card reward activity, plus Lantern Hall's quartermaster (the guild's
  // horse, sold for Lantern Seals)
  horizons_mounts: 17,
  // the account storefront, plus Lantern Hall's quartermaster for the guild's earned blade
  horizons_weapon_skins: 2,
  // Every title relic's source is its own deed, so the count tracks the page
  // rows: 36 + the four Phase 18 completion-ladder titles + the Grandmaster
  // Jewelcrafting and Inscription titles + the farming Harvestmaster + the
  // Crucible raid's flawless title + the three faction standing Champion
  // titles + the Clue Scroll Treasure Hunter title + the Drowned Temple lore
  // guide's Witness of the Choir.
  horizons_titles: 64, // +3 Lantern Hall's quartermaster titles
  // 29 = 27 distinct rift mobs across the ten rare multi-hints (eight theme
  // bosses + both citadel bosses + 17 trash carriers), plus the B and S rank
  // doors. The rift_first_clear activity left with the bands.
  conquerors_the_rift: 30,
  // The one reward-chest activity door, on all 32 pieces.
  conquerors_buried_hoards: 1,
  // The one first-clear activity door, on all three bands (Phase 21).
  horizons_riftbound: 1,
  // 24 = the 19 rares plus the 5 zones they camp across (vale, marsh, peaks,
  // hollow, drakelands).
  conquerors_rares_of_the_realm: 24,
  // 19 = the 14 rares that drop a rare+ item (the five no-drop templates
  // contribute nothing here), their 4 camp zones (no drakelands: the
  // broodlord is marks-only), and gutripper_shiv's q_drogmar door. (The
  // Masterwrought phase 11l leatherworking door on cragmaw_huntcord was
  // withdrawn in the phase's third fix round: the pelt recipe now makes
  // wildgrove_cinch, a Ridge Stalker trash drop no page catalogs, not Old
  // Cragmaw's own chase belt.)
  conquerors_spoils_of_the_realm: 19,
  // The two honor quartermasters, on every slot of both pages (Phase 21).
  conquerors_warfare_gallery: 2,
  conquerors_warfare_armory: 2,
  // Warfare Season 2: both quartermasters plus the Weekly Vault's PvP row.
  conquerors_vanguard_gallery: 3,
  // The retired vault is deliberately sourceless (excludeFromCompletion:
  // retired relics have no door to name), so it resolves to zero sources.
  horizons_vault_of_ages: 0,
};

/** Pages whose relics provably come from more than one source, so a page-level
 *  default could never be right for them. Named literally (not derived from the
 *  authoring) so under-authoring one of them cannot quietly pass. */
const KNOWN_MULTI_SOURCE_PAGES = [
  // The dungeons whose relics span two or more of their own bosses.
  'conquerors_hollow_crypt_heroic',
  'conquerors_sunken_bastion',
  'conquerors_drowned_temple',
  'conquerors_gravewyrm_sanctum',
  'conquerors_wildheart_basin',
  // All SEVEN set pages: members are gathered from across the world, which is
  // the point of a set page (raid, world boss, Sanctum mid-bosses, and for
  // deathlord / necromancers an open-world rare).
  'conquerors_set_deathlord',
  'conquerors_set_wyrmshadow',
  'conquerors_set_necromancers',
  'conquerors_set_crownforged',
  'conquerors_set_nighttalon',
  'conquerors_set_soulflame',
  'conquerors_set_stormcallers',
  // Both delve pages: every relic sits on the delve's own chest, the board
  // NPC's Marks counter, or (for the Collapsed Reliquary pair) both at once.
  'conquerors_collapsed_reliquary',
  'conquerors_drowned_litany',
  // Professions pages span the professions they cover, plus the corpse-harvest
  // and masterwork activities for the slots no profession owns.
  'professions_masterwork',
  'professions_field_notes',
  'professions_specimens',
  // Horizons titles: one deed per title. Mounts: several heroic bosses and
  // three rift ranks plus Marla. Weapon skins: the account storefront for the 29 store skins
  // and Lantern Hall's quartermaster for the guild's earned blade.
  'horizons_titles',
  'horizons_mounts',
  'horizons_weapon_skins',
  // The Rift page spans every themed environment's mobs plus two rank doors:
  // the widest conquerors page there is. (Its first-clear activity door left
  // with the bands; horizons_riftbound is single-source and pinned at 1 in
  // EXPECTED_DISTINCT_SOURCES instead.)
  'conquerors_the_rift',
  // The realm-rare pair (Phase 21): each spans the named rares of five (marks)
  // or four (spoils) zones, which is the point of a realm-wide page.
  'conquerors_rares_of_the_realm',
  'conquerors_spoils_of_the_realm',
  // The Warfare pair (Phase 21): one canonical honor stock behind TWO
  // counters (the arena and Highwatch quartermasters), so a single page
  // default could only ever name half the doors.
  'conquerors_warfare_gallery',
  'conquerors_warfare_armory',
];

/** `sourceKind:sourceId`, the stable comparison key for one hint. */
function hintKey(hint: ReliquarySourceHint): string {
  return `${hint.sourceKind}:${hint.sourceId}`;
}

/** One relic's whole answer as a stable, order-independent key, so two
 *  authorings of the same relic can be compared as SETS of doors rather than
 *  as arrays whose order is presentation. */
function hintListKey(hints: readonly ReliquarySourceHint[]): string {
  return [...hints.map(hintKey)].sort().join(' + ');
}

function resolvedSourcesFor(pageId: string): ReliquarySourceHint[] {
  const page = RELIQUARY_PAGES_BY_ID[pageId];
  // Every hint of every relic: a relic that names three doors contributes all
  // three, so a page's distinct-source count reflects the doors it really
  // shows, not the number of relics that carry any hint at all.
  return page.relics.flatMap((relic) => [...reliquaryRelicSource(page, relic)]);
}

function distinctSourceKeys(pageId: string): Set<string> {
  return new Set(resolvedSourcesFor(pageId).map(hintKey));
}

describe('Reliquary source hints resolve against live content', () => {
  it('every authored sourceId exists in the live table its kind names', () => {
    const offenders: string[] = [];
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (!sourceIdResolves(hint)) offenders.push(`${page.id}:${slotId} -> ${hintKey(hint)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('sourceIdResolves accepts live ids and rejects fabricated ones, per kind', () => {
    // Every arm exercised in both directions, so none can rot into a vacuous
    // `true`.
    const live: ReliquarySourceHint[] = [
      { sourceKind: 'boss', sourceId: 'korzul_the_gravewyrm' },
      { sourceKind: 'vendor', sourceId: 'brother_halven_marsh' },
      { sourceKind: 'zone', sourceId: ZONES[0].id },
      { sourceKind: 'profession', sourceId: 'mining' },
      { sourceKind: 'profession', sourceId: 'weaponcrafting' },
      { sourceKind: 'deed', sourceId: 'col_seven_regalia' },
      { sourceKind: 'delve', sourceId: 'drowned_litany' },
      { sourceKind: 'quest', sourceId: 'q_gravewyrm' },
      { sourceKind: 'rift', sourceId: 'S' },
      { sourceKind: 'store', sourceId: RELIQUARY_STORE_SOURCE_ID },
      { sourceKind: 'activity', sourceId: 'corpse_harvest' },
    ];
    for (const hint of live) {
      expect(sourceIdResolves(hint), hintKey(hint)).toBe(true);
    }
    const fabricated: ReliquarySourceHint[] = [
      { sourceKind: 'boss', sourceId: 'not_a_mob' },
      { sourceKind: 'vendor', sourceId: 'not_an_npc' },
      { sourceKind: 'zone', sourceId: 'not_a_zone' },
      { sourceKind: 'profession', sourceId: 'not_a_profession' },
      { sourceKind: 'deed', sourceId: 'not_a_deed' },
      { sourceKind: 'delve', sourceId: 'not_a_delve' },
      { sourceKind: 'quest', sourceId: 'not_a_quest' },
      { sourceKind: 'rift', sourceId: 'not_a_rank' },
      { sourceKind: 'store', sourceId: 'not_a_storefront' },
      { sourceKind: 'activity', sourceId: 'not_an_activity' },
    ];
    for (const hint of fabricated) {
      expect(sourceIdResolves(hint), hintKey(hint)).toBe(false);
    }
    // C is a REAL rift rank whose clear rolls no mount at all, so it is
    // fabricated for this vocabulary even though the ladder knows the letter.
    expect(sourceIdResolves({ sourceKind: 'rift', sourceId: 'C' })).toBe(false);
    // Cross-kind guard: a real id from the WRONG table must still be rejected,
    // so the arms cannot be answering from one shared pool.
    expect(sourceIdResolves({ sourceKind: 'boss', sourceId: 'brother_halven_marsh' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'vendor', sourceId: 'korzul_the_gravewyrm' })).toBe(
      false,
    );
    expect(sourceIdResolves({ sourceKind: 'deed', sourceId: 'mining' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'delve', sourceId: 'gravewyrm_sanctum' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'quest', sourceId: 'drowned_litany' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'rift', sourceId: 'q_gravewyrm' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'store', sourceId: 'stablemaster_marla' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'activity', sourceId: 'mining' })).toBe(false);
    // Prototype-key guard: the hasOwn arms exist for exactly this. A bare
    // index would find Object.prototype.constructor on every Record table
    // and validate an id production's ownEntry ladder refuses to render.
    expect(sourceIdResolves({ sourceKind: 'boss', sourceId: 'constructor' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'vendor', sourceId: 'constructor' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'deed', sourceId: 'constructor' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'delve', sourceId: 'constructor' })).toBe(false);
    expect(sourceIdResolves({ sourceKind: 'quest', sourceId: 'constructor' })).toBe(false);
  });

  it('every boss hint names a mob whose live loot really carries the relic', () => {
    // Existence is not truth: MOBS[sourceId] merely proves the id is a real
    // mob, which a plausible-but-wrong boss would also satisfy. This walks the
    // RESOLVED hints (inherited page defaults included, so the sourceDefault
    // pages are covered too) back to the live loot row that has to justify
    // them, through both award paths: the normal MobTemplate.loot table and the
    // separate HEROIC_BOSS_LOOT table the heroic pages are built from.
    //
    // EVERY hint on a multi-door relic is walked independently: naming three
    // bosses is three claims, and one wrong boss among three is exactly as
    // wrong as one wrong boss alone. Mount slots walk their REINS item instead
    // of the mount key, because reins are what a boss table can drop.
    const offenders: string[] = [];
    let checked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      if (relic.kind !== 'item' && relic.kind !== 'mark' && relic.kind !== 'mount') continue;
      const awardId = awardIdForSlot(relic, slotId);
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (hint.sourceKind !== 'boss') continue;
        checked += 1;
        // MARK slots take the kill-credit derivation (see the helper): loot
        // rows never carry a mark id, so the loot walk below would call every
        // honest slain hint a lie and every wrong-rare hint indistinguishable.
        if (relic.kind === 'mark') {
          if (!markBossHintSatisfies(slotId, hint.sourceId)) {
            offenders.push(
              `${page.id}:${slotId} credits ${hint.sourceId}, whose kill never writes it`,
            );
          }
          continue;
        }
        const fromLoot = (MOBS[hint.sourceId]?.loot ?? []).some((e) => e.itemId === awardId);
        const heroic = HEROIC_BOSS_LOOT[hint.sourceId as keyof typeof HEROIC_BOSS_LOOT] ?? [];
        const fromHeroic = heroic.some((e) => e.itemId === awardId);
        const clear = page.clearSource;
        const difficulty = clear?.kind === 'dungeon' ? clear.difficulty : undefined;
        if (!bossRouteSatisfies(difficulty, fromLoot, fromHeroic)) {
          offenders.push(`${page.id}:${slotId} credits ${hint.sourceId}, which never drops it`);
        }
      }
    }
    expect(offenders).toEqual([]);
    // Vacuity floor: the sweep is worthless if it walked nothing. Literal,
    // matching the authored boss coverage (Phase 21: +28 rift-mob claims on
    // the ten themed rares, then +19 slain-mark claims and +33 Spoils claims,
    // 29 single-rare drops plus the two shared drops' two rares each); update
    // deliberately with the authoring, same regime as the totals pins above.
    expect(checked).toBeGreaterThanOrEqual(239);
    // The mark arm specifically (the slain family), so the kill-credit
    // derivation cannot rot into a skip that leaves every mark boss hint
    // unpinned while the total above still clears on item slots alone.
    const markBossHints = RELIC_SLOTS.filter(({ relic }) => relic.kind === 'mark').flatMap(
      ({ page, relic }) => reliquaryRelicSource(page, relic).filter((h) => h.sourceKind === 'boss'),
    );
    expect(markBossHints.length).toBeGreaterThanOrEqual(19);
    // The mount arm specifically, so the reins translation cannot rot into a
    // no-op that leaves every mount boss hint unpinned while the total above
    // still clears on the item slots alone.
    const mountBossHints = RELIC_SLOTS.filter(({ relic }) => relic.kind === 'mount').flatMap(
      ({ page, relic }) => reliquaryRelicSource(page, relic).filter((h) => h.sourceKind === 'boss'),
    );
    expect(mountBossHints.length).toBeGreaterThanOrEqual(10);
  });

  it('bossRouteSatisfies rejects a wrong-difficulty credit per arm', () => {
    // No live slot currently fails strict-while-passing-union (zero items sit
    // on both tables), so the data-driven walk above cannot prove the
    // tightening. These synthetic cases pin the predicate itself: one
    // negative per typed difficulty, the positives, and the union arms.
    expect(bossRouteSatisfies('normal', false, true)).toBe(false);
    expect(bossRouteSatisfies('heroic', true, false)).toBe(false);
    expect(bossRouteSatisfies('normal', true, false)).toBe(true);
    expect(bossRouteSatisfies('heroic', false, true)).toBe(true);
    expect(bossRouteSatisfies('any', true, false)).toBe(true);
    expect(bossRouteSatisfies(undefined, false, true)).toBe(true);
    expect(bossRouteSatisfies(undefined, false, false)).toBe(false);
  });

  it('markBossHintSatisfies rejects the wrong rare and a non-rare kill (doctored misses)', () => {
    // Live data never trips the mark arm (every authored slain hint names its
    // own template), so these synthetics are what keep the derivation honest:
    // a shifted hint (real rare, wrong mark) and a template outside
    // RARE_SLAIN_TEMPLATES (its kill credit writes no mark at all) must both
    // fail, and the true pairing must pass.
    expect(markBossHintSatisfies('slain:mogger', 'mogger')).toBe(true);
    expect(markBossHintSatisfies('slain:mogger', 'grix_the_tunnelking')).toBe(false);
    // forest_wolf is a live mob whose kill credit writes no slain mark.
    expect(MOBS.forest_wolf).toBeDefined();
    expect(RARE_SLAIN_TEMPLATES.has('forest_wolf')).toBe(false);
    expect(markBossHintSatisfies('slain:forest_wolf', 'forest_wolf')).toBe(false);
    // A non-slain mark with a boss hint has no derivation and fails closed.
    expect(markBossHintSatisfies('masterwork:first', 'mogger')).toBe(false);
  });

  it('every vendor hint names an NPC whose live stock really sells the relic', () => {
    // Same truth standard on the vendor arm, over STOCK_BY_NPC: a delve's board
    // NPC fronts that delve's DELVE_SHOPS counter, and a plain world NPC sells
    // its own vendorItems (which is how Marla's reins_valorsteed is reached).
    // Mount slots resolve through their reins item for the same reason as the
    // boss arm: a counter stocks reins, never a mount key.
    const offenders: string[] = [];
    let checked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      if (relic.kind !== 'item' && relic.kind !== 'mark' && relic.kind !== 'mount') continue;
      const awardId = awardIdForSlot(relic, slotId);
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (hint.sourceKind !== 'vendor') continue;
        checked += 1;
        if (!STOCK_BY_NPC.get(hint.sourceId)?.has(awardId)) {
          offenders.push(`${page.id}:${slotId} credits ${hint.sourceId}, whose stock lacks it`);
        }
      }
    }
    expect(offenders).toEqual([]);
    // Vacuity floor: two Drowned Litany Marks-stock rares, two Collapsed
    // Reliquary rares off Brother Halven's counter, the Valorsteed reins off
    // Marla's, the two rods off the Litany board keeper, and the 47 Warfare
    // slots naming both quartermasters (94 claims). Update deliberately with
    // the authoring.
    expect(checked).toBeGreaterThanOrEqual(101);
    // Premise guard for the NPCS half specifically: without it every vendor
    // hint could still pass on delve stock alone while Marla's arm sat dead.
    expect(STOCK_BY_NPC.get('stablemaster_marla')?.has('reins_valorsteed')).toBe(true);
  });

  it('every gathering profession hint names the profession that really awards it', () => {
    // The third truth pin, matching the boss and vendor arms above. Membership
    // in GATHERING_PROFESSIONS only proves the id is a real profession, which a
    // SWAPPED pair (pristine_vein credited to herbalism, moonlit_bloom to
    // mining) satisfies just as well. This derives the answer instead, walking
    // each authored row back to the live tables the source comments name.
    //
    // Field notes: gatherRareEventFlavor maps the node type to the flavor, and
    // NODE_HARVEST_TABLE maps that same node type to the profession that works
    // it. Specimens: MATERIAL_GRADES maps a base material to its fine grade,
    // and NODE_MATERIAL_TABLE says which node type yields that base material.
    // CRAFTED relics (the two Sanctum combo pieces) derive from ALL_RECIPES
    // instead: the profession that can make an item is the one its recipe
    // names. Nothing below restates the authoring; every map is built from live
    // data.
    const nodeTypes = Object.keys(NODE_HARVEST_TABLE) as (keyof typeof NODE_HARVEST_TABLE)[];
    const expectedBySlotId = new Map<string, string>();
    const conflicts: string[] = [];
    const remember = (slotId: string, professionId: string) => {
      const prior = expectedBySlotId.get(slotId);
      if (prior !== undefined && prior !== professionId) {
        conflicts.push(`${slotId} derives both ${prior} and ${professionId}`);
      }
      expectedBySlotId.set(slotId, professionId);
    };
    for (const nodeType of nodeTypes) {
      const professionId = NODE_HARVEST_TABLE[nodeType].professionId;
      remember(`gather_event:${gatherRareEventFlavor(nodeType)}`, professionId);
      for (const zoneRow of Object.values(NODE_MATERIAL_TABLE[nodeType])) {
        const fineItemId = MATERIAL_GRADES[zoneRow.itemId]?.fineItemId;
        if (fineItemId !== undefined) remember(fineItemId, professionId);
      }
    }
    // The fishing arm (Phase 21): fishing is the one gathering profession with
    // NO world nodes, so no fine_* grade exists for it and the koi cannot ride
    // the MATERIAL_GRADES derivation above. Its live award table is
    // FISHING_TABLES_BY_BAND (professions/fishing.ts draws every catch from
    // it), so every id those cells can pay derives 'fishing'.
    for (const bandTables of FISHING_TABLES_BY_BAND) {
      for (const rows of Object.values(bandTables)) {
        for (const row of rows) {
          if (row.itemId !== null) remember(row.itemId, 'fishing');
        }
      }
    }
    // The farming arm (masterwrought Phase 18): farm beds are deliberately
    // never gather nodes, so the 'crop' rare-event source has NO
    // NODE_HARVEST_TABLE row and the node loop above structurally cannot
    // reach the golden harvest. Derive it from what is live anyway:
    // gatherRareEventFlavor maps 'crop' to the flavor, and farming is the one
    // gathering profession that works no node type and is not the fishing arm
    // above, so it is the only honest answer for a source with no node. A
    // SWAP still fails, which is the whole point of this test: crediting the
    // golden harvest to mining reds because mining's own flavor derives from
    // its node row.
    const nodeProfessions = new Set<string>(
      nodeTypes.map((t) => NODE_HARVEST_TABLE[t].professionId),
    );
    const nodelessProfessions = Object.keys(GATHERING_PROFESSIONS).filter(
      (id) => !nodeProfessions.has(id) && id !== 'fishing',
    );
    expect(nodelessProfessions).toEqual(['farming']);
    remember(`gather_event:${gatherRareEventFlavor('crop')}`, nodelessProfessions[0]);
    // A slot deriving two professions would make the comparison below
    // meaningless, so it fails here rather than silently picking the last one.
    expect(conflicts).toEqual([]);
    // Premise guard: the derivation really reached all three families and
    // every node type, so a table that stopped contributing cannot leave this
    // test quietly comparing nothing.
    expect(nodeTypes.length).toBe(3);
    expect(expectedBySlotId.get('gather_event:golden_harvest')).toBe('farming');
    expect(expectedBySlotId.get('gather_event:pristine_vein')).toBeDefined();
    expect(expectedBySlotId.get('fine_thorium_ore')).toBeDefined();
    expect(expectedBySlotId.get('glimmerfin_koi')).toBe('fishing');

    // The crafted half, from the live recipe table. A slot can have several
    // recipes, so this is a SET: any profession that really makes the item is
    // an honest answer for it.
    const craftableBySlotId = new Map<string, Set<string>>();
    for (const recipe of ALL_RECIPES) {
      const professions = craftableBySlotId.get(recipe.resultItemId) ?? new Set<string>();
      professions.add(recipe.professionId);
      craftableBySlotId.set(recipe.resultItemId, professions);
    }
    // Premise guard: the crafted arm really reaches the two catalogued combo
    // pieces, so a renamed resultItemId reds here rather than turning the arm
    // into a silent "no live table derives a profession" for both.
    expect(craftableBySlotId.get('boundstone_helm')).toBeDefined();
    expect(craftableBySlotId.get('gravewyrm_gauntlets')).toBeDefined();

    const offenders: string[] = [];
    let checked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (hint.sourceKind !== 'profession') continue;
        // masterwork:<craft> rows are DERIVED from the mark id itself, so they
        // cannot disagree with their own source by construction; the craftById
        // test below is their pin. Everything else must be derivable here, and
        // an unknown slot is an offender rather than a skip, so a new
        // profession-hinted relic cannot escape this sweep by being unlisted.
        if (slotId.startsWith('masterwork:')) continue;
        checked += 1;
        const gathered = expectedBySlotId.get(slotId);
        const crafted = craftableBySlotId.get(slotId);
        if (gathered === undefined && crafted === undefined) {
          offenders.push(`${page.id}:${slotId} has no live table deriving a profession`);
        } else if (gathered !== hint.sourceId && !crafted?.has(hint.sourceId)) {
          const live = [gathered, ...(crafted ?? [])].filter((id) => id !== undefined).join('/');
          offenders.push(`${page.id}:${slotId} credits ${hint.sourceId}, live tables say ${live}`);
        }
      }
    }
    expect(offenders).toEqual([]);
    // Vacuity floor: four field-note marks (the golden harvest joined at
    // masterwrought Phase 18), three fine-material jackpots, the two crafted
    // Sanctum combo pieces, the fishing koi, and the two engineering-crafted
    // rods (Phase 21).
    expect(checked).toBeGreaterThanOrEqual(12);
  });

  it('every catalogued relic with a live recipe names that craft as a door (the reverse pass)', () => {
    // The sweep above validates every AUTHORED profession hint against the
    // live tables but skips a relic that carries none, so a craftable relic
    // shipped without its craft door stayed green (docs/design/reliquary.md:
    // an uncollected silhouette lists EVERY real way to get it). This pass
    // runs the other direction (the 11l QA): every catalogued slot with a
    // recipe must carry a profession hint naming a craft that really makes
    // it. Masterwork marks are derived rows and are skipped as above.
    const craftableBySlotId = new Map<string, Set<string>>();
    for (const recipe of ALL_RECIPES) {
      const professions = craftableBySlotId.get(recipe.resultItemId) ?? new Set<string>();
      professions.add(recipe.professionId);
      craftableBySlotId.set(recipe.resultItemId, professions);
    }
    const craftable = new Set<string>();
    const missing: string[] = [];
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      if (slotId.startsWith('masterwork:')) continue;
      const crafts = craftableBySlotId.get(slotId);
      if (!crafts) continue;
      craftable.add(slotId);
      const doors = reliquaryRelicSource(page, relic)
        .filter((h) => h.sourceKind === 'profession')
        .map((h) => h.sourceId);
      if (!doors.some((id) => crafts.has(id))) missing.push(`${page.id}:${slotId}`);
    }
    expect(missing).toEqual([]);
    // The craftable catalogued slots, exactly (the two Sanctum combo pieces,
    // the Masterwrought phase 11l quiver door, and the three engineering
    // rods), so an emptied recipe table or a renamed resultItemId cannot pass
    // this pass by checking nothing.
    expect([...craftable].sort()).toEqual([
      'boundstone_helm',
      'clockreel_fishing_rod',
      'crucible_agi_leather_chest',
      'crucible_agi_leather_feet',
      'crucible_agi_leather_waist',
      'crucible_caster_cloth_chest',
      'crucible_caster_cloth_feet',
      'crucible_caster_cloth_waist',
      'crucible_caster_leather_chest',
      'crucible_caster_leather_feet',
      'crucible_caster_leather_waist',
      'crucible_caster_mail_chest',
      'crucible_caster_mail_feet',
      'crucible_caster_mail_waist',
      'crucible_healer_cloth_chest',
      'crucible_healer_cloth_feet',
      'crucible_healer_cloth_waist',
      'crucible_healer_leather_chest',
      'crucible_healer_leather_feet',
      'crucible_healer_leather_waist',
      'crucible_healer_mail_chest',
      'crucible_healer_mail_feet',
      'crucible_healer_mail_waist',
      'crucible_str_leather_chest',
      'crucible_str_leather_feet',
      'crucible_str_leather_waist',
      'crucible_str_mail_chest',
      'crucible_str_mail_feet',
      'crucible_str_mail_waist',
      'crucible_tank_leather_chest',
      'crucible_tank_leather_feet',
      'crucible_tank_leather_waist',
      'crucible_tank_mail_chest',
      'crucible_tank_mail_feet',
      'crucible_tank_mail_waist',
      'gravewyrm_bone_quiver',
      'gravewyrm_gauntlets',
      'stormreel_fishing_rod',
      'tidewrought_fishing_rod',
      'varkhul_forgebreaker',
    ]);
  });

  it('authored craft professions resolve through the live craftById lookup', () => {
    // The gathering ids are covered by the GATHERING_PROFESSIONS half of the
    // set above; this walks the craft half through the real accessor the call
    // sites use, which throws rather than answering undefined on a bad id.
    const crafts = new Set(
      RELIC_SLOTS.flatMap(({ page, relic }) => [...reliquaryRelicSource(page, relic)])
        .filter((h) => h.sourceKind === 'profession')
        .map((h) => h.sourceId)
        .filter((id) => !(id in GATHERING_PROFESSIONS)),
    );
    // Vacuity floor: the five gear-capable crafts on the masterwork page (the
    // two crafted Sanctum relics name two of those same five; engineering is
    // pended, see the gear-capability pin).
    expect(crafts.size).toBeGreaterThanOrEqual(5);
    for (const craftId of crafts) {
      expect(() => craftById(craftId), craftId).not.toThrow();
      expect(craftById(craftId).id, craftId).toBe(craftId);
    }
  });

  it('every delve hint names a delve that can really award the relic', () => {
    // Same truth standard as boss and vendor, on the arm that made the chests
    // sayable. "Awardable from that delve" is enumerated BEHAVIORALLY, not
    // read off a table: the chest function is driven over every loot tier,
    // every class, both bountiful arms and both rng branches (the same
    // enumeration the page-equality tests use), plus the delve's Marks counter.
    // A delve hint on an item no chest or counter of that delve can produce is
    // exactly the wrong-door error the pin exists to catch.
    const offenders: string[] = [];
    let checked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      const awardId = awardIdForSlot(relic, slotId);
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (hint.sourceKind !== 'delve') continue;
        checked += 1;
        if (!DELVE_AWARDABLE_IDS.get(hint.sourceId)?.has(awardId)) {
          offenders.push(
            `${page.id}:${slotId} credits delve ${hint.sourceId}, which never gives it`,
          );
        }
      }
    }
    expect(offenders).toEqual([]);
    // Vacuity floor: two Collapsed Reliquary rares plus the six Drowned Litany
    // Rite-chest slots.
    expect(checked).toBeGreaterThanOrEqual(8);
    // Premise guard: both delves really enumerate a non-trivial award set, so a
    // chest function that started returning nothing would red here rather than
    // leaving the sweep above comparing against an empty set it can never fail.
    // Literal per-delve floors, measured (the CHEST_FN_BY_DELVE floors are for
    // the RARE+ page derivation and are far looser than these full sets).
    const AWARDABLE_FLOORS: Record<string, number> = {
      collapsed_reliquary: 9,
      drowned_litany: 29,
    };
    expect(Object.keys(AWARDABLE_FLOORS).sort()).toEqual(Object.keys(DELVES).sort());
    for (const [delveId, floor] of Object.entries(AWARDABLE_FLOORS)) {
      expect(DELVE_AWARDABLE_IDS.get(delveId)?.size ?? 0, delveId).toBeGreaterThanOrEqual(floor);
    }
  });

  it('every rift hint names the rank that really pays the relic (reins, pool epics, S rolls)', () => {
    // Rank is the claim, so rank is what gets checked: a B hint on a blue-tier
    // mount is a real rank and a real mount and still the wrong door, because
    // ranks do not inherit each other's tiers (one mount roll per clear, for
    // that rank's table only). Mount slots resolve through their ownership
    // reins, which is the id the ladder actually pushes onto the corpse.
    //
    // ITEM slots landed with the Rift page (Phase 21) and make two different
    // rank claims: a B hint says the item sits in the rift-signature seed of
    // riftHeroicClearPool (B is the MINIMUM rank whose clear pays from that
    // pool; addRiftClearGearLoot's guaranteed epic draw), and an S hint says
    // the item is one of the S-only independent legendary rolls
    // (RIFT_LEGENDARY_ITEM_IDS, rolled per id on an S clear alone). Any other
    // rank letter on an item names a tier that pays no aimable item.
    const offenders: string[] = [];
    let mountChecked = 0;
    let itemChecked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (hint.sourceKind !== 'rift') continue;
        if (relic.kind === 'mount') {
          mountChecked += 1;
          const rank = hint.sourceId as keyof typeof RIFT_REINS_BY_RANK;
          const table = RIFT_REINS_BY_RANK[rank];
          expect(table, `rift rank ${hint.sourceId}`).toBeDefined();
          if (!table?.includes(reinsItemIdForMount(slotId))) {
            offenders.push(`${page.id}:${slotId} credits rift rank ${rank}, whose reins lack it`);
          }
          continue;
        }
        if (relic.kind === 'item') {
          itemChecked += 1;
          if (hint.sourceId === 'B') {
            // Seed membership is the authored claim; pool membership is the
            // behavioral half (the derived pool really pays the id).
            if (!(RIFT_EPIC_ITEM_IDS as readonly string[]).includes(slotId)) {
              offenders.push(`${page.id}:${slotId} credits rift rank B outside the epic seed`);
            }
            if (!riftHeroicClearPool().includes(slotId)) {
              offenders.push(`${page.id}:${slotId} credits rift rank B, whose pool lacks it`);
            }
          } else if (hint.sourceId === 'S') {
            if (!(RIFT_LEGENDARY_ITEM_IDS as readonly string[]).includes(slotId)) {
              offenders.push(
                `${page.id}:${slotId} credits rift rank S outside the legendary rolls`,
              );
            }
          } else {
            offenders.push(
              `${page.id}:${slotId} credits rift rank ${hint.sourceId}, which pays no aimable item`,
            );
          }
          continue;
        }
        offenders.push(`${page.id}:${slotId} is a ${relic.kind} slot with a rift hint`);
      }
    }
    expect(offenders).toEqual([]);
    // Vacuity floors per arm: two green reins, two blue, two epic on the
    // mount side; four pool epics plus two legendaries on the Rift page.
    expect(mountChecked).toBeGreaterThanOrEqual(6);
    expect(itemChecked).toBeGreaterThanOrEqual(6);
    // Premise guard: the three tables are distinct and non-empty, so a
    // collapsed ladder cannot make every rank answer true for every mount.
    const tables = Object.values(RIFT_REINS_BY_RANK);
    expect(tables.every((t) => t.length > 0)).toBe(true);
    expect(new Set(tables.flatMap((t) => [...t])).size).toBe(
      tables.reduce((sum, t) => sum + t.length, 0),
    );
    // The tier split behind the two item claims, in both directions so the
    // negative cannot rot vacuous: the S-only legendaries are NEVER in the
    // B/A/S guaranteed pool (an S clear rolls them separately), while the
    // whole epic seed IS (the positive control on the same accessor).
    for (const epicId of RIFT_EPIC_ITEM_IDS) {
      expect(riftHeroicClearPool(), epicId).toContain(epicId);
    }
    for (const legendaryId of RIFT_LEGENDARY_ITEM_IDS) {
      expect(riftHeroicClearPool(), legendaryId).not.toContain(legendaryId);
    }
    // Literal, for the same reason as the storefront id: the rank letters are
    // both the authored sourceIds and the keys this pin indexes by, so only a
    // literal catches a wholesale rename of the rank space.
    expect([...RELIQUARY_RIFT_RANK_SOURCE_IDS]).toEqual(['B', 'A', 'S']);
    expect([...RELIQUARY_ACTIVITY_SOURCE_IDS]).toEqual([
      'corpse_harvest',
      'masterwork_craft',
      'rift_first_clear',
      'buried_hoard',
      'referral_cards',
      'lantern_hall_quartermaster',
      'weekly_vault_pvp',
    ]);
  });

  it('every quest hint names a quest whose live itemRewards include the relic', () => {
    // The quest arm's truth standard. A quest is only a door if it HANDS OVER
    // the relic: q_riding_lessons is the cautionary case (it gates Riding and
    // awards no item at all), which is why the Valorsteed names Marla instead.
    const offenders: string[] = [];
    let checked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      const awardId = awardIdForSlot(relic, slotId);
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (hint.sourceKind !== 'quest') continue;
        checked += 1;
        const rewards = Object.values(QUESTS[hint.sourceId]?.itemRewards ?? {});
        if (!rewards.includes(awardId)) {
          offenders.push(`${page.id}:${slotId} credits ${hint.sourceId}, which never awards it`);
        }
      }
    }
    expect(offenders).toEqual([]);
    // Vacuity floor: wyrmcult_grand_robe's q_gravewyrm mage reward plus
    // gutripper_shiv's q_drogmar rogue reward (Spoils, Phase 21).
    expect(checked).toBeGreaterThanOrEqual(2);
    // The negative premise this arm is calibrated against: q_riding_lessons is
    // a live quest that awards NO item, so a quest hint there would fail above.
    expect(QUESTS.q_riding_lessons).toBeDefined();
    expect(Object.values(QUESTS.q_riding_lessons.itemRewards ?? {})).toEqual([]);
  });

  it('every store hint names a live Armory skin or the annual membership mount', () => {
    // Store cosmetics are live WEAPON_SKINS ids. The annual membership's
    // fixed tank reins are the sole paid mount-item exception.
    const offenders: string[] = [];
    let checked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (hint.sourceKind !== 'store') continue;
        checked += 1;
        if (relic.kind === 'mount' && slotId === 'nightwing_chimera') {
          expect(ITEMS.reins_nightwing_chimera).toMatchObject({
            kind: 'mount',
            mount: slotId,
            soulbound: true,
          });
        } else if (relic.kind !== 'weapon_skin') {
          // Other mount skins are account cosmetics, never mount-item relics.
          offenders.push(`${page.id}:${slotId} is a ${relic.kind} slot with a store hint`);
        } else if (!Object.hasOwn(WEAPON_SKINS, slotId)) {
          offenders.push(`${page.id}:${slotId} is not a live Armory skin`);
        }
        if (hint.sourceId !== RELIQUARY_STORE_SOURCE_ID) {
          offenders.push(`${page.id}:${slotId} names storefront ${hint.sourceId}`);
        }
      }
    }
    expect(offenders).toEqual([]);
    // Vacuity floor: all 29 skins inherit the page default.
    expect(checked).toBeGreaterThanOrEqual(29);
    // Literal, not a self-comparison: every check above compares the authored
    // id against the same exported constant, so renaming the constant would
    // move both sides and pass. The id is the label key stem the client
    // re-localizes from, so a rename is a deliberate act with i18n work behind
    // it, and it reds here first.
    expect(RELIQUARY_STORE_SOURCE_ID).toBe('woc_store');
  });

  it('every activity hint names the write site that really awards the relic', () => {
    // Activities have no engine table to index, so the pin is the write site
    // itself: src/sim/interaction.ts awards gather_event:perfect_specimen plus
    // the HARVEST_COMPONENT_SPECIMENS jackpots on a corpse harvest,
    // src/sim/professions/crafting.ts writes masterwork:first on the first
    // lifetime masterwork proc, and src/sim/rift/progression.ts
    // addRiftProgressionLoot mints the Riftbound bands for a ranked rift's
    // first-clear winners. Both directions are pinned, so an activity that
    // stopped awarding a slot (or a slot that quietly joined one) reds.
    const bySlotKind = new Map<string, string[]>();
    let checked = 0;
    const offenders: string[] = [];
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      for (const hint of reliquaryRelicSource(page, relic)) {
        if (hint.sourceKind !== 'activity') continue;
        checked += 1;
        if (!ACTIVITY_SOURCE_IDS.has(hint.sourceId)) {
          offenders.push(`${page.id}:${slotId} names unknown activity ${hint.sourceId}`);
          continue;
        }
        const key = `${hint.sourceId}:${relic.kind}`;
        bySlotKind.set(key, [...(bySlotKind.get(key) ?? []), slotId]);
      }
    }
    expect(offenders).toEqual([]);
    // The corpse-harvest ITEM slots are EXACTLY the live harvest specimens: a
    // new harvest family joins here on its own, and a specimen that left the
    // table drops out, so neither can drift away from interaction.ts.
    expect([...(bySlotKind.get('corpse_harvest:item') ?? [])].sort()).toEqual(
      [...Object.values(HARVEST_COMPONENT_SPECIMENS)].sort(),
    );
    // The two mark slots are literal, because the write sites spell them
    // literally (interaction.ts and professions/crafting.ts respectively).
    expect(bySlotKind.get('corpse_harvest:mark')).toEqual(['gather_event:perfect_specimen']);
    expect(bySlotKind.get('masterwork_craft:mark')).toEqual(['masterwork:first']);
    expect(bySlotKind.get('referral_cards:mount')).toEqual(['wobbles_slime', 'referral_raptor']);
    // The rift first-clear ITEM slots are EXACTLY the live Riftbound band
    // array, the same bidirectional regime as the corpse-harvest specimens
    // above. The array itself is bound to the independent mint literals by
    // the mint-site arm in the Rift page describe, so this line plus that arm
    // reach the write site; alone, both sides here read the same array.
    expect([...(bySlotKind.get('rift_first_clear:item') ?? [])].sort()).toEqual(
      [...RIFT_GEAR_ITEM_IDS].sort(),
    );
    // The Buried Hoard ITEM slots are EXACTLY the hoard pieces plus the five
    // specimens its reward chest pays, spelled literally so a hint that leaks
    // onto any other relic fails here.
    expect([...(bySlotKind.get('buried_hoard:item') ?? [])].sort()).toEqual(
      [
        ...HOARD_BASE_ITEM_IDS,
        'pristine_hide',
        'pristine_silk',
        'pristine_venom_gland',
        'pristine_claw',
        'prime_cut',
      ].sort(),
    );
    // Vacuity floor: five specimens, the two marks, and the three bands.
    expect(checked).toBeGreaterThanOrEqual(10);
  });

  it('every zone hint names the zone where its credited rare really camps', () => {
    // The zone arm's truth standard, and the reason it is only authored
    // alongside a boss hint: a zone alone says nothing checkable, but "this
    // rare, in this zone" is derivable end to end. The rare's camp center comes
    // from the live merged CAMPS table and is resolved through the production
    // zoneContaining, so moving a camp across a zone border reds here.
    const offenders: string[] = [];
    let checked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      const hints = reliquaryRelicSource(page, relic);
      const zoneHints = hints.filter((h) => h.sourceKind === 'zone');
      if (zoneHints.length === 0) continue;
      const bossHints = hints.filter((h) => h.sourceKind === 'boss');
      // AT LEAST one boss AND exactly one zone (see zoneHintShapeOk): zero
      // bosses says nothing checkable, a second zone would ride unverified,
      // and EVERY hinted boss's camps are walked against the one zone below,
      // so the multi-rare Spoils shape is exactly as pinned as the 1+1 pairs.
      if (!zoneHintShapeOk(bossHints.length, zoneHints.length)) {
        offenders.push(
          `${page.id}:${slotId} pairs ${zoneHints.length} zone hints with ${bossHints.length} boss hints (need 1 zone beside 1+ bosses)`,
        );
        continue;
      }
      for (const zoneHint of zoneHints) {
        checked += 1;
        for (const bossHint of bossHints) {
          const camps = CAMPS.filter((c) => c.mobId === bossHint.sourceId);
          if (camps.length === 0) {
            offenders.push(
              `${page.id}:${slotId} credits ${bossHint.sourceId}, which camps nowhere`,
            );
            continue;
          }
          for (const camp of camps) {
            const zone = zoneContaining(camp.center.x, camp.center.z);
            if (zone?.id !== zoneHint.sourceId) {
              offenders.push(
                `${page.id}:${slotId} places ${bossHint.sourceId} in ${zoneHint.sourceId}, live zone is ${zone?.id ?? 'none'}`,
              );
            }
          }
        }
      }
    }
    expect(offenders).toEqual([]);
    // Vacuity floor: the two open-world set drops, the 19 slain marks, and
    // the 31 Spoils slots (the two set members counted again on their second
    // page). Update deliberately with the authoring.
    expect(checked).toBeGreaterThanOrEqual(52);
  });

  it('the zone sweep shape gate can actually trip (synthetic shapes)', () => {
    // Live data satisfies the gate everywhere, so without these the gate
    // could rot (invert, or widen to admit zero bosses or two zones) with the
    // sweep still green, which is the one predicate in the truth-pin set that
    // would fail silently. Phase 21: 2+1 is now a LEGAL shape (the Spoils
    // shared drops; every named boss is still camp-checked), the zero-boss
    // and two-zone shapes stay refused.
    expect(zoneHintShapeOk(1, 1)).toBe(true);
    expect(zoneHintShapeOk(2, 1)).toBe(true);
    expect(zoneHintShapeOk(1, 2)).toBe(false);
    expect(zoneHintShapeOk(0, 1)).toBe(false);
  });

  it('every title relic hints its OWN deed (the derived hint cannot shift)', () => {
    // titles() derives the hint from the slot id, which makes drift
    // structurally impossible today; this pin is what makes a future
    // hand-authored title row that names a NEIGHBOURING deed red instead of
    // shipping a systematically shifted mapping the distinct-count and
    // resolvability sweeps cannot see.
    let checked = 0;
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      if (relic.kind !== 'title') continue;
      const hints = reliquaryRelicSource(page, relic);
      expect(hints, slotId).toHaveLength(1);
      expect(hints[0], slotId).toEqual({ sourceKind: 'deed', sourceId: relic.deedId });
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(33);
  });

  it('every dungeon-page clearSource names a live dungeon (the composed place half)', () => {
    // The bossDungeon line's place half comes from the page clear meter, not
    // from any relic hint, so the per-hint resolvability sweeps never see it;
    // a renamed dungeon id would silently degrade every boss line on the page
    // to the plain boss sentence. Pin it at authoring.
    let checked = 0;
    for (const page of RELIQUARY_PAGES) {
      if (page.clearSource?.kind !== 'dungeon') continue;
      checked += 1;
      expect(page.clearSource.dungeonId in DUNGEONS, `${page.id} names a live dungeon`).toBe(true);
    }
    expect(checked).toBeGreaterThanOrEqual(6);
  });
});

describe('Reliquary source hint coverage', () => {
  it('every relic resolves to a source except the pinned pending rulings', () => {
    // RETIRED pages are EXEMPT from the source-hint obligation by design, not
    // pended: a pending row awaits a ruling on a door content might still
    // name, while a retired relic HAS no door (the hint would point at content
    // that no longer awards anything), so the vault stays deliberately
    // sourceless and never joins SOURCE_PENDING_RULING. The retired-guard test
    // holds the exemption honest from the other side (the vault page must
    // author zero hints). The exemption is scoped to that ONE reason: a
    // 'personal' page sits outside completion but its relics have a real live
    // door (the first-clear mint), so it stays inside this obligation.
    const unhinted: string[] = [];
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      if (page.excludeFromCompletion === 'retired') continue;
      if (reliquaryRelicSource(page, relic).length > 0) continue;
      if (PENDING_KEYS.has(slotKey(page.id, slotId))) continue;
      unhinted.push(`${page.id}:${slotId}`);
    }
    expect(unhinted).toEqual([]);
  });

  it('SOURCE_PENDING_RULING is exactly the un-hinted set (no stale exclusions)', () => {
    // The other direction: an id that GAINS a hint must lose its pending row in
    // the same change, so the exclusion list can never quietly outlive the
    // ruling that retires it. "Un-hinted" is now the resolver's EMPTY LIST,
    // which is the same claim it used to make with null.
    // Retired pages sit outside this bidirectional pin the same way they sit
    // outside the coverage sweep above: sourceless by design, never pending.
    // Same one-reason scope: 'personal' pages stay inside both.
    const retiredSlots = RELIC_SLOTS.filter(
      ({ page }) => page.excludeFromCompletion === 'retired',
    ).length;
    const actuallyUnhinted = new Set<string>();
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      if (page.excludeFromCompletion === 'retired') continue;
      if (reliquaryRelicSource(page, relic).length === 0)
        actuallyUnhinted.add(slotKey(page.id, slotId));
    }
    expect([...actuallyUnhinted].sort()).toEqual([...PENDING_KEYS].sort());
    // Vacuity floor: this suite is worth nothing if almost everything is
    // excluded. Literal: tighten as rulings land. 368 was 375 slots minus
    // the four retired vault slots minus the two gap mounts minus the then
    // pended masterwork:engineering; the masterwrought Phase 11o un-pend
    // hinted that slot, so the live hinted count sits one above the floor.
    // It tracks the slot total, so it moved with the
    // three daggers the v0.36.0 release merge added, keeping the original slack.
    const hinted = RELIC_SLOTS.length - retiredSlots - actuallyUnhinted.size;
    expect(hinted).toBeGreaterThanOrEqual(368);
    // The retired arm stays snug too: exactly the vault's four slots today.
    expect(retiredSlots).toBe(4);
  });

  it('no relic authors an EMPTY hint list (a sourceless slot stays keyless)', () => {
    // An empty array would resolve to the same empty answer a bare slot gives,
    // but through a different door: it carries a `source` key, so the
    // own-hint-wins precedence fires and a page default is suppressed by an
    // authoring that says nothing. Never author one; sourcelessness is the
    // absence of the key. (The ReliquarySourceHints tuple type now makes this
    // a tsc error too; this runtime arm stays as the belt for a cast.)
    const offenders: string[] = [];
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      const own = relic.source;
      if (own !== undefined && !('sourceKind' in own) && own.length === 0) {
        offenders.push(slotKey(page.id, slotId));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('no relic repeats a (kind, id) door inside one hint list', () => {
    // One line per hint with no dedup is the rendering contract, so a
    // duplicated door would paint two byte-identical tooltip lines and repeat
    // itself inside the aria fold. Nothing else guards it; authoring is where
    // it must stay impossible.
    const offenders: string[] = [];
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      const hints = reliquaryRelicSource(page, relic);
      const seen = new Set<string>();
      for (const hint of hints) {
        const key = hintKey(hint);
        if (seen.has(key)) offenders.push(`${slotKey(page.id, slotId)} repeats ${key}`);
        seen.add(key);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('reliquaryRelicSource answers FROZEN lists on all three arms', () => {
    // The list arm returns the catalog's OWN array by reference, so an
    // unfrozen answer would let one caller's in-place sort or push rewrite the
    // module-level catalog for the whole process, server included. The two
    // wrapper arms freeze their fresh copies too, so a caller cannot learn to
    // mutate on the cheap arms and then corrupt the shared one.
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      expect(Object.isFrozen(reliquaryRelicSource(page, relic)), slotKey(page.id, slotId)).toBe(
        true,
      );
    }
    // The empty arm as well (shared constant).
    expect(
      Object.isFrozen(
        reliquaryRelicSource(undefined, { kind: 'item', itemId: 'not_authored_anywhere' }),
      ),
    ).toBe(true);
  });

  it('the surviving pending rows are the two mounts content awards no route at all', () => {
    // The page-wide Horizons rulings are EXECUTED: mounts and skins are no
    // longer derived from the catalog lists (the derivation era ended when the
    // rulings landed), so the identity pins to RELIQUARY_HORIZON_MOUNTS and
    // RELIQUARY_HORIZON_WEAPON_SKINS are gone with them. What is left is a
    // hand-listed set of CONTENT gaps, and hand-listing is the point: a new
    // mount must now be authored or deliberately added here, never auto-enrol.
    // (masterwork:engineering was a row here too until masterwrought Phase
    // 11o's stats-bearing ocular un-pended it; see the pending-table comment.
    // drakemaw_raptor left it when the Mirefen world boss took its reins.)
    expect(Object.keys(SOURCE_PENDING_RULING)).toEqual(['horizons_mounts']);
    expect(SOURCE_PENDING_RULING.horizons_mounts).toEqual([
      'lanternback_troll',
      'referral_tank',
      'terrorspark_groundshaker',
      // the Smith's Heart meta deed's mount, pending while its deed is hidden
      ...(SMITH_HEART_PLAYABLE ? [] : ['quarryheart_charger']),
    ]);
    // All are still live catalog slots, so the exclusion cannot outlive them.
    for (const mountId of SOURCE_PENDING_RULING.horizons_mounts) {
      expect(RELIQUARY_HORIZON_MOUNTS, mountId).toContain(mountId);
    }
    // The un-pended engineering mark stays catalogued, now hinted.
    expect(RELIQUARY_PROFESSION_MARKS.masterworkByCraft).toContain('masterwork:engineering');
    // And the skins page really is fully answered now, which is the half of the
    // executed ruling this row can no longer show.
    // 29 store skins plus Lantern Hall's earned blade, each row naming its own door (the four
    // elemental arms are reserved for a future raid and have no row)
    // (the Smith's Heart's five arms join with the raid, each naming its feat deed)
    expect(RELIQUARY_HORIZON_WEAPON_SKINS.length).toBe(SMITH_HEART_PLAYABLE ? 35 : 30);
    // two doors now, so no page default: every row names its own
    expect(RELIQUARY_PAGES_BY_ID.horizons_weapon_skins.sourceDefault).toBeUndefined();
    const skins = RELIQUARY_PAGES_BY_ID.horizons_weapon_skins;
    const row = (id: string) => {
      const relic = skins.relics.find((r) => r.kind === 'weapon_skin' && r.skinId === id);
      if (!relic) throw new Error(`no ${id} row`);
      return reliquaryRelicSource(skins, relic);
    };
    expect(row('cinderbrand_sword')).toEqual([
      { sourceKind: 'store', sourceId: RELIQUARY_STORE_SOURCE_ID },
    ]);
    expect(row('lantern_hall_sword')).toEqual([
      { sourceKind: 'activity', sourceId: 'lantern_hall_quartermaster' },
    ]);
    // the reserved elemental arms have no row, so no door to name
    if (!SMITH_HEART_PLAYABLE)
      for (const id of RESERVED_WEAPON_SKIN_IDS) expect(() => row(id), id).toThrow(/no .* row/);
  });

  it('multi-source pages give every relic its OWN hint (no inherited stragglers)', () => {
    // A page whose relics really come from two or more sources must not lean on
    // a page default for any of them: one inherited straggler would answer with
    // a confidently wrong boss. Pending-ruling ids are exempt because they carry
    // no hint at all, which is never wrong, only absent. EVERY relic kind now
    // carries hints, so the rule covers every kind (the old item-only filter
    // quietly skipped the mounts page, the widest multi-source page there is).
    const offenders: string[] = [];
    for (const page of RELIQUARY_PAGES) {
      if (distinctSourceKeys(page.id).size < 2) continue;
      for (const relic of page.relics) {
        const slotId = relicSlotId(relic);
        if (PENDING_KEYS.has(slotKey(page.id, slotId))) continue;
        if (relic.source === undefined) offenders.push(slotKey(page.id, slotId));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('pins the distinct source count of every page', () => {
    const derived: Record<string, number> = {};
    for (const page of RELIQUARY_PAGES) derived[page.id] = distinctSourceKeys(page.id).size;
    expect(derived).toEqual(EXPECTED_DISTINCT_SOURCES);
  });

  it('every known multi-source page really resolves to two or more sources', () => {
    const offenders: string[] = [];
    for (const pageId of KNOWN_MULTI_SOURCE_PAGES) {
      expect(RELIQUARY_PAGES_BY_ID[pageId], pageId).toBeDefined();
      const count = distinctSourceKeys(pageId).size;
      if (count < 2) offenders.push(`${pageId} resolves to ${count} source(s)`);
    }
    expect(offenders).toEqual([]);
  });

  it('a relic listed on two pages answers with the same source on both', () => {
    // Set members sit on both their boss page and their set page, authored in
    // two different places (the page table and SET_MEMBER_SOURCES). Those two
    // authorings must agree, or the same trophy would tell a player two
    // different stories depending on which page they opened. The comparison is
    // over the WHOLE door list, so a page that names two of a relic's three
    // doors disagrees with the page that names all three.
    const byId = new Map<string, Map<string, string[]>>();
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      const hints = reliquaryRelicSource(page, relic);
      if (hints.length === 0) continue;
      const key = hintListKey(hints);
      const seen = byId.get(slotId) ?? new Map<string, string[]>();
      seen.set(key, [...(seen.get(key) ?? []), page.id]);
      byId.set(slotId, seen);
    }
    const offenders: string[] = [];
    for (const [slotId, seen] of byId) {
      if (seen.size < 2) continue;
      const detail = [...seen]
        .map(([key, pages]) => `${key} on ${pages.sort().join('+')}`)
        .sort()
        .join(' vs ');
      offenders.push(`${slotId}: ${detail}`);
    }
    expect(offenders).toEqual([]);
    // Vacuity floor: the cross-page arm only checks something while shared
    // relics exist. Every set member is one since Phase 21 (the two
    // open-world drops joined the Spoils page).
    const shared = [...byId].filter(([id]) => (RELIQUARY_ITEM_TO_PAGES.get(id) ?? []).length > 1);
    expect(shared.length).toBeGreaterThanOrEqual(28);
  });

  // Curated dominated-route exceptions, keyed page:slot:route: the listed
  // row exists but is not a comparable route, because the hinted door
  // dominates it on per-kill rate. Three relics under two rate rulings: the
  // SET_MEMBER_SOURCES pair (rare 0.25 vs trash 0.001, a 250 to 1 gap) and
  // the bank-storage world-drop bag (rare 0.25 vs 0.005 to 0.008 designed
  // farm rows, 31 to 50 to 1). The dominance premise is PINNED by the
  // "every acknowledged mob route stays dominated" arm below, so a balance
  // pass raising a trash row toward the hinted door reds instead of leaving
  // a stale hint. The consumed-set guard below reds any entry the sweep
  // stops needing.
  const ACKNOWLEDGED_SECONDARY_ROUTES = new Set<string>([
    'conquerors_set_deathlord:deathlord_sabatons:mob:deeprock_kobold',
    'conquerors_set_necromancers:necromancers_legwraps:mob:boneclad_revenant',
    // The same two relics on their Phase 21 Spoils page rows: identical
    // hints (the cross-page agreement pin holds them equal), so the same
    // dominated trash routes go unacknowledged there too.
    'conquerors_spoils_of_the_realm:deathlord_sabatons:mob:deeprock_kobold',
    'conquerors_spoils_of_the_realm:necromancers_legwraps:mob:boneclad_revenant',
    // The bank-storage world-drop bag: Brutok's elevated 0.25 row is the
    // hinted door; the three ordinary-mob rows (0.005 to 0.008 per kill, a
    // 31-to-50x per-kill gap held deliberately at background-farm rate, per
    // the loot-table comments in zone2/zone3) are the same rate-ruling
    // class as the rows above. Structural constraint, not only a rate call:
    // the Spoils page pin holds boss hints EQUAL to the rare-template
    // carrier set, so an ordinary mob cannot be named on the page at all,
    // and its zone hint already points two of the three farms at Thornpeak.
    'conquerors_spoils_of_the_realm:wayfarers_backpack:mob:fen_troll',
    'conquerors_spoils_of_the_realm:wayfarers_backpack:mob:deeprock_kobold',
    'conquerors_spoils_of_the_realm:wayfarers_backpack:mob:thornpeak_ogre',
  ]);

  it('every acknowledged mob route stays dominated by its hinted door', () => {
    // The ruling premise behind every exceptions row, pinned: the row is
    // acknowledged rather than hinted BECAUSE the hinted door dominates it on
    // per-kill rate. Require at least 20x; today's smallest live gap is 31x
    // (thornpeak_ogre 0.008 vs Brutok 0.25) and the historical pair sits at
    // 250x, so the floor bites a balance pass raising a trash row long before
    // the routes become comparable, without hair-triggering on a retune.
    // Premise guard (the :3477 style): an emptied set would pass this loop
    // vacuously, so pin today's exact row count. A NON-mob route kind added
    // to the set reds the toBe('mob') below BY DESIGN: a new kind needs a
    // fresh dominance ruling, not a silent pass through this one.
    expect(ACKNOWLEDGED_SECONDARY_ROUTES.size).toBe(7);
    const maxChanceOn = (mobId: string, itemId: string): number =>
      Math.max(
        0,
        ...(MOBS[mobId]?.loot ?? [])
          .filter((entry) => entry.itemId === itemId)
          .map((entry) => entry.chance ?? 0),
      );
    for (const key of ACKNOWLEDGED_SECONDARY_ROUTES) {
      const [pageId, slotId, routeKind, mobId] = key.split(':');
      expect(routeKind, key).toBe('mob');
      const page = RELIQUARY_PAGES_BY_ID[pageId];
      expect(page, key).toBeDefined();
      const relic = page.relics.find((r) => r.kind === 'item' && r.itemId === slotId);
      expect(relic, key).toBeDefined();
      if (!relic) continue;
      const hints = reliquaryRelicSource(page, relic);
      const hintedChance = Math.max(
        0,
        ...hints.filter((h) => h.sourceKind === 'boss').map((h) => maxChanceOn(h.sourceId, slotId)),
      );
      const trashChance = maxChanceOn(mobId, slotId);
      expect(trashChance, `${key} names a dead route`).toBeGreaterThan(0);
      expect(hintedChance / trashChance, `${key} dominance`).toBeGreaterThanOrEqual(20);
    }
  });

  it('every hinted relic acknowledges every comparable live award route', () => {
    // The wyrmcult_grand_robe class of error: a hint that names one live route
    // while another comparable route exists unacknowledged sends a player
    // confidently to the wrong door, and the per-route truth pins above cannot
    // see it (they only ask whether the CREDITED source awards the relic, never
    // whether something else also does). This walks NINE award-path families
    // for every hinted slot of every kind: mob loot, heroic boss loot, delve
    // shop stock, NPC vendor stock, guaranteed quest class rewards, crafting
    // recipes, delve chests, the Rift reins ladder, and the account storefront,
    // plus the activity write sites. A route is acknowledged when ANY hint on
    // the relic names it, when a quest's own kill objective targets a credited
    // mob (the quest is the same door), or when the curated dominated-rate
    // table below carries it. Anything else reds.
    //
    // Mounts, skins, marks and titles are walked too, not only items: a mount
    // resolves its routes through its ownership REINS item, a skin through the
    // storefront family, and a mark through the activity write sites. Leaving
    // them out was what let the Horizons pages carry unpinned answers.
    //
    // KNOWN EXCLUSIONS, named so the omissions are decisions, not oversights:
    // - The Rift clear GEAR payout (addRiftClearGearLoot pulls one guaranteed
    //   item from riftNormalClearPool / riftHeroicClearPool). PERMANENTLY
    //   EXCLUDED, and this is the Phase 13b ruling, not a deferral: those two
    //   pools are DERIVED mirrors of the whole five-man tier ("whatever a
    //   normal or heroic dungeon could drop"), paid as ONE uniform rng.int pick
    //   across the entire pool per clear. A pool that hands over one random
    //   item from a 35-plus-id tier is the tier's background luck, not a route
    //   a player can aim at a specific relic, and the Reliquary's source line
    //   answers "where do I go to hunt THIS". The rift MOUNT ladder is
    //   different in kind and IS listed: RIFT_GREEN / BLUE / EPIC_MOUNT_REINS
    //   name those exact reins as the ladder's own two-per-tier award, and for
    //   the epic pair the rift is the sole source. The liveness pin below keeps
    //   the excluded subject from silently vanishing.
    // - HEROIC_VENDOR_STOCK: zero hinted relics appear in it today (verified).
    //   A hint on one would need this sweep to grow that arm first.
    // - The heroic variant swap (loot_roll.ts turns a base drop into its
    //   heroic_<base> variant): heroic variants are deliberately not
    //   catalogued (see the header of this catalog), so no hinted slot can be
    //   one.
    // Premise guards: the shared maps really carry live data, so an emptied
    // family cannot leave the sweep comparing against nothing.
    expect(ROUTE_MAPS.recipesByItem.size).toBeGreaterThan(0);
    expect(ROUTE_MAPS.storeSkinIds.size).toBeGreaterThan(0);

    const consumed = new Set<string>();
    const offenders: string[] = [];
    const routesByFamily: Record<RouteFamily, number> = {
      mob: 0,
      heroic: 0,
      vendor: 0,
      quest: 0,
      recipe: 0,
      delveChest: 0,
      riftReins: 0,
      store: 0,
      activity: 0,
    };
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      const hints = reliquaryRelicSource(page, relic);
      if (hints.length === 0) continue;
      const awardId = awardIdForSlot(relic, slotId);
      const { counts, unacknowledged } = judgeSlotRoutes(relic.kind, slotId, awardId, hints);
      for (const family of Object.keys(counts) as RouteFamily[]) {
        routesByFamily[family] += counts[family];
      }
      for (const routeKey of unacknowledged) {
        const exception = `${page.id}:${slotId}:${routeKey}`;
        if (ACKNOWLEDGED_SECONDARY_ROUTES.has(exception)) {
          consumed.add(exception);
          continue;
        }
        offenders.push(`${page.id}:${slotId} (${hintListKey(hints)}) also: ${routeKey}`);
      }
    }
    expect(offenders).toEqual([]);
    // Both directions: an exception the sweep no longer consumes is stale.
    expect([...ACKNOWLEDGED_SECONDARY_ROUTES].filter((k) => !consumed.has(k))).toEqual([]);
    // Vacuity floors PER FAMILY, exact to today's catalog (the file's usual
    // regime; update deliberately with the authoring). One total would let
    // the small families vanish inside the mob count's margin: the quest arm
    // is the arm that caught wyrmcult_grand_robe.
    // Phase 21 Spoils growth on the mob family: 29 single-rare drops, the two
    // shared drops' two rares each, and the two dominated trash routes (35);
    // the quest family gains gutripper_shiv's q_drogmar door. The Warfare
    // pages grow the vendor family by 94 (47 slots on two counters each) and
    // the rods add their Litany board keeper (2) plus, on the recipe family,
    // the three engineering rod recipes (every catalogued rod names the
    // craft, the apex rung since masterwrought Phase 11i). The recipe family
    // is six today: the two combo brand pieces (boundstone_helm's
    // armorcrafting helm, gravewyrm_gauntlets' weaponcrafting gauntlets), the
    // three rods, and the one masterwrought Phase 11l trophy route,
    // recipe_gravewyrm_bone_quiver (leatherworking, beside its Korzul boss
    // door on conquerors_gravewyrm_sanctum). The phase's second round also
    // counted recipe_cragmaw_huntcord here; its third fix round withdrew
    // that door, because the pelt is Old Cragmaw's guaranteed drop and one
    // pelt per craft made his own 0.25 chase belt deterministic (the recipe
    // now makes wildgrove_cinch, the Ridge Stalkers' trash drop, which no
    // page catalogs). The floor tracks the family COUNT and cannot tell a
    // lost route from a returned one (a withdrawn door and a new door net to
    // zero here); the whole-record distinct-sources equality
    // (EXPECTED_DISTINCT_SOURCES, 'pins the distinct source count of every
    // page') is the pin that does.
    // The release/v0.41.0 bank-storage merge adds 5 mob routes
    // (wayfarers_backpack's Brutok door plus its three acknowledged
    // ordinary-mob farms on Spoils; the satchel's Velkhar door on Gravewyrm),
    // re-measured exact at 216 on the merged tree (211 + 5).
    expect(routesByFamily.mob).toBeGreaterThanOrEqual(216);
    expect(routesByFamily.heroic).toBeGreaterThanOrEqual(47);
    expect(routesByFamily.vendor).toBeGreaterThanOrEqual(101);
    expect(routesByFamily.quest).toBeGreaterThanOrEqual(8);
    expect(routesByFamily.recipe).toBeGreaterThanOrEqual(6);
    expect(routesByFamily.delveChest).toBeGreaterThanOrEqual(8);
    expect(routesByFamily.riftReins).toBeGreaterThanOrEqual(6);
    expect(routesByFamily.store).toBeGreaterThanOrEqual(29);
    expect(routesByFamily.activity).toBeGreaterThanOrEqual(10);
    const checkedRoutes = Object.values(routesByFamily).reduce((a, b) => a + b, 0);
    // Measured at Phase 11l's third fix round: mob 211, heroic 47, vendor
    // 101, quest 8, recipe 6, delveChest 8, riftReins 6, store 29, activity
    // 10, then the release/v0.41.0 merge's 5 bank-storage mob routes lift the
    // mob term to 216. This total equals the sum of the nine family floors
    // above, so it is documentation of the whole rather than an independent
    // tripwire: the per-family floors are what red on a lost route.
    expect(checkedRoutes).toBeGreaterThanOrEqual(431);
  });

  it('every acknowledgment family can actually fail (one doctored miss per family)', () => {
    // The sweep above proves no offender EXISTS; it cannot prove each family
    // still knows how to produce one. Only the mob family had an implicit
    // negative arm (the curated exceptions are consumed mob routes), so any of
    // the other eight acknowledgment checks could rot to always-true and the
    // suite would stay green. Each case below hands the shared judge a REAL
    // slot with a doctored hint list that omits exactly that family's live
    // route, and requires exactly that route back.
    const expectMiss = (
      relicKind: ReliquaryRelicDef['kind'],
      slotId: string,
      awardId: string,
      hints: readonly ReliquarySourceHint[],
      family: RouteFamily,
      routeKey: string,
    ): void => {
      const { unacknowledged } = judgeSlotRoutes(relicKind, slotId, awardId, hints);
      expect(unacknowledged, `${family} misses ${routeKey}`).toContain(routeKey);
    };
    const boss = (id: string): ReliquarySourceHint => ({ sourceKind: 'boss', sourceId: id });
    // mob: boundstone_helm minus its boneguard trash route.
    expectMiss(
      'item',
      'boundstone_helm',
      'boundstone_helm',
      [boss('korgath_the_bound'), { sourceKind: 'profession', sourceId: 'armorcrafting' }],
      'mob',
      'mob:sanctum_boneguard',
    );
    // heroic: grag_bear minus its Nythraxis heroic table.
    expectMiss(
      'mount',
      'grag_bear',
      reinsItemIdForMount('grag_bear'),
      [boss('ysolei'), boss('wildheart_high_priest'), { sourceKind: 'rift', sourceId: 'A' }],
      'heroic',
      'heroic:nythraxis_scourge_of_thornpeak',
    );
    // vendor: deacon_reliquary_helm with neither the vendor nor the fronting
    // delve named (a boss hint acknowledges nothing here).
    expectMiss(
      'item',
      'deacon_reliquary_helm',
      'deacon_reliquary_helm',
      [boss('morthen')],
      'vendor',
      'vendor:brother_halven',
    );
    // quest: the robe minus its quest hint; korgath is NOT q_gravewyrm's kill
    // objective (korzul is), so the same-door arm cannot save it.
    expectMiss(
      'item',
      'wyrmcult_grand_robe',
      'wyrmcult_grand_robe',
      [boss('korgath_the_bound')],
      'quest',
      'quest:q_gravewyrm',
    );
    // recipe: boundstone_helm minus its profession hint.
    expectMiss(
      'item',
      'boundstone_helm',
      'boundstone_helm',
      [boss('sanctum_boneguard'), boss('korgath_the_bound')],
      'recipe',
      'recipe:recipe_ironbound_warplate_helm',
    );
    // delveChest: deacon_reliquary_helm with only the vendor named.
    expectMiss(
      'item',
      'deacon_reliquary_helm',
      'deacon_reliquary_helm',
      [{ sourceKind: 'vendor', sourceId: 'brother_halven' }],
      'delveChest',
      'delveChest:collapsed_reliquary',
    );
    // riftReins: an epic-reins mount that forgets its rank.
    expectMiss(
      'mount',
      'aether_hover_cycle',
      reinsItemIdForMount('aether_hover_cycle'),
      [{ sourceKind: 'vendor', sourceId: 'stablemaster_marla' }],
      'riftReins',
      'riftReins:S',
    );
    // store: a live skin whose hint list forgot the storefront.
    expectMiss(
      'weapon_skin',
      'guildmark_arming_sword',
      'guildmark_arming_sword',
      [boss('morthen')],
      'store',
      `store:${RELIQUARY_STORE_SOURCE_ID}`,
    );
    // activity: a pristine specimen credited to a profession instead.
    expectMiss(
      'item',
      'pristine_hide',
      'pristine_hide',
      [{ sourceKind: 'profession', sourceId: 'mining' }],
      'activity',
      'activity:corpse_harvest',
    );
    // The vendor family's SECOND acknowledgment shape, positively: naming the
    // delve names its board NPC's counter too. Every live vendor route today
    // is also acknowledged by a direct vendor hint, so without this case the
    // delve-fronting disjunct could be deleted with the whole battery green.
    const delveOnly = judgeSlotRoutes('item', 'deacon_reliquary_helm', 'deacon_reliquary_helm', [
      { sourceKind: 'delve', sourceId: 'collapsed_reliquary' },
    ]);
    expect(delveOnly.unacknowledged).not.toContain('vendor:brother_halven');
    // Premise: the route was really judged, not skipped (the counter counted).
    expect(delveOnly.counts.vendor).toBeGreaterThanOrEqual(1);
  });

  it('the two pending mounts really have ZERO live award routes (the row is justified)', () => {
    // The surviving SOURCE_PENDING_RULING row's whole claim is "no live table
    // awards any pending mount", and the acknowledgment sweep can never check it
    // (it short-circuits on un-hinted relics). This is the inverse sweep: the
    // day content gives any pending mount a route, this reds and forces the hint
    // plus the pending-row deletion in the same change, so the window can
    // never keep painting a blank silhouette content has learned to answer.
    for (const mountId of SOURCE_PENDING_RULING.horizons_mounts) {
      const reinsId = reinsItemIdForMount(mountId);
      const { counts } = judgeSlotRoutes('mount', mountId, reinsId, []);
      expect(counts, `${mountId} (${reinsId}) has no live award route`).toEqual({
        mob: 0,
        heroic: 0,
        vendor: 0,
        quest: 0,
        recipe: 0,
        delveChest: 0,
        riftReins: 0,
        store: 0,
        activity: 0,
      });
    }
    // (The pended masterwork:engineering half of this sweep retired with its
    // row at masterwrought Phase 11o: the mark is earnable now, its write
    // site can fire through the copperlens_ocular, and the gear-capability
    // pin above owns that claim in both directions.)
  });

  it('the named non-route exclusions still hold (self-checking, not comment-only)', () => {
    // The sweep's KNOWN EXCLUSIONS narrate three award surfaces it does not
    // walk because zero hinted relics appear in them. Each was "(verified)" by
    // hand; these assertions make the verification permanent, so the day a
    // hinted relic enters one, this reds and the sweep must grow the arm
    // rather than silently missing a door.
    const watchedAwardIds = new Set<string>();
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      if (reliquaryRelicSource(page, relic).length === 0) continue;
      watchedAwardIds.add(awardIdForSlot(relic, slotId));
    }
    // The five PENDING mounts' reins ride along: their whole pending claim is
    // "no route anywhere", and the nine-family inverse sweep above cannot see
    // these three excluded surfaces, so a pending reins entering one must red
    // HERE rather than leave the silhouette blank while content can answer.
    for (const mountId of SOURCE_PENDING_RULING.horizons_mounts) {
      watchedAwardIds.add(reinsItemIdForMount(mountId));
    }
    // Heroic quartermaster stock. Liveness premise first, on each set: an
    // emptied or renamed table would otherwise make its filter silently
    // vacuous, the exact failure mode the rift-pool pin below guards with its
    // own size floor. Floors are today's measured sizes.
    const heroicVendorIds = HEROIC_VENDOR_STOCK.map((o) => o.itemId);
    expect(heroicVendorIds.length).toBeGreaterThanOrEqual(10);
    expect(heroicVendorIds.filter((id) => watchedAwardIds.has(id))).toEqual([]);
    // Dungeon ground objects (chests and lootable props on dungeon floors).
    const groundObjectIds = Object.keys(DUNGEONS).flatMap((dungeonId) =>
      dungeonObjectItemIds(dungeonId),
    );
    expect(groundObjectIds.length).toBeGreaterThanOrEqual(7);
    expect(groundObjectIds.filter((id) => watchedAwardIds.has(id))).toEqual([]);
    // The Rift's own item family. Phase 21 EXECUTED the inclusion decision:
    // the whole chase ladder (rares, clear-time epics, the two legendaries on
    // conquerors_the_rift, the first-clear bands on horizons_riftbound) is
    // catalogued, so the watched set inside RIFT_ITEMS is EXACTLY those four
    // arrays, and the currency
    // ids (essence + the three gems) stay outside the catalog. Equality in
    // both directions: a new RIFT_ITEMS id cannot quietly join a page, nor
    // sit unwatched, without a decision landing here.
    // The two rift trinkets ride RIFT_EPIC_ITEM_IDS but their defs live in
    // TRINKET_ITEMS (content/trinkets.ts), not RIFT_ITEMS: they are pinned
    // catalogued directly below instead.
    const riftItemIds = Object.keys(RIFT_ITEMS);
    expect(riftItemIds.length).toBeGreaterThanOrEqual(23);
    const cataloguedRift = riftItemIds.filter((id) => watchedAwardIds.has(id)).sort();
    const RIFT_TRINKETS = ['sundered_prism', 'gamblers_die'];
    expect((RIFT_EPIC_ITEM_IDS as readonly string[]).filter((id) => !(id in RIFT_ITEMS))).toEqual(
      RIFT_TRINKETS,
    );
    for (const id of RIFT_TRINKETS) expect(watchedAwardIds.has(id), id).toBe(true);
    expect(cataloguedRift).toEqual(
      [
        ...RIFT_RARE_ITEM_IDS,
        ...RIFT_GEAR_ITEM_IDS,
        ...RIFT_EPIC_ITEM_IDS,
        ...RIFT_LEGENDARY_ITEM_IDS,
      ]
        .filter((id) => !RIFT_TRINKETS.includes(id))
        .sort(),
    );
  });

  it('the excluded Rift GEAR pools still overlap the catalog they are excluded from', () => {
    // Liveness pin for the permanent exclusion above. The exclusion's whole
    // premise is that these pools DO cover much of the catalog and are still
    // not a route (one uniform pick across a whole tier). If the pools shrank
    // to nothing, the exclusion would be silently vacuous and nobody would
    // notice, so the subject is measured here: the union is 73 ids today and
    // 69 hinted item slots sit inside it.
    const pooled = new Set<string>([...riftNormalClearPool(), ...riftHeroicClearPool()]);
    // Backs the exclusion comment's own "35-plus-id tier" arithmetic.
    expect(pooled.size).toBeGreaterThanOrEqual(35);
    const hintedItemIds = new Set<string>();
    for (const { page, relic, slotId } of RELIC_SLOTS) {
      if (relic.kind !== 'item') continue;
      if (reliquaryRelicSource(page, relic).length === 0) continue;
      hintedItemIds.add(slotId);
    }
    const overlap = [...hintedItemIds].filter((id) => pooled.has(id));
    // Exact regime like every other floor in this file: 73 measured today
    // (Phase 21 adds the four pool-seeded rift epics as hinted slots; their
    // POOL payout stays excluded, the fromRift('B') hint names the rank).
    expect(overlap.length).toBeGreaterThanOrEqual(73);
  });

  it('every (relic kind, source kind) pairing in the catalog is one this file sweeps', () => {
    // Replaces the old "only deed hints leave the item and mark slots" pin,
    // whose premise expired by design when mounts and skins gained sources.
    // The standing danger is unchanged though: a hint kind landing on a relic
    // kind no truth pin above walks would ship UNPINNED. So the live pairings
    // are derived and compared against the literal set every pin in this file
    // covers, and a NEW pairing reds here until a sweep grows an arm for it.
    const derived = new Set<string>();
    for (const { page, relic } of RELIC_SLOTS) {
      for (const hint of reliquaryRelicSource(page, relic)) {
        derived.add(`${relic.kind} x ${hint.sourceKind}`);
      }
    }
    expect([...derived].sort()).toEqual(
      [
        // item: the dungeon / world tables, the two delve routes, the quest
        // hand-over, the crafted recipes, and the corpse-harvest jackpots.
        'item x boss',
        'item x vendor',
        'item x profession',
        'item x delve',
        'item x quest',
        'item x zone',
        'item x activity',
        // Phase 21: the Rift page's clear-time epics (B) and S-only
        // legendaries, walked by the rank truth arm's item side.
        'item x rift',
        // mark: the gathering professions and the two write sites, plus the
        // Phase 21 rare-slain family (kill-credit boss claims walked by the
        // boss truth arm's mark branch, camp zones by the zone arm).
        'mark x profession',
        'mark x activity',
        'mark x boss',
        'mark x zone',
        // mount: heroic tables, vendors, the rift ladder and the annual bundle.
        'mount x activity',
        'mount x boss',
        'mount x vendor',
        'mount x rift',
        'mount x store',
        // weapon_skin: the account storefront, page-wide.
        'weapon_skin x activity',
        'weapon_skin x store',
        // title: the deed that grants it, always.
        'title x deed',
      ].sort(),
    );
  });

  it('every authored sourceDefault is inherited by at least one relic', () => {
    // A default no relic falls through to is dead authoring: it looks like
    // coverage in the table while hinting nothing, and nothing else reds it.
    const offenders: string[] = [];
    let defaults = 0;
    for (const page of RELIQUARY_PAGES) {
      if (page.sourceDefault === undefined) continue;
      defaults += 1;
      const inherited = page.relics.filter((r) => r.source === undefined).length;
      if (inherited === 0) offenders.push(`${page.id} defaults but every relic owns a hint`);
    }
    expect(offenders).toEqual([]);
    // All ten defaults are live today (the boss pages that keep one, the Mirefen world
    // boss page, the storefront on the skins page, the four Crucible raid pages, and
    // Forgebreaker's one Weaponcrafting door); update
    // deliberately with the authoring.
    // The Mirefen world boss page adds one default (16); the five-dungeon rework's
    // heroic pages and the Hollow Crypt normal page drop six (PR 4352): 10. The skins page
    // dropped its storefront default when Lantern Hall's blade gave it a second door: 9.
    expect(defaults).toBe(9);
  });
});

describe('reliquaryRelicSource precedence', () => {
  it('prefers the relic hint over the page default', () => {
    // Live pairing: the Sanctum page has no default and every row owns its
    // sources, while the heroic page defaults for all of them.
    const sanctum = RELIQUARY_PAGES_BY_ID.conquerors_gravewyrm_sanctum;
    expect(sanctum.sourceDefault).toBeUndefined();
    const korzulRelic = sanctum.relics.find(
      (r) => r.kind === 'item' && r.itemId === 'fang_of_korzul',
    );
    expect(korzulRelic, 'fang_of_korzul').toBeDefined();
    expect(reliquaryRelicSource(sanctum, korzulRelic!)).toEqual([
      { sourceKind: 'boss', sourceId: 'korzul_the_gravewyrm' },
    ]);
    // A relic hint WINS over a page default that disagrees.
    const defaulted = RELIQUARY_PAGES_BY_ID.conquerors_thunzharr;
    expect(defaulted.sourceDefault).toEqual({
      sourceKind: 'boss',
      sourceId: 'thunzharr_waking_peak',
    });
    expect(
      reliquaryRelicSource(defaulted, {
        kind: 'item',
        itemId: 'cryptbone_helm',
        source: { sourceKind: 'boss', sourceId: 'ysolei' },
      }),
    ).toEqual([{ sourceKind: 'boss', sourceId: 'ysolei' }]);
  });

  it('answers a multi-door relic with ALL its hints, in authored order', () => {
    // Order is presentation, so it is a contract: the client renders the list
    // as it comes, and a resolver that re-sorted or de-duplicated would change
    // what the player reads.
    const sanctum = RELIQUARY_PAGES_BY_ID.conquerors_gravewyrm_sanctum;
    const helm = sanctum.relics.find((r) => r.kind === 'item' && r.itemId === 'boundstone_helm');
    expect(helm, 'boundstone_helm').toBeDefined();
    expect(reliquaryRelicSource(sanctum, helm!)).toEqual([
      { sourceKind: 'boss', sourceId: 'sanctum_boneguard' },
      { sourceKind: 'boss', sourceId: 'korgath_the_bound' },
      { sourceKind: 'profession', sourceId: 'armorcrafting' },
    ]);
  });

  it('a relic list wins WHOLESALE over a page default (never merged)', () => {
    // The precedence rule multi-hint made possible to get wrong: a resolver
    // that concatenated instead of replacing would quietly append a door the
    // authoring left out, and every count pin in this file would still pass.
    const defaulted = RELIQUARY_PAGES_BY_ID.conquerors_thunzharr;
    expect(defaulted.sourceDefault).toEqual({
      sourceKind: 'boss',
      sourceId: 'thunzharr_waking_peak',
    });
    const answered = reliquaryRelicSource(defaulted, {
      kind: 'item',
      itemId: 'cryptbone_helm',
      source: [
        { sourceKind: 'boss', sourceId: 'ysolei' },
        { sourceKind: 'vendor', sourceId: 'brother_halven' },
      ],
    });
    expect(answered).toEqual([
      { sourceKind: 'boss', sourceId: 'ysolei' },
      { sourceKind: 'vendor', sourceId: 'brother_halven' },
    ]);
    expect(answered.some((h) => h.sourceId === 'thunzharr_waking_peak')).toBe(false);
  });

  it('falls back to the page default as a one-element list, then to the empty list', () => {
    const bare: ReliquaryRelicDef = { kind: 'item', itemId: 'cryptbone_helm' };
    expect(reliquaryRelicSource(RELIQUARY_PAGES_BY_ID.conquerors_thunzharr, bare)).toEqual([
      { sourceKind: 'boss', sourceId: 'thunzharr_waking_peak' },
    ]);
    // A page with no default answers the empty list for an un-hinted relic.
    // That IS the answer ("content names no source"), not a missing value.
    expect(RELIQUARY_PAGES_BY_ID.horizons_mounts.sourceDefault).toBeUndefined();
    expect(
      reliquaryRelicSource(RELIQUARY_PAGES_BY_ID.horizons_mounts, {
        kind: 'mount',
        mountId: 'drakemaw_raptor',
      }),
    ).toEqual([]);
    // No page at all is the empty list, never a throw: the resolver is a lookup
    // the client calls per relic, not a validator.
    expect(reliquaryRelicSource(undefined, bare)).toEqual([]);
  });

  it('reads the default off the PASSED page, never a catalog lookup by id', () => {
    // The reason the resolver takes a def rather than a page id. A synthetic
    // page reusing a live catalog id must answer with its OWN default; an
    // id-keyed lookup would silently hand back the live row's boss instead.
    const shadow: ReliquaryPageDef = {
      id: 'conquerors_thunzharr',
      shelf: 'conquerors',
      name: 'Synthetic shadow of a live page id',
      sourceDefault: { sourceKind: 'zone', sourceId: 'synthetic_zone' },
      relics: [{ kind: 'item', itemId: 'cryptbone_helm' }],
    };
    // Premise: the live page of that id really does default to a different
    // source, so this test cannot pass by the two happening to agree.
    expect(RELIQUARY_PAGES_BY_ID[shadow.id].sourceDefault).toEqual({
      sourceKind: 'boss',
      sourceId: 'thunzharr_waking_peak',
    });
    expect(reliquaryRelicSource(shadow, shadow.relics[0])).toEqual([
      { sourceKind: 'zone', sourceId: 'synthetic_zone' },
    ]);
  });
});

describe('the page table freeze (the catalog-index memo contract)', () => {
  it('freezes the table, every page, every relics array, and every relic record', () => {
    // The WeakMap catalog index caches id lists walked out of this table, and
    // the index gates the persisted col_reliquary_complete grant, so the
    // freeze IS the enforcement the memo's comment promises. Deleting the
    // freezePageTable wrapper (or its inner relic loop) reds here and nowhere
    // else: no other suite asserts frozenness of the table itself.
    expect(Object.isFrozen(RELIQUARY_PAGES)).toBe(true);
    for (const page of RELIQUARY_PAGES) {
      expect(Object.isFrozen(page), `page ${page.id} must be frozen`).toBe(true);
      expect(Object.isFrozen(page.relics), `relics of ${page.id} must be frozen`).toBe(true);
      for (const relic of page.relics) {
        expect(Object.isFrozen(relic), `a relic on ${page.id} must be frozen`).toBe(true);
      }
      // The nested source objects too (closed at Phase 21 QA: these were the
      // one unfrozen depth left in the table).
      if (page.clearSource !== undefined) {
        expect(Object.isFrozen(page.clearSource), `clearSource of ${page.id}`).toBe(true);
      }
      if (page.secondaryClearSource !== undefined) {
        expect(
          Object.isFrozen(page.secondaryClearSource),
          `secondaryClearSource of ${page.id}`,
        ).toBe(true);
      }
    }
  });
});
