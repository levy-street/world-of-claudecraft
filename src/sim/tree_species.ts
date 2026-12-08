// WHICH TREE STANDS HERE. The decoration field only says `tree` (its conifer
// slot) or `tree2` (its broadleaf slot); the zone it stands in decides the
// species, and the tree's own roll splits a zone's wood between its kinds so no
// wood is one model repeated. The choice was the renderer's alone
// (render/woc_trees_core.ts) while every trunk was about the same width. It is
// not any more: a vale's great oak is three and a half yards through and a fir
// under one, and a collision circle that knew only `tree` let a player walk
// into the middle of the oak (the owner, 2026-11-24: "check the bounding box
// on the trees seems like I can walk inside them a bit"). So the routing lives
// here, the renderer imports it, and decoration_collider.ts sizes each trunk's
// circle from the same answer.
//
// The species only. Which MODEL of a species a tree wears is the picture's
// business and differs by graphics level (a lean world loads one model a
// species), so the collision cannot follow it: TREE_TRUNK_RADIUS is the
// SLIMMEST model of each species, measured at chest height, and never under the
// 0.55 every trunk had before. A wider variant keeps a little give at its
// flare, which is the rule decoration_dims.ts states for rocks too: the circle
// stays just inside what is drawn.
//
// Pure and deterministic: no rng draw, no wall clock, no imports but types.

import type { BiomeId } from './types';

export const TREE_SPECIES_KEYS = [
  'pine',
  'oak',
  'twisted',
  'dead',
  'oakheart',
  'willow',
  'kapok',
  'colossus',
  'pineSnow',
  'oakSnow',
] as const;
export type TreeSpeciesKey = (typeof TREE_SPECIES_KEYS)[number];

/**
 * A tree's own 0..1 roll. The renderer's placement hash at salt 19
 * (render/foliage_core.ts hashAt), written out here so the sim does not import
 * the renderer; tests/tree_species.test.ts holds the two to the same value.
 */
export function treeSpeciesRoll(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + 19 * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Which species a scattered tree is. `roll` is treeSpeciesRoll at the tree.
 */
export function treeSpeciesFor(
  kind: 'tree' | 'tree2',
  biome: BiomeId,
  roll: number,
): TreeSpeciesKey {
  switch (biome) {
    // the vales: great oaks over the meadows, the elder between them
    case 'vale':
      return roll < 0.6 ? 'oakheart' : 'oak';
    // the fens: willows over the water meadows
    case 'fen':
      return roll < 0.6 ? 'willow' : 'oak';
    case 'amber':
      return 'oak';
    // the jungle: no conifers; kapok giants over a broadleaf understorey
    case 'jungle':
      return kind === 'tree' || roll < 0.45 ? 'kapok' : 'oak';
    // the marsh: snags, willows and mossy spires
    case 'marsh':
      if (kind === 'tree') return 'pine';
      return roll < 0.3 ? 'dead' : roll < 0.6 ? 'willow' : 'twisted';
    // the Hollow is ancient, not rotting: spires and colossi, never a snag
    case 'dusk':
      if (kind === 'tree') return 'pine';
      return roll < 0.3 ? 'colossus' : 'twisted';
    // the night wood: colossal trunks among violet firs
    case 'night':
      if (kind === 'tree') return 'pine';
      return roll < 0.6 ? 'colossus' : 'oak';
    case 'haunt':
      if (kind === 'tree') return 'pine';
      // no colossus in the scatter here: the Wraithwood's giants are its
      // landmarks (haunt_features.ts, dark barked), and a violet trunk the width
      // of a cart in a grey wood walled the view in wherever one stood by a path
      return roll < 0.45 ? 'twisted' : 'oak';
    // specimen oaks on the lawns
    case 'garden':
      if (kind === 'tree') return 'pine';
      return roll < 0.5 ? 'oakheart' : 'oak';
    // the gatewood burns out into the waste: charred snags among the last trees
    case 'ember':
      if (kind === 'tree') return 'pine';
      return roll < 0.4 ? 'dead' : 'oak';
    case 'frost':
      // the snowfields: every tree carries snow
      return kind === 'tree' ? 'pineSnow' : 'oakSnow';
    default:
      return kind === 'tree' ? 'pine' : 'oak';
  }
}

/**
 * A trunk's collision radius in yards per unit of `Decoration.scale`: the
 * slimmest model of the species at chest height (measured off the shipped
 * files, public/models/foliage), floored at the 0.55 every tree had.
 */
export const TREE_TRUNK_RADIUS: Readonly<Record<TreeSpeciesKey, number>> = {
  pine: 0.55,
  oak: 0.7,
  twisted: 0.55,
  dead: 0.55,
  oakheart: 1.75,
  willow: 1.1,
  kapok: 1.05,
  colossus: 1.75,
  pineSnow: 0.55,
  oakSnow: 0.7,
};

/** The widest of them, for the collider grid's candidate search. */
export const MAX_TREE_TRUNK_RADIUS = Math.max(...Object.values(TREE_TRUNK_RADIUS));

/** The collision radius of the scattered tree at (x, z), in yards. */
export function treeTrunkRadius(
  kind: 'tree' | 'tree2',
  biome: BiomeId,
  x: number,
  z: number,
  scale: number,
): number {
  return TREE_TRUNK_RADIUS[treeSpeciesFor(kind, biome, treeSpeciesRoll(x, z))] * scale;
}
