// The three choppable trees' STAND-INS, built from code: what the trees draw until the
// Blender-built kit lands (wood_tree_assets.ts), or if it never does, so a tree is never
// invisible. One vertex-colored mesh each.
//   1 Ironbark:  squat, iron-grey plated trunk, heavy round crowns
//   2 Ashwood:   slender pale double stem with dark rings, upright golden leaf spires
//   3 Elderwood: a twisted violet trunk, drooping teal crowns, bright knots of sap
// Each trunk carries a fresh axe notch, the mark that says "this one can be felled".
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WoodTier } from '../sim/content/wood_sites';

type V3 = readonly [number, number, number];

/** Deterministic wobble in [-1, 1]; never Math.random, so every client agrees. */
function wobble(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

function paint(
  geo: THREE.BufferGeometry,
  low: number,
  high: number,
  grain = 0.06,
): THREE.BufferGeometry {
  const out = geo.index ? geo.toNonIndexed() : geo;
  out.deleteAttribute('uv');
  out.computeVertexNormals();
  out.computeBoundingBox();
  const box = out.boundingBox as THREE.Box3;
  const pos = out.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);
  const c = new THREE.Color();
  const span = Math.max(1e-4, box.max.y - box.min.y);
  for (let i = 0; i < pos.count; i += 3) {
    // One tone per face, shaded by its height: the flat, carved look of the kit trees.
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    c.lerpColors(a, b, (y - box.min.y) / span);
    c.multiplyScalar(1 + wobble(i * 0.37 + y * 13) * grain);
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return out;
}

/** A tapered limb through the given points; `r` is the radius at each of them. */
function limb(points: readonly V3[], r: readonly number[], sides: number, ridge = 0) {
  const rings = points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dir = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize(),
    );
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2 + i * 0.18;
      const rr = r[i] * (1 + (k % 2 === 0 ? ridge : -ridge));
      return new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr)
        .applyQuaternion(q)
        .add(new THREE.Vector3(...p));
    });
  });
  const verts: number[] = [];
  const tri = (...vs: THREE.Vector3[]) => {
    for (const v of vs) verts.push(v.x, v.y, v.z);
  };
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides;
      tri(rings[i][k], rings[i + 1][k], rings[i][n]);
      tri(rings[i][n], rings[i + 1][k], rings[i + 1][n]);
    }
  const top = rings[rings.length - 1];
  for (let k = 1; k + 1 < sides; k++) tri(top[0], top[k + 1], top[k]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

/** A lumpy leaf crown. */
function crown(at: V3, size: V3, seed: number, detail = 1): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = Math.round(v.x * 50) + Math.round(v.y * 50) * 7 + Math.round(v.z * 50) * 13;
    v.multiplyScalar(1 + wobble(key + seed) * 0.16);
    pos.setXYZ(i, v.x * size[0] + at[0], v.y * size[1] + at[1], v.z * size[2] + at[2]);
  }
  return geo;
}

function blob(at: V3, r: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  return new THREE.IcosahedronGeometry(r, 0).scale(sx, sy, sz).translate(...at);
}

/** The axe notch: a pale wedge bitten into the trunk at chest height, facing +z. */
function notch(x: number, y: number, z: number, w: number, color: number): THREE.BufferGeometry[] {
  const wedge = new THREE.CylinderGeometry(w * 0.62, w * 0.62, 0.05, 6).scale(1.15, 1, 0.5);
  return [
    paint(
      wedge
        .clone()
        .rotateX(0.55)
        .translate(x, y + 0.075, z),
      color,
      color,
    ),
    paint(wedge.rotateX(-0.4).translate(x, y - 0.045, z), color, color),
  ];
}

function roots(n: number, r: number, reach: number, turn: number): THREE.BufferGeometry[] {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2 + turn;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const l = reach * (1 + wobble(k + turn * 9) * 0.2);
    return limb(
      [
        [c * r * 0.4, 0.42, s * r * 0.4],
        [c * (r + l * 0.35), 0.15, s * (r + l * 0.35)],
        [c * (r + l), -0.14, s * (r + l)],
      ],
      [r * 0.55, r * 0.42, 0.04],
      5,
    );
  });
}

