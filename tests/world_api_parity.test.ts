// W0c: the IWorld structural-parity gate.
//
// `IWorld` is the ONE seam render/ui depend
// on. `tsc` already proves both the offline `Sim` and the online `ClientWorld` satisfy
// it structurally, but the interface is erased at build: there is NO runtime member
// list, so nothing catches a present-but-throws stub or a kind flip (method vs read).
// This file adds that runtime layer.
//
// IWORLD_MEMBERS below is the hand-maintained member list, the W0c analog of the
// append-only CALLBACK_KEYS in tests/sim_context.test.ts. It is APPEND-ONLY WITH THE
// INTERFACE: whenever a future slice adds (or removes/renames) a member on `IWorld`,
// it lands the matching edit here in the SAME commit. The count pins below
// plus the sorted-name `toEqual` snapshots (modeled on the anti-loosening exclude-set
// pin in tests/parity/harness.test.ts:131-162) are what force that: a dropped or
// renamed member reddens deliberately, never silently. (The count pins in the `it`
// blocks below are the authoritative numbers; this prose is not.)
//
// Each entry carries a single structural kind, transcribed verbatim from the interface
// body (world_api.ts:342-509):
//   - 'method': every call-signature declaration `name(args): T`. Probe: a function-
//     VALUED own-or-inherited property descriptor on BOTH Sim.prototype AND
//     ClientWorld.prototype (a getter descriptor for one of these names is a FAIL: that
//     is a kind mismatch). These are NOT invoked (command methods mutate / throw on a
//     bare instance), so a body that throws WHEN CALLED is out of this gate's reach by
//     design (see the QA-handoff note below).
//   - 'data': every property declaration `name: T` (no call signature). Probe: the name
//     is present and READING it does not throw, on a constructed `Sim` AND a constructed
//     `ClientWorld`. The backing is impl-specific and is deliberately NOT pinned: almost
//     every read is a GETTER on `Sim` but a DATA FIELD on `ClientWorld` (`playerId`,
//     `inventory`, `copper`, ...; `player` is the lone getter on both). Asserting
//     "getter on the prototype" would falsely redden every one of those, so the data
//     probe checks contract shape (present + readable), never getter-vs-field backing.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { ClientWorld } from '../src/net/online';
import { Sim } from '../src/sim/sim';

describe('riding purchase quote default parity', () => {
  it('a rankless online request remains basic-only and advanced requests carry an explicit quote', () => {
    const commands: unknown[] = [];
    const client = Object.create(ClientWorld.prototype) as ClientWorld;
    Object.defineProperty(client, 'cmd', { value: (command: unknown) => commands.push(command) });
    Object.defineProperty(client, 'ridingTrainingTier', { value: () => 1 });
    client.learnRiding(42);
    client.learnRiding(42, 1);
    expect(commands).toEqual([
      { cmd: 'learn_riding', npc: 42, ridingTier: 0 },
      { cmd: 'learn_riding', npc: 42, ridingTier: 1 },
    ]);
  });
});

import { OVERHEAD_EMOTE_IDS, type PlayerClass } from '../src/sim/types';
// The 27 facet interfaces the W1 split produced (src/world_api/<facet>.ts), plus the
// bank facet added in the bank-system feature and the Book of Deeds facet. Imported
// type-only to pin each facet's runtime member array to its interface key-set below.
import type { IWorldActionBar } from '../src/world_api/action_bar';
import type { IWorldBank } from '../src/world_api/bank';
import type { IWorldBattleground } from '../src/world_api/battleground';
import type { IWorldBuddies } from '../src/world_api/buddies';
import type { IWorldCardMinigame } from '../src/world_api/card_minigame';
import type { IWorldChat } from '../src/world_api/chat';
// The overhead-emote runtime surface the chat facet derives locally (see the
// exhaustiveness guard at the bottom of this file): the seam imports sim/ for TYPES
// only, so world_api/chat.ts rebuilds its id set from OVERHEAD_EMOTES instead of
// value-importing OVERHEAD_EMOTE_IDS. This guard pins the two lists in lockstep.
import { isOverheadEmoteId, OVERHEAD_EMOTES } from '../src/world_api/chat';
import type { IWorldCombat } from '../src/world_api/combat';
import type { IWorldCosmetics } from '../src/world_api/cosmetics';
import type { IWorldDailyRewards } from '../src/world_api/daily_rewards';
import type { IWorldDeeds } from '../src/world_api/deeds';
import type { IWorldDelves } from '../src/world_api/delves';
import type { IWorldDuelArena } from '../src/world_api/duel_arena';
import type { IWorldDungeonFinder } from '../src/world_api/dungeon_finder';
import type { IWorldDungeons } from '../src/world_api/dungeons';
import type { IWorldEntityRoster } from '../src/world_api/entity_roster';
import type { IWorldFarming } from '../src/world_api/farming';
import type { IWorldGuildBank } from '../src/world_api/guild_bank';
import type { IWorldInteraction } from '../src/world_api/interaction';
import type { IWorldInventory } from '../src/world_api/inventory';
import type { IWorldLanceTrial } from '../src/world_api/lance_trial';
import type { IWorldLoot } from '../src/world_api/loot';
import type { IWorldMail } from '../src/world_api/mail';
import type { IWorldMarket } from '../src/world_api/market';
import type { IWorldMounts } from '../src/world_api/mounts';
import type { IWorldParty } from '../src/world_api/party';
import type { IWorldPet } from '../src/world_api/pet';
import type { IWorldProfessions } from '../src/world_api/professions';
import type { IWorldProgressionXp } from '../src/world_api/progression_xp';
import type { IWorldQuests } from '../src/world_api/quests';
import type { IWorldReliquary } from '../src/world_api/reliquary';
import type { IWorldSeasonal } from '../src/world_api/seasonal';
import type { IWorldSeating } from '../src/world_api/seating';
import type { IWorldSocialGraph } from '../src/world_api/social_graph';
import type { IWorldTalents } from '../src/world_api/talents';
import type { IWorldTargeting } from '../src/world_api/targeting';
import type { IWorldTelemetry } from '../src/world_api/telemetry';
import type { IWorldTrade } from '../src/world_api/trade';
import type { IWorldTransport } from '../src/world_api/transport';
import type { IWorldVehicles } from '../src/world_api/vehicles';
import type { IWorldWorldPvp } from '../src/world_api/world_pvp';
import { expectScansOnlyThroughSharedWalkers } from './helpers/scan_guard_self_audit';
import { tsFilesUnder } from './helpers/ts_files_under';

type IWorldMemberKind = 'method' | 'data';

interface IWorldMember {
  readonly name: string;
  readonly kind: IWorldMemberKind;
}

