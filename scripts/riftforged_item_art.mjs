// Deterministic item art for the Riftforged Band content (docs/design/riftforged-band.md):
// the band ranks, Riftwalk, Rift Cores and Band Frame, the three rank-up Settings, the Bezel Clasp, the
// Releasing Sigil, the ten transmute patterns and every new rift gem
// (src/sim/content/rift/band_items.ts).
//
// Every icon is DERIVED from committed project art under public/ui (no text-to-image
// generation): the gems recolour the three legacy rift gem paintings per colour and add a
// per-rank treatment (D cracked and dull, C cloudy, B rough, A plain, S / SS / SSS brighter
// with a growing halo and a row of one to three rank pips), the band and its parts recolour
// the Riftbound band, iron loop, prismglass setting and sigil paintings, and each pattern lays
// its colour's gem over the Prismglass Loop pattern parchment. Same inputs, same bytes.
//
// Usage: npx tsx scripts/riftforged_item_art.mjs   (writes public/ui/{items,rift}/<id>.webp; tsx
// because the item list is read from the live content module)
// Provenance: the "riftforged-band-derived-icons-2026-12-11" batch in mapping.json.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const ITEMS_DIR = path.join(ROOT, 'public', 'ui', 'items');
const W = 256; // working square; the shipped icon is 128
const OUT = 128;
const MAX_BYTES = 15 * 1024;

const src = (id) => path.join(ITEMS_DIR, `${id}.webp`);

