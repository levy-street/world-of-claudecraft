// How worn armor follows a race's own build: the arithmetic (woc_race_armor_fit.ts is the
// three.js half). Three-free and DOM-free, so a Vitest reads the same answers the renderer
// draws.
//
// Every armor set was fitted round its fit's SHARED base body. A race's own body is that
// same base mesh reshaped to the race's build: the same vertices, rig and weights, each
// vertex moved out or in (a thicker arm, a broader chest, a bigger hand). It ships where
// each of its vertices sits on the base body (its `base` morph target), so for every vertex
// the move the reshape made is known. An armor vertex takes the moves of the body vertices
// nearest it, so a piece sits on the race's body as it sits on the base body: a breastplate
// broadens with an orc's chest, a bracer thickens with his forearm, a glove grows with his
// hand, and nothing of the body shows through a gap the reshape opened. (Before, the body
// was squeezed back to the base build under every piece: thin arms under pauldrons, holes
// at the armholes.)
//
// Which body vertices: those that ride the same joints. An armor vertex weighted to the left
// thigh follows the left thigh's surface, one weighted to the right thigh the right's, and
// one weighted to both takes both moves in its own proportions, as its skin does when it
// moves. The nearest surface alone would flip a robe's front between the legs from one leg's
// move to the other's (each leg grows AWAY from its own bone, so the two moves point at
// each other there) and fold the cloth over itself down the middle. A joint the body has no
// vertices on (a skirt flap, a pauldron's own bone) stands on its nearest ancestor that has.
//
// The move from one joint's vertices is a smooth weighting of those within a little of the
// nearest (zero at the edge of that reach, so a vertex coming into it changes nothing): a
// function of POSITION and weights alone, so two vertices at one place with one skin (a
// seam) always move together and a warped piece never opens. It is whole near the body and
// eases to nothing for a vertex far off it (a cape's tail), which keeps its own shape.
//
// What rides the head bone (a helm, a hood's crown) takes the race's FACE FIT instead
// (armorHeadShare: a race wears a sculpted face of its own, woc_race_face_core.ts), and what
// rides the neck and the chest round the head takes it on top of the body's move.
import { WOC_HEAD_LANDMARKS, type WocHeadWarp, wocHeadWarpPoint } from './woc_race_head_warp_core';

/** The name of the morph target a race body carries its place on the base body as (its
 *  difference from the race's own shape). */
export const WOC_RACE_BASE_TARGET = 'base';

/** Each race copy's positions to the file's own (woc_race_armor_fit.ts records every copy it
 *  makes). A test of a piece's DESIGN reads the file's own shape through it, never where a
 *  race's fit moved it: whether a set is a robe or makes a collar (woc_race_conform.ts) is the
 *  set's, and a hood pushed off the neck round an orc's broad skull is still a hood. */
const designOf = new WeakMap<object, object>();

/** Records that `copy` (a race copy's position buffer) was made from `source` (the file's). */
export function recordWocArmorFitCopy(copy: object, source: object): void {
  designOf.set(copy, source);
}

/** The file's own position buffer behind a race copy's (followed back to the file through a
 *  copy of a copy), or the buffer itself for one that is no copy. */
export function wocArmorFitDesignOf<T extends object>(positions: T): T {
  let at: object = positions;
  for (let next = designOf.get(at); next !== undefined; next = designOf.get(at)) at = next;
  return at as T;
}

/** How far from the head's middle (the head bone's space, across and front to back) armor
 *  riding the neck or the chest takes the head's move whole, and past which it takes none. */
export const WOC_ARMOR_HEAD_NEAR = 0.09;
export const WOC_ARMOR_HEAD_FAR = 0.14;
/** How low (the head bone's space) armor riding the neck or the chest takes the head's move
 *  whole, and over how much further down it eases to none: the face fit is drawn for the
 *  head, and below it says nothing true (a robe's collar on the chest, a hood's cowl over the
 *  breastbone, follow the body alone). The level the move is whole down to runs from
 *  WOC_ARMOR_NECK_KEEP under the human neck's rim (every race face reaches a little below
 *  it, and a hood's back must cover its nape) at and behind the head's middle, front to
 *  back, to the human chin at the face's front plane, easing between. */
