// The landmark giants of the world's own tree family: the kapok that stands
// where the Palmreach keeps its banyans, the colossus that stands where the
// Nightbloom keeps its night elders and, grown grim, where the Wraithwood keeps
// its haunted giants, and the great oak on the Evergarden's lawns
// (woc_trees_core.ts WOC_GREAT_TREE_URLS). Each is one clone per greatTrees
// record, the record the sim builds the trunk collider from, sized by the same
// rule the kit's old giants use (great_tree_look_core.ts): the models are
// authored with a root flare a yard and a half wide, so the flare lands on the
// collider ring at every size.
//
// The leaf paint on these trees is near neutral (woc_trees_core.ts), so the
// zone's leaf colour is set on the cloned leaf materials here; the scatter does
// the same per instance.
import type * as THREE from 'three';
import { loadGltf } from './assets/loader';
import { registerDeferredPreload } from './assets/preload';
import { groundSlopeAt, trunkShear } from './tree_root_slope_core';
import { WOC_CANOPY_FLOOR, WOC_GREAT_TREE_URLS } from './woc_trees_core';
import { applySurfaceDetail, GREAT_TREE_BARK_DETAIL, isBarkMaterialName } from './worn_stone';

export type WocGreatTree = keyof typeof WOC_GREAT_TREE_URLS;

const scenes: Partial<Record<WocGreatTree, THREE.Group>> = {};
for (const kind of Object.keys(WOC_GREAT_TREE_URLS) as WocGreatTree[]) {
  registerDeferredPreload(() =>
    loadGltf(WOC_GREAT_TREE_URLS[kind]).then((gltf) => {
      scenes[kind] = gltf.scene;
    }),
  );
}

// One material per (source, leaf colour): the loader's cache is shared and
// immutable, and every giant of a zone wears the same clone.
const dressed = new Map<string, THREE.Material>();
function dress(
  source: THREE.Material,
  leafHex: number,
  barkHex: number,
  barkLiftHex: number,
): THREE.Material {
  const leaf = /^Leaves/.test(source.name);
  const key = `${source.uuid}:${leaf ? leafHex : `bark${barkHex}:${barkLiftHex}`}`;
  let made = dressed.get(key);
  if (!made) {
    made = source.clone();
    const std = made as THREE.MeshStandardMaterial;
    if (!leaf) {
      std.color?.setHex(barkHex);
      // A colour the bark's own paint has none of cannot be multiplied in (an
      // oak's bark is orange brown: no blue to keep), so a zone that wants its
      // trunk cool adds a little of it, shaped by the same painting.
      if (barkLiftHex) {
        std.emissive?.setHex(barkLiftHex);
        std.emissiveMap = std.map;
      }
    }
    if (leaf) {
      std.color?.setHex(leafHex);
      // the same small neutral floor the scattered crowns take, so a crown in
      // its own shadow never goes black
      std.emissive?.setRGB(...WOC_CANOPY_FLOOR);
      std.emissiveMap = std.map;
    } else if (isBarkMaterialName(source.name)) {
      applySurfaceDetail(std, 'bark', GREAT_TREE_BARK_DETAIL);
    }
    dressed.set(key, made);
  }
  return made;
}

/**
 * One landmark giant standing at (x, y, z), or null while its model is still
 * loading. `y` is the ground under it; like the kit's giants it stands a
 * third of a yard (times its scale) into the ground so its roots never show a seam.
 */
export function standWocGreatTree(
  kind: WocGreatTree,
  leafHex: number,
  x: number,
  y: number,
  z: number,
  scale: number,
  yaw: number,
  /** multiplied over the bark's paint: a haunted wood stands its giants dark */
  barkHex = 0xffffff,
  /** added under the bark's paint (see dress): the Hollow's violet on an oak */
  barkLiftHex = 0,
  /** the ground's height, when the giant's trunk is to follow its hillside (it always is
   *  in the world; a prewarm twin stands on nothing) */
  heightAt?: (x: number, z: number) => number,
): THREE.Object3D | null {
  const scene = scenes[kind];
  if (!scene) return null;
  const tree = scene.clone(true);
  tree.position.set(x, y - 0.3 * scale, z);
  tree.scale.setScalar(scale);
  tree.rotation.y = yaw;
  // The trunk's own matrix carries the shear and the crown's does not (a hill tips the roots,
  // never the crown): a giant's flare is a yard and a half of root, several across.
  const shear = heightAt
    ? trunkShear(groundSlopeAt(x, z, Math.max(2.2, 1.5 * scale), heightAt), yaw)
    : null;
  tree.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (
      shear &&
      (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).name.startsWith('Bark')
    ) {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      mesh.matrix.elements[1] += shear[0];
      mesh.matrix.elements[9] += shear[1];
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((m) => dress(m, leafHex, barkHex, barkLiftHex))
      : dress(mesh.material, leafHex, barkHex, barkLiftHex);
  });
  return tree;
}

/**
 * One of each landmark giant, dressed as the zones dress them, for the boot
 * prewarm scene (great_tree_prewarm.ts): their landmark-bark programs link
 * there and never on the frame a giant first enters view. Leaf and bark colour
 * are uniforms, so one clone covers every zone's tint.
 */
export function wocGreatTreePrewarmTrees(): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  for (const kind of Object.keys(WOC_GREAT_TREE_URLS) as WocGreatTree[]) {
    const tree = standWocGreatTree(kind, 0xffffff, 0, 0, 0, 1, 0);
    if (tree) out.push(tree);
  }
  return out;
}