function ironbark(): THREE.BufferGeometry {
  const bark = (g: THREE.BufferGeometry) => paint(g, 0x3d342c, 0x7a6f62, 0.14);
  const parts = roots(6, 0.36, 0.5, 0.3).map(bark);
  parts.push(
    bark(
      limb(
        [
          [0, -0.2, 0],
          [0.02, 0.35, 0],
          [-0.03, 0.9, 0.02],
          [0.03, 1.4, 0],
        ],
        [0.5, 0.36, 0.31, 0.34],
        10,
        0.11,
      ),
    ),
  );
  // Bark plates: riveted slabs standing proud of the trunk.
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + 0.7;
    const y = 0.35 + (k % 5) * 0.21;
    if (Math.sin(a) > 0.75 && y > 0.6) continue; // the notch's face stays open
    const plate = new THREE.BoxGeometry(0.2, 0.3, 0.07);
    plate
      .rotateX(-0.1)
      .translate(0, y, 0.33)
      .rotateY(Math.PI / 2 - a);
    parts.push(paint(plate, 0x554a3f, 0x9a8d7c, 0.1));
  }
  for (const [p, r] of [
    [[0.74, 1.85, 0.16], 0.19],
    [[-0.7, 2.05, 0.2], 0.19],
    [[0.1, 1.95, -0.72], 0.17],
    [[0.02, 2.45, 0.06], 0.2],
  ] as [V3, number][]) {
    parts.push(
      bark(
        limb(
          [[0, 1.2, 0], [p[0] * 0.5, 1.2 + (p[1] - 1.2) * 0.55, p[2] * 0.5], p],
          [r * 1.25, r, r * 0.55],
          6,
          0.08,
        ),
      ),
    );
  }
  const leaf = (g: THREE.BufferGeometry) => paint(g, 0x24402c, 0x6f9a4c, 0.2);
  // Separate heavy clumps with sky between them, so it reads as a tree and not a cap.
  parts.push(
    leaf(crown([0.82, 2.0, 0.18], [0.44, 0.34, 0.42], 3)),
    leaf(crown([-0.78, 2.2, 0.22], [0.46, 0.36, 0.42], 11)),
    leaf(crown([0.1, 2.1, -0.82], [0.44, 0.34, 0.42], 23)),
    leaf(crown([0.04, 2.66, 0.06], [0.54, 0.42, 0.5], 37)),
    leaf(crown([0.36, 2.42, -0.28], [0.3, 0.24, 0.28], 51)),
    ...notch(0, 0.98, 0.3, 0.26, 0xd9a765),
  );
  return mergeGeometries(parts);
}

function ashwood(): THREE.BufferGeometry {
  const bark = (g: THREE.BufferGeometry) => paint(g, 0xb7ad98, 0xece5d4, 0.07);
  const stem = (pts: V3[], r: number[]) => {
    const out = [bark(limb(pts, r, 8))];
    // Dark rings, the mark of the ash.
    for (let i = 0; i + 1 < pts.length; i++)
      for (const t of [0.35, 0.8]) {
        const p = pts[i].map((v, k) => v + (pts[i + 1][k] - v) * t);
        const rr = (r[i] + (r[i + 1] - r[i]) * t) * 1.05;
        const band = new THREE.CylinderGeometry(rr, rr * 1.02, 0.045, 8, 1, true, t * 9, 4.4);
        out.push(paint(band.translate(p[0], p[1], p[2]), 0x3d3630, 0x4a423a, 0.05));
      }
    return out;
  };
  const parts = roots(5, 0.2, 0.36, 0.9).map(bark);
  parts.push(
    ...stem(
      [
        [0, -0.15, 0],
        [0.02, 0.5, 0.02],
        [0.12, 1.1, 0],
        [0.1, 1.7, -0.06],
        [0.22, 2.3, -0.04],
      ],
      [0.26, 0.19, 0.17, 0.13, 0.05],
    ),
    ...stem(
      [
        [-0.08, 0.35, 0],
        [-0.26, 0.9, -0.08],
        [-0.36, 1.5, -0.04],
        [-0.32, 2.0, 0.04],
      ],
      [0.15, 0.13, 0.1, 0.04],
    ),
  );
  const leaf = (g: THREE.BufferGeometry) => paint(g, 0xb4731c, 0xf4cf52, 0.14);
  // Upright flame-shaped spires of leaf, unlike anything round beside them.
  for (const [at, size, seed] of [
    [[0.24, 2.25, -0.05], [0.4, 0.78, 0.4], 5],
    [[-0.34, 1.98, 0.04], [0.34, 0.66, 0.34], 15],
    [[0.52, 1.82, 0.16], [0.26, 0.48, 0.26], 25],
    [[-0.02, 1.86, -0.38], [0.28, 0.52, 0.28], 35],
    [[-0.62, 1.6, -0.16], [0.22, 0.4, 0.22], 45],
  ] as [V3, V3, number][]) {
    const spire = crown(at, size, seed);
    const pos = spire.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) - at[1]) / size[1];
      const k = t > 0 ? 1 - t * 0.55 : 1;
      pos.setX(i, at[0] + (pos.getX(i) - at[0]) * k);
      pos.setZ(i, at[2] + (pos.getZ(i) - at[2]) * k);
    }
    parts.push(leaf(spire));
  }
  for (const [from, to] of [
    [
      [0.11, 1.35, 0],
      [0.5, 1.72, 0.14],
    ],
    [
      [0.06, 1.3, -0.04],
      [-0.02, 1.7, -0.34],
    ],
    [
      [-0.32, 1.2, -0.06],
      [-0.6, 1.5, -0.15],
    ],
  ] as [V3, V3][])
    parts.push(bark(limb([from, to], [0.06, 0.025], 5)));
  parts.push(...notch(0.09, 0.95, 0.13, 0.17, 0xf7dfa8));
  return mergeGeometries(parts);
}

