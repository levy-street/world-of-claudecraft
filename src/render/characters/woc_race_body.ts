// The three.js half of a race's own body (woc_race_core.ts owns the file names and the
// measured skin). A race body is the fit's base file with the race's body mesh in place of
// the shared one: the same rig and the same skin, so the assembler builds from it exactly as
// it builds from the shared base, every armor file binds to it unchanged, and the far bake,
// the merges and the shadow pass meet nothing new.
//
// The file is written the way an armor file is (scripts/assets/woc_character/
// build_woc_races.mjs): its own vertex quantization, folded into its own inverse bind
// matrices, so it is a third of the size it would be in the shared rig's bind space. Those
// inverses differ from the fit's rig by ONE transform on every joint (rig_merge.ts proves
// the algebra), so the body is rebaked into the rig's bind space once per file
// (bindWocRaceBodyToRig), and from then on a character built from it carries the fit's own
// skeleton data: the armor store prepares each set against ONE rig per fit, whichever body
// asked first.
//
// What IS new is how it takes the skin tone. The shared body is a suit with a little skin
// painted on it, keyed texel by texel on its one material (woc_skin_tint_core.ts). A race
// body SHIPS as two surfaces over one texture, `skin_body` on the faces that are skin and
// `plain_body` on its clothes, and is DRAWN as one: prepareWocRaceBodySurfaces puts both on
// the skin's material, so the file's merge folds them into one mesh (one draw a body, as the
// shared body is, where two materials were two draws and two more in the shadow pass), and
// what the two materials said is kept as a mask over the map (woc_skin_mask_core.ts: which
// texels a skin face draws). The body takes the tone the way a head piece does, by a role
// and a measured reference stamped on its mesh (woc_head_packs.ts reads the same keys off a
// hung head piece), on the `body` surface: the skin layer weighed by that mask, at full
// strength whatever the body wears. Its clothes are outside the mask and never tint.
import * as THREE from 'three';
import { geometryLodSourceOf } from '../assets/geometry_lod';
import { rebakeGeometry, rebakeMatrix, solveRebindTransform } from './rig_merge';
import { remapJoints, type WocRigBind } from './woc_armor_bind';
import type { WocFit } from './woc_armor_core';
import {
  WOC_HEAD_TINT_REF_KEY,
  WOC_HEAD_TINT_ROLE_KEY,
  WOC_HEAD_TINT_SURFACE_KEY,
} from './woc_head_packs';
import { registerWocSkinMask, wocSkinMaskOf } from './woc_head_tint';
import {
  WOC_RACE_BODY_PLAIN_MATERIAL,
  WOC_RACE_BODY_SKIN_MATERIAL,
  type WocRace,
  wocRaceBodySkinRef,
} from './woc_race_core';
import { WOC_SKIN_MASK_SIZE, wocSkinMask } from './woc_skin_mask_core';

/** userData key on a body root built from a race's own file: the race it draws. */
const WOC_RACE_BODY_KEY = 'wocRaceBody';

/** The one material of a mesh (a body mesh never carries a material list). */
const materialOf = (mesh: THREE.Mesh): THREE.Material | null =>
  (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) ?? null;

/**
 * Put a freshly parsed race body's two surfaces on ONE material, so the file's own merge
 * (rig_merge.ts mergeSkinnedParts, which folds parts that share a material) makes one mesh
 * of them. The skin's material is the one kept, and which texels of its map are skin is
 * registered as that map's skin mask (once per map, so once per body file whatever tier
 * prepares it again). Call it once per body file, on the root every character of that body
 * is cloned from, after the rebake into the rig's bind space and before the merge. False,
 * with the body left as parsed, for a body with no skin surface or no map (a fixture's):
 * it then draws as its file says.
 *
 * The mask is read off the skin faces' own coordinates, as the shader samples it at the
 * map's: a body file carries no texture transform, and paints no clothes on a texel a skin
 * face draws (tests/woc_race_files.test.ts holds every shipped body to both).
 */
