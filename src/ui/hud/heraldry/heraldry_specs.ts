// What the one heraldry window needs to know about each design it edits: the
// Dawn Battle Standard's banner and the Rift Feather Glider's canopy. A spec
// bundles a design's codec, its view-core (sections, randomize, default), its
// painters (preview, option tiles) and the IWorld call that applies it, so the
// window controller (heraldry_window_controller.ts) never names either item.
//
// Designs travel through the controller as plain records of table indices
// (both StandardDesign and GliderDesign are), and each spec narrows them back
// at its own boundary. A new heraldry is a new spec here, never a branch in
// the controller.

import {
  decodeGliderDesign,
  encodeGliderDesign,
  type GliderDesign,
} from '../../../sim/glider_heraldry';
import {
  decodeStandardDesign,
  encodeStandardDesign,
  type StandardDesign,
} from '../../../sim/standard_heraldry';
import type { IWorld } from '../../../world_api';
import {
  type GliderTileKind,
  paintGliderPreview,
  paintGliderTile,
} from '../../glider_heraldry_canvas';
import type { TranslationKey } from '../../i18n';
import { paintHeraldryTile, paintStandardPreview } from '../../standard_heraldry_canvas';
import {
  buildGliderSections,
  defaultGliderHeraldry,
  randomGliderHeraldry,
} from './glider_heraldry_view';
import {
  buildHeraldrySections,
  defaultHeraldry,
  type HeraldryTileKind,
  randomHeraldry,
} from './standard_heraldry_view';

/** A design as the controller holds it: opaque (one table index per field,
 *  which only the spec that made it reads). */
export type HeraldryDraft = object;

export type HeraldryWorld = Pick<IWorld, 'setStandardDesign' | 'setGliderDesign'>;

export interface HeraldryWindowSection {
  readonly field: string;
  readonly titleKey: TranslationKey;
  readonly tile: string;
  readonly options: readonly { readonly id: string; readonly labelKey: TranslationKey }[];
  readonly selected: number;
}

export interface HeraldryWindowSpec {
  /** Stable id (the window root carries it as data-heraldry). */
  readonly id: 'standard' | 'glider';
  readonly titleKey: TranslationKey;
  readonly subtitleKey: TranslationKey;
  readonly previewLabelKey: TranslationKey;
  /** The draft for a packed design, or the default when it does not decode. */
  draftFor(packed: unknown): HeraldryDraft;
  defaults(): HeraldryDraft;
  encode(draft: HeraldryDraft): number;
  sections(draft: HeraldryDraft): readonly HeraldryWindowSection[];
  random(next: () => number): HeraldryDraft;
  paintPreview(ctx: CanvasRenderingContext2D, draft: HeraldryDraft, w: number, h: number): void;
  paintTile(
    ctx: CanvasRenderingContext2D,
    tile: string,
    option: number,
    draft: HeraldryDraft,
    px: number,
  ): void;
  apply(world: HeraldryWorld, packed: number): void;
}

const asStandard = (d: HeraldryDraft): StandardDesign => d as StandardDesign;
const asGlider = (d: HeraldryDraft): GliderDesign => d as GliderDesign;

export const STANDARD_HERALDRY_SPEC: HeraldryWindowSpec = {
  id: 'standard',
  titleKey: 'hudChrome.standardHeraldry.title',
  subtitleKey: 'hudChrome.standardHeraldry.subtitle',
  previewLabelKey: 'hudChrome.standardHeraldry.previewLabel',
  draftFor: (packed) => decodeStandardDesign(packed) ?? defaultHeraldry(),
  defaults: defaultHeraldry,
  encode: (d) => encodeStandardDesign(asStandard(d)),
  sections: (d) => buildHeraldrySections(asStandard(d)),
  random: randomHeraldry,
  paintPreview: (ctx, d, w, h) => paintStandardPreview(ctx, asStandard(d), w, h),
  paintTile: (ctx, tile, option, d, px) =>
    paintHeraldryTile(ctx, tile as HeraldryTileKind, option, asStandard(d), px),
  apply: (world, packed) => world.setStandardDesign(packed),
};

export const GLIDER_HERALDRY_SPEC: HeraldryWindowSpec = {
  id: 'glider',
  titleKey: 'hudChrome.gliderHeraldry.title',
  subtitleKey: 'hudChrome.gliderHeraldry.subtitle',
  previewLabelKey: 'hudChrome.gliderHeraldry.previewLabel',
  draftFor: (packed) => decodeGliderDesign(packed) ?? defaultGliderHeraldry(),
  defaults: defaultGliderHeraldry,
  encode: (d) => encodeGliderDesign(asGlider(d)),
  sections: (d) => buildGliderSections(asGlider(d)),
  random: randomGliderHeraldry,
  paintPreview: (ctx, d, w, h) => paintGliderPreview(ctx, asGlider(d), w, h),
  paintTile: (ctx, tile, option, d, px) =>
    paintGliderTile(ctx, tile as GliderTileKind, option, asGlider(d), px),
  apply: (world, packed) => world.setGliderDesign(packed),
};
