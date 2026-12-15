// The planted Dawn Battle Standard's body, wearing its owner's heraldry
// (src/sim/standard_heraldry.ts; designed in the Banner Heraldry window). Built
// by renderer.createView's object arm for templateId 'dawn_battle_standard'
// (never pooled: each standard wears its own design). A design change reaches
// the world as a REPLANT under a new entity id, so this builder never repaints
// in place.
//
// Resource ownership (shared_resource.ts): the pole, foot, bands, crossbar,
// finials, and every cloth geometry are module-level caches marked shared.
// The cloth MATERIAL and its canvas texture are per view (the design is the
// view's own): the material is left untagged so removeView's per-view
// disposal frees it, and the texture is released by the material's own
// 'dispose' event, since disposing a material never frees its map.
//
// GPU: the view is linked through renderer.gateViewOnCompile like every
// freshly streamed object, so the cloth program never links on a live frame.
//
// Graphics fairness: the standard's position and its regen radius are the
// actionable facts and they never change with tier; the cloth is unlit
// (always readable). Low tiers only halve the cloth texture size.

import * as THREE from 'three';
import {
  STANDARD_FINIALS,
  STANDARD_SHAPES,
  type StandardShapeDef,
} from '../sim/content/standard_heraldry';
import { DEFAULT_STANDARD_DESIGN, decodeStandardDesign } from '../sim/standard_heraldry';
import { clothPixelSize, paintStandardCloth } from '../ui/standard_heraldry_canvas';
import {
  clothAnchor,
  clothRipple,
  DAWN_STANDARD_CROSSBAR_OVERHANG,
  DAWN_STANDARD_FOOT_H,
  DAWN_STANDARD_FOOT_R,
  DAWN_STANDARD_POLE_H,
  DAWN_STANDARD_POLE_R,
  dawnStandardHeight,
} from './dawn_standard_core';
import { surfaceMat } from './gfx';
import { markSharedGeometry, markSharedMaterial } from './shared_resource';

const GOLD = 0xd8b34a;
const WOOD = 0x4a3728;
const STONE = 0x6c6357;
const CLOTH_SEGMENTS_U = 20;
const CLOTH_SEGMENTS_V = 12;
const CLOTH_TEXTURE_PX_HIGH = 512;
const CLOTH_TEXTURE_PX_LOW = 256;

const geoCache = new Map<string, THREE.BufferGeometry>();
let goldMat: THREE.MeshBasicMaterial | null = null;

function sharedGeo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = geoCache.get(key);
  if (!geo) {
    geo = markSharedGeometry(build());
    geoCache.set(key, geo);
  }
  return geo;
}

function gold(): THREE.MeshBasicMaterial {
  goldMat ??= markSharedMaterial(new THREE.MeshBasicMaterial({ color: GOLD }));
  return goldMat;
}

/** A subdivided cloth plane with the hoist-top corner at the origin (+x toward
 *  the fly, -y toward the hem) and the ripple baked into z. UVs span 0..1. */
function clothGeometry(shape: StandardShapeDef): THREE.BufferGeometry {
  return sharedGeo(`cloth:${shape.id}`, () => {
    const geo = new THREE.PlaneGeometry(shape.w, shape.h, CLOTH_SEGMENTS_U, CLOTH_SEGMENTS_V);
    geo.translate(shape.w / 2, -shape.h / 2, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / shape.w;
      const v = -pos.getY(i) / shape.h;
      pos.setZ(i, clothRipple(shape.mount, u, v));
    }
    geo.computeVertexNormals();
    return geo;
  });
}

function clothMaterial(
  design: NonNullable<ReturnType<typeof decodeStandardDesign>>,
  shape: StandardShapeDef,
  lowGfx: boolean,
): THREE.MeshBasicMaterial {
  const { w, h } = clothPixelSize(shape, lowGfx ? CLOTH_TEXTURE_PX_LOW : CLOTH_TEXTURE_PX_HIGH);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 });
  if (!ctx) return mat; // headless / no 2D canvas: a plain sheet, never a throw
  paintStandardCloth(ctx, design, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = lowGfx ? 1 : 4;
  mat.map = texture;
  // Disposing a material never frees its map; this view's texture is its own.
  mat.addEventListener('dispose', () => texture.dispose());
  return mat;
}

