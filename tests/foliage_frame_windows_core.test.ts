import { describe, expect, it } from 'vitest';
import type { CollapseWindowValues } from '../src/render/foliage_collapse';
import {
  createFoliageFrameWindows,
  type FoliageFrameInput,
  resolveFoliageFrameWindows,
} from '../src/render/foliage_frame_windows_core';
import { IMPOSTOR_SWAP_FADE, spriteSwapDistance } from '../src/render/foliage_impostor_core';
import {
  foliageDistanceScale,
  foliageFogLimit,
  LOD_HIGH,
  LOD_LOW,
  treeDetailDistance,
} from '../src/render/foliage_lod';
import {
  DRESSING_RANGE_FLOOR,
  DRESSING_RANGE_SHARE,
  ROCK_RANGE_FLOOR,
  ROCK_RANGE_SHARE,
  sizeClassReach,
} from '../src/render/size_range_core';

function collapseBlock(): CollapseWindowValues {
  return {
    treeMax: -1,
    rockMax: -1,
    dressMax: -1,
    buildingMax: -1,
    fogCull: -1,
    fade: -1,
    spriteFar: -1,
  };
}

function resolve(over: Partial<FoliageFrameInput>) {
  const input: FoliageFrameInput = {
    modelQuality: 1,
    leanFoliage: false,
    spritesOn: true,
    impostorsActive: true,
    fogFar: 420,
    atmosFogNear: 180,
    atmosFogFar: 900,
    dists: LOD_HIGH,
    ...over,
  };
  const out = createFoliageFrameWindows();
  const collapse = collapseBlock();
  resolveFoliageFrameWindows(input, out, collapse);
  return { input, out, collapse };
}

const LEAN: Partial<FoliageFrameInput> = {
  leanFoliage: true,
  spritesOn: false,
  impostorsActive: false,
  dists: LOD_LOW,
};

describe('foliage frame windows: the lean rock and dress shader windows ARE the bucket caps', () => {
  // The invariant behind the near-edge slab cull (foliage_lod.ts maxNearEdge):
  // a slab kept alive until its nearest boulder crosses the cap must have
  // every boulder past that cap collapsed by the vertex shader, or the extra
  // kept instances are live triangles. Before this resolver the lean arm
  // bound rockMax/dressMax to the FOG wall, ~2x the rock cap.
  for (const q of [0, 0.35, 0.72, 1]) {
    it(`lean arm at governor level ${q}`, () => {
      const { out, collapse } = resolve({ ...LEAN, modelQuality: q });
      const scale = foliageDistanceScale(q, true);
      const fogLimit = foliageFogLimit(420, q);
      expect(out.rockSwap).toBe(Math.min(LOD_LOW.rockFar * scale, fogLimit));
      expect(out.dressSwap).toBe(Math.min(LOD_LOW.dressFar * scale, fogLimit));
      expect(collapse.rockMax).toBe(out.rockSwap);
      expect(collapse.dressMax).toBe(out.dressSwap);
      expect(collapse.rockMax).toBeLessThan(fogLimit);
      expect(collapse.dressMax).toBeLessThan(fogLimit);
    });
  }

  it('the lean arm keeps a hard boundary: no fade, buildings and plain rows end at the fog', () => {
    const { out, collapse } = resolve(LEAN);
    expect(collapse.fade).toBe(0);
    expect(collapse.buildingMax).toBe(out.fogLimit);
    expect(collapse.fogCull).toBe(out.fogLimit);
  });

  it('a full tier built WITHOUT impostors (near-edge rows) binds the caps too', () => {
    const { collapse } = resolve({ leanFoliage: false, spritesOn: false, impostorsActive: false });
    const scale = foliageDistanceScale(1, false);
    const fogLimit = foliageFogLimit(420, 1);
    expect(collapse.rockMax).toBe(Math.min(LOD_HIGH.rockFar * scale, fogLimit));
    expect(collapse.dressMax).toBe(Math.min(LOD_HIGH.dressFar * scale, fogLimit));
    expect(collapse.fade).toBe(0);
  });

  it('a sprite-arm build whose bake failed keeps rocks and dressing to the fog wall', () => {
    // The rows were registered expecting a sprite behind the swap; with none
    // live they must not collapse into nothing (the pre-existing fallback).
    const { out, collapse } = resolve({
      leanFoliage: false,
      spritesOn: false,
      impostorsActive: true,
    });
    const scale = foliageDistanceScale(1, false);
    const fogLimit = foliageFogLimit(420, 1);
    expect(collapse.rockMax).toBe(out.fogLimit);
    expect(collapse.dressMax).toBe(out.fogLimit);
    expect(collapse.buildingMax).toBe(out.fogLimit);
    expect(collapse.fade).toBe(0);
    expect(out.detailFar).toBe(
      treeDetailDistance(LOD_HIGH.treeDetailFar, 180, 900, scale, fogLimit),
    );
  });

  it('the sprite arm binds the swaps as the windows, with the fade', () => {
    // At this 420 yard fog the rock share (315) is the nearer line for rocks
    // and the authored cap (200) still is for dressing: see the size class
    // suite below for the ranges the zones really ask for.
    const { out, collapse } = resolve({});
    const scale = foliageDistanceScale(1, false);
    const fogLimit = foliageFogLimit(420, 1);
    expect(collapse.rockMax).toBe(fogLimit * ROCK_RANGE_SHARE);
    expect(collapse.dressMax).toBe(LOD_HIGH.dressFar * scale);
    expect(collapse.rockMax).toBe(out.rockSwap);
    expect(collapse.dressMax).toBe(out.dressSwap);
    expect(collapse.buildingMax).toBe(out.buildingSwap);
    expect(out.buildingSwap).toBe(420 - 40);
    expect(collapse.fade).toBe(IMPOSTOR_SWAP_FADE);
    expect(collapse.spriteFar).toBe(900);
  });
});

