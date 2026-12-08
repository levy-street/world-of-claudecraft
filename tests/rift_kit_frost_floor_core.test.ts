import { describe, expect, it } from 'vitest';
import {
  RIFT_KIT_FROST_LINGER_SEC,
  RIFT_KIT_ICE_SPIKE_SEC,
  RIFT_KIT_ICE_SPIKES_MAX,
  riftKitFrostLingerInto,
  riftKitIceSpikeCount,
  riftKitIceSpikeInto,
  riftKitIceSpikeRise,
} from '../src/render/rift_kit_frost_floor_core';
import {
  RIFT_KIT_MIRROR_RUNE_INNER_FLOATS,
  RIFT_KIT_MIRROR_RUNE_OUTER_FLOATS,
  riftKitMirrorRuneInnerInto,
  riftKitMirrorRuneOuterInto,
} from '../src/render/rift_kit_mirror_rune_core';

const spike = () => ({ dx: 0, dz: 0, height: 0, tilt: 0, yaw: 0, delay: 0 });

describe("Kaelvyr's frozen floor", () => {
  it('the landed frost flashes, holds, then fades out by its life', () => {
    const look = { alpha: 0, flash: 0 };
    riftKitFrostLingerInto(look, 0, RIFT_KIT_FROST_LINGER_SEC);
    expect(look.alpha).toBe(1);
    expect(look.flash).toBe(1);
    riftKitFrostLingerInto(look, RIFT_KIT_FROST_LINGER_SEC * 0.3, RIFT_KIT_FROST_LINGER_SEC);
    expect(look.alpha).toBe(1);
    expect(look.flash).toBe(0);
    riftKitFrostLingerInto(look, RIFT_KIT_FROST_LINGER_SEC * 0.8, RIFT_KIT_FROST_LINGER_SEC);
    expect(look.alpha).toBeGreaterThan(0);
    expect(look.alpha).toBeLessThan(1);
    riftKitFrostLingerInto(look, RIFT_KIT_FROST_LINGER_SEC, RIFT_KIT_FROST_LINGER_SEC);
    expect(look.alpha).toBe(0);
  });

  it('a cone raises its spikes inside its sector and reach, a nova rings its edge', () => {
    const angle = 0.6;
    const half = (35 * Math.PI) / 180;
    const n = riftKitIceSpikeCount('cone', 13);
    expect(n).toBeLessThanOrEqual(RIFT_KIT_ICE_SPIKES_MAX);
    for (let i = 0; i < n; i++) {
      const s = riftKitIceSpikeInto(spike(), i, n, 'cone', angle, half, 13, 4.2);
      const d = Math.hypot(s.dx, s.dz);
      expect(d).toBeLessThanOrEqual(13);
      expect(d).toBeGreaterThan(0);
      let off = Math.atan2(s.dx, s.dz) - angle;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      expect(Math.abs(off)).toBeLessThanOrEqual(half);
      expect(s.height).toBeGreaterThan(0.3);
      expect(s.delay).toBeGreaterThanOrEqual(0);
    }
    const m = riftKitIceSpikeCount('nova', 8);
    for (let i = 0; i < m; i++) {
      const s = riftKitIceSpikeInto(spike(), i, m, 'nova', 0, Math.PI, 8, 1.1);
      const d = Math.hypot(s.dx, s.dz);
      expect(d).toBeGreaterThanOrEqual(8 * 0.6);
      expect(d).toBeLessThanOrEqual(8);
    }
  });

  it('the spike plan is deterministic (a hash, never rng)', () => {
    const a = riftKitIceSpikeInto(spike(), 3, 20, 'cone', 0.2, 0.6, 13, 9);
    const b = riftKitIceSpikeInto(spike(), 3, 20, 'cone', 0.2, 0.6, 13, 9);
    expect(a).toEqual(b);
  });

  it('a spike waits its delay, bursts up, holds and sinks back by its life', () => {
    expect(riftKitIceSpikeRise(0.05, 0.1)).toBe(0);
    expect(riftKitIceSpikeRise(0.2, 0.1)).toBeGreaterThan(1);
    expect(riftKitIceSpikeRise(0.6, 0.1)).toBe(1);
    const late = riftKitIceSpikeRise(RIFT_KIT_ICE_SPIKE_SEC - 0.1, 0.1);
    expect(late).toBeGreaterThan(0);
    expect(late).toBeLessThan(1);
    expect(riftKitIceSpikeRise(RIFT_KIT_ICE_SPIKE_SEC, 0.1)).toBe(0);
  });
});

describe("Tholaris's rune circle", () => {
  it('both rune pieces fill their buffers, flat, inside the unit circle', () => {
    for (const [floats, fill] of [
      [RIFT_KIT_MIRROR_RUNE_OUTER_FLOATS, riftKitMirrorRuneOuterInto],
      [RIFT_KIT_MIRROR_RUNE_INNER_FLOATS, riftKitMirrorRuneInnerInto],
    ] as const) {
      const out = fill(new Float32Array(floats).fill(Number.NaN));
      for (let i = 0; i < out.length; i += 3) {
        expect(Number.isFinite(out[i]) && Number.isFinite(out[i + 2])).toBe(true);
        expect(out[i + 1]).toBe(0);
        expect(Math.hypot(out[i], out[i + 2])).toBeLessThanOrEqual(1.0001);
      }
    }
  });
});
