// Gathering profession content (data-as-code, exempt from module-first size
// rules per root CLAUDE.md: this is a declarative table, not logic). Starter
// set was Mining, Logging, Herbalism; Fishing (Professions 2.0) and Farming
// (the farming program, ungainable until its growth phase ships) joined
// later. The state and gain logic live in
// ../professions/gathering.ts behind the SimContext seam. `icon` is a plain
// identifier (no emoji glyph, per the repo copy rule); a future UI surface
// resolves it to a procedural icon the same way ability/item icons do.
//
// Each def extends the settled `ProfessionRecord` shape (src/sim/professions/
// types.ts, from #1164) with the display metadata (name/icon/description)
// the `/dev gather` chat cheat and a future UI need; category/maxSkill are
// the fields later profession issues (#1120/#1125/#1126/#1140) read against.
// maxSkill (Professions 2.0) is an ENFORCED per-profession cap over
// the classic skill scale: it ends where shipped content ends and rises with
// future zones by data edit alone. Enforcement lives at the four gain/load
// arms (wheel.ts gainCraftSkill/normalizeCraftSkills, gathering.ts
// drainGatheringGrants/normalizeGatheringProficiency); at cap, actions still
// resolve, proc, and yield, only skill gain stops.

import { EASTBROOK_STATIONS_BY_ID } from '../eastbrook_layout';
import { FENBRIDGE_STATIONS_BY_ID } from '../fenbridge_layout';
import type { ProfessionRecord } from '../professions/types';
import type { StationDef, StationType } from '../types';
import { ZONE1_ZONE } from './zone1';
import { ZONE2_ZONE } from './zone2';
import { ZONE3_ZONE } from './zone3';

export type GatheringProfessionId = 'mining' | 'logging' | 'herbalism' | 'fishing' | 'farming';

export interface GatheringProfessionDef extends ProfessionRecord {
  id: GatheringProfessionId;
  name: string;
  icon: string;
  description: string;
}

export const GATHERING_PROFESSIONS: Record<GatheringProfessionId, GatheringProfessionDef> = {
  mining: {
    id: 'mining',
    category: 'gathering',
    maxSkill: 100,
    name: 'Mining',
    icon: 'mining',
    description: 'Extracting ore and stone from nodes found in the wild.',
  },
  logging: {
    id: 'logging',
    category: 'gathering',
    maxSkill: 100,
    name: 'Logging',
    icon: 'logging',
    description: 'Felling timber from trees found across the zones.',
  },
  herbalism: {
    id: 'herbalism',
    category: 'gathering',
    maxSkill: 100,
    name: 'Herbalism',
    icon: 'herbalism',
    description: 'Collecting herbs and plants growing in the wild.',
  },
  fishing: {
    id: 'fishing',
    category: 'gathering',
    maxSkill: 200,
    name: 'Fishing',
    icon: 'fishing',
    description: 'Reeling catches from the rivers and lakes across the zones.',
  },
  farming: {
    id: 'farming',
    category: 'gathering',
    maxSkill: 100,
    name: 'Farming',
    icon: 'farming',
    description: 'Raising crops from seed in tended beds and harvesting them by hand.',
  },
};

// Stable iteration order, used for defaulting/normalizing a per-player
// proficiency record. Keep in sync with GATHERING_PROFESSIONS above. Fishing
// (Professions 2.0) and then Farming are each appended LAST when they ship, so
// the pre-existing iteration order of everything already in this list is
// preserved for every consumer that walks it.
export const GATHERING_PROFESSION_IDS: GatheringProfessionId[] = [
  'mining',
  'logging',
  'herbalism',
  'fishing',
  'farming',
];

