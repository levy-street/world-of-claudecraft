import type { BuddyKey } from './content/buddies';
import type { PendingDifficultyChange } from './instances/difficulty_selection';
// SimContext: the shared seam every extracted game-system module talks to instead
// of reaching into the 17.5k-line `Sim` monolith.
//
// Session S0b DEFINES this seam and threads it through the tick path; it MOVES NO
// behavior. Every callback below ROUTES to a method that still lives on `Sim`
// (the "points-at = Sim" column of 02-WORKING-MEMORY.md's callback registry). As a
// later slice extracts an owner, it reimplements that callback inside its own module
// WITHOUT renaming it here, so consumers never change. Treat the surface as
// APPEND-ONLY: add callbacks, never repurpose or rename one.
//
// This module is `src/sim`-pure: it imports only sibling sim types (no render/ui/
// game/net/DOM/Three, no `Math.random`/`Date.now`), so it runs unchanged in Node,
// the browser, and the headless RL env (enforced by tests/architecture.test.ts).

import type { AccountCosmetics } from '../world_api';
import type { Collider } from './colliders';
import type { FrozenOrbState } from './combat/frozen_orb';
import type { LetterDef } from './content/letters';
import type { TalentModifiers } from './content/talents';
import type { CourierAccountExchange, CourierBankExchange } from './courier';
import type { DeedRuntime } from './deeds';
import type { DelayedEvent, GroundAoE } from './entity_roster';
import type { GuildBankState } from './guild_bank';
import type { InventoryGrantOptions } from './inventory_grant';
import type { PendingLootRoll } from './loot/loot_roll';
import type { MarketListing } from './market';
import { materialItemIds } from './material_ids';
import type { MusterArmyState } from './mirefen_muster';
import type { MobScanCounters } from './mob/scan_counters';
import type { ObjectMoves } from './moved_objects';
import type { CommissionOrder } from './professions/commission_order';
import type { FeastState } from './professions/feast';
import type { PendingProjectile } from './projectile_travel';
import type { HillState } from './pvp/hill';
import type { HillSpotProbe } from './pvp/hill_rules';
import type { WorldPvpBooks } from './pvp/world_pvp';
import type { NaturalRiftPortal } from './rift/portals';
import type { RiftEvent, RiftInstance } from './rift/types';
import type { Rng } from './rng';
import type { SeasonalWorldState } from './seasonal/seasonal_state';
import type {
  ArenaMatch,
  ArenaQueueUnit,
  DuelState,
  FiestaState,
  InstanceSlot,
  ItemUseResult,
  JoinableChannel,
  Party,
  PendingMobRespawn,
  PetState,
  PlayerMeta,
  ResolvedAbility,
  TradeSession,
} from './sim';
import type { BgMatch, BgQueueGroup } from './social/battleground';
import type { BgOutcomeRecord } from './social/battleground_outcomes';
import type { BgProposal } from './social/battleground_proposal';
import type { CardDuelMatch } from './social/card_duel';
import type { FinderFormationUnit } from './social/party';
import type { SpatialGrid } from './spatial';
import type {
  AbilityDef,
  Aura,
  CrowdControlDrCategory,
  DamageEventKind,
  DeedStatKey,
  DelveRun,
  DungeonDifficulty,
  Entity,
  EquipSlot,
  ErrorReason,
  EscortRunState,
  GatherNodeDef,
  InventoryUnit,
  ItemInstancePayload,
  PendingResurrection,
  PlayerClass,
  PullTimer,
  QuestProgress,
  ReadyCheck,
  RiftEntryMode,
  SetProc,
  SimConfig,
  SimEvent,
  SkinCatalog,
  StationDef,
  StoragePrices,
  VaultConsumptionAdmission,
  VaultConsumptionReservation,
  VaultConsumptionTake,
  Vec3,
  WorldQuestDef,
} from './types';
import { splitVaultTakesBySigner } from './vault_material_sources';

/** Shared inert success handle for hosts with no durable audit sink. Reused by
 *  reference so offline/headless vault actions allocate no reservation object. */
export const INERT_VAULT_CONSUMPTION_RESERVATION: VaultConsumptionReservation = Object.freeze({
  commit(): void {},
  cancel(): void {},
});

export const inertVaultConsumptionAdmission: VaultConsumptionAdmission = () =>
  INERT_VAULT_CONSUMPTION_RESERVATION;

export type RuntimeSimConfig = Required<
  Omit<
    SimConfig,
    | 'noPlayer'
    | 'world'
    | 'perfLap'
    | 'respawnSeconds'
    | 'storagePrices'
    | 'vaultConsumptionAdmission'
    | 'courierBankExchange'
    | 'courierAccountExchange'
    | 'gathererIdentity'
    | 'mintItemGuid'
    // Deliberately NOT defaulted: undefined is the "no day/night clock" world
    // (dayNightPhase() answers null), which tests and the RL env rely on.
    | 'dayNightNowMs'
  >
> &
  Pick<SimConfig, 'world' | 'perfLap' | 'respawnSeconds' | 'mintItemGuid' | 'dayNightNowMs'> & {
    vaultOpenNeedsSave?: boolean;
    vaultRewardNeedsSave?: boolean;
    /** A natural rift portal asks Standard or Descent before entry (the server and
     * offline play set it; tests and parity drives leave it off, so walk-in and
     * click still enter the race directly there). */
    riftRunChoice?: boolean;
  };

export interface DamageResolution {
  landedHpLoss: number;
  /** Input: the descent Votive this hit is credited to (a Votive DoT's tick,
   *  delves/votive_effects.ts votiveDotCredit); carried onto the damage event. */
  votiveCredit?: string;
}

