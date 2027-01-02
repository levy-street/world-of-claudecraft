// World-quest runtime/persistence adapters for the Sim coordinator. State stays
// on each Sim/PlayerMeta instance; only shape construction and normalization live
// here, behind explicit arguments.

import type { CharacterState } from './character_state';
import { type ClueHuntProgress, sanitizeClueCasketsOpened, sanitizeClueHunt } from './clue_scrolls';
import type { TreasureMapProgress } from './content/treasure_maps';
import { WORLD_QUESTS_BY_ID } from './content/world_quests';
import type { FactionId } from './factions';
import {
  freshFactionCurrencies,
  freshFactionReputation,
  sanitizeAlliedHearthstoneAttunement,
  sanitizeFactionCurrencies,
  sanitizeFactionReputation,
} from './factions';
import { type PersonalGliderRecords, sanitizeGliderRecords } from './glider_personal_records';
import {
  type GuildContractProgress,
  sanitizeGuildContractProgress,
  savedGuildContractProgress,
} from './guild_contracts';
import type { PlayerMeta } from './sim';
import type { SimContext } from './sim_context';
import {
  sanitizeTreasureMapFocus,
  savedTreasureMapFocus,
  type TreasureMapFocus,
  takeSetAsideMark,
} from './treasure_map_focus';
import {
  sanitizeTreasureMap,
  sanitizeVaultAttempt,
  sanitizeVaultGuestPayouts,
  type VaultAttempt,
} from './treasure_vault';
import type { Entity, WeeklyQuestProgress, WorldQuestDef, WorldQuestProgress } from './types';
import { sanitizeWeeklyQuestProgress, savedWeeklyQuestProgress } from './weekly_quests';
import { WORLD_BOSSES } from './world_boss';
import { sanitizeWorldQuestReplacements } from './world_quest_reroll';
import {
  activeWorldQuestsForCycle,
  canRerollWorldQuest,
  rerollWorldQuest,
  restoreWorldQuestClaims,
  sanitizeWorldQuestCycle,
  sanitizeWorldQuestProgress,
  worldQuestCycleForResetDay,
} from './world_quests';

export { treasureMapStatusOf } from './treasure_map_focus';
export { nearbyWorldQuestTraces } from './world_quest_trace_public';

export interface WorldQuestPlayerState {
  gliderRecords: PersonalGliderRecords;
  worldQuestCycle: string;
  worldQuestLog: Map<string, WorldQuestProgress>;
  /** Session-only cycle override used by focused dev commands; never persisted. */
  devWorldQuestCycle?: string | null;
  /** The operator world quest block (src/sim/world_quest_block.ts). Server-set
   *  from the account row at join and on an admin change; never persisted in
   *  the character blob, never true offline, never user-settable. */
  worldQuestsBlocked?: boolean;
  /** Puzzle-area entry edges for this session. Never persisted or wired. */
  worldQuestAreas: Set<string>;
  /** Minigame unlocked by the area's physical activator for this session. */
  openWorldQuestPuzzleId: string | null;
  /** Persistent faction standing earned across world quests. */
  factions: Record<FactionId, number>;
  /** Persistent spendable faction currencies earned from world quests. */
  factionCurrencies: Record<FactionId, number>;
  /** The cycle for which the character used their single daily reroll. */
  worldQuestRerollCycle: string;
  /** Personal quest replacement: oldQuestId -> newQuestId for the current cycle. */
  worldQuestReplacements: Record<string, string>;
  /** The weekly emissary's pick (src/sim/weekly_quests.ts); null while none is taken. */
  weeklyQuest: WeeklyQuestProgress | null;
  /** Lantern Hall's weekly contracts (src/sim/guild_contracts.ts); null until the first. */
  guildContracts: GuildContractProgress | null;
  /**
   * Clue Scrolls (src/sim/clue_scrolls.ts). The active hunt cursor (null when
   * none); the world-quest cycle that already paid a scroll ('' when none);
   * the lifetime Treasure Caskets opened (the clueCasketsOpened deed meter).
   * None of the three is touched by a cycle rollover: a hunt survives the
   * daily reset by design, and the paid-cycle mark is what makes the next
   * day's slate a fresh entitlement.
   */
  clueHunt: ClueHuntProgress | null;
  clueScrollCycle: string;
  clueCasketsOpened: number;
  /**
   * Treasure maps (src/sim/treasure_vault.ts): the map read and not yet dug up
   * (null when none). Legacy guest payout counters remain in saves for
   * compatibility with older versions; they no longer restrict rewards.
   */
  treasureMap: TreasureMapProgress | null;
  /** The switch timer and the maps set aside; absent until the first switch. */
  treasureMapFocus?: TreasureMapFocus;
  vaultAttempt: VaultAttempt | null;
  vaultAttemptSeq: number;
  /** This process has persisted the dug map; not serialized. */
  vaultAttemptDurable: boolean;
  vaultGuestCycle: string;
  vaultGuestPayouts: number;
}

