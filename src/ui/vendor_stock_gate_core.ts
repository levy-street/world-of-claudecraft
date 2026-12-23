// Pure, host-agnostic vendor stock gate: filters an NPC's vendorItems down
// to the rows the viewing player may currently buy, off the same
// NpcDef.vendorQuestGates data the sim's buyItem validates against
// (src/sim/items.ts), so what the window shows and what the server sells can
// never disagree. A gated row appears once its quest is in the log and stays
// once the quest is done (a graduate can buy a second pouch). First user:
// the tutorial island's Linen Pouch (q_ps_pouch_and_purse).
//
// The pure-core half of the pure-core + thin-consumer split (root
// CLAUDE.md): DOM-free, driven directly by
// tests/vendor_stock_gate_core.test.ts, registered in UI_PURE_CORES
// (tests/architecture.test.ts). Works identically against the Sim- and
// ClientWorld-shaped inputs (both expose questLog/questsDone via IWorld).

import { isRestMerchant, REST_MERCHANT_STOCK } from '../sim/content/delves/rest_merchant';
import { vendorFactionForNpc } from '../sim/content/faction_vendors';
import { NPCS } from '../sim/data';
import type { FactionId } from '../sim/factions';

export function visibleVendorStock(
  npc: { templateId?: string; kind?: string; name?: string; vendorItems: readonly string[] },
  questLog: ReadonlyMap<string, unknown>,
  questsDone: ReadonlySet<string>,
): string[] {
  // The rest floor merchant sells his own stock: online the mirror fills vendorItems from
  // the NPC row he borrows.
  if (isRestMerchant({ kind: npc.kind ?? '', name: npc.name ?? '' })) {
    return [...REST_MERCHANT_STOCK];
  }
  const gates = NPCS[npc.templateId ?? '']?.vendorQuestGates;
  if (!gates) return [...npc.vendorItems];
  return npc.vendorItems.filter((itemId) => {
    const gateQuest = gates[itemId];
    return !gateQuest || questLog.has(gateQuest) || questsDone.has(gateQuest);
  });
}

/** The faction whose currency this shop shows. The rest floor merchant borrows a
 *  quartermaster's NPC row, never his currency. */
export function vendorStockFaction(npc: {
  templateId: string;
  kind: string;
  name: string;
}): FactionId | undefined {
  return isRestMerchant(npc) ? undefined : vendorFactionForNpc(npc.templateId);
}
