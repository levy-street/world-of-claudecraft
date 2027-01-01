import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gfxInternalsForTest } from '../src/render/gfx';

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

  it('skips the ring build', () => {
    expect(source('foliage.ts')).toContain('localGrassDisabled() || GFX.grassRadius <= 0');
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
