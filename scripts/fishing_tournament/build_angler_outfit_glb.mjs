// Builds the Master Baiter Invitational Master's outfit: a skinned clothing set on the
// WOC male rig, written to public/models/chars/npc/angler_outfit_male.glb.
//
//   a red and cream flannel shirt   torso and arms down to the wrists
//   a khaki fishing vest            over the chest and back, with pocket flaps
//   chest waders, olive rubber      hips, legs and the belly, two straps over the shoulders
//   rubber boots, near black        feet and the lower shin
//
// Each garment is a SHELL of the body mesh itself: the base body's triangles whose three
// vertices all belong to the garment's bones, pushed out along the (position-welded) normal
// by the garment's thickness. Every shell vertex keeps its source vertex's joints and
// weights, and the file keeps the base's own skin (same joints, same inverse binds, the same
// quantized vertex space), so the clothes bend with the body exactly as the body does. The
// renderer binds it onto a body's skeleton by bone name like any armor set
// (src/render/characters/npc_outfit.ts).
//
// Deterministic: rerunning writes the same bytes.
//   node scripts/fishing_tournament/build_angler_outfit_glb.mjs
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, quantize, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const SRC = 'public/models/chars/players/woc/base_male.glb';
const OUT = 'public/models/chars/npc/angler_outfit_male.glb';

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(SRC);
const root = doc.getRoot();
const skin = root.listSkins()[0];
const jointNames = skin.listJoints().map((j) => j.getName());
const bodyNode = root.listNodes().find((n) => n.getMesh() && n.getSkin());
const prim = bodyNode.getMesh().listPrimitives()[0];

const P = prim.getAttribute('POSITION');
const N = prim.getAttribute('NORMAL');
const J = prim.getAttribute('JOINTS_0');
const W = prim.getAttribute('WEIGHTS_0');
const idx = prim.getIndices().getArray();
const n = P.getCount();
const pos = [];
const nor = [];
const joints = [];
const weights = [];
for (let i = 0; i < n; i++) {
  pos.push(P.getElement(i, []));
  nor.push(N.getElement(i, []));
  joints.push(J.getElement(i, []));
  weights.push(W.getElement(i, []));
}

// Bounds, in the quantized space (y up, z forward: the body's front is +z). The base is in
// a T-pose and stops at the neck (the head is its own file): feet 0, hips 0.55 to 0.71,
// spine 0.70 to 0.80, chest 0.80 to 0.94, the arms level at 0.88 to 0.97.
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (const p of pos)
  for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k], p[k]);
    max[k] = Math.max(max[k], p[k]);
  }
const height = max[1] - min[1];
const yOf = (f) => min[1] + f * height; // a height as a fraction of the body

// Weld normals by position so a shell never splits along a UV seam.
const key = (p) => p.map((v) => Math.round(v * 4000)).join(',');
const welded = new Map();
for (let i = 0; i < n; i++) {
  const k = key(pos[i]);
  const s = welded.get(k) ?? [0, 0, 0];
  for (let c = 0; c < 3; c++) s[c] += nor[i][c];
  welded.set(k, s);
}
const normalOf = (i) => {
  const s = welded.get(key(pos[i]));
  const l = Math.hypot(s[0], s[1], s[2]) || 1;
  return [s[0] / l, s[1] / l, s[2] / l];
};

/** The summed weight a vertex gives to any of `names`. */
const share = (i, names) => {
  let w = 0;
  for (let c = 0; c < 4; c++) if (names.has(jointNames[joints[i][c]])) w += weights[i][c];
  return w;
};
const set = (...names) => new Set(names);
const TORSO = set('spine', 'chest', 'clavicle.l', 'clavicle.r');
const ARMS = set(
  'upperarm.l',
  'upperarm.r',
  'lowerarm.l',
  'lowerarm.r',
  'armor_shoulder.l',
  'armor_shoulder.r',
);
const HANDS = set('wrist.l', 'wrist.r', 'hand.l', 'hand.r', 'handslot.l', 'handslot.r');
const HEAD = set('neck', 'head');
const LEGS = set(
  'hips',
  'upperleg.l',
  'upperleg.r',
  'lowerleg.l',
  'lowerleg.r',
  'skirt.front.l',
  'skirt.front.r',
  'skirt.back.l',
  'skirt.back.r',
  'tassel.side.l',
  'tassel.side.r',
);
const FEET = set('foot.l', 'foot.r', 'toes.l', 'toes.r');

