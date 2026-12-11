// Enchanting profession: disenchant an eligible weapon/armor piece into arcane
// materials, then spend those materials to apply a permanent stat bonus to a
// SPECIFIC copy of an item (not the character, not the item id in the
// abstract): a bagged copy, or, with a slot named, the copy WORN in that
// equipment slot, enchanted in place. An enchanted piece is a non-stacking
// instanced copy
// (types.ts ItemInstancePayload.rolled.stats), so it survives equip/unequip
// (src/sim/items.ts) and stays a distinct good, separate from a plain copy of
// the same item id. sellItem/discardItem/trade's drop arm now prefer a
// fungible copy over this one (items.ts removePreferFungible), and trade,
// the World Market, and Ravenpost mail all carry the payload end to end
// (#2049, then #2507 completed the anonymous pipes via
// src/sim/item_instance_transfer.ts).
//
// Replacing an enchant (#2415): an already-enchanted copy is never silently
// overwritten, but it is not locked forever either. The apply command carries
// an explicit confirmReplace flag; with it set, the one-step replace arm
// destroys the old enchant outright (no material refund: disenchanting is the
// material faucet and enchanting the sink) and applies the new one
// surgically: only the enchant layer changes, the signer, masterwork stats,
// and boundTo/bindOnTrade flags carry through byte-identical
// (replacedEnchantPayloadFor below). Without the flag the deny is the
// dedicated already_enchanted reason, on both the bagged and the worn arm.
// WITH the flag, re-applying the identical enchant id is now a NORMAL
// replace (player-requested QoL): the old bonus is subtracted and the exact
// same bonus re-added by replacedEnchantPayloadFor, netting to
// byte-identical stats, so the only observable effect is the reagent spend
// (bags then the Materials Vault, same as any other apply) and the
// Enchanting skill gain. That is deliberate: it gives players a controlled
// way to burn reagents and train the Enchanting skill on a piece they intend
// to keep, without having to hunt down a spare target or a different enchant
// just to spend materials. Replacement is just an apply: same shared action
// throttle, no extra fee or skill gate.
//
// Layered on top of, not a replacement for, the existing everyone-can-salvage
// system (./salvage.ts, issue #1300): salvage still yields the same generic
// materials (bone_fragments/linen_scrap/spider_leg) for anyone, unconditionally.
// disenchantItem here is the Enchanting-specific action: dedicated arcane
// materials, scaling with the item's rarity (strictly better than plain
// salvage from `rare` up; near-identical vendor value at `common`), and is
// the intended reagent source for applyEnchant below.
//
// Scope (v1): no skill-gate beyond the free-floor rule every other common-tier
// craft action in this repo follows (crafting.ts, wheel.ts) - any player can
// disenchant or apply an enchant regardless of craftSkills.enchanting. Both
// actions DO gain flat 'enchanting' skill on success now (#1712 round-3
// review point 3), so the specialization recharge discount (professions/
// tools.ts) and the Enchanter archetype eventually engage; the archetype
// output-quality ceiling crafting.ts's craftItem enforces is NOT wired in
// here yet (this action has no rollable output quality to clamp), matching
// how salvage.ts also does not participate in that half of the wheel. Wired
// through the full stack in Professions 2.0: the disenchant_item /
// apply_enchant WS commands, the IWorldProfessions + ClientWorld
// disenchantItem / applyEnchant members, and the src/ui bag-item action menu
// plus Apply Enchant picker (bag_item_action_menu.ts), the way craft_item /
// harvest_node already are.
//
// This module is `src/sim`-pure: no DOM/browser/Three.js imports, no
// Math.random/Date.now (uses ctx.rng only), host-agnostic so it runs
// offline, on the server, and in the headless RL env unchanged.

import { bagPools, consumeOneScratch, countFit, fitsAll, removeStacked } from '../bags';
import { ENCHANTS, type EnchantDef } from '../content/enchants';
import { ENCHANT_FAMILY_CAST_DURATION_SEC } from '../content/professions';
import { RIFT_ESSENCE_ITEM_ID } from '../content/rift/items';
import { ITEMS } from '../data';
import { recalcPlayerStats } from '../entity';
import { consumeSelectedInventorySlot, itemCopyPin } from '../item_copy_ref';
import { requiredLevelFor } from '../item_level_req';
import { isPlainCopy } from '../item_plain_copy';
import { recordTrackedChange } from '../item_tracking';
import {
  consumePlayerVaultStock,
  drawableCounterFor,
  emitVaultCraftConsume,
} from '../materials_vault';
import { forceDismount } from '../mounts';
import { RIFT_GEM_DISENCHANT_YIELD, riftGemDef } from '../rift/riftforged_band';
import { returnRiftforgedBandGems, riftforgedGemReturnStacks } from '../rift/riftforged_disposal';
import type { Rng } from '../rng';
// Type-only import (the crafting.ts/commission.ts idiom): PlayerMeta is a
// shape, never the Sim class, so this module stays host-agnostic.
import type { PlayerMeta } from '../sim';
import {
  reservePlannedVaultConsumption,
  type SimContext,
  settleVaultConsumptionReservation,
} from '../sim_context';
import {
  cloneItemInstancePayload,
  DISENCHANT_CAST_ID,
  ENCHANT_CAST_ID,
  type Entity,
  type EquipSlot,
  type InventoryUnit,
  type InvSlot,
  type ItemDef,
  type ItemInstancePayload,
  isConsuming,
  type SUNDER_CAST_ID,
} from '../types';
import { vaultDrawStock } from '../vault_craft_gate';
import { enchantingGainMultiplier } from './archetype';
import { DISENCHANT_MATERIAL_BY_QUALITY, typedSecondaryFor } from './disenchant_reagents';
import { isEnchantKnown } from './enchant_formula';
import type { GradeRemoval } from './material_grades';
import {
  countMinusPlanned,
  planReagentSourceDraw,
  type ReagentSourcePlan,
  tallyPlannedTakes,
} from './reagent_sources';
import { gainCraftSkill, skillInCraft } from './wheel';

// #1712 round-3 review: neither action previously called gainCraftSkill, so
// craftSkills.enchanting stayed 0 forever, permanently locking the
// specialization recharge discount (professions/tools.ts) and the Enchanter
// archetype's own craft out of any progression. This is now the
// BASE gain, multiplied by enchantingGainMultiplier (archetype.ts): the
// input's quality tier, soft-clamped to the archetype ceiling, run through
// the four-state mastery curve, same shape as crafting.ts's
// CRAFT_SKILL_GAIN * craftSkillGainMultiplier.
export const ENCHANTING_SKILL_GAIN = 1;

// The gain tier each ItemQuality maps to (quality-tiered
// enchanting gains): the input's rarity IS its difficulty, on the same
// tier-index ladder the archetype ceilings use (common=0, uncommon=1,
// rare=2, epic=3, legendary=4; poor has nothing arcane about it and scores
// with common). Feeds enchantingGainMultiplier for both arms below: the
// disenchanted item's def quality on the disenchant arm, the applied
// enchant's reagent-derived tier (enchantGainTier) on the apply arm.
export const ENCHANTING_GAIN_TIER_BY_QUALITY: Readonly<
  Record<NonNullable<ItemDef['quality']>, number>
> = Object.freeze({
  poor: 0,
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
});

const QUALITY_ORDER: readonly NonNullable<ItemDef['quality']>[] = [
  'poor',
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
];

// The universal arcane ladder now lives in the disenchant_reagents.ts pure
// leaf (R39 made it a two-consumer table: the disenchant yield here AND the
// tool-effect recharge price in tools.ts, which as a pure leaf must not
// import this SimContext module). Re-exported so this module stays the
// enchanting-facing home every existing importer knows.
export { DISENCHANT_MATERIAL_BY_QUALITY };

/** The authoritative already-enchanted read for one instance payload: the
 *  explicit `enchant` marker (written by resolveApplyEnchant below), or, for
 *  legacy enchanted copies that predate the marker, bare rolled.stats WITHOUT
 *  rolled.masterwork (before the masterwork model, applyEnchant was
 *  the ONLY writer of rolled.stats, so bare stats meant enchanted; a
 *  masterwork copy carries rolled.stats without being enchanted and must stay
 *  enchantable exactly like a plain copy). A PERFECTED copy (Masterwrought
 *  phase 12) is the second non-enchant writer of bare rolled.stats: the
 *  Perfecting walk merges the R5 bonus there and never sets rolled.masterwork,
 *  and every Perfected copy post-dates the marker, so a `perfected` copy with
 *  no `enchant` field is unenchanted by construction (reading it as a legacy
 *  enchant refused the Lucent Infusion, the marker's only consumer, on every
 *  real Perfected copy and let a confirmed replace wipe the bonus). This is
 *  what the countEnchantableItem/removeEnchantableItem guards (sim.ts) key
 *  on, so double-enchant prevention holds for both legacy and
 *  marker-carrying copies. */
export function isEnchantedInstance(instance: ItemInstancePayload): boolean {
  // A Riftbound band's bare rolled.stats are its ladder-priced stat line
  // (rift/band_ladder.ts), not an enchant; the rift record is what explains
  // them, the way rolled.masterwork explains a masterwork bake. A band is
  // enchanted exactly when it carries the marker (rift/progression.ts carries
  // the marker through every rebuild and re-adds its bonus).
  // The Riftforged Band's rolled stats are the same kind of derived line
  // (rift/riftforged_instance.ts), so the marker alone decides it too.
  if (instance.rift || instance.riftBand) return instance.enchant !== undefined;
  return (
    instance.enchant !== undefined ||
    (!!instance.rolled?.stats &&
      !instance.rolled.masterwork &&
      instance.perfected !== true &&
      instance.perfectingBonus === undefined)
  );
}

/** The pinned replace-victim choice (#2415): the HIGHEST-index bagged copy of
 *  `itemId` that is already enchanted, matching the end-first walk every other
 *  remover in this repo uses (removeItem, removeEnchantableItem, and the
 *  #2340 disenchant fallback). The apply command is item-id-keyed, so when two
 *  enchanted copies of one item id carry different enchants, this pin is what
 *  decides the victim; the UI confirm dialog names the enchant of exactly this
 *  copy (src/ui/hud/professions/enchant_apply_view.ts enchantTargets builds its replace rows
 *  from this same function), so what the player confirms is what the sim
 *  destroys. The pin re-resolves when the command lands, which is the accepted
 *  trade of an id-keyed command with no per-copy token: an enchanted copy of
 *  the same item id ARRIVING at a higher index between dialog and accept
 *  moves the pin onto the newcomer. The loss stays the actor's own (no dupe,
 *  no cross-player reach) and the window is one confirm click; carrying a
 *  confirmed-enchant token on the wire was ruled out as not worth the surface.
 *  Returns -1 when no enchanted copy is held. */
export function replaceVictimIndex(inventory: readonly InvSlot[], itemId: string): number {
  for (let i = inventory.length - 1; i >= 0; i--) {
    const s = inventory[i];
    if (s.itemId === itemId && s.instance && isEnchantedInstance(s.instance)) return i;
  }
  return -1;
}

/** Remove ONE unit of the pinned replace victim from `inventory` and return
 *  its payload. ONE walk shared by the live removal and the #2350 scratch
 *  capacity model (both call this exact function on their own slot array), so
 *  the modeled victim can never drift from the consumed one (the #2139 rule).
 *  Clone-on-survival, same contract as removeEnchantableItem: the caller
 *  transforms the returned payload, so a surviving stack's shared payload is
 *  never aliased out (gear is stack-cap 1 today, so the slot never survives in
 *  practice; the rule is kept for the contract, not the current content).
 *  Returns undefined when no enchanted copy is held. */
