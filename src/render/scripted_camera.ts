// The renderer's free cameras, outside the chase path: the map editor's
// free-cam pose taken verbatim (the editor's 3D mode), and a scripted
// cinematic's shot (scripted_cinematic_core.ts) laid over the finished chase
// camera by its blend weight, so a scene eases in from, and hands back to,
// exactly what the player had. Display-only: neither touches the player's
// camera state (yaw, pitch, distance), so releasing the shot is the chase
// camera again with nothing to restore.

import * as THREE from 'three';
import { scriptedCinematic } from './scripted_cinematic_core';
import { lookAtFrozen } from './static_matrix';

/** The editor's free-cam pose, verbatim (at the base lens `fov`); true (the
 *  caller's chase path is skipped). */
export function placeEditorCamera(
  camera: THREE.PerspectiveCamera,
  lookAt: THREE.Vector3,
  pose: { pos: THREE.Vector3; target: THREE.Vector3 },
  fov: number,
): boolean {
  camera.position.copy(pose.pos);
  lookAt.copy(pose.target);
  setFov(camera, fov);
  lookAtFrozen(camera, lookAt);
  return true;
}

function setFov(camera: THREE.PerspectiveCamera, fov: number): void {
  if (Math.abs(camera.fov - fov) <= 0.01) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

/** Lay the playing scene's shot over the finished chase camera (`chaseAim`,
 *  the chase camera's look point, is left as the later readers want it: the
 *  avatar's eye). No-op when nothing plays. */
export function applyScriptedCamera(
  camera: THREE.PerspectiveCamera,
  chaseAim: THREE.Vector3,
): void {
  const f = scriptedCinematic();
  if (!f.active || f.weight <= 0) return;
  const w = Math.min(1, f.weight);
  const ax = chaseAim.x + (f.tx - chaseAim.x) * w;
  const ay = chaseAim.y + (f.ty - chaseAim.y) * w;
  const az = chaseAim.z + (f.tz - chaseAim.z) * w;
  camera.position.set(
    camera.position.x + (f.px - camera.position.x) * w,
    camera.position.y + (f.py - camera.position.y) * w,
    camera.position.z + (f.pz - camera.position.z) * w,
  );
  setFov(camera, camera.fov + (f.fov - camera.fov) * w);
  lookAtFrozen(camera, _aim.set(ax, ay, az));
}

const _aim = new THREE.Vector3();