// Live primitive views onto the running Sim. These are GETTERS, not snapshots:
// `time`/`tickCount` advance every tick, and the `rng`/`entities` identities are
// shared so a consumer observes the same mutable world the Sim does (the engine
// mutates entities in place under the refactor's immutability waiver).
export interface SimContextPrimitives {
  readonly rng: Rng;
  readonly time: number;
  readonly tickCount: number;
  readonly entities: Map<number, Entity>;
  // Read-write: entity_roster.ts bumps it on every add/drop; it is the
  // IWorld.entityRosterVersion the offline world exposes.
  entityRosterVersion: number;
  // Live player roster (keyed by entity id). Stays a Sim field; exposed here so the
  // moved party machine (A1) resolves member names/metas through the seam.
  readonly players: Map<number, PlayerMeta>;
  // The session's account cosmetics view (offline: the Sim's own mirror; the
  // server seeds the primary session's). Writable so a sibling module can
  // grant into it (dev_commands' /dev mountskins); replaced whole, never
  // mutated in place, so consumers can diff by identity. On the SERVER this is
  // one realm-wide field, never per-account state: no server-side ownership
  // decision may read it (the session's own accountCosmetics is the authority),
  // or a dev grant on a dev-enabled realm would become a cross-account cheat.
  accountCosmetics: AccountCosmetics;
  /** Static crafting stations owned by this Sim's authored world bundle. */
  readonly stationPlacements: readonly StationDef[];
  /** Gameplay objects this Sim's authored world moved (sim/moved_objects.ts):
   *  farm beds, practice dummies, gather nodes, dungeon doors. Undefined for
   *  the built-in world, so every resolver returns the shipped row. */
  readonly objectMoves?: ObjectMoves;
  /** This Sim's authored world graveyards: spirit release AND /unstuck pick the
   *  nearest of these (spirit.ts ghostGraveyard), so a custom map never sends a
   *  player to a built-in yard. Empty when the world authors none. The built-in
   *  world's rows are OVERWORLD_GRAVEYARDS. */
  readonly graveyards: readonly { x: number; z: number }[];
  /** This Sim's authored world player start: the respawn anchor when the world
   *  has no graveyards (PLAYER_START for the built-in world). */
  readonly playerStart: { x: number; z: number };
  // The local / RL player id (single-player + renderer contexts). Reassigned on the
  // first join and on the primary's departure, so it is a LIVE getter, not a snapshot.
  // Stays a Sim field; the moved raid-marker `markerFor` (T1) reads it through the seam.
  readonly primaryId: number;
  // The mastery-reset notice fast path (phase 16): a LIVE counter of players
  // whose load-time reset flagged a pending authored notice. The load branch
  // (Sim.addPlayer) increments; the mail-phase sweep
  // (professions/mastery_reset.ts) early-returns at zero (one integer read per
  // tick instead of an O(players) walk), drains on the very next tick
  // otherwise, and re-zeroes after its walk so a pending player who left
  // before the sweep cannot leave the fast path armed forever. The backing
  // object stays on Sim, mutated in place.
  readonly masteryResetNoticeCounter: { pending: number };
  // Social-invite maps owned by the trade (G2) and duel (A2) slices. The party
  // machine (A1) reads them for hasPendingSocialInvite's cross-system pending check
  // and lazily expires entries in place, so these are LIVE views: the backing fields
  // stay on Sim (mutated in place), like E1's delayedEvents/groundAoEs.
  readonly tradeInvites: Map<number, { fromPid: number; expires: number }>;
  readonly duelInvites: Map<number, { fromPid: number; expires: number }>;
  // Live placed shared feasts, keyed by entity id (professions/feast.ts).
  // A LIVE view like the invite maps above: the backing field stays on Sim,
  // mutated in place. TRANSIENT by design: never serialized anywhere (the
  // feast module's header owns the rationale).
  readonly feasts: Map<number, FeastState>;
  // The monotonically increasing entity-id counter (I1). Read-write so spawners (I1's
  // claimInstance) allocate ids exactly as `this.nextId++` did on Sim.
  nextId: number;
  // Spatial indexes kept roster-exact alongside `entities` (E1). Stay public on Sim
  // too (server/game.ts queries them); exposed here as live views for the roster ops.
  readonly grid: SpatialGrid;
  readonly playerGrid: SpatialGrid;
  // Sim-owned tick-prologue collections (E1). The drains (drainDelayedEvents /
  // tickGroundAoEs) live in entity_roster; the SCHEDULING push sites stay on Sim
  // (N1/M3 delayed events, C1/C4b ground AoEs), so the fields stay on Sim and are
  // reached here as live views. `delayedEvents` is read-write (the drain reassigns
  // the pending list); `groundAoEs` is mutated in place (splice), so read-only.
  delayedEvents: DelayedEvent[];
  // In-flight projectiles (projectile_travel.ts): launched by the ranged combat
  // paths, stepped toward their live targets in the tick prologue and resolved on the
  // tick they arrive. Read-write (the advance reassigns the pending list), like
  // delayedEvents.
  pendingProjectiles: PendingProjectile[];
  readonly groundAoEs: GroundAoE[];
  // Live frost-mage Frostglobes (combat/frozen_orb.ts): released by the cast's
  // frozenOrb effect, drifted/pulsed by tickFrozenOrbs in the tick prologue.
  // Mutated in place (push/splice) like groundAoEs, so read-only.
  readonly frozenOrbs: FrozenOrbState[];
  // dungeon-door registry (I1) appended to on dungeon_door spawn; null until built.
  // Read-write: I1's updateDoorTriggers lazily assigns the array on first build.
  dungeonDoorIds: number[] | null;
  // The dungeon-instance slot pool (I1), seeded in the Sim ctor. The dungeons module
  // reads/finds/iterates it and mutates slot fields in place; the array identity
  // stays Sim-owned (like delayedEvents/groundAoEs), so this is a live read-only view.
  readonly instances: InstanceSlot[];
  // Session-only leader requests, one per initiating player, cleared on departure.
  readonly pendingDifficultyChanges: Map<number, PendingDifficultyChange>;
  // Session-only manual-reset cooldowns keyed by durable character identity and
  // dungeon id. Unlike party instance keys, these survive relogs and party reforming.
  readonly dungeonResetLocks: Map<string, { availableAt: number; claimId: number }>;
  // Procedural Rift instance pool (seeded in the Sim ctor). Live view: the backing
  // array stays Sim-owned; rift/runs.ts mutates slot fields in place.
  readonly riftInstances: RiftInstance[];
  // Shared natural-world Rift events. Multiple group instances can point at one
  // eventId; race.ts performs the authoritative first-clear claim in place.
  readonly riftEvents: RiftEvent[];
  nextRiftInstanceId: number;
  // rift-portal registry, appended to on rift_portal spawn; null until built.
  // Read-write: rift/runs.ts lazily assigns the array on first build (like dungeonDoorIds).
  riftPortalIds: number[] | null;
  // Open world-spawned ranked rift portals (rift/portals.ts scheduler). Live view:
  // the backing array stays Sim-owned, mutated in place (push/splice).
  readonly naturalRiftPortals: NaturalRiftPortal[];
  // Natural-portal spawn ordinal: seeds each spawn's dedicated Rng and paces the
  // sim-time cadence. Read-write (the scheduler increments it).
  riftPortalSpawnCount: number;
  // Deterministically sampled next scheduler deadline (sim seconds).
  riftPortalNextAt: number;
  // Dev-only skip for the ferry timetable (transport_ferry.ts transportClock):
  // seconds added to `time` for the schedule. 0 in play; only /dev ferry
  // writes it (dev/ferry_dev.ts).
  transportClockOffset: number;
  // live arena bouts keyed by every participant pid (A2); release-spirit early-bails
  // when the dead player is mid-bout.
  readonly arenaMatches: Map<number, ArenaMatch>;
  // C1 damage-core live views. The shared `players` map (declared above) plus `duels`
  // (shared duel keyed by both pids) back the damage/death/xp paths; `cfg` supplies
  // respawn tuning on mob death (M2 also reads cfg.seed for mob terrain height).
  // Backing fields stay on Sim. `duels` is also read per-attack by isHostileTo/
  // dealDamage (PvP hostility), so it stays Sim-owned (A2).
  readonly duels: Map<number, DuelState>;
  // Card Duel minigame (src/sim/social/card_duel.ts): its own FIFO queue
  // (mutated in place via shift/splice/push, like cardDuels below, so this is
  // a readonly getter, not reassigned) and live-match map, independent of the
  // HP-based duels above.
  readonly cardDuelQueue: number[];
  readonly cardDuels: Map<number, CardDuelMatch>;
  // `world` stays optional (custom play-test map, else undefined; perfLap is the
  // temporary host-owned tick profiler probe), and `respawnSeconds` stays
  // possibly-undefined so respawn_policy.ts can tell an explicit host-pinned
  // global base from "fall through to the zone tier"; the rest defaulted.
  // `storagePrices` is consumed at construction like `noPlayer` (resolved once
  // into the storagePrices view below), so it never rides cfg.
  readonly cfg: RuntimeSimConfig;
  // Per-Sim key for the rift collision registry in colliders.ts (rift/runs.ts
  // registers regions under it, rift-aware collision reads pass it). Per INSTANCE,
  // not per seed: two same-seed Sims in one process must stay isolated.
  readonly riftCollisionToken: number;
  // A2 duel + arena state. Live views: the backing fields stay on Sim (mutated in
  // place / reassigned), like E1's delayedEvents. The three queues are REASSIGNED by
  // the matchmaker's filter, so they are read-write; the maps/set and the match-id
  // counter are mutated/incremented in place.
  readonly trades: Map<number, TradeSession>;
  arenaQueue1v1: number[];
  arenaQueue2v2: ArenaQueueUnit[];
  arenaQueueFiesta: ArenaQueueUnit[];
  readonly arenaBusySlots: Set<number>;
  nextArenaMatchId: number;
  // A4 Protect Yumi state. The two format queues are REASSIGNED by the
  // matchmaker's prune filter (read-write, like the arena queues); the maze
  // slot pool and the cat-entity -> live-match index are mutated in place.
  // Backing fields stay on Sim.
  arenaQueueYumi3: ArenaQueueUnit[];
  arenaQueueYumi5: ArenaQueueUnit[];
  readonly yumiBusySlots: Set<number>;
  readonly yumiCatMatches: Map<number, ArenaMatch>;
  // Thornhollow Fields battleground state (social/battleground.ts). The queue array is
  // REASSIGNED by the matchmaker's prune filters (read-write, the arena-queue
  // precedent); the pid -> shared-match map, the busy slot pool (its own pool,
  // never the arena's: slot numbers collide across pools) and the match-id
  // counter are mutated in place. Backing fields stay on Sim.
  bgQueue: BgQueueGroup[];
  readonly bgMatches: Map<number, BgMatch>;
  readonly bgBusySlots: Set<number>;
  nextBgMatchId: number;
  // World PvP (pvp/world_pvp.ts): the assist recency books and the per-pair
  // diminishing-returns rows behind the /pvp flag's kill resolution, mutated
  // in place by that module only. Backing field stays on Sim.
  readonly worldPvpBooks: WorldPvpBooks;
  // King of the Hill (pvp/hill.ts): the standing hill, the schedule and the
  // hour's accruals, one live view like the books above (session-only).
  readonly hillState: HillState;
  // The seasonal-event core (seasonal/): the host-fed active event, the /dev
  // override and the open/close edge. One live view, mutated in place.
  readonly seasonal: SeasonalWorldState;
  // The hill's spot probe, bound by the Sim (pvp/hill_probe.ts); tests bind fakes.
  readonly hillProbe: HillSpotProbe;
  // Resolved-match records the authoritative host drains post-tick
  // (social/battleground_outcomes.ts). Observability only: no gameplay branch
  // reads it and nothing here draws rng. Live view; the array stays on Sim.
  readonly bgOutcomes: BgOutcomeRecord[];
  // Live queue-pop offers awaiting answers (social/battleground_proposal.ts),
  // the per-pid requeue lockouts a failed offer books, and the offer-id
  // counter. Live views; the backing collections stay on Sim.
  readonly bgProposals: BgProposal[];
  readonly bgProposalLockouts: Map<number, number>;
  nextBgProposalId: number;
  // Escort quest runs keyed by EscortDef id (src/sim/escort.ts owns every
  // mutation; the backing map stays on Sim). Live view.
  readonly escortRuns: Map<string, EscortRunState>;
  // I2a delve runs: the live run pool (seeded in the Sim ctor, never reassigned) and
  // the transient pet stash both stay Sim-owned (the disconnect path + serializePet
  // poke them); exposed here as live views the run module reads/mutates in place.
  // (P1b also consumes delvePetStash; it is the same I2a-declared field, not re-added.
  // P1b's nextId dedupes with I1's declaration above.)
  readonly delveRuns: DelveRun[];
  readonly delvePetStash: Map<number, PetState>;
  // Host-supplied UTC calendar day ('' = unknown). A CALENDAR DATE, used to stamp
  // when something happened (the Book of Deeds earn date). For "has the daily
  // rolled over", read `resetDay` below instead: the two answer different
  // questions and no longer share a boundary.
  readonly utcDay: string;
  // Host-supplied daily-reset WINDOW key ('' = unknown), gating every daily
  // rollover: the first battleground win of the day, arena/fiesta honor DR, and
  // the delve daily. The host derives it from the realm's own reset boundary (the
  // same 3 AM realm-local instant the raid lockouts expire on), so a realm has ONE
  // daily boundary. '' means the host set no calendar, so nothing ever rolls over
  // and same-seed replays stay reproducible.
  readonly resetDay: string;
  // Host-supplied early-open probe for the weekend Double Honor window ('' =
  // unknown): the reset-day key the realm will be in DOUBLE_HONOR_LEAD_HOURS
  // from now, so the event opens that many hours before the Saturday window
  // (src/sim/pvp/honor_event.ts). Only the event reads this; every daily
  // rollover stays on `resetDay` above.
  readonly eventLeadDay: string;
  // Host-supplied countdown to the reset that closes the current `resetDay`
  // window, in whole seconds (0 = unknown, the same no-calendar contract).
  // Read only at REFUSAL time by the oncePerDay craft gate, so a daily_limit
  // answer can say when the gate reopens (Masterwrought phase 14); nothing
  // else may key behavior on it (gate state stays learn-on-attempt).
  readonly dailyResetRemainingSec: number;
  // Wild-respawn queue (P1b: completeTame pushes the tamed beast's respawn). Live view;
  // the backing array stays on Sim, mutated in place (push), so read-only ref.
  readonly pendingMobRespawns: PendingMobRespawn[];
  // G2 social plumbing: the chat + party-invite state stays Sim-owned (the leave/
  // removePlayer cleanup, the joint invite-expiry sweep, and the chat() router all
  // reach it on Sim) and is exposed here as live views, mutated in place (set/get/
  // delete), never reassigned, so all read-only. `partyInvites` belongs to the party
  // slice (A1); trade only sweeps it inside the shared updateTradesAndInvites loop, so
  // it routes through ctx until that slice puts it on the seam. (trades/tradeInvites/
  // duelInvites are already declared above; deduped.)
  readonly partyInvites: Map<number, { fromPid: number; expires: number }>;
  // Active party/raid ready checks (social/ready_check.ts), keyed by party id. Swept
  // in the end-of-tick block by updateReadyChecks. Sim-internal, never wired.
  readonly readyChecks: Map<number, ReadyCheck>;
  // Active party/raid pull timers (social/pull_timer.ts), keyed by party id. Swept
  // in the end-of-tick block by updatePullTimers.
  readonly pullTimers: Map<number, PullTimer>;
  // Player-cast resurrection offers, keyed by the dead recipient. The spell and
  // response paths share this live authoritative map across all three hosts.
  readonly pendingResurrections: Map<number, PendingResurrection>;
  readonly chatTokens: Map<number, { tokens: number; at: number }>;
  readonly channelSubs: Map<number, Set<JoinableChannel>>;
  // L1 loot-distribution state. The pending need-greed rolls map is mutated in
  // place (.set/.delete), so its identity is stable -> read-only view. The roll-id
  // counter is bumped via `ctx.nextLootRollId++` in startNeedGreedRoll, so it is a
  // read-write primitive (get + set). Backing fields stay on Sim.
  readonly pendingLootRolls: Map<number, PendingLootRoll>;
  nextLootRollId: number;
  // W5 chat router/readouts. `devCommands` gates the /dev chat cheats (the router's
  // `if (ctx.devCommands)` guard, exactly the Sim field). `marketListings` is the live
  // World Market book the /listings readout filters to the player's own listings; the
  // backing field stays Sim-owned (the Market instance owns it), exposed here as a live
  // read-only view (never reassigned by the readout).
  readonly devCommands: boolean;
  // World PvP realm kill switch (server env WORLD_PVP_DISABLED=1, pvp/world_pvp.ts):
  // raising the /pvp flag is refused and a saved flag loads down. Exactly the Sim field.
  readonly worldPvpDisabled: boolean;
  // The compulsory-tutorial host opt-in (SimConfig.compulsoryTutorial): the
  // greeting sweep only force-ferries fresh characters where a live world
  // turned it on; tests, parity traces, and the RL env keep it off.
  readonly compulsoryTutorial: boolean;
  readonly marketListings: MarketListing[];
  // Bank system: the live array of every `banker: true` NPC id, seeded by
  // the Sim ctor NPC loop. bank.ts reads it to gate deposit/withdraw/buy-slots on
  // standing near a banker. Sim-owned, mutated only at construction (push), never
  // reassigned, so a live read-only view like `marketListings`.
  readonly bankerIds: number[];
  // Guild Bank books: guild id -> live GuildBankState, owned by Sim and fed by
  // the server per realm through guild_bank.ts loadGuildBank (the one write-in
  // path; Phase 3 wires the DB). Sim-owned Map mutated in place, never
  // reassigned, so a live read-only view like bankerIds. Always empty offline
  // (guilds are a server social system).
  readonly guildBanks: Map<number, GuildBankState>;
  // Book of Deeds: players whose deed-relevant state changed this tick,
  // evaluated and cleared at the tick tail (deeds.ts updateDeeds). Sim-owned
  // Set mutated in place, so a read-only live view.
  readonly deedDirtyPids: Set<number>;
  // Keyed dirty marks beside deedDirtyPids: pid -> the trigger-input keys
  // that changed this tick (the deeds.ts narrow mark sites), so the tail
  // evaluator re-checks only the deeds reading those inputs. A dirty pid with
  // NO entry takes a full pass. Sim-owned Map mutated in place.
  readonly deedDirtyKeys: Map<number, Set<string>>;
  // The world-boss scheduler's live entity ids, one slot per WORLD_BOSSES
  // entry (null while that boss is not up). Sim owns and reassigns slot
  // VALUES in place; the deeds proximity sweep resolves the witness target
  // through this instead of scanning the whole entity map every second.
  readonly worldBossEntityIds: readonly (number | null)[];
  // The Mirefen muster around Balgath's crater (src/sim/mirefen_muster.ts): its soldiers,
  // weapon rack and live pike loans. Sim-owned holder mutated in place; nothing persists.
  readonly musterArmy: MusterArmyState;
  // Book of Deeds session runtime (per-attempt encounter windows, per-match
  // Vale Cup memory, the Saul talk counter). Sim-owned holder mutated in
  // place; nothing in it persists.
  readonly deedRuntime: DeedRuntime;
  // Live practice-bot roster for offline 2v2 Fiesta (fiesta_bots.ts). The Book
  // of Deeds reads it to gate Fiesta deeds to real matchmade bouts (a bot in a
  // seat means practice; the online server never seats fiesta bots). Sim-owned,
  // mutated in place, read-only view like bankerIds.
  readonly fiestaBotPids: number[];
  // Mob-AI scan visit counters (observability): the aggro proximity scan and the
  // threat-table walks bump these to attribute mob.update cost. Sim-owned holder
  // reset at the top of each tick and mutated in place (field increments, never
  // reassigned), so a read-only live view; the fields themselves stay writable so
  // the hot paths can increment them. Feeds no gameplay branch and draws no rng.
  readonly mobScanCounters: MobScanCounters;
  // The coordinator's engaged pass output (combat/engaged_combat.ts): every
  // entity id an engaged mob or fighting pet held in combat on the most recent
  // tick. Sim-owned, cleared and refilled in place each tick; a read-only live
  // view so a command-driven readout (/combat) answers from the cached pass
  // instead of re-walking every entity and hate table on demand.
  readonly engagedPids: ReadonlySet<number>;
  // Commission order board (Professions 2.0, issue #1298): the live order
  // list, mutated in place by professions/commission_order.ts (push on open,
  // field updates on accept/deliver, splice on the retention sweep), like
  // groundAoEs/marketListings above. Named `commissionOrderBoard` (not
  // `commissionOrders`) so it never collides with the IWorldProfessions
  // per-viewer PROJECTION of the same name (Sim.commissionOrders): two
  // different shapes, the raw shared list versus one viewer's filtered rows.
  // `nextCommissionOrderId` is the id counter, read-write like nextLootRollId.
  readonly commissionOrderBoard: CommissionOrder[];
  nextCommissionOrderId: number;
}

