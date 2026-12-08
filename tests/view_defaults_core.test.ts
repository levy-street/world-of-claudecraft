import { describe, expect, it } from 'vitest';
import { CAM_DIST_REST, CAM_PITCH_REST } from '../src/game/camera_pitch_range';
import { SETTING_RANGES } from '../src/game/settings';
import {
  fittedUiScale,
  HUD_COMPACT_FIT_HEIGHT,
  HUD_FIT_COMFORT,
  HUD_FIT_HEIGHT,
  HUD_FIT_MAX,
  HUD_FIT_MIN,
  hudNeedsCompactLayout,
  LEGACY_VIEW_DEFAULTS,
  LEGACY_VIEW_DISTANCE,
  movedViewDistance,
  resolveViewDefaults,
  VIEW_DEFAULT_KEYS,
  VIEW_DISTANCE_DEFAULT,
  type ViewDefaultKey,
} from '../src/game/view_defaults_core';

const current = Object.fromEntries(
  VIEW_DEFAULT_KEYS.map((key) => [key, SETTING_RANGES[key].def]),
) as Record<ViewDefaultKey, number>;
const legacyStore = { ...LEGACY_VIEW_DEFAULTS, uiScale: 1 };
const freshStore = { ...current, uiScale: SETTING_RANGES.uiScale.def };
const laptop = { width: 1470, height: 830, touch: false };
const desktop = { width: 1920, height: 1080, touch: false };

describe('fittedUiScale: the HUD fills the window, and never sits below the comfort floor it can lay out', () => {
  it('fits a laptop window to the comfort floor through the compact layout', () => {
    // 1470 by 830 is where the minimap cluster and the launcher column meet at
    // scale 1; the compact launcher is what makes room for more.
    expect(fittedUiScale(1470, 830)).toBe(HUD_FIT_COMFORT);
    expect(fittedUiScale(1470, 956)).toBe(HUD_FIT_COMFORT);
    expect(fittedUiScale(1600, 900)).toBe(HUD_FIT_COMFORT);
  });

  it('grows with the window past the floor, on the options slider grain', () => {
    expect(fittedUiScale(1920, 1080)).toBe(1.3);
    expect(fittedUiScale(2560, 1440)).toBe(1.7);
    expect(fittedUiScale(1728, 1000)).toBe(1.2);
  });

  it('gives a small window only what its compact layout can hold', () => {
    expect(fittedUiScale(1366, 768)).toBe(1.1);
    expect(fittedUiScale(1280, 720)).toBe(1.05);
    expect(fittedUiScale(1024, 768)).toBe(1);
  });

  it('is limited by the tighter axis, so a wide short window does not overflow', () => {
    expect(fittedUiScale(3440, 700)).toBe(1.05);
    expect(fittedUiScale(1200, 2000)).toBe(1);
  });

  it('stays inside the setting range and survives a degenerate window', () => {
    expect(fittedUiScale(7680, 4320)).toBe(HUD_FIT_MAX);
    expect(fittedUiScale(0, 0)).toBe(HUD_FIT_MIN);
    expect(fittedUiScale(Number.NaN, 900)).toBe(HUD_FIT_MIN);
    expect(HUD_FIT_MAX).toBeLessThanOrEqual(SETTING_RANGES.uiScale.max);
    expect(HUD_FIT_MIN).toBeGreaterThanOrEqual(SETTING_RANGES.uiScale.min);
  });
});

describe('hudNeedsCompactLayout: the launcher folds only when a scaled-up HUD outgrows the window', () => {
  it('never at stock scale or below, however short the window', () => {
    expect(hudNeedsCompactLayout(1, 600)).toBe(false);
    expect(hudNeedsCompactLayout(0.8, 500)).toBe(false);
  });

  it('folds for the fitted laptop window, not for the same scale in a taller one', () => {
    expect(hudNeedsCompactLayout(1.15, 830)).toBe(true);
    expect(hudNeedsCompactLayout(1.15, 956)).toBe(false);
  });

  it('keeps the stock column wherever the stock fit set the scale', () => {
    expect(hudNeedsCompactLayout(fittedUiScale(1920, 1080), 1080)).toBe(false);
    expect(hudNeedsCompactLayout(fittedUiScale(2560, 1440), 1440)).toBe(false);
  });

  it('folds when the player pushes the slider past what the window fits', () => {
    expect(hudNeedsCompactLayout(1.6, 1080)).toBe(true);
  });

  it('every fitted scale lays out: stock column or compact grid within its own height', () => {
    for (const [w, h] of [
      [1470, 830],
      [1366, 768],
      [1280, 720],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
    ]) {
      const s = fittedUiScale(w, h);
      const need = hudNeedsCompactLayout(s, h) ? HUD_COMPACT_FIT_HEIGHT : HUD_FIT_HEIGHT;
      // stock scale in a short window keeps the layout it always had
      if (s > 1) expect(h / s, `${w}x${h} at ${s}`).toBeGreaterThanOrEqual(need - 0.5);
    }
  });
});

