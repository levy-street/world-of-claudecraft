// THE WORLD'S OWN TREES. The scattered trees of the built-in map: four families
// built for this game (two trunks modelled by Tripo
// from ChatGPT turnaround sheets, the rest built in Blender against the painted
// views, see CREDITS.md), standing in for the stock nature-kit oaks, pines,
// twisted trees and snags the scatter used to draw.
//
//   elder  the broadleaf: a stout twisting bole under a dome of leaf clumps
//   spire  the tall twisted tree: clumps in tiers up a spiralled trunk
//   bare   the snag: either trunk with no crown
//   fir    the conifer: skirts of needles lathed from a painted silhouette
//
// and the ZONE TREES, which make a zone's wood its own instead of the same
// wood in another colour (treeSpeciesFor below says which zone grows which):
//
//   oakheart  the great oak of the vales: the elder's trunk grown massive, a
//             high wide crown the player walks under
//   willow    the weeping tree of the fens: curtains of hanging strands
//   kapok     the jungle giant: a tall column on buttress roots under a flat
//             umbrella crown hung with vines
//   colossus  the ancient of the night woods: a fluted, twisting trunk as wide
//             as a cart under a high dome
//
// The kapok's and the colossus's trunks were MODELLED in Blender from their
// three painted views (rings of ridges standing inside the painted silhouettes)
// and painted by laying those views back onto the model.
//
// They are a tenth to a third of the triangles of what they replace (142 to
// 1,131 a tree against 1,558 to 3,625), and they are authored at their true
// size in yards, so their species specs run at base scale 1. The giants of a
// wood are VARIANTS (a long trunk under a high crown, the bole kept near the
// ordinary width), never a scale: a tree's scale is its collider.
//
// LEAF COLOUR IS THE ZONE'S. The kit's leaf sheets were green, and a zone tint
// multiplied over green can only ever land on green or mud: the Nightbloom's
// "orchid canopy" was a dark plum because the albedo had no blue to give. The
// paint on these leaves is near neutral (the brushwork, hardly any hue), so the
// colour below IS the colour the canopy shows, and a violet wood is violet.
// Each zone has a main colour and, where a forest wants it, a few others a
// tree may take instead (picked per tree from its place, so it never changes).
//
// Pure core contract: no three import, no DOM, no clocks, no randomness.
// Registered in RENDER_PURE_CORES (tests/architecture.test.ts); tested by
// tests/woc_trees_core.test.ts.
import { TREE_SPECIES_KEYS, type TreeSpeciesKey } from '../sim/tree_species';
import type { BiomeId } from '../sim/types';

const DIR = 'models/foliage/';
const files = (name: string, ids: readonly number[]): string[] =>
  ids.map((i) => `${DIR}${name}_${i}.glb`);

/** Every variant, by family. The file names deliberately avoid the kit's
 *  `oak_N` and `pine_N`: foliage_tree_sculpt.ts rebuilds any model so named. */
export const WOC_TREE_URLS = {
  fir: files('fir', [1, 2, 3, 4]),
  elder: files('elder', [1, 2, 3, 4, 5]),
  spire: files('spire', [1, 2, 3]),
  bare: files('bare', [1, 2, 3]),
  oakheart: files('oakheart', [1, 2]),
  willow: files('willow', [1, 2]),
  kapok: files('kapok', [1, 2]),
  colossus: files('colossus', [1, 2]),
} as const;

/** The SNOW-CAPPED variants the Frostveil grows: a fir and an elder with snow lying on
 *  what faces up. The scatter gives a tree one leaf colour, so snow cannot be a tint:
 *  these are their own models, drawn under WOC_SNOW_LEAF (white), with the leaf's own
 *  colour baked into their vertex colour wherever no snow lies (build_trees.py
 *  snow_bake). They are not in WOC_TREE_URLS because they take NO far sprite row of
 *  their own: each borrows the row of the plain model it was built from (the atlas is
 *  full at 23 rows), and a plain fir's sprite under a white leaf colour reads as a
 *  snowy fir at that range. */
export const WOC_SNOW_TREE_URLS = {
  fir: files('fir_snow', [1, 2, 3]),
  elder: files('elder_snow', [1, 2]),
} as const;

