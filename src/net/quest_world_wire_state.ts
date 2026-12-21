import type { TreasureMapRarity } from '../sim/content/treasure_maps';
import type { FactionId } from '../sim/factions';
import { freshFactionCurrencies, freshFactionReputation } from '../sim/factions';
import { sanitizeHeroicMarks } from '../sim/heroic_marks';
import type {
  CannonActionId,
  CannonPoint,
  QuestProgress,
  VehicleSession,
  WeeklyQuestProgress,
  WorldQuestProgress,
} from '../sim/types';
import type { ActivityChoice } from '../sim/world_quest_activity';
import type { NearbyWorldQuestTrace } from '../sim/world_quest_trace_public';
import type { DescentJournalInfo } from '../world_api/delves';
import type { DungeonRunView, HoardBossCueView } from '../world_api/dungeons';
import { fetchDescentDailyBoard, fetchDescentEndlessBoard } from './descent_daily_wire';
import { nextDungeonRun } from './dungeon_run_wire';
import { HoardBossCueMirror } from './hoard_boss_cue_mirror';
import { applyQuestSelfWire } from './quest_snapshot_wire';
import { decodeVehicleSession } from './vehicle_session_wire';
import { decodeActiveWorldBossIds } from './world_boss_snapshot_wire';
import { fetchWorldQuestLeaderboard } from './world_quest_leaderboard_wire';
import { decodeNearbyWorldQuestTraces } from './world_quest_trace_public_wire';

export type QuestWorldCommand =
  | { cmd: 'leave_delve'; save: true }
  | { cmd: 'vehicle_enter'; station: string }
  | { cmd: 'vehicle_action'; action: CannonActionId; x: number; z: number }
  | { cmd: 'vehicle_leave' }
  | { cmd: 'world_quest_puzzle_rotate'; quest: string; tileIndex: number }
  | { cmd: 'world_quest_match3_swap'; quest: string; fromIndex: number; toIndex: number }
  | { cmd: 'world_quest_match3_reset'; quest: string }
  | { cmd: 'world_quest_puzzle_reset'; quest: string }
  | { cmd: 'world_quest_glider_boost' }
  | { cmd: 'world_quest_accuse'; npcId: number }
  | { cmd: 'world_quest_shadow'; action: 'pickpocket' | 'leave'; targetId?: number }
  | { cmd: 'world_quest_start'; quest: string; difficulty: ActivityChoice }
  | { cmd: 'world_quest_reroll'; quest: string }
  | { cmd: 'world_quest_weekly_choose'; quest: string }
  | { cmd: 'world_quest_weekly_commend'; faction: string }
  | { cmd: 'clue_hunt_abandon' }
  | { cmd: 'guild_buy_cosmetic'; offer: string }
  | { cmd: 'lance_brace' }
  | { cmd: 'lance_thrust' }
  | { cmd: 'lance_release' }
  | { cmd: 'allied_hearthstone_attune'; npcId: number }
  | { cmd: 'trick_or_treat'; npcId: number; boo?: true };

/** Cold owner mirrors shared by quest snapshots and world-boss map state. */
export class QuestWorldWireState {
  vehicleSession: VehicleSession | null = null;
  questLog = new Map<string, QuestProgress>();
  questsDone = new Set<string>();
  worldQuestCycle = '';
  worldQuestExpiresAtMs = 0;
  worldQuestTime = 0;
  worldQuestLog: ReadonlyMap<string, WorldQuestProgress> = new Map();
  weeklyQuest: WeeklyQuestProgress | null = null;
  weeklyQuestResetAtMs = 0;
  nearbyWorldQuestTraces: readonly NearbyWorldQuestTrace[] = [];
  factions: Readonly<Record<FactionId, number>> = freshFactionReputation();
  factionCurrencies: Readonly<Record<FactionId, number>> = freshFactionCurrencies();
  /** The Heroic Marks balance mirrored from the `hmarks` self key. */
  heroicMarks = 0;
  worldQuestReplacements: Readonly<Record<string, string>> = Object.freeze({});
  worldQuestRerollCycle = '';
  /** The active clue hunt mirrored from the `cluh` self key (null when none). */
  clueHunt: Readonly<{ huntId: string; step: number }> | null = null;
  /** The read treasure map mirrored from the `tmap` self key (null when none). */
  treasureMap: Readonly<{ rarity: TreasureMapRarity; siteId: string }> | null = null;
  /** The group dungeon run the player stands in, mirrored from the `dgrun`
   *  self key (null outside one); the same object until the run changes. */
  dungeonRun: DungeonRunView | null = null;
  /** The Allied Hearthstone's bound hub mirrored from the `ahs` self key (null when unbound). */
  alliedHearthstoneAttunement: FactionId | null = null;
  /** Client clock mirror of the authoritative Buried Hoard boss telegraphs;
   *  the host feeds it every routed event (ClientWorld's event loop). */
  protected readonly hoardBossCueMirror = new HoardBossCueMirror(() => performance.now());
  private activeWorldBossIds = new Set<string>();
  private questWorldTransport: ((command: QuestWorldCommand) => void) | null = null;
  /** A release was already requested for the undecodable session on the wire. */
  private vehicleReleaseRequested = false;
  private questWorldRestBase = '';

