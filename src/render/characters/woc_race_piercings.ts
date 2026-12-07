// A race face's piercings riding its part shapes: the three.js half (woc_race_head_warp_core.ts
// owns the arithmetic). A race wears its human head's piercings, each settled on the race's own
// part when its piece is moved onto the race's head (woc_race_head_warp.ts, the fit's
// `piercings`). The face's part shapes then move that part (a larger ear, a broader nose, fuller
// lips: woc_head_catalog.ts wocRaceFeatureMorph), and the piercing goes with it: each hung
// piercing stands at its settled place plus what the face's shapes move the face's own surface
// at the place nearest its site (its anchor), at the weights just written. What armour tucks in
// is left out: under a helm a race's ear piercings are hidden (woc_head_catalog.ts
// WOC_RACE_PIERCINGS_HIDDEN_UNDER_HELM), and a portrait taking the helm off stands the ears up.
//
// Every writer of a head's face weights runs it after writing them, so a piercing is where its
// part is in every view: the dressing's pass (woc_head_dressing.ts apply), the far bake's pose
// (woc_far_head.ts WocHeadBakePose) and a portrait's uncover (woc_portrait_bounds.ts).
import * as THREE from 'three';
import { geometryLodSourceOf } from '../assets/geometry_lod';
import {
  WOC_HEAD_TYPES,
  WOC_RACE_EARS_FOLDED_MORPH,
  WOC_RACE_NECK_TUCKED_MORPH,
  type WocHeadType,
  wocHeadBaseNode,
} from './woc_head_catalog';
import { wocRaceFaceMapOf } from './woc_race_face_core';
import { wocHeadPiercingSiteOf, wocShapeMoveAt } from './woc_race_head_warp_core';

/** The face's shapes a piercing does not follow: what armour tucks in. */
const ARMOUR: ReadonlySet<string> = new Set([
  WOC_RACE_EARS_FOLDED_MORPH,
  WOC_RACE_NECK_TUCKED_MORPH,
]);

/** The bone every head piece hangs on (as three names it). */
const HEAD_BONE = 'head';

/** Where a node's local space stands in its head bone's, from local transforms (the bone's
 *  own transform not included). */
function toBone(node: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 {
  out.identity();
  const step = new THREE.Matrix4();
  let at: THREE.Object3D | null = node;
  while (at && at.name !== HEAD_BONE) {
    out.premultiply(step.compose(at.position, at.quaternion, at.scale));
    at = at.parent;
  }
  return out;
}

/** The face's meshes that carry its shapes, in walk order (the same for every body of the
 *  race: each hangs a clone of the one file). */
function faceMeshesOf(face: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  face.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.morphTargetInfluences) out.push(mesh);
  });
  return out;
}

/** A place on the face's own surface: one vertex of one of its meshes (by walk order). */
interface Anchor {
  readonly mesh: number;
  readonly index: number;
}

/** Each face's anchors by piercing site, kept on its first mesh's shared geometry: every body
 *  of a race hangs clones over the same buffers, so the search runs once a race. */
const anchors = new WeakMap<THREE.BufferGeometry, Map<string, Anchor | null>>();

/** The face's vertex nearest `site` (the head bone's space), over every mesh of the face. */
function anchorOf(
  meshes: readonly THREE.Mesh[],
  key: string,
  site: readonly number[],
): Anchor | null {
  const shared = geometryLodSourceOf(meshes[0].geometry);
  let known = anchors.get(shared);
  if (!known) {
    known = new Map();
    anchors.set(shared, known);
  }
  const had = known.get(key);
  if (had !== undefined) return had;
  let best: Anchor | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  meshes.forEach((mesh, k) => {
    toBone(mesh, m);
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(m);
      const d = (p.x - site[0]) ** 2 + (p.y - site[1]) ** 2 + (p.z - site[2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = { mesh: k, index: i };
      }
    }
  });
  known.set(key, best);
  return best;
}

/**
 * Stand every hung piercing of a race face where its part's shapes now carry it: its settled
 * place plus the face's move at its anchor (the head bone's space, taken into the piercing's
 * parent's). `pieces` are the hung head's nodes by name. True when a piercing was stood (the
 * caller refreshes world matrices it reads); a human head, a face not hung yet or no piercing
 * hung does nothing.
 */
export function followWocRacePiercings(
  type: WocHeadType,
  pieces: ReadonlyMap<string, THREE.Object3D>,
): boolean {
  if (!WOC_HEAD_TYPES[type].face) return false;
  const map = wocRaceFaceMapOf(type);
  const face = pieces.get(wocHeadBaseNode(type));
  if (!map || !face) return false;
  let meshes: THREE.Mesh[] | null = null;
  let stood = false;
  const faceToBone = new THREE.Matrix4();
  const parentToBone = new THREE.Matrix4();
  const linear = new THREE.Matrix3();
  for (const [name, node] of pieces) {
    const site = wocHeadPiercingSiteOf(name);
    if (!site) continue;
    meshes ??= faceMeshesOf(face);
    if (meshes.length === 0) return stood;
    // its settled place: where it stood when first met (a piece is hung once, then moved)
    if (!node.userData.wocPiercingRest) node.userData.wocPiercingRest = node.position.clone();
    const rest = node.userData.wocPiercingRest as THREE.Vector3;
    const anchor = anchorOf(meshes, site, map.piercings[site]);
    if (!anchor) continue;
    const mesh = meshes[anchor.mesh];
    const { index } = anchor;
    const weights = mesh.morphTargetInfluences ?? [];
    const targets = mesh.geometry.morphAttributes.position ?? [];
    const names = Object.entries(mesh.morphTargetDictionary ?? {});
    const skipped = new Set(names.filter(([n]) => ARMOUR.has(n)).map(([, k]) => k));
    const base = mesh.geometry.getAttribute('position');
    const relative = mesh.geometry.morphTargetsRelative;
    const [dx, dy, dz] = wocShapeMoveAt(
      weights,
      (k, out) => {
        const target = targets[k];
        out[0] = target ? target.getX(index) - (relative ? 0 : base.getX(index)) : 0;
        out[1] = target ? target.getY(index) - (relative ? 0 : base.getY(index)) : 0;
        out[2] = target ? target.getZ(index) - (relative ? 0 : base.getZ(index)) : 0;
      },
      (k) => skipped.has(k),
    );
    // the face's move, into the head bone's space, then into the piercing's parent's
    const move = new THREE.Vector3(dx, dy, dz).applyMatrix3(
      linear.setFromMatrix4(toBone(mesh, faceToBone)),
    );
    if (node.parent) {
      move.applyMatrix3(linear.setFromMatrix4(toBone(node.parent, parentToBone).invert()));
    }
    node.position.set(rest.x, rest.y, rest.z).add(move);
    stood = true;
  }
  return stood;
}
