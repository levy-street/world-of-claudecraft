// Crafting resources inside a descent (delve or Rift Descent). Every kill has a
// small chance to leave one batch of a raw resource on the corpse, and deeper
// floors open rarer tiers:
//
//   chance  3% per kill, one batch of 1 to 5 of a single resource
//   tiers   I from floor 1, II from floor 10, III from floor 20, IV from floor 30
//           (the overall floor: Endless floors keep counting past the finale)
//   weight  the newest open tier 50, the one before 30, every older one shares
//           20; renormalized over the tiers that are open
//
// No raid materials, no trophies of named monsters, no shop reagents, no
// crafted intermediates and no tools: raw gathered and skinned stock only.
//
// Determinism: every draw comes from the killer's run-local Votive proc stream
// (votive_effects.ts descentProcRoll), never the shared ctx.rng, so the rest of
// the loot table and every other system see the same draws as before.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now.

import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { Entity, LootSlot } from '../types';
import { descentProcRoll } from './votive_effects';

export const DESCENT_RESOURCES = {
  chance: 0.03,
  batchMin: 1,
  batchMax: 5,
  /** Weight of the newest open tier, the one before it, and all older ones. */
  newestWeight: 50,
  previousWeight: 30,
  olderWeight: 20,
};

export interface DescentResourceTier {
  /** The first overall floor this tier can drop on. */
  fromFloor: number;
  items: readonly string[];
}

export const DESCENT_RESOURCE_TIERS: readonly DescentResourceTier[] = [
  {
    fromFloor: 1,
    items: [
      'copper_ore',
      'ironbark_log',
      'silverleaf_herb',
      'linen_scrap',
      'rough_hide',
      'spider_silk',
      'homespun_cloth',
      'bone_fragments',
      'game_meat',
      'sharp_claw',
      'curved_tusk',
      'venom_gland',
      'wolf_fang',
      'spider_leg',
      'tallow_candle',
    ],
  },
  {
    fromFloor: 10,
    items: [
      'iron_ore',
      'ashwood_log',
      'goldleaf_herb',
      'arcane_dust',
      'fine_iron_ore',
      'fine_ashwood_log',
      'fine_goldleaf_herb',
    ],
  },
  {
    fromFloor: 20,
    items: [
      'thorium_ore',
      'elderwood_log',
      'sunpetal_herb',
      'fine_thorium_ore',
      'fine_elderwood_log',
      'fine_sunpetal_herb',
      'arcane_essence',
    ],
  },
  {
    fromFloor: 30,
    items: [
      'pristine_hide',
      'pristine_silk',
      'pristine_claw',
      'pristine_venom_gland',
      'prime_cut',
      'arcane_shard',
      'resonant_thread',
    ],
  },
];

/** Each open tier's share of a drop on this overall floor, oldest first,
 *  summing to 1. Tiers not yet open are absent. */
export function descentResourceTierWeights(floor: number): number[] {
  const open = DESCENT_RESOURCE_TIERS.filter((t) => floor >= t.fromFloor).length;
  if (open === 0) return [];
  const raw: number[] = [];
  const older = Math.max(0, open - 2);
  for (let i = 0; i < open; i++) {
    if (i === open - 1) raw.push(DESCENT_RESOURCES.newestWeight);
    else if (i === open - 2) raw.push(DESCENT_RESOURCES.previousWeight);
    else raw.push(DESCENT_RESOURCES.olderWeight / older);
  }
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => w / total);
}

/**
 * The resource batch a descent kill leaves on the corpse: at most one, rolled
 * on the killer's run stream. Empty outside a descent (no floor stamped on the
 * mob), for player-owned mobs, and when the killer has no run state.
 */
export function descentResourceDrops(
  ctx: SimContext,
  victim: Entity,
  killer: PlayerMeta,
): LootSlot[] {
  if (victim.kind !== 'mob' || victim.ownerId !== null) return [];
  const floor = victim.descentFloor;
  const b = killer.delveBoons;
  const e = ctx.entities.get(killer.entityId);
  if (!floor || !b || !e) return [];
  if (descentProcRoll(b, e.id) >= DESCENT_RESOURCES.chance) return [];
  const weights = descentResourceTierWeights(floor);
  if (weights.length === 0) return [];
  let pick = descentProcRoll(b, e.id);
  let tier = weights.length - 1;
  for (let i = 0; i < weights.length; i++) {
    if (pick < weights[i]) {
      tier = i;
      break;
    }
    pick -= weights[i];
  }
  const items = DESCENT_RESOURCE_TIERS[tier].items;
  const itemId =
    items[Math.min(items.length - 1, Math.floor(descentProcRoll(b, e.id) * items.length))];
  const span = DESCENT_RESOURCES.batchMax - DESCENT_RESOURCES.batchMin + 1;
  const count =
    DESCENT_RESOURCES.batchMin + Math.min(span - 1, Math.floor(descentProcRoll(b, e.id) * span));
  return [{ itemId, count }];
}