export interface WorldQuestRotationCache {
  resetDay: string;
  rotation: Readonly<{ cycle: string; quests: readonly WorldQuestDef[] }>;
}

export function freshWorldQuestPlayerState(): WorldQuestPlayerState {
  return {
    gliderRecords: {},
    worldQuestCycle: '',
    worldQuestLog: new Map(),
    devWorldQuestCycle: null,
    worldQuestAreas: new Set(),
    openWorldQuestPuzzleId: null,
    factions: freshFactionReputation(),
    factionCurrencies: freshFactionCurrencies(),
    worldQuestRerollCycle: '',
    worldQuestReplacements: {},
    weeklyQuest: null,
    guildContracts: null,
    clueHunt: null,
    clueScrollCycle: '',
    clueCasketsOpened: 0,
    treasureMap: null,
    vaultAttempt: null,
    vaultAttemptSeq: 0,
    vaultAttemptDurable: true,
    vaultGuestCycle: '',
    vaultGuestPayouts: 0,
  };
}

export function freshWorldQuestRotationCache(): WorldQuestRotationCache {
  return { resetDay: '', rotation: { cycle: '', quests: [] } };
}

export function currentWorldQuestRotation(
  cache: WorldQuestRotationCache,
  resetDay: string,
): WorldQuestRotationCache['rotation'] {
  if (cache.resetDay !== resetDay) {
    cache.resetDay = resetDay;
    const cycle = worldQuestCycleForResetDay(resetDay);
    cache.rotation = { cycle, quests: activeWorldQuestsForCycle(cycle) };
  }
  return cache.rotation;
}

export function rotationBindings(cache: WorldQuestRotationCache, host: { resetDay: string }) {
  return { currentWorldQuestRotation: () => currentWorldQuestRotation(cache, host.resetDay) };
}

export function restoreWorldQuestState(
  meta: PlayerMeta,
  saved: CharacterState['worldQuests'],
  characterFactions?: CharacterState['factions'],
  savedWeekly?: CharacterState['weeklyQuest'],
  characterFactionCurrencies?: CharacterState['factionCurrencies'],
): void {
  meta.gliderRecords = sanitizeGliderRecords(saved?.gliderRecords);
  meta.factions = freshFactionReputation();
  const rawFactions = characterFactions ?? saved?.factions;
  if (rawFactions) {
    meta.factions = sanitizeFactionReputation(rawFactions);
  }
  meta.factionCurrencies = freshFactionCurrencies();
  const rawCurrencies = characterFactionCurrencies ?? saved?.factionCurrencies;
  if (rawCurrencies) {
    meta.factionCurrencies = sanitizeFactionCurrencies(rawCurrencies);
  }
  meta.worldQuestRerollCycle = '';
  meta.worldQuestReplacements = {};
  meta.weeklyQuest = sanitizeWeeklyQuestProgress(savedWeekly);
  // Clue Scrolls: cycle-independent, restored whatever the board holds. A hunt whose id
  // is no longer in the pool restores to null (a retired hunt returns nothing,
  // by design; sanitizeClueHunt says the same); the step is clamped to the
  // hunt's length. The paid-cycle mark is kept whatever cycle it names: a
  // stale one simply never matches the current cycle again.
  // Lantern Hall's contracts ride the same blob, restored whatever the board holds (a past
  // week's done list rolls over on first read; the lifetime count is what persists).
  meta.guildContracts = sanitizeGuildContractProgress(saved?.guildContracts);
  meta.clueHunt = sanitizeClueHunt(saved?.clueHunt);
  meta.clueScrollCycle = sanitizeWorldQuestCycle(saved?.clueScrollCycle);
  meta.clueCasketsOpened = sanitizeClueCasketsOpened(saved?.clueCasketsOpened);
  meta.treasureMap = sanitizeTreasureMap(saved?.treasureMap);
  const treasureMapFocus = sanitizeTreasureMapFocus(saved?.treasureMapFocus);
  if (treasureMapFocus) meta.treasureMapFocus = treasureMapFocus;
  // The followed rarity is never also set aside: a damaged save holding both would
  // hand the same site and vault seed back after the dig.
  if (meta.treasureMap) takeSetAsideMark(meta, meta.treasureMap.rarity);
  meta.vaultAttempt = sanitizeVaultAttempt(saved?.vaultAttempt, meta.characterId);
  meta.vaultAttemptSeq = Math.max(
    meta.vaultAttempt ? Number(meta.vaultAttempt.id.split(':')[1]) : 0,
    typeof saved?.vaultAttemptSeq === 'number' && Number.isSafeInteger(saved.vaultAttemptSeq)
      ? Math.max(0, saved.vaultAttemptSeq)
      : 0,
  );
  meta.vaultAttemptDurable = true;
  meta.vaultGuestCycle = sanitizeWorldQuestCycle(saved?.vaultGuestCycle);
  meta.vaultGuestPayouts = sanitizeVaultGuestPayouts(saved?.vaultGuestPayouts);
  // The faction-reward Allied Hearthstone keeps its bind across sessions (an
  // unknown hub id restores unbound, so the next use in a hub binds afresh).
  meta.alliedHearthstoneAttunement = sanitizeAlliedHearthstoneAttunement(saved?.alliedHearthstone);
  if (saved) {
    meta.worldQuestCycle = sanitizeWorldQuestCycle(saved.cycle);
    if (typeof saved.rerollCycle === 'string' && saved.rerollCycle === meta.worldQuestCycle) {
      meta.worldQuestRerollCycle = saved.rerollCycle;
      meta.worldQuestReplacements = sanitizeWorldQuestReplacements(
        saved.replacements,
        meta.worldQuestCycle,
      );
    }
    for (const progress of sanitizeWorldQuestProgress(
      saved.progress,
      meta.worldQuestCycle,
      false,
      meta.worldQuestReplacements,
    )) {
      meta.worldQuestLog.set(progress.questId, progress);
    }
  }
  restoreWorldQuestClaims(meta);
}

