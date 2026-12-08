import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RiftKitBodyFootprints } from '../src/render/rift_kit_body_footprint';
import {
  RIFT_KIT_FOOTPRINT_SAMPLES,
  riftKitFootprintBoundsAdd,
  riftKitFootprintBoundsReset,
  riftKitFootprintCentreInto,
  riftKitFootprintShiftInto,
  riftKitFootprintStride,
} from '../src/render/rift_kit_body_footprint_core';

// Tholaris's robed model is drawn 2 to 3 yd behind his entity point at rift
// scale; his rune circle and the copies' sigils must sit under the DRAWN body.

describe('rift kit body footprint (pure)', () => {
  it('the centre is the middle of the sampled x/z bounds; none without samples', () => {
    const b = riftKitFootprintBoundsReset({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, count: 0 });
    expect(riftKitFootprintCentreInto({ x: 0, z: 0 }, b)).toBeNull();
    riftKitFootprintBoundsAdd(b, -1, -3);
    riftKitFootprintBoundsAdd(b, 1, -1);
    riftKitFootprintBoundsAdd(b, Number.NaN, 5);
    expect(riftKitFootprintCentreInto({ x: 0, z: 0 }, b)).toEqual({ x: 0, z: -2 });
  });

  it('the shift lands on the body, clamped to the max', () => {
    expect(riftKitFootprintShiftInto({ x: 0, z: 0 }, 10, 10, 10, 7.5, 6)).toEqual({
      x: 10,
      z: 7.5,
    });
    const far = riftKitFootprintShiftInto({ x: 0, z: 0 }, 0, 0, 0, -20, 3);
    expect(far.x).toBeCloseTo(0, 9);
    expect(far.z).toBeCloseTo(-3, 9);
    expect(riftKitFootprintShiftInto({ x: 0, z: 0 }, 1, 2, Number.NaN, 0, 3)).toEqual({
      x: 1,
      z: 2,
    });
  });

  it('the stride caps the samples', () => {
    expect(riftKitFootprintStride(10)).toBe(1);
    const n = 100_000;
    expect(Math.ceil(n / riftKitFootprintStride(n))).toBeLessThanOrEqual(
      RIFT_KIT_FOOTPRINT_SAMPLES,
    );
  });
});

describe('rift kit body footprint (scene)', () => {
  it('finds the entity view and follows its turned, scaled, offset body', () => {
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    group.userData.entityId = 7;
    // The body's mesh stands 1 unit behind the group origin (local -z).
    const body = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1).translate(0, 1, -1));
    group.add(body);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2));
    proxy.visible = false;
    group.add(proxy);
    group.scale.setScalar(2.82);
    group.position.set(50, 0, 20);
    group.rotation.y = Math.PI / 2; // local -z faces world -x
    scene.add(group);
    scene.updateMatrixWorld(true);
    const feet = new RiftKitBodyFootprints(scene);
    const out = feet.into(7, 50, 20, 10, { x: 0, z: 0 });
    expect(out.x).toBeCloseTo(50 - 2.82, 4);
    expect(out.z).toBeCloseTo(20, 4);
    // No view: the entity point itself.
    expect(feet.into(99, 3, 4, 10, { x: 0, z: 0 })).toEqual({ x: 3, z: 4 });
  });
});
