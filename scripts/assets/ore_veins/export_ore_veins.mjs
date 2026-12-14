// Deterministic export, optimization, and contract verification of the ore vein kit
// (the standing veins at two detail levels, and the rubble a miner leaves).
//
// Usage:
//   node scripts/assets/ore_veins/export_ore_veins.mjs
//   node scripts/assets/ore_veins/export_ore_veins.mjs --raw-only
//   node scripts/assets/ore_veins/export_ore_veins.mjs --blender=<path to blender 5.3.0>
//
// 1. Runs the Blender factory (model.py) in --background: one raw GLB in
//    tmp/asset_src/ore_veins/.
// 2. Stamps the source fingerprint (source_fingerprint.mjs) into the raw GLB.
// 3. Optimizes through scripts/assets/build_assets.mjs with specs/ore_veins.json into
//    public/models/resources/, then again into a candidate root, and requires the two
//    to match byte for byte.
// 4. Verifies the contract (contract.mjs) on the raw AND shipped files: every named
//    node present with a mesh, per-node triangle ceilings, height and span bands, the
//    foot buried below the ground line, COLOR_0 on every primitive, the two material
//    buckets only, texture-free, the glint sockets, the byte ceiling and meshopt on
//    the shipped file, and the fingerprint.
// After a run, regenerate the media manifest:
//   node scripts/build_media_manifest.mjs generate
// and re-pin tests/ore_vein_asset.test.ts from the printed summary.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import {
  ORE_VEIN_BLENDER_VERSION,
  ORE_VEIN_BURY,
  ORE_VEIN_FILE,
  ORE_VEIN_GLINTS,
  ORE_VEIN_MATERIALS,
  ORE_VEIN_MAX_BYTES,
  ORE_VEIN_NODES,
  ORE_VEIN_ORES,
  ORE_VEIN_ROOT,
} from './contract.mjs';
import { oreVeinSourceFingerprint } from './source_fingerprint.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const FACTORY = path.join(HERE, 'model.py');
const RAW_DIR = path.join(ROOT, 'tmp/asset_src/ore_veins');
const RAW = path.join(RAW_DIR, 'ore_veins.glb');
const SPEC = path.join(ROOT, 'scripts/assets/specs/ore_veins.json');
const BUILD_ASSETS = path.join(ROOT, 'scripts/assets/build_assets.mjs');
const SHIPPED = path.join(ROOT, 'public', ORE_VEIN_FILE);
const CANDIDATE_ROOT = path.join(ROOT, 'tmp/asset_optimized/ore_veins/deterministic');
const blenderArg = process.argv.find((arg) => arg.startsWith('--blender='));
const BLENDER = blenderArg
  ? blenderArg.slice('--blender='.length)
  : (process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe');
const rawOnly = process.argv.includes('--raw-only');

function assertCondition(condition, message) {
  if (!condition) throw new Error(message);
}

async function createNodeIo() {
  await MeshoptDecoder.ready;
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
}

function runBlender() {
  const version = spawnSync(BLENDER, ['--version'], { encoding: 'utf8' });
  assertCondition(version.status === 0, `blender not runnable at ${BLENDER}`);
  assertCondition(
    version.stdout.includes(`Blender ${ORE_VEIN_BLENDER_VERSION}`),
    `the ore vein kit is authored against Blender ${ORE_VEIN_BLENDER_VERSION}; found: ${version.stdout.split('\n')[0]}`,
  );
  mkdirSync(RAW_DIR, { recursive: true });
  const result = spawnSync(
    BLENDER,
    ['--background', '--factory-startup', '--python', FACTORY, '--', '--out', RAW_DIR],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const report = /ORE_VEIN_KIT_REPORT_BEGIN\n([\s\S]*?)ORE_VEIN_KIT_REPORT_END/.exec(
    result.stdout.replaceAll('\r\n', '\n'),
  );
  if (result.status !== 0 || !report) {
    process.stderr.write(result.stdout.slice(-4000));
    process.stderr.write(result.stderr.slice(-4000));
    throw new Error(`blender factory failed: ${result.status ?? 'unknown'}`);
  }
  process.stdout.write(`factory report:\n${report[1]}`);
}

async function stampSourceFingerprint(glbPath, sourceFingerprint) {
  const io = await createNodeIo();
  const document = await io.read(glbPath);
  const root = document.getRoot();
  root.setExtras({ ...root.getExtras(), sourceFingerprint });
  const asset = root.getAsset();
  const extras =
    asset.extras && typeof asset.extras === 'object' && !Array.isArray(asset.extras)
      ? asset.extras
      : {};
  asset.extras = { ...extras, sourceFingerprint };
  await io.write(glbPath, document);
}

/** Column-major 4x4 times a point. */
function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

/** Triangles, materials, colour coverage and extent of one mesh node, in world space. */
function measureNode(node) {
  const mesh = node.getMesh();
  const world = node.getWorldMatrix();
  let triangles = 0;
  let primitives = 0;
  let colored = true;
  const materials = new Set();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const primitive of mesh.listPrimitives()) {
    primitives++;
    if (!primitive.getAttribute('COLOR_0')) colored = false;
    materials.add(primitive.getMaterial()?.getName() ?? null);
    const position = primitive.getAttribute('POSITION');
    const element = [0, 0, 0];
    for (let i = 0; i < position.getCount(); i++) {
      const p = transformPoint(world, position.getElement(i, element));
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], p[k]);
        max[k] = Math.max(max[k], p[k]);
      }
    }
    const indices = primitive.getIndices();
    triangles += (indices ? indices.getCount() : position.getCount()) / 3;
  }
  return {
    triangles,
    primitives,
    colored,
    materials: [...materials].sort(),
    height: max[1],
    foot: min[1],
    span: Math.max(max[0] - min[0], max[2] - min[2]),
  };
}

