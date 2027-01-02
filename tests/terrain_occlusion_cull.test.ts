import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  beginChunkGeometry,
  type ChunkCutSet,
  fillChunkIndexRow,
  fillChunkVertexRow,
} from '../src/render/terrain_chunk_build';
import {
  createTerrainOcclusionCull,
  measureOcclusionBoxes,
  OCCLUSION_PLACEMENTS_KEY,
  type OcclusionSun,
  solidChunkPositions,
} from '../src/render/terrain_occlusion_cull';

const CHUNK = 60;
const QUADS = 10;
const GRID = { size: CHUNK, countX: 20, countZ: 20, originX: -600, originZ: -600 };
const FAR = 700;
const drawn = (mesh: THREE.Object3D): boolean => mesh.visible && mesh.layers.mask !== 0;

// The game's sun rig: a 210 yd box aimed at the player from `elevation`, out on +x.
function sunAt(elevation: number): OcclusionSun {
  const position = new THREE.Vector3(Math.cos(elevation), Math.sin(elevation), 0);
  return {
    castShadow: true,
    position: position.multiplyScalar(240),
    target: { position: new THREE.Vector3() },
    shadow: { camera: { top: 105, near: 1, far: 480 } },
  };
}

// A terrain chunk as the mesher lays it out: surface grid, skirt ring, and one
// six-index slot per quad. `hole` drops a quad the way a boolean cut does.
function chunk(x0: number, z0: number, hole = false): THREE.Mesh {
  const width = QUADS + 3;
  const positions = new Float32Array(width * width * 3);
  const indices: number[] = [];
  for (let j = 0; j < width; j++) {
    for (let i = 0; i < width; i++) {
      const ci = Math.min(QUADS, Math.max(0, i - 1));
      const cj = Math.min(QUADS, Math.max(0, j - 1));
      const x = x0 + (ci * CHUNK) / QUADS;
      const ground = x >= 120 && x <= 180 ? 40 : 0;
      const skirt = ci !== i - 1 || cj !== j - 1 ? 20 : 0;
      positions.set([x, ground - skirt, z0 + (cj * CHUNK) / QUADS], (j * width + i) * 3);
      if (i === width - 1 || j === width - 1) continue;
      const a = j * width + i;
      const dropped = hole && i === 5 && j === 5;
      indices.push(
        ...(dropped ? [a, a, a, a, a, a] : [a, a + width, a + 1, a + 1, a + width, a + width + 1]),
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  const mesh = new THREE.Mesh(geometry);
  mesh.matrixAutoUpdate = false;
  return mesh;
}

function scene() {
  const terrain = new THREE.Group();
  for (let z = -600; z < 600; z += CHUNK) {
    for (let x = -600; x < 600; x += CHUNK) terrain.add(chunk(x, z));
  }
  const scenery = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 8, 0);
  const cull = createTerrainOcclusionCull(
    () => terrain,
    () => [scenery],
    GRID,
  );
  const add = (x: number, y = 5, z = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4));
    mesh.position.set(x, y, z);
    mesh.updateMatrixWorld(true);
    mesh.matrixAutoUpdate = false;
    scenery.add(mesh);
    return mesh;
  };
  // Ground is folded a few chunks per frame; run past the whole field.
  const settle = (sun: OcclusionSun | null = null): void => {
    for (let i = 0; i < 100; i++) {
      cull.begin(camera, FAR, sun);
      cull.end();
    }
    cull.begin(camera, FAR, sun);
  };
  return { terrain, scenery, camera, cull, add, settle };
}

