// Zone atmosphere: the air a player stands in on the main map. Two jobs.
//
// 1. ZONE_AIR, each zone's own view distance and haze colour. Every preset
//    runs the layered haze (below, and height_haze_core.ts "THE HAZE KNEE"), so
//    the row IS the draw distance: a zone's detail closes in its own colour at
//    its own range, the land past it stands as silhouettes in that colour
//    instead of crisp across the whole world, and the world reads as large as
//    it walks. The table sits OVER
//    the zone looks (palette_lab): a look still owns the ground, the light,
//    the sky and the grade, and whatever look a zone wears, its air keeps
//    the zone's distance and takes the zone's tint. That is what makes two
//    zones under the same daylight look (half the map wears PAINTED_DAY)
//    feel like two places.
//
// 2. blendedAtmosphere, the cross-fade over a border. The outdoor fog used
//    to be keyed on the ONE zone under the player, so a crossing swapped the
//    whole atmosphere on the line (the renderer then eased it in over a few
//    seconds, wherever the player went next). Now the swamp's murk closes in
//    as you walk toward it and the open vale opens back up as you climb out.
//
// The blend samples the zone grid on a disc around the player and weights each
// biome's preset by how much of that disc it owns. A player deep inside a zone
// sees exactly that zone's preset (every sample agrees); within
// ATMOSPHERE_BLEND_RADIUS of a border the neighbour's air leaks in, half and
// half right on the line. The samples sit on a golden-angle spiral, so no two
// share an x or a z offset: zone borders are axis-aligned, and a staggered
// disc crosses one a single sample at a time (about 4 percent of the blend per
// step) where rings or a grid would flip a whole row at once.
//
// Host-agnostic (no Three, no DOM): the renderer calls it with zoneBiomeAt and
// the preset table, and a Vitest drives it directly.

import type { BiomeId } from '../sim/types';

export interface AtmospherePreset {
  color: number;
  near: number;
  far: number;
  /** How far this air closes the sky over it, 0..1 (see ZoneAir.sky). Unset
   *  reads as 0: an open sky above the horizon haze band. */
  sky?: number;
}

/** Yards from a border at which the neighbour's air first shows. */
export const ATMOSPHERE_BLEND_RADIUS = 90;

/** Disc samples. 24 keeps each border step near 4 percent, at 24 zone rect
 *  walks a call (a few calls a frame: nothing next to one draw). */
export const ATMOSPHERE_SAMPLES = 24;

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Unit-disc sample offsets, area-uniform (radius by the square root). */
const DISC: readonly (readonly [number, number])[] = Array.from(
  { length: ATMOSPHERE_SAMPLES },
  (_, i) => {
    const r = Math.sqrt((i + 0.5) / ATMOSPHERE_SAMPLES);
    const a = i * GOLDEN_ANGLE;
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  },
);

const scratchWeights = new Map<BiomeId, number>();

/** Blend the presets of the biomes around (x, z) into `out` (returned). */
export function blendedAtmosphere(
  x: number,
  z: number,
  biomeAt: (x: number, z: number) => BiomeId,
  presets: Readonly<Record<BiomeId, AtmospherePreset>>,
  out: AtmospherePreset = { color: 0, near: 0, far: 0 },
  radius: number = ATMOSPHERE_BLEND_RADIUS,
): AtmospherePreset {
  scratchWeights.clear();
  for (const [dx, dz] of DISC) {
    const biome = biomeAt(x + dx * radius, z + dz * radius);
    scratchWeights.set(biome, (scratchWeights.get(biome) ?? 0) + 1);
  }
  if (scratchWeights.size === 1) {
    const [only] = scratchWeights.keys();
    const p = presets[only];
    out.color = p.color;
    out.near = p.near;
    out.far = p.far;
    out.sky = p.sky ?? 0;
    return out;
  }
  let r = 0;
  let g = 0;
  let b = 0;
  let near = 0;
  let far = 0;
  let sky = 0;
  for (const [biome, w] of scratchWeights) {
    const p = presets[biome];
    r += ((p.color >> 16) & 0xff) * w;
    g += ((p.color >> 8) & 0xff) * w;
    b += (p.color & 0xff) * w;
    near += p.near * w;
    far += p.far * w;
    sky += (p.sky ?? 0) * w;
  }
  const n = ATMOSPHERE_SAMPLES;
  out.color = (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n);
  out.near = near / n;
  out.far = far / n;
  out.sky = sky / n;
  return out;
}

