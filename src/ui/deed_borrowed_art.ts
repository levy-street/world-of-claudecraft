// Deeds with no painting of their own that wear another deed's painted crest
// until theirs is commissioned (docs/design/deeds.md, icons step). They stay on
// icons.ts DEED_ART_PENDING (that ledger tracks missing PAINTINGS), and the
// deed-art bijection forbids a byte-identical copy, so the crest id is
// borrowed instead. A pure leaf so the wiki generator
// (scripts/wiki/build_content.mjs) resolves the same crest the Book of Deeds
// and the Reliquary show (src/ui/deeds_view.ts deedCrestId).
//
// The locked-out helper title chain wears the heroic Nythraxis kill crest, at
// the project owner's request: helping is earned in the same heroic runs.

import { DEED_IMAGE_IDS } from './deed_image_ids';

/** Borrower deed id -> lender deed id (a deed with committed painted art). */
export const DEED_BORROWED_ART: Readonly<Record<string, string>> = {
  dgn_helper_helper: 'dgn_nythraxis_heroic',
  dgn_helper_assistant: 'dgn_nythraxis_heroic',
  dgn_helper_oathkeeper: 'dgn_nythraxis_heroic',
  dgn_helper_lightbearer: 'dgn_nythraxis_heroic',
  dgn_helper_selfless: 'dgn_nythraxis_heroic',
};

/** The painted deed id whose art `id` wears: its own when committed, else a
 *  lender's from DEED_BORROWED_ART when that lender's art is committed, else
 *  null (the deed rides its category crest). */
export function deedPaintedArtId(id: string): string | null {
  if (DEED_IMAGE_IDS.has(id)) return id;
  const borrowed = Object.hasOwn(DEED_BORROWED_ART, id) ? DEED_BORROWED_ART[id] : undefined;
  return borrowed !== undefined && DEED_IMAGE_IDS.has(borrowed) ? borrowed : null;
}
