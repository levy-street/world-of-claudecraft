// Builds the Master Baiter Invitational's five fishing-rod skins (25 tokens each), to the
// weapon grip convention (the grip on the origin, the blank running up +y, the reel on +z),
// into public/models/tools/rod_skins/<id>.glb. Each moving or glowing piece is its own
// named node so the game animates it:
//   gilded_reel      a gold rod; `twinkle` is a four-point star that flashes now and then
//   osmium_glowreel  osmium blue-violet; `glow` is the faint purple sheath along the blank
//   emberdrake_rod   red lacquer; the reel is a dragon head, `drake_eyes` burn
//   cogwound_rod     brass; `cog_main` and `cog_small` rock slowly back and forth
//   sweetheart_rod   pink; the reel is a red `heart`
// Deterministic: rerunning writes the same bytes.
//   node scripts/fishing_tournament/build_rod_skins_glb.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { painted, writeGlbParts } from './glb_writer.mjs';

const OUT = 'public/models/tools/rod_skins';
fs.mkdirSync(OUT, { recursive: true });

/** The shared rod body: grip, butt cap, blank (with an optional tip colour), guides. */
function rodBody({ grip, butt, blank, tip, guide, bands }) {
  const g = [];
  const gr = new THREE.CylinderGeometry(0.03, 0.034, 0.36, 12);
  gr.translate(0, 0.02, 0);
  g.push(painted(gr, grip));
  const bt = new THREE.SphereGeometry(0.037, 12, 8);
  bt.translate(0, -0.16, 0);
  g.push(painted(bt, butt));
  const bl = new THREE.CylinderGeometry(0.012, 0.03, 1.5, 10, 8);
  bl.translate(0, 0.95, 0);
  g.push(painted(bl, (_x, y) => (y > 1.62 ? tip : blank)));
  for (const [i, y] of [0.45, 0.8, 1.15, 1.45].entries()) {
    const ring = new THREE.TorusGeometry(0.016 * (1.6 - y * 0.5), 0.0035, 5, 12);
    ring.translate(0, y, 0.028);
    g.push(painted(ring, guide));
    if (bands) {
      const band = new THREE.CylinderGeometry(0.024 - y * 0.008, 0.024 - y * 0.008, 0.02, 10);
      band.translate(0, y - 0.04 + i * 0.001, 0);
      g.push(painted(band, bands));
    }
  }
  const foot = new THREE.BoxGeometry(0.018, 0.07, 0.03);
  foot.translate(0, 0.08, 0.04);
  g.push(painted(foot, guide));
  return g;
}

/** A plain drum reel on the foot. */
function drum(color, rim) {
  const d = new THREE.CylinderGeometry(0.056, 0.056, 0.042, 20);
  d.rotateZ(Math.PI / 2);
  d.translate(0, 0.08, 0.09);
  const r = new THREE.TorusGeometry(0.056, 0.006, 6, 20);
  r.rotateY(Math.PI / 2);
  r.translate(0.021, 0.08, 0.09);
  return [painted(d, color), painted(r, rim)];
}

/** A spur gear in the x-y plane of its own node (the axle along x). */
function gear(radius, teeth, depth, color) {
  const parts = [];
  const hub = new THREE.CylinderGeometry(radius * 0.78, radius * 0.78, depth, 24);
  hub.rotateZ(Math.PI / 2);
  parts.push(painted(hub, color));
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.BoxGeometry(depth, radius * 0.32, radius * 0.3);
    tooth.translate(0, radius * 0.88, 0);
    tooth.rotateX(a);
    parts.push(painted(tooth, color));
  }
  const axle = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, depth * 1.4, 10);
  axle.rotateZ(Math.PI / 2);
  parts.push(painted(axle, 0x3a2a1a));
  return parts;
}

const REEL = [0, 0.08, 0.09];
/** Each skin's reel is its signature: drawn half again as large as a plain reel so it reads
 *  in the hand. */
