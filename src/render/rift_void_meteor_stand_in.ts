// The prewarm home of the void shard's reused raid meteor. MageGroundFx mints
// its void flavour (`:void` pooled materials: the telegraph footprint, the
// boundary and vein lines, the rim and countdown bands, the rim-flame
// instances, the beacon motes, and the falling body's crack glow, corona,
// trails and embers) at the first shard, through its own scene add. This
// hidden twin draws one of each with the same material class, blending, side
// and transparency on the same drawable kind (mesh, instanced mesh, line loop,
// line segments, points), so every program the first shard needs is linked
// under the kit's compile gate (attachSceneGroupGated in rift_boss_kit_fx.ts)
// before any kit fight draws. The rock's MeshStandard program is already held
// by the boot manifest ('mage-meteor-rock' in ABILITY_MATERIAL_SOURCES).
//
// Pinned by tests/rift_boss_kit_fx.test.ts: every program signature a live
// void shard draws must have a twin here.

import * as THREE from 'three';
import type { KitResources } from './rift_kit_fx_kit';

const VOID = 0x9a4dff;

export function buildRiftVoidMeteorStandIn(res: KitResources): THREE.Group {
  const root = new THREE.Group();
  root.name = 'rift-void-meteor-stand-in';
  const additive = (side: THREE.Side): THREE.MeshBasicMaterial =>
    res.mat(
      new THREE.MeshBasicMaterial({
        color: VOID,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side,
      }),
    );
  const normal = (side: THREE.Side): THREE.MeshBasicMaterial =>
    res.mat(
      new THREE.MeshBasicMaterial({
        color: VOID,
        transparent: true,
        opacity: 0.5,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side,
      }),
    );
  const lines = (): THREE.LineBasicMaterial =>
    res.mat(
      new THREE.LineBasicMaterial({
        color: VOID,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
  const points = (): THREE.PointsMaterial =>
    res.mat(
      new THREE.PointsMaterial({
        color: VOID,
        size: 0.15,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
  const tri = res.geo(new THREE.BufferGeometry());
  tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3));
  tri.setIndex([0, 1, 2]);
  // Front-side additive (crack glow), back-side additive (corona), double-side
  // additive (inner trail, countdown, rim), double-side normal (outer trail,
  // footprint), additive instanced (rim flames), lines and points.
  root.add(
    new THREE.Mesh(tri, additive(THREE.FrontSide)),
    new THREE.Mesh(tri, additive(THREE.BackSide)),
    new THREE.Mesh(tri, additive(THREE.DoubleSide)),
    new THREE.Mesh(tri, normal(THREE.DoubleSide)),
    new THREE.InstancedMesh(tri, additive(THREE.DoubleSide), 1),
    new THREE.LineLoop(tri, lines()),
    new THREE.LineSegments(tri, lines()),
    new THREE.Points(tri, points()),
  );
  root.visible = false;
  return root;
}
