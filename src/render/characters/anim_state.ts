import type { LocoState, LocoStrafe } from '../locomotion';
import type { SeatAnimInfo } from '../seated_pose_core';
import type { AuraIdFact } from './aura_idle_core';
import type { StunAuraFact } from './stun_idle_core';

/** Renderer-derived animation inputs (same facts the old pose machine used). */
export interface AnimState {
  /** horizontal speed, world units/sec */
  speed: number;
  moving: boolean;
  /** Actual displayed displacement before the gait's anti-jitter hold. A
   * planted ability recovery must not keep running for that hold's tail. */
  rawMoving?: boolean;
  /** run-vs-walk gait, hysteresis-picked in locomotion.ts (never a raw
   *  speed-threshold compare: that flips on every noisy frame under load) */
  running: boolean;
  airborne: boolean;
  /** Airborne AND genuinely falling (past any hop's landing speed, see
   *  isFallingAtSpeed): the base pose flails instead of holding the jump
   *  loop. Renderer-derived from displayed vertical speed, so peers flail
   *  identically with no wire traffic. */
  falling?: boolean;
  /** moving against facing (players backpedaling) */
  backwards: boolean;
  /** use reversed forward locomotion instead of an authored walkBack clip */
  reverseBackpedal?: boolean;
  /** Moving sideways across facing (a Q/E strafe): which way, or null. Only a
   *  rig that ships both strafe clips plays it (desiredBaseState); optional so
   *  the fixed scratches that never strafe (previews, portraits) stay valid. */
  strafe?: LocoStrafe;
  dead: boolean;
  casting: boolean;
  /** The ability id driving `casting`, or null. Presentation that must tell a
   *  drawn SHOT apart from any other cast-time ability needs this: `casting`
   *  alone is true for a hunter's tame_beast (6s) and revive_pet (3s) as well
   *  as Long Draw. Display-only; never gates gameplay. */
  castingAbility?: string | null;
  /** The worn tournament rod skin (Entity.rodSkinId) the fishing rod draws as,
   *  or null for the plain rod. Display-only. */
  rodSkinId?: string | null;
  /** Channeling a self-centered whirl such as Bladestorm. This wins over the
   *  generic cast and locomotion poses. */
  spinning?: boolean;
  swimming: boolean;
  /** Swimming with the head UNDER the waterline: the stroke switches from the
   *  surface crawl to the submerged breaststroke, and the body stops splashing. */
  submerged: boolean;
  /** Radians the swimming body noses DOWN (negative = up), from how fast it is
   *  actually descending or climbing. Derived from displayed motion rather than
   *  from the local camera so peers pitch too, and so the pose can never
   *  disagree with the travel it is drawn against. */
  swimPitch: number;
  /** Radians the body BANKS into its turn, written straight onto the pose
   *  wrap's roll axis (positive = the body's left side drops, which is the way
   *  a left-hand turn leans). Derived in the renderer from how fast the DRAWN
   *  facing is sweeping, so peers bank with no wire traffic and the lean can
   *  never disagree with the turn it is drawn against. Absent/0 = the old
   *  bolt-upright turn. */
  bankRoll?: number;
  /** Feet under water but the ground still under them, the band between a dry
   *  stride and a swim. Walking here plays the wade cycle and the sim slows the
   *  body down (player_motion.wadeSpeedMult). */
  wading: boolean;
  sitting: boolean;
  /** Sitting on a seat (render/seated_pose.ts): the seat's clip family, its idle and
   *  whether the body is getting up. Absent or null: a plain floor sit. */
  seat?: SeatAnimInfo | null;
  /** Concealed by an existing stealth aura. Only rigs with prowl clips use it. */
  stealthed?: boolean;
  /** A flying rig that is currently ON THE GROUND (the dragon world boss's
   *  Groundfall). Drops its hover gap to nothing and lets the visual swap to a
   *  landed, wings-still clip set. Absent/false for everything that flies for a
   *  living and everything that never flies at all. */
  grounded?: boolean;
  /** Engaged with someone right now: a standing body holds its rig's braced
   *  battle stance instead of the relaxed idle (see desiredBaseState). Derived
   *  from a mob's live aggro target or a player's targeted auto-attack, so peers brace
   *  identically with no new wire traffic. Display-only; never gates gameplay. */
  combat?: boolean;
  /** A mob that keeps hours is in bed (Entity.asleep, mob/slumber.ts): the sleep
   *  loop outranks every locomotion and posture state below it. */
  asleep?: boolean;
  /** The body's live aura list, by reference (never copied): a rig whose ClipMap
   *  names `idleByAura` (aura_idle_core.ts) or `stunned` (stun_idle_core.ts) holds
   *  that loop in place of its idle while one rides. */
  auras?: readonly (AuraIdFact & StunAuraFact)[];
  /** Seconds the body's cast bar has run (castTotal - castRemaining), or
   *  undefined with no bar: a rig with VisualDef.castClipSync locks its
   *  per-ability cast clip to it (castClipSyncTime). */
  castElapsed?: number;
}

