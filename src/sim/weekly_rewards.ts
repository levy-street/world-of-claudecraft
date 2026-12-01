// Weekly choices. The host supplies the same calendar used by the Crucible.
// A completed week earns unopened slots; opening fixes an item after host persistence.

import { bagsFullError } from './bags';
import { HEROIC_DUNGEON_TUNING } from './content/dungeon_difficulty';
import { HEROIC_BOSS_LOOT } from './content/heroic_loot';
import { SEASON2_STOCK } from './content/pvp_honor_season2';
import { DUNGEONS, ITEMS, MOBS } from './data';
import { createNpc } from './entity';
import { VARKHUL_BOSS_ID } from './ignivar_raid_ids';
import { dungeonPlacedBossDead } from './instances/dungeon_gates';
import { instanceLockoutMetas } from './instances/dungeons';
import { RAID_MIN_PLAYERS } from './item_level';
import { grantFreshLoot } from './loot/fresh_quality_grant';
import { heroicLootItemId } from './loot/heroic_item';
import { bossLockoutId, PER_BOSS_LOCKOUT_RAIDS } from './raid_boss_lockout_id';
import type { InstanceSlot, PlayerMeta } from './sim';
import type { SimContext } from './sim_context';
import type { NpcDef } from './types';
import {
  dist2d,
  type Entity,
  IGNIVAR_BOSS_ID,
  INTERACT_RANGE,
  NYTHRAXIS_BOSS_ID,
  type PlayerClass,
} from './types';
import {
  sanitizeWeeklyLootSpec,
  weeklyLootSpecFitsItem,
  weeklyLootSpecForClass,
} from './weekly_loot_spec';
import { weeklyChoiceResolvedForClaim } from './weekly_reward_availability';
import {
  weeklyRewardFitsClass,
  weeklyRewardItemAllowed,
  weeklySavedRewardItemAllowed,
} from './weekly_reward_eligibility';
import { weeklyTableSource } from './weekly_reward_options';
import {
  addRelocatedRaidShelf,
  historicalWeeklyBossUnlocks,
  isRelocatedRaidPiece,
  needsWeeklyBossTable,
  sanitizeWeeklyBossUnlocks,
  type WeeklyBossUnlocks,
  weeklyAvailableBossTables,
  weeklyBossBodies,
  weeklyBossTable,
  weeklyFinalBossOf,
} from './weekly_reward_tables';

