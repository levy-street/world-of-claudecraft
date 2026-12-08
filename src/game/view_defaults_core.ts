// The one-time move onto the current view defaults: the chase camera's lens
// and boom, the HUD scale fitted to the window, and the larger unit frames and
// text. Pure (no DOM, no storage): main.ts feeds it the stored values and the
// window, and writes back what it returns.
//
// Why a move and not just new `def` values. Settings.save() writes the WHOLE
// values object the first time any setting is stored, so every returning
// player already has the old defaults persisted (cameraFov 72, cameraZoom 12,
// uiScale 1, ...) and a changed `def` alone would never reach them. The move
// is keyed on the VALUE: a setting still sitting on its old stock default has
// not been chosen by anyone and follows the default; anything else is the
// player's own choice and is left exactly as it is. It runs once
// (viewDefaultsApplied in settings.ts) so a later deliberate return to an old
// value sticks.
//
// Touch devices keep the framing and sizes they shipped with: the phone HUD is
// its own layout (hud.mobile.css) and a small screen wants the closer camera.
// For them the move runs the other way, putting a FRESH store (which loads the
// new desktop defaults) back on the legacy values.

export const VIEW_DEFAULT_KEYS = [
  'cameraFov',
  'cameraZoom',
  'playerFrameScale',
  'targetFrameScale',
  'chatFontScale',
  'fctScale',
  'tooltipScale',
] as const;
export type ViewDefaultKey = (typeof VIEW_DEFAULT_KEYS)[number];

/** The stock defaults every store persisted before this pass. */
export const LEGACY_VIEW_DEFAULTS: Readonly<Record<ViewDefaultKey, number>> = {
  cameraFov: 72,
  cameraZoom: 12,
  playerFrameScale: 1,
  targetFrameScale: 1,
  chatFontScale: 1,
  fctScale: 1,
  tooltipScale: 1,
};

/** The stock HUD scale (`uiScale`): 1 is the stylesheet's own size. */
export const LEGACY_UI_SCALE = 1;

// View Distance (settings.ts viewDistance) moves too, with its own marker
// (layeredHazeDefaultApplied), because the RENDERER reads it before main.ts
// runs. The dial's rungs changed meaning with the layered haze
// (render/zone_air_core.ts): Low is the fog wall, and Medium and up show the
// far land as hazed silhouettes with more detail range each. Every store
// persisted the old stock value, 1, which used to mean a fog-free view of the
// whole world, so a stored value says nothing about what the player would
// pick today. The move is therefore NOT keyed on the value: until the store is
// marked, whatever it holds reads as the current default, once. A fixed
// preset ignores the dial, so the move only changes what an Advanced store
// draws.
/** The stock View Distance every store persisted before this pass. */
export const LEGACY_VIEW_DISTANCE = 1;
/** The current stock View Distance: the Medium rung, the layered haze at the
 *  zone's own detail range. Mirrors SETTING_RANGES.viewDistance.def (pinned by
 *  a test; the renderer cannot import settings.ts). */
export const VIEW_DISTANCE_DEFAULT = 0.5;

/**
 * The stored View Distance as it should be READ: until the one-time move has
 * marked the store (`applied`), any stored value reads as the current default.
 * gfx.ts reads through this at boot, so the layered haze is there on a
 * returning player's first frame; view_defaults_wiring.ts then writes the same
 * answer and the marker, after which a deliberate choice of any rung sticks. A
 * store with no value stays without one (the renderer has its own fallback).
 */
export function movedViewDistance(
  stored: number | undefined,
  applied: boolean,
): number | undefined {
  if (applied || stored === undefined) return stored;
  return VIEW_DISTANCE_DEFAULT;
}

// The HUD stylesheet is authored in CSS pixels and FILLS a window of about this
// size at scale 1: measured at 1470 by 830, the minimap cluster (308 tall) and
// the launcher column (438 tall) meet with no gap. Past that the launcher
// folds into its compact grid (hud.css body.hud-compact, about 228 tall), and
// the chat frame narrows itself to clear the action bar, so the HUD has a
// second, roomier fit: a larger scale in the same window.
export const HUD_FIT_WIDTH = 1360;
export const HUD_FIT_HEIGHT = 830;
/** The compact layout's fit: the launcher grid under the minimap cluster
 *  (10 + 308 + 228 + 74, with a little air), and a chat frame no narrower
 *  than about 270px beside the action bar. */