function addFinial(group: THREE.Group, finial: string): void {
  const top = DAWN_STANDARD_POLE_H;
  const mat = gold();
  const collar = new THREE.Mesh(
    sharedGeo('collar', () => new THREE.SphereGeometry(DAWN_STANDARD_POLE_R * 1.7, 12, 8)),
    mat,
  );
  collar.position.y = top + 0.03;
  group.add(collar);
  if (finial === 'sunDisc') {
    const ring = new THREE.Mesh(
      sharedGeo('sunRing', () => new THREE.TorusGeometry(0.24, 0.035, 8, 24)),
      mat,
    );
    ring.position.y = top + 0.4;
    const disc = new THREE.Mesh(
      sharedGeo('sunDisc', () => new THREE.CylinderGeometry(0.15, 0.15, 0.04, 20)),
      mat,
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.y = top + 0.4;
    for (let i = 0; i < 8; i++) {
      const ray = new THREE.Mesh(
        sharedGeo('sunRay', () => new THREE.ConeGeometry(0.035, 0.16, 6)),
        mat,
      );
      const a = (i / 8) * Math.PI * 2;
      ray.position.set(Math.cos(a) * 0.34, top + 0.4 + Math.sin(a) * 0.34, 0);
      ray.rotation.z = a - Math.PI / 2;
      group.add(ray);
    }
    group.add(ring, disc);
    return;
  }
  if (finial === 'crescent') {
    const horns = new THREE.Mesh(
      sharedGeo('crescent', () => new THREE.TorusGeometry(0.26, 0.045, 8, 20, Math.PI * 1.25)),
      mat,
    );
    horns.position.y = top + 0.36;
    horns.rotation.z = -Math.PI * 0.125 + Math.PI;
    group.add(horns);
    return;
  }
  if (finial === 'orb') {
    const orb = new THREE.Mesh(
      sharedGeo('orb', () => new THREE.SphereGeometry(0.17, 16, 12)),
      mat,
    );
    orb.position.y = top + 0.24;
    group.add(orb);
    return;
  }
  // 'spear' (and the fallback): a leaf-bladed spear point.
  const blade = new THREE.Mesh(
    sharedGeo('spear', () => new THREE.ConeGeometry(DAWN_STANDARD_POLE_R * 1.9, 0.5, 4)),
    mat,
  );
  blade.position.y = top + 0.32;
  blade.rotation.y = Math.PI / 4;
  group.add(blade);
}

/** Build the standard for a packed design (an absent or invalid design wears
 *  the default heraldry). Returns the group plus its full height. */
export function buildDawnStandard(
  packed: number | undefined,
  lowGfx: boolean,
): { group: THREE.Group; height: number } {
  const design = decodeStandardDesign(packed) ?? { ...DEFAULT_STANDARD_DESIGN };
  const shape = STANDARD_SHAPES[design.shape] ?? STANDARD_SHAPES[0];
  const finial = STANDARD_FINIALS[design.finial] ?? STANDARD_FINIALS[0];
  const group = new THREE.Group();

  const wood = surfaceMat({ color: WOOD, roughness: 0.85 });
  const stone = surfaceMat({ color: STONE, roughness: 0.95 });
  const pole = new THREE.Mesh(
    sharedGeo(
      'pole',
      () =>
        new THREE.CylinderGeometry(
          DAWN_STANDARD_POLE_R * 0.85,
          DAWN_STANDARD_POLE_R * 1.15,
          DAWN_STANDARD_POLE_H,
          10,
        ),
    ),
    wood,
  );
  pole.position.y = DAWN_STANDARD_POLE_H / 2;
  group.add(pole);

  // A two-tier stone plinth the pole is socketed in.
  const foot = new THREE.Mesh(
    sharedGeo(
      'foot',
      () =>
        new THREE.CylinderGeometry(
          DAWN_STANDARD_FOOT_R * 0.8,
          DAWN_STANDARD_FOOT_R,
          DAWN_STANDARD_FOOT_H,
          14,
        ),
    ),
    stone,
  );
  foot.position.y = DAWN_STANDARD_FOOT_H / 2;
  const cap = new THREE.Mesh(
    sharedGeo(
      'footCap',
      () =>
        new THREE.CylinderGeometry(
          DAWN_STANDARD_FOOT_R * 0.45,
          DAWN_STANDARD_FOOT_R * 0.6,
          0.18,
          12,
        ),
    ),
    stone,
  );
  cap.position.y = DAWN_STANDARD_FOOT_H + 0.09;
  group.add(foot, cap);

  // Gold ferrules banding the shaft.
  const bandGeo = sharedGeo(
    'band',
    () =>
      new THREE.CylinderGeometry(DAWN_STANDARD_POLE_R * 1.4, DAWN_STANDARD_POLE_R * 1.4, 0.08, 10),
  );
  for (const y of [0.9, 2.3, 3.6]) {
    const band = new THREE.Mesh(bandGeo, gold());
    band.position.y = y;
    group.add(band);
  }

  addFinial(group, finial);

  const anchor = clothAnchor(shape);
  if (shape.mount === 'crossbar') {
    const span = shape.w + DAWN_STANDARD_CROSSBAR_OVERHANG * 2;
    const bar = new THREE.Mesh(
      sharedGeo(
        `crossbar:${shape.id}`,
        () =>
          new THREE.CylinderGeometry(
            DAWN_STANDARD_POLE_R * 0.7,
            DAWN_STANDARD_POLE_R * 0.7,
            span,
            8,
          ),
      ),
      wood,
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, anchor.y + 0.04, anchor.z);
    group.add(bar);
    for (const side of [-1, 1]) {
      const knob = new THREE.Mesh(
        sharedGeo('barKnob', () => new THREE.SphereGeometry(DAWN_STANDARD_POLE_R * 1.3, 10, 8)),
        gold(),
      );
      knob.position.set((side * span) / 2, anchor.y + 0.04, anchor.z);
      const tassel = new THREE.Mesh(
        sharedGeo('tassel', () => new THREE.ConeGeometry(0.06, 0.34, 8)),
        gold(),
      );
      tassel.position.set((side * span) / 2, anchor.y - 0.17, anchor.z);
      group.add(knob, tassel);
    }
  }

  const cloth = new THREE.Mesh(clothGeometry(shape), clothMaterial(design, shape, lowGfx));
  cloth.position.set(anchor.x, anchor.y, anchor.z);
  group.add(cloth);

  return { group, height: dawnStandardHeight(finial) };
}
