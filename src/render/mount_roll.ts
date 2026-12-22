// Which way a rolling mount (the Riftbound Boulder) turns: from the ground it really
// covered, never from the rider's animation. Its rider treads against the stone, so the
// rider's own "backwards" flag is the opposite of the travel, and a strafe has no flag.

import * as THREE from 'three';

/** A longer step in one frame is a teleport, not a roll. */
const MAX_STEP = 4;

const axis = /* @__PURE__ */ new THREE.Vector3();
const turn = /* @__PURE__ */ new THREE.Quaternion();

/** A stone's orientation in its rider's view group, and where it last stood. */
export interface MountRollState {
  readonly spin: THREE.Quaternion;
  x: number;
  z: number;
}

export function createMountRoll(at: { x: number; z: number }): MountRollState {
  return { spin: new THREE.Quaternion(), x: at.x, z: at.z };
}

/** Roll to the group's new position: the top moves with the travel, whatever way the
 *  rider faces (`yaw`). `radius` is in world yards. */
export function stepMountRoll(
  state: MountRollState,
  at: { x: number; z: number },
  yaw: number,
  radius: number,
): void {
  const dx = at.x - state.x;
  const dz = at.z - state.z;
  state.x = at.x;
  state.z = at.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6 || dist > MAX_STEP || radius <= 0) return;
  // World travel into the group's frame (forward is +z), then the axis up x travel.
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const lx = (dx * c - dz * s) / dist;
  const lz = (dx * s + dz * c) / dist;
  turn.setFromAxisAngle(axis.set(lz, 0, -lx), dist / radius);
  state.spin.premultiply(turn).normalize();
}
