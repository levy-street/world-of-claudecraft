import {
  BAND_FORGE_QUEST_IDS,
  BAND_QUEST_IDS,
  BAND_RECOVERY_COST,
  BAND_RECOVERY_QUEST_IDS,
  bandForgedEvent,
  bandPartEvent,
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

// The crafting steps between the races. Each opens when its race quest is handed
// in, and the finished rank opens the next race. Both steps are credited by
// rift/band_forge_quests.ts; a bought part counts the same as a crafted one.
const FORGE_STORY: Record<
  RiftTier,
  Pick<QuestDef, 'name' | 'text' | 'completionText'> & { part: string; forged: string }
> = {
  C: {
    name: 'A Home for the Spark',
    text: 'A spark fades without a home, $N. We need a Band Frame to hold it. A jewelcrafter shapes one from Fine Osmium Ore and Rift Essence. Make it yourself if you know the craft, or trade for one. Then bring the Frame and your Rift Core to my Forge.',
    completionText:
      'Listen to it hum. That is your first Riftforged Band, $N. It is small yet, but so was the first break I ever saw. There are stronger cores out there for it.',
    part: 'Obtain a Band Frame',
    forged: 'Forge a Riftforged Band at the Rift Forge',
  },
  B: {
    name: 'Closing the Crack',
    text: 'A stronger core needs a stronger seat. Ask a scribe for a Rank B Rift Setting, or make one yourself if you know Inscription. Rift Essence is the heart of it. Bring it here with your Core and your band, and we will draw that crack closed at the Forge.',
    completionText:
      'Run your thumb along it. Not a seam left. The band can hold finer gems now, and it is already pulling toward the next break.',
    part: 'Obtain a Rank B Rift Setting',
    forged: 'Raise your band to rank B at the Rift Forge',
  },
  A: {
    name: 'Bells in the Metal',
    text: 'The echo in that core will shake a plain band apart. Only a Rank A Rift Setting will hold it still. It takes a practiced scribe and a good deal of Rift Essence. Bring me the Setting, your Core and your band, and we will teach it to ring.',
    completionText:
      'There. Hold it to your ear, $N. Gullhaven, clear as morning. I had almost forgotten the sound.',
    part: 'Obtain a Rank A Rift Setting',
    forged: 'Raise your band to rank A at the Rift Forge',
  },
  S: {
    name: 'The Last Setting',
    text: 'This is the finest work I know. Find a master scribe for a Rank S Rift Setting. It takes more Rift Essence than any Setting before it. Bring it here with your Core and your band, and we will finish what we started.',
    completionText:
      'The Band of Transcendence. I have only ever drawn it, $N, never held one. Wear it, and Riftwalk will carry you back to this meadow whenever you are ready to rest.',
    part: 'Obtain a Rank S Rift Setting',
    forged: 'Forge the Band of Transcendence at the Rift Forge',
  },
};

// Priced off shipped level 20 quests: a short errand, then two field quests, then
// the raid capstones (content/ignivar_raid_lore.ts) for the legendary ring.
const FORGE_REWARD: Record<RiftTier, Pick<QuestDef, 'xpReward' | 'copperReward'>> = {
  C: { xpReward: 2800, copperReward: 1100 },
  B: { xpReward: 5000, copperReward: 2600 },
  A: { xpReward: 5200, copperReward: 2800 },
  S: { xpReward: 5300, copperReward: 25000 },
};

function forgeQuest(rank: RiftTier): QuestDef {
  const { part, forged, ...story } = FORGE_STORY[rank];
  return {
    id: BAND_FORGE_QUEST_IDS[rank],
    giverNpcId: 'riftwright_maelis',
    turnInNpcId: 'riftwright_maelis',
    minLevel: 20,
    shareable: false,
    ...story,
    requiresQuest: BAND_QUEST_IDS[rank],
    objectives: [
      { type: 'event', eventId: bandPartEvent(rank), count: 1, label: part },
      { type: 'event', eventId: bandForgedEvent(rank), count: 1, label: forged },
    ],
    ...FORGE_REWARD[rank],
    itemRewards: {},
  };
}

const rows = RIFT_BAND_RANKS.flatMap((rank) => [
  quest(rank, false),
  forgeQuest(rank),
  quest(rank, true),
]);
export const BAND_QUEST_ORDER = rows.map((q) => q.id);
export const BAND_QUESTS = Object.fromEntries(rows.map((q) => [q.id, q]));
