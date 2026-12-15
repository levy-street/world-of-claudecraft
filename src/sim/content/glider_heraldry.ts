// Rift Feather Glider canopy heraldry: the closed option tables a player
// composes the glider's canopy from (bag right-click the glider, Customize
// Glider). Data-as-code with the Dawn Battle Standard's rules
// (standard_heraldry.ts): ids are frozen once shipped because a saved design
// stores INDICES into these tables (glider_heraldry.ts packs them into one
// integer), so a new option is APPENDED, never inserted or reordered.
// Capacity (the packed bit widths, pinned by tests/glider_heraldry.test.ts):
// 8 wing shapes, 8 frames. The colors, divisions and emblems are the
// standard's own tables, so one tincture means one color on both. Purely
// cosmetic: no option changes the glider's fall speed, duration, or cooldown.
//
// Every display name resolves through the client catalog
// (hudChrome.gliderHeraldry.*); the ids here are never shown.

/** A canopy silhouette, seen from ABOVE with the nose forward. `w` is the
 *  wingspan and `h` the chord (nose to tail), both in yards for a player of
 *  ordinary height. `outline` is the silhouette in normalized canopy space:
 *  x 0 = the left wingtip, x 1 = the right one; y 0 = the nose, y 1 = the
 *  tail. `emblem` is where the emblem centers in that same space. Every shape
 *  is mirror-symmetric about x 0.5 (a lopsided wing would not read as a
 *  glider), which `mirrorWing` guarantees by construction. */
export interface GliderShapeDef {
  readonly id: string;
  readonly w: number;
  readonly h: number;
  readonly outline: readonly (readonly [number, number])[];
  readonly emblem: readonly [number, number];
}

/** A whole outline from its RIGHT half: the points from the nose (on the
 *  center line, x 0.5) clockwise round the right wing back to the tail (on the
 *  center line again). The left half is the mirror image, walked on round. */
function mirrorWing(right: readonly (readonly [number, number])[]): [number, number][] {
  const out = right.map(([x, y]): [number, number] => [x, y]);
  for (let i = right.length - 2; i >= 1; i--) out.push([1 - right[i][0], right[i][1]]);
  return out;
}

export const GLIDER_SHAPES: readonly GliderShapeDef[] = [
  {
    // The classic hang glider: a broad swept triangle with a shallow notch.
    id: 'delta',
    w: 3.4,
    h: 1.7,
    outline: mirrorWing([
      [0.5, 0],
      [1, 0.8],
      [0.86, 0.88],
      [0.5, 0.74],
    ]),
    emblem: [0.5, 0.46],
  },
  {
    // A diamond kite stretched into a wing.
    id: 'diamond',
    w: 3.0,
    h: 2.0,
    outline: mirrorWing([
      [0.5, 0],
      [1, 0.42],
      [0.5, 1],
    ]),
    emblem: [0.5, 0.42],
  },
  {
    // A delta with a long forked tail, like a swift.
    id: 'swallowtail',
    w: 3.4,
    h: 2.0,
    outline: mirrorWing([
      [0.5, 0],
      [1, 0.6],
      [0.66, 0.58],
      [0.74, 1],
      [0.5, 0.7],
    ]),
    emblem: [0.5, 0.36],
  },
  {
    // Scalloped membranes between finger spars.
    id: 'batwing',
    w: 3.6,
    h: 1.6,
    outline: mirrorWing([
      [0.5, 0],
      [0.62, 0.08],
      [0.84, 0.02],
      [1, 0.1],
      [0.94, 0.62],
      [0.82, 0.5],
      [0.72, 0.8],
      [0.6, 0.62],
      [0.5, 0.84],
    ]),
    emblem: [0.5, 0.38],
  },
  {
    // A bird in flight: swept wings with feathered tips and a fanned tail.
    id: 'featherwing',
    w: 3.8,
    h: 1.5,
    outline: mirrorWing([
      [0.5, 0],
      [0.62, 0.06],
      [0.82, 0.14],
      [1, 0.28],
      [0.97, 0.4],
      [0.9, 0.36],
      [0.9, 0.5],
      [0.82, 0.44],
      [0.8, 0.58],
      [0.72, 0.5],
      [0.68, 0.62],
      [0.57, 0.6],
      [0.6, 1],
      [0.5, 0.92],
    ]),
    emblem: [0.5, 0.34],
  },
  {
    // A curved crescent wing, rounded at the tips.
    id: 'crescent',
    w: 3.6,
    h: 1.5,
    outline: mirrorWing([
      [0.5, 0.06],
      [0.66, 0],
      [0.84, 0.04],
      [0.95, 0.16],
      [1, 0.34],
      [0.93, 0.52],
      [0.8, 0.6],
      [0.64, 0.6],
      [0.5, 0.72],
    ]),
    emblem: [0.5, 0.34],
  },
];

/** The spar frame the canopy is lashed to (keel, crossbar, and the control
 *  bar the glider is held by), as 0xRRGGBB. */
export interface GliderFrameDef {
  readonly id: string;
  readonly hex: number;
}

export const GLIDER_FRAMES: readonly GliderFrameDef[] = [
  { id: 'wood', hex: 0x6b4a2e },
  { id: 'brass', hex: 0xb08d3a },
  { id: 'silver', hex: 0xc8ccd2 },
  { id: 'ebony', hex: 0x2a2228 },
  { id: 'bone', hex: 0xe2d8bf },
];
