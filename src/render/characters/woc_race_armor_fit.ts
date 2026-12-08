// The three.js half of how worn armor follows a race's own build (woc_race_armor_fit_core.ts
// owns the rule and the arithmetic): read where a race body sits on the base body (its `base`
// morph target) once per body file, and give each armor part a race wears a copy of its
// geometry moved to that race's build.
//
// A copy is made once per armor geometry, race and fit (and, for a rigid part, the place it
// hangs), the first time a wearer of that race attaches the file, and is drawn by every
// wearer of that race after: it shares every buffer of the file's own geometry but its
// positions, so it costs one position buffer and links no new program. The levels of detail
// are index lists over the same vertices (assets/geometry_lod.ts), carried onto the copy.
// The copies go when the file's geometry goes (the armor store frees a pack: its geometry's
// dispose takes the copies with it); a copy's own dispose is a no-op, as a copy shares its
// file's buffers and must never free them alone.
//
// A body that ships no `base` target (the fit's shared body, a fixture) changes nothing: its
// wearers draw the file's own geometry, as before.
//
// Cost: a grid query or two a vertex, a few milliseconds a file (recorded as
// WOC_ARMOR_FIT_SPAN). A wearer with a work queue behind it has the file fitted to its race as
// a queue unit of its own before it attaches (woc_armor_packs.ts wocArmorPackAwaitsRaceFit,
// prefitWocArmorForRace here), so the attach only finds the copies; a body built where it
// stands (a preview, the local player, a view under a curtain) fits them on attach.
import * as THREE from 'three';
import { carryGeometryLod, geometryLodSourceOf } from '../assets/geometry_lod';
import { recordBuildSpan } from '../build_spans';
import { logAssetMissOnce } from './asset_miss_log';
import type { WocRigidTemplate } from './woc_armor_bind';
import {
  type ArmorFitBody,
  armorFitBody,
  armorFitPositions,
  armorHeadShare,
  recordWocArmorFitCopy,
  WOC_RACE_BASE_TARGET,
} from './woc_race_armor_fit_core';
import { wocRaceBodyOf } from './woc_race_body';
import { type WocRace, wocRaceHeadType } from './woc_race_core';
import { type WocHeadWarp, wocHeadWarpOf } from './woc_race_head_warp_core';

/** The CPU build ledger's name for fitting one armor geometry to a race it has not met. */
export const WOC_ARMOR_FIT_SPAN = 'view-part:woc-armor-fit';
/** A copy whose every vertex moved less than this (bind units) is not made: the file's own
 *  geometry draws (a helm over a neck the reshape left alone). */
const STILL = 1e-4;

/** Each prepared race body's fit, by `<race>:<fit>`. */
const bodies = new Map<string, ArmorFitBody>();
/** Each prepared armor file's races fitted ahead (prefitWocArmorForRace), by `<race>:<fit>`. */
const fittedAhead = new WeakMap<object, Set<string>>();

/** What a fit reads off a rig: the bones' names in joint order (the head bone and the joints
 *  near it) and their inverse binds (where a rigid part hangs at rest). A body's skeleton
 *  gives it, or a fit's base rig (woc_armor_bind.ts WocRigBind). */
export interface WocArmorFitRig {
  readonly boneNames: readonly string[];
  readonly boneInverses: readonly THREE.Matrix4[];
}
/** Each file geometry's copies, by `<race>:<fit>|<placement>`. */
const copiesOf = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry | null>>();

const keyOf = (race: string, fit: string): string => `${race}:${fit}`;

function floats(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const size = attr.itemSize;
  const out = new Float32Array(attr.count * size);
  for (let i = 0; i < attr.count; i++) {
    for (let c = 0; c < size; c++) out[i * size + c] = attr.getComponent(i, c);
  }
  return out;
}

/**
 * Read where a freshly prepared race body sits on the base body: every skinned mesh of the
 * root that carries the `base` target, in the rig's bind space. Call it once per body file,
 * on the root every character of that body is cloned from, after the rebake into the rig's
 * bind space and the file's merge, and BEFORE prepareWocRaceConform takes the targets off
 * the morph path. A body with no such target fits nothing (any fit read before is dropped).
 */
