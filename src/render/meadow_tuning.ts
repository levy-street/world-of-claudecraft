// The meadow-continuum tuning surface: every knob for the "one continuous
// full-density meadow from the player's feet to the world rim" pass lives
// here, in one file, so a playtest note ("band ends too close", "ground too
// bright at dusk") maps to exactly one named constant.
//
// The governing rule the constants serve: the TERRAIN ALBEDO carries the
// grass look at every distance (a baked top-down render of the real blade
// clusters, tinted per vertex by the same palette the blades use), and
// geometry only ADDS 3D blades near the camera. No grass element is ever
// scaled up, and nothing on the ground layer varies with distance.
//
// PLAIN DATA on purpose (no Three import): far_terrain_core.ts is a pure
// Node-tested core and reads the paint constants from here.

// ---------------------------------------------------------------------------
// Cluster coverage and size (shared by the carpet, the band and the bake)
// ---------------------------------------------------------------------------
//
// The near carpet (blade_grass.ts), the mid band (blade_grass_band.ts) and the
// ground bake (grass_ground_bake.ts) must lay down the SAME clusters at the
// same sizes, or the painted ground stops matching the blades standing on it.
// These are the one copy of those rules.

/** Coverage share of cells that carry a cluster on the leanest soil; lush
 *  soil fills toward every cell. The painted meadow look wants a near-full
 *  carpet with only a gentle patch structure, so the floor sits high. */
export const MEADOW_COVER_FLOOR = 0.9;
/** Extra coverage the lushness term adds (times lush squared). */
export const MEADOW_COVER_GAIN = 1.2;

/** Threshold a cell's placement hash must fall under to carry a cluster. */
export function meadowCoverage(lush: number): number {
  return MEADOW_COVER_FLOOR + MEADOW_COVER_GAIN * lush * lush;
}

/** Horizontal instance scale of one cluster: a knee-high blade carpet on
 *  lush soil that thins to ankle height on lean soil, with a rare taller
 *  tuft class (hTuft under 0.08) to break the crop line. hSize and hTuft are
 *  the cell's own hashes in [0, 1). */
export function meadowClusterScale(lush: number, hSize: number, hTuft: number): number {
  const lushHere = 0.78 + lush * 0.4;
  const s = (0.4 + hSize * 0.24) * lushHere;
  return hTuft < 0.08 ? s * (1.2 + hTuft * 2) : s;
}

/** Vertical instance scale for a cluster of horizontal scale `s`; hJit is the
 *  cell's height-jitter hash in [0, 1). */
export function meadowClusterHeight(s: number, lush: number, hJit: number): number {
  return s * (1.2 + lush * 0.4) * (0.85 + hJit * 0.3);
}

/** How rich a meadow the graphics level buys (GFX.meadowDetail): 2 is the full
 *  meadow, 1 the lighter one the High level runs. It picks the tuft shapes
 *  (blade_grass.ts CARPET_TUFTS, BAND_TUFTS) and the band's radius
 *  (meadowBandRadius below). The type lives here, in the one meadow file with
 *  no imports, so gfx.ts and the grass layers can both name it without a cycle. */
export type MeadowDetail = 1 | 2;

/** Camera-near collapse window (yards from the eye to a cluster's root):
 *  full collapse inside NEAR, full size past FAR. Shared by the carpet and the
 *  band so a low camera sees the same clearing whichever layer is nearest. */
export const MEADOW_CAMERA_CLEAR_NEAR = 1.5;
export const MEADOW_CAMERA_CLEAR_FAR = 4.0;

// ---------------------------------------------------------------------------
// Mid-band blade clusters (blade_grass_band.ts)
// ---------------------------------------------------------------------------

/** Outer radius of the solid-blade band, in yards. Charlie's acceptance
 *  window is roughly 90 to 150; the band fades by scale collapse from
 *  MEADOW_BAND_FADE_START of this radius outward. */
export const MEADOW_BAND_RADIUS = 120;

/** The band's outer radius on the lighter meadow (detail 1), in yards. Still
 *  inside the 90 to 150 acceptance window above. */
export const MEADOW_BAND_RADIUS_LIGHT = 96;

/** Outer radius of the band for a graphics level's meadow detail: the full 120
 *  yards at detail 2, 96 at detail 1. The band is the largest single share of a
 *  frame's triangles (about 420 thousand of 2.7 million at heavy stops on
 *  High), and its area, so its tuft count, goes with the square of the radius:
 *  96 yards carries 64 percent of the tufts 120 does. The outer half of the
 *  band is already the scale-collapse fade (MEADOW_BAND_FADE_START), and at the
 *  full radius a blade 96 yards out has by default collapsed to about a third
 *  of its size, so the ring given up is the faintest part of the band. */
