import { endPlayDead } from './combat/hunter_play_dead';
import { GOURDLIGHT_BROOM_ID } from './content/gourdlight_eve';
import { MEMBERSHIP_TOKEN_ID } from './content/membership';
import { gliderActionsLocked } from './glider_action_lock';
import { membershipWeaponShape } from './membership_weapon';
import { shadowActionsLocked } from './shadow_action_lock';
import { useCartographersInk, useTreasureMap } from './treasure_vault';
// Inventory items + vendor: the player-facing equip/use/discard and buy/sell/buyback
// command bodies. Extracted from sim.ts (session W2) as a pure MOVE behind SimContext,
// exactly as PR #943 did for market.ts / loot/loot_roll.ts, and aligned to the
// IWorldInventory facet (src/world_api/inventory.ts). Each command is a free function
// `fn(ctx, ...args)`; the private vendor helpers (vendorInRange / recordVendorBuyback)
// and the side-effect-free addItemSilent are module-local. Sim keeps thin same-named
// delegates so the IWorld surface, server/game.ts, and the tests resolve unchanged.
//
// The inventory HUB (addItem/removeItem/countItem) and maybeAutoEquip STAY on Sim and
// are consumed through SimContext; `copper` stays a cross-facet economy field on Sim's
// PlayerMeta and is mutated here only through the resolved meta. recalcPlayerStats is
// the SOLE stat derivation (imported from entity.ts, never reimplemented). The
// immutability waiver applies: meta.copper / vendorBuyback / inventory / equipment are
// mutated in place verbatim, statements and order preserved.
//
// `src/sim`-pure: no DOM/Three/render-ui-game-net imports, no Math.random/Date.now
// (enforced by tests/architecture.test.ts). This region draws NO rng.

import {
  addStacked,
  bagCapacity,
  bagPools,
  bagsFullError,
  countFit,
  equipBag as equipBagCmd,
  stackSizeOf,
} from './bags';
import { openTreasureCasket } from './clue_casket';
import { useClueScroll } from './clue_scrolls';
import { isWornTrinket, onTrinketEquipped, useWornTrinket } from './combat/trinkets';
import { buildConsuming } from './consuming';
import {
  useAlliedHearthstone,
  useClockworkShockBomb,
  useClockworkTargetDummy,
  useDawnBattleStandard,
  useDenseSharpeningStone,
  useManaRegenerationElixir,
  usePotionOfInvisibility,
  useReinforcedArmorKit,
  useRiftFeatherGlider,
} from './content/faction_rewards';
import { resolveFactionVendorRowGate, vendorFactionForNpc } from './content/faction_vendors';
import { isRawCookingCatch } from './content/items';
import { ITEMS, NPCS } from './data';
import { markItemDiscovered } from './deeds';
import { openEmissaryCache } from './emissary_cache';
import { recalcPlayerStats } from './entity';
import {
  canDualWield,
  canDualWieldTwoHand,
  canEquipItem,
  canEquipItemInSlot,
  displacedSlotForEquip,
  equipCandidateInstance,
  equipCandidateQuality,
  isUniqueEquipped,
  masterwroughtConflictSlot,
  resolveEquipSlot,
  slotAcceptsItem,
  uniqueEquipConflictSlot,
  uniqueEquipFamily,
  weaponHand,
} from './equipment_rules';
import {
  type FactionId,
  factionCurrencyName,
  factionDisplayName,
  STANDING_TIER_LABELS,
} from './factions';
import { formatMoney } from './format_money';
import { useBrinyLure } from './interactions/crab_summon';
import { throwFirebottleAtNearestHut } from './interactions/firebottle_hut';
import { freezeBagCells, moveStackToCell, pinStackToCurrentCell } from './inventory_order';
import { sortInventoryStacks } from './inventory_sort';
import type { ItemCopyAnchor } from './item_copy_anchor';
import {
  consumeNewestInventoryUnit,
  consumeSelectedInventorySlot,
  selectedInventorySlot,
} from './item_copy_ref';
import { canStackInstancePayloads, itemInstancePayloadsEqual } from './item_instance_merge';
import { meetsLevelRequirement, requiredLevelFor } from './item_level_req';
import { isItemLocked } from './item_lock';
import { recordTrackedChange, recordTrackedConsumed } from './item_tracking';
import { type ItemUseConsumption, planItemUseConsumption } from './item_use_consumption';
import { withoutPartyTradeMarker } from './loot/bop_trade_window';
import {
  buybackCompositionAfter,
  commitMaterialUnitWithdrawal,
  consumeMaterialUnitPayloads,
  planMaterialUnitWithdrawal,
  takeMaterialUnits,
} from './material_item_custody';
import type { MaterialComposition } from './material_sources';
import { mountOwned, summonMountItem } from './mounts';
import { learnRiding } from './mounts_training';
import { battlefieldExperienceTrickle } from './professions/battlefield_xp';
import { placeFeastAction } from './professions/feast';
import { useGatherToolItem } from './professions/gathering';
import { placeMobileStationFromItem } from './professions/mobile_station';
import { useRecipePatternItem } from './professions/pattern_items';
import { refreshModsForEquipmentChange } from './progression/talents';
import { useForgebreakerEmber } from './quests/forgebreaker_ember';
import { playerHoldsQuestItem } from './quests/quest_item_presence';
import { RIFT_CORE_ITEM_ID, RIFTFORGED_BAND_ITEM_ID } from './rift/riftforged_band';
import { returnRiftforgedBandGems, withoutRiftforgedBandGems } from './rift/riftforged_disposal';
import { learnRiftTransmutePattern } from './rift/riftforged_forge';
import { isRiftforgedBandInstance } from './rift/riftforged_instance';
import { openGourdlightPouch, openThatchgrinSack, useSeasonalItem } from './seasonal';
import type { ItemUseResult, PlayerMeta } from './sim';
import type { SimContext } from './sim_context';
import { isStackProvenanceItemId } from './stack_provenance_ids';
import { usePassingStone } from './tutorial/death_lesson';
import {
  ALL_EQUIP_SLOTS,
  cloneItemInstancePayload,
  dist2d,
  type Entity,
  type EquipSlot,
  INTERACT_RANGE,
  type InventoryUnit,
  type InvSlot,
  type ItemDef,
  type ItemInstancePayload,
  isNonSpellCast,
  POTION_COOLDOWN,
} from './types';
import { buyBuddyOffer } from './vendor_buddy_purchase';
import {
  bulkBuyQuantity,
  buyPurchaseTotals,
  sanitizeBuyCount,
  type VendorBuyOptions,
  vendorCountForced,
} from './vendor_buy_stack';
import { vendorTokenPrice } from './vendor_token_price';
import { wispMazeActionsLocked } from './wisp_maze_action_lock';

const VENDOR_BUYBACK_LIMIT = 12;

/** Buyback is a movement path (see buyBackItem): it never counts toward a
 *  Reliquary obtain tally, and a first find it happens to produce lands with
 *  no clear-count provenance. Shared frozen object so the vendor path does not
 *  allocate per buyback, mirroring MOVEMENT_GRANT on the inventory hub. */
const BUYBACK_MOVEMENT = { movement: true } as const;

// The one shared shape (types.ts InventoryUnit): both provenance channels of a
// single unit lifted out of a slot. Kept as a local alias rather than a second
// declaration so the equip bridge cannot drift from the removers.
type EquippedInventoryUnit = InventoryUnit;

// Exported for social/trade.ts and market.ts (BUG #9): the trade swap and the
// World Market escrow both need the same per-unit craftedRecipeId tracking a
// vendor sell/buyback already had, so they reuse this shape and the walk
// below instead of duplicating it.
export type VendorRemovedUnit = InventoryUnit;

function equipmentPayloadFor(unit: EquippedInventoryUnit): ItemInstancePayload | undefined {
  if (!unit.instance && unit.craftedRecipeId === undefined) return undefined;
  // Equipping ends the bind-on-pickup party trade window for good: the worn
  // payload never carries it, so the copy returned to bags on unequip
  // (returnEquippedItemToBags) is permanently window-free. Strip on a clone
  // through the SHARED helper (the persisted-equipment load arm in
  // Sim.addPlayer applies the same one); the consumed bag unit's own payload
  // is never mutated.
  const instance = unit.instance
    ? withoutPartyTradeMarker(cloneItemInstancePayload(unit.instance))
    : undefined;
  if (!instance && unit.craftedRecipeId === undefined) return undefined;
  return {
    ...(instance ?? {}),
    ...(unit.craftedRecipeId === undefined ? {} : { craftedRecipeId: unit.craftedRecipeId }),
  };
}

function payloadWithoutCraftedRecipeId(
  payload: ItemInstancePayload,
): ItemInstancePayload | undefined {
  const { craftedRecipeId: _craftedRecipeId, ...instance } = payload;
  return Object.keys(instance).length > 0 ? instance : undefined;
}

/** The bag's CELL GRID extent: the one flat-total read in this module. Every
 *  caller asks where an existing stack sits or may sit (a drag, the sort
 *  restamp, the locked-cell pin and swap), never whether a new grant fits, so
 *  the flat total is the right answer and the two-pool split is not
 *  (bag_pools.ts; tests/pool_wiring_pins.test.ts pins this exemption). */
function bagGridSize(meta: PlayerMeta): number {
  return bagCapacity(meta.bags);
}

/** The index the id-only equip walk (item_copy_ref.ts consumeNewestInventoryUnit)
 *  lifts from: the highest matching index, -1 when none. Gear is never a
 *  material, so the walk's material arm does not apply to an equip. */
function newestInventoryIndex(inventory: readonly InvSlot[], itemId: string): number {
  for (let i = inventory.length - 1; i >= 0; i--) {
    if (inventory[i].itemId === itemId) return i;
  }
  return -1;
}

/** Returns the FRESH stack the piece landed in, or null when it topped up an
 *  existing one (both arms append a new stack at the array's end, so the
 *  length delta is the whole test). The locked-cell swap in equipItem stamps
 *  the returned stack's cell through it.
 *
 *  A LOCKED piece coming off with nothing to swap into its place (a plain
 *  unequip, a respec bench) lands in the first free cell like any other, and
 *  is pinned there at once: a hint-less stack would otherwise slide whenever
 *  an earlier hint-less stack leaves, which a locked one must not. */
function returnEquippedItemToBags(
  meta: PlayerMeta,
  itemId: string,
  payload?: ItemInstancePayload,
): InvSlot | null {
  const before = meta.inventory.length;
  const craftedRecipeId = payload?.craftedRecipeId;
  const instance = payload ? payloadWithoutCraftedRecipeId(payload) : undefined;
  if (instance || craftedRecipeId !== undefined) {
    meta.inventory.push({
      itemId,
      count: 1,
      ...(instance ? { instance } : {}),
      ...(craftedRecipeId === undefined ? {} : { craftedRecipeId }),
    });
  } else {
    addItemSilent(itemId, 1, meta);
  }
  const fresh = meta.inventory.length === before + 1 ? meta.inventory[before] : null;
  if (fresh && isItemLocked(fresh.instance)) {
    pinStackToCurrentCell(meta.inventory, bagGridSize(meta), fresh);
  }
  return fresh;
}

function canReturnEquippedItemToBags(
  meta: PlayerMeta,
  itemId: string,
  payload?: ItemInstancePayload,
): boolean {
  const craftedRecipeId = payload?.craftedRecipeId;
  const instance = payload ? payloadWithoutCraftedRecipeId(payload) : undefined;
  return countFit(meta.inventory, bagPools(meta.bags), itemId, 1, instance, craftedRecipeId) >= 1;
}

/** The hand (or slot) an unaimed equip lands in: rings empty-first, weapons
 *  routed between hands from the committed spec. Exported so auto_equip.ts
 *  compares a grant against the copy this resolver would actually displace. */
