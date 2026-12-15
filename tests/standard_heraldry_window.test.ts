// @vitest-environment happy-dom
//
// Banner Heraldry window (src/ui/hud/heraldry/): the pure view-core, the
// shared cloth painter (driven through a recording 2D context, since the
// test DOM has no canvas backend), the controller's visit / Apply / world
// identity contract, and the right-click entry in src/game/interactions.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlePickedEntity, type PickInteractionHud } from '../src/game/interactions';
import {
  clothAnchor,
  clothRipple,
  DAWN_STANDARD_FINIAL_H,
  DAWN_STANDARD_POLE_H,
  dawnStandardHeight,
} from '../src/render/dawn_standard_core';
import {
  STANDARD_EMBLEMS,
  STANDARD_FINIALS,
  STANDARD_PATTERNS,
  STANDARD_SHAPES,
  STANDARD_TINCTURES,
} from '../src/sim/content/standard_heraldry';
import { ITEMS } from '../src/sim/data';
import {
  DEFAULT_STANDARD_DESIGN,
  decodeStandardDesign,
  encodeStandardDesign,
  type StandardDesign,
} from '../src/sim/standard_heraldry';
import type { Entity } from '../src/sim/types';
import { BagItemActionMenu } from '../src/ui/bag_item_action_menu';
import { bagItemContextActions } from '../src/ui/bag_item_context_menu';
import { HeraldryWindowController } from '../src/ui/hud/heraldry';
import {
  buildHeraldrySections,
  randomHeraldry,
  withHeraldryField,
} from '../src/ui/hud/heraldry/standard_heraldry_view';
import { t } from '../src/ui/i18n';
import {
  clothPixelSize,
  paintHeraldryTile,
  paintStandardCloth,
  paintStandardPreview,
} from '../src/ui/standard_heraldry_canvas';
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
          return () => gradient;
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

const CUSTOM: StandardDesign = {
  shape: 3,
  field: 3,
  accent: 1,
  pattern: STANDARD_PATTERNS.indexOf('chevron'),
  emblem: STANDARD_EMBLEMS.indexOf('tower'),
  emblemColor: 0,
  finial: 3,
};

describe('view-core', () => {
  it('lists one section per design field with every option labelled', () => {
    const sections = buildHeraldrySections(CUSTOM);
    expect(sections.map((s) => s.field)).toEqual([
      'shape',
      'field',
      'pattern',
      'accent',
      'emblem',
      'emblemColor',
      'finial',
    ]);
    const lengths = [
      STANDARD_SHAPES.length,
      STANDARD_TINCTURES.length,
      STANDARD_PATTERNS.length,
      STANDARD_TINCTURES.length,
      STANDARD_EMBLEMS.length,
      STANDARD_TINCTURES.length,
      STANDARD_FINIALS.length,
    ];
    sections.forEach((s, i) => {
      expect(s.options).toHaveLength(lengths[i]);
      expect(s.selected).toBe(CUSTOM[s.field]);
      for (const o of s.options) expect(t(o.labelKey)).toBeTruthy(); // throws on a missing key
      expect(t(s.titleKey)).toBeTruthy();
    });
  });

  it('withHeraldryField changes exactly one field', () => {
    expect(withHeraldryField(CUSTOM, 'emblem', 2)).toEqual({ ...CUSTOM, emblem: 2 });
  });

  it('randomize always yields a valid, visible banner', () => {
    let seed = 1;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 300; i++) {
      const d = randomHeraldry(next);
      expect(decodeStandardDesign(encodeStandardDesign(d))).toEqual(d);
      expect(d.emblem).not.toBe(0); // never 'none'
      expect(d.emblemColor).not.toBe(d.field); // emblem never invisible
    }
    // The edge of the [0,1) source never indexes past a table.
    expect(decodeStandardDesign(encodeStandardDesign(randomHeraldry(() => 0.9999999)))).not.toBe(
      null,
    );
    // A source stuck on one value still separates emblem from field.
    const stuck = randomHeraldry(() => 0);
    expect(stuck.emblemColor).not.toBe(stuck.field);
  });
});

