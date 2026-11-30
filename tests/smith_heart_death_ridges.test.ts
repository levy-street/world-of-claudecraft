// The Masterless Strength's death, its last wide (the owner's note of
// 2026-11-30): the four ridges parting the Anvil of the World's quarters light
// along their veins as the camera pulls back, then go out one by one, each
// draining from its horn in toward the husk and cooling as it goes, the last
// one out before the picture is black (src/render/smith_heart_fx/
// final_death_ridges_core.ts, painted on the ridges' own materials by
// src/render/smith_heart/heart_quarters.ts). Pins:
//   - dark everywhere outside the window (no scene, before the pull-back,
//     past the cut), so the fight's floor never changes;
//   - all four lit together once the light has run out, white-gold, reaching
//     the horns;
//   - the drain: the front only ever moves in, the colour only ever cools,
//     the level only ever falls, and each ridge ends exactly dark;
//   - the four go out staggered in their fixed order, the last inside the
//     fade and before the black;
//   - the curve over time, pinned to literals; deterministic in the clock;
//   - the arrival light's memory carries the clock (-1 with no scene);
//   - the shaders read the one uniform (no new material).

import { afterEach, describe, expect, it } from 'vitest';
import {
  clearHeartArrivalLightForTest,
  heartArrivalDeathT,
  noteHeartArrivalLight,
} from '../src/render/smith_heart/heart_arrival_light_core';
import {
  CURTAIN_FRAG,
  CURTAIN_VERT,
  RIDGE_GLOW_FRAG,
} from '../src/render/smith_heart/heart_quarters_glsl';
import { DEATH_FADE, DEATH_RISE } from '../src/render/smith_heart_fx/final_death_core';
import {
  DEATH_RIDGE_ORDER,
  DEATH_RIDGES,
  DEATH_RIDGES_DARK,
  deathRidgeLight,
  deathRidgeOutAt,
} from '../src/render/smith_heart_fx/final_death_ridges_core';
import { HEART_QUARTERS } from '../src/sim/content/smith_heart_quarters';

const RIDGES = [0, 1, 2, 3];