export function desiredEquipSlot(meta: PlayerMeta, itemId: string): EquipSlot | null {
  const base = ITEMS[itemId];
  const def = base ? membershipWeaponShape(base, meta.cls, meta.talents.spec) : undefined;
  if (!def?.slot) return null;
  if (def.kind !== 'weapon') return resolveEquipSlot(def, meta.equipment);

  const spec = meta.talents.spec;
  const hand = weaponHand(def);
  if (hand === 'mainhand') return 'mainhand';
  if (hand === 'twohand') {
    if (!canDualWieldTwoHand(meta.cls, spec)) return 'mainhand';
    const baseMainhand = meta.equipment.mainhand ? ITEMS[meta.equipment.mainhand] : undefined;
    const mainhand = baseMainhand ? membershipWeaponShape(baseMainhand, meta.cls, spec) : undefined;
    if (
      mainhand?.kind === 'weapon' &&
      weaponHand(mainhand) === 'twohand' &&
      !meta.equipment.offhand
    ) {
      return 'offhand';
    }
    return 'mainhand';
  }

  if (!meta.equipment.mainhand) return 'mainhand';
  if (!canDualWield(meta.cls, spec)) return 'mainhand';
  if (!canEquipItemInSlot(meta.cls, def, 'offhand', spec)) return 'mainhand';

  const baseMainhand = meta.equipment.mainhand ? ITEMS[meta.equipment.mainhand] : undefined;
  const mainhand = baseMainhand ? membershipWeaponShape(baseMainhand, meta.cls, spec) : undefined;
  if (
    !canDualWieldTwoHand(meta.cls, spec) &&
    mainhand?.kind === 'weapon' &&
    weaponHand(mainhand) === 'twohand'
  ) {
    return 'mainhand';
  }
  return 'offhand';
}

// Fungible-preferring removal: consumes plain (non-instanced) copies first and
// only reaches for an instanced copy (an enchanted or otherwise signed/rolled
// piece) once no fungible copy remains. removeItem's own ordering (sim.ts) scans
// highest-index-first, which is exactly where applyEnchant's addItemInstance
// pushes a freshly-enchanted copy (professions/enchanting.ts), so a plain
// ctx.removeItem there would eat the enchanted copy first when both exist.
// sellItem/discardItem below and trade.ts's drop arm route through this instead
// so "sell/discard/trade one" prefers the plain copy a player almost always means.
// The optional `skip` predicate (Professions 2.0) spares any instanced
// copy it matches from removal: the trade swap passes it to never consume a
// trade-locked (boundTo-set) copy. Absent, the function is byte-identical to
// before: fungible first, then ctx.removeItem for the remainder. Only the
// skip-aware path walks the inventory itself (removeItem cannot skip), and it
// mirrors removeItem's highest-index-first order and clone-on-survival return
// contract exactly, so a caller mutating a returned payload (the trade
// bind-on-trade stamp) never aliases a surviving stack's shared payload.
// A MATERIAL takes none of the walk below. Fungible-first is a payload-presence
// priority, and a material's units rank by their SOURCE (unrecorded first,
// premium last) across the whole eligible pool; `skip`/`deprioritize` are judged
// on each unit's effective payload, since the signer they keyed on now lives in
// the descriptor. The returned payloads stay the legacy consumed-effect shape,
// so this arm is for consumption that DESTROYS the copies; a caller that
// re-grants them needs the unit carriers (material_item_custody.ts).
export function removePreferFungible(
  ctx: SimContext,
  itemId: string,
  count: number,
  pid?: number,
  skip?: (instance: ItemInstancePayload) => boolean,
  // The trade copy-choice fix (the phase 12 QA hand-off): copies this
  // predicate matches are consumed LAST among the instanced copies (still
  // honoring `skip` outright). The trade drop arm passes the seller's own
  // signature, so shipping "one charm" no longer grabs the seller's
  // discount-bearing self-signed copy while a foreign or unsigned copy sat
  // beside it. Absent, the walk is byte-identical to before.
  deprioritize?: (instance: ItemInstancePayload) => boolean,
): ItemInstancePayload[] {
  if (isStackProvenanceItemId(itemId)) {
    const held = ctx.resolve(pid);
    if (!held) return [];
    const payloads = consumeMaterialUnitPayloads(held.meta.inventory, itemId, count, {
      skip,
      deprioritize,
    });
    ctx.onInventoryChangedForQuests?.(held.meta);
    return payloads;
  }
  const fungibleAvailable = ctx.countFungibleItem(itemId, pid);
  const fungibleTake = Math.min(fungibleAvailable, count);
  if (fungibleTake > 0) ctx.removeFungibleItem(itemId, fungibleTake, pid);
  const remaining = count - fungibleTake;
  if (remaining <= 0) return [];
  if (!skip && !deprioritize) return ctx.removeItem(itemId, remaining, pid);
  const r = ctx.resolve(pid);
  if (!r) return [];
  const { meta } = r;
  const consumed: ItemInstancePayload[] = [];
  let left = remaining;
  // Two passes over the same highest-index-first order: the preferred class
  // first, then (only if still short) the deprioritized class. With no
  // deprioritize predicate the first pass is the whole old walk.
  const walk = (takeDeprioritized: boolean): void => {
    for (let i = meta.inventory.length - 1; i >= 0 && left > 0; i--) {
      const s = meta.inventory[i];
      if (s.itemId !== itemId || !s.instance || skip?.(s.instance)) continue;
      if ((deprioritize?.(s.instance) ?? false) !== takeDeprioritized) continue;
      const take = Math.min(s.count, left);
      for (let unit = 0; unit < take; unit++) {
        const finalUnitOfSlot = take >= s.count && unit === take - 1;
        consumed.push(finalUnitOfSlot ? s.instance : cloneItemInstancePayload(s.instance));
      }
      s.count -= take;
      left -= take;
      if (s.count <= 0) meta.inventory.splice(i, 1);
    }
  };
  walk(false);
  if (deprioritize && left > 0) walk(true);
  // Same post-removal hook the inventory hub's removeItem fires. Optional-called
  // so a decoupled test ctx that models inventory but omits the hook (its own
  // removeItem does the same) is not forced to stub it; the live SimContext
  // always provides it.
  ctx.onInventoryChangedForQuests?.(meta);
  return consumed;
}

/** The owner copy-choice predicate (the phase 12 QA hand-off, widened by the
 *  phase 18 whole-branch review): built per removal and shared VERBATIM by
 *  every disposal arm that can consume an instanced charm copy (the trade
 *  removal and capacity model in social/trade.ts, the vendor sell walks, and
 *  discardItem), so the owner's self-signed copies always go LAST and a
 *  routine disposal cannot silently retire the R48 original-crafter recharge
 *  discount. Scoped to charm items (use.type 'toolEffect'): widening it to
 *  every signed instance would silently reroute commission and masterwork
 *  equipment trades, where the signature is the very thing being traded. The
 *  signer compare keys on the display name (the craft signing rule's own
 *  key): after a sanctioned rename the owner's older copies carry the old
 *  name and ship in the pre-fix order, the same accepted limitation
 *  `craftedBy` carries. A resolve-less owner ships signer-blind as before. */
export function sellerSignedCharmDeprioritize(
  sellerName: string | undefined,
  itemId: string,
): ((instance: ItemInstancePayload) => boolean) | undefined {
  if (sellerName === undefined) return undefined;
  if (ITEMS[itemId]?.use?.type !== 'toolEffect') return undefined;
  return (instance) => instance.signer === sellerName;
}

// Per-unit removal that reports each removed unit's ItemInstancePayload AND
// its plain-stack craftedRecipeId marker (bags.ts InvSlot.craftedRecipeId),
// walking plain (non-instanced) slots first, then instanced ones, both
// highest-index-first (the same order removeFungibleItem/removeItem use, so
// a caller switching from those to this is a behavior-preserving swap). The
// optional `skip` predicate spares any instanced copy it matches, same
// contract as removePreferFungible's.
//
// The INVENTORY-first core is exported separately so the trade window's
// stage-time preview (social/trade.ts stagedOfferSlots) can run the EXACT
// selection the swap will run, over a scratch copy of the bags: one walk
// definition is what keeps the staged display and the moved copies from
// drifting. The body is a behavior-identical move of the old ctx-taking walk
// (meta.inventory became the inventory param; the quest hook hoisted to the
// removeVendorSellUnits wrapper, preserving walk-then-hook order).
export function removeSellUnitsFromInventory(
  inventory: InvSlot[],
  itemId: string,
  count: number,
  skip?: (instance: ItemInstancePayload) => boolean,
  deprioritize?: (instance: ItemInstancePayload) => boolean,
  // `skip` above deliberately sees INSTANCED slots only (mail/market escrow
  // pass `() => true` to mean "plain stock only", and the vendor predicate
  // derefs its argument), so a walk that must exclude plain stacks opts in
  // here instead. Sole consumer: the trade offer's soulbound arm, where only
  // window-carrying instanced copies may ever ship.
  skipPlainStacks = false,
): VendorRemovedUnit[] {
  // A MATERIAL ships as exact per-unit carriers: same signature, same
  // predicates (read on each unit's effective payload), but the source rides
  // along on every unit, so a sale, a trade preview and the real swap move the
  // units they said they would. `skipPlainStacks` reads as payload-only here.
  if (isStackProvenanceItemId(itemId)) {
    return takeMaterialUnits(inventory, itemId, count, {
      skip,
      deprioritize,
      payloadOnly: skipPlainStacks,
    });
  }
  const consumed: VendorRemovedUnit[] = [];
  let left = count;
  for (let i = inventory.length - 1; i >= 0 && left > 0 && !skipPlainStacks; i--) {
    const s = inventory[i];
    if (s.itemId !== itemId || s.instance) continue;
    const take = Math.min(s.count, left);
    for (let unit = 0; unit < take; unit++) {
      consumed.push({ instance: undefined, craftedRecipeId: s.craftedRecipeId });
    }
    s.count -= take;
    left -= take;
    if (s.count <= 0) inventory.splice(i, 1);
  }
  // Two instanced passes over the same highest-index-first order, mirroring
  // removePreferFungible: the preferred class first, then (only if still
  // short) the deprioritized class, so a vendor sale spares the seller's own
  // self-signed charm copies exactly the way a trade does. With no predicate
  // the first pass is the whole old walk.
  const instancedWalk = (takeDeprioritized: boolean): void => {
    for (let i = inventory.length - 1; i >= 0 && left > 0; i--) {
      const s = inventory[i];
      if (s.itemId !== itemId || !s.instance || skip?.(s.instance)) continue;
      if ((deprioritize?.(s.instance) ?? false) !== takeDeprioritized) continue;
      const take = Math.min(s.count, left);
      for (let unit = 0; unit < take; unit++) {
        const finalUnitOfSlot = take >= s.count && unit === take - 1;
        consumed.push({
          instance: finalUnitOfSlot ? s.instance : cloneItemInstancePayload(s.instance),
          craftedRecipeId: s.craftedRecipeId,
        });
      }
      s.count -= take;
      left -= take;
      if (s.count <= 0) inventory.splice(i, 1);
    }
  };
  instancedWalk(false);
  if (deprioritize && left > 0) instancedWalk(true);
  return consumed;
}

export function removeVendorSellUnits(
  ctx: SimContext,
  itemId: string,
  count: number,
  pid: number,
  skip?: (instance: ItemInstancePayload) => boolean,
  deprioritize?: (instance: ItemInstancePayload) => boolean,
): VendorRemovedUnit[] {
  const r = ctx.resolve(pid);
  if (!r) return [];
  const consumed = removeSellUnitsFromInventory(
    r.meta.inventory,
    itemId,
    count,
    skip,
    deprioritize,
  );
  ctx.onInventoryChangedForQuests?.(r.meta);
  return consumed;
}

export function discardItem(
  ctx: SimContext,
  itemId: string,
  count = 1,
  pid?: number,
  slotIndex?: number,
  anchor?: ItemCopyAnchor,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta } = r;
  const def = ITEMS[itemId];
  const available = ctx.countItem(itemId, meta.entityId);
  if (!def || available <= 0) {
    ctx.error(meta.entityId, "You don't have that item.");
    return;
  }
  if (def.noDiscard) return;
  const discardCount = Number.isFinite(count) ? Math.min(Math.floor(count), available) : 0;
  if (discardCount <= 0) return;
  // A named slot destroys exactly that copy, but ONLY for a single unit.
  //
  // The bulk arm deliberately spans slots: a stackable item's per-slot count
  // tops out at its stackSize, so "destroy 40" reaches across several stacks and
  // no one index names them (see the prompt cap in bags_window). For bulk the
  // legacy prefer-plain walk below is also the RIGHT rule rather than a
  // compromise, since it consumes interchangeable shells first and leaves an
  // enchanted or signed copy standing longest.
  const single = discardCount === 1 && slotIndex !== undefined;
  if (single) {
    // The anchor rides with the selection: the index proves the cell still
    // holds this ITEM, the anchor proves it still holds this COPY. A mismatch
    // answers null here, the same refusal a bad index already answered, so a
    // stale discard destroys nothing instead of destroying an id-mate.
    const taken = consumeSelectedInventorySlot(meta.inventory, itemId, slotIndex, anchor);
    if (taken === null) {
      ctx.error(meta.entityId, "You don't have that item.");
      return;
    }
    ctx.onInventoryChangedForQuests?.(meta);
    // Destroying a tracked copy ends it: its final ledger row.
    recordTrackedChange(ctx, meta, itemId, taken?.instance, 'consume', 'discard');
    // A Riftforged Band never takes its gems with it (riftforged_disposal.ts).
    returnRiftforgedBandGems(ctx, meta, itemId, [taken?.instance]);
  } else {
    // The copy-choice rule on the discard arm (the phase 18 whole-branch
    // review): with a plain and a self-signed charm copy in the bags, the
    // discard consumes the plain one and the recharge discount survives.
    const destroyed = removePreferFungible(
      ctx,
      itemId,
      discardCount,
      meta.entityId,
      undefined,
      sellerSignedCharmDeprioritize(meta.name, itemId),
    );
    recordTrackedConsumed(ctx, meta, itemId, destroyed, 'discard');
    returnRiftforgedBandGems(ctx, meta, itemId, destroyed);
  }
  ctx.emit({
    type: 'log',
    // biome-ignore lint/style/useTemplate: keep this scanner-friendly shape for i18n extraction.
    text: `Discarded ${def.name}${discardCount > 1 ? ' x' + discardCount : ''}.`,
    color: '#999',
    pid: meta.entityId,
  });
}

