// State + view shapes for the ranked-rift boss kits. TYPE-ONLY leaf: the sim
// state lives on RiftInstance.riftBossKit, and the view is what both the
// offline Sim (IWorld.riftBossKit) and the online mirror hand the renderer/HUD.

import type { RiftKitBoss } from '../../content/rift/rift_boss_kit_tuning';
import type { RiftTier } from '../../types';

export type { RiftKitBoss } from '../../content/rift/rift_boss_kit_tuning';

interface EffectBase {
  /** Stable per-kit effect id (renderer keys its VFX on it). */
  id: number;
  remaining: number;
  total: number;
}

/** Tholaris: the boss and three copies standing round the room. `realId` is
 *  the boss; the renderer gives it the subtle tell. */
export interface RiftKitMirrorView extends EffectBase {
  kind: 'mirror';
  phase: 'gather' | 'active' | 'shatter' | 'broken';
  realId: number;
  copyIds: number[];
}
/** Tholaris: the reflect shield (windup = cast bar, active = reflecting). */
export interface RiftKitReflectView extends EffectBase {
  kind: 'reflect';
  phase: 'windup' | 'active';
  bossId: number;
}
/** A spell bouncing off the reflect shield back into its caster (short flash). */
export interface RiftKitReflectHitView extends EffectBase {
  kind: 'reflectHit';
  bossId: number;
  casterId: number;
}
/** Tholaris: one falling void shard (falling = telegraph, impact = the hit). */
export interface RiftKitShardView extends EffectBase {
  kind: 'shard';
  phase: 'falling' | 'impact';
  x: number;
  z: number;
  radius: number;
}
/** Ixavor: the chain lightning cast (on the boss) aimed at `targetId`. */
export interface RiftKitChainCastView extends EffectBase {
  kind: 'chainCast';
  bossId: number;
  targetId: number;
  jumpRadius: number;
}
/** Ixavor: the released bolt, boss -> hops[0] -> hops[1] ... */
export interface RiftKitChainBoltView extends EffectBase {
  kind: 'chainBolt';
  bossId: number;
  hops: number[];
}
/** Ixavor: two players (or a player and the boss when solo) linked. */
export interface RiftKitTetherView extends EffectBase {
  kind: 'tether';
  phase: 'linked' | 'broken' | 'overload';
  aId: number;
  bId: number;
  breakDistance: number;
}
/** Krellun: cast at the centre, then the pull, then the breaking wave. */
export interface RiftKitUndertowView extends EffectBase {
  kind: 'undertow';
  phase: 'cast' | 'pull' | 'wave';
  x: number;
  z: number;
  waveRadius: number;
  knockRadius: number;
}
/** Krellun: a corrupted player; `purifying` while their Purify channel runs. */
export interface RiftKitCorruptionView extends EffectBase {
  kind: 'corruption';
  phase: 'marked' | 'purified' | 'rupture';
  targetId: number;
  purifying: boolean;
}
/** Durgan: the duel ring. Stamina is shared-size: both start at maxStamina. */
export interface RiftKitDuelView extends EffectBase {
  kind: 'duel';
  phase: 'countdown' | 'fight' | 'result';
  x: number;
  z: number;
  radius: number;
  aId: number;
  bId: number;
  aStamina: number;
  bStamina: number;
  maxStamina: number;
  winnerId: number | null;
}

export type RiftKitEffectView =
  | RiftKitMirrorView
  | RiftKitReflectView
  | RiftKitReflectHitView
  | RiftKitShardView
  | RiftKitChainCastView
  | RiftKitChainBoltView
  | RiftKitTetherView
  | RiftKitUndertowView
  | RiftKitCorruptionView
  | RiftKitDuelView;

/** The live kit fight on the viewer's rift floor. */
export interface RiftBossKitView {
  instanceId: number;
  bossId: number;
  boss: RiftKitBoss;
  rank: RiftTier;
  /** Rift Fury stacks (S rank soft enrage), 0 before it starts. */
  furyStacks: number;
  effects: RiftKitEffectView[];
}

/** Server-side kit state on a RiftInstance (never saved, never on a snapshot:
 *  the wire carries the derived view only). */
export interface RiftBossKitState {
  boss: RiftKitBoss;
  bossId: number;
  rank: RiftTier;
  /** Live rank slots (RIFT_RANK_MECHANIC_BUDGET), resolved at engage. */
  budget: number;
  combatSec: number;
  nextEffectId: number;
  /** Per-mechanic countdown to its next start (seconds). */
  timers: Record<string, number>;
  /** Global quiet gap after a mechanic resolves. */
  spacing: number;
  /** The one "big" mechanic running now (the busy gate), or null. */
  busy: string | null;
  effects: RiftKitEffectView[];
  furyStacks: number;
  /** Mirror bookkeeping: copy entities, boss hp at the start, backlash ICDs. */
  mirrorHpAtStart: number;
  mirrorCooldowns: Map<number, number>;
  /** Duel bookkeeping. */
  duelForcedTargetId: number | null;
  duelBossHeld: boolean;
  /** Set when the view changed; the tick emits and clears it. */
  dirty: boolean;
  /** Tick of the last emit (stamina updates are throttled). */
  lastEmitTick: number;
}