export function savedWorldQuestState(meta: PlayerMeta): {
  worldQuests?: CharacterState['worldQuests'];
  factions?: CharacterState['factions'];
  factionCurrencies?: CharacterState['factionCurrencies'];
  weeklyQuest?: CharacterState['weeklyQuest'];
} {
  const weekly = savedWeeklyQuestProgress(meta);
  const weeklyPart = weekly ? { weeklyQuest: weekly } : {};
  const hasRep = meta.factions && Object.values(meta.factions).some((v) => v > 0);
  const hasCurrencies =
    meta.factionCurrencies && Object.values(meta.factionCurrencies).some((v) => v > 0);
  const hasReroll =
    meta.worldQuestRerollCycle && meta.worldQuestRerollCycle === meta.worldQuestCycle;
  const hasReplacements =
    hasReroll && meta.worldQuestReplacements && Object.keys(meta.worldQuestReplacements).length > 0;
  const hasClueHunt = meta.clueHunt !== null && meta.clueHunt !== undefined;
  const hasClueCycle = typeof meta.clueScrollCycle === 'string' && meta.clueScrollCycle !== '';
  const hasCaskets = (meta.clueCasketsOpened ?? 0) > 0;
  const gliderRecords = sanitizeGliderRecords(meta.gliderRecords);
  const hasGliderRecords = Object.keys(gliderRecords).length > 0;
  const hasTreasureMap = meta.treasureMap !== null && meta.treasureMap !== undefined;
  const treasureMapFocus = savedTreasureMapFocus(meta);
  const hasVaultAttempt = meta.vaultAttempt !== null && meta.vaultAttempt !== undefined;
  const hasVaultAttemptSeq = meta.vaultAttemptSeq > 0;
  const hasVaultGuest = (meta.vaultGuestPayouts ?? 0) > 0 && !!meta.vaultGuestCycle;
  const guildContracts = savedGuildContractProgress(meta);
  const hearth = sanitizeAlliedHearthstoneAttunement(meta.alliedHearthstoneAttunement);
  if (
    !meta.worldQuestCycle &&
    meta.worldQuestLog.size === 0 &&
    !hasRep &&
    !hasCurrencies &&
    !hasReroll &&
    !hasClueHunt &&
    !hasClueCycle &&
    !hasCaskets &&
    !hasGliderRecords &&
    !hasTreasureMap &&
    !treasureMapFocus &&
    !hasVaultAttempt &&
    !hasVaultAttemptSeq &&
    !hasVaultGuest &&
    !guildContracts &&
    !hearth
  ) {
    return weeklyPart;
  }
  const factionsObj = hasRep ? { ...meta.factions } : undefined;
  const currenciesObj = hasCurrencies ? { ...meta.factionCurrencies } : undefined;
  return {
    ...weeklyPart,
    worldQuests: {
      ...(hasGliderRecords ? { gliderRecords } : {}),
      cycle: meta.worldQuestCycle,
      progress: [...meta.worldQuestLog.values()].map(
        ({
          tracing: _tracing,
          forging: _forging,
          wispMaze: _wispMaze,
          investigation: _investigation,
          shadow: _shadow,
          glider: _glider,
          practiceOnly: _practiceOnly,
          practiceTraceScores: _practiceTraceScores,
          puzzleExpiresAt: _puzzleExpiresAt,
          ...progress
        }) => ({
          ...progress,
          ...(_practiceOnly
            ? { state: 'completed' as const, count: WORLD_QUESTS_BY_ID[progress.questId].count }
            : {}),
          ...(_glider?.practiceOnly ? { state: 'completed' as const, count: 1 } : {}),
          ...(progress.gliderResult === undefined
            ? {}
            : { gliderResult: { ...progress.gliderResult } }),
          ...(progress.forgeResult === undefined
            ? {}
            : { forgeResult: { ...progress.forgeResult } }),
          ...(progress.creditedObjects === undefined
            ? {}
            : { creditedObjects: [...progress.creditedObjects] }),
          ...(progress.puzzleRotations === undefined
            ? {}
            : { puzzleRotations: [...progress.puzzleRotations] }),
          ...(progress.match3Board === undefined ? {} : { match3Board: [...progress.match3Board] }),
          ...(progress.traceScores === undefined
            ? {}
            : { traceScores: progress.traceScores.map((score) => ({ ...score })) }),
          ...(progress.traceResult === undefined
            ? {}
            : { traceResult: { ...progress.traceResult } }),
          ...(_practiceOnly && progress.state === 'active' && _practiceTraceScores
            ? { traceScores: _practiceTraceScores.map((score) => ({ ...score })) }
            : {}),
        }),
      ),
      ...(factionsObj ? { factions: factionsObj } : {}),
      ...(currenciesObj ? { factionCurrencies: currenciesObj } : {}),
      ...(hasReroll ? { rerollCycle: meta.worldQuestRerollCycle } : {}),
      ...(hasReplacements ? { replacements: { ...meta.worldQuestReplacements } } : {}),
      ...(hasClueHunt && meta.clueHunt ? { clueHunt: { ...meta.clueHunt } } : {}),
      ...(hasClueCycle ? { clueScrollCycle: meta.clueScrollCycle } : {}),
      ...(hasCaskets ? { clueCasketsOpened: meta.clueCasketsOpened } : {}),
      ...(guildContracts ? { guildContracts } : {}),
      ...(hasTreasureMap && meta.treasureMap ? { treasureMap: { ...meta.treasureMap } } : {}),
      ...(treasureMapFocus ? { treasureMapFocus } : {}),
      ...(hasVaultAttempt && meta.vaultAttempt ? { vaultAttempt: { ...meta.vaultAttempt } } : {}),
      ...(hasVaultAttemptSeq ? { vaultAttemptSeq: meta.vaultAttemptSeq } : {}),
      ...(hasVaultGuest
        ? { vaultGuestCycle: meta.vaultGuestCycle, vaultGuestPayouts: meta.vaultGuestPayouts }
        : {}),
      ...(hearth ? { alliedHearthstone: hearth } : {}),
    },
    ...(factionsObj ? { factions: factionsObj } : {}),
    ...(currenciesObj ? { factionCurrencies: currenciesObj } : {}),
  };
}

