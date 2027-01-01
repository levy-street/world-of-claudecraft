import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GFX_BUCKET_BANDS, GFX_BUDGETS, gfxInternalsForTest } from '../src/render/gfx';
import { RenderBudgetGovernor } from '../src/render/render_budget';

const { settingsFor } = gfxInternalsForTest;
const source = (path: string): string =>
  readFileSync(new URL(`../src/render/${path}`, import.meta.url), 'utf8');

describe('Low draws no grass or ground flowers', () => {
  it('zeroes the ring on Low, phones and tight-memory devices included', () => {
    const ios = {
      platform: 'ios',
      nativeApp: true,
      maxTouchPoints: 5,
      coarsePointer: true,
    } as const;
    expect(settingsFor('low').grassRadius).toBe(0);
    expect(settingsFor('low', ios).grassRadius).toBe(0);
    expect(settingsFor('low', { ...ios, tightMemory: true }).grassRadius).toBe(0);
  });

  it('keeps the ring on every tier above Low', () => {
    for (const tier of ['medium', 'high', 'ultra', 'insane'] as const) {
      expect(settingsFor(tier).grassRadius, tier).toBeGreaterThan(0);
    }
  });

  it('skips the ring build and tells the governor', () => {
    expect(source('foliage.ts')).toContain('localGrassDisabled() || GFX.grassRadius <= 0');
    expect(source('renderer.ts')).toContain('grassRadius: GFX.grassRadius,');
  });

  it.each(['low', 'high'] as const)('pins the %s grass rung at its floor', (tier) => {
    const levels = (grassRadius?: number) =>
      new RenderBudgetGovernor({
        tier,
        budget: GFX_BUDGETS[tier],
        enabled: true,
        grassRadius,
      }).reset(1, 0.5, 1).levels;
    const { min, baseline } = GFX_BUCKET_BANDS[tier].grass;
    expect(levels(0).grass).toBe(min);
    expect(levels(72).grass).toBe(baseline);
    expect(levels().grass).toBe(baseline);
    // Only the grass rung moves.
    expect({ ...levels(0), grass: 0 }).toEqual({ ...levels(72), grass: 0 });
  });

  it('never moves the grass rung, and still sheds lighting, under pressure', () => {
    const governor = new RenderBudgetGovernor({
      tier: 'low',
      budget: GFX_BUDGETS.low,
      enabled: true,
      grassRadius: 0,
    });
    const start = governor.reset(1, 0.7, 1).levels;
    const floor = start.grass;
    const startLighting = start.lighting;
    const run = (frameMs: number, seconds: number): { lighting: number } => {
      let lighting = 1;
      for (let t = 0; t < seconds; t += frameMs / 1000) {
        const { levels } = governor.update({
          dt: frameMs / 1000,
          frameMs,
          totalMs: frameMs,
          submitMs: 2,
          calls: 240,
          triangles: 600_000,
          grassVisibleTufts: 0,
          grassVisibleChunks: 0,
          activeViews: 12,
          createdViews: 0,
          minRenderScale: 0.7,
          maxRenderScale: 1,
        });
        expect(levels.grass).toBe(floor);
        lighting = levels.lighting;
      }
      return { lighting };
    };
    expect(run(70, 20).lighting).toBeLessThan(startLighting);
    run(8, 60);
  });

  describe('the Thornhollow battleground tufts', () => {
    afterEach(() => {
      vi.doUnmock('../src/render/gfx');
      vi.resetModules();
    });
    it.each([
      ['low', false],
      ['medium', true],
    ] as const)('on %s: built %s', async (tier, built) => {
      vi.resetModules();
      vi.doMock('../src/render/gfx', async (importOriginal) => {
        const actual = await importOriginal<typeof import('../src/render/gfx')>();
        return { ...actual, GFX: actual.gfxInternalsForTest.settingsFor(tier) };
      });
      const { battlegroundGrassForTest } = await import('../src/render/battleground');
      expect(battlegroundGrassForTest.buildGrass() !== null).toBe(built);
    });
  });
});
