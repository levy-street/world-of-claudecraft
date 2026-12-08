// Bakes a Tripo web export into a drop-in replacement for one of the flat-tinted KayKit
// props (the eh_trim-only biome set: tents, torches, crates, barrels and the like), written
// over the old file so every placement, scale and collider keeps working untouched.
//
//   node scripts/assets/kaykit_swap/bake_painted_prop.mjs <tripo glb> <out glb>
//     --name <material name> [--rotY <deg>] (--fit <old glb> | --height <yards>)
//     [--tris <target>] [--tex <px>] [--sat <factor>] [--core <inset fraction>]
//
// --fit scales the new model uniformly so its footprint (the larger of its X and Z extents)
// matches the old model's, which is what the decorProps scales and r/h colliders were
// authored against; --height sets the height instead (the torch, whose flame sits at a
// fixed height above the base). --rotY turns the model about +Y first, so its front (the
// tent's door, the target's face) lands on +Z like the kit it replaces.
//
// --sat scales the texture's chroma (1 leaves it alone): the wood and straw concepts come
// back far louder than the game's own painted wood, whose median saturation is about 0.6.
// --core adds a plain wood box inside the model at that fraction of its bounds, for a crate
// whose braces Tripo left with no panel behind them (you could see through it).
//
// The result: base at y 0, centred on X/Z, ONE material under a unique name (props.ts
// dedups converted materials per kit and material name), base colour only (Tripo's PBR maps
// dropped, matte), the base colour encoded ETC1S from the pristine Tripo texture (the mob
// pass's encode, scripts/assets/mob_pass/encode_mob_ktx2.mjs), meshopt geometry. A model
// over 1.3x its triangle target is simplified first (the build_mudfin_huts.mjs recipe).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Mode, toktx } from '@gltf-transform/cli';
import { getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  dequantize,
  flatten,
  meshopt,
  prune,
  simplify,
  transformMesh,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const rootRequire = createRequire(import.meta.url);
const cliRequire = createRequire(rootRequire.resolve('@gltf-transform/cli'));
const sharp = (await import(pathToFileURL(cliRequire.resolve('sharp')).href)).default;
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
io.setLogger({ debug() {}, info() {}, warn() {}, error: (m) => console.error(m) });

const argv = process.argv.slice(2);
const [input, out] = argv;
const opt = (k) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : undefined);
const name = opt('name');
const rotY = Number(opt('rotY') ?? 0);
const fit = opt('fit');
const height = opt('height') ? Number(opt('height')) : undefined;
const target = opt('tris') ? Number(opt('tris')) : undefined;
const texSize = Number(opt('tex') ?? 512);
const sat = Number(opt('sat') ?? 1);
const core = opt('core') ? Number(opt('core')) : undefined;
if (!input || !out || !name || (!fit && !height)) {
  console.error(
    'usage: bake_painted_prop.mjs <tripo glb> <out glb> --name <mat> [--rotY deg] (--fit <old glb> | --height h) [--tris n] [--tex px]',
  );
  process.exit(2);
}

function triangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      tris += (idx ? idx.getCount() : prim.getAttribute('POSITION').getCount()) / 3;
    }
  return Math.round(tris);
}

function bounds(doc) {
  const b = getBounds(doc.getRoot().listScenes()[0]);
  return { min: b.min, max: b.max, size: b.max.map((v, k) => v - b.min[k]) };
}

const doc = await io.read(input);
const root = doc.getRoot();
const before = triangles(doc);

// Every mesh into world space under identity nodes, so the transforms below act on vertices.
await doc.transform(dequantize(), flatten());
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  transformMesh(mesh, node.getWorldMatrix());
  node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
}
const allMeshes = () => root.listMeshes();
const apply = (m) => {
  for (const mesh of allMeshes()) transformMesh(mesh, m);
};

