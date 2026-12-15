// Banner Heraldry window: the pure view-core. Maps a draft design to the
// window's sections (one radio group per design field), each option's
// accessible label key, and the selected index. DOM-free and deterministic:
// randomizing takes an injected [0,1) source so the controller owns the
// browser RNG and a test can pin the result.
//
// Every label is a literal catalog key (never a template string), so the i18n
// scan sees each one and a renamed id fails tsc here instead of rendering a
// raw key.

import {
  STANDARD_EMBLEMS,
  STANDARD_FINIALS,
  STANDARD_PATTERNS,
  STANDARD_SHAPES,
  STANDARD_TINCTURES,
} from '../../../sim/content/standard_heraldry';
import { DEFAULT_STANDARD_DESIGN, type StandardDesign } from '../../../sim/standard_heraldry';
import type { TranslationKey } from '../../i18n';

export type HeraldryField = keyof StandardDesign;

/** What each option tile previews: a whole cloth in that shape, a color
 *  swatch, a division over the current field, an emblem over the current
 *  field, or a finial glyph. */
export type HeraldryTileKind = 'shape' | 'tincture' | 'pattern' | 'emblem' | 'finial';

export interface HeraldrySectionView {
  readonly field: HeraldryField;
  readonly titleKey: TranslationKey;
  readonly tile: HeraldryTileKind;
  readonly options: readonly { readonly id: string; readonly labelKey: TranslationKey }[];
  readonly selected: number;
}

const SHAPE_KEYS: Readonly<Record<string, TranslationKey>> = {
  swallowtail: 'hudChrome.standardHeraldry.shapes.swallowtail',
  banner: 'hudChrome.standardHeraldry.shapes.banner',
  pennon: 'hudChrome.standardHeraldry.shapes.pennon',
  gonfalon: 'hudChrome.standardHeraldry.shapes.gonfalon',
  shield: 'hudChrome.standardHeraldry.shapes.shield',
  flame: 'hudChrome.standardHeraldry.shapes.flame',
};

const TINCTURE_KEYS: Readonly<Record<string, TranslationKey>> = {
  gold: 'hudChrome.standardHeraldry.tinctures.gold',
  silver: 'hudChrome.standardHeraldry.tinctures.silver',
  crimson: 'hudChrome.standardHeraldry.tinctures.crimson',
  azure: 'hudChrome.standardHeraldry.tinctures.azure',
  verdant: 'hudChrome.standardHeraldry.tinctures.verdant',
  sable: 'hudChrome.standardHeraldry.tinctures.sable',
  violet: 'hudChrome.standardHeraldry.tinctures.violet',
  ember: 'hudChrome.standardHeraldry.tinctures.ember',
  tidewater: 'hudChrome.standardHeraldry.tinctures.tidewater',
  rose: 'hudChrome.standardHeraldry.tinctures.rose',
  bronze: 'hudChrome.standardHeraldry.tinctures.bronze',
  frost: 'hudChrome.standardHeraldry.tinctures.frost',
};

const PATTERN_KEYS: Readonly<Record<string, TranslationKey>> = {
  plain: 'hudChrome.standardHeraldry.patterns.plain',
  perPale: 'hudChrome.standardHeraldry.patterns.perPale',
  perFess: 'hudChrome.standardHeraldry.patterns.perFess',
  quarterly: 'hudChrome.standardHeraldry.patterns.quarterly',
  perBend: 'hudChrome.standardHeraldry.patterns.perBend',
  chevron: 'hudChrome.standardHeraldry.patterns.chevron',
  saltire: 'hudChrome.standardHeraldry.patterns.saltire',
  cross: 'hudChrome.standardHeraldry.patterns.cross',
  pale: 'hudChrome.standardHeraldry.patterns.pale',
  bordure: 'hudChrome.standardHeraldry.patterns.bordure',
  chequy: 'hudChrome.standardHeraldry.patterns.chequy',
  sunburst: 'hudChrome.standardHeraldry.patterns.sunburst',
};

