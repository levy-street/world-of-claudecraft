// The Master Baiter Invitational rod skins' card art (the Cosmetics window's Rod
// Skins tab and the Tournament Master's shop window): renders each shipped skin
// GLB in Blender (blender/render_rod_skin_cards.py, the subject on a transparent
// film), lays it on a dark water-blue ground with a soft vignette, and writes
// public/ui/store/rod_skins/<id>.webp at 256 px.
//
//   node scripts/fishing_tournament/render_rod_skin_cards.mjs --blender=D:/blender/blender.exe
//
// Original work for this project.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SKINS = [
  'gilded_reel',
  'osmium_glowreel',
  'emberdrake_rod',
  'cogwound_rod',
  'sweetheart_rod',
];
const SIZE = 256;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const blender =
  process.argv.find((a) => a.startsWith('--blender='))?.slice('--blender='.length) ??
  'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
const script = path.join(root, 'scripts/fishing_tournament/blender/render_rod_skin_cards.py');
const outDir = path.join(root, 'public/ui/store/rod_skins');
fs.mkdirSync(outDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rod-cards-'));

const ground = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">` +
    '<defs><radialGradient id="g" cx="50%" cy="45%" r="70%">' +
    '<stop offset="0" stop-color="#2a3d4f"/><stop offset="0.7" stop-color="#14202c"/>' +
    '<stop offset="1" stop-color="#0a1016"/></radialGradient></defs>' +
    `<rect width="${SIZE}" height="${SIZE}" fill="url(#g)"/></svg>`,
);

for (const id of SKINS) {
  const glb = path.join(root, `public/models/tools/rod_skins/${id}.glb`);
  const subject = path.join(tmp, `${id}.png`);
  execFileSync(
    blender,
    ['--background', '--factory-startup', '--python', script, '--', glb, subject],
    {
      stdio: 'inherit',
    },
  );
  const art = await sharp(subject).resize(SIZE, SIZE).png().toBuffer();
  const out = path.join(outDir, `${id}.webp`);
  await sharp(ground)
    .composite([{ input: art }])
    .webp({ quality: 86 })
    .toFile(out);
  console.log('wrote', path.relative(root, out), fs.statSync(out).size, 'bytes');
}
fs.rmSync(tmp, { recursive: true, force: true });
