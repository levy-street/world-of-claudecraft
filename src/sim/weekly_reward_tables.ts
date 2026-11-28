// Boss-table eligibility is content-bounded. No character cache or random draws here.
import { HEROIC_DUNGEON_TUNING, PER_BOSS_RAID_HEROIC_FINALES } from './content/dungeon_difficulty';
import { FINDER_ACTIVITIES, finderEncounterBodyIds } from './content/dungeon_finder';
import { HEROIC_BOSS_LOOT, NYTHRAXIS_RAID_BOSS_ID } from './content/heroic_loot';
import {
  NYTHRAXIS_RELOCATED_ITEM_IDS,
  NYTHRAXIS_RELOCATED_TRINKET_IDS,
} from './content/nythraxis_loot';
import { DUNGEONS, ITEMS, MOBS } from './data';
import { RAID_MIN_PLAYERS } from './item_level';
import { heroicLootItemId } from './loot/heroic_item';
import { PER_BOSS_LOCKOUT_RAIDS } from './raid_boss_lockout_id';
import type { PlayerMeta } from './sim';
import type { PlayerClass } from './types';
import { weeklyLootSpecFitsItem } from './weekly_loot_spec';
import { weeklyRewardFitsClass, weeklyRewardItemAllowed } from './weekly_reward_eligibility';
import type { WeeklyChoice, WeeklyPoolId, WeeklyVaultBatch } from './weekly_rewards';

/** Highest recorded clear: 1 normal, 2 heroic (also unlocks normal loot). */
export type WeeklyBossUnlocks = Record<string, number>;

/** The final boss whose clear a dungeon's weekly bookkeeping reads: its heroic
 *  tuning row's, else a per-boss raid's finale (the Smith's Heart, which has no
 *  tuning row: its fights own their Heroic numbers). Undefined for an instance
 *  the vault does not track. */
export function weeklyFinalBossOf(dungeonId: string): string | undefined {
  return (
    HEROIC_DUNGEON_TUNING[dungeonId]?.finalBossId ??
    (PER_BOSS_LOCKOUT_RAIDS.has(dungeonId)
      ? PER_BOSS_RAID_HEROIC_FINALES[dungeonId]?.finalBossId
      : undefined)
  );
}

// The finder owns the authored encounter list, including named mid-bosses that
// intentionally lack boss:true. Match their actual room, including Varkhul's room.
// A raid that locks per boss (the Smith's Heart) has no tuning row but one
// table per boss all the same, each its own per-boss shelf; it reads the
// RELEASED finder rows, so its tables appear the day the raid opens (and offer
// a boss's shelf only once that boss has loot: an empty table is skipped).
export const WEEKLY_BOSS_TABLES = Object.freeze(
  Object.values(DUNGEONS).flatMap((dungeon) => {
    if (weeklyFinalBossOf(dungeon.id) === undefined) return [];
    const encounters = new Set(
      FINDER_ACTIVITIES.filter((activity) => activity.kind !== 'solo').flatMap((activity) =>
        activity.encounters.map((encounter) => encounter.mobId),
      ),
    );
    return (
      [...new Set(dungeon.spawns.map((spawn) => spawn.mobId))]
        // Finder also previews Wildheart trash. A boss flag or authored heroic
        // boss table distinguishes real encounters without relying on names.
        .filter(
          (bossId) =>
            encounters.has(bossId) &&
            (MOBS[bossId]?.boss === true || Object.hasOwn(HEROIC_BOSS_LOOT, bossId)),
        )
        .map((bossId) =>
          Object.freeze({
            bossId,
            dungeonId: dungeon.id,
            category: (dungeon.suggestedPlayers ?? 0) >= RAID_MIN_PLAYERS ? 'raid' : 'dungeon',
          }),
        )
    );
  }),
);

/** A boss made of several placed bodies, as the weekly ledger reads it. */
export interface WeeklyBossBodies {
  /** The encounter's own mob id: the one that owns the boss table. */
  bossId: string;
  /** Every placed body of the encounter, the boss itself first. */
  bodyIds: readonly string[];
}

// A boss of several bodies (FinderEncounter.otherBodyIds: the Mere Hydra's
// three heads) keeps ONE table, keyed on the encounter's own mob id. Its kill
// is the death of the LAST body, whichever head that is, so every body maps to
// the encounter here and recordWeeklyBossKill waits for all of them.
const SEVERAL_BODIED_BOSSES: ReadonlyMap<string, WeeklyBossBodies> = new Map(
  FINDER_ACTIVITIES.filter((activity) => activity.kind !== 'solo').flatMap((activity) =>
    activity.encounters
      .filter((encounter) => encounter.otherBodyIds !== undefined)
      .flatMap((encounter) => {
        const bodies: WeeklyBossBodies = Object.freeze({
          bossId: encounter.mobId,
          bodyIds: finderEncounterBodyIds(encounter),
        });
        return bodies.bodyIds.map((bodyId): [string, WeeklyBossBodies] => [bodyId, bodies]);
      }),
  ),
);

/** The several-bodied boss a mob template is one body of, or undefined for
 *  every ordinary boss and every other mob. */
export function weeklyBossBodies(templateId: string): WeeklyBossBodies | undefined {
  return SEVERAL_BODIED_BOSSES.get(templateId);
}

export function sanitizeWeeklyBossUnlocks(raw: unknown): WeeklyBossUnlocks | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const value = raw as Record<string, unknown>;
  const out: WeeklyBossUnlocks = {};
  for (const { bossId } of WEEKLY_BOSS_TABLES) {
    if (!Object.hasOwn(value, bossId)) continue;
    if (value[bossId] === 1 || value[bossId] === 2) out[bossId] = value[bossId];
  }
  return out;
}

