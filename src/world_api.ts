// The surface the renderer + HUD need from a game world. The offline `Sim`
// satisfies this structurally; the online `ClientWorld` implements it by
// mirroring server snapshots and sending commands over the socket.
//
// `IWorld` is split into one interface per domain facet under `./world_api/`;
// this file re-aggregates them via `extends` and re-exports every facet aux type
// so every downstream `from '../world_api'` import path is unchanged. There is
// deliberately NO `./world_api/index.ts`: the bare specifier `./world_api` must
// keep resolving to THIS file, never the sibling directory.
//
// ---------------------------------------------------------------------------
// FACET MAP: the domain facets (each IWorld member assigned exactly once; the
// authoritative member COUNT lives in the pinned gates below, not this prose).
// One interface per file under ./world_api/; aux types travel with their
// facet. The authoritative member-per-facet split is the W0c parity test.
//
//   entity_roster.ts    IWorldEntityRoster   cfg/entities/player/moveInput/realm reads
//   combat.ts           IWorldCombat         ability casts, auto-attack, spirit release
//   targeting.ts        IWorldTargeting      target selection + tab cycling
//   interaction.ts      IWorldInteraction    civic-service readout + interact / loot / pickup
//   loot.ts             IWorldLoot           need/greed loot rolls
//   inventory.ts        IWorldInventory      bags, equipment, vendor, copper
//   cosmetics.ts        IWorldCosmetics      account skins + mech chroma
//   quests.ts           IWorldQuests         quest log + accept/turn-in/abandon
//   progression_xp.ts   IWorldProgressionXp  xp/lifetimeXp/prestige/rested/leaderboard
//   talents.ts          IWorldTalents        talents, specs, loadouts
//   pet.ts              IWorldPet            hunter-pet command surface
//   party.ts            IWorldParty          party/raid + raid-target markers
//   trade.ts            IWorldTrade          peer-to-peer trade window
//   chat.ts             IWorldChat           chat router + emotes
//   duel_arena.ts       IWorldDuelArena      duels + ranked arena + 2v2 fiesta
//   battleground.ts     IWorldBattleground   Thornhollow Fields 5v5 capture-the-flag queue + match view
//   social_graph.ts     IWorldSocialGraph    friends/blocks/guild (online-only frames)
//   market.ts           IWorldMarket         World Market browse/list/buy
//   mail.ts             IWorldMail           Ravenpost mail send/take + unread badge
//   dungeons.ts         IWorldDungeons       dungeon enter/leave + raid lockouts
//   delves.ts           IWorldDelves         delve runs, lockpick, companion
//   daily_rewards.ts    IWorldDailyRewards   daily WOC-holder rewards
//   telemetry.ts        IWorldTelemetry      fire-and-forget metrics sink
//   professions.ts      IWorldProfessions    skill/craft/recipe/node read surface (#1164; node
//                                            harvest read + action landed in #1121; recipe
//                                            content + basic crafting action landed in #1127)
//   bank.ts             IWorldBank           per-character deposit box (proximity-gated info +
//                                            deposit/withdraw/buy-slots)
//   guild_bank.ts       IWorldGuildBank      shared guild treasury + item store (guild-wide view
//                                            with `rights` marking what each may do,
//                                            proximity-gated info + gold/item/buy-slots commands)
//   mounts.ts           IWorldMounts         rideable ground mounts: pick + mount/dismount
//   lance_trial.ts      IWorldLanceTrial     the Shardpike balance trial: self view + verbs
//   vehicles.ts         IWorldVehicles       personal vehicle session + enter/action/leave
//   buddies.ts          IWorldBuddies        cosmetic followers: pick + summon/dismiss
//   dungeon_finder.ts   IWorldDungeonFinder  Dungeon Finder queue/proposals/premade board
//   deeds.ts            IWorldDeeds          earned deeds, lifetime stats, renown, active title,
//                                            rarity + the account-Renown leaderboard reads
//   farming.ts          IWorldFarming        the static garden-bed geography + the caller's own
//                                            plot rows (reads only in the patches-and-plots phase)
//   reliquary.ts        IWorldReliquary      sparse firstFind / marks / recent + pure completion
//   transport.ts        IWorldTransport      the scheduled ferry's phase, ship pose, passenger bit
//   world_pvp.ts        IWorldWorldPvp       the /pvp flag: self readout + raise/lower command
//   seating.ts          IWorldSeating        sit on a piece of furniture by its seat id
//   seasonal.ts         IWorldSeasonal       the running seasonal event + trick-or-treat
//
// THREE GATES pin this seam (run before any facet edit; the literal counts are
// pinned THERE and re-stale here, so this prose stays count-free):
//   tests/snapshots.test.ts        (W0a)  selfWireJson <-> applySnapshot round-trip;
//                                          ALL_DELTA_KEYS + TERSE_TO_IWORLD mapping.
//   tests/command_schema.test.ts   (W0b)  COMMAND_NAMES universe; ClientWorld send-set
//                                          subset-of dispatch-set; DISPATCH_ONLY.
//   tests/world_api_parity.test.ts (W0c)  IWORLD_MEMBERS present + same-kind on
//                                          Sim + ClientWorld; aggregate == disjoint
//                                          union of the facets.
// ---------------------------------------------------------------------------

import type { IWorldActionBar } from './world_api/action_bar';
import type { IWorldBank } from './world_api/bank';
import type { IWorldBattleground } from './world_api/battleground';
import type { IWorldBuddies } from './world_api/buddies';
import type { IWorldCardMinigame } from './world_api/card_minigame';
import type { IWorldChat } from './world_api/chat';
import type { IWorldCombat } from './world_api/combat';
import type { IWorldCosmetics } from './world_api/cosmetics';
import type { IWorldDailyRewards } from './world_api/daily_rewards';
import type { IWorldDeeds } from './world_api/deeds';
import type { IWorldDelves } from './world_api/delves';
import type { IWorldDuelArena } from './world_api/duel_arena';
import type { IWorldDungeonFinder } from './world_api/dungeon_finder';
import type { IWorldDungeons } from './world_api/dungeons';
import type { IWorldEntityRoster } from './world_api/entity_roster';
import type { IWorldFarming } from './world_api/farming';
import type { IWorldGuildBank } from './world_api/guild_bank';
import type { IWorldInteraction } from './world_api/interaction';
import type { IWorldInventory } from './world_api/inventory';
import type { IWorldLanceTrial } from './world_api/lance_trial';
import type { IWorldLoot } from './world_api/loot';
import type { IWorldMail } from './world_api/mail';
import type { IWorldMarket } from './world_api/market';
import type { IWorldMounts } from './world_api/mounts';
import type { IWorldParty } from './world_api/party';
import type { IWorldPet } from './world_api/pet';
import type { IWorldProfessions } from './world_api/professions';
import type { IWorldProgressionXp } from './world_api/progression_xp';
import type { IWorldQuests } from './world_api/quests';

export type { WorldQuestLeaderboardEntry, WorldQuestLeaderboardPage } from './world_api/quests';

import type { IWorldReliquary } from './world_api/reliquary';
import type { IWorldSeasonal } from './world_api/seasonal';
import type { IWorldSeating } from './world_api/seating';
import type { IWorldSocialGraph } from './world_api/social_graph';
import type { IWorldTalents } from './world_api/talents';
import type { IWorldTargeting } from './world_api/targeting';
import type { IWorldTelemetry } from './world_api/telemetry';
import type { IWorldTrade } from './world_api/trade';
import type { IWorldTransport } from './world_api/transport';
import type { IWorldVehicles } from './world_api/vehicles';
import type { IWorldWorldPvp } from './world_api/world_pvp';

// --- pass-through sim re-exports: downstream imports these FROM world_api ---
// Account flair is defined in the host-agnostic sim core (src/sim/account_flair.ts)
// because the server, the client mirror, and the HUD must all agree on its shape;
// it rides through this seam so render/ui never import a concrete world.
export type { PlayerFlair, StreamerLinks, StreamerPlatform } from './sim/account_flair';
export type {
  DeedsLeaderboardPage,
  DevLeaderboardPage,
  GuildLeaderboardPage,
  LeaderboardPage,
} from './sim/leaderboard_page';
export type {
  ArenaCombatant,
  ArenaFormat,
  ArenaStanding,
  DeedStats,
  OverheadEmoteId,
} from './sim/types';
export type { VehicleSession } from './world_api/vehicles';