// Cross-system callbacks. Each signature mirrors the still-on-`Sim` method it
// currently delegates to, EXACTLY (arg order + types preserved), so a delegation is
// a faithful move-not-rewrite. Grouped by the slice that will eventually own them.
export interface SimContextCallbacks {
  // Event sink (core). Routes to `Sim.emit`.
  onBuddyGranted?: (pid: number, key: BuddyKey) => void;
  emit(ev: SimEvent): void;
  // Personal error toast/event to a player (core). Routes to `Sim.error`, which
  // emits `{ type: 'error', text, pid, reason? }`.
  error(pid: number, text: string, reason?: ErrorReason): void;
  /** Reserve host audit capacity before a craft/enchant vault draw mutates
   *  character state. Null is the retryable busy refusal. */
  reserveVaultConsumption(
    pid: number,
    takes: readonly VaultConsumptionTake[],
    vaultUpgrades: number,
  ): VaultConsumptionReservation | null;

  // I1 dungeon instancing. `lockoutNowMs` is the shared raid-lockout clock (stays on
  // Sim; N1 also writes lockouts through it). instanceKeyFor/instanceOriginOf/
  // enterDungeon/leaveDungeon are exposed so foreign spawn/interaction/party code
  // (N1, the delve slice, quest spawns, the interaction dispatchers) reaches them
  // through the seam; implemented in instances/dungeons, Sim keeps thin delegates so
  // existing `this.enterDungeon` etc. call sites resolve unchanged.
  // dungeonDifficulty reads the live preference; setDungeonDifficulty is owned by
  // instances/difficulty_selection. The chat command and instance modules reach
  // both through the seam.
  // awardHeroicMarks is owned by instances/dungeons: the C1 death hub calls it
  // once per death to settle a heroic final boss's direct participant rewards
  // and whole-claim realm-reset lockout together (no rng draws).
  lockoutNowMs(): number;
  // The next raid-reset instant (epoch ms) for a given lockout "now". The host owns
  // the boundary (the authoritative server uses its realm-local 3 AM daily reset), so
  // the sim core never reads a time zone; offline/headless fall back to a flat 24h day.
  raidResetMs(nowMs: number): number;
  // The next WEEKLY raid-reset instant for a given lockout "now": the boundary the
  // raid rooms' normal and heroic lockouts expire on (host-owned like raidResetMs;
  // offline/headless fall back to a flat 7-day week).
  weeklyRaidResetMs(nowMs: number): number;
  // The world day/night phase in [0,1) (0 midnight, 0.5 noon; src/sim/day_night.ts) off
  // the host clock SimConfig.dayNightNowMs, or null when the host supplies no such
  // clock (tests, the RL env): null means "there is no night", and every nocturnal
  // rule must treat it as permanent day so those worlds stay the pre-cycle world.
  dayNightPhase(): number | null;
  instanceKeyFor(pid: number): string;
  instanceOriginOf(inst: InstanceSlot): { x: number; z: number };
  instanceClaimIdAt(pos: Vec3): number | null;
  enterDungeon(dungeonId: string, pid?: number): boolean;
  leaveDungeon(pid?: number): boolean;
  resetDungeonInstances(pid?: number): void;
  inheritDungeonResetLocks(pid: number): void;
  // Party joins eagerly withdraw all pending manual finder applications.
  onDungeonFinderPartyJoined(pid: number): void;
  // Procedural Rift entry/exit (dev command + interaction click path). The per-tick
  // drivers (updateRiftTriggers/updateRiftInstances) are called directly from tick();
  // these two are on the seam so foreign callers reach them through ctx.
  enterRift(
    seed: number,
    baseLevel: number,
    pid?: number,
    returnPos?: { x: number; z: number },
    portal?: Entity,
    mode?: RiftEntryMode,
  ): void;
  leaveRift(pid?: number): void;
  /** A rift exit portal used: a Rift Descent asks first (rift/runs.ts useRiftExit). */
  useRiftExit(pid?: number): void;
  /** A Rift Descent rest floor's Wayside Shrine used (rift/rift_descent.ts). */
  useRiftRestShrine(pid?: number): void;
  /** Re-send a player's riftState when their Rift Descent changed (a Candle
   *  respawn); rift/rift_descent.ts cannot import rift/runs. */
  refreshRiftStateFor(pid: number): void;
  /** Tell the client a member is being moved off the rift floor at `from` by a
   *  non-exit teleport (spirit release, /unstuck); spirit.ts cannot import rift/runs. */
  emitRiftDeparture(pid: number, from: Vec3): void;
  /** Open an off-path hidden rift treasure chest (interact -> loot, no lockpick). */
  riftOpenTreasure(objectId: number, pid?: number): void;
  dungeonDifficulty(pid?: number): DungeonDifficulty;
  setDungeonDifficulty(difficulty: DungeonDifficulty, pid?: number): void;
  // Both award arms take the death hub's ONE pre-resolved claimed instance
  // (instances/dungeons.ts claimedInstanceForMob; the Phase 18 scan dedupe):
  // null = the hub scanned and found no claim, undefined = resolve yourself
  // (the pre-widening shape foreign callers and tests keep using). An
  // APPEND-ONLY widening: the two-argument call is unchanged in meaning.
  awardHeroicMarks(mob: Entity, recipients: PlayerMeta[], claimed?: InstanceSlot | null): void;
  // awardWyrmfallCores is owned by professions/masterwrought_materials: the C1
  // death hub calls it AFTER the whole loot-roll block (awardHeroicMarks, then
  // rollLoot/rollWorldBossLoot and the world-boss deed hook) with the same
  // death-time participation snapshot (one rng draw per credited eligible
  // kill; combat/damage.ts explains why that position is draw-order safe).
  awardWyrmfallCores(mob: Entity, recipients: PlayerMeta[], claimed?: InstanceSlot | null): void;

  // C1 damage/death hub + the casting/leash/arena/duel/fiesta/loot teardown it
  // drives mid-tick. `dealDamage` is the post-mitigation entry (crit/dodge/miss and
  // armor are resolved upstream in meleeSwing/rangedSwing).
  dealDamage(
    source: Entity | null,
    target: Entity,
    amount: number,
    crit: boolean,
    school: string,
    ability: string | null,
    kind: DamageEventKind,
    noRage?: boolean,
    threatOpts?: { flat?: number; mult?: number },
    direct?: boolean,
    attackAnimationStarted?: boolean,
    // Amount is already fully source-modified (redirect shares); skip source-output mods.
    alreadyFinal?: boolean,
    abilityId?: string | null,
    // One iteration of an AREA effect (aoeDamage/groundAoE fan-out). Read only by
    // the Chronomancy Temporal Echo conversion; area Arcane damage heals the
    // marked ally at a reduced rate. Defaults false.
    aoe?: boolean,
    // Optional out-parameter for consumers that must copy the exact landed HP
    // loss before reactive healing runs later in the damage pipeline.
    resolution?: DamageResolution,
    // The amount is already an exact landed-HP-loss copy. Preserve immunities
    // and lethal handling, but do not apply target modifiers, absorbs, or redirects again.
    resolvedHpLoss?: boolean,
  ): number;
  handleDeath(entity: Entity, killer: Entity | null, killerAbility?: string | null): void;
  cancelCast(entity: Entity): void;
  pushbackCast(entity: Entity): void;
  refreshMobLeashFromAction(source: Entity | null, target: Entity): void;
  retargetMob(mob: Entity): void;
  // M1: Nythraxis boss-add target helpers that retargetMob consults (the extracted
  // mob/targeting module reaches them through the seam). Owned by the later
  // Nythraxis slice (N1); stay on Sim for now (findNythraxisBossForAdd bookkeeping).
  nythraxisAddFallbackTarget(add: Entity): Entity | null;
  scheduleNythraxisAddDespawnIfBossReset(add: Entity): boolean;
  isArenaCrossTeam(match: ArenaMatch, attackerPid: number, targetPid: number): boolean;
  arenaTeamOf(match: ArenaMatch, pid: number): 'A' | 'B' | null;
  endArenaMatch(
    match: ArenaMatch,
    winnerTeam: 'A' | 'B' | null,
    reason: 'defeat' | 'timeout' | 'forfeit',
  ): void;
  endDuel(duel: DuelState, winnerPid: number | null): void;
  // A2 duel/arena slice (social/duel.ts + social/arena.ts). isArenaCrossTeam,
  // arenaTeamOf, endArenaMatch, endDuel (above) now point at the moved modules via
  // Sim's thin delegates. The block below is what the moved code CONSUMES that stays
  // on Sim (clearAurasFromSource has non-duel callers; entityInDungeon /
  // hasPendingSocialInvite are core; the five fiesta* hooks are A3-owned), plus the
  // arena bodies EXPOSED for the Fiesta slice (A3): readyArenaFighter / resetForArena
  // / isArenaTeamWiped / arenaIsDown / arenaAllPids (arenaTeamOf already above).
  clearAurasFromSource(
    target: Entity,
    sourceId: number,
    shouldClear?: (aura: Aura) => boolean,
  ): void;
  entityInDungeon(e: Entity, dungeonId: string): boolean;
  hasPendingSocialInvite(targetPid: number): boolean;
  createFiestaState(): FiestaState;
  fiestaStandardize(meta: PlayerMeta, e: Entity): void;
  updateFiestaActive(match: ArenaMatch): void;
  fiestaRestoreChar(meta: PlayerMeta, e: Entity): void;
  clearFiestaAugments(meta: PlayerMeta, e: Entity): void;
  // Deliberately narrower than the module function, which also takes
  // keepValidTargetPids (fight-start target retention); no ctx caller needs it.
  readyArenaFighter(e: Entity, opts: { clearPrep: boolean }): void;
  resetForArena(e: Entity): void;
  isArenaTeamWiped(match: ArenaMatch, team: 'A' | 'B'): boolean;
  arenaIsDown(match: ArenaMatch, pid: number): boolean;
  arenaAllPids(match: ArenaMatch): number[];
  fiestaTakedown(match: ArenaMatch, killerPid: number, victim: Entity): void;
  fiestaDown(match: ArenaMatch, victim: Entity, killerPid: number | null): void;
  // A4 Protect Yumi hooks (social/yumi.ts owns every body; Sim binds late-bound
  // arrows). updateArena drives the first two + cleanup; the damage hub drives
  // the cat-damage and player-down arms.
  matchmakeYumi(): void;
  updateYumiActive(match: ArenaMatch): void;
  yumiPlayerDown(match: ArenaMatch, victim: Entity, killerPid: number | null): void;
  yumiCatDamaged(
    match: ArenaMatch,
    source: Entity | null,
    cat: Entity,
    amount: number,
    crit: boolean,
    school: string,
    ability: string | null,
    kind: DamageEventKind,
    attackAnimationStarted?: boolean,
  ): number;
  cleanupYumiMatch(match: ArenaMatch): void;
  rollLoot(
    mob: Entity,
    meta: PlayerMeta,
    eligible?: PlayerMeta[],
    contributors?: PlayerMeta[],
  ): void;
  // World-boss personal loot: an independent roll of the boss's loot table per
  // contributor (gated once-per-day per boss). Owned by world_boss.ts.
  rollWorldBossLoot(mob: Entity, contributors: PlayerMeta[]): void;