export function consumeEnchantedVictim(
  inventory: InvSlot[],
  itemId: string,
): InventoryUnit | undefined {
  const i = replaceVictimIndex(inventory, itemId);
  if (i < 0) return undefined;
  const s = inventory[i];
  const survives = s.count > 1;
  const payload = survives && s.instance ? cloneItemInstancePayload(s.instance) : s.instance;
  const craftedRecipeId = s.craftedRecipeId;
  s.count -= 1;
  if (s.count <= 0) inventory.splice(i, 1);
  return { instance: payload, craftedRecipeId };
}

/** Eligible for disenchant: same eligibility as plain salvage (an equippable
 *  weapon, armor, or held-offhand piece, at least `common` quality). A held
 *  offhand is equipment exactly like a weapon or armor piece (it carries
 *  quality and requiredClass), so a copy the player's class cannot wield is
 *  never stuck with no way to recover value from it. */
export function isDisenchantable(def: ItemDef | undefined): boolean {
  return (
    !!def &&
    !def.noSalvage &&
    (def.kind === 'weapon' || def.kind === 'armor' || def.kind === 'held_offhand') &&
    !!def.quality &&
    def.quality !== 'poor' &&
    // Lent gear (the muster pike, src/sim/muster_pike.ts) is not the player's to break
    // down: the rack re-issues it free, so breaking it down would mint materials forever.
    !def.lentGear
  );
}

/** The rift gem arm of disenchant (docs/design/riftforged-band.md "Gem
 *  disenchant"): any rift gem breaks into a FIXED count of Rift Essence by its
 *  rank (RIFT_GEM_DISENCHANT_YIELD), with no rng draw and no secondary.
 *  Undefined for every other item. Kept apart from isDisenchantable on
 *  purpose: that gate also decides crafted-output stamping (crafting.ts), and
 *  gems are never crafted. */
export function riftGemDisenchantYield(
  def: ItemDef | undefined,
): { materialItemId: string; count: number } | undefined {
  const gem = def ? riftGemDef(def.id) : undefined;
  if (!gem) return undefined;
  return { materialItemId: RIFT_ESSENCE_ITEM_ID, count: RIFT_GEM_DISENCHANT_YIELD[gem.rank] };
}

/** What the disenchant command accepts: equipment (isDisenchantable) or a
 *  rift gem. The bag context menu and the yield preview read this. */
export function canDisenchantItem(def: ItemDef | undefined): boolean {
  return isDisenchantable(def) || riftGemDisenchantYield(def) !== undefined;
}

/** The rarity/tier-scaled base yield the rng bonus rides on: the shared term
 *  of disenchantYield and maxDisenchantYield, so the #2350 capacity gate's
 *  worst case can never drift from the rolled grant. Exported so the UI's
 *  disenchant-confirm yield preview (src/ui/hud/professions/disenchant_yield_view.ts) reads the
 *  LOW end of the sub-rare range from this same term instead of restating it. */
export function baseDisenchantYield(def: ItemDef): number {
  const qualityIdx = Math.max(0, QUALITY_ORDER.indexOf(def.quality ?? 'common'));
  const tierBonus = Math.floor(requiredLevelFor(def) / 10);
  return qualityIdx + tierBonus + 1;
}

/** The arcane material yield for one disenchant of `def`: scales with rarity
 *  and tier the same way salvage.ts's salvageYield does, plus one rng-rolled
 *  bonus unit, but the material itself is the dedicated, more valuable
 *  Enchanting tier (see DISENCHANT_MATERIAL_BY_QUALITY), not a generic junk
 *  item. Pure aside from the rng draw. */
export function disenchantYield(def: ItemDef, rng: Rng): number {
  const bonus = rng.next() < 0.5 ? 0 : 1;
  return baseDisenchantYield(def) + bonus;
}

/** The largest yield disenchantYield can roll (the +1 bonus arm): the count
 *  the #2350 capacity gate pre-fits on the sub-rare arm, so a denial never
 *  draws rng and a granted roll can never exceed what was checked. */
export function maxDisenchantYield(def: ItemDef): number {
  return baseDisenchantYield(def) + 1;
}

/** The reagent that marks the Lucent (apex) tier, the top rung of the ladder
 *  below. It cannot be read off item quality like the other three rungs:
 *  crafting materials are authored common/white ON PURPOSE (content/
 *  profession_items.ts, so the junk sweep never vendors a reagent), which
 *  would score the whole apex tier at or below its own Greater rung, and the
 *  dust-plus-lucent boots enchant at tier 0. */
export const APEX_TIER_REAGENT = 'lucent_reagent';

/** The gain tier a Lucent enchant scores: the epic rung of
 *  ENCHANTING_GAIN_TIER_BY_QUALITY, one step above the shard-consuming
 *  Greater tier (rare) and still below legendary, so the ladder extends
 *  rather than saturating. Read from that table, never a bare 3, so the two
 *  cannot drift. */
const APEX_ENCHANT_GAIN_TIER = ENCHANTING_GAIN_TIER_BY_QUALITY.epic;

/** The gain tier of one enchant for the apply arm: EnchantDef carries no
 *  tier/quality field of its own, so the existing tier notion is the
 *  reagent ladder the table is built on (arcane_dust base, arcane_essence
 *  mid, arcane_shard Greater, lucent_reagent apex): the MAX reagent item-def
 *  quality, mapped through ENCHANTING_GAIN_TIER_BY_QUALITY (same
 *  max-over-reagents convention as material_tier.ts), with the apex reagent
 *  named explicitly because its own quality cannot carry the rung (see
 *  APEX_TIER_REAGENT). Today that reads dust-only enchants as tier 0,
 *  essence-consuming ones as tier 1, the shard-consuming Greater tier as
 *  tier 2, and the Lucent tier as tier 3. */
export function enchantGainTier(enchant: EnchantDef): number {
  let tier = 0;
  for (const reagent of enchant.reagents) {
    // Folded into the same max, not returned early: the convention is
    // max-over-reagents, and a future apex enchant carrying a higher-quality
    // reagent must keep scoring by the higher of the two.
    if (reagent.itemId === APEX_TIER_REAGENT) {
      tier = Math.max(tier, APEX_ENCHANT_GAIN_TIER);
      continue;
    }
    const quality = ITEMS[reagent.itemId]?.quality;
    if (quality) tier = Math.max(tier, ENCHANTING_GAIN_TIER_BY_QUALITY[quality]);
  }
  return tier;
}

// Alias of the shared types.ts InventoryUnit (see EquippedInventoryUnit in
// items.ts): the disenchant victim walk reports the same two channels every
// other remover does.
type ConsumedDisenchantUnit = InventoryUnit;

/** The weapon-hand gate a `weaponHand` enchant adds on top of the slot-kind
 *  gate: a two-hander-only formula admits only a `hand: 'twohand'` weapon.
 *  Every other enchant admits any item of its slot (hand: absent), so the
 *  static tiers are untouched. Both apply arms read this one predicate. */
export function enchantAdmitsWeaponHand(enchant: EnchantDef, itemDef: ItemDef): boolean {
  if (enchant.weaponHand === undefined) return true;
  return itemDef.kind === 'weapon' && itemDef.hand === enchant.weaponHand;
}

function isCraftedDisenchantVictim(consumed: ConsumedDisenchantUnit | undefined): boolean {
  return (
    consumed?.craftedRecipeId !== undefined ||
    consumed?.instance?.craftedRecipeId !== undefined ||
    !!consumed?.instance?.signer ||
    !!consumed?.instance?.rolled?.masterwork
  );
}

/** The shared post-success bookkeeping every skill-granting enchanting action
 *  performs, in one place because all skill-granting arms do exactly this and
 *  only the input tier differs: the quality-tiered 'enchanting' skill gain
 *  (soft-clamped to the archetype ceiling and run through the four-state
 *  mastery curve; a zero gray gain never blocks the action), and the deed
 *  re-check the skill gain's craftSkill triggers need (the crafting.ts
 *  craftItem contract: the gaining site marks the player dirty itself).
 *  Craft Cast System Phase 4: no shared action-throttle stamp; pace is the
 *  1.5 s cast, not a quota. */
function grantEnchantingSkill(ctx: SimContext, meta: PlayerMeta, inputTier: number): void {
  gainCraftSkill(
    meta.craftSkills,
    'enchanting',
    ENCHANTING_SKILL_GAIN *
      enchantingGainMultiplier(
        meta.craftSkills,
        meta.archetype.activeArchetype,
        meta.archetype.pairedMajor,
        meta.archetype.hobbyCraft,
        inputTier,
      ),
  );
  ctx.markDeedsDirty(meta.entityId);
}

export interface DisenchantResult {
  ok: boolean;
  itemId: string;
  materialItemId?: string;
  count?: number;
  /** The typed, bind-on-trade secondary material a rare-or-better disenchant
   *  also yields (disenchant_reagents.ts typedSecondaryFor). Set only on a
   *  rare+ success whose piece has a typed material; absent on every sub-rare
   *  success and on a rare+ piece with no typed material (jewelry or a held
   *  offhand). */
  secondaryItemId?: string;
  /** How many copies of secondaryItemId were granted: exactly 1 for a rare
   *  piece, 1 or 2 (one rng draw) for an epic/legendary piece. Set iff
   *  secondaryItemId is. */
  secondaryCount?: number;
  /** True when the command admitted and started a DISENCHANT_CAST_ID cast
   *  (no materials granted yet). Absent on complete resolves and denials. */
  casting?: boolean;
  reason?:
    | 'unknown_item'
    | 'not_disenchantable'
    | 'not_held'
    | 'throttled'
    | 'no_bag_space'
    | 'busy';
}

// Exported for professions/sundering.ts, which consumes copies under the same
// selected-slot / preferred-victim discipline as disenchant.
export function consumePreferredDisenchantVictim(
  inventory: InvSlot[],
  itemId: string,
): ConsumedDisenchantUnit | undefined {
  const consumeAt = (index: number): ConsumedDisenchantUnit => {
    const slot = inventory[index];
    const instance =
      slot.instance && slot.count > 1 ? cloneItemInstancePayload(slot.instance) : slot.instance;
    const craftedRecipeId = slot.craftedRecipeId;
    slot.count -= 1;
    if (slot.count <= 0) inventory.splice(index, 1);
    return { instance, craftedRecipeId };
  };
  // Pass 1, the plain copies: payload-free, or carrying only a tracked
  // identity (item_plain_copy.ts), since every epic or legendary copy now
  // carries a guid and a walk that ranked it as special would destroy a
  // Perfected copy while an ordinary one was held.
  for (let i = inventory.length - 1; i >= 0; i--) {
    const slot = inventory[i];
    if (slot.itemId === itemId && isPlainCopy(slot.instance)) return consumeAt(i);
  }
  for (let i = inventory.length - 1; i >= 0; i--) {
    const slot = inventory[i];
    if (slot.itemId === itemId && slot.instance && !isEnchantedInstance(slot.instance)) {
      return consumeAt(i);
    }
  }
  for (let i = inventory.length - 1; i >= 0; i--) {
    if (inventory[i].itemId === itemId) return consumeAt(i);
  }
  return undefined;
}

/** Resolve one disenchant attempt: denies (no side effect) if the item id is
 *  unknown, ineligible, or the player holds no copy of it at all. Consumes
 *  exactly one held copy on success, preferring the least special first: a
 *  plain fungible copy, then an instanced copy that has NOT itself been
 *  enchanted (e.g. crafting.ts's single-copy rare+ craft grant; see
 *  removeEnchantableItem), and only when every held copy is already enchanted
 *  one of those, destroying the piece enchant and all (issue #2340: the
 *  enchanted-copy exclusion protects apply-enchant from silently overwriting
 *  an enchant, but disenchant destroys the item anyway, so gating on it here
 *  only denied a held item with a wrong "not held" message). Grants the
 *  rolled arcane material yield. */
