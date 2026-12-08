// Geometry builders for the ranked-rift kit's playtest-round mechanics
// (rift_kit_brute_charge_fx.ts, rift_kit_sky_strike_fx.ts,
// rift_kit_abyss_fx.ts). Every shape is built ONCE at a painter's
// construction under the kit's compile gate. Soft edges and surface detail
// are baked into vertex colour (the kit's one additive vertex-colour program,
// or the lit stone's vertex tint), never a texture, and every random-looking
// detail comes from a stable hash (riftKitHash01), so the same pillar looks
// the same on every client.

import * as THREE from 'three';
import {
  RIFT_KIT_PILLAR_HEIGHT,
  RIFT_KIT_TENTACLE_POINTS,
  riftKitHash01,
} from './rift_kit_mechanics_fx_core';

function finish(
  positions: number[],
  colors: number[],
  indices: number[] | null,
): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (indices) g.setIndex(indices);
  return g;
}

/** The weathered stone the pillars and their rubble share (vertex tint). */
const STONE = new THREE.Color(0x7a7062);
const STONE_DARK = new THREE.Color(0x3b352e);
const STONE_PALE = new THREE.Color(0xa39883);
const MOSS = new THREE.Color(0x4f6a2c);
const _c = new THREE.Color();

/** Height band (yards) of the carved rune ring on every pillar. */
export const PILLAR_RUNE_Y0 = 1.85;
export const PILLAR_RUNE_Y1 = 2.55;

/** A rough standing stone (radius ~1, base at y 0, RIFT_KIT_PILLAR_HEIGHT
 *  tall): nine irregular faces that wander and twist up the shaft, a flared
 *  foot buried below the floor, a smooth carved band where the runes sit, a
 *  broken uneven crown, and vertex tint for weathering, two dark vertical
 *  cracks and moss creeping up the foot. Draw it flat-shaded and lit. */
