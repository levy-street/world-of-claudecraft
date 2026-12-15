// window_layout_memory(.ts + _core.ts): every managed window keeps the spot and
// size the player dragged or resized it to across a reload, and stands down
// while a touch sheet or a docking pair owns its box. Per the repo testing
// convention this drives a small hand-rolled fake DOM (no jsdom).
import { afterEach, describe, expect, it } from 'vitest';
import {
  installWindowLayoutMemory,
  releaseWindowLayout,
  remembersWindowLayout,
  resetWindowLayouts,
  restoreLateWindowLayout,
  restoreWindowLayout,
  saveWindowLayout,
  UNREMEMBERED_WINDOW_IDS,
  WINDOW_LAYOUT_KEY_PREFIX,
  windowLayoutKey,
  windowLayoutSuspendClasses,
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
    querySelectorAll: () => [...els.values()],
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
const STAMP = { reqLeft: '900', reqTop: '140', reqVw: '1600', reqVh: '900' };
const SAVED_FULL = '{"left":900,"top":140,"vw":1600,"vh":900,"width":520,"height":600}';
const SAVED_SPOT = '{"left":40,"top":50,"vw":1600,"vh":900}';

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

describe('which windows remember, and what suspends them', () => {
  it('keys each window by its id', () => {
    expect(WINDOW_LAYOUT_KEY_PREFIX).toBe('woc_window_layout_');
    expect(windowLayoutKey('bags')).toBe('woc_window_layout_bags');
    expect(windowLayoutKey('quest-log-window')).toBe('woc_window_layout_quest-log-window');
  });

  it('remembers every window with an id except the prompts, popups and self-placing ones', () => {
    const { makeEl } = fakeDoc();
    for (const id of ['bags', 'quest-log-window', 'map-window', 'vendor-window', 'spellbook']) {
      expect(remembersWindowLayout(asEl(makeEl(id))), id).toBe(true);
    }
    expect([...UNREMEMBERED_WINDOW_IDS].sort()).toEqual([
      'confirm-dialog',
      'death-recap-dialog',
      'lockpick-panel',
      'loot-window',
      'mobile-extra-controls',
      'options-menu',
      'profession-tutorial',
      'tutorial-greeting',
    ]);
    for (const id of UNREMEMBERED_WINDOW_IDS) {
      expect(remembersWindowLayout(asEl(makeEl(id))), id).toBe(false);
    }
    expect(remembersWindowLayout(asEl(makeEl('')))).toBe(false);
  });

  it('suspends every window on touch and each docking pair member under its own class', () => {
    expect(windowLayoutSuspendClasses('quest-log-window')).toEqual(['mobile-touch']);
    expect(windowLayoutSuspendClasses('bags')).toEqual([
      'mobile-touch',
      'bank-open',
      'market-open',
    ]);
    expect(windowLayoutSuspendClasses('bank-window')).toEqual([
      'mobile-touch',
      'bank-open',
      'weekly-vault-open',
    ]);
    expect(windowLayoutSuspendClasses('market-window')).toEqual(['mobile-touch', 'market-open']);
    expect(windowLayoutSuspendClasses('quest-dialog')).toEqual(['mobile-touch', 'bc-coach-up']);
    // Inherited Object keys never count as a docking entry.
    expect(windowLayoutSuspendClasses('constructor')).toEqual(['mobile-touch']);
  });
});

describe('saveWindowLayout', () => {
  it('stores the requested spot and the resized box under the window own key', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('quest-log-window', ['window-sized']);
    el.dataset = { ...STAMP };
    el.style.width = '520px';
    el.style.height = '600px';
    const storage = new FakeStorage();
    saveWindowLayout(asEl(el), { storage, resized: true });
    expect([...storage.map.keys()]).toEqual(['woc_window_layout_quest-log-window']);
    expect(JSON.parse(storage.getItem('woc_window_layout_quest-log-window') ?? 'null')).toEqual({
      left: 900,
      top: 140,
      vw: 1600,
      vh: 900,
      width: 520,
      height: 600,
    });
  });

  it('stores only the spot when the window was moved but never resized', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('bags');
    el.dataset = { ...STAMP };
    el.style.width = '520px';
    const storage = new FakeStorage();
    saveWindowLayout(asEl(el), { storage });
    expect(JSON.parse(storage.getItem('woc_window_layout_bags') ?? 'null')).toEqual({
      left: 900,
      top: 140,
      vw: 1600,
      vh: 900,
    });
  });

  it('ignores excluded and unstamped windows, touch, and a docked pair member', () => {
    const storage = new FakeStorage();
    const desk = fakeDoc();
    const loot = desk.makeEl('loot-window');
    loot.dataset = { ...STAMP };
    saveWindowLayout(asEl(loot), { storage });
    saveWindowLayout(asEl(desk.makeEl('bags')), { storage });
    const touch = fakeDoc({ body: ['mobile-touch'] });
    const touchQuest = touch.makeEl('quest-log-window');
    touchQuest.dataset = { ...STAMP };
    saveWindowLayout(asEl(touchQuest), { storage });
    const bank = fakeDoc({ body: ['bank-open'] });
    const dockedBags = bank.makeEl('bags');
    dockedBags.dataset = { ...STAMP };
    saveWindowLayout(asEl(dockedBags), { storage });
    expect(storage.map.size).toBe(0);

    // The same bank-open class leaves an unrelated window free to save.
    const quest = bank.makeEl('quest-log-window');
    quest.dataset = { ...STAMP };
    saveWindowLayout(asEl(quest), { storage });
    expect([...storage.map.keys()]).toEqual(['woc_window_layout_quest-log-window']);
  });

  it('swallows a storage write failure', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('bags');
    el.dataset = { ...STAMP };
    const throwing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => saveWindowLayout(asEl(el), { storage: throwing })).not.toThrow();
  });

  it('a drag after a fitted restore keeps the original size; a resize replaces it', () => {
    const { makeEl } = fakeDoc({ w: 800, h: 500 });
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem(
      'woc_window_layout_bags',
      '{"left":10,"top":10,"vw":1600,"vh":900,"width":1000,"height":700}',
    );
    restoreWindowLayout(asEl(el), { storage, scale: 1 });
    expect(el.style.width).toBe('784px');
    expect(el.style.height).toBe('484px');

    el.dataset.reqLeft = '40';
    saveWindowLayout(asEl(el), { storage });
    expect(JSON.parse(storage.getItem('woc_window_layout_bags') ?? 'null')).toMatchObject({
      left: 40,
      width: 1000,
      height: 700,
    });

    el.style.width = '600px';
    el.style.height = '400px';
    saveWindowLayout(asEl(el), { storage, resized: true });
    saveWindowLayout(asEl(el), { storage });
    expect(JSON.parse(storage.getItem('woc_window_layout_bags') ?? 'null')).toMatchObject({
      width: 600,
      height: 400,
    });
  });
});

