// The character sheet's Sets tab, as data: one row per saved set with what the
// row shows. DOM-free (the painter in sets_panel.ts renders it), so a Vitest
// pins the rows from plain records.

import { type SavedLoadout, talentsFor } from '../../../sim/content/talents';
import type { PlayerClass } from '../../../sim/types';

export interface SetRowView {
  index: number;
  /** The player's own name for the set: player text, never a t() key. */
  name: string;
  active: boolean;
  /** The spec the set's talents pick, or null for none. */
  specId: string | null;
  /** How many gear pieces the set put on when saved. */
  pieces: number;
}

export interface SetsPanelView {
  rows: SetRowView[];
  /** True when another set can still be saved. */
  canAdd: boolean;
}

export function buildSetsPanelView(
  cls: PlayerClass,
  sets: readonly SavedLoadout[],
  activeIndex: number,
  maxSets: number,
): SetsPanelView {
  const specs = new Set(talentsFor(cls)?.specs.map((spec) => spec.id) ?? []);
  return {
    rows: sets.map((set, index) => ({
      index,
      name: set.name,
      active: index === activeIndex,
      specId: set.alloc.spec && specs.has(set.alloc.spec) ? set.alloc.spec : null,
      pieces: set.gear ? Object.keys(set.gear).length : 0,
    })),
    canAdd: sets.length < maxSets,
  };
}
