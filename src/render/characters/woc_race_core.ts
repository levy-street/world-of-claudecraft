// The playable races of a WOC character: human, orc, gnome and goblin. A race is
// a LOOK and nothing else: every race rides the fit's one rig, plays the same
// clips and wears the same armor files, and a race changes what is DRAWN on that
// rig: its own body (a file of its own beside the fit's shared base), its own
// head (a head type of its own, woc_head_catalog.ts), its overall size, and which
// skin tones the creator offers first. It never reaches the sim: stats, reach,
// collision, the pick capsule and the chase camera are the same for every race,
// so a gnome is exactly as easy to target as a human (the same rule the body size
// follows, WOC_BODY_SCALE_RANGE in modular.ts).
//
// A race's proportions are its ART: the body and the head are sculpted as that
// race and bound to the shared rig's rest joints, so nothing is resized bone by
// bone at draw time. The one number a race adds is `bodyScale`, a uniform scale
// of the whole drawn body on top of the player's own body size.
//
// Three-free and DOM-free (RENDER_PURE_CORES, tests/architecture.test.ts): the
// renderer (woc_race_body.ts), the creator's model and a Vitest read one table.
import { WOC_ANATOMY_TOP, WOC_SPLIT_DIR, type WocFit } from './woc_armor_core';
import type { WocHeadType } from './woc_head_catalog';
import { wocHeadWarpCrownRise, wocHeadWarpOf } from './woc_race_head_warp_core';

export type WocRace = 'human' | 'orc' | 'gnome' | 'goblin';

/** Every race, in the creator's order. */
export const WOC_RACES: readonly WocRace[] = ['human', 'orc', 'gnome', 'goblin'];

/** The race a look with no pick (every look stored before races) is drawn as. */
export const WOC_DEFAULT_RACE: WocRace = 'human';

/** Which family of skin tones the creator opens on for a race. */
export type WocRaceSkinFamily = 'human' | 'greenskin';

/** A colour as the appearance stores it: hue 0..360, saturation and lightness 0..1. */
export type WocRaceHsl = readonly [number, number, number];

/** A LINEAR colour (the form a tint reference is measured in, woc_head_look_core.ts). */
type LinearRgb = readonly [number, number, number];

export interface WocRaceDef {
  readonly id: WocRace;
  /** The i18n key of the race's name. */
  readonly labelKey: string;
  /** Uniform size of the whole drawn body, on top of the player's own body size. */
  readonly bodyScale: number;
  /** The head the race wears on each body fit (woc_head_catalog.ts WocHeadType): the
   *  human's two heads, or a race's own pair made from them. */
  readonly heads: Readonly<Record<WocFit, WocHeadType>>;
  readonly skin: WocRaceSkinFamily;
  /** The skin tone a fresh character of the race opens on, from its own palette: the tone
   *  its body and head were painted in (an untouched character draws as its art was made),
   *  or a swatch that reads better on it in the world (the orc's pine, the goblin's fern). */
  readonly defaultSkin: WocRaceHsl;
  /** The measured skin of the race's body per fit: the median LINEAR colour of the
   *  texels its `skin_body` faces draw (scripts/assets/woc_character/build_woc_races.mjs
   *  prints it), which the skin tone transfers from. Re-measure when a body is rebuilt. */
  readonly bodySkin: Readonly<Record<WocFit, LinearRgb>>;
}

export const WOC_RACE_DEFS: Readonly<Record<WocRace, WocRaceDef>> = {
  human: {
    id: 'human',
    labelKey: 'auth.wocRace.human',
    bodyScale: 1,
    heads: { male: 'a', female: 'b' },
    skin: 'human',
    defaultSkin: [27, 0.46, 0.68],
    bodySkin: { male: [0.5089, 0.2307, 0.1046], female: [0.552, 0.2502, 0.1119] },
  },
  // Broad and heavy: a little taller than a human, and the sculpt carries the rest.
  orc: {
    id: 'orc',
    labelKey: 'auth.wocRace.orc',
    bodyScale: 1.05,
    heads: { male: 'oa', female: 'ob' },
    skin: 'greenskin',
    // pine, a deep cool green: the deep olive its body and face were painted in (moss) reads
    // yellow under warm light, and the green reads as an orc's
    defaultSkin: [126, 0.32, 0.32],
    bodySkin: { male: [0.1301, 0.0887, 0.013], female: [0.1912, 0.162, 0.0203] },
  },
  // A small, sturdy folk: a big head and big hands on a short, round body.
  gnome: {
    id: 'gnome',
    labelKey: 'auth.wocRace.gnome',
    bodyScale: 0.7,
    heads: { male: 'na', female: 'nb' },
    skin: 'human',
    defaultSkin: [30, 0.47, 0.55],
    bodySkin: { male: [0.5089, 0.2384, 0.1119], female: [0.5333, 0.2232, 0.0953] },
  },
  // Small and wiry: long arms, big ears, big hands and feet.
  goblin: {
    id: 'goblin',
    labelKey: 'auth.wocRace.goblin',
    bodyScale: 0.72,
    heads: { male: 'ga', female: 'gb' },
    skin: 'greenskin',
    // fern, a fresher green: the yellow green its body and face were painted in (swamp) reads
    // muddy beside it
    defaultSkin: [104, 0.36, 0.48],
    bodySkin: { male: [0.2747, 0.2462, 0.0168], female: [0.2961, 0.2705, 0.0176] },
  },
};

