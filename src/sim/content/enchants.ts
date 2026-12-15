// Enchanting profession content (data-as-code, exempt from module-first size
// rules per root CLAUDE.md: this is a declarative table, not logic). The
// resolution logic lives in ../professions/enchanting.ts behind the
// SimContext seam.
//
// Scope: ordinary always-known stat tiers, a learned Crucible weapon proc
// (Zeal), and the four learned faction formulas at the end of the table
// (world-quest reputation, docs/design/factions.md).
// The free-floor rule in ../professions/enchanting.ts applies to base/Greater:
//   1. Base enchants (arcane_dust, some arcane_essence): the per-slot basics.
//      They cover the weapon and offhand slots plus every armor slot (helmet
//      through ring), with several stat-axis options per slot so every build
//      (str/agi/int melee/caster, sta/armor tank, spi healer) has a
//      reachable, cheap enchant for each of its slots.
//   2. Greater enchants (arcane_shard + arcane_essence): a stronger,
//      shard-consuming top tier on the highest-impact slots (weapon, helmet,
//      chest, legs, gloves). These were the first consumer of arcane_shard,
//      the material an epic/legendary disenchant yields
//      (DISENCHANT_MATERIAL_BY_QUALITY in ../professions/enchanting.ts); the
//      packet added three more: the two tool-effect charm recipes
//      (content/recipes.ts, 5 shards each, one-time) and the repeatable
//      tool-effect RECHARGE priced at the shard rung for an epic tool
//      (professions/tools.ts), so shards spend four ways now.
//   3. Lucent enchants (Masterwrought phase 10): the apex tier, and the FIRST
//      enchants that are not free-floor. Every one consumes the lucent_reagent
//      intermediate (phase 07) and carries a `skillReq`, so the tier is the
//      enchanter's own capstone rather than another shard sink. Three are
//      ordinary apex enchants at skill 100 (weapon, chest, boots: one more
//      step up their own slot ladder, stats only per R7, which is also why
//      boots stay a plain stat enchant and never touch movement speed); the
//      fourth, Lucent Infusion, is the skill-125 capstone and the ONE
//      `requiresPerfected` def in the table. Nothing stamps the Perfected
//      marker yet (phase 12 mints it), so the Infusion refuses every item
//      that exists today BY CONSTRUCTION: that inertness is the contract
//      phase 12 flips, not an oversight.
// Magnitude convention (the finishing-bonus sizing, tuned against the level-20
// BiS gear budgets): a full set of enchants is roughly the last 15 to 25
// percent on top of best gear per stat axis, never a gear tier of its own
// (spirit, carried by only three slot types, sits just below that band, and
// armor rides its own point scale, halved alongside the rest). Base tier
// grants 2 to 4 primary points per slot (it is the aggregate driver, so it
// carries the tightest values; stamina sits at the low end because every
// point past 20 converts to 10 HP, see hpFromStamina in ../entity.ts).
// Greater is at least base+3 on the same slot and axis, today exactly +3
// everywhere (the arcane_shard premium has to stay a visible step or epics
// stop being worth disenchanting). Runed sits strictly between the base and
// Greater values where its slot and axis has both, and never reaches the
// Greater tier. LUCENT (Masterwrought phase 10) has no percentage rule of its
// own: each apex value continues ITS OWN SLOT LADDER's step, one more rung
// above that slot's Greater, which is why the tier moves three axes by three
// different amounts (agi +1 on the boots, sta +3 on the chest, and +3 again to
// the Perfected-only Infusion on the same chest slot) instead of by one shared
// figure. The WEAPON rung is the one exception and is envelope-derived rather
// than ladder-derived: str and int +1, HALF its ladder's own step, because the
// term lands on both hands of a dual-wielder. Phase 15 moved it there from +2
// and the reasoning sits beside the defs, in the Lucent tier block below. Do
// not restore it to the ladder step from this paragraph.
//
// ONE axis now sits OUTSIDE the 15-to-25 band above, deliberately and on the
// record: best-per-slot stamina reaches 33 against the documented 113 sta
// budget, about 29 percent. That top rung is the Lucent Infusion's chest value
// (13 over the Greater 7), a skill-125 Perfected-only enchant NO live item can
// take until phase 12 mints a Perfected copy; excluding it the stack is 27,
// about 24 percent, back inside the band. So the band still describes the
// ordinary stack, and the sta line is a KNOWN, deferred exception rather than a
// number to trim: phase 15 owns re-verifying the envelope against the endgame
// budgets. tests/enchants_magnitude_invariants.test.ts records the same caveat
// beside the pin it belongs to.
//
// The 2026-12 enchant catalog review stays INSIDE the band: the trainer-known
// offhand Intellect (+3) takes best-per-slot Intellect to 28 of 120 (about 23
// percent), the re-ranked Lucent boots (+5) take Agility to 28 of 130, and the
// Lucent chest Spirit (+15) takes Spirit to 22 of 93, just under its ceiling.
// The Lucent rings carry RATINGS, which sit outside this primary-stat band
// entirely (see EnchantStatAxis for the one static tier allowed them).
//
// Post-launch drift is tuned via reagent costs, never by re-touching these
// magnitudes. The reason is mechanical: enchantedPayloadFor bakes statBonus
// into the item instance's rolled.stats and the server persists that, so a
// magnitude nerf never retro-applies to an enchanted copy, and
// replacedEnchantPayloadFor subtracts the CURRENT value from a baked older
// one, which would leave a permanent residue on re-enchant.
// THE RULE SCOPES TO RELEASED MAGNITUDES, which is why Phase 15's R5 tune of
// the two Lucent weapon rungs (7 to 6) owes no migration story: the Lucent
// tier has never shipped, so no saved payload anywhere can carry the 7 and
// neither failure mode above can fire. A magnitude that HAS shipped still
// needs the migration story before it may move.
// tests/enchants_magnitude_invariants.test.ts pins the per-axis stacks and the
// tier ladder shape.
//
// Stat enchants grant flat primary-stat or armor bonuses through rolled.stats.
// Last Flame's Zeal instead uses weaponProc and the shared melee proc hub; it
// has no baked stat bonus. A weapon-damage enchant is deliberately out of scope
// since damage rolls read the item DEFINITION's weapon.min/max, not
// per-instance data, and wiring that is a larger, separate change. `itemSlot`
// matches ItemDef['slot'] (see src/sim/types.ts): rings declare slot 'ring',
// every other slot names its EquipSlot directly, exactly as items do.
import type { ItemSlot } from '../types';