// The members of `interface IWorld`, in interface order (world_api.ts).
// biome-ignore lint/suspicious/noExportsInTest: IWORLD_MEMBERS is the W0c pinned structural-parity contract (the authoritative IWorld member list)
export const IWORLD_MEMBERS = [
  // --- core world / player roster + economy reads (data) ---
  { name: 'cfg', kind: 'data' },
  { name: 'entities', kind: 'data' },
  { name: 'entityRosterVersion', kind: 'data' },
  { name: 'playerId', kind: 'data' },
  { name: 'player', kind: 'data' },
  { name: 'moveInput', kind: 'data' },
  { name: 'inventory', kind: 'data' },
  { name: 'bags', kind: 'data' },
  { name: 'bagCapacity', kind: 'data' },
  { name: 'vendorBuyback', kind: 'data' },
  { name: 'equipment', kind: 'data' },
  { name: 'equipmentInstances', kind: 'data' },
  { name: 'accountCosmetics', kind: 'data' },
  { name: 'copper', kind: 'data' },
  { name: 'xp', kind: 'data' },
  { name: 'lifetimeXp', kind: 'data' },
  { name: 'prestigeRank', kind: 'data' },
  { name: 'unlockedMilestones', kind: 'data' },
  { name: 'restedXp', kind: 'data' },
  { name: 'playtimeSeconds', kind: 'data' },
  { name: 'craftSkills', kind: 'data' },
  { name: 'gatheringProficiency', kind: 'data' },
  { name: 'known', kind: 'data' },
  { name: 'resolvedAbility', kind: 'method' },
  { name: 'activeConsecrations', kind: 'data' },
  { name: 'activeFrostRings', kind: 'data' },
  { name: 'activeIgnivarMeteors', kind: 'data' },
  { name: 'activeNythraxisGraveEruptions', kind: 'data' },
  { name: 'activeNythraxisGraveFlames', kind: 'data' },
  { name: 'activeNythraxisGravefires', kind: 'data' },
  { name: 'activeNythraxisBindingSigils', kind: 'data' },
  { name: 'activeVarkhulCinderFires', kind: 'data' },
  { name: 'activeVarkhulCinderOrbProjectiles', kind: 'data' },
  { name: 'activeVarkhulForgestormWarnings', kind: 'data' },
  { name: 'activeVarkhulAnvilMeteors', kind: 'data' },
  { name: 'activeVarkhulAssemblies', kind: 'data' },
  { name: 'activeTemporalHourglasses', kind: 'data' },
  { name: 'activeSporeBursts', kind: 'data' },
  { name: 'questLog', kind: 'data' },
  { name: 'questsDone', kind: 'data' },
  { name: 'worldQuestCycle', kind: 'data' },
  { name: 'worldQuestExpiresAtMs', kind: 'data' },
  { name: 'weeklyQuest', kind: 'data' },
  { name: 'weeklyQuestResetAtMs', kind: 'data' },
  { name: 'chooseWeeklyQuest', kind: 'method' },
  { name: 'commendWeeklyQuest', kind: 'method' },
  { name: 'guildContracts', kind: 'data' },
  { name: 'buyGuildCosmetic', kind: 'method' },
  { name: 'worldQuestLeaderboard', kind: 'method' }, // async
  { name: 'worldQuestLog', kind: 'data' },
  { name: 'worldQuestTime', kind: 'data' },
  { name: 'nearbyWorldQuestTraces', kind: 'data' },
  { name: 'factions', kind: 'data' },
  { name: 'factionCurrencies', kind: 'data' },
  { name: 'worldQuestReplacements', kind: 'data' },
  { name: 'worldQuestRerollCycle', kind: 'data' },
  { name: 'clueHunt', kind: 'data' },
  { name: 'treasureMap', kind: 'data' },
  { name: 'alliedHearthstoneAttunement', kind: 'data' },
  // --- commands + read-returning methods ---
  { name: 'canRerollWorldQuest', kind: 'method' },
  { name: 'rerollWorldQuest', kind: 'method' },
  { name: 'abandonClueHunt', kind: 'method' },
  { name: 'attuneAlliedHearthstone', kind: 'method' },
  { name: 'questState', kind: 'method' }, // read-returning (1/6)
  { name: 'reactiveAbilityWindowRemaining', kind: 'method' },
  { name: 'groundAimPlacementPreview', kind: 'method' },
  { name: 'castAbility', kind: 'method' },
  { name: 'castAbilityAt', kind: 'method' },
  { name: 'castAbilityBySlot', kind: 'method' },
  { name: 'castAbilityOn', kind: 'method' },
  { name: 'releaseEmpoweredAbility', kind: 'method' },
  { name: 'cancelAura', kind: 'method' },
  { name: 'targetEntity', kind: 'method' },
  { name: 'tabTarget', kind: 'method' },
  { name: 'tabTargetPrev', kind: 'method' },
  { name: 'targetNearestFriendly', kind: 'method' },
  { name: 'friendlyTabTarget', kind: 'method' },
  { name: 'setStopAutoAttackOnTargetSwitch', kind: 'method' },
  { name: 'startAutoAttack', kind: 'method' },
  { name: 'stopAutoAttack', kind: 'method' },
  { name: 'interact', kind: 'method' },
  { name: 'lootCorpse', kind: 'method' },
  { name: 'autoLoot', kind: 'method' },
  { name: 'harvestCorpse', kind: 'method' },
  { name: 'corpseHarvestInfo', kind: 'method' }, // read-returning
  { name: 'submitLootRoll', kind: 'method' },
  { name: 'activeLootRolls', kind: 'method' }, // read-returning (2/6)
  { name: 'lootRollGroupStatus', kind: 'method' }, // read-returning
  { name: 'activeMasterLootRolls', kind: 'method' }, // read-returning
  { name: 'pickUpObject', kind: 'method' },
  { name: 'townFocus', kind: 'data' },
  { name: 'townFocusPending', kind: 'data' },
  { name: 'civicServicePlacements', kind: 'data' },
  { name: 'setTownFocus', kind: 'method' },
  { name: 'acceptQuest', kind: 'method' },
  { name: 'turnInQuest', kind: 'method' },
  { name: 'reportTelemetry', kind: 'method' },
  { name: 'abandonQuest', kind: 'method' },
  { name: 'accuseWorldQuestSuspect', kind: 'method' },
  { name: 'startWorldQuestActivity', kind: 'method' },
  { name: 'shadowWorldQuestAction', kind: 'method' },
  { name: 'acceptLinkedQuest', kind: 'method' },
  { name: 'rotateWorldQuestPuzzleTile', kind: 'method' },
  { name: 'swapWorldQuestMatch3Tiles', kind: 'method' },
  { name: 'resetWorldQuestMatch3', kind: 'method' },
  { name: 'resetWorldQuestPuzzle', kind: 'method' },
  { name: 'boostWorldQuestGlider', kind: 'method' },
  { name: 'equipItem', kind: 'method' },
  { name: 'equipItemToSlot', kind: 'method' },
  { name: 'moveInventoryItem', kind: 'method' },
  { name: 'sortInventory', kind: 'method' },
  { name: 'separateMaterialStack', kind: 'method' },
  { name: 'combineMaterialStacks', kind: 'method' },
  { name: 'unequipItem', kind: 'method' },
  { name: 'useItem', kind: 'method' },
  { name: 'discardItem', kind: 'method' },
  { name: 'setItemLocked', kind: 'method' },
  { name: 'buyItem', kind: 'method' },
  { name: 'sellItem', kind: 'method' },
  { name: 'sellAllJunk', kind: 'method' },
  { name: 'buyBackItem', kind: 'method' },
  { name: 'upgradeRiftItem', kind: 'method' },
  { name: 'socketRiftGem', kind: 'method' },
  { name: 'partyTradeMsRemaining', kind: 'method' },
  { name: 'equipBag', kind: 'method' },
  { name: 'unequipBag', kind: 'method' },
  { name: 'changeSkin', kind: 'method' },
  { name: 'claimEventSkin', kind: 'method' },
  { name: 'unequipMechChroma', kind: 'method' },
  { name: 'changeWeaponSkin', kind: 'method' },
  { name: 'changeMountSkin', kind: 'method' },
  { name: 'toggleWeaponStow', kind: 'method' },
  { name: 'setHelmHidden', kind: 'method' },
  { name: 'unstuck', kind: 'method' },
  { name: 'releaseSpirit', kind: 'method' },
  { name: 'resurrectAtCorpse', kind: 'method' },
  { name: 'resurrectAtSpiritHealer', kind: 'method' },
  { name: 'pvpResurrect', kind: 'method' },
  { name: 'respondToResurrection', kind: 'method' },
  { name: 'chat', kind: 'method' },
  { name: 'playEmote', kind: 'method' },
  { name: 'abandonPet', kind: 'method' },
  { name: 'renamePet', kind: 'method' },
  { name: 'revivePet', kind: 'method' },
  { name: 'petAttack', kind: 'method' },
  { name: 'petWaterJet', kind: 'method' },
  { name: 'petSpecialCommandsSupported', kind: 'data' },
  { name: 'petSpecial', kind: 'method' },
  { name: 'petTaunt', kind: 'method' },
  { name: 'setPetAutoTaunt', kind: 'method' },
  { name: 'setPetAutoWaterJet', kind: 'method' },
  { name: 'setPetAutoSpecial', kind: 'method' },
  { name: 'feedPet', kind: 'method' },
  { name: 'healPet', kind: 'method' },
  { name: 'setPetMode', kind: 'method' },
  // --- social systems (data reads) ---
  { name: 'partyInfo', kind: 'data' },
  { name: 'tradeInfo', kind: 'data' },
  { name: 'duelInfo', kind: 'data' },
  { name: 'arenaInfo', kind: 'data' },
  { name: 'honor', kind: 'data' },
  { name: 'lifetimeHonor', kind: 'data' },
  // --- Thornhollow Fields battleground (IWorldBattleground) ---
  { name: 'bgInfo', kind: 'data' },
  { name: 'cardMinigameInfo', kind: 'data' },
  { name: 'joinCardDuelQueue', kind: 'method' },
  { name: 'leaveCardDuelQueue', kind: 'method' },
  { name: 'playCardInDuel', kind: 'method' },
  { name: 'forfeitCardDuel', kind: 'method' },
  { name: 'marketInfo', kind: 'data' },
  { name: 'marketCollectPending', kind: 'data' },
  // --- party / raid commands + marker read ---
  { name: 'partyInvite', kind: 'method' },
  { name: 'partyAccept', kind: 'method' },
  { name: 'partyDecline', kind: 'method' },
  { name: 'partyLeave', kind: 'method' },
  { name: 'partyKick', kind: 'method' },
  { name: 'partyPromote', kind: 'method' },
  { name: 'convertPartyToRaid', kind: 'method' },
  { name: 'convertRaidToParty', kind: 'method' },
  { name: 'moveRaidMember', kind: 'method' },
  { name: 'setPartyLootMaster', kind: 'method' },
  { name: 'assignMasterLoot', kind: 'method' },
  { name: 'markerFor', kind: 'method' }, // read-returning (3/6)
  { name: 'setMarker', kind: 'method' },
  { name: 'clearMarker', kind: 'method' },
  { name: 'readyCheckRespond', kind: 'method' },
  { name: 'tradeRequest', kind: 'method' },
  { name: 'tradeAccept', kind: 'method' },
  { name: 'tradeSetOffer', kind: 'method' },
  { name: 'tradeConfirm', kind: 'method' },
  { name: 'tradeCancel', kind: 'method' },
  { name: 'tradeClose', kind: 'method' },
  { name: 'duelRequest', kind: 'method' },
  { name: 'duelAccept', kind: 'method' },
  { name: 'duelDecline', kind: 'method' },
  { name: 'realm', kind: 'data' },
  { name: 'accountAdmin', kind: 'data' },
  { name: 'spectating', kind: 'data' },
  { name: 'socialInfo', kind: 'data' },
  { name: 'whoInfo', kind: 'data' },
  { name: 'whoRequest', kind: 'method' },
  // --- social graph commands + async search ---
  { name: 'socialFriendsPage', kind: 'method' },
  { name: 'socialBlocksPage', kind: 'method' },
  { name: 'referralCardsSnapshot', kind: 'method' },
  { name: 'referralCardsAction', kind: 'method' },
  { name: 'friendAdd', kind: 'method' },
  { name: 'friendRemove', kind: 'method' },
  { name: 'blockAdd', kind: 'method' },
  { name: 'blockRemove', kind: 'method' },
  { name: 'ignoreAdd', kind: 'method' },
  { name: 'ignoreRemove', kind: 'method' },
  { name: 'guildCreate', kind: 'method' },
  { name: 'guildInvite', kind: 'method' },
  { name: 'guildPledge', kind: 'method' },
  { name: 'guildPledgeWithdraw', kind: 'method' },
  { name: 'guildPledgeDecide', kind: 'method' },
  { name: 'setGuildPledgeSettings', kind: 'method' },
  { name: 'guildAccept', kind: 'method' },
  { name: 'guildDecline', kind: 'method' },
  { name: 'guildLeave', kind: 'method' },
  { name: 'guildKick', kind: 'method' },
  { name: 'guildPromote', kind: 'method' },
  { name: 'guildDemote', kind: 'method' },
  { name: 'guildTransfer', kind: 'method' },
  { name: 'guildDisband', kind: 'method' },
  { name: 'guildEventCreate', kind: 'method' },
  { name: 'guildEventRemove', kind: 'method' },
  { name: 'guildSetMotd', kind: 'method' },
  { name: 'guildBuyRosterPage', kind: 'method' },
  { name: 'guildSetRanks', kind: 'method' },
  { name: 'searchCharacters', kind: 'method' }, // async (1/2)
  { name: 'characterProfile', kind: 'method' }, // async
  // Operator-set account flair, by name. A pure LOCAL read (the flair rides the entity
  // wire + the chat event), so unlike its characterProfile neighbour it is synchronous
  // and carries NO wire command (absent from COMMAND_NAMES/COMMAND_FACETS by design).
  { name: 'accountFlair', kind: 'method' },
  { name: 'arenaQueueJoin', kind: 'method' },
  { name: 'arenaQueueLeave', kind: 'method' },
  { name: 'arenaAugmentPick', kind: 'method' },
  // --- Thornhollow Fields battleground (IWorldBattleground) ---
  { name: 'bgQueueJoin', kind: 'method' },
  { name: 'bgQueueLeave', kind: 'method' },
  { name: 'bgRespond', kind: 'method' },
  { name: 'bgFlagAction', kind: 'method' },
  // --- market commands ---
  { name: 'marketSearch', kind: 'method' },
  { name: 'marketSellPriceCheck', kind: 'method' },
  { name: 'marketList', kind: 'method' },
  { name: 'marketListInstance', kind: 'method' },
  { name: 'marketBuy', kind: 'method' },
  { name: 'marketSweepQuote', kind: 'method' },
  { name: 'marketSweep', kind: 'method' },
  { name: 'marketCancel', kind: 'method' },
  { name: 'marketCollect', kind: 'method' },
  { name: 'marketOrderPlace', kind: 'method' },
  { name: 'marketOrderFill', kind: 'method' },
  { name: 'marketOrderCancel', kind: 'method' },
  // --- Ravenpost mail reads + commands ---
  { name: 'mailInfo', kind: 'data' },
  { name: 'mailUnread', kind: 'data' },
  { name: 'mailSend', kind: 'method' },
  { name: 'mailTake', kind: 'method' },
  { name: 'mailDelete', kind: 'method' },
  { name: 'mailMarkRead', kind: 'method' },
  // --- personal bank: proximity-gated contents read + deposit/withdraw/buy commands ---
  { name: 'bankInfo', kind: 'data' },
  { name: 'courierInfo', kind: 'data' },
  { name: 'courierDispatch', kind: 'method' },
  { name: 'accountBankInfo', kind: 'data' },
  { name: 'requestAccountBanks', kind: 'method' },
  { name: 'selectAccountBank', kind: 'method' },
  { name: 'accountBankTransfer', kind: 'method' },
  { name: 'claimMembershipArmour', kind: 'method' },
  { name: 'bankDeposit', kind: 'method' },
  { name: 'bankWithdraw', kind: 'method' },
  { name: 'bankBuySlots', kind: 'method' },
  // Bank Storage phase 15 (ruling 17): the ALWAYS-available owner-only ladder
  // counter the Strongbox store gates its charter list on. Unlike bankInfo it
  // rides no proximity gate, which is the whole point; the craftVaultStock
  // precedent below is the same shape.
  { name: 'bankPurchasedSlots', kind: 'data' },
  // Bank bag sockets (Bank Storage phase 06): unlock/socket/unsocket commands.
  // The socket READOUTS ride BankInfo, so only the commands are new members.
  // ClientWorld sends the real wire commands (phase 07 landed them); the
  // phase-06 note that these were compile-complete no-ops is retired.
  { name: 'bankUnlockSocket', kind: 'method' },
  { name: 'bankSocketBag', kind: 'method' },
  { name: 'bankUnsocketBag', kind: 'method' },
  // --- Materials Vault (same facet, same bursars): proximity-gated stock read +
  //     deposit/withdraw/buy-upgrade commands ---
  { name: 'weeklyRewardInfo', kind: 'data' },
  { name: 'claimWeeklyReward', kind: 'method' },
  { name: 'openWeeklyReward', kind: 'method' },
  { name: 'setWeeklyLootSpec', kind: 'method' },
  { name: 'vaultInfo', kind: 'data' },
  { name: 'vaultDeposit', kind: 'method' },
  { name: 'vaultWithdraw', kind: 'method' },
  { name: 'vaultDepositAll', kind: 'method' },
  { name: 'vaultBuyUpgrade', kind: 'method' },
  // Phase 04 craft-from-vault: the context-gated drawable-stock view the
  // crafting window folds into availability (NOT banker-gated, unlike
  // vaultInfo above; null inside instanced/competitive contexts).
  { name: 'craftVaultStock', kind: 'data' },
  // --- guild bank: officer-plus proximity-gated read + gold/item/buy commands
  //     (Phase 1 stubs in both worlds; the wire lands in Phase 2) ---
  { name: 'guildBankInfo', kind: 'data' },
  { name: 'guildBankDepositGold', kind: 'method' },
  { name: 'guildBankWithdrawGold', kind: 'method' },
  { name: 'guildBankDeposit', kind: 'method' },
  { name: 'guildBankWithdraw', kind: 'method' },
  { name: 'guildBankBuySlots', kind: 'method' },
  { name: 'guildBankLog', kind: 'method' },
  { name: 'guildBankLogOlder', kind: 'method' },
  // --- dungeons + delves commands and reads ---
  { name: 'enterDungeon', kind: 'method' },
  { name: 'leaveDungeon', kind: 'method' },
  { name: 'enterDelve', kind: 'method' },
  { name: 'enterDelveWithMode', kind: 'method' },
  { name: 'leaveDelve', kind: 'method' },
  { name: 'delveInteract', kind: 'method' },
  { name: 'companionUpgrade', kind: 'method' },
  { name: 'delveBuyShopItem', kind: 'method' },
  { name: 'delveShopOffers', kind: 'method' }, // read-returning (4/6)
  { name: 'lockpickState', kind: 'data' },
  { name: 'lockpickEngage', kind: 'method' },
  { name: 'lockpickAction', kind: 'method' },
  { name: 'lockpickAbort', kind: 'method' },
  // The Shardpike trial (world_api/lance_trial.ts).
  { name: 'lanceTrial', kind: 'data' },
  { name: 'lanceRestRemaining', kind: 'data' },
  { name: 'lanceGuidance', kind: 'data' },
  { name: 'lanceBrace', kind: 'method' },
  { name: 'lanceThrust', kind: 'method' },
  { name: 'lanceRelease', kind: 'method' },
  { name: 'collectDelveChestLoot', kind: 'method' },
  { name: 'delveRiteChoose', kind: 'method' },
  { name: 'delveRun', kind: 'data' },
  { name: 'companionState', kind: 'data' },
  { name: 'delveMarks', kind: 'data' },
  { name: 'companionUpgrades', kind: 'data' },
  { name: 'delveDaily', kind: 'data' },
  { name: 'delveVotivePick', kind: 'method' },
  { name: 'delveVotiveReroll', kind: 'method' },
  { name: 'delveVotiveBan', kind: 'method' },
  { name: 'delveShrineChoose', kind: 'method' },
  { name: 'delveDeepest', kind: 'data' },
  { name: 'delveUnlocks', kind: 'data' },
  { name: 'professionsState', kind: 'data' },
  { name: 'stationPlacements', kind: 'data' },
  { name: 'craftingIdentity', kind: 'data' },
  { name: 'nodeHarvestableByMe', kind: 'method' }, // read-returning
  { name: 'nodeRespawnSeconds', kind: 'method' }, // read-returning (countdown of the same timer)
  { name: 'harvestNode', kind: 'method' },
  // The remembered corpse-harvest preference (Intentional Gathering PR3): a
  // settings read plus its command, never gated on kit/location/combat/cost.
  { name: 'harvestPreference', kind: 'data' },
  { name: 'setHarvestPreference', kind: 'method' },
  { name: 'recipeList', kind: 'data' },
  { name: 'lastCraftResult', kind: 'data' },
  { name: 'lastMasterwork', kind: 'data' },
  { name: 'craftItem', kind: 'method' },
  { name: 'archetypeTitle', kind: 'data' },
  { name: 'hobbyCraft', kind: 'data' },
  { name: 'placeMobileStation', kind: 'method' },
  { name: 'trainRecipe', kind: 'method' },
  // A rename of activeMobileStationCraft (now the set of every serving
  // station craft), not an add: the three count pins below do not move.
  { name: 'activeMobileStationCrafts', kind: 'data' },
  // Enchanting profession commands + result reads (Professions 2.0).
  { name: 'disenchantItem', kind: 'method' },
  // The Sundered Essence extraction (Masterwrought phase 04).
  { name: 'extractEssence', kind: 'method' },
  { name: 'applyEnchant', kind: 'method' },
  { name: 'salvageItem', kind: 'method' },
  { name: 'lastDisenchantResult', kind: 'data' },
  { name: 'lastEnchantResult', kind: 'data' },
  { name: 'lastSalvageResult', kind: 'data' },
  // Maker's Bond unbind service (Professions 2.0).
  { name: 'unbindItem', kind: 'method' },
  // Commission order board (issue #1298).
  { name: 'commissionOrders', kind: 'data' },
  { name: 'openCommissionOrder', kind: 'method' },
  { name: 'cancelCommissionOrder', kind: 'method' },
  { name: 'acceptCommissionOrder', kind: 'method' },
  { name: 'deliverCommissionOrder', kind: 'method' },
  // Tool effect slotting: one read row per gathering profession that has a
  // slotted effect, the command that installs one (consuming a crafted charm
  // copy), and the recharge command (the R39/R30 refill).
  { name: 'toolEffectSlots', kind: 'data' },
  { name: 'slotToolEffect', kind: 'method' },
  { name: 'rechargeToolEffect', kind: 'method' },
  // The Perfecting stage (Masterwrought phase 12): the attempt command and
  // the shared both-hosts state read (perfectingInfoFrom).
  { name: 'perfectItem', kind: 'method' },
  { name: 'perfectingInfo', kind: 'method' }, // read-returning
  // Intentional Gathering PR4 (docs/prd/intentional-gathering/goal-projection-
  // contract.md): the viewer's single explicit gathering goal, plus its
  // track/clear commands.
  { name: 'gatheringGoal', kind: 'data' },
  { name: 'trackGatheringRecipe', kind: 'method' },
  { name: 'trackGatheringCommission', kind: 'method' },
  { name: 'clearGatheringGoal', kind: 'method' },
  // Perfecting rank exchange (Masterwrought phase 15).
  { name: 'swapPerfectingRanks', kind: 'method' },
  { name: 'perfectingSwapInfo', kind: 'method' },
  { name: 'raidLockouts', kind: 'method' }, // read-returning (5/6)
  { name: 'worldBossActive', kind: 'method' }, // realm liveness, separate from loot lockout
  { name: 'answerDungeonGuide', kind: 'method' }, // a dungeon guide's offer answer (send-only)
  { name: 'enterRiftPortal', kind: 'method' }, // a rift portal's Standard-or-Descent answer (send-only)
  { name: 'descentDailyLeaderboard', kind: 'method' }, // today's Daily board (a REST read)
  { name: 'descentEndlessLeaderboard', kind: 'method' }, // Endless (src/sim/endless_descent.ts)
  { name: 'descentEndlessAccept', kind: 'method' }, // Endless (src/sim/endless_descent.ts)
  { name: 'leaveRift', kind: 'method' }, // a Rift Descent exit's "leave?" yes (send-only)
  { name: 'dungeonRun', kind: 'data' }, // the group dungeon run stood in, with boss progress (null outside)
  { name: 'riftFloor', kind: 'data' }, // active procedural rift floor (null outside)
  { name: 'riftCollisionToken', kind: 'data' }, // per-Sim rift collision registry key
  { name: 'riftBossDeathZones', kind: 'method' }, // live lethal zones on the boss floor
  { name: 'hoardBossCues', kind: 'method' }, // live Buried Hoard boss telegraphs
  { name: 'riftEventMsRemaining', kind: 'method' }, // ms until the rift event stops admitting parties
  { name: 'dungeonDifficulty', kind: 'method' }, // read-returning
  { name: 'activeDungeonDifficulty', kind: 'method' }, // active claim read, null outside
  { name: 'unappliedDungeonDifficulty', kind: 'method' }, // live claim tier the selection missed
  { name: 'setDungeonDifficulty', kind: 'method' },
  { name: 'heroicMarks', kind: 'data' }, // Heroic Marks currency balance
  { name: 'buyHeroicVendorItem', kind: 'method' },
  { name: 'buyCrucibleVendorItem', kind: 'method' },
  { name: 'leaderboard', kind: 'method' }, // async
  { name: 'guildLeaderboard', kind: 'method' }, // async
  { name: 'guildRoster', kind: 'method' }, // async
  { name: 'devLeaderboard', kind: 'method' }, // async
  { name: 'prestige', kind: 'method' },
  // --- daily WOC-holder rewards (IWorldDailyRewards; all async) ---
  { name: 'dailyRewards', kind: 'method' },
  { name: 'dailyRewardLeaderboard', kind: 'method' },
  { name: 'spinDailyReward', kind: 'method' },
  { name: 'dailyRewardHistory', kind: 'method' },
  // --- talents & specializations (reads + commands) ---
  { name: 'talents', kind: 'data' },
  { name: 'talentSpec', kind: 'data' },
  { name: 'talentRole', kind: 'data' },
  { name: 'loadouts', kind: 'data' },
  { name: 'activeLoadout', kind: 'data' },
  { name: 'talentPoints', kind: 'method' }, // read-returning (6/6)
  { name: 'applyTalents', kind: 'method' },
  { name: 'respec', kind: 'method' },
  { name: 'setSpec', kind: 'method' },
  { name: 'selectTalentRow', kind: 'method' },
  { name: 'saveLoadout', kind: 'method' },
  { name: 'switchLoadout', kind: 'method' },
  { name: 'deleteLoadout', kind: 'method' },
  // --- rideable ground mounts (IWorldMounts) ---
  { name: 'ownedMounts', kind: 'method' }, // read-returning
  { name: 'ridingTrainingTier', kind: 'method' },
  { name: 'ridingTrained', kind: 'method' }, // read-returning
  { name: 'toggleMounted', kind: 'method' },
  // --- riding skill purchase (IWorldMounts) ---
  { name: 'learnRiding', kind: 'method' },
  // --- the riding lesson (IWorldMounts) ---
  { name: 'mountTrainBegin', kind: 'method' },
  { name: 'mountLessonActive', kind: 'method' }, // read-returning
  // --- the show-jumping race (IWorldMounts) ---
  { name: 'mountRaceStart', kind: 'method' },
  { name: 'mountRaceCancel', kind: 'method' },
  { name: 'mountRaceView', kind: 'method' }, // read-returning
  { name: 'vehicleSession', kind: 'data' },
  { name: 'enterVehicle', kind: 'method' },
  { name: 'useVehicleAction', kind: 'method' },
  { name: 'leaveVehicle', kind: 'method' },
  // --- cosmetic buddies (IWorldBuddies) ---
  { name: 'ownedBuddies', kind: 'method' }, // read-returning
  { name: 'pendingBuddies', kind: 'method' }, // read-returning
  { name: 'renameBuddy', kind: 'method' },
  { name: 'summonBuddy', kind: 'method' },
  { name: 'toggleBuddy', kind: 'method' },
  { name: 'setBuddyAutoloot', kind: 'method' },
  // --- Dungeon Finder facet (IWorldDungeonFinder) ---
  { name: 'dungeonFinderInfo', kind: 'data' },
  { name: 'dungeonFinderBoard', kind: 'data' },
  { name: 'dungeonFinderSetRoles', kind: 'method' },
  { name: 'dungeonFinderQueueJoin', kind: 'method' },
  { name: 'dungeonFinderQueueLeave', kind: 'method' },
  { name: 'dungeonFinderRespond', kind: 'method' },
  { name: 'dungeonFinderListingCreate', kind: 'method' },
  { name: 'dungeonFinderListingClose', kind: 'method' },
  { name: 'dungeonFinderApply', kind: 'method' },
  { name: 'dungeonFinderApplyCancel', kind: 'method' },
  { name: 'dungeonFinderApplicationRespond', kind: 'method' },
  { name: 'dungeonFinderExpeditionOpen', kind: 'method' },
  { name: 'dungeonFinderExpeditionTravel', kind: 'method' },
  { name: 'dungeonFinderExpeditionApply', kind: 'method' },
  { name: 'dungeonFinderExpeditionConfigure', kind: 'method' },
  // --- the Book of Deeds (IWorldDeeds): earned/stats/renown/title/border
  // reads + the two cosmetic selection commands ---
  { name: 'deedsEarned', kind: 'data' },
  { name: 'accountDeeds', kind: 'data' },
  { name: 'deedStats', kind: 'data' },
  { name: 'renown', kind: 'data' },
  { name: 'activeTitle', kind: 'data' },
  { name: 'setActiveTitle', kind: 'method' },
  { name: 'activeBorder', kind: 'data' },
  { name: 'setActiveBorder', kind: 'method' },
  { name: 'deedsRarity', kind: 'method' },
  { name: 'deedsRecent', kind: 'method' },
  { name: 'deedsLeaderboard', kind: 'method' },
  // --- The Reliquary (IWorldReliquary): sparse firstFind / marks / recent +
  // pure completion helpers (item ownership still rides deedStats) ---
  { name: 'reliquaryFirstFind', kind: 'data' },
  { name: 'reliquaryMarks', kind: 'data' },
  { name: 'reliquaryRecent', kind: 'data' },
  { name: 'reliquaryObtainCounts', kind: 'data' },
  { name: 'reliquaryAccountFinds', kind: 'data' },
  { name: 'reliquaryPageCompletion', kind: 'method' },
  { name: 'reliquaryCatalogCompletion', kind: 'method' },
  { name: 'reliquaryCuratorRank', kind: 'method' },
  { name: 'reliquaryPageClearCount', kind: 'method' },
  { name: 'reliquaryRarity', kind: 'method' },
  // IWorldActionBar: per-character action-bar layout persistence + login restore.
  { name: 'saveActionBarLayout', kind: 'method' },
  { name: 'actionBarReadOnly', kind: 'data' },
  { name: 'takeActionBarLayoutRestore', kind: 'method' },
  // IWorldFarming: the static garden-bed geography plus the viewer's own plot
  // rows (both data), the growth phase's two plot mutations, and the knobs
  // phase's husk conversion (all methods). The plant-time knobs themselves
  // ride plantCrop's payload rather than members of their own (D8:
  // front-loaded choice).
  { name: 'farmPatches', kind: 'data' },
  { name: 'myFarmPlots', kind: 'data' },
  { name: 'plantCrop', kind: 'method' },
  { name: 'harvestCrop', kind: 'method' },
  { name: 'convertHusks', kind: 'method' },
  // The render phase's clock read: each world returns its OWN lockoutNowMs
  // base, so a growth-stage fraction never mixes clock bases.
  { name: 'farmNowMs', kind: 'method' },
  // The shared-feast phase's pair: placement (whose ONE optional argument is
  // the item_copy_ref selection naming which bag copy to spend; the bare call
  // keeps its harvest_feast default) and the entity-id-keyed bite. Both
  // methods; the feast entity itself rides the normal entity snapshot, so no
  // data member exists for it.
  { name: 'placeFeast', kind: 'method' },
  { name: 'consumeFeast', kind: 'method' },
  // --- the scheduled ferry (IWorldTransport): one read-returning method, the
  // live timetable view both worlds derive from their schedule clock ---
  { name: 'ferryView', kind: 'method' },
  // IWorldWorldPvp (world_pvp.ts): the /pvp flag readout + raise/lower, and
  // the Skull Bag's store/take command.
  { name: 'worldPvpInfo', kind: 'data' },
  { name: 'setWorldPvpFlag', kind: 'method' },
  { name: 'skullBagAction', kind: 'method' },
  { name: 'hillInfo', kind: 'data' },
  // The classic inn "Resting" state (IWorldProgressionXp): derived in both worlds.
  { name: 'resting', kind: 'data' },
  // IWorldSeating (seating.ts): sit on a piece of furniture by its seat id.
  { name: 'sitOnSeat', kind: 'method' },
  // IWorldSeasonal (seasonal.ts): the running seasonal event and trick-or-treat.
  { name: 'activeSeasonalEvent', kind: 'data' },
  { name: 'trickOrTreatedToday', kind: 'data' },
  { name: 'hauntedPumpkinsFound', kind: 'data' },
  { name: 'trickOrTreat', kind: 'method' },
] as const satisfies readonly IWorldMember[];

