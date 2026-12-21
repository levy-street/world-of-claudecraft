// The breath plumes over idle stealthers on the hill: the pure pose and book
// (src/render/hill_plume_core.ts) and the instanced mesh that draws them
// (src/render/hill_plumes.ts), built once and only through the compile gate.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  HILL_PLUME_LIFE,
  hillPlumePose,
  type PlayingPlume,
  stepHillPlumes,
} from '../src/render/hill_plume_core';
import { HillRingVisuals } from '../src/render/hill_ring';
import { HILL_PLUME_LIFETIME_SECONDS } from '../src/sim/pvp/hill_idle';
import type { HillInfo } from '../src/world_api/world_pvp';

function hill(over: Partial<HillInfo> = {}): HillInfo {
  return {
    zoneId: 'z',
    x: 120,
    z: -40,
    radius: 50,
    phase: 'active',
    minutesLeft: 15,
    standing: 'counted',
    inZone: true,
    inside: false,
    holder: 'none',
    holderCount: 0,
    yourCount: 0,
    challenger: 'none',
    challengerCount: 0,
    rivalCount: 0,
    contest: 0,
    contestPaused: false,
    ...over,
  };
}

describe('the plume core', () => {
  it('plays exactly as long as the sim lists it, rising and fading to nothing', () => {
    expect(HILL_PLUME_LIFE).toBe(HILL_PLUME_LIFETIME_SECONDS);
    const start = hillPlumePose(0);
    const late = hillPlumePose(2.5);
    expect(start.alpha).toBeGreaterThan(0.4);
    expect(late.lift).toBeGreaterThan(start.lift);
    expect(late.scale).toBeGreaterThan(start.scale);
    expect(late.alpha).toBeLessThan(start.alpha);
    expect(hillPlumePose(3).alpha).toBe(0);
  });

  it('plays each plume once, even while the readout lists it past its end', () => {
    const playing = new Map<number, PlayingPlume>();
    const listed = [{ seq: 4, x: 1, z: 2 }];
    stepHillPlumes(playing, listed, 0.1);
    expect(playing.get(4)).toEqual({ x: 1, z: 2, age: 0 });
    stepHillPlumes(playing, listed, 3.2);
    expect(playing.get(4)!.age).toBeCloseTo(3.2);
    stepHillPlumes(playing, [], 0.1);
    expect(playing.size).toBe(0);
  });
});

describe('the plume mesh', () => {
  it('compiles once, off the draw path, and holds the first plume until it can draw', async () => {
    const scene = new THREE.Scene();
    const gated: string[] = [];
    let open = () => {};
    const visuals = new HillRingVisuals(
      scene,
      (target) => {
        gated.push(target.name);
        return target.name === 'hill-plume-group'
          ? new Promise<void>((resolve) => {
              open = resolve;
            })
          : Promise.resolve();
      },
      () => 0,
    );
    const plumeGates = () => gated.filter((name) => name === 'hill-plume-group').length;
    visuals.sync(hill());
    visuals.update(1);
    expect(plumeGates()).toBe(0);
    visuals.sync(hill({ plumes: [{ seq: 1, x: 1, z: 1 }] }));
    visuals.update(1);
    expect(plumeGates()).toBe(1);
    const group = scene.getObjectByName('hill-plume-group')!;
    expect(group.visible).toBe(false);
    visuals.update(10); // the gate is still closed: the plume must not age out
    open();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(group.visible).toBe(true);
    visuals.sync(hill());
    visuals.update(0.1);
    expect((scene.getObjectByName('hill-plumes') as THREE.InstancedMesh).count).toBe(1);
    visuals.sync(null);
    visuals.sync(hill({ x: 5, plumes: [{ seq: 1, x: 2, z: 2 }] }));
    visuals.update(0.1);
    expect(plumeGates()).toBe(1);
  });

  it('draws a listed plume over its spot, then clears', () => {
    const scene = new THREE.Scene();
    const visuals = new HillRingVisuals(scene, undefined, () => 10);
    visuals.sync(hill({ plumes: [{ seq: 1, x: 130, z: -45 }] }));
    visuals.update(0.016);
    const mesh = scene.getObjectByName('hill-plumes') as THREE.InstancedMesh;
    expect(mesh.count).toBe(1);
    expect(mesh.visible).toBe(true);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    const at = new THREE.Vector3().setFromMatrixPosition(m);
    expect([at.x, at.y, at.z]).toEqual([130, expect.closeTo(11.6, 3), -45]);
    visuals.sync(hill());
    visuals.update(HILL_PLUME_LIFE);
    expect(mesh.count).toBe(0);
    expect(mesh.visible).toBe(false);
  });
});
