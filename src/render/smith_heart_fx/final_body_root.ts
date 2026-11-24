// The Masterless Strength's model root, for the effects that write its
// skin (final_death_skin.ts: the death cinematic's cooling metal). Attached
// once per character view by ../template_model_vfx.ts (the seam the renderer
// calls when it builds or re-takes a view from its pool); the latest view is
// what the effects read (one final boss is in sight at a time; a view
// retired from the scene reads as none). Holds a reference only: no
// geometry, no material, nothing for the GPU to prepare.

import type * as THREE from 'three';

let latest: THREE.Object3D | null = null;

/** Remember `root` as the boss's live view. */
export function attachFinalBodyRoot(root: THREE.Object3D): void {
  latest = root;
}

/** The boss's live view root (null when none is in the scene). */
export function finalBodyRoot(): THREE.Object3D | null {
  if (latest && !latest.parent) return null;
  return latest;
}
