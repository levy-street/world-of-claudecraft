// Gear sets on a saved loadout: capturing what is worn, and planning the swap back.
//
// A talent loadout already stores more than talents (`SavedLoadout` is
// `{name, alloc, bar}`), so a gear set is a third field rather than a new system.
// The motivating case is a player keeping a PvP set and a PvE set.
//
// WHY A PIN AND NOT A BAG INDEX. A copy selection on a live command is a bag
// index, valid for exactly one tick (src/sim/item_copy_ref.ts). A saved loadout
// outlives the session, so an index stored today points at something unrelated
// tomorrow. What survives is the copy's IDENTITY: `itemCopyPin` over the item id,
// the instance payload and the crafted provenance. The plan below resolves that
// identity back to an index at APPLY time, which is the only moment an index
// means anything.
//
// WHY THE PIN MATTERS AT ALL. Equipment is stored as bare item ids
// (`PlayerMeta.equipment`) with per-copy payloads in a parallel map
// (`equipmentInstance`). Two Furyforged Girdles, one enchanted for PvP and one
// plain, are the same id. Storing the id alone would re-equip whichever copy the
// legacy walk happened to pick, which is the exact defect #3162 closed. A gear
// set that re-benched your enchant on every swap would be worse than no feature.
//
// This module is PURE: it decides, it never mutates. `planGearSwap` returns what
// to equip, what is already correct, and what could not be found, and the caller
// performs the equips and owns the refusal. That split is what lets a Vitest drive
// the whole decision with plain arrays and no Sim.

import { itemCopyPin } from './item_copy_ref';
import { GEAR_MATCH, gearMatch } from './loadout_gear_match';
import { ALL_EQUIP_SLOTS, type EquipSlot, type InvSlot, type ItemInstancePayload } from './types';

/** One saved slot: which item, and which COPY of it. */
export interface SavedGearPiece {
  itemId: string;
  /** `itemCopyPin` of the copy that was worn. Empty for a plain piece carrying no
   *  payload, which is the common case and matches the pin of any plain copy. */
  pin: string;
}

/** The worn set a loadout captured, sparse by equip slot. */
export type SavedGearSet = Partial<Record<EquipSlot, SavedGearPiece>>;

/**
 * Capture the currently worn set.
 *
 * Takes the two authoritative maps rather than a PlayerMeta so this stays a pure
 * leaf: `equipment` is item ids by slot, `equipmentInstance` is the per-slot
 * payload of whichever piece carries one (sparse; a plain piece has no entry).
 */
/**
 * The WORN payload rendered in the BAG slot's shape, so both sides pin identically.
 *
 * This normalization is load-bearing, not tidiness. `equipmentPayloadFor` packs
 * `craftedRecipeId` INTO the worn payload, while `returnEquippedItemToBags` unpacks
 * it back out to the InvSlot's own field. `itemCopyPin` reads the two shapes
 * differently, so pinning the worn form directly meant a crafted piece could never
 * match itself once it was back in the bags: saved, unequipped, and then reported
 * gone with the exact copy sitting right there.
 */
export function wornAsBagSlot(itemId: string, payload: ItemInstancePayload | undefined): InvSlot {
  if (!payload) return { itemId, count: 1 };
  const { craftedRecipeId, ...rest } = payload as ItemInstancePayload & {
    craftedRecipeId?: string;
  };
  const instance = Object.keys(rest).length > 0 ? (rest as ItemInstancePayload) : undefined;
  return {
    itemId,
    count: 1,
    ...(instance ? { instance } : {}),
    ...(craftedRecipeId === undefined ? {} : { craftedRecipeId }),
  };
}

