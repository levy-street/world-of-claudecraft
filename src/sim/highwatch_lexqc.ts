// LexQc on the map (content/highwatch_lexqc.ts): raised at world init under a reserved id,
// only where the active world carries the record, and never twice. Draws no rng.

import { LEXQC_ENTITY_ID, LEXQC_NPC_ID } from './content/highwatch_lexqc';
import { createNpc } from './entity';
import type { SimContext } from './sim_context';
import type { WorldContent } from './types';

export function spawnLexqc(ctx: SimContext, world: WorldContent): void {
  const def = world.npcs[LEXQC_NPC_ID];
  if (!def?.dynamic || ctx.entities.has(LEXQC_ENTITY_ID)) return;
  ctx.addEntity(createNpc(LEXQC_ENTITY_ID, def, ctx.groundPos(def.pos.x, def.pos.z)));
}
