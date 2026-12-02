// Locked-out helpers: a player who already holds the lockout a claimed run
// would stamp (a heroic daily, the Nythraxis daily, a Crucible room's weekly)
// may still enter and fight, as a HELPER. A helper rolls on no ITEM: no
// need/greed or master-loot candidacy and no shared or passed-on item slot on
// the corpse (FFA included). Helping SOMEONE pays the rest: when at least one
// loot-eligible player is in the kill, a helper takes a share of the gold, may
// be traded a bind-on-pickup drop by an eligible winner, rolls for the boss
// pet, and counts the kill toward the helper title chain. A kill made by
// helpers alone pays none of that (no gold, no pet, no helper credit), so a
// fully locked group cannot disband, re-form a fresh claim and farm the same
// boss on repeat. Personal quest items and ordinary kill credit (XP, quest
// progress) are untouched either way.
//
// The item budget follows the players who CAN roll, not the ones present. A
// lockout boss's shared item slots scale by min(1, eligible / suggestedPlayers):
// a 10-player raid with 6 eligible and 4 helpers drops 60% of a full clear's
// items, exactly as a raid of 6 fresh players would. Counting eligible players
// (rather than subtracting helpers) means kicking the helpers before the pull
// can never raise the ratio. The fractional slot is a chance, so the expected
// drop count is exact. When no helper is present a boss still drops at least
// one item, so a small fresh group is not left empty-handed; with helpers
// present the floor is off, so a carried alt earns exactly its per-player
// share. Gold is shared by everyone present, so a boss's gold scales by the
// whole headcount (helpers included) over the room size. A lockout-claim mob
// killed by helpers alone drops neither shared items nor gold, trash included.
//
// Pure leaf: no SimContext and no clock (the caller passes `nowMs`). The only
// rng draws happen when a shared item slot is actually thinned, so a
// full-strength kill draws the same stream it always did.

import { DUNGEONS, MOBS } from '../data';
import { heroicLockoutId, isRaidRoom } from '../raid_rooms';
import type { Rng } from '../rng';
import type { DungeonDifficulty, LootSlot } from '../types';

/** The log line a locked player reads on walking into a lockout claim (the
 *  client localizes it through src/ui/sim_i18n.ts localizeSimText). */
export const HELPER_ENTRY_TEXT =
  "You already hold this run's loot lockout: you can help and share the gold, but you will not roll on items.";

/** The two fields of a claimed instance that decide its lockout. */
export interface LockoutClaim {
  readonly dungeonId: string;
  readonly difficulty: DungeonDifficulty;
}

/** The lockout id a kill in this claim stamps, or null for a run that stamps
 *  none (a normal-difficulty five-player dungeon). Heroic claims lock under
 *  `<dungeon>:heroic`; the raid rooms' normal claims under the bare id. */
export function claimLockoutId(claim: LockoutClaim): string | null {
  if (claim.difficulty === 'heroic') return heroicLockoutId(claim.dungeonId);
  return isRaidRoom(claim.dungeonId) ? claim.dungeonId : null;
}

/** Does this character already hold the claim's lockout at `nowMs`? Read only:
 *  an expired entry stays in the map (a past expiry reads as unlocked) until
 *  the next kill restamps it or the save drops it. */
export function holdsClaimLockout(
  raidLockouts: ReadonlyMap<string, number>,
  claim: LockoutClaim | null,
  nowMs: number,
): boolean {
  if (!claim) return false;
  const lockId = claimLockoutId(claim);
  if (lockId === null) return false;
  return (raidLockouts.get(lockId) ?? 0) > nowMs;
}

/** Split a kill's participants into loot-eligible players and helpers. Order
 *  is preserved in both halves. Outside a lockout claim nobody is a helper. */
export function splitLootHelpers<T extends { readonly raidLockouts: ReadonlyMap<string, number> }>(
  participants: readonly T[],
  claim: LockoutClaim | null,
  nowMs: number,
): { eligible: T[]; helpers: T[] } {
  const eligible: T[] = [];
  const helpers: T[] = [];
  for (const p of participants) {
    if (holdsClaimLockout(p.raidLockouts, claim, nowMs)) helpers.push(p);
    else eligible.push(p);
  }
  return { eligible, helpers };
}

/** Was `pid` a locked-out helper at this corpse's kill? Read from the
 *  kill-time snapshot, never the live lockout map (the kill itself stamps
 *  every participant, first-timers included). */
export function isLootHelperOf(
  mob: { readonly lootHelperIds?: readonly number[] },
  pid: number,
): boolean {
  return mob.lootHelperIds?.includes(pid) === true;
}

/** A claimed instance as the corpse gate reads it. */
export interface ClaimedLockoutSlot extends LockoutClaim {
  readonly partyKey: string | null;
  readonly mobIds: readonly number[];
}