const DATA_MEMBERS = IWORLD_MEMBERS.filter((m) => m.kind === 'data');
const METHOD_MEMBERS = IWORLD_MEMBERS.filter((m) => m.kind === 'method');

// --- the two worlds under test: real prototypes + constructed instances ---

const SIM_SEED = 1;
const PROBE_CLASS: PlayerClass = 'warrior';

// A DOM-less, network-free WebSocket stand-in for the ClientWorld ctor
// (online.ts:800-823 opens a real `new WebSocket(...)`). No-op send/close; settable
// on*-handlers, exactly what the ctor assigns.
class StubWebSocket {
  static readonly OPEN = 1;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  readyState = StubWebSocket.OPEN;
  constructor(public readonly url: string) {}
  send(): void {
    /* no-op: the gate never sends */
  }
  close(): void {
    /* no-op: there is no real socket */
  }
}

// Run `fn` with `globalThis.WebSocket`/`globalThis.window` stubbed, then restore them.
// Keeps the construction deterministic and free of real DOM/network/timers.
function withDomStubs<T>(fn: () => T): T {
  const g = globalThis as Record<string, unknown>;
  const prevWebSocket = g.WebSocket;
  const prevWindow = g.window;
  g.WebSocket = StubWebSocket as unknown;
  g.window = { setInterval: () => 0, clearInterval: () => undefined };
  try {
    return fn();
  } finally {
    g.WebSocket = prevWebSocket;
    g.window = prevWindow;
  }
}

// A real ClientWorld whose FIELD INITIALIZERS have run (a raw
// `Object.create(ClientWorld.prototype)` bareClient would be missing all data
// props). Pass a non-empty `base` so the ctor builds a `ws://localhost/ws` URL instead
// of touching `location`; `.close()` clears the stubbed input timer.
function makeClientWorld(): ClientWorld {
  return withDomStubs(() => {
    const world = new ClientWorld('parity-probe-token', 1, PROBE_CLASS, 'http://localhost');
    world.close();
    return world;
  });
}

// Resolve an own-or-inherited property descriptor (stop before Object.prototype so we
// never match `toString`/`valueOf` and friends).
function resolveDescriptor(proto: object, name: string): PropertyDescriptor | undefined {
  let cur: object | null = proto;
  while (cur && cur !== Object.prototype) {
    const d = Object.getOwnPropertyDescriptor(cur, name);
    if (d) return d;
    cur = Object.getPrototypeOf(cur) as object | null;
  }
  return undefined;
}

function assertMethodMember(proto: object, name: string, label: string): void {
  const d = resolveDescriptor(proto, name);
  expect(d, `${label}.${name} is missing (IWorld method not implemented)`).toBeDefined();
  // A getter descriptor for a call-signature member is a kind mismatch, not a method.
  expect(
    d?.get,
    `${label}.${name} is a getter; expected a call-signature method (kind mismatch)`,
  ).toBeUndefined();
  expect(typeof d?.value, `${label}.${name} is not function-valued (kind mismatch)`).toBe(
    'function',
  );
}

function assertDataMember(instance: object, name: string, label: string): void {
  const bag = instance as Record<string, unknown>;
  expect(name in bag, `${label}.${name} is missing (IWorld data member not present)`).toBe(true);
  // Reading must not throw: a present-but-throws read (e.g. a stubbed getter) is a drift.
  // For `Sim` this exercises the getter body; for `ClientWorld` it reads the field.
  expect(() => {
    void bag[name];
  }, `${label}.${name} threw on read (present-but-throws drift)`).not.toThrow();
}

let sim: Sim;
let client: ClientWorld;

beforeAll(() => {
  sim = new Sim({ seed: SIM_SEED, playerClass: PROBE_CLASS });
  client = makeClientWorld();
});

