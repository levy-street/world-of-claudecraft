// Pure, host-agnostic view model for the vendor window.
//
// This is the pure-core half of the pure-core + thin-consumer split (root
// CLAUDE.md Conventions; reference unit_portrait.ts / stat_tooltip.ts). It owns
// the one thing the vendor window decides that is worth testing without a DOM:
// which rows are sellable goods and which buyback slots are still redeemable,
// and at what price. The DOM/i18n side lives in vendor_window.ts; rendering is
// driven entirely off the structure returned here.
//
// DOM-free and i18n-free so tests/vendor_view.test.ts can drive it directly.

import { stackSizeOf } from '../../../sim/bags';
import {
  type FactionVendorGate,
  resolveFactionVendorRowGate,
} from '../../../sim/content/faction_vendors';
import { resolveVendorRowGate, type VendorRowGate } from '../../../sim/content/vendor_row_gates';
import type { FactionId } from '../../../sim/factions';
import { junkSellableSlot } from '../../../sim/items';
import { type RidingTier, ridingTrainingFee } from '../../../sim/riding_training';
import type { InvSlot, ItemDef, ItemInstancePayload } from '../../../sim/types';
import { bulkBuyQuantity, vendorCountForced } from '../../../sim/vendor_buy_stack';
import { vendorStackSize } from '../../../sim/vendor_stack';
import { type VendorTokenPrice, vendorTokenPrice } from '../../../sim/vendor_token_price';
import { knownItemDef } from '../../known_item';

/** The vendor window's selected purchase multiple (the 1x/5x/10x/custom
 *  control row, phase 21): a fixed row-unit count, or 'custom' where a row
 *  click opens the countFit-capped amount prompt. Lives on Hud (it must
 *  survive the buy-driven rebuild) and is passed into the build so every
 *  row's disable state tracks the SELECTED multiple, not the 1x baseline. */
export type VendorMultiple = 1 | 5 | 10 | 'custom';

export const VENDOR_MULTIPLES: readonly VendorMultiple[] = [1, 5, 10, 'custom'];

export interface VendorGoodsRow {
  ridingRank?: 1 | 2;
  itemId: string;
  item: ItemDef;
  /** Server-matching price for one purchase. Either component may be zero. */
  price: VendorPrice;
  /** Units handed over per purchase: food/drink come in a stack, the rest are 1. */
  quantity: number;
  /** Advisory UI state only; the authoritative buy path rechecks both balances. */
  affordable: boolean;
  /** True when the row's tool carries a wield requirement the viewer has not
   *  met yet (content/vendor_row_gates.ts, the R22 advisory surface). PURELY
   *  advisory: the row still sells, and the buy path runs no proficiency
   *  check at all; enforcement lives at the harvest gate
   *  (professions/wield_gate.ts). The painter renders the requirement line
   *  so a buyer knows what the tool will ask of them before it swings. */
  requirementUnmet: boolean;
  /** The row's gate when it carries one, met or not, so the painter can name
   *  the requirement. Ids and numbers only; this core stays i18n-free. */
  requirement?: VendorRowGate;
  /** Faction standing requirement when the row carries one. */
  factionRequirement?: FactionVendorGate;
  /** Present when a bulk ("Buy Stack") purchase is offered for this row: as many
   *  units as the buyer can currently afford in one purchase, capped at the
   *  item's real bag stack size (bulkBuyQuantity, the same helper buyItem uses
   *  authoritatively, so this preview can never promise more than the server
   *  will grant). Undefined for a non-stacking item, a mount, or anything
   *  carrying an Honor price (Honor is a per-purchase cost, never
   *  stack-multiplied; see VendorPrice.honor). */
  bulkQuantity?: number;
  /** Advisory UI state for the bulk row only, checked against the bulk total
   *  rather than the ordinary row's price (see `affordable`): a bulk quantity
   *  is floor-affordable by construction, so a food/drink row whose ordinary
   *  5-unit price the player cannot afford can still offer a smaller,
   *  affordable bulk purchase. Undefined whenever `bulkQuantity` is. */
  bulkAffordable?: boolean;
  /** Present when a fixed multiple above 1 is selected AND the row takes a
   *  count (never on the Q23 force-1 rows: honor-priced, soulbound, mount,
   *  riding service, which keep their 1x baseline fields whatever the row
   *  selection). One click buys `count` row units for `copper` total; the
   *  painter disables the row on `affordable`, which tracks the SELECTED
   *  multiple. Advisory only, the buy path rechecks everything. */
  countBuy?: {
    count: number;
    copper: number;
    affordable: boolean;
  };
  /** True when 'custom' is selected and the row takes a count: a click opens
   *  the countFit-capped amount prompt instead of buying. The row keeps its
   *  1x affordability (the typed amount decides the rest). */
  customBuy?: boolean;
}

export interface VendorPrice {
  /** Total copper: the per-unit buyValue multiplied by vendor quantity. */
  copper: number;
  /** Honor is authored as a per-purchase price and is not stack-multiplied. */
  honor: number;
  /** Faction currency cost when the item is a faction vendor reward. */
  factionMarks?: {
    factionId: FactionId;
    amount: number;
  };
  /** Token cost (ItemDef.priceItem, a seasonal event's sweets): `count` copies of
   *  `itemId` from the bags, per purchase (sim/vendor_token_price.ts). */
  token?: VendorTokenPrice;
}