export function worldBossActive(
  entities: ReadonlyMap<number, Entity>,
  entityIds: readonly (number | null)[],
  bossId: string,
): boolean {
  const index = WORLD_BOSSES.findIndex((boss) => boss.templateId === bossId);
  if (index < 0) return false;
  const entityId = entityIds[index];
  if (entityId === null) return false;
  const entity = entities.get(entityId);
  return entity !== undefined && !entity.dead;
}

/** Resolve the coordinator's reroll read without owning player or rotation state. */
export function canRerollWorldQuestForPlayer(
  ctx: SimContext,
  pid: number | undefined,
  questId: string,
): { canReroll: boolean; reason?: string } {
  const meta = ctx.players.get(pid ?? ctx.primaryId);
  if (!meta) return { canReroll: false, reason: 'Player not found.' };
  const player = ctx.entities.get(meta.entityId);
  const level = player?.level ?? 20;
  const cycle = meta.devWorldQuestCycle ?? ctx.currentWorldQuestRotation().cycle;
  return canRerollWorldQuest(meta, questId, cycle, level);
}

/** Resolve the coordinator's reroll command the same way; false for an unknown player. */
export function rerollWorldQuestForPlayer(
  ctx: SimContext,
  pid: number | undefined,
  questId: string,
): boolean {
  const meta = ctx.players.get(pid ?? ctx.primaryId);
  return !!meta && rerollWorldQuest(ctx, meta, questId);
}