export function prepareWocRaceArmorFit(root: THREE.Object3D, race: string, fit: string): void {
  const key = keyOf(race, fit);
  const positions: number[] = [];
  const toBase: number[] = [];
  const skinIndex: number[] = [];
  const skinWeight: number[] = [];
  let parents: number[] | null = null;
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.skeleton) return;
    const slot = mesh.morphTargetDictionary?.[WOC_RACE_BASE_TARGET];
    const geometry = geometryLodSourceOf(mesh.geometry);
    const morph = slot === undefined ? undefined : geometry.morphAttributes.position?.[slot];
    const index = geometry.getAttribute('skinIndex');
    const weight = geometry.getAttribute('skinWeight');
    if (!morph || !index || !weight) return;
    // one rig: every body mesh of a file shares the skeleton (shareRigSkeleton)
    const bones = mesh.skeleton.bones;
    parents ??= bones.map((bone) => bones.indexOf(bone.parent as THREE.Bone));
    const own = floats(geometry.getAttribute('position'));
    const delta = floats(morph);
    for (let i = 0; i < own.length; i++) {
      positions.push(own[i]);
      // an absolute target stores the base place itself
      toBase.push(geometry.morphTargetsRelative ? delta[i] : delta[i] - own[i]);
    }
    for (const v of floats(index)) skinIndex.push(v);
    for (const v of floats(weight)) skinWeight.push(v);
  });
  if (!parents || positions.length === 0) {
    bodies.delete(key);
    return;
  }
  bodies.set(key, armorFitBody({ positions, toBase, skinIndex, skinWeight, parents }));
}

/** Whether a race body of this race and fit has a fit for armor (test seam and hosts). */
export function wocRaceArmorFitReady(race: string, fit: string): boolean {
  return bodies.has(keyOf(race, fit));
}

/** Let every copy of a file geometry go for good when the geometry itself goes. */
function onSourceDisposed(event: { target: THREE.BufferGeometry }): void {
  const copies = copiesOf.get(event.target);
  if (!copies) return;
  copiesOf.delete(event.target);
  for (const copy of copies.values()) {
    // the copy's own dispose is a no-op (it never frees alone): the real one
    if (copy) THREE.BufferGeometry.prototype.dispose.call(copy);
  }
}

/** A geometry over `source`'s buffers with its own positions. */
function copyWith(source: THREE.BufferGeometry, positions: Float32Array): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.name = source.name;
  const position = new THREE.BufferAttribute(positions, 3);
  for (const name of Object.keys(source.attributes)) {
    geometry.setAttribute(name, name === 'position' ? position : source.attributes[name]);
  }
  // the piece's design stays the file's (woc_race_conform.ts reads a robe off it)
  recordWocArmorFitCopy(position, source.getAttribute('position'));
  geometry.setIndex(source.index);
  geometry.groups = source.groups;
  geometry.userData = source.userData;
  // it grew (or shrank) with the body: its own bounds
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.dispose = () => undefined;
  carryGeometryLod(source, geometry);
  return geometry;
}

/** The copy of `source` for one race body and placement, made on first ask; null when the
 *  reshape moves nothing of it (the file's own geometry then draws). */
function copyFor(
  key: string,
  source: THREE.BufferGeometry,
  placement: string,
  read: (positions: Float32Array, out: Float32Array) => void,
): THREE.BufferGeometry | null {
  let copies = copiesOf.get(source);
  const slot = `${key}|${placement}`;
  if (copies?.has(slot)) return copies.get(slot) ?? null;
  const started = performance.now();
  let made: THREE.BufferGeometry | null = null;
  try {
    const own = floats(source.getAttribute('position'));
    const out = new Float32Array(own.length);
    read(own, out);
    let most = 0;
    for (let i = 0; i < own.length; i++) most = Math.max(most, Math.abs(out[i] - own[i]));
    made = most < STILL ? null : copyWith(source, out);
  } catch (err) {
    // a part the fit cannot read draws the file's own geometry, for good (named once): the
    // race wears it as fitted to the shared body, never a hole or a failed build
    logAssetMissOnce(
      `woc-armor-fit:${source.uuid}:${key}`,
      `WOC armor part ${source.name || source.uuid} could not be fitted to ${key}, it draws unfitted:`,
      err,
    );
  }
  if (!copies) {
    copies = new Map();
    copiesOf.set(source, copies);
    source.addEventListener('dispose', onSourceDisposed);
  }
  copies.set(slot, made);
  recordBuildSpan(WOC_ARMOR_FIT_SPAN, performance.now() - started, started);
  return made;
}

const _step = new THREE.Matrix4();
const _rest = new THREE.Matrix4();

/** A node's local space to `ancestor`'s, from local transforms (a body is dressed before
 *  its first matrix update); null when the node is not under it. */
function matrixTo(node: THREE.Object3D, ancestor: THREE.Object3D): THREE.Matrix4 | null {
  const out = new THREE.Matrix4();
  let at: THREE.Object3D | null = node;
  while (at && at !== ancestor) {
    out.premultiply(
      at.matrixAutoUpdate ? _step.compose(at.position, at.quaternion, at.scale) : at.matrix,
    );
    at = at.parent;
  }
  return at === ancestor ? out : null;
}

