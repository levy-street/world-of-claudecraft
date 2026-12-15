// @vitest-environment happy-dom
//
// Rift Feather Glider canopy, client side: the glider view-core, the canopy
// painter (through a recording 2D context, since the test DOM has no canvas
// backend), the shared heraldry window opened on the glider spec, the bag
// menu's Customize Glider row, and the 3D glider: its pure layout core and
// the per-frame sync the renderer's entity loop drives (built while the body
// wears the glider aura, revealed through the compile gate, rebuilt on a
// design change, dropped on landing or death).

import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { weaponStowedOverlay } from '../src/render/characters/anim_state';
import {
  CANOPY_POOL_IDLE_MAX,
  canopyPoolSnapshot,
  type RiftGliderView,
  syncRiftGlider,
} from '../src/render/rift_glider';
import {
  canopyLift,
  canopyPoint,
  GLIDER_REF_HEIGHT,
  gliderFrameLayout,
  gliderRootY,
  gliderScaleFor,
} from '../src/render/rift_glider_core';
import { GLIDER_FRAMES, GLIDER_SHAPES } from '../src/sim/content/glider_heraldry';
import {
  STANDARD_EMBLEMS,
  STANDARD_PATTERNS,
  STANDARD_TINCTURES,
} from '../src/sim/content/standard_heraldry';
import { ITEMS } from '../src/sim/data';
import {
  DEFAULT_GLIDER_DESIGN,
  DEFAULT_GLIDER_DESIGN_PACKED,
  decodeGliderDesign,
  encodeGliderDesign,
  type GliderDesign,
} from '../src/sim/glider_heraldry';
import { BagItemActionMenu } from '../src/ui/bag_item_action_menu';
import { bagItemContextActions } from '../src/ui/bag_item_context_menu';
import {
  GLIDER_RIB_TIPS,
  paintGliderCanopy,
  paintGliderPreview,
  paintGliderTile,
} from '../src/ui/glider_heraldry_canvas';
import { HeraldryWindowController } from '../src/ui/hud/heraldry';
import {
  buildGliderSections,
  randomGliderHeraldry,
} from '../src/ui/hud/heraldry/glider_heraldry_view';
import { t } from '../src/ui/i18n';
import type { IWorld } from '../src/world_api';

