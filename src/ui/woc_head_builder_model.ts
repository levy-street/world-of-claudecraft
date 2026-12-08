// The WOC face builder's pure view model: the category menu, the option lists
// each category offers for the current head type, the swatch palettes, the
// slider specs and readouts, and every state transition the painter
// (woc_head_builder.ts) performs. DOM-free and three-free, so a Vitest drives
// the whole builder model directly and the painter stays a thin consumer.
// (Named _model, not _core: it reads the render-side head catalog, pure data,
// which a registered UI pure core may not import.)
//
// The builder edits the WOC modular-head fields of a character's appearance
// (headHair ... headPiercing, headShape, the brow colour) plus the shared
// body pick, the body size and the skin/hair/eye colours. The option ids come
// straight from the head catalog (src/render/characters/woc_head_catalog.ts),
// so a variant added there shows up here with no UI change. Facial hair has
// no colour of its own: the renderer tints it with the hair colour, so one
// Hair Color pick recolours hair and beard together.
//
// The Share page (the footer's Share button opens it in the panel) is the face
// as one line of text, the face code (src/render/characters/design_code_core.ts):
// copied out to save or send a face, pasted back in to load one.

import {
  type DesignCodeError,
  decodeDesignCode,
  encodeWocFaceCode,
} from '../render/characters/design_code_core';
import {
  clampWocBodyScale,
  DEFAULT_APPEARANCE,
  WOC_BODY_SCALE_RANGE,
} from '../render/characters/modular';
import {
  resolveWocHeadLook,
  WOC_HEAD_MORPH_KEYS,
  WOC_HEAD_MORPH_RANGE,
  WOC_HEAD_SLOTS,
  WOC_HEAD_TYPES,
  WOC_PIERCING_IDS,
  type WocHeadHsl,
  type WocHeadLook,
  type WocHeadMorph,
  type WocHeadSlot,
  type WocHeadType,
} from '../render/characters/woc_head_catalog';
import {
  WOC_RACE_DEFS,
  WOC_RACES,
  type WocRace,
  wocRaceHeadType,
  wocRaceOf,
} from '../render/characters/woc_race_core';
import { formatNumber, type TranslationKey } from './i18n';
import { rovingTarget } from './roving_index';

/** The continuous face controls, each within its WOC_HEAD_MORPH_RANGE. */
export type WocHeadShape = Record<WocHeadMorph, number>;

/** The appearance fields the builder reads and writes. Structural, so the full
 *  ModularAppearance satisfies it once it carries the WOC head fields. */
export interface WocFaceAppearance {
  gender: 'male' | 'female';
  /** Uniform body size, WOC_BODY_SCALE_RANGE (1 = as authored). */
  bodyScale: number;
  /** The race the body is drawn as (woc_race_core.ts). */
  race: WocRace;
  skinHue: number;
  skinSat: number;
  skinLight: number;
  hairHue: number;
  hairSat: number;
  hairLight: number;
  eyeHue: number;
  eyeSat: number;
  eyeLight: number;
  browHue: number;
  browSat: number;
  browLight: number;
  headHair: string;
  headBeard: string;
  headNose: string;
  headMouth: string;
  headBrows: string;
  headEars: string;
  headEyes: string;
  headPiercing: string;
  headShape: WocHeadShape;
}

/** The menu, in order (the reference creator's, plus Piercings last). */
export type WocBuilderCategory =
  | 'bodyType'
  | 'skinTone'
  | 'face'
  | 'eyesBrows'
  | 'eyeColor'
  | 'hairstyle'
  | 'facialHair'
  | 'hairColor'
  | 'browColor'
  | 'piercings';

export const WOC_BUILDER_CATEGORIES: readonly WocBuilderCategory[] = [
  'bodyType',
  'skinTone',
  'face',
  'eyesBrows',
  'eyeColor',
  'hairstyle',
  'facialHair',
  'hairColor',
  'browColor',
  'piercings',
];

/** What a race's own sculpted face offers: every category a human face does (its nose,
 *  mouth, ears, eyes and brows are the human head's variants as shapes of its own sculpt,
 *  with the same sliders: woc_head_catalog.ts WocHeadTypeDef.face) but the brow colour: a
 *  race face's brows are painted on its sculpt, so they keep the paint's colour. */
export const WOC_FACE_RACE_CATEGORIES: readonly WocBuilderCategory[] = [
  'bodyType',
  'skinTone',
  'face',
  'eyesBrows',
  'eyeColor',
  'hairstyle',
  'facialHair',
  'hairColor',
  'piercings',
];

/** The menu a look shows, in order: every category for a human, a race face's own few for
 *  any other race. */
export function builderCategoriesFor(
  a: Pick<WocFaceAppearance, 'race' | 'gender'>,
): readonly WocBuilderCategory[] {
  return WOC_HEAD_TYPES[wocRaceHeadType(a.race, a.gender)].face
    ? WOC_FACE_RACE_CATEGORIES
    : WOC_BUILDER_CATEGORIES;
}

/** What the panel beside the menu shows: a menu category, or the Share page.
 *  Share is not a menu tab: the footer's Share button opens it, the one way in
 *  every layout shows (an eleventh tab ran off the end of the docked menu). */
export type WocBuilderPage = WocBuilderCategory | 'share';

/** The label key of each page (auth.wocBuilder.cat.<id>). Share takes the
 *  KayKit creator's Share tab label, the same word in every locale. */
export function categoryLabelKey(page: WocBuilderPage): string {
  return page === 'share' ? 'auth.shareTab' : `auth.wocBuilder.cat.${page}`;
}

/** Where the creation camera should sit while a page is open: the body pick
 *  shows the whole character, every other page (Share included: it is the
 *  face being shared or loaded) shows the face. */
