// Literal measured Low policy. Rendering adapters supply object identity and
// footprint; this module has no dependency on Three, the scene or the device.
import { bandHoldsFrom } from '../distance_fade_core';
import type { Bounds, SceneryRegion } from './types';

export const LOW_SCENERY_BUDGET = {
  full: 60,
  placementMargin: 4,
  middle: 120,
  far: 240,
  horizon: 480,
  fadeEnd: 560,
  middleTriangles: 512,
  palmMiddleTriangles: 256,
  farTriangles: 32,
  outerTriangles: 12,
  giantViews: 16,
  giantCellPixels: 256,
} as const;

/**
 * How far out a root's real models are drawn before their stand-ins take over
 * (the placement margin comes on top for anything measured by its footprint).
 * Everything ends at the tier's full line but the garden: the Great Maze's hedge
 * pieces are low walls that hide one another, a hundred of them stand inside
 * sixty yards of a walker in the maze, and each is 4,214 triangles.
 */
export function lowSourceReach(rootName: string): number {
  return rootName === 'garden-features' ? GARDEN_SOURCE_REACH : LOW_SCENERY_BUDGET.full;
}
// Past 46 yards and its margin a piece draws the lighter level its own file
// carries (session.ts, the 'stored' cut). Tried at 24 and at 36 on 2026-11-24:
// inside about fifty yards of the lens the lighter level reads flatter and
// darker than the hedge beside it, so the line stays out here.
export const GARDEN_SOURCE_REACH = 46;

export function footprintDistance(bounds: Bounds, x: number, z: number): number {
  return Math.hypot(
    Math.max(bounds[0] - x, x - bounds[1], 0),
    Math.max(bounds[2] - z, z - bounds[3], 0),
  );
}

export interface PlacementDistance {
  kind: 'foliage' | 'zone-instance' | 'landmark';
  bounds: Bounds;
  x: number;
  z: number;
}
export function placementDistance(item: PlacementDistance, x: number, z: number): number {
  return item.kind === 'foliage'
    ? Math.hypot(item.x - x, item.z - z)
    : footprintDistance(item.bounds, x, z);
}

export type LowSceneryRepresentation = 'source' | 'middle' | 'far' | 'outer' | 'sprite' | 'absent';
export function lowSceneryRepresentation(
  item: PlacementDistance,
  x: number,
  z: number,
  giant: boolean,
  maxDistance: number = LOW_SCENERY_BUDGET.fadeEnd,
): LowSceneryRepresentation {
  const distance = placementDistance(item, x, z);
  const near = LOW_SCENERY_BUDGET.full + (item.kind === 'foliage' ? 0 : 4);
  if (distance <= near) return 'source';
  if (distance > Math.min(LOW_SCENERY_BUDGET.fadeEnd, maxDistance)) return 'absent';
  if (giant) return 'sprite';
  if (distance <= LOW_SCENERY_BUDGET.middle) return 'middle';
  if (distance <= LOW_SCENERY_BUDGET.far) return 'far';
  return 'outer';
}

/** The bands' own fade lines, for the materials (distance_fade.ts). */
export const LOW_BAND_FADE_BUDGET = {
  full: LOW_SCENERY_BUDGET.full,
  middle: LOW_SCENERY_BUDGET.middle,
  far: LOW_SCENERY_BUDGET.far,
} as const;

/** Bits of lowSceneryBandMask, by band index (middle, far, outer). */
export const LOW_BAND_BIT = [1, 2, 4] as const;

/** The one band a representation names, as its bit (0 for none of them). */
export function lowSceneryBandBit(representation: LowSceneryRepresentation): number {
  const band = (['middle', 'far', 'outer'] as const).indexOf(representation as 'middle');
  return band < 0 ? 0 : LOW_BAND_BIT[band];
}

/**
 * Which stand-in bands hold an item this frame, as bits (LOW_BAND_BIT). It is
 * lowSceneryRepresentation's answer widened for the fades
 * (distance_fade_core.ts): while two levels trade, or while the real model is
 * still dissolving in over its stand-in, an item is held by BOTH, each band
 * from a margin ahead of its own fade. Only foliage dissolves in (its
 * instances carry the fade, foliage_collapse.ts); a zone placement or a
 * landmark switches whole, so nothing is left standing under one.
 */
export function lowSceneryBandMask(
  item: PlacementDistance,
  x: number,
  z: number,
  maxDistance: number = LOW_SCENERY_BUDGET.fadeEnd,
  /** where this item's real model ends (lowSourceReach of its root) */
  sourceReach: number = LOW_SCENERY_BUDGET.full,
): number {
  const distance = placementDistance(item, x, z);
  if (distance > Math.min(LOW_SCENERY_BUDGET.fadeEnd, maxDistance)) return 0;
  const source = sourceReach + (item.kind === 'foliage' ? 0 : LOW_SCENERY_BUDGET.placementMargin);
  const middleFrom =
    item.kind === 'foliage' ? bandHoldsFrom('middle', LOW_BAND_FADE_BUDGET) : source;
  if (distance <= middleFrom) return 0;
  let mask = 0;
  if (distance <= LOW_SCENERY_BUDGET.middle) mask |= LOW_BAND_BIT[0];
  if (distance > bandHoldsFrom('far', LOW_BAND_FADE_BUDGET) && distance <= LOW_SCENERY_BUDGET.far)
    mask |= LOW_BAND_BIT[1];
  if (distance > bandHoldsFrom('outer', LOW_BAND_FADE_BUDGET)) mask |= LOW_BAND_BIT[2];
  return mask;
}

export function palmBudgetTree(
  x: number,
  z: number,
  rootName: string,
  materialName: string,
  zone: SceneryRegion,
): boolean {
  return (
    x >= zone.xMin &&
    x < zone.xMax &&
    z >= zone.zMin &&
    z < zone.zMax &&
    (/^(Bark_|Leaves_)/.test(materialName) ||
      (rootName === 'jungle-features' && materialName === 'Atlas'))
  );
}