/** One zone's air: how far it lets you see, and the colour it hangs in. */
export interface ZoneAir {
  /** Where the haze begins and where it closes (yards from the camera). */
  near: number;
  far: number;
  /** The zone's signature haze, as the DISPLAY colour a player sees. */
  tint: number;
  /** How much of the look's own haze colour the tint replaces (0..1). */
  mix: number;
  /** How far the SKY belongs to the zone's air, 0..1. It lifts the horizon
   *  haze band (to about 37 degrees at 1) and grades the dome above it toward
   *  the haze's hue, keeping the dome's own light: the sky reads as the same
   *  air as the land, and the day/night cycle (the day blue, the sunset, the
   *  stars, the moon) always shows through. It also strengthens the haze glow
   *  round the sun and the moon (sky.ts uAirClose). The range, not the sky, is
   *  what hides the world, so this is pure mood: it costs nothing to draw. */
  sky: number;
}

/**
 * Every main-map zone's air. The RANGES are the owner's call against classic
 * MMO zone captures (an open coast under warm haze, a grey pass, a swamp): a
 * building a hundred and fifty yards off is half gone, one across the water is
 * a ghost, and the next zone is not there until you walk to it. Open realms
 * close at 210 to 270 yards (a zone is 360 across), the murky ones at 130 to
 * 190. Haze starts about 40 yards from the lens everywhere, which is as near
 * as it can come: the chase camera sits 17 yards behind the player, and combat
 * range must stay clean (the test pins 30 yards ahead under 15 percent).
 *
 * History. A first table ran about twice this far (haze from 100 yards,
 * closing at 400 to 480 in the open zones), sized to look no worse than no
 * fog at all in side by side captures. It
 * left a hill 150 yards away under a fifth hazed in most zones, and the owner
 * looked at it in the running game and saw no draw distance at all (2026-11-23:
 * "I can still see there's buildings in the distance"). These ranges are set by
 * his eye in the running game, not by still captures.
 *
 * TINT and SKY follow a second set of the owner's references (2026-11-23: an
 * orange dusk plain, a lavender forest, a blue mesa coast, a green-gold
 * wood): the haze is a strong zone colour, and the sky is the same colour as
 * the haze, so land, air and sky read as one atmosphere. Each row carries its
 * signature colour at a high mix, and gives its sky to that air (ZoneAir.sky)
 * by how thick it is: a taller haze band and a dome graded toward the haze's
 * hue. It is a band and a tint, never a lid: an early version washed the
 * whole dome and the owner called it the same day ("we do still need to see
 * the day night cycle"). sky.ts adds the sun and moon glow in that haze. The first sweep's finding still holds as a COST, not a limit:
 * pale green, mint, gold and icy white hazes can read as wash-out in a
 * still frame, and closing the sky changed nothing either way. The sky had
 * been opened to zero on the owner's call when a drop was wrongly blamed on
 * it; these references
 * bring it back.
 * Rows are plain data on purpose: `__paletteLab.air(zone, patch)` edits one
 * live for a capture rig.
 */
