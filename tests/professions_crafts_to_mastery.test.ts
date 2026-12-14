// Ruling R13 (docs/design/professions-tuning-packet-review.md, item 8b.7):
// the design record's time-to-master target is PROSE only.
// `docs/design/professions.md` states "craft mastery in 10 to 20 focused
// hours" and `docs/design/professions-tuning-packet.md` records "Full
// armorcrafting mastery is 150 crafts" against that target, and until now
// nothing recomputed either figure from the shipped tables. A reagent-bill
// edit, a gain-curve retune, a node-count or respawn change, or a
// specialization-discount tune could all move the real number while every
// existing pin stayed green.
//
// This file derives the number instead of restating it. It walks the LIVE
// gain curve from skill 0 to the armorcrafting content cap, choosing at each
// step the recipe a real player would craft, accumulates the reagent bill the
// live consumption math would actually charge, and converts the gathered half
// of that bill into hours against the live per-zone harvest ceiling. Every
// input is read from source; no intermediate number is hardcoded.
//
// THE MODEL
// 1. Cap: craftMaxSkillFor('armorcrafting') off CRAFT_RING.
// 2. Fixture: a real attuned pair, taken from Sim.acceptArchetypeQuest, so
//    armorcrafting is a MAJOR and the empowerment ceiling never zeroes the
//    gains (a dormant craft would stall at the common tier and never reach
//    the cap at all).
// 3. Availability, from the live predicates rather than a re-guess: a recipe
//    counts as craftable when it is grandfathered (isRecipeKnown with no
//    acquisition list) or the trainer would teach it at the current skill
//    (teachTierMet), AND its comboRequirement is met (meetsComboRequirement)
//    against the simulated skills. The armorcrafting combo recipe therefore
//    drops out on its own: this model only ever raises armorcrafting, so the
//    weaponcrafting half of its pair stays at 0.
// 4. Choice: highest craftSkillGainMultiplier, ties broken by the fewest
//    GATHERED units, then the fewest total units, then recipe id. Gathered
//    units first because gathered units are what costs TIME here; vendor and
//    mob-drop units cost gold and kills, which this model prices at zero.
//    The tie-break is what makes the walk a thrifty player rather than an
//    arbitrary one: every rung offers several recipes at identical gain.
// 5. Bill: requiredReagentCountFor, the same function the sim's consumption
//    and the crafting window's requirement display both call, so the #1134
//    specialization discount enters the bill exactly where it enters the
//    game (armorcrafting specializes at skill 75, and the last 50 skill of
//    the climb is charged the discounted counts).
// 6. Hours, priced PER MATERIAL on the site engine
//    (src/sim/professions/wood_trees.ts). Wood and ore nodes are site
//    nodes: each zone has a fixed number of sites per kind (the GATHER_NODES
//    rows), a site's node stands for TREE_LIFE_SEC and then rests between
//    TREE_REST_MIN_SEC and TREE_REST_MAX_SEC, and it stands as ONE grade
//    rolled from the zone's mix (content/{wood,ore}_sites.ts
//    *_ZONES[zone].mix), the grade picking the material (*_BY_TIER). A
//    player may work each standing node once per life (the per-player lock,
//    meta.nodeHarvestReadyAt, lasts until the node stands again;
//    TREE_CHOP_LOCK_SEC is only that lock's saved CEILING, never a respawn
//    period, so it is deliberately not a term here). One site therefore
//    hands one player one harvest per cycle of TREE_LIFE_SEC plus the mean
//    rest, and a zone's supply of a material is
//    sites x mix share x 3600 / (TREE_LIFE_SEC + mean rest) harvests an
//    hour, each yielding the COMMON row of the zone's NODE_MATERIAL_TABLE
//    qtyByRarity (see the simplification note below). Every term is a live
//    read of those constants and tables.
//    The PRIMARY figure prices each material against the WHOLE WORLD's
//    supply (the roaming gatherer: every zone that can grant it, summed);
//    the single-zone figure (each material camped at its richest zone) is
//    kept beside it as information only, because single-zone farming was
//    accepted to slow down with the site rework (see the arm below).
//
// DELIBERATE SIMPLIFICATIONS, each named with its bias DIRECTION (they do
// not all point the same way; the per-bullet direction is what a tuner needs)
// - Daily-gated chains are excluded from the pool outright (the transitive
//   closure below): biases the hours UP at the margin, since a real player
//   COULD bank catalyst-day output into skill the model never counts. The
//   exclusion is the point: the pacing alarm measures the ungated ladder.
// - Common-rarity yields only: biases the hours UP. Every material row grants
//   1 unit on a common roll and 2 to 4 on a rarer one, so a real climb needs
//   fewer casts than this. Assuming the common row is the honest pessimistic
//   arm and keeps the derivation draw-free (no Rng, no seed hunting).
// - The rare-event yield multiplier is unmodeled: biases the hours UP. The
//   harvest grant multiplies yield by GATHER_RARE_EVENT_YIELD_MULT at
//   GATHER_RARE_EVENT_CHANCE, a flat ~1.04x on expected units per cast that
//   applies at any proficiency.
// - The proficiency YIELD growth is unmodeled: biases the hours UP by a
//   lot. gatherNodeGainMultiplier fires on every harvest, and the climb to
//   the later yield rungs completes well inside the casts the bill demands,
//   so a real player's per-cast yield rises through the very grind this
//   model prices at the floor rate. (Distinct from the access-climb bullet
//   below, which is about a separate design target, not yields.)
// - No self-signed reduction: biases the bill (and hours) UP. Every
//   requiredReagentCountFor call passes hasSelfSigned false, so the #1145
//   reduction a real crafter holding their own signed work would enjoy is
//   never applied.
// - stationType is ignored entirely: direction DOWN, of a piece with the
//   no-travel bullet below. Stations sit in hubs; reaching one costs walk
//   time this model does not price.
// - Zero hours for vendor and mob-drop reagents: biases DOWN. Those are a
//   gold cost and a kill count, not a harvest rate. They are still summed and
//   asserted non-empty, because a bill that became all-gathered or all-vendor
//   would be a different game and should redden here.
// - No travel, no node contention, no cast time: biases DOWN. The roaming
//   figure sums every granting zone as if the player stood in all of them at
//   once, so the walk between zones is unpriced; within one site the node
//   life plus rest (about 35 minutes) still dwarfs the cast (450 thorium
//   casts is roughly nineteen minutes of casting at GATHER_CAST_BASE_SEC),
//   so the site cycle stays the binding term per site.
// - The engine's floor rule is unmodeled: biases the hours UP. A zone never
//   lets fewer than its `min` sites stand, and a site that would rest below
//   that floor re-grows at once (a fresh node, the locks cleared), so real
//   sites rest less often than the mean-rest cycle assumes.
// - The mix is priced as its expected share: a site's grade is a fresh roll
//   each life, so over the hours this model prices, share x sites is the
//   expected number of that grade standing. Neutral on average.
// - The gathering-proficiency climb needed to work the later zones is not
//   priced. The design record tracks that separately (gathering 100 in 8 to
//   12 hours), and double-counting it here would conflate two targets.
// - Craft cast duration paces crafting but is not a material cost; the
//   gather figure below is materials-only so the total stays about the
//   gather target.
//
// MEASURED, at the time of writing: 150 crafts to the 125 cap (the design
// record's own figure, now derived rather than asserted), over four recipes
// spanning all four skillReq rungs, for a bill of 450 thorium_ore,
// 375 smithing_flux, 100 iron_ore, 100 rough_hide, 75 copper_ore,
// 50 bone_fragments and 25 arcanite_bar.
//
// Re-derived at the gathering site rework (8 sites per zone per kind in all
// fourteen zones, a node life of 30 minutes plus a 2 to 8 minute rest, the
// designer-accepted throughput change). The old model priced one material
// per tuned zone row against a flat per-node respawn; once the 1860 s lock
// ceiling stood in for that respawn it read 40.36 hours, which was neither
// model: the lock is not a respawn, and a zone's sites roll several grades.
// Priced per material against the site cycle, the ROAMING figure (the
// asserted one) is 8.36 gather hours: 4.79 thorium (Thornpeak's 85 percent
// share plus the ten wild zones' 60 percent each), 1.78 iron (every zone's
// tier 2 share), 1.79 copper (Eastbrook and the Farshore at 90 percent,
// Mirefen at 25, the wilds at 10), with the other 550 units free. Camping
// each material's richest single zone instead takes about 54 hours (38.6
// thorium at Thornpeak, 9.7 iron at Mirefen, 6.1 copper at Eastbrook): that
// figure is pinned as information only, because single-zone farming was
// accepted to slow down with the rework.
//
// The window asserted below is 5 to 10 hours, on the roaming figure. Wide
// enough that a legitimate small tune does not redden it, and the bite arms
// measure both ends: tripling the gathered half of every reagent list
// reaches 25.9 hours, trimming it to a third reaches 2.1, and halving site
// density reaches 16.7.
//
// READ THE FIGURE HONESTLY: it bounds the MODEL, not the player, and the UP
// biases dominate (measured in the QA round on the pre-rework model: the
// unmodeled rare-event multiplier, the real proficiency climb, and the
// self-signed reduction each cut the figure materially; the post-#2387
// Battlefield Experience credit lowers the craft count further and is
// deliberately unmodeled, another UP bias). Before the site rework the
// world-supply reading sat near 2.8 hours and the target MOVED to the
// measured band by the content pass's veto-able ruling (the review
// worklist's ledger; the pre-approved material-quantities lever stays named
// for the maintainer). The rework slowed world supply back into the middle
// of that band, and a tuner reaching for a lever should start from that
// reading.

