// The ranked kit boss floor's light grade (src/render/rift_boss_room_light_core.ts)
// and the rig that settles it (src/render/interior_light_rig.ts applyRiftLightRig):
// Krellun's, Durgan's and Ossenth's boss floors take their themed lift, every other
// floor keeps the crypt rig, a Buried Hoard vault running the same template never
// takes it, and the lift is the rig itself, the same on every graphics preset.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyRiftLightRig } from '../src/render/interior_light_rig';
import { RIM_GLOW_DEFAULT_COLOR } from '../src/render/pbr_fragment_shader';
import {
  RIFT_BOSS_ROOM_GRADES,
  RIFT_LIGHT_RIG_PLAIN,
  riftLightRigFor,
} from '../src/render/rift_boss_room_light_core';
import { MOBS } from '../src/sim/data';
import { generateRiftFloor, riftFloorCount } from '../src/sim/rift/rift_gen';
import { makeVaultSeed } from '../src/sim/rift/vault_seed';

const RIFT_SEED = 15242;

function bossFloor(templateId: string) {
  return {
    spawns: [
      { templateId: 'rift_trash', x: 0, z: 0 },
      { templateId, boss: true },
    ],
  };
}

function targets() {
  return {
    sun: new THREE.DirectionalLight(),
    hemi: new THREE.HemisphereLight(),
    scene: new THREE.Scene(),
    rim: { value: 0 },
    rimColor: { value: new THREE.Color() },
  };
}

describe('riftLightRigFor', () => {
  it('lifts the dark kit boss floors: Krellun, Durgan and Ossenth', () => {
    for (const id of ['rift_boss_tide', 'rift_boss_brute', 'rift_boss_necro']) {
      expect(MOBS[id], id).toBeDefined();
      const rig = riftLightRigFor(bossFloor(id), RIFT_SEED);
      expect(rig.authored).toBe(false);
      expect(rig.bossRoom, id).toBe(RIFT_BOSS_ROOM_GRADES[id]);
    }
  });

  it('keeps the crypt rig on the floors that already read and on trash floors', () => {
    for (const id of ['rift_boss_ember', 'rift_boss_frost', 'rift_boss_arcane']) {
      expect(riftLightRigFor(bossFloor(id), RIFT_SEED).bossRoom).toBeNull();
    }
    expect(
      riftLightRigFor({ spawns: [{ templateId: 'rift_boss_tide' }] }, RIFT_SEED).bossRoom,
    ).toBeNull();
    expect(riftLightRigFor({ spawns: [] }, RIFT_SEED)).toEqual(RIFT_LIGHT_RIG_PLAIN);
  });

  it('a Buried Hoard vault running the same boss keeps its own room light', () => {
    const vault = makeVaultSeed(2, 183);
    expect(riftLightRigFor(bossFloor('rift_boss_tide'), vault).bossRoom).toBeNull();
  });

  it('an authored set piece keeps its own grade and never takes a lift', () => {
    const rig = riftLightRigFor({ authored: true, ...bossFloor('rift_boss_tide') }, RIFT_SEED);
    expect(rig).toEqual({ authored: true, bossRoom: null });
  });

  it('reads a real generated boss floor: the Sunken boss floor takes the tide grade', () => {
    let found = false;
    for (let seed = 1; seed < 400 && !found; seed++) {
      const floor = generateRiftFloor(seed, 20, riftFloorCount(seed, 20) - 1);
      const boss = floor.spawns.find((s) => s.boss);
      if (boss?.templateId !== 'rift_boss_tide') continue;
      found = true;
      expect(riftLightRigFor(floor, seed).bossRoom).toBe(RIFT_BOSS_ROOM_GRADES.rift_boss_tide);
    }
    expect(found).toBe(true);
  });
});

describe('applyRiftLightRig with a boss floor lift', () => {
  it('settles the lift (brighter fill, a themed rim) over the crypt rig', () => {
    const t = targets();
    applyRiftLightRig(RIFT_LIGHT_RIG_PLAIN, t);
    const plainHemi = t.hemi.intensity;
    const plainRim = t.rim.value;
    expect(t.rimColor.value.getHex()).toBe(RIM_GLOW_DEFAULT_COLOR);
    const g = RIFT_BOSS_ROOM_GRADES.rift_boss_tide;
    applyRiftLightRig({ authored: false, bossRoom: g }, t);
    expect(t.hemi.intensity).toBe(g.hemiIntensity);
    expect(t.hemi.intensity).toBeGreaterThan(plainHemi);
    expect(t.rim.value).toBe(g.rimBoost);
    expect(t.rim.value).toBeGreaterThan(plainRim);
    expect(t.sun.intensity).toBe(g.sunIntensity);
    expect(t.scene.environmentIntensity).toBe(g.envIntensity);
    expect(t.rimColor.value.getHex()).toBe(g.rimColor);
    expect(t.sun.color.getHex()).toBe(g.sunColor);
    expect(t.hemi.color.getHex()).toBe(g.hemiSkyColor);
    expect(t.hemi.groundColor.getHex()).toBe(g.hemiGroundColor);
    // Leaving the boss floor restores the crypt rig, rim tint included.
    applyRiftLightRig(RIFT_LIGHT_RIG_PLAIN, t);
    expect(t.hemi.intensity).toBe(plainHemi);
    expect(t.rimColor.value.getHex()).toBe(RIM_GLOW_DEFAULT_COLOR);
  });

  it('every lift brightens, never darkens, the crypt rig', () => {
    const t = targets();
    applyRiftLightRig(RIFT_LIGHT_RIG_PLAIN, t);
    for (const g of Object.values(RIFT_BOSS_ROOM_GRADES)) {
      expect(g.hemiIntensity).toBeGreaterThan(t.hemi.intensity);
      expect(g.sunIntensity).toBeGreaterThanOrEqual(t.sun.intensity);
      expect(g.rimBoost).toBeGreaterThan(t.rim.value);
    }
  });
});