const REEL_K = 1.5;
const atReel = (g) => {
  g.translate(-REEL[0], -REEL[1], -REEL[2]);
  g.scale(REEL_K, REEL_K, REEL_K);
  g.translate(REEL[0], REEL[1], REEL[2] + 0.02);
  return g;
};
const sizes = {};

// 1. Gilded Reel: gold blank and reel, cream grip, a twinkle near the tip.
{
  const star = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.07 : 0.016;
    if (i === 0) star.moveTo(Math.sin(a) * r, Math.cos(a) * r);
    else star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  const twinkle = new THREE.ShapeGeometry(star);
  twinkle.rotateY(Math.PI / 2);
  twinkle.translate(0.07, 0.13, 0.12);
  sizes.gilded_reel = writeGlbParts(`${OUT}/gilded_reel.glb`, 'gilded_reel', [
    {
      name: 'rod',
      geoms: [
        ...rodBody({
          grip: 0xf0e2b8,
          butt: 0xc89a2a,
          blank: 0xf0c443,
          tip: 0xfff0a0,
          guide: 0xfff0b0,
        }),
        ...drum(0xe2b43a, 0xfff0a0).map(atReel),
      ],
      material: { metallic: 0.45, roughness: 0.3 },
    },
    {
      name: 'twinkle',
      geoms: [painted(twinkle, 0xfff6c8)],
      material: { emissive: [1, 0.92, 0.6], roughness: 1 },
      pivot: [0.07, 0.13, 0.12],
    },
  ]);
}

// 2. Osmium Glowreel: blue-violet osmium, a faint purple glow along the blank.
{
  const sheath = new THREE.CylinderGeometry(0.019, 0.04, 1.46, 10, 1, true);
  sheath.translate(0, 0.95, 0);
  sizes.osmium_glowreel = writeGlbParts(`${OUT}/osmium_glowreel.glb`, 'osmium_glowreel', [
    {
      name: 'rod',
      geoms: [
        ...rodBody({
          grip: 0x2a2440,
          butt: 0x4a3f7a,
          blank: 0x4a4fa0,
          tip: 0xb08aff,
          guide: 0xc8c8e0,
          bands: 0x8a6aff,
        }),
        ...drum(0x5a5ab0, 0xb08aff).map(atReel),
      ],
      material: { metallic: 0.5, roughness: 0.32 },
    },
    {
      name: 'glow',
      geoms: [painted(sheath, 0x7a4aff)],
      material: { emissive: [0.45, 0.25, 1], roughness: 1 },
    },
  ]);
}

// 3. Emberdrake Rod: red lacquer, a dragon's head for the reel with burning eyes.
{
  const head = [];
  const skull = new THREE.SphereGeometry(0.05, 14, 10);
  skull.scale(0.9, 0.85, 1.1);
  skull.translate(...REEL);
  head.push(painted(skull, 0x8a1a12));
  const snout = new THREE.BoxGeometry(0.05, 0.04, 0.07);
  snout.translate(REEL[0], REEL[1] - 0.008, REEL[2] + 0.06);
  head.push(painted(snout, 0x9a2218));
  const jaw = new THREE.BoxGeometry(0.044, 0.014, 0.06);
  jaw.translate(REEL[0], REEL[1] - 0.034, REEL[2] + 0.055);
  head.push(painted(jaw, 0x5a0e0a));
  for (const s of [-1, 1]) {
    const horn = new THREE.ConeGeometry(0.012, 0.07, 6);
    horn.rotateX(-0.9);
    horn.translate(REEL[0] + s * 0.028, REEL[1] + 0.05, REEL[2] - 0.03);
    head.push(painted(horn, 0xe8d8b0));
    for (let k = 0; k < 3; k++) {
      const tooth = new THREE.ConeGeometry(0.004, 0.014, 4);
      tooth.rotateX(Math.PI);
      tooth.translate(
        REEL[0] + s * (0.008 + k * 0.006),
        REEL[1] - 0.027,
        REEL[2] + 0.085 - k * 0.012,
      );
      head.push(painted(tooth, 0xf4ecd8));
    }
  }
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.01, 8, 6);
    eye.scale(1, 0.6, 1);
    eye.translate(REEL[0] + s * 0.03, REEL[1] + 0.016, REEL[2] + 0.035);
    eyes.push(painted(eye, 0xffa020));
  }
  sizes.emberdrake_rod = writeGlbParts(`${OUT}/emberdrake_rod.glb`, 'emberdrake_rod', [
    {
      name: 'rod',
      geoms: rodBody({
        grip: 0x2a1410,
        butt: 0x5a0e0a,
        blank: 0xb0241a,
        tip: 0xffa020,
        guide: 0xd0a060,
        bands: 0x2a0a08,
      }),
      material: { metallic: 0.2, roughness: 0.35 },
    },
    { name: 'drake_head', geoms: head.map(atReel), material: { metallic: 0.15, roughness: 0.5 } },
    {
      name: 'drake_eyes',
      geoms: eyes.map(atReel),
      material: { emissive: [1, 0.45, 0.05], roughness: 1 },
    },
  ]);
}

