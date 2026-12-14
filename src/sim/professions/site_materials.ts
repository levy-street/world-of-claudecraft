// What a site node (professions/wood_trees.ts) gives as it stands: its grade picks the
// material, so these helpers read the site tables (content/*_sites.ts). Kept apart from
// gathering_materials.ts, which stays a type-only-import leaf that material
// classification reads eagerly (tests/material_ids_immutability.test.ts).

import { WOOD_BY_TIER, type WoodTier, woodTiersOf } from '../content/wood_sites';
import type { GatherNodeDef } from '../types';
import { type NodeMaterialRow, nodeMaterialFor } from './gathering_materials';

/** What this node gives: a tree by its own wood; a node with no grade (a static row,
 *  or a site not grown yet) by its zone. */
export function materialOfNode(
  node: Pick<GatherNodeDef, 'type' | 'zoneId' | 'wood'>,
): NodeMaterialRow {
  const own = node.type === 'wood' && node.wood ? WOOD_BY_TIER[node.wood] : undefined;
  const zone = nodeMaterialFor(node.type, node.zoneId);
  return own ? { itemId: own, qtyByRarity: zone.qtyByRarity } : zone;
}

/** Every grade a site node of this zone can stand as:
 *  what the quest, source and wiki readers count a site for. */
export function siteGradesOf(
  node: Pick<GatherNodeDef, 'type' | 'zoneId'>,
): readonly (1 | 2 | 3 | undefined)[] {
  if (node.type === 'wood') return woodTiersOf(node.zoneId);
  return [undefined];
}

/** The node as it stands when it is this grade of its site's wood: the grade is also
 *  its tool tier. */
export function asSiteGrade<T extends Pick<GatherNodeDef, 'type' | 'tier'>>(
  node: T,
  grade: 1 | 2 | 3 | undefined,
): T {
  if (grade === undefined || node.type !== 'wood') return node;
  return { ...node, wood: grade, tier: grade };
}

/** The tree tier a log comes from, either grade, or 0 for anything else. */
export function woodTierOfItem(itemId: string): WoodTier | 0 {
  const base = itemId.startsWith('fine_') ? itemId.slice('fine_'.length) : itemId;
  for (const tier of [1, 2, 3] as const) if (WOOD_BY_TIER[tier] === base) return tier;
  return 0;
}