  // C2/C3/C4b heal, aura, knockback, and crowd-control surface.
  // Returns the effective heal applied (post-crit/mult/overheal-clamp). Callers
  // that ignore the return are unaffected; Power Echo reads it to repeat a heal.
  applyHeal(
    source: Entity,
    target: Entity,
    amount: number,
    ability: string,
    abilityId?: string | null,
    canCrit?: boolean,
    canTriggerWeaponProcs?: boolean,
    beaconTransferEligible?: boolean,
    alreadyResolved?: boolean,
    // Out-param, last so the two boolean flags above keep their positions.
    resolution?: { resolved: number },
  ): number;
  // Spell crit chance from intellect. STAYS on Sim (shared: the casting/ability
  // paths read it too); exposed here so the extracted heal core can draw its crit.
  spellCrit(p: Entity): number;
  applyAura(target: Entity, aura: Aura): void;
  // General control-aura predicate (stun/root/incapacitate/polymorph). STAYS on Sim
  // (the applyAura CC-immunity path reads it too); exposed so the extracted Nythraxis
  // encounter's isNythraxisControlAura (which adds 'slow') can consult it via the seam.
  isControlAura(kind: Aura['kind']): boolean;
  applyRootAura(
    source: Entity,
    target: Entity,
    name: string,
    id: string,
    duration: number,
    school: Aura['school'],
    breakThreshold?: number,
  ): void;
  applyKnockback(source: Entity, target: Entity, distance: number): number;
  isIceBlocked(target: Entity): boolean;
  diminishedCrowdControlDuration(
    source: Entity,
    target: Entity,
    category: CrowdControlDrCategory,
    duration: number,
  ): number | null;
  hostilesInRadius(source: Entity, pos: Vec3, radius: number): Entity[];
  friendliesInRadius(source: Entity, pos: Vec3, radius: number): Entity[];
  breakStealth(entity: Entity): void;

  // Shared entry point (stays on Sim, exposed here): taunt forces a mob's target.
  applyTaunt(target: Entity, mob: Entity): boolean;

  // P1 pet lifecycle.
  summonPet(owner: Entity, templateId: string): void;
  petOf(ownerPid: number, includeDead?: boolean): Entity | null;
  completeTame(player: Entity, target: Entity): void;

  // P1b pet commands also consume error / playerGcdFor / healingThreat / countItem,
  // all declared elsewhere on the seam (A1/G1a, C4a, C2/C3, Q1) - deduped, not re-added.
  // They add two NEW shared helpers that STAY on Sim: spendResource (healPet's Demon-Heal
  // mana spend; C4a exports it as a sibling fn, not yet a ctx callback) and removeItem
  // (feedPet consumes the inventory hub; L2 dedupes when it adds the identical decl).
  spendResource(p: Entity, cost: number): void;
  // Returns the `instance` payload of every instanced slot actually consumed
  // (see sim.ts removeItem), so a caller needing to attribute an effect to
  // the specific removed copy (not just any matching slot) can do so.
  removeItem(itemId: string, count: number, pid?: number): ItemInstancePayload[];
  // Fungible-only removal (#1165), skips instanced slots; market.ts escrows with this.
  removeFungibleItem(itemId: string, count: number, pid?: number): void;

  // A1/T1 raid markers + party; Q1 quest-credit trio (kill/collect/turn-in credit,
  // foreign-called from handleDeath + the inventory hub + the interaction/crypt
  // dispatchers), reading inventory via countItem (stays on Sim / L2 inventory hub).
  // clearEntityMarker (death/despawn hooks) + dropPartyMarkers (the A1 disband path)
  // now point at the T1 marker store (src/sim/targeting.ts) via Sim's late-bound
  // delegate; partyOf stays on Sim (A1's thin delegate -> social/party).
  clearEntityMarker(entityId: number): void;
  partyOf(pid: number): Party | null;
  // Invite a player to the actor's party by pid (delegates to the PartyMachine);
  // used by the chat "/invite <name>" command in social/chat.ts.
  partyInvite(targetPid: number, pid?: number): void;
  // Start a party/raid ready check as the actor (leader-gated); used by the chat
  // "/ready" command in social/chat.ts. Delegates to social/ready_check.ts.
  readyCheckStart(pid?: number): void;
  pullTimerStart(rawCommand: string, pid?: number): void;
  pullTimerCancel(pid?: number): void;
  removeFromParty(pid: number, verb: string): void;
  hillPartyDisband(partyId: number, survivorPid: number): void;
  hillPartyJoin(pid: number): void;
  // Drop a disbanded party's whole raid-marker set (points at T1's targeting store).
  dropPartyMarkers(partyId: number): void;
  // Dungeon Finder formation seam (owned by social/party.ts): merge solo
  // players and whole partial parties into ONE party/raid without synthesizing
  // invite prompts or accept events. Returns the formed party, or null (and
  // mutates nothing) when a source roster no longer matches live party state.
  // Consumed by social/dungeon_finder.ts.
  formDungeonFinderGroup(
    units: FinderFormationUnit[],
    opts: { raid: boolean; expeditionClaim?: InstanceSlot },
  ): Party | null;
  onMobKilledForQuests(mob: Entity, meta: PlayerMeta): void;
  onRecipeCraftedForQuests(recipeId: string, meta: PlayerMeta): void;
  onNodeGatheredForQuests(node: GatherNodeDef, itemId: string, meta: PlayerMeta): void;
  // The farm action credit (quests/quest_credit.ts onCropFarmedForQuests),
  // folded onto the seam at masterwrought Phase 18 beside its siblings:
  // professions/farming.ts calls it after every committed plant and every
  // harvest outcome (withered included; never from a deny arm). Like every
  // crediter it takes ctx-bound state only and draws nothing.
  onCropFarmedForQuests(action: 'plant' | 'harvest', cropId: string, meta: PlayerMeta): void;
  onInventoryChangedForQuests(meta: PlayerMeta): void;
  checkQuestReady(qp: QuestProgress, meta: PlayerMeta): void;
  countItem(itemId: string, pid?: number): number;
  // Fungible-only count (excludes per-instance slots, #1165); market.ts uses this
  // instead of countItem so an instanced copy is never listed as a plain stack member.
  countFungibleItem(itemId: string, pid?: number): number;
  // Enchanting-eligible count/removal (#1712 review): counts/removes a plain
  // fungible stack OR an instanced copy that is not already enchanted per
  // isEnchantedInstance (the explicit `enchant` marker, or legacy bare
  // rolled.stats without rolled.masterwork). Masterwork copies carry
  // rolled.stats without an enchant and stay eligible. Used by
  // professions/enchanting.ts instead of countFungibleItem/removeFungibleItem
  // so crafted single-copy rares remain disenchantable/enchantable.
  countEnchantableItem(itemId: string, pid?: number): number;
  // Returns one InventoryUnit per consumed unit (types.ts): the slot's
  // `instance` payload AND its plain-stack craftedRecipeId marker, so
  // applyEnchant can merge a crafted copy's signer, legacy rolled.quality, and
  // masterwork bonus into the freshly-enchanted instance instead of dropping
  // them, and can re-stamp the craft marker a plain crafted stack carries on
  // the slot rather than in a payload.
  removeEnchantableItem(itemId: string, count: number, pid?: number): InventoryUnit[];
  completeQuestForDev(questId: string, pid?: number): boolean;
  completeCurrentQuestsForDev(pid?: number): number;

  // T1 player target selection consumes isHostileTo/isFriendlyTo/pvpController/stopFollow;
  // all already on the seam (C4a added the first two + stopFollow, C1 added pvpController)
  // and STAY on Sim, so they are not re-declared here.

  // E1 entity roster: the moved roster ops, exposed so the foreign callers across
  // not-yet-extracted slices reach them through the seam. Implemented in
  // entity_roster; Sim retains thin delegating methods so existing `this.addEntity`
  // / test `sim.addEntity` call sites resolve unchanged.
  addEntity(e: Entity): void;
  dropEntity(id: number): void;
  rebucket(e: Entity): void;

  // E1 forward references the moved code consumes; all still on Sim. `resolve`,
  // `groundPos`, `playerMods` are core; `delveRunForPlayer`/`delveModuleEntry`/
  // `failDelveRun` are delve-slice internals release-spirit calls; `pulseGroundAoE`
  // is the shared ground-AoE entry point the drain pulses.
  resolve(pid?: number): { meta: PlayerMeta; e: Entity } | null;
  groundPos(x: number, z: number): Vec3;
  playerMods(meta: PlayerMeta): TalentModifiers;
  delveRunForPlayer(pid: number): DelveRun | null;
  delveModuleEntry(run: DelveRun): Vec3;
  failDelveRun(run: DelveRun): void;
  pulseGroundAoE(
    effect: GroundAoE,
    threatOpts?: { flat?: number; mult?: number },
    direct?: boolean,
  ): void;

  // C1 damage core: the post-mitigation damage/death/xp hub the extracted module
  // (src/sim/combat/damage.ts) owns plus the helpers it consumes (all still on Sim
  // except dealDamage/handleDeath/grantXp, which delegate to the module). enterCombat
  // is a shared combat-entry helper that STAYS on Sim, exposed here for the hub.
  grantXp(amount: number, meta: PlayerMeta, opts?: { fromKill?: boolean }): void;
  enterCombat(a: Entity, b: Entity): boolean;
  hexOutputMult(source: Entity | null): number;
  critVulnBonus(target: Entity): number;
  pvpController(e: Entity | null): Entity | null;
  threatMod(source: Entity, school: string): number;
  // isArenaTeamWiped / arenaIsDown declared in the A2 duel/arena block above (C1's
  // dealDamage death path consumes them via ctx; A2 owns them -> social/arena).
  clearNonPlayerStatAuras(target: Entity): void;

  // C3 per-tick aura/regen runner (src/sim/combat/auras.ts) consumes these.
  // healingTakenMult (the incoming-heal mult applied to eat/drink + HoT ticks) and
  // healingThreat (effective-healing threat fan-out off a HoT tick) delegate to
  // combat/heal.ts (C2). applyNonPlayerStatAura folds a mob/npc stat aura in/out on
  // expiry; it STAYS on Sim (shared with the applyAura path).
  healingTakenMult(target: Entity): number;
  healingThreat(source: Entity, target: Entity, healed: number): void;
  applyNonPlayerStatAura(target: Entity, aura: Aura, direction: 1 | -1): void;
  delveRunForMob(mobId: number): DelveRun | null;
  onDelveBossDefeated(run: DelveRun): void;
  grantNythraxisLockout(boss: Entity): void;
  frenzyPackmates(dead: Entity): void;
  armDeathThroes(dead: Entity): void;
  // C1's grantXp level-up path AND G1a's talent application (progression/talents.ts) both
  // consume refreshKnownAbilities with announce=true, so a spec pick / talent apply that
  // grants a new ability (e.g. a spec signature) surfaces it: emits learnAbility (the HUD
  // places it on the bar + spellbook) and a "You have learned" log. Character LOAD uses its
  // OWN announce=false call (addPlayer/restore) so it never spams on login; the before/after
  // diff in refreshKnownAbilities means only genuinely new abilities are announced.
  // G1a's talent module also consumes the core `error` sink (declared above). The talent
  // PUBLIC API (applyTalents/spendTalent/setSpec/respec/saveLoadout/switchLoadout/
  // deleteLoadout/talentPoints) is NOT on this seam: Sim keeps thin wrapper methods that
  // delegate into the module (server/HUD/tests call the `Sim` facade directly).
  refreshKnownAbilities(meta: PlayerMeta, announce: boolean): void;
  // A committed spec change can invalidate an equipped offhand. The inventory
  // module benches it without destroying its instance payload.
  revalidateOffhandForSpec(pid?: number): void;
  syncPetLevel(owner: Entity): void;
  // M2 mob locomotion: the updateMob dispatcher reaches every boss/pet/Nythraxis/
  // corpse branch and movement helper it dispatches to through these. All still live
  // on Sim (or a shared module); the eventual owners flip points-at, never rename.
  // --- shared movement/combat entry points (STAY on Sim, exposed here) ---
  moveToward(e: Entity, dest: Vec3, speed: number, ignoreObstacles?: boolean): boolean;
  mobSwing(mob: Entity, target: Entity): void;
  updateRangedPetAttack(
    pet: Entity,
    target: Entity,
    spell: {
      name: string;
      school: 'physical' | 'fire' | 'frost' | 'arcane' | 'shadow' | 'holy' | 'nature';
      min: number;
      max: number;
      range: number;
      every: number;
    },
  ): void;
  fleeMoveSpeed(e: Entity): number;
  // --- mob-AI helpers the dispatcher consults ---
  maybeFlee(mob: Entity, target: Entity): boolean;
  aggroMob(mob: Entity, target: Entity, social: boolean): boolean;
  isStunned(e: Entity): boolean;
  isRooted(e: Entity): boolean;
  moveSpeedMult(e: Entity): number;
  swingIntervalMult(e: Entity, channel?: 'melee' | 'ranged'): number;
  mobCanSwim(template: { family?: string; canSwim?: boolean } | undefined): boolean;
  resolveMovePoint(nx: number, nz: number, r: number, e: Entity): { x: number; z: number };
  // Exact swept player movement resolver, exposed for the local unstuck search.
  // Keeping the from-point and fence flag preserves the normal movement rules,
  // including delve bounds/doors and thin-wall anti-tunnelling.
  resolvePlayerMove(
    fromX: number,
    fromZ: number,
    nx: number,
    nz: number,
    r: number,
    e: Entity,
    ignoreFences?: boolean,
  ): { x: number; z: number };
  // From-point collision resolve (walls/fences/delve bounds) for swept teleports
  // (repositionToAim/blinkForward): same body Sim movement uses, exposed on the seam.
  resolveMove(
    fromX: number,
    fromZ: number,
    nx: number,
    nz: number,
    r: number,
    e: Entity,
    ignoreFences?: boolean,
  ): { x: number; z: number };
  platformFor?(entity: Entity): readonly Collider[] | null;
  // --- pet / delve-companion / boss-mechanic branches (owners: P1 / delve / M3-N1 / M5) ---
  updatePet(pet: Entity): void;
  isDelveCompanionMob(mob: Entity): boolean;
  updateDelveCompanion(companion: Entity): void;
  updateBossMechanics(mob: Entity): void;
  updateNythraxisEncounter(boss: Entity): void;
  resetNythraxisEncounter(boss: Entity): void;
  despawnSummonedAdds(boss: Entity): void;
  updateFearMovement(e: Entity): boolean;
  delveDetectMult(player: Entity): number;
  // --- corpse lifecycle (mob/lifecycle.ts, M4; despawnPet is P1's pet slice) ---
  detonateCorpse(dead: Entity): void;
  despawnPet(pet: Entity): void;
  respawnMob(mob: Entity): void;
  // M2 evade reset (mob/locomotion.ts via Sim's thin delegate). Exposed so the
  // extracted Nythraxis wipe (wipeNythraxisEncounter) can send the boss home; the
  // delegate re-enters resetNythraxisEncounter for the boss, the documented mutual
  // recursion (terminated by the boss.nythraxis = undefined clear on the first pass).
  resetEvadingMob(mob: Entity): void;
  // frenzyPackmates / armDeathThroes flipped points-at to mob/lifecycle (M4); the M4
  // respawnMob body also consumes despawnPersistentPet (I2a) + clearNonPlayerStatAuras
  // (C1), which stay on Sim. All four are declared once elsewhere in this interface.
  // --- boss-death dialogue hook (N1 owns the body; left here by M2) ---
  onBossDeath(mob: Entity): void;

