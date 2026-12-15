// Dawn Battle Standard heraldry: the ONE cloth painter. The 3D standard
// (src/render/dawn_standard.ts) paints its cloth texture through it and the
// Banner Heraldry window paints its live preview and option tiles through it,
// so the banner a player designs is exactly the banner the world shows.
//
// Draws only on a 2D context its caller hands it: no document, no window, no
// clock, no randomness. Colors are the content table's tinctures
// (src/sim/content/standard_heraldry.ts), never literals here; every shade is
// derived from a tincture so a same-color pairing still reads (each emblem and
// division gets a darker keyline).
//
// Coordinates: the cloth fills a `w` x `h` pixel box at the context origin,
// laid out in normalized cloth space (x 0 = hoist, y 0 = top) with the same
// aspect the world cloth has, so nothing here stretches.

import {
  STANDARD_EMBLEMS,
  STANDARD_FINIALS,
  STANDARD_PATTERNS,
  STANDARD_SHAPES,
  STANDARD_TINCTURES,
  type StandardShapeDef,
} from '../sim/content/standard_heraldry';
import type { StandardDesign } from '../sim/standard_heraldry';

type Ctx = CanvasRenderingContext2D;

/** CSS color for a tincture hex, optionally scaled toward black (f < 1) or
 *  white (f > 1). Built at runtime from the table, never a literal. */
export function tinctureCss(hex: number, f = 1): string {
  const channel = (shift: number): number => {
    const c = (hex >> shift) & 0xff;
    const v = f <= 1 ? c * f : c + (255 - c) * (f - 1);
    return Math.max(0, Math.min(255, Math.round(v)));
  };
  return `rgb(${channel(16)} ${channel(8)} ${channel(0)})`;
}

/** A keyline shade for `hex`: darker for a light tincture, lighter for a dark
 *  one, so the outline always separates from the fill. */
export function keylineCss(hex: number): string {
  const lum = 0.2126 * ((hex >> 16) & 0xff) + 0.7152 * ((hex >> 8) & 0xff) + 0.0722 * (hex & 0xff);
  return lum < 64 ? tinctureCss(hex, 1.55) : tinctureCss(hex, 0.42);
}

/** A tincture's hex by table index (the first tincture for a stale index). */
export function tincture(index: number): number {
  return (STANDARD_TINCTURES[index] ?? STANDARD_TINCTURES[0]).hex;
}

function shapeOf(design: Pick<StandardDesign, 'shape'>): StandardShapeDef {
  return STANDARD_SHAPES[design.shape] ?? STANDARD_SHAPES[0];
}

/** Pixel size for a cloth of `shape` whose longer side is `longSide` px. */
export function clothPixelSize(
  shape: Pick<StandardShapeDef, 'w' | 'h'>,
  longSide: number,
): { w: number; h: number } {
  const scale = longSide / Math.max(shape.w, shape.h);
  return { w: Math.round(shape.w * scale), h: Math.round(shape.h * scale) };
}

function tracePolygon(ctx: Ctx, pts: readonly (readonly [number, number])[], w: number, h: number) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x * w, y * h);
    else ctx.lineTo(x * w, y * h);
  });
  ctx.closePath();
}

/** What every heraldic cloth is cut to: a silhouette and an emblem spot, in
 *  normalized cloth space. A standard's flag and a glider's canopy are both. */
export type HeraldryClothShape = Pick<StandardShapeDef, 'outline' | 'emblem'>;

/** The design fields every heraldic cloth shares (indices into the standard's
 *  tincture, division and emblem tables). */
export type HeraldryClothColors = Pick<
  StandardDesign,
  'field' | 'accent' | 'pattern' | 'emblem' | 'emblemColor'
>;

/**
 * Paint a whole cloth: field, division in the accent tincture, emblem, and a
 * keyline trim, clipped to the shape's silhouette. Everything outside the
 * silhouette is left untouched (transparent on a cleared canvas), which is
 * what the 3D material's alpha test cuts the cloth's outline from.
 */
export function paintStandardCloth(ctx: Ctx, design: StandardDesign, w: number, h: number): void {
  paintHeraldryCloth(ctx, shapeOf(design), design, w, h);
}

/** {@link paintStandardCloth} for any silhouette. `fold` is the soft shading
 *  that darkens toward the fly (x 1): right for a flag flown from its hoist,
 *  wrong for a symmetric glider canopy, which passes false. */
