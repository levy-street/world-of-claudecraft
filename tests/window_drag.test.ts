import { describe, expect, it } from 'vitest';
import { MapMarkerInteractionController } from '../src/ui/hud/map';
import type { MapGatherNodeMarker } from '../src/ui/map_window_view';
import { installWindowDrag, isWindowDragPreviewMutation } from '../src/ui/window_drag';
import { draggedWindowPosition } from '../src/ui/window_drag_core';
import { stackedWindowsVisible } from '../src/ui/window_stack_state_core';

describe('draggedWindowPosition', () => {
  it('converts visual pointer coordinates into clamped author coordinates', () => {
    expect(
      draggedWindowPosition(
        {
          pointerX: 1_700,
          pointerY: 1_100,
          grabOffsetX: 40,
          grabOffsetY: 30,
        },
        {
          scale: 2,
          viewportWidth: 960,
          viewportHeight: 600,
          windowWidth: 400,
          windowHeight: 300,
          margin: 8,
        },
      ),
    ).toEqual({ left: 552, top: 292 });
  });

  it('converts scaled visual coordinates before an edge clamp is needed', () => {
    expect(
      draggedWindowPosition(
        {
          pointerX: 500,
          pointerY: 300,
          grabOffsetX: 40,
          grabOffsetY: 20,
        },
        {
          scale: 2,
          viewportWidth: 960,
          viewportHeight: 600,
          windowWidth: 400,
          windowHeight: 300,
          margin: 8,
        },
      ),
    ).toEqual({ left: 230, top: 140 });
  });

  it('keeps the window inside every viewport edge', () => {
    const bounds = {
      scale: 1,
      viewportWidth: 1_280,
      viewportHeight: 800,
      windowWidth: 400,
      windowHeight: 300,
      margin: 8,
    };
    expect(
      draggedWindowPosition(
        { pointerX: -100, pointerY: -100, grabOffsetX: 20, grabOffsetY: 20 },
        bounds,
      ),
    ).toEqual({ left: 8, top: 8 });
    expect(
      draggedWindowPosition(
        { pointerX: 5_000, pointerY: 5_000, grabOffsetX: 20, grabOffsetY: 20 },
        bounds,
      ),
    ).toEqual({ left: 872, top: 492 });
  });
});

