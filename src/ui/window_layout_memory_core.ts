// Pure parse/serialize/fit helpers for a managed window's remembered layout:
// the spot the player last dragged or resized it to, plus the box a resize
// gave it, so the window reopens where and how big the player left it after a
// reload. DOM-free; window_layout_memory.ts is the thin storage/DOM consumer.

import { WINDOW_MIN_HEIGHT, WINDOW_MIN_WIDTH } from './window_resize_core';

export interface SavedWindowLayout {
  /** Requested top-left in VISUAL space, exactly as rememberWindowPos stamps it. */
  left: number;
  top: number;
  /** The viewport the spot was chosen under, so a restore re-anchors it. */
  vw: number;
  vh: number;
  /** Author-space box from a resize; absent when the player only moved it. */
  width?: number;
  height?: number;
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Read a stored layout. Anything malformed (bad JSON, a missing or
 *  non-finite coordinate, a zero or negative viewport) yields null, so a
 *  corrupt value can never strand the window: it opens at its default. A
 *  malformed size is dropped on its own and the spot still restores. */
export function parseSavedWindowLayout(raw: string | null): SavedWindowLayout | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  return coerceSavedWindowLayout(parsed as Record<string, unknown>);
}

/** Validate loose fields (stored JSON, or a window's dataset stamp) into a
 *  layout, with the same rules parseSavedWindowLayout applies. */
export function coerceSavedWindowLayout(o: Record<string, unknown>): SavedWindowLayout | null {
  const left = finite(o.left);
  const top = finite(o.top);
  const vw = finite(o.vw);
  const vh = finite(o.vh);
  if (left === null || top === null || vw === null || vh === null || vw <= 0 || vh <= 0) {
    return null;
  }
  const layout: SavedWindowLayout = { left, top, vw, vh };
  const width = finite(o.width);
  const height = finite(o.height);
  if (width !== null && height !== null && width > 0 && height > 0) {
    layout.width = width;
    layout.height = height;
  }
  return layout;
}

export function serializeSavedWindowLayout(layout: SavedWindowLayout): string {
  const out: Record<string, number> = {
    left: Math.round(layout.left),
    top: Math.round(layout.top),
    vw: Math.round(layout.vw),
    vh: Math.round(layout.vh),
  };
  if (layout.width !== undefined && layout.height !== undefined) {
    out.width = Math.round(layout.width);
    out.height = Math.round(layout.height);
  }
  return JSON.stringify(out);
}

/** Fit a saved author-space box into the current viewport (author space too):
 *  a box sized on a big monitor must not overflow a smaller window, and never
 *  drops below the resize grip's own minimum. */
export function fitSavedWindowSize(
  size: { width: number; height: number },
  viewport: { w: number; h: number },
  margin: number,
): { width: number; height: number } {
  const maxW = Math.max(WINDOW_MIN_WIDTH, viewport.w - margin * 2);
  const maxH = Math.max(WINDOW_MIN_HEIGHT, viewport.h - margin * 2);
  return {
    width: Math.min(maxW, Math.max(WINDOW_MIN_WIDTH, size.width)),
    height: Math.min(maxH, Math.max(WINDOW_MIN_HEIGHT, size.height)),
  };
}
