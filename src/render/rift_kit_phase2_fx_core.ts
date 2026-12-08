// Pure planning for the phase-2 ranked-rift kit painters (Kaelvyr
// rift_kit_frost_fx.ts, Zhyra rift_kit_venom_fx.ts, Ossenth
// rift_kit_necro_fx.ts, Mavrok rift_kit_ember_fx.ts). Three/DOM/i18n-free and
// deterministic: the cone fan the frost telegraph draws, the spider shadow's
// silhouette, and every per-frame look (urgency, sweeps, flares, shimmer,
// heat) lives here so tests/rift_kit_phase2_fx_core.test.ts pins it.
//
// Fairness: the actionable reads (the heart ring, the strike telegraphs, the
// spider shadow, the silk threads, the divide side markers, the overheat
// flames) are REQUIRED layers in rift_boss_kit_fx_core.ts and draw on every
// preset; these plans never fade one below a readable floor.

import { riftKitProgress, riftKitSmooth } from './rift_boss_kit_fx_core';

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

// ---------------------------------------------------------------- cone fan

/** Segments of the cone telegraph's rim arc. */
export const RIFT_KIT_FAN_SEGMENTS = 32;

/** Floats one fan geometry needs (`segments` triangles x 3 vertices x xyz). */
export function riftKitFanFloats(segments: number): number {
  return segments * 9;
}

/** A unit-radius filled sector in the XZ plane, forward = +Z, total width
 *  `arc` radians, as `segments` non-indexed triangles (centre, rim i, rim
 *  i+1). A mesh with rotation.y = facing points it along atan2(dx, dz). */
export function riftKitFanInto(out: Float32Array, arc: number, segments: number): Float32Array {
  const half = Math.max(0.01, Math.min(Math.PI, arc / 2));
  for (let i = 0; i < segments; i++) {
    const a0 = -half + (2 * half * i) / segments;
    const a1 = -half + (2 * half * (i + 1)) / segments;
    const o = i * 9;
    out[o] = 0;
    out[o + 1] = 0;
    out[o + 2] = 0;
    out[o + 3] = Math.sin(a0);
    out[o + 4] = 0;
    out[o + 5] = Math.cos(a0);
    out[o + 6] = Math.sin(a1);
    out[o + 7] = 0;
    out[o + 8] = Math.cos(a1);
  }
  return out;
}

/** Floats one fan rim band needs (arc band + the two side edges, 2 tris per quad). */
export function riftKitFanRimFloats(segments: number): number {
  return (segments + 2) * 18;
}

/** The sector's OUTLINE as a band of unit-ish width: the outer arc from
 *  `inner` to 1, plus both straight sides as strips `sideWidth` wide (unit
 *  space), so the cone's edge reads as a bright rim, not a hairline. */
export function riftKitFanRimInto(
  out: Float32Array,
  arc: number,
  segments: number,
  inner: number,
  sideWidth: number,
): Float32Array {
  const half = Math.max(0.01, Math.min(Math.PI, arc / 2));
  let o = 0;
  const quad = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    cx: number,
    cz: number,
    dx: number,
    dz: number,
  ): void => {
    // a-b outer edge, c-d inner edge: tris (a, b, c) and (b, d, c)
    out.set([ax, 0, az, bx, 0, bz, cx, 0, cz, bx, 0, bz, dx, 0, dz, cx, 0, cz], o);
    o += 18;
  };
  for (let i = 0; i < segments; i++) {
    const a0 = -half + (2 * half * i) / segments;
    const a1 = -half + (2 * half * (i + 1)) / segments;
    quad(
      Math.sin(a0),
      Math.cos(a0),
      Math.sin(a1),
      Math.cos(a1),
      Math.sin(a0) * inner,
      Math.cos(a0) * inner,
      Math.sin(a1) * inner,
      Math.cos(a1) * inner,
    );
  }
  // The two straight sides: a strip along each edge ray, offset inward.
  for (const sign of [-1, 1]) {
    const a = sign * half;
    const ex = Math.sin(a);
    const ez = Math.cos(a);
    // inward normal (toward the sector's middle)
    const nx = -sign * Math.cos(a) * sideWidth;
    const nz = sign * Math.sin(a) * sideWidth;
    // A sliver from the apex out to the arc band's inner edge (the band covers
    // the rest), tapering to the apex so no vertex leaves the unit sector.
    quad(ex * inner, ez * inner, 0, 0, ex * inner + nx, ez * inner + nz, 0, 0);
  }
  return out;
}