// Tool effect slotting (#1136): a slottable bonus layered on top of a base
// gathering tool's tier (see ../professions/tools.ts). Each effect carries its
// own starting durability, separate from the base tool's tier gating.
// Depletion is DETERMINISTIC and CONDITIONAL: a use spends exactly one charge
// when the bonus actually changed the granted outcome (R42, settled at the
// gather command boundary), and never draws rng to decide it (the #1139
// rolled-consumption idea was retired so the harvest path could keep its
// pinned two-draw contract),
// and the tool's rarity enters at MINT time instead, as extra starting
// charges (startingDurabilityFor). `kind` selects which harvest/craft outcome
// field the bonus adjusts.
// Corpse-harvest yield map (#1141): component tag -> the item id a profession
// harvest of a tagged corpse yields (claim logic: src/sim/professions/gathering.ts,
// command body: src/sim/interaction.ts harvestCorpse). EVERY family shipped
// content tags is listed here. History, since the gap it closes is the kind
// that reopens quietly: #1141 shipped six rows (hide, fang, silk, venomSac,
// meat, cloth); `claw` and `tusk` were wired at #2905 (fen_troll's family);
// `horn` and `gills` were wired at Masterwrought Phase 11m, reusing two
// shipped ids rather than minting new ones:
// horn reads as the same hard keratin as tusk, so it feeds curved_tusk, the
// thinnest mapped family in the 11m census; gills feeds mudfin_scale, the
// trophy 11l promoted out of quality 'poor' so the junk sweep never sells it.
// The phase's one authorized new item id was NOT taken for either row.
// tests/harvest_geography.test.ts pins that no template carries a tag absent
// from this table, so the next orphan tag is a red test, not a dead corpse.
//
// THIS TABLE IS THE HARVEST GATE, not just a yield lookup (#2513). A corpse is
// harvestable exactly when it carries a family listed here (isHarvestableCorpse,
// ../professions/gathering.ts), so:
//  - A template whose tags ALL miss this table is never offered a harvest at
//    all, and an explicit command is refused pre-claim with
//    error.corpseNothingToHarvest, exactly like a template carrying no tags.
//    It does NOT become single-use claimed, which is what it used to do while
//    granting nothing and reporting nothing. Wiring `claw` and `tusk` here
//    closed that gap for `fen_troll` (claw, tusk), the one shipped template
//    that used to sit in that state (#2513/#2514 called this out by name).
//  - A template that MIXES a listed family with an unlisted one harvests
//    normally, and only a pick naming nothing but unlisted families is refused
//    (#2509, forfeitsEveryMappedYield). Its YIELDS, though, do depend on this
//    table (#2514): an unlisted family is never extracted, so it is always
//    forfeited breadth and it raises the concentration bonus on whatever the
//    pick does extract (professions/gathering.ts harvestConcentrationBonus).
// So wiring a new family here is neither a yield-only nor a local change. It
// re-enables the harvest affordance on every template carrying that tag with no
// code change, AND it re-tunes the bonus back down on every MIXED template
// carrying that same tag (wiring `claw` and `tusk` moved old_greyjaw, wild_boar,
// sethrael_palecoil, and every other mixed claw/tusk template back down toward
// bonus 0, exactly the self-healing the #2514 ruling predicted; wiring `horn`
// and `gills` did the same for the last six mixed templates, the four
// `gills, hide` swamp dwellers and the two horn carriers, so no shipped
// template mixes mapped and unmapped families any more and the mixed shapes
// live only in the retagged test fixtures, tests/helpers/unmapped_family.ts).
// The same runs the other way: adding a decorative unlisted tag to a mob
// widens that mob's bonus denominator, which is a balance edit. The bound that
// keeps it honest (a corpse never out-pays the tag list it advertises) is a
// checked property in tests/mob_component_tags.test.ts, not an assumption.
// The v0.21.0 collision gap is closed: hide/silk/venomSac now yield the
// dedicated profession materials (content/profession_items.ts), so a harvest
// never grants quest-collect credit. The old quest items (boar_hide via
// q_boars kill loot, webwood_silk via q_spiders, widow_venom_sac via q_widows)
// keep their quest roles only.
//
// ORDER IS A SAVE CONTRACT: TOWN_FOCUS_COMPONENTS (../professions/focus.ts) is
// Object.keys of this table, in this order, and the Town Focus panel renders
// its rows in that order, so new families are APPENDED, never inserted.
export const HARVEST_COMPONENT_ITEMS: Readonly<Record<string, string>> = {
  hide: 'rough_hide',
  fang: 'wolf_fang',
  silk: 'spider_silk',
  venomSac: 'venom_gland',
  meat: 'game_meat',
  cloth: 'homespun_cloth',
  claw: 'sharp_claw',
  tusk: 'curved_tusk',
  horn: 'curved_tusk',
  gills: 'mudfin_scale',
};