import { describe, expect, it } from 'vitest';
import { GATHER_NODES } from '../src/sim/content/gather_nodes';
import { ORE_BY_TIER, ORE_ZONES } from '../src/sim/content/ore_sites';
import { craftMaxSkillFor } from '../src/sim/content/professions';
import { SITE_NODE_TYPES } from '../src/sim/content/site_kinds';
import { WOOD_BY_TIER, WOOD_ZONES } from '../src/sim/content/wood_sites';
import { ALL_RECIPES } from '../src/sim/data';
import { craftSkillGainMultiplier } from '../src/sim/professions/archetype';
import {
  isRecipeKnown,
  meetsComboRequirement,
  requiredReagentCountFor,
  resolveCraftForRecipe,
} from '../src/sim/professions/crafting';
import { NODE_HARVEST_TABLE } from '../src/sim/professions/gathering';
import { NODE_MATERIAL_TABLE, nodeMaterialFor } from '../src/sim/professions/gathering_materials';
import {
  MAKERS_EMBER_ITEM_ID,
  WYRMFALL_CORE_ITEM_ID,
} from '../src/sim/professions/masterwrought_materials';
import { teachTierMet } from '../src/sim/professions/training';
import type { ProfessionRecipeRecord } from '../src/sim/professions/types';
import { type CraftSkills, emptyCraftSkills, gainCraftSkill } from '../src/sim/professions/wheel';
import {
  TREE_CHOP_LOCK_SEC,
  TREE_LIFE_SEC,
  TREE_REST_MAX_SEC,
  TREE_REST_MIN_SEC,
} from '../src/sim/professions/wood_trees';
import { Sim } from '../src/sim/sim';
import type { GatherNodeType } from '../src/sim/types';

const CRAFT = 'armorcrafting';

// The per-craft base skill amount. crafting.ts keeps CRAFT_SKILL_GAIN
// private, so this mirrors it, and the calibration arm below pins the mirror
// against a REAL craft through resolveCraftForRecipe rather than trusting it.
const BASE_GAIN_PER_CRAFT = 1;

interface Attunement {
  activeArchetype: string;
  pairedMajor: string | null;
  hobbyCraft: string | null;
}

interface CraftMeta {
  archetype: Attunement;
  craftSkills: CraftSkills;
}

