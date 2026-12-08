// The world trees' camera-occluder fade, lifted out of foliage.ts: the
// hideable records, the eye-to-camera hit test against a tree's trunk circle,
// the per-frame ghosting of its instances through the pool's arm (pooled
// stand-ins behind the gated fade, occluder_fade_gate.ts, or the per-instance
// dither, instanced_dither_fade.ts), and the ghost sources the boot prewarm
// covers.
import type * as THREE from 'three';
import type { InstancedGhostHide, InstancedOccluderGhosts } from './instanced_occluder_ghosts';
import {
  OCCLUDER_FADE_PREFETCH_YD,
  occluderFadeSettled,
  occluderFadesDisabled,
  occluderKeepsInstances,
  withinOccluderFadePrefetch,
} from './occluder_fade_core';
import { TreeHideIndex } from './tree_hide_index_core';

export interface TreeHidePart {
  mesh: THREE.InstancedMesh;
  index: number;
  visibleMatrix: THREE.Matrix4;
}

export interface TreeHideable {
  x: number;
  z: number;
  r: number;
  topY: number;
  /** The canopy as a drum over the trunk: its radius and the height its
   *  foliage starts at (the drum's top is topY). Unset on a bare tree, which
   *  then fades on its trunk circle alone. The trunk test catches a tree the
   *  player walks behind; this one catches a crown hanging between the lens
   *  and the player, which the chase camera's long boom meets far more often
   *  (the camera rides about six yards up, at canopy height). */
  canopyR?: number;
  canopyBaseY?: number;
  /** Ghosted (the fade applied), NOT "occluding": a tree that occludes the
   *  camera while its fade program is still gate-held reads false. */
  hidden: boolean;
  /** Animated fade level (1 = opaque instance, 0.2 = occluding ghost). */
  alpha: number;
  /** One live ghost per part while the fade is active (empty = at rest). */
  ghosts: InstancedGhostHide[];
  parts: TreeHidePart[];
  /** The ghost programs were asked for ahead of the first occlusion. */
  prefetched: boolean;
}

function pointInsideTree(t: TreeHideable, x: number, z: number): boolean {
  const dx = x - t.x,
    dz = z - t.z;
  return dx * dx + dz * dz < t.r * t.r;
}

function segmentCircleEntry(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  r: number,
): number {
  const dx = bx - ax,
    dz = bz - az;
  const a = dx * dx + dz * dz;
  if (a < 1e-12) return Infinity;
  const fx = ax - cx,
    fz = az - cz;
  const c0 = fx * fx + fz * fz - r * r;
  if (c0 < 0) return 0;
  const b = 2 * (fx * dx + fz * dz);
  const disc = b * b - 4 * a * c0;
  if (disc < 0) return Infinity;
  return (-b - Math.sqrt(disc)) / (2 * a);
}

export function cameraSegmentHitsTree(
  t: TreeHideable,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  camX: number,
  camY: number,
  camZ: number,
): boolean {
  // The editor's viewport turns every camera fade off (occluder_fade_core).
  if (occluderFadesDisabled()) return false;
  if (
    (eyeY < t.topY && pointInsideTree(t, eyeX, eyeZ)) ||
    (camY < t.topY && pointInsideTree(t, camX, camZ))
  ) {
    return true;
  }
  const hitT = segmentCircleEntry(eyeX, eyeZ, camX, camZ, t.x, t.z, t.r);
  if (hitT >= 0 && hitT <= 1 && eyeY + (camY - eyeY) * hitT < t.topY) return true;
  return segmentCrossesCanopy(t, eyeX, eyeY, eyeZ, camX, camY, camZ);
}

/**
 * Whether the eye-to-camera segment passes through the tree's canopy drum:
 * the stretch of the segment inside the canopy circle (in plan) must overlap
 * the canopy's height band. A boom that passes under the crown, or over the
 * top, does not fade the tree.
 */
function segmentCrossesCanopy(
  t: TreeHideable,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  camX: number,
  camY: number,
  camZ: number,
): boolean {
  const r = t.canopyR;
  const baseY = t.canopyBaseY;
  if (r === undefined || baseY === undefined || !(r > 0)) return false;
  const dx = camX - eyeX;
  const dz = camZ - eyeZ;
  const fx = eyeX - t.x;
  const fz = eyeZ - t.z;
  const a = dx * dx + dz * dz;
  let t0 = 0;
  let t1 = 1;
  if (a < 1e-12) {
    // A boom straight up or down: inside the circle or not at all.
    if (fx * fx + fz * fz >= r * r) return false;
  } else {
    const b = 2 * (fx * dx + fz * dz);
    const disc = b * b - 4 * a * (fx * fx + fz * fz - r * r);
    if (disc < 0) return false;
    const root = Math.sqrt(disc);
    t0 = Math.max(0, (-b - root) / (2 * a));
    t1 = Math.min(1, (-b + root) / (2 * a));
    if (t0 > t1) return false;
  }
  const y0 = eyeY + (camY - eyeY) * t0;
  const y1 = eyeY + (camY - eyeY) * t1;
  return Math.max(y0, y1) > baseY && Math.min(y0, y1) < t.topY;
}

