// Build the races' own faces for the WOC player character: one sculpted head per race and
// body type (an orc's, a goblin's, a gnome's), worn with the human head's hairstyles and
// facial hair fitted to it (src/render/characters/woc_race_face_core.ts).
//
//   public/models/chars/players/woc/head_type_<oa|ob|ga|gb|na|nb>_core.glb
//       the race's head file: ONE piece, WocHead_<TYPE>_base, hung on the head bone like
//       every head piece (a `head` node whose child is the piece, its transform the head
//       bone's rest place undone), on two materials over one texture: `skin_head` (the faces
//       the skin tone takes) and `plain_head` (eyes, teeth, tusks, inner ears: never tinted).
//       Its mesh is simplified seam-aware to FACE_TRIANGLES (the paint keeps the generator's
//       own layout), its texture encoded once to KTX2 UASTC (the head library's colour
//       settings), and its geometry finished as a race file's one surface (race_lod.mjs: mid
//       and far index lists measured against the fit's body height, then meshopt), read back
//       and held to the deviations it records. It carries the creator's face features
//       (race_face_features.mjs): the human head's face sliders under their own morph names,
//       one shape for every face part variant the human head of its body type offers, what
//       armour tucks in (its ears folded under a helm, `WR_Ears_folded`, and its neck drawn in
//       under a collar, `WR_Neck_tucked`), and its eyeballs as a third material, `eye_head`,
//       so the eye colour takes the iris.
//   src/render/characters/woc_race_face_fit.generated.ts
//       per race head type: how far the race's head stands out from the human head's in every
//       direction from a point inside the skull (a ratio on a latitude and longitude grid,
//       smoothed), so a human hairstyle or beard sits on the race's scalp and jaw; how much
//       higher its crown stands; the measured skin its paint maps the skin tone from; and its
//       eyeballs' reference colour (what the eye colour layer reads the iris against).
//
// Inputs: a jobs file naming each source face (a Blender build of a Tripo head: the piece
// under a `head` node at the head bone's rest place, float positions, a PNG texture, and the
// report with its measured skin):
//   { "faces": [{ "type": "oa", "fit": "male", "src": "/abs/head.glb",
//                 "report": "/abs/head_report.json" }] }
//
//   KTX_BIN=<dir holding ktx> node scripts/assets/woc_character/build_woc_race_faces.mjs \
//     --jobs <file.json> [--out dir] [--no-pack] [--blender-out dir]
//
// --blender-out writes each packed face again with its paint as PNG and its morphs, before
// the paint is encoded (a copy Blender opens, shape keys and all).
//
// After a build: node scripts/build_media_manifest.mjs generate, then re-pin the size rows of
// tests/woc_character_size_budget.test.ts and the file list of tests/woc_race_files.test.ts.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { createKtxEncoder, encoderSettings } from './ktx_encode.mjs';
import {
  eyeReference,
  eyeTriangles,
  humanLandmarks,
  humanPiercingAnchors,
  RACE_FACE_DROP,
  RACE_FACE_HINTS,
  RACE_PIERCING_SITES,
  raceFaceMorphNames,
  raceFaceMorphs,
  raceLandmarks,
  racePiercingSites,
} from './race_face_features.mjs';
import { finishGeometry, verifyLods } from './race_lod.mjs';
import { WocLodExtension } from './woc_lod_extension.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DEFAULT_OUT = path.join(ROOT, 'public', 'models', 'chars', 'players', 'woc');
const DATA = path.join(ROOT, 'src', 'render', 'characters', 'woc_race_face_fit.generated.ts');
/** The fit's body height the level-of-detail lists are measured against (woc_armor_core.ts
 *  WOC_ANATOMY_TOP). */
const LOD_HEIGHT = { male: 1.1806127832469875, female: 1.1940103157300836 };
/** The ratio grid: rows of latitude from straight down to straight up, columns of longitude
 *  from straight back round through the front. */
const LAT = 24;
const LON = 48;
/** The ratio a direction may take (a race head is never under half or over twice the human
 *  head's reach in any direction). */
const LOWEST = 0.5;
const HIGHEST = 2.2;
/** Ratios are stored as 16 bit integers over [LOWEST, HIGHEST]. */
const STEPS = 65535;
/** The triangles a face ships at its full level (the generator's own layout is kept and the
 *  mesh simplified seam-aware, so its paint never tears). */
