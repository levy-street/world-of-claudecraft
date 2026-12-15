// The three Master Baiter Invitational fish (content/fishing_tournament.ts), built
// from code: vertex-coloured, no texture, nose along +z, about one yard long at
// scale 1. Each body is a lofted profile (an elliptical section whose height and
// width follow the species' own side and top outlines), with flat double-sided
// fins and eyes, so the three read apart at a glance:
// - Spritefin Darter: small and slim, steel-blue back, silver flank with a dark
//   lateral line, and a forked tail whose tips are a bright cyan that reads as a glow.
// - Ribbonback Bream: a deep, disc-like body, gold with three red ribbons, a long
//   red back fin and a red tail.
// - Crowned Kingjaw: a heavy olive-bronze body, cream belly, a big eye, an
//   underslung lower jaw that juts past the snout, and a gold dorsal cut into
//   crown points.
// Built once at boot by fish_schools.ts (behind its compile gate).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TournamentSpeciesId } from '../sim/content/fishing_tournament';

/** A colour for a body vertex: u along the fish (0 tail, 1 nose), a the angle round the
 *  section (0 top, PI belly), y the height above the midline. */
type BodyPaint = (u: number, a: number, y: number) => number;

const LENGTH = 1;
const color = new THREE.Color();

/** Loft a fish body: `height(u)` and `width(u)` are half-sizes along u (0 tail to 1 nose),
 *  `rise(u)` lifts the section's centre (a hump, a sagging belly). */
function loftBody(
  height: (u: number) => number,
  width: (u: number) => number,
  rise: (u: number) => number,
  paint: BodyPaint,
  rings = 18,
  sides = 14,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const u = r / rings;
    const z = (u - 0.5) * LENGTH;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const y = Math.cos(a) * height(u) + rise(u);
      const x = Math.sin(a) * width(u);
      pos.push(x, y, z);
      color.setHex(paint(u, a <= Math.PI ? a : Math.PI * 2 - a, y));
      col.push(color.r, color.g, color.b);
    }
  }
  const row = sides + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * row + s;
      const b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g.toNonIndexed();
}

/** A flat fin from an outline in the y-z plane (z along the fish), both faces drawn,
 *  coloured by `paint(y, z)`. */
