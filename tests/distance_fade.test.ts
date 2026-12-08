// THE DRAW DISTANCE FADES IN (src/render/distance_fade_core.ts): the lines a
// Low stand-in changes at are dissolves, and these are the laws that make a
// dissolve hold together: two bands that trade share every pixel and leave
// none, a band is held from far enough ahead of its fade that no fragment the
// fade still draws belongs to an item already dropped, and no line moved
// outward (nothing is drawn where it was not drawn before).
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { attachBandFade, detailFadeNow, setDetailFade } from '../src/render/distance_fade';
import {
  BAND_CROSSFADE_YARDS,
  BAND_FADE_MARGIN_YARDS,
  BAND_UNDER_SOURCE_YARDS,
  bandFadeWindow,
  bandHoldsFrom,
  DETAIL_FADE_SHARE,
  DISTANCE_FADE_ANCHOR,
  detailFadeBand,
  distanceDitherGlsl,
  FADE_FAR_OFF,
  FADE_PARKED,
  fadeDoorDrops,
  SOURCE_DISSOLVE_YARDS,
} from '../src/render/distance_fade_core';
import {
  LOW_BAND_BIT,
  LOW_BAND_FADE_BUDGET,
  LOW_SCENERY_BUDGET,
  lowSceneryBandBit,
  lowSceneryBandMask,
  lowSceneryRepresentation,
  type PlacementDistance,
} from '../src/render/scenery_bands/policy_core';

const BUDGET = LOW_BAND_FADE_BUDGET;
const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The 4x4 screen door's sixteen thresholds, as the shader centres them. */
const DOORS = Array.from({ length: 16 }, (_, i) => (i + 0.5) / 16);

describe('the fade lines of the Low stand-ins', () => {
  it('stands every fade inside the line it replaces', () => {
    // literal: the real model is whole by 50 and its stand-in gone by 44; the
    // levels trade over 100..112 and 220..232, each ending a margin inside the
    // old switch (120, 240)
    expect(bandFadeWindow('middle', BUDGET)).toEqual([44, 50, 100, 112]);
    expect(bandFadeWindow('far', BUDGET)).toEqual([100, 112, 220, 232]);
    expect(bandFadeWindow('outer', BUDGET)).toEqual([220, 232, ...FADE_PARKED]);
    expect(BUDGET).toEqual({ full: 60, middle: 120, far: 240 });
    // the real model's own dissolve ends exactly on its old line
    expect(bandFadeWindow('middle', BUDGET)[1]).toBe(BUDGET.full - SOURCE_DISSOLVE_YARDS);
    expect(bandFadeWindow('middle', BUDGET)[0]).toBe(
      BUDGET.full - SOURCE_DISSOLVE_YARDS - BAND_UNDER_SOURCE_YARDS,
    );
    for (const [band, line] of [
      ['middle', BUDGET.middle],
      ['far', BUDGET.far],
    ] as const) {
      const [, , outStart, outEnd] = bandFadeWindow(band, BUDGET);
      expect(outEnd).toBe(line - BAND_FADE_MARGIN_YARDS);
      expect(outEnd - outStart).toBe(BAND_CROSSFADE_YARDS);
      expect(outEnd).toBeLessThan(line);
    }
  });

  it("makes a band's way in the nearer band's way out, pair for pair", () => {
    const middle = bandFadeWindow('middle', BUDGET);
    const far = bandFadeWindow('far', BUDGET);
    const outer = bandFadeWindow('outer', BUDGET);
    expect(far.slice(0, 2)).toEqual(middle.slice(2));
    expect(outer.slice(0, 2)).toEqual(far.slice(2));
  });

  it('keeps the two ends of every window apart as 32-bit floats', () => {
    // they are smoothstep edges in a shader, where equal edges are undefined,
    // and they travel in a Float32Array: 1e8 + 1 would arrive as 1e8
    const windows = [
      ...(['middle', 'far', 'outer', 'sprite'] as const).map((b) => bandFadeWindow(b, BUDGET)),
      [...detailFadeBand(0), ...detailFadeBand(300)],
    ];
    for (const window of windows) {
      const packed = new Float32Array(window);
      expect(packed[1]).toBeGreaterThan(packed[0]);
      expect(packed[3]).toBeGreaterThan(packed[2]);
    }
    expect(new Float32Array(FADE_PARKED)[1]).toBeGreaterThan(new Float32Array(FADE_PARKED)[0]);
  });

  it('gives the giant sprite no near fade: a landmark switches whole over it', () => {
    const [inStart, inEnd, outStart] = bandFadeWindow('sprite', BUDGET);
    // whole from the lens out: the way-in window lies behind every fragment
    expect(inEnd).toBeLessThan(0);
    expect(inStart).toBeLessThan(inEnd);
    expect(outStart).toBe(FADE_FAR_OFF);
  });

  it('ends the last band over the last sixth of the detail range, or not at all', () => {
    expect(DETAIL_FADE_SHARE).toBe(0.16);
    expect(detailFadeBand(300)).toEqual([252, 300]);
    for (const none of [0, -5, Number.NaN, Number.POSITIVE_INFINITY])
      expect(detailFadeBand(none)).toEqual([...FADE_PARKED]);
    setDetailFade(250);
    expect(detailFadeNow()).toEqual([210, 250]);
    setDetailFade(0);
    expect(detailFadeNow()).toEqual([...FADE_PARKED]);
  });
});

