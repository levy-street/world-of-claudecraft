// How big the realms' great trees stand.
//
// Every great tree is a clone of the twisted elder (foliage/twisted_1): a model about
// sixteen yards tall that leans a long way off its foot, with a root flare a yard and a half
// wide. The zones used to blow it up six to nine times: a hundred-yard trunk as wide as a
// house that crossed a town square as one diagonal slab, hid the sky from every view round
// it and loomed over the next zone.
//
// At these scales it is a grand old tree instead: two to three times the height of the oaks
// round it, with its whole crown in view from the ground, and its ROOT FLARE lands on the
// trunk collider the sim builds from the same record (colliders.ts: 1.45 times r), so a
// player still stops at the roots.
//
// Pure: the four zone modules that draw the giants and the editor's world-prop conversion
// all read these, so the drawn tree and its editable placement cannot drift apart.

/** Raw model scale of a zone's great tree per yard of its record's radius: the root flare
 *  (1.5 model yards) then stands on the collider ring (1.45 times r). */
export const GREAT_TREE_SCALE_BASE = 0.9;
/** How much taller the tallest of a zone's giants stands, as a share of r. */
export const GREAT_TREE_SCALE_SPREAD = 0.1;
/** The Palmreach banyans stand a touch broader under their vine curtains. */
export const BANYAN_SCALE_BASE = 0.94;

/** The Eldershine great tree is hand-set: the one giant in a town square. This
 *  is the KIT elder's scale, which only an editor-promoted map still draws
 *  (editor/world_prop_conversion.ts); the built-in world stands the great oak
 *  below. */
export const REALM_GREAT_TREE_SCALE = 2.4;
export const REALM_GREAT_TREE_ROT = 0.8;
/** The great oak the built-in world stands on the Eldershine's record
 *  (realm_flora.ts, the world's own tree family). Its root flare is about a
 *  yard and a half wide per unit, so at this scale it lands on the collider
 *  ring the sim builds from the record (1.45 times r), and the tree stands
 *  about twenty nine yards tall. */
export const REALM_GREAT_OAK_SCALE = 1.9;
/** Multiplied over the great oak's painted bark: the Hollow's violet, so the
 *  town's tree sits with the colossi round it and not in a vale's brown. */
export const REALM_GREAT_OAK_BARK = 0xa493dc;
/** ...and added under it: the oak's bark paint is orange brown, with no blue for
 *  a multiply to keep, so the violet is lifted in (woc_great_trees.ts dress). */
export const REALM_GREAT_OAK_BARK_LIFT = 0x2a1f52;

/** Raw model scale for a great tree of record radius `r`; `jitter` is the tree's own
 *  hash in [0, 1). */
export function greatTreeScale(r: number, jitter: number, base = GREAT_TREE_SCALE_BASE): number {
  return r * (base + jitter * GREAT_TREE_SCALE_SPREAD);
}