/** The landmark giants, drawn where a zone's great trees stand: the kapok at
 *  the Palmreach's banyans, the colossus at the Nightbloom's night elders and
 *  (grown grim) in the Wraithwood, the great oak on the Evergarden's lawns.
 *  Each stands at its full root spread, authored so a root flare of a yard and
 *  a half meets the same scale rule the old giants used
 *  (great_tree_look_core.ts). The Eldershine's town tree is one of them since
 *  2026-11-24 (`town`, realm_flora.ts); it was the kit's twisted elder before. */
export const WOC_GREAT_TREE_URLS = {
  kapok: `/${DIR}kapok_great.glb`,
  colossus: `/${DIR}colossus_great.glb`,
  oak: `/${DIR}oakheart_great.glb`,
  // the Eldershine's town tree: the great oak's trunk under a broad spreading
  // crown (a low outer ring of lobes), made to stand over a square
  town: `/${DIR}oakheart_town.glb`,
} as const;

/** How foliage.ts treats each of the family's materials (its MatPolicy shape). */
export const WOC_TREE_MAT_POLICY = {
  Leaves_WocBroad: { leaf: true, windMul: 1, roughness: 0.9 },
  Leaves_WocNeedle: { leaf: true, windMul: 0.8, roughness: 0.9 },
  // hanging strands (willow curtains, jungle vines) swing more than a crown
  Leaves_WocStrand: { leaf: true, windMul: 1.3, roughness: 0.9 },
  // a flowering bush's blossoms (one small painted flower a card, near white so
  // the zone's bloom colour decides its hue)
  Flowers_Woc: { leaf: true, windMul: 1, roughness: 0.9 },
  Bark_Woc: { leaf: false, windMul: 0, roughness: 0.95 },
  Bark_WocKapok: { leaf: false, windMul: 0, roughness: 0.95 },
  Bark_WocColossus: { leaf: false, windMul: 0, roughness: 0.95 },
} as const;

/** The ambient floor these canopies take (foliage.ts and the far sprites add it
 *  as emissive, untinted, so a crown in its own shadow never goes black). The
 *  kit's floor (foliage_impostor_core.ts CANOPY_EMISSIVE_FLOOR) is green and was
 *  sized for leaf sheets about a third as bright: over this paint it laid a
 *  grey-green wash on every crown, and the Nightbloom's violet wood came out
 *  sage. Neutral, and small. */
export const WOC_CANOPY_FLOOR: readonly [number, number, number] = [0.045, 0.045, 0.045];

/** The elder's canopy, zone by zone. */
export const WOC_BROAD_LEAF: Record<BiomeId, number> = {
  vale: 0x6cae38,
  marsh: 0x71903c,
  peaks: 0x5f9a55,
  beach: 0x8cc04a,
  desert: 0xa9a455,
  volcano: 0x705c48,
  cave: 0x6f8170,
  dusk: 0xb48edc,
  ember: 0xc8703a,
  frost: 0x9cc0ca,
  amber: 0xe08a2c,
  fen: 0x78b85a,
  night: 0xc052ea,
  haunt: 0x56624a,
  jungle: 0x3fa048,
  garden: 0x62b04e,
  gale: 0x7fa860,
};

/** THE BUSHES are the family's too (bush_woc, bush_flowers_woc: a few low leaf
 *  lobes on the trees' own leaf sheet, build_trees.py's `bush` kind). They
 *  were the kit's bush until 2026-11-24: green paint a tint could only darken,
 *  so a violet wood grew lime, then olive, then no bushes at all, and beside
 *  the painted trees they stood as flat bright blobs (the Evergarden's path
 *  shrubs, on the lowest stills of the zone audit). On neutral paint a bush
 *  simply wears its zone's leaf, a shade under the crowns it grows beneath. */
export const WOC_BUSH_URLS = {
  bush: `${DIR}bush_woc.glb`,
  bushFlowers: `${DIR}bush_flowers_woc.glb`,
} as const;
const BUSH_UNDER_CROWN = 0.9;
/** A bush's leaf, zone by zone: the broad leaf, but for the snowfields, where a
 *  shrub stands frosted. */
