// Saved sets: save, apply, rename and delete the player's class setups.
//
// A set (SavedLoadout, src/sim/content/talents.ts) is talents + spec, the worn
// gear, the action-bar arrangement, and the pet stance. This module owns every
// SERVER-AUTHORITATIVE half: the record, the talent commit, the gear swap, and the
// pet stance. The action bar is client presentation state (src/world_api/
// action_bar.ts), so it rides the record and is installed client-side once the
// apply is confirmed (Hud's set-apply path), exactly as the bar always was.
//
// Moved out of progression/talents.ts, which keeps the talent commit itself
// (commitTalentAllocation) and is imported here.
//
// `src/sim`-pure: no DOM/Three/render/ui/game/net imports, no Math.random/Date.now.

import { cleanSetBar, cleanSetName, sanitizeSetLayout, setNameKey } from '../class_set_record';
import {
  cloneAllocation,
  MAX_LOADOUTS,
  type SavedLoadout,
  type SavedSetPet,
  type TalentAllocation,
} from '../content/talents';
import { ITEMS } from '../data';
import {
  displacedSlotForEquip,
  equipCandidateInstance,
  equipCandidateQuality,
  masterwroughtConflictSlot,
  uniqueEquipConflictSlot,
} from '../equipment_rules';
import { itemCopyPin } from '../item_copy_ref';
import { equipItem as equipItemImpl } from '../items';
import { buildGearSet, planGearSwap, type SavedGearSet, wornAsBagSlot } from '../loadout_gear';
import {
  petCommandBlockedByControl,
  petOf,
  setPetAutoSpecial,
  setPetAutoTaunt,
  setPetAutoWaterJet,
  setPetMode,
} from '../pet/pet_commands';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { ALL_EQUIP_SLOTS, type EquipSlot } from '../types';
import { commitTalentAllocation, markTalentSnapshotDirty } from './talents';

/** What a save asks for. Every field but `name` is optional so an older client's
 *  talent-only save (no layout, no gear) still lands as before. */
export interface SaveSetRequest {
  name: string;
  /** The normal bar's ability ids, the legacy bar field. */
  bar?: readonly unknown[];
  /** The staged allocation to commit before capturing; absent saves the live one. */
  alloc?: TalentAllocation;
  /** Capture the worn gear (the Sets panel always does). */
  captureGear?: boolean;
  /** The action-bar arrangement in view (untrusted: bounded by sanitizeSetLayout). */
  layout?: unknown;
  /** The client's id for this save, echoed on its setSaved so the client commits
   *  the device snapshot it staged for THIS save, never a later one's. */
  requestId?: number;
}

/** Index of the set named `name` (case-insensitive), or -1. */
export function findSetIndex(loadouts: readonly SavedLoadout[], name: string): number {
  const key = setNameKey(cleanSetName(name));
  if (!key) return -1;
  return loadouts.findIndex((saved) => setNameKey(saved.name) === key);
}

function capturePet(ctx: SimContext, meta: PlayerMeta): SavedSetPet | undefined {
  const pet = petOf(ctx, meta.entityId, true);
  if (!pet) return undefined;
  return {
    ...(pet.petMode !== undefined ? { mode: pet.petMode } : {}),
    autoTaunt: pet.petAutoTaunt === true,
    autoWaterJet: pet.petAutoWaterJet === true,
    autoSkill: pet.petAutoSkill === true,
  };
}

/**
 * Save the current setup as a named set. A name that matches an existing set
 * (case-insensitively) overwrites it in place; otherwise it is appended up to
 * MAX_LOADOUTS. Returns the set index, or -1 on failure.
 */
