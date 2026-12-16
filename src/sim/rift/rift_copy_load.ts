// The ONE load-arm dispatch for a persisted rift copy (docs/design/
// riftforged-band.md): every container load (Sim.addPlayer worn, bags and
// buyback; bank.ts sanitizeBankState; vault_slot_ops.ts loadVaultSpecialRow)
// routes a loaded payload through here BEFORE the shared payload bound
// (item_instance_load.ts), so a Riftforged Band and a legacy Riftbound band
// are rebuilt from their bounded inputs by the same rule on every arm.
//
// Pure and host-agnostic: no ctx, no rng, no clock.
import type { PlayerEquipment, PlayerEquipmentInstances } from '../entity';
import type { ItemInstancePayload } from '../types';
import { sanitizeRiftGearInstance } from './progression';
import { RIFTFORGED_BAND_ITEM_ID } from './riftforged_band';
import { sanitizeRiftforgedBandInstance } from './riftforged_instance';

/**
 * Rebuild a loaded copy that carries rift state.
 *
 *  - `undefined`: not a rift copy; the caller clones it through the shared
 *    rules untouched.
 *  - `null`: a rift copy whose payload is refused (a `riftBand` on any item
 *    but the band, a legacy `rift` on the wrong shell). The caller drops the
 *    payload, the legacy anti-tamper contract. A band copy is never refused:
 *    a corrupt record rebuilds as an empty rank C band.
 *  - a payload: the fresh rebuild the caller now owns.
 *
 * The Riftforged Band arm runs FIRST: a band copy is always the band rebuild
 * (a stray legacy `rift` key on it never routes it to the legacy ladder).
 */
export function sanitizeRiftCopyOnLoad(
  itemId: string,
  instance: ItemInstancePayload,
  ownerId: number,
): ItemInstancePayload | null | undefined {
  if (itemId === RIFTFORGED_BAND_ITEM_ID) return sanitizeRiftforgedBandInstance(instance, ownerId);
  if (instance.riftBand !== undefined) return null;
  if (instance.rift) return sanitizeRiftGearInstance(itemId, instance, ownerId);
  return undefined;
}

/** The container-row form of the dispatch above, on a slot the caller owns
 *  (a fresh clone): a rebuild replaces the payload, a refusal deletes it.
 *  False exactly when the payload was refused and dropped. */
export function rebuildRiftSlotOnLoad(
  slot: { itemId: string; instance?: ItemInstancePayload },
  ownerId: number,
): boolean {
  if (!slot.instance) {
    // A bare band (no payload at all) is rebuilt as an empty rank C band so
    // it is bound and usable at the Forge, the same rule as a corrupt record.
    if (slot.itemId === RIFTFORGED_BAND_ITEM_ID)
      slot.instance = sanitizeRiftforgedBandInstance({}, ownerId);
    return true;
  }
  const rebuilt = sanitizeRiftCopyOnLoad(slot.itemId, slot.instance, ownerId);
  if (rebuilt) slot.instance = rebuilt;
  else if (rebuilt === null) delete slot.instance;
  return rebuilt !== null;
}

/** The worn-slot form of the bare-band rule above, run by Sim.addPlayer after
 *  its per-slot instance loop: a worn Riftforged Band left with no payload
 *  (saved bare, or its payload dropped by the shared load bound) is rebuilt
 *  as an empty rank C band, the same rule rebuildRiftSlotOnLoad applies to
 *  bags, bank and vault rows. Mutates `instances` (a map this load owns). */
export function rebuildBareWornRiftBands(
  equipment: PlayerEquipment,
  instances: PlayerEquipmentInstances,
  ownerId: number,
): void {
  for (const [slot, itemId] of Object.entries(equipment) as [keyof PlayerEquipment, string][]) {
    if (itemId === RIFTFORGED_BAND_ITEM_ID && !instances[slot]) {
      instances[slot] = sanitizeRiftforgedBandInstance({}, ownerId);
    }
  }
}
