// Putting a saved loadout's gear on (progression/talents.ts switchTalentLoadout,
// after the talents have committed). loadout_gear.ts decides which copy each slot
// wants; this module gets them all on through the ordinary equip command.
//
// ORDER IS THE HARD PART. A legal set can be refused piece by piece while the
// outgoing set is still half worn: two worn Masterwrought pieces block the first
// incoming one, a legendary blocks its own family in another slot, a two-hander
// displaces a hand into full bags. One pass in slot order therefore left some
// slots changed and some not. So a piece that cannot go on YET waits while
// the others go first.
//
// What waiting alone cannot finish:
//   - a saved piece worn in ANOTHER slot (rings the other way round): the two slots
//     trade places, which needs no bag room;
//   - a worn piece the set does not want, blocking one it does: it comes off first.
//
// A step never undoes a slot that already wears its saved piece. Two saved hands that
// cannot coexist (a build saved again under a spec that turns the weapon into a
// two-hander keeps its older gear) would otherwise displace each other forever.
//
// planGearSwap is asked again after EVERY change: an equip splices its stack out and
// shifts every higher bag index.
//
// Draws no rng.

import { bagsFullError } from '../bags';
import { ITEMS } from '../data';
import { recalcPlayerStats } from '../entity';
import {
  canEquipItemInSlot,
  displacedSlotForEquip,
  effectiveQuality,
  masterwroughtConflictSlot,
  uniqueEquipConflictSlot,
} from '../equipment_rules';
import { meetsLevelRequirement } from '../item_level_req';
import { canReturnEquippedItemToBags, equipItem, unequipItem } from '../items';
import { type GearSwapPlan, planGearSwap, type SavedGearSet, wornAsBagSlot } from '../loadout_gear';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { ALL_EQUIP_SLOTS, type EquipSlot } from '../types';
import { refreshModsForEquipmentChange } from './talents';

const lookup = (id: string) => ITEMS[id];

function planFor(meta: PlayerMeta, set: SavedGearSet): GearSwapPlan {
  return planGearSwap(set, meta.inventory, meta.equipment, meta.equipmentInstance);
}

/** The other hand an equip into `slot` would push off, if any. */
function displacedBy(meta: PlayerMeta, slot: EquipSlot, itemId: string): EquipSlot | null {
  const def = ITEMS[itemId];
  if (!def) return null;
  return displacedSlotForEquip(def, slot, meta.equipment, lookup, meta.cls, meta.talents.spec);
}

/** The class, spec and level rules, which no reordering can satisfy. */
function mayWear(ctx: SimContext, meta: PlayerMeta, itemId: string, slot: EquipSlot): boolean {
  const def = ITEMS[itemId];
  const level = ctx.entities.get(meta.entityId)?.level ?? 0;
  return (
    def !== undefined &&
    canEquipItemInSlot(meta.cls, def, slot, meta.talents.spec) &&
    meetsLevelRequirement(level, def)
  );
}

/** Would equipItem refuse this bag copy because of what is worn right now? Asks the
 *  same rules with the same ignored slots. `without` imagines one more slot empty. */
function refusedByWorn(
  meta: PlayerMeta,
  slot: EquipSlot,
  bagIndex: number,
  without?: EquipSlot,
): boolean {
  const copy = meta.inventory[bagIndex];
  const def = ITEMS[copy.itemId];
  if (!def) return true;
  const displaced = displacedBy(meta, slot, copy.itemId);
  const ignore = [slot, ...(displaced ? [displaced] : []), ...(without ? [without] : [])];
  return (
    uniqueEquipConflictSlot(
      def,
      meta.equipment,
      lookup,
      ignore,
      meta.equipmentInstance,
      copy.instance,
    ) !== null ||
    masterwroughtConflictSlot(
      def,
      meta.equipment,
      lookup,
      ignore,
      meta.equipmentInstance,
      effectiveQuality(def, copy.instance),
    ) !== null
  );
}

/** Would the hand this equip displaces have nowhere to go? */
function lacksRoomForDisplaced(meta: PlayerMeta, slot: EquipSlot, itemId: string): boolean {
  const displaced = displacedBy(meta, slot, itemId);
  const displacedId = displaced ? meta.equipment[displaced] : undefined;
  if (!displaced || !displacedId || !meta.equipment[slot]) return false;
  return !canReturnEquippedItemToBags(meta, displacedId, meta.equipmentInstance[displaced]);
}

/** Trade the worn pieces of two slots in place. False when either piece may not go
 *  in the other slot. The worn pieces are the same afterwards, so no worn-count rule
 *  can be broken by it. */
function tradeSlots(ctx: SimContext, meta: PlayerMeta, slot: EquipSlot, other: EquipSlot): boolean {
  const incoming = meta.equipment[other];
  const outgoing = meta.equipment[slot];
  if (!incoming || !mayWear(ctx, meta, incoming, slot)) return false;
  if (outgoing && !mayWear(ctx, meta, outgoing, other)) return false;
  const incomingInstance = meta.equipmentInstance[other];
  const outgoingInstance = meta.equipmentInstance[slot];

  meta.equipment[slot] = incoming;
  if (incomingInstance) meta.equipmentInstance[slot] = incomingInstance;
  else delete meta.equipmentInstance[slot];
  if (outgoing) meta.equipment[other] = outgoing;
  else delete meta.equipment[other];
  if (outgoing && outgoingInstance) meta.equipmentInstance[other] = outgoingInstance;
  else delete meta.equipmentInstance[other];

  ctx.markDeedsDirty(meta.entityId);
  refreshModsForEquipmentChange(ctx, meta);
  const p = ctx.entities.get(meta.entityId);
  if (p)
    recalcPlayerStats(p, meta.cls, meta.equipment, ctx.playerMods(meta), meta.equipmentInstance);
  return true;
}