export function stonePillarGeometry(): THREE.BufferGeometry {
  const sides = 9;
  const H = RIFT_KIT_PILLAR_HEIGHT;
  // Ring heights: buried foot, flare, shaft rows, the rune band (smooth),
  // more shaft, the crown.
  const rows = [-0.5, 0, 0.35, 0.9, 1.45, PILLAR_RUNE_Y0, PILLAR_RUNE_Y1, 3.05, 3.55, 4.0, H];
  const radius = [1.22, 1.18, 1.08, 1.0, 0.98, 0.95, 0.95, 0.93, 0.9, 0.88, 0.8];
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const ring = sides + 1;
  for (let r = 0; r < rows.length; r++) {
    const band = rows[r] === PILLAR_RUNE_Y0 || rows[r] === PILLAR_RUNE_Y1;
    for (let s = 0; s <= sides; s++) {
      const j = s % sides;
      const twist = r * 0.06;
      const a = (j / sides) * Math.PI * 2 + twist + (riftKitHash01(j * 3.7 + 1.1) - 0.5) * 0.3;
      const jitter = band ? 0 : (riftKitHash01(r * 13.1 + j * 7.3) - 0.5) * 0.26;
      const rr = radius[r] * (1 + jitter);
      // The crown is broken: its ring dips and lifts unevenly.
      const y = r === rows.length - 1 ? H - 0.45 * riftKitHash01(j * 5.9 + 2.2) : rows[r];
      positions.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
      const h = riftKitHash01(r * 2.3 + j * 11.7);
      _c.copy(STONE).lerp(h > 0.5 ? STONE_PALE : STONE_DARK, Math.abs(h - 0.5) * 0.9);
      // Two dark vertical cracks running up the shaft.
      if ((j === 2 || j === 6) && r >= 2 && r <= 8 && !band) _c.lerp(STONE_DARK, 0.75);
      // Moss creeping up the foot on the damp side.
      const moss = y < 1.4 ? riftKitHash01(j * 1.9 + r * 0.7 + 4.4) * (1 - y / 1.4) : 0;
      if (moss > 0.25) _c.lerp(MOSS, Math.min(0.85, moss * 1.3));
      // The carved band is smoother, paler dressed stone.
      if (band) _c.lerp(STONE_PALE, 0.35);
      if (r === rows.length - 1) _c.lerp(STONE_PALE, 0.25);
      colors.push(_c.r, _c.g, _c.b);
    }
  }
  for (let r = 0; r < rows.length - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * ring + s;
      const b = a + ring;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  // The crown cap: a fan to an off-centre peak.
  const top = positions.length / 3;
  positions.push(0.12, H - 0.15, -0.08);
  _c.copy(STONE_PALE);
  colors.push(_c.r, _c.g, _c.b);
  const last = (rows.length - 1) * ring;
  for (let s = 0; s < sides; s++) indices.push(last + s, top, last + s + 1);
  const g = finish(positions, colors, indices);
  g.computeVertexNormals();
  return g;
}

/** The carved runes on the pillar's smooth band: short glyph strokes (a
 *  stem with angled bars) standing just proud of the stone at radius 1, with
 *  vertex colour bright at their centre. Additive, tinted per frame. */
export function pillarRuneGeometry(glyphs = 6): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const r = 0.975;
  const yMid = (PILLAR_RUNE_Y0 + PILLAR_RUNE_Y1) / 2;
  const half = (PILLAR_RUNE_Y1 - PILLAR_RUNE_Y0) * 0.36;
  const stroke = (a0: number, y0: number, a1: number, y1: number, w: number): void => {
    // A thin quad on the cylinder surface from (a0, y0) to (a1, y1).
    const base = positions.length / 3;
    const dx = a1 - a0;
    const dy = y1 - y0;
    const len = Math.hypot(dx * r, dy) || 1;
    const nx = (-dy / len) * w;
    const ny = ((dx * r) / len) * w;
    const pts: [number, number][] = [
      [a0 - nx / r, y0 - ny],
      [a0 + nx / r, y0 + ny],
      [a1 + nx / r, y1 + ny],
      [a1 - nx / r, y1 - ny],
    ];
    for (const [a, y] of pts) {
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      colors.push(1, 1, 1);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let g = 0; g < glyphs; g++) {
    const a = (g / glyphs) * Math.PI * 2 + 0.3;
    const span = 0.16;
    stroke(a, yMid - half, a, yMid + half, 0.035);
    const h = riftKitHash01(g * 6.1 + 0.7);
    // Two angled bars per glyph, their shape varying by glyph.
    stroke(a, yMid + half * 0.6, a + span * (h > 0.5 ? 1 : -1), yMid + half * 0.1, 0.03);
    stroke(a, yMid - half * 0.2, a - span * (h > 0.3 ? 1 : -1), yMid - half * 0.8, 0.03);
  }
  // The band's two ring lines framing the glyphs.
  const segs = 36;
  for (const y of [PILLAR_RUNE_Y0 + 0.04, PILLAR_RUNE_Y1 - 0.04]) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      stroke(a0, y, a1, y, 0.018);
    }
  }
  return finish(positions, colors, indices);
}

/** A broken stone chunk (radius ~1): a dodecahedron with every corner pushed
 *  in or out by a stable hash, flat faces, stone tint. */
export function rockChunkGeometry(seed = 1): THREE.BufferGeometry {
  const src = new THREE.DodecahedronGeometry(1, 0).toNonIndexed();
  const pos = src.getAttribute('position');
  const colors: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Corners shared between faces get the same push (hash on the position).
    const key =
      Math.round(v.x * 97) * 0.13 + Math.round(v.y * 89) * 0.29 + Math.round(v.z * 83) * 0.41;
    const k = 0.72 + 0.5 * riftKitHash01(key + seed * 7.7);
    v.multiplyScalar(k);
    v.y *= 0.78;
    pos.setXYZ(i, v.x, v.y, v.z);
    const h = riftKitHash01(Math.floor(i / 3) * 3.1 + seed);
    _c.copy(STONE).lerp(h > 0.5 ? STONE_PALE : STONE_DARK, Math.abs(h - 0.5));
    colors.push(_c.r, _c.g, _c.b);
  }
  src.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  src.deleteAttribute('uv');
  src.computeVertexNormals();
  return src;
}

/** The charge lane's rim profile (x 0..1 along, z -1..1 across the exact
 *  half width): bright crisp rims at |z| = 1 with a soft falloff outside and
 *  a faint body between, constant along the lane so a stretch never smears
 *  it. */
