// The temple flood sheet's palette (dungeon_temple_water.ts), per room.
//
// The Drowned Temple floods its floor in bright bioluminescent water: an
// unlit sheet that glows on its own, tuned for that dungeon's moonlit grade.
// A procedural rift built on the temple kit (the Sunken and Venomweald
// floors, InteriorStyle.kit 'temple') floods the same way, but under a rift's
// dark fog and torch grade the self-lit sheet blew the whole boss floor out
// to neon green (playtest: Krellun's corruption fight read as a glowing slab,
// and his dark ink stains, pools and tentacle wells sat on it washed out). A
// rift floor gets the ABYSSAL grade instead: near-black deep water with dim
// teal veins and a thinner sheet, so the stone shows through and every floor
// mechanic drawn over it keeps its contrast. Three-free so a Vitest pins it.

export interface TempleWaterPalette {
  /** The lighter banding colour and the fresnel sheen's base (0xRRGGBB). */
  shallow: number;
  /** The darker banding colour (0xRRGGBB). */
  deep: number;
  /** The caustic veins added on top (0xRRGGBB). */
  glow: number;
  /** Multiplier on the sheet's own opacity (1 = the temple's). */
  alpha: number;
}

/** The Drowned Temple's own water (unchanged). */
export const TEMPLE_WATER_DROWNED: TempleWaterPalette = {
  shallow: 0x49c9bd,
  deep: 0x07303c,
  glow: 0x76f0dd,
  alpha: 1,
};

/** A rift floor's abyssal water: dark, thin, dim veins. */
export const TEMPLE_WATER_ABYSSAL: TempleWaterPalette = {
  shallow: 0x123c40,
  deep: 0x020a0e,
  glow: 0x1d6f66,
  alpha: 0.6,
};

/** The palette for a flood in a room that is (or is not) a re-graded rift. */
export function templeWaterPaletteFor(riftStyled: boolean): TempleWaterPalette {
  return riftStyled ? TEMPLE_WATER_ABYSSAL : TEMPLE_WATER_DROWNED;
}

/** Relative luminance (0..1, linear-ish sRGB weights) of a 0xRRGGBB colour. */
export function templeWaterLuma(hex: number): number {
  const r = ((hex >> 16) & 0xff) / 255;
  const g = ((hex >> 8) & 0xff) / 255;
  const b = (hex & 0xff) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The brightest the sheet can draw (a vein crest on the fresnel sheen),
 *  weighted by its opacity: the "blown out" measure the tests bound. */
export function templeWaterPeak(p: TempleWaterPalette): number {
  const sheen = templeWaterLuma(p.shallow) * 1.35;
  return Math.min(1, sheen + templeWaterLuma(p.glow)) * Math.min(1, 0.97 * p.alpha);
}
