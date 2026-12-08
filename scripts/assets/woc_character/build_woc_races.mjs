// Build a race's own body for the WOC player character, on the shared rig. A race is a look
// (src/render/characters/woc_race_core.ts): every race rides the fit's one rig, wears the same
// armor files and plays the same clips, so a race's body is made to drop into the place the
// shared body fills. (A race's face is its own file, built by build_woc_race_faces.mjs.)
//
//   public/models/chars/players/woc/base_<race>_<sex>.glb
//       the fit's base file with the race's body in place of the shared one: the SAME rig nodes
//       and the same joints in the same order, bound the way every armor file is: its own
//       quantization folded into its own inverse bind matrices, which differ from the shipped
//       base's by ONE transform on every joint. The runtime rebakes the body into the fit's rig
//       bind space when the file is first used (src/render/characters/woc_race_body.ts), so
//       every armor file prepared against the fit's rig binds beside it unchanged. The body
//       ships two materials over one texture: `skin_body` (the faces the skin tone takes)
//       and `plain_body` (everything else). The runtime draws them as one mesh and tells
//       them apart by a mask of the texels the skin faces draw, so the file carries no
//       texture transform and its clothes are never painted on skin's texels
//       (tests/woc_race_files.test.ts holds every shipped body to both).
//

// Inputs: a jobs file (--jobs <file.json>) naming each source GLB:
//
//   { "bodies": [{ "race": "orc", "sex": "male", "src": "/abs/body.glb" }] }
//
// A body source is the race's body skinned to the WOC bone NAMES in the rig's rest pose (any
// export: the bone axes of the source are never read). Only what the source DRAWS at rest is
// taken: every vertex is skinned once through the source's own rig into model space, then
// written in the shipped base's bind space, and its joints are renumbered by name into the
// shipped skin's order. The source's rest joints must stand where the shipped rig's do (the
// build fails on a joint more than 3 mm off: the body would not follow the clips). Morph
// targets ride along by name, every move on a millimetre's grid (TARGET_GRID): a body's
// `base` target is where each vertex sits on the shared body (the armor it wears is fitted by
// it, woc_race_armor_fit.ts), its `conform` target how it sinks under worn armor, its
// `conform_neck` target what more its neck moves under a collar, and its `conform_robe`
// target what more the body moves under a robe (woc_race_conform_core.ts).
//
// Every texture is encoded ONCE from the source's PNG, ETC1S at the head library's own hair
// settings (hair_grey.mjs WOC_HAIR_GREY_KTX: quality 255, compression level 5). Measured on
// the first eight bodies (2026-11-14): a 1024 px body texture is about 220 KB that way,
// against 900 KB as UASTC, and it keeps stitching a 512 px UASTC texture of more bytes
// (265 KB) blurs away. Bodies take the mid and far index lists every WOC character file
// carries, by lod_indices.mjs' rules and measured against the fit's pinned body height, with
// a body's skin and clothes simplified as the one surface they are (addJointLodIndices).
//
//   KTX_BIN=<dir holding ktx> node scripts/assets/woc_character/build_woc_races.mjs \
//     --jobs <file.json> [--out dir] [--base dir] [--tex 1024] [--no-lod]
//     [--report file]
//
// --base names the folder holding the shipped base_<sex>.glb files (the default is --out's own
// default, the shipped folder).
//
// After a build: node scripts/build_media_manifest.mjs generate, then re-pin the size rows of
// tests/woc_character_size_budget.test.ts and the file list of tests/woc_race_files.test.ts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { WOC_HAIR_GREY_KTX } from './hair_grey.mjs';
import { createKtxEncoder } from './ktx_encode.mjs';
import { finishGeometry, verifyLods } from './race_lod.mjs';
import { m4, nodeTable, worldMatrices } from './rig_math.mjs';
import { WocLodExtension } from './woc_lod_extension.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DEFAULT_OUT = path.join(ROOT, 'public', 'models', 'chars', 'players', 'woc');
const PIN = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'scripts/assets/woc_character/export_split.json'), 'utf8'),
);

/** How a race's colour texture is encoded (see the header). */
const RACE_TEXTURE_KTX = WOC_HAIR_GREY_KTX;

