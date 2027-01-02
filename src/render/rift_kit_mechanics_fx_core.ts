// Pure planning for the ranked-rift kit's playtest-round mechanics (the second
// mechanic of every boss): Mavrok's Forge Eruption fissures, Durgan's stone
// pillars and Riftsunder Charge, Ixavor's Skyfall strikes and Krellun's
// personal corruption, corruption pools and abyssal tentacles. Three/DOM/i18n
// free and deterministic (hashes of a seed, never Math.random), so
// tests/rift_kit_mechanics_fx_core.test.ts pins every per-frame decision the
// painters make (rift_kit_fissure_fx.ts, rift_kit_brute_charge_fx.ts,
// rift_kit_sky_strike_fx.ts, rift_kit_abyss_fx.ts, rift_kit_tide_fx.ts).
//
// Fairness: every look here keeps the actionable read (the crack band, the
// filling circle, the lane, the mark, the pool rim, the tentacle circle) at a
// readable floor on every preset; `calm` (reduced motion) only stills flicker.

import { riftKitArcHash } from './rift_kit_lightning_core';

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const smooth = (t: number): number => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
const progress = (remaining: number, total: number): number =>
  total > 0 ? clamp01(1 - remaining / total) : 1;

/** A stable hash in [0, 1). */
export function riftKitHash01(n: number): number {
  return (riftKitArcHash(n) + 1) * 0.5;
}

// ---------------------------------------------------------------- fissures

/** Stations along one fissure line (every crack piece is one quad set each). */
export const RIFT_KIT_FISSURE_STATIONS = 40;
/** Seconds the cracks take to race out from the slam along each line. */
export const RIFT_KIT_FISSURE_RACE_SEC = 0.5;
/** Seconds the cooled cracks keep glowing after the eruption ends. */
export const RIFT_KIT_FISSURE_COOL_SEC = 1.4;
/** Peak height (yards) of the eruption's magma curtain. */
export const RIFT_KIT_FISSURE_CURTAIN = 3.8;

export interface RiftKitFissureLook {
  /** 0..1 share of each line drawn (the crack racing out from the slam). */
  reveal: number;
  /** The scorched bed under the band (normal-blended dark). */
  bed: number;
  /** The band's edge rims: the exact hit width (the actionable read). */
  rim: number;
  /** The molten crack down the middle and its branches. */
  core: number;
  /** 0 deep forge red .. 1 white hot (the crack's colour). */
  heat: number;
  /** The soft halo round the crack (garnish). */
  halo: number;
  /** The heat haze sheet over the line (garnish). */
  shimmer: number;
  /** Embers per second per line (garnish). */
  embersPerSec: number;
  /** The magma curtain's height in yards (0 while cracking). */
  curtain: number;
  /** The magma curtain's opacity. */
  curtainAlpha: number;
}

/** The fissures at this moment. Crack: the lines race out, then brighten and
 *  pulse faster as the 3 s telegraph runs out (white hot at the end). Erupt: a
 *  magma curtain bursts up along every line and collapses over the second. */
export function riftKitFissureLookInto(
  out: RiftKitFissureLook,
  phase: 'crack' | 'erupt',
  remaining: number,
  total: number,
  time: number,
  calm: boolean,
): RiftKitFissureLook {
  const p = progress(remaining, total);
  if (phase === 'crack') {
    const elapsed = Math.max(0, total - remaining);
    const hz = 1.1 + 5.5 * p * p;
    const pulse = calm ? 1 : 0.85 + 0.15 * Math.sin(time * Math.PI * 2 * hz);
    // Dark scorched cracks with a thin seam first; the glow, its width (the
    // halo) and the haze only build toward the eruption. The rims (the exact
    // hit width) stay readable throughout.
    out.reveal = smooth(elapsed / RIFT_KIT_FISSURE_RACE_SEC);
    out.bed = 0.6 + 0.25 * p;
    out.rim = Math.min(1, (0.7 + 0.3 * p) * pulse + (p > 0.85 ? 0.2 : 0));
    out.core = Math.min(1, (0.5 + 0.5 * p ** 1.5) * (0.85 + 0.15 * pulse));
    out.heat = p ** 2;
    out.halo = 0.6 * p ** 2 * pulse;
    out.shimmer = 0.2 * p ** 3;
    out.embersPerSec = 2 + 14 * p * p;
    out.curtain = 0;
    out.curtainAlpha = 0;
    return out;
  }
  // Erupt: a fast rise to the peak in the first fifth, then the collapse.
  const rise = p < 0.18 ? smooth(p / 0.18) : 1 - 0.8 * smooth((p - 0.18) / 0.82);
  const flick = calm ? 1 : 0.9 + 0.1 * Math.sin(time * 41);
  out.reveal = 1;
  out.bed = 0.72;
  out.rim = 1 - 0.55 * p;
  out.core = 1;
  out.heat = 1 - 0.45 * p;
  out.halo = 0.85 * (1 - p);
  out.shimmer = 0;
  out.embersPerSec = 34 * (1 - p);
  out.curtain = RIFT_KIT_FISSURE_CURTAIN * rise * flick;
  out.curtainAlpha = 1 - smooth((p - 0.55) / 0.45);
  return out;
}