// Manual bag arrangement: the player dragged the stack at inventory index `from` onto
// bag CELL `to`. An empty cell parks the stack there (leaving a hole behind it, which is
// the point of fixed cells); an occupied one trades cells with its stack. The arrangement
// rides on each stack (InvSlot.slot) and is serialized with the character, so it
// persists. Authoritative like every other inventory command: moveStackToCell
// re-validates both ends against the live bag and refuses anything illegal.
export function moveInventoryItem(ctx: SimContext, from: number, to: number, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta } = r;
  moveStackToCell(meta.inventory, from, to, bagGridSize(meta));
}

// One-shot bag clean-up (the sort button). Consolidates partial stacks and
// restamps every cell hint into the canonical ladder; the array order itself
// is untouched, so removal walks and recency keep their meaning (the why
// lives in inventory_sort.ts). No arguments to validate and no rng drawn;
// an empty inventory is a no-op. The bag capacity rides along so a locked
// stack keeps its cell while the rest sort around it.
export function sortInventory(ctx: SimContext, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta } = r;
  sortInventoryStacks(meta.inventory, (id) => ITEMS[id], stackSizeOf, bagGridSize(meta));
}

// `targetSlot` names the exact equipment key the player aimed at (the paperdoll
// drop target). It is a REQUEST, never a bypass: the sim re-validates it against
// the item's declared slot (slotAcceptsItem), so a hand-crafted packet cannot put
// a helm on a ring finger. Omitted (the click path), the slot resolves as before.
export function equipItem(
  ctx: SimContext,
  itemId: string,
  pid?: number,
  targetSlot?: EquipSlot,
  slotIndex?: number,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta, e: p } = r;
  const def = ITEMS[itemId];
  if (!def?.slot || (def.kind !== 'weapon' && def.kind !== 'armor' && def.kind !== 'held_offhand'))
    return;
  if (ctx.countItem(itemId, meta.entityId) <= 0) return;
  // Validate the selection BEFORE anything mutates. The displaced-hand branch below
  // deletes the other hand's equipment entry, and the consume that could refuse sits
  // further down, so refusing late destroyed the displaced piece outright: neither
  // worn nor in bags, with its stats still applied because recalc never ran. Resolve
  // without consuming here, and refuse before the first write.
  if (
    slotIndex !== undefined &&
    selectedInventorySlot(meta.inventory, itemId, slotIndex) === null
  ) {
    ctx.error(meta.entityId, "You don't have that item.");
    return;
  }
  if (targetSlot && !slotAcceptsItem(def, targetSlot)) {
    ctx.error(meta.entityId, 'That does not go in that slot.');
    return;
  }
  if (!canEquipItem(meta.cls, def)) {
    ctx.error(meta.entityId, 'You cannot equip that.');
    return;
  }
  if (!meetsLevelRequirement(p.level, def)) {
    ctx.error(meta.entityId, `You must be level ${requiredLevelFor(def)} to equip that.`);
    return;
  }
  // Rings declare slot 'ring'; with no aimed slot the resolver picks ring1/ring2
  // (empty-first). An aimed slot is honored verbatim once validated above, so
  // dropping a ring on the ring2 socket fills ring2 even while ring1 is free.
  // Warrior weapons additionally route between hands from the committed v0.26
  // specialization (desiredEquipSlot), and the chosen slot, aimed or resolved,
  // is re-validated against the spec-aware rules.
  const spec = meta.talents.spec;
  const slot = targetSlot ?? desiredEquipSlot(meta, itemId);
  if (!slot) return;
  if (!canEquipItemInSlot(meta.cls, def, slot, spec)) {
    ctx.error(meta.entityId, 'You cannot equip that.');
    return;
  }
  const old = meta.equipment[slot];
  const oldInstance = meta.equipmentInstance?.[slot];
  // A two-hander and a shield cannot coexist. Fury's Titan Grip exemption is
  // weapon-only: a valid Fury weapon pair may contain one or two two-handers.
  // The rule body lives in equipment_rules.ts so the paperdoll drop feedback
  // shares it verbatim.
  const displacedSlot = displacedSlotForEquip(
    def,
    slot,
    meta.equipment,
    (id) => ITEMS[id],
    meta.cls,
    spec,
  );
  // Legendary items are unique-equipped: refuse when another worn slot already
  // holds this item's family (the heroic variant of a legendary counts as the
  // same item). The target slot and a displaced slot are exempt: both are
  // emptied by this swap, so the copy they hold never coexists with the
  // incoming one (the Titan Grip same-id NON-legendary pair stays legal).
  // Instance-aware since phase 13: the worn payloads and the candidate copy's
  // own payload ride along, so a promoted legendary-rolled copy counts on
  // either side (the same candidate peek the sub-cap below makes). The peek
  // carries the caller's slotIndex so it judges EXACTLY the copy the consume
  // below will lift, never the highest-index one when they differ.
  const ignoreSlots = displacedSlot ? [slot, displacedSlot] : [slot];
  const uniqueConflict = uniqueEquipConflictSlot(
    def,
    meta.equipment,
    (id) => ITEMS[id],
    ignoreSlots,
    meta.equipmentInstance,
    equipCandidateInstance(meta.inventory, itemId, slotIndex),
  );
  if (uniqueConflict) {
    ctx.error(meta.entityId, 'You can only equip one of those.');
    return;
  }
  // Masterwrought is a COUNTED family rather than a per-item one: at most two
  // flagged pieces worn and at most one of those legendary. The incoming
  // quality is peeked off the exact copy the consume below will lift (the
  // caller's slotIndex threads through, so a named lower-index promoted copy
  // is judged as itself), so a legendary copy sitting under a plain one in
  // the bags cannot slip past the sub-cap. Same ignoreSlots as the unique
  // rule: a swap that empties a slot cannot conflict with what it puts there.
  const masterwroughtConflict = masterwroughtConflictSlot(
    def,
    meta.equipment,
    (id) => ITEMS[id],
    ignoreSlots,
    meta.equipmentInstance,
    def.masterwrought ? equipCandidateQuality(meta.inventory, itemId, def, slotIndex) : undefined,
  );
  if (masterwroughtConflict) {
    // Two plain calls, each on ONE physical line: once biome wraps a call it
    // also adds a trailing comma, which the S3 drift-guard's closing-paren
    // anchor on this emit form does not match, and the guard's ternary form
    // cannot span lines at all. Keep each literal short enough to never wrap,
    // or the guard goes blind to it.
    if (masterwroughtConflict.reason === 'legendary') {
      ctx.error(meta.entityId, 'You can only equip one legendary Masterwrought item.');
    } else {
      ctx.error(meta.entityId, 'You can only equip two Masterwrought items.');
    }
    return;
  }
  const displacedId = displacedSlot ? meta.equipment[displacedSlot] : undefined;
  const displacedInstance = displacedSlot ? meta.equipmentInstance?.[displacedSlot] : undefined;
  if (displacedSlot && displacedId) {
    // Removing the incoming item frees one bag slot. If this equip also returns
    // the replaced item, the displaced other hand needs one additional slot.
    if (old && !canReturnEquippedItemToBags(meta, displacedId, displacedInstance)) {
      bagsFullError(ctx, meta.entityId);
      return;
    }
    delete meta.equipment[displacedSlot];
    if (meta.equipmentInstance) delete meta.equipmentInstance[displacedSlot];
  }
  // The id-only arm still scans highest inventory index down, so a
  // freshly-enchanted copy (pushed onto the end by addItemInstance,
  // src/sim/professions/enchanting.ts applyEnchant) is picked up first only while
  // it stays the highest-index match: loot another plain copy afterward and the
  // plain one gets equipped instead. That is the hazard the original comment here
  // flagged, warning that "a future picker UI should not assume the enchanted copy
  // is always favored". It is no longer the only option: a caller that knows which
  // copy the player meant passes slotIndex and gets exactly it. The id-only walk
  // stays byte-identical for the callers that cannot (server/pbe_boost.ts, the RL
  // host, the parity goldens).
  // A named slot equips exactly that copy. This is the surface the whole feature
  // exists for: with a plain and an enchanted copy of one piece, the legacy walk
  // takes whichever is NEWEST, so looting a plain duplicate silently benches your
  // enchanted one. The comment this replaces said as much and accepted it for v1,
  // warning that "a future picker UI should not assume the enchanted copy is
  // always favored". A gear-set loadout is exactly that picker.
  //
  // An invalid selection refuses rather than falling back, because equipping the
  // wrong copy is silent: the piece looks right in the paperdoll and simply
  // carries none of the stats the player expected.
  //
  // Locked-cell swap: a locked copy is pinned to its bag cell (inventory_order.ts),
  // so when one side of this swap is locked the piece coming OFF takes the exact cell
  // the incoming copy leaves, and a second gear set swaps in place instead of
  // scattering into the first free cells. Either side counts, so the round trip
  // (equip the locked set, then equip the other set back) lands the locked piece
  // in its own cell again. Peeked before the consume below, against the same copy
  // it lifts (the named slot, or the newest match the id-only walk takes); only a
  // single-unit stack actually vacates its cell.
  const sourceIndex = slotIndex ?? newestInventoryIndex(meta.inventory, itemId);
  const source = sourceIndex >= 0 ? meta.inventory[sourceIndex] : undefined;
  const lockedSwap =
    (old !== undefined || displacedId !== undefined) &&
    source?.count === 1 &&
    (isItemLocked(source.instance) || isItemLocked(oldInstance) || isItemLocked(displacedInstance));
  const vacatedCell = lockedSwap
    ? (freezeBagCells(meta.inventory, bagGridSize(meta))[sourceIndex] ?? -1)
    : -1;
  let consumed: InventoryUnit;
  if (slotIndex !== undefined) {
    const taken = consumeSelectedInventorySlot(meta.inventory, itemId, slotIndex);
    // Unreachable in practice: the early gate above refuses an invalid selection
    // before any mutation. Kept as a belt, and audible so it can never become a
    // silent no-op if the gate is ever moved.
    if (!taken) {
      ctx.error(meta.entityId, "You don't have that item.");
      return;
    }
    consumed = taken;
  } else {
    consumed = consumeNewestInventoryUnit(meta.inventory, itemId);
  }
  // One vacated cell, so one piece takes it (the replaced piece first). It is
  // claimed before the next piece returns, so a second, displaced hand falls
  // into a cell that is really free (and pins there if it is locked itself).
  let cellToClaim = vacatedCell;
  if (old) {
    // Return the piece that was worn: if it carried an enchant, give it back
    // its own instanced slot (never merged into a plain stack, which would
    // silently drop the enchant; worn kinds are 1-per-slot, so the
    // identical-payload merge arm of addItemInstance could
    // never apply here anyway).
    const returned = returnEquippedItemToBags(meta, old, oldInstance);
    if (returned && cellToClaim >= 0) {
      returned.slot = cellToClaim;
      cellToClaim = -1;
    }
  }
  if (displacedId) {
    const returned = returnEquippedItemToBags(meta, displacedId, displacedInstance);
    if (returned && cellToClaim >= 0) returned.slot = cellToClaim;
  }
  meta.equipment[slot] = itemId;
  if (slot === 'trinket') onTrinketEquipped(p, itemId, old);
  const equippedPayload = equipmentPayloadFor(consumed);
  if (equippedPayload) {
    meta.equipmentInstance ??= {};
    meta.equipmentInstance[slot] = equippedPayload;
  } else if (meta.equipmentInstance) {
    delete meta.equipmentInstance[slot];
  }
  // Recompute only after both sides of the swap exist. An ownership quest
  // must never see its item disappear between the bag and the equipment slot.
  ctx.onInventoryChangedForQuests(meta);
  // The all-slots deed reads equipment, so re-check this player's triggers.
  ctx.markDeedsDirty(meta.entityId);
  refreshModsForEquipmentChange(ctx, meta);
  recalcPlayerStats(p, meta.cls, meta.equipment, ctx.playerMods(meta), meta.equipmentInstance);
  ctx.emit({
    type: 'log',
    text: `Equipped ${def.name}.`,
    color: '#8f8',
    pid: meta.entityId,
  });
}