export function saveClassSet(ctx: SimContext, request: SaveSetRequest, pid?: number): number {
  const r = ctx.resolve(pid);
  if (!r) return -1;
  const revisionBeforeMutation = r.meta.wireRev;
  const clean = cleanSetName(request.name);
  if (!clean) {
    ctx.error(r.e.id, 'Loadout name cannot be empty.');
    return -1;
  }
  const existing = findSetIndex(r.meta.loadouts, clean);
  if (existing < 0 && r.meta.loadouts.length >= MAX_LOADOUTS) {
    ctx.error(r.e.id, `You can save at most ${MAX_LOADOUTS} loadouts.`);
    return -1;
  }
  if (request.alloc && !commitTalentAllocation(ctx, r.meta, r.e, request.alloc, null)) return -1;
  const bar = cleanSetBar(request.bar);
  const set: SavedLoadout = { name: clean, alloc: cloneAllocation(r.meta.talents), bar };
  if (request.captureGear) {
    const captured = buildGearSet(r.meta.equipment, r.meta.equipmentInstance);
    if (Object.keys(captured).length > 0) set.gear = captured;
  } else if (existing >= 0 && r.meta.loadouts[existing].gear) {
    // Not asking to CHANGE the gear is not asking to remove it: a talent-only
    // re-save over a gear-carrying set keeps its pieces.
    set.gear = r.meta.loadouts[existing].gear;
  }
  const layout = request.layout === undefined ? undefined : sanitizeSetLayout(request.layout);
  if (layout) set.layout = layout;
  else if (existing >= 0 && r.meta.loadouts[existing].layout && request.layout === undefined) {
    set.layout = r.meta.loadouts[existing].layout;
  }
  // Like gear and layout: a re-save with no pet out keeps the stance it had.
  const pet =
    capturePet(ctx, r.meta) ?? (existing >= 0 ? r.meta.loadouts[existing].pet : undefined);
  if (pet) set.pet = pet;

  if (existing >= 0) {
    r.meta.loadouts = r.meta.loadouts.map((saved, index) => (index === existing ? set : saved));
    r.meta.activeLoadout = existing;
  } else {
    r.meta.loadouts = [...r.meta.loadouts, set];
    r.meta.activeLoadout = r.meta.loadouts.length - 1;
  }
  markTalentSnapshotDirty(r.meta, revisionBeforeMutation);
  ctx.emit({ type: 'log', pid: r.e.id, text: `Saved build "${clean}".`, color: '#ffd100' });
  ctx.emit({
    type: 'setSaved',
    pid: r.e.id,
    name: clean,
    ...(request.requestId !== undefined ? { requestId: request.requestId } : {}),
  });
  return r.meta.activeLoadout;
}

/** Would equipping the bag copy at `bagIndex` into `slot` be refused by a COUNTED
 *  worn-gear rule (unique-equipped, the Masterwrought caps) against what is worn
 *  right now? Those are the only refusals that depend on the order a set goes on.
 *  The question is equipItem's own (src/sim/items.ts): the same ignored slots (the
 *  target and any hand the swap benches) and the same peek at the incoming COPY's
 *  payload, so a perfected or promoted copy is judged as itself. */
function blockedByWornPiece(
  meta: PlayerMeta,
  slot: EquipSlot,
  itemId: string,
  bagIndex: number,
): boolean {
  const def = ITEMS[itemId];
  if (!def) return false;
  const lookup = (id: string) => ITEMS[id];
  const displaced = displacedSlotForEquip(
    def,
    slot,
    meta.equipment,
    lookup,
    meta.cls,
    meta.talents.spec,
  );
  const ignore = displaced ? [slot, displaced] : [slot];
  return (
    uniqueEquipConflictSlot(
      def,
      meta.equipment,
      lookup,
      ignore,
      meta.equipmentInstance,
      equipCandidateInstance(meta.inventory, itemId, bagIndex),
    ) !== null ||
    masterwroughtConflictSlot(
      def,
      meta.equipment,
      lookup,
      ignore,
      meta.equipmentInstance,
      def.masterwrought ? equipCandidateQuality(meta.inventory, itemId, def, bagIndex) : undefined,
    ) !== null
  );
}

/**
 * Put a saved gear set on: plan against the CURRENT bags, then equip each resolved
 * copy into its saved slot.
 *
 * ORDER-INDEPENDENT. A legal set can be refused piece by piece while the outgoing
 * set is still half worn: two Masterwrought rings still on block the incoming
 * Masterwrought shield (the cap is two), and the rings are only swapped later in
 * slot order. So a piece a COUNTED rule would refuse right now is deferred, and
 * passes repeat while any of them makes progress. Only a piece still blocked once
 * nothing else can move is attempted for real, which reports the genuine refusal
 * once rather than once per pass.
 *
 * RE-PLANNED PER SLOT against the live bags immediately before each equip: each
 * equip splices its stack out of the inventory and shifts every higher index, so
 * an index resolved up front would equip whatever slid into it.
 *
 * Never fails the apply. Talents have already committed by the time this runs, so
 * a missing piece is reported and the rest still equip.
 */
