// Layout for the nameplate's badge row now that a badge can print a caption under
// itself (the Descent Sigil's floor). Row height, slot width, the caption's gap above
// the bars, and the caption blit, kept beside nameplate_paint_primitives.ts rather than
// folded into nameplate_canvas.ts, which stays the compositor.

import type { TextSpriteCache, TextSpriteStyle } from '../ui/text_sprite_cache';
import {
  NAMEPLATE_BADGE_CAPTION_H,
  NAMEPLATE_BADGE_CAPTION_LIFT,
  type NameplateBadge,
} from './nameplate_paint_primitives';
import { BADGE_CAPTION_STYLE, configureNameplateTextStyle } from './nameplate_text_styles';

// The caption's own style copy, recoloured per badge before each measure or draw.
const captionStyle: TextSpriteStyle = { ...BADGE_CAPTION_STYLE };

/** Extra gap under the name row when any badge prints a caption. */
export function badgeRowCaptionLift(badges: readonly NameplateBadge[]): number {
  for (const badge of badges) if (badge.caption) return NAMEPLATE_BADGE_CAPTION_LIFT;
  return 0;
}

/** The name row's height: the text line, or the tallest badge with its caption. */
export function badgeRowHeight(currentTarget: boolean, badges: readonly NameplateBadge[]): number {
  let height = currentTarget ? 18 : 16;
  for (const badge of badges) height = Math.max(height, badgeBlockHeight(badge));
  return height;
}

function badgeBlockHeight(badge: NameplateBadge): number {
  return badge.size + (badge.caption ? NAMEPLATE_BADGE_CAPTION_H : 0);
}

/** A badge's slot in the row: its own width, or its caption's when wider. */
export function badgeSlotWidth(badge: NameplateBadge, text: TextSpriteCache): number {
  if (!badge.caption) return badge.size;
  return Math.max(badge.size, text.measureAdvance(badge.caption, captionStyle));
}

/** Top of a badge (caption included) centred in the name row. */
export function badgeTop(badge: NameplateBadge, rowTop: number, rowHeight: number): number {
  return rowTop + (rowHeight - badgeBlockHeight(badge)) / 2;
}

/** Print a badge's caption centred under it; a badge without one draws nothing. */
export function drawBadgeCaption(
  ctx: CanvasRenderingContext2D,
  text: TextSpriteCache,
  badge: NameplateBadge,
  centerX: number,
  badgeY: number,
  forcedColors: boolean,
): void {
  if (!badge.caption) return;
  const fill = badge.captionFill ?? BADGE_CAPTION_STYLE.fill;
  const style = configureNameplateTextStyle(captionStyle, fill, forcedColors);
  text.draw(
    ctx,
    badge.caption,
    centerX,
    badgeY + badge.size + NAMEPLATE_BADGE_CAPTION_H - 1,
    style,
  );
}