export const ZONE_AIR: Record<string, ZoneAir> = {
  // The starting vale: a clear spring day, the far shore in soft blue.
  eastbrook_vale: { near: 40, far: 240, tint: 0xa8d0f0, mix: 0.5, sky: 0.25 },
  proving_shore: { near: 40, far: 230, tint: 0xa4c8e4, mix: 0.4, sky: 0.3 },
  // Farshore: turquoise sea air.
  farshore_isle: { near: 45, far: 270, tint: 0x9fdcec, mix: 0.6, sky: 0.2 },
  // The Mirefen: teal-green swamp murk, the tightest of the low zones.
  mirefen_marsh: { near: 36, far: 150, tint: 0x9aa878, mix: 0.8, sky: 0.75 },
  // The Willowfen: morning mist (it looked best of all with its fog closed in).
  willowfen: { near: 40, far: 210, tint: 0xb4d8b0, mix: 0.5, sky: 0.5 },
  galecrest: { near: 45, far: 270, tint: 0xc4dcf0, mix: 0.5, sky: 0.3 },
  // The Thornpeak: thin cold air, greyer and bluer than the vale below.
  thornpeak_heights: { near: 40, far: 240, tint: 0xa8bcd6, mix: 0.7, sky: 0.4 },
  // Palmreach: humid green haze hanging in the canopy.
  palmreach: { near: 40, far: 210, tint: 0xa4c890, mix: 0.7, sky: 0.55 },
  evergarden: { near: 40, far: 240, tint: 0xbfe0e8, mix: 0.3, sky: 0.25 },
  // The Veiled Hollow: a silver-lilac heath mist.
  veiled_hollow: { near: 36, far: 160, tint: 0xbcb0dc, mix: 0.7, sky: 0.65 },
  // The Nightbloom: a lavender dream-haze over the violet downs.
  nightbloom: { near: 40, far: 220, tint: 0xc0a0e0, mix: 0.85, sky: 0.7 },
  // The Wraithwood: a dead grey-green mist, the tightest sightlines outdoors.
  wraithwood: { near: 35, far: 130, tint: 0x8a9a94, mix: 0.9, sky: 0.85 },
  // The Frostveil: snow mist, in the look's own violet-white.
  frostveil: { near: 36, far: 170, tint: 0xc8d6ee, mix: 0.4, sky: 0.6 },
  // The Amberfall: a warm afternoon haze, kept light.
  amberfall: { near: 40, far: 220, tint: 0xf0cc8a, mix: 0.6, sky: 0.5 },
  // The Drakelands: ember smoke, rust in the air.
  drakelands: { near: 38, far: 190, tint: 0xe8a070, mix: 0.85, sky: 0.75 },
};

/** The dusk haze hue, linear RGB (about the display colour #ee9e6b): the
 *  warm peach the air takes while the sun crosses the horizon. */
export const DUSK_HAZE: readonly [number, number, number] = [0.86, 0.34, 0.15];
/** How much of the haze turns at the full crossing. Under 1, so a zone keeps
 *  some of its own air in its sunset. */
export const DUSK_HAZE_MIX = 0.75;
const DUSK_HAZE_LUM = 0.2126 * DUSK_HAZE[0] + 0.7152 * DUSK_HAZE[1] + 0.0722 * DUSK_HAZE[2];

/**
 * The sunset in the air. The day/night grade warms the fog by a MULTIPLY
 * (day_night_core.ts warmDuskGrade), which deepens a warm haze but turns a
 * blue one grey: blue times orange has no hue left. That was invisible while
 * the fog sat at the world's rim; with each zone closing inside 250 yards the
 * haze is half the frame, and a grey dusk hid the cycle's best moment. So
 * outdoors the graded fog colour is also MIXED toward the dusk hue by the
 * dusk amount (duskWarmAmount: zero by day and through deep night), at the
 * colour's own luminance: a hue shift only, no light added, for the reason
 * warmDuskGrade gives (far sprites already sit near white at dusk). Mutates
 * and returns `c` (linear RGB, a THREE.Color fits).
 */
export function duskHaze<T extends { r: number; g: number; b: number }>(c: T, duskAmt: number): T {
  const k = Math.min(1, Math.max(0, duskAmt)) * DUSK_HAZE_MIX;
  if (k <= 0) return c;
  const scale = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / DUSK_HAZE_LUM;
  c.r += (DUSK_HAZE[0] * scale - c.r) * k;
  c.g += (DUSK_HAZE[1] * scale - c.g) * k;
  c.b += (DUSK_HAZE[2] * scale - c.b) * k;
  return c;
}