/** The fill sweep of a telegraph over its cast: 0 at the start, 1 the moment
 *  it lands (smoothstep, with a small head start so it never reads empty). */
export function riftKitStrikeSweep(remaining: number, total: number): number {
  return 0.06 + 0.94 * riftKitSmooth(riftKitProgress(remaining, total));
}

// ---------------------------------------------------------------- heart

export interface RiftKitHeartPlan {
  /** 0 calm .. 1 about to shatter (held / holdLimit, eased). */
  urgency: number;
  /** Pulse rate of the crystal and ring (Hz): a heartbeat that quickens. */
  beatHz: number;
  /** Crystal scale (yards). */
  crystal: number;
  /** The ground ring's radius (yards): it closes in as the hold runs out. */
  ring: number;
  /** 0..1 heartbeat envelope at `time` (a sharp lub, a soft dub). */
  beat: number;
}

/** The Frozen Heart's look on its carrier this frame. `power` is the sim's
 *  live chill multiplier (>= 1): the crystal swells with it. */
export function riftKitHeartPlanInto(
  out: RiftKitHeartPlan,
  held: number,
  holdLimit: number,
  power: number,
  time: number,
): RiftKitHeartPlan {
  const u = holdLimit > 0 ? clamp01(held / holdLimit) : 0;
  out.urgency = u * u;
  out.beatHz = 0.9 + 2.6 * out.urgency;
  const swell = clamp01((Math.max(1, power) - 1) / 3);
  out.crystal = 0.32 + 0.22 * swell;
  out.ring = 2.4 - 1.3 * u;
  const phase = (time * out.beatHz) % 1;
  const lub = phase < 0.14 ? Math.sin((phase / 0.14) * Math.PI) : 0;
  const dub =
    phase >= 0.22 && phase < 0.36 ? 0.55 * Math.sin(((phase - 0.22) / 0.14) * Math.PI) : 0;
  out.beat = Math.max(lub, dub);
  return out;
}

/** A point on the heart's pass arc at t (0..1): a lob that peaks `lift`
 *  yards above the straight line between the two chests. */
export function riftKitArcPointInto(
  out: { x: number; y: number; z: number },
  t: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  lift: number,
): { x: number; y: number; z: number } {
  const c = clamp01(t);
  out.x = ax + (bx - ax) * c;
  out.z = az + (bz - az) * c;
  out.y = ay + (by - ay) * c + Math.sin(c * Math.PI) * lift;
  return out;
}

// ---------------------------------------------------------------- ambush

export interface RiftKitShadowPlan {
  /** Shadow silhouette scale (yards, the spider's half-span). */
  size: number;
  /** Shadow darkness (normal-blended opacity). */
  dark: number;
  /** Danger rim opacity. */
  rim: number;
  /** 0..1 lock flare (the last chance). */
  flare: number;
  /** Leg sway (radians) for the silhouette's slow creep. */
  sway: number;
}

/** The spider shadow on the floor. Grows in while she climbs, creeps while
 *  it stalks, flares hot while it locks. The rim never drops below a readable
 *  floor once the shadow is down. */