export function resolveDisenchant(
  ctx: SimContext,
  pid: number,
  itemId: string,
  slotIndex?: number,
): DisenchantResult {
  const def = ITEMS[itemId];
  if (!def) return { ok: false, itemId, reason: 'unknown_item' };
  const gemYield = riftGemDisenchantYield(def);
  if (gemYield) return resolveRiftGemDisenchant(ctx, pid, itemId, gemYield, slotIndex);
  if (!isDisenchantable(def)) return { ok: false, itemId, reason: 'not_disenchantable' };
  if (ctx.countItem(itemId, pid) < 1) return { ok: false, itemId, reason: 'not_held' };
  const meta = ctx.players.get(pid);
  // The yield plan (pure def lookups, no rng): hoisted above the capacity
  // gate so the gate can model the exact grants the success path mints below.
  const quality = def.quality ?? 'common';
  const materialItemId = DISENCHANT_MATERIAL_BY_QUALITY[quality] ?? 'arcane_dust';
  const isRarePlus = quality === 'rare' || quality === 'epic' || quality === 'legendary';
  const secondaryItemId = typedSecondaryFor(def);
  // #2350 capacity gate: the materials must fit AFTER the disenchanted copy
  // leaves, so consume it on a scratch copy using the same victim picker as
  // the live path below and pre-fit the WORST-CASE grants: the +1 rng bonus
  // arm on the sub-rare yield, and two secondaries on an epic/legendary
  // piece. The denial draws nothing and has no side effect, like every other
  // arm above; a granted roll can never exceed what was checked.
  // Craft Cast System Phase 4: no shared action throttle; cast duration paces.
  if (meta) {
    const scratch = meta.inventory.map((s) => ({ ...s }));
    const selectedScratch = consumeSelectedInventorySlot(scratch, itemId, slotIndex);
    if (selectedScratch === null) {
      return { ok: false, itemId, reason: 'not_held' };
    }
    const scratchVictim =
      slotIndex === undefined ? consumePreferredDisenchantVictim(scratch, itemId) : selectedScratch;
    const adds: InvSlot[] = isRarePlus
      ? [{ itemId: materialItemId, count: 1 }]
      : [{ itemId: materialItemId, count: maxDisenchantYield(def) }];
    if (isRarePlus && secondaryItemId) {
      adds.push({
        itemId: secondaryItemId,
        count: quality === 'rare' ? 1 : 2,
        instance: { bindOnTrade: true },
      });
    }
    // A Riftforged Band victim's socketed gems return to the bags too
    // (riftforged_disposal.ts); empty for every other victim.
    adds.push(...riftforgedGemReturnStacks(itemId, [scratchVictim?.instance]));
    if (!fitsAll(scratch, bagPools(meta.bags), adds)) {
      return { ok: false, itemId, reason: 'no_bag_space' };
    }
  }
  // Preference order unchanged from before: plain fungible first, then an
  // unenchanted instanced copy (removeEnchantableItem). The fallback arm is
  // the #2340 fix: with only enchanted copies left, take the highest-index
  // one (removeItem order; the UI confirm predicate in
  // src/ui/bag_item_context_menu.ts mirrors this victim choice).
  const selected = meta
    ? consumeSelectedInventorySlot(meta.inventory, itemId, slotIndex)
    : undefined;
  if (selected === null) return { ok: false, itemId, reason: 'not_held' };
  let consumed: ConsumedDisenchantUnit | undefined = selected === undefined ? undefined : selected;
  if (slotIndex !== undefined && meta) ctx.onInventoryChangedForQuests(meta);
  if (slotIndex === undefined) {
    consumed = meta ? consumePreferredDisenchantVictim(meta.inventory, itemId) : undefined;
    if (meta) ctx.onInventoryChangedForQuests(meta);
  }
  // Yield model: sub-rare (common/uncommon) stays byte-identical to
  // today, a single rng draw (disenchantYield's +0/+1 bonus) over a rolled
  // count of the universal ladder material, and NO secondary. Rare+ shifts to a
  // FIXED single primary plus a typed, bind-on-trade secondary
  // (disenchant_reagents.ts typedSecondaryFor): rare grants exactly one
  // secondary with NO rng draw; epic/legendary grants one or two via ONE draw
  // (the existing next() < 0.5 ? bonus idiom). The secondary rides
  // ctx.addItemInstance with a { bindOnTrade: true } payload so a disenchant
  // windfall cannot be freely resold; the universal primary stays a plain
  // ctx.addItem (dust/essence/shard never bind). A rare+ piece with no typed
  // material (jewelry: no armor class; a held offhand: neither armor nor
  // weapon) yields only the primary and draws no rng.
  let count: number;
  let secondaryCount: number | undefined;
  if (isRarePlus) {
    count = 1;
    if (secondaryItemId) {
      secondaryCount = quality === 'rare' ? 1 : ctx.rng.next() < 0.5 ? 1 : 2;
    }
  } else {
    count = disenchantYield(def, ctx.rng);
  }
  // silent + callerLogs on both grants below: the disenchantResult event owns
  // BOTH halves of the player feedback. It fires its own dedicated cue
  // (audio.disenchant in src/game/audio.ts), so the generic loot ding would
  // stack on top of it, and it logs the yield-naming, item-linked disenchant
  // line off materialItemId/count (plus secondaryItemId/secondaryCount), so
  // the hub's "You receive:" lines would repeat what that line already says
  // (#2430: an epic yield used to print FOUR lines for one action).
  ctx.addItem(materialItemId, count, pid, { silent: true, callerLogs: true });
  if (secondaryItemId && secondaryCount) {
    // Still one grant call per unit (the shipped payload-aliasing contract):
    // the per-unit loot events are elided by callerLogs, and the client
    // renders ONE secondary line off disenchantResult.secondaryCount, so
    // batching the grant would buy nothing player-visible and would move the
    // per-grant discovery/quest hook cadence.
    for (let i = 0; i < secondaryCount; i++) {
      ctx.addItemInstance(secondaryItemId, { bindOnTrade: true }, pid, 1, {
        silent: true,
        callerLogs: true,
      });
    }
  }
  // A Riftforged Band never takes its gems with it: they return after the
  // yield (pre-fit by the capacity gate above). Draws nothing.
  if (meta) returnRiftforgedBandGems(ctx, meta, itemId, [consumed?.instance]);
  if (meta) {
    // The item ledger's lineage row (item_tracking.ts): the disenchant ends
    // the copy, so a tracked victim writes its `consume` row, naming the
    // primary yield. Draw-free (the yield is already rolled above).
    recordTrackedChange(
      ctx,
      meta,
      itemId,
      consumed?.instance,
      'consume',
      'disenchant',
      `${materialItemId} x${count}`,
    );
    // Quality-tiered gain: the disenchanted item's def quality is the input
    // tier. Crafted-provenance copies still yield materials, but they do not
    // teach enchanting, preventing a craft then disenchant loop from
    // double-dipping profession progression. Phase 4: no throttle stamp.
    if (!isCraftedDisenchantVictim(consumed)) {
      grantEnchantingSkill(ctx, meta, ENCHANTING_GAIN_TIER_BY_QUALITY[quality]);
    }
  }
  const result: DisenchantResult = { ok: true, itemId, materialItemId, count };
  if (secondaryItemId && secondaryCount) {
    result.secondaryItemId = secondaryItemId;
    result.secondaryCount = secondaryCount;
  }
  return result;
}

/** Pre-consume admission for a disenchant cast start (and complete re-check
 *  still lives inside resolveDisenchant). No side effects, no rng. */
export function evaluateDisenchantAdmission(
  ctx: SimContext,
  pid: number,
  itemId: string,
  slotIndex?: number,
): DisenchantResult | null {
  const def = ITEMS[itemId];
  if (!def) return { ok: false, itemId, reason: 'unknown_item' };
  const gemYield = riftGemDisenchantYield(def);
  if (gemYield) return evaluateRiftGemDisenchantAdmission(ctx, pid, itemId, gemYield, slotIndex);
  if (!isDisenchantable(def)) return { ok: false, itemId, reason: 'not_disenchantable' };
  if (ctx.countItem(itemId, pid) < 1) return { ok: false, itemId, reason: 'not_held' };
  const meta = ctx.players.get(pid);
  if (!meta) return null;
  const quality = def.quality ?? 'common';
  const materialItemId = DISENCHANT_MATERIAL_BY_QUALITY[quality] ?? 'arcane_dust';
  const isRarePlus = quality === 'rare' || quality === 'epic' || quality === 'legendary';
  const secondaryItemId = typedSecondaryFor(def);
  const scratch = meta.inventory.map((s) => ({ ...s }));
  const selectedScratch = consumeSelectedInventorySlot(scratch, itemId, slotIndex);
  if (selectedScratch === null) {
    return { ok: false, itemId, reason: 'not_held' };
  }
  const scratchVictim =
    slotIndex === undefined ? consumePreferredDisenchantVictim(scratch, itemId) : selectedScratch;
  const adds: InvSlot[] = isRarePlus
    ? [{ itemId: materialItemId, count: 1 }]
    : [{ itemId: materialItemId, count: maxDisenchantYield(def) }];
  if (isRarePlus && secondaryItemId) {
    adds.push({
      itemId: secondaryItemId,
      count: quality === 'rare' ? 1 : 2,
      instance: { bindOnTrade: true },
    });
  }
  adds.push(...riftforgedGemReturnStacks(itemId, [scratchVictim?.instance]));
  if (!fitsAll(scratch, bagPools(meta.bags), adds)) {
    return { ok: false, itemId, reason: 'no_bag_space' };
  }
  return null;
}

/** The rift gem arm's admission: held, and the fixed essence yield fits after
 *  one gem leaves. No side effects, no rng. */
function evaluateRiftGemDisenchantAdmission(
  ctx: SimContext,
  pid: number,
  itemId: string,
  gemYield: { materialItemId: string; count: number },
  slotIndex?: number,
): DisenchantResult | null {
  if (ctx.countItem(itemId, pid) < 1) return { ok: false, itemId, reason: 'not_held' };
  const meta = ctx.players.get(pid);
  if (!meta) return null;
  const scratch = meta.inventory.map((s) => ({ ...s }));
  if (consumeSelectedInventorySlot(scratch, itemId, slotIndex) === null) {
    return { ok: false, itemId, reason: 'not_held' };
  }
  if (slotIndex === undefined) consumePreferredDisenchantVictim(scratch, itemId);
  if (
    !fitsAll(scratch, bagPools(meta.bags), [
      { itemId: gemYield.materialItemId, count: gemYield.count },
    ])
  ) {
    return { ok: false, itemId, reason: 'no_bag_space' };
  }
  return null;
}

/** Resolve one rift gem disenchant: re-runs the admission, consumes one gem
 *  and grants its fixed essence. No rng draw, no secondary, and no enchanting
 *  skill (a fixed currency conversion, not an enchanting lesson). */
function resolveRiftGemDisenchant(
  ctx: SimContext,
  pid: number,
  itemId: string,
  gemYield: { materialItemId: string; count: number },
  slotIndex?: number,
): DisenchantResult {
  const denial = evaluateRiftGemDisenchantAdmission(ctx, pid, itemId, gemYield, slotIndex);
  if (denial) return denial;
  const meta = ctx.players.get(pid);
  if (meta) {
    const selected = consumeSelectedInventorySlot(meta.inventory, itemId, slotIndex);
    if (selected === null) return { ok: false, itemId, reason: 'not_held' };
    if (slotIndex === undefined) consumePreferredDisenchantVictim(meta.inventory, itemId);
    ctx.onInventoryChangedForQuests(meta);
  }
  ctx.addItem(gemYield.materialItemId, gemYield.count, pid, { silent: true, callerLogs: true });
  return { ok: true, itemId, materialItemId: gemYield.materialItemId, count: gemYield.count };
}

