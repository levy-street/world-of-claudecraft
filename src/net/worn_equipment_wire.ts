// The worn half of the self snapshot: which item sits in each slot (`equip`) and the
// per-copy payload of each worn piece (`einst`). Both are deltas, so an absent key
// keeps the mirror. An `einst` of null means no worn piece carries a payload.

import type { EquipSlot, ItemInstancePayload } from '../sim/types';

interface WornEquipmentMirror {
  equipment: Partial<Record<EquipSlot, string>>;
  equipmentInstances: Partial<Record<EquipSlot, ItemInstancePayload>>;
}

interface WornEquipmentWire {
  equip?: Partial<Record<EquipSlot, string>>;
  einst?: Partial<Record<EquipSlot, ItemInstancePayload>> | null;
}

/** Decode both keys. True when either moved, so the open windows repaint: two worn
 *  slots can trade places (a saved build) with no bag change to announce it. */
export function applyWornEquipmentWire(mirror: WornEquipmentMirror, s: WornEquipmentWire): boolean {
  if (s.equip !== undefined) mirror.equipment = s.equip;
  if (s.einst !== undefined) mirror.equipmentInstances = s.einst ?? {};
  return s.equip !== undefined || s.einst !== undefined;
}
