// The crafting half of the Maelis chain: one quest per rank that walks the
// player from the earned Core to the finished ring (obtain the part, then work
// it at the Rift Forge). Pure predicate, no ctx and no rng: quest_credit.ts
// asks it whenever the bags change, which covers accepting the quest, gaining
// the part and every completed forge (band_quests.ts recordBandForged).
//
// Both steps are 'event' objectives because they latch. A 'collect' step would
// fall back to zero the moment the Forge consumes the part, and a 'craft' step
// would refuse the tradeable part a player bought from another crafter.
import type { RiftTier } from '../types';
import {
  BAND_FORGE_QUEST_IDS,
  type BandProgress,
  bandForgedEvent,
  bandPartEvent,
} from './band_quest_data';
import {
  RIFT_BAND_RANKS,
  RIFT_SETTING_ITEM_IDS,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
} from './riftforged_band';

/** The crafted part each rank's forge step consumes besides its Core. */
export const BAND_PART_ITEM_IDS: Readonly<Record<RiftTier, string>> = {
  C: RIFTFORGED_BAND_FRAME_ITEM_ID,
  ...RIFT_SETTING_ITEM_IDS,
};

const FORGE_QUESTS: ReadonlySet<string> = new Set(Object.values(BAND_FORGE_QUEST_IDS));

const STEPS: ReadonlyMap<string, { rank: RiftTier; part: boolean }> = new Map(
  RIFT_BAND_RANKS.flatMap((rank): [string, { rank: RiftTier; part: boolean }][] => [
    [bandPartEvent(rank), { rank, part: true }],
    [bandForgedEvent(rank), { rank, part: false }],
  ]),
);

export function isBandForgeQuest(questId: string): boolean {
  return FORGE_QUESTS.has(questId);
}

/** Whether a forge-quest step is satisfied right now. A rank already forged
 *  satisfies both of its steps, so working the band before taking the quest
 *  (or abandoning it afterwards) never strands it. */
export function bandForgeStepMet(
  eventId: string,
  progress: BandProgress,
  countItem: (itemId: string) => number,
): boolean {
  const step = STEPS.get(eventId);
  if (!step) return false;
  const forged = progress.highestBandRank;
  if (forged && RIFT_BAND_RANKS.indexOf(forged) >= RIFT_BAND_RANKS.indexOf(step.rank)) return true;
  return step.part && countItem(BAND_PART_ITEM_IDS[step.rank]) > 0;
}