// ---------------------------------------------------------------- pixel helpers

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function rgbToHsv(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToRgb(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [r + m, g + m, b + m];
}

/** Deterministic hash noise in [0, 1). */
function noise(x, y, seed) {
  let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

/** Smooth value noise (bilinear over a coarse hash grid). */
function valueNoise(x, y, cell, seed) {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = noise(gx, gy, seed);
  const b = noise(gx + 1, gy, seed);
  const c = noise(gx, gy + 1, seed);
  const d = noise(gx + 1, gy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

async function loadRaw(id) {
  const { data } = await sharp(src(id))
    .resize(W, W, { kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return new Float32Array(data).map((v) => v / 255);
}

function toSharp(px) {
  const out = Buffer.alloc(W * W * 3);
  for (let i = 0; i < px.length; i++) out[i] = Math.round(clamp01(px[i]) * 255);
  return sharp(out, { raw: { width: W, height: W, channels: 3 } });
}

/**
 * Recolour the subject of a painting. `select(h, s, v, x, y)` returns the 0..1 weight of the
 * recolour at a pixel; `paint(h, s, v, x, y)` returns its new [h, s, v].
 */
function recolour(px, select, paint) {
  const out = new Float32Array(px.length);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const [h, s, v] = rgbToHsv(px[i], px[i + 1], px[i + 2]);
      const w = select(h, s, v, x, y);
      if (w <= 0) {
        out[i] = px[i];
        out[i + 1] = px[i + 1];
        out[i + 2] = px[i + 2];
        continue;
      }
      const [nh, ns, nv] = paint(h, s, v, x, y);
      const [r, g, b] = hsvToRgb(((nh % 360) + 360) % 360, clamp01(ns), clamp01(nv));
      out[i] = px[i] + (r - px[i]) * w;
      out[i + 1] = px[i + 1] + (g - px[i + 1]) * w;
      out[i + 2] = px[i + 2] + (b - px[i + 2]) * w;
    }
  }
  return out;
}

async function encode(img, id, dest = src(id)) {
  // Flatten first: sharp applies resize before composite inside one pipeline.
  const flat = await img.clone().removeAlpha().png().toBuffer();
  for (const quality of [86, 82, 78, 74, 70, 64]) {
    const buf = await sharp(flat)
      .resize(OUT, OUT, { kernel: 'lanczos3' })
      .webp({ quality, effort: 6, smartSubsample: true })
      .toBuffer();
    if (buf.length <= MAX_BYTES) {
      fs.writeFileSync(dest, buf);
      return buf.length;
    }
  }
  throw new Error(`${id}: could not fit the ${MAX_BYTES}-byte budget`);
}

// ---------------------------------------------------------------- overlays (SVG)

const svg = (body) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}">${body}</svg>`);

function halo(hex, opacity, radius, cx = 128, cy = 124) {
  return svg(
    `<defs><radialGradient id="g" cx="${cx}" cy="${cy}" r="${radius}" gradientUnits="userSpaceOnUse">` +
      `<stop offset="0" stop-color="${hex}" stop-opacity="${opacity}"/>` +
      `<stop offset="0.55" stop-color="${hex}" stop-opacity="${opacity * 0.45}"/>` +
      `<stop offset="1" stop-color="${hex}" stop-opacity="0"/></radialGradient></defs>` +
      `<rect width="${W}" height="${W}" fill="url(#g)"/>`,
  );
}

/** One to three gold-white diamond rank pips centred along the bottom of the square. */
function pips(count) {
  const gap = 30;
  const y = 226;
  let body = '';
  for (let k = 0; k < count; k++) {
    const x = 128 + (k - (count - 1) / 2) * gap;
    body +=
      `<path d="M${x} ${y - 13} L${x + 9} ${y} L${x} ${y + 13} L${x - 9} ${y} Z" fill="#f6dc8a" stroke="#3a2608" stroke-width="2.5"/>` +
      `<path d="M${x} ${y - 9} L${x + 4} ${y - 1} L${x} ${y + 1} L${x - 4} ${y - 1} Z" fill="#fff8de"/>`;
  }
  return svg(body);
}

function sparkles(points, size) {
  let body = '';
  for (const [x, y, s] of points) {
    const r = size * s;
    body +=
      `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z" fill="#ffffff" fill-opacity="0.92"/>` +
      `<circle cx="${x}" cy="${y}" r="${r * 0.22}" fill="#ffffff"/>`;
  }
  return svg(body);
}

// Crack lines across the gem face, a dark fracture with a pale lip on its lit side.
function cracks() {
  const paths = [
    'M96 70 L112 98 L104 120 L126 146 L120 172',
    'M112 98 L140 104 L156 92',
    'M126 146 L150 150 L162 176',
    'M150 112 L170 132',
  ];
  return svg(
    paths
      .map(
        (d) =>
          `<path d="${d}" fill="none" stroke="#f4ead8" stroke-opacity="0.55" stroke-width="4" stroke-linejoin="round" transform="translate(-1.5 -1.5)"/>`,
      )
      .join('') +
      paths
        .map(
          (d) =>
            `<path d="${d}" fill="none" stroke="#0c0a0c" stroke-opacity="0.9" stroke-width="2.6" stroke-linejoin="round"/>`,
        )
        .join(''),
  );
}

// ---------------------------------------------------------------- gems

// Each colour keeps one of the three legacy gem cuts so the colours read apart by shape too.
// `gamma` lifts light hues (gold, amber) so they do not read as olive or brown.
const GEM_COLOURS = {
  amber: { source: 'rift_gem_crimson', hue: 30, sat: 1.0, val: 1.1, gamma: 0.85, glow: '#ffb238' },
  ivory: { source: 'rift_gem_azure', hue: 42, sat: 0.18, val: 1.15, glow: '#fff1d2' },
  violet: { source: 'rift_gem_crimson', hue: 278, sat: 0.95, val: 1.05, glow: '#b56bff' },
  golden: { source: 'rift_gem_verdant', hue: 44, sat: 0.95, val: 1.2, gamma: 0.7, glow: '#ffd84a' },
  onyx: { source: 'rift_gem_verdant', hue: 262, sat: 0.24, val: 0.5, gamma: 1.3, glow: '#8a78b8' },
  crimson: { source: 'rift_gem_crimson', native: true, glow: '#ff4048' },
  azure: { source: 'rift_gem_azure', native: true, glow: '#4c8cff' },
  verdant: { source: 'rift_gem_verdant', native: true, glow: '#40e060' },
  sapphire: { source: 'rift_gem_crimson', hue: 220, sat: 0.95, val: 1.1, glow: '#6e9dff' },
  pearl: { source: 'rift_gem_azure', hue: 330, sat: 0.3, val: 1.2, gamma: 0.9, glow: '#ffd6ea' },
};

const RANK_SUFFIX = { D: '_d', C: '_c', B: '_b', A: '', S: '_s', SS: '_ss', SSS: '_sss' };

const RANK_LOOK = {
  D: { sat: 0.42, val: 0.68 },
  C: { sat: 0.6, val: 0.9 },
  B: { sat: 0.85, val: 0.95 },
  A: { sat: 1, val: 1 },
  S: { sat: 1.05, val: 1.1, halo: 0.55, pips: 1 },
  SS: { sat: 1.1, val: 1.18, halo: 0.75, pips: 2, sparkle: 1 },
  SSS: { sat: 1.12, val: 1.26, halo: 0.95, pips: 3, sparkle: 3 },
};

/** The subject weight of a gem painting: the gem and its glow, not the dark ground. */
const gemSubject = (v) => smooth(0.16, 0.34, v);

/** Blend two recolours of one painting per pixel by `weight(pixel index)`. */
function blend(a, b, weight) {
  const out = new Float32Array(a.length);
  for (let p = 0; p < a.length / 3; p++) {
    const w = weight(p);
    for (let k = 0; k < 3; k++) out[p * 3 + k] = a[p * 3 + k] + (b[p * 3 + k] - a[p * 3 + k]) * w;
  }
  return out;
}

async function gemArt(colour, rank) {
  const c = GEM_COLOURS[colour];
  const look = RANK_LOOK[rank];
  const px = await loadRaw(c.source);
  const seed = Object.keys(GEM_COLOURS).indexOf(colour) * 17 + Object.keys(RANK_LOOK).indexOf(rank);
  const gem = recolour(
    px,
    () => 1,
    (h, s, v, x, y) => {
      const nh = c.native ? h : c.hue;
      let ns = c.native ? s : s * c.sat;
      let nv = c.native ? v : v ** (c.gamma ?? 1) * c.val;
      // Keep specular whites white: a bright, unsaturated highlight is light, not colour.
      if (!c.native && s < 0.25 && v > 0.8) ns = s * 0.5;
      ns *= look.sat;
      nv *= look.val;
      if (rank === 'C') {
        // Cloudy: a milky internal haze that lifts value and drains colour in drifting patches.
        const cloud = smooth(0.35, 0.75, valueNoise(x, y, 22, seed));
        ns *= 1 - 0.65 * cloud;
        nv = nv + (0.82 - nv) * 0.5 * cloud;
      } else if (rank === 'B') {
        // Rough: unpolished facets (value banding) and a stony grain.
        nv = Math.round(nv * 5) / 5;
        nv *= 0.86 + 0.22 * noise(x >> 1, y >> 1, seed);
      } else if (rank === 'D') {
        nv *= 0.9 + 0.12 * noise(x, y, seed);
      }
      return [nh, ns, nv];
    },
  );
  // The dark ground keeps its value but settles to one neutral night blue, so no colour
  // inherits its source gem's tinted vignette. Native colours keep their own painting.
  const ground = c.native
    ? px
    : recolour(
        px,
        () => 1,
        (_h, s, v) => [226, Math.min(s, 0.55), v],
      );
  const out = blend(ground, gem, (p) => {
    const i = p * 3;
    return gemSubject(Math.max(px[i], px[i + 1], px[i + 2]));
  });
  const layers = [];
  if (rank === 'D') layers.push({ input: cracks() });
  if (look.halo) layers.push({ input: halo(c.glow, look.halo, 120), blend: 'screen' });
  if (look.sparkle) {
    const pts = [
      [84, 70, 1],
      [176, 84, 0.7],
      [170, 176, 0.85],
    ].slice(0, look.sparkle);
    layers.push({ input: sparkles(pts, 16) });
  }
  if (look.pips) layers.push({ input: pips(look.pips) });
  const img = toSharp(out);
  return layers.length ? img.composite(layers) : img;
}

// ---------------------------------------------------------------- band and parts

const RIFT_VIOLET = 276;

async function bandArt() {
  // The Riftbound band reforged: its red rift-light turned violet, four coloured sockets set
  // into the front of the hoop.
  const px = await loadRaw('riftbound_band_of_might');
  const out = recolour(
    px,
    (h, s, v) =>
      s > 0.28 && (h < 30 || h > 320) ? smooth(0.28, 0.45, s) * smooth(0.08, 0.2, v) : 0,
    (_h, s, v) => [RIFT_VIOLET, Math.min(1, s * 1.05), Math.min(1, v * 1.15)],
  );
  const sockets = [
    [86, 206, '#ffb238'],
    [114, 214, '#ff4048'],
    [144, 214, '#4c8cff'],
    [172, 206, '#40e060'],
  ];
  const body = sockets
    .map(
      ([x, y, fill]) =>
        `<circle cx="${x}" cy="${y}" r="11" fill="#2a2230" stroke="#9c94a8" stroke-width="3"/>` +
        `<circle cx="${x}" cy="${y}" r="7.5" fill="${fill}"/>` +
        `<circle cx="${x - 2.5}" cy="${y - 2.5}" r="2.4" fill="#ffffff" fill-opacity="0.85"/>`,
    )
    .join('');
  return toSharp(out).composite([
    { input: halo('#a060ff', 0.28, 110, 128, 110), blend: 'screen' },
    { input: svg(body) },
  ]);
}

async function frameArt() {
  // The Band Frame: the bare etched hoop, cold steel with an empty violet-lit seat.
  const px = await loadRaw('etched_iron_loop');
  const out = recolour(
    px,
    (_h, _s, v) => smooth(0.1, 0.25, v),
    (h, s, v) =>
      s > 0.35 && h > 190 && h < 260 ? [RIFT_VIOLET, s * 0.9, v * 1.1] : [222, s * 0.6, v * 1.12],
  );
  return toSharp(out);
}

async function coreArt() {
  // The Rift Core: the cracked stone heart split open, violet rift-light pouring from inside.
  const px = await loadRaw('guardian_core');
  const out = recolour(
    px,
    (_h, _s, v) => smooth(0.08, 0.2, v),
    (_h, s, v) => [258, Math.min(1, s * 0.6 + 0.12), v * 0.95],
  );
  return toSharp(out).composite([
    { input: halo('#c070ff', 1, 84, 150, 122), blend: 'screen' },
    { input: halo('#f4e4ff', 0.75, 30, 152, 124), blend: 'screen' },
  ]);
}

async function settingArt(rank) {
  // The rank-up Settings: one prismglass mount, the lens and rim warming by rank
  // (B cool blue steel, A violet silver, S gold with a halo).
  const look = {
    B: { hue: 212, sat: 0.55, rimHue: 215, rimSat: 0.12 },
    A: { hue: RIFT_VIOLET, sat: 0.6, rimHue: 270, rimSat: 0.16 },
    S: { hue: 44, sat: 0.65, rimHue: 42, rimSat: 0.55, halo: true },
  }[rank];
  const px = await loadRaw('prismglass_setting');
  const out = recolour(
    px,
    (_h, _s, v) => smooth(0.12, 0.28, v),
    (_h, s, v, x, y) => {
      const lens = Math.hypot(x - 132, y - 120) < 62;
      return lens
        ? [look.hue, Math.min(1, s + look.sat), v * 1.02]
        : [look.rimHue, Math.min(1, s * 0.5 + look.rimSat), v * (rank === 'S' ? 1.1 : 1)];
    },
  );
  const img = toSharp(out);
  return look.halo
    ? img.composite([{ input: halo('#ffd060', 0.4, 100, 132, 120), blend: 'screen' }])
    : img;
}

async function claspArt() {
  // The Bezel Clasp: the prong-set loop in warm brass, its crown prong catching the light.
  const px = await loadRaw('prismglass_loop');
  const out = recolour(
    px,
    (_h, _s, v) => smooth(0.12, 0.3, v),
    (_h, s, v) => [38, Math.min(1, s * 0.6 + 0.5), v * 1.05],
  );
  return toSharp(out).composite([{ input: halo('#ffe0a0', 0.5, 26, 128, 52), blend: 'screen' }]);
}

async function sigilArt() {
  // The Releasing Sigil: the warded seal turned to rift violet, its centre opened white.
  const px = await loadRaw('gravecaller_sigil');
  const out = recolour(
    px,
    (h, _s, v) => smooth(0.08, 0.2, v) * (h > 90 && h < 200 ? 1 : 0.35),
    (_h, s, v) => [RIFT_VIOLET, Math.min(1, s * 1.1), Math.min(1, v * 1.2)],
  );
  return toSharp(out).composite([{ input: halo('#e8d0ff', 0.7, 44, 128, 122), blend: 'screen' }]);
}

async function patternArt(colour, gem) {
  // A transmute pattern: the jeweller's pattern parchment, its ribbon dyed and its ring
  // emblem holding the target colour's gem.
  const c = GEM_COLOURS[colour];
  const hue = c.native ? { crimson: 355, azure: 218, verdant: 130 }[colour] : c.hue;
  const px = await loadRaw('pattern_prismglass_loop');
  const out = recolour(
    px,
    (h, s, v, _x, y) => (y > 140 && h > 190 && h < 280 && s > 0.06 && v > 0.25 ? 1 : 0),
    (_h, s, v) => [hue, Math.min(1, s * 2.4 + 0.25), v * (colour === 'onyx' ? 0.6 : 0.95)],
  );
  // The gem, cut from its painting with a soft round mask, set in the ring emblem.
  const gemSize = 74;
  const gemPng = await sharp(await gem.clone().removeAlpha().png().toBuffer())
    .resize(gemSize, gemSize)
    .ensureAlpha()
    .composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${gemSize}" height="${gemSize}"><defs><radialGradient id="m"><stop offset="0.62" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle cx="${gemSize / 2}" cy="${gemSize / 2}" r="${gemSize / 2}" fill="url(#m)"/></svg>`,
        ),
        blend: 'dest-in',
      },
    ])
    .png()
    .toBuffer();
  return toSharp(out).composite([
    { input: halo(c.glow, 0.35, 48, 128, 98), blend: 'screen' },
    { input: gemPng, left: 128 - gemSize / 2, top: 98 - gemSize / 2 },
  ]);
}

