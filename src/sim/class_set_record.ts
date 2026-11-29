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
  type ActionBarFormLayout,
  type ActionBarLayout,
  type ActionBarLayoutForm,
  type ActionBarSlotAction,
  actionBarLayoutIsEmpty,
  sanitizeActionBarLayout,
} from '../world_api/action_bar';
import type { PetCommand } from '../world_api/pet';
import { ABILITIES } from './content/classes';
import {
  cloneAllocation,
  SAVED_LOADOUT_BAR_SLOTS,
  type SavedLoadout,
  type SavedSetPet,
} from './content/talents';
import { ITEMS } from './data';
import { cloneGearSet } from './loadout_gear';
import { isPetMode } from './pet/pet_assist';

/** Longest set name, in UTF-16 units. Shared by save, rename, and repair. */
export const SET_NAME_MAX_LEN = 24;

/** Cut `value` to at most `max` UTF-16 units without splitting a surrogate pair,
 *  so an emoji at the cut is dropped whole rather than left as half a character. */
function cutName(value: string, max: number): string {
  let out = value.slice(0, max);
  const last = out.charCodeAt(out.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) out = out.slice(0, -1);
  return out;
}

/** Trim and bound a set name; empty means "no usable name". */
export function cleanSetName(value: unknown): string {
  return typeof value === 'string' ? cutName(value.trim(), SET_NAME_MAX_LEN).trim() : '';
}

/** `name`, or `name (2)`, `name (3)`... until no set in `taken` already uses it
 *  (case-insensitively), kept within SET_NAME_MAX_LEN. */
export function uniqueSetName(name: string, taken: readonly { name: string }[]): string {
  const used = new Set(taken.map((set) => setNameKey(set.name)));
  if (!used.has(setNameKey(name))) return name;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const candidate = `${cutName(name, SET_NAME_MAX_LEN - suffix.length).trimEnd()}${suffix}`;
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

/** The pet-bar commands a set's pet slot may hold. The client's pet slot core
 *  (PET_SLOT_COMMANDS) owns the same list; tests/class_sets.test.ts pins them equal. */
export const SET_PET_SLOT_COMMANDS: ReadonlySet<string> = new Set<PetCommand>([
  'attack',
  'taunt',
  'stop',
  'defensive',
  'aggressive',
  'assist',
]);

/** A slot survives only if it names something real: a known ability, a known
 *  item, or a pet-bar command. A crafted save cannot fill every slot of every
 *  form with made-up ids that the snapshot and the autosave then carry forever. */
function realSlot(action: ActionBarSlotAction | null): ActionBarSlotAction | null {
  if (!action) return null;
  if (action.type === 'ability') return ABILITIES[action.id] ? action : null;
  if (action.type === 'item') return ITEMS[action.id] ? action : null;
  return SET_PET_SLOT_COMMANDS.has(action.id) ? action : null;
}

/**
 * Bound a set's action-bar layout. The shared action-bar sanitizer owns slot and
 * id shape (the same one the server's hotbar column uses); this then drops slots
 * naming nothing real (keeping its position empty) and `specs`, which a set
 * never stores (its normal bar IS its spec's bar), so a set can never carry more
 * than one bar per form.
 */
export function sanitizeSetLayout(value: unknown): ActionBarLayout | undefined {
  const clean = sanitizeActionBarLayout(value);
  if (!clean) return undefined;
  const forms: Partial<Record<ActionBarLayoutForm, ActionBarFormLayout>> = {};
  for (const [key, form] of Object.entries(clean.forms) as [
    ActionBarLayoutForm,
    ActionBarFormLayout,
  ][]) {
    const bar = form.bar.map(realSlot);
    const attack = form.attack === undefined ? undefined : realSlot(form.attack);
    forms[key] = { ...form, bar, ...(attack !== undefined ? { attack } : {}) };
  }
  const layout: ActionBarLayout = { v: clean.v, forms };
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
