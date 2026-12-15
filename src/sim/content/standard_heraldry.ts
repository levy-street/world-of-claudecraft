// Dawn Battle Standard heraldry: the closed option tables a player composes
// their planted standard from (right-click the planted standard to open the
// Banner Heraldry window). Data-as-code: ids are frozen once shipped because a
// saved design stores INDICES into these tables (standard_heraldry.ts packs
// them into one integer), so a new option is APPENDED, never inserted or
// reordered. Capacity (the packed bit widths in standard_heraldry.ts, pinned
// by tests/standard_heraldry.test.ts): 8 shapes, 16 tinctures, 16 patterns,
// 32 emblems, 8 finials. Purely cosmetic: no option changes the standard's aura, radius,
// duration, or cooldown.
//
// Every display name resolves through the client catalog
// (hudChrome.standardHeraldry.*); the ids here are never shown.

/** Cloth silhouettes. `mount` says how the cloth hangs: 'side' flags fly from
 *  the pole like a pennant, 'crossbar' banners hang from a crossbar under the
 *  finial. `w`/`h` are the cloth's world size in yards. `outline` is the
 *  silhouette in normalized cloth space: x 0 = hoist (pole side, or the left
 *  edge of a hanging banner), x 1 = fly; y 0 = top, y 1 = bottom. `emblem` is
 *  where the emblem centers in that same space. */
export interface StandardShapeDef {
  readonly id: string;
  readonly mount: 'side' | 'crossbar';
  readonly w: number;
  readonly h: number;
  readonly outline: readonly (readonly [number, number])[];
  readonly emblem: readonly [number, number];
}

export const STANDARD_SHAPES: readonly StandardShapeDef[] = [
  {
    id: 'swallowtail',
    mount: 'side',
    w: 2.1,
    h: 1.35,
    outline: [
      [0, 0],
      [1, 0],
      [0.72, 0.5],
      [1, 1],
      [0, 1],
    ],
    emblem: [0.36, 0.5],
  },
  {
    id: 'banner',
    mount: 'crossbar',
    w: 1.5,
    h: 2.2,
    outline: [
      [0, 0],
      [1, 0],
      [1, 0.86],
      [0.5, 1],
      [0, 0.86],
    ],
    emblem: [0.5, 0.45],
  },
  {
    id: 'pennon',
    mount: 'side',
    w: 2.6,
    h: 1.2,
    outline: [
      [0, 0],
      [1, 0.5],
      [0, 1],
    ],
    emblem: [0.27, 0.5],
  },
  {
    id: 'gonfalon',
    mount: 'crossbar',
    w: 1.6,
    h: 2.3,
    outline: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0.83, 0.8],
      [0.67, 1],
      [0.5, 0.8],
      [0.33, 1],
      [0.17, 0.8],
      [0, 1],
    ],
    emblem: [0.5, 0.4],
  },
  {
    id: 'shield',
    mount: 'crossbar',
    w: 1.6,
    h: 2.1,
    outline: [
      [0, 0],
      [1, 0],
      [1, 0.55],
      [0.9, 0.78],
      [0.5, 1],
      [0.1, 0.78],
      [0, 0.55],
    ],
    emblem: [0.5, 0.42],
  },
  {
    id: 'flame',
    mount: 'side',
    w: 2.3,
    h: 1.4,
    outline: [
      [0, 0],
      [0.62, 0.04],
      [1, 0.2],
      [0.74, 0.32],
      [0.94, 0.5],
      [0.7, 0.62],
      [0.9, 0.84],
      [0.58, 0.9],
      [0, 1],
    ],
    emblem: [0.32, 0.5],
  },
];

/** Tinctures, as 0xRRGGBB. One table serves the field, the pattern accent,
 *  and the emblem, so any pairing is legal (contrast is the player's call;
 *  the painter outlines the emblem so a same-color pairing still reads). */
export interface StandardTinctureDef {
  readonly id: string;
  readonly hex: number;
}

export const STANDARD_TINCTURES: readonly StandardTinctureDef[] = [
  { id: 'gold', hex: 0xd8b34a },
  { id: 'silver', hex: 0xdfe3e8 },
  { id: 'crimson', hex: 0xa3202c },
  { id: 'azure', hex: 0x2457a6 },
  { id: 'verdant', hex: 0x2f7d3a },
  { id: 'sable', hex: 0x232026 },
  { id: 'violet', hex: 0x6b3a8c },
  { id: 'ember', hex: 0xd0661f },
  { id: 'tidewater', hex: 0x1f8a8a },
  { id: 'rose', hex: 0xc7567a },
  { id: 'bronze', hex: 0x8a5a2b },
  { id: 'frost', hex: 0x9fd3e8 },
];

/** Field divisions, painted in the accent tincture over the field. */
export const STANDARD_PATTERNS: readonly string[] = [
  'plain',
  'perPale',
  'perFess',
  'quarterly',
  'perBend',
  'chevron',
  'saltire',
  'cross',
  'pale',
  'bordure',
  'chequy',
  'sunburst',
];

/** Charges (the "logo"). 'none' leaves the field bare. */
export const STANDARD_EMBLEMS: readonly string[] = [
  'none',
  'sun',
  'moon',
  'star',
  'crown',
  'swords',
  'tower',
  'skull',
  'tree',
  'flame',
  'rose',
  'anchor',
  'eye',
  'hammer',
  'wings',
  'antlers',
];

/** The ornament on top of the pole. */
export const STANDARD_FINIALS: readonly string[] = ['spear', 'sunDisc', 'crescent', 'orb'];
