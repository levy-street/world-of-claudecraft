// window_layout_memory(.ts + _core.ts): the bag window keeps the spot and size
// the player dragged or resized it to across a reload. Per the repo testing
// convention this drives a small hand-rolled fake DOM (no jsdom).
import { describe, expect, it } from 'vitest';
import {
  BAGS_WINDOW_LAYOUT_KEY,
  REMEMBERED_WINDOW_LAYOUT_KEYS,
  restoreWindowLayouts,
  saveWindowLayout,
} from '../src/ui/window_layout_memory';
import {
  fitSavedWindowSize,
  parseSavedWindowLayout,
  serializeSavedWindowLayout,
} from '../src/ui/window_layout_memory_core';
import { WINDOW_MIN_HEIGHT, WINDOW_MIN_WIDTH } from '../src/ui/window_resize_core';

class FakeClassList {
  private readonly set = new Set<string>();
  constructor(...names: string[]) {
    for (const n of names) this.set.add(n);
  }
  add(n: string): void {
    this.set.add(n);
  }
  contains(n: string): boolean {
    return this.set.has(n);
  }
}

class FakeStorage {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
}

function fakeDoc(opts: { touch?: boolean; w?: number; h?: number } = {}) {
  const els = new Map<string, unknown>();
  const doc = {
    body: { classList: new FakeClassList(...(opts.touch ? ['mobile-touch'] : [])) },
    defaultView: { innerWidth: opts.w ?? 1600, innerHeight: opts.h ?? 900 },
    getElementById: (id: string) => els.get(id) ?? null,
  };
  const makeEl = (id: string, classes: string[] = []) => {
    const el = {
      id,
      dataset: {} as Record<string, string>,
      style: {} as Record<string, string>,
      classList: new FakeClassList(...classes),
      ownerDocument: doc,
    };
    els.set(id, el);
    return el;
  };
  return { doc: doc as unknown as Document, makeEl };
}

describe('window_layout_memory_core', () => {
  it('round-trips a spot plus size', () => {
    const raw = serializeSavedWindowLayout({
      left: 812.4,
      top: 120.6,
      vw: 1600,
      vh: 900,
      width: 540,
      height: 610,
    });
    expect(parseSavedWindowLayout(raw)).toEqual({
      left: 812,
      top: 121,
      vw: 1600,
      vh: 900,
      width: 540,
      height: 610,
    });
  });

  it('keeps a moved-only layout without a size', () => {
    const raw = serializeSavedWindowLayout({ left: 10, top: 20, vw: 1280, vh: 720 });
    expect(parseSavedWindowLayout(raw)).toEqual({ left: 10, top: 20, vw: 1280, vh: 720 });
  });

  it('rejects corrupt values so the window falls back to its default', () => {
    expect(parseSavedWindowLayout(null)).toBeNull();
    expect(parseSavedWindowLayout('not json')).toBeNull();
    expect(parseSavedWindowLayout('42')).toBeNull();
    expect(parseSavedWindowLayout('{"left":1,"top":2,"vw":0,"vh":900}')).toBeNull();
    expect(parseSavedWindowLayout('{"left":"1","top":2,"vw":1600,"vh":900}')).toBeNull();
    expect(parseSavedWindowLayout('{"top":2,"vw":1600,"vh":900}')).toBeNull();
  });

  it('drops only a malformed size and still keeps the spot', () => {
    expect(
      parseSavedWindowLayout('{"left":1,"top":2,"vw":1600,"vh":900,"width":-5,"height":300}'),
    ).toEqual({ left: 1, top: 2, vw: 1600, vh: 900 });
    expect(parseSavedWindowLayout('{"left":1,"top":2,"vw":1600,"vh":900,"width":300}')).toEqual({
      left: 1,
      top: 2,
      vw: 1600,
      vh: 900,
    });
  });

  it('fits a saved size into a smaller viewport and never under the grip minimum', () => {
    expect(fitSavedWindowSize({ width: 1500, height: 1000 }, { w: 1024, h: 600 }, 8)).toEqual({
      width: 1008,
      height: 584,
    });
    expect(fitSavedWindowSize({ width: 10, height: 10 }, { w: 1600, h: 900 }, 8)).toEqual({
      width: WINDOW_MIN_WIDTH,
      height: WINDOW_MIN_HEIGHT,
    });
    expect(fitSavedWindowSize({ width: 500, height: 400 }, { w: 1600, h: 900 }, 8)).toEqual({
      width: 500,
      height: 400,
    });
  });
});

