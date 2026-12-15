// The Rift Feather Glider drawn over a gliding character, wearing its owner's
// canopy heraldry (src/sim/glider_heraldry.ts; designed in the heraldry
// window). The renderer's entity loop calls syncRiftGlider for every
// character on screen with "is this body wearing the glider aura" and its
// packed design; the visual exists exactly while that holds. A design change
// mid-flight rebuilds it. While it is up, the pilot's hands close on the
// control bar (CharacterVisual.setBarHold, solved by ride_grip_ik.ts), and the
// renderer's stow overlay keeps their weapon sheathed (anim_state.ts).
//
// Pure layout lives in rift_glider_core.ts; the canopy pixels come from the
// ONE canopy painter (src/ui/glider_heraldry_canvas.ts), the same function
// the heraldry window previews through.
//
// Resource ownership (shared_resource.ts): the unit spar geometry, every
// canopy geometry (one per shape) and the frame materials (one per frame
// option) are module-level caches marked shared. The canopy MATERIAL and its
// canvas texture belong to the canopy pool below, keyed by design and texture
// tier: every glider wearing one design shares one painted texture, a visual
// only acquires and releases it, and the pool keeps a few idle designs warm
// (so a repeat glide neither repaints nor relinks) and frees the oldest idle
// one past its bound. Nothing else in the group is ever disposed.
//
// GPU: the glider appears mid-game on a character already on screen, so it is
// revealed through the renderer's gateSwapOnCompile (the weapon-prop gate):
// the root is hidden until its programs link off-thread, and the body keeps
// drawing meanwhile. The canopy program (unlit, map, alpha test, double
// sided) is the planted standard's cloth program; the frame is the shared
// lit surface material.
//
// Graphics fairness: the glider is cosmetic. Whether a body is gliding is
// also carried by its buff and its slow fall, and no tier hides the glider:
// low tiers only halve the canopy texture.

import * as THREE from 'three';
import { GLIDER_SHAPES, type GliderShapeDef } from '../sim/content/glider_heraldry';
import {
  DEFAULT_GLIDER_DESIGN,
  decodeGliderDesign,
  encodeGliderDesign,
} from '../sim/glider_heraldry';
import type { Entity } from '../sim/types';
import { gliderFrameHex, paintGliderCanopy } from '../ui/glider_heraldry_canvas';
import { clothPixelSize } from '../ui/standard_heraldry_canvas';
import { surfaceMat } from './gfx';
import {
  canopyPoint,
  GLIDER_GRIP_SPREAD,
  GLIDER_SPAR_R,
  gliderFrameLayout,
  gliderRootY,
  gliderScaleFor,
  type Vec3,
} from './rift_glider_core';
import { markSharedGeometry } from './shared_resource';

const CANOPY_SEGMENTS_U = 16;
const CANOPY_SEGMENTS_V = 8;
const CANOPY_TEXTURE_PX_HIGH = 512;
const CANOPY_TEXTURE_PX_LOW = 256;

export interface RiftGliderVisual {
  readonly root: THREE.Group;
  /** Where the pilot's hands close on the control bar (empty nodes on the bar, the
   *  character's left and right): CharacterVisual.setBarHold aims the arms at them. */
  readonly grips: { readonly left: THREE.Object3D; readonly right: THREE.Object3D };
  /** The packed design this visual wears (undefined = the default canopy). */
  readonly design: number | undefined;
  dispose(): void;
}

/** What the glider needs from the renderer: the live-swap compile gate and
 *  the texture tier. */
export interface RiftGliderHost {
  gateSwapOnCompile(root: THREE.Object3D): void;
  lowGfx(): boolean;
}

/** The rig holding the bar (CharacterVisual.setBarHold), when the view has one. */
export interface RiftGliderPilot {
  setBarHold(left: THREE.Object3D | null, right: THREE.Object3D | null): void;
}