describe('restoreWindowLayout', () => {
  it('re-stamps the saved spot and size so the open path places the window there', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('spellbook');
    const storage = new FakeStorage();
    storage.setItem('woc_window_layout_spellbook', SAVED_FULL);
    expect(restoreWindowLayout(asEl(el), { storage, scale: 1 })).toBe(true);
    expect(el.dataset).toEqual({ ...STAMP, windowMoved: '1' });
    expect(el.style.width).toBe('520px');
    expect(el.style.height).toBe('600px');
    expect(el.classList.contains('window-sized')).toBe(true);
  });

  it('restores a moved-only layout without forcing a size', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem('woc_window_layout_bags', SAVED_SPOT);
    restoreWindowLayout(asEl(el), { storage, scale: 1 });
    expect(el.dataset.windowMoved).toBe('1');
    expect(el.dataset.reqLeft).toBe('40');
    expect(el.style.width).toBeUndefined();
    expect(el.classList.contains('window-sized')).toBe(false);
  });

  it('fits the saved size to the current viewport and UI scale', () => {
    const { makeEl } = fakeDoc({ w: 1200, h: 700 });
    const el = makeEl('bags');
    const storage = new FakeStorage();
    storage.setItem(
      'woc_window_layout_bags',
      '{"left":0,"top":0,"vw":2560,"vh":1440,"width":1400,"height":1200}',
    );
    restoreWindowLayout(asEl(el), { storage, scale: 2 });
    // 1200/2 - 2*8 = 584 wide, 700/2 - 2*8 = 334 tall (author space).
    expect(el.style.width).toBe('584px');
    expect(el.style.height).toBe('334px');
  });

  it('leaves the window untouched when suspended, excluded, corrupt, or without storage', () => {
    const storage = new FakeStorage();
    storage.setItem('woc_window_layout_bags', SAVED_FULL);
    storage.setItem('woc_window_layout_options-menu', SAVED_FULL);
    for (const cls of windowLayoutSuspendClasses('bags')) {
      const suspended = fakeDoc({ body: [cls] });
      const el = suspended.makeEl('bags');
      expect(restoreWindowLayout(asEl(el), { storage, scale: 1 }), cls).toBe(false);
      expect(el.dataset).toEqual({});
    }
    const desk = fakeDoc();
    const options = desk.makeEl('options-menu');
    expect(restoreWindowLayout(asEl(options), { storage, scale: 1 })).toBe(false);
    expect(options.dataset).toEqual({});

    const el = desk.makeEl('bags');
    const corrupt = new FakeStorage();
    corrupt.setItem('woc_window_layout_bags', '{oops');
    expect(restoreWindowLayout(asEl(el), { storage: corrupt, scale: 1 })).toBe(false);
    expect(restoreWindowLayout(asEl(el), { storage: null })).toBe(false);
    expect(el.dataset).toEqual({});
    expect(el.classList.contains('window-sized')).toBe(false);
  });

  it('restores a late-added window once, never again for the same element', () => {
    const { makeEl } = fakeDoc();
    const el = makeEl('mailbox-window');
    const storage = new FakeStorage();
    storage.setItem('woc_window_layout_mailbox-window', SAVED_SPOT);
    restoreLateWindowLayout(asEl(el), { storage, scale: 1 });
    expect(el.dataset.reqLeft).toBe('40');
    // A later in-session move must survive a repeat call from the observer.
    el.dataset.reqLeft = '300';
    restoreLateWindowLayout(asEl(el), { storage, scale: 1 });
    expect(el.dataset.reqLeft).toBe('300');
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

describe('resetWindowLayouts', () => {
  it('forgets every remembered layout and snaps the windows back to their defaults', () => {
    const { doc, makeEl } = fakeDoc();
    const quest = makeEl('quest-log-window', ['window-sized']);
    quest.dataset = { ...STAMP, windowMoved: '1' };
    Object.assign(quest.style, { left: '900px', top: '140px', width: '520px', height: '600px' });
    const options = makeEl('options-menu');
    options.dataset = { windowMoved: '1' };
    options.style.left = '300px';
    const stored = new Map([
      ['woc_window_layout_quest-log-window', SAVED_FULL],
      ['woc_window_layout_bags', SAVED_SPOT],
      ['woc_unrelated', 'x'],
    ]);
    makeEl('bags');
    resetWindowLayouts({ doc, storage: { removeItem: (k: string) => stored.delete(k) } });
    expect([...stored.keys()]).toEqual(['woc_unrelated']);
    expect(quest.dataset.windowMoved).toBeUndefined();
    expect(quest.style.left).toBe('');
    expect(quest.style.width).toBe('');
    expect(quest.classList.contains('window-sized')).toBe(false);
    // The options menu places itself: the reset leaves it where it is.
    expect(options.dataset.windowMoved).toBe('1');
    expect(options.style.left).toBe('300px');
  });

  it('still releases the windows when storage is unavailable', () => {
    const { doc, makeEl } = fakeDoc();
    const quest = makeEl('quest-log-window');
    quest.dataset = { windowMoved: '1' };
    resetWindowLayouts({ doc, storage: null });
    expect(quest.dataset.windowMoved).toBeUndefined();
    expect(() => resetWindowLayouts({ doc: null })).not.toThrow();
  });
});

describe('installWindowLayoutMemory', () => {
  const previousObserver = globalThis.MutationObserver;
  const teardowns: Array<() => void> = [];
  afterEach(() => {
    for (const stop of teardowns.splice(0)) stop();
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
    return { flush: () => callback?.(), disconnected: () => disconnected };
  }

  it('restores every remembered window at install, and only those with a saved layout', () => {
    withFakeObserver();
    const { doc, makeEl } = fakeDoc();
    const quest = makeEl('quest-log-window');
    const talents = makeEl('talents-window');
    const options = makeEl('options-menu');
    const storage = new FakeStorage();
    storage.setItem('woc_window_layout_quest-log-window', SAVED_FULL);
    storage.setItem('woc_window_layout_options-menu', SAVED_FULL);
    teardowns.push(installWindowLayoutMemory({ doc, storage, scale: 1, place: () => {} }));
    expect(quest.dataset.windowMoved).toBe('1');
    expect(quest.style.width).toBe('520px');
    expect(talents.dataset.windowMoved).toBeUndefined();
    expect(options.dataset.windowMoved).toBeUndefined();
  });

  it('releases a docked member while the bank is open and re-places it after', () => {
    const observer = withFakeObserver();
    const { doc, body, makeEl } = fakeDoc();
    const bags = makeEl('bags');
    const quest = makeEl('quest-log-window');
    const storage = new FakeStorage();
    storage.setItem('woc_window_layout_bags', SAVED_FULL);
    storage.setItem('woc_window_layout_quest-log-window', SAVED_SPOT);
    const placed: FakeEl[] = [];
    const stop = installWindowLayoutMemory({
      doc,
      storage,
      scale: 1,
      isOpen: () => true,
      place: (target) => placed.push(target as unknown as FakeEl),
    });
    teardowns.push(stop);

    bags.style.left = '900px';
    body.classList.add('bank-open');
    observer.flush();
    expect(bags.dataset.windowMoved).toBeUndefined();
    expect(bags.style.left).toBe('');
    expect(bags.style.width).toBe('');
    // The quest log is no docking member: the bank leaves it alone.
    expect(quest.dataset.windowMoved).toBe('1');

    // Swapping one dock for another keeps the bags released.
    body.classList.add('market-open');
    observer.flush();
    body.classList.remove('bank-open');
    observer.flush();
    expect(bags.dataset.windowMoved).toBeUndefined();
    expect(placed).toEqual([]);

    body.classList.remove('market-open');
    observer.flush();
    expect(bags.dataset.windowMoved).toBe('1');
    expect(bags.style.width).toBe('520px');
    expect(placed).toEqual([bags]);

    stop();
    expect(observer.disconnected()).toBe(true);
  });

  it('follows a touch switch for every window and re-stamps a closed one without placing it', () => {
    const observer = withFakeObserver();
    const { doc, body, makeEl } = fakeDoc();
    const quest = makeEl('quest-log-window');
    const storage = new FakeStorage();
    storage.setItem('woc_window_layout_quest-log-window', SAVED_FULL);
    const placed: unknown[] = [];
    teardowns.push(
      installWindowLayoutMemory({
        doc,
        storage,
        scale: 1,
        isOpen: () => false,
        place: (t) => placed.push(t),
      }),
    );
    body.classList.add('mobile-touch');
    observer.flush();
    expect(quest.dataset.windowMoved).toBeUndefined();
    expect(quest.style.width).toBe('');

    body.classList.remove('mobile-touch');
    observer.flush();
    expect(quest.dataset.windowMoved).toBe('1');
    expect(quest.style.width).toBe('520px');
    expect(placed).toEqual([]);
  });

  it('starts tracking a window once its first gesture saves it', () => {
    const observer = withFakeObserver();
    const { doc, body, makeEl } = fakeDoc();
    const bags = makeEl('bags');
    const storage = new FakeStorage();
    teardowns.push(
      installWindowLayoutMemory({ doc, storage, scale: 1, isOpen: () => true, place: () => {} }),
    );
    // First drag this session: the hud stamps the spot, the drag end saves it.
    bags.dataset = { ...STAMP, windowMoved: '1' };
    bags.style.left = '900px';
    saveWindowLayout(asEl(bags), { storage });
    body.classList.add('bank-open');
    observer.flush();
    expect(bags.dataset.windowMoved).toBeUndefined();
    expect(bags.style.left).toBe('');
  });

  it('is a no-op without a document or storage', () => {
    withFakeObserver();
    expect(() =>
      installWindowLayoutMemory({ doc: null, storage: new FakeStorage(), place: () => {} })(),
    ).not.toThrow();
    const { doc, makeEl } = fakeDoc();
    const el = makeEl('bags');
    installWindowLayoutMemory({ doc, storage: null, place: () => {} })();
    expect(el.dataset).toEqual({});
  });
});