// Exported for professions/sundering.ts: the sunder cast rides the same
// enchant-family session fields (and so the same cancel semantics).
export function beginEnchantFamilyCast(
  ctx: SimContext,
  p: Entity,
  castId: typeof DISENCHANT_CAST_ID | typeof ENCHANT_CAST_ID | typeof SUNDER_CAST_ID,
  session: {
    itemId: string;
    bagSlot: number;
    enchantId: string;
    equipSlot: string;
    confirmReplace: boolean;
    targetPin: string;
  },
): void {
  if (p.sitting) ctx.standUp(p);
  if (p.mountKey !== '') forceDismount(ctx, p);
  if (p.mountCastKey !== '') {
    p.mountCastRemaining = 0;
    p.mountCastKey = '';
  }
  p.queuedCastAbility = null;
  p.queuedCastAim = null;
  p.queuedCastTargetId = null;
  const duration = ENCHANT_FAMILY_CAST_DURATION_SEC;
  p.castingAbility = castId;
  p.castTotal = duration;
  p.castRemaining = duration;
  p.castTargetId = null;
  p.channeling = false;
  p.enchantCastItemId = session.itemId;
  // Stored 1-based (slotIndex + 1, 0 = not pin-selected) so the resting value
  // is 0 and the parity sampler's default-omission drops it (a -1 rest value
  // re-hashed every golden; see tests/parity/trace.ts canonical()).
  p.enchantCastBagSlot = session.bagSlot + 1;
  p.enchantCastEnchantId = session.enchantId;
  p.enchantCastEquipSlot = session.equipSlot;
  p.enchantCastConfirmReplace = session.confirmReplace;
  p.enchantCastTargetPin = session.targetPin;
  ctx.emit({
    type: 'castStart',
    entityId: p.id,
    ability: castId,
    time: duration,
  });
}

export function clearEnchantCastSession(p: Entity): {
  itemId: string;
  bagSlot: number;
  enchantId: string;
  equipSlot: string;
  confirmReplace: boolean;
  targetPin: string;
} {
  const session = {
    itemId: p.enchantCastItemId,
    // Decode the 1-based storage back to the -1-based session shape.
    bagSlot: p.enchantCastBagSlot - 1,
    enchantId: p.enchantCastEnchantId,
    equipSlot: p.enchantCastEquipSlot,
    confirmReplace: p.enchantCastConfirmReplace,
    targetPin: p.enchantCastTargetPin,
  };
  p.enchantCastItemId = '';
  p.enchantCastBagSlot = 0;
  p.enchantCastEnchantId = '';
  p.enchantCastEquipSlot = '';
  p.enchantCastConfirmReplace = false;
  p.enchantCastTargetPin = '';
  return session;
}

/** Command entry point: validates and STARTS a DISENCHANT_CAST_ID cast.
 *  Materials resolve only on completeDisenchantCast. Runs on the
 *  deterministic tick the command arrives on, never off-tick. */
export function disenchantItem(
  ctx: SimContext,
  itemId: string,
  pid?: number,
  slotIndex?: number,
): DisenchantResult {
  const r = ctx.resolve(pid);
  if (!r) return { ok: false, itemId, reason: 'unknown_item' };
  const { meta, e: p } = r;
  if (p.castingAbility || isConsuming(p)) {
    return { ok: false, itemId, reason: 'busy' };
  }
  const denial = evaluateDisenchantAdmission(ctx, meta.entityId, itemId, slotIndex);
  if (denial) return denial;
  beginEnchantFamilyCast(ctx, p, DISENCHANT_CAST_ID, {
    itemId,
    bagSlot: slotIndex === undefined ? -1 : slotIndex,
    enchantId: '',
    equipSlot: '',
    confirmReplace: false,
    // Pin the SELECTED copy's identity, not just its index: the complete-side
    // re-check below is what stops a mid-cast bag splice from redirecting the
    // destroy onto a different copy of the same item id.
    targetPin: slotIndex === undefined ? '' : itemCopyPin(meta.inventory[slotIndex]),
  });
  return { ok: true, itemId, casting: true };
}

/** Completion of a running disenchant cast (updateCasting routes here).
 *  Re-validates and applies resolveDisenchant; emits disenchantResult. */
export function completeDisenchantCast(ctx: SimContext, p: Entity, meta: PlayerMeta): void {
  const session = clearEnchantCastSession(p);
  // Empty session: silent no-op (completeRechargeCast precedent). Unreachable
  // from the live path (every start writes a non-empty id); a defensive deny
  // here would emit a phantom unknown_item toast for a cast that never was.
  if (session.itemId === '') return;
  const slotIndex = session.bagSlot < 0 ? undefined : session.bagSlot;
  // Pin re-check for a slot-selected disenchant: a mid-cast bag splice (move,
  // destroy, sell, bank, sort) can shift a DIFFERENT copy of the same item id
  // under the pinned index, and resolveDisenchant's id-only slot check would then
  // destroy a copy the player never selected (the enchanted or masterwork
  // one). Deny not_held instead; the player re-picks. Unpinned disenchants
  // re-resolve their preferred victim fresh and need no pin.
  if (slotIndex !== undefined && itemCopyPin(meta.inventory[slotIndex]) !== session.targetPin) {
    const result: DisenchantResult = { ok: false, itemId: session.itemId, reason: 'not_held' };
    meta.lastDisenchantResult = result;
    ctx.emit({
      type: 'disenchantResult',
      ok: false,
      itemId: session.itemId,
      reason: 'not_held',
      pid: meta.entityId,
    });
    return;
  }
  const result = resolveDisenchant(ctx, meta.entityId, session.itemId, slotIndex);
  meta.lastDisenchantResult = result;
  ctx.emit({
    type: 'disenchantResult',
    ok: result.ok,
    itemId: result.itemId,
    materialItemId: result.materialItemId,
    count: result.count,
    secondaryItemId: result.secondaryItemId,
    secondaryCount: result.secondaryCount,
    reason: result.reason,
    pid: meta.entityId,
  });
}

export interface ApplyEnchantResult {
  ok: boolean;
  itemId: string;
  enchantId: string;
  /** True when the command admitted and started an ENCHANT_CAST_ID cast
   *  (no reagents consumed yet). Absent on complete resolves and denials. */
  casting?: boolean;
  /** Bank Storage phase 04: the reagent units this apply drew out of the
   *  Materials Vault rather than the bags, in spend order. Present ONLY when
   *  at least one unit actually moved. Never covers the VICTIM copy, which is
   *  always a carried (or worn) item and is out of the two-pool mechanic's
   *  scope entirely. The observability half is separate and lives beside the
   *  consume, not on this field: applyEnchantReagentDraw hands the same takes
   *  to emitVaultCraftConsume (materials_vault.ts) once they have moved. */
  vaultDraws?: readonly GradeRemoval[];
  reason?:
    | 'unknown_item'
    | 'unknown_enchant'
    | 'recipe_not_learned'
    | 'wrong_slot'
    | 'not_held'
    | 'insufficient_materials'
    | 'throttled'
    | 'no_bag_space'
    // #2415: the target copy is already enchanted and the command carried no
    // confirmReplace flag (the honest deny that replaced the misleading
    // not_held). A confirmed identical-enchant-id re-apply is NOT a deny: it
    // is a normal replace that nets to the same stats (see the file banner).
    | 'already_enchanted'
    // Masterwrought phase 10, the Lucent tier's two gates (both side-effect
    // free, both drawing no rng, both applied at cast START through the
    // admission mirror as well as here):
    //   not_perfected: a requiresPerfected enchant aimed at a copy carrying no
    //     `perfected` marker. Nothing mints that marker before phase 12, so
    //     today this refuses every copy in the game, by construction.
    //   insufficient_skill: the applier's flat `enchanting` skill is under the
    //     enchant's skillReq. Absent skillReq keeps the historical free floor.
    | 'not_perfected'
    | 'insufficient_skill'
    | 'busy';
}

/** The exact bagged copy an id-only apply of `itemId` would spend, PEEKED
 *  without consuming: with a confirmed replace and an enchanted copy held it
 *  is the replace arm's pinned victim (replaceVictimIndex, the same walk
 *  resolveReplaceEnchantBagged consumes through); otherwise it is
 *  removeEnchantableItem's victim, modeled by consumeOneScratch with the
 *  isEnchantedInstance exclusion over a scratch copy, the SAME mirror the
 *  #2350 capacity gate trusts (#2139: a model must match the remover it
 *  stands in for). A plain fungible victim reads as undefined. The peek is
 *  non-consuming for QUANTITIES only (the walk runs on a scratch copy of the
 *  slots); the returned payload is the slot's LIVE object by reference, so
 *  callers treat it as read-only. Shared by the
 *  Perfected guard below and the Apply Enchant picker's bagged candidate scan
 *  (src/ui/hud/professions/enchant_apply_view.ts), so the row a player sees and the copy the
 *  sim judges are one selection by construction. */
export function baggedEnchantVictim(
  inventory: readonly InvSlot[],
  itemId: string,
  confirmReplace = false,
): ItemInstancePayload | undefined {
  if (confirmReplace) {
    const idx = replaceVictimIndex(inventory, itemId);
    if (idx >= 0) return inventory[idx].instance;
  }
  const scratch = inventory.map((s) => ({ ...s }));
  // consumeOneScratch's third pass falls back to an EXCLUDED (enchanted) copy
  // where the unconfirmed apply itself spends nothing (it denies
  // already_enchanted). That fallback is KEPT on purpose: with only enchanted
  // copies held, the Perfected gate then answers about a Perfected copy the
  // player really holds and the apply's own already_enchanted deny names the
  // actionable reason (confirm the replace), rather than a not_perfected the
  // holding contradicts. Either way nothing is spent.
  return consumeOneScratch(scratch, itemId, isEnchantedInstance);
}

/** Does this player hold a copy of `itemId` the Perfected guard would accept?
 *  With `slot` named it is the worn copy in that exact equipment slot; without
 *  one it is the exact bagged copy the apply would consume.
 *
 *  The bagged arm is NARROWED (phase 12, the obligation the pre-minting
 *  version of this doc recorded): it peeks the VICTIM through
 *  baggedEnchantVictim, never a holding scan and never the bare newest copy.
 *  The newest-copy peek the first cut took was wrong in two shapes the live
 *  remover produces: removeEnchantableItem spends a PLAIN copy before any
 *  instanced one, and skips an already-enchanted copy for an unenchanted one,
 *  so a Perfected copy that is newest but plain-shadowed or already carrying
 *  an enchant would have licensed the apply while an ordinary copy was the one
 *  spent. `confirmReplace` selects the replace arm's victim exactly as the
 *  resolver's arm split does (confirmReplace AND an enchanted copy held).
 *  Exported for the guard tests. */
export function holdsPerfectedTarget(
  meta: PlayerMeta,
  itemId: string,
  slot?: EquipSlot,
  confirmReplace?: boolean,
): boolean {
  if (slot) {
    return meta.equipment[slot] === itemId && meta.equipmentInstance?.[slot]?.perfected === true;
  }
  return baggedEnchantVictim(meta.inventory, itemId, confirmReplace === true)?.perfected === true;
}

/** The exact instance payload an apply-enchant mints from the copy it
 *  consumed: the consumed payload cloned (empty for a plain fungible copy),
 *  the enchant's stat bonus summed ADDITIVELY into any existing rolled.stats
 *  (a masterwork copy's baked bonus and the enchant's bonus must BOTH survive;
 *  signer, rolled.masterwork, and legacy rolled.quality ride through the clone
 *  untouched), and the explicit already-enchanted marker set (keyed on the
 *  enchant itself rather than bare stats presence, so masterwork copies stay
 *  enchantable while double-enchant stays blocked; see isEnchantedInstance).
 *  A consumed copy is never already enchanted (removeEnchantableItem guards
 *  on isEnchantedInstance), so this never stacks one enchant onto another.
 *  Shared by resolveApplyEnchant's success path and its #2350 capacity gate,
 *  so the modeled grant can never drift from the minted one. */
