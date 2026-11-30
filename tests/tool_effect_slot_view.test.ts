// toolEffectSlotViewsOf (src/sim/professions/tool_effect_slot_view.ts), the
// projection moved out of the Sim: the shared frozen empty for no player or
// no slots, one row per slotted gathering profession sorted by id, and the
// self-crafted flag as a boolean that never carries the crafter's name.

import { describe, expect, it } from 'vitest';
import { toolEffectSlotViewsOf } from '../src/sim/professions/tool_effect_slot_view';
import { EMPTY_TOOL_EFFECT_SLOT_VIEWS } from '../src/sim/professions/tools';
import type { PlayerMeta } from '../src/sim/sim';

function meta(name: string, toolEffectSlots?: Record<string, unknown>): PlayerMeta {
  return { name, toolEffectSlots } as unknown as PlayerMeta;
}

describe('toolEffectSlotViewsOf', () => {
  it('returns the shared frozen empty for no player, no slots, or an empty map', () => {
    expect(toolEffectSlotViewsOf(undefined)).toBe(EMPTY_TOOL_EFFECT_SLOT_VIEWS);
    expect(toolEffectSlotViewsOf(meta('Aki'))).toBe(EMPTY_TOOL_EFFECT_SLOT_VIEWS);
    expect(toolEffectSlotViewsOf(meta('Aki', {}))).toBe(EMPTY_TOOL_EFFECT_SLOT_VIEWS);
  });

  it('projects each slotted profession, sorted by id, with the self-crafted flag', () => {
    const rows = toolEffectSlotViewsOf(
      meta('Aki', {
        mining: {
          effectId: 'fx_a',
          durability: 3,
          maxDurability: 10,
          confirmMode: 'always',
          craftedBy: 'Aki',
        },
        herbalism: {
          effectId: 'fx_b',
          durability: 0,
          maxDurability: 5,
          confirmMode: 'never',
          craftedBy: 'Mira',
        },
        logging: { effectId: 'fx_c', durability: 2, maxDurability: 2, confirmMode: 'never' },
      }),
    );
    expect(rows.map((r) => r.professionId)).toEqual(['herbalism', 'logging', 'mining']);
    expect(rows[2]).toEqual({
      professionId: 'mining',
      effectId: 'fx_a',
      charges: 3,
      maxCharges: 10,
      confirmMode: 'always',
      selfCrafted: true,
    });
    expect(rows[0].selfCrafted).toBe(false);
    expect(rows[1].selfCrafted).toBe(false);
    // The provenance is a boolean only: no row carries a crafter's name.
    expect(JSON.stringify(rows)).not.toContain('Mira');
  });
});