describe('cloth painter', () => {
  it('keeps the world aspect of every shape', () => {
    for (const shape of STANDARD_SHAPES) {
      const px = clothPixelSize(shape, 512);
      expect(Math.max(px.w, px.h)).toBe(512);
      expect(px.w / px.h).toBeCloseTo(shape.w / shape.h, 1);
    }
  });

  it('paints every shape, pattern and emblem clipped to the silhouette', () => {
    for (let shape = 0; shape < STANDARD_SHAPES.length; shape++) {
      for (let pattern = 0; pattern < STANDARD_PATTERNS.length; pattern++) {
        for (let emblem = 0; emblem < STANDARD_EMBLEMS.length; emblem++) {
          const { ctx, calls } = recordingCtx();
          paintStandardCloth(ctx, { ...CUSTOM, shape, pattern, emblem }, 200, 120);
          expect(calls[0]).toBe('save');
          expect(calls).toContain('clip');
          expect(calls.at(-1)).toBe('restore');
          // save/restore stay balanced, so the caller's context is untouched.
          expect(calls.filter((c) => c === 'save').length).toBe(
            calls.filter((c) => c === 'restore').length,
          );
        }
      }
    }
  });

  it('an emblem of none paints no emblem (fewer draw calls)', () => {
    const none = recordingCtx();
    paintStandardCloth(none.ctx, { ...CUSTOM, emblem: 0 }, 200, 120);
    const sun = recordingCtx();
    paintStandardCloth(sun.ctx, { ...CUSTOM, emblem: 1 }, 200, 120);
    expect(sun.calls.length).toBeGreaterThan(none.calls.length);
  });

  it('paints every option tile and the whole preview', () => {
    const counts = {
      shape: STANDARD_SHAPES.length,
      tincture: STANDARD_TINCTURES.length,
      pattern: STANDARD_PATTERNS.length,
      emblem: STANDARD_EMBLEMS.length,
      finial: STANDARD_FINIALS.length,
    } as const;
    for (const [kind, n] of Object.entries(counts) as [keyof typeof counts, number][]) {
      for (let i = 0; i < n; i++) {
        const { ctx, calls } = recordingCtx();
        paintHeraldryTile(ctx, kind, i, CUSTOM, 64);
        expect(calls[0]).toBe('clearRect');
        expect(calls.length).toBeGreaterThan(1);
      }
    }
    for (let shape = 0; shape < STANDARD_SHAPES.length; shape++) {
      const { ctx, calls } = recordingCtx();
      paintStandardPreview(ctx, { ...CUSTOM, shape }, 360, 480);
      expect(calls).toContain('clip');
    }
  });
});

describe('3D layout core', () => {
  it('stands taller than the old 3.2 yd battleground flag', () => {
    expect(DAWN_STANDARD_POLE_H).toBeGreaterThanOrEqual(4.5);
    for (const finial of STANDARD_FINIALS) {
      expect(DAWN_STANDARD_FINIAL_H[finial]).toBeGreaterThan(0);
      expect(dawnStandardHeight(finial)).toBeGreaterThan(DAWN_STANDARD_POLE_H);
    }
  });

  it('the cloth ripple never lifts the held edge off its pole or bar', () => {
    for (let v = 0; v <= 1; v += 0.1) expect(clothRipple('side', 0, v)).toBe(0);
    for (let u = 0; u <= 1; u += 0.1) expect(clothRipple('crossbar', u, 0)).toBeCloseTo(0, 10);
  });

  it('hangs crossbar banners centered and side flags off the pole', () => {
    for (const shape of STANDARD_SHAPES) {
      const a = clothAnchor(shape);
      expect(a.y).toBeLessThan(DAWN_STANDARD_POLE_H);
      expect(a.y - shape.h).toBeGreaterThan(1.2); // the hem clears a player's head
      if (shape.mount === 'crossbar') expect(a.x).toBeCloseTo(-shape.w / 2);
      else expect(a.x).toBeGreaterThan(0);
    }
  });
});

