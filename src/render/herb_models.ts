// The three gatherable herbs, built from code: no file to download, one vertex-colored
// mesh each, drawn after their bag icons (public/ui/items/<herb>.webp) and the
// concept sheet the icons came from:
//   1 Sheenleaf: a rosette of broad silver leaves with pale ribs, three slender stems
//                topped with small white star flowers and a few pearly buds
//   2 Goldleaf:  a low clump of gold-green leaves under tall thin stems that carry
//                round, cupped, coin-like golden leaves and beads of golden seed
//   3 Sunpetal:  a low green leafy bush with tall stems of open blossoms, the petals
//                gold at the heart fading to red-orange tips, and a few buds
// Each grows from a dark mound of soil with a few pebbles, about waist high on a
// player, so a patch reads as a herb to pick rather than a tuft of the meadow.
// The picked patch is what a player who gathered it sees in its place: the mound,
// the cut stalks and a few flattened leaves, plainly spent at any distance.
//
// Built at a higher resolution than the scatter foliage (curved, many-segment leaves,
// round flowers), since a player kneels right beside one.
import * as THREE from 'three';
import type { HerbTier } from '../sim/content/herb_sites';

type V3 = readonly [number, number, number];

/** Deterministic wobble in [-1, 1]; never Math.random, so every client agrees. */
function wobble(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Stalks drawn thicker than life, so they read from across a meadow. */
const STEM_THICKEN = 1.7;
const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

/** Collects triangles with a color per corner. Thin parts (leaves, petals) are
 *  written twice, once per side, because the shared node material draws front faces
 *  only. */
class Mesh {
  readonly pos: number[] = [];
  readonly col: number[] = [];

  tri(a: V3, b: V3, c: V3, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, twoSided: boolean) {
    this.pos.push(...a, ...b, ...c);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    if (twoSided) {
      this.pos.push(...a, ...c, ...b);
      this.col.push(ca.r, ca.g, ca.b, cc.r, cc.g, cc.b, cb.r, cb.g, cb.b);
    }
  }

  /** A grid of points (rows by columns) stitched into quads. */
  sheet(points: V3[][], colors: THREE.Color[][], twoSided: boolean): void {
    for (let i = 0; i + 1 < points.length; i++)
      for (let j = 0; j + 1 < points[i].length; j++) {
        const [p00, p01, p10, p11] = [
          points[i][j],
          points[i][j + 1],
          points[i + 1][j],
          points[i + 1][j + 1],
        ];
        const [c00, c01, c10, c11] = [
          colors[i][j],
          colors[i][j + 1],
          colors[i + 1][j],
          colors[i + 1][j + 1],
        ];
        this.tri(p00, p10, p11, c00, c10, c11, twoSided);
        this.tri(p00, p11, p01, c00, c11, c01, twoSided);
      }
  }

  geometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

interface LeafShape {
  /** Where the leaf springs from. */
  at: V3;
  /** Heading round the stem and the angle it rises at (radians). */
  yaw: number;
  rise: number;
  /** How far the leaf bends back toward the ground from base to tip (radians). */
  droop: number;
  length: number;
  width: number;
  /** Where along the leaf it is widest (0 to 1). */
  widest: number;
  /** How far the edges lift above the rib, as a share of the width: a cupped leaf. */
  cup: number;
  base: number;
  tip: number;
  rib: number;
  segments?: number;
}

/** A curved, tapering leaf (or petal): a ribbon bent along its length, folded up a
 *  little either side of a paler rib. */
function leaf(m: Mesh, s: LeafShape): void {
  const segs = s.segments ?? 7;
  const across = 4;
  const side: V3 = [-Math.sin(s.yaw), 0, Math.cos(s.yaw)];
  const points: V3[][] = [];
  const colors: THREE.Color[][] = [];
  let [x, y, z] = s.at;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    if (i > 0) {
      const a = s.rise - s.droop * (t - 0.5 / segs);
      const step = s.length / segs;
      x += Math.cos(a) * Math.cos(s.yaw) * step;
      y += Math.sin(a) * step;
      z += Math.cos(a) * Math.sin(s.yaw) * step;
    }
    const w =
      s.width *
      (t <= s.widest
        ? Math.sin(((t / s.widest) * Math.PI) / 2) ** 0.7
        : Math.cos((((t - s.widest) / (1 - s.widest)) * Math.PI) / 2));
    const row: V3[] = [];
    const crow: THREE.Color[] = [];
    for (let k = 0; k <= across; k++) {
      const u = (k / across) * 2 - 1; // -1 edge, 0 rib, 1 edge
      const lift = Math.abs(u) ** 1.6 * s.cup * w;
      row.push([x + side[0] * u * w, y + lift, z + side[2] * u * w]);
      tmpA.set(s.base).lerp(tmpB.set(s.tip), t ** 0.9);
      const ribT = Math.max(0, 1 - Math.abs(u) * 3.2);
      const c = tmpA.clone().lerp(tmpB.set(s.rib), ribT * 0.75);
      c.multiplyScalar(1 + wobble(i * 3.1 + k * 7.7 + s.yaw * 13) * 0.04);
      crow.push(c);
    }
    points.push(row);
    colors.push(crow);
  }
  m.sheet(points, colors, true);
}

/** A thin round stalk through the points, `r` at the foot narrowing to 40% at the top. */
function stalk(m: Mesh, path: V3[], r: number, low: number, high: number, sides = 6): void {
  const rings: V3[][] = [];
  const colors: THREE.Color[][] = [];
  for (let i = 0; i < path.length; i++) {
    const t = i / (path.length - 1);
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(path.length - 1, i + 1)];
    const dir = new THREE.Vector3(
      next[0] - prev[0],
      next[1] - prev[1],
      next[2] - prev[2],
    ).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const rr = STEM_THICKEN * r * (1 - 0.6 * t);
    const ring: V3[] = [];
    const crow: THREE.Color[] = [];
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr).applyQuaternion(q);
      ring.push([path[i][0] + v.x, path[i][1] + v.y, path[i][2] + v.z]);
      crow.push(new THREE.Color(low).lerp(tmpB.set(high), t));
    }
    rings.push(ring);
    colors.push(crow);
  }
  m.sheet(rings, colors, false);
}