/** Every axis an enchant may bake into a copy's rolled stats. The six
 *  classic axes are the static tier ladder (content/enchants.ts header); the
 *  five rating and power axes belong to the LEARNED faction formulas
 *  (world-quest reputation, docs/design/factions.md), with ONE narrow
 *  exception: the skill-gated Lucent tier may carry the three combat ratings
 *  (crit, haste, hit) on its ring rungs. No other static tier ever takes a
 *  rating or a power axis. recalcPlayerStats (../entity.ts) reads all eleven
 *  from the instance.
 *  Healing power is spelled `healingPower` on an INSTANCE (the key the
 *  permanent loot quality core bakes, loot_quality/core.ts), against the item
 *  definition's `healPower`; the tooltips label both. */
export type EnchantStatAxis =
  | 'str'
  | 'agi'
  | 'sta'
  | 'int'
  | 'spi'
  | 'armor'
  | 'spellPower'
  | 'healingPower'
  | 'critRating'
  | 'hasteRating'
  | 'hitRating';

export interface EnchantReagent {
  itemId: string;
  count: number;
}

/** A learned weapon enchant's melee proc. Exactly one of `strength` /
 *  `agility` names the primary stat the shared buff grants; `hasteMult` is an
 *  optional swing-speed multiplier (1.02 = 2% faster) applied as a sibling
 *  aura keyed `<id>_haste`, refreshed together with the stat buff; `heal` is a
 *  self-heal on every trigger, 0 or absent for none. */
export interface EnchantWeaponProc {
  ppm: number;
  duration: number;
  strength?: number;
  agility?: number;
  hasteMult?: number;
  heal?: number;
  /** The proc also rolls on a landed physical Auto Shot (never a wand bolt),
   *  at the shot's own speed. Absent means melee-only, as on Last Flame's
   *  Zeal. combat/equip_procs.ts rollRangedEnchant owns the roll. */
  ranged?: true;
}

export interface EnchantDef {
  id: string;
  name: string;
  itemSlot: ItemSlot;
  reagents: readonly EnchantReagent[];
  statBonus: Partial<Record<EnchantStatAxis, number>>;
  /** Restrict a weapon enchant to one weapon hand. `'twohand'` admits only a
   *  `hand: 'twohand'` weapon (a faction formula whose magnitude is sized for
   *  the single hand a two-hander occupies, so it must never land on one half
   *  of a dual-wield pair). Absent means any weapon of the enchant's slot. */
  weaponHand?: 'twohand';
  /** Flat `enchanting` craft skill the APPLIER must have to use this enchant
   *  (../professions/wheel.ts CraftSkills). ABSENT on every enchant shipped
   *  before the Lucent tier, and absent means the historical free floor
   *  ../professions/enchanting.ts documents: any player may apply it at any
   *  skill. Checked at cast START (evaluateApplyEnchantAdmission) and again at
   *  the resolve, refusing `insufficient_skill`. */
  skillReq?: number;
  /** Applicable ONLY to a Perfected item instance (ItemInstancePayload
   *  `perfected`, minted by the phase 12 Perfecting stage). Refuses
   *  `not_perfected` on every other copy, which today is every copy in the
   *  game: nothing stamps the marker yet, so a def carrying this is inert
   *  until phase 12 lands, deliberately. Only ever `true`; absent is the
   *  ordinary any-copy enchant. */
  requiresPerfected?: true;
  /** Absent means the existing always-known tier. Drop formulas teach this id. */
  acquisition?: 'drop';
  /** A SHIPPED enchant replaced by a new id. The def stays so every copy that
   *  already carries it keeps its baked bonus and still peels exactly on a
   *  re-enchant (replacedEnchantPayloadFor subtracts the CURRENT statBonus, so
   *  the magnitude here must never move), but nobody can learn or apply it
   *  again: isEnchantKnown answers false and the picker and the wiki skip it. */
  retired?: true;
  /** The retired drop formula this one replaces. A character who learned the
   *  old id knows this one too, so nobody has to buy the formula twice. */
  supersedes?: string;
  description?: string;
  /** Melee proc rolled per hand (chance uses the striking weapon's unmodified
   *  speed) that feeds ONE shared buff: a second trigger from either hand
   *  refreshes it, never stacks a second copy (combat/equip_procs.ts). */
  weaponProc?: EnchantWeaponProc;
}