const EMBLEM_KEYS: Readonly<Record<string, TranslationKey>> = {
  none: 'hudChrome.standardHeraldry.emblems.none',
  sun: 'hudChrome.standardHeraldry.emblems.sun',
  moon: 'hudChrome.standardHeraldry.emblems.moon',
  star: 'hudChrome.standardHeraldry.emblems.star',
  crown: 'hudChrome.standardHeraldry.emblems.crown',
  swords: 'hudChrome.standardHeraldry.emblems.swords',
  tower: 'hudChrome.standardHeraldry.emblems.tower',
  skull: 'hudChrome.standardHeraldry.emblems.skull',
  tree: 'hudChrome.standardHeraldry.emblems.tree',
  flame: 'hudChrome.standardHeraldry.emblems.flame',
  rose: 'hudChrome.standardHeraldry.emblems.rose',
  anchor: 'hudChrome.standardHeraldry.emblems.anchor',
  eye: 'hudChrome.standardHeraldry.emblems.eye',
  hammer: 'hudChrome.standardHeraldry.emblems.hammer',
  wings: 'hudChrome.standardHeraldry.emblems.wings',
  antlers: 'hudChrome.standardHeraldry.emblems.antlers',
};

const FINIAL_KEYS: Readonly<Record<string, TranslationKey>> = {
  spear: 'hudChrome.standardHeraldry.finials.spear',
  sunDisc: 'hudChrome.standardHeraldry.finials.sunDisc',
  crescent: 'hudChrome.standardHeraldry.finials.crescent',
  orb: 'hudChrome.standardHeraldry.finials.orb',
};

function options(
  ids: readonly string[],
  keys: Readonly<Record<string, TranslationKey>>,
): HeraldrySectionView['options'] {
  return ids.map((id) => ({ id, labelKey: keys[id] }));
}

/** The option lists every heraldry draws its colors, divisions and emblems
 *  from (the glider canopy reuses them: one tincture, one name). */
export const HERALDRY_TINCTURE_OPTIONS = options(
  STANDARD_TINCTURES.map((t) => t.id),
  TINCTURE_KEYS,
);
export const HERALDRY_PATTERN_OPTIONS = options(STANDARD_PATTERNS, PATTERN_KEYS);
export const HERALDRY_EMBLEM_OPTIONS = options(STANDARD_EMBLEMS, EMBLEM_KEYS);

/** An emblem color for a random design: drawn (with a bounded retry) until it
 *  differs from `field`, so a random design never paints its emblem
 *  invisible. `pick(n)` returns an index below n. */
export function contrastingTincture(field: number, pick: (n: number) => number): number {
  let emblemColor = pick(STANDARD_TINCTURES.length);
  for (let i = 0; i < 4 && emblemColor === field; i++) {
    emblemColor = pick(STANDARD_TINCTURES.length);
  }
  return emblemColor === field ? (field + 1) % STANDARD_TINCTURES.length : emblemColor;
}

/** The window's sections in display order, for `design`. */
export function buildHeraldrySections(design: StandardDesign): readonly HeraldrySectionView[] {
  return [
    {
      field: 'shape',
      titleKey: 'hudChrome.standardHeraldry.sections.shape',
      tile: 'shape',
      options: options(
        STANDARD_SHAPES.map((s) => s.id),
        SHAPE_KEYS,
      ),
      selected: design.shape,
    },
    {
      field: 'field',
      titleKey: 'hudChrome.standardHeraldry.sections.field',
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
      field: 'finial',
      titleKey: 'hudChrome.standardHeraldry.sections.finial',
      tile: 'finial',
      options: options(STANDARD_FINIALS, FINIAL_KEYS),
      selected: design.finial,
    },
  ];
}

/** A copy of `design` with one field changed. */
export function withHeraldryField(
  design: StandardDesign,
  field: HeraldryField,
  index: number,
): StandardDesign {
  return { ...design, [field]: index };
}

/** A random design from an injected [0,1) source. The emblem color is drawn
 *  until it differs from the field (with a bounded retry), so a random banner
 *  never paints its emblem invisible; the accent may match the field (that is
 *  just a plain division). */
export function randomHeraldry(next: () => number): StandardDesign {
  const pick = (n: number): number => Math.min(n - 1, Math.floor(next() * n));
  const field = pick(STANDARD_TINCTURES.length);
  const emblemColor = contrastingTincture(field, pick);
  return {
    shape: pick(STANDARD_SHAPES.length),
    field,
    accent: pick(STANDARD_TINCTURES.length),
    pattern: pick(STANDARD_PATTERNS.length),
    // Never 'none' from Randomize: the button should produce a full banner.
    emblem: 1 + pick(STANDARD_EMBLEMS.length - 1),
    emblemColor,
    finial: pick(STANDARD_FINIALS.length),
  };
}

export function defaultHeraldry(): StandardDesign {
  return { ...DEFAULT_STANDARD_DESIGN };
}