const FACE_TRIANGLES = 6000;

const args = process.argv.slice(2);
const flag = (key, fallback) => {
  const at = args.indexOf(`--${key}`);
  return at < 0 ? fallback : args[at + 1];
};
const jobs = JSON.parse(readFileSync(flag('jobs', ''), 'utf8')).faces;
const out = flag('out', DEFAULT_OUT);
const pack = !args.includes('--no-pack');
const blenderOut = flag('blender-out', null);

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.ERROR))
  .registerExtensions([...ALL_EXTENSIONS, WocLodExtension])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const ktx = createKtxEncoder({
  repoRoot: ROOT,
  cacheDir: path.join(ROOT, 'tmp', 'woc_races', 'ktx-cache'),
});

// ---------------------------------------------------------------------------- matrices
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
function invert(m) {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10,
    b01 = a00 * a12 - a02 * a10,
    b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11,
    b04 = a01 * a13 - a03 * a11,
    b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30,
    b07 = a20 * a32 - a22 * a30,
    b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31,
    b10 = a21 * a33 - a23 * a31,
    b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  const d = 1 / det;
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * d,
    (a02 * b10 - a01 * b11 - a03 * b09) * d,
    (a31 * b05 - a32 * b04 + a33 * b03) * d,
    (a22 * b04 - a21 * b05 - a23 * b03) * d,
    (a12 * b08 - a10 * b11 - a13 * b07) * d,
    (a00 * b11 - a02 * b08 + a03 * b07) * d,
    (a32 * b02 - a30 * b05 - a33 * b01) * d,
    (a20 * b05 - a22 * b02 + a23 * b01) * d,
    (a10 * b10 - a11 * b08 + a13 * b06) * d,
    (a01 * b08 - a00 * b10 - a03 * b06) * d,
    (a30 * b04 - a31 * b02 + a33 * b00) * d,
    (a21 * b02 - a20 * b04 - a23 * b00) * d,
    (a11 * b07 - a10 * b09 - a12 * b06) * d,
    (a00 * b09 - a01 * b07 + a02 * b06) * d,
    (a31 * b01 - a30 * b03 - a32 * b00) * d,
    (a20 * b03 - a21 * b01 + a22 * b00) * d,
  ];
}
const apply = (m, x, y, z) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];

/** One piece's triangles in its file's head bone space: a flat array of 9 floats each. */
async function pieceTriangles(file, name) {
  const doc = await io.read(file);
  const nodes = doc.getRoot().listNodes();
  const head = nodes.find((n) => n.getName() === 'head');
  const node = nodes.find((n) => n.getName() === name);
  if (!head || !node) throw new Error(`${file}: no head node or no ${name}`);
  const m = mul(invert(head.getWorldMatrix()), node.getWorldMatrix());
  const tris = [];
  const el = [0, 0, 0];
  for (const prim of node.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const idx = prim.getIndices();
    const at = (i) => {
      pos.getElement(i, el);
      return apply(m, el[0], el[1], el[2]);
    };
    const count = idx ? idx.getCount() : pos.getCount();
    for (let t = 0; t + 2 < count; t += 3) {
      const [i0, i1, i2] = idx
        ? [idx.getScalar(t), idx.getScalar(t + 1), idx.getScalar(t + 2)]
        : [t, t + 1, t + 2];
      tris.push(...at(i0), ...at(i1), ...at(i2));
    }
  }
  return Float64Array.from(tris);
}

function bounds(tris) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], tris[i + k]);
      hi[k] = Math.max(hi[k], tris[i + k]);
    }
  }
  return { lo, hi };
}

/** The nearest hit of a ray from `o` along `d` on a triangle soup (Moller-Trumbore), or null. */
function nearestHit(tris, o, d) {
  let best = Infinity;
  for (let i = 0; i < tris.length; i += 9) {
    const e1x = tris[i + 3] - tris[i],
      e1y = tris[i + 4] - tris[i + 1],
      e1z = tris[i + 5] - tris[i + 2];
    const e2x = tris[i + 6] - tris[i],
      e2y = tris[i + 7] - tris[i + 1],
      e2z = tris[i + 8] - tris[i + 2];
    const px = d[1] * e2z - d[2] * e2y,
      py = d[2] * e2x - d[0] * e2z,
      pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const tx = o[0] - tris[i],
      ty = o[1] - tris[i + 1],
      tz = o[2] - tris[i + 2];
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y,
      qy = tz * e1x - tx * e1z,
      qz = tx * e1y - ty * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 1e-6 && t < best) best = t;
  }
  return Number.isFinite(best) ? best : null;
}

