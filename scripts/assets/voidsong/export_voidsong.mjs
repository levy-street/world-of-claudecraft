// node scripts/assets/voidsong/export_voidsong.mjs [--no-preview]
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { build } from 'esbuild';
import { MeshoptDecoder } from 'meshoptimizer';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from '../../browser_path.mjs';
import { VOIDSONG_REPO_ROOT, voidsongSourceFingerprint } from './source_fingerprint.mjs';

process.chdir(VOIDSONG_REPO_ROOT);
const spec = 'scripts/assets/specs/voidsong.json';
const raw = 'tmp/asset_src/voidsong/voidsong-final.glb';
const shipping = 'public/models/weapons/hammer_legendary_voidsong.glb';
const sourceFingerprint = voidsongSourceFingerprint();
const bundle = await build({
  entryPoints: ['scripts/assets/voidsong/export_entry.js'],
  bundle: true,
  write: false,
});
const browser = await puppeteer.launch({ executablePath: BROWSER_PATH, args: ['--no-sandbox'] });
const io = new NodeIO();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const bytes = await page.evaluate(() => window.exportVoidsong());
  const doc = await io.readBinary(Buffer.from(bytes, 'base64'));
  doc.getRoot().setExtras({ sourceFingerprint });
  doc.getRoot().getAsset().extras = { sourceFingerprint };
  mkdirSync(path.dirname(raw), { recursive: true });
  await io.write(raw, doc);
} finally {
  await browser.close();
}
function run(...args) {
  execFileSync(process.execPath, args, { stdio: 'inherit' });
}
run('scripts/assets/build_assets.mjs', spec);
await MeshoptDecoder.ready;
io.registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const root = (await io.read(shipping)).getRoot();
const { min, max } = getBounds(root.listScenes()[0]);
const triangles = root
  .listMeshes()
  .flatMap((m) => m.listPrimitives())
  .reduce((sum, p) => sum + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0);
const bytes = statSync(shipping).size;
console.log({ sourceFingerprint, min, max, triangles, bytes });
if (
  root.getExtras().sourceFingerprint !== sourceFingerprint ||
  root.getAsset().extras?.sourceFingerprint !== sourceFingerprint ||
  triangles > 5400 ||
  bytes > 100000 ||
  max[1] - min[1] > 1.56 ||
  root.listMaterials().length !== 3 ||
  root.listTextures().length
)
  throw new Error('Voidsong asset contract failed');
if (!process.argv.includes('--no-preview'))
  for (const [name, file] of [
    ['raw', raw],
    ['shipping', shipping],
  ])
    run(
      'scripts/asset_pipeline/pipeline.mjs',
      'preview',
      '--file',
      file,
      '--out',
      'tmp/voidsong/' + name,
    );