export function prepareWocRaceBodySurfaces(root: THREE.Object3D): boolean {
  let skin: THREE.SkinnedMesh | null = null;
  const clothes: THREE.SkinnedMesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const name = materialOf(mesh)?.name;
    if (name === WOC_RACE_BODY_SKIN_MATERIAL) skin ??= mesh;
    else if (name === WOC_RACE_BODY_PLAIN_MATERIAL) clothes.push(mesh);
  });
  const skinMesh = skin as THREE.SkinnedMesh | null;
  const material = skinMesh ? (materialOf(skinMesh) as THREE.MeshStandardMaterial) : null;
  const map = material?.map ?? null;
  if (!skinMesh || !material || !map) return false;
  if (!wocSkinMaskOf(map)) {
    // level 0's triangles: a coarser level draws a part of the same faces
    const geometry = geometryLodSourceOf(skinMesh.geometry);
    const uv = geometry.getAttribute('uv');
    if (!uv) return false;
    const flat = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) {
      flat[i * 2] = uv.getX(i);
      flat[i * 2 + 1] = uv.getY(i);
    }
    const mask = new THREE.DataTexture(
      wocSkinMask(flat, geometry.index ? geometry.index.array : null),
      WOC_SKIN_MASK_SIZE,
      WOC_SKIN_MASK_SIZE,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    );
    mask.name = `${map.name || 'race body'}:skin mask`;
    mask.magFilter = THREE.LinearFilter;
    mask.minFilter = THREE.LinearFilter;
    mask.generateMipmaps = false;
    mask.needsUpdate = true;
    registerWocSkinMask(map, mask);
  }
  for (const mesh of clothes) {
    // only clothes painted on the body's own map can share its material (every shipped
    // body's are; any other keeps its own, and is outside the mask's say)
    if ((materialOf(mesh) as THREE.MeshStandardMaterial).map === map) mesh.material = material;
  }
  return true;
}

/**
 * Mark a fresh clone of a race body: the root says which race's body it is, and every mesh
 * drawing the body's skin material carries the tint role and the body's measured reference,
 * on the `body` surface when that material's map has a skin mask (the prepared body: skin
 * and clothes on the one material), as a plain skin piece when it has none (a body drawn
 * as its file ships it, skin on a material of its own). Call it on the clone BEFORE any
 * material pass (the file material's name is what tells the body's material from any
 * other, and a tier's material pass may rebuild a material without it).
 */
export function stampWocRaceBody(root: THREE.Object3D, race: WocRace, fit: WocFit): void {
  root.userData[WOC_RACE_BODY_KEY] = race;
  const ref = wocRaceBodySkinRef(race, fit);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = materialOf(mesh) as THREE.MeshStandardMaterial | null;
    if (mat?.name !== WOC_RACE_BODY_SKIN_MATERIAL) return;
    mesh.userData[WOC_HEAD_TINT_ROLE_KEY] = 'skin';
    mesh.userData[WOC_HEAD_TINT_REF_KEY] = [...ref];
    if (wocSkinMaskOf(mat.map)) mesh.userData[WOC_HEAD_TINT_SURFACE_KEY] = 'body';
  });
}

/** The race whose own body a built model draws, or null for one standing on the fit's
 *  shared body (a race body still on the wire, or a rig that is no WOC body at all). */
export function wocRaceBodyOf(root: THREE.Object3D): WocRace | null {
  return (root.userData[WOC_RACE_BODY_KEY] as WocRace | undefined) ?? null;
}

/**
 * Rebake a freshly parsed race body into the fit's rig bind space, in place: every skinned
 * mesh under `root` gets its vertices moved by the one transform between its file's bind
 * and the rig's, its joints renumbered into the rig's bone order, and is bound to ONE
 * skeleton of this root's own bones carrying the rig's inverses and bind matrix. Call it
 * once per body file, on the root every character of that body is cloned from, before the
 * file's other geometry passes. False (the body left exactly as parsed) when the file is no
 * body of this rig: a bone the rig has is missing, or no single transform relates the two
 * binds. The caller then builds on the shared body.
 */
export function bindWocRaceBodyToRig(root: THREE.Object3D, rig: WocRigBind): boolean {
  const meshes: THREE.SkinnedMesh[] = [];
  const byName = new Map<string, THREE.Bone>();
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    if ((o as THREE.Bone).isBone) byName.set(o.name, o as THREE.Bone);
  });
  if (meshes.length === 0) return false;
  const bones: THREE.Bone[] = [];
  for (const name of rig.boneNames) {
    const bone = byName.get(name);
    if (!bone) return false;
    bones.push(bone);
  }
  const rigIndex = new Map(rig.boneNames.map((name, i) => [name, i] as const));
  const rebaked: { mesh: THREE.SkinnedMesh; geometry: THREE.BufferGeometry }[] = [];
  for (const mesh of meshes) {
    const remap: number[] = [];
    const canon: THREE.Matrix4[] = [];
    for (const bone of mesh.skeleton.bones) {
      const i = rigIndex.get(bone.name);
      if (i === undefined) return false;
      remap.push(i);
      canon.push(rig.boneInverses[i]);
    }
    const t = solveRebindTransform(canon, mesh.skeleton.boneInverses);
    if (!t) return false;
    const geometry = rebakeGeometry(
      mesh.geometry,
      rebakeMatrix(rig.bindMatrix, mesh.bindMatrix, t),
    );
    remapJoints(geometry, remap);
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    rebaked.push({ mesh, geometry });
  }
  // nothing is written until every mesh is known to fit the rig
  const skeleton = new THREE.Skeleton(
    bones,
    rig.boneInverses.map((m) => m.clone()),
  );
  for (const { mesh, geometry } of rebaked) {
    mesh.geometry = geometry;
    mesh.bind(skeleton, rig.bindMatrix);
  }
  return true;
}
