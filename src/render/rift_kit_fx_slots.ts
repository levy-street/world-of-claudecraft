// A fixed pool of glow meshes a kit painter shows a few of per frame (one per
// live heart, echo, thread, marker, ...). Built ONCE at the painter's
// construction under the kit's compile gate; per frame only visibility,
// transform, colour and opacity change. reset() hides exactly the meshes the
// last frame used, so a quiet frame touches nothing.

import * as THREE from 'three';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import type { KitResources } from './rift_kit_fx_kit';

export type KitGlow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

export class GlowSlots {
  private readonly meshes: KitGlow[] = [];
  private used = 0;
  private shown = 0;

  constructor(
    root: THREE.Object3D,
    res: KitResources,
    geometry: THREE.BufferGeometry,
    color: number,
    count: number,
    name: string,
    step: number,
    blend: 'glow' | 'wash' | 'gradient' | 'soft' = 'glow',
    side: THREE.Side = THREE.DoubleSide,
  ) {
    for (let i = 0; i < count; i++) {
      const material =
        blend === 'glow'
          ? res.glow(color, 0, side)
          : blend === 'wash'
            ? res.wash(color, 0, side)
            : blend === 'soft'
              ? res.softGlow(color, 0)
              : res.gradient(0);
      if (blend === 'gradient') material.color.setHex(color);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `${name}-${i}`;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(mesh);
      this.meshes.push(mesh);
    }
  }

  /** Hide what the last frame showed; start handing out from the first slot. */
  reset(): void {
    for (let i = 0; i < this.shown; i++) this.meshes[i].visible = false;
    this.shown = 0;
    this.used = 0;
  }

  /** The next free mesh, made visible (null when the pool is spent). */
  take(): KitGlow | null {
    const mesh = this.meshes[this.used];
    if (!mesh) return null;
    this.used++;
    if (this.used > this.shown) this.shown = this.used;
    mesh.visible = true;
    return mesh;
  }
}