export const WOC_ARMOR_NECK_KEEP = 0.02;
export const WOC_ARMOR_NECK_BELOW = 0.06;
/** Over how much further down than where the head's move is whole the share of a skinned
 *  piece riding the neck and the chest takes a race face's drop (WocRaceFaceFit `drop`: the
 *  face seated lower than its sculpt), easing to none: a hood's face opening comes down with
 *  the face, while its flap over the chest stays on the chest (`near` alone let the drop sink
 *  it into the collarbones). What rides the head joint (a helm, a hood's crown, a plate
 *  collar) takes the drop whole. */
export const WOC_ARMOR_DROP_BELOW = 0.05;
/** How much further out from the race's skull middle a helm or hood stands than the face
 *  fit alone puts it (a share of its reach): the fit is smooth, and where a race's skull
 *  turns sharper than it (a big skull's back meeting the neck) the head would show through a
 *  hood that sat exactly as it sat on the human. */
export const WOC_ARMOR_ROOM = 0.04;

/** 0 below 0, 1 above 1, smooth (first order) between. */
function ease(t: number): number {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
}

/** The head's share of a race's armor fit (`ArmorFitPiece.head` less its joints), in bind
 *  space: how much a place riding the neck or the chest is the head's (`near`), and the move
 *  the race's face fit makes at a place (`move`, a helm or hood's place round the race's
 *  skull, WOC_ARMOR_ROOM roomier than the fit alone). `toHead` takes a bind-space place to
 *  the head bone's own space, where the fit is drawn, and `fromHead` back: column-major 4x4
 *  matrices. */
export function armorHeadShare(
  warp: WocHeadWarp,
  toHead: ArrayLike<number>,
  fromHead: ArrayLike<number>,
): {
  readonly near: (x: number, y: number, z: number) => number;
  readonly move: (x: number, y: number, z: number, out: Float64Array) => void;
  readonly dropReach: (x: number, y: number, z: number) => number;
  readonly drop: readonly [number, number, number];
} {
  const a = toHead;
  const b = fromHead;
  const w = new Float64Array(3);
  const L = WOC_HEAD_LANDMARKS[warp.source];
  const depth = (L.front + L.back) / 2;
  // (a head's front stands ahead of its middle; never a zero span)
  const ahead = Math.max(1e-6, L.front - depth);
  const [cx, cy, cz] = warp.face.centre;
  const rx = cx + warp.face.shift[0];
  const ry = cy + warp.face.shift[1];
  const rz = cz + warp.face.shift[2];
  const room = 1 + WOC_ARMOR_ROOM;
  // the lowest place the move is whole: the nape's level at and behind the head's middle,
  // the chin's at the face's front plane
  const keepAt = (hz: number): number => {
    const forward = ease((hz - depth) / ahead);
    return (L.neckY - WOC_ARMOR_NECK_KEEP) * (1 - forward) + L.chinY * forward;
  };
  // the face's drop down the head bone's own up, in bind space (its linear part)
  const d = warp.face.drop;
  const drop: readonly [number, number, number] = [-d * b[4], -d * b[5], -d * b[6]];
  return {
    near: (x, y, z) => {
      const hx = a[0] * x + a[4] * y + a[8] * z + a[12];
      const hy = a[1] * x + a[5] * y + a[9] * z + a[13];
      const hz = a[2] * x + a[6] * y + a[10] * z + a[14];
      const r = Math.hypot(hx - L.mid, (hz - depth) * 0.8);
      const across =
        1 - ease((r - WOC_ARMOR_HEAD_NEAR) / (WOC_ARMOR_HEAD_FAR - WOC_ARMOR_HEAD_NEAR));
      const keep = keepAt(hz);
      const below = ease((hy - (keep - WOC_ARMOR_NECK_BELOW)) / WOC_ARMOR_NECK_BELOW);
      return across * below;
    },
    dropReach: (x, y, z) => {
      if (d === 0) return 1;
      const hy = a[1] * x + a[5] * y + a[9] * z + a[13];
      const hz = a[2] * x + a[6] * y + a[10] * z + a[14];
      const keep = keepAt(hz);
      return ease((hy - (keep - WOC_ARMOR_DROP_BELOW)) / WOC_ARMOR_DROP_BELOW);
    },
    drop,
    move: (x, y, z, out) => {
      const hx = a[0] * x + a[4] * y + a[8] * z + a[12];
      const hy = a[1] * x + a[5] * y + a[9] * z + a[13];
      const hz = a[2] * x + a[6] * y + a[10] * z + a[14];
      wocHeadWarpPoint(warp, hx, hy, hz, w);
      w[0] = rx + (w[0] - rx) * room;
      w[1] = ry + (w[1] - ry) * room;
      w[2] = rz + (w[2] - rz) * room;
      out[0] = b[0] * w[0] + b[4] * w[1] + b[8] * w[2] + b[12] - x;
      out[1] = b[1] * w[0] + b[5] * w[1] + b[9] * w[2] + b[13] - y;
      out[2] = b[2] * w[0] + b[6] * w[1] + b[10] * w[2] + b[14] - z;
    },
  };
}
/** An armor vertex within this of its joints' body vertices (bind units: a body spans about
 *  two, fingertip to fingertip) takes their whole move; one past FAR takes none. */
