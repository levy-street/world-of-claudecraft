// The Masterless Strength's death cinematic for THIS viewer: whether the
// scene plays for them, and its shot, bars and subtitle each frame, published
// through ../scripted_cinematic_core.ts (the renderer lays the shot over its
// chase camera; src/game/cinematic_hold.ts hides the HUD, draws the bars and
// the subtitle, holds the input and takes the skip). Hosted by final_fx.ts,
// which runs the scene's clock off the boss's death in IWorld (or the dev
// replay cue) and hands over the scene's points.
//
// It plays for a viewer who saw the fall (or the replay cue) live and stands
// in the Heart; never for a late sight (a body first seen dead), never again
// once skipped. Presentation only: no light, no material, nothing for the GPU
// to prepare; no allocation per frame.

import { HEART_ROOM, HEART_ROOM_AREA_R } from '../../sim/content/smith_heart_layout';
import {
  beginScriptedScene,
  claimScriptedCinematic,
  releaseScriptedCinematic,
  scriptedSceneSkipped,
} from '../scripted_cinematic_core';
import {
  type DeathCameraInput,
  type DeathCameraShot,
  deathCamera,
  deathFade,
  deathReturnYaw,
  deathSubtitle,
} from './final_death_camera_core';
import { DEATH_END } from './final_death_core';

const OWNER = 'smithHeartFinalDeath';

/** Does the scene at clock `t` (last frame `prev`) start playing for a
 *  viewer now? Only a scene seen from its first second (a late sight never
 *  plays), and only for a viewer in the Heart. */
export function deathCinematicStarts(prev: number, t: number, viewerInHeart: boolean): boolean {
  return viewerInHeart && t >= 0 && t < 1 && (prev < 0 || prev > t);
}

/** Is a viewer at instance-local (`x`, `z`) in the Heart? */
export function viewerInHeart(x: number, z: number): boolean {
  return Math.hypot(x - HEART_ROOM.x, z - HEART_ROOM.z) <= HEART_ROOM_AREA_R;
}

const p3 = () => ({ x: 0, y: 0, z: 0 });

export class FinalDeathCinematic {
  /** The scene playing for this viewer (0 none). */
  private scene = 0;
  /** The frame's points, filled by the host before `update`. */
  readonly input: DeathCameraInput = {
    t: -1,
    foot: p3(),
    facing: 0,
    head: p3(),
    chest: p3(),
    height: 20,
    rent: p3(),
    crystal: p3(),
    center: p3(),
    viewer: p3(),
    portal: p3(),
    calm: false,
  };
  private readonly shot: DeathCameraShot = {
    px: 0,
    py: 0,
    pz: 0,
    tx: 0,
    ty: 0,
    tz: 0,
    fov: 50,
    weight: 0,
    bars: 0,
  };

  /** Is the scene playing for this viewer now? */
  get playing(): boolean {
    return this.scene > 0;
  }

  /** One frame: `prev` the scene clock last frame, `inHeart` the viewer's
   *  place (the input's points already filled). */
  update(prev: number, inHeart: boolean): void {
    const t = this.input.t;
    if (deathCinematicStarts(prev, t, inHeart)) this.scene = beginScriptedScene();
    if (this.scene > 0 && (t < 0 || t >= DEATH_END || scriptedSceneSkipped(this.scene))) {
      this.stop();
      return;
    }
    if (this.scene === 0) return;
    const f = claimScriptedCinematic(OWNER, this.scene);
    if (!f) {
      this.scene = 0;
      return;
    }
    const s = deathCamera(this.input, this.shot);
    // Dev builds only: a capture rig may read (or reframe) the shot
    // (scripts/death_storyboard_rig.mjs).
    if (import.meta.env?.DEV) {
      const cam = (
        globalThis as { __wocDeathCam?: (i: DeathCameraInput, s: DeathCameraShot) => void }
      ).__wocDeathCam;
      if (cam) cam(this.input, s);
    }
    f.t = t;
    f.px = s.px;
    f.py = s.py;
    f.pz = s.pz;
    f.tx = s.tx;
    f.ty = s.ty;
    f.tz = s.tz;
    f.fov = s.fov;
    f.weight = s.weight;
    f.bars = s.bars;
    f.fade = deathFade(t);
    f.returnYaw = deathReturnYaw(t, this.input.viewer, this.input.foot, this.input.center);
    const sub = deathSubtitle(t);
    f.subtitle = sub.key;
    f.subtitleAlpha = sub.alpha;
  }

  /** The scene is over for this viewer (its end, a skip, the boss gone). */
  stop(): void {
    if (this.scene === 0) return;
    this.scene = 0;
    releaseScriptedCinematic(OWNER);
  }
}