/** A grid cell's direction: latitude from straight down (row 0) to straight up, longitude
 *  from straight back (column 0) round through the front (z forward, x to the left). */
function direction(row, col) {
  const lat = -Math.PI / 2 + ((row + 0.5) / LAT) * Math.PI;
  const lon = -Math.PI + ((col + 0.5) / LON) * 2 * Math.PI;
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}

/** A named node's vertices in its file's head bone space, as [x, y, z] (null if none). */
function nodeVertices(doc, name) {
  const nodes = doc.getRoot().listNodes();
  const head = nodes.find((n) => n.getName() === 'head');
  const node = nodes.find((n) => n.getName() === name);
  if (!head || !node?.getMesh()) return null;
  const m = mul(invert(head.getWorldMatrix()), node.getWorldMatrix());
  const out = [];
  const el = [0, 0, 0];
  for (const prim of node.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, el);
      out.push(apply(m, el[0], el[1], el[2]));
    }
  }
  return out;
}

/** A place of the human head carried onto the race's by the fit (its ratio, read bilinearly
 *  off the grid, along its line from the human middle, from the race's middle). */
function fitPoint(p, centre, raceCentre, grid) {
  const d = [p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]];
  const r = Math.hypot(d[0], d[1], d[2]);
  if (r < 1e-9) return [...raceCentre];
  const lat = Math.asin(Math.max(-1, Math.min(1, d[1] / r)));
  const lon = Math.atan2(d[0], d[2]);
  const fr = ((lat + Math.PI / 2) / Math.PI) * LAT - 0.5;
  const fc = ((lon + Math.PI) / (2 * Math.PI)) * LON - 0.5;
  const r0 = Math.floor(fr);
  const c0 = Math.floor(fc);
  const at = (row, col) =>
    grid[Math.min(LAT - 1, Math.max(0, row)) * LON + (((col % LON) + LON) % LON)];
  const tr = fr - r0;
  const tc = fc - c0;
  const ratio =
    (at(r0, c0) * (1 - tc) + at(r0, c0 + 1) * tc) * (1 - tr) +
    (at(r0 + 1, c0) * (1 - tc) + at(r0 + 1, c0 + 1) * tc) * tr;
  return [0, 1, 2].map((k) => raceCentre[k] + d[k] * ratio);
}

/**
 * The creator's face features on a race face (race_face_features.mjs): its landmarks, its
 * eyeballs and their reference colour, and (with `mutate`) the eyeballs moved to a material of
 * their own and every morph added to every primitive. Returns the eye reference (linear) and
 * where the human head's piercings settle on the race's face (`humanSites`: the human
 * pieces' middles by site; `humanAnchors`: where each goes through its part). `hints` are the
 * face type's RACE_FACE_HINTS (raceLandmarks').
 */