// Monster material access tiers (Professions 2.0): which tool tier
// the corpse-harvest premium (signed/specimen) arm requires per component
// family, checked against the player's best WIELDABLE gathering tool of ANY
// profession (R22/R50: professions/wield_gate.ts
// bestWieldableAnyGatherToolTier). EVERY
// HARVEST_COMPONENT_ITEMS key is listed explicitly, ALL at 1 in wave one
// (the prime directive: all pre-existing content stays bare-hands
// harvestable); future corpse families may ship higher. horn and gills
// (Phase 11m) join at 1 for the same reason: both were tagged on shipped,
// bare-hands corpses long before they yielded anything, so a higher tier
// would gate a corpse a player has been harvesting all along.
export const MONSTER_MATERIAL_TIERS: Readonly<Record<string, number>> = {
  hide: 1,
  fang: 1,
  silk: 1,
  venomSac: 1,
  meat: 1,
  cloth: 1,
  claw: 1,
  tusk: 1,
  horn: 1,
  gills: 1,
};

// The access tier for one component family. An unlisted component (a future
// tag added before its tier row lands) defaults to 1: never gated, matching
// the bare-hands floor.
export function monsterMaterialTierFor(component: string): number {
  return MONSTER_MATERIAL_TIERS[component] ?? 1;
}

// Perfect specimens: the signed jackpot family. When a corpse
// harvest's rarity roll clears the signable floor (rare-or-better,
// isSignableMaterialRarity), the harvester is granted the component family's
// specimen as a SIGNED instance in addition to the plain component grant
// (src/sim/interaction.ts harvestCorpse). Families without a specimen keep
// the fallback behavior (the regular component itself grants signed).
//
// claw is listed here (tusk is not) purely to keep the capacity pre-gate's
// one-specimen-less-family-per-corpse premise honest: fang/cloth/tusk were
// the specimen-less trio, and at the time no shipped template carried two of
// them together (checked in tests/corpse_harvest_sim.test.ts). Leaving claw
// specimen-less too would have put fen_troll (claw, tusk) and old_greyjaw
// (hide, fang, claw) each over that line.
//
// horn and gills carry NO specimen, as a
// decision and not a default: both sit at MONSTER_MATERIAL_TIERS 1, the
// bare-hands floor, and a signed pristine jackpot on a bare-hands-floor
// component would invert the premium ladder that tier table exists to state
// (the rare-or-better roll is the reward for reaching a family, not a free
// ride on the one every corpse already gives away). Both therefore keep the
// fallback behaviour: the plain component itself grants signed at rare+.
// That makes the specimen-less set five families (fang, cloth, tusk, horn,
// gills), and the one-per-corpse premise above now has to be checked against
// the 11m tag spread rather than assumed: the spread refused two of its
// settled candidates for exactly this premise (dune_troll's fang beside tusk,
// frostmane_yeti's fang beside horn) and routed tusk to the Farshore's
// Sundered Horror instead, so the tests/corpse_harvest_sim.test.ts guard holds
// at a worst count of ONE over every tagged template. It is left standing
// rather than papered over with a specimen row here, because a horn or tusk
// specimen would be the ladder inversion above and a fang one would move
// #2139's measured crossing case.
export const HARVEST_COMPONENT_SPECIMENS: Readonly<Record<string, string>> = {
  hide: 'pristine_hide',
  silk: 'pristine_silk',
  venomSac: 'pristine_venom_gland',
  meat: 'prime_cut',
  claw: 'pristine_claw',
};

// Tool effect slotting (#1136): a slottable bonus layered on top of a base
// gathering tool's tier (see ../professions/tools.ts). Each effect carries its
// own starting durability, separate from the base tool's tier gating. A use
// spends exactly one charge, deterministically (depleteEffect, rng-free) and
// only when the bonus changed the granted outcome (R42); tool rarity buys
// extra STARTING charges rather than cheaper spends. `kind` selects which
// harvest/craft outcome field the bonus adjusts.
export type ToolEffectId =
  | 'gatherers_cache'
  | 'artisans_eye'
  | 'quickening_charm'
  | 'makers_charm'
  | 'sunglint_lure';