export function paintHeraldryCloth(
  ctx: Ctx,
  shape: HeraldryClothShape,
  design: HeraldryClothColors,
  w: number,
  h: number,
  fold = true,
): void {
  const field = tincture(design.field);
  const accent = tincture(design.accent);
  const [ex, ey] = shape.emblem;
  ctx.save();
  tracePolygon(ctx, shape.outline, w, h);
  ctx.clip();
  ctx.fillStyle = tinctureCss(field);
  ctx.fillRect(0, 0, w, h);
  const pattern = STANDARD_PATTERNS[design.pattern] ?? 'plain';
  paintPattern(ctx, pattern, accent, shape, w, h, ex * w, ey * h);
  if (fold) {
    // A soft fold shading, darker toward the fly, so the flat cloth reads as cloth.
    const shade = ctx.createLinearGradient(0, 0, w, 0);
    shade.addColorStop(0, tinctureCss(0xffffff, 1));
    shade.addColorStop(1, tinctureCss(0x000000, 1));
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  const emblemSize = Math.min(w, h) * 0.56;
  paintEmblem(
    ctx,
    STANDARD_EMBLEMS[design.emblem] ?? 'none',
    ex * w,
    ey * h,
    emblemSize,
    tincture(design.emblemColor),
  );
  // Keyline trim along the silhouette (half of the stroke lands inside the clip).
  tracePolygon(ctx, shape.outline, w, h);
  ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.05);
  ctx.strokeStyle = keylineCss(field);
  ctx.stroke();
  ctx.restore();
}

function paintPattern(
  ctx: Ctx,
  pattern: string,
  accent: number,
  shape: HeraldryClothShape,
  w: number,
  h: number,
  cx: number,
  cy: number,
): void {
  ctx.fillStyle = tinctureCss(accent);
  ctx.strokeStyle = tinctureCss(accent);
  const band = Math.min(w, h) * 0.2;
  switch (pattern) {
    case 'perPale':
      ctx.fillRect(cx, 0, w - cx, h);
      return;
    case 'perFess':
      ctx.fillRect(0, h / 2, w, h / 2);
      return;
    case 'quarterly':
      ctx.fillRect(cx, 0, w - cx, cy);
      ctx.fillRect(0, cy, cx, h - cy);
      return;
    case 'perBend':
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      return;
    case 'chevron':
      ctx.lineWidth = band;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(cx, cy - h * 0.15);
      ctx.lineTo(cx * 2, h);
      ctx.stroke();
      return;
    case 'saltire':
      ctx.lineWidth = band * 0.85;
      ctx.beginPath();
      ctx.moveTo(cx - h, cy - h);
      ctx.lineTo(cx + h, cy + h);
      ctx.moveTo(cx - h, cy + h);
      ctx.lineTo(cx + h, cy - h);
      ctx.stroke();
      return;
    case 'cross':
      ctx.fillRect(cx - band / 2, 0, band, h);
      ctx.fillRect(0, cy - band / 2, w, band);
      return;
    case 'pale':
      ctx.fillRect(cx - band, 0, band * 2, h);
      return;
    case 'bordure':
      // Inset border: a wide stroke of the silhouette itself, clipped inside.
      ctx.lineWidth = band * 0.8;
      tracePolygon(ctx, shape.outline, w, h);
      ctx.stroke();
      return;
    case 'chequy': {
      const cols = 6;
      const cell = w / cols;
      const rows = Math.ceil(h / cell);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((r + c) % 2 === 0) ctx.fillRect(c * cell, r * cell, cell, cell);
        }
      }
      return;
    }
    case 'sunburst': {
      const reach = Math.hypot(w, h);
      const rays = 16;
      for (let i = 0; i < rays; i += 2) {
        const a0 = (i / rays) * Math.PI * 2;
        const a1 = ((i + 1) / rays) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a0) * reach, cy + Math.sin(a0) * reach);
        ctx.lineTo(cx + Math.cos(a1) * reach, cy + Math.sin(a1) * reach);
        ctx.closePath();
        ctx.fill();
      }
      return;
    }
    default:
      return; // 'plain'
  }
}

/**
 * Paint one emblem centered at (cx, cy) inside a `size` px box, filled with
 * `hex` and keylined in a darker shade of it. Every emblem is authored in a
 * 100-unit box centered on the origin. 'none' paints nothing.
 */
export function paintEmblem(
  ctx: Ctx,
  emblem: string,
  cx: number,
  cy: number,
  size: number,
  hex: number,
): void {
  if (emblem === 'none') return;
  const fill = tinctureCss(hex);
  const line = keylineCss(hex);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 100, size / 100);
  ctx.fillStyle = fill;
  ctx.strokeStyle = line;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const draw = EMBLEM_PAINTERS[emblem];
  draw?.(ctx, line);
  ctx.restore();
}

