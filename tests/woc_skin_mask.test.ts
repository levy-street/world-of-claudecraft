// A race body's skin mask (src/render/characters/woc_skin_mask_core.ts): which texels of
// its one map a skin face draws. The body's skin and clothes are one mesh on one material
// (woc_race_body.ts), and this mask is all that keeps the skin tone off the clothes, so it
// must cover every texel a skin face touches and nothing far from one.
import { describe, expect, it } from 'vitest';
import {
  WOC_SKIN_MASK_MARGIN,
  WOC_SKIN_MASK_SIZE,
  wocSkinMask,
  wocSkinMaskCoverage,
} from '../src/render/characters/woc_skin_mask_core';

const SIZE = 64;
const at = (mask: Uint8Array, x: number, y: number): number => mask[y * SIZE + x];
/** A uv in pixels of a SIZE mask, as the two numbers the core reads. */
const px = (...points: number[]): number[] => points.map((p) => p / SIZE);

describe('the skin mask of a set of uv triangles', () => {
  it('fills a triangle whole, its middle as well as its corners, and nothing far from it', () => {
    // a right triangle with legs of 20 pixels, its right angle at (10, 10)
    const mask = wocSkinMask(px(10, 10, 30, 10, 10, 30), null, SIZE, 0);
    for (const [x, y] of [
      [10, 10],
      [28, 10],
      [10, 28],
      [15, 15],
      [19, 19],
    ]) {
      expect(at(mask, x, y), `${x},${y}`).toBe(255);
    }
    // well past the hypotenuse, and far off altogether
    expect(at(mask, 26, 26)).toBe(0);
    expect(at(mask, 40, 40)).toBe(0);
    expect(at(mask, 2, 2)).toBe(0);
    // every pixel whose centre the triangle covers is set: no hole a skin texel shows through
    for (let x = 10; x < 30; x++) {
      for (let y = 10; x + y + 1 < 40; y++) {
        expect(at(mask, x, y), `${x},${y}`).toBe(255);
      }
    }
  });

  it('reaches a margin past every edge, so a skin texel at a cuff is never left out', () => {
    // a square of two triangles from (20, 20) to (40, 40)
    const quad = px(20, 20, 40, 20, 40, 40, 20, 20, 40, 40, 20, 40);
    const tight = wocSkinMask(quad, null, SIZE, 0);
    const wide = wocSkinMask(quad, null, SIZE, 2);
    // one pixel outside the square on each side: a touched pixel either way
    expect(at(tight, 19, 30)).toBe(255);
    expect(at(tight, 40, 30)).toBe(255);
    // two further out: only the margin reaches it
    expect(at(tight, 17, 30)).toBe(0);
    expect(at(wide, 17, 30)).toBe(255);
    expect(at(wide, 42, 30)).toBe(255);
    expect(at(wide, 30, 17)).toBe(255);
    // and the margin ends: four pixels out is clear at a margin of two
    expect(at(wide, 15, 30)).toBe(0);
    expect(at(wide, 30, 45)).toBe(0);
    expect(wocSkinMaskCoverage(wide)).toBeGreaterThan(wocSkinMaskCoverage(tight));
  });

  it('reads row 0 at v = 0, the way the map itself is sampled', () => {
    // a sliver along the v = 0 edge, from u = 0.25 to u = 0.75
    const mask = wocSkinMask([0.25, 0, 0.75, 0, 0.5, 0.06], null, SIZE, 0);
    expect(at(mask, 32, 0)).toBe(255);
    expect(at(mask, 32, 1)).toBe(255);
    expect(at(mask, 32, SIZE - 1)).toBe(0);
    expect(at(mask, 32, 20)).toBe(0);
  });

  it('reads an index list, and only the triangles it names', () => {
    // four vertices: the indexed triangle is the first three, the fourth is never drawn
    const uv = px(10, 10, 20, 10, 10, 20, 50, 50);
    const mask = wocSkinMask(uv, [0, 1, 2], SIZE, 0);
    expect(at(mask, 12, 12)).toBe(255);
    expect(at(mask, 50, 50)).toBe(0);
    // unindexed, the first three alone make a triangle too (a trailing vertex makes none)
    expect(at(wocSkinMask(uv, null, SIZE, 0), 12, 12)).toBe(255);
    expect(at(wocSkinMask(uv, null, SIZE, 0), 50, 50)).toBe(0);
  });

  it('keeps to the map: a uv past its edge marks the edge, and junk marks nothing', () => {
    // a triangle hanging off the right edge
    const off = wocSkinMask([0.9, 0.4, 1.3, 0.4, 0.9, 0.6], null, SIZE, 0);
    expect(at(off, SIZE - 1, 26)).toBe(255);
    expect(at(off, 30, 26)).toBe(0);
    // wholly outside: nothing
    expect(wocSkinMaskCoverage(wocSkinMask([2, 2, 3, 2, 2, 3], null, SIZE, 0))).toBe(0);
    // a NaN uv (a damaged file) draws nothing rather than everything
    expect(
      wocSkinMaskCoverage(wocSkinMask([Number.NaN, 0.1, 0.5, 0.1, 0.2, 0.5], null, SIZE)),
    ).toBe(0);
    // a triangle with no area still marks the pixels its edge touches
    const line = wocSkinMask(px(10, 10, 30, 10, 20, 10), null, SIZE, 0);
    expect(at(line, 20, 10)).toBe(255);
    expect(at(line, 20, 14)).toBe(0);
  });

  it('has the size and margin a shipped body is masked at', () => {
    expect(WOC_SKIN_MASK_SIZE).toBe(512);
    expect(WOC_SKIN_MASK_MARGIN).toBe(1);
    const mask = wocSkinMask([0.1, 0.1, 0.2, 0.1, 0.1, 0.2], null);
    expect(mask).toHaveLength(512 * 512);
    expect(wocSkinMaskCoverage(mask)).toBeGreaterThan(0);
    expect(wocSkinMaskCoverage(new Uint8Array(0))).toBe(0);
    expect(wocSkinMaskCoverage(new Uint8Array(4).fill(255))).toBe(1);
  });
});
