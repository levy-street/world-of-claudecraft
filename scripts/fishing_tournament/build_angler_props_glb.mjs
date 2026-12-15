// Builds the Master Baiter Invitational Master's hat (and, with --rod, the old code-built
// rod) for src/render/characters/manifest.ts NPC_PROP_ATTACH.angler, vertex coloured:
//   public/models/props/angler_rod.glb  a fishing rod to the weapon grip
//     convention (cork grip on the origin, the blank running up +y): a brass reel
//     on the grip, line guides up the blank and a red-tipped end.
//   public/models/props/angler_hat.glb  an old angler's bucket hat, its band
//     stuck full of flies and two small lures, origin at the crown's base.
// Deterministic: rerunning writes the same bytes.
//   node scripts/fishing_tournament/build_angler_props_glb.mjs
import fs from 'node:fs';
import * as THREE from 'three';

function painted(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  const p = g.getAttribute('position');
  const fixed = typeof color === 'function' ? null : new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const cc = fixed ?? new THREE.Color(color(p.getX(i), p.getY(i), p.getZ(i)));
    c[i * 3] = cc.r;
    c[i * 3 + 1] = cc.g;
    c[i * 3 + 2] = cc.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function writeGlb(file, parts, name) {
  const P = [];
  const C = [];
  for (const g of parts) {
    const p = g.getAttribute('position');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i));
      C.push(c.getX(i), c.getY(i), c.getZ(i));
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  merged.computeVertexNormals();
  const pa = new Float32Array(P);
  const na = new Float32Array(merged.getAttribute('normal').array);
  const ca = new Float32Array(C);
  const count = pa.length / 3;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], pa[i * 3 + k]);
      max[k] = Math.max(max[k], pa[i * 3 + k]);
    }
  const bin = Buffer.concat([
    Buffer.from(pa.buffer),
    Buffer.from(na.buffer),
    Buffer.from(ca.buffer),
  ]);
  const L = pa.byteLength;
  const gltf = {
    asset: { version: '2.0', generator: 'scripts/fishing_tournament/build_angler_props_glb.mjs' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [
      { name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, material: 0 }] },
    ],
    materials: [
      {
        name,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          metallicFactor: 0,
          roughnessFactor: 0.6,
        },
      },
    ],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: L, target: 34962 },
      { buffer: 0, byteOffset: L, byteLength: L, target: 34962 },
      { buffer: 0, byteOffset: L * 2, byteLength: L, target: 34962 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count, type: 'VEC3' },
    ],
  };
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const body = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + body.length, 8);
  const chunk = (buf, type) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(buf.length, 0);
    h.writeUInt32LE(type, 4);
    return Buffer.concat([h, buf]);
  };
  fs.writeFileSync(file, Buffer.concat([header, chunk(json, 0x4e4f534a), chunk(body, 0x004e4942)]));
  console.log(file, count / 3, 'triangles', 'y', min[1].toFixed(2), max[1].toFixed(2));
}

// ---------------------------------------------------------------------------
// The rod.
// ---------------------------------------------------------------------------
const rod = [];
// Cork grip with a darker butt cap.
const grip = new THREE.CylinderGeometry(0.03, 0.034, 0.36, 10);
grip.translate(0, 0.02, 0);
rod.push(painted(grip, (_x, y) => (Math.floor((y + 0.2) / 0.03) % 2 ? 0xc49a62 : 0xb58a54)));
const butt = new THREE.SphereGeometry(0.036, 10, 6);
butt.translate(0, -0.16, 0);
rod.push(painted(butt, 0x3a2a1c));
// The blank: dark green, tapering to a red tip.
const blank = new THREE.CylinderGeometry(0.012, 0.03, 1.5, 8, 6);
blank.translate(0, 0.95, 0);
rod.push(painted(blank, (_x, y) => (y > 1.62 ? 0xc83a2a : 0x23402c)));
// Brass reel under the grip: a drum on a foot, with a crank.
const foot = new THREE.BoxGeometry(0.016, 0.07, 0.03);
foot.translate(0, 0.08, 0.04);
rod.push(painted(foot, 0x8a6a2a));
const drum = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16);
drum.rotateZ(Math.PI / 2);
drum.translate(0, 0.08, 0.09);
rod.push(painted(drum, (x) => (Math.abs(x) < 0.012 ? 0xe8e2cc : 0xc9a24a)));
const crank = new THREE.BoxGeometry(0.012, 0.012, 0.06);
crank.translate(0.03, 0.1, 0.11);
rod.push(painted(crank, 0x8a6a2a));
const knob = new THREE.SphereGeometry(0.012, 8, 6);
knob.translate(0.042, 0.1, 0.14);
rod.push(painted(knob, 0x2a1c12));
// Line guides up the blank.
for (const y of [0.45, 0.8, 1.15, 1.45]) {
  const guide = new THREE.TorusGeometry(0.014 * (1.6 - y * 0.5), 0.003, 4, 10);
  guide.translate(0, y, 0.025);
  rod.push(painted(guide, 0xb8b8b8));
}