export function buildGearSet(
  equipment: Partial<Record<EquipSlot, string>>,
  equipmentInstance: Partial<Record<EquipSlot, ItemInstancePayload>> | undefined,
): SavedGearSet {
  const out: SavedGearSet = {};
  for (const key of Object.keys(equipment) as EquipSlot[]) {
    const itemId = equipment[key];
    if (typeof itemId !== 'string' || itemId === '') continue;
    // itemCopyPin is the SINGLE authority on both sides. No `instance ? ... : ''`
    // short-circuit: it made a crafted-but-unenchanted copy pin as the empty
    // string on one side and as a real fingerprint on the other.
    out[key] = { itemId, pin: itemCopyPin(wornAsBagSlot(itemId, equipmentInstance?.[key])) };
  }
  return out;
}

/**
 * Deep clone a SavedGearSet so callers (serialize, migration) can safely snapshot it.
 */
export function cloneGearSet(set: SavedGearSet): SavedGearSet {
  const out: SavedGearSet = {};
  for (const [slot, piece] of Object.entries(set) as [EquipSlot, SavedGearPiece | undefined][]) {
    if (piece && typeof piece.itemId === 'string' && piece.itemId !== '') {
      out[slot] = { itemId: piece.itemId, pin: typeof piece.pin === 'string' ? piece.pin : '' };
    }
  }
  return out;
}

/** One equip the caller should perform, with the bag index resolved NOW. */
export interface PlannedEquip {
  slot: EquipSlot;
  itemId: string;
  /** Index into the inventory array the plan was built against. Valid only for
   *  this tick, which is why it is produced here and never stored. */
  bagIndex: number;
}

/** A saved piece that could not be equipped, and why. */
export interface UnavailableEquip {
  slot: EquipSlot;
  itemId: string;
  /** `notHeld`: no copy of the id in the bags at all.
   *  `copyGone`: copies exist but none is the saved one (this one was sold,
   *  disenchanted, or traded, or several changed copies could each be it).
   *  `takenByOtherSlot`: the matching copy exists but an earlier slot in this same
   *  swap already claimed it. The honest case is a set saved with one ring in both
   *  ring slots, where the player simply owns one. Distinct from the other two on
   *  purpose: "you only have one of these" is a different message from "that copy
   *  is gone", and collapsing them would misinform the player. */
  reason: 'notHeld' | 'copyGone' | 'takenByOtherSlot';
}

export interface GearSwapPlan {
  /** Equips to perform, in slot order. */
  equips: PlannedEquip[];
  /** Slots already wearing the exact saved copy, so nothing to do. */
  alreadyWorn: EquipSlot[];
  /** Saved pieces that could not be found. */
  unavailable: UnavailableEquip[];
}

/** Where one saved slot stands against the worn gear and the bags. */
export type SlotResolution =
  | { kind: 'worn' }
  | { kind: 'bag'; bagIndex: number }
  | { kind: 'unavailable'; reason: UnavailableEquip['reason'] };

/**
 * Resolve ONE slot of `set`. The best grade wins (loadout_gear_match.ts), and the
 * worn copy wins a tie, so nothing is swapped for an equivalent.
 *
 * A CHANGED copy is used only when no better one exists, exactly one copy qualifies
 * across the bags and this slot, and no other saved slot has a better claim to it.
 */