describe('IWORLD_MEMBERS is the pinned IWorld contract (anti-loosening)', () => {
  it('pins total / data / method counts', () => {
    // The merged Talent V2 + mage-line surface (selectTalentRow supersedes
    // pickRowTalent; rowPicks stays off the seam, rows live on the allocation)
    // plus the release's Card Duel facet, the Professions 2.0 identity
    // surface, the mobile-station pair (placeMobileStation +
    // activeMobileStationCrafts), the commissions unbindItem command, and the
    // Rift + mounts surface. The v0.31.0 base merge added the release's three new
    // members on top of the branch's 272; making reins usable items then removed
    // two (selectedMount + selectMount) for 273; the v0.32.0 base merge adds
    // activeMasterLootRolls, leaving 274; the packet's slotted tool effects add
    // toolEffectSlots (data) and slotToolEffect (method) for 276, the
    // acquisition craft's recharge command (rechargeToolEffect) makes 277,
    // and the UX pass's node respawn countdown read (nodeRespawnSeconds)
    // makes 278; the v0.33.0 sync merges bring the rift floor timer HUD's
    // riftEventMsRemaining, the instance-payload pipes' marketListInstance,
    // and reactive aura timing's reactiveAbilityWindowRemaining (all
    // methods) for 281; the v0.34.0 sync removes the renderer-only
    // riftCollisionToken (data) with third-person camera collision,
    // leaving 280; a later v0.34.0 sync re-adds riftCollisionToken (data)
    // so client-side swept-landing and click-to-move pathing can treat
    // rift walls as solid, leaving 281. The Guild Bank foundation adds the six
    // IWorldGuildBank members (guildBankInfo, one data read, plus five
    // commands), leaving 287. The guild bank ACTIVITY LOG adds one read member
    // (guildBankLog, a method because reading it is what requests the cold
    // payload on demand: it has no snapshot key), leaving 288; the transaction
    // history adds guildBankLogOlder (method, the older-page request) on top
    // of the final tally below. Thornhollow
    // Fields adds the four battleground facet members on top of that base:
    // the bgInfo data member plus the bgQueueJoin / bgQueueLeave / bgFlagAction
    // commands, leaving 292. The stop-auto-attack-on-target-switch setting
    // adds setStopAutoAttackOnTargetSwitch (method), leaving 293. This
    // branch's commission order board (issue #1298) adds commissionOrders
    // (data) plus openCommissionOrder/cancelCommissionOrder/
    // acceptCommissionOrder/deliverCommissionOrder (methods), leaving 299.
    // The v0.36.0 base's paperdoll helmet-visibility eye adds setHelmHidden
    // (IWorldCosmetics, a method), leaving 300. The bag clean-up button adds
    // sortInventory (IWorldInventory, a method), leaving 301. The character
    // sheet's Time Played line adds playtimeSeconds (IWorldProgressionXp,
    // data), leaving 302. The battleground queue-pop confirmation adds
    // bgRespond (IWorldBattleground, a method), leaving 303. The release's
    // class-overhauls wave then adds activeConsecrations and
    // petSpecialCommandsSupported (data) plus the pet signature-skill command
    // and the autocast toggle (methods), leaving 307 on pure release.
    // The Reliquary facet adds nine members (4 data + 5 methods, the fifth
    // method being the Phase 22 reliquaryRarity), leaving 317. The fourth data
    // member is reliquaryObtainCounts, the Phase 17 per-relic obtain tally.
    // The Phase 19 nameplate border adds the IWorldDeeds pair activeBorder
    // (data) + setActiveBorder (method), leaving 319. The Masterwrought
    // materials backbone adds the Sundered Essence extraction command
    // extractEssence (IWorldProfessions, a method), leaving 320. The release's
    // backward target cycle (Shift+Tab) adds tabTargetPrev (IWorldTargeting,
    // a method); the v0.37.0 sync composed the two one-member bumps (both
    // sides read 320 pre-merge, the merged tree carries both), leaving 321.
    // The v0.38.0 sync composed AGAIN: the release's player item lock (issue
    // #3042) adds setItemLocked (IWorldInventory, a method), and both sides
    // read 321 pre-merge, so the merged tree carries both, leaving 322.
    // The v0.38.0 map-marker sync composed a THIRD time: the release's civic
    // service anchors add civicServicePlacements (IWorldInteraction, data),
    // and both sides read 322 pre-merge, so the merged tree carries both,
    // leaving 323. The final v0.38.0 sync composed a FOURTH time: the
    // release's market Sell-tab price reference adds marketSellPriceCheck
    // (IWorldMarket, a method), and both sides read 323 pre-merge, so the
    // merged tree carries both extractEssence and marketSellPriceCheck,
    // leaving 324.
    // Farming's own narrative reaches its 331 off the shared release base
    // (its sync history below repeats the same four release pairs, so only
    // its EIGHT farming members are new to this union):
    // (data) + setActiveBorder (method), leaving 319. This branch's backward
    // target cycle (Shift+Tab) adds tabTargetPrev (IWorldTargeting, a method),
    // leaving 320. The player item lock (issue #3042) adds setItemLocked
    // (IWorldInventory, a method), leaving 321. Civic service anchors add
    // civicServicePlacements (IWorldInteraction, data), leaving 322. The market
    // Sell-tab price reference adds marketSellPriceCheck (IWorldMarket, a
    // method), leaving 323.
    // Farming's patches-and-plots phase adds farmPatches and myFarmPlots
    // (IWorldFarming, data), leaving 325. Farming's growth phase adds the two
    // plot mutations, plantCrop and harvestCrop (IWorldFarming, methods),
    // leaving 327. Farming's knobs phase adds the husk conversion,
    // convertHusks (IWorldFarming, a method), leaving 328. Farming's render
    // phase adds the clock read farmNowMs (IWorldFarming, a method), leaving
    // 329. Farming's shared-feast phase adds the placement and bite pair,
    // placeFeast and consumeFeast (IWorldFarming, methods), leaving 331.
    // The farming absorb (masterwrought Phase 11d) is the union of the two:
    // ours' 324 plus farming's eight (farmPatches and myFarmPlots as data,
    // the six farming methods), 332 members, 88 data, 244 method, and the
    // 34th facet file (farming.ts) joins FACET_MEMBER_ARRAYS.
    // The release's own narrative for the same stretch (v0.41.0), kept whole:
    // (data) + setActiveBorder (method), leaving 319. The v0.37.0 release's
    // backward target cycle (Shift+Tab) adds tabTargetPrev (IWorldTargeting, a
    // method), and its player item lock (issue #3042) adds setItemLocked
    // (IWorldInventory, a method). The v0.38.0 release's civic service
    // anchors add civicServicePlacements (IWorldInteraction, data), and its
    // market Sell-tab price reference adds marketSellPriceCheck (IWorldMarket,
    // a method). The release arm's neutral trade close (tradeClose, a sibling
    // of tradeCancel that ends a session without calling it a cancellation)
    // adds one command member. The signpost guild board's roster drill-in
    // adds guildRoster (IWorldProgressionXp, a method). On the release the
    // New Eastbrook program
    // retires the Vale Cup facet (docs/design/eastbrook-revamp/master-plan.md),
    // removing cupInfo (data) plus the cup methods, and the tutorial greeting
    // added the now-retired tutorial ferry member. The merged tree carries
    // both arms.
    // The bank-storage arm's own narrative from the same 323 point, kept
    // whole: the release branch's Materials Vault adds one
    // proximity-gated view (vaultInfo, data) plus the three vaultDeposit/
    // vaultWithdraw/vaultBuyUpgrade commands (methods) to the same IWorldBank
    // facet, leaving 327. The Phase 03 batched deposit-all sweep adds
    // vaultDepositAll (IWorldBank, a method), leaving 328. The Phase 04
    // craft-from-vault slice adds craftVaultStock (IWorldBank, data: the
    // context-gated drawable-stock view), leaving 329. The Phase 06 bank bag
    // sockets add the three socket commands bankUnlockSocket / bankSocketBag /
    // bankUnsocketBag (IWorldBank, methods; the readouts ride BankInfo),
    // leaving 332. The Phase 15 live-ladder read adds bankPurchasedSlots
    // (IWorldBank, data: the always-available owner-only ladder counter, the
    // one bank read with no proximity gate), leaving 333. The release's neutral
    // trade close (tradeClose, a sibling of tradeCancel that ends a session
    // without calling it a cancellation) is a command member and lands on top
    // of every branch member at the v0.40.0 sync. The totals below are read off
    // a run on the MERGED tree, never reconciled by arithmetic across a merge.
    // The release arm then retires the Vale Cup facet with the New Eastbrook
    // program (cupInfo plus the cup methods leave), adds guildRoster
    // (IWorldProgressionXp, a method) for the signpost guild board, and added
    // the now-retired tutorial ferry member. Both
    // arms land in the merged tree and the totals below are read off a run on
    // it, never reconciled by arithmetic across a merge.
    // The PR 3676 arm's ground-aim landing preview adds groundAimPlacementPreview
    // (IWorldCombat, a method) on top of the bank-storage members at the sixth
    // v0.41.0 sync; the totals below are read off a run on the merged tree.
    // The v0.42.0 class-balance display-parity fix adds resolvedAbility
    // (IWorldCombat, a method): the local player's own known ability with every
    // presentation-layer transform folded in, so the HUD/cross-hotbar/spellbook
    // can show the same resolve Sim.resolvedAbility would produce instead of a
    // raw known-array lookup.
    // The Mirefen world boss lands on top of that with the Shardpike balance
    // trial (world_api/lance_trial.ts, the 34th facet file): lanceTrial,
    // lanceRestRemaining and lanceGuidance (data) plus lanceBrace,
    // lanceThrust and lanceRelease (methods), six members in all.
    //
    // NOTE for the next merge, four syncs run now: BOTH sides of this pin move
    // it independently every cycle. Twice git merged identical numbers with no
    // conflict while the real total was one higher; twice the sides differed so
    // the conflict was at least visible. A counter each branch can increment is
    // a silent off-by-one at merge time, and the data/method split can disagree
    // even when the total agrees. Only running the suite says what these
    // numbers really are; never reconcile them by arithmetic in the diff (the
    // numbers below were set from a suite run, not from this narrative).
    // The Phase 11k QA release sync composes a SIXTH time and this one
    // CONFLICTED rather than auto-merging: the release's neutral trade close
    // adds tradeClose (IWorldTrade, a method), and both parents' totals
    // differed, so the merged tree carries ours plus that one, 333 with the
    // method half at 245. Set from a suite run on the merged tree, never by
    // arithmetic in the diff.
    // The v0.41.0 sync composes a SEVENTH time and CONFLICTED again: the
    // release read 323 (85 data, 238 method) on its own after retiring the
    // Vale Cup facet and adding guildRoster and the now-retired tutorial ferry
    // member; ours read 333
    // (88, 245). The merged tree carries both arms: every farming and
    // Masterwrought member plus the release's two new methods, minus the
    // whole vale_cup facet: 332 members, 87 data, 245 method. Set from a
    // suite run on the merged tree, never by arithmetic in the diff.
    // The Perfecting stage (Masterwrought phase 12) adds perfectItem and
    // perfectingInfo (IWorldProfessions, both methods): 334 members, 87 data,
    // 247 method. PREDICTED 334/87/247 by the phase's contract before the
    // members landed, then set from a suite run.
    // The 2026-08-29 v0.41.0 sync composes an EIGHTH time and CONFLICTED
    // again: the release read 335 (89 data, 246 method) on its own after the
    // bank-storage facet members, spectating, and the ground-aim landing
    // preview; ours read 334 (87, 247). The merged tree carries both arms
    // (the packet's twelve adds, the activeMobileStationCrafts rename
    // included, plus the release's twelve adds; no overlap, no kind flips):
    // 346 members, 91 data, 255 method, read off the merged member table and
    // held to the suite run on the merged tree, never reconciled by
    // arithmetic in the diff.
    // The 2026-08-30 v0.41.0 sync composes a NINTH time and CONFLICTED
    // again: the release read 343 (95 data, 248 method) on its own after the
    // Crucible raid loot landing (the bind-on-pickup party trade window's
    // partyTradeMsRemaining among them); ours read 346 (91, 255). The merged
    // tree carries both arms, ours plus the release's eight further adds
    // (six data, two method; no overlap, no kind flips): 354 members, 97
    // data, 257 method. Set from a suite run on the merged tree, never by
    // arithmetic in the diff. This cleanup removes that retired ferry method:
    // Material grouping adds two inventory methods: 355 members, 97 data, 258 methods.
    // Intentional Gathering PR3 adds the harvest-preference settings pair
    // (harvestPreference data + setHarvestPreference method):
    // 357 members, 98 data, 259 methods.
    // Intentional Gathering PR3 adds the selected-corpse status query
    // (corpseHarvestInfo, a read-returning method):
    // 358 members, 98 data, 260 methods.
    // Intentional Gathering PR4 adds the gathering-goal projection (gatheringGoal
    // data plus trackGatheringRecipe/trackGatheringCommission/clearGatheringGoal):
    // 362 members, 99 data, 263 methods.
    // Masterwrought Perfecting rank exchange adds swapPerfectingRanks and
    // perfectingSwapInfo (both methods): 364 members, 99 data, 265 methods.
    //
    // THE RELEASE PARENT'S OWN HALF over this same release/v0.42.0 span, kept
    // so the merge drops neither parent's record: theirs read 344 members (95
    // data, 249 method) against a base of 343/95/248, one new method added on
    // the release side.
    //
    // RE-PINNED at this merge of release/v0.42.0 into feature/masterwrought.
    // BOTH parent pins for the record: ours 364/99/265, the release
    // 344/95/249 (base 343/95/248). src/world_api/inventory.ts and
    // src/world_api/professions.ts's own conflicts (owned by a different
    // conflict-resolution unit) are now resolved. Counted directly off the
    // resolved IWORLD_MEMBERS literal above (99 `kind: 'data'` + 266
    // `kind: 'method'` = 365, no duplicate names), matching what the
    // base+ours-delta+theirs-delta arithmetic predicted. Run `npx vitest run
    // tests/world_api_parity.test.ts` before merge lands to confirm the
    // facet-file exhaustiveness checks (AssertNever) also pass on the fully
    // resolved production tree; this suite was not executed here.
    //
    // The v0.42.0 QA release sync composes a TENTH time and CONFLICTED again:
    // the release parent (base 344/95/249) independently added the
    // class-balance resolvedAbility method plus four new Nythraxis data
    // readouts (activeNythraxisBindingSigils, activeNythraxisGraveEruptions,
    // activeNythraxisGraveFlames, activeNythraxisGravefires), reading
    // 349/99/250 on its own. resolvedAbility does not exist anywhere under
    // src/world_api/ on this side, so it is a release-only add here, not a
    // member common to both parents. The merged tree carries ours
    // (365/99/266) plus all five of the release's new members: the
    // resolvedAbility method and the four Nythraxis data readouts. Counted
    // directly off the resolved IWORLD_MEMBERS literal above (103
    // `kind: 'data'` + 267 `kind: 'method'` = 370, no duplicate names), never
    // reconciled by arithmetic in the diff. Run `npx vitest run
    // tests/world_api_parity.test.ts` before merge lands to confirm the
    // facet-file exhaustiveness checks (AssertNever) also pass on the fully
    // resolved production tree. The merged tree carries the Market Sweep
    // methods, the Who tab data and method, CPU-hygiene entityRosterVersion,
    // and the account-wide Book of Deeds / Reliquary read halves. Counted
    // 402/116/286 on feature/wq-reputation: 397/113/284 plus factions,
    // worldQuestReplacements, worldQuestRerollCycle (+3 data), and canRerollWorldQuest,
    // rerollWorldQuest (+2 methods).
    // Counted 405/118/287 on feature/weekly-quests rebased onto it: plus the
    // weekly emissary's weeklyQuest and weeklyQuestResetAtMs (+2 data) and
    // chooseWeeklyQuest (+1 method).
    // Plus the emissary's commendation claim commendWeeklyQuest (+1 method):
    // 406/118/288.
    // Plus feature/clue-scrolls' active clue hunt readout clueHunt (+1 data)
    // and abandonClueHunt (+1 method) on the quests integration branch:
    // 408/119/289.
    // Plus the Weekly Vault's weeklyRewardInfo (+1 data), claimWeeklyReward and
    // openWeeklyReward (+2 methods; PR 4052): 411/120/291.
    // Plus the release's World PvP facet (worldPvpInfo data, setWorldPvpFlag
    // method) and King of the Hill's hillInfo (data) at the second release/v0.44.0
    // base merge, with spectate's actionBarReadOnly (data): 415/123/292.
    // Plus the release batch's townFocusPending data read, its three
    // market-order methods and guildSetRanks at the third release/v0.44.0 base
    // merge: 420/124/296.
    // Plus the release's transport facet (the Eastbrook ferry's ferryView
    // method) at the fourth release/v0.44.0 base merge: 421/124/297.
    // Plus the release's faction currencies and treasure map reads (+2 data) and
    // hoardBossCues (+1 method): 424/126/298.
    // Plus the Mirefen world-boss branch's lance_trial facet (lanceTrial,
    // lanceRestRemaining, lanceGuidance data; lanceBrace, lanceThrust, lanceRelease
    // methods): 430/129/301 on its own, 437/131/306 on the v0.45.0 integration
    // (the membership integration's 431/128/303 plus those six members).
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 438, 131, 307.
    // Buddy collection contributes six methods and no data members.
    // The Studio merge adds no member: 448/131/317. The dungeon objectives
    // tracker's dungeonRun adds one data member: 449/132/317.
    // Plus the tavern's inn state (resting, data) and the seating facet's
    // sitOnSeat (method) on feature/mirefen-tavern: 426/127/299 on its own,
    // 451/133/318 merged into the v0.45.0 integration.
    // Lantern Hall's guildContracts (data) and buyGuildCosmetic (method): 453/134/319.
    // Riding ranks (PR 4390) add one method over the release: 466/140/329.
    // The portrait menu's unappliedDungeonDifficulty (method, PR 4625) adds one
    // more: 471/140/331.
    // Plus the roguelike descent (docs/prd/delves-roguelike.md): delveDeepest and
    // delveUnlocks (data), delveVotivePick, delveVotiveReroll and
    // delveShrineChoose (methods): 476/142/334. The board's Standard or Descent
    // pick (enterDelveWithMode, a method) makes it 477/142/335, and the rift
    // portal's Standard-or-Descent answer (enterRiftPortal, a method) 478/142/336.
    // The Daily and Endless boards (descentDailyLeaderboard, descentEndlessLeaderboard),
    // the Endless yes (descentEndlessAccept) and the Rift Descent exit's leaveRift,
    // all methods: 482/142/340. The Votive ban (delveVotiveBan, a method): 483/142/341.
    expect(IWORLD_MEMBERS.length).toBe(483);
    expect(DATA_MEMBERS.length).toBe(142);
    expect(METHOD_MEMBERS.length).toBe(341);
  });
  it('has no duplicate member names', () => {
    const names = IWORLD_MEMBERS.map((m) => m.name);
    expect(new Set(names).size).toBe(names.length);
  });

  // Sorted-name `toEqual` snapshots: a dropped, renamed, or kind-flipped member reddens
  // these deliberately, forcing a reviewed edit. NOT length-only.
  it('the full sorted member set is exactly the pinned contract', () => {
    expect(IWORLD_MEMBERS.map((m) => m.name).sort()).toEqual([
      'abandonClueHunt',
      'abandonPet',
      'abandonQuest',
      'acceptCommissionOrder',
      'acceptLinkedQuest',
      'acceptQuest',
      'accountAdmin',
      'accountBankInfo',
      'accountBankTransfer',
      'accountCosmetics',
      'accountDeeds',
      'accountFlair',
      'accuseWorldQuestSuspect',
      'actionBarReadOnly',
      'activeBorder',
      'activeConsecrations',
      'activeDungeonDifficulty',
      'activeFrostRings',
      'activeIgnivarMeteors',
      'activeLoadout',
      'activeLootRolls',
      'activeMasterLootRolls',
      'activeMobileStationCrafts',
      'activeNythraxisBindingSigils',
      'activeNythraxisGraveEruptions',
      'activeNythraxisGraveFlames',
      'activeNythraxisGravefires',
      'activeSeasonalEvent',
      'activeSporeBursts',
      'activeTemporalHourglasses',
      'activeTitle',
      'activeVarkhulAnvilMeteors',
      'activeVarkhulAssemblies',
      'activeVarkhulCinderFires',
      'activeVarkhulCinderOrbProjectiles',
      'activeVarkhulForgestormWarnings',
      'alliedHearthstoneAttunement',
      'answerDungeonGuide',
      'applyEnchant',
      'applyTalents',
      'archetypeTitle',
      'arenaAugmentPick',
      'arenaInfo',
      'arenaQueueJoin',
      'arenaQueueLeave',
      'assignMasterLoot',
      'attuneAlliedHearthstone',
      'autoLoot',
      'bagCapacity',
      'bags',
      'bankBuySlots',
      'bankDeposit',
      'bankInfo',
      'bankPurchasedSlots',
      'bankSocketBag',
      'bankUnlockSocket',
      'bankUnsocketBag',
      'bankWithdraw',
      'bgFlagAction',
      'bgInfo',
      'bgQueueJoin',
      'bgQueueLeave',
      'bgRespond',
      'blockAdd',
      'blockRemove',
      'boostWorldQuestGlider',
      'buyBackItem',
      'buyCrucibleVendorItem',
      'buyGuildCosmetic',
      'buyHeroicVendorItem',
      'buyItem',
      'canRerollWorldQuest',
      'cancelAura',
      'cancelCommissionOrder',
      'cardMinigameInfo',
      'castAbility',
      'castAbilityAt',
      'castAbilityBySlot',
      'castAbilityOn',
      'cfg',
      'changeMountSkin',
      'changeSkin',
      'changeWeaponSkin',
      'characterProfile',
      'chat',
      'chooseWeeklyQuest',
      'civicServicePlacements',
      'claimEventSkin',
      'claimMembershipArmour',
      'claimWeeklyReward',
      'clearGatheringGoal',
      'clearMarker',
      'clueHunt',
      'collectDelveChestLoot',
      'combineMaterialStacks',
      'commendWeeklyQuest',
      'commissionOrders',
      'companionState',
      'companionUpgrade',
      'companionUpgrades',
      'consumeFeast',
      'convertHusks',
      'convertPartyToRaid',
      'convertRaidToParty',
      'copper',
      'corpseHarvestInfo',
      'courierDispatch',
      'courierInfo',
      'craftItem',
      'craftSkills',
      'craftVaultStock',
      'craftingIdentity',
      'dailyRewardHistory',
      'dailyRewardLeaderboard',
      'dailyRewards',
      'deedStats',
      'deedsEarned',
      'deedsLeaderboard',
      'deedsRarity',
      'deedsRecent',
      'deleteLoadout',
      'deliverCommissionOrder',
      'delveBuyShopItem',
      'delveDaily',
      'delveDeepest',
      'delveInteract',
      'delveMarks',
      'delveRiteChoose',
      'delveRun',
      'delveShopOffers',
      'delveShrineChoose',
      'delveUnlocks',
      'delveVotiveBan',
      'delveVotivePick',
      'delveVotiveReroll',
      'descentDailyLeaderboard',
      'descentEndlessAccept',
      'descentEndlessLeaderboard',
      'devLeaderboard',
      'discardItem',
      'disenchantItem',
      'duelAccept',
      'duelDecline',
      'duelInfo',
      'duelRequest',
      'dungeonDifficulty',
      'dungeonFinderApplicationRespond',
      'dungeonFinderApply',
      'dungeonFinderApplyCancel',
      'dungeonFinderBoard',
      'dungeonFinderExpeditionApply',
      'dungeonFinderExpeditionConfigure',
      'dungeonFinderExpeditionOpen',
      'dungeonFinderExpeditionTravel',
      'dungeonFinderInfo',
      'dungeonFinderListingClose',
      'dungeonFinderListingCreate',
      'dungeonFinderQueueJoin',
      'dungeonFinderQueueLeave',
      'dungeonFinderRespond',
      'dungeonFinderSetRoles',
      'dungeonRun',
      'enterDelve',
      'enterDelveWithMode',
      'enterDungeon',
      'enterRiftPortal',
      'enterVehicle',
      'entities',
      'entityRosterVersion',
      'equipBag',
      'equipItem',
      'equipItemToSlot',
      'equipment',
      'equipmentInstances',
      'extractEssence',
      'factionCurrencies',
      'factions',
      'farmNowMs',
      'farmPatches',
      'feedPet',
      'ferryView',
      'forfeitCardDuel',
      'friendAdd',
      'friendRemove',
      'friendlyTabTarget',
      'gatheringGoal',
      'gatheringProficiency',
      'groundAimPlacementPreview',
      'guildAccept',
      'guildBankBuySlots',
      'guildBankDeposit',
      'guildBankDepositGold',
      'guildBankInfo',
      'guildBankLog',
      'guildBankLogOlder',
      'guildBankWithdraw',
      'guildBankWithdrawGold',
      'guildBuyRosterPage',
      'guildContracts',
      'guildCreate',
      'guildDecline',
      'guildDemote',
      'guildDisband',
      'guildEventCreate',
      'guildEventRemove',
      'guildInvite',
      'guildKick',
      'guildLeaderboard',
      'guildLeave',
      'guildPledge',
      'guildPledgeDecide',
      'guildPledgeWithdraw',
      'guildPromote',
      'guildRoster',
      'guildSetMotd',
      'guildSetRanks',
      'guildTransfer',
      'harvestCorpse',
      'harvestCrop',
      'harvestNode',
      'harvestPreference',
      'hauntedPumpkinsFound',
      'healPet',
      'heroicMarks',
      'hillInfo',
      'hoardBossCues',
      'hobbyCraft',
      'honor',
      'ignoreAdd',
      'ignoreRemove',
      'interact',
      'inventory',
      'joinCardDuelQueue',
      'known',
      'lanceBrace',
      'lanceGuidance',
      'lanceRelease',
      'lanceRestRemaining',
      'lanceThrust',
      'lanceTrial',
      'lastCraftResult',
      'lastDisenchantResult',
      'lastEnchantResult',
      'lastMasterwork',
      'lastSalvageResult',
      'leaderboard',
      'learnRiding',
      'leaveCardDuelQueue',
      'leaveDelve',
      'leaveDungeon',
      'leaveRift',
      'leaveVehicle',
      'lifetimeHonor',
      'lifetimeXp',
      'loadouts',
      'lockpickAbort',
      'lockpickAction',
      'lockpickEngage',
      'lockpickState',
      'lootCorpse',
      'lootRollGroupStatus',
      'mailDelete',
      'mailInfo',
      'mailMarkRead',
      'mailSend',
      'mailTake',
      'mailUnread',
      'markerFor',
      'marketBuy',
      'marketCancel',
      'marketCollect',
      'marketCollectPending',
      'marketInfo',
      'marketList',
      'marketListInstance',
      'marketOrderCancel',
      'marketOrderFill',
      'marketOrderPlace',
      'marketSearch',
      'marketSellPriceCheck',
      'marketSweep',
      'marketSweepQuote',
      'mountLessonActive',
      'mountRaceCancel',
      'mountRaceStart',
      'mountRaceView',
      'mountTrainBegin',
      'moveInput',
      'moveInventoryItem',
      'moveRaidMember',
      'myFarmPlots',
      'nearbyWorldQuestTraces',
      'nodeHarvestableByMe',
      'nodeRespawnSeconds',
      'openCommissionOrder',
      'openWeeklyReward',
      'ownedBuddies',
      'ownedMounts',
      'partyAccept',
      'partyDecline',
      'partyInfo',
      'partyInvite',
      'partyKick',
      'partyLeave',
      'partyPromote',
      'partyTradeMsRemaining',
      'pendingBuddies',
      'perfectItem',
      'perfectingInfo',
      'perfectingSwapInfo',
      'petAttack',
      'petSpecial',
      'petSpecialCommandsSupported',
      'petTaunt',
      'petWaterJet',
      'pickUpObject',
      'placeFeast',
      'placeMobileStation',
      'plantCrop',
      'playCardInDuel',
      'playEmote',
      'player',
      'playerId',
      'playtimeSeconds',
      'prestige',
      'prestigeRank',
      'professionsState',
      'pvpResurrect',
      'questLog',
      'questState',
      'questsDone',
      'raidLockouts',
      'reactiveAbilityWindowRemaining',
      'readyCheckRespond',
      'realm',
      'rechargeToolEffect',
      'recipeList',
      'referralCardsAction',
      'referralCardsSnapshot',
      'releaseEmpoweredAbility',
      'releaseSpirit',
      'reliquaryAccountFinds',
      'reliquaryCatalogCompletion',
      'reliquaryCuratorRank',
      'reliquaryFirstFind',
      'reliquaryMarks',
      'reliquaryObtainCounts',
      'reliquaryPageClearCount',
      'reliquaryPageCompletion',
      'reliquaryRarity',
      'reliquaryRecent',
      'renameBuddy',
      'renamePet',
      'renown',
      'reportTelemetry',
      'requestAccountBanks',
      'rerollWorldQuest',
      'resetWorldQuestMatch3',
      'resetWorldQuestPuzzle',
      'resolvedAbility',
      'respec',
      'respondToResurrection',
      'restedXp',
      'resting',
      'resurrectAtCorpse',
      'resurrectAtSpiritHealer',
      'revivePet',
      'ridingTrained',
      'ridingTrainingTier',
      'riftBossDeathZones',
      'riftCollisionToken',
      'riftEventMsRemaining',
      'riftFloor',
      'rotateWorldQuestPuzzleTile',
      'salvageItem',
      'saveActionBarLayout',
      'saveLoadout',
      'searchCharacters',
      'selectAccountBank',
      'selectTalentRow',
      'sellAllJunk',
      'sellItem',
      'separateMaterialStack',
      'setActiveBorder',
      'setActiveTitle',
      'setBuddyAutoloot',
      'setDungeonDifficulty',
      'setGuildPledgeSettings',
      'setHarvestPreference',
      'setHelmHidden',
      'setItemLocked',
      'setMarker',
      'setPartyLootMaster',
      'setPetAutoSpecial',
      'setPetAutoTaunt',
      'setPetAutoWaterJet',
      'setPetMode',
      'setSpec',
      'setStopAutoAttackOnTargetSwitch',
      'setTownFocus',
      'setWeeklyLootSpec',
      'setWorldPvpFlag',
      'shadowWorldQuestAction',
      'sitOnSeat',
      'skullBagAction',
      'slotToolEffect',
      'socialBlocksPage',
      'socialFriendsPage',
      'socialInfo',
      'socketRiftGem',
      'sortInventory',
      'spectating',
      'spinDailyReward',
      'startAutoAttack',
      'startWorldQuestActivity',
      'stationPlacements',
      'stopAutoAttack',
      'submitLootRoll',
      'summonBuddy',
      'swapPerfectingRanks',
      'swapWorldQuestMatch3Tiles',
      'switchLoadout',
      'tabTarget',
      'tabTargetPrev',
      'takeActionBarLayoutRestore',
      'talentPoints',
      'talentRole',
      'talentSpec',
      'talents',
      'targetEntity',
      'targetNearestFriendly',
      'toggleBuddy',
      'toggleMounted',
      'toggleWeaponStow',
      'toolEffectSlots',
      'townFocus',
      'townFocusPending',
      'trackGatheringCommission',
      'trackGatheringRecipe',
      'tradeAccept',
      'tradeCancel',
      'tradeClose',
      'tradeConfirm',
      'tradeInfo',
      'tradeRequest',
      'tradeSetOffer',
      'trainRecipe',
      'treasureMap',
      'trickOrTreat',
      'trickOrTreatedToday',
      'turnInQuest',
      'unappliedDungeonDifficulty',
      'unbindItem',
      'unequipBag',
      'unequipItem',
      'unequipMechChroma',
      'unlockedMilestones',
      'unstuck',
      'upgradeRiftItem',
      'useItem',
      'useVehicleAction',
      'vaultBuyUpgrade',
      'vaultDeposit',
      'vaultDepositAll',
      'vaultInfo',
      'vaultWithdraw',
      'vehicleSession',
      'vendorBuyback',
      'weeklyQuest',
      'weeklyQuestResetAtMs',
      'weeklyRewardInfo',
      'whoInfo',
      'whoRequest',
      'worldBossActive',
      'worldPvpInfo',
      'worldQuestCycle',
      'worldQuestExpiresAtMs',
      'worldQuestLeaderboard',
      'worldQuestLog',
      'worldQuestReplacements',
      'worldQuestRerollCycle',
      'worldQuestTime',
      'xp',
    ]);
  });

  it('the sorted data-kind set is exactly the pinned contract', () => {
    expect(DATA_MEMBERS.map((m) => m.name).sort()).toEqual([
      'accountAdmin',
      'accountBankInfo',
      'accountCosmetics',
      'accountDeeds',
      'actionBarReadOnly',
      'activeBorder',
      'activeConsecrations',
      'activeFrostRings',
      'activeIgnivarMeteors',
      'activeLoadout',
      'activeMobileStationCrafts',
      'activeNythraxisBindingSigils',
      'activeNythraxisGraveEruptions',
      'activeNythraxisGraveFlames',
      'activeNythraxisGravefires',
      'activeSeasonalEvent',
      'activeSporeBursts',
      'activeTemporalHourglasses',
      'activeTitle',
      'activeVarkhulAnvilMeteors',
      'activeVarkhulAssemblies',
      'activeVarkhulCinderFires',
      'activeVarkhulCinderOrbProjectiles',
      'activeVarkhulForgestormWarnings',
      'alliedHearthstoneAttunement',
      'archetypeTitle',
      'arenaInfo',
      'bagCapacity',
      'bags',
      'bankInfo',
      'bankPurchasedSlots',
      'bgInfo',
      'cardMinigameInfo',
      'cfg',
      'civicServicePlacements',
      'clueHunt',
      'commissionOrders',
      'companionState',
      'companionUpgrades',
      'copper',
      'courierInfo',
      'craftSkills',
      'craftVaultStock',
      'craftingIdentity',
      'deedStats',
      'deedsEarned',
      'delveDaily',
      'delveDeepest',
      'delveMarks',
      'delveRun',
      'delveUnlocks',
      'duelInfo',
      'dungeonFinderBoard',
      'dungeonFinderInfo',
      'dungeonRun',
      'entities',
      'entityRosterVersion',
      'equipment',
      'equipmentInstances',
      'factionCurrencies',
      'factions',
      'farmPatches',
      'gatheringGoal',
      'gatheringProficiency',
      'guildBankInfo',
      'guildContracts',
      'harvestPreference',
      'hauntedPumpkinsFound',
      'heroicMarks',
      'hillInfo',
      'hobbyCraft',
      'honor',
      'inventory',
      'known',
      'lanceGuidance',
      'lanceRestRemaining',
      'lanceTrial',
      'lastCraftResult',
      'lastDisenchantResult',
      'lastEnchantResult',
      'lastMasterwork',
      'lastSalvageResult',
      'lifetimeHonor',
      'lifetimeXp',
      'loadouts',
      'lockpickState',
      'mailInfo',
      'mailUnread',
      'marketCollectPending',
      'marketInfo',
      'moveInput',
      'myFarmPlots',
      'nearbyWorldQuestTraces',
      'partyInfo',
      'petSpecialCommandsSupported',
      'player',
      'playerId',
      'playtimeSeconds',
      'prestigeRank',
      'professionsState',
      'questLog',
      'questsDone',
      'realm',
      'recipeList',
      'reliquaryAccountFinds',
      'reliquaryFirstFind',
      'reliquaryMarks',
      'reliquaryObtainCounts',
      'reliquaryRecent',
      'renown',
      'restedXp',
      'resting',
      'riftCollisionToken',
      'riftFloor',
      'socialInfo',
      'spectating',
      'stationPlacements',
      'talentRole',
      'talentSpec',
      'talents',
      'toolEffectSlots',
      'townFocus',
      'townFocusPending',
      'tradeInfo',
      'treasureMap',
      'trickOrTreatedToday',
      'unlockedMilestones',
      'vaultInfo',
      'vehicleSession',
      'vendorBuyback',
      'weeklyQuest',
      'weeklyQuestResetAtMs',
      'weeklyRewardInfo',
      'whoInfo',
      'worldPvpInfo',
      'worldQuestCycle',
      'worldQuestExpiresAtMs',
      'worldQuestLog',
      'worldQuestReplacements',
      'worldQuestRerollCycle',
      'worldQuestTime',
      'xp',
    ]);
  });

  it('the sorted method-kind set is exactly the pinned contract', () => {
    expect(METHOD_MEMBERS.map((m) => m.name).sort()).toEqual([
      'abandonClueHunt',
      'abandonPet',
      'abandonQuest',
      'acceptCommissionOrder',
      'acceptLinkedQuest',
      'acceptQuest',
      'accountBankTransfer',
      'accountFlair',
      'accuseWorldQuestSuspect',
      'activeDungeonDifficulty',
      'activeLootRolls',
      'activeMasterLootRolls',
      'answerDungeonGuide',
      'applyEnchant',
      'applyTalents',
      'arenaAugmentPick',
      'arenaQueueJoin',
      'arenaQueueLeave',
      'assignMasterLoot',
      'attuneAlliedHearthstone',
      'autoLoot',
      'bankBuySlots',
      'bankDeposit',
      'bankSocketBag',
      'bankUnlockSocket',
      'bankUnsocketBag',
      'bankWithdraw',
      'bgFlagAction',
      'bgQueueJoin',
      'bgQueueLeave',
      'bgRespond',
      'blockAdd',
      'blockRemove',
      'boostWorldQuestGlider',
      'buyBackItem',
      'buyCrucibleVendorItem',
      'buyGuildCosmetic',
      'buyHeroicVendorItem',
      'buyItem',
      'canRerollWorldQuest',
      'cancelAura',
      'cancelCommissionOrder',
      'castAbility',
      'castAbilityAt',
      'castAbilityBySlot',
      'castAbilityOn',
      'changeMountSkin',
      'changeSkin',
      'changeWeaponSkin',
      'characterProfile',
      'chat',
      'chooseWeeklyQuest',
      'claimEventSkin',
      'claimMembershipArmour',
      'claimWeeklyReward',
      'clearGatheringGoal',
      'clearMarker',
      'collectDelveChestLoot',
      'combineMaterialStacks',
      'commendWeeklyQuest',
      'companionUpgrade',
      'consumeFeast',
      'convertHusks',
      'convertPartyToRaid',
      'convertRaidToParty',
      'corpseHarvestInfo',
      'courierDispatch',
      'craftItem',
      'dailyRewardHistory',
      'dailyRewardLeaderboard',
      'dailyRewards',
      'deedsLeaderboard',
      'deedsRarity',
      'deedsRecent',
      'deleteLoadout',
      'deliverCommissionOrder',
      'delveBuyShopItem',
      'delveInteract',
      'delveRiteChoose',
      'delveShopOffers',
      'delveShrineChoose',
      'delveVotiveBan',
      'delveVotivePick',
      'delveVotiveReroll',
      'descentDailyLeaderboard',
      'descentEndlessAccept',
      'descentEndlessLeaderboard',
      'devLeaderboard',
      'discardItem',
      'disenchantItem',
      'duelAccept',
      'duelDecline',
      'duelRequest',
      'dungeonDifficulty',
      'dungeonFinderApplicationRespond',
      'dungeonFinderApply',
      'dungeonFinderApplyCancel',
      'dungeonFinderExpeditionApply',
      'dungeonFinderExpeditionConfigure',
      'dungeonFinderExpeditionOpen',
      'dungeonFinderExpeditionTravel',
      'dungeonFinderListingClose',
      'dungeonFinderListingCreate',
      'dungeonFinderQueueJoin',
      'dungeonFinderQueueLeave',
      'dungeonFinderRespond',
      'dungeonFinderSetRoles',
      'enterDelve',
      'enterDelveWithMode',
      'enterDungeon',
      'enterRiftPortal',
      'enterVehicle',
      'equipBag',
      'equipItem',
      'equipItemToSlot',
      'extractEssence',
      'farmNowMs',
      'feedPet',
      'ferryView',
      'forfeitCardDuel',
      'friendAdd',
      'friendRemove',
      'friendlyTabTarget',
      'groundAimPlacementPreview',
      'guildAccept',
      'guildBankBuySlots',
      'guildBankDeposit',
      'guildBankDepositGold',
      'guildBankLog',
      'guildBankLogOlder',
      'guildBankWithdraw',
      'guildBankWithdrawGold',
      'guildBuyRosterPage',
      'guildCreate',
      'guildDecline',
      'guildDemote',
      'guildDisband',
      'guildEventCreate',
      'guildEventRemove',
      'guildInvite',
      'guildKick',
      'guildLeaderboard',
      'guildLeave',
      'guildPledge',
      'guildPledgeDecide',
      'guildPledgeWithdraw',
      'guildPromote',
      'guildRoster',
      'guildSetMotd',
      'guildSetRanks',
      'guildTransfer',
      'harvestCorpse',
      'harvestCrop',
      'harvestNode',
      'healPet',
      'hoardBossCues',
      'ignoreAdd',
      'ignoreRemove',
      'interact',
      'joinCardDuelQueue',
      'lanceBrace',
      'lanceRelease',
      'lanceThrust',
      'leaderboard',
      'learnRiding',
      'leaveCardDuelQueue',
      'leaveDelve',
      'leaveDungeon',
      'leaveRift',
      'leaveVehicle',
      'lockpickAbort',
      'lockpickAction',
      'lockpickEngage',
      'lootCorpse',
      'lootRollGroupStatus',
      'mailDelete',
      'mailMarkRead',
      'mailSend',
      'mailTake',
      'markerFor',
      'marketBuy',
      'marketCancel',
      'marketCollect',
      'marketList',
      'marketListInstance',
      'marketOrderCancel',
      'marketOrderFill',
      'marketOrderPlace',
      'marketSearch',
      'marketSellPriceCheck',
      'marketSweep',
      'marketSweepQuote',
      'mountLessonActive',
      'mountRaceCancel',
      'mountRaceStart',
      'mountRaceView',
      'mountTrainBegin',
      'moveInventoryItem',
      'moveRaidMember',
      'nodeHarvestableByMe',
      'nodeRespawnSeconds',
      'openCommissionOrder',
      'openWeeklyReward',
      'ownedBuddies',
      'ownedMounts',
      'partyAccept',
      'partyDecline',
      'partyInvite',
      'partyKick',
      'partyLeave',
      'partyPromote',
      'partyTradeMsRemaining',
      'pendingBuddies',
      'perfectItem',
      'perfectingInfo',
      'perfectingSwapInfo',
      'petAttack',
      'petSpecial',
      'petTaunt',
      'petWaterJet',
      'pickUpObject',
      'placeFeast',
      'placeMobileStation',
      'plantCrop',
      'playCardInDuel',
      'playEmote',
      'prestige',
      'pvpResurrect',
      'questState',
      'raidLockouts',
      'reactiveAbilityWindowRemaining',
      'readyCheckRespond',
      'rechargeToolEffect',
      'referralCardsAction',
      'referralCardsSnapshot',
      'releaseEmpoweredAbility',
      'releaseSpirit',
      'reliquaryCatalogCompletion',
      'reliquaryCuratorRank',
      'reliquaryPageClearCount',
      'reliquaryPageCompletion',
      'reliquaryRarity',
      'renameBuddy',
      'renamePet',
      'reportTelemetry',
      'requestAccountBanks',
      'rerollWorldQuest',
      'resetWorldQuestMatch3',
      'resetWorldQuestPuzzle',
      'resolvedAbility',
      'respec',
      'respondToResurrection',
      'resurrectAtCorpse',
      'resurrectAtSpiritHealer',
      'revivePet',
      'ridingTrained',
      'ridingTrainingTier',
      'riftBossDeathZones',
      'riftEventMsRemaining',
      'rotateWorldQuestPuzzleTile',
      'salvageItem',
      'saveActionBarLayout',
      'saveLoadout',
      'searchCharacters',
      'selectAccountBank',
      'selectTalentRow',
      'sellAllJunk',
      'sellItem',
      'separateMaterialStack',
      'setActiveBorder',
      'setActiveTitle',
      'setBuddyAutoloot',
      'setDungeonDifficulty',
      'setGuildPledgeSettings',
      'setHarvestPreference',
      'setHelmHidden',
      'setItemLocked',
      'setMarker',
      'setPartyLootMaster',
      'setPetAutoSpecial',
      'setPetAutoTaunt',
      'setPetAutoWaterJet',
      'setPetMode',
      'setSpec',
      'setStopAutoAttackOnTargetSwitch',
      'setTownFocus',
      'setWeeklyLootSpec',
      'setWorldPvpFlag',
      'shadowWorldQuestAction',
      'sitOnSeat',
      'skullBagAction',
      'slotToolEffect',
      'socialBlocksPage',
      'socialFriendsPage',
      'socketRiftGem',
      'sortInventory',
      'spinDailyReward',
      'startAutoAttack',
      'startWorldQuestActivity',
      'stopAutoAttack',
      'submitLootRoll',
      'summonBuddy',
      'swapPerfectingRanks',
      'swapWorldQuestMatch3Tiles',
      'switchLoadout',
      'tabTarget',
      'tabTargetPrev',
      'takeActionBarLayoutRestore',
      'talentPoints',
      'targetEntity',
      'targetNearestFriendly',
      'toggleBuddy',
      'toggleMounted',
      'toggleWeaponStow',
      'trackGatheringCommission',
      'trackGatheringRecipe',
      'tradeAccept',
      'tradeCancel',
      'tradeClose',
      'tradeConfirm',
      'tradeRequest',
      'tradeSetOffer',
      'trainRecipe',
      'trickOrTreat',
      'turnInQuest',
      'unappliedDungeonDifficulty',
      'unbindItem',
      'unequipBag',
      'unequipItem',
      'unequipMechChroma',
      'unstuck',
      'upgradeRiftItem',
      'useItem',
      'useVehicleAction',
      'vaultBuyUpgrade',
      'vaultDeposit',
      'vaultDepositAll',
      'vaultWithdraw',
      'whoRequest',
      'worldBossActive',
      'worldQuestLeaderboard',
    ]);
  });
});

