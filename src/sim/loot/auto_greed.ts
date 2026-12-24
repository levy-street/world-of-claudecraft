// Auto-greed: a party/raid loot setting where every drop that would open a
// need/greed roll, up to a leader-chosen quality, is rolled Greed for every
// eligible member at once instead of prompting them. The roll itself (numbers,
// ties, the full-bags hold) stays in loot_roll.ts; this module owns the setting:
// the quality rule, the leader-only setter, and the lines that announce it.
//
// Poor and common drops never reach a roll (they rotate round-robin), so the
// setting starts at uncommon. Master loot is asked first by awardSharedLootItem,
// so a drop at or above its threshold is still assigned by the master looter.

import { meetsMasterThreshold, QUALITY_RANK } from '../loot_master';
import type { Party } from '../sim';
import type { SimContext } from '../sim_context';
import type { AutoGreedQuality, ItemDef } from '../types';

const AUTO_GREED_QUALITIES: ReadonlySet<unknown> = new Set<AutoGreedQuality>([
  'uncommon',
  'rare',
  'epic',
  'legendary',
]);

/** Whether a client-supplied value is a legal setting (null turns it off). */
export function isAutoGreedSetting(value: unknown): value is AutoGreedQuality | null {
  return value === null || AUTO_GREED_QUALITIES.has(value);
}

/** Whether a drop of `quality` is rolled Greed automatically under `setting`. */
export function autoGreedCovers(
  setting: AutoGreedQuality | null | undefined,
  quality: ItemDef['quality'] | undefined,
): boolean {
  return !!setting && QUALITY_RANK[quality ?? 'common'] <= QUALITY_RANK[setting];
}

/** Whether this drop skips its prompts. Beyond the quality rule, two cases still
 *  prompt: a drop Master Loot owns that reached a roll anyway (its looter is
 *  logging out), and a roll with a candidate outside `party`, which happens when
 *  the tapper changed groups between the kill and the loot: that player never
 *  agreed to, or heard of, this party's setting. */
export function autoGreedApplies(
  party: Party | null,
  quality: ItemDef['quality'] | undefined,
  candidates: readonly number[],
): boolean {
  if (!party || !autoGreedCovers(party.lootStrategies.autoGreed, quality)) return false;
  const { master } = party.lootStrategies;
  if (master.enabled && meetsMasterThreshold(quality, master.threshold)) return false;
  return candidates.every((pid) => party.members.includes(pid));
}

/** Tells each of `pids` that auto-greed is on, or nothing while it is off: the
 *  companion of the Loot Settings summary a joiner or a converted group gets. */
export function announceAutoGreed(
  ctx: SimContext,
  setting: AutoGreedQuality | null,
  pids: readonly number[],
): void {
  if (!setting) return;
  for (const pid of pids)
    ctx.emit({
      type: 'log',
      text: `Auto-greed is on. Quality: up to ${setting}.`,
      color: '#aaf',
      pid,
    });
}

/** Leader-only switch. Applies to drops looted from now on: a roll that is
 *  already open keeps its prompts. The setting belongs to the party, so it
 *  survives a leadership change and a party/raid conversion. */
export function setPartyAutoGreed(
  ctx: SimContext,
  setting: AutoGreedQuality | null,
  pid?: number,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const party = ctx.partyOf(r.meta.entityId);
  if (!party) return;
  if (party.leader !== r.meta.entityId) {
    ctx.error(r.e.id, 'Only the party leader can change the loot method.');
    return;
  }
  if (party.lootStrategies.autoGreed === setting) return;
  party.lootStrategies.autoGreed = setting;
  announceAutoGreed(ctx, setting, party.members);
  if (setting) return;
  for (const member of party.members)
    ctx.emit({ type: 'log', text: 'Auto-greed is off.', color: '#aaf', pid: member });
}