// A committed spec is the only state transition that can make an already worn
// offhand illegal. Bench it into bags without a capacity gate so a respec can
// never destroy gear, and keep any per-instance enchant payload attached.
export function revalidateOffhandForSpec(ctx: SimContext, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta, e: p } = r;
  const offhandId = meta.equipment.offhand;
  if (!offhandId) return;
  const def = ITEMS[offhandId];
  if (!def) return;
  const mainhand = meta.equipment.mainhand ? ITEMS[meta.equipment.mainhand] : undefined;
  const conflict =
    mainhand &&
    displacedSlotForEquip(
      mainhand,
      'mainhand',
      meta.equipment,
      (id) => ITEMS[id],
      meta.cls,
      meta.talents.spec,
    );
  if (!conflict && canEquipItemInSlot(meta.cls, def, 'offhand', meta.talents.spec)) return;

  const instance = meta.equipmentInstance?.offhand;
  delete meta.equipment.offhand;
  if (meta.equipmentInstance) delete meta.equipmentInstance.offhand;
  returnEquippedItemToBags(meta, offhandId, instance);
  ctx.markDeedsDirty(meta.entityId);
  refreshModsForEquipmentChange(ctx, meta);
  recalcPlayerStats(p, meta.cls, meta.equipment, ctx.playerMods(meta), meta.equipmentInstance);
  ctx.emit({
    type: 'log',
    text: `Unequipped ${def.name}.`,
    color: '#8f8',
    pid: meta.entityId,
  });
}

// A character persisted before legendaries became unique-equipped can still
// wear two copies of one (the dual-wield Thronebane build). The load path runs
// this after equipment and inventory are restored: the first worn copy in
// ALL_EQUIP_SLOTS order stays (mainhand before offhand, ring1 before ring2),
// every later copy is benched into the bags with its instance payload intact.
// Uncapacitated like the respec offhand bench above: a rule change can never
// destroy gear. Returns the benched item ids so the caller can notice the
// player (the load path emits the same Unequipped line the respec bench does)
// and recalc stats afterward, as with every load.
export function benchDuplicateUniqueEquipped(meta: PlayerMeta): string[] {
  const worn = new Set<string>();
  const benched: string[] = [];
  for (const slot of ALL_EQUIP_SLOTS) {
    const itemId = meta.equipment[slot];
    if (!itemId) continue;
    const def = ITEMS[itemId];
    // Instance-aware (phase 13): a promoted legendary-rolled copy counts too.
    if (!def || !isUniqueEquipped(def, meta.equipmentInstance?.[slot])) continue;
    const family = uniqueEquipFamily(def);
    if (!worn.has(family)) {
      worn.add(family);
      continue;
    }
    const instance = meta.equipmentInstance?.[slot];
    delete meta.equipment[slot];
    if (meta.equipmentInstance) delete meta.equipmentInstance[slot];
    returnEquippedItemToBags(meta, itemId, instance);
    benched.push(itemId);
  }
  return benched;
}

// Remove the piece in `slot` back to the bags, leaving the slot empty. Unlike
// equipItem (which only swaps in a replacement) this is the way to fully
// unequip. Bags are capacity-capped, so the returned piece needs a free slot;
// with none the unequip is refused (nothing is ever force-dropped).
export function unequipItem(ctx: SimContext, slot: EquipSlot, pid?: number): boolean {
  const r = ctx.resolve(pid);
  if (!r) return false;
  const { meta, e: p } = r;
  const itemId = meta.equipment[slot];
  if (!itemId) return false;
  const instance = meta.equipmentInstance?.[slot];
  if (!canReturnEquippedItemToBags(meta, itemId, instance)) {
    bagsFullError(ctx, meta.entityId);
    return false;
  }
  delete meta.equipment[slot];
  if (meta.equipmentInstance) delete meta.equipmentInstance[slot];
  // The all-slots deed reads equipment, so re-check this player's triggers.
  ctx.markDeedsDirty(meta.entityId);
  // addItemSilent (not addItem): returning a piece you already owned to bags is
  // not a fresh acquisition, so it must not fire collect-quest credit. No quest
  // today keys on an unequip, so there is nothing to award here regardless. An
  // enchanted piece gets its own instanced slot instead, so its enchant survives.
  returnEquippedItemToBags(meta, itemId, instance);
  refreshModsForEquipmentChange(ctx, meta);
  recalcPlayerStats(p, meta.cls, meta.equipment, ctx.playerMods(meta), meta.equipmentInstance);
  const def = ITEMS[itemId];
  ctx.emit({
    type: 'log',
    text: `Unequipped ${def?.name ?? itemId}.`,
    color: '#8f8',
    pid: meta.entityId,
  });
  return true;
}