/** A curving stalk path from the foot to the top: it leans out along `yaw`. */
function stalkPath(at: V3, yaw: number, height: number, lean: number, bow: number, n = 8): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const out = lean * t + bow * Math.sin(t * Math.PI);
    return [at[0] + Math.cos(yaw) * out, at[1] + height * t, at[2] + Math.sin(yaw) * out] as V3;
  });
}

/** A rounded lump (bud, bead, flower heart): a squashed sphere colored from its
 *  foot to its crown. */
function bead(m: Mesh, at: V3, r: number, sy: number, low: number, high: number, detail = 1): void {
  const geo = new THREE.SphereGeometry(r, 8 * detail, 6 * detail);
  geo.scale(1, sy, 1);
  geo.translate(at[0], at[1], at[2]);
  const flat = geo.toNonIndexed();
  const p = flat.getAttribute('position');
  for (let i = 0; i < p.count; i += 3) {
    const pts: V3[] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3);
    const cs = pts.map((q) =>
      new THREE.Color(low).lerp(tmpB.set(high), (q[1] - at[1]) / (2 * r * sy) + 0.5),
    );
    m.tri(pts[0], pts[1], pts[2], cs[0], cs[1], cs[2], false);
  }
}

/** The dark mound the herb grows out of, with a few pebbles and blades of grass. */
function mound(m: Mesh, radius: number, seed: number, faded = false): void {
  const rings = 5;
  const sides = 20;
  const points: V3[][] = [];
  const colors: THREE.Color[][] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const row: V3[] = [];
    const crow: THREE.Color[] = [];
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const rr = radius * (1 - t) * (1 + wobble(seed + (k % sides) * 1.7) * 0.12 * (1 - t));
      const h = 0.11 * Math.sin((t * Math.PI) / 2) - 0.06;
      row.push([Math.cos(a) * rr, h, Math.sin(a) * rr]);
      const c = new THREE.Color(faded ? 0x3a2c22 : 0x2e231b).lerp(tmpB.set(0x4a3a2c), t * 0.6);
      c.multiplyScalar(1 + wobble(seed + i * 5.3 + k * 2.1) * 0.12);
      crow.push(c);
    }
    points.push(row);
    colors.push(crow);
  }
  m.sheet(points, colors, true);
  for (let k = 0; k < 7; k++) {
    const a = seed * 0.7 + k * 2.39;
    const d = radius * (0.55 + 0.4 * Math.abs(wobble(seed + k)));
    bead(
      m,
      [Math.cos(a) * d, 0.01, Math.sin(a) * d],
      0.035 + 0.02 * Math.abs(wobble(k * 9 + seed)),
      0.6,
      0x5c5a56,
      0x8e8a82,
    );
  }
  for (let k = 0; k < 9; k++) {
    const a = seed * 1.3 + k * GOLDEN * 3;
    const d = radius * (0.85 + 0.25 * Math.abs(wobble(seed * 3 + k)));
    leaf(m, {
      at: [Math.cos(a) * d, -0.02, Math.sin(a) * d],
      yaw: a + 0.4 * wobble(k + seed),
      rise: 1.25,
      droop: 0.5,
      length: 0.18 + 0.08 * Math.abs(wobble(k * 5 + seed)),
      width: 0.012,
      widest: 0.2,
      cup: 0,
      base: faded ? 0x5a5a32 : 0x3e6a2a,
      tip: faded ? 0x8a8448 : 0x7aa848,
      rib: faded ? 0x6a6a3a : 0x5a8a38,
      segments: 3,
    });
  }
}

