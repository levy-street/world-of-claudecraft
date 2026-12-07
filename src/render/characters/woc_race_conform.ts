// The three.js half of a race body's fit under worn armor (woc_race_conform_core.ts owns the
// rule and the arithmetic): read the tucked shape a race body ships as a morph target, and
// give a character the body geometry its drawn armor calls for. A body ships a second, small
// shape for its neck, taken only under a kit with a collar on it, and a third for the depth a
// robe asks, taken only under a kit with a robe; a race's own head may ship a shape for the
// back of its neck stub, taken by the collar's test (`syncHeads`).
//
// The tucked shape never rides the GPU morph path. A body's vertices are moved on the CPU,
// once per KIT (the set of armor parts drawn), into a geometry that shares every buffer of
// the body's own but its positions: a skinned body with no morph targets links the program
// every other body links, costs nothing per frame, and the far bake and every other reader
// of a body's vertices meets plain positions. Characters in the same kit share one such
// geometry; a kit change is a geometry swap on the body's meshes, like a level of detail.
//
// Ownership: each body geometry keeps a small pool of tucked geometries, counted by the
// characters drawing them. A slot is never disposed alone (a geometry that shares buffers
// with its source must not free them, assets/geometry_lod.ts): a pool slot nobody draws is
// REWRITTEN for the next kit, and past the pool's size a kit draws the fully tucked body,
// the one shape every set encloses (one of three: its neck as drawn, its neck tucked too
// for a kit with a collar, or the body under a robe). The whole pool goes with its prepared
// body
// (releaseWocRaceConform, on a graphics change). The levels of detail are index lists over
// the same vertices (assets/geometry_lod.ts), carried onto each tucked geometry, so a body
// keeps the level it draws.
//
// Cost: a kit's field is built on the dressing pass that first meets the kit (a body's
// armor changed, or a kit new to the session came into view). The field is a dense byte
// grid and each armor piece's cells are kept with the piece, so that is under a
// millisecond on a desktop for a kit of pieces already met and about three for one of all
// new pieces (measured in Node on the shipped warrior and mage sets, 2026-11-14; not
// measured in a browser or on a phone). Reading how a kit sits on the neck and the back is
// two more walks of each piece's triangles, kept with the piece like its cells: 0.2 to 0.3
// ms together for a whole shipped set of new pieces (in Node, the same day). All of it is
// recorded as WOC_CONFORM_SPAN.
import * as THREE from 'three';
import {
  carryGeometryLod,
  geometryLodLevelOf,
  geometryLodSourceOf,
  geometryLodVariant,
} from '../assets/geometry_lod';
import { recordBuildSpan } from '../build_spans';
import { WOC_RACE_BASE_TARGET, wocArmorFitDesignOf } from './woc_race_armor_fit_core';
import {
  addArmorCells,
  type ConformGrid,
  type ConformNeck,
  conformBack,
  conformCollarSectors,
  conformField,
  conformKitFit,
  conformNeck,
  conformPositions,
  conformWeights,
  WOC_CONFORM_BACK,
  WOC_CONFORM_NECK_TARGET,
  WOC_CONFORM_ROBE_TARGET,
  WOC_CONFORM_TARGET,
} from './woc_race_conform_core';

/** The CPU build ledger's name for tucking one body under a kit it has not worn before. */
export const WOC_CONFORM_SPAN = 'view-part:woc-conform';

/** How many kits' tucked geometries one body geometry keeps before a kit takes a fully
 *  tucked one (there are three of those, never rewritten: the neck as drawn, the neck
 *  tucked too for a kit with a collar, and the body under a robe). A body geometry is a
 *  race, a fit and a material, so this bounds the vertex memory a crowd of one race in many
 *  kits can ask for: this many position buffers and three more. A head piece that ships a
 *  tucked shape keeps one, for the life of its file (head files are never dropped). */
export const WOC_CONFORM_POOL = 8;
/** How many kits' weight fields are kept (one per kit key: the key names the kit's files,
 *  so its fit, and the race body, whose copies of the pieces sit differently). */