export function riftKitShadowPlanInto(
  out: RiftKitShadowPlan,
  phase: 'climb' | 'stalk' | 'lock' | 'drop',
  remaining: number,
  total: number,
  radius: number,
  time: number,
  calm: boolean,
): RiftKitShadowPlan {
  const p = riftKitProgress(remaining, total);
  const base = Math.max(1.5, radius * 1.25);
  out.sway = calm ? 0 : Math.sin(time * 5.5) * 0.12;
  if (phase === 'climb') {
    const s = riftKitSmooth(p);
    out.size = base * (0.45 + 0.55 * s);
    out.dark = 0.3 + 0.5 * s;
    out.rim = 0.35 + 0.35 * s;
    out.flare = 0;
    return out;
  }
  if (phase === 'stalk') {
    out.size = base;
    out.dark = 0.84;
    out.rim = 0.62 + 0.18 * Math.sin(time * 4);
    out.flare = 0;
    return out;
  }
  if (phase === 'lock') {
    const pulse = calm ? 1 : 0.75 + 0.25 * Math.sin(time * 22);
    out.size = base * (1 - 0.1 * p);
    out.dark = 0.93;
    out.rim = 1;
    out.flare = (0.55 + 0.45 * p) * pulse;
    out.sway = 0;
    return out;
  }
  out.size = base;
  out.dark = 0.6 * (1 - p);
  out.rim = 0;
  out.flare = 0;
  return out;
}

/** Floats the spider shadow silhouette needs. */
export const RIFT_KIT_SPIDER_FLOATS = (16 + 8 * 4) * 9;

/** A spider's silhouette on the floor, unit half-span, forward = +Z, as flat
 *  non-indexed triangles: an abdomen and head (two 8-sided ellipses) and
 *  eight jointed legs (two tapering segments each). Built once. */
export function riftKitSpiderShadowInto(out: Float32Array): Float32Array {
  let o = 0;
  const tri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number): void => {
    out[o++] = ax;
    out[o++] = 0;
    out[o++] = az;
    out[o++] = bx;
    out[o++] = 0;
    out[o++] = bz;
    out[o++] = cx;
    out[o++] = 0;
    out[o++] = cz;
  };
  const ellipse = (cz: number, rx: number, rz: number): void => {
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2;
      const a1 = ((i + 1) / 8) * Math.PI * 2;
      tri(
        0,
        cz,
        Math.sin(a0) * rx,
        cz + Math.cos(a0) * rz,
        Math.sin(a1) * rx,
        cz + Math.cos(a1) * rz,
      );
    }
  };
  ellipse(-0.28, 0.3, 0.38); // abdomen
  ellipse(0.16, 0.2, 0.2); // head
  const seg = (ax: number, az: number, bx: number, bz: number, w0: number, w1: number): void => {
    const dx = bx - ax;
    const dz = bz - az;
    const d = Math.hypot(dx, dz) || 1;
    const nx = -dz / d;
    const nz = dx / d;
    tri(ax + nx * w0, az + nz * w0, ax - nx * w0, az - nz * w0, bx + nx * w1, bz + nz * w1);
    tri(ax - nx * w0, az - nz * w0, bx - nx * w1, bz - nz * w1, bx + nx * w1, bz + nz * w1);
  };
  for (let i = 0; i < 4; i++) {
    const fwd = 0.12 - i * 0.1; // hip z along the head
    const spread = (0.95 - i * 0.42) * 1.05; // leg sweep angle
    for (const side of [-1, 1]) {
      const hx = side * 0.14;
      const kx = side * (0.55 + 0.05 * i);
      const kz = fwd + Math.cos(spread) * 0.35;
      const fx = side * (0.95 - 0.04 * i);
      const fz = fwd + Math.cos(spread) * 0.85 - (i >= 2 ? 0.25 : 0);
      seg(hx, fwd, kx, kz, 0.045, 0.035);
      seg(kx, kz, fx, fz, 0.035, 0.012);
    }
  }
  return out;
}

// ---------------------------------------------------------------- threads

export interface RiftKitThreadLook {
  /** 0..1 of the thread drawn from its first anchor (it spins out while weaving). */
  length: number;
  /** Core line opacity (the fair read: never below RIFT_KIT_THREAD_MIN_CORE once set). */
  core: number;
  /** Soft sheen opacity round the strand. */
  halo: number;
  /** The specular highlight sliding along the silk: opacity, and where it is
   *  (0..1 from the first anchor). */
  glint: number;
  glintAt: number;
  /** Strand width multiplier (1 at range, thicker when the player is close). */
  width: number;
}

