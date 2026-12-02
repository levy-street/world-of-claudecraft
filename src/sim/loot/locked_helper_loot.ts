// Locked-out helpers: a player who already holds the lockout a claimed run
// would stamp (a heroic daily, the Nythraxis daily, a Crucible room's weekly)
// may still enter and fight, as a HELPER. A helper rolls on no ITEM: no
// need/greed or master-loot candidacy and no shared or passed-on item slot on
// the corpse (FFA included), though an eligible winner may trade them a
// bind-on-pickup drop. Helping SOMEONE through the run's lockout-stamping
// kill (the claim's final boss) pays the rest: when at least one loot-eligible
// player is in that kill, a helper takes a share of its gold, rolls for its
// pet, and counts it toward the helper title chain. Every other kill pays a
// helper nothing, and a kill made by helpers alone pays nobody. The stamping
// kill locks every eligible player in it, so helper pay is capped at one
// paying run per eligible player per reset: neither a re-formed all-helper
// group nor one fresh player resetting before the final boss can farm it.
// Personal quest items and ordinary kill credit (XP, quest progress) are
// untouched either way.
//
// A player whose lockout THIS claim's own final-boss kill stamped is not a
// helper in it: trash or a straggling add that dies after the final boss
// still pays the group that walked in fresh (splitLootHelpers'
// earnedLockoutHere).
//
// Only helpers thin the loot, never a small group. A lockout boss killed with
// no helper pays its full table whatever the group size. With helpers present
// its shared item slots scale by eligible / (eligible + helpers): 6 eligible
// and 4 helpers keep 60% of the items, 4 locked players taking 40% off. The
// kept count is integer math: floor(n * eligible / present), plus one more
// with the remainder's chance, so the expected drop count is exact and a share
// that divides evenly draws nothing. There is no one-item floor, so a carried
// alt earns exactly its share. Gold is not thinned. A lockout-claim mob killed
// by helpers alone drops neither shared items nor gold, trash included.
//
// Pure leaf: no SimContext and no clock (the caller passes `nowMs`). The only
// rng draws happen when a shared item slot is actually thinned, so a
// full-strength kill draws the same stream it always did.

import { HEROIC_DUNGEON_TUNING } from '../content/dungeon_difficulty';
import { MOBS } from '../data';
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
 *  is preserved in both halves. Outside a lockout claim nobody is a helper,
 *  and neither is anyone `earnedLockoutHere` names: a player whose lockout
 *  this claim's own final-boss kill stamped still loots the rest of the run. */
export function splitLootHelpers<T extends { readonly raidLockouts: ReadonlyMap<string, number> }>(
  participants: readonly T[],
  claim: LockoutClaim | null,
  nowMs: number,
  earnedLockoutHere?: (participant: T) => boolean,
): { eligible: T[]; helpers: T[] } {
  const eligible: T[] = [];
  const helpers: T[] = [];
  for (const p of participants) {
    const helper =
      holdsClaimLockout(p.raidLockouts, claim, nowMs) && !(earnedLockoutHere?.(p) ?? false);
    if (helper) helpers.push(p);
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
  /** Durable keys of the players this claim's final-boss kill first locked
   *  (instances/dungeons recordClearedRaidParticipant). */
  readonly raidReturnKeys?: ReadonlySet<string>;
}

/** Is `pid` barred from this corpse's shared and passed-on ITEM slots (gold is
 *  not gated here)? A kill-time helper always is. So is anyone who holds the
 *  corpse's claim lockout now without being on its kill-time loot roster: a
 *  locked player who joined after the kill (the open door lets them in as a
 *  helper) must not pick up leftovers a fresh player would have rights to.
 *  Kill-time eligible players stay on the roster, so the lockout this very
 *  kill stamps never bars them; `memberKey` (the durable character key,
 *  instances/raid_return durableMemberKey) keeps that true across a relog
 *  that mints a new entity id, for anyone this claim's own kill locked. */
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
  memberKey?: string,
): boolean {
  if (isLootHelperOf(mob, pid)) return true;
  if (!raidLockouts || mob.lootRecipientIds?.includes(pid)) return false;
  const claim = instances.find((i) => i.partyKey !== null && i.mobIds.includes(mob.id)) ?? null;
  if (memberKey !== undefined && claim?.raidReturnKeys?.has(memberKey)) return false;
  return holdsClaimLockout(raidLockouts, claim, nowMs);
}

