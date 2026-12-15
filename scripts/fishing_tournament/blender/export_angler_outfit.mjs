// Build Hollis Reedwater's outfit in Blender (angler_outfit.py) and write
// public/models/chars/npc/angler_outfit_male.glb (welded, quantized and meshopt-compressed
// like every character file).
//   node scripts/fishing_tournament/blender/export_angler_outfit.mjs [--blender=<path>]
// 1. Writes an uncompressed copy of the WOC male base (Blender's importer reads plain glTF).
// 2. Runs the Blender factory against it.
// 3. Optimizes the raw export into public/.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, quantize, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const RAW = path.join(ROOT, 'tmp/asset_src/angler');
const OUT = path.join(ROOT, 'public/models/chars/npc/angler_outfit_male.glb');
const blenderArg = process.argv.find((arg) => arg.startsWith('--blender='));
const BLENDER = blenderArg
  ? blenderArg.slice('--blender='.length)
  : (process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe');

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
mkdirSync(RAW, { recursive: true });

const base = await io.read(path.join(ROOT, 'public/models/chars/players/woc/base_male.glb'));
await base.transform(dequantize());
for (const e of base.getRoot().listExtensionsUsed()) e.dispose();
for (const t of base.getRoot().listTextures()) t.dispose();
const plain = path.join(RAW, 'base_male_plain.glb');
await io.write(plain, base);

const result = spawnSync(
  BLENDER,
  [
    '--background',
    '--factory-startup',
    '--python',
    path.join(HERE, 'angler_outfit.py'),
    '--',
    '--body',
    plain,
    '--out',
    RAW,
  ],
  { cwd: ROOT, stdio: 'inherit' },
);
if (result.status !== 0) throw new Error(`blender failed (${result.status})`);

const doc = await io.read(path.join(RAW, 'angler_outfit_male.glb'));
await doc.transform(weld(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
mkdirSync(path.dirname(OUT), { recursive: true });
await io.write(OUT, doc);
console.log('wrote', path.relative(ROOT, OUT));