async function inspectGlb(glbPath) {
  const io = await createNodeIo();
  const bytes = readFileSync(glbPath);
  const document = await io.readBinary(bytes);
  const root = document.getRoot();
  const scene = root.listScenes()[0];
  assertCondition(scene, `${glbPath} has no scene`);
  const sceneRoots = scene.listChildren();
  const nodes = {};
  const sockets = {};
  for (const node of root.listNodes()) {
    // The optimizer may hang a mesh on an unnamed child of its named node (a node
    // with socket children keeps its own transform): it carries the parent's name.
    if (node.getMesh())
      nodes[node.getName() || node.getParentNode()?.getName() || ''] = measureNode(node);
    const m = /^Socket_glint_([a-z]+)_\d+$/.exec(node.getName());
    if (m) sockets[m[1]] = (sockets[m[1]] ?? 0) + 1;
  }
  return {
    path: path.relative(ROOT, glbPath).split(path.sep).join('/'),
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    textures: root.listTextures().length,
    animations: root.listAnimations().length,
    skins: root.listSkins().length,
    extensions: root
      .listExtensionsUsed()
      .map((extension) => extension.extensionName)
      .sort(),
    rootNames: sceneRoots.map((node) => node.getName()),
    runtime: sceneRoots[0]?.getExtras()?.sculptRuntime ?? null,
    nodes,
    sockets,
    fingerprints: {
      document: root.getExtras()?.sourceFingerprint,
      asset: root.getAsset().extras?.sourceFingerprint,
    },
  };
}

