// An authored NPC outfit (npc_looks.ts NpcLookDef.outfit): a skinned clothing set on the
// WOC rig, worn in place of the NPC's class kit. The file carries its own copy of the rig
// (scripts/fishing_tournament/build_angler_outfit_glb.mjs writes the base's own skin), so
// it binds onto any body of that fit by bone name exactly the way an armor set does
// (woc_armor_bind.ts): rebaked once per file into the body's bind space, then one
// SkinnedMesh per part over the shared geometry, bound to the body's own skeleton.

import * as THREE from 'three';
import { loadGltf } from '../assets/loader';
import {
  instantiateWocArmor,
  type PreparedWocArmor,
  prepareWocArmor,
  wocRigBindOf,
  wocRigSkeletonOf,
} from './woc_armor_bind';

/** One prepared outfit per file and rig (the bone order is the rig's identity). */
const prepared = new Map<string, Promise<PreparedWocArmor | null>>();

function preparedFor(url: string, model: THREE.Object3D): Promise<PreparedWocArmor | null> {
  const rig = wocRigBindOf(model);
  if (!rig) return Promise.resolve(null);
  const key = `${url}|${rig.boneNames.join(',')}`;
  let p = prepared.get(key);
  if (!p) {
    p = loadGltf(url)
      .then((gltf) => prepareWocArmor(gltf.scene.clone(true), rig))
      .catch((err) => {
        console.warn(`[character] npc outfit unavailable (${url}):`, err);
        return null;
      });
    prepared.set(key, p);
  }
  return p;
}

/** Build the outfit's parts for one body: a group the caller hangs beside the body mesh
 *  (so the parts share its transforms) and reveals when linked. Null when the body has no
 *  WOC rig or the file did not load. */
export async function buildNpcOutfit(
  url: string,
  model: THREE.Object3D,
): Promise<THREE.Group | null> {
  const outfit = await preparedFor(url, model);
  const skeleton = wocRigSkeletonOf(model);
  const rig = wocRigBindOf(model);
  if (!outfit || !skeleton || !rig || outfit.templates.length === 0) return null;
  const group = new THREE.Group();
  group.name = 'npc_outfit';
  for (const mesh of instantiateWocArmor(outfit.templates, skeleton, rig.bindMatrix)) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

/** The body mesh's parent: where the outfit hangs so it shares the body's transforms. */
export function npcOutfitParent(model: THREE.Object3D): THREE.Object3D | null {
  let parent: THREE.Object3D | null = null;
  model.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (!parent && sm.isSkinnedMesh && !o.userData.wocArmorPart && !o.userData.weaponMesh) {
      parent = o.parent;
    }
  });
  return parent;
}