// Online world and required-snapshot compatibility is encoded in the first
// WebSocket frame's discriminator. Changing the authoritative town layout or
// a required snapshot shape requires a new epoch: the strict discriminator
// makes both rolling-deploy directions fail closed before either binary loads
// a character into an incompatible world.
// 7 = Fate Threads moved from the marked target to the Warlock. Mixed binaries
// disagree about the authoritative resource carrier, so they must fail closed.
// 8 = the New Eastbrook program's Copper Dig relocation to the dig headland
// (new coast lobe, dig terrain stamp, moved camps/props/veins and colliders;
// docs/design/eastbrook-revamp/master-plan.md). Numbered 7 on the pre-merge
// eastbrook branch, which forked before the Fate Threads bump.
// 9 = phase 0b of the same program: the dig headland reverts to open sea (the
// ferry lane), the Copper Dig cluster moves northeast past Mirror Lake onto
// the Mirefen road, and the harbor-town plat's basin lobes and grading stamps
// land where the Sowfield stood. (8 on the pre-merge eastbrook branch.)
// 10 = Bank Storage adds required BankInfo socket and two-pool capacity fields.
// The pre-bank-storage release/v0.41.0 payload (then auth-world-9) lacks them,
// so mixed binaries must be rejected before the new client can consume the old
// six-field snapshot.
// 11 = Materials Vault snapshots require the identity-preserving `special`
// collection. An epoch-10 client can neither render nor select those rows, and
// an epoch-10 server would omit them, stranding deposited special materials.
// 13 = Varkhul's Forge Links became ten individual room runes with concentric
// movement controls. Mixed binaries disagree about actionable raid instructions,
// so they must fail closed before entering the world.
// 14 = Heroic Forge Links added orphaned-rune rescue state and neighbor signals.
// Older clients cannot render who is authorized to rescue an orphan.
// 15 = Forge Links became one five-track rune loom with moving controls, two
// waves on both difficulties, and explicit Normal/Heroic wire identity. Older
// clients would render ten overlapping stations and give unsafe instructions.
// 16 = Forge Links returned to ten separate room stations while retaining the
// moving controls and two-wave flow. Epoch 15 clients would stack every rune at
// one shared center and present the wrong interaction geometry.
// 17 = Forge Links added two authoritative crucible beams, blocker endpoints,
// forge overheat, and Forge Meltdown. Epoch 16 clients cannot show or react to
// those lethal signals, so mixed binaries must fail closed.
// 18 = Forge Links removed the rune interface and became persistent crucible
// pillars plus timed beam windows, forge heat and portal add waves. Epoch 17
// clients would still render obsolete runes and hide inactive pillar hardware.
// 19 = Varkhul added an authoritative moving Tempering Ray with a first-body
// interceptor. Epoch 18 clients cannot render its lethal line or safe blocker.
// 20 = Varkhul enlarged Cinder Orb fire from 2.4 to 3.5 yards. The persistent
// fire radius is authoritative, but the four-second player warning is compiled
// into the client, so epoch 19 clients would preview a dangerously smaller area.
// 21 = Heroic Varkhul added Worldfire, a compiled six-stage room-filling fire
// wall. Epoch 20 clients would take lethal damage from bands they cannot see.
// 22 = Varkhul's compiled Forgefather's Sweep footprint grew from 30 yards and
// 120 degrees to 42 yards and 140 degrees. Epoch 21 clients would display a
// dangerously smaller warning than the authoritative server damage.
// 23 = The Ignivar raid gained Molten Assembly as a compiled fourth room and
// Varkhul's Assembly gained authoritative wave/enemy counters. Epoch 22 clients
// do not know the new route or enough state to present its add phase safely.
// 24 = Ignivar's compiled arena floor gained a lowered lethal lava perimeter
// whose exact 4x4 stone-tile union and bridge footprint are shared by movement,
// damage and rendering. Epoch 23 clients would render and stand on the old full
// floor while the server burns and lowers the new perimeter.
// 25 = Ignivar's compiled Rain of Cinders cone length grew from 24 to 30 yards.
// Epoch 24 clients would display a dangerously shorter warning than the
// authoritative server damage.
// 26 = World Quests add server-authoritative automatic rewards plus the
// rotating owner snapshot. Older clients cannot present their availability,
// progress, or expiry, so they must be rejected before gameplay admission.
// 27 = World Quests add an authoritative rotating-tile beam puzzle. Older
// clients cannot send its tile-turn action or present its persisted board.
// 28 = World Quests add physical minigame activators and authoritative match-three
// swap/reset commands plus the persisted board, move and refill snapshot fields.
// 29 = World Quests add an authoritative freight-delivery objective and a public
// carried-cargo aura. Older clients cannot render or predict its movement state.
// 30 = World Quests add personal rotating shipwreck-salvage props. Older clients
// cannot gate, render, or select their stable object ids without leaking normal quest credit.
// 31 = World Quests add a moving, interactable public caravan escort. Older clients
// cannot identify its objective or render and start the authoritative escort entity.
// 32 = World Quests add owner-only, session-bound movement tracing readouts.
// Older clients cannot present the memorized outline or authoritative drawing trail.
// 33 = Nearby calligraphy blue trails and final ratings are a public snapshot surface.
// 34 = Ley Beam Alignment adds an authoritative attempt deadline and retry command.
// Older clients cannot render the remaining time or request a validated retry.
// 36 = Daily procedural minigames carry a generation day in personal progress.
// Older clients would display authored boards instead of the authoritative daily board.
// 37 = Ley cache relocates and Ley/Glider are both offered every day.
// 38 = Daily Ley boards use 32 distinct routes with varied perimeter endpoints.
// Older clients would rotate a different board for the same generation day.
// 39 = Glider camera pitch intent and authoritative wind-tunnel boosts.
// 40 = Glider recovery lift and the server-authoritative emergency boost command.
// (12 is deliberately unassigned: 13 through 25 were numbered 11 through 23 on
// the pre-merge raid branch, which forked before the Bank Storage and Materials
// Vault bumps above; that branch's 11 through 20 were in turn 9 through 18
// before the Eastbrook program bumps. The Masterwrought branch had also
// numbered its own bump 12 pre-merge, off the epoch-11 base; the v0.41.0 sync
// renumbered it 26 below so it sits above every raid epoch.)
// 26 = Masterwrought and farming ship together: equipped-instance snapshots
// carry required Perfecting fields (rank progress, the Perfected quality, an
// orange piece's chosen name) and the self wire carries the `fplot` farm-plot
// delta. An epoch-25 client can neither render Perfected copies nor a farm,
// and an epoch-25 server omits both, stranding Perfecting progress and plots.
// 27 = Material stacks carry exact per-source counts. Older clients cannot
// describe a selected source or preserve its identity through item commands.
// 28 = Corpse harvesting replaced the raw components array with a remembered,
// id-only per-material harvest preference plus a correlated status query.
// Epoch 27 clients still send the old components-array harvest command, which
// the server now rejects outright, and cannot render the new preference or
// query state, so mixed binaries must fail closed.
// 29 = The latest release branch landed two compiled changes together: the
// Nythraxis mechanics redo added Grave Eruption warning rings and Grave Flame
// patches as two server-authored snapshot families, `nythraxisEruptions` (the
// meteor row shape) and `nythraxisFlames`, encoded by server/nythraxis_wire.ts
// and decoded by src/net/ground_telegraph_wire.ts, plus Binding Sigil and
// Gravefire snapshot families, the Grave Flame kind field, the
// `nythraxisCallout` event, and the Bone Spike mob; and the Drakelands site
// swap (docs/design/drakelands-improvements) removed the Last Keep's castle
// to flat build land on the old Trollmoot rise, moots the trolls on the old
// keep grounds by the restored ruin ring, strips Wyrmwatch's dressing for the
// placer rebuild, and re-aims roads. An epoch-28 client would stand in rings
// and fire it cannot see, and would render a castle, a town, and camps the
// server no longer stands anywhere near, colliding with walls that are not
// there. A bump moves this constant, scripts/lib/world_auth.mjs and its
// .d.mts, tests/bank_wire_epoch.test.ts, and tests/world_auth_scripts.test.ts
// together.
// 42 = The World Quests branch merged onto epoch 29 (the release/v0.43.0
// sync). The branch had numbered its own compiled bumps 26 to 41 pre-merge off
// the epoch-25 base (automatic rewards, the beam, match-three and freight
// objectives, salvage props, the caravan escort, calligraphy tracing, the
// cannon vehicles and their commands, daily procedural boards, the glider
// boosts and the wisp maze session), so the merged wire sits above both: an
// epoch-29 client cannot decode the world-quest snapshot surfaces or send their
// commands, and an epoch-41 client lacks every release-side family above.
// 43 = The approved Farshore shipwreck replaces three eight-piece layouts with
// twelve authored pickups, new models and a moved work area. Older clients must
// not interpret the new stable IDs through the previous visual/layout tables.
// 44 = The hull is permanent scenery, not pickup 2147100100. Older clients
// would omit it with a new server; older servers would spawn a duplicate pickup.
// 45 = The fourth release/v0.44.0 base merge into integration/world-quests-v0440
// brings the release's epoch 30 (the scheduled Eastbrook ferry: its deck exists
// only at the berth where it lies docked, a second berth and boarding stage at
// Wickharbor, the ferry passenger bit in the snapshot) onto the branch's 44.
// Above both parents: an epoch-44 client would draw the ship moored and predict
// a deck the server has sailed away; an epoch-30 client lacks the world-quest
// wire. Both must fail closed.
// 46 = Wildheart's entrance gate collision moves from empty grass onto the
// visible stone feet. Epoch 45 clients predict the misplaced blockers, so
// mixed binaries must fail closed instead of restoring invisible walls.
// 47 = Large Materials Vault snapshots stream in bounded, paced chunks.
// Earlier clients cannot decode the transfer envelope and must fail closed.
// 48 = Withdraw #4297 and restore the preceding Wildheart gate collision.
// Epoch 46 and 47 clients still predict the withdrawn stone-foot blockers;
// reject them while preserving epoch 47's chunked vault envelope.
export const ONLINE_WORLD_LAYOUT_VERSION = 48 as const;
export const ONLINE_WORLD_AUTH_TYPE = `auth-world-${ONLINE_WORLD_LAYOUT_VERSION}` as const;
// The one wire literal both sides emit for a layout-epoch mismatch. The server
// rejects with it, the client synthesizes it for pre-epoch servers, and the UI
// matcher re-localizes it, so all three must stay byte-identical.
export const ONLINE_WORLD_INCOMPATIBLE_MESSAGE =
  'Game and server versions are incompatible. Reload or update, then try again.' as const;