export type WocBuilderFocus = 'face' | 'body';

export function focusForCategory(page: WocBuilderPage | null): WocBuilderFocus {
  return page === null || page === 'bodyType' ? 'body' : 'face';
}

// --- palettes ----------------------------------------------------------------

/** One colour swatch: a stored HSL triple plus its accessible name key. */
export interface WocSwatch {
  readonly id: string;
  readonly labelKey: string;
  readonly hue: number;
  readonly sat: number;
  readonly light: number;
}

const sw = (group: string, id: string, hue: number, sat: number, light: number): WocSwatch => ({
  id,
  labelKey: `auth.wocBuilder.${group}.${id}`,
  hue,
  sat,
  light,
});

/** Skin tones, light to deep, evenly stepped in lightness with the undertones
 *  mixed along the way (pink, neutral, golden, olive, red-brown). Custom
 *  reaches everything between. */
export const WOC_SKIN_TONES: readonly WocSwatch[] = [
  sw('skin', 'porcelain', 27, 0.52, 0.88),
  sw('skin', 'ivory', 34, 0.46, 0.83),
  sw('skin', 'rose', 14, 0.46, 0.78),
  sw('skin', 'peach', 24, 0.55, 0.73),
  // DEFAULT_APPEARANCE's skin, to the digit: an untouched character lights a
  // named swatch rather than Custom (the same holds in the other palettes)
  sw('skin', 'fair', 27, 0.46, 0.68),
  sw('skin', 'beige', 32, 0.42, 0.63),
  sw('skin', 'sand', 34, 0.4, 0.59),
  sw('skin', 'honey', 30, 0.47, 0.55),
  sw('skin', 'olive', 38, 0.28, 0.51),
  sw('skin', 'caramel', 26, 0.46, 0.47),
  sw('skin', 'tan', 23, 0.44, 0.43),
  sw('skin', 'bronze', 21, 0.46, 0.38),
  sw('skin', 'chestnut', 16, 0.44, 0.33),
  sw('skin', 'umber', 21, 0.42, 0.28),
  sw('skin', 'mahogany', 14, 0.38, 0.22),
  sw('skin', 'ebony', 20, 0.33, 0.16),
];

/** The greenskin tones an orc or a goblin opens on: mossy and olive greens light
 *  to deep, then the greys and the earth tones the same folk come in. Custom
 *  still reaches everything, human tones included. */
export const WOC_GREENSKIN_TONES: readonly WocSwatch[] = [
  sw('skin', 'lichen', 86, 0.3, 0.62),
  sw('skin', 'sage', 100, 0.26, 0.55),
  // the goblin's own default: a fresher green than the one it was painted in
  sw('skin', 'fern', 104, 0.36, 0.48),
  sw('skin', 'jade', 138, 0.3, 0.42),
  sw('skin', 'khaki', 66, 0.34, 0.42),
  // the yellow green the goblin's body and head were painted in
  sw('skin', 'swamp', 56, 0.6, 0.34),
  // the orc's own default: a deep cool green
  sw('skin', 'pine', 126, 0.32, 0.32),
  sw('skin', 'marsh', 78, 0.36, 0.32),
  sw('skin', 'spruce', 156, 0.24, 0.3),
  // the deep olive the orc's body and head were painted in
  sw('skin', 'moss', 49, 0.54, 0.27),
  sw('skin', 'ash', 110, 0.07, 0.5),
  sw('skin', 'slate', 190, 0.1, 0.38),
  sw('skin', 'clay', 16, 0.4, 0.42),
  sw('skin', 'rust', 8, 0.48, 0.34),
  sw('skin', 'peat', 34, 0.3, 0.26),
  sw('skin', 'char', 120, 0.14, 0.2),
];

/** The skin tones the creator offers a race. */
export function skinTonesFor(race: WocRace): readonly WocSwatch[] {
  return WOC_RACE_DEFS[race].skin === 'greenskin' ? WOC_GREENSKIN_TONES : WOC_SKIN_TONES;
}

export const WOC_EYE_COLORS: readonly WocSwatch[] = [
  // the default eye colour
  sw('eye', 'brown', 28, 0.42, 0.18),
  sw('eye', 'darkBrown', 22, 0.45, 0.1),
  sw('eye', 'hazel', 40, 0.45, 0.35),
  sw('eye', 'amber', 36, 0.85, 0.45),
  sw('eye', 'green', 115, 0.4, 0.35),
  sw('eye', 'teal', 176, 0.45, 0.34),
  sw('eye', 'blue', 210, 0.6, 0.45),
  sw('eye', 'paleBlue', 200, 0.4, 0.68),
  sw('eye', 'grey', 210, 0.08, 0.5),
  sw('eye', 'violet', 275, 0.45, 0.45),
];

/** Hair colours, platinum to black, then the naturals' outliers. Also the
 *  eyebrow palette, and (through the hair tint) the facial hair's. */
export const WOC_HAIR_COLORS: readonly WocSwatch[] = [
  sw('hairColor', 'platinum', 48, 0.55, 0.86),
  sw('hairColor', 'blonde', 44, 0.6, 0.62),
  sw('hairColor', 'golden', 38, 0.62, 0.47),
  sw('hairColor', 'copper', 20, 0.72, 0.42),
  sw('hairColor', 'red', 6, 0.7, 0.38),
  sw('hairColor', 'auburn', 12, 0.55, 0.27),
  sw('hairColor', 'lightBrown', 28, 0.4, 0.38),
  // the default hair (and brow) colour
  sw('hairColor', 'brown', 26, 0.5, 0.24),
  sw('hairColor', 'darkBrown', 20, 0.35, 0.14),
  sw('hairColor', 'black', 220, 0.1, 0.07),
  sw('hairColor', 'silver', 210, 0.06, 0.72),
  sw('hairColor', 'white', 40, 0.1, 0.92),
];