const FIELD_CACHE = 16;
/** The pool keys of the three fully tucked bodies: every vertex at its tucked place with
 *  the neck as drawn (for a kit with no collar on the neck), the neck tucked too (for a kit
 *  with one), and the body under a robe (for a kit with one of those). */
const FULL = '*';
const FULL_COLLAR = '*c';
const FULL_ROBE = '*r';
const FULLS = [FULL, FULL_COLLAR, FULL_ROBE] as const;
const isFull = (key: string): boolean => (FULLS as readonly string[]).includes(key);
/** The rig joints the neck column is read from (woc_race_conform_core.ts, the neck rule):
 *  the spine below the neck and at it, and a left and a right joint for its sides. */
export const WOC_CONFORM_NECK_JOINTS = ['chest', 'neck', 'upperarml', 'upperarmr'] as const;

interface Tucked {
  key: string;
  readonly geometry: THREE.BufferGeometry;
  readonly position: THREE.BufferAttribute;
  /** How the kit it was tucked for sits on the neck and the back: kept with the slot, so a
   *  character that takes a kit already tucked never builds the kit's field to ask. */
  fit: KitFit | null;
  refs: number;
  /** When a character last took or released it: the idle slot rewritten first. */
  stamp: number;
}

interface ConformData {
  /** The body's own positions and how far each vertex travels to its tucked place (its
   *  neck left as drawn). */
  readonly base: Float32Array;
  readonly delta: Float32Array;
  /** How far each vertex travels with the neck tucked too (`delta` plus the body's neck
   *  shape, woc_race_conform_core.ts the neck rule): what a kit with a collar takes. The
   *  very same array as `delta` on a body that ships no neck shape. */
  readonly collared: Float32Array;
  /** How far each vertex travels under a robe (`collared` plus the body's robe shape,
   *  woc_race_conform_core.ts a robe): what a kit with a robe takes. The very same array
   *  as `collared` on a body that ships no robe shape. */
  readonly robed: Float32Array;
  /** Whether any vertex travels at all (a surface that only rides along with a tucked one,
   *  a head's hair beside its skin, carries the target and moves nothing). */
  readonly moves: boolean;
  readonly pool: Map<string, Tucked>;
}

const dataOf = new WeakMap<THREE.BufferGeometry, ConformData>();
let stamp = 0;
/** The morph targets that are a body's own shapes (every other morph is a face's): its tucked
 *  shapes, and where it sits on the base body (woc_race_armor_fit.ts reads that one first). */
const OWN_TARGETS = [
  WOC_CONFORM_TARGET,
  WOC_CONFORM_NECK_TARGET,
  WOC_CONFORM_ROBE_TARGET,
  WOC_RACE_BASE_TARGET,
] as const;

function floats(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const out = new Float32Array(attr.count * 3);
  for (let i = 0; i < attr.count; i++) {
    out[i * 3] = attr.getX(i);
    out[i * 3 + 1] = attr.getY(i);
    out[i * 3 + 2] = attr.getZ(i);
  }
  return out;
}

/**
 * Take the tucked shape off a freshly parsed race body (the root every character of that
 * body is cloned from): each mesh's `conform` morph target becomes CPU data on its geometry
 * and the morph path is cleared, so the body links and draws as a plain skinned mesh. Call
 * it once per body file, after the file's own geometry passes and before anything is
 * cloned from it. A body with no such target is left exactly as it is. A race's own HEAD
 * that ships one (the shape the back of its neck takes under a collar, `syncHeads`) is
 * prepared the same way, once per head file (woc_head_packs.ts).
 */
