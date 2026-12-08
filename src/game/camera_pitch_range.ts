// The chase camera's pitch range (camPitch is POSITIVE looking DOWN; see the
// swim bands in input.ts). Moved out of input.ts with its one clamp so the
// range is unit-testable on its own.
//
// The widened look-up is an authored-map (Studio) change. The built-in world
// keeps the classic range exactly: [-0.4, 1.35] on the ground and in water,
// the glider's own wider look-up while flying (glider_pitch_input.ts).

import { isBuiltinWorldActive } from '../sim/data';
import { clampGliderCameraPitch } from './glider_pitch_input';

/** How far the chase camera may swing UNDER the player to look upward on an
 *  authored map (radians). The classic -0.4, about 23 degrees, against 77
 *  degrees of look-down, showed the ground at your feet but barely the wall
 *  above you (SPACEY, 2026-09-21: "make the camera so the player can look up
 *  more ... so the player can see whats above them"). 60 degrees, the WoW-ish
 *  range. The renderer pulls the boom IN as this fills, so the steeper angle
 *  does not just bury the camera in the floor. */
export const CAM_PITCH_UP = -1.05;
/** The look-DOWN end, unchanged. */
export const CAM_PITCH_DOWN = 1.35;

/** Where the chase camera RESTS (radians, positive looking down): about 7
 *  degrees. (0.22, about 12.6 degrees, until the zone air went in: with the
 *  haze, the sky and the sun glow now carrying each zone, a flatter rest puts
 *  the horizon near two fifths of the way down the frame, where the owner's
 *  references hold it, and side by side it read better than 0.22 at most
 *  stops of a tour of the zones.)
 *  Originally 0.32 (18 degrees) with a 12 yard boom, which looked down on the
 *  character and cropped the horizon out of most frames: the world read as a
 *  patch of ground around the player. The lower rest, with the longer boom
 *  and the narrower default lens (settings.ts cameraZoom / cameraFov), lets a
 *  wall, a tree line or a ridge stand over the character, which is most of
 *  what makes the world feel large. Still inside the swim dead band (input.ts SWIM_LOOK_UP .. SWIM_LOOK_DOWN), so a
 *  resting camera keeps meaning "hold this depth". */
export const CAM_PITCH_REST = 0.12;
/** The boom the chase camera starts on (yards); settings.ts cameraZoom mirrors
 *  it as the stored default. */
export const CAM_DIST_REST = 17;

/** The camera pitch clamp. On an authored map: [CAM_PITCH_UP, CAM_PITCH_DOWN]
 *  on the ground and in water. Flying, and everywhere on the built-in world:
 *  the classic glider-aware clamp, so leaving flight eases back into ground
 *  range. `authoredMap` defaults to the live world. */
export function clampCamPitch(
  pitch: number,
  flying: boolean,
  authoredMap: boolean = !isBuiltinWorldActive(),
): number {
  if (flying || !authoredMap) return clampGliderCameraPitch(pitch, flying);
  return Math.min(CAM_PITCH_DOWN, Math.max(CAM_PITCH_UP, pitch));
}