  // M3 mob on-hit affix cascade (mob/mob_swing): two stat helpers the cascade
  // reaches back for. Both STAY on Sim. `effectiveArmor` is the cleave-splash armor
  // read; `recalcPlayer` rebakes a player victim's derived stats after Devour Magic
  // strips a beneficial aura (wraps the Sim players-map lookup + recalcPlayerStats so
  // the module never touches the map directly).
  effectiveArmor(e: Entity): number;
  recalcPlayer(target: Entity): void;
  // I2a delve run lifecycle (delves/runs.ts). The reach-in callbacks delveRunForMob/
  // onDelveBossDefeated/delveDetectMult are declared above (C1/M2 stubs; I2a flips
  // points-at to delves/runs via the Sim delegate); startDelveRaiseDeadChannel is the
  // one NEW reach-in. The rest still live on their owning slice (points-at Sim): the
  // shared helpers (partyMembersForKey/addItem/spawnBossAdds; grantXp is the C1 decl
  // above), the gate predicates (tradeFor/duelFor), the P1 pet seam (serializePet/
  // restorePet/despawnPersistentPet/isPetClass; despawnPet is the M2 decl above), the
  // I2b lockpick controller (abandonLockpick/tickLockpickTimeout), and the I2c companion
  // AI (spawnDelveCompanion/despawnDelveCompanion/maybeCompanionBark).
  partyMembersForKey(key: string): number[];
  // opts.silent / opts.callerLogs: see Sim.addItem's matching params, same
  // contract (suppress the client's default loot audio cue, and its default
  // "You receive:" text line when the caller owns the line for this grant).
  // opts.movement: also Sim.addItem's, same contract (this grant relocates or
  // re-mints copies somebody already held, so it never bumps a Reliquary
  // obtain count; discovery still fires).
  addItem(itemId: string, count: number, pid?: number, opts?: InventoryGrantOptions): void;
  // Equip passthroughs for the /dev kit presets (src/sim/dev_kit.ts), which equip
  // bags before gear so pooled bag capacity exists before the pieces land. Plain
  // delegations to the Sim inventory hub; every validation (class, level, slot,
  // spec-aware dual wield) still happens there.
  equipBag(itemId: string, socket?: number, pid?: number): void;
  equipItem(itemId: string, pid?: number): void;
  unequipItem(slot: EquipSlot, pid?: number): boolean;
  // Payload grants preserve material source buckets and gear instance identity.
  // Returns the payload the first copy actually landed with (a tracked copy
  // carries its minted guid and provenance, item_tracking.ts), or nothing when
  // the grant did not resolve.
  addItemInstance(
    itemId: string,
    instance: ItemInstancePayload,
    pid?: number,
    count?: number,
    opts?: InventoryGrantOptions,
  ): ItemInstancePayload | void;
  // L2 World Market escrow (marketList) also consumes removeItem; it is declared once
  // above (P1b inventory-hub helper, points-at Sim) - deduped, not re-added here.
  // Owned by mob/boss_mechanics.ts (M5); the delve boss scripts consume it.
  spawnBossAdds(boss: Entity, mobId: string, count: number): void;
  tradeFor(pid: number): TradeSession | null;
  duelFor(pid: number): DuelState | null;
  serializePet(ownerPid: number): PetState | null;
  restorePet(owner: Entity, state: PetState): void;
  despawnPersistentPet(pet: Entity): void;
  isPetClass(cls: PlayerClass): boolean;
  spawnDelveCompanion(run: DelveRun, pid: number, companionId: string): void;
  despawnDelveCompanion(run: DelveRun): void;
  maybeCompanionBark(run: DelveRun, pid: number, barkId: string): void;
  abandonLockpick(run: DelveRun): void;
  tickLockpickTimeout(run: DelveRun): void;
  startDelveRaiseDeadChannel(run: DelveRun, boss: Entity, mobId: string, count: number): boolean;

  // Riding lesson (src/sim/mounts_training.ts): a session that lives directly on
  // PlayerMeta rather than a shared DelveRun. tickMountTraining is the per-tick
  // driver (called next to updateMountTransition in the coordinator's per-player
  // loop: it succeeds the lesson once the player is in the training steed's
  // saddle); abandonMountTraining tears down a leaving player's IN_PROGRESS
  // session (called from the removePlayer leave path, mirroring abandonLockpick).
  tickMountTraining(meta: PlayerMeta): void;
  abandonMountTraining(meta: PlayerMeta): void;

  // Show-jumping race (src/sim/mount_race.ts): a strictly per-player session on
  // PlayerMeta.mountRace. tickMountRace is the per-tick driver (called from the
  // coordinator's per-player loop after movement, so the tick's prevPos -> pos
  // segment is what gate crossings are detected on). There is no abandon
  // callback: the driver voids a run itself on death/dismount/leaving, and a
  // leaving player's session simply dies with their PlayerMeta (nothing external
  // references it).
  tickMountRace(meta: PlayerMeta): void;

  // C4a casting lifecycle (src/sim/combat/casting_lifecycle.ts) consumes these; all
  // still on Sim. `runEffects` is the C4b boundary (the moved applyAbility +
  // applyChannelTick reach the actual ability resolution only through here).
  // `cancelCast`/`pushbackCast` (declared above, S0b) flip points-at to this slice.
  // (error + addItem are already declared above; not redeclared here.)
  resolvedAbility(abilityId: string, pid?: number): ResolvedAbility | null;
  playerGcdFor(cls: PlayerClass): number;
  isFriendlyTo(caster: Entity, target: Entity): boolean;
  isHostileTo(attacker: Entity, target: Entity): boolean;
  lineOfSightBlocked(source: Entity, target: Entity, ability: AbilityDef): boolean;
  stopFollow(p: Entity, msg?: string): void;
  tameError(p: Entity, target: Entity): string | null;
  standUp(p: Entity): void;
  breakGhostWolf(e: Entity): void;
  forceDismount(e: Entity): void;
  startAutoAttack(pid?: number): void;
  // One auto-attack swing attempt outside the per-tick driver (C5
  // combat/auto_attack.tryPlayerSwing): the spell queue fires a ready wand
  // bolt or melee swing between a completed cast and its queued follow-up.
  tryPlayerSwing(p: Entity, meta: PlayerMeta): void;
  revivePet(pid?: number): void;
  completeFishing(p: Entity, meta: PlayerMeta): void;
  // Gather cast completion (Professions 2.0): updateCasting routes a
  // finished GATHER_CAST_ID cast here, exactly like completeFishing above.
  completeGatherCast(p: Entity, meta: PlayerMeta): void;
  // Craft cast completion (Craft Cast System Phase 1): updateCasting routes a
  // finished CRAFT_CAST_ID cast here, same shape as completeGatherCast.
  completeCraftCast(p: Entity, meta: PlayerMeta): void;
  // Enchant-family cast completions (Craft Cast System Phase 4).
  completeDisenchantCast(p: Entity, meta: PlayerMeta): void;
  completeApplyEnchantCast(p: Entity, meta: PlayerMeta): void;
  completeSalvageCast(p: Entity, meta: PlayerMeta): void;
  // Sunder cast completion (Masterwrought phase 04, professions/sundering.ts).
  completeSunderCast(p: Entity, meta: PlayerMeta): void;
  // Tool-effect recharge cast completion (Craft Cast System Phase 5).
  completeRechargeCast(p: Entity, meta: PlayerMeta): void;
  applyDemonHealTick(owner: Entity): void;

  // C4b effect dispatch (src/sim/combat/effect_dispatch.ts) consumes these; all stay
  // on Sim. `awardCombo` is the combo-point award the weaponStrike/directDamage/
  // incapacitate cases gate on the `comboAwarded` latch; `meleeSwing` is the shared
  // physical-swing entry (also a C4a weaponStrike path); `effectiveAttackPower` is the
  // attack-power stat read the damage formulas use (`effectiveArmor` is the M3 decl
  // above, shared, not re-declared here); `hasLineOfSight` gates the AoE cases;
  // `findChargePath` builds the warrior/druid charge route.
  // `runEffects` itself is the C4b boundary: it flips points-at to effect_dispatch
  // (the moved switch), reached only via the cast lifecycle's applyAbility/applyChannelTick.
  awardCombo(p: Entity, target: Entity, points: number): void;
  meleeSwing(
    attacker: Entity,
    target: Entity,
    bonus: number,
    abilityName: string | null,
    opts: {
      cannotBeDodged?: boolean;
      normalizedInstant?: boolean;
      weaponMult?: number;
      primaryDamageMult?: number;
      threatFlat?: number;
      threatMult?: number;
      forceCrit?: boolean;
      critBonus?: number;
      onDealt?: (amount: number) => void;
      onEffectiveDamage?: (amount: number) => void;
      abilityId?: string | null;
      attackAnimationStarted?: boolean;
    },
  ): boolean;
  effectiveAttackPower(e: Entity): number;
  hasLineOfSight(source: Entity, target: Entity): boolean;
  findChargePath(p: Entity, target: Entity): Vec3[];
  runEffects(
    p: Entity,
    meta: PlayerMeta,
    target: Entity | null,
    res: ResolvedAbility,
    attackAnimationStarted?: boolean,
    // Cast-scoped outgoing-heal multiplier for the direct 'heal' effect
    // (default 1; see the parameter note on combat/effect_dispatch.ts's
    // runEffects). Today only the Stonehearth 2pc bend passes it.
    castHealMult?: number,
  ): void;

  // P1a pet AI (src/sim/pet/pet_ai): the moved updatePet/petRangedAttack/petPickTarget
  // reach back for these. All STAY on Sim. `syncPetAspect` is pet-management (the P1b
  // pet-command slice owns it eventually). effectiveAttackPower (C4b decl above, scales
  // the imp bolt) and isHostileTo (C4a decl above, ~20 Sim callers) are already declared,
  // not re-declared here.
  syncPetAspect(pet: Entity, owner: Entity): void;

  // I2c delve companion AI (delves/companion.ts): updateDelveCompanion flips points-at to
  // delves/companion (the binding flips in sim.ts; the decl is M2's, declared above). The
  // shared helpers it consumes (mobSwing/moveToward/isHostileTo/isRooted/moveSpeedMult/
  // swingIntervalMult) are already declared above (M2/C4a), not re-declared here.
  // C5 player auto-attack (src/sim/combat/auto_attack.ts) consumes aggroMob (the shared
  // mob-aggro entry startAutoAttack uses to pull an idle target into combat) and
  // swingIntervalMult (the haste read the driver applies to the next swing timer); both
  // are M2's decls above, points-at Sim. Not re-declared here (dedupe).

