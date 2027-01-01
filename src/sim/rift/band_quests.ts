// Band recipe unlocks and recovery. No ownership scan in the quest marker or
// cprof path. Recheck every store when granting items or accepting recovery.
import { bagPools, bagsFullError, canAddItem } from '../bags';
import type { CharacterState } from '../character_state';
import { playerHoldsQuestItem } from '../quests/quest_item_presence';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { RiftTier } from '../types';
import { isBandForgeQuest } from './band_forge_quests';
import {
  BAND_QUEST_IDS,
  BAND_RECOVERY_QUEST_IDS,
  type BandProgress,
  RIFT_CORE_IDS,
} from './band_quest_data';
import {
  nextRiftBandRank,
  RIFT_BAND_RANKS,
  RIFTFORGED_BAND_ITEM_ID,
  type RiftforgedBandState,
} from './riftforged_band';

export function heldRiftBand(meta: PlayerMeta): RiftforgedBandState | undefined {
  for (const slot of ['ring1', 'ring2'] as const) {
    if (meta.equipment[slot] === RIFTFORGED_BAND_ITEM_ID) {
      const state = meta.equipmentInstance[slot]?.riftBand;
      if (state) return state;
    }
  }
  for (const slots of [
    meta.inventory,
    meta.bank.inventory,
    meta.vault.special,
    meta.courier?.cargo ?? [],
  ]) {
    for (const slot of slots) {
      if (slot.itemId === RIFTFORGED_BAND_ITEM_ID && slot.count > 0 && slot.instance?.riftBand)
        return slot.instance.riftBand;
    }
  }
  return undefined;
}

export function restoreBandProgress(meta: PlayerMeta, saved: CharacterState): void {
  const held = heldRiftBand(meta);
  const rank = held?.rank ?? saved.highestBandRank;
  if (!rank || !RIFT_BAND_RANKS.includes(rank)) return;
  meta.highestBandRank = rank;
  if (!held) {
    meta.bandLost = true;
    if (saved.bandRecoveryReady === true && meta.questsDone.has(BAND_RECOVERY_QUEST_IDS[rank])) {
      meta.bandRecoveryReady = true;
    }
  }
  // Characters who already forged a band before Maelis offered quests retain
  // the rank and advance from there. Never mint an old Core on login.
  for (const step of RIFT_BAND_RANKS) {
    meta.questsDone.add(BAND_QUEST_IDS[step]);
    if (step === rank) break;
  }
}

export function recordBandForged(ctx: SimContext, meta: PlayerMeta, rank: RiftTier): void {
  meta.highestBandRank = rank;
  delete meta.bandLost;
  delete meta.bandRecoveryReady;
  // The part left the bags before the rank was recorded: credit the forge step now.
  ctx.onInventoryChangedForQuests(meta);
}

export function bandForgeRank(meta: PlayerMeta): RiftTier | undefined {
  if (!meta.highestBandRank) return meta.questsDone.has(BAND_QUEST_IDS.C) ? 'C' : undefined;
  return meta.bandLost && meta.bandRecoveryReady ? meta.highestBandRank : undefined;
}

export function canRankUpBand(meta: PlayerMeta, next: RiftTier): boolean {
  return (
    !!meta.highestBandRank &&
    !meta.bandLost &&
    nextRiftBandRank(meta.highestBandRank) === next &&
    meta.questsDone.has(BAND_QUEST_IDS[next])
  );
}

export function bandQuestAvailable(id: string, progress?: BandProgress): boolean {
  // A forge quest opens on its race quest alone (QuestDef.requiresQuest).
  if (!id.startsWith('q_band_') || isBandForgeQuest(id)) return true;
  const rank = progress?.highestBandRank;
  if (!rank) return id === BAND_QUEST_IDS.C;
  if (progress.bandLost) return !progress.bandRecoveryReady && id === BAND_RECOVERY_QUEST_IDS[rank];
  const next = nextRiftBandRank(rank);
  return !!next && id === BAND_QUEST_IDS[next];
}

export function bandQuestAllowed(ctx: SimContext, meta: PlayerMeta, id: string): boolean {
  if (!id.startsWith('q_band_') || isBandForgeQuest(id)) return true;
  return (
    bandQuestAvailable(id, meta) &&
    (!meta.bandLost || !playerHoldsQuestItem(ctx, meta, RIFTFORGED_BAND_ITEM_ID))
  );
}

// A player can lose a band after accepting the next trial. Honour that
// quest's win even during recovery. Forging still requires the actual ring.
export function bandTurnInAllowed(ctx: SimContext, meta: PlayerMeta, id: string): boolean {
  const next = meta.highestBandRank && nextRiftBandRank(meta.highestBandRank);
  if (meta.bandLost && next && id === BAND_QUEST_IDS[next]) return true;
  return bandQuestAllowed(ctx, meta, id);
}

/** Old race winners can have an unspent C Core in any recoverable store.
 * Their win still completes the quest. Only replace a missing copy. */
export function alreadyHasBandReward(
  ctx: SimContext,
  meta: PlayerMeta,
  id: string,
  itemId: string | undefined,
): boolean {
  return id.startsWith('q_band_') && !!itemId && playerHoldsQuestItem(ctx, meta, itemId);
}

export function recordBandRecovery(meta: PlayerMeta, id: string): void {
  if (meta.highestBandRank && id === BAND_RECOVERY_QUEST_IDS[meta.highestBandRank]) {
    meta.bandRecoveryReady = true;
    meta.wireRev++;
  }
}

/** At Maelis, replace only a Core that has been earned but not yet spent.
 * An upgrade Core remains owed after the player recovers a lost ring. */
export function reissueBandCore(ctx: SimContext, meta: PlayerMeta): void {
  const rank = meta.highestBandRank;
  const tier = meta.bandLost ? bandForgeRank(meta) : rank ? nextRiftBandRank(rank) : 'C';
  if (!tier || !meta.questsDone.has(BAND_QUEST_IDS[tier])) return;
  const itemId = RIFT_CORE_IDS[tier];
  if (playerHoldsQuestItem(ctx, meta, itemId)) return;
  if (!canAddItem(meta.inventory, bagPools(meta.bags), itemId, 1)) {
    bagsFullError(ctx, meta.entityId, itemId);
    return;
  }
  ctx.addItem(itemId, 1, meta.entityId);
  ctx.emit({
    type: 'log',
    text: 'You recover a quest item you were missing.',
    color: '#ff0',
    pid: meta.entityId,
  });
}
