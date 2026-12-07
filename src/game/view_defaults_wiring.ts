// The DOM half of the view defaults (view_defaults_core.ts owns the rules),
// split out of main.ts so it stays a firewall: the once-only move of a stored
// settings blob onto the current camera and HUD defaults, and the body class
// that folds the launcher into its compact grid when a scaled-up HUD outgrows
// the window.

import { useTouchInterface } from './mobile_controls';
import { SETTING_RANGES, type Settings } from './settings';
import {
  hudNeedsCompactLayout,
  movedViewDistance,
  resolveViewDefaults,
  VIEW_DEFAULT_KEYS,
  type ViewDefaultKey,
} from './view_defaults_core';

/**
 * The compact launcher (hud.css body.hud-compact): on whenever the HUD is
 * scaled past what the window's height fits. Desktop only: the touch HUD is
 * its own layout.
 */
export function syncHudCompact(scale: number): void {
  document.body.classList.toggle(
    'hud-compact',
    !useTouchInterface() && hudNeedsCompactLayout(scale, window.innerHeight),
  );
}

/**
 * Run once at boot, BEFORE the startup apply-all loop (so the camera, the HUD
 * and the options UI agree): move a store still on the old stock camera and
 * HUD sizes onto the current ones and fit the HUD scale to this window, behind
 * the viewDefaultsApplied marker (a value the player chose is kept), and the
 * stored View Distance off its old stock value behind its own marker. Also keeps
 * the compact launcher in step with the window from then on: the same scale
 * fits a taller window, so a resize re-reads it.
 */
export function initViewDefaults(settings: Settings): void {
  if (!settings.get('viewDefaultsApplied')) {
    const currentDefaults = {} as Record<ViewDefaultKey, number>;
    for (const key of VIEW_DEFAULT_KEYS) currentDefaults[key] = SETTING_RANGES[key].def;
    const moved = resolveViewDefaults(settings.all(), currentDefaults, {
      width: window.innerWidth,
      height: window.innerHeight,
      touch: useTouchInterface(),
    });
    settings.patch({ ...moved, viewDefaultsApplied: true });
  }
  if (!settings.get('layeredHazeDefaultApplied')) {
    // The renderer already READ the moved value at boot (gfx.ts
    // storedViewDistance); this writes it down, so the options panel shows
    // what is drawn and a later deliberate choice is kept.
    const viewDistance = movedViewDistance(settings.get('viewDistance'), false);
    settings.patch({
      ...(viewDistance === undefined ? {} : { viewDistance }),
      layeredHazeDefaultApplied: true,
    });
  }
  window.addEventListener('resize', () => syncHudCompact(settings.get('uiScale')));
}
