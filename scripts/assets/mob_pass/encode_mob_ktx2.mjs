// The main-map mob pass's shipping texture encode (models/creatures/woc_*.glb from
// the 2026-11-27 pass). Mirrors scripts/assets/druid_cat/encode_ktx2.mjs: the base
// color goes to ETC1S where scripts/assets/compress_glb_textures.mjs's Tripo rule
// would pick UASTC, and it is encoded from the pristine Tripo texture instead of the
// build step's lossy webp clamp.
//
// Why: the build's maxTex step writes a lossy webp, so the UASTC pass that followed
// spent 265 to 315 KB per mob preserving webp artefacts. Measured against the
// pristine 2048 texture downscaled to 512 on six mobs (boar, ram, barrow king,
// treant, ice wisp, spider), ETC1S at quality 255 from the pristine source scored
// equal PSNR (within 1 dB) and higher SSIM on every one (0.971 to 0.985 against
// 0.952 to 0.976) at 64 to 96 KB, a quarter of the bytes and half the GPU-resident
// size (4 bpp ETC2/BC1 transcode against UASTC's 8 bpp ASTC/BC7).
//
//   node scripts/assets/mob_pass/encode_mob_ktx2.mjs <built glb> <pristine texture> <out glb> [size]
//
// <built glb> is build_assets.mjs output (any embedded base color, webp included);
// <pristine texture> is the Tripo export's own base color image (jpeg or png), whose
// UV layout the rig never changes. The texture keeps the built file's resolution
// unless [size] names a square one (the build clamps every body to 512 whatever
// its spec asks, so a larger texture comes from the pristine source here).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Mode, toktx } from '@gltf-transform/cli';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import {
  glbJsonChunk,
  snapshotMismatch,
  structuralSnapshot,
} from '../lib/glb_texture_compression_core.mjs';

const rootRequire = createRequire(import.meta.url);
const cliRequire = createRequire(rootRequire.resolve('@gltf-transform/cli'));
const sharp = (await import(pathToFileURL(cliRequire.resolve('sharp')).href)).default;
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
io.setLogger({ debug() {}, info() {}, warn() {}, error: (m) => console.error(m) });

const [, , input, pristine, out, sizeArg] = process.argv;
if (!input || !pristine || !out) {
  console.error('usage: encode_mob_ktx2.mjs <built glb> <pristine texture> <out glb> [size]');
  process.exit(2);
}
const srcBuf = fs.readFileSync(input);
const doc = await io.readBinary(srcBuf);
const textures = doc.getRoot().listTextures();
if (textures.length !== 1)
  throw new Error(`${input}: expected one texture, found ${textures.length}`);
const tex = textures[0];
const size = sizeArg ? [Number(sizeArg), Number(sizeArg)] : (tex.getSize() ?? [512, 512]);
const png = await sharp(fs.readFileSync(pristine))
  .resize(size[0], size[1], { kernel: 'lanczos3' })
  .removeAlpha()
  .png()
  .toBuffer();
tex.setImage(new Uint8Array(png)).setMimeType('image/png');

// Drop animation channels that hold a bone's rest value in EVERY clip (the rigs key
// scale and most translations on every bone, every clip). Removed from all clips at
// once, no clip ever drives that property, so the bone sits at rest exactly as it did
// when the channel kept it there; a channel that moves in any one clip is kept in all.
const EPS = { translation: 1e-4, scale: 1e-4 };
function holdsRest(channel) {
  const node = channel.getTargetNode();
  const path = channel.getTargetPath();
  const out = channel.getSampler().getOutput();
  const rest =
    path === 'rotation'
      ? node.getRotation()
      : path === 'scale'
        ? node.getScale()
        : path === 'translation'
          ? node.getTranslation()
          : null;
  if (!rest) return false;
  const v = [];
  for (let i = 0; i < out.getCount(); i++) {
    out.getElement(i, v);
    if (path === 'rotation') {
      const dot = Math.abs(v[0] * rest[0] + v[1] * rest[1] + v[2] * rest[2] + v[3] * rest[3]);
      if (1 - dot > 1e-6) return false;
    } else if (v.some((x, k) => Math.abs(x - rest[k]) > EPS[path])) return false;
  }
  return true;
}
const anims = doc.getRoot().listAnimations();
const targets = new Map();
for (const anim of anims) {
  for (const ch of anim.listChannels()) {
    const key = `${ch.getTargetNode()?.getName()}|${ch.getTargetPath()}`;
    const t = targets.get(key) ?? { rest: true, channels: [] };
    t.rest &&= holdsRest(ch);
    t.channels.push(ch);
    targets.set(key, t);
  }
}
let dropped = 0;
for (const t of targets.values()) {
  if (!t.rest) continue;
  for (const ch of t.channels) {
    const sampler = ch.getSampler();
    ch.dispose();
    if (
      sampler
        .listParents()
        .every((p) => p.propertyType === 'Root' || p.propertyType === 'Animation')
    ) {
      sampler.dispose();
    }
    dropped++;
  }
}
await doc.transform(
  prune({ propertyTypes: ['Accessor', 'AnimationSampler'], keepAttributes: true }),
  toktx({ mode: Mode.ETC1S, quality: 255, compression: 5, jobs: 1, encoder: sharp }),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
);
const outBuf = Buffer.from(await io.writeBinary(doc));
const bad = snapshotMismatch(
  structuralSnapshot(glbJsonChunk(srcBuf)),
  structuralSnapshot(glbJsonChunk(outBuf)),
);
if (bad) throw new Error(`${input}: structure changed: ${bad.join(', ')}`);
const j = glbJsonChunk(outBuf);
if ((j.images ?? []).some((i) => i.mimeType !== 'image/ktx2'))
  throw new Error(`${input}: texture not converted`);
fs.writeFileSync(out, outBuf);
const texBytes = j.bufferViews[j.images[0].bufferView].byteLength;
console.log(
  `${out.split('/').pop()}  ${(outBuf.length / 1024).toFixed(0)} KB (texture ${(texBytes / 1024).toFixed(0)} KB ETC1S ${size.join('x')}, ${dropped} rest-only channels dropped)`,
);