/** The faintest a set thread's core may draw: subtle, but always findable. */
export const RIFT_KIT_THREAD_MIN_CORE = 0.42;
/** Within this many yards of a strand the local player sees it at full
 *  shimmer; past RIFT_KIT_THREAD_FAR it rests at its subtle floor. */
export const RIFT_KIT_THREAD_NEAR = 1.5;
export const RIFT_KIT_THREAD_FAR = 6;

/** 0..1 how close (px, pz) stands to the strand a-b: 1 within
 *  RIFT_KIT_THREAD_NEAR yards, 0 past RIFT_KIT_THREAD_FAR, smooth between. */
export function riftKitThreadNearness(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? clamp01(((px - ax) * dx + (pz - az) * dz) / len2) : 0;
  const d = Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  return (
    1 - riftKitSmooth((d - RIFT_KIT_THREAD_NEAR) / (RIFT_KIT_THREAD_FAR - RIFT_KIT_THREAD_NEAR))
  );
}

/** One silk thread's look: it spins out while the web weaves, then rests as a
 *  thin strand with a slow glint sliding along it. `near` (0..1, the local
 *  player's riftKitThreadNearness) brings the shimmer up: a hidden hazard at
 *  range, plain within a few yards. */
export function riftKitThreadLookInto(
  out: RiftKitThreadLook,
  phase: 'weave' | 'set',
  remaining: number,
  total: number,
  index: number,
  time: number,
  calm: boolean,
  near = 0,
): RiftKitThreadLook {
  const n = clamp01(near);
  const slide = calm ? 0.5 : (time * 0.38 + index * 0.37) % 1;
  out.glintAt = slide;
  if (phase === 'weave') {
    const p = riftKitSmooth(riftKitProgress(remaining, total));
    out.length = 0.08 + 0.92 * p;
    out.core = 0.25 + 0.35 * p;
    out.halo = 0.04 + 0.06 * p;
    out.glint = 0.5 * p;
    out.glintAt = out.length;
    out.width = 1;
    return out;
  }
  const shimmer = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 2.3 + index * 1.7);
  out.length = 1;
  out.core = Math.min(1, RIFT_KIT_THREAD_MIN_CORE + 0.12 * shimmer + 0.45 * n);
  out.halo = 0.03 + 0.04 * shimmer + 0.22 * n;
  // The glint swells in the middle of its run, brighter close up.
  out.glint = (0.35 + 0.55 * n) * Math.sin(slide * Math.PI);
  out.width = 1 + 0.8 * n;
  return out;
}

export interface RiftKitThreadRecoil {
  /** How far each half still reaches from its anchor (share of the strand). */
  reach: number;
  /** Sideways curl of the recoiling end (yards). */
  curl: number;
  /** Opacity (fades out). */
  alpha: number;
}

/** Seconds a snapped strand takes to whip back to its anchors and fade. */
export const RIFT_KIT_THREAD_RECOIL_SEC = 0.7;

/** A snapped strand `age` seconds after it broke: both halves whip back
 *  toward their anchors (fast, then easing), curling, and fade out. */
export function riftKitThreadRecoilInto(
  out: RiftKitThreadRecoil,
  age: number,
): RiftKitThreadRecoil {
  const p = clamp01(age / RIFT_KIT_THREAD_RECOIL_SEC);
  const e = 1 - (1 - p) * (1 - p) * (1 - p);
  out.reach = 0.5 - 0.44 * e;
  out.curl = Math.sin(p * Math.PI) * 0.6;
  out.alpha = age >= RIFT_KIT_THREAD_RECOIL_SEC ? 0 : (1 - p) ** 1.4;
  return out;
}

/** Floats one web tuft (an anchor's tiny radial web) needs. */
export const RIFT_KIT_WEB_TUFT_FLOATS = (7 + 7 * 2) * 18;

