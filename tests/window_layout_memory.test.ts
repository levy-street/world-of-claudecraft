// window_layout_memory(.ts + _core.ts): the bag window keeps the spot and size
// the player dragged or resized it to across a reload, and stands down while a
// touch sheet or a bank / market docking pair owns its box. Per the repo
// testing convention this drives a small hand-rolled fake DOM (no jsdom).
import { afterEach, describe, expect, it } from 'vitest';
import {
  BAGS_WINDOW_LAYOUT_KEY,
  installWindowLayoutMemory,
  LAYOUT_SUSPEND_CLASSES,
  REMEMBERED_WINDOW_LAYOUT_KEYS,
  releaseWindowLayout,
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
  remove(n: string): void {
    this.set.delete(n);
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

type FakeEl = {
  id: string;
  dataset: Record<string, string>;
  style: Record<string, string>;
  classList: FakeClassList;
  ownerDocument: unknown;
};

function fakeDoc(opts: { body?: string[]; w?: number; h?: number } = {}) {
  const els = new Map<string, FakeEl>();
  const body = { classList: new FakeClassList(...(opts.body ?? [])) };
  const doc = {
    body,
    defaultView: { innerWidth: opts.w ?? 1600, innerHeight: opts.h ?? 900 },
    getElementById: (id: string) => els.get(id) ?? null,
  };
  const makeEl = (id: string, classes: string[] = []): FakeEl => {
    const el: FakeEl = {
      id,
      dataset: {},
      style: {},
      classList: new FakeClassList(...classes),
      ownerDocument: doc,
    };
    els.set(id, el);
    return el;
  };
  return { doc: doc as unknown as Document, body, makeEl };
}

const asEl = (el: FakeEl) => el as unknown as HTMLElement;
const SAVED_FULL = '{"left":900,"top":140,"vw":1600,"vh":900,"width":520,"height":600}';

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
  it('only the bag window opts in, and touch plus both docking pairs suspend it', () => {
    expect(REMEMBERED_WINDOW_LAYOUT_KEYS).toEqual({ bags: 'woc_bags_window_layout' });
    expect(BAGS_WINDOW_LAYOUT_KEY).toBe('woc_bags_window_layout');
    expect([...LAYOUT_SUSPEND_CLASSES]).toEqual(['mobile-touch', 'bank-open', 'market-open']);
  });

  it('stores the requested spot and the resized box of the bag window', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('bags', ['window-sized']);
    el.dataset = { reqLeft: '900', reqTop: '140', reqVw: '1600', reqVh: '900' };
    el.style.width = '520px';
    el.style.height = '600px';
    const storage = new FakeStorage();
    saveWindowLayout(asEl(el), { storage, resized: true });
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
    saveWindowLayout(asEl(el), { storage });
    expect(JSON.parse(storage.getItem(BAGS_WINDOW_LAYOUT_KEY) ?? 'null')).toEqual({
      left: 300,
      top: 200,
      vw: 1600,
      vh: 900,
    });
  });

  it('ignores other windows, an unstamped window, and every suspending layout', () => {
    const storage = new FakeStorage();
    const stamp = { reqLeft: '1', reqTop: '2', reqVw: '1600', reqVh: '900' };
    const desk = fakeDoc();
    const vendor = desk.makeEl('vendor-window');
    vendor.dataset = { ...stamp };
    saveWindowLayout(asEl(vendor), { storage });
    saveWindowLayout(asEl(desk.makeEl('bags')), { storage });
    for (const cls of LAYOUT_SUSPEND_CLASSES) {
      const suspended = fakeDoc({ body: [cls] });
      const bags = suspended.makeEl('bags');
      bags.dataset = { ...stamp };
      saveWindowLayout(asEl(bags), { storage });
    }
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
    expect(() => saveWindowLayout(asEl(el), { storage: throwing })).not.toThrow();
  });

  it('a drag after a fitted restore keeps the original size; a resize replaces it', () => {
    const { doc, makeEl } = fakeDoc({ w: 800, h: 500 });
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem(
      BAGS_WINDOW_LAYOUT_KEY,
      '{"left":10,"top":10,"vw":1600,"vh":900,"width":1000,"height":700}',
    );
    restoreWindowLayouts({ doc, storage, scale: 1 });
    expect(el.style.width).toBe('784px');
    expect(el.style.height).toBe('484px');

    el.dataset.reqLeft = '40';
    saveWindowLayout(asEl(el), { storage });
    expect(JSON.parse(storage.getItem(BAGS_WINDOW_LAYOUT_KEY) ?? 'null')).toMatchObject({
      left: 40,
      width: 1000,
      height: 700,
    });

    el.style.width = '600px';
    el.style.height = '400px';
    saveWindowLayout(asEl(el), { storage, resized: true });
    saveWindowLayout(asEl(el), { storage });
    expect(JSON.parse(storage.getItem(BAGS_WINDOW_LAYOUT_KEY) ?? 'null')).toMatchObject({
      width: 600,
      height: 400,
    });
  });
});