/** The grid (model units: a body about 1.18 tall) every shape move of a body is rounded to. */
const TARGET_GRID = 0.001;
/** The body node every base file carries (woc_character_manifest.ts baseNodes). */
const BODY_NODE = 'Character_Body';
/** How far a source's rest joint may stand from the shipped rig's (model units, about 3 mm). */
const JOINT_TOLERANCE = 0.003;
/** How far a written vertex may land from where the source drew it (model units). */
const VERIFY_TOLERANCE = 0.0006;

// ------------------------------------------------------------------------------------ math

/** The inverse of an affine 4x4 (column-major). */
function invertAffine(m) {
  const a = m[0],
    b = m[1],
    c = m[2];
  const d = m[4],
    e = m[5],
    f = m[6];
  const g = m[8],
    h = m[9],
    k = m[10];
  const det = a * (e * k - f * h) - d * (b * k - c * h) + g * (b * f - c * e);
  if (!(Math.abs(det) > 1e-20)) throw new Error('singular matrix');
  const i = 1 / det;
  const r = [
    (e * k - f * h) * i,
    (c * h - b * k) * i,
    (b * f - c * e) * i,
    0,
    (f * g - d * k) * i,
    (a * k - c * g) * i,
    (c * d - a * f) * i,
    0,
    (d * h - e * g) * i,
    (b * g - a * h) * i,
    (a * e - b * d) * i,
    0,
    0,
    0,
    0,
    1,
  ];
  r[12] = -(r[0] * m[12] + r[4] * m[13] + r[8] * m[14]);
  r[13] = -(r[1] * m[12] + r[5] * m[13] + r[9] * m[14]);
  r[14] = -(r[2] * m[12] + r[6] * m[13] + r[10] * m[14]);
  return r;
}

/** A direction through a matrix's linear part. */
const applyLinear = (m, v) => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2],
];

/** A direction through the TRANSPOSE of a matrix's linear part (what a normal takes through
 *  the inverse of a similarity). */
const applyLinearTranspose = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[4] * v[0] + m[5] * v[1] + m[6] * v[2],
  m[8] * v[0] + m[9] * v[1] + m[10] * v[2],
];

const normalize = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

const maxAbsDiff = (a, b) => a.reduce((worst, v, i) => Math.max(worst, Math.abs(v - b[i])), 0);

// ------------------------------------------------------------------------------------ io

async function makeIo() {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  return new NodeIO()
    .registerExtensions([...ALL_EXTENSIONS, WocLodExtension])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
}

function parseArgs(argv) {
  const opts = {
    out: DEFAULT_OUT,
    base: DEFAULT_OUT,
    tex: 1024,
    lod: true,
    jobs: null,
    report: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--jobs') opts.jobs = argv[++i];
    else if (a === '--out') opts.out = path.resolve(argv[++i]);
    else if (a === '--base') opts.base = path.resolve(argv[++i]);
    else if (a === '--tex') opts.tex = Number(argv[++i]);
    else if (a === '--report') opts.report = path.resolve(argv[++i]);
    else if (a === '--no-lod') opts.lod = false;
    else throw new Error(`unknown argument ${a}`);
  }
  if (!opts.jobs) throw new Error('--jobs <file.json> is required');
  return opts;
}

// ------------------------------------------------------------------------------------ sources

/** The one colour texture a source draws with, as PNG bytes at most `size` on a side. */
async function sourceTexturePng(doc, size, label) {
  const images = new Set();
  for (const mat of doc.getRoot().listMaterials()) {
    const tex = mat.getBaseColorTexture();
    if (tex?.getImage()) images.add(tex);
  }
  if (images.size !== 1)
    throw new Error(`${label}: expected one colour texture, found ${images.size}`);
  const [tex] = images;
  const img = sharp(Buffer.from(tex.getImage()));
  const meta = await img.metadata();
  const side = Math.min(size, Math.max(meta.width, meta.height));
  const png = await img
    .resize(side, side, { fit: 'fill', kernel: 'lanczos3' })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();
  return { png, side };
}

/** The median LINEAR colour of the texels a set of primitives samples at their vertices: the
 *  measured reference a skin tint transfers from (woc_head_look_core.ts). */