export interface ToolEffectDef {
  id: ToolEffectId;
  name: string;
  description: string;
  icon: string;
  kind: 'quantity' | 'quality' | 'respawnSpeed' | 'prizedCatch';
  /** Set when the effect fits one profession's tool only (a fishing lure). */
  professionId?: GatheringProfessionId;
  /** Magnitude applied to the outcome field while durability remains. */
  bonus: number;
  /** Charges the effect starts with when freshly slotted onto a tool. */
  startingDurability: number;
  /**
   * Which craft on the CRAFT_RING produces this effect (#1134). All three
   * starter tool effects are Enchanter work, so they share `'enchanting'`;
   * this is what `../professions/tools.ts` reads to decide whether a
   * recharger's specialization in THAT craft earns the additional
   * specialization recharge discount, composed on top of the
   * original-crafter discount (#1137).
   */
  craftId: string;
}

export const TOOL_EFFECTS: Record<ToolEffectId, ToolEffectDef> = {
  gatherers_cache: {
    id: 'gatherers_cache',
    name: "Gatherer's Cache",
    icon: 'gatherers_cache',
    description: 'Slotted onto a gathering tool: yields extra quantity per harvest.',
    kind: 'quantity',
    bonus: 1,
    startingDurability: 20,
    craftId: 'enchanting',
  },
  artisans_eye: {
    id: 'artisans_eye',
    name: "Artisan's Eye",
    icon: 'artisans_eye',
    description: 'Slotted onto a gathering tool: raises the quality of what it harvests.',
    kind: 'quality',
    bonus: 1,
    startingDurability: 20,
    craftId: 'enchanting',
  },
  quickening_charm: {
    id: 'quickening_charm',
    name: 'Springback Charm',
    icon: 'quickening_charm',
    description: 'Slotted onto a gathering tool: shortens the node respawn timer it triggers.',
    kind: 'respawnSpeed',
    bonus: 1,
    startingDurability: 20,
    craftId: 'enchanting',
  },
  // The apex rung (Masterwrought phase 09): the SAME quantity mechanic as
  // gatherers_cache at the next bonus step, never a new effect kind (R14).
  // The step is quantity rather than quality because a quality bonus above 1
  // would mint fine grades over bare hands until the grade resolver grows a
  // real-tool floor (the one-point margin pinned in
  // tests/professions_tools.test.ts). The first non-enchanting effect:
  // craftId 'engineering' keys the specialization recharge discount to the
  // craft that mints it (../professions/tools.ts reads craftId per effect).
  // startingDurability stays at the family's 20 so the R30/R47 recharge
  // price family prices this rung identically to its kin.
  makers_charm: {
    id: 'makers_charm',
    name: "Maker's Charm",
    icon: 'makers_charm',
    description: 'Slotted onto a gathering tool: yields two extra units per harvest.',
    kind: 'quantity',
    bonus: 2,
    startingDurability: 20,
    craftId: 'engineering',
  },
  // The rod's charm (professions/lures.ts). Its bonus is a chance, not a count.
  sunglint_lure: {
    id: 'sunglint_lure',
    name: 'Sunglint Lure',
    icon: 'sunglint_lure',
    description: 'Slotted onto a fishing rod: may turn a regular catch into the prized fish.',
    kind: 'prizedCatch',
    professionId: 'fishing',
    bonus: 0.15,
    startingDurability: 20,
    craftId: 'enchanting',
  },
};

// Stable iteration order, used the same way GATHERING_PROFESSION_IDS is.
export const TOOL_EFFECT_IDS: ToolEffectId[] = [
  'gatherers_cache',
  'artisans_eye',
  'quickening_charm',
  'makers_charm',
  'sunglint_lure',
];
// Ten-craft ring content: pure data plus pure helper functions. No engine logic,
// no mechanic wiring: this file only defines the ring geometry (order, pole tags)
// and the adjacency/opposite lookups derived from it. See issue #1125.
//
// Design-doc note (#1148 tuning pass, reorder adopted in the Professions 2.0
// blueprint): the canonical ring order lives at
// https://woc.nervemart.com/docs/professions-system, and CRAFT_RING below now
// matches the doc's ring text craft for craft ("Engineering, Alchemy, Cooking,
// Leatherworking, Tailoring, Inscription, Enchanting, Jewelcrafting,
// Weaponcrafting, Armorcrafting"). Both adjacencies this codebase commits to in
// real content survive the reorder unchanged: armorcrafting-weaponcrafting
// (adjacent, wrapping the ring) and alchemy-engineering (adjacent) are exactly
// the two pairs content/recipes.ts COMBO_RECIPES requires, pinned by the
// adjacency test in tests/professions.test.ts so a future reorder cannot
// silently orphan a combo recipe. The 4 poles are this codebase's own grouping
// (not named in the doc): Material (crafts that shape raw matter into gear),
// Experimental (crafts driven by trial-and-error formulae), Formal (crafts
// built on exact patterns/measurements), Cross-cutting (crafts that touch
// every other craft's output). Each pole tag travels with its craft record, so
// the reorder never re-grouped any craft.