/** The cooling cracks after the eruption: `left` seconds of the cool-down
 *  remain. Only the bed and a dull red crack linger, then fade out. */
export function riftKitFissureCoolInto(out: RiftKitFissureLook, left: number): RiftKitFissureLook {
  const f = clamp01(left / RIFT_KIT_FISSURE_COOL_SEC);
  out.reveal = 1;
  out.bed = 0.72 * f;
  out.rim = 0;
  out.core = 0.6 * f * f;
  out.heat = 0;
  out.halo = 0.25 * f * f;
  out.shimmer = 0;
  out.embersPerSec = 0;
  out.curtain = 0;
  out.curtainAlpha = 0;
  return out;
}

/** The main crack's lateral offset at station `k` as a share of the half
 *  width, in [-0.42, 0.42]: a smooth wander plus a sharp jag, so the molten
 *  line zigzags down the band without ever leaving it. */
export function riftKitCrackOffset(seed: number, k: number): number {
  const x = k / 6 + seed * 1.37;
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  const wander =
    riftKitArcHash(i * 7.31 + seed) * (1 - s) + riftKitArcHash((i + 1) * 7.31 + seed) * s;
  const jag = riftKitArcHash(k * 3.17 + seed * 11.3);
  return Math.max(-0.42, Math.min(0.42, 0.26 * wander + 0.16 * jag));
}

/** A side crack forking off station `k`: 0 for none, else its signed reach
 *  toward an edge as a share of the half width (0.55..0.92, never past the
 *  rim). About one station in three forks. */
export function riftKitCrackBranch(seed: number, k: number): number {
  if (k < 1 || k >= RIFT_KIT_FISSURE_STATIONS - 2) return 0;
  const h = riftKitHash01(k * 5.71 + seed * 3.3);
  if (h < 0.64) return 0;
  const side = riftKitArcHash(k * 9.13 - seed) >= 0 ? 1 : -1;
  return side * (0.55 + 0.37 * riftKitHash01(k * 2.9 + seed * 7.7));
}

/** How far the scorched bed's edge bites in at station `k` (share of the
 *  half width, 0..0.14): the burnt edge is ragged, the rim stays exact. */
export function riftKitCrackBite(seed: number, k: number, side: number): number {
  return 0.14 * riftKitHash01(k * 4.37 + side * 17.9 + seed * 5.1) ** 2;
}

// ---------------------------------------------------------------- sky strike

/** Yards above the circle the storm cloud gathers and the bolt falls from. */
export const RIFT_KIT_SKY_HEIGHT = 13;

export interface RiftKitSkyLook {
  /** The fill's front as a share of the radius (the countdown). */
  fill: number;
  /** The filled area's opacity. */
  fillAlpha: number;
  /** The exact-radius rim's opacity (the actionable read). */
  rim: number;
  /** The fill front ring's opacity. */
  front: number;
  /** 0 storm blue .. 1 white hot (rim and fill colour). */
  heat: number;
  /** The gathering storm cloud above, 0..1. */
  cloud: number;
  /** The stepped leader feeling down from the cloud (last moments), 0..1. */
  leader: number;
  /** The main bolt's brightness (restrike flicker included). */
  bolt: number;
  /** The ground flash under the strike. */
  flash: number;
}

/** One Skyfall strike. Warn: the circle fills from its centre at an honest
 *  linear rate, its rim pulsing faster, a cloud gathering overhead and a
 *  faint leader reaching down at the very end. Bolt: the strike and its
 *  restrikes, the circle flashing white and fading. */