async function measuredReference(png, prims) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const channels = [[], [], []];
  const uv = [0, 0];
  for (const prim of prims) {
    const acc = prim.getAttribute('TEXCOORD_0');
    for (let i = 0; i < acc.getCount(); i++) {
      acc.getElement(i, uv);
      const x = Math.min(
        info.width - 1,
        Math.max(0, Math.floor((uv[0] - Math.floor(uv[0])) * info.width)),
      );
      const y = Math.min(
        info.height - 1,
        Math.max(0, Math.floor((uv[1] - Math.floor(uv[1])) * info.height)),
      );
      const at = (y * info.width + x) * info.channels;
      for (let c = 0; c < 3; c++) channels[c].push(lin(data[at + c] / 255));
    }
  }
  return channels.map((list) => {
    if (list.length === 0) return 0;
    list.sort((a, b) => a - b);
    return +list[list.length >> 1].toFixed(4);
  });
}

/** The skin tint's colour key (src/render/characters/woc_head_tint.ts SKIN_BAND_GLSL): a texel
 *  takes the tone only inside a hue band round the reference and under a saturation ceiling.
 *  The key was drawn for human skin; a goblin's is far more saturated and would keep its
 *  paint whatever tone the player picks. */
const SKIN_BAND_HUE = 26;
const SKIN_BAND_SATURATION = 0.76;

function rgbToHsv(r, g, b) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d > 1e-9) {
    if (mx === r) h = ((g - b) / d + 6) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [h * 60, mx > 1e-9 ? d / mx : 0, mx];
}

function hsvToRgb(h, s, v) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

/** The texels a set of primitives draws: their uv triangles filled into a mask of the
 *  texture's size, grown by a texel so a filtered sample at a triangle's edge is covered. */
function uvCoverage(prims, width, height) {
  const mask = new Uint8Array(width * height);
  const a = [0, 0];
  const b = [0, 0];
  const c = [0, 0];
  for (const prim of prims) {
    const uv = prim.getAttribute('TEXCOORD_0');
    const index = prim.getIndices();
    for (let i = 0; i < index.getCount(); i += 3) {
      uv.getElement(index.getScalar(i), a);
      uv.getElement(index.getScalar(i + 1), b);
      uv.getElement(index.getScalar(i + 2), c);
      // a triangle's own tile of the texture (uvs wrap), then texel centres
      const tu = Math.floor(Math.min(a[0], b[0], c[0]));
      const tv = Math.floor(Math.min(a[1], b[1], c[1]));
      const x = [a[0] - tu, b[0] - tu, c[0] - tu].map((u) => u * width);
      const y = [a[1] - tv, b[1] - tv, c[1] - tv].map((v) => v * height);
      const x0 = Math.floor(Math.min(...x)) - 1;
      const x1 = Math.ceil(Math.max(...x)) + 1;
      const y0 = Math.floor(Math.min(...y)) - 1;
      const y1 = Math.ceil(Math.max(...y)) + 1;
      const area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          let inside = Math.abs(area) < 1e-9;
          if (!inside) {
            const cx = px + 0.5;
            const cy = py + 0.5;
            const w0 = ((x[1] - cx) * (y[2] - cy) - (x[2] - cx) * (y[1] - cy)) / area;
            const w1 = ((x[2] - cx) * (y[0] - cy) - (x[0] - cx) * (y[2] - cy)) / area;
            const w2 = 1 - w0 - w1;
            // a texel of slack on every edge, in barycentric terms
            const slack = 1.5 / Math.sqrt(Math.abs(area));
            inside = w0 >= -slack && w1 >= -slack && w2 >= -slack;
          }
          if (!inside) continue;
          const mx = ((px % width) + width) % width;
          const my = ((py % height) + height) % height;
          mask[my * width + mx] = 1;
        }
      }
    }
  }
  return mask;
}

/**
 * Make a texture's skin one the tint takes: every texel the skin primitives draw that sits in
 * the skin's hue band and is more saturated than the key allows is brought down to the
 * ceiling, hue and value kept. The tone a character draws is the player's pick at the
 * texel's own shading, so nothing a player sees is lost; without this the most saturated
 * skins stayed as painted under every tone. Texels only other faces draw (hair, cloth) are
 * never touched. Returns the PNG and how many texels moved.
 */