export const WOC_ARMOR_FIT_NEAR = 0.1;
export const WOC_ARMOR_FIT_FAR = 0.3;
/** A body vertex stands for a joint when it carries at least this much of its weight. */
export const WOC_ARMOR_FIT_MEMBER = 0.25;
/** How far past the nearest body vertex the weighting reaches. */
export const WOC_ARMOR_FIT_PAD = 0.03;
/** The cell of the body's grid. */
const CELL = 0.05;
/** Up to this many joints a body vertex stands for. */
const SLOTS = 4;

/** A race body as armor reads it: where each vertex sits on the base body, the move the
 *  reshape made, the joints each stands for, and a grid of them. */
export interface ArmorFitBody {
  /** Per vertex, its place on the base body (xyz, bind space). */
  readonly base: Float32Array;
  /** Per vertex, the race's place minus the base's. */
  readonly moves: Float32Array;
  /** Per vertex, the joints it stands for (SLOTS, -1 padded). */
  readonly members: Int16Array;
  /** Per joint, the joint whose vertices stand for it: itself, its nearest ancestor that
   *  has vertices, or -1 for none (it then moves nothing). */
  readonly stand: Int32Array;
  readonly origin: readonly [number, number, number];
  readonly dims: readonly [number, number, number];
  /** Per cell, where its vertex ids start in `ids` (one more entry closes the last). */
  readonly start: Int32Array;
  readonly ids: Int32Array;
  /** The largest move of any vertex (a reshape that moves nothing warps nothing). */
  readonly most: number;
}

export interface ArmorFitBodyInput {
  /** The race body's own places (xyz per vertex, bind space). */
  readonly positions: ArrayLike<number>;
  /** Its `base` target: the base place minus its own, per vertex. */
  readonly toBase: ArrayLike<number>;
  /** Its skin: four joints and four weights per vertex. */
  readonly skinIndex: ArrayLike<number>;
  readonly skinWeight: ArrayLike<number>;
  /** Each joint's parent joint (-1 for a root). */
  readonly parents: ArrayLike<number>;
}

const cellOf = (x: number, lo: number): number => Math.floor((x - lo) / CELL);

