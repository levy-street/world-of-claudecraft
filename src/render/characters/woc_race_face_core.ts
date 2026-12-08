// A race's own face: the arithmetic of how the human head's hairstyles and facial hair are
// worn on it. Three-free and DOM-free, so a Vitest reads the same answers the renderer draws.
//
// An orc, a goblin or a gnome wears a sculpted head of its own (its race head type's own core
// file, one piece, woc_head_catalog.ts), and over it the HUMAN head's hairstyles and facial
// hair: the same files a human of its body fit draws, each piece moved onto the race's head.
// The move is measured once per race head type off the two heads themselves
// (scripts/assets/woc_character/build_woc_race_faces.mjs, written to woc_race_face_fit.generated.ts): from
// a point inside the human skull, how far the human head reaches in every direction, and from
// the matching point inside the race's skull, how far the race's head reaches the same way. A
// vertex of a human piece keeps its direction from the human point and takes the race's reach
// in that direction over the human's (the ratio): a hairstyle that sat on the human scalp sits
// on the race's, a beard that followed the human jaw follows the race's, a helm that fitted the
// human skull fits the race's (woc_race_armor_fit.ts). The ratio is a smooth map over the
// directions (a latitude and longitude grid read with a cubic spline), so a piece takes no
// crease from it.
import type { WocPiercingSite } from './woc_head_catalog';
import { WOC_RACE_FACE_FITS } from './woc_race_face_fit.generated';

/** A place or a direction in the head bone's space (x across, y up, z forward). */
type Vec3 = readonly [number, number, number];

/** One race head type's measured fit, as woc_race_face_fit.generated.ts stores it. */
export interface WocRaceFaceFit {
  /** A point inside the human skull (the head bone's space): every human reach is measured
   *  from it. */
  readonly centre: Vec3;
  /** Where the race's own matching point stands from `centre`. */
  readonly shift: Vec3;
  /** How much higher the race's crown stands than the human head's. */
  readonly crownRise: number;
  /** The median linear colour of the race's paint where the skin tone applies. */
  readonly skin: Vec3;
  /** The race's eyeballs' reference (linear): the eye colour takes what of them is clearly
   *  more saturated than it (the iris). */
  readonly eye: Vec3;
  /** Where the middle of each of the human head's piercings settles on the race's own parts
   *  (the head bone's space): an ear's on the race's own ear, the nose's, lip's and brow's off
   *  its own nose, mouth and brow (race_face_features.mjs racePiercingSites). */
  readonly piercings: Readonly<Record<WocPiercingSite, Vec3>>;
  /** The ratio grid (WOC_RACE_FACE_GRID), little-endian 16 bit steps, base64. */
  readonly ratios: string;
  /** How far the face sits lower than its sculpt was seated, down the head bone's own up
   *  (race_face_features.mjs RACE_FACE_DROP; absent for none): `shift`, `crownRise` and the
   *  piercings have it already, so what the fit carries (hair, beards) goes the whole of it,
   *  and armour that wraps the head takes it only round the head
   *  (woc_race_armor_fit_core.ts armorHeadShare `dropReach`). */
  readonly drop?: number;
}

/** The ratio grid: `lat` rows from straight down to straight up, `lon` columns from straight
 *  back round through the front (x to the left, z forward), ratios stored over
 *  [lowest, highest]. */
export const WOC_RACE_FACE_GRID = { lat: 24, lon: 48, lowest: 0.5, highest: 2.2 } as const;

/** A decoded fit. */
export interface WocRaceFaceMap {
  readonly centre: Vec3;
  readonly shift: Vec3;
  readonly crownRise: number;
  readonly skin: Vec3;
  readonly eye: Vec3;
  readonly piercings: Readonly<Record<WocPiercingSite, Vec3>>;
  /** The ratios, row by row (WOC_RACE_FACE_GRID). */
  readonly grid: Float32Array;
  /** WocRaceFaceFit `drop`, 0 for none. */
  readonly drop: number;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 to bytes (no padding check: the data is our own). */
function bytesOf(text: string): Uint8Array {
  const clean = text.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let value = 0;
  let at = 0;
  for (let i = 0; i < clean.length; i++) {
    value = (value << 6) | B64.indexOf(clean[i]);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (value >> bits) & 0xff;
    }
  }
  return out;
}

