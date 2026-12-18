// How a Rift Descent (and the Daily Rift) is tuned. A Standard rift keeps the
// five-player rank tables (rift/ranks.ts): B, A and S are heroic group content.
// A Rift Descent is played solo or by a small party, so it ignores them:
//
//   stats   the enemies' base stats (no dungeon multipliers), like a delve's
//   level   the highest level in the party, at most MAX_LEVEL
//   rank    health and damage +10% (B), +25% (A), +40% (S)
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
  const shared =
    (1 + RIFT_DESCENT_SCALING.rankPct[rank]) *
    (1 + DESCENT_TUNING.scalePerFloor * floorsBelow) *
    (1 + DESCENT_LEVEL_STEP.pct * steps);
  return {
    hp: shared * (1 + RIFT_DESCENT_SCALING.partyHealthPct * extra),
    dmg: shared * (1 + RIFT_DESCENT_SCALING.partyDamagePct * extra),
  };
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