export interface VendorBalances {
  ridingTier?: RidingTier;
  copper: number;
  honor: number;
  /** The viewer's gathering counters, for the advisory row gate.
   *
   *  REQUIRED, deliberately. Defaulting it would be safe against the sim (an
   *  empty map locks rather than opens), but the failure it hides is worse than
   *  the one it prevents: forgetting to pass it shows every player a lock that
   *  is not real, and a capped gatherer silently loses the ability to buy the
   *  tool they earned, with nothing red anywhere. Required turns that into a
   *  compile error naming every call site. */
  gatheringProficiency: Readonly<Record<string, number>>;
  /** Persistent faction standing across allied factions. */
  factions?: Readonly<Record<FactionId, number>>;
  /** Persistent faction currency balances across allied factions. */
  factionCurrencies?: Readonly<Record<FactionId, number>>;
  /** Faction ID if the current vendor is an allied faction quartermaster. */
  vendorFactionId?: FactionId;
  /** The viewer's bags, for a token-priced row's advisory affordability. */
  inventory?: readonly InvSlot[];
}

export interface VendorBuybackRow {
  itemId: string;
  item: ItemDef;
  count: number;
  /** Copper the player pays to buy the item back (the vendor sell value). */
  price: number;
  /** Position of this row in the source vendorBuyback array: pass back to
   *  onBuyBack so the server redeems this exact row (see buyBackItem, #2398). */
  index: number;
  /** Present when this row carries a masterwork/signed payload the buyback
   *  will restore, so it can be told apart from a plain row of the same item. */
  instance?: ItemInstancePayload;
  /** Present when this row carries crafted provenance used by disenchant. */
  craftedRecipeId?: string;
}

export interface VendorView {
  goods: VendorGoodsRow[];
  buyback: VendorBuybackRow[];
  honorBalance: number;
  hasHonorGoods: boolean;
  /** Faction of the current vendor if it is an allied faction quartermaster. */
  vendorFactionId?: FactionId;
  /** Player's currency balance for this vendor's faction. */
  factionCurrencyBalance?: number;
  /** The selected control-row multiple this view was built for, so the
   *  painter renders the pressed state from the same source of truth. */
  multiple: VendorMultiple;
}

/** Copies of `itemId` across the given bag slots (0 without bags). */
function heldCount(inventory: readonly InvSlot[] | undefined, itemId: string): number {
  let n = 0;
  for (const slot of inventory ?? []) if (slot.itemId === itemId) n += slot.count;
  return n;
}

/**
 * Build the structured vendor view from raw inputs.
 *
 * Goods: a vendor item is offered only if it exists in the item table and has a
 * positive copper or Honor price (vendors never list a priceless item). Buyback:
 * a stored slot is redeemable only if the item still exists and the stack count
 * is positive.
 *
 * A row whose proficiency gate is unmet is still OFFERED, carrying `locked` and
 * its `requirement`: the two drop rules above are about rows that could never be
 * bought by anyone, while a gate is a row you cannot buy YET, and hiding those
 * would leave a player unable to learn that the next tool exists or what opens
 * it. Same reasoning as the trainer's locked recipes (train_view.ts) and the
 * delve shop's locked offers.
 */