export function riftKitSkyLookInto(
  out: RiftKitSkyLook,
  phase: 'warn' | 'bolt',
  remaining: number,
  total: number,
  time: number,
  calm: boolean,
): RiftKitSkyLook {
  const p = progress(remaining, total);
  if (phase === 'warn') {
    const hz = 1.6 + 7 * p * p;
    const pulse = calm ? 1 : 0.78 + 0.22 * Math.sin(time * Math.PI * 2 * hz);
    out.fill = p;
    out.fillAlpha = 0.14 + 0.22 * p;
    out.rim = Math.min(1, (0.7 + 0.3 * p) * pulse + 0.15);
    out.front = 0.9;
    out.heat = p * p;
    out.cloud = smooth(p * 1.6);
    out.leader = p > 0.8 ? (p - 0.8) / 0.2 : 0;
    out.bolt = 0;
    out.flash = 0;
    return out;
  }
  const e = Math.max(0, total - remaining);
  let bolt: number;
  if (calm) bolt = Math.max(0, 1 - e / 0.45);
  else if (e < 0.07) bolt = 1;
  else if (e < 0.12) bolt = 0.25;
  else if (e < 0.2) bolt = 0.95;
  else if (e < 0.25) bolt = 0.3;
  else if (e < 0.32) bolt = 0.75;
  else bolt = Math.max(0, 0.55 * (1 - (e - 0.32) / 0.3));
  out.fill = 1;
  out.fillAlpha = 0.75 * (1 - p) ** 2;
  out.rim = 1 - p;
  out.front = 0;
  out.heat = 1;
  out.cloud = 1 - p;
  out.leader = 0;
  out.bolt = bolt;
  out.flash = (1 - p) ** 2;
  return out;
}

// ---------------------------------------------------------------- pillars

/** Height of a stone pillar in yards. */
export const RIFT_KIT_PILLAR_HEIGHT = 4.4;

/** How far a rising pillar is out of the floor (0 buried .. 1 up), with a
 *  small overshoot-free settle: fast out, slow last foot. */
export function riftKitPillarRise(
  phase: 'rise' | 'stand' | 'rubble',
  remaining: number,
  total: number,
): number {
  if (phase !== 'rise') return 1;
  const p = progress(remaining, total);
  return 1 - (1 - p) ** 2.4;
}

/** The rumble jitter (yards) of a pillar grinding up out of the floor. */
export function riftKitPillarRumble(
  rise: number,
  time: number,
  seed: number,
  calm: boolean,
): number {
  if (calm || rise >= 1) return 0;
  return 0.06 * (1 - rise) * Math.sin(time * 53 + seed * 3.1);
}

// ---------------------------------------------------------------- charge

export interface RiftKitLanePlan {
  /** Lane length (yards). */
  len: number;
  /** rotation.y that turns the lane mesh's +x onto the lane. */
  angle: number;
  /** The fill racing from him to the end (a cast bar on the floor), 0..1. */
  fill: number;
  /** The lane body's opacity. */
  body: number;
  /** The edge rims' opacity (the exact width: the actionable read). */
  rim: number;
  /** 0 gold .. 1 blood red (heats as the mark runs out). */
  heat: number;
  /** Chevron scroll speed (yards per second). */
  flow: number;
}

/** Riftsunder Charge's lane. Mark: it tracks the prey and heats toward red,
 *  its fill racing to the end; rush: locked, white-hot rims, chevrons racing;
 *  recover: the spent lane fades out (where he just ran); dazed: no lane. */
export function riftKitChargeLaneInto(
  out: RiftKitLanePlan,
  phase: 'mark' | 'rush' | 'dazed' | 'recover',
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  remaining: number,
  total: number,
  time: number,
  calm: boolean,
): RiftKitLanePlan {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  out.len = Math.hypot(dx, dz);
  out.angle = Math.atan2(-dz, dx);
  const p = progress(remaining, total);
  if (phase === 'mark') {
    const pulse = calm ? 1 : 0.88 + 0.12 * Math.sin(time * Math.PI * 2 * (1.5 + 5 * p));
    out.fill = p;
    out.body = 0.2 + 0.2 * p;
    // Bright from the first frame: the exact width is the actionable read.
    out.rim = Math.min(1, 0.9 * pulse + 0.15);
    out.heat = smooth(p);
    out.flow = 3 + 9 * p;
    return out;
  }
  if (phase === 'rush') {
    out.fill = 1;
    out.body = 0.38 * (1 - 0.5 * p);
    out.rim = 1 - 0.4 * p;
    out.heat = 1;
    out.flow = 22;
    return out;
  }
  if (phase === 'recover') {
    out.fill = 1;
    out.body = 0.2 * (1 - p);
    out.rim = 0.6 * (1 - p);
    out.heat = 1;
    out.flow = 0;
    return out;
  }
  out.fill = 0;
  out.body = 0;
  out.rim = 0;
  out.heat = 1;
  out.flow = 0;
  return out;
}

