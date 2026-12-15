// Derive the two Automatons Precision formula icons from committed painted art:
// the Forged Might formula scroll (formula_enchant_gloves_forged_might.webp) with
// its gauntlet emblem papered over, and the faction's own painted waist and feet
// pieces (forgemasters_girdle.webp, forgemasters_sabatons.webp) set on the sheet
// under a warm glow. No new generation. Writes 512px PNG masters into
// public/ui/items/ for `npm run assets:items` to normalize to the shipping WebP.
//
// Usage: node scripts/derive_precision_formula_icons.mjs

import path from 'node:path';
import sharp from 'sharp';

const itemsDir = path.join(process.cwd(), 'public/ui/items');
const S = 512;

const JOBS = [
  {
    out: 'formula_enchant_waist_precision',
    subject: 'forgemasters_girdle',
    size: 220,
    x: 128,
    y: 102,
  },
  {
    out: 'formula_enchant_feet_precision',
    subject: 'forgemasters_sabatons',
    size: 210,
    x: 132,
    y: 100,
  },
];

async function cutSubject(id, w) {
  // Luminance key, then a blur and threshold closing so the dark detail inside
  // the object (chainmail gaps, shadowed folds) stays opaque.
  const src = await sharp(path.join(itemsDir, `${id}.webp`))
    .resize(w, w)
    .removeAlpha()
    .raw()
    .toBuffer();
  const key = Buffer.alloc(w * w);
  for (let i = 0; i < w * w; i++) {
    const l = 0.299 * src[i * 3] + 0.587 * src[i * 3 + 1] + 0.114 * src[i * 3 + 2];
    key[i] = l > 40 ? 255 : 0;
  }
  const alpha = await sharp(key, { raw: { width: w, height: w, channels: 1 } })
    .blur(5)
    .threshold(70)
    .blur(1.2)
    .extractChannel(0)
    .raw()
    .toBuffer();
  return sharp(src, { raw: { width: w, height: w, channels: 3 } })
    .joinChannel(alpha, { raw: { width: w, height: w, channels: 1 } })
    .png()
    .toBuffer();
}

const base = await sharp(path.join(itemsDir, 'formula_enchant_gloves_forged_might.webp'))
  .resize(S, S)
  .removeAlpha()
  .toBuffer();
// Clean paper from the scroll's upper sheet, feathered only at its rim.
const paper = await sharp(base)
  .extract({ left: 300, top: 80, width: 50, height: 40 })
  .resize(250, 250)
  .blur(3)
  .png()
  .toBuffer();
const rim = Buffer.from(
  '<svg width="250" height="250"><defs><radialGradient id="g"><stop offset="0.75" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><ellipse cx="125" cy="125" rx="123" ry="118" fill="url(#g)"/></svg>',
);
const patch = await sharp(paper)
  .composite([{ input: rim, blend: 'dest-in' }])
  .png()
  .toBuffer();
const glow = Buffer.from(
  `<svg width="${S}" height="${S}"><defs><radialGradient id="g"><stop offset="0" stop-color="#ffa030" stop-opacity="0.5"/><stop offset="1" stop-color="#ffa030" stop-opacity="0"/></radialGradient></defs><circle cx="236" cy="214" r="115" fill="url(#g)"/></svg>`,
);

for (const job of JOBS) {
  const subject = await cutSubject(job.subject, job.size);
  const shadow = await sharp(subject)
    .linear([0, 0, 0, 0.55], [0, 0, 0, 0])
    .blur(6)
    .png()
    .toBuffer();
  await sharp(base)
    .composite([
      { input: patch, left: 112, top: 70 },
      { input: glow, left: 0, top: 0 },
      { input: shadow, left: job.x + 8, top: job.y + 10 },
      { input: subject, left: job.x, top: job.y },
    ])
    .flatten({ background: '#140c08' })
    .png()
    .toFile(path.join(itemsDir, `${job.out}.png`));
  console.log(`wrote ${job.out}.png`);
}
