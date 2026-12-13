// The trees that already grow in the world: what a tree node must stand among.
// Used by the site survey and its test; nothing at runtime walks this.

import { getActiveWorldContent } from '../data';
import { fenWillowSpots } from '../fen_willows';
import { farshorePalmSpots, generateDecorations, groundHeight, reachPalmSpots } from '../world';

interface Point {
  readonly x: number;
  readonly z: number;
}

/** Scatter trees, palms, willows and the named great trees. The Drakelands' ember
 *  lilies are flowers, so they do not count. */
export function naturalTrees(seed: number): readonly Point[] {
  return [
    ...generateDecorations(seed).filter((d) => d.kind !== 'rock'),
    ...reachPalmSpots(seed),
    ...farshorePalmSpots(seed),
    ...fenWillowSpots(seed),
    ...(getActiveWorldContent().props.greatTrees ?? []),
  ].map(({ x, z }) => ({ x, z }));
}

const BUCKET = 25;
const index = new Map<number, Map<string, Point[]>>();

/** Yards to the nearest natural tree, Infinity past one bucket (25 yards). */
export function nearestNaturalTree(seed: number, x: number, z: number): number {
  let grid = index.get(seed);
  if (!grid) {
    grid = new Map();
    for (const t of naturalTrees(seed)) {
      const key = `${Math.floor(t.x / BUCKET)},${Math.floor(t.z / BUCKET)}`;
      const list = grid.get(key);
      if (list) list.push(t);
      else grid.set(key, [t]);
    }
    index.set(seed, grid);
  }
  let best = Number.POSITIVE_INFINITY;
  const i = Math.floor(x / BUCKET);
  const j = Math.floor(z / BUCKET);
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (const t of grid.get(`${a},${b}`) ?? [])
        best = Math.min(best, Math.hypot(t.x - x, t.z - z));
  return best;
}

const EYE = 1.7;
const CROWN = 1.4;

/** Does the bare ground between these two points leave a standing player's eye a line
 *  to the middle of a tree? (lineOfSightClear answers for solids only.) */
export function groundSightClear(seed: number, from: Point, tree: Point): boolean {
  const y0 = groundHeight(from.x, from.z, seed) + EYE;
  const y1 = groundHeight(tree.x, tree.z, seed) + CROWN;
  for (let i = 1; i < 16; i++) {
    const t = i / 16;
    const x = from.x + (tree.x - from.x) * t;
    const z = from.z + (tree.z - from.z) * t;
    if (groundHeight(x, z, seed) > y0 + (y1 - y0) * t) return false;
  }
  return true;
}