// THE LAYERED HAZE. A zone row's `far` (times FOG_WALL_REACH) is where its
// DETAIL ends: grass, props, people, real trees and buildings stop drawing
// there. What a player sees past it is the far layer (the coarse far terrain,
// and on a profile that bakes them the tree and building sprites,
// far_terrain.ts and foliage_impostor.ts), under ONE fog that starts at the
// row's `near`, is most of the way to solid AT the detail line and turns solid
// at HAZE_REACH times it (the knee, height_haze_core.ts). So whatever ends at
// the detail line is nearly air when it goes, and the land a zone away stands
// behind it as layered silhouettes under a gradient, instead of either
// vanishing at a wall (the fog-wall arm, which draws no far layer) or standing
// crisp to the rim (the old vista, whose fog was parked a kilometre out and
// never touched a tree). The owner's references (2026-11-23: an orange plain
// with rock spires behind a camp, a blue mesa coast) are exactly that:
// silhouettes, graded. He played a straight fog over both, then the wall alone,
// and asked for this (2026-11-24: "fade out in the background type shit, show
// silhouettes and that").
//
// One rung for every preset (gfx.ts vistaTier): the View Distance dial is gone.
/** How far past the detail range the haze runs before it is solid. At 2.1 a
 *  zone that draws detail to 300 yards is solid at 630: the far land shows
 *  through the last sixth of the haze across that stretch, and higher ground
 *  longer (height_haze_core.ts). */
export const HAZE_REACH = 2.1;
/** Detail range per far-layer rung (gfx.ts vistaTier), as a multiple of the
 *  zone row's `far`. The fixed presets stay on the first two rungs, so High
 *  draws no more detail than the fog wall did. */
export const DETAIL_RANGE_SCALE: Readonly<Record<string, number>> = {
  low: 1,
  medium: 1,
  high: 1.15,
  ultra: 1.3,
  insane: 1.5,
};
/** How much farther than its zone row the DETAIL runs. Played at the rows' own
 *  ranges the world closed in a little too soon ("maybe we need to increase it
 *  up by a bit more", then "good to see a bit more"): one multiplier on every
 *  zone's `far`, so the zones keep their differences. The near plane stays
 *  where the row puts it. It is also the fog wall's range on a profile that
 *  draws no far land (far_terrain_core.ts farFieldPolicy). */
export const FOG_WALL_REACH = 1.25;

/** The classic detail envelope: no rung draws detail past it. */
export const DETAIL_RANGE_CEILING = 700;

/** Where detail ends for a zone whose row closes at `zoneFar`, on this rung. */
export function layeredDetailFar(zoneFar: number, rung: string): number {
  return Math.min(DETAIL_RANGE_CEILING, zoneFar * (DETAIL_RANGE_SCALE[rung] ?? 1));
}

/** Channel-wise mix of two hex colours (t = 0 is `a`, 1 is `b`). */
export function mixHex(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, t));
  const ch = (shift: number): number => {
    const x = (a >> shift) & 0xff;
    const y = (b >> shift) & 0xff;
    return Math.round(x + (y - x) * k);
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * A look's fog under its zone's air: never farther than the zone lets you see
 * (a look that is deliberately TIGHTER keeps its own distance), in the look's
 * haze colour pulled toward the zone's tint. `color` is a display colour on
 * both sides. A zone with no row (an authored map's) passes through.
 */
export function zoneAirFog(
  fog: AtmospherePreset,
  air: ZoneAir | undefined,
  out: AtmospherePreset = { color: 0, near: 0, far: 0 },
): AtmospherePreset {
  if (!air) {
    out.color = fog.color;
    out.near = fog.near;
    out.far = fog.far;
    out.sky = fog.sky ?? 0;
    return out;
  }
  out.far = Math.min(fog.far, air.far);
  out.near = Math.min(fog.near, air.near, out.far * 0.55);
  out.color = mixHex(fog.color, air.tint, air.mix);
  out.sky = Math.min(1, Math.max(0, air.sky));
  return out;
}

/**
 * The low tier's cap: it keeps one cheap envelope everywhere (its own perf
 * knob), but now takes each zone's own colour and never draws FARTHER than
 * the zone asks for, so a murky realm stays murky on low too.
 */
export function lowTierAtmosphere(
  zone: AtmospherePreset,
  low: AtmospherePreset,
  out: AtmospherePreset = { color: 0, near: 0, far: 0 },
): AtmospherePreset {
  out.color = zone.color;
  out.far = Math.min(zone.far, low.far);
  out.near = Math.min(zone.near, low.near, out.far * 0.55);
  out.sky = zone.sky ?? 0;
  return out;
}
