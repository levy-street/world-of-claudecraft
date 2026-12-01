// The decode side of an NPC's offers on its identity record: its quests and
// its vendor stock come from its template, except while the server holds its
// quest offers back (`qh`, server/entity_identity_wire.ts; the sim's
// quests/quest_offer_hold.ts): then it offers no quest, so no '!' draws and
// its gossip lists none until the server clears the bit. Identity records
// are full, so an absent `qh` decodes to released.
import { NPCS } from '../sim/data';
import { offeredQuestIds } from '../sim/quests/quest_offer_hold';
import type { Entity } from '../sim/types';

// biome-ignore lint/suspicious/noExplicitAny: mirrors online.ts's own LooseJson wire-record idiom
export function applyNpcOfferWire(e: Entity, w: any): void {
  const def = NPCS[e.templateId];
  e.questsHeld = !!w.qh;
  e.questIds = offeredQuestIds(def?.questIds ?? [], e.questsHeld);
  e.vendorItems = def?.vendorItems ? [...def.vendorItems] : [];
}