function elderwood(): THREE.BufferGeometry {
  const bark = (g: THREE.BufferGeometry) => paint(g, 0x2b1a33, 0x6b4a78, 0.16);
  const parts = roots(7, 0.32, 0.62, 0.1).map(bark);
  // Two trunks wound round each other.
  for (const phase of [0, Math.PI]) {
    const pts: V3[] = [];
    const r: number[] = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      const a = phase + t * 4.4;
      const w = 0.17 - t * 0.05;
      pts.push([Math.cos(a) * w, -0.15 + t * 2.05, Math.sin(a) * w]);
      r.push(0.3 - t * 0.15);
    }
    parts.push(bark(limb(pts, r, 7, 0.06)));
  }
  const arms: [V3, V3, V3][] = [
    [
      [0.1, 1.6, 0],
      [0.55, 2.05, 0.15],
      [0.95, 2.0, 0.3],
    ],
    [
      [-0.1, 1.6, 0],
      [-0.5, 2.15, -0.1],
      [-0.92, 2.1, 0.12],
    ],
    [
      [0, 1.7, -0.1],
      [0.1, 2.25, -0.45],
      [-0.05, 2.2, -0.88],
    ],
    [
      [0, 1.75, 0.05],
      [-0.06, 2.35, 0.2],
      [0.05, 2.6, 0.1],
    ],
  ];
  for (const a of arms) parts.push(bark(limb(a, [0.16, 0.11, 0.05], 6, 0.05)));
  const leaf = (g: THREE.BufferGeometry) => paint(g, 0x0f4a55, 0x3fb8a2, 0.16);
  parts.push(
    leaf(crown([0.88, 2.1, 0.28], [0.52, 0.34, 0.48], 7)),
    leaf(crown([-0.86, 2.2, 0.1], [0.5, 0.36, 0.5], 17)),
    leaf(crown([-0.04, 2.3, -0.8], [0.54, 0.36, 0.46], 27)),
    leaf(crown([0.04, 2.68, 0.1], [0.62, 0.4, 0.56], 47)),
  );
  // Leaf curtains hanging from every crown.
  for (let k = 0; k < 11; k++) {
    const a = k * 2.399;
    const d = 0.62 + (k % 3) * 0.22;
    const len = 0.5 + ((k * 7) % 5) * 0.07;
    const drop = new THREE.ConeGeometry(0.11, len, 5).rotateX(Math.PI);
    drop.translate(Math.cos(a) * d, 2.02 - len * 0.35, Math.sin(a) * d * 0.95 - 0.05);
    if (Math.sin(a) < 0.7) parts.push(paint(drop, 0x1d6f70, 0x2f9a90, 0.12));
  }
  // Bright knots of sap winding up the trunk.
  for (const [x, y, z] of [
    [0.22, 0.62, 0.24],
    [-0.27, 0.95, 0.12],
    [0.24, 1.3, 0.12],
    [-0.1, 1.55, 0.24],
    [-0.1, 0.4, -0.36],
    [0.12, 1.15, -0.26],
  ] as V3[])
    parts.push(paint(blob([x, y, z], 0.075, 1, 1.4, 1), 0x6ff2d6, 0xc8fff0, 0.02));
  parts.push(...notch(0, 0.98, 0.24, 0.22, 0xe9b7d8));
  return mergeGeometries(parts);
}

export function buildWoodTreeGeometry(tier: WoodTier): THREE.BufferGeometry {
  return tier === 1 ? ironbark() : tier === 2 ? ashwood() : elderwood();
}

/** What is left when this player has felled the tree: its own roots and bark under a
 *  pale, ringed cut, so a spent tree is told from a standing one at any distance. */
export function buildWoodStumpGeometry(tier: WoodTier): THREE.BufferGeometry {
  const [low, high, cut, ring, r, n, reach] = (
    {
      1: [0x3d342c, 0x7a6f62, 0xd9a765, 0x8a5f33, 0.4, 6, 0.5],
      2: [0xb7ad98, 0xece5d4, 0xf7dfa8, 0xb98a4a, 0.24, 5, 0.36],
      3: [0x2b1a33, 0x6b4a78, 0xe9b7d8, 0x9a5f8d, 0.34, 7, 0.62],
    } as const
  )[tier];
  const parts = roots(n, r * 0.85, reach, 0.3).map((g) => paint(g, low, high, 0.14));
  parts.push(
    paint(
      limb(
        [
          [0, -0.2, 0],
          [0, 0.18, 0],
          [0, 0.44, 0],
        ],
        [r * 1.35, r * 1.05, r],
        9,
        0.07,
      ),
      low,
      high,
      0.14,
    ),
    paint(new THREE.CylinderGeometry(r * 1.06, r * 1.08, 0.09, 9).translate(0, 0.44, 0), cut, cut),
    paint(
      new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.03, 9).translate(0, 0.475, 0),
      ring,
      ring,
    ),
    paint(new THREE.CylinderGeometry(r * 0.48, r * 0.48, 0.03, 9).translate(0, 0.49, 0), cut, cut),
    // The splinter the last chop left standing.
    paint(new THREE.ConeGeometry(r * 0.22, 0.26, 4).translate(r * 0.55, 0.56, -r * 0.35), cut, cut),
  );
  return mergeGeometries(parts);
}
