import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HAZE_FREE_RISE,
  hazeKneeBlend,
  hazeKneeShare,
  hazeThinning,
} from '../src/render/height_haze_core';
import {
  boxNearestViewDepth,
  buildWaterSheetBlocks,
  buildWaterSurfaceIndex,
  compactWaterSheetBlocks,
  WATER_SEABED_CLAMP_YARDS,
  WATER_SHEET_BLOCKS_PER_SIDE,
  WATER_TILE_KEEP_ABOVE,
  waterSheetTilePlan,
} from '../src/render/water_core';

// The fine water sheets (zone planes and gap sheets, water.ts buildSheet) group
// their kept quads in blocks and each frame draw only the blocks that are on
// screen and short of fog far, packed into one live index: one mesh, one draw.
// Pinned here: the grouping keeps exactly the dry-tile cull's triangles, the
// packing, the nearest-depth bound, the fog facts the fog side rests on, and
// the selection on a real built sheet.

const DRY = WATER_TILE_KEEP_ABOVE - 0.5;
const WET = 1;

/** A lattice laid out like water.ts lays a sheet: x by column, z by row. */
function lattice(columns: number, rows: number, spacing = 2): Float32Array {
  const positions = new Float32Array(columns * rows * 3);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const i = (r * columns + c) * 3;
      positions[i] = c * spacing - 40;
      positions[i + 2] = r * spacing + 10;
    }
  }
  return positions;
}

/** Triangles of an index as sorted keys, so two orders compare as sets. */
function triangleKeys(index: ArrayLike<number>, count = index.length): string[] {
  const keys: string[] = [];
  for (let i = 0; i < count; i += 3) keys.push(`${index[i]},${index[i + 1]},${index[i + 2]}`);
  return keys.sort();
}

describe('buildWaterSheetBlocks', () => {
  const columns = 13;
  const depth = new Float32Array(columns * columns).map((_, i) =>
    (i % columns) + Math.floor(i / columns) < 9 ? WET : DRY,
  );
  const positions = lattice(columns, columns);
  const plan = waterSheetTilePlan(columns, columns, 3);
  const blocks = buildWaterSheetBlocks(depth, positions, columns, plan);

  it('keeps exactly the dry-tile cull index, in its own order', () => {
    // The surface blends, so the draw order is part of the look: with every
    // block on, the sheet draws what the whole-sheet index drew, as it drew it.
    const whole = buildWaterSurfaceIndex(depth, columns, columns);
    expect(whole).not.toBeNull();
    expect([...blocks.index]).toEqual([...(whole ?? [])]);
    // The runs tile the index in order, and each block's runs add to its count.
    let at = 0;
    const perBlock = new Array<number>(plan.length).fill(0);
    for (let i = 0; i < blocks.runBlocks.length; i++) {
      expect(blocks.runStarts[i]).toBe(at);
      at += blocks.runCounts[i];
      perBlock[blocks.runBlocks[i]] += blocks.runCounts[i];
    }
    expect(at).toBe(blocks.index.length);
    expect(perBlock).toEqual([...blocks.counts]);
    // Each run lies in one block: every vertex of its quads is inside the
    // block's region of the lattice.
    for (let i = 0; i < blocks.runBlocks.length; i++) {
      const region = plan[blocks.runBlocks[i]];
      for (let k = blocks.runStarts[i]; k < blocks.runStarts[i] + blocks.runCounts[i]; k++) {
        const v = blocks.index[k];
        const r = Math.floor(v / columns);
        const c = v % columns;
        expect(r >= region.row0 && r <= region.row1 && c >= region.col0 && c <= region.col1).toBe(
          true,
        );
      }
    }
    // the dry corner of this sheet leaves whole blocks empty
    expect([...blocks.counts].some((count) => count === 0)).toBe(true);
  });

  it('reads each block extent off the lattice corners', () => {
    for (let b = 0; b < plan.length; b++) {
      const region = plan[b];
      expect(blocks.bounds[b * 4]).toBe(region.col0 * 2 - 40);
      expect(blocks.bounds[b * 4 + 1]).toBe(region.row0 * 2 + 10);
      expect(blocks.bounds[b * 4 + 2]).toBe(region.col1 * 2 - 40);
      expect(blocks.bounds[b * 4 + 3]).toBe(region.row1 * 2 + 10);
    }
  });

  it('copies the chosen blocks to the front, keeping the index order', () => {
    const out = new Uint16Array(blocks.index.length);
    const all = new Uint8Array(plan.length).fill(1);
    expect(compactWaterSheetBlocks(blocks, all, out)).toBe(blocks.index.length);
    expect([...out]).toEqual([...blocks.index]);

    // Two blocks that share quad rows, so their runs interleave row by row:
    // the copy is the whole index with every other block's triangles taken out.
    const some = new Uint8Array(plan.length);
    some[0] = 1;
    some[1] = 1;
    const count = compactWaterSheetBlocks(blocks, some, out);
    const expected: number[] = [];
    for (let i = 0; i < blocks.runBlocks.length; i++) {
      if (!some[blocks.runBlocks[i]]) continue;
      for (let k = 0; k < blocks.runCounts[i]; k++) {
        expected.push(blocks.index[blocks.runStarts[i] + k]);
      }
    }
    expect(blocks.counts[0] > 0 && blocks.counts[1] > 0).toBe(true);
    expect(count).toBe(blocks.counts[0] + blocks.counts[1]);
    expect([...out.subarray(0, count)]).toEqual(expected);
    // Every kept triangle is distinct, so each has one place in the whole index,
    // and the copied triangles keep rising through those places.
    const place = new Map<string, number>();
    for (let i = 0; i < blocks.index.length; i += 3) {
      place.set(`${blocks.index[i]},${blocks.index[i + 1]},${blocks.index[i + 2]}`, i / 3);
    }
    let last = -1;
    for (let i = 0; i < count; i += 3) {
      const at = place.get(`${out[i]},${out[i + 1]},${out[i + 2]}`) ?? -1;
      expect(at).toBeGreaterThan(last);
      last = at;
    }
    expect(compactWaterSheetBlocks(blocks, new Uint8Array(plan.length), out)).toBe(0);
  });

  it('splits a real sheet into the measured blocks', () => {
    expect(waterSheetTilePlan(181, 181, WATER_SHEET_BLOCKS_PER_SIDE)).toHaveLength(81);
  });
});

