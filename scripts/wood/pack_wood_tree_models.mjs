// Packs the Blender-built tree nodes (scripts/wood/build_wood_tree_models.py) into the
// one GLB the game loads: public/models/foliage/wood_nodes/wood_trees.glb.
//
//   node scripts/wood/pack_wood_tree_models.mjs [tmp/wood_glb]
//
// Every model becomes one named mesh node (ironbark, ashwood, highpine and their
// _stump twins). The trees wear the forest's OWN sheets: the bark and leaf KTX2 images
// are copied byte for byte out of the shipped kit trees (oak_1, pine_1, twisted_1), so
// nothing is re-encoded and the file needs no ktx tool. Normal maps are left out: the
// node trees are small and the leaf and bark read from colour alone. Geometry is
// meshopt-compressed like every other committed GLB (public/models/CLAUDE.md).
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const SRC = process.argv[2] ?? 'tmp/wood_glb';
const OUT = 'public/models/foliage/wood_nodes/wood_trees.glb';
const MODELS = [
  'ironbark',
  'ashwood',
  'highpine',
  'ironbark_stump',
  'ashwood_stump',
  'highpine_stump',
];
/** Material name to [kit GLB, image name in it]. */
const SHEETS = {
  Bark_NormalTree: ['oak_1', 'Bark_NormalTree'],
  Bark_TwistedTree: ['twisted_1', 'Bark_TwistedTree'],
  Leaves_NormalTree: ['oak_1', 'Leaves_NormalTree_C'],
  Leaves_Pine: ['pine_1', 'Leaf_Pine_C'],
};
const LEAF_CUTOFF = 0.4;

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('wood_trees');
doc.getRoot().setDefaultScene(scene);
doc.createExtension(KHRTextureBasisu).setRequired(true);

const kitImages = new Map();
async function kitImage(file, name) {
  const key = `${file}:${name}`;
  if (!kitImages.has(key)) {
    const kit = await io.read(`public/models/foliage/${file}.glb`);
    const tex = kit
      .getRoot()
      .listTextures()
      .find((t) => t.getName() === name);
    if (!tex) throw new Error(`${file}.glb has no image ${name}`);
    kitImages.set(key, tex.getImage());
  }
  return kitImages.get(key);
}

const materials = new Map();
async function materialFor(name) {
  if (materials.has(name)) return materials.get(name);
  const mat = doc.createMaterial(name).setRoughnessFactor(0.92).setMetallicFactor(0);
  const sheet = SHEETS[name];
  if (sheet) {
    const tex = doc
      .createTexture(sheet[1])
      .setMimeType('image/ktx2')
      .setImage(await kitImage(...sheet));
    mat.setBaseColorTexture(tex);
  }
  if (name.startsWith('Leaves_')) {
    mat.setAlphaMode('MASK').setAlphaCutoff(LEAF_CUTOFF).setDoubleSided(true);
  }
  materials.set(name, mat);
  return mat;
}

const copyAccessor = (src) =>
  doc
    .createAccessor()
    .setType(src.getType())
    .setArray(src.getArray().slice())
    .setNormalized(src.getNormalized())
    .setBuffer(buffer);

for (const model of MODELS) {
  const src = await io.read(path.join(SRC, `${model}.glb`));
  const srcMeshes = src.getRoot().listMeshes();
  if (srcMeshes.length !== 1) throw new Error(`${model}.glb: expected one mesh`);
  const mesh = doc.createMesh(model);
  for (const prim of srcMeshes[0].listPrimitives()) {
    const name = (prim.getMaterial()?.getName() ?? 'WoodCut').replace(/\.\d+$/, '');
    const out = doc.createPrimitive().setMaterial(await materialFor(name));
    for (const semantic of prim.listSemantics()) {
      // Blender writes COLOR_0 as normalized shorts or floats; keep it as it came.
      out.setAttribute(semantic, copyAccessor(prim.getAttribute(semantic)));
    }
    out.setIndices(copyAccessor(prim.getIndices()));
    mesh.addPrimitive(out);
  }
  scene.addChild(doc.createNode(model).setMesh(mesh));
}

await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
await io.write(OUT, doc);
console.log(OUT, fs.statSync(OUT).size, 'bytes');
