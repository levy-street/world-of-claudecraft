import { describe, expect, it } from 'vitest';
import { advancedDialSeed } from '../src/game/graphics_rebuild_core';
import { type GfxTier, gfxInternalsForTest } from '../src/render/gfx';
import {
  MEADOW_BAND_CELL,
  MEADOW_BAND_FADE_START,
  MEADOW_BAND_RADIUS,
  meadowBandRadius,
} from '../src/render/meadow_tuning';

// The meadow's graphics-level scaling (GfxSettings.meadowDetail): how rich a
// blade tuft is and how far the mid band runs. The tuft shapes per detail are
// pinned in tests/blade_cluster_extras.test.ts; this file pins the band radius
// and which graphics level gets which detail.

const { settingsFor } = gfxInternalsForTest;
const desktopHints = {
  search: '',
  maxTouchPoints: 0,
  coarsePointer: false,
  narrowViewport: false,
  platform: 'other' as const,
};
const TIERS: readonly GfxTier[] = ['low', 'medium', 'high', 'ultra', 'insane'];

describe('meadow band radius per detail', () => {
  it('runs the full 120 yards at detail 2 and 96 at detail 1', () => {
    expect(meadowBandRadius(2)).toBe(MEADOW_BAND_RADIUS);
    expect(meadowBandRadius(2)).toBe(120);
    expect(meadowBandRadius(1)).toBe(96);
  });

  it('gives up only ground the full band was already fading over', () => {
    // The lighter band ends inside the full band's scale-collapse ring, so
    // the ring it drops was never blades at full size, and it stays inside
    // the 90 to 150 yard window the band radius was accepted in.
    expect(meadowBandRadius(1)).toBeGreaterThan(MEADOW_BAND_RADIUS * MEADOW_BAND_FADE_START);
    expect(meadowBandRadius(1)).toBeGreaterThanOrEqual(90);
    expect(meadowBandRadius(1)).toBeLessThan(meadowBandRadius(2));
  });

  it('shrinks the slot pool with the square of the radius', () => {
    // blade_grass_band.ts sizes its grid from the radius; the pool is what
    // the band costs, in slots placed and in tufts drawn.
    const pool = (radius: number) => Math.ceil((radius * 2) / MEADOW_BAND_CELL) ** 2;
    expect(pool(meadowBandRadius(2))).toBe(192 * 192);
    expect(pool(meadowBandRadius(1))).toBe(154 * 154);
    expect(pool(meadowBandRadius(1)) / pool(meadowBandRadius(2))).toBeLessThan(0.65);
  });
});

describe('meadow detail per graphics level', () => {
  it('gives the full meadow to ultra and insane and the lighter one below', () => {
    expect(TIERS.map((tier) => settingsFor(tier, desktopHints).meadowDetail)).toEqual([
      1, 1, 1, 2, 2,
    ]);
    // High is the only level where the lighter meadow is drawn: the levels
    // under it have no blade carpet, and the band rides the carpet's gate.
    expect(TIERS.map((tier) => settingsFor(tier, desktopHints).bladeCarpetRadius > 0)).toEqual([
      false,
      false,
      true,
      true,
      true,
    ]);
  });

  it('follows the Advanced Foliage Density dial: levels 0 and 1 lighter, 2 and 3 full', () => {
    const adv = (foliageDensity: number) =>
      settingsFor('high', { ...desktopHints, graphicsPreset: 5, foliageDensity });
    // the stored dial values for levels 0 to 3 (gfx.ts levelOf)
    expect([0, 0.5, 1, 2].map((value) => adv(value).meadowDetail)).toEqual([1, 1, 2, 2]);
    // An Advanced mix that has never stored the dial reads level 2, the full
    // meadow with the full carpet, whatever the high base it is built on says.
    const unset = settingsFor('high', { ...desktopHints, graphicsPreset: 5 });
    expect(unset.bladeCarpetRadius).toBe(34);
    expect(unset.meadowDetail).toBe(2);
  });

  it('keeps every named preset reproducible from the Advanced dials', () => {
    // The rule tests/graphics_rebuild_core.test.ts holds for the other dial
    // knobs: switching a preset to Advanced seeds the dials (ADVANCED_DIAL_SEEDS)
    // so the picture does not change. The meadow must not be the exception.
    for (const [preset, tier] of [
      [1, 'low'],
      [2, 'medium'],
      [3, 'high'],
      [4, 'ultra'],
      [6, 'insane'],
    ] as const) {
      const seeded = settingsFor('high', {
        ...desktopHints,
        graphicsPreset: 5,
        ...advancedDialSeed(preset),
      });
      expect(seeded.meadowDetail, tier).toBe(settingsFor(tier, desktopHints).meadowDetail);
    }
  });
});