export type CraftPole = 'Material' | 'Experimental' | 'Formal' | 'Cross-cutting';

export interface CraftDef {
  id: string;
  name: string;
  pole: CraftPole;
  /** Enforced skill cap for this craft: where shipped content
   *  ends. Enforced at wheel.ts gainCraftSkill and normalizeCraftSkills;
   *  at cap, crafts still resolve and proc, only skill gain stops. */
  maxSkill: number;
}

// Fixed ring order (index is the ring position). Opposite crafts sit 5 positions
// apart; adjacent crafts sit 1 position apart on either side.
export const CRAFT_RING: CraftDef[] = [
  { id: 'engineering', name: 'Engineering', pole: 'Experimental', maxSkill: 125 },
  { id: 'alchemy', name: 'Alchemy', pole: 'Experimental', maxSkill: 125 },
  { id: 'cooking', name: 'Cooking', pole: 'Cross-cutting', maxSkill: 125 },
  { id: 'leatherworking', name: 'Leatherworking', pole: 'Formal', maxSkill: 125 },
  { id: 'tailoring', name: 'Tailoring', pole: 'Formal', maxSkill: 125 },
  { id: 'inscription', name: 'Inscription', pole: 'Cross-cutting', maxSkill: 125 },
  { id: 'enchanting', name: 'Enchanting', pole: 'Cross-cutting', maxSkill: 125 },
  { id: 'jewelcrafting', name: 'Jewelcrafting', pole: 'Material', maxSkill: 125 },
  { id: 'weaponcrafting', name: 'Weaponcrafting', pole: 'Material', maxSkill: 125 },
  { id: 'armorcrafting', name: 'Armorcrafting', pole: 'Material', maxSkill: 125 },
];

const RING_SIZE = CRAFT_RING.length;

const CRAFT_INDEX: ReadonlyMap<string, number> = new Map(
  CRAFT_RING.map((craft, index) => [craft.id, index]),
);

function indexOf(craftId: string): number {
  const index = CRAFT_INDEX.get(craftId);
  if (index === undefined) {
    throw new Error(`unknown craft id: ${craftId}`);
  }
  return index;
}

/** The two crafts one ring position away from the given craft, on either side. */
export function adjacentCrafts(craftId: string): [CraftDef, CraftDef] {
  const index = indexOf(craftId);
  const prev = CRAFT_RING[(index - 1 + RING_SIZE) % RING_SIZE];
  const next = CRAFT_RING[(index + 1) % RING_SIZE];
  return [prev, next];
}

/** The craft directly opposite the given craft (halfway around the ring). */
export function oppositeCraft(craftId: string): CraftDef {
  const index = indexOf(craftId);
  return CRAFT_RING[(index + RING_SIZE / 2) % RING_SIZE];
}

/** Lookup a craft definition by id. */
export function craftById(craftId: string): CraftDef {
  return CRAFT_RING[indexOf(craftId)];
}

/** The enforced skill cap for one craft, read off its CRAFT_RING
 *  record. Throws on an unknown craft id, same as craftById. */
export function craftMaxSkillFor(craftId: string): number {
  return craftById(craftId).maxSkill;
}

// The tier-4/5 tool recipes formerly stubbed here (#1135's inert
// `TOOL_RECIPE_STUBS`) are live in content/recipes.ts as TOOL_RECIPES,
// de-stubbed once #1127's crafting action landed to consume them. They are
// deliberately kept OUT of COMMON_RECIPES (that table's module doc and tests
// fix skillReq at 0 for every entry, and FIELD_RECIPES derives bare-hands
// field-craftability from COMMON membership).

