// Fishing lures: the rod's half of the tool-effect system. A lure is an ordinary
// tool effect (charges, recharge, crafter discount all shared with the land charms)
// that only a rod can carry. While charged, a regular fish on the line has a chance
// to come up as the pool's prized fish instead, BEYOND the prized fish the pool
// holds: the angler's regular share pays for it. One hook still lands one fish.
//
// Every regular fish the lure works on spends a charge, lucky or not. Prized fish,
// koi, weeds, boots and empty hooks spend none. Draws no rng (the roll rides the
// catch's own draw, see schoolCatchFor).

import { TOOL_EFFECTS } from '../content/professions';
import { ITEMS } from '../data';
import type { PlayerMeta } from '../sim';
import { bestOwnedGatherToolFor, depleteEffect, ratchetCeilingForUse } from './tools';

/** The chance a charged lure turns a regular fish into the prized one. */
export function fishingLureChance(meta: Pick<PlayerMeta, 'toolEffectSlots'>): number {
  const slot = meta.toolEffectSlots?.fishing;
  if (!slot || slot.durability <= 0) return 0;
  const def = TOOL_EFFECTS[slot.effectId];
  return def?.kind === 'prizedCatch' ? def.bonus : 0;
}

/** Spend the charge of a landed fish the lure worked on. True on the last one. */
export function spendFishingLure(meta: PlayerMeta): boolean {
  const slot = meta.toolEffectSlots?.fishing;
  if (!slot || fishingLureChance(meta) === 0) return false;
  ratchetCeilingForUse(slot, bestOwnedGatherToolFor(meta.inventory, 'fishing', ITEMS).rarity);
  depleteEffect(slot);
  return slot.durability <= 0;
}
