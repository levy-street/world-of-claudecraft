// The parts of a saved set (SavedLoadout, src/sim/content/talents.ts) that are
// not talents or gear: the action-bar arrangement and the pet stance. Both arrive
// from an untrusted client on save and from untrusted JSONB on load, so every
// field is re-derived here rather than trusted, and both helpers return
// undefined for anything unusable so the caller can OMIT the key (an older record
// keeps its byte-identical persisted and wire shape).
//
// Pure and host-agnostic: no SimContext, no rng, no clock.

import {
  ACTION_BAR_LAYOUT_MAX_ID_LEN,
  type ActionBarLayout,
  actionBarLayoutIsEmpty,
  sanitizeActionBarLayout,
} from '../world_api/action_bar';
import {
  cloneAllocation,
  SAVED_LOADOUT_BAR_SLOTS,
  type SavedLoadout,
  type SavedSetPet,
} from './content/talents';
import { cloneGearSet } from './loadout_gear';
import { isPetMode } from './pet/pet_assist';

/** Longest set name, in UTF-16 units. Shared by save, rename, and repair. */
export const SET_NAME_MAX_LEN = 24;

/** Trim and bound a set name; empty means "no usable name". */
export function cleanSetName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, SET_NAME_MAX_LEN).trim() : '';
}

/** `name`, or `name (2)`, `name (3)`... until no set in `taken` already uses it
 *  (case-insensitively), kept within SET_NAME_MAX_LEN. */
export function uniqueSetName(name: string, taken: readonly { name: string }[]): string {
  const used = new Set(taken.map((set) => setNameKey(set.name)));
  if (!used.has(setNameKey(name))) return name;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const candidate = `${name.slice(0, SET_NAME_MAX_LEN - suffix.length).trimEnd()}${suffix}`;
    if (!used.has(setNameKey(candidate))) return candidate;
  }
}

/** Bound a set's legacy `bar` (ability ids by slot): at most SAVED_LOADOUT_BAR_SLOTS
 *  entries, each an id of 1 to ACTION_BAR_LAYOUT_MAX_ID_LEN characters, anything
 *  else an empty slot. The same id cap the layout path uses, so a crafted save
 *  cannot park a frame-sized string in every snapshot. */
export function cleanSetBar(value: unknown): (string | null)[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, SAVED_LOADOUT_BAR_SLOTS)
    .map((slot) =>
      typeof slot === 'string' && slot.length > 0 && slot.length <= ACTION_BAR_LAYOUT_MAX_ID_LEN
        ? slot
        : null,
    );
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