export function prepareWocRaceConform(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const at = mesh.morphTargetDictionary?.[WOC_CONFORM_TARGET];
    const geometry = mesh.geometry;
    const morph = at === undefined ? undefined : geometry.morphAttributes.position?.[at];
    if (!morph) return;
    // a mesh that carries any OTHER morph (a face the sliders move) keeps its morph path
    // whole, its tucked shape with it: clearing it here would take the sliders too
    for (const name of Object.keys(mesh.morphTargetDictionary ?? {})) {
      if (!(OWN_TARGETS as readonly string[]).includes(name)) return;
    }
    if (!dataOf.has(geometry)) {
      const base = floats(geometry.getAttribute('position'));
      const delta = floats(morph);
      // an absolute target stores the tucked place itself
      if (!geometry.morphTargetsRelative)
        for (let i = 0; i < delta.length; i++) delta[i] -= base[i];
      /** `under` plus the further shape the body ships as `name` (a difference from the
       *  shape below it; an absolute target stores that difference added to the body's own
       *  place), or `under` itself where the body ships none or the shape moves nothing
       *  (a surface that only rides along: no third array is kept for it). */
      const further = (name: string, under: Float32Array): Float32Array => {
        const slot = mesh.morphTargetDictionary?.[name];
        const more = slot === undefined ? undefined : geometry.morphAttributes.position?.[slot];
        if (!more) return under;
        const out = floats(more);
        if (!geometry.morphTargetsRelative) for (let i = 0; i < out.length; i++) out[i] -= base[i];
        if (!out.some((d) => d !== 0)) return under;
        for (let i = 0; i < out.length; i++) out[i] += under[i];
        return out;
      };
      // the neck's further tuck, then the depth a robe asks on top of it
      const collared = further(WOC_CONFORM_NECK_TARGET, delta);
      const robed = further(WOC_CONFORM_ROBE_TARGET, collared);
      dataOf.set(geometry, {
        base,
        delta,
        collared,
        robed,
        moves: delta.some((d) => d !== 0),
        pool: new Map(),
      });
    }
    geometry.morphAttributes = {};
    geometry.morphTargetsRelative = false;
    mesh.morphTargetInfluences = undefined;
    mesh.morphTargetDictionary = undefined;
  });
}

/**
 * Let go of every tucked geometry of a prepared race body for good: the root is being
 * dropped (a graphics change re-optimizes every body, assets.ts resetCharacterProfileCaches),
 * and the kits tucked for it would otherwise keep their position buffers and vertex arrays
 * on the GPU for the life of the renderer. A body still drawing one of them (until its own
 * rebuild) is unharmed: three uploads a disposed geometry again on its next draw.
 */
export function releaseWocRaceConform(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const data = dataOf.get(geometryLodSourceOf(mesh.geometry));
    if (!data) return;
    for (const slot of data.pool.values()) {
      // the pooled geometry's own dispose is a no-op (it never frees alone): the real one
      THREE.BufferGeometry.prototype.dispose.call(slot.geometry);
    }
    data.pool.clear();
  });
}

/** A geometry over `source`'s buffers with its own positions. */
function tuckedGeometry(source: THREE.BufferGeometry, positions: Float32Array): Tucked {
  const geometry = new THREE.BufferGeometry();
  geometry.name = source.name;
  const position = new THREE.BufferAttribute(positions, 3);
  for (const name of Object.keys(source.attributes)) {
    geometry.setAttribute(name, name === 'position' ? position : source.attributes[name]);
  }
  geometry.setIndex(source.index);
  geometry.groups = source.groups;
  // a tucked body lies inside its own, so the body's bounds hold it
  if (!source.boundingBox) source.computeBoundingBox();
  if (!source.boundingSphere) source.computeBoundingSphere();
  geometry.boundingBox = source.boundingBox;
  geometry.boundingSphere = source.boundingSphere;
  geometry.userData = source.userData;
  // it shares its source's buffers and is pooled for the source's life: never freed alone
  geometry.dispose = () => undefined;
  carryGeometryLod(source, geometry);
  return { key: '', geometry, position, fit: null, refs: 0, stamp: 0 };
}

/** A pool slot for `key`: the kit's own, a fresh one, an idle one rewritten, or null when
 *  every slot is drawn by somebody. `fill` writes the kit's positions. */
