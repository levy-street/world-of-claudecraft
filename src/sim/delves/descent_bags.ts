// Bags inside a descent (delve or Rift Descent). A rare kill leaves one bag on
// the corpse, and deeper floors open bigger ones:
//
//   chance  0.5% per kill, 3% for elites and bosses, one bag
//   plain   a separate 5% roll per kill for one of the starter bags (Linen
//           Pouch, Traveler's Knapsack, Burlap Reagent Pouch), any floor
//   tiers   Wolfhide Satchel from floor 1, Gravewoven Bag from floor 10,
//           Fogbinder's Duffel and Necromancer's Reagent Satchel from floor 20,
//           Wayfarer's Backpack from floor 30 (the overall floor: Endless
//           floors keep counting past the finale)
//   weight  the same split as resources (descent_resources.ts): the newest open
//           tier 50, the one before 30, every older one shares 20
//
// The rare roll uses only bags that already drop from monsters elsewhere, and
// the plain roll only the three vendor starter bags: tailored, faction and
// referral bags stay with their own sources.
//
// Determinism: every draw comes from the killer's run-local Votive proc stream
// (votive_effects.ts descentProcRoll), never the shared ctx.rng.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now.

import { MOBS } from '../data';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { Entity, LootSlot } from '../types';
import { DESCENT_RESOURCES } from './descent_resources';
import { descentProcRoll } from './votive_effects';

export const DESCENT_BAGS = {
  chance: 0.005,
  eliteChance: 0.03,
  /** The separate starter-bag roll, every kill, any floor. */
  plainChance: 0.05,
};

/** The vendor starter bags the plain roll picks from, evenly. */
export const DESCENT_PLAIN_BAGS: readonly string[] = [
  'linen_pouch',
  'travelers_knapsack',
  'burlap_reagent_pouch',
];

export interface DescentBagTier {
  /** The first overall floor this tier can drop on. */
  fromFloor: number;
  items: readonly string[];
}

export const DESCENT_BAG_TIERS: readonly DescentBagTier[] = [
  { fromFloor: 1, items: ['wolfhide_satchel'] },
  { fromFloor: 10, items: ['gravewoven_bag'] },
  { fromFloor: 20, items: ['mistcallers_duffel', 'necromancers_reagent_satchel'] },
  { fromFloor: 30, items: ['wayfarers_backpack'] },
];

/** Each open bag tier's share of a drop on this overall floor, oldest first. */
export function descentBagTierWeights(floor: number): number[] {
  const open = DESCENT_BAG_TIERS.filter((t) => floor >= t.fromFloor).length;
  if (open === 0) return [];
  const older = Math.max(0, open - 2);
  const raw: number[] = [];
  for (let i = 0; i < open; i++) {
    if (i === open - 1) raw.push(DESCENT_RESOURCES.newestWeight);
    else if (i === open - 2) raw.push(DESCENT_RESOURCES.previousWeight);
    else raw.push(DESCENT_RESOURCES.olderWeight / older);
  }
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => w / total);
}

/**
 * The bags a descent kill leaves on the corpse: at most one starter bag and
 * one rare bag, rolled on the killer's run stream. Empty outside a descent (no floor stamped on the mob),
 * for player-owned mobs, and when the killer has no run state.
 */
export function descentBagDrops(ctx: SimContext, victim: Entity, killer: PlayerMeta): LootSlot[] {
  if (victim.kind !== 'mob' || victim.ownerId !== null) return [];
  const floor = victim.descentFloor;
  const b = killer.delveBoons;
  const e = ctx.entities.get(killer.entityId);
  if (!floor || !b || !e) return [];
  const out: LootSlot[] = [];
  if (descentProcRoll(b, e.id) < DESCENT_BAGS.plainChance) {
    const n = DESCENT_PLAIN_BAGS.length;
    const plain = DESCENT_PLAIN_BAGS[Math.min(n - 1, Math.floor(descentProcRoll(b, e.id) * n))];
    out.push({ itemId: plain, count: 1 });
  }
  const template = MOBS[victim.templateId];
  const chance = template?.elite || template?.boss ? DESCENT_BAGS.eliteChance : DESCENT_BAGS.chance;
  if (descentProcRoll(b, e.id) >= chance) return out;
  const weights = descentBagTierWeights(floor);
  if (weights.length === 0) return out;
  let pick = descentProcRoll(b, e.id);
  let tier = weights.length - 1;
  for (let i = 0; i < weights.length; i++) {
    if (pick < weights[i]) {
      tier = i;
      break;
    }
    pick -= weights[i];
  }
  const items = DESCENT_BAG_TIERS[tier].items;
  const itemId =
    items[Math.min(items.length - 1, Math.floor(descentProcRoll(b, e.id) * items.length))];
  out.push({ itemId, count: 1 });
  return out;
}
