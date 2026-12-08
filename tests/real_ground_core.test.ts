import { afterEach, describe, expect, it } from 'vitest';
import { applyInstanceCollapse } from '../src/render/foliage_collapse';
import {
  ISLAND_RECT,
  islandIsolationActive,
  realGroundRect,
} from '../src/render/island_isolation_core';
import {
  offRealGround,
  offRealGroundGlsl,
  REAL_GROUND_UNBOUNDED,
  realGroundUniform,
  setRealGroundRect,
} from '../src/render/real_ground_core';

afterEach(() => setRealGroundRect(null));

describe('real ground: where a real terrain chunk can stand', () => {
  it('is the whole world until a scope narrows it', () => {
    // Unbounded is every shader's old behaviour: nothing is ever outside.
    expect(Array.from(realGroundUniform.value)).toEqual([
      -REAL_GROUND_UNBOUNDED,
      -REAL_GROUND_UNBOUNDED,
      REAL_GROUND_UNBOUNDED,
      REAL_GROUND_UNBOUNDED,
    ]);
    expect(offRealGround(0, 0)).toBe(false);
    expect(offRealGround(-5000, 9000)).toBe(false);
    // finite, so a GLSL comparison against it is well defined
    expect(Number.isFinite(REAL_GROUND_UNBOUNDED)).toBe(true);
  });

  it('narrows to the island on the Proving Shore and to nothing else', () => {
    // The mainland is never built while the player stands on the island, so
    // nothing real may be drawn on it (the owner's capture, 2026-11-23: the
    // hills across the strait with trees and rocks hanging over no ground).
    expect(islandIsolationActive(-283, 9)).toBe(true);
    expect(realGroundRect(-283, 9)).toBe(ISLAND_RECT);
    expect(realGroundRect(104, -22)).toBeNull();
  });

  it('packs the rectangle as (minX, minZ, maxX, maxZ) into the one shared buffer', () => {
    const shared = realGroundUniform.value;
    setRealGroundRect(ISLAND_RECT);
    expect(realGroundUniform.value).toBe(shared);
    expect(Array.from(shared)).toEqual([
      ISLAND_RECT.minX,
      ISLAND_RECT.minZ,
      ISLAND_RECT.maxX,
      ISLAND_RECT.maxZ,
    ]);
    // on the island: real ground; the hill across the strait: none
    expect(offRealGround(-283, 9)).toBe(false);
    expect(offRealGround(-283, 240)).toBe(true);
    expect(offRealGround(-100, 9)).toBe(true);
    setRealGroundRect(null);
    expect(offRealGround(-283, 240)).toBe(false);
  });

  it('writes the same test in GLSL', () => {
    expect(offRealGroundGlsl('p', 'uBox')).toBe(
      '(any(lessThan(p, uBox.xy)) || any(greaterThan(p, uBox.zw)))',
    );
  });

  it('collapses a real instance that stands where no real ground can', () => {
    const shader = {
      uniforms: {} as Record<string, { value: number | Float32Array }>,
      vertexShader: '#include <common>\nvoid main() {\n#include <uv_vertex>\n}',
    };
    const material: Parameters<typeof applyInstanceCollapse>[0] = {};
    applyInstanceCollapse(material, 'tree');
    material.onBeforeCompile?.(shader as never, null);
    // bound to the SAME buffer the far ground and the sprites read
    expect(shader.uniforms.uCollapseGround.value).toBe(realGroundUniform.value);
    expect(shader.vertexShader).toContain('uniform vec4 uCollapseGround;');
    const test = offRealGroundGlsl('collapseOrigin', 'uCollapseGround');
    expect(shader.vertexShader).toContain(`if (${test}) collapseKeep = 0.0;`);
    // and it lands before the early return, after the distance window
    const keep = shader.vertexShader.indexOf('float collapseKeep =');
    const ground = shader.vertexShader.indexOf('collapseKeep = 0.0;');
    const exit = shader.vertexShader.indexOf('if (collapseKeep == 0.0) {');
    expect(keep).toBeGreaterThan(-1);
    expect(ground).toBeGreaterThan(keep);
    expect(exit).toBeGreaterThan(ground);
  });
});