// ---------------------------------------------------------------- ranked upgrades

// Ranked Core and band art are paired by material. Additional rings and the
// spell are copy-specific UI art, separate from the catalog's base WebP.
const RANKED_ART = {
  B: {
    band: 'riftbound_band_of_insight',
    core: 'wyrmfall_core',
    coreId: 'condensed_rift_core',
    hue: 202,
    light: '#42e7ff',
    centre: [128, 90],
  },
  A: {
    band: 'collapsar_band_of_nyxaris',
    core: 'lastflame_core',
    coreId: 'resonating_rift_core',
    hue: 276,
    light: '#dc76ff',
    centre: [119, 71],
  },
  S: {
    band: 'champion_rift_band',
    core: 'guardian_core',
    coreId: 'prismatic_rift_core',
    hue: 40,
    light: '#ffca55',
    centre: [127, 72],
  },
};

// A tight coil of light winding into a dark centre. Each stroke follows
// the same inward spiral, with gaps for the faceted base stone to show.
function vortex(x, y, radius) {
  let strokes = '';
  for (let k = 0; k < 36; k++) {
    const light = ['#ad66ff', '#fff4ff', '#54e7ff'][k % 3];
    const theta = k * 2.4;
    const r = radius * (0.42 + 0.58 * noise(k, 5, 3));
    const a = Math.cos(theta);
    const b = Math.sin(theta);
    strokes += `<path d="M ${a * r} ${b * r} Q ${-b * r} ${a * r} ${-a * r * 0.28} ${-b * r * 0.28}" stroke="${light}" stroke-width="${radius * 0.06}" opacity="0.69" fill="none"/>`;
  }
  return svg(
    `<g transform="translate(${x} ${y}) scale(1 .92)">${strokes}<circle r="${radius * 0.22}" fill="#170a36"/></g>`,
  );
}