// Reserved singleton id (the 1_000_000_x band; see STATIC_WORLD_SERVICE_ENTITY_ID_MIN
// in types.ts): 1_000_000_004 went to the Last Keep spirit healer and 1_000_000_005 to
// the Wyrmwatch harbormaster while this branch was in flight (the harbormaster's spawn
// skips an occupied id, so sharing _005 silently dropped her at the fourth
// release/v0.44.0 base merge), so the keeper takes the next free slot. The healing
// dummies start at _010.
export const WEEKLY_KEEPER_ENTITY_ID = 1_000_000_006;
export const WEEKLY_KEEPER_ID = 'eastbrook_vault_keeper';
export const WEEKLY_POOL_IDS = [
  'raid',
  'raid_heroic',
  'dungeon',
  'dungeon_heroic',
  'world',
  'pvp',
] as const;
export type WeeklyPoolId = (typeof WEEKLY_POOL_IDS)[number];
export const WEEKLY_THRESHOLDS = {
  raid: [1, 2, 3],
  dungeon: [1, 4, 8],
  world: [2, 4, 8],
  pvp: [1, 3, 5],
} as const;
const WEEKLY_RAID_CLEAR_LIMIT = WEEKLY_THRESHOLDS.raid[WEEKLY_THRESHOLDS.raid.length - 1];
// Persisted index order. Append future encounters; never reorder existing entries.
export const WEEKLY_RAID_BOSSES: readonly string[] = [
  NYTHRAXIS_BOSS_ID,
  IGNIVAR_BOSS_ID,
  VARKHUL_BOSS_ID,
];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
// Ten years of earned weeks, with at most twelve choices per week. Only the
// oldest batch is sent in snapshots; a corrupt save cannot grow this unbounded.
export const WEEKLY_BACKLOG_LIMIT = 520;
export interface WeeklyChoice {
  pool: WeeklyPoolId;
  /** Focus captured with the fixed item; absent means all class gear. */
  lootSpec?: string;
  tableId?: string;
  /** Owner-view hint for a legacy fixed roll whose boss source was not recorded. */
  fixed?: true;
  itemId?: string;
  opened?: true;
  /** Runtime only. Never serialized; an unacknowledged item stays off the wire. */
  pendingSave?: true;
  opening?: boolean;
}
export interface WeeklyVaultBatch {
  resetAtMs: number;
  choices: WeeklyChoice[];
  raidUnlocks?: number[];
  bossUnlocks?: WeeklyBossUnlocks;
}
export interface WeeklyRewardState {
  resetAtMs: number;
  /** Independent of equipped talents. Absent means all class gear. */
  lootSpec?: string;
  claimSequence: number;
  /** Best three raid clear difficulties this week, including repeat bosses. */
  raidClears: number[];
  /** Legacy per-boss best difficulty, retained for save compatibility. */
  raids: number[];
  dungeons: number[];
  world: number;
  pvp: number;
  raidUnlocks: number[];
  bossUnlocks?: WeeklyBossUnlocks;
  /** Bosses killed during this reset week; missing on pre-deploy saves. */
  weeklyBossUnlocks?: WeeklyBossUnlocks;
  vaults: WeeklyVaultBatch[];
  overflowed: boolean;
  legacyPending?: number[];
}
export interface WeeklyRewardInfo {
  state: WeeklyRewardState;
  nowMs: number;
  playerLevel: number;
  canClaim: boolean;
  worldQuestsAvailable: boolean;
  readyWeeks: number;
}
export function emptyWeeklyRewards(resetAtMs = 0): WeeklyRewardState {
  return {
    resetAtMs,
    claimSequence: 0,
    raidClears: [],
    raids: WEEKLY_RAID_BOSSES.map(() => 0),
    dungeons: [],
    world: 0,
    pvp: 0,
    raidUnlocks: WEEKLY_RAID_BOSSES.map(() => 0),
    vaults: [],
    overflowed: false,
  };
}
function bounded(n: unknown, max: number): number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? Math.min(n, max) : 0;
}
function bestRaidClearTiers(raw: readonly unknown[]): number[] {
  const best: number[] = [];
  for (const value of raw) {
    const tier = bounded(value, 2);
    if (!tier) continue;
    best.push(tier);
    best.sort((a, b) => b - a);
    if (best.length > WEEKLY_RAID_CLEAR_LIMIT) best.pop();
  }
  return best;
}
export function sanitizeWeeklyRewards(
  raw: unknown,
  publicView = false,
  cls?: PlayerClass,
): WeeklyRewardState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const state = emptyWeeklyRewards(bounded(r.resetAtMs, Number.MAX_SAFE_INTEGER));
  state.claimSequence = bounded(r.claimSequence, Number.MAX_SAFE_INTEGER);
  const lootSpec = cls
    ? weeklyLootSpecForClass(cls, r.lootSpec)
    : sanitizeWeeklyLootSpec(r.lootSpec);
  if (lootSpec) state.lootSpec = lootSpec;
  state.raids = state.raids.map((_, i) => bounded(Array.isArray(r.raids) ? r.raids[i] : 0, 2));
  // Older saves only have the per-boss array. Each nonzero entry represents
  // one known clear; later saves keep repeats in the separate bounded list.
  state.raidClears = bestRaidClearTiers(Array.isArray(r.raidClears) ? r.raidClears : state.raids);
  state.dungeons = Array.isArray(r.dungeons)
    ? r.dungeons
        .slice(0, 8)
        .map((n) => bounded(n, 2))
        .filter(Boolean)
        .sort((a, b) => b - a)
    : [];
  state.world = bounded(r.world, 8);
  state.pvp = bounded(r.pvp, 5);
  state.raidUnlocks = state.raids.map((tier, i) =>
    Math.max(tier, bounded(Array.isArray(r.raidUnlocks) ? r.raidUnlocks[i] : 0, 2)),
  );
  state.overflowed = r.overflowed === true;
  state.bossUnlocks = sanitizeWeeklyBossUnlocks(r.bossUnlocks);
  state.weeklyBossUnlocks = sanitizeWeeklyBossUnlocks(r.weeklyBossUnlocks);
  const legacy = r.legacyPending ?? (!Array.isArray(r.vaults) ? r.pending : undefined);
  if (Array.isArray(legacy))
    state.legacyPending = WEEKLY_POOL_IDS.map((_, i) => bounded(legacy[i], 3));
  if (Array.isArray(r.vaults)) {
    for (const rawBatch of r.vaults.slice(0, WEEKLY_BACKLOG_LIMIT)) {
      if (!rawBatch || typeof rawBatch !== 'object') continue;
      const resetAtMs = bounded(rawBatch.resetAtMs, Number.MAX_SAFE_INTEGER);
      if (!resetAtMs || !Array.isArray(rawBatch.choices)) continue;
      const choices: WeeklyChoice[] = [];
      for (const choice of rawBatch.choices.slice(0, 12)) {
        if (!choice || !WEEKLY_POOL_IDS.includes(choice.pool)) continue;
        const table = weeklyTableSource(choice.tableId);
        const tableFields = table ? { tableId: table.id } : {};
        const fixedFields = publicView && choice.fixed === true ? { fixed: true as const } : {};
        const capturedSpec = sanitizeWeeklyLootSpec(choice.lootSpec);
        const focusFields =
          capturedSpec && (choice.itemId !== undefined || choice.fixed === true)
            ? { lootSpec: capturedSpec }
            : {};
        if (choice.itemId === undefined || (publicView && choice.opened !== true)) {
          choices.push({
            pool: choice.pool,
            ...tableFields,
            ...fixedFields,
            ...focusFields,
            ...(publicView && choice.opening === true ? { opening: true } : {}),
          });
          continue;
        }
        if (typeof choice.itemId !== 'string' || choice.itemId.length > 128) continue;
        const item = ITEMS[choice.itemId];
        if (item && weeklySavedRewardItemAllowed(item, choice.pool))
          choices.push({
            pool: choice.pool,
            ...tableFields,
            ...fixedFields,
            ...focusFields,
            itemId: choice.itemId,
            ...(choice.opened === true ? { opened: true as const } : {}),
          });
      }
      const bossUnlocks = sanitizeWeeklyBossUnlocks(rawBatch.bossUnlocks);
      if (choices.length && !state.vaults.some((batch) => batch.resetAtMs === resetAtMs))
        state.vaults.push({
          resetAtMs,
          choices,
          ...(bossUnlocks !== undefined ? { bossUnlocks } : {}),
          ...(Array.isArray(rawBatch.raidUnlocks)
            ? { raidUnlocks: WEEKLY_RAID_BOSSES.map((_, i) => bounded(rawBatch.raidUnlocks[i], 2)) }
            : {}),
        });
    }
    state.vaults.sort((a, b) => a.resetAtMs - b.resetAtMs);
  }
  return state;
}
export function earnedWeeklyRolls(state: WeeklyRewardState): number[] {
  const earned = WEEKLY_POOL_IDS.map(() => 0);
  const tiers = [state.raidClears, state.dungeons];
  for (const [index, thresholds] of [WEEKLY_THRESHOLDS.raid, WEEKLY_THRESHOLDS.dungeon].entries()) {
    for (const required of thresholds) {
      const tier = tiers[index][required - 1];
      if (tier) earned[index * 2 + (tier === 2 ? 1 : 0)]++;
    }
  }
  earned[4] = WEEKLY_THRESHOLDS.world.filter((n) => state.world >= n).length;
  earned[5] = WEEKLY_THRESHOLDS.pvp.filter((n) => state.pvp >= n).length;
  return earned;
}
export function advanceWeeklyRewards(
  state: WeeklyRewardState,
  nowMs: number,
  nextReset: (now: number) => number,
  available: (pool: WeeklyPoolId) => boolean = () => true,
): void {
  if (!Number.isFinite(nowMs) || nowMs < 0) return;
  if (state.resetAtMs > nowMs) return;
  if (state.resetAtMs > 0) {
    // Direct callers may still pass a pre-deploy state without the weekly map.
    const weeklyBossUnlocks = state.weeklyBossUnlocks ?? state.bossUnlocks ?? {};
    const earned = earnedWeeklyRolls(state);
    const choices: WeeklyChoice[] = [];
    if (state.vaults.length < WEEKLY_BACKLOG_LIMIT) {
      for (const [i, count] of earned.entries()) {
        for (let slot = 0; slot < count; slot++) {
          const pool = WEEKLY_POOL_IDS[i];
          if (available(pool)) choices.push({ pool });
        }
      }
      if (choices.length)
        state.vaults.push({
          resetAtMs: state.resetAtMs,
          choices,
          raidUnlocks: [...state.raidUnlocks],
          bossUnlocks: { ...weeklyBossUnlocks },
        });
    } else if (earned.some(Boolean)) state.overflowed = true;
    state.raids.fill(0);
    state.raidClears = [];
    state.dungeons = [];
    state.world = state.pvp = 0;
    state.weeklyBossUnlocks = {};
  }
  const next = nextReset(nowMs);
  state.resetAtMs = Number.isSafeInteger(next) && next > nowMs ? next : Math.floor(nowMs) + WEEK_MS;
}
export function stateFor(ctx: SimContext, meta: PlayerMeta): WeeklyRewardState {
  meta.weeklyRewards ??= emptyWeeklyRewards();
  const state = meta.weeklyRewards;
  if (state.lootSpec && !weeklyLootSpecForClass(meta.cls, state.lootSpec)) delete state.lootSpec;
  if (!state.bossUnlocks) {
    state.bossUnlocks = historicalWeeklyBossUnlocks(meta);
    for (const [index, bossId] of WEEKLY_RAID_BOSSES.entries()) {
      const tier = state.raidUnlocks[index];
      if (tier) state.bossUnlocks[bossId] = Math.max(state.bossUnlocks[bossId] ?? 0, tier);
    }
  }
  // A missing field identifies a pre-deploy save. Keep its earned slots
  // eligible for this one week, then use only new kills after rollover.
  state.weeklyBossUnlocks ??= { ...state.bossUnlocks };
  if (state.legacyPending) {
    const choices: WeeklyChoice[] = [];
    for (const [i, count] of state.legacyPending.entries()) {
      const pool = WEEKLY_POOL_IDS[i];
      if (!weeklyLootPool(pool, meta.cls).length) continue;
      const rowCount = choices.filter((c) => c.pool.split('_')[0] === pool.split('_')[0]).length;
      for (let n = 0; n < Math.min(count, 3 - rowCount); n++) choices.push({ pool });
    }
    if (choices.length)
      state.vaults.push({ resetAtMs: Math.max(1, state.resetAtMs - WEEK_MS), choices });
    delete state.legacyPending;
  }
  advanceWeeklyRewards(state, ctx.lockoutNowMs(), ctx.weeklyRaidResetMs, (pool) =>
    needsWeeklyBossTable(pool)
      ? weeklyAvailableBossTables(
          { resetAtMs: state.resetAtMs, choices: [], bossUnlocks: state.weeklyBossUnlocks },
          { pool },
          meta.cls,
        ).length > 0
      : weeklyLootPool(pool, meta.cls, state.raidUnlocks).length > 0,
  );
  return state;
}
export function nearWeeklyKeeper(ctx: SimContext, player: Entity): boolean {
  if (player.dead) return false;
  const npc = ctx.entities.get(WEEKLY_KEEPER_ENTITY_ID);
  return (
    npc?.templateId === WEEKLY_KEEPER_ID &&
    !npc.dead &&
    dist2d(player.pos, npc.pos) <= INTERACT_RANGE
  );
}
/** All conversation entry points share the same living, nearby keeper gate. */
export function talkToWeeklyKeeper(ctx: SimContext, npc: Entity, player: Entity): boolean {
  if (npc.templateId !== WEEKLY_KEEPER_ID) return false;
  if (npc.id === WEEKLY_KEEPER_ENTITY_ID && !npc.dead && nearWeeklyKeeper(ctx, player))
    ctx.emit({ type: 'weekly_rewards', pid: player.id });
  return true;
}
export function weeklyRewardInfoFor(ctx: SimContext, pid: number): WeeklyRewardInfo | null {
  const r = ctx.resolve(pid);
  if (!r) return null;
  const state = stateFor(ctx, r.meta);
  const atKeeper = nearWeeklyKeeper(ctx, r.e);
  return {
    state: {
      resetAtMs: state.resetAtMs,
      claimSequence: state.claimSequence,
      ...(state.lootSpec ? { lootSpec: state.lootSpec } : {}),
      world: state.world,
      pvp: state.pvp,
      overflowed: state.overflowed,
      raidClears: [...state.raidClears],
      raids: [...state.raids],
      dungeons: [...state.dungeons],
      raidUnlocks: [...state.raidUnlocks],
      bossUnlocks: { ...state.bossUnlocks },
      weeklyBossUnlocks: { ...state.weeklyBossUnlocks },
      vaults: state.vaults.slice(0, 1).map((batch) => ({
        resetAtMs: batch.resetAtMs,
        // Legacy weeks have no historical snapshot. Use proven lifetime clears
        // until the first new roll freezes them; never infer intermediate kills.
        bossUnlocks: { ...(batch.bossUnlocks ?? state.bossUnlocks) },
        choices: batch.choices.map((choice) => ({
          pool: choice.pool,
          ...(choice.itemId && choice.lootSpec ? { lootSpec: choice.lootSpec } : {}),
          ...(choice.itemId && (!choice.opened || choice.pendingSave)
            ? { fixed: true as const }
            : {}),
          ...(choice.opened && !choice.pendingSave && choice.itemId
            ? {
                itemId: choice.itemId,
                opened: true as const,
                ...(choice.tableId ? { tableId: choice.tableId } : {}),
              }
            : {}),
          ...(choice.opening ? { opening: true } : {}),
        })),
      })),
    },
    playerLevel: r.e.level,
    nowMs: Math.floor(ctx.lockoutNowMs() / 1000) * 1000,
    canClaim: nearWeeklyKeeper(ctx, r.e),
    // Live whenever the previous raid tier holds something this class can wear
    // (every shipped class today); a class with no wearable piece sees the row
    // unavailable rather than an empty roll.
    worldQuestsAvailable: weeklyLootPool('world', r.meta.cls).length > 0,
    readyWeeks: state.vaults.length,
  };
}
// Call from #3847's creditWorldQuest after its once-only completion guard.
// No client command grants progress. Normal story quests never count here.
export function recordWeeklyWorldQuest(ctx: SimContext, pid: number): void {
  const meta = ctx.players.get(pid);
  if (!meta || meta.leaving) return;
  const state = stateFor(ctx, meta);
  state.world = Math.min(8, state.world + 1);
}
/** One PvP win on the vault row; true when the row moved (false at its cap of
 *  five, or for a missing or leaving player), so a caller's notice never lies. */
