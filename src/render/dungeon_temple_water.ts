// The Drowned Temple's flood water: a translucent, self-animating sheet with
// layered-sine caustics, a fresnel sheen and bioluminescent glow, shared by the
// temple flood and the Drowned Court's aisle bands. Moved out of dungeon.ts
// (the monolith ratchet); DungeonInteriors caches one per instance. The
// shader pair itself (camera-relative, like every floor sheet) is
// temple_water_shader.ts.

import * as THREE from 'three';
import { sharedUniforms } from './gfx';
import { markSharedMaterial } from './shared_resource';
import {
  TEMPLE_WATER_DROWNED,
  type TempleWaterPalette,
  templeWaterPaletteFor,
} from './temple_water_palette_core';
import { TEMPLE_WATER_FRAG, TEMPLE_WATER_VERT } from './temple_water_shader';

/** One temple water material (marked shared: the interiors' resource sweep
 *  leaves it alone, the owning DungeonInteriors keeps it for every room).
 *  Every palette shares the one program (same shader, uniforms differ). */
export function createTempleWaterMaterial(
  palette: TempleWaterPalette = TEMPLE_WATER_DROWNED,
): THREE.ShaderMaterial {
  return markSharedMaterial(
    new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uTime: sharedUniforms.uTime,
        uShallow: { value: new THREE.Color(palette.shallow) },
        uDeep: { value: new THREE.Color(palette.deep) },
        uGlow: { value: new THREE.Color(palette.glow) },
        uAlpha: { value: palette.alpha },
      },
      vertexShader: TEMPLE_WATER_VERT,
      fragmentShader: TEMPLE_WATER_FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
    }),
  );
}

/** The temple water materials one DungeonInteriors keeps: the Drowned
 *  Temple's own, and a rift floor's abyssal grade (temple_water_palette_core.ts),
 *  each built on first use and reused for every room. */
export class TempleWaterMaterials {
  private readonly byGrade: [THREE.ShaderMaterial | null, THREE.ShaderMaterial | null] = [
    null,
    null,
  ];

  /** The material for a flood in a rift-styled room (or not). */
  get(riftStyled = false): THREE.ShaderMaterial {
    const i = riftStyled ? 1 : 0;
    this.byGrade[i] ??= createTempleWaterMaterial(templeWaterPaletteFor(riftStyled));
    return this.byGrade[i];
  }
}