/** The swatch a stored colour matches, or null for a custom colour. */
export function matchSwatch(
  palette: readonly WocSwatch[],
  hue: number,
  sat: number,
  light: number,
): WocSwatch | null {
  for (const s of palette) {
    if (sameColor(s.hue, s.sat, s.light, hue, sat, light)) return s;
  }
  return null;
}

function sameColor(
  h1: number,
  s1: number,
  l1: number,
  h2: number,
  s2: number,
  l2: number,
): boolean {
  const dh = Math.abs(((((h1 - h2) % 360) + 540) % 360) - 180);
  if (dh < 0.6 && Math.abs(s1 - s2) < 0.006 && Math.abs(l1 - l2) < 0.006) return true;
  // the same 8-bit colour: the custom control (an <input type=color>) speaks
  // only #rrggbb, so a dark swatch committed through it comes back a little off
  // in HSL (hue 20.9 for 22) and must still read as that swatch, not Custom
  return hslToCss(h1, s1, l1) === hslToCss(h2, s2, l2);
}

/** Whether the brows wear the hair colour (the "Match hair" default). */
export function browsMatchHair(a: WocFaceAppearance): boolean {
  return sameColor(a.browHue, a.browSat, a.browLight, a.hairHue, a.hairSat, a.hairLight);
}

/** The colours and face sliders a fresh character of one race and body type opens on. */
export interface WocFaceOpening {
  readonly hair: WocHeadHsl;
  readonly eye: WocHeadHsl;
  readonly shape: Readonly<WocHeadShape>;
}

/** The opening colours and face sliders of a race's head for a body type: a race head's own
 *  (a gnome's copper hair and big eyes), a human head's the default appearance's. */
export function faceOpeningOf(race: WocRace, gender: 'male' | 'female'): WocFaceOpening {
  const d = DEFAULT_APPEARANCE;
  const opens = WOC_HEAD_TYPES[wocRaceHeadType(race, gender)].opens;
  const shape = {} as WocHeadShape;
  for (const k of WOC_HEAD_MORPH_KEYS) shape[k] = opens?.shape[k] ?? WOC_HEAD_MORPH_RANGE[k].def;
  return {
    hair: opens?.hair ?? [d.hairHue, d.hairSat, d.hairLight],
    eye: opens?.eye ?? [d.eyeHue, d.eyeSat, d.eyeLight],
    shape,
  };
}

/** The colours and face sliders still on one opening look were never chosen: they move to
 *  another's. A chosen one stays (the brows follow while they still wear the opening hair). */
function followOpening(
  a: WocFaceAppearance,
  was: WocFaceOpening,
  now: WocFaceOpening,
): Partial<WocFaceAppearance> {
  const out: Partial<WocFaceAppearance> = {};
  if (sameColor(a.hairHue, a.hairSat, a.hairLight, ...was.hair)) {
    [out.hairHue, out.hairSat, out.hairLight] = now.hair;
  }
  if (sameColor(a.browHue, a.browSat, a.browLight, ...was.hair)) {
    [out.browHue, out.browSat, out.browLight] = now.hair;
  }
  if (sameColor(a.eyeHue, a.eyeSat, a.eyeLight, ...was.eye)) {
    [out.eyeHue, out.eyeSat, out.eyeLight] = now.eye;
  }
  const shape = { ...a.headShape };
  for (const k of WOC_HEAD_MORPH_KEYS) {
    if (Math.abs(a.headShape[k] - was.shape[k]) < 1e-6) shape[k] = now.shape[k];
  }
  out.headShape = shape;
  return out;
}

/** What a colour section edits. */
export type WocColorTarget = 'skin' | 'eye' | 'hair' | 'brow';

/** The stored colour one target currently wears. */
export function targetColor(
  a: WocFaceAppearance,
  target: WocColorTarget,
): { hue: number; sat: number; light: number } {
  switch (target) {
    case 'skin':
      return { hue: a.skinHue, sat: a.skinSat, light: a.skinLight };
    case 'eye':
      return { hue: a.eyeHue, sat: a.eyeSat, light: a.eyeLight };
    case 'hair':
      return { hue: a.hairHue, sat: a.hairSat, light: a.hairLight };
    case 'brow':
      return { hue: a.browHue, sat: a.browSat, light: a.browLight };
  }
}

/** The custom colour control's accessible name per target: skin names its own
 *  (a skin tone is not "a colour" to a screen-reader user choosing one). */
const CUSTOM_ARIA: Readonly<Record<WocColorTarget, string>> = {
  skin: 'auth.wocBuilder.customSkinAria',
  eye: 'auth.wocBuilder.customColorAria',
  hair: 'auth.wocBuilder.customColorAria',
  brow: 'auth.wocBuilder.customColorAria',
};

// --- reading a stored appearance ------------------------------------------------

type AnyLook = Partial<WocFaceAppearance> & { gender?: string };