// Snapshot timer wire capability shared by the browser mirror and authoritative
// server. Keep the version exact so rolling deploys can negotiate fail-closed.
export const STABLE_TIMER_WIRE_VERSION = 3 as const;
export type StableTimerWireVersion = typeof STABLE_TIMER_WIRE_VERSION;

// Warlock pet-bar signature command capability. It is negotiated independently
// from the world-layout epoch so rolling deploys fail closed for this optional
// behavior without disconnecting otherwise compatible clients.
export const PET_SPECIAL_WIRE_VERSION = 1 as const;
export type PetSpecialWireVersion = typeof PET_SPECIAL_WIRE_VERSION;

// Dungeon-entry facing acknowledgement capability. The exact entry generation
// proves the client observed the authoritative landing snapshot.
export const DUNGEON_ENTRY_FACING_WIRE_VERSION = 1 as const;
export type DungeonEntryFacingWireVersion = typeof DUNGEON_ENTRY_FACING_WIRE_VERSION;

// Absolute cooldown schedule in server simulation seconds. A number is the
// expiry for 1x recovery. The tuple adds a temporary recovery-rate segment;
// after acceleratedUntil, recovery continues at 1x until expiresAt.
export type StableCooldownWire =
  | number
  | readonly [expiresAt: number, recoveryRate: number, acceleratedUntil: number];

// --- facet aux-type + value re-exports (each travels with its facet file) ---
export type {
  ActionBarFormLayout,
  ActionBarLayout,
  ActionBarLayoutForm,
  ActionBarLayoutProfile,
  ActionBarLayoutProfiles,
  ActionBarLayoutRestore,
  ActionBarLayoutSave,
  ActionBarLayoutWire,
  ActionBarSlotAction,
  StoredActionBarLayout,
} from './world_api/action_bar';
export type {
  AccountBankInfo,
  BankBonusSource,
  BankInfo,
  VaultInfo,
  VaultSpecialRef,
} from './world_api/bank';
export type {
  BgFlagInfo,
  BgInfo,
  BgLadderEntry,
  BgMatchInfo,
  BgPlayerInfo,
  BgProposalInfo,
} from './world_api/battleground';
export type { CardMinigameInfo } from './world_api/card_minigame';
export { isOverheadEmoteId, OVERHEAD_EMOTES } from './world_api/chat';
export type {
  ActiveConsecration,
  ActiveFrostRing,
  ActiveIgnivarMeteorWarning,
  ActiveNythraxisBindingSigil,
  ActiveNythraxisGraveEruption,
  ActiveNythraxisGraveFlame,
  ActiveNythraxisGravefire,
  ActiveSporeBurst,
  ActiveTemporalHourglass,
  ActiveVarkhulAnvilMeteorWarning,
  ActiveVarkhulAssembly,
  ActiveVarkhulCinderFire,
  ActiveVarkhulCinderOrbProjectile,
  ActiveVarkhulForgestormWarning,
} from './world_api/combat';
export type { AccountCosmetics } from './world_api/cosmetics';
export type {
  DailyRewardEligibilityView,
  DailyRewardHistory,
  DailyRewardLeaderboardEntry,
  DailyRewardLeaderboardPage,
  DailyRewardPayoutLogEntry,
  DailyRewardSpinResult,
  DailyRewardSpinView,
  DailyRewardStatus,
  DailyRewardTaskView,
} from './world_api/daily_rewards';
export type {
  DeedsLeaderboardEntry,
  DeedsLeaderboardSelf,
  DeedsRarity,
} from './world_api/deeds';
export type {
  DelveCompanionInfo,
  DelveDailyInfo,
  DelveRunInfo,
  DelveShopOfferView,
  LockpickView,
} from './world_api/delves';
export type {
  ArenaInfo,
  ArenaLadderEntry,
  DuelInfo,
  FiestaAugmentOffer,
  FiestaMatchInfo,
  FiestaPowerupView,
  FiestaScoreboardPlayer,
} from './world_api/duel_arena';
export type {
  DungeonFinderApplicantView,
  DungeonFinderApplicationView,
  DungeonFinderBoard,
  DungeonFinderExpeditionView,
  DungeonFinderInfo,
  DungeonFinderListingView,
  DungeonFinderMyListingView,
  DungeonFinderProposalView,
  DungeonFinderQueueView,
  ExpeditionSettings,
} from './world_api/dungeon_finder';
export type { RaidLockout, RiftFloorView } from './world_api/dungeons';
export type {
  FarmPatchDef,
  FarmPlantKnobs,
  FarmPlotStatus,
  FarmPlotView,
} from './world_api/farming';
export {
  GUILD_BANK_LOG_KINDS,
  GUILD_BANK_LOG_LIMIT,
  GUILD_BANK_LOG_OP_KIND,
  type GuildBankInfo,
  type GuildBankLogEntry,
  type GuildBankLogKind,
  type GuildBankLogOp,
  type GuildBankLogView,
  type GuildVaultInfo,
  guildBankLogKindOf,
} from './world_api/guild_bank';
export type {
  CivicServiceKind,
  CivicServicePlacement,
  CorpseHarvestInfo,
  WorldInteractionOutcome,
} from './world_api/interaction';
export type { LanceGuidanceView, LanceTrialView } from './world_api/lance_trial';
export type { MailInfo, MailKindView, MailMessageView } from './world_api/mail';
export type { MarketInfo, MarketListingView, MarketSweepQuote } from './world_api/market';
export { queryDiffersFromEcho, searchDiffersFromEcho } from './world_api/market';
export type { MountRaceView } from './world_api/mounts';
export type { PartyInfo, PartyMemberAura, PartyMemberInfo } from './world_api/party';
export type {
  CraftingIdentityView,
  CraftResultView,
  DisenchantResultView,
  PerfectingSwapInfoView,
  PerfectingSwapRequest,
  PlayerProfessionsView,
  RecipeDef,
  ToolEffectSlotView,
} from './world_api/professions';
export type {
  DevLeaderboardEntry,
  GuildBoardCategory,
  GuildBoardOfficer,
  GuildLeaderboardEntry,
  GuildRosterEntry,
  GuildRosterInfo,
  LeaderboardEntry,
} from './world_api/progression_xp';
export type {
  ReliquaryCatalogCompletion,
  ReliquaryFirstFindView,
  ReliquaryPageCompletion,
  ReliquaryRarity,
} from './world_api/reliquary';
export type {
  CharacterProfile,
  CharacterSearchResult,
  FriendInfo,
  GuildEventInfo,
  GuildInfo,
  GuildMemberInfo,
  GuildPledgeInfo,
  GuildPledgeSettings,
  GuildRank,
  GuildRankDef,
  MyPledgeInfo,
  PresenceStatus,
  SocialInfo,
  WhoRosterEntry,
  WhoRosterInfo,
} from './world_api/social_graph';
export type { TradeInfo, TradeOffer } from './world_api/trade';
export type { TransportFerryView } from './world_api/transport';
export type {
  HillCalloutInfo,
  HillInfo,
  HillPhaseInfo,
  HillSide,
  HillStandingInfo,
  SkullBagAction,
  SkullBagInfo,
  WorldPvpInfo,
  WorldPvpRewardPause,
  WorldPvpZone,
} from './world_api/world_pvp';

// The aggregate seam. Empty body: every member lives on exactly one facet above,
// so `IWorld` is byte-identical to the pre-split flat interface and both the
// offline `Sim` and the online `ClientWorld` still satisfy it structurally.
export interface IWorld
  extends IWorldEntityRoster,
    IWorldCombat,
    IWorldTargeting,
    IWorldInteraction,
    IWorldLoot,
    IWorldInventory,
    IWorldCosmetics,
    IWorldQuests,
    IWorldProgressionXp,
    IWorldTalents,
    IWorldPet,
    IWorldParty,
    IWorldTrade,
    IWorldChat,
    IWorldDuelArena,
    IWorldBattleground,
    IWorldCardMinigame,
    IWorldSocialGraph,
    IWorldMarket,
    IWorldMail,
    IWorldDungeons,
    IWorldDelves,
    IWorldDailyRewards,
    IWorldTelemetry,
    IWorldProfessions,
    IWorldBank,
    IWorldGuildBank,
    IWorldDungeonFinder,
    IWorldActionBar,
    IWorldDeeds,
    IWorldReliquary,
    IWorldMounts,
    IWorldFarming,
    IWorldLanceTrial,
    IWorldVehicles,
    IWorldTransport,
    IWorldWorldPvp,
    IWorldBuddies,
    IWorldSeating,
    IWorldSeasonal {}

