// The three.js half of a race's head wearing the human head's pieces
// (woc_race_head_warp_core.ts owns the map and the arithmetic): give a race head type its own
// copy of a human head file's prepared pieces, every vertex, slider move and normal moved
// onto the race's head by its measured face fit (woc_race_face_core.ts).
//
// Made once per human head file and race head type (woc_head_packs.ts rigidOf), piece by
// piece the first time a body of that race hangs it, and kept for the life of the file (head
// files are never freed): the pieces are the file's own nodes, cloned, each mesh over a
// geometry of its own that shares the file's buffers but its positions, normals and slider
// moves. Its levels of detail are index lists over the same vertices, carried onto the copy.
// The race's OWN core file (its sculpted face) is never moved: it is the race's already.
//
// A helm or hood worn over such a head is moved by the same map (woc_race_armor_fit.ts), so
// it sits on the race's head as it sits on the human's.
import * as THREE from 'three';
import { carryGeometryLod, geometryLodSourceOf } from '../assets/geometry_lod';
import { recordBuildSpan } from '../build_spans';
import { logAssetMissOnce } from './asset_miss_log';
import type { WocRigidTemplate } from './woc_armor_bind';
import {
  type WocHeadWarp,
  wocHeadPiercingSiteOf,
  wocHeadWarpOf,
  wocHeadWarpSurface,
  wocSettleMove,
} from './woc_race_head_warp_core';

/** The CPU build ledger's name for warping one head file's pieces for a race. */
export const WOC_HEAD_WARP_SPAN = 'view-part:woc-head-warp';

/** The bone every head piece hangs on (as three names it). */
const HEAD_BONE = 'head';

function floats(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const size = attr.itemSize;
  const out = new Float32Array(attr.count * size);
  for (let i = 0; i < attr.count; i++) {
    for (let c = 0; c < size; c++) out[i * size + c] = attr.getComponent(i, c);
  }
  return out;
}

const _step = new THREE.Matrix4();

/** A node's local space to `ancestor`'s (inclusive of `ancestor`'s own transform when
 *  `withAncestor`), from local transforms. */
function chainTo(
  node: THREE.Object3D,
  ancestor: THREE.Object3D,
  withAncestor: boolean,
): THREE.Matrix4 {
  const out = new THREE.Matrix4();
  let at: THREE.Object3D | null = node;
  while (at) {
    if (at === ancestor && !withAncestor) break;
    out.premultiply(_step.compose(at.position, at.quaternion, at.scale));
    if (at === ancestor) break;
    at = at.parent;
  }
  return out;
}

/** One geometry through the map, in its own space (`toHead` takes it to the head bone's). */
export function warpWocHeadGeometry(
  warp: WocHeadWarp,
  source: THREE.BufferGeometry,
  toHead: THREE.Matrix4,
): THREE.BufferGeometry {
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal');
  const positions = floats(position);
  const morphs = (source.morphAttributes.position ?? []).map((m) => {
    const d = floats(m);
    // an absolute target stores the moved place itself
    if (!source.morphTargetsRelative) for (let i = 0; i < d.length; i++) d[i] -= positions[i];
    return d;
  });
  const fromHead = toHead.clone().invert();
  const warped = wocHeadWarpSurface(warp, {
    positions,
    normals: normal ? floats(normal) : null,
    morphs,
    toHead: toHead.elements,
    fromHead: fromHead.elements,
  });
  const out = new THREE.BufferGeometry();
  out.name = source.name;
  for (const name of Object.keys(source.attributes)) {
    if (name === 'position') out.setAttribute(name, new THREE.BufferAttribute(warped.positions, 3));
    else if (name === 'normal' && warped.normals) {
      out.setAttribute(name, new THREE.BufferAttribute(warped.normals, 3));
    } else out.setAttribute(name, source.attributes[name]);
  }
  out.setIndex(source.index);
  out.groups = source.groups;
  out.userData = source.userData;
  if (warped.morphs.length > 0) {
    out.morphAttributes.position = warped.morphs.map((d) => new THREE.BufferAttribute(d, 3));
    // a normal target (none ships) rides as authored
    if (source.morphAttributes.normal) out.morphAttributes.normal = source.morphAttributes.normal;
    out.morphTargetsRelative = true;
  }
  out.computeBoundingBox();
  out.computeBoundingSphere();
  carryGeometryLod(source, out);
  // it shares the human file's index and other buffers, and is kept for the life of that
  // file (head files are never freed): its own dispose must never free them
  out.dispose = () => undefined;
  return out;
}

/** Carry a warped piece's surfaces so its middle settles on `target` (the head bone's space):
 *  each surface's positions moved by the one move, taken into its own space. */