  /** The host's command transport and REST origin, bound once at construction. */
  protected bindQuestWorldWire(restBase: string, send: (command: QuestWorldCommand) => void): void {
    this.questWorldRestBase = restBase;
    this.questWorldTransport = send;
  }

  protected sendQuestWorldCommand(command: QuestWorldCommand): void {
    if (!this.questWorldTransport) {
      throw new Error('Quest world command transport is not configured');
    }
    this.questWorldTransport(command);
  }

  hoardBossCues(): HoardBossCueView[] {
    return this.hoardBossCueMirror?.views() ?? [];
  }

  worldQuestLeaderboard(board: string, page = 0, pageSize?: number, viewer?: string) {
    return fetchWorldQuestLeaderboard(this.questWorldRestBase, board, page, pageSize, viewer);
  }

  /** The descent journal mirrored from the `dlog` self key. */
  descentJournal: DescentJournalInfo = { codex: {}, combos: [], saved: null, twist: '' };

  /** Save a solo descent on a rest floor and leave (IWorldDelves.saveDescent). */
  saveDescent(): void {
    this.sendQuestWorldCommand({ cmd: 'leave_delve', save: true });
  }

  /** Today's Daily board (IWorldDungeons.descentDailyLeaderboard). */
  descentDailyLeaderboard(board: string, viewer?: string) {
    return fetchDescentDailyBoard(this.questWorldRestBase, board, viewer);
  }

  /** An all-time Endless board (IWorldDungeons.descentEndlessLeaderboard). */
  descentEndlessLeaderboard(board: string, viewer?: string) {
    return fetchDescentEndlessBoard(this.questWorldRestBase, board, viewer);
  }

  /** The owner-only quest family plus the world-boss, vehicle and Heroic Marks
   *  mirrors of one self record. Returns true when the Heroic Marks balance
   *  really moved, so the host can repaint balance-priced windows: a marks
   *  credit no longer echoes through the inventory the way a bag item did. */
  applyQuestSelfSnapshot(
    self: Parameters<typeof applyQuestSelfWire>[1] & {
      wba?: unknown;
      vehicle?: unknown;
      dgrun?: unknown;
      hmarks?: unknown;
      dlog?: unknown;
    },
    simTime?: unknown,
  ): boolean {
    applyQuestSelfWire(this, self, simTime);
    if (self.wba !== undefined) this.applyWorldBossWire(self.wba);
    if (self.vehicle !== undefined) this.applyVehicleWire(self.vehicle);
    if (self.dgrun !== undefined) this.dungeonRun = nextDungeonRun(this.dungeonRun, self.dgrun);
    if (self.dlog) this.descentJournal = self.dlog as DescentJournalInfo;
    if (self.hmarks === undefined) return false;
    const marks = sanitizeHeroicMarks(self.hmarks);
    const moved = marks !== this.heroicMarks;
    this.heroicMarks = marks;
    return moved;
  }

  /** Mirror the owner's cannon session. A live server session the client cannot
   *  decode would hide the cannon controls while the server still holds the
   *  movement lock and runs the waves, leaving the player frozen until the line
   *  falls; so the mirror asks the server, once per such session, to release it. */
  private applyVehicleWire(value: unknown): void {
    this.vehicleSession = decodeVehicleSession(value);
    if (value === null || this.vehicleSession !== null) {
      this.vehicleReleaseRequested = false;
      return;
    }
    if (this.vehicleReleaseRequested) return;
    this.vehicleReleaseRequested = true;
    this.questWorldTransport?.({ cmd: 'vehicle_leave' });
  }

  enterVehicle(stationId: string): void {
    this.sendQuestWorldCommand({ cmd: 'vehicle_enter', station: stationId });
  }

  useVehicleAction(action: CannonActionId, point: CannonPoint): void {
    this.sendQuestWorldCommand({ cmd: 'vehicle_action', action, x: point.x, z: point.z });
  }

  leaveVehicle(): void {
    this.sendQuestWorldCommand({ cmd: 'vehicle_leave' });
  }

