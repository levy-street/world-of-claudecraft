// Where a body is DRAWN on the floor, for kit effects that must sit under it
// (Durgan's crown band, and any ring that must sit under a body). Pure part and
// the why: rift_kit_body_footprint_core.ts.
//
// The entity views are the renderer's own groups (direct scene children
// tagged userData.entityId); this reads them, never writes. Per model it
// measures once: the largest visible mesh's posed vertices (a capped stride,
// SkinnedMesh.getVertexPosition applies the pose) folded into the group's own
// space. Per frame it is one cached matrix multiply. A missing view is
// retried on a slow clock, so a body out of view range costs nothing.

import * as THREE from 'three';
import {
  type RiftKitFootprint,
  type RiftKitFootprintBounds,
  riftKitCrownBandFloor,
  riftKitFootprintBoundsAdd,
  riftKitFootprintBoundsReset,
  riftKitFootprintCentreInto,
  riftKitFootprintShiftInto,
  riftKitFootprintStride,
} from './rift_kit_body_footprint_core';

const RETRY_SEC = 0.5;
const MAX_TRACKED = 16;

interface Tracked {
  group: THREE.Object3D | null;
  mesh: THREE.Mesh | null;
  /** The footprint centre in the group's own space (null until measured). */
  ox: number;
  oz: number;
  /** The lowest drawn vertex above the group's origin, in world yards (a
   *  hovering robe's hem). */
  lift: number;
  /** The crown (the centre of the top band of drawn vertices), in the
   *  group's own space; `hasCrown` false until measured. */
  cx: number;
  cy: number;
  cz: number;
  measured: boolean;
  retryAt: number;
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();

/** Resolves the drawn footprint of entity bodies in `scene`. */
export class RiftKitBodyFootprints {
  private readonly tracked = new Map<number, Tracked>();
  private readonly bounds: RiftKitFootprintBounds = {
    minX: 0,
    maxX: 0,
    minZ: 0,
    maxZ: 0,
    count: 0,
  };
  private readonly centre: RiftKitFootprint = { x: 0, z: 0 };
  private time = 0;

  constructor(private readonly scene: THREE.Object3D | undefined) {}

  /** Advance the retry clock (once per frame). */
  tick(dt: number): void {
    this.time += dt;
  }

  /** Forget every body (a new fight, or the kit going away). */
  clear(): void {
    this.tracked.clear();
  }

  /** The drawn footprint of entity `id` near (`ax`, `az`) into `out`: the
   *  entity point itself when no view is found, at most `maxShift` yards off
   *  it. */
  into(
    id: number,
    ax: number,
    az: number,
    maxShift: number,
    out: RiftKitFootprint,
  ): RiftKitFootprint {
    out.x = ax;
    out.z = az;
    const t = this.resolve(id);
    if (!t?.group || !t.measured) return out;
    _v.set(t.ox, 0, t.oz).applyMatrix4(t.group.matrixWorld);
    return riftKitFootprintShiftInto(out, ax, az, _v.x, _v.z, maxShift);
  }

  /** How high the body `id` is drawn off its own floor point (world yards),
   *  null until measured. */
  lift(id: number): number | null {
    const t = this.resolve(id);
    return t?.group && t.measured ? t.lift : null;
  }

  /** Where the body `id` is DRAWN at its crown (the top of the head), in
   *  world space, into `out`; false (out untouched) until measured. Carried
   *  through the group, so it follows the body as it moves and turns. */
  crownInto(id: number, out: { x: number; y: number; z: number }): boolean {
    const t = this.resolve(id);
    if (!t?.group || !t.measured) return false;
    _v.set(t.cx, t.cy, t.cz).applyMatrix4(t.group.matrixWorld);
    out.x = _v.x;
    out.y = _v.y;
    out.z = _v.z;
    return true;
  }