// Specialization perk thresholds (#1134): a pure additive bonus layer on top
// of the crafting path (P3, #1127) and the ten-craft wheel (P5, #1125/#1128).
// Per craft on CRAFT_RING, a player whose skill IN THAT CRAFT reaches
// `specializedSkillThreshold` unlocks two perks: a material-cost discount on
// recipes performed in that craft (read by ../professions/wheel.ts and
// applied in ../professions/crafting.ts), and, when that same specialized
// player is also the ORIGINAL CRAFTER of a tool effect (#1137), an
// additional discount on top of the existing original-crafter recharge
// discount (composed, never replacing it, in ../professions/tools.ts).
//
// Every craft on the ring gets an entry (data-driven, not hardcoded in
// logic): thresholds and percents were placeholders pending maintainer
// confirmation against the design doc. #1148 tuning pass: the doc's own Open
// Questions section ("Specialization perks: the exact perk set and the
// thresholds that unlock them") still lists this as genuinely open, i.e. no
// real numbers to replace these with yet. Per that issue's own acceptance
// criteria ("tuned... or explicitly deferred with a reason"), these are kept
// as-is and CONFIRMED (not re-guessed) as the working values: 75 skill sits at
// the tier-3 boundary (see wheel.ts TIER_SKILL_STEP, tierForSkill), a round,
// legible mid-tier gate; 20%/25% are modest, non-punitive discounts consistent
// with the #1301 gold-sink/throttle pass's own "tuned modest, not a large
// invented swing" rule. Uniform across crafts/poles so no single craft is
// silently favored until the doc's open question resolves with real numbers.
export interface PerkThresholdDef {
  /** Skill level (0 to 100) in this craft required to count as "specialized". */
  specializedSkillThreshold: number;
  /** Percent (0 to 1) shaved off recipe material quantities once specialized. */
  materialDiscountPct: number;
  /**
   * Additional percent (0 to 1) shaved off a recharge, on top of the
   * original-crafter discount, when the original crafter is also specialized
   * in this craft.
   */
  rechargeDiscountPct: number;
}

export const PERK_THRESHOLDS: Record<string, PerkThresholdDef> = Object.fromEntries(
  CRAFT_RING.map((craft) => [
    craft.id,
    { specializedSkillThreshold: 75, materialDiscountPct: 0.2, rechargeDiscountPct: 0.25 },
  ]),
);

// Mobile crafting station (#1134): how long a placed station stays usable
// before it expires. See ../professions/mobile_station.ts for the placement
// mechanic; an active mobile station satisfies the station
// gate (../professions/crafting.ts) for recipes whose stationType matches
// the placing craft (STATION_TYPE_BY_CRAFT below).
export const MOBILE_CRAFTING_STATION_DURATION_TICKS = 20 * 60 * 10; // 10 minutes

// Gold sink + output throttle tuning (#1301): professions is a large new
// material/item faucet, and the doc names both a proportional gold sink and a
// throttle on a maxed specialist's output rate as TBD. Content-driven per the
// issue's scope note ("read from content, not hardcoded"), tuned modest and
// non-punitive rather than inventing a large balance swing: see
// ../professions/crafting.ts resolveCraftForRecipe for where these are read.
// - `CRAFT_GOLD_SINK_COPPER_PER_BUDGET`: copper fee per point of a recipe's
//   `itemLevelBudget`, charged on every successful craft (proportional to the
//   value of what is being produced, same axis P4/P8 already scale off).
// Craft Cast System Phase 5 retired the shared 10-per-60s action throttle:
// pace is cast duration (plus materials, gold sink, stations, skill ceilings).
export const CRAFT_GOLD_SINK_COPPER_PER_BUDGET = 2;

// Craft cast duration table (Craft Cast System Phase 1): content knobs for
// professions/craft_cast_duration.ts. Locked starting numbers from the
// implementation plan; retune with evidence, not feel. Floor/ceiling clamp
// every computed duration so a future band cannot slip past the UX range.
export const CRAFT_CAST_DURATION_FIELD_SEC = 1.75;
export const CRAFT_CAST_DURATION_SKILL_25_SEC = 2.5;
export const CRAFT_CAST_DURATION_SKILL_50_SEC = 3.0;
export const CRAFT_CAST_DURATION_SKILL_75_SEC = 3.5;
export const CRAFT_CAST_DURATION_SKILL_100_OR_COMBO_SEC = 4.0;
export const CRAFT_CAST_DURATION_FLOOR_SEC = 1.5;
export const CRAFT_CAST_DURATION_CEILING_SEC = 5.0;

// Enchant-family cast duration (Craft Cast System Phase 4): fixed 1.5 s for
// disenchant, apply-enchant, and salvage.
export const ENCHANT_FAMILY_CAST_DURATION_SEC = 1.5;

