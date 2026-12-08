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

/** Kaelvyr: the Frozen Heart on its carrier. `held` counts up on the current
 *  carrier toward `holdLimit` (the shatter); `power` is the live chill
 *  multiplier (growth x passes) the renderer scales the glow with. */
export interface RiftKitHeartView extends EffectBase {
  kind: 'heart';
  phase: 'held' | 'shatter' | 'thawed';
  carrierId: number;
  passes: number;
  held: number;
  holdLimit: number;
  power: number;
}
/** Kaelvyr: the heart flying from one carrier to the next (short arc). */
export interface RiftKitHeartPassView extends EffectBase {
  kind: 'heartPass';
  fromId: number;
  toId: number;
}
/** Kaelvyr (or one of his echoes, `echo`): a telegraphed frost strike.
 *  'cone' is Rime Breath from (x, z) along `angle` (radians, atan2(dx, dz)
 *  like Entity.facing) with total width `arc`; 'nova' is Rime Nova round
 *  (x, z). 'cast' = telegraph, 'hit' = it landed. */
export interface RiftKitFrostStrikeView extends EffectBase {
  kind: 'frostStrike';
  phase: 'cast' | 'hit';
  shape: 'cone' | 'nova';
  sourceId: number;
  x: number;
  z: number;
  angle: number;
  arc: number;
  radius: number;
  echo: boolean;
}
/** Kaelvyr: a frozen copy of him (entity `echoId`) left where he stood. It
 *  holds ('frozen'), repeats his last strike once ('repeat'), then shatters. */
export interface RiftKitEchoView extends EffectBase {
  kind: 'echo';
  phase: 'frozen' | 'repeat' | 'shatter';
  echoId: number;
  x: number;
  z: number;
  facing: number;
}
/** Zhyra: the ceiling ambush. She climbs, her SHADOW (x, z) stalks `preyId`
 *  across the floor, locks, then she drops on it: `radius` is the big hit,
 *  `splashRadius` the venom splash. */
export interface RiftKitAmbushView extends EffectBase {
  kind: 'ambush';
  phase: 'climb' | 'stalk' | 'lock' | 'drop';
  bossId: number;
  preyId: number;
  x: number;
  z: number;
  radius: number;
  splashRadius: number;
}
/** One silk thread: a floor segment; `snapped` once someone touched it. */
export interface RiftKitThread {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  snapped: boolean;
}
/** Zhyra: the room's silk threads ('weave' = settling and harmless). */
export interface RiftKitThreadsView extends EffectBase {
  kind: 'threads';
  phase: 'weave' | 'set';
  width: number;
  threads: RiftKitThread[];
}
/** Zhyra: her pounce from (fromX, fromZ) onto the player who touched a thread. */
export interface RiftKitPounceView extends EffectBase {
  kind: 'pounce';
  bossId: number;
  targetId: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
}
/** Ossenth: a player in skeleton form. 'curse' = the Skeletal Curse (Claw,
 *  Bone Wall, Burst), 'divide' = a Grave Divide skeleton (Claw, Bone Wall). */
export interface RiftKitSkeletonView extends EffectBase {
  kind: 'skeleton';
  phase: 'risen' | 'ended';
  mode: 'curse' | 'divide';
  targetId: number;
}
/** Ossenth: Grave Divide. `skeletonIds` are the bones half this window (they
 *  can only harm the shades), `livingIds` the half that can only harm him. */
export interface RiftKitDivideView extends EffectBase {
  kind: 'divide';
  phase: 'split' | 'swap';
  window: number;
  windows: number;
  skeletonIds: number[];
  livingIds: number[];
  shadeIds: number[];
}
/** Ossenth: a skeleton's button landing (Claw on an add, Bone Wall on an
 *  ally, Burst on the boss), a short flash for the renderer. */
export interface RiftKitBoneActView extends EffectBase {
  kind: 'boneAct';
  action: 'claw' | 'wall' | 'burst';
  sourceId: number;
  targetId: number;
}
/** Mavrok: every player's personal heat (0..max), in roster order. */
export interface RiftKitHeatView extends EffectBase {
  kind: 'heat';
  max: number;
  entries: { id: number; heat: number }[];
}
/** Mavrok: a player discharging their heat into him (`power` = heat/max). */
export interface RiftKitDischargeView extends EffectBase {
  kind: 'discharge';
  sourceId: number;
  targetId: number;
  power: number;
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
  | RiftKitDuelView
  | RiftKitHeartView
  | RiftKitHeartPassView
  | RiftKitFrostStrikeView
  | RiftKitEchoView
  | RiftKitAmbushView
  | RiftKitThreadsView
  | RiftKitPounceView
  | RiftKitSkeletonView
  | RiftKitDivideView
  | RiftKitBoneActView
  | RiftKitHeatView
  | RiftKitDischargeView;

/** Per-player heat bookkeeping (Mavrok), server-local. */
export interface RiftKitHeatBook {
  heat: number;
  /** Damage this player has dealt Mavrok this fight (pre-mitigation, the
   *  discharge excluded) and the seconds it was earned over. */
  dealt: number;
  sec: number;
  burnTimer: number;
}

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
  /** Kaelvyr: his last strike (the echo repeats it), or null before one. */
  lastStrike: { shape: 'cone' | 'nova'; angle: number } | null;
  /** Kaelvyr: seconds to the heart's next chill tick. */
  heartTick: number;
  /** Ossenth: the adds and shades the kit raised (despawned at teardown). */
  raisedIds: number[];
  /** Mavrok: heat per player id. */
  heat: Map<number, RiftKitHeatBook>;
  /** Set when the view changed; the tick emits and clears it. */
  dirty: boolean;
  /** Tick of the last emit (stamina updates are throttled). */
  lastEmitTick: number;
}
