// The balance beam under a couched Shardpike: pure math, one function, no clock, no rng.
//
// The feel this implements is an INVERTED PENDULUM, which is what makes it a skill check
// rather than a dice roll: the further the pike tips off centre, the harder it pulls that
// way, so a player who reacts late needs a longer correction and a player who overcorrects
// hands the pendulum momentum in the other direction. Layered on top is a smooth wander
// (deterministic value noise, seeded per session, so the same brace replays identically on
// every host and draws NOTHING from the shared rng stream) and a ramp that makes the last
// seconds of the set genuinely tense. The counter-force is the player's own strafe axis,
// held rather than tapped, which is the whole Tony-Hawk-manual of it.
//
// Every constant is exported: the tests hold the tuning to a playability CONTRACT (a plain
// bang-bang controller must survive the set; no input must fail before it) instead of
// pinning magic numbers, so the numbers can be re-felt without rewriting the suite.

import { hash2, noise2 } from './rng';
import { DT } from './types';

/** Seconds a brace must stay inside the rails before the thrust window opens. */
export const LANCE_SET_SECONDS = 5;
/** Seconds the steadied window stays open to land the thrust. */
export const LANCE_WINDOW_SECONDS = 6;
/** Seconds the pike cannot be re-braced after a fumble or a thrust. */
export const LANCE_REST_SECONDS = 5;

/** Inverted-pendulum tip: acceleration per unit of off-centre displacement. */
/**
 * The thrust's damage, and the whole point of the number: it is FIXED. No attack power, no
 * level, no weapon roll touches it, so a level 6's poke is worth exactly a level 20's and
 * the job of opening the window belongs to whoever holds the nerve to do it.
 *
 * Lives in the pure core beside the timings, not in the system module, because the tooltip
 * has to quote it: a player-facing number the HUD cannot read is a number that gets copied
 * into a catalog string and then silently rots away from the mechanic.
 */
export const LANCE_FIXED_DAMAGE = 150;

/**
 * Yards of reach on the thrust, measured from the Foreman's centre. Generous on purpose: he
 * is thirteen yards of granite, and at 14 the pikeman stood a step off the edge of his Barrow
 * Smash (12) and deep inside the sweep of his cleave (20). At 22 the thrust landed from just
 * outside every area blow centred on him; at 28 (owner call: more reach) the pikeman has room
 * to give ground from the cleave's 20-yard edge while holding a balance beam for five seconds,
 * and is still well inside the 60-yard guidance (lance_guidance.ts) that walks them in. The
 * brace, the set and the window are untouched: reach changes where you stand, not the trial.
 * The HUD prompt, the reticle and the tooltip all read this constant.
 */
export const LANCE_THRUST_RANGE = 28;

/**
 * The highest level the muster's rack lends a pike to (src/sim/muster_pike.ts). The fight is
 * built on a level spread (mob/eye_ward.ts): the low levels open the eye window with the
 * pike and the level 20s spend it, so a level 20 is turned away from the rack (owner call).
 * Lives in the pure core because the HUD's rack prompt quotes it.
 */
export const MUSTER_PIKE_MAX_LEVEL = 19;

/** Skerrit's own pike: the quest tool (content/zone2.ts, q_socketwrights_due). */
export const SKERRITS_SHARDPIKE_ID = 'skerrits_shardpike';
/** The muster's lent copy from the command camp's weapon rack (src/sim/muster_pike.ts). */
export const MUSTER_SHARDPIKE_ID = 'muster_shardpike';

/**
 * Whether an item is a Shardpike, i.e. whether wielding it opens the trial.
 *
 * Two items, one trial: Skerrit hands his own pike to whoever takes his quest, and the
 * muster lends an identical one off its rack to anyone at all. Both drive the same brace,
 * balance and thrust, so every gate (the sim's, the HUD's, the renderer's reticle) asks
 * THIS rather than comparing against one id, and a third pike later is one line here.
 * Lives in the pure core so the HUD and renderer can ask without importing the sim.
 */
export function isShardpikeItem(itemId: string | null | undefined): boolean {
  return itemId === SKERRITS_SHARDPIKE_ID || itemId === MUSTER_SHARDPIKE_ID;
}

