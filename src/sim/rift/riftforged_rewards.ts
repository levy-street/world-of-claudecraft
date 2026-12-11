// The ranked Rift first-clear reward (docs/design/riftforged-band.md "Rift
// rewards"). Runs once per race win, after addRiftClearGearLoot has rolled the
// corpse ladder, for the winning party only (dev portals and losing parties
// never reach it: runs.ts calls it only with a claimed race event).
//
// Per winner, in participant order, straight to the bags (mail if they do
// not fit, rift_reward_delivery.ts): RIFT_FIRST_CLEAR_ESSENCE[tier] essence,
// the RIFT_GEM_DROP_ROLLS gem rolls, and a Rift Core when the winner holds
// neither a Riftforged Band nor a Core. Then once per clear, on the boss
// corpse as ordinary need/greed loot: one transmute pattern roll and one
// vault-boss gear roll, quality-rolled like the clear ladder's own drops.
//
// Draw order (APPEND-ONLY; inserting before any existing draw breaks parity):
//   For each winner (participants with a live PlayerMeta, in order):
//     essence: no draw.
//     for each RIFT_GEM_DROP_ROLLS row, in array order:
//       skipped with NO draw when the offset rank is off the ladder or the
//       row is S-only on a non-S rift; otherwise
//       1. rng.chance(chance, divided by the winner count for perKill rows)
//       on a hit:
//       2. rng.chance(0.5) main (true) vs secondary (false), drawn ONLY when
//          the gem rank has secondary gems (D and C are main only, no draw)
//       3. rng.int(0, colours - 1) over RIFT_MAIN_GEM_COLOURS or
//          RIFT_SECONDARY_GEM_COLOURS, in that array order
//     Rift Core: no draw. Delivery: no draw.
//   Then once per clear:
//     4. one rng.next() partitioned over RIFT_TRANSMUTE_PATTERN_ITEM_IDS at
//        RIFT_TRANSMUTE_PATTERN_CHANCE each (an exclusive group: at most one
//        pattern; index = floor(roll / chance))
//     5. rng.chance(RIFT_FIRST_CLEAR_VAULT_GEAR_CHANCE); on a hit the two
//        rollHoardBossDrop draws (class bias, then the table pick, no class)
//     6. the enemy quality roll over the corpse slots this module added
//        (rollEnemyLootQuality: one tier draw per eligible copy, so only the
//        vault gear piece draws; a pattern is not equipment)
//
// The Dungeon Upgrader's loot multiplier scales the corpse coin only; it never
// touches essence or gems.

import { rollHoardBossDrop } from '../content/hoard_loot';
import { RIFT_ESSENCE_ITEM_ID } from '../content/rift/items';
import type { TreasureMapRarity } from '../content/treasure_maps';
import { rollEnemyLootQuality } from '../loot/enemy_quality';
import { playerHoldsQuestItem } from '../quests/quest_item_presence';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { Entity, RiftTier } from '../types';
import { deliverRiftRewards, type RiftRewardItem } from './rift_reward_delivery';
import {
  RIFT_CORE_ITEM_ID,
  RIFT_FIRST_CLEAR_ESSENCE,
  RIFT_FIRST_CLEAR_VAULT_GEAR_CHANCE,
  RIFT_GEM_DROP_ROLLS,
  RIFT_MAIN_GEM_COLOURS,
  RIFT_SECONDARY_GEM_COLOURS,
  RIFT_TRANSMUTE_PATTERN_CHANCE,
  RIFT_TRANSMUTE_PATTERN_ITEM_IDS,
  RIFTFORGED_BAND_ITEM_ID,
  type RiftGemColour,
  type RiftGemRank,
  riftGemExists,
  riftGemItemId,
  riftGemRankForTier,
  riftGemRankOffset,
} from './riftforged_band';

/** The treasure-map rarity whose hoard tier a first-clear gear roll pays at:
 *  C Tarnished, B and A the plain piece, S Sovereign (the design's table). Not
 *  the inverse of TREASURE_MAP_RIFT_TIER, which would pay B Tarnished. */
export const RIFT_FIRST_CLEAR_GEAR_RARITY: Readonly<Record<RiftTier, TreasureMapRarity>> = {
  C: 'common',
  B: 'epic',
  A: 'epic',
  S: 'legendary',
};