describe('the screen door two surfaces share', () => {
  it('drops all of a surface at keep 0 and none of it at keep 1', () => {
    for (const door of DOORS) {
      expect(fadeDoorDrops(0, 0, door)).toBe(true);
      expect(fadeDoorDrops(1, 0, door)).toBe(false);
      expect(fadeDoorDrops(1, 1, door)).toBe(true);
    }
  });

  it('gives every pixel to exactly one of two bands while they trade', () => {
    const [, , outStart, outEnd] = bandFadeWindow('middle', BUDGET);
    const [inStart, inEnd] = bandFadeWindow('far', BUDGET);
    for (let d = outStart - 4; d <= outEnd + 4; d += 0.25) {
      // the nearer band keeps what is left of it; the farther yields that much
      const nearKeep = 1 - smoothstep(outStart, outEnd, d);
      const farYield = 1 - smoothstep(inStart, inEnd, d);
      for (const door of DOORS) {
        const nearDraws = !fadeDoorDrops(nearKeep, 0, door);
        const farDraws = !fadeDoorDrops(1, farYield, door);
        expect(nearDraws !== farDraws, `at ${d} yd, door ${door}`).toBe(true);
      }
    }
  });

  it('writes the same law as shader text', () => {
    const glsl = distanceDitherGlsl('keepIt', 'giveWay');
    // only fragments inside a fade pay for the door
    expect(glsl).toContain('if ( keepIt < 1.0 || giveWay > 0.0 ) {');
    expect(glsl).toContain('if ( keepIt <= wocFadeDoor || giveWay > wocFadeDoor ) discard;');
    // sixteen thresholds centred in their cells
    expect(glsl).toContain('+ 0.5 ) / 16.0');
    expect(glsl.match(/\d+\.0,?\s/g)?.length).toBeGreaterThanOrEqual(16);
    // a surface that yields to nothing says so in the text
    expect(distanceDitherGlsl('k')).toContain('|| 0.0 > wocFadeDoor');
  });
});