function metaOf(sim: Sim, pid: number): CraftMeta {
  return (sim as unknown as { players: Map<number, CraftMeta> }).players.get(pid)!;
}

function ctxOf(sim: Sim) {
  return (sim as unknown as { ctx: Parameters<typeof resolveCraftForRecipe>[0] }).ctx;
}

/** The attuned-pair fixture, read off a real Sim rather than assembled by
 *  hand: acceptArchetypeQuest is what a character actually goes through, and
 *  it is what decides the paired major and the persisted hobby. Taking it
 *  from the live call means a change to the default-pair rule flows into this
 *  derivation instead of being papered over by a hand-written literal. */
function attunedArmorcrafter(): Attunement {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false });
  sim.acceptArchetypeQuest(CRAFT);
  return metaOf(sim, sim.playerId).archetype;
}

type SiteKind = 'wood' | 'ore';
type Grade = 1 | 2 | 3;

/** The site tables per kind, read live: which zones carry sites, each zone's
 *  grade mix (percent per grade), and the material each grade gives. */
const SITE_TABLES: Readonly<
  Record<
    SiteKind,
    {
      zones: Readonly<Record<string, { mix: readonly [number, number, number] }>>;
      byTier: Readonly<Record<Grade, string>>;
    }
  >
> = {
  wood: { zones: WOOD_ZONES, byTier: WOOD_BY_TIER },
  ore: { zones: ORE_ZONES, byTier: ORE_BY_TIER },
};

/** One site's cycle as one player sees it: a node stands for TREE_LIFE_SEC (and
 *  is worked once in that life), then rests a uniform TREE_REST_MIN_SEC to
 *  TREE_REST_MAX_SEC before the next node stands. */
const SITE_CYCLE_SEC = TREE_LIFE_SEC + (TREE_REST_MIN_SEC + TREE_REST_MAX_SEC) / 2;

interface ZoneSupply {
  type: GatherNodeType;
  zoneId: string;
  /** Harvests of THIS material one player can take here per hour:
   *  sites x mix share x 3600 / SITE_CYCLE_SEC. */
  harvestsPerHour: number;
  /** Units one COMMON-rarity harvest yields (the zone's NODE_MATERIAL_TABLE row). */
  unitsPerCast: number;
}

/** Every zone and site kind that can grant this material, each with its own
 *  per-player rate. Inverted from the live site tables, so a mix retune, a
 *  site-count change, a life or rest change, or a new grade-to-material
 *  mapping all move every hour figure in this file. Empty for a material no
 *  site grants (a vendor or mob-drop reagent, priced at zero hours). */
const SUPPLY_CACHE = new Map<string, readonly ZoneSupply[]>();
function supplyOf(itemId: string): readonly ZoneSupply[] {
  const cached = SUPPLY_CACHE.get(itemId);
  if (cached) return cached;
  const out: ZoneSupply[] = [];
  for (const type of Object.keys(SITE_TABLES) as SiteKind[]) {
    const table = SITE_TABLES[type];
    for (const [zoneId, zone] of Object.entries(table.zones)) {
      let share = 0;
      for (const grade of [1, 2, 3] as const) {
        if (table.byTier[grade] === itemId) share += zone.mix[grade - 1];
      }
      if (share <= 0) continue;
      const sites = GATHER_NODES.filter((n) => n.zoneId === zoneId && n.type === type).length;
      if (sites === 0) continue;
      out.push({
        type,
        zoneId,
        harvestsPerHour: (sites * (share / 100) * 3600) / SITE_CYCLE_SEC,
        unitsPerCast: nodeMaterialFor(type, zoneId).qtyByRarity.common,
      });
    }
  }
  // A kind still on the static path (not in SITE_NODE_TYPES) is priced the base
  // game's way: every row in the zone respawns on its flat timer.
  for (const [type, byZone] of Object.entries(NODE_MATERIAL_TABLE) as [
    GatherNodeType,
    Record<string, { itemId: string }>,
  ][]) {
    if ((SITE_NODE_TYPES as readonly string[]).includes(type)) continue;
    for (const [zoneId, row] of Object.entries(byZone)) {
      if (row.itemId !== itemId) continue;
      const rows = GATHER_NODES.filter((n) => n.zoneId === zoneId && n.type === type).length;
      if (rows === 0) continue;
      out.push({
        type,
        zoneId,
        harvestsPerHour: (rows * 3600) / NODE_HARVEST_TABLE[type].respawnSeconds,
        unitsPerCast: nodeMaterialFor(type, zoneId).qtyByRarity.common,
      });
    }
  }
  SUPPLY_CACHE.set(itemId, out);
  return out;
}

function isGathered(itemId: string): boolean {
  return supplyOf(itemId).length > 0;
}

/** The ROAMING rate (the primary model): units an hour with every granting
 *  zone worked, summed across the world. */
function roamingUnitsPerHour(itemId: string): number {
  return supplyOf(itemId).reduce((sum, s) => sum + s.harvestsPerHour * s.unitsPerCast, 0);
}

/** The SINGLE-ZONE rate (information only): units an hour camping this
 *  material's richest zone alone. */
function singleZoneUnitsPerHour(itemId: string): number {
  return Math.max(0, ...supplyOf(itemId).map((s) => s.harvestsPerHour * s.unitsPerCast));
}

interface MasteryDerivation {
  cap: number;
  crafts: number;
  finalSkill: number;
  /** Units of each reagent id the whole climb consumes. */
  bill: Map<string, number>;
  /** How many crafts each recipe id contributed. */
  recipeUse: Map<string, number>;
  /** ROAMING hours attributable to each gathered material id (the primary
   *  model: whole-world supply). */
  gatherHoursByMaterial: Map<string, number>;
  gatherHours: number;
  /** SINGLE-ZONE hours per material (each camped at its richest zone);
   *  information only, see the arm that pins it. */
  singleZoneHoursByMaterial: Map<string, number>;
  singleZoneHours: number;
  /** Units of vendor and mob-drop reagents, priced at zero hours. */
  nonGatheredUnits: number;
}