export function enchantedPayloadFor(
  consumed: ItemInstancePayload | undefined,
  enchant: EnchantDef,
): ItemInstancePayload {
  const merged: ItemInstancePayload = consumed
    ? cloneItemInstancePayload(consumed)
    : ({} as ItemInstancePayload);
  const mergedStats: Record<string, number> = { ...merged.rolled?.stats };
  for (const [stat, value] of Object.entries(enchant.statBonus)) {
    if (value === undefined) continue;
    mergedStats[stat] = (mergedStats[stat] ?? 0) + value;
  }
  merged.rolled = { ...merged.rolled, stats: mergedStats };
  merged.enchant = enchant.id;
  return merged;
}

/** The exact payload the #2415 replace arm mints from an already-enchanted
 *  victim: the victim cloned, the OLD enchant peeled off surgically, and the
 *  new one applied on top, so only the enchant layer changes: the signer,
 *  rolled.masterwork, legacy rolled.quality, boundTo, and bindOnTrade all ride
 *  through the clone byte-identical.
 *
 *  Marker copies (victim.enchant set): the old bonus is SUBTRACTED per stat,
 *  exact because enchant magnitudes are frozen post-launch
 *  (content/enchants.ts), and a key that reaches zero is DELETED rather than
 *  kept at 0: item_instance_merge.ts's structural equality treats a present
 *  zero-valued key as distinct from an absent one, so residue would stop the
 *  replaced copy comparing equal to a fresh same-enchant peer. The <= 0 arm
 *  also swallows a corrupt over-large baked value gracefully instead of
 *  minting a negative stat.
 *
 *  One accepted asymmetry in that prune: a masterwork bake can itself contain
 *  a ZERO-valued key (item_budget.ts normalizePrimaryStats writes out[k] =
 *  base, and base floors to 0 when the exact share rounds down and the
 *  leftover pass does not reach that axis). Bake {str:1, agi:0} plus an
 *  agility enchant is {str:1, agi:2}; replacing it with a strength enchant
 *  subtracts agi to 0 and PRUNES the key, giving {str:3}, while a fresh peer
 *  off the same bake keeps {str:3, agi:0}. Stat-identical (a zero contributes
 *  nothing to recalcPlayerStats), but structurallyEqual counts present-0 as
 *  distinct from absent, so those two copies would not stack. Accepted: gear
 *  is stack-cap 1, so no stack exists to lose, and preserving the zero would
 *  cost the far more common zero-residue case its clean peer equality.
 *  Legacy pre-marker copies (bare rolled.stats, no
 *  masterwork): rolled.stats is replaced WHOLESALE, exact because applyEnchant
 *  was the only writer of rolled.stats before the masterwork model, so on
 *  such a copy the whole map IS the old enchant. Standing caution: that
 *  sole-writer premise is what keeps the wipe safe, so any future system that
 *  writes rolled.stats WITHOUT setting rolled.masterwork would hand its stats
 *  to this arm for deletion (and to isEnchantedInstance for misclassification)
 *  and must use the masterwork flag or a new marker instead.
 *
 *  Callers must resolve and validate the old enchant id BEFORE calling (the
 *  defensive unknown-old-id deny): this function assumes a marker id
 *  resolves, whether or not it happens to equal the incoming one. Shared by
 *  both replace arms' success paths
 *  and the bagged arm's #2350 capacity gate, so the modeled grant never
 *  drifts from the minted one. */
export function replacedEnchantPayloadFor(
  victim: ItemInstancePayload,
  next: EnchantDef,
): ItemInstancePayload {
  const merged = cloneItemInstancePayload(victim);
  const old = victim.enchant !== undefined ? ENCHANTS[victim.enchant] : undefined;
  // Legacy arm: no marker means the whole stats map is the old enchant. A
  // Perfected copy never reaches this arm without a marker (isEnchantedInstance
  // reads its bare R5 record as unenchanted), so the wipe cannot touch the
  // bonus; with a marker its stats ride the marker arm's surgical peel.
  const stats: Record<string, number> =
    victim.enchant !== undefined ? { ...merged.rolled?.stats } : {};
  if (old) {
    for (const [stat, value] of Object.entries(old.statBonus)) {
      if (value === undefined) continue;
      const remain = (stats[stat] ?? 0) - value;
      if (remain > 0) stats[stat] = remain;
      else delete stats[stat];
    }
  }
  for (const [stat, value] of Object.entries(next.statBonus)) {
    if (value === undefined) continue;
    stats[stat] = (stats[stat] ?? 0) + value;
  }
  merged.rolled = { ...merged.rolled, stats };
  merged.enchant = next.id;
  return merged;
}

/**
 * Plan every reagent one enchant consumes, bags first and then the Materials
 * Vault, through the shared sourcing entry point every craft path uses
 * (professions/reagent_sources.ts). Returns null when ANY reagent is short,
 * which is the `insufficient_materials` deny each arm below already returned.
 *
 * gradeIds is pinned to the reagent's own id, deliberately. Enchant reagents
 * are grade-BLIND today (nothing in this module walks countAcrossGrades), and
 * the two-pool mechanic only ever changes where a unit comes FROM, never how
 * many are owed or which ids may stand in for one another.
 *
 * Nothing is spent while planning, and these plans are applied later (after
 * the capacity gate and the victim removal), so BOTH pools are tallied across
 * reagents: two reagents naming the same material must not both be promised
 * the same units, or the admission approves a draw the apply can only half
 * pay. No shipped enchant names one reagent twice, so this guards the shape.
 */
function planEnchantReagentDraw(
  ctx: SimContext,
  pid: number,
  enchant: EnchantDef,
): readonly ReagentSourcePlan[] | null {
  const vaultStock = vaultDrawStock(ctx, pid);
  const carriedPlanned = new Map<string, number>();
  const vaultPlanned = new Map<string, number>();
  const carriedCount = countMinusPlanned((id) => ctx.countItem(id, pid), carriedPlanned);
  const vaultCount = countMinusPlanned(drawableCounterFor(vaultStock), vaultPlanned);
  const plans: ReagentSourcePlan[] = [];
  for (const reagent of enchant.reagents) {
    const plan = planReagentSourceDraw(reagent.itemId, reagent.count, carriedCount, vaultCount, [
      reagent.itemId,
    ]);
    if (plan.shortfall !== 0) return null;
    tallyPlannedTakes(carriedPlanned, plan.carried);
    tallyPlannedTakes(vaultPlanned, plan.vault);
    plans.push(plan);
  }
  return plans;
}

/** Spend a planned reagent draw for real: bag takes through ctx.removeItem,
 *  vault takes through consumePlayerVaultStock. Returns the vault units that
 *  actually moved, in spend order, for the caller's result field. */
function applyEnchantReagentDraw(
  ctx: SimContext,
  pid: number,
  meta: PlayerMeta | undefined,
  plans: readonly ReagentSourcePlan[],
): GradeRemoval[] {
  const drawn: GradeRemoval[] = [];
  for (const plan of plans) {
    for (const take of plan.carried) ctx.removeItem(take.itemId, take.count, pid);
    // REACHABLE ONLY BY A BUG, both guards. The whole draw was planned before
    // any of it was applied (planEnchantReagentDraw), off drawableVaultCount
    // over this same live record, tallying both pools, so no take names an
    // undrawable row, exceeds what its row held, or double-claims another
    // reagent's units; and with no meta the planner saw a null vault and
    // produced no vault takes at all. They stay because a take in this list is
    // a claim that units really moved, and recording only what committed is
    // the safe direction if that ever stops being true.
    for (const take of plan.vault) {
      if (meta && consumePlayerVaultStock(meta, take.itemId, take.count)) drawn.push(take);
    }
  }
  // ONE emission site for all three apply arms: the tick-side ledger record
  // for what just left the vault (see emitVaultCraftConsume). Silent for a
  // bags-only enchant, so the pre-vault event stream is byte-identical.
  if (drawn.length > 0 && meta) {
    emitVaultCraftConsume(ctx, meta, drawn);
    // What this fire is FOR on a vault draw: the wireRev bump, the dirty flag
    // that makes hosts re-send the derived state whose inputs just moved. Its
    // collect-objective recompute reads ctx.countItem (CARRIED inventory
    // only), so the vault units themselves change no objective; and quest
    // presence (quest_item_presence.ts playerHoldsQuestItem, which does read
    // meta.vault) is a live predicate needing no recompute. DELIBERATE
    // asymmetry with crafting.ts's fire-once-at-the-end shape: the carried
    // takes above go through ctx.removeItem, which fires the hook itself as
    // part of its contract for every caller, and forking that contract for
    // this one call site is not worth the handful of redundant idempotent
    // fires a per-enchant-command reagent list can produce (this path runs
    // per player command, never per tick).
    ctx.onInventoryChangedForQuests(meta);
  }
  return drawn;
}

/** The success result the three apply arms return, carrying the vault ledger
 *  ONLY when at least one unit really came out of the vault: a bags-only
 *  enchant (every enchant before this feature) returns the byte-identical
 *  two-field object it always did. */
function enchantSuccess(
  itemId: string,
  enchantId: string,
  vaultDraws: readonly GradeRemoval[],
): ApplyEnchantResult {
  const result: ApplyEnchantResult = { ok: true, itemId, enchantId };
  if (vaultDraws.length > 0) result.vaultDraws = vaultDraws;
  return result;
}

/** Model a planned reagent draw on a bag SCRATCH for the #2350 capacity gates:
 *  ONLY the carried takes. A vault-sourced unit never occupied a bag slot, so
 *  it frees none, and removing it from the scratch would over-credit room and
 *  admit an enchant whose minted copy then has nowhere to land. */
function removePlannedReagentsFromScratch(
  scratch: InvSlot[],
  plans: readonly ReagentSourcePlan[],
): void {
  for (const plan of plans) {
    for (const take of plan.carried) removeStacked(scratch, take.itemId, take.count);
  }
}

/** Resolve one apply-enchant attempt against the copy WORN in `slot`, enchanting
 *  it in place (the classic behavior: no unequip / enchant / re-equip dance).
 *  Every gate mirrors the bagged arm below one for one: the enchant must target
 *  this item's slot (checked by the shared caller), the named slot must actually
 *  be wearing this exact item id, the worn copy must NOT already be enchanted,
 *  every reagent must be payable from the bags and then the Materials Vault
 *  (all-or-nothing across both pools), and the shared action throttle applies.
 *  On success the merged payload (the SAME
 *  enchantedPayloadFor the bagged arm mints, so signer / masterwork / legacy
 *  rolled.quality survival is one contract, not two) is written straight onto
 *  PlayerMeta.equipmentInstance[slot] and the stats are re-baked.
 *
 *  The discriminator is a SLOT, deliberately, and not an item id: ring1/ring2
 *  and mainhand/offhand can each be wearing an identical copy of one item id,
 *  and only the slot says which of the two the player aimed at. */
