// Brother Halven keeps both delve boards: talking to him opens the board at once, unless
// a quest in the log wants him (sim/content/practice_dummies.ts q_hub_the_way_down). Then
// the ordinary dialog opens, which carries the board as one of its rows.

import type { Entity } from '../sim/types';

export function opensDelveBoard(
  world: { questLog: ReadonlyMap<string, unknown> },
  npc: Pick<Entity, 'templateId' | 'questIds'>,
): boolean {
  if (npc.templateId !== 'brother_halven' && npc.templateId !== 'brother_halven_marsh') {
    return false;
  }
  return !npc.questIds.some((questId) => world.questLog.has(questId));
}
