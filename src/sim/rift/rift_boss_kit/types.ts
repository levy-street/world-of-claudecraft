// State + view shapes for the ranked-rift boss kits. TYPE-ONLY leaf: the sim
// state lives on RiftInstance.riftBossKit, and the view is what both the
// offline Sim (IWorld.riftBossKit) and the online mirror hand the renderer/HUD.

import type { RiftKitBoss } from '../../content/rift/rift_boss_kit_tuning';
import type { RiftTier } from '../../types';
import type { ReflectionAttack } from './reflection_rules';

export type { RiftKitBoss } from '../../content/rift/rift_boss_kit_tuning';

interface EffectBase {
  /** Stable per-kit effect id (renderer keys its VFX on it). */
  id: number;
  remaining: number;
  total: number;
}

/** Tholaris: Mirror of the Self, one effect per reflection. 'summon' = the
 *  void rift opening at (x, z) beside `ownerId` during his cast (`entityId`
 *  null), 'hunt' = the reflection (mob `entityId`) is out, hunting its
 *  player, `remaining` counting down to its collapse; then 'shatter' (killed
 *  in time), 'collapse' (the time ran out: it burst into its player) or
 *  'fade' (its player died or left; harmless). */
export interface RiftKitReflectionView extends EffectBase {
  kind: 'reflection';
  phase: 'summon' | 'hunt' | 'shatter' | 'collapse' | 'fade';
  ownerId: number;
  entityId: number | null;
  x: number;
  z: number;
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
/** Ixavor: one sky strike ('warn' = the circle fills, 'bolt' = it landed). */
export interface RiftKitSkyStrikeView extends EffectBase {
  kind: 'skyStrike';
  phase: 'warn' | 'bolt';
  x: number;
  z: number;
  radius: number;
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
/** Krellun: every player's personal corruption (0..max), in roster order.
 *  `purifying` while that player's Purify channel runs. A full bar ruptures. */
export interface RiftKitCorruptionView extends EffectBase {
  kind: 'corruption';
  max: number;
  entries: { id: number; value: number; purifying: boolean }[];
}
/** Krellun: the corruption a Purify washed out, pooled where it was cleansed. */
export interface RiftKitPoolView extends EffectBase {
  kind: 'pool';
  ownerId: number;
  x: number;
  z: number;
  radius: number;
}
/** Krellun: a tentacle bursting up from the floor ('warn' = the telegraph,
 *  'slam' = it is up and has hit, 'stand' = it stays up, lashing, until the
 *  party kills its mob `entityId`, 'sink' = cut down, going under). */
export interface RiftKitTentacleView extends EffectBase {
  kind: 'tentacle';
  phase: 'warn' | 'slam' | 'stand' | 'sink';
  x: number;
  z: number;
  radius: number;
  /** The killable mob standing at its root (null until it bursts up). */
  entityId: number | null;
}
/** Krellun: a standing tentacle (effect `tentacleId`, rooted at fromX/fromZ)
 *  lashing the spot (x, z) a player stood on ('warn' = the telegraph, 'hit' =
 *  it landed). */
export interface RiftKitTentacleLashView extends EffectBase {
  kind: 'tentacleLash';
  phase: 'warn' | 'hit';
  tentacleId: number;
  fromX: number;
  fromZ: number;
  x: number;
  z: number;
  radius: number;
}
/** A player who ruptured (a full corruption bar): the short burst on them. */
export interface RiftKitRuptureView extends EffectBase {
  kind: 'rupture';
  targetId: number;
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
  /** How the bout was settled (rules.ts duelVerdict), null until it is. */
  verdict: 'clean' | 'timeout' | 'collusion' | null;
}
/** Durgan: the closed ring threw an outsider back out at (x, z), the point
 *  on the wall they touched (a short flash). */
export interface RiftKitDuelRepelView extends EffectBase {
  kind: 'duelRepel';
  targetId: number;
  x: number;
  z: number;
}

/** Durgan: one stone pillar (`broken` once he slammed into it). */
export interface RiftKitPillar {
  id: number;
  x: number;
  z: number;
  radius: number;
  broken: boolean;
}
/** Durgan: the room's stone pillars ('rise' = coming up, 'stand' = up,
 *  'rubble' = all broken, a new set rises when this runs out). */
export interface RiftKitPillarsView extends EffectBase {
  kind: 'pillars';
  phase: 'rise' | 'stand' | 'rubble';
  pillars: RiftKitPillar[];
}
/** Durgan: Riftsunder Charge. 'mark' = he tracks `targetId` (the lane from
 *  (fromX, fromZ) to (toX, toZ) follows them), 'rush' = the lane is locked and
 *  he runs it, 'dazed' = he hit pillar `pillarId`, 'recover' = open floor. */
export interface RiftKitChargeView extends EffectBase {
  kind: 'charge';
  phase: 'mark' | 'rush' | 'dazed' | 'recover';
  bossId: number;
  targetId: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  width: number;
  pillarId: number | null;
}

/** Kaelvyr: the Frozen Heart on its carrier. `held` counts up on the current
 *  carrier toward `holdLimit` (the shatter); `power` is the live chill
 *  multiplier (growth x passes) the renderer scales the glow with. */
export interface RiftKitHeartView extends EffectBase {
  kind: 'heart';
  /** 'lodged' = hurled into Kaelvyr (`carrierId` is then the boss, `held`
   *  counts toward `holdLimit` = the lodge time) before it returns. */
  phase: 'held' | 'shatter' | 'thawed' | 'lodged';
  carrierId: number;
  /** Who hurled it into him (it returns to them), else null. */
  throwerId: number | null;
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
  /** What caught it: an ally, a Frozen Echo (both shatter) or Kaelvyr. */
  target: 'ally' | 'echo' | 'boss';
}
/** Kaelvyr: his ice-burst blink away from a fresh echo. */
export interface RiftKitBlinkView extends EffectBase {
  kind: 'blink';
  bossId: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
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
 *  Bone Wall), 'divide' = a Grave Divide skeleton (Claw, Bone Wall,
 *  Burst to return to flesh). */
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
 *  ally, Burst on self), a short flash for the renderer. */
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
/** A floor segment (Mavrok's fissures). */
export interface RiftKitLine {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}
/** Mavrok: Forge Eruption. 'crack' = the glowing fissures (the telegraph),
 *  'erupt' = the magma burst; anyone within `halfWidth` of a line is hit. */
export interface RiftKitFissureView extends EffectBase {
  kind: 'fissure';
  phase: 'crack' | 'erupt';
  bossId: number;
  lines: RiftKitLine[];
  halfWidth: number;
}
/** Mavrok's Cinder Hail: the shelter (the one safe circle) and the meteors
 *  falling across the room. A meteor's telegraph runs from `at - fall` to
 *  `at` seconds into the call (elapsed = total - remaining); `landed` flips
 *  when it hits. 'blast': the Forge Blast went off outside the shelter. */
export interface RiftKitEmberRainView extends EffectBase {
  kind: 'emberRain';
  phase: 'falling' | 'blast';
  bossId: number;
  shelterX: number;
  shelterZ: number;
  shelterRadius: number;
  meteors: {
    id: number;
    x: number;
    z: number;
    radius: number;
    at: number;
    fall: number;
    landed: boolean;
  }[];
}
/** Mavrok: a player discharging their heat into him (`power` = heat/max). */
export interface RiftKitDischargeView extends EffectBase {
  kind: 'discharge';
  sourceId: number;
  targetId: number;
  power: number;
}

export type RiftKitEffectView =
  | RiftKitReflectionView
  | RiftKitShardView
  | RiftKitChainCastView
  | RiftKitChainBoltView
  | RiftKitTetherView
  | RiftKitUndertowView
  | RiftKitCorruptionView
  | RiftKitPoolView
  | RiftKitTentacleView
  | RiftKitTentacleLashView
  | RiftKitRuptureView
  | RiftKitSkyStrikeView
  | RiftKitDuelView
  | RiftKitDuelRepelView
  | RiftKitPillarsView
  | RiftKitChargeView
  | RiftKitBlinkView
  | RiftKitFissureView
  | RiftKitEmberRainView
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

/** One Tholaris reflection's fight (server-local): the attacks it copied
 *  from its player, the next one in its rotation, its attack clock, the cast
 *  it is in, and the copied bolts still in flight. */
export interface RiftKitReflectionBook {
  attacks: ReflectionAttack[];
  melee: boolean;
  next: number;
  attackIn: number;
  casting: { attack: number; left: number } | null;
  bolts: { attack: number; landIn: number }[];
  /** Seconds out of reach without getting nearer (reflection_rules.ts
   *  reflectionStuckClock); at `stuckSec` it rejoins its player. */
  stuck: number;
  /** The nearest it has been to its player since `stuck` last reset. */
  bestDist: number;
}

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
  /** Durgan: stacks of Scorn from thrown duels (each adds to his damage). */
  scornStacks: number;
  /** Durgan: each duelist's busy seconds in the current bout, and the credit
   *  left from their last landed hit (brute.ts trackActivity). */
  duelActivity: Map<number, { activeSec: number; hitSec: number }>;
  /** Tholaris: each live reflection's fight book, by its effect id. */
  reflections: Map<number, RiftKitReflectionBook>;
  /** Duel bookkeeping. */
  duelForcedTargetId: number | null;
  duelBossHeld: boolean;
  /** Kaelvyr: his last strike (the echo repeats it), or null before one. */
  lastStrike: { shape: 'cone' | 'nova'; angle: number } | null;
  /** Kaelvyr: seconds to the heart's next chill tick. */
  heartTick: number;
  /** Ossenth: the adds and shades the kit raised (despawned at teardown). */
  raisedIds: number[];
  /** Players who already took their skeleton turn and used Burst this window. */
  divideReturned?: number[];
  /** Bursts used in the current Grave Divide (each one heals Ossenth more). */
  divideBursts?: number;
  /** Mavrok: heat per player id. */
  heat: Map<number, RiftKitHeatBook>;
  /** Krellun: corruption per player id (0..max). */
  corruption: Map<number, number>;
  /** Krellun: seconds to each full bar's next rupture, per player id. */
  rupturePulse: Map<number, number>;
  /** Krellun: seconds to each standing tentacle's next lash (by effect id). */
  tentacleLash: Map<number, number>;
  /** Krellun: seconds to the corruption pools' next sting. */
  poolTick: number;
  /** Durgan: who the current rush already trampled (one hit each). */
  chargeHitIds: number[];
  /** Durgan: the next stone pillar id. */
  nextPillarId: number;
  /** Durgan: the solo notice (the challenge needs two players) went out. */
  duelSoloNoted: boolean;
  /** Kaelvyr: the live heart was already hurled at him (once per heart). */
  heartHurled: boolean;
  /** Set when the view changed; the tick emits and clears it. */
  dirty: boolean;
  /** Tick of the last emit (stamina updates are throttled). */
  lastEmitTick: number;
}
