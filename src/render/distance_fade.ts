// THE DRAW DISTANCE FADES IN: the three side for the Low stand-ins
// (scenery_bands/). The law, the numbers and the screen door are in
// distance_fade_core.ts; the real models' side is foliage_collapse.ts.
import type * as THREE from 'three';
import {
  bandFadeWindow,
  DISTANCE_FADE_ANCHOR,
  detailFadeBand,
  distanceDitherGlsl,
  type FadeBand,
  type FadeBudget,
} from './distance_fade_core';
import { renderLayerDisabled } from './render_dev_flags';

/** False under `?distfade=off`: every line is a switch again (the before arm). */
export function distanceFadeEnabled(): boolean {
  return !renderLayerDisabled('distfade');
}

// (far fade start, far fade end) in yards from the lens. A typed array for the
// reason height_haze.ts gives: every material binds this one object, so one
// write a frame reaches them all. Parked past every scene until it is written.
const detail = new Float32Array(detailFadeBand(0));
const detailUniform: { value: Float32Array } = { value: detail };

/** Per frame: move the far fade to this frame's detail line (0 parks it). */
export function setDetailFade(detailLine: number): void {
  const [start, end] = detailFadeBand(detailLine);
  detail[0] = start;
  detail[1] = end;
}

/** The far fade as it stands, for a probe or a test. */
export function detailFadeNow(): [number, number] {
  return [detail[0], detail[1]];
}

const PROGRAM_CACHE_KEY = 'woc-band-fade-v1';
const VERTEX_ANCHOR = '#include <project_vertex>';
const VERTEX_GLSL = `${VERTEX_ANCHOR}
  vWocBandRel = ( modelMatrix * vec4( transformed, 1.0 ) ).xz - cameraPosition.xz;`;
const FRAGMENT_GLSL = `${DISTANCE_FADE_ANCHOR}
  float wocBandDist = length( vWocBandRel );
  float wocBandKeep = 1.0 - max(
    smoothstep( uWocBand.z, uWocBand.w, wocBandDist ),
    smoothstep( uWocDetailFade.x, uWocDetailFade.y, wocBandDist )
  );
  float wocBandYield = 1.0 - smoothstep( uWocBand.x, uWocBand.y, wocBandDist );${distanceDitherGlsl('wocBandKeep', 'wocBandYield')}`;

const decorated = new WeakSet<THREE.Material>();

/**
 * Chain a band's fades onto one of its materials: in at its near line (under
 * the real model, or trading with the nearer band), out at its far line or the
 * detail line, whichever comes first. Attach where the material is made, ahead
 * of every compile. Idempotent. The mesh must be a plain one in world space
 * (the Low bands and the giants' sprites are); a shader without the two
 * anchors is left as it was and draws whole, and so is every material under
 * `?distfade=off`.
 */
export function attachBandFade<T extends THREE.Material>(
  material: T,
  band: FadeBand,
  budget: FadeBudget,
  underSourceFade = true,
): T {
  if (decorated.has(material) || !distanceFadeEnabled()) return material;
  decorated.add(material);
  const windowUniform = {
    value: new Float32Array(bandFadeWindow(band, budget, underSourceFade)),
  };
  const previousCompile = material.onBeforeCompile.bind(material);
  // three's default key is the CURRENT hook's source, which is this layer's
  // once it is installed: snapshot the previous hook's source instead.
  const previousSource = material.onBeforeCompile.toString();
  const previousCacheKey = Object.hasOwn(material, 'customProgramCacheKey')
    ? material.customProgramCacheKey.bind(material)
    : null;
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    if (!shader.vertexShader.includes(VERTEX_ANCHOR)) return;
    if (!shader.fragmentShader.includes(DISTANCE_FADE_ANCHOR)) return;
    shader.uniforms.uWocBand = windowUniform;
    shader.uniforms.uWocDetailFade = detailUniform;
    shader.vertexShader = `varying vec2 vWocBandRel;\n${shader.vertexShader}`.replace(
      VERTEX_ANCHOR,
      VERTEX_GLSL,
    );
    shader.fragmentShader =
      `uniform vec4 uWocBand;\nuniform vec2 uWocDetailFade;\nvarying vec2 vWocBandRel;\n${shader.fragmentShader}`.replace(
        DISTANCE_FADE_ANCHOR,
        FRAGMENT_GLSL,
      );
  };
  material.customProgramCacheKey = () =>
    `${previousCacheKey ? previousCacheKey() : previousSource}|${PROGRAM_CACHE_KEY}`;
  material.needsUpdate = true;
  return material;
}