describe('method members are callable functions on both world prototypes', () => {
  for (const m of METHOD_MEMBERS) {
    it(`${m.name} is function-valued on Sim.prototype and ClientWorld.prototype`, () => {
      assertMethodMember(Sim.prototype, m.name, 'Sim.prototype');
      assertMethodMember(ClientWorld.prototype, m.name, 'ClientWorld.prototype');
    });
  }
});

describe('data members are present and readable (no throw) on both constructed worlds', () => {
  for (const m of DATA_MEMBERS) {
    it(`${m.name} reads without throwing on a constructed Sim and ClientWorld`, () => {
      assertDataMember(sim, m.name, 'Sim');
      assertDataMember(client, m.name, 'ClientWorld');
    });
  }
});

describe('spectating is the VIEWER question, and the two worlds answer it differently', () => {
  it('the OFFLINE world is never spectating, so its durability is never switched off', () => {
    // assertDataMember above only proves the member reads without throwing. The
    // VALUE is what a money path acts on: src/ui/purchase_intent_durability.ts
    // treats a string here as identity-not-known and then writes nothing, so a
    // Sim that answered a name would silently disable the durable purchase
    // intent for the whole offline world.
    expect(sim.spectating).toBeNull();
  });

  it('the ONLINE world starts not-spectating', () => {
    expect(client.spectating).toBeNull();
    // AND NOTHING MORE, deliberately. An earlier version of this arm assigned
    // 'Elenwe' through the member and read it back, claiming that proved the seam
    // and the spectate frame are not two fields sharing a name. It cannot: that
    // round trip holds for any writable data property, so renaming the field the
    // frame writes and leaving a vestigial `spectating` behind would keep it
    // green. The link between the frame and the field is a WIRE claim and belongs
    // where wire claims are pinned, not here.
    expect(typeof (client as IWorldEntityRoster).spectating).not.toBe('undefined');
  });
});

