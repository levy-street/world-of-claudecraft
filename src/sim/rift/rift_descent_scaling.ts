// How a Rift Descent (and the Daily Rift) is tuned. A Standard rift keeps the
// five-player rank tables (rift/ranks.ts): B, A and S are heroic group content.
// A Rift Descent is played solo or by a small party, so it ignores them:
//
//   stats   the enemies' base stats (no dungeon multipliers), like a delve's
//   level   the highest level in the party, at most MAX_LEVEL
//   rank    health and damage +10% (B), +25% (A), +40% (S); a solo S run is 20%
//           weaker than that (1.40 x 0.8 = +12%)
//   copper  half the descent copper, laddered by rank: C pays least, B 15% more,
//           A 30% more; S monsters 45% more, S floor clears at half (+40%)
//   party   each member past the first: +50% health and +10% damage
//   depth   +3% health and damage per floor below the first, and +5% per
//           former level step (one per 4 floors, one per 3 Endless floors),
//           as in a delve descent (descent_mob.ts)
//
// The awake affixes and the Endless climb still stack on top (rift/runs.ts).
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now.

import { DESCENT_TUNING } from '../content/delves/escalation';
import { DESCENT_LEVEL_STEP } from '../delves/descent_mob';
import { endlessLevelBonus } from '../endless_descent';
import type { SimContext } from '../sim_context';
import { type Entity, MAX_LEVEL, type RiftTier } from '../types';
import { type RiftRankTuning, riftRankForBaseLevel } from './ranks';
import { riftDescentDepth } from './rift_descent';
import type { RiftInstance } from './types';

export const RIFT_DESCENT_SCALING = {
  rankPct: { C: 0, B: 0.1, A: 0.25, S: 0.4 } as Readonly<Record<RiftTier, number>>,
  /** The rank bonus when one player runs it alone: S is 20% weaker than its party
   *  line (1.40 x 0.8 = 1.12), since S is otherwise a party's climb. */
  soloRankPct: { C: 0, B: 0.1, A: 0.25, S: 0.12 } as Readonly<Record<RiftTier, number>>,
  /** Monster copper per rank, on top of the descent's own copper multiplier.
   *  Monster copper does not otherwise depend on the rank, so the ladder sits here:
   *  C 0.5, B 15% above C, A 30% above C, S 45% above C. */
  mobCopperMult: { C: 0.5, B: 0.575, A: 0.65, S: 0.725 } as Readonly<Record<RiftTier, number>>,
  /** Banked floor copper per rank. It already scales with the rank's base level
   *  (C 20, B 22, A 25, S 28), so these land B at 15% and A at 30% above C
   *  (B 0.5 x 1.15 x 20/22, A 0.5 x 1.3 x 20/25) and keep S at half. */
  floorCopperMult: { C: 0.5, B: 0.5227, A: 0.52, S: 0.5 } as Readonly<Record<RiftTier, number>>,
  partyHealthPct: 0.5,
  partyDamagePct: 0.1,
};

/** The stat table a Rift Descent spawns with (every rank): the identity, so its
 *  enemies stand on their base stats, the footing delve enemies have. Even the C
 *  rank line (RIFT_NORMAL_TUNING) is a five-player dungeon's (x2.4 health, x3.7
 *  damage), far past what one player can carry. */
const BASE_TUNING: RiftRankTuning = {
  healthMultiplier: 1,
  damageMultiplier: 1,
  bossHealthMultiplier: 1,
  bossDamageMultiplier: 1,
  addDamageMultiplier: 1,
  armorMultiplier: 1,
  minMoveSpeed: 0,
};

export function riftDescentTuning(): RiftRankTuning {
  return BASE_TUNING;
}

/** The level a Rift Descent's enemies spawn at: the party's highest level. */
export function riftDescentLevel(ctx: SimContext, inst: RiftInstance, fallback: number): number {
  let level = 0;
  for (const id of inst.memberIds) {
    const e = ctx.entities.get(id);
    if (e && e.kind === 'player') level = Math.max(level, e.level);
  }
  return Math.max(1, Math.min(MAX_LEVEL, level > 0 ? level : fallback));
}

/** Health and damage multipliers for a Rift Descent spawn right now. */
export function riftDescentMults(inst: RiftInstance): { hp: number; dmg: number } {
  const rank = riftRankForBaseLevel(inst.baseLevel);
  const extra = Math.max(0, inst.memberIds.size - 1);
  const depth = riftDescentDepth(inst);
  const floorsBelow = Math.max(0, depth - 1);
  const steps =
    Math.floor(floorsBelow / DESCENT_TUNING.levelEvery) +
    (inst.endless ? endlessLevelBonus(inst.endless) : 0);
  const rankPct =
    extra === 0 ? RIFT_DESCENT_SCALING.soloRankPct[rank] : RIFT_DESCENT_SCALING.rankPct[rank];
  const shared =
    (1 + rankPct) *
    (1 + DESCENT_TUNING.scalePerFloor * floorsBelow) *
    (1 + DESCENT_LEVEL_STEP.pct * steps);
  return {
    hp: shared * (1 + RIFT_DESCENT_SCALING.partyHealthPct * extra),
    dmg: shared * (1 + RIFT_DESCENT_SCALING.partyDamagePct * extra),
  };
}

/** The rank's share of a Rift Descent's monster copper. */
export function riftDescentMobCopperMult(inst: RiftInstance): number {
  return RIFT_DESCENT_SCALING.mobCopperMult[riftRankForBaseLevel(inst.baseLevel)];
}

/** The rank's share of a Rift Descent's banked floor copper. */
export function riftDescentFloorCopperMult(inst: RiftInstance): number {
  return RIFT_DESCENT_SCALING.floorCopperMult[riftRankForBaseLevel(inst.baseLevel)];
}

/** Apply riftDescentMults to a freshly created Rift Descent mob. */
export function stageRiftDescentMob(mob: Entity, inst: RiftInstance): void {
  const { hp, dmg } = riftDescentMults(inst);
  mob.maxHp = Math.max(1, Math.round(mob.maxHp * hp));
  mob.hp = mob.maxHp;
  if (mob.weapon) {
    mob.weapon = {
      ...mob.weapon,
      min: Math.max(1, Math.round(mob.weapon.min * dmg)),
      max: Math.max(1, Math.round(mob.weapon.max * dmg)),
    };
  }
  mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * dmg;
  // Boss kits are sized to the party, not to five: no add waves, smaller heal absorbs.
  mob.riftDescentParty = Math.max(1, inst.memberIds.size);
}