function slotFor(
  source: THREE.BufferGeometry,
  data: ConformData,
  key: string,
  fill: (out: Float32Array) => void,
): Tucked | null {
  const hit = data.pool.get(key);
  if (hit) return hit;
  // a fully tucked body is one more slot, never rewritten
  let limit = WOC_CONFORM_POOL + (isFull(key) ? 1 : 0);
  for (const full of FULLS) if (data.pool.has(full)) limit++;
  if (data.pool.size < limit) {
    const positions = new Float32Array(data.base.length);
    fill(positions);
    const made = tuckedGeometry(source, positions);
    made.key = key;
    data.pool.set(key, made);
    return made;
  }
  let idle: Tucked | null = null;
  for (const slot of data.pool.values()) {
    if (slot.refs > 0 || isFull(slot.key)) continue;
    if (!idle || slot.stamp < idle.stamp) idle = slot;
  }
  if (!idle) return null;
  data.pool.delete(idle.key);
  fill(idle.position.array as Float32Array);
  idle.position.needsUpdate = true;
  idle.key = key;
  data.pool.set(key, idle);
  return idle;
}

/** How a kit sits on the neck and the back (woc_race_conform_core.ts, the neck and a robe):
 *  a collar (armor standing close behind the neck: the neck then tucks with the rest of the
 *  body) and a robe (that collar made by pieces that hang down the back: the body then goes
 *  deeper under the cloth). Neither, ever, on a rig that names no neck joints to read them
 *  against. */
interface KitFit {
  readonly collar: boolean;
  readonly robe: boolean;
}
const NO_FIT: KitFit = Object.freeze({ collar: false, robe: false });

/** A kit's weight field and how it sits on the neck and the back. */
interface KitField extends KitFit {
  readonly field: ConformGrid;
  /** Whether the rig it was read against had a neck: read against one that named none it
   *  says "neither", which is no answer for a rig that has one. */
  readonly necked: boolean;
}

/** What one armor piece adds to a kit: the cells it passes through, and its bits (the
 *  sectors of the back of the neck it stands in, woc_race_conform_core.ts
 *  conformCollarSectors, and WOC_CONFORM_BACK when it hangs down the back). Both are kept
 *  with the piece: a piece's file is one fit's, and a fit has one rig. */
interface Piece {
  readonly cells: Int32Array;
  /** Null while no rig with a neck has met the piece (it is read the first time one does). */
  collar: number | null;
}

/** A piece's bits against a rig's neck (see Piece). */
function pieceBits(
  neck: ConformNeck,
  positions: ArrayLike<number>,
  index: ArrayLike<number> | null,
  matrix: ArrayLike<number> | null,
): number {
  return (
    conformCollarSectors(neck, positions, index, matrix) |
    (conformBack(neck, positions, index, matrix) ? WOC_CONFORM_BACK : 0)
  );
}

/** One garment of a kit: the node, or the nodes, one armor part draws as (a part cut into
 *  two materials arrives from the loader as two meshes under one name). */
export type ConformPart = THREE.Object3D | readonly THREE.Object3D[];

const fields = new Map<string, KitField>();
const pieceOf = new WeakMap<object, Piece>();
/** A rigid part's piece per vertex buffer and placement (two parts may share one buffer
 *  and hang in two places: a left and a right shoulder cut from one mesh). */
const rigidPieceOf = new WeakMap<object, Map<string, Piece>>();
const chain = new THREE.Matrix4();
const local = new THREE.Matrix4();

/** A piece's cells off where it is drawn (`positions`, a race's copy where the race's fit
 *  moved it), and its bits off its design (`design`, the file's own shape: a set is a robe or
 *  a collar as it was made, whatever race wears it). */
function pieceFrom(
  positions: Float32Array,
  design: Float32Array,
  index: ArrayLike<number> | null,
  matrix: ArrayLike<number> | null,
  neck: ConformNeck | null,
): Piece {
  const set = new Set<number>();
  addArmorCells(set, positions, index, matrix);
  return {
    cells: Int32Array.from(set),
    collar: neck ? pieceBits(neck, design, index, matrix) : null,
  };
}

/** The positions a piece's design is read off (see pieceFrom), as floats. */
function designFloats(
  position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  drawn: Float32Array | null,
): Float32Array {
  const design = wocArmorFitDesignOf(position);
  return design === position && drawn ? drawn : floats(design);
}