function resolveApplyEnchantWorn(
  ctx: SimContext,
  pid: number,
  itemId: string,
  enchant: EnchantDef,
  slot: EquipSlot,
  confirmReplace?: boolean,
): ApplyEnchantResult {
  const enchantId = enchant.id;
  const r = ctx.resolve(pid);
  if (!r) return { ok: false, itemId, enchantId, reason: 'not_held' };
  const { meta, e: p } = r;
  // An empty slot, or a slot wearing something else, denies with the same
  // not_held answer the bagged arm gives when no eligible copy is held.
  // Untrusted input: the client names a slot, the sim decides what is in it.
  if (meta.equipment[slot] !== itemId) {
    return { ok: false, itemId, enchantId, reason: 'not_held' };
  }
  // An ABSENT payload is a plain worn copy, which is enchantable (exactly like
  // a plain fungible bagged copy). A payload that isEnchantedInstance reads as
  // already enchanted: without the explicit confirmReplace flag that denies
  // with the dedicated already_enchanted reason (#2415: the honest message,
  // not the old misleading not_held), and WITH it the worn copy is replaced in
  // place. A signed or masterwork payload is neither, and stays eligible for
  // the plain arm; the slot discriminator means the player named this exact
  // copy, so the flag never has to pick a victim here.
  const worn = meta.equipmentInstance?.[slot];
  const replacing = worn !== undefined && isEnchantedInstance(worn);
  if (replacing) {
    // Strict boolean-true, the same house rule the dispatch and the bagged
    // arm apply: the resolver is the authoritative re-validation layer, so a
    // truthy non-boolean from any future non-WS caller must read as
    // unconfirmed here too, never as consent to destroy.
    if (confirmReplace !== true) {
      return { ok: false, itemId, enchantId, reason: 'already_enchanted' };
    }
    // Re-applying the identical enchant id is NOT denied: it falls straight
    // through to the ordinary replace mint below, which subtracts the old
    // bonus and re-adds the same one, netting to byte-identical stats. The
    // player still pays the reagent cost and still gains Enchanting skill, so
    // this is the sanctioned way to burn materials and train the profession
    // on a piece already carrying the enchant they want.
    // Defensive, unreachable on honest data (enchant ids are frozen
    // content-as-code): a marker id that no longer resolves cannot be
    // subtracted exactly, so the copy stays refused instead of stacking the
    // old bonus under the new one. Only a hand-edited save can get here.
    if (worn.enchant !== undefined && !ENCHANTS[worn.enchant]) {
      return { ok: false, itemId, enchantId, reason: 'already_enchanted' };
    }
  }
  const reagentPlans = planEnchantReagentDraw(ctx, pid, enchant);
  if (!reagentPlans) {
    return { ok: false, itemId, enchantId, reason: 'insufficient_materials' };
  }
  // Craft Cast System Phase 4: no shared action throttle; cast duration paces.
  // NO #2350 bag-capacity gate on this arm, deliberately: nothing enters the
  // bags. The enchanted copy is rewritten in place on the worn slot and the
  // reagents only leave, so this action can never need a free bag slot. The
  // capacity gate belongs to the bagged arm alone, where the mint really does
  // land in the inventory. (Which pool a reagent came out of changes nothing
  // here for the same reason: this arm has no bag-space question to answer.)
  const vaultReservation = reservePlannedVaultConsumption(
    ctx,
    pid,
    reagentPlans,
    meta.vault.upgrades,
  );
  if (vaultReservation === null) {
    return { ok: false, itemId, enchantId, reason: 'busy' };
  }
  const vaultDraws = applyEnchantReagentDraw(ctx, pid, meta, reagentPlans);
  // Commit only when every planned vault take moved, cancel on any shortfall.
  // The shortfall arm is reachable only by a bug (applyEnchantReagentDraw's
  // guard note), and under-claiming is the safe direction for the durable
  // audit record: recording only what committed.
  settleVaultConsumptionReservation(
    vaultReservation,
    reagentPlans.reduce((n, plan) => n + plan.vault.length, 0),
    vaultDraws.length,
  );
  meta.equipmentInstance ??= {};
  meta.equipmentInstance[slot] = replacing
    ? // The replace mint: old enchant peeled off exactly, new one applied,
      // every other payload layer byte-identical. The old enchant is destroyed
      // outright, no material refund (#2415 ruling).
      replacedEnchantPayloadFor(worn, enchant)
    : enchantedPayloadFor(worn, enchant);
  // Make the stat pipeline see it: recalcPlayerStats reads the per-slot
  // rolled.stats off equipmentInstance (entity.ts), which is the same read
  // items.ts equipItem re-bakes after moving a payload into that map, so an
  // in-place enchant has to re-bake exactly the same way. That call also rebuilds
  // the render mirror e.equippedInstances, which is what the server's `eqi`
  // identity-diff (server/game.ts identityFields + the cache.idJson compare)
  // picks up on the next snapshot: no extra dirty-marking is needed.
  recalcPlayerStats(p, meta.cls, meta.equipment, ctx.playerMods(meta), meta.equipmentInstance);
  // The lineage row: the worn copy changed in place and kept its guid (both
  // payload transforms clone it through), so it records a `modify` naming
  // the enchant. Draw-free; an untracked copy records nothing.
  recordTrackedChange(
    ctx,
    meta,
    itemId,
    meta.equipmentInstance[slot],
    'modify',
    'enchant',
    enchantId,
  );
  // Same skill gain as the bagged arm: the applied enchant's reagent-derived tier.
  grantEnchantingSkill(ctx, meta, enchantGainTier(enchant));
  return enchantSuccess(itemId, enchantId, vaultDraws);
}

/** The #2415 bagged replace arm: resolve one CONFIRMED apply onto the pinned
 *  already-enchanted victim copy of `itemId` (replaceVictimIndex: the
 *  highest-index enchanted copy, the same end-first order every remover in
 *  this repo walks). Reached only from resolveApplyEnchant below, which has
 *  already cleared the shared unknown_item/unknown_enchant/wrong_slot gates,
 *  proven an enchanted copy is held, and seen the explicit confirmReplace
 *  flag. Gate order mirrors the plain arm one for one: target validity (the
 *  defensive unknown-old-marker refuse; an identical-enchant-id victim falls
 *  through as a normal replace, not a deny), reagents
 *  all-or-nothing, the shared action throttle, then the #2350 capacity gate,
 *  every deny side-effect-free. The gate and the live removal share ONE
 *  victim walk (consumeEnchantedVictim) and ONE mint transform
 *  (replacedEnchantPayloadFor), so neither can drift from what is actually
 *  consumed and granted (#2139). The old enchant is destroyed outright, no
 *  material refund; signer, masterwork stats, and boundTo/bindOnTrade carry
 *  through byte-identical; the skill gain and throttle stamp are exactly the
 *  plain apply's (replacement is just an apply: off-wheel, no fee ladder). */
function resolveReplaceEnchantBagged(
  ctx: SimContext,
  pid: number,
  itemId: string,
  enchant: EnchantDef,
): ApplyEnchantResult {
  const enchantId = enchant.id;
  // ctx.resolve, NOT ctx.players.get: this arm splices meta.inventory directly
  // (consumeEnchantedVictim) but mints through ctx.addItemInstance, which
  // no-ops unless resolve finds BOTH the meta and the entity. Guarding on the
  // meta alone would let a meta-without-entity state destroy the victim and
  // mint nothing. The plain arm cannot lose that way (its removal and its mint
  // both fail through the same resolve), and the worn arm already resolves;
  // this makes the third arm match. Unreachable on the shipped path, but
  // resolveApplyEnchant is exported and called with a raw pid by tests and any
  // future host.
  const meta = ctx.resolve(pid)?.meta;
  const victimIdx = meta ? replaceVictimIndex(meta.inventory, itemId) : -1;
  const victim = meta && victimIdx >= 0 ? meta.inventory[victimIdx].instance : undefined;
  // Unreachable (the caller proved an enchanted copy is held), kept as the
  // honest deny for a torn intermediate state rather than a crash.
  if (!meta || !victim) return { ok: false, itemId, enchantId, reason: 'not_held' };
  // Re-applying the identical enchant id is NOT denied here either: it falls
  // straight through to the ordinary replace mint below (subtract the old
  // bonus, re-add the same one, net byte-identical stats), paying reagents
  // and gaining Enchanting skill exactly like any other confirmed replace.
  // Defensive, unreachable on honest data (enchant ids are frozen
  // content-as-code): a marker id that no longer resolves cannot be
  // subtracted exactly, so the copy stays refused instead of stacking the old
  // bonus under the new one. Only a hand-edited save can get here.
  if (victim.enchant !== undefined && !ENCHANTS[victim.enchant]) {
    return { ok: false, itemId, enchantId, reason: 'already_enchanted' };
  }
  const reagentPlans = planEnchantReagentDraw(ctx, pid, enchant);
  if (!reagentPlans) {
    return { ok: false, itemId, enchantId, reason: 'insufficient_materials' };
  }
  // Craft Cast System Phase 4: no shared action throttle; cast duration paces.
  // #2350 capacity gate. Replacement is nearly always net-neutral (one copy
  // out, one copy in, reagents only leave), but not provably: the victim can
  // sit in a surviving multi-unit stack (identical enchanted copies merged),
  // in which case the replaced copy needs its own home. Model the removals
  // with the SAME walks the live path runs below and pre-fit the SAME mint.
  const scratch = meta.inventory.map((s) => ({ ...s }));
  // The `?? victim` arm is unreachable (scratch is a content-identical copy of
  // the array the peek above found the victim in) and deliberately kept as the
  // safe direction: were it ever taken, the gate would model the mint without
  // modeling the removal, which under-counts free space and denies MORE.
  const scratchVictim = consumeEnchantedVictim(scratch, itemId) ?? {
    instance: victim,
    craftedRecipeId: meta.inventory[victimIdx]?.craftedRecipeId,
  };
  // Carried takes only: a vault-sourced reagent frees no bag slot (the victim
  // above is a separate matter and is always a carried copy).
  removePlannedReagentsFromScratch(scratch, reagentPlans);
  if (
    countFit(
      scratch,
      bagPools(meta.bags),
      itemId,
      1,
      replacedEnchantPayloadFor(scratchVictim.instance ?? victim, enchant),
      scratchVictim.craftedRecipeId,
    ) < 1
  ) {
    return { ok: false, itemId, enchantId, reason: 'no_bag_space' };
  }
  const vaultReservation = reservePlannedVaultConsumption(
    ctx,
    pid,
    reagentPlans,
    meta.vault.upgrades,
  );
  if (vaultReservation === null) {
    return { ok: false, itemId, enchantId, reason: 'busy' };
  }
  const consumed = consumeEnchantedVictim(meta.inventory, itemId);
  // Deny rather than mint when nothing was consumed. Note what this does and
  // does NOT cover: consumeEnchantedVictim returns undefined ONLY from its
  // no-victim-found arm, which is before it touches the array, so today this
  // is a clean pre-mutation bail. It is NOT a guard against a future helper
  // that mutates and then returns undefined: that shape would already have
  // destroyed the copy by the time we get here, and this return would skip the
  // mint, losing the item rather than duping it. Any such change has to keep
  // the removal and the mint atomic here, not lean on this line.
  if (!consumed?.instance) {
    vaultReservation?.cancel();
    return { ok: false, itemId, enchantId, reason: 'not_held' };
  }
  ctx.onInventoryChangedForQuests(meta);
  const vaultDraws = applyEnchantReagentDraw(ctx, pid, meta, reagentPlans);
  // Commit only when every planned vault take moved, cancel on any shortfall.
  // The shortfall arm is reachable only by a bug (applyEnchantReagentDraw's
  // guard note), and under-claiming is the safe direction for the durable
  // audit record: recording only what committed.
  settleVaultConsumptionReservation(
    vaultReservation,
    reagentPlans.reduce((n, plan) => n + plan.vault.length, 0),
    vaultDraws.length,
  );
  // silent + callerLogs, exactly like the plain apply mint below: the
  // enchantResult event fires its own dedicated cue (audio.enchant in
  // src/game/audio.ts) and logs the one enchant line. This mint re-grants the
  // player's OWN copy, so the hub's "You receive:" line told them they had
  // received an item that never left their bags (#2430).
  // craftedRecipeId re-stamps the consumed slot's plain-stack craft marker onto
  // the replacement: the payload transform above carries every `instance` field
  // through, but the marker lives on the SLOT, so without this the replace arm
  // would launder a self-crafted piece exactly as the plain apply arm did.
  // movement: this re-mints the player's OWN copy in place, the same reason
  // silent + callerLogs are set, so it is not a new acquisition for the
  // Reliquary tally either (re-enchanting a relic must not raise its count).
  const replaced = replacedEnchantPayloadFor(consumed.instance, enchant);
  ctx.addItemInstance(itemId, replaced, pid, 1, {
    silent: true,
    callerLogs: true,
    craftedRecipeId: consumed.craftedRecipeId,
    movement: true,
  });
  // The lineage row: the re-grant above carried the copy's guid back to the
  // same holder, so the hub recorded nothing; the enchant changed the copy in
  // place, so it records a `modify` naming the new enchant. Draw-free.
  recordTrackedChange(ctx, meta, itemId, replaced, 'modify', 'enchant', enchantId);
  // Quality-tiered gain: the applied enchant's reagent-derived tier, exactly
  // like the plain arms (also stamps the shared throttle).
  grantEnchantingSkill(ctx, meta, enchantGainTier(enchant));
  return enchantSuccess(itemId, enchantId, vaultDraws);
}