/** A fit's ratio grid as numbers. */
export function decodeWocRaceFaceRatios(ratios: string): Float32Array {
  const { lat, lon, lowest, highest } = WOC_RACE_FACE_GRID;
  const bytes = bytesOf(ratios);
  if (bytes.length < lat * lon * 2) throw new Error('race face ratios: too few');
  const grid = new Float32Array(lat * lon);
  for (let i = 0; i < grid.length; i++) {
    const step = bytes[i * 2] | (bytes[i * 2 + 1] << 8);
    grid[i] = lowest + (step / 65535) * (highest - lowest);
  }
  return grid;
}

const maps = new Map<string, WocRaceFaceMap | null>();

/** The decoded fit of a race head type, or null for a type with none (a human head). */
export function wocRaceFaceMapOf(type: string): WocRaceFaceMap | null {
  if (maps.has(type)) return maps.get(type) ?? null;
  const fit = Object.hasOwn(WOC_RACE_FACE_FITS, type) ? WOC_RACE_FACE_FITS[type] : null;
  const map: WocRaceFaceMap | null = fit
    ? {
        centre: fit.centre,
        shift: fit.shift,
        crownRise: fit.crownRise,
        skin: fit.skin,
        eye: fit.eye,
        piercings: fit.piercings,
        grid: decodeWocRaceFaceRatios(fit.ratios),
        drop: fit.drop ?? 0,
      }
    : null;
  maps.set(type, map);
  return map;
}

/** Catmull-Rom weights at t in [0, 1] for the samples at -1, 0, 1, 2. */
function weights(t: number, out: Float64Array): void {
  const t2 = t * t;
  const t3 = t2 * t;
  out[0] = (-t3 + 2 * t2 - t) / 2;
  out[1] = (3 * t3 - 5 * t2 + 2) / 2;
  out[2] = (-3 * t3 + 4 * t2 + t) / 2;
  out[3] = (t3 - t2) / 2;
}

const wLat = new Float64Array(4);
const wLon = new Float64Array(4);

/** The ratio of the race's reach over the human's in the direction (dx, dy, dz) (any length
 *  but zero), read off the grid with a cubic spline (longitude wraps, latitude clamps). */
export function wocRaceFaceRatio(map: WocRaceFaceMap, dx: number, dy: number, dz: number): number {
  const { lat, lon } = WOC_RACE_FACE_GRID;
  const horizontal = Math.hypot(dx, dz);
  const latitude = Math.atan2(dy, horizontal);
  const longitude = Math.atan2(dx, dz);
  const fr = ((latitude + Math.PI / 2) / Math.PI) * lat - 0.5;
  const fc = ((longitude + Math.PI) / (2 * Math.PI)) * lon - 0.5;
  const r0 = Math.floor(fr);
  const c0 = Math.floor(fc);
  weights(fr - r0, wLat);
  weights(fc - c0, wLon);
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const r = Math.min(lat - 1, Math.max(0, r0 - 1 + i));
    let row = 0;
    for (let j = 0; j < 4; j++) {
      const c = (((c0 - 1 + j) % lon) + lon) % lon;
      row += wLon[j] * map.grid[r * lon + c];
    }
    sum += wLat[i] * row;
  }
  return sum;
}

/** Where a point of a human head piece (the head bone's space) lands on the race's head:
 *  its direction from the human point kept, its reach scaled by the ratio there, from the
 *  race's own point. */
export function wocRaceFacePoint(
  map: WocRaceFaceMap,
  x: number,
  y: number,
  z: number,
  out: Float64Array,
): void {
  const [cx, cy, cz] = map.centre;
  const ox = x - cx;
  const oy = y - cy;
  const oz = z - cz;
  const ratio = ox === 0 && oy === 0 && oz === 0 ? 1 : wocRaceFaceRatio(map, ox, oy, oz);
  out[0] = cx + map.shift[0] + ox * ratio;
  out[1] = cy + map.shift[1] + oy * ratio;
  out[2] = cz + map.shift[2] + oz * ratio;
}
