// Rift Feather Glider canopy heraldry: the ONE canopy painter. The 3D glider
// (src/render/rift_glider.ts) textures its canopy through it and the glider's
// heraldry window paints its live preview and option tiles through it, so the
// canopy a player designs is exactly the canopy the world shows.
//
// The heraldry itself (field, division, emblem, keyline) is the standard's
// cloth painter (standard_heraldry_canvas.ts paintHeraldryCloth), cut to a
// glider silhouette: never a second copy of an emblem or a division here.
// This module only adds what makes a cloth read as a canopy (the ribs) and
// the frame.
//
// Draws only on a 2D context its caller hands it: no document, no window, no
// clock, no randomness. Coordinates: the canopy fills a `w` x `h` pixel box
// at the context origin in normalized canopy space (x 0 = left wingtip,
// y 0 = nose), with the same aspect the world canopy has.

import { GLIDER_FRAMES, GLIDER_SHAPES, type GliderShapeDef } from '../sim/content/glider_heraldry';
import { STANDARD_EMBLEMS } from '../sim/content/standard_heraldry';
import type { GliderDesign } from '../sim/glider_heraldry';
import {
  clothPixelSize,
  fillStroke,
  keylineCss,
  paintEmblem,
  paintHeraldryCloth,
  tincture,
  tinctureCss,
} from './standard_heraldry_canvas';

type Ctx = CanvasRenderingContext2D;

export type GliderTileKind = 'shape' | 'tincture' | 'pattern' | 'emblem' | 'frame';

export function gliderShapeOf(design: Pick<GliderDesign, 'shape'>): GliderShapeDef {
  return GLIDER_SHAPES[design.shape] ?? GLIDER_SHAPES[0];
}

export function gliderFrameHex(design: Pick<GliderDesign, 'frame'>): number {
  return (GLIDER_FRAMES[design.frame] ?? GLIDER_FRAMES[0]).hex;
}

/** Where the canopy's ribs end on the trailing side, as x in canopy space:
 *  they fan from the nose, so the cloth reads as stretched over spars. */
export const GLIDER_RIB_TIPS: readonly number[] = [0.12, 0.3, 0.7, 0.88];

/** Paint a whole canopy: the shared heraldic cloth (no flag fold: a canopy is
 *  symmetric), then faint ribs fanning from the nose, clipped to the outline. */
export function paintGliderCanopy(ctx: Ctx, design: GliderDesign, w: number, h: number): void {
  const shape = gliderShapeOf(design);
  paintHeraldryCloth(ctx, shape, design, w, h, false);
  ctx.save();
  ctx.beginPath();
  shape.outline.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x * w, y * h);
    else ctx.lineTo(x * w, y * h);
  });
  ctx.closePath();
  ctx.clip();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = keylineCss(tincture(design.field));
  ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.018);
  const [noseX, noseY] = shape.outline[0];
  ctx.beginPath();
  for (const tip of GLIDER_RIB_TIPS) {
    ctx.moveTo(noseX * w, noseY * h);
    ctx.lineTo(tip * w, h);
  }
  ctx.stroke();
  ctx.restore();
}

/** The frame glyph (a control A-frame under a keel), centered on (cx, cy) in
 *  a `size` px box, in the frame's color. */
export function paintGliderFrameGlyph(
  ctx: Ctx,
  hex: number,
  cx: number,
  cy: number,
  size: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 100, size / 100);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const strokeBar = (width: number, color: string): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(-44, -30); // the crossbar
    ctx.lineTo(44, -30);
    ctx.moveTo(0, -44); // the keel stub
    ctx.lineTo(0, -30);
    ctx.lineTo(-26, 34); // the A-frame down to the control bar
    ctx.lineTo(26, 34);
    ctx.closePath();
    ctx.stroke();
  };
  strokeBar(13, keylineCss(hex));
  strokeBar(7, tinctureCss(hex));
  ctx.fillStyle = tinctureCss(hex);
  ctx.strokeStyle = keylineCss(hex);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -30, 7, 0, Math.PI * 2);
  fillStroke(ctx);
  ctx.restore();
}

/** The canopy with its spars drawn over it (keel nose to tail, crossbar at
 *  the widest point), fit centered inside a `w` x `h` box. */