function settlePiece(
  surfaces: readonly { geometry: THREE.BufferGeometry; toHead: THREE.Matrix4 }[],
  target: readonly [number, number, number],
): void {
  const places: number[] = [];
  const p = new THREE.Vector3();
  for (const { geometry, toHead } of surfaces) {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(toHead);
      places.push(p.x, p.y, p.z);
    }
  }
  const [mx, my, mz] = wocSettleMove(places, target);
  for (const { geometry, toHead } of surfaces) {
    const local = new THREE.Vector3(mx, my, mz).applyMatrix3(
      new THREE.Matrix3().setFromMatrix4(toHead.clone().invert()),
    );
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const array = position.array as Float32Array;
    for (let i = 0; i < array.length; i += 3) {
      array[i] += local.x;
      array[i + 1] += local.y;
      array[i + 2] += local.z;
    }
    position.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
}

/** One piece moved onto a race's head: the template's node cloned, each mesh over a warped
 *  geometry. A piercing then settles whole on the race's own part (its fit's `piercings`): the
 *  map carries the human's ear, nose or lip ring to where that part was on the human's head,
 *  which on a goblin's great ear is its root. A settled piercing drops the human head's slider
 *  shapes its piece carries (a brow stud's brow lift, a lip ring's chin): the race face's own
 *  shapes carry it, sliders and part shapes alike (woc_race_piercings.ts), and with both it
 *  would move twice. */
function warpPart(warp: WocHeadWarp, part: WocRigidTemplate): THREE.Object3D {
  const started = performance.now();
  part.node.updateMatrix();
  const node = part.node.clone(true);
  // the clone's meshes, matched to the template's by walk order (a clone keeps it)
  const own: THREE.Mesh[] = [];
  part.node.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) own.push(o as THREE.Mesh);
  });
  const site = wocHeadPiercingSiteOf(part.node.name);
  const target = site ? (warp.face.piercings?.[site] ?? null) : null;
  const surfaces: { geometry: THREE.BufferGeometry; toHead: THREE.Matrix4 }[] = [];
  let k = 0;
  node.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const template = own[k++];
    const source = geometryLodSourceOf(template.geometry);
    const toHead = chainTo(template, part.node, true);
    mesh.geometry = warpWocHeadGeometry(warp, source, toHead);
    if (target) {
      mesh.geometry.morphAttributes = {};
      mesh.morphTargetDictionary = undefined;
      mesh.morphTargetInfluences = undefined;
      surfaces.push({ geometry: mesh.geometry, toHead });
    }
  });
  if (target && surfaces.length > 0) settlePiece(surfaces, target);
  recordBuildSpan(WOC_HEAD_WARP_SPAN, performance.now() - started, started);
  return node;
}

/** The race head templates whose piece is not made yet (reading its node makes it). */
const unmade = new WeakSet<WocRigidTemplate>();

/** Whether reading a race head template's node would move its piece now: a piece no body of
 *  the race has hung yet (woc_head_packs.ts asks, to move it in a work-queue unit of its own
 *  ahead of the hang). False for a human template or one made already. */
export function wocHeadTemplateAwaitsWarp(part: WocRigidTemplate): boolean {
  return unmade.has(part);
}

/**
 * A race head type's own copy of a human head file's prepared pieces (a hairstyle's, the
 * beards'): every piece on the head bone moved onto the race's head, on the FIRST read of its
 * node (a character hangs one hairstyle and one beard of the library, so the rest are never
 * paid for). Read a piece's NAME off the human template (the same index), never off this
 * one, or the read pays for the piece. A human head type, or a piece on any other bone,
 * comes back as it was.
 */
export function warpWocHeadTemplates(
  type: string,
  rigid: readonly WocRigidTemplate[],
): readonly WocRigidTemplate[] {
  const warp = wocHeadWarpOf(type);
  if (!warp) return rigid;
  return rigid.map((part): WocRigidTemplate => {
    if (part.bone !== HEAD_BONE) return part;
    let made: THREE.Object3D | null = null;
    const template: WocRigidTemplate = {
      bone: part.bone,
      get node(): THREE.Object3D {
        if (!made) {
          try {
            made = warpPart(warp, part);
          } catch (err) {
            // a piece the map cannot move draws as the human piece, for good (named once)
            logAssetMissOnce(
              `woc-head-warp:${type}:${part.node.name}`,
              `WOC head piece ${part.node.name} could not be moved onto the ${type} face, it draws as it is:`,
              err,
            );
            made = part.node;
          } finally {
            unmade.delete(template);
          }
        }
        return made;
      },
    };
    unmade.add(template);
    return template;
  });
}
