// Join-time credit for the band crafting quests (rift/band_forge_quests.ts): a
// character who already forged a rank without its quest, which is every owner
// from before the quests existed, gets that quest completed with its XP and
// money. Runs through the shared turn-in core so the payout cannot drift from a
// hand-in, and questsDone makes it once per character per rank. Draws no rng.
import { QUESTS } from '../data';
import { BAND_FORGE_QUEST_IDS } from '../rift/band_quest_data';
import { RIFT_BAND_RANKS } from '../rift/riftforged_band';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { turnInQuestCore } from './quest_commands';

export function completeForgedBandQuests(ctx: SimContext, meta: PlayerMeta): void {
  const forged = meta.highestBandRank;
  if (!forged) return;
  for (const rank of RIFT_BAND_RANKS.slice(0, RIFT_BAND_RANKS.indexOf(forged) + 1)) {
    const questId = BAND_FORGE_QUEST_IDS[rank];
    // One already in the log is the player's to hand in to Maelis.
    if (meta.questsDone.has(questId) || meta.questLog.has(questId)) continue;
    const quest = QUESTS[questId];
    meta.questLog.set(questId, {
      questId,
      counts: quest.objectives.map((objective) => objective.count),
      state: 'ready',
    });
    turnInQuestCore(ctx, questId, quest, meta);
  }
}