  // G2 social plumbing. `setPlayerLevel` backs the /dev level cheat (handleDevChat in
  // dev_commands.ts); `notice` is the positive chat-log line the /join /leave handler
  // emits. Both stay on Sim. (hasPendingSocialInvite is already declared above; isRooted/
  // moveSpeedMult/swingIntervalMult are M2 decls above -> all deduped.)
  setPlayerLevel(level: number, pid?: number): void;
  notice(pid: number, text: string, color?: string): void;
  // Dev-only test-dummy spawner backing "/dev bot <name>" (handleDevChat, gated by
  // devCommands). Adds a stationary whisperable player near the primary; returns the
  // new pid, or -1 if the name is blank or already taken. Stays on Sim.
  spawnDevBot(name: string): number;
  // /dev vendor: spawn the free-epic dev vendor next to the caller. Returns id or -1.
  spawnDevVendor(pid?: number): number;
  // /dev cascade: set up the controlled Cascada temporal playtest scenario (dummy +
  // raid allies at known distances) and start the per-cast metrics session. Stays on Sim.
  startCascadePlaytest(pid?: number): void;
  // /dev sandbox: a generic practice scenario (dummy + regen-frozen raid bots at a 10k
  // pool). Returns the number of allies spawned. Stays on Sim.
  startDevSandbox(pid?: number): number;
  // /dev freezemobs: the sim-wide dev freeze for placement work (dev_commands.ts,
  // gated by devCommands): mobs skip their AI update and acquire no aggro while
  // set. undefined toggles; returns the resulting state. State is
  // Sim.devMobsFrozen, never persisted. Stays on Sim.
  setDevMobsFrozen(on?: boolean): boolean;
  // Dev-only Dungeon Finder scenario seeding backing "/dev lfg" (dev_commands.ts,
  // gated by devCommands). Spawns finder dev bots around the caller. Stays on Sim.
  seedDungeonFinderDev(
    mode: 'queue' | 'raid' | 'board',
    pid?: number,
  ): { spawned: number; note: 'ok' | 'needRoles' | 'noneEligible' };

  // L2 inventory/vendor (src/sim/items.ts): the four helpers the moved useItem
  // dispatches to. W2 owns these declarations; each is a thin late-bound delegate,
  // to a still-on-Sim method or (for fishing) to the professions module.
  // startFishing now routes to the fishing module (src/sim/professions/fishing.ts,
  // Professions 2.0), called with the live ctx the same way runEffects is;
  // its body no longer lives on Sim (completeFishing, declared above, moved with it).
  // unlockMechChromaFromItem / openSkinSelect are cosmetics internals (facet W7);
  // isSwimming is a shared terrain predicate. unlockMechChromaFromItem's return value
  // flows out through useItem to the server `use` case (result?.type === 'mechChroma').
  startFishing(p: Entity, meta: PlayerMeta): void;
  unlockMechChromaFromItem(
    meta: PlayerMeta,
    itemId: string,
    chromaId: string,
  ): ItemUseResult | undefined;
  openSkinSelect(meta: PlayerMeta, catalog: SkinCatalog, itemId: string): void;
  isSwimming(e: Entity): boolean;

  // W3 interaction (src/sim/interaction.ts): the moved `interact` dispatcher fans into
  // the quest-NPC surface that STAYS on Sim (W4 owns talkToNpc / interactNpcForQuests /
  // isQuestInteractionEntity). These two callbacks are thin late-bound delegates to the
  // still-on-Sim methods; W4 later re-points them into the quests module WITHOUT renaming
  // (append-only). talkToNpc MUST stay a resolvable Sim delegate (external test call sites).
  talkToNpc(npcId: number, pid?: number): void;
  isQuestInteractionEntity(e: Entity): boolean;

  // W5 chat router/readouts (src/sim/social/chat.ts + chat_readouts.ts): the three
  // reach-backs the moved code CONSUMES that stay on Sim / a sibling machine.
  // `targetEntity` is the T1 player target-selection entry the /assist branch calls
  // (thin Sim delegate -> targeting.ts); `partyCapacity` is the party-machine read the
  // partyReadout shows the roster cap against; `marketListingBelongsTo` is the Market
  // ownership test the /listings readout filters with. All append-only, late-bound to Sim.
  targetEntity(id: number | null, pid?: number): void;
  partyCapacity(party: Party | null): number;
  marketListingBelongsTo(listing: MarketListing, meta: PlayerMeta): boolean;
  // B1 bags (src/sim/bags.ts): the capacity pre-check every blocking command
  // path calls before granting (buy/loot/pickup/fish/conjure/collect/trade/
  // turn-in). Stays on Sim next to the addItem/removeItem/countItem hub.
  // Pass the granted copy's payload to include only compatible stack room.
  canAddItem(itemId: string, count: number, pid?: number, copy?: ItemInstancePayload): boolean;

  // Ravenpost mail (mail/post_office.ts): the quest turn-in core
  // (quests/quest_commands.ts) queues the giver's authored thank-you letter
  // through this; the binding points at the PostOffice instance on Sim.
  queueQuestLetter(questId: string, pid: number): void;

  // Ravenpost mail: posts Heroic Marks to a heroic final-boss participant who took
  // the daily lockout but was not at the corpse to loot them (awardHeroicMarks in
  // instances/dungeons.ts). Binding points at the PostOffice instance on Sim.
  mailHeroicMarks(pid: number, itemId: string, count: number): void;

  // Ravenpost mail: posts Wyrmfall Cores to a final-boss participant who entered
  // the run but was absent at the corpse (awardWyrmfallCores in
  // professions/masterwrought_materials.ts). Binding points at the PostOffice
  // instance on Sim.
  mailWyrmfallCores(pid: number, count: number): void;

  // Ravenpost mail: books an authored letter to a character through the standard
  // system-mail path (mailKeyFor recipient key, 'system' kind, the letter's own
  // delivery delay). The Guild trend letter sweep (professions/guild_letter.ts)
  // consumes it. Binding points at the PostOffice instance on Sim.
  mailAuthoredLetter(meta: PlayerMeta, letter: LetterDef): void;

  // Ravenpost mail, read-only: does this player's mailbox (in-flight letters
  // included) hold `itemId` as an attachment? The accept-time quest re-grant
  // predicate (quests/quest_item_presence.ts) is the reader. Binding points at
  // the PostOffice instance on Sim.
  mailboxHoldsItem(meta: PlayerMeta, itemId: string): boolean;

  // Commission order board (professions/commission_order.ts owns every
  // mutation site): advances Sim.commissionOrderBoardRev, the change signal
  // the server's corder snapshot gate polls before paying for a
  // commissionOrdersFor rebuild. Called at each of the module's board
  // mutations (open/accept/cancel/deliver on success, the retention sweep per
  // settled or dropped row); offline hosts never read the counter, so the
  // callback is behavior-neutral there.
  bumpCommissionOrderBoardRev(): void;

  // Set proc firing is owned by combat/set_procs.ts.
  applySetProcs(source: Entity, target: Entity | null, trigger: SetProc['trigger']): void;
  // Book of Deeds (deeds.ts owns every body; append-only additions). The
  // increment/mark sites across the gameplay modules reach the persisted
  // deed surface only through these. bumpDeedStat raises a lifetime counter
  // and marks the player dirty; markItemDiscovered/markVisited add to the
  // bounded ledger sets (dirty only when newly added; rolledQuality carries
  // an instanced copy's rolled quality for the quality-first marks);
  // markDeedsDirty flags a player whose persisted trigger inputs changed
  // (quest turn-in, delve clear, arena result, craft/gather grants,
  // lifetime-XP accrual, and similar); grantDeed is the idempotent unlock
  // every path shares (the evaluator and the bespoke manual-deed sites).
  bumpDeedStat(meta: PlayerMeta, stat: DeedStatKey, delta: number): void;
  // No retro opts here on purpose: the join-time seed pass calls the deeds
  // module function directly (deeds.ts seedItemDiscovery), so a future caller
  // reaching through this seam cannot ask for a silent fill and gets live
  // find semantics, which is the safe default for a live acquisition site.
  // Same rule for movement provenance: a site that must flag a discovery as a
  // relocation (vendor buyback, items.ts BUYBACK_MOVEMENT) imports the deeds
  // module function, which carries the opts bag; this seam stays opts-free.
  // As of Phase 17 the grant hubs also call the module function, so this
  // member has NO production caller left; it stays because callbacks are
  // append-only, but new call sites should use the module function. The two
  // tests/deeds.test.ts arms are now the ONLY exercisers of the delegate,
  // so a drift between the seam default and the module default shows up
  // there and nowhere on a production path.
  markItemDiscovered(meta: PlayerMeta, itemId: string, rolledQuality?: string): void;
  markVisited(meta: PlayerMeta, markId: string): void;
  markDeedsDirty(pid: number): void;
  grantDeed(meta: PlayerMeta, deedId: string, opts?: { retro?: boolean }): boolean;

  // Thornhollow Fields battleground (social/battleground.ts). bgOnPlayerDeath is the
  // death hook the damage hub calls for a fallen battleground player (carrier
  // death drops the flag in place; releasing sends the spirit to the warded
  // graveyard and the team wave raises it).
  bgOnPlayerDeath(e: Entity, killer: Entity | null): void;
  /** Damage hook: remember an enemy hit so the kill it leads to can pay assists. */
  bgOnPlayerDamaged(victim: Entity, source: Entity): void;
  /** Heal hook: remember allied support so a kill can pay the healers too. */
  bgOnPlayerHealed(target: Entity, source: Entity): void;
  /** Buff-cancel hook: `Sim.cancelAura` offers every cancel here FIRST. Returns
   *  true when the id is the battleground's carried-flag buff, which is a DROP
   *  affordance rather than a plain buff, so the generic aura splice must not
   *  run for it (a carrier's cancel drops the flag; anyone else's is a no-op). */
  bgCancelFlagAura(e: Entity, auraId: string): boolean;

  // World-quest credit and activation seam. Append-only after the prior callback tail.
  onMobKilledForWorldQuests(mob: Entity, meta: PlayerMeta): void;
  onNodeGatheredForWorldQuests(node: GatherNodeDef, meta: PlayerMeta): void;
  onObjectInteractedForWorldQuests(object: Entity, meta: PlayerMeta): boolean;
  currentWorldQuestRotation(): Readonly<{ cycle: string; quests: readonly WorldQuestDef[] }>;
  hasActiveWorldQuest(meta: PlayerMeta, questId: string): boolean;
  completeWorldQuestEscort(
    meta: PlayerMeta,
    questId: string,
    escortId: string,
    escortee: Entity,
  ): void;
}

// The seam consumed by extracted modules.
export interface SimContext extends SimContextPrimitives, SimContextCallbacks {
  readonly courierBankExchange?: CourierBankExchange;
  // Installed by the host after boot (the membership services own it); absent in
  // offline worlds, where a courier has no other characters to visit.
  readonly courierAccountExchange?: CourierAccountExchange;
  // The resolved storage price table (storage_prices.ts): bank expansions,
  // bank bag sockets, vault rungs. Frozen at Sim construction from the
  // cfg.storagePrices override; the ONE price truth every bank/vault charge
  // and quote reads.
  readonly storagePrices: StoragePrices;
}

// What `Sim` supplies to build a SimContext. Structurally identical to SimContext
// today, but kept as its own name to make the data flow explicit (Sim -> host ->
// context) and to let the consumed seam narrow independently of the provider later.
// `storagePrices` is REQUIRED here, deliberately: a host that forgot to wire its
// resolved table would otherwise silently charge compiled defaults under a live
// override, so the compiler enforces the wiring (host fakes import
// DEFAULT_STORAGE_PRICES for it). `reserveVaultConsumption` is required on
// this seam too, but note precisely which layer enforces what: THIS interface
// only makes sim-internal context assembly name an admission, and Sim's ctor
// satisfies it with inertVaultConsumptionAdmission whenever
// SimConfig.vaultConsumptionAdmission is omitted (the field stays OPTIONAL so
// offline/headless constructions stay clean). The server wiring is enforced
// one level up instead: buildRealmSimConfig (server/sim_boot_config.ts) takes
// the admission as a REQUIRED parameter, so a realm boot that dropped the
// journal wiring fails to compile there, and a deliberately inert server
// caller must pass the exported inert constant by name.
export interface SimContextHost extends SimContextPrimitives, SimContextCallbacks {
  readonly courierBankExchange?: CourierBankExchange;
  readonly courierAccountExchange?: CourierAccountExchange;
  readonly storagePrices: StoragePrices;
}

