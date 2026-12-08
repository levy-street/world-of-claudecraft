import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { installHeightHaze } from '../src/render/height_haze';
import {
  HAZE_FREE_DROP,
  HAZE_FREE_RISE,
  HAZE_SCALE_HEIGHT,
  HAZE_THICK_CEILING,
  HAZE_THIN_FLOOR,
  HEIGHT_HAZE_UNIFORM,
  hazeThinning,
  heightHazeReach,
  packHeightHaze,
  patchFogParsVertexHeightHaze,
  patchFogVertexHeightHaze,
} from '../src/render/height_haze_core';

const STOCK_PARS = '#ifdef USE_FOG\n\n\tvarying float vFogDepth;\n\n#endif\n';
const STOCK_VERTEX = '#ifdef USE_FOG\n\n\tvFogDepth = - mvPosition.z;\n\n#endif\n';

describe('height haze', () => {
  it('leaves everything at the player level in the full haze', () => {
    // The town, the treeline and the far shore sit in the air the zone row
    // gave them: only land that climbs past the free rise thins.
    expect(hazeThinning(-HAZE_FREE_DROP)).toBe(1);
    expect(hazeThinning(0)).toBe(1);
    expect(hazeThinning(HAZE_FREE_RISE)).toBe(1);
  });

  it('thins steadily with the climb and never below the floor', () => {
    let previous = 1;
    for (const rise of [20, 40, 80, 150, 300, 600]) {
      const share = hazeThinning(rise);
      expect(share).toBeLessThanOrEqual(previous);
      expect(share).toBeGreaterThanOrEqual(HAZE_THIN_FLOOR);
      previous = share;
    }
    // One scale height up the sight line passes through about 63 percent of
    // the ground haze: the mean of e^-h over one scale height.
    expect(hazeThinning(HAZE_FREE_RISE + HAZE_SCALE_HEIGHT)).toBeCloseTo(1 - Math.exp(-1), 5);
    expect(hazeThinning(2000)).toBe(HAZE_THIN_FLOOR);
  });

  it('thickens over land well below the player, to a ceiling', () => {
    // The beach under a meadow is the same air; a valley floor 60 yards down
    // lies under more of it, and nothing thickens without limit.
    expect(hazeThinning(-HAZE_FREE_DROP)).toBe(1);
    expect(hazeThinning(-HAZE_FREE_DROP - 10)).toBeGreaterThan(1);
    expect(hazeThinning(-60)).toBeGreaterThan(hazeThinning(-30));
    expect(hazeThinning(-2000)).toBe(HAZE_THICK_CEILING);
  });

  it('is the stock fog at zero strength', () => {
    expect(hazeThinning(-400, 0)).toBe(1);
    expect(hazeThinning(400, 0)).toBe(1);
    expect(heightHazeReach(500, 0)).toBe(500);
  });

  it('clips high land where the thinned haze is solid on it', () => {
    // Fog solid at 504 yards on the ground: the tallest peak carries on to
    // 504 over the floor, and nothing is drawn past that.
    expect(heightHazeReach(504, 1)).toBeCloseTo(504 / HAZE_THIN_FLOOR, 6);
    expect(heightHazeReach(504, 0.2)).toBeCloseTo(504 / HAZE_THIN_FLOOR, 6);
  });

  it('packs strength over scale height, the measured ground, the floor and the ceiling', () => {
    const out = new Float32Array(4);
    packHeightHaze(out, 1, 30);
    expect(out[0]).toBeCloseTo(1 / HAZE_SCALE_HEIGHT, 6);
    expect(out[1]).toBeCloseTo(30 + HAZE_FREE_RISE, 6);
    expect(out[2]).toBeCloseTo(HAZE_THIN_FLOOR, 6);
    expect(out[3]).toBeCloseTo(HAZE_THICK_CEILING, 6);
    packHeightHaze(out, 0, 30);
    expect(out[0]).toBe(0);
  });

  it('patches the stock fog vertex chunks once', () => {
    const pars = patchFogParsVertexHeightHaze(STOCK_PARS);
    expect(pars).toContain(`uniform vec4 ${HEIGHT_HAZE_UNIFORM};`);
    expect(patchFogParsVertexHeightHaze(pars)).toBe(pars);
    const vertex = patchFogVertexHeightHaze(STOCK_VERTEX);
    expect(vertex).toContain('vFogDepth = - mvPosition.z;');
    expect(vertex).toContain(`if ( ${HEIGHT_HAZE_UNIFORM}.x > 0.0 )`);
    expect(vertex).toContain('viewMatrix[ 1 ].xyz');
    expect(patchFogVertexHeightHaze(vertex)).toBe(vertex);
    // no pow(): the law is one exp, so the pow domain audit has nothing to prove
    expect(vertex).not.toContain('pow(');
  });

  it('refuses a chunk whose anchor moved', () => {
    expect(() => patchFogParsVertexHeightHaze('#ifdef USE_FOG\n#endif')).toThrow();
    expect(() => patchFogVertexHeightHaze('#ifdef USE_FOG\n#endif')).toThrow();
  });

  it('is installed in the live three chunks and every fogged shader library entry', () => {
    // Importing height_haze.ts installed it (module scope, like the NaN guard).
    expect(THREE.ShaderChunk.fog_vertex).toContain(HEIGHT_HAZE_UNIFORM);
    expect(THREE.ShaderChunk.fog_pars_vertex).toContain(HEIGHT_HAZE_UNIFORM);
    const shared = (THREE.UniformsLib.fog as Record<string, { value: unknown }>)[
      HEIGHT_HAZE_UNIFORM
    ].value;
    expect(shared).toBeInstanceOf(Float32Array);
    for (const [name, entry] of Object.entries(THREE.ShaderLib)) {
      const uniforms = entry.uniforms as Record<string, { value: unknown }>;
      if (!uniforms.fogColor) continue;
      expect(uniforms[HEIGHT_HAZE_UNIFORM]?.value, name).toBe(shared);
    }
    // A material's own uniform clone keeps the SAME buffer: one write a frame
    // reaches every program.
    const clone = THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms) as Record<
      string,
      { value: unknown }
    >;
    expect(clone[HEIGHT_HAZE_UNIFORM].value).toBe(shared);
    // and a second install changes nothing
    const before = THREE.ShaderChunk.fog_vertex;
    installHeightHaze();
    expect(THREE.ShaderChunk.fog_vertex).toBe(before);
  });
});