/** A race body made ready for armor to read (once per body file). */
export function armorFitBody(input: ArmorFitBodyInput): ArmorFitBody {
  const { positions, toBase, skinIndex, skinWeight, parents } = input;
  const count = Math.floor(positions.length / 3);
  const base = new Float32Array(count * 3);
  const moves = new Float32Array(count * 3);
  let most = 0;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < count; v++) {
    let m2 = 0;
    for (let k = 0; k < 3; k++) {
      const at = positions[v * 3 + k];
      const d = toBase[v * 3 + k];
      base[v * 3 + k] = at + d;
      moves[v * 3 + k] = -d;
      m2 += d * d;
      lo[k] = Math.min(lo[k], at + d);
      hi[k] = Math.max(hi[k], at + d);
    }
    most = Math.max(most, Math.sqrt(m2));
  }
  const members = new Int16Array(count * SLOTS).fill(-1);
  const joints = parents.length;
  const has = new Uint8Array(joints);
  for (let v = 0; v < count; v++) {
    let slot = 0;
    for (let c = 0; c < 4 && slot < SLOTS; c++) {
      const w = skinWeight[v * 4 + c];
      const j = skinIndex[v * 4 + c];
      if (w < WOC_ARMOR_FIT_MEMBER || j < 0 || j >= joints) continue;
      members[v * SLOTS + slot++] = j;
      has[j] = 1;
    }
  }
  const stand = new Int32Array(joints).fill(-1);
  for (let j = 0; j < joints; j++) {
    // up the chain to the first joint the body has vertices on (a cycle guard: no rig is
    // deeper than its joint count)
    let at = j;
    for (let step = 0; at >= 0 && step <= joints; step++) {
      if (has[at]) {
        stand[j] = at;
        break;
      }
      at = parents[at];
    }
  }
  // the grid reaches FAR past the body, so every query that can find anything starts on it
  const origin: [number, number, number] = [0, 0, 0];
  const dims: [number, number, number] = [1, 1, 1];
  if (count > 0) {
    for (let k = 0; k < 3; k++) {
      origin[k] = lo[k] - WOC_ARMOR_FIT_FAR;
      dims[k] = cellOf(hi[k] + WOC_ARMOR_FIT_FAR, origin[k]) + 1;
    }
  }
  const cells = dims[0] * dims[1] * dims[2];
  const start = new Int32Array(cells + 1);
  const home = new Int32Array(count);
  for (let v = 0; v < count; v++) {
    const x = cellOf(base[v * 3], origin[0]);
    const y = cellOf(base[v * 3 + 1], origin[1]);
    const z = cellOf(base[v * 3 + 2], origin[2]);
    home[v] = (x * dims[1] + y) * dims[2] + z;
    start[home[v] + 1]++;
  }
  for (let c = 0; c < cells; c++) start[c + 1] += start[c];
  const ids = new Int32Array(count);
  const fill = start.slice(0, cells);
  for (let v = 0; v < count; v++) ids[fill[home[v]]++] = v;
  return { base, moves, members, stand, origin, dims, start, ids, most };
}

/** How much of the move a vertex this far from its joints' body vertices takes: all of it
 *  within NEAR, none past FAR, smoothly between. */
export function armorFitWeight(distance: number): number {
  if (distance <= WOC_ARMOR_FIT_NEAR) return 1;
  if (distance >= WOC_ARMOR_FIT_FAR) return 0;
  const t = (distance - WOC_ARMOR_FIT_NEAR) / (WOC_ARMOR_FIT_FAR - WOC_ARMOR_FIT_NEAR);
  return 1 - t * t * (3 - 2 * t);
}

const isMember = (body: ArmorFitBody, v: number, joint: number): boolean => {
  const m = body.members;
  const o = v * SLOTS;
  return m[o] === joint || m[o + 1] === joint || m[o + 2] === joint || m[o + 3] === joint;
};

/** The squared distance from p to the nearest vertex standing for `joint`, or Infinity for
 *  none within FAR. */
function nearest(body: ArmorFitBody, joint: number, px: number, py: number, pz: number): number {
  const { origin, dims, start, ids, base } = body;
  const cx = cellOf(px, origin[0]);
  const cy = cellOf(py, origin[1]);
  const cz = cellOf(pz, origin[2]);
  const far2 = WOC_ARMOR_FIT_FAR * WOC_ARMOR_FIT_FAR;
  let best = Infinity;
  const rings = Math.ceil(WOC_ARMOR_FIT_FAR / CELL) + 1;
  for (let ring = 0; ring <= rings; ring++) {
    const x0 = cx - ring;
    const x1 = cx + ring;
    const y0 = cy - ring;
    const y1 = cy + ring;
    const z0 = cz - ring;
    const z1 = cz + ring;
    for (let x = Math.max(0, x0); x <= Math.min(dims[0] - 1, x1); x++) {
      const edgeX = x === x0 || x === x1;
      for (let y = Math.max(0, y0); y <= Math.min(dims[1] - 1, y1); y++) {
        const edgeXY = edgeX || y === y0 || y === y1;
        for (let z = Math.max(0, z0); z <= Math.min(dims[2] - 1, z1); z++) {
          // the shell of this ring only: the inside was searched by the rings before
          if (!edgeXY && z !== z0 && z !== z1) continue;
          const c = (x * dims[1] + y) * dims[2] + z;
          for (let k = start[c]; k < start[c + 1]; k++) {
            const v = ids[k];
            if (!isMember(body, v, joint)) continue;
            const dx = base[v * 3] - px;
            const dy = base[v * 3 + 1] - py;
            const dz = base[v * 3 + 2] - pz;
            const d = dx * dx + dy * dy + dz * dz;
            if (d < best) best = d;
          }
        }
      }
    }
    // nothing outside the searched block is nearer than its walls
    const gap = Math.min(
      px - (origin[0] + x0 * CELL),
      origin[0] + (x1 + 1) * CELL - px,
      py - (origin[1] + y0 * CELL),
      origin[1] + (y1 + 1) * CELL - py,
      pz - (origin[2] + z0 * CELL),
      origin[2] + (z1 + 1) * CELL - pz,
    );
    if (gap > 0 && best <= gap * gap) break;
    if (gap > WOC_ARMOR_FIT_FAR) break;
  }
  return best <= far2 ? best : Infinity;
}

