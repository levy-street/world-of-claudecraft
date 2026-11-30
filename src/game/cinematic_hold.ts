// The client's half of a scripted cinematic (the scene and its shot are the
// owning effect's, published through src/render/scripted_cinematic_core.ts;
// the first is the Masterless Strength's death): while a scene plays for this
// viewer every page layer but the world's canvas and the scene's own overlay
// is hidden (the HUD, unit and raid frames, nameplates, floating combat text,
// chat bubbles, toasts, roll windows, touch controls: `CINEMATIC_HOLD_CLASS`
// on the body, src/styles/hud.css; the world's own player models, pets and
// the exit portal are src/render/cinematic_cast_core.ts's), the
// letterbox and the subtitle are drawn (src/ui/cinematic_overlay.ts), and the
// player's input is held: every key, click, tap and wheel is swallowed, and
// main.ts suspends movement and the gamepad's actions on `holding()`. Only
// the skip acts: Escape, a quick burst of taps (the spawn intro's,
// spawn_cinematic.ts recordSkipTap), or a gamepad's B or Start. A skip ends
// the scene for THIS viewer only (its camera, bars and hold); the world plays
// on and the sim's ward stays until the scene's end (nothing can hurt the
// raid either way: final_death_rite.ts).
//
// The decisions are pure (`cinematicHoldStep`, `isCinematicSkipKey`,
// `padSkipPressed`); the driver is a thin DOM consumer stepped once a frame.

import { scriptedCinematic, skipScriptedCinematic } from '../render/scripted_cinematic_core';
import { CinematicOverlay, cinematicOverlayView } from '../ui/cinematic_overlay';
import { GP } from './gamepad_map';
import { recordSkipTap } from './spawn_cinematic';

/** What the driver must do this frame. */
export type CinematicHoldAction = 'start' | 'stop' | 'paint' | 'none';

/** The hold's decision for a frame: a scene playing for this viewer starts
 *  (or keeps) the hold, its end (or a skip) lets go. */
export function cinematicHoldStep(holding: boolean, active: boolean): CinematicHoldAction {
  if (active) return holding ? 'paint' : 'start';
  return holding ? 'stop' : 'none';
}

/** Is `key` the keyboard's skip? */
export function isCinematicSkipKey(key: string): boolean {
  return key === 'Escape';
}

/** The gamepad skip buttons (the pad's cancel and its menu). */
export const PAD_SKIP_BUTTONS: readonly number[] = [GP.B, GP.START];

/** Is a skip button down on `pads` (a gamepad snapshot, nulls allowed)? */
export function padSkipDown(
  pads: ArrayLike<{ buttons: ArrayLike<{ pressed: boolean }> } | null> | null | undefined,
): boolean {
  if (!pads) return false;
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!p) continue;
    for (const b of PAD_SKIP_BUTTONS) if (p.buttons[b]?.pressed) return true;
  }
  return false;
}

/** A skip press is an edge: down now, up before (a button held from the
 *  fight never skips the scene it opens). */
export function padSkipPressed(down: boolean, wasDown: boolean): boolean {
  return down && !wasDown;
}

/** The events the hold swallows (keyup and pointerup pass, so nothing held
 *  before the scene sticks down after it). */
const SWALLOWED = [
  'keydown',
  'keypress',
  'pointerdown',
  'mousedown',
  'click',
  'dblclick',
  'contextmenu',
  'wheel',
  'touchstart',
] as const;

/** The class the body wears while a scene plays: the stylesheet hides every
 *  body layer but the world's canvas and the scene's overlay (hud.css). */
export const CINEMATIC_HOLD_CLASS = 'cinematic-hold';

export interface CinematicHoldDeps {
  win: Window;
  doc: Document;
  /** Drop autorun and click-to-move as a scene opens. */
  stopMoving(): void;
  /** Is this a touch device (the hint's wording)? */
  touch(): boolean;
  /** Turn the player's own camera (the chase camera's yaw) as the scene cuts
   *  back under its black (the scene's `returnYaw`; once per scene). */
  faceCamera?(yaw: number): void;
}

/** The slice of the player's input the hold drives. */
export interface CinematicHoldInput {
  setAutorun(on: boolean): void;
  clearClickMove(): void;
  camYaw: number;
  camDist: number;
  camPitch: number;
  zoomMax: number;
}

