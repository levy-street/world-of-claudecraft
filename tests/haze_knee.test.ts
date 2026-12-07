// The haze knee (height_haze_core.ts, "THE HAZE KNEE"): the fog climbs most of
// the way to solid by the detail line, so whatever ends there is nearly air
// when it goes, and the rest of the way slowly, which is where the far land
// stands as silhouettes.
import { describe, expect, it } from 'vitest';
import {
  FAR_LAND_MIN_DEPTH_SHARE,
  farLandFogFragment,
  HAZE_KNEE_BLEND,
  HAZE_KNEE_UNIFORM,
  hazeKneeBlend,
  hazeKneeDepth,
  hazeKneeShare,
  patchFogFragmentHazeKnee,
  patchFogParsFragmentHazeKnee,
  smoothstepInverse,
} from '../src/render/height_haze_core';

const NEAR = 40;
const DETAIL = 300;
const FAR = 630;

describe('the haze knee', () => {
  it("inverts three's smoothstep", () => {
    for (const k of [0.1, 0.5, HAZE_KNEE_BLEND, 0.95]) {
      const t = smoothstepInverse(k);
      expect(t * t * (3 - 2 * t)).toBeCloseTo(k, 9);
    }
    expect(smoothstepInverse(0)).toBeCloseTo(0, 6);
    expect(smoothstepInverse(1)).toBeCloseTo(1, 6);
  });

  it('is most of the way to solid AT the detail line and solid at fog far', () => {
    const share = hazeKneeShare(1);
    expect(hazeKneeBlend(DETAIL, NEAR, FAR, DETAIL, share)).toBeCloseTo(HAZE_KNEE_BLEND, 6);
    expect(hazeKneeBlend(FAR, NEAR, FAR, DETAIL, share)).toBeCloseTo(1, 6);
    expect(hazeKneeBlend(NEAR, NEAR, FAR, DETAIL, share)).toBeCloseTo(0, 6);
    // what ends at the detail line is nearly air when it goes, and the far land
    // keeps a share of itself to be a silhouette with
    expect(HAZE_KNEE_BLEND).toBeGreaterThanOrEqual(0.8);
    expect(HAZE_KNEE_BLEND).toBeLessThanOrEqual(0.9);
  });

  it('never thins with distance, and is continuous across the detail line', () => {
    const share = hazeKneeShare(1);
    let last = -1;
    for (let d = 0; d <= FAR + 50; d += 5) {
      const blend = hazeKneeBlend(d, NEAR, FAR, DETAIL, share);
      expect(blend).toBeGreaterThanOrEqual(last);
      last = blend;
    }
    const below = hazeKneeBlend(DETAIL - 0.01, NEAR, FAR, DETAIL, share);
    const above = hazeKneeBlend(DETAIL + 0.01, NEAR, FAR, DETAIL, share);
    expect(above - below).toBeLessThan(1e-3);
  });

  it('inside the detail line the air is clearer than a fog wall at that line was', () => {
    const share = hazeKneeShare(1);
    const wall = (d: number): number => hazeKneeBlend(d, NEAR, DETAIL, 0, 1);
    for (const d of [80, 150, 220, 280]) {
      expect(hazeKneeBlend(d, NEAR, FAR, DETAIL, share)).toBeLessThan(wall(d));
    }
  });

  it('opens from a wall at the detail line (strength 0) to the full knee', () => {
    expect(hazeKneeShare(0)).toBe(1);
    // strength 0: solid AT the detail line, whatever fog far is, which is the
    // fog wall arm's picture a frame before the layered arm goes live
    expect(hazeKneeBlend(DETAIL, NEAR, FAR, DETAIL, hazeKneeShare(0))).toBeCloseTo(1, 6);
    expect(hazeKneeShare(0.5)).toBeGreaterThan(hazeKneeShare(1));
    expect(hazeKneeShare(1)).toBeCloseTo(smoothstepInverse(HAZE_KNEE_BLEND), 9);
  });

  it('is off (the stock fog depth) without a detail line inside the fog planes', () => {
    for (const detail of [0, NEAR, NEAR - 5, FAR, FAR + 10]) {
      expect(hazeKneeDepth(200, NEAR, FAR, detail, 0.7)).toBe(200);
    }
  });

  it("patches three's fog chunks once, and throws when the anchors move", () => {
    const pars = '#ifdef USE_FOG\n\tuniform float fogNear;\n\tuniform float fogFar;\n#endif';
    const frag =
      '#ifdef USE_FOG\n\tfloat fogFactor = smoothstep( fogNear, fogFar, vFogDepth );\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif';
    const parsOnce = patchFogParsFragmentHazeKnee(pars);
    const fragOnce = patchFogFragmentHazeKnee(frag);
    expect(parsOnce).toContain(`uniform vec2 ${HAZE_KNEE_UNIFORM};`);
    expect(fragOnce).toContain('smoothstep( fogNear, fogFar, wocFogDepth )');
    expect(fragOnce).not.toContain('smoothstep( fogNear, fogFar, vFogDepth )');
    expect(patchFogParsFragmentHazeKnee(parsOnce)).toBe(parsOnce);
    expect(patchFogFragmentHazeKnee(fragOnce)).toBe(fragOnce);
    expect(() => patchFogParsFragmentHazeKnee('uniform vec3 fogColor;')).toThrow();
    expect(() => patchFogFragmentHazeKnee('float fogFactor = 1.0;')).toThrow();
  });

  it("floors the far land's fog depth near the detail line, and leaves a stock chunk alone", () => {
    const frag = patchFogFragmentHazeKnee(
      'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',
    );
    const floored = farLandFogFragment(frag);
    expect(floored).toContain(
      `max( vFogDepth, ${HAZE_KNEE_UNIFORM}.x * ${FAR_LAND_MIN_DEPTH_SHARE.toFixed(2)} )`,
    );
    expect(FAR_LAND_MIN_DEPTH_SHARE).toBeLessThan(1);
    expect(FAR_LAND_MIN_DEPTH_SHARE).toBeGreaterThanOrEqual(0.8);
    expect(farLandFogFragment('float fogFactor = 1.0;')).toBe('float fogFactor = 1.0;');
  });
});