function paintFramedCanopy(ctx: Ctx, design: GliderDesign, boxW: number, boxH: number): void {
  const shape = gliderShapeOf(design);
  const fit = clothPixelSize(shape, Math.min(boxW, (boxH * shape.w) / shape.h));
  const ox = Math.round((boxW - fit.w) / 2);
  const oy = Math.round((boxH - fit.h) / 2);
  ctx.save();
  ctx.translate(ox, oy);
  paintGliderCanopy(ctx, design, fit.w, fit.h);
  const hex = gliderFrameHex(design);
  const spar = Math.max(2, fit.h * 0.035);
  const barY = fit.h * 0.42;
  for (const [width, color] of [
    [spar * 1.8, keylineCss(hex)],
    [spar, tinctureCss(hex)],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fit.w / 2, fit.h * 0.02);
    ctx.lineTo(fit.w / 2, fit.h * 0.9);
    ctx.moveTo(fit.w * 0.08, barY);
    ctx.lineTo(fit.w * 0.92, barY);
    ctx.stroke();
  }
  ctx.restore();
}

/** One option tile for the glider window: `option` of the section's table,
 *  previewed against the current `draft`. Clears the `px` square first. */
export function paintGliderTile(
  ctx: Ctx,
  kind: GliderTileKind,
  option: number,
  draft: GliderDesign,
  px: number,
): void {
  ctx.clearRect(0, 0, px, px);
  const inset = px * 0.08;
  if (kind === 'tincture') {
    const hex = tincture(option);
    ctx.fillStyle = tinctureCss(hex);
    ctx.strokeStyle = keylineCss(hex);
    ctx.lineWidth = px * 0.06;
    ctx.beginPath();
    ctx.arc(px / 2, px / 2, px / 2 - inset, 0, Math.PI * 2);
    fillStroke(ctx);
    return;
  }
  if (kind === 'emblem') {
    ctx.fillStyle = tinctureCss(tincture(draft.field));
    ctx.fillRect(inset, inset, px - inset * 2, px - inset * 2);
    const id = STANDARD_EMBLEMS[option] ?? 'none';
    paintEmblem(ctx, id, px / 2, px / 2, px * 0.66, tincture(draft.emblemColor));
    return;
  }
  if (kind === 'frame') {
    const hex = (GLIDER_FRAMES[option] ?? GLIDER_FRAMES[0]).hex;
    paintGliderFrameGlyph(ctx, hex, px / 2, px / 2, px * 0.8);
    return;
  }
  const design: GliderDesign =
    kind === 'shape' ? { ...draft, shape: option } : { ...draft, pattern: option, emblem: 0 };
  const size = clothPixelSize(gliderShapeOf(design), px - inset * 2);
  ctx.save();
  ctx.translate(Math.round((px - size.w) / 2), Math.round((px - size.h) / 2));
  paintGliderCanopy(ctx, design, size.w, size.h);
  ctx.restore();
}

/** How flat the preview draws the canopy: the window shows the glider the way
 *  the chase camera does, from behind and above, so the top-down canopy is
 *  foreshortened along its chord. */
const PREVIEW_TILT = 0.62;

/** The whole glider for the window's preview, as the chase camera sees it:
 *  the canopy and its spars foreshortened at the top, and the control A-frame
 *  hanging below to the bar the glider is held by. Clears the canvas first. */
export function paintGliderPreview(ctx: Ctx, design: GliderDesign, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  const margin = Math.round(w * 0.04);
  const boxW = w - margin * 2;
  const shape = gliderShapeOf(design);
  const canopyH = (boxW * shape.h) / shape.w;
  const top = h * 0.08;
  // The A-frame first, so the canopy overlaps the strut tops.
  const hex = gliderFrameHex(design);
  const keelY = top + canopyH * PREVIEW_TILT * 0.42;
  const barY = h * 0.72;
  const halfBar = w * 0.2;
  for (const [width, color] of [
    [w * 0.03, keylineCss(hex)],
    [w * 0.016, tinctureCss(hex)],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w / 2, keelY);
    ctx.lineTo(w / 2 - halfBar, barY);
    ctx.lineTo(w / 2 + halfBar, barY);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(margin, top);
  ctx.scale(1, PREVIEW_TILT);
  paintFramedCanopy(ctx, design, boxW, canopyH);
  ctx.restore();
}