async function addFaceFeatures(
  doc,
  { type, source, humanLm, humanSites, humanAnchors, toRace, hit, raceMiddle, skin, hints, mutate },
) {
  const mesh = doc.getRoot().listMeshes()[0];
  const nodes = doc.getRoot().listNodes();
  const head = nodes.find((n) => n.getName() === 'head');
  const node = nodes.find((n) => n.getMesh() === mesh);
  if (!head || !node) throw new Error(`${type}: no head node or no face node`);
  const m = mul(invert(head.getWorldMatrix()), node.getWorldMatrix());
  const back = invert(m);
  const prims = mesh.listPrimitives();
  const named = (name) => prims.find((p) => p.getMaterial()?.getName() === name);
  const skinPrim = named('skin_head');
  const plainPrim = named('plain_head');
  if (!skinPrim || !plainPrim) throw new Error(`${type}: the face needs skin_head and plain_head`);
  const placesOf = (prim) => {
    const pos = prim.getAttribute('POSITION');
    const el = [0, 0, 0];
    const out = [];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, el);
      out.push(apply(m, el[0], el[1], el[2]));
    }
    return out;
  };
  const skinPlaces = placesOf(skinPrim);
  const plainPlaces = placesOf(plainPrim);
  // the surfaces' own normals in the same space (through the inverse transpose), unit length
  const normalsOf = (prim) => {
    const nor = prim.getAttribute('NORMAL');
    if (!nor) throw new Error(`${type}: a face surface has no normals`);
    const el = [0, 0, 0];
    const out = [];
    for (let i = 0; i < nor.getCount(); i++) {
      nor.getElement(i, el);
      const n = [0, 1, 2].map(
        (r) => back[r * 4] * el[0] + back[r * 4 + 1] * el[1] + back[r * 4 + 2] * el[2],
      );
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      out.push(n.map((v) => v / l));
    }
    return out;
  };
  const lm = raceLandmarks({
    verts: [...skinPlaces, ...plainPlaces],
    plain: [...skinPlaces.map(() => false), ...plainPlaces.map(() => true)],
    human: humanLm,
    toRace,
    hit,
    raceMiddle,
    hints,
  });
  // the paint, to sample the eyeballs
  const texture = plainPrim.getMaterial().getBaseColorTexture();
  if (!texture?.getImage()) throw new Error(`${type}: the face has no paint`);
  const { data, info } = await sharp(Buffer.from(texture.getImage()))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sample = (u, v) => {
    const x = Math.min(info.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * info.width)));
    const y = Math.min(info.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * info.height)));
    const at = (y * info.width + x) * 4;
    return [data[at], data[at + 1], data[at + 2]];
  };
  // the eyeballs, off either surface (an amber iris can sit in the skin's hue band)
  const pickedOf = new Map();
  const samples = [];
  for (const [prim, places] of [
    [skinPrim, skinPlaces],
    [plainPrim, plainPlaces],
  ]) {
    const index = prim.getIndices().getArray();
    const uvs = prim.getAttribute('TEXCOORD_0');
    const el2 = [0, 0];
    const uvOf = (i) => {
      uvs.getElement(i, el2);
      return [el2[0], el2[1]];
    };
    const found = eyeTriangles({
      count: index.length / 3,
      tri: (t) => ({
        p: [0, 1, 2].map((k) => places[index[t * 3 + k]]),
        uv: [0, 1, 2].map((k) => uvOf(index[t * 3 + k])),
      }),
      sample,
      skin,
      lm,
    });
    pickedOf.set(prim, new Set(found.triangles));
    samples.push(...found.samples);
  }
  const ref = eyeReference(samples);
  const eyeCount = [...pickedOf.values()].reduce((sum, set) => sum + set.size, 0);
  // the top of each eyeball (the brow piercing keeps clear of it), off the picked triangles
  const eyeTops = [-Infinity, -Infinity];
  for (const [prim, places] of [
    [skinPrim, skinPlaces],
    [plainPrim, plainPlaces],
  ]) {
    const index = prim.getIndices().getArray();
    for (const t of pickedOf.get(prim) ?? []) {
      for (let k = 0; k < 3; k++) {
        const p = places[index[t * 3 + k]];
        const side = p[0] >= lm.mid ? 0 : 1;
        eyeTops[side] = Math.max(eyeTops[side], p[1]);
      }
    }
  }
  console.log(
    `${type}: features: eye spacing ${lm.spacing.toFixed(4)}, mouth ${lm.mouth.map((v) => v.toFixed(3)).join(',')}, brows ${[lm.browA, lm.browB].map((b) => b.map((v) => v.toFixed(3)).join(',')).join(' | ')}, eye tops ${eyeTops.map((v) => v.toFixed(3)).join(' | ')}, nose ${lm.tip.map((v) => v.toFixed(3)).join(',')}, ears ${[lm.earA, lm.earB].map((e) => `${e.root.map((v) => v.toFixed(3)).join(',')} -> ${e.tip.map((v) => v.toFixed(3)).join(',')}`).join(' | ')}, neck cut ${lm.neck.lowest.toFixed(3)} middle z ${lm.neck.z.toFixed(3)} half depth ${lm.neck.depth.toFixed(3)}, ${eyeCount} eyeball triangles, eye ref ${ref.join(', ')}`,
  );
  // the shapes keep the brows off the eyes by these (race_face_features.mjs raceFaceMorphs)
  lm.eyeTops = eyeTops;
  // the human head's piercings, settled on the race's own parts
  const piercings = racePiercingSites({
    letter: source,
    human: humanLm,
    sites: humanSites,
    anchors: humanAnchors,
    toRace,
    lm,
    verts: [...skinPlaces, ...plainPlaces],
    normals: [...normalsOf(skinPrim), ...normalsOf(plainPrim)],
    hit,
    eyeTop: (x) => eyeTops[x >= lm.mid ? 0 : 1],
    warn: (message) => console.warn(`${type}: piercing ${message}`),
  });
  console.log(
    `${type}: piercings ${Object.entries(piercings)
      .map(([site, p]) => `${site} ${p.map((v) => v.toFixed(3)).join(',')}`)
      .join(' | ')}`,
  );
  if (!mutate) return { eye: ref, piercings };
  if (eyeCount < 8) throw new Error(`${type}: only ${eyeCount} eyeball triangles`);
  // the eyeballs as a primitive of their own, on a copy of the plain material named eye_head
  const semantics = plainPrim.listSemantics();
  const columns = new Map(semantics.map((semantic) => [semantic, []]));
  const eyeIndex = [];
  for (const [prim, picked] of pickedOf) {
    const index = prim.getIndices().getArray();
    const used = new Map();
    const keep = [];
    for (let t = 0; t < index.length / 3; t++) {
      const tri = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
      if (!picked.has(t)) {
        keep.push(...tri);
        continue;
      }
      for (const v of tri) {
        if (!used.has(v)) {
          used.set(v, columns.get(semantics[0]).length);
          for (const semantic of semantics) {
            const src = prim.getAttribute(semantic);
            if (!src) throw new Error(`${type}: ${semantic} is on one surface and not the other`);
            const el = new Array(src.getElementSize()).fill(0);
            src.getElement(v, el);
            columns.get(semantic).push(el);
          }
        }
        eyeIndex.push(used.get(v));
      }
    }
    prim.getIndices().setArray(Uint32Array.from(keep));
  }
  const eyePrim = doc.createPrimitive();
  for (const semantic of semantics) {
    const src = plainPrim.getAttribute(semantic);
    const rows = columns.get(semantic);
    const size = src.getElementSize();
    const ArrayType = src.getArray().constructor;
    const arr = new ArrayType(rows.length * size);
    rows.forEach((el, i) => {
      for (let k = 0; k < size; k++) arr[i * size + k] = el[k];
    });
    eyePrim.setAttribute(
      semantic,
      doc
        .createAccessor(`${semantic}_eye`)
        .setType(src.getType())
        .setArray(arr)
        .setNormalized(src.getNormalized()),
    );
  }
  eyePrim.setIndices(
    doc.createAccessor('eye_index').setType('SCALAR').setArray(Uint32Array.from(eyeIndex)),
  );
  eyePrim.setMaterial(plainPrim.getMaterial().clone().setName('eye_head'));
  mesh.addPrimitive(eyePrim);
  // every morph on every primitive, in the head bone's space carried into the piece's own
  const names = raceFaceMorphNames(source);
  for (const prim of [skinPrim, eyePrim, plainPrim]) {
    const places = placesOf(prim);
    for (const { name, moves } of raceFaceMorphs(source, places, lm)) {
      const local = new Float32Array(moves.length);
      for (let i = 0; i < moves.length; i += 3) {
        const x = moves[i];
        const y = moves[i + 1];
        const z = moves[i + 2];
        local[i] = back[0] * x + back[4] * y + back[8] * z;
        local[i + 1] = back[1] * x + back[5] * y + back[9] * z;
        local[i + 2] = back[2] * x + back[6] * y + back[10] * z;
      }
      const target = doc.createPrimitiveTarget(name);
      target.setAttribute(
        'POSITION',
        doc.createAccessor(`${name}_move`).setType('VEC3').setArray(local),
      );
      prim.addTarget(target);
    }
  }
  mesh.setExtras({ ...(mesh.getExtras() ?? {}), targetNames: names });
  mesh.setWeights(names.map(() => 0));
  return { eye: ref, piercings };
}