describe('the death scene: the ridges light and go out', () => {
  afterEach(() => clearHeartArrivalLightForTest());

  it('is dark outside its window', () => {
    for (const t of [-1, 0, 5, 20, DEATH_RISE, DEATH_RIDGES.ignite - 0.01, DEATH_FADE.cut, 31])
      for (const k of RIDGES) {
        const l = deathRidgeLight(t, k);
        expect(l.level, `${t} ${k}`).toBe(0);
        expect(l.bead, `${t} ${k}`).toBe(0);
      }
    expect(deathRidgeLight(Number.NaN, 0).level).toBe(0);
    // An unknown ridge never lights.
    expect(deathRidgeLight(DEATH_RIDGES.drain - 0.05, 7).level).toBe(0);
  });

  it('lights as the pull-back begins, all four together, out to the horns', () => {
    expect(DEATH_RIDGES.ignite).toBeGreaterThan(DEATH_RISE);
    expect(DEATH_RIDGES.ignite).toBeLessThan(DEATH_RISE + 0.5);
    const t = DEATH_RIDGES.drain - 0.02;
    expect(DEATH_RIDGES.toR).toBeGreaterThan(HEART_QUARTERS.rimR);
    for (const k of RIDGES) {
      const l = deathRidgeLight(t, k);
      expect(l.level, `${k}`).toBeGreaterThan(0.85);
      expect(l.heat).toBe(1);
      expect(l.front).toBeCloseTo(DEATH_RIDGES.toR, 1);
    }
    // The light runs out of the ring: early on its front is still inside the room.
    const first = DEATH_RIDGE_ORDER[0];
    const early = deathRidgeLight(DEATH_RIDGES.ignite + DEATH_RIDGES.run * 0.4, first);
    expect(early.front).toBeGreaterThan(DEATH_RIDGES.fromR);
    expect(early.front).toBeLessThan(HEART_QUARTERS.rimR - 5);
    expect(early.bead).toBeGreaterThan(0.5);
  });

  it('drains in toward the husk, cooling and dimming, and ends exactly dark', () => {
    for (const k of RIDGES) {
      const out = deathRidgeOutAt(k);
      const start = DEATH_RIDGES.drain + DEATH_RIDGE_ORDER.indexOf(k) * DEATH_RIDGES.drainStep;
      let prev = { ...deathRidgeLight(start, k) };
      for (let t = start + 0.05; t < out + 0.2; t += 0.05) {
        const l = deathRidgeLight(t, k);
        expect(l.front, `${k} ${t}`).toBeLessThanOrEqual(prev.front + 1e-9);
        expect(l.heat, `${k} ${t}`).toBeLessThanOrEqual(prev.heat + 1e-9);
        expect(l.level, `${k} ${t}`).toBeLessThanOrEqual(prev.level + 1e-9);
        prev = { ...l };
      }
      // Home by the ring, cooled to the dull red, and out.
      const home = deathRidgeLight(start + DEATH_RIDGES.drainRun, k);
      expect(home.front).toBeCloseTo(DEATH_RIDGES.homeR, 3);
      expect(home.heat).toBeLessThan(0.2);
      expect(deathRidgeLight(out, k).level).toBe(0);
      expect(deathRidgeLight(out + 0.1, k).level).toBe(0);
    }
    expect(DEATH_RIDGES.homeR).toBeLessThan(HEART_QUARTERS.ringR + 6);
  });

  it('goes out staggered in its fixed order, the last inside the fade, before the black', () => {
    expect([...DEATH_RIDGE_ORDER].sort()).toEqual(RIDGES);
    const outs = DEATH_RIDGE_ORDER.map(deathRidgeOutAt);
    for (let i = 1; i < outs.length; i++) expect(outs[i] - outs[i - 1]).toBeCloseTo(0.4, 6);
    expect(DEATH_RIDGES_DARK).toBe(outs[outs.length - 1]);
    expect(DEATH_RIDGES_DARK).toBeGreaterThan(DEATH_FADE.out);
    expect(DEATH_RIDGES_DARK).toBeLessThan(DEATH_FADE.black);
    // The first goes out over the held wide, with the other three still lit.
    expect(outs[0]).toBeLessThan(DEATH_FADE.out);
    for (const k of DEATH_RIDGE_ORDER.slice(1))
      expect(deathRidgeLight(outs[0] - 0.05, k).level).toBeGreaterThan(0.3);
  });

  it('the curve over time, pinned', () => {
    const at = (t: number, k: number) => {
      const l = deathRidgeLight(t, k);
      return [l.level, l.front, l.heat, l.bead].map((v) => Math.round(v * 1000) / 1000);
    };
    expect(DEATH_RIDGES.ignite).toBeCloseTo(25.0, 6);
    expect(DEATH_RIDGE_ORDER).toEqual([1, 3, 0, 2]);
    expect(at(25.5, 1)).toEqual(PIN.a);
    expect(at(26.3, 1)).toEqual(PIN.b);
    expect(at(26.9, 1)).toEqual(PIN.c);
    expect(at(27.5, 1)).toEqual(PIN.d);
    expect(at(27.7, 1)).toEqual(PIN.e);
    expect(at(27.5, 2)).toEqual(PIN.f);
    expect(at(28.6, 2)).toEqual(PIN.g);
    expect(deathRidgeOutAt(2)).toBeCloseTo(28.95, 6);
    // Same clock, same light.
    expect(deathRidgeLight(27.123, 3)).toEqual(deathRidgeLight(27.123, 3));
  });

  it('hands the scene clock to the interior through the arrival light', () => {
    expect(heartArrivalDeathT('slot')).toBe(-1);
    const light = { veins: { hammer: 0, breath: 0, quench: 0, heat: 0 }, flare: 0, rite: 1 };
    noteHeartArrivalLight('slot', { ...light, deathT: 26.5 });
    expect(heartArrivalDeathT('slot')).toBe(26.5);
    // The arrival's note carries none.
    noteHeartArrivalLight('slot', light);
    expect(heartArrivalDeathT('slot')).toBe(-1);
    noteHeartArrivalLight('slot', { ...light, deathT: 27 });
    noteHeartArrivalLight('slot', null);
    expect(heartArrivalDeathT('slot')).toBe(-1);
  });

  it("paints on the ridges' own materials through one uniform", () => {
    for (const src of [RIDGE_GLOW_FRAG, CURTAIN_FRAG, CURTAIN_VERT])
      expect(src).toContain('uniform vec4 uCine;');
    // The fight's curtain path stays as it was when the scene is not playing.
    expect(CURTAIN_VERT).toContain('if (uCine.x > 0.0)');
    expect(CURTAIN_FRAG).toContain('if (uCine.x > 0.0)');
  });
});

/** The curve's samples: [level, front, heat, bead] (a change to the timing
 *  must change these on purpose). */
const PIN = {
  a: [0.956, 45.472, 1, 1],
  b: [0.882, 63, 1, 0],
  c: [0.732, 41.25, 0.575, 1],
  d: [0.462, 19.5, 0.15, 0],
  e: [0.032, 19.5, 0.15, 0],
  f: [0.985, 63, 1, 0],
  g: [0.646, 19.5, 0.15, 0],
};
