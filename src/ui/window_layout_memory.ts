// Cross-reload memory for the managed `.window.panel` windows: where the
// player last dragged or resized each one, and the size a resize gave it.
// Without this a generic window's spot only rides its own dataset
// (window_reflow.ts), so it resets on every reload. Each window keeps its own
// storage key (windowLayoutKey), so a window the player never touched keeps
// its default placement.
//
// Thin entry points, no Hud state: the drag and resize controllers call
// saveWindowLayout when a gesture ENDS (never per move); installWindowReflow
// calls installWindowLayoutMemory once at HUD boot; markResizableWindow (the
// hook Hud's window observer already runs for a late-added window) calls
// restoreLateWindowLayout. A restore only re-creates what a drag or resize
// would have left on the element (the requested-spot stamp, data-window-moved,
// the inline size and window-sized), so the HUD's existing open path
// re-anchors the window to the current viewport on its first show.
//
// The remembered layout stands down while a layout that owns a window's box
// is active (windowLayoutSuspendClasses): the touch interface for every window
// (full-screen sheets sized by src/styles/hud.mobile.css), and the docking
// pairs for their members (components.css `body.bank-open #bags`,
// `body.market-open #market-window`, `body.weekly-vault-open #bank-window`
// and the rest, plus bootcamp's bc-coach-up drop of #quest-dialog in hud.css).
// Those rules carry no !important, so a restored inline box would otherwise
// beat them. On entering one the window's inline box is released; on leaving
// the last one its saved layout is applied again.

import { getUiScale } from './ui_scale';
import {
  coerceSavedWindowLayout,
  fitSavedWindowSize,
  parseSavedWindowLayout,
  type SavedWindowLayout,
  serializeSavedWindowLayout,
} from './window_layout_memory_core';
import { WINDOW_RESIZE_MARGIN } from './window_resize_core';

/** Storage key prefix; the window's element id completes it. */
export const WINDOW_LAYOUT_KEY_PREFIX = 'woc_window_layout_';

/** The storage key that remembers one window's layout. */
export function windowLayoutKey(id: string): string {
  return `${WINDOW_LAYOUT_KEY_PREFIX}${id}`;
}

/** Windows that never remember a layout: the modal prompts and tutorial
 *  popups (topmost, centered by design), the cursor-anchored loot popup, the
 *  mobile More tray, the options menu (OptionsWindowLayout owns its centre),
 *  and the fixed death recap and lockpick boards. */
export const UNREMEMBERED_WINDOW_IDS: ReadonlySet<string> = new Set([
  'confirm-dialog',
  'tutorial-greeting',
  'profession-tutorial',
  'loot-window',
  'mobile-extra-controls',
  'options-menu',
  'death-recap-dialog',
  'lockpick-panel',
]);

/** Body class that suspends every remembered window. */
const GLOBAL_SUSPEND_CLASS = 'mobile-touch';

/** Docking pairs: window id to the body classes whose CSS places it. */
const DOCKED_WINDOW_CLASSES: Readonly<Record<string, readonly string[]>> = {
  bags: ['bank-open', 'market-open'],
  'bank-window': ['bank-open', 'weekly-vault-open'],
  'market-window': ['market-open'],
  // Bootcamp drops NPC dialogue below its coach card (hud.css bc-coach-up).
  'quest-dialog': ['bc-coach-up'],
};

/** Every body class under which another layout owns this window's box. */
export function windowLayoutSuspendClasses(id: string): readonly string[] {
  const docked = Object.hasOwn(DOCKED_WINDOW_CLASSES, id) ? DOCKED_WINDOW_CLASSES[id] : [];
  return [GLOBAL_SUSPEND_CLASS, ...docked];
}

