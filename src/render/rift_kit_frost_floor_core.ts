// Pure planning for Kaelvyr's frozen floor (rift_kit_frost_floor.ts paints
// it): the approach of the Smith Heart raid's Quench Guardian brought onto the
// ranked-rift kit's pooled toolkit, not its subsystems:
// - a frost-crawl telegraph: the mark's floor crystallises from the source
//   outward with the cast (a ragged front racing to the edge), plates and
//   fracture spokes lit behind the front, teeth of ice standing on every edge;
// - on the hit, ice spikes erupt across the struck shape (rolling outward
//   from the source), hold a beat, then sink;
// - a frozen ground decal lingers briefly where it landed, fading out.
//
// Readability: the telegraph's edge, teeth and front draw on every preset
// (the 'frost-telegraph' REQUIRED layer); the spikes and the linger are the
// landed read ('frost-blast'). Three-free, deterministic (a hash, never rng).

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

/** Seconds a landed strike's frozen floor lingers. */
export const RIFT_KIT_FROST_LINGER_SEC = 2.4;
/** Seconds one ice spike lives (rise, hold, sink). */
export const RIFT_KIT_ICE_SPIKE_SEC = 1.6;
/** The most spikes one strike raises. */
export const RIFT_KIT_ICE_SPIKES_MAX = 36;

/** A deterministic hash in [0, 1). */
export function riftKitFrostHash(a: number, b: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

export interface RiftKitFrostLinger {
  /** Overall opacity of the frozen decal. */
  alpha: number;
  /** A white flash over the first beat of the landing (0..1). */
  flash: number;
}

/** The frozen floor `age` seconds after the landing, over `life` seconds: a
 *  bright flash, a solid hold, then a fade. Zero once spent. */
export function riftKitFrostLingerInto(
  out: RiftKitFrostLinger,
  age: number,
  life: number,
): RiftKitFrostLinger {
  if (!(life > 0) || age >= life) {
    out.alpha = 0;
    out.flash = 0;
    return out;
  }
  const p = clamp01(age / life);
  out.flash = age < 0.25 ? 1 - age / 0.25 : 0;
  out.alpha = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
  return out;
}

/** How many spikes a strike of `radius` raises (a nova rings its edge, a cone
 *  fills its sector), capped at RIFT_KIT_ICE_SPIKES_MAX. */
export function riftKitIceSpikeCount(shape: 'cone' | 'nova', radius: number): number {
  const n = Math.round(radius * (shape === 'cone' ? 2.2 : 3));
  return Math.max(4, Math.min(RIFT_KIT_ICE_SPIKES_MAX, n));
}

export interface RiftKitIceSpike {
  /** Offset from the strike origin (yards, world axes). */
  dx: number;
  dz: number;
  /** Spike height (yards) at full rise. */
  height: number;
  /** Lean away from the origin (radians) and the spike's own yaw. */
  tilt: number;
  yaw: number;
  /** Seconds after the landing it erupts (rolls outward from the source). */
  delay: number;
}

/** Spike `i` of `n` for a strike: a nova's spikes ring the outer band, a
 *  cone's fill the sector biased toward its edge. `angle` is the strike's
 *  facing (atan2(dx, dz)), `halfArc` its half width (PI for a nova). */
export function riftKitIceSpikeInto(
  out: RiftKitIceSpike,
  i: number,
  n: number,
  shape: 'cone' | 'nova',
  angle: number,
  halfArc: number,
  radius: number,
  seed: number,
): RiftKitIceSpike {
  const h0 = riftKitFrostHash(i + 0.5, seed);
  const h1 = riftKitFrostHash(i + 7.3, seed * 1.7 + 3);
  const h2 = riftKitFrostHash(i + 13.1, seed * 0.6 + 9);
  let a: number;
  let f: number;
  if (shape === 'nova') {
    a = ((i + 0.35 * h0) / Math.max(1, n)) * Math.PI * 2;
    f = 0.62 + 0.36 * h1;
  } else {
    const half = Math.min(Math.PI, halfArc) * 0.9;
    a = angle + (h0 * 2 - 1) * half;
    f = 0.22 + 0.76 * Math.sqrt(h1);
  }
  const d = f * radius;
  out.dx = Math.sin(a) * d;
  out.dz = Math.cos(a) * d;
  out.height = (0.7 + 1.1 * h2) * (0.55 + 0.45 * f);
  out.tilt = 0.18 + 0.3 * h1;
  out.yaw = a;
  out.delay = 0.2 * f;
  return out;
}

/** A spike's rise factor (0..1) `age` seconds after its strike landed: it
 *  waits out its `delay`, bursts up in 0.1 s with a small overshoot, holds,
 *  then sinks back into the frost by RIFT_KIT_ICE_SPIKE_SEC. */
export function riftKitIceSpikeRise(age: number, delay: number): number {
  const t = age - delay;
  if (t <= 0) return 0;
  const life = RIFT_KIT_ICE_SPIKE_SEC - delay;
  if (t >= life) return 0;
  if (t < 0.1) return (t / 0.1) * 1.12;
  if (t < 0.2) return 1.12 - 0.12 * ((t - 0.1) / 0.1);
  const sinkAt = life * 0.62;
  if (t < sinkAt) return 1;
  return 1 - clamp01((t - sinkAt) / (life - sinkAt)) ** 1.5;
}
