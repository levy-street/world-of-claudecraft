import { describe, expect, it } from 'vitest';
import {
  DRESSING_RANGE_FLOOR,
  DRESSING_RANGE_SHARE,
  ROCK_RANGE_FLOOR,
  ROCK_RANGE_SHARE,
  sizeClassReach,
} from '../src/render/size_range_core';

describe('size range: small things end before big ones', () => {
  it('orders the classes: dressing, then rocks, then the whole range', () => {
    // The rule itself. Trees and buildings keep the whole range (a share of
    // 1), so each smaller class must sit strictly inside the one above it.
    expect(DRESSING_RANGE_SHARE).toBeGreaterThan(0);
    expect(DRESSING_RANGE_SHARE).toBeLessThan(ROCK_RANGE_SHARE);
    expect(ROCK_RANGE_SHARE).toBeLessThan(1);
  });

  it('pins the shipped shares', () => {
    expect(ROCK_RANGE_SHARE).toBe(0.75);
    expect(DRESSING_RANGE_SHARE).toBe(0.55);
  });

  it('gives a sprite-backed class its share of the range', () => {
    expect(sizeClassReach(200, ROCK_RANGE_SHARE, true)).toBe(150);
    expect(sizeClassReach(200, DRESSING_RANGE_SHARE, true)).toBe(200 * DRESSING_RANGE_SHARE);
    expect(sizeClassReach(200, 1, true)).toBe(200);
  });

  it('keeps the whole range where nothing takes over', () => {
    // The lean arm, a failed bake, a kind with no sprite: an early cut there
    // would drop scenery out of clear air, so the share is not applied.
    for (const share of [DRESSING_RANGE_SHARE, ROCK_RANGE_SHARE, 0, 1]) {
      expect(sizeClassReach(200, share, false)).toBe(200);
      expect(sizeClassReach(0, share, false)).toBe(0);
    }
  });

  it('keeps the classes apart at every range a zone can ask for', () => {
    // The layered haze runs a detail range of 130 to 270 yards, trimmed by
    // the governor to as little as 78 percent of that (foliageFogLimit).
    for (const fogLimit of [100, 130, 180, 220, 270]) {
      const dress = sizeClassReach(fogLimit, DRESSING_RANGE_SHARE, true);
      const rock = sizeClassReach(fogLimit, ROCK_RANGE_SHARE, true);
      expect(dress).toBeLessThan(rock);
      expect(rock).toBeLessThan(fogLimit);
      expect(dress).toBeGreaterThan(0);
    }
  });

  it('never hands over nearer than the floor, and never past the range', () => {
    // The Wraithwood draws 130 yards: three quarters is 97, but a boulder on
    // a sprite 97 yards out reads as a flat picture, so the floor holds it.
    expect(sizeClassReach(130, ROCK_RANGE_SHARE, true, ROCK_RANGE_FLOOR)).toBe(ROCK_RANGE_FLOOR);
    expect(sizeClassReach(130, DRESSING_RANGE_SHARE, true, DRESSING_RANGE_FLOOR)).toBe(
      DRESSING_RANGE_FLOOR,
    );
    // A long range is past the floor and takes its share.
    expect(sizeClassReach(270, ROCK_RANGE_SHARE, true, ROCK_RANGE_FLOOR)).toBe(202.5);
    // While the horizon is held in (the entry ramp, unbuilt ground) the
    // class keeps the whole range: no sprite a few yards from the camera.
    expect(sizeClassReach(45, DRESSING_RANGE_SHARE, true, DRESSING_RANGE_FLOOR)).toBe(45);
    expect(sizeClassReach(45, ROCK_RANGE_SHARE, true, ROCK_RANGE_FLOOR)).toBe(45);
    expect(DRESSING_RANGE_FLOOR).toBeLessThan(ROCK_RANGE_FLOOR);
  });

  it('follows the range linearly, so a shrinking range never reorders anything', () => {
    expect(sizeClassReach(270, ROCK_RANGE_SHARE, true) / 270).toBeCloseTo(ROCK_RANGE_SHARE, 12);
    expect(sizeClassReach(130, ROCK_RANGE_SHARE, true) / 130).toBeCloseTo(ROCK_RANGE_SHARE, 12);
    expect(sizeClassReach(0, ROCK_RANGE_SHARE, true)).toBe(0);
  });
});