/** A flower: rings of petals round a domed heart, facing along `up`. */
function blossom(
  m: Mesh,
  at: V3,
  facing: number,
  tilt: number,
  rings: readonly { count: number; length: number; width: number; rise: number }[],
  petal: { base: number; tip: number; rib: number; cup: number },
  heart: { r: number; low: number; high: number },
): void {
  // Petals are laid out as if the flower faced straight up, then the flower is tipped
  // toward `facing` by `tilt`.
  const tipped = new Mesh();
  rings.forEach((ring, ri) => {
    for (let k = 0; k < ring.count; k++) {
      const yaw = (k / ring.count) * Math.PI * 2 + ri * (Math.PI / ring.count);
      leaf(tipped, {
        at: [Math.cos(yaw) * heart.r * 0.5, 0, Math.sin(yaw) * heart.r * 0.5],
        yaw,
        rise: ring.rise,
        droop: 0.35,
        length: ring.length * (1 + wobble(k * 3.3 + ri) * 0.08),
        width: ring.width,
        widest: 0.6,
        cup: petal.cup,
        base: petal.base,
        tip: petal.tip,
        rib: petal.rib,
        segments: 5,
      });
    }
  });
  bead(tipped, [0, heart.r * 0.2, 0], heart.r, 0.6, heart.low, heart.high);
  const rot = new THREE.Matrix4()
    .makeRotationY(-facing)
    .multiply(new THREE.Matrix4().makeRotationZ(-tilt));
  const v = new THREE.Vector3();
  for (let i = 0; i < tipped.pos.length; i += 3) {
    v.set(tipped.pos[i], tipped.pos[i + 1], tipped.pos[i + 2]).applyMatrix4(rot);
    m.pos.push(v.x + at[0], v.y + at[1], v.z + at[2]);
  }
  m.col.push(...tipped.col);
}

/** A tilted, cupped disc on a short leaf stalk: one of Goldleaf's coin leaves. */
function coin(m: Mesh, at: V3, r: number, facing: number, tilt: number, seed: number): void {
  const sides = 14;
  const rings = 3;
  const rot = new THREE.Matrix4()
    .makeRotationY(-facing)
    .multiply(new THREE.Matrix4().makeRotationZ(-tilt));
  const v = new THREE.Vector3();
  const points: V3[][] = [];
  const colors: THREE.Color[][] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const row: V3[] = [];
    const crow: THREE.Color[] = [];
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const rr = r * t * (1 + (k === 0 || k === sides ? 0 : 0.04 * wobble(seed + k)));
      v.set(Math.cos(a) * rr, r * 0.28 * t * t, Math.sin(a) * rr).applyMatrix4(rot);
      row.push([v.x + at[0], v.y + at[1], v.z + at[2]]);
      // A bright face with a darker rim and a fine notch of a vein.
      const c = new THREE.Color(0xf2d468).lerp(tmpB.set(0xb88a26), t ** 2.2);
      if (k % 7 === 0 && t > 0) c.lerp(tmpB.set(0xd8b04a), 0.6);
      crow.push(c);
    }
    points.push(row);
    colors.push(crow);
  }
  m.sheet(points, colors, true);
}

