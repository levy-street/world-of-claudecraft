// Anti-boost kill XP rule: a high-level group member inside an instance turns
// off kill experience for the whole group.
//
// THE RULE. When a mob dies inside an instance (a claimed dungeon or raid
// slot, any difficulty, or a delve run), look at the group members who share
// that kill (the death hub's `eligible` roster: every party member inside the
// same instance claim, plus anyone within normal kill range). If that roster
// has two or more players and its HIGHEST level is more than
// ANTI_BOOST_LEVEL_GAP levels above the mob (5 or more levels at the default
// gap of 4), the kill grants zero kill XP to every member. Otherwise kill XP
// is untouched (classic mobXpValue in ../types, the grey rule included).
//
// WHAT IT NEVER TOUCHES. Quest credit and quest-reward XP, loot, reputation,
// deed credit, Heroic marks and the open world. A player alone in an instance
// is boosting nobody, so a roster of one is exempt: that player keeps the
// classic level-difference XP (which is already zero for grey mobs).
//
// THE NOTICE. The first suppressed kill of a run tells each affected member
// once, as a personal system line (English here, re-localized client side by
// the sim_i18n matcher rule for this line). The latch is keyed to
// the run: a claim's slot record plus its exit portal id (every claim, even a
// same-tick Reset All reclaim, spawns a fresh exit entity), or the delve run
// record itself. It is a session-only WeakMap of
// presentation state: it gates one log line, never an outcome, and draws no
// rng, so the sim stays deterministic and multi-Sim isolated (each Sim owns
// its own slot and run objects). Same idiom as boss_kill_tally.ts
// countedByClaim (a slot-keyed WeakMap stamped with the claim's exitId); it
// lives here because sim.ts, which owns InstanceSlot, is at its monolith
// ceiling. A relog (new entity id) or a host restart can repeat the line once.

import type { InstanceSlot, PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { DelveRun, Entity } from '../types';

/** Kill XP stops when the group's highest member is MORE than this many levels
 *  above the mob. Modeled on WoW Forever's November 15 2026 hotfix (a group
 *  member 12 levels above a dungeon mob, on a level 60 cap, zeroes its kill XP
 *  for the whole group), scaled to our level 20 cap: 12 of 60 is a fifth of the
 *  level range and a fifth of 20 is 4, so a gap of MORE than 4 (5 or more
 *  levels) suppresses. */
export const ANTI_BOOST_LEVEL_GAP = 4;

/** The smallest roster the rule applies to: a solo player boosts nobody. */
export const ANTI_BOOST_MIN_GROUP = 2;

/** Pure predicate: does this roster's highest member zero the kill's XP?
 *  `memberLevels` is every player sharing the kill. */
export function antiBoostSuppressesKillXp(
  mobLevel: number,
  memberLevels: readonly number[],
): boolean {
  if (memberLevels.length < ANTI_BOOST_MIN_GROUP) return false;
  let highest = Number.NEGATIVE_INFINITY;
  for (const level of memberLevels) if (level > highest) highest = level;
  return highest - mobLevel > ANTI_BOOST_LEVEL_GAP;
}

interface NoticeLatch {
  stamp: number;
  notified: Set<number>;
}

const noticeLatches = new WeakMap<object, NoticeLatch>();

function latchFor(owner: object, stamp: number): NoticeLatch {
  const held = noticeLatches.get(owner);
  if (held && held.stamp === stamp) return held;
  const fresh: NoticeLatch = { stamp, notified: new Set() };
  noticeLatches.set(owner, fresh);
  return fresh;
}

/** Resolve the anti-boost rule for one mob death, and send the once-per-run
 *  notice when it suppresses. Returns true when every member's kill XP must be
 *  skipped. Outside an instance (no claim and no delve run) it never applies. */
export function resolveAntiBoostKill(
  ctx: SimContext,
  mob: Entity,
  eligible: readonly PlayerMeta[],
  claim: InstanceSlot | null,
  delveRun: DelveRun | null,
): boolean {
  if (claim === null && delveRun === null) return false;
  const levels: number[] = [];
  for (const member of eligible) {
    const body = ctx.entities.get(member.entityId);
    if (body) levels.push(body.level);
  }
  if (!antiBoostSuppressesKillXp(mob.level, levels)) return false;
  const latch =
    claim !== null ? latchFor(claim, claim.exitId ?? -1) : latchFor(delveRun as DelveRun, 0);
  // The level count is the smallest suppressing gap. The literal stays inline
  // so the S3 emit scanner (tests/localization_fixes.test.ts) can see it.
  const gap = ANTI_BOOST_LEVEL_GAP + 1;
  for (const member of eligible) {
    if (latch.notified.has(member.entityId)) continue;
    latch.notified.add(member.entityId);
    ctx.notice(
      member.entityId,
      `A group member is ${gap} or more levels above these enemies, so kills here give no experience.`,
    );
  }
  return true;
}
