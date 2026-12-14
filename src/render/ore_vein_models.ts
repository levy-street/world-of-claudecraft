// The veins' procedural STAND-INS: what stands until the Blender-built kit
// (ore_vein_kit.ts, public/models/resources/ore_veins.glb) lands, or if it fails. Built
// from code: no file to download, one vertex-colored
// mesh each. A vein is a faceted boulder about two and a half yards across (nearly
// three times the old ore node), banded with what it holds so it reads from afar:
//   1 Copper:  copper-brown stone, bright copper bands, copper nuggets and a little
//              green patina, the whole rock copper like the ore in the bag
//   2 Iron:    rust-stained tan stone, dark silvery bands and steel-grey shards
//   3 Osmium:  near-black stone with violet-blue bands and crystal spires, the
//              colors of the ore in the bag (public/ui/items/thorium_ore.webp)
// The rubble is what a player who mined the vein sees in its place: a low scatter of
// the same stone with a few chips of the ore, plainly spent at any distance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { OreTier } from '../sim/content/ore_sites';

/** The stand-in's detail: light, since it only stands until the kit lands. */
interface OreVeinDetail {
  readonly subdivision: number;
  readonly hairlines: number;
  readonly crystalShare: number;
  readonly flecks: number;
  readonly pebbles: number;
}
const STANDARD: OreVeinDetail = {
  subdivision: 5,
  hairlines: 0,
  crystalShare: 0.75,
  flecks: 0,
  pebbles: 0,
};
const STANDARD_GLINTS = 8;

/** The kit's two material groups (ore_vein_kit.ts): the stand-in is all stone. */
function stoneGroups(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const count = geo.getAttribute('position').count;
  geo.clearGroups();
  geo.addGroup(0, count, 0);
  geo.addGroup(count, 0, 1);
  return geo;
}

interface VeinLook {
  /** Stone, dark at the foot to light at the crown. */
  low: number;
  high: number;
  /** A band's edge and its bright middle. */
  vein: number;
  shine: number;
  /** Stain around the bands (patina, rust), or -1 for none. */
  stain: number;
  /** Half the width of a band, in boulder units. */
  width: number;
  /** The glints that twinkle on the bands (render/wood_trees.ts). */
  glint: number;
  /** The bands: a plane normal (unnormalized) and its offset through the boulder. */
  bands: readonly (readonly [number, number, number, number])[];
  /** What juts from the bands. */
  crystal: 'nugget' | 'shard' | 'spire';
  crystals: number;
}

const LOOKS: Readonly<Record<OreTier, VeinLook>> = {
  1: {
    low: 0x3e2418,
    high: 0x8c5434,
    vein: 0xc8622a,
    shine: 0xffc27c,
    stain: 0x4f9a7a,
    width: 0.13,
    glint: 0xffc890,
    bands: [
      [1, 0.45, 0.3, 0.12],
      [-0.4, 0.5, 1, -0.1],
      [0.7, 0.35, -0.9, 0.2],
      [0.1, 0.3, 0.9, 0.35],
    ],
    crystal: 'nugget',
    crystals: 11,
  },
  2: {
    low: 0x5c554b,
    high: 0x9d9384,
    vein: 0x24282e,
    shine: 0x9aa4b0,
    stain: 0x6e3c24,
    width: 0.12,
    glint: 0xe8f0ff,
    bands: [
      [1, 0.6, -0.2, 0.05],
      [0.3, 0.4, 1, 0.18],
      [-0.8, 0.5, 0.6, -0.15],
      [0.6, 0.5, 0.8, -0.3],
    ],
    crystal: 'shard',
    crystals: 8,
  },
  3: {
    low: 0x1d1c22,
    high: 0x46434f,
    vein: 0x3a2db0,
    shine: 0xa59cff,
    stain: -1,
    width: 0.12,
    glint: 0xc8c0ff,
    bands: [
      [1, 0.7, 0.2, 0.15],
      [0.2, 0.6, 1, -0.12],
      [-0.9, 0.6, 0.7, 0.05],
      [0.5, 0.6, -0.9, 0.28],
    ],
    crystal: 'spire',
    crystals: 10,
  },
};