export function fillStroke(ctx: Ctx): void {
  ctx.fill();
  ctx.stroke();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function poly(ctx: Ctx, pts: readonly number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

const EMBLEM_PAINTERS: Readonly<Record<string, (ctx: Ctx, line: string) => void>> = {
  sun: (ctx) => {
    const rays = 12;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2;
      poly(ctx, [
        Math.cos(a - 0.2) * 20,
        Math.sin(a - 0.2) * 20,
        Math.cos(a) * 46,
        Math.sin(a) * 46,
        Math.cos(a + 0.2) * 20,
        Math.sin(a + 0.2) * 20,
      ]);
      fillStroke(ctx);
    }
    circle(ctx, 0, 0, 20);
    fillStroke(ctx);
  },
  moon: (ctx) => {
    // Outer circle (0,0,r38) minus an offset circle (15,0,r33), opening right.
    ctx.beginPath();
    ctx.arc(0, 0, 38, 1.02, Math.PI * 2 - 1.02);
    ctx.arc(15, 0, 33, -1.45, 1.45, true);
    ctx.closePath();
    fillStroke(ctx);
  },
  star: (ctx) => {
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 44 : 18;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(Math.cos(a) * r, Math.sin(a) * r);
    }
    poly(ctx, pts);
    fillStroke(ctx);
  },
  crown: (ctx, line) => {
    poly(ctx, [-38, 26, -40, -16, -20, 4, 0, -30, 20, 4, 40, -16, 38, 26]);
    fillStroke(ctx);
    for (const [x, y] of [
      [-40, -20],
      [0, -36],
      [40, -20],
    ]) {
      circle(ctx, x, y, 6);
      fillStroke(ctx);
    }
    ctx.fillStyle = line;
    ctx.fillRect(-36, 12, 72, 5);
  },
  swords: (ctx) => {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.rotate((dir * Math.PI) / 4);
      poly(ctx, [-8, 26, -8, -38, 0, -50, 8, -38, 8, 26]);
      fillStroke(ctx);
      ctx.beginPath();
      ctx.rect(-22, 24, 44, 9);
      fillStroke(ctx);
      ctx.beginPath();
      ctx.rect(-5, 33, 10, 14);
      fillStroke(ctx);
      ctx.restore();
    }
  },
  tower: (ctx, line) => {
    poly(
      ctx,
      [
        -24, 42, -24, -26, -30, -26, -30, -42, -18, -42, -18, -34, -6, -34, -6, -42, 6, -42, 6, -34,
        18, -34, 18, -42, 30, -42, 30, -26, 24, -26, 24, 42,
      ],
    );
    fillStroke(ctx);
    ctx.fillStyle = line;
    ctx.beginPath();
    ctx.moveTo(-9, 42);
    ctx.lineTo(-9, 22);
    ctx.arc(0, 22, 9, Math.PI, 0);
    ctx.lineTo(9, 42);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-4, -14, 8, 14);
  },
  skull: (ctx, line) => {
    ctx.beginPath();
    ctx.arc(0, -8, 32, Math.PI * 0.8, Math.PI * 2.2);
    ctx.lineTo(16, 30);
    ctx.lineTo(-16, 30);
    ctx.closePath();
    fillStroke(ctx);
    ctx.fillStyle = line;
    circle(ctx, -12, -4, 8);
    ctx.fill();
    circle(ctx, 12, -4, 8);
    ctx.fill();
    poly(ctx, [0, 6, -5, 15, 5, 15]);
    ctx.fill();
    for (const x of [-9, 0, 9]) ctx.fillRect(x - 1.5, 21, 3, 9);
  },
  tree: (ctx) => {
    ctx.beginPath();
    ctx.rect(-6, 8, 12, 36);
    fillStroke(ctx);
    for (const [x, y, r] of [
      [0, -20, 22],
      [-18, -2, 17],
      [18, -2, 17],
      [0, 6, 16],
    ]) {
      circle(ctx, x, y, r);
      fillStroke(ctx);
    }
  },
  flame: (ctx, line) => {
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.bezierCurveTo(-36, 40, -34, 4, -14, -10);
    ctx.bezierCurveTo(-12, 4, -4, 6, -2, 0);
    ctx.bezierCurveTo(-8, -20, 4, -36, 6, -46);
    ctx.bezierCurveTo(26, -26, 40, 0, 30, 24);
    ctx.bezierCurveTo(26, 36, 14, 44, 0, 44);
    fillStroke(ctx);
    ctx.fillStyle = line;
    ctx.beginPath();
    ctx.moveTo(2, 38);
    ctx.bezierCurveTo(-14, 34, -10, 16, 2, 6);
    ctx.bezierCurveTo(14, 18, 16, 32, 2, 38);
    ctx.fill();
  },
  rose: (ctx, line) => {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      circle(ctx, Math.cos(a) * 22, Math.sin(a) * 22, 18);
      fillStroke(ctx);
    }
    circle(ctx, 0, 0, 14);
    fillStroke(ctx);
    ctx.fillStyle = line;
    circle(ctx, 0, 0, 6);
    ctx.fill();
  },
  anchor: (ctx, line) => {
    ctx.strokeStyle = line;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(0, -34, 8, 0, Math.PI * 2);
    ctx.moveTo(0, -26);
    ctx.lineTo(0, 38);
    ctx.moveTo(-20, -14);
    ctx.lineTo(20, -14);
    ctx.moveTo(-34, 14);
    ctx.quadraticCurveTo(-30, 40, 0, 40);
    ctx.quadraticCurveTo(30, 40, 34, 14);
    ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 6;
    ctx.stroke();
  },
  eye: (ctx, line) => {
    ctx.beginPath();
    ctx.moveTo(-44, 0);
    ctx.quadraticCurveTo(0, -40, 44, 0);
    ctx.quadraticCurveTo(0, 40, -44, 0);
    fillStroke(ctx);
    ctx.fillStyle = line;
    circle(ctx, 0, 0, 14);
    ctx.fill();
  },
  hammer: (ctx) => {
    ctx.save();
    ctx.rotate(-Math.PI / 6);
    ctx.beginPath();
    ctx.rect(-5, -16, 10, 60);
    fillStroke(ctx);
    ctx.beginPath();
    ctx.rect(-30, -40, 60, 26);
    fillStroke(ctx);
    ctx.restore();
  },
  wings: (ctx) => {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.beginPath();
      ctx.moveTo(4, -6);
      ctx.bezierCurveTo(16, -36, 36, -40, 46, -34);
      ctx.lineTo(38, -22);
      ctx.lineTo(44, -16);
      ctx.lineTo(34, -6);
      ctx.lineTo(40, 2);
      ctx.lineTo(28, 10);
      ctx.lineTo(32, 18);
      ctx.bezierCurveTo(16, 22, 6, 14, 4, -6);
      ctx.closePath();
      fillStroke(ctx);
      ctx.restore();
    }
  },
  antlers: (ctx, line) => {
    const branch = (): void => {
      ctx.beginPath();
      ctx.moveTo(6, 30);
      ctx.quadraticCurveTo(10, -4, 34, -40);
      ctx.moveTo(12, 8);
      ctx.lineTo(36, -2);
      ctx.moveTo(20, -14);
      ctx.lineTo(18, -38);
      ctx.moveTo(28, -28);
      ctx.lineTo(44, -26);
      ctx.stroke();
    };
    const fill = String(ctx.fillStyle);
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.strokeStyle = line;
      ctx.lineWidth = 11;
      branch();
      ctx.strokeStyle = fill;
      ctx.lineWidth = 6;
      branch();
      ctx.restore();
    }
    circle(ctx, 0, 36, 9);
    ctx.fillStyle = fill;
    ctx.strokeStyle = line;
    fillStroke(ctx);
  },
};