/** A cast clip may drift this far (clip seconds) from the bar before it is
 *  pulled back onto it. */
export const CAST_CLIP_SYNC_SLACK = 0.12;

/**
 * Where a bar-locked cast clip should be (VisualDef.castClipSync): the bar's
 * elapsed time at the clip's rate, when the clip has drifted more than the
 * slack from it (it entered late behind a swing or a flinch), else null (leave
 * it). Clamped inside the clip so it never wraps.
 */
/**
 * Whether the cast clip for `ability` is bar-locked (VisualDef.castClipSync):
 * `true` locks every per-ability cast clip of the rig; a list locks only those
 * abilities, so a rig can lock a one-off rise to its bar while its channel
 * loops (Vael's Emerge off the floor beside his looping Hymn).
 */
export function castClipSyncs(
  sync: boolean | readonly string[] | undefined,
  ability: string | null | undefined,
): boolean {
  if (sync === true) return true;
  if (!sync || !ability) return false;
  return sync.includes(ability);
}

/**
 * Whether a clip takes the rig at full weight at once instead of crossfading
 * out of the pose before it (ClipMap.castSnapIn): a body whose clip starts out
 * of sight (under the floor) must never blend its standing pose into the first
 * frames, or it reads as popping in standing and then dropping.
 */
export function clipSnapsIn(snapIn: readonly string[] | undefined, clip: string): boolean {
  return snapIn?.includes(clip) === true;
}

export function castClipSyncTime(
  clipTime: number,
  castElapsed: number | undefined,
  rate: number,
  duration: number,
): number | null {
  if (castElapsed === undefined || !Number.isFinite(castElapsed) || duration <= 0) return null;
  const want = Math.min(duration - 1e-3, Math.max(0, castElapsed * rate));
  return Math.abs(clipTime - want) > CAST_CLIP_SYNC_SLACK ? want : null;
}

export type BaseState =
  | 'sleep'
  | 'idle'
  /** Standing, but engaged: the braced guard loop, not the relaxed idle. */
  | 'combatIdle'
  | 'prowlIdle'
  | 'prowlWalk'
  | 'walk'
  | 'walkBack'
  | 'run'
  /** Running sideways across facing (a Q/E strafe): the rig's authored side
   *  runs instead of the forward Run sliding across the ground. */
  | 'strafeLeft'
  | 'strafeRight'
  | 'cast'
  | 'spin'
  | 'swim'
  | 'swimSurface'
  | 'swimIdle'
  | 'wade'
  | 'sit'
  /** Getting up out of a seat: the seat's stand-up clip, held on its last frame. */
  | 'sitUp'
  | 'jump'
  | 'fall';

const DEFAULT_WALK_REF = 2.2;
const DEFAULT_RUN_REF = 7;
/** Swim speed the authored strokes were timed against (yd/s). */
const DEFAULT_SWIM_REF = 3.2;
/** ...and the pace the wade cycle was timed against (yd/s). */
const DEFAULT_WADE_REF = 4.2;

export const SWIM_ENTER_FEET_DEPTH = 0.5;
export const SWIM_EXIT_FEET_DEPTH = 0.25;
const SWIM_ENTER_FLOOR_DEPTH = 0.8;
const SWIM_EXIT_FLOOR_DEPTH = 0.6;

/**
 * How far the top of a SWIMMING body sits above its pivot, as a fraction of
 * stand height. A swimmer is prone, not upright: the authored strokes lay the
 * body flat about the hips, so its top is the back at roughly hip height
 * (0.41 of the ~1.6-unit source rig, scaled to the 2.6 stand height, plus the
 * surface lift), about 0.42 of stand height, NOT the ~0.86 an upright head
 * would sit at. Using the standing figure here would mean the waterline could
 * never close over a swimmer at all, and the submerged stroke would never play.
 */
export const SUBMERGED_HEAD_FRACTION = 0.42;

/** Same waterline latch with a rig's measured swimming head height. Animal
 *  heads keep their upright height when the body swims horizontally. */
export function isSubmergedAtHeadHeight(
  previous: boolean,
  swimming: boolean,
  feetDepth: number,
  headHeight: number,
): boolean {
  if (!swimming || !Number.isFinite(feetDepth)) return false;
  const headDepth = feetDepth - headHeight;
  return headDepth >= (previous ? -0.22 : 0.02);
}

/**
 * Is this body walking through water rather than over ground?
 *
 * The band is everything between a dry stride and a swim: the swim latch takes
 * over once the bed drops ~0.8 yd under the line (about mid-thigh on these
 * bodies), so wading tops out below the waist by construction. Hysteresis for
 * the same reason as the swim latch: a shoreline is exactly where a body
 * hovers on the threshold, and a flickering gait reads as a stutter.
 */