export function useItem(
  ctx: SimContext,
  itemId: string,
  pid?: number,
  slotIndex?: number,
  aimPoint?: { x: number; z: number },
  inkMapTarget?: unknown,
): ItemUseResult | undefined {
  const r = ctx.resolve(pid);
  if (!r) return;
  // Using an item is acting: a hunter playing dead stands up first.
  endPlayDead(ctx, r.e);
  const { meta, e: p } = r;
  const def = ITEMS[itemId];
  // Redemption is a durable account operation owned by the online host.
  if (itemId === MEMBERSHIP_TOKEN_ID) return;
  if (
    meta.vehicle ||
    wispMazeActionsLocked(meta.worldQuestLog) ||
    shadowActionsLocked(meta.worldQuestLog) ||
    gliderActionsLocked(meta.worldQuestLog)
  )
    return;
  // Every consumable use branch (food/drink, potion, and the shared
  // elixir/scroll arm) consumes one unit, so the selection is honored here
  // once instead of at each arm. Returns the consumed
  // payload because the potion branch reads it (the crafting-provenance trickle).
  //
  // Consumables of one id are interchangeable in effect, so this matters less
  // than it does for gear; it is threaded anyway so the family has no id-only
  // holes left for a new command to copy.
  let sourceUse: ItemUseConsumption | null | undefined;
  const consumeOneUnit = (): ItemInstancePayload | undefined => {
    if (sourceUse) {
      const payload = sourceUse.consume();
      ctx.onInventoryChangedForQuests?.(meta);
      return payload;
    }
    if (slotIndex === undefined) {
      const [unit] = ctx.removeItem(itemId, 1, meta.entityId);
      return unit;
    }
    const taken = consumeSelectedInventorySlot(meta.inventory, itemId, slotIndex);
    if (!taken) return undefined;
    ctx.onInventoryChangedForQuests?.(meta);
    return taken.instance;
  };
  if (!def) return;
  // The worn trinket is used where it sits, not from the bags (combat/trinkets.ts).
  if (isWornTrinket(meta, itemId)) {
    useWornTrinket(ctx, meta, p, itemId);
    return;
  }
  if (ctx.countItem(itemId, meta.entityId) <= 0) {
    ctx.error(meta.entityId, "You don't have that item.");
    return;
  }
  // Validate the selection BEFORE any effect. Every use arm applied its heal, aura,
  // cooldown or sit and only then consumed, so a refused selection granted the
  // effect for free, repeatably. The aggregate countItem check above cannot catch
  // it: the player really does hold the item, they just named a slot that is not it.
  if (
    slotIndex !== undefined &&
    selectedInventorySlot(meta.inventory, itemId, slotIndex) === null
  ) {
    ctx.error(meta.entityId, "You don't have that item.");
    return;
  }
  if (isStackProvenanceItemId(itemId)) {
    sourceUse = planItemUseConsumption(meta.inventory, itemId, slotIndex);
    if (!sourceUse) {
      ctx.error(meta.entityId, "You don't have that item.");
      return;
    }
  }
  if (def.use?.type === 'fishing') {
    ctx.startFishing(p, meta);
    return;
  }
  // The tiered fishing rods are gatherTool items (their tier caps
  // the catch band, professions/fishing.ts) but must still CAST like the
  // simple pole, so a fishing-profession gatherTool use routes to the same
  // startFishing (which owns the dead/combat/busy/water gates, exactly as the
  // arm above). Every OTHER gatherTool use (picks, axes, sickles) starts
  // gathering the nearest matching node in range (#2343): useGatherToolItem
  // routes through harvestNode, which owns the dead/busy/range/respawn/tool/
  // capacity gates, and a click with nothing in reach gets the text-free
  // gatherToolNoNode event, never a silent no-op.
  if (def.use?.type === 'gatherTool') {
    if (def.use.professionId === 'fishing') ctx.startFishing(p, meta);
    else useGatherToolItem(ctx, def.use.professionId, meta.entityId);
    return;
  }
  // A tool-effect charm is slotted from the professions window, never used
  // from the bag, but the natural first gesture with a new rare item IS a
  // right-click: without this arm the click is a silent no-op with no path
  // from the item to its function (the same reason the gatherTool arm above
  // has gatherToolNoNode). Text-only, no state change.
  if (def.use?.type === 'toolEffect') {
    ctx.error(meta.entityId, 'Open Professions to slot that.');
    return;
  }
  if (def.use?.type === 'mechChroma') {
    return ctx.unlockMechChromaFromItem(meta, itemId, def.use.chromaId);
  }
  if (def.use?.type === 'skinSelect') {
    ctx.openSkinSelect(meta, def.use.catalog ?? 'class', itemId);
    return;
  }
  // The Field Kit (Intentional Gathering, PR3): a reusable settings tool that
  // opens the shared harvest-preference picker. Placed beside skinSelect,
  // ahead of the busy/dead gates below, on purpose: it is a settings action,
  // not a harvest start, so it is allowed while dead, in combat, or mid
  // another non-spell cast (the authoritative HARVEST start gates live
  // separately in professions/harvest_admission.ts). Never consumed, never
  // picks a preference itself, draws no rng: text-free, pid-scoped event only.
  if (def.use?.type === 'harvestPreference') {
    ctx.emit({ type: 'harvestPreferenceOpen', pid: meta.entityId });
    return;
  }
  // The Master's Field Forge (Masterwrought phase 09): places a party-shared
  // mobile crafting station at the user's position. Two SEPARATE deliberate
  // choices meet on this arm. First, its placement AHEAD of the busy/dead
  // gates below matches the gate profile of the place_mobile_station wire
  // command, which has no busy gate (the module body owns the dead gate and
  // every placement rule), so the item surface and the wire command refuse
  // identically. Second, non-consumption: the mount-reins convention covers
  // ONLY that the item is a permanent tool, never spent, so no consumeOneUnit
  // here; it says nothing about gate order.
  if (def.use?.type === 'placeMobileStation') {
    placeMobileStationFromItem(ctx, def.use.stationCraftId, def.name, meta.entityId, def.id);
    return;
  }
  // The placeable shared feast (ItemDef.feast, Farming Phase 12): using the
  // item IS placing it, so this arm and the bags placeFeast classification
  // converge on the ONE action body (professions/feast.ts owns every gate
  // and the lock-aware spend; nothing here consumes a unit). Without it a
  // use_item frame naming the feast would be exactly the silent no-op the
  // raw-catch arm below exists to refuse. The validated slotIndex threads
  // through (the consumeOneUnit rule above: the family has no id-only holes
  // left for a new command to copy), so the CLICKED copy is the one spent.
  // The two arms key on different fields (def.use?.type vs def.feast), so
  // they are mutually exclusive per item and this order is behaviorally free
  // (ours-first per the absorb's RULE 3b). The `in` guard is the union port:
  // `feast` lives on OtherItemDef (kind-scoped), not BaseItemDef.
  if ('feast' in def && def.feast) {
    // The USED item id is threaded through (masterwrought Phase 11k): this arm
    // is already generic on the def, and passing the id is what makes the
    // ACTION generic too, so the clicked feast is the one spent and the one
    // placed. Before this the action re-read a module constant and a
    // non-party feast either did nothing or destroyed a party feast instead.
    placeFeastAction(ctx, p, meta, slotIndex, itemId);
    return;
  }
  // Raw fishing catches are cooking reagents only (kind junk, no foodHp).
  // Without this arm a right-click is a silent no-op; refuse loudly instead
  // of letting the player think the item is broken. Does not remove the stack.
  if (isRawCookingCatch(itemId)) {
    ctx.error(meta.entityId, 'That is raw. Cook it first.');
    return;
  }
  // A running non-spell cast (fishing/gather) blocks other item use. The
  // Demon Heal channel is deliberately NOT folded in: items stay usable
  // during it, as today.
  if (isNonSpellCast(p.castingAbility)) {
    ctx.error(meta.entityId, 'You are busy.');
    return;
  }
  if (p.dead) return;
  // A Riftforged Band transmute pattern: the module owns every gate and spends
  // exactly the used copy through consumeOneUnit (rift/riftforged_forge.ts).
  if (def.teachesRiftTransmute !== undefined) {
    learnRiftTransmutePattern(ctx, meta, itemId, def.teachesRiftTransmute, consumeOneUnit);
    return;
  }
  if (def.use?.type === 'container') {
    if (def.use.container === 'gourdlight_pouch') openGourdlightPouch(ctx, meta, consumeOneUnit);
    else if (def.use.container === 'thatchgrin_sack') openThatchgrinSack(ctx, meta, consumeOneUnit);
    else openEmissaryCache(ctx, meta, consumeOneUnit);
    return;
  }
  // Seasonal toys (seasonal/seasonal_items.ts): refused while the event is closed.
  if (def.use?.type === 'seasonal') {
    useSeasonalItem(ctx, meta, p, def.use.action, consumeOneUnit, def.id);
    return;
  }
  if (def.use?.type === 'throw') {
    throwFirebottleAtNearestHut(ctx, p, meta);
    return;
  }
  if (def.use?.type === 'summon') {
    useBrinyLure(ctx, p, meta);
    return;
  }
  if (def.use?.type === 'forgebreakerEmber') {
    useForgebreakerEmber(ctx, p, meta);
    return;
  }
  if (def.use?.type === 'passingStone') {
    usePassingStone(ctx, p, meta);
    return;
  }
  // Clue Scrolls: the module owns every rule (start / dig / refuse) and decides
  // whether the scroll is spent; the arm's consumeOneUnit is threaded so the
  // clicked copy is the one spent, like every consumable arm here.
  if (def.use?.type === 'clueScroll') {
    useClueScroll(ctx, meta, p, consumeOneUnit);
    return;
  }
  if (def.use?.type === 'cartographersInk') {
    useCartographersInk(ctx, meta, inkMapTarget);
    return;
  }
  if (def.use?.type === 'treasureMap') {
    useTreasureMap(ctx, meta, p, def.use.rarity, consumeOneUnit);
    return;
  }
  if (def.use?.type === 'clueCasket') {
    openTreasureCasket(ctx, meta, p, consumeOneUnit);
    return;
  }
  if (def.use?.type === 'alliedHearthstone') {
    useAlliedHearthstone(ctx, p, meta);
    return;
  }
  if (def.use?.type === 'riftGlider') {
    useRiftFeatherGlider(ctx, p, meta);
    return;
  }
  if (def.use?.type === 'targetDummy') {
    useClockworkTargetDummy(ctx, p, meta);
    return;
  }
  if (def.use?.type === 'dawnStandard') {
    useDawnBattleStandard(ctx, p, meta);
    return;
  }
  if (def.use?.type === 'manaElixir') {
    useManaRegenerationElixir(ctx, p, meta, consumeOneUnit);
    return;
  }
  if (def.use?.type === 'invisibility') {
    usePotionOfInvisibility(ctx, p, meta, consumeOneUnit);
    return;
  }
  if (def.use?.type === 'sharpeningStone') {
    useDenseSharpeningStone(ctx, p, meta, consumeOneUnit);
    return;
  }
  if (def.use?.type === 'shockBomb') {
    useClockworkShockBomb(ctx, p, meta, consumeOneUnit, aimPoint);
    return;
  }
  if (def.use?.type === 'armorKit') {
    useReinforcedArmorKit(ctx, p, meta, consumeOneUnit);
    return;
  }
  // Buff dishes mint their Well Fed aura at COMPLETION of the sit-restore,
  // not here: the completion site in updateRegen (src/sim/combat/auras.ts)
  // clears the slot and then pays the carried payload through the one mint in
  // src/sim/wellfed.ts.
  if (def.kind === 'food' || def.kind === 'drink') {
    if (p.inCombat) {
      ctx.error(meta.entityId, "You can't do that while in combat.");
      return;
    }
    if (ctx.isSwimming(p)) {
      ctx.error(meta.entityId, "You can't do that while swimming.");
      return;
    }
    // Food and drink occupy separate slots, so you can do both at once, but
    // using either kind again before its own in-flight use lands (a double
    // click, or two quick keypresses landing in the same tick) must not
    // spend a second item to overwrite the first's slot (#2565).
    const slot = def.kind === 'food' ? 'eating' : 'drinking';
    if (p[slot] !== null) {
      ctx.error(
        meta.entityId,
        def.kind === 'food' ? 'You are already eating.' : 'You are already drinking.',
      );
      return;
    }
    consumeOneUnit();
    p.sitting = true;
    // The one Consuming build site (src/sim/consuming.ts): rates, clock, and
    // the Well Fed carry. The buff rides the meal rather than being granted
    // here: it is the reward for FINISHING (combat/auras.ts pays it when the
    // drain runs out), so standing up early forfeits it, classic.
    p[slot] = buildConsuming(def.kind, def);
    // A one-shot bite/gulp the instant you sit down, on top of the regular
    // every-3rd-tick cadence (updateRegen, combat/auras.ts): otherwise the
    // first sound doesn't land until ~6s in and using the item reads silent.
    // amount:0 + sfxTick:true is sound-only (see consumeHealCue), same
    // convention as the regen tick's own sfx-only ticks.
    ctx.emit({
      type: 'heal',
      targetId: p.id,
      amount: 0,
      source: def.kind,
      sfxTick: true,
    });
    ctx.emit({
      type: 'log',
      text: def.kind === 'food' ? 'You sit down to eat.' : 'You sit down to drink.',
      color: '#999',
      pid: meta.entityId,
    });
  } else if (def.kind === 'potion') {
    // instant, usable in combat, on a shared 2-minute cooldown (#103)
    if (ctx.time < p.potionCooldownUntil) {
      ctx.error(meta.entityId, 'That potion is not ready yet.');
      return;
    }
    const restoresMana =
      (def.potionMana ?? 0) > 0 && p.resourceType === 'mana' && p.resource < p.maxResource;
    const restoresHp = ((def.potionHp ?? 0) > 0 || (def.potionHpPctMax ?? 0) > 0) && p.hp < p.maxHp;
    if (!restoresHp && !restoresMana) {
      ctx.error(
        meta.entityId,
        p.hp >= p.maxHp && (def.potionMana ?? 0) === 0
          ? 'You are already at full health.'
          : 'Nothing to restore.',
      );
      return;
    }
    // #1149 Battlefield Experience: credit the instance removeItem actually
    // consumed (PR #1281 review, High: a self-signed instance sitting
    // untouched at a different slot must never be credited for a plain copy
    // drunk instead; addItemInstance appends to the end of `inventory` while
    // removeItem consumes from the end backward, so an EARLIER signed slot
    // and a LATER plain stack of the same itemId can silently diverge). A
    // cheap gate inside battlefieldExperienceTrickle short-circuits
    // everything below rare tier, so this is a no-op for every plain/common/
    // uncommon potion, exactly as before this issue.
    const drunkInstance = consumeOneUnit();
    if (drunkInstance) {
      const granted = battlefieldExperienceTrickle(meta.craftSkills, {
        itemId,
        instance: drunkInstance,
        observerName: meta.name,
        observerActiveArchetype: meta.archetype.activeArchetype,
        observerPairedMajor: meta.archetype.pairedMajor,
      });
      // A nonzero trickle changed a craft skill (returns 0 on every
      // short-circuit), so the craft-skill deeds re-check this player.
      if (granted > 0) ctx.markDeedsDirty(meta.entityId);
    }
    p.potionCooldownUntil = ctx.time + POTION_COOLDOWN;
    p.potionCdRemaining = POTION_COOLDOWN; // materialized remaining for the action-bar swipe
    let potionHeal = 0;
    if (restoresHp) {
      const baseHeal = (def.potionHp ?? 0) + p.maxHp * (def.potionHpPctMax ?? 0);
      potionHeal = Math.min(Math.round(baseHeal * ctx.healingTakenMult(p)), p.maxHp - p.hp);
      p.hp += potionHeal;
    }
    if (restoresMana) {
      p.resource = Math.min(p.maxResource, p.resource + def.potionMana!);
    }
    // Always emit, even a pure-mana potion (potionHeal 0): this is what plays
    // the dedicated quaff sound (hud.ts), distinct from a real heal's
    // heal_impact. amount:0 keeps a mana-only potion from spawning a bogus
    // "+0" floating heal number (the FCT/log arms both gate on amount > 0).
    ctx.emit({
      type: 'heal',
      targetId: p.id,
      amount: potionHeal,
      source: 'potion',
    });
    ctx.emit({
      type: 'log',
      text: `You quaff ${def.name}.`,
      color: '#c9f',
      pid: meta.entityId,
    });
  } else if (def.kind === 'elixir' || def.kind === 'scroll' || def.kind === 'flask') {
    // Battle elixir, the inscription buff scroll that is its ALTERNATIVE
    // SOURCE, or the alchemy apex FLASK: grant a temporary stat-buff aura.
    // All three take this one arm and one aura id scheme deliberately; the
    // flask's own two extra rules ride the Aura.flask marker stamped below,
    // never a separate application path. Usable in combat (classic), no shared
    // potion cooldown; re-applying refreshes the buff via applyAura.
    // The aura id is keyed on the effect's kind, not the item OR its kind, so
    // every elixir, scroll, and flask of one stat shares one id and the same-id
    // replacement in applyAura makes same-stat sources exclusive: last applied
    // wins in both orders (classic overwrite, weaker included), never a stack.
    // Different-kind effects coexist; class buffs (buff_sta_pct) and negative
    // buff_sta debuffs ride their own ids. This assumes one stat kind equals
    // one exclusivity slot: if a guardian elixir family that should stack with
    // battle elixirs ever lands, the id needs a family component
    // (elixir_battle_...), not just the kind.
    const elx = def.elixir;
    if (!elx) return;
    const isFlask = def.kind === 'flask';
    // DOWNWARD REFUSAL. A flask outranks the elixir and scroll of its stat, so
    // a weaker source may not silently destroy it: refuse before the unit is
    // consumed, leaving the item in the bag and the flask on the player. Only
    // the DOWNWARD direction is blocked; flask over elixir still replaces
    // (upward), and flask over flask is newest-wins through the strip below.
    // The guard can only fire when a flask-marked aura of this exact family is
    // already worn, which no elixir or scroll can create, so shipped
    // elixir-versus-elixir and scroll-versus-elixir behavior is untouched.
    if (!isFlask && p.auras.some((a) => a.id === `elixir_${elx.kind}` && a.flask === true)) {
      ctx.error(meta.entityId, 'A more powerful effect is already active.');
      return;
    }
    consumeOneUnit();
    if (isFlask) {
      // ONE flask at a time, whatever its stat: shed every aura already
      // carrying the flask marker before the new one lands. Same-id flasks are
      // left alone on purpose so applyAura's own same-id rule still handles
      // them, which keeps a re-quaff of the SAME flask a silent refresh rather
      // than a fade plus a fresh application. This is the cancelAura removal
      // idiom (splice, then emit the fade the client cannot infer, then
      // recalc). applyAura below recalcs too, so the explicit call is
      // belt-and-braces rather than strictly required: it keeps the stat book
      // correct on its own, instead of depending on a later call that has
      // several early-return guards of its own.
      let stripped = false;
      for (let i = p.auras.length - 1; i >= 0; i--) {
        const worn = p.auras[i];
        if (worn.flask !== true || worn.id === `elixir_${elx.kind}`) continue;
        p.auras.splice(i, 1);
        stripped = true;
        ctx.emit({
          type: 'aura',
          targetId: p.id,
          name: worn.name,
          gained: false,
          sourceId: worn.sourceId,
          abilityId: worn.id,
        });
      }
      if (stripped) {
        recalcPlayerStats(
          p,
          meta.cls,
          meta.equipment,
          ctx.playerMods(meta),
          meta.equipmentInstance,
        );
      }
    }
    ctx.applyAura(p, {
      id: `elixir_${elx.kind}`,
      name: elx.aura,
      kind: elx.kind,
      remaining: elx.duration,
      duration: elx.duration,
      value: elx.value,
      sourceId: p.id,
      school: 'nature',
      // A flask also stamps undispellable (phase 10 QA STK-2 ruling, taken
      // 2026-08-16): classic consumable buffs carried no dispel type, so an
      // offensive dispel skips a flask and Spellplunder cannot take one (the
      // steal copies the WHOLE aura, flask marker included, so a stolen flask
      // would ride the thief's own singleton/refusal/death rules). The flag's
      // standing rule also makes the flask non-right-click-cancelable and it
      // is accepted deliberately: the elixir/scroll sources of the same aura
      // id stay dispellable and cancelable. The mob Spellgnaw devour affix
      // reads neither flag and still eats a flask (recorded exception: the
      // ruling covers player counters; see mob/mob_swing.ts isDevourableAura).
      ...(isFlask ? { flask: true as const, undispellable: true as const } : {}),
    });
    if (def.kind === 'scroll') {
      ctx.emit({
        type: 'log',
        text: `You read ${def.name}.`,
        color: '#c9f',
        pid: meta.entityId,
      });
    } else {
      ctx.emit({
        type: 'log',
        text: `You quaff ${def.name}.`,
        color: '#c9f',
        pid: meta.entityId,
      });
    }
  } else if (def.kind === 'weapon' || def.kind === 'armor' || def.kind === 'held_offhand') {
    // Forward the selection: click-to-equip routes through 'use', so this is the
    // most common equip gesture in the game. Dropping it here left that gesture
    // guessing while the aimed paperdoll path was precise.
    equipItem(ctx, itemId, meta.entityId, undefined, slotIndex);
  } else if (def.kind === 'bag') {
    equipBagCmd(ctx, itemId, undefined, meta.entityId, slotIndex);
  } else if (def.kind === 'mount') {
    // Reins work like any other usable item: clicking them (bags or an action-bar
    // slot) summons THAT mount. summonMountItem owns every gate, riding skill
    // first. Reins are never consumed: mountOwned() derives ownership from holding
    // the item, so removing it here would delete the mount.
    summonMountItem(ctx, meta.entityId, def.mount);
  } else if (def.kind === 'recipe') {
    // A pattern teaches the recipe it names and is spent doing so.
    // useRecipePatternItem owns every gate and the consume; it sits here, below
    // the dead gate above, so using a pattern while dead is a silent no-op like
    // every other kind arm in this chain. The selection is forwarded like the
    // equip arms above: the learn spends the exact clicked copy, never the
    // newest-first guess (which the v0.38.0 per-copy item lock made
    // distinguishable).
    useRecipePatternItem(ctx, itemId, def, meta, slotIndex);
  }
}