/** The middle of a skull: the mean of its surface above `y` and within `half` of the
 *  midline (no ears), as triangle corners. */
function craniumMiddle(tris, y, half) {
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < tris.length; i += 3) {
    if (tris[i + 1] < y || Math.abs(tris[i]) > half) continue;
    sum[0] += tris[i];
    sum[1] += tris[i + 1];
    sum[2] += tris[i + 2];
    n++;
  }
  return sum.map((v) => v / Math.max(1, n));
}

/** The smoothed ratio grid of the race head's reach (from `raceCentre`) over the human
 *  head's (from `centre`), direction by direction. */
function ratioGrid(human, race, centre, raceCentre) {
  const raw = new Float64Array(LAT * LON).fill(Number.NaN);
  for (let r = 0; r < LAT; r++) {
    for (let c = 0; c < LON; c++) {
      const d = direction(r, c);
      const h = nearestHit(human, centre, d);
      const x = nearestHit(race, raceCentre, d);
      if (h !== null && x !== null && h > 1e-3) raw[r * LON + c] = x / h;
    }
  }
  const at = (g, r, c) => g[Math.min(LAT - 1, Math.max(0, r)) * LON + (((c % LON) + LON) % LON)];
  // holes (an eye socket, the open neck) take their known neighbours' mean, outward in rings
  let grid = Float64Array.from(raw);
  for (let pass = 0; pass < LAT + LON; pass++) {
    let open = 0;
    const next = Float64Array.from(grid);
    for (let r = 0; r < LAT; r++) {
      for (let c = 0; c < LON; c++) {
        if (!Number.isNaN(grid[r * LON + c])) continue;
        let sum = 0,
          n = 0;
        for (const [dr, dc] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const v = at(grid, r + dr, c + dc);
          if (!Number.isNaN(v)) {
            sum += v;
            n++;
          }
        }
        if (n > 0) next[r * LON + c] = sum / n;
        else open++;
      }
    }
    grid = next;
    if (open === 0) break;
  }
  for (let i = 0; i < grid.length; i++) if (Number.isNaN(grid[i])) grid[i] = 1;
  // a 3 x 3 median takes off single spikes (a nose tip, a tusk); then a few passes of a soft
  // blur, so the map has no crease for a hairstyle to show
  const median = new Float64Array(grid.length);
  for (let r = 0; r < LAT; r++) {
    for (let c = 0; c < LON; c++) {
      const w = [];
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) w.push(at(grid, r + dr, c + dc));
      w.sort((a, b) => a - b);
      median[r * LON + c] = w[4];
    }
  }
  grid = median;
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float64Array(grid.length);
    for (let r = 0; r < LAT; r++) {
      for (let c = 0; c < LON; c++) {
        let sum = 0,
          wsum = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const w = (dr === 0 ? 2 : 1) * (dc === 0 ? 2 : 1);
            sum += w * at(grid, r + dr, c + dc);
            wsum += w;
          }
        }
        next[r * LON + c] = sum / wsum;
      }
    }
    grid = next;
  }
  // straight down and straight up are one direction each: the rows nearest a pole take their
  // own mean (wholly on the polar row, half on the next), so the map is single-valued there
  for (const [row, share] of [
    [0, 1],
    [1, 0.5],
    [LAT - 1, 1],
    [LAT - 2, 0.5],
  ]) {
    let mean = 0;
    for (let c = 0; c < LON; c++) mean += grid[row * LON + c];
    mean /= LON;
    for (let c = 0; c < LON; c++) {
      grid[row * LON + c] += (mean - grid[row * LON + c]) * share;
    }
  }
  return grid.map((v) => Math.min(HIGHEST, Math.max(LOWEST, v)));
}