// Fake DOM harness covering the event-driven drag contract without adding jsdom.
describe('installWindowDrag', () => {
  const setup = (options?: {
    elId?: string;
    windowClasses?: string[];
    isDragHandle?: () => boolean;
    onCommit?(el: HTMLElement, left: number, top: number, rect: DOMRect): void;
  }) => {
    const windowClasses = new Set(['window', 'panel', ...(options?.windowClasses ?? [])]);
    const bodyClasses = new Set<string>();
    let rectReads = 0;
    let currentRect = { left: 100, top: 80, width: 400, height: 300 } as DOMRect;
    let transform = '';
    let transformWrites = 0;
    const style = {
      left: '',
      top: '',
      right: '',
      bottom: '',
      get transform() {
        return transform;
      },
      set transform(value: string) {
        transform = value;
        transformWrites++;
      },
    } as unknown as CSSStyleDeclaration;
    const el = {
      id: options?.elId ?? 'claudium-window',
      dataset: {} as Record<string, string>,
      style,
      classList: {
        add: (name: string) => windowClasses.add(name),
        remove: (name: string) => windowClasses.delete(name),
        contains: (name: string) => windowClasses.has(name),
      },
      clientLeft: 0,
      clientTop: 0,
      clientWidth: 400,
      clientHeight: 300,
      closest: () => null,
      getBoundingClientRect: () => {
        rectReads++;
        return currentRect;
      },
    } as unknown as HTMLElement;
    const captures: number[] = [];
    const handle = {
      closest: (selector: string) => (selector === '.window.panel' ? el : null),
      setPointerCapture: (pointerId: number) => captures.push(pointerId),
    } as unknown as HTMLElement;
    const listeners = new Map<string, ((event: PointerEvent) => void)[]>();
    const documentStub = {
      body: {
        classList: {
          add: (name: string) => bodyClasses.add(name),
          remove: (name: string) => bodyClasses.delete(name),
        },
      },
      addEventListener: (type: string, listener: (event: PointerEvent) => void) => {
        listeners.set(type, [...(listeners.get(type) ?? []), listener]);
      },
      removeEventListener: (type: string, listener: (event: PointerEvent) => void) => {
        listeners.set(
          type,
          (listeners.get(type) ?? []).filter((entry) => entry !== listener),
        );
      },
    } as unknown as Document;
    const frames = new Map<number, FrameRequestCallback>();
    let nextFrame = 1;
    let frameRequests = 0;
    const windowStub = {
      innerWidth: 1_280,
      innerHeight: 800,
    } as unknown as Window & typeof globalThis;
    const previousDocument = globalThis.document;
    const previousWindow = globalThis.window;
    globalThis.document = documentStub;
    globalThis.window = windowStub;

    const commits: Array<{ left: number; top: number; width: number; height: number }> = [];
    let raised = 0;
    let tooltipHides = 0;
    const controller = installWindowDrag({
      getScale: () => 1,
      isDragHandle: options?.isDragHandle ?? (() => true),
      bringToFront: () => raised++,
      hideTooltip: () => tooltipHides++,
      pinWindow: (target) => {
        target.style.left = '100px';
        target.style.top = '80px';
        target.style.transform = 'none';
      },
      commitWindow: (target, left, top, finalRect) => {
        commits.push({ left, top, width: finalRect.width, height: finalRect.height });
        options?.onCommit?.(target, left, top, finalRect);
      },
      requestFrame: (callback) => {
        frameRequests++;
        const id = nextFrame++;
        frames.set(id, callback);
        return id;
      },
      cancelFrame: (id) => frames.delete(id),
    });

    const fire = (type: string, event: Record<string, unknown>) => {
      for (const listener of [...(listeners.get(type) ?? [])]) {
        listener({
          button: 0,
          buttons: 1,
          pointerId: 7,
          pointerType: 'mouse',
          target: handle,
          preventDefault: () => {},
          clientX: 120,
          clientY: 100,
          ...event,
        } as unknown as PointerEvent);
      }
    };
    const flushFrame = () => {
      const pending = [...frames.entries()];
      frames.clear();
      for (const [, callback] of pending) callback(0);
    };
    const restore = () => {
      controller.destroy();
      globalThis.document = previousDocument;
      globalThis.window = previousWindow;
    };

    return {
      bodyClasses,
      captures,
      commits,
      controller,
      el,
      fire,
      frameRequests: () => frameRequests,
      flushFrame,
      rectReads: () => rectReads,
      raised: () => raised,
      restore,
      setRect: (next: DOMRect) => {
        currentRect = next;
      },
      tooltipHides: () => tooltipHides,
      transformWrites: () => transformWrites,
    };
  };

  it('batches live movement into compositor transforms without per-move layout reads', () => {
    const harness = setup();
    try {
      harness.fire('pointerdown', {});
      expect(harness.rectReads()).toBe(2);
      expect(harness.raised()).toBe(1);
      expect(harness.tooltipHides()).toBe(1);
      expect(harness.captures).toEqual([7]);
      expect(harness.el.classList.contains('window-dragging')).toBe(true);
      expect(harness.bodyClasses.has('window-drag-active')).toBe(true);

      harness.fire('pointermove', { clientX: 220, clientY: 180 });
      harness.fire('pointermove', { clientX: 230, clientY: 190 });
      expect(harness.rectReads()).toBe(2);
      expect(harness.frameRequests()).toBe(1);
      expect(harness.el.style.left).toBe('100px');
      expect(harness.el.style.top).toBe('80px');
      expect(harness.el.style.transform).toBe('none');
      const writesBeforeFrame = harness.transformWrites();

      harness.flushFrame();
      expect(harness.el.style.transform).toBe('translate3d(110px, 90px, 0)');
      expect(harness.transformWrites()).toBe(writesBeforeFrame + 1);
      expect(harness.rectReads()).toBe(2);
      expect(harness.commits).toEqual([]);

      harness.fire('pointerup', { clientX: 230, clientY: 190, buttons: 0 });
      expect(harness.rectReads()).toBe(3);
      expect(harness.commits).toEqual([{ left: 210, top: 170, width: 400, height: 300 }]);
      expect(harness.el.style.transform).toBe('none');
      expect(harness.el.classList.contains('window-dragging')).toBe(false);
      expect(harness.bodyClasses.has('window-drag-active')).toBe(false);
    } finally {
      harness.restore();
    }
  });

  it('refreshes cached map marker geometry only after the final window placement', () => {
    let canvasLeft = 100;
    let canvasRectReads = 0;
    const canvas = {
      width: 560,
      height: 560,
      getBoundingClientRect: () => {
        canvasRectReads++;
        return {
          left: canvasLeft,
          top: 50,
          width: 280,
          height: 280,
        } as DOMRect;
      },
    } as HTMLCanvasElement;
    const marker: MapGatherNodeMarker = {
      mx: 140,
      my: 200,
      nodeId: 'node',
      type: 'ore',
      ready: true,
      locked: false,
    };
    const interaction = new MapMarkerInteractionController({
      names: {
        zone: (id) => id,
        dungeon: (id) => id,
        delve: (id) => id,
        station: (type) => type,
        poi: (zoneId, index) => `${zoneId}/${index}`,
        rift: (name) => name,
        npc: (id) => id,
        mob: (id) => id,
        worldQuest: (id) => id,
      },
      npc: () => '',
      navigation: () => '',
      station: () => '',
      service: () => '',
      gather: () => '<div>gather</div>',
      farm: () => '',
      worldQuest: () => '',
      worldBoss: () => '',
      questArea: () => '',
      paint: () => {},
      clearMemo: () => {},
    });
    interaction.gatherNodes = [marker];
    interaction.refreshGeometry(canvas);
    expect(interaction.showAt(canvas, 170, 150)).toBe(true);
    expect(canvasRectReads).toBe(1);

    const harness = setup({
      elId: 'map-window',
      onCommit: (_el, left) => {
        canvasLeft = left;
        interaction.refreshCurrentGeometry();
      },
    });
    try {
      harness.fire('pointerdown', {});
      harness.fire('pointermove', { clientX: 230, clientY: 190 });
      harness.flushFrame();
      expect(canvasRectReads).toBe(1);

      harness.fire('pointerup', { clientX: 230, clientY: 190, buttons: 0 });
      expect(canvasRectReads).toBe(2);
      expect(interaction.showAt(canvas, 170, 150)).toBe(false);
      expect(interaction.showAt(canvas, 280, 150)).toBe(true);
      expect(canvasRectReads).toBe(2);
    } finally {
      harness.restore();
    }
  });

  it('commits the latest pointer position even before its frame callback runs', () => {
    const harness = setup();
    try {
      harness.fire('pointerdown', {});
      harness.fire('pointermove', { clientX: 300, clientY: 240 });
      harness.setRect({ left: 280, top: 220, width: 420, height: 360 } as DOMRect);
      harness.fire('pointerup', { clientX: 300, clientY: 240, buttons: 0 });
      expect(harness.commits).toEqual([{ left: 280, top: 220, width: 420, height: 360 }]);
      harness.flushFrame();
      expect(harness.el.style.transform).toBe('none');
    } finally {
      harness.restore();
    }
  });

  it('schedules and paints a fresh frame after the previous frame was rendered', () => {
    const harness = setup();
    try {
      harness.fire('pointerdown', {});
      harness.fire('pointermove', { clientX: 220, clientY: 180 });
      harness.flushFrame();
      expect(harness.frameRequests()).toBe(1);
      expect(harness.el.style.transform).toBe('translate3d(100px, 80px, 0)');

      harness.fire('pointermove', { clientX: 240, clientY: 200 });
      expect(harness.frameRequests()).toBe(2);
      harness.flushFrame();
      expect(harness.el.style.transform).toBe('translate3d(120px, 100px, 0)');
    } finally {
      harness.restore();
    }
  });

  it('cleans up and commits an active drag on cancellation', () => {
    const harness = setup();
    try {
      harness.fire('pointerdown', {});
      harness.fire('pointermove', { clientX: 260, clientY: 210 });
      harness.flushFrame();
      harness.controller.cancel({} as HTMLElement);
      expect(harness.bodyClasses.has('window-drag-active')).toBe(true);
      harness.controller.cancel(harness.el);
      expect(harness.commits).toEqual([{ left: 240, top: 190, width: 400, height: 300 }]);
      expect(harness.el.style.transform).toBe('none');
      expect(harness.el.classList.contains('window-dragging')).toBe(false);
      expect(harness.bodyClasses.has('window-drag-active')).toBe(false);
    } finally {
      harness.restore();
    }
  });

  it('handles native pointer cancellation through the registered listener', () => {
    const harness = setup();
    try {
      harness.fire('pointerdown', {});
      harness.fire('pointermove', { clientX: 260, clientY: 210 });
      harness.flushFrame();
      harness.fire('pointercancel', { buttons: 0 });
      expect(harness.commits).toEqual([{ left: 240, top: 190, width: 400, height: 300 }]);
      expect(harness.el.style.transform).toBe('none');
      expect(harness.el.classList.contains('window-dragging')).toBe(false);
      expect(harness.bodyClasses.has('window-drag-active')).toBe(false);
    } finally {
      harness.restore();
    }
  });

  it('raises ordinary window clicks but only starts a left-button handle drag', () => {
    const nonHandle = setup({ isDragHandle: () => false });
    try {
      nonHandle.fire('pointerdown', {});
      expect(nonHandle.raised()).toBe(1);
      expect(nonHandle.rectReads()).toBe(0);
      expect(nonHandle.bodyClasses.has('window-drag-active')).toBe(false);
    } finally {
      nonHandle.restore();
    }

    const rightClick = setup();
    try {
      rightClick.fire('pointerdown', { button: 2 });
      expect(rightClick.raised()).toBe(1);
      expect(rightClick.rectReads()).toBe(0);
    } finally {
      rightClick.restore();
    }

    const confirm = setup({ elId: 'confirm-dialog' });
    try {
      confirm.fire('pointerdown', {});
      expect(confirm.raised()).toBe(0);
      expect(confirm.rectReads()).toBe(0);
    } finally {
      confirm.restore();
    }
  });

  // The bag window's NW resize grip sits on its title bar, which is also the
  // drag handle: a press in that corner must leave the move to the resizer.
  it('leaves a press on the NW resize grip to the resizer, but drags from the rest of the title', () => {
    const nwClasses = ['window-resizable', 'window-resizable-nw'];
    // Window at (100,80): the NW band covers (100..118, 80..98) at scale 1.
    const onGrip = setup({ elId: 'bags', windowClasses: nwClasses });
    try {
      onGrip.fire('pointerdown', { clientX: 105, clientY: 85 });
      expect(onGrip.raised()).toBe(1);
      expect(onGrip.el.classList.contains('window-dragging')).toBe(false);
      expect(onGrip.bodyClasses.has('window-drag-active')).toBe(false);
      expect(onGrip.captures).toEqual([]);
    } finally {
      onGrip.restore();
    }

    const offGrip = setup({ elId: 'bags', windowClasses: nwClasses });
    try {
      offGrip.fire('pointerdown', { clientX: 160, clientY: 95 });
      expect(offGrip.el.classList.contains('window-dragging')).toBe(true);
    } finally {
      offGrip.restore();
    }

    // A window without the NW grip still drags from its top-left title corner.
    const plain = setup({ windowClasses: ['window-resizable'] });
    try {
      plain.fire('pointerdown', { clientX: 105, clientY: 85 });
      expect(plain.el.classList.contains('window-dragging')).toBe(true);
    } finally {
      plain.restore();
    }
  });

  // window_layout_memory.ts: the bag window's dropped spot survives a reload.
  it('saves the bag window spot once the drag commits, and nothing for other windows', () => {
    const stored = new Map<string, string>();
    const previousStorage = (globalThis as Record<string, unknown>).localStorage;
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => stored.set(k, v),
    };
    // Mirror hud.ts's commit writer: it stamps the requested spot.
    const stamp = (target: HTMLElement, left: number, top: number) => {
      target.dataset.reqLeft = String(left);
      target.dataset.reqTop = String(top);
      target.dataset.reqVw = '1280';
      target.dataset.reqVh = '800';
    };
    try {
      const bags = setup({ elId: 'bags', onCommit: stamp });
      try {
        bags.fire('pointerdown', {});
        bags.fire('pointermove', { clientX: 230, clientY: 190 });
        expect(stored.size).toBe(0);
        bags.fire('pointerup', { clientX: 230, clientY: 190, buttons: 0 });
        expect(JSON.parse(stored.get('woc_bags_window_layout') ?? 'null')).toEqual({
          left: 210,
          top: 170,
          vw: 1280,
          vh: 800,
        });
      } finally {
        bags.restore();
      }

      stored.clear();
      const other = setup({ elId: 'vendor-window', onCommit: stamp });
      try {
        other.fire('pointerdown', {});
        other.fire('pointermove', { clientX: 230, clientY: 190 });
        other.fire('pointerup', { clientX: 230, clientY: 190, buttons: 0 });
        expect(stored.size).toBe(0);
      } finally {
        other.restore();
      }
    } finally {
      (globalThis as Record<string, unknown>).localStorage = previousStorage;
    }
  });
});

describe('stacked window compositor state', () => {
  it.each([
    [false, false, false],
    [true, false, false],
    [false, true, false],
    [true, true, true],
  ])('uses effects only when both windows are visible', (firstVisible, secondVisible, expected) => {
    expect(stackedWindowsVisible(firstVisible, secondVisible)).toBe(expected);
  });

  it('recognizes only live drag preview style mutations', () => {
    const classes = new Set(['window-dragging']);
    const el = {
      classList: { contains: (name: string) => classes.has(name) },
    } as unknown as HTMLElement;
    expect(isWindowDragPreviewMutation('style', el)).toBe(true);
    expect(isWindowDragPreviewMutation('class', el)).toBe(false);
    classes.clear();
    expect(isWindowDragPreviewMutation('style', el)).toBe(false);
  });
});