export function buyItem(
  ctx: SimContext,
  npcId: number,
  itemId: string,
  pid?: number,
  opts?: VendorBuyOptions,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta, e: p } = r;
  if (buyBuddyOffer(ctx, meta.entityId, npcId, itemId, opts)) return;
  const npc = ctx.entities.get(npcId);
  const def = ITEMS[itemId];
  if (npc?.kind !== 'npc' || npc.vendorItems.length === 0) {
    ctx.error(meta.entityId, 'That merchant is not available.');
    return;
  }
  if (!npc.vendorItems.includes(itemId)) {
    ctx.error(meta.entityId, 'That item is not sold here.');
    return;
  }
  // Quest-gated stock (NpcDef.vendorQuestGates): the row is sold only once
  // the gating quest is in the buyer's log or done, so a tutorial purchase
  // cannot be made early and strand the lesson's copper. The vendor window
  // hides the row off the same def (ui/vendor_stock_gate_core.ts); this is
  // the authoritative half.
  const gateQuest = NPCS[npc.templateId ?? '']?.vendorQuestGates?.[itemId];
  if (gateQuest && !meta.questLog.has(gateQuest) && !meta.questsDone.has(gateQuest)) {
    ctx.error(meta.entityId, 'That item is not for sale to you yet.');
    return;
  }
  // Faction standing gate (FACTION_VENDOR_GATES): the row is sold only once
  // the buyer's standing with the faction meets or exceeds the required threshold.
  const factionGate = resolveFactionVendorRowGate(itemId, meta.factions);
  if (factionGate.locked && factionGate.requirement) {
    const title = STANDING_TIER_LABELS[factionGate.requirement.standingTier];
    const factionName = factionGate.requirement.factionId
      ? factionDisplayName(factionGate.requirement.factionId)
      : 'an Allied Faction';
    ctx.error(meta.entityId, `Requires ${title} with ${factionName}.`);
    return;
  }
  if (
    def?.unique &&
    (ctx.countItem(itemId, meta.entityId) > 0 ||
      meta.bags?.includes(itemId) ||
      Object.values(meta.equipment).includes(itemId))
  ) {
    ctx.error(meta.entityId, 'You can only carry one of that item.');
    return;
  }
  // Dev free-epic vendor: on a dev-command realm this vendor sells its whole
  // epic stock for free, bypassing the price requirement below.
  const freeVendor = ctx.devCommands && npc.devVendor === true;
  const copperUnitPrice =
    def?.buyValue !== undefined && Number.isFinite(def.buyValue) && def.buyValue > 0
      ? def.buyValue
      : 0;
  const honorPrice =
    def?.priceHonor !== undefined && Number.isFinite(def.priceHonor) && def.priceHonor > 0
      ? Math.floor(def.priceHonor)
      : 0;
  const factionCurrencyCost = factionGate.requirement?.currencyCost ?? 0;
  const hasCopperPrice = copperUnitPrice > 0;
  const hasHonorPrice = honorPrice > 0;
  const hasFactionPrice = factionCurrencyCost > 0;
  // Token price (ItemDef.priceItem, a seasonal event's sweets): per purchase.
  const tokenPrice = vendorTokenPrice(def);
  if (
    !def ||
    (!freeVendor && !hasCopperPrice && !hasHonorPrice && !hasFactionPrice && !tokenPrice)
  ) {
    ctx.error(meta.entityId, 'That item is not for sale.');
    return;
  }
  let requiredFaction: FactionId | undefined;
  if (hasFactionPrice && factionGate.requirement) {
    requiredFaction =
      factionGate.requirement.factionId ?? vendorFactionForNpc(npc.templateId) ?? 'church_order';
  }
  // Dead players (released ghosts included) cannot buy, matching the rest of
  // the vendor family (sellItem / sellAllJunk / buyBackItem below).
  if (p.dead) {
    ctx.error(meta.entityId, "You can't do that while dead.");
    return;
  }
  if (dist2d(p.pos, npc.pos) > INTERACT_RANGE + 2) {
    ctx.error(meta.entityId, 'Too far away.');
    return;
  }
  // Sanitize sits BELOW the dead/range gates (a dead or out-of-range buyer
  // hears the same refusal a legit frame gets) but ABOVE the riding
  // DELEGATION and the mount GATES: a hostile count must deny on EVERY row
  // (Q20). The distinction matters: the teachesRiding branch below delegates
  // and RETURNS without ever reaching the count branch, so a deny placed
  // after it would silently launder a hostile count into a charge no
  // legitimate client sent; the mount block is only a gate ladder that falls
  // through to the count math. A VALID count on both is still simply force-1
  // (the riding delegate ignores it; vendorCountForced pins mounts), never a
  // second deny. Bulk wins on a crafted frame carrying both fields (the
  // shipped verb's precedence, decided here once so all three hosts agree);
  // the client never sends both.
  const bulk = opts?.bulk === true;
  const count = sanitizeBuyCount(bulk ? undefined : opts?.count);
  if (count === null) {
    ctx.error(meta.entityId, 'That item is not for sale.');
    return;
  }
  // Riding Training (the stablemaster's service entry): buying it delegates to
  // learnRiding, which owns every gate (already trained, level 20, the 80g fee,
  // trainer identity, range) and never puts an item in the bags.
  if (def.teachesRiding) {
    learnRiding(ctx, npcId, pid, opts?.expectedRidingTier);
    return;
  }
  // Mount purchase gates (the stablemaster's reins): a riding-skill requirement
  // (ridingTrained, purchased from Marla for 80g), a hard level-20 gate, and a
  // one-per-account ownership check (owning the reins item IS owning the mount).
  // Placed after the vendor stock/price checks, before payment.
  // Event reward reins can be collected before riding training. The permanent
  // Emberbristle Broom keeps that purchase rule; riding still requires training.
  if (def.kind === 'mount') {
    const eventKeepsake = !!def.seasonalEvent || def.id === GOURDLIGHT_BROOM_ID;
    if (!eventKeepsake && !meta.ridingTrained) {
      ctx.error(meta.entityId, 'You must learn to ride first. Find a riding trainer.');
      return;
    }
    if (!eventKeepsake && p.level < 20) {
      ctx.error(meta.entityId, 'You must be level 20 to buy a mount.');
      return;
    }
    if (mountOwned(meta, def.mount)) {
      ctx.error(meta.entityId, 'You already own that mount.');
      return;
    }
  }
  // No vendor-row proficiency deny here any more (R22): the counter sells
  // ahead freely the way Wilkes always sold the rod ladder, the row's
  // requirement line became advisory display (content/vendor_row_gates.ts),
  // and enforcement moved to the WIELD gate at the moment of use
  // (professions/wield_gate.ts, read by the harvest gate), which closes the
  // market/trade/mail routes the counter deny never could. Owners are never
  // stripped; a tool bought early wields at its threshold.
  // Food and drink are handed over in a stack (vendorStackSize); the player pays
  // the per-unit buyValue for every unit, so the per-unit price stays classic and
  // vendor buy price stays above the per-unit sell value (no buy-low/sell-high loop).
  //
  // Bulk purchase ("buy a stack", #2374): as many units as the buyer can afford
  // in one purchase, capped at the item's real bag stack size, requested via
  // ctrl/cmd-click (desktop) or the vendor row's Buy Stack control (touch).
  // Restricted to plain copper-priced stackable goods: Honor is authored as a
  // per-purchase price, never stack-multiplied (see VendorPrice in
  // vendor_view.ts), a mount purchase must always stay exactly one (buying
  // several copies of the same reins would only waste gold, and mountOwned only
  // guards against a SECOND purchase, not a bulk quantity within this one), and
  // a soulbound row mirrors vendorCountForced's Q23 force-1 rule (a future
  // soulbound stackable, e.g. a bind-on-pickup consumable, must stay
  // one-at-a-time on both the count AND the bulk path, never multiply on one
  // and force-1 on the other). The result is floored at 1 so an unaffordable
  // bulk request still hits the normal "Not enough money" check below instead
  // of silently buying zero.
  //
  // Count purchase (the 1x/5x/10x/custom control row): count N is N ordinary
  // row-unit purchases resolved atomically, refuse-whole on any shortfall
  // (Q20). The Q23 force-1 rows never multiply, and the totals are
  // overflow-guarded BEFORE the balance compares below so those compares can
  // never run on a non-safe integer. The count itself was sanitized above
  // the riding delegation and the mount gates (a hostile count denies on
  // every row; a valid one is force-1 there), so `count` here is always a
  // safe integer >= 1.
  const bulkEligible =
    bulk &&
    hasCopperPrice &&
    !hasHonorPrice &&
    !tokenPrice &&
    def.kind !== 'mount' &&
    !def.soulbound;
  let qty: number;
  let copperCost: number;
  let honorCost: number;
  if (bulkEligible) {
    qty = Math.max(1, bulkBuyQuantity(def, freeVendor ? 0 : copperUnitPrice, meta.copper));
    copperCost = freeVendor ? 0 : copperUnitPrice * qty;
    honorCost = freeVendor ? 0 : honorPrice;
  } else {
    const appliedCount = vendorCountForced(def) || tokenPrice ? 1 : count;
    const totals = buyPurchaseTotals(
      def,
      freeVendor ? 0 : copperUnitPrice,
      freeVendor ? 0 : honorPrice,
      appliedCount,
    );
    if (totals === null) {
      ctx.error(meta.entityId, 'Not enough money.');
      return;
    }
    qty = totals.units;
    copperCost = totals.copper;
    honorCost = totals.honor;
  }
  if (hasFactionPrice && requiredFaction && !freeVendor) {
    const currentMarks = meta.factionCurrencies?.[requiredFaction] ?? 0;
    if (currentMarks < factionCurrencyCost) {
      const curName = factionCurrencyName(requiredFaction);
      ctx.error(meta.entityId, `You need ${factionCurrencyCost} ${curName} to purchase that.`);
      return;
    }
  }
  if (meta.copper < copperCost) {
    ctx.error(meta.entityId, 'Not enough money.');
    return;
  }
  if (meta.honor < honorCost) {
    ctx.error(meta.entityId, 'Not enough honor.');
    return;
  }
  const tokenCost = tokenPrice && !freeVendor ? tokenPrice : null;
  if (tokenCost && ctx.countItem(tokenCost.itemId, meta.entityId) < tokenCost.count) {
    ctx.error(meta.entityId, 'You cannot afford that.');
    return;
  }
  if (!ctx.canAddItem(itemId, qty, meta.entityId)) {
    bagsFullError(ctx, meta.entityId);
    return;
  }
  if (tokenCost) ctx.removeItem(tokenCost.itemId, tokenCost.count, meta.entityId);
  if (hasFactionPrice && requiredFaction && !freeVendor) {
    if (!meta.factionCurrencies) {
      meta.factionCurrencies = { rift_watch: 0, church_order: 0, automatons: 0 };
    }
    meta.factionCurrencies[requiredFaction] -= factionCurrencyCost;
  }
  meta.copper -= copperCost;
  meta.honor -= honorCost;
  ctx.addItem(itemId, qty, meta.entityId, { source: 'vendor' });
  ctx.emit({ type: 'vendor', action: 'buy', itemId, pid: meta.entityId });
}