// ---- Window surfaces: option tiles and the whole-standard preview ----------

/** The finial glyph, centered on (cx, cy) in a `size` px box, in gold. */
export function paintFinialGlyph(
  ctx: Ctx,
  finial: string,
  cx: number,
  cy: number,
  size: number,
): void {
  const goldHex = STANDARD_TINCTURES[0].hex;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 100, size / 100);
  ctx.fillStyle = tinctureCss(goldHex);
  ctx.strokeStyle = keylineCss(goldHex);
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  if (finial === 'sunDisc') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      poly(ctx, [
        Math.cos(a - 0.22) * 26,
        Math.sin(a - 0.22) * 26,
        Math.cos(a) * 44,
        Math.sin(a) * 44,
        Math.cos(a + 0.22) * 26,
        Math.sin(a + 0.22) * 26,
      ]);
      fillStroke(ctx);
    }
    circle(ctx, 0, 0, 24);
    fillStroke(ctx);
  } else if (finial === 'crescent') {
    ctx.beginPath();
    // Horns up: the lower rim of a circle minus a smaller circle set above it.
    ctx.arc(0, 0, 38, Math.PI * 0.08, Math.PI * 0.92, false);
    ctx.arc(0, -12, 33, Math.PI * 0.86, Math.PI * 0.14, true);
    ctx.closePath();
    fillStroke(ctx);
  } else if (finial === 'orb') {
    circle(ctx, 0, 0, 30);
    fillStroke(ctx);
  } else {
    poly(ctx, [0, -44, 18, 6, 0, 30, -18, 6]);
    fillStroke(ctx);
  }
  ctx.restore();
}