/** The slice of a renderer entity view the glider rides on: it keeps its own
 *  visual on the view, hangs it off the rider anchor, and sizes it to the body. */
export interface RiftGliderView {
  riftGliderVisual: RiftGliderVisual | null;
  readonly riderAnchor: THREE.Object3D;
  readonly height: number;
}

const canopyGeoCache = new Map<string, THREE.BufferGeometry>();
let sparGeo: THREE.CylinderGeometry | null = null;

/** The canopy sheet for `shape`: a grid in canopy space remapped through
 *  canopyPoint, so the painted canvas lands nose-forward and unmirrored from
 *  above (rift_glider_core.ts says why u 1 is -x). UVs stay the plane's, which
 *  already match the canvas (flipY: canvas row 0 is uv v 1). */
function canopyGeometry(shape: GliderShapeDef): THREE.BufferGeometry {
  let geo = canopyGeoCache.get(shape.id);
  if (geo) return geo;
  geo = new THREE.PlaneGeometry(1, 1, CANOPY_SEGMENTS_U, CANOPY_SEGMENTS_V);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = 1 - uv.getY(i);
    const p = canopyPoint(u, v, shape.w, shape.h);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  markSharedGeometry(geo);
  canopyGeoCache.set(shape.id, geo);
  return geo;
}

function unitSpar(): THREE.CylinderGeometry {
  sparGeo ??= markSharedGeometry(new THREE.CylinderGeometry(GLIDER_SPAR_R, GLIDER_SPAR_R, 1, 6));
  return sparGeo;
}

const up = new THREE.Vector3(0, 1, 0);
const dir = new THREE.Vector3();

/** One spar from `a` to `b`: the shared unit cylinder, stretched and turned. */
function spar(a: Vec3, b: Vec3, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(unitSpar(), mat);
  dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
  const length = dir.length();
  mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  mesh.scale.set(1, length, 1);
  if (length > 0) mesh.quaternion.setFromUnitVectors(up, dir.multiplyScalar(1 / length));
  return mesh;
}

function canopyMaterial(
  design: NonNullable<ReturnType<typeof decodeGliderDesign>>,
  shape: GliderShapeDef,
  lowGfx: boolean,
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 });
  mat.name = 'rift-glider:canopy'; // traceable in live-program and gate events
  if (typeof document === 'undefined') return mat; // headless: a plain sheet
  const { w, h } = clothPixelSize(shape, lowGfx ? CANOPY_TEXTURE_PX_LOW : CANOPY_TEXTURE_PX_HIGH);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return mat; // no 2D canvas: a plain sheet, never a throw
  paintGliderCanopy(ctx, design, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = lowGfx ? 1 : 4;
  mat.map = texture;
  // Disposing a material never frees its map; this pool entry's texture is its own.
  mat.addEventListener('dispose', () => texture.dispose());
  return mat;
}

/** How many canopy designs with no glider wearing them stay painted and linked. */
export const CANOPY_POOL_IDLE_MAX = 8;

interface CanopyEntry {
  readonly mat: THREE.MeshBasicMaterial;
  refs: number;
}

/** Insertion order doubles as idle age: a released entry is re-inserted last. */
const canopyPool = new Map<string, CanopyEntry>();

function acquireCanopy(
  packed: number,
  design: NonNullable<ReturnType<typeof decodeGliderDesign>>,
  shape: GliderShapeDef,
  lowGfx: boolean,
): { key: string; mat: THREE.MeshBasicMaterial } {
  const key = `${packed}:${lowGfx ? 'low' : 'high'}`;
  let entry = canopyPool.get(key);
  if (!entry) {
    entry = { mat: canopyMaterial(design, shape, lowGfx), refs: 0 };
    canopyPool.set(key, entry);
  }
  entry.refs++;
  return { key, mat: entry.mat };
}

