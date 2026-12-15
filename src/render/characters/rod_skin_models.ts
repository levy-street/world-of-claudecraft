// The Master Baiter Invitational rod skins as held rods: the Blender models
// (public/models/tools/rod_skins/<id>.glb, scripts/fishing_tournament/blender/
// rod_skins.py) fitted to the fishing rod's socket frame (fishing_rod_prop.ts).
// Loaded on first need and kept: five small files. Until a skin's file is
// resident the plain procedural rod draws, so a fishing cast never waits on it.
//
// Every clone shares its template's geometry and materials (marked shared, so a
// rod's dispose never frees them). A first-seen skin links its programs behind
// the renderer's compile gate (CharacterVisual.takeRodCompileGate), never ungated.
// Cosmetic only: the rod in the bags decides the catch, never its look.
import type * as THREE from 'three';
import { isRodSkinId, type RodSkinId } from '../../sim/content/fishing_tournament';
import { loadGltf } from '../assets/loader';
import { markSharedGeometry, markSharedMaterial } from '../shared_resource';

/** The skin models' tip height (rod_skins.py TIP_Z, metres, Y up after export). */
export const ROD_SKIN_TIP_Y = 1.78;

export function rodSkinUrl(id: RodSkinId): string {
  return `models/tools/rod_skins/${id}.glb`;
}

const templates = new Map<RodSkinId, THREE.Object3D>();
const requested = new Set<RodSkinId>();

/** Fit a loaded skin for holding: the showcase's hanging lure goes (the cast's
 *  own line runs to the bobber), shadows off, materials and geometry shared and
 *  named so a live-program report traces back here. */
export function prepareRodSkinTemplate(id: string, scene: THREE.Object3D): THREE.Object3D {
  scene.getObjectByName('lure')?.removeFromParent();
  scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // Never a weapon to any overlay, veil or caster sweep that walks held props.
    mesh.userData.weaponVfxMesh = true;
    markSharedGeometry(mesh.geometry);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      material.name = `rod_skin:${id}:${material.name || mesh.name}`;
      markSharedMaterial(material);
    }
  });
  // The Osmium glow shell is a soft halo, never an opaque sleeve.
  const glow = scene.getObjectByName('glow') as THREE.Mesh | undefined;
  if (glow?.isMesh) {
    const material = glow.material as THREE.MeshStandardMaterial;
    material.transparent = true;
    material.opacity = 0.55;
    material.depthWrite = false;
  }
  return scene;
}

/** A skin's template when resident; starts the load and returns null when not.
 *  An unknown id is never loaded (the plain rod draws). */
export function rodSkinTemplate(id: string | null | undefined): THREE.Object3D | null {
  if (!isRodSkinId(id)) return null;
  const ready = templates.get(id);
  if (ready) return ready;
  if (!requested.has(id)) {
    requested.add(id);
    void loadGltf(rodSkinUrl(id))
      .then((gltf) => {
        templates.set(id, prepareRodSkinTemplate(id, gltf.scene));
      })
      .catch(() => {
        // A failed load keeps the plain rod; allow a later retry.
        requested.delete(id);
      });
  }
  return null;
}

const compiled = new Set<string>();

/** True the first time a skin is mounted in this page: only that mount links
 *  new programs, so only it needs the compile gate (a gated rod is hidden, and
 *  gating every cast would blink the rod and its line at each cast start). */
export function claimRodSkinFirstMount(id: string): boolean {
  if (compiled.has(id)) return false;
  compiled.add(id);
  return true;
}

/** The nodes a held skin animates (each optional). */
export interface RodSkinMotion {
  cogMain: THREE.Object3D | null;
  cogSmall: THREE.Object3D | null;
  cogThird: THREE.Object3D | null;
  heart: THREE.Object3D | null;
  twinkle: THREE.Object3D | null;
}

export function rodSkinMotion(root: THREE.Object3D): RodSkinMotion {
  const find = (name: string): THREE.Object3D | null => root.getObjectByName(name) ?? null;
  return {
    cogMain: find('cog_main'),
    cogSmall: find('cog_small'),
    cogThird: find('cog_third'),
    heart: find('heart'),
    twinkle: find('twinkle'),
  };
}

/** Pose a skin's moving parts at time `t` (seconds): the cogs rock against each
 *  other, the heart beats twice and rests, a twinkle runs up the blank. */
export function animateRodSkin(m: RodSkinMotion, t: number): void {
  const rock = Math.sin(t * 0.9);
  if (m.cogMain) m.cogMain.rotation.x = rock * 1.2;
  if (m.cogSmall) m.cogSmall.rotation.x = -rock * 2.6;
  if (m.cogThird) m.cogThird.rotation.x = -rock * 2.1;
  if (m.heart) {
    const ph = (t % 1.4) / 1.4;
    const beat = ph < 0.5 ? Math.max(0, Math.sin(ph * Math.PI * 4)) : 0;
    m.heart.scale.setScalar(1 + beat * 0.08);
  }
  if (m.twinkle) {
    const ph = (t % 2.6) / 2.6;
    const on = ph < 0.18;
    m.twinkle.position.y = 0.45 + (ph / 0.18) * 1.2;
    m.twinkle.scale.setScalar(on ? 0.3 + Math.sin((ph / 0.18) * Math.PI) * 0.9 : 0);
  }
}
