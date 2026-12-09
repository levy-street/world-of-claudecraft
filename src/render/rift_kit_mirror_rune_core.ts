// The rune circle under the REAL Tholaris while his Mirror of the Void stands
// (rift_kit_void_fx.ts draws it; the tell's timing is riftKitMirrorTellInto).
// Two flat pieces in the XZ plane, unit radius, as non-indexed triangles built
// once at construction:
// - the OUTER rune: a crisp double band (0.94 to 1 and 0.82 to 0.85) with
//   twelve glyphs between them (a bar and a chevron, alternating), so it reads
//   as a written circle, not a plain ring;
// - the INNER rune: a band at 0.5 to 0.53 and a hexagram of thin strips
//   inscribed in it, counter-rotated by the painter.
// Three-free and deterministic: tests pin the float counts and the extent.
// riftKitMirrorTellPlaceInto places the whole tell on the real body.

const GLYPHS = 12;
const BAND_SEGMENTS = 72;

/** Floats one band of `segments` quads needs (2 tris x 3 verts x xyz). */
function bandFloats(segments: number): number {
  return segments * 18;
}

/** Floats the outer rune needs. */
export const RIFT_KIT_MIRROR_RUNE_OUTER_FLOATS =
  bandFloats(BAND_SEGMENTS) * 2 + GLYPHS * (18 + 18 * 2);

/** Floats the inner rune needs. */
export const RIFT_KIT_MIRROR_RUNE_INNER_FLOATS = bandFloats(BAND_SEGMENTS) + 6 * 18;

class Writer {
  o = 0;
  constructor(readonly out: Float32Array) {}

  quad(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    cx: number,
    cz: number,
    dx: number,
    dz: number,
  ): void {
    // a-b one edge, c-d the opposite edge (c under a, d under b).
    this.tri(ax, az, bx, bz, cx, cz);
    this.tri(bx, bz, dx, dz, cx, cz);
  }

  tri(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): void {
    const out = this.out;
    out[this.o++] = ax;
    out[this.o++] = 0;
    out[this.o++] = az;
    out[this.o++] = bx;
    out[this.o++] = 0;
    out[this.o++] = bz;
    out[this.o++] = cx;
    out[this.o++] = 0;
    out[this.o++] = cz;
  }

  band(inner: number, outer: number): void {
    for (let i = 0; i < BAND_SEGMENTS; i++) {
      const a0 = (i / BAND_SEGMENTS) * Math.PI * 2;
      const a1 = ((i + 1) / BAND_SEGMENTS) * Math.PI * 2;
      this.quad(
        Math.sin(a0) * outer,
        Math.cos(a0) * outer,
        Math.sin(a1) * outer,
        Math.cos(a1) * outer,
        Math.sin(a0) * inner,
        Math.cos(a0) * inner,
        Math.sin(a1) * inner,
        Math.cos(a1) * inner,
      );
    }
  }

  /** A strip of width `w` from (ax, az) to (bx, bz). */
  strip(ax: number, az: number, bx: number, bz: number, w: number): void {
    const dx = bx - ax;
    const dz = bz - az;
    const d = Math.hypot(dx, dz) || 1;
    const nx = (-dz / d) * w * 0.5;
    const nz = (dx / d) * w * 0.5;
    this.quad(ax + nx, az + nz, bx + nx, bz + nz, ax - nx, az - nz, bx - nx, bz - nz);
  }
}

/** The outer rune (double band and twelve glyphs) into `out`. */
export function riftKitMirrorRuneOuterInto(out: Float32Array): Float32Array {
  const w = new Writer(out);
  w.band(0.94, 1);
  w.band(0.82, 0.85);
  for (let g = 0; g < GLYPHS; g++) {
    const a = ((g + 0.5) / GLYPHS) * Math.PI * 2;
    const s = Math.sin(a);
    const c = Math.cos(a);
    // tangent
    const tx = c;
    const tz = -s;
    if (g % 2 === 0) {
      // A radial bar across the gap, and two short serifs.
      w.strip(s * 0.86, c * 0.86, s * 0.93, c * 0.93, 0.035);
      w.strip(
        s * 0.87 - tx * 0.03,
        c * 0.87 - tz * 0.03,
        s * 0.87 + tx * 0.03,
        c * 0.87 + tz * 0.03,
        0.018,
      );
      w.strip(
        s * 0.92 - tx * 0.03,
        c * 0.92 - tz * 0.03,
        s * 0.92 + tx * 0.03,
        c * 0.92 + tz * 0.03,
        0.018,
      );
    } else {
      // A chevron pointing outward (two strokes) and a dot bar.
      const tip = 0.93;
      const foot = 0.86;
      w.strip(s * foot - tx * 0.035, c * foot - tz * 0.035, s * tip, c * tip, 0.02);
      w.strip(s * foot + tx * 0.035, c * foot + tz * 0.035, s * tip, c * tip, 0.02);
      w.strip(
        s * 0.875 - tx * 0.012,
        c * 0.875 - tz * 0.012,
        s * 0.875 + tx * 0.012,
        c * 0.875 + tz * 0.012,
        0.02,
      );
    }
  }
  return out;
}

