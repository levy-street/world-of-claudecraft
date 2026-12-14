// What a site node (professions/wood_trees.ts) gives as it stands: its grade picks the
// material, so these helpers read the site tables (content/*_sites.ts). Kept apart from
// gathering_materials.ts, which stays a type-only-import leaf that material
// classification reads eagerly (tests/material_ids_immutability.test.ts).

import { ORE_BY_TIER, oreTiersOf } from '../content/ore_sites';
import { WOOD_BY_TIER, type WoodTier, woodTiersOf } from '../content/wood_sites';
import type { GatherNodeDef } from '../types';
import { type NodeMaterialRow, nodeMaterialFor } from './gathering_materials';

/** What this node gives: a tree by its own wood, a vein by its own ore; a node with
 *  no grade (a static row, or a site not grown yet) by its zone. */
export function materialOfNode(
  node: Pick<GatherNodeDef, 'type' | 'zoneId' | 'wood' | 'ore'>,
): NodeMaterialRow {
  const own =
    node.type === 'wood' && node.wood
      ? WOOD_BY_TIER[node.wood]
      : node.type === 'ore' && node.ore
        ? ORE_BY_TIER[node.ore]
        : undefined;
  const zone = nodeMaterialFor(node.type, node.zoneId);
  return own ? { itemId: own, qtyByRarity: zone.qtyByRarity } : zone;
}

/** Every grade a site node of this zone can stand as:
 *  what the quest, source and wiki readers count a site for. */
export function siteGradesOf(
  node: Pick<GatherNodeDef, 'type' | 'zoneId'>,
): readonly (1 | 2 | 3 | undefined)[] {
  if (node.type === 'wood') return woodTiersOf(node.zoneId);
  if (node.type === 'ore') return oreTiersOf(node.zoneId);
  return [undefined];
}

/** The node as it stands when it is this grade of its site's wood or ore: the
 *  grade is also its tool tier. */
export function asSiteGrade<T extends Pick<GatherNodeDef, 'type' | 'tier'>>(
  node: T,
  grade: 1 | 2 | 3 | undefined,
): T {
  if (grade === undefined) return node;
  if (node.type === 'ore') return { ...node, ore: grade, tier: grade };
  return { ...node, wood: grade, tier: grade };
}

/** The vein tier an ore comes from, either grade, or 0 for anything else. */
export function oreTierOfItem(itemId: string): 1 | 2 | 3 | 0 {
  const base = itemId.startsWith('fine_') ? itemId.slice('fine_'.length) : itemId;
  for (const tier of [1, 2, 3] as const) if (ORE_BY_TIER[tier] === base) return tier;
  return 0;
}

/** The tree tier a log comes from, either grade, or 0 for anything else. */
export function woodTierOfItem(itemId: string): WoodTier | 0 {
  const base = itemId.startsWith('fine_') ? itemId.slice('fine_'.length) : itemId;
  for (const tier of [1, 2, 3] as const) if (WOOD_BY_TIER[tier] === base) return tier;
  return 0;
}