/** Chevron `i` of `n` along a lane `len` long: yards from the start, scrolled
 *  by the flow. Wraps inside the lane (never drawn past its end). */
export function riftKitChevronAlong(
  i: number,
  spacing: number,
  len: number,
  scroll: number,
): number {
  if (!(len > 0)) return 0;
  const span = Math.max(spacing, Math.floor(len / spacing) * spacing);
  const v = (i * spacing + scroll) % span;
  return v < 0 ? v + span : v;
}

// ---------------------------------------------------------------- corruption

export interface RiftKitCorruptionLook {
  /** value / max, 0..1. */
  k: number;
  /** Nothing draws below the threshold (a fresh bar is invisible). */
  shown: boolean;
  /** The ink pool at the feet (opacity, radius in yards). */
  ink: number;
  inkRadius: number;
  /** The glowing veins through it. */
  veins: number;
  /** 0..1 past ~60 %: the stronger read (shroud, aura, pressure ring). */
  heavy: number;
  /** 0..1 in the last stretch before a rupture (the red shift). */
  urgency: number;
  /** Writhing tendrils round the body (0..5) and their height share. */
  tendrils: number;
  tendrilHeight: number;
  /** The dark shroud hugging the body. */
  shroud: number;
  /** The pressure ring tightening as the bar nears full (yards). */
  ringRadius: number;
  /** Pulse rate (Hz). */
  pulseHz: number;
}

/** Hidden under this share of the bar. */
export const RIFT_KIT_CORRUPTION_SHOWN = 0.04;
/** The stronger read starts here. */
export const RIFT_KIT_CORRUPTION_HEAVY = 0.6;
/** The most tendrils round one player (the last stretch before a rupture). */
export const RIFT_KIT_CORRUPTION_TENDRILS = 9;

/** One player's corruption: subtle ink and a couple of short tendrils while
 *  it is low, growing with the bar; past ~60 % a dark shroud, more and taller
 *  tendrils and a tightening pressure ring; the last stretch shifts red. */
export function riftKitCorruptionLookInto(
  out: RiftKitCorruptionLook,
  value: number,
  max: number,
): RiftKitCorruptionLook {
  const k = max > 0 ? clamp01(value / max) : 0;
  out.k = k;
  out.shown = k >= RIFT_KIT_CORRUPTION_SHOWN;
  // The heavy read ramps in over the next ~20 % so a bar at 80 % already
  // reads at nearly full strength, not halfway.
  const heavy = smooth((k - RIFT_KIT_CORRUPTION_HEAVY) / 0.22);
  out.heavy = heavy;
  out.urgency = clamp01((k - 0.85) / 0.15);
  out.ink = Math.min(0.95, 0.35 + 0.45 * k + 0.15 * heavy);
  out.inkRadius = 0.6 + 0.9 * k + 0.45 * heavy + 0.25 * out.urgency;
  out.veins = 0.3 + 0.45 * k + 0.25 * heavy;
  out.tendrils =
    k < 0.15
      ? 0
      : k < RIFT_KIT_CORRUPTION_HEAVY
        ? k < 0.38
          ? 2
          : 3
        : out.urgency > 0
          ? RIFT_KIT_CORRUPTION_TENDRILS
          : RIFT_KIT_CORRUPTION_TENDRILS - 2;
  out.tendrilHeight = 0.22 + 0.5 * k + 0.35 * heavy + 0.15 * out.urgency;
  out.shroud = 0.65 * Math.sqrt(heavy) + 0.1 * out.urgency;
  out.ringRadius = 2.1 - 1.2 * smooth((k - RIFT_KIT_CORRUPTION_HEAVY) / 0.4);
  out.pulseHz = 0.7 + 1.2 * heavy + 4 * out.urgency;
  return out;
}

// ---------------------------------------------------------------- pools

export interface RiftKitPoolLook {
  /** Radius multiplier (the splash spreading in, a slight shrink at the end). */
  scale: number;
  /** Overall opacity (fades over the last 1.5 s). */
  alpha: number;
  /** The teal rim's opacity (the readable edge). */
  rim: number;
}

/** A corruption pool: spreads in over 0.6 s, holds with a slow rim breath,
 *  fades over its last 1.5 s. */
