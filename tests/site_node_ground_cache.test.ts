// The site-node layer keeps each node's ground height per spot (src/render/wood_trees.ts
// groundAt): a shudder or a fall rebuilds the layer every frame, and re-sampling the
// terrain (nine samples a node, about 11 us each) on those frames cost about a
// millisecond a frame while gathering. Pinned by counting terrain samples.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

const samples = vi.hoisted(() => ({ count: 0 }));
vi.mock('../src/sim/world', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/sim/world')>();
  return {
    ...real,
    terrainHeight: (x: number, z: number, seed: number) => {
      samples.count++;
      return real.terrainHeight(x, z, seed);
    },
  };
});

const { buildWoodTrees } = await import('../src/render/wood_trees');
const { GATHER_NODES } = await import('../src/sim/data');

describe('site node ground height is sampled once per spot', () => {
  const row = GATHER_NODES.find((n) => n.type === 'wood');
  if (!row) throw new Error('no wood row');
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(row.pos.x + 3, 2, row.pos.z);

  it('a shudder and a fall rebuild without touching the terrain again', () => {
    const view = buildWoodTrees(1);
    const world = { gatherNodes: [row], nodeHarvestableByMe: () => true };
    view.update(world, camera, 120, 0.016);
    expect(samples.count).toBeGreaterThan(0); // the first build seats the node
    samples.count = 0;
    view.shudder(row.pos.x, row.pos.z);
    for (let i = 0; i < 10; i++) view.update(world, camera, 120, 0.016);
    view.fell(row.id, row.pos.x + 2, row.pos.z, false);
    for (let i = 0; i < 10; i++) view.update(world, camera, 120, 0.016);
    expect(samples.count).toBe(0);
  });

  it('a node that grows on another spot is seated on its new ground', () => {
    const view = buildWoodTrees(1);
    view.update({ gatherNodes: [row] }, camera, 120, 0.016);
    samples.count = 0;
    const moved = { ...row, pos: { ...row.pos, x: row.pos.x + 4 } };
    view.update({ gatherNodes: [moved] }, camera, 120, 0.016);
    expect(samples.count).toBeGreaterThan(0);
  });
});