/** The chase camera's pull-back and pitch as a scene hands back (yards,
 *  radians): far enough that the scene's subject sits at mid distance in the
 *  room, not filling the view, however close the player stood; a near-level
 *  pitch, so a tall subject beyond the player (the kneeling husk, some 20 yd
 *  high, a few yards past them) reads whole, its crown never cut by the
 *  frame's top edge. */
export const CINEMATIC_RETURN_DIST = 20;
export const CINEMATIC_RETURN_PITCH = 0.03;

/** The hold's deps over the page and the player's input (main.ts wires it):
 *  a scene drops autorun and click-to-move as it opens, and turns the chase
 *  camera as it cuts back. */
export function cinematicHoldDeps(
  input: CinematicHoldInput,
  syncAutorun: (on: boolean) => void,
  win: Window = window,
  doc: Document = document,
): CinematicHoldDeps {
  return {
    win,
    doc,
    stopMoving: () => {
      input.setAutorun(false);
      input.clearClickMove();
      syncAutorun(false);
    },
    touch: () => doc.body.classList.contains('mobile-touch'),
    faceCamera: (yaw) => {
      input.camYaw = yaw;
      input.camDist = Math.max(input.camDist, Math.min(input.zoomMax, CINEMATIC_RETURN_DIST));
      input.camPitch = CINEMATIC_RETURN_PITCH;
    },
  };
}

export interface CinematicHold {
  /** One frame (`nowSec` a monotonic clock in seconds). */
  tick(nowSec: number): void;
  /** Is the player's input held now? */
  holding(): boolean;
  dispose(): void;
}

export function createCinematicHold(deps: CinematicHoldDeps): CinematicHold {
  const { win, doc } = deps;
  let holding = false;
  let overlay: CinematicOverlay | null = null;
  const taps: number[] = [];
  let padWasDown = true;
  let now = 0;
  const view = cinematicOverlayView({ bars: 0, subtitle: null, subtitleAlpha: 0 }, false, false);
  const skip = (): void => {
    skipScriptedCinematic(scriptedCinematic().scene);
    stop();
  };
  const swallow = (e: Event): void => {
    e.stopPropagation();
    if (e.type === 'keydown') {
      e.preventDefault();
      if (isCinematicSkipKey((e as KeyboardEvent).key)) skip();
      return;
    }
    if (e.type === 'pointerdown') {
      if (recordSkipTap(taps, now)) skip();
      return;
    }
    if (e.cancelable && e.type !== 'touchstart') e.preventDefault();
  };
  const pads = (): ReturnType<Navigator['getGamepads']> | null => {
    try {
      return typeof win.navigator.getGamepads === 'function' ? win.navigator.getGamepads() : null;
    } catch {
      return null;
    }
  };
  /** The scene whose return yaw was already handed to the camera. */
  let facedScene = 0;
  const start = (): void => {
    holding = true;
    taps.length = 0;
    // A skip button already held (a pad's B mid-fight) waits for its release.
    padWasDown = true;
    deps.stopMoving();
    doc.body.classList.add(CINEMATIC_HOLD_CLASS);
    for (const type of SWALLOWED) win.addEventListener(type, swallow, true);
    overlay ??= new CinematicOverlay(doc);
  };
  function stop(): void {
    if (!holding) return;
    holding = false;
    for (const type of SWALLOWED) win.removeEventListener(type, swallow, true);
    doc.body.classList.remove(CINEMATIC_HOLD_CLASS);
    overlay?.hide();
  }
  return {
    tick(nowSec: number): void {
      now = nowSec;
      const f = scriptedCinematic();
      const action = cinematicHoldStep(holding, f.active);
      if (action === 'start') start();
      else if (action === 'stop') {
        stop();
        return;
      } else if (action === 'none') return;
      const ps = pads();
      const down = padSkipDown(ps);
      if (padSkipPressed(down, padWasDown)) {
        padWasDown = down;
        skip();
        return;
      }
      padWasDown = down;
      let pad = false;
      if (ps) for (let i = 0; i < ps.length; i++) if (ps[i]) pad = true;
      // The scene cut back to the chase camera under its black: turn the
      // player's camera once, so it opens clear of the body.
      if (f.returnYaw !== null && facedScene !== f.scene) {
        facedScene = f.scene;
        deps.faceCamera?.(f.returnYaw);
      }
      overlay?.paint(cinematicOverlayView(f, deps.touch(), pad, view));
    },
    holding: () => holding,
    dispose(): void {
      stop();
      overlay?.dispose();
      overlay = null;
    },
  };
}
