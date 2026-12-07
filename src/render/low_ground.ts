// The Low ground's tile array (low_ground_core.ts owns what it is for): the
// one uniform every Lambert terrain material shares, and the fetch behind it.
//
// The uniform exists before the array does, bound to a 1 px stand-in of the
// tiles' own average, so a material never waits on the network and never
// recompiles: the ground draws in its plain colours until the array lands and
// is painted from the next frame on. A fetch that fails leaves it plain.

import * as THREE from 'three';
import { loadKtx2Texture } from './assets/loader';
import { LOW_GROUND_LAYERS, LOW_GROUND_URL } from './low_ground_core';
import { applyTextureAnisotropy } from './texture_anisotropy';

function plainArray(): THREE.DataArrayTexture {
  // 188 is the sRGB byte of linear 0.5, which the shader's doubling turns
  // into a multiply by one
  const data = new Uint8Array(LOW_GROUND_LAYERS.length * 4).fill(188);
  const texture = new THREE.DataArrayTexture(data, 1, 1, LOW_GROUND_LAYERS.length);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

let uniform: THREE.IUniform<THREE.Texture> | null = null;
let task: Promise<void> | null = null;

/** The shared sampler uniform. Built on first use: a headless import of
 *  terrain.ts allocates nothing. */
export function lowGroundUniform(): THREE.IUniform<THREE.Texture> {
  uniform ??= { value: plainArray() };
  return uniform;
}

/** Fetch the tile array for a target profile that draws the Lambert terrain.
 *  Never rejects: the ground is still a ground without its painting, so a
 *  failed fetch must not hold up the world or a preset change. A later
 *  prepare tries again. */
export function prepareLowGround(): Promise<void> {
  task ??= loadKtx2Texture(LOW_GROUND_URL, { repeat: true }).then(
    (texture) => {
      applyTextureAnisotropy(texture, 'ground');
      const slot = lowGroundUniform();
      if (slot.value !== texture) slot.value.dispose();
      slot.value = texture;
    },
    (err: unknown) => {
      task = null;
      console.warn('Low ground tiles did not load; the ground stays plain', err);
    },
  );
  return task;
}