/** A 2D context that records every call and accepts every property. */
function recordingCtx(): { ctx: CanvasRenderingContext2D; calls: string[] } {
  const calls: string[] = [];
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy(
    {},
    {
      get: (_t, prop: string) => {
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
          return () => {
            calls.push(prop);
            return gradient;
          };
        }
        return (..._args: unknown[]) => {
          calls.push(prop);
        };
      },
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

const CUSTOM: GliderDesign = {
  shape: GLIDER_SHAPES.findIndex((s) => s.id === 'featherwing'),
  field: STANDARD_TINCTURES.findIndex((t) => t.id === 'ember'),
  accent: STANDARD_TINCTURES.findIndex((t) => t.id === 'sable'),
  pattern: STANDARD_PATTERNS.indexOf('perPale'),
  emblem: STANDARD_EMBLEMS.indexOf('flame'),
  emblemColor: STANDARD_TINCTURES.findIndex((t) => t.id === 'gold'),
  frame: GLIDER_FRAMES.findIndex((f) => f.id === 'brass'),
};

describe('glider view-core', () => {
  it('lists one section per design field with every option labelled', () => {
    const sections = buildGliderSections(CUSTOM);
    expect(sections.map((s) => s.field).sort()).toEqual(Object.keys(DEFAULT_GLIDER_DESIGN).sort());
    for (const section of sections) {
      expect(section.selected).toBe(CUSTOM[section.field]);
      expect(t(section.titleKey)).not.toBe(section.titleKey);
      for (const option of section.options) {
        expect(option.labelKey, `${section.field}:${option.id}`).toBeTruthy();
        expect(t(option.labelKey)).not.toBe(option.labelKey);
      }
    }
    const shapes = sections.find((s) => s.field === 'shape');
    expect(shapes?.options.map((o) => o.id)).toEqual(GLIDER_SHAPES.map((s) => s.id));
    const frames = sections.find((s) => s.field === 'frame');
    expect(frames?.options.map((o) => o.id)).toEqual(GLIDER_FRAMES.map((f) => f.id));
  });

  it('randomize always yields a valid canopy with a visible emblem', () => {
    let seed = 1;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 300; i++) {
      const design = randomGliderHeraldry(next);
      expect(decodeGliderDesign(encodeGliderDesign(design))).toEqual(design);
      expect(design.emblem).toBeGreaterThan(0);
      expect(design.emblemColor).not.toBe(design.field);
    }
    // Every field at its extremes, including a source that returns ~1.
    expect(decodeGliderDesign(encodeGliderDesign(randomGliderHeraldry(() => 0.9999999)))).not.toBe(
      null,
    );
    const constant = randomGliderHeraldry(() => 0);
    expect(constant.emblemColor).not.toBe(constant.field);
  });
});

describe('canopy painter', () => {
  it('paints every shape, division and emblem clipped, with no flag fold', () => {
    for (let shape = 0; shape < GLIDER_SHAPES.length; shape++) {
      for (let pattern = 0; pattern < STANDARD_PATTERNS.length; pattern++) {
        const { ctx, calls } = recordingCtx();
        paintGliderCanopy(ctx, { ...CUSTOM, shape, pattern }, 240, 100);
        expect(calls).toContain('clip');
        expect(calls.filter((c) => c === 'save').length).toBe(
          calls.filter((c) => c === 'restore').length,
        );
        // The standard's hoist-to-fly fold would shade one wing darker.
        expect(calls).not.toContain('createLinearGradient');
      }
    }
    // One stroke per rib, fanned from the nose.
    expect(GLIDER_RIB_TIPS.length).toBeGreaterThan(0);
    for (const tip of GLIDER_RIB_TIPS) {
      expect(GLIDER_RIB_TIPS.some((other) => Math.abs(other - (1 - tip)) < 1e-9)).toBe(true);
    }
  });

  it('paints every option tile and the whole preview', () => {
    const counts = {
      shape: GLIDER_SHAPES.length,
      tincture: STANDARD_TINCTURES.length,
      pattern: STANDARD_PATTERNS.length,
      emblem: STANDARD_EMBLEMS.length,
      frame: GLIDER_FRAMES.length,
    } as const;
    for (const [kind, n] of Object.entries(counts) as [keyof typeof counts, number][]) {
      for (let i = 0; i < n; i++) {
        const { ctx, calls } = recordingCtx();
        paintGliderTile(ctx, kind, i, CUSTOM, 64);
        expect(calls[0]).toBe('clearRect');
        expect(calls.length, `${kind}:${i}`).toBeGreaterThan(1);
      }
    }
    for (let shape = 0; shape < GLIDER_SHAPES.length; shape++) {
      const { ctx, calls } = recordingCtx();
      paintGliderPreview(ctx, { ...CUSTOM, shape }, 360, 480);
      expect(calls[0]).toBe('clearRect');
      expect(calls).toContain('clip');
    }
  });
});

describe('the heraldry window on the glider', () => {
  type DesignSpy = ReturnType<typeof vi.fn<(d: number) => void>>;
  let root: HTMLElement;
  let world: { setStandardDesign: DesignSpy; setGliderDesign: DesignSpy };
  let controller: HeraldryWindowController;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);
    world = { setStandardDesign: vi.fn(), setGliderDesign: vi.fn() };
    controller = new HeraldryWindowController({
      root: () => root,
      world: () => world,
      closeOthers: vi.fn(),
      captureFocus: () => null,
      restoreFocus: vi.fn(),
      random: () => 0.5,
    });
  });
  afterEach(() => root.remove());

  const radios = (field: string): HTMLButtonElement[] => [
    ...root.querySelectorAll<HTMLButtonElement>(
      `[aria-labelledby="std-heraldry-label-${field}"] [role="radio"]`,
    ),
  ];
  const checkedIndex = (field: string): number =>
    radios(field).findIndex((r) => r.getAttribute('aria-checked') === 'true');
  const button = (key: string): HTMLButtonElement => {
    const found = root.querySelector<HTMLButtonElement>(`[data-focus-key="${key}"]`);
    if (!found) throw new Error(`no ${key}`);
    return found;
  };

  it('opens on the saved canopy, titled for the glider, with a frame section', () => {
    controller.openGlider(encodeGliderDesign(CUSTOM));
    expect(controller.specId).toBe('glider');
    expect(root.dataset.heraldry).toBe('glider');
    expect(root.textContent).toContain(t('hudChrome.gliderHeraldry.title'));
    expect(root.querySelectorAll('[role="radiogroup"]')).toHaveLength(7);
    expect(checkedIndex('frame')).toBe(CUSTOM.frame);
    expect(radios('shape')).toHaveLength(GLIDER_SHAPES.length);
    expect(radios('finial')).toHaveLength(0);
  });

  it('a never-chosen or stale canopy opens on the default', () => {
    controller.openGlider(undefined);
    expect(controller.draftDesign).toEqual(DEFAULT_GLIDER_DESIGN);
    controller.openGlider(2 ** 40);
    expect(controller.draftDesign).toEqual(DEFAULT_GLIDER_DESIGN);
  });

  it('Apply sends the canopy through setGliderDesign only, once', () => {
    controller.openGlider(encodeGliderDesign(DEFAULT_GLIDER_DESIGN));
    radios('frame')[CUSTOM.frame].click();
    radios('shape')[CUSTOM.shape].click();
    expect(world.setGliderDesign).not.toHaveBeenCalled();
    button('apply').click();
    expect(world.setGliderDesign).toHaveBeenCalledExactlyOnceWith(
      encodeGliderDesign({ ...DEFAULT_GLIDER_DESIGN, frame: CUSTOM.frame, shape: CUSTOM.shape }),
    );
    expect(world.setStandardDesign).not.toHaveBeenCalled();
    expect(controller.isOpen).toBe(false);
  });

  it('reopening on the standard swaps the spec back (one window, two heraldries)', () => {
    controller.openGlider(encodeGliderDesign(CUSTOM));
    controller.open(undefined);
    expect(controller.specId).toBe('standard');
    expect(radios('frame')).toHaveLength(0);
    expect(radios('finial').length).toBeGreaterThan(0);
    button('apply').click();
    expect(world.setStandardDesign).toHaveBeenCalledOnce();
    expect(world.setGliderDesign).not.toHaveBeenCalled();
  });

  it('Randomize and Reset only change the glider draft', () => {
    controller.openGlider(encodeGliderDesign(CUSTOM));
    button('reset').click();
    expect(controller.draftDesign).toEqual(DEFAULT_GLIDER_DESIGN);
    button('randomize').click();
    expect(controller.draftDesign).toEqual(randomGliderHeraldry(() => 0.5));
    expect(world.setGliderDesign).not.toHaveBeenCalled();
  });
});

