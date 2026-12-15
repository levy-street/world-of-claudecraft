import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FishingRodProp, ROD_LENGTH, ROD_TIP } from '../src/render/characters/fishing_rod_prop';
import {
  animateRodSkin,
  claimRodSkinFirstMount,
  prepareRodSkinTemplate,
  ROD_SKIN_TIP_Y,
  rodSkinMotion,
  rodSkinTemplate,
  rodSkinUrl,
} from '../src/render/characters/rod_skin_models';
import { isSharedGeometry, isSharedMaterial } from '../src/render/shared_resource';
import { ROD_SKIN_IDS } from '../src/sim/content/fishing_tournament';

/** A stand-in skin scene with the nodes the Blender factory names. */
function skinScene(): THREE.Group {
  const scene = new THREE.Group();
  const mesh = (name: string) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, 0.01, 0.01),
      new THREE.MeshStandardMaterial(),
    );
    m.name = name;
    scene.add(m);
    return m;
  };
  mesh('rod');
  mesh('lure');
  mesh('glow');
  mesh('cog_main');
  mesh('heart');
  return scene;
}

describe('rod skin templates', () => {
  it('loads every skin from its own shipped GLB path', () => {
    for (const id of ROD_SKIN_IDS) {
      expect(rodSkinUrl(id)).toBe(`models/tools/rod_skins/${id}.glb`);
    }
  });

  it('never loads an unknown or absent skin (the plain rod draws)', () => {
    expect(rodSkinTemplate(null)).toBeNull();
    expect(rodSkinTemplate(undefined)).toBeNull();
    expect(rodSkinTemplate('forged_skin')).toBeNull();
  });

  it('drops the showcase lure, shares every resource and makes the glow a soft halo', () => {
    const scene = prepareRodSkinTemplate('osmium_glowreel', skinScene());
    expect(scene.getObjectByName('lure')).toBeUndefined();
    scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      expect(mesh.castShadow).toBe(false);
      expect(mesh.userData.weaponVfxMesh).toBe(true);
      expect(isSharedGeometry(mesh.geometry)).toBe(true);
      const material = mesh.material as THREE.MeshStandardMaterial;
      expect(isSharedMaterial(material)).toBe(true);
      expect(material.name.startsWith('rod_skin:osmium_glowreel:')).toBe(true);
    });
    const glow = (scene.getObjectByName('glow') as THREE.Mesh).material as THREE.Material;
    expect(glow.transparent).toBe(true);
    expect(glow.depthWrite).toBe(false);
  });
});

describe('the held rod with a skin', () => {
  it('scales the skin so its tip lands where the plain rod tip is', () => {
    const template = prepareRodSkinTemplate('gilded_reel', skinScene());
    const rod = new FishingRodProp(template, 'gilded_reel');
    expect(rod.skinId).toBe('gilded_reel');
    const fitted = rod.root.children[0];
    expect(fitted.scale.x).toBeCloseTo(ROD_LENGTH / ROD_SKIN_TIP_Y, 6);
    const tip = new THREE.Vector3(0, ROD_SKIN_TIP_Y, 0).multiply(fitted.scale);
    expect(tip.y).toBeCloseTo(ROD_TIP.y, 6);
  });

  it('clones the template and shares its geometry and materials', () => {
    const template = prepareRodSkinTemplate('cogwound_rod', skinScene());
    const a = new FishingRodProp(template, 'cogwound_rod');
    const b = new FishingRodProp(template, 'cogwound_rod');
    const meshA = a.root.getObjectByName('rod') as THREE.Mesh;
    const meshB = b.root.getObjectByName('rod') as THREE.Mesh;
    expect(meshA).not.toBe(meshB);
    expect(meshA.geometry).toBe(meshB.geometry);
    expect(meshA.material).toBe(meshB.material);
    a.dispose();
    expect(template.getObjectByName('rod')).toBeDefined();
  });

  it('keeps the plain procedural rod when no skin is given', () => {
    const rod = new FishingRodProp();
    expect(rod.skinId).toBeNull();
    expect(rod.root.children.length).toBeGreaterThan(3);
    rod.animate(1); // the plain rod is still: a no-op
  });

  it('animates the moving parts it finds, and nothing else', () => {
    const scene = prepareRodSkinTemplate('sweetheart_rod', skinScene());
    const motion = rodSkinMotion(scene);
    expect(motion.cogSmall).toBeNull();
    animateRodSkin(motion, 1);
    expect(motion.cogMain?.rotation.x).toBeCloseTo(Math.sin(0.9) * 1.2, 6);
    animateRodSkin(motion, 0.1); // inside the first beat
    expect(motion.heart?.scale.x).toBeGreaterThan(1);
    animateRodSkin(motion, 1.2); // resting half of the beat
    expect(motion.heart?.scale.x).toBe(1);
  });
});

describe('the rod skin compile gate', () => {
  it('is claimed once per skin: only the first mount links new programs', () => {
    expect(claimRodSkinFirstMount('test_skin_a')).toBe(true);
    expect(claimRodSkinFirstMount('test_skin_a')).toBe(false);
    expect(claimRodSkinFirstMount('test_skin_b')).toBe(true);
  });
});
