// The outdoor fog, light and god-ray presets per biome, moved out of
// renderer.ts (data-as-code: the renderer's updateAmbience eases between
// these; outdoorFogPreset picks the fog row). Values unchanged.

import type { BiomeId } from '../sim/types';

// Outdoor fog presets per biome: the zone's own air, and (on every default
// preset) its view distance. The default presets run the classic fogged arm
// again (gfx.ts vistaTier), so these rows are what a player actually sees:
// each zone closes its own horizon in its own colour, the neighbours melt
// into it instead of standing crisp across the whole world, and walking from
// one zone into the next is a change of air (zone_air_core.ts blends
// the rows across a border). The whole-world, fog-free vista is still there
// for anyone who wants it: Advanced, View Distance above Low, or Insane.
//
// The table was retuned for that job against classic MMO zone captures (an
// open coast under warm haze, a grey mountain pass, a swamp). Three bands:
// - OPEN realms (vale, peaks, beach, desert, garden, gale): far near 460 to
//   520, enough to hold a whole zone band (360 yards on its short axis) with
//   real aerial perspective on its outer third, never the next zone crisp.
// - MID realms (amber, fen, night, jungle, dusk, ember, frost): 235 to 360,
//   each a distinct colour, so the realm reads as a place with weather.
// - MURKY realms (marsh, haunt, volcano, cave): 125 to 190, the tight
//   sightlines the references show for a swamp and a dead pass.
// `near` stays generous everywhere (the "cannot see anything in front of me"
// lesson): the chase camera rests about 17 yards behind the player, and the
// tightest outdoor row still leaves combat range (30 yards ahead) under 15
// percent fog. No far exceeds MAX_OUTDOOR_FOG_FAR (the rendering and culling
// envelope), and fog far drives terrain, prop and foliage culling, so every
// yard taken off a row is draw cost handed back.
// `sky` (optional, 0..1) is how far a realm's air closes the sky over it
// (zone_air_core.ts ZoneAir.sky). No row sets it: every realm ships an open
// dome, and the field is the dial for bringing an overcast back.
export const BIOME_FOG: Record<
  BiomeId,
  { color: number; near: number; far: number; sky?: number }
> = {
  // The blue-sky biomes carry a deep sky-blue haze (paler values tonemap to
  // near white, so fully fogged trees read as white cutouts against the sky
  // instead of far-off silhouettes).
  vale: { color: 0x8fbce6, near: 80, far: 520 },
  // the Mirefen: olive swamp murk, the air itself is green
  marsh: { color: 0x7d8a6a, near: 55, far: 190 },
  // the Thornpeak: thin cold mountain air, greyer than the vale below it
  peaks: { color: 0xa3b9cf, near: 70, far: 460 },
  beach: { color: 0x92c4ea, near: 80, far: 520 },
  desert: { color: 0xd9c8a4, near: 70, far: 480 },
  volcano: { color: 0x7a5f52, near: 50, far: 150 },
  cave: { color: 0x76807c, near: 48, far: 125 },
  // permanent dusk: rose-mauve murk, the realm's signature
  dusk: { color: 0xb990aa, near: 60, far: 290 },
  // the Drakelands: scorched smoke haze, rust in the air
  ember: { color: 0x94523c, near: 55, far: 270 },
  // the Frostveil: icy mist, the coldest sightlines in the world
  frost: { color: 0xb4c6d8, near: 45, far: 235 },
  // the Amberfall: warm golden haze under an endless afternoon
  amber: { color: 0xdcb87e, near: 75, far: 340 },
  // the Willowfen: a pale teal morning mist that never quite burns off
  fen: { color: 0x9fd0cc, near: 70, far: 360 },
  // the Nightbloom: a lavender dream-haze over the violet downs
  night: { color: 0x7d6fb4, near: 55, far: 310 },
  // the Wraithwood: dead-grey murk, the tightest sightlines outdoors
  haunt: { color: 0x4a504c, near: 30, far: 170 },
  // the Palmreach: bright humid haze hanging in the canopy
  jungle: { color: 0xa6d6c0, near: 60, far: 320 },
  // the Evergarden: crystal parkland air with the faintest green cast
  garden: { color: 0xb2d8e6, near: 95, far: 470 },
  // the Galecrest: scrubbed salt air, dawn-lit haze off the sea
  gale: { color: 0xb6cee8, near: 95, far: 480 },
};

export const BATTLEGROUND_FOG = { color: 0xaecbe0, near: 70, far: 210 };
// Low tier trades view distance for draw count (its own perf knob, never a
// gameplay one: entities draw within their own much shorter ranges on every
// tier, so fog distance sheds only cosmetic scenery). Takes the same
// readability pass on `near`, with `far` held nearly still so the tier keeps
// paying for itself.
export const LOW_FOG = { color: 0x9ec8ea, near: 115, far: 340 };

