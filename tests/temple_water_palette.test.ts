import { describe, expect, it } from 'vitest';
import {
  createTempleWaterMaterial,
  TempleWaterMaterials,
} from '../src/render/dungeon_temple_water';
import {
  TEMPLE_WATER_ABYSSAL,
  TEMPLE_WATER_DROWNED,
  templeWaterLuma,
  templeWaterPaletteFor,
  templeWaterPeak,
} from '../src/render/temple_water_palette_core';

// Playtest: a rift floor on the temple kit (Krellun's Sunken Sanctum) floods
// in the Drowned Temple's self-lit water, which under a rift's dark grade blew
// the boss floor out to neon green and washed out his corruption ink, pools
// and tentacle wells. A rift floor now floods in the abyssal grade.

describe('temple flood water grade', () => {
  it('keeps the Drowned Temple exactly as it was', () => {
    expect(templeWaterPaletteFor(false)).toBe(TEMPLE_WATER_DROWNED);
    const mat = createTempleWaterMaterial();
    expect(mat.uniforms.uShallow.value.getHex()).toBe(0x49c9bd);
    expect(mat.uniforms.uDeep.value.getHex()).toBe(0x07303c);
    expect(mat.uniforms.uGlow.value.getHex()).toBe(0x76f0dd);
    expect(mat.uniforms.uAlpha.value).toBe(1);
  });

  it('floods a rift floor dark and thin, far below the temple peak', () => {
    const rift = templeWaterPaletteFor(true);
    expect(rift).toBe(TEMPLE_WATER_ABYSSAL);
    // The blown-out measure: the brightest vein on the sheen, by opacity.
    expect(templeWaterPeak(TEMPLE_WATER_DROWNED)).toBeGreaterThan(0.9);
    expect(templeWaterPeak(rift)).toBeLessThan(0.45);
    expect(templeWaterPeak(rift)).toBeLessThan(templeWaterPeak(TEMPLE_WATER_DROWNED) * 0.45);
    // Thin enough that the stone (and every floor mechanic) reads through.
    expect(rift.alpha).toBeLessThanOrEqual(0.65);
    // Still water, not a black hole: the veins are visible over the deep.
    expect(templeWaterLuma(rift.glow)).toBeGreaterThan(templeWaterLuma(rift.deep) + 0.1);
  });

  it('one material per grade, built once, both on the same program', () => {
    const mats = new TempleWaterMaterials();
    const temple = mats.get(false);
    const abyss = mats.get(true);
    expect(mats.get(false)).toBe(temple);
    expect(mats.get(true)).toBe(abyss);
    expect(abyss).not.toBe(temple);
    expect(abyss.uniforms.uGlow.value.getHex()).toBe(TEMPLE_WATER_ABYSSAL.glow);
    expect(abyss.uniforms.uAlpha.value).toBe(TEMPLE_WATER_ABYSSAL.alpha);
    // Same shader source: three links one program for both grades.
    expect(abyss.fragmentShader).toBe(temple.fragmentShader);
    expect(abyss.vertexShader).toBe(temple.vertexShader);
    expect(temple.fragmentShader).toContain('* uAlpha');
  });
});