// ---------------------------------------------------------------------------
// Command schema (W0b): the shared wire-token vocabulary.
//
// COMMAND_NAMES is the canonical command universe: every entry is byte-identical
// to a `case 'X':` label in `server/game.ts` dispatchMessage and to a `cmd:'X'`
// literal that `src/net/online.ts` (ClientWorld) sends. Both files import this
// single table so the command-schema lockstep invariant has one source of truth:
// every ClientWorld send is provably a token the server dispatches.
//
// APPEND-ONLY: the wire string IS the protocol. Never rename or remove a token
// (that is a breaking protocol change); the table only ever grows, with new
// tokens added at the end. These literals are the one blessed string set in this
// otherwise string-free seam: they are types-as-data (no t(), no DOM), not
// player-facing copy.
//
// NOTE: this is the protocol vocabulary, deliberately not derived from any per
// command method name, because the wire tokens (`pinvite`, `qlinkaccept`,
// `unequip_item`, ...) intentionally differ from the IWorld member names.
export const COMMAND_NAMES = [
  'castSlot',
  'castAt',
  'cast',
  'cancel_aura',
  'target',
  'tab',
  'targetNearest',
  'tabFriendly',
  'targetNearestFriendly',
  'attack',
  'stopattack',
  'interact',
  'loot',
  'harvestCorpse',
  'lootRoll',
  'pickup',
  'accept',
  'turnin',
  'abandon',
  'qlinkaccept',
  'equip',
  'inv_move',
  'unequip_item',
  'use',
  'discard',
  'lock_item',
  'buy',
  'sell',
  'buyback',
  'sell_all_junk',
  'harvest_node',
  'craft_item',
  'place_mobile_station',
  'change_skin',
  'unequip_mech_chroma',
  'claim_event_skin',
  'change_weapon_skin',
  'release',
  'challengeResponse',
  'chat',
  'emote',
  'pinvite',
  'paccept',
  'pdecline',
  'pleave',
  'pkick',
  'ppromote',
  'praid',
  'punraid',
  'pmoveRaid',
  'setLootMaster',
  'masterAssign',
  'setMarker',
  'clearMarker',
  'readyrespond',
  'pet_abandon',
  'pet_rename',
  'pet_revive',
  'pet_attack',
  'pet_water_jet',
  'pet_taunt',
  'pet_auto_taunt',
  'pet_auto_water_jet',
  'pet_feed',
  'pet_heal',
  'pet_mode',
  'trade_req',
  'trade_accept',
  'trade_offer',
  'trade_confirm',
  'trade_cancel',
  // Landed beside its trade siblings rather than appended at the tail; this
  // list feeds only KNOWN_COMMANDS (a Set) and the CommandName union, and
  // moving an already-shipped token would be the very reorder the tail rule
  // forbids, so it stays filed here.
  'trade_close',
  'duel_req',
  'duel_accept',
  'duel_decline',
  'friend_add',
  'friend_remove',
  'block_add',
  'block_remove',
  'social_refresh',
  'guild_create',
  'guild_invite',
  'guild_accept',
  'guild_decline',
  'guild_leave',
  'guild_kick',
  'guild_promote',
  'guild_demote',
  'guild_pledge',
  'guild_pledge_withdraw',
  'guild_pledge_decide',
  'guild_pledge_settings',
  'guild_transfer',
  'guild_disband',
  'arena_queue',
  'arena_leave',
  'arena_augment',
  'card_queue_join',
  'card_queue_leave',
  'play_card',
  'card_forfeit',
  'prestige',
  'applyTalents',
  'respec',
  'setSpec',
  'saveLoadout',
  'switchLoadout',
  'deleteLoadout',
  'market_search',
  'market_sell_price_check',
  'market_list',
  'market_list_instance',
  'market_buy',
  'market_sweep_quote',
  'market_sweep',
  'market_cancel',
  'market_collect',
  'market_order_place',
  'market_order_fill',
  'market_order_cancel',
  'dev_level',
  'dev_teleport',
  'dev_give',
  'dev_complete_quest',
  'dev_complete_all_quests',
  'enter_crypt',
  'enter_dungeon',
  'leave_crypt',
  'leave_dungeon',
  'enter_delve',
  'leave_delve',
  'delve_interact',
  'companion_upgrade',
  'delve_buy',
  'lockpick_engage',
  'lockpick_action',
  'lockpick_abort',
  'lance_brace',
  'lance_thrust',
  'lance_release',
  'collect_delve_chest_loot',
  'delve_rite_choose',
  'telemetry',
  'equip_bag',
  'unequip_bag',
  'mail_send',
  'mail_take',
  'mail_delete',
  'mail_read',
  'guild_event_create',
  'guild_event_remove',
  'autoloot',
  'resurrect_corpse',
  'resurrect_healer',
  'pvp_resurrect',
  'bank_deposit',
  'bank_withdraw',
  'bank_buy_slots',
  'set_town_focus',
  'set_dungeon_difficulty',
  'heroic_buy',
  'crucible_buy',
  'mount_toggle',
  'buddy_toggle',
  'buddy_autoloot',
  'buddy_summon',
  'buddy_cosmetic',
  'mount_train_begin',
  'mount_train_answer',
  'mount_train_abort',
  'mount_race_start',
  'mount_race_cancel',
  'learn_riding',
  'releaseEmpowered',
  'df_roles',
  'df_queue',
  'df_queue_leave',
  'df_proposal',
  'df_list_create',
  'df_list_close',
  'df_apply',
  'df_apply_cancel',
  'df_app_respond',
  'rift_upgrade_item',
  // Retired with the band item-level ladder (the forge enchant is gone); the
  // token stays because this table is append-only, dispatched as a no-op.
  'rift_enchant_item',
  'rift_socket_gem',
  'deed_set_title',
  // personal chat ignores: the chat-only sibling of block_add/block_remove.
  // (An admin "mute" is a moderation action, not a wire command.)
  'ignore_add',
  'ignore_remove',
  'stow_weapon',
  // Local geometry recovery. Appended because wire tokens are never reordered.
  'unstuck',
  // Append-only protocol addition for the canonical Talents V2 row mutation.
  'selectTalentRow',
  'resurrect_respond',
  // Recipe training (Professions 2.0): learn a trainer-taught recipe
  // at its craft's station (Sim.trainRecipe via professions/training.ts).
  'train_recipe',
  // Tool effect slotting: attach a catalog effect to one gathering
  // profession's tool (Sim.slotToolEffect via professions/tools.ts slotEffect),
  // consuming one crafted charm copy from the sender's bags (the acquisition
  // craft). Keyed per PROFESSION rather than per tool item, because the live
  // harvest path resolves a tool tier and never a tool.
  'slot_tool_effect',
  // Tool effect recharge: refill the sender's slotted effect at the R39
  // arcane-material price and the R30 re-derived maximum
  // (Sim.rechargeToolEffect via professions/tools.ts resolveRechargeToolEffect).
  'recharge_tool_effect',
  // Per-character action-bar layout persistence: the owning client uploads its
  // full arranged layout (debounced) so it restores at login on any device.
  'save_hotbar_layout',
  // Enchanting profession actions (Professions 2.0): disenchant a held
  // piece into arcane materials, apply an enchant to a held copy, or salvage a
  // held piece into generic materials (Sim.disenchantItem/applyEnchant/salvageItem
  // via src/sim/professions/enchanting.ts and salvage.ts).
  'disenchant_item',
  'extract_essence',
  'apply_enchant',
  'salvage_item',
  // Maker's Bond unbind service (Professions 2.0): clear the
  // boundTo trade lock on one held bound commission piece for the
  // tier-scaled gold fee (Sim.unbindItem via src/sim/professions/
  // commission.ts).
  'unbind_item',
  // Guild billboard: set (or clear, with '') the officer-editable message
  // pinned atop the social window's Guild tab (SocialService.guildSetMotd).
  'guild_set_motd',
  // Guild roster expansion: the Guild Master buys the next 20-seat page from
  // their own purse (SocialService.guildBuyRosterPage); no client fields.
  'guild_buy_roster_page',
  // Template-authored active on a controlled pet (Abyssal Chain, Felbolt)
  // plus its pet-bar autocast toggle.
  'pet_special',
  'pet_auto_special',
  // Commission order board (Professions 2.0, issue #1298): open/cancel a
  // commission request, or accept/deliver one as a crafter (Sim.
  // openCommissionOrder/cancelCommissionOrder/acceptCommissionOrder/
  // deliverCommissionOrder via src/sim/professions/commission_order.ts).
  'open_commission_order',
  'cancel_commission_order',
  'accept_commission_order',
  'deliver_commission_order',
  // "Stop Auto-Attack on Target Switch" QoL preference (issue #1358): mirrors
  // the client setting onto the authoritative Targeting slice so every
  // target-switch selector can gate on it (Sim.setStopAutoAttackOnTargetSwitch
  // via src/sim/targeting.ts).
  'stopAutoAttackOnTargetSwitch',
  // Thornhollow Fields 5v5 capture-the-flag: queue join/leave and the deliberate
  // battleground action press (flag pickup; Sim.bgQueueJoin/bgQueueLeave/
  // bgFlagAction via src/sim/social/battleground.ts). dev_bg_start is the
  // env-gated force-start (dispatch-only, below).
  'bg_queue',
  'bg_leave',
  'bg_respond',
  'bg_flag',
  'dev_bg_start',
  // Profiler-only server authority: idempotently prevents incoming damage while
  // preserving normal outgoing damage and incoming hit presentation.
  'dev_profiler_invulnerable',
  // The Guild Bank cluster (shared treasury + item store, viewable guild-wide,
  // EDITABLE only with the matching guild bank right: every token below is a mutating op the sim
  // refuses for a plain member, src/sim/guild_bank.ts). Its own guild_bank_*
  // tokens forever, NEVER a reuse
  // of the personal bank_* strings (state.md decision; pinned by
  // tests/command_facets.test.ts). `slot` is a container index and `count`
  // optional (the bank_* wire idiom); `amount` is copper. The Sim owns every
  // gameplay rule (banker proximity, the guild bank right it needs, quest-bind,
  // caps, table price); the server validates shape only.
  'guild_bank_deposit_gold',
  'guild_bank_withdraw_gold',
  'guild_bank_deposit',
  'guild_bank_withdraw',
  // RETIRED (dispatch-only tombstone): the guild level sizes the bank now.
  'guild_bank_buy_slots',
  // The guild bank ACTIVITY LOG request (the guild-visible history of the
  // append-only bank_ledger rows; readable by every member since the v0.35
  // member read-only view). A pure READ token: it mutates nothing, and
  // its answer comes back on its own one-shot 'gbanklog' frame rather than the
  // 20 Hz snapshot, because the payload is cold, identical for every member of
  // the guild, and 50 rows wide. Sent only while the log view is open.
  'guild_bank_log',
  // Paperdoll eye toggle: helmet-visibility preference on the composed body.
  // Appended because wire tokens are never reordered.
  'set_helm',
  // One-shot bag clean-up (IWorldInventory.sortInventory): no payload, the
  // sim consolidates and restamps cell hints deterministically. Appended
  // because wire tokens are never reordered.
  'inv_sort',
  // Book of Deeds nameplate border selection, the sibling of 'deed_set_title'.
  // Appended rather than filed beside its twin because wire tokens are never
  // reordered.
  'deed_set_border',
  // The backward half of the Tab cycle (IWorldTargeting.tabTargetPrev): no
  // payload, the sim resolves the previous enemy in the same ordered list Tab
  // walks forward. Appended because wire tokens are never reordered.
  'tabPrev',
  // Farming's growth phase: sow a crop into a garden bed, and pull it back
  // out (Sim.plantCrop / Sim.harvestCrop via src/sim/professions/farming.ts).
  // Both carry IDS ONLY (`bed`, and `crop` on the plant): the seed cost, the
  // pre-rolled growth script, the deadline and the yield are all resolved
  // sim-side, so there is no item payload on this wire to forge. Appended
  // because wire tokens are never reordered.
  'plant_crop',
  'harvest_crop',
  // Farming's knobs phase: trade withered husks for compost at the sim's
  // fixed ratio (Sim.convertHusks via src/sim/professions/farming.ts). NO
  // PAYLOAD AT ALL: the ratio, the batch count and both item ids are resolved
  // sim-side from the sender's own bags, so there is nothing on this wire to
  // forge. Appended because wire tokens are never reordered.
  'convert_husks',
  // The shared feast (Sim.placeFeast / Sim.consumeFeast via
  // src/sim/professions/feast.ts). place_feast carries only an optional bag
  // slot naming the copy to spend (the feast item id, charges, expiry and the
  // anti-abuse rule resolve sim-side); consume_feast carries the feast ENTITY
  // id only, and every outcome (ledger, charges, range, the Well Fed mint) is
  // server state.
  // Appended because wire tokens are never reordered.
  'place_feast',
  'consume_feast',
  // The Materials Vault: the per-material, gold-upgraded material store beside the
  // personal slot bank (src/sim/materials_vault.ts). Appended at the END because
  // wire tokens are never reordered, so these deliberately do NOT sit beside the
  // bank_* cluster they belong to by domain. `slot` is a carried-inventory index
  // and `count` optional (the bank_* wire idiom); withdraw is keyed by `itemId`
  // instead, because the vault has no slots to index. The Sim owns every gameplay
  // rule (banker proximity, material scope, per-material cap, exact copper).
  'vault_deposit',
  'vault_withdraw',
  'vault_buy_upgrade',
  // The vault's batched deposit-all sweep (Bank Storage Phase 03): ONE
  // server-side command, argument-free, so even a full carried sweep (112
  // slots at the phase 05 bag ceiling) costs one
  // command-lane token and one batched ledger write instead of a send per
  // slot. Appended at the END because wire tokens are never reordered.
  'vault_deposit_all',
  // Bank bag sockets (Bank Storage phase 07): the three socket commands the
  // phase 06 sim bodies gate (unlock in order for exact copper; socket a
  // CARRIED payload-free bag, `item` + optional integer `socket` + optional
  // integer `slot` naming the exact carried copy, the equip_bag wire shape
  // verbatim; unsocket by integer `socket`). Appended at the END because wire
  // tokens are never reordered, so these deliberately do NOT sit beside the
  // bank_* cluster they belong to by domain. The Sim owns every gameplay rule
  // (banker proximity, unlock order and price, the payload peek, the
  // carried-side unsocket fit); dispatch is shape-only in server/bank_wire.ts.
  'bank_unlock_socket',
  'bank_socket_bag',
  'bank_unsocket_bag',
  // The Perfecting stage (Masterwrought phase 12, IWorldProfessions.perfectItem):
  // one attempt on a worn (`slot`) or bagged (`bag`) apex piece; the server
  // validates the ref shape and the sim resolves every gate and the one roll.
  // Appended because wire tokens are never reordered.
  'perfect_item',
  'material_separate',
  'material_combine',
  // The corpse-harvest preference (Intentional Gathering PR3): a stored
  // player setting, never a harvest action (no kit/location/combat/cost
  // gate). `raw` is a material item id or the 'all' token
  // (HARVEST_PREFERENCE_ALL_TOKEN), re-validated server-side through the
  // same parseHarvestPreferenceCommand the sim's own load path uses.
  // Appended at the END because wire tokens are never reordered. Like
  // harvest_node/craft_item and the rest of the IWorldProfessions surface,
  // this is deliberately UNTAGGED in COMMAND_FACETS below (the row-less W6
  // PARTIAL design; see FACET_PROFESSIONS in tests/world_api_parity.test.ts).
  'set_harvest_preference',
  // The selected-corpse status query (corpse-status-contract.md): a
  // correlated, non-mutating read (`{id, rid}` in, `{t:'corpseHarvestInfo',
  // id, rid, info}` out), never a harvest action. Appended at the END, like
  // every wire token above.
  'inspectCorpseHarvest',
  // Intentional Gathering PR4 (docs/prd/intentional-gathering/goal-projection-
  // contract.md): track/clear the viewer's single explicit gathering goal.
  // `track_gathering_recipe` carries a recipe id plus the requested batch
  // count; `track_gathering_commission` carries only the order id (the sim
  // resolves and captures the live accepted order itself); `clear_gathering_
  // goal` carries no payload. Like harvest_node/craft_item and the rest of the
  // IWorldProfessions surface, these are deliberately UNTAGGED in
  // COMMAND_FACETS below (the row-less W6 PARTIAL design; see
  // FACET_PROFESSIONS in tests/world_api_parity.test.ts). Appended at the END
  // because wire tokens are never reordered.
  'track_gathering_recipe',
  'track_gathering_commission',
  'clear_gathering_goal',
  // The Perfecting rank exchange (Masterwrought phase 15): swap the rank
  // progress of two owned pinned copies from the same Crucible collection
  // (which may be different slots or item ids) after explicit confirmation.
  // Appended at the END, after the gathering-goal cluster above, because wire
  // tokens are never reordered.
  'swap_perfecting_ranks',
  // Wear or take off an owned account mount skin on this character.
  'change_mount_skin',
  // The Social window's Who tab: ask for the realm roster (answered by the
  // `who` frame, mirrored as IWorldSocialGraph.whoInfo).
  'who',
  // World-quest beam puzzle: rotate one bounded tile on the authoritative
  // board. Appended because wire tokens are never reordered.
  'world_quest_puzzle_rotate',
  'world_quest_match3_swap',
  'world_quest_match3_reset',
  'vehicle_enter',
  'vehicle_action',
  'vehicle_leave',
  'world_quest_accuse',
  'world_quest_shadow',
  'world_quest_puzzle_reset',
  'world_quest_glider_boost',
  'world_quest_start',
  'world_quest_reroll',
  'world_quest_weekly_choose',
  'world_quest_weekly_commend',
  // Clue Scrolls: drop the active treasure hunt (IWorldQuests.abandonClueHunt).
  'clue_hunt_abandon',
  'weekly_reward_claim',
  'weekly_reward_open',
  // World PvP: raise or lower the /pvp flag (IWorldWorldPvp.setWorldPvpFlag;
  // the bare /pvp chat line toggles through the sim's own chat router).
  'pvp_flag',
  // Guild custom ranks (docs/prd/guild-custom-ranks.md): the Guild Master
  // replaces the guild's rank ladder (titles, order, permissions).
  'guild_set_ranks',
  'df_expedition_open',
  'df_expedition_travel',
  'df_expedition_apply',
  'df_expedition_configure',
  'weekly_loot_spec',
  // World PvP Skull Bag: store or take trophy skulls (IWorldWorldPvp.skullBagAction).
  'skull_bag',
  // Allied Hearthstone: a faction quartermaster binds the stone to its hub
  // (IWorldQuests.attuneAlliedHearthstone, the quest dialog's attune row).
  'allied_hearthstone_attune',
  'account_bank_list',
  'account_bank_select',
  'account_bank_transfer',
  'membership_claim_armour',
  'courier_dispatch',
  // A dungeon guide's offer answered for the whole group
  // (IWorldDungeons.answerDungeonGuide; src/sim/dungeon_guide owns every rule).
  'dungeon_guide_answer',
  // Rename a specific summoned buddy; the sim verifies its current owner.
  'buddy_rename',
  'referralCards',
  // Sit on a piece of furniture by its seat id (IWorldSeating.sitOnSeat).
  'sit_seat',
  // Lantern Hall's quartermaster: buy one cosmetic for Lantern Seals
  // (IWorldQuests.buyGuildCosmetic; src/sim/guild_quartermaster.ts). Appended at the END
  // because wire tokens are never reordered.
  'guild_buy_cosmetic',
  // Say trick or treat to an NPC (IWorldSeasonal.trickOrTreat; src/sim/seasonal/).
  'trick_or_treat',
  // Guild bank bag sockets (IWorldGuildBank.guildBankSocketBag /
  // guildBankUnsocketBag; src/sim/guild_bank_sockets.ts): the bank_*_socket
  // wire shapes under the guild_bank_* prefix (never a reuse of the personal
  // tokens). Sockets open free with the guild level, so the unlock token is a
  // retired dispatch-only tombstone. Dispatch is shape-only in
  // server/guild_bank_wire.ts.
  // Appended at the END because wire tokens are never reordered.
  'guild_bank_unlock_socket',
  'guild_bank_socket_bag',
  'guild_bank_unsocket_bag',
  // Guild material vault (IWorldGuildBank.guildVaultWithdraw;
  // src/sim/guild_vault.ts). Depositing reuses guild_bank_deposit; the vault
  // grows with the guild level, so the buy token is a retired dispatch-only
  // tombstone.
  'guild_vault_withdraw',
  'guild_vault_buy_rung',
  // Deposit all materials (IWorldGuildBank.guildBankDepositMaterials).
  'guild_bank_deposit_materials',
] as const;

