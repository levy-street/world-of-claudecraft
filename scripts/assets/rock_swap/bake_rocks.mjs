// Bakes three Tripo boulder shapes over the field stones every zone scatters
// (public/models/foliage/rock_1..3.glb), keeping the bounds of the models they replace.
//
//   node scripts/assets/rock_swap/bake_rocks.mjs <dir of the originals> <stone tile png> <raw 1> <raw 2> <raw 3> [--out <dir>]
//   node scripts/assets/rock_swap/bake_rocks.mjs <dir of the originals> <stone tile png> <raw 1> <raw 2> <raw 3> --set mine [--out <dir>]
//
// The second line bakes the mine mounds' and the Hollow's loose boulders
// (public/models/props/rock_{tall_a,tall_h,large_d,large_f}.glb) from the same three shapes.
//
// The old stones' bounding boxes are the contract: src/sim/decoration_dims.ts derives every
// collider from them, the renderer solves each stone's height from its model height
// (foliage.ts rockNativeHeight) and cliff_scree_core.ts holds their dimensions as constants.
// Each new stone is fitted to its predecessor's box on every axis.
//
// They wear the cliffs' own painting (the terrain's Painted_Rock tile with its moss taken out:
// moss and snow are the renderer's, per zone), laid on by box projection at one texel size in
// the world. foliage.ts draws every stone with the first one's material (they deduplicate by
// name and collapse role), so one tile covers all three; each file still carries it, because
// other passes load a stone on its own (hoard_valley_rocks.ts, the editor's placements).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Mode, toktx } from '@gltf-transform/cli';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  dequantize,
  flatten,
  meshopt,
  prune,
  simplify,
  transformMesh,
  unweld,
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
const mine = argv.includes('--set') && argv[argv.indexOf('--set') + 1] === 'mine';
const outDir = argv.includes('--out')
  ? argv[argv.indexOf('--out') + 1]
  : mine
    ? 'public/models/props'
    : 'public/models/foliage';
const [oldDir, tile, ...raws] = argv.filter(
  (a, i) => !a.startsWith('--') && argv[i - 1] !== '--out' && argv[i - 1] !== '--set',
);
if (raws.length !== 3)
  throw new Error(
    'usage: bake_rocks.mjs <old dir> <tile png> <raw 1> <raw 2> <raw 3> [--set mine] [--out dir]',
  );
// what each output is made of: the file it replaces, the shape (1 to 3) it takes, how far that
// is turned about its own height, its triangle target, and how much of the world one native
// unit and one repeat of the tile cover
// (field stones: foliage.ts draws XZ at about 0.68 of the native size and solves Y to about
// 0.46 of it; the mine rocks and the Hollow's boulders are drawn at one scale, mostly 3 to 6)
const FIELD = { material: 'Rocks', world: [0.68, 0.46, 0.68], tile: 2.6 };
const MINE = { material: 'eh_rock', world: [1, 1, 1], tile: 0.75 };
const SPECS = mine
  ? [
      { file: 'rock_tall_a', shape: 3, turn: 0, tris: 190, ...MINE },
      { file: 'rock_tall_h', shape: 3, turn: 110, tris: 170, ...MINE },
      { file: 'rock_large_d', shape: 1, turn: 0, tris: 200, ...MINE },
      { file: 'rock_large_f', shape: 2, turn: 40, tris: 160, ...MINE },
    ]
  : [
      { file: 'rock_1', shape: 1, turn: 0, tris: 430, ...FIELD },
      { file: 'rock_2', shape: 2, turn: 0, tris: 360, ...FIELD },
      { file: 'rock_3', shape: 3, turn: 0, tris: 480, ...FIELD },
    ];

function bounds(doc) {
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const w = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const a = prim.getAttribute('POSITION');
      const v = [0, 0, 0];
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, v);
        const p = [0, 1, 2].map((r) => w[r] * v[0] + w[r + 4] * v[1] + w[r + 8] * v[2] + w[r + 12]);
        min = min.map((m, k) => Math.min(m, p[k]));
        max = max.map((m, k) => Math.max(m, p[k]));
      }
    }
  }
  return { min, max, size: max.map((m, k) => m - min[k]) };
}