function fin(
  points: [number, number][],
  paint: (y: number, z: number) => number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const flat = new THREE.ShapeGeometry(shape);
  // ShapeGeometry lies in x-y; turn it into the y-z plane (its x becomes z).
  flat.rotateY(-Math.PI / 2);
  const back = flat.clone();
  back.scale(-1, 1, 1);
  const g = mergeGeometries([flat.toNonIndexed(), back.toNonIndexed()]);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    color.setHex(paint(p.getY(i), p.getZ(i)));
    col.set([color.r, color.g, color.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A pair of eyes: a white ball with a dark pupil each side. */
function eyes(z: number, y: number, x: number, r: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const ball = new THREE.SphereGeometry(r, 10, 8).toNonIndexed();
    ball.translate(s * x, y, z);
    const pupil = new THREE.SphereGeometry(r * 0.55, 8, 6).toNonIndexed();
    pupil.translate(s * (x + r * 0.55), y, z + r * 0.15);
    for (const [g, hex] of [
      [ball, 0xf4f0e0],
      [pupil, 0x111111],
    ] as const) {
      g.deleteAttribute('uv');
      g.deleteAttribute('normal');
      const n = g.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      color.setHex(hex);
      for (let i = 0; i < n; i++) col.set([color.r, color.g, color.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.push(g);
    }
  }
  return out;
}

/** 0 at both ends, 1 in the middle, peaking at `peak` (a body's side outline). */
const hump = (u: number, peak: number): number =>
  u < peak
    ? Math.sin((u / peak) * (Math.PI / 2))
    : Math.cos(((u - peak) / (1 - peak)) * (Math.PI / 2));

function darter(): THREE.BufferGeometry {
  const tail = -0.5;
  const body = loftBody(
    (u) => 0.012 + 0.1 * hump(u, 0.58) ** 0.8,
    (u) => 0.008 + 0.06 * hump(u, 0.55) ** 0.9,
    () => 0,
    (u, a, y) => {
      if (Math.abs(y) < 0.006 && u > 0.15 && u < 0.85) return 0x2a3a52; // lateral line
      return a < 1.0 ? 0x3f6a98 : a < 2.0 ? 0xc8d8e6 : 0xf2f6fa;
    },
  );
  const tailFin = fin(
    [
      [tail + 0.02, 0],
      [tail - 0.16, 0.13],
      [tail - 0.1, 0],
      [tail - 0.16, -0.13],
    ],
    (y) => (Math.abs(y) > 0.08 ? 0x7ff6ff : 0x9cc9e6),
  );
  const dorsal = fin(
    [
      [-0.05, 0.09],
      [0.08, 0.1],
      [0.0, 0.17],
    ],
    () => 0x5f86b8,
  );
  const belly = fin(
    [
      [-0.12, -0.07],
      [-0.02, -0.08],
      [-0.1, -0.13],
    ],
    () => 0xc8d8e6,
  );
  return mergeGeometries([body, tailFin, dorsal, belly, ...eyes(0.36, 0.025, 0.035, 0.016)]);
}

function bream(): THREE.BufferGeometry {
  const tail = -0.5;
  const ribbon = (u: number) => [0.3, 0.48, 0.66].some((c) => Math.abs(u - c) < 0.045);
  const body = loftBody(
    (u) => 0.02 + 0.3 * hump(u, 0.5) ** 0.7,
    (u) => 0.01 + 0.07 * hump(u, 0.5) ** 0.8,
    (u) => 0.03 * hump(u, 0.45),
    (u, a) => {
      if (a > 2.3) return 0xf2d9a0;
      return ribbon(u) ? 0xc8382a : a < 0.7 ? 0xc8902a : 0xe8a83a;
    },
  );
  const tailFin = fin(
    [
      [tail + 0.03, 0.02],
      [tail - 0.14, 0.2],
      [tail - 0.08, 0.02],
      [tail - 0.14, -0.16],
    ],
    () => 0xc8382a,
  );
  // A long back fin from the shoulder to the tail root.
  const dorsal = fin(
    [
      [0.12, 0.3],
      [-0.36, 0.12],
      [-0.3, 0.24],
      [-0.05, 0.38],
    ],
    () => 0xb02a20,
  );
  const anal = fin(
    [
      [-0.05, -0.25],
      [-0.36, -0.08],
      [-0.3, -0.18],
    ],
    () => 0xb02a20,
  );
  return mergeGeometries([body, tailFin, dorsal, anal, ...eyes(0.32, 0.08, 0.04, 0.022)]);
}

function kingjaw(): THREE.BufferGeometry {
  const tail = -0.5;
  const body = loftBody(
    (u) => 0.03 + 0.18 * hump(u, 0.55) ** 0.65,
    (u) => 0.02 + 0.11 * hump(u, 0.5) ** 0.7,
    (u) => -0.02 * hump(u, 0.7),
    (u, a) => (a < 0.9 ? 0x4a4a22 : a < 1.9 ? 0x8a7a3c : 0xcdbb7a),
  );
  // The underslung jaw: a wedge jutting below and past the snout.
  const jaw = new THREE.BoxGeometry(0.1, 0.04, 0.12).toNonIndexed();
  jaw.translate(0, -0.075, 0.46);
  jaw.deleteAttribute('uv');
  jaw.deleteAttribute('normal');
  {
    const n = jaw.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    color.setHex(0x6b5a2a);
    for (let i = 0; i < n; i++) col.set([color.r, color.g, color.b], i * 3);
    jaw.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const tailFin = fin(
    [
      [tail + 0.04, 0],
      [tail - 0.17, 0.18],
      [tail - 0.11, 0],
      [tail - 0.17, -0.16],
    ],
    () => 0x6a6232,
  );
  // The crown: a gold dorsal cut into five points, the middle tallest.
  const crownPts: [number, number][] = [[0.2, 0.17]];
  for (let i = 0; i < 5; i++) {
    const z = 0.16 - i * 0.075;
    crownPts.push([z, 0.27 + (i === 2 ? 0.07 : i % 2 === 0 ? 0.035 : 0.05)]);
    crownPts.push([z - 0.037, 0.21]);
  }
  crownPts.push([-0.25, 0.14]);
  const crown = fin(crownPts, (y) => (y > 0.25 ? 0xffd84a : 0xe0a82a));
  const pectoral = fin(
    [
      [0.18, -0.08],
      [0.05, -0.14],
      [0.1, -0.2],
    ],
    () => 0x8a7a3c,
  );
  return mergeGeometries([body, jaw, tailFin, crown, pectoral, ...eyes(0.34, 0.05, 0.075, 0.03)]);
}

/** The Blender-built fish (scripts/fishing_tournament/blender/tournament_fish.py): one
 *  vertex-coloured mesh per species, named by its id. The code-built models above draw
 *  until it loads. */
export const TOURNAMENT_FISH_URL = 'models/creatures/tournament_fish.glb';

/** One species' geometry out of the loaded file, its colours as plain RGB (the same
 *  attribute layout as the code-built model, so swapping it in links no new program).
 *  Null when the file lacks it. */
export function tournamentFishFromScene(
  scene: THREE.Object3D,
  id: TournamentSpeciesId,
): THREE.BufferGeometry | null {
  const mesh = scene.getObjectByName(id) as THREE.Mesh | undefined;
  if (!mesh?.isMesh) return null;
  mesh.updateWorldMatrix(true, false);
  const geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);
  const col = geo.getAttribute('color');
  if (col && col.itemSize !== 3) {
    const rgb = new Float32Array(col.count * 3);
    for (let i = 0; i < col.count; i++) {
      rgb[i * 3] = col.getX(i);
      rgb[i * 3 + 1] = col.getY(i);
      rgb[i * 3 + 2] = col.getZ(i);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  }
  for (const name of Object.keys(geo.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'color') geo.deleteAttribute(name);
  }
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  return geo;
}

/** The model of one tournament fish. Built fresh each call (the caller keeps it). */
export function tournamentFishGeometry(id: TournamentSpeciesId): THREE.BufferGeometry {
  const geo =
    id === 'spritefin_darter' ? darter() : id === 'ribbonback_bream' ? bream() : kingjaw();
  geo.computeVertexNormals();
  return geo;
}

/** How large each species leaps, against the school fish's 1.15. */
export const TOURNAMENT_FISH_SCALE: Readonly<Record<TournamentSpeciesId, number>> = Object.freeze({
  spritefin_darter: 0.85,
  ribbonback_bream: 1.25,
  crowned_kingjaw: 1.75,
});