describe('membership, not equality: world extras do not fail the gate', () => {
  it('Sim may exceed IWorld (e.g. targetNearestEnemy) without reddening the gate', () => {
    // `targetNearestEnemy` is a real Sim method that is NOT an IWorld member. The gate
    // asserts each IWORLD_MEMBERS name is satisfied, never that the impls carry no
    // extra members, so this (and ClientWorld net-only extras like `drainEvents`,
    // `close`) is allowed.
    const simProto = Sim.prototype as unknown as Record<string, unknown>;
    expect(typeof simProto.targetNearestEnemy).toBe('function');
    const iworldNames = new Set<string>(IWORLD_MEMBERS.map((m) => m.name));
    expect(iworldNames.has('targetNearestEnemy')).toBe(false);
  });
});

// --- W1: aggregate == disjoint union of the facet member sets -----------------------
// After the facet split (W1), `interface IWorld extends` the domain facet interfaces
// (src/world_api/<facet>.ts; the owner-backed facets plus IWorldTelemetry, the
// bank-system's IWorldBank, the Book of Deeds' IWorldDeeds, and the Dungeon Finder's
// IWorldDungeonFinder). This block proves the split dropped nothing and duplicated
// nothing:
//   (1) each facet's runtime name array is pinned to its interface key-set via
//       `satisfies readonly (keyof IWorldX)[]` (rejects a FOREIGN name at compile time);
//   (2) a type-level AssertNever<Exclude<keyof IWorldX, array[number]>> per facet rejects
//       a MISSING name (if the array omits a key, Exclude<> is a non-never union and tsc
//       fails) -- (1)+(2) together make each array EXACTLY its facet key-set;
//   (3) the facet arrays are pairwise DISJOINT (a member filed in two facets reddens);
//   (4) their union, sorted, equals the pinned IWORLD_MEMBERS set (a member
//       dropped from the split reddens).
// This is the rigorous form, NOT the tautological `keyof IWorld === keyof (A & B & ...)`
// (IWorld extends them, so that self-equality proves nothing): it asserts against the
// PINNED list, the same anti-loosening baseline the rest of this file uses.

// Compile-time assertion that T is exactly `never`. Used once per facet: if the facet
// interface carries a key absent from its runtime array, `Exclude<...>` is a non-never
// union and the reference fails tsc with "does not satisfy the constraint 'never'".
type AssertNever<T extends never> = T;

const FACET_ENTITY_ROSTER = [
  'cfg',
  'entities',
  'entityRosterVersion',
  'playerId',
  'player',
  'moveInput',
  'realm',
  'accountAdmin',
  'spectating',
] as const satisfies readonly (keyof IWorldEntityRoster)[];
type _ExhaustEntityRoster = AssertNever<
  Exclude<keyof IWorldEntityRoster, (typeof FACET_ENTITY_ROSTER)[number]>
>;