export const ENCHANTS: Record<string, EnchantDef> = {
  enchant_weapon_lastflame_zeal: {
    id: 'enchant_weapon_lastflame_zeal',
    name: "Last Flame's Zeal",
    itemSlot: 'mainhand',
    skillReq: 100,
    acquisition: 'drop',
    reagents: [
      { itemId: 'lastflame_core', count: 3 },
      { itemId: 'arcane_shard', count: 2 },
    ],
    statBonus: {},
    weaponProc: { ppm: 1, strength: 50, duration: 15, heal: 200 },
    description:
      "Your landed melee attacks can grant 50 Strength for 15 sec and heal you for 200 health. Healing modifiers apply. Each hit rolls 1% per 0.6 sec of the striking weapon's base speed. No internal cooldown. Both hands share one buff; any trigger refreshes it, and it never stacks. Ranged attacks do not trigger this effect. In Cat Form, auto attacks roll at the 1 sec paw speed instead. Cat Form and Bruin Form strikes and finishers roll at the weapon's own speed; Sweeping Claws rolls once per cast, not once per target.",
  },
  enchant_weapon_might: {
    id: 'enchant_weapon_might',
    name: 'Weapon Etching: Might',
    itemSlot: 'mainhand',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { str: 2 },
  },
  // #1712 round-3 review: str-only weapon/gloves enchants gave casters (int)
  // zero offensive value from either slot. Same magnitude as the sibling
  // physical enchant on the same slot, just the int axis.
  enchant_weapon_intellect: {
    id: 'enchant_weapon_intellect',
    name: 'Weapon Etching: Spellpower',
    itemSlot: 'mainhand',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { int: 2 },
  },
  // Offhand: the missing per-slot basic (#2825). Every shipped offhand item
  // (shields such as eastbrook_buckler, held caster offhands such as
  // valefire_lantern) declares ItemSlot 'offhand', which SLOT_STAT_MULT
  // (../item_budget.ts) already weights at 0.75, a legitimate stat slot; this
  // was simply never authored, so every offhand piece refused every enchant
  // as wrong_slot. A stamina option, same point value and reagent count as
  // enchant_waist_stamina (a small slot at a comparable 0.7 mult), matching
  // the magnitude convention above (no new numbers invented).
  enchant_offhand_stamina: {
    id: 'enchant_offhand_stamina',
    name: 'Offhand Etching: Stamina',
    itemSlot: 'offhand',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { sta: 3 },
  },
  // The caster twin of Offhand Etching: Stamina, so a held caster offhand has
  // a free primary-stat option instead of only the Church Order's paid Spirit
  // formula. Same value and bill as the stamina sibling.
  enchant_offhand_intellect: {
    id: 'enchant_offhand_intellect',
    name: 'Offhand Etching: Intellect',
    itemSlot: 'offhand',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { int: 3 },
  },
  enchant_helmet_fortitude: {
    id: 'enchant_helmet_fortitude',
    name: 'Helmet Etching: Fortitude',
    itemSlot: 'helmet',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { sta: 3 },
  },
  enchant_neck_spirit: {
    id: 'enchant_neck_spirit',
    name: 'Necklace Etching: Spirit',
    itemSlot: 'neck',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { spi: 3 },
  },
  enchant_shoulder_agility: {
    id: 'enchant_shoulder_agility',
    name: 'Shoulder Etching: Agility',
    itemSlot: 'shoulder',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { agi: 2 },
  },
  enchant_chest_stamina: {
    id: 'enchant_chest_stamina',
    name: 'Chest Etching: Stamina',
    itemSlot: 'chest',
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { sta: 4 },
  },
  enchant_waist_stamina: {
    id: 'enchant_waist_stamina',
    name: 'Belt Etching: Stamina',
    itemSlot: 'waist',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { sta: 3 },
  },
  enchant_legs_stamina: {
    id: 'enchant_legs_stamina',
    name: 'Leg Etching: Stamina',
    itemSlot: 'legs',
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { sta: 3 },
  },
  enchant_gloves_agility: {
    id: 'enchant_gloves_agility',
    name: 'Glove Etching: Agility',
    itemSlot: 'gloves',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { agi: 3 },
  },
  enchant_gloves_intellect: {
    id: 'enchant_gloves_intellect',
    name: 'Glove Etching: Spellpower',
    itemSlot: 'gloves',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { int: 3 },
  },
  enchant_feet_agility: {
    id: 'enchant_feet_agility',
    name: 'Boot Etching: Agility',
    itemSlot: 'feet',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { agi: 2 },
  },
  enchant_ring_spirit: {
    id: 'enchant_ring_spirit',
    name: 'Ring Etching: Spirit',
    itemSlot: 'ring',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { spi: 2 },
  },

  // --- Base-tier variety: extra stat-axis options so every build has a
  // reachable enchant for each of its slots (see the two-layer note above). ---

  // Weapon: an agility option alongside the existing str (Might) and int
  // (Spellpower), so a rogue/hunter weapon is not stuck taking a str enchant.
  enchant_weapon_agility: {
    id: 'enchant_weapon_agility',
    name: 'Weapon Etching: Agility',
    itemSlot: 'mainhand',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { agi: 2 },
  },
  // Helmet: a caster (int) option and a tank (armor) option beside Fortitude.
  enchant_helmet_intellect: {
    id: 'enchant_helmet_intellect',
    name: 'Helmet Etching: Intellect',
    itemSlot: 'helmet',
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { int: 4 },
  },
  enchant_helmet_armor: {
    id: 'enchant_helmet_armor',
    name: 'Helmet Etching: Reinforcement',
    itemSlot: 'helmet',
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 1 },
    ],
    statBonus: { armor: 15 },
  },
  // Necklace: caster (int) and physical (agi) options beside Spirit.
  enchant_neck_intellect: {
    id: 'enchant_neck_intellect',
    name: 'Necklace Etching: Intellect',
    itemSlot: 'neck',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { int: 2 },
  },
  enchant_neck_agility: {
    id: 'enchant_neck_agility',
    name: 'Necklace Etching: Agility',
    itemSlot: 'neck',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { agi: 2 },
  },
  // Shoulders: melee (str) and caster (int) options beside Agility.
  enchant_shoulder_strength: {
    id: 'enchant_shoulder_strength',
    name: 'Shoulder Etching: Strength',
    itemSlot: 'shoulder',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { str: 2 },
  },
  enchant_shoulder_intellect: {
    id: 'enchant_shoulder_intellect',
    name: 'Shoulder Etching: Intellect',
    itemSlot: 'shoulder',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { int: 2 },
  },
  // Chest: a healer (spi) option and a tank (armor) option beside Stamina.
  enchant_chest_spirit: {
    id: 'enchant_chest_spirit',
    name: 'Chest Etching: Spirit',
    itemSlot: 'chest',
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { spi: 4 },
  },
  enchant_chest_armor: {
    id: 'enchant_chest_armor',
    name: 'Chest Etching: Reinforcement',
    itemSlot: 'chest',
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { armor: 20 },
  },
  // Belt: melee (str) and physical (agi) options beside Stamina.
  enchant_waist_strength: {
    id: 'enchant_waist_strength',
    name: 'Belt Etching: Strength',
    itemSlot: 'waist',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { str: 3 },
  },
  enchant_waist_agility: {
    id: 'enchant_waist_agility',
    name: 'Belt Etching: Agility',
    itemSlot: 'waist',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { agi: 3 },
  },
  // Legs: a caster (int) option beside Stamina.
  enchant_legs_intellect: {
    id: 'enchant_legs_intellect',
    name: 'Leg Etching: Intellect',
    itemSlot: 'legs',
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { int: 4 },
  },
  // Gloves: a melee (str) option beside the existing agi and int.
  enchant_gloves_strength: {
    id: 'enchant_gloves_strength',
    name: 'Glove Etching: Strength',
    itemSlot: 'gloves',
    reagents: [{ itemId: 'arcane_dust', count: 5 }],
    statBonus: { str: 3 },
  },
  // Boots: a melee (str) option and a tank (sta) option beside Agility.
  enchant_feet_strength: {
    id: 'enchant_feet_strength',
    name: 'Boot Etching: Strength',
    itemSlot: 'feet',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { str: 2 },
  },
  enchant_feet_stamina: {
    id: 'enchant_feet_stamina',
    name: 'Boot Etching: Stamina',
    itemSlot: 'feet',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { sta: 2 },
  },
  // Ring: str/agi/int options beside Spirit (a ring takes exactly one, and
  // ItemDef.slot 'ring' covers both ring1 and ring2 via resolveEquipSlot).
  enchant_ring_strength: {
    id: 'enchant_ring_strength',
    name: 'Ring Etching: Strength',
    itemSlot: 'ring',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { str: 2 },
  },
  enchant_ring_agility: {
    id: 'enchant_ring_agility',
    name: 'Ring Etching: Agility',
    itemSlot: 'ring',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { agi: 2 },
  },
  enchant_ring_intellect: {
    id: 'enchant_ring_intellect',
    name: 'Ring Etching: Intellect',
    itemSlot: 'ring',
    reagents: [{ itemId: 'arcane_dust', count: 3 }],
    statBonus: { int: 2 },
  },

  // --- Greater tier: the top-end enchants on the highest-impact slots, one of
  // the four arcane_shard sinks (the two charm recipes and the epic-rung
  // tool-effect recharge are the others). Each costs 1 shard plus
  // arcane_essence; a modest step up on the same axis as its base. ---
  enchant_weapon_greater_might: {
    id: 'enchant_weapon_greater_might',
    name: 'Weapon Etching: Greater Might',
    itemSlot: 'mainhand',
    reagents: [
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { str: 5 },
  },
  enchant_weapon_greater_spellpower: {
    id: 'enchant_weapon_greater_spellpower',
    name: 'Weapon Etching: Greater Spellpower',
    itemSlot: 'mainhand',
    reagents: [
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { int: 5 },
  },
  enchant_helmet_greater_fortitude: {
    id: 'enchant_helmet_greater_fortitude',
    name: 'Helmet Etching: Greater Fortitude',
    itemSlot: 'helmet',
    reagents: [
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { sta: 6 },
  },
  enchant_chest_greater_stamina: {
    id: 'enchant_chest_greater_stamina',
    name: 'Chest Etching: Greater Stamina',
    itemSlot: 'chest',
    reagents: [
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 3 },
    ],
    statBonus: { sta: 7 },
  },
  enchant_legs_greater_stamina: {
    id: 'enchant_legs_greater_stamina',
    name: 'Leg Etching: Greater Stamina',
    itemSlot: 'legs',
    reagents: [
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 3 },
    ],
    statBonus: { sta: 6 },
  },
  enchant_gloves_greater_agility: {
    id: 'enchant_gloves_greater_agility',
    name: 'Glove Etching: Greater Agility',
    itemSlot: 'gloves',
    reagents: [
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { agi: 6 },
  },

  // --- Runed tier (Professions 2.0): the ONLY sink for the typed
  // disenchant secondaries (resonant_steel/timber/thread/hide/links,
  // src/sim/professions/disenchant_reagents.ts), so no typed material is a
  // dead-end currency. Each costs arcane_essence x2 plus one typed reagent and
  // sits BETWEEN the base and Greater magnitude on its slot+axis, never above
  // the Greater value there (a rare-sourced step, not the shard-sourced top
  // tier). One consumer per material: steel->runed_edge, timber->runed_focus,
  // thread->runeweave, hide->runed_hide, links->runed_links. ---
  enchant_weapon_runed_edge: {
    id: 'enchant_weapon_runed_edge',
    name: 'Weapon Etching: Runed Edge',
    itemSlot: 'mainhand',
    reagents: [
      { itemId: 'arcane_essence', count: 2 },
      { itemId: 'resonant_steel', count: 1 },
    ],
    statBonus: { str: 3 },
  },
  enchant_weapon_runed_focus: {
    id: 'enchant_weapon_runed_focus',
    name: 'Weapon Etching: Runed Sigil',
    itemSlot: 'mainhand',
    reagents: [
      { itemId: 'arcane_essence', count: 2 },
      { itemId: 'resonant_timber', count: 1 },
    ],
    statBonus: { int: 3 },
  },
  enchant_chest_runeweave: {
    id: 'enchant_chest_runeweave',
    name: 'Chest Etching: Runed Weave',
    itemSlot: 'chest',
    reagents: [
      { itemId: 'arcane_essence', count: 2 },
      { itemId: 'resonant_thread', count: 1 },
    ],
    statBonus: { spi: 5 },
  },
  enchant_legs_runed_hide: {
    id: 'enchant_legs_runed_hide',
    name: 'Leg Etching: Runed Hide',
    itemSlot: 'legs',
    reagents: [
      { itemId: 'arcane_essence', count: 2 },
      { itemId: 'resonant_hide', count: 1 },
    ],
    statBonus: { agi: 4 },
  },
  enchant_helmet_runed_links: {
    id: 'enchant_helmet_runed_links',
    name: 'Helmet Etching: Runed Links',
    itemSlot: 'helmet',
    reagents: [
      { itemId: 'arcane_essence', count: 2 },
      { itemId: 'resonant_links', count: 1 },
    ],
    statBonus: { sta: 5 },
  },

  // --- Lucent tier (Masterwrought phase 10): the apex enchants, every one
  // consuming the lucent_reagent intermediate and gated on the enchanter's own
  // skill (skillReq, the first non-free-floor enchants; see the tier note in
  // the header). Each apex value continues its OWN slot ladder's step rather
  // than inventing a magnitude, WITH ONE NAMED EXCEPTION, the weapon rung,
  // which is envelope-derived at HALF its ladder's step (see the block below,
  // and do not "restore" it to 7 from the ladder): weapon str runs 2 (base), 3
  // (runed), 5 (Greater), whose last step is +2, and steps to 6, a +1; the
  // weapon INT twin runs the identical ladder (Spellpower 2, Runed Sigil 3,
  // Greater Spellpower 5) and steps to the same 6 with the byte-identical bill
  // (the phase 10 QA D10-D1 ruling, taken 2026-08-16: every lower weapon rung
  // pairs str with int, so the apex rung does too). The two that DO continue
  // their ladders: chest sta runs 4 (base), 7 (Greater) and steps to 10; boots,
  // which have no Greater rung by design, take the base-to-runed sized step
  // 2 -> 3, kept deliberately small because R7 rules the boots enchant stats
  // only (movement speed is not even expressible in statBonus, and it stays
  // that way).
  //
  // THE APEX WEAPON RUNG IS +1 OVER GREATER, HALF ITS LADDER'S OWN STEP, AND
  // PHASE 15 MOVED IT THERE (7 -> 6 on both twins). It is envelope-derived, not
  // ladder-derived, and the reason is multiplicity rather than magnitude.
  // The rung reaches BOTH HANDS on a dual-wield loadout: a one-hand weapon
  // declares ItemDef.slot 'mainhand' and is legal in the offhand, and the
  // enchant slot gate compares itemDef.slot to enchant.itemSlot, so a fury
  // warrior, an enhancement shaman and a rogue all carry the weapon enchant
  // twice while recalcPlayerStats reads both instances. The ratified R5
  // arithmetic in docs/design/power-verification.md is consistent only with
  // counting this term ONCE; the record states the
  // percentage, not the working, so that is an inference and is written as one.
  // At 7 the per-character delta over Greater was 4 str for a dual-wielder
  // against the 2 a single-weapon model gives; at 6 it is 2. The rung still
  // sits strictly above Greater, and the str/int twins still match byte for
  // byte. The INT twin moves with it under D10-D1 rather than under the
  // measurement: no caster spec can dual wield (canDualWield is rogue,
  // warrior-fury and shaman-enhancement, equipment_rules.ts), so the int rung
  // lands once on every class the caster lanes model.
  //
  // KNOWN COST, recorded in docs/design/power-verification.md
  // section 14: this file's own Greater-tier law asks for at least +3 over the
  // best base option so the arcane_shard sink stays alive, and a +1 apex rung
  // behind a lucent_reagent gate is that same shape one tier up. It is a demand
  // risk under R21 for a future pass, not a magnitude R5 will let us raise.
  // ---
  enchant_weapon_lucent_might: {
    id: 'enchant_weapon_lucent_might',
    name: 'Weapon Etching: Lucent Might',
    itemSlot: 'mainhand',
    reagents: [
      { itemId: 'lucent_reagent', count: 1 },
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { str: 6 },
    skillReq: 100,
  },
  enchant_weapon_lucent_spellpower: {
    id: 'enchant_weapon_lucent_spellpower',
    name: 'Weapon Etching: Lucent Spellpower',
    itemSlot: 'mainhand',
    reagents: [
      { itemId: 'lucent_reagent', count: 1 },
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 2 },
    ],
    statBonus: { int: 6 },
    skillReq: 100,
  },
  enchant_chest_lucent_stamina: {
    id: 'enchant_chest_lucent_stamina',
    name: 'Chest Etching: Lucent Stamina',
    itemSlot: 'chest',
    reagents: [
      { itemId: 'lucent_reagent', count: 1 },
      { itemId: 'arcane_shard', count: 1 },
      // Three essence, matching enchant_chest_greater_stamina: the chest line
      // has always paid one more essence than the weapon line on its rung.
      { itemId: 'arcane_essence', count: 3 },
    ],
    statBonus: { sta: 10 },
    skillReq: 100,
  },
  // RETIRED: shipped at +3 Agility, the small base-to-runed step over the +2
  // base boots line, which left the apex boots rung barely above the free
  // base etching. Kept (see EnchantDef.retired) so boots already carrying it
  // keep and peel their +3; the live rung is enchant_feet_lucent_agility_ii.
  enchant_feet_lucent_agility: {
    id: 'enchant_feet_lucent_agility',
    name: 'Boot Etching: Lucent Agility',
    itemSlot: 'feet',
    reagents: [
      { itemId: 'lucent_reagent', count: 1 },
      // Dust, not shard: the whole feet line is a dust line (x3), and the apex
      // rung takes one step over it rather than jumping to the shard economy.
      { itemId: 'arcane_dust', count: 4 },
    ],
    statBonus: { agi: 3 },
    skillReq: 100,
    retired: true,
  },
  // The live apex boots rung: base +2 plus the +3 step every other slot's
  // upper rung takes (the 2026-12 enchant review), on the same dust-line bill.
  enchant_feet_lucent_agility_ii: {
    id: 'enchant_feet_lucent_agility_ii',
    name: 'Boot Etching: Lucent Agility',
    itemSlot: 'feet',
    reagents: [
      { itemId: 'lucent_reagent', count: 1 },
      { itemId: 'arcane_dust', count: 4 },
    ],
    statBonus: { agi: 5 },
    skillReq: 100,
  },
  // The caster chest rung: Spirit, the least-served axis (it rides only neck,
  // chest and rings, so its stack sat far below the band). +15 over the Runed
  // Runeweave's +5 keeps the spirit stack at 22, inside its 23 band ceiling;
  // the double lucent_reagent pays for the double-sized step.
  enchant_chest_lucent_spirit: {
    id: 'enchant_chest_lucent_spirit',
    name: 'Chest Etching: Lucent Spirit',
    itemSlot: 'chest',
    reagents: [
      { itemId: 'lucent_reagent', count: 2 },
      { itemId: 'arcane_shard', count: 1 },
      { itemId: 'arcane_essence', count: 3 },
    ],
    statBonus: { spi: 15 },
    skillReq: 100,
  },
  // Rings: the Lucent tier's rating rungs, the ONE static place a rating
  // axis may appear (see EnchantStatAxis). 12 is about half the raid jewel's
  // 25-rating line per ring; worn twice, 24 rating is 1.2% crit or haste, or
  // 2.4% hit. Billed like the dust-line apex boots: one lucent_reagent plus
  // one step of dust over the base ring bill.
  enchant_ring_lucent_crit: {
    id: 'enchant_ring_lucent_crit',
    name: 'Ring Etching: Lucent Critical Strike',
    itemSlot: 'ring',
    reagents: [
      { itemId: 'lucent_reagent', count: 1 },
      { itemId: 'arcane_dust', count: 4 },
    ],
    statBonus: { critRating: 12 },
    skillReq: 100,
  },
  enchant_ring_lucent_haste: {
    id: 'enchant_ring_lucent_haste',
    name: 'Ring Etching: Lucent Haste',
    itemSlot: 'ring',
    reagents: [
      { itemId: 'lucent_reagent', count: 1 },
      { itemId: 'arcane_dust', count: 4 },
    ],
    statBonus: { hasteRating: 12 },
    skillReq: 100,
  },
  enchant_ring_lucent_hit: {
    id: 'enchant_ring_lucent_hit',
    name: 'Ring Etching: Lucent Hit',
    itemSlot: 'ring',
    reagents: [
      { itemId: 'lucent_reagent', count: 1 },
      { itemId: 'arcane_dust', count: 4 },
    ],
    statBonus: { hitRating: 12 },
    skillReq: 100,
  },
  // The capstone, and the one requiresPerfected def in the table. Its name is
  // the registered standalone noun (the naming registry's "Lucent Infusion"),
  // NOT the "<Slot> Etching: <Tier> <Stat>" scheme every other row uses:
  // it is a single named work, not another option on a slot's ladder.
  //
  // PROVISIONAL, and recorded as such: phase 12's own planning file names no
  // slot and no effect shape for the Infusion, so this takes the chest ladder's
  // next +3 step (7 Greater, 10 apex, 13 here) on the slot the apex chest
  // enchant already occupies. Phase 12 owns the final placement; because the
  // guard refuses every copy in the game today, moving it before Perfected
  // items exist strands nothing.
  enchant_lucent_infusion: {
    id: 'enchant_lucent_infusion',
    name: 'Lucent Infusion',
    itemSlot: 'chest',
    reagents: [
      { itemId: 'lucent_reagent', count: 3 },
      { itemId: 'arcane_shard', count: 2 },
    ],
    statBonus: { sta: 13 },
    skillReq: 125,
    requiresPerfected: true,
  },
  enchant_offhand_spirit: {
    id: 'enchant_offhand_spirit',
    name: 'Offhand Etching: Spirit',
    itemSlot: 'offhand',
    acquisition: 'drop',
    skillReq: 40,
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 1 },
    ],
    statBonus: { spi: 3 },
  },
  // RETIRED: shipped at +2 Agility, the exact value of the free base Boot
  // Etching: Agility, so the Rift Watch sold a duplicate. Kept (see
  // EnchantDef.retired) so boots already carrying it keep and peel their +2;
  // the Rift Watch formula now teaches enchant_feet_shadowstride_ii.
  enchant_feet_shadowstride: {
    id: 'enchant_feet_shadowstride',
    name: 'Boot Etching: Shadowstride',
    itemSlot: 'feet',
    acquisition: 'drop',
    skillReq: 40,
    reagents: [
      { itemId: 'arcane_dust', count: 2 },
      { itemId: 'arcane_essence', count: 1 },
    ],
    statBonus: { agi: 2 },
    retired: true,
  },
  // A rating instead of a primary stat, so it duplicates nothing a trainer
  // sells: 15 Haste Rating (0.75% faster attacks), under the Champion
  // Precision boots' 20 Hit Rating on the same slot, as the Proven tier should be.
  enchant_feet_shadowstride_ii: {
    id: 'enchant_feet_shadowstride_ii',
    name: 'Boot Etching: Shadowstride',
    itemSlot: 'feet',
    acquisition: 'drop',
    supersedes: 'enchant_feet_shadowstride',
    skillReq: 40,
    reagents: [
      { itemId: 'arcane_dust', count: 2 },
      { itemId: 'arcane_essence', count: 1 },
    ],
    statBonus: { hasteRating: 15 },
  },
  // RETIRED: shipped at +3 Strength, the exact value of the free base Glove
  // Etching: Strength, so the Automatons sold a duplicate. Kept (see
  // EnchantDef.retired) so gloves already carrying it keep and peel their +3;
  // the Automatons formula now teaches enchant_gloves_forged_might_ii.
  enchant_gloves_forged_might: {
    id: 'enchant_gloves_forged_might',
    name: 'Glove Etching: Forged Might',
    itemSlot: 'gloves',
    acquisition: 'drop',
    retired: true,
    skillReq: 40,
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 1 },
    ],
    statBonus: { str: 3 },
  },
  // The Automatons glove formula as a real upgrade: +6 Strength, the Greater
  // glove rung's value (Greater Agility is +6), on the same bill and skill as
  // the retired +3 row. Knowing the retired id counts as knowing this one.
  enchant_gloves_forged_might_ii: {
    id: 'enchant_gloves_forged_might_ii',
    name: 'Glove Etching: Forged Might',
    itemSlot: 'gloves',
    acquisition: 'drop',
    supersedes: 'enchant_gloves_forged_might',
    skillReq: 40,
    reagents: [
      { itemId: 'arcane_dust', count: 3 },
      { itemId: 'arcane_essence', count: 1 },
    ],
    statBonus: { str: 6 },
  },

  // --- Faction formulas (world-quest reputation, docs/design/factions.md). ---
  // The second LEARNED class after Zeal: each formula is a bind-on-pickup
  // recipe the faction quartermaster sells at Proven standing
  // (content/faction_vendors.ts), learned at Enchanting 100 like Zeal, and the
  // enchant itself is tradeable labour the way a classic faction formula was.
  // None of the four is a static tier row: they sit outside the 15-to-25 band
  // ladder above and are sized against the LEVEL-20 raid budgets instead
  // (tests/faction_enchants.test.ts pins every figure and its derivation):
  //   Riftwalker's Grace: the Agility sibling of Zeal at the classic
  //     Mongoose-to-Crusader ratio (120 Agility to 100 Strength = 1.2), so
  //     50 Strength becomes 60 Agility, plus the classic 2% haste; no heal.
  //   Dawnfire Etching / Dawn's Benediction: flat Spell Power and Healing
  //     Power at about one fifth of the raid caster (86) and healer (172)
  //     lane totals (item_budget.ts casterLaneSpTotal / healerLaneHpTotal),
  //     the same last-fifth share the static tiers hold per axis.
  //   Piston Drive: a two-hander-only Strength line at twice the Lucent
  //     weapon rung (the rung is halved for dual-wielders, see the Lucent
  //     block; a two-hander has no second hand) plus one jewelry-sized
  //     rating (25, the raid jewel's unit).
  enchant_weapon_riftwalkers_grace: {
    id: 'enchant_weapon_riftwalkers_grace',
    name: "Riftwalker's Grace",
    itemSlot: 'mainhand',
    skillReq: 100,
    acquisition: 'drop',
    reagents: [
      { itemId: 'arcane_shard', count: 2 },
      { itemId: 'arcane_essence', count: 4 },
    ],
    statBonus: {},
    weaponProc: { ppm: 1, agility: 60, hasteMult: 1.02, duration: 15, ranged: true },
    description:
      "Your landed melee attacks and Auto Shots can grant 60 Agility and 2% faster melee and ranged attacks for 15 sec. Each melee hit rolls 1% per 0.6 sec of the striking weapon's base speed, and each Auto Shot 1% per 0.6 sec of its shot speed. No internal cooldown. Both hands share one buff; any trigger refreshes it, and it never stacks. Wand shots and ranged abilities do not trigger this effect. In Cat Form, auto attacks roll at the 1 sec paw speed instead. Cat Form and Bruin Form strikes and finishers roll at the weapon's own speed; Sweeping Claws rolls once per cast, not once per target.",
  },
  enchant_weapon_dawnfire_etching: {
    id: 'enchant_weapon_dawnfire_etching',
    name: 'Weapon Etching: Dawnfire',
    itemSlot: 'mainhand',
    skillReq: 100,
    acquisition: 'drop',
    reagents: [
      { itemId: 'arcane_shard', count: 2 },
      { itemId: 'arcane_essence', count: 4 },
    ],
    statBonus: { spellPower: 18 },
    description:
      'Permanently etches a weapon with 18 Spell Power. Spell Power also counts toward Healing Power. A flat bonus; it does not scale.',
  },
  enchant_weapon_dawns_benediction: {
    id: 'enchant_weapon_dawns_benediction',
    name: "Weapon Etching: Dawn's Benediction",
    itemSlot: 'mainhand',
    skillReq: 100,
    acquisition: 'drop',
    reagents: [
      { itemId: 'arcane_shard', count: 2 },
      { itemId: 'arcane_essence', count: 4 },
    ],
    statBonus: { healingPower: 34 },
    description:
      'Permanently etches a weapon with 34 Healing Power. Healing Power raises heals only, never spell damage. A flat bonus; it does not scale.',
  },
  enchant_weapon_piston_drive: {
    id: 'enchant_weapon_piston_drive',
    name: 'Weapon Etching: Piston Drive',
    itemSlot: 'mainhand',
    weaponHand: 'twohand',
    skillReq: 100,
    acquisition: 'drop',
    reagents: [
      { itemId: 'arcane_shard', count: 2 },
      { itemId: 'arcane_essence', count: 4 },
    ],
    statBonus: { str: 12, critRating: 25 },
    description:
      'Permanently etches a two-handed weapon with 12 Strength and 25 Critical Strike Rating. Cannot be applied to a one-handed weapon. A flat bonus; it does not scale.',
  },
  // The Automatons' Champion formulas: 20 Hit Rating (2% hit) on each of the
  // two thin armor slots the faction already dresses at Proven, a step under
  // the raid jewel's 25-rating line so the pair (4%) stays well inside the
  // classic hit cap, on the faction-formula bill (2 shards, 4 essence) and skill.
  enchant_waist_precision: {
    id: 'enchant_waist_precision',
    name: 'Belt Etching: Precision',
    itemSlot: 'waist',
    skillReq: 100,
    acquisition: 'drop',
    reagents: [
      { itemId: 'arcane_shard', count: 2 },
      { itemId: 'arcane_essence', count: 4 },
    ],
    statBonus: { hitRating: 20 },
  },
  enchant_feet_precision: {
    id: 'enchant_feet_precision',
    name: 'Boot Etching: Precision',
    itemSlot: 'feet',
    skillReq: 100,
    acquisition: 'drop',
    reagents: [
      { itemId: 'arcane_shard', count: 2 },
      { itemId: 'arcane_essence', count: 4 },
    ],
    statBonus: { hitRating: 20 },
  },
};