export function buildVendorView(
  vendorItemIds: readonly string[],
  buybackSlots: readonly InvSlot[],
  items: Record<string, ItemDef>,
  balances: VendorBalances,
  multiple: VendorMultiple = 1,
): VendorView {
  const goods: VendorGoodsRow[] = [];
  for (const itemId of vendorItemIds) {
    const item = items[itemId];
    if (!item) continue;
    const ridingTier = balances.ridingTier ?? 0;
    if (item.teachesRiding && ridingTier === 2) continue;
    const quantity = vendorStackSize(item);
    const gate = resolveVendorRowGate(itemId, balances.gatheringProficiency);
    const factionGate = resolveFactionVendorRowGate(
      itemId,
      balances.factions,
      balances.vendorFactionId,
    );
    const rowFactionId = factionGate.requirement?.factionId ?? balances.vendorFactionId;
    const factionMarks =
      rowFactionId && factionGate.currencyCost
        ? {
            factionId: rowFactionId,
            amount: factionGate.currencyCost,
          }
        : undefined;
    const token = vendorTokenPrice(item);
    const price: VendorPrice = {
      copper: item.teachesRiding
        ? ridingTrainingFee(ridingTier)
        : Math.max(0, item.buyValue ?? 0) * quantity,
      honor: Math.max(0, Math.floor(item.priceHonor ?? 0)),
      ...(factionMarks ? { factionMarks } : {}),
      ...(token ? { token } : {}),
    };
    if (
      price.copper <= 0 &&
      price.honor <= 0 &&
      (!price.factionMarks || price.factionMarks.amount <= 0) &&
      !price.token
    ) {
      continue;
    }
    // Bulk eligibility mirrors buyItem's server-side gate exactly (items.ts):
    // plain copper price, no Honor component, never a mount (buying several
    // copies of the same reins would only waste gold), never soulbound (the
    // buy path collapses a bulk request on a soulbound row to a single
    // vendorStackSize purchase, so the preview must never promise more), and
    // the item must actually stack in the bags.
    const unitCopper = Math.max(0, item.buyValue ?? 0);
    const bulkEligible =
      item.kind !== 'mount' &&
      !item.soulbound &&
      price.honor <= 0 &&
      !price.factionMarks &&
      !price.token &&
      unitCopper > 0 &&
      stackSizeOf(item) > 1;
    const bulkQuantity = bulkEligible
      ? Math.max(1, bulkBuyQuantity(item, unitCopper, balances.copper))
      : undefined;
    // The count axis (phase 21): the sim leaf's force-1 predicate decides
    // eligibility so the control row can never promise a multiple the buy
    // path would collapse back to 1. Eligible rows at a fixed multiple carry
    // the whole-count total and an affordability that TRACKS the selection;
    // at 'custom' they only flag that a click opens the capped prompt.
    const countable = !vendorCountForced(item) && !price.factionMarks && !price.token;
    const countBuy =
      countable && multiple !== 'custom' && multiple > 1
        ? {
            count: multiple,
            copper: price.copper * multiple,
            affordable: balances.copper >= price.copper * multiple,
          }
        : undefined;
    const playerFactionMarks =
      factionMarks && balances.factionCurrencies
        ? (balances.factionCurrencies[factionMarks.factionId] ?? 0)
        : 0;
    const canAffordFaction = !factionMarks || playerFactionMarks >= factionMarks.amount;
    const canAffordToken = !token || heldCount(balances.inventory, token.itemId) >= token.count;
    goods.push({
      ...(item.teachesRiding ? { ridingRank: (ridingTier === 0 ? 1 : 2) as 1 | 2 } : {}),
      itemId,
      item,
      price,
      quantity,
      affordable:
        balances.copper >= price.copper &&
        balances.honor >= price.honor &&
        canAffordFaction &&
        canAffordToken,
      requirementUnmet: gate.locked || factionGate.locked,
      ...(gate.requirement ? { requirement: gate.requirement } : {}),
      ...(factionGate.requirement ? { factionRequirement: factionGate.requirement } : {}),
      ...(bulkQuantity !== undefined && {
        bulkQuantity,
        bulkAffordable: balances.copper >= unitCopper * bulkQuantity,
      }),
      ...(countBuy && { countBuy }),
      ...(countable && multiple === 'custom' && { customBuy: true }),
    });
  }
  const buyback: VendorBuybackRow[] = [];
  buybackSlots.forEach((slot, index) => {
    const item = items[slot.itemId];
    if (!item || slot.count <= 0) return;
    buyback.push({
      itemId: slot.itemId,
      item,
      count: slot.count,
      price: item.sellValue,
      index,
      ...(slot.instance && { instance: slot.instance }),
      ...(slot.craftedRecipeId === undefined ? {} : { craftedRecipeId: slot.craftedRecipeId }),
    });
  });
  const vendorFactionId = balances.vendorFactionId;
  const factionCurrencyBalance =
    vendorFactionId && balances.factionCurrencies
      ? (balances.factionCurrencies[vendorFactionId] ?? 0)
      : undefined;
  return {
    goods,
    buyback,
    honorBalance: Math.max(0, Math.floor(balances.honor)),
    hasHonorGoods: goods.some((row) => row.price.honor > 0),
    ...(vendorFactionId !== undefined ? { vendorFactionId } : {}),
    ...(factionCurrencyBalance !== undefined ? { factionCurrencyBalance } : {}),
    multiple,
  };
}

/**
 * The Sell Junk button's enablement and quote as ONE pure decision. The two
 * halves deliberately diverge on unknown-id slots (a bundle behind the
 * server, R34): the server resolves sell_all_junk against ITS OWN table, so
 * grays this bundle cannot classify still sell, and the button stays live
 * whenever such a slot exists, while the quoted total keeps counting only
 * what this bundle can price. A player holding ONLY unknown non-gray items
 * therefore sees a live button quoting zero that sells nothing, the accepted
 * cosmetic cost of never stranding real junk unsellable on a stale bundle.
 */
export function sellJunkButtonState(
  inventory: readonly InvSlot[],
  items: Readonly<Record<string, ItemDef>>,
): { enabled: boolean; proceeds: number } {
  const junk = inventory.filter((slot) => junkSellableSlot(items[slot.itemId], slot));
  const hasUnknownSlots = inventory.some((slot) => knownItemDef(items, slot.itemId) === undefined);
  return {
    enabled: junk.length > 0 || hasUnknownSlots,
    // junkSellableSlot only passes defs that carry a sell value, so the ?? 0
    // is unreachable belt-and-braces, never a quote change.
    proceeds: junk.reduce(
      (sum, slot) => sum + (items[slot.itemId]?.sellValue ?? 0) * slot.count,
      0,
    ),
  };
}
