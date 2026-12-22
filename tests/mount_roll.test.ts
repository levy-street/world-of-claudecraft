import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createMountRoll, stepMountRoll } from '../src/render/mount_roll';

/** World velocity direction of the stone's top, over a short step from the origin. */
function topMoves(yaw: number, dx: number, dz: number): THREE.Vector3 {
  const roll = createMountRoll({ x: 0, z: 0 });
  const len = Math.hypot(dx, dz);
  stepMountRoll(roll, { x: (dx / len) * 0.1, z: (dz / len) * 0.1 }, yaw, 1.63);
  const group = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
  const top = new THREE.Vector3(0, 1, 0).applyQuaternion(roll.spin).applyQuaternion(group);
  return top.setY(0).normalize();
}

describe('stepMountRoll', () => {
  it('turns the top of the stone with its travel, whatever way the rider faces', () => {
    for (const yaw of [0, 1.1, -2.4, Math.PI]) {
      for (const [dx, dz] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
        [1, -1],
      ]) {
        const top = topMoves(yaw, dx, dz);
        const len = Math.hypot(dx, dz);
        expect(top.x).toBeCloseTo(dx / len, 3);
        expect(top.z).toBeCloseTo(dz / len, 3);
      }
    }
  });

  it('turns once per circumference and ignores a teleport', () => {
    const roll = createMountRoll({ x: 0, z: 0 });
    const steps = 100;
    for (let i = 1; i <= steps; i++)
      stepMountRoll(roll, { x: 0, z: (i / steps) * 2 * Math.PI * 1.5 }, 0, 1.5);
    expect(Math.abs(roll.spin.w)).toBeCloseTo(1, 5);
    const before = roll.spin.clone();
    stepMountRoll(roll, { x: 500, z: 0 }, 0, 1.5);
    expect(roll.spin.equals(before)).toBe(true);
    expect(roll.x).toBe(500);
  });
});