function applySavedGear(ctx: SimContext, meta: PlayerMeta, set: SavedGearSet): void {
  let equipped = 0;
  let alreadyWorn = 0;
  const reasons = { notHeld: 0, copyGone: 0, takenByOtherSlot: 0, blocked: 0 };
  // Copies this apply has already put on: one held ring saved into both ring slots
  // is "taken by the other slot", not "not held". Tracked copies key by guid, since
  // an enchant after saving changes the pin but not the guid.
  const consumedPins = new Set<string>();
  const consumedGuids = new Set<string>();

  const pinAt = (slot: EquipSlot): string => {
    const worn = meta.equipment[slot];
    return worn === undefined
      ? ''
      : itemCopyPin(wornAsBagSlot(worn, meta.equipmentInstance?.[slot]));
  };

  // One attempt at one slot. 'done' and 'refused' are final. 'waiting' means the
  // slot cannot go on YET: a counted rule refuses it, or its copy is not in the bags
  // (it may still be worn in another slot this set is about to change). It retries
  // after any pass that moved something; only the last pass counts its reason.
  const attempt = (slot: EquipSlot, last: boolean): 'done' | 'waiting' | 'refused' => {
    const want = set[slot];
    if (!want) return 'done';
    const plan = planGearSwap(
      { [slot]: want } as SavedGearSet,
      meta.inventory,
      meta.equipment,
      meta.equipmentInstance,
    );
    if (plan.alreadyWorn.length > 0) {
      alreadyWorn++;
      return 'done';
    }
    const step = plan.equips[0];
    if (!step) {
      if (!last) return 'waiting';
      let reason = plan.unavailable[0]?.reason ?? 'notHeld';
      const consumed = want.guid ? consumedGuids.has(want.guid) : consumedPins.has(want.pin);
      if (reason === 'notHeld' && consumed) reason = 'takenByOtherSlot';
      reasons[reason]++;
      return 'refused';
    }
    if (!last && blockedByWornPiece(meta, slot, step.itemId, step.bagIndex)) return 'waiting';
    const beforePin = pinAt(slot);
    equipItemImpl(ctx, step.itemId, meta.entityId, step.slot, step.bagIndex);
    const afterPin = pinAt(slot);
    // Count the real transition, not the intent: equipItem has refusal arms the
    // planner does not model (level, full bags for a displaced hand).
    if (meta.equipment[slot] !== undefined && afterPin !== beforePin) {
      equipped++;
      consumedPins.add(afterPin);
      const guid = meta.equipmentInstance?.[slot]?.guid;
      if (guid) consumedGuids.add(guid);
      return 'done';
    }
    reasons.blocked++;
    return 'refused';
  };

  const wanted = new Set(Object.keys(set) as EquipSlot[]);
  let pending = ALL_EQUIP_SLOTS.filter((slot) => wanted.has(slot));
  // Every pass either finishes a slot or is the last one, so this runs at most
  // once per slot plus one final pass.
  while (pending.length > 0) {
    const waiting = pending.filter((slot) => attempt(slot, false) === 'waiting');
    if (waiting.length === pending.length) {
      for (const slot of waiting) attempt(slot, true);
      break;
    }
    pending = waiting;
  }

  ctx.emit({
    type: 'loadoutGearResult',
    pid: meta.entityId,
    equipped,
    alreadyWorn,
    notHeld: reasons.notHeld,
    copyGone: reasons.copyGone,
    takenByOtherSlot: reasons.takenByOtherSlot,
    blocked: reasons.blocked,
  });
}

/** Re-apply a set's pet stance to the pet that is out, touching only what differs
 *  so an apply does not post a line per unchanged toggle. No pet: nothing to do. */