// Assemble the immutable SimContext from its host. The primitives stay LIVE (each
// access reads through to the host, so `time`/`tickCount` reflect the current tick
// and `rng`/`entities` are the shared instances); the callbacks pass through
// unchanged (the host already binds them to the Sim). Pure: this constructs no
// state, draws no rng, and reads no clock, so installing the seam cannot perturb
// determinism.
export function createSimContext(host: SimContextHost): SimContext {
  return {
    get courierBankExchange() {
      return host.courierBankExchange;
    },
    get courierAccountExchange() {
      return host.courierAccountExchange;
    },
    get rng() {
      return host.rng;
    },
    get time() {
      return host.time;
    },
    get tickCount() {
      return host.tickCount;
    },
    get entities() {
      return host.entities;
    },
    get entityRosterVersion() {
      return host.entityRosterVersion;
    },
    set entityRosterVersion(v) {
      host.entityRosterVersion = v;
    },
    get players() {
      return host.players;
    },
    get accountCosmetics() {
      return host.accountCosmetics;
    },
    set accountCosmetics(value: AccountCosmetics) {
      host.accountCosmetics = value;
    },
    get masteryResetNoticeCounter() {
      return host.masteryResetNoticeCounter;
    },
    get stationPlacements() {
      return host.stationPlacements;
    },
    get objectMoves() {
      return host.objectMoves;
    },
    get graveyards() {
      return host.graveyards;
    },
    get playerStart() {
      return host.playerStart;
    },
    get primaryId() {
      return host.primaryId;
    },
    get tradeInvites() {
      return host.tradeInvites;
    },
    get duelInvites() {
      return host.duelInvites;
    },
    get feasts() {
      return host.feasts;
    },
    get nextId() {
      return host.nextId;
    },
    set nextId(v) {
      host.nextId = v;
    },
    get grid() {
      return host.grid;
    },
    get playerGrid() {
      return host.playerGrid;
    },
    get delayedEvents() {
      return host.delayedEvents;
    },
    set delayedEvents(v) {
      host.delayedEvents = v;
    },
    get pendingProjectiles() {
      return host.pendingProjectiles;
    },
    set pendingProjectiles(v) {
      host.pendingProjectiles = v;
    },
    get groundAoEs() {
      return host.groundAoEs;
    },
    get frozenOrbs() {
      return host.frozenOrbs;
    },
    get dungeonDoorIds() {
      return host.dungeonDoorIds;
    },
    set dungeonDoorIds(v) {
      host.dungeonDoorIds = v;
    },
    get pendingDifficultyChanges() {
      return host.pendingDifficultyChanges;
    },
    get instances() {
      return host.instances;
    },
    get dungeonResetLocks() {
      return host.dungeonResetLocks;
    },
    get riftInstances() {
      return host.riftInstances;
    },
    get riftEvents() {
      return host.riftEvents;
    },
    get nextRiftInstanceId() {
      return host.nextRiftInstanceId;
    },
    set nextRiftInstanceId(v) {
      host.nextRiftInstanceId = v;
    },
    get riftPortalIds() {
      return host.riftPortalIds;
    },
    set riftPortalIds(v) {
      host.riftPortalIds = v;
    },
    get naturalRiftPortals() {
      return host.naturalRiftPortals;
    },
    get riftPortalSpawnCount() {
      return host.riftPortalSpawnCount;
    },
    set riftPortalSpawnCount(v) {
      host.riftPortalSpawnCount = v;
    },
    get riftPortalNextAt() {
      return host.riftPortalNextAt;
    },
    set riftPortalNextAt(v) {
      host.riftPortalNextAt = v;
    },
    get transportClockOffset() {
      return host.transportClockOffset;
    },
    set transportClockOffset(v) {
      host.transportClockOffset = v;
    },
    get arenaMatches() {
      return host.arenaMatches;
    },
    get duels() {
      return host.duels;
    },
    get cardDuelQueue() {
      return host.cardDuelQueue;
    },
    get cardDuels() {
      return host.cardDuels;
    },
    get cfg() {
      return host.cfg;
    },
    get storagePrices() {
      return host.storagePrices;
    },
    get riftCollisionToken() {
      return host.riftCollisionToken;
    },
    get trades() {
      return host.trades;
    },
    get arenaQueue1v1() {
      return host.arenaQueue1v1;
    },
    set arenaQueue1v1(v) {
      host.arenaQueue1v1 = v;
    },
    get arenaQueue2v2() {
      return host.arenaQueue2v2;
    },
    set arenaQueue2v2(v) {
      host.arenaQueue2v2 = v;
    },
    get arenaQueueFiesta() {
      return host.arenaQueueFiesta;
    },
    set arenaQueueFiesta(v) {
      host.arenaQueueFiesta = v;
    },
    get arenaBusySlots() {
      return host.arenaBusySlots;
    },
    get arenaQueueYumi3() {
      return host.arenaQueueYumi3;
    },
    set arenaQueueYumi3(v) {
      host.arenaQueueYumi3 = v;
    },
    get arenaQueueYumi5() {
      return host.arenaQueueYumi5;
    },
    set arenaQueueYumi5(v) {
      host.arenaQueueYumi5 = v;
    },
    get yumiBusySlots() {
      return host.yumiBusySlots;
    },
    get yumiCatMatches() {
      return host.yumiCatMatches;
    },
    get bgQueue() {
      return host.bgQueue;
    },
    set bgQueue(v) {
      host.bgQueue = v;
    },
    get bgMatches() {
      return host.bgMatches;
    },
    get bgBusySlots() {
      return host.bgBusySlots;
    },
    get hillState() {
      return host.hillState;
    },
    get seasonal() {
      return host.seasonal;
    },
    get hillProbe() {
      return host.hillProbe;
    },
    get worldPvpBooks() {
      return host.worldPvpBooks;
    },
    get bgProposals() {
      return host.bgProposals;
    },
    get bgProposalLockouts() {
      return host.bgProposalLockouts;
    },
    get nextBgProposalId() {
      return host.nextBgProposalId;
    },
    set nextBgProposalId(v) {
      host.nextBgProposalId = v;
    },
    get bgOutcomes() {
      return host.bgOutcomes;
    },
    get nextBgMatchId() {
      return host.nextBgMatchId;
    },
    set nextBgMatchId(v) {
      host.nextBgMatchId = v;
    },
    get escortRuns() {
      return host.escortRuns;
    },
    get nextArenaMatchId() {
      return host.nextArenaMatchId;
    },
    set nextArenaMatchId(v) {
      host.nextArenaMatchId = v;
    },
    get delveRuns() {
      return host.delveRuns;
    },
    get delvePetStash() {
      return host.delvePetStash;
    },
    get resetDay() {
      return host.resetDay;
    },
    get eventLeadDay() {
      return host.eventLeadDay;
    },
    get dailyResetRemainingSec() {
      return host.dailyResetRemainingSec;
    },
    get utcDay() {
      return host.utcDay;
    },
    get pendingMobRespawns() {
      return host.pendingMobRespawns;
    },
    get partyInvites() {
      return host.partyInvites;
    },
    get readyChecks() {
      return host.readyChecks;
    },
    get pullTimers() {
      return host.pullTimers;
    },
    get pendingResurrections() {
      return host.pendingResurrections;
    },
    get chatTokens() {
      return host.chatTokens;
    },
    get channelSubs() {
      return host.channelSubs;
    },
    get pendingLootRolls() {
      return host.pendingLootRolls;
    },
    get nextLootRollId() {
      return host.nextLootRollId;
    },
    set nextLootRollId(v) {
      host.nextLootRollId = v;
    },
    get devCommands() {
      return host.devCommands;
    },
    get worldPvpDisabled() {
      return host.worldPvpDisabled;
    },
    get compulsoryTutorial() {
      return host.compulsoryTutorial;
    },
    get marketListings() {
      return host.marketListings;
    },
    get bankerIds() {
      return host.bankerIds;
    },
    get guildBanks() {
      return host.guildBanks;
    },
    get deedDirtyPids() {
      return host.deedDirtyPids;
    },
    get deedDirtyKeys() {
      return host.deedDirtyKeys;
    },
    get worldBossEntityIds() {
      return host.worldBossEntityIds;
    },
    get musterArmy() {
      return host.musterArmy;
    },
    get deedRuntime() {
      return host.deedRuntime;
    },
    get fiestaBotPids() {
      return host.fiestaBotPids;
    },
    get mobScanCounters() {
      return host.mobScanCounters;
    },
    get engagedPids() {
      return host.engagedPids;
    },
    get commissionOrderBoard() {
      return host.commissionOrderBoard;
    },
    get nextCommissionOrderId() {
      return host.nextCommissionOrderId;
    },
    set nextCommissionOrderId(v) {
      host.nextCommissionOrderId = v;
    },
    onBuddyGranted: host.onBuddyGranted,
    emit: host.emit,
    error: host.error,
    reserveVaultConsumption: host.reserveVaultConsumption,
    lockoutNowMs: host.lockoutNowMs,
    raidResetMs: host.raidResetMs,
    weeklyRaidResetMs: host.weeklyRaidResetMs,
    dayNightPhase: host.dayNightPhase,
    instanceKeyFor: host.instanceKeyFor,
    instanceOriginOf: host.instanceOriginOf,
    instanceClaimIdAt: host.instanceClaimIdAt,
    enterDungeon: host.enterDungeon,
    leaveDungeon: host.leaveDungeon,
    enterRift: host.enterRift,
    leaveRift: host.leaveRift,
    useRiftExit: host.useRiftExit,
    useRiftRestShrine: host.useRiftRestShrine,
    emitRiftDeparture: host.emitRiftDeparture,
    refreshRiftStateFor: host.refreshRiftStateFor,
    riftOpenTreasure: host.riftOpenTreasure,
    resetDungeonInstances: host.resetDungeonInstances,
    inheritDungeonResetLocks: host.inheritDungeonResetLocks,
    onDungeonFinderPartyJoined: host.onDungeonFinderPartyJoined,
    dungeonDifficulty: host.dungeonDifficulty,
    setDungeonDifficulty: host.setDungeonDifficulty,
    awardHeroicMarks: host.awardHeroicMarks,
    awardWyrmfallCores: host.awardWyrmfallCores,
    dealDamage: host.dealDamage,
    handleDeath: host.handleDeath,
    cancelCast: host.cancelCast,
    pushbackCast: host.pushbackCast,
    refreshMobLeashFromAction: host.refreshMobLeashFromAction,
    retargetMob: host.retargetMob,
    nythraxisAddFallbackTarget: host.nythraxisAddFallbackTarget,
    scheduleNythraxisAddDespawnIfBossReset: host.scheduleNythraxisAddDespawnIfBossReset,
    isArenaCrossTeam: host.isArenaCrossTeam,
    arenaTeamOf: host.arenaTeamOf,
    endArenaMatch: host.endArenaMatch,
    endDuel: host.endDuel,
    clearAurasFromSource: host.clearAurasFromSource,
    entityInDungeon: host.entityInDungeon,
    hasPendingSocialInvite: host.hasPendingSocialInvite,
    createFiestaState: host.createFiestaState,
    fiestaStandardize: host.fiestaStandardize,
    updateFiestaActive: host.updateFiestaActive,
    fiestaRestoreChar: host.fiestaRestoreChar,
    clearFiestaAugments: host.clearFiestaAugments,
    readyArenaFighter: host.readyArenaFighter,
    resetForArena: host.resetForArena,
    isArenaTeamWiped: host.isArenaTeamWiped,
    arenaIsDown: host.arenaIsDown,
    arenaAllPids: host.arenaAllPids,
    fiestaTakedown: host.fiestaTakedown,
    fiestaDown: host.fiestaDown,
    matchmakeYumi: host.matchmakeYumi,
    updateYumiActive: host.updateYumiActive,
    yumiPlayerDown: host.yumiPlayerDown,
    yumiCatDamaged: host.yumiCatDamaged,
    cleanupYumiMatch: host.cleanupYumiMatch,
    rollLoot: host.rollLoot,
    rollWorldBossLoot: host.rollWorldBossLoot,
    applyHeal: host.applyHeal,
    spellCrit: host.spellCrit,
    applyAura: host.applyAura,
    isControlAura: host.isControlAura,
    applyRootAura: host.applyRootAura,
    applyKnockback: host.applyKnockback,
    isIceBlocked: host.isIceBlocked,
    diminishedCrowdControlDuration: host.diminishedCrowdControlDuration,
    hostilesInRadius: host.hostilesInRadius,
    friendliesInRadius: host.friendliesInRadius,
    breakStealth: host.breakStealth,
    applyTaunt: host.applyTaunt,
    summonPet: host.summonPet,
    petOf: host.petOf,
    completeTame: host.completeTame,
    // P1b new shared-helper passthroughs (error/playerGcdFor/healingThreat/countItem
    // already passed through elsewhere - deduped, not re-added).
    spendResource: host.spendResource,
    removeItem: host.removeItem,
    removeFungibleItem: host.removeFungibleItem,
    countEnchantableItem: host.countEnchantableItem,
    removeEnchantableItem: host.removeEnchantableItem,
    clearEntityMarker: host.clearEntityMarker,
    partyOf: host.partyOf,
    partyInvite: host.partyInvite,
    readyCheckStart: host.readyCheckStart,
    pullTimerStart: host.pullTimerStart,
    pullTimerCancel: host.pullTimerCancel,
    removeFromParty: host.removeFromParty,
    hillPartyDisband: host.hillPartyDisband,
    hillPartyJoin: host.hillPartyJoin,
    dropPartyMarkers: host.dropPartyMarkers,
    formDungeonFinderGroup: host.formDungeonFinderGroup,
    onMobKilledForQuests: host.onMobKilledForQuests,
    onRecipeCraftedForQuests: host.onRecipeCraftedForQuests,
    onNodeGatheredForQuests: host.onNodeGatheredForQuests,
    onCropFarmedForQuests: host.onCropFarmedForQuests,
    onInventoryChangedForQuests: host.onInventoryChangedForQuests,
    checkQuestReady: host.checkQuestReady,
    countItem: host.countItem,
    countFungibleItem: host.countFungibleItem,
    completeQuestForDev: host.completeQuestForDev,
    completeCurrentQuestsForDev: host.completeCurrentQuestsForDev,
    addEntity: host.addEntity,
    dropEntity: host.dropEntity,
    rebucket: host.rebucket,
    resolve: host.resolve,
    groundPos: host.groundPos,
    playerMods: host.playerMods,
    delveRunForPlayer: host.delveRunForPlayer,
    delveModuleEntry: host.delveModuleEntry,
    failDelveRun: host.failDelveRun,
    pulseGroundAoE: host.pulseGroundAoE,
    grantXp: host.grantXp,
    enterCombat: host.enterCombat,
    hexOutputMult: host.hexOutputMult,
    critVulnBonus: host.critVulnBonus,
    pvpController: host.pvpController,
    threatMod: host.threatMod,
    clearNonPlayerStatAuras: host.clearNonPlayerStatAuras,
    healingTakenMult: host.healingTakenMult,
    healingThreat: host.healingThreat,
    applyNonPlayerStatAura: host.applyNonPlayerStatAura,
    delveRunForMob: host.delveRunForMob,
    onDelveBossDefeated: host.onDelveBossDefeated,
    grantNythraxisLockout: host.grantNythraxisLockout,
    frenzyPackmates: host.frenzyPackmates,
    armDeathThroes: host.armDeathThroes,
    refreshKnownAbilities: host.refreshKnownAbilities,
    revalidateOffhandForSpec: host.revalidateOffhandForSpec,
    syncPetLevel: host.syncPetLevel,
    // M2 mob locomotion seam.
    moveToward: host.moveToward,
    mobSwing: host.mobSwing,
    updateRangedPetAttack: host.updateRangedPetAttack,
    fleeMoveSpeed: host.fleeMoveSpeed,
    maybeFlee: host.maybeFlee,
    aggroMob: host.aggroMob,
    isStunned: host.isStunned,
    isRooted: host.isRooted,
    moveSpeedMult: host.moveSpeedMult,
    swingIntervalMult: host.swingIntervalMult,
    mobCanSwim: host.mobCanSwim,
    resolveMovePoint: host.resolveMovePoint,
    resolvePlayerMove: host.resolvePlayerMove,
    resolveMove: host.resolveMove,
    ...(host.platformFor ? { platformFor: host.platformFor } : {}),
    updatePet: host.updatePet,
    isDelveCompanionMob: host.isDelveCompanionMob,
    updateDelveCompanion: host.updateDelveCompanion,
    updateBossMechanics: host.updateBossMechanics,
    updateNythraxisEncounter: host.updateNythraxisEncounter,
    resetNythraxisEncounter: host.resetNythraxisEncounter,
    despawnSummonedAdds: host.despawnSummonedAdds,
    updateFearMovement: host.updateFearMovement,
    delveDetectMult: host.delveDetectMult,
    detonateCorpse: host.detonateCorpse,
    despawnPet: host.despawnPet,
    respawnMob: host.respawnMob,
    resetEvadingMob: host.resetEvadingMob,
    onBossDeath: host.onBossDeath,
    // M3 mob-swing affix cascade seam.
    effectiveArmor: host.effectiveArmor,
    recalcPlayer: host.recalcPlayer,
    // I2a delve run lifecycle bindings. grantXp/despawnPet/delveRunForMob/
    // onDelveBossDefeated/delveDetectMult are bound above (C1/M2/C3); deduped here.
    partyMembersForKey: host.partyMembersForKey,
    addItem: host.addItem,
    addItemInstance: host.addItemInstance,
    equipBag: host.equipBag,
    equipItem: host.equipItem,
    unequipItem: host.unequipItem,
    // removeItem passed through above (P1b inventory-hub helper) - deduped, not re-added.
    spawnBossAdds: host.spawnBossAdds,
    tradeFor: host.tradeFor,
    duelFor: host.duelFor,
    serializePet: host.serializePet,
    restorePet: host.restorePet,
    despawnPersistentPet: host.despawnPersistentPet,
    isPetClass: host.isPetClass,
    spawnDelveCompanion: host.spawnDelveCompanion,
    despawnDelveCompanion: host.despawnDelveCompanion,
    maybeCompanionBark: host.maybeCompanionBark,
    abandonLockpick: host.abandonLockpick,
    tickLockpickTimeout: host.tickLockpickTimeout,
    startDelveRaiseDeadChannel: host.startDelveRaiseDeadChannel,
    tickMountTraining: host.tickMountTraining,
    abandonMountTraining: host.abandonMountTraining,
    tickMountRace: host.tickMountRace,
    resolvedAbility: host.resolvedAbility,
    playerGcdFor: host.playerGcdFor,
    isFriendlyTo: host.isFriendlyTo,
    isHostileTo: host.isHostileTo,
    lineOfSightBlocked: host.lineOfSightBlocked,
    stopFollow: host.stopFollow,
    tameError: host.tameError,
    standUp: host.standUp,
    breakGhostWolf: host.breakGhostWolf,
    forceDismount: host.forceDismount,
    startAutoAttack: host.startAutoAttack,
    tryPlayerSwing: host.tryPlayerSwing,
    revivePet: host.revivePet,
    completeFishing: host.completeFishing,
    completeGatherCast: host.completeGatherCast,
    completeCraftCast: host.completeCraftCast,
    completeDisenchantCast: host.completeDisenchantCast,
    completeApplyEnchantCast: host.completeApplyEnchantCast,
    completeSalvageCast: host.completeSalvageCast,
    completeSunderCast: host.completeSunderCast,
    completeRechargeCast: host.completeRechargeCast,
    applyDemonHealTick: host.applyDemonHealTick,
    awardCombo: host.awardCombo,
    meleeSwing: host.meleeSwing,
    effectiveAttackPower: host.effectiveAttackPower,
    hasLineOfSight: host.hasLineOfSight,
    findChargePath: host.findChargePath,
    runEffects: host.runEffects,
    // P1a pet-AI seam (effectiveAttackPower/isHostileTo already bound above; deduped).
    // C5 auto-attack consumes aggroMob/swingIntervalMult, already passed through above (M2; deduped).
    syncPetAspect: host.syncPetAspect,
    // G2 social plumbing passthroughs (hasPendingSocialInvite already bound above; deduped).
    setPlayerLevel: host.setPlayerLevel,
    notice: host.notice,
    spawnDevBot: host.spawnDevBot,
    spawnDevVendor: host.spawnDevVendor,
    startCascadePlaytest: host.startCascadePlaytest,
    startDevSandbox: host.startDevSandbox,
    setDevMobsFrozen: host.setDevMobsFrozen,
    seedDungeonFinderDev: host.seedDungeonFinderDev,
    // L2 inventory/vendor (W2): the four still-on-Sim helpers the moved useItem dispatches to.
    startFishing: host.startFishing,
    unlockMechChromaFromItem: host.unlockMechChromaFromItem,
    openSkinSelect: host.openSkinSelect,
    isSwimming: host.isSwimming,
    // W3 interaction: the two still-on-Sim quest-NPC delegates the moved interact dispatches to.
    talkToNpc: host.talkToNpc,
    isQuestInteractionEntity: host.isQuestInteractionEntity,
    // W5 chat router/readouts reach-backs (targetEntity/partyCapacity/marketListingBelongsTo).
    targetEntity: host.targetEntity,
    partyCapacity: host.partyCapacity,
    marketListingBelongsTo: host.marketListingBelongsTo,
    // B1 bags capacity pre-check (addItem/removeItem/countItem bound above; deduped).
    canAddItem: host.canAddItem,
    // Ravenpost mail: the quest turn-in letter hook (points at the PostOffice on Sim).
    queueQuestLetter: host.queueQuestLetter,
    mailHeroicMarks: host.mailHeroicMarks,
    mailWyrmfallCores: host.mailWyrmfallCores,
    mailAuthoredLetter: host.mailAuthoredLetter,
    mailboxHoldsItem: host.mailboxHoldsItem,
    applySetProcs: host.applySetProcs,
    // Commission order board change signal (writer side of the corder gate).
    bumpCommissionOrderBoardRev: host.bumpCommissionOrderBoardRev,
    // Book of Deeds seam (points at deeds.ts via the Sim-bound arrows).
    bumpDeedStat: host.bumpDeedStat,
    markItemDiscovered: host.markItemDiscovered,
    markVisited: host.markVisited,
    markDeedsDirty: host.markDeedsDirty,
    grantDeed: host.grantDeed,
    // Thornhollow Fields battleground hooks (points at social/battleground.ts via Sim).
    bgOnPlayerDeath: host.bgOnPlayerDeath,
    bgOnPlayerDamaged: host.bgOnPlayerDamaged,
    bgOnPlayerHealed: host.bgOnPlayerHealed,
    bgCancelFlagAura: host.bgCancelFlagAura,
    onMobKilledForWorldQuests: host.onMobKilledForWorldQuests,
    onNodeGatheredForWorldQuests: host.onNodeGatheredForWorldQuests,
    onObjectInteractedForWorldQuests: host.onObjectInteractedForWorldQuests,
    currentWorldQuestRotation: host.currentWorldQuestRotation,
    hasActiveWorldQuest: host.hasActiveWorldQuest,
    completeWorldQuestEscort: host.completeWorldQuestEscort,
  };
}

