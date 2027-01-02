// "Are these two players in the same place, as far as instance walls go?" One answer for
// an effect that moves or reaches an ally (the Muster Grapnel's haul,
// combat/balgath_trinkets.ts). Each kind of instance keeps its own claim pool, so a check
// written against the dungeon slots alone reads a rift or a delve as no instance at all.
// Draws no rng.

import { DUNGEON_X_THRESHOLD, isDelvePos, isRiftPos } from '../data';
import { riftInstanceAtPos } from '../rift/runs';
import type { SimContext } from '../sim_context';
import type { Entity } from '../types';
import { instanceInfoAt } from './dungeons';

/**
 * True when both players stand in the open world, or both inside the same live claim: one
 * dungeon or raid slot, one rift floor, one delve run. The PvP venues (arena, battleground,
 * the Yumi maze) hold no such claim and always answer false.
 */
export function shareInstanceSpace(ctx: SimContext, a: Entity, b: Entity): boolean {
  const inside = a.pos.x > DUNGEON_X_THRESHOLD;
  if (inside !== b.pos.x > DUNGEON_X_THRESHOLD) return false;
  if (!inside) return true;
  if (isRiftPos(a.pos.x)) {
    const rift = riftInstanceAtPos(ctx, a.pos);
    return rift !== null && rift === riftInstanceAtPos(ctx, b.pos);
  }
  if (isDelvePos(a.pos.x)) {
    const run = ctx.delveRunForPlayer(a.id);
    return run !== null && run === ctx.delveRunForPlayer(b.id);
  }
  const slotA = instanceInfoAt(ctx, a.pos);
  const slotB = instanceInfoAt(ctx, b.pos);
  return (
    slotA !== null &&
    slotB !== null &&
    slotA.slot === slotB.slot &&
    slotA.dungeonId === slotB.dungeonId
  );
}
