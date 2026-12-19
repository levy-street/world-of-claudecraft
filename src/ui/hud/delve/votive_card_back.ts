// The back of a Votive card: what a face-down card shows until it turns (the
// Colour Climb, votive_picker_controller.ts). It is the Nythraxis seal: the
// raid's violet Grave Flame inside a binding sigil, under a crown of thorns
// for Thornpeak, with the boss's name engraved below.
//
// The art is drawn to fit any card size. The frame lines are inset shadows on
// .dv-back (hud.css), the four bone corners are pinned to the card's corners,
// and the seal itself keeps its proportions in the middle. Every colour comes
// from hud.css classes over the --color-votive-back-* tokens, and the rim
// pieces take currentColor, so the climb's colour animation recolours the seal
// together with the border.

import { mobDisplayName } from '../../entity_display_core';
import { esc } from '../../esc';

const NYTHRAXIS_MOB_ID = 'nythraxis_scourge_of_thornpeak';

/** A longer epithet than this is squeezed to the seal's width. */
const TITLE_FIT_CHARS = 22;

const CORNER_ART =
  '<path class="vb-bone-line" d="M13 62V22Q13 13 22 13H62"/>' +
  '<path class="vb-bone" d="M13 30L5 26L13 36ZM13 46L6 44L13 52ZM30 13L26 5L36 13ZM46 13L44 6L52 13Z"/>' +
  '<path class="vb-rim-fill" d="M22 17L27 22L22 27L17 22Z"/>';

/** One bone corner, mirrored into place from the card corner at (x, y). */
function corner(x: string, y: string, sx: number, sy: number): string {
  return (
    `<svg x="${x}" y="${y}" width="40" height="40" viewBox="0 0 62 62" overflow="visible">` +
    `<g transform="scale(${sx} ${sy})">${CORNER_ART}</g></svg>`
  );
}

const FLAME_PATH =
  'M125 150C131 159 137 163 137 172C137 180 131.5 185 125 185C118.5 185 113 180 113 172' +
  'C113 166 118 163 119 157C121 162 122.5 163 123.5 160.5C124.2 157 124 153 125 150Z';

const SEAL_ART =
  '<path class="vb-line" d="M80 46H170M80 252H170"/>' +
  '<path class="vb-rim-fill" d="M125 40L131 46L125 52L119 46ZM125 246L131 252L125 258L119 252Z"/>' +
  '<circle class="vb-bone" cx="90" cy="252" r="1.6"/><circle class="vb-bone" cx="160" cy="252" r="1.6"/>' +
  '<path class="vb-crown" d="M95 102L99 86L105 98L112 78L118 96L125 66L132 96L138 78L145 98L151 86L155 102Q125 110 95 102Z"/>' +
  '<circle class="vb-gem" cx="125" cy="94" r="2.6"/>' +
  '<circle class="vb-ring" cx="125" cy="170" r="62"/>' +
  '<circle class="vb-ticks" cx="125" cy="170" r="58.5"/>' +
  '<circle class="vb-ring-in" cx="125" cy="170" r="55"/>' +
  '<path class="vb-star" d="M125 120L132.5 157L168.3 145L140 170L168.3 195L132.5 183L125 220L117.5 183L81.7 195L110 170L81.7 145L117.5 157Z"/>' +
  '<circle class="vb-hub" cx="125" cy="170" r="16"/>' +
  `<path class="vb-flame" d="${FLAME_PATH}"/>` +
  `<path class="vb-tongue" transform="translate(125 185) scale(.6) translate(-125 -185)" d="${FLAME_PATH}"/>` +
  '<ellipse class="vb-core" cx="125" cy="175" rx="4.5" ry="6.5"/>';

const VEINS =
  'M88 196L66 220L58 258L36 286L30 318M58 258L44 262M162 144L188 118L194 86L218 60M194 86L212 90' +
  'M86 140L58 124L44 92L26 76M164 198L190 226L196 266L222 292';

/** "Nythraxis, Scourge of Thornpeak" as the engraved name and the epithet under it. */
function engraving(): { name: string; title: string } {
  const full = mobDisplayName(NYTHRAXIS_MOB_ID);
  const comma = full.indexOf(',');
  if (comma < 0) return { name: full, title: '' };
  return { name: full.slice(0, comma).trim(), title: full.slice(comma + 1).trim() };
}

/** The card back's markup, decorative only (the card keeps its own aria-label). */
export function votiveCardBackHtml(): string {
  const { name, title } = engraving();
  const fit =
    title.length > TITLE_FIT_CHARS ? ' textLength="146" lengthAdjust="spacingAndGlyphs"' : '';
  const titleText = title
    ? `<text class="vb-title" x="125" y="302" text-anchor="middle"${fit}>${esc(title.toLocaleUpperCase())}</text>`
    : '';
  return (
    '<span class="dv-back" aria-hidden="true">' +
    '<svg class="vb-art" width="100%" height="100%" focusable="false">' +
    '<svg width="100%" height="100%" viewBox="0 0 250 350" preserveAspectRatio="none">' +
    `<path class="vb-vein" vector-effect="non-scaling-stroke" d="${VEINS}"/></svg>` +
    corner('0', '0', 1, 1) +
    corner('100%', '0', -1, 1) +
    corner('0', '100%', 1, -1) +
    corner('100%', '100%', -1, -1) +
    '<svg x="6%" y="5%" width="88%" height="90%" viewBox="50 34 150 276" overflow="visible">' +
    SEAL_ART +
    `<text class="vb-name" x="125" y="285" text-anchor="middle">${esc(name.toLocaleUpperCase())}</text>` +
    titleText +
    '</svg></svg></span>'
  );
}