function releaseCanopy(key: string): void {
  const entry = canopyPool.get(key);
  if (!entry) return;
  entry.refs = Math.max(0, entry.refs - 1);
  if (entry.refs > 0) return;
  canopyPool.delete(key); // re-insert last: the most recently idle
  canopyPool.set(key, entry);
  let idle = 0;
  for (const e of canopyPool.values()) if (e.refs === 0) idle++;
  for (const [k, e] of canopyPool) {
    if (idle <= CANOPY_POOL_IDLE_MAX) break;
    if (e.refs > 0) continue;
    canopyPool.delete(k);
    e.mat.dispose();
    idle--;
  }
}

/** Pool readout for tests: live entries and how many gliders wear each. */
export function canopyPoolSnapshot(): { key: string; refs: number }[] {
  return [...canopyPool].map(([key, e]) => ({ key, refs: e.refs }));
}

/** Build the glider for a packed design (absent or invalid wears the default
 *  canopy), sized for a body `height` yards tall, rooted at its feet. */
export function buildRiftGlider(
  packed: number | undefined,
  height: number,
  lowGfx: boolean,
): RiftGliderVisual {
  const design = decodeGliderDesign(packed) ?? { ...DEFAULT_GLIDER_DESIGN };
  const shape = GLIDER_SHAPES[design.shape] ?? GLIDER_SHAPES[0];
  const root = new THREE.Group();
  root.name = 'rift-glider';
  root.position.y = gliderRootY(height);
  root.scale.setScalar(gliderScaleFor(height));

  const canopyMat = acquireCanopy(encodeGliderDesign(design), design, shape, lowGfx);
  const canopy = new THREE.Mesh(canopyGeometry(shape), canopyMat.mat);
  canopy.name = 'rift-glider-canopy';
  root.add(canopy);

  const frameMat = surfaceMat({ color: gliderFrameHex(design), roughness: 0.6 });
  const f = gliderFrameLayout(shape.w, shape.h);
  root.add(
    spar(f.keel[0], f.keel[1], frameMat),
    spar(f.crossbar[0], f.crossbar[1], frameMat),
    spar(f.apex, f.barLeft, frameMat),
    spar(f.apex, f.barRight, frameMat),
    spar(f.barLeft, f.barRight, frameMat),
  );
  // The hands close a little inside the struts, shoulder-width apart on the bar.
  const gripAt = (p: Vec3): THREE.Object3D => {
    const node = new THREE.Object3D();
    node.position.set(p.x * GLIDER_GRIP_SPREAD, p.y, p.z);
    root.add(node);
    return node;
  };
  const grips = { left: gripAt(f.barLeft), right: gripAt(f.barRight) };

  return {
    root,
    grips,
    design: packed,
    dispose() {
      root.removeFromParent();
      releaseCanopy(canopyMat.key);
    },
  };
}

/**
 * Keep a view's glider in step with its body for this frame: build it when the
 * body starts gliding (`gliding`: it wears the glider aura; hung off the
 * view's rider anchor and revealed through the compile gate), rebuild it when
 * the design changes, and drop it when the body stops or dies.
 */
export function syncRiftGlider(
  view: RiftGliderView,
  e: Pick<Entity, 'dead' | 'gliderDesign'>,
  gliding: boolean,
  host: RiftGliderHost,
  pilot: RiftGliderPilot | null,
): void {
  const active = gliding && !e.dead;
  const current = view.riftGliderVisual;
  if (current && (!active || current.design !== e.gliderDesign)) {
    current.dispose();
    view.riftGliderVisual = null;
  }
  if (active && !view.riftGliderVisual) {
    const built = buildRiftGlider(e.gliderDesign, view.height, host.lowGfx());
    view.riderAnchor.add(built.root);
    host.gateSwapOnCompile(built.root);
    view.riftGliderVisual = built;
  }
  // Both hands on the bar while it is up; let go the moment it folds.
  const grips = view.riftGliderVisual?.grips;
  pilot?.setBarHold(grips?.left ?? null, grips?.right ?? null);
}