/** Worn pieces that may come off for a blocked one, least missed first: slots the set
 *  leaves out before slots whose saved piece is still to come or gone, hands last. */
function spareSlots(meta: PlayerMeta, set: SavedGearSet, plan: GearSwapPlan): EquipSlot[] {
  const cost = (slot: EquipSlot) =>
    (set[slot] ? 1 : 0) + (slot === 'mainhand' || slot === 'offhand' ? 2 : 0);
  return ALL_EQUIP_SLOTS.filter(
    (slot) => meta.equipment[slot] !== undefined && !plan.alreadyWorn.includes(slot),
  ).sort((a, b) => cost(a) - cost(b));
}

/**
 * Put a saved gear set on.
 *
 * Never fails the switch: talents have already committed and callers rely on that,
 * so a piece that cannot go on is reported and the rest still equip.
 */
export function applySavedGear(ctx: SimContext, meta: PlayerMeta, set: SavedGearSet): void {
  const pid = meta.entityId;
  const wornBefore = new Set(planFor(meta, set).alreadyWorn);

  /** The rules no other step of this swap can lift for the piece. */
  const canEverGoOn = (plan: GearSwapPlan, slot: EquipSlot, itemId: string): boolean => {
    const displaced = displacedBy(meta, slot, itemId);
    if (displaced && plan.alreadyWorn.includes(displaced)) return false;
    return mayWear(ctx, meta, itemId, slot);
  };

  /** Settle the first slot that can settle as things stand. */
  const settleOne = (plan: GearSwapPlan): boolean => {
    for (const { slot, itemId, from } of plan.moves) {
      if (canEverGoOn(plan, slot, itemId) && tradeSlots(ctx, meta, slot, from)) return true;
    }
    for (const { slot, itemId, bagIndex } of plan.equips) {
      if (!canEverGoOn(plan, slot, itemId)) continue;
      if (refusedByWorn(meta, slot, bagIndex) || lacksRoomForDisplaced(meta, slot, itemId)) {
        continue;
      }
      const copy = meta.inventory[bagIndex];
      const { count } = copy;
      equipItem(ctx, itemId, pid, slot, bagIndex);
      // Any change makes this plan's bag indices stale, so the caller plans again.
      if (meta.inventory[bagIndex] !== copy || copy.count !== count) return true;
    }
    return false;
  };

  /** Would taking `blocker` off leave bag room for it, and then for the hand that the
   *  piece going into `slot` displaces? */
  const roomToMakeWay = (blocker: EquipSlot, slot: EquipSlot, itemId: string): boolean => {
    const wornId = meta.equipment[blocker];
    if (!wornId) return false;
    const payload = meta.equipmentInstance[blocker];
    if (!canReturnEquippedItemToBags(meta, wornId, payload)) return false;
    const after = { ...meta, inventory: [...meta.inventory, wornAsBagSlot(wornId, payload)] };
    return !lacksRoomForDisplaced(after, slot, itemId);
  };

  /** Nothing can settle as things stand: take off ONE worn piece the set does not
   *  want where it is, if that lets a saved piece on. */
  const makeWay = (plan: GearSwapPlan): boolean => {
    for (const { slot, itemId, from } of plan.moves) {
      if (!canEverGoOn(plan, slot, itemId) || !roomToMakeWay(from, slot, itemId)) continue;
      if (unequipItem(ctx, from, pid)) return true;
    }
    for (const { slot, itemId, bagIndex } of plan.equips) {
      if (!canEverGoOn(plan, slot, itemId) || !refusedByWorn(meta, slot, bagIndex)) continue;
      const blocker = spareSlots(meta, set, plan).find(
        (other) =>
          other !== slot &&
          !refusedByWorn(meta, slot, bagIndex, other) &&
          roomToMakeWay(other, slot, itemId),
      );
      if (blocker && unequipItem(ctx, blocker, pid)) return true;
    }
    return false;
  };

  // Every step settles a slot or takes off an unwanted piece, and neither is ever
  // undone, so this ends by itself. The bound only makes that unconditional.
  let plan = planFor(meta, set);
  for (let step = 0; step < ALL_EQUIP_SLOTS.length * 2; step++) {
    if (!settleOne(plan) && !makeWay(plan)) break;
    plan = planFor(meta, set);
  }

  // Held but not wearable now: give the specific reason, once per piece.
  for (const { slot, itemId, bagIndex } of plan.equips) {
    const displaced = displacedBy(meta, slot, itemId);
    if (displaced && plan.alreadyWorn.includes(displaced)) {
      ctx.error(pid, 'You cannot equip that.');
    } else {
      equipItem(ctx, itemId, pid, slot, bagIndex); // Refuses, and says why.
    }
  }
  for (const { slot, itemId } of plan.moves) {
    if (canEverGoOn(plan, slot, itemId)) bagsFullError(ctx, pid);
    else ctx.error(pid, 'You cannot equip that.');
  }

  const counts = { notHeld: 0, copyGone: 0, takenByOtherSlot: 0 };
  for (const { reason } of plan.unavailable) counts[reason]++;
  const missing = new Set(
    [...plan.equips, ...plan.moves, ...plan.unavailable].map(({ slot }) => slot),
  );
  const alreadyWorn = plan.alreadyWorn.filter((slot) => wornBefore.has(slot)).length;
  ctx.emit({
    type: 'loadoutGearResult',
    pid,
    equipped: plan.alreadyWorn.length - alreadyWorn,
    alreadyWorn,
    ...counts,
    blocked: plan.equips.length + plan.moves.length,
    missed: ALL_EQUIP_SLOTS.filter((slot) => missing.has(slot)).map(
      (slot) => set[slot]?.itemId ?? '',
    ),
  });
}
