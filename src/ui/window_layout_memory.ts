// Cross-reload memory for the managed windows that opt in (today just the bag
// window): where the player last dragged or resized it, and the size a resize
// gave it. Without this a generic window's spot only rides its own dataset
// (window_reflow.ts), so it resets on every reload.
//
// Two thin entry points, no Hud state: the drag and resize controllers call
// saveWindowLayout when a gesture ENDS (never per move), and installWindowReflow
// calls restoreWindowLayouts once at HUD boot. A restore only re-creates what a
// drag or resize would have left on the element (the requested-spot stamp,
// data-window-moved, the inline size and window-sized), so the HUD's existing
// open path re-anchors the window to the current viewport on its first show.
// The touch layout is skipped both ways: there the windows are full-screen
// sheets sized by CSS (src/styles/hud.mobile.css).

import { getUiScale } from './ui_scale';
import {
  coerceSavedWindowLayout,
  fitSavedWindowSize,
  parseSavedWindowLayout,
  type SavedWindowLayout,
  serializeSavedWindowLayout,
} from './window_layout_memory_core';
import { WINDOW_RESIZE_MARGIN } from './window_resize_core';

export const BAGS_WINDOW_LAYOUT_KEY = 'woc_bags_window_layout';

/** Window element id to storage key, for every window whose layout survives a
 *  reload. settings_transfer_core.ts carries each key in the layout export. */
export const REMEMBERED_WINDOW_LAYOUT_KEYS: Readonly<Record<string, string>> = {
  bags: BAGS_WINDOW_LAYOUT_KEY,
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function layoutKey(id: string): string | null {
  return Object.hasOwn(REMEMBERED_WINDOW_LAYOUT_KEYS, id)
    ? REMEMBERED_WINDOW_LAYOUT_KEYS[id]
    : null;
}

function isTouchLayout(doc: Document | null | undefined): boolean {
  return doc?.body?.classList.contains('mobile-touch') ?? false;
}

/** The layout a drag or resize just left on the element, or null when it
 *  carries no usable requested-spot stamp yet. */
function readLayout(el: HTMLElement): SavedWindowLayout | null {
  const sized = el.classList.contains('window-sized');
  return coerceSavedWindowLayout({
    left: Number.parseFloat(el.dataset.reqLeft ?? ''),
    top: Number.parseFloat(el.dataset.reqTop ?? ''),
    vw: Number.parseFloat(el.dataset.reqVw ?? ''),
    vh: Number.parseFloat(el.dataset.reqVh ?? ''),
    width: sized ? Number.parseFloat(el.style.width) : undefined,
    height: sized ? Number.parseFloat(el.style.height) : undefined,
  });
}

/** Persist a window's spot and size after a drag or resize ends. A no-op for
 *  windows that do not opt in, under the touch layout, or without storage. */
export function saveWindowLayout(
  el: HTMLElement,
  storage: StorageLike | null = defaultStorage(),
): void {
  const key = layoutKey(el.id);
  if (!key || !storage || isTouchLayout(el.ownerDocument)) return;
  const layout = readLayout(el);
  if (!layout) return;
  try {
    storage.setItem(key, serializeSavedWindowLayout(layout));
  } catch {
    /* storage full or blocked: the in-session memory still holds */
  }
}

export interface RestoreWindowLayoutsOptions {
  doc?: Document | null;
  storage?: StorageLike | null;
  /** Live UI zoom factor, for fitting a saved size into the viewport. */
  scale?: number;
}

/** Re-apply every opted-in window's saved layout once at HUD boot, before any
 *  of them opens. The spot is only stamped (the open path places it); the size
 *  is applied directly, fitted to the current viewport. */
export function restoreWindowLayouts(opts: RestoreWindowLayoutsOptions = {}): void {
  const doc = opts.doc === undefined ? (globalThis.document ?? null) : opts.doc;
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  if (!doc || !storage || isTouchLayout(doc)) return;
  for (const [id, key] of Object.entries(REMEMBERED_WINDOW_LAYOUT_KEYS)) {
    const el = doc.getElementById(id);
    if (!el) continue;
    let raw: string | null;
    try {
      raw = storage.getItem(key);
    } catch {
      continue;
    }
    const layout = parseSavedWindowLayout(raw);
    if (!layout) continue;
    el.dataset.reqLeft = String(layout.left);
    el.dataset.reqTop = String(layout.top);
    el.dataset.reqVw = String(layout.vw);
    el.dataset.reqVh = String(layout.vh);
    el.dataset.windowMoved = '1';
    if (layout.width === undefined || layout.height === undefined) continue;
    const view = doc.defaultView;
    if (!view) continue;
    const scale = Math.max(Number.EPSILON, opts.scale ?? getUiScale());
    const size = fitSavedWindowSize(
      { width: layout.width, height: layout.height },
      { w: view.innerWidth / scale, h: view.innerHeight / scale },
      WINDOW_RESIZE_MARGIN,
    );
    el.style.width = `${size.width}px`;
    el.style.height = `${size.height}px`;
    el.classList.add('window-sized');
  }
}
