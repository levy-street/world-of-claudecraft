// The Masterless Strength's cooling hook: the one shader change its death
// cinematic needs (the values: final_death_skin_core.ts; written each frame
// by final_death_skin.ts). The new titan-king's paintings are compressed
// maps, so its metal can only cool to ash grey in the shader: the painted
// albedo is pulled toward its own luminance times a tone, and a body-wide
// heat glow is laid over it, scaled by the paint's brightness so its forms
// still read through the blaze.
//
// Installed ONCE per material when the boss's view is built
// (../template_model_vfx.ts through final_body_root.ts), before its first
// compile, with a fixed program key: every value after that is a uniform,
// so the scene itself never links a program. At rest (mix 0, glow 0) the
// hook is the identity.

import type * as THREE from 'three';

const KEY = 'smithHeartFinalAsh';

/** The hook's live uniforms on one material. */
export interface FinalAshUniforms {
  uFinalAshMix: { value: number };
  uFinalAshTone: { value: THREE.Color };
  uFinalAshGlow: { value: THREE.Color };
}

const PARS = `uniform float uFinalAshMix;
uniform vec3 uFinalAshTone;
uniform vec3 uFinalAshGlow;
float wocFinalAshLum;
`;
const AFTER_MAP = `#include <map_fragment>
wocFinalAshLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12 + 0.42 * wocFinalAshLum) * uFinalAshTone, uFinalAshMix);
`;
const AFTER_EMISSIVE = `#include <emissivemap_fragment>
totalEmissiveRadiance += uFinalAshGlow * (0.12 + 1.5 * wocFinalAshLum) + diffuseColor.rgb * (0.12 * uFinalAshMix);
`;

/** The hook's uniforms on `mat`, or null when it was never installed. */
export function finalAshUniforms(mat: THREE.Material): FinalAshUniforms | null {
  return (mat.userData[KEY] as FinalAshUniforms | undefined) ?? null;
}

/** Install the hook on a standard material (idempotent). `color` builds the
 *  two colour uniforms (the caller's THREE.Color constructor, so this module
 *  stays import-light). Returns false for a material it cannot take. */
export function installFinalAshShader(mat: THREE.Material, color: () => THREE.Color): boolean {
  if (!(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) return false;
  if (finalAshUniforms(mat)) return true;
  const u: FinalAshUniforms = {
    uFinalAshMix: { value: 0 },
    uFinalAshTone: { value: color() },
    uFinalAshGlow: { value: color() },
  };
  mat.userData[KEY] = u;
  const prev = mat.onBeforeCompile;
  const prevKey = typeof prev === 'function' ? prev.toString() : '';
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.uniforms.uFinalAshMix = u.uFinalAshMix;
    shader.uniforms.uFinalAshTone = u.uFinalAshTone;
    shader.uniforms.uFinalAshGlow = u.uFinalAshGlow;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${PARS}\nvoid main() {`)
      .replace('#include <map_fragment>', AFTER_MAP)
      .replace('#include <emissivemap_fragment>', AFTER_EMISSIVE);
  };
  mat.customProgramCacheKey = () => `woc_final_ash|${prevKey}`;
  mat.needsUpdate = true;
  return true;
}

/** Write the hook's values on `mat` (a no-op when it carries no hook). */
export function setFinalAsh(
  mat: THREE.Material,
  mix: number,
  tr: number,
  tg: number,
  tb: number,
  gr: number,
  gg: number,
  gb: number,
): void {
  const u = finalAshUniforms(mat);
  if (!u) return;
  u.uFinalAshMix.value = mix;
  u.uFinalAshTone.value.setRGB(tr, tg, tb);
  u.uFinalAshGlow.value.setRGB(gr, gg, gb);
}