function sheenleaf(): THREE.BufferGeometry {
  const m = new Mesh();
  mound(m, 0.62, 1);
  // The rosette: two rounds of broad, pointed silver leaves, the inner ones steeper.
  for (let k = 0; k < 16; k++) {
    const inner = k >= 9;
    const yaw = k * GOLDEN + 0.3;
    leaf(m, {
      at: [Math.cos(yaw) * 0.04, 0.03, Math.sin(yaw) * 0.04],
      yaw,
      rise: inner ? 1.15 + 0.15 * wobble(k) : 0.55 + 0.2 * wobble(k * 2),
      droop: inner ? 0.55 : 0.75,
      length: (inner ? 0.48 : 0.62) * (1 + 0.1 * wobble(k * 5)),
      width: inner ? 0.085 : 0.105,
      widest: 0.3,
      cup: 0.45,
      base: 0x6f8a82,
      tip: 0xf0f6f4,
      rib: 0xdbe8e4,
      segments: 8,
    });
  }
  // Three slender stems, each with a small white star flower and a pearly bud.
  const stems: readonly [number, number, number][] = [
    [0.2, 1.05, 0.14],
    [2.3, 0.92, 0.2],
    [4.3, 1.12, 0.12],
  ];
  stems.forEach(([yaw, h, lean], i) => {
    const path = stalkPath([0, 0.04, 0], yaw, h, lean, 0.03 * (i % 2 ? 1 : -1));
    stalk(m, path, 0.013, 0x3f5a44, 0x6c8a6a);
    const top = path[path.length - 1];
    blossom(
      m,
      top,
      yaw,
      0.35,
      [{ count: 5, length: 0.12, width: 0.056, rise: 0.25 }],
      { base: 0xe8eef0, tip: 0xffffff, rib: 0xf6fafa, cup: 0.25 },
      { r: 0.03, low: 0xc89a2a, high: 0xf2d060 },
    );
    const mid = path[Math.round(path.length * 0.6)];
    bead(
      m,
      [mid[0] + Math.cos(yaw + 1.6) * 0.07, mid[1] + 0.05, mid[2] + Math.sin(yaw + 1.6) * 0.07],
      0.036,
      1.6,
      0xd8e4e6,
      0xffffff,
    );
  });
  return m.geometry();
}

function goldleaf(): THREE.BufferGeometry {
  const m = new Mesh();
  mound(m, 0.64, 2);
  // The low clump of gold-green leaves.
  for (let k = 0; k < 14; k++) {
    const yaw = k * GOLDEN + 1.1;
    leaf(m, {
      at: [Math.cos(yaw) * 0.05, 0.03, Math.sin(yaw) * 0.05],
      yaw,
      rise: 0.7 + 0.25 * wobble(k * 3),
      droop: 0.7,
      length: 0.38 * (1 + 0.12 * wobble(k * 7)),
      width: 0.075,
      widest: 0.35,
      cup: 0.3,
      base: 0x6e7c2c,
      tip: 0xd8dc78,
      rib: 0xe8e49c,
      segments: 7,
    });
  }
  // Tall thin stems carrying the coin leaves; the two tallest end in golden seed.
  const stems: readonly [number, number, number][] = [
    [0.1, 1.28, 0.06],
    [1.9, 1.2, 0.08],
    [0.9, 0.86, 0.22],
    [2.8, 0.72, 0.3],
    [3.8, 0.94, 0.2],
    [4.8, 0.66, 0.32],
    [5.6, 0.82, 0.26],
  ];
  stems.forEach(([yaw, h, lean], i) => {
    const path = stalkPath([0, 0.04, 0], yaw, h, lean, 0.04 * wobble(i * 3));
    stalk(m, path, 0.012, 0x5a6a2a, 0x9a9a44);
    const top = path[path.length - 1];
    if (i < 2) {
      for (let b = 0; b < 6; b++) {
        const a = b * 2.1 + i;
        bead(
          m,
          [
            top[0] + Math.cos(a) * 0.035,
            top[1] + 0.02 + (b % 3) * 0.022,
            top[2] + Math.sin(a) * 0.035,
          ],
          0.034,
          1,
          0xc8962a,
          0xffe07a,
        );
      }
      // A coin leaf partway up the seed stalk.
      const mid = path[Math.round(path.length * 0.55)];
      coin(
        m,
        [mid[0] + Math.cos(yaw + 1.2) * 0.08, mid[1], mid[2] + Math.sin(yaw + 1.2) * 0.08],
        0.13,
        yaw + 1.2,
        0.5,
        i * 11,
      );
      return;
    }
    coin(
      m,
      [top[0], top[1] + 0.02, top[2]],
      0.15 + 0.03 * wobble(i * 5),
      yaw,
      0.45 + 0.15 * wobble(i),
      i * 7,
    );
  });
  return m.geometry();
}