/** Walk one craft from skill 0 to its content cap, recipe by recipe, and
 *  return the crafts, the bill, and the gather hours the bill implies.
 *
 *  `pool` is a parameter rather than a closed-over constant so the bite arm
 *  at the bottom of this file can re-run the identical derivation over a
 *  deliberately inflated or trimmed recipe table and show the asserted
 *  window actually excludes it. */
function deriveMastery(pool: ProfessionRecipeRecord[], attunement: Attunement): MasteryDerivation {
  const { activeArchetype, pairedMajor, hobbyCraft } = attunement;
  const cap = craftMaxSkillFor(CRAFT);
  const skills: CraftSkills = emptyCraftSkills();
  const bill = new Map<string, number>();
  const recipeUse = new Map<string, number>();
  let crafts = 0;

  const unitsOf = (recipe: ProfessionRecipeRecord, gatheredOnly: boolean): number =>
    recipe.reagents.reduce(
      (total, reagent) =>
        gatheredOnly && !isGathered(reagent.itemId)
          ? total
          : total + requiredReagentCountFor(false, reagent, skills, CRAFT).count,
      0,
    );

  // A hard iteration bound so a gain curve that stops advancing (or a future
  // edit that makes one craft grant an ever-shrinking sliver) fails the
  // reached-the-cap assertion instead of hanging the suite.
  const maxCrafts = 100000;
  while ((skills[CRAFT] ?? 0) < cap && crafts < maxCrafts) {
    let best: ProfessionRecipeRecord | null = null;
    let bestGain = 0;
    let bestGathered = Number.POSITIVE_INFINITY;
    let bestTotal = Number.POSITIVE_INFINITY;
    for (const recipe of pool) {
      // Availability mirrors production's acquisition model, not just its
      // tier check: a non-grandfathered recipe is learnable only through a
      // trainer (teachTierMet gates the tier; the acquisition list gates the
      // ROUTE). Without the route check, flipping a climb recipe to
      // drop-acquired would leave this model walking a recipe no player can
      // learn while reporting its hours as authoritative.
      const known =
        isRecipeKnown(undefined, recipe) ||
        (teachTierMet(recipe, skills) && (recipe.acquisition?.includes('trainer') ?? false));
      if (!known) continue;
      if (!meetsComboRequirement(skills, recipe, activeArchetype, pairedMajor, hobbyCraft))
        continue;
      const gain = craftSkillGainMultiplier(
        skills,
        activeArchetype,
        pairedMajor,
        CRAFT,
        hobbyCraft,
        recipe.skillReq,
      );
      if (gain <= 0) continue;
      const gathered = unitsOf(recipe, true);
      const total = unitsOf(recipe, false);
      const better =
        best === null ||
        gain > bestGain ||
        (gain === bestGain &&
          (gathered < bestGathered ||
            (gathered === bestGathered &&
              (total < bestTotal || (total === bestTotal && recipe.id < best.id)))));
      if (better) {
        best = recipe;
        bestGain = gain;
        bestGathered = gathered;
        bestTotal = total;
      }
    }
    // No recipe teaches anything any more: the climb has stalled below the
    // cap, and the finalSkill assertion is what reports it.
    if (!best) break;
    for (const reagent of best.reagents) {
      const count = requiredReagentCountFor(false, reagent, skills, CRAFT).count;
      bill.set(reagent.itemId, (bill.get(reagent.itemId) ?? 0) + count);
    }
    recipeUse.set(best.id, (recipeUse.get(best.id) ?? 0) + 1);
    gainCraftSkill(skills, CRAFT, BASE_GAIN_PER_CRAFT * bestGain);
    crafts++;
  }

  const gatherHoursByMaterial = new Map<string, number>();
  const singleZoneHoursByMaterial = new Map<string, number>();
  let nonGatheredUnits = 0;
  for (const [itemId, units] of bill) {
    if (!isGathered(itemId)) {
      nonGatheredUnits += units;
      continue;
    }
    gatherHoursByMaterial.set(itemId, units / roamingUnitsPerHour(itemId));
    singleZoneHoursByMaterial.set(itemId, units / singleZoneUnitsPerHour(itemId));
  }
  const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

  return {
    cap,
    crafts,
    finalSkill: skills[CRAFT] ?? 0,
    bill,
    recipeUse,
    gatherHoursByMaterial,
    gatherHours: sum(gatherHoursByMaterial),
    singleZoneHoursByMaterial,
    singleZoneHours: sum(singleZoneHoursByMaterial),
    nonGatheredUnits,
  };
}

// Daily-gated chains stay OUT of the mastery pool: the model's tie-break
// counts GATHERED units only, so a crafted daily-gated reagent (the
// Quickening Catalyst) costs it nothing while being hard-capped at one per
// character per reset day. Left in, the Phase 07 forgefold row reads as the
// cheapest skill-75 rung via a path no leveling player can walk (75
// catalyst-days for the rung's crafts). The pacing alarm keeps measuring
// the ungated ladder. The gate is TRANSITIVE (phase 08): an output whose
// recipe consumes a daily-gated output is itself daily-gated (the apex rows
// consume the intermediates, which consume the catalyst; one apex piece is
// 3 catalyst-days), so the closure keeps every rung of the chain out, not
// just the catalyst's direct consumers.
const DAILY_GATED_OUTPUT_IDS = new Set(
  ALL_RECIPES.filter((r) => r.oncePerDay).map((r) => r.resultItemId),
);
for (let grew = true; grew; ) {
  grew = false;
  for (const r of ALL_RECIPES) {
    if (DAILY_GATED_OUTPUT_IDS.has(r.resultItemId)) continue;
    if (r.reagents.some((reagent) => DAILY_GATED_OUTPUT_IDS.has(reagent.itemId))) {
      DAILY_GATED_OUTPUT_IDS.add(r.resultItemId);
      grew = true;
    }
  }
}
const ARMORCRAFTING_RECIPES = ALL_RECIPES.filter(
  (recipe) =>
    recipe.professionId === CRAFT &&
    !recipe.oncePerDay &&
    !recipe.reagents.some((reagent) => DAILY_GATED_OUTPUT_IDS.has(reagent.itemId)),
);
// The climb never assumes a drop manual is already owned. Its expectation
// must use the same acquisition scope as deriveMastery, even when a raid
// recipe has no daily-crafted intermediate and therefore stays in the pool.
const LEARNABLE_ARMORCRAFTING_RECIPES = ARMORCRAFTING_RECIPES.filter(
  (recipe) => isRecipeKnown(undefined, recipe) || recipe.acquisition?.includes('trainer'),
);