/** Little-endian 16 bit ratios, base64. */
function encodeRatios(grid) {
  const bytes = Buffer.alloc(grid.length * 2);
  for (let i = 0; i < grid.length; i++) {
    bytes.writeUInt16LE(Math.round(((grid[i] - LOWEST) / (HIGHEST - LOWEST)) * STEPS), i * 2);
  }
  return bytes.toString('base64');
}

const round = (v, digits = 5) => Number(v.toFixed(digits));
const rows = [];
const humanDocs = new Map();
for (const job of jobs) {
  const type = job.type;
  const T = type.toUpperCase();
  const source = job.fit === 'male' ? 'a' : 'b';
  const dest = path.join(out, `head_type_${type}_core.glb`);
  // the fit first: the features ride it
  const humanCore = path.join(out, `head_type_${source}_core.glb`);
  const human = await pieceTriangles(humanCore, `WocHead_${source.toUpperCase()}_base`);
  const race = await pieceTriangles(job.src, `WocHead_${T}_base`);
  const hb = bounds(human);
  const rb = bounds(race);
  // inside the human skull: halfway across, at about eye height, halfway front to back; the
  // race's own middle is that point carried by how far the race's cranium stands from the
  // human's (its sculpt sits on the neck its own way: an orc's head forward of the human's)
  const centre = [
    (hb.lo[0] + hb.hi[0]) / 2,
    hb.lo[1] + 0.6 * (hb.hi[1] - hb.lo[1]),
    (hb.lo[2] + hb.hi[2]) / 2,
  ];
  const hm = craniumMiddle(human, centre[1], 0.05);
  const rm = craniumMiddle(race, centre[1], 0.05);
  const shift = [0, rm[1] - hm[1], rm[2] - hm[2]];
  const raceCentre = centre.map((v, k) => v + shift[k]);
  const grid = ratioGrid(human, race, centre, raceCentre);
  const report = job.report ? JSON.parse(readFileSync(job.report, 'utf8')) : null;
  const skin = report?.skin_ref_linear ?? null;
  if (!skin) throw new Error(`${type}: no measured skin (skin_ref_linear) in its report`);
  if (!humanDocs.has(source)) humanDocs.set(source, await io.read(humanCore));
  const humanDoc = humanDocs.get(source);
  const humanLm = humanLandmarks((name) => nodeVertices(humanDoc, name), source);
  // the human head's piercings, each its piece's middle (an ear's named for its own ear's side)
  const humanSites = {};
  for (const site of RACE_PIERCING_SITES) {
    const v = nodeVertices(humanDoc, `WocHead_${source.toUpperCase()}_piercing_${site}`);
    if (!v || v.length === 0) throw new Error(`human head ${source}: no ${site} piercing`);
    const sum = v.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]);
    humanSites[site] = sum.map((c) => c / v.length);
  }
  for (const [site, ear] of [
    ['lobe_l', 'A'],
    ['rim_l', 'A'],
    ['lobe_r', 'B'],
    ['rim_r', 'B'],
  ]) {
    const at = humanSites[site];
    const mine = humanLm[`ear${ear}`];
    const other = humanLm[`ear${ear === 'A' ? 'B' : 'A'}`];
    const d = (p) => Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
    if (d(mine) > d(other)) throw new Error(`human head ${source}: ${site} is on the other ear`);
  }
  const humanAnchors = humanPiercingAnchors(
    (name) => nodeVertices(humanDoc, name),
    source,
    humanSites,
  );
  const doc = await io.read(job.src);
  // down to the triangle budget first, seam-aware (the paint's layout is the generator's).
  // With --no-pack too: the eyeballs' reference is measured off the triangles that ship, so a
  // fit-only run must read the same ones a pack does
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) tris += (prim.getIndices()?.getCount() ?? 0) / 3;
  }
  if (tris > FACE_TRIANGLES) {
    await doc.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: FACE_TRIANGLES / tris, error: 0.004 }),
    );
  }
  const {
    eye,
    piercings,
    lm: faceLm,
  } = await addFaceFeatures(doc, {
    type,
    source,
    humanLm,
    humanSites,
    humanAnchors,
    toRace: (p) => fitPoint(p, centre, raceCentre, grid),
    hit: (o, d) => nearestHit(race, o, d),
    raceMiddle: raceCentre,
    skin,
    hints: RACE_FACE_HINTS[type] ?? {},
    mutate: pack,
  });
  // seated lower than its sculpt (RACE_FACE_DROP): the face down the head bone's own up, its
  // features read where it was seated, so the fit's race middle (and with it everything the fit
  // carries), its crown and its piercings go down with it; the ratios, measured from that
  // middle, are the same. Its neck goes down whole too, its cut deeper inside the body's
  // (easing it to none at the cut looked no better and left the neck tuck's shapes on a
  // squashed neck)
  const drop = RACE_FACE_DROP[type] ?? 0;
  if (drop) {
    const piece = doc
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === `WocHead_${T}_base`);
    if (!piece || piece.getParentNode()?.getName() !== 'head') {
      throw new Error(`${type}: a drop needs the face piece right under its head node`);
    }
    const t = piece.getTranslation();
    piece.setTranslation([t[0], t[1] - drop, t[2]]);
    shift[1] -= drop;
    for (const site of RACE_PIERCING_SITES) piercings[site][1] -= drop;
  }
  if (pack) {
    if (blenderOut) await io.write(path.join(blenderOut, `head_type_${type}_features.glb`), doc);
    // its paint, once, to KTX2 (the head library's colour settings)
    for (const texture of doc.getRoot().listTextures()) {
      const image = texture.getImage();
      if (!image || texture.getMimeType() === 'image/ktx2') continue;
      // (the encoder reads a PNG: a JPEG paint is decoded first)
      const png =
        texture.getMimeType() === 'image/png'
          ? Buffer.from(image)
          : await sharp(Buffer.from(image)).png().toBuffer();
      texture.setImage(new Uint8Array(await ktx.encode(png, encoderSettings('color', 'high'))));
      texture.setMimeType('image/ktx2');
    }
    doc.createExtension(KHRTextureBasisu).setRequired(true);
    await doc.transform(prune());
    // the eyeballs keep every triangle at every level (the eye colour draws on them)
    const lodReport = await finishGeometry(doc, {
      height: LOD_HEIGHT[job.fit],
      lod: true,
      lock: (material) => material === 'eye_head',
    });
    await io.write(dest, doc);
    await verifyLods(io, dest, lodReport);
  }
  const row = {
    type,
    centre: centre.map((v) => round(v)),
    shift: shift.map((v) => round(v)),
    crownRise: round(rb.hi[1] - drop - hb.hi[1]),
    skin: skin.map((v) => round(v, 4)),
    eye: eye.map((v) => round(v, 4)),
    piercings: Object.fromEntries(
      RACE_PIERCING_SITES.map((site) => [site, piercings[site].map((v) => round(v, 4))]),
    ),
    ratios: encodeRatios(grid),
    drop,
  };
  rows.push(row);
  const top = grid.slice((LAT - 4) * LON, LAT * LON);
  console.log(
    `${type}: shift ${row.shift.join(', ')}, crown ${row.crownRise >= 0 ? '+' : ''}${row.crownRise}, ratio ${Math.min(...grid).toFixed(2)} to ${Math.max(...grid).toFixed(2)} (crown ${(top.reduce((a, b) => a + b, 0) / top.length).toFixed(2)}), skin ${row.skin.join(', ')}`,
  );
}