// ------------------------------------------------------------ placement

/** Where the tell draws around the real body this frame. */
export interface RiftKitMirrorTellPlace {
  /** The drawn body's footprint on the floor (the circle's centre). */
  x: number;
  z: number;
  /** The floor rune's height and radius. */
  floorY: number;
  radius: number;
  /** The hem halo: a written circle wrapped round the robe at its hover
   *  height, so it reads ON the body from any camera. */
  hemY: number;
  hemRadius: number;
  /** How tall the shaft from the floor rune into the robe stands. */
  shaftReach: number;
}

/** The floor rune's radius in body heights (inside the robe's own span, so
 *  the hem overhangs it from a chase camera). */
export const RIFT_KIT_MIRROR_RUNE_RADIUS = 0.46;
/** Hover assumed when the body could not be measured (body heights), and the
 *  most a measured hover is trusted to (a stray vertex must not float it). */
export const RIFT_KIT_MIRROR_HOVER_DEFAULT = 0.22;
export const RIFT_KIT_MIRROR_HOVER_MAX = 0.45;
/** How far above the lowest hem tip the halo rides (body heights). */
export const RIFT_KIT_MIRROR_HEM_RISE = 0.16;

/** Place the mirror tell on the REAL body. Playtest: his model floats about
 *  a fifth of his height off the floor at rift scale, and a wide floor circle
 *  centred under him projects entirely in front of the hovering robe from a
 *  chase camera, so it read as a circle on empty floor. The circle now stays
 *  inside the robe's span, and a halo rides the hem itself.
 *  - `body`: the real boss's anchor (floor y and body height);
 *  - `foot`: where his body is DRAWN on the floor (the footprint);
 *  - `lift`: the measured hover (lowest drawn vertex above his floor), or
 *    null before the body is measured;
 *  - `scale`: the tell's breathing scale. */
export function riftKitMirrorTellPlaceInto(
  out: RiftKitMirrorTellPlace,
  body: { y: number; height: number },
  foot: { x: number; z: number },
  lift: number | null,
  scale: number,
): RiftKitMirrorTellPlace {
  const h = body.height > 0 ? body.height : 2.1;
  out.x = foot.x;
  out.z = foot.z;
  out.floorY = body.y;
  out.radius = Math.max(1.4, h * RIFT_KIT_MIRROR_RUNE_RADIUS) * scale;
  const hover =
    lift !== null && Number.isFinite(lift)
      ? Math.min(Math.max(lift, 0), h * RIFT_KIT_MIRROR_HOVER_MAX)
      : h * RIFT_KIT_MIRROR_HOVER_DEFAULT;
  // Up into the skirt (not at the lowest tip), so the robe wraps the halo.
  out.hemY = body.y + hover + h * RIFT_KIT_MIRROR_HEM_RISE;
  out.hemRadius = out.radius * 0.86;
  out.shaftReach = hover + h * 0.3;
  return out;
}

/** The inner rune (a band and an inscribed hexagram) into `out`. */
export function riftKitMirrorRuneInnerInto(out: Float32Array): Float32Array {
  const w = new Writer(out);
  w.band(0.5, 0.53);
  const r = 0.5;
  for (let i = 0; i < 6; i++) {
    // Two triangles: points 0,2,4 and 1,3,5, each edge a strip.
    const a0 = (i / 6) * Math.PI * 2;
    const a1 = (((i + 2) % 6) / 6) * Math.PI * 2;
    w.strip(Math.sin(a0) * r, Math.cos(a0) * r, Math.sin(a1) * r, Math.cos(a1) * r, 0.025);
  }
  return out;
}
