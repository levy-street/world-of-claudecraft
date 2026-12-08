import * as THREE from 'three';
import {
  HAZE_KNEE_UNIFORM,
  HEIGHT_HAZE_UNIFORM,
  hazeKneeShare,
  heightHazeReach,
  packHeightHaze,
  patchFogFragmentHazeKnee,
  patchFogParsFragmentHazeKnee,
  patchFogParsVertexHeightHaze,
  patchFogVertexHeightHaze,
} from './height_haze_core';
import { renderLayerDisabled } from './render_dev_flags';

// The height haze's one live value (height_haze_core.ts has the law). A typed
// array on purpose, not a Vector4: three clones a material's uniforms from its
// shader library entry, copying every three object, but hands a typed array on
// by reference, so this single buffer is the SAME value in every program that
// declares the uniform and one write a frame reaches all of them.
const lift = new Float32Array(4);
// The haze knee's (height_haze_core.ts, "THE HAZE KNEE"): the detail line in
// yards and its place on the fog's span. Shared the same way.
const knee = new Float32Array(2);

interface FogVertexChunks {
  fog_pars_vertex: string;
  fog_vertex: string;
  fog_pars_fragment: string;
  fog_fragment: string;
}
type UniformTable = Record<string, { value: unknown }>;

/**
 * Patch three's fog vertex chunks and hand every fogged shader library entry
 * the shared uniform. Installed at module scope below, for the reason
 * final_color_nan_guard.ts gives: it must land before any material compiles,
 * in every renderer the page builds. A custom ShaderMaterial that lists its
 * own fog uniforms by hand never receives the value, reads zero and so runs
 * the stock fog: the fail-soft arm.
 */
export function installHeightHaze(
  chunks: FogVertexChunks = THREE.ShaderChunk,
  fogUniforms: UniformTable = THREE.UniformsLib.fog as unknown as UniformTable,
  library: Record<string, { uniforms: UniformTable }> = THREE.ShaderLib as unknown as Record<
    string,
    { uniforms: UniformTable }
  >,
): void {
  chunks.fog_pars_vertex = patchFogParsVertexHeightHaze(chunks.fog_pars_vertex);
  chunks.fog_vertex = patchFogVertexHeightHaze(chunks.fog_vertex);
  chunks.fog_pars_fragment = patchFogParsFragmentHazeKnee(chunks.fog_pars_fragment);
  chunks.fog_fragment = patchFogFragmentHazeKnee(chunks.fog_fragment);
  fogUniforms[HEIGHT_HAZE_UNIFORM] = { value: lift };
  fogUniforms[HAZE_KNEE_UNIFORM] = { value: knee };
  for (const entry of Object.values(library)) {
    if (!entry.uniforms?.fogColor) continue;
    entry.uniforms[HEIGHT_HAZE_UNIFORM] = { value: lift };
    entry.uniforms[HAZE_KNEE_UNIFORM] = { value: knee };
  }
}

let strength = 0;
let groundY = 0;
let kneeStrength = 0;
let kneeDetailFar = 0;

/**
 * Where detail ends this frame, in yards, on the layered arm outdoors; 0
 * everywhere else (a fog wall, an interior), which turns the knee off.
 */
export function setHazeKneeDepth(detailFar: number): void {
  kneeDetailFar = detailFar > 0 ? detailFar : 0;
}

/**
 * Ease the haze on or off and follow the ground under the player. `on` is the
 * layered arm outdoors and nothing else (see the core's header: under a fog
 * wall the fog must stay solid at every height).
 */
export function advanceHeightHaze(on: boolean, playerGroundY: number, dt: number): void {
  // `?heighthaze=off` is the dev switch for a before and after in one build.
  const target = on && !renderLayerDisabled('heighthaze') ? 1 : 0;
  strength += (target - strength) * (1 - Math.exp(-dt / 1.2));
  if (Math.abs(target - strength) < 1e-3) strength = target;
  // The GROUND under the player, not the player: a jump or a glide must not
  // slide the haze. While off there is no height to ease from, so start there.
  const follow = 1 - Math.exp(-dt / 0.9);
  groundY = strength === 0 ? playerGroundY : groundY + (playerGroundY - groundY) * follow;
  packHeightHaze(lift, strength, groundY);
  // The knee opens from a wall AT the detail line (which is what the fog wall
  // arm drew a frame ago) to its full shape, so the far land fades up behind
  // the detail instead of switching on.
  kneeStrength = on ? kneeStrength + (1 - kneeStrength) * (1 - Math.exp(-dt / 1.6)) : 0;
  knee[0] = on ? kneeDetailFar : 0;
  knee[1] = hazeKneeShare(kneeStrength);
}

/**
 * Where DETAIL ends, for a system that culls against the scene fog itself: the
 * knee's detail line while the layered haze is live (past it the fog is only
 * the far land's), the fog's own far plane otherwise.
 */
export function detailLine(fogFar: number): number {
  return knee[0] > 0 ? Math.min(knee[0], fogFar) : fogFar;
}

/** Where the far terrain is clipped: the height haze's reach past the fog,
 *  never beyond the far layer's own envelope. */
export function heightHazeFar(fogFar: number, envelopeFar: number): number {
  return Math.min(envelopeFar, heightHazeReach(fogFar, strength));
}

installHeightHaze();