describe('which bands hold an item', () => {
  const tree = (distance: number): PlacementDistance => ({
    kind: 'foliage',
    bounds: [distance, distance, 0, 0],
    x: distance,
    z: 0,
  });
  const placement = (distance: number): PlacementDistance => ({
    kind: 'zone-instance',
    bounds: [distance, distance + 6, -3, 3],
    x: distance + 3,
    z: 0,
  });
  const [MIDDLE, FAR, OUTER] = LOW_BAND_BIT;

  it('holds a tree in two bands across each fade, from a margin ahead of it', () => {
    // literal lines: the stand-in stays under the real tree from 36, the far
    // level is held from 92 and the outer from 212
    expect(bandHoldsFrom('middle', BUDGET)).toBe(36);
    expect(bandHoldsFrom('far', BUDGET)).toBe(92);
    expect(bandHoldsFrom('outer', BUDGET)).toBe(212);
    const at = (d: number): number => lowSceneryBandMask(tree(d), 0, 0);
    expect(at(30)).toBe(0);
    expect(at(36)).toBe(0);
    expect(at(40)).toBe(MIDDLE);
    expect(at(60)).toBe(MIDDLE);
    expect(at(92)).toBe(MIDDLE);
    expect(at(95)).toBe(MIDDLE | FAR);
    expect(at(120)).toBe(MIDDLE | FAR);
    expect(at(121)).toBe(FAR);
    expect(at(212)).toBe(FAR);
    expect(at(215)).toBe(FAR | OUTER);
    expect(at(240)).toBe(FAR | OUTER);
    expect(at(241)).toBe(OUTER);
    expect(at(LOW_SCENERY_BUDGET.fadeEnd)).toBe(OUTER);
    expect(at(LOW_SCENERY_BUDGET.fadeEnd + 1)).toBe(0);
  });

  it('never holds a band past the line that band used to end at', () => {
    // no stand-in level is drawn farther out than before the fades: a band's
    // far limit is still the old switch, only its near limit moved in
    for (let d = 0; d <= 600; d += 1) {
      const mask = lowSceneryBandMask(tree(d), 0, 0);
      if (mask & MIDDLE) expect(d).toBeLessThanOrEqual(LOW_SCENERY_BUDGET.middle);
      if (mask & FAR) expect(d).toBeLessThanOrEqual(LOW_SCENERY_BUDGET.far);
    }
  });

  it('always holds the band the old switch named', () => {
    for (const make of [tree, placement])
      for (let d = 0; d <= 600; d += 1) {
        const item = make(d);
        const named = lowSceneryBandBit(lowSceneryRepresentation(item, 0, 0, false));
        expect(lowSceneryBandMask(item, 0, 0) & named, `${item.kind} at ${d}`).toBe(named);
      }
  });

  it('leaves nothing standing under a placement that switches whole', () => {
    // a zone placement or a landmark has no dissolve of its own: its stand-in
    // begins where the placement ends, as before, by its footprint
    const at = (d: number): number => lowSceneryBandMask(placement(d), 0, 0);
    expect(at(40)).toBe(0);
    expect(at(64)).toBe(0);
    expect(at(65)).toBe(MIDDLE);
    // but the stand-in levels trade for it like for anything else
    expect(at(100)).toBe(MIDDLE | FAR);
  });

  it('ends every band at the detail line', () => {
    expect(lowSceneryBandMask(tree(109), 0, 0, 110)).toBe(MIDDLE | FAR);
    expect(lowSceneryBandMask(tree(111), 0, 0, 110)).toBe(0);
    expect(lowSceneryBandBit('source')).toBe(0);
    expect(lowSceneryBandBit('absent')).toBe(0);
    expect(lowSceneryBandBit('sprite')).toBe(0);
    expect(lowSceneryBandBit('far')).toBe(FAR);
  });

  it('holds a band wide enough that the fade never cuts a crown', () => {
    // An item dropped by a band must have no fragment that band still draws.
    // A crown reaches a margin out from the tree's foot at most, and a band
    // draws nothing nearer than its way in or past its way out.
    for (const band of ['middle', 'far', 'outer'] as const) {
      const [inStart] = bandFadeWindow(band, BUDGET);
      expect(bandHoldsFrom(band, BUDGET) + BAND_FADE_MARGIN_YARDS).toBeLessThanOrEqual(inStart);
    }
    for (const [band, line] of [
      ['middle', LOW_SCENERY_BUDGET.middle],
      ['far', LOW_SCENERY_BUDGET.far],
    ] as const)
      expect(line - BAND_FADE_MARGIN_YARDS).toBeGreaterThanOrEqual(bandFadeWindow(band, BUDGET)[3]);
  });
});