function applySetPet(ctx: SimContext, meta: PlayerMeta, want: SavedSetPet): void {
  const pet = petOf(ctx, meta.entityId, true);
  if (!pet) return;
  const owner = ctx.entities.get(meta.entityId);
  if (owner && petCommandBlockedByControl(ctx, owner)) return;
  if (want.mode && pet.petMode !== want.mode) setPetMode(ctx, want.mode, meta.entityId);
  if (want.autoTaunt !== undefined && (pet.petAutoTaunt === true) !== want.autoTaunt) {
    setPetAutoTaunt(ctx, want.autoTaunt, meta.entityId);
  }
  if (want.autoWaterJet !== undefined && (pet.petAutoWaterJet === true) !== want.autoWaterJet) {
    setPetAutoWaterJet(ctx, want.autoWaterJet, meta.entityId);
  }
  if (want.autoSkill !== undefined && (pet.petAutoSkill === true) !== want.autoSkill) {
    setPetAutoSpecial(ctx, want.autoSkill, meta.entityId);
  }
}

/**
 * Apply a saved set (out of combat): talents first, then gear, then the pet
 * stance. The action bar is installed client-side from the record once the
 * active index confirms. Re-validated here, never trusted from the client.
 */
export function applyClassSet(ctx: SimContext, index: number, pid?: number): boolean {
  const r = ctx.resolve(pid);
  if (!r) return false;
  if (!Number.isSafeInteger(index) || index < 0 || index >= MAX_LOADOUTS) return false;
  const set = r.meta.loadouts[index];
  if (!set) {
    ctx.error(r.e.id, 'No such loadout.');
    return false;
  }
  const revisionBeforeMutation = r.meta.wireRev;
  if (!commitTalentAllocation(ctx, r.meta, r.e, set.alloc, null)) return false;
  // Gear AFTER talents: the new spec decides what the hands may hold.
  if (set.gear) applySavedGear(ctx, r.meta, set.gear);
  if (set.pet) applySetPet(ctx, r.meta, set.pet);
  r.meta.activeLoadout = index;
  markTalentSnapshotDirty(r.meta, revisionBeforeMutation);
  ctx.emit({ type: 'log', pid: r.e.id, text: `Loadout "${set.name}" applied.`, color: '#ffd100' });
  ctx.emit({ type: 'setApplied', pid: r.e.id, index });
  return true;
}

/** Rename a set. A name another set already uses is refused. */
export function renameClassSet(
  ctx: SimContext,
  index: number,
  name: string,
  pid?: number,
): boolean {
  const r = ctx.resolve(pid);
  if (!r || !Number.isSafeInteger(index) || index < 0 || index >= r.meta.loadouts.length) {
    return false;
  }
  const clean = cleanSetName(name);
  if (!clean) {
    ctx.error(r.e.id, 'Loadout name cannot be empty.');
    return false;
  }
  const clash = findSetIndex(r.meta.loadouts, clean);
  if (clash >= 0 && clash !== index) {
    // Silent: the client refuses a taken name before it sends (with its own t() copy), so only a crafted or racing frame lands here.
    return false;
  }
  const revisionBeforeMutation = r.meta.wireRev;
  const from = r.meta.loadouts[index].name;
  r.meta.loadouts = r.meta.loadouts.map((saved, savedIndex) =>
    savedIndex === index ? { ...saved, name: clean } : saved,
  );
  markTalentSnapshotDirty(r.meta, revisionBeforeMutation);
  ctx.emit({ type: 'setSaved', pid: r.e.id, name: clean, from });
  return true;
}

/**
 * Delete a set. Deleting the ACTIVE set only clears the active marker: it never
 * applies another set. (It used to auto-apply the next build's talents, which left
 * the bar and the gear of the deleted set in place under someone else's talents.)
 */
export function deleteClassSet(ctx: SimContext, index: number, pid?: number): boolean {
  const r = ctx.resolve(pid);
  if (
    !r ||
    !Number.isSafeInteger(index) ||
    index < 0 ||
    index >= MAX_LOADOUTS ||
    index >= r.meta.loadouts.length
  ) {
    return false;
  }
  const revisionBeforeMutation = r.meta.wireRev;
  const name = r.meta.loadouts[index].name;
  let active = r.meta.activeLoadout;
  if (active === index) active = -1;
  else if (active > index) active -= 1;
  r.meta.loadouts = r.meta.loadouts.filter((_, savedIndex) => savedIndex !== index);
  r.meta.activeLoadout = active;
  markTalentSnapshotDirty(r.meta, revisionBeforeMutation);
  ctx.emit({ type: 'log', pid: r.e.id, text: `Deleted build "${name}".`, color: '#ffd100' });
  return true;
}