/** Scratch: the move one joint's vertices make at a point. */
const moveOut = new Float64Array(3);

/** The move of `joint`'s body vertices at p into moveOut, eased by distance; false for none. */
function jointMove(body: ArmorFitBody, joint: number, px: number, py: number, pz: number): boolean {
  const d2 = nearest(body, joint, px, py, pz);
  if (d2 === Infinity) return false;
  const near = Math.sqrt(d2);
  const ease = armorFitWeight(near);
  if (ease <= 0) return false;
  const reach = near + WOC_ARMOR_FIT_PAD;
  const reach2 = reach * reach;
  const { origin, dims, start, ids, base, moves } = body;
  const x0 = Math.max(0, cellOf(px - reach, origin[0]));
  const x1 = Math.min(dims[0] - 1, cellOf(px + reach, origin[0]));
  const y0 = Math.max(0, cellOf(py - reach, origin[1]));
  const y1 = Math.min(dims[1] - 1, cellOf(py + reach, origin[1]));
  const z0 = Math.max(0, cellOf(pz - reach, origin[2]));
  const z1 = Math.min(dims[2] - 1, cellOf(pz + reach, origin[2]));
  let sum = 0;
  let mx = 0;
  let my = 0;
  let mz = 0;
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        const c = (x * dims[1] + y) * dims[2] + z;
        for (let k = start[c]; k < start[c + 1]; k++) {
          const v = ids[k];
          if (!isMember(body, v, joint)) continue;
          const dx = base[v * 3] - px;
          const dy = base[v * 3 + 1] - py;
          const dz = base[v * 3 + 2] - pz;
          const d = dx * dx + dy * dy + dz * dz;
          if (d >= reach2) continue;
          const f = 1 - d / reach2;
          const w = f * f;
          sum += w;
          mx += moves[v * 3] * w;
          my += moves[v * 3 + 1] * w;
          mz += moves[v * 3 + 2] * w;
        }
      }
    }
  }
  if (sum <= 0) return false;
  moveOut[0] = (mx / sum) * ease;
  moveOut[1] = (my / sum) * ease;
  moveOut[2] = (mz / sum) * ease;
  return true;
}

/** A 4x4 column-major matrix applied to a point, into `out` (null: the point itself). */
function transformed(
  m: ArrayLike<number> | null,
  x: number,
  y: number,
  z: number,
  out: Float64Array,
): void {
  if (!m) {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return;
  }
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
}

/** An armor piece as the fit reads it. */
export interface ArmorFitPiece {
  /** Its places (xyz per vertex). */
  readonly positions: ArrayLike<number>;
  /** A skinned piece's skin (four joints and weights per vertex, the body's joint order);
   *  null for a rigid piece, which rides `joint` alone. */
  readonly skinIndex: ArrayLike<number> | null;
  readonly skinWeight: ArrayLike<number> | null;
  readonly joint?: number;
  /** Its places into the body's bind space (null: there already, as a prepared skinned
   *  piece is) and back (its inverse). */
  readonly toBind?: ArrayLike<number> | null;
  readonly fromBind?: ArrayLike<number> | null;
  /** The head's own fit (a race's face over the human head, woc_race_head_warp_core.ts): the
   *  share of a vertex riding `joint` moves as the head does there, not as the body does, and
   *  the share riding `also` (the neck) takes the head's move ON TOP of the body's, as much as
   *  `near` says the place is the head's (none on the chest under the neck), so a hood's
   *  bottom still follows the body's neck while its face opening and its back, riding the neck
   *  too, open round a broader jaw and skull. `move` writes the move at a bind-space place. */
  readonly head?: {
    readonly joint: number;
    /** The joints whose share takes the head's move on top of the body's (the neck, the
     *  chest: a robe's hood rides them), as much as `near` says a place is the head's. */
    readonly also?: readonly number[];
    readonly near?: (x: number, y: number, z: number) => number;
    readonly move: (x: number, y: number, z: number, out: Float64Array) => void;
    /** How much of the face's `drop` (in bind space, part of `move`) the share of a skinned
     *  piece riding `also` takes at a place (armorHeadShare): the rest of it is left out of
     *  that share's move. What rides `joint`, and a rigid piece, take it whole. */
    readonly dropReach?: (x: number, y: number, z: number) => number;
    readonly drop?: readonly [number, number, number];
  } | null;
}