/** A kept piece's bits, read now if the rig that first met it had no neck. */
function collarOf(
  piece: Piece,
  neck: ConformNeck | null,
  mesh: THREE.Mesh,
  matrix: ArrayLike<number> | null,
): number {
  if (piece.collar === null && neck) {
    const source = geometryLodSourceOf(mesh.geometry);
    piece.collar = pieceBits(
      neck,
      designFloats(mesh.geometry.getAttribute('position'), null),
      source.index ? source.index.array : null,
      matrix,
    );
  }
  return piece.collar ?? 0;
}

/** A skinned part's piece: its geometry is in the rig's bind space already (a prepared
 *  armor part, woc_armor_bind.ts), so it is a function of its vertices alone, kept per
 *  vertex buffer (every level of detail of a part shares one). */
function skinnedPiece(mesh: THREE.SkinnedMesh, neck: ConformNeck | null): Piece {
  const position = mesh.geometry.getAttribute('position');
  const hit = pieceOf.get(position);
  if (hit) {
    collarOf(hit, neck, mesh, null);
    return hit;
  }
  // level 0's triangles: a coarser level covers the same surface
  const source = geometryLodSourceOf(mesh.geometry);
  const drawn = floats(position);
  const out = pieceFrom(
    drawn,
    designFloats(position, drawn),
    source.index ? source.index.array : null,
    null,
    neck,
  );
  pieceOf.set(position, out);
  return out;
}

const NO_PIECE: Piece = Object.freeze({ cells: new Int32Array(0), collar: 0 });

/** A rigid part's piece: its vertices hang under a bone, so they reach bind space through
 *  the part's own chain of transforms up to that bone and the bone's rest pose. A part that
 *  hangs under no bone of the body's rig adds nothing. Kept per vertex buffer and
 *  placement: every character wearing the piece hangs it the same way. */
function rigidPiece(mesh: THREE.Mesh, skeleton: THREE.Skeleton, neck: ConformNeck | null): Piece {
  chain.identity();
  let node: THREE.Object3D | null = mesh;
  let bone = -1;
  while (node) {
    bone = skeleton.bones.indexOf(node as THREE.Bone);
    if (bone >= 0) break;
    node.updateMatrix();
    chain.premultiply(node.matrix);
    node = node.parent;
  }
  if (bone < 0) return NO_PIECE;
  // a vertex riding one bone draws at bone * chain * p; in bind space that is the bone's
  // rest pose (the inverse of its inverse bind matrix) times the chain
  local.copy(skeleton.boneInverses[bone]).invert().multiply(chain);
  const position = mesh.geometry.getAttribute('position');
  let placed = rigidPieceOf.get(position);
  if (!placed) {
    placed = new Map();
    rigidPieceOf.set(position, placed);
  }
  // to a hundredth of a cell: the same piece on the same rig is the same placement
  let placement = '';
  for (const e of local.elements) placement += `${Math.round(e * 2000)},`;
  const hit = placed.get(placement);
  if (hit) {
    collarOf(hit, neck, mesh, local.elements);
    return hit;
  }
  const source = geometryLodSourceOf(mesh.geometry);
  const drawn = floats(position);
  const out = pieceFrom(
    drawn,
    designFloats(position, drawn),
    source.index ? source.index.array : null,
    local.elements,
    neck,
  );
  placed.set(placement, out);
  return out;
}

/** The weight field of a kit: every drawn armor mesh under `parts`, in the bind space of
 *  the body's rig. Kept per kit key (wocConformKit: the kit's parts, the fit's files and
 *  the race body, so the near body and the far bake of one race and kit share it and two
 *  races never do). A piece's own cells are kept with the piece, so a new kit made of
 *  pieces already met costs only the field over them. */