export function isWadingAtDepth(
  previous: boolean,
  swimming: boolean,
  dead: boolean,
  feetDepth: number,
): boolean {
  if (swimming || dead || !Number.isFinite(feetDepth)) return false;
  return feetDepth >= (previous ? WADE_EXIT_FEET_DEPTH : WADE_ENTER_FEET_DEPTH);
}

/** Ankle deep: below this the water is a puddle and the dry walk still reads. */
export const WADE_ENTER_FEET_DEPTH = 0.22;
export const WADE_EXIT_FEET_DEPTH = 0.12;

/** Downward speed (yd/s) past which an airborne body reads as FALLING and the
 *  base pose flails (Fall_Flail) instead of holding the jump loop. The enter
 *  threshold sits well past the fastest flat-jump landing speed (the sim's
 *  JUMP_VELOCITY is 6), so a normal hop never flails; ~9.5 is half a second
 *  of genuine drop. Exit has hysteresis so a bounce along a steep slope
 *  cannot strobe the pose, and landing/swimming clears it via `airborne`. */
export const FALL_FLAIL_ENTER_SPEED = 9.5;
export const FALL_FLAIL_EXIT_SPEED = 7;

/** Stable falling latch over the DISPLAYED vertical speed (negative = down). */
export function isFallingAtSpeed(previous: boolean, airborne: boolean, vy: number): boolean {
  if (!airborne || !Number.isFinite(vy)) return false;
  return vy <= -(previous ? FALL_FLAIL_EXIT_SPEED : FALL_FLAIL_ENTER_SPEED);
}

/** Stable waterline latch. Separate enter/exit depths prevent pose flicker. */
export function isSwimmingAtDepth(
  previous: boolean,
  dead: boolean,
  feetDepth: number,
  floorDepth: number,
  wadeDepth?: number,
): boolean {
  if (dead || !Number.isFinite(feetDepth) || !Number.isFinite(floorDepth)) return false;
  const minFeetDepth = previous ? SWIM_EXIT_FEET_DEPTH : SWIM_ENTER_FEET_DEPTH;
  // A body that WADES (MobTemplate.wadeDepth, the sim keeps its feet on the bed through
  // this much water) swims only past that depth, whatever a human-sized swimmer would do.
  // Without it a thirteen-yard giant in two yards of fen would latch the swim pose the
  // moment his boots went under and be pitched prone across the surface of a puddle.
  const minFloorDepth =
    wadeDepth !== undefined ? wadeDepth : previous ? SWIM_EXIT_FLOOR_DEPTH : SWIM_ENTER_FLOOR_DEPTH;
  return feetDepth >= minFeetDepth && floorDepth >= minFloorDepth;
}

/**
 * Should the rig show its weapon sheathed this frame? An OVERLAY on the sim's
 * cosmetic `weaponStowed` bit, not a write to it: swimming, riding, and sitting
 * force the sheathed pose (nobody swims, rides, or sits with a sword in hand)
 * without touching the player's own sheathe choice, so surfacing, dismounting,
 * or standing up restores exactly what they had drawn. The caller MUST diff the
 * result into a single write site (renderer.ts): a second write against the
 * bare `weaponStowed` bit disagrees with this overlay on every frame the two
 * differ, which replays the sheathe gesture forever and never lands it.
 */
export function weaponStowedOverlay(
  weaponStowed: boolean,
  swimming: boolean,
  mounted: boolean,
  sitting = false,
): boolean {
  return weaponStowed || swimming || mounted || sitting;
}

/**
 * Frame-rate-independent swim transition. Both pitch and vertical lift consume
 * this blend so entering or leaving water cannot pop the model by a full unit.
 */
export function advanceSwimBlend(current: number, swimming: boolean, dt: number): number {
  const safeCurrent = clamp(current, 0, 1);
  const target = swimming ? 1 : 0;
  const response = swimming ? 8 : 6;
  return target + (safeCurrent - target) * Math.exp(-response * Math.max(0, dt));
}

/**
 * Ease into and out of the TREAD posture, 0..1.
 *
 * Separate from the swim blend because it crosses between two poses that are
 * both in the water: a prone stroke floats the body at hip height, an upright
 * tread has to sink most of a third of a yard, and the renderer applies that
 * difference as one offset. Switching it on the state edge would throw the
 * model that whole distance in a single frame, so it rides this instead, and
 * deliberately a little slower than the clip crossfade under it, which reads as
 * the body settling into the water after the stroke stops.
 */
