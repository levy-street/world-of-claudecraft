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
import { buildGearSet } from '../loadout_gear';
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
import { applySavedGear } from './loadout_gear_apply';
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