const num = (v: unknown, fallback: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

/** The head type an appearance draws: its race's head for its body pick (the human's Type A
 *  or Type B with no race), so the creator prefetches the face it opens on and a race
 *  switch, which puts another body on the stage, reads as browsing like a body pick. */
export function headTypeOf(a: { gender?: string; race?: unknown }): WocHeadType {
  return wocRaceHeadType(wocRaceOf(a), a.gender);
}

/** The builder's full view of an appearance: every field present, head ids
 *  valid for the head it draws (its race's for its body type; a missing pick that
 *  head's own default), shape values and body size clamped to their ranges (a missing
 *  slider resting where that head opens), a missing brow colour following the hair.
 *  Never throws on junk. */
export function readFace(a: AnyLook | null | undefined): WocFaceAppearance {
  const d = DEFAULT_APPEARANCE;
  const gender = a?.gender === 'female' ? 'female' : 'male';
  const race = wocRaceOf(a);
  const type = wocRaceHeadType(race, gender);
  const look = resolveWocHeadLook(type, {
    hair: a?.headHair,
    beard: a?.headBeard,
    nose: a?.headNose,
    mouth: a?.headMouth,
    brows: a?.headBrows,
    ears: a?.headEars,
    eyes: a?.headEyes,
    piercing: a?.headPiercing,
  });
  const hairHue = num(a?.hairHue, d.hairHue, 0, 360);
  const hairSat = num(a?.hairSat, d.hairSat, 0, 1);
  const hairLight = num(a?.hairLight, d.hairLight, 0, 1);
  const rest = faceOpeningOf(race, gender).shape;
  const shape = {} as WocHeadShape;
  for (const k of WOC_HEAD_MORPH_KEYS) {
    const r = WOC_HEAD_MORPH_RANGE[k];
    shape[k] = num(a?.headShape?.[k], rest[k], r.min, r.max);
  }
  return {
    gender,
    // the normalizer's own clamp, so the builder and the stored look agree
    bodyScale: clampWocBodyScale(a?.bodyScale),
    race,
    skinHue: num(a?.skinHue, d.skinHue, 0, 360),
    skinSat: num(a?.skinSat, d.skinSat, 0, 1),
    skinLight: num(a?.skinLight, d.skinLight, 0, 1),
    hairHue,
    hairSat,
    hairLight,
    eyeHue: num(a?.eyeHue, d.eyeHue, 0, 360),
    eyeSat: num(a?.eyeSat, d.eyeSat, 0, 1),
    eyeLight: num(a?.eyeLight, d.eyeLight, 0, 1),
    browHue: num(a?.browHue, hairHue, 0, 360),
    browSat: num(a?.browSat, hairSat, 0, 1),
    browLight: num(a?.browLight, hairLight, 0, 1),
    ...lookFields(look),
    headShape: shape,
  };
}

function lookFields(
  look: WocHeadLook,
): Pick<
  WocFaceAppearance,
  | 'headHair'
  | 'headBeard'
  | 'headNose'
  | 'headMouth'
  | 'headBrows'
  | 'headEars'
  | 'headEyes'
  | 'headPiercing'
> {
  return {
    headHair: look.hair,
    headBeard: look.beard,
    headNose: look.nose,
    headMouth: look.mouth,
    headBrows: look.brows,
    headEars: look.ears,
    headEyes: look.eyes,
    headPiercing: look.piercing,
  };
}

/** The stored fields that hold a head-slot variant id. */
export type WocHeadIdField =
  | 'headHair'
  | 'headBeard'
  | 'headNose'
  | 'headMouth'
  | 'headBrows'
  | 'headEars'
  | 'headEyes';

/** The stored field each head slot writes. */
export const SLOT_FIELD: Readonly<Record<WocHeadSlot, WocHeadIdField>> = {
  hair: 'headHair',
  beard: 'headBeard',
  nose: 'headNose',
  mouth: 'headMouth',
  brows: 'headBrows',
  ears: 'headEars',
  eyes: 'headEyes',
};

// --- the menu model ---------------------------------------------------------------

/** One choosable option row entry (a variant, a body type, a preset). */
export interface WocBuilderOption {
  readonly id: string;
  readonly labelKey: string;
  readonly selected: boolean;
  /** body types only: the decorative letter tile's key (the label carries the
   *  meaning, so the painter hides the tile from assistive tech) */
  readonly glyphKey?: string;
}

/** What a slider drives: a face morph, or the body size. */
export type WocSliderTarget = WocHeadMorph | 'bodyScale';

/** How a slider's readout reads: the signed step from the sculpt (-100..+100,
 *  0 = as sculpted) for a control that pushes both ways, a percentage for one
 *  with a floor (the chin width's 0..100%), or the whole-percent offset from the
 *  authored size (the body: -5 .. 0 .. +5, 0 = normal height). */
export type WocSliderReadout = 'signed' | 'percent' | 'offset';

/** What an options section writes: a head slot, the race, the body pick, or the
 *  piercing preset. */
export type WocOptionTarget = WocHeadSlot | 'race' | 'bodyType' | 'piercing';

/** One block inside a category's panel. */
export type WocBuilderSection =
  | {
      readonly kind: 'options';
      readonly target: WocOptionTarget;
      readonly labelKey: string | null;
      readonly options: readonly WocBuilderOption[];
    }
  | {
      readonly kind: 'swatches';
      readonly target: WocColorTarget;
      readonly labelKey: string | null;
      readonly swatches: readonly (WocSwatch & { readonly selected: boolean })[];
      /** brows only: the "Match hair" chip and whether it is on */
      readonly matchHair?: boolean;
      /** whether the stored colour is off-palette (the custom control lights) */
      readonly custom: boolean;
      /** the custom colour control's accessible name */
      readonly customLabelKey: string;
    }
  | {
      readonly kind: 'slider';
      readonly target: WocSliderTarget;
      readonly labelKey: string;
      readonly value: number;
      readonly min: number;
      readonly max: number;
      readonly step: number;
      /** where a double-click puts it back */
      readonly def: number;
      readonly readout: WocSliderReadout;
      /** values marked under the track, evenly spaced, in the slider's units
       *  (read out like the value), so the scale and its middle are plain */
      readonly ticks?: readonly number[];
    }
  | {
      readonly kind: 'share';
      /** the face as a face code: what the box shows and Copy copies */
      readonly code: string;
    };

export type WocSliderSection = Extract<WocBuilderSection, { kind: 'slider' }>;
export type WocShareSection = Extract<WocBuilderSection, { kind: 'share' }>;

const SLOT_SECTION_LABEL: Readonly<Partial<Record<WocHeadSlot, string>>> = {
  nose: 'auth.wocBuilder.section.nose',
  mouth: 'auth.wocBuilder.section.mouth',
  brows: 'auth.wocBuilder.section.brows',
  ears: 'auth.wocBuilder.section.ears',
  eyes: 'auth.wocBuilder.section.eyes',
};

/** The Eyes and Brows sliders, in panel order. */
export const EYE_BROW_MORPHS: readonly WocHeadMorph[] = [
  'eyeSpacing',
  'eyeSize',
  'eyeTilt',
  'browHeight',
];

/** The Face category's sliders, under its variant rows. */
export const FACE_MORPHS: readonly WocHeadMorph[] = ['chinWidth'];

/** Every slider steps by whole percents of its value: a coarser step would let
 *  the range input snap a stored value (a roll lands anywhere) away from the
 *  readout and aria-valuetext beside it. */
const SLIDER_STEP = 0.01;

/** Face controls whose slider reads the other way from the stored morph. The
 *  stored chinWidth is Face Studio's chin SOFTNESS as authored (0 = the widest,
 *  sculpted jaw; 1 = the narrowest, softest chin), and the slider shows WIDTH:
 *  shown = 1 - stored, so the authored 0.65 reads 35%. */
const INVERTED_MORPHS: ReadonlySet<WocHeadMorph> = new Set<WocHeadMorph>(['chinWidth']);

/** A stored morph value as its slider shows it, and back: the flip across the
 *  range is its own inverse. Rounded so 1 - 0.65 is 0.35, not 0.35000000000000003. */
export function morphShown(k: WocHeadMorph, v: number): number {
  if (!INVERTED_MORPHS.has(k)) return v;
  const r = WOC_HEAD_MORPH_RANGE[k];
  return Math.round((r.min + r.max - v) * 1e6) / 1e6;
}

/** The label key of one slider (auth.wocBuilder.slider.<target>). */
export function sliderLabelKey(k: WocSliderTarget): string {
  return `auth.wocBuilder.slider.${k}`;
}

/** The label key of one piercing preset (auth.wocBuilder.piercing.<id>). */
export function piercingLabelKey(id: string): string {
  return `auth.wocBuilder.piercing.${id}`;
}

function slotSection(
  a: WocFaceAppearance,
  slot: WocHeadSlot,
  labelled: boolean,
): WocBuilderSection {
  const def = WOC_HEAD_TYPES[headTypeOf(a)];
  const current = a[SLOT_FIELD[slot]];
  return {
    kind: 'options',
    target: slot,
    labelKey: labelled ? (SLOT_SECTION_LABEL[slot] ?? null) : null,
    options: def.slots[slot].map((x) => ({
      id: x.id,
      labelKey: x.labelKey,
      selected: x.id === current,
    })),
  };
}

function morphSlider(a: WocFaceAppearance, k: WocHeadMorph): WocSliderSection {
  const r = WOC_HEAD_MORPH_RANGE[k];
  return {
    kind: 'slider',
    target: k,
    labelKey: sliderLabelKey(k),
    value: morphShown(k, a.headShape[k]),
    min: r.min,
    max: r.max,
    step: SLIDER_STEP,
    // a reset goes back where the head opens: a race face's own jaw, a human's authored chin
    def: morphShown(k, faceOpeningOf(a.race, a.gender).shape[k]),
    readout: r.min < 0 ? 'signed' : 'percent',
  };
}

function bodyScaleSlider(a: WocFaceAppearance): WocSliderSection {
  const r = WOC_BODY_SCALE_RANGE;
  return {
    kind: 'slider',
    target: 'bodyScale',
    labelKey: sliderLabelKey('bodyScale'),
    value: a.bodyScale,
    min: r.min,
    max: r.max,
    step: SLIDER_STEP,
    def: r.def,
    readout: 'offset',
    ticks: [r.min, r.def, r.max],
  };
}

function swatchSection(
  target: WocColorTarget,
  palette: readonly WocSwatch[],
  a: WocFaceAppearance,
  extra: { matchHair?: boolean } = {},
): WocBuilderSection {
  const { hue, sat, light } = targetColor(a, target);
  const hit = extra.matchHair ? null : matchSwatch(palette, hue, sat, light);
  return {
    kind: 'swatches',
    target,
    labelKey: null,
    swatches: palette.map((s) => ({ ...s, selected: hit?.id === s.id })),
    ...(extra.matchHair !== undefined ? { matchHair: extra.matchHair } : {}),
    custom: !extra.matchHair && hit === null,
    customLabelKey: CUSTOM_ARIA[target],
  };
}

/** The sections a page's panel shows for an appearance. */
export function categorySections(page: WocBuilderPage, a: WocFaceAppearance): WocBuilderSection[] {
  switch (page) {
    case 'bodyType':
      return [
        {
          kind: 'options',
          target: 'race',
          labelKey: 'auth.wocBuilder.section.race',
          options: WOC_RACES.map((race) => ({
            id: race,
            labelKey: WOC_RACE_DEFS[race].labelKey,
            selected: a.race === race,
          })),
        },
        {
          kind: 'options',
          target: 'bodyType',
          labelKey: 'auth.wocBuilder.cat.bodyType',
          options: (['a', 'b'] as const).map((type) => {
            const def = WOC_HEAD_TYPES[type];
            return {
              id: def.fit,
              labelKey: def.labelKey,
              selected: a.gender === def.fit,
              glyphKey: `auth.wocBuilder.bodyGlyph.${type}`,
            };
          }),
        },
        bodyScaleSlider(a),
      ];
    case 'skinTone':
      return [swatchSection('skin', skinTonesFor(a.race), a)];
    case 'face':
      return [
        slotSection(a, 'nose', true),
        slotSection(a, 'mouth', true),
        slotSection(a, 'ears', true),
        ...FACE_MORPHS.map((k) => morphSlider(a, k)),
      ];
    case 'eyesBrows':
      return [
        slotSection(a, 'eyes', true),
        slotSection(a, 'brows', true),
        ...EYE_BROW_MORPHS.map((k) => morphSlider(a, k)),
      ];
    case 'eyeColor':
      return [swatchSection('eye', WOC_EYE_COLORS, a)];
    case 'hairstyle':
      return [slotSection(a, 'hair', false)];
    case 'facialHair':
      return [slotSection(a, 'beard', false)];
    case 'hairColor':
      return [swatchSection('hair', WOC_HAIR_COLORS, a)];
    case 'browColor':
      return [swatchSection('brow', WOC_HAIR_COLORS, a, { matchHair: browsMatchHair(a) })];
    case 'piercings':
      return [
        {
          kind: 'options',
          target: 'piercing',
          labelKey: null,
          options: WOC_PIERCING_IDS.map((id) => ({
            id,
            labelKey: piercingLabelKey(id),
            selected: id === a.headPiercing,
          })),
        },
      ];
    case 'share':
      return [{ kind: 'share', code: faceCode(a) }];
  }
}

// --- the face code (the Share category) --------------------------------------

/** A face as a face code (design_code_core.ts WOC_FACE_CODE_FIELDS): every
 *  field this builder edits, nothing it does not. */
export function faceCode(a: WocFaceAppearance): string {
  return encodeWocFaceCode(a);
}

/** What pasting a code and pressing Import does: the face the code describes,
 *  or why the paste is not one. `partial` means the code named something this
 *  version does not know or a value off the catalog, which fell back. */
export type WocFaceCodeImport =
  | { readonly ok: true; readonly face: WocFaceAppearance; readonly partial: boolean }
  | { readonly ok: false; readonly reason: DesignCodeError };

/** Read a pasted face code (or a full design code: it is the same format) into
 *  the face it describes. Import replaces the whole face, the body type and size
 *  included, as loading a saved design should; a field the code leaves out
 *  takes the default look's value, the code format's own rule. */
export function importFaceCode(raw: string): WocFaceCodeImport {
  const r = decodeDesignCode(raw);
  if (!r.ok) return { ok: false, reason: r.reason };
  return {
    ok: true,
    face: readFace(r.appearance),
    partial: r.ignored.length > 0 || r.coerced.length > 0,
  };
}

/** The status line's message key for each way a paste can fail. */
export const FACE_CODE_ERROR_KEYS: Readonly<Record<DesignCodeError, TranslationKey>> = {
  empty: 'auth.designCodeErrEmpty',
  header: 'auth.designCodeErrHeader',
  version: 'auth.designCodeErrVersion',
  malformed: 'auth.designCodeErrMalformed',
};

/** The status line's message key after a successful import. */
export function importedStatusKey(partial: boolean): TranslationKey {
  return partial ? 'auth.designCodeImportedPartial' : 'auth.designCodeImported';
}

/** A slider's readout, through the locale's number formatter: "+20" / "-35" /
 *  "0" for a signed control, "65%" for a percentage, "-5" / "0" / "+5" for the
 *  body's offset from its authored size. */
export function sliderReadout(readout: WocSliderReadout, value: number): string {
  if (readout === 'percent') {
    return formatNumber(value, { style: 'percent', maximumFractionDigits: 0 });
  }
  const steps = readout === 'offset' ? value - 1 : value;
  return formatNumber(Math.round(steps * 100), {
    signDisplay: 'exceptZero',
    maximumFractionDigits: 0,
  });
}

/** How far along its track a slider value sits, 0..100 (the fill gradient). */
export function sliderFill(s: Pick<WocSliderSection, 'min' | 'max'>, value: number): number {
  const span = s.max - s.min;
  if (!(span > 0)) return 0;
  return Math.max(0, Math.min(100, ((value - s.min) / span) * 100));
}

// --- transitions (each returns the NEXT full face state) ---------------------

/** Switch the body type. Facial hair always takes the new body's default on
 *  a switch, the way the lashes follow the body in the KayKit creator: Type B
 *  opens clean shaven and Type A on its boxed beard, whatever the last body
 *  wore (the Facial Hair list still offers every style to both). Every other
 *  pick carries over where the new head offers it; one it does not offer falls
 *  back to its default (a Type A hairstyle is not on the Type B head), and one
 *  still on the OLD type's default was never made, so it follows the body to
 *  the new type's default too. The body size and the race carry over. */
export function setBodyType(a: WocFaceAppearance, gender: 'male' | 'female'): WocFaceAppearance {
  if (a.gender === gender) return a;
  // the race's own head of each body: its own opening look
  const from = WOC_HEAD_TYPES[wocRaceHeadType(a.race, a.gender)].defaults;
  const to = WOC_HEAD_TYPES[wocRaceHeadType(a.race, gender)].defaults;
  const untouched: Partial<Pick<WocFaceAppearance, WocHeadIdField | 'headPiercing'>> = {};
  for (const slot of WOC_HEAD_SLOTS) {
    const field = SLOT_FIELD[slot];
    if (a[field] === from[slot]) untouched[field] = to[slot];
  }
  if (a.headPiercing === from.piercing) untouched.headPiercing = to.piercing;
  // colours and face sliders still on the race's opening for the old body follow too
  const opening = followOpening(a, faceOpeningOf(a.race, a.gender), faceOpeningOf(a.race, gender));
  return readFace({ ...a, ...opening, gender, ...untouched, headBeard: to.beard });
}

/** Switch the race. Everything the player chose carries over (every race wears its
 *  fit's human hairstyles and facial hair, so every hair pick draws on it; a race's own
 *  face has its own nose, mouth, brows, ears and eyes); a pick or colour still on the
 *  old race's opening look was never made and follows the race to the new race's own
 *  (an orc's black hair). The skin follows the race while it is still untouched:
 *  a tone still on the old race's own default moves to the new race's, and so does
 *  one of the old palette's swatches when the two races draw from different
 *  palettes (a custom tone is a choice, and stays). */
export function setRace(a: WocFaceAppearance, race: WocRace): WocFaceAppearance {
  if (a.race === race) return a;
  const next: Partial<WocFaceAppearance> = { ...a, race };
  const from = WOC_RACE_DEFS[a.race];
  const to = WOC_RACE_DEFS[race];
  const onPalette =
    from.skin !== to.skin &&
    matchSwatch(skinTonesFor(a.race), a.skinHue, a.skinSat, a.skinLight) !== null;
  if (onPalette || sameColor(a.skinHue, a.skinSat, a.skinLight, ...from.defaultSkin)) {
    const [hue, sat, light] = to.defaultSkin;
    Object.assign(next, { skinHue: hue, skinSat: sat, skinLight: light });
  }
  // a face pick still on the old race's opening look was never made: it follows the race to
  // the new race's own (an orc opens on its topknot and chin beard); a chosen one stays
  const was = WOC_HEAD_TYPES[wocRaceHeadType(a.race, a.gender)].defaults;
  const now = WOC_HEAD_TYPES[wocRaceHeadType(race, a.gender)].defaults;
  for (const slot of WOC_HEAD_SLOTS) {
    const field = SLOT_FIELD[slot];
    if (a[field] === was[slot]) next[field] = now[slot];
  }
  if (a.headPiercing === was.piercing) next.headPiercing = now.piercing;
  // and so do the colours and face sliders still on the old race's opening (a gnome's
  // copper hair and big eyes, a goblin's sly tilt)
  Object.assign(
    next,
    followOpening(a, faceOpeningOf(a.race, a.gender), faceOpeningOf(race, a.gender)),
  );
  return readFace(next);
}

/** Pick an option in an options section. */
export function pickOption(
  a: WocFaceAppearance,
  target: WocOptionTarget,
  id: string,
): WocFaceAppearance {
  if (target === 'bodyType') return setBodyType(a, id === 'female' ? 'female' : 'male');
  if (target === 'race') return setRace(a, wocRaceOf({ race: id }));
  if (target === 'piercing') return readFace({ ...a, headPiercing: id });
  return readFace({ ...a, [SLOT_FIELD[target]]: id });
}

/** Apply a colour to one target. A hair colour change carries matching brows
 *  along, so "Match hair" stays true until the player breaks it on purpose.
 *  (Facial hair needs nothing here: it wears the hair colour.) */
export function setColor(
  a: WocFaceAppearance,
  target: WocColorTarget,
  hue: number,
  sat: number,
  light: number,
): WocFaceAppearance {
  switch (target) {
    case 'skin':
      return readFace({ ...a, skinHue: hue, skinSat: sat, skinLight: light });
    case 'eye':
      return readFace({ ...a, eyeHue: hue, eyeSat: sat, eyeLight: light });
    case 'brow':
      return readFace({ ...a, browHue: hue, browSat: sat, browLight: light });
    case 'hair': {
      const follow = browsMatchHair(a);
      return readFace({
        ...a,
        hairHue: hue,
        hairSat: sat,
        hairLight: light,
        ...(follow ? { browHue: hue, browSat: sat, browLight: light } : {}),
      });
    }
  }
}

/** Put the brows back on the hair colour. */
export function matchBrowsToHair(a: WocFaceAppearance): WocFaceAppearance {
  return readFace({ ...a, browHue: a.hairHue, browSat: a.hairSat, browLight: a.hairLight });
}

/** Set one face morph's STORED value (clamped to its range). */
export function setShape(a: WocFaceAppearance, k: WocHeadMorph, value: number): WocFaceAppearance {
  return readFace({ ...a, headShape: { ...a.headShape, [k]: value } });
}

/** Set the body size (clamped to WOC_BODY_SCALE_RANGE). */
export function setBodyScale(a: WocFaceAppearance, value: number): WocFaceAppearance {
  return readFace({ ...a, bodyScale: value });
}

/** Move any slider section's target to the value its slider SHOWS (the chin
 *  width is written back as the softness it is stored as). */
export function setSlider(
  a: WocFaceAppearance,
  target: WocSliderTarget,
  value: number,
): WocFaceAppearance {
  return target === 'bodyScale'
    ? setBodyScale(a, value)
    : setShape(a, target, morphShown(target, value));
}

/** Reset to the default look, keeping the body: its race, its type AND its size
 *  (all three live in the Body Type category, a pick about the character's
 *  frame rather than its face). The skin, the colours and the face sliders it resets to
 *  are the race's own opening ones. */
export function resetFace(a: WocFaceAppearance): WocFaceAppearance {
  const [skinHue, skinSat, skinLight] = WOC_RACE_DEFS[a.race].defaultSkin;
  // the race's own opening look (a human's is the plain default)
  const opens = WOC_HEAD_TYPES[wocRaceHeadType(a.race, a.gender)].defaults;
  const picks: Partial<WocFaceAppearance> = { headPiercing: opens.piercing };
  for (const slot of WOC_HEAD_SLOTS) picks[SLOT_FIELD[slot]] = opens[slot];
  const { hair, eye, shape } = faceOpeningOf(a.race, a.gender);
  return readFace({
    gender: a.gender,
    bodyScale: a.bodyScale,
    race: a.race,
    skinHue,
    skinSat,
    skinLight,
    hairHue: hair[0],
    hairSat: hair[1],
    hairLight: hair[2],
    browHue: hair[0],
    browSat: hair[1],
    browLight: hair[2],
    eyeHue: eye[0],
    eyeSat: eye[1],
    eyeLight: eye[2],
    headShape: { ...shape },
    ...picks,
  });
}

/** A random look for the same body (type and size kept, as Reset keeps them).
 *  Colours come from the palettes (a random swatch reads as a choice, a random
 *  HSL reads as a bug); piercings and strong shape values stay the exception
 *  rather than the rule. Facial hair follows the owner's roll rule (Troy,
 *  2026-08-07, recorded on the KayKit beard in randomizeAppearance): facial
 *  hair is rolled for the male fit only, so a Type B roll is always clean
 *  shaven and a Type A roll comes out bearded about two times in three; the
 *  Facial Hair list still offers every style to both. Every draw happens
 *  either way, so a seeded stream does not depend on the body type. */
export function randomizeFace(a: WocFaceAppearance, rand: () => number): WocFaceAppearance {
  const of = <T>(xs: readonly T[]): T =>
    xs[Math.min(xs.length - 1, Math.floor(rand() * xs.length))];
  const def = WOC_HEAD_TYPES[headTypeOf(a)];
  const skin = of(skinTonesFor(a.race));
  const eye = of(WOC_EYE_COLORS);
  const hair = of(WOC_HAIR_COLORS);
  const browPick = of(WOC_HAIR_COLORS);
  const brow = rand() < 0.75 ? hair : browPick;
  const piercingRoll = rand();
  const piercingPick = of(WOC_PIERCING_IDS.filter((id) => id !== 'none'));
  const beardRoll = rand();
  const beardPick = of(def.slots.beard.filter((x) => x.id !== 'none'));
  const bearded = def.fit === 'male' && beardRoll >= 0.34;
  // off the rails like the KayKit face: up to 60% of the way to either end of
  // each control's range, measured from where the head opens (a race face's own jaw, a
  // human's authored chin), rounded to the hundredth
  const rest = faceOpeningOf(a.race, a.gender).shape;
  const shape = {} as WocHeadShape;
  for (const k of WOC_HEAD_MORPH_KEYS) {
    const r = WOC_HEAD_MORPH_RANGE[k];
    const push = rand() * 1.2 - 0.6;
    const v = push < 0 ? rest[k] + push * (rest[k] - r.min) : rest[k] + push * (r.max - rest[k]);
    shape[k] = Math.round(v * 100) / 100;
  }
  return readFace({
    gender: a.gender,
    bodyScale: a.bodyScale,
    race: a.race,
    skinHue: skin.hue,
    skinSat: skin.sat,
    skinLight: skin.light,
    eyeHue: eye.hue,
    eyeSat: eye.sat,
    eyeLight: eye.light,
    hairHue: hair.hue,
    hairSat: hair.sat,
    hairLight: hair.light,
    browHue: brow.hue,
    browSat: brow.sat,
    browLight: brow.light,
    headHair: of(def.slots.hair).id,
    headBeard: bearded ? beardPick.id : 'none',
    headNose: of(def.slots.nose).id,
    headMouth: of(def.slots.mouth).id,
    headBrows: of(def.slots.brows).id,
    headEars: of(def.slots.ears).id,
    headEyes: of(def.slots.eyes).id,
    headPiercing: piercingRoll < 0.6 ? 'none' : piercingPick,
    headShape: shape,
  });
}

// --- the menu's own state -------------------------------------------------------

export interface WocBuilderMenuState {
  /** the open page (the panel beside the menu shows a category's options, or
   *  the Share page) */
  readonly open: WocBuilderPage;
}

export const INITIAL_MENU: WocBuilderMenuState = { open: 'bodyType' };

export function openCategory(_s: WocBuilderMenuState, page: WocBuilderPage): WocBuilderMenuState {
  return { open: page };
}

/** Roving-focus movement through the menu (arrow keys, Home/End), through the
 *  shared roving helper every tablist and radio group in src/ui uses. */
export function stepCategory(
  cat: WocBuilderCategory,
  key: string,
  list: readonly WocBuilderCategory[] = WOC_BUILDER_CATEGORIES,
): WocBuilderCategory | null {
  const next = rovingTarget(key, list.indexOf(cat), list.length, 'both');
  return next === null ? null : list[next];
}

/** The one radio of a group that sits in the Tab order: the checked one, or
 *  the first when none is (a custom colour checks no swatch). */
export function rovingTabStop(checked: readonly boolean[]): number {
  const i = checked.indexOf(true);
  return i < 0 ? 0 : i;
}

// --- colour conversion for the custom control -------------------------------------

/** #rrggbb to stored HSL (hue 0..360, sat and light 0..1); null on junk. */
export function hexToHsl(hex: string): { hue: number; sat: number; light: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1], 16);
  const r = ((n >> 16) & 0xff) / 255;
  const g = ((n >> 8) & 0xff) / 255;
  const b = (n & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { hue: 0, sat: 0, light };
  const sat = d / (1 - Math.abs(2 * light - 1));
  let hue: number;
  if (max === r) hue = ((g - b) / d) % 6;
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return { hue, sat: Math.min(1, sat), light };
}

/** Stored HSL to #rrggbb (the swatch fill and the custom control's value). */
export function hslToCss(hue: number, sat: number, light: number): string {
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const hp = (((hue % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = light - c / 2;
  const to = (v: number) =>
    Math.round(Math.max(0, Math.min(1, v + m)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}