export const WOC_BUSH_LEAF: Record<BiomeId, number> = { ...WOC_BROAD_LEAF, frost: 0xdce8f2 };
/** The colour of the bush at (x, z): its zone's bush leaf with the trees' own
 *  per-plant jitter, a shade deeper. */
export function wocBushColor<T extends LeafColour & { multiplyScalar(s: number): unknown }>(
  x: number,
  z: number,
  biome: BiomeId,
  out: T,
): T {
  wocLeafColor(x, z, WOC_BUSH_LEAF[biome], out).multiplyScalar(BUSH_UNDER_CROWN);
  return out;
}
/** Blossom colours for a flowering bush in a zone with no palette of its own:
 *  white, blush and butter (the blossom's paint is near white and takes these
 *  raw). */
export const WOC_BLOOM_TINTS: readonly number[] = [0xffffff, 0xf6d4e2, 0xf7ecb4];

/** The fir's needles. */
export const WOC_NEEDLE_LEAF: Record<BiomeId, number> = {
  vale: 0x3f8048,
  marsh: 0x4a7440,
  peaks: 0x3c7a5c,
  beach: 0x5c9a50,
  desert: 0x8a8a4c,
  volcano: 0x54483c,
  cave: 0x56685c,
  dusk: 0x7686bc,
  ember: 0x7c8046,
  frost: 0x6f9aa4,
  amber: 0x9a8a38,
  fen: 0x4c9054,
  night: 0x7c4adc,
  haunt: 0x364438,
  jungle: 0x2f8048,
  garden: 0x44884a,
  gale: 0x52805a,
};

/** The spire's tiers. It grows in the dusk wood and the marsh only, but the
 *  table is whole so a later zone cannot ask for a colour that is not there. */
export const WOC_SPIRE_LEAF: Record<BiomeId, number> = {
  ...WOC_BROAD_LEAF,
  dusk: 0xd070c8,
  marsh: 0x7a9440,
  haunt: 0x5a6a50,
};

// A forest of one colour is a wall. Where a zone wants it, a tree may take one
// of these instead of the zone's main colour: [colour, share of trees].
const OTHERS: ReadonlyMap<number, readonly (readonly [number, number])[]> = new Map([
  [
    WOC_BROAD_LEAF.vale,
    [
      [0x9cc23a, 0.2],
      [0xd8a832, 0.12],
      [0x3f8f52, 0.16],
    ],
  ],
  [
    WOC_BROAD_LEAF.night,
    [
      [0xe264c4, 0.26],
      [0x8a5cf0, 0.22],
    ],
  ],
  [
    WOC_BROAD_LEAF.dusk,
    [
      [0xd8a0c8, 0.24],
      [0x9aa2e2, 0.2],
    ],
  ],
  [
    WOC_SPIRE_LEAF.dusk,
    [
      [0xe890b8, 0.25],
      [0xa868d8, 0.25],
    ],
  ],
  [
    WOC_BROAD_LEAF.amber,
    [
      [0xe8b034, 0.25],
      [0xc8542a, 0.2],
    ],
  ],
  [
    WOC_BROAD_LEAF.fen,
    [
      [0x9cc050, 0.2],
      [0x4f9a60, 0.2],
    ],
  ],
]);

/** The colour this tree's leaves take: one of its zone's colours for the hex
 *  the species table gave. Exposed for the tests. */
export function wocLeafHex(x: number, z: number, baseHex: number): number {
  const others = OTHERS.get(baseHex);
  if (!others) return baseHex;
  const h = Math.sin(x * 12.9898 + z * 78.233 + 23.47) * 43758.5453;
  let r = h - Math.floor(h);
  for (const [hex, share] of others) {
    if (r < share) return hex;
    r -= share;
  }
  return baseHex;
}

interface LeafColour {
  setHex(hex: number): unknown;
  offsetHSL(h: number, s: number, l: number): unknown;
}

/** Write a tree's leaf colour into `out`: its zone colour with a little drift
 *  in hue, strength and light, so two trees of one colour still differ. */
