// Builds public/models/tools/sickle.glb: the herb sickle a herbalist holds while
// picking (src/render/tree_chopping.ts). Built from code to the weapon grip convention
// the pickaxe uses (handle on the origin, running up +y), vertex colored, no texture:
// a wrapped wooden grip, a brass ferrule and a crescent steel blade with a bright edge.
// Deterministic: rerunning writes the same bytes.
//   node scripts/herb/build_sickle_glb.mjs
import fs from 'node:fs';
import * as THREE from 'three';

const parts = [];

function painted(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  const col = typeof color === 'function' ? null : new THREE.Color(color);
  const p = g.getAttribute('position');
  for (let i = 0; i < n; i++) {
    const cc = col ?? color(p.getX(i), p.getY(i), p.getZ(i));
    c[i * 3] = cc.r;
    c[i * 3 + 1] = cc.g;
    c[i * 3 + 2] = cc.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// The grip: a wooden handle with three bands of leather wrap.
const grip = new THREE.CylinderGeometry(0.032, 0.036, 0.5, 10, 10);
grip.translate(0, 0.07, 0);
parts.push(
  painted(grip, (_x, y) => {
    const band = Math.floor((y + 0.18) / 0.05) % 2 === 0 && y < 0.24 && y > -0.12;
    return new THREE.Color(band ? 0x5a3a22 : 0x8a5a32);
  }),
);
const knob = new THREE.SphereGeometry(0.042, 10, 6);
knob.scale(1, 0.7, 1);
knob.translate(0, -0.18, 0);
parts.push(painted(knob, 0x6a4428));
const ferrule = new THREE.CylinderGeometry(0.04, 0.04, 0.05, 10, 1);
ferrule.translate(0, 0.335, 0);
parts.push(painted(ferrule, 0xb08a3a));

// The blade: a crescent in the x-y plane, rising from the ferrule and curling forward
// to a point. Built as a thin slab so it has an edge to catch the light.
const SEG = 24;
const center = new THREE.Vector2(0.2, 0.4);
const R = 0.23;
const from = Math.PI * 1.02;
const to = -Math.PI * 0.12;
const thick = 0.008;
const pos = [];
const cols = [];
const steel = new THREE.Color(0x8e98a4);
const dark = new THREE.Color(0x5a626c);
const edge = new THREE.Color(0xe8eef4);
const ring = [];
for (let i = 0; i <= SEG; i++) {
  const t = i / SEG;
  const a = from + (to - from) * t;
  const w = 0.075 * (1 - t) ** 0.8 + 0.004;
  const out = new THREE.Vector2(Math.cos(a), Math.sin(a));
  const spine = center.clone().addScaledVector(out, R + w * 0.5);
  const cut = center.clone().addScaledVector(out, R - w * 0.5);
  ring.push({ spine, cut, t });
}
const quad = (a, b, c, d, ca, cb, cc, cd) => {
  pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  cols.push(ca, cb, cc, ca, cc, cd);
};
for (let i = 0; i < SEG; i++) {
  const [p, q] = [ring[i], ring[i + 1]];
  for (const z of [thick, -thick]) {
    const s = z > 0 ? 1 : -1;
    const A = [p.spine.x, p.spine.y, z];
    const B = [q.spine.x, q.spine.y, z];
    const C = [q.cut.x, q.cut.y, z * 0.2];
    const D = [p.cut.x, p.cut.y, z * 0.2];
    if (s > 0) quad(A, D, C, B, dark, edge, edge, dark);
    else quad(A, B, C, D, dark, dark, edge, edge);
  }
  // The spine's back face.
  quad(
    [p.spine.x, p.spine.y, -thick],
    [p.spine.x, p.spine.y, thick],
    [q.spine.x, q.spine.y, thick],
    [q.spine.x, q.spine.y, -thick],
    steel,
    steel,
    steel,
    steel,
  );
}
const blade = new THREE.BufferGeometry();
blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
blade.setAttribute(
  'color',
  new THREE.Float32BufferAttribute(
    cols.flatMap((c) => [c.r, c.g, c.b]),
    3,
  ),
);
// Sit the blade's root on the ferrule.
blade.translate(0.02, -0.04, 0);
parts.push(blade);

// Merge by hand: positions, normals, colors.
const P = [];
const C = [];
for (const g of parts) {
  const p = g.getAttribute('position');
  const c = g.getAttribute('color');
  for (let i = 0; i < p.count; i++) {
    P.push(p.getX(i), p.getY(i), p.getZ(i));
    C.push(c.getX(i), c.getY(i), c.getZ(i));
  }
}
const merged = new THREE.BufferGeometry();
merged.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
merged.computeVertexNormals();
const N = merged.getAttribute('normal').array;
const pa = new Float32Array(P);
const na = new Float32Array(N);
const ca = new Float32Array(C);
const count = pa.length / 3;
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < count; i++)
  for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k], pa[i * 3 + k]);
    max[k] = Math.max(max[k], pa[i * 3 + k]);
  }
const bin = Buffer.concat([Buffer.from(pa.buffer), Buffer.from(na.buffer), Buffer.from(ca.buffer)]);
const L = pa.byteLength;
const gltf = {
  asset: { version: '2.0', generator: 'scripts/herb/build_sickle_glb.mjs' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ name: 'sickle', mesh: 0 }],
  meshes: [
    {
      name: 'sickle',
      primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, material: 0 }],
    },
  ],
  materials: [
    {
      name: 'sickle',
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0,
        roughnessFactor: 0.55,
      },
    },
  ],
  buffers: [{ byteLength: bin.length }],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: L, target: 34962 },
    { buffer: 0, byteOffset: L, byteLength: L, target: 34962 },
    { buffer: 0, byteOffset: L * 2, byteLength: L, target: 34962 },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count, type: 'VEC3', min, max },
    { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
    { bufferView: 2, componentType: 5126, count, type: 'VEC3' },
  ],
};
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const body = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + json.length + 8 + body.length, 8);
const chunk = (buf, type) => {
  const h = Buffer.alloc(8);
  h.writeUInt32LE(buf.length, 0);
  h.writeUInt32LE(type, 4);
  return Buffer.concat([h, buf]);
};
fs.writeFileSync(
  'public/models/tools/sickle.glb',
  Buffer.concat([header, chunk(json, 0x4e4f534a), chunk(body, 0x004e4942)]),
);
console.log('sickle.glb', count / 3, 'triangles', 'y', min[1].toFixed(2), max[1].toFixed(2));