/** Triangle-prune one stone to its target and bake every node transform into it. */
async function load(file, tris, turn) {
  const doc = await io.read(file);
  await doc.transform(dequantize(), flatten(), weld({ tolerance: 0 }));
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    transformMesh(mesh, node.getWorldMatrix());
    const c = Math.cos((turn * Math.PI) / 180);
    const n = Math.sin((turn * Math.PI) / 180);
    transformMesh(mesh, [c, 0, -n, 0, 0, 1, 0, 0, n, 0, c, 0, 0, 0, 0, 1]);
    node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  const count = () =>
    doc
      .getRoot()
      .listMeshes()
      .reduce(
        (n, m) =>
          n +
          m
            .listPrimitives()
            .reduce(
              (k, p) =>
                k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3,
              0,
            ),
        0,
      );
  const before = count();
  // a stone's texture coordinates come from its shape (below), so only the surface has to
  // survive the pruning: drop Tripo's seams before it
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) prim.setAttribute('TEXCOORD_0', null);
  await doc.transform(weld({ tolerance: 0.0001 }));
  if (count() > tris * 1.05)
    await doc.transform(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: tris / count(),
        error: 0.02,
        lockBorder: false,
      }),
    );
  return { doc, before, after: count() };
}

const loaded = [];
for (const spec of SPECS) loaded.push(await load(raws[spec.shape - 1], spec.tris, spec.turn));
// a field stone is looked at from a yard away; the mine rocks and the boulders from several
const px = mine ? 256 : 512;
const image = await sharp(tile).removeAlpha().resize(px, px).png().toBuffer();

for (const [i, { doc, before, after }] of loaded.entries()) {
  const spec = SPECS[i];
  const old = bounds(await io.read(path.join(oldDir, `${spec.file}.glb`)));
  const raw = bounds(doc);
  const s = [0, 1, 2].map((k) => old.size[k] / raw.size[k]);
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const v = [0, 0, 0];
      for (let k = 0; k < pos.getCount(); k++) {
        pos.getElement(k, v);
        pos.setElement(
          k,
          v.map((c, a) => old.min[a] + (c - raw.min[a]) * s[a]),
        );
      }
      const nrm = prim.getAttribute('NORMAL');
      if (nrm) {
        for (let k = 0; k < nrm.getCount(); k++) {
          nrm.getElement(k, v);
          const n = v.map((c, a) => c / s[a]);
          const l = Math.hypot(...n) || 1;
          nrm.setElement(
            k,
            n.map((c) => c / l),
          );
        }
      }
      for (const name of prim.listSemantics())
        if (!['POSITION', 'NORMAL'].includes(name)) prim.setAttribute(name, null);
    }
  }
  // box projection: each face takes the axis it faces most, at one texel size in the world
  await doc.transform(unweld());
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const n = pos.getCount();
      const uv = new Float32Array(n * 2);
      const p = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ];
      for (let t = 0; t < n; t += 3) {
        for (let k = 0; k < 3; k++) pos.getElement(t + k, p[k]);
        const a = p[1].map((c, k) => (c - p[0][k]) * spec.world[k]);
        const b = p[2].map((c, k) => (c - p[0][k]) * spec.world[k]);
        const nx = [
          a[1] * b[2] - a[2] * b[1],
          a[2] * b[0] - a[0] * b[2],
          a[0] * b[1] - a[1] * b[0],
        ].map(Math.abs);
        const axis = nx.indexOf(Math.max(...nx));
        for (let k = 0; k < 3; k++) {
          const q = p[k].map((c, d) => (c * spec.world[d]) / spec.tile + i * 0.31);
          const [u, w] = axis === 0 ? [q[2], q[1]] : axis === 1 ? [q[0], q[2]] : [q[0], q[1]];
          uv[(t + k) * 2] = u;
          uv[(t + k) * 2 + 1] = 1 - w;
        }
      }
      prim.setAttribute(
        'TEXCOORD_0',
        doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(doc.getRoot().listBuffers()[0]),
      );
    }
  }
  const root = doc.getRoot();
  const mat = doc
    .createMaterial(spec.material)
    .setRoughnessFactor(1)
    .setMetallicFactor(0)
    .setDoubleSided(true);
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives()) prim.setMaterial(mat);
  for (const m of root.listMaterials()) if (m !== mat) m.dispose();
  for (const t of root.listTextures()) t.dispose();
  const tex = doc.createTexture('Rocks_Painted').setImage(image).setMimeType('image/png');
  mat.setBaseColorTexture(tex);
  mat.getBaseColorTextureInfo()?.setWrapS(10497).setWrapT(10497);
  await doc.transform(
    weld({ tolerance: 0.0001 }),
    prune({ keepLeaves: false, keepAttributes: false }),
    dedup(),
  );
  await doc.transform(
    toktx({ mode: Mode.ETC1S, quality: 255, compression: 2, slots: /^baseColorTexture$/ }),
  );
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const file = path.join(outDir, `${spec.file}.glb`);
  fs.mkdirSync(outDir, { recursive: true });
  await io.write(file, doc);
  console.log(
    `${spec.file}: ${before} -> ${after} tris, fitted to ${old.size.map((c) => c.toFixed(2)).join(' x ')}, stretch ${s.map((c) => c.toFixed(2)).join(' ')}, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`,
  );
}