async function tintableSkinPng(png, reference, skinPrims) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const mask = uvCoverage(skinPrims, info.width, info.height);
  const [refHue] = rgbToHsv(...reference.map((c) => Math.max(c, 0) ** (1 / 2.2)));
  let moved = 0;
  for (let texel = 0; texel < mask.length; texel++) {
    if (!mask[texel]) continue;
    const at = texel * info.channels;
    const [h, sat, v] = rgbToHsv(data[at] / 255, data[at + 1] / 255, data[at + 2] / 255);
    const off = Math.abs(((h - refHue + 540) % 360) - 180);
    if (off > SKIN_BAND_HUE || sat <= SKIN_BAND_SATURATION) continue;
    const [r, g, b] = hsvToRgb(h, SKIN_BAND_SATURATION, v);
    data[at] = Math.round(r * 255);
    data[at + 1] = Math.round(g * 255);
    data[at + 2] = Math.round(b * 255);
    moved++;
  }
  const out = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();
  return { png: out, moved };
}

/** A source's colour texture made ready for the skin tint, with the reference the tint
 *  transfers from: measured on the texels the skin primitives sample, after the fix. */
async function skinReadyTexture(doc, size, label, skinPrims) {
  const source = await sourceTexturePng(doc, size, label);
  const before = await measuredReference(source.png, skinPrims);
  const fixed = await tintableSkinPng(source.png, before, skinPrims);
  const skinRef = await measuredReference(fixed.png, skinPrims);
  return { png: fixed.png, side: source.side, skinRef, skinTexelsMoved: fixed.moved };
}

/** Write one float attribute the way the shipped files hold it. */
function accessor(doc, buffer, type, array, normalized = false) {
  return doc
    .createAccessor()
    .setBuffer(buffer)
    .setType(type)
    .setArray(array)
    .setNormalized(normalized);
}

function colourMaterial(doc, name, texture, like) {
  return doc
    .createMaterial(name)
    .setBaseColorTexture(texture)
    .setRoughnessFactor(like.roughness)
    .setMetallicFactor(0)
    .setDoubleSided(like.doubleSided);
}

// ------------------------------------------------------------------------------------ body