/** Scratch: the head's move at a place. */
const headOut = new Float64Array(3);

/**
 * Every place of `piece` moved by the race's reshape, into `out` (in the piece's own space).
 * Returns how many places moved at all (none: the piece needs no copy of its own).
 */
export function armorFitPositions(
  body: ArmorFitBody,
  piece: ArmorFitPiece,
  out: Float32Array,
): number {
  const { positions, skinIndex, skinWeight } = piece;
  const toBind = piece.toBind ?? null;
  const fromBind = piece.fromBind ?? null;
  const p = new Float64Array(3);
  const q = new Float64Array(3);
  const joints: number[] = [];
  const weights: number[] = [];
  let moved = 0;
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const v = i / 3;
    transformed(toBind, positions[i], positions[i + 1], positions[i + 2], p);
    // its joints, each as the joint whose body vertices stand for it (two flaps of one
    // skirt on one hip are one joint's say)
    joints.length = 0;
    weights.length = 0;
    let total = 0;
    let onHead = 0;
    let onNeck = 0;
    const head = piece.head ?? null;
    if (skinIndex && skinWeight) {
      for (let c = 0; c < 4; c++) {
        const w = skinWeight[v * 4 + c];
        if (!(w > 0)) continue;
        total += w;
        if (head && skinIndex[v * 4 + c] === head.joint) {
          onHead += w;
          continue;
        }
        if (head?.also?.includes(skinIndex[v * 4 + c])) onNeck += w;
        const j = body.stand[skinIndex[v * 4 + c]] ?? -1;
        if (j < 0) continue;
        const at = joints.indexOf(j);
        if (at >= 0) weights[at] += w;
        else {
          joints.push(j);
          weights.push(w);
        }
      }
    } else {
      total = 1;
      if (head && piece.joint === head.joint) onHead = 1;
      else {
        const j = body.stand[piece.joint ?? -1] ?? -1;
        if (j >= 0) {
          joints.push(j);
          weights.push(1);
        }
      }
    }
    let mx = 0;
    let my = 0;
    let mz = 0;
    if (total > 0 && body.most > 0) {
      for (let k = 0; k < joints.length; k++) {
        if (!jointMove(body, joints[k], p[0], p[1], p[2])) continue;
        const w = weights[k] / total;
        mx += moveOut[0] * w;
        my += moveOut[1] * w;
        mz += moveOut[2] * w;
      }
    }
    if (head && onHead + onNeck > 0 && total > 0) {
      head.move(p[0], p[1], p[2], headOut);
      const near = onNeck > 0 && head.near ? head.near(p[0], p[1], p[2]) : 1;
      const w = (onHead + onNeck * near) / total;
      // the share riding the neck and the chest takes the face's drop only round the head (a
      // hood's flap over the chest stays there, where `near` alone let it sink into the
      // collarbones); what rides the head joint (a helm, a plate collar) takes it whole
      const left =
        skinIndex && skinWeight && head.drop && head.dropReach && onNeck > 0
          ? ((1 - head.dropReach(p[0], p[1], p[2])) * onNeck * near) / total
          : 0;
      mx += headOut[0] * w - (head.drop?.[0] ?? 0) * left;
      my += headOut[1] * w - (head.drop?.[1] ?? 0) * left;
      mz += headOut[2] * w - (head.drop?.[2] ?? 0) * left;
    }
    if (mx !== 0 || my !== 0 || mz !== 0) moved++;
    if (!toBind) {
      out[i] = p[0] + mx;
      out[i + 1] = p[1] + my;
      out[i + 2] = p[2] + mz;
    } else {
      transformed(fromBind, p[0] + mx, p[1] + my, p[2] + mz, q);
      out[i] = q[0];
      out[i + 1] = q[1];
      out[i + 2] = q[2];
    }
  }
  return moved;
}
