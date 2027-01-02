import type { CharacterState } from '../character_state';
import { QUESTS } from '../data';
import { restoreBandProgress } from '../rift/band_quests';
import type { PlayerMeta } from '../sim';
import { sanitizeCreditedObjects } from './interact_object_credit';
import { savedQuestLog } from './quest_log_persist';
import { migrateRestoredQuestProgress } from './quest_progress_migration';

/** Detached quest progress for transactional character snapshots. */
export function savedQuestProgress(
  meta: Pick<PlayerMeta, 'questLog' | 'questsDone' | 'highestBandRank' | 'bandRecoveryReady'>,
): Pick<CharacterState, 'questLog' | 'questsDone' | 'highestBandRank' | 'bandRecoveryReady'> {
  return {
    questLog: savedQuestLog(meta),
    questsDone: [...meta.questsDone],
    ...(meta.highestBandRank && { highestBandRank: meta.highestBandRank }),
    ...(meta.bandRecoveryReady && { bandRecoveryReady: meta.bandRecoveryReady }),
  };
}

/** Returns whether changed quest objectives need an inventory resync. */
export function restoreQuestProgress(meta: PlayerMeta, s: CharacterState): boolean {
  let questRevReset = false;
  for (const q of s.questLog) {
    // Prune unknown quest ids at load (normalize on load, never crash): a save
    // mid a since-deleted quest (e.g. the retirement of
    // q_archetype_acceptance / q_prof_make_amends) must not leave a live
    // questLog entry whose id is absent from QUESTS, or the next quest-touching
    // tick op dereferences QUESTS[qp.questId].objectives and TypeErrors inside
    // the server tick (quest_credit.ts + interactNpcForQuests). questsDone is
    // membership-only (never dereferenced), so it is preserved as history below.
    // Untrusted JSONB: normalize on load. Absent on any save written before
    // the per-object interact ledger existed, which grants that player their
    // remaining interacts rather than dead-ending a part-way-done quest.
    const creditedObjects = sanitizeCreditedObjects(q.creditedObjects);
    if (q.state !== 'done' && QUESTS[q.questId]) {
      // migrateRestoredQuestProgress resets an in-flight run whose QuestDef.rev
      // moved under it (the objective rework migration); a reset drops the
      // per-run scratch (burnedObjects, creditedObjects) with the counts. The
      // burnedObjects filter drops pre-stable-key rows (a legacy {id, at}
      // save) so they can never alias a live hut key.
      const restored = {
        questId: q.questId,
        counts: [...q.counts],
        state: q.state,
        ...(q.selection === undefined ? {} : { selection: q.selection }),
        ...(q.resolvedCounts === undefined ? {} : { resolvedCounts: [...q.resolvedCounts] }),
        ...(q.burnedObjects === undefined
          ? {}
          : {
              burnedObjects: q.burnedObjects
                .filter((b) => typeof b.key === 'string')
                .map((b) => ({ key: b.key, at: b.at })),
            }),
        ...(creditedObjects === undefined ? {} : { creditedObjects }),
        ...(q.rev === undefined ? {} : { rev: q.rev }),
      };
      const migrated = migrateRestoredQuestProgress(QUESTS[q.questId], restored);
      if (migrated !== restored) questRevReset = true;
      meta.questLog.set(q.questId, migrated);
    }
  }
  for (const q of s.questsDone) meta.questsDone.add(q);

  restoreBandProgress(meta, s);
  return questRevReset;
}
