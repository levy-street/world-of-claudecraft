// Gives a one sided model a back wherever its back can be SEEN: the underside of a roof whose
// eave hangs past the wall, the inside of an open cart, the far side of a banner. Drawn one
// sided, those faces are simply not there from behind, so the sky shows through the roof.
//
//   node scripts/assets/seal/seal_backs.mjs public/models/biome/hex_windmill.glb [...] [--dry]
//
// Works on the shipped file in place and touches nothing but the geometry: textures, materials,
// nodes and every vertex already there stay as they are (a compressed texture is copied byte for
// byte). A face is sealed when, from a few points on it, at least a handful of directions on its
// BACK side leave the model without meeting anything and without going out through the ground
// it stands on. Cut out surfaces (leaves, ropes, glass) are left alone, two sided ones too.
// The added faces are the same face turned over, its vertex colour a little darker, as a shaded
// inside is.
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const DRY = process.argv.includes('--dry');
const files = process.argv.slice(2).filter((a) => a.endsWith('.glb'));
const SHADE = 0.8;
/** Directions tried per point, and how many must get out for the back to count as seen. */
const DIRECTIONS = 96;
const MIN_OUT = 3;
const MIN_SHARE = 0.015;

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const dirs = Array.from({ length: DIRECTIONS }, (_, i) => {
  const y = 1 - ((i + 0.5) / DIRECTIONS) * 2;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.399963229728653;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

function bvh(tri, n) {
  const order = Uint32Array.from({ length: n }, (_, i) => i);
  const c = new Float64Array(n * 3);
  for (let t = 0; t < n; t++)
    for (let a = 0; a < 3; a++)
      c[t * 3 + a] = (tri[t * 9 + a] + tri[t * 9 + 3 + a] + tri[t * 9 + 6 + a]) / 3;
  const nodes = [];
  const build = (from, to) => {
    const lo = [1e30, 1e30, 1e30];
    const hi = [-1e30, -1e30, -1e30];
    for (let i = from; i < to; i++)
      for (let k = 0; k < 9; k++) {
        const v = tri[order[i] * 9 + k];
        if (v < lo[k % 3]) lo[k % 3] = v;
        if (v > hi[k % 3]) hi[k % 3] = v;
      }
    const id = nodes.push({ lo, hi, from, to, left: -1, right: -1 }) - 1;
    if (to - from <= 4) return id;
    const ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    const ax = ext[0] > ext[1] ? (ext[0] > ext[2] ? 0 : 2) : ext[1] > ext[2] ? 1 : 2;
    const part = order.subarray(from, to);
    part.sort((p, q) => c[p * 3 + ax] - c[q * 3 + ax]);
    const mid = (from + to) >> 1;
    nodes[id].left = build(from, mid);
    nodes[id].right = build(mid, to);
    return id;
  };
  build(0, n);
  return { nodes, order };
}

function blocked(tree, tri, skip, o, d) {
  const stack = [0];
  const inv = [1 / (d[0] || 1e-12), 1 / (d[1] || 1e-12), 1 / (d[2] || 1e-12)];
  while (stack.length) {
    const node = tree.nodes[stack.pop()];
    let t0 = 0;
    let t1 = 1e30;
    for (let a = 0; a < 3 && t0 <= t1; a++) {
      let n0 = (node.lo[a] - o[a]) * inv[a];
      let n1 = (node.hi[a] - o[a]) * inv[a];
      if (n0 > n1) [n0, n1] = [n1, n0];
      if (n0 > t0) t0 = n0;
      if (n1 < t1) t1 = n1;
    }
    if (t0 > t1) continue;
    if (node.left >= 0) {
      stack.push(node.left, node.right);
      continue;
    }
    for (let i = node.from; i < node.to; i++) {
      const t = tree.order[i];
      if (t === skip) continue;
      const p = t * 9;
      const e1x = tri[p + 3] - tri[p],
        e1y = tri[p + 4] - tri[p + 1],
        e1z = tri[p + 5] - tri[p + 2];
      const e2x = tri[p + 6] - tri[p],
        e2y = tri[p + 7] - tri[p + 1],
        e2z = tri[p + 8] - tri[p + 2];
      const px = d[1] * e2z - d[2] * e2y,
        py = d[2] * e2x - d[0] * e2z,
        pz = d[0] * e2y - d[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-14) continue;
      const q = 1 / det;
      const sx = o[0] - tri[p],
        sy = o[1] - tri[p + 1],
        sz = o[2] - tri[p + 2];
      const u = (sx * px + sy * py + sz * pz) * q;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const qx = sy * e1z - sz * e1y,
        qy = sz * e1x - sx * e1z,
        qz = sx * e1y - sy * e1x;
      const v = (d[0] * qx + d[1] * qy + d[2] * qz) * q;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      if ((e2x * qx + e2y * qy + e2z * qz) * q > 1e-7) return true;
    }
  }
  return false;
}

/** How a ray that meets nothing leaves the model's box: out of its floor does not count. */
function leavesByFloor(o, d, lo, hi) {
  if (d[1] >= 0) return false;
  const floor = (lo[1] - o[1]) / d[1];
  for (const a of [0, 2]) {
    const side = d[a] > 0 ? (hi[a] - o[a]) / d[a] : d[a] < 0 ? (lo[a] - o[a]) / d[a] : Infinity;
    if (side < floor) return false;
  }
  return true;
}

for (const file of files) {
  const before = fs.statSync(file).size;
  const doc = await io.read(file);
  const faces = []; // { prim, i: [a, b, c], open }
  const flat = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const flip =
      m[0] * (m[5] * m[10] - m[6] * m[9]) -
        m[4] * (m[1] * m[10] - m[2] * m[9]) +
        m[8] * (m[1] * m[6] - m[2] * m[5]) <
      0;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (prim.getMode() !== 4 || !pos) continue;
      const mat = prim.getMaterial();
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : pos.getCount();
      const e = [];
      const at = (i) => {
        pos.getElement(i, e);
        return [
          m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12],
          m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13],
          m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14],
        ];
      };
      const solid = !mat || mat.getAlphaMode() === 'OPAQUE';
      for (let k = 0; k + 2 < n; k += 3) {
        const i = [0, 1, 2].map((j) => (idx ? idx.getScalar(k + j) : k + j));
        const p = i.map(at);
        flat.push(...p[0], ...(flip ? p[2] : p[1]), ...(flip ? p[1] : p[2]));
        faces.push({ prim, i, sealable: solid && !(mat?.getDoubleSided() ?? false) });
      }
    }
  }
  const count = faces.length;
  if (!count) continue;
  const tri = Float64Array.from(flat);
  const tree = bvh(tri, count);
  const { lo, hi } = tree.nodes[0];
  const eps = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1e-4;
  const wanted = new Map(); // prim -> Map(key -> indices)
  let sealed = 0;
  for (let t = 0; t < count; t++) {
    if (!faces[t].sealable) continue;
    const p = t * 9;
    const A = [tri[p], tri[p + 1], tri[p + 2]];
    const B = [tri[p + 3], tri[p + 4], tri[p + 5]];
    const C = [tri[p + 6], tri[p + 7], tri[p + 8]];
    const n = [
      (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]),
      (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]),
      (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]),
    ];
    const L = Math.hypot(...n);
    if (L < 1e-12) continue;
    for (let a = 0; a < 3; a++) n[a] /= -L; // the back
    let out = 0;
    let tried = 0;
    for (const [wa, wb, wc] of [
      [1 / 3, 1 / 3, 1 / 3],
      [0.7, 0.15, 0.15],
      [0.15, 0.7, 0.15],
      [0.15, 0.15, 0.7],
    ]) {
      const o = [0, 1, 2].map((a) => A[a] * wa + B[a] * wb + C[a] * wc + n[a] * eps);
      for (const d of dirs) {
        if (d[0] * n[0] + d[1] * n[1] + d[2] * n[2] < 0.12) continue;
        tried++;
        if (leavesByFloor(o, d, lo, hi)) continue;
        if (!blocked(tree, tri, t, o, d)) out++;
      }
    }
    if (out < MIN_OUT || out < tried * MIN_SHARE) continue;
    const { prim, i } = faces[t];
    if (!wanted.has(prim)) wanted.set(prim, new Map());
    wanted.get(prim).set(i.join(','), i);
  }
  for (const [prim, list] of wanted) {
    const idx = prim.getIndices();
    const map = new Map();
    const order = [];
    for (const i of list.values())
      for (const v of i)
        if (!map.has(v)) {
          map.set(v, order.length);
          order.push(v);
        }
    const total = prim.getAttribute('POSITION').getCount();
    for (const name of prim.listSemantics()) {
      const old = prim.getAttribute(name);
      const size = old.getElementSize();
      const src = old.getArray();
      const dst = new src.constructor((total + order.length) * size);
      dst.set(src);
      const lowest =
        src instanceof Int8Array ? -127 : src instanceof Int16Array ? -32767 : -Infinity;
      order.forEach((v, k) => {
        for (let a = 0; a < size; a++) {
          let x = src[v * size + a];
          if (name === 'NORMAL') x = Math.max(lowest, -x);
          if (name === 'TANGENT' && a === 3) x = -x;
          if (name.startsWith('COLOR') && a < 3)
            x = src instanceof Float32Array ? x * SHADE : Math.round(x * SHADE);
          dst[(total + k) * size + a] = x;
        }
      });
      // a fresh accessor: another primitive may share the old one
      const fresh = old.clone().setArray(dst);
      prim.setAttribute(name, fresh);
      // the file keeps every accessor in its list: drop the old one once nothing reads it
      if (old.listParents().every((parent) => parent === doc.getRoot())) old.dispose();
    }
    const from = idx ? idx.getArray() : Uint32Array.from({ length: total }, (_, k) => k);
    const big = total + order.length > 65535;
    const dst = new (big ? Uint32Array : Uint16Array)(from.length + list.size * 3);
    dst.set(from);
    let w = from.length;
    for (const i of list.values())
      for (const v of [i[0], i[2], i[1]]) dst[w++] = total + map.get(v);
    prim.setIndices((idx ? idx.clone() : doc.createAccessor().setType('SCALAR')).setArray(dst));
    if (idx && idx.listParents().every((parent) => parent === doc.getRoot())) idx.dispose();
    sealed += list.size;
  }
  if (!DRY && sealed) {
    const used = doc
      .getRoot()
      .listExtensionsUsed()
      .some((x) => x.extensionName === 'EXT_meshopt_compression');
    if (used)
      doc
        .createExtension(EXTMeshoptCompression)
        .setRequired(true)
        .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    await io.write(file, doc);
  }
  console.log(
    `${file.replace('public/models/', '').padEnd(46)} ${String(count).padStart(6)} tris, sealed ${String(sealed).padStart(5)} (${((sealed / count) * 100).toFixed(0)}%)  ${before} -> ${DRY ? '(dry)' : fs.statSync(file).size} bytes`,
  );
}