async function rankedArt(rank, kind) {
  const look = RANKED_ART[rank];
  const band = kind === 'band';
  const px = await loadRaw(look[kind]);
  const [cx, cy] = band ? look.centre : [128, 128];
  const out = recolour(
    px,
    (_h, _s, v) => smooth(0.08, 0.24, v),
    (h, s, v, x, y) => {
      if (rank === 'S' && !band) {
        const hue = (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
        return [hue + 42 + (x - cx) * 0.25, s * 0.4 + 0.5, v * 1.32];
      }
      if (band && rank === 'S' && Math.hypot(x - cx, y - cy) < 48) return [268, s, v];
      if (band && rank === 'A' && h < 90) return [238, s * 0.28, v * 1.12];
      return [look.hue + (h % 40) * 0.35, s * 0.7 + (rank === 'S' ? 0.44 : 0.2), v * 1.14];
    },
  );
  const layers = [{ input: halo(look.light, 0.52, band ? 65 : 115, cx, cy), blend: 'screen' }];
  if (rank === 'S') layers.push({ input: vortex(cx, cy, band ? 36 : 62) });
  if (rank === 'A' && !band) {
    const rings = [-27, 27]
      .map(
        (angle) =>
          `<ellipse transform="rotate(${angle},128,128)" cx="128" cy="128" rx="108" ry="43" fill="none" stroke="#e7c6ff" stroke-width="3" opacity=".73"/>`,
      )
      .join('');
    layers.push({ input: svg(rings) });
  }
  layers.push({
    input: sparkles(
      [
        [cx - 25, cy - 20, 1],
        [cx + 37, cy + 7, 0.64],
      ],
      17,
    ),
  });
  return toSharp(out).composite(layers);
}

async function riftwalkArt() {
  const pixels = await loadRaw('../skills/warlock/abyssal_rift');
  const out = recolour(
    pixels,
    () => 1,
    (h, s, v) => [h + 65, s, v],
  );
  const gems = [
    [61, 82, '#ffb238'],
    [187, 66, '#ff4055'],
    [202, 177, '#4ccfff'],
    [78, 191, '#40e060'],
  ];
  const body = gems
    .map(
      ([x, y, colour]) =>
        `<g transform="translate(${x},${y}) rotate(19)"><path d="M0,-24 L15,0 L0,24 L-15,0 Z" fill="${colour}" stroke="white" stroke-width="2"/><path d="M0,-24 L-15,0 H0 Z" fill="#fff" opacity=".72"/><path d="M0,0 H15 L0,24 Z" fill="#12042b" opacity=".52"/></g>`,
    )
    .join('');
  return toSharp(out).composite([
    ...gems.map(([x, y, colour]) => ({ input: halo(colour, 0.8, 50, x, y), blend: 'screen' })),
    { input: svg(body) },
    { input: vortex(128, 128, 54) },
  ]);
}

// ---------------------------------------------------------------- driver

async function main() {
  const { RIFTFORGED_BAND_ITEMS } = await import('../src/sim/content/rift/band_items.ts');
  const written = [];
  const write = async (id, img, dest) => {
    const bytes = await encode(img, id, dest);
    written.push(id);
    console.log(`${id}.webp ${bytes} bytes`);
  };

  const aGems = {};
  for (const colour of Object.keys(GEM_COLOURS)) {
    for (const rank of Object.keys(RANK_LOOK)) {
      const id = `rift_gem_${colour}${RANK_SUFFIX[rank]}`;
      const isLegacy = !GEM_COLOURS[colour].hue && rank === 'A';
      const exists = id in RIFTFORGED_BAND_ITEMS;
      if (rank === 'A')
        aGems[colour] = isLegacy ? sharp(src(id)).resize(W, W) : await gemArt(colour, rank);
      if (isLegacy || !exists) continue;
      await write(id, rank === 'A' ? aGems[colour] : await gemArt(colour, rank));
    }
  }
  await write('riftforged_band', await bandArt());
  await write('riftforged_band_frame', await frameArt());
  await write('rift_core', await coreArt());
  for (const rank of ['B', 'A', 'S'])
    await write(`rift_setting_${rank.toLowerCase()}`, await settingArt(rank));
  await write('bezel_clasp', await claspArt());
  await write('releasing_sigil', await sigilArt());
  for (const colour of Object.keys(GEM_COLOURS))
    await write(`pattern_rift_transmute_${colour}`, await patternArt(colour, aGems[colour]));

  const uiDir = path.join(ROOT, 'public', 'ui', 'rift');
  fs.mkdirSync(uiDir, { recursive: true });
  for (const [rank, info] of Object.entries(RANKED_ART)) {
    await write(info.coreId, await rankedArt(rank, 'core'));
    const id = `riftforged_band_${rank.toLowerCase()}`;
    await write(id, await rankedArt(rank, 'band'), path.join(uiDir, `${id}.webp`));
  }
  await write('riftwalk', await riftwalkArt(), path.join(uiDir, 'riftwalk.webp'));

  const missing = Object.keys(RIFTFORGED_BAND_ITEMS).filter((id) => !written.includes(id));
  if (missing.length) throw new Error(`no art recipe for: ${missing.join(', ')}`);
  console.log(`wrote ${written.length} icons`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