// --upright stands a long thin model (a post drawn leaning in its concept) on its long axis:
// the dominant principal axis of the vertices is turned onto +Y, keeping whichever end was
// higher on top.
if (argv.includes('--upright')) {
  const pts = [];
  for (const mesh of allMeshes())
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      for (let i = 0; i < pos.getCount(); i++) pts.push(pos.getElement(i, []));
    }
  const mean = [0, 1, 2].map((k) => pts.reduce((a, p) => a + p[k], 0) / pts.length);
  const cov = [0, 1, 2].map((r) =>
    [0, 1, 2].map((c) => pts.reduce((a, p) => a + (p[r] - mean[r]) * (p[c] - mean[c]), 0)),
  );
  let v = [0, 1, 0];
  for (let it = 0; it < 64; it++) {
    const w = [0, 1, 2].map((r) => cov[r][0] * v[0] + cov[r][1] * v[1] + cov[r][2] * v[2]);
    const n = Math.hypot(...w);
    v = w.map((x) => x / n);
  }
  if (v[1] < 0) v = v.map((x) => -x);
  // Rodrigues rotation taking v onto +Y, about the axis v x Y.
  const axis = [-v[2], 0, v[0]];
  const sin = Math.hypot(...axis);
  if (sin > 1e-6) {
    const [x, y, z] = axis.map((a) => a / sin);
    const cos = v[1];
    const t = 1 - cos;
    apply([
      t * x * x + cos,
      t * x * y + sin * z,
      t * x * z - sin * y,
      0,
      t * x * y - sin * z,
      t * y * y + cos,
      t * y * z + sin * x,
      0,
      t * x * z + sin * y,
      t * y * z - sin * x,
      t * z * z + cos,
      0,
      0,
      0,
      0,
      1,
    ]);
  }
  console.log(`upright: long axis was ${v.map((x) => x.toFixed(3)).join(', ')}`);
}