describe('saveWindowLayout', () => {
  it('only the bag window opts in today', () => {
    expect(REMEMBERED_WINDOW_LAYOUT_KEYS).toEqual({ bags: 'woc_bags_window_layout' });
    expect(BAGS_WINDOW_LAYOUT_KEY).toBe('woc_bags_window_layout');
  });

  it('stores the requested spot and the resized box of the bag window', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('bags', ['window-sized']);
    el.dataset = { reqLeft: '900', reqTop: '140', reqVw: '1600', reqVh: '900' };
    el.style.width = '520px';
    el.style.height = '600px';
    const storage = new FakeStorage();
    saveWindowLayout(el as unknown as HTMLElement, storage);
    expect(JSON.parse(storage.getItem(BAGS_WINDOW_LAYOUT_KEY) ?? 'null')).toEqual({
      left: 900,
      top: 140,
      vw: 1600,
      vh: 900,
      width: 520,
      height: 600,
    });
  });

  it('stores only the spot when the bag window was moved but never resized', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('bags');
    el.dataset = { reqLeft: '300', reqTop: '200', reqVw: '1600', reqVh: '900' };
    el.style.width = '520px';
    const storage = new FakeStorage();
    saveWindowLayout(el as unknown as HTMLElement, storage);
    expect(JSON.parse(storage.getItem(BAGS_WINDOW_LAYOUT_KEY) ?? 'null')).toEqual({
      left: 300,
      top: 200,
      vw: 1600,
      vh: 900,
    });
  });

  it('ignores windows that do not opt in, the touch layout, and an unstamped window', () => {
    const storage = new FakeStorage();
    const desk = fakeDoc();
    const vendor = desk.makeEl('vendor-window');
    vendor.dataset = { reqLeft: '1', reqTop: '2', reqVw: '1600', reqVh: '900' };
    saveWindowLayout(vendor as unknown as HTMLElement, storage);
    const touch = fakeDoc({ touch: true });
    const touchBags = touch.makeEl('bags');
    touchBags.dataset = { reqLeft: '1', reqTop: '2', reqVw: '1600', reqVh: '900' };
    saveWindowLayout(touchBags as unknown as HTMLElement, storage);
    const fresh = desk.makeEl('bags');
    saveWindowLayout(fresh as unknown as HTMLElement, storage);
    expect(storage.map.size).toBe(0);
  });

  it('swallows a storage write failure', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('bags');
    el.dataset = { reqLeft: '1', reqTop: '2', reqVw: '1600', reqVh: '900' };
    const throwing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => saveWindowLayout(el as unknown as HTMLElement, throwing)).not.toThrow();
  });
});

describe('restoreWindowLayouts', () => {
  it('re-stamps the saved spot and size so the open path places the bag window there', () => {
    const { doc, makeEl } = fakeDoc();
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem(
      BAGS_WINDOW_LAYOUT_KEY,
      '{"left":900,"top":140,"vw":1600,"vh":900,"width":520,"height":600}',
    );
    restoreWindowLayouts({ doc, storage, scale: 1 });
    expect(el.dataset).toEqual({
      reqLeft: '900',
      reqTop: '140',
      reqVw: '1600',
      reqVh: '900',
      windowMoved: '1',
    });
    expect(el.style.width).toBe('520px');
    expect(el.style.height).toBe('600px');
    expect(el.classList.contains('window-sized')).toBe(true);
  });

  it('restores a moved-only layout without forcing a size', () => {
    const { doc, makeEl } = fakeDoc();
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem(BAGS_WINDOW_LAYOUT_KEY, '{"left":40,"top":50,"vw":1600,"vh":900}');
    restoreWindowLayouts({ doc, storage, scale: 1 });
    expect(el.dataset.windowMoved).toBe('1');
    expect(el.dataset.reqLeft).toBe('40');
    expect(el.style.width).toBeUndefined();
    expect(el.classList.contains('window-sized')).toBe(false);
  });

  it('fits the saved size to the current viewport and UI scale', () => {
    const { doc, makeEl } = fakeDoc({ w: 1200, h: 700 });
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem(
      BAGS_WINDOW_LAYOUT_KEY,
      '{"left":0,"top":0,"vw":2560,"vh":1440,"width":1400,"height":1200}',
    );
    restoreWindowLayouts({ doc, storage, scale: 2 });
    // 1200/2 - 2*8 = 584 wide, 700/2 - 2*8 = 334 tall (author space).
    expect(el.style.width).toBe('584px');
    expect(el.style.height).toBe('334px');
  });

  it('leaves the window untouched on the touch layout or with a corrupt value', () => {
    const storage = new FakeStorage();
    storage.setItem(BAGS_WINDOW_LAYOUT_KEY, '{"left":40,"top":50,"vw":1600,"vh":900}');
    const touch = fakeDoc({ touch: true });
    const touchEl = touch.makeEl('bags');
    restoreWindowLayouts({ doc: touch.doc, storage, scale: 1 });
    expect(touchEl.dataset).toEqual({});

    const desk = fakeDoc();
    const el = desk.makeEl('bags');
    const corrupt = new FakeStorage();
    corrupt.setItem(BAGS_WINDOW_LAYOUT_KEY, '{oops');
    restoreWindowLayouts({ doc: desk.doc, storage: corrupt, scale: 1 });
    expect(el.dataset).toEqual({});
    expect(el.classList.contains('window-sized')).toBe(false);
  });

  it('is a no-op without a document or storage', () => {
    expect(() => restoreWindowLayouts({ doc: null, storage: new FakeStorage() })).not.toThrow();
    const { doc, makeEl } = fakeDoc();
    const el = makeEl('bags');
    restoreWindowLayouts({ doc, storage: null });
    expect(el.dataset).toEqual({});
  });
});