/** Canonicalize every vault half of a reagent plan and offer it to the host.
 *
 * Undefined means the action has no vault draw and the host was deliberately
 * not called. Null is a host refusal. A handle is an accepted reservation.
 * The cloned rows and array are frozen before crossing the host boundary, and
 * sorting uses code-unit order so it is deterministic across runtimes. Units
 * the draw will take from the crafter's OWN signed buckets are split into
 * their own signer-carrying takes (splitVaultTakesBySigner), so the host's
 * ledger rows name the identity that really leaves the vault. */
export function reservePlannedVaultConsumption(
  ctx: SimContext,
  pid: number,
  plans: readonly { readonly vault: readonly VaultConsumptionTake[] }[],
  vaultUpgrades: number,
): VaultConsumptionReservation | null | undefined {
  const takes: VaultConsumptionTake[] = [];
  for (const plan of plans) {
    for (const take of plan.vault) takes.push({ itemId: take.itemId, count: take.count });
  }
  if (takes.length === 0) return undefined;
  takes.sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : a.count - b.count));
  const meta = ctx.players.get(pid);
  const offered = meta
    ? splitVaultTakesBySigner(
        takes,
        meta.vault.stock,
        meta.vault.special,
        materialItemIds(),
        meta.name,
      )
    : takes;
  return ctx.reserveVaultConsumption(
    pid,
    Object.freeze(offered.map((take) => Object.freeze({ ...take }))),
    vaultUpgrades,
  );
}

/** Settle a planned vault reservation against what the apply loop really moved.
 *
 * The reservation is the DURABLE AUDIT RECORD for the whole planned take list,
 * so it may become durable only when every planned take committed. A shortfall
 * (consumePlayerVaultStock refusing a take) is reachable only by a bug, but
 * committing the full list anyway would overclaim rows for units that never
 * moved; cancel loses rows for the units that DID move, and under-claiming is
 * the safe direction for an audit record (recording only what committed). */
export function settleVaultConsumptionReservation(
  reservation: VaultConsumptionReservation | undefined,
  plannedTakes: number,
  movedTakes: number,
): void {
  if (!reservation) return;
  if (movedTakes === plannedTakes) reservation.commit();
  else reservation.cancel();
}
