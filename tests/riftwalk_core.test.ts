import { describe, expect, it } from 'vitest';
import {
  RIFTWALK_SHADES,
  RiftwalkPose,
  riftwalkCrystals,
  riftwalkTrailSegments,
} from '../src/render/riftwalk_core';

describe('Riftwalk socket colours and ceremony', () => {
  it('shows only occupied sockets, including duplicates and the Onyx bevel', () => {
    expect(riftwalkCrystals([])).toEqual([]);
    expect(
      riftwalkCrystals([
        'unknown',
        'rift_gem_onyx_s',
        'rift_gem_azure',
        'rift_gem_azure',
        'rift_gem_amber_sss',
      ]),
    ).toEqual([
      { color: 0x161529, edge: 0xc7d5e9, tier: 4 },
      { color: 0x179eff, edge: 0x179eff, tier: 3 },
      { color: 0x179eff, edge: 0x179eff, tier: 3 },
    ]);
    expect(new Set(Object.values(RIFTWALK_SHADES)).size).toBe(10);
  });

  it('forms a fracture, summons stones, circles the player and converges', () => {
    const p = new RiftwalkPose();
    p.set(0.1, false, false);
    expect(p.ring).toBeCloseTo(0.5);
    expect(p.scale).toBe(0);
    p.set(0.35, false, false);
    expect(p.scale).toBeCloseTo(0.5);
    p.set(0.5, false, false);
    expect(p.scale).toBe(1);
    expect(p.angle).toBe(0);
    p.set(0.7, false, false);
    expect(p.angle).toBeGreaterThan(1);
    expect(p.radius).toBeGreaterThan(1);
    expect(p.portal).toBe(0);
    p.set(0.99, false, false);
    expect(p.radius).toBeLessThan(0.05);
    expect(p.portal).toBeGreaterThan(0.99);
    p.set(0.7, false, true);
    expect(p.angle).toBe(0);
  });

  it('opens a smaller arrival and fades it out', () => {
    const p = new RiftwalkPose();
    p.set(0, true, false);
    expect(p.portal).toBe(0.72);
    p.set(0.5, true, false);
    expect(p.portal).toBeCloseTo(0.36);
    expect(p.radius).toBeGreaterThan(0.5);
    p.set(1, true, false);
    expect(p.opacity).toBe(0);
  });

  it('grows trails by gem tier, thinning on low and stopping under reduced motion', () => {
    const tiers = [0, 1, 2, 3, 4, 5, 6];
    expect(tiers.map((t) => riftwalkTrailSegments(t, false, false))).toEqual([
      0, 0, 2, 4, 6, 8, 10,
    ]);
    expect(riftwalkTrailSegments(6, true, false)).toBe(5);
    expect(riftwalkTrailSegments(6, false, true)).toBe(0);
  });
});