/** A small radial web at a strand's anchor, unit radius in the XZ plane: seven
 *  spokes and two rings of thin strips (the rings as chords between spokes),
 *  as non-indexed triangles. Built once. */
export function riftKitWebTuftInto(out: Float32Array): Float32Array {
  let o = 0;
  const strip = (ax: number, az: number, bx: number, bz: number, w: number): void => {
    const dx = bx - ax;
    const dz = bz - az;
    const d = Math.hypot(dx, dz) || 1;
    const nx = (-dz / d) * w * 0.5;
    const nz = (dx / d) * w * 0.5;
    const v = [
      ax + nx,
      az + nz,
      bx + nx,
      bz + nz,
      ax - nx,
      az - nz,
      bx + nx,
      bz + nz,
      bx - nx,
      bz - nz,
      ax - nx,
      az - nz,
    ];
    for (let i = 0; i < 12; i += 2) {
      out[o++] = v[i];
      out[o++] = 0;
      out[o++] = v[i + 1];
    }
  };
  const spokes = 7;
  const angle = (i: number): number => (i / spokes) * Math.PI * 2 + Math.sin(i * 2.7) * 0.18;
  for (let i = 0; i < spokes; i++) {
    const a = angle(i);
    const len = 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(i * 5.1));
    strip(0, 0, Math.sin(a) * len, Math.cos(a) * len, 0.06);
  }
  for (const r of [0.38, 0.68]) {
    for (let i = 0; i < spokes; i++) {
      const a0 = angle(i);
      const a1 = angle((i + 1) % spokes);
      strip(Math.sin(a0) * r, Math.cos(a0) * r, Math.sin(a1) * r, Math.cos(a1) * r, 0.04);
    }
  }
  return out;
}

// ---------------------------------------------------------------- skeleton

/** The tallest any soul-fire accent on a skeleton player may stand (yards).
 *  Playtest: a body-height flame column sat over the swapped skeleton rig and
 *  hid it; the BODY is the read now, the fire only an accent. */
export const RIFT_KIT_SKELETON_ACCENT_MAX = 0.45;

export interface RiftKitSkeletonAccent {
  /** Eye-socket flame size (yards). */
  eye: number;
  /** Hand flame height (yards) and its opacity. */
  hand: number;
  handAlpha: number;
  /** The faint ground ring's opacity. */
  ring: number;
}

/** The soul-fire accents on a skeleton player: two flickering flames in the
 *  eye sockets, a small flame cupped in each hand, a faint turning ring at the
 *  feet. Every size stays under RIFT_KIT_SKELETON_ACCENT_MAX. */
export function riftKitSkeletonAccentInto(
  out: RiftKitSkeletonAccent,
  time: number,
  seed: number,
  calm: boolean,
): RiftKitSkeletonAccent {
  const f = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 13.7 + seed);
  const g = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 9.1 + seed * 1.7);
  out.eye = 0.05 + 0.025 * f;
  out.hand = Math.min(RIFT_KIT_SKELETON_ACCENT_MAX, 0.26 + 0.1 * g);
  out.handAlpha = 0.75 + 0.2 * g;
  out.ring = 0.32 + 0.08 * f;
  return out;
}

// ---------------------------------------------------------------- divide

/** Which half of the Grave Divide a player is on this window. */
export function riftKitDivideSide(
  id: number,
  skeletonIds: readonly number[],
  livingIds: readonly number[],
): 'bones' | 'living' | null {
  if (skeletonIds.includes(id)) return 'bones';
  if (livingIds.includes(id)) return 'living';
  return null;
}

// ---------------------------------------------------------------- heat

export interface RiftKitHeatPlan {
  /** heat / max, 0..1. */
  frac: number;
  /** At max: the player is burning themselves (the actionable read). */
  burning: boolean;
  /** Flame aura opacity. */
  aura: number;
  /** Flame column height multiplier of the body height. */
  height: number;
  /** Ember emission per second (cosmetic). */
  embersPerSec: number;
}

/** Mavrok's heat on one player. Invisible near zero, a warm shimmer through
 *  the middle, a roaring column at max (the "discharge now" read). */
