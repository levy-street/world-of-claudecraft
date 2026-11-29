// The one channel a scripted cinematic speaks through (the Masterless
// Strength's death, smith_heart_fx/final_fx.ts, is its first): the effect
// that owns a scene publishes, every frame it plays for this viewer, the
// shot (a camera position, a look target, a lens and its blend over the
// player's own chase camera), the letterbox and the subtitle; the renderer
// lays the shot over its finished camera (scripted_camera.ts, read from
// renderer.ts updateCamera); the client's driver (src/game/
// cinematic_hold.ts) hides the HUD, draws the bars and the subtitle, holds
// the player's input and takes the skip, which it hands back here so the
// scene stops framing that viewer.
//
// A viewer-local presentation seam: nothing here reaches the sim or the
// wire. The scene's trigger is whatever the owning effect reads from IWorld
// (so offline and online play it alike); a skip only ever ends this
// viewer's camera, bars and hold.
//
// Pure and Three-free: plain numbers, one module-level record, no per-frame
// allocation.

export interface ScriptedCinematicFrame {
  /** A scene is playing for this viewer (published this frame, not skipped). */
  active: boolean;
  /** Which scene (a new one per start: a skip names the scene it ends). */
  scene: number;
  /** Seconds into it. */
  t: number;
  /** The camera's world position and look target, its vertical lens
   *  (degrees) and how far the shot replaces the chase camera (0 none, 1
   *  all of it: the blend in and out of the scene). */
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
  fov: number;
  weight: number;
  /** The letterbox bars (0 none, 1 full). */
  bars: number;
  /** The subtitle's catalog key (null none) and its fade (0 to 1). */
  subtitle: string | null;
  subtitleAlpha: number;
  /** A fade to black over the whole screen (0 clear, 1 black): the scene's
   *  cut back to the chase camera happens under it. */
  fade: number;
  /** Where the player's own camera should turn as the scene cuts back
   *  (radians, the chase camera's yaw; null keep it): published once the
   *  scene has cut under its black. */
  returnYaw: number | null;
}

const frame: ScriptedCinematicFrame = {
  active: false,
  scene: 0,
  t: 0,
  px: 0,
  py: 0,
  pz: 0,
  tx: 0,
  ty: 0,
  tz: 0,
  fov: 50,
  weight: 0,
  bars: 0,
  subtitle: null,
  subtitleAlpha: 0,
  fade: 0,
  returnYaw: null,
};

let skipped = -1;
let owner: string | null = null;
let nextScene = 1;

/** A new scene's number (the owner keeps it while the scene plays). */
export function beginScriptedScene(): number {
  return nextScene++;
}

/** The owner's frame to fill and publish this frame: the shared record,
 *  claimed for `who` (one scene at a time; another owner's frame is never
 *  handed out while it plays). Null when another owner holds the channel or
 *  the viewer skipped `scene`. */
export function claimScriptedCinematic(who: string, scene: number): ScriptedCinematicFrame | null {
  if (owner !== null && owner !== who && frame.active) return null;
  if (scene === skipped) {
    if (owner === who) releaseScriptedCinematic(who);
    return null;
  }
  owner = who;
  frame.active = true;
  frame.scene = scene;
  return frame;
}

/** The owner's scene is over (or no longer for this viewer). */
export function releaseScriptedCinematic(who: string): void {
  if (owner !== who) return;
  owner = null;
  frame.active = false;
  frame.weight = 0;
  frame.bars = 0;
  frame.subtitle = null;
  frame.subtitleAlpha = 0;
  frame.fade = 0;
  frame.returnYaw = null;
}

/** What plays this frame (read by the renderer's camera and the driver). */
export function scriptedCinematic(): Readonly<ScriptedCinematicFrame> {
  return frame;
}

/** The viewer skips `scene` (Escape, the pad, a burst of taps): its camera,
 *  bars and hold end now; the scene's world (the body, the light) plays on. */
export function skipScriptedCinematic(scene: number): void {
  skipped = scene;
  frame.active = false;
  frame.weight = 0;
  frame.bars = 0;
  frame.subtitle = null;
  frame.subtitleAlpha = 0;
  frame.fade = 0;
  frame.returnYaw = null;
}

/** Was `scene` skipped by this viewer? */
export function scriptedSceneSkipped(scene: number): boolean {
  return scene === skipped;
}

/** Forget everything (tests). */
export function resetScriptedCinematicForTest(): void {
  skipped = -1;
  owner = null;
  nextScene = 1;
  frame.active = false;
  frame.weight = 0;
  frame.bars = 0;
  frame.subtitle = null;
  frame.subtitleAlpha = 0;
  frame.fade = 0;
  frame.returnYaw = null;
}
