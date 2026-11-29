// The Masterless Strength's model root, for the effects that write its
// skin (final_death_skin.ts: the death cinematic's cooling metal). Attached
// once per character view by ../template_model_vfx.ts (the seam the renderer
// calls when it builds or re-takes a view from its pool); the latest view is
// what the effects read (one final boss is in sight at a time; a view
// retired from the scene reads as none). Its bones are looked up once each
// (the close-up frames the head bone, final_death_face_fx.ts lights its
// eyes). Holds references only: no geometry, no material, nothing for the
// GPU to prepare.

import * as THREE from 'three';
import { installFinalAshShader } from './final_death_ash_shader';

let latest: THREE.Object3D | null = null;
/** Each view's bones by name, found once (a view's rig never changes). */
const BONES = new WeakMap<THREE.Object3D, Map<string, THREE.Object3D | null>>();

/** Remember `root` as the boss's live view. */
export function attachFinalBodyRoot(root: THREE.Object3D): void {
  latest = root;
  installFinalBodyAsh(root);
}

const newColor = () => new THREE.Color(0, 0, 0);

/** Hang the cooling hook (final_death_ash_shader.ts) on every body material
 *  under `root` before its first compile (idempotent; a model still loading
 *  is caught again by the skin's first write). */
export function installFinalBodyAsh(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material;
    if (Array.isArray(m)) for (const x of m) installFinalAshShader(x, newColor);
    else if (m) installFinalAshShader(m, newColor);
  });
}

/** The boss's live view root (null when none is in the scene). */
export function finalBodyRoot(): THREE.Object3D | null {
  if (latest && !latest.parent) return null;
  return latest;
}

/** The live view's bone `name` (the rig's own: `head`, `chest`...), null
 *  when no view stands or the rig has no such bone. Found once per view. */
export function finalBodyBone(name: string): THREE.Object3D | null {
  const root = finalBodyRoot();
  if (!root) return null;
  let bones = BONES.get(root);
  if (!bones) {
    bones = new Map();
    BONES.set(root, bones);
  }
  let bone = bones.get(name);
  if (bone === undefined) {
    bone = null;
    root.traverse((o) => {
      if (!bone && (o as THREE.Bone).isBone && o.name.toLowerCase() === name.toLowerCase())
        bone = o;
    });
    // A rig still loading has no bones yet: ask again later.
    if (bone) bones.set(name, bone);
  }
  return bone;
}