// ---------------------------------------------------------------------------
// The hat: an olive bucket hat with a band stuck full of flies.
// ---------------------------------------------------------------------------
const hat = [];
const crown = new THREE.CylinderGeometry(0.105, 0.125, 0.11, 18, 1, false);
crown.translate(0, 0.055, 0);
hat.push(painted(crown, 0x6b6a3c));
const top = new THREE.SphereGeometry(0.105, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2);
top.scale(1, 0.32, 1);
top.translate(0, 0.11, 0);
hat.push(painted(top, 0x66653a));
// The drooping brim: a ring that falls away from the crown.
const brimPos = [];
const SEG = 28;
const ring = (r, y) =>
  Array.from({ length: SEG + 1 }, (_, i) => {
    const a = (i / SEG) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
const inner = ring(0.125, 0.0);
const outer = ring(0.145, -0.03);
for (let i = 0; i < SEG; i++) {
  for (const [a, b, c, d] of [[inner[i], outer[i], outer[i + 1], inner[i + 1]]]) {
    brimPos.push(...a, ...b, ...c, ...a, ...c, ...d);
    brimPos.push(...a, ...c, ...b, ...a, ...d, ...c);
  }
}
const brim = new THREE.BufferGeometry();
brim.setAttribute('position', new THREE.Float32BufferAttribute(brimPos, 3));
hat.push(painted(brim, 0x5e5d34));
// The band.
const band = new THREE.CylinderGeometry(0.127, 0.129, 0.022, 18, 1, true);
band.translate(0, 0.022, 0);
hat.push(painted(band, 0x3b2a1c));
// Flies: a hackle tuft and a hook on each, round the band.
const FLY_COLORS = [0xe8c23a, 0xc83a2a, 0x3a8ac8, 0xe8e2cc, 0x5fb04a, 0xd86ab0, 0xe07a2a];
for (let i = 0; i < 7; i++) {
  const a = (i / 7) * Math.PI * 2 + 0.3;
  const x = Math.cos(a) * 0.132;
  const z = Math.sin(a) * 0.132;
  const tuft = new THREE.ConeGeometry(0.016, 0.05, 5);
  tuft.rotateZ(Math.PI / 2 + 0.4);
  tuft.rotateY(-a);
  tuft.translate(x, 0.03, z);
  hat.push(painted(tuft, FLY_COLORS[i]));
  const hook = new THREE.TorusGeometry(0.008, 0.0018, 3, 8, Math.PI * 1.3);
  hook.rotateY(-a + Math.PI / 2);
  hook.translate(x * 1.04, 0.012, z * 1.04);
  hat.push(painted(hook, 0xc0c0c0));
}
// Two small spoon lures hanging off the brim's front.
for (const [a, col] of [
  [Math.PI / 2 - 0.5, 0xd8d8d8],
  [Math.PI / 2 + 0.6, 0xd8a83a],
]) {
  const spoon = new THREE.SphereGeometry(0.018, 8, 6);
  spoon.scale(0.5, 1.4, 0.25);
  spoon.rotateY(-a);
  spoon.translate(Math.cos(a) * 0.135, -0.05, Math.sin(a) * 0.135);
  hat.push(painted(spoon, col));
}

fs.mkdirSync('public/models/props', { recursive: true });
// The rod itself now comes from Blender (blender/angler_props.py); this script owns
// the hat. Pass --rod to also write the old code-built rod.
if (process.argv.includes('--rod'))
  writeGlb('public/models/props/angler_rod.glb', rod, 'angler_rod');
// Sized to sit on a WOC head (the head bone carries no size knob for props).
const HAT_SCALE = 0.7;
for (const g of hat) g.scale(HAT_SCALE, HAT_SCALE, HAT_SCALE);
writeGlb('public/models/props/angler_hat.glb', hat, 'angler_hat');