export function laneRimGeometry(): THREE.BufferGeometry {
  const zs = [-1.1, -1, -0.9, -0.7, 0, 0.7, 0.9, 1, 1.1];
  const ks = [0, 1, 0.45, 0.16, 0.1, 0.16, 0.45, 1, 0];
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const x of [0, 1]) {
    for (let j = 0; j < zs.length; j++) {
      positions.push(x, 0, zs[j]);
      colors.push(ks[j], ks[j], ks[j]);
    }
  }
  const n = zs.length;
  for (let j = 0; j < n - 1; j++) indices.push(j, j + 1, n + j, j + 1, n + j + 1, n + j);
  return finish(positions, colors, indices);
}

/** The lane's fill (a cast bar on the floor): x 0..1 along, a soft body
 *  across, brightest at its leading edge (x = 1). */
export function laneFillGeometry(): THREE.BufferGeometry {
  const zs = [-0.95, -0.6, 0, 0.6, 0.95];
  const ks = [0, 0.55, 0.7, 0.55, 0];
  const xs = [0, 0.9, 1];
  const lead = [0.35, 0.7, 1];
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    for (let j = 0; j < zs.length; j++) {
      positions.push(xs[i], 0, zs[j]);
      const k = ks[j] * lead[i];
      colors.push(k, k, k);
    }
  }
  const n = zs.length;
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      indices.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  }
  return finish(positions, colors, indices);
}

/** A flat chevron '>' in the XZ plane pointing +x (about 1 yd across),
 *  bright at its point. */
export function chevronGeometry(): THREE.BufferGeometry {
  const positions = [
    // upper arm
    -0.35, 0, -0.5, -0.05, 0, -0.5, 0.35, 0, 0, 0.05, 0, 0,
    // lower arm
    0.05, 0, 0, 0.35, 0, 0, -0.05, 0, 0.5, -0.35, 0, 0.5,
  ];
  const colors = [0.25, 0.25, 0.25, 0.45, 0.45, 0.45, 1, 1, 1, 0.8, 0.8, 0.8];
  colors.push(0.8, 0.8, 0.8, 1, 1, 1, 0.45, 0.45, 0.45, 0.25, 0.25, 0.25);
  const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  return finish(positions, colors, indices);
}

/** Four inward-pointing ticks round a unit circle (XZ): the marked player's
 *  reticle, spun under them. */
export function reticleGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const base = positions.length / 3;
    // A wedge from the ring (outer, wide) to a point inside it.
    const w = 0.13;
    positions.push(c * 1.15 - s * w, 0, s * 1.15 + c * w);
    positions.push(c * 1.15 + s * w, 0, s * 1.15 - c * w);
    positions.push(c * 0.72, 0, s * 0.72);
    colors.push(0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 1, 1, 1);
    indices.push(base, base + 1, base + 2);
  }
  return finish(positions, colors, indices);
}

/** A five-point star, two crossed flat stars (XY and ZY planes) so it reads
 *  from every side as it tumbles; radius 1, bright core. */
export function starGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let plane = 0; plane < 2; plane++) {
    const base = positions.length / 3;
    positions.push(0, 0, 0);
    colors.push(1, 1, 1);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 === 0 ? 1 : 0.42;
      const u = Math.cos(a) * r;
      const v = Math.sin(a) * r;
      if (plane === 0) positions.push(u, v, 0);
      else positions.push(0, v, u);
      const k = i % 2 === 0 ? 0.55 : 0.85;
      colors.push(k, k, k);
    }
    for (let i = 0; i < 10; i++) indices.push(base, base + 1 + i, base + 1 + ((i + 1) % 10));
  }
  return finish(positions, colors, indices);
}

/** An ink puddle's body (XZ, radius 1): a fan whose outline wanders between
 *  0.92 and 1 (never past the hit radius, so the rim stays the edge). */
export function puddleGeometry(seed = 1): THREE.BufferGeometry {
  const segs = 48;
  const positions: number[] = [0, 0, 0];
  const colors: number[] = [1, 1, 1];
  const indices: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const lobe = 0.5 + 0.5 * Math.sin(a * 3 + seed) * Math.cos(a * 5 - seed * 0.7);
    const r = 0.92 + 0.08 * lobe;
    positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    colors.push(1, 1, 1);
    indices.push(0, 1 + i, 1 + ((i + 1) % segs));
  }
  return finish(positions, colors, indices);
}

/** The puddle's wet sheen (XZ, radius 1): soft highlight blobs off to one
 *  side and a faint glossy edge, black elsewhere. Additive at a low opacity,
 *  it reads as light on dark liquid. */
