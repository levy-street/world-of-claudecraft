// Makes the human heads' neck tuck (woc_head_neck_tuck_core.ts) onto their base pieces, once per
// file, as a morph target of their own (WOC_HEAD_NECK_TUCKED_MORPH) beside the face sliders, so
// the dressing drives it by name under a collar exactly as it drives a race face's
// (woc_head_look_core.ts wocHeadCollarMorphs). Called by the head store as a file's pieces are
// first prepared (woc_head_packs.ts rigidOf), before any piece is cloned or drawn: three builds
// a geometry's morph texture at its first draw, and every hung clone and every geometry level
// shares this geometry's morph lists (geometry_lod.ts hands its variants the same lists).
import * as THREE from 'three';
import { WOC_HEAD_NECK_TUCKED_MORPH } from './woc_head_catalog';
import { wocHeadNeckOf, wocHeadNeckTuckMoves, wocHumanHeadBaseOf } from './woc_head_neck_tuck_core';
import { WOC_HEAD_LANDMARKS } from './woc_race_head_warp_core';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _toBone = new THREE.Matrix4();
const _fromBone = new THREE.Matrix4();
const _toLocal = new THREE.Matrix3();

/** The tucked neck of one human head base geometry as a morph target (in the geometry's own
 *  space, relative or absolute as its other targets are), or null where it has no neck to tuck.
 *  `toBone` takes the geometry's places into the head bone's space. */
function tuckTarget(
  geometry: THREE.BufferGeometry,
  toBone: THREE.Matrix4,
  mid: number,
): THREE.BufferAttribute | null {
  const place = geometry.getAttribute('position');
  if (!place) return null;
  // the piece's places in the head bone's space (the pack's dequantization rides its matrix)
  const places = new Float32Array(place.count * 3);
  for (let i = 0; i < place.count; i++) {
    _v.fromBufferAttribute(place, i)
      .applyMatrix4(toBone)
      .toArray(places, i * 3);
  }
  const neck = wocHeadNeckOf(places);
  if (!neck) return null;
  const moves = wocHeadNeckTuckMoves(places, neck, mid);
  // ...and each move back into the piece's own space
  _toLocal.setFromMatrix4(toBone).invert();
  const relative = geometry.morphTargetsRelative;
  const out = new Float32Array(place.count * 3);
  for (let i = 0; i < place.count; i++) {
    _v.fromArray(moves, i * 3).applyMatrix3(_toLocal);
    // an absolute target stores the moved place itself
    if (!relative) _v.add(_w.fromBufferAttribute(place, i));
    _v.toArray(out, i * 3);
  }
  const target = new THREE.BufferAttribute(out, 3);
  target.name = WOC_HEAD_NECK_TUCKED_MORPH;
  return target;
}

/**
 * Give the human head base piece under `root` its tucked neck. `root` is a piece as prepared on
 * the head bone (woc_armor_bind.ts prepareWocArmor takes it off the bone, so its own matrix is
 * its place in the head bone's space; one still on its bone is read the same). A geometry that
 * carries the shape already only has the mesh's dictionary brought up to it. Anything else under
 * `root` (a race face, a hairstyle, a nose) is untouched, and so is a base piece with no neck to
 * tuck.
 */
export function addWocHeadNeckTuck(root: THREE.Object3D): void {
  root.updateWorldMatrix(true, true);
  // (the head bone's space: whatever the piece hangs from, if it hangs at all)
  const bone = root.parent;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const letter = wocHumanHeadBaseOf(mesh.name);
    if (!letter) return;
    const geometry = mesh.geometry;
    let at = (geometry.morphAttributes.position ?? []).findIndex(
      (t) => t.name === WOC_HEAD_NECK_TUCKED_MORPH,
    );
    if (at < 0) {
      _toBone.copy(mesh.matrixWorld);
      if (bone) _toBone.premultiply(_fromBone.copy(bone.matrixWorld).invert());
      const target = tuckTarget(geometry, _toBone, WOC_HEAD_LANDMARKS[letter].mid);
      if (!target) return;
      // pushed onto the geometry's OWN lists (its levels share them)
      geometry.morphAttributes.position ??= [];
      const targets = geometry.morphAttributes.position;
      targets.push(target);
      // a geometry carrying normal targets carries one per position target, in step (the
      // normals stand as they were: the neck is drawn in under a collar, out of sight)
      const normals = geometry.morphAttributes.normal;
      if (normals) {
        const normal = geometry.getAttribute('normal');
        const still = new Float32Array(target.count * 3);
        if (!geometry.morphTargetsRelative && normal) {
          for (let i = 0; i < normal.count; i++)
            _v.fromBufferAttribute(normal, i).toArray(still, i * 3);
        }
        const flat = new THREE.BufferAttribute(still, 3);
        flat.name = WOC_HEAD_NECK_TUCKED_MORPH;
        normals.push(flat);
      }
      at = targets.length - 1;
    }
    // the mesh's own dictionary and influences, at rest (a clone copies both)
    mesh.morphTargetDictionary ??= {};
    if (mesh.morphTargetDictionary[WOC_HEAD_NECK_TUCKED_MORPH] !== undefined) return;
    mesh.morphTargetDictionary[WOC_HEAD_NECK_TUCKED_MORPH] = at;
    mesh.morphTargetInfluences ??= [];
    const count = geometry.morphAttributes.position?.length ?? 0;
    while (mesh.morphTargetInfluences.length < count) mesh.morphTargetInfluences.push(0);
  });
}