export const HUD_COMPACT_FIT_WIDTH = 1200;
export const HUD_COMPACT_FIT_HEIGHT = 650;
/** Every desktop HUD is fitted to at least this, using the compact layout
 *  where the window needs it: stock reads small beside the world. */
export const HUD_FIT_COMFORT = 1.15;
/** The fitted scale never shrinks the HUD below stock, and stops at the
 *  setting's own ceiling. */
export const HUD_FIT_MIN = 1;
export const HUD_FIT_MAX = 2;
/** The fit lands on the options slider's grain. */
export const HUD_FIT_STEP = 0.05;

/** Round DOWN to the slider grain, so a fitted layout never overlaps by a
 *  rounding hair. */
function fitStep(raw: number): number {
  return Number((Math.floor(raw / HUD_FIT_STEP + 1e-9) * HUD_FIT_STEP).toFixed(2));
}

/**
 * The HUD scale for this window. Two fits, the larger wins:
 * - the stock layout scaled to fill the window the way scale 1 fills a laptop
 *   one (1.3 at 1920 by 1080, 1.7 at 2560 by 1440). Without it the HUD keeps
 *   its CSS pixel size on every display and is a strip of small type in the
 *   corners of anything larger than a laptop;
 * - the comfort floor (HUD_FIT_COMFORT) in the compact layout, where the
 *   window has room for it: a 1470 by 830 laptop window gets 1.15 instead of
 *   staying at stock.
 */
export function fittedUiScale(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return HUD_FIT_MIN;
  const stock = fitStep(Math.min(width / HUD_FIT_WIDTH, height / HUD_FIT_HEIGHT));
  const compact = fitStep(Math.min(width / HUD_COMPACT_FIT_WIDTH, height / HUD_COMPACT_FIT_HEIGHT));
  const fitted = Math.max(stock, Math.min(HUD_FIT_COMFORT, compact));
  return Math.min(HUD_FIT_MAX, Math.max(HUD_FIT_MIN, fitted));
}

/**
 * Whether the launcher must fold into its compact grid: the HUD is scaled UP
 * and, at that scale, the window is shorter than the stock column needs.
 * Never at stock scale or below (a short window at scale 1 keeps the layout
 * it has always had), and whatever set the scale, the fit or the slider.
 */
export function hudNeedsCompactLayout(scale: number, height: number): boolean {
  if (!(scale > 1) || !(height > 0)) return false;
  return height / scale < HUD_FIT_HEIGHT - 0.5;
}

export interface ViewDefaultsEnv {
  /** The window's inner size in CSS pixels. */
  width: number;
  height: number;
  /** The touch interface is live (phone HUD, on-screen controls). */
  touch: boolean;
}

export type ViewDefaultsPatch = Partial<Record<ViewDefaultKey | 'uiScale', number>>;

/**
 * What to write for the one-time move. `stored` is the loaded settings (so a
 * fresh store carries the current defaults), `current` the current defaults.
 */
export function resolveViewDefaults(
  stored: Readonly<Record<ViewDefaultKey | 'uiScale', number>>,
  current: Readonly<Record<ViewDefaultKey, number>>,
  env: ViewDefaultsEnv,
): ViewDefaultsPatch {
  const patch: ViewDefaultsPatch = {};
  for (const key of VIEW_DEFAULT_KEYS) {
    const legacy = LEGACY_VIEW_DEFAULTS[key];
    const next = current[key];
    if (legacy === next) continue;
    if (env.touch) {
      if (stored[key] === next) patch[key] = legacy;
    } else if (stored[key] === legacy) {
      patch[key] = next;
    }
  }
  if (!env.touch && stored.uiScale === LEGACY_UI_SCALE) {
    const fitted = fittedUiScale(env.width, env.height);
    if (fitted !== LEGACY_UI_SCALE) patch.uiScale = fitted;
  }
  return patch;
}