/** The bone a rigid part hangs on (its nearest ancestor that is a joint of `skeleton`). */
function boneOf(mesh: THREE.Object3D, skeleton: THREE.Skeleton): number {
  let at: THREE.Object3D | null = mesh.parent;
  while (at) {
    const joint = skeleton.bones.indexOf(at as THREE.Bone);
    if (joint >= 0) return joint;
    at = at.parent;
  }
  return -1;
}

/** The head's share of the fit: the race's face fit (woc_race_head_warp_core.ts) as a move in
 *  bind space, for whatever rides the head bone (a helm, a hood's crown). Null for a race
 *  whose head is the human's, or a rig with no head bone. */
type HeadFit = {
  joint: number;
  also: number[];
  near: (x: number, y: number, z: number) => number;
  move: (x: number, y: number, z: number, out: Float64Array) => void;
  dropReach: (x: number, y: number, z: number) => number;
  drop: readonly [number, number, number];
};

function headFit(
  warp: WocHeadWarp | null,
  rig: WocArmorFitRig,
  bindMatrix: THREE.Matrix4,
): HeadFit | null {
  if (!warp) return null;
  const joint = rig.boneNames.indexOf('head');
  if (joint < 0) return null;
  // what rides the neck and the chest (a hood's face opening, a robe's hood) takes the
  // head's move too, but only round the head (armorHeadShare `near`): near its middle
  // across and front to back (a pauldron at jaw height never does), and no lower than a
  // little under the neck's rim behind or the chin at the face's front (a robe's collar on
  // the chest never does)
  const also = ['neck', 'chest'].map((name) => rig.boneNames.indexOf(name)).filter((at) => at >= 0);
  // bind space to the head bone's own (where the face fit is drawn) and back
  const toHead = new THREE.Matrix4().multiplyMatrices(rig.boneInverses[joint], bindMatrix);
  const fromHead = toHead.clone().invert();
  return { joint, also, ...armorHeadShare(warp, toHead.elements, fromHead.elements) };
}

/** A skinned part's copy for a race body (it is in the rig's bind space already). */
function fitSkinned(
  key: string,
  body: ArmorFitBody,
  head: HeadFit | null,
  source: THREE.BufferGeometry,
): THREE.BufferGeometry | null {
  const index = source.getAttribute('skinIndex');
  const weight = source.getAttribute('skinWeight');
  if (!index || !weight) return null;
  return copyFor(key, source, 'skin', (positions, out) => {
    armorFitPositions(
      body,
      { positions, skinIndex: floats(index), skinWeight: floats(weight), head },
      out,
    );
  });
}

/** A rigid part's copy for a race body, read through the rest pose of the bone it hangs on
 *  (`toBone`: the part's own space to that bone's). */
function fitRigid(
  key: string,
  body: ArmorFitBody,
  head: HeadFit | null,
  source: THREE.BufferGeometry,
  joint: number,
  toBone: THREE.Matrix4,
  rig: WocArmorFitRig,
  bindMatrix: THREE.Matrix4,
): THREE.BufferGeometry | null {
  // the bone's own space to bind space: the inverse of (its inverse bind times the bind)
  _rest.multiplyMatrices(rig.boneInverses[joint], bindMatrix).invert();
  const toBind = _rest.clone().multiply(toBone);
  if (!Number.isFinite(toBind.determinant()) || toBind.determinant() === 0) return null;
  const fromBind = toBind.clone().invert();
  // to a hundredth of a cell: the same part on the same rig hangs in the same place
  let placement = `${joint}:`;
  for (const e of toBind.elements) placement += `${Math.round(e * 2000)},`;
  return copyFor(key, source, placement, (positions, out) => {
    armorFitPositions(
      body,
      {
        positions,
        skinIndex: null,
        skinWeight: null,
        joint,
        toBind: toBind.elements,
        fromBind: fromBind.elements,
        head,
      },
      out,
    );
  });
}

/** The file geometry a mesh draws over, or null for one the fit leaves alone (no positions,
 *  or a morphing part: it moves on its own path, and no shipped armor part does). */
function sourceOf(mesh: THREE.Mesh): THREE.BufferGeometry | null {
  if (!mesh.geometry?.getAttribute('position')) return null;
  const source = geometryLodSourceOf(mesh.geometry);
  return Object.keys(source.morphAttributes).length > 0 ? null : source;
}

/**
 * Give every armor mesh under `pieces` (a file's parts just attached to `model`, still at
 * their full level of detail) its copy for the race body the model draws: found ready when
 * the file was fitted to the race ahead (prefitWocArmorForRace), made here when not. What
 * rides the head bone takes the race's head reshape instead (a helm on an orc's broader
 * head). Skinned parts are in the rig's bind space already (woc_armor_bind.ts); a rigid part
 * is read through the rest pose of the bone it hangs on. Nothing on a model that draws no
 * race body, or one whose body ships no fit.
 */
