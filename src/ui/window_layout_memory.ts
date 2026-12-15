// Cross-reload memory for the managed windows that opt in (today just the bag
// window): where the player last dragged or resized it, and the size a resize
// gave it. Without this a generic window's spot only rides its own dataset
// (window_reflow.ts), so it resets on every reload.
//
// Thin entry points, no Hud state: the drag and resize controllers call
// saveWindowLayout when a gesture ENDS (never per move), and installWindowReflow
// calls installWindowLayoutMemory once at HUD boot. A restore only re-creates
// what a drag or resize would have left on the element (the requested-spot
// stamp, data-window-moved, the inline size and window-sized), so the HUD's
// existing open path re-anchors the window to the current viewport on its
// first show.
//
// The remembered layout stands down while a layout that owns the window's box
// is active (LAYOUT_SUSPEND_CLASSES): the touch interface (full-screen sheets
// sized by src/styles/hud.mobile.css) and the bank / market docking pairs
// (components.css `body.bank-open #bags`, `body.market-open #bags`). Those
// rules carry no !important, so a restored inline box would otherwise beat
// them. On entering one the window's inline box is released; on leaving the
// last one the saved layout is applied again.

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
 *  reload. */
export const REMEMBERED_WINDOW_LAYOUT_KEYS: Readonly<Record<string, string>> = {
  bags: BAGS_WINDOW_LAYOUT_KEY,
};

/** Body classes under which a layout other than the remembered one owns the
 *  window's box (see the header). */
export const LAYOUT_SUSPEND_CLASSES = ['mobile-touch', 'bank-open', 'market-open'] as const;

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

/** True while a touch sheet or a docking pair owns the remembered windows. */
export function windowLayoutSuspended(doc: Document | null | undefined): boolean {
  const classes = doc?.body?.classList;
  return !!classes && LAYOUT_SUSPEND_CLASSES.some((name) => classes.contains(name));
}

/** The layout a drag or resize just left on the element, or null when it
 *  carries no usable requested-spot stamp yet. A box the restore shrank to fit
 *  a smaller viewport is saved as the player's original size, unless a resize
 *  just set a new one. */
function readLayout(el: HTMLElement, resized: boolean): SavedWindowLayout | null {
  const sized = el.classList.contains('window-sized');
  const keepOriginal = !resized && el.dataset.layoutSavedWidth !== undefined;
  const width = keepOriginal ? el.dataset.layoutSavedWidth : el.style.width;
  const height = keepOriginal ? el.dataset.layoutSavedHeight : el.style.height;
  return coerceSavedWindowLayout({
    left: Number.parseFloat(el.dataset.reqLeft ?? ''),
    top: Number.parseFloat(el.dataset.reqTop ?? ''),
    vw: Number.parseFloat(el.dataset.reqVw ?? ''),
    vh: Number.parseFloat(el.dataset.reqVh ?? ''),
    width: sized ? Number.parseFloat(width ?? '') : undefined,
    height: sized ? Number.parseFloat(height ?? '') : undefined,
  });
}

export interface SaveWindowLayoutOptions {
  storage?: StorageLike | null;
  /** True when a resize gesture just ended: its box is the new size. */
  resized?: boolean;
}

/** Persist a window's spot and size after a drag or resize ends. A no-op for
 *  windows that do not opt in, while the layout is suspended, or without
 *  storage. */
export function saveWindowLayout(el: HTMLElement, opts: SaveWindowLayoutOptions = {}): void {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  const key = layoutKey(el.id);
  if (!key || !storage || windowLayoutSuspended(el.ownerDocument)) return;
  const resized = opts.resized ?? false;
  const layout = readLayout(el, resized);
  if (!layout) return;
  if (resized) {
    delete el.dataset.layoutSavedWidth;
    delete el.dataset.layoutSavedHeight;
  }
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

function resolveDoc(opts: { doc?: Document | null }): Document | null {
  return opts.doc === undefined ? (globalThis.document ?? null) : opts.doc;
}

function applyLayout(el: HTMLElement, layout: SavedWindowLayout, doc: Document, scale: number) {
  el.dataset.reqLeft = String(layout.left);
  el.dataset.reqTop = String(layout.top);
  el.dataset.reqVw = String(layout.vw);
  el.dataset.reqVh = String(layout.vh);
  el.dataset.windowMoved = '1';
  delete el.dataset.layoutSavedWidth;
  delete el.dataset.layoutSavedHeight;
  if (layout.width === undefined || layout.height === undefined) return;
  const view = doc.defaultView;
  if (!view) return;
  const z = Math.max(Number.EPSILON, scale);
  const size = fitSavedWindowSize(
    { width: layout.width, height: layout.height },
    { w: view.innerWidth / z, h: view.innerHeight / z },
    WINDOW_RESIZE_MARGIN,
  );
  el.style.width = `${size.width}px`;
  el.style.height = `${size.height}px`;
  el.classList.add('window-sized');
  if (size.width !== layout.width || size.height !== layout.height) {
    el.dataset.layoutSavedWidth = String(layout.width);
    el.dataset.layoutSavedHeight = String(layout.height);
  }
}

/** Re-apply every opted-in window's saved layout (at HUD boot, and when a
 *  suspending layout ends). The spot is only stamped (the caller or the open
 *  path places it); the size is applied directly, fitted to the current
 *  viewport. Returns the windows it applied a layout to. */
export function restoreWindowLayouts(opts: RestoreWindowLayoutsOptions = {}): HTMLElement[] {
  const doc = resolveDoc(opts);
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  const restored: HTMLElement[] = [];
  if (!doc || !storage || windowLayoutSuspended(doc)) return restored;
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
    applyLayout(el, layout, doc, opts.scale ?? getUiScale());
    restored.push(el);
  }
  return restored;
}

/** Hand the window's box back to its stylesheet (a touch sheet or a docking
 *  pair): drop the inline placement and size and the moved flag. The requested
 *  spot stamp stays, inert without data-window-moved. */
export function releaseWindowLayout(el: HTMLElement): void {
  for (const prop of ['left', 'top', 'right', 'bottom', 'transform', 'width', 'height'] as const) {
    el.style[prop] = '';
  }
  el.classList.remove('window-sized');
  delete el.dataset.windowMoved;
  delete el.dataset.layoutSavedWidth;
  delete el.dataset.layoutSavedHeight;
}

export interface WindowLayoutMemoryDeps extends RestoreWindowLayoutsOptions {
  /** Place an already-open window at its (just restored) requested spot. */
  place(el: HTMLElement): void;
}

/**
 * Restore the saved layouts once, then follow the suspending body classes:
 * release the remembered windows when one turns on, re-apply and (for an open
 * window) re-place them when the last one turns off. Returns a teardown.
 */
export function installWindowLayoutMemory(deps: WindowLayoutMemoryDeps): () => void {
  const doc = resolveDoc(deps);
  restoreWindowLayouts(deps);
  if (!doc?.body || typeof MutationObserver === 'undefined') return () => {};
  let suspended = windowLayoutSuspended(doc);
  const observer = new MutationObserver(() => {
    const now = windowLayoutSuspended(doc);
    if (now === suspended) return;
    suspended = now;
    if (now) {
      for (const id of Object.keys(REMEMBERED_WINDOW_LAYOUT_KEYS)) {
        const el = doc.getElementById(id);
        if (el) releaseWindowLayout(el);
      }
      return;
    }
    for (const el of restoreWindowLayouts(deps)) {
      if (el.style.display && el.style.display !== 'none') deps.place(el);
    }
  });
  observer.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}