// The union both the send path (`online.ts`) and the dispatch switch
// (`game.ts`) reference.
export type CommandName = (typeof COMMAND_NAMES)[number];

// Dispatch-only extras: commands the server routes but ClientWorld never sends.
// `dev_*` are env-gated cheats (ALLOW_DEV_COMMANDS, never production);
// `enter_crypt`/`leave_crypt` are legacy aliases that fall through to the
// dungeon cases; `targetNearest`
// is called directly on the Sim by the headless RL action layer, never over the
// wire. Each must be a member of COMMAND_NAMES (the `satisfies` enforces it).
export const DISPATCH_ONLY_COMMANDS = [
  // Retired buddy-look command, retained as an inert append-only protocol token.
  'buddy_cosmetic',
  'dev_level',
  'dev_teleport',
  'dev_give',
  'dev_complete_quest',
  'dev_complete_all_quests',
  'enter_crypt',
  'leave_crypt',
  'targetNearest',
  'dev_bg_start',
  // Riding-lesson leftovers: 'mount_train_answer' (the removed lean-cue arm) and
  // 'mount_train_abort' (the removed course minigame's cancel) no longer have a
  // ClientWorld sender, but the wire strings ARE the protocol (append-only), so
  // the server keeps dispatching them: answer as a no-op, abort as a session
  // abandon.
  'mount_train_answer',
  'mount_train_abort',
  'dev_profiler_invulnerable',
  // The retired Riftbound forge enchant: no sender since the band item-level
  // ladder replaced enchants with gem ratings; the server dispatches it as a
  // no-op tombstone (server/game.ts).
  'rift_enchant_item',
  // The retired guild bank purchases (slot ladder, socket unlock, vault rung):
  // the guild level now sizes the bank, opens its sockets and grows its vault,
  // so no client sends these, but an older client still may; the server
  // dispatches them as silent no-op tombstones (server/game.ts), never as an
  // unknown command the bot detector would count.
  'guild_bank_buy_slots',
  'guild_bank_unlock_socket',
  'guild_vault_buy_rung',
] as const satisfies readonly CommandName[];