export function resolveSavedSlot(
  set: SavedGearSet,
  slot: EquipSlot,
  inventory: readonly InvSlot[],
  equipment: Partial<Record<EquipSlot, string>>,
  equipmentInstance: Partial<Record<EquipSlot, ItemInstancePayload>> | undefined,
  claimed: ReadonlySet<number> = new Set(),
): SlotResolution {
  const want = set[slot];
  if (!want) return { kind: 'worn' };
  const others = (Object.keys(set) as EquipSlot[]).filter((other) => other !== slot);
  const spokenFor = (copy: InvSlot): boolean =>
    others.some((other) => {
      const piece = set[other];
      return piece !== undefined && gearMatch(piece, copy) > GEAR_MATCH.CHANGED;
    });

  const wornId = equipment[slot];
  const worn = wornId ? wornAsBagSlot(wornId, equipmentInstance?.[slot]) : undefined;
  const wornMatch = worn ? gearMatch(want, worn) : GEAR_MATCH.NONE;
  let changedCopies = worn && wornMatch === GEAR_MATCH.CHANGED && !spokenFor(worn) ? 1 : 0;
  const wornChanged = changedCopies === 1;

  let best: number = GEAR_MATCH.CHANGED;
  let bestIndex = -1;
  let changedIndex = -1;
  let sawId = false;
  let sawClaimedMatch = false;
  for (let i = 0; i < inventory.length; i++) {
    const copy = inventory[i];
    if (copy.itemId !== want.itemId || copy.count < 1) continue;
    // Counted BEFORE the claim check, so "held but taken" stays distinguishable
    // from "not held at all".
    sawId = true;
    const match = gearMatch(want, copy);
    if (match === GEAR_MATCH.NONE) continue;
    if (claimed.has(i)) {
      if (match > GEAR_MATCH.CHANGED) sawClaimedMatch = true;
      continue;
    }
    if (match === GEAR_MATCH.CHANGED) {
      if (spokenFor(copy)) continue;
      changedCopies += copy.count;
      changedIndex = i;
    } else if (match > best) {
      best = match;
      bestIndex = i;
    }
  }

  if (wornMatch > GEAR_MATCH.CHANGED && wornMatch >= best) return { kind: 'worn' };
  if (bestIndex >= 0) return { kind: 'bag', bagIndex: bestIndex };
  if (changedCopies === 1) {
    return wornChanged ? { kind: 'worn' } : { kind: 'bag', bagIndex: changedIndex };
  }
  const reason = sawClaimedMatch ? 'takenByOtherSlot' : sawId ? 'copyGone' : 'notHeld';
  return { kind: 'unavailable', reason };
}

/**
 * Decide what a swap to `set` would do against the bags and worn gear as they are
 * right now. Pure: nothing here changes state.
 *
 * Each slot goes through `resolveSavedSlot`: already worn, a bag copy to equip, or
 * unavailable with a reason. A saved ENCHANTED piece never settles for a plain copy
 * of the same id: equipping a piece carrying none of the expected stats, silently,
 * is the exact failure this feature exists to avoid.
 *
 * Each bag index is claimed at most once, so two ring slots saved from two copies
 * of one id cannot both resolve onto the same stack.
 *
 * This searches the BAGS only, so a piece worn in a DIFFERENT slot of the set reads
 * as unavailable here. The live apply (progression/loadout_gear_apply.ts) resolves
 * one slot at a time and moves such pieces between slots itself.
 */
export function planGearSwap(
  set: SavedGearSet,
  inventory: readonly InvSlot[],
  equipment: Partial<Record<EquipSlot, string>>,
  equipmentInstance: Partial<Record<EquipSlot, ItemInstancePayload>> | undefined,
): GearSwapPlan {
  const equips: PlannedEquip[] = [];
  const alreadyWorn: EquipSlot[] = [];
  const unavailable: UnavailableEquip[] = [];
  const claimed = new Set<number>();

  // Ordered by ALL_EQUIP_SLOTS rather than alphabetically. Both are deterministic
  // (which is what the sim requires), but the canonical order matches the rest of
  // the equipment surface.
  for (const slot of ALL_EQUIP_SLOTS) {
    const want = set[slot];
    if (!want) continue;
    const found = resolveSavedSlot(set, slot, inventory, equipment, equipmentInstance, claimed);
    if (found.kind === 'worn') alreadyWorn.push(slot);
    else if (found.kind === 'bag') {
      claimed.add(found.bagIndex);
      equips.push({ slot, itemId: want.itemId, bagIndex: found.bagIndex });
    } else unavailable.push({ slot, itemId: want.itemId, reason: found.reason });
  }

  return { equips, alreadyWorn, unavailable };
}
