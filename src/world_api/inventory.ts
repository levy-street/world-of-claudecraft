import type { PlayerEquipmentInstances } from '../sim/entity';
import type { NamedSlotTarget } from '../sim/item_copy_ref';
import type { MaterialComposition } from '../sim/material_sources';
import type { MaterialStackSelection } from '../sim/material_stack_selection';
import type { RiftForgeResult } from '../sim/rift/progression';
import type { RiftBandForgeRequest, RiftBandForgeResult } from '../sim/rift/riftforged_forge_types';
import type { EquipSlot, InvSlot, ItemInstancePayload, ItemUseTarget } from '../sim/types';
import type { VendorBuyOptions } from '../sim/vendor_buy_stack';

/** The forge pair's host-dependent answer: the offline Sim's synchronous
 *  RiftForgeResult, or ClientWorld's awaited commandOutcome ack. */
export type RiftForgeOutcome = RiftForgeResult | Promise<boolean>;

export interface IWorldInventory {
  claimMembershipArmour(): void;
  inventory: InvSlot[];
  // The 4 equippable bag sockets (kind:'bag' item ids, null = empty socket).
  bags: (string | null)[];
  // Total pooled slot budget, both pools summed: the implicit 16-slot backpack
  // plus every equipped bag's bagSlots (see src/sim/bags.ts). Used slots is
  // inventory.length. Deliberately the TOTAL, not a fit answer: the bag grid
  // and the used/total readout span both pools, while fit questions go through
  // the PoolCapacity-taking gates (src/sim/bag_pools.ts).
  bagCapacity: number;
  vendorBuyback: InvSlot[];
  equipment: Partial<Record<EquipSlot, string>>;
  equipmentInstances: PlayerEquipmentInstances;
  copper: number;
  equipItem(itemId: string, target?: { slotIndex: number }): void;
  /** Reorder the bags: move the stack at inventory index `from` onto the bag cell at
   *  `to` (a swap when that cell holds a stack, a move to the end when it is free
   *  space). The order is the inventory array itself, persisted with the character. */
  moveInventoryItem(from: number, to: number): void;
  /** One-shot bag clean-up (the classic sort button): consolidate partial
   *  stacks and restamp every stack's persisted cell hint into the canonical
   *  ladder (gear, consumables, tools, materials with fine grades beside
   *  their base, quest, gray trash last). Authoritative like every inventory
   *  command; deterministic, so both hosts land the identical grid
   *  (src/sim/inventory_sort.ts). */
  sortInventory(): void;
  /** Owner grouping only. The captured target and any exact source quantities
   * are revalidated against the authoritative inventory before changing it. */
  separateMaterialStack(
    itemId: string,
    target: MaterialStackSelection,
    selectedSources?: MaterialComposition,
  ): void;
  combineMaterialStacks(itemId: string, target: MaterialStackSelection): void;
  /** Equip into the exact slot the player aimed at (a paperdoll drop target),
   *  instead of letting the sim's resolver pick (a ring dropped on the second
   *  finger lands there even while the first is free). The sim re-validates the
   *  slot against the item, so an illegal pairing is refused, never coerced. */
  equipItemToSlot(itemId: string, slot: EquipSlot, target?: { slotIndex: number }): void;
  unequipItem(slot: EquipSlot): void;
  /** Equip a bag item into a socket (first empty when omitted; swaps in place). */
  equipBag(itemId: string, socket?: number, target?: { slotIndex: number }): void;
  /** Return the bag in `socket` to the inventory (refused when items would not fit). */
  unequipBag(socket: number): void;
  /** `target.inkMap` names the treasure map a Cartographer's Ink redraws (the
   *  picker's choice); without it the ink redraws the read map, as before. */
  useItem(itemId: string, target?: ItemUseTarget): void;
  /** `target.anchor` is the OPTIONAL ordinal-plus-count description of the copy
   *  the player clicked (src/sim/item_copy_anchor.ts). The slot index alone
   *  proves only that the cell still holds this ITEM; the anchor proves it
   *  still holds this COPY, which is the case a lagging mirror actually breaks
   *  (a splice moves every slot down one and the index lands on the id-mate
   *  beside the piece the player picked). Server-revalidated: the sim
   *  re-derives the anchor against its OWN bags and refuses a mismatch with the
   *  existing not-held answer. Omit it and the command behaves exactly as it
   *  always has, which is what keeps an older client working. */
  discardItem(itemId: string, count?: number, target?: NamedSlotTarget): void;
  /** Lock or unlock the ONE bag copy at `target.slotIndex` (issue 3042): a
   *  locked copy refuses salvage, profession-craft reagent consumption, and
   *  vendor sell (single and bulk) until unlocked again. Always targets a
   *  specific slot (mutate-in-place, item_copy_ref.ts selectedInventorySlot),
   *  never an id-only bulk toggle. */
  setItemLocked(itemId: string, locked: boolean, target: NamedSlotTarget): void;
  // The request rides an options bag (VendorBuyOptions, phase 21): `bulk`
  // requests as many units as the buyer can currently afford in one purchase,
  // capped at the item's bag stack size (VendorGoodsRow.bulkQuantity previews
  // the count); `count` buys that many row units atomically, refuse-whole on
  // any shortfall. The server re-derives and validates every quantity
  // (vendor_buy_stack.ts), never trusting the client's math; the client sends
  // at most one of the two fields. An empty/omitted bag buys the ordinary
  // single unit (or the food/drink staple stack), byte-identical to today.
  buyItem(npcId: number, itemId: string, opts?: VendorBuyOptions): void;
  sellItem(itemId: string, count?: number, target?: NamedSlotTarget): void;
  // Sell every gray (poor-quality) item in the bags at once while a vendor is open.
  // Quest items and anything flagged noVendorSell are left untouched.
  sellAllJunk(): void;
  // `index` addresses the exact row in vendorBuyback the player clicked
  // (VendorView.buyback[].index); rows can share an itemId with different
  // instance payloads, so the index disambiguates which copy comes back.
  // `instance` is that same row's payload as last seen by the client
  // (VendorView.buyback[].instance): the server only honors the index when
  // the row still carries this exact payload, so a stale index that now
  // points at a different same-itemId row cannot redeem the wrong copy (#2398).
  buyBackItem(
    itemId: string,
    index?: number,
    instance?: ItemInstancePayload,
    craftedRecipeId?: string,
  ): void;
  /** The Rift Forge pair (src/sim/rift/progression.ts): an essence upgrade
   *  raises the copy's item level by one; a gem socket adds (or, on a full
   *  band, replaces the oldest) rating line. The offline Sim answers
   *  synchronously with the sim's RiftForgeResult; ClientWorld answers the
   *  commandOutcome ack (false on a closed or refused forge). Either way the
   *  riftForgeResult event carries the reason; a caller only needs the outcome
   *  to know whether to re-read the ring or show the refusal. The retired
   *  forge enchant (`rift_enchant_item`) has no member: the wire token survives
   *  as a dispatch-only tombstone because the vocabulary is append-only. */
  upgradeRiftItem(itemId: string, target?: { slotIndex: number }): RiftForgeOutcome;
  socketRiftGem(itemId: string, gemId: string, target?: { slotIndex: number }): RiftForgeOutcome;
  /** The Riftforged Band Forge (src/sim/rift/riftforged_forge.ts): forge,
   *  gem insert / remove, rank-up, transmute and pattern purchase. The offline
   *  Sim answers synchronously; ClientWorld answers the commandOutcome ack.
   *  The riftBandForgeResult event carries the reason either way. */
  riftBandForge(req: RiftBandForgeRequest): RiftBandForgeResult | Promise<boolean>;
  /** Milliseconds left before the bind-on-pickup party trade deadline
   *  `untilMs` (an ItemInstancePayload.partyTrade.untilMs value), clamped to
   *  zero. Host-aware on purpose: `untilMs` is stamped from the sim's
   *  lockout clock (real epoch ms on the live server, tick-derived ms
   *  offline), so only the world knows which "now" it compares against; a
   *  raw Date.now() subtraction would be wrong offline. Fresh per call, like
   *  raidLockouts(), so the tooltip countdown ticks without a snapshot. */
  partyTradeMsRemaining(untilMs: number): number;
}