describe('bag menu Customize Glider row', () => {
  const gliderDef = ITEMS.rift_feather_glider;

  it('the glider offers it right under Use; the standard keeps its own row', () => {
    const rows = bagItemContextActions(gliderDef, 'rift_feather_glider').map((r) => r.id);
    expect(rows.slice(0, 2)).toEqual(['default', 'customizeGlider']);
    expect(rows).not.toContain('customizeHeraldry');
    expect(t('hudChrome.itemMenu.customizeGlider')).not.toBe('hudChrome.itemMenu.customizeGlider');
    const standardRows = bagItemContextActions(
      ITEMS.dawn_battle_standard,
      'dawn_battle_standard',
    ).map((r) => r.id);
    expect(standardRows).not.toContain('customizeGlider');
  });

  function menuWith(openHeraldry?: (kind: 'standard' | 'glider') => void) {
    const el = document.createElement('div');
    let activate: (act: string) => void = () => {};
    const menu = new BagItemActionMenu({
      world: () => ({ inventory: [] }) as unknown as IWorld,
      ctxMenu: {
        element: () => el,
        place: () => {},
        bind: (onActivate) => {
          activate = onActivate;
        },
      },
      confirmDialog: () => {},
      slotName: () => '',
      isMobileLayout: () => false,
      afterAction: () => {},
      ...(openHeraldry ? { openHeraldry } : {}),
    });
    menu.open(
      gliderDef,
      'rift_feather_glider',
      { index: -1, refuseNotHeld: () => {} },
      0,
      0,
      () => {},
    );
    return { el, activate: (act: string) => activate(act) };
  }

  it('opens the glider window and closes the menu', () => {
    const open = vi.fn();
    const { el, activate } = menuWith(open);
    expect(el.innerHTML).toContain(t('hudChrome.itemMenu.customizeGlider'));
    activate('customizeGlider');
    expect(open).toHaveBeenCalledExactlyOnceWith('glider');
    expect(el.style.display).toBe('none');
  });

  it('is not offered where no window can be opened', () => {
    const { el } = menuWith(undefined);
    expect(el.innerHTML).not.toContain(t('hudChrome.itemMenu.customizeGlider'));
  });
});