export type DispatchOnlyCommand = (typeof DISPATCH_ONLY_COMMANDS)[number];

// The tokens ClientWorld is allowed to send: the full vocabulary minus the
// dispatch-only extras. The typed `cmd()` send path is keyed to this, so a send
// of any dispatch-only token is a compile error.
export type ClientCommand = Exclude<CommandName, DispatchOnlyCommand>;

// ---------------------------------------------------------------------------
// Command facet tags (W6+). APPEND-ONLY metadata (a retired token's row goes
// with it, since the map is keyed by ClientCommand) that names, for each wire
// command, the IWorld facet whose method sends it, so the command universe is
// discoverable by domain. Like COMMAND_NAMES this is types-as-data, not
// player-facing copy (no t(), no DOM); it never gates the wire (COMMAND_NAMES is
// the protocol). PARTIAL by design: each cluster slice (W6-W10) appends its
// facet's commands, and members with no wire command (roster reads like `cfg`,
// the HUD-read `activeLootRolls`) are deliberately absent. Keyed by ClientCommand
// so a dispatch-only token (e.g. `targetNearest`, the RL-only Sim action) can
// never be tagged.
export type WorldFacet =
  | 'IWorldEntityRoster'
  | 'IWorldCombat'
  | 'IWorldTargeting'
  | 'IWorldInteraction'
  | 'IWorldLoot'
  | 'IWorldInventory'
  | 'IWorldCosmetics'
  | 'IWorldQuests'
  | 'IWorldProgressionXp'
  | 'IWorldProfessions'
  | 'IWorldTalents'
  | 'IWorldPet'
  | 'IWorldParty'
  | 'IWorldTrade'
  | 'IWorldChat'
  | 'IWorldDuelArena'
  | 'IWorldBattleground'
  | 'IWorldCardMinigame'
  | 'IWorldSocialGraph'
  | 'IWorldMarket'
  | 'IWorldMail'
  | 'IWorldDungeons'
  | 'IWorldDelves'
  | 'IWorldDailyRewards'
  | 'IWorldTelemetry'
  | 'IWorldBank'
  | 'IWorldGuildBank'
  | 'IWorldDungeonFinder'
  | 'IWorldActionBar'
  | 'IWorldDeeds'
  | 'IWorldReliquary'
  | 'IWorldMounts'
  | 'IWorldFarming'
  | 'IWorldLanceTrial'
  | 'IWorldVehicles'
  | 'IWorldWorldPvp'
  | 'IWorldBuddies'
  | 'IWorldSeating'
  | 'IWorldSeasonal';

