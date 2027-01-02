import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  createTerrainHorizon,
  foldTerrainChunk,
  HORIZON_CELL,
  HORIZON_EYE_STEP,
  type HorizonBox,
  horizonBatch,
  type TerrainHorizon,
  terrainHidesBatch,
  terrainHidesBox,
  updateTerrainHorizon,
} from '../src/render/terrain_horizon_core';
import { Rng } from '../src/sim/rng';

// terrain.ts CHUNK_SIZE, pinned below: importing that module costs half a minute.
const CHUNK_SIZE = 60;
const HALF = 600;
const QUADS = 20;
type Height = (x: number, z: number) => number;

// The terrain mesher's layout: (QUADS + 1) surface vertices a side inside one
// ring of skirt vertices hung far below the ground.
function chunkPositions(x0: number, z0: number, height: Height): Float32Array {
  const width = QUADS + 3;
  const out = new Float32Array(width * width * 3);
  for (let j = 0; j < width; j++) {
    for (let i = 0; i < width; i++) {
      const ci = Math.min(QUADS, Math.max(0, i - 1));
      const cj = Math.min(QUADS, Math.max(0, j - 1));
      const x = x0 + (ci * CHUNK_SIZE) / QUADS;
      const z = z0 + (cj * CHUNK_SIZE) / QUADS;
      const skirt = ci !== i - 1 || cj !== j - 1;
      out.set([x, height(x, z) - (skirt ? 50 : 0), z], (j * width + i) * 3);
    }
  }
  return out;
}

function world(
  height: Height,
  skip: (x0: number, z0: number) => boolean = () => false,
): TerrainHorizon {
  const h = createTerrainHorizon(-HALF, -HALF, HALF, HALF);
  for (let z = -HALF; z < HALF; z += CHUNK_SIZE) {
    for (let x = -HALF; x < HALF; x += CHUNK_SIZE) {
      if (!skip(x, z)) foldTerrainChunk(h, x, z, CHUNK_SIZE, chunkPositions(x, z, height));
    }
  }
  return h;
}

// A 40 yd high bank of ground across +x, 120 to 180 yd out.
const wall: Height = (x) => (x >= 120 && x <= 180 ? 40 : 0);

const box = (x: number, z: number, topY: number, half = 5): HorizonBox => ({
  minX: x - half,
  maxX: x + half,
  minZ: z - half,
  maxZ: z + half,
  bottomY: 0,
  topY,
});

function at(h: TerrainHorizon, x: number, y: number, z: number): TerrainHorizon {
  updateTerrainHorizon(h, x, y, z);
  return h;
}