describe('foliage frame windows: small things end before big ones on the sprite arm', () => {
  // The layered haze: a zone's detail range is 130 to 270 yards, well inside
  // the authored rock and dressing caps, so without the shares both classes
  // ran the whole range (size_range_core.ts).
  const RANGES = [130, 180, 220, 270];
  const QUALITIES = [0, 0.35, 0.72, 1];

  for (const fogFar of RANGES) {
    for (const q of QUALITIES) {
      it(`range ${fogFar}, governor level ${q}: each class takes its share, floored`, () => {
        const { out, collapse } = resolve({ fogFar, modelQuality: q });
        const fogLimit = foliageFogLimit(fogFar, q);
        expect(out.fogLimit).toBe(fogLimit);
        expect(out.rockSwap).toBe(
          sizeClassReach(fogLimit, ROCK_RANGE_SHARE, true, ROCK_RANGE_FLOOR),
        );
        expect(out.dressSwap).toBe(
          sizeClassReach(fogLimit, DRESSING_RANGE_SHARE, true, DRESSING_RANGE_FLOOR),
        );
        // dressing ends first, then rocks, and neither outlives the range (in
        // the shortest zones the floor hands a class the whole of it)
        expect(out.dressSwap).toBeLessThan(out.rockSwap);
        expect(out.rockSwap).toBeLessThanOrEqual(fogLimit);
        // never a sprite nearer than the floor while the range reaches it
        expect(out.rockSwap).toBeGreaterThanOrEqual(Math.min(fogLimit, ROCK_RANGE_FLOOR));
        expect(out.dressSwap).toBeGreaterThanOrEqual(Math.min(fogLimit, DRESSING_RANGE_FLOOR));
        // One number is the slab cap, the real instance's collapse line and
        // (through the same uniform) the sprite's first yard: no gap, no
        // double draw.
        expect(collapse.rockMax).toBe(out.rockSwap);
        expect(collapse.dressMax).toBe(out.dressSwap);
        expect(collapse.fade).toBe(IMPOSTOR_SWAP_FADE);
        // trees and buildings are the big things: neither reads a share
        expect(out.detailFar).toBe(
          spriteSwapDistance(
            LOD_HIGH.treeDetailFar,
            foliageDistanceScale(q, false),
            180,
            900,
            fogLimit,
          ),
        );
        expect(out.buildingSwap).toBe(fogFar - 40);
      });
    }
  }

  it('never carries a class past its authored cap, however long the range', () => {
    for (const q of QUALITIES) {
      for (const fogFar of [...RANGES, 420, 700, 1200]) {
        const { out } = resolve({ fogFar, modelQuality: q });
        const scale = foliageDistanceScale(q, false);
        expect(out.rockSwap).toBeLessThanOrEqual(LOD_HIGH.rockFar * scale);
        expect(out.dressSwap).toBeLessThanOrEqual(LOD_HIGH.dressFar * scale);
      }
    }
    // far enough out that the authored caps are the nearer lines
    const { out } = resolve({ fogFar: 1200 });
    expect(out.rockSwap).toBe(LOD_HIGH.rockFar);
    expect(out.dressSwap).toBe(LOD_HIGH.dressFar);
  });

  it('leaves the lean arm alone: nothing stands behind its rocks and bushes', () => {
    for (const fogFar of RANGES) {
      for (const q of QUALITIES) {
        const { out, collapse } = resolve({ ...LEAN, fogFar, modelQuality: q });
        const scale = foliageDistanceScale(q, true);
        // The lean arm resolves its own cull line (a clear-air handoff keeps
        // the fog untrimmed), so the old law is read against that line.
        expect(out.rockSwap).toBe(Math.min(LOD_LOW.rockFar * scale, out.fogLimit));
        expect(out.dressSwap).toBe(Math.min(LOD_LOW.dressFar * scale, out.fogLimit));
        expect(collapse.rockMax).toBe(out.rockSwap);
        expect(collapse.dressMax).toBe(out.dressSwap);
      }
    }
    // At the shortest range the lean rows run the WHOLE range, where the
    // sprite arm would have handed over at three quarters of it.
    const short = resolve({ ...LEAN, fogFar: 130 });
    expect(short.out.rockSwap).toBe(short.out.fogLimit);
    expect(short.out.dressSwap).toBe(short.out.fogLimit);
  });

  it('leaves a full tier built without impostors alone', () => {
    for (const fogFar of RANGES) {
      const { out, collapse } = resolve({ fogFar, spritesOn: false, impostorsActive: false });
      expect(out.rockSwap).toBe(out.fogLimit);
      expect(out.dressSwap).toBe(Math.min(LOD_HIGH.dressFar, out.fogLimit));
      expect(collapse.rockMax).toBe(out.rockSwap);
      expect(collapse.dressMax).toBe(out.dressSwap);
    }
  });

  it('leaves a failed bake alone: rows that expected a sprite keep the whole range', () => {
    // The slab cull reads the swaps and the shader reads the windows, and
    // with no sprite live neither may come in to a share of the range.
    for (const fogFar of RANGES) {
      for (const q of QUALITIES) {
        const { out, collapse } = resolve({
          fogFar,
          modelQuality: q,
          spritesOn: false,
          impostorsActive: true,
        });
        const scale = foliageDistanceScale(q, false);
        const fogLimit = foliageFogLimit(fogFar, q);
        expect(out.rockSwap).toBe(Math.min(LOD_HIGH.rockFar * scale, fogLimit));
        expect(out.dressSwap).toBe(Math.min(LOD_HIGH.dressFar * scale, fogLimit));
        expect(out.rockSwap).toBe(fogLimit);
        expect(collapse.rockMax).toBe(fogLimit);
        expect(collapse.dressMax).toBe(fogLimit);
      }
    }
  });
});