export function puddleGlossGeometry(): THREE.BufferGeometry {
  const rings = 8;
  const segs = 40;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const spots: [number, number, number][] = [
    [-0.35, -0.3, 0.32],
    [0.1, -0.5, 0.2],
    [-0.55, 0.1, 0.18],
  ];
  for (let r = 0; r <= rings; r++) {
    const rr = (r / rings) * 0.97;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      let k = 0;
      for (const [sx, sz, sr] of spots) {
        const d = Math.hypot(x - sx, z - sz) / sr;
        k += Math.exp(-d * d * 2.2);
      }
      // A thin bright meniscus just inside the edge.
      k += 0.35 * Math.exp(-(((rr - 0.9) / 0.05) ** 2));
      k = Math.min(1, k);
      positions.push(x, 0, z);
      colors.push(k, k, k);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * segs + s;
      const b = r * segs + ((s + 1) % segs);
      indices.push(a, b, a + segs, b, b + segs, a + segs);
    }
  }
  return finish(positions, colors, indices);
}

/** Sides of every tentacle tube ring. */
export const TENTACLE_SIDES = 10;

/** The index buffer of one tentacle tube (RIFT_KIT_TENTACLE_POINTS rings of
 *  TENTACLE_SIDES, wrapping round), shared by every tentacle's body. */
export function tentacleIndices(): number[] {
  const out: number[] = [];
  const m = TENTACLE_SIDES;
  for (let i = 0; i < RIFT_KIT_TENTACLE_POINTS - 1; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * m + j;
      const b = i * m + ((j + 1) % m);
      out.push(a, a + m, b, b, a + m, b + m);
    }
  }
  return out;
}

const SKIN_BACK = new THREE.Color(0x0a1f2b);
const SKIN_BELLY = new THREE.Color(0x3d7f80);
const SUCKER = new THREE.Color(0x9fe3d8);

/** True when side `j` of a tube ring is on the tentacle's belly (the sucker
 *  rows face the inside of its curl). */
function belly(j: number): number {
  const a = (j / TENTACLE_SIDES) * Math.PI * 2;
  return Math.max(0, -Math.cos(a));
}

/** The tentacle's static skin tint (lit body): an abyss-dark back, a paler
 *  teal belly and pale sucker discs in two rows along it, the tip lighter. */
export function tentacleSkinColors(): Float32Array {
  const m = TENTACLE_SIDES;
  const out = new Float32Array(RIFT_KIT_TENTACLE_POINTS * m * 3);
  for (let i = 0; i < RIFT_KIT_TENTACLE_POINTS; i++) {
    for (let j = 0; j < m; j++) {
      const b = belly(j);
      _c.copy(SKIN_BACK).lerp(SKIN_BELLY, b * 0.85);
      if (b > 0.75 && i % 2 === 1 && i < RIFT_KIT_TENTACLE_POINTS - 2) _c.lerp(SUCKER, 0.7);
      _c.multiplyScalar(0.85 + 0.3 * (i / RIFT_KIT_TENTACLE_POINTS));
      const o = (i * m + j) * 3;
      out[o] = _c.r;
      out[o + 1] = _c.g;
      out[o + 2] = _c.b;
    }
  }
  return out;
}

/** The tentacle's glow tint (an additive twin on the same positions): the
 *  sucker discs and a faint vein down the back glowing abyssal teal, the
 *  tip brightest, everything else black. */
export function tentacleGlowColors(): Float32Array {
  const m = TENTACLE_SIDES;
  const out = new Float32Array(RIFT_KIT_TENTACLE_POINTS * m * 3);
  for (let i = 0; i < RIFT_KIT_TENTACLE_POINTS; i++) {
    const s = i / (RIFT_KIT_TENTACLE_POINTS - 1);
    for (let j = 0; j < m; j++) {
      const b = belly(j);
      let k = 0;
      if (b > 0.75 && i % 2 === 1 && i < RIFT_KIT_TENTACLE_POINTS - 2) k = 0.9;
      if (j === 0) k = Math.max(k, 0.35 * (1 - s));
      if (s > 0.85) k = Math.max(k, 0.7);
      const o = (i * m + j) * 3;
      out[o] = out[o + 1] = out[o + 2] = k;
    }
  }
  return out;
}