if (rotY) {
  const t = (rotY * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  apply([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

// Simplify only a model well over its target: Tripo's own polycount setting lands close.
let after = triangles(doc);
if (target && after > target * 1.3) {
  for (const error of [0.009, 0.03, 0.06, 0.1]) {
    await doc.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: target / after, error }),
      prune(),
      dedup(),
    );
    after = triangles(doc);
    if (after <= target * 1.3) break;
  }
}

let { min, max, size } = bounds(doc);
let scale;
if (height) scale = height / size[1];
else {
  const old = await io.read(fit);
  const ob = bounds(old);
  scale = Math.max(ob.size[0], ob.size[2]) / Math.max(size[0], size[2]);
}
apply([scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, 1]);
({ min, max, size } = bounds(doc));
apply([
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  -(min[0] + max[0]) / 2,
  -min[1],
  -(min[2] + max[2]) / 2,
  1,
]);

// One matte material under its own name, base colour only, from the pristine texture.
const materials = root.listMaterials();
if (materials.length !== 1)
  throw new Error(`${input}: expected one material, found ${materials.length}`);
const mat = materials[0];
const base = mat.getBaseColorTexture();
if (!base) throw new Error(`${input}: no base colour texture`);
mat
  .setName(name)
  .setMetallicFactor(0)
  .setRoughnessFactor(1)
  .setNormalTexture(null)
  .setOcclusionTexture(null)
  .setEmissiveTexture(null)
  .setMetallicRoughnessTexture(null)
  .setEmissiveFactor([0, 0, 0]);
const tex = sharp(Buffer.from(base.getImage())).resize(texSize, texSize, { kernel: 'lanczos3' });
if (sat !== 1) tex.modulate({ saturation: sat });
const png = await tex.removeAlpha().png().toBuffer();
base.setImage(new Uint8Array(png)).setMimeType('image/png').setName(name).setURI('');
for (const t of root.listTextures()) if (t !== base) t.dispose();

if (core) {
  // The wood colour the box takes: the flattest 32 px patch of mid-dark brown in the texture.
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  let best = null;
  for (let y = 0; y + 32 <= W; y += 8)
    for (let x = 0; x + 32 <= W; x += 8) {
      let r = 0;
      let g = 0;
      let b = 0;
      let l2 = 0;
      let l1 = 0;
      for (let j = y; j < y + 32; j += 2)
        for (let i = x; i < x + 32; i += 2) {
          const o = (j * W + i) * info.channels;
          const lum = 0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2];
          r += data[o];
          g += data[o + 1];
          b += data[o + 2];
          l1 += lum;
          l2 += lum * lum;
        }
      const n = 256;
      const lum = l1 / n;
      const dev = Math.sqrt(Math.max(0, l2 / n - lum * lum));
      const brown = r > 1.15 * g && g > b && lum > 45 && lum < 110;
      if (!brown) continue;
      const score = dev + Math.abs(lum - 70) * 0.15;
      if (!best || score < best.score) best = { score, u: (x + 16) / W, v: (y + 16) / W };
    }
  if (!best) throw new Error(`${input}: no flat brown patch for the core`);
  const prim = allMeshes()[0].listPrimitives()[0];
  const pos = prim.getAttribute('POSITION');
  const nor = prim.getAttribute('NORMAL');
  const uv = prim.getAttribute('TEXCOORD_0');
  const idx = prim.getIndices();
  for (const semantic of prim.listSemantics())
    if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(semantic)) prim.setAttribute(semantic, null);
  const { min: lo, max: hi } = bounds(doc);
  const mid = lo.map((v, k) => (v + hi[k]) / 2);
  const half = lo.map((v, k) => ((hi[k] - v) / 2) * core);
  const V = [];
  const N = [];
  const T = [];
  const I = [];
  // six quads, outward normals, wound counter-clockwise seen from outside
  const faces = [
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
    ],
    [
      [-1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, -1],
    ],
    [
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ],
    [
      [0, 0, -1],
      [-1, 0, 0],
      [0, 1, 0],
    ],
  ];
  for (const [n, u, w] of faces) {
    const start = V.length / 3;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      for (let k = 0; k < 3; k++) V.push(mid[k] + half[k] * (n[k] + u[k] * a + w[k] * b));
      N.push(...n);
      T.push(best.u, best.v);
    }
    I.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  // keep each quad's winding outward whatever axes it was built from
  for (let f = 0; f < I.length; f += 3) {
    const [a, b, c] = [I[f], I[f + 1], I[f + 2]].map((k) => [V[k * 3], V[k * 3 + 1], V[k * 3 + 2]]);
    const e1 = b.map((v, k) => v - a[k]);
    const e2 = c.map((v, k) => v - a[k]);
    const cr = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    const nn = [N[I[f] * 3], N[I[f] * 3 + 1], N[I[f] * 3 + 2]];
    if (cr[0] * nn[0] + cr[1] * nn[1] + cr[2] * nn[2] < 0)
      [I[f + 1], I[f + 2]] = [I[f + 2], I[f + 1]];
  }
  const count = pos.getCount();
  const grow = (acc, extra, size) => {
    const merged = new Float32Array(count * size + extra.length);
    for (let i = 0; i < count; i++) merged.set(acc.getElement(i, []), i * size);
    merged.set(extra, count * size);
    acc
      .setArray(merged)
      .setType(size === 3 ? 'VEC3' : 'VEC2')
      .setNormalized(false);
  };
  grow(pos, V, 3);
  grow(nor, N, 3);
  grow(uv, T, 2);
  const old = idx.getArray();
  const next = new Uint32Array(old.length + I.length);
  next.set(old);
  next.set(
    I.map((k) => k + count),
    old.length,
  );
  idx.setArray(next);
}

await doc.transform(
  prune(),
  dedup(),
  toktx({ mode: Mode.ETC1S, quality: 255, compression: 5, jobs: 1, encoder: sharp }),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
);
const buf = Buffer.from(await io.writeBinary(doc));
fs.writeFileSync(out, buf);
const final = bounds(doc);
console.log(
  `${out}: ${before} -> ${triangles(doc)} tris, size ${final.size.map((v) => v.toFixed(3)).join(' x ')}, ` +
    `scale ${scale.toFixed(4)}, rotY ${rotY}, ${Math.round(buf.length / 1024)} KB`,
);