export function wocLeafColor<T extends LeafColour>(
  x: number,
  z: number,
  baseHex: number,
  out: T,
): T {
  out.setHex(wocLeafHex(x, z, baseHex));
  const a = Math.sin(x * 39.346 + z * 11.135 + 73.15) * 28461.713;
  const b = Math.sin(x * 7.123 + z * 93.71 + 3.9) * 15731.743;
  const r1 = a - Math.floor(a);
  const r2 = b - Math.floor(b);
  out.offsetHSL((r1 - 0.5) * 0.04, (r2 - 0.5) * 0.1, (r1 - 0.5) * 0.08);
  return out;
}

// ---------------------------------------------------------------------------
// Which tree grows where
// ---------------------------------------------------------------------------

/** The scatter's species. The first four are the keys the sim's far placement
 *  records name outright (world.ts farSpecies), kept under the kit's old words:
 *  pine is the fir, oak the elder, twisted the spire, dead the bare snag. */
/** The steepest ground a scattered tree is drawn on, as rise over run (about
 *  32 degrees). The sim scatters trees wherever its noise says, cliffs included,
 *  and a lone tree stuck to the side of a mountain face reads as a mistake: past
 *  this the tree is simply not drawn. Display only (the sim's list, and the
 *  small trunk circle it builds there, are untouched). */
export const TREE_MAX_GROUND_SLOPE = 0.62;

/** Whether the ground is too steep for a tree, from the height differences
 *  across `span` yards either side of it on both axes. */
export function groundTooSteepForTree(riseX: number, riseZ: number, span: number): boolean {
  return Math.hypot(riseX, riseZ) / (2 * span) > TREE_MAX_GROUND_SLOPE;
}

// Which species a scattered tree is, and the list of species, live in the sim
// now (sim/tree_species.ts): a trunk's collision circle is sized to its species,
// so the sim has to make the very same choice the picture does.
export { TREE_SPECIES_KEYS, type TreeSpeciesKey, treeSpeciesFor } from '../sim/tree_species';

/** The leaf colour a snow-capped tree is drawn under: white, a breath cool, in every
 *  zone (its own leaf colour is in its vertex colour). */
const SNOW_WHITE = 0xf2f6fc;
export const WOC_SNOW_LEAF: Record<BiomeId, number> = {
  vale: SNOW_WHITE,
  marsh: SNOW_WHITE,
  peaks: SNOW_WHITE,
  beach: SNOW_WHITE,
  desert: SNOW_WHITE,
  volcano: SNOW_WHITE,
  cave: SNOW_WHITE,
  dusk: SNOW_WHITE,
  ember: SNOW_WHITE,
  frost: SNOW_WHITE,
  amber: SNOW_WHITE,
  fen: SNOW_WHITE,
  night: SNOW_WHITE,
  haunt: SNOW_WHITE,
  jungle: SNOW_WHITE,
  garden: SNOW_WHITE,
  gale: SNOW_WHITE,
};

export interface TreeSpeciesTraits {
  /** every variant, and the one a lean (Low) world loads */
  urls: readonly string[];
  lean: string;
  /** variants one bucket may draw (the foliage draw budget) */
  perBucket: number;
  salt: number;
  /** canopy colour by zone; null for a bare tree, which takes the trunk tint */
  leaf: Record<BiomeId, number> | null;
  /** the crown the camera fade tests, in shares of the tree's nominal height */
  canopy?: { radius: number; base: number };
  cullBarkFar?: boolean;
  farTrunkProxy?: boolean;
  /** yards the tree stands into the ground (WOC_TREE_SINK when unset) */
  sink?: number;
  /** the models whose far sprite rows these variants borrow, variant for variant
   *  (a snow-capped tree: see WOC_SNOW_TREE_URLS) */
  rowUrls?: readonly string[];
}

/** How far a tree of the family stands into the ground, in yards: enough that
 *  the grass laps over the outer edge of its roots and no root tip hangs clear
 *  on a slope, not so much that the flare is lost. The wide-rooted giants sit
 *  a little deeper. Check it on LOW, where no grass hides the foot: at 0.26 and
 *  0.4 the trees still read as standing ON the ground there. */
export const WOC_TREE_SINK = 0.42;
export const WOC_GIANT_TREE_SINK = 0.65;