function sunpetal(): THREE.BufferGeometry {
  const m = new Mesh();
  mound(m, 0.66, 3);
  // The low green bush of long, pointed leaves.
  for (let k = 0; k < 18; k++) {
    const yaw = k * GOLDEN + 0.6;
    leaf(m, {
      at: [Math.cos(yaw) * 0.05, 0.03, Math.sin(yaw) * 0.05],
      yaw,
      rise: 0.6 + 0.35 * Math.abs(wobble(k * 2)),
      droop: 0.8,
      length: 0.46 * (1 + 0.15 * wobble(k * 9)),
      width: 0.07,
      widest: 0.35,
      cup: 0.35,
      base: 0x2f6a32,
      tip: 0x86c860,
      rib: 0xb4e08a,
      segments: 7,
    });
  }
  // Tall stems of open blossoms, each with a pair of narrow leaves on the way up.
  const flowers: readonly [number, number, number, number][] = [
    [0.4, 1.3, 0.1, 1],
    [2.0, 1.12, 0.22, 0.95],
    [3.3, 1.2, 0.18, 1.05],
    [4.6, 0.95, 0.3, 0.85],
    [5.5, 1.05, 0.26, 0.9],
  ];
  flowers.forEach(([yaw, h, lean, size], i) => {
    const path = stalkPath([0, 0.04, 0], yaw, h, lean, 0.04 * wobble(i * 5));
    stalk(m, path, 0.015, 0x356a2e, 0x6aa048);
    for (const side of [-1, 1]) {
      const at = path[Math.round(path.length * (0.35 + 0.12 * (side + 1)))];
      leaf(m, {
        at,
        yaw: yaw + side * 1.5,
        rise: 0.55,
        droop: 0.9,
        length: 0.18,
        width: 0.035,
        widest: 0.4,
        cup: 0.3,
        base: 0x3a7a34,
        tip: 0x7cbc58,
        rib: 0xa6d880,
        segments: 4,
      });
    }
    blossom(
      m,
      path[path.length - 1],
      yaw,
      0.5 + 0.1 * wobble(i),
      [
        { count: 12, length: 0.17 * size, width: 0.05 * size, rise: 0.22 },
        { count: 10, length: 0.12 * size, width: 0.045 * size, rise: 0.55 },
      ],
      { base: 0xffd24a, tip: 0xe8441a, rib: 0xffb03a, cup: 0.3 },
      { r: 0.05 * size, low: 0x8a3a12, high: 0xd07018 },
    );
  });
  // A few closed buds.
  for (const [yaw, h] of [
    [1.2, 0.8],
    [2.6, 0.92],
    [5.0, 0.74],
  ] as const) {
    const path = stalkPath([0, 0.04, 0], yaw, h, 0.24, 0.03, 6);
    stalk(m, path, 0.01, 0x356a2e, 0x6aa048);
    const top = path[path.length - 1];
    bead(m, [top[0], top[1] + 0.04, top[2]], 0.04, 1.7, 0x5a8a32, 0xf08a2a);
  }
  return m.geometry();
}

/** The patch as its picker sees it afterwards: the mound, cut stalks and a few
 *  flattened leaves in the herb's own colors, faded. */
function picked(tier: HerbTier): THREE.BufferGeometry {
  const m = new Mesh();
  mound(m, 0.6, tier, true);
  const look = {
    1: { base: 0x6a7a72, tip: 0xb8c4c0, rib: 0xc8d2ce, stem: 0x4e5e50 },
    2: { base: 0x6a6a30, tip: 0xb0a85a, rib: 0xc4bc72, stem: 0x5e6030 },
    3: { base: 0x3e5a30, tip: 0x7a9a4e, rib: 0x96b46a, stem: 0x3e5a30 },
  }[tier];
  for (let k = 0; k < 6; k++) {
    const yaw = k * GOLDEN + tier;
    leaf(m, {
      at: [Math.cos(yaw) * 0.06, 0.03, Math.sin(yaw) * 0.06],
      yaw,
      rise: 0.45,
      droop: 0.9,
      length: 0.28 + 0.06 * wobble(k * 3 + tier),
      width: 0.06,
      widest: 0.35,
      cup: 0.15,
      base: look.base,
      tip: look.tip,
      rib: look.rib,
      segments: 4,
    });
  }
  for (let k = 0; k < 5; k++) {
    const yaw = k * 1.3 + tier;
    stalk(
      m,
      stalkPath(
        [Math.cos(yaw) * 0.05, 0.03, Math.sin(yaw) * 0.05],
        yaw,
        0.16 + 0.08 * Math.abs(wobble(k + tier)),
        0.03,
        0,
        2,
      ),
      0.014,
      look.stem,
      look.base,
      5,
    );
  }
  return m.geometry();
}

const BUILDERS: Readonly<Record<HerbTier, () => THREE.BufferGeometry>> = {
  1: sheenleaf,
  2: goldleaf,
  3: sunpetal,
};

export function buildHerbGeometry(tier: HerbTier): THREE.BufferGeometry {
  return BUILDERS[tier]();
}

export function buildHerbPickedGeometry(tier: HerbTier): THREE.BufferGeometry {
  return picked(tier);
}
