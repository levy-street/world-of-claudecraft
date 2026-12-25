// Which bag copies belong to a saved loadout's gear set, for the Favorites tab.
//
// A talent loadout can already capture the worn set (src/sim/loadout_gear.ts),
// and that capture is the player's own grouping: "Tank set", "PvP set". Rather
// than inventing a second tagging system, the Favorites tab reads those sets
// back and shows each one as a sub-heading over the bag copies it names.
//
// MATCHING ANSWERS "IS THIS THE SAVED COPY", with the swap's own keys
// (src/sim/loadout_gear_match.ts): a tracked copy belongs to a set when its guid
// equals the saved piece's guid (so an enchant applied after saving keeps it in the
// set), any other copy when it equals the saved one apart from bookkeeping such as
// its lock. An id-mate that happens to share a name never does (an enchanted piece
// and a plain duplicate stay apart). When the saved copy is gone the swap may still
// put on a stand-in: another tracked copy with the same stats, or the one copy that
// could be it, improved. That is judged over everything held, so a tag never claims it.
//
// The same index is the set TAG every gear tooltip shows ("Sets: Tank, PvP"),
// for a bag copy and for a worn one (setsForWorn).
//
// DOM/Three-free (registered in tests/architecture.test.ts UI_PURE_CORES).

import type { SavedLoadout } from '../sim/content/talents';
import { wornAsBagSlot } from '../sim/loadout_gear';
import { copyLikeness, savedGuid, savedLikeness } from '../sim/loadout_gear_match';
import type { InvSlot, ItemInstancePayload } from '../sim/types';

/** One loadout that captured a gear set, in loadout order. */
export interface BagGearSet {
  /** Index into the loadout list (stable for this paint; the label fallback). */
  loadoutIndex: number;
  /** The player's own loadout name: player-authored text, never a t() key. */
  name: string;
}

/** The gear-set lookup the bag filter and the section builder share. */
export interface BagGearSetIndex {
  sets: readonly BagGearSet[];
  /** Indices into `sets` of every set naming this bag copy (empty when none). */
  setsFor(slot: InvSlot): readonly number[];
  /** The same, for a copy worn on the paperdoll (its payload in worn shape). */
  setsForWorn(itemId: string, payload: ItemInstancePayload | undefined): readonly number[];
}

const NO_SETS: readonly number[] = [];

function pieceKey(itemId: string, likeness: string): string {
  return `${itemId}\u0000${likeness}`;
}

function guidKey(itemId: string, guid: string): string {
  return `${itemId}\u0000guid\u0000${guid}`;
}

function addSet(map: Map<string, number[]>, key: string, setIndex: number): void {
  const list = map.get(key);
  if (!list) map.set(key, [setIndex]);
  else if (list[list.length - 1] !== setIndex) list.push(setIndex);
}

/** Build the lookup from the loadout list. Loadouts without a captured set are
 *  skipped; a loadout whose set lists one copy in two slots (both rings) still
 *  names it once. */
export function buildBagGearSetIndex(loadouts: readonly SavedLoadout[]): BagGearSetIndex {
  const sets: BagGearSet[] = [];
  const byKey = new Map<string, number[]>();
  loadouts.forEach((loadout, loadoutIndex) => {
    const gear = loadout.gear;
    if (!gear) return;
    const pieces = Object.values(gear).filter(
      (piece): piece is NonNullable<typeof piece> =>
        !!piece && typeof piece.itemId === 'string' && piece.itemId !== '',
    );
    if (pieces.length === 0) return;
    const setIndex = sets.length;
    sets.push({ loadoutIndex, name: loadout.name });
    for (const piece of pieces) {
      const guid = savedGuid(piece);
      const likeness = savedLikeness(piece);
      if (guid) addSet(byKey, guidKey(piece.itemId, guid), setIndex);
      else if (likeness !== null) addSet(byKey, pieceKey(piece.itemId, likeness), setIndex);
    }
  });
  const setsFor = (slot: InvSlot): readonly number[] => {
    if (byKey.size === 0) return NO_SETS;
    const guid = slot.instance?.guid;
    const byGuid = guid ? byKey.get(guidKey(slot.itemId, guid)) : undefined;
    const byLikeness = byKey.get(pieceKey(slot.itemId, copyLikeness(slot)));
    if (!byGuid) return byLikeness ?? NO_SETS;
    if (!byLikeness) return byGuid;
    return [...new Set([...byGuid, ...byLikeness])].sort((a, b) => a - b);
  };
  return {
    sets,
    setsFor,
    setsForWorn: (itemId, payload) => setsFor(wornAsBagSlot(itemId, payload)),
  };
}

/** The empty lookup: no loadout captured a set. */
export const EMPTY_BAG_GEAR_SET_INDEX: BagGearSetIndex = {
  sets: [],
  setsFor: () => NO_SETS,
  setsForWorn: () => NO_SETS,
};

/** The set names a copy carries, in set order, for its tooltip tag line. */
export function setNamesFor(index: BagGearSetIndex, setIndices: readonly number[]): string[] {
  return setIndices.map((i) => index.sets[i]?.name).filter((name): name is string => !!name);
}