/** Every InstancedMesh a hideable tree can ghost, repeats included: the ghost
 *  pool clones per SOURCE mesh, so this is the set its programs come from. */
export function* hideableGhostSources(
  trees: readonly TreeHideable[],
): Generator<THREE.InstancedMesh> {
  for (const t of trees) for (const part of t.parts) yield part.mesh;
}

/** One tree, one frame: its instances ghosted through the pool, given whether
 *  the eye-to-camera segment crosses it.
 *  Returns whether the tree's fade is in flight after this frame (it holds
 *  ghosts), which is what the index keeps it on the active list for. */
export function stepTreeHide(
  t: TreeHideable,
  ghosts: InstancedOccluderGhosts,
  hide: boolean,
  dt: number,
  reducedMotion: boolean,
): boolean {
  if (occluderKeepsInstances(hide, t.ghosts.length > 0, ghosts, t.parts)) {
    t.hidden = false;
    t.alpha = 1;
    return false;
  }
  t.hidden = hide;
  if (t.ghosts.length === 0) {
    for (let j = 0; j < t.parts.length; j++) {
      const part = t.parts[j];
      t.ghosts.push(ghosts.hide(part.mesh, part.index, part.visibleMatrix));
    }
  }
  t.alpha = ghosts.step(t.alpha, hide, dt, reducedMotion);
  for (let j = 0; j < t.ghosts.length; j++) ghosts.fade(t.ghosts[j], t.alpha);
  if (!hide && occluderFadeSettled(t.alpha, false)) {
    for (let j = 0; j < t.ghosts.length; j++) ghosts.show(t.ghosts[j]);
    t.ghosts.length = 0;
  }
  return t.ghosts.length > 0;
}

// One index per hideable registry (the array identity), rebuilt when the
// registry grew: buildTrees only ever appends to it.
const indexes = new WeakMap<TreeHideable[], TreeHideIndex>();

function indexFor(trees: TreeHideable[]): TreeHideIndex {
  let index = indexes.get(trees);
  if (!index || index.count !== trees.length) {
    index = new TreeHideIndex(trees, undefined, index?.active ?? []);
    indexes.set(trees, index);
  }
  return index;
}

export function updateTreeHides(
  trees: TreeHideable[],
  ghosts: InstancedOccluderGhosts,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  camX: number,
  camY: number,
  camZ: number,
  dt: number,
  reducedMotion: boolean,
): void {
  // The shipped field has 3k+ hideable trees; a frame looks at three sets of
  // them, each a handful: the cells under the eye-to-camera segment (the only
  // trees the segment can cross), the unlatched trees of the cells the
  // prefetch reach touches (only when the camera moved: a still camera brings
  // no tree into reach), and the trees whose fade is already in flight (a
  // ghosted tree keeps stepping toward its rest whether or not the segment
  // still crosses it). Every other tree is untouched, exactly as the linear
  // walk left it: opaque, unfaded, with nothing to update.
  const index = indexFor(trees);
  index.beginFrame();
  // The dithered ghost links no second program: nothing to ask ahead for.
  if (!ghosts.dithered && index.sweepDue(camX, camZ)) {
    index.forEachUnprefetchedWithin(camX, camZ, OCCLUDER_FADE_PREFETCH_YD, (i) => {
      const t = trees[i];
      if (t.prefetched || !withinOccluderFadePrefetch(t.x, t.z, camX, camZ)) return;
      t.prefetched = true;
      ghosts.prefetchAll(t.parts);
      index.notePrefetched(i);
    });
  }
  index.forEachNearSegment(eyeX, eyeZ, camX, camZ, (i) => {
    const t = trees[i];
    const hide = cameraSegmentHitsTree(t, eyeX, eyeY, eyeZ, camX, camY, camZ);
    if (stepTreeHide(t, ghosts, hide, dt, reducedMotion)) index.active.add(i);
    else index.active.delete(i);
  });
  for (const i of index.active) {
    if (index.visitedThisFrame(i)) continue;
    if (!stepTreeHide(trees[i], ghosts, false, dt, reducedMotion)) index.active.delete(i);
  }
}
