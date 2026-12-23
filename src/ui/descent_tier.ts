// Presentation for the Descent Sigil (src/sim/descent_tier.ts): the rung's
// display name, its metal colors, and the procedural SVG badge the nameplate and
// the leaderboard draw. A delve archway with stairs going down to a lantern
// flame; each rung adds detail (more steps, rivets, wings, a rift crack, a
// crest). Font-free inline SVG, viewBox 0 0 64 64, DOM-free apart from the
// data URL string.
import {
  DESCENT_TIER_DEFS,
  type DescentTierCore,
  type DescentTierKey,
  descentTierFor,
} from '../sim/descent_tier';
import { type TranslationKey, t } from './i18n';

export interface DescentTierLook {
  /** Frame line: the color the sigil reads as at distance. */
  ring: string;
  /** Dark contour and well. */
  edge: string;
  /** Stair fill. */
  mid: string;
  /** Flame and highlights; also the floor number's color. */
  lite: string;
  steps: number;
  rivets?: boolean;
  wings?: boolean;
  rift?: boolean;
  crest?: boolean;
}

const LOOKS: Record<DescentTierKey, DescentTierLook> = {
  delver: { ring: '#8a8f96', edge: '#2f3236', mid: '#5b6067', lite: '#d4d8dc', steps: 2 },
  deepdelver: { ring: '#b4793f', edge: '#3f250f', mid: '#7a4d24', lite: '#f2b779', steps: 3 },
  unfathomed: {
    ring: '#c3ccd6',
    edge: '#3c444d',
    mid: '#7d8792',
    lite: '#f1f5f9',
    steps: 4,
    rivets: true,
  },
  abyssbound: {
    ring: '#e8b93a',
    edge: '#4d360a',
    mid: '#a8801c',
    lite: '#fff0b8',
    steps: 5,
    rivets: true,
    wings: true,
  },
  riftbound: {
    ring: '#9a6cf0',
    edge: '#241640',
    mid: '#5e3fa6',
    lite: '#d3c0ff',
    steps: 5,
    rivets: true,
    wings: true,
    rift: true,
  },
  voidwalker: {
    ring: '#e6dcff',
    edge: '#33245e',
    mid: '#8f78d8',
    lite: '#ffffff',
    steps: 6,
    rivets: true,
    wings: true,
    rift: true,
    crest: true,
  },
};

export function descentTierLook(key: DescentTierKey): DescentTierLook {
  return LOOKS[key];
}

/** The rung's display name, e.g. "Abyssbound". */
export function descentTierName(tier: DescentTierCore): string {
  return t(`hudChrome.descentSigil.${tier.key}` as TranslationKey);
}

/** The rung a deepest floor reaches, or undefined below the first. */
export function descentTierForBest(best: number | undefined): DescentTierCore | undefined {
  return descentTierFor(best);
}

export { DESCENT_TIER_DEFS };

function sigilSvg(look: DescentTierLook): string {
  const { ring, edge, mid, lite } = look;
  let g = '';
  if (look.wings) {
    g += `<path d="M14 30 L4 24 L8 38 L14 40 Z" fill="${mid}" stroke="${edge}" stroke-width="1.5"/>`;
    g += `<path d="M50 30 L60 24 L56 38 L50 40 Z" fill="${mid}" stroke="${edge}" stroke-width="1.5"/>`;
  }
  if (look.crest) {
    g += `<path d="M22 12 L26 2 L32 8 L38 2 L42 12 Z" fill="${lite}" stroke="${edge}" stroke-width="1.5"/>`;
    g += `<circle cx="32" cy="8" r="2" fill="${mid}"/>`;
  }
  g += `<path d="M13 60 L13 28 Q13 9 32 7 Q51 9 51 28 L51 60 Z" fill="${edge}" stroke="${ring}" stroke-width="4" stroke-linejoin="round"/>`;
  g += '<path d="M18 57 L18 29 Q18 13.5 32 12 Q46 13.5 46 29 L46 57 Z" fill="#14110c"/>';
  const n = look.steps;
  const w = 28 / n;
  const h = 23 / n;
  let stairs = 'M18 34';
  for (let i = 0; i < n; i++) {
    const x = (18 + w * (i + 1)).toFixed(2);
    stairs += ` L${x} ${(34 + h * i).toFixed(2)} L${x} ${(34 + h * (i + 1)).toFixed(2)}`;
  }
  g += `<path d="${stairs} L18 57 Z" fill="${mid}" stroke="${ring}" stroke-width="1"/>`;
  if (look.rift) {
    g += `<path d="M40 16 L36 26 L41 30 L35 42" fill="none" stroke="${lite}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  g += `<path d="M32 17 C28 22 28 26 32 29 C36 26 36 22 32 17 Z" fill="${lite}"/>`;
  g += `<circle cx="32" cy="25.5" r="1.6" fill="${ring}"/>`;
  if (look.rivets) {
    for (const [x, y] of [
      [15.5, 36],
      [48.5, 36],
      [15.5, 50],
      [48.5, 50],
    ]) {
      g += `<circle cx="${x}" cy="${y}" r="1.4" fill="${lite}"/>`;
    }
  }
  return g;
}

const URLS = new Map<string, string>();

/** The rung's sigil as an SVG data URL, square, `size` CSS pixels. */
export function descentTierBadgeDataUrl(tier: DescentTierCore, size: number): string {
  const id = `${tier.key}:${size}`;
  const cached = URLS.get(id);
  if (cached) return cached;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">` +
    `${sigilSvg(LOOKS[tier.key])}</svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  URLS.set(id, url);
  return url;
}
