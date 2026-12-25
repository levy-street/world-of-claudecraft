// Putting a saved loadout's gear on (progression/talents.ts switchTalentLoadout,
// after the talents have committed). loadout_gear.ts decides which copy each slot
// wants; this module gets them all on through the ordinary equip command.
//
// ORDER IS THE HARD PART. A legal set can be refused piece by piece while the
// outgoing set is still half worn: two worn Masterwrought pieces block the first
// incoming one, a legendary blocks its own family in another slot, a two-hander
// displaces a hand into full bags. One pass in slot order therefore left some
// slots changed and some not. So a piece that cannot go on YET waits, and passes
// repeat while any of them moves something.
//
// What repeated passes alone cannot finish:
//   - a saved piece worn in ANOTHER slot (rings the other way round): the two slots
//     trade places, which needs no bag room;
//   - a worn piece the set does not want, blocking one it does: it comes off first.
//
// Slots are resolved against the LIVE bags immediately before each equip, never up
// front: an equip splices its stack out and shifts every higher index.
//
// Draws no rng.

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
import { resolveSavedSlot, type SavedGearSet, wornAsBagSlot } from '../loadout_gear';
import { GEAR_MATCH, gearMatch } from '../loadout_gear_match';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { ALL_EQUIP_SLOTS, type EquipSlot } from '../types';
import { refreshModsForEquipmentChange } from './talents';

const lookup = (id: string) => ITEMS[id];

function resolve(meta: PlayerMeta, set: SavedGearSet, slot: EquipSlot) {
  return resolveSavedSlot(set, slot, meta.inventory, meta.equipment, meta.equipmentInstance);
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
  const displaced = displacedSlotForEquip(
    def,
    slot,
    meta.equipment,
    lookup,
    meta.cls,
    meta.talents.spec,
  );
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
  const displaced = displacedSlotForEquip(
    ITEMS[itemId],
    slot,
    meta.equipment,
    lookup,
    meta.cls,
    meta.talents.spec,
  );
  const displacedId = displaced ? meta.equipment[displaced] : undefined;
  if (!displaced || !displacedId || !meta.equipment[slot]) return false;
  return !canReturnEquippedItemToBags(meta, displacedId, meta.equipmentInstance[displaced]);
}

/** Slots wearing something the set does not want there. */
function sparedSlots(meta: PlayerMeta, set: SavedGearSet, except: EquipSlot): EquipSlot[] {
  return ALL_EQUIP_SLOTS.filter(
    (other) =>
      other !== except &&
      meta.equipment[other] !== undefined &&
      (!set[other] || resolve(meta, set, other).kind !== 'worn'),
  );
}

/** The other slot wearing the copy `slot` wants, when that slot does not want it. */
function wornElsewhere(
  meta: PlayerMeta,
  set: SavedGearSet,
  slot: EquipSlot,
): EquipSlot | undefined {
  const want = set[slot];
  if (!want) return undefined;
  return sparedSlots(meta, set, slot).find(
    (other) =>
      gearMatch(
        want,
        wornAsBagSlot(meta.equipment[other] as string, meta.equipmentInstance[other]),
      ) > GEAR_MATCH.CHANGED,
  );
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

/**
 * Put a saved gear set on.
 *
 * Never fails the switch: talents have already committed and callers rely on that,
 * so a piece that cannot go on is reported and the rest still equip.
 */
export function applySavedGear(ctx: SimContext, meta: PlayerMeta, set: SavedGearSet): void {
  const pid = meta.entityId;
  const wanted = ALL_EQUIP_SLOTS.filter((slot) => set[slot] !== undefined);
  const settled = (slot: EquipSlot) => resolve(meta, set, slot).kind === 'worn';
  const wornBefore = new Set(wanted.filter(settled));

  /** One attempt at one slot: true when it changed something worn. */
  const attempt = (slot: EquipSlot): boolean => {
    const found = resolve(meta, set, slot);
    if (found.kind === 'worn') return false;
    if (found.kind === 'unavailable') {
      const other = wornElsewhere(meta, set, slot);
      return other !== undefined && tradeSlots(ctx, meta, slot, other);
    }
    const { itemId } = meta.inventory[found.bagIndex];
    if (
      !mayWear(ctx, meta, itemId, slot) ||
      refusedByWorn(meta, slot, found.bagIndex) ||
      lacksRoomForDisplaced(meta, slot, itemId)
    ) {
      return false;
    }
    equipItem(ctx, itemId, pid, slot, found.bagIndex);
    return settled(slot);
  };

  /** Nothing can move as things stand: take off ONE worn piece the set does not
   *  want where it is, if that lets a saved piece on. */
  const makeWay = (): boolean => {
    for (const slot of wanted) {
      const found = resolve(meta, set, slot);
      let blocker: EquipSlot | undefined;
      if (found.kind === 'unavailable') {
        const itemId = set[slot]?.itemId;
        if (itemId && mayWear(ctx, meta, itemId, slot)) blocker = wornElsewhere(meta, set, slot);
      } else if (found.kind === 'bag') {
        const { bagIndex } = found;
        if (!mayWear(ctx, meta, meta.inventory[bagIndex].itemId, slot)) continue;
        if (!refusedByWorn(meta, slot, bagIndex)) continue;
        blocker = sparedSlots(meta, set, slot).find(
          (other) => !refusedByWorn(meta, slot, bagIndex, other),
        );
      }
      if (!blocker) continue;
      const payload = meta.equipmentInstance[blocker];
      const wornId = meta.equipment[blocker] as string;
      if (!canReturnEquippedItemToBags(meta, wornId, payload)) continue;
      if (unequipItem(ctx, blocker, pid)) return true;
    }
    return false;
  };

  // Every productive step settles a slot or takes off an unwanted piece, so the
  // bound is generous; it only guarantees termination.
  for (let step = 0; step < ALL_EQUIP_SLOTS.length * 2; step++) {
    let moved = false;
    for (const slot of wanted) if (attempt(slot)) moved = true;
    // Re-read every slot: a two-hander can displace a hand that had settled.
    if (wanted.every(settled)) break;
    if (!moved && !makeWay()) break;
  }

  const counts = { notHeld: 0, copyGone: 0, takenByOtherSlot: 0, blocked: 0 };
  const missed: string[] = [];
  for (const slot of wanted) {
    const want = set[slot];
    if (!want) continue;
    const found = resolve(meta, set, slot);
    if (found.kind === 'worn') continue;
    if (found.kind === 'bag') {
      // Held but not wearable now. Run the real command once so the player gets its
      // specific refusal line.
      equipItem(ctx, meta.inventory[found.bagIndex].itemId, pid, slot, found.bagIndex);
      if (settled(slot)) continue;
      counts.blocked++;
    } else {
      // Every copy that would do is on, in another slot of this same set.
      const taken = ALL_EQUIP_SLOTS.some((other) => {
        const wornId = other === slot ? undefined : meta.equipment[other];
        if (!wornId) return false;
        const copy = wornAsBagSlot(wornId, meta.equipmentInstance[other]);
        return gearMatch(want, copy) > GEAR_MATCH.CHANGED;
      });
      if (taken && wornElsewhere(meta, set, slot)) counts.blocked++;
      else counts[taken ? 'takenByOtherSlot' : found.reason]++;
    }
    missed.push(want.itemId);
  }

  const worn = wanted.filter(settled);
  const alreadyWorn = worn.filter((slot) => wornBefore.has(slot)).length;
  ctx.emit({
    type: 'loadoutGearResult',
    pid,
    equipped: worn.length - alreadyWorn,
    alreadyWorn,
    ...counts,
    missed,
  });
}