// Tool-effect recharge cast duration (Craft Cast System Phase 5): fixed 1.5 s.
export const TOOL_RECHARGE_CAST_DURATION_SEC = 1.5;

// Craft Cast System Phase 3: hard cap on crafts per craft_item start (UI qty
// stepper, wire count, and sim clamp all share this ceiling). Materials and
// bag space still stop a batch mid-run when they run out.
export const CRAFT_BATCH_MAX = 50;

// Crafting stations and masters (Professions 2.0): the content half
// of ../professions/stations.ts. The old single level-20 crafting hub
// (#1297's CRAFTING_HUB_* constants and its Highwatch circle) is retired
// with its level gate (2026-07-17 maintainer ruling: the level arm goes
// away entirely); in its place, six typed stations spread across the three
// town hubs, each run by a resident master NPC.
//
// Gate range around each station's pos (world units, the same order of
// magnitude the old hub circle used).
export const STATION_RADIUS = 20;

// Which station type serves each craft. Crafts absent from this table
// (jewelcrafting, inscription, enchanting) have no station of their OWN;
// their recipes may still bind to a foreign station per record via
// `stationType` (enchanting's two tool-effect charms at the toolworks,
// jewelcrafting's nine base-catalog recipes at the forge, inscription's
// seven at the apothecary). Absence here means only that no station type is
// named after the craft.
// Key ORDER is load-bearing: professions/stations.ts craftsForStationType
// returns keys in this order and the gossip Crafting shortcut
// (src/ui/hud/quest/master_craft_core.ts) takes the first as its tie-break
// (weaponcrafting before armorcrafting at the forge); pinned in
// tests/professions_crafting_hub.test.ts.
export const STATION_TYPE_BY_CRAFT: Readonly<Record<string, StationType>> = {
  weaponcrafting: 'forge',
  armorcrafting: 'forge',
  cooking: 'kitchens',
  alchemy: 'apothecary',
  leatherworking: 'tannery',
  tailoring: 'loom',
  engineering: 'toolworks',
};

// The six stations. `pos` values are final guard-safe town placements: each
// sits inside its hosting hub circle, its master NPC stands 1 to 3 units
// beside it, and every spot clears the strictest camp-safety margin any
// pre-existing town NPC satisfies (about 11.2 units beyond camp radius plus
// aggro radius; the bar is pinned in tests/professions_station_placement.test.ts). The
// zone-1 forge shares smith_haldren's forge. `masterNpcId` values name the
// resident master each station belongs to (NpcDefs in the zone modules).
export const STATIONS: readonly StationDef[] = [
  {
    id: 'station_eastbrook_forge',
    type: 'forge',
    zoneId: ZONE1_ZONE.id,
    pos: { ...EASTBROOK_STATIONS_BY_ID.station_eastbrook_forge.position },
    masterNpcId: 'forgemistress_darva',
  },
  {
    id: 'station_eastbrook_kitchens',
    type: 'kitchens',
    zoneId: ZONE1_ZONE.id,
    pos: { ...EASTBROOK_STATIONS_BY_ID.station_eastbrook_kitchens.position },
    masterNpcId: 'cook_marlow',
  },
  {
    id: 'station_eastbrook_loom',
    type: 'loom',
    zoneId: ZONE1_ZONE.id,
    pos: { ...EASTBROOK_STATIONS_BY_ID.station_eastbrook_loom.position },
    masterNpcId: 'weaver_ottilie',
  },
  {
    id: 'station_eastbrook_toolworks',
    type: 'toolworks',
    zoneId: ZONE1_ZONE.id,
    pos: { ...EASTBROOK_STATIONS_BY_ID.station_eastbrook_toolworks.position },
    masterNpcId: 'tinker_gizzel',
  },
  {
    id: 'station_fenbridge_tannery',
    type: 'tannery',
    zoneId: ZONE2_ZONE.id,
    pos: { ...FENBRIDGE_STATIONS_BY_ID.station_fenbridge_tannery.position },
    masterNpcId: 'tanner_hesk',
  },
  {
    id: 'station_highwatch_apothecary',
    type: 'apothecary',
    zoneId: ZONE3_ZONE.id,
    // East of the Highwatch well, between it and the loremaster.
    pos: { x: 7, z: 660 },
    masterNpcId: 'alchemist_verane',
  },
];
