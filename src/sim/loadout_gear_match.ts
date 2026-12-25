// Which copy satisfies a saved gear piece, for saved loadouts (loadout_gear.ts).
//
// A saved piece stores `itemCopyPin` of the copy that was worn, and the pin covers
// EVERY payload field. Two copies with equal pins are the same copy, but the
// reverse does not hold: a copy keeps its identity while bookkeeping on it moves.
// Locking it, the per-session entity id a load writes into `boundTo` (rift bands),
// an owner-chain append on its provenance, or an enchant applied after the save all
// change the pin, and an exact comparison then reported the piece gone with the
// very item sitting in the bags.
//
// So a match is graded. The pin is itself the canonical JSON of the copy, which is
// what lets a set saved before this module existed be graded too: nothing about the
// persisted shape changes.
//
// Pure leaf: no SimContext, no rng, no clock.

import { itemCopyPin } from './item_copy_ref';
import type { InvSlot, ItemInstancePayload } from './types';

/** How well a copy satisfies a saved piece. Higher is better, 0 is no match.
 *  EXACT: the pin is unchanged.
 *  TRACKED: the same guid, so the same physical copy whatever changed on it.
 *  SAME: identical apart from bookkeeping that carries no stats.
 *  CHANGED: consistent with the saved copy having been enchanted or upgraded since.
 *    A guess rather than an identity, so a caller may use it only when a single
 *    copy qualifies. */
export const GEAR_MATCH = { NONE: 0, CHANGED: 1, SAME: 2, TRACKED: 3, EXACT: 4 } as const;
export type GearMatch = (typeof GEAR_MATCH)[keyof typeof GEAR_MATCH];

/** Fields that say nothing about what the copy IS: the owner's lock mark, bindings
 *  (a session entity id), the party trade window, and the tracked identity (compared
 *  on its own first). */
const BOOKKEEPING: readonly (keyof ItemInstancePayload)[] = [
  'locked',
  'boundTo',
  'bindOnTrade',
  'partyTrade',
  'guid',
  'provenance',
];

/** Fields an owner changes by improving a copy they keep. */
const IMPROVEMENTS: readonly (keyof ItemInstancePayload)[] = [
  'enchant',
  'rolled',
  'rift',
  'perfecting',
  'perfectingBound',
  'perfectingBonus',
  'perfected',
  'name',
];

interface PinnedCopy {
  craftedRecipeId: string | undefined;
  payload: ItemInstancePayload;
}

function parsePin(pin: string): PinnedCopy | null {
  let raw: unknown;
  try {
    raw = JSON.parse(pin);
  } catch {
    return null; // Loadouts are untrusted JSONB: an unreadable pin matches nothing.
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { c, p } = raw as { c?: unknown; p?: unknown };
  return {
    craftedRecipeId: typeof c === 'string' ? c : undefined,
    payload: p && typeof p === 'object' && !Array.isArray(p) ? (p as ItemInstancePayload) : {},
  };
}

/** Canonical text of a copy with `drop` left out, plus any `extra` facts. */
function fingerprint(
  copy: PinnedCopy,
  drop: readonly (keyof ItemInstancePayload)[],
  extra: Record<string, unknown> = {},
): string {
  const rest: Record<string, unknown> = { ...copy.payload, ...extra };
  for (const key of drop) delete rest[key];
  return itemCopyPin({
    itemId: '',
    count: 1,
    ...(Object.keys(rest).length > 0 ? { instance: rest as ItemInstancePayload } : {}),
    ...(copy.craftedRecipeId === undefined ? {} : { craftedRecipeId: copy.craftedRecipeId }),
  });
}

/** The parts of an improvable field that no improvement ever changes. */
function origin(copy: PinnedCopy): Record<string, unknown> {
  return {
    originMasterwork: copy.payload.rolled?.masterwork === true,
    originRift: copy.payload.rift?.sourceEventId ?? null,
  };
}

/** Enchanted, legacy copies included (bare baked stats with no masterwork mark). */
function enchanted(payload: ItemInstancePayload): boolean {
  if (payload.enchant !== undefined) return true;
  return (
    payload.rolled?.stats !== undefined &&
    payload.rolled.masterwork !== true &&
    payload.rift === undefined
  );
}

/** Grade `copy` (in BAG shape, see `wornAsBagSlot`) against a saved piece. */
export function gearMatch(want: { itemId: string; pin: string }, copy: InvSlot): GearMatch {
  if (copy.itemId !== want.itemId || copy.count < 1) return GEAR_MATCH.NONE;
  if (itemCopyPin(copy) === want.pin) return GEAR_MATCH.EXACT;
  const saved = parsePin(want.pin);
  if (!saved) return GEAR_MATCH.NONE;
  const held: PinnedCopy = {
    craftedRecipeId: copy.craftedRecipeId,
    payload: copy.instance ?? {},
  };
  if (saved.payload.guid !== undefined && saved.payload.guid === held.payload.guid) {
    return GEAR_MATCH.TRACKED;
  }
  if (fingerprint(saved, BOOKKEEPING) === fingerprint(held, BOOKKEEPING)) return GEAR_MATCH.SAME;
  // Two different guids are two different copies, never one copy that changed.
  if (saved.payload.guid !== undefined && held.payload.guid !== undefined) return GEAR_MATCH.NONE;
  // An enchanted piece never settles for an unenchanted copy: the slot would look
  // right and carry none of the stats the player saved.
  if (enchanted(saved.payload) && !enchanted(held.payload)) return GEAR_MATCH.NONE;
  const drop = [...BOOKKEEPING, ...IMPROVEMENTS];
  return fingerprint(saved, drop, origin(saved)) === fingerprint(held, drop, origin(held))
    ? GEAR_MATCH.CHANGED
    : GEAR_MATCH.NONE;
}