export function riftKitHeatPlanInto(
  out: RiftKitHeatPlan,
  heat: number,
  max: number,
  time: number,
  calm: boolean,
): RiftKitHeatPlan {
  const frac = max > 0 ? clamp01(heat / max) : 0;
  out.frac = frac;
  out.burning = max > 0 && heat >= max;
  const flicker = calm ? 1 : 0.82 + 0.18 * Math.sin(time * 17 + frac * 5);
  if (out.burning) {
    out.aura = 0.75 * flicker;
    out.height = 1.35;
    out.embersPerSec = 28;
    return out;
  }
  out.aura = frac < 0.08 ? 0 : (0.1 + 0.4 * frac * frac) * flicker;
  out.height = 0.55 + 0.55 * frac;
  out.embersPerSec = frac < 0.3 ? 0 : 4 + 14 * frac;
  return out;
}

// ---------------------------------------------------------------- tether (phase-1 fix)

export interface RiftKitTetherLook {
  /** Parallel forked arcs between the two bodies (3 fresh .. 5 about to
   *  blow; a strained link sheds them down to 2). */
  strands: number;
  /** The lead arc's core width (yards): thin, a real filament, never hairline. */
  core: number;
  /** Sideways throw of an arc as a fraction of the link length (wild when
   *  hot, pulled taut as the pair nears the break distance). */
  jag: number;
  /** Forked branches off each arc. */
  branches: number;
  /** 0 storm blue .. 1 white-hot violet: the colour climbs with the timer. */
  heat: number;
  /** 0 slack .. 1 at the break distance: the link strains, flickers, frays. */
  strain: number;
  /** Soft glow sheath radius (yards) and opacity round the whole link. */
  glow: number;
  glowAlpha: number;
  /** Small arcs crawling over each linked body. */
  crackles: number;
  /** Seconds between end spark bursts (shorter as it heats). */
  burstEvery: number;
  /** Shackle ring spin (rad/s) on both slowed bodies. */
  shackleSpin: number;
}

/** Below this core width the lead arc would vanish at range (the readable floor). */
export const RIFT_KIT_TETHER_MIN_CORE = 0.026;

/** The Lightning Tether's look from its intensity (riftKitTetherIntensity,
 *  0 fresh .. 1 about to overload) and stretch (0 slack .. 1 at the break
 *  distance). Hotter = more arcs, wilder, more forks, hotter colour; a link
 *  near its break distance pulls taut, thins and sheds arcs (the "almost
 *  there" read) but never drops below two arcs or the readable core floor. */
export function riftKitTetherLookInto(
  out: RiftKitTetherLook,
  intensity: number,
  stretch: number,
  calm: boolean,
): RiftKitTetherLook {
  const k = clamp01(intensity);
  const s = clamp01(stretch);
  const strain = clamp01((s - 0.6) / 0.4);
  out.strain = strain;
  out.heat = k;
  out.strands = Math.max(2, 3 + Math.round(2 * k) - Math.round(2 * strain));
  out.core = Math.max(RIFT_KIT_TETHER_MIN_CORE, (0.04 + 0.025 * k) * (1 - 0.45 * s));
  out.jag = (0.16 + 0.1 * k) * (1 - 0.6 * s);
  out.branches = Math.max(0, 1 + Math.round(2 * k) - Math.round(strain));
  out.glow = 0.16 + 0.14 * k;
  out.glowAlpha = (0.1 + 0.14 * k) * (1 - 0.5 * strain);
  out.crackles = 2 + Math.round(3 * k);
  out.burstEvery = calm ? 1.2 : 0.65 - 0.4 * k;
  out.shackleSpin = calm ? 0.4 : 1.6 + 3.4 * k;
  return out;
}

/** The tether's colour at `heat` as 0xRRGGBB: storm blue, through electric
 *  violet at 0.6, to white-hot at 1 (the overload warning in colour). */