export function riftKitPoolLookInto(
  out: RiftKitPoolLook,
  remaining: number,
  total: number,
  time: number,
  calm: boolean,
): RiftKitPoolLook {
  const elapsed = Math.max(0, total - remaining);
  const spread = smooth(elapsed / 0.6);
  const fade = clamp01(remaining / 1.5);
  out.scale = (0.35 + 0.65 * spread) * (0.9 + 0.1 * fade);
  out.alpha = fade;
  out.rim = (calm ? 0.6 : 0.52 + 0.12 * Math.sin(time * 1.9)) * fade * (0.4 + 0.6 * spread);
  return out;
}

// ---------------------------------------------------------------- tentacle

/** Spine points per tentacle (rings of the tube). */
export const RIFT_KIT_TENTACLE_POINTS = 14;
/** Tentacle length in yards. */
export const RIFT_KIT_TENTACLE_LENGTH = 5.2;
/** Root radius in yards (it tapers to a point). */
export const RIFT_KIT_TENTACLE_ROOT = 0.58;

export interface RiftKitTentacleWarn {
  /** The fill's front as a share of the radius. */
  fill: number;
  /** The rim's opacity (the exact radius). */
  rim: number;
  /** The floor cracking open: the veins' scale share and brightness. */
  crack: number;
  /** The dark water swelling inside. */
  well: number;
}

export function riftKitTentacleWarnInto(
  out: RiftKitTentacleWarn,
  remaining: number,
  total: number,
  time: number,
  calm: boolean,
): RiftKitTentacleWarn {
  const p = progress(remaining, total);
  const pulse = calm ? 1 : 0.8 + 0.2 * Math.sin(time * Math.PI * 2 * (1.4 + 6 * p * p));
  out.fill = p;
  out.rim = Math.min(1, (0.72 + 0.28 * p) * pulse + 0.1);
  out.crack = smooth(p * 1.15);
  out.well = 0.35 + 0.4 * p;
  return out;
}

/** The tentacle's spine at `elapsed` seconds into its slam (`total` long),
 *  written into `out` (RIFT_KIT_TENTACLE_POINTS xyz, relative to the burrow,
 *  y up). It bursts up straight (the hit), curls its tip into a hook and
 *  sways, then sinks back into the floor over the last 0.4 s. `yaw` is the
 *  direction it curls toward, `seed` its sway. */
export function riftKitTentacleSpineInto(
  out: Float32Array,
  elapsed: number,
  total: number,
  yaw: number,
  seed: number,
  calm: boolean,
): Float32Array {
  const n = RIFT_KIT_TENTACLE_POINTS;
  const t = Math.max(0, elapsed);
  // Burst: an ease-out-back so it overshoots a touch and settles.
  const b = clamp01(t / 0.16);
  const c1 = 1.70158;
  const burst = 1 + (c1 + 1) * (b - 1) ** 3 + c1 * (b - 1) ** 2;
  const length = RIFT_KIT_TENTACLE_LENGTH * Math.max(0.05, burst);
  const sink = smooth((t - (total - 0.4)) / 0.4) * RIFT_KIT_TENTACLE_LENGTH * 1.05;
  const curl = 0.15 + 0.85 * smooth((t - 0.1) / 0.55);
  const swayT = calm ? 0 : t;
  const ux = Math.sin(yaw);
  const uz = Math.cos(yaw);
  // Out of the bend plane (horizontal, perpendicular to the curl direction).
  const bx = uz;
  const bz = -ux;
  const ds = length / (n - 1);
  let x = 0;
  let y = -sink;
  let z = 0;
  out[0] = x;
  out[1] = y;
  out[2] = z;
  for (let i = 1; i < n; i++) {
    const s = i / (n - 1);
    // Bend from vertical: gentle at the root, hooked at the tip.
    const theta =
      curl * Math.PI * (0.18 * s + 1.05 * s * s * s) +
      0.22 * s * Math.sin(swayT * 2.7 - s * 3.2 + seed);
    const lateral = 0.32 * s * s * Math.sin(swayT * 1.9 + seed * 1.7);
    x += ds * Math.sin(theta) * ux;
    z += ds * Math.sin(theta) * uz;
    y += ds * Math.cos(theta);
    const o = i * 3;
    out[o] = x + bx * lateral;
    out[o + 1] = y;
    out[o + 2] = z + bz * lateral;
  }
  return out;
}

/** The tube radius at share `s` along the tentacle (0 root .. 1 tip). */
export function riftKitTentacleRadius(s: number): number {
  return RIFT_KIT_TENTACLE_ROOT * (1 - 0.94 * clamp01(s)) ** 0.85 + 0.025;
}