export function advanceTreadBlend(current: number, treading: boolean, dt: number): number {
  const safeCurrent = clamp(Number.isFinite(current) ? current : 0, 0, 1);
  const target = treading ? 1 : 0;
  return target + (safeCurrent - target) * Math.exp(-TREAD_BLEND_RATE * Math.max(0, dt));
}

const TREAD_BLEND_RATE = 6;

/** How steeply a swimmer noses over at full descent / climb (radians). Enough
 *  that the stroke visibly aims where it is going; short of the near-vertical a
 *  literal reading of the travel angle would give when diving from a standstill,
 *  which reads as a faceplant rather than a dive. */
export const SWIM_PITCH_MAX = 0.62;
/** Vertical speed (yd/s) that reaches that full pitch: the sim's dive rate. */
export const SWIM_PITCH_FULL_SPEED = 3.2;
/** Exponential response of the pitch follow, per second. Slow enough that the
 *  net's jitter on a peer's Y cannot flutter the body, fast enough that your
 *  own dive answers the camera. */
const SWIM_PITCH_RESPONSE = 5;

/**
 * Ease the drawn body pitch toward the one its vertical travel implies.
 *
 * `verticalSpeed` is yards/second, positive UP. The result is positive
 * NOSE-DOWN, matching the renderer's prone pitch convention, and eases out to
 * level whenever the body is not swimming, so wading ashore mid-dive unwinds
 * instead of snapping.
 */
export function advanceSwimPitch(
  current: number,
  verticalSpeed: number,
  swimming: boolean,
  dt: number,
): number {
  const target = swimming
    ? clamp(-verticalSpeed / SWIM_PITCH_FULL_SPEED, -1, 1) * SWIM_PITCH_MAX
    : 0;
  const safeCurrent = Number.isFinite(current) ? current : 0;
  return target + (safeCurrent - target) * Math.exp(-SWIM_PITCH_RESPONSE * Math.max(0, dt));
}

// ---------------------------------------------------------------------------
// Banking
//
// A body that changes heading by rotating on the spot, bolt upright, reads as a
// turret rather than a swimmer: the turn has no weight to it. Every drawn body
// now LEANS into its turn, off the rate the DRAWN facing is sweeping at (the
// same displayed-motion discipline as swimPitch, so peers bank identically with
// no wire traffic, and a lean can never contradict the turn under it).
//
// Two gains, because the same lean means different things in the two media. On
// land it is a runner's inside lean, small, and only while actually running.
// In water it is a full bank: the body rolls onto its side to carve.
// ---------------------------------------------------------------------------

/** Land lean at a full-rate turn, radians. Deliberately small, a runner tips
 *  in, they do not bank. */
export const TURN_LEAN_MAX = 0.17;
/** Swim bank at a full-rate turn, radians (~46 degrees). */
export const BANK_ROLL_MAX = 0.8;
/** Yaw rate (rad/s) that earns the full lean. A hard mouse flick beats this many
 *  times over, which is exactly why the result is clamped. */
export const BANK_FULL_YAW_RATE = 2.4;
/** Speed (yd/s) at which the bank reaches full authority. Banking is a function
 *  of TRAVEL as well as turning: spinning on the spot must not roll the body
 *  over, or an idle player twirling the camera lies on their side. */
export const BANK_FULL_SPEED = 7;
/** Exponential response of the bank follow, per second. Slow enough that mouse
 *  jitter cannot flutter the body, fast enough to answer a real flick. */
const BANK_RESPONSE = 5.5;

/**
 * Ease the drawn body roll toward the bank its turn implies.
 *
 * `yawRate` is radians/second of DRAWN heading change, positive = turning left
 * (the sim's facing grows counter-clockwise: forward is `(sin f, cos f)`, so
 * increasing `f` sweeps toward +X, which is the body's left). The result is the
 * radians written straight onto the pose wrap's Z, where positive raises the
 * body's left side, hence the negation: leaning INTO a left turn drops the
 * left side. Eases out to level whenever there is no turn to lean into, so
 * letting go of the stick unwinds instead of snapping.
 */
export function advanceBankRoll(
  current: number,
  yawRate: number,
  speed: number,
  dt: number,
  maxRoll = BANK_ROLL_MAX,
): number {
  const safeRate = Number.isFinite(yawRate) ? yawRate : 0;
  const safeSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const turn = clamp(safeRate / BANK_FULL_YAW_RATE, -1, 1);
  const travel = Math.min(1, safeSpeed / BANK_FULL_SPEED);
  const target = -turn * travel * maxRoll;
  const safeCurrent = Number.isFinite(current) ? current : 0;
  return target + (safeCurrent - target) * Math.exp(-BANK_RESPONSE * Math.max(0, dt));
}

/** Shortest signed yaw delta per second between two DRAWN facings. Wrapping is
 *  the whole point: without it the +/-PI seam reads as a 360 deg/frame flick and
 *  slams the body onto its side for a frame. */
