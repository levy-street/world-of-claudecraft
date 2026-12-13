// Pure planning for Tholaris's Mirror of the Self reflections
// (rift_kit_reflection_fx.ts). Three/DOM-free and deterministic: the void rift
// that opens beside each player during his cast, the countdown ring under a
// hunting reflection, and the tether to its player that heats up as the
// collapse nears. Pinned by tests/rift_kit_reflection_core.test.ts.
//
// Fairness: the rift, the tether (whose reflection is whose) and the
// countdown (when it collapses) are REQUIRED reads on every preset
// (rift_boss_kit_fx_core.ts RIFT_KIT_REQUIRED_LAYERS); only the void wisps
// are garnish.

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

/** The last seconds before a collapse, when the countdown starts to pulse. */
export const RIFT_KIT_REFLECTION_WARN_SEC = 5;

/** The countdown ring's largest and smallest radius (yards). */
export const RIFT_KIT_REFLECTION_CLOCK_MAX = 1.9;
export const RIFT_KIT_REFLECTION_CLOCK_MIN = 0.75;

export interface RiftKitReflectionClock {
  /** Ring radius: it closes in on the body as the time runs out. */
  radius: number;
  /** Ring opacity. */
  alpha: number;
  /** 0 calm, 1 about to collapse (the last RIFT_KIT_REFLECTION_WARN_SEC). */
  urgency: number;
}

/** The countdown ring under a hunting reflection: it shrinks steadily from
 *  the full ring to a tight one, and in the last seconds it brightens and
 *  pulses faster (never below a readable floor). */
export function riftKitReflectionClockInto(
  out: RiftKitReflectionClock,
  remaining: number,
  total: number,
  time: number,
  calm: boolean,
): RiftKitReflectionClock {
  const left = total > 0 ? clamp01(remaining / total) : 0;
  const span = RIFT_KIT_REFLECTION_CLOCK_MAX - RIFT_KIT_REFLECTION_CLOCK_MIN;
  out.radius = RIFT_KIT_REFLECTION_CLOCK_MIN + span * left;
  out.urgency = clamp01(1 - remaining / RIFT_KIT_REFLECTION_WARN_SEC);
  const hz = calm ? 1 : 2 + 6 * out.urgency;
  const pulse = 0.5 + 0.5 * Math.sin(time * hz * Math.PI * 2);
  out.alpha = 0.55 + 0.25 * out.urgency + 0.2 * out.urgency * pulse;
  return out;
}

/** The tether from a reflection to its player: always readable, hotter and
 *  thicker as the collapse nears. */
export function riftKitReflectionTetherWidth(urgency: number): number {
  return 0.035 + 0.04 * clamp01(urgency);
}

export function riftKitReflectionTetherAlpha(urgency: number): number {
  return 0.55 + 0.4 * clamp01(urgency);
}

export interface RiftKitReflectionRift {
  /** The rift's radius on the floor. */
  radius: number;
  /** The crack of light rising out of it (yards). */
  height: number;
  /** Opacity of the rift pieces. */
  alpha: number;
}

/** The void rift opening beside a player during his cast: it tears open fast,
 *  then the light column climbs to body height as the reflection is about to
 *  step out. */
export function riftKitReflectionRiftInto(
  out: RiftKitReflectionRift,
  remaining: number,
  total: number,
): RiftKitReflectionRift {
  const p = total > 0 ? clamp01(1 - remaining / total) : 1;
  const open = clamp01(p / 0.35);
  out.radius = 0.35 + 1.05 * open * open * (3 - 2 * open);
  out.height = 0.4 + 2.2 * p * p;
  out.alpha = 0.45 + 0.5 * p;
  return out;
}
