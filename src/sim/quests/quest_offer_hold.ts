// A quest giver whose offers are held back for now: an NPC that walks into a
// scene and must finish it before it gives its quest (the Smith's Heart's
// Captain Thessaly, who offers hers only after her last line:
// encounters/smith_heart/final_aftermath.ts). Held, the entity's `questIds`
// is empty (so no surface draws its '!' and its gossip lists nothing) and
// `questsHeld` is set; the sim's accept path refuses a held giver
// (quest_commands.ts questNpcFor). Released, the list is its template's
// again.
//
// Server-authoritative: the bit rides the entity's identity record as `qh`
// (server/entity_identity_wire.ts) and the online client rebuilds the list
// from the template only while it is clear (net/online.ts), so both worlds
// read the same offers. Leaf: no SimContext, pure over the entity.

import type { Entity } from '../types';

/** Hold the NPC's quest offers: no list, no '!', no accept. */
export function holdQuestOffers(npc: Entity): void {
  npc.questIds = [];
  npc.questsHeld = true;
}

/** Give the NPC its template's quest offers back. */
export function releaseQuestOffers(npc: Entity, templateQuestIds: readonly string[]): void {
  npc.questIds = [...templateQuestIds];
  npc.questsHeld = false;
}

/** The quest list a template's NPC offers under a held bit (the online
 *  mirror's rebuild). */
export function offeredQuestIds(templateQuestIds: readonly string[], held: boolean): string[] {
  return held ? [] : [...templateQuestIds];
}