/** The boulder at unit scale: half extents in yards. */
const HALF_X = 1.25;
const HALF_Y = 1.05;
const HALF_Z = 1.35;
/** How far the boulder's foot sits under the ground, so a slope never shows a gap. */
const BURY = 0.3;
/** How far a band stands proud of the stone at its middle (yards): a raised seam
 *  that catches the light. */
const RIDGE = 0.07;
/** Flat cuts across the boulder (a direction and how far out it cuts): the broken
 *  faces that make it read as split rock rather than a pebble. */
const CUTS: readonly (readonly [number, number, number, number])[] = [
  [0.2, 1, 0.1, 0.8],
  [1, 0.3, 0.2, 0.86],
  [-0.7, 0.6, 0.5, 0.82],
  [0.3, 0.4, -1, 0.88],
  [-0.6, 0.2, -0.8, 0.9],
];

/** Deterministic wobble in [-1, 1]; never Math.random, so every client agrees. */
function wobble(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** The boulder's radius along a unit direction: a few broad lumps and a fine grain,
 *  the same for every vertex that shares the direction. */
function lump(d: THREE.Vector3, seed: number): number {
  let r =
    1 +
    0.14 * Math.sin(3.1 * d.x + 1.7 * d.y + seed) +
    0.11 * Math.sin(2.3 * d.z + 4.1 * d.y + 1 + seed * 0.5) +
    0.06 * Math.sin(5.3 * d.x - 3.7 * d.z + seed * 0.3);
  // Each cut plane caps the radius along its side: a flat broken face.
  for (const [nx, ny, nz, at] of CUTS) {
    const len = Math.hypot(nx, ny, nz);
    const along = (d.x * nx + d.y * ny + d.z * nz) / len;
    if (along > 0.05) r = Math.min(r, (at + 0.04 * Math.sin(seed * 3 + nx)) / along);
  }
  return r;
}

function surfacePoint(d: THREE.Vector3, seed: number, out: THREE.Vector3): THREE.Vector3 {
  const r = lump(d, seed);
  out.set(d.x * r * HALF_X, d.y * r * HALF_Y, d.z * r * HALF_Z);
  // A flat-ish foot, so the boulder sits on the ground rather than balancing on it.
  if (out.y < -HALF_Y * 0.45) out.y = -HALF_Y * 0.45 + (out.y + HALF_Y * 0.45) * 0.25;
  return out;
}

/** Thin secondary veins (higher presets, ore_vein_detail_core.ts): planes spun off
 *  the main bands, a third as wide and not raised. */
function hairlineBands(look: VeinLook, count: number): VeinLook {
  const bands = Array.from({ length: count }, (_, k) => {
    const [nx, ny, nz] = look.bands[k % look.bands.length];
    return [
      nx + wobble(k * 3.7 + 1) * 0.9,
      ny + wobble(k * 5.1 + 2) * 0.6,
      nz + wobble(k * 7.3 + 3) * 0.9,
      wobble(k * 2.9 + 4) * 0.45,
    ] as const;
  });
  return { ...look, bands, width: look.width * 0.32 };
}

/** How far a point is from the nearest band, in band widths (under 1 is on a band). */
function veinDistance(look: VeinLook, p: THREE.Vector3): number {
  let best = Number.POSITIVE_INFINITY;
  for (const [nx, ny, nz, off] of look.bands) {
    const len = Math.hypot(nx, ny, nz);
    const warp = 0.07 * Math.sin(4.3 * p.x + 2.9 * p.z) + 0.05 * Math.sin(6.1 * p.z - 3.3 * p.x);
    const d = Math.abs((p.x * nx + p.y * ny + p.z * nz) / len - off * HALF_Y + warp);
    best = Math.min(best, d / look.width);
  }
  return best;
}

function colorFaces(
  geo: THREE.BufferGeometry,
  pick: (center: THREE.Vector3, i: number, out: THREE.Color) => void,
): THREE.BufferGeometry {
  const out = geo.index ? geo.toNonIndexed() : geo;
  out.deleteAttribute('uv');
  out.computeVertexNormals();
  const pos = out.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const center = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    center.set(
      (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
      (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
      (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3,
    );
    pick(center, i, c);
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return out;
}

/** One tone per face: stone shaded by height, a band's color where a band runs, a
 *  hairline's darker ore where one does, and the odd fleck of ore in the stone. */
function stoneColor(
  look: VeinLook,
  hair: VeinLook | null,
  flecks: number,
  p: THREE.Vector3,
  i: number,
  out: THREE.Color,
): void {
  const v = veinDistance(look, p);
  if (v < 1) {
    out.set(look.shine).lerp(new THREE.Color(look.vein), Math.min(1, v * 1.25));
    out.multiplyScalar(1 + wobble(i * 0.21) * 0.05);
    return;
  }
  if (hair && veinDistance(hair, p) < 1) {
    out.set(look.vein).lerp(new THREE.Color(look.shine), 0.3);
    return;
  }
  if (flecks > 0 && wobble(i * 0.71 + 3) > 1 - 2 * flecks) {
    out.set(look.vein).lerp(new THREE.Color(look.shine), 0.55);
    return;
  }
  const h = (p.y + HALF_Y) / (HALF_Y * 2);
  out.set(look.low).lerp(new THREE.Color(look.high), Math.max(0, Math.min(1, h)));
  // A few stained faces hug the bands: patina on copper, rust on iron.
  if (look.stain >= 0 && v < 1.7 && wobble(i * 0.13 + 7) > 0.5) {
    out.lerp(new THREE.Color(look.stain), 0.5);
  }
  out.multiplyScalar(1 + wobble(i * 0.37 + p.y * 13) * 0.09);
}

function boulder(tier: OreTier, detail: OreVeinDetail): THREE.BufferGeometry {
  const look = LOOKS[tier];
  const hair = detail.hairlines > 0 ? hairlineBands(look, detail.hairlines) : null;
  const seed = tier * 1.37;
  const geo = new THREE.IcosahedronGeometry(1, detail.subdivision);
  const pos = geo.getAttribute('position');
  const d = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    surfacePoint(d, seed, p);
    // The band stands out of the rock, highest along its middle.
    const v = veinDistance(look, p);
    if (v < 1 && p.y > -HALF_Y * 0.4) p.addScaledVector(d, RIDGE * (1 - v * v));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  return colorFaces(geo, (center, i, out) => stoneColor(look, hair, detail.flecks, center, i, out));
}

/** Points on the boulder's skin that lie on a band, spread around it, upper half. */
function bandSpots(tier: OreTier, count: number): { at: THREE.Vector3; up: THREE.Vector3 }[] {
  const look = LOOKS[tier];
  const seed = tier * 1.37;
  const out: { at: THREE.Vector3; up: THREE.Vector3 }[] = [];
  const n = 900;
  // More crystals sit closer together.
  const gap = count > 10 ? 0.42 : 0.55;
  for (let k = 0; k < n && out.length < count; k++) {
    // A golden-angle walk over the sphere, started at a tier-specific turn.
    const y = 1 - (k + 0.5) / (n / 2);
    if (y < -0.2) break;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = k * 2.399963 + tier;
    const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const at = surfacePoint(d, seed, new THREE.Vector3());
    if (veinDistance(look, at) > 0.6) continue;
    if (out.some((o) => o.at.distanceTo(at) < gap)) continue;
    out.push({
      at,
      up: d
        .clone()
        .lerp(new THREE.Vector3(0, 1, 0), 0.35)
        .normalize(),
    });
  }
  return out;
}

function crystal(look: VeinLook, k: number): THREE.BufferGeometry {
  const s = 1 + wobble(k * 3.1) * 0.25;
  if (look.crystal === 'nugget') {
    return new THREE.IcosahedronGeometry(0.13 * s, 0).scale(1.2, 0.8, 1);
  }
  if (look.crystal === 'shard') {
    return new THREE.OctahedronGeometry(0.12 * s, 0).scale(0.8, 2.1, 0.6).translate(0, 0.12, 0);
  }
  return new THREE.ConeGeometry(0.1 * s, 0.46 * s, 5).translate(0, 0.18 * s, 0);
}

function crystals(tier: OreTier, detail: OreVeinDetail): THREE.BufferGeometry[] {
  const look = LOOKS[tier];
  const q = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  return bandSpots(tier, Math.round(look.crystals * detail.crystalShare)).map(({ at, up }, k) => {
    const geo = crystal(look, k);
    geo.rotateY(wobble(k + 0.5) * Math.PI);
    q.setFromUnitVectors(yAxis, up);
    geo.applyQuaternion(q);
    // Seated a little into the stone, so it grows out of the band.
    geo.translate(at.x - up.x * 0.05, at.y - up.y * 0.05, at.z - up.z * 0.05);
    return colorFaces(geo, (center, i, out) => {
      out.set(look.vein).lerp(new THREE.Color(look.shine), 0.35 + 0.35 * ((i / 3) % 2));
    });
  });
}

/** Where a vein's glints sit, in its model space: on the bands, a little out from the
 *  raised seam so they are never buried in it. */
export function oreGlintSpots(tier: OreTier, count = STANDARD_GLINTS): readonly THREE.Vector3[] {
  const look = LOOKS[tier];
  const gap = count > 10 ? 0.5 : 0.65;
  const seed = tier * 1.37;
  const out: THREE.Vector3[] = [];
  const n = 1600;
  for (let k = 0; k < n && out.length < count; k++) {
    // The same golden-angle walk, over the upper part of the boulder only, where the
    // eye falls; every few steps around so the glints spread over all sides.
    const y = 1 - (k + 0.5) / (n / 1.6);
    if (y < -0.05) break;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = k * 2.399963 + tier * 0.7;
    const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const at = surfacePoint(d, seed, new THREE.Vector3());
    if (veinDistance(look, at) > 0.8) continue;
    if (out.some((o) => o.distanceTo(at) < gap)) continue;
    out.push(at.addScaledVector(d, RIDGE + 0.05));
  }
  return out.map((v) => v.add(new THREE.Vector3(0, HALF_Y * 0.45 - BURY, 0)));
}

/** The tint a vein's glints flash in. */
export function oreGlintColor(tier: OreTier): number {
  return LOOKS[tier].glint;
}

/** One glint: a thin four-pointed star with a short third arm, about half a yard
 *  across at full size, so it reads as a sparkle from any side. */
export function buildGlintGeometry(): THREE.BufferGeometry {
  const arm = (sx: number, sy: number, sz: number) =>
    new THREE.OctahedronGeometry(1, 0).scale(sx, sy, sz);
  const geo = mergeGeometries([
    arm(0.03, 0.26, 0.03),
    arm(0.22, 0.03, 0.03),
    arm(0.03, 0.03, 0.14),
  ]);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** A standing vein, foot buried BURY under y = 0, crown about 1.7 yards up. */
export function buildOreVeinGeometry(tier: OreTier): THREE.BufferGeometry {
  const detail = STANDARD;
  const merged = mergeGeometries([
    boulder(tier, detail),
    ...crystals(tier, detail),
    ...pebbles(tier, detail.pebbles),
  ]);
  merged.translate(0, HALF_Y * 0.45 - BURY, 0);
  merged.computeBoundingSphere();
  return stoneGroups(merged);
}

/** What is left when this player has mined the vein: a knee-high scatter of its stone
 *  with a few chips of its ore, so a spent vein is told from a standing one at any
 *  distance. */
/** Loose stones of the vein's own rock around its foot (higher presets), in the
 *  boulder's model space before the final lift; one in three shows the ore. */
function pebbles(tier: OreTier, count: number): THREE.BufferGeometry[] {
  const look = LOOKS[tier];
  return Array.from({ length: count }, (_, k) => {
    const a = k * 2.399963 + tier * 1.3;
    const reach = 1.35 + ((k * 5) % 7) * 0.08;
    const r = 0.07 + ((k * 3) % 4) * 0.025;
    const geo = new THREE.IcosahedronGeometry(r, 0).scale(1.2, 0.65, 1);
    geo.rotateY(wobble(k * 4.1) * Math.PI);
    // The final lift (HALF_Y * 0.45 - BURY) lands this on the ground.
    geo.translate(
      Math.cos(a) * reach * HALF_X * 0.8,
      -HALF_Y * 0.45 + BURY + r * 0.3,
      Math.sin(a) * reach * HALF_Z * 0.8,
    );
    const chip = k % 3 === 0;
    return colorFaces(geo, (_center, i, out) => {
      if (chip) {
        out.set(look.vein).lerp(new THREE.Color(look.shine), 0.4);
        return;
      }
      out.set(look.low).lerp(new THREE.Color(look.high), 0.45);
      out.multiplyScalar(1 + wobble(i * 0.31 + k) * 0.1);
    });
  });
}

export function buildOreRubbleGeometry(tier: OreTier): THREE.BufferGeometry {
  const detail = STANDARD;
  const look = LOOKS[tier];
  // The broken foot of the boulder: its own banded stone, cut down to a low slab
  // with a rough top, so the rubble plainly stands where the vein stood.
  const foot = boulder(tier, detail);
  const fp = foot.getAttribute('position');
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i);
    const z = fp.getZ(i);
    // About a foot above the ground, broken unevenly.
    const top =
      -HALF_Y * 0.45 + BURY + 0.3 + 0.1 * wobble(Math.round(x * 9) * 31 + Math.round(z * 9));
    fp.setXYZ(i, x * 0.92, Math.min(fp.getY(i), top), z * 0.92);
  }
  foot.computeVertexNormals();
  foot.translate(0, HALF_Y * 0.45 - BURY, 0);
  const parts: THREE.BufferGeometry[] = [foot];
  // A heap of broken chunks on and around it, some showing the ore.
  const count = 16;
  for (let k = 0; k < count; k++) {
    const a = k * 2.399963 + tier;
    const reach = 0.25 + ((k * 7) % 9) * 0.11;
    const r = 0.13 + ((k * 5) % 6) * 0.045;
    const geo = new THREE.IcosahedronGeometry(r, 0);
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const key = Math.round(v.x * 50) + Math.round(v.y * 50) * 7 + Math.round(v.z * 50) * 13;
      v.multiplyScalar(1 + wobble(key + k) * 0.3);
      pos.setXYZ(i, v.x * 1.15, Math.max(v.y * 0.7, -r * 0.35), v.z);
    }
    geo.rotateY(wobble(k * 5.3) * Math.PI);
    // Chunks near the middle lie on the slab; the rest spill onto the ground.
    const onSlab = reach < 0.75 ? 0.28 : 0;
    geo.translate(Math.cos(a) * reach, onSlab + r * 0.3, Math.sin(a) * reach);
    const chip = k % 3 === 1;
    parts.push(
      colorFaces(geo, (center, i, out) => {
        if (chip && (i / 3) % 2 === 0) {
          out.set(look.vein).lerp(new THREE.Color(look.shine), 0.45);
          return;
        }
        out.set(look.low).lerp(new THREE.Color(look.high), 0.3 + 0.2 * (k % 3));
        out.multiplyScalar(1 + wobble(i * 0.29 + k) * 0.1);
      }),
    );
  }
  const merged = mergeGeometries(parts);
  merged.computeBoundingSphere();
  return stoneGroups(merged);
}
