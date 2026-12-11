// Rank-scaled Rift Essence on rift corpses (docs/design/riftforged-band.md
// "Rift rewards"): inside a ranked rift run, the static essence entries of a
// rift trash or theme boss template are re-priced by the run's rank.
//
//   Trash: the one essence entry rolls at RIFT_TRASH_ESSENCE_CHANCE[rank].
//   Theme boss: a flat RIFT_BOSS_ESSENCE[rank] essence. The template's two
//     essence entries (1, then 0.5) become chance 1 for the first N and chance
//     0 for the rest, so each entry still draws exactly one rng.chance and the
//     draw COUNT per kill is unchanged (a chance-0 entry draws and never hits).
//
// Untouched (null here, so the template's own chances stand): the Buried
// Hoard and treasure vault runs (inst.vault), the Infernal Citadel set-piece
// (isSetPieceRift), hoard mobs (not rift trash or theme boss templates), and
// any mob outside a rift run.
//
// rollLoot (loot/loot_roll.ts) consults this once per kill and reads one
// chance per essence entry, in template order. Draw-free; ctx-read only.

import { RIFT_ESSENCE_ITEM_ID } from '../content/rift/items';
import { RIFT_BOSS_IDS, RIFT_TRASH_IDS } from '../content/rift/mobs';
import type { SimContext } from '../sim_context';
import type { Entity } from '../types';
import { riftRankForBaseLevel } from './ranks';
import { isSetPieceRift } from './rift_gen';
import { RIFT_BOSS_ESSENCE, RIFT_TRASH_ESSENCE_CHANCE } from './riftforged_band';

const TRASH = new Set(RIFT_TRASH_IDS);
const BOSSES = new Set(RIFT_BOSS_IDS);

/** True for the item id whose entries this module re-prices. */
export function isRiftEssenceEntry(itemId: string | undefined): boolean {
  return itemId === RIFT_ESSENCE_ITEM_ID;
}

/** The chance each essence entry of `mob`'s template rolls at, in template
 *  order, or null when the template's own chances stand. An index past the
 *  end of the list also keeps the template chance. */
export function riftRankedEssenceChances(
  ctx: Pick<SimContext, 'riftInstances'>,
  mob: Entity,
): readonly number[] | null {
  const trash = TRASH.has(mob.templateId);
  if (!trash && !BOSSES.has(mob.templateId)) return null;
  const inst = ctx.riftInstances.find((i) => i.mobIds.includes(mob.id));
  if (!inst || inst.vault || isSetPieceRift(inst.seed, inst.baseLevel)) return null;
  const rank = riftRankForBaseLevel(inst.baseLevel);
  if (trash) return [RIFT_TRASH_ESSENCE_CHANCE[rank]];
  const flat = RIFT_BOSS_ESSENCE[rank];
  return [flat >= 1 ? 1 : 0, flat >= 2 ? 1 : 0];
}