  rotateWorldQuestPuzzleTile(questId: string, tileIndex: number): void {
    this.sendQuestWorldCommand({ cmd: 'world_quest_puzzle_rotate', quest: questId, tileIndex });
  }

  swapWorldQuestMatch3Tiles(questId: string, fromIndex: number, toIndex: number): void {
    this.sendQuestWorldCommand({
      cmd: 'world_quest_match3_swap',
      quest: questId,
      fromIndex,
      toIndex,
    });
  }

  resetWorldQuestMatch3(questId: string): void {
    this.sendQuestWorldCommand({ cmd: 'world_quest_match3_reset', quest: questId });
  }

  resetWorldQuestPuzzle(questId: string): void {
    this.sendQuestWorldCommand({ cmd: 'world_quest_puzzle_reset', quest: questId });
  }

  accuseWorldQuestSuspect(npcId: number): void {
    this.sendQuestWorldCommand({ cmd: 'world_quest_accuse', npcId });
  }

  boostWorldQuestGlider(): void {
    this.sendQuestWorldCommand({ cmd: 'world_quest_glider_boost' });
  }

  shadowWorldQuestAction(action: 'pickpocket' | 'leave', targetId?: number): void {
    this.sendQuestWorldCommand({
      cmd: 'world_quest_shadow',
      action,
      ...(targetId === undefined ? {} : { targetId }),
    });
  }

  startWorldQuestActivity(questId: string, difficulty: ActivityChoice): void {
    this.sendQuestWorldCommand({ cmd: 'world_quest_start', quest: questId, difficulty });
  }

  abandonClueHunt(): void {
    this.sendQuestWorldCommand({ cmd: 'clue_hunt_abandon' });
  }

  attuneAlliedHearthstone(npcId: number): void {
    this.sendQuestWorldCommand({ cmd: 'allied_hearthstone_attune', npcId });
  }

  canRerollWorldQuest(questId: string): { canReroll: boolean; reason?: string } {
    if (!this.worldQuestCycle) {
      return { canReroll: false, reason: 'No active world quest cycle.' };
    }
    if (this.worldQuestRerollCycle === this.worldQuestCycle) {
      return { canReroll: false, reason: 'Daily world quest reroll already used today.' };
    }
    const progress = this.worldQuestLog.get(questId);
    if (
      progress?.state === 'completed' ||
      progress?.practiceOnly ||
      progress?.glider?.practiceOnly
    ) {
      return { canReroll: false, reason: 'Completed world quests cannot be rerolled.' };
    }
    return { canReroll: true };
  }

  rerollWorldQuest(questId: string): boolean {
    const check = this.canRerollWorldQuest(questId);
    if (!check.canReroll) return false;
    this.sendQuestWorldCommand({ cmd: 'world_quest_reroll', quest: questId });
    return true;
  }

  chooseWeeklyQuest(questId: string): void {
    this.sendQuestWorldCommand({ cmd: 'world_quest_weekly_choose', quest: questId });
  }

  commendWeeklyQuest(factionId: FactionId): void {
    this.sendQuestWorldCommand({ cmd: 'world_quest_weekly_commend', faction: factionId });
  }

  worldBossActive(bossId: string): boolean {
    return this.activeWorldBossIds.has(bossId);
  }

  applyWorldBossWire(value: unknown): void {
    this.activeWorldBossIds = decodeActiveWorldBossIds(value);
  }

  resetQuestWorldWireState(): void {
    this.vehicleSession = null;
    this.vehicleReleaseRequested = false;
    this.worldQuestCycle = '';
    this.worldQuestExpiresAtMs = 0;
    this.worldQuestTime = 0;
    this.worldQuestLog = new Map();
    this.worldQuestReplacements = Object.freeze({});
    this.worldQuestRerollCycle = '';
    this.weeklyQuest = null;
    this.weeklyQuestResetAtMs = 0;
    this.clueHunt = null;
    this.treasureMap = null;
    this.dungeonRun = null;
    this.alliedHearthstoneAttunement = null;
    this.heroicMarks = 0;
    this.nearbyWorldQuestTraces = [];
    this.activeWorldBossIds = new Set();
  }

  /** Unlike owner deltas, public trails clear on every missing or malformed snapshot. */
  applyNearbyWorldQuestTraceSnapshot<
    T extends { self?: unknown; qtraces?: unknown; time?: unknown },
  >(snap: T): T['self'] {
    const self = snap.self as { id?: unknown } | undefined;
    this.nearbyWorldQuestTraces = decodeNearbyWorldQuestTraces(snap.qtraces, self?.id, snap.time);
    return snap.self;
  }
}