export function yawRateBetween(previous: number, current: number, dt: number): number {
  if (!(dt > 0) || !Number.isFinite(previous) || !Number.isFinite(current)) return 0;
  let d = current - previous;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d / dt;
}

/** One impact for a fresh contact, a landing, or the wade-to-swim transition. */
export function shouldTriggerWaterImpact(
  contactActive: boolean,
  wasAirborne: boolean,
  airborne: boolean,
  wasSwimming: boolean,
  swimming: boolean,
): boolean {
  return !contactActive || (wasAirborne && !airborne) || (!wasSwimming && swimming);
}

export type WaterContactFrameMode = 'forget' | 'seed' | 'track';

/**
 * Culling is presentation state, not a physical water exit. Hidden contacts
 * are forgotten and seeded silently when they become visible again, avoiding
 * both off-screen solver work and a synthetic re-entry splash.
 */
export function waterContactFrameMode(
  editorCamera: boolean,
  visible: boolean,
  contactSeen: boolean,
): WaterContactFrameMode {
  if (editorCamera || !visible) return 'forget';
  return contactSeen ? 'track' : 'seed';
}

// ---------------------------------------------------------------------------
// Held guard
//
// A rig whose battle stance is a RAISE that ends on the held guard (ClipMap
// combatIdleHold: the KayKit `Block`) must not loop it, or the shield drops and
// comes back up once a second for as long as the body is braced. The base
// action plays once and clamps on its last frame instead, the same held-base
// treatment a sit-down or a held jump gets.

/** True when this base state's clip should play ONCE and clamp (the held guard)
 *  rather than loop. Pure: visual.ts isOnce() asks it for the combatIdle action. */
export function combatIdleClamps(
  baseState: BaseState,
  combatIdleHold: boolean | undefined,
): boolean {
  return baseState === 'combatIdle' && combatIdleHold === true;
}

// ---------------------------------------------------------------------------
// Cast hold + cast-exit play-out
//
// A generic cast clip shorter than its cast used to REPLAY from the top on
// loop. Instead the clip plays ONCE up to its hold point (the held gesture:
// arm up, pointing) and FREEZES there for as long as the cast channels; when
// the cast ends, the remainder of the clip (the recovery back to stance)
// plays out as a one-shot instead of being cut by the base-pose crossfade.

export interface CastHoldStep {
  paused: boolean;
  /** when set, pin the action's time here (the exact hold frame) */
  time?: number;
}

/** One frame of the pointing hold, pure: forward until the hold point, then
 *  FROZEN exactly on it for as long as the cast channels. A hold point at or
 *  past the clip end disables the freeze (the cast-exit play-out still covers
 *  the recovery). */
export function castHoldStep(time: number, holdPoint: number, duration: number): CastHoldStep {
  if (!(holdPoint > 0) || holdPoint >= duration - 1e-3) return { paused: false };
  if (time < holdPoint) return { paused: false };
  return { paused: true, time: holdPoint };
}

/** Whether the cast clip driving the rig when its cast ended should FINISH
 *  playing as a one-shot (the crash recovery, the pointing arm coming back
 *  down) instead of being cut mid-pose by the base crossfade. Opt-in per
 *  clip name: a seamless cadence loop (the Forgefather's decree Forging)
 *  keeps its instant handoff. */
export function shouldPlayOutCastExit(
  playOutClips: readonly string[] | undefined,
  clipName: string | null,
  time: number,
  duration: number,
): boolean {
  if (!playOutClips || clipName === null) return false;
  if (!playOutClips.includes(clipName)) return false;
  return time < duration - 1e-3;
}

// ---------------------------------------------------------------------------
// Zero-weight watchdog
//
// A three.js SkinnedMesh renders BIND POSE (arms out: the T-pose) whenever the
// summed effective weight of the mixer's scheduled actions drops below 1, since
// the PropertyMixer blends the deficit back toward the bind transform. The
// state machine in visual.ts only re-drives the rig on a base-state EDGE, so a
// transient that leaves NOTHING driving it (a partner-less fade-in, an action
// stopped out from under `current`, a one-shot whose `finished` never arrived)
// sticks for as long as the state is held, and strafing, casting and walking
// are all held states. These helpers decide, from the live mixer weights alone,
// when the rig must be re-driven.
// ---------------------------------------------------------------------------

/** One action's live contribution to the accumulated pose. */
export interface AnimActionWeight {
  /** The mixer still schedules this action, so its weight reaches the pose
   *  (three's `AnimationAction.isScheduled()`, NOT `isRunning()`: a clamped
   *  one-shot is paused, hence not running, yet still holds the rig at full
   *  weight; and a stopped action keeps a stale non-zero effective weight). */
  scheduled: boolean;
  /** Weight after fades and `enabled` (three's `getEffectiveWeight()`). */
  effectiveWeight: number;
}

