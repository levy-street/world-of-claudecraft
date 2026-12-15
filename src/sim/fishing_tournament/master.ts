// The Master Baiter Invitational Master: one NPC template standing at all four
// ferry docks, spawned at world init under reserved singleton ids
// (content/fishing_tournament.ts TOURNAMENT_MASTER_POSTS) by
// built_world_keepers.ts. Year round: he sells the Catch Basket between
// weekends too. Idempotent; draws no rng.

import { TOURNAMENT_MASTER_NPC_ID, TOURNAMENT_MASTER_POSTS } from '../content/fishing_tournament';
import { createNpc } from '../entity';
import type { SimContext } from '../sim_context';
import type { WorldContent } from '../types';

export function spawnTournamentMasters(ctx: SimContext, world: WorldContent): void {
  const def = world.npcs[TOURNAMENT_MASTER_NPC_ID];
  if (!def?.dynamic) return;
  for (const post of TOURNAMENT_MASTER_POSTS) {
    if (ctx.entities.has(post.entityId)) continue;
    const npc = createNpc(post.entityId, def, ctx.groundPos(post.pos.x, post.pos.z));
    npc.facing = post.facing;
    ctx.addEntity(npc);
  }
}