function fieldOf(key: string, parts: Iterable<ConformPart>, skeleton: THREE.Skeleton): KitField {
  const hit = fields.get(key);
  // (a field first read against a rig that names no neck is read again by one that does)
  const neck = hit?.necked ? null : neckOf(skeleton);
  if (hit && (hit.necked || !neck)) {
    // most recently used last
    fields.delete(key);
    fields.set(key, hit);
    return hit;
  }
  const pieces: Int32Array[] = [];
  const bits: number[] = [];
  let count = 0;
  for (const part of parts) {
    // a part is one garment, whatever it is cut into: a robe drawn as two surfaces (a
    // trim and a panel) has its collar on one and its back on the other
    let garment = 0;
    const read = (o: THREE.Object3D): void => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh || !mesh.geometry.getAttribute('position')) return;
      const piece = mesh.isSkinnedMesh
        ? skinnedPiece(mesh, neck)
        : rigidPiece(mesh, skeleton, neck);
      pieces.push(piece.cells);
      count += piece.cells.length;
      garment |= piece.collar ?? 0;
    };
    if (Array.isArray(part)) for (const node of part) node.traverse(read);
    else (part as THREE.Object3D).traverse(read);
    bits.push(garment);
  }
  const all = new Int32Array(count);
  let at = 0;
  for (const cells of pieces) {
    all.set(cells, at);
    at += cells.length;
  }
  const kit = { field: conformField(all), necked: neck !== null, ...conformKitFit(bits) };
  fields.set(key, kit);
  if (fields.size > FIELD_CACHE) fields.delete(fields.keys().next().value as string);
  return kit;
}

const rest = new THREE.Matrix4();

/** Where a rig's joint rests in bind space (the inverse of its inverse bind matrix), or
 *  null for a rig with no such joint. */
function restPlace(skeleton: THREE.Skeleton, name: string): [number, number, number] | null {
  const at = skeleton.bones.findIndex((bone) => bone.name === name);
  const inverse = at < 0 ? undefined : skeleton.boneInverses[at];
  if (!inverse) return null;
  const e = rest.copy(inverse).invert().elements;
  return [e[12], e[13], e[14]];
}

/** The neck of a body's rig (woc_race_conform_core.ts, the neck rule); null for a rig that
 *  does not name its joints, on which no kit reads as having a collar. */
function neckOf(skeleton: THREE.Skeleton): ConformNeck | null {
  const [chest, neck, left, right] = WOC_CONFORM_NECK_JOINTS.map((name) =>
    restPlace(skeleton, name),
  );
  return chest && neck && left && right ? conformNeck(chest, neck, left, right) : null;
}

/** The shape a body takes under a kit that sits so: its neck as drawn, its neck tucked too
 *  under a collar, or the further depth under a robe. */
function shapeFor(data: ConformData, fit: KitFit): Float32Array {
  return fit.robe ? data.robed : fit.collar ? data.collared : data.delta;
}

/** A body with every vertex at its tucked place: `delta` all the way. */
function fullyTucked(base: Float32Array, delta: Float32Array, out: Float32Array): void {
  for (let i = 0; i < out.length; i++) out[i] = base[i] + delta[i];
}

interface ConformBody {
  readonly mesh: THREE.SkinnedMesh;
  readonly source: THREE.BufferGeometry;
  readonly data: ConformData;
  held: Tucked | null;
}

/** A hung head piece that carries a tucked shape (the back of a neck stub). */
interface ConformHead {
  readonly source: THREE.BufferGeometry;
  readonly data: ConformData;
  held: Tucked | null;
}

/**
 * One character's fit under its armor: the body meshes of its model that carry a tucked
 * shape, and the kit they are tucked for. Built for every WOC body; on a body with no
 * tucked shape (the shared body, a race body built without one) it holds nothing and every
 * call is a no-op.
 */
export class WocRaceConform {
  private readonly bodies: ConformBody[] = [];
  /** The head pieces now hung on the model that carry a tucked shape, by mesh. */
  private readonly heads = new Map<THREE.Mesh, ConformHead>();
  private key: string | null = null;
  /** How the kit of `key` sits on the neck and the back; null until something asked. */
  private fit: KitFit | null = null;