describe('the daily-gate exclusion actually excludes (filter liveness)', () => {
  it('the gated chain is derived non-empty and the forgefold row is out of the pool', () => {
    // Without these two pins a rename of oncePerDay or a re-key of the
    // catalyst turns both filter arms into silent no-ops and the gated row
    // re-enters the pool inside the window's slack (review round).
    expect(DAILY_GATED_OUTPUT_IDS.has('quickening_catalyst')).toBe(true);
    expect(ARMORCRAFTING_RECIPES.length).toBeGreaterThan(0);
    expect(ARMORCRAFTING_RECIPES.map((r) => r.id)).not.toContain('recipe_forgefold_plating');
  });

  it('the closure reaches the apex rung: second-hop chain members stay out (phase 08)', () => {
    // The apex rows never touch the catalyst directly; without the closure
    // they enter the POOL, and the pool feeds the EXPECTATION side of the
    // climb pin (the top rung would read 100 while the walk still tops at
    // 75, since drop-taught rows fail the known-recipe gate and can never be
    // crafted by the model anyway). The failure lives in the expectation,
    // not the walk; exactly how this arm was born.
    expect(DAILY_GATED_OUTPUT_IDS.has('forgefold_plating')).toBe(true);
    expect(DAILY_GATED_OUTPUT_IDS.has('forgefold_legguards')).toBe(true);
    // The EXACT excluded armorcrafting set, so a third apex row (or a lost
    // exclusion) reds by name rather than hiding behind two spot negatives.
    const excluded = ALL_RECIPES.filter(
      (r) => r.professionId === CRAFT && !ARMORCRAFTING_RECIPES.includes(r) && !r.oncePerDay,
    )
      .map((r) => r.id)
      .sort();
    expect(excluded).toEqual([
      'recipe_forgefold_legguards',
      'recipe_forgefold_plating',
      'recipe_spiritweld_girdle',
      'recipe_wardspeaker_sabatons',
    ]);
  });

  it('the closure premises hold: unique producers, and no cadence gate it cannot see', () => {
    // Premise 1: the closure marks an ITEM gated when SOME producing recipe
    // consumes a gated reagent, which is sound only while resultItemId is
    // one-to-one across the catalog (a second ungated producer of the same
    // id would be wrongly excluded).
    const outputs = ALL_RECIPES.map((r) => r.resultItemId);
    expect(new Set(outputs).size).toBe(outputs.length);
    // Premise 2: oncePerDay is the only cadence gate the closure can SEE,
    // but the packet ships two more it cannot (wyrmfall_core's income is
    // per character per source per reset day, beside its ungated marks
    // vendor channel; makers_ember is weekly). Both are consumed only by
    // rows the closure already excludes; the day an ungated pool recipe
    // consumes either, this tripwire forces the model to learn the
    // material-level gates. The ids come from the OWNING module's
    // constants, never literals: a rename would silently disarm a negative
    // assertion (the literal-arm trap).
    for (const recipe of ARMORCRAFTING_RECIPES) {
      for (const reagent of recipe.reagents) {
        expect(
          [WYRMFALL_CORE_ITEM_ID, MAKERS_EMBER_ITEM_ID],
          `${recipe.id} ${reagent.itemId}`,
        ).not.toContain(reagent.itemId);
      }
    }
  });
});
const ATTUNEMENT = attunedArmorcrafter();
const RUN = deriveMastery(ARMORCRAFTING_RECIPES, ATTUNEMENT);

// The asserted window, in ROAMING hours. Sits either side of the measured
// 8.36 with room for a modest tune in both directions; the bite arms below show each
// bound is reachable by a real edit rather than sitting at slack.
const MIN_GATHER_HOURS = 5;
const MAX_GATHER_HOURS = 10;