// 4. Cogwound Rod: brass and copper, two cogs on the reel that rock back and forth.
{
  const main = gear(0.058, 14, 0.02, 0xc8962a);
  for (const g of main) atReel(g.translate(...REEL));
  const small = gear(0.03, 9, 0.016, 0xb06a32);
  for (const g of small) atReel(g.translate(REEL[0] + 0.02, REEL[1] + 0.07, REEL[2] + 0.03));
  sizes.cogwound_rod = writeGlbParts(`${OUT}/cogwound_rod.glb`, 'cogwound_rod', [
    {
      name: 'rod',
      geoms: rodBody({
        grip: 0x5a3a22,
        butt: 0xb06a32,
        blank: 0xa87a30,
        tip: 0xd8a848,
        guide: 0xd8b060,
        bands: 0xb06a32,
      }),
      material: { metallic: 0.45, roughness: 0.35 },
    },
    {
      name: 'cog_main',
      geoms: main,
      material: { metallic: 0.45, roughness: 0.3 },
      pivot: [REEL[0], REEL[1], REEL[2] + 0.02],
    },
    {
      name: 'cog_small',
      geoms: small,
      material: { metallic: 0.45, roughness: 0.3 },
      pivot: [REEL[0] + 0.03, REEL[1] + 0.105, REEL[2] + 0.065],
    },
  ]);
}

// 5. Sweetheart Rod: pink blank, white grip, a red heart for the reel.
{
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.05);
  heart.bezierCurveTo(-0.06, -0.01, -0.07, 0.04, -0.035, 0.055);
  heart.bezierCurveTo(-0.015, 0.064, 0, 0.05, 0, 0.035);
  heart.bezierCurveTo(0, 0.05, 0.015, 0.064, 0.035, 0.055);
  heart.bezierCurveTo(0.07, 0.04, 0.06, -0.01, 0, -0.05);
  const hg = new THREE.ExtrudeGeometry(heart, {
    depth: 0.028,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 3,
    curveSegments: 16,
  });
  hg.translate(0, 0, -0.014);
  hg.rotateY(Math.PI / 2);
  atReel(hg.translate(...REEL));
  sizes.sweetheart_rod = writeGlbParts(`${OUT}/sweetheart_rod.glb`, 'sweetheart_rod', [
    {
      name: 'rod',
      geoms: rodBody({
        grip: 0xfaf0f4,
        butt: 0xe86aa0,
        blank: 0xf08cb8,
        tip: 0xffffff,
        guide: 0xffd0e4,
      }),
      material: { metallic: 0.1, roughness: 0.4 },
    },
    {
      name: 'heart',
      geoms: [painted(hg, 0xd8243a)],
      material: { metallic: 0.1, roughness: 0.3 },
      pivot: [REEL[0], REEL[1], REEL[2] + 0.02],
    },
  ]);
}

for (const [id, bytes] of Object.entries(sizes)) console.log(id, (bytes / 1024).toFixed(0), 'KB');