describe('terrain occlusion cull', () => {
  it('hides only what stands behind the hill, and only between begin and end', () => {
    const s = scene();
    const behind = s.add(300);
    const open = s.add(-300);
    const tall = s.add(300, 120);
    s.settle();
    expect([drawn(behind), drawn(open), drawn(tall)]).toEqual([false, true, true]);
    expect(s.cull.stats()).toEqual({ candidates: 3, hidden: 1 });
    s.cull.end();
    expect(drawn(behind)).toBe(true);
  });

  it('puts back the exact layers a mesh was on', () => {
    const s = scene();
    const behind = s.add(300);
    behind.layers.mask = 5;
    s.settle();
    expect(behind.layers.mask).toBe(0);
    s.cull.end();
    expect(behind.layers.mask).toBe(5);
    s.cull.end(); // an undrawn or indoor frame: nothing is hidden any more
    expect(s.cull.stats().hidden).toBe(0);
  });

  it('takes no cover from ground past the drawn distance', () => {
    const s = scene();
    const behind = s.add(300);
    s.settle();
    expect(drawn(behind)).toBe(false);
    s.cull.begin(s.camera, 110, null); // the hill starts at 120
    expect(drawn(behind)).toBe(true);
  });

  it('keeps casters out to the full width and depth of the light box', () => {
    const s = scene();
    s.camera.rotation.y = -Math.PI / 2;
    const atTheSide = s.add(215, 5, -90); // inside the 105 yd half width
    const pastIt = s.add(215, 5, -140);
    const reachingIn = s.add(260); // centre past the far plane, near side inside
    reachingIn.geometry = new THREE.BoxGeometry(50, 4, 4);
    for (const mesh of [atTheSide, pastIt, reachingIn]) mesh.castShadow = true;
    s.settle(null);
    expect([atTheSide, pastIt, reachingIn].map(drawn)).toEqual([false, false, false]);
    s.cull.begin(s.camera, FAR, sunAt(0.18));
    expect([atTheSide, pastIt, reachingIn].map(drawn)).toEqual([true, false, true]);
  });

  it('pads its boxes for sway and swell, and gives a card its turning circle', () => {
    const still = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4));
    const [box] = measureOcclusionBoxes(still) ?? [];
    for (const side of [box.maxX, box.topY, box.maxZ, -box.minX, -box.bottomY, -box.minZ]) {
      expect(side).toBeGreaterThanOrEqual(2 + 4); // water.ts swell margin
    }
    const card = new THREE.InstancedMesh(new THREE.PlaneGeometry(20, 4), undefined, 1);
    card.setMatrixAt(0, new THREE.Matrix4());
    const [turning] = measureOcclusionBoxes(card) ?? [];
    expect(turning.maxZ).toBeGreaterThanOrEqual(10 + 4);
  });

  it('never trusts the stored box of a mesh whose vertices are rewritten in place', () => {
    const s = scene();
    const smoke = s.add(300);
    s.settle();
    expect(drawn(smoke)).toBe(false);
    const position = smoke.geometry.getAttribute('position') as THREE.BufferAttribute;
    position.setY(0, 200);
    position.needsUpdate = true;
    s.cull.begin(s.camera, FAR, null);
    expect(drawn(smoke)).toBe(true);
    s.settle(); // its stale boundingBox must not be measured again
    expect(drawn(smoke)).toBe(true);
    // Nor when the rewrite came before the first measurement.
    const early = s.add(300);
    early.geometry.computeBoundingBox();
    const at = early.geometry.getAttribute('position') as THREE.BufferAttribute;
    at.setY(0, 200);
    at.needsUpdate = true;
    s.settle();
    expect(drawn(early)).toBe(true);
  });

  it('keeps a hidden caster while the live light can still throw its shadow into view', () => {
    const s = scene();
    const caster = s.add(230);
    caster.castShadow = true;
    s.settle(sunAt(1)); // high sun: the light box ends well short of it
    expect(drawn(caster)).toBe(false);
    s.cull.begin(s.camera, FAR, sunAt(0.18)); // low sun: the box stretches past it
    expect(drawn(caster)).toBe(true);
    s.cull.begin(s.camera, FAR, null); // no shadow pass, nothing to protect
    expect(drawn(caster)).toBe(false);
  });

  it('draws a batch the moment its instances are repacked into view', () => {
    const s = scene();
    const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 4, 4), undefined, 2);
    batch.matrixAutoUpdate = false;
    const pack = (...xs: number[]): void => {
      xs.forEach((x, i) => {
        batch.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 5, 0));
      });
      batch.count = xs.length;
      batch.instanceMatrix.needsUpdate = true;
    };
    pack(300, 330);
    s.scenery.add(batch);
    s.settle();
    expect(drawn(batch)).toBe(false);
    pack(60);
    s.cull.begin(s.camera, FAR, null);
    expect(drawn(batch)).toBe(true);
    s.settle();
    expect(drawn(batch)).toBe(true);
    pack(330); // and it can be hidden again once measured
    s.settle();
    expect(drawn(batch)).toBe(false);
  });

  it('bounds a detail batch by every placement of its owner, whatever it draws now', () => {
    const s = scene();
    const owner = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 4, 4), undefined, 2);
    owner.matrixAutoUpdate = false;
    for (const [i, x] of [300, 330].entries()) {
      owner.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 5, 0));
    }
    owner.count = 0;
    const detail = new THREE.InstancedMesh(owner.geometry, undefined, 2);
    detail.matrixAutoUpdate = false;
    detail.userData[OCCLUSION_PLACEMENTS_KEY] = owner;
    detail.count = 0;
    owner.add(detail);
    s.scenery.add(owner);
    s.settle();
    detail.count = 1; // repacked while walking: no new measurement is needed
    detail.instanceMatrix.needsUpdate = true;
    s.cull.begin(s.camera, FAR, null);
    expect(drawn(detail)).toBe(false);
    owner.setMatrixAt(1, new THREE.Matrix4().makeTranslation(-300, 5, 0));
    owner.instanceMatrix.needsUpdate = true;
    s.cull.begin(s.camera, FAR, null);
    expect(drawn(detail)).toBe(true);
  });

  it('draws a mesh whose geometry or place changed since it was measured', () => {
    const s = scene();
    const [swapped, moved] = [s.add(300), s.add(300)];
    s.settle();
    expect([drawn(swapped), drawn(moved)]).toEqual([false, false]);
    swapped.geometry = new THREE.BoxGeometry(4, 400, 4);
    moved.matrixWorld.setPosition(60, 5, 0);
    s.cull.begin(s.camera, FAR, null);
    expect([drawn(swapped), drawn(moved)]).toEqual([true, true]);
  });

  it('hides a mesh without hiding its children', () => {
    const s = scene();
    const parent = s.add(300);
    const child = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
    child.position.set(0, 150, 0);
    parent.add(child);
    child.updateMatrixWorld(true);
    child.matrixAutoUpdate = false;
    s.settle();
    expect([drawn(parent), drawn(child), parent.visible]).toEqual([false, true, true]);
  });

  it('bounds the measuring work one frame can take', () => {
    const s = scene();
    s.settle();
    s.cull.end();
    const batches = Array.from({ length: 12 }, () => {
      const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 4, 4), undefined, 1000);
      batch.matrixAutoUpdate = false;
      for (let i = 0; i < 1000; i++) {
        batch.setMatrixAt(i, new THREE.Matrix4().makeTranslation(300 + (i % 20), 5, 0));
      }
      s.scenery.add(batch);
      return batch;
    });
    const reads = (): number => batches.filter((b) => b.geometry.boundingBox !== null).length;
    let last = 0;
    for (let i = 0; i < 60; i++) {
      s.cull.begin(s.camera, FAR, null);
      expect(reads() - last).toBeLessThanOrEqual(3);
      last = reads();
    }
    expect(last).toBe(12);
  });

  it('spreads the walk of a large scene over frames, and still finds all of it', () => {
    const s = scene();
    s.settle();
    s.cull.end();
    for (let i = 0; i < 1500; i++) s.add(300);
    let last = s.cull.stats().candidates;
    for (let i = 0; i < 100; i++) {
      s.cull.begin(s.camera, FAR, null);
      const { candidates } = s.cull.stats();
      expect(candidates - last).toBeLessThanOrEqual(400);
      last = candidates;
    }
    expect(s.cull.stats()).toEqual({ candidates: 1500, hidden: 1500 });
  });

  it('loses nothing while later walks are under way', () => {
    const s = scene();
    const crowd = new THREE.Group();
    const moving = new THREE.Group();
    s.scenery.add(crowd, moving);
    for (let i = 0; i < 20; i++) {
      crowd.add(s.add(300));
      moving.add(s.add(300));
    }
    // The walk takes the last child first: these hold the meshes back to its end,
    // and make it outlast the rescan interval.
    for (let i = 0; i < 30_000; i++) crowd.add(new THREE.Object3D());
    const run = (frames: number, check?: () => void): void => {
      for (let i = 0; i < frames; i++) {
        s.cull.begin(s.camera, FAR, null);
        check?.();
      }
    };
    run(200);
    expect(s.cull.stats()).toEqual({ candidates: 40, hidden: 40 });
    run(200, () => expect(s.cull.stats().candidates).toBe(40));
    // The tree changes with a walk part done: one group leaves, one is rehung.
    run(20);
    s.scenery.remove(crowd);
    s.scenery.remove(moving);
    const rehung = new THREE.Group();
    rehung.add(moving);
    s.scenery.add(rehung);
    run(300);
    expect(s.cull.stats()).toEqual({ candidates: 20, hidden: 20 });
  });

  it('measures a block by the part of a shared vertex buffer it draws', () => {
    const shared = new THREE.PlaneGeometry(400, 10, 40, 1);
    shared.rotateX(-Math.PI / 2); // as the ocean apron: this alone bumps the version
    const block = new THREE.BufferGeometry();
    block.setAttribute('position', shared.getAttribute('position'));
    block.setIndex([0, 1, 41]);
    const [box] = measureOcclusionBoxes(new THREE.Mesh(block)) ?? [];
    expect(box.minX).toBeLessThan(-200);
    expect(box.maxX).toBeLessThan(-180);
  });

  it('leaves alone every mesh whose bounds are not vouched for', () => {
    const s = scene();
    const moving = s.add(300);
    moving.matrixAutoUpdate = true;
    const unbounded = s.add(300);
    unbounded.frustumCulled = false;
    const grass = s.add(300);
    grass.userData.renderCategory = 'grass';
    s.settle();
    expect([drawn(moving), drawn(unbounded), drawn(grass)]).toEqual([true, true, true]);
    expect(s.cull.stats().candidates).toBe(0);
  });

  it('stops occluding with ground that was evicted or swapped for a holed chunk', () => {
    for (const change of ['evict', 'hole'] as const) {
      const s = scene();
      const behind = s.add(300);
      s.settle();
      expect(drawn(behind)).toBe(false);
      s.cull.end();
      for (const child of [...s.terrain.children] as THREE.Mesh[]) {
        const { min } = child.geometry.boundingBox as THREE.Box3;
        if (min.x !== 120) continue;
        if (change === 'evict') s.terrain.remove(child);
        else child.geometry = chunk(min.x, min.z, true).geometry;
      }
      // New ground arriving at the same time must not mask the loss.
      for (let x = 600; x < 3000; x += CHUNK) s.terrain.add(chunk(x, 0));
      // The very next frame, before any new ground could be folded.
      s.cull.begin(s.camera, FAR, null);
      expect(drawn(behind), change).toBe(true);
    }
  });

  it('forgets a whole evicted hill at once, and never again hides behind it', () => {
    const s = scene();
    const row = Array.from({ length: 41 }, (_, i) => s.add(300, 5, (i - 20) * 10));
    s.camera.rotation.y = -Math.PI / 2; // face the hill, so no end of the row is behind
    s.settle();
    expect(row.some(drawn)).toBe(false);
    s.cull.end();
    for (const child of [...s.terrain.children] as THREE.Mesh[]) {
      if (child.geometry.boundingBox?.min.x === 120) s.terrain.remove(child);
    }
    s.cull.begin(s.camera, FAR, null);
    expect(row.every(drawn)).toBe(true);
    s.settle();
    expect(row.every(drawn)).toBe(true);
  });

  it('keeps the ground next to a swapped chunk, and refolds what shared its place', () => {
    const s = scene();
    const [behind, aside] = [s.add(300), s.add(300, 5, -100)];
    s.settle();
    expect([drawn(behind), drawn(aside)]).toEqual([false, false]);
    s.cull.end();
    // An overlapping twin is folded, then the original under it leaves.
    const at = (z: number): THREE.Mesh =>
      s.terrain.children.find((c) => {
        const box = (c as THREE.Mesh).geometry.boundingBox;
        return box?.min.x === 120 && box.min.z === z;
      }) as THREE.Mesh;
    const original = at(0);
    s.terrain.add(chunk(120, 0));
    s.settle();
    s.cull.end();
    s.terrain.remove(original);
    s.cull.begin(s.camera, FAR, null);
    expect([drawn(behind), drawn(aside)]).toEqual([false, false]);
  });

  it('draws a mesh that turned in place, and drops one whose group was detached', () => {
    const s = scene();
    const turned = s.add(300);
    const group = new THREE.Group();
    group.add(s.add(310));
    s.scenery.add(group);
    s.settle();
    expect([drawn(turned), s.cull.stats().candidates]).toEqual([false, 2]);
    turned.matrixWorld.multiply(new THREE.Matrix4().makeScale(1, 60, 1));
    s.cull.begin(s.camera, FAR, null);
    expect(drawn(turned)).toBe(true);
    s.scenery.remove(group);
    s.settle();
    expect(s.cull.stats().candidates).toBe(1);
  });

  it('boxes an instanced batch per occupied square, and not at all when one is parked', () => {
    const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 6, 2), undefined, 3);
    const place = (i: number, x: number, y: number): void => {
      batch.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, 20));
    };
    place(0, 20, 0);
    place(1, 24, 10);
    place(2, 400, 0);
    const boxes = measureOcclusionBoxes(batch);
    expect(boxes).toHaveLength(2);
    if (!boxes) return;
    expect(boxes[0].topY).toBeGreaterThanOrEqual(13); // the taller of the pair
    expect(boxes[1].minX).toBeGreaterThan(380);
    batch.setMatrixAt(1, new THREE.Matrix4().makeScale(0, 0, 0));
    expect(measureOcclusionBoxes(batch)).toBeNull();
  });

  it('accepts only whole chunks as occluders', () => {
    expect(solidChunkPositions(chunk(0, 0).geometry)).not.toBeNull();
    expect(solidChunkPositions(chunk(0, 0, true).geometry)).toBeNull();
  });

  it('reads the chunks the real mesher builds, whole and cut', () => {
    const build = (cuts: ChunkCutSet | null): THREE.BufferGeometry => {
      const state = beginChunkGeometry(-30, -30, 60, 2, 20061, false, 2.6, false, cuts);
      for (let row = 0; row < state.gh; row++) fillChunkVertexRow(state, row);
      for (let row = 0; row < state.gh - 1; row++) fillChunkIndexRow(state, row);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(state.positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(state.indices, 1));
      return geometry;
    };
    const whole = build(null);
    expect(solidChunkPositions(whole)).toBe(whole.getAttribute('position').array);
    const y = whole
      .getAttribute('position')
      .getY(Math.floor(whole.getAttribute('position').count / 2));
    const cut = { cuts: [{ x: 0, y, z: 0, radius: 12 }], patches: undefined, knockouts: undefined };
    expect(solidChunkPositions(build(cut))).toBeNull();
  });

  it('brackets the live draw in the renderer, restored even when the draw throws', () => {
    const renderer = readFileSync(new URL('../src/render/renderer.ts', import.meta.url), 'utf8');
    expect(renderer).toMatch(
      /try \{\s+if \(present\) this\.beginTerrainOcclusion\(fogFar\);\s+presented = presentFrame\(host, dt, present\);\s+\} finally \{\s+this\.terrainOcclusion\?\.end\(\);/,
    );
    expect(renderer).toContain(
      "if (renderLayerDisabled('terrainocc') || arrivalCoverActive()) return;",
    );
    expect(renderer).toContain(
      "if (this.fogState !== 'outdoor' || this.editorCam !== null || !isBuiltinWorldActive()) return;",
    );
    expect(renderer).toContain('const sun = this.webgl.shadowMap.enabled ? this.sun : null;');
    const roots = /createTerrainOcclusionCull\([\s\S]*?\(\) => \[([\s\S]*?)\],/.exec(renderer)?.[1];
    expect(
      roots
        ?.split(',')
        .map((root) => root.trim())
        .filter(Boolean),
    ).toEqual([
      'this.terrainView.group',
      'this.farTerrainView.group',
      'this.waterView.group',
      'this.foliage.group',
      '...this.zoneFeatureGroups.map((entry) => entry.group)',
    ]);
  });
});
