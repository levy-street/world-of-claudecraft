// The per-player gather-node reads behind IWorldProfessions (#1121): whether a
// node is harvestable right now BY THIS PLAYER, and how long until it is. Both
// check existence through the node_persist id map (O(1)), never the linear
// table scan: these run on the tooltip path. Never reflect another player's
// cooldown for the same node. Extracted from the Sim coordinator. Both take
// an explicit pid (the gatheringProficiencyFor shape) so the local-viewer
// getters on Sim and tests can check any player's own timer, and both read the
// same pure helper clock domain (ctx.time).

import type { SimContext } from '../sim_context';
import { isNodeHarvestableBy, nodeRespawnRemainingSec } from './gathering';
import { isLiveGatherNodeId } from './node_persist';

export function nodeHarvestableByFor(ctx: SimContext, nodeId: string, pid: number): boolean {
  const meta = ctx.players.get(pid);
  if (!meta || !isLiveGatherNodeId(nodeId)) return false;
  return isNodeHarvestableBy(meta, nodeId, ctx.time);
}

/** Remaining seconds until this player may harvest the node again, null when
 *  it is ready now or the id is unknown. */
export function nodeRespawnSecondsFor(ctx: SimContext, nodeId: string, pid: number): number | null {
  const meta = ctx.players.get(pid);
  if (!meta || !isLiveGatherNodeId(nodeId)) return null;
  return nodeRespawnRemainingSec(meta, nodeId, ctx.time);
}