/** Resolve one apply-enchant attempt against a HELD (bagged, not currently
 *  equipped) eligible copy of `itemId`: a plain fungible copy, or an
 *  instanced copy that has NOT itself been enchanted yet (crafted rare+ gear;
 *  see countEnchantableItem). Denies (no side effect) if the item or enchant
 *  id is unknown, the enchant does not target this item's slot, the player
 *  holds no eligible copy, or any reagent is short (all-or-nothing, same
 *  reagent-availability discipline crafting.ts's craftItem uses).
 *  On success: consumes exactly one eligible copy (removeEnchantableItem, so
 *  an already-enchanted copy of the same item is never silently overwritten)
 *  and every reagent, then grants a freshly-instanced copy carrying the
 *  enchant's stat bonus (ctx.addItemInstance): equipping THAT copy is what
 *  carries the bonus into recalcPlayerStats (see items.ts equipItem). If the
 *  consumed copy was itself instanced (a crafted rare+ piece carrying a
 *  signer payload, a masterwork copy carrying baked bonus stats, or a
 *  legacy rolled.quality copy), that payload is merged into the new instance
 *  rather than dropped (stats sum ADDITIVELY), so enchanting a crafted or
 *  masterwork item does not erase its crafter attribution
 *  (battlefield_xp.ts), its masterwork bonus, or legacy rolled.quality
 *  (#1712 round-3 review).
 *
 *  `slot` selects the WORN arm instead (resolveApplyEnchantWorn above): the copy
 *  equipped in that exact equipment slot is enchanted in place, so worn gear
 *  needs no unequip / enchant / re-equip round trip. Omitted, this resolves
 *  against the bags exactly as before.
 *
 *  `confirmReplace` (#2415) is the explicit consent that unlocks replacing an
 *  EXISTING enchant: with it set and an already-enchanted copy held (worn, or
 *  the pinned bagged victim), the old enchant is destroyed and the new one
 *  applied surgically (resolveReplaceEnchantBagged / the worn replace arm).
 *  Without it, an enchanted-only target denies with the dedicated
 *  already_enchanted reason, never a silent overwrite. The flag is inert when
 *  an unenchanted eligible copy exists and no enchanted one does: consent to
 *  destroy is meaningless when nothing would be destroyed, so the plain arm
 *  proceeds (this also keeps a confirmed command race-safe when the enchanted
 *  copy left the bags between dialog and accept: it falls back to a deny or a
 *  destroy-nothing apply, never a surprise overwrite of a different copy).
 *  The converse is NOT symmetric and is deliberate: when BOTH an enchanted and
 *  an unenchanted copy of the item id are held, the flag still routes to the
 *  replace arm, so a confirmed command destroys the enchant rather than
 *  quietly spending the free copy. The player asked for this specific copy in
 *  the picker (the replace row is the only sender of the flag), and silently
 *  redirecting a confirmed destroy onto a different copy would be the bigger
 *  surprise.
 *
 *  DENY LADDER, in order, and the order is deliberate the way #2415's
 *  flag-before-id-compare is (evaluateApplyEnchantAdmission mirrors it arm for
 *  arm, and src/ui/hud/professions/enchant_apply_view.ts mirrors the first four so the picker
 *  never offers what this refuses):
 *    1. unknown_item / unknown_enchant: nothing to reason about without both
 *       defs, so they come first whatever else is wrong.
 *    2. (retired) rift_gear: Riftbound bands were once refused by id; the rift
 *       rebuild now carries the enchant marker (rift/progression.ts), so a
 *       band is judged like any other ring from here on.
 *    3. not_perfected: a requiresPerfected enchant is a fact about the
 *       ENCHANT, so it is answered before the slot compare. Deliberate: the
 *       Lucent Infusion refuses identically whether the player aimed it at a
 *       chest piece or a boot, and the message never changes under them when
 *       phase 12 moves its slot.
 *    4. wrong_slot: the enchant does not target this item's slot kind.
 *    5. insufficient_skill: the applier cannot work this tier at all. Above
 *       the holding and material checks because it is the standing fact about
 *       the CRAFTER, not about this attempt's inventory: telling a skill-40
 *       enchanter to go find more reagents would send them shopping for an
 *       enchant they still could not apply.
 *    6. per-arm holding gates (not_held, already_enchanted), then reagents
 *       (all-or-nothing), then the #2350 capacity gate.
 *  Every deny is side-effect free and draws no rng. */
export function resolveApplyEnchant(
  ctx: SimContext,
  pid: number,
  itemId: string,
  enchantId: string,
  slot?: EquipSlot,
  confirmReplace?: boolean,
): ApplyEnchantResult {
  const itemDef = ITEMS[itemId];
  if (!itemDef) return { ok: false, itemId, enchantId, reason: 'unknown_item' };
  const enchant = ENCHANTS[enchantId];
  if (!enchant) return { ok: false, itemId, enchantId, reason: 'unknown_enchant' };
  // ONE applier resolution, the same ctx.resolve seam the admission twin uses,
  // so both twins judge a meta-without-entity ghost identically (the mirror
  // contract; a players.get read here once made the twins diverge on that
  // defensive-only path). Rungs 2 and 4 of the deny ladder, shared by every
  // arm: a missing meta refuses the same way a marker-less copy and a skill-0
  // character do, and neither gate touches state or draws rng.
  const applier = ctx.resolve(pid)?.meta;
  if (!isEnchantKnown(enchant, applier?.knownRecipes)) {
    return { ok: false, itemId, enchantId, reason: 'recipe_not_learned' };
  }
  if (
    enchant.requiresPerfected &&
    !(applier && holdsPerfectedTarget(applier, itemId, slot, confirmReplace))
  ) {
    return { ok: false, itemId, enchantId, reason: 'not_perfected' };
  }
  // The slot-kind gate is shared by both arms: an item declares its slot KIND
  // ('ring' for either finger, 'mainhand' for a one-hand weapon worn in either
  // hand), which is what an enchant's itemSlot names.
  if (itemDef.slot !== enchant.itemSlot) {
    return { ok: false, itemId, enchantId, reason: 'wrong_slot' };
  }
  if (!enchantAdmitsWeaponHand(enchant, itemDef)) {
    return { ok: false, itemId, enchantId, reason: 'wrong_slot' };
  }
  if (
    enchant.skillReq !== undefined &&
    skillInCraft(applier?.craftSkills ?? {}, 'enchanting') < enchant.skillReq
  ) {
    return { ok: false, itemId, enchantId, reason: 'insufficient_skill' };
  }
  if (slot) return resolveApplyEnchantWorn(ctx, pid, itemId, enchant, slot, confirmReplace);
  // The bagged eligibility split (#2415): countItem sees every bagged copy,
  // countEnchantableItem only the not-yet-enchanted ones, so the difference
  // is the enchanted holding. Confirmed replace targets that holding; the
  // no-flag deny names the real cause (already_enchanted vs not_held) instead
  // of collapsing both into the old misleading not_held.
  const enchantableHeld = ctx.countEnchantableItem(itemId, pid);
  const enchantedHeld = ctx.countItem(itemId, pid) - enchantableHeld;
  if (confirmReplace === true && enchantedHeld >= 1) {
    return resolveReplaceEnchantBagged(ctx, pid, itemId, enchant);
  }
  if (enchantableHeld < 1) {
    return {
      ok: false,
      itemId,
      enchantId,
      reason: enchantedHeld >= 1 ? 'already_enchanted' : 'not_held',
    };
  }
  const reagentPlans = planEnchantReagentDraw(ctx, pid, enchant);
  if (!reagentPlans) {
    return { ok: false, itemId, enchantId, reason: 'insufficient_materials' };
  }
  // The same meta the two Lucent-tier gates above read; resolved once.
  const meta = applier;
  // Craft Cast System Phase 4: no shared action throttle; cast duration paces.
  // #2350 capacity gate: the freshly-enchanted instance must fit AFTER the
  // consumed copy and every CARRIED reagent leave, so model all of it on a
  // scratch copy: the victim via consumeOneScratch (the isEnchantedInstance
  // exclusion mirrors removeEnchantableItem's victim order, and the not_held
  // gate above already proved an eligible copy exists), the reagents via the
  // plan's carried takes ONLY (a vault-sourced unit was never in a bag, so it
  // frees no room and modeling it here would admit an enchant whose mint has
  // nowhere to land), and the grant via the SAME enchantedPayloadFor the
  // success path mints below, so a byte-equal enchanted stack with room still
  // counts as fitting. Denies with no side effect and draws nothing.
  // The mint below also re-stamps the victim's craftedRecipeId, which this
  // model deliberately does NOT carry: consumeOneScratch reports the payload
  // only, and countFit uses the marker solely to pick which dest stack a grant
  // may merge into. Every enchantable item is equippable gear (an enchant
  // declares an itemSlot), gear is stack-cap 1, so no mergeable dest stack can
  // exist and the marker cannot change this answer. If a STACKABLE item ever
  // becomes enchantable, that stops holding: widen consumeOneScratch to return
  // an InventoryUnit and thread the marker through here, or the gate starts
  // disagreeing with the grant about what merges.
  if (meta) {
    const scratch = meta.inventory.map((s) => ({ ...s }));
    const victim = consumeOneScratch(scratch, itemId, isEnchantedInstance);
    removePlannedReagentsFromScratch(scratch, reagentPlans);
    if (
      countFit(scratch, bagPools(meta.bags), itemId, 1, enchantedPayloadFor(victim, enchant)) < 1
    ) {
      return { ok: false, itemId, enchantId, reason: 'no_bag_space' };
    }
  }
  const vaultReservation = reservePlannedVaultConsumption(
    ctx,
    pid,
    reagentPlans,
    meta?.vault.upgrades ?? 0,
  );
  if (vaultReservation === null) {
    return { ok: false, itemId, enchantId, reason: 'busy' };
  }
  const [consumed] = ctx.removeEnchantableItem(itemId, 1, pid);
  if (!consumed) {
    vaultReservation?.cancel();
    return { ok: false, itemId, enchantId, reason: 'not_held' };
  }
  const vaultDraws = applyEnchantReagentDraw(ctx, pid, meta, reagentPlans);
  // Commit only when every planned vault take moved, cancel on any shortfall.
  // The shortfall arm is reachable only by a bug (applyEnchantReagentDraw's
  // guard note), and under-claiming is the safe direction for the durable
  // audit record: recording only what committed.
  settleVaultConsumptionReservation(
    vaultReservation,
    reagentPlans.reduce((n, plan) => n + plan.vault.length, 0),
    vaultDraws.length,
  );
  // The minted payload: the consumed copy's markers plus the enchant's
  // additive bonus and marker (enchantedPayloadFor above, shared with the
  // capacity gate).
  const merged = enchantedPayloadFor(consumed?.instance, enchant);
  // silent + callerLogs: the enchantResult event fires its own dedicated cue
  // (audio.enchant in src/game/audio.ts) and logs the one enchant line. This
  // mint re-grants the player's OWN copy, so the hub's "You receive:" line
  // told them they had received an item that never left their bags (#2430).
  // craftedRecipeId re-stamps the consumed slot's plain-stack craft marker: a
  // COMMON crafted piece carries its provenance on the slot with no `instance`
  // at all, so enchanting it used to hand back a copy indistinguishable from a
  // found one, and disenchanting that copy then paid full Enchanting skill,
  // reopening the anti-farm gate (professions/crafting.ts
  // isCraftedDisenchantTrackedOutput) through a craft -> enchant -> disenchant
  // loop the player runs entirely on their own gear.
  // movement: the plain apply arm re-mints the player's own copy too (see the
  // replace arm above), so it is a relocation, not an acquisition.
  ctx.addItemInstance(itemId, merged, pid, 1, {
    silent: true,
    callerLogs: true,
    craftedRecipeId: consumed?.craftedRecipeId,
    movement: true,
  });
  // The lineage row, the replace arm's rule: a tracked copy kept its guid
  // through the same-holder re-grant, so the enchant is a `modify` on it (the
  // Lucent Infusion included). A copy that had no guid yet was minted by the
  // hub just now, and that mint row stands alone. Draw-free.
  if (meta) recordTrackedChange(ctx, meta, itemId, merged, 'modify', 'enchant', enchantId);
  // Quality-tiered gain: the applied enchant's reagent-derived tier.
  if (meta) grantEnchantingSkill(ctx, meta, enchantGainTier(enchant));
  return enchantSuccess(itemId, enchantId, vaultDraws);
}

