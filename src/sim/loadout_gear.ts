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
// to equip, what to move between slots, what is already correct, and what could not
// be found, and the caller performs the changes and owns the refusal. That split is what lets a Vitest drive
// the whole decision with plain arrays and no Sim.

import { itemCopyPin } from './item_copy_ref';
import { copyLikeness, GEAR_MATCH, gearMatch } from './loadout_gear_match';
import { ALL_EQUIP_SLOTS, type EquipSlot, type InvSlot, type ItemInstancePayload } from './types';

/** One saved slot: which item, and which COPY of it. */
export interface SavedGearPiece {
  itemId: string;
  /** `itemCopyPin` of the copy that was worn, a plain one included. An empty pin (a
   *  damaged save) matches nothing. */
  pin: string;
  /** The copy's tracked guid (epic and legendary copies carry one, see
   *  ItemInstancePayload.guid), when it had one. A guid never changes for the life
   *  of the copy, while the pin does whenever an enchant or seal lands on it.
   *  OMITTED for an untracked copy, and on sets saved before this field existed
   *  (their pin still holds the guid, see savedGuid in loadout_gear_match.ts). */
  guid?: string;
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
    const worn = wornAsBagSlot(itemId, equipmentInstance?.[key]);
    const guid = worn.instance?.guid;
    out[key] = { itemId, pin: itemCopyPin(worn), ...(guid ? { guid } : {}) };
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
      out[slot] = {
        itemId: piece.itemId,
        pin: typeof piece.pin === 'string' ? piece.pin : '',
        ...(typeof piece.guid === 'string' && piece.guid !== '' ? { guid: piece.guid } : {}),
      };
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

/** A saved piece that is worn already, in another slot. */
export interface PlannedMove {
  slot: EquipSlot;
  itemId: string;
  from: EquipSlot;
}

/** A saved piece that could not be found, and why. */
export interface UnavailableEquip {
  slot: EquipSlot;
  itemId: string;
  /** `notHeld`: no copy of the id in the bags or worn.
   *  `copyGone`: copies exist but none is the saved one (this one was sold,
   *  disenchanted, or traded, or more changed copies qualify than slots want them).
   *  `takenByOtherSlot`: a copy that would do exists but another slot of this set
   *  has it. The honest case is a set saved with one ring in both ring slots, where
   *  the player simply owns one. Distinct from the other two on purpose: "you only
   *  have one of these" is a different message from "that copy is gone", and
   *  collapsing them would misinform the player. */
  reason: 'notHeld' | 'copyGone' | 'takenByOtherSlot';
}

export interface GearSwapPlan {
  /** Pieces to equip from the bags, in slot order. */
  equips: PlannedEquip[];
  /** Pieces to move over from another worn slot, in slot order. */
  moves: PlannedMove[];
  /** Slots already wearing their saved piece, so nothing to do. */
  alreadyWorn: EquipSlot[];
  /** Saved pieces that could not be found. */
  unavailable: UnavailableEquip[];
}

/** One held copy (or bag stack) of a wanted item, and how many units are free. */
interface HeldCopy {
  copy: InvSlot;
  free: number;
  worn?: EquipSlot;
  bagIndex?: number;
}

/**
 * Decide what a swap to `set` would do against the bags and worn gear as they are
 * right now. Pure: nothing here changes state.
 *
 * Every copy the player has, worn or bagged, is assigned to at most one saved slot,
 * best grade first (loadout_gear_match.ts). At equal grade a slot keeps what it
 * wears, then takes from the bags, then from another worn slot. Judging all slots
 * together is what keeps two rings of one id apart: a copy one slot has a better
 * claim to is never offered to the other.
 *
 * A CHANGED copy is a guess, so those are dealt out last. A slot keeps the one it
 * wears (most likely enchanted right there), and the rest are used only when there is
 * no real choice: every candidate is alike, or there is a slot for each. A saved
 * enchanted piece never settles for a plain or differently enchanted copy: equipping
 * a piece without the expected stats, silently, is the exact failure this feature
 * exists to avoid.
 */
export function planGearSwap(
  set: SavedGearSet,
  inventory: readonly InvSlot[],
  equipment: Partial<Record<EquipSlot, string>>,
  equipmentInstance: Partial<Record<EquipSlot, ItemInstancePayload>> | undefined,
): GearSwapPlan {
  // ALL_EQUIP_SLOTS order rather than key order: deterministic, and it matches the
  // rest of the equipment surface.
  const wanted = ALL_EQUIP_SLOTS.filter((slot) => set[slot] !== undefined);
  const piece = (slot: EquipSlot) => set[slot] as SavedGearPiece;
  const ids = new Set(wanted.map((slot) => piece(slot).itemId));

  const held: HeldCopy[] = [];
  inventory.forEach((copy, bagIndex) => {
    if (ids.has(copy.itemId) && copy.count >= 1) held.push({ copy, free: copy.count, bagIndex });
  });
  for (const worn of ALL_EQUIP_SLOTS) {
    const itemId = equipment[worn];
    if (itemId && ids.has(itemId)) {
      held.push({ copy: wornAsBagSlot(itemId, equipmentInstance?.[worn]), free: 1, worn });
    }
  }

  const grades = new Map(
    wanted.map((slot) => [slot, held.map((h) => gearMatch(piece(slot), h.copy))]),
  );
  const candidates = (slot: EquipSlot, grade: number): HeldCopy[] =>
    held.filter((h, i) => h.free > 0 && grades.get(slot)?.[i] === grade);
  const assigned = new Map<EquipSlot, HeldCopy>();
  const open = () => wanted.filter((slot) => !assigned.has(slot));
  const assign = (slot: EquipSlot, h: HeldCopy | undefined): void => {
    if (!h) return;
    h.free--;
    assigned.set(slot, h);
  };

  for (const grade of [GEAR_MATCH.EXACT, GEAR_MATCH.TRACKED, GEAR_MATCH.SAME]) {
    for (const slot of open()) {
      assign(
        slot,
        candidates(slot, grade).find((h) => h.worn === slot),
      );
    }
    for (const slot of open()) assign(slot, candidates(slot, grade)[0]);
  }

  const changed = (slot: EquipSlot) => candidates(slot, GEAR_MATCH.CHANGED);
  for (const slot of open()) {
    assign(
      slot,
      changed(slot).find((h) => h.worn === slot),
    );
  }
  for (const itemId of ids) {
    // The slot with the fewest options picks first, so it is not left without one.
    const slots = open()
      .filter((slot) => piece(slot).itemId === itemId && changed(slot).length > 0)
      .sort((a, b) => changed(a).length - changed(b).length);
    const choices = new Set(slots.flatMap(changed));
    const units = [...choices].reduce((sum, h) => sum + h.free, 0);
    const alike = new Set([...choices].map((h) => copyLikeness(h.copy))).size <= 1;
    if (!alike && units > slots.length) continue;
    for (const slot of slots) assign(slot, changed(slot)[0]);
  }

  const plan: GearSwapPlan = { equips: [], moves: [], alreadyWorn: [], unavailable: [] };
  for (const slot of wanted) {
    const { itemId } = piece(slot);
    const found = assigned.get(slot);
    if (found?.bagIndex !== undefined) {
      plan.equips.push({ slot, itemId, bagIndex: found.bagIndex });
    } else if (found?.worn === slot) {
      plan.alreadyWorn.push(slot);
    } else if (found?.worn) {
      plan.moves.push({ slot, itemId, from: found.worn });
    } else {
      const fits = held.filter(
        (_, i) => (grades.get(slot)?.[i] ?? GEAR_MATCH.NONE) > GEAR_MATCH.NONE,
      );
      // A free one left over means the choice was in doubt, not that a copy is lacking.
      const taken = fits.length > 0 && fits.every((h) => h.free < 1);
      const any = held.some((h) => h.copy.itemId === itemId);
      const reason = taken ? 'takenByOtherSlot' : any ? 'copyGone' : 'notHeld';
      plan.unavailable.push({ slot, itemId, reason });
    }
  }
  return plan;
}
