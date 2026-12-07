import type * as THREE from 'three';
import { geometryLodVariant } from '../assets/geometry_lod';

let simplifier: typeof import('meshoptimizer').MeshoptSimplifier | undefined;
let loading: Promise<void> | undefined;
type Position = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

/** Foliage's per-cell ghost shells share authored position/index attributes.
 * Cache by those buffers, not the shell identity, across moving windows. */
export class SceneryIndexCache {
  private sources = new WeakMap<
    Position,
    Map<THREE.BufferAttribute | null, Map<string, Uint32Array>>
  >();

  private entries(geometry: THREE.BufferGeometry): Map<string, Uint32Array> {
    const position = geometry.attributes.position;
    let indices = this.sources.get(position);
    if (!indices) {
      indices = new Map();
      this.sources.set(position, indices);
    }
    let entries = indices.get(geometry.index);
    if (!entries) {
      entries = new Map();
      indices.set(geometry.index, entries);
    }
    return entries;
  }
  find(geometry: THREE.BufferGeometry, key: string): Uint32Array | undefined {
    return this.entries(geometry).get(key);
  }
  store(geometry: THREE.BufferGeometry, key: string, indices: Uint32Array): void {
    this.entries(geometry).set(key, indices);
  }
}

export function prepareSceneryBandGeometry(): Promise<void> {
  loading ??= import('meshoptimizer').then(async ({ MeshoptSimplifier }) => {
    await MeshoptSimplifier.ready;
    simplifier = MeshoptSimplifier;
  });
  return loading;
}

/** How a stand-in's triangles are chosen. 'stored' takes the level the model
 * file itself carries (assets/geometry_lod.ts: cut by the asset build with the
 * texture mapping kept, where the run-time cuts here go by position alone and
 * smear a painted surface), and is the careful cut for a model with none.
 * (Folding edges all the way to a target was tried for the Great Maze's far
 * hedges and stops at about the stored level's count: the model's many seams
 * lock it. Only the grid clustering of 'coarse' goes lower, and it scrambles
 * the paint.) */
export type SceneryReductionMode = 'quality' | 'palm' | 'coarse' | 'stored';

/** Matches the measured prototype, including its nonempty fallback. The
 * targets are per source part, not ratios of a possibly enormous original. */
export function sceneryBandIndices(
  geometry: THREE.BufferGeometry,
  targetTriangles: number,
  requested: SceneryReductionMode,
): Uint32Array {
  let mode = requested;
  if (mode === 'stored') {
    const far = geometryLodVariant(geometry, 'far');
    if (far !== geometry && far.index) return Uint32Array.from(far.index.array);
    mode = 'quality';
  }
  if (!simplifier) throw new Error('Scenery geometry has not been prepared');
  const MeshoptSimplifier = simplifier;
  const p = geometry.attributes.position;
  const base = geometry.index
    ? Uint32Array.from(geometry.index.array)
    : Uint32Array.from({ length: p.count }, (_, i) => i);
  const target = targetTriangles * 3;
  if (base.length <= target) return base;
  const positions = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    positions[i * 3] = p.getX(i);
    positions[i * 3 + 1] = p.getY(i);
    positions[i * 3 + 2] = p.getZ(i);
  }
  const [indices] =
    mode === 'coarse'
      ? MeshoptSimplifier.simplifySloppy(base, positions, 3, null, target, 1)
      : MeshoptSimplifier.simplify(
          base,
          positions,
          3,
          target,
          mode === 'palm' ? 0.03 : 0.01,
          mode === 'palm' ? ['Permissive'] : [],
        );
  if (mode === 'palm' && indices.length > target * 2) {
    const [coarse] = MeshoptSimplifier.simplifySloppy(base, positions, 3, null, target, 1);
    if (coarse.length) return coarse;
    const [fallback] = MeshoptSimplifier.simplify(base, positions, 3, target, 1, ['Permissive']);
    if (fallback.length) return fallback;
  }
  if (indices.length) return indices;
  if (mode === 'coarse') {
    const [fallback] = MeshoptSimplifier.simplify(base, positions, 3, target, 1, ['Permissive']);
    if (fallback.length) return fallback;
  }
  return base;
}