// Per-biome outdoor light grade, eased alongside fog in updateAmbience.
// The three original biomes keep the exact constants the lights were
// created with; the dusk realm warms the sun to late-evening orange and
// turns the sky bounce rose over violet ground. The optional sun/hemi/env
// scales multiply the rig intensities, so a realm's mood can finally live
// in light LEVEL as well as hue (gloom via color luminance alone left the
// Nightbloom's canopies rendering in full daylight green).
export const BIOME_LIGHT: Record<
  BiomeId,
  {
    hemiSky: number;
    hemiGround: number;
    sun: number;
    sunScale?: number;
    hemiScale?: number;
    envScale?: number;
    /** Turn of this biome's sun arc about the vertical, degrees (zone_sun_core.ts). */
    sunTurn?: number;
    /** Noon elevation of this biome's sun, degrees; unset is the shared arc. */
    sunElev?: number;
  }
> = {
  vale: { hemiSky: 0xd8f2ff, hemiGround: 0x689656, sun: 0xfff5dc },
  marsh: { hemiSky: 0xd8f2ff, hemiGround: 0x689656, sun: 0xfff5dc },
  peaks: { hemiSky: 0xd8f2ff, hemiGround: 0x5c8e4e, sun: 0xfff5dc },
  dusk: { hemiSky: 0xffc9dd, hemiGround: 0x4d3f63, sun: 0xffb072 },
  ember: { hemiSky: 0xe89070, hemiGround: 0x422424, sun: 0xff7440 },
  frost: { hemiSky: 0x9cb6d6, hemiGround: 0x66748a, sun: 0xccdaea },
  amber: { hemiSky: 0xffe2b0, hemiGround: 0x5a4a30, sun: 0xffc86a },
  fen: { hemiSky: 0xd8f2ff, hemiGround: 0x5e8e58, sun: 0xfff5dc },
  // the Nightbloom: dreamlight. A cool rose sun over lavender sky bounce
  // and deep violet ground: luminous, but at a twilight level. At full
  // day strength its canopies and downs rendered in ordinary daylight
  // green under the starfield sky
  night: {
    hemiSky: 0xc0b2f0,
    hemiGround: 0x463a6e,
    sun: 0xe6d4ff,
    sunScale: 0.6,
    hemiScale: 0.95,
    envScale: 0.7,
  },
  // the Wraithwood: sickly grey light strangled by the canopy, dim as
  // well as grey now that the rig has an intensity knob
  haunt: { hemiSky: 0x4d564c, hemiGround: 0x0e120e, sun: 0x6e7a66, sunScale: 0.8, envScale: 0.8 },
  // the Palmreach: hard tropical daylight over deep green bounce
  jungle: { hemiSky: 0xeafcff, hemiGround: 0x488252, sun: 0xfff6dc },
  // the Evergarden: soft perfect afternoon over clipped lawns
  garden: { hemiSky: 0xe8f8ff, hemiGround: 0x588c52, sun: 0xfff5d8 },
  // the Galecrest: cool dawn light, sea-grey bounce off the downs
  gale: { hemiSky: 0xe2f0fc, hemiGround: 0x587c60, sun: 0xfff0d4 },
  // paint-only biomes (map editor, never a built-in realm): beach reuses the
  // neutral vale grade, desert the amber warmth, volcano the ember glow, cave
  // the wraithwood gloom.
  beach: { hemiSky: 0xd8f2ff, hemiGround: 0x867c58, sun: 0xfff6dc },
  desert: { hemiSky: 0xffe2b0, hemiGround: 0x5a4a30, sun: 0xffc86a },
  volcano: { hemiSky: 0xe89070, hemiGround: 0x422424, sun: 0xff7440 },
  cave: { hemiSky: 0x4d564c, hemiGround: 0x0e120e, sun: 0x6e7a66, sunScale: 0.8, envScale: 0.8 },
};

// God-ray shaft strength per biome (default 1). The shafts sell a bright
// sun hanging in clear or golden air; under the Nightbloom's starfield
// twilight or the Wraithwood's grey murk the same additive streaks read as
// artifacts (a playtested report over the Nightbloom's lake), and the
// overcast/rain realms keep only a hint. Eased in updateAmbience so a
// border crossing fades the shafts instead of popping them.
export const BIOME_GOD_RAYS: Partial<Record<BiomeId, number>> = {
  night: 0,
  haunt: 0,
  cave: 0,
  dusk: 0.35,
  frost: 0.45,
  ember: 0.55,
  volcano: 0.3,
  marsh: 0.3,
};