const hex = (h) =>
  [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map((c) => c ** 2.2);

/** A garment: which vertices it covers, how far out it sits, and its paint. */
const GARMENTS = [
  {
    name: 'shirt',
    edge: 2,
    out: 0.01,
    covers: (i) =>
      share(i, HANDS) < 0.3 &&
      share(i, FEET) < 0.1 &&
      (share(i, TORSO) + share(i, ARMS) > 0.45 || (share(i, HEAD) > 0 && pos[i][1] < yOf(0.975))),
    // Red flannel: a muted two-tone on the vertex position (the body is too coarse
    // for a fine check: a hard one reads as candy stripes), darker cuffs and collar.
    paint: (p) => {
      const py = (p[1] - min[1]) / height;
      if (py > 0.955 || Math.abs(p[0]) / height > 0.4) return hex(0x5e1c18);
      const a = Math.floor((p[0] + 2) * 5) % 2;
      const b = Math.floor((p[1] + 2) * 5) % 2;
      return a !== b ? hex(0x8c2a23) : hex(0x7a2520);
    },
  },
  {
    name: 'vest',
    edge: 2,
    out: 0.026,
    // Cut along a clean waist, neckline and armholes (the clip planes).
    covers: (i) =>
      Math.abs(pos[i][0]) < 0.16 * height && pos[i][1] > yOf(0.66) && share(i, HANDS) < 0.1,
    clip: [
      (p) => p[1] - yOf(0.7),
      (p) => yOf(0.955) - p[1],
      (p) => 0.115 * height - p[0],
      (p) => 0.115 * height + p[0],
    ],
    // Khaki, a darker placket down the front, four pocket flaps on the chest.
    paint: (p) => {
      const front = p[2] > 0.02 * height;
      if (front && Math.abs(p[0]) < 0.018 * height) return hex(0x6a5a3a);
      const px = Math.abs(p[0]) / height;
      const py = (p[1] - min[1]) / height;
      const pocket =
        front && px > 0.035 && px < 0.1 && ((py > 0.83 && py < 0.88) || (py > 0.73 && py < 0.78));
      return pocket ? hex(0x8a7650) : hex(0xb49c6c);
    },
  },
  {
    name: 'waders',
    out: 0.018,
    // The bib's top is a clip plane, so it runs straight across the belly.
    covers: (i) =>
      share(i, HANDS) < 0.1 &&
      share(i, ARMS) < 0.3 &&
      pos[i][1] < yOf(0.84) &&
      pos[i][1] > yOf(0.12),
    clip: [(p) => yOf(0.8) - p[1], (p) => p[1] - yOf(0.12)],
    paint: (p) => ((p[1] - min[1]) / height > 0.7 ? hex(0x3d4a34) : hex(0x44523a)),
  },
  {
    name: 'strap_l',
    out: 0.032,
    // The waders' two suspender straps, bib to shoulder, front and back: clipped bands.
    covers: (i) => pos[i][1] > yOf(0.57) && pos[i][0] > 0.02 * height && pos[i][0] < 0.09 * height,
    clip: [
      (p) => p[0] - 0.042 * height,
      (p) => 0.064 * height - p[0],
      (p) => p[1] - yOf(0.6),
      (p) => yOf(0.975) - p[1],
    ],
    paint: () => hex(0x2c3626),
  },
  {
    name: 'strap_r',
    out: 0.032,
    covers: (i) =>
      pos[i][1] > yOf(0.57) && pos[i][0] < -0.02 * height && pos[i][0] > -0.09 * height,
    clip: [
      (p) => -p[0] - 0.042 * height,
      (p) => 0.064 * height + p[0],
      (p) => p[1] - yOf(0.6),
      (p) => yOf(0.975) - p[1],
    ],
    paint: () => hex(0x2c3626),
  },
  {
    name: 'boots',
    out: 0.024,
    covers: (i) => pos[i][1] < yOf(0.24),
    clip: [(p) => yOf(0.2) - p[1]],
    paint: (p) => ((p[1] - min[1]) / height < 0.012 ? hex(0x111111) : hex(0x23241f)),
  },
];

const outPos = [];
const outNor = [];
const outJ = [];
const outW = [];
const outC = [];
const outIdx = [];
for (const g of GARMENTS) {
  const covered = new Uint8Array(n);
  for (let i = 0; i < n; i++) covered[i] = g.covers(i) ? 1 : 0;
  const remap = new Map();
  const vertex = (i) => {
    let o = remap.get(i);
    if (o !== undefined) return o;
    o = outPos.length;
    const nn = normalOf(i);
    const d = g.out * height;
    const p = [pos[i][0] + nn[0] * d, pos[i][1] + nn[1] * d, pos[i][2] + nn[2] * d];
    outPos.push(p);
    outNor.push(nn);
    outJ.push(joints[i]);
    outW.push(weights[i]);
    outC.push(g.paint(p));
    remap.set(i, o);
    return o;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    if (g.clip) {
      // Clipped garments: any triangle touching the garment is cut along its planes, so
      // the waist and armholes run straight instead of stepping along the mesh.
      if (covered[a] + covered[b] + covered[c] === 0) continue;
      emitClipped(g, [a, b, c]);
      continue;
    }
    // A triangle joins when two of its corners do, so a garment's edge never frays into holes.
    if (covered[a] + covered[b] + covered[c] < (g.edge ?? 3)) continue;
    outIdx.push(vertex(a), vertex(b), vertex(c));
  }
  console.log(g.name, g.clip ? '(clipped)' : `${remap.size} vertices`);
}

/** A corner record for clipping: body position, welded normal, and its skin as a map. */
function corner(i) {
  const skinOf = new Map();
  for (let c = 0; c < 4; c++) {
    if (weights[i][c] > 0)
      skinOf.set(joints[i][c], (skinOf.get(joints[i][c]) ?? 0) + weights[i][c]);
  }
  return { p: pos[i], n: normalOf(i), skin: skinOf };
}

function lerpCorner(a, b, t) {
  const skin = new Map();
  for (const [j, w] of a.skin) skin.set(j, (skin.get(j) ?? 0) + w * (1 - t));
  for (const [j, w] of b.skin) skin.set(j, (skin.get(j) ?? 0) + w * t);
  const nn = a.n.map((v, k) => v + (b.n[k] - v) * t);
  const l = Math.hypot(...nn) || 1;
  return { p: a.p.map((v, k) => v + (b.p[k] - v) * t), n: nn.map((v) => v / l), skin };
}

/** Cut one body triangle by the garment's half-spaces (each `f(p) >= 0` keeps) and emit
 *  the kept polygon as a fan, its new corners' skins blended and kept to four joints. */
function emitClipped(g, tri) {
  let poly = tri.map(corner);
  for (const plane of g.clip) {
    const next = [];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k];
      const b = poly[(k + 1) % poly.length];
      const fa = plane(a.p);
      const fb = plane(b.p);
      if (fa >= 0) next.push(a);
      if (fa >= 0 !== fb >= 0) next.push(lerpCorner(a, b, fa / (fa - fb)));
    }
    poly = next;
    if (poly.length < 3) return;
  }
  const d = g.out * height;
  const ids = poly.map((v) => {
    const top = [...v.skin].sort((x, y) => y[1] - x[1]).slice(0, 4);
    while (top.length < 4) top.push([0, 0]);
    const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
    const p = [v.p[0] + v.n[0] * d, v.p[1] + v.n[1] * d, v.p[2] + v.n[2] * d];
    outPos.push(p);
    outNor.push(v.n);
    outJ.push(top.map(([j]) => j));
    outW.push(top.map(([, w]) => w / sum));
    outC.push(g.paint(p));
    return outPos.length - 1;
  });
  for (let k = 1; k + 1 < ids.length; k++) outIdx.push(ids[0], ids[k], ids[k + 1]);
}