/** A boss (or a named mid-boss carrying boss loot) whose items scale with the
 *  helper share. Trash keeps its table. */
export function isHelperScaledBoss(templateId: string): boolean {
  const t = MOBS[templateId];
  return t?.boss === true || t?.bossCorpseHold === true;
}

/** A kill whose roster is all helpers: nobody in it can still loot the run,
 *  so it pays the helpers no gold, no pet roll and no helper-title credit. */
export function isHelperOnlyKill(eligibleCount: number, helperCount: number): boolean {
  return eligibleCount === 0 && helperCount > 0;
}

/** The kill that stamps the claim's lockout: its final boss (the one
 *  awardHeroicMarks and the Nythraxis lock key on). Heroic five-mans stamp
 *  only there, so it is the one kill a fresh player cannot repeat by
 *  resetting before it. */
export function isLockoutStampingKill(claim: LockoutClaim | null, templateId: string): boolean {
  if (!claim || claimLockoutId(claim) === null) return false;
  return HEROIC_DUNGEON_TUNING[claim.dungeonId]?.finalBossId === templateId;
}

/** Do this kill's helpers take their pay (a gold share, the pet roll, helper
 *  title credit)? Only on the lockout-stamping kill, and only while at least
 *  one loot-eligible player is in it. */
export function isHelperPaidKill(
  claim: LockoutClaim | null,
  templateId: string,
  eligibleCount: number,
  helperCount: number,
): boolean {
  return eligibleCount > 0 && helperCount > 0 && isLockoutStampingKill(claim, templateId);
}

/** How one kill's corpse is scaled; null means paid in full. The kept share
 *  of the shared item slots is eligible / present; a kill with no eligible
 *  player keeps no shared item and no gold. */
export interface HelperLootScale {
  /** Loot-eligible players in the kill. */
  readonly eligible: number;
  /** Everyone in the kill, helpers included. */
  readonly present: number;
}

/** The scale for a kill in a lockout claim, or null when the corpse pays in
 *  full. A kill with no helper always pays in full, whatever the group size. A
 *  boss killed with helpers keeps the eligible share of its items and all its
 *  gold; any other mob pays in full. A kill by helpers alone (no loot-eligible
 *  player at all) strips every shared item and all the gold, boss or trash:
 *  helping pays only when someone is being helped. */
export function helperLootScaleFor(
  claim: LockoutClaim | null,
  templateId: string,
  eligibleCount: number,
  helperCount: number,
): HelperLootScale | null {
  if (!claim || claimLockoutId(claim) === null || helperCount <= 0) return null;
  const present = Math.max(0, eligibleCount) + helperCount;
  if (isHelperOnlyKill(eligibleCount, helperCount)) return { eligible: 0, present };
  if (!isHelperScaledBoss(templateId)) return null;
  return { eligible: eligibleCount, present };
}

/** Scale a rolled corpse: personal slots (quest items) are always kept; the
 *  shared item slots keep floor(n * eligible / present) plus one more with the
 *  remainder's chance, the dropped ones picked at random; copper is kept
 *  whole, or dropped entirely when no eligible player is in the kill. Integer
 *  math, so it draws rng only when a shared slot is actually thinned. */
export function scaleHelperLoot(
  rng: Rng,
  items: readonly LootSlot[],
  copper: number,
  scale: HelperLootScale,
): { items: LootSlot[]; copper: number } {
  const shared = items.filter((slot) => slot.personalFor === undefined);
  const scaledCopper = scale.eligible > 0 ? copper : 0;
  if (shared.length === 0 || scale.eligible >= scale.present) {
    return { items: [...items], copper: scaledCopper };
  }
  const weighted = shared.length * Math.max(0, scale.eligible);
  let keep = Math.floor(weighted / scale.present);
  const remainder = weighted % scale.present;
  if (remainder > 0 && rng.chance(remainder / scale.present)) keep++;
  const kept = keep === 0 ? [] : [...shared];
  while (kept.length > keep) kept.splice(rng.int(0, kept.length - 1), 1);
  const keptSet = new Set(kept);
  return {
    items: items.filter((slot) => slot.personalFor !== undefined || keptSet.has(slot)),
    copper: scaledCopper,
  };
}
