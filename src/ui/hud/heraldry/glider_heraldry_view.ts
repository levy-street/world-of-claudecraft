// Glider Canopy window: the pure view-core (the standard_heraldry_view.ts
// shape). Maps a draft canopy to the window's sections (one radio group per
// design field), each option's accessible label key, and the selected index.
// DOM-free and deterministic: randomizing takes an injected [0,1) source.
//
// The colors, divisions and emblems are the standard's own tables, so their
// option labels are the standard's catalog keys (one tincture, one name).
// Every label is a literal catalog key, never a template string.

import { GLIDER_FRAMES, GLIDER_SHAPES } from '../../../sim/content/glider_heraldry';
import {
  STANDARD_EMBLEMS,
  STANDARD_PATTERNS,
  STANDARD_TINCTURES,
} from '../../../sim/content/standard_heraldry';
import { DEFAULT_GLIDER_DESIGN, type GliderDesign } from '../../../sim/glider_heraldry';
import type { GliderTileKind } from '../../glider_heraldry_canvas';
import type { TranslationKey } from '../../i18n';
import {
  contrastingTincture,
  HERALDRY_EMBLEM_OPTIONS,
  HERALDRY_PATTERN_OPTIONS,
  HERALDRY_TINCTURE_OPTIONS,
} from './standard_heraldry_view';

export type GliderHeraldryField = keyof GliderDesign;

export interface GliderHeraldrySectionView {
  readonly field: GliderHeraldryField;
  readonly titleKey: TranslationKey;
  readonly tile: GliderTileKind;
  readonly options: readonly { readonly id: string; readonly labelKey: TranslationKey }[];
  readonly selected: number;
}

const SHAPE_KEYS: Readonly<Record<string, TranslationKey>> = {
  delta: 'hudChrome.gliderHeraldry.shapes.delta',
  diamond: 'hudChrome.gliderHeraldry.shapes.diamond',
  swallowtail: 'hudChrome.gliderHeraldry.shapes.swallowtail',
  batwing: 'hudChrome.gliderHeraldry.shapes.batwing',
  featherwing: 'hudChrome.gliderHeraldry.shapes.featherwing',
  crescent: 'hudChrome.gliderHeraldry.shapes.crescent',
};

const FRAME_KEYS: Readonly<Record<string, TranslationKey>> = {
  wood: 'hudChrome.gliderHeraldry.frames.wood',
  brass: 'hudChrome.gliderHeraldry.frames.brass',
  silver: 'hudChrome.gliderHeraldry.frames.silver',
  ebony: 'hudChrome.gliderHeraldry.frames.ebony',
  bone: 'hudChrome.gliderHeraldry.frames.bone',
};

const SHAPE_OPTIONS = GLIDER_SHAPES.map((s) => ({ id: s.id, labelKey: SHAPE_KEYS[s.id] }));
const FRAME_OPTIONS = GLIDER_FRAMES.map((f) => ({ id: f.id, labelKey: FRAME_KEYS[f.id] }));

/** The window's sections in display order, for `design`. */
export function buildGliderSections(design: GliderDesign): readonly GliderHeraldrySectionView[] {
  return [
    {
      field: 'shape',
      titleKey: 'hudChrome.gliderHeraldry.sections.shape',
      tile: 'shape',
      options: SHAPE_OPTIONS,
      selected: design.shape,
    },
    {
      field: 'field',
      titleKey: 'hudChrome.gliderHeraldry.sections.field',
      tile: 'tincture',
      options: HERALDRY_TINCTURE_OPTIONS,
      selected: design.field,
    },
    {
      field: 'pattern',
      titleKey: 'hudChrome.standardHeraldry.sections.pattern',
      tile: 'pattern',
      options: HERALDRY_PATTERN_OPTIONS,
      selected: design.pattern,
    },
    {
      field: 'accent',
      titleKey: 'hudChrome.standardHeraldry.sections.accent',
      tile: 'tincture',
      options: HERALDRY_TINCTURE_OPTIONS,
      selected: design.accent,
    },
    {
      field: 'emblem',
      titleKey: 'hudChrome.standardHeraldry.sections.emblem',
      tile: 'emblem',
      options: HERALDRY_EMBLEM_OPTIONS,
      selected: design.emblem,
    },
    {
      field: 'emblemColor',
      titleKey: 'hudChrome.standardHeraldry.sections.emblemColor',
      tile: 'tincture',
      options: HERALDRY_TINCTURE_OPTIONS,
      selected: design.emblemColor,
    },
    {
      field: 'frame',
      titleKey: 'hudChrome.gliderHeraldry.sections.frame',
      tile: 'frame',
      options: FRAME_OPTIONS,
      selected: design.frame,
    },
  ];
}

/** A random canopy from an injected [0,1) source. As with the standard, the
 *  emblem color always differs from the field, and Randomize never picks a
 *  bare canopy. */
export function randomGliderHeraldry(next: () => number): GliderDesign {
  const pick = (n: number): number => Math.min(n - 1, Math.floor(next() * n));
  const field = pick(STANDARD_TINCTURES.length);
  const emblemColor = contrastingTincture(field, pick);
  return {
    shape: pick(GLIDER_SHAPES.length),
    field,
    accent: pick(STANDARD_TINCTURES.length),
    pattern: pick(STANDARD_PATTERNS.length),
    emblem: 1 + pick(STANDARD_EMBLEMS.length - 1),
    emblemColor,
    frame: pick(GLIDER_FRAMES.length),
  };
}

export function defaultGliderHeraldry(): GliderDesign {
  return { ...DEFAULT_GLIDER_DESIGN };
}