export const TREE_SPECIES: Record<TreeSpeciesKey, TreeSpeciesTraits> = {
  pine: {
    urls: WOC_TREE_URLS.fir,
    lean: WOC_TREE_URLS.fir[0],
    perBucket: 2,
    salt: 51,
    leaf: WOC_NEEDLE_LEAF,
    cullBarkFar: true, // a fir's skirts start two yards up: no trunk stand-in needed in fog
    canopy: { radius: 0.2, base: 0.2 },
  },
  oak: {
    urls: WOC_TREE_URLS.elder,
    lean: WOC_TREE_URLS.elder[3],
    perBucket: 3,
    salt: 54,
    leaf: WOC_BROAD_LEAF,
    farTrunkProxy: true, // a broad crown floats without a trunk stand-in
    canopy: { radius: 0.3, base: 0.3 },
  },
  twisted: {
    urls: WOC_TREE_URLS.spire,
    lean: WOC_TREE_URLS.spire[0],
    perBucket: 2,
    salt: 57,
    leaf: WOC_SPIRE_LEAF,
    canopy: { radius: 0.28, base: 0.3 },
  },
  // no canopy, so the bark must cast or a snag goes shadowless
  dead: {
    urls: WOC_TREE_URLS.bare,
    lean: WOC_TREE_URLS.bare[0],
    perBucket: 1,
    salt: 60,
    leaf: null,
  },
  oakheart: {
    sink: WOC_GIANT_TREE_SINK,
    urls: WOC_TREE_URLS.oakheart,
    lean: WOC_TREE_URLS.oakheart[1],
    perBucket: 2,
    salt: 63,
    leaf: WOC_BROAD_LEAF,
    farTrunkProxy: true,
    canopy: { radius: 0.9, base: 0.9 },
  },
  willow: {
    urls: WOC_TREE_URLS.willow,
    lean: WOC_TREE_URLS.willow[0],
    perBucket: 2,
    salt: 66,
    leaf: WOC_BROAD_LEAF,
    canopy: { radius: 0.8, base: 0.25 },
  },
  kapok: {
    sink: WOC_GIANT_TREE_SINK,
    urls: WOC_TREE_URLS.kapok,
    lean: WOC_TREE_URLS.kapok[0],
    perBucket: 2,
    salt: 69,
    leaf: WOC_BROAD_LEAF,
    farTrunkProxy: true,
    canopy: { radius: 1.0, base: 1.7 },
  },
  colossus: {
    sink: WOC_GIANT_TREE_SINK,
    urls: WOC_TREE_URLS.colossus,
    lean: WOC_TREE_URLS.colossus[0],
    perBucket: 2,
    salt: 72,
    leaf: WOC_BROAD_LEAF,
    farTrunkProxy: true,
    canopy: { radius: 0.85, base: 1.2 },
  },
  // the Frostveil's snow-capped trees: white leaf colour, their own colour baked in
  pineSnow: {
    urls: WOC_SNOW_TREE_URLS.fir,
    lean: WOC_SNOW_TREE_URLS.fir[0],
    perBucket: 2,
    salt: 75,
    leaf: WOC_SNOW_LEAF,
    cullBarkFar: true,
    canopy: { radius: 0.2, base: 0.2 },
    rowUrls: [WOC_TREE_URLS.fir[0], WOC_TREE_URLS.fir[1], WOC_TREE_URLS.fir[3]],
  },
  oakSnow: {
    urls: WOC_SNOW_TREE_URLS.elder,
    lean: WOC_SNOW_TREE_URLS.elder[0],
    perBucket: 2,
    salt: 78,
    leaf: WOC_SNOW_LEAF,
    farTrunkProxy: true,
    canopy: { radius: 0.3, base: 0.3 },
    rowUrls: [WOC_TREE_URLS.elder[0], WOC_TREE_URLS.elder[1]],
  },
};

/** Every species' model list for a world: all variants, or the one a lean world loads. */
export function treeSpeciesUrls(lean: boolean): Record<TreeSpeciesKey, string[]> {
  const out = {} as Record<TreeSpeciesKey, string[]>;
  for (const key of TREE_SPECIES_KEYS) {
    out[key] = lean ? [TREE_SPECIES[key].lean] : [...TREE_SPECIES[key].urls];
  }
  return out;
}