describe('resolveViewDefaults: the one-time move onto the current view defaults', () => {
  it('moves a returning desktop store off every old stock value', () => {
    const patch = resolveViewDefaults(legacyStore, current, desktop);
    expect(patch).toEqual({ ...current, uiScale: 1.3 });
  });

  it('keeps anything the player chose', () => {
    const chosen = { ...legacyStore, cameraFov: 90, cameraZoom: 8, uiScale: 0.9, chatFontScale: 2 };
    const patch = resolveViewDefaults(chosen, current, desktop);
    expect(patch).not.toHaveProperty('cameraFov');
    expect(patch).not.toHaveProperty('cameraZoom');
    expect(patch).not.toHaveProperty('uiScale');
    expect(patch).not.toHaveProperty('chatFontScale');
    expect(patch.playerFrameScale).toBe(current.playerFrameScale);
  });

  it('leaves a fresh desktop store alone but still fits its HUD', () => {
    expect(resolveViewDefaults(freshStore, current, desktop)).toEqual({ uiScale: 1.3 });
    expect(resolveViewDefaults(freshStore, current, laptop)).toEqual({ uiScale: 1.15 });
    // a window too small for anything above stock is left exactly alone
    expect(
      resolveViewDefaults(freshStore, current, { width: 1024, height: 768, touch: false }),
    ).toEqual({});
  });

  it('keeps a touch device on the framing and sizes it shipped with', () => {
    const touch = { width: 844, height: 390, touch: true };
    // a returning phone already holds the legacy values: nothing to write
    expect(resolveViewDefaults(legacyStore, current, touch)).toEqual({});
    // a fresh phone loads the desktop defaults and is put back
    expect(resolveViewDefaults(freshStore, current, touch)).toEqual({ ...LEGACY_VIEW_DEFAULTS });
  });
});

describe('movedViewDistance: a stored View Distance reads as the default rung until the move has run', () => {
  it('mirrors the setting default (the renderer cannot import settings.ts)', () => {
    expect(VIEW_DISTANCE_DEFAULT).toBe(SETTING_RANGES.viewDistance.def);
    expect(LEGACY_VIEW_DISTANCE).not.toBe(VIEW_DISTANCE_DEFAULT);
  });

  it('reads a returning store onto the default rung, whatever it holds', () => {
    // The rungs changed meaning (Low is the fog wall, Medium and up the layered
    // haze), and every store persisted the old stock 1, so a stored value says
    // nothing about what the player would pick today.
    for (const stored of [0, 0.5, LEGACY_VIEW_DISTANCE, 2]) {
      expect(movedViewDistance(stored, false), String(stored)).toBe(VIEW_DISTANCE_DEFAULT);
    }
  });

  it('leaves a store with no value without one', () => {
    expect(movedViewDistance(undefined, false)).toBeUndefined();
  });

  it('keeps a deliberate choice of any rung once the move has run', () => {
    for (const stored of [0, 0.5, LEGACY_VIEW_DISTANCE, 2]) {
      expect(movedViewDistance(stored, true)).toBe(stored);
    }
  });
});

describe('the view defaults themselves', () => {
  it('rest the chase camera back and low on a 60 degree lens', () => {
    expect(SETTING_RANGES.cameraFov.def).toBe(60);
    expect(SETTING_RANGES.cameraZoom.def).toBe(CAM_DIST_REST);
    expect(CAM_DIST_REST).toBeLessThanOrEqual(SETTING_RANGES.cameraZoom.max);
    // A resting camera must still mean "hold this depth" while swimming
    // (input.ts SWIM_LOOK_UP 0.05 .. SWIM_LOOK_DOWN 0.62).
    expect(CAM_PITCH_REST).toBeGreaterThan(0.05);
    expect(CAM_PITCH_REST).toBeLessThan(0.62);
  });

  it('every moved key has a default inside its own range', () => {
    for (const key of VIEW_DEFAULT_KEYS) {
      const range = SETTING_RANGES[key];
      expect(range.def, key).toBeGreaterThanOrEqual(range.min);
      expect(range.def, key).toBeLessThanOrEqual(range.max);
    }
  });
});