/**
 * Pre-consume admission for an apply-enchant cast start. Mirrors the deny
 * arms of resolveApplyEnchant (and its worn/replace sub-arms) without
 * mutating inventory or equipment. confirmReplace must already be true to
 * start a cast against an already-enchanted target (confirm dialog is the
 * gate; the cast is only the pace).
 *
 * The Lucent-tier gates (not_perfected, insufficient_skill) live here as well
 * as in the resolver, in the same ladder position, so the refusal lands at cast
 * START: an enchant the applier cannot work must never buy a cast bar, and the
 * family-cast model expects an admitted cast to be one that can complete.
 */
export function evaluateApplyEnchantAdmission(
  ctx: SimContext,
  pid: number,
  itemId: string,
  enchantId: string,
  slot?: EquipSlot,
  confirmReplace?: boolean,
): ApplyEnchantResult | null {
  const itemDef = ITEMS[itemId];
  if (!itemDef) return { ok: false, itemId, enchantId, reason: 'unknown_item' };
  const enchant = ENCHANTS[enchantId];
  if (!enchant) return { ok: false, itemId, enchantId, reason: 'unknown_enchant' };
  // ONE applier resolution for the whole twin, through the seam its holding
  // gates already use. Reading the two Lucent gates off ctx.players while every
  // gate below them reads ctx.resolve would let a meta-without-entity ghost be
  // judged present by the first pair and absent by the rest, which is exactly
  // the divergence the deny ladder's fixed order exists to prevent. The ladder
  // ORDER is unchanged: the two gates still answer before not_held.
  const r = ctx.resolve(pid);
  const applier = r?.meta;
  if (!isEnchantKnown(enchant, applier?.knownRecipes)) {
    return { ok: false, itemId, enchantId, reason: 'recipe_not_learned' };
  }
  if (
    enchant.requiresPerfected &&
    !(applier && holdsPerfectedTarget(applier, itemId, slot, confirmReplace))
  ) {
    return { ok: false, itemId, enchantId, reason: 'not_perfected' };
  }
  if (itemDef.slot !== enchant.itemSlot) {
    return { ok: false, itemId, enchantId, reason: 'wrong_slot' };
  }
  if (!enchantAdmitsWeaponHand(enchant, itemDef)) {
    return { ok: false, itemId, enchantId, reason: 'wrong_slot' };
  }
  if (
    enchant.skillReq !== undefined &&
    skillInCraft(applier?.craftSkills ?? {}, 'enchanting') < enchant.skillReq
  ) {
    return { ok: false, itemId, enchantId, reason: 'insufficient_skill' };
  }
  if (!r) return { ok: false, itemId, enchantId, reason: 'not_held' };
  const { meta } = r;

  if (slot) {
    if (meta.equipment[slot] !== itemId) {
      return { ok: false, itemId, enchantId, reason: 'not_held' };
    }
    const worn = meta.equipmentInstance?.[slot];
    const replacing = worn !== undefined && isEnchantedInstance(worn);
    if (replacing) {
      if (confirmReplace !== true) {
        return { ok: false, itemId, enchantId, reason: 'already_enchanted' };
      }
      // An identical-enchant-id target is NOT denied: it admits like any
      // other confirmed replace (see resolveApplyEnchantWorn).
      if (worn.enchant !== undefined && !ENCHANTS[worn.enchant]) {
        return { ok: false, itemId, enchantId, reason: 'already_enchanted' };
      }
    }
    // The SAME two-pool plan the worn resolver runs, so a cast can never start
    // on materials the resolve then cannot source, or be refused at start for
    // materials the resolve would have found in the vault.
    if (!planEnchantReagentDraw(ctx, pid, enchant)) {
      return { ok: false, itemId, enchantId, reason: 'insufficient_materials' };
    }
    return null;
  }

  const enchantableHeld = ctx.countEnchantableItem(itemId, pid);
  const enchantedHeld = ctx.countItem(itemId, pid) - enchantableHeld;
  if (confirmReplace === true && enchantedHeld >= 1) {
    const victimIdx = replaceVictimIndex(meta.inventory, itemId);
    const victim = victimIdx >= 0 ? meta.inventory[victimIdx].instance : undefined;
    if (!victim) return { ok: false, itemId, enchantId, reason: 'not_held' };
    // An identical-enchant-id victim is NOT denied: it admits like any other
    // confirmed replace (see resolveReplaceEnchantBagged).
    if (victim.enchant !== undefined && !ENCHANTS[victim.enchant]) {
      return { ok: false, itemId, enchantId, reason: 'already_enchanted' };
    }
    const reagentPlans = planEnchantReagentDraw(ctx, pid, enchant);
    if (!reagentPlans) {
      return { ok: false, itemId, enchantId, reason: 'insufficient_materials' };
    }
    const scratch = meta.inventory.map((s) => ({ ...s }));
    const scratchVictim = consumeEnchantedVictim(scratch, itemId) ?? {
      instance: victim,
      craftedRecipeId: meta.inventory[victimIdx]?.craftedRecipeId,
    };
    removePlannedReagentsFromScratch(scratch, reagentPlans);
    if (
      countFit(
        scratch,
        bagPools(meta.bags),
        itemId,
        1,
        replacedEnchantPayloadFor(scratchVictim.instance ?? victim, enchant),
        scratchVictim.craftedRecipeId,
      ) < 1
    ) {
      return { ok: false, itemId, enchantId, reason: 'no_bag_space' };
    }
    return null;
  }
  if (enchantableHeld < 1) {
    return {
      ok: false,
      itemId,
      enchantId,
      reason: enchantedHeld >= 1 ? 'already_enchanted' : 'not_held',
    };
  }
  const reagentPlans = planEnchantReagentDraw(ctx, pid, enchant);
  if (!reagentPlans) {
    return { ok: false, itemId, enchantId, reason: 'insufficient_materials' };
  }
  const scratch = meta.inventory.map((s) => ({ ...s }));
  const victim = consumeOneScratch(scratch, itemId, isEnchantedInstance);
  removePlannedReagentsFromScratch(scratch, reagentPlans);
  if (countFit(scratch, bagPools(meta.bags), itemId, 1, enchantedPayloadFor(victim, enchant)) < 1) {
    return { ok: false, itemId, enchantId, reason: 'no_bag_space' };
  }
  return null;
}

/** Command entry point: validates and STARTS an ENCHANT_CAST_ID cast.
 *  Reagents and the enchant apply resolve only on completeApplyEnchantCast.
 *  `slot` names a worn equipment slot; `confirmReplace` is #2415 consent
 *  (required before start when the target is already enchanted). */
export function applyEnchant(
  ctx: SimContext,
  itemId: string,
  enchantId: string,
  pid?: number,
  slot?: EquipSlot,
  confirmReplace?: boolean,
): ApplyEnchantResult {
  const r = ctx.resolve(pid);
  if (!r) return { ok: false, itemId, enchantId, reason: 'unknown_item' };
  const { meta, e: p } = r;
  if (p.castingAbility || isConsuming(p)) {
    return { ok: false, itemId, enchantId, reason: 'busy' };
  }
  const denial = evaluateApplyEnchantAdmission(
    ctx,
    meta.entityId,
    itemId,
    enchantId,
    slot,
    confirmReplace,
  );
  if (denial) return denial;
  // #2415 consent pin: record WHICH existing enchant the confirmReplace
  // consent was given against ('' when the target is unenchanted), so a
  // mid-cast copy swap cannot spend the consent destroying a different one.
  let targetPin = '';
  if (confirmReplace === true) {
    if (slot) {
      targetPin = meta.equipmentInstance?.[slot]?.enchant ?? '';
    } else {
      const victimIdx = replaceVictimIndex(meta.inventory, itemId);
      targetPin = victimIdx >= 0 ? (meta.inventory[victimIdx].instance?.enchant ?? '') : '';
    }
  }
  beginEnchantFamilyCast(ctx, p, ENCHANT_CAST_ID, {
    itemId,
    bagSlot: -1,
    enchantId,
    equipSlot: slot ?? '',
    confirmReplace: confirmReplace === true,
    targetPin,
  });
  return { ok: true, itemId, enchantId, casting: true };
}

/** Completion of a running apply-enchant cast. Re-validates and applies
 *  resolveApplyEnchant; emits enchantResult. */
export function completeApplyEnchantCast(ctx: SimContext, p: Entity, meta: PlayerMeta): void {
  const session = clearEnchantCastSession(p);
  // Empty session: silent no-op (completeRechargeCast precedent).
  if (session.itemId === '') return;
  const equipSlot = session.equipSlot ? (session.equipSlot as EquipSlot) : undefined;
  // #2415 consent staleness re-check: with replace consent armed, if the
  // target NOW carries a different enchant than the one consented to (a
  // mid-cast equip or bag swap), deny with already_enchanted so the player
  // confirms against what is actually there. A target that lost its enchant
  // mid-cast falls through to the plain arm (nothing is destroyed), so only
  // a present-but-different enchant denies.
  if (session.confirmReplace) {
    let current = '';
    if (equipSlot) {
      current = meta.equipmentInstance?.[equipSlot]?.enchant ?? '';
    } else {
      const victimIdx = replaceVictimIndex(meta.inventory, session.itemId);
      current = victimIdx >= 0 ? (meta.inventory[victimIdx].instance?.enchant ?? '') : '';
    }
    if (current !== '' && current !== session.targetPin) {
      const result: ApplyEnchantResult = {
        ok: false,
        itemId: session.itemId,
        enchantId: session.enchantId,
        reason: 'already_enchanted',
      };
      meta.lastEnchantResult = result;
      ctx.emit({
        type: 'enchantResult',
        ok: false,
        itemId: session.itemId,
        enchantId: session.enchantId,
        reason: 'already_enchanted',
        pid: meta.entityId,
      });
      return;
    }
  }
  const result = resolveApplyEnchant(
    ctx,
    meta.entityId,
    session.itemId,
    session.enchantId,
    equipSlot,
    session.confirmReplace,
  );
  meta.lastEnchantResult = result;
  ctx.emit({
    type: 'enchantResult',
    ok: result.ok,
    itemId: result.itemId,
    enchantId: result.enchantId,
    reason: result.reason,
    pid: meta.entityId,
  });
}