// Replace the body with the outfit: same node, same skin, a new primitive and material.
const buffer = root.listBuffers()[0];
const acc = (type, arr, array) =>
  doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
const flat = (rows, Ctor) => {
  const out = new Ctor(rows.length * rows[0].length);
  for (const [i, r] of rows.entries()) out.set(r, i * r.length);
  return out;
};
const material = doc
  .createMaterial('Angler Outfit')
  .setBaseColorFactor([1, 1, 1, 1])
  .setMetallicFactor(0)
  .setRoughnessFactor(0.85);
const outfit = doc
  .createPrimitive()
  .setAttribute('POSITION', acc('VEC3', outPos, flat(outPos, Float32Array)))
  .setAttribute('NORMAL', acc('VEC3', outNor, flat(outNor, Float32Array)))
  .setAttribute('JOINTS_0', acc('VEC4', outJ, flat(outJ, Uint8Array)))
  .setAttribute('WEIGHTS_0', acc('VEC4', outW, flat(outW, Float32Array)))
  .setAttribute('COLOR_0', acc('VEC3', outC, flat(outC, Float32Array)))
  .setIndices(acc('SCALAR', outIdx, new Uint16Array(outIdx)))
  .setMaterial(material);
const mesh = doc.createMesh('Outfit_Angler').addPrimitive(outfit);
bodyNode.setMesh(mesh).setName('Outfit_Angler');

// Drop everything the body carried that the outfit does not use.
for (const m of root.listMeshes()) if (m !== mesh) m.dispose();
for (const m of root.listMaterials()) if (m !== material) m.dispose();
for (const t of root.listTextures()) t.dispose();
for (const a of root.listAccessors()) if (!a.listParents().some((p) => p !== root)) a.dispose();
for (const e of doc.getRoot().listExtensionsUsed()) e.dispose();

fs.mkdirSync('public/models/chars/npc', { recursive: true });
// Weld the clipped corners back together, then the game's own encoding (quantized and
// meshopt-compressed, like every character file).
await doc.transform(weld(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(OUT, doc);
console.log(OUT, outIdx.length / 3, 'triangles', (fs.statSync(OUT).size / 1024).toFixed(0), 'KB');