export function meadowBandRadius(detail: MeadowDetail): number {
  return detail === 2 ? MEADOW_BAND_RADIUS : MEADOW_BAND_RADIUS_LIGHT;
}

/** Yards between band cluster cells. ONE constant density across the whole
 *  band (density falloff with distance is explicitly rejected); this is the
 *  primary cost knob. The near carpet's 0.46 cell stays untouched. */
export const MEADOW_BAND_CELL = 1.25;

/** Fraction of the band radius where the outer scale-collapse fade begins.
 *  Started at 0.8 (outer 20 percent only); lowered to 0.5 after the first
 *  playtest: a short fade window puts the whole grow-to-full-size ramp in
 *  one narrow ring, which reads as grass LOADING IN around the player as
 *  the ring travels. A long ramp spreads the growth over half the band so
 *  the field just gets gradually denser toward you. */
export const MEADOW_BAND_FADE_START = 0.5;

/** Same idea for the near carpet (blade_grass.ts reads this): fraction of
 *  GFX.bladeCarpetRadius where the carpet's scale-collapse fade begins.
 *  The carpet's own 0.8 was the strongest "loading in" read since its ring
 *  sits right at the player's feet; 0.5 makes the fine blades emerge over
 *  the outer half of the carpet instead of materializing at its rim. */
export const MEADOW_CARPET_FADE_START = 0.5;

/** Cluster re-placements per frame while the player moves (the toroidal
 *  scan's budget). A teleport backfills the full pool within about a
 *  second at this rate. */
export const MEADOW_BAND_PLACE_BUDGET = 1200;

// ---------------------------------------------------------------------------
// Baked ground texture (grass_ground_bake.ts)
// ---------------------------------------------------------------------------

/** World yards one repeat of the baked ground texture covers. The texture is
 *  sampled at TRUE world scale everywhere (no octave rescaling: rescaled
 *  blade strokes are scaled-up grass elements, which are banned), so this is
 *  also the tiling period. */
export const GRASS_BAKE_PATCH_YARDS = 8;

/** Baked texture resolution. 1024 over an 8-yard patch is 128 px/yard, about
 *  6 px across a blade stroke: resolved near, mip-averaged far. */
export const GRASS_BAKE_TEXTURE_SIZE = 1024;

/** Shade of the soil showing between blade strokes in the bake (linear grey).
 *  This is the ground texture's CONTRAST floor: lower reads as deeper
 *  shadowed turf, higher flattens the strokes toward one tone. */
export const GRASS_BAKE_SOIL_SHADE = 0.88;

/** Per-cluster grey jitter span in the bake (plus or minus around 1.0), so
 *  the tiling period is broken by value variety, never by rescaling. */
export const GRASS_BAKE_CLUSTER_JITTER = 0.03;

// ---------------------------------------------------------------------------
// Ground paint (terrain.ts splat grass layer + far_terrain.ts tiles)
// ---------------------------------------------------------------------------

/** The carpet lifts blade tint over the raw ground colour by this factor
 *  (blade_grass.ts multiplies groundGrassColorAt by 1.18: blades catch more
 *  sky than the soil they stand on). The paint carries the same lift so the
 *  ground equals the blades' own distant appearance BY CONSTRUCTION. */
export const GRASS_PAINT_BLADE_LIFT = 1.18;

/** The by-eye level trim over the constructed gain. Tune THIS from the
 *  rendered result under ACES tone mapping: the final meadow green channel
 *  should sit around linear 0.10 to 0.20 on the vale palette. Never derive
 *  it from tint constants (tint times a dark stroke texture washes white;
 *  the abandoned horizon-grass attempt proved it). */
export const GRASS_PAINT_TRIM = 0.8;

/** Full-strength gain the paint applies over the per-vertex grass tint
 *  (vColor). Derived, not hand-set: lift times trim. */
export const GRASS_PAINT_GAIN = GRASS_PAINT_BLADE_LIFT * GRASS_PAINT_TRIM;

/** Gain the painted sand layer applies over the per-vertex sand tone
 *  (terrain.ts): sand takes the palette at full strength, so this sets how
 *  bright a palette sand reads on screen under the vale's noon sun. */
export const SAND_PAINT_GAIN = 0.46;

/** How much of the sand photo's normalised luma grain survives on the
 *  painted sand (0 = flat paint, 1 = the photo's full speckle). */
export const SAND_PAINT_GRAIN = 0.18;

/** How far the band blades' BASE colour sinks toward the painted ground
 *  under them (1 = exactly the ground's mip-average, 0 = no sink). Tips
 *  always keep the grass tint; this is what makes contact points vanish. */
export const MEADOW_BAND_BASE_SINK = 1.0;

/** Height (in cluster-local yards, before instance scale) over which a band
 *  blade recovers from the ground-sunk base colour to its own tint. */
export const MEADOW_BAND_BASE_RECOVER_Y = 0.55;
