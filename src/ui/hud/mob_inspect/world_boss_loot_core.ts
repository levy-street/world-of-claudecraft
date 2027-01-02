// The mob inspect window's drop table for a WORLD BOSS. A world boss never goes
// through rollLoot: combat/damage.ts skips it and every contributor gets a
// personal roll from rollWorldBossLoot (src/sim/world_boss.ts), whose rules
// differ. This mirrors them for ONE player, the viewer:
//  - entry copper is never paid, so there are no coin rows;
//  - a maxPlayerLevel row is discarded for a player above it, so it is not
//    listed for a viewer who cannot receive it;
//  - at most ONE roll-group item per player per kill, across ALL groups: a later
//    group's win counts only when every earlier group gave this player nothing.
//    All groups are therefore one exclusive box, and a later row's chance is
//    scaled by the odds that the earlier groups missed;
//  - unlessOwned / unlessOwnedItem rows are discarded for a player who already
//    keeps the named item. The window cannot see every store the sim checks, so
//    the row carries the gate as a note instead of guessing.
// Personal loot also applies the class-lock gate; no world boss table has a
// class-locked row (tests/world_boss_loot_core.test.ts pins that).
//
// Pure: no DOM, no rng.

import type { LootEntry } from '../../../sim/types';
import type { MobInspectDropRow, MobInspectLootTable } from './mob_inspect_view';

type ItemEntry = LootEntry & { itemId: string };

function row(entry: ItemEntry, chance: number): MobInspectDropRow {
  const gate = entry.unlessOwned ? entry.itemId : entry.unlessOwnedItem;
  return {
    itemId: entry.itemId,
    chance,
    questId: null,
    normalOnly: false,
    ...(gate ? { unlessOwned: gate } : {}),
  };
}

export function worldBossLootTable(
  entries: readonly LootEntry[],
  viewerLevel: number,
): MobInspectLootTable {
  const qualifies = (e: LootEntry): e is ItemEntry =>
    !!e.itemId && (e.maxPlayerLevel === undefined || viewerLevel <= e.maxPlayerLevel);

  const independent = entries
    .filter((e) => !e.rollGroup)
    .filter(qualifies)
    .map((e) => row(e, e.chance))
    .sort((a, b) => b.chance - a.chance);

  const gear = new Map<string, MobInspectDropRow>();
  let noGearYet = 1;
  for (const name of new Set(entries.flatMap((e) => (e.rollGroup ? [e.rollGroup] : [])))) {
    let won = 0;
    for (const entry of entries) {
      if (entry.rollGroup !== name || !qualifies(entry)) continue;
      won += entry.chance;
      const chance = (gear.get(entry.itemId)?.chance ?? 0) + noGearYet * entry.chance;
      gear.set(entry.itemId, row(entry, chance));
    }
    noGearYet *= Math.max(0, 1 - won);
  }

  const groups: MobInspectLootTable['groups'][number][] = [];
  if (independent.length > 0) {
    groups.push({ exclusive: false, rolls: 0, exact: true, rows: independent });
  }
  if (gear.size > 0) {
    groups.push({ exclusive: true, rolls: 1, exact: true, rows: [...gear.values()] });
  }
  return { coins: [], groups };
}