export const LANCE_TIP_ACCEL = 2.6;
/** What a held lean is worth. Stronger than the tip at full displacement (pinned in
 *  tests/lance_balance_core.test.ts), so the pendulum alone can never outpull a correction;
 *  with the wander added, a late correction can still lose, which is why the HUD warns
 *  early (SHARDPIKE_DANGER_BALANCE). Eased from 3.4 to sit just above the tip (2026-12-19
 *  retune): a softer push overshoots less, which mostly helps laggy players (a 400 to 500ms
 *  positional player sets the pike about twice as often); the damping below is what made
 *  the beam easy. */
export const LANCE_LEAN_ACCEL = 2.8;
/** Peak wander acceleration at brace start, before the ramp. */
export const LANCE_DRIFT_ACCEL = 1.15;
/** The wander's frequency in cycles per second: slow swells, not jitter. */
export const LANCE_DRIFT_HZ = 0.55;
/** How much harder the beam wanders per second under tension. */
export const LANCE_RAMP_PER_SECOND = 0.12;
/**
 * Damping, so momentum bleeds off once the player lets go. Raised from 0.35 (owner call,
 * 2026-12-19: the beam carried far too much momentum). At 0.35 a swing kept two thirds of
 * its speed a second later, so only a player who leaned against where the marker was
 * HEADING could hold it, and a plain reactive player with ordinary reaction time and ping
 * almost never reached the set (on the live realm, 13 of the 225 characters that had taken
 * The Socketwright's Due had finished it). The ceiling
 * is the idle contract in tests/lance_balance_core.test.ts: much more damping and a brace
 * with no hands on it starts coasting through the set.
 */
export const LANCE_DAMPING = 1.5;

export interface LanceBalance {
  /** Beam position, -1..1; either rail is a fumble. */
  balance: number;
  velocity: number;
  /** Seconds since the brace began (drives the wander phase and the ramp). */
  t: number;
}

/**
 * A new brace, already imperceptibly off-true.
 *
 * The seeded initial displacement (5 to 10 hundredths, either side) is what makes the idle
 * fail a MATHEMATICAL guarantee rather than a property of the noise: an inverted pendulum
 * grows any nonzero displacement exponentially, but from exactly zero with a wander that
 * happens to average out (one in a few dozen seeds does) it can coast a whole set. A pike
 * this long was never going to sit perfectly on its point.
 */
export function freshLanceBalance(seed: number): LanceBalance {
  const h = hash2(97, 131, seed);
  const side = h < 0.5 ? -1 : 1;
  return { balance: side * (0.05 + 0.05 * hash2(211, 61, seed)), velocity: 0, t: 0 };
}

/**
 * Advance the beam one tick under a held lean. Pure: same state + lean + seed in, same
 * state out, on every host. Returns the NEW state; the caller owns storage.
 */
export function stepLanceBalance(s: LanceBalance, lean: -1 | 0 | 1, seed: number): LanceBalance {
  const t = s.t + DT;
  const ramp = 1 + t * LANCE_RAMP_PER_SECOND;
  // Value noise in [-1, 1], sampled along one axis so the wander is a smooth 1D signal.
  const wander = (noise2(t * LANCE_DRIFT_HZ, 0.5, seed) * 2 - 1) * LANCE_DRIFT_ACCEL * ramp;
  const tip = s.balance * LANCE_TIP_ACCEL;
  // The held key PUSHES the marker toward its own side: right moves it right, left moves it
  // left, so a beam drifting right is caught with the left key. The first cut had the sign
  // the other way (right pulled it left), which the owner found backwards at the beam.
  const lean_ = lean * LANCE_LEAN_ACCEL;
  const velocity = (s.velocity + (wander + tip + lean_) * DT) * (1 - LANCE_DAMPING * DT);
  const balance = clamp(s.balance + velocity * DT, -1.2, 1.2);
  return { balance, velocity, t };
}

/** Did this state fall off the beam? */
export function lanceFumbled(s: LanceBalance): boolean {
  return Math.abs(s.balance) >= 1;
}

/**
 * An external shock (a boss slam landing nearby) kicks the beam. `strength` is a signed
 * velocity impulse; the caller derives sign and falloff from the impact geometry so the
 * beam is kicked AWAY from the blast, which players read instantly.
 */
export function shockLanceBalance(s: LanceBalance, strength: number): LanceBalance {
  return { ...s, velocity: s.velocity + strength };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
