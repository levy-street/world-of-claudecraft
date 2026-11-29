// Test fixture: park the held-time tank-swap stacks (Dread Curse on Nythraxis,
// Molten Armor on Ignivar; src/sim/encounters/tank_swap_stacks.ts) for
// scenarios that are not about them.
//
// The stacks have no cadence timer to park at 999 the way the hits do: a tank
// gains one per TANK_SWAP_STACK_SECONDS of holding the boss, so a lone-tank
// scenario would otherwise pick up an ever-growing vulnerability (and the
// first application re-derives the tank's stats, undoing a hand-set maxHp).
// This seeds every current player with a hold so far below zero that no stack
// is reached within any test. Call it after the players exist and the
// encounter state is initialized; call it again if a parked player spent
// TANK_SWAP_DROP_SECONDS off-aggro (the hold is dropped like any other).

import type { Sim } from '../../src/sim/sim';
import type { Entity, TankSwapHold } from '../../src/sim/types';

const PARKED_HELD_TICKS = -1e9;

export function parkTankSwapStacks(sim: Sim, boss: Entity): void {
  let holds: TankSwapHold[];
  if (boss.nythraxis) {
    boss.nythraxis.dreadCurseHolds ??= [];
    holds = boss.nythraxis.dreadCurseHolds;
  } else if (boss.ignivar) {
    boss.ignivar.moltenArmorHolds ??= [];
    holds = boss.ignivar.moltenArmorHolds;
  } else {
    throw new Error('parkTankSwapStacks: the boss has no encounter state yet');
  }
  for (const meta of sim.players.values()) {
    const existing = holds.find((hold) => hold.playerId === meta.entityId);
    if (existing) existing.heldTicks = PARKED_HELD_TICKS;
    else holds.push({ playerId: meta.entityId, heldTicks: PARKED_HELD_TICKS, offTicks: 0 });
  }
}
