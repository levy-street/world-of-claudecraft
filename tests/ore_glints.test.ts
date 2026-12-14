// The ore vein shimmer (render/ore_glint_core.ts) and the per-preset vein detail
// (render/ore_vein_detail_core.ts).
import { describe, expect, it } from 'vitest';
import { glintScale, SHIMMER_EVERY_SEC, SHIMMER_SEC } from '../src/render/ore_glint_core';
import { ORE_VEIN_DETAIL, oreVeinDetailFor } from '../src/render/ore_vein_detail_core';

const DT = 1 / 60;
const lit = (from: number, to: number, veinPhase: number, order: number) => {
  let frames = 0;
  for (let t = from; t < to; t += DT) if (glintScale(t, veinPhase, order, false) > 0) frames++;
  return frames * DT;
};

describe('a vein shimmer', () => {
  it('is quiet most of the time and shimmers now and then', () => {
    // Over a minute the vein is lit only a small share of the time...
    let anyLit = 0;
    for (let t = 0; t < 60; t += DT) {
      let on = false;
      for (let k = 0; k < 10; k++) if (glintScale(t, 0.3, k / 9, false) > 0) on = true;
      if (on) anyLit += DT;
    }
    expect(anyLit / 60).toBeGreaterThan(0.08);
    expect(anyLit / 60).toBeLessThan(0.3);
    // ...but it does shimmer several times a minute.
    expect(60 / SHIMMER_EVERY_SEC).toBeGreaterThanOrEqual(5);
  });

  it('runs across the vein: earlier glints flash before later ones', () => {
    const firstLit = (order: number) => {
      for (let t = 0; t < 30; t += DT) if (glintScale(t, 0.5, order, false) > 0.5) return t;
      return Number.POSITIVE_INFINITY;
    };
    expect(firstLit(0)).toBeLessThan(firstLit(0.5));
    expect(firstLit(0.5)).toBeLessThan(firstLit(1));
    expect(firstLit(1) - firstLit(0)).toBeLessThan(SHIMMER_SEC);
  });

  it('flashes each glint once per shimmer, to full size', () => {
    let peak = 0;
    for (let t = 0; t < 30; t += DT) peak = Math.max(peak, glintScale(t, 0.2, 0.4, false));
    expect(peak).toBeGreaterThan(0.95);
    // One flash per shimmer: lit about FLASH long each time, not the whole shimmer.
    expect(lit(0, 60, 0.2, 0.4)).toBeLessThan((60 / (SHIMMER_EVERY_SEC * 0.8)) * 0.5);
  });

  it("keeps neighbouring veins off each other's beat", () => {
    let together = 0;
    for (let t = 0; t < 120; t += DT)
      if (glintScale(t, 0.1, 0, false) > 0 && glintScale(t, 0.6, 0, false) > 0) together++;
    expect((together * DT) / 120).toBeLessThan(0.02);
  });

  it('holds still under reduced motion', () => {
    const at = [0, 0.7, 3.1, 9].map((t) => glintScale(t, 0.4, 0.5, true));
    expect(new Set(at).size).toBe(1);
    expect(at[0]).toBeGreaterThan(0);
  });
});

describe('vein detail per preset', () => {
  it('uses the light model on Low and Medium and the full one on High and Ultra', () => {
    expect(oreVeinDetailFor('low').model).toBe('lo');
    expect(oreVeinDetailFor('medium').model).toBe('lo');
    expect(oreVeinDetailFor('high').model).toBe('hi');
    expect(oreVeinDetailFor('ultra').model).toBe('hi');
  });

  it('only adds glints going up the presets, and every preset shimmers', () => {
    const ladder = (['low', 'medium', 'high', 'ultra'] as const).map(
      (t) => ORE_VEIN_DETAIL[t].glints,
    );
    for (let i = 1; i < ladder.length; i++) expect(ladder[i]).toBeGreaterThanOrEqual(ladder[i - 1]);
    expect(ladder[0]).toBeGreaterThan(0);
  });
});