/** The race a stored, wire or normalized look is drawn as (human for no look, a
 *  missing field, or junk). Cheap enough for the per-frame diff: one read. */
export function wocRaceOf(app: { readonly race?: unknown } | null | undefined): WocRace {
  const race = app?.race;
  return typeof race === 'string' && Object.hasOwn(WOC_RACE_DEFS, race)
    ? (race as WocRace)
    : WOC_DEFAULT_RACE;
}

const fitOf = (fit: string | null | undefined): WocFit => (fit === 'female' ? 'female' : 'male');

/** The head a race wears on a body fit: the human's Type A or Type B, or the race's own
 *  head for that fit (its sculpted face wearing that human head's hair and beards). */
export function wocRaceHeadType(race: WocRace, fit: string | null | undefined): WocHeadType {
  return WOC_RACE_DEFS[race].heads[fitOf(fit)];
}

/** The head a stored look draws on a body fit: its race's head for that fit (a human's
 *  for no look, a missing pick or junk). */
export function wocHeadTypeOfLook(
  fit: string | null | undefined,
  app: { readonly race?: unknown } | null | undefined,
): WocHeadType {
  return wocRaceHeadType(wocRaceOf(app), fit);
}

/**
 * A race's own body for a fit: the fit's base file with the race's body in place of the
 * shared one (the same rig nodes and the same skin, so every armor file binds to it
 * unchanged). Every race has one, the human too: the shared base (woc_armor_core.ts
 * wocBaseUrl) is the rig every body is prepared against and the body that stands in
 * while a race's own is still on the wire.
 */
export function wocRaceBodyUrl(race: WocRace, fit: WocFit): string {
  return `${WOC_SPLIT_DIR}/base_${race}_${fit}.glb`;
}

/** Every race body file, both fits of every race. */
export function wocRaceBodyUrls(): string[] {
  return WOC_RACES.flatMap((race) => [
    wocRaceBodyUrl(race, 'male'),
    wocRaceBodyUrl(race, 'female'),
  ]);
}

/** The race and fit a race body url names, or null for any other url. */
export function parseWocRaceBodyUrl(url: string): { race: WocRace; fit: WocFit } | null {
  const m = /(?:^|\/)models\/chars\/players\/woc\/base_([a-z]+)_(male|female)\.glb$/.exec(url);
  if (!m || !Object.hasOwn(WOC_RACE_DEFS, m[1])) return null;
  return { race: m[1] as WocRace, fit: m[2] as WocFit };
}

/** The material of a race body's skin in its file: the faces the skin tone takes.
 *  Everything else of a body (its clothes) ships on `plain_body` and never tints. A
 *  prepared body draws both on the skin's material, told apart by the map's skin mask
 *  (woc_race_body.ts prepareWocRaceBodySurfaces). */
export const WOC_RACE_BODY_SKIN_MATERIAL = 'skin_body';
export const WOC_RACE_BODY_PLAIN_MATERIAL = 'plain_body';

/** The measured skin a race body's tint transfers from. */
export function wocRaceBodySkinRef(race: WocRace, fit: WocFit): LinearRgb {
  return WOC_RACE_DEFS[race].bodySkin[fit];
}

/**
 * How much taller (or shorter) a race's head leaves the drawn crown than the fit's own
 * anatomy, before the race's overall size: a race's sculpted face stands its crown higher or
 * lower than the human head's (woc_race_face_core.ts `crownRise`). The nameplate and every
 * overhead anchor ride the drawn height, so they need it. 1 for the human heads, which the
 * fit's anatomy top already measures.
 */
export function wocRaceHeightFactor(race: WocRace, fit: string | null | undefined): number {
  const f = fitOf(fit);
  const warp = wocHeadWarpOf(WOC_RACE_DEFS[race].heads[f]);
  if (!warp) return 1;
  return (WOC_ANATOMY_TOP[f] + wocHeadWarpCrownRise(warp)) / WOC_ANATOMY_TOP[f];
}

/** The drawn height of a race against the plain body: its size times what its head adds. */
export function wocRaceDrawnHeight(race: WocRace, fit: string | null | undefined): number {
  return WOC_RACE_DEFS[race].bodyScale * wocRaceHeightFactor(race, fit);
}