export const COMMAND_FACETS = {
  weekly_reward_claim: 'IWorldBank',
  weekly_reward_open: 'IWorldBank',
  weekly_loot_spec: 'IWorldBank',
  // IWorldCombat: ability casts, auto-attack, spirit release.
  cast: 'IWorldCombat',
  castSlot: 'IWorldCombat',
  castAt: 'IWorldCombat',
  releaseEmpowered: 'IWorldCombat',
  cancel_aura: 'IWorldCombat',
  attack: 'IWorldCombat',
  stopattack: 'IWorldCombat',
  release: 'IWorldCombat',
  unstuck: 'IWorldCombat',
  world_quest_puzzle_rotate: 'IWorldQuests',
  world_quest_match3_swap: 'IWorldQuests',
  world_quest_match3_reset: 'IWorldQuests',
  world_quest_accuse: 'IWorldQuests',
  world_quest_shadow: 'IWorldQuests',
  world_quest_puzzle_reset: 'IWorldQuests',
  world_quest_glider_boost: 'IWorldQuests',
  world_quest_start: 'IWorldQuests',
  world_quest_reroll: 'IWorldQuests',
  clue_hunt_abandon: 'IWorldQuests',
  allied_hearthstone_attune: 'IWorldQuests',
  // Ghost resurrection: run the spirit to its corpse, or accept the Spirit Healer's
  // resurrection (with Resurrection Sickness). Wire strings are snake_case by design.
  resurrect_corpse: 'IWorldCombat',
  resurrect_healer: 'IWorldCombat',
  pvp_resurrect: 'IWorldCombat',
  resurrect_respond: 'IWorldCombat',
  // IWorldTargeting: target selection + tab cycling.
  target: 'IWorldTargeting',
  tab: 'IWorldTargeting',
  tabPrev: 'IWorldTargeting',
  targetNearestFriendly: 'IWorldTargeting',
  tabFriendly: 'IWorldTargeting',
  stopAutoAttackOnTargetSwitch: 'IWorldTargeting',
  // IWorldLoot: need-greed roll submit.
  lootRoll: 'IWorldLoot',
  // IWorldInventory: non-fungible Rift gear progression. These mutate the
  // authoritative inventory copy; every cost and payload is validated again
  // in the sim before the item instance is changed. (salvage_item rides the
  // professions surface and, like the other enchanting-family commands and
  // perfect_item, has no facet row here: the legacy professions commands
  // remain row-less by the W6 PARTIAL design, their members pinned by
  // tests/world_api_parity.test.ts FACET_PROFESSIONS instead.)
  rift_upgrade_item: 'IWorldInventory',
  rift_socket_gem: 'IWorldInventory',
  swap_perfecting_ranks: 'IWorldProfessions',
  // IWorldInventory: the one-shot bag clean-up; the sim re-derives the whole
  // arrangement, so there is no payload to validate.
  inv_sort: 'IWorldInventory',
  material_separate: 'IWorldInventory',
  material_combine: 'IWorldInventory',
  // IWorldTelemetry: fire-and-forget metrics sink.
  telemetry: 'IWorldTelemetry',
  // IWorldProgressionXp: opt-in cosmetic prestige (leaderboard is a REST GET, no
  // wire command; the XP/milestone reads ride the self-snapshot, not a send).
  prestige: 'IWorldProgressionXp',
  // IWorldTalents: allocation commits + loadout edits (talentPoints is a local
  // compute with no send; the server re-validates every allocation).
  applyTalents: 'IWorldTalents',
  respec: 'IWorldTalents',
  setSpec: 'IWorldTalents',
  selectTalentRow: 'IWorldTalents',
  saveLoadout: 'IWorldTalents',
  switchLoadout: 'IWorldTalents',
  deleteLoadout: 'IWorldTalents',
  // IWorldCosmetics: skin + mech-chroma equips (snake_case wire strings, by design).
  change_skin: 'IWorldCosmetics',
  claim_event_skin: 'IWorldCosmetics',
  unequip_mech_chroma: 'IWorldCosmetics',
  change_weapon_skin: 'IWorldCosmetics',
  stow_weapon: 'IWorldCosmetics',
  set_helm: 'IWorldCosmetics',
  // IWorldPet: hunter-pet commands (snake_case wire strings, by design; pet state
  // mirrors on the owned-mob entity wire, not a self-snapshot field).
  pet_abandon: 'IWorldPet',
  pet_rename: 'IWorldPet',
  pet_revive: 'IWorldPet',
  pet_attack: 'IWorldPet',
  pet_water_jet: 'IWorldPet',
  pet_taunt: 'IWorldPet',
  pet_auto_taunt: 'IWorldPet',
  pet_auto_water_jet: 'IWorldPet',
  pet_special: 'IWorldPet',
  pet_auto_special: 'IWorldPet',
  pet_feed: 'IWorldPet',
  pet_heal: 'IWorldPet',
  pet_mode: 'IWorldPet',
  // IWorldParty: party/raid commands + raid-target markers (terse wire strings; the
  // markers belong to IWorldParty, not IWorldTargeting; partyInfo/markerFor are
  // snapshot reads with no send).
  pinvite: 'IWorldParty',
  paccept: 'IWorldParty',
  pdecline: 'IWorldParty',
  pleave: 'IWorldParty',
  pkick: 'IWorldParty',
  ppromote: 'IWorldParty',
  praid: 'IWorldParty',
  punraid: 'IWorldParty',
  pmoveRaid: 'IWorldParty',
  setLootMaster: 'IWorldParty',
  masterAssign: 'IWorldParty',
  setMarker: 'IWorldParty',
  clearMarker: 'IWorldParty',
  readyrespond: 'IWorldParty',
  // IWorldTrade: peer-to-peer trade-window commands (tradeInfo is a snapshot read,
  // no send).
  trade_req: 'IWorldTrade',
  trade_accept: 'IWorldTrade',
  trade_offer: 'IWorldTrade',
  trade_confirm: 'IWorldTrade',
  trade_cancel: 'IWorldTrade',
  trade_close: 'IWorldTrade',
  // IWorldDuelArena: duels + rated-arena queue + the 2v2 Fiesta augment pick. Fiesta
  // has no top-level member (it lives in arenaInfo.match.fiesta and flows over the
  // events queue); arena_augment is its only command. duelInfo/arenaInfo are snapshot
  // reads (no send).
  duel_req: 'IWorldDuelArena',
  duel_accept: 'IWorldDuelArena',
  duel_decline: 'IWorldDuelArena',
  arena_queue: 'IWorldDuelArena',
  arena_leave: 'IWorldDuelArena',
  arena_augment: 'IWorldDuelArena',
  // IWorldBattleground: the Thornhollow Fields queue + the deliberate flag action.
  bg_queue: 'IWorldBattleground',
  bg_leave: 'IWorldBattleground',
  bg_respond: 'IWorldBattleground',
  bg_flag: 'IWorldBattleground',
  // IWorldCardMinigame: the Card Duel minigame queue + in-match card plays.
  // cardMinigameInfo is a snapshot read (no send).
  card_queue_join: 'IWorldCardMinigame',
  card_queue_leave: 'IWorldCardMinigame',
  play_card: 'IWorldCardMinigame',
  card_forfeit: 'IWorldCardMinigame',
  // IWorldSocialGraph: friends/blocks/guild commands (online only; resolved
  // server-side by character name, handled by the #4 SocialService). socialInfo
  // arrives via the social/socialpos frames (no command); searchCharacters is a REST
  // GET (no wire command); accountFlair is a pure local read of the flair the entity
  // wire and the chat event already carry (no command); social_refresh is a
  // dispatch-only server push (untagged).
  referralCards: 'IWorldSocialGraph',
  social_refresh: 'IWorldSocialGraph',
  friend_add: 'IWorldSocialGraph',
  friend_remove: 'IWorldSocialGraph',
  block_add: 'IWorldSocialGraph',
  block_remove: 'IWorldSocialGraph',
  ignore_add: 'IWorldSocialGraph',
  ignore_remove: 'IWorldSocialGraph',
  guild_create: 'IWorldSocialGraph',
  guild_invite: 'IWorldSocialGraph',
  guild_pledge: 'IWorldSocialGraph',
  guild_pledge_withdraw: 'IWorldSocialGraph',
  guild_pledge_decide: 'IWorldSocialGraph',
  guild_pledge_settings: 'IWorldSocialGraph',
  guild_accept: 'IWorldSocialGraph',
  guild_decline: 'IWorldSocialGraph',
  guild_leave: 'IWorldSocialGraph',
  guild_kick: 'IWorldSocialGraph',
  guild_promote: 'IWorldSocialGraph',
  guild_demote: 'IWorldSocialGraph',
  guild_transfer: 'IWorldSocialGraph',
  guild_disband: 'IWorldSocialGraph',
  guild_event_create: 'IWorldSocialGraph',
  guild_event_remove: 'IWorldSocialGraph',
  guild_set_motd: 'IWorldSocialGraph',
  guild_buy_roster_page: 'IWorldSocialGraph',
  who: 'IWorldSocialGraph',
  guild_set_ranks: 'IWorldSocialGraph',
  // IWorldMarket: World Market browse/list/buy/cancel/collect (snake_case wire
  // strings, by design). marketInfo is a snapshot read (no send, untagged).
  market_search: 'IWorldMarket',
  lock_item: 'IWorldInventory',
  market_sell_price_check: 'IWorldMarket',
  market_list: 'IWorldMarket',
  market_list_instance: 'IWorldMarket',
  market_buy: 'IWorldMarket',
  market_sweep_quote: 'IWorldMarket',
  market_sweep: 'IWorldMarket',
  market_cancel: 'IWorldMarket',
  market_collect: 'IWorldMarket',
  market_order_place: 'IWorldMarket',
  market_order_fill: 'IWorldMarket',
  market_order_cancel: 'IWorldMarket',
  // IWorldMail: Ravenpost letters (snake_case wire strings, by design). mailInfo /
  // mailUnread are snapshot reads (no send, untagged).
  mail_send: 'IWorldMail',
  mail_take: 'IWorldMail',
  mail_delete: 'IWorldMail',
  mail_read: 'IWorldMail',
  // IWorldDungeons: dungeon enter/leave. raidLockouts is a snapshot-derived read
  // (no send, untagged). enter_crypt/leave_crypt are legacy dispatch-only aliases
  // (untagged; on the DISPATCH_ONLY_COMMANDS allowlist), NOT IWorldDungeons.
  enter_dungeon: 'IWorldDungeons',
  leave_dungeon: 'IWorldDungeons',
  set_dungeon_difficulty: 'IWorldDungeons',
  heroic_buy: 'IWorldDungeons',
  // IWorldDelves: delve enter/leave + interact + companion upgrade + Marks-vendor buy
  // + lockpick lifecycle + chest collect. Note the wire-name skew: delveBuyShopItem
  // sends `delve_buy`, so the tag is keyed on the WIRE string `delve_buy`. The reads
  // delveShopOffers (pure client compute from the dclears mirror), lockpickState
  // (event-rebuilt), delveRun/companionState/delveMarks/companionUpgrades/delveDaily
  // (snapshot reads) carry no command and stay untagged.
  enter_delve: 'IWorldDelves',
  leave_delve: 'IWorldDelves',
  delve_interact: 'IWorldDelves',
  companion_upgrade: 'IWorldDelves',
  delve_buy: 'IWorldDelves',
  lockpick_engage: 'IWorldDelves',
  lockpick_action: 'IWorldDelves',
  lockpick_abort: 'IWorldDelves',
  collect_delve_chest_loot: 'IWorldDelves',
  delve_rite_choose: 'IWorldDelves',
  // IWorldBank: the per-character deposit box (snake_case wire strings, by design).
  // bankInfo is a proximity-gated snapshot read (no send, untagged).
  courier_dispatch: 'IWorldBank',
  bank_deposit: 'IWorldBank',
  account_bank_list: 'IWorldBank',
  account_bank_select: 'IWorldBank',
  account_bank_transfer: 'IWorldBank',
  membership_claim_armour: 'IWorldInventory',
  bank_withdraw: 'IWorldBank',
  bank_buy_slots: 'IWorldBank',
  // The Materials Vault rides the SAME facet as the personal bank (same bursars,
  // same proximity gate); vaultInfo is a proximity-gated snapshot read (no send,
  // untagged), exactly like bankInfo above.
  vault_deposit: 'IWorldBank',
  vault_withdraw: 'IWorldBank',
  vault_buy_upgrade: 'IWorldBank',
  vault_deposit_all: 'IWorldBank',
  // The bank bag sockets ride the SAME facet again (same bursars, same
  // proximity gate; Bank Storage phase 07); the socket readouts ride the
  // bankInfo snapshot read above (no send, untagged).
  bank_unlock_socket: 'IWorldBank',
  bank_socket_bag: 'IWorldBank',
  bank_unsocket_bag: 'IWorldBank',
  // IWorldGuildBank: the rights-gated shared guild treasury + item store
  // (snake_case wire strings, by design; its OWN tokens, never a bank_* reuse).
  // guildBankInfo is a proximity + rank gated snapshot read (no send, untagged).
  guild_bank_deposit_gold: 'IWorldGuildBank',
  guild_bank_withdraw_gold: 'IWorldGuildBank',
  guild_bank_deposit: 'IWorldGuildBank',
  guild_bank_withdraw: 'IWorldGuildBank',
  guild_bank_log: 'IWorldGuildBank',
  // The guild bank bag sockets ride the same facet (same rights gate,
  // same banker proximity); the socket readouts ride guildBankInfo.
  guild_bank_socket_bag: 'IWorldGuildBank',
  guild_bank_unsocket_bag: 'IWorldGuildBank',
  guild_vault_withdraw: 'IWorldGuildBank',
  guild_bank_deposit_materials: 'IWorldGuildBank',
  // IWorldMounts: pick + mount/dismount (snake_case wire strings, by design).
  // The active mount is a self-snapshot read (terse `mnt`, no send, untagged);
  // summoning one is an item use (use_item), not a mount command.
  // mount_train_begin is the legacy riding-lesson entry point; its feedback
  // rides the mountTrain* events (no snapshot field).
  mount_toggle: 'IWorldMounts',
  // IWorldLanceTrial: the Shardpike balance trial's verbs (the beam itself is steered by
  // ordinary movement intent, so leaning costs no command).
  lance_brace: 'IWorldLanceTrial',
  lance_thrust: 'IWorldLanceTrial',
  lance_release: 'IWorldLanceTrial',
  mount_train_begin: 'IWorldMounts',
  // mount_race_start begins a show-jumping race from the glowing platform;
  // mount_race_cancel exits it. Both are validated server-side and feed the
  // mountRace* events.
  mount_race_start: 'IWorldMounts',
  mount_race_cancel: 'IWorldMounts',
  // learn_riding: purchase the riding skill from Marla (80g, once). No snapshot
  // field; the result rides the ridingTrained snapshot delta (mntRtd).
  learn_riding: 'IWorldMounts',
  // IWorldBuddies: cosmetic followers (snake_case wire strings, by design,
  // mirroring mount_toggle). The active buddy is a self-snapshot read (terse
  // `bud`, no send, untagged); the collection reads (ownedBuddies,
  // pendingBuddies) ride the self snapshot too (budOwn/budPend, untagged).
  buddy_toggle: 'IWorldBuddies',
  // buddy_summon: summon/dismiss a specific collected buddy (the Cosmetics
  // window's button); the entity mirror `bud` carries the result.
  buddy_summon: 'IWorldBuddies',
  buddy_rename: 'IWorldBuddies',
  // buddy_autoloot: enable/disable the buddy's loot errand (snake_case wire
  // string, same family as buddy_toggle). The result rides the same self
  // snapshot the toggle does (terse `budal`, no send, untagged).
  buddy_autoloot: 'IWorldBuddies',
  // IWorldDungeonFinder: the group finder (snake_case wire strings, by design).
  // dungeonFinderInfo / dungeonFinderBoard are snapshot reads (no send, untagged).
  df_roles: 'IWorldDungeonFinder',
  df_queue: 'IWorldDungeonFinder',
  df_queue_leave: 'IWorldDungeonFinder',
  df_proposal: 'IWorldDungeonFinder',
  df_list_create: 'IWorldDungeonFinder',
  df_list_close: 'IWorldDungeonFinder',
  df_apply: 'IWorldDungeonFinder',
  df_apply_cancel: 'IWorldDungeonFinder',
  df_app_respond: 'IWorldDungeonFinder',
  df_expedition_open: 'IWorldDungeonFinder',
  df_expedition_travel: 'IWorldDungeonFinder',
  df_expedition_apply: 'IWorldDungeonFinder',
  df_expedition_configure: 'IWorldDungeonFinder',
  // IWorldDeeds: the Book of Deeds cosmetic selections, title and nameplate
  // border (snake_case wire strings, by design).
  // deedsEarned/deedStats/renown/activeTitle/activeBorder are snapshot reads
  // (no send, untagged).
  deed_set_title: 'IWorldDeeds',
  deed_set_border: 'IWorldDeeds',
  // IWorldActionBar: the debounced action-bar layout upload. takeActionBarLayoutRestore
  // is a login-time read (no send, untagged).
  save_hotbar_layout: 'IWorldActionBar',
  // IWorldFarming: the two growth-phase plot mutations (snake_case wire
  // strings, by design). farmPatches (a static content read served from the
  // client bundle) and myFarmPlots (the `fplot` self-delta mirror) carry no
  // wire command and stay untagged.
  plant_crop: 'IWorldFarming',
  harvest_crop: 'IWorldFarming',
  convert_husks: 'IWorldFarming',
  place_feast: 'IWorldFarming',
  consume_feast: 'IWorldFarming',
  vehicle_enter: 'IWorldVehicles',
  vehicle_action: 'IWorldVehicles',
  vehicle_leave: 'IWorldVehicles',
  // IWorldWorldPvp: the /pvp flag raise/lower. worldPvpInfo (the `wpvp`
  // self-delta mirror) carries no wire command and stays untagged.
  pvp_flag: 'IWorldWorldPvp',
  skull_bag: 'IWorldWorldPvp',
  // IWorldDungeons: the dungeon guide's offer answer (the guide's state is a
  // snapshot read off his entity, `gds`).
  dungeon_guide_answer: 'IWorldDungeons',
  // IWorldSeating: sit on a seat (the seats and who holds one are derived, untagged).
  sit_seat: 'IWorldSeating',
  // IWorldSeasonal: the trick-or-treat knock (the event and the day's knocks are
  // the `season` / `tot` self-delta mirrors, untagged).
  trick_or_treat: 'IWorldSeasonal',
} as const satisfies Partial<Record<ClientCommand, WorldFacet>>;