  private resolve(id: number): Tracked | null {
    let t = this.tracked.get(id);
    if (t?.group && t.group.parent === this.scene && t.mesh && this.inGroup(t.mesh, t.group)) {
      if (!t.measured) this.measure(t);
      return t;
    }
    if (t && this.time < t.retryAt) return null;
    if (!t) {
      if (this.tracked.size >= MAX_TRACKED) this.tracked.clear();
      t = {
        group: null,
        mesh: null,
        ox: 0,
        oz: 0,
        lift: 0,
        cx: 0,
        cy: 0,
        cz: 0,
        measured: false,
        retryAt: 0,
      };
      this.tracked.set(id, t);
    }
    t.group = null;
    t.mesh = null;
    t.measured = false;
    t.retryAt = this.time + RETRY_SEC;
    const scene = this.scene;
    if (!scene) return null;
    for (const child of scene.children) {
      if (child.userData.entityId !== id) continue;
      t.group = child;
      break;
    }
    if (!t.group) return null;
    t.mesh = this.bodyMesh(t.group);
    if (!t.mesh) return null;
    this.measure(t);
    return t;
  }

  private inGroup(mesh: THREE.Object3D, group: THREE.Object3D): boolean {
    let o: THREE.Object3D | null = mesh;
    while (o) {
      if (o === group) return mesh.visible;
      o = o.parent;
    }
    return false;
  }

  /** The visible mesh with the most vertices (the body, not a prop or a
   *  click proxy). */
  private bodyMesh(group: THREE.Object3D): THREE.Mesh | null {
    let best: THREE.Mesh | null = null;
    let most = 0;
    group.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const pos = mesh.geometry?.getAttribute('position');
      if (!pos || pos.count <= most) return;
      most = pos.count;
      best = mesh;
    });
    return best;
  }

  private measure(t: Tracked): void {
    const { group, mesh } = t;
    if (!group || !mesh) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos || pos.count === 0) return;
    group.updateWorldMatrix(true, true);
    // Mesh space to the group's own space.
    _inv.copy(group.matrixWorld).invert();
    _m.multiplyMatrices(_inv, mesh.matrixWorld);
    const b = riftKitFootprintBoundsReset(this.bounds);
    const stride = riftKitFootprintStride(pos.count);
    const groupY = group.matrixWorld.elements[13];
    let lowY = Number.POSITIVE_INFINITY;
    let lowLocal = Number.POSITIVE_INFINITY;
    let topLocal = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < pos.count; i += stride) {
      mesh.getVertexPosition(i, _v);
      _w.copy(_v).applyMatrix4(mesh.matrixWorld);
      if (Number.isFinite(_w.y) && _w.y < lowY) lowY = _w.y;
      _v.applyMatrix4(_m);
      riftKitFootprintBoundsAdd(b, _v.x, _v.z);
      if (Number.isFinite(_v.y)) {
        if (_v.y < lowLocal) lowLocal = _v.y;
        if (_v.y > topLocal) topLocal = _v.y;
      }
    }
    t.lift = Number.isFinite(lowY) ? lowY - groupY : 0;
    // The crown: the centre of the top band of vertices (the head, not the
    // whole body's middle, which a hunched or leaning rig carries off it).
    const band = riftKitCrownBandFloor(lowLocal, topLocal);
    let n = 0;
    let sx = 0;
    let sz = 0;
    for (let i = 0; i < pos.count; i += stride) {
      mesh.getVertexPosition(i, _v);
      _v.applyMatrix4(_m);
      if (!(_v.y >= band)) continue;
      sx += _v.x;
      sz += _v.z;
      n++;
    }
    t.cx = n > 0 ? sx / n : 0;
    t.cz = n > 0 ? sz / n : 0;
    t.cy = Number.isFinite(topLocal) ? topLocal : 0;
    const c = riftKitFootprintCentreInto(this.centre, b);
    if (!c) return;
    t.ox = c.x;
    t.oz = c.z;
    t.measured = true;
  }
}
