// LexQc, who stands in the Highwatch square between Captain Thessaly and Scout Maren and
// knows how long the realm has been up: the likeness of a player who kept this very spot.
// The position and facing are where that character stood; the look (render/characters/
// npc_looks.ts) is the gear that character wore.
//
// `dynamic`, so the world-init NPC loop skips the record; ../highwatch_lexqc.ts spawns it
// under a reserved id in the singleton band (the guild residents' idiom), outside the
// sequential allocator, so no other entity's id moves and no parity golden changes.

import type { NpcDef } from '../types';

export const LEXQC_NPC_ID = 'lexqc';

/** The reserved entity id (types.ts STATIC_WORLD_SERVICE_ENTITY_ID_MIN's note; the band is
 *  pinned by tests/reserved_singleton_entity_ids.test.ts). */
export const LEXQC_ENTITY_ID = 1_000_000_025;

export const LEXQC_NPCS: Record<string, NpcDef> = {
  [LEXQC_NPC_ID]: {
    id: LEXQC_NPC_ID,
    name: 'LexQc',
    title: 'Highwatch Regular',
    pos: { x: 8.04, z: 665.79 },
    facing: -2.124,
    color: 0x2f6fb0,
    questIds: [],
    dynamic: true,
    uptimeTeller: true,
    greeting: 'Been standing here a good while, $C. You start to keep count.',
  },
};