const FACET_COMBAT = [
  'known',
  'resolvedAbility',
  'activeConsecrations',
  'activeFrostRings',
  'activeIgnivarMeteors',
  'activeNythraxisGraveEruptions',
  'activeNythraxisGraveFlames',
  'activeNythraxisGravefires',
  'activeNythraxisBindingSigils',
  'activeTemporalHourglasses',
  'activeSporeBursts',
  'activeVarkhulForgestormWarnings',
  'activeVarkhulCinderFires',
  'activeVarkhulCinderOrbProjectiles',
  'activeVarkhulAnvilMeteors',
  'activeVarkhulAssemblies',
  'reactiveAbilityWindowRemaining',
  'groundAimPlacementPreview',
  'castAbility',
  'castAbilityAt',
  'castAbilityBySlot',
  'castAbilityOn',
  'releaseEmpoweredAbility',
  'cancelAura',
  'startAutoAttack',
  'stopAutoAttack',
  'unstuck',
  'releaseSpirit',
  'resurrectAtCorpse',
  'resurrectAtSpiritHealer',
  'pvpResurrect',
  'respondToResurrection',
] as const satisfies readonly (keyof IWorldCombat)[];
type _ExhaustCombat = AssertNever<Exclude<keyof IWorldCombat, (typeof FACET_COMBAT)[number]>>;

const FACET_TARGETING = [
  'targetEntity',
  'tabTarget',
  'tabTargetPrev',
  'targetNearestFriendly',
  'friendlyTabTarget',
  'setStopAutoAttackOnTargetSwitch',
] as const satisfies readonly (keyof IWorldTargeting)[];
type _ExhaustTargeting = AssertNever<
  Exclude<keyof IWorldTargeting, (typeof FACET_TARGETING)[number]>
>;

// The Shardpike trial (world_api/lance_trial.ts): the wielder's own beam and rest clock, the
// guidance the loud prompt paints, and the three verbs.
const FACET_LANCE_TRIAL = [
  'lanceTrial',
  'lanceRestRemaining',
  'lanceGuidance',
  'lanceBrace',
  'lanceThrust',
  'lanceRelease',
] as const satisfies readonly (keyof IWorldLanceTrial)[];
type _ExhaustLanceTrial = AssertNever<
  Exclude<keyof IWorldLanceTrial, (typeof FACET_LANCE_TRIAL)[number]>
>;

const FACET_INTERACTION = [
  'civicServicePlacements',
  'interact',
  'lootCorpse',
  'harvestCorpse',
  'corpseHarvestInfo',
  'pickUpObject',
  'townFocus',
  'townFocusPending',
  'setTownFocus',
  'autoLoot',
] as const satisfies readonly (keyof IWorldInteraction)[];
type _ExhaustInteraction = AssertNever<
  Exclude<keyof IWorldInteraction, (typeof FACET_INTERACTION)[number]>
>;

const FACET_LOOT = [
  'submitLootRoll',
  'activeLootRolls',
  'lootRollGroupStatus',
  'activeMasterLootRolls',
] as const satisfies readonly (keyof IWorldLoot)[];
type _ExhaustLoot = AssertNever<Exclude<keyof IWorldLoot, (typeof FACET_LOOT)[number]>>;

const FACET_INVENTORY = [
  'claimMembershipArmour',
  'inventory',
  'bags',
  'bagCapacity',
  'vendorBuyback',
  'equipment',
  'equipmentInstances',
  'copper',
  'equipItem',
  'equipItemToSlot',
  'moveInventoryItem',
  'sortInventory',
  'separateMaterialStack',
  'combineMaterialStacks',
  'unequipItem',
  'useItem',
  'discardItem',
  'setItemLocked',
  'buyItem',
  'sellItem',
  'sellAllJunk',
  'buyBackItem',
  'upgradeRiftItem',
  'socketRiftGem',
  'partyTradeMsRemaining',
  'equipBag',
  'unequipBag',
] as const satisfies readonly (keyof IWorldInventory)[];
type _ExhaustInventory = AssertNever<
  Exclude<keyof IWorldInventory, (typeof FACET_INVENTORY)[number]>
>;

const FACET_COSMETICS = [
  'accountCosmetics',
  'changeSkin',
  'claimEventSkin',
  'unequipMechChroma',
  'changeWeaponSkin',
  'changeMountSkin',
  'toggleWeaponStow',
  'setHelmHidden',
] as const satisfies readonly (keyof IWorldCosmetics)[];
type _ExhaustCosmetics = AssertNever<
  Exclude<keyof IWorldCosmetics, (typeof FACET_COSMETICS)[number]>
>;

const FACET_QUESTS = [
  'questLog',
  'questsDone',
  'chooseWeeklyQuest',
  'commendWeeklyQuest',
  'guildContracts',
  'buyGuildCosmetic',
  'weeklyQuest',
  'weeklyQuestResetAtMs',
  'worldQuestCycle',
  'worldQuestExpiresAtMs',
  'worldQuestLeaderboard',
  'worldQuestLog',
  'worldQuestTime',
  'nearbyWorldQuestTraces',
  'questState',
  'acceptQuest',
  'turnInQuest',
  'abandonQuest',
  'rotateWorldQuestPuzzleTile',
  'swapWorldQuestMatch3Tiles',
  'resetWorldQuestMatch3',
  'resetWorldQuestPuzzle',
  'boostWorldQuestGlider',
  'accuseWorldQuestSuspect',
  'shadowWorldQuestAction',
  'startWorldQuestActivity',
  'acceptLinkedQuest',
  'factions',
  'factionCurrencies',
  'worldQuestReplacements',
  'worldQuestRerollCycle',
  'canRerollWorldQuest',
  'rerollWorldQuest',
  'treasureMap',
  'clueHunt',
  'abandonClueHunt',
  'alliedHearthstoneAttunement',
  'attuneAlliedHearthstone',
] as const satisfies readonly (keyof IWorldQuests)[];
type _ExhaustQuests = AssertNever<Exclude<keyof IWorldQuests, (typeof FACET_QUESTS)[number]>>;

const FACET_PROGRESSION_XP = [
  'xp',
  'lifetimeXp',
  'prestigeRank',
  'unlockedMilestones',
  'restedXp',
  'resting',
  'playtimeSeconds',
  'craftSkills',
  'gatheringProficiency',
  'leaderboard',
  'guildLeaderboard',
  'guildRoster',
  'devLeaderboard',
  'prestige',
] as const satisfies readonly (keyof IWorldProgressionXp)[];
type _ExhaustProgressionXp = AssertNever<
  Exclude<keyof IWorldProgressionXp, (typeof FACET_PROGRESSION_XP)[number]>
>;

const FACET_TALENTS = [
  'talents',
  'talentSpec',
  'talentRole',
  'loadouts',
  'activeLoadout',
  'talentPoints',
  'applyTalents',
  'respec',
  'setSpec',
  'selectTalentRow',
  'saveLoadout',
  'switchLoadout',
  'deleteLoadout',
] as const satisfies readonly (keyof IWorldTalents)[];
type _ExhaustTalents = AssertNever<Exclude<keyof IWorldTalents, (typeof FACET_TALENTS)[number]>>;

const FACET_PET = [
  'abandonPet',
  'renamePet',
  'revivePet',
  'petAttack',
  'petSpecialCommandsSupported',
  'petSpecial',
  'petWaterJet',
  'petTaunt',
  'setPetAutoTaunt',
  'setPetAutoWaterJet',
  'setPetAutoSpecial',
  'feedPet',
  'healPet',
  'setPetMode',
] as const satisfies readonly (keyof IWorldPet)[];
type _ExhaustPet = AssertNever<Exclude<keyof IWorldPet, (typeof FACET_PET)[number]>>;

const FACET_PARTY = [
  'partyInfo',
  'partyInvite',
  'partyAccept',
  'partyDecline',
  'partyLeave',
  'partyKick',
  'partyPromote',
  'convertPartyToRaid',
  'convertRaidToParty',
  'moveRaidMember',
  'setPartyLootMaster',
  'assignMasterLoot',
  'markerFor',
  'setMarker',
  'clearMarker',
  'readyCheckRespond',
] as const satisfies readonly (keyof IWorldParty)[];
type _ExhaustParty = AssertNever<Exclude<keyof IWorldParty, (typeof FACET_PARTY)[number]>>;

const FACET_TRADE = [
  'tradeInfo',
  'tradeRequest',
  'tradeAccept',
  'tradeSetOffer',
  'tradeConfirm',
  'tradeCancel',
  'tradeClose',
] as const satisfies readonly (keyof IWorldTrade)[];
type _ExhaustTrade = AssertNever<Exclude<keyof IWorldTrade, (typeof FACET_TRADE)[number]>>;

const FACET_CHAT = ['chat', 'playEmote'] as const satisfies readonly (keyof IWorldChat)[];
type _ExhaustChat = AssertNever<Exclude<keyof IWorldChat, (typeof FACET_CHAT)[number]>>;

const FACET_DUEL_ARENA = [
  'duelInfo',
  'duelRequest',
  'duelAccept',
  'duelDecline',
  'arenaInfo',
  'honor',
  'lifetimeHonor',
  'arenaQueueJoin',
  'arenaQueueLeave',
  'arenaAugmentPick',
] as const satisfies readonly (keyof IWorldDuelArena)[];
type _ExhaustDuelArena = AssertNever<
  Exclude<keyof IWorldDuelArena, (typeof FACET_DUEL_ARENA)[number]>
>;

const FACET_BATTLEGROUND = [
  'bgInfo',
  'bgQueueJoin',
  'bgQueueLeave',
  'bgRespond',
  'bgFlagAction',
] as const satisfies readonly (keyof IWorldBattleground)[];
type _ExhaustBattleground = AssertNever<
  Exclude<keyof IWorldBattleground, (typeof FACET_BATTLEGROUND)[number]>
>;

const FACET_CARD_MINIGAME = [
  'cardMinigameInfo',
  'joinCardDuelQueue',
  'leaveCardDuelQueue',
  'playCardInDuel',
  'forfeitCardDuel',
] as const satisfies readonly (keyof IWorldCardMinigame)[];
type _ExhaustCardMinigame = AssertNever<
  Exclude<keyof IWorldCardMinigame, (typeof FACET_CARD_MINIGAME)[number]>
>;

const FACET_SOCIAL_GRAPH = [
  'referralCardsSnapshot',
  'referralCardsAction',
  'socialInfo',
  'whoInfo',
  'whoRequest',
  'socialFriendsPage',
  'socialBlocksPage',
  'friendAdd',
  'friendRemove',
  'blockAdd',
  'blockRemove',
  'ignoreAdd',
  'ignoreRemove',
  'guildCreate',
  'guildInvite',
  'guildPledge',
  'guildPledgeWithdraw',
  'guildPledgeDecide',
  'setGuildPledgeSettings',
  'guildAccept',
  'guildDecline',
  'guildLeave',
  'guildKick',
  'guildPromote',
  'guildDemote',
  'guildTransfer',
  'guildDisband',
  'guildEventCreate',
  'guildEventRemove',
  'guildSetMotd',
  'guildBuyRosterPage',
  'guildSetRanks',
  'searchCharacters',
  'characterProfile',
  'accountFlair',
] as const satisfies readonly (keyof IWorldSocialGraph)[];
type _ExhaustSocialGraph = AssertNever<
  Exclude<keyof IWorldSocialGraph, (typeof FACET_SOCIAL_GRAPH)[number]>
>;

const FACET_MARKET = [
  'marketInfo',
  'marketCollectPending',
  'marketSearch',
  'marketSellPriceCheck',
  'marketList',
  'marketListInstance',
  'marketBuy',
  'marketSweepQuote',
  'marketSweep',
  'marketCancel',
  'marketCollect',
  'marketOrderPlace',
  'marketOrderFill',
  'marketOrderCancel',
] as const satisfies readonly (keyof IWorldMarket)[];
type _ExhaustMarket = AssertNever<Exclude<keyof IWorldMarket, (typeof FACET_MARKET)[number]>>;

const FACET_MAIL = [
  'mailInfo',
  'mailUnread',
  'mailSend',
  'mailTake',
  'mailDelete',
  'mailMarkRead',
] as const satisfies readonly (keyof IWorldMail)[];
type _ExhaustMail = AssertNever<Exclude<keyof IWorldMail, (typeof FACET_MAIL)[number]>>;

const FACET_BANK = [
  'courierInfo',
  'courierDispatch',
  'accountBankInfo',
  'requestAccountBanks',
  'selectAccountBank',
  'accountBankTransfer',
  'weeklyRewardInfo',
  'claimWeeklyReward',
  'openWeeklyReward',
  'setWeeklyLootSpec',
  'bankInfo',
  'bankPurchasedSlots',
  'bankDeposit',
  'bankWithdraw',
  'bankBuySlots',
  'bankUnlockSocket',
  'bankSocketBag',
  'bankUnsocketBag',
  'vaultInfo',
  'vaultDeposit',
  'vaultWithdraw',
  'vaultDepositAll',
  'vaultBuyUpgrade',
  'craftVaultStock',
] as const satisfies readonly (keyof IWorldBank)[];
type _ExhaustBank = AssertNever<Exclude<keyof IWorldBank, (typeof FACET_BANK)[number]>>;

const FACET_GUILD_BANK = [
  'guildBankInfo',
  'guildBankDepositGold',
  'guildBankWithdrawGold',
  'guildBankDeposit',
  'guildBankWithdraw',
  'guildBankBuySlots',
  'guildBankLog',
  'guildBankLogOlder',
] as const satisfies readonly (keyof IWorldGuildBank)[];
type _ExhaustGuildBank = AssertNever<
  Exclude<keyof IWorldGuildBank, (typeof FACET_GUILD_BANK)[number]>
>;

const FACET_DUNGEONS = [
  'enterDungeon',
  'leaveDungeon',
  'dungeonRun',
  'raidLockouts',
  'worldBossActive',
  'answerDungeonGuide',
  'enterRiftPortal',
  'descentDailyLeaderboard',
  'descentEndlessLeaderboard',
  'descentEndlessAccept',
  'leaveRift',
  'riftFloor',
  'riftCollisionToken',
  'riftBossDeathZones',
  'hoardBossCues',
  'riftEventMsRemaining',
  'dungeonDifficulty',
  'activeDungeonDifficulty',
  'unappliedDungeonDifficulty',
  'setDungeonDifficulty',
  'heroicMarks',
  'buyHeroicVendorItem',
  'buyCrucibleVendorItem',
] as const satisfies readonly (keyof IWorldDungeons)[];
type _ExhaustDungeons = AssertNever<Exclude<keyof IWorldDungeons, (typeof FACET_DUNGEONS)[number]>>;

const FACET_DELVES = [
  'enterDelve',
  'enterDelveWithMode',
  'leaveDelve',
  'delveInteract',
  'companionUpgrade',
  'delveBuyShopItem',
  'delveShopOffers',
  'lockpickState',
  'lockpickEngage',
  'lockpickAction',
  'lockpickAbort',
  'collectDelveChestLoot',
  'delveRiteChoose',
  'delveRun',
  'companionState',
  'delveMarks',
  'companionUpgrades',
  'delveDaily',
  'delveVotivePick',
  'delveVotiveReroll',
  'delveVotiveBan',
  'delveShrineChoose',
  'delveDeepest',
  'delveUnlocks',
] as const satisfies readonly (keyof IWorldDelves)[];
type _ExhaustDelves = AssertNever<Exclude<keyof IWorldDelves, (typeof FACET_DELVES)[number]>>;

const FACET_DAILY_REWARDS = [
  'dailyRewards',
  'dailyRewardLeaderboard',
  'spinDailyReward',
  'dailyRewardHistory',
] as const satisfies readonly (keyof IWorldDailyRewards)[];
type _ExhaustDailyRewards = AssertNever<
  Exclude<keyof IWorldDailyRewards, (typeof FACET_DAILY_REWARDS)[number]>
>;

const FACET_TELEMETRY = ['reportTelemetry'] as const satisfies readonly (keyof IWorldTelemetry)[];
type _ExhaustTelemetry = AssertNever<
  Exclude<keyof IWorldTelemetry, (typeof FACET_TELEMETRY)[number]>
>;

