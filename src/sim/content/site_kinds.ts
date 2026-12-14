// Which gather node kinds live on the site engine (professions/wood_trees.ts): each
// zone gets surveyed sites whose node stands on one spot as one grade for a while,
// then rests, and every player works it once per life. A kind NOT listed here keeps
// the static path: fixed authored rows (content/gather_nodes.ts GATHER_NODE_ROWS),
// the batched static drawer (render/gather_nodes.ts), a solid body
// (prop_layout.ts GATHER_NODE_BODIES), Studio moves, and the flat per-player
// respawn timer.

import type { GatherNodeType } from '../types';

export const SITE_NODE_TYPES: readonly GatherNodeType[] = ['wood', 'ore', 'herb'];

export function isSiteNodeType(type: GatherNodeType): boolean {
  return SITE_NODE_TYPES.includes(type);
}