const body = rows
  .map(
    (r) => `  ${r.type}: {
    centre: [${r.centre.join(', ')}],
    shift: [${r.shift.join(', ')}],
    crownRise: ${r.crownRise},
    skin: [${r.skin.join(', ')}],
    eye: [${r.eye.join(', ')}],
    piercings: {
${RACE_PIERCING_SITES.map((site) => `      ${site}: [${r.piercings[site].join(', ')}],`).join('\n')}
    },
    ratios:
      '${r.ratios.match(/.{1,92}/g).join("' +\n      '")}',${r.drop ? `\n    drop: ${r.drop},` : ''}
  },`,
  )
  .join('\n');
writeFileSync(
  DATA,
  `// The races' own faces fitted to the human head: written by
// scripts/assets/woc_character/build_woc_race_faces.mjs from the shipped human head files and
// each race's source face. Do not edit by hand: rebuild the faces.
//
// Per race head type: \`centre\`, a point inside the human skull (the head bone's space) every
// human reach is measured from, and \`shift\`, where the race's own middle stands from it (the
// race's reach is measured from there); \`ratios\`, how far the race's head reaches in each
// direction over the human head's (a ${LAT} by ${LON} latitude and longitude grid, rows from straight down to
// straight up, columns from straight back round through the front; little-endian 16 bit
// steps over [${LOWEST}, ${HIGHEST}], base64); \`crownRise\`, how much higher its crown stands
// than the human head's; \`skin\`, the median linear colour of its paint's skin faces (what
// the skin tone is mapped from); \`eye\`, its eyeballs' reference (linear: the eye colour
// layer takes what is clearly more saturated than it, the iris); \`piercings\`, where the middle
// of each of the human head's piercings settles on the race's own parts (the head bone's
// space); \`drop\`, how far a face sits lower than its sculpt was seated (already in its
// shift, crown and piercings; armour that wraps the head takes it only round the head).
import type { WocRaceFaceFit } from './woc_race_face_core';

export const WOC_RACE_FACE_FITS: Readonly<Record<string, WocRaceFaceFit>> = {
${body}
};
`,
);
console.log(`wrote ${path.relative(ROOT, DATA)} (${rows.length} faces)`);
