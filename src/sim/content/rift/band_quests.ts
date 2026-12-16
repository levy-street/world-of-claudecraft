import {
  BAND_QUEST_IDS,
  BAND_RECOVERY_COST,
  BAND_RECOVERY_QUEST_IDS,
  bandRaceEvent,
  RIFT_CORE_IDS,
} from '../../rift/band_quest_data';
import { RIFT_BAND_RANKS } from '../../rift/riftforged_band';
import type { QuestDef, RiftTier } from '../../types';

const STORY: Record<RiftTier, Pick<QuestDef, 'name' | 'text' | 'completionText'>> = {
  C: {
    name: 'A Fracture in Reality',
    text: "Hold your hand over the anvil, $N. Feel the pull? A break leaves a little of itself behind when it seals. Win the race to close a C-rank Rift and I'll catch that last spark for you here in the Watch Meadow.",
    completionText:
      "There, still warm. A jewelcrafter can make you a Band Frame. Bring it and this Rift Core to my Forge and we'll give that spark a home.",
  },
  B: {
    name: 'Tempered by the Rift',
    text: 'See the hairline crack in the metal? A stronger core can draw those edges together. Win a B-rank Rift race, then come back while the anvil is still humming.',
    completionText:
      'A clean seal, $N. Set this Condensed Rift Core into your band with a Rank B Rift Setting from a scribe. Your gems can stay where they are.',
  },
  A: {
    name: 'Beyond the Veil',
    text: "I used to hear the bells of Gullhaven in every break. Now I hear bells from places I've never seen. Be the first to seal an A-rank Rift. Bring that sound back to the Watch Meadow.",
    completionText:
      "You heard them too? This Resonating Rift Core carries their echo. Bring a scribe's Rank A Rift Setting and your band to the Forge.",
  },
  S: {
    name: 'The Heart of the Rift',
    text: "There is one last trick I can teach you. Every break you have sealed remembers the way home. Win an S-rank Rift race and I'll show you how to follow it.",
    completionText:
      "Look into this Prismatic Rift Core. That's our meadow in there. Forge it into your band with a Rank S Rift Setting from a scribe. Wherever you go, Riftwalk will bring you back to us.",
  },
};

function quest(rank: RiftTier, recovery: boolean): QuestDef {
  const id = recovery ? BAND_RECOVERY_QUEST_IDS[rank] : BAND_QUEST_IDS[rank];
  const prior = RIFT_BAND_RANKS[RIFT_BAND_RANKS.indexOf(rank) - 1];
  const core = RIFT_CORE_IDS[rank];
  return {
    id,
    giverNpcId: 'riftwright_maelis',
    turnInNpcId: 'riftwright_maelis',
    minLevel: 20,
    shareable: false,
    ...(recovery
      ? {
          name: 'What Was Lost',
          text: `The anvil remembers the band I forged for you, $N. Win another ${rank}-rank Rift race to rekindle its core. Bring a new Band Frame and ${BAND_RECOVERY_COST[rank]} Rift Essence to my Forge. Your replacement will be rank ${rank}, with empty sockets and no enchantment.`,
          completionText: `Your core is ready. Choose a new Band Frame carefully. The quality and craftsmanship of that Frame will carry over to your replacement. The Forge will need ${BAND_RECOVERY_COST[rank]} Rift Essence.`,
          repeatable: true,
          requiresQuest: BAND_QUEST_IDS[rank],
        }
      : { ...STORY[rank], ...(prior && { requiresQuest: BAND_QUEST_IDS[prior] }) }),
    objectives: [
      {
        type: 'event',
        eventId: bandRaceEvent(rank, recovery),
        count: 1,
        label: `Win ${rank === 'S' || rank === 'A' ? 'an' : 'a'} ${rank}-rank Rift race`,
      },
    ],
    xpReward: 0,
    copperReward: 0,
    itemRewards: { warrior: core, mage: core, rogue: core },
  };
}

const rows = RIFT_BAND_RANKS.flatMap((rank) => [quest(rank, false), quest(rank, true)]);
export const BAND_QUEST_ORDER = rows.map((q) => q.id);
export const BAND_QUESTS = Object.fromEntries(rows.map((q) => [q.id, q]));