describe('controller', () => {
  let root: HTMLElement;
  type DesignSpy = ReturnType<typeof vi.fn<(d: number) => void>>;
  let world: { setStandardDesign: DesignSpy; setGliderDesign: DesignSpy };
  let current: typeof world;
  let controller: HeraldryWindowController;
  let restoreFocus: ReturnType<typeof vi.fn<(target: HTMLElement | null) => void>>;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);
    world = { setStandardDesign: vi.fn(), setGliderDesign: vi.fn() };
    current = world;
    restoreFocus = vi.fn();
    controller = new HeraldryWindowController({
      root: () => root,
      world: () => current,
      closeOthers: vi.fn(),
      captureFocus: () => null,
      restoreFocus,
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

  it('opens on the standard it was opened from, as a named dialog', () => {
    controller.open(encodeStandardDesign(CUSTOM));
    expect(controller.isOpen).toBe(true);
    expect(root.style.display).toBe('flex');
    expect(root.getAttribute('role')).toBe('dialog');
    expect(root.querySelectorAll('[role="radiogroup"]')).toHaveLength(7);
    expect(checkedIndex('emblem')).toBe(CUSTOM.emblem);
    expect(checkedIndex('finial')).toBe(CUSTOM.finial);
    // One roving tab stop per group.
    for (const group of root.querySelectorAll('[role="radiogroup"]')) {
      expect(group.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    }
  });

  it('an invalid packed design opens on the default', () => {
    controller.open(2 ** 40);
    expect(controller.draftDesign).toEqual(DEFAULT_STANDARD_DESIGN);
  });

  it('a click selects; arrows move and select; nothing is sent before Apply', () => {
    controller.open(encodeStandardDesign(CUSTOM));
    radios('shape')[1].click();
    expect(checkedIndex('shape')).toBe(1);
    radios('emblem')[CUSTOM.emblem].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    expect(checkedIndex('emblem')).toBe(CUSTOM.emblem + 1);
    expect(document.activeElement).toBe(radios('emblem')[CUSTOM.emblem + 1]);
    expect(world.setStandardDesign).not.toHaveBeenCalled();
  });

  it('Apply sends the packed draft once and closes, returning focus', () => {
    controller.open(encodeStandardDesign(CUSTOM));
    radios('field')[5].click();
    button('apply').click();
    expect(world.setStandardDesign).toHaveBeenCalledExactlyOnceWith(
      encodeStandardDesign({ ...CUSTOM, field: 5 }),
    );
    expect(controller.isOpen).toBe(false);
    expect(root.style.display).toBe('none');
    expect(restoreFocus).toHaveBeenCalledOnce();
  });

  it('Cancel and close send nothing', () => {
    controller.open(encodeStandardDesign(CUSTOM));
    radios('field')[5].click();
    button('cancel').click();
    controller.open(undefined);
    controller.close();
    expect(world.setStandardDesign).not.toHaveBeenCalled();
  });

  it('Randomize and Reset only change the draft', () => {
    controller.open(encodeStandardDesign(CUSTOM));
    button('randomize').click();
    expect(controller.draftDesign).toEqual(randomHeraldry(() => 0.5));
    button('reset').click();
    expect(controller.draftDesign).toEqual(DEFAULT_STANDARD_DESIGN);
    expect(world.setStandardDesign).not.toHaveBeenCalled();
  });

  it('a world swapped out under the window refuses a stale Apply', () => {
    controller.open(encodeStandardDesign(CUSTOM));
    current = { setStandardDesign: vi.fn(), setGliderDesign: vi.fn() };
    button('apply').click();
    expect(world.setStandardDesign).not.toHaveBeenCalled();
    expect(current.setStandardDesign).not.toHaveBeenCalled();
  });

  it('relocalize keeps the draft and the focused control', () => {
    controller.open(encodeStandardDesign(CUSTOM));
    radios('pattern')[2].click();
    button('reset').focus();
    controller.relocalize();
    expect(checkedIndex('pattern')).toBe(2);
    expect(document.activeElement?.getAttribute('data-focus-key')).toBe('reset');
  });
});

describe('right-click entry', () => {
  function pick(tappedById: number) {
    const standard = {
      id: 50,
      kind: 'object',
      templateId: 'dawn_battle_standard',
      tappedById,
      standardDesign: encodeStandardDesign(CUSTOM),
      pos: { x: 1, y: 0, z: 1 },
    } as unknown as Entity;
    const pickUpObject = vi.fn(() => true);
    const world = {
      entities: new Map([[50, standard]]),
      player: { id: 7, pos: { x: 0, y: 0, z: 0 }, dead: false },
      playerId: 7,
      questLog: [],
      targetEntity: vi.fn(),
      pickUpObject,
    } as never;
    const hud = {
      openStandardHeraldry: vi.fn(),
      showError: vi.fn(),
      closeContextMenu: vi.fn(),
    } as unknown as PickInteractionHud;
    const outcome = handlePickedEntity(world, hud, 50, 2, 0, 0);
    return { outcome, hud, pickUpObject };
  }

  it('your own standard opens its heraldry on its current design', () => {
    const { outcome, hud, pickUpObject } = pick(7);
    expect(outcome).toBe(true);
    expect(hud.openStandardHeraldry).toHaveBeenCalledExactlyOnceWith(encodeStandardDesign(CUSTOM));
    expect(pickUpObject).not.toHaveBeenCalled();
  });

  it("someone else's standard does nothing", () => {
    const { outcome, hud, pickUpObject } = pick(8);
    expect(outcome).toBe(false);
    expect(hud.openStandardHeraldry).not.toHaveBeenCalled();
    expect(pickUpObject).not.toHaveBeenCalled();
  });
});

describe('bag menu Customize Heraldry row', () => {
  const standardDef = ITEMS.dawn_battle_standard;

  it('the standard offers it right under Use; nothing else does', () => {
    const rows = bagItemContextActions(standardDef, 'dawn_battle_standard').map((r) => r.id);
    expect(rows.slice(0, 2)).toEqual(['default', 'customizeHeraldry']);
    expect(t('hudChrome.itemMenu.customizeHeraldry')).toBeTruthy();
    for (const id of ['clockwork_target_dummy', 'allied_hearthstone']) {
      expect(bagItemContextActions(ITEMS[id], id).map((r) => r.id)).not.toContain(
        'customizeHeraldry',
      );
    }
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
      standardDef,
      'dawn_battle_standard',
      { index: -1, refuseNotHeld: () => {} },
      0,
      0,
      () => {},
    );
    return { el, activate: (act: string) => activate(act) };
  }

  it('opens the window and closes the menu', () => {
    const open = vi.fn();
    const { el, activate } = menuWith(open);
    expect(el.innerHTML).toContain(t('hudChrome.itemMenu.customizeHeraldry'));
    activate('customizeHeraldry');
    expect(open).toHaveBeenCalledExactlyOnceWith('standard');
    expect(el.style.display).toBe('none');
  });

  it('is not offered where no window can be opened', () => {
    const { el } = menuWith(undefined);
    expect(el.innerHTML).not.toContain(t('hudChrome.itemMenu.customizeHeraldry'));
  });
});