describe('the fade on a band material', () => {
  const VERTEX = 'void main() {\n#include <begin_vertex>\n#include <project_vertex>\n}';
  const FRAGMENT = `void main() {\n${DISTANCE_FADE_ANCHOR}\n#include <map_fragment>\n}`;
  const compile = (
    material: THREE.Material,
    vertexShader = VERTEX,
    fragmentShader = FRAGMENT,
  ): {
    uniforms: Record<string, { value: unknown }>;
    vertexShader: string;
    fragmentShader: string;
  } => {
    const shader = { uniforms: {}, vertexShader, fragmentShader };
    material.onBeforeCompile(shader as never, null as never);
    return shader;
  };

  it('measures each fragment from the lens and drops it on the shared door', () => {
    const material = attachBandFade(new THREE.MeshLambertMaterial(), 'far', BUDGET);
    const shader = compile(material);
    expect(shader.vertexShader).toContain('varying vec2 vWocBandRel;');
    // after the projection, where `transformed` is final: world xz less the lens
    expect(shader.vertexShader).toContain(
      '#include <project_vertex>\n  vWocBandRel = ( modelMatrix * vec4( transformed, 1.0 ) ).xz - cameraPosition.xz;',
    );
    expect(shader.fragmentShader).toContain('float wocBandDist = length( vWocBandRel );');
    expect(shader.fragmentShader).toContain(distanceDitherGlsl('wocBandKeep', 'wocBandYield'));
    // ahead of every colour read, behind the anchor it keeps
    expect(shader.fragmentShader.indexOf(DISTANCE_FADE_ANCHOR)).toBeLessThan(
      shader.fragmentShader.indexOf('wocBandDist'),
    );
    expect(shader.fragmentShader.indexOf('discard')).toBeLessThan(
      shader.fragmentShader.indexOf('#include <map_fragment>'),
    );
    expect(Array.from(shader.uniforms.uWocBand.value as Float32Array)).toEqual(
      bandFadeWindow('far', BUDGET),
    );
    // the far fade is one object every band material shares
    const other = compile(attachBandFade(new THREE.MeshBasicMaterial(), 'sprite', BUDGET));
    expect(other.uniforms.uWocDetailFade).toBe(shader.uniforms.uWocDetailFade);
    expect(other.uniforms.uWocBand).not.toBe(shader.uniforms.uWocBand);
  });

  it('chains the hook and the program key it found, once', () => {
    const material = new THREE.MeshLambertMaterial();
    let earlier = 0;
    material.onBeforeCompile = () => {
      earlier++;
    };
    material.customProgramCacheKey = () => 'earlier-layer';
    attachBandFade(material, 'middle', BUDGET);
    const hook = material.onBeforeCompile;
    expect(attachBandFade(material, 'middle', BUDGET)).toBe(material);
    expect(material.onBeforeCompile).toBe(hook);
    compile(material);
    expect(earlier).toBe(1);
    expect(material.customProgramCacheKey()).toBe('earlier-layer|woc-band-fade-v1');
    // a plain material keys on the hook it had before this one
    const plain = attachBandFade(new THREE.MeshLambertMaterial(), 'middle', BUDGET);
    expect(plain.customProgramCacheKey()).toMatch(/\|woc-band-fade-v1$/);
  });

  it('leaves a shader without both anchors exactly as it was', () => {
    const material = attachBandFade(new THREE.MeshLambertMaterial(), 'middle', BUDGET);
    const noFragment = compile(material, VERTEX, 'void main() {}');
    expect(noFragment.vertexShader).toBe(VERTEX);
    expect(noFragment.uniforms).toEqual({});
    const noVertex = compile(material, 'void main() {}', FRAGMENT);
    expect(noVertex.fragmentShader).toBe(FRAGMENT);
  });
});