export function recordWeeklyPvpWin(ctx: SimContext, pid: number): boolean {
  const meta = ctx.players.get(pid);
  if (!meta || meta.leaving) return false;
  const state = stateFor(ctx, meta);
  const before = state.pvp;
  state.pvp = Math.min(5, state.pvp + 1);
  return state.pvp > before;
}
export function recordWeeklyBossKill(
  ctx: SimContext,
  boss: Entity,
  recipients: readonly PlayerMeta[],
  inst: InstanceSlot | null,
): void {
  if (!inst) return;
  // A boss of several bodies (the Mere Hydra) is one table, and it is killed
  // when its last body falls, whichever body that is.
  const bodies = weeklyBossBodies(boss.templateId);
  // That last body may be one that grew back, which pays no kill credit of its
  // own (Entity.regrown) and so arrives with no recipients: the claim's own
  // roster below is then the whole credit list. Any other death with nobody to
  // credit stays what it always was, no credit at all.
  if (recipients.length === 0 && !(bodies && boss.regrown === true)) return;
  const bossId = bodies?.bossId ?? boss.templateId;
  const dungeon = DUNGEONS[inst.dungeonId];
  const finalBossId = weeklyFinalBossOf(inst.dungeonId);
  const table = weeklyBossTable(bossId);
  if (!dungeon || finalBossId === undefined || table?.dungeonId !== inst.dungeonId) return;
  // A per-boss raid (the Smith's Heart) unlocks a boss's shelf only for the
  // raiders not saved to it this week (the lock is stamped after this read,
  // instances/raid_boss_lockout.ts), and credits its raid row per boss there.
  const perBoss = PER_BOSS_LOCKOUT_RAIDS.has(inst.dungeonId);
  const savedLock = perBoss ? bossLockoutId(inst.dungeonId, bossId, inst.difficulty) : null;
  if (bodies && !bodies.bodyIds.every((bodyId) => dungeonPlacedBossDead(ctx, inst, bodyId))) return;
  const raid = (dungeon.suggestedPlayers ?? 0) >= RAID_MIN_PLAYERS;
  const eligible = new Map(recipients.map((meta) => [meta.entityId, meta]));
  for (const meta of instanceLockoutMetas(ctx, inst)) eligible.set(meta.entityId, meta);
  for (const meta of eligible.values()) {
    if (meta.leaving || (!recipients.includes(meta) && !inst.enteredBy.has(meta.entityId)))
      continue;
    if (savedLock !== null && (meta.raidLockouts.get(savedLock) ?? 0) > ctx.lockoutNowMs())
      continue;
    const state = stateFor(ctx, meta);
    const tier = inst.difficulty === 'heroic' ? 2 : 1;
    state.bossUnlocks![bossId] = Math.max(state.bossUnlocks![bossId] ?? 0, tier);
    state.weeklyBossUnlocks![bossId] = Math.max(state.weeklyBossUnlocks![bossId] ?? 0, tier);
    if (perBoss || finalBossId !== bossId) continue;
    if (raid) {
      const i = WEEKLY_RAID_BOSSES.indexOf(bossId);
      if (i >= 0) {
        state.raids[i] = Math.max(state.raids[i], tier);
        state.raidUnlocks[i] = Math.max(state.raidUnlocks[i], tier);
        state.raidClears = bestRaidClearTiers([...state.raidClears, tier]);
      }
    } else {
      state.dungeons = [...state.dungeons, tier].sort((a, b) => b - a).slice(0, 8);
    }
  }
}
// One raid clear of a per-boss raid's boss on the vault's raid row, never the
// dungeon row (instances/raid_boss_lockout.ts settleBossLockoutDeath calls it
// for every raider the kill credits who was not already saved to that boss,
// so a boss pays one clear a week per difficulty, as a Crucible room's lock
// pays its boss once). 1 for Normal, 2 for Heroic.
export function recordWeeklyRaidClear(ctx: SimContext, meta: PlayerMeta, tier: 1 | 2): void {
  const state = stateFor(ctx, meta);
  state.raidClears = bestRaidClearTiers([...state.raidClears, tier]);
}
// Every loot-table id an instance's spawns drop at a difficulty (quest items and
// dead entries excluded); heroic swaps in the generated variant and adds the
// bespoke heroic boss table.
function collectInstanceLoot(
  dungeon: (typeof DUNGEONS)[keyof typeof DUNGEONS],
  difficulty: 'normal' | 'heroic',
  ids: Set<string>,
): void {
  // A five-man shelf never offers the raid pieces relocated onto its bosses
  // (weekly_reward_tables.ts isRelocatedRaidPiece); the raid shelf keeps them.
  const fiveMan = (dungeon.suggestedPlayers ?? 0) < RAID_MIN_PLAYERS;
  const add = (id: string) => {
    if (!(fiveMan && isRelocatedRaidPiece(id))) ids.add(id);
  };
  for (const spawn of dungeon.spawns) {
    for (const entry of MOBS[spawn.mobId]?.loot ?? []) {
      if (
        entry.itemId &&
        !entry.questId &&
        entry.chance > 0 &&
        !(difficulty === 'heroic' && entry.normalOnly)
      )
        add(heroicLootItemId(entry.itemId, difficulty === 'heroic'));
    }
    if (difficulty === 'heroic')
      for (const entry of HEROIC_BOSS_LOOT[spawn.mobId] ?? []) {
        if (entry.itemId && !entry.questId && entry.chance > 0) add(entry.itemId);
      }
    if (spawn.mobId === NYTHRAXIS_BOSS_ID) addRelocatedRaidShelf(ids, difficulty === 'heroic');
  }
}
// Exact catalog shared by preview and claim. Each eligible item is equally likely;
// Class locks are respected; raid-only Crucible cores also qualify.
export function weeklyLootPool(
  pool: WeeklyPoolId,
  playerClass: PlayerClass,
  raidUnlocks?: readonly number[],
  lootSpec?: string,
): string[] {
  const ids = new Set<string>();
  if (pool === 'pvp') {
    // The PvP row pays Warfare Season 2 only (the Warfare entry tier stays an
    // honor purchase); the class filter below keeps it to the viewer's own
    // three spec sets and the season weapons it can wield. Pinned by
    // tests/warfare_season2.test.ts.
    for (const id of SEASON2_STOCK) ids.add(id);
  } else if (pool === 'world') {
    // The world row is the catch-up shelf: every Normal drop of the previous raid
    // tier (Nythraxis, item level 29), ungated by kills because world quests earn
    // it, not the raid. The tier is pinned by tests/weekly_vault_world_row.test.ts.
    for (const dungeon of Object.values(DUNGEONS)) {
      if (HEROIC_DUNGEON_TUNING[dungeon.id]?.finalBossId !== NYTHRAXIS_BOSS_ID) continue;
      collectInstanceLoot(dungeon, 'normal', ids);
    }
  } else {
    const kind = pool.startsWith('raid') ? 'raid' : 'dungeon';
    const difficulty = pool.endsWith('heroic') ? 'heroic' : 'normal';
    for (const dungeon of Object.values(DUNGEONS)) {
      if (
        !HEROIC_DUNGEON_TUNING[dungeon.id] ||
        ((dungeon.suggestedPlayers ?? 0) >= RAID_MIN_PLAYERS ? 'raid' : 'dungeon') !== kind
      )
        continue;
      if (kind === 'raid' && raidUnlocks) {
        const index = WEEKLY_RAID_BOSSES.indexOf(HEROIC_DUNGEON_TUNING[dungeon.id].finalBossId);
        if (index < 0 || (raidUnlocks[index] ?? 0) < (difficulty === 'heroic' ? 2 : 1)) continue;
      }
      collectInstanceLoot(dungeon, difficulty, ids);
    }
  }
  return [...ids]
    .filter((id) => {
      const item = ITEMS[id];
      return (
        item &&
        weeklyRewardItemAllowed(item, pool, false) &&
        weeklyRewardFitsClass(playerClass, item) &&
        weeklyLootSpecFitsItem(playerClass, lootSpec, item)
      );
    })
    .sort();
}
export function claimWeeklyReward(
  ctx: SimContext,
  choiceKey: string,
  pid?: number,
  expectedToken?: string,
): void {
  const r = ctx.resolve(pid);
  if (!r || !nearWeeklyKeeper(ctx, r.e)) return;
  const state = stateFor(ctx, r.meta);
  const batch = state.vaults[0];
  if (
    !batch ||
    batch.resetAtMs > ctx.lockoutNowMs() ||
    state.claimSequence >= Number.MAX_SAFE_INTEGER
  )
    return;
  const eligibleBatch = { ...batch, bossUnlocks: batch.bossUnlocks ?? state.bossUnlocks };
  if (
    batch.choices.some(
      (choice) =>
        choice.pendingSave ||
        ((!choice.opened || !choice.itemId) &&
          !weeklyChoiceResolvedForClaim(
            eligibleBatch,
            choice,
            r.meta.cls,
            r.e.level,
            state.lootSpec,
          )),
    )
  )
    return;
  if (expectedToken !== undefined && expectedToken !== `${state.resetAtMs}:${state.claimSequence}`)
    return;
  const index = batch.choices.findIndex((_, i) => choiceKey === `${batch.resetAtMs}:${i}`);
  const choice = batch.choices[index];
  if (!choice?.itemId) return;
  const item = ITEMS[choice.itemId];
  if (!item || (item.requiredClass && !item.requiredClass.includes(r.meta.cls))) return;
  // Candidates are already fixed. Failed claims cannot reroll or consume the week.
  if (!ctx.canAddItem(choice.itemId, 1, r.e.id)) {
    bagsFullError(ctx, r.e.id);
    return;
  }
  state.vaults.shift();
  state.claimSequence++;
  state.overflowed = false;
  grantFreshLoot(ctx, choice.itemId, 1, r.e.id);
}

export function spawnWeeklyKeeper(ctx: SimContext, def: NpcDef | undefined): void {
  const id = WEEKLY_KEEPER_ENTITY_ID;
  if (!def || ctx.entities.has(id)) return;
  ctx.addEntity(createNpc(id, def, ctx.groundPos(def.pos.x, def.pos.z)));
}

export { setWeeklyLootSpec } from './weekly_reward_focus';
export {
  finishWeeklyRewardOpen,
  isWeeklyRewardOpeningCurrent,
  openWeeklyReward,
  prepareWeeklyRewardOpen,
  type WeeklyRewardOpening,
} from './weekly_reward_open';