  constructor(model: THREE.Object3D) {
    model.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh || mesh.userData.wocArmorPart) return;
      const source = geometryLodSourceOf(mesh.geometry);
      const data = dataOf.get(source);
      if (data) this.bodies.push({ mesh, source, data, held: null });
    });
  }

  /** Whether this model has a body that tucks. */
  get active(): boolean {
    return this.bodies.length > 0;
  }

  /**
   * Tuck the body for a kit. `key` names the kit (the drawn armor parts and the files they
   * are drawn from; '' for no armor at all) and `parts` yields the nodes of those parts,
   * read only when the kit's field is not known yet. A repeat of the last key does nothing,
   * so a host calls it on every dressing pass.
   */
  sync(key: string, parts: () => Iterable<ConformPart>): void {
    if (key === this.key) return;
    this.key = key;
    this.fit = key === '' ? NO_FIT : null;
    let kit: KitField | null = null;
    for (const body of this.bodies) {
      const level = geometryLodLevelOf(body.mesh.geometry);
      let next: Tucked | null = null;
      if (key !== '') {
        next = slotFor(body.source, body.data, key, (out) => {
          // a kit met for the first time: its field (once a kit) and this body's shape
          // under it, timed as a part of whichever build dressed the body
          const started = performance.now();
          kit ??= fieldOf(key, parts(), body.mesh.skeleton);
          this.fit = kit;
          const weights = new Float32Array(out.length / 3);
          // the neck is tucked with the rest only under a kit with a collar on it, and the
          // body goes the further depth only under one with a robe
          const delta = shapeFor(body.data, kit);
          conformWeights(body.data.base, delta, kit.field, weights);
          conformPositions(body.data.base, delta, weights, out);
          recordBuildSpan(WOC_CONFORM_SPAN, performance.now() - started, started);
        });
        if (next) {
          // the slot remembers how its kit sits: a kit tucked before asks nothing again
          if (this.fit) next.fit = this.fit;
          else this.fit = next.fit;
        } else {
          // every slot drawn by somebody: the fully tucked body, which every set encloses,
          // in the shape the kit's own would have had (its neck as drawn or tucked, or the
          // body under a robe; a body that ships no shape for one shares the one below it)
          const shape = shapeFor(body.data, this.fitNow(parts, body.mesh.skeleton));
          const full =
            shape === body.data.delta
              ? FULL
              : shape === body.data.collared
                ? FULL_COLLAR
                : FULL_ROBE;
          next = slotFor(body.source, body.data, full, (out) =>
            fullyTucked(body.data.base, shape, out),
          );
        }
      }
      this.hold(body, next);
      const drawn = next ? next.geometry : body.source;
      body.mesh.geometry = level === 'lod0' ? drawn : geometryLodVariant(drawn, level);
    }
  }

  /**
   * The head's half of the fit. A race's own head may ship a tucked shape for the back of
   * its neck stub (the same `conform` target, prepared with the head's file). Under a kit
   * with a collar on the neck the stub takes that shape, whole: left as sculpted, its bottom
   * rim swings out through the collar and back with the idle pose. Under any other kit the
   * head draws as sculpted (that stretch of the stub is the nape seen above a breastplate).
   *
   * Call it after `sync` on every dressing pass. Head pieces hang and come down without the
   * kit changing, so a repeat of the last kit is NOT a no-op here; `parts` is read only when
   * the kit's field is not known yet. One walk of the model; nothing else on a body whose
   * head carries no such shape (every head but a thick-necked one).
   */
  syncHeads(model: THREE.Object3D, parts: () => Iterable<ConformPart>): void {
    const hung = new Set<THREE.Mesh>();
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.userData.wocHeadPart) return;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (!this.heads.has(mesh)) {
        const source = geometryLodSourceOf(mesh.geometry);
        const data = dataOf.get(source);
        if (!data?.moves) return;
        this.heads.set(mesh, { source, data, held: null });
      }
      hung.add(mesh);
    });
    // a piece that came down lets its geometry go
    for (const [mesh, head] of this.heads) {
      if (hung.has(mesh)) continue;
      this.hold(head, null);
      this.heads.delete(mesh);
    }
    if (this.heads.size === 0) return;
    const skeleton = this.bodies[0]?.mesh.skeleton;
    const collar = skeleton ? this.fitNow(parts, skeleton).collar : false;
    for (const [mesh, head] of this.heads) {
      const level = geometryLodLevelOf(mesh.geometry);
      const next = collar
        ? slotFor(head.source, head.data, FULL_COLLAR, (out) =>
            fullyTucked(head.data.base, head.data.delta, out),
          )
        : null;
      this.hold(head, next);
      const drawn = next ? next.geometry : head.source;
      const wanted = level === 'lod0' ? drawn : geometryLodVariant(drawn, level);
      if (mesh.geometry !== wanted) mesh.geometry = wanted;
    }
  }

  /**
   * Whether the kit now fitted has a collar on the neck: the same all-or-nothing test the
   * body's neck tucks by, read for a race face's own neck, which tucks on its morph path
   * (woc_head_look_core.ts wocHeadCollarMorphs). Call it after `sync`; `parts` is read only
   * when the kit's field is not known yet. False on a model with no body that tucks (a race
   * body still on the wire): there is nothing to read the kit against.
   */
  collarFor(parts: () => Iterable<ConformPart>): boolean {
    const skeleton = this.bodies[0]?.mesh.skeleton;
    return skeleton ? this.fitNow(parts, skeleton).collar : false;
  }

  /** How the kit now fitted sits on the neck and the back: asked once a kit (its field is
   *  built here, timed like any other, when no body's own shape needed it first). */
  private fitNow(parts: () => Iterable<ConformPart>, skeleton: THREE.Skeleton): KitFit {
    if (this.fit === null) {
      const key = this.key ?? '';
      if (key === '') this.fit = NO_FIT;
      else {
        const started = performance.now();
        this.fit = fieldOf(key, parts(), skeleton);
        recordBuildSpan(WOC_CONFORM_SPAN, performance.now() - started, started);
      }
    }
    return this.fit;
  }

  private hold(owner: { held: Tucked | null }, next: Tucked | null): void {
    if (owner.held === next) return;
    if (owner.held) {
      owner.held.refs--;
      owner.held.stamp = ++stamp;
    }
    owner.held = next;
    if (next) {
      next.refs++;
      next.stamp = ++stamp;
    }
  }

  /** Let go of the tucked geometries (the meshes keep drawing what they have: the body is
   *  on its way out). */
  dispose(): void {
    for (const body of this.bodies) this.hold(body, null);
    for (const head of this.heads.values()) this.hold(head, null);
    this.heads.clear();
    this.key = null;
    this.fit = null;
  }
}