type RngLike = Pick<SimContext['rng'], 'chance' | 'int' | 'next'>;

/** Every gem one winner rolls, in RIFT_GEM_DROP_ROLLS order (see the draw
 *  order above). `winnerCount` divides the perKill chances. */
export function rollRiftFirstClearGems(
  rng: RngLike,
  tier: RiftTier,
  winnerCount: number,
): string[] {
  const gems: string[] = [];
  const own = riftGemRankForTier(tier);
  for (const row of RIFT_GEM_DROP_ROLLS) {
    const rank: RiftGemRank | null = riftGemRankOffset(own, row.offset);
    if (rank === null || (row.sOnly && tier !== 'S')) continue;
    const chance = row.perKill ? row.chance / Math.max(1, winnerCount) : row.chance;
    if (!rng.chance(chance)) continue;
    const hasSecondary = riftGemExists(RIFT_SECONDARY_GEM_COLOURS[0], rank);
    const main = hasSecondary ? rng.chance(0.5) : true;
    const colours: readonly RiftGemColour[] = main
      ? RIFT_MAIN_GEM_COLOURS
      : RIFT_SECONDARY_GEM_COLOURS;
    gems.push(riftGemItemId(colours[rng.int(0, colours.length - 1)], rank));
  }
  return gems;
}

/** Whether a winner is owed a Rift Core: holds neither a band nor a Core in
 *  any recoverable store (bags, bank, vault, worn, mail, market). */
export function riftWinnerNeedsCore(ctx: SimContext, meta: PlayerMeta): boolean {
  return (
    !playerHoldsQuestItem(ctx, meta, RIFTFORGED_BAND_ITEM_ID) &&
    !playerHoldsQuestItem(ctx, meta, RIFT_CORE_ITEM_ID)
  );
}

/** The whole first-clear reward. `lootMultiplier` (the Dungeon Upgrader)
 *  scales the corpse coin only, clamped to [0.5, 2] as before. */
export function awardRiftFirstClearRewards(
  ctx: SimContext,
  boss: Entity,
  tier: RiftTier,
  participants: readonly number[],
  lootMultiplier = 1,
): void {
  const loot = boss.loot ?? { copper: 0, items: [] };
  loot.copper = Math.round(loot.copper * Math.max(0.5, Math.min(2, lootMultiplier)));

  const winners: PlayerMeta[] = [];
  for (const pid of participants) {
    const meta = ctx.players.get(pid);
    if (meta) winners.push(meta);
  }
  for (const meta of winners) {
    const rewards: RiftRewardItem[] = [
      { itemId: RIFT_ESSENCE_ITEM_ID, count: RIFT_FIRST_CLEAR_ESSENCE[tier] },
    ];
    for (const gemId of rollRiftFirstClearGems(ctx.rng, tier, winners.length)) {
      rewards.push({ itemId: gemId, count: 1 });
    }
    if (riftWinnerNeedsCore(ctx, meta)) rewards.push({ itemId: RIFT_CORE_ITEM_ID, count: 1 });
    deliverRiftRewards(ctx, meta, rewards);
  }

  const firstNewSlot = loot.items.length;
  // Draw 4: one exclusive group over the eight patterns.
  const patternRoll = ctx.rng.next();
  const patternIndex = Math.floor(patternRoll / RIFT_TRANSMUTE_PATTERN_CHANCE);
  if (patternIndex < RIFT_TRANSMUTE_PATTERN_ITEM_IDS.length) {
    loot.items.push({ itemId: RIFT_TRANSMUTE_PATTERN_ITEM_IDS[patternIndex], count: 1 });
  }
  // Draw 5: one vault-boss gear piece from the boss theme's hoard table.
  if (ctx.rng.chance(RIFT_FIRST_CLEAR_VAULT_GEAR_CHANCE)) {
    const itemId = rollHoardBossDrop(ctx.rng, boss.templateId, RIFT_FIRST_CLEAR_GEAR_RARITY[tier]);
    loot.items.push({ itemId, count: 1 });
  }
  // Draw 6: quality on the new corpse slots only.
  loot.items = [
    ...loot.items.slice(0, firstNewSlot),
    ...rollEnemyLootQuality(ctx.rng, boss, loot.items.slice(firstNewSlot)),
  ];
  boss.loot = loot;
  if (loot.items.length > 0 || loot.copper > 0) boss.lootable = true;
}