export function remembersWindowLayout(el: HTMLElement): boolean {
  return !!el.id && !UNREMEMBERED_WINDOW_IDS.has(el.id);
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
type ResetStorageLike = Pick<Storage, 'removeItem'>;

/** The live memory's registration hook (installWindowLayoutMemory sets it):
 *  a window that gains a saved layout after boot joins the suspend tracking. */
let trackWindow: ((el: HTMLElement) => void) | null = null;

/** Windows whose saved layout was already looked up (at boot or late), so the
 *  observer hook never re-reads storage or re-applies over an in-session move. */
const restoredWindows = new WeakSet<HTMLElement>();

function defaultStorage(): (StorageLike & ResetStorageLike) | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** True while a touch sheet or a docking pair owns this window's box. */
export function windowLayoutSuspended(el: HTMLElement): boolean {
  const classes = el.ownerDocument?.body?.classList;
  return !!classes && windowLayoutSuspendClasses(el.id).some((name) => classes.contains(name));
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
 *  an excluded or id-less window, while its layout is suspended, or without
 *  storage. */
export function saveWindowLayout(el: HTMLElement, opts: SaveWindowLayoutOptions = {}): void {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  if (!remembersWindowLayout(el) || !storage || windowLayoutSuspended(el)) return;
  const resized = opts.resized ?? false;
  const layout = readLayout(el, resized);
  if (!layout) return;
  if (resized) {
    delete el.dataset.layoutSavedWidth;
    delete el.dataset.layoutSavedHeight;
  }
  try {
    storage.setItem(windowLayoutKey(el.id), serializeSavedWindowLayout(layout));
  } catch {
    /* storage full or blocked: the in-session memory still holds */
    return;
  }
  trackWindow?.(el);
}

export interface RestoreWindowLayoutOptions {
  storage?: StorageLike | null;
  /** Live UI zoom factor, for fitting a saved size into the viewport. */
  scale?: number;
}

function applyLayout(el: HTMLElement, layout: SavedWindowLayout, scale: number): void {
  el.dataset.reqLeft = String(layout.left);
  el.dataset.reqTop = String(layout.top);
  el.dataset.reqVw = String(layout.vw);
  el.dataset.reqVh = String(layout.vh);
  el.dataset.windowMoved = '1';
  delete el.dataset.layoutSavedWidth;
  delete el.dataset.layoutSavedHeight;
  if (layout.width === undefined || layout.height === undefined) return;
  const view = el.ownerDocument?.defaultView;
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

/** Re-apply one window's saved layout. The spot is only stamped (the caller
 *  or the open path places it); the size is applied directly, fitted to the
 *  current viewport. Returns true when a layout was applied. */
export function restoreWindowLayout(
  el: HTMLElement,
  opts: RestoreWindowLayoutOptions = {},
): boolean {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  if (!remembersWindowLayout(el) || !storage || windowLayoutSuspended(el)) return false;
  let raw: string | null;
  try {
    raw = storage.getItem(windowLayoutKey(el.id));
  } catch {
    return false;
  }
  const layout = parseSavedWindowLayout(raw);
  if (!layout) return false;
  applyLayout(el, layout, opts.scale ?? getUiScale());
  return true;
}

/** Restore a window Hud's observer reports after boot, once per element. */
export function restoreLateWindowLayout(
  el: HTMLElement,
  opts: RestoreWindowLayoutOptions = {},
): void {
  if (restoredWindows.has(el)) return;
  restoredWindows.add(el);
  if (restoreWindowLayout(el, opts)) trackWindow?.(el);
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

export interface ResetWindowLayoutsOptions {
  doc?: Document | null;
  storage?: ResetStorageLike | null;
}

/** Forget every remembered window layout and hand each window's box back to
 *  its stylesheet (the Frames tab's Reset to Defaults, which restores the whole
 *  stock layout). An open window snaps to its default spot at once; the next
 *  drag or resize starts remembering again. */
export function resetWindowLayouts(opts: ResetWindowLayoutsOptions = {}): void {
  const doc = opts.doc === undefined ? (globalThis.document ?? null) : opts.doc;
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  if (!doc) return;
  for (const el of doc.querySelectorAll<HTMLElement>('.window.panel')) {
    if (!remembersWindowLayout(el)) continue;
    try {
      storage?.removeItem(windowLayoutKey(el.id));
    } catch {
      /* blocked storage: nothing was persisted to forget */
    }
    releaseWindowLayout(el);
  }
}

function isOpenDefault(el: HTMLElement): boolean {
  if (el.hidden) return false;
  const view = el.ownerDocument?.defaultView;
  return !!view && view.getComputedStyle(el).display !== 'none';
}

export interface WindowLayoutMemoryDeps extends RestoreWindowLayoutOptions {
  doc?: Document | null;
  /** Place an already-open window at its (just restored) requested spot. */
  place(el: HTMLElement): void;
  /** Whether a window is showing; defaults to a computed-display check. */
  isOpen?(el: HTMLElement): boolean;
}

/**
 * Restore every managed window's saved layout once, then follow the body
 * classes: release a window whose layout a touch sheet or docking pair takes
 * over, and re-apply (and, for an open window, re-place) it when that ends.
 * Only windows that have a saved layout are tracked (at boot, or once a
 * gesture or a late restore gives them one), so the per-class-change work
 * stays a handful of class checks. Returns a teardown.
 */
export function installWindowLayoutMemory(deps: WindowLayoutMemoryDeps): () => void {
  const doc = deps.doc === undefined ? (globalThis.document ?? null) : deps.doc;
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  if (!doc?.body || !storage) return () => {};
  const opts = { storage, scale: deps.scale };
  const isOpen = deps.isOpen ?? isOpenDefault;
  const tracked = new Map<HTMLElement, boolean>();
  for (const el of doc.querySelectorAll<HTMLElement>('.window.panel')) {
    if (!remembersWindowLayout(el)) continue;
    restoredWindows.add(el);
    let saved: string | null = null;
    try {
      saved = storage.getItem(windowLayoutKey(el.id));
    } catch {
      /* unreadable storage: nothing to remember */
    }
    if (!parseSavedWindowLayout(saved)) continue;
    restoreWindowLayout(el, opts);
    tracked.set(el, windowLayoutSuspended(el));
  }
  if (typeof MutationObserver === 'undefined') return () => {};
  const track = (el: HTMLElement) => {
    if (!tracked.has(el)) tracked.set(el, windowLayoutSuspended(el));
  };
  trackWindow = track;
  const observer = new MutationObserver(() => {
    for (const [el, was] of tracked) {
      const now = windowLayoutSuspended(el);
      if (now === was) continue;
      tracked.set(el, now);
      if (now) releaseWindowLayout(el);
      else if (restoreWindowLayout(el, opts) && isOpen(el)) deps.place(el);
    }
  });
  observer.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
  return () => {
    observer.disconnect();
    if (trackWindow === track) trackWindow = null;
  };
}