const FACET_MOUNTS = [
  'ownedMounts',
  'ridingTrainingTier',
  'ridingTrained',
  'toggleMounted',
  'learnRiding',
  'mountTrainBegin',
  'mountLessonActive',
  'mountRaceStart',
  'mountRaceCancel',
  'mountRaceView',
] as const satisfies readonly (keyof IWorldMounts)[];
type _ExhaustMounts = AssertNever<Exclude<keyof IWorldMounts, (typeof FACET_MOUNTS)[number]>>;
const FACET_VEHICLES = [
  'vehicleSession',
  'enterVehicle',
  'useVehicleAction',
  'leaveVehicle',
] as const satisfies readonly (keyof IWorldVehicles)[];
type _ExhaustVehicles = AssertNever<Exclude<keyof IWorldVehicles, (typeof FACET_VEHICLES)[number]>>;

const FACET_BUDDIES = [
  'ownedBuddies',
  'pendingBuddies',
  'renameBuddy',
  'summonBuddy',
  'toggleBuddy',
  'setBuddyAutoloot',
] as const satisfies readonly (keyof IWorldBuddies)[];
type _ExhaustBuddies = AssertNever<Exclude<keyof IWorldBuddies, (typeof FACET_BUDDIES)[number]>>;
const FACET_DUNGEON_FINDER = [
  'dungeonFinderInfo',
  'dungeonFinderBoard',
  'dungeonFinderSetRoles',
  'dungeonFinderQueueJoin',
  'dungeonFinderQueueLeave',
  'dungeonFinderRespond',
  'dungeonFinderListingCreate',
  'dungeonFinderListingClose',
  'dungeonFinderApply',
  'dungeonFinderApplyCancel',
  'dungeonFinderApplicationRespond',
  'dungeonFinderExpeditionOpen',
  'dungeonFinderExpeditionTravel',
  'dungeonFinderExpeditionApply',
  'dungeonFinderExpeditionConfigure',
] as const satisfies readonly (keyof IWorldDungeonFinder)[];
type _ExhaustDungeonFinder = AssertNever<
  Exclude<keyof IWorldDungeonFinder, (typeof FACET_DUNGEON_FINDER)[number]>
>;

const FACET_PROFESSIONS = [
  'professionsState',
  'stationPlacements',
  'craftingIdentity',
  'nodeHarvestableByMe',
  'nodeRespawnSeconds',
  'harvestNode',
  'harvestPreference',
  'setHarvestPreference',
  'recipeList',
  'lastCraftResult',
  'lastMasterwork',
  'craftItem',
  'archetypeTitle',
  'hobbyCraft',
  'placeMobileStation',
  'trainRecipe',
  'activeMobileStationCrafts',
  'disenchantItem',
  'extractEssence',
  'applyEnchant',
  'salvageItem',
  'lastDisenchantResult',
  'lastEnchantResult',
  'lastSalvageResult',
  'unbindItem',
  'commissionOrders',
  'openCommissionOrder',
  'cancelCommissionOrder',
  'acceptCommissionOrder',
  'deliverCommissionOrder',
  'toolEffectSlots',
  'slotToolEffect',
  'rechargeToolEffect',
  'perfectItem',
  'perfectingInfo',
  'gatheringGoal',
  'trackGatheringRecipe',
  'trackGatheringCommission',
  'clearGatheringGoal',
  'swapPerfectingRanks',
  'perfectingSwapInfo',
] as const satisfies readonly (keyof IWorldProfessions)[];
type _ExhaustProfessions = AssertNever<
  Exclude<keyof IWorldProfessions, (typeof FACET_PROFESSIONS)[number]>
>;

const FACET_DEEDS = [
  'deedsEarned',
  'accountDeeds',
  'deedStats',
  'renown',
  'activeTitle',
  'setActiveTitle',
  'activeBorder',
  'setActiveBorder',
  'deedsRarity',
  'deedsRecent',
  'deedsLeaderboard',
] as const satisfies readonly (keyof IWorldDeeds)[];
type _ExhaustDeeds = AssertNever<Exclude<keyof IWorldDeeds, (typeof FACET_DEEDS)[number]>>;

const FACET_RELIQUARY = [
  'reliquaryFirstFind',
  'reliquaryMarks',
  'reliquaryRecent',
  'reliquaryObtainCounts',
  'reliquaryAccountFinds',
  'reliquaryPageCompletion',
  'reliquaryCatalogCompletion',
  'reliquaryCuratorRank',
  'reliquaryPageClearCount',
  'reliquaryRarity',
] as const satisfies readonly (keyof IWorldReliquary)[];
type _ExhaustReliquary = AssertNever<
  Exclude<keyof IWorldReliquary, (typeof FACET_RELIQUARY)[number]>
>;

const FACET_ACTION_BAR = [
  'actionBarReadOnly',
  'saveActionBarLayout',
  'takeActionBarLayoutRestore',
] as const satisfies readonly (keyof IWorldActionBar)[];
type _ExhaustActionBar = AssertNever<
  Exclude<keyof IWorldActionBar, (typeof FACET_ACTION_BAR)[number]>
>;

const FACET_FARMING = [
  'farmPatches',
  'myFarmPlots',
  'plantCrop',
  'harvestCrop',
  'convertHusks',
  'farmNowMs',
  'placeFeast',
  'consumeFeast',
] as const satisfies readonly (keyof IWorldFarming)[];
type _ExhaustFarming = AssertNever<Exclude<keyof IWorldFarming, (typeof FACET_FARMING)[number]>>;

const FACET_TRANSPORT = ['ferryView'] as const satisfies readonly (keyof IWorldTransport)[];
type _ExhaustTransport = AssertNever<
  Exclude<keyof IWorldTransport, (typeof FACET_TRANSPORT)[number]>
>;

const FACET_WORLD_PVP = [
  'worldPvpInfo',
  'setWorldPvpFlag',
  'skullBagAction',
  'hillInfo',
] as const satisfies readonly (keyof IWorldWorldPvp)[];
type _ExhaustWorldPvp = AssertNever<
  Exclude<keyof IWorldWorldPvp, (typeof FACET_WORLD_PVP)[number]>
>;

const FACET_SEATING = ['sitOnSeat'] as const satisfies readonly (keyof IWorldSeating)[];
const FACET_SEASONAL = [
  'activeSeasonalEvent',
  'trickOrTreatedToday',
  'hauntedPumpkinsFound',
  'trickOrTreat',
] as const satisfies readonly (keyof IWorldSeasonal)[];
type _ExhaustSeasonal = AssertNever<Exclude<keyof IWorldSeasonal, (typeof FACET_SEASONAL)[number]>>;
type _ExhaustSeating = AssertNever<Exclude<keyof IWorldSeating, (typeof FACET_SEATING)[number]>>;

// The facet partition, keyed by facet for legible failure messages.
const FACET_MEMBER_ARRAYS: Readonly<Record<string, readonly string[]>> = {
  entityRoster: FACET_ENTITY_ROSTER,
  combat: FACET_COMBAT,
  targeting: FACET_TARGETING,
  interaction: FACET_INTERACTION,
  loot: FACET_LOOT,
  inventory: FACET_INVENTORY,
  cosmetics: FACET_COSMETICS,
  quests: FACET_QUESTS,
  progressionXp: FACET_PROGRESSION_XP,
  talents: FACET_TALENTS,
  pet: FACET_PET,
  party: FACET_PARTY,
  trade: FACET_TRADE,
  chat: FACET_CHAT,
  duelArena: FACET_DUEL_ARENA,
  battleground: FACET_BATTLEGROUND,
  cardMinigame: FACET_CARD_MINIGAME,
  socialGraph: FACET_SOCIAL_GRAPH,
  market: FACET_MARKET,
  mail: FACET_MAIL,
  bank: FACET_BANK,
  guildBank: FACET_GUILD_BANK,
  dungeons: FACET_DUNGEONS,
  delves: FACET_DELVES,
  dailyRewards: FACET_DAILY_REWARDS,
  telemetry: FACET_TELEMETRY,
  professions: FACET_PROFESSIONS,
  mounts: FACET_MOUNTS,
  vehicles: FACET_VEHICLES,
  buddies: FACET_BUDDIES,
  dungeonFinder: FACET_DUNGEON_FINDER,
  deeds: FACET_DEEDS,
  reliquary: FACET_RELIQUARY,
  actionBar: FACET_ACTION_BAR,
  farming: FACET_FARMING,
  lanceTrial: FACET_LANCE_TRIAL,
  transport: FACET_TRANSPORT,
  worldPvp: FACET_WORLD_PVP,
  seating: FACET_SEATING,
  seasonal: FACET_SEASONAL,
};

describe('W1: aggregate IWorld member set equals the disjoint union of the facets', () => {
  it('pins the facet count', () => {
    // +1 battleground facet (Thornhollow Fields) on the release line; +1
    // Reliquary facet on the release line; +1 farming facet on this branch:
    // 34 total. (The v0.38.0 sync hit the silent-count trap here: both sides
    // moved 32 to 33 independently and git kept a single 33.) The release's
    // own count: +1 Reliquary facet, 33 total; -1 for the New Eastbrook
    // program's Vale Cup retirement, 32 total. The v0.41.0 sync carries both
    // arms (farming in, vale_cup out): 33 total, measured as the facet files
    // on disk minus appearance.ts (the sweep below).
    // 34 at the release/v0.43.0 merge: the release's 33 plus this branch's
    // vehicles facet.
    // 35 at the second release/v0.44.0 base merge: plus the release's world_pvp.ts.
    // 36 at the fourth release/v0.44.0 base merge: plus the release's transport.ts.
    // 37 with the Mirefen world-boss branch's lance_trial.ts.
    // Buddy collection contributes IWorldBuddies.
    // 37 on feature/walkable-tavern-aaa: plus seating.ts (sit on furniture); 39 merged
    // into the v0.45.0 integration (its 38 plus seating.ts).
    // 40 with feature/halloween-event's seasonal.ts.
    expect(Object.keys(FACET_MEMBER_ARRAYS).length).toBe(40);
  });

  it('every facet FILE on disk is a FACET_MEMBER_ARRAYS key (none can go silently unpartitioned)', () => {
    // Adopted at the farming absorb (the 11b QA parity reviewer): this pin
    // self-checks only its own pinned list, so a facet file existing on disk
    // but absent from the partition was invisible (the farming facet rode the
    // ledger's predicted-counts row, not a red). The directory IS the truth:
    // every src/world_api/*.ts module except the barrel-adjacent validator
    // module appearance.ts (no IWorld facet by design: it exports the shared
    // wire-bounds validator, not members both worlds implement; its own
    // header says so) must be a key here, keyed by its basename. The walk is
    // the SHARED RECURSIVE walker (tests/CLAUDE.md scan-guard rule): a facet
    // moved into a subdirectory keeps its path prefix here and reds the
    // equality loudly instead of leaving both sides of it.
    const facetFiles = tsFilesUnder(fileURLToPath(new URL('../src/world_api', import.meta.url)))
      .map((f) => f.file.replace(/\.ts$/, ''))
      .filter((f) => f !== 'appearance')
      .sort();
    // Keys are camelCase, files snake_case; the conversion is mechanical.
    const keys = Object.keys(FACET_MEMBER_ARRAYS)
      .map((k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`))
      .sort();
    expect(keys).toEqual(facetFiles);
    // Floor: the sweep walked a real directory, not an empty one. (34 until
    // the Vale Cup facet retired with release/v0.41.0.)
    expect(facetFiles.length).toBeGreaterThanOrEqual(33);
  });

  it('scans only through the shared walkers (self-audit)', () => {
    expectScansOnlyThroughSharedWalkers(import.meta.url, ['ts_files_under']);
  });

  it('every facet interface is on the IWorld barrel extends list (and nothing else is)', () => {
    // The 11d parity review's second gap: file -> key -> array -> union was
    // pinned end to end, but nothing proved facet -> the barrel's `extends`
    // list, and a facet missing there leaves IWorld without its members while
    // every other pin stays green. Textual read of the one declaration; the
    // expected set derives mechanically from the partition keys.
    const barrel = readFileSync(
      fileURLToPath(new URL('../src/world_api.ts', import.meta.url)),
      'utf8',
    );
    const decl = barrel.match(/export interface IWorld\s+extends\s+([\s\S]*?)\{\}/);
    expect(decl, 'the IWorld extends declaration was not found').toBeTruthy();
    const extendsList = [...(decl as RegExpMatchArray)[1].matchAll(/IWorld[A-Za-z0-9]+/g)]
      .map((m) => m[0])
      .sort();
    const expected = Object.keys(FACET_MEMBER_ARRAYS)
      .map((k) => `IWorld${k[0].toUpperCase()}${k.slice(1)}`)
      .sort();
    expect(extendsList).toEqual(expected);
  });

  it('each facet array is non-empty and internally duplicate-free', () => {
    for (const [name, arr] of Object.entries(FACET_MEMBER_ARRAYS)) {
      expect(arr.length, `facet ${name} is empty`).toBeGreaterThan(0);
      expect(new Set(arr).size, `facet ${name} has a duplicate member`).toBe(arr.length);
    }
  });

  it('the facet arrays are pairwise disjoint (no member filed in two facets)', () => {
    const entries = Object.entries(FACET_MEMBER_ARRAYS);
    const overlaps: string[] = [];
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [aName, a] = entries[i];
        const [bName, b] = entries[j];
        const bSet = new Set(b);
        for (const member of a) {
          if (bSet.has(member)) overlaps.push(`${member}: in both ${aName} and ${bName}`);
        }
      }
    }
    expect(overlaps, `members filed in more than one facet:\n${overlaps.join('\n')}`).toEqual([]);
  });

  it('the facet union equals the pinned IWORLD_MEMBERS set', () => {
    const union = Object.values(FACET_MEMBER_ARRAYS).flatMap((arr) => [...arr]);
    // Mirrors the IWORLD_MEMBERS.length pin above; this pin and the one above
    // must always agree.
    // The integration includes the five-dungeon rework, six buddy methods and
    // the dungeon objectives tracker's dungeonRun (one data member); the tavern
    // adds resting (data) and sitOnSeat (the seating facet's method).
    // Plus Lantern Hall's guildContracts and buyGuildCosmetic, the riding
    // ranks method (PR 4390) and unappliedDungeonDifficulty (PR 4625), and the
    // roguelike descent's two data members and three methods.
    expect(union.length, 'union size before dedup (catches a duplicated member)').toBe(482);
    expect(new Set(union).size, 'union size after dedup (catches a duplicated member)').toBe(482);
    const sortedUnion = [...union].sort();
    const pinned = IWORLD_MEMBERS.map((m) => m.name).sort();
    expect(sortedUnion).toEqual(pinned);
  });
});

describe('world_api/chat overhead-emote id set stays exhaustive vs sim/types', () => {
  // world_api/chat.ts derives its runtime id set from its own OVERHEAD_EMOTES list
  // rather than value-importing sim/types' OVERHEAD_EMOTE_IDS (the IWorld seam pulls
  // sim/ for TYPES only). `satisfies` proves every listed id is a VALID OverheadEmoteId
  // but NOT that the list is COMPLETE, so absent this guard a new emote added to
  // OVERHEAD_EMOTE_IDS but not to OVERHEAD_EMOTES would silently fall out of
  // isOverheadEmoteId. Pin the two as equal sets so any drift reddens here.
  const localIds = OVERHEAD_EMOTES.map((e) => e.id);

  it('the local OVERHEAD_EMOTES id set equals sim/types OVERHEAD_EMOTE_IDS', () => {
    expect([...localIds].sort()).toEqual([...OVERHEAD_EMOTE_IDS].sort());
  });

  it('OVERHEAD_EMOTES carries no duplicate id', () => {
    expect(new Set(localIds).size).toBe(localIds.length);
  });

  it('isOverheadEmoteId accepts every source id and rejects non-ids', () => {
    for (const id of OVERHEAD_EMOTE_IDS) expect(isOverheadEmoteId(id)).toBe(true);
    expect(isOverheadEmoteId('not-an-emote')).toBe(false);
    expect(isOverheadEmoteId(42)).toBe(false);
    expect(isOverheadEmoteId(undefined)).toBe(false);
  });
});