export function weeklyBossTable(id: unknown) {
  return typeof id === 'string' && id.length <= 128
    ? WEEKLY_BOSS_TABLES.find((table) => table.bossId === id)
    : undefined;
}

/** Import only proven final-boss clears, never infer that intermediate bosses died. */
export function historicalWeeklyBossUnlocks(meta: PlayerMeta): WeeklyBossUnlocks {
  const unlocks: WeeklyBossUnlocks = {};
  for (const { bossId, dungeonId } of WEEKLY_BOSS_TABLES) {
    if (weeklyFinalBossOf(dungeonId) !== bossId) continue;
    const clears = meta.deedStats.dungeonClears;
    const tier = clears[`${dungeonId}:heroic`] > 0 ? 2 : clears[dungeonId] > 0 ? 1 : 0;
    if (tier) unlocks[bossId] = tier;
  }
  return unlocks;
}

export function needsWeeklyBossTable(pool: WeeklyPoolId): boolean {
  return (
    pool === 'raid' || pool === 'raid_heroic' || pool === 'dungeon' || pool === 'dungeon_heroic'
  );
}

/**
 * The raid pieces and trinkets relocated off Nythraxis onto the five-man bosses
 * (content/nythraxis_loot.ts) keep their raid identity, so every weekly shelf
 * built from the raid still offers them: Normal copies on Normal, Heroic copies
 * and the trinkets on Heroic, exactly as before the relocation. Shared by the
 * boss-table shelf here and the instance shelves in weekly_rewards.ts.
 */
export function addRelocatedRaidShelf(ids: Set<string>, heroic: boolean): void {
  for (const id of NYTHRAXIS_RELOCATED_ITEM_IDS) ids.add(heroicLootItemId(id, heroic));
  if (heroic) for (const id of NYTHRAXIS_RELOCATED_TRINKET_IDS) ids.add(id);
}

let relocatedRaidIds: ReadonlySet<string> | null = null;

/**
 * Whether an id is one of those relocated raid pieces (either copy) or trinkets.
 * They stay off the five-man weekly shelves even though five-man bosses drop them
 * now: the relocation changed where they drop, not which weekly shelf offers them
 * (the rift clear pools keep them out the same way, rift/loot_pools.ts).
 */
export function isRelocatedRaidPiece(id: string): boolean {
  if (!relocatedRaidIds) {
    const ids = new Set<string>();
    addRelocatedRaidShelf(ids, false);
    addRelocatedRaidShelf(ids, true);
    relocatedRaidIds = ids;
  }
  return relocatedRaidIds.has(id);
}

export function weeklyBossLootPool(
  bossId: string,
  pool: WeeklyPoolId,
  cls: PlayerClass,
  lootSpec?: string,
): string[] {
  const table = weeklyBossTable(bossId);
  if (!table || !needsWeeklyBossTable(pool) || !pool.startsWith(table.category)) return [];
  const heroic = pool.endsWith('_heroic');
  const ids = new Set<string>();
  for (const entry of MOBS[bossId]?.loot ?? []) {
    if (entry.itemId && !entry.questId && entry.chance > 0 && !(heroic && entry.normalOnly))
      ids.add(heroicLootItemId(entry.itemId, heroic));
  }
  if (heroic) {
    for (const entry of HEROIC_BOSS_LOOT[bossId] ?? [])
      if (entry.itemId && !entry.questId && entry.chance > 0) ids.add(entry.itemId);
  }
  if (bossId === NYTHRAXIS_RAID_BOSS_ID) addRelocatedRaidShelf(ids, heroic);
  else if (table.category === 'dungeon')
    for (const id of ids) if (isRelocatedRaidPiece(id)) ids.delete(id);
  return [...ids]
    .filter((id) => {
      const item = ITEMS[id];
      return (
        item &&
        weeklyRewardItemAllowed(item, pool) &&
        weeklyRewardFitsClass(cls, item) &&
        weeklyLootSpecFitsItem(cls, lootSpec, item)
      );
    })
    .sort();
}

/** Only unreserved items; pending saves and hidden legacy items reserve their IDs too. */
export function weeklyAvailableBossTables(
  batch: WeeklyVaultBatch,
  choice: WeeklyChoice,
  cls: PlayerClass,
  lootSpec?: string,
) {
  const tier = choice.pool.endsWith('_heroic') ? 2 : 1;
  const reserved = new Set(batch.choices.map((candidate) => candidate.itemId));
  return WEEKLY_BOSS_TABLES.filter(
    (table) => (batch.bossUnlocks?.[table.bossId] ?? 0) >= tier,
  ).flatMap((table) => {
    const items = weeklyBossLootPool(table.bossId, choice.pool, cls, lootSpec).filter(
      (id) => !reserved.has(id),
    );
    return items.length ? [{ ...table, items }] : [];
  });
}

/** An exhausted slot must not trap the week's other saved rewards. */
export function weeklyBossChoiceExhausted(
  batch: WeeklyVaultBatch,
  choice: WeeklyChoice,
  cls: PlayerClass,
  lootSpec?: string,
): boolean {
  return (
    !!batch.bossUnlocks &&
    needsWeeklyBossTable(choice.pool) &&
    !choice.itemId &&
    !choice.fixed &&
    !choice.opening &&
    !weeklyAvailableBossTables(batch, choice, cls, lootSpec).length
  );
}
