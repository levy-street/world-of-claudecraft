// The worn half of the self snapshot (src/net/worn_equipment_wire.ts).

import { describe, expect, it } from 'vitest';
import { applyWornEquipmentWire } from '../src/net/worn_equipment_wire';

const mirror = () => ({
  equipment: { ring1: 'a', ring2: 'b' },
  equipmentInstances: { ring1: { enchant: 'x' } },
});

describe('applyWornEquipmentWire', () => {
  it('reports a trade between two worn slots, which moves nothing in the bags', () => {
    const m = mirror();
    const s = { equip: { ring1: 'b', ring2: 'a' }, einst: { ring2: { enchant: 'x' } } };
    expect(applyWornEquipmentWire(m, s)).toBe(true);
    expect(m).toEqual({ equipment: s.equip, equipmentInstances: s.einst });
  });

  it('reports a change of payload alone, and clears payloads on null', () => {
    const m = mirror();
    expect(applyWornEquipmentWire(m, { einst: null })).toBe(true);
    expect(m).toEqual({ equipment: { ring1: 'a', ring2: 'b' }, equipmentInstances: {} });
  });

  it('keeps the mirror and stays quiet when neither key is sent', () => {
    const m = mirror();
    expect(applyWornEquipmentWire(m, {})).toBe(false);
    expect(m).toEqual(mirror());
  });
});