/**
 * The kit a dressed model draws, as `WocRaceConform.sync` takes it: a key naming the drawn
 * armor parts and the files they are drawn from ('' when no armor part draws), and the
 * nodes of those parts, part by part (each part's nodes together are one garment).
 * `partNodes` is the model's resolved part map (woc_parts.ts), `drawn` the part names
 * shown, `bodyParts` the names that are the body itself, never armor, and `body` the race
 * whose own body the model draws ('' for the fit's shared body).
 */
export function wocConformKit(
  partNodes: ReadonlyMap<string, readonly THREE.Object3D[]>,
  drawn: Iterable<string>,
  bodyParts: readonly string[],
  files: readonly { readonly url: string }[],
  body = '',
): { key: string; nodes: () => (readonly THREE.Object3D[])[] } {
  const armor: string[] = [];
  for (const name of drawn) {
    if (!bodyParts.includes(name) && partNodes.has(name)) armor.push(name);
  }
  armor.sort();
  // the race body names the kit too: each race wears its own copy of every piece, moved to
  // its build (woc_race_armor_fit.ts), so one kit sits differently on two races
  const key =
    armor.length === 0
      ? ''
      : `${armor.join(',')}|${files
          .map((f) => f.url)
          .sort()
          .join(',')}${body ? `|${body}` : ''}`;
  return { key, nodes: () => armor.map((name) => partNodes.get(name) ?? []) };
}

/** Test seam: forget every kit's field. */
export function resetWocConformFieldsForTest(): void {
  fields.clear();
}