describe('3D glider layout core', () => {
  it('fits the glider to the body, clamped', () => {
    expect(gliderScaleFor(GLIDER_REF_HEIGHT)).toBe(1);
    expect(gliderScaleFor(0.5)).toBe(0.6);
    expect(gliderScaleFor(10)).toBe(1.6);
    expect(gliderScaleFor(Number.NaN)).toBe(1);
    expect(gliderRootY(2)).toBeGreaterThan(2); // the canopy rides over the head
  });

  it('flies nose forward with the right wing on the right (+z forward, right is -x)', () => {
    const nose = canopyPoint(0.5, 0, 3, 2);
    const tail = canopyPoint(0.5, 1, 3, 2);
    expect(nose.z).toBeGreaterThan(tail.z);
    expect(canopyPoint(1, 0.5, 3, 2).x).toBeLessThan(0); // painted right wingtip
    expect(canopyPoint(0, 0.5, 3, 2).x).toBeGreaterThan(0);
  });

  it('lifts symmetrically, tips up, held flat at the nose on the keel', () => {
    expect(canopyLift(0.5, 0)).toBe(0);
    for (let u = 0; u <= 0.5; u += 0.05) {
      for (let v = 0; v <= 1; v += 0.25) {
        expect(canopyLift(u, v)).toBeCloseTo(canopyLift(1 - u, v), 10);
      }
    }
    expect(canopyLift(0, 0)).toBeGreaterThan(canopyLift(0.5, 0));
  });

  it('hangs the control bar below the keel, in front, at the hands', () => {
    for (const shape of GLIDER_SHAPES) {
      const f = gliderFrameLayout(shape.w, shape.h);
      expect(f.barLeft.y).toBeLessThan(f.apex.y - 0.8);
      expect(f.barLeft.z).toBeGreaterThan(f.apex.z);
      expect(f.barLeft.x).toBeCloseTo(-f.barRight.x);
      // Hand height for a reference body: between the waist and the head.
      const handY = gliderRootY(GLIDER_REF_HEIGHT) + f.barLeft.y;
      expect(handY).toBeGreaterThan(GLIDER_REF_HEIGHT * 0.5);
      expect(handY).toBeLessThan(GLIDER_REF_HEIGHT);
      // Spars ride under the sail.
      expect(f.keel[0].y).toBeLessThan(canopyLift(0.5, 0.02));
    }
  });
});