function vendorInRange(ctx: SimContext, p: Entity): boolean {
  return [...ctx.entities.values()].some(
    (e) =>
      e.kind === 'npc' && e.vendorItems.length > 0 && dist2d(p.pos, e.pos) <= INTERACT_RANGE + 2,
  );
}

// Whether a sold unit stays out of the buyback list. Plain Poor-quality (gray)
// junk is worthless fodder the player sells in bulk; recording it let one Sell
// Junk sweep evict every real sale from the VENDOR_BUYBACK_LIMIT rows. A gray
// unit that carries anything the row would preserve (an instance payload such
// as a signature, a crafted recipe id, or a material composition) is not
// fungible fodder, so it still gets a row and buys back intact.
export function skipsVendorBuyback(
  def: ItemDef | undefined,
  instance: ItemInstancePayload | undefined,
  craftedRecipeId?: string,
  materialSources?: MaterialComposition,
): boolean {
  return (
    def?.quality === 'poor' &&
    instance === undefined &&
    craftedRecipeId === undefined &&
    materialSources === undefined
  );
}

// `instance` carries the payload of the sold copies (absent for a plain
// fungible sale). A row is a merge target only when its stored payload
// matches under canStackInstancePayloads, exactly the identical-payload
// stacking rule addStacked/addItemInstance already apply everywhere else in
// bags: a plain sale never merges into an instanced row, and a differently
// signed/rolled instanced sale never merges into another one, so a buyback
// can never pair the wrong count with the wrong payload. The stored payload
// is a deep clone: the caller's instance is never aliased into the buyback
// list.
//
// `materialSources` is the sold unit's EXACT one-unit composition. Merging a
// row absorbs it through the source algebra, so a row that already held three
// descriptors gains one unit rather than being rewritten, and the recency and
// limit rules are untouched: the merged row still moves to the front and the
// list still pops past VENDOR_BUYBACK_LIMIT.
//
// Plain gray junk never takes a row (see skipsVendorBuyback), so a Sell Junk
// sweep cannot push the player's real sales off the end of the list.
// A sold copy is still the seller's while it sits on the list (buying it back
// is the same holder), so the sale writes no ledger row. A row that falls off
// the end is destroyed, and THAT is where a tracked copy's final `consume`
// row is written (source 'vendor', detail 'buybackExpired').
function recordVendorBuyback(
  ctx: SimContext,
  meta: PlayerMeta,
  itemId: string,
  count: number,
  instance?: ItemInstancePayload,
  craftedRecipeId?: string,
  materialSources?: MaterialComposition,
): void {
  if (skipsVendorBuyback(ITEMS[itemId], instance, craftedRecipeId, materialSources)) return;
  const existingIndex = meta.vendorBuyback.findIndex(
    (s) =>
      s.itemId === itemId &&
      canStackInstancePayloads(s.instance, instance) &&
      s.craftedRecipeId === craftedRecipeId,
  );
  if (existingIndex >= 0) {
    const [existing] = meta.vendorBuyback.splice(existingIndex, 1);
    existing.count += count;
    const merged = buybackCompositionAfter(existing.materialSources, materialSources);
    if (merged !== undefined) existing.materialSources = merged;
    meta.vendorBuyback.unshift(existing);
  } else {
    meta.vendorBuyback.unshift({
      itemId,
      count,
      ...(instance && { instance: cloneItemInstancePayload(instance) }),
      ...(craftedRecipeId === undefined ? {} : { craftedRecipeId }),
      // Deep-copied by the algebra, so the row never aliases the sold unit.
      ...(materialSources === undefined
        ? {}
        : { materialSources: buybackCompositionAfter(undefined, materialSources) }),
    });
  }
  while (meta.vendorBuyback.length > VENDOR_BUYBACK_LIMIT) {
    const expired = meta.vendorBuyback.pop();
    if (expired) {
      recordTrackedChange(
        ctx,
        meta,
        expired.itemId,
        expired.instance,
        'consume',
        'vendor',
        'buybackExpired',
      );
    }
  }
}

// Whether a copy's bind blocks a vendor sale. A Riftforged Band is bound to
// its owner yet vendor-sellable by design (docs/design/riftforged-band.md:
// its gems return on the sale, and the buyback row keeps the bind, so the
// sale launders nothing); every other bound copy is the Maker's Bond trade
// lock the sell clamp below exists for.
function vendorSaleBound(itemId: string, instance: ItemInstancePayload | undefined): boolean {
  return instance?.boundTo !== undefined && !isRiftforgedBandInstance(itemId, instance);
}

export function sellItem(
  ctx: SimContext,
  itemId: string,
  count = 1,
  pid?: number,
  slotIndex?: number,
  anchor?: ItemCopyAnchor,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta, e: p } = r;
  const def = ITEMS[itemId];
  const available = ctx.countItem(itemId, meta.entityId);
  if (!def || available <= 0) {
    ctx.error(meta.entityId, "You don't have that item.");
    return;
  }
  if (p.dead) {
    ctx.error(meta.entityId, "You can't do that while dead.");
    return;
  }
  const sellCount = Number.isFinite(count) ? Math.min(Math.floor(count), available) : 0;
  if (sellCount <= 0) return;
  if (!vendorInRange(ctx, p)) {
    ctx.error(meta.entityId, 'There is no merchant nearby.');
    return;
  }
  if (def.noVendorSell || def.soulbound) {
    ctx.error(meta.entityId, 'That item is not for sale.');
    return;
  }
  if (def.kind === 'quest') {
    ctx.error(meta.entityId, 'You cannot sell quest items.');
    return;
  }
  // Vendor-sell bind guard: a bound copy
  // (instance payload carrying boundTo, the Maker's Bond trade lock) is never
  // vendor-sellable. Selling one recorded a PLAIN buyback row, so sell + buyback
  // laundered the piece into an unbound copy for a 0 copper spread, bypassing
  // the unbind fee ladder (professions/commission.ts) and permanently stripping
  // bindOnTrade. Mirror the trade gate (social/trade.ts offerableCount): clamp
  // the request to the unbound copies and refuse only when none covers it.
  // `?? []`: same contract as social/trade.ts boundCount, a decoupled test ctx
  // may model counts elsewhere and carry no inventory array; its bound count
  // is simply zero and every copy stays sellable.
  // Locked copies (issue 3042, item_lock.ts) are excluded the same way, and
  // for the same reason: a player-locked copy is not sellable until unlocked,
  // exactly like a bound copy is never sellable at all. Classified mutually
  // exclusive (bound wins when a copy is somehow both) so the exclusion tally
  // below never double-subtracts one slot's units.
  let boundHeld = 0;
  let lockedHeld = 0;
  for (const s of meta.inventory ?? []) {
    if (s.itemId !== itemId) continue;
    if (vendorSaleBound(itemId, s.instance)) boundHeld += s.count;
    else if (isItemLocked(s.instance)) lockedHeld += s.count;
  }
  const sellableCount = Math.min(sellCount, available - boundHeld - lockedHeld);
  if (sellableCount <= 0) {
    ctx.error(
      meta.entityId,
      boundHeld > 0
        ? 'That item is bound and cannot be sold.'
        : 'That item is locked and cannot be sold.',
    );
    return;
  }
  // The skip predicate is defence in depth (same as the trade swap): the clamp
  // above already guarantees enough unbound copies, but removePreferFungible's
  // highest-index-first instanced walk must still spare a bound copy sitting
  // above an unbound instanced one.
  //
  // removePreferFungible reports exactly which consumed units carried an
  // instance payload (masterwork/signed pieces, #1165): a plain sale (the
  // common case) records a single plain buyback row, while any instanced
  // units get their own per-unit rows so buyback can restore the exact
  // payload sold instead of silently minting a generic copy (the #2207
  // sibling gap social/trade.ts's grantOffer fix left open, see its comment).
  // A named slot sells exactly that copy, single unit only. The bulk arm spans
  // slots by design (see discardItem for the same reasoning), and there the
  // prefer-plain walk below is the right rule rather than a compromise.
  //
  // The bound check is repeated here rather than inherited: the clamp above
  // counts unbound copies in AGGREGATE, which says nothing about whether THIS
  // slot is the bound one. Without it a selection could sell the bound copy
  // while the clamp was satisfied by an unbound one elsewhere, which is exactly
  // the laundering hole the clamp exists to close.
  let consumedUnits: InventoryUnit[];
  if (sellableCount === 1 && slotIndex !== undefined) {
    // Match the id BEFORE reading boundTo. Reading the raw slot first meant naming
    // a slot that holds a different, bound item reported "bound" rather than
    // "don't have that item", which is a misleading refusal.
    const named = meta.inventory[slotIndex];
    if (named?.itemId === itemId && vendorSaleBound(itemId, named.instance)) {
      ctx.error(meta.entityId, 'That item is bound and cannot be sold.');
      return;
    }
    if (named?.itemId === itemId && isItemLocked(named.instance)) {
      ctx.error(meta.entityId, 'That item is locked and cannot be sold.');
      return;
    }
    // `!taken` rather than `=== null`: the undefined arm cannot occur inside this
    // branch (slotIndex is defined), and narrowing on it keeps the type honest
    // without an assertion. The anchor rides with the selection (the index
    // proves the cell still holds this ITEM, the anchor that it still holds
    // this COPY), so a stale sell refuses instead of vendoring an id-mate.
    const taken = consumeSelectedInventorySlot(meta.inventory, itemId, slotIndex, anchor);
    if (!taken) {
      ctx.error(meta.entityId, "You don't have that item.");
      return;
    }
    ctx.onInventoryChangedForQuests?.(meta);
    consumedUnits = [taken];
  } else {
    consumedUnits = removeVendorSellUnits(
      ctx,
      itemId,
      sellableCount,
      meta.entityId,
      (instance) => vendorSaleBound(itemId, instance) || isItemLocked(instance),
      // The copy-choice rule on the vendor arm too (the phase 18 whole-branch
      // review): the seller's own self-signed charm copies go last, so selling
      // one of two charms never silently retires the recharge discount.
      sellerSignedCharmDeprioritize(meta.name, itemId),
    );
  }
  for (const unit of consumedUnits) {
    recordVendorBuyback(
      ctx,
      meta,
      itemId,
      1,
      // A Riftforged Band's row holds the band WITHOUT its gems: they return
      // to the seller just below, so a buyback cannot duplicate them.
      withoutRiftforgedBandGems(itemId, unit.instance),
      unit.craftedRecipeId,
      unit.materialSources,
    );
  }
  returnRiftforgedBandGems(
    ctx,
    meta,
    itemId,
    consumedUnits.map((unit) => unit.instance),
  );
  const payout = def.sellValue * sellableCount;
  meta.copper += payout;
  ctx.emit({ type: 'vendor', action: 'sell', itemId, pid: meta.entityId });
  ctx.emit({
    type: 'loot',
    // biome-ignore lint/style/useTemplate: keep this scanner-friendly shape for i18n extraction.
    text: `Sold ${def.name}${sellableCount > 1 ? ' x' + sellableCount : ''} for ${formatMoney(payout)}.`,
    pid: meta.entityId,
  });
  // A mixed stack sold fewer copies than asked because the clamp above spared
  // some: say so instead of a silent partial (the maintainer-ruled
  // replacement). The clamp subtracts TWO classes, and they are different
  // rules with different remedies, so each gets its own line: a bound copy is
  // never vendor-sellable (the unbind fee ladder is the only way out), while a
  // player-locked one sells the moment its owner unlocks it. Reporting a
  // locked copy as bound sent that player to the wrong remedy.
  //
  // sellCount is pre-clamped to `available`, so the shortfall can never exceed
  // boundHeld + lockedHeld; a clean sell of unlocked, unbound copies emits
  // nothing here. When the request covers the whole stack (the sell-all case)
  // the shortfall IS boundHeld + lockedHeld and both counts are exact. A
  // partial ask that reaches only part way into the spared copies cannot say
  // WHICH of them it would have taken (a request is a count, not a slot
  // pick), so the bound ones are named first: they are the copies no click can
  // free. Either way the two counts sum to the shortfall and neither can
  // exceed its own tally.
  const keptCount = sellCount - sellableCount;
  const keptBoundCount = Math.min(boundHeld, keptCount);
  const keptLockedCount = keptCount - keptBoundCount;
  if (keptBoundCount > 0) {
    ctx.emit({
      type: 'loot',
      text: `Kept ${keptBoundCount} bound ${keptBoundCount === 1 ? 'copy' : 'copies'}.`,
      pid: meta.entityId,
    });
  }
  if (keptLockedCount > 0) {
    ctx.emit({
      type: 'loot',
      text: `Kept ${keptLockedCount} locked ${keptLockedCount === 1 ? 'copy' : 'copies'}.`,
      pid: meta.entityId,
    });
  }
}