describe('restoreWindowLayouts', () => {
  it('re-stamps the saved spot and size so the open path places the bag window there', () => {
    const { doc, makeEl } = fakeDoc();
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem(BAGS_WINDOW_LAYOUT_KEY, SAVED_FULL);
    expect(restoreWindowLayouts({ doc, storage, scale: 1 })).toEqual([el]);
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

  it('leaves the window untouched under a suspending layout or with a corrupt value', () => {
    const storage = new FakeStorage();
    storage.setItem(BAGS_WINDOW_LAYOUT_KEY, SAVED_FULL);
    for (const cls of LAYOUT_SUSPEND_CLASSES) {
      const suspended = fakeDoc({ body: [cls] });
      const el = suspended.makeEl('bags');
      expect(restoreWindowLayouts({ doc: suspended.doc, storage, scale: 1 })).toEqual([]);
      expect(el.dataset).toEqual({});
    }
    const desk = fakeDoc();
    const el = desk.makeEl('bags');
    const corrupt = new FakeStorage();
    corrupt.setItem(BAGS_WINDOW_LAYOUT_KEY, '{oops');
    restoreWindowLayouts({ doc: desk.doc, storage: corrupt, scale: 1 });
    expect(el.dataset).toEqual({});
    expect(el.classList.contains('window-sized')).toBe(false);
  });

  it('is a no-op without a document or storage', () => {
    expect(restoreWindowLayouts({ doc: null, storage: new FakeStorage() })).toEqual([]);
    const { doc, makeEl } = fakeDoc();
    const el = makeEl('bags');
    restoreWindowLayouts({ doc, storage: null });
    expect(el.dataset).toEqual({});
  });
});

describe('releaseWindowLayout', () => {
  it('hands the box back to the stylesheet but keeps the requested spot stamp', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('bags', ['window-sized']);
    el.dataset = { reqLeft: '1', reqTop: '2', reqVw: '3', reqVh: '4', windowMoved: '1' };
    Object.assign(el.style, {
      left: '10px',
      top: '20px',
      right: 'auto',
      bottom: 'auto',
      transform: 'none',
      width: '500px',
      height: '600px',
    });
    releaseWindowLayout(asEl(el));
    expect(el.style).toEqual({
      left: '',
      top: '',
      right: '',
      bottom: '',
      transform: '',
      width: '',
      height: '',
    });
    expect(el.classList.contains('window-sized')).toBe(false);
    expect(el.dataset).toEqual({ reqLeft: '1', reqTop: '2', reqVw: '3', reqVh: '4' });
  });
});

describe('installWindowLayoutMemory', () => {
  const previousObserver = globalThis.MutationObserver;
  afterEach(() => {
    globalThis.MutationObserver = previousObserver;
  });

  function withFakeObserver() {
    let callback: (() => void) | null = null;
    let disconnected = false;
    globalThis.MutationObserver = class {
      constructor(cb: () => void) {
        callback = cb;
      }
      observe(): void {}
      disconnect(): void {
        disconnected = true;
      }
    } as unknown as typeof MutationObserver;
    return {
      flush: () => callback?.(),
      disconnected: () => disconnected,
    };
  }

  it('restores at install, releases while docked to the bank, and re-places after', () => {
    const observer = withFakeObserver();
    const { doc, body, makeEl } = fakeDoc();
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem(BAGS_WINDOW_LAYOUT_KEY, SAVED_FULL);
    const placed: FakeEl[] = [];
    const stop = installWindowLayoutMemory({
      doc,
      storage,
      scale: 1,
      place: (target) => placed.push(target as unknown as FakeEl),
    });
    expect(el.dataset.windowMoved).toBe('1');
    expect(el.style.width).toBe('520px');

    // The bank opens: the docking pair owns the box now.
    el.style.display = 'flex';
    el.style.left = '900px';
    body.classList.add('bank-open');
    observer.flush();
    expect(el.dataset.windowMoved).toBeUndefined();
    expect(el.style.left).toBe('');
    expect(el.style.width).toBe('');
    expect(el.classList.contains('window-sized')).toBe(false);

    // A second suspending class changes nothing; leaving only one of two keeps it released.
    body.classList.add('market-open');
    observer.flush();
    body.classList.remove('bank-open');
    observer.flush();
    expect(el.dataset.windowMoved).toBeUndefined();
    expect(placed).toEqual([]);

    // The last dock closes with the bags still open: the saved layout comes back.
    body.classList.remove('market-open');
    observer.flush();
    expect(el.dataset.windowMoved).toBe('1');
    expect(el.style.width).toBe('520px');
    expect(placed).toEqual([el]);

    stop();
    expect(observer.disconnected()).toBe(true);
  });

  it('re-stamps a closed window without placing it, and follows a touch switch', () => {
    const observer = withFakeObserver();
    const { doc, body, makeEl } = fakeDoc({ body: ['mobile-touch'] });
    const el = makeEl('bags');
    el.style.display = 'none';
    const storage = new FakeStorage();
    storage.setItem(BAGS_WINDOW_LAYOUT_KEY, SAVED_FULL);
    const placed: unknown[] = [];
    installWindowLayoutMemory({ doc, storage, scale: 1, place: (t) => placed.push(t) });
    // Booted on touch: nothing restored.
    expect(el.dataset.windowMoved).toBeUndefined();

    body.classList.remove('mobile-touch');
    observer.flush();
    expect(el.dataset.windowMoved).toBe('1');
    expect(placed).toEqual([]);

    body.classList.add('mobile-touch');
    observer.flush();
    expect(el.dataset.windowMoved).toBeUndefined();
    expect(el.style.width).toBe('');
  });
});