/** Is `pid` barred from this corpse's shared and passed-on ITEM slots (gold is
 *  not gated here)? A kill-time
 *  helper always is. So is anyone who holds the corpse's claim lockout now
 *  without being on its kill-time loot roster: a locked player who joined
 *  after the kill (the open door lets them in as a helper) must not pick up
 *  leftovers a fresh player would have rights to. Kill-time eligible players
 *  stay on the roster, so the lockout this very kill stamps never bars them. */
export function isCorpseLootBarred(
  mob: {
    readonly id: number;
    readonly lootHelperIds?: readonly number[];
    readonly lootRecipientIds?: readonly number[];
  },
  pid: number,
  raidLockouts: ReadonlyMap<string, number> | undefined,
  instances: readonly ClaimedLockoutSlot[],
  nowMs: number,
): boolean {
  if (isLootHelperOf(mob, pid)) return true;
  if (!raidLockouts || mob.lootRecipientIds?.includes(pid)) return false;
  const claim = instances.find((i) => i.partyKey !== null && i.mobIds.includes(mob.id)) ?? null;
  return holdsClaimLockout(raidLockouts, claim, nowMs);
}

/** A boss (or a named mid-boss carrying boss loot) whose drops scale. Trash
 *  keeps its table: only the boss budget follows headcount. */
export function isHelperScaledBoss(templateId: string): boolean {
  const t = MOBS[templateId];
  return t?.boss === true || t?.bossCorpseHold === true;
}

/** A kill whose roster is all helpers: nobody in it can still loot the run,
 *  so it pays the helpers no gold, no pet roll and no helper-title credit. */
export function isHelperOnlyKill(eligibleCount: number, helperCount: number): boolean {
  return eligibleCount === 0 && helperCount > 0;
}

/** The share of a full clear a headcount earns: players over the room's
 *  suggested size, capped at 1. */
export function helperLootRatio(count: number, suggestedPlayers: number): number {
  if (suggestedPlayers <= 0) return 1;
  return Math.min(1, Math.max(0, count) / suggestedPlayers);
}

/** How one kill's corpse is scaled; null means paid in full. */
export interface HelperLootScale {
  /** Share of the shared item slots kept: eligible players over room size. */
  readonly itemRatio: number;
  /** Share of the copper kept: everyone present over room size. */
  readonly copperRatio: number;
  /** Keep at least one shared item (only when no helper is present). */
  readonly minimumOne: boolean;
}

/** The scale for a kill in a lockout claim, or null when the corpse pays in
 *  full. A boss's items follow the eligible headcount and its gold the whole
 *  headcount; any other mob pays in full. A kill by helpers alone (no
 *  loot-eligible player at all) strips every shared item and all the gold,
 *  boss or trash: helping pays only when someone is being helped. */
export function helperLootScaleFor(
  claim: LockoutClaim | null,
  templateId: string,
  eligibleCount: number,
  helperCount: number,
): HelperLootScale | null {
  if (!claim || claimLockoutId(claim) === null) return null;
  const minimumOne = helperCount === 0;
  if (isHelperOnlyKill(eligibleCount, helperCount)) {
    return { itemRatio: 0, copperRatio: 0, minimumOne };
  }
  if (!isHelperScaledBoss(templateId)) return null;
  const suggested = DUNGEONS[claim.dungeonId]?.suggestedPlayers ?? 0;
  const itemRatio = helperLootRatio(eligibleCount, suggested);
  const copperRatio = helperLootRatio(eligibleCount + helperCount, suggested);
  if (itemRatio >= 1 && copperRatio >= 1) return null;
  return { itemRatio, copperRatio, minimumOne };
}

/** Scale a rolled corpse: personal slots (quest items) are always kept; the
 *  shared item slots keep floor(n * itemRatio) plus one more with the
 *  fractional chance, the dropped ones picked at random; copper scales by
 *  copperRatio (floored). Draws rng only when a shared slot is thinned. */
export function scaleHelperLoot(
  rng: Rng,
  items: readonly LootSlot[],
  copper: number,
  scale: HelperLootScale,
): { items: LootSlot[]; copper: number } {
  const shared = items.filter((slot) => slot.personalFor === undefined);
  const scaledCopper = Math.floor(copper * scale.copperRatio);
  if (shared.length === 0 || scale.itemRatio >= 1) {
    return { items: [...items], copper: scaledCopper };
  }
  let keep = 0;
  if (scale.itemRatio > 0) {
    const exact = shared.length * scale.itemRatio;
    keep = Math.floor(exact);
    const fraction = exact - keep;
    if (fraction > 0 && rng.chance(fraction)) keep++;
    if (scale.minimumOne && keep === 0) keep = 1;
  }
  const kept = keep === 0 ? [] : [...shared];
  while (kept.length > keep) kept.splice(rng.int(0, kept.length - 1), 1);
  const keptSet = new Set(kept);
  return {
    items: items.filter((slot) => slot.personalFor !== undefined || keptSet.has(slot)),
    copper: scaledCopper,
  };
}
