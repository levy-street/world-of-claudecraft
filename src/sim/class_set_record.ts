// The parts of a saved set (SavedLoadout, src/sim/content/talents.ts) that are
// not talents or gear: the action-bar arrangement and the pet stance. Both arrive
// from an untrusted client on save and from untrusted JSONB on load, so every
// field is re-derived here rather than trusted, and both helpers return
// undefined for anything unusable so the caller can OMIT the key (an older record
// keeps its byte-identical persisted and wire shape).
//
// Pure and host-agnostic: no SimContext, no rng, no clock.

import {
  type ActionBarLayout,
  actionBarLayoutIsEmpty,
  sanitizeActionBarLayout,
} from '../world_api/action_bar';
import { cloneAllocation, type SavedLoadout, type SavedSetPet } from './content/talents';
import { cloneGearSet } from './loadout_gear';
import { isPetMode } from './pet/pet_assist';

/** Longest set name, in UTF-16 units. Shared by save, rename, and repair. */
export const SET_NAME_MAX_LEN = 24;

/** Trim and bound a set name; empty means "no usable name". */
export function cleanSetName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, SET_NAME_MAX_LEN).trim() : '';
}

/** Set names compare case-insensitively: "Tank" and "tank" are one set, so
 *  `/set tank` finds it and a second save cannot make a near-duplicate. */
export function setNameKey(name: string): string {
  return name.toLowerCase();
}

/**
 * Bound a set's action-bar layout. The shared action-bar sanitizer owns slot and
 * id validation (the same one the server's hotbar column uses); this then drops
 * `specs`, which a set never stores (its normal bar IS its spec's bar), so a set
 * can never carry more than one bar per form.
 */
export function sanitizeSetLayout(value: unknown): ActionBarLayout | undefined {
  const clean = sanitizeActionBarLayout(value);
  if (!clean) return undefined;
  const layout: ActionBarLayout = { v: clean.v, forms: clean.forms };
  return actionBarLayoutIsEmpty(layout) ? undefined : layout;
}

/** Repair a set's pet stance. Unknown modes and non-boolean flags are dropped. */
export function repairSetPet(value: unknown): SavedSetPet | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const out: SavedSetPet = {};
  if (isPetMode(raw.mode)) out.mode = raw.mode;
  for (const key of ['autoTaunt', 'autoWaterJet', 'autoSkill'] as const) {
    if (typeof raw[key] === 'boolean') out[key] = raw[key];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Deep copy for serialize and snapshot paths. */
export function cloneSetLayout(layout: ActionBarLayout): ActionBarLayout {
  return sanitizeSetLayout(layout) ?? { v: layout.v, forms: {} };
}

/** Deep copy of a whole set record for serialize and snapshot paths. Optional
 *  parts are OMITTED when absent, never written as undefined, so an older
 *  record's persisted shape stays byte-identical. */
export function cloneSetRecord(set: SavedLoadout): SavedLoadout {
  return {
    name: set.name,
    alloc: cloneAllocation(set.alloc),
    bar: [...set.bar],
    ...(set.gear ? { gear: cloneGearSet(set.gear) } : {}),
    ...(set.layout ? { layout: cloneSetLayout(set.layout) } : {}),
    ...(set.pet ? { pet: { ...set.pet } } : {}),
  };
}
