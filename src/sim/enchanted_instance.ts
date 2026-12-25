// Whether one item copy is enchanted: the shared predicate, moved whole out of
// professions/enchanting.ts (which re-exports it) so pure leaves such as
// loadout_gear_match.ts can ask it without that module's SimContext graph.

import type { ItemInstancePayload } from './types';

/** The authoritative already-enchanted read for one instance payload: the
 *  explicit `enchant` marker (written by enchanting.ts resolveApplyEnchant), or, for
 *  legacy enchanted copies that predate the marker, bare rolled.stats WITHOUT
 *  rolled.masterwork (before the masterwork model, applyEnchant was
 *  the ONLY writer of rolled.stats, so bare stats meant enchanted; a
 *  masterwork copy carries rolled.stats without being enchanted and must stay
 *  enchantable exactly like a plain copy). A PERFECTED copy (Masterwrought
 *  phase 12) is the second non-enchant writer of bare rolled.stats: the
 *  Perfecting walk merges the R5 bonus there and never sets rolled.masterwork,
 *  and every Perfected copy post-dates the marker, so a `perfected` copy with
 *  no `enchant` field is unenchanted by construction (reading it as a legacy
 *  enchant refused the Lucent Infusion, the marker's only consumer, on every
 *  real Perfected copy and let a confirmed replace wipe the bonus). This is
 *  what the countEnchantableItem/removeEnchantableItem guards (sim.ts) key
 *  on, so double-enchant prevention holds for both legacy and
 *  marker-carrying copies. */
export function isEnchantedInstance(instance: ItemInstancePayload): boolean {
  // A Riftbound band's bare rolled.stats are its ladder-priced stat line
  // (rift/band_ladder.ts), not an enchant; the rift record is what explains
  // them, the way rolled.masterwork explains a masterwork bake. A band is
  // enchanted exactly when it carries the marker (rift/progression.ts carries
  // the marker through every rebuild and re-adds its bonus).
  if (instance.rift) return instance.enchant !== undefined;
  return (
    instance.enchant !== undefined ||
    (!!instance.rolled?.stats &&
      !instance.rolled.masterwork &&
      instance.perfected !== true &&
      instance.perfectingBonus === undefined)
  );
}