// The junk-sweep eligibility rule for ONE bag slot, shared by the sim sweep
// (sellAllJunk below) and the HUD vendor preview (hud.ts renderVendor) so the
// two surfaces can never drift: gray quality, a sellable kind, and never a
// soulbound def, a bound copy (instance payload carrying boundTo, the same
// Maker's Bond gate sellItem applies), or a player-locked copy (issue 3042,
// item_lock.ts isItemLocked). No poor-quality def binds or is soulbound in
// shipped content; the instance arms close the recorded future hole before
// content (or a player's own lock) can reopen the buyback wash.
export function junkSellableSlot(
  def: ItemDef | undefined,
  slot: { count: number; instance?: ItemInstancePayload },
): boolean {
  return (
    !!def &&
    def.quality === 'poor' &&
    def.kind !== 'quest' &&
    !def.noVendorSell &&
    !def.soulbound &&
    slot.instance?.boundTo === undefined &&
    !isItemLocked(slot.instance) &&
    slot.count > 0
  );
}

// Bulk-sell every gray (poor-quality) item in the bags in one action, applying the
// same rules as the per-item sellItem path: quest items and noVendorSell items are
// left untouched, and only instanced copies are recorded for buyback (plain gray
// junk never fills the list, see skipsVendorBuyback). One summary loot line is
// emitted instead of one per stack.
export function sellAllJunk(ctx: SimContext, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta, e: p } = r;
  if (p.dead) {
    ctx.error(meta.entityId, "You can't do that while dead.");
    return;
  }
  if (!vendorInRange(ctx, p)) {
    ctx.error(meta.entityId, 'There is no merchant nearby.');
    return;
  }
  const junk = meta.inventory
    .filter((s) => junkSellableSlot(ITEMS[s.itemId], s))
    .map((s) => ({ itemId: s.itemId, count: s.count }));
  if (junk.length === 0) return; // nothing gray to sell; the vendor UI keeps the button disabled here
  let total = 0;
  let soldCount = 0;
  for (const { itemId, count } of junk) {
    const def = ITEMS[itemId]!;
    // Skip-aware removal: a spared bound slot sharing this itemId must never
    // be the slot the removal walk consumes (plain removeItem cannot skip).
    // Mirrors sellItem's instance-preserving record: the sweep can catch an
    // unbound instanced poor-quality copy (e.g. a signed junk drop) just as
    // easily as a single sellItem sale, so it must not silently wash its
    // payload the way a plain-only recordVendorBuyback call would.
    const consumedUnits = removeVendorSellUnits(
      ctx,
      itemId,
      count,
      meta.entityId,
      (instance) => instance.boundTo !== undefined || isItemLocked(instance),
      // Same copy-choice rule as sellItem; unreachable for charms today
      // (rare quality, never poor), carried for the same-walk symmetry.
      sellerSignedCharmDeprioritize(meta.name, itemId),
    );
    for (const unit of consumedUnits) {
      recordVendorBuyback(
        ctx,
        meta,
        itemId,
        1,
        unit.instance,
        unit.craftedRecipeId,
        unit.materialSources,
      );
    }
    total += def.sellValue * count;
    soldCount += count;
  }
  meta.copper += total;
  ctx.emit({ type: 'vendor', action: 'sell', pid: meta.entityId });
  ctx.emit({
    type: 'loot',
    text: `Sold ${soldCount} junk item${soldCount === 1 ? '' : 's'} for ${formatMoney(total)}.`,
    pid: meta.entityId,
  });
}

// `index` addresses the exact row the client clicked (its position in
// meta.vendorBuyback, mirrored to the client verbatim as VendorView.buyback[].index),
// and `expectedInstance` is that same row's instance payload as the client last saw
// it (VendorBuybackRow.instance). Rows with the same itemId are no longer
// interchangeable once an instanced (masterwork/signed) sale and a plain sale can
// coexist: the buyback list is keyed by canStackInstancePayloads (recordVendorBuyback),
// so an itemId-only lookup could silently redeem the wrong copy once a same-itemId row
// shifts under a stale index (#2398 review: a plain sale recorded after the client's
// snapshot can push the clicked masterwork row to a different index, and a bare
// itemId check on the new occupant would pass and hand back the wrong payload).
// The indexed row is only honored when its current payload still matches what the
// client clicked; otherwise this falls back to an exact (itemId, payload) scan across
// the whole list, and only if that also comes up empty does it fall back to the
// first itemId-only match (a missing/no-instance click from an older client message).
export function buyBackItem(
  ctx: SimContext,
  itemId: string,
  index?: number,
  pid?: number,
  expectedInstance?: ItemInstancePayload,
  expectedCraftedRecipeId?: string,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta, e: p } = r;
  const def = ITEMS[itemId];
  const indexed = index !== undefined ? meta.vendorBuyback[index] : undefined;
  const indexedMatches =
    indexed?.itemId === itemId &&
    itemInstancePayloadsEqual(indexed.instance, expectedInstance) &&
    indexed.craftedRecipeId === expectedCraftedRecipeId;
  const slot =
    (indexedMatches ? indexed : undefined) ??
    meta.vendorBuyback.find(
      (s) =>
        s.itemId === itemId &&
        itemInstancePayloadsEqual(s.instance, expectedInstance) &&
        s.craftedRecipeId === expectedCraftedRecipeId,
    ) ??
    (expectedInstance === undefined && expectedCraftedRecipeId === undefined
      ? meta.vendorBuyback.find((s) => s.itemId === itemId)
      : undefined);
  // One Riftforged Band per character: a sold band cannot be bought back
  // while another band OR an unspent Rift Core is held (a player could
  // otherwise sell one, earn a Core, and buy the first back, holding a band
  // and a Core that forges a second).
  const secondBand =
    itemId === RIFTFORGED_BAND_ITEM_ID &&
    (playerHoldsQuestItem(ctx, meta, RIFTFORGED_BAND_ITEM_ID) ||
      playerHoldsQuestItem(ctx, meta, RIFT_CORE_ITEM_ID));
  if (!def || !slot || slot.count <= 0 || secondBand) {
    ctx.error(meta.entityId, 'That item is not available for buyback.');
    return;
  }
  if (p.dead) {
    ctx.error(meta.entityId, "You can't do that while dead.");
    return;
  }
  if (!vendorInRange(ctx, p)) {
    ctx.error(meta.entityId, 'There is no merchant nearby.');
    return;
  }
  if (meta.copper < def.sellValue) {
    ctx.error(meta.entityId, 'Not enough money.');
    return;
  }
  // A row's payload can top up an identical-payload stack that a plain add
  // model would reject as full (canGrantItemInstance mirrors the countFit
  // merge rule addStacked itself uses below, #2139-class gap): preflight the
  // regrant with the row's own instance instead of always checking room for
  // a generic plain copy.
  //
  // A MATERIAL row is planned first and committed only after every refusal:
  // the preflight must model the SAME single unit the regrant lands (a row
  // holding three descriptors would never match a one-unit fit check), and a
  // row that cannot give a unit reads as unavailable rather than half-spent.
  const rowIndex = meta.vendorBuyback.indexOf(slot);
  const withdrawal = planMaterialUnitWithdrawal(meta.vendorBuyback, itemId, rowIndex);
  if (isStackProvenanceItemId(itemId) && withdrawal === null) {
    ctx.error(meta.entityId, 'That item is not available for buyback.');
    return;
  }
  const unitSources = withdrawal?.unit.materialSources;
  const fits =
    countFit(
      meta.inventory,
      bagPools(meta.bags),
      itemId,
      1,
      withdrawal ? withdrawal.unit.instance : slot.instance,
      slot.craftedRecipeId,
      unitSources,
    ) >= 1;
  if (!fits) {
    bagsFullError(ctx, meta.entityId, itemId);
    return;
  }
  meta.copper -= def.sellValue;
  const instance = withdrawal ? withdrawal.unit.instance : slot.instance;
  const craftedRecipeId = slot.craftedRecipeId;
  if (withdrawal) {
    commitMaterialUnitWithdrawal(meta.vendorBuyback, withdrawal);
  } else {
    slot.count -= 1;
    if (slot.count <= 0) meta.vendorBuyback = meta.vendorBuyback.filter((s) => s !== slot);
  }
  // A row recorded with an instance payload (a masterwork/signed piece sold
  // unbound, #2207 sibling gap) re-grants that exact payload instead of a
  // generic plain copy; addStacked deep-clones it into the new/topped-up
  // inventory slot, so the buyback row's own copy is never aliased.
  addItemSilent(itemId, 1, meta, instance, craftedRecipeId, unitSources);
  // The silent add bypasses the inventory hub, so credit the discovery
  // ledger here (an acquisition like any other; the mark is idempotent), and
  // carry the SAME movement provenance the hub would have carried.
  //
  // Buyback is MOVEMENT (maintainer, 2026-08-08, superseding the phase file's
  // grant-path list), which buys two things. No obtain tally: sellItem credits
  // sellValue and this command charges the same sellValue back, so a
  // sell/buyback cycle is copper neutral and repeatable without limit, and
  // counting it would let one player inflate a relic's tally for free, the
  // same false reading the two-player trade ban exists to prevent. And no
  // fabricated first-find provenance, which is what the flag below is for.
  //
  // A buyback USUALLY cannot produce a first find, because a row gets into the
  // book through sellItem, which requires the player to have been holding the
  // item, and anything held has been through a grant or the join-time seed
  // (which sweeps vendorBuyback itself). But that is not a guarantee: guild
  // bank withdrawals move items through moveBetweenContainers and never touch
  // the discovery ledger, so an UNDISCOVERED relic can reach a player's bags,
  // and selling then buying it back would fire its first-ever discovery here.
  // Without the flag that first find would stamp whatever the live clear meter
  // happens to read, inventing provenance on a pure transfer path.
  //
  // Called as the deeds MODULE function rather than through ctx, which is the
  // Phase 10 pattern exactly: the module function carries the opts and the
  // SimContext seam stays opts-free.
  markItemDiscovered(ctx, meta, itemId, instance?.rolled?.quality, BUYBACK_MOVEMENT);
  ctx.onInventoryChangedForQuests(meta);
  ctx.emit({ type: 'vendor', action: 'buyback', itemId, pid: meta.entityId });
  ctx.emit({
    type: 'loot',
    text: `Bought back ${def.name} for ${formatMoney(def.sellValue)}.`,
    pid: meta.entityId,
  });
}

function addItemSilent(
  itemId: string,
  count: number,
  meta: PlayerMeta,
  instance?: ItemInstancePayload,
  craftedRecipeId?: string,
  // The silent regrant carries the exact composition the row gave up, so a
  // buyback puts back the units it took rather than minting unrecorded stock.
  materialSources?: MaterialComposition,
): void {
  addStacked(meta.inventory, itemId, count, instance, craftedRecipeId, materialSources);
}