describe('boxNearestViewDepth', () => {
  it('is the least view depth over the eight corners', () => {
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let n = 0; n < 200; n++) {
      const f = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
      const eye = new THREE.Vector3(rand() * 400 - 200, rand() * 40, rand() * 400 - 200);
      const min = new THREE.Vector3(rand() * 400 - 200, -4, rand() * 400 - 200);
      const max = min.clone().add(new THREE.Vector3(rand() * 60, 8, rand() * 60));
      let brute = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 8; i++) {
        const p = new THREE.Vector3(
          i & 1 ? max.x : min.x,
          i & 2 ? max.y : min.y,
          i & 4 ? max.z : min.z,
        );
        brute = Math.min(brute, f.dot(p.sub(eye)));
      }
      const fast = boxNearestViewDepth(
        f.x,
        f.y,
        f.z,
        eye.x,
        eye.y,
        eye.z,
        min.x,
        min.y,
        min.z,
        max.x,
        max.y,
        max.z,
      );
      expect(fast).toBeCloseTo(brute, 6);
    }
  });
});

describe('the fog facts the fog side of the selection rests on', () => {
  it('never thins the haze over water: the surface is never past the free rise', () => {
    // The deepest a player can stand is the clamped seabed, so the surface is at
    // most that far above their ground; the height haze thins only past its free
    // rise, and everything lower takes the full haze or more.
    expect(WATER_SEABED_CLAMP_YARDS).toBeLessThan(HAZE_FREE_RISE);
    for (let rise = -60; rise <= WATER_SEABED_CLAMP_YARDS; rise += 0.5) {
      for (const strength of [0, 0.4, 1]) {
        expect(hazeThinning(rise, strength), `${rise} ${strength}`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('is solid at and past fog far under the haze knee, at every knee strength', () => {
    for (const [near, far, detail] of [
      [40, 630, 300],
      [30, 394, 187],
      [20, 341, 163],
    ]) {
      for (const strength of [0, 0.5, 1]) {
        const share = hazeKneeShare(strength);
        for (const depth of [far, far + 1, far * 1.5]) {
          expect(hazeKneeBlend(depth, near, far, detail, share)).toBe(1);
        }
      }
    }
  });
});

function mockWaterShaderAssets(): void {
  vi.doMock('../src/render/assets/loader', () => ({
    loadTexture: vi.fn(async () => new THREE.Texture()),
  }));
  vi.doMock('../src/render/assets/preload', () => ({
    registerPreload: vi.fn(),
    registerDeferredPreload: vi.fn((start: () => unknown) => start()),
  }));
  vi.doMock('../src/render/gfx', () => ({
    GFX: { standardMaterials: true },
    SUN_DIR: new THREE.Vector3(1, 1, 1).normalize(),
    sharedUniforms: { uTime: { value: 0 } },
  }));
  vi.doMock('../src/render/textures', () => ({
    waterNormalish: vi.fn(() => new THREE.Texture()),
    waterNormalMaps: vi.fn(() => [new THREE.Texture(), new THREE.Texture()]),
  }));
}

describe('a built sheet draws only the blocks a frame can see', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function builtSheet() {
    vi.resetModules();
    mockWaterShaderAssets();
    const { buildWater } = await import('../src/render/water');
    const { zoneAt } = await import('../src/sim/data');
    await Promise.resolve();
    const water = buildWater(20061);
    const task = water.ensureZone(zoneAt(0, 0));
    await vi.runAllTimersAsync();
    const [mesh] = await task;
    mesh.updateMatrixWorld(true);
    const under = water.meshes.find(
      (m) => m.name === 'water-underside' && m.geometry === mesh.geometry,
    );
    return { water, mesh, under };
  }

  let frame = 0;
  const renderer = () =>
    ({ info: { render: { frame: ++frame } } }) as unknown as THREE.WebGLRenderer;
  const camera = (x: number, y: number, z: number, tx: number, tz: number) => {
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 950);
    cam.position.set(x, y, z);
    cam.lookAt(tx, 0, tz);
    cam.updateMatrixWorld(true);
    return cam;
  };
  const draw = (mesh: THREE.Mesh, r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) =>
    mesh.onBeforeRender(
      r,
      scene,
      cam,
      mesh.geometry,
      mesh.material as THREE.Material,
      null as unknown as THREE.Group,
    );

  it('keeps every block in view from high above with no fog', async () => {
    const { mesh } = await builtSheet();
    const index = mesh.geometry.getIndex();
    if (!index) throw new Error('sheet has no index');
    const kept = index.count;
    const box = mesh.geometry.boundingBox ?? new THREE.Box3();
    const c = box.getCenter(new THREE.Vector3());
    draw(mesh, renderer(), new THREE.Scene(), camera(c.x, 900, c.z + 1, c.x, c.z));
    expect(Math.min(mesh.geometry.drawRange.count, index.count)).toBe(kept);
  });

  it('drops the blocks behind the camera and past fog far, and keeps the ones in view', async () => {
    const { mesh, under } = await builtSheet();
    const index = mesh.geometry.getIndex();
    if (!index) throw new Error('sheet has no index');
    const full = Array.from(index.array);
    const box = mesh.geometry.boundingBox ?? new THREE.Box3();
    const c = box.getCenter(new THREE.Vector3());
    const scene = new THREE.Scene();
    const cam = camera(c.x, 12, box.min.z + 5, c.x, box.max.z);

    // Facing into the sheet from its south edge, no fog: what is behind goes.
    const r1 = renderer();
    draw(mesh, r1, scene, cam);
    const inView = mesh.geometry.drawRange.count;
    expect(inView).toBeGreaterThan(0);
    expect(inView).toBeLessThanOrEqual(full.length);
    // every packed triangle is a kept one
    const keptKeys = new Set(triangleKeys(full));
    for (const key of triangleKeys(index.array, inView)) expect(keptKeys.has(key)).toBe(true);
    // the underside in the same render call takes the same choice without redoing it
    if (under) draw(under, r1, scene, cam);
    expect(mesh.geometry.drawRange.count).toBe(inView);

    // A close fog: the far blocks go too, and the near ones stay.
    scene.fog = new THREE.Fog(0xffffff, 10, 60);
    draw(mesh, renderer(), scene, cam);
    const fogged = mesh.geometry.drawRange.count;
    expect(fogged).toBeLessThan(inView);

    // Turning back to face the whole sheet with no fog restores it.
    scene.fog = null;
    draw(mesh, renderer(), scene, camera(c.x, 900, c.z + 1, c.x, c.z));
    expect(Math.min(mesh.geometry.drawRange.count, index.count)).toBe(full.length);
  });

  it('draws every block in range while the camera is under the surface', async () => {
    const { water, mesh } = await builtSheet();
    const box = mesh.geometry.boundingBox ?? new THREE.Box3();
    const c = box.getCenter(new THREE.Vector3());
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xffffff, 10, 60);
    const cam = camera(c.x, 12, box.min.z + 5, c.x, box.max.z);
    draw(mesh, renderer(), scene, cam);
    const fogged = mesh.geometry.drawRange.count;
    // Report a camera a yard under open water (any deep vertex of the sheet):
    // the fog cull holds, and the blocks past the fog come back.
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const depth = mesh.geometry.attributes.aShoreDepth as THREE.BufferAttribute;
    let wet = -1;
    for (let i = 0; i < depth.count && wet < 0; i++) if (depth.getX(i) > 3) wet = i;
    expect(wet).toBeGreaterThanOrEqual(0);
    water.update(0, pos.getX(wet), pos.getZ(wet), 300, mesh.position.y - 1);
    draw(mesh, renderer(), scene, cam);
    expect(mesh.geometry.drawRange.count).toBeGreaterThan(fogged);
    // Back above the surface, the fog cull returns.
    water.update(0, pos.getX(wet), pos.getZ(wet), 300, mesh.position.y + 30);
    draw(mesh, renderer(), scene, cam);
    expect(mesh.geometry.drawRange.count).toBe(fogged);
  });
});