/** Below this summed weight the rig is visibly blending toward bind pose. */
export const POSE_DRIVE_MIN_WEIGHT = 0.05;

/** Consecutive starved frames tolerated before the repair fires. Rides out the
 *  frames a legitimate crossfade can spend near zero without letting a real
 *  latch persist longer than a blink. */
export const ANIM_REPAIR_FRAMES = 3;

export interface AnimRepairScan {
  /** consecutive starved frames after this one (0 once driven, or once repaired) */
  starvedFrames: number;
  /** re-drive the base pose on this frame */
  repair: boolean;
}

/** Does this one action still hold the rig off bind pose? */
export function drivesPose(action: AnimActionWeight | null | undefined): boolean {
  return !!action && action.scheduled && action.effectiveWeight >= POSE_DRIVE_MIN_WEIGHT;
}

/**
 * Is the rig blending toward bind pose with nothing left to bring it back?
 * A crossfade sums to ~1 and a clamped one-shot holds ~1, so neither trips it;
 * a rig with no actions at all (the clip-less prop rigs) has no pose to repair.
 */
export function needsAnimRepair(
  actions: readonly AnimActionWeight[],
  deadLocked: boolean,
): boolean {
  if (deadLocked || actions.length === 0) return false;
  let total = 0;
  for (const action of actions) {
    if (action.scheduled) total += action.effectiveWeight;
    if (total >= POSE_DRIVE_MIN_WEIGHT) return false;
  }
  return true;
}

/** One frame of the watchdog: the debounce counter folded with the decision. */
export function scanAnimRepair(
  starvedFrames: number,
  actions: readonly AnimActionWeight[],
  deadLocked: boolean,
): AnimRepairScan {
  if (!needsAnimRepair(actions, deadLocked)) return { starvedFrames: 0, repair: false };
  const starved = starvedFrames + 1;
  if (starved < ANIM_REPAIR_FRAMES) return { starvedFrames: starved, repair: false };
  // Re-arm: a repair that did not take (a rig with no base action to drive)
  // must be retried rather than latch the counter above the threshold.
  return { starvedFrames: 0, repair: true };
}

/**
 * Should the touchdown one-shot fire this frame?
 *
 * Rigs that ship a landing clip hold their jump pose for the whole airborne
 * stretch (visual.ts clamps it, since a fall off a ledge outlasts any authored
 * clip) and play the landing on the grounded edge instead. Death wins: a body
 * that dies mid-air collapses rather than sticking a landing, and letting the
 * one-shot through would fight the clamped death clip for the rig.
 */
export function shouldPlayLanding(
  wasAirborne: boolean,
  airborne: boolean,
  dead: boolean,
  hasLandClip: boolean,
  swimming = false,
): boolean {
  return hasLandClip && wasAirborne && !airborne && !dead && !swimming;
}

/** A touchdown recovery may hold only while the body still rests on the
 *  ground. Repeated hops and water entry must release it as promptly as a run. */
export function shouldInterruptLanding(
  s: Pick<AnimState, 'moving' | 'airborne' | 'swimming'>,
): boolean {
  return s.moving || s.airborne || s.swimming;
}

/** Width (seconds) of the window either side of a looping idle's wrap in which
 *  a seam-held fidget may fire (ClipMap.idleVariantsOnLoopSeam). Wider than a
 *  frame so a low frame rate cannot step over it. */
export const IDLE_LOOP_SEAM_WINDOW = 0.12;

/** True when a looping idle at `time` into a `duration`-second clip sits on its
 *  loop seam, where its pose is its first frame. */
export function onIdleLoopSeam(time: number, duration: number): boolean {
  if (!(duration > 0)) return true;
  const t = ((time % duration) + duration) % duration;
  return t <= IDLE_LOOP_SEAM_WINDOW || duration - t <= IDLE_LOOP_SEAM_WINDOW;
}

/** The next fidget from a shuffle bag (ClipMap.idleVariantsShuffled): every
 *  variant plays once, in a fresh random order, before any repeats, and a new
 *  round never opens on the one that just played, so no fidget ever plays
 *  twice in a row. `bag` is the caller's remaining round, consumed in place. */
export function drawIdleVariant(
  variants: readonly string[],
  bag: string[],
  last: string | null,
  random: () => number = Math.random,
): string {
  if (bag.length === 0) {
    bag.push(...variants);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag.length > 1 && bag[0] === last) {
      const j = 1 + Math.floor(random() * (bag.length - 1));
      [bag[0], bag[j]] = [bag[j], bag[0]];
    }
  }
  return bag.shift() as string;
}