function verifyContract(stats, optimized, sourceFingerprint) {
  const where = stats.path;
  if (optimized) {
    assertCondition(
      stats.bytes <= ORE_VEIN_MAX_BYTES,
      `${where}: ${stats.bytes} bytes over ${ORE_VEIN_MAX_BYTES}`,
    );
    assertCondition(stats.extensions.includes('EXT_meshopt_compression'), `${where}: not meshopt`);
  }
  assertCondition(stats.textures === 0, `${where}: carries textures`);
  assertCondition(stats.animations === 0 && stats.skins === 0, `${where}: animated or skinned`);
  assertCondition(
    stats.rootNames.length === 1 && stats.rootNames[0] === ORE_VEIN_ROOT,
    `${where}: expected the one scene root ${ORE_VEIN_ROOT}, got ${stats.rootNames}`,
  );
  assertCondition(stats.runtime?.assetId === 'ore-vein-kit', `${where}: runtime extras`);
  const expected = ORE_VEIN_NODES.map((node) => node.name).sort();
  assertCondition(
    JSON.stringify(Object.keys(stats.nodes).sort()) === JSON.stringify(expected),
    `${where}: mesh nodes ${Object.keys(stats.nodes).sort()} are not the contract ${expected}`,
  );
  for (const contract of ORE_VEIN_NODES) {
    const node = stats.nodes[contract.name];
    const at = `${where} ${contract.name}`;
    assertCondition(
      node.triangles <= contract.maxTriangles,
      `${at}: ${node.triangles} tris over ${contract.maxTriangles}`,
    );
    assertCondition(node.colored, `${at}: a primitive lacks COLOR_0`);
    for (const name of node.materials) {
      assertCondition(ORE_VEIN_MATERIALS.includes(name), `${at}: unexpected material ${name}`);
    }
    assertCondition(
      node.height >= contract.minHeight && node.height <= contract.maxHeight,
      `${at}: height ${node.height.toFixed(3)} outside ${contract.minHeight}..${contract.maxHeight}`,
    );
    assertCondition(
      node.span >= contract.minSpan && node.span <= contract.maxSpan,
      `${at}: span ${node.span.toFixed(3)} outside ${contract.minSpan}..${contract.maxSpan}`,
    );
    assertCondition(
      node.foot <= -ORE_VEIN_BURY * 0.5 || contract.role === 'rubble',
      `${at}: foot ${node.foot.toFixed(3)} is not buried below the ground line`,
    );
  }
  for (const ore of ORE_VEIN_ORES) {
    assertCondition(
      stats.sockets[ore] === ORE_VEIN_GLINTS,
      `${where}: ${stats.sockets[ore] ?? 0} glint sockets for ${ore}, want ${ORE_VEIN_GLINTS}`,
    );
  }
  assertCondition(
    stats.fingerprints.document === sourceFingerprint &&
      stats.fingerprints.asset === sourceFingerprint,
    `${where}: source fingerprint changed or is missing`,
  );
}

function runOptimizer(outputRoot) {
  const args = [BUILD_ASSETS, SPEC];
  if (outputRoot) args.push('--output-root', outputRoot);
  const result = spawnSync(process.execPath, args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0)
    throw new Error(`ore vein optimizer failed: ${result.status ?? 'unknown'}`);
}

const sourceFingerprint = oreVeinSourceFingerprint(ROOT);
console.log(`source fingerprint: ${sourceFingerprint}`);
runBlender();
assertCondition(existsSync(RAW), `factory did not write ${RAW}`);
await stampSourceFingerprint(RAW, sourceFingerprint);
verifyContract(await inspectGlb(RAW), false, sourceFingerprint);
if (!rawOnly) {
  runOptimizer(null);
  runOptimizer(CANDIDATE_ROOT);
  const candidate = path.join(CANDIDATE_ROOT, ORE_VEIN_FILE);
  const stats = await inspectGlb(SHIPPED);
  verifyContract(stats, true, sourceFingerprint);
  assertCondition(
    readFileSync(candidate).equals(readFileSync(SHIPPED)),
    'ore_veins: deterministic optimized rebuild differs byte for byte',
  );
  const summary = {
    file: ORE_VEIN_FILE,
    bytes: stats.bytes,
    sha256: stats.sha256,
    sourceFingerprint,
    nodes: Object.fromEntries(
      ORE_VEIN_NODES.map(({ name }) => {
        const node = stats.nodes[name];
        return [
          name,
          {
            triangles: node.triangles,
            primitives: node.primitives,
            materials: node.materials,
            height: Number(node.height.toFixed(3)),
            span: Number(node.span.toFixed(3)),
          },
        ];
      }),
    ),
  };
  console.log(JSON.stringify(summary, null, 2));
}