describe('3D glider sync (the renderer entity loop)', () => {
  function view(): RiftGliderView {
    return { riftGliderVisual: null, riderAnchor: new THREE.Group(), height: 2 };
  }
  function host() {
    return { gateSwapOnCompile: vi.fn<(root: THREE.Object3D) => void>(), lowGfx: () => true };
  }

  it('builds only while gliding, under the rider anchor, through the compile gate', () => {
    const v = view();
    const h = host();
    const pilot = { dead: false, gliderDesign: undefined };
    syncRiftGlider(v, pilot, false, h, null);
    expect(v.riftGliderVisual).toBeNull();
    syncRiftGlider(v, pilot, true, h, null);
    const glider = v.riftGliderVisual;
    expect(glider?.root.parent).toBe(v.riderAnchor);
    expect(h.gateSwapOnCompile).toHaveBeenCalledExactlyOnceWith(glider?.root);
    expect(glider?.root.position.y).toBeCloseTo(gliderRootY(2));
    // Canopy plus five spars (keel, crossbar, two struts, control bar), and the two
    // empty grip nodes the hands close on.
    const kids = glider?.root.children ?? [];
    expect(kids.filter((c) => c instanceof THREE.Mesh)).toHaveLength(6);
    expect(kids).toHaveLength(8);
    // Steady state: no rebuild, no second gate.
    syncRiftGlider(v, pilot, true, h, null);
    expect(v.riftGliderVisual).toBe(glider);
    expect(h.gateSwapOnCompile).toHaveBeenCalledOnce();
  });

  it('drops the glider on landing and on death, handing its canopy back to the pool', () => {
    for (const end of ['landed', 'died'] as const) {
      const v = view();
      const h = host();
      syncRiftGlider(v, { dead: false, gliderDesign: undefined }, true, h, null);
      const glider = v.riftGliderVisual;
      const key = `${DEFAULT_GLIDER_DESIGN_PACKED}:low`;
      const refs = () => canopyPoolSnapshot().find((e) => e.key === key)?.refs;
      const worn = refs() ?? 0;
      expect(worn, end).toBeGreaterThan(0);
      syncRiftGlider(
        v,
        { dead: end === 'died', gliderDesign: undefined },
        end !== 'landed',
        h,
        null,
      );
      expect(v.riftGliderVisual, end).toBeNull();
      expect(glider?.root.parent, end).toBeNull();
      expect(refs(), end).toBe(worn - 1); // released, kept warm for the next glide
    }
  });

  it('pools canopies: one painted material per design, idle ones kept warm, the oldest freed', () => {
    const h = host();
    const disposed = new Map<string, ReturnType<typeof vi.fn>>();
    const designs = Array.from({ length: CANOPY_POOL_IDLE_MAX + 3 }, (_, i) =>
      encodeGliderDesign({ ...CUSTOM, field: i % STANDARD_TINCTURES.length, frame: (i >> 4) % 5 }),
    );
    const firstKey = `${designs[0]}:low`;
    // Two gliders in one design share one material.
    const a = view();
    const b = view();
    syncRiftGlider(a, { dead: false, gliderDesign: designs[0] }, true, h, null);
    syncRiftGlider(b, { dead: false, gliderDesign: designs[0] }, true, h, null);
    const canopyMat = (v: RiftGliderView): THREE.Material => {
      const mesh = v.riftGliderVisual?.root.children[0];
      if (!(mesh instanceof THREE.Mesh)) throw new Error('no canopy');
      return mesh.material as THREE.Material;
    };
    const matA = canopyMat(a);
    expect(canopyMat(b)).toBe(matA);
    const firstDisposed = vi.fn();
    matA.addEventListener('dispose', firstDisposed);
    disposed.set(firstKey, firstDisposed);
    // Landing one keeps it worn by the other; landing both leaves it idle, not freed.
    syncRiftGlider(a, { dead: false, gliderDesign: designs[0] }, false, h, null);
    expect(canopyPoolSnapshot().find((e) => e.key === firstKey)?.refs).toBe(1);
    syncRiftGlider(b, { dead: false, gliderDesign: designs[0] }, false, h, null);
    expect(canopyPoolSnapshot().find((e) => e.key === firstKey)?.refs).toBe(0);
    expect(firstDisposed).not.toHaveBeenCalled();
    // Gliding in enough other designs pushes the oldest idle one out.
    for (const design of designs.slice(1)) {
      const v = view();
      syncRiftGlider(v, { dead: false, gliderDesign: design }, true, h, null);
      syncRiftGlider(v, { dead: false, gliderDesign: design }, false, h, null);
    }
    const idle = canopyPoolSnapshot().filter((e) => e.refs === 0);
    expect(idle.length).toBeLessThanOrEqual(CANOPY_POOL_IDLE_MAX);
    expect(canopyPoolSnapshot().some((e) => e.key === firstKey)).toBe(false);
    expect(firstDisposed).toHaveBeenCalledOnce();
  });

  it('a canopy change mid-flight rebuilds in the new design', () => {
    const v = view();
    const h = host();
    syncRiftGlider(v, { dead: false, gliderDesign: undefined }, true, h, null);
    const before = v.riftGliderVisual;
    const packed = encodeGliderDesign(CUSTOM);
    syncRiftGlider(v, { dead: false, gliderDesign: packed }, true, h, null);
    expect(v.riftGliderVisual).not.toBe(before);
    expect(v.riftGliderVisual?.design).toBe(packed);
    expect(before?.root.parent).toBeNull();
    expect(h.gateSwapOnCompile).toHaveBeenCalledTimes(2);
  });

  it('the canopy sheet spans the shape, nose forward, with the shared geometry reused', () => {
    const a = view();
    const b = view();
    syncRiftGlider(a, { dead: false, gliderDesign: undefined }, true, host(), null);
    syncRiftGlider(b, { dead: false, gliderDesign: undefined }, true, host(), null);
    const canopyA = a.riftGliderVisual?.root.children[0] as THREE.Mesh;
    const canopyB = b.riftGliderVisual?.root.children[0] as THREE.Mesh;
    expect(canopyA.geometry).toBe(canopyB.geometry); // one sheet per shape
    expect(canopyA.material).toBe(canopyB.material); // one design, one pooled canopy
    canopyA.geometry.computeBoundingBox();
    const box = canopyA.geometry.boundingBox as THREE.Box3;
    const shape = GLIDER_SHAPES[DEFAULT_GLIDER_DESIGN.shape];
    expect(box.max.x - box.min.x).toBeCloseTo(shape.w, 5);
    expect(box.max.z - box.min.z).toBeCloseTo(shape.h, 5);
  });
});

