// Writes public/ui/items/grand_angling_catch_basket.webp: the Catch Basket's bag
// icon, an original hand-written SVG (a wicker creel with a leather strap, a fly
// hooked on the lid) rasterised with sharp to the 128px item-icon WebP on the
// house style's opaque dark ground. No text-to-image generation, no reference art.
// Deterministic.   node scripts/fishing_tournament/build_basket_icon.mjs
import sharp from 'sharp';

const weave = [];
for (let row = 0; row < 5; row++) {
  for (let col = 0; col < 7; col++) {
    const x = 30 + col * 10 + (row % 2) * 5;
    const y = 62 + row * 9;
    weave.push(
      `<path d="M${x} ${y} q5 -4 10 0 q-5 4 -10 0z" fill="${(row + col) % 2 ? '#c99a52' : '#a87a3a'}"/>`,
    );
  }
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 128 128">
  <defs>
    <radialGradient id="bg" cx="0.35" cy="0.3" r="0.9">
      <stop offset="0" stop-color="#2c3a3a"/>
      <stop offset="1" stop-color="#0f1515"/>
    </radialGradient>
    <linearGradient id="lid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d8ae68"/>
      <stop offset="1" stop-color="#9a6e34"/>
    </linearGradient>
    <clipPath id="body"><path d="M26 58 L102 58 L96 108 Q64 116 32 108 Z"/></clipPath>
  </defs>
  <rect width="128" height="128" fill="url(#bg)"/>
  <path d="M30 40 Q64 6 98 40" fill="none" stroke="#5a3a1e" stroke-width="6" stroke-linecap="round"/>
  <path d="M26 58 L102 58 L96 108 Q64 116 32 108 Z" fill="#8a6230"/>
  <g clip-path="url(#body)">${weave.join('')}</g>
  <path d="M26 58 L102 58 L96 108 Q64 116 32 108 Z" fill="none" stroke="#4a2e14" stroke-width="2.5"/>
  <path d="M22 46 Q64 36 106 46 L104 60 Q64 52 24 60 Z" fill="url(#lid)" stroke="#4a2e14" stroke-width="2.5"/>
  <rect x="58" y="52" width="12" height="16" rx="2" fill="#6a4020" stroke="#2e1a0c" stroke-width="1.5"/>
  <circle cx="64" cy="60" r="2.4" fill="#e8c96a"/>
  <path d="M80 44 l10 -6 l-2 6 z" fill="#c83a2a"/>
  <path d="M80 44 l9 2 l-3 3 z" fill="#e8c23a"/>
  <path d="M90 38 q4 2 2 7" fill="none" stroke="#d8d8d8" stroke-width="1.2"/>
  <path d="M30 40 Q64 6 98 40" fill="none" stroke="#a0703c" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
</svg>`;

await sharp(Buffer.from(svg))
  .resize(128, 128)
  .webp({ quality: 90 })
  .toFile('public/ui/items/grand_angling_catch_basket.webp');
console.log('public/ui/items/grand_angling_catch_basket.webp');

// The Master Baiter's Writ (public/ui/items/grand_angler_writ.webp): a rolled
// parchment tied with a blue ribbon, a gold wax seal stamped with a leaping fish.
const writ = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 128 128">
  <defs>
    <radialGradient id="bg" cx="0.35" cy="0.3" r="0.9">
      <stop offset="0" stop-color="#3a2c4a"/>
      <stop offset="1" stop-color="#120c18"/>
    </radialGradient>
    <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f3e4bd"/>
      <stop offset="0.5" stop-color="#e2cc94"/>
      <stop offset="1" stop-color="#b8995a"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" fill="url(#bg)"/>
  <g transform="rotate(-28 64 64)">
    <rect x="20" y="48" width="88" height="32" rx="14" fill="url(#paper)" stroke="#6a4e24" stroke-width="2.5"/>
    <ellipse cx="22" cy="64" rx="7" ry="16" fill="#d8c088" stroke="#6a4e24" stroke-width="2"/>
    <ellipse cx="22" cy="64" rx="3" ry="8" fill="#a88a50"/>
    <rect x="58" y="46" width="10" height="36" fill="#2f6fb8" stroke="#1a3a66" stroke-width="1.5"/>
    <path d="M60 82 l-6 18 l7 -4 l3 7 l3 -21 z" fill="#2f6fb8" stroke="#1a3a66" stroke-width="1.2"/>
    <circle cx="63" cy="64" r="13" fill="#e0b23a" stroke="#7a5a14" stroke-width="2"/>
    <path d="M55 66 q5 -9 13 -4 l5 -4 l-1 6 l3 4 l-6 -1 q-8 5 -14 -1z" fill="#8a6414"/>
  </g>
</svg>`;
await sharp(Buffer.from(writ))
  .resize(128, 128)
  .webp({ quality: 90 })
  .toFile('public/ui/items/grand_angler_writ.webp');
console.log('public/ui/items/grand_angler_writ.webp');
