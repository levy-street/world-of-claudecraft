// Tholaris's reflection VFX planning (src/render/rift_kit_reflection_core.ts):
// the countdown ring closes in and warns before the collapse, the tether heats
// up with it, and the void rift tears open through his cast.
import { describe, expect, it } from 'vitest';
import {
  RIFT_KIT_REFLECTION_CLOCK_MAX,
  RIFT_KIT_REFLECTION_CLOCK_MIN,
  RIFT_KIT_REFLECTION_WARN_SEC,
  riftKitReflectionClockInto,
  riftKitReflectionRiftInto,
  riftKitReflectionTetherAlpha,
  riftKitReflectionTetherWidth,
} from '../src/render/rift_kit_reflection_core';

describe("Tholaris's reflection countdown", () => {
  const clock = () => ({ radius: 0, alpha: 0, urgency: 0 });

  it('closes from the full ring to the tight one over the hunt', () => {
    expect(riftKitReflectionClockInto(clock(), 20, 20, 0, false).radius).toBeCloseTo(
      RIFT_KIT_REFLECTION_CLOCK_MAX,
    );
    expect(riftKitReflectionClockInto(clock(), 0, 20, 0, false).radius).toBeCloseTo(
      RIFT_KIT_REFLECTION_CLOCK_MIN,
    );
    let last = Infinity;
    for (let left = 20; left >= 0; left -= 0.5) {
      const r = riftKitReflectionClockInto(clock(), left, 20, 0, false).radius;
      expect(r).toBeLessThanOrEqual(last);
      last = r;
    }
  });

  it('is calm until the warning window, then urgent, and never fades out of sight', () => {
    expect(riftKitReflectionClockInto(clock(), 12, 20, 0, false).urgency).toBe(0);
    expect(
      riftKitReflectionClockInto(clock(), RIFT_KIT_REFLECTION_WARN_SEC / 2, 20, 0, false).urgency,
    ).toBeCloseTo(0.5);
    expect(riftKitReflectionClockInto(clock(), 0, 20, 0, false).urgency).toBe(1);
    for (let t = 0; t < 3; t += 0.05) {
      for (const left of [15, 3, 0.5]) {
        const c = riftKitReflectionClockInto(clock(), left, 20, t, false);
        expect(c.alpha).toBeGreaterThanOrEqual(0.55);
        expect(c.alpha).toBeLessThanOrEqual(1);
      }
    }
  });

  it('the tether is always readable and heats up with the countdown', () => {
    expect(riftKitReflectionTetherAlpha(0)).toBeGreaterThan(0.5);
    expect(riftKitReflectionTetherAlpha(1)).toBeGreaterThan(riftKitReflectionTetherAlpha(0));
    expect(riftKitReflectionTetherWidth(1)).toBeGreaterThan(riftKitReflectionTetherWidth(0));
  });

  it('the rift tears open early in the cast and its light climbs as the reflection steps out', () => {
    const rift = { radius: 0, height: 0, alpha: 0 };
    const start = { ...riftKitReflectionRiftInto(rift, 1.5, 1.5) };
    const early = { ...riftKitReflectionRiftInto(rift, 1, 1.5) };
    const end = { ...riftKitReflectionRiftInto(rift, 0, 1.5) };
    expect(early.radius).toBeGreaterThan(start.radius);
    expect(end.radius).toBeCloseTo(1.4);
    expect(end.height).toBeGreaterThan(early.height);
    expect(end.alpha).toBeGreaterThan(start.alpha);
  });
});