describe('the pilot: both hands on the bar, weapon holstered', () => {
  it('hands the bar ends to the rig while gliding and lets go on landing', () => {
    const v: RiftGliderView = { riftGliderVisual: null, riderAnchor: new THREE.Group(), height: 2 };
    const h = { gateSwapOnCompile: vi.fn<(root: THREE.Object3D) => void>(), lowGfx: () => true };
    const setBarHold = vi.fn<(l: THREE.Object3D | null, r: THREE.Object3D | null) => void>();
    const pilot = { setBarHold };
    syncRiftGlider(v, { dead: false, gliderDesign: undefined }, true, h, pilot);
    const grips = v.riftGliderVisual?.grips;
    expect(setBarHold).toHaveBeenLastCalledWith(grips?.left, grips?.right);
    // the grips ride the glider (so they follow it), on the bar: the character's left is +x
    expect(grips?.left.parent).toBe(v.riftGliderVisual?.root);
    expect(grips?.left.position.x).toBeGreaterThan(0);
    expect(grips?.right.position.x).toBeCloseTo(-(grips?.left.position.x ?? 0));
    const shape = GLIDER_SHAPES[DEFAULT_GLIDER_DESIGN.shape];
    const bar = gliderFrameLayout(shape.w, shape.h).barLeft;
    expect(grips?.left.position.y).toBeCloseTo(bar.y);
    expect(Math.abs(grips?.left.position.x ?? 0)).toBeLessThan(bar.x); // inside the struts
    syncRiftGlider(v, { dead: false, gliderDesign: undefined }, false, h, pilot);
    expect(setBarHold).toHaveBeenLastCalledWith(null, null);
  });

  it('gliding holsters the weapon as an overlay, never a write to the sheathe choice', () => {
    expect(weaponStowedOverlay(false, false, false, false, true)).toBe(true);
    expect(weaponStowedOverlay(true, false, false, false, true)).toBe(true);
    // landing restores exactly what the player had drawn
    expect(weaponStowedOverlay(false, false, false, false, false)).toBe(false);
  });
});