export function riftKitTetherColor(heat: number): number {
  const h = clamp01(heat);
  const lerp = (a: number, b: number, t: number): number => {
    const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
    const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
    const bl = (a & 255) + ((b & 255) - (a & 255)) * t;
    return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
  };
  return h < 0.6
    ? lerp(RIFT_KIT_TETHER_COLD, RIFT_KIT_TETHER_VIOLET, h / 0.6)
    : lerp(RIFT_KIT_TETHER_VIOLET, RIFT_KIT_TETHER_WHITE, (h - 0.6) / 0.4);
}

export const RIFT_KIT_TETHER_COLD = 0x3fb2ff;
export const RIFT_KIT_TETHER_VIOLET = 0x9d7bff;
export const RIFT_KIT_TETHER_WHITE = 0xf6f0ff;

// ---------------------------------------------------------------- soul fire

/** Flame tongues in one soul-fire crown (Ossenth's skeletons, Mavrok's heat). */
export const RIFT_KIT_FLAME_TONGUES = 9;
const FLAME_ROWS = 6;
const FLAME_COLS = 3;
const FLAME_QUADS = (FLAME_ROWS - 1) * (FLAME_COLS - 1);

/** Floats one crown's position (and colour) buffer needs: two crossed blades
 *  per tongue, non-indexed triangles. */
export function riftKitFlameCrownFloats(tongues: number): number {
  return tongues * 2 * FLAME_QUADS * 6 * 3;
}

/** A ring of flame tongues round a body (radius 1 at the base, height ~1):
 *  each tongue two crossed tapering blades that lean inward and curl, with a
 *  greyscale vertex colour bright down the blade's spine at its root and black
 *  at its edges and tip. Drawn additive with the vertex colour tinted by the
 *  material colour, it reads as licking flame, never as a cylinder. */
export function riftKitFlameCrownInto(pos: Float32Array, col: Float32Array, tongues: number): void {
  let o = 0;
  const px = new Float32Array(FLAME_ROWS * FLAME_COLS);
  const py = new Float32Array(FLAME_ROWS * FLAME_COLS);
  const pz = new Float32Array(FLAME_ROWS * FLAME_COLS);
  const pc = new Float32Array(FLAME_ROWS * FLAME_COLS);
  for (let i = 0; i < tongues; i++) {
    const jitter = Math.sin(i * 2.3 + 0.7) * 0.3;
    const a = (i / tongues) * Math.PI * 2 + jitter;
    const tall = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(i * 7.1 + 1.3));
    const curl = i % 2 === 0 ? 1 : -1;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let blade = 0; blade < 2; blade++) {
      // across the blade: tangent for one, radial for the other
      const dx = blade === 0 ? -sa : ca;
      const dz = blade === 0 ? ca : sa;
      for (let j = 0; j < FLAME_ROWS; j++) {
        const t = j / (FLAME_ROWS - 1);
        const r = 1 - 0.45 * t;
        const bend = 0.14 * Math.sin(t * Math.PI) * curl;
        const cx = ca * r - sa * bend;
        const cz = sa * r + ca * bend;
        const w = 0.3 * (1 - t) ** 0.7 + 0.015;
        const glow = (1 - t) ** 1.2;
        for (let k = 0; k < FLAME_COLS; k++) {
          const u = k - 1;
          const v = j * FLAME_COLS + k;
          px[v] = cx + dx * w * u;
          py[v] = tall * t;
          pz[v] = cz + dz * w * u;
          pc[v] = u === 0 ? glow : 0;
        }
      }
      for (let j = 0; j < FLAME_ROWS - 1; j++) {
        for (let k = 0; k < FLAME_COLS - 1; k++) {
          const a0 = j * FLAME_COLS + k;
          const a1 = a0 + 1;
          const b0 = a0 + FLAME_COLS;
          const b1 = b0 + 1;
          for (const v of [a0, a1, b0, a1, b1, b0]) {
            pos[o] = px[v];
            pos[o + 1] = py[v];
            pos[o + 2] = pz[v];
            col[o] = col[o + 1] = col[o + 2] = pc[v];
            o += 3;
          }
        }
      }
    }
  }
}