export function fitWocArmorToRace(
  model: THREE.Object3D,
  fit: string,
  pieces: readonly THREE.Object3D[],
  skeleton: THREE.Skeleton,
  bindMatrix: THREE.Matrix4,
): void {
  const race = wocRaceBodyOf(model);
  if (!race) return;
  const key = keyOf(race, fit);
  const body = bodies.get(key);
  if (!body) return;
  const rig: WocArmorFitRig = {
    boneNames: skeleton.bones.map((bone) => bone.name),
    boneInverses: skeleton.boneInverses,
  };
  const head = headFit(wocHeadWarpOf(wocRaceHeadType(race, fit)), rig, bindMatrix);
  for (const piece of pieces) {
    piece.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = sourceOf(mesh);
      if (!source) return;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        const copy = fitSkinned(key, body, head, source);
        if (copy) {
          mesh.geometry = copy;
          // a skinned part is culled by its own sphere (woc_armor_bind.ts instantiateWocArmor
          // gives it the file's): the copy's, which grew with the race
          if (copy.boundingSphere) {
            (mesh as THREE.SkinnedMesh).boundingSphere = copy.boundingSphere.clone();
          }
        }
        return;
      }
      const joint = boneOf(mesh, skeleton);
      const bone = joint >= 0 ? skeleton.bones[joint] : null;
      const toBone = bone ? matrixTo(mesh, bone) : null;
      if (!bone || !toBone) return;
      const copy = fitRigid(key, body, head, source, joint, toBone, rig, bindMatrix);
      if (copy) mesh.geometry = copy;
    });
  }
}

/** A node's local space to the space `top` hangs in (`top`'s own transform included), from
 *  local transforms: where a rigid template's mesh sits on its bone once hung (under an
 *  identity wrapper, woc_armor_bind.ts hangWocRigidArmor). */
function matrixThrough(node: THREE.Object3D, top: THREE.Object3D): THREE.Matrix4 {
  const out = new THREE.Matrix4();
  let at: THREE.Object3D | null = node;
  while (at) {
    out.premultiply(
      at.matrixAutoUpdate ? _step.compose(at.position, at.quaternion, at.scale) : at.matrix,
    );
    if (at === top) break;
    at = at.parent;
  }
  return out;
}

/**
 * Fit a prepared armor file to a race's build ahead of its first wearer of that race: every
 * part's copy made as fitWocArmorToRace would make it on attach (the same copies, found there
 * after), off the templates themselves. One queue unit a file and race
 * (woc_armor_packs.ts WOC_ARMOR_FIT_LABEL). `rig`: the file's fit's base rig; `bindMatrix`:
 * the one the file's skinned parts bind with. False when the race body has no fit yet (its
 * body file is not prepared): nothing to fit to.
 */
export function prefitWocArmorForRace(
  prepared: {
    readonly templates: readonly { readonly geometry: THREE.BufferGeometry }[];
    readonly rigid: readonly WocRigidTemplate[];
  },
  race: WocRace,
  fit: string,
  rig: WocArmorFitRig,
  bindMatrix: THREE.Matrix4,
): boolean {
  const key = keyOf(race, fit);
  const body = bodies.get(key);
  if (!body) return false;
  let done = fittedAhead.get(prepared);
  if (!done) {
    done = new Set();
    fittedAhead.set(prepared, done);
  }
  // fitted ahead once, whatever a part does (one the fit cannot read draws unfitted, copyFor)
  done.add(key);
  const head = headFit(wocHeadWarpOf(wocRaceHeadType(race, fit)), rig, bindMatrix);
  for (const template of prepared.templates) {
    const source = geometryLodSourceOf(template.geometry);
    if (!source.getAttribute('position') || Object.keys(source.morphAttributes).length > 0) {
      continue;
    }
    fitSkinned(key, body, head, source);
  }
  for (const part of prepared.rigid) {
    const joint = rig.boneNames.indexOf(part.bone);
    if (joint < 0) continue;
    part.node.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = sourceOf(mesh);
      if (source) {
        fitRigid(key, body, head, source, joint, matrixThrough(mesh, part.node), rig, bindMatrix);
      }
    });
  }
  return true;
}

/** Whether a prepared armor file was fitted to a race's build ahead (prefitWocArmorForRace). */
export function wocArmorFittedFor(prepared: object, race: string, fit: string): boolean {
  return fittedAhead.get(prepared)?.has(keyOf(race, fit)) ?? false;
}

/** Test seam: forget every body's fit (copies already made stay with their geometry). */
export function resetWocRaceArmorFitForTest(): void {
  bodies.clear();
}
