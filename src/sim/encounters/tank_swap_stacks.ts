// Held-time tank-swap stacks, shared by Ignivar (Molten Armor) and Nythraxis
// (Dread Curse).
//
// The stacks do not come from the boss's big hit. The tank the boss is
// fighting gains one stack for every TANK_SWAP_STACK_SECONDS it has held him,
// with no limit, and each stack is a source-scoped vulnerability (aura kind
// 'vuln_source') on ALL damage from that boss: melee, the big hit and his
// abilities. Held time is tracked per tank, so a threat flicker costs the
// holder a tick or two rather than resetting or doubling anything.
//
// The held clock only runs while the boss is actually fighting that tank: the
// driver passes `fighting = false` for a window where he keeps his target but
// does not attack (Nythraxis's Aldric transition), and passes a null target
// when he has none. Once the boss targets ANOTHER player, the old tank's
// off-aggro clock runs; at TANK_SWAP_DROP_SECONDS every stack drops at once.
// Regaining aggro before that resets the off-aggro clock and keeps the stacks.
//
// The aura shows the truth to the client: while its owner holds the boss it
// is `permanent` (no countdown, since nothing is running down), and while its
// owner is off-aggro it carries the real time left before the drop, re-pinned
// every tick so it cannot drift from the off-aggro clock. On the drop tick the
// per-player aura pass (which runs first) lets that timer run out and this
// module removes the held time; either way the stacks end on the same tick.
//
// The owner chose these numbers on 2026-11-29 from Monte Carlo runs against
// parsed tanks and real kill lengths: two tanks swapping at three stacks live
// at real healing levels, a lone tank does not.
//
// State lives on the boss's encounter state (the `holds` array the driver
// passes in), never here. Draws no rng, reads no clock.

import type { SimContext } from '../sim_context';
import { type Aura, DT, type Entity, type TankSwapHold, TICK_RATE } from '../types';

/** Seconds of holding the boss per stack. */
export const TANK_SWAP_STACK_SECONDS = 6;
/** Seconds off-aggro (the boss on another player) before every stack drops.
 *  Shorter than the time a tank takes to reach the swap point, so the tank
 *  swapped out is clean before the boss comes back. */
export const TANK_SWAP_DROP_SECONDS = 14;
/** The stack count at which the other tank should taunt. */
export const TANK_SWAP_STACKS = 3;

const STACK_TICKS = TANK_SWAP_STACK_SECONDS * TICK_RATE;
const DROP_TICKS = TANK_SWAP_DROP_SECONDS * TICK_RATE;

/** What the boss's stack aura looks like; the per-stack bonus is the tuning. */
export interface TankSwapAuraSpec {
  id: string;
  name: string;
  school: Aura['school'];
  /** Damage taken from the boss per stack, as a fraction. */
  perStack: number;
  /** Rides the aura for the tooltip (Dread Curse carries its hit fraction). */
  value2?: number;
}

/** Stacks a hold is worth: one per full TANK_SWAP_STACK_SECONDS held. */
export function tankSwapStacks(hold: TankSwapHold): number {
  return Math.floor(hold.heldTicks / STACK_TICKS);
}

/** Live stacks of this boss's swap aura on a player (0 when none). */
export function tankSwapAuraStacks(player: Entity, auraId: string, bossId: number): number {
  const aura = player.auras.find(
    (candidate) => candidate.id === auraId && candidate.sourceId === bossId,
  );
  return aura ? Math.max(1, aura.stacks ?? 1) : 0;
}

function stripAura(ctx: SimContext, player: Entity, boss: Entity, spec: TankSwapAuraSpec): void {
  const before = player.auras.length;
  player.auras = player.auras.filter((aura) => !(aura.id === spec.id && aura.sourceId === boss.id));
  if (player.auras.length === before) return;
  ctx.emit({ type: 'aura', targetId: player.id, name: spec.name, gained: false });
}

/**
 * One encounter tick of the held-time stacks.
 *
 * `players` are the living raiders in the encounter; a hold whose owner is not
 * among them (dead, left the room) is dropped with its aura. `targetId` is the
 * player the boss is on, or null when he has no target. `fighting` is false
 * while he keeps that target without attacking it.
 *
 * Returns true on a tick where the current target gained a stack that put
 * them at or above TANK_SWAP_STACKS: the swap call, raised at the swap point
 * and again on every stack past it.
 */
export function tickTankSwapStacks(
  ctx: SimContext,
  boss: Entity,
  holds: TankSwapHold[],
  spec: TankSwapAuraSpec,
  players: readonly Entity[],
  targetId: number | null,
  fighting: boolean,
): boolean {
  const target =
    targetId === null ? null : (players.find((player) => player.id === targetId) ?? null);
  if (target && fighting && !holds.some((hold) => hold.playerId === target.id)) {
    holds.push({ playerId: target.id, heldTicks: 0, offTicks: 0 });
  }
  let swapCall = false;
  for (let index = holds.length - 1; index >= 0; index--) {
    const hold = holds[index];
    const player = players.find((candidate) => candidate.id === hold.playerId);
    if (!player || player.dead) {
      const gone = ctx.entities.get(hold.playerId);
      if (gone) stripAura(ctx, gone, boss, spec);
      holds.splice(index, 1);
      continue;
    }
    const holding = target !== null && target.id === player.id;
    if (holding) {
      hold.offTicks = 0;
      if (fighting) hold.heldTicks += 1;
    } else if (target !== null) {
      hold.offTicks += 1;
      if (hold.offTicks >= DROP_TICKS) {
        stripAura(ctx, player, boss, spec);
        holds.splice(index, 1);
        continue;
      }
    }
    const stacks = tankSwapStacks(hold);
    if (stacks <= 0) continue;
    let aura = player.auras.find(
      (candidate) => candidate.id === spec.id && candidate.sourceId === boss.id,
    );
    const before = aura ? Math.max(1, aura.stacks ?? 1) : 0;
    if (!aura && !holding) {
      // Something outside this module took the aura off a tank who is not
      // holding the boss: the stacks are gone, so the held time goes too.
      // Only the holder is ever (re)marked.
      holds.splice(index, 1);
      continue;
    }
    if (!aura) {
      ctx.applyAura(player, {
        id: spec.id,
        name: spec.name,
        kind: 'vuln_source',
        remaining: TANK_SWAP_DROP_SECONDS,
        duration: TANK_SWAP_DROP_SECONDS,
        value: stacks * spec.perStack,
        ...(spec.value2 !== undefined ? { value2: spec.value2 } : {}),
        stacks,
        sourceId: boss.id,
        school: spec.school,
        encounterOwned: true,
      });
      aura = player.auras.find(
        (candidate) => candidate.id === spec.id && candidate.sourceId === boss.id,
      );
      if (!aura) continue;
    } else if (stacks !== before) {
      aura.stacks = stacks;
      aura.value = stacks * spec.perStack;
      ctx.emit({ type: 'aura', targetId: player.id, name: aura.name, gained: true });
    }
    // No countdown while the owner holds the boss (or he has no target):
    // nothing is running down. Off-aggro, the aura carries the real time left.
    if (hold.offTicks === 0) {
      aura.permanent = true;
      aura.remaining = TANK_SWAP_DROP_SECONDS;
    } else {
      aura.permanent = undefined;
      aura.remaining = (DROP_TICKS - hold.offTicks) * DT;
    }
    if (holding && stacks > before && stacks >= TANK_SWAP_STACKS) swapCall = true;
  }
  return swapCall;
}