/** One option tile for the Banner Heraldry window: `option` of the section's
 *  table, previewed against the current `draft` so every tile shows what
 *  picking it would look like. Clears the `px` square first. */
export function paintHeraldryTile(
  ctx: Ctx,
  kind: 'shape' | 'tincture' | 'pattern' | 'emblem' | 'finial',
  option: number,
  draft: StandardDesign,
  px: number,
): void {
  ctx.clearRect(0, 0, px, px);
  const inset = px * 0.1;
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
    const field = tincture(draft.field);
    ctx.fillStyle = tinctureCss(field);
    ctx.fillRect(inset, inset, px - inset * 2, px - inset * 2);
    paintEmblem(
      ctx,
      STANDARD_EMBLEMS[option] ?? 'none',
      px / 2,
      px / 2,
      px * 0.66,
      tincture(draft.emblemColor),
    );
    return;
  }
  if (kind === 'finial') {
    paintFinialGlyph(ctx, STANDARD_FINIALS[option] ?? 'spear', px / 2, px / 2, px * 0.75);
    return;
  }
  const design: StandardDesign =
    kind === 'shape' ? { ...draft, shape: option } : { ...draft, pattern: option, emblem: 0 };
  const size = clothPixelSize(shapeOf(design), px - inset * 2);
  ctx.save();
  ctx.translate(Math.round((px - size.w) / 2), Math.round((px - size.h) / 2));
  paintStandardCloth(ctx, design, size.w, size.h);
  ctx.restore();
}

/** The whole planted standard for the window's preview: pole, cloth (side
 *  flag or crossbar banner), and finial, proportioned like the 3D standard
 *  (src/render/dawn_standard_core.ts). Clears the canvas first. */
export function paintStandardPreview(ctx: Ctx, design: StandardDesign, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  const shape = shapeOf(design);
  // World units: a 5 yd pole plus finial, fit to the canvas height.
  const unit = (h * 0.9) / 5.8;
  const baseY = h * 0.97;
  const topY = baseY - 5 * unit;
  const poleX = shape.mount === 'side' ? w * 0.18 : w / 2;
  const wood = STANDARD_TINCTURES[10]?.hex ?? STANDARD_TINCTURES[0].hex;
  // Plinth and pole.
  ctx.fillStyle = tinctureCss(STANDARD_TINCTURES[1].hex, 0.45);
  ctx.fillRect(poleX - unit * 0.46, baseY - unit * 0.3, unit * 0.92, unit * 0.3);
  ctx.fillStyle = tinctureCss(wood, 0.55);
  ctx.fillRect(poleX - unit * 0.085, topY, unit * 0.17, baseY - topY);
  // Cloth: fit the shape inside the canvas width beside / under the pole.
  const maxW = shape.mount === 'side' ? w - poleX - unit * 0.2 : w * 0.9;
  const scale = Math.min(unit, maxW / shape.w);
  const cw = Math.round(shape.w * scale);
  const ch = Math.round(shape.h * scale);
  const clothTop = topY + unit * 0.2;
  const clothX = shape.mount === 'side' ? poleX + unit * 0.085 : poleX - cw / 2;
  if (shape.mount === 'crossbar') {
    ctx.fillStyle = tinctureCss(wood, 0.55);
    ctx.fillRect(clothX - unit * 0.18, clothTop - unit * 0.08, cw + unit * 0.36, unit * 0.12);
  }
  ctx.save();
  ctx.translate(Math.round(clothX), Math.round(clothTop));
  paintStandardCloth(ctx, design, cw, ch);
  ctx.restore();
  paintFinialGlyph(
    ctx,
    STANDARD_FINIALS[design.finial] ?? 'spear',
    poleX,
    topY - unit * 0.3,
    unit * 0.7,
  );
}
