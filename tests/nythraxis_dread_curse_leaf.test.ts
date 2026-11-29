// Pure-leaf pins for the Dread Curse tank swap (src/sim/nythraxis_dread_curse.ts):
// the tuning literals the Raid Boss Guide quotes, the aura the shared
// held-time module applies, and the stack reader. The live behavior (stacks
// from held time, the off-aggro drop, the swap callout, the amplified hit) is
// exercised against a real Sim in tests/nythraxis_encounter.test.ts.

import { describe, expect, it } from 'vitest';
import {
  TANK_SWAP_DROP_SECONDS,
  TANK_SWAP_STACK_SECONDS,
} from '../src/sim/encounters/tank_swap_stacks';
import {
  NYTHRAXIS_DREAD_CURSE_AURA_ID,
  NYTHRAXIS_DREAD_CURSE_EVERY,
  NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS,
  nythraxisDreadCurseAuraSpec,
  nythraxisDreadCurseHitMaxHp,
  nythraxisDreadCursePerStack,
  nythraxisDreadCurseStacks,
} from '../src/sim/nythraxis_dread_curse';
import type { Entity } from '../src/sim/types';

describe('Nythraxis Dread Curse leaf', () => {
  it('pins the swap tuning literally', () => {
    expect(NYTHRAXIS_DREAD_CURSE_EVERY).toBe(12);
    expect([nythraxisDreadCurseHitMaxHp('normal'), nythraxisDreadCurseHitMaxHp('heroic')]).toEqual([
      0.25, 0.3,
    ]);
    expect(TANK_SWAP_STACK_SECONDS).toBe(6);
    expect(TANK_SWAP_DROP_SECONDS).toBe(14);
    expect(NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS).toBe(3);
    // A tank swapped out is clean before the tank who took over reaches the
    // swap point in turn (3 stacks x 6 s = 18 s), so a taunt never lands on
    // live stacks.
    expect(TANK_SWAP_DROP_SECONDS).toBeLessThan(
      NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS * TANK_SWAP_STACK_SECONDS,
    );
    expect([nythraxisDreadCursePerStack('normal'), nythraxisDreadCursePerStack('heroic')]).toEqual([
      0.35, 0.5,
    ]);
  });

  it('describes the stack aura per tier: shadow, the tier per-stack bonus, the hit riding as value2', () => {
    expect(nythraxisDreadCurseAuraSpec('normal')).toEqual({
      id: 'nythraxis_dread_curse',
      name: 'Dread Curse',
      school: 'shadow',
      perStack: 0.35,
      value2: 0.25,
    });
    expect(nythraxisDreadCurseAuraSpec('heroic')).toEqual({
      id: 'nythraxis_dread_curse',
      name: 'Dread Curse',
      school: 'shadow',
      perStack: 0.5,
      value2: 0.3,
    });
  });

  it('reads this boss stacks only, never another source or another aura', () => {
    const target = {
      auras: [
        { id: NYTHRAXIS_DREAD_CURSE_AURA_ID, sourceId: 5, stacks: 2 },
        { id: NYTHRAXIS_DREAD_CURSE_AURA_ID, sourceId: 6, stacks: 3 },
        { id: 'nythraxis_soul_rend', sourceId: 5, stacks: 9 },
      ],
    } as unknown as Entity;
    expect(nythraxisDreadCurseStacks(target, 5)).toBe(2);
    expect(nythraxisDreadCurseStacks(target, 6)).toBe(3);
    expect(nythraxisDreadCurseStacks(target, 7)).toBe(0);
    const stackless = {
      auras: [{ id: NYTHRAXIS_DREAD_CURSE_AURA_ID, sourceId: 5 }],
    } as unknown as Entity;
    expect(nythraxisDreadCurseStacks(stackless, 5)).toBe(1);
  });
});