describe('foliage frame windows: the detail swap keeps each arm its own law', () => {
  it('sprite arm follows the budget (spriteSwapDistance)', () => {
    const { out } = resolve({ modelQuality: 0.5 });
    const scale = foliageDistanceScale(0.5, false);
    const fogLimit = foliageFogLimit(420, 0.5);
    expect(out.detailFar).toBe(
      spriteSwapDistance(LOD_HIGH.treeDetailFar, scale, 180, 900, fogLimit),
    );
    expect(out.distanceScale).toBe(scale);
    expect(out.fogLimit).toBe(fogLimit);
    expect(out.detailFar).toBe(resolve({ modelQuality: 0.5 }).collapse.treeMax);
  });

  it('lean arm follows the fog blend law (treeDetailDistance)', () => {
    const { out, collapse } = resolve({ ...LEAN, modelQuality: 0.5 });
    const scale = foliageDistanceScale(0.5, true);
    const fogLimit = foliageFogLimit(420, 0.5);
    expect(out.detailFar).toBe(
      treeDetailDistance(LOD_LOW.treeDetailFar, 180, 900, scale, fogLimit),
    );
    expect(collapse.treeMax).toBe(out.detailFar);
  });

  it('a short interior fog bounds the sprites, a wide atmosphere carries them to the rim', () => {
    expect(resolve({ fogFar: 60, atmosFogFar: 60 }).collapse.spriteFar).toBe(60);
    expect(resolve({ fogFar: 60, atmosFogFar: 1400 }).collapse.spriteFar).toBe(1400);
    expect(resolve({ fogFar: 30 }).out.buildingSwap).toBe(0);
  });

  it('keeps the lean clear-air scenery-band handoff at fogFar across all modelQuality levels', () => {
    for (const q of [0, 0.25, 0.5, 0.75, 1]) {
      const { out, collapse } = resolve({
        ...LEAN,
        modelQuality: q,
        fogFar: 60,
        atmosFogNear: 320,
        atmosFogFar: 580,
      });
      expect(out.fogLimit).toBe(60);
      expect(out.detailFar).toBe(60);
      expect(collapse.treeMax).toBe(60);
      expect(collapse.fogCull).toBe(60);
    }
  });

  it('writes into the caller-owned reused blocks', () => {
    const out = createFoliageFrameWindows();
    const collapse = collapseBlock();
    resolveFoliageFrameWindows({ ...resolve({}).input }, out, collapse);
    expect(out.rockSwap).toBeGreaterThan(0);
    expect(collapse.rockMax).toBe(out.rockSwap);
  });
});