describe('armorcrafting mastery derives from the live tables (R13)', () => {
  it('the fixture is a real attuned pair, so armorcrafting is uncapped by the empowerment ceiling', () => {
    // The premise every number below rests on, asserted rather than assumed:
    // a dormant craft is ceilinged at the common tier and its gain would zero
    // out long before the cap, which would silently turn every hour figure
    // here into a measurement of a stalled climb.
    expect(ATTUNEMENT.activeArchetype).toBe(CRAFT);
    expect(ATTUNEMENT.pairedMajor).not.toBe(CRAFT);
    expect(ATTUNEMENT.pairedMajor).not.toBeNull();
    // Uncapped means the top recipe tier in the pool still teaches at the top
    // of the climb, which is what lets the walk reach the cap at all.
    const topSkillReq = Math.max(
      ...LEARNABLE_ARMORCRAFTING_RECIPES.map((recipe) => recipe.skillReq),
    );
    expect(
      craftSkillGainMultiplier(
        { [CRAFT]: RUN.cap - 1 },
        ATTUNEMENT.activeArchetype,
        ATTUNEMENT.pairedMajor,
        CRAFT,
        ATTUNEMENT.hobbyCraft,
        topSkillReq,
      ),
    ).toBeGreaterThan(0);
  });

  it('the base gain the model applies is the one a real craft grants', () => {
    // Anti-rot: BASE_GAIN_PER_CRAFT mirrors crafting.ts's private
    // CRAFT_SKILL_GAIN, and a mirror nobody checks is a literal waiting to
    // drift. Run one genuine craft at full multiplier through the real
    // resolver and read the applied delta back off the player's skills.
    const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false });
    const pid = sim.playerId;
    sim.acceptArchetypeQuest(CRAFT);
    const meta = metaOf(sim, pid);
    // A grandfathered, station-free armorcrafting recipe so the craft is
    // admitted on materials alone; skill 0 against a tier-0 recipe is the
    // full-multiplier arm of the curve.
    const recipe = ARMORCRAFTING_RECIPES.find(
      (candidate) =>
        candidate.skillReq === 0 &&
        candidate.stationType === undefined &&
        !candidate.comboRequirement &&
        (candidate.acquisition ?? []).length === 0,
    );
    expect(recipe, 'no grandfathered station-free armorcrafting recipe').toBeDefined();
    for (const reagent of recipe!.reagents) sim.addItem(reagent.itemId, reagent.count, pid);
    expect(meta.craftSkills[CRAFT]).toBe(0);
    expect(
      craftSkillGainMultiplier(
        meta.craftSkills,
        ATTUNEMENT.activeArchetype,
        ATTUNEMENT.pairedMajor,
        CRAFT,
        ATTUNEMENT.hobbyCraft,
        recipe!.skillReq,
      ),
    ).toBe(1);
    const result = resolveCraftForRecipe(ctxOf(sim), pid, recipe!);
    expect(result.ok, `calibration craft denied: ${JSON.stringify(result)}`).toBe(true);
    expect(meta.craftSkills[CRAFT]).toBe(BASE_GAIN_PER_CRAFT);

    // Second calibration point, OFF the full-multiplier peak: the pin above
    // only meets the real gain site where the multiplier is exactly 1, so a
    // formula-shape change that coincides there but diverges below it (a
    // floor, a rounding, a different gray-out curve) would slip past. Find
    // the first skill where this recipe's multiplier is genuinely partial
    // and pin the real craft's delta against the same product the model
    // applies.
    let partialSkill = -1;
    let partial = 0;
    for (let s = 1; s < craftMaxSkillFor(CRAFT); s++) {
      const m = craftSkillGainMultiplier(
        { ...meta.craftSkills, [CRAFT]: s },
        ATTUNEMENT.activeArchetype,
        ATTUNEMENT.pairedMajor,
        CRAFT,
        ATTUNEMENT.hobbyCraft,
        recipe!.skillReq,
      );
      if (m > 0 && m < 1) {
        partialSkill = s;
        partial = m;
        break;
      }
    }
    expect(partialSkill, 'a partial-multiplier rung exists for the recipe').toBeGreaterThan(0);
    meta.craftSkills[CRAFT] = partialSkill;
    for (const reagent of recipe!.reagents) sim.addItem(reagent.itemId, reagent.count, pid);
    const second = resolveCraftForRecipe(ctxOf(sim), pid, recipe!);
    expect(second.ok, `partial-point craft denied: ${JSON.stringify(second)}`).toBe(true);
    expect(meta.craftSkills[CRAFT]).toBeCloseTo(partialSkill + BASE_GAIN_PER_CRAFT * partial, 10);
  });

  it('the walk reaches the cap in a finite, non-trivial number of crafts', () => {
    // Non-vacuity for everything after this: a climb that stalled short of
    // the cap, or one that finished in a handful of crafts, would make the
    // bill and the hour window meaningless rather than merely wrong.
    expect(RUN.finalSkill).toBe(RUN.cap);
    expect(Number.isFinite(RUN.crafts)).toBe(true);
    // The bare non-vacuity floor, kept separate from the band below because a
    // band is a tuning knob and this is not: however the numbers are retuned,
    // a craft ladder that caps out in under twenty crafts is not a ladder.
    expect(RUN.crafts).toBeGreaterThan(20);
    // The design record's own figure ("Full armorcrafting mastery is 150
    // crafts", docs/design/professions-tuning-packet.md), now derived. The
    // band rather than the literal, so a one-recipe reshuffle does not
    // redden it but a gain-curve retune does.
    expect(RUN.crafts).toBeGreaterThanOrEqual(120);
    expect(RUN.crafts).toBeLessThanOrEqual(200);
  });

  it('the climb spans several rungs, not one recipe repeated to the cap', () => {
    // Without this, a bill edit to any recipe the optimizer stopped choosing
    // would move nothing here and the file would silently stop covering the
    // ladder it claims to walk.
    expect(RUN.recipeUse.size).toBeGreaterThanOrEqual(3);
    const rungs = new Set(
      [...RUN.recipeUse.keys()].map(
        (id) => ARMORCRAFTING_RECIPES.find((recipe) => recipe.id === id)!.skillReq,
      ),
    );
    expect(rungs.size).toBeGreaterThanOrEqual(3);
    // And the top rung is genuinely reached: the climb does not plateau on
    // mid-tier recipes and coast to the cap.
    expect(Math.max(...rungs)).toBe(
      Math.max(...LEARNABLE_ARMORCRAFTING_RECIPES.map((r) => r.skillReq)),
    );
  });

  it('does not price raid-only collections as a free shortcut through the trainer ladder', () => {
    const raidRecipes = ARMORCRAFTING_RECIPES.filter((recipe) =>
      recipe.acquisition?.includes('drop'),
    );
    expect(raidRecipes).toHaveLength(12);
    for (const recipe of raidRecipes) {
      expect(recipe.skillReq, recipe.id).toBe(100);
      expect(LEARNABLE_ARMORCRAFTING_RECIPES, recipe.id).not.toContain(recipe);
      expect(RUN.recipeUse.has(recipe.id), recipe.id).toBe(false);
    }
    expect(RUN.bill.has('lastflame_core')).toBe(false);
    expect(Math.max(...LEARNABLE_ARMORCRAFTING_RECIPES.map((recipe) => recipe.skillReq))).toBe(75);
  });

  it('the bill draws on several distinct gathered materials and on non-gathered ones too', () => {
    const gathered = [...RUN.gatherHoursByMaterial.keys()];
    expect(gathered.length).toBeGreaterThanOrEqual(2);
    // Every gathered line carries real time; a zero-hour entry would mean a
    // material was counted as gathered but priced at nothing.
    for (const itemId of gathered) {
      expect(RUN.gatherHoursByMaterial.get(itemId), itemId).toBeGreaterThan(0);
    }
    // The vendor and mob-drop half is real and is deliberately free in this
    // model. Asserted non-zero so the "gathered materials dominate" premise
    // stays a measured fact: if the bill ever became all-gathered, the hour
    // figure would jump and this arm names why.
    expect(RUN.nonGatheredUnits).toBeGreaterThan(0);
    // Every gathered line in the bill reached the hour total and nothing else
    // did. Scope stated honestly: both sides of this equality derive from the
    // model's own loop, so it checks deriveMastery's INTERNAL consistency (a
    // material dropped from or double-counted in the hour map while the bill
    // lists it), never production. The production-facing teeth are the
    // mechanism literals in the pin arm below.
    const billed = [...RUN.bill.keys()].filter((itemId) => isGathered(itemId));
    expect(new Set(gathered)).toEqual(new Set(billed));
    const recomputed = billed.reduce(
      (hours, itemId) => hours + RUN.bill.get(itemId)! / roamingUnitsPerHour(itemId),
      0,
    );
    expect(RUN.gatherHours).toBeCloseTo(recomputed, 10);
    // And the split is real on both sides: the non-gathered ids are exactly
    // the bill's remainder, so a reagent cannot be priced twice or not at all.
    expect(billed.length).toBeLessThan(RUN.bill.size);
  });

  it('the supply model reads the live site engine, not a respawn timer', () => {
    // Every site kind is priced from its site table; any other kind
    // NODE_MATERIAL_TABLE grants stays on the static path and is priced by its
    // flat respawn (supplyOf).
    expect(new Set(Object.keys(SITE_TABLES))).toEqual(new Set(SITE_NODE_TYPES));
    // The cycle is the node life plus the MEAN rest, read live: 30 minutes of
    // life and a 2 to 8 minute rest at the time of writing, 2,100 s.
    expect(SITE_CYCLE_SEC).toBe(TREE_LIFE_SEC + (TREE_REST_MIN_SEC + TREE_REST_MAX_SEC) / 2);
    expect(SITE_CYCLE_SEC).toBe(2100);
    // The per-player lock ceiling is NOT the supply term: pricing the 1860 s
    // ceiling as a respawn is what produced the 40.36 hour misreading this
    // model replaced. Pinned apart so the two cannot be conflated silently.
    expect(TREE_CHOP_LOCK_SEC).toBe(TREE_LIFE_SEC + 60);
    expect(SITE_CYCLE_SEC).not.toBe(TREE_CHOP_LOCK_SEC);
    // Supply spans zones: every billed material is granted by more than one
    // zone (the per-material pricing is the point), and thorium by Thornpeak
    // plus every wild zone.
    for (const itemId of RUN.gatherHoursByMaterial.keys()) {
      expect(supplyOf(itemId).length, itemId).toBeGreaterThan(1);
    }
    const thoriumZones = supplyOf('thorium_ore').map((s) => s.zoneId);
    expect(thoriumZones).toContain('thornpeak_heights');
    expect(thoriumZones.length).toBe(
      Object.values(ORE_ZONES).filter((zone) => zone.mix[2] > 0).length,
    );
    // And one site's rate is exactly sites x share x 3600 / cycle: Eastbrook's
    // copper share (tier 1) across its ore sites.
    const eastbrookCopper = supplyOf('copper_ore').find((s) => s.zoneId === 'eastbrook_vale');
    const eastbrookOreSites = GATHER_NODES.filter(
      (n) => n.zoneId === 'eastbrook_vale' && n.type === 'ore',
    ).length;
    expect(eastbrookOreSites).toBeGreaterThan(0);
    expect(eastbrookCopper?.harvestsPerHour).toBeCloseTo(
      (eastbrookOreSites * (ORE_ZONES.eastbrook_vale.mix[0] / 100) * 3600) / SITE_CYCLE_SEC,
      10,
    );
  });

  it('mastery lands inside the derived gather-hour window (roaming, the primary model)', () => {
    // The headline. A reagent-bill edit, a gain-curve retune, a site-count,
    // mix, life or rest change, or a specialization-discount tune all move
    // this number, and the bite arms below show the bounds are reachable.
    expect(
      RUN.gatherHours,
      `derived ${RUN.gatherHours.toFixed(2)} roaming gather hours from ${RUN.crafts} crafts; bill ${[
        ...RUN.bill.entries(),
      ]
        .map(([id, n]) => `${id} x${n}`)
        .join(', ')}`,
    ).toBeGreaterThanOrEqual(MIN_GATHER_HOURS);
    expect(RUN.gatherHours).toBeLessThanOrEqual(MAX_GATHER_HOURS);
  });

  it('single-zone camping is slower than the window (informational, accepted)', () => {
    // INFORMATION, not a target. Camping each material at its richest single
    // zone (Thornpeak for thorium, Mirefen for iron, Eastbrook or the Farshore
    // for copper) measured about 54 hours at the site rework: the designer
    // accepted that single-zone farming slows down (eight sites a zone, one
    // harvest per node life) while roaming stays inside the window above.
    // Pinned so the relation stays visible: the single-zone figure is above
    // the window (so this arm reds if a retune quietly makes camping one zone
    // the fast path again) and can never be faster than roaming, which sums
    // the same zones and more.
    expect(RUN.singleZoneHours).toBeGreaterThan(MAX_GATHER_HOURS);
    expect(RUN.singleZoneHours).toBeGreaterThan(RUN.gatherHours);
    for (const [itemId, hours] of RUN.singleZoneHoursByMaterial) {
      expect(hours, itemId).toBeGreaterThanOrEqual(RUN.gatherHoursByMaterial.get(itemId)!);
    }
    expect([...RUN.singleZoneHoursByMaterial.keys()].sort()).toEqual(
      [...RUN.gatherHoursByMaterial.keys()].sort(),
    );
    const round2 = (m: Map<string, number>) =>
      Object.fromEntries([...m].map(([id, h]) => [id, Number(h.toFixed(2))]));
    process.stdout.write(
      `[mastery-gather-hours] ${JSON.stringify({
        roaming: Number(RUN.gatherHours.toFixed(2)),
        roamingByMaterial: round2(RUN.gatherHoursByMaterial),
        singleZone: Number(RUN.singleZoneHours.toFixed(2)),
        singleZoneByMaterial: round2(RUN.singleZoneHoursByMaterial),
      })}
`,
    );
  });

  it('the window bites: inflating or trimming the reagent bill leaves it', () => {
    // The assertion above is only worth having if it can fail. Re-run the
    // identical derivation over a scaled copy of the real recipe table and
    // show both bounds are reachable. Scaling only the GATHERED reagents,
    // because those are the ones the hour figure is a function of.
    const scaled = (factor: number): ProfessionRecipeRecord[] =>
      ARMORCRAFTING_RECIPES.map((recipe) => ({
        ...recipe,
        reagents: recipe.reagents.map((reagent) =>
          isGathered(reagent.itemId)
            ? { ...reagent, count: Math.max(1, Math.round(reagent.count * factor)) }
            : reagent,
        ),
      }));

    const inflated = deriveMastery(scaled(3), ATTUNEMENT);
    expect(inflated.crafts).toBe(RUN.crafts); // the gain curve is untouched
    expect(inflated.gatherHours).toBeGreaterThan(MAX_GATHER_HOURS);

    const trimmed = deriveMastery(scaled(0.34), ATTUNEMENT);
    expect(trimmed.crafts).toBe(RUN.crafts);
    expect(trimmed.gatherHours).toBeLessThan(MIN_GATHER_HOURS);
  });

  it('the window bites on the supply side too: halving site density leaves it', () => {
    // The other lever the hour figure rides on. Recomputing the total against
    // a halved world supply says something real about the SHIPPED bill: the
    // headroom between the measured total and the upper bound is less than a
    // factor of two, so a site-count, mix or cycle change of that size
    // reddens the window rather than sliding under it. If the bill ever
    // shrank far enough for that to stop holding, this arm reports it.
    let halvedDensityHours = 0;
    for (const [itemId, units] of RUN.bill) {
      if (!isGathered(itemId)) continue;
      halvedDensityHours += units / (roamingUnitsPerHour(itemId) / 2);
    }
    expect(halvedDensityHours).toBeGreaterThan(MAX_GATHER_HOURS);
  });

  it('pins the mechanisms the window is too wide to feel', () => {
    // The [5, 10] window is a balance ALARM, not a mechanism guard: removing
    // the specialization material discount landed the pre-rework model at 8.61
    // hours and deleting the tier gain curve at 5.56, both comfortably inside
    // the window (hand-run mutations, QA round). These literals are the
    // mechanism teeth. A deliberate retune updates them consciously; a
    // silently deleted mechanic reddens them.
    //
    // Discount ON: the specialized rungs charge the discounted thorium bill,
    // and the lower rungs' bills are pinned too, so the bottom half of the
    // ladder (which consumes no thorium at all) cannot reshape silently
    // under the window either.
    expect(RUN.bill.get('thorium_ore')).toBe(450);
    // 100 again since the 11l QA: the 11l build's trophy row recipe_hobnail_boots
    // (iron 3 gathered; its bogiron trophy and flux were non-gathered, so free
    // in this model) had won the rung-25 fewest-gathered tie-break at 75, and
    // the QA excluded the bogiron nugget and deleted that row, so the previous
    // pick's 4 iron per craft is back.
    expect(RUN.bill.get('iron_ore')).toBe(100);
    // The 100 rests on WHICH row won the rung, so the winner is pinned by id
    // AND exact use count beside it (25, the whole rung-25 allotment), the
    // shape the 11l build established for its hobnail row: a different pick
    // that happened to bill 4 iron would keep the literal green while the
    // comment above named the wrong recipe, and a presence check alone would
    // pass a row that won only part of the rung. Measured at the 11l QA.
    expect(RUN.recipeUse.get('recipe_ironlink_spaulders')).toBe(25);
    expect(RUN.bill.get('copper_ore')).toBe(75);
    // Gain curve ON: the whole per-rung craft vector, not just the top rung.
    const craftsPerRung = new Map<number, number>();
    for (const [id, uses] of RUN.recipeUse) {
      const rung = ARMORCRAFTING_RECIPES.find((r) => r.id === id)?.skillReq ?? -1;
      craftsPerRung.set(rung, (craftsPerRung.get(rung) ?? 0) + uses);
    }
    expect([...craftsPerRung.entries()].sort(([a], [b]) => a - b)).toEqual([
      [0, 25],
      [25, 25],
      [50, 25],
      [75, 75],
    ]);
    // And the dominant gathered line reaches the hour total through a real
    // per-material figure (the split assertion above only checks the model's
    // own internal consistency; this is the production-facing number).
    expect(RUN.gatherHoursByMaterial.get('thorium_ore')).toBeCloseTo(4.79, 2);
  });

  it('the self-signed reduction the model deliberately skips is itself alive', () => {
    // The walk prices hasSelfSigned false everywhere (a stated UP bias), so
    // nothing in the derivation would notice the #1145 reduction being
    // deleted. Pin the reduction directly: a self-signed crafter pays one
    // unit less on a multi-unit reagent, never below one.
    const recipe = ARMORCRAFTING_RECIPES.find((r) =>
      r.reagents.some((reagent) => reagent.count > 1),
    );
    expect(recipe, 'a multi-unit reagent recipe exists').toBeDefined();
    const reagent = recipe!.reagents.find((r) => r.count > 1)!;
    const skills = emptyCraftSkills();
    const withSigned = requiredReagentCountFor(true, reagent, skills, CRAFT).count;
    const without = requiredReagentCountFor(false, reagent, skills, CRAFT).count;
    expect(withSigned).toBe(without - 1);
    // And the floor: a single-unit reagent never discounts below one.
    const single = requiredReagentCountFor(
      true,
      { itemId: reagent.itemId, count: 1 },
      skills,
      CRAFT,
    );
    expect(single.count).toBe(1);
  });
});