/**
 * `hasWadeClip` defaults TRUE so the state machine's own rule (wading beats the
 * dry gait) is what a caller gets by default. A rig with no wade cycle passes
 * false: it must not enter the state at all, because `baseAction` would cover
 * the POSE with the dry walk while `locomotionTimeScale` still ran it at the
 * wade tempo. It is a parameter rather than a doctored `AnimState` because the
 * caller is a per-entity per-frame path, and cloning the state to override one
 * flag allocated a fresh object every frame for every rig standing in a ford.
 */
export function desiredBaseState(
  s: AnimState,
  hasWalkBackClip: boolean,
  hasWadeClip = true,
  hasCombatIdleClip = false,
  hasProwlIdleClip = false,
  hasProwlWalkClip = false,
  /** The rig fought moments ago (combat_brace_core.ts): brace as if engaged. */
  braced = false,
  /** The LOADED rig plays BOTH strafe clips: the walkBack rule, the machine
   *  never enters a state nothing is playing. */
  hasStrafeClips = false,
  /** Defaults TRUE (the wade rule's shape): a rig with no sleep clip passes false. Last,
   *  so the brace and strafe callers keep their positions. */
  hasSleepClip = true,
): BaseState {
  // In bed. Same rule as wade: a rig with no sleep clip must not enter the state at
  // all, or it would hold its idle at a tempo nothing authored (baseAction falls back
  // to idle, but the machine would still believe it was asleep).
  if (s.asleep && hasSleepClip) return 'sleep';
  if (s.swimming) {
    // A swimmer who stops treads water rather than stroking on the spot; a
    // swimmer who moves picks the stroke for their depth: surface crawl above
    // the waterline, breaststroke below it. Rigs with one swim clip and no
    // tread resolve all three to whatever they have (baseAction falls back).
    if (!s.moving) return 'swimIdle';
    return s.submerged ? 'swim' : 'swimSurface';
  }
  if (s.airborne) return s.falling ? 'fall' : 'jump';
  if (s.spinning) return 'spin';
  if (s.casting) return 'cast';
  if (s.sitting) return s.seat?.rising ? 'sitUp' : 'sit';
  if (s.moving) {
    // Shallow water is still walking, just against resistance: one cycle covers
    // both gaits, because nobody sprints through knee-deep water.
    if (s.wading && hasWadeClip) return 'wade';
    if (s.stealthed && hasProwlWalkClip) return 'prowlWalk';
    if (s.backwards && hasWalkBackClip && !s.reverseBackpedal) return 'walkBack';
    // Sideways at the run gait plays the side run instead of sliding the
    // forward cycle across the ground. A slow sideways walk keeps the walk, and
    // a backpedal never strafes (a rig that covers it with its forward cycle,
    // no walkBack clip or a reversed one, keeps doing so).
    if (s.strafe && s.running && !s.backwards && hasStrafeClips) {
      return s.strafe === 'left' ? 'strafeLeft' : 'strafeRight';
    }
    return s.running ? 'run' : 'walk';
  }
  // Standing still. A body that is currently fighting someone holds its braced
  // guard instead of dropping to the relaxed idle: between swings a warlord
  // stays set, weight low and weapon up, and only stands down once the fight
  // ends. Gated on the rig actually HAVING the loop, the same rule walkBack and
  // wade follow: baseAction() falls back to idle for a rig without one, and the
  // machine must not sit in a state nothing is playing.
  if (s.stealthed && hasProwlIdleClip) return 'prowlIdle';
  if ((s.combat || braced) && hasCombatIdleClip) return 'combatIdle';
  return 'idle';
}

/** Default cadence ceilings. A rig whose authored gait is slower than the body
 *  it carries can be pushed past these per VisualDef: a MOUNT travels at one
 *  fixed speed, so its time scale is a constant and the ceiling, not the
 *  reference, becomes the binding constraint (lowering runRef below
 *  speed/ceiling then changes nothing at all, which reads as a dead knob). */
export const DEFAULT_WALK_TIME_SCALE_MAX = 1.8;
export const DEFAULT_RUN_TIME_SCALE_MAX = 1.6;

/** Fraction of the crossfade the outgoing gait spends braking to a HOLD. The
 *  rest of the fade blends that held pose across, so the cycle stops advancing
 *  almost immediately and the legs travel to idle by blending rather than by
 *  playing. Short but non-zero: cutting cadence dead on a single frame is a
 *  visible hitch, where braking over ~a fifth of the fade is not. */
export const GAIT_WIND_DOWN_SETTLE = 0.2;