async function buildBody(io, ktx, job, opts) {
  const label = `body ${job.race} ${job.sex}`;
  const src = await io.read(job.src);
  const srcNode = src
    .getRoot()
    .listNodes()
    .find((n) => n.getSkin() && n.getMesh());
  if (!srcNode) throw new Error(`${label}: the source has no skinned mesh`);
  const srcWorld = worldMatrices(nodeTable(src));
  const srcSkin = srcNode.getSkin();
  const srcJoints = srcSkin.listJoints();
  const srcIbm = srcSkin.getInverseBindMatrices();
  const srcNodeWorld = srcWorld.get(srcNode);
  // model = SUM w * (jointWorld * inverseBind) * nodeWorld * p (three's attached bind)
  const srcMats = srcJoints.map((joint, k) =>
    m4.mul(m4.mul(srcWorld.get(joint), srcIbm.getElement(k, [])), srcNodeWorld),
  );

  const base = await io.read(path.join(opts.base, `base_${job.sex}.glb`));
  const baseNode = base
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === BODY_NODE && n.getSkin());
  if (!baseNode) throw new Error(`${label}: base_${job.sex}.glb has no ${BODY_NODE}`);
  const baseWorld = worldMatrices(nodeTable(base));
  const baseSkin = baseNode.getSkin();
  const baseJoints = baseSkin.listJoints();
  const baseIbm = baseSkin.getInverseBindMatrices();
  const baseIndex = new Map(baseJoints.map((joint, k) => [joint.getName(), k]));
  // every joint of the shipped skin maps bind space to model space by the same transform
  const baseNodeWorld = baseWorld.get(baseNode);
  const bind = baseJoints.map((joint, k) =>
    m4.mul(m4.mul(baseWorld.get(joint), baseIbm.getElement(k, [])), baseNodeWorld),
  );
  // (all but the hand slots, whose rest scale was set after the bind: nothing of a body is
  // weighted to one, and the build fails below if a source's is)
  const hips = baseIndex.get('hips');
  if (hips === undefined) throw new Error(`${label}: the shipped rig has no hips`);
  const bindSpace = bind[hips];
  const sharesBindSpace = bind.map((m) => maxAbsDiff(m, bindSpace) <= 1e-4);
  const toBind = invertAffine(bindSpace);

  // the source's rest joints against the shipped rig's
  const remap = srcJoints.map((joint) => {
    const k = baseIndex.get(joint.getName());
    if (k === undefined)
      throw new Error(`${label}: the shipped rig has no bone ${joint.getName()}`);
    return k;
  });
  let worstJoint = 0;
  srcJoints.forEach((joint, k) => {
    const a = m4.position(srcWorld.get(joint));
    const b = m4.position(baseWorld.get(baseJoints[remap[k]]));
    worstJoint = Math.max(worstJoint, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  });
  if (worstJoint > JOINT_TOLERANCE) {
    throw new Error(
      `${label}: a rest joint stands ${worstJoint.toFixed(4)} from the shipped rig's`,
    );
  }

  const like = (() => {
    const mat = baseNode.getMesh().listPrimitives()[0].getMaterial();
    return { roughness: mat.getRoughnessFactor(), doubleSided: mat.getDoubleSided() };
  })();
  const srcSkinPrims = srcNode
    .getMesh()
    .listPrimitives()
    .filter((prim) => prim.getMaterial()?.getName() === 'skin_body');
  const { png, side, skinRef, skinTexelsMoved } = await skinReadyTexture(
    src,
    opts.tex,
    label,
    srcSkinPrims,
  );
  const texture = base.createTexture(`${job.race}_${job.sex}_body`).setMimeType('image/ktx2');
  texture.setImage(new Uint8Array(await ktx.encode(png, RACE_TEXTURE_KTX)));
  base.createExtension(KHRTextureBasisu).setRequired(true);
  const buffer = base.getRoot().listBuffers()[0];

  const mesh = base.createMesh(BODY_NODE);
  const targetNames = srcNode.getMesh().getExtras()?.targetNames ?? [];
  const modelPositions = [];
  const p = [0, 0, 0];
  const n = [0, 0, 0];
  const jn = [0, 0, 0, 0];
  const wt = [0, 0, 0, 0];
  for (const srcPrim of srcNode.getMesh().listPrimitives()) {
    const name = srcPrim.getMaterial()?.getName() ?? '';
    if (name !== 'skin_body' && name !== 'plain_body') {
      throw new Error(
        `${label}: a body material is skin_body or plain_body, not ${JSON.stringify(name)}`,
      );
    }
    const posA = srcPrim.getAttribute('POSITION');
    const nrmA = srcPrim.getAttribute('NORMAL');
    const uvA = srcPrim.getAttribute('TEXCOORD_0');
    const jnA = srcPrim.getAttribute('JOINTS_0');
    const wtA = srcPrim.getAttribute('WEIGHTS_0');
    if (!posA || !nrmA || !uvA || !jnA || !wtA || !srcPrim.getIndices()) {
      throw new Error(
        `${label}: ${name} needs positions, normals, uvs, joints, weights and indices`,
      );
    }
    const count = posA.getCount();
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const joints = new Uint8Array(count * 4);
    const weights = new Float32Array(count * 4);
    const targets = srcPrim.listTargets().map(() => new Float32Array(count * 3));
    const model = [];
    for (let i = 0; i < count; i++) {
      posA.getElement(i, p);
      nrmA.getElement(i, n);
      jnA.getElement(i, jn);
      wtA.getElement(i, wt);
      const sum = wt[0] + wt[1] + wt[2] + wt[3];
      if (!(sum > 0)) throw new Error(`${label}: vertex ${i} of ${name} carries no weight`);
      const at = [0, 0, 0];
      const dir = [0, 0, 0];
      const deltas = targets.map(() => [0, 0, 0]);
      const d = [0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const w = wt[k] / sum;
        if (w === 0) continue;
        const m = srcMats[jn[k]];
        const q = m4.apply(m, p);
        const r = applyLinear(m, n);
        for (let c = 0; c < 3; c++) {
          at[c] += q[c] * w;
          dir[c] += r[c] * w;
        }
        srcPrim.listTargets().forEach((target, t) => {
          target.getAttribute('POSITION').getElement(i, d);
          const moved = applyLinear(m, d);
          for (let c = 0; c < 3; c++) deltas[t][c] += moved[c] * w;
        });
        if (!sharesBindSpace[remap[jn[k]]]) {
          throw new Error(
            `${label}: ${name} is weighted to ${baseJoints[remap[jn[k]]].getName()}, which is outside the body's bind space`,
          );
        }
        joints[i * 4 + k] = remap[jn[k]];
        weights[i * 4 + k] = w;
      }
      model.push(at);
      const local = m4.apply(toBind, at);
      const localN = normalize(applyLinearTranspose(bindSpace, normalize(dir)));
      positions.set(local, i * 3);
      normals.set(localN, i * 3);
      // every shape move on a grid of TARGET_GRID model units: a few millimetres of tuck and
      // centimetres of reshape need no finer, and moves on a grid pack to a fraction of the
      // bytes (every vertex of a body moves in its `base` and `conform` shapes)
      for (const delta of deltas) {
        for (let c = 0; c < 3; c++) delta[c] = Math.round(delta[c] / TARGET_GRID) * TARGET_GRID;
      }
      for (const [t, delta] of deltas.entries()) targets[t].set(applyLinear(toBind, delta), i * 3);
    }
    modelPositions.push(model);
    const index = srcPrim.getIndices().getArray();
    const prim = base
      .createPrimitive()
      .setAttribute('POSITION', accessor(base, buffer, 'VEC3', positions))
      .setAttribute('NORMAL', accessor(base, buffer, 'VEC3', normals))
      .setAttribute('TEXCOORD_0', accessor(base, buffer, 'VEC2', Float32Array.from(uvA.getArray())))
      .setAttribute('JOINTS_0', accessor(base, buffer, 'VEC4', joints))
      .setAttribute('WEIGHTS_0', accessor(base, buffer, 'VEC4', weights))
      .setIndices(
        accessor(
          base,
          buffer,
          'SCALAR',
          count > 65535 ? Uint32Array.from(index) : Uint16Array.from(index),
        ),
      )
      .setMaterial(colourMaterial(base, name, texture, like));
    // (a target's name is its primitive target's: the writer makes the mesh's targetNames
    // from them)
    targets.forEach((delta, t) => {
      prim.addTarget(
        base
          .createPrimitiveTarget(targetNames[t] ?? '')
          .setAttribute('POSITION', accessor(base, buffer, 'VEC3', delta)),
      );
    });
    mesh.addPrimitive(prim);
  }
  // the shared body leaves; its node, skin and rig stay exactly as shipped
  const oldMesh = baseNode.getMesh();
  baseNode.setMesh(mesh);
  oldMesh.dispose();
  await base.transform(prune());
  const lod = await finishGeometry(base, { height: PIN.anatomyTop[job.sex], lod: opts.lod });

  const file = path.join(opts.out, `base_${job.race}_${job.sex}.glb`);
  await io.write(file, base);

  // read back: the same joints in the same order, bound to the shipped rig by ONE transform
  // (so the runtime can rebake the body into the fit's bind space, as it does an armor
  // part), and every vertex where the source drew it
  const written = await io.read(file);
  const shipped = await io.read(path.join(opts.base, `base_${job.sex}.glb`));
  const wNode = written
    .getRoot()
    .listNodes()
    .find((x) => x.getName() === BODY_NODE);
  const sNode = shipped
    .getRoot()
    .listNodes()
    .find((x) => x.getName() === BODY_NODE);
  const wIbm = wNode.getSkin().getInverseBindMatrices().getArray();
  const sIbm = sNode.getSkin().getInverseBindMatrices().getArray();
  const wNames = wNode
    .getSkin()
    .listJoints()
    .map((j) => j.getName())
    .join(',');
  if (
    wNames !==
    sNode
      .getSkin()
      .listJoints()
      .map((j) => j.getName())
      .join(',')
  ) {
    throw new Error(`${label}: the written joint order is not the shipped order`);
  }
  if (wIbm.length !== sIbm.length) throw new Error(`${label}: the written skin lost a joint`);
  let rebind = null;
  for (let k = 0; k * 16 < sIbm.length; k++) {
    const t = m4.mul(
      invertAffine(Array.from(sIbm.subarray(k * 16, k * 16 + 16))),
      Array.from(wIbm.subarray(k * 16, k * 16 + 16)),
    );
    rebind ??= t;
    if (maxAbsDiff(t, rebind) > 1e-4) {
      throw new Error(`${label}: joint ${k} is not bound by the transform the others are`);
    }
  }
  const wWorld = worldMatrices(nodeTable(written));
  const wMats = wNode
    .getSkin()
    .listJoints()
    .map((joint, k) =>
      m4.mul(
        m4.mul(wWorld.get(joint), Array.from(wIbm.subarray(k * 16, k * 16 + 16))),
        wWorld.get(wNode),
      ),
    );
  const cloud = modelPositions.flat();
  let worst = 0;
  for (const prim of wNode.getMesh().listPrimitives()) {
    const posA = prim.getAttribute('POSITION');
    const jnA = prim.getAttribute('JOINTS_0');
    const wtA = prim.getAttribute('WEIGHTS_0');
    // reorder renumbers vertices: check each written vertex against the nearest source one
    const grid = new Map();
    const cell = 0.004;
    const key = (q) =>
      `${Math.floor(q[0] / cell)},${Math.floor(q[1] / cell)},${Math.floor(q[2] / cell)}`;
    for (const q of cloud) {
      const k = key(q);
      const list = grid.get(k);
      if (list) list.push(q);
      else grid.set(k, [q]);
    }
    for (let i = 0; i < posA.getCount(); i++) {
      posA.getElement(i, p);
      jnA.getElement(i, jn);
      wtA.getElement(i, wt);
      const at = [0, 0, 0];
      for (let k = 0; k < 4; k++) {
        if (!wt[k]) continue;
        const q = m4.apply(wMats[jn[k]], p);
        for (let c = 0; c < 3; c++) at[c] += q[c] * wt[k];
      }
      let best = Infinity;
      const cx = Math.floor(at[0] / cell);
      const cy = Math.floor(at[1] / cell);
      const cz = Math.floor(at[2] / cell);
      for (let x = cx - 1; x <= cx + 1; x++)
        for (let y = cy - 1; y <= cy + 1; y++)
          for (let z = cz - 1; z <= cz + 1; z++)
            for (const q of grid.get(`${x},${y},${z}`) ?? [])
              best = Math.min(best, Math.hypot(q[0] - at[0], q[1] - at[1], q[2] - at[2]));
      worst = Math.max(worst, best);
    }
  }
  if (!(worst <= VERIFY_TOLERANCE)) {
    throw new Error(`${label}: a written vertex lands ${worst.toFixed(5)} from the source`);
  }
  const lodCheck = await verifyLods(io, file, lod);
  const tris = wNode
    .getMesh()
    .listPrimitives()
    .reduce((sum, prim) => sum + prim.getIndices().getCount() / 3, 0);
  return {
    file: path.relative(ROOT, file),
    bytes: fs.statSync(file).size,
    triangles: tris,
    texture: side,
    targets: targetNames,
    worstJoint: +worstJoint.toFixed(5),
    worstVertex: +worst.toFixed(6),
    skinRef,
    skinTexelsMoved,
    lod: lodCheck,
  };
}

// ------------------------------------------------------------------------------------ main

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const jobs = JSON.parse(fs.readFileSync(opts.jobs, 'utf8'));
  const io = await makeIo();
  const ktx = createKtxEncoder({
    repoRoot: ROOT,
    cacheDir: path.join(ROOT, 'tmp', 'woc_races', 'ktx-cache'),
  });
  const report = { bodies: [] };
  for (const job of jobs.bodies ?? []) {
    const row = { race: job.race, sex: job.sex, ...(await buildBody(io, ktx, job, opts)) };
    report.bodies.push(row);
    console.log(
      `body ${job.race} ${job.sex}: ${row.file} ${(row.bytes / 1024).toFixed(0)} KB, ${row.triangles} tris, skin ${row.skinRef.join(', ')}`,
    );
  }
  const reportFile = opts.report ?? path.join(ROOT, 'tmp', 'woc_races', 'races-report.json');
  fs.mkdirSync(path.dirname(reportFile), { recursive: true });
  fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`report: ${path.relative(ROOT, reportFile)}`);
}

await main();