describe('terrain horizon', () => {
  it('hides what stands behind a hill and nothing that clears it', () => {
    const h = at(world(wall), 0, 8, 0);
    expect(terrainHidesBox(h, box(300, 0, 12))).toBe(true);
    expect(terrainHidesBox(h, box(300, 0, 120))).toBe(false); // taller than the skyline
    expect(terrainHidesBox(h, box(-300, 0, 12))).toBe(false); // open side
    expect(terrainHidesBox(h, box(90, 0, 12))).toBe(false); // in front of the hill
    expect(terrainHidesBox(h, box(150, 0, 45))).toBe(false); // standing on it
  });

  it('draws a box when any part of it shows past the end of a ridge', () => {
    const ridge: Height = (x, z) => (z < 60 ? wall(x, z) : 0);
    const h = at(world(ridge), 0, 8, 0);
    expect(terrainHidesBox(h, box(300, -60, 12))).toBe(true);
    const long = { minX: 290, maxX: 310, minZ: -60, maxZ: 260, bottomY: 0, topY: 12 };
    expect(terrainHidesBox(h, long)).toBe(false);
  });

  it('hides a batch only when every box is hidden, and never an unmeasured one', () => {
    const h = at(world(wall), 0, 8, 0);
    const hides = (...boxes: HorizonBox[]): boolean => {
      const batch = horizonBatch(boxes);
      if (!batch) throw new Error('measured');
      // Twice: the second answer starts from the remembered showing box.
      const first = terrainHidesBatch(h, batch);
      expect(terrainHidesBatch(h, batch)).toBe(first);
      return first;
    };
    expect(hides(box(300, 0, 12), box(320, 0, 12))).toBe(true);
    expect(hides(box(300, 0, 12), box(-300, 0, 12))).toBe(false);
    expect(hides(box(-300, 0, 12), box(300, 0, 12))).toBe(false);
    // The box around both clears the skyline, each of them does not.
    expect(hides(box(200, 0, 12), box(560, 0, 90))).toBe(true);
    expect(horizonBatch([])).toBeNull();
  });

  it('never lets unbuilt or evicted ground occlude', () => {
    expect(
      terrainHidesBox(
        at(
          world(wall, (x) => x === 120),
          0,
          8,
          0,
        ),
        box(300, 0, 12),
      ),
    ).toBe(false);
    const evicted = at(world(wall), 0, 8, 0);
    expect(terrainHidesBox(evicted, box(300, 0, 12))).toBe(true);
    for (let z = -HALF; z < HALF; z += CHUNK_SIZE) {
      foldTerrainChunk(evicted, 120, z, CHUNK_SIZE, null);
    }
    expect(updateTerrainHorizon(evicted, 0, 8, 0)).toBe(true); // the fold made it stale
    expect(terrainHidesBox(evicted, box(300, 0, 12))).toBe(false);
  });

  it('stops trusting ground beyond a hole, where a tunnel can be seen through', () => {
    const h = at(
      world(wall, (x, z) => x === 60 && z === 0),
      0,
      8,
      20,
    );
    expect(terrainHidesBox(h, box(300, 30, 12))).toBe(false);
    expect(terrainHidesBox(h, box(300, -250, 12))).toBe(true); // clear of the hole
  });

  it('hides nothing from just inside a slope, which is see-through from there', () => {
    const slope: Height = (x) => (x < 0 ? 0 : x < 180 ? x * 0.9 : 0);
    const h = world(slope);
    const behind = box(320, 3, 12);
    // Ground is 27 at x = 30, and never over 34 in that cell.
    expect(terrainHidesBox(at(h, 30, 36, 3), behind)).toBe(true);
    for (const depth of [0.5, 1, 3, 5]) {
      expect(terrainHidesBox(at(h, 30, 27 - depth, 3), behind), `${depth}`).toBe(false);
    }
  });

  it('notices the eye dipping into the ground without waiting for the eye step', () => {
    const h = at(world(wall), 0, 0.3, 0);
    expect(terrainHidesBox(h, box(300, 0, 12))).toBe(true);
    expect(updateTerrainHorizon(h, 0, -0.3, 0)).toBe(true);
    expect(terrainHidesBox(h, box(300, 0, 12))).toBe(false);
  });

  it('hides nothing from below the ground or with no ground known underfoot', () => {
    expect(terrainHidesBox(at(world(wall), 0, -1, 0), box(300, 0, 12))).toBe(false);
    expect(terrainHidesBox(at(world(wall), 5000, 8, 0), box(5300, 0, 12))).toBe(false);
  });

  it('ignores ground beyond the distance terrain is drawn to', () => {
    const h = world(wall);
    updateTerrainHorizon(h, 0, 8, 0, 100);
    expect(terrainHidesBox(h, box(300, 0, 12))).toBe(false);
    expect(updateTerrainHorizon(h, 0, 8, 0, 400)).toBe(true); // same eye, more ground drawn
    expect(terrainHidesBox(h, box(300, 0, 12))).toBe(true);
  });

  it('recomputes only past the eye step', () => {
    const h = world(wall);
    expect(updateTerrainHorizon(h, 0, 8, 0)).toBe(true);
    expect(updateTerrainHorizon(h, HORIZON_EYE_STEP * 0.9, 8, 0)).toBe(false);
    expect(updateTerrainHorizon(h, HORIZON_EYE_STEP * 1.1, 8, 0)).toBe(true);
  });

  it('divides the terrain chunk edge, so no drawn quad straddles two chunks cells', () => {
    expect(CHUNK_SIZE % HORIZON_CELL).toBe(0);
    const terrain = readFileSync(new URL('../src/render/terrain.ts', import.meta.url), 'utf8');
    expect(terrain).toContain(`export const CHUNK_SIZE = ${CHUNK_SIZE};`);
  });

  // The safety property itself: on rough random ground, march real sight lines
  // over the drawn surface from an eye that has drifted a full eye step since the
  // skyline was built. Nothing reported hidden may have a clear line to its top.
  it('never hides anything with a clear line of sight', () => {
    const rng = new Rng(7);
    const span = (size: number): number => (rng.next() - 0.5) * size;
    const step = CHUNK_SIZE / QUADS;
    let hidden = 0;
    const seen: string[] = [];
    for (let scene = 0; scene < 4; scene++) {
      const waves = Array.from({ length: 7 }, () => ({
        a: 4 + rng.next() * 14,
        fx: span(0.09),
        fz: span(0.09),
        p: rng.next() * 6.28,
      }));
      const raw: Height = (x, z) =>
        waves.reduce((sum, w) => sum + w.a * Math.sin(x * w.fx + z * w.fz + w.p), 0);
      // The highest corner of the mesh quad underfoot: at or above every drawn
      // triangle in it, so a line that clears it is certainly clear.
      const ceiling: Height = (x, z) => {
        const gx = Math.floor(x / step) * step;
        const gz = Math.floor(z / step) * step;
        return Math.max(
          raw(gx, gz),
          raw(gx + step, gz),
          raw(gx, gz + step),
          raw(gx + step, gz + step),
        );
      };
      const h = world(raw);
      for (let e = 0; e < 4; e++) {
        const ex = span(300);
        const ez = span(300);
        const ey = ceiling(ex, ez) + 4 + rng.next() * 12;
        at(h, ex, ey, ez);
        const turn = rng.next() * 6.28;
        const eyeX = ex + Math.cos(turn) * HORIZON_EYE_STEP;
        const eyeZ = ez + Math.sin(turn) * HORIZON_EYE_STEP;
        for (let t = 0; t < 250; t++) {
          const x = span(1100);
          const z = span(1100);
          const b = box(x, z, raw(x, z) + 1 + rng.next() * 25, 2 + rng.next() * 20);
          if (!terrainHidesBox(h, b)) continue;
          hidden++;
          for (let k = 0; k < 9; k++) {
            const dx = b.minX + ((k % 3) / 2) * (b.maxX - b.minX) - eyeX;
            const dz = b.minZ + (Math.floor(k / 3) / 2) * (b.maxZ - b.minZ) - eyeZ;
            const dist = Math.hypot(dx, dz);
            let clear = true;
            for (let d = 1; d < dist && clear; d++) {
              const f = d / dist;
              clear = ey + (b.topY - ey) * f > ceiling(eyeX + dx * f, eyeZ + dz * f);
            }
            if (clear) seen.push(`scene ${scene} eye ${e} box ${x},${z}`);
          }
        }
      }
    }
    expect(seen).toEqual([]);
    expect(hidden).toBeGreaterThan(200); // the property is exercised, not vacuous
  });

  // One case per safety rule, each on an exact cell so nothing else can save it.
  describe('each conservative choice on its own', () => {
    // Cells are written directly; (0, 0) is the corner the eye stands on.
    const cells = (height: (c: number, r: number) => number): TerrainHorizon => {
      const h = createTerrainHorizon(-HALF, -HALF, HALF, HALF);
      const mid = HALF / HORIZON_CELL;
      for (let r = 0; r < h.rows; r++) {
        for (let c = 0; c < h.cols; c++) h.cellMin[r * h.cols + c] = height(c - mid, r - mid);
      }
      h.peak = 1000;
      return h;
    };
    // Three cells deep, so one step's whole arc fits on it: 127.5 yd out.
    const onRidge = (c: number): boolean => c >= 16 && c <= 18;
    const slab = (x0: number, x1: number, z: number, topY: number): HorizonBox => ({
      minX: x0,
      maxX: x1,
      minZ: z - 0.1,
      maxZ: z + 0.1,
      bottomY: -50,
      topY,
    });

    it('sees through a gap the bin only brushes', () => {
      // Row 0 is a ridge; row -1 has a gap. At 17 steps the bin's centre line is
      // 0.13 cells off the eye's row line, its half width 0.13, the eye step 0.13.
      const ridge = (gap: boolean) => cells((c, r) => (onRidge(c) && !(gap && r === -1) ? 60 : 0));
      const eyeZ = 0.05 * HORIZON_CELL;
      const target = slab(200, 204, eyeZ + 1.5, 12);
      expect(terrainHidesBox(at(ridge(false), 0.1, 10, eyeZ), target)).toBe(true);
      expect(terrainHidesBox(at(ridge(true), 0.1, 10, eyeZ), target)).toBe(false);
    });

    it('takes no cover from the ground a box stands on or beyond it', () => {
      const h = at(
        cells((c) => (c >= 20 ? 60 : 0)),
        0,
        10,
        3.75,
      ); // rises at 150
      expect(terrainHidesBox(h, slab(158, 162, 3.75, 12))).toBe(false);
      expect(terrainHidesBox(h, slab(130, 134, 3.75, 12))).toBe(false);
      expect(terrainHidesBox(h, slab(175, 179, 3.75, 12))).toBe(true);
    });

    it('measures a box below the eye from its far edge', () => {
      const h = at(
        cells((c) => (onRidge(c) ? 60 : -200)),
        0,
        100,
        3.75,
      );
      expect(terrainHidesBox(h, slab(200, 260, 3.75, 0))).toBe(true);
      // Steep enough at the near edge alone, but the far end shows over the ridge.
      expect(terrainHidesBox(h, slab(200, 260, 3.75, 20))).toBe(false);
    });

    it('leaves headroom for the eye to rise before the next recompute', () => {
      const ridge = (height: number) => cells((c) => (onRidge(c) ? height : 0));
      const target = slab(240, 244, 3.75, 20);
      expect(terrainHidesBox(at(ridge(16), 0, 10, 3.75), target)).toBe(false);
      expect(terrainHidesBox(at(ridge(18), 0, 10, 3.75), target)).toBe(true);
    });

    it('recomputes for a vertical move alone', () => {
      const h = at(
        cells((c) => (onRidge(c) ? 40 : 0)),
        0,
        10,
        3.75,
      );
      const target = slab(240, 244, 3.75, 12);
      expect(terrainHidesBox(h, target)).toBe(true);
      expect(updateTerrainHorizon(h, 0, 90, 3.75)).toBe(true);
      expect(terrainHidesBox(h, target)).toBe(false);
    });

    it('lowers every cell a dipping vertex reaches', () => {
      // Quads two cells wide, one low vertex at the corner of four of them.
      const quads = 4;
      const width = quads + 3;
      const positions = new Float32Array(width * width * 3).fill(30);
      positions[(3 * width + 3) * 3 + 1] = -40;
      const h = createTerrainHorizon(0, 0, CHUNK_SIZE, CHUNK_SIZE);
      foldTerrainChunk(h, 0, 0, CHUNK_SIZE, positions);
      for (let r = 2; r <= 5; r++) {
        for (let c = 2; c <= 5; c++) expect(h.cellMin[r * h.cols + c], `${c},${r}`).toBe(-40);
      }
      expect(h.cellMin[0]).toBe(30);
    });
  });
});