/**
 * Cadence for a locomotion clip that is fading OUT, `elapsed` seconds into a
 * `fade`-second crossfade, from the `from` scale it was last playing at.
 *
 * The per-frame speed matching only ever drives the CURRENT action, and the
 * state it hands off to (idle) has no cadence of its own, so an outgoing gait
 * otherwise keeps whatever scale it last held for the whole crossfade: the body
 * decelerates while its legs keep sprinting, and the harder the clip was pushed
 * the more the exit reads as the cycle racing to finish.
 *
 * Braking to a hold is what makes a stop read as a stop. Once the outgoing
 * clip is frozen, the mixer is blending a STILL stride pose into idle, so the
 * legs return from wherever they happened to be instead of running out the
 * rest of the cycle first. The alternative (matching the idle frame nearest the
 * current pose) needs a pose database and a distance metric, i.e. motion
 * matching; freezing gets the same read for none of that machinery.
 */
export function gaitWindDownTimeScale(from: number, elapsed: number, fade: number): number {
  const brake = fade * GAIT_WIND_DOWN_SETTLE;
  if (brake <= 0) return 0;
  return from * (1 - clamp(elapsed / brake, 0, 1));
}

/** A side run (the strafe states): they blend in and out on a short crossfade (visual.ts). */
export function isStrafeState(state: BaseState): boolean {
  return state === 'strafeLeft' || state === 'strafeRight';
}

export function locomotionTimeScale(
  baseState: BaseState,
  s: Pick<AnimState, 'speed' | 'backwards' | 'reverseBackpedal'>,
  walkRef = DEFAULT_WALK_REF,
  runRef = DEFAULT_RUN_REF,
  prowlRef = walkRef,
  walkBackRef = walkRef,
  runTimeScaleMin = 0.6,
  walkMax = DEFAULT_WALK_TIME_SCALE_MAX,
  runMax = DEFAULT_RUN_TIME_SCALE_MAX,
  /** the speed the side runs were authored at (VisualDef.strafeRef) */
  strafeRef = runRef,
): number | null {
  if (baseState === 'swim' || baseState === 'swimSurface') {
    // Stroke rate follows swim speed: the slow opening strokes of a dive read as
    // deliberate and the cruise reads as purposeful, off ONE authored clip each.
    // Never reversed: there is no backwards stroke, a backpedaling swimmer just
    // pulls more slowly.
    return clamp(s.speed / DEFAULT_SWIM_REF, 0.55, 1.4);
  }
  // Treading is an idle: it holds its own tempo whatever the body drifts at.
  if (baseState === 'swimIdle') return null;
  let timeScale: number;
  if (baseState === 'prowlWalk') {
    const stalkScale = clamp(s.speed / prowlRef, 0.6, 1.8);
    return s.backwards ? -stalkScale : stalkScale;
  }
  // A side run is a run turned sideways: matched and clamped like the run, and
  // never reversed (each side has its own clip, and a backpedal never strafes).
  if (baseState === 'strafeLeft' || baseState === 'strafeRight') {
    return clamp(s.speed / strafeRef, runTimeScaleMin, runMax);
  }
  if (baseState === 'walk' || baseState === 'walkBack') {
    timeScale = clamp(s.speed / (baseState === 'walkBack' ? walkBackRef : walkRef), 0.6, walkMax);
  } else if (baseState === 'wade') {
    // One cycle covers the whole wade band, and the band is slow by
    // construction (the sim drags the body down to ~0.7 run), so the clip is
    // timed against a wading pace, not a dry one, and clamped tighter: a stride
    // through water reads wrong the moment it starts to sprint.
    timeScale = clamp(s.speed / DEFAULT_WADE_REF, 0.65, 1.45);
  } else if (baseState === 'run') {
    timeScale = clamp(s.speed / runRef, runTimeScaleMin, runMax);
  } else {
    return null;
  }
  return s.reverseBackpedal && s.backwards && baseState !== 'walkBack' ? -timeScale : timeScale;
}

/**
 * Feed one displayed frame's travel direction into the pose inputs: the
 * backpedal, how this rig plays it (`reverseBackpedal`: its forward cycle run
 * in reverse, the ghost wolf), and the strafe. One call so the renderer's sync
 * loop sets every direction fact the machine reads in one place.
 */
export function applyLocoDirection(
  s: AnimState,
  loco: Pick<LocoState, 'backwards' | 'strafe'>,
  reverseBackpedal: boolean,
): void {
  s.backwards = loco.backwards;
  s.reverseBackpedal = reverseBackpedal;
  s.strafe = loco.strafe;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** The vertical extent (scale.y) for an entity's click/pick proxy. The proxy is a
 *  unit cylinder scaled to (radius*2, standHeight, radius*2) and rooted at the feet.
 *  A living entity uses its full standing height; a dead (lying) one collapses to a
 *  low, ground-hugging profile (roughly its own body width tall) so a near-eye click
 *  behind or above the flat corpse no longer intersects an invisible upright column
 *  (issue 1486), while the ground-level footprint stays clickable for looting. */
export function pickProxyHeight(standHeight: number, radius: number, dead: boolean): number {
  if (!dead) return standHeight;
  return Math.min(standHeight, radius * 2);
}
