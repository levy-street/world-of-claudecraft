// The Smith's Heart's aftermath (docs/design/raid/smith_heart.md section 7.7):
// Captain Thessaly, who walks into the Heart over the Heart Bridge once the
// Masterless Strength's death cinematic has played, speaks by its stone husk
// (encounters/smith_heart/final_aftermath.ts) and stays there with the raid's
// hook onward: the heart fled north, and the Vigil must hear it. Data only:
// no engine logic lives here.
//
// Every player-visible name here was IP-checked on 2026-11-30 (exact phrase
// plus the major game wikis); the verdicts live in docs/design/naming-audit.md.

import type { NpcDef, QuestDef } from '../types';

/** Thessaly by the husk: a dynamic NPC (spawned by final_aftermath.ts, never
 *  with the claim and never on the overworld). */
export const SMITH_HEART_AFTERMATH_NPC = 'heart_captain_thessaly_husk';
/** Her hook: carry word of the fled heart back to the Vigil at Highwatch. */
export const SMITH_HEART_AFTERMATH_QUEST = 'q_heart_where_the_heart_went';
/** The Highwatch captain on the wall, who takes the report. */
const HIGHWATCH_THESSALY = 'captain_thessaly';

export const SMITH_HEART_AFTERMATH_NPCS: Record<string, NpcDef> = {
  [SMITH_HEART_AFTERMATH_NPC]: {
    id: SMITH_HEART_AFTERMATH_NPC,
    name: 'Captain Thessaly',
    title: 'Highwatch Captain',
    // Dynamic: placed by final_aftermath.ts beside the husk.
    pos: { x: 0, z: 0 },
    facing: 0,
    color: 0x85929e,
    questIds: [SMITH_HEART_AFTERMATH_QUEST],
    greeting:
      'The stone has gone cold, $C, and still I keep waiting for it to move. Forty generations, and none of us knew what we guarded.',
    dynamic: true,
  },
};

export const SMITH_HEART_AFTERMATH_QUESTS: Record<string, QuestDef> = {
  [SMITH_HEART_AFTERMATH_QUEST]: {
    id: SMITH_HEART_AFTERMATH_QUEST,
    name: 'Where the Heart Went',
    giverNpcId: SMITH_HEART_AFTERMATH_NPC,
    turnInNpcId: HIGHWATCH_THESSALY,
    text: "You saw it tear loose, $N, and so did I. The Vigil cannot hear this from a runner's scrawl: it must hear it from someone who stood on the Anvil. Go down to Highwatch and find me at the wall. I will not be long behind you, and when I get there, we decide how to follow it north.",
    completionText:
      'You made it down. Good. I have sent riders up the north road, $N, but none of them knows what to look for, and you do. When the trail is found, the Vigil will need you again. Until then, rest. You have earned that much.',
    objectives: [
      {
        type: 'interact',
        targetNpcId: HIGHWATCH_THESSALY,
        count: 1,
        label: 'Report to Captain Thessaly at Highwatch',
      },
    ],
    // The raid's own band (level 20): a report, not a reward. No gear.
    xpReward: 2400,
    copperReward: 2500,
    itemRewards: {},
    minLevel: 20,
    // A raid's quest, never one of Highwatch's town errands (sim/town_quests.ts).
    suggestedPlayers: 10,
  },
};

export const SMITH_HEART_AFTERMATH_QUEST_ORDER: readonly string[] = [SMITH_HEART_AFTERMATH_QUEST];
